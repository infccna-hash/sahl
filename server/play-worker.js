'use strict';
// Game workshop: read a source (library file or table), give a sample, or run a combo of cards on all of it.
const { parentPort, workerData } = require('node:worker_threads');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { readTable, writeBook } = require('./sheet-io');
const O = require('../public/ops.js');

const { op, source, files = {}, steps = [], n = 2000, format = 'xlsx', name, outDir } = workerData;
function load(src) {
  if (src.table) {
    const db = new DatabaseSync(src.db, { readOnly: true });
    try {
      const rows = db.prepare(`select ${src.cols.map(c => c.c).join(',')} from v_${Number(src.table)}`).all();
      return { cols: src.cols.map(c => c.name), rows: rows.map(r => src.cols.map(c => r[c.c] == null ? '' : String(r[c.c]))), name: src.name, sheets: [] };
    } finally { db.close(); }
  }
  const t = readTable(src.path, src.sheet);
  return { cols: t.header, rows: t.rows, name: src.name, sheets: t.sheets, sheet: t.sheet };
}
const base = s => String(s || 'Résultat').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Résultat';
try {
  const t = load(source);
  if (op === 'sample') {
    parentPort.postMessage({ ok: 1, name: t.name, cols: t.cols, rows: t.rows.slice(0, n), total: t.rows.length, sheets: t.sheets, sheet: t.sheet });
  } else {
    const cache = {};
    const ctx = { name: t.name, file: id => { if (!files[id]) throw new O.StepError('need_file'); return cache[id] || (cache[id] = load(files[id])); } };
    const r = O.run(t, steps, ctx);
    const bad = r.log.findIndex(x => x.error);
    if (bad >= 0) { parentPort.postMessage({ ok: 0, error: 'step_failed', step: bad, detail: r.log[bad] }); return; }
    const fmt = ['xlsx', 'xls', 'csv'].includes(format) ? format : 'xlsx';
    const outs = O.outputs(r.table, base(name || t.name));
    if (outs.length > 60) throw new Error('too_many_groups');
    const outputs = outs.map(o => {
      if (o.sheets.length > 200) throw new Error('too_many_groups');
      const file = path.join(outDir, crypto.randomBytes(12).toString('hex'));
      const f = writeBook(file, o.sheets, o.sheets.length > 1 && fmt === 'csv' ? 'xlsx' : fmt);
      return { path: file, name: `${base(o.name)}.${f}`, rows: o.sheets.reduce((s, x) => s + x.aoa.length - 1, 0), format: f };
    });
    parentPort.postMessage({ ok: 1, outputs, log: r.log, rowsIn: t.rows.length, rowsOut: r.table.rows.length, cols: r.table.cols.length });
  }
} catch (e) { parentPort.postMessage({ ok: 0, error: e.code || e.message || String(e) }); }
