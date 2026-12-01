'use strict';
// Request context: every authenticated request runs inside its organization's context.
// `db` is a stand-in that always points at the current organization's own database file,
// so data code cannot reach another organization's data by mistake.
const { AsyncLocalStorage } = require('node:async_hooks');

const als = new AsyncLocalStorage();
function store() {
  const s = als.getStore();
  if (!s || !s.db) throw new Error('no_org_context');
  return s;
}
const db = new Proxy({}, {
  get(_, k) { const d = store().db; const v = d[k]; return typeof v === 'function' ? v.bind(d) : v; },
});
// Keep the current context for callbacks that run later (worker messages, timers).
const capture = () => { const s = als.getStore(); return fn => (...a) => als.run(s, () => fn(...a)); };

module.exports = { als, db, store, capture, run: (s, fn) => als.run(s, fn), current: () => als.getStore() };
