// Combo 1.1 — tests du croisement de plusieurs fichiers (public/shared/crossflow.js). Lancer : node test-crossflow.js
const F = require('./public/shared/crossflow.js');
let n = 0, bad = 0; const ok = (name, c, info) => { n++; if (!c) { bad++; console.log('ÉCHEC', name, info || ''); } };
const ds = (name, cols, rows) => ({ name, cols: cols.map((c, i) => ({ c: 'c' + i, name: c, type: 'text' })), rows });
const staff = ds('personnel', ['Matricule', 'Nom', 'Email'], [['M1', 'Benali', 'a@x.dz'], ['M2', 'Saidi', 'b@x.dz'], ['M3', 'Hamdi', 'C@X.DZ'], ['M4', 'Kaci', '']]);
const train = ds('formations', ['E-mail', 'Formation'], [[' a@x.dz', 'Excel'], ['c@x.dz', 'Sécurité'], ['z@x.dz', 'Accueil']]);
const pay = ds('paie', ['Matricule', 'Salaire', 'Nom'], [['m1', '50000', 'Benali'], ['M2', '61000', 'Saidi'], ['M9', '1', 'X']]);
const data = { s: staff, t: train, p: pay };
const L = (a, ca, b, cb, mode) => ({ id: a + b + mode, a, ca, b, cb, mode });
const col = (d, name) => d.rows.map(r => r[d.cols.findIndex(c => c.name === name)]);

const c = F.counts(staff, 'c2', train, 'c0'); ok('counts', c.both === 2 && c.onlyA === 2 && c.onlyB === 1, JSON.stringify(c));
const g = F.guess(staff, train); ok('guess picks Email ↔ E-mail', g && g.a === 'c2' && g.b === 'c0', JSON.stringify(g));
ok('guess picks Matricule ↔ Matricule', (F.guess(staff, pay) || {}).a === 'c0');
let r = F.run(data, { main: 's', links: [L('s', 'c2', 't', 'c0', 'both')] }).ds;
ok('both: rows in both + columns', r.rows.length === 2 && col(r, 'Formation').join('|') === 'Excel|Sécurité');
r = F.run(data, { main: 's', links: [L('s', 'c2', 't', 'c0', 'all')] }).ds;
ok('all: everyone + infos', r.rows.length === 4 && col(r, 'Formation').join('|') === 'Excel||Sécurité|');
r = F.run(data, { main: 's', links: [L('s', 'c2', 't', 'c0', 'missing')] }).ds;
ok('missing', r.rows.length === 2 && col(r, 'Nom').join('|') === 'Saidi|Kaci' && r.cols.length === 3);
r = F.run(data, { main: 's', links: [L('s', 'c2', 't', 'c0', 'flag')] }).ds;
ok('flag', col(r, 'Dans formations').join('|') === 'OUI|NON|OUI|NON');
r = F.run(data, { main: 't', links: [L('s', 'c2', 't', 'c0', 'missing')] }).ds;
ok('reverse: start from the other file', r.rows.length === 1 && r.rows[0][1] === 'Accueil');
const three = F.run(data, { main: 's', links: [L('s', 'c2', 't', 'c0', 'all'), L('s', 'c0', 'p', 'c0', 'both')] });
r = three.ds;
ok('3 files: chain', r.rows.length === 2 && col(r, 'Salaire').join('|') === '50000|61000' && col(r, 'Formation').join('|') === 'Excel|');
ok('name clash suffixed', r.cols.some(c => c.name === 'Nom (paie)'));
ok('origin of columns', r.cols.find(c => c.name === 'Salaire').src === 'p' && r.cols[0].src === 's');
r = F.run(data, { main: 'p', links: [L('s', 'c2', 't', 'c0', 'all'), L('s', 'c0', 'p', 'c0', 'all')] }).ds;
ok('chain through a middle file (paie → personnel → formations)', r.rows.length === 3 && col(r, 'Formation').join('|') === 'Excel||');
const un = F.run(data, { main: 's', links: [L('t', 'c0', 'p', 'c1', 'both')] });
ok('link not connected to the start is reported', un.steps.some(s => s.unreached) && un.ds.rows.length === 4);

/* ---------------- requêtes « comme Access » ---------------- */
const Q = (plan) => F.query(data, plan).ds;
const J = (a, ca, b, cb, join, more) => ({ id: a + b + join, a, b, keys: [{ ca, cb }, ...(more || [])], join });
const names = d => d.cols.map(c => c.name).join(',');
r = Q({ main: 's', links: [J('s', 'c2', 't', 'c0', 'inner')] }); ok('Q inner = legacy both', r.rows.length === 2 && col(r, 'Formation').join('|') === 'Excel|Sécurité' && !names(r).includes('E-mail'), names(r));
r = Q({ main: 's', links: [{ id: 'x', a: 's', ca: 'c2', b: 't', cb: 'c0', mode: 'all' }] }); ok('Q accepts legacy mode', r.rows.length === 4);
r = Q({ main: 's', links: [J('s', 'c2', 't', 'c0', 'right')] }); ok('Q right join keeps every row of b', r.rows.length === 3 && col(r, 'Formation').join('|') === 'Excel|Sécurité|Accueil' && col(r, 'Nom').join('|') === 'Benali|Hamdi|', JSON.stringify(r.rows));
r = Q({ main: 's', links: [J('s', 'c2', 't', 'c0', 'full')] }); ok('Q full join', r.rows.length === 5);
r = Q({ main: 's', links: [J('s', 'c2', 't', 'c0', 'antiB')] }); ok('Q unmatched b', r.rows.length === 1 && names(r) === 'E-mail,Formation' && r.rows[0][1] === 'Accueil', names(r));
r = Q({ main: 't', links: [J('s', 'c2', 't', 'c0', 'left')] }); ok('Q join relative to the link, not the start (all of personnel even from formations)', r.rows.length === 4, r.rows.length);
// one-to-many: every match, not only the first
const pays = ds('paiements', ['Mat', 'Mois', 'Net'], [['M1', '01', '100'], ['M1', '02', '110'], ['M2', '01', '90']]);
const d2 = { s: staff, y: pays };
r = F.query(d2, { main: 's', links: [J('s', 'c0', 'y', 'c0', 'inner')] }).ds; ok('Q one-to-many returns all matches', r.rows.length === 3 && col(r, 'Mois').join('|') === '01|02|01');
// composite key
const a2 = ds('a', ['Nom', 'Prénom', 'X'], [['Ali', 'Amine', '1'], ['Ali', 'Sara', '2']]), b2 = ds('b', ['Nom', 'Prénom', 'Y'], [['ali', 'sara', 'ok']]);
r = F.query({ a: a2, b: b2 }, { main: 'a', links: [J('a', 'c0', 'b', 'c0', 'inner', [{ ca: 'c1', cb: 'c1' }])] }).ds; ok('Q composite key', r.rows.length === 1 && r.rows[0][2] === '2' && col(r, 'Y')[0] === 'ok');
ok('counts with a composite key', JSON.stringify(F.counts(a2, ['c0', 'c1'], b2, ['c0', 'c1'])) === '{"both":1,"onlyA":1,"onlyB":0}');
// field grid: show, sort, criteria, Or row, alias, expression
const big = ds('big', ['Nom', 'Wilaya', 'Salaire', 'Embauche'], [['A', 'Alger', '50000', '2019-03-01'], ['B', 'Oran', '61 000', '15/06/2021'], ['C', 'Alger', '40000', '2022-01-10'], ['D', '', '30000', ''], ['E', 'Blida', '70000', '01/01/2018']]);
const QB = plan => F.query({ g: big }, { main: 'g', links: [], ...plan }).ds;
r = QB({ fields: [{ src: 'g', col: 'c0' }, { src: 'g', col: 'c2', crit: '>45000', sort: 'desc' }] }); ok('grid: criteria number + sort desc', col(r, 'Nom').join('') === 'EBA', col(r, 'Nom').join(''));
r = QB({ fields: [{ src: 'g', col: 'c0' }, { src: 'g', col: 'c1', crit: 'Alger', show: false }, { src: 'g', col: 'c1', or: 'Blida', show: false }] });
ok('grid: Critères row OR Ou row', col(r, 'Nom').join('') === 'ACE' && r.cols.length === 1, col(r, 'Nom').join(''));
r = QB({ fields: [{ src: 'g', col: 'c0', alias: 'Agent' }, { src: 'g', col: 'c3', crit: 'Entre 01/01/2019 Et 31/12/2021' }] }); ok('grid: Entre dates (mixed formats) + alias', col(r, 'Agent').join('') === 'AB', names(r) + col(r, 'Agent').join(''));
r = QB({ fields: [{ src: 'g', col: 'c0' }, { src: 'g', col: 'c1', crit: 'Est Null' }] }); ok('grid: Est Null', col(r, 'Nom').join('') === 'D');
r = QB({ fields: [{ src: 'g', col: 'c0' }, { src: 'g', col: 'c1', crit: 'Dans (oran;blida)' }] }); ok('grid: Dans (…)', col(r, 'Nom').join('') === 'BE');
r = QB({ fields: [{ src: 'g', col: 'c0' }, { src: 'g', col: 'c1', crit: 'Pas Alger Et Pas Null' }] }); ok('grid: Pas … Et Pas Null', col(r, 'Nom').join('') === 'BE', col(r, 'Nom').join(''));
r = QB({ fields: [{ src: 'g', col: 'c0', crit: 'Comme "[AB]*" Ou C' }] }); ok('grid: Comme + Ou', col(r, 'Nom').join('') === 'C', col(r, 'Nom').join(''));
r = QB({ fields: [{ src: 'g', col: 'c0' }, { expr: 'Annuel: [Salaire]*12', crit: '>=600000' }] }); ok('grid: calculated field + criteria on it', col(r, 'Annuel').join('|') === '600000|732000|840000' && r.cols[1].type === 'number', JSON.stringify(r.rows));
r = QB({ fields: [{ expr: 'Statut: IIf([Salaire]>45000;"haut";"bas")' }] }); ok('grid: IIf expression', col(r, 'Statut').join(',') === 'haut,haut,bas,bas,haut');
r = QB({ fields: [{ src: 'g', col: 'c1', sort: 'asc' }], distinct: true }); ok('distinct values', col(r, 'Wilaya').join(',') === ',Alger,Blida,Oran', col(r, 'Wilaya').join(','));
r = QB({ fields: [{ src: 'g', col: 'c0' }, { src: 'g', col: 'c2', sort: 'desc' }], top: { n: 2 } }); ok('top N', col(r, 'Nom').join('') === 'EB');
r = QB({ fields: [{ src: 'g', col: 'c0' }, { src: 'g', col: 'c2', sort: 'asc' }], top: { n: 40, pct: true } }); ok('top %', col(r, 'Nom').join('') === 'DC');
// totals
r = QB({ type: 'totals', fields: [{ src: 'g', col: 'c1', agg: 'group', sort: 'asc', crit: 'Pas Null' }, { src: 'g', col: 'c2', agg: 'sum' }, { src: 'g', col: 'c0', agg: 'count' }, { src: 'g', col: 'c2', agg: 'avg', alias: 'Moy' }] });
ok('totals: group by + Somme/Compte/Moyenne', names(r) === 'Wilaya,Somme de Salaire,Compte de Nom,Moy' && JSON.stringify(r.rows) === '[["Alger",90000,2,45000],["Blida",70000,1,70000],["Oran",61000,1,61000]]', names(r) + JSON.stringify(r.rows));
r = QB({ type: 'totals', fields: [{ src: 'g', col: 'c1', agg: 'group' }, { src: 'g', col: 'c2', agg: 'sum', crit: '>65000' }] }); ok('totals: criteria on a total (HAVING)', JSON.stringify(r.rows) === '[["Alger",90000],["Blida",70000]]', JSON.stringify(r.rows));
r = QB({ type: 'totals', fields: [{ src: 'g', col: 'c2', agg: 'max' }, { src: 'g', col: 'c3', agg: 'min' }, { src: 'g', col: 'c1', agg: 'where', crit: 'Alger' }] }); ok('totals: Où (where) + Min/Max', JSON.stringify(r.rows) === '[["50000","2019-03-01"]]' && r.cols.length === 2, JSON.stringify(r.rows));
// crosstab
r = F.query(d2, { type: 'crosstab', main: 's', links: [J('s', 'c0', 'y', 'c0', 'inner')], fields: [{ src: 's', col: 'c1', xt: 'row' }, { src: 'y', col: 'c1', xt: 'col' }, { src: 'y', col: 'c2', xt: 'val', agg: 'sum' }] }).ds;
ok('crosstab', names(r) === 'Nom,Total de Net,01,02' && JSON.stringify(r.rows) === '[["Benali",210,100,110],["Saidi",90,90,""]]', names(r) + JSON.stringify(r.rows));
let thrown = ''; try { QB({ type: 'crosstab', fields: [{ src: 'g', col: 'c0', xt: 'row' }] }); } catch (e) { thrown = e.message; } ok('crosstab needs roles', thrown === 'crosstab_roles');
// duplicates
const dup = ds('d', ['Mat', 'Nom', 'Ville'], [['M1', 'Ali', 'X'], ['M2', 'Sara', 'Y'], ['m1', 'Ali ', 'Z'], ['M3', 'Sara', 'W']]);
r = F.query({ d: dup }, { type: 'dups', main: 'd', fields: [{ src: 'd', col: 'c0', key: true }, { src: 'd', col: 'c2' }] }).ds; ok('duplicates on a key', col(r, 'Ville').join('') === 'XZ' && col(r, 'Nombre').join('') === '22', JSON.stringify(r.rows));
r = F.query({ d: dup }, { type: 'dups', main: 'd', fields: [{ src: 'd', col: 'c1', key: true }] }).ds; ok('duplicates on a name', r.rows.length === 4);
// union
const u1 = ds('janvier', ['Mat', 'Net'], [['M1', '1'], ['M2', '2']]), u2 = ds('fevrier', ['NET', 'Mat', 'Note'], [['3', 'M1', 'x'], ['2', 'M2', '']]);
r = F.query({ j: u1, f: u2 }, { type: 'union', nodes: ['j', 'f'] }).ds; ok('union: same names aligned + Source', names(r) === 'Mat,Net,Note,Source' && r.rows.length === 4 && r.rows[2].join('|') === 'M1|3|x|fevrier', names(r) + JSON.stringify(r.rows));
r = F.query({ j: u1, f: { ...u2, cols: u2.cols.slice(0, 2), rows: u2.rows.map(x => x.slice(0, 2)) } }, { type: 'union', nodes: ['j', 'f'], unionAll: false }).ds; ok('union without duplicates', r.rows.length === 3, JSON.stringify(r.rows));
r = F.query({ j: u1, f: u2 }, { type: 'union', nodes: ['j', 'f'], fields: [{ src: '@u', col: 'c0' }, { src: '@u', col: 'c1', crit: '>=2', sort: 'desc' }] }).ds; ok('union + grid', col(r, 'Mat').join('') === 'M1M2M2', JSON.stringify(r.rows));
// safety
thrown = ''; try { F.query({ a: ds('a', ['k'], Array.from({ length: 300 }, () => ['x'])), b: ds('b', ['k'], Array.from({ length: 300 }, () => ['x'])) }, { main: 'a', links: [J('a', 'c0', 'b', 'c0', 'inner')] }, { cap: 50000 }); } catch (e) { thrown = e.message; }
ok('row cap on exploding joins', thrown === 'too_many_rows');
// SQL view
const sq = F.sql(data, { main: 's', links: [J('s', 'c0', 'p', 'c0', 'left')], fields: [{ src: 's', col: 'c1', sort: 'asc' }, { src: 'p', col: 'c1', crit: 'Entre 1 Et 60000' }], distinct: true, top: { n: 10 } });
ok('SQL view', sq.startsWith('SELECT DISTINCT TOP 10 [personnel].[Nom], [paie].[Salaire]\nFROM [personnel]\n  LEFT JOIN [paie] ON [personnel].[Matricule] = [paie].[Matricule]\nWHERE [paie].[Salaire] BETWEEN 1 AND 60000\nORDER BY [personnel].[Nom];'), sq);
ok('SQL crosstab', F.sql(d2, { type: 'crosstab', main: 's', links: [J('s', 'c0', 'y', 'c0', 'inner')], fields: [{ src: 's', col: 'c1', xt: 'row' }, { src: 'y', col: 'c1', xt: 'col' }, { src: 'y', col: 'c2', xt: 'val', agg: 'sum' }] }).startsWith('TRANSFORM Sum([paiements].[Net])'));
console.log(`\n=== CROISER : ${n} vérifications, ${bad} échec(s) ===`); process.exit(bad ? 1 : 0);
