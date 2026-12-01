#!/usr/bin/env python3
"""Safety features of Sahl: corbeille, safe replace, mapping gate, person search,
sessions, backups, migrations. Run against a throwaway instance.
BASE=http://127.0.0.1:3012 python3 safety-test.py
"""
import json, os, time, urllib.request, urllib.error, http.cookiejar, sqlite3

BASE = os.environ.get("BASE", "http://127.0.0.1:3012")
DB = os.environ.get("SAHL_DB", "/tmp/sahl-new/sahl.db")
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
FAILS = []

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

def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + ("  " + detail if detail else ""))
    if not cond: FAILS.append(name)

CSV1 = """NIN,Nom,Commune
111111111111111111,Alpha,Laghouat
222222222222222222,Beta,Aflou
333333333333333333,Gamma,Laghouat
"""
CSV_SAME_HEADERS = """NIN,Nom,Commune
444444444444444444,Delta,Laghouat
"""
CSV_ODD_HEADERS = """NIN,Nom de famille,Commune
555555555555555555,Epsilon,Laghouat
"""

def upload(fname, text):
    st, r = call("POST", "/api/import/upload", headers={"x-filename": fname}, raw=text.encode())
    assert st == 200, (st, r)
    job = r["job"]
    for _ in range(120):
        st, j = call("GET", f"/api/jobs/{job}")
        if j.get("status") in ("ready", "error"): return job, j
        time.sleep(0.2)
    raise SystemExit("timeout parse")

def commit(job, **kw):
    body = {"job": job, "sheet": kw.pop("sheet"), "mode": kw.pop("mode", "new")}
    body.update(kw)
    st, r = call("POST", "/api/import/commit", body)
    if st != 200: return st, r, None
    for _ in range(200):
        st2, j = call("GET", f"/api/jobs/{job}")
        if j.get("status") in ("done", "error"): return st2, j, j.get("tableId")
        time.sleep(0.2)
    return st2, {"status": "timeout"}, None

# ---------- setup ----------
print("--- setup ---")
st, r = call("POST", "/api/setup", {"username": "boss", "name": "Boss", "password": "BossPass2026"})
check("setup admin", st == 200, str(r)[:80])

job, info = upload("a.csv", CSV1)
sheet = info["sheets"][0]["name"]
st, j, tid = commit(job, sheet=sheet, name="T A", keyIdx=0)
check("import 3 rows", j.get("rows") == 3 and tid, f"rows={j.get('rows')} tid={tid}")

# ---------- migrations ----------
con = sqlite3.connect(DB)
ver = con.execute("pragma user_version").fetchone()[0]
cols = [c[1] for c in con.execute("pragma table_info(sessions)")]
check("migration user_version = 3", ver == 3, f"user_version={ver}")
tabs = {r[0] for r in con.execute("select name from sqlite_master where type='table'")}
check("tables de l'atelier présentes", {"game_files", "game_saves", "game_progress"} <= tabs, str(sorted(tabs)))
check("sessions table has ua/ip/created", {"ua", "ip", "created"} <= set(cols), str(cols))
ucols = [c[1] for c in con.execute("pragma table_info(users)")]
check("users table gained max_rows", "max_rows" in ucols, str(ucols))

# ---------- session hashing ----------
toks = con.execute("select token from sessions").fetchall()
check("session token stored hashed (64 hex, not the cookie)",
      bool(toks) and all(len(t[0]) == 64 and all(ch in "0123456789abcdef" for ch in t[0]) for t in toks), f"{len(toks)} token(s)")

# ---------- corbeille: single row ----------
print("--- corbeille ---")
st, q = call("POST", f"/api/tables/{tid}/query", {"spec": {"q": "", "filters": [{"c": "c1", "op": "equals", "v": "Beta"}]}, "offset": 0, "limit": 5})
row = q["rows"][0]
st, _ = call("DELETE", f"/api/tables/{tid}/rows/{row['_id']}")
check("row deleted", st == 200, f"http={st}")
st, t = call("GET", "/api/trash")
check("trash holds the deleted row", t.get("total") == 1 and t["rows"][0]["nin"] == "222222222222222222", f"total={t.get('total')} nin={t['rows'][0]['nin'] if t.get('total') else '-'}")
tid_trash = t["rows"][0]["id"]
st, rr = call("POST", "/api/trash/restore", {"ids": [tid_trash]})
check("restore puts the row back", st == 200 and rr.get("restored") == 1, str(rr)[:120])
st, q = call("POST", f"/api/tables/{tid}/query", {"spec": {}, "offset": 0, "limit": 10})
check("table back to 3 rows", q["total"] == 3, f"total={q['total']}")
check("restored row keeps its values", any(r["c1"] == "Beta" for r in q["rows"]), str([r["c1"] for r in q["rows"]]))

# ---------- corbeille: bulk delete ----------
st, pre = call("POST", f"/api/tables/{tid}/delete-rows", {"spec": {"filters": [{"c": "c2", "op": "equals", "v": "Laghouat"}]}, "expect": 0})
n_expected = pre.get("preview")
st, done = call("POST", f"/api/tables/{tid}/delete-rows", {"spec": {"filters": [{"c": "c2", "op": "equals", "v": "Laghouat"}]}, "expect": n_expected})
check("bulk delete removes %s rows" % n_expected, done.get("deleted") == n_expected, str(done))
st, t = call("GET", "/api/trash")
check("bulk-deleted rows are in the trash", t.get("total") == n_expected, f"trash={t.get('total')}")
ids = [r["id"] for r in t["rows"]]
st, rr = call("POST", "/api/trash/restore", {"ids": ids})
check("bulk restore", rr.get("restored") == len(ids), str(rr.get("restored")))
st, q = call("POST", f"/api/tables/{tid}/query", {"spec": {}, "offset": 0, "limit": 10})
check("all rows back", q["total"] == 3, f"total={q['total']}")

# ---------- clean dedupe goes to trash ----------
st, d = call("POST", f"/api/tables/{tid}/clean", {"op": "dedupe", "cols": [], "dry": True})
check("dedupe preview works", st == 200, str(d))

# ---------- mapping gate ----------
print("--- mapping gate ---")
job, info = upload("odd.csv", CSV_ODD_HEADERS)
st, r, _ = commit(job, sheet=info["sheets"][0]["name"], mode="append", target=tid)
check("append with unknown header -> 409 columns_mismatch", st == 409 and r.get("error") == "columns_mismatch", f"http={st} {str(r)[:160]}")
check("409 lists the unknown header", "Nom de famille" in (r.get("unknown") or []), str(r.get("unknown")))
# retry with an explicit map: keep NIN, create the new column, keep Commune
job, info = upload("odd.csv", CSV_ODD_HEADERS)
st, j, _ = commit(job, sheet=info["sheets"][0]["name"], mode="append", target=tid, map=["c0", "new", "c2"])
check("append with explicit map succeeds", j.get("status") == "done", f"{j.get('status')} {j.get('error')}")
st, m = call("GET", f"/api/tables/{tid}")
names = [c["name"] for c in m["cols"]]
check("new column created exactly once", names.count("Nom de famille") == 1, str(names))
st, q = call("POST", f"/api/tables/{tid}/query", {"spec": {}, "offset": 0, "limit": 20})
check("table now has 4 rows", q["total"] == 4, f"total={q['total']}")

# ---------- safe replace ----------
print("--- safe replace ---")
job, info = upload("b.csv", CSV_SAME_HEADERS)
st, j, _ = commit(job, sheet=info["sheets"][0]["name"], mode="replace", target=tid)
check("replace succeeds", j.get("status") == "done", f"{j.get('status')} {j.get('error')}")
st, q = call("POST", f"/api/tables/{tid}/query", {"spec": {}, "offset": 0, "limit": 20})
check("replace leaves exactly the new row", q["total"] == 1 and q["rows"][0]["c1"] == "Delta", f"total={q['total']}")
st, t = call("GET", "/api/trash")
check("replaced rows kept in trash", t.get("total") >= 4, f"trash={t.get('total')}")
# negative control: a replace that fails must leave the table untouched
job, info = upload("odd2.csv", CSV_ODD_HEADERS)
st, r, _ = commit(job, sheet=info["sheets"][0]["name"], mode="replace", target=tid, map=["ignore", "ignore", "ignore"])
st, q = call("POST", f"/api/tables/{tid}/query", {"spec": {}, "offset": 0, "limit": 20})
check("failed replace leaves the table intact", q["total"] == 1 and q["rows"][0]["c1"] == "Delta", f"total={q['total']} rows={[r['c1'] for r in q['rows']]}")
con2 = sqlite3.connect(DB)
stage = con2.execute("select name from sqlite_master where name like '%_stage'").fetchall()
check("no staging table left behind", not stage, str(stage))

# ---------- person search ----------
print("--- person search ---")
st, p = call("POST", "/api/person", {"nin": "444444444444444444"})
check("person search by NIN finds the row", st == 200 and p.get("total") == 1 and p["tables"][0]["name"] == "T A", f"total={p.get('total')}")
check("person search returns the column labels", p["tables"][0]["cols"][1]["name"] == "Nom", str([c["name"] for c in p["tables"][0]["cols"]]))
st, p = call("POST", "/api/person", {"q": "Delt"})
check("person search by name works", st == 200 and p.get("total") >= 1, f"total={p.get('total')}")
st, p = call("POST", "/api/person", {"q": "ab"})
check("too-short search refused", st == 400, f"http={st} {p}")

# ---------- sessions ----------
print("--- sessions ---")
st, s = call("GET", "/api/sessions")
check("sessions list shows this session as mine", st == 200 and any(x["mine"] for x in s), f"n={len(s) if isinstance(s, list) else s}")
# open a second session (second cookie jar) then revoke the others
jar2 = http.cookiejar.CookieJar(); op2 = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar2))
r = urllib.request.Request(BASE + "/api/login", data=json.dumps({"username": "boss", "password": "BossPass2026"}).encode(),
                           headers={"Content-Type": "application/json", "x-sahl": "1"}, method="POST")
op2.open(r, timeout=30).read()
st, s2 = call("GET", "/api/sessions")
check("two sessions visible", len(s2) == 2, f"n={len(s2)}")
st, rv = call("DELETE", "/api/sessions")
check("revoke other sessions", rv.get("revoked") == 1, str(rv))
st, s3 = call("GET", "/api/sessions")
check("only mine remains", len(s3) == 1 and s3[0]["mine"], f"n={len(s3)}")

# ---------- backups ----------
print("--- backups ---")
st, b0 = call("GET", "/api/backup")
check("backup status readable", st == 200, str(b0))
st, b1 = call("POST", "/api/backup")
ok = st == 200 and b1.get("bytes", 0) > 0 and os.path.exists(os.path.join(os.path.dirname(DB), "backups", b1["file"]))
check("manual backup written to disk", ok, str(b1))
st, b2 = call("GET", "/api/backup")
check("status shows the new backup", b2.get("last", {}).get("file") == b1.get("file"), str(b2.get("last")))

# ---------- structure du NIN (décret 10-210) ----------
print("--- structure NIN ---")
csv_nin = """NIN,Nom,DateNaissance
109851234567890123,RegistreAvant,04/05/1990
109911234567890123,RegistreApres,04/05/1990
"""
job, info = upload("nin.csv", csv_nin)
st, j, tid_nin = commit(job, sheet=info["sheets"][0]["name"], name="NIN test", keyIdx=0)
st, ins = call("GET", f"/api/tables/{tid_nin}/insights")
keys = [f.get("key") for f in (ins.get("findings") or [])]
reg = ins.get("regBad") or []
check("insights flags a registration year before birth", "nin_regyear" in keys, str(keys))
check("exactly one NIN is flagged", len(reg) == 1 and reg[0]["nin"] == "109851234567890123", str(reg)[:120])
check("the control NIN is not flagged", all(r["nin"] != "109911234567890123" for r in reg), str(reg)[:120])

# ---------- impression ----------
print("--- impression ---")
st, body = call("GET", f"/print/{tid}")
html = body.decode("utf-8", "replace") if isinstance(body, bytes) else str(body)
check("print page renders", st == 200 and "T A" in html and "Delta" in html, f"http={st} len={len(html)}")
check("print page is A4 landscape", "@page{size:A4 landscape" in html, "")
check("print page hides the toolbar when printed", "@media print{.bar{display:none}" in html, "")
import urllib.request as _u, urllib.error as _e
try:
    with _u.urlopen(BASE + f"/print/{tid}", timeout=20) as r2:
        st2 = r2.status
except _e.HTTPError as ex:
    st2 = ex.code
except Exception as ex:
    st2 = str(ex)
check("print page refuses anonymous access", st2 == 401, f"http={st2}")

# ---------- purge du journal ----------
print("--- journal ---")
st, pr = call("POST", "/api/audit/prune", {"olderThanDays": 30})
check("audit prune runs", st == 200 and isinstance(pr.get("pruned"), int), str(pr))
check("audit prune clamps to >= 30 jours", pr.get("days") == 30, str(pr.get("days")))

# ---------- purge ----------
st, t = call("GET", "/api/trash")
one_id = t["rows"][0]["id"] if t.get("total") else None
st, pr = call("POST", "/api/trash/purge", {"ids": [one_id]})
check("purge by id", st == 200 and pr.get("purged") == 1, str(pr))
st, pr2 = call("POST", "/api/trash/purge", {})
check("purge without criteria refused", st == 400, f"http={st} {pr2}")

print("\n=== SAFETY: %d checks, %d failed ===" % (0, 0) if False else "\n=== SAFETY SUMMARY: %d failed ===" % len(FAILS))
if FAILS:
    print("FAILED:", ", ".join(FAILS))
    raise SystemExit(1)
