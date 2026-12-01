'use strict';
// Editing, undo, trash and identifier rules, on a table without any NIN. Run with: npm test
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


const A = client();
before(async () => {
  server = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, DATA_DIR: DATA, PORT: String(PORT), ACCESS_LOG: '0', APP_URL: 'http://localhost' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/healthz`)).ok) break; } catch (e) { /* not yet */ } await wait(100); }
  await signup(A, 'Gamma', ADMIN_A);
  await A.post('/verify', { token: mailLink('verify', ADMIN_A) });
});
after(() => { server.kill('SIGTERM'); fs.rmSync(DATA, { recursive: true, force: true }); });

const clients = [['Code client', 'Société', 'Ville', 'Date facture', 'Montant'],
  ['C-10', 'Alpha SARL', 'Laghouat', '2026-01-05', '1200'],
  ['C-11', 'Beta EURL', 'Aflou', '2026-02-11', '800'],
  ['C-12', 'Gamma SPA', 'Laghouat', '2026-03-20', '5400']];
let tid, m;
const rowsOf = async () => (await A.post(`/tables/${tid}/query`, { spec: { q: '', filters: [] }, limit: 100 })).data.rows;

test('a table with a client code: suggested identifier, no birth-date guesses', async () => {
  const up = await A.call('POST', '/import/upload', xlsx(clients), { 'x-filename': 'clients.xlsx' });
  let j; do { await wait(150); j = (await A.get('/jobs/' + up.data.job)).data; } while (j.status === 'parsing');
  const s = j.sheets[0];
  assert.equal(s.suggestKey.idx[0], 0, 'Code client should be suggested');
  const r = await importFile(A, 'clients.xlsx', xlsx(clients), { key: s.suggestKey, name: 'Clients' });
  tid = r.tableId; m = (await A.get('/tables/' + tid)).data;
  assert.deepEqual(m.key.cols, [m.cols[0].c]);
  const ins = (await A.get(`/tables/${tid}/insights`)).data;
  assert.equal(ins.ages, null, 'an invoice date is not a birth date');
  assert.ok(!ins.findings.some(f => f.key === 'minors'));
  assert.ok(ins.findings.some(f => f.key === 'key_ok'));
});

test('cell edits update the identifier and can be undone', async () => {
  const row = (await rowsOf()).find(r => r[m.cols[0].c] === 'C-11');
  const e = await A.post(`/tables/${tid}/cells`, { changes: [{ id: row._id, c: m.cols[0].c, v: 'C-10' }, { id: row._id, c: m.cols[2].c, v: 'Ksar El Hirane' }] });
  assert.equal(e.status, 200, JSON.stringify(e.data));
  let ins = (await A.get(`/tables/${tid}/insights`)).data;
  assert.ok(ins.findings.some(f => f.key === 'key_dup'), 'duplicate code now found');
  const dup = await A.post(`/tables/${tid}/query`, { spec: { q: '', filters: [{ c: m.cols[0].c, op: 'key_dup' }] } });
  assert.equal(dup.data.total, 2);
  const hist = (await A.get(`/tables/${tid}/history`)).data;
  const u = await A.post(`/edits/${hist.edits[0].id}/undo`);
  assert.equal(u.status, 200, JSON.stringify(u.data));
  const back = (await rowsOf()).find(r => r._id === row._id);
  assert.equal(back[m.cols[0].c], 'C-11'); assert.equal(back[m.cols[2].c], 'Aflou');
  assert.equal(back._nin, 'c11');
});

test('deleted rows go to the trash and come back', async () => {
  const row = (await rowsOf())[0];
  const d = await A.del(`/tables/${tid}/rows/${row._id}`);
  assert.equal(d.status, 200);
  assert.equal((await rowsOf()).length, 2);
  const tr = (await A.get('/trash')).data;
  assert.equal(tr.length, 1);
  assert.equal((await A.post(`/trash/${tr[0].id}/restore`)).status, 200);
  assert.equal((await rowsOf()).length, 3);
});

test('identifier columns are protected; a table can have no identifier', async () => {
  const r = await A.post(`/tables/${tid}/columns`, { op: 'delete', c: m.cols[0].c });
  assert.equal(r.data.error, 'cannot_delete_key');
  const k = await A.put('/tables/' + tid, { key: null });
  assert.equal(k.status, 200, JSON.stringify(k.data));
  const nm = (await A.get('/tables/' + tid)).data;
  assert.equal(nm.key, null);
  const ins = (await A.get(`/tables/${tid}/insights`)).data;
  assert.ok(ins.findings.some(f => f.key === 'no_key' && f.action.settings));
  assert.equal((await A.post(`/tables/${tid}/columns`, { op: 'delete', c: m.cols[0].c })).status, 200);
});

test('workshop: sample, play a combo on the whole file, custom cards, progress', async () => {
  const up = await A.call('POST', '/files/upload', xlsx([['Nom', 'Ville', 'Montant'], [' Benali ', 'Laghouat', '1 200,50'], ['Saidi', 'aflou', '800'], ['Saidi', 'aflou', '800'], ['Hamdi', 'Aflou', '300']]), { 'x-filename': 'ventes.xlsx' });
  assert.equal(up.status, 200, JSON.stringify(up.data));
  const src = 'f' + up.data.id;
  const s = (await A.get(`/play/sample?src=${src}&n=2`)).data;
  assert.deepEqual(s.cols, ['Nom', 'Ville', 'Montant']); assert.equal(s.total, 4); assert.equal(s.rows.length, 4);
  const steps = [{ id: 'trim', p: {} }, { id: 'dedupe', p: {} }, { id: 'fix_numbers', p: { cols: ['Montant'] } }, { id: 'group', p: { by: ['Ville'], vals: ['Montant'] } }];
  const r = await A.post('/play/run', { src, steps, format: 'xlsx', name: 'Résumé' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.rowsIn, 4); assert.equal(r.data.rowsOut, 2);
  const file = await A.get(`/files/${r.data.outputs[0].id}/download`);
  const wb = X.read(file.data); const rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
  assert.deepEqual(rows[0], ['Ville', 'Nombre', 'Total Montant']);
  assert.deepEqual(rows.find(x => x[0] === 'aflou' || x[0] === 'Aflou').slice(1), [2, 1100], 'real numbers in Excel');
  // a broken step is reported with its position
  const bad = await A.post('/play/run', { src, steps: [{ id: 'keep_cols', p: { cols: ['Inconnue'] } }] });
  assert.equal(bad.status, 400); assert.equal(bad.data.step, 0); assert.equal(bad.data.detail.error, 'missing_col');
  // tables can be played too, and another file can be looked up
  const t2 = await A.post('/play/run', { src: 't' + tid, steps: [{ id: 'lookup', p: { file: src, col: m.cols[1].c && 'Société', other: 'Nom', bring: ['Ville'] } }] });
  assert.equal(t2.status, 200, JSON.stringify(t2.data));
  const c = await A.post('/cards', { name: 'Ménage', emoji: '🧹', color: '#1fa67a', steps });
  assert.equal(c.status, 200);
  const cards = (await A.get('/cards')).data; assert.equal(cards[0].steps.length, 4);
  const r2 = await A.post('/play/run', { src, steps: [{ id: 'custom', name: 'Ménage', steps: cards[0].steps }] });
  assert.equal(r2.data.rowsOut, 2);
  await A.put('/me/game', { xp: 120, badges: ['first'], seen: ['trim'] });
  assert.equal((await A.get('/me/game')).data.xp, 120);
});
