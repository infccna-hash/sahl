#!/usr/bin/env python3
"""Quota personnel : un agent ne peut pas dépasser la limite posée par l'admin.
Start the app WITHOUT a global quota:
  MAX_ROWS=0 PORT=3034 DATA_DIR=/tmp/t4 node server/index.js
  BASE=http://127.0.0.1:3034 python3 user-quota-test.py
"""
import json, os, time, urllib.request, urllib.error, http.cookiejar

BASE = os.environ.get("BASE", "http://127.0.0.1:3034")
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

def import_new(job, sheet, name):
    st, r = call("POST", "/api/import/commit", {"job": job, "sheet": sheet, "name": name, "mode": "new"})
    if st != 200: return st, r
    for _ in range(120):
        st2, j = call("GET", f"/api/jobs/{job}")
        if j.get("status") in ("done", "error"): return st2, j
        time.sleep(0.2)
    return st2, {"status": "timeout"}

st, r = call("POST", "/api/setup", {"username": "boss", "name": "Boss", "password": "BossPass2026"})
check("setup", st == 200, str(r)[:60])
st, me = call("GET", "/api/users")
uid = me[0]["id"]

job, info = upload("a.csv", "NIN,Nom\n" + "".join(f"{400000000000000000+i},a\n" for i in range(4)))
st, j = import_new(job, info["sheets"][0]["name"], "Premiere")
check("4 rows imported without any quota", j.get("rows") == 4, str(j.get("rows")))

st, r = call("PUT", f"/api/users/{uid}", {"maxRows": 6})
check("admin set a personal quota of 6", st == 200 and call("GET", "/api/users")[1][0]["max_rows"] == 6, f"http={st}")

job, info = upload("b.csv", "NIN,Nom\n" + "".join(f"{410000000000000000+i},b\n" for i in range(3)))
st, r = import_new(job, info["sheets"][0]["name"], "Trop")
check("3 more rows over a quota of 6 is refused", st == 413 and r.get("error") == "quota_user", f"http={st} {str(r)[:110]}")

job, info = upload("c.csv", "NIN,Nom\n420000000000000001,c\n420000000000000002,c\n")
st, j = import_new(job, info["sheets"][0]["name"], "Juste")
check("2 more rows under the quota of 6 is accepted", j.get("rows") == 2, str(j.get("status")) + " " + str(j.get("rows")))

job, info = upload("d.csv", "NIN,Nom\n430000000000000001,d\n")
st, r = import_new(job, info["sheets"][0]["name"], "Un")
check("one row over the limit is refused", st == 413 and r.get("error") == "quota_user", f"http={st} {str(r)[:110]}")

st, r = call("PUT", f"/api/users/{uid}", {"maxRows": 0})
check("quota removed", st == 200 and call("GET", "/api/users")[1][0]["max_rows"] == 0, "")

print("\n=== USER QUOTA SUMMARY: %d failed ===" % len(FAILS))
if FAILS:
    print("FAILED:", ", ".join(FAILS))
    raise SystemExit(1)
