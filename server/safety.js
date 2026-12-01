'use strict';
// Safety net: trash (undo for destructive actions) + backups (before every dangerous operation).
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { db, DATA_DIR, T, meta, now } = require('./db');

const sha256 = s => crypto.createHash('sha256').update(String(s)).digest('hex');

/* ================= corbeille (trash) ================= */

function put(rows, m, reason, user) {
  if (!rows || !rows.length) return 0;
  const cols = JSON.stringify(m.cols), keyc = m.key_c || null;
  const st = db.prepare('insert into trash(table_id,table_name,cols,keyc,nin,rowjson,reason,by_user,ts) values(?,?,?,?,?,?,?,?,?)');
  db.exec('begin');
  try {
    for (const r of rows) st.run(m.id, m.name, cols, keyc, r._nin == null ? '' : String(r._nin), JSON.stringify(r), reason || '', user ? user.username : 'system', now());
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
  return rows.length;
}

// Move the rows matched by an SQL condition into the trash, then delete them.
function putWhere(m, whereSql, params, reason, user) {
  const t = T(m.id);
  const rows = db.prepare(`select * from ${t} where ${whereSql} limit 20000`).all(...(params || []));
  const n = put(rows, m, reason, user);
  return n;
}

function list(limit = 100, offset = 0, tableId = null) {
  const w = tableId ? 'where table_id=?' : '';
  const p = tableId ? [Number(tableId)] : [];
  const rows = db.prepare(`select id,table_id,table_name,nin,reason,by_user,ts,length(rowjson) size from trash ${w} order by id desc limit ? offset ?`).all(...p, Math.min(500, limit), Math.max(0, offset));
  return { total: db.prepare(`select count(*) n from trash ${w}`).get(...p).n, rows };
}

function one(id) { return db.prepare('select * from trash where id=?').get(Number(id)); }

function restore(id, user) {
  const rec = one(id);
  if (!rec) throw new Error('not_found');
  const savedCols = JSON.parse(rec.cols || '[]');
  let m = meta(rec.table_id);
  let recreated = false;
  if (!m) {
    // the table itself was deleted: rebuild it exactly as it was
    db.prepare('insert into tables_meta(id,name,source,cols,key_c,rows,created_by,created_at,updated_at) values(?,?,?,?,?,0,?,?,?)')
      .run(rec.table_id, rec.table_name || ('Table ' + rec.table_id), 'corbeille', rec.cols, rec.keyc || null, user ? user.id : null, now(), now());
    db.exec(`create table ${T(rec.table_id)} (_id integer primary key, _nin text, ${savedCols.map(c => `${c.c} text`).join(',')})`);
    db.exec(`create index ${T(rec.table_id)}_nin on ${T(rec.table_id)}(_nin)`);
    m = meta(rec.table_id); recreated = true;
  }
  const row = JSON.parse(rec.rowjson || '{}');
  const use = m.cols.filter(c => Object.prototype.hasOwnProperty.call(row, c.c));
  const sql = `insert into ${T(m.id)} (_nin${use.length ? ',' + use.map(c => c.c).join(',') : ''}) values (?${use.length ? ',' + use.map(() => '?').join(',') : ''})`;
  const info = db.prepare(sql).run(row._nin == null ? null : String(row._nin), ...use.map(c => row[c.c] == null ? '' : String(row[c.c])));
  db.prepare('delete from trash where id=?').run(rec.id);
  db.prepare('update tables_meta set updated_at=? where id=?').run(now(), m.id);
  Drefresh(m.id);
  return { id: Number(info.lastInsertRowid), tableId: m.id, tableName: m.name, restored: use.length, recreated };
}

function Drefresh(id) {
  const n = db.prepare(`select count(*) n from ${T(id)}`).get().n;
  db.prepare('update tables_meta set rows=? where id=?').run(n, id);
  return n;
}

function purge({ ids, olderThanDays } = {}) {
  if (Array.isArray(ids) && ids.length) {
    const clean = ids.map(Number).filter(n => Number.isInteger(n) && n > 0);
    if (!clean.length) throw new Error('nothing_selected');
    const q = db.prepare(`delete from trash where id in (${clean.map(() => '?').join(',')})`).run(...clean);
    return Number(q.changes || clean.length);
  }
  const d = Number(olderThanDays);
  if (!Number.isFinite(d) || d < 1) throw new Error('days_required');
  const q = db.prepare('delete from trash where ts < ?').run(now() - d * 86400e3);
  return Number(q.changes || 0);
}

/* ================= backups ================= */

const dir = () => path.join(DATA_DIR, 'backups');

function backupNow() {
  fs.mkdirSync(dir(), { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  let out = path.join(dir(), `sahl-${stamp}.db`);
  for (let i = 2; fs.existsSync(out); i++) out = path.join(dir(), `sahl-${stamp}-${i}.db`);
  db.exec(`vacuum into '${out.replace(/'/g, "''")}'`);
  const keep = Number(process.env.BACKUP_KEEP || 30);
  fs.readdirSync(dir()).filter(f => /^sahl-.*\.db$/.test(f)).sort().reverse().slice(keep)
    .forEach(f => { try { fs.rmSync(path.join(dir(), f)); } catch (e) { /* ignore */ } });
  const st = fs.statSync(out);
  return { file: path.basename(out), at: st.mtimeMs, bytes: st.size, copy: copyOffsite(out, keep) };
}

// Second copy on another disk / NAS (BACKUP_COPY_DIR), so a dead disk does not take the backups with it.
function copyOffsite(file, keep) {
  const to = process.env.BACKUP_COPY_DIR;
  if (!to) return null;
  try {
    fs.mkdirSync(to, { recursive: true });
    fs.copyFileSync(file, path.join(to, path.basename(file)));
    fs.readdirSync(to).filter(f => /^sahl-.*\.db$/.test(f)).sort().reverse().slice(keep)
      .forEach(f => { try { fs.rmSync(path.join(to, f)); } catch (e) { /* ignore */ } });
    return 'ok';
  } catch (e) {
    console.error('BACKUP_COPY_DIR copy failed:', e.message);
    return 'failed: ' + e.message;
  }
}

function lastBackup() {
  try {
    const files = fs.readdirSync(dir()).filter(f => /^sahl-.*\.db$/.test(f))
      .map(f => { try { const s = fs.statSync(path.join(dir(), f)); return { file: f, at: s.mtimeMs, bytes: s.size }; } catch (e) { return null; } })
      .filter(Boolean).sort((a, b) => b.at - a.at);
    return files[0] || null;
  } catch (e) { return null; }
}

// One backup per day, checked hourly from the running process (no cron needed).
function startDailyBackup() {
  const tick = () => {
    try {
      const last = lastBackup();
      if (!last || Date.now() - last.at > 22 * 3600e3) {
        const b = backupNow();
        console.log('Backup written:', b.file);
      }
    } catch (e) { console.error('backup failed:', e.message); }
  };
  setTimeout(tick, 60e3).unref();
  setInterval(tick, 3600e3).unref();
}

module.exports = { sha256, put, putWhere, list, one, restore, purge, backupNow, lastBackup, startDailyBackup };
