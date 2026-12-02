'use strict';
const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const X = require('xlsx-js-style');
const D = require('./db');
const { db, meta, allMeta, T, audit, pruneAudit, compileWhere, orderBy, now } = D;
const U = require('./util');
const INS = require('./insights');
const SAFE = require('./safety');
const GAME = require('./game');
const CARDS = require('../public/shared/cards.js');
require('../public/shared/cards-plus.js'); // Combo 1.1: extra cards, added to the same engine
const FLOW = require('../public/shared/crossflow.js');

const PORT = Number(process.env.PORT || 3000);
const MAX_UPLOAD = Number(process.env.MAX_UPLOAD_MB || 300) * 1048576;
const SESSION_HOURS = Number(process.env.SESSION_HOURS || 10);
const app = express();
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback');
app.disable('x-powered-by');

/* ---------- security headers ---------- */
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});
// La coquille HTML ne doit jamais être servie depuis le cache : un vieux index.html
// garde des <script> versionnés périmés et fait croire qu'un correctif ne marche pas.
app.get('/', (req, res) => {
  const dir = path.join(__dirname, '..', 'public');
  const assets = ['app.css', 'atelier.css', 'crossflow.css', 'i18n.js', 'app.js', 'shared/cards.js', 'shared/cards-plus.js', 'shared/crossflow.js', 'atelier.js', 'crossflow-page.js'];
  let mtime = 0;
  for (const f of assets) { try { mtime = Math.max(mtime, fs.statSync(path.join(dir, f)).mtimeMs); } catch (e) {} }
  const v = Math.floor(mtime).toString(36);
  let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  html = html.replace(/\?v=[\w.]+/g, '?v=' + v);
  res.set('Cache-Control', 'no-store').type('html').send(html);
});
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h' }));
app.use('/api', express.json({ limit: '5mb' }));

/* ---------- auth ---------- */
const hashPass = p => { const salt = crypto.randomBytes(16); const h = crypto.scryptSync(String(p), salt, 64); return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`; };
const checkPass = (p, stored) => {
  const [, s, h] = String(stored).split('$'); if (!s || !h) return false;
  const a = crypto.scryptSync(String(p), Buffer.from(s, 'hex'), 64), b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const strong = p => typeof p === 'string' && p.length >= 10 && /[a-zA-Z]/.test(p) && /\d/.test(p);
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(x => x.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const pub = u => u && ({ id: u.id, username: u.username, name: u.name, role: u.role, lang: u.lang });

function setSession(req, res, user) {
  const token = crypto.randomBytes(32).toString('hex');
  // only a hash is stored: a copy of the database cannot be replayed as a live session
  db.prepare('insert into sessions(token,user_id,expires,created,ua,ip) values(?,?,?,?,?,?)')
    .run(SAFE.sha256(token), user.id, now() + SESSION_HOURS * 3600e3, now(),
      String(req.get('user-agent') || '').slice(0, 200), String(req.ip || '').slice(0, 60));
  const secure = req.secure || process.env.COOKIE_SECURE === '1';
  res.set('Set-Cookie', `sahl_sid=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}${secure ? '; Secure' : ''}`);
}
function currentUser(req) {
  const t = cookies(req).sahl_sid; if (!t) return null;
  const s = db.prepare('select * from sessions where token=?').get(SAFE.sha256(t));
  if (!s || s.expires < now()) return null;
  const u = db.prepare('select * from users where id=? and active=1').get(s.user_id);
  return u || null;
}
// Resolve the logged-in user on every request (the printable page is outside /api)
app.use((req, res, next) => { req.user = currentUser(req); next(); });
// CSRF: every state-changing API call must come from our own script (custom header + SameSite cookie)
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && req.get('x-sahl') !== '1') return res.status(403).json({ error: 'forbidden' });
  next();
});
const auth = (role) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'login' });
  const rank = { lecteur: 0, agent: 1, admin: 2 };
  if (role && rank[req.user.role] < rank[role]) return res.status(403).json({ error: 'role' });
  next();
};
const wrap = fn => async (req, res) => { try { await fn(req, res); } catch (e) { if (!/^[a-z_]+$/.test(e.message || '')) console.error(e);    if (!res.headersSent) res.status(e.status || 400).json({ error: e.message || 'error' }); } };

const ipFails = new Map();
app.get('/api/state', (req, res) => res.json({ setup: db.prepare('select count(*) n from users').get().n === 0, user: pub(req.user) }));
app.post('/api/setup', wrap((req, res) => {
  if (db.prepare('select count(*) n from users').get().n) throw new Error('already_setup');
  const { username, name, password } = req.body || {};
  if (!/^[a-z0-9._-]{3,30}$/i.test(username || '')) throw new Error('bad_username');
  if (!strong(password)) throw new Error('weak_password');
  const info = db.prepare('insert into users(username,name,role,pass,created_at) values(?,?,?,?,?)').run(username.toLowerCase(), name || username, 'admin', hashPass(password), now());
  const u = db.prepare('select * from users where id=?').get(info.lastInsertRowid);
  audit(u, 'setup', 'admin created'); setSession(req, res, u); res.json({ user: pub(u) });
}));
app.post('/api/login', wrap((req, res) => {
  const ip = req.ip; const f = ipFails.get(ip) || { n: 0, t: 0 };
  if (f.n >= 20 && now() - f.t < 15 * 60e3) throw new Error('too_many');
  const { username, password } = req.body || {};
  const u = db.prepare('select * from users where username=?').get(String(username || '').toLowerCase());
  if (u && u.locked_until > now()) throw new Error('locked');
  if (!u || !u.active || !checkPass(password, u.pass)) {
    ipFails.set(ip, { n: f.n + 1, t: now() });
    if (u) { const n = u.failed + 1; db.prepare('update users set failed=?, locked_until=? where id=?').run(n >= 5 ? 0 : n, n >= 5 ? now() + 15 * 60e3 : 0, u.id); if (n >= 5) audit(u, 'locked', 'too many failed logins'); }
    throw new Error('bad_login');
  }
  db.prepare('update users set failed=0, locked_until=0 where id=?').run(u.id);
  db.prepare('delete from sessions where expires<?').run(now());
  ipFails.delete(ip); setSession(req, res, u); audit(u, 'login', ''); res.json({ user: pub(u) });
}));
app.post('/api/logout', (req, res) => {
  const t = cookies(req).sahl_sid; if (t) db.prepare('delete from sessions where token=?').run(SAFE.sha256(t));
  res.set('Set-Cookie', 'sahl_sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict'); res.json({ ok: 1 });
});
app.put('/api/me', auth(), wrap((req, res) => {
  const { lang, oldPassword, newPassword, name } = req.body || {};
  if (lang && ['fr', 'ar'].includes(lang)) db.prepare('update users set lang=? where id=?').run(lang, req.user.id);
  if (name) db.prepare('update users set name=? where id=?').run(String(name).slice(0, 80), req.user.id);
  if (newPassword) {
    if (!checkPass(oldPassword, req.user.pass)) throw new Error('bad_old_password');
    if (!strong(newPassword)) throw new Error('weak_password');
    db.prepare('update users set pass=? where id=?').run(hashPass(newPassword), req.user.id);
    db.prepare('delete from sessions where user_id=? and token<>?').run(req.user.id, SAFE.sha256(cookies(req).sahl_sid || ''));
    audit(req.user, 'password', 'changed own password');
  }
  res.json({ user: pub(db.prepare('select * from users where id=?').get(req.user.id)) });
}));

/* ---------- users & audit (admin) ---------- */
app.get('/api/users', auth('admin'), (req, res) => res.json(db.prepare('select id,username,name,role,active,locked_until,created_at,max_rows from users order by username').all()));
app.post('/api/users', auth('admin'), wrap((req, res) => {
  const { username, name, role, password, maxRows } = req.body || {};
  if (!/^[a-z0-9._-]{3,30}$/i.test(username || '')) throw new Error('bad_username');
  if (!['admin', 'agent', 'lecteur'].includes(role)) throw new Error('bad_role');
  if (!strong(password)) throw new Error('weak_password');
  if (db.prepare('select 1 from users where username=?').get(username.toLowerCase())) throw new Error('username_taken');
  db.prepare('insert into users(username,name,role,pass,lang,created_at,max_rows) values(?,?,?,?,?,?,?)').run(username.toLowerCase(), name || username, role, hashPass(password), req.user.lang || 'fr', now(), Math.max(0, Number(maxRows) || 0));
  audit(req.user, 'user_create', `${username} (${role})`); res.json({ ok: 1 });
}));
app.put('/api/users/:id', auth('admin'), wrap((req, res) => {
  const u = db.prepare('select * from users where id=?').get(Number(req.params.id)); if (!u) throw new Error('not_found');
  const { name, role, active, password, unlock, maxRows } = req.body || {};
  if (u.id === req.user.id && (role && role !== 'admin' || active === 0)) throw new Error('cannot_demote_self');
  if (name != null) db.prepare('update users set name=? where id=?').run(String(name).slice(0, 80), u.id);
  if (role && ['admin', 'agent', 'lecteur'].includes(role)) db.prepare('update users set role=? where id=?').run(role, u.id);
  if (active != null) { db.prepare('update users set active=? where id=?').run(active ? 1 : 0, u.id); if (!active) db.prepare('delete from sessions where user_id=?').run(u.id); }
  if (unlock) db.prepare('update users set failed=0, locked_until=0 where id=?').run(u.id);
  if (maxRows != null) db.prepare('update users set max_rows=? where id=?').run(Math.max(0, Number(maxRows) || 0), u.id);
  if (password) { if (!strong(password)) throw new Error('weak_password'); db.prepare('update users set pass=? where id=?').run(hashPass(password), u.id); db.prepare('delete from sessions where user_id=?').run(u.id); }
  audit(req.user, 'user_update', `${u.username} ${JSON.stringify({ name, role, active, unlock, password: password ? 'reset' : undefined })}`); res.json({ ok: 1 });
}));
app.post('/api/audit/prune', auth('admin'), wrap((req, res) => {
  const days = Math.max(30, Number(req.body && req.body.olderThanDays) || 365);
  const n = pruneAudit(days);
  audit(req.user, 'audit_prune', `${n} entrée(s) de plus de ${days} j`);
  res.json({ pruned: n, days });
}));
app.get('/api/audit', auth('admin'), (req, res) => {
  const lim = Math.min(500, Number(req.query.limit) || 200), off = Number(req.query.offset) || 0;
  res.json({ total: db.prepare('select count(*) n from audit').get().n, rows: db.prepare('select * from audit order by id desc limit ? offset ?').all(lim, off) });
});

/* ---------- corbeille, sessions, recherche par personne, sauvegardes ---------- */
app.get('/api/trash', auth(), wrap((req, res) => res.json(SAFE.list(Number(req.query.limit) || 100, Number(req.query.offset) || 0, req.query.table ? Number(req.query.table) : null))));
app.post('/api/trash/restore', auth('agent'), wrap((req, res) => {
  const ids = (req.body && req.body.ids) || [];
  if (!Array.isArray(ids) || !ids.length) throw new Error('nothing_selected');
  const done = [];
  for (const id of ids.slice(0, 500)) {
    try { done.push({ id: Number(id), ...SAFE.restore(Number(id), req.user) }); }
    catch (e) { done.push({ id: Number(id), error: e.message }); }
  }
  const ok = done.filter(d => !d.error);
  if (ok.length) { INS.clearCache(ok[0].tableId); audit(req.user, 'restore', `${ok.length} ligne(s) restaurée(s)`); }
  res.json({ restored: ok.length, result: done });
}));
app.post('/api/trash/purge', auth('admin'), wrap((req, res) => {
  const n = SAFE.purge(req.body || {});
  audit(req.user, 'trash_purge', `${n} ligne(s) supprimée(s) définitivement`); res.json({ purged: n });
}));

app.get('/api/sessions', auth(), wrap((req, res) => {
  const cur = SAFE.sha256(cookies(req).sahl_sid || '');
  const rows = db.prepare('select token,user_id,expires,created,ua,ip from sessions where expires>? order by created desc').all(now());
  res.json(rows.filter(r => req.user.role === 'admin' || r.user_id === req.user.id)
    .map(r => ({ id: r.token.slice(0, 12), mine: r.token === cur && r.user_id === req.user.id, user: (db.prepare('select username from users where id=?').get(r.user_id) || {}).username, created: r.created, expires: r.expires, ua: r.ua, ip: r.ip })));
}));
app.delete('/api/sessions', auth(), wrap((req, res) => {
  const cur = SAFE.sha256(cookies(req).sahl_sid || '');
  const n = db.prepare('delete from sessions where user_id=? and token<>?').run(req.user.id, cur).changes;
  audit(req.user, 'sessions_revoke', `${n} session(s) fermée(s)`); res.json({ revoked: Number(n || 0) });
}));

// "who is this person?" — one NIN (or a name) across every table at once
app.post('/api/person', auth(), wrap((req, res) => {
  const { q = '', nin = '' } = req.body || {};
  const key = U.norm(nin), term = U.fold(q || nin);
  if (!(key.length >= 6 || term.length >= 3)) throw new Error('search_too_short');
  const out = [];
  for (const m of allMeta()) {
    const t = T(m.id); const cols = m.cols.map(c => c.c).join(',');
    const hits = [];
    if (key) hits.push(...db.prepare(`select _id,_nin,${cols} from ${t} where _nin=? limit 50`).all(key));
    if (term && m.key_c) {
      const w = m.cols.map(c => `fold(${c.c}) like ? escape '\\'`).join(' or ');
      hits.push(...db.prepare(`select _id,_nin,${cols} from ${t} where (${w}) and _nin<>? limit 50`).all(...m.cols.map(() => '%' + U.fold(term) + '%'), key));
    }
    if (!hits.length) continue;
    const seen = new Set();
    out.push({ id: m.id, name: m.name, key: m.key_c, cols: m.cols.map(c => ({ c: c.c, name: c.name })),
      rows: hits.filter(r => !seen.has(r._id) && seen.add(r._id)).slice(0, 50) });
  }
  res.json({ query: { nin: key, q }, tables: out, total: out.reduce((s, x) => s + x.rows.length, 0) });
}));

app.get('/api/backup', auth('admin'), wrap((req, res) => res.json({ last: SAFE.lastBackup(), keep: Number(process.env.BACKUP_KEEP || 30) })));
app.post('/api/backup', auth('admin'), wrap((req, res) => {
  const b = SAFE.backupNow(); audit(req.user, 'backup', b.file); res.json(b);
}));

/* ---------- overview ---------- */
app.get('/api/overview', auth(), (req, res) => {
  const tables = allMeta().map(m => ({ id: m.id, name: m.name, rows: m.rows, cols: m.cols.length, updated_at: m.updated_at, source: m.source, hasKey: !!m.key_c }));
  const recent = db.prepare("select ts,username,action,detail from audit where action not in ('login') order by id desc limit 8").all();
  res.json({ tables, totalRows: tables.reduce((s, t) => s + t.rows, 0), recent, queries: db.prepare('select count(*) n from queries').get().n });
});

/* ---------- tables ---------- */
const getMeta = (id) => { const m = meta(id); if (!m) throw new Error('not_found'); return m; };
// Une table appartient à celui qui l'a créée. Sans ce garde-fou, l'identifiant étant un
// simple numéro, n'importe quel compte lisait n'importe quelle table. Les tables sans
// créateur (imports anciens) restent lisibles par tous, comme avant.
app.use('/api/tables/:id', (req, res, next) => {
  if (!req.user) return next(); // l'authentification de la route répondra
  const m = meta(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  if (req.user.role !== 'admin' && m.created_by != null && Number(m.created_by) !== Number(req.user.id)) return res.status(404).json({ error: 'not_found' });
  next();
});
app.get('/api/tables', auth(), (req, res) => res.json(allMeta()));
app.get('/api/tables/:id', auth(), wrap((req, res) => res.json(getMeta(req.params.id))));
app.put('/api/tables/:id', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const { name, cols, key_c } = req.body || {};
  if (name) db.prepare('update tables_meta set name=?, updated_at=? where id=?').run(String(name).slice(0, 120), now(), m.id);
  if (Array.isArray(cols)) { // rename / retype only
    cols.forEach(x => { const c = m.cols.find(y => y.c === x.c); if (c) { if (x.name) c.name = String(x.name).slice(0, 120); if (['text', 'number', 'date'].includes(x.type)) c.type = x.type; } });
    D.saveCols(m.id, m.cols);
  }
  if (key_c !== undefined && key_c !== m.key_c) {
    if (key_c && !m.cols.find(c => c.c === key_c)) throw new Error('bad_column');
    db.prepare('update tables_meta set key_c=?, updated_at=? where id=?').run(key_c || null, now(), m.id);
    db.exec(`update ${T(m.id)} set _nin=${key_c ? `nin(${key_c})` : 'null'}`);
  }
  INS.clearCache(m.id); audit(req.user, 'table_edit', `${m.name}`); res.json(meta(m.id));
}));
app.delete('/api/tables/:id', auth('admin'), wrap((req, res) => {
  const m = getMeta(req.params.id);
  let backup = null; try { backup = SAFE.backupNow(); } catch (e) { throw new Error('backup_failed'); }
  D.dropTable(m.id); INS.clearCache(m.id);
  audit(req.user, 'table_delete', `${m.name} (${m.rows} rows) — sauvegarde ${backup.file}`);
  res.json({ ok: 1, backup: backup.file });
}));

app.post('/api/tables/:id/query', auth(), wrap((req, res) => {
  const m = getMeta(req.params.id); const { spec, offset = 0, limit = 100 } = req.body || {};
  const w = compileWhere(m, spec);
  const total = db.prepare(`select count(*) n from ${T(m.id)} where ${w.sql}`).get(...w.params).n;
  const rows = db.prepare(`select _id, _nin, ${m.cols.map(c => c.c).join(',')} from ${T(m.id)} where ${w.sql} order by ${orderBy(m, spec)} limit ? offset ?`).all(...w.params, Math.min(1000, limit), Math.max(0, offset));
  res.json({ total, rows });
}));
app.get('/api/tables/:id/distinct', auth(), wrap((req, res) => {
  const m = getMeta(req.params.id); const c = m.cols.find(x => x.c === req.query.c); if (!c) throw new Error('bad_column');
  res.json(db.prepare(`select ${c.c} v, count(*) n from ${T(m.id)} where trim(${c.c})<>'' group by ${c.c} order by n desc limit 60`).all());
}));
app.get('/api/tables/:id/insights', auth(), wrap((req, res) => res.json(INS.analyse(getMeta(req.params.id)))));
app.get('/api/tables/:id/suspects', auth(), wrap((req, res) => res.json(INS.suspectRows(getMeta(req.params.id)))));
app.get('/api/tables/:id/variants', auth(), wrap((req, res) => res.json(INS.variantRows(getMeta(req.params.id), req.query.c))));

/* ---------- row editing ---------- */
function rowValues(m, values) { const out = {}; for (const c of m.cols) if (values && values[c.c] !== undefined) out[c.c] = String(values[c.c] ?? '').slice(0, 2000); return out; }
app.post('/api/tables/:id/rows', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const v = rowValues(m, req.body.values); const ks = Object.keys(v);
  const info = db.prepare(`insert into ${T(m.id)} (_nin${ks.map(k => ',' + k).join('')}) values (?${ks.map(() => ',?').join('')})`).run(m.key_c ? U.norm(v[m.key_c]) : null, ...ks.map(k => v[k]));
  D.refreshCount(m.id); INS.clearCache(m.id); audit(req.user, 'row_add', `${m.name} #${info.lastInsertRowid}`); res.json({ id: Number(info.lastInsertRowid) });
}));
app.put('/api/tables/:id/rows/:rid', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const v = rowValues(m, req.body.values); const ks = Object.keys(v); if (!ks.length) return res.json({ ok: 1 });
  const before = db.prepare(`select * from ${T(m.id)} where _id=?`).get(Number(req.params.rid)); if (!before) throw new Error('not_found');
  db.prepare(`update ${T(m.id)} set ${ks.map(k => k + '=?').join(',')}${m.key_c && ks.includes(m.key_c) ? ', _nin=?' : ''} where _id=?`)
    .run(...ks.map(k => v[k]), ...(m.key_c && ks.includes(m.key_c) ? [U.norm(v[m.key_c])] : []), Number(req.params.rid));
  const changes = ks.filter(k => String(before[k] ?? '') !== v[k]).map(k => `${m.cols.find(c => c.c === k).name}: "${before[k] ?? ''}" → "${v[k]}"`);
  db.prepare('update tables_meta set updated_at=? where id=?').run(now(), m.id); INS.clearCache(m.id);
  if (changes.length) audit(req.user, 'row_edit', `${m.name} #${req.params.rid}: ${changes.join('; ')}`); res.json({ ok: 1 });
}));
app.delete('/api/tables/:id/rows/:rid', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const r = db.prepare(`select * from ${T(m.id)} where _id=?`).get(Number(req.params.rid)); if (!r) throw new Error('not_found');
  SAFE.put([r], m, 'row_delete', req.user);
  db.prepare(`delete from ${T(m.id)} where _id=?`).run(r._id); D.refreshCount(m.id); INS.clearCache(m.id);
  audit(req.user, 'row_delete', `${m.name} #${r._id} ${JSON.stringify(Object.fromEntries(m.cols.map(c => [c.name, r[c.c]])))}`); res.json({ ok: 1 });
}));
app.post('/api/tables/:id/delete-rows', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const { spec, expect } = req.body || {};
  if (!spec || (!spec.q && !(spec.filters || []).length)) throw new Error('filter_required');
  const w = compileWhere(m, spec);
  const n = db.prepare(`select count(*) n from ${T(m.id)} where ${w.sql}`).get(...w.params).n;
  if (expect !== n) return res.json({ preview: n });
  SAFE.putWhere(m, w.sql, w.params, 'rows_delete', req.user);
  db.prepare(`delete from ${T(m.id)} where ${w.sql}`).run(...w.params); D.refreshCount(m.id); INS.clearCache(m.id);
  audit(req.user, 'rows_delete', `${m.name}: ${n} rows (${JSON.stringify(spec)})`); res.json({ deleted: n });
}));

/* ---------- import ---------- */
const jobs = new Map();
setInterval(() => { for (const [id, j] of jobs) if (now() - j.at > 30 * 60e3) { j.worker && j.worker.terminate(); fs.rm(j.file, () => {}); jobs.delete(id); } }, 60e3).unref();
app.post('/api/import/upload', auth('agent'), (req, res) => {
  const fname = decodeURIComponent(req.get('x-filename') || 'fichier');
  if (!/\.(xlsx|xlsm|xlsb|xls|ods|csv|txt|dbf)$/i.test(fname)) return res.status(400).json({ error: 'bad_type' });
  const id = crypto.randomBytes(12).toString('hex'); const file = path.join(os.tmpdir(), 'sahl-' + id);
  let size = 0; const out = fs.createWriteStream(file); let aborted = false;
  req.on('data', d => { size += d.length; if (size > MAX_UPLOAD && !aborted) { aborted = true; req.unpipe(out); out.destroy(); fs.rm(file, () => {}); res.status(413).json({ error: 'too_big' }); req.destroy(); } });
  req.pipe(out);
  out.on('finish', () => {
    if (aborted) return;
    const job = { id, user: req.user.id, file, fname, status: 'parsing', progress: 0, at: now() };
    jobs.set(id, job);
    const w = new Worker(path.join(__dirname, 'import-worker.js'), { workerData: { path: file, name: fname } });
    job.worker = w;
    w.on('message', msg => {
      if (msg.type === 'ready') { job.status = 'ready'; job.sheets = msg.sheets; }
      if (msg.type === 'error') { job.status = 'error'; job.error = msg.error; }
    });
    w.on('error', e => { job.status = 'error'; job.error = e.message; });
    res.json({ job: id, size });
  });
});
app.get('/api/jobs/:id', auth(), (req, res) => {
  const j = jobs.get(req.params.id); if (!j || j.user !== req.user.id) return res.status(404).json({ error: 'not_found' });
  res.json({ status: j.status, progress: j.progress, sheets: j.status === 'ready' ? j.sheets : undefined, error: j.error, tableId: j.tableId, rows: j.rows, fname: j.fname });
});
app.post('/api/import/commit', auth('agent'), wrap((req, res) => {
  const { job: jid, sheet, name, keyIdx, mode, target, map } = req.body || {};
  const j = jobs.get(jid); if (!j || j.user !== req.user.id || j.status !== 'ready') throw new Error('job_not_ready');

  // Header check BEFORE anything is touched: an append/replace with unknown columns
  // stops here and asks the agent what each header means.
  const sheetInfo = (j.sheets || []).find(s => s.name === sheet) || (j.sheets || [])[0];
  const incoming = Number((sheetInfo && sheetInfo.approxRows) || 0);

  // Quotas (0 = illimité) : refuser AVANT d'écrire, jamais au milieu d'un import.
  const maxRows = Number(process.env.MAX_ROWS || 0), maxTable = Number(process.env.MAX_TABLE_ROWS || 0);
  if (maxRows) {
    const cur = db.prepare('select coalesce(sum(rows),0) n from tables_meta').get().n;
    if (cur + incoming > maxRows) return res.status(413).json({ error: 'quota_rows', rows: cur, incoming, limit: maxRows });
  }
  if (maxTable && (mode === 'append' || mode === 'replace')) {
    const t = getMeta(target);
    if (t.rows + incoming > maxTable) return res.status(413).json({ error: 'quota_table', rows: t.rows, incoming, limit: maxTable });
  }

  // Quota personnel : les lignes déjà importées par CET utilisateur + le nouveau fichier.
  if (mode === 'new') {
    const lim = Number((db.prepare('select max_rows from users where id=?').get(req.user.id) || {}).max_rows || 0);
    if (lim) {
      const cur = db.prepare('select coalesce(sum(rows),0) n from tables_meta where created_by=?').get(req.user.id).n;
      if (cur + incoming > lim) return res.status(413).json({ error: 'quota_user', rows: cur, incoming, limit: lim });
    }
  }

  let targetMeta = null;
  if (mode === 'append' || mode === 'replace') {
    targetMeta = getMeta(target);
    const header = ((sheetInfo && sheetInfo.preview && sheetInfo.preview[0]) || []).map(h => String(h == null ? '' : h).trim());
    if (!header.length) throw new Error('empty_file');
    if (!Array.isArray(map)) {
      const unknown = header.filter(h => !targetMeta.cols.some(c => U.fold(c.name) === U.fold(h)));
      if (unknown.length) {
        return res.status(409).json({ error: 'columns_mismatch', headers: header, unknown,
          cols: targetMeta.cols.map(c => ({ c: c.c, name: c.name })) });
      }
    }
  }

  j.status = 'importing'; j.progress = 0; j.rows = 0; j.at = now();
  let tid = null, cs = null, keyC = null, keep = null, stage = null, swapBackup = null;
  const w = j.worker;
  w.removeAllListeners('message');
  w.on('message', msg => {
    try {
      if (msg.type === 'chunk') {
        if (!cs) {
          const seen = {}; const head = msg.header.map((h, i) => { let n = String(h || '').trim() || `Colonne ${i + 1}`; seen[n] = (seen[n] || 0) + 1; return seen[n] > 1 ? `${n} (${seen[n]})` : n; });
          if (mode === 'append' || mode === 'replace') {
            const m = targetMeta || getMeta(target); tid = m.id; keyC = m.key_c;
            // map: one entry per header -> existing column code | 'new' | 'ignore'
            const plan = head.map((h, i) => {
              const choice = Array.isArray(map) ? map[i] : undefined;
              if (choice === 'ignore') return null;
              const ex = choice && choice !== 'new' ? m.cols.find(c => c.c === choice) : m.cols.find(c => U.fold(c.name) === U.fold(h));
              if (ex) return ex.c;
              if (choice === 'new' || !Array.isArray(map)) return D.addColumn(tid, h, 'text').c;
              return null;
            });
            keep = plan.map((c, i) => (c ? i : -1)).filter(i => i >= 0);
            cs = keep.map(i => plan[i]);
            if (!cs.length) throw new Error('no_columns');
            if (mode === 'replace') {
              // staging table: the real table is untouched until the last row is verified
              stage = `${T(tid)}_stage`;
              db.exec(`drop table if exists ${stage}`);
              db.exec(`create table ${stage} (_id integer primary key, _nin text, ${meta(tid).cols.map(c => c.c + ' text').join(',')})`);
            }
          } else {
            const types = head.map((h, i) => U.guessType(h, msg.rows.map(r => r[i])));
            const ki = Number.isInteger(keyIdx) ? keyIdx : U.guessKey(head);
            tid = D.createTable(String(name || j.fname).slice(0, 120), j.fname, head.map((h, i) => ({ name: h, type: i === ki ? 'text' : types[i] })), ki, req.user.id);
            const m = meta(tid); cs = m.cols.map(c => c.c); keyC = m.key_c; keep = cs.map((c, i) => i);
          }
        }
        if (msg.rows.length) {
          const rows = (keep.length !== msg.rows[0].length) ? msg.rows.map(r => keep.map(i => r[i])) : msg.rows;
          D.insertRows(tid, cs, keyC, rows, stage);
        }
        j.rows += msg.rows.length; j.progress = msg.progress; j.at = now();
      } else if (msg.type === 'end') {
        if (stage) {
          const m = meta(tid);
          const old = db.prepare(`select * from ${T(tid)}`).all();
          if (old.length && old.length <= 5000) SAFE.put(old, m, 'import_replace', req.user);
          swapBackup = SAFE.backupNow();
          db.exec('begin');
          try {
            db.exec(`delete from ${T(tid)}`);
            db.exec(`insert into ${T(tid)} (_id,_nin,${m.cols.map(c => c.c).join(',')}) select _id,_nin,${m.cols.map(c => c.c).join(',')} from ${stage}`);
            db.exec(`drop table ${stage}`);
            db.exec('commit');
          } catch (e) { db.exec('rollback'); throw e; }
          stage = null;
        }
        const n = D.refreshCount(tid); INS.clearCache(tid);
        j.status = 'done'; j.progress = 1; j.tableId = tid; w.terminate(); fs.rm(j.file, () => {});
        audit(req.user, 'import', `${j.fname} → ${meta(tid).name} (${mode || 'new'}, ${j.rows} rows, total ${n})` + (swapBackup ? ` [sauvegarde ${swapBackup.file}]` : ''));
      } else if (msg.type === 'error') { j.status = 'error'; j.error = msg.error; }
    } catch (e) {
      j.status = 'error'; j.error = e.message; w.terminate();
      if (stage) { try { db.exec(`drop table if exists ${stage}`); } catch (x) { /* ignore */ } }
    }
  });
  w.postMessage({ type: 'rows', sheet });
  res.json({ ok: 1 });
}));

/* ---------- cross-matching ---------- */
function crossSetup(a, b) {
  const A = getMeta(a), B = getMeta(b);
  if (!A.key_c || !B.key_c) throw new Error('no_nin_column');
  const clash = new Set(A.cols.map(c => U.fold(c.name)).filter(n => B.cols.some(c => U.fold(c.name) === n)));
  const lab = (m, c, tag) => clash.has(U.fold(c.name)) ? `${c.name} [${tag}]` : c.name;
  const colsA = A.cols.filter(c => c.c !== A.key_c).map(c => ({ k: 'a_' + c.c, name: lab(A, c, A.name), src: 'a', c: c.c }));
  const colsB = B.cols.filter(c => c.c !== B.key_c).map(c => ({ k: 'b_' + c.c, name: lab(B, c, B.name), src: 'b', c: c.c }));
  // pairs to compare: same title or same meaning
  const pairs = [];
  A.cols.forEach(ca => { if (ca.c === A.key_c) return; const cb = B.cols.find(x => x.c !== B.key_c && (U.fold(x.name) === U.fold(ca.name) || (U.concept(ca.name) && U.concept(ca.name) === U.concept(x.name)))); if (cb) pairs.push({ a: ca.c, b: cb.c, name: ca.name, date: U.concept(ca.name) === 'dob' || ca.type === 'date' }); });
  return { A, B, colsA, colsB, pairs };
}
function crossSql(x, mode, spec) {
  const { A, B, colsA, colsB, pairs } = x;
  const firstB = `(select _nin, min(_id) mid from ${T(B.id)} where _nin<>'' group by _nin)`;
  const selA = colsA.map(c => `a.${c.c} as ${c.k}`).join(','), selB = colsB.map(c => `b.${c.c} as ${c.k}`).join(',');
  const diff = pairs.map(p => p.date ? `(d8(a.${p.a})<>'' and d8(b.${p.b})<>'' and d8(a.${p.a})<>d8(b.${p.b}))` : `(fold(a.${p.a})<>'' and fold(b.${p.b})<>'' and fold(a.${p.a})<>fold(b.${p.b}))`);
  let from, cols, side;
  if (mode === 'onlyB') { side = B; cols = colsB; from = `from ${T(B.id)} b where b._nin<>'' and not exists (select 1 from ${T(A.id)} a where a._nin=b._nin)`; }
  else if (mode === 'onlyA') { side = A; cols = colsA; from = `from ${T(A.id)} a where a._nin<>'' and not exists (select 1 from ${T(B.id)} b where b._nin=a._nin)`; }
  else {
    side = A; cols = [...colsA, ...colsB];
    from = `from ${T(A.id)} a join ${firstB} bb on bb._nin=a._nin join ${T(B.id)} b on b._id=bb.mid where a._nin<>''`;
    if (mode === 'conflicts') from += diff.length ? ` and (${diff.join(' or ')})` : ' and 0';
  }
  const alias = side === B ? 'b' : 'a';
  const w = compileWhere(side, spec, alias);
  const sel = `${alias}._nin as nin, ${mode === 'onlyB' ? selB : mode === 'onlyA' ? selA : selA + (selA && selB ? ',' : '') + selB}`;
  return { sql: `${from} and ${w.sql}`, params: w.params, sel, cols, order: orderBy(side, spec, alias) };
}
app.post('/api/cross', auth(), wrap((req, res) => {
  const { a, b, mode = 'both', spec, offset = 0, limit = 100 } = req.body || {};
  const x = crossSetup(a, b); const q = crossSql(x, mode, spec);
  const count = m => { const s = crossSql(x, m, null); return db.prepare(`select count(*) n ${s.sql}`).get(...s.params).n; };
  const counts = { both: count('both'), onlyA: count('onlyA'), onlyB: count('onlyB'), conflicts: count('conflicts') };
  const total = db.prepare(`select count(*) n ${q.sql}`).get(...q.params).n;
  const rows = db.prepare(`select ${q.sel} ${q.sql} order by ${q.order} limit ? offset ?`).all(...q.params, Math.min(1000, limit), Math.max(0, offset));
  if (mode === 'both' || mode === 'conflicts') rows.forEach(r => { r._conf = x.pairs.filter(p => { const va = r['a_' + p.a], vb = r['b_' + p.b]; return p.date ? (U.d8(va) && U.d8(vb) && U.d8(va) !== U.d8(vb)) : (U.fold(va) && U.fold(vb) && U.fold(va) !== U.fold(vb)); }).flatMap(p => ['a_' + p.a, 'b_' + p.b]); });
  res.json({ counts, total, rows, cols: [{ k: 'nin', name: 'NIN' }, ...q.cols], pairs: x.pairs.map(p => p.name), names: [x.A.name, x.B.name], emptyNin: [db.prepare(`select count(*) n from ${T(x.A.id)} where coalesce(_nin,'')=''`).get().n, db.prepare(`select count(*) n from ${T(x.B.id)} where coalesce(_nin,'')=''`).get().n] });
}));
app.post('/api/cross/save', auth('agent'), wrap((req, res) => {
  const { a, b, mode = 'both', spec, name } = req.body || {};
  const x = crossSetup(a, b); const q = crossSql(x, mode, spec);
  const tid = D.createTable(String(name || 'Croisement').slice(0, 120), `${x.A.name} × ${x.B.name}`, [{ name: 'NIN', type: 'text' }, ...q.cols.map(c => ({ name: c.name, type: (c.src === 'a' ? x.A : x.B).cols.find(y => y.c === c.c).type }))], 0, req.user.id);
  const m = meta(tid);
  db.prepare(`insert into ${T(tid)} (_nin, ${m.cols.map(c => c.c).join(',')}) select nin, ${['nin', ...q.cols.map(c => c.k)].join(',')} from (select ${q.sel} ${q.sql})`).run(...q.params);
  const n = D.refreshCount(tid); audit(req.user, 'cross_save', `${x.A.name} × ${x.B.name} (${mode}) → ${m.name}, ${n} rows`); res.json({ id: tid, rows: n });
}));

/* ---------- cleaning & merging ---------- */
const CLEAN = {
  trim: c => `trim(replace(replace(${c},'  ',' '),'  ',' '))`,
  upper: c => `upper(${c})`, lower: c => `lower(${c})`,
  fix_nin: c => `nin(${c})`,
  fix_dates: c => `case when d8(${c})<>'' then substr(d8(${c}),7,2)||'/'||substr(d8(${c}),5,2)||'/'||substr(d8(${c}),1,4) else ${c} end`,
  swap_dates: c => `swapd(${c})`,
};
app.post('/api/tables/:id/clean', auth('agent'), wrap((req, res) => {
  const m = getMeta(req.params.id); const { op, cols = [], from, to, dry } = req.body || {};
  const cs = cols.filter(c => m.cols.some(x => x.c === c)); const t = T(m.id);
  let n = 0;
  if (op === 'dedupe') {
    if (!m.key_c) throw new Error('no_nin_column');
    const w = `_nin<>'' and _id not in (select min(_id) from ${t} where _nin<>'' group by _nin)`;
    n = db.prepare(`select count(*) n from ${t} where ${w}`).get().n;
    if (!dry) { SAFE.putWhere(m, w, [], 'clean_dedupe', req.user); db.exec(`delete from ${t} where ${w}`); }
  } else if (op === 'dedupe_full') {
    const all = m.cols.map(c => `coalesce(${c.c},'')`).join("||'\u0001'||");
    const w = `_id not in (select min(_id) from ${t} group by ${all})`;
    n = db.prepare(`select count(*) n from ${t} where ${w}`).get().n;
    if (!dry) { SAFE.putWhere(m, w, [], 'clean_dedupe', req.user); db.exec(`delete from ${t} where ${w}`); }
  } else if (op === 'replace' || op === 'fill_empty') {
    if (!cs.length) throw new Error('choose_column');
    for (const c of cs) {
      const w = op === 'fill_empty' ? `(${c} is null or trim(${c})='')` : `fold(${c}) = ?`; const p = op === 'fill_empty' ? [] : [U.fold(from)];
      n += db.prepare(`select count(*) n from ${t} where ${w}`).get(...p).n;
      if (!dry) { SAFE.putWhere(m, w, p, 'clean_' + op, req.user); db.prepare(`update ${t} set ${c}=? where ${w}`).run(String(to ?? ''), ...p); }
    }
  } else if (CLEAN[op]) {
    if (!cs.length) throw new Error('choose_column');
    for (const c of cs) {
      const e = CLEAN[op](c);
      n += db.prepare(`select count(*) n from ${t} where coalesce(${c},'') <> coalesce(${e},'')`).get().n;
      if (!dry) db.exec(`update ${t} set ${c}=${e} where coalesce(${c},'') <> coalesce(${e},'')`);
    }
  } else throw new Error('bad_op');
  if (!dry) { if (m.key_c) db.exec(`update ${t} set _nin=nin(${m.key_c})`); D.refreshCount(m.id); INS.clearCache(m.id); audit(req.user, 'clean', `${m.name}: ${op} ${cs.map(c => m.cols.find(x => x.c === c).name).join(', ')} → ${n} rows`); }
  res.json({ n });
}));
app.post('/api/merge', auth('agent'), wrap((req, res) => {
  const { ids, name } = req.body || {}; if (!Array.isArray(ids) || ids.length < 2) throw new Error('choose_tables');
  const ms = ids.map(getMeta);
  const names = []; ms.forEach(m => m.cols.forEach(c => { if (!names.some(n => U.fold(n.name) === U.fold(c.name))) names.push({ name: c.name, type: c.type }); }));
  const keyName = ms[0].key_c ? ms[0].cols.find(c => c.c === ms[0].key_c).name : null;
  const ki = keyName ? names.findIndex(n => U.fold(n.name) === U.fold(keyName)) : null;
  const tid = D.createTable(String(name || 'Fusion').slice(0, 120), ms.map(m => m.name).join(' + '), [...names, { name: 'Source', type: 'text' }], ki, req.user.id);
  const T2 = meta(tid);
  for (const m of ms) {
    const tgt = [], src = [];
    names.forEach((n, i) => { const c = m.cols.find(x => U.fold(x.name) === U.fold(n.name)); if (c) { tgt.push(T2.cols[i].c); src.push(c.c); } });
    const kc = T2.key_c, kSrc = kc ? src[tgt.indexOf(kc)] : null;
    db.prepare(`insert into ${T(tid)} (_nin, ${tgt.join(',')}, ${T2.cols[T2.cols.length - 1].c}) select ${kSrc ? `nin(${kSrc})` : 'null'}, ${src.join(',')}, ? from ${T(m.id)}`).run(m.name);
  }
  const n = D.refreshCount(tid); audit(req.user, 'merge', `${ms.map(m => m.name).join(' + ')} → ${T2.name} (${n} rows)`); res.json({ id: tid, rows: n });
}));

/* ---------- saved queries ---------- */
app.get('/api/queries', auth(), (req, res) => res.json(db.prepare('select q.*, u.name author from queries q left join users u on u.id=q.created_by order by q.id desc').all().map(q => ({ ...q, spec: JSON.parse(q.spec) }))));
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
  const { kind, id, a, b, mode, spec, format = 'xlsx', split, hidden = [] } = req.body || {};
  const LIM = 1048000; let cols, rows, title, conf = false;
  if (kind === 'cross') {
    const x = crossSetup(a, b); const q = crossSql(x, mode, spec);
    cols = [{ k: 'nin', name: 'NIN' }, ...q.cols]; rows = db.prepare(`select ${q.sel} ${q.sql} order by ${q.order} limit ?`).all(...q.params, LIM);
    if (mode === 'both' || mode === 'conflicts') { conf = true; rows.forEach(r => { r._conf = x.pairs.filter(p => { const va = r['a_' + p.a], vb = r['b_' + p.b]; return p.date ? (U.d8(va) && U.d8(vb) && U.d8(va) !== U.d8(vb)) : (U.fold(va) && U.fold(vb) && U.fold(va) !== U.fold(vb)); }).flatMap(p => ['a_' + p.a, 'b_' + p.b]); }); }
    title = `${x.A.name} x ${x.B.name} ${mode}`;
  } else {
    const m = getMeta(id); const w = compileWhere(m, spec);
    cols = m.cols.map(c => ({ k: c.c, name: c.name, c: c.c }));
    rows = db.prepare(`select ${m.cols.map(c => c.c).join(',')} from ${T(m.id)} where ${w.sql} order by ${orderBy(m, spec)} limit ?`).all(...w.params, LIM);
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


/* ============================== ATELIER : cartes d'action ================= */
// Convertit une table enregistrée en jeu de données (même forme que le navigateur).
function tableDataset(id, limit, user) {
  const m = getMeta(id);
  // Même règle que pour les fichiers : une table d'un autre utilisateur est introuvable.
  if (user && user.role !== 'admin' && m.created_by != null && Number(m.created_by) !== Number(user.id)) {
    const e = new Error('not_found'); e.status = 404; throw e;
  }
  const rows = db.prepare(`select ${m.cols.map(c => c.c).join(',')} from ${T(id)} limit ?`).all(limit || 1e9);
  return { cols: m.cols.map(c => ({ c: c.c, name: c.name, type: c.type })), rows: rows.map(r => m.cols.map(c => (r[c.c] == null ? '' : r[c.c]))), name: m.name };
}
// La couleur d'une carte enregistrée finit dans un attribut style : on n'accepte qu'un hexadécimal.
function safeColor(v) {
  const s = String(v == null ? '' : v).trim();
  return /^#[0-9a-f]{3,8}$/i.test(s) ? s : '#a855f7';
}
function savedCards(userId) {
  return db.prepare('select id,name,chain,color,icon from game_saves where user=? order by created desc limit 100').all(userId);
}

app.post('/api/game/open', auth('agent'), (req, res) => {
  const fname = decodeURIComponent(req.get('x-filename') || 'fichier.xlsx');
  if (!GAME.OK_EXT.test(fname)) return res.status(400).json({ error: 'bad_type' });
  const tmp = path.join(os.tmpdir(), 'sahl-g-' + crypto.randomBytes(10).toString('hex'));
  let size = 0, aborted = false; const out = fs.createWriteStream(tmp);
  req.on('data', d => { size += d.length; if (size > MAX_UPLOAD && !aborted) { aborted = true; req.unpipe(out); out.destroy(); fs.rm(tmp, () => {}); res.status(413).json({ error: 'too_big' }); req.destroy(); } });
  req.pipe(out);
  out.on('finish', () => {
    if (aborted) return;
    try { const f = GAME.register(req.user.id, fname, tmp, size); audit(req.user, 'game_open', fname); res.json({ file: f.id, name: f.name, rows: f.rows, size: f.size }); }
    catch (e) { fs.rm(tmp, () => {}); res.status(400).json({ error: 'bad_file', detail: e.message }); }
  });
});
app.get('/api/game/files', auth(), (req, res) => res.json(GAME.listFiles(req.user.id, req.user.role === 'admin')));
app.get('/api/game/data', auth(), wrap((req, res) => {
  const limit = Math.min(5000, Math.max(50, Number(req.query.limit) || 2000));
  const src = String(req.query.file || '');
  const ds = src.startsWith('t:') ? tableDataset(Number(src.slice(2)), limit, req.user) : GAME.dataset(src.replace(/^f:/, ''), limit, req.user);
  res.json({ cols: ds.cols, rows: ds.rows, name: ds.name, limit });
}));
// ---- combinations (Atelier « Jouer » and page « Croiser ») -------------------------------------
// The same work runs two ways: directly (POST /api/game/run, /api/flow/run — the answer is the file)
// or as a background job (POST /api/job) that reports its progress and keeps the file ready to download.
// P(stage, pct, next, info) records the progress and lets the server answer other requests in between.
const httpErr = (status, payload) => Object.assign(new Error(payload.error || 'error'), { status, payload });
const noP = async () => {};
const loadDs = (id, user) => { const s = String(id || ''); return s.startsWith('t:') ? tableDataset(Number(s.slice(2)), 0, user) : GAME.dataset(s.replace(/^f:/, ''), 0, user); };
function rowQuota(user, incoming, target) {
  const maxRows = Number(process.env.MAX_ROWS || 0), maxTable = Number(process.env.MAX_TABLE_ROWS || 0);
  if (maxRows) { const cur = db.prepare('select coalesce(sum(rows),0) n from tables_meta').get().n; if (cur + incoming > maxRows) return { error: 'quota_rows', rows: cur, incoming, limit: maxRows }; }
  if (target && maxTable && target.rows + incoming > maxTable) return { error: 'quota_table', rows: target.rows, incoming, limit: maxTable };
  if (!target) {
    const lim = Number((db.prepare('select max_rows from users where id=?').get(user.id) || {}).max_rows || 0);
    if (lim) { const cur = db.prepare('select coalesce(sum(rows),0) n from tables_meta where created_by=?').get(user.id).n; if (cur + incoming > lim) return { error: 'quota_user', rows: cur, incoming, limit: lim }; }
  }
  return null;
}
async function gameWork(user, body, P = noP, opts = {}) {
  const { file, chain = [], other, name, format, toTable } = body || {};
  if (!Array.isArray(chain) || chain.length > 40) throw new Error('bad_chain');
  const saved = savedCards(user.id);
  await P('read', 2, other ? 18 : 30, { name: String(file || '') });
  const ds = loadDs(file, user);
  if (!ds.cols.length) throw new Error('empty_source');
  let otherDs = null;
  if (other) { await P('read', 18, 30, { name: String(other) }); otherDs = loadDs(other, user); }
  const ctx = { other: () => otherDs, preview: false, saved };
  // card by card (same as CARDS.apply, without copying the rows at every step) so the progress moves with each card
  const steps = chain.filter(s => s && !s.off), base = 30, span = toTable ? 55 : 50;
  let cur = CARDS.clone(ds);
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    await P('card', base + Math.round((i / Math.max(1, steps.length)) * span), base + Math.round(((i + 1) / Math.max(1, steps.length)) * span), { n: i + 1, of: steps.length, card: step.card, rows: cur.rows.length });
    const c = CARDS.get(step.card, { saved });
    if (!c) throw new Error('carte inconnue: ' + step.card);
    if (c.custom) cur = CARDS.apply(cur, c.chain, ctx).ds;
    else { const o = c.run(cur, step.p || {}, ctx); if (o) cur = o; }
  }
  const out = cur;
  const what = `${ds.name || file} : ${chain.length} cartes, ${out.rows.length} lignes, colonnes : ${out.cols.map(c => c.name).join(', ').slice(0, 300)}`;
  if (toTable) {
    if (!out.cols.length) throw new Error('empty_result');
    if (out.rows.length > 1000000) throw new Error('too_many_rows');
    await P('table', 85, 99, { rows: out.rows.length });
    const tid = D.createTable(String(toTable || name || 'Atelier').slice(0, 120), 'atelier', out.cols.map(c => ({ name: c.name, type: c.type })), null, user.id);
    D.insertRows(tid, out.cols.map(c => c.c), null, out.rows.map(r => r.map(v => (v == null ? '' : v))));
    D.refreshCount(tid);
    audit(user, 'game_table', `${name || ''} ← ${what.replace(/ : \d+ cartes,/, ' :')}`);
    return { type: 'table', table: tid, rows: out.rows.length, cols: out.cols.length };
  }
  await P('write', 80, 99, { rows: out.rows.length });
  const r = GAME.buildOutput(out, { name: name || 'atelier', format });
  audit(user, 'game_run', `export ${r.filename} ← ${what}${opts.job ? ' (tâche)' : ''}`);
  return { type: 'file', filename: r.filename, format: r.format, buffer: r.buffer, rows: out.rows.length, cols: out.cols.length };
}
async function flowWork(user, body, P = noP, opts = {}) {
  const { nodes = [], main, links = [], name, format, toTable, appendTo, query } = body || {};
  if (!Array.isArray(nodes) || !nodes.length || nodes.length > 10 || !Array.isArray(links) || links.length > 20 || !nodes.includes(main)) throw new Error('bad_flow');
  const data = {};
  for (let i = 0; i < nodes.length; i++) {
    const sid = String(nodes[i]);
    await P('read', 2 + Math.round((i / nodes.length) * 33), 2 + Math.round(((i + 1) / nodes.length) * 33), { n: i + 1, of: nodes.length, name: sid });
    data[sid] = loadDs(sid, user);
  }
  const str = (v, n) => String(v == null ? '' : v).slice(0, n || 200);
  const cleanLinks = links.map((l, i) => ({
    id: str(l.id || i, 60), a: str(l.a), b: str(l.b), ca: str(l.ca), cb: str(l.cb), mode: str(l.mode || 'both', 20),
    join: FLOW.JOINS.includes(l.join) ? l.join : undefined,
    keys: Array.isArray(l.keys) ? l.keys.slice(0, 8).map(k => ({ ca: str(k && k.ca), cb: str(k && k.cb) })) : undefined,
  }));
  const total = Object.values(data).reduce((s, d) => s + d.rows.length, 0);
  await P('join', 35, 78, { rows: total, links: cleanLinks.length });
  let out;
  if (query && typeof query === 'object') {
    // requête « comme Access » : grille de champs, jointures, totaux, analyse croisée, doublons, union
    const fields = (Array.isArray(query.fields) ? query.fields : []).slice(0, 60).map(f => ({
      src: f.src != null ? str(f.src) : undefined, col: f.col != null ? str(f.col) : undefined, expr: f.expr != null ? str(f.expr, 500) : undefined,
      flag: f.flag != null ? str(f.flag, 60) : undefined, show: f.show !== false, sort: f.sort === 'asc' || f.sort === 'desc' ? f.sort : '',
      crit: str(f.crit, 300), or: str(f.or, 300), agg: FLOW.AGGS.includes(f.agg) ? f.agg : '', alias: str(f.alias, 80),
      xt: ['row', 'col', 'val'].includes(f.xt) ? f.xt : '', key: !!f.key,
    }));
    const top = query.top && Number(query.top.n) > 0 ? { n: Math.min(1e6, Number(query.top.n)), pct: !!query.top.pct } : null;
    out = FLOW.query(data, {
      type: FLOW.TYPES.includes(query.type) ? query.type : 'select', main: String(main), nodes: nodes.map(String), links: cleanLinks, fields,
      distinct: !!query.distinct, top, unionAll: query.unionAll !== false, unionSource: query.unionSource !== false,
      then: FLOW.TYPES.includes(query.then) ? query.then : 'select',
    }, { cap: 1000000 }).ds;
  } else {
    out = FLOW.run(data, { main: String(main), links: cleanLinks }).ds;
  }
  const what = `${nodes.map(id => data[id].name).join(' × ')} : ${out.rows.length} lignes, colonnes : ${out.cols.map(c => c.name).join(', ').slice(0, 300)}`;
  if (appendTo) {
    // requête Ajout : verser le résultat dans une table existante, colonne par colonne (même nom)
    const m = getMeta(Number(appendTo));
    // Une requête Ajout écrit dans une table : elle doit appartenir à l'utilisateur qui la lance.
    if (req.user.role !== 'admin' && m.created_by != null && Number(m.created_by) !== Number(req.user.id)) {
      const e = new Error('not_found'); e.status = 404; throw e;
    }
    if (!out.cols.length) throw new Error('empty_result');
    const over = rowQuota(user, out.rows.length, m); if (over) throw httpErr(413, over);
    const plan = out.cols.map(c => { const ex = m.cols.find(x => U.fold(x.name) === U.fold(c.name)); return ex ? ex.c : null; });
    const keep = plan.map((c, i) => (c ? i : -1)).filter(i => i >= 0);
    if (!keep.length) throw httpErr(409, { error: 'columns_mismatch', unknown: out.cols.map(c => c.name), cols: m.cols.map(c => ({ c: c.c, name: c.name })) });
    await P('table', 82, 99, { rows: out.rows.length });
    D.insertRows(m.id, keep.map(i => plan[i]), m.key_c, out.rows.map(r => keep.map(i => (r[i] == null ? '' : r[i]))));
    const n = D.refreshCount(m.id);
    const skipped = out.cols.filter((c, i) => !plan[i]).map(c => c.name);
    audit(user, 'flow_append', `${m.name} +${out.rows.length} ← ${what}`);
    return { type: 'append', table: m.id, tableName: m.name, rows: out.rows.length, total: n, skipped };
  }
  if (toTable) {
    if (!out.cols.length) throw new Error('empty_result');
    if (out.rows.length > 1000000) throw new Error('too_many_rows');
    const over = rowQuota(user, out.rows.length, null); if (over) throw httpErr(413, over);
    await P('table', 82, 99, { rows: out.rows.length });
    const tid = D.createTable(String(toTable || name || 'Croisement').slice(0, 120), 'croiser', out.cols.map(c => ({ name: c.name, type: c.type })), null, user.id);
    D.insertRows(tid, out.cols.map(c => c.c), null, out.rows.map(r => r.map(v => (v == null ? '' : v))));
    D.refreshCount(tid);
    audit(user, 'flow_table', `${name || ''} ← ${what}`);
    return { type: 'table', table: tid, rows: out.rows.length, cols: out.cols.length };
  }
  await P('write', 80, 99, { rows: out.rows.length });
  const r = GAME.buildOutput(out, { name: name || 'croisement', format });
  audit(user, 'flow_run', `export ${r.filename} ← ${what}${opts.job ? ' (tâche)' : ''}`);
  return { type: 'file', filename: r.filename, format: r.format, buffer: r.buffer, rows: out.rows.length, cols: out.cols.length };
}
const sendWork = (res, r) => {
  if (r.type !== 'file') { const { type, tableName, ...rest } = r; return res.json(rest); }
  res.set({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(r.filename)}`, 'X-Rows': String(r.rows), 'X-Format': r.format });
  res.send(r.buffer);
};
const direct = work => wrap(async (req, res) => {
  try { sendWork(res, await work(req.user, req.body)); } catch (e) { if (e.status) return res.status(e.status).json(e.payload); throw e; }
});
app.post('/api/game/run', auth('agent'), direct(gameWork));
// Croiser plusieurs fichiers (page « Croiser ») : même moteur que l'aperçu du navigateur, sur les fichiers entiers.
app.post('/api/flow/run', auth('agent'), direct(flowWork));

// Background jobs: progress bar + the result kept 30 minutes for « Télécharger »
const JOBS = new Map(), JOB_DIR = path.join(D.DATA_DIR, 'jobs'), JOB_TTL = 30 * 60 * 1000;
try { fs.rmSync(JOB_DIR, { recursive: true, force: true }); } catch (e) { /* first start */ }
fs.mkdirSync(JOB_DIR, { recursive: true });
const tick = () => new Promise(r => setImmediate(r));
const dropJob = j => { JOBS.delete(j.id); if (j.file) fs.rm(j.file, { force: true }, () => {}); };
setInterval(() => { const t = Date.now(); for (const j of JOBS.values()) if ((j.done || j.error) && t - j.end > JOB_TTL) dropJob(j); }, 60 * 1000).unref();
const jobView = j => ({
  id: j.id, kind: j.kind, stage: j.stage, pct: j.pct, next: j.next, info: j.info, done: j.done, error: j.error, payload: j.payload,
  elapsed: (j.end || Date.now()) - j.t0, result: j.result, expires: j.end ? j.end + JOB_TTL : null,
});
app.post('/api/job', auth('agent'), wrap(async (req, res) => {
  const { kind, ...body } = req.body || {};
  const work = kind === 'game' ? gameWork : kind === 'flow' ? flowWork : null;
  if (!work) throw new Error('bad_job');
  const mine = [...JOBS.values()].filter(j => j.user === req.user.id && !j.done && !j.error).length;
  if (mine >= 3) throw new Error('too_many_jobs');
  const j = { id: crypto.randomUUID(), user: req.user.id, kind, stage: 'start', pct: 0, next: 2, info: {}, done: false, error: null, t0: Date.now(), end: 0, result: null };
  JOBS.set(j.id, j);
  const P = async (stage, pct, next, info) => { Object.assign(j, { stage, pct, next, info: info || {} }); await tick(); };
  // start the work: it runs up to its first progress step, so the answer already says what comes first
  // (reading a big file keeps the server busy, so a later poll would only be answered once it is read)
  const running = work(req.user, body, P, { job: true });
  res.json(jobView(j));
  try {
    const r = await running;
    if (r.type === 'file') {
      j.file = path.join(JOB_DIR, j.id + '.bin');
      await fs.promises.writeFile(j.file, r.buffer);
      const { buffer, ...meta } = r; j.result = { ...meta, size: buffer.length };
    } else j.result = r;
    Object.assign(j, { stage: 'done', pct: 100, next: 100, done: true, end: Date.now() });
  } catch (e) {
    if (!e.status && !/^[a-z_]+$/.test(e.message || '')) console.error(e);
    Object.assign(j, { error: e.message || 'error', payload: e.payload || null, end: Date.now() });
  }
}));
const ownJob = (req, res) => { const j = JOBS.get(String(req.params.id)); if (!j || (j.user !== req.user.id && req.user.role !== 'admin')) { res.status(404).json({ error: 'not_found' }); return null; } return j; };
app.get('/api/job/:id', auth('agent'), (req, res) => { const j = ownJob(req, res); if (j) res.json(jobView(j)); });
app.get('/api/job/:id/file', auth('agent'), (req, res) => {
  const j = ownJob(req, res); if (!j) return;
  if (!j.done || !j.file || !fs.existsSync(j.file)) return res.status(410).json({ error: 'expired' });
  res.set({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(j.result.filename)}`, 'X-Rows': String(j.result.rows) });
  res.sendFile(j.file);
});
app.get('/api/game/saves', auth(), (req, res) => res.json(savedCards(req.user.id)));
app.post('/api/game/saves', auth('agent'), wrap((req, res) => {
  const { name, chain, color, icon } = req.body || {};
  if (!name || !Array.isArray(chain) || !chain.length) throw new Error('bad_save');
  const n = db.prepare('select count(*) c from game_saves where user=?').get(req.user.id).c;
  if (n >= 60) return res.status(409).json({ error: 'too_many_saves' });
  const info = db.prepare('insert into game_saves(name,chain,color,icon,user,created) values(?,?,?,?,?,?)')
    .run(String(name).slice(0, 60), JSON.stringify(chain.slice(0, 20)), safeColor(color), String(icon || 'star').slice(0, 20), req.user.id, now());
  audit(req.user, 'game_save_card', String(name).slice(0, 60));
  res.json({ id: Number(info.lastInsertRowid) });
}));
// edit one of my own cards: name, colour, picture, and/or its list of cards
app.put('/api/game/saves/:id', auth('agent'), wrap((req, res) => {
  const old = db.prepare('select * from game_saves where id=? and user=?').get(Number(req.params.id), req.user.id);
  if (!old) throw new Error('not_found');
  const { name, chain, color, icon } = req.body || {};
  if (chain != null && (!Array.isArray(chain) || !chain.length)) throw new Error('bad_save');
  if (name != null && !String(name).trim()) throw new Error('bad_save');
  db.prepare('update game_saves set name=?, chain=?, color=?, icon=? where id=?').run(
    name != null ? String(name).trim().slice(0, 60) : old.name,
    chain != null ? JSON.stringify(chain.slice(0, 20)) : old.chain,
    color != null ? safeColor(color) : old.color,
    icon != null ? String(icon).slice(0, 20) : old.icon, old.id);
  audit(req.user, 'game_edit_card', `${old.name}${name != null && String(name).trim() !== old.name ? ' → ' + String(name).trim().slice(0, 60) : ''}`);
  res.json({ ok: true });
}));
app.delete('/api/game/saves/:id', auth(), (req, res) => {
  db.prepare('delete from game_saves where id=? and user=?').run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});
app.get('/api/game/progress', auth(), (req, res) => {
  const p = db.prepare('select * from game_progress where user=?').get(req.user.id);
  res.json(p ? { xp: p.xp, level: p.level, used: JSON.parse(p.used || '[]'), trophies: JSON.parse(p.trophies || '[]') } : { xp: 0, level: 'Débutant', used: [], trophies: [] });
});
app.post('/api/game/progress', auth(), wrap((req, res) => {
  const { xp, level, used, trophies } = req.body || {};
  const x = Math.max(0, Math.min(1e7, Number(xp) || 0));
  const u = JSON.stringify((Array.isArray(used) ? used : []).slice(0, 400));
  const t = JSON.stringify((Array.isArray(trophies) ? trophies : []).slice(0, 100));
  db.prepare(`insert into game_progress(user,xp,level,used,trophies,updated) values(?,?,?,?,?,?)
    on conflict(user) do update set xp=excluded.xp, level=excluded.level, used=excluded.used, trophies=excluded.trophies, updated=excluded.updated`)
    .run(req.user.id, x, String(level || 'Débutant').slice(0, 40), u, t, now());
  res.json({ ok: true });
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));
/* ---------- printable version (print / PDF via the browser) ---------- */
app.get('/print/:id', auth(), wrap((req, res) => {
  const m = getMeta(req.params.id);
  let spec = {};
  try { spec = JSON.parse(String(req.query.spec || '{}')) || {}; } catch (e) { spec = {}; }
  const lim = Math.min(5000, Math.max(1, Number(req.query.limit) || 2000));
  const w = compileWhere(m, spec);
  const total = db.prepare(`select count(*) n from ${T(m.id)} where ${w.sql}`).get(...w.params).n;
  const rows = db.prepare(`select ${m.cols.map(c => c.c).join(',')} from ${T(m.id)} where ${w.sql} order by ${orderBy(m, spec)} limit ?`).all(...w.params, lim);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fr = (spec.filters || []).map(f => { const c = m.cols.find(x => x.c === f.c); return c ? `${esc(c.name)} ${esc(f.op || '?')} ${esc(f.v || '')}` : ''; }).filter(Boolean);
  const ar = req.query.lang === 'ar';
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.set('Cache-Control', 'no-store');
  res.send(`<!doctype html><html lang="${ar ? 'ar' : 'fr'}" dir="${ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>${esc(m.name)}</title><style>
@page{size:A4 landscape;margin:10mm}
body{font:11px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#111;margin:0;padding:16px}
h1{font-size:16px;margin:0 0 4px}.sub{color:#555;font-size:10px;margin-bottom:10px}
table{border-collapse:collapse;width:100%}
th,td{border:1px solid #bbb;padding:3px 5px;text-align:start;vertical-align:top}
thead{display:table-header-group}thead th{background:#eee;font-size:10px}
tr{break-inside:avoid}td.nin{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:9.5px}
.bar{margin-bottom:10px}button{padding:6px 14px;font-size:12px;margin-inline-end:6px}
@media print{.bar{display:none}body{padding:0}}
</style></head><body>
<div class="bar"><button onclick="print()">${ar ? 'طباعة' : 'Imprimer / PDF'}</button><button onclick="history.back()">${ar ? 'رجوع' : 'Retour'}</button></div>
<h1>${esc(m.name)}</h1>
<div class="sub">${total} ${ar ? 'سطر' : 'ligne(s)'}${rows.length < total ? ` — ${rows.length} ${ar ? 'مطبوعة' : 'imprimées'}` : ''} · ${new Date().toLocaleString('fr-DZ')}${fr.length ? ` · ${ar ? 'تصفية' : 'Filtres'} : ${fr.join(' ; ')}` : ''} · Sahl</div>
<table><thead><tr><th style="width:34px">#</th>${m.cols.map(c => `<th>${esc(c.name)}</th>`).join('')}</tr></thead><tbody>
${rows.map((r, i) => `<tr><td>${i + 1}</td>${m.cols.map(c => `<td${c.c === m.key_c ? ' class="nin"' : ''}>${esc(r[c.c])}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></body></html>`);
}));

app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

if (require.main === module) {
  SAFE.startDailyBackup();
  setInterval(() => { try { pruneAudit(Number(process.env.AUDIT_KEEP_DAYS || 365)); } catch (e) { /* never fatal */ } }, 24 * 3600e3).unref();
  app.listen(PORT, () => console.log(`Combo 1.1 running on http://localhost:${PORT}`));
}
module.exports = app;
