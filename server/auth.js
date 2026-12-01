'use strict';
// Accounts: sign-up, email verification, login, password reset, invitations, organization and platform administration.
const crypto = require('node:crypto');
const P = require('./platform');
const ctx = require('./ctx');
const D = require('./db');
const mail = require('./mailer');

const SESSION_HOURS = Number(process.env.SESSION_HOURS || 10);
const SIGNUP_OPEN = process.env.SIGNUP_OPEN !== '0';
const PLATFORM_ADMINS = (process.env.PLATFORM_ADMINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const RANK = { lecteur: 0, agent: 1, admin: 2 };
const LANGS = ['fr', 'ar', 'en'];
const { pdb, sha, now } = P;

const hashPass = p => { const salt = crypto.randomBytes(16); return `scrypt$${salt.toString('hex')}$${crypto.scryptSync(String(p), salt, 64).toString('hex')}`; };
const checkPass = (p, stored) => {
  const [, s, h] = String(stored || '').split('$'); if (!s || !h) return false;
  const a = crypto.scryptSync(String(p), Buffer.from(s, 'hex'), 64), b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const strong = p => typeof p === 'string' && p.length >= 10 && p.length <= 200 && /[a-zA-Z؀-ۿ]/.test(p) && /\d/.test(p);
const validEmail = e => typeof e === 'string' && e.length <= 200 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(x => x.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const isPlatformAdmin = u => !!u && PLATFORM_ADMINS.includes(String(u.email).toLowerCase());
const pub = u => u && ({ id: u.id, email: u.email, name: u.name, role: u.role, lang: u.lang, verified: !!u.verified, platformAdmin: isPlatformAdmin(u) });
const orgPub = o => o && ({ id: o.id, name: o.name, lang: o.lang, status: o.status });

/* ---------- simple in-memory rate limits ---------- */
const buckets = new Map();
function limit(key, max, windowMs) {
  const t = now(); const b = buckets.get(key) || { n: 0, reset: t + windowMs };
  if (t > b.reset) { b.n = 0; b.reset = t + windowMs; }
  b.n++; buckets.set(key, b);
  if (b.n > max) throw new Error('too_many');
}
setInterval(() => { const t = now(); for (const [k, b] of buckets) if (t > b.reset) buckets.delete(k); }, 10 * 60e3).unref();

/* ---------- sessions ---------- */
function setSession(req, res, user) {
  const token = crypto.randomBytes(32).toString('hex');
  pdb.prepare('insert into sessions(token,user_id,expires,created_at,ip,ua) values(?,?,?,?,?,?)').run(sha(token), user.id, now() + SESSION_HOURS * 3600e3, now(), req.ip, String(req.get('user-agent') || '').slice(0, 200));
  pdb.prepare('update users set last_login=? where id=?').run(now(), user.id);
  const secure = req.secure || process.env.COOKIE_SECURE === '1';
  res.set('Set-Cookie', `sahl_sid=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}${secure ? '; Secure' : ''}`);
}
function currentUser(req) {
  const t = cookies(req).sahl_sid; if (!t) return null;
  const s = pdb.prepare('select * from sessions where token=?').get(sha(t));
  if (!s || s.expires < now()) return null;
  return pdb.prepare('select * from users where id=? and active=1').get(s.user_id) || null;
}
const clearCookie = res => res.set('Set-Cookie', 'sahl_sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict');

// Every /api call: identify the user. Data routes then need a verified account in an active organization,
// and run inside that organization's database.
function identify(req, res, next) {
  req.user = currentUser(req);
  if (req.user) req.org = P.getOrg(req.user.org_id);
  next();
}
const auth = role => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'login' });
  if (!req.user.verified) return res.status(403).json({ error: 'verify_email' });
  if (!req.org || req.org.status !== 'active') return res.status(403).json({ error: 'org_suspended' });
  if (role && RANK[req.user.role] < RANK[role]) return res.status(403).json({ error: 'role' });
  const c = P.openOrg(req.org.id);
  // `username` keeps older data code readable in the activity log
  req.user.username = req.user.name || req.user.email;
  ctx.run({ db: c.db, dir: c.dir, org: req.org }, () => next());
};
const platformOnly = (req, res, next) => { if (!req.user || !isPlatformAdmin(req.user)) return res.status(403).json({ error: 'role' }); next(); };

const wrap = fn => async (req, res) => {
  try { await fn(req, res); } catch (e) {
    const known = /^[a-z_]+$/.test(e.message || '');
    if (!known) console.error(e);
    if (!res.headersSent) res.status(e.message === 'too_many' ? 429 : 400).json({ error: known ? e.message : 'error' });
  }
};
const orgAudit = (orgId, user, action, detail) => P.withOrg(orgId, () => D.audit(user && { id: user.id, username: user.name || user.email }, action, detail));

function mount(app) {
  app.get('/api/state', (req, res) => res.json({
    user: pub(req.user), org: orgPub(req.org), signupOpen: SIGNUP_OPEN, appName: mail.APP_NAME,
    mailConfigured: mail.configured(),
  }));

  /* sign-up: a new organization and its first administrator */
  app.post('/api/signup', wrap(async (req, res) => {
    if (!SIGNUP_OPEN) throw new Error('signup_closed');
    limit('signup:' + req.ip, 5, 3600e3);
    const { org, name, email, password, lang, accept } = req.body || {};
    if (!accept) throw new Error('accept_terms');
    if (!String(org || '').trim()) throw new Error('org_required');
    if (!validEmail(email)) throw new Error('bad_email');
    if (!strong(password)) throw new Error('weak_password');
    if (pdb.prepare('select 1 from users where email=?').get(email)) throw new Error('email_taken');
    const l = LANGS.includes(lang) ? lang : 'fr';
    const orgId = P.createOrg(org, l);
    const uid = Number(pdb.prepare('insert into users(org_id,email,name,role,pass,lang,verified,created_at) values(?,?,?,?,?,?,0,?)')
      .run(orgId, email.trim(), String(name || '').trim().slice(0, 80) || email, 'admin', hashPass(password), l, now()).lastInsertRowid);
    P.openOrg(orgId);
    const u = pdb.prepare('select * from users where id=?').get(uid);
    await mail.send('verify', u.email, l, '/#/verify/' + P.newToken('verify', { user_id: uid, org_id: orgId }, 48));
    orgAudit(orgId, u, 'signup', `${org} · ${email}`);
    setSession(req, res, u); res.json({ user: pub(u), org: orgPub(P.getOrg(orgId)) });
  }));
  app.post('/api/verify', wrap((req, res) => {
    const t = P.readToken('verify', (req.body || {}).token); if (!t) throw new Error('bad_token');
    pdb.prepare('update users set verified=1 where id=?').run(t.user_id); P.useToken(t.id);
    res.json({ ok: 1 });
  }));
  app.post('/api/verify/resend', wrap(async (req, res) => {
    if (!req.user) throw new Error('login'); if (req.user.verified) return res.json({ ok: 1 });
    limit('resend:' + req.user.id, 3, 3600e3);
    await mail.send('verify', req.user.email, req.user.lang, '/#/verify/' + P.newToken('verify', { user_id: req.user.id, org_id: req.user.org_id }, 48));
    res.json({ ok: 1 });
  }));

  app.post('/api/login', wrap((req, res) => {
    limit('login-ip:' + req.ip, 30, 15 * 60e3);
    const { email, password } = req.body || {};
    const u = pdb.prepare('select * from users where email=?').get(String(email || '').trim());
    if (u && u.locked_until > now()) throw new Error('locked');
    if (!u || !u.active || !checkPass(password, u.pass)) {
      if (u) {
        const n = u.failed + 1;
        pdb.prepare('update users set failed=?, locked_until=? where id=?').run(n >= 5 ? 0 : n, n >= 5 ? now() + 15 * 60e3 : 0, u.id);
        if (n >= 5) orgAudit(u.org_id, u, 'locked', 'too many failed logins');
      }
      throw new Error('bad_login');
    }
    const o = P.getOrg(u.org_id); if (!o || o.status !== 'active') throw new Error('org_suspended');
    pdb.prepare('update users set failed=0, locked_until=0 where id=?').run(u.id);
    pdb.prepare('delete from sessions where expires<?').run(now());
    setSession(req, res, u); orgAudit(u.org_id, u, 'login', '');
    res.json({ user: pub(u), org: orgPub(o) });
  }));
  app.post('/api/logout', (req, res) => { const t = cookies(req).sahl_sid; if (t) pdb.prepare('delete from sessions where token=?').run(sha(t)); clearCookie(res); res.json({ ok: 1 }); });

  /* forgotten password: always answers ok, so nobody can test which emails exist */
  app.post('/api/forgot', wrap(async (req, res) => {
    const email = String((req.body || {}).email || '').trim();
    limit('forgot-ip:' + req.ip, 10, 3600e3); limit('forgot:' + email.toLowerCase(), 3, 3600e3);
    const u = validEmail(email) && pdb.prepare('select * from users where email=? and active=1').get(email);
    if (u) await mail.send('reset', u.email, u.lang, '/#/reset/' + P.newToken('reset', { user_id: u.id, org_id: u.org_id }, 1));
    res.json({ ok: 1 });
  }));
  app.post('/api/reset', wrap((req, res) => {
    const { token, password } = req.body || {};
    const t = P.readToken('reset', token); if (!t) throw new Error('bad_token');
    if (!strong(password)) throw new Error('weak_password');
    pdb.prepare('update users set pass=?, verified=1, failed=0, locked_until=0 where id=?').run(hashPass(password), t.user_id);
    pdb.prepare('delete from sessions where user_id=?').run(t.user_id); P.useToken(t.id);
    const u = pdb.prepare('select * from users where id=?').get(t.user_id); orgAudit(u.org_id, u, 'password', 'reset by email');
    res.json({ ok: 1 });
  }));

  /* own account */
  app.put('/api/me', wrap((req, res) => {
    if (!req.user) throw new Error('login');
    const { lang, oldPassword, newPassword, name } = req.body || {};
    if (lang && LANGS.includes(lang)) pdb.prepare('update users set lang=? where id=?').run(lang, req.user.id);
    if (name) pdb.prepare('update users set name=? where id=?').run(String(name).slice(0, 80), req.user.id);
    if (newPassword) {
      if (!checkPass(oldPassword, req.user.pass)) throw new Error('bad_old_password');
      if (!strong(newPassword)) throw new Error('weak_password');
      pdb.prepare('update users set pass=? where id=?').run(hashPass(newPassword), req.user.id);
      pdb.prepare('delete from sessions where user_id=? and token<>?').run(req.user.id, sha(cookies(req).sahl_sid));
      orgAudit(req.user.org_id, req.user, 'password', 'changed own password');
    }
    res.json({ user: pub(pdb.prepare('select * from users where id=?').get(req.user.id)) });
  }));
  app.post('/api/me/logout-all', auth(), (req, res) => {
    const n = pdb.prepare('delete from sessions where user_id=? and token<>?').run(req.user.id, sha(cookies(req).sahl_sid)).changes;
    D.audit(req.user, 'logout_all', `${n} other sessions closed`); res.json({ n: Number(n) });
  });

  /* invitations: an admin invites a colleague by email */
  app.get('/api/invites', auth('admin'), (req, res) => res.json(pdb.prepare('select id,email,role,expires,created_at from tokens where kind=? and org_id=? and used_at is null and expires>? order by id desc').all('invite', req.org.id, now())));
  app.post('/api/invites', auth('admin'), wrap(async (req, res) => {
    const { email, role } = req.body || {};
    if (!validEmail(email)) throw new Error('bad_email');
    if (!RANK.hasOwnProperty(role)) throw new Error('bad_role');
    if (pdb.prepare('select 1 from users where email=?').get(email)) throw new Error('email_taken');
    limit('invite:' + req.org.id, 50, 3600e3);
    const raw = P.newToken('invite', { org_id: req.org.id, email: email.trim(), role, created_by: req.user.id }, 7 * 24);
    await mail.send('invite', email.trim(), req.org.lang, '/#/join/' + raw, { org: req.org.name, who: req.user.name || req.user.email });
    D.audit(req.user, 'invite', `${email} (${role})`); res.json({ ok: 1 });
  }));
  app.delete('/api/invites/:id', auth('admin'), (req, res) => { pdb.prepare('delete from tokens where id=? and kind=? and org_id=?').run(Number(req.params.id), 'invite', req.org.id); res.json({ ok: 1 }); });
  app.get('/api/invite/:token', wrap((req, res) => {
    const t = P.readToken('invite', req.params.token); if (!t) throw new Error('bad_token');
    const o = P.getOrg(t.org_id); res.json({ email: t.email, role: t.role, org: o && o.name, lang: o && o.lang });
  }));
  app.post('/api/join', wrap((req, res) => {
    const { token, name, password } = req.body || {};
    const t = P.readToken('invite', token); if (!t) throw new Error('bad_token');
    if (!strong(password)) throw new Error('weak_password');
    if (pdb.prepare('select 1 from users where email=?').get(t.email)) throw new Error('email_taken');
    const o = P.getOrg(t.org_id); if (!o || o.status !== 'active') throw new Error('org_suspended');
    const uid = Number(pdb.prepare('insert into users(org_id,email,name,role,pass,lang,verified,created_at) values(?,?,?,?,?,?,1,?)')
      .run(t.org_id, t.email, String(name || '').trim().slice(0, 80) || t.email, t.role, hashPass(password), o.lang, now()).lastInsertRowid);
    P.useToken(t.id);
    const u = pdb.prepare('select * from users where id=?').get(uid); orgAudit(o.id, u, 'join', `${u.email} (${u.role})`);
    setSession(req, res, u); res.json({ user: pub(u), org: orgPub(o) });
  }));

  /* users of my organization */
  app.get('/api/users', auth('admin'), (req, res) => res.json(pdb.prepare('select id,email,name,role,active,verified,locked_until,created_at,last_login from users where org_id=? order by name').all(req.org.id)));
  app.put('/api/users/:id', auth('admin'), wrap((req, res) => {
    const u = pdb.prepare('select * from users where id=? and org_id=?').get(Number(req.params.id), req.org.id); if (!u) throw new Error('not_found');
    const { name, role, active, unlock } = req.body || {};
    if (u.id === req.user.id && ((role && role !== 'admin') || active === 0)) throw new Error('cannot_demote_self');
    if (name != null) pdb.prepare('update users set name=? where id=?').run(String(name).slice(0, 80), u.id);
    if (role && RANK.hasOwnProperty(role)) pdb.prepare('update users set role=? where id=?').run(role, u.id);
    if (active != null) { pdb.prepare('update users set active=? where id=?').run(active ? 1 : 0, u.id); if (!active) pdb.prepare('delete from sessions where user_id=?').run(u.id); }
    if (unlock) pdb.prepare('update users set failed=0, locked_until=0 where id=?').run(u.id);
    D.audit(req.user, 'user_update', `${u.email} ${JSON.stringify({ name, role, active, unlock })}`); res.json({ ok: 1 });
  }));
  app.post('/api/users/:id/reset', auth('admin'), wrap(async (req, res) => {
    const u = pdb.prepare('select * from users where id=? and org_id=?').get(Number(req.params.id), req.org.id); if (!u) throw new Error('not_found');
    await mail.send('reset', u.email, u.lang, '/#/reset/' + P.newToken('reset', { user_id: u.id, org_id: u.org_id }, 24));
    D.audit(req.user, 'user_update', `${u.email}: password reset email sent`); res.json({ ok: 1 });
  }));

  /* my organization */
  app.get('/api/org', auth('admin'), (req, res) => res.json({ ...orgPub(req.org), quota_mb: req.org.quota_mb, quota_rows: req.org.quota_rows, usage: P.usage(req.org.id, true) }));
  app.put('/api/org', auth('admin'), wrap((req, res) => {
    const { name, lang } = req.body || {};
    if (name && String(name).trim()) pdb.prepare('update orgs set name=? where id=?').run(String(name).trim().slice(0, 120), req.org.id);
    if (lang && LANGS.includes(lang)) pdb.prepare('update orgs set lang=? where id=?').run(lang, req.org.id);
    D.audit(req.user, 'org_edit', JSON.stringify({ name, lang })); res.json(orgPub(P.getOrg(req.org.id)));
  }));
  // Delete the organization and every file and row it owns. Needs the organization name and the admin's password.
  app.delete('/api/org', auth('admin'), wrap((req, res) => {
    const { confirm, password } = req.body || {};
    if (String(confirm || '').trim() !== req.org.name) throw new Error('confirm_name');
    if (!checkPass(password, req.user.pass)) throw new Error('bad_old_password');
    const id = req.org.id;
    ctx.run({}, () => setImmediate(() => P.deleteOrg(id)));
    clearCookie(res); res.json({ ok: 1 });
  }));

  /* platform administration (PLATFORM_ADMINS emails) */
  app.get('/api/platform/orgs', platformOnly, (req, res) => res.json(pdb.prepare('select * from orgs order by id desc').all().map(o => {
    let u = {}; try { u = P.usage(o.id); } catch (e) { u = { error: 1 }; }
    const admin = pdb.prepare("select email from users where org_id=? and role='admin' order by id limit 1").get(o.id);
    return { ...o, ...u, admin: admin && admin.email };
  })));
  app.put('/api/platform/orgs/:id', platformOnly, wrap((req, res) => {
    const o = P.getOrg(req.params.id); if (!o) throw new Error('not_found');
    const { status, quota_mb, quota_rows } = req.body || {};
    if (status && ['active', 'suspended'].includes(status)) { pdb.prepare('update orgs set status=? where id=?').run(status, o.id); if (status === 'suspended') pdb.prepare('delete from sessions where user_id in (select id from users where org_id=?)').run(o.id); }
    if (quota_mb != null) pdb.prepare('update orgs set quota_mb=? where id=?').run(Math.max(1, Number(quota_mb) || 1), o.id);
    if (quota_rows != null) pdb.prepare('update orgs set quota_rows=? where id=?').run(Math.max(1, Number(quota_rows) || 1), o.id);
    orgAudit(o.id, { id: req.user.id, name: 'platform:' + req.user.email }, 'platform_edit', JSON.stringify({ status, quota_mb, quota_rows }));
    res.json(P.getOrg(o.id));
  }));
  app.delete('/api/platform/orgs/:id', platformOnly, wrap((req, res) => {
    const o = P.getOrg(req.params.id); if (!o) throw new Error('not_found');
    if (String((req.body || {}).confirm || '') !== o.name) throw new Error('confirm_name');
    if (o.id === req.user.org_id) throw new Error('cannot_delete_own_org');
    P.deleteOrg(o.id); res.json({ ok: 1 });
  }));
}

module.exports = { mount, identify, auth, wrap, limit, isPlatformAdmin, RANK };
