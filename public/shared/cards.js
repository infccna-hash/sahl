/* Sahl — moteur de cartes d'action.
 * Même code, deux moteurs : le navigateur (aperçu instantané) et le serveur (fichier entier).
 * Chargé tel quel par les deux : window.SahlCards dans le navigateur, require() côté Node.
 *
 * Jeu de données : { cols: [{ c, name, type }], rows: [[valeur, ...], ...] }
 * Une carte   : { id, group, icon, color, label:{fr,ar}, desc:{fr,ar}, needs, params, run(ds, p, ctx) }
 * ctx         : { other: () => ds|null, preview: bool, locale: 'fr'|'ar' }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SahlCards = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ utils */
  const S = v => (v == null ? '' : String(v));
  const trim = v => S(v).trim();
  const norm = v => S(v).replace(/[\s\-'’.]/g, '').trim();
  const fold = v => S(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const toNum = v => {
    if (v == null || v === '') return NaN;
    if (typeof v === 'number') return v;
    let t = S(v).trim().replace(/\s|\u00a0/g, '').replace(/[%]$/, '');
    if (/^-?\d{1,3}([,.]\d{3})+([,.]\d+)?$/.test(t)) t = t.replace(/[,.]/g, m => (m === '.' ? '' : ''));
    t = t.replace(',', '.');
    const n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  };
  const pad = n => String(n).padStart(2, '0');
  function toDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return isNaN(v) ? null : v;
    if (typeof v === 'number') { // Excel serial
      if (v > 20000 && v < 60000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); return isNaN(d) ? null : d; }
      return null;
    }
    const t = S(v).trim();
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
    if (m) { let y = +m[3]; if (y < 100) y += y > 40 ? 1900 : 2000; const d = new Date(Date.UTC(y, +m[2] - 1, +m[1])); return isNaN(d) ? null : d; }
    m = t.match(/^(\d{4})$/) ? null : null;
    const d = new Date(t);
    return isNaN(d) ? null : d;
  }
  const d8 = v => { const d = toDate(v); return d ? `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` : ''; };
  const fmtDate = (d, style) => {
    if (!d) return '';
    const y = d.getUTCFullYear(), m = pad(d.getUTCMonth() + 1), dd = pad(d.getUTCDate());
    if (style === 'iso') return `${y}-${m}-${dd}`;
    if (style === 'us') return `${m}/${dd}/${y}`;
    return `${dd}/${m}/${y}`;
  };
  function age(d, nowDate) {
    if (!d) return '';
    const now = nowDate || new Date();
    let a = now.getUTCFullYear() - d.getUTCFullYear();
    const m = now.getUTCMonth() - d.getUTCMonth();
    if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) a--;
    return a >= 0 && a < 130 ? a : '';
  }

  const clone = ds => ({ cols: ds.cols.map(c => ({ ...c })), rows: ds.rows.map(r => r.slice()) });
  const colIndex = (ds, code) => ds.cols.findIndex(c => c.c === code);
  const colName = (ds, code) => { const i = colIndex(ds, code); return i < 0 ? '' : ds.cols[i].name; };
  function newCode(ds) { let n = ds.cols.length; while (ds.cols.some(c => c.c === 'c' + n)) n++; return 'c' + n; }
  function addCol(ds, name, type) {
    const c = newCode(ds), idx = ds.cols.length;
    ds.cols.push({ c, name: uniqueName(ds, name), type: type || 'text' });
    for (const r of ds.rows) r.push('');
    return idx;
  }
  function uniqueName(ds, name) {
    let n = S(name).trim() || 'Colonne', i = 2, base = n;
    while (ds.cols.some(c => c.name.toLowerCase() === n.toLowerCase())) n = `${base} ${i++}`;
    return n;
  }
  function mapCol(ds, code, fn) {
    const i = colIndex(ds, code);
    if (i < 0) return ds;
    for (const r of ds.rows) r[i] = fn(r[i], r);
    return ds;
  }
  const isEmpty = v => S(v).trim() === '';
  const text = (v, p) => {
    let s = S(v).trim();
    if (p && p.case === 'upper') s = s.toUpperCase();
    if (p && p.case === 'lower') s = s.toLowerCase();
    if (p && p.accents === 'strip') s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (p && p.spaces === 'collapse') s = s.replace(/\s+/g, ' ');
    return s;
  };

  /* --------------------------------------------------------- tiny formula VM
   * IF/SI, ROUND/ARRONDI, LEFT/GAUCHE, RIGHT/DROITE, YEAR/ANNEE, MONTH/MOIS,
   * AGE, CONCAT, LEN/NBCAR, UPPER/MAJUSCULE, LOWER/MINUSCULE, TRIM, ABS, TODAY.
   * Les colonnes s'écrivent [Nom de colonne]. */
  function tokenize(src) {
    const out = []; let i = 0; const s = S(src);
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '[') { const j = s.indexOf(']', i); if (j < 0) throw new Error('formula: ] attendu'); out.push({ t: 'col', v: s.slice(i + 1, j) }); i = j + 1; continue; }
      if (/[0-9]/.test(ch)) { let j = i; while (j < s.length && /[0-9.,]/.test(s[j])) j++; out.push({ t: 'num', v: Number(s.slice(i, j).replace(',', '.')) }); i = j; continue; }
      if (/[A-Za-zÀ-ÿ_]/.test(ch)) { let j = i; while (j < s.length && /[A-Za-zÀ-ÿ0-9_]/.test(s[j])) j++; out.push({ t: 'id', v: s.slice(i, j) }); i = j; continue; }
      if (ch === '"' || ch === "'") { const q = ch; let j = i + 1, buf = ''; while (j < s.length && s[j] !== q) { buf += s[j]; j++; } out.push({ t: 'str', v: buf }); i = j + 1; continue; }
      if (ch === ';') { out.push({ t: ',' }); i++; continue; }
      if ('(),+-*/<>=&'.includes(ch)) { out.push({ t: ch }); i++; continue; }
      throw new Error('formula: caractère inattendu ' + ch);
    }
    return out;
  }
  const FNS = {
    si: 'if', if: 'if',
    arrondi: 'round', round: 'round',
    gauche: 'left', left: 'left',
    droite: 'right', right: 'right',
    annee: 'year', year: 'year',
    mois: 'month', month: 'month',
    jour: 'day', day: 'day',
    age: 'age',
    concat: 'concat', concatener: 'concat',
    nbcarcar: 'len', nbc: 'len', len: 'len',
    majuscule: 'upper', upper: 'upper',
    minuscule: 'lower', lower: 'lower',
    supprespace: 'trim', trim: 'trim',
    abs: 'abs',
    aujourdhui: 'today', today: 'today',
    annees: 'years', years: 'years',
    nombre: 'num', num: 'num',
  };
  function evalFormula(src, rowInfo) {
    const tk = tokenize(src); let p = 0;
    const peek = () => tk[p]; const next = () => tk[p++];
    function expr() {
      let left = term();
      while (peek() && (peek().t === '+' || peek().t === '-' || peek().t === '&')) {
        const op = next().t; const right = term();
        if (op === '+') left = toNum(left) + toNum(right);
        else if (op === '-') left = toNum(left) - toNum(right);
        else left = S(left) + S(right);
      }
      return left;
    }
    const eqv = (a, b) => {
      const na = toNum(a), nb = toNum(b);
      if (typeof a === 'number' || typeof b === 'number' || (Number.isFinite(na) && Number.isFinite(nb)))
        return Number.isFinite(na) && Number.isFinite(nb) ? na === nb : fold(a) === fold(b);
      return fold(a) === fold(b);
    };
    function cmp() {
      let a = expr();
      for (;;) {
        const t = peek();
        if (!t) break;
        if (t.t === '=') { next(); a = eqv(a, expr()); continue; }
        if (t.t === '<') {
          next();
          if (peek() && peek().t === '>') { next(); a = !eqv(a, expr()); }
          else if (peek() && peek().t === '=') { next(); a = toNum(a) <= toNum(expr()); }
          else a = toNum(a) < toNum(expr());
          continue;
        }
        if (t.t === '>') {
          next();
          if (peek() && peek().t === '=') { next(); a = toNum(a) >= toNum(expr()); }
          else a = toNum(a) > toNum(expr());
          continue;
        }
        break;
      }
      return a;
    }
    function term() {
      let left = factor();
      while (peek() && (peek().t === '*' || peek().t === '/')) {
        const op = next().t; const right = factor();
        left = op === '*' ? toNum(left) * toNum(right) : toNum(left) / toNum(right);
      }
      return left;
    }
    function factor() {
      const t = next();
      if (!t) return '';
      if (t.t === 'num') return t.v;
      if (t.t === 'str') return t.v;
      if (t.t === 'col') return rowInfo.value(t.v);
      if (t.t === '-') return -toNum(factor());
      if (t.t === '(') { const v = cmp(); if (peek() && peek().t === ')') next(); return v; }
      if (t.t === 'id') {
        const name = FNS[fold(t.v)] || FNS[t.v.toLowerCase()];
        if (!name) throw new Error('formula: fonction inconnue ' + t.v);
        let args = [];
        if (peek() && peek().t === '(') {
          next();
          if (peek() && peek().t === ')') next();
          else {
            args.push(cmp());
            while (peek() && peek().t === ',') { next(); args.push(cmp()); }
            if (peek() && peek().t === ')') next();
          }
        }
        return callFn(name, args, rowInfo);
      }
      throw new Error('formula: syntaxe');
    }
    return cmp();
  }
  function callFn(name, a, info) {
    switch (name) {
      case 'if': return truthy(a[0]) ? a[1] : (a.length > 2 ? a[2] : '');
      case 'round': { const x = toNum(a[0]); const d = a.length > 1 ? toNum(a[1]) : 0; if (!Number.isFinite(x)) return ''; const f = Math.pow(10, d || 0); return Math.round(x * f) / f; }
      case 'left': return S(a[0]).slice(0, Math.max(0, toNum(a[1]) || 1));
      case 'right': { const s = S(a[0]); const n = Math.max(0, toNum(a[1]) || 1); return s.slice(-n); }
      case 'year': { const d = toDate(a[0]); return d ? d.getUTCFullYear() : ''; }
      case 'month': { const d = toDate(a[0]); return d ? d.getUTCMonth() + 1 : ''; }
      case 'day': { const d = toDate(a[0]); return d ? d.getUTCDate() : ''; }
      case 'age': return age(toDate(a[0]), info.now);
      case 'concat': return a.map(S).join('');
      case 'len': return S(a[0]).length;
      case 'upper': return S(a[0]).toUpperCase();
      case 'lower': return S(a[0]).toLowerCase();
      case 'trim': return S(a[0]).trim();
      case 'abs': return Math.abs(toNum(a[0]));
      case 'today': return fmtDate(info.now, 'dmy');
      case 'years': return toNum(a[1]) * 365;
      case 'num': return toNum(a[0]);
      default: throw new Error('formula: ' + name);
    }
  }
  const truthy = v => {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0 && !isNaN(v);
    const s = S(v).trim().toLowerCase();
    if (!s) return false;
    if (['0', 'non', 'no', 'faux', 'false'].includes(s)) return false;
    return true;
  };

  /* ---------------------------------------------------------------- groups */
  const GROUPS = [
    { id: 'clean', icon: 'broom', color: '#0ea5e9', label: { fr: 'Nettoyer', ar: 'تنظيف' } },
    { id: 'find', icon: 'search', color: '#8b5cf6', label: { fr: 'Trouver', ar: 'بحث' } },
    { id: 'order', icon: 'sort', color: '#14b8a6', label: { fr: 'Ordonner', ar: 'ترتيب' } },
    { id: 'cols', icon: 'columns', color: '#f59e0b', label: { fr: 'Colonnes', ar: 'أعمدة' } },
    { id: 'calc', icon: 'calc', color: '#ec4899', label: { fr: 'Calculer', ar: 'حساب' } },
    { id: 'join', icon: 'link', color: '#6366f1', label: { fr: 'Combiner', ar: 'دمج' } },
    { id: 'sum', icon: 'chart', color: '#22c55e', label: { fr: 'Résumer', ar: 'تلخيص' } },
    { id: 'out', icon: 'download', color: '#ef4444', label: { fr: 'Sortie', ar: 'إخراج' } },
  ];

  /* ------------------------------------------------------------- card maker */
  const L = (fr, ar) => ({ fr, ar });
  const P = {
    col: (k, label, extra) => ({ k, type: 'col', label, ...(extra || {}) }),
    text: (k, label, extra) => ({ k, type: 'text', label, ...(extra || {}) }),
    num: (k, label, extra) => ({ k, type: 'number', label, ...(extra || {}) }),
    sel: (k, label, options, extra) => ({ k, type: 'select', label, options, ...(extra || {}) }),
  };
  const CARDS = [];
  function card(def) { CARDS.push(def); return def; }
  function cellCard(id, group, icon, color, label, desc, opts) {
    return card({
      id, group, icon, color, label, desc,
      needs: opts.needs || 'col',
      params: opts.params || [],
      run(ds, p) {
        const code = p.col || opts.defaultCol;
        if (!code) return ds;
        mapCol(ds, code, v => opts.fn(v, p, ds));
        return ds;
      },
    });
  }
  function rowCard(id, group, icon, color, label, desc, run, needs, params) {
    return card({ id, group, icon, color, label, desc, needs: needs || 'none', params: params || [], run });
  }

  /* ================================================================ CLEAN */
  cellCard('trim', 'clean', 'broom', '#0ea5e9',
    L('Espaces en trop', 'فراغات زائدة'),
    L('Supprime les espaces au début et à la fin de chaque valeur.', 'حذف الفراغات في بداية ونهاية كل قيمة.'),
    { fn: v => trim(v) });
  cellCard('spacesIn', 'clean', 'broom', '#0ea5e9',
    L('Espaces doubles', 'فراغات مزدوجة'),
    L('Remplace les séries d’espaces par un seul espace.', 'تحويل الفراغات المتتالية إلى فراغ واحد.'),
    { fn: v => S(v).trim().replace(/\s+/g, ' ') });
  cellCard('upper', 'clean', 'text', '#0ea5e9',
    L('MAJUSCULES', 'أحرف كبيرة'),
    L('Met la colonne en majuscules.', 'تحويل العمود إلى أحرف كبيرة.'),
    { fn: v => S(v).toUpperCase() });
  cellCard('lower', 'clean', 'text', '#0ea5e9',
    L('minuscules', 'أحرف صغيرة'),
    L('Met la colonne en minuscules.', 'تحويل العمود إلى أحرف صغيرة.'),
    { fn: v => S(v).toLowerCase() });
  cellCard('proper', 'clean', 'text', '#0ea5e9',
    L('Première lettre en majuscule', 'أول حرف كبير'),
    L('Met une majuscule au début de chaque mot.', 'تحويل أول حرف من كل كلمة إلى كبير.'),
    { fn: v => S(v).toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) });
  cellCard('accents', 'clean', 'text', '#0ea5e9',
    L('Sans accents', 'بلا تشكيل'),
    L('É en E, à en a… pour comparer proprement.', 'إزالة الحركات للتشغيل والمقارنة.'),
    { fn: v => S(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '') });
  cellCard('digits', 'clean', 'text', '#0ea5e9',
    L('Chiffres seulement', 'الأرقام فقط'),
    L('Garde uniquement les chiffres (téléphones, cartes).', 'الاحتفاظ بالأرقام فقط (هاتف، بطاقة).'),
    { fn: v => S(v).replace(/\D/g, '') });
  cellCard('replace', 'clean', 'broom', '#0ea5e9',
    L('Remplacer un texte', 'استبدال نص'),
    L('Remplace un morceau de texte par un autre.', 'استبدال جزء من النص بآخر.'),
    { params: [P.text('find', L('Chercher', 'بحث')), P.text('to', L('Remplacer par', 'استبدال بـ'))], fn: (v, p) => (p.find ? S(v).split(S(p.find)).join(S(p.to)) : S(v)) });
  cellCard('fill', 'clean', 'broom', '#0ea5e9',
    L('Remplir les vides', 'تملئة الفراغات'),
    L('Met une valeur dans toutes les cellules vides.', 'وضع قيمة في كل الخلايا الفارغة.'),
    { params: [P.text('to', L('Valeur', 'القيمة'))], fn: (v, p) => (isEmpty(v) ? S(p.to) : v) });
  rowCard('noEmpty', 'clean', 'broom', '#0ea5e9',
    L('Lignes vides', 'أسطر فارغة'),
    L('Supprime les lignes entièrement vides.', 'حذف الأسطر الفارغة كليًا.'),
    ds => { ds.rows = ds.rows.filter(r => r.some(v => !isEmpty(v))); return ds; });
  rowCard('dedupe', 'clean', 'broom', '#0ea5e9',
    L('Doublons', 'التكرارات'),
    L('Garde une seule fois chaque ligne identique.', 'الاحتفاظ بسطر واحد فقط من كل سطر مكرر.'),
    ds => { const seen = new Set(); ds.rows = ds.rows.filter(r => { const k = r.map(fold).join('\u0001'); if (seen.has(k)) return false; seen.add(k); return true; }); return ds; },
    'none');
  rowCard('dedupeCol', 'clean', 'broom', '#0ea5e9',
    L('Doublons sur une colonne', 'تكرارات حسب عمود'),
    L('Garde la première ligne pour chaque valeur d’une colonne.', 'الاحتفاظ بأول سطر لكل قيمة في عمود.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const seen = new Set(); ds.rows = ds.rows.filter(r => { const k = fold(r[i]); if (seen.has(k)) return false; seen.add(k); return true; }); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('trimAll', 'clean', 'broom', '#0ea5e9',
    L('Espaces partout', 'فراغات في كل الأعمدة'),
    L('Nettoie les espaces de toutes les colonnes.', 'تنظيف الفراغات في كل الأعمدة.'),
    ds => { for (const r of ds.rows) for (let i = 0; i < r.length; i++) if (typeof r[i] === 'string') r[i] = r[i].trim(); return ds; });

  /* ================================================================= FIND */
  rowCard('contains', 'find', 'search', '#8b5cf6',
    L('Contient', 'يحتوي'),
    L('Garde les lignes qui contiennent un texte.', 'الاحتفاظ بالأسطر التي تحتوي نصًا.'),
    (ds, p) => { const i = colIndex(ds, p.col); const q = fold(p.q); if (i < 0 || !q) return ds; ds.rows = ds.rows.filter(r => fold(r[i]).includes(q)); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.text('q', L('Texte', 'النص'))]);
  rowCard('notContains', 'find', 'search', '#8b5cf6',
    L('Ne contient pas', 'لا يحتوي'),
    L('Garde les lignes qui ne contiennent pas un texte.', 'الاحتفاظ بالأسطر التي لا تحتوي نصًا.'),
    (ds, p) => { const i = colIndex(ds, p.col); const q = fold(p.q); if (i < 0 || !q) return ds; ds.rows = ds.rows.filter(r => !fold(r[i]).includes(q)); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.text('q', L('Texte', 'النص'))]);
  rowCard('equals', 'find', 'search', '#8b5cf6',
    L('Égal à', 'يساوي'),
    L('Garde les lignes dont la valeur est exactement celle-ci.', 'الاحتفاظ بالأسطر ذات القيمة المطابقة.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const q = fold(p.q); ds.rows = ds.rows.filter(r => fold(r[i]) === q); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.text('q', L('Valeur', 'القيمة'))]);
  rowCard('starts', 'find', 'search', '#8b5cf6',
    L('Commence par', 'يبدأ بـ'),
    L('Garde les valeurs qui commencent par un texte.', 'الاحتفاظ بالقيم التي تبدأ بنص.'),
    (ds, p) => { const i = colIndex(ds, p.col); const q = fold(p.q); if (i < 0 || !q) return ds; ds.rows = ds.rows.filter(r => fold(r[i]).startsWith(q)); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.text('q', L('Texte', 'النص'))]);
  rowCard('emptyRows', 'find', 'search', '#8b5cf6',
    L('Valeurs vides', 'قيم فارغة'),
    L('Garde seulement les lignes où la colonne est vide.', 'الاحتفاظ بالأسطر التي فيها العمود فارغ.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; ds.rows = ds.rows.filter(r => isEmpty(r[i])); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('notEmpty', 'find', 'search', '#8b5cf6',
    L('Valeurs remplies', 'قيم معبأة'),
    L('Garde seulement les lignes où la colonne est remplie.', 'الاحتفاظ بالأسطر التي فيها العمود معبأ.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; ds.rows = ds.rows.filter(r => !isEmpty(r[i])); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('regex', 'find', 'search', '#8b5cf6',
    L('Expression régulière', 'تعبير نمطي'),
    L('Garde les valeurs qui correspondent à un motif.', 'الاحتفاظ بالقيم المطابقة لنمط.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0 || !p.re) return ds; let re; try { re = new RegExp(p.re, 'i'); } catch (e) { return ds; } ds.rows = ds.rows.filter(r => re.test(S(r[i]))); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.text('re', L('Motif', 'النمط'))]);
  rowCard('between', 'find', 'search', '#8b5cf6',
    L('Entre deux valeurs', 'بين قيمتين'),
    L('Garde les nombres entre un minimum et un maximum.', 'الاحتفاظ بالأرقام بين حد أدنى وأقصى.'),
    (ds, p) => { const i = colIndex(ds, p.col); const a = toNum(p.min), b = toNum(p.max); if (i < 0) return ds; ds.rows = ds.rows.filter(r => { const n = toNum(r[i]); return Number.isFinite(n) && n >= a && n <= b; }); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.num('min', L('Minimum', 'الأدنى')), P.num('max', L('Maximum', 'الأقصى'))]);

  /* ================================================================ ORDER */
  rowCard('sortAsc', 'order', 'sort', '#14b8a6',
    L('Trier A → Z', 'ترتيب أ → ي'),
    L('Trie le texte de A à Z.', 'ترتيب النص تصاعديًا.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; ds.rows.sort((a, b) => S(a[i]).localeCompare(S(b[i]), 'fr', { numeric: true })); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('sortDesc', 'order', 'sort', '#14b8a6',
    L('Trier Z → A', 'ترتيب ي → أ'),
    L('Trie le texte de Z à A.', 'ترتيب النص تنازليًا.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; ds.rows.sort((a, b) => S(b[i]).localeCompare(S(a[i]), 'fr', { numeric: true })); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('sortNum', 'order', 'sort', '#14b8a6',
    L('Trier par nombre', 'ترتيب رقمي'),
    L('Trie une colonne comme des nombres.', 'ترتيب عمود كأرقام.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const dir = p.dir === 'desc' ? -1 : 1; ds.rows.sort((a, b) => { const x = toNum(a[i]), y = toNum(b[i]); const nx = Number.isFinite(x), ny = Number.isFinite(y); if (!nx && !ny) return 0; if (!nx) return 1; if (!ny) return -1; return (x - y) * dir; }); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.sel('dir', L('Sens', 'الاتجاه'), [{ v: 'asc', l: L('Croissant', 'تصاعدي') }, { v: 'desc', l: L('Décroissant', 'تنازلي') }])]);
  rowCard('sortDate', 'order', 'sort', '#14b8a6',
    L('Trier par date', 'ترتيب بالتاريخ'),
    L('Trie une colonne de dates, même écrites différemment.', 'ترتيب عمود تواريخ مهما اختلفت كتابتها.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; ds.rows.sort((a, b) => (d8(a[i]) || '99999999').localeCompare(d8(b[i]) || '99999999')); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('reverse', 'order', 'sort', '#14b8a6',
    L('Inverser l’ordre', 'عكس الترتيب'),
    L('Retourne les lignes.', 'عكس ترتيب الأسطر.'),
    ds => { ds.rows.reverse(); return ds; });
  rowCard('firstN', 'order', 'sort', '#14b8a6',
    L('Garder les N premiers', 'الاحتفاظ بأول N'),
    L('Ne garde que le début du fichier.', 'الاحتفاظ ببداية الملف فقط.'),
    (ds, p) => { const n = Math.max(0, toNum(p.n) || 0); ds.rows = ds.rows.slice(0, n); return ds; },
    'none', [P.num('n', L('Nombre de lignes', 'عدد الأسطر'), { def: 100 })]);
  rowCard('lastN', 'order', 'sort', '#14b8a6',
    L('Garder les N derniers', 'الاحتفاظ بآخر N'),
    L('Ne garde que la fin du fichier.', 'الاحتفاظ بنهاية الملف فقط.'),
    (ds, p) => { const n = Math.max(0, toNum(p.n) || 0); ds.rows = n ? ds.rows.slice(-n) : []; return ds; },
    'none', [P.num('n', L('Nombre de lignes', 'عدد الأسطر'), { def: 100 })]);
  rowCard('everyNth', 'order', 'sort', '#14b8a6',
    L('Un sur N', 'سطر من كل N'),
    L('Garde un échantillon régulier du fichier.', 'الاحتفاظ بعينة منتظمة من الملف.'),
    (ds, p) => { const n = Math.max(1, toNum(p.n) || 10); ds.rows = ds.rows.filter((r, i) => i % n === 0); return ds; },
    'none', [P.num('n', L('Un sur…', 'واحد من كل…'), { def: 10 })]);

  /* ============================================================== COLUMNS */
  rowCard('keepCols', 'cols', 'columns', '#f59e0b',
    L('Garder certaines colonnes', 'الاحتفاظ بأعمدة معينة'),
    L('Supprime toutes les colonnes sauf celles choisies.', 'حذف كل الأعمدة إلا المختارة.'),
    (ds, p) => { const keep = new Set(p.list || []); if (!keep.size) return ds; const idx = ds.cols.map((c, i) => (keep.has(c.c) ? i : -1)).filter(i => i >= 0); ds.cols = idx.map(i => ds.cols[i]); ds.rows = ds.rows.map(r => idx.map(i => r[i])); return ds; },
    'none', [{ k: 'list', type: 'cols', label: L('Colonnes à garder', 'الأعمدة المحفوظة') }]);
  rowCard('dropCols', 'cols', 'columns', '#f59e0b',
    L('Supprimer des colonnes', 'حذف أعمدة'),
    L('Retire les colonnes choisies.', 'حذف الأعمدة المختارة.'),
    (ds, p) => { const drop = new Set(p.list || []); if (!drop.size) return ds; const idx = ds.cols.map((c, i) => (drop.has(c.c) ? -1 : i)).filter(i => i >= 0); ds.cols = idx.map(i => ds.cols[i]); ds.rows = ds.rows.map(r => idx.map(i => r[i])); return ds; },
    'none', [{ k: 'list', type: 'cols', label: L('Colonnes à supprimer', 'الأعمدة المحذوفة') }]);
  rowCard('renameCol', 'cols', 'columns', '#f59e0b',
    L('Renommer une colonne', 'تغيير اسم عمود'),
    L('Donne un nouveau nom à une colonne.', 'إعطاء اسم جديد لعمود.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i >= 0 && trim(p.name)) ds.cols[i].name = uniqueName({ cols: ds.cols.filter((c, j) => j !== i) }, p.name); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.text('name', L('Nouveau nom', 'الاسم الجديد'))]);
  rowCard('copyCol', 'cols', 'columns', '#f59e0b',
    L('Copier une colonne', 'نسخ عمود'),
    L('Duplique une colonne sous un nouveau nom.', 'نسخ عمود باسم جديد.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const j = addCol(ds, trim(p.name) || colName(ds, p.col) + ' copie', ds.cols[i].type); for (const r of ds.rows) r[j] = r[i]; return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.text('name', L('Nom', 'الاسم'))]);
  rowCard('splitCol', 'cols', 'columns', '#f59e0b',
    L('Couper en deux', 'تقسيم إلى عمودين'),
    L('Coupe une colonne sur un séparateur (espace, virgule…).', 'تقسيم عمود على فاصل (فراغ، فاصلة…).'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const sep = p.sep == null || p.sep === '' ? ' ' : S(p.sep); const a = addCol(ds, colName(ds, p.col) + ' 1'), b = addCol(ds, colName(ds, p.col) + ' 2'); for (const r of ds.rows) { const parts = S(r[i]).split(sep); r[a] = trim(parts[0]); r[b] = trim(parts.slice(1).join(sep)); } return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.text('sep', L('Séparateur', 'الفاصل'), { def: ' ' })]);
  rowCard('mergeCols', 'cols', 'columns', '#f59e0b',
    L('Fusionner deux colonnes', 'دمج عمودين'),
    L('Colle deux colonnes avec un séparateur.', 'لصق عمودين بفاصل.'),
    (ds, p) => { const i = colIndex(ds, p.a), j = colIndex(ds, p.b); if (i < 0 || j < 0) return ds; const sep = p.sep == null ? ' ' : S(p.sep); const k = addCol(ds, trim(p.name) || 'Fusion'); for (const r of ds.rows) r[k] = [S(r[i]).trim(), S(r[j]).trim()].filter(Boolean).join(sep); return ds; },
    'none', [P.col('a', L('Colonne 1', 'العمود 1')), P.col('b', L('Colonne 2', 'العمود 2')), P.text('sep', L('Séparateur', 'الفاصل'), { def: ' ' }), P.text('name', L('Nom', 'الاسم'))]);
  cellCard('leftN', 'cols', 'columns', '#f59e0b',
    L('Garder le début', 'الاحتفاظ بالبداية'),
    L('Garde les N premiers caractères.', 'الاحتفاظ بأول N حرفًا.'),
    { params: [P.num('n', L('Caractères', 'الأحرف'), { def: 3 })], fn: (v, p) => S(v).slice(0, Math.max(0, toNum(p.n) || 0)) });
  cellCard('rightN', 'cols', 'columns', '#f59e0b',
    L('Garder la fin', 'الاحتفاظ بالنهاية'),
    L('Garde les N derniers caractères.', 'الاحتفاظ بآخر N حرفًا.'),
    { params: [P.num('n', L('Caractères', 'الأحرف'), { def: 3 })], fn: (v, p) => { const n = Math.max(0, toNum(p.n) || 0); return n ? S(v).slice(-n) : ''; } });
  cellCard('prefix', 'cols', 'columns', '#f59e0b',
    L('Ajouter devant', 'إضافة في البداية'),
    L('Met un texte devant chaque valeur.', 'إضافة نص قبل كل قيمة.'),
    { params: [P.text('t', L('Texte', 'النص'))], fn: (v, p) => S(p.t) + S(v) });
  cellCard('suffix', 'cols', 'columns', '#f59e0b',
    L('Ajouter derrière', 'إضافة في النهاية'),
    L('Met un texte après chaque valeur.', 'إضافة نص بعد كل قيمة.'),
    { params: [P.text('t', L('Texte', 'النص'))], fn: (v, p) => S(v) + S(p.t) });

  /* ============================================================ CALCULATE */
  rowCard('constCol', 'calc', 'calc', '#ec4899',
    L('Nouvelle colonne fixe', 'عمود بقيمة ثابتة'),
    L('Ajoute une colonne avec la même valeur partout.', 'إضافة عمود بنفس القيمة للجميع.'),
    (ds, p) => { const j = addCol(ds, trim(p.name) || 'Valeur', p.type || 'text'); for (const r of ds.rows) r[j] = S(p.value); return ds; },
    'none', [P.text('name', L('Nom de la colonne', 'اسم العمود')), P.text('value', L('Valeur', 'القيمة'))]);
  rowCard('arith', 'calc', 'calc', '#ec4899',
    L('Calcul entre colonnes', 'حساب بين أعمدة'),
    L('A + B, A − B, A × B ou A ÷ B.', 'أ + ب، أ − ب، أ × ب أو أ ÷ ب.'),
    (ds, p) => {
      const i = colIndex(ds, p.a), k = colIndex(ds, p.b); if (i < 0 || k < 0) return ds;
      const j = addCol(ds, trim(p.name) || 'Résultat', 'number');
      const op = p.op || '+';
      for (const r of ds.rows) {
        const x = toNum(r[i]), y = toNum(r[k]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) { r[j] = ''; continue; }
        r[j] = op === '-' ? x - y : op === '*' ? x * y : op === '/' ? (y === 0 ? '' : Math.round((x / y) * 1000) / 1000) : x + y;
      }
      return ds;
    },
    'none', [P.col('a', L('Colonne A', 'العمود أ')), P.sel('op', L('Opération', 'العملية'), [{ v: '+', l: L('+', '+') }, { v: '-', l: '−' }, { v: '*', l: '×' }, { v: '/', l: '÷' }]), P.col('b', L('Colonne B', 'العمود ب')), P.text('name', L('Nom', 'الاسم'))]);
  rowCard('roundCol', 'calc', 'calc', '#ec4899',
    L('Arrondir', 'تقريب'),
    L('Arrondit les nombres à N décimales.', 'تقريب الأرقام إلى N خانة.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const d = Math.max(0, toNum(p.n) || 0); const f = Math.pow(10, d); for (const r of ds.rows) { const n = toNum(r[i]); r[i] = Number.isFinite(n) ? Math.round(n * f) / f : r[i]; } ds.cols[i].type = 'number'; return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.num('n', L('Décimales', 'الخانات'), { def: 0 })]);
  rowCard('toNumber', 'calc', 'calc', '#ec4899',
    L('Texte → nombre', 'نص → رقم'),
    L('Convertit les nombres stockés en texte (1 234,50).', 'تحويل الأرقام المخزنة كنص (1 234,50).'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; for (const r of ds.rows) { const n = toNum(r[i]); r[i] = Number.isFinite(n) ? n : ''; } ds.cols[i].type = 'number'; return ds; },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('age', 'calc', 'calc', '#ec4899',
    L('Calculer l’âge', 'حساب العمر'),
    L('À partir d’une date de naissance.', 'انطلاقًا من تاريخ الميلاد.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const j = addCol(ds, trim(p.name) || 'Âge', 'number'); const now = p.at ? toDate(p.at) || new Date() : new Date(); for (const r of ds.rows) r[j] = age(toDate(r[i]), now); return ds; },
    'col', [P.col('col', L('Date de naissance', 'تاريخ الميلاد')), P.text('name', L('Nom', 'الاسم'), { def: 'Âge' })]);
  rowCard('extract', 'calc', 'calc', '#ec4899',
    L('Extraire année/mois/jour', 'استخراج السنة/الشهر/اليوم'),
    L('Ajoute une colonne avec l’année, le mois ou le jour d’une date.', 'إضافة عمود بالسنة أو الشهر أو اليوم.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const part = p.part || 'year'; const j = addCol(ds, (part === 'year' ? 'Année' : part === 'month' ? 'Mois' : 'Jour') + ' ' + colName(ds, p.col), 'number'); for (const r of ds.rows) { const d = toDate(r[i]); r[j] = d ? (part === 'month' ? d.getUTCMonth() + 1 : part === 'day' ? d.getUTCDate() : d.getUTCFullYear()) : ''; } return ds; },
    'col', [P.col('col', L('Colonne de date', 'عمود التاريخ')), P.sel('part', L('Extraire', 'استخراج'), [{ v: 'year', l: L('Année', 'السنة') }, { v: 'month', l: L('Mois', 'الشهر') }, { v: 'day', l: L('Jour', 'اليوم') }])]);
  rowCard('dateFmt', 'calc', 'calc', '#ec4899',
    L('Uniformiser les dates', 'توحيد صيغة التواريخ'),
    L('Réécrit toutes les dates au même format.', 'إعادة كتابة كل التواريخ بنفس الصيغة.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; for (const r of ds.rows) { const d = toDate(r[i]); if (d) r[i] = fmtDate(d, p.style || 'dmy'); } return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.sel('style', L('Format', 'الصيغة'), [{ v: 'dmy', l: L('JJ/MM/AAAA', 'يوم/شهر/سنة') }, { v: 'iso', l: L('AAAA-MM-JJ', 'سنة-شهر-يوم') }, { v: 'us', l: L('MM/JJ/AAAA', 'شهر/يوم/سنة') }])]);
  rowCard('daysBetween', 'calc', 'calc', '#ec4899',
    L('Jours entre deux dates', 'أيام بين تاريخين'),
    L('Nombre de jours entre deux colonnes de dates.', 'عدد الأيام بين عمودي تاريخ.'),
    (ds, p) => { const i = colIndex(ds, p.a), k = colIndex(ds, p.b); if (i < 0 || k < 0) return ds; const j = addCol(ds, trim(p.name) || 'Jours', 'number'); for (const r of ds.rows) { const x = toDate(r[i]), y = toDate(r[k]); r[j] = x && y ? Math.round((y - x) / 864e5) : ''; } return ds; },
    'none', [P.col('a', L('Date de début', 'تاريخ البداية')), P.col('b', L('Date de fin', 'تاريخ النهاية')), P.text('name', L('Nom', 'الاسم'))]);
  rowCard('percent', 'calc', 'calc', '#ec4899',
    L('Pourcentage', 'نسبة مئوية'),
    L('Part de chaque ligne dans le total d’une colonne.', 'حصة كل سطر من مجموع عمود.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const total = ds.rows.reduce((s, r) => s + (toNum(r[i]) || 0), 0); const j = addCol(ds, trim(p.name) || '% ' + colName(ds, p.col), 'number'); for (const r of ds.rows) { const n = toNum(r[i]); r[j] = Number.isFinite(n) && total ? Math.round((n / total) * 1000) / 10 : ''; } return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.text('name', L('Nom', 'الاسم'))]);
  rowCard('maskNin', 'calc', 'calc', '#ec4899',
    L('Masquer un identifiant', 'تخفية المعرّف'),
    L('Garde le début et la fin, cache le milieu (loi 18-07).', 'إظهار البداية والنهاية وإخفاء الوسط (قانون 18-07).'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const keep = Math.max(0, toNum(p.keep) || 4); for (const r of ds.rows) { const s = norm(r[i]); if (s.length > keep * 2) r[i] = s.slice(0, keep) + '*'.repeat(Math.min(8, s.length - keep * 2)) + s.slice(-keep); } return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.num('keep', L('Chiffres visibles à chaque bout', 'أرقام ظاهرة من كل طرف'), { def: 4 })]);

  /* =============================================================== COMBINE */
  function other(ctx) { return ctx && ctx.other ? ctx.other() : null; }
  rowCard('joinLeft', 'join', 'link', '#6366f1',
    L('Joindre (garder tout)', 'دمج (الاحتفاظ بالكل)'),
    L('Ajoute les colonnes de l’autre fichier, sans perdre de lignes.', 'إضافة أعمدة الملف الآخر دون فقدان أسطر.'),
    (ds, p, ctx) => {
      const o = other(ctx); if (!o) return ds;
      const i = colIndex(ds, p.col), j = colIndex(o, p.ocol); if (i < 0 || j < 0) return ds;
      const idx = new Map(); for (const r of o.rows) { const k = fold(r[j]); if (!idx.has(k)) idx.set(k, r); }
      const maps = [];
      o.cols.forEach((c, x) => { if (x !== j) maps.push({ from: x, to: addCol(ds, c.name, c.type) }); });
      for (const r of ds.rows) {
        const hit = idx.get(fold(r[i]));
        for (const m of maps) r[m.to] = hit ? hit[m.from] : '';
      }
      return ds;
    },
    'col', [P.col('col', L('Colonne ici', 'العمود هنا')), { k: 'ocol', type: 'ocol', label: L('Colonne dans l’autre fichier', 'العمود في الملف الآخر') }]);
  rowCard('joinInner', 'join', 'link', '#6366f1',
    L('Joindre (seulement les correspondances)', 'دمج (المطابقات فقط)'),
    L('Ne garde que les lignes présentes dans les deux fichiers.', 'الاحتفاظ بالأسطر الموجودة في الملفين فقط.'),
    (ds, p, ctx) => {
      const o = other(ctx); if (!o) return ds;
      const i = colIndex(ds, p.col), j = colIndex(o, p.ocol); if (i < 0 || j < 0) return ds;
      const idx = new Map(); for (const r of o.rows) { const k = fold(r[j]); if (!idx.has(k)) idx.set(k, r); }
      const maps = [];
      o.cols.forEach((c, x) => { if (x !== j) maps.push({ from: x, to: addCol(ds, c.name, c.type) }); });
      ds.rows = ds.rows.filter(r => idx.has(fold(r[i]))).map(r => { const hit = idx.get(fold(r[i])); for (const m of maps) r[m.to] = hit[m.from]; return r; });
      return ds;
    },
    'col', [P.col('col', L('Colonne ici', 'العمود هنا')), { k: 'ocol', type: 'ocol', label: L('Colonne dans l’autre fichier', 'العمود في الملف الآخر') }]);
  rowCard('lookup', 'join', 'link', '#6366f1',
    L('Chercher une info', 'جلب معلومة'),
    L('Récupère une seule colonne de l’autre fichier.', 'جلب عمود واحد من الملف الآخر.'),
    (ds, p, ctx) => {
      const o = other(ctx); if (!o) return ds;
      const i = colIndex(ds, p.col), j = colIndex(o, p.ocol), k = colIndex(o, p.vcol); if (i < 0 || j < 0 || k < 0) return ds;
      const idx = new Map(); for (const r of o.rows) { const key = fold(r[j]); if (!idx.has(key)) idx.set(key, r[k]); }
      const t = addCol(ds, trim(p.name) || o.cols[k].name);
      for (const r of ds.rows) r[t] = idx.has(fold(r[i])) ? idx.get(fold(r[i])) : '';
      return ds;
    },
    'col', [P.col('col', L('Colonne ici', 'العمود هنا')), { k: 'ocol', type: 'ocol', label: L('Colonne dans l’autre fichier', 'العمود في الملف الآخر') }, { k: 'vcol', type: 'oval', label: L('Valeur à récupérer', 'القيمة المسحوبة') }, P.text('name', L('Nom de la colonne', 'اسم العمود'))]);
  rowCard('present', 'join', 'link', '#6366f1',
    L('Présent dans l’autre fichier', 'موجود في الملف الآخر'),
    L('Ajoute OUI / NON selon la présence de la clé.', 'إضافة نعم/لا حسب وجود المفتاح.'),
    (ds, p, ctx) => {
      const o = other(ctx); if (!o) return ds;
      const i = colIndex(ds, p.col), j = colIndex(o, p.ocol); if (i < 0 || j < 0) return ds;
      const set = new Set(o.rows.map(r => fold(r[j])));
      const t = addCol(ds, trim(p.name) || 'Présent');
      for (const r of ds.rows) r[t] = set.has(fold(r[i])) ? 'OUI' : 'NON';
      return ds;
    },
    'col', [P.col('col', L('Colonne ici', 'العمود هنا')), { k: 'ocol', type: 'ocol', label: L('Colonne dans l’autre fichier', 'العمود في الملف الآخر') }]);
  rowCard('appendRows', 'join', 'link', '#6366f1',
    L('Ajouter les lignes de l’autre', 'إضافة أسطر الملف الآخر'),
    L('Empile les deux fichiers, colonne par nom.', 'تكديس الملفين حسب اسم العمود.'),
    (ds, p, ctx) => {
      const o = other(ctx); if (!o) return ds;
      const map = ds.cols.map(c => { const k = o.cols.find(x => fold(x.name) === fold(c.name)); return k ? colIndex(o, k.c) : -1; });
      for (const r of o.rows) ds.rows.push(map.map(i => (i >= 0 ? r[i] : '')));
      return ds;
    });
  rowCard('conflicts', 'join', 'link', '#6366f1',
    L('Valeurs qui se contredisent', 'قيم متناقضة'),
    L('Garde les lignes où la même clé a des valeurs différentes.', 'الاحتفاظ بالأسطر التي تختلف فيها القيم لنفس المفتاح.'),
    (ds, p, ctx) => {
      const o = other(ctx); if (!o) return ds;
      const i = colIndex(ds, p.col), j = colIndex(o, p.ocol), k = colIndex(o, p.vcol); if (i < 0 || j < 0 || k < 0) return ds;
      const idx = new Map(); for (const r of o.rows) { const key = fold(r[j]); if (!idx.has(key)) idx.set(key, r[k]); }
      ds.rows = ds.rows.filter(r => idx.has(fold(r[i])) && fold(idx.get(fold(r[i]))) !== fold(r[colIndex(ds, p.vhere) >= 0 ? colIndex(ds, p.vhere) : i]));
      return ds;
    },
    'col', [P.col('col', L('Clé ici', 'المفتاح هنا')), { k: 'ocol', type: 'ocol', label: L('Clé dans l’autre fichier', 'المفتاح في الملف الآخر') }, P.col('vhere', L('Valeur ici', 'القيمة هنا')), { k: 'vcol', type: 'oval', label: L('Valeur là-bas', 'القيمة هناك') }]);

  /* ============================================================= SUMMARISE */
  rowCard('groupCount', 'sum', 'chart', '#22c55e',
    L('Compter par groupe', 'العد حسب مجموعة'),
    L('Une ligne par valeur avec le nombre de lignes.', 'سطر واحد لكل قيمة مع عدد الأسطر.'),
    (ds, p) => {
      const i = colIndex(ds, p.col); if (i < 0) return ds;
      const m = new Map();
      for (const r of ds.rows) { const k = S(r[i]).trim() || '(vide)'; m.set(k, (m.get(k) || 0) + 1); }
      const out = [...m.entries()].sort((a, b) => b[1] - a[1]);
      return { cols: [{ c: 'g0', name: colName(ds, p.col), type: 'text' }, { c: 'g1', name: 'Nombre', type: 'number' }], rows: out.map(([k, n]) => [k, n]) };
    },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('groupSum', 'sum', 'chart', '#22c55e',
    L('Somme par groupe', 'المجموع حسب مجموعة'),
    L('Additionne une colonne pour chaque groupe.', 'جمع عمود لكل مجموعة.'),
    (ds, p) => {
      const i = colIndex(ds, p.col), j = colIndex(ds, p.val); if (i < 0 || j < 0) return ds;
      const agg = p.agg || 'sum';
      const m = new Map();
      for (const r of ds.rows) {
        const k = S(r[i]).trim() || '(vide)'; const n = toNum(r[j]);
        const cur = m.get(k) || { n: 0, sum: 0, vals: [] };
        if (Number.isFinite(n)) { cur.n++; cur.sum += n; cur.vals.push(n); }
        m.set(k, cur);
      }
      const out = [...m.entries()].map(([k, v]) => [k, agg === 'sum' ? Math.round(v.sum * 100) / 100 : agg === 'avg' ? (v.n ? Math.round((v.sum / v.n) * 100) / 100 : '') : agg === 'min' ? Math.min(...v.vals) : agg === 'max' ? Math.max(...v.vals) : v.n]);
      const label = { sum: 'Somme', avg: 'Moyenne', count: 'Nombre', min: 'Minimum', max: 'Maximum' }[agg] || 'Somme';
      return { cols: [{ c: 'g0', name: colName(ds, p.col), type: 'text' }, { c: 'g1', name: label + ' ' + colName(ds, p.val), type: 'number' }], rows: out };
    },
    'none', [P.col('col', L('Grouper par', 'التجميع حسب')), P.col('val', L('Colonne de valeurs', 'عمود القيم')), P.sel('agg', L('Calcul', 'الحساب'), [{ v: 'sum', l: L('Somme', 'المجموع') }, { v: 'avg', l: L('Moyenne', 'المعدل') }, { v: 'count', l: L('Nombre', 'العدد') }, { v: 'min', l: L('Minimum', 'الأدنى') }, { v: 'max', l: L('Maximum', 'الأقصى') }])]);
  rowCard('distinct', 'sum', 'chart', '#22c55e',
    L('Valeurs distinctes', 'القيم المختلفة'),
    L('La liste des valeurs uniques d’une colonne.', 'قائمة القيم الفريدة في عمود.'),
    (ds, p) => {
      const i = colIndex(ds, p.col); if (i < 0) return ds;
      const seen = new Map();
      for (const r of ds.rows) { const k = S(r[i]).trim() || '(vide)'; seen.set(k, (seen.get(k) || 0) + 1); }
      return { cols: [{ c: 'g0', name: colName(ds, p.col), type: 'text' }, { c: 'g1', name: 'Occurrences', type: 'number' }], rows: [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, n]) };
    },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('topValues', 'sum', 'chart', '#22c55e',
    L('Top des valeurs', 'أعلى القيم'),
    L('Les N valeurs les plus fréquentes.', 'أكثر N قيمة تكرارًا.'),
    (ds, p) => {
      const i = colIndex(ds, p.col); if (i < 0) return ds;
      const n = Math.max(1, toNum(p.n) || 10);
      const seen = new Map();
      for (const r of ds.rows) { const k = S(r[i]).trim() || '(vide)'; seen.set(k, (seen.get(k) || 0) + 1); }
      return { cols: [{ c: 'g0', name: colName(ds, p.col), type: 'text' }, { c: 'g1', name: 'Occurrences', type: 'number' }], rows: [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, v]) };
    },
    'col', [P.col('col', L('Colonne', 'العمود')), P.num('n', L('Combien', 'العدد'), { def: 10 })]);
  rowCard('totalRow', 'sum', 'chart', '#22c55e',
    L('Ligne de total', 'سطر المجموع'),
    L('Ajoute une ligne TOTAL en bas avec les sommes.', 'إضافة سطر المجموع في الأسفل.'),
    (ds, p) => {
      const row = ds.cols.map((c, i) => {
        if (i === 0) return 'TOTAL';
        const sum = ds.rows.reduce((s, r) => s + (Number.isFinite(toNum(r[i])) && S(r[i]).trim() !== '' ? toNum(r[i]) : 0), 0);
        return sum ? sum : '';
      });
      ds.rows.push(row);
      return ds;
    });
  rowCard('countAll', 'sum', 'chart', '#22c55e',
    L('Nombre de lignes', 'عدد الأسطر'),
    L('Une seule cellule avec le nombre de lignes.', 'خانة واحدة بعدد الأسطر.'),
    ds => ({ cols: [{ c: 'g0', name: 'Lignes', type: 'number' }], rows: [[ds.rows.length]] }));
  rowCard('profile', 'sum', 'chart', '#22c55e',
    L('Profil de la table', 'ملف الجدول'),
    L('Une ligne par colonne : vides, valeurs différentes.', 'سطر لكل عمود: الفراغات، القيم المختلفة.'),
    ds => {
      const rows = ds.cols.map((c, i) => {
        let empty = 0; const set = new Set();
        for (const r of ds.rows) { if (isEmpty(r[i])) empty++; else set.add(fold(r[i])); }
        return [c.name, c.type, ds.rows.length, empty, set.size];
      });
      return { cols: [{ c: 'p0', name: 'Colonne', type: 'text' }, { c: 'p1', name: 'Type', type: 'text' }, { c: 'p2', name: 'Lignes', type: 'number' }, { c: 'p3', name: 'Vides', type: 'number' }, { c: 'p4', name: 'Différentes', type: 'number' }], rows };
    });
  rowCard('splitByValue', 'sum', 'chart', '#22c55e',
    L('Une feuille par valeur', 'ورقة لكل قيمة'),
    L('À l’export, un onglet ou un fichier par valeur.', 'عند التصدير: ورقة أو ملف لكل قيمة.'),
    (ds, p) => { ds.split = { col: p.col, mode: p.mode || 'sheet' }; return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.sel('mode', L('Séparer en', 'التقسيم إلى'), [{ v: 'sheet', l: L('Feuilles', 'أوراق') }, { v: 'file', l: L('Fichiers', 'ملفات') }])]);

  /* ================================================================== OUT */
  rowCard('magic', 'out', 'calc', '#ef4444',
    L('Formule magique', 'معادلة سحرية'),
    L('Écrivez une formule Excel (SI, ARRONDI, GAUCHE, ANNEE, AGE…) dans une nouvelle colonne.', 'اكتب معادلة إكسل (SI، ARRONDI، GAUCHE، ANNEE، AGE…) في عمود جديد.'),
    (ds, p) => {
      if (!trim(p.formula)) return ds;
      const j = addCol(ds, trim(p.name) || 'Formule');
      const cols = ds.cols;
      for (const r of ds.rows) {
        try {
          r[j] = evalFormula(p.formula, {
            value: name => { const i = cols.findIndex(c => fold(c.name) === fold(name)); return i >= 0 ? r[i] : ''; },
            now: new Date(),
          });
        } catch (e) { r[j] = '#ERREUR'; }
      }
      return ds;
    },
    'none', [P.text('name', L('Nom de la colonne', 'اسم العمود')), P.text('formula', L('Formule', 'المعادلة'), { def: 'SI([Age]>=18;"majeur";"mineur")' })]);
  rowCard('concatRow', 'out', 'download', '#ef4444',
    L('Une ligne de texte', 'سطر نصي واحد'),
    L('Colle toutes les colonnes en une seule valeur par ligne.', 'لصق كل الأعمدة في قيمة واحدة لكل سطر.'),
    ds => ({ cols: [{ c: 'l0', name: 'Ligne', type: 'text' }], rows: ds.rows.map(r => [r.filter(v => !isEmpty(v)).map(v => S(v).trim()).join(' · ')]) }));
  rowCard('transpose', 'out', 'download', '#ef4444',
    L('Transposer', 'قلب الجدول'),
    L('Inverse lignes et colonnes.', 'تبديل الأسطر والأعمدة.'),
    ds => {
      const head = ['', ...ds.rows.slice(0, 500).map((r, i) => String(i + 1))];
      const rows = ds.cols.map((c, i) => [c.name, ...ds.rows.slice(0, 500).map(r => r[i])]);
      return { cols: head.map((h, k) => ({ c: 't' + k, name: h || '#', type: 'text' })), rows };
    });
  rowCard('toDate', 'out', 'download', '#ef4444',
    L('Convertir en date', 'تحويل إلى تاريخ'),
    L('Marque une colonne comme date pour le tri et l’export.', 'تعليم عمود كتاريخ للترتيب والتصدير.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; for (const r of ds.rows) { const d = toDate(r[i]); if (d) r[i] = fmtDate(d, 'dmy'); } ds.cols[i].type = 'date'; return ds; },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('toText', 'out', 'download', '#ef4444',
    L('Forcer en texte', 'إجبار كنص'),
    L('Garde les zéros au début (codes, NIN).', 'الاحتفاظ بالأصفار في البداية (رموز، أرقام تعريف).'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; for (const r of ds.rows) r[i] = S(r[i]); ds.cols[i].type = 'text'; return ds; },
    'col', [P.col('col', L('Colonne', 'العمود'))]);


  /* =========================================================== extra cards */
  cellCard('invisible', 'clean', 'broom', '#0ea5e9',
    L('Caractères invisibles', 'أحرف غير مرئية'),
    L('Retire les espaces insécables et caractères de contrôle.', 'إزالة الفراغات غير القابلة للفصل والأحرف الخاصة.'),
    { fn: v => S(v).replace(/[\u00a0\u2007\u202f\u200b\ufeff]/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim() });
  rowCard('dupesOnly', 'find', 'search', '#8b5cf6',
    L('Seulement les doublons', 'التكرارات فقط'),
    L('Garde les lignes qui apparaissent plusieurs fois.', 'الاحتفاظ بالأسطر التي تتكرر.'),
    ds => {
      const m = new Map();
      for (const r of ds.rows) { const k = r.map(fold).join('\u0001'); m.set(k, (m.get(k) || 0) + 1); }
      ds.rows = ds.rows.filter(r => m.get(r.map(fold).join('\u0001')) > 1);
      return ds;
    });
  rowCard('sortLength', 'order', 'sort', '#14b8a6',
    L('Trier par longueur', 'ترتيب حسب الطول'),
    L('Les valeurs les plus courtes d’abord.', 'القيم الأقصر أولًا.'),
    (ds, p) => { const i = colIndex(ds, p.col); if (i < 0) return ds; const dir = p.dir === 'desc' ? -1 : 1; ds.rows.sort((a, b) => (S(a[i]).length - S(b[i]).length) * dir); return ds; },
    'col', [P.col('col', L('Colonne', 'العمود')), P.sel('dir', L('Sens', 'الاتجاه'), [{ v: 'asc', l: L('Court d’abord', 'الأقصر أولًا') }, { v: 'desc', l: L('Long d’abord', 'الأطول أولًا') }])]);
  rowCard('moveFirst', 'cols', 'columns', '#f59e0b',
    L('Mettre une colonne en premier', 'تقديم عمود إلى الأول'),
    L('Déplace la colonne choisie tout à gauche.', 'نقل العمود المختار إلى أقصى اليسار.'),
    (ds, p) => {
      const i = colIndex(ds, p.col); if (i <= 0) return ds;
      const order = [i, ...ds.cols.map((c, k) => k).filter(k => k !== i)];
      ds.cols = order.map(k => ds.cols[k]);
      ds.rows = ds.rows.map(r => order.map(k => r[k]));
      return ds;
    },
    'col', [P.col('col', L('Colonne', 'العمود'))]);
  rowCard('countByYear', 'sum', 'chart', '#22c55e',
    L('Compter par année', 'العد حسب السنة'),
    L('Nombre de lignes par année d’une colonne de dates.', 'عدد الأسطر حسب السنة في عمود تواريخ.'),
    (ds, p) => {
      const i = colIndex(ds, p.col); if (i < 0) return ds;
      const m = new Map();
      for (const r of ds.rows) { const d = toDate(r[i]); const k = d ? String(d.getUTCFullYear()) : '(sans date)'; m.set(k, (m.get(k) || 0) + 1); }
      return { cols: [{ c: 'y0', name: 'Année', type: 'text' }, { c: 'y1', name: 'Lignes', type: 'number' }], rows: [...m.entries()].sort((a, b) => S(a[0]).localeCompare(S(b[0]))).map(([k, n]) => [k, n]) };
    },
    'col', [P.col('col', L('Colonne de date', 'عمود التاريخ'))]);

  /* --------------------------------------------------------------- engine */
  const BY_ID = new Map(CARDS.map(c => [c.id, c]));
  function list(opts) {
    const o = opts || {};
    let out = CARDS.slice();
    if (o.saved && o.saved.length) {
      out = out.concat(o.saved.map(s => ({
        id: 'saved:' + s.id, custom: true, group: 'out', icon: s.icon || 'star', color: s.color || '#a855f7',
        label: { fr: s.name, ar: s.name }, desc: { fr: s.desc || '', ar: s.desc || '' },
        chain: typeof s.chain === 'string' ? JSON.parse(s.chain) : s.chain,
      })));
    }
    return out;
  }
  function get(id, opts) { return list(opts).find(c => c.id === id) || null; }
  function defaults(c) {
    const p = {};
    for (const prm of c.params || []) if (prm.def != null) p[prm.k] = prm.def;
    return p;
  }
  /** Applique une chaîne. Chaque étape : { card:'trim', p:{col:'c1'}, off:false } */
  function apply(ds, chain, ctx) {
    let cur = clone(ds);
    const log = [];
    for (const step of chain || []) {
      if (!step || step.off) { log.push({ card: step && step.card, skipped: true }); continue; }
      const c = get(step.card, ctx && ctx.saved ? { saved: ctx.saved } : undefined);
      if (!c) throw new Error('carte inconnue: ' + step.card);
      if (c.custom) { cur = apply(cur, c.chain, ctx).ds; log.push({ card: c.id, custom: true }); continue; }
      const out = c.run(cur, step.p || {}, ctx || {});
      if (out) cur = out;
      log.push({ card: c.id });
    }
    return { ds: cur, log };
  }
  /** Suggère des cartes à partir des défauts du fichier (aperçu). */
  function suggest(ds) {
    const out = [];
    for (let i = 0; i < ds.cols.length; i++) {
      const c = ds.cols[i];
      let spaces = 0, dup = 0, txtNum = 0, dates = 0, empties = 0;
      const seen = new Set();
      for (const r of ds.rows.slice(0, 500)) {
        const v = r[i];
        if (isEmpty(v)) { empties++; continue; }
        if (S(v) !== S(v).trim() || /\s{2,}/.test(S(v))) spaces++;
        const f = fold(v); if (seen.has(f)) dup++; else seen.add(f);
        if (c.type === 'text' && Number.isFinite(toNum(v)) && S(v).trim() !== '' && /[,\s]/.test(S(v))) txtNum++;
        if (c.type === 'date') dates++;
      }
      if (spaces) out.push({ card: 'trim', p: { col: c.c }, why: { fr: `${spaces} valeur(s) avec des espaces en trop`, ar: `${spaces} قيمة فيها فراغات زائدة` }, col: c });
      if (txtNum) out.push({ card: 'toNumber', p: { col: c.c }, why: { fr: `${txtNum} nombre(s) stockés en texte`, ar: `${txtNum} رقم مخزن كنص` }, col: c });
      if (dup > 0) out.push({ card: 'dedupe', p: {}, why: { fr: `${dup} doublon(s) dans « ${c.name} »`, ar: `${dup} تكرار في «${c.name}»` }, col: c });
      if (empties) out.push({ card: 'fill', p: { col: c.c, to: '' }, why: { fr: `${empties} cellule(s) vide(s)`, ar: `${empties} خانة فارغة` }, col: c });
    }
    return out.slice(0, 8);
  }
  /** Devine la meilleure colonne de rapprochement entre deux fichiers. */
  function guessKey(a, b) {
    let best = null;
    for (const ca of a.cols) {
      const ia = colIndex(a, ca.c);
      const sampleA = a.rows.slice(0, 2000).map(r => fold(r[ia])).filter(Boolean);
      if (!sampleA.length) continue;
      for (const cb of b.cols) {
        const ib = colIndex(b, cb.c);
        const setB = new Set(b.rows.slice(0, 5000).map(r => fold(r[ib])).filter(Boolean));
        if (!setB.size) continue;
        let hit = 0; for (const v of sampleA) if (setB.has(v)) hit++;
        const r = hit / sampleA.length;
        const nameBonus = fold(ca.name) === fold(cb.name) ? 0.05 : 0;
        const sc = r + nameBonus;
        if (!best || sc > best.score) best = { score: sc, col: ca.c, ocol: cb.c, ratio: r, aName: ca.name, bName: cb.name };
      }
    }
    return best && best.ratio > 0.15 ? best : null;
  }

  return { GROUPS, CARDS, list, get, apply, defaults, suggest, guessKey, evalFormula, toNum, toDate, d8, fmtDate, fold, age, clone };
});
