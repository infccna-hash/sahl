#!/usr/bin/env python3
"""XLSX end-to-end: real Excel file -> import -> filter -> insights -> export."""
import json, time, urllib.request, urllib.error, http.cookiejar, sys

BASE = "http://127.0.0.1:3021"
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

def call(method, path, body=None, headers=None, raw=None):
    h = {"x-sahl": "1"}
    if headers: h.update(headers)
    data = None
    if raw is not None: data = raw
    elif body is not None:
        data = json.dumps(body).encode(); h["Content-Type"] = "application/json"
    r = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with op.open(r, timeout=90) as resp:
            b = resp.read()
            return resp.status, (json.loads(b) if b[:1] in (b"{", b"[") else b)
    except urllib.error.HTTPError as e:
        b = e.read()
        return e.code, (json.loads(b) if b[:1] in (b"{", b"[") else b)

ok = True
def check(name, cond, detail=""):
    global ok
    ok = ok and bool(cond)
    print(("PASS " if cond else "FAIL ") + name + ("  " + detail if detail else ""))

st, r = call("POST", "/api/setup", {"username": "tester", "name": "Tester", "password": "TestSahl2026"})
check("setup", st == 200, str(r))

st, r = call("POST", "/api/import/upload", headers={"x-filename": "Effectif 2026.xlsx"}, raw=open("/tmp/test-nin.xlsx", "rb").read())
check("upload .xlsx", st == 200, str(r))
job = r["job"]
for _ in range(120):
    st, j = call("GET", f"/api/jobs/{job}")
    if j.get("status") in ("ready", "error"): break
    time.sleep(0.3)
check("parsed sheet name from workbook", j.get("sheets") and j["sheets"][0]["name"] == "Effectif 2026",
      f"sheets={[s['name'] for s in (j.get('sheets') or [])]} rows~{j.get('sheets',[{}])[0].get('approxRows')}")
sheet = j["sheets"][0]["name"]

st, r = call("POST", "/api/import/commit", {"job": job, "sheet": sheet, "name": "Effectif 2026", "keyIdx": 0, "mode": "new"})
check("commit accepted", st == 200, str(r))
for _ in range(200):
    st, j = call("GET", f"/api/jobs/{job}")
    if j.get("status") in ("done", "error"): break
    time.sleep(0.3)
check("import done: 5 rows", j.get("status") == "done" and j.get("rows") == 5, f"status={j.get('status')} rows={j.get('rows')}")
tid = j.get("tableId")

# filter by a written condition: Commune = Laghouat
st, r = call("POST", f"/api/tables/{tid}/query", {"spec": {"q": "", "filters": [{"c": "c3", "op": "contains", "v": "Laghouat"}]}, "offset": 0, "limit": 50})
check("filter 'Commune contient Laghouat' -> 3 rows", st == 200 and r.get("total") == 3, f"total={r.get('total') if isinstance(r, dict) else r}")

# insights on the real Excel file
st, ins = call("GET", f"/api/tables/{tid}/insights")
check("insights: mangled NIN 1,23E+17 detected", st == 200 and ins.get("nin", {}).get("sci") == 1, f"nin={ins.get('nin')}")
check("insights: NIN not 18 digits = 1", ins.get("nin", {}).get("invalid") == 1, f"nin={ins.get('nin')}")
check("insights: duplicate person (same nom+prenom+dob) found", json.dumps(ins).count('"dup') > 0, f"keys={list(ins)}")

# export back to xlsx
st, ex = call("POST", "/api/export", {"kind": "table", "id": tid, "format": "xlsx"})
check("export xlsx", st == 200 and isinstance(ex, bytes) and ex[:2] == b"PK", f"bytes={len(ex) if isinstance(ex, bytes) else '?'}")

print("\n=== XLSX E2E:", "ALL PASS" if ok else "FAILURES", "===")
sys.exit(0 if ok else 1)
