'use strict';
const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const X = require('xlsx-js-style');
const D = require('./db');
const { db, meta, allMeta, T, V, audit, compileWhere, orderBy, now } = D;
const U = require('./util');
const INS = require('./insights');

const P = require('./platform');
const A = require('./auth');
const ctx = require('./ctx');
const { auth, wrap } = A;

const PORT = Number(process.env.PORT || 3000);
const MAX_UPLOAD = Number(process.env.MAX_UPLOAD_MB || 300) * 1048576;
const app = express();
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback');
app.disable('x-powered-by');

/* ---------- health, request log, security headers ---------- */
app.get('/healthz', (req, res) => { try { P.pdb.prepare('select 1').get(); res.json({ ok: 1 }); } catch (e) { res.status(500).json({ ok: 0 }); } });
if (process.env.ACCESS_LOG !== '0') app.use((req, res, next) => {
  const t0 = Date.now();
  res.on('finish', () => { if (req.path.startsWith('/api/')) console.log(JSON.stringify({ t: new Date().toISOString(), m: req.method, p: req.path.replace(/\/[0-9a-f]{24,}|\/[A-Za-z0-9_-]{40,}/g, '/…'), s: res.statusCode, ms: Date.now() - t0, u: req.user ? req.user.id : null, o: req.org ? req.org.id : null })); });
  next();
});
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h' }));
app.use('/api', express.json({ limit: '5mb' }));

// CSRF: every state-changing API call must come from our own script (custom header + SameSite cookie)
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && req.get('x-sahl') !== '1') return res.status(403).json({ error: 'forbidden' });
  next();
});
app.use('/api', A.identify);
// Fair use: per user (or IP) request budget
app.use('/api', (req, res, next) => { try { A.limit('api:' + (req.user ? 'u' + req.user.id : req.ip), Number(process.env.API_RATE || 600), 60e3); next(); } catch (e) { res.status(429).json({ error: 'too_many' }); } });
A.mount(app);

app.get('/api/audit', auth('admin'), (req, res) => {
  const lim = Math.min(500, Number(req.query.limit) || 200), off = Number(req.query.offset) || 0;
  res.json({ total: db.prepare('select count(*) n from audit').get().n, rows: db.prepare('select * from audit order by id desc limit ? offset ?').all(lim, off) });
});

/* ---------- overview ---------- */
app.get('/api/overview', auth(), (req, res) => {
  const tables = allMeta().map(m => ({ id: m.id, name: m.name, rows: m.rows, cols: m.cols.length, updated_at: m.updated_at, source: m.source, key: m.key, keyNames: m.key ? m.key.cols.map(c => m.cols.find(x => x.c === c).name) : [] }));
  const recent = db.prepare("select ts,username,action,detail from audit where action not in ('login') order by id desc limit 8").all();
  res.json({ tables, totalRows: tables.reduce((s, t) => s + t.rows, 0), recent, queries: db.prepare('select count(*) n from queries').get().n,
    trash: db.prepare('select count(*) n from trash').get().n, lastBackup: req.user.role === 'admin' ? Number(D.setting('last_backup') || 0) : undefined });
});

/* ---------- tables ---------- */
const getMeta = (id) => { const m = meta(id); if (!m) throw new Error('not_found'); return m; };
// Recompute the stored identifier of some rows (or all) after their key columns changed.
function rekey(m, ids) {
  if (!m.key) return;
  if (!ids) return db.exec(`update ${T(m.id)} set _nin=${D.keySql(m)}`);
  const list = [...ids].map(Number);
  for (let i = 0; i < list.length; i += 500) db.exec(`update ${T(m.id)} set _nin=${D.keySql(m)} where _id in (${list.slice(i, i + 500).join(',')})`);
}
const keyLabel = (m, r) => m.key ? m.key.cols.map(c => r[c] ?? '').join(' · ') : '';
app.get('/api/tables', auth(), (req, res) => res.json(allMeta()));
app.get('/api/tables/:id', auth(), wrap((req, res) => res.json(getMeta(req.params.id))));
app.put('/api/tables/:id', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const { name, cols, key } = req.body || {};
  if (name) db.prepare('update tables_meta set name=?, updated_at=? where id=?').run(String(name).slice(0, 120), now(), m.id);
  if (Array.isArray(cols)) { // rename / retype only
    cols.forEach(x => { const c = m.cols.find(y => y.c === x.c); if (c) { if (x.name) c.name = String(x.name).slice(0, 120); if (['text', 'number', 'date'].includes(x.type)) c.type = x.type; } });
    D.saveCols(m.id, m.cols);
  }
  // identifier: { cols: [...], kind } or null; stored identifiers are recomputed
  if (key !== undefined && JSON.stringify(D.cleanKey(m, key)) !== JSON.stringify(m.key)) D.setKey(m.id, key);
  INS.clearCache(m.id); audit(req.user, 'table_edit', `${m.name}`); res.json(meta(m.id));
}));
app.delete('/api/tables/:id', auth('admin'), wrap((req, res) => { const m = getMeta(req.params.id); D.dropTable(m.id); INS.clearCache(m.id); audit(req.user, 'table_delete', `${m.name} (${m.rows} rows)`); res.json({ ok: 1 }); }));

app.post('/api/tables/:id/query', auth(), wrap((req, res) => {
  const m = getMeta(req.params.id); const { spec, offset = 0, limit = 100 } = req.body || {};
  const w = compileWhere(m, spec);
  const total = db.prepare(`select count(*) n from ${V(m.id)} where ${w.sql}`).get(...w.params).n;
  const rows = db.prepare(`select _id, _nin, ${m.cols.map(c => c.c).join(',')} from ${V(m.id)} where ${w.sql} order by ${orderBy(m, spec)} limit ? offset ?`).all(...w.params, Math.min(1000, limit), Math.max(0, offset));
  res.json({ total, rows });
}));
app.get('/api/tables/:id/distinct', auth(), wrap((req, res) => {
  const m = getMeta(req.params.id); const c = m.cols.find(x => x.c === req.query.c); if (!c) throw new Error('bad_column');
  res.json(db.prepare(`select ${c.c} v, count(*) n from ${V(m.id)} where trim(${c.c})<>'' group by ${c.c} order by n desc limit 60`).all());
}));
app.get('/api/tables/:id/insights', auth(), wrap((req, res) => res.json(INS.analyse(getMeta(req.params.id)))));
app.get('/api/tables/:id/suspects', auth(), wrap((req, res) => res.json(INS.suspectRows(getMeta(req.params.id)))));
app.get('/api/tables/:id/variants', auth(), wrap((req, res) => res.json(INS.variantRows(getMeta(req.params.id), req.query.c))));

/* ---------- row editing ---------- */
function rowValues(m, values) { const out = {}; for (const c of m.cols) if (values && values[c.c] !== undefined) out[c.c] = String(values[c.c] ?? '').slice(0, 2000); return out; }
app.post('/api/tables/:id/rows', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const v = rowValues(m, req.body.values); const ks = Object.keys(v);
  const info = db.prepare(`insert into ${T(m.id)} (_nin${ks.map(k => ',' + k).join('')}) values (?${ks.map(() => ',?').join('')})`).run(D.keyOf(m, v), ...ks.map(k => v[k]));
  D.refreshCount(m.id); INS.clearCache(m.id); audit(req.user, 'row_add', `${m.name} #${info.lastInsertRowid}`); res.json({ id: Number(info.lastInsertRowid) });
}));
app.put('/api/tables/:id/rows/:rid', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const v = rowValues(m, req.body.values); const ks = Object.keys(v); if (!ks.length) return res.json({ ok: 1 });
  const before = db.prepare(`select * from ${V(m.id)} where _id=?`).get(Number(req.params.rid)); if (!before) throw new Error('not_found');
  db.prepare(`update ${T(m.id)} set ${ks.map(k => k + '=?').join(',')} where _id=?`).run(...ks.map(k => v[k]), Number(req.params.rid));
  rekey(m, [before._id]);
  const changed = ks.filter(k => String(before[k] ?? '') !== v[k]);
  if (changed.length) { const bt = D.beginBatch(m.id, req.user, 'row', `Ligne #${before._id}`); changed.forEach(k => D.saveOldRow(bt, before._id, k, before[k])); D.endBatch(bt); }
  const changes = changed.map(k => `${m.cols.find(c => c.c === k).name}: "${before[k] ?? ''}" → "${v[k]}"`);
  db.prepare('update tables_meta set updated_at=? where id=?').run(now(), m.id); INS.clearCache(m.id);
  if (changes.length) audit(req.user, 'row_edit', `${m.name} #${req.params.rid}: ${changes.join('; ')}`); res.json({ ok: 1 });
}));
app.delete('/api/tables/:id/rows/:rid', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const r = db.prepare(`select * from ${V(m.id)} where _id=?`).get(Number(req.params.rid)); if (!r) throw new Error('not_found');
  const tr = D.softDelete(m.id, '_id=?', [r._id], req.user, `Ligne #${r._id}${m.key ? ' · ' + keyLabel(m, r) : ''}`); INS.clearCache(m.id);
  audit(req.user, 'row_delete', `${m.name} #${r._id} → corbeille ${tr.trashId}`); res.json({ ok: 1, trash: tr.trashId });
}));
app.post('/api/tables/:id/delete-rows', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const { spec, expect } = req.body || {};
  if (!spec || (!spec.q && !(spec.filters || []).length)) throw new Error('filter_required');
  const w = compileWhere(m, spec);
  const n = db.prepare(`select count(*) n from ${V(m.id)} where ${w.sql}`).get(...w.params).n;
  if (expect !== n) return res.json({ preview: n });
  const tr = D.softDelete(m.id, w.sql, w.params, req.user, `Suppression filtrée (${n} lignes)`); INS.clearCache(m.id);
  audit(req.user, 'rows_delete', `${m.name}: ${tr.n} rows → corbeille ${tr.trashId} (${JSON.stringify(spec)})`); res.json({ deleted: tr.n, trash: tr.trashId });
}));

/* ---------- import ---------- */
const jobs = new Map();
setInterval(() => { for (const [id, j] of jobs) if (now() - j.at > 30 * 60e3) { j.worker && j.worker.terminate(); if (!j.keepFile) fs.rm(j.file, () => {}); jobs.delete(id); } }, 60e3).unref();
// this organization's own file folder
const filesDir = () => { const d = path.join(D.orgDir(), 'files'); fs.mkdirSync(d, { recursive: true }); return d; };
const DATA_EXT = /\.(xlsx|xlsm|xlsb|xls|ods|csv|txt|dbf)$/i, LIB_EXT = /\.(xlsx|xlsm|xlsb|xls|ods|csv|txt|dbf|pdf|docx?|jpe?g|png)$/i;
// Stream the request body to dest, hashing it on the way. Rejects with too_big past the limit.
function receive(req, dest) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256'); let size = 0, aborted = false; const out = fs.createWriteStream(dest);
    req.on('data', d => { size += d.length; h.update(d); if (size > MAX_UPLOAD && !aborted) { aborted = true; req.unpipe(out); out.destroy(); fs.rm(dest, () => {}); reject(new Error('too_big')); req.destroy(); } });
    req.pipe(out); out.on('finish', () => { if (!aborted) resolve({ size, sha: h.digest('hex') }); }); out.on('error', reject);
  });
}
// Register a stored file in the library (identical content already stored = reuse it).
function addFile(user, f) {
  const same = db.prepare('select path from files where sha=? and size=? limit 1').get(f.sha, f.size);
  if (same && same.path !== f.path && fs.existsSync(same.path)) { fs.rm(f.path, () => {}); f.path = same.path; }
  return Number(db.prepare('insert into files(folder,name,size,sha,path,source,table_id,user_id,username,ts) values(?,?,?,?,?,?,?,?,?,?)')
    .run(String(f.folder || '').slice(0, 80), String(f.name).slice(0, 200), f.size, f.sha, f.path, f.source || 'library', f.table_id || null, user ? user.id : null, user ? user.username : 'system', now()).lastInsertRowid);
}
// Parse a stored file in the background; the job keeps the file (it belongs to the library).
function startJob(user, filePath, fname, fileId) {
  const id = crypto.randomBytes(12).toString('hex');
  const job = { id, user: user.id, org: ctx.store().org.id, file: filePath, keepFile: true, fileId, fname, status: 'parsing', progress: 0, at: now() };
  jobs.set(id, job);
  const w = new Worker(path.join(__dirname, 'import-worker.js'), { workerData: { path: filePath } });
  job.worker = w;
  w.on('message', msg => {
    if (msg.type === 'ready') {
      // suggest an identifier (column + how to compare) for each sheet
      msg.sheets.forEach(sh => {
        const head = (sh.preview[0] || []).map(String), rows = sh.preview.slice(1);
        sh.kinds = head.map((h, i) => U.guessKind(h, rows.map(r => r[i])));
        const i = U.guessKeyCol(head, rows); sh.suggestKey = i >= 0 ? { idx: [i], kind: sh.kinds[i] } : null;
      });
      job.status = 'ready'; job.sheets = msg.sheets;
    }
    if (msg.type === 'error') { job.status = 'error'; job.error = msg.error; }
  });
  w.on('error', e => { job.status = 'error'; job.error = e.message; });
  return id;
}
app.post('/api/import/upload', auth('agent'), wrap(async (req, res) => {
  const fname = decodeURIComponent(req.get('x-filename') || 'fichier');
  if (!DATA_EXT.test(fname)) throw new Error('bad_type');
  P.checkQuota(req.org.id, { addBytes: Number(req.get('content-length') || 0) });
  const dest = path.join(filesDir(), crypto.randomBytes(12).toString('hex'));
  const r = await receive(req, dest); P.addBytes(req.org.id, r.size);
  const fid = addFile(req.user, { folder: 'Imports', name: fname, size: r.size, sha: r.sha, path: dest, source: 'import' });
  const f = db.prepare('select path from files where id=?').get(fid);
  res.json({ job: startJob(req.user, f.path, fname, fid), size: r.size, file: fid });
}));
app.get('/api/jobs/:id', auth(), (req, res) => {
  const j = jobs.get(req.params.id); if (!j || j.user !== req.user.id || j.org !== req.org.id) return res.status(404).json({ error: 'not_found' });
  res.json({ status: j.status, progress: j.progress, sheets: j.status === 'ready' ? j.sheets : undefined, error: j.error, tableId: j.tableId, rows: j.rows, fname: j.fname });
});
const RXD = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/;
const p2 = n => String(n).padStart(2, '0');
// "03/25/1970" (month first) -> "25/03/1970"
const mdyToDmy = v => { const m = RXD.exec(String(v).trim()); if (!m) return v; let y = +m[3]; if (y < 100) y += y > 30 ? 1900 : 2000; return `${p2(m[2])}/${p2(m[1])}/${y}`; };
const headNames = header => { const seen = {}; return header.map((h, i) => { const n = String(h || '').trim() || `Colonne ${i + 1}`; seen[n] = (seen[n] || 0) + 1; return seen[n] > 1 ? `${n} (${seen[n]})` : n; }); };

app.post('/api/import/commit', auth('agent'), wrap((req, res) => {
  // key: { idx: [file column positions], kind } for a new table, or null for no identifier
  const { job: jid, sheet, name, key, mode = 'new', target, mapping, dateOrder = {} } = req.body || {};
  const j = jobs.get(jid); if (!j || j.user !== req.user.id || j.org !== req.org.id || j.status !== 'ready') throw new Error('job_not_ready');
  const sh = (j.sheets || []).find(x => x.name === sheet); if (!sh) throw new Error('bad_sheet');
  if (!['new', 'append', 'replace'].includes(mode)) throw new Error('bad_mode');
  const header = sh.preview[0] || [];
  let tm = null;
  // Adding to an existing table: every column of the file must be mapped on purpose (existing / new / ignore)
  if (mode !== 'new') {
    tm = getMeta(target);
    if (!Array.isArray(mapping) || mapping.length !== header.length) throw new Error('mapping_required');
    if (mapping.some(x => !(x === 'new' || x === 'skip' || tm.cols.some(c => c.c === x)))) throw new Error('mapping_required');
    const used = mapping.filter(x => x !== 'new' && x !== 'skip'); if (new Set(used).size !== used.length) throw new Error('mapping_duplicate');
    if (tm.key && tm.key.cols.some(c => !mapping.includes(c))) throw new Error('mapping_no_key');
  }
  P.checkQuota(req.org.id, { addRows: sh.approxRows || 0 });
  const mdy = Object.keys(dateOrder).filter(k => dateOrder[k] === 'mdy').map(Number).filter(i => i >= 0 && i < header.length);
  const imp = Number(db.prepare('insert into imports(table_id,ts,user_id,username,file,mode,status) values(?,?,?,?,?,?,?)')
    .run(tm ? tm.id : null, now(), req.user.id, req.user.username, j.fname, mode, 'running').lastInsertRowid);
  j.status = 'importing'; j.progress = 0; j.rows = 0; j.at = now(); j.importId = imp;
  let tid = tm ? tm.id : null, cs = null, chunks = 0;
  const w = j.worker;
  const inOrg = ctx.capture(); // worker messages arrive later: run them in this organization's database

  // Anything goes wrong before the end: remove what this import added, leave the table as it was.
  const failImport = reason => {
    if (j.status !== 'importing') return;
    j.status = 'error'; j.error = reason;
    try {
      if (mode === 'new' && tid) D.dropTable(tid);
      else if (tid) { db.prepare(`delete from ${T(tid)} where _imp=?`).run(imp); D.refreshCount(tid); INS.clearCache(tid); }
    } catch (e) { console.error('rollback failed', e); }
    db.prepare("update imports set status='failed', table_id=? where id=?").run(mode === 'new' ? null : tid, imp);
    audit(req.user, 'import_failed', `${j.fname}: ${reason} (nothing changed)`);
    try { w.terminate(); } catch (e) { /* already stopped */ } if (!j.keepFile) fs.rm(j.file, () => {});
  };
  w.removeAllListeners('message'); w.removeAllListeners('exit');
  w.on('exit', inOrg(() => failImport('worker_stopped')));
  w.on('message', inOrg(msg => {
    if (j.status !== 'importing') return;
    try {
      if (msg.type === 'chunk') {
        if (!cs) {
          const head = headNames(msg.header);
          if (mode !== 'new') {
            cs = mapping.map((x, i) => x === 'skip' ? null : x === 'new' ? D.addColumn(tid, head[i], 'text').c : x);
          } else {
            const types = head.map((h, i) => mdy.includes(i) ? 'date' : U.guessType(h, msg.rows.map(r => r[i])));
            const kidx = key && Array.isArray(key.idx) ? key.idx.map(Number).filter(i => i >= 0 && i < head.length) : [];
            const kspec = kidx.length ? { idx: kidx, kind: key.kind } : null;
            tid = D.createTable(String(name || j.fname).slice(0, 120), j.fname, head.map((h, i) => ({ name: h, type: kidx.length === 1 && kidx[0] === i ? 'text' : types[i] })), kspec, req.user.id);
            const m = meta(tid); cs = m.cols.map(c => c.c);
            db.prepare('update imports set table_id=? where id=?').run(tid, imp);
          }
        }
        if (mdy.length) msg.rows.forEach(r => mdy.forEach(i => { if (r[i]) r[i] = mdyToDmy(r[i]); }));
        if (msg.rows.length) D.insertRows(tid, cs, msg.rows, imp);
        j.rows += msg.rows.length; j.progress = msg.progress; j.at = now(); chunks++;
        if (process.env.SAHL_TEST_CRASH_AFTER && chunks >= Number(process.env.SAHL_TEST_CRASH_AFTER)) w.terminate(); // test hook: simulate a crash mid-file
      } else if (msg.type === 'end') {
        let trash = null;
        // Replace: the old rows go to the trash only now that the whole new file is in.
        if (mode === 'replace') trash = D.softDelete(tid, '(_imp is null or _imp<>?)', [imp], req.user, `Remplacé par l'import « ${j.fname} »`).trashId;
        const n = D.refreshCount(tid); INS.clearCache(tid);
        db.prepare("update imports set status='done', rows=?, trash_id=? where id=?").run(j.rows, trash, imp);
        if (j.fileId) db.prepare('update files set table_id=? where id=?').run(tid, j.fileId);
        j.status = 'done'; j.progress = 1; j.tableId = tid; w.removeAllListeners('exit'); w.terminate(); if (!j.keepFile) fs.rm(j.file, () => {});
        audit(req.user, 'import', `${j.fname} → ${meta(tid).name} (${mode}, ${j.rows} rows, total ${n})`);
      } else if (msg.type === 'error') failImport(msg.error);
    } catch (e) { failImport(e.message); }
  }));
  w.postMessage({ type: 'rows', sheet });
  res.json({ ok: 1, importId: imp });
}));

app.get('/api/imports', auth(), (req, res) => res.json(db.prepare(`select i.*, t.name table_name from imports i left join tables_meta t on t.id=i.table_id
  where (? is null or i.table_id=?) order by i.id desc limit 100`).all(req.query.table ?? null, req.query.table ?? null)));
app.post('/api/imports/:id/undo', auth('agent'), wrap((req, res) => {
  const im = db.prepare('select * from imports where id=?').get(Number(req.params.id));
  if (!im || im.status !== 'done') throw new Error('cannot_undo');
  const m = getMeta(im.table_id);
  const tr = D.softDelete(m.id, '_imp=?', [im.id], req.user, `Import annulé « ${im.file} »`);
  if (im.trash_id && db.prepare('select 1 from trash where id=?').get(im.trash_id)) D.restoreTrash(im.trash_id);
  db.prepare("update imports set status='undone' where id=?").run(im.id); D.refreshCount(m.id); INS.clearCache(m.id);
  audit(req.user, 'import_undo', `${im.file} → ${m.name}: ${tr.n} rows to trash${im.trash_id ? ', previous rows restored' : ''}`);
  res.json({ removed: tr.n, restored: !!im.trash_id });
}));

/* ---------- trash ---------- */
app.get('/api/trash', auth(), (req, res) => res.json(db.prepare('select tr.*, t.name table_name from trash tr left join tables_meta t on t.id=tr.table_id order by tr.id desc limit 300').all()));
app.get('/api/trash/:id/rows', auth(), wrap((req, res) => {
  const tr = db.prepare('select * from trash where id=?').get(Number(req.params.id)); if (!tr) throw new Error('not_found');
  const m = getMeta(tr.table_id);
  res.json({ cols: m.cols, key_c: m.key_c, rows: db.prepare(`select _id, ${m.cols.map(c => c.c).join(',')} from ${T(m.id)} where _del=? limit 200`).all(tr.id) });
}));
app.post('/api/trash/:id/restore', auth('agent'), wrap((req, res) => {
  const r = D.restoreTrash(req.params.id); INS.clearCache(r.table_id);
  audit(req.user, 'trash_restore', `${meta(r.table_id).name}: ${r.n} rows restored`); res.json(r);
}));
app.delete('/api/trash/:id', auth('admin'), wrap((req, res) => {
  const t = D.purgeTrash(req.params.id); audit(req.user, 'trash_purge', `${t.reason} (${t.n} rows) deleted for good`); res.json({ ok: 1 });
}));

/* ---------- cross-matching ---------- */
// match: { a: [cols of A], b: [cols of B], kind } to choose the columns for this comparison; default = each table's identifier.
function crossSetup(a, b, match) {
  const A = getMeta(a), B = getMeta(b);
  let mk;
  if (match && Array.isArray(match.a) && Array.isArray(match.b) && match.a.length) {
    const ca = match.a.filter(c => A.cols.some(x => x.c === c)).slice(0, 5), cb = match.b.filter(c => B.cols.some(x => x.c === c)).slice(0, 5);
    if (!ca.length || ca.length !== cb.length) throw new Error('match_columns');
    mk = { a: ca, b: cb, kind: U.KEY_KINDS.includes(match.kind) ? match.kind : 'text', custom: true };
  } else {
    if (!A.key || !B.key) throw new Error('no_key');
    if (A.key.cols.length !== B.key.cols.length) throw new Error('match_columns');
    // same identifier type on both sides: use the stored (indexed) identifiers; otherwise recompute both the same way
    mk = { a: A.key.cols, b: B.key.cols, kind: A.key.kind, custom: A.key.kind !== B.key.kind };
  }
  const single = mk.a.length === 1;
  const hide = { a: single ? mk.a : [], b: single ? mk.b : [] };
  const clash = new Set(A.cols.map(c => U.fold(c.name)).filter(n => B.cols.some(c => U.fold(c.name) === n)));
  const lab = (c, tag) => clash.has(U.fold(c.name)) ? `${c.name} [${tag}]` : c.name;
  const colsA = A.cols.filter(c => !hide.a.includes(c.c)).map(c => ({ k: 'a_' + c.c, name: lab(c, A.name), src: 'a', c: c.c }));
  const colsB = B.cols.filter(c => !hide.b.includes(c.c)).map(c => ({ k: 'b_' + c.c, name: lab(c, B.name), src: 'b', c: c.c }));
  // pairs to compare for "different information": same title or same meaning, matching columns excluded
  const pairs = [];
  A.cols.forEach(ca => {
    if (mk.a.includes(ca.c)) return;
    const cb = B.cols.find(x => !mk.b.includes(x.c) && (U.fold(x.name) === U.fold(ca.name) || (U.concept(ca.name) && U.concept(ca.name) === U.concept(x.name))));
    if (cb) pairs.push({ a: ca.c, b: cb.c, name: ca.name, date: U.concept(ca.name) === 'dob' || ca.type === 'date' });
  });
  const keyName = mk.a.map(c => A.cols.find(x => x.c === c).name).join(' + ');
  const keyNameB = mk.b.map(c => B.cols.find(x => x.c === c).name).join(' + ');
  return { A, B, colsA, colsB, pairs, mk, single, keyName, keyNameB };
}
// Run fn with keys ready: custom matches get temporary indexed key tables for this request only.
function withKeys(x, fn) {
  if (!x.mk.custom) return fn();
  const ka = `skey('${x.mk.kind}'${x.mk.a.map(c => ', ' + c).join('')})`, kb = `skey('${x.mk.kind}'${x.mk.b.map(c => ', ' + c).join('')})`;
  db.exec('drop table if exists temp.ka; drop table if exists temp.kb; create temp table ka(_id integer primary key, k text); create temp table kb(_id integer primary key, k text);');
  try {
    db.exec(`insert into temp.ka select _id, ${ka} from ${V(x.A.id)}; insert into temp.kb select _id, ${kb} from ${V(x.B.id)};
      create index temp.ka_k on ka(k); create index temp.kb_k on kb(k);`);
    return fn();
  } finally { db.exec('drop table if exists temp.ka; drop table if exists temp.kb;'); }
}
function crossSql(x, mode, spec) {
  const { A, B, colsA, colsB, pairs, mk } = x;
  const c = mk.custom;
  const fromA = c ? `${V(A.id)} a join temp.ka ka on ka._id=a._id` : `${V(A.id)} a`, kA = c ? 'ka.k' : 'a._nin';
  const fromB = c ? `${V(B.id)} b join temp.kb kb on kb._id=b._id` : `${V(B.id)} b`, kB = c ? 'kb.k' : 'b._nin';
  const firstB = c ? `(select k, min(_id) mid from temp.kb where k<>'' group by k)` : `(select _nin k, min(_id) mid from ${V(B.id)} where _nin<>'' group by _nin)`;
  const inB = c ? `select 1 from temp.kb x where x.k=${kA}` : `select 1 from ${V(B.id)} x where x._nin=${kA}`;
  const inA = c ? `select 1 from temp.ka x where x.k=${kB}` : `select 1 from ${V(A.id)} x where x._nin=${kB}`;
  const selA = colsA.map(z => `a.${z.c} as ${z.k}`).join(','), selB = colsB.map(z => `b.${z.c} as ${z.k}`).join(',');
  const diff = pairs.map(p => p.date ? `(d8(a.${p.a})<>'' and d8(b.${p.b})<>'' and d8(a.${p.a})<>d8(b.${p.b}))` : `(fold(a.${p.a})<>'' and fold(b.${p.b})<>'' and fold(a.${p.a})<>fold(b.${p.b}))`);
  let from, cols, side;
  if (mode === 'onlyB') { side = B; cols = colsB; from = `from ${fromB} where coalesce(${kB},'')<>'' and not exists (${inA})`; }
  else if (mode === 'onlyA') { side = A; cols = colsA; from = `from ${fromA} where coalesce(${kA},'')<>'' and not exists (${inB})`; }
  else {
    side = A; cols = [...colsA, ...colsB];
    from = `from ${fromA} join ${firstB} bb on bb.k=${kA} join ${V(B.id)} b on b._id=bb.mid where coalesce(${kA},'')<>''`;
    if (mode === 'conflicts') from += diff.length ? ` and (${diff.join(' or ')})` : ' and 0';
  }
  const alias = side === B ? 'b' : 'a';
  const w = compileWhere(side, spec, alias);
  // first column: the identifier value as written (single-column match)
  const idSel = x.single ? `${alias}.${(side === B ? mk.b : mk.a)[0]} as id` : null;
  const sel = [idSel, mode === 'onlyB' ? selB : mode === 'onlyA' ? selA : [selA, selB].filter(Boolean).join(',')].filter(Boolean).join(', ');
  return { sql: `${from} and ${w.sql}`, params: w.params, sel, cols: x.single ? [{ k: 'id', name: side === B ? x.keyNameB : x.keyName }, ...cols] : cols, order: orderBy(side, spec, alias) };
}
const conflictsOf = (x, r) => x.pairs.filter(p => { const va = r['a_' + p.a], vb = r['b_' + p.b]; return p.date ? (U.d8(va) && U.d8(vb) && U.d8(va) !== U.d8(vb)) : (U.fold(va) && U.fold(vb) && U.fold(va) !== U.fold(vb)); }).flatMap(p => ['a_' + p.a, 'b_' + p.b]);
app.post('/api/cross', auth(), wrap((req, res) => {
  const { a, b, mode = 'both', spec, offset = 0, limit = 100, match } = req.body || {};
  const x = crossSetup(a, b, match);
  res.json(withKeys(x, () => {
    const q = crossSql(x, mode, spec);
    const count = m => { const s2 = crossSql(x, m, null); return db.prepare(`select count(*) n ${s2.sql}`).get(...s2.params).n; };
    const counts = { both: count('both'), onlyA: count('onlyA'), onlyB: count('onlyB'), conflicts: count('conflicts') };
    const total = db.prepare(`select count(*) n ${q.sql}`).get(...q.params).n;
    const rows = db.prepare(`select ${q.sel} ${q.sql} order by ${q.order} limit ? offset ?`).all(...q.params, Math.min(1000, limit), Math.max(0, offset));
    if (mode === 'both' || mode === 'conflicts') rows.forEach(r => { r._conf = conflictsOf(x, r); });
    const empty = (tid, kt) => x.mk.custom ? db.prepare(`select count(*) n from temp.${kt} where coalesce(k,'')=''`).get().n : db.prepare(`select count(*) n from ${V(tid)} where coalesce(_nin,'')=''`).get().n;
    return { counts, total, rows, cols: q.cols, pairs: x.pairs.map(p => p.name), names: [x.A.name, x.B.name], keyNames: [x.keyName, x.keyNameB], kind: x.mk.kind,
      emptyKey: [empty(x.A.id, 'ka'), empty(x.B.id, 'kb')] };
  }));
}));
app.post('/api/cross/save', auth('agent'), wrap((req, res) => {
  const { a, b, mode = 'both', spec, name, match } = req.body || {};
  const x = crossSetup(a, b, match);
  const out = withKeys(x, () => {
    const q = crossSql(x, mode, spec);
    const typeOf = c => c.k === 'id' ? 'text' : (c.src === 'a' ? x.A : x.B).cols.find(y => y.c === c.c).type;
    // the new table keeps the identifier: the id column (single match) or the matched columns (several)
    const keyIdx = x.single ? [0] : (mode === 'onlyB' ? x.mk.b.map(c => 'b_' + c) : x.mk.a.map(c => 'a_' + c)).map(k => q.cols.findIndex(z => z.k === k)).filter(i => i >= 0);
    const tid = D.createTable(String(name || 'Croisement').slice(0, 120), `${x.A.name} × ${x.B.name}`, q.cols.map(c => ({ name: c.name, type: typeOf(c) })), keyIdx.length ? { idx: keyIdx, kind: x.mk.kind } : null, req.user.id);
    const m = meta(tid);
    db.prepare(`insert into ${T(tid)} (${m.cols.map(c => c.c).join(',')}) select ${q.cols.map(c => c.k).join(',')} from (select ${q.sel} ${q.sql})`).run(...q.params);
    rekey(m); return { tid, m };
  });
  const n = D.refreshCount(out.tid); audit(req.user, 'cross_save', `${x.A.name} × ${x.B.name} (${mode}) → ${out.m.name}, ${n} rows`); res.json({ id: out.tid, rows: n });
}));

/* ---------- cleaning & merging ---------- */
const CLEAN = {
  trim: c => `trim(replace(replace(${c},'  ',' '),'  ',' '))`,
  upper: c => `upper(${c})`, lower: c => `lower(${c})`,
  fix_nin: c => `nin(${c})`,
  fix_dates: c => `case when d8(${c})<>'' then substr(d8(${c}),7,2)||'/'||substr(d8(${c}),5,2)||'/'||substr(d8(${c}),1,4) else ${c} end`,
};
app.post('/api/tables/:id/clean', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const { op, cols = [], from, to, dry } = req.body || {};
  const cs = cols.filter(c => m.cols.some(x => x.c === c)); const v = V(m.id), t = T(m.id);
  const names = cs.map(c => m.cols.find(x => x.c === c).name).join(', ');
  let n = 0, trash = null, batch = null;
  const jb = () => batch || (batch = D.beginBatch(m.id, req.user, 'clean', `Nettoyage : ${op}${names ? ' · ' + names : ''}`));
  if (op === 'dedupe' || op === 'dedupe_full') {
    // removed copies go to the trash, never deleted for good
    let w;
    if (op === 'dedupe') { if (!m.key) throw new Error('no_key'); w = `_nin<>'' and _id not in (select min(_id) from ${v} where _nin<>'' group by _nin)`; }
    else w = `_id not in (select min(_id) from ${v} group by ${m.cols.map(c => `coalesce(${c.c},'')`).join("||'\u0001'||")})`;
    n = db.prepare(`select count(*) n from ${v} where ${w}`).get().n;
    if (!dry && n) { const tr = D.softDelete(m.id, w, [], req.user, op === 'dedupe' ? 'Doublons d’identifiant supprimés' : 'Lignes identiques supprimées'); trash = tr.trashId; n = tr.n; }
  } else if (op === 'replace' || op === 'fill_empty') {
    if (!cs.length) throw new Error('choose_column');
    for (const c of cs) {
      const w = op === 'fill_empty' ? `(${c} is null or trim(${c})='')` : `fold(${c}) = ?`; const p = op === 'fill_empty' ? [] : [U.fold(from)];
      n += db.prepare(`select count(*) n from ${v} where ${w}`).get(...p).n;
      if (!dry) { D.saveOld(jb(), m.id, c, w, p); db.prepare(`update ${t} set ${c}=? where _del is null and ${w}`).run(String(to ?? ''), ...p); }
    }
  } else if (CLEAN[op]) {
    if (!cs.length) throw new Error('choose_column');
    for (const c of cs) {
      const e = CLEAN[op](c);
      n += db.prepare(`select count(*) n from ${v} where coalesce(${c},'') <> coalesce(${e},'')`).get().n;
      if (!dry) { D.saveOld(jb(), m.id, c, `coalesce(${c},'') <> coalesce(${e},'')`, []); db.exec(`update ${t} set ${c}=${e} where _del is null and coalesce(${c},'') <> coalesce(${e},'')`); }
    }
  } else throw new Error('bad_op');
  if (batch) D.endBatch(batch);
  if (!dry) { rekey(m); D.refreshCount(m.id); INS.clearCache(m.id); audit(req.user, 'clean', `${m.name}: ${op} ${names} → ${n} rows${trash ? ' → corbeille ' + trash : ''}`); }
  res.json({ n, trash, batch });
}));
app.post('/api/merge', auth('agent'), wrap((req, res) => {
  const { ids, name } = req.body || {}; if (!Array.isArray(ids) || ids.length < 2) throw new Error('choose_tables');
  const ms = ids.map(getMeta);
  const names = []; ms.forEach(m => m.cols.forEach(c => { if (!names.some(n => U.fold(n.name) === U.fold(c.name))) names.push({ name: c.name, type: c.type }); }));
  // identifier of the first table, found by column name in the merged table
  const k0 = ms[0].key, kIdx = k0 ? k0.cols.map(c => names.findIndex(n => U.fold(n.name) === U.fold(ms[0].cols.find(x => x.c === c).name))) : [];
  const tid = D.createTable(String(name || 'Fusion').slice(0, 120), ms.map(m => m.name).join(' + '), [...names, { name: 'Source', type: 'text' }], k0 && kIdx.every(i => i >= 0) ? { idx: kIdx, kind: k0.kind } : null, req.user.id);
  const T2 = meta(tid);
  for (const m of ms) {
    const tgt = [], src = [];
    names.forEach((n, i) => { const c = m.cols.find(x => U.fold(x.name) === U.fold(n.name)); if (c) { tgt.push(T2.cols[i].c); src.push(c.c); } });
    db.prepare(`insert into ${T(tid)} (${tgt.join(',')}, ${T2.cols[T2.cols.length - 1].c}) select ${src.join(',')}, ? from ${V(m.id)}`).run(m.name);
  }
  rekey(T2);
  const n = D.refreshCount(tid); audit(req.user, 'merge', `${ms.map(m => m.name).join(' + ')} → ${T2.name} (${n} rows)`); res.json({ id: tid, rows: n });
}));

/* ---------- global search: an identifier or a name across every table ---------- */
app.get('/api/person', auth(), wrap((req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 3) throw new Error('search_short');
  const hasLetters = /\p{L}/u.test(q) && !/^\S+@\S+$/.test(q), fq = U.fold(q);
  const results = []; let idHits = 0; const ids = new Set();
  for (const m of allMeta()) {
    const concepts = Object.fromEntries(m.cols.map(c => [c.c, U.concept(c.name)]).filter(x => x[1]));
    const base = { id: m.id, name: m.name, key_c: m.key_c, key: m.key, cols: m.cols, concepts, rows: [], searched: true };
    const sel = `select _id, _nin, ${m.cols.map(c => c.c).join(',')} from ${V(m.id)}`;
    let rows = [];
    // 1. by identifier, normalized the way this table compares it
    if (m.key && m.key.cols.length === 1) {
      const k = U.keyPart(m.key.kind, q);
      if (k) {
        rows = db.prepare(`${sel} where _nin=? limit 50`).all(k);
        if (!rows.length && /^\d{6,}$/.test(k) && ['nin', 'digits', 'phone'].includes(m.key.kind)) rows = db.prepare(`${sel} where _nin like ? escape '\\' limit 50`).all(D.likeEsc(k) + '%');
      }
      if (rows.length) { idHits++; rows.forEach(r => ids.add(r._nin)); }
    }
    // 2. by name (Nom/Prénom columns)
    if (!rows.length && hasLetters) {
      const nom = m.cols.find(c => concepts[c.c] === 'nom'), pre = m.cols.find(c => concepts[c.c] === 'prenom');
      if (nom || pre) {
        const parts = nom && pre ? [`fold(${nom.c})||fold(${pre.c}) like ?`, `fold(${pre.c})||fold(${nom.c}) like ?`] : [`fold(${(nom || pre).c}) like ?`];
        rows = db.prepare(`${sel} where ${parts.join(' or ')} limit 50`).all(...parts.map(() => '%' + D.likeEsc(fq) + '%'));
      }
    }
    // 3. still nothing: look in every column
    if (!rows.length && q.length >= 3) { const w = compileWhere(m, { q }); rows = db.prepare(`${sel} where ${w.sql} limit 50`).all(...w.params); }
    results.push({ ...base, rows });
  }
  audit(req.user, 'person_search', `« ${q.slice(0, 6)}${q.length > 6 ? '…' : ''} »`);
  res.json({ q, kind: idHits ? 'id' : 'text', id: ids.size === 1 ? [...ids][0] : null, results });
}));

/* ---------- backups (in-app, nightly) & retention ---------- */
const bkDir = () => { const d = path.join(D.orgDir(), 'backups'); fs.mkdirSync(d, { recursive: true }); return d; };
const BK_KEEP = Number(process.env.BACKUP_KEEP || 30);
function runBackup(user) {
  const d = new Date(), name = `sahl-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.db`;
  db.exec(`vacuum into '${path.join(bkDir(), name).replace(/'/g, "''")}'`);
  fs.readdirSync(bkDir()).filter(f => /^sahl-[\d-]+\.db$/.test(f)).sort().reverse().slice(BK_KEEP).forEach(f => fs.rmSync(path.join(bkDir(), f)));
  D.setting('last_backup', now()); audit(user, 'backup', name);
  return name;
}
// Every organization: nightly backup, purge of old trash and deleted files. Plus a copy of the platform database.
function nightly() {
  for (const id of P.orgIds()) {
    try {
      P.withOrg(id, () => {
        const last = Number(D.setting('last_backup') || 0);
        if (now() - last > 23 * 3600e3 && (new Date().getHours() >= 1 || !last)) runBackup(null);
        purgeFiles();
        const purged = D.purgeOldTrash(); if (purged) audit(null, 'trash_auto_purge', `${purged} items older than ${process.env.TRASH_DAYS || 30} days`);
      });
    } catch (e) { console.error(`nightly task failed for organization ${id}`, e); }
  }
  try {
    const d = path.join(D.DATA_DIR, 'platform-backups'); fs.mkdirSync(d, { recursive: true });
    const name = `platform-${new Date().toISOString().slice(0, 10)}.db`;
    if (!fs.existsSync(path.join(d, name))) { P.pdb.exec(`vacuum into '${path.join(d, name).replace(/'/g, "''")}'`); fs.readdirSync(d).sort().reverse().slice(Number(process.env.BACKUP_KEEP || 30)).forEach(f => fs.rmSync(path.join(d, f))); }
  } catch (e) { console.error('platform backup failed', e); }
}
setTimeout(nightly, 60e3).unref(); setInterval(nightly, 15 * 60e3).unref();
app.get('/api/backups', auth('admin'), (req, res) => {
  const list = fs.readdirSync(bkDir()).filter(f => /^sahl-[\d-]+\.db$/.test(f)).sort().reverse().map(f => { const st = fs.statSync(path.join(bkDir(), f)); return { name: f, size: st.size, ts: st.mtimeMs }; });
  res.json({ last: Number(D.setting('last_backup') || 0), list, keep: BK_KEEP });
});
app.post('/api/backups', auth('admin'), wrap((req, res) => res.json({ name: runBackup(req.user) })));
app.get('/api/backups/:name', auth('admin'), (req, res) => {
  const f = String(req.params.name); if (!/^sahl-[\d-]+\.db$/.test(f) || !fs.existsSync(path.join(bkDir(), f))) return res.status(404).json({ error: 'not_found' });
  audit(req.user, 'backup_download', f); res.download(path.join(bkDir(), f));
});
app.post('/api/audit/purge', auth('admin'), wrap((req, res) => {
  const months = Math.max(6, Number((req.body || {}).months) || 24);
  const n = Number(db.prepare('delete from audit where ts<?').run(now() - months * 30.4 * 86400e3).changes);
  audit(req.user, 'audit_purge', `${n} entries older than ${months} months`); res.json({ n });
}));

/* ---------- file library ---------- */
const getFile = id => { const f = db.prepare('select * from files where id=?').get(Number(id)); if (!f) throw new Error('not_found'); return f; };
app.get('/api/files', auth(), (req, res) => {
  const del = req.query.deleted === '1';
  const files = db.prepare(`select f.id,f.folder,f.name,f.size,f.source,f.table_id,f.username,f.ts,f.deleted_at,t.name table_name from files f left join tables_meta t on t.id=f.table_id
    where ${del ? 'f.deleted_at is not null' : 'f.deleted_at is null'} order by f.ts desc limit 2000`).all();
  const folders = db.prepare("select folder, count(*) n from files where deleted_at is null group by folder order by folder").all();
  res.json({ files, folders });
});
app.post('/api/files/upload', auth('agent'), wrap(async (req, res) => {
  const fname = decodeURIComponent(req.get('x-filename') || 'fichier'), folder = decodeURIComponent(req.get('x-folder') || '');
  if (!LIB_EXT.test(fname)) throw new Error('bad_type');
  P.checkQuota(req.org.id, { addBytes: Number(req.get('content-length') || 0) });
  const dest = path.join(filesDir(), crypto.randomBytes(12).toString('hex'));
  const r = await receive(req, dest); P.addBytes(req.org.id, r.size);
  const id = addFile(req.user, { folder, name: fname, size: r.size, sha: r.sha, path: dest, source: 'library' });
  audit(req.user, 'file_upload', `${folder ? folder + '/' : ''}${fname}`); res.json({ id });
}));
app.get('/api/files/:id/download', auth(), wrap((req, res) => {
  const f = getFile(req.params.id); if (!fs.existsSync(f.path)) throw new Error('not_found');
  audit(req.user, 'file_download', f.name); res.download(f.path, f.name);
}));
app.put('/api/files/:id', auth('agent'), wrap((req, res) => {
  const f = getFile(req.params.id); const { name, folder } = req.body || {};
  let nn = name != null ? String(name).trim().slice(0, 200) : f.name;
  const ext = (f.name.match(/\.[^.]+$/) || [''])[0]; if (nn && ext && !nn.toLowerCase().endsWith(ext.toLowerCase())) nn += ext;
  db.prepare('update files set name=?, folder=? where id=?').run(nn || f.name, folder != null ? String(folder).trim().slice(0, 80) : f.folder, f.id);
  audit(req.user, 'file_edit', `${f.name} → ${folder != null ? folder + '/' : ''}${nn}`); res.json({ ok: 1 });
}));
app.delete('/api/files/:id', auth('agent'), wrap((req, res) => { const f = getFile(req.params.id); db.prepare('update files set deleted_at=? where id=?').run(now(), f.id); audit(req.user, 'file_delete', f.name); res.json({ ok: 1 }); }));
app.post('/api/files/:id/restore', auth('agent'), wrap((req, res) => { const f = getFile(req.params.id); db.prepare('update files set deleted_at=null where id=?').run(f.id); audit(req.user, 'file_restore', f.name); res.json({ ok: 1 }); }));
app.post('/api/files/:id/import', auth('agent'), wrap((req, res) => {
  const f = getFile(req.params.id); if (!DATA_EXT.test(f.name)) throw new Error('bad_type'); if (!fs.existsSync(f.path)) throw new Error('not_found');
  res.json({ job: startJob(req.user, f.path, f.name, f.id), size: f.size });
}));
function purgeFiles() {
  const old = db.prepare('select * from files where deleted_at is not null and deleted_at<?').all(now() - Number(process.env.TRASH_DAYS || 30) * 86400e3);
  for (const f of old) {
    db.prepare('delete from files where id=?').run(f.id);
    if (!db.prepare('select 1 from files where path=?').get(f.path)) fs.rm(f.path, () => {});
  }
  return old.length;
}

/* ---------- quick file tools (no table needed) ---------- */
function runTool(op, files, params) {
  return new Promise((resolve, reject) => {
    const w = new Worker(path.join(__dirname, 'tools-worker.js'), { workerData: { op, inputs: files.map(f => ({ path: f.path, name: f.name })), params, outDir: filesDir() } });
    const timer = setTimeout(() => { w.terminate(); reject(new Error('too_slow')); }, 10 * 60e3);
    w.on('message', m => { clearTimeout(timer); w.terminate(); m.ok ? resolve(m) : reject(new Error(m.error)); });
    w.on('error', e => { clearTimeout(timer); reject(e); });
  });
}
app.get('/api/files/:id/inspect', auth(), wrap(async (req, res) => {
  const f = getFile(req.params.id); if (!DATA_EXT.test(f.name)) throw new Error('bad_type');
  res.json((await runTool('inspect', [f], {})).sheets);
}));
app.post('/api/tools/run', auth('agent'), wrap(async (req, res) => {
  const { op, files: ids = [], params = {} } = req.body || {};
  if (!['convert', 'merge', 'split', 'columns', 'sort', 'dedupe'].includes(op)) throw new Error('bad_op');
  const files = ids.slice(0, 20).map(getFile); if (!files.length) throw new Error('choose_files');
  if (files.some(f => !DATA_EXT.test(f.name))) throw new Error('bad_type');
  const r = await runTool(op, files, params);
  const folder = String(params.folder || 'Résultats').slice(0, 80);
  const outputs = r.outputs.map(o => {
    const st = fs.statSync(o.path); const sha = crypto.createHash('sha256').update(fs.readFileSync(o.path)).digest('hex');
    return { id: addFile(req.user, { folder, name: o.name, size: st.size, sha, path: o.path, source: 'tool' }), name: o.name, rows: o.rows, format: o.format };
  });
  audit(req.user, 'tool', `${op}: ${files.map(f => f.name).join(' + ')} → ${outputs.map(o => o.name).join(', ')}`);
  res.json({ outputs, report: r.report });
}));

/* ---------- game workshop: cards played on a file or a table ---------- */
// A source is "f<id>" (library file) or "t<id>" (table).
function playSource(src, sheet) {
  const m = String(src || '').match(/^([ft])(\d+)$/); if (!m) throw new Error('choose_files');
  if (m[1] === 'f') { const f = getFile(m[2]); if (f.deleted_at || !DATA_EXT.test(f.name) || !fs.existsSync(f.path)) throw new Error('bad_type'); return { path: f.path, name: f.name, sheet }; }
  const t = getMeta(m[2]); return { table: t.id, cols: t.cols.map(c => ({ c: c.c, name: c.name })), name: t.name, db: path.join(D.orgDir(), 'sahl.db') };
}
function stepFiles(steps, acc = {}) {
  for (const s of steps || []) {
    if (!s) continue;
    if (s.id === 'custom') stepFiles(s.steps, acc);
    const f = s.p && s.p.file; if (f && !acc[f]) acc[f] = playSource(f);
  }
  return acc;
}
function runPlay(data) {
  return new Promise((resolve, reject) => {
    const w = new Worker(path.join(__dirname, 'play-worker.js'), { workerData: { ...data, outDir: filesDir() }, resourceLimits: { maxOldGenerationSizeMb: 3072 } });
    const timer = setTimeout(() => { w.terminate(); reject(new Error('too_slow')); }, 15 * 60e3);
    w.on('message', m => { clearTimeout(timer); w.terminate(); if (m.ok) resolve(m); else { const e = new Error(m.error); e.extra = { step: m.step, detail: m.detail }; reject(e); } });
    w.on('error', e => { clearTimeout(timer); reject(e); });
  });
}
app.get('/api/play/sample', auth(), wrap(async (req, res) => {
  const n = Math.max(10, Math.min(5000, Number(req.query.n) || 2000));
  res.json(await runPlay({ op: 'sample', source: playSource(req.query.src, req.query.sheet || undefined), n }));
}));
app.post('/api/play/run', auth('agent'), wrap(async (req, res) => {
  const { src, sheet, steps = [], format, name } = req.body || {};
  if (!Array.isArray(steps) || JSON.stringify(steps).length > 200000) throw new Error('bad_request');
  const source = playSource(src, sheet);
  P.checkQuota(req.org.id, {});
  let r;
  try { r = await runPlay({ op: 'run', source, files: stepFiles(steps), steps, format, name }); }
  catch (e) { if (e.extra) return res.status(400).json({ error: e.message, ...e.extra }); throw e; }
  const outputs = r.outputs.map(o => {
    const st = fs.statSync(o.path); const sha = crypto.createHash('sha256').update(fs.readFileSync(o.path)).digest('hex'); P.addBytes(req.org.id, st.size);
    return { id: addFile(req.user, { folder: 'Atelier', name: o.name, size: st.size, sha, path: o.path, source: 'play' }), name: o.name, rows: o.rows, format: o.format };
  });
  audit(req.user, 'play', `${source.name}: ${steps.length} carte(s) → ${outputs.map(o => o.name).join(', ')}`);
  res.json({ outputs, rowsIn: r.rowsIn, rowsOut: r.rowsOut, cols: r.cols, log: r.log });
}));
// custom cards = saved combos, shared by everyone in the organization
const cardOut = c => ({ ...c, steps: JSON.parse(c.steps) });
app.get('/api/cards', auth(), (req, res) => res.json(db.prepare('select * from cards order by uses desc, id desc').all().map(cardOut)));
function cardBody(b) {
  const name = String(b.name || '').trim().slice(0, 60); if (!name) throw new Error('bad_request');
  const steps = Array.isArray(b.steps) ? b.steps.filter(Boolean) : []; if (!steps.length || JSON.stringify(steps).length > 100000) throw new Error('bad_request');
  return { name, emoji: String(b.emoji || '⭐').slice(0, 8), color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#f5a623', steps: JSON.stringify(steps) };
}
app.post('/api/cards', auth('agent'), wrap((req, res) => {
  const c = cardBody(req.body || {});
  const id = Number(db.prepare('insert into cards(name,emoji,color,steps,user_id,username,ts) values(?,?,?,?,?,?,?)').run(c.name, c.emoji, c.color, c.steps, req.user.id, req.user.username, now()).lastInsertRowid);
  audit(req.user, 'card_new', c.name); res.json({ id });
}));
app.put('/api/cards/:id', auth('agent'), wrap((req, res) => {
  const old = db.prepare('select * from cards where id=?').get(Number(req.params.id)); if (!old) throw new Error('not_found');
  if ((req.body || {}).used) { db.prepare('update cards set uses=uses+1 where id=?').run(old.id); return res.json({ ok: 1 }); }
  const c = cardBody({ ...cardOut(old), ...req.body });
  db.prepare('update cards set name=?, emoji=?, color=?, steps=? where id=?').run(c.name, c.emoji, c.color, c.steps, old.id); res.json({ ok: 1 });
}));
app.delete('/api/cards/:id', auth('agent'), wrap((req, res) => {
  const old = db.prepare('select * from cards where id=?').get(Number(req.params.id)); if (!old) throw new Error('not_found');
  if (old.user_id !== req.user.id && req.user.role !== 'admin') throw new Error('forbidden');
  db.prepare('delete from cards where id=?').run(old.id); audit(req.user, 'card_delete', old.name); res.json({ ok: 1 });
}));
// game progress of the signed-in person
app.get('/api/me/game', auth(), (req, res) => { const u = P.pdb.prepare('select game from users where id=?').get(req.user.id); let g = {}; try { g = JSON.parse(u.game || '{}'); } catch (e) { /* reset */ } res.json(g); });
app.put('/api/me/game', auth(), wrap((req, res) => {
  const g = req.body || {}; const out = { xp: Math.max(0, Math.min(1e9, Number(g.xp) || 0)), badges: (g.badges || []).slice(0, 100).map(String), seen: (g.seen || []).slice(0, 500).map(String), runs: Math.max(0, Number(g.runs) || 0), rows: Math.max(0, Number(g.rows) || 0) };
  P.pdb.prepare('update users set game=? where id=?').run(JSON.stringify(out), req.user.id); res.json(out);
}));

/* ---------- table columns: add, delete (kept aside), restore, order, split, join, computed ---------- */
const saveTrashCols = (id, list) => db.prepare('update tables_meta set trash_cols=?, updated_at=? where id=?').run(JSON.stringify(list), now(), id);
function fillColumn(m, code, fn, srcCols) {
  const rows = db.prepare(`select _id${srcCols.map(c => ',' + c).join('')} from ${V(m.id)}`).all();
  const st = db.prepare(`update ${T(m.id)} set ${code}=? where _id=?`);
  db.exec('begin'); try { for (const r of rows) st.run(fn(r), r._id); db.exec('commit'); } catch (e) { db.exec('rollback'); throw e; }
  return rows.length;
}
const SEPS = { space: ' ', comma: ',', dash: '-', slash: '/', semicolon: ';' };
app.post('/api/tables/:id/columns', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const b = req.body || {}; const has = c => m.cols.some(x => x.c === c);
  const cname = (n, dflt) => String(n || dflt).trim().slice(0, 120) || dflt;
  let detail = '';
  switch (b.op) {
    case 'add': {
      const col = D.addColumn(m.id, cname(b.name, 'Nouvelle colonne'), ['text', 'number', 'date'].includes(b.type) ? b.type : 'text');
      if (b.value != null && String(b.value) !== '') db.prepare(`update ${T(m.id)} set ${col.c}=? where _del is null`).run(String(b.value));
      detail = `+ ${col.name}`; break;
    }
    case 'delete': {
      if (!has(b.c)) throw new Error('bad_column'); if (m.key && m.key.cols.includes(b.c)) throw new Error('cannot_delete_key');
      const col = m.cols.find(x => x.c === b.c);
      D.saveCols(m.id, m.cols.filter(x => x.c !== b.c)); saveTrashCols(m.id, [...m.trash_cols, { ...col, deleted_at: now(), by: req.user.username }]);
      detail = `- ${col.name} (restaurable)`; break;
    }
    case 'restore': {
      const col = m.trash_cols.find(x => x.c === b.c); if (!col) throw new Error('not_found');
      const { deleted_at, by, ...clean } = col; void deleted_at; void by;
      D.saveCols(m.id, [...m.cols, clean]); saveTrashCols(m.id, m.trash_cols.filter(x => x.c !== b.c)); detail = `↺ ${col.name}`; break;
    }
    case 'order': {
      const order = Array.isArray(b.order) ? b.order : [];
      if (order.length !== m.cols.length || !order.every(has) || new Set(order).size !== order.length) throw new Error('bad_order');
      D.saveCols(m.id, order.map(c => m.cols.find(x => x.c === c))); detail = 'ordre des colonnes'; break;
    }
    case 'split': {
      if (!has(b.c)) throw new Error('bad_column');
      const sep = SEPS[b.sep] ?? String(b.sep || ' '); if (!sep) throw new Error('bad_sep');
      const src = m.cols.find(x => x.c === b.c);
      const c1 = D.addColumn(m.id, cname((b.names || [])[0], src.name + ' 1'), 'text'), c2 = D.addColumn(m.id, cname((b.names || [])[1], src.name + ' 2'), 'text');
      const part = (v, i) => { v = String(v ?? '').trim(); const k = v.indexOf(sep); if (k < 0) return i ? '' : v; return i ? v.slice(k + sep.length).trim() : v.slice(0, k).trim(); };
      const rows = db.prepare(`select _id, ${b.c} v from ${V(m.id)}`).all(); const st = db.prepare(`update ${T(m.id)} set ${c1.c}=?, ${c2.c}=? where _id=?`);
      db.exec('begin'); try { for (const r of rows) st.run(part(r.v, 0), part(r.v, 1), r._id); db.exec('commit'); } catch (e) { db.exec('rollback'); throw e; }
      detail = `${src.name} → ${c1.name} + ${c2.name}`; break;
    }
    case 'join': {
      const cs = (b.cs || []).filter(has); if (cs.length < 2) throw new Error('choose_column');
      const sep = SEPS[b.sep] ?? String(b.sep ?? ' ');
      const col = D.addColumn(m.id, cname(b.name, cs.map(c => m.cols.find(x => x.c === c).name).join(' + ')), 'text');
      fillColumn(m, col.c, r => cs.map(c => String(r[c] ?? '').trim()).filter(Boolean).join(sep), cs); detail = `= ${col.name}`; break;
    }
    case 'computed': {
      if (!has(b.c)) throw new Error('bad_column');
      const kinds = { age: r => { const d = U.d8(r.v); if (!d) return ''; const t = new Date(); let a = t.getFullYear() - +d.slice(0, 4); if (t.getMonth() + 1 < +d.slice(4, 6) || (t.getMonth() + 1 === +d.slice(4, 6) && t.getDate() < +d.slice(6, 8))) a--; return String(a); },
        year: r => (U.d8(r.v) || '').slice(0, 4), month: r => (U.d8(r.v) || '').slice(4, 6), nin_ok: r => U.ninProblem(r.v) ? 'non' : 'oui', length: r => String(String(r.v ?? '').trim().length) };
      const fn = kinds[b.kind]; if (!fn) throw new Error('bad_op');
      const labels = { age: 'Âge', year: 'Année', month: 'Mois', nin_ok: 'NIN valide', length: 'Longueur' };
      const src = m.cols.find(x => x.c === b.c);
      const col = D.addColumn(m.id, cname(b.name, `${labels[b.kind]} (${src.name})`), ['age', 'length'].includes(b.kind) ? 'number' : 'text');
      const rows = db.prepare(`select _id, ${b.c} v from ${V(m.id)}`).all(); const st = db.prepare(`update ${T(m.id)} set ${col.c}=? where _id=?`);
      db.exec('begin'); try { for (const r of rows) st.run(fn(r), r._id); db.exec('commit'); } catch (e) { db.exec('rollback'); throw e; }
      detail = `= ${col.name}`; break;
    }
    default: throw new Error('bad_op');
  }
  INS.clearCache(m.id); db.prepare('update tables_meta set updated_at=? where id=?').run(now(), m.id);
  audit(req.user, 'columns', `${m.name}: ${detail}`); res.json(meta(m.id));
}));

/* ---------- spreadsheet-style editing: many cells at once, find & replace, history, undo ---------- */
app.post('/api/tables/:id/cells', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const { changes = [], newRows = [], label } = req.body || {};
  if (changes.length + newRows.length > 20000) throw new Error('too_many_cells');
  const has = c => m.cols.some(x => x.c === c);
  const batch = D.beginBatch(m.id, req.user, 'cells', label || `${changes.length + newRows.length} cellule(s)`);
  db.exec('begin');
  try {
    const get = db.prepare(`select * from ${V(m.id)} where _id=?`); const touched = new Set();
    for (const ch of changes) {
      if (!has(ch.c)) continue; const r = get.get(Number(ch.id)); if (!r) continue;
      const v = String(ch.v ?? '').slice(0, 2000); if (String(r[ch.c] ?? '') === v) continue;
      D.saveOldRow(batch, r._id, ch.c, r[ch.c]);
      db.prepare(`update ${T(m.id)} set ${ch.c}=? where _id=?`).run(v, r._id);
      if (m.key && m.key.cols.includes(ch.c)) touched.add(r._id);
    }
    for (const nr of newRows) {
      const ks = Object.keys(nr || {}).filter(has); if (!ks.length) continue;
      const info = db.prepare(`insert into ${T(m.id)} (_nin${ks.map(k => ',' + k).join('')}) values (?${ks.map(() => ',?').join('')})`).run(D.keyOf(m, nr), ...ks.map(k => String(nr[k] ?? '').slice(0, 2000)));
      D.saveOldRow(batch, Number(info.lastInsertRowid), '__new__', null);
    }
    rekey(m, touched);
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
  const n = D.endBatch(batch); D.refreshCount(m.id); INS.clearCache(m.id);
  if (n) audit(req.user, 'cells', `${m.name}: ${n} cellule(s)/ligne(s)`); res.json({ batch: n ? batch : null, n });
}));
app.post('/api/tables/:id/find-replace', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const { c = '*', find, repl = '', whole, dry } = req.body || {};
  if (!String(find ?? '').length) throw new Error('find_required');
  const cols = c === '*' ? m.cols.map(x => x.c) : [c].filter(x => m.cols.some(y => y.c === x)); if (!cols.length) throw new Error('bad_column');
  const f = String(find), ff = U.fold(f), re = new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  let n = 0; const plan = [];
  for (const col of cols) {
    const rows = whole ? db.prepare(`select _id, ${col} v from ${V(m.id)} where fold(${col}) = ?`).all(ff)
      : db.prepare(`select _id, ${col} v from ${V(m.id)} where fold(${col}) like ? escape '\\'`).all('%' + D.likeEsc(ff) + '%');
    for (const r of rows) { const nv = whole ? String(repl) : String(r.v).replace(re, String(repl)); if (nv !== String(r.v)) { n++; plan.push([col, r._id, r.v, nv]); } }
  }
  if (dry || !n) return res.json({ n });
  const batch = D.beginBatch(m.id, req.user, 'replace', `« ${f} » → « ${repl} »`);
  db.exec('begin');
  try { for (const [col, id, old, nv] of plan) { D.saveOldRow(batch, id, col, old); db.prepare(`update ${T(m.id)} set ${col}=? where _id=?`).run(nv, id); } rekey(m); db.exec('commit'); }
  catch (e) { db.exec('rollback'); throw e; }
  D.endBatch(batch); INS.clearCache(m.id); db.prepare('update tables_meta set updated_at=? where id=?').run(now(), m.id);
  audit(req.user, 'find_replace', `${m.name}: « ${f} » → « ${repl} » (${n})`); res.json({ n, batch });
}));
app.get('/api/tables/:id/history', auth(), wrap((req, res) => {
  const m = getMeta(req.params.id);
  res.json({ imports: db.prepare('select * from imports where table_id=? order by id desc limit 50').all(m.id), edits: db.prepare('select * from edit_batches where table_id=? order by id desc limit 100').all(m.id) });
}));
app.post('/api/edits/:id/undo', auth('agent'), wrap((req, res) => {
  const r = D.undoBatch(req.params.id); INS.clearCache(r.table_id);
  audit(req.user, 'edit_undo', `${meta(r.table_id).name}: ${r.label} (${r.n})`); res.json(r);
}));

/* ---------- saved queries ---------- */
app.get('/api/queries', auth(), (req, res) => {
  const names = Object.fromEntries(P.pdb.prepare('select id, name, email from users where org_id=?').all(req.org.id).map(u => [u.id, u.name || u.email]));
  res.json(db.prepare('select * from queries order by id desc').all().map(q => ({ ...q, author: names[q.created_by] || '', spec: JSON.parse(q.spec) })));
});
app.post('/api/queries', auth('agent'), wrap((req, res) => {
  const { name, kind, spec } = req.body || {}; if (!name) throw new Error('name_required');
  const info = db.prepare('insert into queries(name,kind,spec,created_by,created_at) values(?,?,?,?,?)').run(String(name).slice(0, 120), kind === 'cross' ? 'cross' : 'filter', JSON.stringify(spec || {}), req.user.id, now());
  audit(req.user, 'query_save', name); res.json({ id: Number(info.lastInsertRowid) });
}));
app.delete('/api/queries/:id', auth('agent'), wrap((req, res) => { db.prepare('delete from queries where id=?').run(Number(req.params.id)); res.json({ ok: 1 }); }));

/* ---------- export ---------- */
function sheetFrom(cols, rows, conf) {
  const aoa = [cols.map(c => c.name), ...rows.map(r => cols.map(c => r[c.k] == null ? '' : String(r[c.k])))];
  const ws = X.utils.aoa_to_sheet(aoa);
  const H = { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { patternType: 'solid', fgColor: { rgb: '1F3A5F' } } };
  cols.forEach((c, i) => { const a = X.utils.encode_cell({ r: 0, c: i }); if (ws[a]) ws[a].s = H; });
  if (conf) rows.forEach((r, ri) => (r._conf || []).forEach(k => { const ci = cols.findIndex(c => c.k === k); const a = X.utils.encode_cell({ r: ri + 1, c: ci }); if (ci >= 0 && ws[a]) ws[a].s = { fill: { patternType: 'solid', fgColor: { rgb: 'F6C9C0' } } }; }));
  ws['!cols'] = cols.map(c => { let w = String(c.name).length; for (let i = 0; i < Math.min(rows.length, 300); i++) w = Math.max(w, String(rows[i][c.k] ?? '').length); return { wch: Math.min(45, w + 2) }; });
  if (rows.length) ws['!autofilter'] = { ref: ws['!ref'] };
  return ws;
}
app.post('/api/export', auth(), wrap((req, res) => {
  const { kind, id, a, b, mode, spec, format = 'xlsx', split, hidden = [], match } = req.body || {};
  const LIM = 1048000; let cols, rows, title, conf = false;
  if (kind === 'cross') {
    const x = crossSetup(a, b, match);
    withKeys(x, () => { const q = crossSql(x, mode, spec); cols = q.cols; rows = db.prepare(`select ${q.sel} ${q.sql} order by ${q.order} limit ?`).all(...q.params, LIM); });
    if (mode === 'both' || mode === 'conflicts') { conf = true; rows.forEach(r => { r._conf = conflictsOf(x, r); }); }
    title = `${x.A.name} x ${x.B.name} ${mode}`;
  } else {
    const m = getMeta(id); const w = compileWhere(m, spec);
    cols = m.cols.map(c => ({ k: c.c, name: c.name, c: c.c }));
    rows = db.prepare(`select ${m.cols.map(c => c.c).join(',')} from ${V(m.id)} where ${w.sql} order by ${orderBy(m, spec)} limit ?`).all(...w.params, LIM);
    title = m.name;
  }
  cols = cols.filter(c => !hidden.includes(c.k));
  const safe = s => String(s).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31) || 'Feuille';
  let fmt = format;
  if (fmt === 'csv') {
    const esc = v => /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
    const body = '﻿' + [cols.map(c => esc(c.name)).join(';'), ...rows.map(r => cols.map(c => esc(String(r[c.k] ?? ''))).join(';'))].join('\r\n');
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="export.csv"`, 'X-Rows': String(rows.length) });
    audit(req.user, 'export', `${title} csv ${rows.length} rows`); return res.send(body);
  }
  const wb = X.utils.book_new(); const used = new Set(); const sname = s => { let n = safe(s), k = 2; while (used.has(n)) n = safe(s).slice(0, 27) + ' ' + k++; used.add(n); return n; };
  let maxRows = rows.length;
  if (split && cols.some(c => c.k === split)) {
    const groups = new Map(); rows.forEach(r => { const v = String(r[split] ?? '').trim() || '(vide)'; if (!groups.has(v)) groups.set(v, []); groups.get(v).push(r); });
    const sorted = [...groups].sort((x, y) => y[1].length - x[1].length);
    if (sorted.length > 200) throw new Error('too_many_groups');
    maxRows = Math.max(...sorted.map(g => g[1].length));
    sorted.forEach(([v, rs]) => X.utils.book_append_sheet(wb, sheetFrom(cols, rs, conf), sname(v)));
  } else X.utils.book_append_sheet(wb, sheetFrom(cols, rows, conf), sname(title));
  if (fmt === 'xls' && maxRows > 65535) fmt = 'xlsx';
  const buf = X.write(wb, { type: 'buffer', bookType: fmt === 'xls' ? 'biff8' : 'xlsx', cellStyles: true });
  res.set({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="export.${fmt}"`, 'X-Format': fmt, 'X-Rows': String(rows.length) });
  audit(req.user, 'export', `${title} ${fmt} ${rows.length} rows${split ? ' split' : ''}`); res.send(buf);
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));
app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

if (require.main === module) {
  const server = app.listen(PORT, () => console.log(`${process.env.APP_NAME || 'Sahl'} running on http://localhost:${PORT}`));
  const stop = sig => { console.log(`${sig}: shutting down`); server.close(() => { P.closeAll(); process.exit(0); }); setTimeout(() => { P.closeAll(); process.exit(0); }, 8000).unref(); };
  process.on('SIGTERM', () => stop('SIGTERM')); process.on('SIGINT', () => stop('SIGINT'));
}
module.exports = app;
