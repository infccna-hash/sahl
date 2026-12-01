'use strict';
// Read any spreadsheet into rows of text, and write rows back out (xlsx, xls, csv, dbf).
const fs = require('node:fs');
const X = require('xlsx-js-style');
const { cellText } = require('./util');

function readBook(path) { return X.read(fs.readFileSync(path), { type: 'buffer', cellStyles: false, cellHTML: false, cellFormula: false }); }

// Sheet -> array of rows (array of strings); empty rows skipped; real used range only.
function sheetAoa(ws) {
  let mr = -1, mc = -1;
  for (const k in ws) {
    if (k[0] === '!') continue;
    const c = ws[k]; if (!c || c.v === '' || c.v == null) continue;
    const a = X.utils.decode_cell(k); if (a.r > mr) mr = a.r; if (a.c > mc) mc = a.c;
  }
  if (mr < 0) return [];
  const L = []; for (let c = 0; c <= mc; c++) L.push(X.utils.encode_col(c));
  const out = [];
  for (let r = 0; r <= mr; r++) {
    const row = new Array(L.length); let any = false;
    for (let c = 0; c < L.length; c++) { const v = cellText(ws[L[c] + (r + 1)], X); row[c] = v; if (v !== '') any = true; }
    if (any) out.push(row);
  }
  return out;
}

// Header names: blank -> "Colonne n", duplicates numbered.
function cleanHeader(h) { const seen = {}; return (h || []).map((x, i) => { const n = String(x || '').trim() || `Colonne ${i + 1}`; seen[n] = (seen[n] || 0) + 1; return seen[n] > 1 ? `${n} (${seen[n]})` : n; }); }

function readTable(path, sheet) {
  const wb = readBook(path);
  const name = sheet && wb.Sheets[sheet] ? sheet : wb.SheetNames[0];
  const aoa = sheetAoa(wb.Sheets[name]);
  const width = Math.max(0, ...aoa.map(r => r.length));
  const header = cleanHeader([...(aoa[0] || []), ...new Array(Math.max(0, width - (aoa[0] || []).length)).fill('')]);
  const rows = aoa.slice(1).map(r => { const x = new Array(width); for (let i = 0; i < width; i++) x[i] = r[i] ?? ''; return x; });
  return { sheets: wb.SheetNames, sheet: name, header, rows };
}

// Plain numbers become real Excel numbers (so SUM works); codes with leading zeros or 16+ digits stay text.
const cellV = v => { if (v == null) return ''; const t = String(v); return /^-?(0|[1-9]\d{0,14})(\.\d{1,10})?$/.test(t) ? Number(t) : t; };
const HEAD = { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { patternType: 'solid', fgColor: { rgb: '0B5D4B' } } };
function styled(aoa) {
  const ws = X.utils.aoa_to_sheet(aoa.map((r, i) => i ? r.map(cellV) : r.map(v => v == null ? '' : String(v))));
  (aoa[0] || []).forEach((h, i) => { const a = X.utils.encode_cell({ r: 0, c: i }); if (ws[a]) ws[a].s = HEAD; });
  ws['!cols'] = (aoa[0] || []).map((h, i) => { let w = String(h).length; for (let r = 1; r < Math.min(aoa.length, 300); r++) w = Math.max(w, String(aoa[r][i] ?? '').length); return { wch: Math.min(45, w + 2) }; });
  if (aoa.length > 1) ws['!autofilter'] = { ref: ws['!ref'] };
  return ws;
}
const safeSheet = (s, used) => { let n = String(s).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Feuille', k = 2; while (used.has(n)) n = String(s).slice(0, 27) + ' ' + k++; used.add(n); return n; };

// sheets: [{name, aoa}] ; returns the format actually written
function writeBook(outPath, sheets, fmt) {
  const maxRows = Math.max(0, ...sheets.map(s => s.aoa.length));
  if (fmt === 'xls' && maxRows > 65536) fmt = 'xlsx';
  if (fmt === 'csv') {
    const esc = v => { v = String(v ?? ''); return /[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
    fs.writeFileSync(outPath, '﻿' + sheets[0].aoa.map(r => r.map(esc).join(';')).join('\r\n'));
    return fmt;
  }
  const wb = X.utils.book_new(); const used = new Set();
  const list = fmt === 'dbf' ? sheets.slice(0, 1) : sheets;
  list.forEach(s => X.utils.book_append_sheet(wb, fmt === 'xlsx' ? styled(s.aoa) : X.utils.aoa_to_sheet(s.aoa.map((r, i) => i && fmt !== 'dbf' ? r.map(cellV) : r.map(v => v == null ? '' : String(v)))), safeSheet(s.name, used)));
  fs.writeFileSync(outPath, X.write(wb, { type: 'buffer', bookType: fmt === 'xls' ? 'biff8' : fmt, cellStyles: fmt === 'xlsx' }));
  return fmt;
}

module.exports = { readBook, sheetAoa, readTable, writeBook, cleanHeader };
