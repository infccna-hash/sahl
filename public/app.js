'use strict';
(() => {
/* ================= basics ================= */
const I = window.I18N;
let LANG = 'fr';
try { LANG = localStorage.getItem('sahl_lang') || 'fr'; } catch (e) { /* private mode */ }
const LI = { fr: 0, ar: 1, en: 2 };
const t = (k, v) => { const e = I[k] || [k, k, k]; let s = e[LI[LANG] ?? 0] || e[0]; if (v) for (const x in v) s = s.split('{' + x + '}').join(v[x]); return s; };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = n => Number(n || 0).toLocaleString('fr-FR');
const D = ts => ts ? new Date(ts).toLocaleString(LANG === 'ar' ? 'ar-DZ' : 'fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const S = { user: null, tables: [], pending: null, pendingCross: null, pendingClean: null };
const RANK = { lecteur: 0, agent: 1, admin: 2 };
const can = r => S.user && RANK[S.user.role] >= RANK[r];
const debounce = (fn, ms) => { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const fold = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const d8 = v => { const m = String(v ?? '').trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/); if (m) { let y = +m[3]; if (y < 100) y += y > 30 ? 1900 : 2000; return y + m[2].padStart(2, '0') + m[1].padStart(2, '0'); } const i = String(v ?? '').match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/); return i ? i[1] + i[2].padStart(2, '0') + i[3].padStart(2, '0') : ''; };
const CONC = [['nom', /^(nom|name|last ?name|nom de famille|surname|اللقب)$/i], ['prenom', /pr[eé]nom|first ?name|^الاسم/i], ['dob', /naiss|birth|ddn|dob|date.?n\b|تاريخ.*ازدياد|تاريخ الميلاد/i],
  ['sexe', /^(sexe|sex|genre|gender|الجنس)$/i], ['commune', /commune|ville|city|lieu|البلدية/i], ['wilaya', /wilaya|الولاية/i], ['tel', /t[eé]l|phone|mobile|portable|الهاتف/i], ['montant', /montant|amount|pension|salaire|somme|المبلغ/i]];
const concept = c => (CONC.find(x => x[1].test(String(c).trim())) || [null])[0];
const TRASH_DAYS = 30;
const ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  upload: '<path d="M12 16V4m0 0L7 9m5-5l5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>',
  cross: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
  clean: '<path d="M5 3v4M3 5h4M6 17v4M4 19h4M13 3l2.5 5.5L21 11l-5.5 2.5L13 19l-2.5-5.5L5 11l5.5-2.5z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-5-6.7"/>',
  log: '<path d="M5 4h14v16H5zM9 8h6M9 12h6M9 16h4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  alert: '<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  download: '<path d="M12 4v12m0 0l-5-5m5 5l5-5M4 20h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  save: '<path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6"/>',
  undo: '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
  play: '<path d="M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M10 8.5v7l5.5-3.5z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

async function api(method, path, body) {
  let r;
  try { r = await fetch('/api' + path, { method, headers: { 'x-sahl': '1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch (e) { throw new Error('network'); }
  if (r.status === 401 && path !== '/login') { S.user = null; render(); throw new Error('login'); }
  const j = await r.json().catch(() => ({}));
  // account state changed elsewhere (email not confirmed, organization suspended): reload and show the right screen
  if (r.status === 403 && (j.error === 'verify_email' || j.error === 'org_suspended') && !['/login', '/signup'].includes(path)) { await loadState().catch(() => {}); if (j.error === 'org_suspended') S.user = null; render(); }
  if (!r.ok) throw new Error(j.error || 'error');
  return j;
}
const errText = e => I['err_' + e.message] ? t('err_' + e.message) : t('err_generic', { e: e.message });
function toast(msg, kind) { const d = document.createElement('div'); d.className = 'toast ' + (kind || ''); d.textContent = msg; $('#toasts').appendChild(d); setTimeout(() => d.remove(), 4000); }
const fail = e => { if (e && e.message !== 'login') toast(errText(e), 'bad'); };
async function loadTables() { S.tables = await api('GET', '/tables'); return S.tables; }

function modal(html, wide) {
  const m = $('#modal');
  m.innerHTML = `<div class="mcard${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false;
  let onClose = null;
  const close = () => { m.hidden = true; m.innerHTML = ''; document.removeEventListener('keydown', key); onClose && onClose(); };
  const key = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) close(); };
  const f = m.querySelector('input:not([readonly]),select,textarea'); if (f) setTimeout(() => f.focus(), 40);
  return { el: m.firstChild, close, set onClose(fn) { onClose = fn; } };
}
function confirmBox(msg, danger) {
  return new Promise(res => {
    let done = false;
    const md = modal(`<p style="font-size:17px;margin:0">${esc(msg)}</p><div class="mfoot"><button data-close>${t('cancel')}</button><button class="pri${danger ? ' danger' : ''}" id="mOk">${t('confirm')}</button></div>`);
    md.onClose = () => { if (!done) res(false); };
    $('#mOk', md.el).onclick = () => { done = true; md.close(); res(true); };
  });
}
function promptBox(title, label, value) {
  return new Promise(res => {
    let done = false;
    const md = modal(`<div class="mhead"><h2>${esc(title)}</h2></div><form id="pf" class="stack"><label>${esc(label)}<input type="text" id="pv" value="${esc(value || '')}" required></label><div class="mfoot"><button type="button" data-close>${t('cancel')}</button><button class="pri">${t('save')}</button></div></form>`);
    md.onClose = () => { if (!done) res(null); };
    $('#pf', md.el).onsubmit = e => { e.preventDefault(); done = true; const v = $('#pv', md.el).value.trim(); md.close(); res(v || null); };
  });
}

/* ================= shell & routing ================= */
function setLang(l, save) {
  LANG = ['fr', 'ar', 'en'].includes(l) ? l : 'fr';
  try { localStorage.setItem('sahl_lang', LANG); } catch (e) { /* ignore */ }
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  document.title = S.appName || t('app');
  if (save && S.user) api('PUT', '/me', { lang: LANG }).catch(() => {});
}
const langSel = cls => `<select class="${cls || 'langsel'}" data-langsel aria-label="${t('language')}">${[['fr', 'Français'], ['ar', 'العربية'], ['en', 'English']].map(([k, l]) => `<option value="${k}"${LANG === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
// The menu: the three things everyone uses, the rest behind "More"
const NAV = [['', 'play', 'nav_play'], ['files', 'folder', 'files'], ['tables', 'table', 'tables']];
const NAV_MORE = [['home', 'home', 'nav_dashboard'], ['import', 'upload', 'import', 'agent'], ['cross', 'cross', 'cross'], ['clean', 'clean', 'clean', 'agent'], ['stats', 'chart', 'stats'], ['queries', 'bookmark', 'nav_queries'], ['trash', 'trash', 'trash'],
  ['users', 'users', 'users', 'admin'], ['audit', 'log', 'audit', 'admin'], ['backups', 'save', 'backups', 'admin'], ['org', 'home', 'org_settings', 'admin'], ['platform', 'chart', 'platform', 'platform']];
const navOk = n => !n[3] || (n[3] === 'platform' ? S.user.platformAdmin : can(n[3]));
function shell(h) {
  let cur = h.startsWith('t/') ? (h.endsWith('/stats') ? 'stats' : 'tables') : h.split('/')[0]; if (cur === 'tools') cur = 'files'; if (cur === 'play') cur = '';
  const more = NAV_MORE.filter(navOk), moreOn = more.some(n => n[0] === cur);
  return `<header class="top"><div class="topin"><a class="logo" href="#/">${esc(S.appName || t('app'))}<span>${esc(S.org ? S.org.name : '')}</span></a>
    <nav class="nav">${NAV.filter(navOk).map(([k, ic, l]) => `<a href="#/${k}" class="${cur === k ? 'on' : ''}">${icon(ic)}${t(l)}</a>`).join('')}
      <details class="more"><summary class="${moreOn ? 'on' : ''}">${icon('menu')}${t('nav_more')}</summary><div class="morebox">${more.map(([k, ic, l]) => `<a href="#/${k}" class="${cur === k ? 'on' : ''}">${icon(ic)}${t(l)}</a>`).join('')}</div></details></nav>
    <form class="gsearch" id="gs" role="search"><input type="search" id="gq" placeholder="${t('gsearch_ph')}" aria-label="${t('gsearch_ph')}" value="${esc(h.startsWith('p/') ? decodeURIComponent(h.slice(2)) : '')}"></form>
    <div class="who">${langSel()}
    <a href="#/account" style="color:#fff;display:flex;gap:6px;align-items:center;text-decoration:none">${icon('user')}<span>${esc(S.user.name || S.user.email)}</span></a>
    <button data-logout>${t('logout')}</button></div></div></header><main id="main"></main>`;
}
const routes = [[/^$/, el => window.PLAY.page(el)], [/^play$/, el => window.PLAY.page(el)], [/^play\/([ft]\d+)$/, (el, src) => window.PLAY.page(el, src)], [/^home$/, pageHome], [/^import$/, pageImport], [/^tables$/, pageTables], [/^t\/(\d+)$/, pageTable], [/^t\/(\d+)\/stats$/, pageStats],
  [/^stats$/, pageStatsPick], [/^p\/(.+)$/, pagePerson], [/^files$/, el => pageFiles(el)], [/^tools$/, el => pageTools(el)], [/^trash$/, pageTrash], [/^backups$/, pageBackups], [/^cross$/, pageCross], [/^clean$/, pageClean],
  [/^queries$/, pageQueries], [/^users$/, pageUsers], [/^audit$/, pageAudit], [/^account$/, pageAccount], [/^org$/, pageOrg], [/^platform$/, pagePlatform]];
const go = h => { if ((location.hash || '#/') === '#/' + h) render(); else location.hash = '#/' + h; };
window.addEventListener('hashchange', () => render());
document.addEventListener('click', e => {
  const l = e.target.closest('[data-lang]'); if (l) { setLang(l.dataset.lang, true); render(); return; }
  const lk = e.target.closest('a[href^="#/"]'); if (lk && lk.getAttribute('href') === (location.hash || '#/')) { e.preventDefault(); render(); return; }
  if (e.target.closest('[data-logout]')) api('POST', '/logout', {}).finally(() => { S.user = null; S.org = null; location.hash = '#/'; render(); });
});
document.addEventListener('click', e => { const d = document.querySelector('details.more[open]'); if (d && (!d.contains(e.target) || e.target.closest('.morebox a'))) d.open = false; });
document.addEventListener('change', e => { if (e.target.matches('[data-langsel]')) { setLang(e.target.value, true); render(); } });
async function loadState() {
  const s = await api('GET', '/state');
  S.user = s.user; S.org = s.org; S.appName = s.appName; S.signupOpen = s.signupOpen; S.mailConfigured = s.mailConfigured;
}
let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  setLang(LANG, false);
  const app = $('#app'); $('#modal').hidden = true;
  const h = (location.hash || '').replace(/^#\/?/, '');
  const pub = h.match(/^(signup|forgot|reset|verify|join)(?:\/(.+))?$/);
  if (pub && (pub[1] !== 'signup' || !S.user)) return pageAuth(app, pub[1], pub[2]);
  if (!S.user) return pageAuth(app, 'login');
  if (!S.user.verified) return pageVerifyPending(app);
  if (window.PLAY) window.PLAY.leave();
  app.innerHTML = shell(h);
  $('#gs').onsubmit = e => { e.preventDefault(); const v = $('#gq').value.trim(); if (v.length >= 3) go('p/' + encodeURIComponent(v)); else toast(t('err_search_short')); };
  const main = $('#main');
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) { try { await fn(main, ...m.slice(1)); } catch (e) { if (seq === renderSeq) { fail(e); if (!main.innerHTML.trim()) main.innerHTML = `<div class="err">${esc(errText(e))}</div>`; } } return; }
  }
  go('');
}

/* ================= sign in, sign up, email links ================= */
const authFrame = (inner, title, sub) => `<div class="auth"><div class="card authcard">
  <div class="row" style="justify-content:space-between;align-items:center"><div class="logo">${esc(S.appName || t('app'))}</div>${langSel('authlang')}</div>
  <p class="mute" style="margin:0">${t('tagline')}</p><h2 style="margin:6px 0 0">${title}</h2>${sub ? `<p class="mute" style="margin:0">${sub}</p>` : ''}${inner}
  <p class="small mute legal"><a href="/legal/terms.html" target="_blank" rel="noopener">${t('legal_terms')}</a> · <a href="/legal/privacy.html" target="_blank" rel="noopener">${t('legal_privacy')}</a></p></div></div>`;
async function pageAuth(app, mode, token) {
  const done = async r => { S.user = r.user; S.org = r.org; if (r.user && r.user.lang) setLang(r.user.lang, false); location.hash = '#/'; await loadState().catch(() => {}); render(); };
  const errBox = '<div id="aerr" aria-live="polite"></div>';
  const showErr = e => { $('#aerr').innerHTML = `<div class="err">${esc(errText(e))}</div>`; };
  if (mode === 'signup') {
    app.innerHTML = authFrame(`<form id="af" class="stack">
      <label>${t('org_name')}<input type="text" id="so" required autocomplete="organization"></label>
      <label>${t('fullname')}<input type="text" id="sn" required autocomplete="name"></label>
      <label>${t('email')}<input type="email" id="se" required autocomplete="email" autocapitalize="none"></label>
      <label>${t('password')}<input type="password" id="sp" required autocomplete="new-password" minlength="10"></label><div class="small mute">${t('pass_rule')}</div>
      <label class="chk"><input type="checkbox" id="sa" required> <span>${t('accept_terms', { terms: `<a href="/legal/terms.html" target="_blank" rel="noopener">${t('terms')}</a>`, privacy: `<a href="/legal/privacy.html" target="_blank" rel="noopener">${t('privacy')}</a>` })}</span></label>
      ${errBox}<button class="pri big">${t('signup_btn')}</button><a href="#/">${t('have_account')}</a></form>`, t('signup_title'), t('signup_sub'));
    if (!S.signupOpen) $('#aerr').innerHTML = `<div class="note">${t('err_signup_closed')}</div>`;
    $('#af').onsubmit = async e => { e.preventDefault(); try { done(await api('POST', '/signup', { org: $('#so').value.trim(), name: $('#sn').value.trim(), email: $('#se').value.trim(), password: $('#sp').value, accept: $('#sa').checked, lang: LANG })); } catch (err) { showErr(err); } };
    return;
  }
  if (mode === 'forgot') {
    app.innerHTML = authFrame(`<form id="af" class="stack"><label>${t('email')}<input type="email" id="fe" required autocomplete="email"></label>${errBox}<button class="pri big">${t('forgot_btn')}</button><a href="#/">${t('back')}</a></form>`, t('forgot_title'), t('forgot_sub'));
    $('#af').onsubmit = async e => { e.preventDefault(); try { await api('POST', '/forgot', { email: $('#fe').value.trim() }); $('#aerr').innerHTML = `<div class="ok">${t('forgot_sent')}</div>`; } catch (err) { showErr(err); } };
    return;
  }
  if (mode === 'reset') {
    app.innerHTML = authFrame(`<form id="af" class="stack"><label>${t('new_pass')}<input type="password" id="rp" required autocomplete="new-password" minlength="10"></label><div class="small mute">${t('pass_rule')}</div>${errBox}<button class="pri big">${t('save')}</button></form>`, t('reset_title'));
    $('#af').onsubmit = async e => { e.preventDefault(); try { await api('POST', '/reset', { token, password: $('#rp').value }); $('#af').innerHTML = `<div class="ok">${t('reset_done')}</div><a class="btn pri big" href="#/">${t('login_btn')}</a>`; } catch (err) { showErr(err); } };
    return;
  }
  if (mode === 'verify') {
    app.innerHTML = authFrame(`<p class="mute">${t('loading')}</p>`, t('verify_title'));
    try { await api('POST', '/verify', { token }); await loadState().catch(() => {}); toast(t('verify_ok'), 'good'); location.hash = '#/'; render(); }
    catch (err) { app.innerHTML = authFrame(`<div class="err">${esc(errText(err))}</div><a class="btn" href="#/">${t('back')}</a>`, t('verify_title')); }
    return;
  }
  if (mode === 'join') {
    let inv;
    try { inv = await api('GET', '/invite/' + encodeURIComponent(token)); } catch (err) { app.innerHTML = authFrame(`<div class="err">${esc(errText(err))}</div><a class="btn" href="#/">${t('back')}</a>`, t('login_title')); return; }
    if (inv.lang && !localStorage.getItem('sahl_lang')) setLang(inv.lang, false);
    app.innerHTML = authFrame(`<form id="af" class="stack"><label>${t('fullname')}<input type="text" id="jn" required autocomplete="name"></label>
      <label>${t('password')}<input type="password" id="jp" required autocomplete="new-password" minlength="10"></label><div class="small mute">${t('pass_rule')}</div>${errBox}<button class="pri big">${t('join_btn')}</button></form>`,
      t('join_title', { org: esc(inv.org) }), t('join_sub', { email: esc(inv.email), role: t('r_' + inv.role) }));
    $('#af').onsubmit = async e => { e.preventDefault(); try { done(await api('POST', '/join', { token, name: $('#jn').value.trim(), password: $('#jp').value })); } catch (err) { showErr(err); } };
    return;
  }
  app.innerHTML = authFrame(`<form id="af" class="stack" autocomplete="on">
    <label>${t('email')}<input type="email" id="un" required autocomplete="username" autocapitalize="none"></label>
    <label>${t('password')}<input type="password" id="pw" required autocomplete="current-password"></label>
    ${errBox}<button class="pri big">${t('login_btn')}</button>
    <div class="row" style="justify-content:space-between"><a href="#/forgot">${t('forgot')}</a>${S.signupOpen ? `<a href="#/signup">${t('no_account')}</a>` : ''}</div></form>`, t('login_title'));
  $('#af').onsubmit = async e => { e.preventDefault(); try { done(await api('POST', '/login', { email: $('#un').value.trim(), password: $('#pw').value })); } catch (err) { showErr(err); } };
}
function pageVerifyPending(app) {
  app.innerHTML = authFrame(`<div class="stack">${S.mailConfigured ? '' : `<div class="note small">${t('verify_dev')}</div>`}<div id="aerr"></div>
    <button class="pri big" id="vr">${t('verify_resend')}</button><button data-logout>${t('logout')}</button></div>`, t('verify_title'), t('verify_sub', { email: esc(S.user.email) }));
  $('#vr').onclick = async () => { try { await api('POST', '/verify/resend', {}); $('#aerr').innerHTML = `<div class="ok">${t('verify_sent')}</div>`; } catch (e) { $('#aerr').innerHTML = `<div class="err">${esc(errText(e))}</div>`; } };
}

/* ================= home ================= */
function tableCards(list) {
  if (!list.length) return `<div class="card empty">${t('no_tables')}<div style="margin-top:12px">${can('agent') ? `<a class="btn pri" href="#/import">${icon('upload')}${t('act_import')}</a>` : ''}</div></div>`;
  return `<div class="grid">${list.map(x => `<div class="card tcard"><h3>${esc(x.name)}</h3>
    <div class="meta"><span class="num">${N(x.rows)}</span> ${t('rows')} · ${x.cols.length ?? x.cols} ${t('columns')}<br>${t('updated')} ${D(x.updated_at)}</div>
    <div>${x.key ? `<span class="pill" title="${t('key_title')}">${icon('check')}${esc((x.keyNames || (x.key.cols || []).map(c => (x.cols.find ? x.cols.find(y => y.c === c) || {} : {}).name || c)).join(' + '))}</span>` : `<span class="pill grey">${t('key_missing')}</span>`}</div>
    <div class="row"><a class="btn pri" href="#/t/${x.id}">${icon('table')}${t('open')}</a><a class="btn" href="#/t/${x.id}/stats">${icon('chart')}${t('stats')}</a></div></div>`).join('')}</div>`;
}
async function pageHome(el) {
  const o = await api('GET', '/overview');
  const acts = [['import', 'upload', 'act_import', 'agent'], ['tables', 'table', 'act_tables'], ['cross', 'cross', 'act_cross'], ['clean', 'clean', 'act_clean', 'agent'], ['stats', 'chart', 'act_stats'], ['tools', 'folder', 'act_files'], ['queries', 'bookmark', 'act_queries']];
  el.innerHTML = `<h1>${t('hello', { name: esc(S.user.name) })}</h1><p class="mute">${t('home_sub')}</p>
    <div class="acts">${acts.filter(a => !a[3] || can(a[3])).map(([h, ic, k]) => `<a class="act" href="#/${h}"><div class="ic">${icon(ic)}</div><div><b>${t(k)}</b><span>${t(k + '_d')}</span></div></a>`).join('')}</div>
    ${o.lastBackup !== undefined && Date.now() - o.lastBackup > 2 * 86400e3 ? `<div class="err" style="margin-bottom:14px">${icon('alert')} ${o.lastBackup ? t('bk_old', { n: Math.floor((Date.now() - o.lastBackup) / 86400e3) }) : t('bk_never')} <a href="#/backups">${t('bk_title')}</a></div>` : ''}
    <div class="kpis"><div class="kpi"><b>${N(o.tables.length)}</b><span>${t('kpi_tables')}</span></div><div class="kpi"><b>${N(o.totalRows)}</b><span>${t('kpi_rows')}</span></div><div class="kpi"><b>${N(o.queries)}</b><span>${t('kpi_queries')}</span></div><a class="kpi" href="#/trash" style="text-decoration:none;color:inherit"><b>${N(o.trash)}</b><span>${t('trash')}</span></a></div>
    <h2>${t('tables')}</h2>${tableCards(o.tables.slice(0, 6).map(x => ({ ...x, cols: { length: x.cols } })))}
    ${o.recent.length ? `<h2>${t('recent')}</h2><div class="card"><div class="scroll" style="border:0;max-height:none"><table><tbody>${o.recent.map(r => `<tr><td class="num">${D(r.ts)}</td><td>${esc(r.username)}</td><td>${esc(t('a_' + r.action))}</td><td class="mute">${esc(r.detail)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
}
async function pageTables(el) {
  await loadTables();
  el.innerHTML = `<div class="row" style="align-items:center;margin-bottom:16px"><h1>${t('tables')}</h1>${can('agent') ? `<a class="btn pri right" href="#/import">${icon('upload')}${t('act_import')}</a>` : ''}</div>${tableCards(S.tables)}`;
}
async function pageStatsPick(el) {
  await loadTables();
  if (S.tables.length === 1) return go(`t/${S.tables[0].id}/stats`);
  el.innerHTML = `<h1>${t('act_stats')}</h1><p class="mute">${t('choose_table')}</p>${tableCards(S.tables)}`;
}

/* ================= identifier picker (import and column settings) ================= */
const KINDS = ['text', 'digits', 'nin', 'phone', 'email'];
// cols: [{ v, name, kind }]; init: { vals: [...], kind } or null. Returns a getter: { vals, kind } or null.
function keyPicker(box, cols, init, suggestV) {
  let mode = !init || !init.vals.length ? 'none' : init.vals.length > 1 ? 'many' : 'one';
  let one = init && init.vals.length === 1 ? init.vals[0] : (suggestV ?? (cols[0] && cols[0].v));
  let kind = init && init.kind ? init.kind : ((cols.find(c => c.v === one) || {}).kind || 'text');
  let many = new Set(init && init.vals.length > 1 ? init.vals : []);
  if (!init && suggestV != null) mode = 'one';
  function draw() {
    box.innerHTML = `<div class="keybox stack"><div><b>${t('key_title')}</b><div class="small mute">${t('key_help')}</div></div>
      <div class="chips">${['one', 'many', 'none'].map(m => `<label class="chip btn${mode === m ? ' on' : ''}"><input type="radio" name="kpm" value="${m}" hidden${mode === m ? ' checked' : ''}>${t('key_' + m)}</label>`).join('')}</div>
      ${mode === 'one' ? `<div class="row"><label>${t('key_title')}<select data-k1>${cols.map(c => `<option value="${esc(c.v)}"${String(c.v) === String(one) ? ' selected' : ''}>${esc(c.name)}${String(c.v) === String(suggestV) ? ' · ' + t('key_suggested') : ''}</option>`).join('')}</select></label>
        <label>${t('key_kind')}<select data-kk>${KINDS.map(k => `<option value="${k}"${k === kind ? ' selected' : ''}>${t('kind_' + k)}</option>`).join('')}</select></label></div>` : ''}
      ${mode === 'many' ? `<div class="small mute">${t('key_pick_cols')}</div><div class="kmany">${cols.map(c => `<label class="chk"><input type="checkbox" data-km="${esc(c.v)}"${many.has(String(c.v)) ? ' checked' : ''}> ${esc(c.name)}</label>`).join('')}</div>` : ''}</div>`;
  }
  box.onchange = e => {
    const x = e.target;
    if (x.name === 'kpm') { mode = x.value; draw(); return; }
    if (x.dataset.k1 != null) { one = x.value; kind = (cols.find(c => String(c.v) === one) || {}).kind || 'text'; draw(); return; }
    if (x.dataset.kk != null) { kind = x.value; return; }
    if (x.dataset.km != null) { x.checked ? many.add(x.dataset.km) : many.delete(x.dataset.km); if (many.size > 5) { many.delete(x.dataset.km); x.checked = false; } }
  };
  draw();
  return () => mode === 'none' ? null : mode === 'one' ? { vals: [one], kind } : (many.size ? { vals: cols.map(c => String(c.v)).filter(v => many.has(v)), kind: 'text' } : null);
}

/* ================= import ================= */
function upload(file, onp) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest(); x.open('POST', '/api/import/upload');
    x.setRequestHeader('x-sahl', '1'); x.setRequestHeader('x-filename', encodeURIComponent(file.name));
    x.upload.onprogress = e => e.lengthComputable && onp(e.loaded / e.total);
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch (e) { /* ignore */ } x.status < 300 ? res(j) : rej(new Error(j.error || 'error')); };
    x.onerror = () => rej(new Error('network')); x.send(file);
  });
}
async function pageImport(el) {
  if (!can('agent')) return go('');
  await loadTables();
  const steps = n => `<div class="steps">${[t('imp_title'), t('imp_step2'), t('import')].map((s, i) => `<span class="${i === n ? 'on' : ''}">${i + 1}. ${s}</span>`).join('')}</div>`;
  const progress = (label, p, sub) => `<div class="card prog"><b>${esc(label)}</b><div class="track"><div class="fill" style="width:${(p * 100).toFixed(1)}%"></div></div><div class="mute small">${esc(sub || '')}</div></div>`;
  el.innerHTML = `<h1>${t('imp_title')}</h1>${steps(0)}<div id="iz"><label class="drop" id="dz">${icon('upload')}<b>${t('imp_drop')}</b><span class="mute">${t('imp_types')}</span><input type="file" id="fi" hidden accept=".xls,.xlsx,.xlsb,.xlsm,.ods,.csv,.txt,.dbf"></label></div>`;
  const iz = $('#iz'), dz = $('#dz');
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) start(f); };
  $('#fi').onchange = e => { const f = e.target.files[0]; if (f) start(f); };
  if (S.pendingJob) { const pj = S.pendingJob; S.pendingJob = null; resume(pj); }
  async function resume(pj) {
    try {
      let j, k = 0;
      do { await sleep(400); j = await api('GET', '/jobs/' + pj.job); k++; iz.innerHTML = progress(t('imp_reading'), Math.min(.95, 1 - Math.exp(-k / 12)), pj.name); } while (j.status === 'parsing');
      if (j.status === 'error') throw new Error(j.error);
      choose(pj.job, j.sheets, { name: pj.name });
    } catch (e) { fail(e); iz.innerHTML = `<div class="err">${esc(errText(e))}</div>`; }
  }
  async function start(file) {
    const mb = (file.size / 1048576).toFixed(1);
    try {
      iz.innerHTML = progress(t('imp_sending'), 0, `${file.name} · ${mb} MB`);
      const up = await upload(file, p => { iz.innerHTML = progress(t('imp_sending'), p, `${file.name} · ${mb} MB`); });
      let j, k = 0;
      do { await sleep(400); j = await api('GET', '/jobs/' + up.job); k++; iz.innerHTML = progress(t('imp_reading'), Math.min(.95, 1 - Math.exp(-k / 12)), `${file.name} · ${mb} MB`); } while (j.status === 'parsing');
      if (j.status === 'error') throw new Error(j.error);
      choose(up.job, j.sheets, file);
    } catch (e) { fail(e); iz.innerHTML = `<div class="err">${esc(errText(e))}</div><p><a class="btn" href="#/import">${t('imp_another')}</a></p>`; }
  }
  function choose(job, sheets, file) {
    el.querySelector('.steps').outerHTML = steps(1);
    const base = file.name.replace(/\.[^.]+$/, '');
    iz.innerHTML = `<div class="card stack">
      <div class="row"><label>${t('imp_sheet')}<select id="sh">${sheets.map((s, i) => `<option value="${i}">${esc(s.name)} (${t('imp_approx', { n: N(s.approxRows) })})</option>`).join('')}</select></label></div>
      <label>${t('imp_mode')}</label>
      <div class="radio"><label><input type="radio" name="md" value="new" checked> ${t('imp_new')}</label>
      ${S.tables.length ? `<label><input type="radio" name="md" value="append"> ${t('imp_append')}</label><label><input type="radio" name="md" value="replace"> ${t('imp_replace')}</label>` : ''}</div>
      <div class="row"><label id="nmL">${t('imp_name')}<input type="text" id="nm" value="${esc(base)}"></label>
      <label id="tgL" hidden>${t('imp_target')}<select id="tg">${S.tables.map(x => `<option value="${x.id}">${esc(x.name)} (${N(x.rows)} ${t('rows')})</option>`).join('')}</select></label></div>
      <div id="kyL"></div><div id="mapBox"></div><div id="dateBox"></div>
      <div><b>${t('imp_preview')}</b><div class="scroll" id="pv" style="margin-top:8px;max-height:320px"></div></div>
      <div id="goMsg"></div><div class="row"><button class="pri big" id="go">${icon('upload')}${t('imp_go')}</button></div></div>`;
    const mode = () => $('input[name=md]:checked').value, sheet = () => sheets[$('#sh').value], head = () => sheet().preview[0] || [];
    let getKey = () => null;
    const target = () => S.tables.find(x => x.id === Number($('#tg').value));
    let mapping = null;
    const sample = i => { for (const r of sheet().preview.slice(1)) if (r[i]) return r[i]; return ''; };
    function drawMap() {
      if (mode() === 'new') { $('#mapBox').innerHTML = ''; mapping = null; return check(); }
      const tm = target(), used = new Set();
      mapping = head().map(h => {
        const ex = tm.cols.find(c => fold(c.name) === fold(h) && !used.has(c.c)); if (ex) { used.add(ex.c); return { v: ex.c, s: 'exact' }; }
        const cc = concept(h), ec = cc && tm.cols.find(c => concept(c.name) === cc && !used.has(c.c)); if (ec) { used.add(ec.c); return { v: ec.c, s: 'suggest' }; }
        return { v: '', s: '' };
      });
      $('#mapBox').innerHTML = `<h3>${t('map_title')}</h3><div class="scroll" style="max-height:none"><table><thead><tr><th>${t('map_file_col')}</th><th>${t('map_example')}</th><th>${t('map_goes')}</th></tr></thead><tbody>
        ${head().map((h, i) => `<tr><td><b>${esc(h)}</b></td><td class="mute">${esc(sample(i))}</td><td style="max-width:none"><div class="row" style="flex-wrap:nowrap;align-items:center"><select data-mp="${i}" style="min-width:200px">
          <option value="">${t('map_choose')}</option>${tm.cols.map(c => `<option value="${c.c}"${mapping[i].v === c.c ? ' selected' : ''}>${esc(c.name)}${c.c === tm.key && tm.key.cols.includes(c.c) ? ' (' + t('key_title') + ')' : ''}</option>`).join('')}
          <option value="new">${t('map_new')}</option><option value="skip">${t('map_skip')}</option></select>${mapping[i].s === 'suggest' ? `<span class="pill warn" data-sg="${i}">${t('map_suggest')}</span>` : ''}</div></td></tr>`).join('')}</tbody></table></div><div id="mapMissing"></div>`;
      check();
    }
    function check() {
      let msg = '', ok = true;
      if (mapping) {
        const tm = target(), vals = mapping.map(x => x.v), todo = vals.filter(v => !v).length, chosen = vals.filter(v => v && v !== 'new' && v !== 'skip');
        if (todo) { ok = false; msg = t('map_todo', { n: todo }); }
        else if (new Set(chosen).size !== chosen.length) { ok = false; msg = t('err_mapping_duplicate'); }
        else if (tm.key_c && !chosen.includes(tm.key_c)) { ok = false; msg = t('err_mapping_no_nin'); }
        const miss = tm.cols.filter(c => !chosen.includes(c.c)).map(c => c.name);
        $('#mapMissing').innerHTML = miss.length ? `<div class="note" style="margin-top:8px">${t('map_missing', { list: esc(miss.join(', ')) })}</div>` : '';
        $$('[data-mp]').forEach(x => { x.style.borderColor = x.value ? '' : 'var(--red)'; });
      }
      $('#goMsg').innerHTML = (msg ? `<div class="err">${esc(msg)}</div>` : '') + (mode() === 'replace' ? `<div class="note" style="margin-top:8px">${t('replace_note')}</div>` : '');
      $('#go').disabled = !ok;
    }
    function drawDates() {
      const ds = (sheet().dates || []);
      $('#dateBox').innerHTML = ds.length ? `<h3>${t('dates_title')}</h3><div class="stack" style="gap:8px">${ds.map(d => {
        const def = d.mdy > 0 && d.dmy === 0 ? 'mdy' : 'dmy';
        const note = d.mdy > 0 && d.dmy > 0 ? t('date_mixed') : d.mdy > 0 ? t('date_found_mdy') : d.dmy === 0 ? t('date_ambiguous') : '';
        return `<div class="row" style="align-items:center"><b style="min-width:12em">${esc(head()[d.i] || '')}</b><select data-di="${d.i}" style="width:auto"><option value="dmy"${def === 'dmy' ? ' selected' : ''}>${t('date_dmy')}</option><option value="mdy"${def === 'mdy' ? ' selected' : ''}>${t('date_mdy')}</option></select>${note ? `<span class="small ${d.mdy > 0 && d.dmy > 0 ? 'err' : 'mute'}" style="padding:4px 8px">${note}</span>` : ''}</div>`;
      }).join('')}</div>` : '';
    }
    const drawSheet = () => {
      const h = head();
      const sk = sheet().suggestKey, kinds = sheet().kinds || [];
      getKey = keyPicker($('#kyL'), h.map((x, i) => ({ v: String(i), name: x || 'Colonne ' + (i + 1), kind: kinds[i] || 'text' })), sk ? { vals: sk.idx.map(String), kind: sk.kind } : null, sk ? String(sk.idx[0]) : null);
      $('#pv').innerHTML = `<table><thead><tr>${h.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${sheet().preview.slice(1, 9).map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      drawMap(); drawDates();
    };
    drawSheet(); $('#sh').onchange = drawSheet; $('#tg').onchange = drawMap;
    $$('input[name=md]').forEach(r => r.onchange = () => { const md = mode(); $('#nmL').hidden = md !== 'new'; $('#tgL').hidden = md === 'new'; $('#kyL').hidden = md !== 'new'; drawMap(); });
    $('#mapBox').onchange = e => { const x = e.target.closest('[data-mp]'); if (!x) return; mapping[+x.dataset.mp] = { v: x.value, s: '' }; const sg = $(`[data-sg="${x.dataset.mp}"]`); if (sg) sg.remove(); check(); };
    $('#go').onclick = async () => {
      const md = mode(), s = sheet();
      if (md === 'replace' && !(await confirmBox(`${t('imp_replace')} : ${target().name} ?\n${t('replace_note')}`, true))) return;
      const dateOrder = Object.fromEntries($$('[data-di]').map(x => [x.dataset.di, x.value]));
      try {
        const cm = await api('POST', '/import/commit', { job, sheet: s.name, name: $('#nm').value.trim() || base, key: (k => k ? { idx: k.vals.map(Number), kind: k.kind } : null)(getKey()), mode: md, target: Number($('#tg').value), mapping: mapping ? mapping.map(x => x.v) : undefined, dateOrder });
        el.querySelector('.steps').outerHTML = steps(2);
        let j;
        do { await sleep(400); j = await api('GET', '/jobs/' + job); iz.innerHTML = progress(t('imp_saving'), j.progress || 0, `${N(j.rows || 0)} / ~${N(s.approxRows)} ${t('rows')}`); } while (j.status === 'importing');
        if (j.status === 'error') throw new Error(j.error);
        iz.innerHTML = `<div class="ok">${icon('check')} ${t('imp_done', { n: N(j.rows) })}</div><div class="row" style="margin-top:14px"><a class="btn pri big" href="#/t/${j.tableId}">${icon('table')}${t('open')}</a><a class="btn big" href="#/t/${j.tableId}/stats">${icon('chart')}${t('stats')}</a><a class="btn big" href="#/import" id="again">${t('imp_another')}</a><button class="big danger" id="undo">${icon('undo')}${t('undo_import')}</button></div>`;
        $('#again').onclick = e => { e.preventDefault(); render(); };
        $('#undo').onclick = () => undoImport({ id: cm.importId, file: file.name }, () => { $('#undo').disabled = true; });
      } catch (e) { fail(e); iz.innerHTML = `<div class="err">${esc(errText(e))}</div><p style="margin-top:12px"><a class="btn" href="#/import" id="again2">${t('imp_another')}</a></p>`; $('#again2').onclick = ev => { ev.preventDefault(); render(); }; }
    };
  }
}
async function undoImport(im, done) {
  if (!(await confirmBox(t('confirm_undo', { file: im.file }), true))) return;
  try { const r = await api('POST', `/imports/${im.id}/undo`, {}); toast(t('undo_done', { n: N(r.removed) }) + (r.restored ? ' ' + t('undo_restored') : ''), 'good'); done && done(); } catch (e) { fail(e); }
}

/* ================= filters ================= */
const OPS = { text: ['contains', 'equals', 'not_contains', 'starts', 'not_equals', 'in', 'empty', 'not_empty', 'duplicate'],
  number: ['equals', 'gt', 'lt', 'between', 'empty', 'not_empty'],
  date: ['age_gt', 'age_lt', 'age_between', 'date_after', 'date_before', 'equals', 'empty', 'not_empty'],
  key: ['equals', 'contains', 'in', 'key_dup', 'key_empty', 'key_invalid', 'empty', 'not_empty'],
  nin: ['equals', 'contains', 'in', 'key_dup', 'key_empty', 'nin_invalid', 'nin_valid', 'empty', 'not_empty'] };
const NOVAL = new Set(['empty', 'not_empty', 'nin_invalid', 'nin_valid', 'duplicate', 'key_dup', 'key_empty', 'key_invalid']), TWO = new Set(['between', 'age_between']);
function filterUI(el, m, spec, onChange) {
  // the identifier's first column gets identifier filters (NIN ones only for an Algerian national ID)
  const kind = c => m.key && c.c === m.key.cols[0] ? (m.key.kind === 'nin' ? 'nin' : 'key') : (c.type || 'text');
  const colOf = c => m.cols.find(x => x.c === c) || m.cols[0];
  const fire = debounce(onChange, 350);
  function valHtml(f, i) {
    if (NOVAL.has(f.op)) return '';
    const ph = kind(colOf(f.c)) === 'date' && !String(f.op).startsWith('age') ? 'jj/mm/aaaa' : '';
    if (f.op === 'in') return `<textarea data-v="${i}" placeholder="${t('list_hint')}">${esc(f.v)}</textarea>`;
    const inp = (k, v) => `<input type="text" data-${k}="${i}" value="${esc(v)}" list="dl${i}" placeholder="${ph}" autocomplete="off">`;
    return TWO.has(f.op) ? `<div class="two">${inp('v', f.v)}<span>${t('and')}</span>${inp('v2', f.v2)}</div>` : inp('v', f.v);
  }
  function draw() {
    const F = spec.filters;
    el.innerHTML = `<div class="filters"><div class="fhead">${F.length ? `${t('show_rows_where')} ${F.length > 1 ? `<select id="fm"><option value="all">${t('match_all')}</option><option value="any"${spec.match === 'any' ? ' selected' : ''}>${t('match_any')}</option></select>` : ''}` : ''}
      <span class="${F.length ? 'right ' : ''}row"><button id="fa" class="ghost">${icon('plus')}${t('add_filter').replace('+ ', '')}</button>${F.length ? `<button id="fx" class="ghost">${t('clear_filters')}</button>` : ''}</span></div>
      ${F.map((f, i) => { const c = colOf(f.c); return `<div class="frow"><select data-c="${i}">${m.cols.map(x => `<option value="${x.c}"${x.c === c.c ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
        <select data-o="${i}">${OPS[kind(c)].map(o => `<option value="${o}"${o === f.op ? ' selected' : ''}>${t('op_' + o)}</option>`).join('')}</select>
        <div class="v">${valHtml(f, i)}<datalist id="dl${i}"></datalist></div><button class="ghost" data-rm="${i}" aria-label="${t('delete')}">${icon('x')}</button></div>`; }).join('')}</div>`;
  }
  el.onclick = e => {
    if (e.target.closest('#fa')) { const c = m.cols.find(x => x.c !== m.key_c) || m.cols[0]; spec.filters.push({ c: c.c, op: OPS[kind(c)][0], v: '' }); draw(); const v = el.querySelector(`[data-v="${spec.filters.length - 1}"]`); v && v.focus(); return; }
    if (e.target.closest('#fx')) { spec.filters = []; draw(); onChange(); return; }
    const rm = e.target.closest('[data-rm]'); if (rm) { spec.filters.splice(+rm.dataset.rm, 1); draw(); onChange(); }
  };
  el.onchange = e => {
    const x = e.target;
    if (x.id === 'fm') { spec.match = x.value; onChange(); return; }
    if (x.dataset.c != null) { const f = spec.filters[+x.dataset.c]; f.c = x.value; f.op = OPS[kind(colOf(f.c))][0]; f.v = ''; f.v2 = ''; draw(); onChange(); return; }
    if (x.dataset.o != null) { spec.filters[+x.dataset.o].op = x.value; draw(); onChange(); }
  };
  el.oninput = e => { const x = e.target; if (x.dataset.v != null) { spec.filters[+x.dataset.v].v = x.value; fire(); } if (x.dataset.v2 != null) { spec.filters[+x.dataset.v2].v2 = x.value; fire(); } };
  el.addEventListener('focusin', async e => {
    const x = e.target; const i = x.dataset.v ?? x.dataset.v2; if (i == null || x.tagName !== 'INPUT') return;
    const dl = $('#dl' + i, el); if (!dl || dl.dataset.done) return; dl.dataset.done = 1;
    const f = spec.filters[+i]; if (['nin', 'key', 'number'].includes(kind(colOf(f.c))) || String(f.op).startsWith('age')) return;
    try { const vals = await api('GET', `/tables/${m.id}/distinct?c=${encodeURIComponent(f.c)}`); dl.innerHTML = vals.map(v => `<option value="${esc(v.v)}">`).join(''); } catch (err) { /* suggestions are optional */ }
  });
  draw();
}

/* ================= grid ================= */
function grid(el, o) {
  const pages = Math.max(1, Math.ceil(o.total / o.limit)), p = Math.floor(o.offset / o.limit) + 1;
  const th = o.cols.map(c => `<th class="sort" data-k="${esc(c.k)}">${esc(c.name)}${o.sort && o.sort.c === c.k ? (o.sort.dir === 'desc' ? ' ▼' : ' ▲') : ''}</th>`).join('');
  const body = o.rows.length ? o.rows.map((r, i) => `<tr class="${o.onRow ? 'click' : ''}" data-i="${i}"><td class="n0">${N(o.offset + i + 1)}</td>${o.cols.map(c => `<td class="${c.k === o.ninKey ? 'nin' : ''}${r._conf && r._conf.includes(c.k) ? ' conf' : ''}" title="${esc(r[c.k])}">${esc(r[c.k])}</td>`).join('')}</tr>`).join('')
    : `<tr><td class="empty" colspan="${o.cols.length + 1}">${esc(o.empty || t('none'))}</td></tr>`;
  el.innerHTML = `<div class="scroll"><table><thead><tr><th>#</th>${th}</tr></thead><tbody>${body}</tbody></table></div>
    ${pages > 1 ? `<div class="pager"><span class="mute">${t('page', { p: N(p), n: N(pages) })}</span><span class="row"><button data-pg="-1"${p <= 1 ? ' disabled' : ''}>${t('previous')}</button><button data-pg="1"${p >= pages ? ' disabled' : ''}>${t('next')}</button></span></div>` : ''}`;
  el.onclick = e => {
    const h = e.target.closest('th[data-k]');
    if (h && o.onSort) { const k = h.dataset.k; o.onSort(o.sort && o.sort.c === k ? (o.sort.dir === 'asc' ? { c: k, dir: 'desc' } : null) : { c: k, dir: 'asc' }); return; }
    const pg = e.target.closest('[data-pg]'); if (pg) { o.onPage(o.offset + Number(pg.dataset.pg) * o.limit); el.scrollIntoView({ block: 'nearest' }); return; }
    const tr = e.target.closest('tr[data-i]'); if (tr && o.onRow) o.onRow(o.rows[+tr.dataset.i]);
  };
}

/* ================= export ================= */
function exportModal(payload, cols, base) {
  const md = modal(`<div class="mhead"><h2>${t('exp_title')}</h2><button class="ghost" data-close>${icon('x')}</button></div>
    <label>${t('exp_format')}</label><div class="radio"><label><input type="radio" name="ef" value="xlsx" checked> Excel .xlsx</label><label><input type="radio" name="ef" value="xls"> Excel 97-2003 .xls</label><label><input type="radio" name="ef" value="csv"> CSV</label></div>
    <label>${t('exp_split')}<select id="es"><option value="">${t('none')}</option>${cols.map(c => `<option value="${esc(c.k)}">${esc(c.name)}</option>`).join('')}</select></label>
    <div class="mfoot"><button data-close>${t('cancel')}</button><button class="pri" id="eg">${icon('download')}${t('exp_go')}</button></div>`);
  $('#eg', md.el).onclick = async () => {
    const format = $('input[name=ef]:checked', md.el).value, split = $('#es', md.el).value || undefined;
    $('#eg', md.el).disabled = true; $('#eg', md.el).textContent = t('loading');
    try {
      const r = await fetch('/api/export', { method: 'POST', headers: { 'x-sahl': '1', 'content-type': 'application/json' }, body: JSON.stringify({ ...payload, format, split }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'error'); }
      const fmt = r.headers.get('x-format') || format; if (format === 'xls' && fmt !== 'xls') toast(t('exp_xls_switch'));
      const blob = await r.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `${String(base).replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'export'}.${fmt}`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 8000);
      toast(t('exp_done', { n: N(r.headers.get('x-rows')) }), 'good'); md.close();
    } catch (e) { fail(e); $('#eg', md.el).disabled = false; $('#eg', md.el).textContent = t('exp_go'); }
  };
}

/* ================= table view ================= */
async function pageTable(el, id) {
  let m = await api('GET', '/tables/' + id);
  let spec = { q: '', match: 'all', filters: [], sort: null };
  if (S.pending && String(S.pending.table) === String(id)) { spec = { q: '', match: 'all', filters: [], sort: null, ...S.pending.spec }; S.pending = null; }
  let offset = 0, editMode = false; const LIM = 100; const es = { r1: 0, c1: 0, r2: 0, c2: 0 }; let eg = null;
  el.innerHTML = `<div class="row" style="align-items:center"><div><h1>${esc(m.name)}</h1><div class="mute" id="sub"></div></div>
    <div class="row right"><a class="btn" href="#/t/${id}/stats">${icon('chart')}${t('stats')}</a><button id="bHist">${icon('undo')}${t('history')}</button>${can('agent') ? `<button id="bCols">${icon('table')}${t('settings')}</button>` : ''}</div></div>
    ${m.key ? `<div class="small mute" style="margin-top:6px">${icon('check')} ${t('key_title')} : ${esc(m.key.cols.map(c => (m.cols.find(x => x.c === c) || {}).name).join(' + '))} · ${t('kind_' + m.key.kind)}</div>`
      : `<div class="note row" style="margin-top:12px;align-items:center"><span style="flex:1 1 300px">${t('f_no_key')}</span>${can('agent') ? `<button id="bKey">${t('open_settings')}</button>` : ''}</div>`}
    <div class="toolbar"><div class="search">${icon('search')}<input type="text" id="q" placeholder="${t('search_ph')}" value="${esc(spec.q)}"></div></div>
    <div id="flt"></div>
    <div class="toolbar"><b id="cnt"></b><span class="right row">${can('agent') ? `<button id="bEdit" class="${editMode ? 'pri' : ''}">${icon('table')}${t('edit_mode')}</button><button id="bFR">${icon('search')}${t('find_replace')}</button><button id="bAdd">${icon('plus')}${t('add_row').replace('+ ', '')}</button><button id="bDel" class="danger" hidden>${t('delete_shown')}</button>` : ''}
      <button id="bSave">${icon('bookmark')}${t('save_search')}</button><button class="pri" id="bExp">${icon('download')}${t('export')}</button></span></div>
    <div id="ebar" class="ebar" hidden><b>${t('edit_mode_on')}</b><button id="eFill">${t('fill_down')}</button><button id="eClear">${t('clear_cells')}</button><button id="eUndo">${icon('undo')}${t('undo_last')}</button><button id="eDone" class="pri right">${t('view_mode')}</button><div class="small mute" style="flex-basis:100%">${t('edit_help')}</div></div>
    <div id="grid"></div><p class="small mute" id="hint" style="margin-top:10px">${t('sample_note')} ${can('agent') ? t('click_to_edit') : t('read_only')}</p>`;
  const sub = () => { $('#sub').textContent = `${N(m.rows)} ${t('rows')} · ${m.cols.length} ${t('columns')}${m.source ? ' · ' + m.source : ''}`; };
  sub();
  const cols = () => m.cols.map(c => ({ k: c.c, name: c.name }));
  const refresh = async () => { m = await api('GET', '/tables/' + id); sub(); await load(); };
  async function load() {
    const r = await api('POST', `/tables/${id}/query`, { spec, offset, limit: LIM });
    const filtered = !!(spec.q || spec.filters.length);
    $('#cnt').textContent = filtered ? t('results', { n: N(r.total), t: N(m.rows) }) : `${N(r.total)} ${t('rows')}`;
    const bd = $('#bDel'); if (bd) bd.hidden = !filtered || !r.total;
    const common = { cols: cols(), rows: r.rows, total: r.total, offset, limit: LIM, sort: spec.sort, ninKey: m.key_c,
      onSort: s => { spec.sort = s; offset = 0; load().catch(fail); }, onPage: o => { offset = o; load().catch(fail); } };
    if (editMode) eg = editGrid($('#grid'), { ...common, state: es,
      commit: async (changes, newRows, label) => { const x = await api('POST', `/tables/${id}/cells`, { changes, newRows, label }); if (newRows.length) await refresh(); else if (x.n) toast(t('cells_saved', { n: N(x.n) }), 'good'); return x; },
      undo: () => undoLast(), reload: () => refresh().catch(fail) });
    else { eg = null; grid($('#grid'), { ...common, onRow: row => rowModal(m, row, () => refresh().catch(fail)) }); }
  }
  async function undoLast() {
    try {
      const h = await api('GET', `/tables/${id}/history`); const b = h.edits.find(x => !x.undone);
      if (!b) return toast(t('nothing_undo'));
      await api('POST', `/edits/${b.id}/undo`, {}); toast(t('undone', { label: b.label }), 'good'); await refresh();
    } catch (e) { fail(e); }
  }
  const setEdit = on => { editMode = on; $('#ebar').hidden = !on; $('#hint').hidden = on; if ($('#bEdit')) $('#bEdit').classList.toggle('pri', on); load().then(() => { if (on) $('#grid .egrid').focus(); }).catch(fail); };
  filterUI($('#flt'), m, spec, () => { offset = 0; load().catch(fail); });
  $('#q').oninput = debounce(e => { spec.q = e.target.value; offset = 0; load().catch(fail); }, 350);
  $('#bExp').onclick = () => exportModal({ kind: 'table', id: Number(id), spec }, cols(), m.name);
  $('#bSave').onclick = async () => { const n = await promptBox(t('save_search'), t('query_name'), ''); if (!n) return; try { await api('POST', '/queries', { name: n, kind: 'filter', spec: { table: Number(id), ...spec } }); toast(t('query_saved'), 'good'); } catch (e) { fail(e); } };
  if ($('#bAdd')) $('#bAdd').onclick = () => rowModal(m, null, () => refresh().catch(fail));
  if ($('#bEdit')) $('#bEdit').onclick = () => setEdit(!editMode);
  $('#eDone').onclick = () => setEdit(false);
  $('#eFill').onclick = () => eg && eg.fillDown();
  $('#eClear').onclick = () => eg && eg.clear();
  $('#eUndo').onclick = () => undoLast();
  if ($('#bFR')) $('#bFR').onclick = () => findReplaceModal(m, () => refresh().catch(fail));
  if ($('#bDel')) $('#bDel').onclick = async () => {
    try {
      const p = await api('POST', `/tables/${id}/delete-rows`, { spec });
      if (!(await confirmBox(t('confirm_delete_rows', { n: N(p.preview) }) + ' ' + t('to_trash_note', { d: TRASH_DAYS }), true))) return;
      const r = await api('POST', `/tables/${id}/delete-rows`, { spec, expect: p.preview });
      toast(t('rows_deleted', { n: N(r.deleted) }), 'good'); offset = 0; await refresh();
    } catch (e) { fail(e); }
  };
  $('#bHist').onclick = () => historyModal(m, () => refresh().catch(fail));
  if ($('#bCols')) $('#bCols').onclick = () => colsModal(m, nm => { if (!nm) return go('tables'); render(); });
  if ($('#bKey')) $('#bKey').onclick = () => $('#bCols').click();
  if (S.openCols && $('#bCols')) { S.openCols = false; setTimeout(() => $('#bCols').click(), 50); }
  await load();
}

/* ---- spreadsheet-style grid: select, type, paste from Excel, fill down ---- */
function editGrid(el, o) {
  const st = o.state, C = o.cols, R = o.rows;
  const clamp = () => { const mr = Math.max(0, R.length - 1), mc = Math.max(0, C.length - 1); ['r1', 'r2'].forEach(k => { st[k] = Math.min(Math.max(0, st[k]), mr); }); ['c1', 'c2'].forEach(k => { st[k] = Math.min(Math.max(0, st[k]), mc); }); };
  clamp();
  const pages = Math.max(1, Math.ceil(o.total / o.limit)), p = Math.floor(o.offset / o.limit) + 1;
  const th = C.map(c => `<th class="sort" data-k="${esc(c.k)}">${esc(c.name)}${o.sort && o.sort.c === c.k ? (o.sort.dir === 'desc' ? ' ▼' : ' ▲') : ''}</th>`).join('');
  el.innerHTML = `<div class="scroll egrid" tabindex="0"><table><thead><tr><th>#</th>${th}</tr></thead><tbody>${R.map((r, i) => `<tr><td class="n0">${N(o.offset + i + 1)}</td>${C.map((c, j) => `<td data-r="${i}" data-ci="${j}" class="${c.k === o.ninKey ? 'nin' : ''}">${esc(r[c.k])}</td>`).join('')}</tr>`).join('') || `<tr><td class="empty" colspan="${C.length + 1}">${t('none')}</td></tr>`}</tbody></table></div>
    ${pages > 1 ? `<div class="pager"><span class="mute">${t('page', { p: N(p), n: N(pages) })}</span><span class="row"><button data-pg="-1"${p <= 1 ? ' disabled' : ''}>${t('previous')}</button><button data-pg="1"${p >= pages ? ' disabled' : ''}>${t('next')}</button></span></div>` : ''}`;
  const box = $('.egrid', el);
  const cell = (r, c) => box.querySelector(`td[data-r="${r}"][data-ci="${c}"]`);
  const rng = () => ({ r0: Math.min(st.r1, st.r2), r9: Math.max(st.r1, st.r2), c0: Math.min(st.c1, st.c2), c9: Math.max(st.c1, st.c2) });
  let editing = null, dragging = false;
  function paint() {
    $$('td.sel,td.focus', box).forEach(x => x.classList.remove('sel', 'focus'));
    if (!R.length) return; const g = rng();
    for (let r = g.r0; r <= g.r9; r++) for (let c = g.c0; c <= g.c9; c++) { const x = cell(r, c); x && x.classList.add('sel'); }
    const f = cell(st.r2, st.c2); if (f) { f.classList.add('focus'); f.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  async function save(changes, newRows, label) {
    try { await o.commit(changes, newRows || [], label); } catch (e) { fail(e); o.reload(); }
  }
  function setVal(r, c, v) { const row = R[r], col = C[c]; row[col.k] = v; const x = cell(r, c); if (x) { x.textContent = v; x.title = v; } }
  function startEdit(initial) {
    if (!R.length) return; const td = cell(st.r2, st.c2); if (!td) return;
    const row = R[st.r2], col = C[st.c2], old = String(row[col.k] ?? '');
    const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'cellin'; inp.value = initial != null ? initial : old;
    td.textContent = ''; td.appendChild(inp); inp.focus(); if (initial == null) inp.select();
    editing = { td, finish: (commit, move) => {
      if (!editing) return; const v = inp.value; editing = null; td.textContent = commit ? v : old;
      if (commit && v !== old) { setVal(st.r2, st.c2, v); save([{ id: row._id, c: col.k, v }], [], `${col.name} #${row._id}`); }
      if (move) { st.r2 += move[0]; st.c2 += move[1]; clamp(); st.r1 = st.r2; st.c1 = st.c2; }
      paint(); box.focus();
    } };
    inp.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); editing.finish(true, [e.shiftKey ? -1 : 1, 0]); }
      else if (e.key === 'Tab') { e.preventDefault(); editing.finish(true, [0, e.shiftKey ? -1 : 1]); }
      else if (e.key === 'Escape') { e.preventDefault(); editing.finish(false); }
      e.stopPropagation();
    };
    inp.onblur = () => editing && editing.finish(true);
  }
  function selectionTsv() { const g = rng(); const out = []; for (let r = g.r0; r <= g.r9; r++) { const line = []; for (let c = g.c0; c <= g.c9; c++) line.push(String(R[r][C[c].k] ?? '').replace(/[\t\r\n]+/g, ' ')); out.push(line.join('\t')); } return out.join('\r\n'); }
  async function clear() {
    const g = rng(), n = (g.r9 - g.r0 + 1) * (g.c9 - g.c0 + 1); if (!R.length) return;
    if (n > 20 && !(await confirmBox(t('confirm_clear', { n: N(n) }), true))) return;
    const ch = []; for (let r = g.r0; r <= g.r9; r++) for (let c = g.c0; c <= g.c9; c++) if (String(R[r][C[c].k] ?? '') !== '') { ch.push({ id: R[r]._id, c: C[c].k, v: '' }); setVal(r, c, ''); }
    if (ch.length) save(ch, [], `${t('clear_cells')} (${ch.length})`); box.focus();
  }
  function fillDown() {
    const g = rng(); if (!R.length || g.r9 === g.r0) return;
    const ch = []; for (let c = g.c0; c <= g.c9; c++) { const v = String(R[g.r0][C[c].k] ?? ''); for (let r = g.r0 + 1; r <= g.r9; r++) if (String(R[r][C[c].k] ?? '') !== v) { ch.push({ id: R[r]._id, c: C[c].k, v }); setVal(r, c, v); } }
    if (ch.length) save(ch, [], `${t('fill_down')} (${ch.length})`); box.focus();
  }
  box.addEventListener('mousedown', e => {
    const td = e.target.closest('td[data-r]'); if (!td || e.target.closest('input')) return;
    if (editing) editing.finish(true);
    const r = +td.dataset.r, c = +td.dataset.ci;
    if (e.shiftKey) { st.r2 = r; st.c2 = c; } else { st.r1 = st.r2 = r; st.c1 = st.c2 = c; }
    dragging = true; paint(); e.preventDefault(); box.focus();
  });
  box.addEventListener('mouseover', e => { if (!dragging) return; const td = e.target.closest('td[data-r]'); if (!td) return; st.r2 = +td.dataset.r; st.c2 = +td.dataset.ci; paint(); });
  const stopDrag = () => { dragging = false; }; document.addEventListener('mouseup', stopDrag, { once: false });
  box.addEventListener('dblclick', e => { if (e.target.closest('td[data-r]')) startEdit(); });
  box.addEventListener('keydown', e => {
    if (editing) return;
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, document.dir === 'rtl' ? 1 : -1], ArrowRight: [0, document.dir === 'rtl' ? -1 : 1] }[e.key];
    if (mv) { e.preventDefault(); st.r2 += mv[0]; st.c2 += mv[1]; clamp(); if (!e.shiftKey) { st.r1 = st.r2; st.c1 = st.c2; } paint(); return; }
    if (e.key === 'Tab') { e.preventDefault(); st.c2 += e.shiftKey ? -1 : 1; clamp(); st.r1 = st.r2; st.c1 = st.c2; paint(); return; }
    if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); startEdit(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); clear(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); o.undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); fillDown(); return; }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); startEdit(e.key); }
  });
  box.addEventListener('copy', e => { if (editing || !R.length) return; e.clipboardData.setData('text/plain', selectionTsv()); e.preventDefault(); toast(t('copied')); });
  box.addEventListener('paste', async e => {
    if (editing) return; const txt = e.clipboardData.getData('text/plain'); if (!txt) return; e.preventDefault();
    const lines = txt.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map(l => l.split('\t'));
    const ch = [], nr = []; const r0 = R.length ? Math.min(st.r1, st.r2) : 0, c0 = R.length ? Math.min(st.c1, st.c2) : 0;
    lines.forEach((vals, i) => {
      const r = r0 + i;
      if (r < R.length) vals.forEach((v, j) => { const c = c0 + j; if (c < C.length && String(R[r][C[c].k] ?? '') !== v) ch.push({ id: R[r]._id, c: C[c].k, v }); });
      else { const o2 = {}; vals.forEach((v, j) => { const c = c0 + j; if (c < C.length) o2[C[c].k] = v; }); nr.push(o2); }
    });
    if (nr.length && !(await confirmBox(t('paste_new_rows', { n: N(nr.length) })))) nr.length = 0;
    ch.forEach(x => { const r = R.findIndex(y => y._id === x.id), c = C.findIndex(y => y.k === x.c); setVal(r, c, x.v); });
    if (ch.length || nr.length) save(ch, nr, `Collage (${ch.length + nr.length})`);
  });
  el.onclick = e => {
    const h = e.target.closest('th[data-k]');
    if (h && o.onSort) { const k = h.dataset.k; o.onSort(o.sort && o.sort.c === k ? (o.sort.dir === 'asc' ? { c: k, dir: 'desc' } : null) : { c: k, dir: 'asc' }); return; }
    const pg = e.target.closest('[data-pg]'); if (pg) o.onPage(o.offset + Number(pg.dataset.pg) * o.limit);
  };
  paint();
  return { fillDown, clear };
}

function findReplaceModal(m, onDone) {
  const md = modal(`<div class="mhead"><h2>${t('find_replace')}</h2><button class="ghost" data-close>${icon('x')}</button></div>
    <label>${t('in_column')}<select id="frc"><option value="*">${t('all_columns')}</option>${m.cols.map(c => `<option value="${c.c}">${esc(c.name)}</option>`).join('')}</select></label>
    <div class="row"><label>${t('find')}<input type="text" id="frf"></label><label>${t('replace_with')}<input type="text" id="frr"></label></div>
    <label class="chk"><input type="checkbox" id="frw"> ${t('whole_cell')}</label><div id="frm"></div>
    <div class="mfoot"><button data-close>${t('cancel')}</button><button id="frd">${t('check')}</button><button class="pri" id="fra">${t('replace_all')}</button></div>`);
  const body = () => ({ c: $('#frc', md.el).value, find: $('#frf', md.el).value, repl: $('#frr', md.el).value, whole: $('#frw', md.el).checked });
  $('#frd', md.el).onclick = async () => { try { const r = await api('POST', `/tables/${m.id}/find-replace`, { ...body(), dry: true }); $('#frm', md.el).innerHTML = `<div class="${r.n ? 'note' : 'ok'}">${t('found_n', { n: N(r.n) })}</div>`; } catch (e) { fail(e); } };
  $('#fra', md.el).onclick = async () => { try { const r = await api('POST', `/tables/${m.id}/find-replace`, body()); md.close(); toast(t('replaced_n', { n: N(r.n) }) + (r.n ? ' · ' + t('undo_last') + ' : ' + t('history') : ''), 'good'); onDone(); } catch (e) { fail(e); } };
}

async function historyModal(m, onDone) {
  const h = await api('GET', `/tables/${m.id}/history`);
  const md = modal(`<div class="mhead"><h2>${t('history')}</h2><button class="ghost" data-close>${icon('x')}</button></div>
    <h3>${t('edits_hist')}</h3>${h.edits.length ? `<div class="scroll" style="max-height:300px"><table><tbody>${h.edits.map(b => `<tr><td class="num">${D(b.ts)}</td><td>${esc(b.username)}</td><td><span class="pill grey">${t('k_' + b.kind)}</span> ${esc(b.label)}<div class="small mute">${N(b.n)} ${t('k_cells')}</div></td>
      <td>${b.undone ? `<span class="pill grey">${t('st_undone')}</span>` : can('agent') ? `<button data-ue="${b.id}">${icon('undo')}${t('undo_short')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : `<p class="mute">${t('none')}</p>`}
    <h3 style="margin-top:12px">${t('imports_hist')}</h3>${h.imports.length ? `<div class="scroll" style="max-height:260px"><table><tbody>${h.imports.map(i => `<tr><td class="num">${D(i.ts)}</td><td>${esc(i.username)}</td>
      <td>${esc(i.file)}<div class="small mute">${t('m_' + i.mode)} · ${N(i.rows)} ${t('rows')}</div></td><td><span class="pill ${i.status === 'failed' ? 'bad' : i.status === 'undone' ? 'grey' : ''}">${t('st_' + i.status)}</span></td>
      <td>${i.status === 'done' && can('agent') ? `<button class="danger" data-ui="${i.id}" data-file="${esc(i.file)}">${t('undo_import')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : `<p class="mute">${t('none')}</p>`}`, true);
  md.el.onclick = async e => {
    const ue = e.target.closest('[data-ue]'), ui = e.target.closest('[data-ui]');
    if (ue) { try { const r = await api('POST', `/edits/${ue.dataset.ue}/undo`, {}); md.close(); toast(t('undone', { label: r.label }), 'good'); onDone(); } catch (err) { fail(err); } }
    if (ui) { md.close(); undoImport({ id: ui.dataset.ui, file: ui.dataset.file }, onDone); }
  };
}

function rowModal(m, row, onDone) {
  const isNew = !row, ro = !can('agent');
  const md = modal(`<div class="mhead"><h2>${isNew ? t('new_row') : t('edit_row')}</h2><button class="ghost" data-close aria-label="${t('close')}">${icon('x')}</button></div>
    <form id="rf" class="stack">${m.cols.map(c => `<label>${esc(c.name)}${m.key && m.key.cols.includes(c.c) ? ` <span class="pill">${t('key_title')}</span>` : ''}<input type="text" name="${c.c}" value="${esc(row ? row[c.c] : '')}"${ro ? ' readonly' : ''}${c.type === 'date' ? ' placeholder="jj/mm/aaaa"' : ''}></label>`).join('')}
    <div class="mfoot">${!isNew && !ro ? `<button type="button" class="danger" id="rDel">${t('delete')}</button>` : ''}${!isNew && row._nin ? `<a class="btn" style="margin-inline-end:auto" href="#/p/${encodeURIComponent(row._nin)}">${icon('user')}${t('p_view')}</a>` : '<span style="margin-inline-end:auto"></span>'}<button type="button" data-close>${ro ? t('close') : t('cancel')}</button>${ro ? '' : `<button class="pri">${t('save')}</button>`}</div></form>`);
  $('#rf', md.el).onsubmit = async e => {
    e.preventDefault(); if (ro) return;
    const values = Object.fromEntries(m.cols.map(c => [c.c, $(`[name="${c.c}"]`, md.el).value]));
    try { if (isNew) await api('POST', `/tables/${m.id}/rows`, { values }); else await api('PUT', `/tables/${m.id}/rows/${row._id}`, { values }); md.close(); toast(t('row_saved'), 'good'); onDone(); } catch (err) { fail(err); }
  };
  const del = $('#rDel', md.el);
  if (del) del.onclick = async () => { md.close(); if (!(await confirmBox(t('confirm_delete_row') + ' ' + t('to_trash_note', { d: TRASH_DAYS }), true))) return; try { await api('DELETE', `/tables/${m.id}/rows/${row._id}`); toast(t('row_deleted'), 'good'); onDone(); } catch (e) { fail(e); } };
}

/* ---- column settings: list (rename, type, order, delete/restore) and create (add, split, join, computed) ---- */
function colsModal(m, onDone) {
  let changed = false, gone = false, order = m.cols.map(c => c.c);
  const md = modal(`<div class="mhead"><h2>${t('settings')}</h2><button class="ghost" data-close>${icon('x')}</button></div>
    <div class="chips"><button class="chip on" data-tab="list">${t('col_tab_list')}</button><button class="chip" data-tab="new">${icon('plus')}${t('col_tab_new')}</button></div><div id="ctab" class="stack"></div>`, true);
  md.onClose = () => { if (changed && !gone) onDone(m); };
  const body = $('#ctab', md.el);
  const colOpts = (filter) => m.cols.filter(filter || (() => true)).map(c => `<option value="${c.c}">${esc(c.name)}</option>`).join('');
  const sepOpts = ['space', 'comma', 'dash', 'slash'].map(s => `<option value="${s}">${t('sep_' + s)}</option>`).join('');
  const drawList = () => { drawList0(); mountKey(); };
  function drawList0() {
    const byC = c => m.cols.find(x => x.c === c);
    body.innerHTML = `<div class="row"><label>${t('table_name')}<input type="text" id="tn" value="${esc(m.name)}"></label>
</div>
      <div id="kbox"></div>
      <div class="scroll" style="max-height:360px"><table><thead><tr><th></th><th>${t('col_name')}</th><th>${t('col_type')}</th><th></th></tr></thead><tbody>${order.map((c, i) => { const x = byC(c); return `<tr>
        <td style="white-space:nowrap"><button class="ghost mini" data-up="${i}" aria-label="${t('up')}"${i ? '' : ' disabled'}>▲</button><button class="ghost mini" data-dn="${i}" aria-label="${t('down')}"${i < order.length - 1 ? '' : ' disabled'}>▼</button></td>
        <td><input type="text" data-cn="${c}" value="${esc(x.name)}"></td><td><select data-ct="${c}">${['text', 'number', 'date'].map(y => `<option value="${y}"${x.type === y ? ' selected' : ''}>${t('t_' + y)}</option>`).join('')}</select></td>
        <td>${m.key && m.key.cols.includes(c) ? `<span class="pill">${t('key_title')}</span>` : `<button class="danger" data-dc="${c}">${t('delete')}</button>`}</td></tr>`; }).join('')}</tbody></table></div>
      ${m.trash_cols && m.trash_cols.length ? `<div><b>${t('deleted_cols')}</b><div class="chips" style="margin-top:6px">${m.trash_cols.map(c => `<button data-rc="${c.c}">${icon('undo')}${esc(c.name)}</button>`).join('')}</div></div>` : ''}
      <div class="mfoot">${can('admin') ? `<button class="danger" id="td" style="margin-inline-end:auto">${t('delete_table')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="ts">${t('save')}</button></div>`;
  }
  let keySel = m.key ? { vals: m.key.cols, kind: m.key.kind } : null, getKey = () => keySel;
  const mountKey = () => { const kb = $('#kbox', body); if (kb) getKey = keyPicker(kb, m.cols.map(c => ({ v: c.c, name: c.name, kind: c.type === 'number' ? 'digits' : 'text' })), keySel); };
  const keepInputs = () => (($('#kbox', body) && (keySel = getKey())), 0) || m.cols.forEach(c => { const n = $(`[data-cn="${c.c}"]`, body), ty = $(`[data-ct="${c.c}"]`, body); if (n) c.name = n.value; if (ty) c.type = ty.value; });
  function drawNew() {
    body.innerHTML = `<div class="grid">
      <div class="card stack"><h3>${t('nc_add')}</h3><div class="small mute">${t('nc_add_d')}</div><label>${t('col_name')}<input type="text" id="aN"></label><label>${t('fill_with')}<input type="text" id="aV"></label><button class="pri" data-mk="add">${t('create')}</button></div>
      <div class="card stack"><h3>${t('nc_split')}</h3><div class="small mute">${t('nc_split_d')}</div><label>${t('from_col')}<select id="sC">${colOpts()}</select></label><label>${t('separator')}<select id="sS">${sepOpts}</select></label>
        <div class="row"><label>${t('first_part')}<input type="text" id="sA" value="Nom"></label><label>${t('second_part')}<input type="text" id="sB" value="Prénom"></label></div><button class="pri" data-mk="split">${t('create')}</button></div>
      <div class="card stack"><h3>${t('nc_join')}</h3><div class="small mute">${t('nc_join_d')}</div><div class="stack" style="gap:4px;max-height:140px;overflow:auto">${m.cols.map(c => `<label class="chk"><input type="checkbox" data-jc="${c.c}"> ${esc(c.name)}</label>`).join('')}</div>
        <label>${t('separator')}<select id="jS">${sepOpts}</select></label><label>${t('col_name')}<input type="text" id="jN" value="Nom complet"></label><button class="pri" data-mk="join">${t('create')}</button></div>
      <div class="card stack"><h3>${t('nc_calc')}</h3><div class="small mute">${t('nc_calc_d')}</div><label>${t('nc_calc')}<select id="kK">${['age', 'year', 'month', 'nin_ok', 'length'].map(k => `<option value="${k}">${t('k_' + k)}</option>`).join('')}</select></label>
        <label>${t('from_col')}<select id="kC">${colOpts()}</select></label><label>${t('col_name')} (${t('new_name')})<input type="text" id="kN"></label><button class="pri" data-mk="computed">${t('create')}</button></div></div>`;
    const dob = m.cols.find(c => c.type === 'date' || concept(c.name) === 'dob'); if (dob) $('#kC', body).value = dob.c;
    $('#kK', body).onchange = e => { const want = e.target.value === 'nin_ok' ? m.key_c : (dob && ['age', 'year', 'month'].includes(e.target.value) ? dob.c : null); if (want) $('#kC', body).value = want; };
  }
  let tab = 'list'; drawList();
  md.el.addEventListener('click', async e => {
    const tb = e.target.closest('[data-tab]');
    if (tb) { if (tab === 'list') keepInputs(); tab = tb.dataset.tab; $$('[data-tab]', md.el).forEach(x => x.classList.toggle('on', x === tb)); tab === 'list' ? drawList() : drawNew(); return; }
    const up = e.target.closest('[data-up]'), dn = e.target.closest('[data-dn]');
    if (up || dn) { keepInputs(); const i = +(up || dn).dataset[up ? 'up' : 'dn'], j = up ? i - 1 : i + 1; [order[i], order[j]] = [order[j], order[i]]; drawList(); return; }
    const dc = e.target.closest('[data-dc]'), rc = e.target.closest('[data-rc]');
    try {
      if (dc) { keepInputs(); m = await api('POST', `/tables/${m.id}/columns`, { op: 'delete', c: dc.dataset.dc }); order = order.filter(c => c !== dc.dataset.dc); changed = true; toast(t('col_deleted'), 'good'); drawList(); return; }
      if (rc) { keepInputs(); m = await api('POST', `/tables/${m.id}/columns`, { op: 'restore', c: rc.dataset.rc }); order.push(rc.dataset.rc); changed = true; drawList(); return; }
      if (e.target.closest('#ts')) {
        keepInputs();
        const k = keySel;
        const nm = await api('PUT', `/tables/${m.id}`, { name: $('#tn', body).value.trim(), key: k ? { cols: k.vals, kind: k.kind } : null, cols: m.cols.map(c => ({ c: c.c, name: c.name.trim(), type: c.type })) });
        m = order.join() !== nm.cols.map(c => c.c).join() ? await api('POST', `/tables/${m.id}/columns`, { op: 'order', order }) : nm;
        changed = true; md.close(); toast(t('saved'), 'good'); return;
      }
      if (e.target.closest('#td')) { gone = true; md.close(); if (!(await confirmBox(t('confirm_delete_table', { name: m.name }), true))) { gone = false; return; } await api('DELETE', `/tables/${m.id}`); onDone(null); return; }
      const mk = e.target.closest('[data-mk]'); if (!mk) return;
      const op = mk.dataset.mk; let b;
      if (op === 'add') b = { op, name: $('#aN', body).value, value: $('#aV', body).value };
      if (op === 'split') b = { op, c: $('#sC', body).value, sep: $('#sS', body).value, names: [$('#sA', body).value, $('#sB', body).value] };
      if (op === 'join') b = { op, cs: $$('[data-jc]:checked', body).map(x => x.dataset.jc), sep: $('#jS', body).value, name: $('#jN', body).value };
      if (op === 'computed') b = { op, kind: $('#kK', body).value, c: $('#kC', body).value, name: $('#kN', body).value };
      mk.disabled = true; m = await api('POST', `/tables/${m.id}/columns`, b); order = m.cols.map(c => c.c); changed = true; toast(t('col_created'), 'good');
      $$('[data-tab]', md.el).forEach(x => x.classList.toggle('on', x.dataset.tab === 'list')); tab = 'list'; drawList();
    } catch (err) { fail(err); $$('[data-mk]', md.el).forEach(x => { x.disabled = false; }); }
  });
}

/* ================= statistics ================= */
const fmtVars = v => Object.fromEntries(Object.entries(v || {}).map(([k, x]) => [k, typeof x === 'number' ? N(x) : esc(x)]));
const bars = (items, total) => { const max = Math.max(1, ...items.map(x => x.n)); return `<div class="bars">${items.map(x => `<div class="brow"><span class="k" title="${esc(x.k)}">${esc(x.k)}</span><span class="t"><i style="width:${(x.n / max * 100).toFixed(1)}%"></i></span><span class="v">${N(x.n)}${total ? ` · ${Math.round(x.n / total * 100)}%` : ''}</span></div>`).join('')}</div>`; };
async function pageStats(el, id) {
  const m = await api('GET', '/tables/' + id);
  el.innerHTML = `<h1>${t('ins_title', { name: esc(m.name) })}</h1><p class="mute">${t('analysing')}</p>`;
  const d = await api('GET', `/tables/${id}/insights`);
  const lvlIcon = { bad: 'alert', warn: 'alert', info: 'info', good: 'check' };
  const probs = d.findings.filter(f => f.level === 'bad' || f.level === 'warn').length;
  const col = c => d.columns.find(x => x.c === c);
  const say = [];
  if (d.ages && d.ages.avg) say.push(t('avg_age', { n: Math.round(d.ages.avg) }));
  const cm = d.summary.commune && col(d.summary.commune); if (cm && cm.top[0]) say.push(`${esc(cm.name)} : ${esc(cm.top[0].v)} (${Math.round(cm.top[0].n / Math.max(1, cm.filled) * 100)} %)`);
  el.innerHTML = `<div class="row" style="align-items:center"><h1>${t('ins_title', { name: esc(m.name) })}</h1><a class="btn right" href="#/t/${id}">${icon('table')}${t('open')}</a></div>
    <div class="kpis" style="margin:14px 0"><div class="kpi"><b>${N(d.rows)}</b><span>${t('rows')}</span></div><div class="kpi"><b>${N(m.cols.length)}</b><span>${t('columns')}</span></div>
      <div class="kpi"><b style="color:${probs ? 'var(--red)' : 'var(--good)'}">${N(probs)}</b><span>${t('ins_findings')}</span></div>
      ${d.ages && d.ages.avg ? `<div class="kpi"><b>${Math.round(d.ages.avg)}</b><span>${t('avg_age_lbl')}</span></div>` : ''}</div>
    ${say.length ? `<div class="insight">${icon('bulb')}<div>${say.join(' · ')}</div></div>` : ''}
    <h2>${t('ins_findings')}</h2><div class="finds">${d.findings.map((f, i) => `<div class="find ${f.level}"><div class="ic">${icon(lvlIcon[f.level])}</div><div class="txt">${t('f_' + f.key, fmtVars(f.vars))}</div>
      ${f.action ? `<button data-f="${i}">${f.action.view ? t('see_list') : f.action.clean ? t('fix_it') : t('see_rows')}</button>` : ''}</div>`).join('') || `<div class="card">${t('nothing')}</div>`}</div>
    <div id="extra"></div>
    <div class="grid" style="margin-top:8px">${d.ages && d.ages.buckets.length ? `<div class="card"><h3>${t('ins_ages')}</h3><p class="mute small">${esc(d.ages.name)}</p>${bars(d.ages.buckets.map(b => ({ k: b.k, n: b.n })), d.ages.buckets.reduce((s, b) => s + b.n, 0))}</div>` : ''}
      ${cm ? `<div class="card"><h3>${esc(cm.name)}</h3><p class="mute small">${t('top_values')}</p>${bars(cm.top.map(x => ({ k: x.v, n: x.n })), cm.filled)}</div>` : ''}</div>
    <h2>${t('ins_cols')}</h2><div class="grid">${d.columns.map(p => { const fp = d.rows ? Math.round(p.filled / d.rows * 100) : 0; return `<div class="card colcard"><h3>${esc(p.name)}${m.key && m.key.cols.includes(p.c) ? ` <span class="pill">${t('key_title')}</span>` : ''}</h3>
      <div class="small mute">${t('t_' + p.type)} · ${t('filled', { p: fp })} · ${t('distinct', { n: N(p.distinct) })}</div><div class="fillbar"><i class="${fp < 80 ? 'low' : ''}" style="width:${fp}%"></i></div>
      ${p.type === 'number' && p.min != null ? `<div class="small">min ${N(p.min)} · max ${N(p.max)} · moy. ${N(Math.round(p.avg))}</div>` : ''}
      ${p.type === 'date' && p.min ? `<div class="small">${p.min.slice(6, 8)}/${p.min.slice(4, 6)}/${p.min.slice(0, 4)} → ${p.max.slice(6, 8)}/${p.max.slice(4, 6)}/${p.max.slice(0, 4)}</div>` : ''}
      ${p.c !== m.key_c && p.distinct < d.rows * 0.9 ? bars(p.top.slice(0, 5).map(x => ({ k: x.v, n: x.n })), p.filled) : ''}</div>`; }).join('')}</div>`;
  el.onclick = async e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    const a = d.findings[+b.dataset.f].action;
    if (a.filters) { S.pending = { table: Number(id), spec: { q: '', match: 'all', filters: a.filters, sort: a.sort || null } }; return go('t/' + id); }
    if (a.clean) { S.pendingClean = { table: Number(id), op: a.clean, c: a.c }; return go('clean'); }
    if (a.settings) { S.openCols = true; return go('t/' + id); }
    const ex = $('#extra'); ex.innerHTML = `<p class="mute">${t('loading')}</p>`; ex.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      if (a.view === 'suspects') {
        const r = await api('GET', `/tables/${id}/suspects`);
        ex.innerHTML = `<h2>${t('suspects_title')}</h2><p class="mute">${t('suspects_d')}</p><div id="sg"></div>`;
        grid($('#sg'), { cols: m.cols.map(c => ({ k: c.c, name: c.name })), rows: r.rows, total: r.rows.length, offset: 0, limit: r.rows.length || 1, ninKey: m.key_c, onRow: can('agent') ? row => rowModal(m, row, () => render()) : null });
      } else if (a.view === 'variants') {
        const r = await api('GET', `/tables/${id}/variants?c=${encodeURIComponent(a.c)}`);
        ex.innerHTML = `<h2>${t('variants_title')}</h2><div class="stack">${r.map((v, i) => `<div class="card row" style="align-items:center"><b class="num">${N(v.n)}</b>${String(v.forms).split(' | ').map(f => `<button data-u="${i}" data-to="${esc(f)}" ${can('agent') ? '' : 'disabled'}>${esc(f || '·')}</button>`).join('')}</div>`).join('')}</div><p class="small mute">${t('unify')} : ${LANG === 'ar' ? 'انقر على الصيغة الصحيحة' : 'cliquez sur la bonne écriture.'}</p>`;
        ex.onclick = async ev => {
          const u = ev.target.closest('[data-u]'); if (!u) return; ev.stopPropagation();
          try { await api('POST', `/tables/${id}/clean`, { op: 'replace', cols: [a.c], from: u.dataset.to, to: u.dataset.to }); toast(t('unified'), 'good'); render(); } catch (err) { fail(err); }
        };
      }
    } catch (err) { fail(err); ex.innerHTML = ''; }
  };
}

/* ================= cross ================= */
async function pageCross(el) {
  await loadTables();
  const ok = S.tables.slice();
  el.innerHTML = `<h1>${t('cross_title')}</h1><p class="mute">${t('cross_sub')}</p>`;
  if (ok.length < 2) { el.innerHTML += `<div class="note">${t('need_two')}</div>`; return; }
  const pc = S.pendingCross; S.pendingCross = null;
  ok.sort((x, y) => (!!y.key - !!x.key) || y.rows - x.rows);
  const opt = sel => ok.map(x => `<option value="${x.id}"${x.id === sel ? ' selected' : ''}>${esc(x.name)} (${N(x.rows)})</option>`).join('');
  el.innerHTML += `<div class="card stack" style="margin-top:14px"><div class="row"><label>${t('table_a')}<select id="ca">${opt(pc ? pc.a : ok[0].id)}</select></label><label>${t('table_b')}<select id="cb">${opt(pc ? pc.b : ok[1].id)}</select></label></div>
    <div id="cm"></div><div><button class="pri big" id="cg">${icon('cross')}${t('cross_go')}</button></div></div><div id="cr"></div>`;
  // ----- what to compare on: each table's identifier, or column pairs chosen now -----
  let mt = { custom: false, pairs: [], kind: 'text' };
  if (pc && pc.match) mt = { custom: true, pairs: pc.match.a.map((c, i) => [c, pc.match.b[i]]), kind: pc.match.kind || 'text' };
  const tb = id => S.tables.find(x => x.id === Number(id));
  const keyNames = x => x.key.cols.map(c => (x.cols.find(y => y.c === c) || {}).name).join(' + ');
  function drawMatch(reset) {
    const A = tb($('#ca').value), B = tb($('#cb').value);
    const canDef = A.key && B.key && A.key.cols.length === B.key.cols.length;
    if (reset) {
      // same kind of identifier on both sides: compare on them; otherwise suggest columns with the same title
      mt.custom = !(canDef && A.key.kind === B.key.kind);
      const nm = c => fold(c.name).replace(/[^a-z0-9\u0600-\u06ff]/g, ''), find = (cols, c) => cols.find(d => nm(d) === nm(c));
      const kc = x => x.key && x.key.cols.length === 1 ? x.cols.find(c => c.c === x.key.cols[0]) : null;
      let pair = null;
      if (kc(B) && find(A.cols, kc(B))) pair = [find(A.cols, kc(B)), kc(B), B.key.kind];
      else if (kc(A) && find(B.cols, kc(A))) pair = [kc(A), find(B.cols, kc(A)), A.key.kind];
      else { const pa = A.cols.find(c => find(B.cols, c)); if (pa) pair = [pa, find(B.cols, pa), 'text']; }
      if (!pair) pair = [A.cols[0], B.cols[0], 'text'];
      mt.pairs = [[pair[0].c, pair[1].c]]; mt.kind = pair[2];
    }
    if (!canDef) mt.custom = true;
    const so = (cols, v) => cols.map(c => `<option value="${c.c}"${c.c === v ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
    $('#cm').innerHTML = `<div class="small mute" style="margin-bottom:6px"><b>${t('match_title')}</b></div>
      ${canDef ? `<label class="chk"><input type="radio" name="mt" value="0"${mt.custom ? '' : ' checked'}> ${t('match_default', { a: esc(keyNames(A)), b: esc(keyNames(B)) })}</label>` : ''}
      <label class="chk"><input type="radio" name="mt" value="1"${mt.custom ? ' checked' : ''}> ${t('match_custom')}</label>
      ${mt.custom ? `<div class="keybox stack" style="margin-top:8px">${mt.pairs.map(([x, y], i) => `<div class="row pair" style="align-items:center"><select data-pa="${i}" aria-label="${esc(A.name)}">${so(A.cols, x)}</select><span>↔</span><select data-pb="${i}" aria-label="${esc(B.name)}">${so(B.cols, y)}</select>${mt.pairs.length > 1 ? `<button class="ghost" data-rm="${i}" title="×">${icon('x')}</button>` : ''}</div>`).join('')}
        <div class="row" style="align-items:center">${mt.pairs.length < 5 ? `<button id="cadd">${t('match_add')}</button>` : ''}<label class="right">${t('key_kind')}<select id="ckind">${KINDS.map(k => `<option value="${k}"${k === mt.kind ? ' selected' : ''}>${t('kind_' + k)}</option>`).join('')}</select></label></div></div>` : ''}`;
  }
  const cm = $('#cm');
  cm.onchange = e => {
    const x = e.target;
    if (x.name === 'mt') { mt.custom = x.value === '1'; drawMatch(); }
    else if (x.dataset.pa) mt.pairs[+x.dataset.pa][0] = x.value;
    else if (x.dataset.pb) mt.pairs[+x.dataset.pb][1] = x.value;
    else if (x.id === 'ckind') mt.kind = x.value;
  };
  cm.onclick = e => {
    if (e.target.closest('#cadd')) { const A = tb($('#ca').value), B = tb($('#cb').value); mt.pairs.push([A.cols[0].c, B.cols[0].c]); drawMatch(); }
    const rm = e.target.closest('[data-rm]'); if (rm) { mt.pairs.splice(+rm.dataset.rm, 1); drawMatch(); }
  };
  $('#ca').onchange = $('#cb').onchange = () => drawMatch(true);
  drawMatch(!(pc && pc.match));
  const matchBody = () => mt.custom ? { a: mt.pairs.map(p => p[0]), b: mt.pairs.map(p => p[1]), kind: mt.kind } : undefined;
  let st = null, cur = { cols: [] }; const LIM = 100;
  const run = () => { st = { a: Number($('#ca').value), b: Number($('#cb').value), match: matchBody(), mode: 'both', spec: { q: '', filters: [], sort: null }, offset: 0 }; draw(true).catch(fail); };
  $('#cg').onclick = run;
  async function draw(full) {
    const r = await api('POST', '/cross', { a: st.a, b: st.b, match: st.match, mode: st.mode, spec: st.spec, offset: st.offset, limit: LIM });
    const [na, nb] = r.names, c = r.counts, tot = c.onlyA + c.both + c.onlyB || 1;
    const seg = (mode, n, label, color) => `<button class="seg${st.mode === mode ? ' on' : ''}" data-m="${mode}" style="flex:${Math.max(.12, n / tot)};background:${color}"><b>${N(n)}</b><span>${esc(label)}</span></button>`;
    const side = st.mode === 'onlyB' ? 'b_' : 'a_';
    const base = () => ({ a: st.a, b: st.b, match: st.match, mode: st.mode });
    if (full || !$('#cbar')) {
      $('#cr').innerHTML = `<div class="bar" id="cbar"></div><div class="chips" id="cchips"></div><div id="cins" style="margin-top:12px"></div>
        <div class="toolbar"><div class="search">${icon('search')}<input type="text" id="cq" placeholder="${t('search_ph')}"></div></div>
        <div class="toolbar"><b id="ccnt"></b><span class="right row"><button id="csq">${icon('bookmark')}${t('save_search')}</button>${can('agent') ? `<button id="cst">${icon('table')}${t('save_as_table')}</button>` : ''}<button class="pri" id="cex">${icon('download')}${t('export')}</button></span></div><div id="cgr"></div>`;
      $('#cq').oninput = debounce(e => { st.spec.q = e.target.value; st.offset = 0; draw().catch(fail); }, 350);
      $('#cr').addEventListener('click', e => { const s = e.target.closest('[data-m]'); if (s) { st.mode = s.dataset.m; st.offset = 0; st.spec.sort = null; draw().catch(fail); } });
      $('#cex').onclick = () => exportModal({ kind: 'cross', ...base(), spec: st.spec }, cur.cols, `${na} x ${nb}`);
      $('#csq').onclick = async () => { const n = await promptBox(t('save_search'), t('query_name'), `${na} × ${nb}`); if (!n) return; try { await api('POST', '/queries', { name: n, kind: 'cross', spec: { ...base(), spec: st.spec } }); toast(t('query_saved'), 'good'); } catch (e) { fail(e); } };
      if ($('#cst')) $('#cst').onclick = async () => { const n = await promptBox(t('save_as_table'), t('table_name'), `${na} × ${nb}`); if (!n) return; try { const x = await api('POST', '/cross/save', { ...base(), spec: st.spec, name: n }); toast(t('saved_table', { n: N(x.rows) }), 'good'); } catch (e) { fail(e); } };
    }
    $('#cbar').innerHTML = seg('onlyA', c.onlyA, t('only_in', { name: na }), 'var(--a)') + seg('both', c.both, t('in_both'), 'var(--good)') + seg('onlyB', c.onlyB, t('only_in', { name: nb }), 'var(--b)');
    $('#cchips').innerHTML = `<button class="chip${st.mode === 'conflicts' ? ' on' : ''}" data-m="conflicts">${icon('alert')}${t('conflicts')} · ${N(c.conflicts)}</button>`;
    const ek = r.emptyKey || [0, 0];
    $('#cins').innerHTML = `<div class="insight">${icon('bulb')}<div><span class="small mute">${t('match_using', { a: esc(r.keyNames[0]), b: esc(r.keyNames[1]), kind: t('kind_' + r.kind) })}</span><br>${t('cross_insight', { p: Math.round(c.both / Math.max(1, c.both + c.onlyA) * 100), a: esc(na), b: esc(nb) })}
      ${ek[0] ? '<br>' + t('no_nin_warn', { a: esc(na), n: N(ek[0]) }) : ''}${ek[1] ? '<br>' + t('no_nin_warn', { a: esc(nb), n: N(ek[1]) }) : ''}
      ${st.mode === 'conflicts' || st.mode === 'both' ? `<br><span class="small">${r.pairs.length ? t('compared', { list: r.pairs.map(esc).join(', ') }) : ''}</span>` : ''}</div></div>
      ${st.mode === 'conflicts' ? `<p class="mute" style="margin-top:8px">${t('conflicts_d')}</p>` : ''}`;
    $('#ccnt').textContent = `${N(r.total)} ${t('rows')}`;
    cur = { cols: r.cols.map(x => ({ k: x.k, name: x.name })) };
    grid($('#cgr'), { cols: cur.cols, rows: r.rows, total: r.total, offset: st.offset, limit: LIM, sort: st.spec.sort ? { c: side + st.spec.sort.c, dir: st.spec.sort.dir } : null, ninKey: 'id',
      onSort: s => { st.spec.sort = s && s.c.startsWith(side) ? { c: s.c.slice(2), dir: s.dir } : null; st.offset = 0; draw().catch(fail); },
      onPage: o => { st.offset = o; draw().catch(fail); } });
  }
  if (pc) { st = { a: pc.a, b: pc.b, match: pc.match, mode: pc.mode || 'both', spec: { q: '', filters: [], sort: null, ...(pc.spec || {}) }, offset: 0 }; await draw(true); }
}

/* ================= clean & merge ================= */
const CLEAN_OPS = [['dedupe', false], ['dedupe_full', false], ['trim', true], ['fix_nin', true], ['fix_dates', true], ['upper', true], ['lower', true], ['fill_empty', true], ['replace', true]];
async function pageClean(el) {
  if (!can('agent')) return go('');
  await loadTables();
  el.innerHTML = `<h1>${t('clean_title')}</h1>`;
  if (!S.tables.length) { el.innerHTML += `<div class="note">${t('no_tables')}</div>`; return; }
  const pend = S.pendingClean; S.pendingClean = null;
  let tid = pend ? pend.table : S.tables[0].id;
  el.innerHTML += `<div class="card row"><label>${t('clean_pick')}<select id="kt">${S.tables.map(x => `<option value="${x.id}"${x.id === tid ? ' selected' : ''}>${esc(x.name)} (${N(x.rows)})</option>`).join('')}</select></label></div><div id="ops" class="grid" style="margin-top:14px"></div>
    <h2>${t('merge_title')}</h2><div class="card stack"><p class="mute" style="margin:0">${t('merge_d')}</p>
    <div class="grid">${S.tables.map(x => `<label class="chk"><input type="checkbox" data-mg="${x.id}"> ${esc(x.name)} <span class="mute small">(${N(x.rows)})</span></label>`).join('')}</div>
    <div class="row"><label>${t('merge_name')}<input type="text" id="mn" value="Fusion"></label><button class="pri" id="mg">${t('merge_go')}</button></div></div>`;
  function drawOps() {
    const m = S.tables.find(x => x.id === tid);
    $('#ops').innerHTML = CLEAN_OPS.map(([op, needCols]) => {
      const pre = c => (pend && pend.op === op && pend.c === c.c) || (op === 'fix_nin' && c.c === m.key_c) || (op === 'fix_dates' && c.type === 'date');
      return `<div class="card stack" data-op="${op}"><div><h3>${t('c_' + op)}</h3><div class="small mute">${t('c_' + op + '_d')}</div></div>
      ${needCols ? `<div><div class="small mute" style="margin-bottom:4px">${t('on_columns')}</div><div class="stack" style="gap:4px;max-height:150px;overflow:auto">${m.cols.map(c => `<label class="chk"><input type="checkbox" value="${c.c}"${pre(c) ? ' checked' : ''}> ${esc(c.name)}</label>`).join('')}</div></div>` : ''}
      ${op === 'replace' ? `<label>${t('value_from')}<input type="text" class="vf"></label>` : ''}${op === 'fill_empty' || op === 'replace' ? `<label>${t('value_to')}<input type="text" class="vt"></label>` : ''}
      <div class="row"><button data-dry="1">${t('check')}</button><button class="pri" data-run="1">${t('apply')}</button></div><div class="res"></div></div>`;
    }).join('');
  }
  drawOps();
  if (pend) { const card = $(`[data-op="${pend.op}"]`); card && card.scrollIntoView({ block: 'center' }); }
  $('#kt').onchange = e => { tid = Number(e.target.value); drawOps(); };
  $('#ops').onclick = async e => {
    const b = e.target.closest('[data-dry],[data-run]'); if (!b) return;
    const card = b.closest('[data-op]'), op = card.dataset.op, res = $('.res', card);
    const body = { op, cols: $$('input[type=checkbox]:checked', card).map(x => x.value), from: $('.vf', card)?.value, to: $('.vt', card)?.value };
    try {
      const pv = await api('POST', `/tables/${tid}/clean`, { ...body, dry: true });
      if (b.dataset.dry || !pv.n) { res.innerHTML = pv.n ? `<div class="note">${t('will_change', { n: N(pv.n) })}</div>` : `<div class="ok">${t('nothing')}</div>`; return; }
      if (!(await confirmBox(t('will_change', { n: N(pv.n) }) + ' ' + t('confirm') + ' ?', op.startsWith('dedupe')))) return;
      const r = await api('POST', `/tables/${tid}/clean`, body);
      res.innerHTML = `<div class="ok">${t('changed', { n: N(r.n) })}</div>`; await loadTables();
    } catch (err) { res.innerHTML = `<div class="err">${esc(errText(err))}</div>`; }
  };
  $('#mg').onclick = async () => {
    const ids = $$('[data-mg]:checked').map(x => Number(x.dataset.mg));
    try { const r = await api('POST', '/merge', { ids, name: $('#mn').value.trim() }); toast(t('saved_table', { n: N(r.rows) }), 'good'); go('t/' + r.id); } catch (e) { fail(e); }
  };
}

/* ================= saved searches ================= */
async function pageQueries(el) {
  await loadTables();
  const qs = await api('GET', '/queries');
  const tn = id => (S.tables.find(x => x.id === Number(id)) || {}).name || '?';
  el.innerHTML = `<h1>${t('queries')}</h1>${qs.length ? `<div class="grid" style="margin-top:14px">${qs.map(q => `<div class="card stack"><div><span class="pill ${q.kind === 'cross' ? 'warn' : ''}">${t('kind_' + q.kind)}</span></div><h3>${esc(q.name)}</h3>
    <div class="small mute">${q.kind === 'cross' ? `${esc(tn(q.spec.a))} × ${esc(tn(q.spec.b))}` : esc(tn(q.spec.table))} · ${t('q_by', { name: esc(q.author || '') })} · ${D(q.created_at)}</div>
    <div class="row"><button class="pri" data-run="${q.id}">${t('run')}</button>${can('agent') ? `<button class="danger" data-del="${q.id}">${t('delete')}</button>` : ''}</div></div>`).join('')}</div>` : `<div class="card empty">${t('q_empty')}</div>`}`;
  el.onclick = async e => {
    const r = e.target.closest('[data-run]'), d = e.target.closest('[data-del]');
    if (r) { const q = qs.find(x => x.id === +r.dataset.run); if (q.kind === 'cross') { S.pendingCross = q.spec; go('cross'); } else { const { table, ...spec } = q.spec; S.pending = { table, spec }; go('t/' + table); } }
    if (d) { if (!(await confirmBox(t('delete') + ' ?', true))) return; try { await api('DELETE', '/queries/' + d.dataset.del); render(); } catch (err) { fail(err); } }
  };
}

/* ================= users & audit ================= */
async function pageUsers(el) {
  if (!can('admin')) return go('');
  const [us, inv] = await Promise.all([api('GET', '/users'), api('GET', '/invites')]);
  el.innerHTML = `<div class="row" style="align-items:center;margin-bottom:14px"><h1>${t('users')}</h1><button class="pri right" id="ua">${icon('plus')}${t('u_add')}</button></div>
    <div class="scroll"><table><thead><tr><th>${t('fullname')}</th><th>${t('email')}</th><th>${t('role')}</th><th>${t('last_login')}</th><th></th><th></th></tr></thead><tbody>${us.map(u => `<tr>
    <td>${esc(u.name)}</td><td>${esc(u.email)}${u.verified ? '' : ` <span class="pill warn">${t('unverified')}</span>`}</td>
    <td><select data-role="${u.id}" style="width:auto"${u.id === S.user.id ? ' disabled' : ''}>${['admin', 'agent', 'lecteur'].map(r => `<option value="${r}"${u.role === r ? ' selected' : ''}>${t('r_' + r)}</option>`).join('')}</select></td>
    <td class="num">${D(u.last_login)}</td>
    <td>${u.locked_until > Date.now() ? `<span class="pill bad">${t('locked')}</span>` : u.active ? `<span class="pill">${t('active')}</span>` : `<span class="pill grey">${t('disabled')}</span>`}</td>
    <td><div class="acts-row">${u.locked_until > Date.now() ? `<button class="mini" data-unlock="${u.id}">${t('unlock')}</button>` : ''}<button class="mini" data-pass="${u.id}">${t('send_reset')}</button>${u.id === S.user.id ? '' : `<button class="mini ${u.active ? 'danger' : ''}" data-act="${u.id}" data-v="${u.active ? 0 : 1}">${u.active ? t('disable') : t('enable')}</button>`}</div></td></tr>`).join('')}</tbody></table></div>
    ${inv.length ? `<h2>${t('pending_invites')}</h2><div class="scroll"><table><tbody>${inv.map(i => `<tr><td>${esc(i.email)}</td><td>${t('r_' + i.role)}</td><td class="num">${D(i.created_at)}</td><td><button class="mini danger" data-ci="${i.id}">${t('cancel_invite')}</button></td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="card small mute" style="margin-top:14px">${['admin', 'agent', 'lecteur'].map(r => `<b>${t('r_' + r)}</b> : ${t('r_' + r + '_d')}`).join('<br>')}</div>`;
  const upd = async (id, body) => { try { await api('PUT', '/users/' + id, body); toast(t('user_saved'), 'good'); render(); } catch (e) { fail(e); render(); } };
  el.onchange = e => { const r = e.target.closest('[data-role]'); if (r) upd(r.dataset.role, { role: r.value }); };
  el.onclick = async e => {
    const a = e.target.closest('[data-act]'), p = e.target.closest('[data-pass]'), u = e.target.closest('[data-unlock]'), ci = e.target.closest('[data-ci]');
    if (a) upd(a.dataset.act, { active: Number(a.dataset.v) });
    if (u) upd(u.dataset.unlock, { unlock: 1 });
    if (p) { try { await api('POST', `/users/${p.dataset.pass}/reset`, {}); toast(t('reset_sent'), 'good'); } catch (err) { fail(err); } }
    if (ci) { try { await api('DELETE', '/invites/' + ci.dataset.ci, {}); render(); } catch (err) { fail(err); } }
    if (e.target.closest('#ua')) {
      const md = modal(`<div class="mhead"><h2>${t('invite_title')}</h2><button class="ghost" data-close>${icon('x')}</button></div><form id="uf" class="stack">
        <label>${t('email')}<input type="email" id="ue" required autocapitalize="none"></label>
        <label>${t('role')}</label><div class="radio">${['agent', 'lecteur', 'admin'].map((r, i) => `<label><input type="radio" name="ur" value="${r}"${i ? '' : ' checked'}><span><b>${t('r_' + r)}</b><br><span class="small mute">${t('r_' + r + '_d')}</span></span></label>`).join('')}</div>
        ${S.mailConfigured ? '' : `<div class="note small">${t('verify_dev')}</div>`}
        <div class="mfoot"><button type="button" data-close>${t('cancel')}</button><button class="pri">${t('invite')}</button></div></form>`);
      $('#uf', md.el).onsubmit = async ev => { ev.preventDefault(); const em = $('#ue', md.el).value.trim(); try { await api('POST', '/invites', { email: em, role: $('input[name=ur]:checked', md.el).value }); md.close(); toast(t('invite_sent', { email: em }), 'good'); render(); } catch (err) { fail(err); } };
    }
  };
}

/* ================= my organization ================= */
const mb = b => (b / 1048576).toFixed(b > 104857600 ? 0 : 1) + ' MB';
const meter = (label, n, max, fmt) => { const p = max ? Math.min(100, n / max * 100) : 0; return `<div class="stack" style="gap:4px"><div class="row" style="justify-content:space-between"><b>${label}</b><span class="num mute">${t('of_max', { n: fmt(n), max: fmt(max) })}</span></div><div class="track"><div class="fill" style="width:${p.toFixed(1)}%;${p > 90 ? 'background:var(--red)' : ''}"></div></div></div>`; };
async function pageOrg(el) {
  if (!can('admin')) return go('');
  const o = await api('GET', '/org');
  el.innerHTML = `<h1>${t('org_settings')}</h1><div class="grid" style="margin-top:14px">
    <form class="card stack" id="of"><label>${t('org_name')}<input type="text" id="on" value="${esc(o.name)}" required></label>
      <label>${t('org_lang')}<select id="ol">${[['fr', 'Français'], ['ar', 'العربية'], ['en', 'English']].map(([k, l]) => `<option value="${k}"${o.lang === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label><button class="pri">${t('save')}</button></form>
    <div class="card stack"><h3>${t('usage')}</h3>${meter(t('usage_rows'), o.usage.rows, o.quota_rows, N)}${meter(t('usage_storage'), o.usage.bytes, (o.quota_mb || 0) * 1048576, mb)}<div class="mute small">${t('usage_users')} : ${N(o.usage.users)} · ${t('tables')} : ${N(o.usage.tables)}</div></div></div>
    <h2>${t('danger_zone')}</h2><form class="card stack dangerbox" id="od"><p style="margin:0">${t('delete_org_d', { name: esc(o.name) })}</p>
      <div class="row"><label>${t('confirm_type_name', { name: esc(o.name) })}<input type="text" id="oc" autocomplete="off"></label><label>${t('password')}<input type="password" id="op2" autocomplete="current-password"></label></div>
      <button class="pri danger">${t('delete_org')}</button></form>`;
  $('#of').onsubmit = async e => { e.preventDefault(); try { S.org = await api('PUT', '/org', { name: $('#on').value.trim(), lang: $('#ol').value }); toast(t('saved'), 'good'); render(); } catch (err) { fail(err); } };
  $('#od').onsubmit = async e => {
    e.preventDefault();
    if (!(await confirmBox(t('delete_org_d', { name: o.name }), true))) return;
    try { await api('DELETE', '/org', { confirm: $('#oc').value.trim(), password: $('#op2').value }); toast(t('org_deleted'), 'good'); S.user = null; S.org = null; location.hash = '#/'; render(); } catch (err) { fail(err); }
  };
}

/* ================= platform administration ================= */
async function pagePlatform(el) {
  if (!S.user.platformAdmin) return go('');
  const orgs = await api('GET', '/platform/orgs');
  el.innerHTML = `<h1>${t('platform_title')}</h1><div class="kpis" style="margin:12px 0"><div class="kpi"><b>${N(orgs.length)}</b><span>${t('org')}</span></div><div class="kpi"><b>${N(orgs.reduce((s2, o) => s2 + (o.users || 0), 0))}</b><span>${t('usage_users')}</span></div><div class="kpi"><b>${N(orgs.reduce((s2, o) => s2 + (o.rows || 0), 0))}</b><span>${t('usage_rows')}</span></div><div class="kpi"><b>${mb(orgs.reduce((s2, o) => s2 + (o.bytes || 0), 0))}</b><span>${t('usage_storage')}</span></div></div>
    <div class="scroll"><table><thead><tr><th>${t('org')}</th><th>${t('admin_email')}</th><th>${t('created')}</th><th>${t('usage_users')}</th><th>${t('usage_rows')}</th><th>${t('usage_storage')}</th><th>${t('quota_rows')}</th><th>${t('quota_mb')}</th><th></th></tr></thead><tbody>
    ${orgs.map(o => `<tr><td><b>${esc(o.name)}</b> <span class="pill ${o.status === 'active' ? '' : 'bad'}">${t('status_' + o.status)}</span></td><td>${esc(o.admin || '')}</td><td class="num">${D(o.created_at)}</td><td class="num">${N(o.users)}</td><td class="num">${N(o.rows)}</td><td class="num">${mb(o.bytes || 0)}</td>
      <td><input type="number" min="1" data-qr="${o.id}" value="${o.quota_rows}" style="width:9em;min-height:36px"></td><td><input type="number" min="1" data-qm="${o.id}" value="${o.quota_mb}" style="width:7em;min-height:36px"></td>
      <td><div class="acts-row"><button class="mini" data-st="${o.id}" data-v="${o.status === 'active' ? 'suspended' : 'active'}">${o.status === 'active' ? t('suspend') : t('reactivate')}</button>${o.id === (S.org && S.org.id) ? '' : `<button class="mini danger" data-dl="${o.id}" data-name="${esc(o.name)}">${icon('trash')}</button>`}</div></td></tr>`).join('')}</tbody></table></div>`;
  const put = async (id, b) => { try { await api('PUT', '/platform/orgs/' + id, b); toast(t('saved'), 'good'); } catch (e) { fail(e); } };
  el.onchange = e => { const q = e.target.closest('[data-qr],[data-qm]'); if (!q) return; put(q.dataset.qr || q.dataset.qm, q.dataset.qr ? { quota_rows: Number(q.value) } : { quota_mb: Number(q.value) }); };
  el.onclick = async e => {
    const st = e.target.closest('[data-st]'), dl = e.target.closest('[data-dl]');
    if (st) { await put(st.dataset.st, { status: st.dataset.v }); render(); }
    if (dl) { const v = await promptBox(t('delete_org'), t('confirm_type_name', { name: dl.dataset.name }), ''); if (v == null) return; try { await api('DELETE', '/platform/orgs/' + dl.dataset.dl, { confirm: v }); toast(t('org_deleted'), 'good'); render(); } catch (err) { fail(err); } }
  };
}
async function pageAudit(el) {
  if (!can('admin')) return go('');
  let off = 0; const LIM = 100;
  el.innerHTML = `<h1>${t('audit')}</h1><div id="ag" style="margin-top:14px"></div>`;
  const load = async () => {
    const r = await api('GET', `/audit?limit=${LIM}&offset=${off}`);
    grid($('#ag'), { cols: [{ k: 'when', name: t('when') }, { k: 'username', name: t('who') }, { k: 'what', name: t('what') }, { k: 'detail', name: t('detail') }],
      rows: r.rows.map(x => ({ ...x, when: D(x.ts), what: t('a_' + x.action) })), total: r.total, offset: off, limit: LIM, onPage: o => { off = o; load().catch(fail); } });
  };
  await load();
}
async function pageAccount(el) {
  el.innerHTML = `<h1>${t('account')}</h1><div class="grid" style="margin-top:14px"><form class="card stack" id="f1"><label>${t('fullname')}<input type="text" id="an" value="${esc(S.user.name)}"></label>
    <label>${t('language')}</label><div class="radio">${[['fr', 'Français'], ['ar', 'العربية'], ['en', 'English']].map(([k, l]) => `<label><input type="radio" name="al" value="${k}"${LANG === k ? ' checked' : ''}> ${l}</label>`).join('')}</div><div class="small mute">${esc(S.user.email)} · ${t('r_' + S.user.role)}</div>
    <button class="pri">${t('save')}</button></form>
    <form class="card stack" id="f2"><h3>${t('change_pass')}</h3><label>${t('old_pass')}<input type="password" id="op" autocomplete="current-password" required></label><label>${t('new_pass')}<input type="password" id="np" autocomplete="new-password" required></label><div class="small mute">${t('pass_rule')}</div><button class="pri">${t('save')}</button></form>
    <div class="card stack"><h3>${t('logout_all')}</h3><button id="lo">${t('logout_all')}</button></div></div>`;
  $('#lo').onclick = async () => { try { const r = await api('POST', '/me/logout-all', {}); toast(t('logout_all_done', { n: N(r.n) }), 'good'); } catch (e) { fail(e); } };
  $('#f1').onsubmit = async e => { e.preventDefault(); try { const l = $('input[name=al]:checked').value; const r = await api('PUT', '/me', { name: $('#an').value.trim(), lang: l }); S.user = r.user; setLang(l, false); toast(t('saved'), 'good'); render(); } catch (err) { fail(err); } };
  $('#f2').onsubmit = async e => { e.preventDefault(); try { await api('PUT', '/me', { oldPassword: $('#op').value, newPassword: $('#np').value }); toast(t('saved'), 'good'); e.target.reset(); } catch (err) { fail(err); } };
}

/* ================= files: library ================= */
const isData = n => /\.(xlsx|xlsm|xlsb|xls|ods|csv|txt|dbf)$/i.test(n);
const fsize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const extOf = n => ((n.match(/\.([^.]+)$/) || [])[1] || '').toUpperCase();
function uploadLib(file, folder, onp) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest(); x.open('POST', '/api/files/upload');
    x.setRequestHeader('x-sahl', '1'); x.setRequestHeader('x-filename', encodeURIComponent(file.name)); x.setRequestHeader('x-folder', encodeURIComponent(folder || ''));
    x.upload.onprogress = e => e.lengthComputable && onp && onp(e.loaded / e.total);
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch (e) { /* ignore */ } x.status < 300 ? res(j) : rej(new Error(j.error || 'error')); };
    x.onerror = () => rej(new Error('network')); x.send(file);
  });
}
async function importFromLibrary(f) { try { const r = await api('POST', `/files/${f.id}/import`, {}); S.pendingJob = { job: r.job, name: f.name }; go('import'); } catch (e) { fail(e); } }
async function pageFiles(el) {
  const st = { folder: null, q: '', sel: new Set() };
  el.innerHTML = `<div class="row" style="align-items:center"><h1>${t('files')}</h1><span class="right chips"><a class="btn chip on" href="#/files">${icon('folder')}${t('library')}</a><a class="btn chip" href="#/tools">${icon('clean')}${t('tools')}</a></span></div>
    <div class="flay" style="margin-top:14px"><aside class="card stack" id="fdirs" style="gap:4px"></aside><section class="stack" id="fmain"></section></div>`;
  let data = { files: [], folders: [] };
  async function load() { data = await api('GET', st.folder === '__del' ? '/files?deleted=1' : '/files'); draw(); }
  function draw() {
    $('#fdirs').innerHTML = [[null, t('all_files'), data.folders.reduce((s, f) => s + f.n, 0)], ...data.folders.map(f => [f.folder, f.folder || t('no_folder'), f.n])]
      .map(([k, l, n]) => `<button class="dir${st.folder === k ? ' on' : ''}" data-dir="${esc(k ?? '')}" data-all="${k === null ? 1 : 0}">${icon('folder')}<span>${esc(l)}</span><b>${N(n)}</b></button>`).join('')
      + `<button class="dir${st.folder === '__del' ? ' on' : ''}" data-del="1">${icon('trash')}<span>${t('deleted_files')}</span></button>`;
    const list = data.files.filter(f => (st.folder === null || st.folder === '__del' || f.folder === st.folder) && (!st.q || fold(f.name + ' ' + f.folder).includes(fold(st.q))));
    const del = st.folder === '__del';
    $('#fmain').innerHTML = `<div class="toolbar" style="margin:0"><div class="search">${icon('search')}<input type="text" id="fq" placeholder="${t('search_files')}" value="${esc(st.q)}"></div>
        ${st.sel.size ? `<button class="pri" id="useTool">${icon('clean')}${t('use_in_tool')} · ${t('selected', { n: st.sel.size })}</button>` : ''}</div>
      ${can('agent') && !del ? `<label class="drop small-drop" id="fdz">${icon('upload')}<b>${t('upload_here')}</b><span class="row" style="align-items:center;gap:6px" id="fdzf"><span class="mute">${t('folder')}</span><input type="text" id="ffold" list="ffolds" value="${esc(st.folder || '')}" placeholder="${t('no_folder')}" style="width:200px;min-height:36px"></span>
        <input type="file" id="ffi" multiple hidden accept=".xls,.xlsx,.xlsb,.xlsm,.ods,.csv,.txt,.dbf,.pdf,.doc,.docx,.jpg,.jpeg,.png"><datalist id="ffolds">${data.folders.map(f => `<option value="${esc(f.folder)}">`).join('')}</datalist><span id="fup" class="mute small"></span></label>` : ''}
      ${list.length ? `<div class="scroll"><table><thead><tr><th></th><th>${t('file_name')}</th><th>${t('folder')}</th><th>${t('size')}</th><th>${t('by')}</th><th>${t('when')}</th><th>${t('linked')}</th><th></th></tr></thead><tbody>
        ${list.map(f => `<tr><td>${isData(f.name) && !del ? `<input type="checkbox" data-sel="${f.id}"${st.sel.has(f.id) ? ' checked' : ''} aria-label="${esc(f.name)}">` : ''}</td>
          <td><span class="pill grey">${esc(extOf(f.name))}</span> ${esc(f.name)}</td><td>${esc(f.folder || '')}</td><td class="num">${fsize(f.size)}</td><td>${esc(f.username)}</td><td class="num">${D(f.ts)}</td>
          <td>${f.table_id ? `<a href="#/t/${f.table_id}">${esc(f.table_name || '#' + f.table_id)}</a>` : ''}</td>
          <td><div class="acts-row">${del ? (can('agent') ? `<button data-res="${f.id}">${icon('undo')}${t('restore')}</button>` : '') : `<a class="btn mini" href="/api/files/${f.id}/download" download title="${t('download')}" aria-label="${t('download')}">${icon('download')}</a>
            ${can('agent') && isData(f.name) ? `<button class="mini" data-imp="${f.id}">${t('f_import')}</button>` : ''}${can('agent') ? `<button class="mini" data-mv="${f.id}" title="${t('move')}" aria-label="${t('move')}">${icon('edit')}</button><button class="mini danger" data-rm="${f.id}" title="${t('delete')}" aria-label="${t('delete')}">${icon('trash')}</button>` : ''}`}</div></td></tr>`).join('')}</tbody></table></div>`
      : `<div class="card empty">${t('files_empty')}</div>`}`;
    const fq = $('#fq'); fq.oninput = debounce(() => { st.q = fq.value; draw(); const n = $('#fq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250);
    const dz = $('#fdz');
    if (dz) {
      const send = async files => { let n = 0; for (const f of files) { try { await uploadLib(f, $('#ffold').value.trim(), p => { $('#fup').textContent = `${t('uploading')} ${f.name} ${Math.round(p * 100)}%`; }); n++; } catch (e) { fail(e); } } toast(t('uploaded', { n }), 'good'); await load(); };
      dz.onclick = e => { if (e.target.closest('#fdzf')) e.preventDefault(); };
      $('#fdzf').onclick = e => e.stopPropagation();
      dz.addEventListener('click', e => { if (!e.target.closest('#fdzf') && e.target.id !== 'ffi') $('#ffi').click(); });
      dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over');
      dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); send([...e.dataTransfer.files]); };
      $('#ffi').onchange = e => send([...e.target.files]);
    }
  }
  el.onclick = async e => {
    const d = e.target.closest('[data-dir]'), dl = e.target.closest('[data-del]'), sel = e.target.closest('[data-sel]');
    if (d) { st.folder = d.dataset.all === '1' ? null : d.dataset.dir; st.sel.clear(); return load().catch(fail); }
    if (dl) { st.folder = '__del'; st.sel.clear(); return load().catch(fail); }
    if (sel) { sel.checked ? st.sel.add(+sel.dataset.sel) : st.sel.delete(+sel.dataset.sel); return draw(); }
    if (e.target.closest('#useTool')) { S.toolFiles = [...st.sel]; return go('tools'); }
    const f = id => data.files.find(x => x.id === +id);
    const imp = e.target.closest('[data-imp]'), mv = e.target.closest('[data-mv]'), rm = e.target.closest('[data-rm]'), res = e.target.closest('[data-res]');
    try {
      if (imp) return importFromLibrary(f(imp.dataset.imp));
      if (rm) { if (!(await confirmBox(`${t('delete')} « ${f(rm.dataset.rm).name} » ? ${t('to_trash_note', { d: TRASH_DAYS })}`, true))) return; await api('DELETE', '/files/' + rm.dataset.rm); toast(t('file_deleted'), 'good'); return load(); }
      if (res) { await api('POST', `/files/${res.dataset.res}/restore`, {}); toast(t('restored', { n: 1 }), 'good'); return load(); }
      if (mv) {
        const x = f(mv.dataset.mv);
        const md = modal(`<div class="mhead"><h2>${t('move')}</h2></div><form id="mvf" class="stack"><label>${t('file_name')}<input type="text" id="mvn" value="${esc(x.name)}"></label>
          <label>${t('folder')}<input type="text" id="mvd" list="mvl" value="${esc(x.folder || '')}"><datalist id="mvl">${data.folders.map(o => `<option value="${esc(o.folder)}">`).join('')}</datalist></label>
          <div class="mfoot"><button type="button" data-close>${t('cancel')}</button><button class="pri">${t('save')}</button></div></form>`);
        $('#mvf', md.el).onsubmit = async ev => { ev.preventDefault(); try { await api('PUT', '/files/' + x.id, { name: $('#mvn', md.el).value, folder: $('#mvd', md.el).value }); md.close(); toast(t('saved'), 'good'); load(); } catch (err) { fail(err); } };
      }
    } catch (err) { fail(err); }
  };
  await load();
}

/* ================= files: quick tools ================= */
const TOOLS = ['convert', 'merge', 'split', 'columns', 'sort', 'dedupe'];
async function pageTools(el) {
  const st = { tool: null, sel: new Set(S.toolFiles || []), sheets: null, q: '' }; S.toolFiles = null;
  let files = [];
  el.innerHTML = `<div class="row" style="align-items:center"><h1>${t('tools')}</h1><span class="right chips"><a class="btn chip" href="#/files">${icon('folder')}${t('library')}</a><a class="btn chip on" href="#/tools">${icon('clean')}${t('tools')}</a></span></div>
    <div class="acts" id="tcards">${TOOLS.map(k => `<button class="act tool" data-tool="${k}"><div class="ic">${icon({ convert: 'upload', merge: 'cross', split: 'table', columns: 'table', sort: 'chart', dedupe: 'clean' }[k])}</div><div><b>${t('t_' + k)}</b><span>${t('t_' + k + '_d')}</span></div></button>`).join('')}</div>
    <div id="tpanel"></div>`;
  async function loadFiles() { files = (await api('GET', '/files')).files.filter(f => isData(f.name)); }
  const multi = () => st.tool === 'merge';
  const needHeader = () => ['split', 'columns', 'sort', 'dedupe'].includes(st.tool);
  async function inspect() {
    st.sheets = null; const first = [...st.sel][0]; if (!first || !needHeader()) return;
    $('#topt').innerHTML = `<p class="mute">${t('loading')}</p>`;
    try { st.sheets = await api('GET', `/files/${first}/inspect`); } catch (e) { fail(e); }
  }
  function header() { return st.sheets && st.sheets[0] ? st.sheets[0].header : []; }
  function optsHtml() {
    const H = header(), hopts = (sel) => H.map((h, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(h)}</option>`).join('');
    const nin = Math.max(0, H.findIndex(h => /nin|identifiant/i.test(h)));
    const commune = Math.max(0, H.findIndex(h => concept(h) === 'commune'));
    switch (st.tool) {
      case 'convert': return '';
      case 'merge': return `<div class="radio"><label><input type="radio" name="mm" value="rows" checked> ${t('merge_rows')}</label><label><input type="radio" name="mm" value="sheets"> ${t('merge_sheets')}</label></div>
        <label class="chk"><input type="checkbox" id="msrc" checked> ${t('add_source')}</label><label>${t('out_name')}<input type="text" id="mname" value="Fusion"></label>`;
      case 'split': return `<div class="radio"><label><input type="radio" name="sb" value="column" checked> ${t('split_by_col')}</label><label><input type="radio" name="sb" value="size"> ${t('split_by_size')}</label></div>
        <div class="row"><label>${t('in_column')}<select id="scol">${hopts(commune)}</select></label><label>${t('rows_per_part')}<input type="number" id="ssize" value="1000" min="1"></label></div>
        <div class="radio"><label><input type="radio" name="si" value="sheets" checked> ${t('into_sheets')}</label><label><input type="radio" name="si" value="files"> ${t('into_files')}</label></div>`;
      case 'columns': return `<div class="scroll" style="max-height:360px"><table><thead><tr><th>${t('keep')}</th><th></th><th>${t('col_name')}</th><th>${t('new_name')}</th></tr></thead><tbody id="ccols">${H.map((h, i) => `<tr data-ci="${i}"><td><input type="checkbox" class="ck" checked aria-label="${esc(h)}"></td><td style="white-space:nowrap"><button class="ghost mini" data-u="1" aria-label="${t('up')}">▲</button><button class="ghost mini" data-d="1" aria-label="${t('down')}">▼</button></td><td>${esc(h)}</td><td><input type="text" class="rn" placeholder="${esc(h)}"></td></tr>`).join('')}</tbody></table></div>`;
      case 'sort': return `<div class="row"><label>${t('in_column')}<select id="ocol">${hopts(0)}</select></label><label>${t('sort_dir')}<select id="odir"><option value="asc">${t('asc')}</option><option value="desc">${t('desc')}</option></select></label></div>`;
      case 'dedupe': return `<label>${t('dedupe_on')}<select id="dcol">${hopts(nin)}<option value="all">${t('whole_row')}</option></select></label>`;
    }
    return '';
  }
  function draw() {
    if (!st.tool) { $('#tpanel').innerHTML = ''; return; }
    $$('[data-tool]').forEach(x => x.classList.toggle('on', x.dataset.tool === st.tool));
    const list = files.filter(f => !st.q || fold(f.name + ' ' + f.folder).includes(fold(st.q)));
    $('#tpanel').innerHTML = `<div class="tsteps">
      <div class="card stack"><h3>1. ${t('choose_files')}</h3>
        <div class="search">${icon('search')}<input type="text" id="tq" placeholder="${t('search_files')}" value="${esc(st.q)}"></div>
        <div class="flist">${list.map(f => `<label class="chk"><input type="${multi() ? 'checkbox' : 'radio'}" name="tf" value="${f.id}"${st.sel.has(f.id) ? ' checked' : ''}> <span><b>${esc(f.name)}</b> <span class="small mute">${esc(f.folder || '')} · ${fsize(f.size)}</span></span></label>`).join('') || `<p class="mute">${t('files_empty')}</p>`}</div>
        <label class="btn">${icon('plus')}${t('add_file').replace('+ ', '')}<input type="file" id="tfi" hidden multiple accept=".xls,.xlsx,.xlsb,.xlsm,.ods,.csv,.txt,.dbf"></label></div>
      <div class="card stack"><h3>2. ${t('options')}</h3><div id="topt" class="stack">${needHeader() && !st.sheets ? `<p class="mute">${t('choose_files')}</p>` : optsHtml()}</div>
        <div class="row"><label>${t('out_format')}<select id="tfmt"><option value="xlsx">Excel .xlsx</option><option value="xls">Excel 97-2003 .xls</option><option value="csv">CSV</option><option value="dbf">DBF</option></select></label>
        <label>${t('out_folder')}<input type="text" id="tdir" value="Résultats"></label></div>
        <button class="pri big" id="trun">${t('run_tool')}</button></div>
      <div class="card stack tres" id="tres"><h3>3. ${t('result')}</h3><p class="mute small">—</p></div></div>`;
    const tq = $('#tq'); tq.oninput = debounce(() => { st.q = tq.value; draw(); const n = $('#tq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250);
    $('#tfi').onchange = async e => { for (const f of e.target.files) { try { const r = await uploadLib(f, 'Outils'); if (!multi()) st.sel.clear(); st.sel.add(r.id); } catch (err) { fail(err); } } await loadFiles(); await inspect(); draw(); };
  }
  el.addEventListener('click', async e => {
    const tc = e.target.closest('[data-tool]');
    if (tc) { st.tool = tc.dataset.tool; if (!multi() && st.sel.size > 1) st.sel = new Set([[...st.sel][0]]); await loadFiles(); draw(); await inspect(); draw(); $('#tpanel').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const u = e.target.closest('[data-u],[data-d]');
    if (u) { const tr = u.closest('tr'); if (u.dataset.u && tr.previousElementSibling) tr.parentNode.insertBefore(tr, tr.previousElementSibling); if (u.dataset.d && tr.nextElementSibling) tr.parentNode.insertBefore(tr.nextElementSibling, tr); return; }
    const imp = e.target.closest('[data-timp]'); if (imp) return importFromLibrary({ id: +imp.dataset.timp, name: imp.dataset.name });
    if (!e.target.closest('#trun')) return;
    const params = { format: $('#tfmt').value, folder: $('#tdir').value.trim() || 'Résultats' };
    const q = s2 => $(s2), rv = n => (($(`input[name=${n}]:checked`) || {}).value);
    if (st.tool === 'merge') Object.assign(params, { mode: rv('mm'), source: q('#msrc').checked, name: q('#mname').value });
    if (st.tool === 'split') Object.assign(params, { by: rv('sb'), col: Number(q('#scol').value), size: Number(q('#ssize').value), into: rv('si') });
    if (st.tool === 'columns') { const trs = $$('#ccols tr'); params.keep = trs.filter(tr => $('.ck', tr).checked).map(tr => +tr.dataset.ci); params.rename = Object.fromEntries(trs.map(tr => [tr.dataset.ci, $('.rn', tr).value.trim()]).filter(x => x[1])); }
    if (st.tool === 'sort') Object.assign(params, { col: Number(q('#ocol').value), dir: q('#odir').value });
    if (st.tool === 'dedupe') params.col = q('#dcol').value;
    const b = $('#trun'); b.disabled = true; b.textContent = t('running');
    try {
      const r = await api('POST', '/tools/run', { op: st.tool, files: [...st.sel], params });
      const rep = r.report || {};
      $('#tres').innerHTML = `<h3>3. ${t('result')}</h3>${rep.removed != null ? `<div class="ok">${t('removed_n', { n: N(rep.removed) })}</div>` : ''}${rep.groups != null ? `<div class="ok">${t('groups_n', { n: N(rep.groups) })}</div>` : ''}
        <div class="stack" style="gap:8px">${r.outputs.map(o => `<div class="row" style="align-items:center"><span style="flex:1 1 200px"><b>${esc(o.name)}</b><br><span class="small mute">${N(o.rows)} ${t('rows')}</span></span>
          <a class="btn pri" href="/api/files/${o.id}/download" download>${icon('download')}${t('download')}</a><button data-timp="${o.id}" data-name="${esc(o.name)}">${t('import_as_table')}</button></div>`).join('')}</div>`;
      if (params.format === 'xls' && r.outputs.some(o => o.format !== 'xls')) toast(t('exp_xls_switch'));
      await loadFiles();
    } catch (err) { fail(err); } finally { b.disabled = false; b.textContent = t('run_tool'); }
  });
  el.addEventListener('change', async e => { const x = e.target; if (x.name !== 'tf') return; if (multi()) { x.checked ? st.sel.add(+x.value) : st.sel.delete(+x.value); } else { st.sel = new Set([+x.value]); await inspect(); draw(); } });
  await loadFiles();
  if (st.sel.size) { st.tool = st.sel.size > 1 ? 'merge' : 'convert'; draw(); }
}

/* ================= person view ================= */
const PFIELDS = ['nom', 'prenom', 'dob', 'sexe', 'commune', 'wilaya', 'tel'];
async function pagePerson(el, qRaw) {
  const q = decodeURIComponent(qRaw);
  el.innerHTML = `<h1>${t('p_title', { q: esc(q) })}</h1><p class="mute">${t('loading')}</p>`;
  const r = await api('GET', '/person?q=' + encodeURIComponent(q));
  const found = r.results.filter(x => x.rows.length), absent = r.results.filter(x => x.searched && !x.rows.length), unchecked = r.results.filter(x => !x.searched);
  const nins = new Set(found.flatMap(x => x.rows.map(y => y._nin)).filter(Boolean));
  const val = (tb, row, f) => { const c = Object.keys(tb.concepts).find(k => tb.concepts[k] === f); return c ? row[c] : undefined; };
  const absentHtml = () => `${absent.length ? `<h2>${t('p_absent')}</h2><div class="chips">${absent.map(x => `<span class="pill bad" style="font-size:15px;padding:6px 12px">${esc(x.name)}</span>`).join('')}</div>` : ''}
    ${unchecked.length ? `<p class="small mute" style="margin-top:12px">${t('p_unchecked')} : ${unchecked.map(x => esc(x.name)).join(', ')}</p>` : ''}`;
  let html = `<h1>${t('p_title', { q: esc(q) })}</h1>`;
  if (!found.length) { el.innerHTML = html + `<div class="card empty">${t('p_none')}</div>` + absentHtml(); return; }
  if (r.kind === 'text' || nins.size > 1) {
    // several people: list them, click an identifier to open that person
    html += `<h2>${t(r.kind === 'id' ? 'p_several' : 'p_names')}</h2><p class="mute">${t('p_click')}</p><div class="scroll"><table><thead><tr><th>${t('tables')}</th><th>${t('key_title')}</th>${['nom', 'prenom', 'dob', 'commune'].map(f => `<th>${t('c_' + f)}</th>`).join('')}</tr></thead><tbody>
      ${found.flatMap(tb => tb.rows.map(row => `<tr><td>${esc(tb.name)}</td><td class="nin">${row._nin ? `<a href="#/p/${encodeURIComponent(row._nin)}">${esc(tb.key_c && tb.key.cols.length === 1 ? row[tb.key_c] : row._nin)}</a>` : ''}</td>${['nom', 'prenom', 'dob', 'commune'].map(f => `<td>${esc(val(tb, row, f) ?? '')}</td>`).join('')}</tr>`)).join('')}</tbody></table></div>`;
    el.innerHTML = html; return;
  }
  // one person: identity side by side, presence, absence
  const nin = [...nins][0] || q, f0 = found[0], shown = f0.key && f0.key.cols.length === 1 && f0.rows[0][f0.key_c] ? f0.rows[0][f0.key_c] : nin;
  const fields = PFIELDS.filter(f => found.some(tb => val(tb, tb.rows[0], f) !== undefined));
  const same = (f, vs) => { const k = vs.filter(v => v != null && String(v).trim() !== '').map(v => f === 'dob' ? (d8(v) || fold(v)) : fold(v)); return new Set(k).size <= 1; };
  html += `<div class="kpis" style="margin:12px 0"><div class="kpi"><b class="num" style="font-size:24px">${esc(shown)}</b><span>${t('key_title')}</span></div><div class="kpi"><b style="color:var(--good)">${N(found.length)}</b><span>${t('p_found')}</span></div><div class="kpi"><b style="color:${absent.length ? 'var(--red)' : 'inherit'}">${N(absent.length)}</b><span>${t('p_absent')}</span></div></div>`;
  if (fields.length) html += `<h2>${t('p_identity')}</h2><div class="scroll" style="max-height:none"><table><thead><tr><th></th>${found.map(tb => `<th>${esc(tb.name)}</th>`).join('')}</tr></thead><tbody>
    ${fields.map(f => { const vs = found.map(tb => val(tb, tb.rows[0], f)); const ok = same(f, vs);
      return `<tr><th style="position:static">${t('c_' + f)}${ok ? '' : ` <span class="pill bad">${t('p_diff')}</span>`}</th>${vs.map(v => `<td class="${ok || v == null || String(v).trim() === '' ? '' : 'conf'}">${v === undefined ? '<span class="mute">—</span>' : esc(v)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
  html += `<h2>${t('p_found')}</h2><div class="grid">${found.map(tb => `<div class="card stack"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">${esc(tb.name)}</h3>${tb.rows.length > 1 ? `<span class="pill warn">×${tb.rows.length}</span>` : ''}</div>
    ${tb.rows.slice(0, 3).map(row => `<table class="small kv"><tbody>${tb.cols.map(c => `<tr><td class="mute" style="width:40%">${esc(c.name)}</td><td${c.c === tb.key_c ? ' class="nin"' : ''}>${esc(row[c.c])}</td></tr>`).join('')}</tbody></table>`).join('')}
    <div><button data-open="${tb.id}" data-k="${esc(tb.key_c || '')}" data-v="${esc(tb.key_c ? tb.rows[0][tb.key_c] ?? '' : '')}">${icon('table')}${t('p_open')}</button></div></div>`).join('')}</div>` + absentHtml();
  el.innerHTML = html;
  el.onclick = e => { const b = e.target.closest('[data-open]'); if (!b) return; S.pending = { table: Number(b.dataset.open), spec: b.dataset.k && b.dataset.v ? { q: '', match: 'all', filters: [{ c: b.dataset.k, op: 'equals', v: b.dataset.v }], sort: null } : { q, match: 'all', filters: [], sort: null } }; go('t/' + b.dataset.open); };
}

/* ================= trash ================= */
async function pageTrash(el) {
  const list = await api('GET', '/trash');
  el.innerHTML = `<h1>${t('trash_title')}</h1><p class="mute">${t('trash_sub')}</p>
    ${list.length ? `<div class="stack" style="margin-top:14px">${list.map(x => { const left = Math.max(0, TRASH_DAYS - Math.floor((Date.now() - x.ts) / 86400e3)); return `<div class="card row" style="align-items:center">
      <div style="flex:1 1 300px"><b>${esc(x.reason)}</b><div class="small mute">${esc(x.table_name || '?')} · ${N(x.n)} ${t('rows')} · ${esc(x.username)} · ${D(x.ts)} · ${left} j</div></div>
      <button data-see="${x.id}">${t('see')}</button>${can('agent') ? `<button class="pri" data-rs="${x.id}">${icon('undo')}${t('restore')}</button>` : ''}${can('admin') ? `<button class="danger" data-pg="${x.id}" data-n="${x.n}">${t('purge')}</button>` : ''}</div>`; }).join('')}</div>` : `<div class="card empty" style="margin-top:14px">${t('trash_empty')}</div>`}`;
  el.onclick = async e => {
    const see = e.target.closest('[data-see]'), rs = e.target.closest('[data-rs]'), pg = e.target.closest('[data-pg]');
    try {
      if (see) { const r = await api('GET', `/trash/${see.dataset.see}/rows`); const md = modal(`<div class="mhead"><h2>${t('trash_title')}</h2><button class="ghost" data-close>${icon('x')}</button></div><div id="tg2"></div>`, true);
        grid($('#tg2', md.el), { cols: r.cols.map(c => ({ k: c.c, name: c.name })), rows: r.rows, total: r.rows.length, offset: 0, limit: r.rows.length || 1, ninKey: r.key_c }); }
      if (rs) { const r = await api('POST', `/trash/${rs.dataset.rs}/restore`, {}); toast(t('restored', { n: N(r.n) }), 'good'); render(); }
      if (pg) { if (!(await confirmBox(t('confirm_purge', { n: N(pg.dataset.n) }), true))) return; await api('DELETE', '/trash/' + pg.dataset.pg); render(); }
    } catch (err) { fail(err); }
  };
}

/* ================= backups & retention ================= */
async function pageBackups(el) {
  if (!can('admin')) return go('');
  const b = await api('GET', '/backups');
  const days = b.last ? Math.floor((Date.now() - b.last) / 86400e3) : null;
  el.innerHTML = `<h1>${t('bk_title')}</h1><p class="mute">${t('bk_sub')}</p>
    <div class="${days == null || days > 2 ? 'err' : 'ok'}" style="margin:12px 0">${days == null ? t('bk_never') : days > 2 ? t('bk_old', { n: days }) : t('bk_last', { d: D(b.last) })}</div>
    <div class="row"><button class="pri big" id="bn">${icon('save')}${t('bk_now')}</button></div>
    <p class="note" style="margin-top:14px">${t('bk_offsite')}</p>
    ${b.list.length ? `<div class="scroll" style="margin-top:14px"><table><thead><tr><th>${t('when')}</th><th></th><th></th></tr></thead><tbody>${b.list.map(x => `<tr><td class="num">${D(x.ts)}</td><td class="num">${(x.size / 1048576).toFixed(1)} MB</td><td><a class="btn" href="/api/backups/${encodeURIComponent(x.name)}" download>${icon('download')}${t('download')}</a></td></tr>`).join('')}</tbody></table></div>` : ''}
    <h2>${t('ret_title')}</h2><div class="card row"><label>${t('ret_btn')}<select id="rm">${[6, 12, 24, 36].map(n => `<option value="${n}"${n === 24 ? ' selected' : ''}>${n} ${t('months')}</option>`).join('')}</select></label><button class="danger" id="rp">${t('purge')}</button></div>`;
  $('#bn').onclick = async () => { $('#bn').disabled = true; try { await api('POST', '/backups', {}); toast(t('bk_done'), 'good'); render(); } catch (e) { fail(e); $('#bn').disabled = false; } };
  $('#rp').onclick = async () => { const mo = Number($('#rm').value); if (!(await confirmBox(`${t('ret_btn')} ${mo} ${t('months')} ?`, true))) return; try { const r = await api('POST', '/audit/purge', { months: mo }); toast(t('ret_done', { n: N(r.n) }), 'good'); } catch (e) { fail(e); } };
}

/* ================= helpers shared with the workshop (play.js) ================= */
window.SAHL = { api, esc, N, D, toast, fail, modal, go, S, can, confirmBox, promptBox, debounce, uploadLib, loadTables, lang: () => LANG, cache: {} };

/* ================= start ================= */
(async () => {
  try { await loadState(); if (S.user && S.user.lang && !localStorage.getItem('sahl_lang')) LANG = S.user.lang; } catch (e) { /* offline */ }
  render();
})();
})();
