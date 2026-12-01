/* Combo 1.1 — croiser plusieurs fichiers (moteur partagé navigateur + serveur).
 * Un « plan » : des fichiers (nœuds), un fichier de départ ⭐, et des liens entre deux colonnes.
 * On part des lignes du fichier ⭐ et on suit les liens, de proche en proche :
 *   both    → garder ceux qui sont aussi dans l'autre fichier (et ajouter ses colonnes)
 *   all     → garder tout le monde, ajouter les infos de l'autre fichier quand elles existent
 *   missing → garder ceux qui manquent dans l'autre fichier
 *   flag    → garder tout le monde, ajouter une colonne OUI / NON « présent dans… »
 * Jeu de données : { cols: [{ c, name, type }], rows: [[...]], name }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cards.js'));
  else root.SahlFlow = factory(root.SahlCards);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const S = v => (v == null ? '' : String(v));
  const fold = v => S(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const MODES = ['both', 'all', 'missing', 'flag'];

  // matching counts between two files on one column each (or several: ca / cb may be arrays → composite key)
  function counts(a, ca, b, cb) {
    const A1 = [].concat(ca), B1 = [].concat(cb);
    const ia = A1.map(x => a.cols.findIndex(c => c.c === x)), ib = B1.map(x => b.cols.findIndex(c => c.c === x));
    if (!ia.length || ia.length !== ib.length || ia.some(i => i < 0) || ib.some(i => i < 0)) return null;
    const kb = new Set(b.rows.map(r => keyOf(r, ib)).filter(k => k != null)), ka = new Set();
    let both = 0, onlyA = 0;
    for (const r of a.rows) { const k = keyOf(r, ia); if (k != null) ka.add(k); if (k != null && kb.has(k)) both++; else onlyA++; }
    let onlyB = 0; for (const r of b.rows) { const k = keyOf(r, ib); if (k == null || !ka.has(k)) onlyB++; }
    return { both, onlyA, onlyB };
  }
  // a composite key; an empty part never matches (like Null in Access)
  function keyOf(row, ix) {
    if (!row) return null;
    let s = '';
    for (const i of ix) { const v = fold(row[i]); if (!v) return null; s += v + '\u0001'; }
    return s;
  }

  // the column pair that shares the most values, preferring unique values (codes, e-mails) over repeated names
  function guess(a, b) {
    let best = null;
    const prof = (ds, j, n) => { const v = ds.rows.slice(0, n).map(r => fold(r[j])).filter(Boolean); return { v, set: new Set(v) }; };
    const pb = b.cols.map((c, j) => prof(b, j, 5000));
    a.cols.forEach((ca, i) => {
      const pa = prof(a, i, 2000); if (pa.v.length < 2) return;
      const ua = pa.set.size / pa.v.length;
      b.cols.forEach((cb, j) => {
        const q = pb[j]; if (q.v.length < 2) return;
        let hit = 0; for (const v of pa.v) if (q.set.has(v)) hit++;
        const ratio = hit / pa.v.length; if (ratio < 0.1) return;
        const sc = ratio * ua * (q.set.size / q.v.length) + (fold(ca.name) === fold(cb.name) ? 0.02 : 0);
        if (!best || sc > best.sc) best = { sc, a: ca.c, b: cb.c };
      });
    });
    return best;
  }

  /**
   * plan = { main: nodeId, links: [{ id, a: nodeId, ca: col, b: nodeId, cb: col, mode }] }
   * data = { nodeId: dataset }
   * → { ds, steps: [{ link, from, to, before, after, skipped? }] }
   */
  function run(data, plan) {
    const main = data[plan.main];
    if (!main) throw new Error('no_main');
    const out = { cols: main.cols.map(c => ({ c: 'c' + 0, name: c.name, type: c.type, src: plan.main })), rows: main.rows.map(r => r.slice()), name: main.name };
    out.cols.forEach((c, i) => { c.c = 'c' + i; });
    // where each node's columns now live in the result: map[node][col] = index in out
    const map = { [plan.main]: Object.fromEntries(main.cols.map((c, i) => [c.c, i])) };
    const used = new Set(out.cols.map(c => c.name.toLowerCase()));
    const uname = (n, from) => { let x = n, k = 2; if (used.has(x.toLowerCase())) x = `${n} (${from})`; while (used.has(x.toLowerCase())) x = `${n} (${from} ${k++})`; used.add(x.toLowerCase()); return x; };
    const addCol = (name, type, src) => { out.cols.push({ c: 'c' + out.cols.length, name, type: type || 'text', src }); for (const r of out.rows) r.push(''); return out.cols.length - 1; };
    const steps = [], done = new Set();
    let progress = true;
    while (progress) {
      progress = false;
      for (const L of plan.links || []) {
        if (done.has(L.id)) continue;
        let from, to, cFrom, cTo;
        if (map[L.a] && !map[L.b]) { from = L.a; to = L.b; cFrom = L.ca; cTo = L.cb; }
        else if (map[L.b] && !map[L.a]) { from = L.b; to = L.a; cFrom = L.cb; cTo = L.ca; }
        else continue;
        done.add(L.id); progress = true;
        const other = data[to], iFrom = map[from][cFrom], iTo = other ? other.cols.findIndex(c => c.c === cTo) : -1;
        const before = out.rows.length;
        if (!other || iFrom == null || iTo < 0) { steps.push({ link: L.id, from, to, before, after: before, skipped: true }); map[to] = {}; continue; }
        const idx = new Map(); for (const r of other.rows) { const k = fold(r[iTo]); if (k && !idx.has(k)) idx.set(k, r); }
        const mode = MODES.includes(L.mode) ? L.mode : 'both';
        if (mode === 'missing') {
          out.rows = out.rows.filter(r => { const k = fold(r[iFrom]); return !k || !idx.has(k); });
          map[to] = {}; // its columns are not brought in
        } else if (mode === 'flag') {
          const t = addCol(uname('Dans ' + (other.name || to), other.name || to), 'text', to);
          for (const r of out.rows) r[t] = idx.has(fold(r[iFrom])) ? 'OUI' : 'NON';
          map[to] = {};
        } else {
          if (mode === 'both') out.rows = out.rows.filter(r => idx.has(fold(r[iFrom])));
          const m = {}; const short = (other.name || to).replace(/\.[^.]+$/, '');
          other.cols.forEach((c, j) => { if (j === iTo) { m[c.c] = iFrom; return; } m[c.c] = addCol(uname(c.name, short), c.type, to); });
          for (const r of out.rows) { const hit = idx.get(fold(r[iFrom])); if (!hit) continue; other.cols.forEach((c, j) => { if (j !== iTo) r[m[c.c]] = hit[j] == null ? '' : hit[j]; }); }
          map[to] = m;
        }
        steps.push({ link: L.id, from, to, mode, before, after: out.rows.length });
      }
    }
    for (const L of plan.links || []) if (!done.has(L.id)) steps.push({ link: L.id, unreached: true });
    return { ds: out, steps };
  }

  /* ====================================================================
   * Requêtes « comme Access » : jointures, grille de champs (afficher, tri,
   * critères, opération, renommer), totaux, analyse croisée, doublons, union.
   *
   * plan = {
   *   type: 'select' | 'totals' | 'crosstab' | 'dups' | 'union',
   *   main, nodes: [nodeId…] (union : l'ordre d'empilement),
   *   links: [{ id, a, b, keys: [{ ca, cb }], join }]   (ou l'ancien { ca, cb, mode })
   *     join : inner | left (tout a) | right (tout b) | full | anti (a sans b) | antiB (b sans a) | flag
   *   fields: [{ src, col } | { expr } | { flag: linkId },
   *            + show, sort: 'asc'|'desc', crit, or, agg, alias, xt: 'row'|'col'|'val', key]
   *   distinct, top: { n, pct }, unionAll, unionSource
   * }
   * → { ds, steps, info }
   * ==================================================================== */
  const JOINS = ['inner', 'left', 'right', 'full', 'anti', 'antiB', 'flag'];
  const AGGS = ['group', 'sum', 'avg', 'min', 'max', 'count', 'first', 'last', 'where'];
  const TYPES = ['select', 'totals', 'crosstab', 'dups', 'union'];
  const LEGACY = { both: 'inner', all: 'left', missing: 'anti', flag: 'flag' };
  const joinOf = L => (JOINS.includes(L.join) ? L.join : LEGACY[L.mode] || 'inner');
  const keysOf = L => (Array.isArray(L.keys) && L.keys.length ? L.keys.filter(k => k && k.ca && k.cb) : (L.ca && L.cb ? [{ ca: L.ca, cb: L.cb }] : []));
  const SWAP = { left: 'right', right: 'left', anti: 'antiB', antiB: 'anti' };
  const toNum = C ? C.toNum : (v => { const n = Number(S(v).replace(',', '.')); return S(v).trim() && Number.isFinite(n) ? n : NaN; });
  const lite = v => S(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const isEmpty = v => v == null || S(v).trim() === '';
  const coll = (typeof Intl !== 'undefined' && Intl.Collator) ? new Intl.Collator('fr', { numeric: true, sensitivity: 'base' }) : null;
  const tcmp = (a, b) => (coll ? coll.compare(S(a), S(b)) : (lite(a) < lite(b) ? -1 : lite(a) > lite(b) ? 1 : 0));
  const DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})|^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/;
  function dateOf(v) {
    if (v instanceof Date) return isNaN(v) ? null : v.getTime();
    if (typeof v === 'number') return v > 20000 && v < 60000 ? Date.UTC(1899, 11, 30) + Math.round(v) * 864e5 : null;
    const t = S(v).trim(); const m = t.match(DATE_RE); if (!m) return null;
    if (m[1]) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
    let y = +m[6]; if (y < 100) y += y > 40 ? 1900 : 2000;
    return Date.UTC(y, +m[5] - 1, +m[4]);
  }
  // compare two cell values the way a person expects: numbers as numbers, dates as dates, text without accents/case
  function cmpVal(a, b) {
    const ea = isEmpty(a), eb = isEmpty(b);
    if (ea || eb) return ea && eb ? 0 : ea ? -1 : 1;
    const na = typeof a === 'number' ? a : toNum(a), nb = typeof b === 'number' ? b : toNum(b);
    const da = dateOf(a), db = dateOf(b);
    const sa = typeof a === 'string' && DATE_RE.test(a.trim()), sb = typeof b === 'string' && DATE_RE.test(b.trim());
    if ((sa || sb) && da != null && db != null) return da < db ? -1 : da > db ? 1 : 0;
    if (Number.isFinite(na) && Number.isFinite(nb)) return na < nb ? -1 : na > nb ? 1 : 0;
    return tcmp(lite(a), lite(b));
  }
  const eqVal = (a, b) => (isEmpty(a) || isEmpty(b) ? isEmpty(a) && isEmpty(b) : cmpVal(a, b) === 0);

  /* ---------------------------------------------------------- critères
   * Écrits comme dans Access (français ou anglais) :
   *   Alger   ="Alger"   >5000   <=31/12/2020   <>suspendu
   *   Entre 10 Et 20 · Comme "Ben*" · *ali* · Dans (Alger;Oran) · Est Null · Est Pas Null
   *   Pas Alger · >Date()-30 · >5 Et <10 · Alger Ou Oran
   */
  function splitTop(s, word) {
    const out = []; let depth = 0, q = '', last = 0;
    const re = new RegExp('^\\s+(' + word + ')\\s+', 'i');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === q) q = ''; continue; }
      if (ch === '"' || ch === "'") { q = ch; continue; }
      if (ch === '(') depth++; else if (ch === ')') depth--;
      else if (depth === 0 && /\s/.test(ch)) { const m = s.slice(i).match(re); if (m) { out.push(s.slice(last, i)); i += m[0].length - 1; last = i + 1; } }
    }
    out.push(s.slice(last));
    return out.map(x => x.trim()).filter(Boolean);
  }
  const pad2 = n => String(n).padStart(2, '0');
  function lit(x) {
    let v = S(x).trim();
    const fm = v.match(/^(date|aujourdhui|aujourd'hui|maintenant|now|today)\(\)\s*(?:([+-])\s*(\d+))?$/i);
    if (fm) { const d = new Date(); const t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) + (fm[2] ? (fm[2] === '-' ? -1 : 1) * Number(fm[3]) * 864e5 : 0); const e = new Date(t); return { v: `${e.getUTCFullYear()}-${pad2(e.getUTCMonth() + 1)}-${pad2(e.getUTCDate())}`, date: true }; }
    if (/^".*"$|^'.*'$/.test(v) && v.length >= 2) return { v: v.slice(1, -1), quoted: true };
    if (/^#.*#$/.test(v) && v.length >= 2) return { v: v.slice(1, -1), date: true };
    return { v };
  }
  function term(p) {
    let m;
    if ((m = p.match(/^(?:est|is)\s+(pas\s+|not\s+)?null$/i))) return m[1] ? { op: 'not', x: { op: 'null' } } : { op: 'null' };
    if (/^(null|vide)$/i.test(p)) return { op: 'null' };
    if ((m = p.match(/^(?:pas|not)\s+(.+)$/i))) return { op: 'not', x: term(m[1].trim()) };
    if ((m = p.match(/^(?:entre|between)\s+(.+?)\s+(?:et|and)\s+(.+)$/i))) return { op: 'between', a: lit(m[1]), b: lit(m[2]) };
    if ((m = p.match(/^(?:comme|like)\s+(.+)$/i))) return { op: 'like', pat: lit(m[1]).v };
    if ((m = p.match(/^(?:dans|in)\s*\((.*)\)$/i))) return { op: 'in', list: splitList(m[1]).map(lit) };
    if ((m = p.match(/^(<>|!=|>=|<=|=|>|<)\s*(.*)$/))) return { op: 'cmp', o: m[1] === '!=' ? '<>' : m[1], v: lit(m[2]) };
    const l = lit(p);
    if (!l.quoted && /[*?]/.test(l.v)) return { op: 'like', pat: l.v };
    return { op: 'cmp', o: '=', v: l };
  }
  function splitList(s) {
    const out = []; let q = '', cur = '';
    for (const ch of s) { if (q) { cur += ch; if (ch === q) q = ''; continue; } if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; } if (ch === ';' || ch === ',') { out.push(cur); cur = ''; continue; } cur += ch; }
    out.push(cur); return out.map(x => x.trim()).filter(Boolean);
  }
  function parseCrit(src) {
    const s = S(src).trim(); if (!s) return null;
    const ors = splitTop(s, 'ou|or').map(part => {
      const raw = splitTop(part, 'et|and'), ands = [];
      for (let i = 0; i < raw.length; i++) {
        // « Entre 1 Et 5 » : the Et belongs to Entre
        if (/^(?:pas\s+|not\s+)?(?:entre|between)\b/i.test(raw[i]) && !/\s(et|and)\s/i.test(raw[i]) && raw[i + 1]) { ands.push(raw[i] + ' et ' + raw[i + 1]); i++; } else ands.push(raw[i]);
      }
      const items = ands.map(term);
      return items.length === 1 ? items[0] : { op: 'and', items };
    });
    return ors.length === 1 ? ors[0] : { op: 'or', items: ors };
  }
  const likeRe = pat => new RegExp('^' + lite(pat).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.').replace(/#/g, '\\d') + '$');
  function critFn(ast) {
    if (!ast) return null;
    switch (ast.op) {
      case 'or': { const f = ast.items.map(critFn); return v => f.some(g => g(v)); }
      case 'and': { const f = ast.items.map(critFn); return v => f.every(g => g(v)); }
      case 'not': { const f = critFn(ast.x); return v => !f(v); }
      case 'null': return v => isEmpty(v);
      case 'between': return v => !isEmpty(v) && cmpVal(v, ast.a.v) >= 0 && cmpVal(v, ast.b.v) <= 0;
      case 'like': { const re = likeRe(ast.pat); return v => re.test(lite(v)); }
      case 'in': return v => ast.list.some(l => eqVal(v, l.v));
      case 'cmp': {
        const w = ast.v.v;
        if (ast.o === '=') return v => eqVal(v, w);
        if (ast.o === '<>') return v => !eqVal(v, w);
        return v => { if (isEmpty(v)) return false; const c = cmpVal(v, w); return ast.o === '>' ? c > 0 : ast.o === '<' ? c < 0 : ast.o === '>=' ? c >= 0 : c <= 0; };
      }
    }
    return () => true;
  }
  const compileCrit = src => critFn(parseCrit(src));

  /* ---------------------------------------------------------- joins */
  function joinAll(data, plan, opts) {
    const cap = (opts && opts.cap) || 1000000;
    const order = [plan.main], at = { [plan.main]: 0 };
    let tuples = data[plan.main].rows.map(r => [r]);
    const flags = [], steps = [], done = new Set(), hidden = new Set(), dropKeys = {};
    const colIx = (node, code) => (data[node] ? data[node].cols.findIndex(c => c.c === code) : -1);
    let progress = true;
    while (progress) {
      progress = false;
      for (const L of plan.links || []) {
        if (done.has(L.id)) continue;
        const inA = L.a in at, inB = L.b in at;
        if (!inA && !inB) continue;
        done.add(L.id); progress = true;
        const keys = keysOf(L), join = joinOf(L);
        const before = tuples.length;
        if (inA && inB) {
          // both already in the query: the link is one more condition (like a 2nd join line in Access)
          const ia = keys.map(k => colIx(L.a, k.ca)), ib = keys.map(k => colIx(L.b, k.cb)), pa = at[L.a], pb = at[L.b];
          if (keys.length && !ia.includes(-1) && !ib.includes(-1)) tuples = tuples.filter(t => !t[pa] || !t[pb] || (keyOf(t[pa], ia) != null && keyOf(t[pa], ia) === keyOf(t[pb], ib)));
          steps.push({ link: L.id, extra: true, before, after: tuples.length });
          continue;
        }
        const from = inA ? L.a : L.b, to = inA ? L.b : L.a;
        const rel = inA ? join : (SWAP[join] || join);
        const fIx = keys.map(k => colIx(from, inA ? k.ca : k.cb)), tIx = keys.map(k => colIx(to, inA ? k.cb : k.ca));
        const T = data[to];
        const pos = order.length; order.push(to); at[to] = pos;
        if (!T || !keys.length || fIx.includes(-1) || tIx.includes(-1)) {
          for (const t of tuples) t[pos] = null;
          hidden.add(to); steps.push({ link: L.id, from, to, join: rel, before, after: before, skipped: true }); continue;
        }
        const idx = new Map();
        T.rows.forEach((r, i) => { const k = keyOf(r, tIx); if (k == null) return; const a = idx.get(k); if (a) a.push(i); else idx.set(k, [i]); });
        const fp = at[from];
        if (rel === 'flag') {
          const fl = flags.length; flags.push({ link: L.id, to });
          for (const t of tuples) { const k = keyOf(t[fp], fIx), h = k != null ? idx.get(k) : null; t[pos] = h ? T.rows[h[0]] : null; t.f = t.f || []; t.f[fl] = !!h; }
          hidden.add(to);
          steps.push({ link: L.id, from, to, join: rel, before, after: tuples.length }); continue;
        }
        const keepMatch = rel !== 'anti' && rel !== 'antiB', keepF = rel === 'left' || rel === 'full' || rel === 'anti', keepT = rel === 'right' || rel === 'full' || rel === 'antiB';
        const seenT = keepT ? new Uint8Array(T.rows.length) : null, out = [];
        for (const t of tuples) {
          const k = keyOf(t[fp], fIx), h = k != null ? idx.get(k) : null;
          if (h) {
            if (seenT) for (const i of h) seenT[i] = 1;
            if (keepMatch) for (const i of h) { const n = t.slice(); n.f = t.f; n[pos] = T.rows[i]; out.push(n); if (out.length > cap) throw new Error('too_many_rows'); }
          } else if (keepF) { t[pos] = null; out.push(t); if (out.length > cap) throw new Error('too_many_rows'); }
        }
        if (keepT) {
          T.rows.forEach((r, i) => { if (seenT[i]) return; const n = new Array(pos + 1).fill(null); n[pos] = r; out.push(n); });
          if (out.length > cap) throw new Error('too_many_rows');
        }
        tuples = out;
        if (rel === 'anti') hidden.add(to);
        if (rel === 'antiB') order.slice(0, pos).forEach(n => hidden.add(n));
        if (rel === 'inner' || rel === 'left') dropKeys[to] = new Set(tIx);
        steps.push({ link: L.id, from, to, join: rel, before, after: tuples.length });
      }
    }
    for (const L of plan.links || []) if (!done.has(L.id)) steps.push({ link: L.id, unreached: true });
    return { tuples, order, at, flags, steps, hidden, dropKeys };
  }

  /* ---------------------------------------------------------- union */
  function unionOf(data, plan) {
    const ids = (plan.nodes && plan.nodes.length ? plan.nodes : Object.keys(data)).filter(id => data[id]);
    const cols = [], byName = new Map(), rows = [];
    for (const id of ids) for (const c of data[id].cols) { const k = fold(c.name) || c.c; if (!byName.has(k)) { byName.set(k, cols.length); cols.push({ c: 'c' + cols.length, name: c.name, type: c.type || 'text' }); } }
    const withSrc = plan.unionSource !== false;
    if (withSrc) cols.push({ c: 'c' + cols.length, name: 'Source', type: 'text' });
    const seen = plan.unionAll === false ? new Set() : null;
    for (const id of ids) {
      const d = data[id], map = d.cols.map(c => byName.get(fold(c.name) || c.c)), sname = S(d.name || id).replace(/\.[^.]+$/, '');
      for (const r of d.rows) {
        const n = new Array(cols.length).fill(''); map.forEach((j, i) => { n[j] = r[i] == null ? '' : r[i]; });
        if (seen) { const k = n.slice(0, withSrc ? -1 : undefined).map(lite).join('\u0001'); if (seen.has(k)) continue; seen.add(k); }
        if (withSrc) n[cols.length - 1] = sname;
        rows.push(n);
      }
    }
    return { cols, rows, name: 'Union', parts: ids.length };
  }

  /* ---------------------------------------------------------- query */
  const AGG_FR = { sum: 'Somme de ', avg: 'Moyenne de ', min: 'Min de ', max: 'Max de ', count: 'Compte de ', first: 'Premier de ', last: 'Dernier de ' };
  function aggregate(kind, vals) {
    if (kind === 'count') return vals.filter(v => !isEmpty(v)).length;
    if (kind === 'first') return vals.length ? vals[0] : '';
    if (kind === 'last') return vals.length ? vals[vals.length - 1] : '';
    const ne = vals.filter(v => !isEmpty(v));
    if (kind === 'sum' || kind === 'avg') {
      let s = 0, n = 0; for (const v of ne) { const x = toNum(v); if (Number.isFinite(x)) { s += x; n++; } }
      if (!n) return '';
      return kind === 'sum' ? Math.round(s * 1e6) / 1e6 : Math.round((s / n) * 100) / 100;
    }
    if (kind === 'min' || kind === 'max') {
      if (!ne.length) return '';
      let best = ne[0]; for (const v of ne) { const c = cmpVal(v, best); if (kind === 'min' ? c < 0 : c > 0) best = v; }
      return best;
    }
    return vals.length ? vals[0] : '';
  }

  function query(data, plan, opts) {
    plan = plan || {};
    const type = TYPES.includes(plan.type) ? plan.type : 'select';
    if (type === 'union') {
      const U = unionOf(data, plan);
      const fields = (plan.fields || []).filter(f => f && (f.src === '@u' || f.expr != null));
      const r = query({ '@u': U }, { ...plan, type: TYPES.includes(plan.then) && plan.then !== 'union' ? plan.then : 'select', main: '@u', links: [], fields, distinct: plan.distinct && plan.unionAll !== false ? plan.distinct : false }, opts);
      r.info.union = U.parts; r.ds.name = 'Union';
      return r;
    }
    const main = data[plan.main];
    if (!main) throw new Error('no_main');
    const J = joinAll(data, plan, opts);
    const nameOf = id => S((data[id] && data[id].name) || id).replace(/\.[^.]+$/, '');

    // fields: the grid, or « * » of every file reached
    let fields = (plan.fields || []).filter(f => f && ((f.src && f.src in J.at && f.col) || (f.expr != null && S(f.expr).trim()) || f.flag));
    const explicit = fields.length > 0;
    if (!explicit) {
      fields = [];
      for (const id of J.order) {
        if (J.hidden.has(id) || !data[id]) continue;
        const drop = J.dropKeys[id];
        data[id].cols.forEach((c, i) => { if (!drop || !drop.has(i)) fields.push({ src: id, col: c.c, show: true }); });
      }
    }
    J.flags.forEach(fl => { if (!fields.some(f => f.flag === fl.link)) fields.push({ flag: fl.link, show: true }); });

    // how to read each field from a joined row
    const used = new Set();
    const uname = (n, from) => { let x = S(n) || 'Champ', k = 2; if (used.has(x.toLowerCase()) && from) x = `${n} (${from})`; const b = x; while (used.has(x.toLowerCase())) x = `${b} ${k++}`; used.add(x.toLowerCase()); return x; };
    const getters = [], names = [], types = [];
    const byAlias = new Map();
    const colRef = name => {
      // [Salaire] or [paie].[Salaire]; an alias of another field first
      const parts = S(name).split('\u0001');
      if (parts.length === 1 && byAlias.has(fold(parts[0]))) return byAlias.get(fold(parts[0]));
      const want = fold(parts[parts.length - 1]), tbl = parts.length > 1 ? fold(parts[0]) : null;
      for (const id of J.order) {
        if (tbl && fold(nameOf(id)) !== tbl && fold(id) !== tbl) continue;
        const i = (data[id] || { cols: [] }).cols.findIndex(c => fold(c.name) === want);
        if (i >= 0) { const p = J.at[id]; return t => (t[p] ? t[p][i] : ''); }
      }
      return () => { throw new Error('champ inconnu : ' + parts.join('.')); };
    };
    fields.forEach((f, k) => {
      let g, name, type = 'text';
      if (f.flag) {
        const fl = J.flags.findIndex(x => x.link === f.flag);
        g = fl < 0 ? () => '' : t => (t.f && t.f[fl] ? 'OUI' : 'NON');
        name = 'Dans ' + nameOf((J.flags[fl] || {}).to || '');
      } else if (f.expr != null) {
        const src = S(f.expr).trim().replace(/\[([^\]]+)\]\s*\.\s*\[([^\]]+)\]/g, '[$1\u0001$2]');
        const am = src.match(/^([^[\]":=<>()]+?)\s*:\s*(?!=)(.+)$/);
        const body = (am ? am[2] : src).replace(/\bIIf\s*\(/gi, 'SI(');
        if (am && !f.alias) name = am[1].trim();
        const refs = new Map();
        g = t => {
          try {
            const v = C.evalFormula(body.replace(/^=/, ''), { value: n => { let r = refs.get(n); if (!r) { r = colRef(n); refs.set(n, r); } return r(t); }, now: new Date() });
            return v === true ? 'VRAI' : v === false ? 'FAUX' : v == null ? '' : (typeof v === 'number' && !Number.isFinite(v) ? '' : v);
          } catch (e) { return '#ERREUR'; }
        };
        name = name || 'Expr' + (k + 1);
      } else {
        const d = data[f.src], i = d.cols.findIndex(c => c.c === f.col), p = J.at[f.src];
        g = i < 0 ? () => '' : t => (t[p] ? (t[p][i] == null ? '' : t[p][i]) : '');
        name = i >= 0 ? d.cols[i].name : f.col; type = i >= 0 ? (d.cols[i].type || 'text') : 'text';
      }
      if (f.alias && S(f.alias).trim()) name = S(f.alias).trim();
      getters.push(g); names.push(name); types.push(type);
      byAlias.set(fold(name), g);
    });
    const srcOf = f => (f.flag ? (J.flags.find(x => x.link === f.flag) || {}).to : f.expr != null ? '' : f.src);
    const showIx = fields.map((f, i) => (f.show === false || f.agg === 'where' ? -1 : i)).filter(i => i >= 0);
    const crit1 = fields.map(f => compileCrit(f.crit)), crit2 = fields.map(f => compileCrit(f.or));
    const anyCrit = crit1.some(Boolean) || crit2.some(Boolean);
    const passRows = (vals, which) => {
      // Access : every criterion on the « Critères » row, OR every criterion on the « Ou » row
      if (!anyCrit) return true;
      const ok = list => { let has = false; for (let i = 0; i < list.length; i++) { if (!list[i] || !which(i)) continue; has = true; if (!list[i](vals[i])) return false; } return has; };
      const h1 = crit1.some((c, i) => c && which(i)), h2 = crit2.some((c, i) => c && which(i));
      if (!h1 && !h2) return true;
      return (h1 && ok(crit1)) || (h2 && ok(crit2));
    };
    const info = { joined: J.tuples.length };

    let table; // array of value arrays, one per field
    let outNames = names.slice(), outTypes = types.slice(), outSrc = fields.map(srcOf), outIx = showIx;
    if (type === 'totals' && explicit) {
      const isGroup = i => !fields[i].agg || fields[i].agg === 'group' || fields[i].agg === 'where';
      const groups = new Map();
      for (const t of J.tuples) {
        const vals = getters.map(g => g(t));
        if (!passRows(vals, isGroup)) continue;
        const key = fields.map((f, i) => (f.agg && f.agg !== 'group' ? '' : lite(vals[i]))).join('\u0001');
        let gr = groups.get(key); if (!gr) { gr = { first: vals, list: fields.map(() => []) }; groups.set(key, gr); }
        fields.forEach((f, i) => { if (f.agg && f.agg !== 'group' && f.agg !== 'where') gr.list[i].push(vals[i]); });
      }
      table = [];
      for (const gr of groups.values()) {
        const row = fields.map((f, i) => (f.agg && f.agg !== 'group' && f.agg !== 'where' ? aggregate(f.agg, gr.list[i]) : gr.first[i]));
        if (passRows(row, i => !isGroup(i))) table.push(row);
      }
      fields.forEach((f, i) => {
        if (!f.agg || f.agg === 'group' || f.agg === 'where') return;
        if (!(f.alias && S(f.alias).trim()) && f.expr == null) outNames[i] = AGG_FR[f.agg] + names[i];
        if (f.agg === 'count' || f.agg === 'sum' || f.agg === 'avg') outTypes[i] = 'number';
      });
      info.groups = table.length;
    } else if (type === 'crosstab' && explicit) {
      const rowF = fields.map((f, i) => (f.xt === 'row' ? i : -1)).filter(i => i >= 0);
      const colF = fields.findIndex(f => f.xt === 'col'), valF = fields.findIndex(f => f.xt === 'val');
      if (colF < 0 || valF < 0 || !rowF.length) throw new Error('crosstab_roles');
      const agg = AGGS.includes(fields[valF].agg) && !['group', 'where'].includes(fields[valF].agg) ? fields[valF].agg : 'count';
      const groups = new Map(), colVals = new Map();
      for (const t of J.tuples) {
        const vals = getters.map(g => g(t));
        if (!passRows(vals, () => true)) continue;
        const ck = lite(vals[colF]); if (!colVals.has(ck)) { colVals.set(ck, isEmpty(vals[colF]) ? '(vide)' : S(vals[colF])); if (colVals.size > 200) throw new Error('too_many_columns'); }
        const rk = rowF.map(i => lite(vals[i])).join('\u0001');
        let gr = groups.get(rk); if (!gr) { gr = { head: rowF.map(i => vals[i]), cells: new Map(), all: [] }; groups.set(rk, gr); }
        if (!gr.cells.has(ck)) gr.cells.set(ck, []); gr.cells.get(ck).push(vals[valF]); gr.all.push(vals[valF]);
      }
      const cks = [...colVals.keys()].sort((a, b) => cmpVal(colVals.get(a), colVals.get(b)));
      const total = agg === 'sum' || agg === 'count';
      table = [...groups.values()].map(gr => [...gr.head, ...(total ? [aggregate(agg, gr.all)] : []), ...cks.map(k => (gr.cells.has(k) ? aggregate(agg, gr.cells.get(k)) : ''))]);
      outNames = [...rowF.map(i => names[i]), ...(total ? ['Total de ' + names[valF]] : []), ...cks.map(k => colVals.get(k))];
      outTypes = [...rowF.map(i => types[i]), ...(total ? ['number'] : []), ...cks.map(() => (agg === 'count' || agg === 'sum' || agg === 'avg' ? 'number' : types[valF]))];
      outSrc = [...rowF.map(i => srcOf(fields[i])), ...(total ? [''] : []), ...cks.map(() => srcOf(fields[valF]))];
      outIx = outNames.map((n, i) => i);
      // sort by the row headings that have a sort, else by the headings
      const sorts = rowF.map((i, j) => ({ j, dir: fields[i].sort })).filter(s => s.dir);
      const keysS = sorts.length ? sorts : rowF.map((i, j) => ({ j, dir: 'asc' }));
      table.sort((a, b) => { for (const s of keysS) { const c = cmpVal(a[s.j], b[s.j]); if (c) return s.dir === 'desc' ? -c : c; } return 0; });
      info.groups = table.length;
    } else {
      table = [];
      for (const t of J.tuples) { const vals = getters.map(g => g(t)); if (passRows(vals, () => true)) table.push(vals); }
      if (type === 'dups') {
        let keyIx = fields.map((f, i) => (f.key ? i : -1)).filter(i => i >= 0);
        if (!keyIx.length) keyIx = showIx;
        const cnt = new Map(), kOf = row => keyIx.map(i => lite(row[i])).join('\u0001');
        for (const row of table) { const k = kOf(row); cnt.set(k, (cnt.get(k) || 0) + 1); }
        table = table.filter(row => cnt.get(kOf(row)) > 1);
        const ci = fields.length;
        for (const row of table) row[ci] = cnt.get(kOf(row));
        outNames.push('Nombre'); outTypes.push('number'); outSrc.push(''); outIx = [...showIx, ci];
        if (!fields.some(f => f.sort)) table.sort((a, b) => { for (const i of keyIx) { const c = cmpVal(a[i], b[i]); if (c) return c; } return 0; });
        info.groups = cnt.size;
      }
    }
    info.matched = table.length;

    // tri : left to right in the grid, like Access
    if (type !== 'crosstab') {
      const sorts = fields.map((f, i) => ({ i, dir: f.sort })).filter(s => s.dir === 'asc' || s.dir === 'desc');
      if (sorts.length) table.sort((a, b) => { for (const s of sorts) { const c = cmpVal(a[s.i], b[s.i]); if (c) return s.dir === 'desc' ? -c : c; } return 0; });
    }
    let rows = table.map(v => outIx.map(i => (v[i] == null ? '' : v[i])));
    if (plan.distinct) { const seen = new Set(); rows = rows.filter(r => { const k = r.map(lite).join('\u0001'); if (seen.has(k)) return false; seen.add(k); return true; }); }
    const top = plan.top || {};
    if (Number(top.n) > 0) rows = rows.slice(0, top.pct ? Math.ceil(rows.length * Math.min(100, Number(top.n)) / 100) : Math.floor(Number(top.n)));
    used.clear();
    const cols = outIx.map((i, j) => ({ c: 'c' + j, name: uname(outNames[i], nameOf(outSrc[i] || '')), type: outTypes[i] || 'text', src: outSrc[i] || '' }));
    // an expression column made only of numbers is a number column
    cols.forEach((c, j) => { const f = fields[outIx[j]]; if (f && f.expr != null && rows.length && rows.every(r => isEmpty(r[j]) || typeof r[j] === 'number')) c.type = 'number'; });
    return { ds: { cols, rows, name: main.name }, steps: J.steps, info };
  }

  /* ---------------------------------------------------------- SQL (lecture seule) */
  function sql(data, plan, label) {
    plan = plan || {};
    const tn = id => '[' + S(label ? label(id) : ((data[id] && data[id].name) || id)).replace(/\.[^.]+$/, '').replace(/]/g, '') + ']';
    const cn = (id, code) => { const c = ((data[id] || {}).cols || []).find(x => x.c === code); return '[' + S(c ? c.name : code).replace(/]/g, '') + ']'; };
    const q = (id, code) => tn(id) + '.' + cn(id, code);
    const litS = l => (l.date ? '#' + l.v + '#' : (!l.quoted && Number.isFinite(toNum(l.v)) && S(l.v).trim() ? S(l.v).trim() : '"' + S(l.v).replace(/"/g, '""') + '"'));
    const cs = (ast, x) => {
      switch (ast.op) {
        case 'or': return '(' + ast.items.map(a => cs(a, x)).join(' OR ') + ')';
        case 'and': return '(' + ast.items.map(a => cs(a, x)).join(' AND ') + ')';
        case 'not': return ast.x.op === 'null' ? x + ' IS NOT NULL' : 'NOT (' + cs(ast.x, x) + ')';
        case 'null': return x + ' IS NULL';
        case 'between': return `${x} BETWEEN ${litS(ast.a)} AND ${litS(ast.b)}`;
        case 'like': return `${x} LIKE "${S(ast.pat).replace(/"/g, '""')}"`;
        case 'in': return `${x} IN (${ast.list.map(litS).join(', ')})`;
        case 'cmp': return `${x} ${ast.o} ${litS(ast.v)}`;
      }
      return x;
    };
    const type = TYPES.includes(plan.type) ? plan.type : 'select';
    if (type === 'union') {
      const ids = (plan.nodes || []).filter(id => data[id]);
      return ids.map(id => `SELECT *, "${tn(id).slice(1, -1)}" AS Source FROM ${tn(id)}`).join(plan.unionAll === false ? '\nUNION\n' : '\nUNION ALL\n') + ';';
    }
    if (!plan.main || !data[plan.main]) return '';
    // FROM with nested joins, in the order the links are followed
    let from = tn(plan.main); const reached = new Set([plan.main]), where = [];
    const JSQL = { inner: 'INNER JOIN', left: 'LEFT JOIN', right: 'RIGHT JOIN', full: 'FULL OUTER JOIN', anti: 'LEFT JOIN', antiB: 'RIGHT JOIN', flag: 'LEFT JOIN' };
    let go = true, depth = 0;
    const done = new Set();
    while (go) {
      go = false;
      for (const L of plan.links || []) {
        if (done.has(L.id)) continue;
        const inA = reached.has(L.a), inB = reached.has(L.b); if (!inA && !inB) continue;
        done.add(L.id); go = true;
        const keys = keysOf(L), join = joinOf(L);
        const on = keys.map(k => `${q(L.a, k.ca)} = ${q(L.b, k.cb)}`).join(' AND ') || '1=1';
        if (inA && inB) { where.push(on); continue; }
        const to = inA ? L.b : L.a, rel = inA ? join : (SWAP[join] || join);
        from = (depth ? '(' + from + ')' : from) + `\n  ${JSQL[rel]} ${tn(to)} ON ${on}`; depth++;
        if (rel === 'anti') where.push(keys.map(k => `${inA ? q(L.b, k.cb) : q(L.a, k.ca)} IS NULL`)[0]);
        if (rel === 'antiB') where.push(keys.map(k => `${inA ? q(L.a, k.ca) : q(L.b, k.cb)} IS NULL`)[0]);
        reached.add(to);
      }
    }
    const fields = (plan.fields || []).filter(f => f && ((f.src && reached.has(f.src) && f.col) || (f.expr != null && S(f.expr).trim()) || f.flag));
    const exprOf = f => (f.flag ? `IIf(${(() => { const L = (plan.links || []).find(l => l.id === f.flag); const k = L && keysOf(L)[0]; return k ? q(L.b, k.cb) : 'Null'; })()} IS NULL, "NON", "OUI")` : f.expr != null ? S(f.expr).replace(/^[^[\]":=<>()]+?:\s*(?!=)/, '') : q(f.src, f.col));
    const aliasOf = f => { const a = S(f.alias).trim() || (f.expr != null ? (S(f.expr).match(/^([^[\]":=<>()]+?)\s*:\s*(?!=)/) || [])[1] : ''); return a ? ' AS [' + a.trim() + ']' : ''; };
    const AG = { sum: 'Sum', avg: 'Avg', min: 'Min', max: 'Max', count: 'Count', first: 'First', last: 'Last' };
    const grp = type === 'totals' || type === 'crosstab';
    const sel = [], gby = [], having = [], order = [], wh1 = [], wh2 = [];
    for (const f of fields) {
      const x = exprOf(f), agg = grp && f.agg && AG[f.agg] && !(type === 'crosstab' && f.xt !== 'val') ? `${AG[f.agg]}(${x})` : x;
      const c1 = parseCrit(f.crit), c2 = parseCrit(f.or);
      const post = type === 'totals' && f.agg && AG[f.agg];
      if (c1) (post ? having : wh1).push(cs(c1, post ? agg : x));
      if (c2) (post ? having : wh2).push(cs(c2, post ? agg : x));
      if (type === 'crosstab') { if (f.xt === 'row') { sel.push(x + aliasOf(f)); gby.push(x); } }
      else if (f.show !== false && f.agg !== 'where') sel.push(agg + aliasOf(f));
      if (grp && type === 'totals' && (!f.agg || f.agg === 'group')) gby.push(x);
      if (f.sort === 'asc' || f.sort === 'desc') order.push(x + (f.sort === 'desc' ? ' DESC' : ''));
    }
    const top = plan.top && Number(plan.top.n) > 0 ? `TOP ${Math.floor(Number(plan.top.n))}${plan.top.pct ? ' PERCENT' : ''} ` : '';
    const w = [...where];
    if (wh1.length && wh2.length) w.push(`((${wh1.join(' AND ')}) OR (${wh2.join(' AND ')}))`); else if (wh1.length) w.push(wh1.join(' AND ')); else if (wh2.length) w.push(wh2.join(' AND '));
    let out = '';
    if (type === 'crosstab') {
      const v = fields.find(f => f.xt === 'val'), c = fields.find(f => f.xt === 'col');
      out += `TRANSFORM ${v ? `${AG[v.agg] || 'Count'}(${exprOf(v)})` : 'Count(*)'}\n`;
      out += `SELECT ${sel.join(', ') || '*'}\nFROM ${from}`;
      if (w.length) out += `\nWHERE ${w.join(' AND ')}`;
      if (gby.length) out += `\nGROUP BY ${gby.join(', ')}`;
      out += `\nPIVOT ${c ? exprOf(c) : '?'};`;
      return out;
    }
    out = `SELECT ${plan.distinct ? 'DISTINCT ' : ''}${top}${sel.join(', ') || '*'}\nFROM ${from}`;
    if (w.length) out += `\nWHERE ${w.join(' AND ')}`;
    if (type === 'totals' && gby.length) out += `\nGROUP BY ${gby.join(', ')}`;
    if (having.length) out += `\nHAVING ${having.join(' AND ')}`;
    if (type === 'dups') {
      const k = fields.filter(f => f.key); const ks = (k.length ? k : fields.filter(f => f.show !== false)).map(exprOf);
      out += `\n-- doublons : lignes dont (${ks.join(', ')}) apparaît plus d'une fois`;
    }
    if (order.length) out += `\nORDER BY ${order.join(', ')}`;
    return out + ';';
  }

  return { run, counts, guess, fold, MODES, query, sql, union: unionOf, parseCrit, compileCrit, cmpVal, JOINS, AGGS, TYPES, joinOf, keysOf };
});
