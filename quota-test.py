#!/usr/bin/env python3
"""Quotas: an import that would exceed the limit is refused BEFORE anything is written.
Start the app with a small limit:
  MAX_ROWS=5 PORT=3022 DATA_DIR=/tmp/sahl-q node server/index.js
  BASE=http://127.0.0.1:3022 python3 quota-test.py
"""
import json, os, time, urllib.request, urllib.error, http.cookiejar

BASE = os.environ.get("BASE", "http://127.0.0.1:3022")
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
FAILS = []

def call(method, path, body=None, raw=None, headers=None):
    h = {"x-sahl": "1"}
    if headers: h.update(headers)
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    if body is not None and raw is None: h["Content-Type"] = "application/json"
    r = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with op.open(r, timeout=60) as resp:
            b = resp.read()
            return resp.status, (json.loads(b) if b[:1] in (b"{", b"[") else b)
    except urllib.error.HTTPError as e:
        b = e.read()
        return e.code, (json.loads(b) if b[:1] in (b"{", b"[") else b)

def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + ("  " + detail if detail else ""))
    if not cond: FAILS.append(name)

def upload(fname, text):
    st, r = call("POST", "/api/import/upload", raw=text.encode(), headers={"x-filename": fname})
    assert st == 200, (st, r)
    job = r["job"]
    for _ in range(120):
        st, j = call("GET", f"/api/jobs/{job}")
        if j.get("status") in ("ready", "error"): return job, j
        time.sleep(0.2)
    raise SystemExit("timeout")

def commit(job, **kw):
    body = {"job": job, "sheet": kw.pop("sheet"), "mode": kw.pop("mode", "new")}
    body.update(kw)
    return call("POST", "/api/import/commit", body)

st, r = call("POST", "/api/setup", {"username": "boss", "name": "Boss", "password": "BossPass2026"})
check("setup", st == 200, str(r)[:60])

big = "NIN,Nom\n" + "".join(f"{100000000000000000+i},{'x'*3}\n" for i in range(9))
job, info = upload("big.csv", big)
st, r = commit(job, sheet=info["sheets"][0]["name"], name="Trop")
check("import over MAX_ROWS is refused", st == 413 and r.get("error") == "quota_rows", f"http={st} {str(r)[:120]}")
st, t = call("GET", "/api/tables")
check("nothing was created", t == [], str(t)[:80])

small = "NIN,Nom\n" + "".join(f"{200000000000000000+i},y\n" for i in range(4))
job, info = upload("small.csv", small)
st, r = commit(job, sheet=info["sheets"][0]["name"], name="Ok")
check("import under the quota succeeds", st == 200, f"http={st} {str(r)[:80]}")
for _ in range(60):
    st, j = call("GET", f"/api/jobs/{job}")
    if j.get("status") in ("done", "error"): break
    time.sleep(0.2)
check("4 rows imported", j.get("status") == "done" and j.get("rows") == 4, f"{j.get('status')} rows={j.get('rows')}")

job, info = upload("small2.csv", "NIN,Nom\n210000000000000001,z\n210000000000000002,w\n")
st, r = commit(job, sheet=info["sheets"][0]["name"], mode="append", target=j.get("tableId"))
check("append that would exceed MAX_ROWS is refused", st == 413 and r.get("error") == "quota_rows", f"http={st} {str(r)[:120]}")
st, q = call("POST", f"/api/tables/{j['tableId']}/query", {"spec": {}, "offset": 0, "limit": 10})
check("table stayed at 4 rows", q.get("total") == 4, f"total={q.get('total')}")

print("\n=== QUOTA SUMMARY: %d failed ===" % len(FAILS))
if FAILS:
    print("FAILED:", ", ".join(FAILS))
    raise SystemExit(1)
