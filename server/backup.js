'use strict';
// Consistent copies of every database (platform + each organization), safe while the app runs.
// Usage: node server/backup.js   → DATA_DIR/manual-backups/<date>/  (keeps the 10 most recent runs)
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const out = path.join(DATA_DIR, 'manual-backups', stamp);
fs.mkdirSync(out, { recursive: true });
const copy = (src, dest) => { const db = new DatabaseSync(src); db.exec(`vacuum into '${dest.replace(/'/g, "''")}'`); db.close(); };

copy(path.join(DATA_DIR, 'platform.db'), path.join(out, 'platform.db'));
const orgs = path.join(DATA_DIR, 'orgs');
let n = 0;
for (const id of fs.existsSync(orgs) ? fs.readdirSync(orgs) : []) {
  const f = path.join(orgs, id, 'sahl.db');
  if (fs.existsSync(f)) { copy(f, path.join(out, `org-${id}.db`)); n++; }
}
const keep = Number(process.env.MANUAL_BACKUP_KEEP || 10), root = path.join(DATA_DIR, 'manual-backups');
fs.readdirSync(root).sort().reverse().slice(keep).forEach(d => fs.rmSync(path.join(root, d), { recursive: true, force: true }));
console.log(`Backup written to ${out} (platform + ${n} organization database(s)). Uploaded files are in ${orgs}/<id>/files: copy that folder too.`);
