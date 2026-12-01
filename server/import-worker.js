'use strict';
// Parses an uploaded file off the main thread, then streams its rows back in chunks.
const { parentPort, workerData } = require('node:worker_threads');
const fs = require('node:fs');
const X = require('xlsx-js-style');
const { cellText } = require('./util');

let wb = null;

function usedRange(ws) {
  let mr = -1, mc = -1;
  for (const k in ws) {
    if (k[0] === '!') continue;
    const c = ws[k]; if (!c || c.v === '' || c.v == null) continue;
    const a = X.utils.decode_cell(k); if (a.r > mr) mr = a.r; if (a.c > mc) mc = a.c;
  }
  return { mr, mc };
}

function* rowsOf(ws) {
  const { mr, mc } = usedRange(ws);
  if (mr < 0) return;
  const L = []; for (let c = 0; c <= mc; c++) L.push(X.utils.encode_col(c));
  for (let r = 0; r <= mr; r++) {
    const row = new Array(L.length); let any = false;
    for (let c = 0; c < L.length; c++) { const v = cellText(ws[L[c] + (r + 1)], X); row[c] = v; if (v !== '') any = true; }
    if (any) yield [row, r / (mr + 1)];
  }
}

try {
  const buf = fs.readFileSync(workerData.path);
  wb = X.read(buf, { type: 'buffer', cellStyles: false, cellHTML: false, cellFormula: false });
  const RX = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/;
  const sheets = wb.SheetNames.map(name => {
    const preview = []; let first = true; const stats = [];
    const { mr } = usedRange(wb.Sheets[name]);
    // one pass: preview + date-order evidence per column (25/03 = day first, 03/25 = month first)
    for (const [row] of rowsOf(wb.Sheets[name])) {
      if (preview.length < 25) preview.push(row);
      if (first) { first = false; continue; }
      row.forEach((v, i) => {
        if (v === '') return;
        const s = stats[i] || (stats[i] = { i, filled: 0, n: 0, dmy: 0, mdy: 0 }); s.filled++;
        const m = RX.exec(v); if (!m) return; s.n++;
        if (+m[1] > 12 && +m[2] <= 12) s.dmy++; else if (+m[2] > 12 && +m[1] <= 12) s.mdy++;
      });
    }
    const dates = stats.filter(s => s && s.n >= Math.max(1, s.filled * 0.5));
    return { name, preview, approxRows: Math.max(0, mr), dates };
  });
  parentPort.postMessage({ type: 'ready', sheets });
} catch (e) {
  parentPort.postMessage({ type: 'error', error: String(e && e.message || e) });
}

parentPort.on('message', msg => {
  if (msg.type !== 'rows') return;
  try {
    const ws = wb.Sheets[msg.sheet];
    if (!ws) throw new Error('Sheet not found');
    let chunk = [], first = true, header = null;
    for (const [row, p] of rowsOf(ws)) {
      if (first) { header = row; first = false; continue; }
      chunk.push(row);
      if (chunk.length >= 5000) { parentPort.postMessage({ type: 'chunk', header, rows: chunk, progress: p }); chunk = []; }
    }
    parentPort.postMessage({ type: 'chunk', header: header || [], rows: chunk, progress: 1 });
    parentPort.postMessage({ type: 'end' });
  } catch (e) {
    parentPort.postMessage({ type: 'error', error: String(e && e.message || e) });
  }
});
