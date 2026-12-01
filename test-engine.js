/* Test du moteur de cartes — chaque carte est jouée sur un jeu réaliste et son
 * résultat est vérifié (pas seulement « ça ne plante pas »).
 *   node test-engine.js
 */
const C = require('./public/shared/cards.js');

let pass = 0; const fails = [];
function ok(name, cond, detail) {
  if (cond) { pass++; return; }
  fails.push(name + (detail ? '  → ' + detail : ''));
}
function base() {
  return {
    cols: [
      { c: 'c1', name: 'NIN', type: 'text' },
      { c: 'c2', name: 'Nom', type: 'text' },
      { c: 'c3', name: 'Ville', type: 'text' },
      { c: 'c4', name: 'DateNaissance', type: 'date' },
      { c: 'c5', name: 'Montant', type: 'text' },
      { c: 'c6', name: 'Email', type: 'text' },
    ],
    rows: [
      ['109851234567890123', ' Benali ', 'Laghouat', '04/05/1990', '1 200,50', 'ali@x.dz'],
      ['109911234567890123', 'Benali', 'laghouat', '1990-05-04', '300', 'ALI@X.DZ'],
      ['110011234567890123', 'Cherif', 'Ghardaia', '12/11/1985', 'abc', 'ch@x.dz'],
      ['110021234567890123', 'Cherif', 'Ghardaia', '', '', ''],
      ['', 'Zeroual', 'Alger', '01/01/2001', '0', 'z@x.dz'],
    ],
  };
}
function other() {
  return {
    cols: [{ c: 'o1', name: 'E-mail', type: 'text' }, { c: 'o2', name: 'Score', type: 'number' }],
    rows: [['ali@x.dz', 10], ['ch@x.dz', 20], ['zz@x.dz', 30]],
  };
}
const run = (id, p, ds, ctx) => C.apply(ds || base(), [{ card: id, p: p || {} }], Object.assign({ other: () => other() }, ctx || {})).ds;

const cases = {
  trim: { p: { col: 'c2' }, chk: d => d.rows[0][1] === 'Benali' },
  spacesIn: { p: { col: 'c2' }, chk: d => d.rows[0][1] === 'Benali' },
  upper: { p: { col: 'c3' }, chk: d => d.rows[0][2] === 'LAGHOUAT' },
  lower: { p: { col: 'c6' }, chk: d => d.rows[2][5] === 'ch@x.dz' },
  proper: { p: { col: 'c3' }, chk: d => d.rows[1][2] === 'Laghouat' },
  accents: { p: { col: 'c2' }, chk: d => C.apply({ cols: [{ c: 'c2', name: 'Nom', type: 'text' }], rows: [['Éléonore']] }, [{ card: 'accents', p: { col: 'c2' } }]).ds.rows[0][0] === 'Eleonore' },
  digits: { p: { col: 'c5' }, chk: d => d.rows[0][4] === '120050' },
  replace: { p: { col: 'c3', find: 'Lag', to: 'LGH' }, chk: d => d.rows[0][2] === 'LGHhouat' },
  fill: { p: { col: 'c4', to: 'N/C' }, chk: d => d.rows[3][3] === 'N/C' },
  noEmpty: { chk: d => d.rows.length === 5 },
  dedupe: { ds: () => ({ cols: [{ c: 'c1', name: 'a', type: 'text' }, { c: 'c2', name: 'b', type: 'text' }], rows: [['x', '1'], ['x', '1'], [' Y ', '2'], ['y', '2']] }), chk: d => d.rows.length === 2 },
  dedupeCol: { p: { col: 'c2' }, chk: d => d.rows.length === 3 },
  trimAll: { chk: d => d.rows[0][1] === 'Benali' },
  invisible: { chk: d => C.apply({ cols: [{ c: 'c1', name: 'a', type: 'text' }], rows: [['\u00a0x\u00a0']] }, [{ card: 'invisible', p: { col: 'c1' } }]).ds.rows[0][0] === 'x' },

  contains: { p: { col: 'c3', q: 'lagh' }, chk: d => d.rows.length === 2 },
  notContains: { p: { col: 'c3', q: 'lagh' }, chk: d => d.rows.length === 3 },
  equals: { p: { col: 'c3', q: 'alger' }, chk: d => d.rows.length === 1 },
  starts: { p: { col: 'c2', q: 'ben' }, chk: d => d.rows.length === 2 },
  emptyRows: { p: { col: 'c1' }, chk: d => d.rows.length === 1 },
  notEmpty: { p: { col: 'c1' }, chk: d => d.rows.length === 4 },
  regex: { p: { col: 'c6', re: '@x\\.dz$' }, chk: d => d.rows.length === 4 },
  between: { p: { col: 'c5', min: 250, max: 1300 }, chk: d => d.rows.length === 2 },
  dupesOnly: { ds: () => ({ cols: [{ c: 'c1', name: 'a', type: 'text' }], rows: [['x'], ['x'], ['y']] }), chk: d => d.rows.length === 2 && d.rows.every(r => r[0] === 'x') },

  sortAsc: { p: { col: 'c2' }, chk: d => d.rows[0][1].trim() === 'Benali' && d.rows[4][1] === 'Zeroual' },
  sortDesc: { p: { col: 'c2' }, chk: d => d.rows[0][1] === 'Zeroual' },
  sortNum: { p: { col: 'c5', dir: 'desc' }, chk: d => C.toNum(d.rows[0][4]) === 1200.5 },
  sortDate: { p: { col: 'c4' }, chk: d => C.d8(d.rows[0][3]) === '19851112' },
  sortLength: { p: { col: 'c2' }, chk: d => d.rows[0][1].trim().length <= d.rows[4][1].trim().length },
  reverse: { chk: d => d.rows[0][1] === 'Zeroual' },
  firstN: { p: { n: 2 }, chk: d => d.rows.length === 2 },
  lastN: { p: { n: 2 }, chk: d => d.rows.length === 2 && d.rows[1][1] === 'Zeroual' },
  everyNth: { p: { n: 2 }, chk: d => d.rows.length === 3 },

  keepCols: { p: { list: ['c2', 'c3'] }, chk: d => d.cols.length === 2 && d.rows[0][1] === 'Laghouat' },
  dropCols: { p: { list: ['c1', 'c5', 'c6'] }, chk: d => d.cols.length === 3 },
  renameCol: { p: { col: 'c2', name: 'Nom de famille' }, chk: d => d.cols[1].name === 'Nom de famille' },
  copyCol: { p: { col: 'c2', name: 'Copie' }, chk: d => d.cols.length === 7 && d.rows[0][6] === ' Benali ' },
  splitCol: { p: { col: 'c6', sep: '@' }, chk: d => d.cols.length === 8 && d.rows[0][7] === 'x.dz' },
  mergeCols: { p: { a: 'c2', b: 'c3', sep: ' / ' }, chk: d => d.rows[0][6] === 'Benali / Laghouat' },
  leftN: { p: { col: 'c2', n: 3 }, chk: d => String(d.rows[0][1]).trim() === 'Be' },
  rightN: { p: { col: 'c6', n: 2 }, chk: d => d.rows[0][5] === 'dz' },
  prefix: { p: { col: 'c3', t: '# ' }, chk: d => d.rows[0][2] === '# Laghouat' },
  suffix: { p: { col: 'c3', t: ' (DZ)' }, chk: d => d.rows[0][2] === 'Laghouat (DZ)' },
  moveFirst: { p: { col: 'c3' }, chk: d => d.cols[0].c === 'c3' && d.rows[0][0] === 'Laghouat' },

  constCol: { p: { name: 'Source', value: 'RG' }, chk: d => d.cols.length === 7 && d.rows[1][6] === 'RG' },
  arith: { p: { a: 'c5', op: '*', b: 'c5', name: 'Carre' }, chk: d => C.toNum(d.rows[0][6]) === 1441200.25 },
  roundCol: { p: { col: 'c5', n: 0 }, chk: d => C.toNum(d.rows[0][4]) === 1201 },
  toNumber: { p: { col: 'c5' }, chk: d => d.rows[0][4] === 1200.5 && d.rows[2][4] === '' },
  age: { p: { col: 'c4', name: 'Âge', at: '2026-06-01' }, chk: d => C.toNum(d.rows[0][6]) === 36 },
  extract: { p: { col: 'c4', part: 'year' }, chk: d => C.toNum(d.rows[0][6]) === 1990 },
  dateFmt: { p: { col: 'c4', style: 'iso' }, chk: d => d.rows[0][3] === '1990-05-04' && d.rows[1][3] === '1990-05-04' },
  daysBetween: { p: { a: 'c4', b: 'c4', name: 'Jours' }, chk: d => C.toNum(d.rows[0][6]) === 0 },
  percent: { p: { col: 'c5', name: 'Part' }, chk: d => C.toNum(d.rows[0][6]) === 80 },
  maskNin: { p: { col: 'c1', keep: 4 }, chk: d => d.rows[0][0].startsWith('1098') && d.rows[0][0].includes('*') },

  joinLeft: { p: { col: 'c6', ocol: 'o1' }, chk: d => d.cols.length === 7 && d.rows[0][6] === 10 && d.rows[4][6] === '' },
  joinInner: { p: { col: 'c6', ocol: 'o1' }, chk: d => d.rows.length === 3 },
  lookup: { p: { col: 'c6', ocol: 'o1', vcol: 'o2', name: 'Score' }, chk: d => d.rows[2][6] === 20 },
  present: { p: { col: 'c6', ocol: 'o1' }, chk: d => d.rows[0][6] === 'OUI' && d.rows[4][6] === 'NON' },
  appendRows: { chk: d => d.rows.length === 8 },
  conflicts: { p: { col: 'c6', ocol: 'o1', vhere: 'c2', vcol: 'o2' }, chk: d => d.rows.length === 3 },

  groupCount: { p: { col: 'c3' }, chk: d => d.rows.length === 4 && d.rows[0][1] === 2 },
  groupSum: { p: { col: 'c3', val: 'c5', agg: 'sum' }, chk: d => d.rows.find(r => r[0] === 'Laghouat')[1] === 1200.5 },
  distinct: { p: { col: 'c2' }, chk: d => d.rows.length === 3 },
  topValues: { p: { col: 'c3', n: 2 }, chk: d => d.rows.length === 2 },
  totalRow: { chk: d => d.rows.length === 6 && d.rows[5][0] === 'TOTAL' },
  countAll: { chk: d => d.rows.length === 1 && d.rows[0][0] === 5 },
  profile: { chk: d => d.rows.length === 6 && d.cols.length === 5 },
  splitByValue: { p: { col: 'c3', mode: 'sheet' }, chk: d => d.split && d.split.col === 'c3' },
  countByYear: { p: { col: 'c4' }, chk: d => d.rows.length === 4 },

  magic: { p: { name: 'Mineur', formula: 'SI([Montant]>500;"Cher";"Non")' }, chk: d => d.rows[0][6] === 'Cher' },
  concatRow: { chk: d => d.rows[0][0].includes('Benali') && d.cols.length === 1 },
  transpose: { chk: d => d.rows.length === 6 },
  toDate: { p: { col: 'c4' }, chk: d => d.cols[3].type === 'date' && d.rows[0][3] === '04/05/1990' },
  toText: { p: { col: 'c5' }, chk: d => d.cols[4].type === 'text' },
};

console.log('--- moteur de cartes ---');
ok('73 cartes déclarées', C.CARDS.length === 73, 'reçu ' + C.CARDS.length);
const ids = C.CARDS.map(c => c.id);
ok('aucun identifiant en double', new Set(ids).size === ids.length);
for (const c of C.CARDS) {
  ok('carte ' + c.id + ' a un libellé français et arabe', !!(c.label && c.label.fr && c.label.ar), JSON.stringify(c.label));
  ok('carte ' + c.id + ' a un groupe valide', C.GROUPS.some(g => g.id === c.group), c.group);
  const cs = cases[c.id];
  ok('carte ' + c.id + ' a un cas de test', !!cs, 'manquant dans cases{}');
  if (!cs) continue;
  let res, err = null;
  try { res = run(c.id, cs.p, cs.ds ? cs.ds() : undefined); } catch (e) { err = e; }
  ok('carte ' + c.id + ' s’exécute', !err, err && err.message);
  if (err) continue;
  let good = false, gerr = null;
  try { good = cs.chk(res); } catch (e) { gerr = e; }
  ok('carte ' + c.id + ' produit le résultat attendu', good, gerr ? gerr.message : JSON.stringify(res.rows.slice(0, 2)));
}

// chaînes, combos, cas limites
console.log('--- chaînes et combos ---');
{
  const ds = base();
  const r = C.apply(ds, [
    { card: 'trim', p: { col: 'c2' } },
    { card: 'proper', p: { col: 'c2' } },
    { card: 'dedupeCol', p: { col: 'c2' } },
    { card: 'sortAsc', p: { col: 'c2' } },
    { card: 'fill', p: { col: 'c4', to: '-' } },
  ]).ds;
  ok('chaîne de 5 cartes : 3 noms uniques triés', r.rows.length === 3 && r.rows[0][1] === 'Benali' && r.rows[2][1] === 'Zeroual', JSON.stringify(r.rows.map(x => x[1])));
  ok('chaîne : la dernière carte s’applique aussi', r.rows.every(x => x[3] !== ''), JSON.stringify(r.rows.map(x => x[3])));
}
{
  const r = C.apply(base(), [{ card: 'trim', p: { col: 'c2' }, off: true }]).ds;
  ok('une carte en pause ne s’applique pas', r.rows[0][1] === ' Benali ', JSON.stringify(r.rows[0][1]));
}
{
  let threw = false;
  try { C.apply(base(), [{ card: 'nope' }]); } catch (e) { threw = true; }
  ok('une carte inconnue lève une erreur', threw);
}
{
  const saved = [{ id: 1, name: 'Mon combo', chain: [{ card: 'trim', p: { col: 'c2' } }, { card: 'upper', p: { col: 'c2' } }] }];
  const r = C.apply(base(), [{ card: 'saved:1' }], { saved }).ds;
  ok('une carte personnalisée rejoue sa chaîne', r.rows[0][1] === 'BENALI', JSON.stringify(r.rows[0][1]));
}
{
  const r = C.apply(base(), [{ card: 'magic', p: { formula: 'GAUCHE([Nom];3)&"/"&ANNEE([DateNaissance])' } }]).ds;
  ok('formule FR avec & et fonctions', String(r.rows[0][6]).trim() === 'Be/1990', JSON.stringify(r.rows[0][6]));
}
{
  const r = C.apply(base(), [{ card: 'magic', p: { formula: 'ARRONDI([Montant]*2;1)' } }]).ds;
  ok('formule arithmétique et arrondi', r.rows[0][6] === 2401, JSON.stringify(r.rows[0][6]));
}
{
  const r = C.apply({ cols: [{ c: 'c1', name: 'x', type: 'text' }], rows: [] }, [{ card: 'sortAsc', p: { col: 'c1' } }]).ds;
  ok('table vide : aucune erreur', r.rows.length === 0);
}
{
  const r = C.apply(base(), [{ card: 'sortAsc', p: { col: 'INTROUVABLE' } }]).ds;
  ok('colonne inconnue : la carte est ignorée', r.rows.length === 5);
}
{
  const r = C.apply(base(), [{ card: 'magic', p: { formula: 'INCONNUE(1)' } }]).ds;
  ok('formule invalide : #ERREUR, pas de plantage', r.rows[0][6] === '#ERREUR', JSON.stringify(r.rows[0][6]));
}
{
  const s = C.suggest(base());
  ok('suggestions non vides', s.length > 0, JSON.stringify(s.map(x => x.card)));
  ok('suggestion de doublons détectée', s.some(x => x.card === 'dedupe'));
}
{
  const g = C.guessKey(base(), other());
  ok('rapprochement deviné e-mail ↔ E-mail', g && g.col === 'c6' && g.ocol === 'o1', JSON.stringify(g));
}

console.log('\n=== MOTEUR : ' + pass + ' vérifications, ' + fails.length + ' échec(s) ===');
if (fails.length) { for (const f of fails) console.log('FAIL ' + f); process.exit(1); }
