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
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SahlFlow = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const S = v => (v == null ? '' : String(v));
  const fold = v => S(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const MODES = ['both', 'all', 'missing', 'flag'];

  // matching counts between two files on one column each
  function counts(a, ca, b, cb) {
    const ia = a.cols.findIndex(c => c.c === ca), ib = b.cols.findIndex(c => c.c === cb);
    if (ia < 0 || ib < 0) return null;
    const kb = new Set(b.rows.map(r => fold(r[ib])).filter(Boolean)), ka = new Set();
    let both = 0, onlyA = 0;
    for (const r of a.rows) { const k = fold(r[ia]); if (k) ka.add(k); if (k && kb.has(k)) both++; else onlyA++; }
    let onlyB = 0; for (const r of b.rows) { const k = fold(r[ib]); if (!k || !ka.has(k)) onlyB++; }
    return { both, onlyA, onlyB };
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

  return { run, counts, guess, fold, MODES };
});
