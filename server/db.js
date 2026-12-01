'use strict';
// Database: app tables + one SQLite table per imported dataset.
//   t_<id>  the stored rows (writes go here)
//   v_<id>  the same rows minus those in the trash (every read goes here)
// Nothing a user does deletes rows for good: rows get a trash id in _del and can be restored.
const path = require('node:path');
const fs = require('node:fs');
const { norm, fold, d8, skey, KEY_KINDS } = require('./util');
const { db, store } = require('./ctx');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const orgDir = () => store().dir;   // this organization's folder (database, files, backups)

// SQL helpers, registered on every organization database when it is opened
function registerFunctions(conn) {
  conn.function('fold', { deterministic: true }, v => fold(v));
  conn.function('d8', { deterministic: true }, v => d8(v));
  conn.function('nin', { deterministic: true }, v => norm(v));
  conn.function('skey', { deterministic: true, varargs: true }, (kind, ...vals) => skey(kind, ...vals));
  conn.function('age', { deterministic: false }, v => {
    const d = d8(v); if (!d) return null;
    const now = new Date(); const y = +d.slice(0, 4), m = +d.slice(4, 6), dd = +d.slice(6, 8);
    let a = now.getFullYear() - y; if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < dd)) a--;
    return a;
  });
  conn.function('num', { deterministic: true }, v => {
    const s = String(v ?? '').replace(/\s/g, '').replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
  });
}

const now = () => Date.now();
const T = id => `t_${Number(id)}`;   // stored rows (id is always an integer)
const V = id => `v_${Number(id)}`;   // live rows

/* ---------- migrations: numbered, applied once, in order (per organization database) ---------- */
const MIGRATIONS = [
  // 1: base schema
  () => db.exec(`
    create table if not exists tables_meta(id integer primary key, name text not null, source text, cols text not null,
      key_c text, rows int default 0, created_by int, created_at int, updated_at int);
    create table if not exists queries(id integer primary key, name text not null, kind text default 'filter', spec text not null,
      created_by int, created_at int);
    create table if not exists audit(id integer primary key, ts int, user_id int, username text, action text, detail text);
    create index if not exists audit_ts on audit(ts);`),
  // 2: trash + import history + live-row views
  () => {
    db.exec(`
      create table if not exists trash(id integer primary key, table_id int, ts int, user_id int, username text, reason text, n int);
      create table if not exists imports(id integer primary key, table_id int, ts int, user_id int, username text, file text,
        mode text, rows int default 0, status text default 'running', trash_id int);`);
    for (const { id } of db.prepare('select id from tables_meta').all()) {
      const have = db.prepare(`pragma table_info(${T(id)})`).all().map(c => c.name);
      if (!have.includes('_del')) db.exec(`alter table ${T(id)} add column _del integer`);
      if (!have.includes('_imp')) db.exec(`alter table ${T(id)} add column _imp integer`);
      db.exec(`create index if not exists ${T(id)}_del on ${T(id)}(_del); drop view if exists ${V(id)}; create view ${V(id)} as select * from ${T(id)} where _del is null`);
    }
  },
  // 3: settings (last backup time, etc.)
  () => db.exec('create table if not exists settings(k text primary key, v text)'),
  // 4: file library, deleted columns kept aside, edit journal (undo)
  () => db.exec(`
    create table if not exists files(id integer primary key, folder text default '', name text not null, size int, sha text, path text not null,
      source text, table_id int, user_id int, username text, ts int, deleted_at int);
    create index if not exists files_folder on files(folder);
    alter table tables_meta add column trash_cols text default '[]';
    create table if not exists edit_batches(id integer primary key, table_id int, ts int, user_id int, username text, kind text, label text, n int default 0, undone int default 0);
    create table if not exists edits(batch_id int, row_id int, col text, old text);
    create index if not exists edits_b on edits(batch_id);`),
  // 5: identifiers become generic: one or several columns + how to compare them. Existing tables keep NIN.
  () => {
    db.exec('alter table tables_meta add column key_spec text');
    db.exec(`update tables_meta set key_spec = json_object('cols', json_array(key_c), 'kind', 'nin') where key_c is not null`);
  },
  // 6: game workshop: custom cards (saved combos) shared inside the organization
  () => db.exec(`create table cards(id integer primary key, name text not null, emoji text, color text, steps text not null,
    user_id int, username text, uses int default 0, ts int)`),
];
function migrate() {
  const cur = db.prepare('pragma user_version').get().user_version;
  for (let v = cur; v < MIGRATIONS.length; v++) {
    db.exec('begin');
    try { MIGRATIONS[v](); db.exec(`pragma user_version=${v + 1}`); db.exec('commit'); }
    catch (e) { db.exec('rollback'); throw e; }
  }
}

const setting = (k, v) => v === undefined ? (db.prepare('select v from settings where k=?').get(k) || {}).v
  : db.prepare('insert into settings(k,v) values(?,?) on conflict(k) do update set v=excluded.v').run(k, String(v));

/* ---------- identifier of a table ---------- */
// m.key = { cols: ['c0', ...], kind: 'nin'|'digits'|'phone'|'email'|'text' } or null
function cleanKey(m, key) {
  if (!key || !Array.isArray(key.cols)) return null;
  const cols = key.cols.filter(c => m.cols.some(x => x.c === c)).slice(0, 5);
  if (!cols.length) return null;
  return { cols, kind: KEY_KINDS.includes(key.kind) ? key.kind : 'text' };
}
// SQL expression computing the normalized identifier of a row (column codes are always c<number>)
function keySql(m, alias) {
  const k = m.key; if (!k) return 'null';
  const a = alias ? alias + '.' : '';
  return `skey('${k.kind}'${k.cols.map(c => `, ${a}${c}`).join('')})`;
}
const keyOf = (m, row) => m.key ? skey(m.key.kind, ...m.key.cols.map(c => row[c])) : null;
function setKey(id, key) {
  const m = meta(id); const k = cleanKey(m, key);
  db.prepare('update tables_meta set key_spec=?, key_c=?, updated_at=? where id=?').run(k ? JSON.stringify(k) : null, k ? k.cols[0] : null, now(), m.id);
  const m2 = meta(id);
  db.exec(`update ${T(id)} set _nin=${keySql(m2)}`);
  return m2;
}

function meta(id) {
  const m = db.prepare('select * from tables_meta where id=?').get(Number(id));
  if (!m) return null;
  m.cols = JSON.parse(m.cols);
  m.trash_cols = JSON.parse(m.trash_cols || '[]');
  m.key = m.key_spec ? JSON.parse(m.key_spec) : null;
  if (m.key) m.key.cols = m.key.cols.filter(c => m.cols.some(x => x.c === c));
  if (m.key && !m.key.cols.length) m.key = null;
  m.key_c = m.key ? m.key.cols[0] : null;
  return m;
}
function allMeta() {
  return db.prepare('select id from tables_meta order by updated_at desc').all().map(x => meta(x.id));
}
function saveCols(id, cols) { db.prepare('update tables_meta set cols=?, updated_at=? where id=?').run(JSON.stringify(cols), now(), id); }
function refreshCount(id) {
  const n = db.prepare(`select count(*) n from ${V(id)}`).get().n;
  db.prepare('update tables_meta set rows=?, updated_at=? where id=?').run(n, now(), id);
  return n;
}

// Create an empty data table; cols = [{name,type}] -> stored as c0..cn
// key: { idx: [column positions], kind } or null (no identifier)
function createTable(name, source, cols, key, userId) {
  const info = db.prepare('insert into tables_meta(name,source,cols,key_c,rows,created_by,created_at,updated_at) values(?,?,?,?,0,?,?,?)')
    .run(name, source || '', '[]', null, userId, now(), now());
  const id = Number(info.lastInsertRowid);
  const c = cols.map((x, i) => ({ name: x.name, c: 'c' + i, type: x.type || 'text' }));
  db.exec(`create table ${T(id)} (_id integer primary key, _nin text, _del integer, _imp integer${c.map(x => `, ${x.c} text`).join('')})`);
  db.exec(`create index ${T(id)}_nin on ${T(id)}(_nin); create index ${T(id)}_del on ${T(id)}(_del); create view ${V(id)} as select * from ${T(id)} where _del is null`);
  const kc = key && Array.isArray(key.idx) ? key.idx.filter(i => c[i]).map(i => c[i].c) : [];
  const spec = kc.length ? { cols: kc, kind: KEY_KINDS.includes(key.kind) ? key.kind : 'text' } : null;
  db.prepare('update tables_meta set cols=?, key_c=?, key_spec=? where id=?').run(JSON.stringify(c), spec ? kc[0] : null, spec ? JSON.stringify(spec) : null, id);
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

function insertRows(id, cs, rows, imp) {
  // cs: column codes in the same order as each row's values (null = ignore that value); the identifier is computed from the table's key
  const keep = cs.map((c, i) => c ? i : -1).filter(i => i >= 0);
  const codes = keep.map(i => cs[i]);
  const m = meta(id);
  const kIdx = m.key ? m.key.cols.map(c => cs.indexOf(c)) : [];
  const keyer = m.key && kIdx.every(i => i >= 0) ? r => skey(m.key.kind, ...kIdx.map(i => r[i])) : () => null;
  const st = db.prepare(`insert into ${T(id)} (_nin, _imp${codes.map(c => ',' + c).join('')}) values (?, ?${codes.map(() => ',?').join('')})`);
  db.exec('begin');
  try {
    for (const r of rows) st.run(keyer(r), imp ?? null, ...keep.map(i => r[i] == null ? '' : String(r[i])));
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

function dropTable(id) {
  db.exec(`drop view if exists ${V(id)}; drop table if exists ${T(id)}`);
  db.prepare('delete from tables_meta where id=?').run(id);
  db.prepare('delete from trash where table_id=?').run(id);
}

function audit(user, action, detail) {
  db.prepare('insert into audit(ts,user_id,username,action,detail) values(?,?,?,?,?)')
    .run(now(), user ? user.id : null, user ? user.username : 'system', action, typeof detail === 'string' ? detail : JSON.stringify(detail || ''));
}

/* ---------- trash ---------- */
// Move live rows matching `where` to the trash. Returns {trashId, n}.
function softDelete(tableId, where, params, user, reason) {
  const info = db.prepare('insert into trash(table_id,ts,user_id,username,reason,n) values(?,?,?,?,?,0)')
    .run(tableId, now(), user ? user.id : null, user ? user.username : 'system', String(reason || '').slice(0, 300));
  const tid = Number(info.lastInsertRowid);
  const n = Number(db.prepare(`update ${T(tableId)} set _del=? where _del is null and (${where})`).run(tid, ...(params || [])).changes);
  if (!n) { db.prepare('delete from trash where id=?').run(tid); return { trashId: null, n: 0 }; }
  db.prepare('update trash set n=? where id=?').run(n, tid);
  refreshCount(tableId);
  return { trashId: tid, n };
}
function restoreTrash(trashId) {
  const t = db.prepare('select * from trash where id=?').get(Number(trashId)); if (!t) throw new Error('not_found');
  if (!meta(t.table_id)) throw new Error('not_found');
  const n = Number(db.prepare(`update ${T(t.table_id)} set _del=null where _del=?`).run(t.id).changes);
  db.prepare('delete from trash where id=?').run(t.id); refreshCount(t.table_id);
  return { n, table_id: t.table_id };
}
function purgeTrash(trashId) {
  const t = db.prepare('select * from trash where id=?').get(Number(trashId)); if (!t) throw new Error('not_found');
  if (meta(t.table_id)) db.prepare(`delete from ${T(t.table_id)} where _del=?`).run(t.id);
  db.prepare('delete from trash where id=?').run(t.id);
  return t;
}
const TRASH_DAYS = Number(process.env.TRASH_DAYS || 30);
function purgeOldTrash() {
  const old = db.prepare('select id from trash where ts<?').all(now() - TRASH_DAYS * 86400e3);
  old.forEach(t => purgeTrash(t.id));
  return old.length;
}

/* ---------- edit journal: every value change can be undone ---------- */
function beginBatch(tableId, user, kind, label) {
  return Number(db.prepare('insert into edit_batches(table_id,ts,user_id,username,kind,label) values(?,?,?,?,?,?)')
    .run(tableId, now(), user ? user.id : null, user ? user.username : 'system', kind, String(label || '').slice(0, 300)).lastInsertRowid);
}
// Save current values of `col` for live rows matching `where` before they change. Returns rows saved.
function saveOld(batch, tableId, col, where, params) {
  if (!/^c\d+$/.test(col)) throw new Error('bad_column');
  return Number(db.prepare(`insert into edits(batch_id,row_id,col,old) select ?, _id, '${col}', ${col} from ${V(tableId)} where ${where}`).run(batch, ...(params || [])).changes);
}
function saveOldRow(batch, rowId, col, old) { db.prepare('insert into edits(batch_id,row_id,col,old) values(?,?,?,?)').run(batch, rowId, col, old ?? null); }
function endBatch(batch) {
  const n = db.prepare('select count(*) n from edits where batch_id=?').get(batch).n;
  if (!n) { db.prepare('delete from edit_batches where id=?').run(batch); return 0; }
  db.prepare('update edit_batches set n=? where id=?').run(n, batch); return n;
}
function undoBatch(batchId) {
  const b = db.prepare('select * from edit_batches where id=?').get(Number(batchId));
  if (!b || b.undone) throw new Error('cannot_undo');
  const m = meta(b.table_id); if (!m) throw new Error('not_found');
  const ed = db.prepare('select row_id, col, old from edits where batch_id=?').all(b.id);
  db.exec('begin');
  try {
    const created = ed.filter(e => e.col === '__new__').map(e => e.row_id);
    for (const e of ed) {
      if (e.col === '__new__' || !/^c\d+$/.test(e.col)) continue;
      db.prepare(`update ${T(m.id)} set ${e.col}=? where _id=?`).run(e.old, e.row_id);
    }
    if (m.key) db.exec(`update ${T(m.id)} set _nin=${keySql(m)}`);
    db.prepare('update edit_batches set undone=1 where id=?').run(b.id);
    db.exec('commit');
    if (created.length) softDelete(m.id, `_id in (${created.map(Number).join(',')})`, [], null, `Annulation : ${b.label}`);
  } catch (e) { db.exec('rollback'); throw e; }
  refreshCount(m.id);
  return { n: ed.length, table_id: m.id, label: b.label };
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
      case 'date_after': fp.push([`d8(${e}) <> '' and d8(${e}) > ?`, [d8(v)]]); break;
      case 'date_before': fp.push([`d8(${e}) <> '' and d8(${e}) < ?`, [d8(v)]]); break;
      case 'age_gt': fp.push([`age(${e}) > ?`, [Number(v)]]); break;
      case 'age_lt': fp.push([`age(${e}) < ?`, [Number(v)]]); break;
      case 'age_between': fp.push([`age(${e}) between ? and ?`, [Number(v), Number(f.v2)]]); break;
      // identifier filters (any identifier type, one or several columns)
      case 'key_empty': fp.push([`coalesce(${alias ? alias + '.' : ''}_nin,'')=''`, []]); break;
      case 'key_dup': fp.push([`${alias ? alias + '.' : ''}_nin in (select _nin from ${V(m.id)} where _nin<>'' group by _nin having count(*)>1)`, []]); break;
      case 'key_invalid': {
        const k = `${alias ? alias + '.' : ''}_nin`, kind = m.key ? m.key.kind : 'text';
        const bad = { nin: `(length(${k})<>18 or ${k} glob '*[^0-9]*')`, email: `${k} not like '%_@_%._%'`, phone: `length(${k}) not between 9 and 15` }[kind] || '0';
        fp.push([`(coalesce(${k},'')<>'' and ${bad})`, []]); break;
      }
      case 'nin_invalid': fp.push([`(length(nin(${e}))<>18 or nin(${e}) glob '*[^0-9]*')`, []]); break;
      case 'nin_valid': fp.push([`(length(nin(${e}))=18 and nin(${e}) not glob '*[^0-9]*')`, []]); break;
      case 'duplicate': fp.push([`fold(${e}) in (select fold(${colExpr(m, f.c)}) from ${V(m.id)} where trim(${colExpr(m, f.c)})<>'' group by fold(${colExpr(m, f.c)}) having count(*)>1)`, []]); break;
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

module.exports = { db, DATA_DIR, orgDir, registerFunctions, migrate, cleanKey, keySql, keyOf, setKey, meta, allMeta, saveCols, refreshCount, createTable, addColumn, insertRows, dropTable, audit,
  beginBatch, saveOld, saveOldRow, endBatch, undoBatch,
  softDelete, restoreTrash, purgeTrash, purgeOldTrash, setting, compileWhere, orderBy, T, V, now, likeEsc };
