// Combo 1.1 — tests des cartes en plus (public/shared/cards-plus.js). Lancer : node test-cards-plus.js
const C = require('./public/shared/cards.js');
require('./public/shared/cards-plus.js');
let n = 0, bad = 0;
const ok = (name, cond, info) => { n++; if (!cond) { bad++; console.log('ÉCHEC', name, info || ''); } };
const base = () => ({ cols: [{ c: 'c0', name: 'Code', type: 'text' }, { c: 'c1', name: 'Nom', type: 'text' }, { c: 'c2', name: 'Etat', type: 'text' }, { c: 'c3', name: 'Montant', type: 'number' }, { c: 'c4', name: 'Date', type: 'date' }, { c: 'c5', name: 'Tel', type: 'text' }],
  rows: [['7', 'Benali', 'En paiement', '1200', '12/03/1958', '+213 661 12 34 56'], ['12', 'Saidi', 'Suspendu', '800', '05/07/1990', '0661-12-34-57'], ['7', 'Benali', '', '300', '01/01/2020', '661123458'], ['30', 'Hamdi', 'En paiement', '5400', '09/09/2010', '']] });
const run = (card, p) => C.apply(base(), [{ card, p }], {}).ds;
const col = (ds, name) => ds.rows.map(r => r[ds.cols.findIndex(c => c.name === name)]);

ok('27 cartes en plus, 100 au total', C.PLUS_COUNT === 27 && C.CARDS.length === 100, C.CARDS.length);
ok('ids uniques', new Set(C.CARDS.map(c => c.id)).size === C.CARDS.length);
for (const c of C.CARDS.filter(x => x.plus)) {
  ok(c.id + ' : libellés fr/ar', c.label.fr && c.label.ar && c.desc.fr && c.desc.ar);
  ok(c.id + ' : groupe connu', C.GROUPS.some(g => g.id === c.group), c.group);
  let threw = null; try { C.apply(base(), [{ card: c.id, p: {} }], {}); } catch (e) { threw = e.message; }
  ok(c.id + ' : sans réglages ne plante pas', !threw, threw);
}
ok('fillDown', JSON.stringify(col(run('fillDown', { col: 'c2' }), 'Etat')) === JSON.stringify(['En paiement', 'Suspendu', 'Suspendu', 'En paiement']));
ok('phoneDz', JSON.stringify(col(run('phoneDz', { col: 'c5' }), 'Tel')) === JSON.stringify(['0661123456', '0661123457', '0661123458', '']));
ok('padZeros', col(run('padZeros', { col: 'c0', n: 4 }), 'Code')[0] === '0007');
ok('mapValues', col(run('mapValues', { col: 'c2', rules: 'en paiement = Actif\nSuspendu = Bloqué' }), 'Etat').join('|') === 'Actif|Bloqué||Actif');
ok('emailFix', C.apply({ cols: [{ c: 'c0', name: 'E', type: 'text' }], rows: [[' A@B.Dz ']] }, [{ card: 'emailFix', p: { col: 'c0' } }], {}).ds.rows[0][0] === 'a@b.dz');
ok('greater', run('greater', { col: 'c3', v: 1000 }).rows.length === 2);
ok('less', run('less', { col: 'c3', v: 1000 }).rows.length === 2);
ok('dateAfter', run('dateAfter', { col: 'c4', d: '01/01/2000' }).rows.length === 2);
ok('dateBefore', run('dateBefore', { col: 'c4', d: '01/01/2000' }).rows.length === 2);
ok('ageOver 60', run('ageOver', { col: 'c4', n: 60 }).rows.length === 1);
ok('endsWith', run('endsWith', { col: 'c1', q: 'ALI' }).rows.length === 2);
ok('sampleN', run('sampleN', { n: 2 }).rows.length === 2 && JSON.stringify(run('sampleN', { n: 2 }).rows) === JSON.stringify(run('sampleN', { n: 2 }).rows), 'reproductible');
ok('topN', col(run('topN', { col: 'c3', n: 2, dir: 'desc' }), 'Montant').join('|') === '5400|1200');
ok('keepLatest', (() => { const d = run('keepLatest', { col: 'c0', date: 'c4' }); return d.rows.length === 3 && d.rows.some(r => r[3] === '300') && !d.rows.some(r => r[3] === '1200'); })());
ok('rankCol', col(run('rankCol', { col: 'c3', dir: 'desc' }), 'Rang').join('|') === '2|3|4|1');
ok('unpivot', (() => { const d = run('unpivot', { list: ['c3', 'c5'] }); return d.rows.length === 8 && d.cols.slice(-2).map(c => c.name).join('|') === 'Catégorie|Valeur'; })());
ok('headerRow', (() => { const d = run('headerRow', { n: 2 }); return d.cols[1].name === 'Benali' && d.rows.length === 3; })());
ok('colsEqual', col(C.apply(base(), [{ card: 'colsEqual', p: { a: 'c1', b: 'c1' } }], {}).ds, 'Identiques ?').every(v => v === 'OUI'));
ok('ifThen', col(run('ifThen', { col: 'c2', op: 'eq', v: 'suspendu', yes: 'À vérifier', no: 'OK' }), 'Résultat').join('|') === 'OK|À vérifier|OK|OK');
ok('ifThen > nombre', col(run('ifThen', { col: 'c3', op: 'gt', v: '1000', yes: 'gros', no: 'petit' }), 'Résultat').join('|') === 'gros|petit|petit|gros');
ok('buckets', col(run('buckets', { col: 'c3', cuts: '1000, 5000' }), 'Tranche').join('|') === '1000 – 4999|< 1000|< 1000|5000 +');
ok('runningTotal', col(run('runningTotal', { col: 'c3' }), 'Cumul').join('|') === '1200|2000|2300|7700');
ok('sumCols', col(run('sumCols', { list: ['c0', 'c3'], fn: 'sum' }), 'Total').join('|') === '1207|812|307|5430');
ok('countOf', col(run('countOf', { col: 'c0' }), 'Nombre de fois').join('|') === '2|1|2|1');
ok('lenCol', col(run('lenCol', { col: 'c1' }), 'Longueur').join('|') === '6|5|6|5');
ok('groupCalcCol', run('groupCalcCol', { col: 'c1', val: 'c3', fn: 'sum' }).rows.map(r => r[6]).join('|') === '1500|800|1500|5400');
ok('groupStats', (() => { const d = run('groupStats', { col: 'c2', val: 'c3', fn: 'sum' }); return d.cols.map(c => c.name).join('|') === 'Etat|Nombre|Total Montant' && d.rows[0].join('|') === 'En paiement|2|6600'; })());
ok('pivot', (() => { const d = run('pivot', { col: 'c1', col2: 'c2' }); const last = d.rows[d.rows.length - 1]; return d.cols[0].name === 'Nom' && last[0] === 'TOTAL' && last[last.length - 1] === '4'; })());
ok('pivot somme', (() => { const d = run('pivot', { col: 'c1', col2: 'c2', val: 'c3' }); return d.rows[d.rows.length - 1].slice(-1)[0] === '7700'; })());
ok('combo enchaîné : âge → tranches → résumé', (() => { const d = C.apply(base(), [{ card: 'age', p: { col: 'c4' } }, { card: 'buckets', p: { col: 'c6', cuts: '18,60' } }, { card: 'groupStats', p: { col: 'c7' } }], {}).ds; return d.rows.length >= 2 && d.cols[0].name === 'Tranche'; })());
console.log(`\n=== CARTES EN PLUS : ${n} vérifications, ${bad} échec(s) ===`);
process.exit(bad ? 1 : 0);
