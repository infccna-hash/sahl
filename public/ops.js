/* Sahl action cards: every way to change a spreadsheet, as small combinable steps.
   The same file runs in the browser (instant preview on a sample) and on the server (whole file).
   A table is { cols: [names], rows: [[text, ...], ...] }. Steps refer to columns by name, so a saved
   combo works on any file that has columns with the same names. */
(function (root) {
  'use strict';

  /* ---------- value helpers ---------- */
  const S = v => (v == null ? '' : String(v));
  const fold = v => S(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const deacc = v => S(v).normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
  function num(v) {
    let s = S(v).replace(/[\s  ]/g, '').replace(/(DA|DZD|€|\$|%)$/i, '');
    if (!s) return null;
    const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
    if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (c >= 0) s = (s.match(/,/g).length > 1) ? s.replace(/,/g, '') : s.replace(',', '.');
    return /^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s) ? Number(s) : null;
  }
  const fmt = n => (n == null || !isFinite(n) ? '' : String(Math.round(n * 1e6) / 1e6));
  // any common date text -> [y, m, d] or null
  function date(v) {
    const t = S(v).trim(); let m;
    if ((m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/))) {
      let y = +m[3]; if (y < 100) y += y > 30 ? 1900 : 2000;
      if (+m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31) return [y, +m[2], +m[1]];
      return null;
    }
    if ((m = t.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/))) return [+m[1], +m[2], +m[3]];
    if ((m = t.match(/^(\d{4})(\d{2})(\d{2})$/)) && +m[2] <= 12 && +m[3] <= 31) return [+m[1], +m[2], +m[3]];
    if (/^\d{5}(\.\d+)?$/.test(t) && +t > 20000 && +t < 60000) { const x = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 864e5); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()]; }
    return null;
  }
  const p2 = n => String(n).padStart(2, '0');
  const dfmt = (a, f) => !a ? '' : f === 'iso' ? `${a[0]}-${p2(a[1])}-${p2(a[2])}` : f === 'us' ? `${p2(a[1])}/${p2(a[2])}/${a[0]}` : `${p2(a[2])}/${p2(a[1])}/${a[0]}`;
  const dnum = a => Date.UTC(a[0], a[1] - 1, a[2]) / 864e5;
  const today = () => { const x = new Date(); return [x.getFullYear(), x.getMonth() + 1, x.getDate()]; };
  function age(a, ref) { if (!a) return null; const r = ref || today(); let y = r[0] - a[0]; if (r[1] < a[1] || (r[1] === a[1] && r[2] < a[2])) y--; return y; }
  const coll = typeof Intl !== 'undefined' ? new Intl.Collator('fr', { numeric: true, sensitivity: 'base' }) : null;
  function cmp(a, b) {
    if (a === '' && b !== '') return 1; if (b === '' && a !== '') return -1;
    const na = num(a), nb = num(b); if (na != null && nb != null && S(a).replace(/\D/g, '').length < 15) return na - nb;
    const da = date(a), db = date(b); if (da && db) return dnum(da) - dnum(db);
    return coll ? coll.compare(S(a), S(b)) : S(a) < S(b) ? -1 : S(a) > S(b) ? 1 : 0;
  }
  const title = s => S(s).toLowerCase().replace(/(^|[\s\-'’(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

  /* ---------- table helpers ---------- */
  class StepError extends Error { constructor(code, arg) { super(code); this.code = code; this.arg = arg; } }
  function ci(t, name, soft) {
    if (name == null || name === '') { if (soft) return -1; throw new StepError('need_col'); }
    let i = t.cols.indexOf(name); if (i < 0) { const f = fold(name); i = t.cols.findIndex(c => fold(c) === f); }
    if (i < 0 && !soft) throw new StepError('missing_col', name);
    return i;
  }
  const cis = (t, names) => { const l = (names || []).map(n => ci(t, n)); if (!l.length) throw new StepError('need_col'); return l; };
  const uniq = (t, n) => { let x = S(n).trim() || 'Colonne', k = 2; const has = v => t.cols.some(c => fold(c) === fold(v)); while (has(x)) x = `${S(n).trim()} ${k++}`; return x; };
  const addCol = (t, name, fn, at) => { const n = uniq(t, name); const pos = at == null ? t.cols.length : at; return { cols: [...t.cols.slice(0, pos), n, ...t.cols.slice(pos)], rows: t.rows.map((r, i) => { const x = r.slice(); x.splice(pos, 0, S(fn(r, i))); return x; }) }; };
  const mapCells = (t, cols, fn) => { const idx = cols && cols.length ? cis(t, cols) : t.cols.map((c, i) => i); return { cols: t.cols, rows: t.rows.map(r => { const x = r.slice(); for (const i of idx) x[i] = S(fn(S(x[i]), i)); return x; }) }; };
  const keyOf = (r, idx, exact) => idx.map(i => exact ? S(r[i]).trim() : fold(r[i])).join('\u0001');

  /* ---------- conditions (shared by filter, remove, if-column, count…) ---------- */
  const CONDS = ['eq', 'ne', 'has', 'nhas', 'starts', 'ends', 'gt', 'lt', 'ge', 'le', 'between', 'empty', 'filled', 'inlist', 'dup', 'unique', 'isnum', 'isdate', 'agegt', 'agelt', 'after', 'before'];
  const NOVAL = new Set(['empty', 'filled', 'dup', 'unique', 'isnum', 'isdate']);
  function condFn(t, p) {
    const i = ci(t, p.col), op = p.op || 'eq', v = S(p.value), v2 = S(p.value2), fv = fold(v);
    if (op === 'dup' || op === 'unique') {
      const n = new Map(); t.rows.forEach(r => { const k = fold(r[i]); if (k) n.set(k, (n.get(k) || 0) + 1); });
      return r => { const k = fold(r[i]); const c = k ? n.get(k) : 0; return op === 'dup' ? c > 1 : c === 1; };
    }
    const list = op === 'inlist' ? new Set(v.split(/[,;\n]+/).map(fold).filter(Boolean)) : null;
    const nv = num(v), nv2 = num(v2), dv = date(v), dv2 = date(v2);
    return r => {
      const x = S(r[i]); const fx = fold(x);
      switch (op) {
        case 'eq': return nv != null && num(x) != null ? num(x) === nv : fx === fv;
        case 'ne': return !(nv != null && num(x) != null ? num(x) === nv : fx === fv);
        case 'has': return fx.includes(fv);
        case 'nhas': return !fx.includes(fv);
        case 'starts': return fx.startsWith(fv);
        case 'ends': return fx.endsWith(fv);
        case 'gt': case 'lt': case 'ge': case 'le': {
          let a = num(x), b = nv;
          if ((a == null || b == null) && date(x) && dv) { a = dnum(date(x)); b = dnum(dv); }
          if (a == null || b == null) return false;
          return op === 'gt' ? a > b : op === 'lt' ? a < b : op === 'ge' ? a >= b : a <= b;
        }
        case 'between': {
          let a = num(x), lo = nv, hi = nv2;
          if ((a == null || lo == null) && date(x) && dv && dv2) { a = dnum(date(x)); lo = dnum(dv); hi = dnum(dv2); }
          return a != null && lo != null && hi != null && a >= Math.min(lo, hi) && a <= Math.max(lo, hi);
        }
        case 'empty': return x.trim() === '';
        case 'filled': return x.trim() !== '';
        case 'inlist': return list.has(fx);
        case 'isnum': return num(x) != null;
        case 'isdate': return !!date(x);
        case 'agegt': { const a = age(date(x)); return a != null && a > nv; }
        case 'agelt': { const a = age(date(x)); return a != null && a < nv; }
        case 'after': return !!(date(x) && dv) && dnum(date(x)) > dnum(dv);
        case 'before': return !!(date(x) && dv) && dnum(date(x)) < dnum(dv);
        default: return true;
      }
    };
  }

  /* ---------- the little formula language: [Column] + 2, SI([Age]>60;"oui";"non"), … ---------- */
  const FN = {
    IF: (c, a, b) => (truthy(c) ? a : b), SI: 'IF', AND: (...a) => a.every(truthy), ET: 'AND', OR: (...a) => a.some(truthy), OU: 'OR', NOT: a => !truthy(a), NON: 'NOT',
    ROUND: (a, n) => { const k = Math.pow(10, toN(n) || 0); return Math.round(toN(a) * k) / k; }, ARRONDI: 'ROUND',
    ABS: a => Math.abs(toN(a)), MIN: (...a) => Math.min(...a.map(toN)), MAX: (...a) => Math.max(...a.map(toN)),
    SUM: (...a) => a.reduce((s, x) => s + (toN(x) || 0), 0), SOMME: 'SUM', AVG: (...a) => a.reduce((s, x) => s + (toN(x) || 0), 0) / (a.length || 1), MOYENNE: 'AVG',
    LEN: a => S(a).length, NBCAR: 'LEN', UPPER: a => S(a).toUpperCase(), MAJUSCULE: 'UPPER', LOWER: a => S(a).toLowerCase(), MINUSCULE: 'LOWER', PROPER: a => title(a), NOMPROPRE: 'PROPER',
    TRIM: a => S(a).replace(/\s+/g, ' ').trim(), SUPPRESPACE: 'TRIM', LEFT: (a, n) => S(a).slice(0, n == null ? 1 : toN(n)), GAUCHE: 'LEFT',
    RIGHT: (a, n) => { const s = S(a), k = n == null ? 1 : toN(n); return k ? s.slice(-k) : ''; }, DROITE: 'RIGHT', MID: (a, s, n) => S(a).substr(toN(s) - 1, toN(n)), STXT: 'MID',
    CONCAT: (...a) => a.map(S).join(''), CONCATENER: 'CONCAT', REPLACE: (a, f, r) => S(a).split(S(f)).join(S(r)), SUBSTITUE: 'REPLACE',
    CONTAINS: (a, b) => fold(a).includes(fold(b)), CONTIENT: 'CONTAINS', ISEMPTY: a => S(a).trim() === '', ESTVIDE: 'ISEMPTY', IFEMPTY: (a, b) => (S(a).trim() === '' ? b : a), SIVIDE: 'IFEMPTY',
    YEAR: a => (date(a) || [''])[0], ANNEE: 'YEAR', MONTH: a => (date(a) || ['', ''])[1], MOIS: 'MONTH', DAY: a => (date(a) || ['', '', ''])[2], JOUR: 'DAY',
    TODAY: () => dfmt(today()), AUJOURDHUI: 'TODAY', AGE: a => age(date(a)) ?? '', DAYS: (a, b) => { const x = date(a), y = date(b); return x && y ? dnum(y) - dnum(x) : ''; }, JOURS: 'DAYS',
    TEXT: a => S(a), TEXTE: 'TEXT', VALUE: a => toN(a), CNUM: 'VALUE',
  };
  const toN = v => (typeof v === 'number' ? v : typeof v === 'boolean' ? +v : num(v) ?? (S(v).trim() === '' ? 0 : NaN));
  const truthy = v => (typeof v === 'boolean' ? v : typeof v === 'number' ? v !== 0 : !!S(v).trim() && !/^(faux|false|non|no|0)$/i.test(S(v).trim()));
  function compile(src, t) {
    const s = S(src); let i = 0;
    const toks = [];
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '[') { const j = s.indexOf(']', i); if (j < 0) throw new StepError('formula'); toks.push({ k: 'col', v: s.slice(i + 1, j) }); i = j + 1; continue; }
      if (c === '"' || c === '“' || c === '«') { const end = c === '"' ? '"' : c === '“' ? '”' : '»'; const j = s.indexOf(end, i + 1); if (j < 0) throw new StepError('formula'); toks.push({ k: 'str', v: s.slice(i + 1, j) }); i = j + 1; continue; }
      const m = s.slice(i).match(/^(\d+(?:[.,]\d+)?)/); if (m) { toks.push({ k: 'num', v: Number(m[1].replace(',', '.')) }); i += m[1].length; continue; }
      const w = s.slice(i).match(/^[\p{L}_][\p{L}\p{N}_]*/u); if (w) { toks.push({ k: 'id', v: w[0] }); i += w[0].length; continue; }
      const o = s.slice(i).match(/^(<=|>=|<>|!=|==|[-+*/%&^=<>(),;])/); if (o) { toks.push({ k: 'op', v: o[1] }); i += o[1].length; continue; }
      throw new StepError('formula');
    }
    let p = 0; const peek = () => toks[p], eat = v => { if (toks[p] && toks[p].v === v) { p++; return true; } return false; };
    function primary() {
      const tk = toks[p++]; if (!tk) throw new StepError('formula');
      if (tk.k === 'num' || tk.k === 'str') return () => tk.v;
      if (tk.k === 'col') { const k = ci(t, tk.v); return r => r[k]; }
      if (tk.k === 'op' && tk.v === '(') { const e = cmpE(); if (!eat(')')) throw new StepError('formula'); return e; }
      if (tk.k === 'op' && tk.v === '-') { const e = primary(); return r => -toN(e(r)); }
      if (tk.k === 'id') {
        const up = deacc(tk.v).toUpperCase(); if (up === 'VRAI' || up === 'TRUE') return () => true; if (up === 'FAUX' || up === 'FALSE') return () => false;
        let f = FN[up]; if (typeof f === 'string') f = FN[f]; if (!f) throw new StepError('formula_fn', tk.v);
        const args = []; if (!eat('(')) throw new StepError('formula');
        if (!eat(')')) { do { args.push(cmpE()); } while (eat(';') || eat(',')); if (!eat(')')) throw new StepError('formula'); }
        if (up === 'IF' || up === 'SI') return r => (truthy(args[0](r)) ? (args[1] ? args[1](r) : true) : (args[2] ? args[2](r) : ''));
        return r => f(...args.map(a => a(r)));
      }
      throw new StepError('formula');
    }
    function pow() { let a = primary(); while (peek() && peek().v === '^') { p++; const b = primary(), x = a; a = r => Math.pow(toN(x(r)), toN(b(r))); } return a; }
    function mul() { let a = pow(); while (peek() && ['*', '/', '%'].includes(peek().v)) { const o = toks[p++].v, b = pow(), x = a; a = r => { const u = toN(x(r)), v = toN(b(r)); return o === '*' ? u * v : o === '/' ? (v ? u / v : NaN) : u % v; }; } return a; }
    function add() { let a = mul(); while (peek() && ['+', '-', '&'].includes(peek().v)) { const o = toks[p++].v, b = mul(), x = a; a = o === '&' ? r => S(x(r)) + S(b(r)) : r => (o === '+' ? toN(x(r)) + toN(b(r)) : toN(x(r)) - toN(b(r))); } return a; }
    function cmpE() {
      let a = add();
      while (peek() && ['=', '==', '<>', '!=', '<', '>', '<=', '>='].includes(peek().v)) {
        const o = toks[p++].v, b = add(), x = a;
        a = r => { const u = x(r), v = b(r); const nu = toN(u), nv = toN(v); const both = !isNaN(nu) && !isNaN(nv) && S(u).trim() !== '' && S(v).trim() !== '';
          const c = both ? nu - nv : fold(u) < fold(v) ? -1 : fold(u) > fold(v) ? 1 : 0;
          return o === '=' || o === '==' ? c === 0 : o === '<>' || o === '!=' ? c !== 0 : o === '<' ? c < 0 : o === '>' ? c > 0 : o === '<=' ? c <= 0 : c >= 0; };
      }
      return a;
    }
    const e = cmpE(); if (p < toks.length) throw new StepError('formula');
    return r => { const v = e(r); return typeof v === 'number' ? (isFinite(v) ? fmt(v) : '') : typeof v === 'boolean' ? (v ? 'OUI' : 'NON') : S(v); };
  }

  /* ---------- parameters ---------- */
  // t: col | cols | text | num | sel | file | cond | bool
  const P = {
    col: { k: 'col', t: 'col' }, cols: { k: 'cols', t: 'cols' }, colsOpt: { k: 'cols', t: 'cols', opt: 1 },
    name: d => ({ k: 'name', t: 'text', l: 'newname', d }), value: { k: 'value', t: 'text', l: 'value' },
  };
  const sel = (k, l, opts, d) => ({ k, t: 'sel', l, opts, d: d ?? opts[0] });
  const numP = (k, l, d) => ({ k, t: 'num', l, d });
  const txt = (k, l, d) => ({ k, t: 'text', l, d: d ?? '' });

  /* ---------- the cards ---------- */
  // w = world, e = picture, n = name [fr, ar, en], d = what it does [fr, ar, en], p = parameters, run(table, params, ctx)
  const L = (fr, ar, en) => [fr, ar, en];
  const CARDS = [
    /* ===== clean ===== */
    { id: 'trim', w: 'clean', e: '🧽', n: L('Enlever les espaces en trop', 'حذف المسافات الزائدة', 'Remove extra spaces'), d: L('Espaces au début, à la fin et doubles espaces', 'المسافات في البداية والنهاية والمسافات المضاعفة', 'Leading, trailing and double spaces'), p: [P.colsOpt],
      run: (t, p) => mapCells(t, p.cols, v => v.replace(/[\s ]+/g, ' ').trim()) },
    { id: 'empty_rows', w: 'clean', e: '🗑️', n: L('Supprimer les lignes vides', 'حذف الأسطر الفارغة', 'Delete empty rows'), d: L('Lignes où toutes les cases sont vides', 'الأسطر التي كل خاناتها فارغة', 'Rows where every cell is empty'), p: [],
      run: t => ({ cols: t.cols, rows: t.rows.filter(r => r.some(v => S(v).trim() !== '')) }) },
    { id: 'empty_cols', w: 'clean', e: '🧺', n: L('Supprimer les colonnes vides', 'حذف الأعمدة الفارغة', 'Delete empty columns'), d: L('Colonnes sans aucune valeur', 'أعمدة بدون أي قيمة', 'Columns with no value at all'), p: [],
      run: t => { const keep = t.cols.map((c, i) => t.rows.some(r => S(r[i]).trim() !== '')); return { cols: t.cols.filter((c, i) => keep[i]), rows: t.rows.map(r => r.filter((v, i) => keep[i])) }; } },
    { id: 'dedupe', w: 'clean', e: '👯', n: L('Supprimer les doublons', 'حذف المكررات', 'Remove duplicates'), d: L('Garde la première ligne de chaque groupe identique', 'يحتفظ بأول سطر من كل مجموعة متطابقة', 'Keeps the first row of each identical group'), p: [{ ...P.colsOpt, l: 'same_in' }],
      run: (t, p) => { const idx = p.cols && p.cols.length ? cis(t, p.cols) : t.cols.map((c, i) => i); const seen = new Set(); return { cols: t.cols, rows: t.rows.filter(r => { const k = keyOf(r, idx); if (!k.replace(/\u0001/g, '')) return true; if (seen.has(k)) return false; seen.add(k); return true; }) }; } },
    { id: 'case', w: 'clean', e: '🔠', n: L('Majuscules / minuscules', 'أحرف كبيرة / صغيرة', 'Upper / lower case'), d: L('MAJUSCULES, minuscules ou Première Lettre', 'أحرف كبيرة أو صغيرة أو الحرف الأول كبير', 'UPPER, lower or Title Case'), p: [P.colsOpt, sel('mode', 'how', ['upper', 'lower', 'title'], 'title')],
      run: (t, p) => mapCells(t, p.cols, v => (p.mode === 'upper' ? v.toUpperCase() : p.mode === 'lower' ? v.toLowerCase() : title(v))) },
    { id: 'accents', w: 'clean', e: '✨', n: L('Enlever les accents', 'حذف علامات اللهجة', 'Remove accents'), d: L('é → e, ç → c…', 'é → e ، ç → c…', 'é → e, ç → c…'), p: [P.colsOpt], run: (t, p) => mapCells(t, p.cols, deacc) },
    { id: 'replace', w: 'clean', e: '🔁', n: L('Remplacer un texte', 'استبدال نص', 'Replace text'), d: L('Comme « Rechercher et remplacer » d’Excel', 'مثل «بحث واستبدال» في إكسل', 'Like Excel’s Find & Replace'), p: [P.colsOpt, txt('find', 'find'), txt('by', 'by'), sel('mode', 'where', ['part', 'whole'])],
      run: (t, p) => { const f = S(p.find); if (!f) throw new StepError('need_value'); return mapCells(t, p.cols, v => (p.mode === 'whole' ? (fold(v) === fold(f) ? S(p.by) : v) : v.split(f).join(S(p.by)))); } },
    { id: 'fill_empty', w: 'clean', e: '🪣', n: L('Remplir les cases vides', 'ملء الخانات الفارغة', 'Fill empty cells'), d: L('Met une valeur dans chaque case vide', 'يضع قيمة في كل خانة فارغة', 'Puts a value in every empty cell'), p: [P.colsOpt, txt('value', 'value', '0')],
      run: (t, p) => mapCells(t, p.cols, v => (v.trim() === '' ? S(p.value) : v)) },
    { id: 'fill_down', w: 'clean', e: '⬇️', n: L('Recopier vers le bas', 'نسخ القيمة إلى الأسفل', 'Fill down'), d: L('Une case vide reprend la valeur du dessus (cellules fusionnées)', 'الخانة الفارغة تأخذ قيمة الخانة التي فوقها', 'An empty cell takes the value above (merged cells)'), p: [P.cols],
      run: (t, p) => { const idx = cis(t, p.cols); const last = {}; return { cols: t.cols, rows: t.rows.map(r => { const x = r.slice(); idx.forEach(i => { if (S(x[i]).trim() === '') x[i] = last[i] ?? ''; else last[i] = x[i]; }); return x; }) }; } },
    { id: 'fix_numbers', w: 'clean', e: '🔢', n: L('Réparer les nombres', 'إصلاح الأرقام', 'Fix numbers'), d: L('« 1 200,50 DA » devient 1200.5, pour pouvoir calculer', '«1 200,50 دج» يصبح 1200.5 لإمكانية الحساب', '“1 200,50 DA” becomes 1200.5 so it can be added up'), p: [P.cols],
      run: (t, p) => mapCells(t, p.cols, v => { const n = num(v); return n == null ? v : fmt(n); }) },
    { id: 'fix_dates', w: 'clean', e: '📅', n: L('Uniformiser les dates', 'توحيد التواريخ', 'Standardise dates'), d: L('Toutes les dates écrites de la même façon', 'كل التواريخ مكتوبة بنفس الطريقة', 'Every date written the same way'), p: [P.cols, sel('format', 'format', ['fr', 'iso', 'us'])],
      run: (t, p) => mapCells(t, p.cols, v => { const a = date(v); return a ? dfmt(a, p.format) : v; }) },
    { id: 'only_digits', w: 'clean', e: '0️⃣', n: L('Garder seulement les chiffres', 'الاحتفاظ بالأرقام فقط', 'Keep digits only'), d: L('Enlève lettres, tirets, espaces : « 0661-12 34 » → 06611234', 'يحذف الحروف والشرطات والمسافات', 'Removes letters, dashes, spaces'), p: [P.cols],
      run: (t, p) => mapCells(t, p.cols, v => v.replace(/\D/g, '')) },
    { id: 'remove_chars', w: 'clean', e: '✂️', n: L('Enlever des caractères', 'حذف رموز', 'Remove characters'), d: L('Chiffres, lettres, ponctuation ou caractères choisis', 'الأرقام أو الحروف أو علامات الترقيم أو رموز تختارها', 'Digits, letters, punctuation or your own list'), p: [P.colsOpt, sel('what', 'what', ['punct', 'digits', 'letters', 'custom']), txt('chars', 'chars')],
      run: (t, p) => { const ch = S(p.chars); return mapCells(t, p.cols, v => p.what === 'digits' ? v.replace(/\d/g, '') : p.what === 'letters' ? v.replace(/\p{L}/gu, '') : p.what === 'custom' ? [...v].filter(c => !ch.includes(c)).join('') : v.replace(/[^\p{L}\p{N}\s]/gu, '')); } },
    { id: 'phone', w: 'clean', e: '📱', n: L('Réparer les téléphones', 'إصلاح أرقام الهاتف', 'Fix phone numbers'), d: L('+213 661 12 34 56 → 0661123456', '+213 661 12 34 56 ← 0661123456', '+213 661 12 34 56 → 0661123456'), p: [P.cols, txt('cc', 'country_code', '213')],
      run: (t, p) => { const cc = S(p.cc).replace(/\D/g, ''); return mapCells(t, p.cols, v => { let d = v.replace(/\D/g, ''); if (!d) return v; if (cc && d.startsWith('00' + cc)) d = d.slice(2 + cc.length); else if (cc && d.startsWith(cc) && d.length > 9 + cc.length - 1) d = d.slice(cc.length); if (d.length === 9) d = '0' + d; return d; }); } },
    { id: 'email', w: 'clean', e: '📧', n: L('Réparer les e-mails', 'إصلاح البريد الإلكتروني', 'Fix e-mails'), d: L('En minuscules, sans espaces', 'بأحرف صغيرة وبدون مسافات', 'Lower case, no spaces'), p: [P.cols],
      run: (t, p) => mapCells(t, p.cols, v => v.replace(/\s/g, '').toLowerCase()) },
    { id: 'pad', w: 'clean', e: '🧷', n: L('Compléter avec des zéros', 'إكمال بالأصفار', 'Pad with zeros'), d: L('7 → 007 : codes de même longueur', '7 ← 007: رموز بنفس الطول', '7 → 007: codes of the same length'), p: [P.cols, numP('len', 'length', 5)],
      run: (t, p) => mapCells(t, p.cols, v => (v.trim() === '' ? v : v.trim().padStart(Math.min(40, +p.len || 0), '0'))) },
    { id: 'excel_sci', w: 'clean', e: '🩹', n: L('Réparer les grands nombres abîmés', 'إصلاح الأرقام الكبيرة المشوهة', 'Fix numbers broken by Excel'), d: L('1,09E+17 → 109000000000000000 (les derniers chiffres perdus restent à vérifier)', '1,09E+17 ← رقم كامل (الأرقام الأخيرة الضائعة تحتاج إلى مراجعة)', '1.09E+17 → full number (lost last digits must be checked)'), p: [P.cols],
      run: (t, p) => mapCells(t, p.cols, v => { const m = v.replace(',', '.').match(/^\s*(\d+(?:\.\d+)?)e\+?(\d+)\s*$/i); if (!m) return v; const [a, b = ''] = m[1].split('.'); const e = +m[2]; return (a + b + '0'.repeat(Math.max(0, e - b.length))).slice(0, a.length + e); }) },

    /* ===== find (filter) ===== */
    { id: 'keep_if', w: 'find', e: '🔍', n: L('Garder les lignes où…', 'الاحتفاظ بالأسطر التي…', 'Keep rows where…'), d: L('Comme le filtre d’Excel', 'مثل التصفية في إكسل', 'Like Excel’s filter'), p: [{ k: 'c', t: 'cond' }],
      run: (t, p) => { const f = condFn(t, p.c || {}); return { cols: t.cols, rows: t.rows.filter(f) }; } },
    { id: 'drop_if', w: 'find', e: '🚫', n: L('Enlever les lignes où…', 'حذف الأسطر التي…', 'Remove rows where…'), d: L('Le contraire du filtre', 'عكس التصفية', 'The opposite of a filter'), p: [{ k: 'c', t: 'cond' }],
      run: (t, p) => { const f = condFn(t, p.c || {}); return { cols: t.cols, rows: t.rows.filter(r => !f(r)) }; } },
    { id: 'search', w: 'find', e: '🔎', n: L('Chercher partout', 'البحث في كل مكان', 'Search everywhere'), d: L('Garde les lignes qui contiennent ce mot, dans n’importe quelle colonne', 'يحتفظ بالأسطر التي تحتوي على هذه الكلمة في أي عمود', 'Keeps rows containing this word in any column'), p: [txt('q', 'word')],
      run: (t, p) => { const q = fold(p.q); if (!q) return t; return { cols: t.cols, rows: t.rows.filter(r => r.some(v => fold(v).includes(q))) }; } },
    { id: 'top', w: 'find', e: '🏆', n: L('Les N plus grands', 'أكبر N قيم', 'Top N'), d: L('Les 10 meilleurs montants, les plus âgés…', 'أعلى 10 مبالغ، الأكبر سنًا…', 'The 10 biggest amounts, the oldest…'), p: [P.col, numP('n', 'how_many', 10), sel('dir', 'which', ['desc', 'asc'])],
      run: (t, p) => { const i = ci(t, p.col), d = p.dir === 'asc' ? 1 : -1; let rs = t.rows.filter(r => S(r[i]).trim() !== ''); const nums = rs.filter(r => num(r[i]) != null || date(r[i])); if (nums.length >= rs.length / 2) rs = nums; return { cols: t.cols, rows: rs.sort((a, b) => d * cmp(a[i], b[i])).slice(0, Math.max(0, +p.n || 0)) }; } },
    { id: 'first_n', w: 'find', e: '✋', n: L('Garder les N premières lignes', 'الاحتفاظ بأول N أسطر', 'Keep the first N rows'), d: L('Pour un aperçu ou un échantillon', 'للمعاينة أو لأخذ عينة', 'For a preview or a sample'), p: [numP('n', 'how_many', 100), sel('from', 'from', ['start', 'end'])],
      run: (t, p) => ({ cols: t.cols, rows: p.from === 'end' ? t.rows.slice(-Math.max(0, +p.n || 0)) : t.rows.slice(0, Math.max(0, +p.n || 0)) }) },
    { id: 'sample', w: 'find', e: '🎲', n: L('Tirage au sort', 'سحب عشوائي', 'Random draw'), d: L('N lignes prises au hasard (contrôle, tirage)', 'N أسطر مختارة عشوائيًا', 'N rows picked at random'), p: [numP('n', 'how_many', 20)],
      run: (t, p) => { const r = t.rows.slice(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return { cols: t.cols, rows: r.slice(0, Math.max(0, +p.n || 0)) }; } },
    { id: 'dups_only', w: 'find', e: '🕵️', n: L('Montrer les doublons', 'إظهار المكررات', 'Show duplicates'), d: L('Seulement les lignes qui apparaissent plusieurs fois', 'فقط الأسطر التي تظهر أكثر من مرة', 'Only rows that appear more than once'), p: [{ ...P.colsOpt, l: 'same_in' }],
      run: (t, p) => { const idx = p.cols && p.cols.length ? cis(t, p.cols) : t.cols.map((c, i) => i); const n = new Map(); t.rows.forEach(r => { const k = keyOf(r, idx); n.set(k, (n.get(k) || 0) + 1); }); return { cols: t.cols, rows: t.rows.filter(r => n.get(keyOf(r, idx)) > 1).sort((a, b) => keyOf(a, idx) < keyOf(b, idx) ? -1 : 1) }; } },
    { id: 'distinct', w: 'find', e: '💎', n: L('Liste des valeurs différentes', 'قائمة القيم المختلفة', 'List of distinct values'), d: L('Chaque valeur une seule fois (communes, services…)', 'كل قيمة مرة واحدة (البلديات، المصالح…)', 'Each value once (towns, departments…)'), p: [P.cols],
      run: (t, p) => { const idx = cis(t, p.cols); const seen = new Map(); t.rows.forEach(r => { const k = keyOf(r, idx); if (!seen.has(k)) seen.set(k, idx.map(i => r[i])); }); return { cols: idx.map(i => t.cols[i]), rows: [...seen.values()].sort((a, b) => cmp(a[0], b[0])) }; } },
    { id: 'date_range', w: 'find', e: '🗓️', n: L('Entre deux dates', 'بين تاريخين', 'Between two dates'), d: L('Garde la période choisie', 'يحتفظ بالفترة المختارة', 'Keeps the chosen period'), p: [P.col, txt('from', 'date_from', ''), txt('to', 'date_to', '')],
      run: (t, p) => { const i = ci(t, p.col), a = date(p.from), b = date(p.to); return { cols: t.cols, rows: t.rows.filter(r => { const d = date(r[i]); if (!d) return false; const x = dnum(d); return (!a || x >= dnum(a)) && (!b || x <= dnum(b)); }) }; } },
    { id: 'bad_rows', w: 'find', e: '🚨', n: L('Trouver les cases à problème', 'إيجاد الخانات التي فيها مشكلة', 'Find problem cells'), d: L('Vides, dates impossibles, nombres mal écrits dans une colonne', 'فارغة، تواريخ مستحيلة، أرقام مكتوبة بشكل خاطئ', 'Empty, impossible dates, badly written numbers'), p: [P.col, sel('kind', 'expects', ['any', 'number', 'date', 'email', 'phone'])],
      run: (t, p) => { const i = ci(t, p.col); const bad = v => { const s = S(v).trim(); if (!s) return true; if (p.kind === 'number') return num(s) == null; if (p.kind === 'date') { const d = date(s); return !d || d[0] < 1900 || dnum(d) > dnum(today()) + 3650; } if (p.kind === 'email') return !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s); if (p.kind === 'phone') return S(s).replace(/\D/g, '').length < 9; return false; }; return { cols: t.cols, rows: t.rows.filter(r => bad(r[i])) }; } },

    /* ===== order ===== */
    { id: 'sort', w: 'order', e: '↕️', n: L('Trier', 'ترتيب', 'Sort'), d: L('De A à Z, du plus petit au plus grand, par date', 'من أ إلى ي، من الأصغر إلى الأكبر، حسب التاريخ', 'A to Z, smallest to largest, by date'), p: [P.col, sel('dir', 'order', ['asc', 'desc']), { k: 'col2', t: 'col', opt: 1, l: 'then_by' }, sel('dir2', 'order', ['asc', 'desc'])],
      run: (t, p) => { const i = ci(t, p.col), j = ci(t, p.col2, true), d = p.dir === 'desc' ? -1 : 1, d2 = p.dir2 === 'desc' ? -1 : 1; const c1 = (a, b, dir) => { const ea = S(a).trim() === '', eb = S(b).trim() === ''; return ea !== eb ? (ea ? 1 : -1) : dir * cmp(a, b); }; return { cols: t.cols, rows: t.rows.map((r, k) => [r, k]).sort((a, b) => c1(a[0][i], b[0][i], d) || (j >= 0 ? c1(a[0][j], b[0][j], d2) : 0) || a[1] - b[1]).map(x => x[0]) }; } },
    { id: 'reverse', w: 'order', e: '🔃', n: L('Inverser l’ordre', 'عكس الترتيب', 'Reverse order'), d: L('La dernière ligne devient la première', 'السطر الأخير يصبح الأول', 'The last row becomes the first'), p: [], run: t => ({ cols: t.cols, rows: t.rows.slice().reverse() }) },
    { id: 'shuffle', w: 'order', e: '🔀', n: L('Mélanger', 'خلط', 'Shuffle'), d: L('Ordre au hasard', 'ترتيب عشوائي', 'Random order'), p: [],
      run: t => { const r = t.rows.slice(); let seed = 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return { cols: t.cols, rows: r }; } },
    { id: 'number_rows', w: 'order', e: '#️⃣', n: L('Numéroter les lignes', 'ترقيم الأسطر', 'Number the rows'), d: L('Ajoute une colonne N° 1, 2, 3…', 'يضيف عمود رقم 1، 2، 3…', 'Adds a No. column 1, 2, 3…'), p: [P.name('N°'), numP('start', 'start_at', 1)],
      run: (t, p) => addCol(t, p.name || 'N°', (r, i) => i + (+p.start || 0), 0) },
    { id: 'rank', w: 'order', e: '🥇', n: L('Classement', 'الترتيب حسب القيمة', 'Rank'), d: L('1er, 2e, 3e… selon une colonne', 'الأول، الثاني… حسب عمود', '1st, 2nd, 3rd… by a column'), p: [P.col, sel('dir', 'which', ['desc', 'asc']), P.name('Rang')],
      run: (t, p) => { const i = ci(t, p.col), d = p.dir === 'asc' ? 1 : -1; const order = t.rows.map((r, k) => k).filter(k => S(t.rows[k][i]).trim() !== '').sort((a, b) => d * cmp(t.rows[a][i], t.rows[b][i])); const rk = {}; order.forEach((k, n) => { const prev = order[n - 1]; rk[k] = n && cmp(t.rows[prev][i], t.rows[k][i]) === 0 ? rk[prev] : n + 1; }); return addCol(t, p.name || 'Rang', (r, k) => rk[k] ?? ''); } },

    /* ===== columns ===== */
    { id: 'keep_cols', w: 'cols', e: '🎯', n: L('Garder certaines colonnes', 'الاحتفاظ ببعض الأعمدة', 'Keep some columns'), d: L('Et dans l’ordre choisi', 'وبالترتيب المختار', 'In the order you choose'), p: [P.cols],
      run: (t, p) => { const idx = cis(t, p.cols); return { cols: idx.map(i => t.cols[i]), rows: t.rows.map(r => idx.map(i => r[i])) }; } },
    { id: 'drop_cols', w: 'cols', e: '❌', n: L('Supprimer des colonnes', 'حذف أعمدة', 'Delete columns'), d: L('Les colonnes inutiles disparaissent', 'تختفي الأعمدة غير المفيدة', 'Useless columns go away'), p: [P.cols],
      run: (t, p) => { const drop = new Set(cis(t, p.cols)); return { cols: t.cols.filter((c, i) => !drop.has(i)), rows: t.rows.map(r => r.filter((v, i) => !drop.has(i))) }; } },
    { id: 'rename', w: 'cols', e: '🏷️', n: L('Renommer une colonne', 'إعادة تسمية عمود', 'Rename a column'), d: L('Change le titre', 'يغيّر العنوان', 'Changes the title'), p: [P.col, P.name('')],
      run: (t, p) => { const i = ci(t, p.col); if (!S(p.name).trim()) throw new StepError('need_value'); const c = t.cols.slice(); c[i] = uniq({ cols: t.cols.filter((x, k) => k !== i) }, p.name); return { cols: c, rows: t.rows }; } },
    { id: 'move', w: 'cols', e: '↔️', n: L('Déplacer une colonne', 'نقل عمود', 'Move a column'), d: L('Au début, à la fin ou avant une autre', 'إلى البداية أو النهاية أو قبل عمود آخر', 'To the start, the end or before another'), p: [P.col, sel('to', 'to', ['first', 'last', 'before']), { k: 'ref', t: 'col', opt: 1, l: 'before_col' }],
      run: (t, p) => { const i = ci(t, p.col); const order = t.cols.map((c, k) => k).filter(k => k !== i); let at = p.to === 'first' ? 0 : order.length; if (p.to === 'before') { const j = ci(t, p.ref, true); if (j >= 0) at = order.indexOf(j); } order.splice(at, 0, i); return { cols: order.map(k => t.cols[k]), rows: t.rows.map(r => order.map(k => r[k])) }; } },
    { id: 'split', w: 'cols', e: '🪓', n: L('Couper une colonne en deux', 'تقسيم عمود إلى اثنين', 'Split a column'), d: L('« Benali Karim » → Nom | Prénom', '«بن علي كريم» ← اللقب | الاسم', '“Smith John” → Last | First'), p: [P.col, sel('sep', 'separator', ['space', 'comma', 'dash', 'slash', 'semicolon', 'custom']), txt('custom', 'chars'), txt('names', 'new_names', ''), sel('keep', 'original', ['drop', 'keep'])],
      run: (t, p) => { const i = ci(t, p.col); const sep = { space: /\s+/, comma: ',', dash: '-', slash: '/', semicolon: ';' }[p.sep] || S(p.custom) || ' '; const parts = t.rows.map(r => S(r[i]).trim().split(sep).map(x => x.trim())); const n = Math.min(10, Math.max(2, ...parts.map(x => x.length))); const want = S(p.names).split(/[,;]/).map(x => x.trim()).filter(Boolean); const names = []; let tt = { cols: t.cols.slice() }; for (let k = 0; k < n; k++) { const nm = uniq(tt, want[k] || `${t.cols[i]} ${k + 1}`); names.push(nm); tt.cols.push(nm); } const rows = t.rows.map((r, ri) => { const pp = parts[ri]; const extra = pp.length > n ? [...pp.slice(0, n - 1), pp.slice(n - 1).join(' ')] : pp; const x = r.slice(); x.splice(i + 1, 0, ...names.map((_, k) => extra[k] ?? '')); return x; }); let out = { cols: [...t.cols.slice(0, i + 1), ...names, ...t.cols.slice(i + 1)], rows }; if (p.keep !== 'keep') out = { cols: out.cols.filter((c, k) => k !== i), rows: out.rows.map(r => r.filter((v, k) => k !== i)) }; return out; } },
    { id: 'join', w: 'cols', e: '🔗', n: L('Coller des colonnes ensemble', 'دمج أعمدة', 'Join columns'), d: L('Nom + Prénom → « Benali Karim »', 'اللقب + الاسم ← «بن علي كريم»', 'Last + First → “Smith John”'), p: [P.cols, txt('sep', 'separator_text', ' '), P.name('')],
      run: (t, p) => { const idx = cis(t, p.cols); return addCol(t, p.name || idx.map(i => t.cols[i]).join(' + '), r => idx.map(i => S(r[i]).trim()).filter(Boolean).join(S(p.sep))); } },
    { id: 'copy_col', w: 'cols', e: '📑', n: L('Dupliquer une colonne', 'نسخ عمود', 'Duplicate a column'), d: L('Une copie à côté, pour essayer sans risque', 'نسخة بجانبه للتجربة دون خطر', 'A copy beside it, to try things safely'), p: [P.col],
      run: (t, p) => { const i = ci(t, p.col); return addCol(t, t.cols[i] + ' (copie)', r => r[i], i + 1); } },
    { id: 'add_col', w: 'cols', e: '➕', n: L('Ajouter une colonne', 'إضافة عمود', 'Add a column'), d: L('Avec la même valeur partout (ou vide)', 'بنفس القيمة في كل الأسطر (أو فارغ)', 'With the same value everywhere (or empty)'), p: [P.name('Nouvelle colonne'), txt('value', 'value')],
      run: (t, p) => addCol(t, p.name || 'Nouvelle colonne', () => S(p.value)) },
    { id: 'extract', w: 'cols', e: '🔬', n: L('Extraire une partie du texte', 'استخراج جزء من النص', 'Extract part of the text'), d: L('Les premiers ou derniers caractères, ou ce qui est entre deux signes', 'الأحرف الأولى أو الأخيرة أو ما بين علامتين', 'First or last characters, or what is between two marks'), p: [P.col, sel('how', 'how', ['first', 'last', 'between', 'digits', 'word1', 'wordl']), numP('n', 'how_many', 3), txt('a', 'from_mark', '('), txt('b', 'to_mark', ')'), P.name('')],
      run: (t, p) => { const i = ci(t, p.col), n = Math.max(0, +p.n || 0); const f = v => { v = S(v); switch (p.how) { case 'last': return n ? v.slice(-n) : ''; case 'between': { const a = v.indexOf(S(p.a)); if (a < 0) return ''; const s = a + S(p.a).length; const b = S(p.b) ? v.indexOf(S(p.b), s) : -1; return v.slice(s, b < 0 ? undefined : b).trim(); } case 'digits': return (v.match(/\d+/g) || []).join(''); case 'word1': return v.trim().split(/\s+/)[0] || ''; case 'wordl': return v.trim().split(/\s+/).pop() || ''; default: return v.slice(0, n); } }; return addCol(t, p.name || `${t.cols[i]} (extrait)`, r => f(r[i]), i + 1); } },
    { id: 'header_row', w: 'cols', e: '🪜', n: L('Choisir la ligne des titres', 'اختيار سطر العناوين', 'Pick the header row'), d: L('Quand les titres ne sont pas sur la première ligne', 'عندما لا تكون العناوين في السطر الأول', 'When the titles are not on the first line'), p: [numP('n', 'row_number', 1)],
      run: (t, p) => { const n = Math.max(1, +p.n || 1); if (n === 1) return t; const all = [t.cols, ...t.rows]; const h = all[n - 1] || t.cols; const seen = {}; const cols = h.map((x, i) => { let s = S(x).trim() || `Colonne ${i + 1}`; seen[s] = (seen[s] || 0) + 1; return seen[s] > 1 ? `${s} (${seen[s]})` : s; }); return { cols, rows: all.slice(n) }; } },
    { id: 'transpose', w: 'cols', e: '🔄', n: L('Lignes ↔ colonnes', 'تبديل الأسطر والأعمدة', 'Rows ↔ columns'), d: L('Fait pivoter le tableau (petits tableaux)', 'يدير الجدول (للجداول الصغيرة)', 'Turns the table (small tables)'), p: [],
      run: t => { if (t.rows.length > 500) throw new StepError('too_big', 500); const all = [t.cols, ...t.rows]; const w = Math.max(...all.map(r => r.length)); const out = []; for (let c = 0; c < w; c++) out.push(all.map(r => S(r[c]))); const seen = {}; return { cols: out[0].map((x, i) => { let s = S(x).trim() || `Colonne ${i + 1}`; seen[s] = (seen[s] || 0) + 1; return seen[s] > 1 ? `${s} (${seen[s]})` : s; }), rows: out.slice(1) }; } },
    { id: 'unpivot', w: 'cols', e: '🧱', n: L('Colonnes en lignes', 'تحويل الأعمدة إلى أسطر', 'Columns into rows'), d: L('Janvier | Février | Mars → une ligne par mois', 'جانفي | فيفري | مارس ← سطر لكل شهر', 'Jan | Feb | Mar → one row per month'), p: [{ ...P.cols, l: 'cols_to_rows' }, txt('nk', 'name_key', 'Catégorie'), txt('nv', 'name_value', 'Valeur')],
      run: (t, p) => { const idx = new Set(cis(t, p.cols)); const keep = t.cols.map((c, i) => i).filter(i => !idx.has(i)); const rows = []; t.rows.forEach(r => idx.forEach(i => rows.push([...keep.map(k => r[k]), t.cols[i], r[i]]))); return { cols: [...keep.map(k => t.cols[k]), S(p.nk) || 'Catégorie', S(p.nv) || 'Valeur'], rows }; } },

    /* ===== calculate ===== */
    { id: 'formula', w: 'calc', e: '🧙', n: L('Formule magique', 'معادلة سحرية', 'Magic formula'), d: L('Écris ta propre formule : [Prix] * [Quantité], SI([Âge]>60;"oui";"non")…', 'اكتب معادلتك: [السعر] * [الكمية]، SI([العمر]>60;"نعم";"لا")…', 'Write your own: [Price] * [Qty], IF([Age]>60;"yes";"no")…'), p: [{ k: 'f', t: 'text', l: 'formula', d: '', big: 1 }, P.name('Résultat')],
      run: (t, p) => { if (!S(p.f).trim()) throw new StepError('need_value'); const f = compile(p.f, t); return addCol(t, p.name || 'Résultat', r => f(r)); } },
    { id: 'math', w: 'calc', e: '➗', n: L('Calcul entre colonnes', 'حساب بين الأعمدة', 'Calculate between columns'), d: L('Additionner, soustraire, multiplier, diviser', 'جمع، طرح، ضرب، قسمة', 'Add, subtract, multiply, divide'), p: [P.col, sel('op', 'operation', ['+', '-', '*', '/']), { k: 'col2', t: 'col', opt: 1, l: 'other_col' }, numP('n', 'or_number', ''), P.name('')],
      run: (t, p) => { const i = ci(t, p.col), j = ci(t, p.col2, true); const o = p.op || '+'; return addCol(t, p.name || `${t.cols[i]} ${o} ${j >= 0 ? t.cols[j] : p.n}`, r => { const a = num(r[i]); const b = j >= 0 ? num(r[j]) : num(p.n); if (a == null || b == null) return ''; return fmt(o === '+' ? a + b : o === '-' ? a - b : o === '*' ? a * b : b ? a / b : null); }); } },
    { id: 'sum_row', w: 'calc', e: '🧮', n: L('Total de plusieurs colonnes', 'مجموع عدة أعمدة', 'Total of several columns'), d: L('Somme, moyenne, plus grand ou plus petit sur chaque ligne', 'المجموع أو المتوسط أو الأكبر أو الأصغر لكل سطر', 'Sum, average, max or min on each row'), p: [P.cols, sel('fn', 'calc', ['sum', 'avg', 'max', 'min', 'count']), P.name('Total')],
      run: (t, p) => { const idx = cis(t, p.cols); return addCol(t, p.name || 'Total', r => { const v = idx.map(i => num(r[i])).filter(x => x != null); if (p.fn === 'count') return v.length; if (!v.length) return ''; return fmt(p.fn === 'avg' ? v.reduce((a, b) => a + b, 0) / v.length : p.fn === 'max' ? Math.max(...v) : p.fn === 'min' ? Math.min(...v) : v.reduce((a, b) => a + b, 0)); }); } },
    { id: 'percent', w: 'calc', e: '💯', n: L('Pourcentage', 'النسبة المئوية', 'Percentage'), d: L('Part de chaque ligne dans le total, ou une colonne sur une autre', 'حصة كل سطر من المجموع، أو عمود على آخر', 'Each row’s share of the total, or one column over another'), p: [P.col, { k: 'col2', t: 'col', opt: 1, l: 'of_col' }, numP('dec', 'decimals', 1), P.name('%')],
      run: (t, p) => { const i = ci(t, p.col), j = ci(t, p.col2, true); const tot = t.rows.reduce((s, r) => s + (num(r[i]) || 0), 0); const k = Math.pow(10, +p.dec || 0); return addCol(t, p.name || `% ${t.cols[i]}`, r => { const a = num(r[i]); const b = j >= 0 ? num(r[j]) : tot; return a == null || !b ? '' : Math.round(a / b * 100 * k) / k; }); } },
    { id: 'round', w: 'calc', e: '🎯', n: L('Arrondir', 'تقريب', 'Round'), d: L('À l’unité, à 2 décimales, à la centaine…', 'إلى الوحدة، إلى رقمين بعد الفاصلة، إلى المئة…', 'To units, 2 decimals, hundreds…'), p: [P.cols, numP('dec', 'decimals', 0), sel('mode', 'how', ['round', 'up', 'down'])],
      run: (t, p) => { const k = Math.pow(10, +p.dec || 0); const f = p.mode === 'up' ? Math.ceil : p.mode === 'down' ? Math.floor : Math.round; return mapCells(t, p.cols, v => { const n = num(v); return n == null ? v : fmt(f(n * k) / k); }); } },
    { id: 'running', w: 'calc', e: '📈', n: L('Cumul', 'المجموع التراكمي', 'Running total'), d: L('Additionne au fur et à mesure, ligne après ligne', 'يجمع تدريجيًا سطرًا بعد سطر', 'Adds up row after row'), p: [P.col, P.name('Cumul')],
      run: (t, p) => { const i = ci(t, p.col); let s = 0; return addCol(t, p.name || `Cumul ${t.cols[i]}`, r => { s += num(r[i]) || 0; return fmt(s); }); } },
    { id: 'if_col', w: 'calc', e: '🚦', n: L('Si… alors…', 'إذا… فإن…', 'If… then…'), d: L('Une colonne « oui / non » ou deux valeurs selon une condition', 'عمود «نعم / لا» أو قيمتان حسب شرط', 'A yes/no column, or two values by a condition'), p: [{ k: 'c', t: 'cond' }, txt('yes', 'then_value', 'OUI'), txt('no', 'else_value', 'NON'), P.name('Résultat')],
      run: (t, p) => { const f = condFn(t, p.c || {}); return addCol(t, p.name || 'Résultat', r => (f(r) ? S(p.yes) : S(p.no))); } },
    { id: 'buckets', w: 'calc', e: '🪜', n: L('Ranger par tranches', 'تصنيف حسب الفئات', 'Group into ranges'), d: L('Âges 0-17, 18-59, 60+ ; montants par paliers…', 'الأعمار 0-17، 18-59، 60+ ؛ المبالغ حسب الشرائح…', 'Ages 0-17, 18-59, 60+; amounts by bands…'), p: [P.col, txt('cuts', 'limits', '18, 60'), P.name('Tranche')],
      run: (t, p) => { const i = ci(t, p.col); const cuts = S(p.cuts).split(/[,;\s]+/).map(num).filter(x => x != null).sort((a, b) => a - b); if (!cuts.length) throw new StepError('need_value'); const lab = n => { let k = 0; while (k < cuts.length && n >= cuts[k]) k++; return k === 0 ? `< ${fmt(cuts[0])}` : k === cuts.length ? `${fmt(cuts[k - 1])}+` : `${fmt(cuts[k - 1])} – ${fmt(cuts[k] - (Number.isInteger(cuts[k]) && Number.isInteger(cuts[k - 1]) ? 1 : 0))}`; }; return addCol(t, p.name || `Tranche ${t.cols[i]}`, r => { const n = num(r[i]); return n == null ? '' : lab(n); }); } },
    { id: 'age', w: 'calc', e: '🎂', n: L('Calculer l’âge', 'حساب العمر', 'Calculate age'), d: L('À partir d’une date de naissance, aujourd’hui ou à une date', 'من تاريخ الميلاد، اليوم أو في تاريخ معيّن', 'From a birth date, today or at a date'), p: [P.col, txt('at', 'at_date', ''), P.name('Âge')],
      run: (t, p) => { const i = ci(t, p.col), ref = date(p.at); return addCol(t, p.name || 'Âge', r => age(date(r[i]), ref || undefined) ?? '', i + 1); } },
    { id: 'date_part', w: 'calc', e: '📆', n: L('Année, mois ou jour d’une date', 'السنة أو الشهر أو اليوم من تاريخ', 'Year, month or day of a date'), d: L('Pour regrouper par année ou par mois', 'للتجميع حسب السنة أو الشهر', 'To group by year or month'), p: [P.col, sel('part', 'which', ['year', 'month', 'ym', 'day', 'weekday', 'quarter']), P.name('')],
      run: (t, p) => { const i = ci(t, p.col); const WD = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']; const nm = { year: 'Année', month: 'Mois', ym: 'Année-mois', day: 'Jour', weekday: 'Jour de la semaine', quarter: 'Trimestre' }[p.part] || 'Année'; return addCol(t, p.name || `${nm} (${t.cols[i]})`, r => { const a = date(r[i]); if (!a) return ''; switch (p.part) { case 'month': return a[1]; case 'ym': return `${a[0]}-${p2(a[1])}`; case 'day': return a[2]; case 'weekday': return WD[new Date(Date.UTC(a[0], a[1] - 1, a[2])).getUTCDay()]; case 'quarter': return `${a[0]} T${Math.ceil(a[1] / 3)}`; default: return a[0]; } }, i + 1); } },
    { id: 'days_between', w: 'calc', e: '⏳', n: L('Jours entre deux dates', 'عدد الأيام بين تاريخين', 'Days between two dates'), d: L('Durée, retard, ancienneté (en jours, mois ou années)', 'المدة، التأخير، الأقدمية', 'Duration, delay, seniority'), p: [P.col, { k: 'col2', t: 'col', opt: 1, l: 'to_col_today' }, sel('unit', 'unit', ['days', 'months', 'years']), P.name('Durée')],
      run: (t, p) => { const i = ci(t, p.col), j = ci(t, p.col2, true); return addCol(t, p.name || 'Durée', r => { const a = date(r[i]), b = j >= 0 ? date(r[j]) : today(); if (!a || !b) return ''; if (p.unit === 'years') return age(a, b); if (p.unit === 'months') return (b[0] - a[0]) * 12 + b[1] - a[1] - (b[2] < a[2] ? 1 : 0); return dnum(b) - dnum(a); }); } },
    { id: 'add_days', w: 'calc', e: '⏩', n: L('Ajouter des jours à une date', 'إضافة أيام إلى تاريخ', 'Add days to a date'), d: L('Échéance = date + 30 jours…', 'تاريخ الاستحقاق = التاريخ + 30 يومًا…', 'Due date = date + 30 days…'), p: [P.col, numP('n', 'how_many', 30), sel('unit', 'unit', ['days', 'months', 'years']), P.name('')],
      run: (t, p) => { const i = ci(t, p.col), n = +p.n || 0; return addCol(t, p.name || `${t.cols[i]} + ${n}`, r => { const a = date(r[i]); if (!a) return ''; const d = new Date(Date.UTC(a[0] + (p.unit === 'years' ? n : 0), a[1] - 1 + (p.unit === 'months' ? n : 0), a[2] + (p.unit === 'days' || !p.unit ? n : 0))); return dfmt([d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]); }, i + 1); } },
    { id: 'length', w: 'calc', e: '📏', n: L('Compter les caractères', 'عدّ الأحرف', 'Count characters'), d: L('Utile pour vérifier les codes trop courts ou trop longs', 'مفيد للتحقق من الرموز القصيرة أو الطويلة جدًا', 'Handy to check codes that are too short or long'), p: [P.col, P.name('')],
      run: (t, p) => { const i = ci(t, p.col); return addCol(t, p.name || `Longueur ${t.cols[i]}`, r => S(r[i]).trim().length, i + 1); } },
    { id: 'count_in', w: 'calc', e: '🔢', n: L('Combien de fois la valeur revient', 'كم مرة تتكرر القيمة', 'How often the value appears'), d: L('À côté de chaque ligne : 1, 2, 3… fois dans le tableau', 'بجانب كل سطر: عدد مرات ظهور القيمة', 'Beside each row: how many times it appears'), p: [P.col, P.name('')],
      run: (t, p) => { const i = ci(t, p.col); const n = new Map(); t.rows.forEach(r => { const k = fold(r[i]); n.set(k, (n.get(k) || 0) + 1); }); return addCol(t, p.name || `Nombre de ${t.cols[i]}`, r => (fold(r[i]) ? n.get(fold(r[i])) : ''), i + 1); } },
    { id: 'group_calc', w: 'calc', e: '🧺', n: L('Total du groupe sur chaque ligne', 'مجموع المجموعة في كل سطر', 'Group total on each row'), d: L('Ex. total de la commune à côté de chaque personne', 'مثلاً مجموع البلدية بجانب كل شخص', 'E.g. the town total beside each person'), p: [{ ...P.col, l: 'group_by' }, { k: 'val', t: 'col', l: 'value_col' }, sel('fn', 'calc', ['sum', 'avg', 'count', 'max', 'min']), P.name('')],
      run: (t, p) => { const g = ci(t, p.col), v = ci(t, p.val); const acc = new Map(); t.rows.forEach(r => { const k = fold(r[g]); const a = acc.get(k) || { s: 0, n: 0, mx: -Infinity, mn: Infinity }; const x = num(r[v]); a.n++; if (x != null) { a.s += x; a.mx = Math.max(a.mx, x); a.mn = Math.min(a.mn, x); } acc.set(k, a); }); return addCol(t, p.name || `${{ sum: 'Total', avg: 'Moyenne', count: 'Nombre', max: 'Max', min: 'Min' }[p.fn || 'sum']} ${t.cols[v]} par ${t.cols[g]}`, r => { const a = acc.get(fold(r[g])); return p.fn === 'count' ? a.n : p.fn === 'avg' ? fmt(a.s / a.n) : p.fn === 'max' ? fmt(a.mx) : p.fn === 'min' ? fmt(a.mn) : fmt(a.s); }); } },
    { id: 'map_values', w: 'calc', e: '🗺️', n: L('Traduire des valeurs', 'ترجمة القيم', 'Translate values'), d: L('M → Homme, F → Femme ; 1 → Oui… (une règle par ligne)', 'M ← ذكر، F ← أنثى (قاعدة في كل سطر)', 'M → Male, F → Female (one rule per line)'), p: [P.col, { k: 'rules', t: 'text', l: 'rules', d: 'M = Homme\nF = Femme', big: 1 }, sel('other', 'others', ['keep', 'empty'])],
      run: (t, p) => { const i = ci(t, p.col); const m = new Map(); S(p.rules).split(/\n|;/).forEach(l => { const k = l.split(/=|→|->|:/); if (k.length >= 2) m.set(fold(k[0]), k.slice(1).join('=').trim()); }); return { cols: t.cols, rows: t.rows.map(r => { const x = r.slice(); const k = fold(x[i]); x[i] = m.has(k) ? m.get(k) : p.other === 'empty' ? '' : x[i]; return x; }) }; } },

    /* ===== combine (other files) ===== */
    { id: 'append', w: 'mix', e: '📚', n: L('Ajouter un autre fichier en dessous', 'إضافة ملف آخر في الأسفل', 'Stack another file below'), d: L('Les colonnes de même nom sont alignées', 'تُرتب الأعمدة ذات الاسم نفسه', 'Columns with the same name line up'), p: [{ k: 'file', t: 'file' }, sel('src', 'add_source', ['yes', 'no'])],
      run: (t, p, ctx) => { const o = ctx.file(p.file); const cols = t.cols.slice(); o.cols.forEach(c => { if (!cols.some(x => fold(x) === fold(c))) cols.push(c); }); const map = tt => cols.map(c => tt.cols.findIndex(x => fold(x) === fold(c))); const a = map(t), b = map(o); const src = p.src !== 'no'; const rows = [...t.rows.map(r => [...a.map(i => (i >= 0 ? r[i] : '')), ...(src ? [ctx.name || 'Fichier 1'] : [])]), ...o.rows.map(r => [...b.map(i => (i >= 0 ? r[i] : '')), ...(src ? [o.name || 'Fichier 2'] : [])])]; return { cols: src ? [...cols, uniq({ cols }, 'Source')] : cols, rows }; } },
    { id: 'lookup', w: 'mix', e: '🎣', n: L('Chercher des infos dans un autre fichier', 'جلب معلومات من ملف آخر', 'Look up from another file'), d: L('Comme RECHERCHEV : ramène des colonnes d’un autre fichier', 'مثل VLOOKUP: يجلب أعمدة من ملف آخر', 'Like VLOOKUP: brings columns from another file'), p: [{ k: 'file', t: 'file' }, { k: 'col', t: 'col', l: 'match_here' }, { k: 'other', t: 'ocol', l: 'match_there' }, { k: 'bring', t: 'ocols', l: 'bring' }],
      run: (t, p, ctx) => { const o = ctx.file(p.file); const i = ci(t, p.col), j = ci(o, p.other); const bring = (p.bring && p.bring.length ? p.bring.map(n => ci(o, n)) : o.cols.map((c, k) => k).filter(k => k !== j)); const m = new Map(); o.rows.forEach(r => { const k = fold(r[j]); if (k && !m.has(k)) m.set(k, r); }); let out = { cols: t.cols.slice(), rows: t.rows }; const names = bring.map(k => { const n = uniq(out, o.cols[k]); out.cols.push(n); return n; }); return { cols: out.cols, rows: t.rows.map(r => { const f = m.get(fold(r[i])); return [...r, ...bring.map(k => (f ? f[k] : ''))]; }), _names: names }; } },
    { id: 'in_other', w: 'mix', e: '🤝', n: L('Garder ceux qui sont aussi dans l’autre fichier', 'الاحتفاظ بمن يوجد أيضًا في الملف الآخر', 'Keep those also in the other file'), d: L('Les personnes ou codes présents dans les deux listes', 'الأشخاص أو الرموز الموجودة في القائمتين', 'People or codes present in both lists'), p: [{ k: 'file', t: 'file' }, { k: 'col', t: 'col', l: 'match_here' }, { k: 'other', t: 'ocol', l: 'match_there' }],
      run: (t, p, ctx) => { const o = ctx.file(p.file); const i = ci(t, p.col), j = ci(o, p.other); const s = new Set(o.rows.map(r => fold(r[j])).filter(Boolean)); return { cols: t.cols, rows: t.rows.filter(r => s.has(fold(r[i]))) }; } },
    { id: 'not_in_other', w: 'mix', e: '🙅', n: L('Garder ceux qui manquent dans l’autre fichier', 'الاحتفاظ بالغائبين عن الملف الآخر', 'Keep those missing from the other file'), d: L('Qui est dans ma liste mais pas dans l’autre ?', 'من يوجد في قائمتي وليس في الأخرى؟', 'Who is in my list but not in the other?'), p: [{ k: 'file', t: 'file' }, { k: 'col', t: 'col', l: 'match_here' }, { k: 'other', t: 'ocol', l: 'match_there' }],
      run: (t, p, ctx) => { const o = ctx.file(p.file); const i = ci(t, p.col), j = ci(o, p.other); const s = new Set(o.rows.map(r => fold(r[j])).filter(Boolean)); return { cols: t.cols, rows: t.rows.filter(r => !s.has(fold(r[i]))) }; } },
    { id: 'compare', w: 'mix', e: '⚖️', n: L('Comparer avec l’autre fichier', 'المقارنة مع الملف الآخر', 'Compare with the other file'), d: L('Ajoute une colonne : présent / absent / différent', 'يضيف عمودًا: موجود / غائب / مختلف', 'Adds a column: present / missing / different'), p: [{ k: 'file', t: 'file' }, { k: 'col', t: 'col', l: 'match_here' }, { k: 'other', t: 'ocol', l: 'match_there' }, { k: 'check', t: 'cols', opt: 1, l: 'also_check' }],
      run: (t, p, ctx) => { const o = ctx.file(p.file); const i = ci(t, p.col), j = ci(o, p.other); const chk = (p.check || []).map(n => [ci(t, n), ci(o, n, true)]).filter(x => x[1] >= 0); const m = new Map(); o.rows.forEach(r => { const k = fold(r[j]); if (k && !m.has(k)) m.set(k, r); }); return addCol(t, 'Comparaison', r => { const f = m.get(fold(r[i])); if (!f) return 'ABSENT'; const diff = chk.filter(([a, b]) => fold(r[a]) !== fold(f[b])).map(([a]) => t.cols[a]); return diff.length ? 'DIFFÉRENT : ' + diff.join(', ') : 'PRÉSENT'; }); } },

    /* ===== summarise ===== */
    { id: 'group', w: 'sum', e: '📊', n: L('Résumer par groupe', 'تلخيص حسب المجموعات', 'Summarise by group'), d: L('Comme un tableau croisé : nombre et totaux par commune, par service…', 'مثل الجدول المحوري: العدد والمجاميع حسب البلدية، المصلحة…', 'Like a pivot: counts and totals by town, department…'), p: [{ k: 'by', t: 'cols', l: 'group_by' }, { k: 'vals', t: 'cols', opt: 1, l: 'value_cols' }, sel('fn', 'calc', ['sum', 'avg', 'max', 'min']), sel('sort', 'order', ['count', 'name'])],
      run: (t, p) => { const g = cis(t, p.by); const v = (p.vals || []).map(n => ci(t, n)); const acc = new Map(); t.rows.forEach(r => { const k = keyOf(r, g); let a = acc.get(k); if (!a) acc.set(k, a = { label: g.map(i => S(r[i]).trim() || '(vide)'), n: 0, s: v.map(() => 0), c: v.map(() => 0), mx: v.map(() => -Infinity), mn: v.map(() => Infinity) }); a.n++; v.forEach((i, z) => { const x = num(r[i]); if (x != null) { a.s[z] += x; a.c[z]++; a.mx[z] = Math.max(a.mx[z], x); a.mn[z] = Math.min(a.mn[z], x); } }); }); let rows = [...acc.values()]; rows.sort(p.sort === 'name' ? (a, b) => cmp(a.label[0], b.label[0]) : (a, b) => b.n - a.n); const fnName = { sum: 'Total', avg: 'Moyenne', max: 'Max', min: 'Min' }[p.fn || 'sum']; return { cols: [...g.map(i => t.cols[i]), 'Nombre', ...v.map(i => `${fnName} ${t.cols[i]}`)], rows: rows.map(a => [...a.label, String(a.n), ...v.map((i, z) => (a.c[z] ? fmt(p.fn === 'avg' ? a.s[z] / a.c[z] : p.fn === 'max' ? a.mx[z] : p.fn === 'min' ? a.mn[z] : a.s[z]) : ''))]) }; } },
    { id: 'pivot', w: 'sum', e: '🧊', n: L('Tableau croisé', 'جدول محوري', 'Pivot table'), d: L('Lignes × colonnes : ex. communes × sexe', 'أسطر × أعمدة: مثلاً البلديات × الجنس', 'Rows × columns: e.g. towns × gender'), p: [{ k: 'rowc', t: 'col', l: 'rows_by' }, { k: 'colc', t: 'col', l: 'cols_by' }, { k: 'val', t: 'col', opt: 1, l: 'sum_of' }, sel('total', 'totals', ['yes', 'no'])],
      run: (t, p) => { const a = ci(t, p.rowc), b = ci(t, p.colc), v = ci(t, p.val, true); const colsV = []; const seen = new Map(); const grid = new Map(); t.rows.forEach(r => { const ka = S(r[a]).trim() || '(vide)', kb = S(r[b]).trim() || '(vide)'; if (!seen.has(fold(kb) || kb)) { seen.set(fold(kb) || kb, colsV.length); colsV.push(kb); } const ri = grid.get(fold(ka) || ka) || { label: ka, c: {} }; const ix = seen.get(fold(kb) || kb); ri.c[ix] = (ri.c[ix] || 0) + (v >= 0 ? (num(r[v]) || 0) : 1); grid.set(fold(ka) || ka, ri); }); if (colsV.length > 200) throw new StepError('too_big', 200); const order = colsV.map((c, i) => i).sort((x, y) => cmp(colsV[x], colsV[y])); const tot = p.total !== 'no'; const rows = [...grid.values()].sort((x, y) => cmp(x.label, y.label)).map(r => { const vals = order.map(i => r.c[i] || 0); return [r.label, ...vals.map(fmt), ...(tot ? [fmt(vals.reduce((s, x) => s + x, 0))] : [])]; }); if (tot) { const sums = order.map(i => [...grid.values()].reduce((s, r) => s + (r.c[i] || 0), 0)); rows.push(['TOTAL', ...sums.map(fmt), fmt(sums.reduce((s, x) => s + x, 0))]); } return { cols: [t.cols[a], ...order.map(i => colsV[i]), ...(tot ? ['Total'] : [])], rows }; } },
    { id: 'count_values', w: 'sum', e: '🍰', n: L('Compter chaque valeur', 'عدّ كل قيمة', 'Count each value'), d: L('Combien d’hommes, de femmes ; combien par commune… avec le %', 'كم ذكرًا وكم أنثى؛ كم في كل بلدية… مع النسبة', 'How many of each… with the %'), p: [P.col],
      run: (t, p) => { const i = ci(t, p.col); const m = new Map(); t.rows.forEach(r => { const v = S(r[i]).trim() || '(vide)'; const k = fold(v) || v; const a = m.get(k) || [v, 0]; a[1]++; m.set(k, a); }); const n = t.rows.length || 1; return { cols: [t.cols[i], 'Nombre', '%'], rows: [...m.values()].sort((a, b) => b[1] - a[1]).map(([v, c]) => [v, String(c), fmt(Math.round(c / n * 1000) / 10)]) }; } },
    { id: 'totals_row', w: 'sum', e: '🧾', n: L('Ligne de total en bas', 'سطر المجموع في الأسفل', 'Totals row at the bottom'), d: L('Additionne les colonnes de nombres', 'يجمع أعمدة الأرقام', 'Adds up the number columns'), p: [P.colsOpt, sel('fn', 'calc', ['sum', 'avg', 'count'])],
      run: (t, p) => { const idx = p.cols && p.cols.length ? cis(t, p.cols) : t.cols.map((c, i) => i).filter(i => t.rows.length && t.rows.filter(r => S(r[i]).trim()).every(r => num(r[i]) != null) && t.rows.some(r => S(r[i]).trim())); const row = t.cols.map(() => ''); row[0] = p.fn === 'avg' ? 'MOYENNE' : p.fn === 'count' ? 'NOMBRE' : 'TOTAL'; idx.forEach(i => { const v = t.rows.map(r => num(r[i])).filter(x => x != null); row[i] = p.fn === 'count' ? String(v.length) : fmt(p.fn === 'avg' ? v.reduce((a, b) => a + b, 0) / (v.length || 1) : v.reduce((a, b) => a + b, 0)); }); return { cols: t.cols, rows: [...t.rows, row] }; } },
    { id: 'profile', w: 'sum', e: '🩺', n: L('Bilan de santé du fichier', 'فحص شامل للملف', 'File health check'), d: L('Pour chaque colonne : remplie à combien %, valeurs différentes, min, max', 'لكل عمود: نسبة الامتلاء، القيم المختلفة، الأصغر، الأكبر', 'Per column: % filled, distinct values, min, max'), p: [],
      run: t => ({ cols: ['Colonne', 'Remplie %', 'Valeurs différentes', 'Type', 'Plus petit', 'Plus grand', 'Exemple'], rows: t.cols.map((c, i) => { const v = t.rows.map(r => S(r[i]).trim()).filter(Boolean); const nums = v.map(num).filter(x => x != null), ds = v.map(date).filter(Boolean); const type = v.length && nums.length / v.length > .9 ? 'Nombre' : v.length && ds.length / v.length > .9 ? 'Date' : 'Texte'; const srt = v.slice().sort(cmp); return [c, fmt(Math.round(v.length / (t.rows.length || 1) * 1000) / 10), String(new Set(v.map(fold)).size), type, srt[0] || '', srt[srt.length - 1] || '', v[0] || '']; }) }) },

    /* ===== output ===== */
    { id: 'split_sheets', w: 'out', e: '🗂️', n: L('Une feuille par valeur', 'ورقة لكل قيمة', 'One sheet per value'), d: L('Au moment d’enregistrer : une feuille Excel par commune, par service…', 'عند الحفظ: ورقة إكسل لكل بلدية، لكل مصلحة…', 'When saving: one Excel sheet per town, department…'), p: [P.col],
      run: (t, p) => { ci(t, p.col); return { ...t, splitBy: p.col }; } },
    { id: 'split_files', w: 'out', e: '📦', n: L('Un fichier par valeur', 'ملف لكل قيمة', 'One file per value'), d: L('Au moment d’enregistrer : un fichier séparé par commune, par service…', 'عند الحفظ: ملف منفصل لكل بلدية…', 'When saving: a separate file per value'), p: [P.col],
      run: (t, p) => { ci(t, p.col); return { ...t, splitBy: p.col, splitFiles: true }; } },
    { id: 'chunks', w: 'out', e: '🍫', n: L('Découper en paquets', 'تقسيم إلى أجزاء', 'Cut into chunks'), d: L('Paquets de N lignes (une feuille chacun)', 'أجزاء من N سطر (ورقة لكل جزء)', 'Chunks of N rows (one sheet each)'), p: [numP('n', 'how_many', 1000)],
      run: (t, p) => ({ ...t, chunk: Math.max(1, +p.n || 1000) }) },
  ];

  const WORLDS = [
    { id: 'clean', e: '🧹', c: '#1fa67a', n: L('Nettoyer', 'التنظيف', 'Clean') },
    { id: 'find', e: '🔍', c: '#2f7de1', n: L('Trouver', 'البحث', 'Find') },
    { id: 'order', e: '↕️', c: '#8b5cf6', n: L('Ranger', 'الترتيب', 'Order') },
    { id: 'cols', e: '🧱', c: '#e8890c', n: L('Colonnes', 'الأعمدة', 'Columns') },
    { id: 'calc', e: '🧮', c: '#e0457b', n: L('Calculer', 'الحساب', 'Calculate') },
    { id: 'mix', e: '🧩', c: '#0ea5b7', n: L('Combiner', 'الدمج', 'Combine') },
    { id: 'sum', e: '📊', c: '#c2410c', n: L('Résumer', 'التلخيص', 'Summarise') },
    { id: 'out', e: '🎁', c: '#64748b', n: L('Sortie', 'الإخراج', 'Output') },
  ];

  // option labels for "sel" parameters
  const OPT = {
    upper: L('MAJUSCULES', 'أحرف كبيرة', 'UPPER'), lower: L('minuscules', 'أحرف صغيرة', 'lower'), title: L('Première Lettre', 'الحرف الأول كبير', 'Title Case'),
    part: L('dans le texte', 'داخل النص', 'inside the text'), whole: L('case entière', 'الخانة كاملة', 'whole cell'),
    fr: L('31/12/2026', '31/12/2026', '31/12/2026'), iso: L('2026-12-31', '2026-12-31', '2026-12-31'), us: L('12/31/2026 (US)', '12/31/2026 (أمريكي)', '12/31/2026 (US)'),
    punct: L('ponctuation', 'علامات الترقيم', 'punctuation'), digits: L('chiffres', 'الأرقام', 'digits'), letters: L('lettres', 'الحروف', 'letters'), custom: L('mes caractères', 'رموز أختارها', 'my characters'),
    desc: L('du plus grand au plus petit', 'من الأكبر إلى الأصغر', 'largest first'), asc: L('du plus petit au plus grand', 'من الأصغر إلى الأكبر', 'smallest first'),
    start: L('du début', 'من البداية', 'from the start'), end: L('de la fin', 'من النهاية', 'from the end'),
    any: L('n’importe quoi (cases vides)', 'أي شيء (الخانات الفارغة)', 'anything (empty cells)'), number: L('un nombre', 'رقم', 'a number'), date: L('une date', 'تاريخ', 'a date'), email: L('un e-mail', 'بريد إلكتروني', 'an e-mail'), phone: L('un téléphone', 'هاتف', 'a phone'),
    first: L('au début', 'في البداية', 'first'), last: L('à la fin', 'في النهاية', 'last'), before: L('avant…', 'قبل…', 'before…'),
    space: L('espace', 'مسافة', 'space'), comma: L('virgule ,', 'فاصلة ,', 'comma ,'), dash: L('tiret -', 'شرطة -', 'dash -'), slash: L('barre /', 'خط مائل /', 'slash /'), semicolon: L('point-virgule ;', 'فاصلة منقوطة ;', 'semicolon ;'),
    drop: L('la retirer', 'حذفه', 'remove it'), keep: L('la garder', 'الاحتفاظ به', 'keep it'), empty: L('vider', 'إفراغ', 'empty'),
    between: L('entre deux signes', 'بين علامتين', 'between two marks'), word1: L('le premier mot', 'الكلمة الأولى', 'the first word'), wordl: L('le dernier mot', 'الكلمة الأخيرة', 'the last word'),
    '+': L('+ plus', '+ زائد', '+ plus'), '-': L('− moins', '− ناقص', '− minus'), '*': L('× fois', '× ضرب', '× times'), '/': L('÷ divisé par', '÷ قسمة', '÷ divided by'),
    sum: L('somme', 'المجموع', 'sum'), avg: L('moyenne', 'المتوسط', 'average'), max: L('plus grand', 'الأكبر', 'largest'), min: L('plus petit', 'الأصغر', 'smallest'), count: L('nombre', 'العدد', 'count'),
    round: L('au plus proche', 'إلى الأقرب', 'nearest'), up: L('vers le haut', 'إلى الأعلى', 'up'), down: L('vers le bas', 'إلى الأسفل', 'down'),
    year: L('année', 'السنة', 'year'), month: L('mois', 'الشهر', 'month'), ym: L('année-mois', 'السنة-الشهر', 'year-month'), day: L('jour', 'اليوم', 'day'), weekday: L('jour de la semaine', 'يوم الأسبوع', 'weekday'), quarter: L('trimestre', 'الفصل', 'quarter'),
    days: L('jours', 'أيام', 'days'), months: L('mois', 'أشهر', 'months'), years: L('années', 'سنوات', 'years'),
    yes: L('oui', 'نعم', 'yes'), no: L('non', 'لا', 'no'), name: L('par nom', 'حسب الاسم', 'by name'),
  };
  // condition operators
  const COND_L = {
    eq: L('est égal à', 'يساوي', 'equals'), ne: L('est différent de', 'لا يساوي', 'is not'), has: L('contient', 'يحتوي على', 'contains'), nhas: L('ne contient pas', 'لا يحتوي على', 'does not contain'),
    starts: L('commence par', 'يبدأ بـ', 'starts with'), ends: L('finit par', 'ينتهي بـ', 'ends with'), gt: L('plus grand que', 'أكبر من', 'greater than'), lt: L('plus petit que', 'أصغر من', 'less than'),
    ge: L('au moins', 'على الأقل', 'at least'), le: L('au plus', 'على الأكثر', 'at most'), between: L('entre', 'بين', 'between'), empty: L('est vide', 'فارغ', 'is empty'), filled: L('n’est pas vide', 'غير فارغ', 'is not empty'),
    inlist: L('fait partie de la liste', 'ضمن القائمة', 'is in the list'), dup: L('est en double', 'مكرر', 'is duplicated'), unique: L('n’apparaît qu’une fois', 'يظهر مرة واحدة', 'appears once'),
    isnum: L('est un nombre', 'رقم', 'is a number'), isdate: L('est une date', 'تاريخ', 'is a date'), agegt: L('âge plus de', 'العمر أكثر من', 'age over'), agelt: L('âge moins de', 'العمر أقل من', 'age under'),
    after: L('après le', 'بعد', 'after'), before: L('avant le', 'قبل', 'before'),
  };
  // parameter labels
  const PL = {
    col: L('Colonne', 'العمود', 'Column'), cols: L('Colonnes', 'الأعمدة', 'Columns'), newname: L('Nom de la nouvelle colonne', 'اسم العمود الجديد', 'New column name'), value: L('Valeur', 'القيمة', 'Value'),
    same_in: L('Identiques sur (vide = toute la ligne)', 'متطابقة في (فارغ = السطر كاملًا)', 'Identical in (empty = whole row)'), how: L('Comment', 'كيف', 'How'), find: L('Chercher', 'ابحث عن', 'Find'), by: L('Remplacer par', 'استبدل بـ', 'Replace with'),
    where: L('Où', 'أين', 'Where'), format: L('Format', 'الصيغة', 'Format'), what: L('Quoi', 'ماذا', 'What'), chars: L('Caractères', 'الرموز', 'Characters'), country_code: L('Indicatif du pays', 'رمز البلد', 'Country code'),
    length: L('Longueur', 'الطول', 'Length'), word: L('Mot', 'الكلمة', 'Word'), how_many: L('Combien', 'كم', 'How many'), which: L('Lesquels', 'أيّها', 'Which'), from: L('Depuis', 'من', 'From'),
    date_from: L('Du (jj/mm/aaaa)', 'من (يي/شش/سسسس)', 'From (dd/mm/yyyy)'), date_to: L('Au (jj/mm/aaaa)', 'إلى (يي/شش/سسسس)', 'To (dd/mm/yyyy)'), expects: L('Doit contenir', 'يجب أن يحتوي على', 'Should contain'),
    order: L('Ordre', 'الترتيب', 'Order'), then_by: L('Puis par (facultatif)', 'ثم حسب (اختياري)', 'Then by (optional)'), start_at: L('Commencer à', 'البدء من', 'Start at'),
    to: L('Vers', 'إلى', 'To'), before_col: L('Avant la colonne', 'قبل العمود', 'Before column'), separator: L('Séparateur', 'الفاصل', 'Separator'), new_names: L('Noms des nouvelles colonnes (séparés par des virgules)', 'أسماء الأعمدة الجديدة (مفصولة بفواصل)', 'New column names (comma separated)'),
    original: L('Colonne d’origine', 'العمود الأصلي', 'Original column'), separator_text: L('Entre les deux', 'بينهما', 'In between'), from_mark: L('Après', 'بعد', 'After'), to_mark: L('Avant', 'قبل', 'Before'),
    row_number: L('Numéro de la ligne des titres', 'رقم سطر العناوين', 'Header row number'), cols_to_rows: L('Colonnes à mettre en lignes', 'الأعمدة المراد تحويلها إلى أسطر', 'Columns to turn into rows'),
    name_key: L('Nom de la colonne des titres', 'اسم عمود العناوين', 'Name for the titles column'), name_value: L('Nom de la colonne des valeurs', 'اسم عمود القيم', 'Name for the values column'),
    formula: L('Formule', 'المعادلة', 'Formula'), operation: L('Opération', 'العملية', 'Operation'), other_col: L('Avec la colonne', 'مع العمود', 'With column'), or_number: L('…ou avec le nombre', '…أو مع الرقم', '…or with the number'),
    calc: L('Calcul', 'الحساب', 'Calculation'), of_col: L('Sur la colonne (vide = sur le total)', 'على العمود (فارغ = على المجموع)', 'Over column (empty = over the total)'), decimals: L('Décimales', 'الأرقام بعد الفاصلة', 'Decimals'),
    then_value: L('Alors écrire', 'إذن اكتب', 'Then write'), else_value: L('Sinon écrire', 'وإلا اكتب', 'Otherwise write'), limits: L('Limites (séparées par des virgules)', 'الحدود (مفصولة بفواصل)', 'Limits (comma separated)'),
    at_date: L('À la date (vide = aujourd’hui)', 'في تاريخ (فارغ = اليوم)', 'At date (empty = today)'), to_col_today: L('Jusqu’à la colonne (vide = aujourd’hui)', 'إلى العمود (فارغ = اليوم)', 'Until column (empty = today)'), unit: L('Unité', 'الوحدة', 'Unit'),
    group_by: L('Regrouper par', 'التجميع حسب', 'Group by'), value_col: L('Colonne de nombres', 'عمود الأرقام', 'Number column'), value_cols: L('Colonnes de nombres (facultatif)', 'أعمدة الأرقام (اختياري)', 'Number columns (optional)'),
    rules: L('Règles (ancienne = nouvelle)', 'القواعد (القديمة = الجديدة)', 'Rules (old = new)'), others: L('Les autres valeurs', 'القيم الأخرى', 'Other values'),
    file: L('Autre fichier', 'الملف الآخر', 'Other file'), add_source: L('Colonne « Source »', 'عمود «المصدر»', '“Source” column'), match_here: L('Colonne commune, ici', 'العمود المشترك هنا', 'Common column, here'), match_there: L('Colonne commune, dans l’autre fichier', 'العمود المشترك في الملف الآخر', 'Common column, in the other file'),
    bring: L('Colonnes à ramener (vide = toutes)', 'الأعمدة المراد جلبها (فارغ = الكل)', 'Columns to bring (empty = all)'), also_check: L('Vérifier aussi (facultatif)', 'تحقق أيضًا (اختياري)', 'Also check (optional)'),
    rows_by: L('En lignes', 'في الأسطر', 'In rows'), cols_by: L('En colonnes', 'في الأعمدة', 'In columns'), sum_of: L('Additionner (vide = compter)', 'جمع (فارغ = العدّ)', 'Add up (empty = count)'), totals: L('Totaux', 'المجاميع', 'Totals'),
    cond_col: L('Si la colonne', 'إذا كان العمود', 'If column'), cond_op: L('…', '…', '…'), value2: L('et', 'و', 'and'),
  };
  // error messages
  const ERR = {
    need_col: L('Choisis une colonne', 'اختر عمودًا', 'Pick a column'), missing_col: L('Colonne introuvable : {x}', 'العمود غير موجود: {x}', 'Column not found: {x}'),
    need_value: L('Écris une valeur', 'اكتب قيمة', 'Type a value'), formula: L('La formule n’est pas comprise', 'المعادلة غير مفهومة', 'The formula is not understood'), formula_fn: L('Fonction inconnue : {x}', 'دالة غير معروفة: {x}', 'Unknown function: {x}'),
    too_big: L('Trop grand pour cette carte (max {x})', 'كبير جدًا لهذه البطاقة (الحد {x})', 'Too big for this card (max {x})'), need_file: L('Choisis l’autre fichier', 'اختر الملف الآخر', 'Pick the other file'), file_loading: L('Chargement de l’autre fichier…', 'جارٍ تحميل الملف الآخر…', 'Loading the other file…'),
    custom_loop: L('Une carte ne peut pas se contenir elle-même', 'لا يمكن لبطاقة أن تحتوي نفسها', 'A card cannot contain itself'),
  };

  const byId = Object.fromEntries(CARDS.map(c => [c.id, c]));
  // Run steps one after another. Custom cards (saved combos) are { id: 'custom', steps: [...] } expanded on the fly.
  function run(table, steps, ctx, depth) {
    ctx = ctx || {}; depth = depth || 0;
    let t = { cols: table.cols.slice(), rows: table.rows }; const log = [];
    for (const s of steps || []) {
      if (!s || s.off) { log.push({ off: 1 }); continue; }
      const before = { rows: t.rows.length, cols: t.cols.length };
      try {
        if (s.id === 'custom') {
          if (depth > 4) throw new StepError('custom_loop');
          const r = run(t, s.steps || [], ctx, depth + 1); const bad = r.log.find(x => x.error); if (bad) throw Object.assign(new StepError(bad.error, bad.arg));
          t = r.table;
        } else {
          const c = byId[s.id]; if (!c) throw new StepError('unknown');
          if (c.p.some(p => p.t === 'file') && !(s.p || {}).file) throw new StepError('need_file');
          const p = Object.assign({}, ...c.p.map(x => ({ [x.k]: x.d })), s.p || {});
          const out = c.run(t, p, ctx);
          t = { cols: out.cols, rows: out.rows, splitBy: out.splitBy ?? t.splitBy, splitFiles: out.splitFiles ?? t.splitFiles, chunk: out.chunk ?? t.chunk };
        }
        log.push({ rows: t.rows.length, cols: t.cols.length, dRows: t.rows.length - before.rows, dCols: t.cols.length - before.cols });
      } catch (e) { log.push({ error: e.code || 'error', arg: e.arg, msg: e.code ? '' : String(e.message || e) }); }
    }
    return { table: t, log };
  }
  // Split a finished table into output sheets / files
  function outputs(t, baseName) {
    const head = t.cols;
    if (t.splitBy) {
      const i = ci(t, t.splitBy, true); const m = new Map();
      if (i >= 0) t.rows.forEach(r => { const v = S(r[i]).trim() || '(vide)'; const k = fold(v) || v; if (!m.has(k)) m.set(k, [v, []]); m.get(k)[1].push(r); });
      const groups = [...m.values()].sort((a, b) => cmp(a[0], b[0]));
      if (t.splitFiles) return groups.map(([v, rs]) => ({ name: `${baseName} - ${v}`, sheets: [{ name: v, aoa: [head, ...rs] }] }));
      return [{ name: baseName, sheets: groups.map(([v, rs]) => ({ name: v, aoa: [head, ...rs] })) }];
    }
    if (t.chunk) { const sh = []; for (let k = 0; k < t.rows.length; k += t.chunk) sh.push({ name: `${k + 1}-${Math.min(k + t.chunk, t.rows.length)}`, aoa: [head, ...t.rows.slice(k, k + t.chunk)] }); return [{ name: baseName, sheets: sh.length ? sh : [{ name: 'Feuille1', aoa: [head] }] }]; }
    return [{ name: baseName, sheets: [{ name: 'Feuille1', aoa: [head, ...t.rows] }] }];
  }

  // "Missions": problems spotted in a sample, each solved by a card with ready settings
  function missions(t) {
    const out = []; const n = t.rows.length; if (!n) return out;
    const sp = t.cols.filter((c, i) => t.rows.some(r => /^\s|\s$|\s{2}/.test(S(r[i])))); if (sp.length) out.push({ k: 'spaces', n: sp.length, step: { id: 'trim', p: { cols: [] } } });
    const er = t.rows.filter(r => r.every(v => S(v).trim() === '')).length; if (er) out.push({ k: 'empty_rows', n: er, step: { id: 'empty_rows', p: {} } });
    const ec = t.cols.filter((c, i) => t.rows.every(r => S(r[i]).trim() === '')).length; if (ec) out.push({ k: 'empty_cols', n: ec, step: { id: 'empty_cols', p: {} } });
    const seen = new Set(); let dup = 0; t.rows.forEach(r => { const k = r.map(fold).join('\u0001'); if (k.replace(/\u0001/g, '')) { if (seen.has(k)) dup++; seen.add(k); } }); if (dup) out.push({ k: 'dups', n: dup, step: { id: 'dedupe', p: { cols: [] } } });
    t.cols.forEach((c, i) => {
      const v = t.rows.map(r => S(r[i]).trim()).filter(Boolean); if (v.length < 3) return;
      const sci = v.filter(x => /^\d+([.,]\d+)?e\+\d+$/i.test(x)).length; if (sci) out.push({ k: 'sci', n: sci, col: c, step: { id: 'excel_sci', p: { cols: [c] } } });
      const ds = v.filter(x => date(x)); if (ds.length / v.length > .8) { const kinds = new Set(ds.map(x => /^\d{4}/.test(x) ? 'iso' : /^\d{1,2}[\/.\-]/.test(x) ? (x.includes('/') ? 'slash' : 'other') : 'serial')); if (kinds.size > 1) out.push({ k: 'dates', n: ds.length, col: c, step: { id: 'fix_dates', p: { cols: [c], format: 'fr' } } }); }
      const nums = v.filter(x => num(x) != null); const txtnum = nums.filter(x => /[\s ]|,\d|DA$/i.test(x)); if (nums.length / v.length > .8 && txtnum.length) out.push({ k: 'numbers', n: txtnum.length, col: c, step: { id: 'fix_numbers', p: { cols: [c] } } });
      if (nums.length / v.length < .5 && ds.length / v.length < .5) { const m = new Map(); v.forEach(x => { const f = fold(x); if (!m.has(f)) m.set(f, new Set()); m.get(f).add(x); }); const mixed = [...m.values()].filter(s => s.size > 1).length; if (mixed && m.size < v.length * .6) out.push({ k: 'case', n: mixed, col: c, step: { id: 'case', p: { cols: [c], mode: 'upper' } } }); }
    });
    return out.slice(0, 6);
  }
  const MISSION_L = {
    spaces: L('Des espaces en trop se cachent dans {n} colonne(s)', 'مسافات زائدة مختبئة في {n} عمود', 'Extra spaces are hiding in {n} column(s)'),
    empty_rows: L('{n} ligne(s) complètement vide(s)', '{n} سطر فارغ تمامًا', '{n} completely empty row(s)'), empty_cols: L('{n} colonne(s) vide(s)', '{n} عمود فارغ', '{n} empty column(s)'),
    dups: L('{n} ligne(s) en double', '{n} سطر مكرر', '{n} duplicate row(s)'), sci: L('{n} nombre(s) abîmé(s) par Excel dans « {col} »', '{n} رقم شوّهه إكسل في «{col}»', '{n} number(s) broken by Excel in “{col}”'),
    dates: L('Dates écrites de plusieurs façons dans « {col} »', 'تواريخ مكتوبة بعدة طرق في «{col}»', 'Dates written several ways in “{col}”'), numbers: L('{n} nombre(s) écrits comme du texte dans « {col} »', '{n} رقم مكتوب كنص في «{col}»', '{n} number(s) written as text in “{col}”'),
    case: L('La même valeur écrite de plusieurs façons dans « {col} » ({n})', 'نفس القيمة مكتوبة بعدة طرق في «{col}» ({n})', 'Same value written several ways in “{col}” ({n})'),
  };

  const API = { CARDS, WORLDS, OPT, COND_L, CONDS, NOVAL, PL, ERR, MISSION_L, byId, run, outputs, missions, compile, num, date, fold, StepError };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.OPS = API;
})(typeof self !== 'undefined' ? self : this);
