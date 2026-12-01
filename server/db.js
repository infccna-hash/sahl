'use strict';
// Database: app tables + one SQLite table per imported dataset (t_<id>).
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { norm, fold, d8 } = require('./util');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'sahl.db'));

db.exec(`
pragma journal_mode=WAL;
pragma synchronous=NORMAL;
pragma foreign_keys=ON;
create table if not exists users(id integer primary key, username text unique not null, name text, role text not null,
  pass text not null, lang text default 'fr', active int default 1, failed int default 0, locked_until int default 0, created_at int);
create table if not exists sessions(token text primary key, user_id int not null, expires int not null);
create table if not exists tables_meta(id integer primary key, name text not null, source text, cols text not null,
  key_c text, rows int default 0, created_by int, created_at int, updated_at int);
create table if not exists queries(id integer primary key, name text not null, kind text default 'filter', spec text not null,
  created_by int, created_at int);
create table if not exists audit(id integer primary key, ts int, user_id int, username text, action text, detail text);
create index if not exists audit_ts on audit(ts);
create table if not exists trash(id integer primary key, table_id int, table_name text, cols text, keyc text, nin text,
  rowjson text, reason text, by_user text, ts int);
create index if not exists trash_ts on trash(ts);
`);

/* ---------- schema migrations (pragma user_version) ----------
   The app must survive an update on a database that already holds data:
   every structural change is a numbered step applied once, at boot. */
function hasColumn(table, col) {
  return db.prepare(`pragma table_info(${table})`).all().some(c => c.name === col);
}
const MIGRATIONS = [
  // 1 -> session metadata (shown in "mes sessions", needed to revoke them one by one)
  () => {
    for (const [col, type] of [['created', 'int default 0'], ['ua', 'text'], ['ip', 'text']]) {
      if (!hasColumn('sessions', col)) db.exec(`alter table sessions add column ${col} ${type}`);
    }
  },
  // 2 -> per-user storage quota (0 = no personal limit)
  () => {
    if (!hasColumn('users', 'max_rows')) db.exec('alter table users add column max_rows int default 0');
  },
  // 3 -> atelier : bibliothèque de fichiers, cartes personnalisées, progression
  () => {
    db.exec(`create table if not exists game_files (
      id text primary key, name text, path text, size int, rows int, user int, created int)`);
    db.exec(`create table if not exists game_saves (
      id integer primary key autoincrement, name text, chain text, color text, icon text,
      user int, created int)`);
    db.exec(`create table if not exists game_progress (
      user integer primary key, xp int default 0, level text, used text, trophies text, updated int)`);
    db.exec('create index if not exists game_files_user on game_files(user)');
  },
];
function migrate() {
  const v = Number((db.prepare('pragma user_version').get() || {}).user_version || 0);
  for (let i = v; i < MIGRATIONS.length; i++) {
    db.exec('begin');
    try { MIGRATIONS[i](); db.exec(`pragma user_version=${i + 1}`); db.exec('commit'); }
    catch (e) { db.exec('rollback'); throw e; }
  }
  return MIGRATIONS.length;
}
migrate();

// SQL helpers usable inside queries
db.function('fold', { deterministic: true }, v => fold(v));
db.function('d8', { deterministic: true }, v => d8(v));
db.function('nin', { deterministic: true }, v => norm(v));
// day <-> month swap for text dates written MM/DD by a foreign Excel
db.function('swapd', { deterministic: true }, v => {
  const m = String(v ?? '').trim().match(/^(\d{1,2})([\/.\-])(\d{1,2})([\/.\-])(\d{2,4})$/);
  return m ? m[3] + m[2] + m[1] + m[4] + m[5] : v;
});
db.function('age', { deterministic: false }, v => {
  const d = d8(v); if (!d) return null;
  const now = new Date(); const y = +d.slice(0, 4), m = +d.slice(4, 6), dd = +d.slice(6, 8);
  let a = now.getFullYear() - y; if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < dd)) a--;
  return a;
});
db.function('num', { deterministic: true }, v => {
  const s = String(v ?? '').replace(/\s/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
});

const now = () => Date.now();
const T = id => `t_${Number(id)}`;          // data table name (id is always an integer)

function meta(id) {
  const m = db.prepare('select * from tables_meta where id=?').get(Number(id));
  if (!m) return null;
  m.cols = JSON.parse(m.cols);
  return m;
}
function allMeta() {
  return db.prepare('select id,name,source,rows,key_c,cols,created_at,updated_at,created_by from tables_meta order by updated_at desc').all()
    .map(m => ({ ...m, cols: JSON.parse(m.cols) }));
}
function saveCols(id, cols) { db.prepare('update tables_meta set cols=?, updated_at=? where id=?').run(JSON.stringify(cols), now(), id); }
function refreshCount(id) {
  const n = db.prepare(`select count(*) n from ${T(id)}`).get().n;
  db.prepare('update tables_meta set rows=?, updated_at=? where id=?').run(n, now(), id);
  return n;
}

// Create an empty data table; cols = [{name,type}] -> stored as c0..cn
function createTable(name, source, cols, keyIdx, userId) {
  const info = db.prepare('insert into tables_meta(name,source,cols,key_c,rows,created_by,created_at,updated_at) values(?,?,?,?,0,?,?,?)')
    .run(name, source || '', '[]', null, userId, now(), now());
  const id = Number(info.lastInsertRowid);
  const c = cols.map((x, i) => ({ name: x.name, c: 'c' + i, type: x.type || 'text' }));
  db.exec(`create table ${T(id)} (_id integer primary key, _nin text, ${c.map(x => `${x.c} text`).join(',')})`);
  db.exec(`create index ${T(id)}_nin on ${T(id)}(_nin)`);
  db.prepare('update tables_meta set cols=?, key_c=? where id=?').run(JSON.stringify(c), keyIdx != null && c[keyIdx] ? c[keyIdx].c : null, id);
  return id;
}

function addColumn(id, name, type) {
  const m = meta(id);
  const used = new Set(m.cols.map(c => c.c)); let k = m.cols.length; while (used.has('c' + k)) k++;
  const col = { name, c: 'c' + k, type: type || 'text' };
  db.exec(`alter table ${T(id)} add column ${col.c} text`);
  m.cols.push(col); saveCols(id, m.cols);
  return col;
}

function insertRows(id, cs, keyC, rows, tbl) {
  // cs: column codes in the same order as each row's values; tbl: optional staging table
  const ph = cs.map(() => '?').join(',');
  const st = db.prepare(`insert into ${tbl || T(id)} (_nin${cs.length ? ',' + cs.join(',') : ''}) values (?${cs.length ? ',' + ph : ''})`);
  const ki = cs.indexOf(keyC);
  db.exec('begin');
  try {
    for (const r of rows) st.run(ki >= 0 ? norm(r[ki]) : null, ...cs.map((c, i) => r[i] == null ? '' : String(r[i])));
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

function dropTable(id) {
  db.exec(`drop table if exists ${T(id)}`);
  db.prepare('delete from tables_meta where id=?').run(id);
}

// Journal retention: keeps the audit table from growing without bound.
function pruneAudit(days) {
  const cut = now() - Math.max(1, Number(days) || 365) * 864e5;
  const info = db.prepare('delete from audit where ts < ?').run(cut);
  return Number(info.changes || 0);
}

function audit(user, action, detail) {
  db.prepare('insert into audit(ts,user_id,username,action,detail) values(?,?,?,?,?)')
    .run(now(), user ? user.id : null, user ? user.username : 'system', action, typeof detail === 'string' ? detail : JSON.stringify(detail || ''));
}

/* ---------- query compiler: user filter spec -> safe SQL ---------- */
// spec = { q, match:'all'|'any', filters:[{c, op, v, v2}], sort:{c,dir} }
function colExpr(m, c, alias) {
  const a = alias ? alias + '.' : '';
  if (c === '_nin') return a + '_nin';
  const col = m.cols.find(x => x.c === c);
  if (!col) throw new Error('Unknown column');
  return a + col.c;
}
const likeEsc = s => String(s).replace(/[\\%_]/g, x => '\\' + x);

function compileWhere(m, spec, alias) {
  const where = [], params = [];
  const s = spec || {};
  if (s.q && String(s.q).trim()) {
    const q = '%' + likeEsc(fold(s.q)) + '%';
    const parts = m.cols.map(c => `fold(${colExpr(m, c.c, alias)}) like ? escape '\\'`);
    if (parts.length) { where.push('(' + parts.join(' or ') + ')'); m.cols.forEach(() => params.push(q)); }
  }
  const fp = [];
  for (const f of (s.filters || [])) {
    if (!f || !f.c || !f.op) continue;
    const e = colExpr(m, f.c, alias);
    const v = f.v == null ? '' : String(f.v);
    switch (f.op) {
      case 'contains': fp.push([`fold(${e}) like ? escape '\\'`, ['%' + likeEsc(fold(v)) + '%']]); break;
      case 'not_contains': fp.push([`fold(${e}) not like ? escape '\\'`, ['%' + likeEsc(fold(v)) + '%']]); break;
      case 'starts': fp.push([`fold(${e}) like ? escape '\\'`, [likeEsc(fold(v)) + '%']]); break;
      case 'equals': fp.push([`fold(${e}) = ?`, [fold(v)]]); break;
      case 'not_equals': fp.push([`fold(${e}) <> ?`, [fold(v)]]); break;
      case 'empty': fp.push([`(${e} is null or trim(${e})='')`, []]); break;
      case 'not_empty': fp.push([`(${e} is not null and trim(${e})<>'')`, []]); break;
      case 'in': {
        const list = v.split(/[\n,;]+/).map(x => fold(x)).filter(Boolean).slice(0, 5000);
        if (list.length) fp.push([`fold(${e}) in (${list.map(() => '?').join(',')})`, list]); break;
      }
      case 'gt': fp.push([`num(${e}) > ?`, [Number(v.replace(',', '.'))]]); break;
      case 'lt': fp.push([`num(${e}) < ?`, [Number(v.replace(',', '.'))]]); break;
      case 'between': fp.push([`num(${e}) between ? and ?`, [Number(v.replace(',', '.')), Number(String(f.v2 ?? '').replace(',', '.'))]]); break;
      case 'date_after': fp.push([`d8(${e}) <> '' and d8(${e}) > ?`, [require('./util').d8(v)]]); break;
      case 'date_before': fp.push([`d8(${e}) <> '' and d8(${e}) < ?`, [require('./util').d8(v)]]); break;
      case 'age_gt': fp.push([`age(${e}) > ?`, [Number(v)]]); break;
      case 'age_lt': fp.push([`age(${e}) < ?`, [Number(v)]]); break;
      case 'age_between': fp.push([`age(${e}) between ? and ?`, [Number(v), Number(f.v2)]]); break;
      case 'nin_invalid': fp.push([`(length(nin(${e}))<>18 or nin(${e}) glob '*[^0-9]*')`, []]); break;
      case 'nin_valid': fp.push([`(length(nin(${e}))=18 and nin(${e}) not glob '*[^0-9]*')`, []]); break;
      case 'duplicate': fp.push([`fold(${e}) in (select fold(${colExpr(m, f.c)}) from ${T(m.id)} where trim(${colExpr(m, f.c)})<>'' group by fold(${colExpr(m, f.c)}) having count(*)>1)`, []]); break;
      default: throw new Error('Unknown filter');
    }
  }
  if (fp.length) {
    where.push('(' + fp.map(x => x[0]).join(s.match === 'any' ? ' or ' : ' and ') + ')');
    fp.forEach(x => params.push(...x[1]));
  }
  return { sql: where.length ? where.join(' and ') : '1=1', params };
}

function orderBy(m, spec, alias) {
  const s = spec && spec.sort;
  if (!s || !s.c) return `${alias ? alias + '.' : ''}_id`;
  const col = m.cols.find(x => x.c === s.c);
  if (!col) return `${alias ? alias + '.' : ''}_id`;
  const e = colExpr(m, s.c, alias);
  const dir = s.dir === 'desc' ? 'desc' : 'asc';
  if (col.type === 'number') return `num(${e}) ${dir}, ${e} ${dir}`;
  if (col.type === 'date') return `d8(${e}) ${dir}`;
  return `${e} collate nocase ${dir}`;
}

module.exports = { db, DATA_DIR, meta, allMeta, saveCols, refreshCount, createTable, addColumn, insertRows, dropTable, audit, pruneAudit, compileWhere, orderBy, T, now, likeEsc };
