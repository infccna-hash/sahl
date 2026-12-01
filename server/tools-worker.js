'use strict';
// Quick file tools, run off the main thread. Input files are read, the result files are written to outDir.
const { parentPort, workerData } = require('node:worker_threads');
const path = require('node:path');
const crypto = require('node:crypto');
const { readBook, sheetAoa, readTable, writeBook, cleanHeader } = require('./sheet-io');
const { fold, d8, norm } = require('./util');

const { op, inputs, params = {}, outDir } = workerData;
const fmtOf = () => ['xlsx', 'xls', 'csv', 'dbf'].includes(params.format) ? params.format : 'xlsx';
const base = n => String(n || 'fichier').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'fichier';
const outputs = [];
function out(name, sheets) {
  const file = path.join(outDir, crypto.randomBytes(12).toString('hex'));
  const fmt = writeBook(file, sheets, fmtOf());
  outputs.push({ path: file, name: `${base(name)}.${fmt}`, rows: sheets.reduce((s, x) => s + Math.max(0, x.aoa.length - 1), 0), format: fmt });
}
const num = v => { const s = String(v ?? '').replace(/\s/g, '').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null; };
const coll = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
function cmp(a, b) {
  const na = num(a), nb = num(b); if (na != null && nb != null && String(a).replace(/\D/g, '').length < 12) return na - nb;
  const da = d8(a), db = d8(b); if (da && db) return da < db ? -1 : da > db ? 1 : 0;
  if (a === '' && b !== '') return 1; if (b === '' && a !== '') return -1;
  return coll.compare(String(a), String(b));
}

try {
  const I = inputs[0];
  const report = {};
  switch (op) {
    case 'inspect': {
      const wb = readBook(I.path);
      const sheets = wb.SheetNames.map(n => { const aoa = sheetAoa(wb.Sheets[n]); return { name: n, header: cleanHeader(aoa[0] || []), preview: aoa.slice(1, 6), rows: Math.max(0, aoa.length - 1) }; });
      parentPort.postMessage({ ok: 1, sheets }); return;
    }
    case 'convert': { const t = readTable(I.path, params.sheet); out(I.name, [{ name: t.sheet, aoa: [t.header, ...t.rows] }]); break; }
    case 'merge': {
      if (inputs.length < 2) throw new Error('choose_files');
      const tabs = inputs.map(f => ({ f, t: readTable(f.path) }));
      if (params.mode === 'sheets') { out(params.name || 'Fusion', tabs.map(({ f, t }) => ({ name: base(f.name), aoa: [t.header, ...t.rows] }))); break; }
      // stack rows; columns with the same name (ignoring case/accents) are lined up
      const cols = []; tabs.forEach(({ t }) => t.header.forEach(h => { if (!cols.some(c => fold(c) === fold(h))) cols.push(h); }));
      const head = params.source !== false ? [...cols, 'Fichier source'] : cols;
      const rows = [];
      tabs.forEach(({ f, t }) => { const idx = cols.map(c => t.header.findIndex(h => fold(h) === fold(c))); t.rows.forEach(r => { const x = idx.map(i => i >= 0 ? r[i] : ''); if (params.source !== false) x.push(f.name); rows.push(x); }); });
      out(params.name || 'Fusion', [{ name: 'Fusion', aoa: [head, ...rows] }]); report.files = inputs.length; break;
    }
    case 'split': {
      const t = readTable(I.path, params.sheet); const groups = [];
      if (params.by === 'size') {
        const n = Math.max(1, Math.min(1000000, Number(params.size) || 1000));
        for (let i = 0; i < t.rows.length; i += n) groups.push([`${i + 1}-${Math.min(i + n, t.rows.length)}`, t.rows.slice(i, i + n)]);
      } else {
        const ci = Number(params.col); if (!(ci >= 0 && ci < t.header.length)) throw new Error('choose_column');
        const m = new Map(); t.rows.forEach(r => { const v = String(r[ci] ?? '').trim() || '(vide)'; const k = fold(v) || v; if (!m.has(k)) m.set(k, [v, []]); m.get(k)[1].push(r); });
        [...m.values()].sort((a, b) => b[1].length - a[1].length).forEach(([v, rs]) => groups.push([v, rs]));
      }
      if (params.into === 'files') { if (groups.length > 60) throw new Error('too_many_groups'); groups.forEach(([v, rs]) => out(`${base(I.name)} - ${v}`, [{ name: v, aoa: [t.header, ...rs] }])); }
      else { if (groups.length > 200) throw new Error('too_many_groups'); if (fmtOf() === 'csv' || fmtOf() === 'dbf') throw new Error('sheets_need_excel'); out(`${base(I.name)} (découpé)`, groups.map(([v, rs]) => ({ name: v, aoa: [t.header, ...rs] }))); }
      report.groups = groups.length; break;
    }
    case 'columns': {
      const t = readTable(I.path, params.sheet);
      const keep = (params.keep || []).map(Number).filter(i => i >= 0 && i < t.header.length); if (!keep.length) throw new Error('choose_column');
      const names = keep.map(i => String((params.rename || {})[i] || '').trim() || t.header[i]);
      out(`${base(I.name)} (colonnes)`, [{ name: t.sheet, aoa: [names, ...t.rows.map(r => keep.map(i => r[i]))] }]); break;
    }
    case 'sort': {
      const t = readTable(I.path, params.sheet); const ci = Number(params.col); if (!(ci >= 0 && ci < t.header.length)) throw new Error('choose_column');
      const dir = params.dir === 'desc' ? -1 : 1; const rows = t.rows.map((r, i) => [r, i]).sort((a, b) => dir * cmp(a[0][ci], b[0][ci]) || a[1] - b[1]).map(x => x[0]);
      out(`${base(I.name)} (trié)`, [{ name: t.sheet, aoa: [t.header, ...rows] }]); break;
    }
    case 'dedupe': {
      const t = readTable(I.path, params.sheet); const ci = params.col === 'all' ? -1 : Number(params.col);
      const seen = new Set(), rows = []; let removed = 0;
      for (const r of t.rows) {
        const k = ci < 0 ? r.map(v => fold(v)).join('\u0001') : (/nin|identifiant/i.test(t.header[ci]) ? norm(r[ci]) : fold(r[ci]));
        if (k && seen.has(k)) { removed++; continue; } seen.add(k); rows.push(r);
      }
      out(`${base(I.name)} (sans doublons)`, [{ name: t.sheet, aoa: [t.header, ...rows] }]); report.removed = removed; break;
    }
    default: throw new Error('bad_op');
  }
  parentPort.postMessage({ ok: 1, outputs, report });
} catch (e) {
  parentPort.postMessage({ ok: 0, error: String(e && e.message || e) });
}
