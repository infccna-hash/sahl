'use strict';
// Emergency password reset from the server console (also unlocks and verifies the account).
// Usage: node server/reset-password.js <email> <new-password>
const crypto = require('node:crypto');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const [email, pass] = process.argv.slice(2);
if (!email || !pass) { console.log('Usage: node server/reset-password.js <email> <new-password>'); process.exit(1); }
if (pass.length < 10 || !/[a-zA-Z]/.test(pass) || !/\d/.test(pass)) { console.log('Password: at least 10 characters with letters and digits.'); process.exit(1); }
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const pdb = new DatabaseSync(path.join(DATA_DIR, 'platform.db'));
const u = pdb.prepare('select id from users where email=?').get(email);
if (!u) { console.log('Unknown email:', email); process.exit(1); }
const salt = crypto.randomBytes(16);
const hash = `scrypt$${salt.toString('hex')}$${crypto.scryptSync(pass, salt, 64).toString('hex')}`;
pdb.prepare('update users set pass=?, failed=0, locked_until=0, active=1, verified=1 where id=?').run(hash, u.id);
pdb.prepare('delete from sessions where user_id=?').run(u.id);
console.log('Password reset for', email);
