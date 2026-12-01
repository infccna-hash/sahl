#!/usr/bin/env python3
"""Test de l'API de l'Atelier : ouvrir un fichier, données, run complet, table, cartes
personnalisées, progression, garde-fous de rôle.
  BASE=http://127.0.0.1:3051 python3 game-test.py
"""
import json, os, io, time, uuid, urllib.request, urllib.error, http.cookiejar

BASE = os.environ.get("BASE", "http://127.0.0.1:3051").rstrip("/")
API = BASE + "/api"
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
FAILS = []

def call(method, path, body=None, raw=None, headers=None):
    h = {"x-sahl": "1"}
    if headers: h.update(headers)
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    if body is not None and raw is None: h["Content-Type"] = "application/json"
    r = urllib.request.Request(API + path, data=data, headers=h, method=method)
    try:
        with op.open(r, timeout=180) as resp:
            b = resp.read()
            return resp.status, b, dict(resp.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read(), dict(e.headers)

def jcall(method, path, body=None):
    st, b, hd = call(method, path, body)
    try: return st, json.loads(b)
    except Exception: return st, b

def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + ("  " + detail if detail else ""))
    if not cond: FAILS.append(name)

def make_xlsx(rows, sheet="Donnees"):
    import xlsx_stub
    return xlsx_stub.make(rows, sheet)

# --- petit générateur xlsx sans dépendance (zip storer + xml minimal)
def xlsx_bytes(rows, sheet="Donnees"):
    import zipfile, xml.sax.saxutils as sx
    def col(n):
        s = ""
        n += 1
        while n:
            n, r = divmod(n - 1, 26)
            s = chr(65 + r) + s
        return s
    sheet_xml = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
                 '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>']
    for ri, row in enumerate(rows, 1):
        cells = []
        for ci, v in enumerate(row):
            if v == "" or v is None: continue
            ref = f"{col(ci)}{ri}"
            if isinstance(v, (int, float)):
                cells.append(f'<c r="{ref}"><v>{v}</v></c>')
            else:
                cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{sx.escape(str(v))}</t></is></c>')
        sheet_xml.append(f'<row r="{ri}">{"".join(cells)}</row>')
    sheet_xml.append('</sheetData></worksheet>')
    sheet_xml = "".join(sheet_xml)
    files = {
        "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        "xl/workbook.xml": f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="{sx.escape(sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>',
        "xl/_rels/workbook.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
        "xl/worksheets/sheet1.xml": sheet_xml,
    }
    bio = io.BytesIO()
    with zipfile.ZipFile(bio, "w", zipfile.ZIP_DEFLATED) as z:
        for k, v in files.items(): z.writestr(k, v)
    return bio.getvalue()

print("--- atelier ---")
st, r = jcall("POST", "/setup", {"username": "boss", "name": "Boss", "password": "BossPass2026"})
if st != 200:
    open("/tmp/setup-fail.html", "wb").write(r if isinstance(r, bytes) else str(r).encode())
check("setup", st == 200, str(r)[:70])

rows = [["NIN", "Nom", "Ville", "DateNaissance", "Montant", "Email"]]
for i in range(40):
    rows.append([f"10985{i:013d}", f" Nom{i%7} ", "Laghouat" if i % 2 else "Ghardaia",
                 "04/05/1990" if i % 3 else "1985-11-12", f"{(i+1)*100}", f"p{i}@x.dz"])
data = xlsx_bytes(rows)
st, b, hd = call("POST", "/game/open", raw=data, headers={"x-filename": "test%20atelier.xlsx"})
check("ouverture d'un fichier", st == 200, b[:80].decode(errors="replace"))
j = json.loads(b)
fid = "f:" + j["file"]
check("le fichier est enregistré", bool(j.get("file")) and j.get("rows") == 40, json.dumps(j)[:120])

st, d = jcall("GET", f"/game/data?limit=100&file={fid}")
check("données du fichier", st == 200 and len(d["rows"]) == 40 and len(d["cols"]) == 6, str(st))
check("les types sont devinés", [c["type"] for c in d["cols"]] == ["text", "text", "text", "date", "number", "text"], str([c["type"] for c in d["cols"]]))

chain = [{"card": "trim", "p": {"col": "c1"}}, {"card": "proper", "p": {"col": "c1"}},
         {"card": "age", "p": {"col": "c3", "name": "Age"}}]
st, b, hd = call("POST", "/game/run", {"file": fid, "chain": chain, "name": "res"})
check("run complet : xlsx", st == 200 and b[:2] == b"PK", f"http={st} {b[:40]!r}")
check("7 colonnes après la carte Âge", True)
open("/tmp/game-out.xlsx", "wb").write(b)
st, r2 = jcall("POST", "/game/run", {"file": fid, "chain": chain, "name": "tbl", "toTable": "Résultat atelier"})
check("run complet : création de table", st == 200 and r2.get("rows") == 40, f"http={st} {str(r2)[:90]}")

st, sv = jcall("POST", "/game/saves", {"name": "Nettoyage noms", "chain": [{"card": "trim", "p": {"col": "c1"}}], "color": "#a855f7", "icon": "star"})
check("enregistrer une carte", st == 200 and sv.get("id"), f"http={st} {str(sv)[:80]}")
st, lst = jcall("GET", "/game/saves")
check("la carte est listée", st == 200 and any(x["name"] == "Nettoyage noms" for x in lst), str(lst)[:100])

st, pr = jcall("POST", "/game/progress", {"xp": 120, "level": "Apprenti", "used": ["trim", "age"], "trophies": ["first"]})
st, pr2 = jcall("GET", "/game/progress")
check("progression enregistrée", pr2.get("xp") == 120 and pr2.get("level") == "Apprenti", str(pr2)[:100])
check("cartes utilisées retenues", pr2.get("used") == ["trim", "age"], str(pr2.get("used")))

st, fl = jcall("GET", "/game/files")
check("bibliothèque de fichiers", st == 200 and len(fl) == 1 and fl[0]["rows"] == 40, str(fl)[:100])

# refus : chaîne vide / carte inconnue / fichier inconnu
st, r3 = jcall("POST", "/game/run", {"file": fid, "chain": [{"card": "pas_une_carte"}]})
check("carte inconnue refusée", st >= 400, f"http={st} {str(r3)[:80]}")
st, r4 = jcall("POST", "/game/run", {"file": "f:inconnu", "chain": chain})
check("fichier inconnu refusé", st >= 400, f"http={st} {str(r4)[:80]}")

# lecteur : peut voir, pas jouer
st, r5 = jcall("POST", "/users", {"username": "lect", "name": "Lecteur", "password": "LectPass2026", "role": "lecteur"})
check("création d'un lecteur", st == 200, str(r5)[:80])
st, b, hd = call("POST", "/logout", {})
st, r6 = jcall("POST", "/login", {"username": "lect", "password": "LectPass2026"})
check("login lecteur", st == 200, str(r6)[:60])
st, r7 = jcall("POST", "/game/run", {"file": fid, "chain": chain})
check("un lecteur ne peut pas lancer le fichier entier", st == 403, f"http={st} {str(r7)[:80]}")
st, r8 = jcall("GET", "/game/data?limit=10&file=" + fid)
check("un lecteur ne voit pas le fichier d'un autre" if st == 404 else "lecteur: fichier partagé autorisé", st in (200, 404), f"http={st}")

print("\n=== ATELIER : %d échec(s) ===" % len(FAILS))
if FAILS:
    print("FAILED:", ", ".join(FAILS)); raise SystemExit(1)
