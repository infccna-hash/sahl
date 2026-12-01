'use strict';
// End-to-end API tests: a real server on a temporary data folder. Run with: npm test
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const X = require('xlsx-js-style');

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'sahl-test-'));
const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}/api`;
const ADMIN_A = 'admin@alpha.test';
let server;

function client() {
  let cookie = '';
  const call = async (method, p, body, headers) => {
    const raw = Buffer.isBuffer(body);
    const r = await fetch(BASE + p, { method, headers: { 'x-sahl': '1', cookie, ...(raw ? {} : { 'content-type': 'application/json' }), ...(headers || {}) }, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const ct = r.headers.get('content-type') || '';
    const data = ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
    return { status: r.status, data, headers: r.headers };
  };
  return { call, get: p => call('GET', p), post: (p, b) => call('POST', p, b ?? {}), put: (p, b) => call('PUT', p, b), del: (p, b) => call('DELETE', p, b ?? {}) };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// newest link of a kind sent to an address (development outbox)
function mailLink(kind, to) {
  const dir = path.join(DATA, 'outbox');
  const f = fs.readdirSync(dir).filter(x => x.includes(`-${kind}-`) && x.includes(to.replace(/[^a-z0-9@.]/gi, '_'))).sort().pop();
  assert.ok(f, `no ${kind} email for ${to}`);
  return fs.readFileSync(path.join(dir, f), 'utf8').match(/#\/\w+\/([A-Za-z0-9_-]+)/)[1];
}
function xlsx(aoa) { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Feuille1'); return X.write(wb, { type: 'buffer', bookType: 'xlsx' }); }
async function importFile(c, name, buf, body) {
  const up = await c.call('POST', '/import/upload', buf, { 'x-filename': encodeURIComponent(name) });
  assert.equal(up.status, 200, JSON.stringify(up.data));
  let j; do { await wait(150); j = (await c.get('/jobs/' + up.data.job)).data; } while (j.status === 'parsing');
  assert.equal(j.status, 'ready', j.error);
  const r = await c.post('/import/commit', { job: up.data.job, sheet: j.sheets[0].name, ...body });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  do { await wait(150); j = (await c.get('/jobs/' + up.data.job)).data; } while (j.status === 'importing');
  assert.equal(j.status, 'done', j.error);
  return { tableId: j.tableId, sheet: j.sheets?.[0], job: up.data.job };
}
async function signup(c, org, email) {
  const r = await c.post('/signup', { org, name: 'Admin ' + org, email, password: 'Motdepasse2026', lang: 'fr', accept: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
}

const A = client(), B = client();
const staff = [['Matricule', 'Nom', 'Prénom', 'Date de naissance', 'Email', 'Service'],
  ['M-001', 'Benali', 'Karim', '12/03/1958', 'karim@alpha.test', 'Compta'],
  ['M-002', 'Saidi', 'Amina', '05/07/1960', 'amina@alpha.test', 'RH'],
  ['M-003', 'Hamdi', 'Yacine', '09/09/1957', 'YACINE@alpha.test', 'RH'],
  ['M-003', 'Hamdi', 'Yacine', '09/09/1957', 'yacine@alpha.test', 'RH']];
const payroll = [['Code agent', 'Nom', 'Prénom', 'Naissance', 'Courriel', 'Salaire'],
  ['m001', 'Ben Ali', 'Karim', '1958-03-12', 'karim@alpha.test', '52000'],
  ['M 003', 'Hamdi', 'Yacine', '10/09/1957', 'yacine@alpha.test', '61000'],
  ['M-009', 'Ouali', 'Samira', '07/04/1963', 'samira@alpha.test', '48000']];

before(async () => {
  server = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, DATA_DIR: DATA, PORT: String(PORT), PLATFORM_ADMINS: ADMIN_A, ACCESS_LOG: '0', APP_URL: 'http://localhost' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/healthz`)).ok) return; } catch (e) { /* not yet */ } await wait(100); }
  throw new Error('server did not start\n' + log);
});
after(() => { server.kill('SIGTERM'); fs.rmSync(DATA, { recursive: true, force: true }); });

test('sign-up needs email verification before any data access', async () => {
  await signup(A, 'Alpha', ADMIN_A);
  assert.equal((await A.get('/tables')).data.error, 'verify_email');
  assert.equal((await A.post('/verify', { token: mailLink('verify', ADMIN_A) })).status, 200);
  assert.equal((await A.get('/tables')).status, 200);
  await signup(B, 'Beta', 'admin@beta.test');
  await B.post('/verify', { token: mailLink('verify', 'admin@beta.test') });
  assert.equal((await B.post('/signup', { org: 'X', email: ADMIN_A, password: 'Motdepasse2026', accept: true })).data.error, 'email_taken');
});

test('requests without the app header are refused (CSRF)', async () => {
  const r = await fetch(BASE + '/logout', { method: 'POST' });
  assert.equal(r.status, 403);
});

let tA, tPay;
test('any identifier: a matricule column is suggested and compared as text', async () => {
  const up = await A.call('POST', '/import/upload', xlsx(staff), { 'x-filename': 'staff.xlsx' });
  let j; do { await wait(150); j = (await A.get('/jobs/' + up.data.job)).data; } while (j.status === 'parsing');
  assert.deepEqual(j.sheets[0].suggestKey, { idx: [0], kind: 'text' });
  assert.equal(j.sheets[0].kinds[4], 'email');
  tA = (await importFile(A, 'staff.xlsx', xlsx(staff), { name: 'Personnel', key: { idx: [0], kind: 'text' } })).tableId;
  const m = (await A.get('/tables/' + tA)).data;
  assert.deepEqual(m.key, { cols: ['c0'], kind: 'text' });
  const ins = (await A.get(`/tables/${tA}/insights`)).data;
  assert.ok(ins.findings.some(f => f.key === 'key_dup'), 'duplicate identifier found');
  assert.ok(!ins.findings.some(f => f.key.startsWith('nin')), 'no NIN wording for a matricule');
});

test('switching the identifier to email (case-insensitive) recomputes it', async () => {
  const m = (await A.put('/tables/' + tA, { key: { cols: ['c4'], kind: 'email' } })).data;
  assert.equal(m.key.kind, 'email');
  const dup = (await A.post(`/tables/${tA}/query`, { spec: { filters: [{ c: 'c4', op: 'key_dup' }] } })).data;
  assert.equal(dup.total, 2, 'YACINE@ and yacine@ are the same email');
});

test('cross-match on chosen columns, and on several columns', async () => {
  tPay = (await importFile(A, 'payroll.xlsx', xlsx(payroll), { name: 'Paie', key: { idx: [0], kind: 'text' } })).tableId;
  // matricule vs code agent, compared as text ("M-001" = "m001")
  let r = (await A.post('/cross', { a: tA, b: tPay, mode: 'both', match: { a: ['c0'], b: ['c0'], kind: 'text' } })).data;
  assert.deepEqual(r.counts, { both: 3, onlyA: 1, onlyB: 1, conflicts: 2 }, JSON.stringify(r.counts));
  // Nom + Prénom + date of birth (accents, spaces and date formats ignored)
  r = (await A.post('/cross', { a: tA, b: tPay, mode: 'both', match: { a: ['c1', 'c2', 'c3'], b: ['c1', 'c2', 'c3'], kind: 'text' } })).data;
  assert.equal(r.counts.both, 1, 'only Benali Karim 12/03/1958 = Ben Ali Karim 1958-03-12');
  // default identifiers have different types (email vs text): recomputed both sides the same way
  r = (await A.post('/cross', { a: tA, b: tPay, mode: 'onlyB' })).data;
  assert.ok(r.total >= 1);
  const saved = (await A.post('/cross/save', { a: tA, b: tPay, mode: 'both', match: { a: ['c0'], b: ['c0'], kind: 'text' }, name: 'Croisement' })).data;
  assert.equal(saved.rows, 3);
});

test('global search finds a person by identifier and by name', async () => {
  let r = (await A.get('/person?q=' + encodeURIComponent('M-002'))).data;
  assert.ok(r.results.some(t => t.rows.length));
  r = (await A.get('/person?q=hamdi')).data;
  assert.equal(r.kind, 'text');
  assert.ok(r.results.find(t => t.id === tA).rows.length >= 1);
});

test('organizations are isolated: same ids, different data', async () => {
  assert.deepEqual((await B.get('/tables')).data, []);
  assert.equal((await B.get('/tables/' + tA)).data.error, 'not_found');
  assert.equal((await B.post(`/tables/${tA}/query`, { spec: {} })).data.error, 'not_found');
  const filesA = (await A.get('/files')).data.files;
  assert.ok(filesA.length >= 2);
  assert.equal((await B.get(`/files/${filesA[0].id}/download`)).data.error, 'not_found');
  // B imports its own table: it gets id 1 too, without seeing A's
  const tB = (await importFile(B, 'b.xlsx', xlsx([['Code', 'Produit'], ['P1', 'Stylo'], ['P2', 'Cahier']]), { name: 'Stock', key: { idx: [0], kind: 'text' } })).tableId;
  assert.equal(tB, 1);
  assert.equal((await B.get('/tables/1')).data.name, 'Stock');
  assert.equal((await A.get('/tables/1')).data.name, 'Personnel');
  assert.equal((await B.get('/person?q=hamdi')).data.results.every(t => !t.rows.length), true);
});

test('invitation by email, then the new user works inside the inviting organization', async () => {
  assert.equal((await A.post('/invites', { email: 'agent@alpha.test', role: 'agent' })).status, 200);
  const C = client();
  const info = (await C.get('/invite/' + mailLink('invite', 'agent@alpha.test'))).data;
  assert.equal(info.org, 'Alpha');
  const j = await C.post('/join', { token: mailLink('invite', 'agent@alpha.test'), name: 'Agent', password: 'Agentpass2026' });
  assert.equal(j.status, 200, JSON.stringify(j.data));
  assert.equal((await C.get('/tables/' + tA)).data.name, 'Personnel');
  assert.equal((await C.get('/users')).data.error, 'role', 'agents cannot manage users');
});

test('forgotten password: reset by email link', async () => {
  const C = client();
  assert.equal((await C.post('/forgot', { email: 'agent@alpha.test' })).status, 200);
  assert.equal((await C.post('/forgot', { email: 'nobody@nowhere.test' })).status, 200, 'same answer for unknown emails');
  assert.equal((await C.post('/reset', { token: mailLink('reset', 'agent@alpha.test'), password: 'Nouveau2026pass' })).status, 200);
  assert.equal((await C.post('/login', { email: 'agent@alpha.test', password: 'Nouveau2026pass' })).status, 200);
});

test('platform admin: usage, quotas and suspension', async () => {
  assert.equal((await B.get('/platform/orgs')).data.error, 'role');
  const orgs = (await A.get('/platform/orgs')).data;
  const beta = orgs.find(o => o.name === 'Beta');
  assert.ok(beta && beta.tables === 1, JSON.stringify(orgs));
  await A.put('/platform/orgs/' + beta.id, { quota_rows: 3 });
  const up = await B.call('POST', '/import/upload', xlsx([['Code'], ['1'], ['2'], ['3']]), { 'x-filename': 'q.xlsx' });
  let j; do { await wait(150); j = (await B.get('/jobs/' + up.data.job)).data; } while (j.status === 'parsing');
  assert.equal((await B.post('/import/commit', { job: up.data.job, sheet: j.sheets[0].name, name: 'Q' })).data.error, 'quota_rows');
  await A.put('/platform/orgs/' + beta.id, { status: 'suspended' });
  assert.equal((await B.post('/login', { email: 'admin@beta.test', password: 'Motdepasse2026' })).data.error, 'org_suspended');
  await A.put('/platform/orgs/' + beta.id, { status: 'active' });
  assert.equal((await B.post('/login', { email: 'admin@beta.test', password: 'Motdepasse2026' })).status, 200);
});

test('an organization can delete itself and all its data', async () => {
  assert.equal((await B.del('/org', { confirm: 'wrong', password: 'Motdepasse2026' })).data.error, 'confirm_name');
  assert.equal((await B.del('/org', { confirm: 'Beta', password: 'Motdepasse2026' })).status, 200);
  await wait(200);
  assert.equal((await B.post('/login', { email: 'admin@beta.test', password: 'Motdepasse2026' })).data.error, 'bad_login');
  assert.ok(!(await A.get('/platform/orgs')).data.some(o => o.name === 'Beta'));
});
