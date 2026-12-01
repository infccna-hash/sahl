'use strict';
// Consistent copy of the database, safe while the app is running.
// Usage: node server/backup.js   (keeps the 30 most recent copies in data/backups)
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const dir = path.join(DATA_DIR, 'backups');
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
const out = path.join(dir, `sahl-${stamp}.db`);
const db = new DatabaseSync(path.join(DATA_DIR, 'sahl.db'));
db.exec(`vacuum into '${out.replace(/'/g, "''")}'`);
db.close();
const keep = Number(process.env.BACKUP_KEEP || 30);
fs.readdirSync(dir).filter(f => /^sahl-.*\.db$/.test(f)).sort().reverse().slice(keep).forEach(f => fs.rmSync(path.join(dir, f)));
console.log('Backup written:', out);
// second copy on another disk / NAS when BACKUP_COPY_DIR is set
if (process.env.BACKUP_COPY_DIR) {
  const to = process.env.BACKUP_COPY_DIR;
  fs.mkdirSync(to, { recursive: true });
  fs.copyFileSync(out, path.join(to, path.basename(out)));
  fs.readdirSync(to).filter(f => /^sahl-.*\.db$/.test(f)).sort().reverse().slice(keep).forEach(f => fs.rmSync(path.join(to, f)));
  console.log('Copy written:', path.join(to, path.basename(out)));
}
