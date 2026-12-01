'use strict';
// Platform: organizations, accounts, sessions, one-time tokens.
// Each organization's data lives in its own folder: DATA_DIR/orgs/<id>/ (sahl.db, files/, backups/).
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const ctx = require('./ctx');
const D = require('./db');

const DATA_DIR = D.DATA_DIR;
const ORGS_DIR = path.join(DATA_DIR, 'orgs');
fs.mkdirSync(ORGS_DIR, { recursive: true });
const pdb = new DatabaseSync(path.join(DATA_DIR, 'platform.db'));
pdb.exec('pragma journal_mode=WAL; pragma synchronous=NORMAL; pragma foreign_keys=ON; pragma busy_timeout=5000;');
const now = () => Date.now();
const sha = x => crypto.createHash('sha256').update(String(x)).digest('hex');

const QUOTA_MB = Number(process.env.DEFAULT_QUOTA_MB || 2048);
const QUOTA_ROWS = Number(process.env.DEFAULT_QUOTA_ROWS || 3000000);

const PMIGRATIONS = [
  () => pdb.exec(`
    create table orgs(id integer primary key, name text not null, lang text default 'fr', status text default 'active',
      quota_mb int, quota_rows int, created_at int);
    create table users(id integer primary key, org_id int not null references orgs(id) on delete cascade, email text not null unique collate nocase,
      name text, role text not null, pass text not null, lang text default 'fr', active int default 1, verified int default 0,
      failed int default 0, locked_until int default 0, created_at int, last_login int);
    create index users_org on users(org_id);
    create table sessions(token text primary key, user_id int not null references users(id) on delete cascade, expires int not null, created_at int, ip text, ua text);
    create table tokens(id integer primary key, kind text not null, hash text not null unique, user_id int, org_id int, email text, role text,
      expires int not null, used_at int, created_at int, created_by int);`),
  // 2: game progress (XP, badges, discovered cards) per person
  () => pdb.exec('alter table users add column game text'),
];
(function migrate() {
  const cur = pdb.prepare('pragma user_version').get().user_version;
  for (let v = cur; v < PMIGRATIONS.length; v++) {
    pdb.exec('begin');
    try { PMIGRATIONS[v](); pdb.exec(`pragma user_version=${v + 1}`); pdb.exec('commit'); } catch (e) { pdb.exec('rollback'); throw e; }
  }
})();

/* ---------- organization databases ---------- */
const conns = new Map(); // orgId -> { db, dir, at }
const MAX_OPEN = Number(process.env.MAX_OPEN_ORGS || 200);
function openOrg(id) {
  id = Number(id);
  let c = conns.get(id);
  if (c) { c.at = now(); return c; }
  const dir = path.join(ORGS_DIR, String(id));
  fs.mkdirSync(dir, { recursive: true });
  const conn = new DatabaseSync(path.join(dir, 'sahl.db'));
  conn.exec('pragma journal_mode=WAL; pragma synchronous=NORMAL; pragma busy_timeout=5000;');
  D.registerFunctions(conn);
  c = { db: conn, dir, at: now() };
  ctx.run({ db: conn, dir, org: { id } }, () => D.migrate());
  conns.set(id, c);
  if (conns.size > MAX_OPEN) { // close the least recently used
    const [oldId, old] = [...conns].sort((a, b) => a[1].at - b[1].at)[0];
    try { old.db.close(); } catch (e) { /* ignore */ } conns.delete(oldId);
  }
  return c;
}
const getOrg = id => pdb.prepare('select * from orgs where id=?').get(Number(id));
// Run fn with this organization's database as the current one.
function withOrg(orgId, fn) { const c = openOrg(orgId); return ctx.run({ db: c.db, dir: c.dir, org: getOrg(orgId) }, fn); }
const orgIds = () => pdb.prepare("select id from orgs where status<>'deleted'").all().map(x => x.id);

function createOrg(name, lang) {
  return Number(pdb.prepare('insert into orgs(name,lang,status,quota_mb,quota_rows,created_at) values(?,?,?,?,?,?)')
    .run(String(name).trim().slice(0, 120), ['fr', 'ar', 'en'].includes(lang) ? lang : 'fr', 'active', QUOTA_MB, QUOTA_ROWS, now()).lastInsertRowid);
}
function deleteOrg(id) {
  id = Number(id);
  const c = conns.get(id); if (c) { try { c.db.close(); } catch (e) { /* ignore */ } conns.delete(id); }
  fs.rmSync(path.join(ORGS_DIR, String(id)), { recursive: true, force: true });
  pdb.prepare('delete from tokens where org_id=?').run(id);
  pdb.prepare('delete from orgs where id=?').run(id); // users and sessions cascade
}
function closeAll() { for (const [, c] of conns) { try { c.db.close(); } catch (e) { /* ignore */ } } conns.clear(); try { pdb.close(); } catch (e) { /* ignore */ } }

/* ---------- usage: counts are always fresh; disk size (slower to measure) is cached briefly ---------- */
const sizeCache = new Map();
function dirSize(d) { let n = 0; if (!fs.existsSync(d)) return 0; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); n += e.isDirectory() ? dirSize(p) : fs.statSync(p).size; } return n; }
function usage(orgId, fresh) {
  const dir = path.join(ORGS_DIR, String(orgId));
  const hit = sizeCache.get(orgId);
  let bytes = hit && !fresh && now() - hit.at < 60e3 ? hit.bytes : null;
  if (bytes == null) { bytes = dirSize(dir); sizeCache.set(orgId, { at: now(), bytes }); }
  return withOrg(orgId, () => {
    const t = D.db.prepare('select count(*) tables, coalesce(sum(rows),0) rows from tables_meta').get();
    return { tables: t.tables, rows: t.rows, bytes, users: pdb.prepare('select count(*) n from users where org_id=?').get(orgId).n };
  });
}
const addBytes = (orgId, n) => { const h = sizeCache.get(orgId); if (h) h.bytes += n; };
function checkQuota(orgId, { addBytes = 0, addRows = 0 } = {}) {
  const o = getOrg(orgId); const u = usage(orgId);
  if (o.quota_mb && u.bytes + addBytes > o.quota_mb * 1048576) throw new Error('quota_storage');
  if (o.quota_rows && u.rows + addRows > o.quota_rows) throw new Error('quota_rows');
}

/* ---------- one-time tokens (email verification, password reset, invitations) ---------- */
function newToken(kind, fields, hours) {
  const raw = crypto.randomBytes(32).toString('base64url');
  pdb.prepare('insert into tokens(kind,hash,user_id,org_id,email,role,expires,created_at,created_by) values(?,?,?,?,?,?,?,?,?)')
    .run(kind, sha(raw), fields.user_id ?? null, fields.org_id ?? null, fields.email ?? null, fields.role ?? null, now() + hours * 3600e3, now(), fields.created_by ?? null);
  return raw;
}
function readToken(kind, raw) {
  const t = pdb.prepare('select * from tokens where kind=? and hash=?').get(kind, sha(raw || ''));
  if (!t || t.used_at || t.expires < now()) return null;
  return t;
}
const useToken = id => pdb.prepare('update tokens set used_at=? where id=?').run(now(), id);

/* ---------- upgrade from the single-organization version (DATA_DIR/sahl.db) ---------- */
(function legacy() {
  const old = path.join(DATA_DIR, 'sahl.db');
  if (!fs.existsSync(old) || pdb.prepare('select count(*) n from orgs').get().n) return;
  console.log('Upgrading single-organization data to the multi-organization layout…');
  const src = new DatabaseSync(old);
  let users = [];
  try { users = src.prepare('select * from users').all(); } catch (e) { /* no users table */ }
  src.close();
  const id = createOrg(process.env.LEGACY_ORG_NAME || 'Mon organisation', 'fr');
  const dir = path.join(ORGS_DIR, String(id)); fs.mkdirSync(dir, { recursive: true });
  for (const ext of ['', '-wal', '-shm']) if (fs.existsSync(old + ext)) fs.renameSync(old + ext, path.join(dir, 'sahl.db' + ext));
  for (const sub of ['files', 'backups']) if (fs.existsSync(path.join(DATA_DIR, sub))) fs.renameSync(path.join(DATA_DIR, sub), path.join(dir, sub));
  withOrg(id, () => {
    try { D.db.prepare('update files set path = replace(path, ?, ?)').run(path.join(DATA_DIR, 'files'), path.join(dir, 'files')); } catch (e) { /* no files table yet */ }
  });
  for (const u of users) {
    const email = /@/.test(u.username) ? u.username : `${u.username}@local.invalid`;
    pdb.prepare('insert or ignore into users(id,org_id,email,name,role,pass,lang,active,verified,created_at) values(?,?,?,?,?,?,?,?,1,?)')
      .run(u.id, id, email, u.name, u.role, u.pass, u.lang || 'fr', u.active ?? 1, u.created_at || now());
  }
  console.log(`Upgrade done: organization #${id}, ${users.length} user(s). Usernames without @ now sign in as <username>@local.invalid.`);
})();

module.exports = { pdb, sha, now, openOrg, getOrg, withOrg, orgIds, createOrg, deleteOrg, closeAll, usage, addBytes, checkQuota, newToken, readToken, useToken, ORGS_DIR };
