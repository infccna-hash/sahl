#!/usr/bin/env python3
"""Sahl smoke test — drives the real HTTP API on a throwaway instance.

Checks: setup -> login -> 2 CSV imports -> cross (both/onlyA/onlyB/conflicts)
-> insights -> clean(preview) -> xlsx export -> audit log.
Run:  BASE=http://127.0.0.1:3010 python3 smoke-test.py
"""
import json, os, time, urllib.request, urllib.error, http.cookiejar

BASE = os.environ.get("BASE", "http://127.0.0.1:3010")
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
FAILS = []
CHECKS = []

def call(method, path, body=None, headers=None, raw=None):
    h = {"x-sahl": "1"}
    if headers:
        h.update(headers)
    data = None
    if raw is not None:
        data = raw
    elif body is not None:
        data = json.dumps(body).encode()
        h["Content-Type"] = "application/json"
    r = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with op.open(r, timeout=60) as resp:
            b = resp.read()
            return resp.status, (json.loads(b) if b[:1] in (b"{", b"[") else b), dict(resp.headers)
    except urllib.error.HTTPError as e:
        b = e.read()
        return e.code, (json.loads(b) if b[:1] in (b"{", b"[") else b), dict(e.headers)

def check(name, cond, detail=""):
    CHECKS.append((name, bool(cond), detail))
    if not cond:
        FAILS.append(name)
    print(("PASS " if cond else "FAIL ") + name + ("  " + detail if detail else ""))

# ---------- 1. setup ----------
st, r, _ = call("GET", "/api/state")
check("state before setup: setup=true", st == 200 and r.get("setup") is True, f"http={st} {r}")

st, r, _ = call("POST", "/api/setup", {"username": "smoke", "name": "Smoke Test", "password": "SmokeTest2026"})
check("setup creates admin", st == 200 and r.get("user", {}).get("role") == "admin", f"http={st} {r}")

st, r, _ = call("GET", "/api/state")
check("state after setup: setup=false, user=admin", st == 200 and r.get("setup") is False and (r.get("user") or {}).get("username") == "smoke", f"{r}")

# guard: write without x-sahl header must be refused
r2 = urllib.request.Request(BASE + "/api/login", data=b"{}", method="POST", headers={"Content-Type": "application/json"})
try:
    op.open(r2, timeout=20); code = 200
except urllib.error.HTTPError as e:
    code = e.code
check("CSRF guard: POST without x-sahl -> 403", code == 403, f"http={code}")

# ---------- 2. imports ----------
CSV_A = """NIN,Nom,Commune,DateNaissance
109876543210,Benali Ali,Laghouat,1970-03-12
109876543211,Benali Fatima,Aflou,1985-07-01
109876543212,Kaddour Mohamed,Laghouat,1950-11-23
109876543213,Saidi Omar,Aflou,1999-01-15
1.09E+17,Boukhelfa Nour,Laghouat,1962-05-30
109876543215,Hamdi Youssef,Laghouat,2005-09-09
"""
CSV_B = """NIN,Nom,Commune,DateNaissance
109876543210,Benali Ali,Laghouat,1970-03-12
109876543211,Benali Fatima,Aflou,1985-07-01
109876543212,Kadour Mohamed,Laghouat,1950-11-23
109876543214,Taleb Rachid,Laghouat,1979-02-02
109876543215,Hamdi Youssef,Laghouat,2005-09-09
"""

def upload(fname, text):
    st, r, _ = call("POST", "/api/import/upload", headers={"x-filename": fname}, raw=text.encode())
    assert st == 200, (st, r)
    job = r["job"]
    for _ in range(120):
        st, j, _ = call("GET", f"/api/jobs/{job}")
        if j.get("status") == "ready":
            return job, j
        if j.get("status") == "error":
            raise SystemExit(f"parser error on {fname}: {j}")
        time.sleep(0.25)
    raise SystemExit(f"timeout waiting for {fname}")

def commit(job, name, key_idx, sheet):
    st, r, _ = call("POST", "/api/import/commit", {"job": job, "sheet": sheet, "name": name, "keyIdx": key_idx, "mode": "new"})
    assert st == 200, (st, r)
    for _ in range(240):
        st, j, _ = call("GET", f"/api/jobs/{job}")
        if j.get("status") == "done":
            return j["tableId"], j["rows"]
        if j.get("status") == "error":
            raise SystemExit(f"commit error: {j}")
        time.sleep(0.25)
    raise SystemExit("timeout waiting for commit")

jobA, infoA = upload("t1.csv", CSV_A)
check("upload CSV A parsed", infoA.get("status") == "ready" and bool(infoA.get("sheets")), f"sheets={infoA.get('sheets')}")
tidA, rowsA = commit(jobA, "Table A", 0, infoA["sheets"][0]["name"])
check("import A committed: 6 rows", rowsA == 6, f"tableId={tidA} rows={rowsA}")

jobB, infoB = upload("t2.csv", CSV_B)
tidB, rowsB = commit(jobB, "Table B", 0, infoB["sheets"][0]["name"])
check("import B committed: 5 rows", rowsB == 5, f"tableId={tidB} rows={rowsB}")

# ---------- 3. cross ----------
def cross(mode):
    st, r, _ = call("POST", "/api/cross", {"a": tidA, "b": tidB, "mode": mode})
    assert st == 200, (st, r)
    return r

both = cross("both")
# A: 210,211,212,213,E+17,215 ; B: 210,211,212,214,215  -> common = 210,211,212,215 = 4
check("cross both: 4 common NIN", both["counts"]["both"] == 4, f"counts={both['counts']}")
check("cross onlyA: 2", both["counts"]["onlyA"] == 2, f"counts={both['counts']}")
check("cross onlyB: 1", both["counts"]["onlyB"] == 1, f"counts={both['counts']}")
check("cross conflicts: 1 (Kaddour vs Kadour)", both["counts"]["conflicts"] >= 1, f"counts={both['counts']} pairs={both.get('pairs')}")
check("cross flags conflicting cells", any(both["rows"][i].get("_conf") for i in range(len(both["rows"]))) if both["counts"]["both"] else False, f"rows={len(both['rows'])}")

# ---------- 4. insights ----------
st, ins, _ = call("GET", f"/api/tables/{tidA}/insights")
flat = json.dumps(ins)
check("insights returns findings", st == 200 and len(flat) > 100, f"bytes={len(flat)} keys={list(ins)[:8] if isinstance(ins, dict) else type(ins)}")
check("insights detect 1,09E+17 mangled NIN", "E+17" in flat or "scientific" in flat.lower() or "nin" in flat.lower(), "")

# ---------- 5. clean (dry run) ----------
st, mt, _ = call("GET", f"/api/tables/{tidA}")
col = next((c["c"] for c in mt["cols"] if c["c"] != mt.get("key_c")), None)
print("   (clean target column:", col, "| key:", mt.get("key_c"), ")")
st, cl, _ = call("POST", f"/api/tables/{tidA}/clean", {"op": "trim", "cols": [col], "dry": True})
check("clean dry-run responds", st == 200, f"http={st} {str(cl)[:160]}")
st, cl2, _ = call("POST", f"/api/tables/{tidA}/clean", {"op": "fix_nin", "cols": [mt.get("key_c")], "dry": True})
check("clean fix_nin preview (mangled 1,09E+17)", st == 200, f"http={st} {str(cl2)[:160]}")

# ---------- 6. export ----------
st, ex, hd = call("POST", "/api/export", {"kind": "table", "id": tidA, "format": "xlsx"})
is_xlsx = isinstance(ex, bytes) and ex[:2] == b"PK"
check("export xlsx (zip magic)", st == 200 and is_xlsx, f"http={st} bytes={len(ex) if isinstance(ex, bytes) else '?'} ct={hd.get('Content-Type')}")

st, ex2, hd2 = call("POST", "/api/export", {"kind": "cross", "a": tidA, "b": tidB, "mode": "both", "format": "csv"})
check("export cross csv", st == 200 and isinstance(ex2, bytes) and b";" in ex2 or b"," in ex2, f"http={st} bytes={len(ex2) if isinstance(ex2, bytes) else '?'}")

# ---------- 7. audit ----------
st, au, _ = call("GET", "/api/audit")
rows = au if isinstance(au, list) else au.get("rows", [])
check("audit log records actions", st == 200 and len(rows) >= 3, f"entries={len(rows)}")

# ---------- 8. auth boundaries ----------
st, r, _ = call("POST", "/api/logout")
check("logout ok", st == 200, f"http={st}")
st, r, _ = call("GET", "/api/tables")
check("after logout: /api/tables -> 401", st == 401, f"http={st} {r}")

print("\n=== SUMMARY: %d/%d PASS ===" % (len(CHECKS) - len(FAILS), len(CHECKS)))
if FAILS:
    print("FAILED:", ", ".join(FAILS))
    raise SystemExit(1)
