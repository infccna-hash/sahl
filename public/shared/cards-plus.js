/* Combo 1.1 — cartes en plus. Elles s'ajoutent au moteur (cards.js) sans le modifier :
 * même format, mêmes groupes, chargées après lui dans le navigateur et par le serveur.
 * Navigateur : <script src="/shared/cards-plus.js"> après cards.js. Node : require('../public/shared/cards-plus.js').
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cards.js'));
  else factory(root.SahlCards);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  if (!C || C.__plus) return C;
  C.__plus = true;

  const S = v => (v == null ? '' : String(v));
  const L = (fr, ar) => ({ fr, ar });
  const { fold, toNum, toDate, fmtDate, age } = C;
  const colIndex = (ds, code) => ds.cols.findIndex(c => c.c === code);
  const newCode = ds => { let n = ds.cols.length; while (ds.cols.some(c => c.c === 'c' + n)) n++; return 'c' + n; };
  const uniqueName = (ds, name) => { let n = S(name).trim() || 'Colonne', i = 2; const b = n; while (ds.cols.some(c => c.name.toLowerCase() === n.toLowerCase())) n = `${b} ${i++}`; return n; };
  function addCol(ds, name, type, at) {
    const c = newCode(ds), col = { c, name: uniqueName(ds, name), type: type || 'text' };
    const pos = at == null ? ds.cols.length : at;
    ds.cols.splice(pos, 0, col); for (const r of ds.rows) r.splice(pos, 0, '');
    return pos;
  }
  const isEmpty = v => v == null || S(v).trim() === '';
  const fmtN = n => (Number.isFinite(n) ? String(Math.round(n * 1e6) / 1e6) : '');
  const num = v => toNum(v);
  // a brand-new data set (summaries): fresh column codes
  const table = (names, rows, types) => ({ cols: names.map((n, i) => ({ c: 'c' + i, name: n, type: (types && types[i]) || 'text' })), rows });
  const cmpVals = (a, b) => {
    const na = num(a), nb = num(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    const da = toDate(a), db = toDate(b);
    if (da && db && /\d/.test(S(a)) && /\d/.test(S(b))) return da - db;
    return S(a).localeCompare(S(b), 'fr', { numeric: true, sensitivity: 'base' });
  };
  const P = {
    col: (k, label, extra) => ({ k, type: 'col', label, ...(extra || {}) }),
    cols: (k, label) => ({ k, type: 'cols', label }),
    text: (k, label, extra) => ({ k, type: 'text', label, ...(extra || {}) }),
    num: (k, label, def) => ({ k, type: 'number', label, def }),
    sel: (k, label, options, def) => ({ k, type: 'select', label, options, def }),
  };
  const COL = L('Colonne', 'العمود');
  const NAME = def => P.text('name', L('Nom de la nouvelle colonne', 'اسم العمود الجديد'), { def });
  const FN = [{ v: 'sum', l: L('Somme', 'المجموع') }, { v: 'avg', l: L('Moyenne', 'المتوسط') }, { v: 'min', l: L('Plus petit', 'الأصغر') }, { v: 'max', l: L('Plus grand', 'الأكبر') }, { v: 'count', l: L('Nombre', 'العدد') }];
  const agg = (vals, fn) => {
    const v = vals.map(num).filter(Number.isFinite);
    if (fn === 'count') return vals.filter(x => !isEmpty(x)).length;
    if (!v.length) return '';
    if (fn === 'avg') return v.reduce((a, b) => a + b, 0) / v.length;
    if (fn === 'min') return Math.min(...v);
    if (fn === 'max') return Math.max(...v);
    return v.reduce((a, b) => a + b, 0);
  };
  const FN_NAME = { sum: L('Total', 'المجموع'), avg: L('Moyenne', 'المتوسط'), min: L('Min', 'الأدنى'), max: L('Max', 'الأقصى'), count: L('Nombre', 'العدد') };
  let added = 0;
  function card(def) { if (C.CARDS.some(c => c.id === def.id)) return; def.plus = true; C.CARDS.push(def); added++; }

  /* ================================================================ NETTOYER */
  card({ id: 'fillDown', group: 'clean', icon: 'broom', color: '#0ea5e9', needs: 'col',
    label: L('Recopier vers le bas', 'نسخ القيمة إلى الأسفل'), desc: L('Une case vide reprend la valeur du dessus (cellules fusionnées d’Excel).', 'الخانة الفارغة تأخذ قيمة الخانة التي فوقها.'),
    params: [P.col('col', COL)],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; let last = ''; for (const r of ds.rows) { if (isEmpty(r[i])) r[i] = last; else last = r[i]; } return ds; } });
  card({ id: 'phoneDz', group: 'clean', icon: 'broom', color: '#0ea5e9', needs: 'col',
    label: L('Réparer les téléphones', 'إصلاح أرقام الهاتف'), desc: L('+213 661 12 34 56 → 0661123456 (format algérien).', '+213 661 12 34 56 ← 0661123456.'),
    params: [P.col('col', COL)],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; for (const r of ds.rows) { let d = S(r[i]).replace(/\D/g, ''); if (!d) continue; if (d.startsWith('00213')) d = d.slice(5); else if (d.startsWith('213') && d.length >= 12) d = d.slice(3); if (d.length === 9) d = '0' + d; r[i] = d; } return ds; } });
  card({ id: 'padZeros', group: 'clean', icon: 'broom', color: '#0ea5e9', needs: 'col',
    label: L('Compléter avec des zéros', 'إكمال بالأصفار'), desc: L('7 → 00007 : des codes de même longueur.', '7 ← 00007: رموز بنفس الطول.'),
    params: [P.col('col', COL), P.num('n', L('Longueur', 'الطول'), 5)],
    run(ds, p) { const i = colIndex(ds, p.col), n = Math.min(40, Math.max(1, Number(p.n) || 5)); if (i < 0) return ds; for (const r of ds.rows) if (!isEmpty(r[i])) r[i] = S(r[i]).trim().padStart(n, '0'); return ds; } });
  card({ id: 'mapValues', group: 'clean', icon: 'broom', color: '#0ea5e9', needs: 'col',
    label: L('Traduire des valeurs', 'ترجمة القيم'), desc: L('M → Homme, F → Femme… une règle par ligne : ancien = nouveau.', 'M ← ذكر، F ← أنثى… قاعدة في كل سطر: قديم = جديد.'),
    params: [P.col('col', COL), P.text('rules', L('Règles (ancien = nouveau, une par ligne)', 'القواعد (قديم = جديد، واحدة في كل سطر)'), { def: 'M = Homme\nF = Femme', multi: true })],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; const m = new Map(); S(p.rules).split(/\n|;/).forEach(l => { const k = l.split(/=|→|->/); if (k.length >= 2) m.set(fold(k[0]), k.slice(1).join('=').trim()); }); for (const r of ds.rows) { const k = fold(r[i]); if (m.has(k)) r[i] = m.get(k); } return ds; } });
  card({ id: 'emailFix', group: 'clean', icon: 'broom', color: '#0ea5e9', needs: 'col',
    label: L('Réparer les e-mails', 'إصلاح البريد الإلكتروني'), desc: L('En minuscules, sans espaces.', 'بأحرف صغيرة وبدون فراغات.'),
    params: [P.col('col', COL)],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; for (const r of ds.rows) r[i] = S(r[i]).replace(/\s/g, '').toLowerCase(); return ds; } });

  /* ================================================================ TROUVER */
  const numFilter = (id, fr, ar, dfr, dar, test) => card({ id, group: 'find', icon: 'search', color: '#8b5cf6', needs: 'col', label: L(fr, ar), desc: L(dfr, dar),
    params: [P.col('col', COL), P.num('v', L('Nombre', 'الرقم'), 0)],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; const v = num(p.v); ds.rows = ds.rows.filter(r => { const x = num(r[i]); return Number.isFinite(x) && test(x, v); }); return ds; } });
  numFilter('greater', 'Plus grand que', 'أكبر من', 'Garde les lignes dont le nombre dépasse une valeur.', 'الاحتفاظ بالأسطر التي يتجاوز رقمها قيمة.', (x, v) => x > v);
  numFilter('less', 'Plus petit que', 'أصغر من', 'Garde les lignes dont le nombre est sous une valeur.', 'الاحتفاظ بالأسطر التي يقل رقمها عن قيمة.', (x, v) => x < v);
  const dateFilter = (id, fr, ar, dfr, dar, test) => card({ id, group: 'find', icon: 'search', color: '#8b5cf6', needs: 'col', label: L(fr, ar), desc: L(dfr, dar),
    params: [P.col('col', COL), P.text('d', L('Date (jj/mm/aaaa)', 'التاريخ (يي/شش/سسسس)'), { def: '' })],
    run(ds, p) { const i = colIndex(ds, p.col), ref = toDate(p.d); if (i < 0 || !ref) return ds; ds.rows = ds.rows.filter(r => { const d = toDate(r[i]); return d && test(d, ref); }); return ds; } });
  dateFilter('dateAfter', 'Après une date', 'بعد تاريخ', 'Garde les lignes dont la date est après celle-ci.', 'الاحتفاظ بالأسطر التي تاريخها بعد هذا.', (d, ref) => d > ref);
  dateFilter('dateBefore', 'Avant une date', 'قبل تاريخ', 'Garde les lignes dont la date est avant celle-ci.', 'الاحتفاظ بالأسطر التي تاريخها قبل هذا.', (d, ref) => d < ref);
  card({ id: 'ageOver', group: 'find', icon: 'search', color: '#8b5cf6', needs: 'col',
    label: L('Âge plus de…', 'العمر أكثر من…'), desc: L('À partir d’une date de naissance : garde ceux qui ont au moins N ans.', 'من تاريخ الميلاد: الاحتفاظ بمن عمره N سنة على الأقل.'),
    params: [P.col('col', L('Date de naissance', 'تاريخ الميلاد')), P.num('n', L('Âge minimum', 'أدنى عمر'), 60)],
    run(ds, p) { const i = colIndex(ds, p.col), n = Number(p.n) || 0; if (i < 0) return ds; ds.rows = ds.rows.filter(r => { const a = age(toDate(r[i])); return a !== '' && a >= n; }); return ds; } });
  card({ id: 'endsWith', group: 'find', icon: 'search', color: '#8b5cf6', needs: 'col',
    label: L('Finit par', 'ينتهي بـ'), desc: L('Garde les lignes dont la valeur se termine par ce texte.', 'الاحتفاظ بالأسطر التي تنتهي قيمتها بهذا النص.'),
    params: [P.col('col', COL), P.text('q', L('Texte', 'النص'))],
    run(ds, p) { const i = colIndex(ds, p.col), q = fold(p.q); if (i < 0 || !q) return ds; ds.rows = ds.rows.filter(r => fold(r[i]).endsWith(q)); return ds; } });
  card({ id: 'sampleN', group: 'find', icon: 'search', color: '#8b5cf6', needs: 'none',
    label: L('Tirage au sort', 'سحب عشوائي'), desc: L('N lignes prises au hasard (contrôle, enquête).', 'N سطر مختار عشوائياً (مراقبة، تحقيق).'),
    params: [P.num('n', L('Combien', 'كم'), 20)],
    run(ds, p) { const n = Math.max(0, Number(p.n) || 0); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const r = ds.rows.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } ds.rows = r.slice(0, n); return ds; } });
  card({ id: 'topN', group: 'find', icon: 'search', color: '#8b5cf6', needs: 'col',
    label: L('Les N plus grands', 'أكبر N قيم'), desc: L('Les 10 plus gros montants, les plus âgés…', 'أكبر 10 مبالغ، الأكبر سناً…'),
    params: [P.col('col', COL), P.num('n', L('Combien', 'كم'), 10), P.sel('dir', L('Lesquels', 'أيّها'), [{ v: 'desc', l: L('Les plus grands', 'الأكبر') }, { v: 'asc', l: L('Les plus petits', 'الأصغر') }], 'desc')],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; const d = p.dir === 'asc' ? 1 : -1; ds.rows = ds.rows.filter(r => !isEmpty(r[i])).sort((a, b) => d * cmpVals(a[i], b[i])).slice(0, Math.max(0, Number(p.n) || 10)); return ds; } });
  card({ id: 'keepLatest', group: 'find', icon: 'search', color: '#8b5cf6', needs: 'col',
    label: L('Doublons : garder le plus récent', 'المكررات: الاحتفاظ بالأحدث'), desc: L('Pour chaque identifiant, garde la ligne à la date la plus récente.', 'لكل معرّف، الاحتفاظ بالسطر ذي التاريخ الأحدث.'),
    params: [P.col('col', L('Identifiant', 'المعرّف')), P.col('date', L('Date', 'التاريخ'))],
    run(ds, p) { const i = colIndex(ds, p.col), j = colIndex(ds, p.date); if (i < 0 || j < 0) return ds; const best = new Map(); ds.rows.forEach((r, k) => { const key = fold(r[i]) || '\u0000' + k; const d = toDate(r[j]); const t = d ? +d : -Infinity; const b = best.get(key); if (!b || t > b.t) best.set(key, { t, k }); }); const keep = new Set([...best.values()].map(x => x.k)); ds.rows = ds.rows.filter((r, k) => keep.has(k)); return ds; } });

  /* ================================================================ ORDONNER */
  card({ id: 'rankCol', group: 'order', icon: 'sort', color: '#14b8a6', needs: 'col',
    label: L('Classement', 'الترتيب'), desc: L('Ajoute le rang : 1er, 2e, 3e… selon une colonne.', 'إضافة الرتبة: الأول، الثاني… حسب عمود.'),
    params: [P.col('col', COL), P.sel('dir', L('Le 1er est', 'الأول هو'), [{ v: 'desc', l: L('le plus grand', 'الأكبر') }, { v: 'asc', l: L('le plus petit', 'الأصغر') }], 'desc'), NAME('Rang')],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; const d = p.dir === 'asc' ? 1 : -1; const order = ds.rows.map((r, k) => k).filter(k => !isEmpty(ds.rows[k][i])).sort((a, b) => d * cmpVals(ds.rows[a][i], ds.rows[b][i])); const rk = new Array(ds.rows.length).fill(''); order.forEach((k, n) => { const prev = order[n - 1]; rk[k] = n && cmpVals(ds.rows[prev][i], ds.rows[k][i]) === 0 ? rk[prev] : n + 1; }); const t = addCol(ds, S(p.name) || 'Rang', 'number'); ds.rows.forEach((r, k) => { r[t] = rk[k]; }); return ds; } });

  /* ================================================================ COLONNES */
  card({ id: 'unpivot', group: 'cols', icon: 'columns', color: '#f59e0b', needs: 'none',
    label: L('Colonnes en lignes', 'تحويل الأعمدة إلى أسطر'), desc: L('Janvier | Février | Mars → une ligne par mois.', 'جانفي | فيفري | مارس ← سطر لكل شهر.'),
    params: [P.cols('list', L('Colonnes à mettre en lignes', 'الأعمدة المراد تحويلها')), P.text('k', L('Nom pour les titres', 'اسم العناوين'), { def: 'Catégorie' }), P.text('v', L('Nom pour les valeurs', 'اسم القيم'), { def: 'Valeur' })],
    run(ds, p) { const set = new Set(p.list || []); if (!set.size) return ds; const keep = ds.cols.filter(c => !set.has(c.c)), move = ds.cols.filter(c => set.has(c.c)); const ki = keep.map(c => colIndex(ds, c.c)); const rows = []; for (const r of ds.rows) for (const c of move) rows.push([...ki.map(i => r[i]), c.name, r[colIndex(ds, c.c)]]); const out = table([...keep.map(c => c.name), S(p.k) || 'Catégorie', S(p.v) || 'Valeur'], rows, [...keep.map(c => c.type), 'text', 'text']); ds.cols = out.cols; ds.rows = out.rows; return ds; } });
  card({ id: 'headerRow', group: 'cols', icon: 'columns', color: '#f59e0b', needs: 'none',
    label: L('Choisir la ligne des titres', 'اختيار سطر العناوين'), desc: L('Quand les titres ne sont pas sur la première ligne du fichier.', 'عندما لا تكون العناوين في السطر الأول.'),
    params: [P.num('n', L('Les titres sont sur la ligne n°', 'العناوين في السطر رقم'), 2)],
    run(ds, p) { const n = Math.max(1, Number(p.n) || 1); if (n < 2 || n - 2 >= ds.rows.length) return ds; const h = ds.rows[n - 2]; const seen = {}; ds.cols = ds.cols.map((c, i) => { let s = S(h[i]).trim() || 'Colonne ' + (i + 1); seen[s] = (seen[s] || 0) + 1; return { c: c.c, name: seen[s] > 1 ? `${s} (${seen[s]})` : s, type: 'text' }; }); ds.rows = ds.rows.slice(n - 1); return ds; } });
  card({ id: 'colsEqual', group: 'cols', icon: 'columns', color: '#f59e0b', needs: 'none',
    label: L('Comparer deux colonnes', 'مقارنة عمودين'), desc: L('Ajoute OUI / NON : les deux colonnes disent-elles la même chose ?', 'إضافة نعم/لا: هل يقول العمودان الشيء نفسه؟'),
    params: [P.col('a', L('Colonne A', 'العمود أ')), P.col('b', L('Colonne B', 'العمود ب')), NAME('Identiques ?')],
    run(ds, p) { const a = colIndex(ds, p.a), b = colIndex(ds, p.b); if (a < 0 || b < 0) return ds; const t = addCol(ds, S(p.name) || 'Identiques ?'); for (const r of ds.rows) r[t] = fold(r[a]) === fold(r[b]) ? 'OUI' : 'NON'; return ds; } });

  /* ================================================================ CALCULER */
  const OPS = [{ v: 'eq', l: L('est égal à', 'يساوي') }, { v: 'ne', l: L('est différent de', 'يختلف عن') }, { v: 'gt', l: L('plus grand que', 'أكبر من') }, { v: 'lt', l: L('plus petit que', 'أصغر من') }, { v: 'has', l: L('contient', 'يحتوي على') }, { v: 'empty', l: L('est vide', 'فارغ') }, { v: 'filled', l: L('n’est pas vide', 'غير فارغ') }];
  const test = (x, op, v) => { const nx = num(x), nv = num(v); switch (op) { case 'ne': return fold(x) !== fold(v); case 'gt': return Number.isFinite(nx) && Number.isFinite(nv) && nx > nv; case 'lt': return Number.isFinite(nx) && Number.isFinite(nv) && nx < nv; case 'has': return fold(x).includes(fold(v)); case 'empty': return isEmpty(x); case 'filled': return !isEmpty(x); default: return Number.isFinite(nx) && Number.isFinite(nv) ? nx === nv : fold(x) === fold(v); } };
  card({ id: 'ifThen', group: 'calc', icon: 'calc', color: '#ec4899', needs: 'col',
    label: L('Si… alors…', 'إذا… فإن…'), desc: L('Une nouvelle colonne selon une condition : « Si Etat = Suspendu alors À vérifier ».', 'عمود جديد حسب شرط: «إذا كانت الحالة = موقوف فإن: للتحقق».'),
    params: [P.col('col', L('Si la colonne', 'إذا كان العمود')), P.sel('op', L('Condition', 'الشرط'), OPS, 'eq'), P.text('v', L('Valeur', 'القيمة')), P.text('yes', L('Alors écrire', 'إذن اكتب'), { def: 'OUI' }), P.text('no', L('Sinon écrire', 'وإلا اكتب'), { def: 'NON' }), NAME('Résultat')],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; const t = addCol(ds, S(p.name) || 'Résultat'); for (const r of ds.rows) r[t] = test(r[i], p.op || 'eq', p.v) ? S(p.yes) : S(p.no); return ds; } });
  card({ id: 'buckets', group: 'calc', icon: 'calc', color: '#ec4899', needs: 'col',
    label: L('Ranger par tranches', 'التصنيف حسب الفئات'), desc: L('Âges 0-17, 18-59, 60+ ; montants par paliers.', 'الأعمار 0-17، 18-59، 60+؛ المبالغ حسب الشرائح.'),
    params: [P.col('col', COL), P.text('cuts', L('Limites (séparées par des virgules)', 'الحدود (مفصولة بفواصل)'), { def: '18, 60' }), NAME('Tranche')],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; const cuts = S(p.cuts).split(/[,;\s]+/).map(num).filter(Number.isFinite).sort((a, b) => a - b); if (!cuts.length) return ds; const lab = n => { let k = 0; while (k < cuts.length && n >= cuts[k]) k++; if (k === 0) return `< ${fmtN(cuts[0])}`; if (k === cuts.length) return `${fmtN(cuts[k - 1])} +`; const hi = Number.isInteger(cuts[k]) && Number.isInteger(cuts[k - 1]) ? cuts[k] - 1 : cuts[k]; return `${fmtN(cuts[k - 1])} – ${fmtN(hi)}`; }; const t = addCol(ds, S(p.name) || 'Tranche'); for (const r of ds.rows) { const n = num(r[i]); r[t] = Number.isFinite(n) ? lab(n) : ''; } return ds; } });
  card({ id: 'runningTotal', group: 'calc', icon: 'calc', color: '#ec4899', needs: 'col',
    label: L('Cumul', 'المجموع التراكمي'), desc: L('Additionne ligne après ligne.', 'يجمع سطراً بعد سطر.'),
    params: [P.col('col', COL), NAME('Cumul')],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; let s = 0; const t = addCol(ds, S(p.name) || 'Cumul', 'number'); for (const r of ds.rows) { const n = num(r[i]); if (Number.isFinite(n)) s += n; r[t] = fmtN(s); } return ds; } });
  card({ id: 'sumCols', group: 'calc', icon: 'calc', color: '#ec4899', needs: 'none',
    label: L('Total de plusieurs colonnes', 'مجموع عدة أعمدة'), desc: L('Somme, moyenne, plus grand ou plus petit sur chaque ligne.', 'المجموع أو المتوسط أو الأكبر أو الأصغر في كل سطر.'),
    params: [P.cols('list', L('Colonnes', 'الأعمدة')), P.sel('fn', L('Calcul', 'الحساب'), FN.filter(x => x.v !== 'count'), 'sum'), NAME('Total')],
    run(ds, p) { const idx = (p.list || []).map(c => colIndex(ds, c)).filter(i => i >= 0); if (!idx.length) return ds; const t = addCol(ds, S(p.name) || 'Total', 'number'); for (const r of ds.rows) r[t] = fmtN(agg(idx.map(i => r[i]), p.fn || 'sum')); return ds; } });
  card({ id: 'countOf', group: 'calc', icon: 'calc', color: '#ec4899', needs: 'col',
    label: L('Combien de fois la valeur revient', 'كم مرة تتكرر القيمة'), desc: L('À côté de chaque ligne : 1, 2, 3… fois dans le fichier.', 'بجانب كل سطر: عدد مرات ظهور القيمة.'),
    params: [P.col('col', COL), NAME('Nombre de fois')],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; const n = new Map(); for (const r of ds.rows) { const k = fold(r[i]); n.set(k, (n.get(k) || 0) + 1); } const t = addCol(ds, S(p.name) || 'Nombre de fois', 'number'); for (const r of ds.rows) r[t] = fold(r[i]) ? n.get(fold(r[i])) : ''; return ds; } });
  card({ id: 'lenCol', group: 'calc', icon: 'calc', color: '#ec4899', needs: 'col',
    label: L('Compter les caractères', 'عدّ الحروف'), desc: L('Pour repérer les codes trop courts ou trop longs.', 'لاكتشاف الرموز القصيرة أو الطويلة جداً.'),
    params: [P.col('col', COL), NAME('Longueur')],
    run(ds, p) { const i = colIndex(ds, p.col); if (i < 0) return ds; const t = addCol(ds, S(p.name) || 'Longueur', 'number'); for (const r of ds.rows) r[t] = S(r[i]).trim().length; return ds; } });
  card({ id: 'groupCalcCol', group: 'calc', icon: 'calc', color: '#ec4899', needs: 'col',
    label: L('Total du groupe sur chaque ligne', 'مجموع المجموعة في كل سطر'), desc: L('Ex. le total de la commune à côté de chaque personne.', 'مثلاً مجموع البلدية بجانب كل شخص.'),
    params: [P.col('col', L('Groupe', 'المجموعة')), P.col('val', L('Colonne de nombres', 'عمود الأرقام')), P.sel('fn', L('Calcul', 'الحساب'), FN, 'sum'), NAME('')],
    run(ds, p) { const g = colIndex(ds, p.col), v = colIndex(ds, p.val); if (g < 0 || v < 0) return ds; const m = new Map(); for (const r of ds.rows) { const k = fold(r[g]); if (!m.has(k)) m.set(k, []); m.get(k).push(r[v]); } const res = new Map([...m].map(([k, vals]) => [k, fmtN(agg(vals, p.fn || 'sum'))])); const t = addCol(ds, S(p.name) || `${FN_NAME[p.fn || 'sum'].fr} ${ds.cols[v].name} / ${ds.cols[g].name}`, 'number'); for (const r of ds.rows) r[t] = res.get(fold(r[g])); return ds; } });

  /* ================================================================ RÉSUMER */
  card({ id: 'groupStats', group: 'sum', icon: 'chart', color: '#ef4444', needs: 'col',
    label: L('Total / moyenne par groupe', 'المجموع / المتوسط حسب المجموعة'), desc: L('Comme un tableau croisé simple : nombre et total des montants par commune, par service…', 'مثل جدول محوري بسيط: العدد ومجموع المبالغ حسب البلدية…'),
    params: [P.col('col', L('Regrouper par', 'التجميع حسب')), P.col('val', L('Colonne de nombres', 'عمود الأرقام')), P.sel('fn', L('Calcul', 'الحساب'), FN.filter(x => x.v !== 'count'), 'sum')],
    run(ds, p) { const g = colIndex(ds, p.col), v = colIndex(ds, p.val); if (g < 0) return ds; const m = new Map(); for (const r of ds.rows) { const lab = S(r[g]).trim() || '(vide)'; const k = fold(lab) || lab; if (!m.has(k)) m.set(k, { lab, vals: [] }); m.get(k).vals.push(v >= 0 ? r[v] : ''); } const fn = p.fn || 'sum'; const rows = [...m.values()].sort((a, b) => b.vals.length - a.vals.length).map(x => [x.lab, x.vals.length, ...(v >= 0 ? [fmtN(agg(x.vals, fn))] : [])]); const out = table([ds.cols[g].name, 'Nombre', ...(v >= 0 ? [`${FN_NAME[fn].fr} ${ds.cols[v].name}`] : [])], rows, ['text', 'number', 'number']); ds.cols = out.cols; ds.rows = out.rows; return ds; } });
  card({ id: 'pivot', group: 'sum', icon: 'chart', color: '#ef4444', needs: 'col',
    label: L('Tableau croisé', 'جدول محوري'), desc: L('Lignes × colonnes : ex. communes × état, avec les totaux.', 'أسطر × أعمدة: مثلاً البلديات × الحالة، مع المجاميع.'),
    params: [P.col('col', L('En lignes', 'في الأسطر')), P.col('col2', L('En colonnes', 'في الأعمدة')), P.col('val', L('Additionner (facultatif)', 'جمع (اختياري)'), { optional: true })],
    run(ds, p) { const a = colIndex(ds, p.col), b = colIndex(ds, p.col2), v = p.val ? colIndex(ds, p.val) : -1; if (a < 0 || b < 0) return ds; const colsV = new Map(), rowsV = new Map(); for (const r of ds.rows) { const kb = S(r[b]).trim() || '(vide)', ka = S(r[a]).trim() || '(vide)'; const fb = fold(kb) || kb, fa = fold(ka) || ka; if (!colsV.has(fb)) colsV.set(fb, kb); if (!rowsV.has(fa)) rowsV.set(fa, { lab: ka, c: new Map() }); const cell = rowsV.get(fa).c; cell.set(fb, (cell.get(fb) || 0) + (v >= 0 ? (Number.isFinite(num(r[v])) ? num(r[v]) : 0) : 1)); } if (colsV.size > 100) return ds; const cks = [...colsV.keys()].sort((x, y) => cmpVals(colsV.get(x), colsV.get(y))); const body = [...rowsV.values()].sort((x, y) => cmpVals(x.lab, y.lab)).map(rw => { const vals = cks.map(k => rw.c.get(k) || 0); return [rw.lab, ...vals.map(fmtN), fmtN(vals.reduce((s, x) => s + x, 0))]; }); const tot = cks.map((k, j) => body.reduce((s, rw) => s + num(rw[j + 1]), 0)); body.push(['TOTAL', ...tot.map(fmtN), fmtN(tot.reduce((s, x) => s + x, 0))]); const out = table([ds.cols[a].name, ...cks.map(k => colsV.get(k)), 'Total'], body, ['text', ...cks.map(() => 'number'), 'number']); ds.cols = out.cols; ds.rows = out.rows; return ds; } });

  C.PLUS_COUNT = added;
  return C;
});
