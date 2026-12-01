/* Sahl — côté serveur de l'Atelier.
 * Mêmes cartes que le navigateur (public/shared/cards.js), mais sur le fichier entier.
 * Ici : la bibliothèque de fichiers du jeu, la lecture d'un fichier en jeu de données,
 * l'exécution d'une chaîne, l'export Excel (avec découpage) et la progression.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const X = require('xlsx-js-style');
const { db, DATA_DIR, now } = require('./db');
const { csvText, isCsvName } = require('./util');
const CARDS = require('../public/shared/cards.js');
require('../public/shared/cards-plus.js');

const FILES_DIR = path.join(DATA_DIR, 'files');
fs.mkdirSync(FILES_DIR, { recursive: true });

/* --------------------------------------------------------------- fichiers */
const OK_EXT = /\.(xlsx|xlsm|xlsb|xls|ods|csv|txt|dbf)$/i;

function guessType(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return 'text';
  if (/^\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}$/.test(s) || /^\d{4}-\d{2}-\d{2}/.test(s)) return 'date';
  const bare = s.replace(/\s/g, '');
  // Un identifiant n'est pas un nombre : plus de 15 chiffres (limite d'Excel) ou un zéro de tête.
  const digits = bare.replace(/[.,]/g, '').replace(/^-/, '').length;
  if (/^-?\d+([.,]\d+)?$/.test(bare) && digits <= 15 && !/^-?0\d{2,}/.test(bare)) return 'number';
  return 'text';
}

/** Enregistre un fichier dans la bibliothèque du jeu (déjà écrit sur disque). */
function register(userId, name, tmpPath, size) {
  const id = crypto.randomBytes(10).toString('hex');
  const dest = path.join(FILES_DIR, id + (path.extname(name).toLowerCase() || '.xlsx'));
  try { fs.renameSync(tmpPath, dest); }
  catch (e) { if (e.code !== 'EXDEV') throw e; fs.copyFileSync(tmpPath, dest); fs.rmSync(tmpPath, { force: true }); }
  let rows = -1; // inconnu jusqu'au premier vrai calcul (gros fichiers)
  try { if (fs.statSync(dest).size < 25 * 1024 * 1024) rows = countRows(dest, name); } catch (e) { rows = -1; }
  db.prepare('insert into game_files(id,name,path,size,rows,user,created) values(?,?,?,?,?,?,?)')
    .run(id, String(name).slice(0, 200), dest, size || fs.statSync(dest).size, rows, userId, now());
  return db.prepare('select * from game_files where id=?').get(id);
}

function countRows(file, name) {
  if (/\.(csv|txt)$/i.test(name || file)) {
    const txt = fs.readFileSync(file, 'utf8');
    return Math.max(0, txt.split(/\r?\n/).filter(l => l.trim() !== '').length - 1);
  }
  const wb = X.readFile(file, { cellDates: false, raw: false });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws || !ws['!ref']) return 0;
  return Math.max(0, X.utils.decode_range(ws['!ref']).e.r); // la première ligne est l'en-tête
}

function listFiles(userId, all) {
  const q = all
    ? 'select id,name,rows,size,created,user from game_files order by created desc'
    : 'select id,name,rows,size,created,user from game_files where user=? order by created desc';
  return (all ? db.prepare(q).all() : db.prepare(q).all(userId));
}

function fileRow(id, userId, isAdmin) {
  const f = db.prepare('select * from game_files where id=?').get(id);
  if (!f) return null;
  if (!isAdmin && f.user !== userId) return null;
  return f;
}

/** Lit un fichier en jeu de données. limit = 0 → fichier entier. */
function dataset(fileId, limit, user) {
  const f = db.prepare('select * from game_files where id=?').get(fileId);
  // Un identifiant de fichier vient du client : sans ce contrôle, un utilisateur pouvait
  // lire le fichier d'un autre en changeant le numéro. Même message qu'un fichier absent.
  if (!f || (user && user.role !== 'admin' && f.user != null && Number(f.user) !== Number(user.id))) {
    const e = new Error('fichier inconnu'); e.status = 404; throw e;
  }
  const opts = { cellDates: true, raw: false };
  if (limit) opts.sheetRows = limit + 1;
  const wb = isCsvName(f.name || f.path)
    ? X.read(csvText(fs.readFileSync(f.path)), { type: 'string', ...opts })
    : X.readFile(f.path, opts);
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws || !ws['!ref']) return { cols: [], rows: [], name: f.name };
  const aoa = X.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: '', raw: false });
  if (!aoa.length) return { cols: [], rows: [], name: f.name };
  const head = (aoa[0] || []).map((h, i) => String(h == null || h === '' ? 'Colonne ' + (i + 1) : h).trim());
  const cols = head.map((h, i) => ({ c: 'c' + i, name: h, type: 'text' }));
  let body = aoa.slice(1);
  // types : devinés sur les 200 premières lignes
  for (let i = 0; i < cols.length; i++) {
    const sample = body.slice(0, 200).map(r => r[i]).filter(v => String(v || '').trim() !== '');
    if (!sample.length) continue;
    const t = guessType(sample[0]);
    cols[i].type = sample.every(v => guessType(v) === t) ? t : 'text';
  }
  if (limit) body = body.slice(0, limit);
  const f0 = db.prepare('select rows from game_files where id=?').get(fileId);
  if (f0 && (f0.rows == null || f0.rows < 0)) {
    const n = X.utils.decode_range(ws['!ref']).e.r;
    db.prepare('update game_files set rows=? where id=?').run(Math.max(0, n), fileId);
  }
  const rows = body.map(r => {
    const out = new Array(cols.length).fill('');
    for (let i = 0; i < cols.length; i++) {
      const v = r[i];
      out[i] = v instanceof Date ? X.utils.format_cell({ v, t: 'd', z: 'dd/mm/yyyy' }) : (v == null ? '' : v);
    }
    return out;
  });
  return { cols, rows, name: f.name };
}

/* ---------------------------------------------------------------- exécution */
function runChain(fileId, chain, opts) {
  const o = opts || {};
  const ds = dataset(fileId, 0);
  let otherDs = null;
  if (o.otherFile) otherDs = dataset(o.otherFile, 0);
  const ctx = { other: () => otherDs, preview: false, saved: o.saved || [] };
  const out = CARDS.apply(ds, chain || [], ctx);
  return out.ds;
}

/* ------------------------------------------------------------- export xlsx */
function sheetFromDataset(ds) {
  const aoa = [ds.cols.map(c => c.name)];
  for (const r of ds.rows) {
    aoa.push(ds.cols.map((c, i) => {
      const v = r[i];
      if (c.type === 'number') { const n = CARDS.toNum(v); return Number.isFinite(n) ? n : (v == null ? '' : v); }
      return v == null ? '' : v;
    }));
  }
  const ws = X.utils.aoa_to_sheet(aoa);
  ws['!cols'] = ds.cols.map((c, i) => {
    let w = String(c.name).length + 2;
    for (const r of ds.rows.slice(0, 300)) w = Math.max(w, String(r[i] == null ? '' : r[i]).length + 2);
    return { wch: Math.min(60, w) };
  });
  const head = ds.cols.map((c, i) => X.utils.encode_cell({ r: 0, c: i }));
  for (const h of head) if (ws[h]) ws[h].s = { font: { bold: true }, fill: { fgColor: { rgb: 'EEF2FF' } } };
  if (ds.rows.length) ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: ds.rows.length, c: Math.max(0, ds.cols.length - 1) } }) };
  return ws;
}

/** Découpe par valeur d'une colonne : une feuille par valeur, ou un fichier par valeur. */
function splitDatasets(ds) {
  if (!ds.split) return null;
  const i = ds.cols.findIndex(c => c.c === ds.split.col);
  if (i < 0) return null;
  const groups = new Map();
  for (const r of ds.rows) {
    const k = String(r[i] == null ? '' : r[i]).trim() || '(vide)';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return [...groups.entries()].map(([k, rows]) => ({ name: k, ds: { cols: ds.cols.map(c => ({ ...c })), rows } }));
}

function toWorkbook(ds, sheetName) {
  const wb = X.utils.book_new();
  if (ds.split) {
    const parts = splitDatasets(ds) || [];
    const used = new Set();
    for (const p of parts.length ? parts : [{ name: 'Données', ds }]) {
      let n = String(p.name).replace(/[\\/?*\[\]:]/g, '_').slice(0, 28) || 'Feuille';
      let base = n, k = 2; while (used.has(n.toLowerCase())) n = (base.slice(0, 26) + '_' + k++);
      used.add(n.toLowerCase());
      X.utils.book_append_sheet(wb, sheetFromDataset(p.ds), n);
    }
  } else {
    X.utils.book_append_sheet(wb, sheetFromDataset(ds), String(sheetName || 'Résultat').slice(0, 30) || 'Résultat');
  }
  return wb;
}

/** ZIP « storer » minimal (aucune dépendance) pour l'export un-fichier-par-valeur. */
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = (crc ^ buf[i]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function zipStore(entries) {
  const locals = [], centrals = []; let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const crc = crc32(e.data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(0, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(e.data.length, 18); lh.writeUInt32LE(e.data.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, name, e.data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(e.data.length, 20); ch.writeUInt32LE(e.data.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(offset, 42);
    centrals.push(ch, name);
    offset += 30 + name.length + e.data.length;
  }
  const cd = Buffer.concat(centrals), lo = Buffer.concat(locals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(lo.length, 16); end.writeUInt16LE(0, 20);
  return Buffer.concat([lo, cd, end]);
}

/** Construit ce qu'on renvoie pour un run : {format, buffer, filename} */
function buildOutput(ds, o) {
  const fmt = o.format === 'csv' ? 'csv' : 'xlsx';
  if (ds.split && ds.split.mode === 'file') {
    const parts = splitDatasets(ds) || [];
    const entries = parts.map(p => {
      const wb = toWorkbook(p.ds);
      const buf = X.write(wb, { type: 'buffer', bookType: 'xlsx', cellStyles: true });
      return { name: (String(p.name).replace(/[\\/?*\[\]:]/g, '_') || 'Feuille') + '.xlsx', data: buf };
    });
    return { format: 'zip', buffer: zipStore(entries), filename: safeName(o.name || 'resultat') + '.zip' };
  }
  const wb = toWorkbook(ds, o.name);
  if (fmt === 'csv') {
    const ws = wb.Sheets[wb.SheetNames[0]];
    const csv = X.utils.sheet_to_csv(ws, { FS: ';' });
    return { format: 'csv', buffer: Buffer.from('\ufeff' + csv, 'utf8'), filename: safeName(o.name || 'resultat') + '.csv' };
  }
  const buf = X.write(wb, { type: 'buffer', bookType: 'xlsx', cellStyles: true });
  return { format: 'xlsx', buffer: buf, filename: safeName(o.name || 'resultat') + '.xlsx' };
}
function safeName(s) { return String(s || 'resultat').replace(/[^\p{L}\p{N} _\-.]/gu, '_').slice(0, 60).trim() || 'resultat'; }

module.exports = { OK_EXT, register, listFiles, fileRow, dataset, runChain, buildOutput, FILES_DIR, sheetFromDataset };
