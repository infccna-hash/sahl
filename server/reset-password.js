'use strict';
// Emergency password reset from the server console.
// Usage: node server/reset-password.js <username> <new-password>
const crypto = require('node:crypto');
const { db } = require('./db');

const [username, pass] = process.argv.slice(2);
if (!username || !pass) { console.log('Usage: node server/reset-password.js <username> <new-password>'); process.exit(1); }
if (pass.length < 10 || !/[a-zA-Z]/.test(pass) || !/\d/.test(pass)) { console.log('Password: at least 10 characters with letters and digits.'); process.exit(1); }
const u = db.prepare('select id from users where username=?').get(username.toLowerCase());
if (!u) { console.log('Unknown user:', username); process.exit(1); }
const salt = crypto.randomBytes(16);
const hash = `scrypt$${salt.toString('hex')}$${crypto.scryptSync(pass, salt, 64).toString('hex')}`;
db.prepare('update users set pass=?, failed=0, locked_until=0, active=1 where id=?').run(hash, u.id);
db.prepare('delete from sessions where user_id=?').run(u.id);
db.prepare('insert into audit(ts,user_id,username,action,detail) values(?,?,?,?,?)').run(Date.now(), u.id, 'console', 'password', `reset for ${username} from server console`);
console.log('Password reset for', username);
