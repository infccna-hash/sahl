'use strict';
(() => {
/* ================= basics ================= */
const I = window.I18N;
let LANG = 'fr';
try { LANG = localStorage.getItem('sahl_lang') || 'fr'; } catch (e) { /* private mode */ }
const t = (k, v) => { const e = I[k] || [k, k]; let s = (LANG === 'ar' ? e[1] : e[0]) || e[0]; if (v) for (const x in v) s = s.split('{' + x + '}').join(v[x]); return s; };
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
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  person: '<circle cx="10" cy="9" r="4"/><path d="M3 21a7 7 0 0 1 12 0M18 4v4M16 6h4"/>',
  cards: '<rect x="3" y="7" width="10" height="14" rx="2"/><path d="M8 4h9a2 2 0 0 1 2 2v11"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

async function api(method, path, body) {
  const r = await fetch('/api' + path, { method, headers: { 'x-sahl': '1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  if (r.status === 401 && path !== '/login') { S.user = null; render(); throw new Error('login'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'error'); e.payload = j; throw e; }
  return j;
}
/* Pour les téléchargements et les envois de fichier : on garde le corps brut et le nom. */
async function apiRaw(method, path, body, extraHeaders) {
  const isBlob = typeof Blob !== 'undefined' && body instanceof Blob;
  const r = await fetch('/api' + path, {
    method,
    headers: { 'x-sahl': '1', ...(isBlob ? {} : { 'content-type': 'application/json' }), ...(extraHeaders || {}) },
    body: isBlob ? body : (body !== undefined ? JSON.stringify(body) : undefined),
  });
  if (r.status === 401 && path !== '/login') { S.user = null; render(); throw new Error('login'); }
  const buf = await r.arrayBuffer();
  if (!r.ok) {
    let j = {}; try { j = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { /* binaire */ }
    const err = new Error(j.error || 'error'); err.payload = j; throw err;
  }
  const cd = r.headers.get('Content-Disposition') || '';
  const m = cd.match(/filename\*=UTF-8''([^;]+)/) || cd.match(/filename="([^"]+)"/);
  return { body: buf, filename: m ? decodeURIComponent(m[1]) : '', type: r.headers.get('content-type') };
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
  LANG = l === 'ar' ? 'ar' : 'fr';
  try { localStorage.setItem('sahl_lang', LANG); } catch (e) { /* ignore */ }
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  document.title = t('app') + ' 1.1';
  if (save && S.user) api('PUT', '/me', { lang: LANG }).catch(() => {});
}
const NAV = [['atelier', 'cards', 'nav_atelier'], ['cross', 'cross', 'cross'], ['import', 'upload', 'nav_files', 'agent'], ['tables', 'table', 'tables']];
const NAV_MORE = [['home', 'home', 'home'], ['person', 'person', 'person_nav'], ['clean', 'clean', 'clean', 'agent'], ['stats', 'chart', 'stats'], ['queries', 'bookmark', 'nav_queries'], ['trash', 'trash', 'trash_nav', 'agent'], ['users', 'users', 'users', 'admin'], ['audit', 'log', 'audit', 'admin']];
function shell(h) {
  const cur = h.startsWith('t/') ? (h.endsWith('/stats') ? 'stats' : 'tables') : h.split('/')[0];
  return `<header class="top"><div class="topin"><a class="logo" href="#/"><span class="lg-ic" aria-hidden="true">🃏</span><b>${t('app')}</b><span>1.1</span></a>
    <nav class="nav">${NAV.filter(n => !n[3] || can(n[3])).map(([k, ic, l]) => `<a href="#/${k}" data-k="${k}" class="${cur === k || (cur === 'atelier' && k === 'atelier') ? 'on' : ''}">${icon(ic)}${t(l)}</a>`).join('')}
      </nav>
    <details class="more"><summary class="${NAV_MORE.some(n => n[0] === cur) ? 'on' : ''}">${icon('menu')}${t('more')}</summary><div class="menu">${NAV_MORE.filter(n => !n[3] || can(n[3])).map(([k, ic, l]) => `<a href="#/${k}" data-k="${k}" class="${cur === k ? 'on' : ''}">${icon(ic)}<span>${t(l)}</span></a>`).join('')}</div></details>
    <div class="who"><button data-lang="${LANG === 'ar' ? 'fr' : 'ar'}" title="${t('language')}">${LANG === 'ar' ? 'FR' : 'ع'}</button>
    <a href="#/account" style="color:#fff;display:flex;gap:6px;align-items:center;text-decoration:none">${icon('user')}<span>${esc(S.user.name)}</span></a>
    <button data-logout title="${t('logout')}"><span class="lo-t">${t('logout')}</span><span class="lo-i" aria-hidden="true">⏻</span></button></div></div></header><main id="main"></main>`;
}
const routes = [[/^$/, main => window.SahlAtelier.page(main)], [/^atelier$/, main => window.SahlAtelier.page(main)], [/^home$/, pageHome], [/^import$/, pageImport], [/^tables$/, pageTables], [/^t\/(\d+)$/, pageTable], [/^t\/(\d+)\/stats$/, pageStats],
  [/^stats$/, pageStatsPick], [/^cross(?:\/(.+))?$/, (main, pre) => window.SahlCrossPage.page(main, pre ? decodeURIComponent(pre) : null)], [/^clean$/, pageClean], [/^queries$/, pageQueries], [/^person$/, pagePerson], [/^person\/(.+)$/, pagePerson], [/^trash$/, pageTrash], [/^users$/, pageUsers], [/^audit$/, pageAudit], [/^account$/, pageAccount]];
const go = h => { if ((location.hash || '#/') === '#/' + h) render(); else location.hash = '#/' + h; };
window.addEventListener('hashchange', () => render());
document.addEventListener('click', e => {
  const l = e.target.closest('[data-lang]'); if (l) { setLang(l.dataset.lang, true); render(); return; }
  const lk = e.target.closest('a[href^="#/"]'); if (lk && lk.getAttribute('href') === (location.hash || '#/')) { e.preventDefault(); render(); return; }
  if (e.target.closest('[data-logout]')) api('POST', '/logout', {}).finally(() => { S.user = null; location.hash = '#/'; render(); });
});
// Combinaison en tâche de fond : barre de progression, puis un gros bouton « Télécharger » quand c'est prêt.
// kind: 'game' (Atelier) | 'flow' (Croiser) ; o: { title, icon, name(id), card(id), actions(result) → [{label, cls, run}], onDone(result) }
const JOB_T = {
  start: ['Préparation…', 'تحضير…'], read: ['Lecture des fichiers', 'قراءة الملفات'], readOne: ['Lecture de « {name} »', 'قراءة «{name}»'],
  card: ['Cartes du combo', 'بطاقات الكومبو'], cardOne: ['Carte {n} / {of} : {card}', 'البطاقة {n} / {of}: {card}'],
  join: ['Croisement', 'المقارنة'], joinOne: ['Croisement de {rows} lignes ({links} lien(s))', 'مقارنة {rows} سطر ({links} رابط)'],
  write: ['Fichier Excel', 'ملف إكسل'], writeOne: ['Écriture du fichier Excel ({rows} lignes)', 'كتابة ملف إكسل ({rows} سطر)'],
  table: ['Table', 'الجدول'], tableOne: ['Écriture dans la table ({rows} lignes)', 'الكتابة في الجدول ({rows} سطر)'],
  done: ['Prêt !', 'جاهز!'], ready: ['{rows} lignes · {cols} colonnes', '{rows} سطر · {cols} أعمدة'], appended: ['{rows} lignes ajoutées à « {t} » (total {total})', 'أضيف {rows} سطر إلى «{t}» (المجموع {total})'],
  dl: ['Télécharger', 'تنزيل'], again: ['Le fichier reste disponible 30 minutes.', 'يبقى الملف متاحاً 30 دقيقة.'], openT: ['Ouvrir la table', 'فتح الجدول'],
  hide: ['Continuer en arrière-plan', 'المتابعة في الخلفية'], close: ['Fermer', 'إغلاق'], failed: ['Ça n’a pas marché', 'لم تنجح العملية'],
  elapsed: ['Temps', 'الوقت'], skipped: ['Colonnes ignorées : {c}', 'أعمدة متجاهلة: {c}'], chipRun: ['Combinaison…', 'جارٍ الدمج…'], chipDone: ['Prêt · Télécharger', 'جاهز · تنزيل'],
};
const jt = (k, o) => JOB_T[k][LANG === 'ar' ? 1 : 0].replace(/\{(\w+)\}/g, (m, x) => (o && o[x] != null ? o[x] : m));
const fmtTime = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const fmtSize = b => (b > 1048576 ? (b / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(b / 1024)) + ' Ko');
function runJob(kind, body, o = {}) {
  return new Promise(resolve => {
    const st = { j: null, shown: 0, stageAt: Date.now(), stage: '', hidden: false, m: null, chip: null, fin: false };
    const names = o.name || (x => x), cardName = o.card || (x => x);
    const plan = [kind === 'game' ? 'card' : 'join', body.toTable || body.appendTo ? 'table' : 'write'];
    const stages = ['read', ...plan];
    const label = j => {
      const i = j.info || {};
      if (j.stage === 'read') return jt('readOne', { name: names(i.name || '') }) + (i.of > 1 ? ` (${i.n}/${i.of})` : '');
      if (j.stage === 'card') return jt('cardOne', { n: i.n, of: i.of, card: cardName(i.card) });
      if (j.stage === 'join') return jt('joinOne', { rows: N(i.rows || 0), links: i.links || 0 });
      if (j.stage === 'write') return jt('writeOne', { rows: N(i.rows || 0) });
      if (j.stage === 'table') return jt('tableOne', { rows: N(i.rows || 0) });
      return jt('start');
    };
    const pct = () => {
      const j = st.j; if (!j) return 0; if (j.done) return 100;
      // between two server updates the bar keeps moving toward the end of the current stage (never past it)
      const k = 1 - Math.exp(-(Date.now() - st.stageAt) / 4000);
      return Math.max(st.shown, Math.min(j.next - 1, j.pct + (j.next - j.pct) * k * 0.92));
    };
    const doneHTML = r => {
      const a = (o.actions ? o.actions(r) : []);
      return `<div class="job-done"><div class="job-ok">✅</div><div><b>${jt('done')}</b><small>${r.type === 'append' ? esc(jt('appended', { rows: N(r.rows), t: r.tableName || '', total: N(r.total) })) : esc(jt('ready', { rows: N(r.rows), cols: N(r.cols) }))}${r.size ? ' · ' + fmtSize(r.size) : ''}</small>
        ${r.skipped && r.skipped.length ? `<small>${esc(jt('skipped', { c: r.skipped.join(', ') }))}</small>` : ''}</div></div>
        <div class="job-acts">${r.type === 'file' ? `<a class="btn pri job-dl" href="/api/job/${encodeURIComponent(st.j.id)}/file" download="${esc(r.filename || '')}">⬇ ${jt('dl')}<small>${esc(r.filename || '')}</small></a>` : ''}
        ${r.type !== 'file' ? `<a class="btn pri job-dl" href="#/t/${r.table}" data-close>▦ ${jt('openT')}</a>` : ''}
        ${a.map((x, i) => `<button type="button" class="btn ${x.cls || ''}" data-act="${i}">${x.label}</button>`).join('')}</div>
        ${r.type === 'file' ? `<p class="job-note">${jt('again')}</p>` : ''}`;
    };
    const body2 = () => {
      const j = st.j || { stage: 'start', pct: 0 };
      if (j.error) return `<div class="job-err">⚠ <b>${jt('failed')}</b><span>${esc(errText(Object.assign(new Error(j.error), { payload: j.payload })))}</span></div>`;
      if (j.done) return doneHTML(j.result);
      const p = Math.round(pct()), cur = stages.indexOf(j.stage);
      return `<div class="job-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><div class="job-fill" style="width:${p}%"></div></div>
        <div class="job-row"><b class="job-pct">${p} %</b><span class="job-stage">${esc(label(j))}</span><span class="job-time">⏱ ${fmtTime(Date.now() - st.t0)}</span></div>
        <ol class="job-steps">${stages.map((s, i) => `<li class="${i < cur ? 'ok' : i === cur ? 'on' : ''}"><span>${i < cur ? '✓' : i + 1}</span>${jt(s)}</li>`).join('')}</ol>`;
    };
    const paintModal = () => {
      if (!st.m || st.hidden) return;
      const box = st.m.el.querySelector('.job-body'); if (!box) return;
      const j = st.j || {};
      const fs = j.done || j.error ? 'end' : 'run', foot = st.m.el.querySelector('.job-foot');
      if (foot.dataset.s !== fs) {
        foot.dataset.s = fs;
        foot.innerHTML = fs === 'end' ? `<button type="button" data-close>${jt('close')}</button>` : `<button type="button" id="jobhide">${jt('hide')}</button>`;
        const hb = foot.querySelector('#jobhide'); if (hb) hb.onclick = () => { st.hidden = true; st.m.close(); };
      }
      if ((j.done || j.error) && box.dataset.s === 'end') return;
      box.dataset.s = j.done || j.error ? 'end' : 'run';
      box.innerHTML = body2();
      if (j.done) st.m.el.querySelectorAll('[data-act]').forEach(b => { b.onclick = () => { const x = (o.actions(j.result) || [])[+b.dataset.act]; st.m.close(); x && x.run && x.run(j.result); }; });
    };
    const openModal = () => {
      st.hidden = false; removeChip();
      st.m = modal(`<div class="mhead"><h2>${o.icon || '⚙️'} ${esc(o.title || '')}</h2></div><div class="job-body"></div><div class="mfoot job-foot"></div>`);
      st.m.el.classList.add('job');
      st.m.onClose = () => { if (!st.j || (!st.j.done && !st.j.error)) { st.hidden = true; paintChip(); } else removeChip(); st.m = null; };
      paintModal();
    };
    const removeChip = () => { if (st.chip) { st.chip.remove(); st.chip = null; } };
    const paintChip = () => {
      if (!st.hidden) return;
      if (!st.chip) { st.chip = document.createElement('button'); st.chip.className = 'job-chip'; st.chip.onclick = () => { if ($('#modal').hidden) openModal(); }; document.body.appendChild(st.chip); }
      const j = st.j || {};
      st.chip.classList.toggle('ready', !!j.done); st.chip.classList.toggle('bad', !!j.error);
      st.chip.innerHTML = j.done ? `⬇ ${jt('chipDone')}` : j.error ? `⚠ ${jt('failed')}` : `<i style="--p:${Math.round(pct())}%"></i>${jt('chipRun')} ${Math.round(pct())} %`;
    };
    st.t0 = Date.now();
    openModal();
    const loop = setInterval(() => { st.shown = pct(); paintModal(); paintChip(); }, 250);
    const finish = () => {
      if (st.fin) return; st.fin = true; clearInterval(loop);
      if (st.hidden && st.j.done && $('#modal').hidden) openModal(); else { paintModal(); paintChip(); }
      if (st.j.done) { toast(jt('done'), 'good'); o.onDone && o.onDone(st.j.result); }
      resolve(st.j.done ? st.j.result : null);
    };
    (async () => {
      try {
        const first = await api('POST', '/job', { kind, ...body });
        const id = first.id; st.j = first; st.stageAt = Date.now();
        if (first.done || first.error) return finish();
        while (true) {
          await new Promise(r => setTimeout(r, 450));
          const j = await api('GET', '/job/' + encodeURIComponent(id));
          if (j.stage !== st.j.stage || j.pct !== st.j.pct) { st.stageAt = Date.now(); st.shown = Math.max(st.shown, j.pct); }
          st.j = j;
          if (j.done || j.error) return finish();
        }
      } catch (e) {
        st.j = { ...(st.j || {}), error: e.message, payload: e.payload || null };
        if (e.message === 'login') { clearInterval(loop); return resolve(null); }
        finish();
      }
    })();
  });
}
window.Sahl = {
  job: runJob, api, apiRaw, t, esc, N, icon, toast, fail, modal, confirmBox, promptBox, can, go, render,
  get user() { return S.user; }, LANG: () => LANG, I: () => I,
};

let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  setLang(LANG, false);
  const app = $('#app'); $('#modal').hidden = true;
  if (!S.user) return pageAuth(app);
  const h = (location.hash || '').replace(/^#\/?/, '');
  app.innerHTML = shell(h);
  const main = $('#main');
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) { try { await fn(main, ...m.slice(1)); } catch (e) { if (seq === renderSeq) { fail(e); if (!main.innerHTML.trim()) main.innerHTML = `<div class="err">${esc(errText(e))}</div>`; } } return; }
  }
  go('');
}

/* ================= login / setup ================= */
function pageAuth(app) {
  const setup = S.setup;
  app.innerHTML = `<div class="auth"><form class="card" id="af" autocomplete="on">
    <div class="row" style="justify-content:space-between;align-items:center"><div class="logo">${t('app')}</div>
    <div class="langsw"><button type="button" data-lang="fr" class="${LANG === 'fr' ? 'on' : ''}">FR</button><button type="button" data-lang="ar" class="${LANG === 'ar' ? 'on' : ''}">ع</button></div></div>
    <p class="mute" style="margin:0">${t('tagline')}</p>
    <h2 style="margin:6px 0 0">${setup ? t('setup_title') : t('login_title')}</h2>
    ${setup ? `<label>${t('fullname')}<input type="text" id="fn" required autocomplete="name"></label>` : ''}
    <label>${t('username')}<input type="text" id="un" required autocomplete="username" autocapitalize="none"></label>
    <label>${t('password')}<input type="password" id="pw" required autocomplete="${setup ? 'new-password' : 'current-password'}"></label>
    ${setup ? `<div class="small mute">${t('pass_rule')}</div>` : ''}
    <div id="aerr"></div>
    <button class="pri big">${setup ? t('setup_btn') : t('login_btn')}</button></form></div>`;
  $('#af').onsubmit = async e => {
    e.preventDefault(); $('#aerr').innerHTML = '';
    try {
      const body = { username: $('#un').value.trim(), password: $('#pw').value };
      if (setup) body.name = $('#fn').value.trim();
      const r = await api('POST', setup ? '/setup' : '/login', body);
      S.user = r.user; S.setup = false; if (r.user.lang) setLang(r.user.lang, false); render();
    } catch (err) { $('#aerr').innerHTML = `<div class="err">${esc(errText(err))}</div>`; }
  };
}

/* ================= home ================= */
function tableCards(list) {
  if (!list.length) return `<div class="card empty">${t('no_tables')}<div style="margin-top:12px">${can('agent') ? `<a class="btn pri" href="#/import">${icon('upload')}${t('act_import')}</a>` : ''}</div></div>`;
  return `<div class="grid">${list.map(x => `<div class="card tcard"><h3>${esc(x.name)}</h3>
    <div class="meta"><span class="num">${N(x.rows)}</span> ${t('rows')} · ${x.cols.length ?? x.cols} ${t('columns')}<br>${t('updated')} ${D(x.updated_at)}</div>
    <div>${(x.key_c || x.hasKey) ? '<span class="pill">NIN ✓</span>' : `<span class="pill warn">${t('nin_col')} ?</span>`}</div>
    <div class="row"><a class="btn pri" href="#/t/${x.id}">${icon('table')}${t('open')}</a><a class="btn" href="#/t/${x.id}/stats">${icon('chart')}${t('stats')}</a></div></div>`).join('')}</div>`;
}
async function pageHome(el) {
  const o = await api('GET', '/overview');
  const acts = [['import', 'upload', 'act_import', 'agent'], ['tables', 'table', 'act_tables'], ['cross', 'cross', 'act_cross'], ['clean', 'clean', 'act_clean', 'agent'], ['stats', 'chart', 'act_stats'], ['queries', 'bookmark', 'act_queries']];
  el.innerHTML = `<h1>${t('hello', { name: esc(S.user.name) })}</h1><p class="mute">${t('home_sub')}</p>
    <div class="card stack" style="margin:16px 0"><b>${t('person_title')}</b>
      <div class="row"><input id="pq" type="text" placeholder="${t('person_ph')}" style="flex:1" autocomplete="off"><button class="pri" id="pb">${icon('person')}${t('search')}</button></div>
      <div class="small mute">${t('person_sub')}</div></div>
    ${can('admin') ? '<div id="bks"></div>' : ''}
    <div class="acts">${acts.filter(a => !a[3] || can(a[3])).map(([h, ic, k]) => `<a class="act" href="#/${h}"><div class="ic">${icon(ic)}</div><div><b>${t(k)}</b><span>${t(k + '_d')}</span></div></a>`).join('')}</div>
    <div class="kpis"><div class="kpi"><b>${N(o.tables.length)}</b><span>${t('kpi_tables')}</span></div><div class="kpi"><b>${N(o.totalRows)}</b><span>${t('kpi_rows')}</span></div><div class="kpi"><b>${N(o.queries)}</b><span>${t('kpi_queries')}</span></div></div>
    <h2>${t('tables')}</h2>${tableCards(o.tables.slice(0, 6).map(x => ({ ...x, cols: { length: x.cols } })))}
    ${o.recent.length ? `<h2>${t('recent')}</h2><div class="card"><div class="scroll" style="border:0;max-height:none"><table><tbody>${o.recent.map(r => `<tr><td class="num">${D(r.ts)}</td><td>${esc(r.username)}</td><td>${esc(t('a_' + r.action))}</td><td class="mute">${esc(r.detail)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  const goP = () => { const v = $('#pq').value.trim(); if (v) go('person/' + encodeURIComponent(v)); };
  $('#pb').onclick = goP;
  $('#pq').onkeydown = e => { if (e.key === 'Enter') goP(); };
  if (can('admin')) api('GET', '/backup').then(b => {
    const l = b.last, old = !l || Date.now() - l.at > 48 * 3600e3;
    $('#bks').innerHTML = `<div class="insight${old ? ' warnbox' : ''}">${icon(old ? 'alert' : 'check')}<div>${l ? esc(t('backup_last', { d: D(l.at), f: l.file })) : t('backup_none')} <button class="ghost" id="bkgo">${t('backup_now')}</button></div></div>`;
    const g = $('#bkgo'); if (g) g.onclick = async () => { try { const r = await api('POST', '/backup', {}); toast(t('backup_done', { f: r.file }), 'good'); render(); } catch (e) { fail(e); } };
  }).catch(() => { /* admin only */ });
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
const guessKey = cols => { let i = cols.findIndex(c => /^\s*nin\s*$/i.test(c)); if (i < 0) i = cols.findIndex(c => /\bnin\b|nni|identifiant|national|التعريف/i.test(c)); return Math.max(0, i); };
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
      <div class="row"><label>${t('imp_sheet')}<select id="sh">${sheets.map((s, i) => `<option value="${i}">${esc(s.name)} (${t('imp_approx', { n: N(s.approxRows) })})</option>`).join('')}</select></label>
      <label>${t('imp_key')}<select id="ky"></select></label></div>
      <label>${t('imp_mode')}</label>
      <div class="radio"><label><input type="radio" name="md" value="new" checked> ${t('imp_new')}</label>
      ${S.tables.length ? `<label><input type="radio" name="md" value="append"> ${t('imp_append')}</label><label><input type="radio" name="md" value="replace"> ${t('imp_replace')}</label>` : ''}</div>
      <div class="row"><label id="nmL">${t('imp_name')}<input type="text" id="nm" value="${esc(base)}"></label>
      <label id="tgL" hidden>${t('imp_target')}<select id="tg">${S.tables.map(x => `<option value="${x.id}">${esc(x.name)} (${N(x.rows)} ${t('rows')})</option>`).join('')}</select></label></div>
      <div><b>${t('imp_preview')}</b><div class="scroll" id="pv" style="margin-top:8px;max-height:320px"></div></div>
      <div class="row"><button class="pri big" id="go">${icon('upload')}${t('imp_go')}</button></div></div>`;
    const drawSheet = () => {
      const s = sheets[$('#sh').value]; const head = s.preview[0] || [];
      $('#ky').innerHTML = head.map((h, i) => `<option value="${i}">${esc(h || 'Colonne ' + (i + 1))}</option>`).join(''); $('#ky').value = guessKey(head.map(String));
      $('#pv').innerHTML = `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.preview.slice(1, 9).map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    };
    drawSheet(); $('#sh').onchange = drawSheet;
    $$('input[name=md]').forEach(r => r.onchange = () => { const md = $('input[name=md]:checked').value; $('#nmL').hidden = md !== 'new'; $('#tgL').hidden = md === 'new'; $('#ky').closest('label').hidden = md !== 'new'; });
    const send = async (map) => {
      const md = $('input[name=md]:checked').value; const s = sheets[$('#sh').value];
      const body = { job, sheet: s.name, name: $('#nm').value.trim() || base, keyIdx: Number($('#ky').value), mode: md, target: Number($('#tg').value) };
      if (Array.isArray(map)) body.map = map;
      await api('POST', '/import/commit', body);
      el.querySelector('.steps').outerHTML = steps(2);
      let j;
      do { await sleep(400); j = await api('GET', '/jobs/' + job); iz.innerHTML = progress(t('imp_saving'), j.progress || 0, `${N(j.rows || 0)} / ~${N(s.approxRows)} ${t('rows')}`); } while (j.status === 'importing');
      if (j.status === 'error') throw new Error(j.error);
      iz.innerHTML = `<div class="ok">${icon('check')} ${t('imp_done', { n: N(j.rows) })}</div><div class="row" style="margin-top:14px"><a class="btn pri big" href="#/t/${j.tableId}">${icon('table')}${t('open')}</a><a class="btn big" href="#/t/${j.tableId}/stats">${icon('chart')}${t('stats')}</a><a class="btn big" href="#/import" id="again">${t('imp_another')}</a></div>`;
      $('#again').onclick = e => { e.preventDefault(); render(); };
    };
    $('#go').onclick = async () => {
      const md = $('input[name=md]:checked').value;
      if (md === 'replace' && !(await confirmBox(t('imp_replace') + ' : ' + $('#tg').selectedOptions[0].textContent + ' ?', true))) return;
      try { await send(); }
      catch (e) {
        // unknown columns: nothing was written, ask where each column goes and retry once
        if (e.payload && e.payload.error === 'columns_mismatch') {
          askMapping(e.payload, map => send(map).catch(fail));
          return;
        }
        fail(e);
      }
    };
  }
}

/* ================= filters ================= */
const OPS = { text: ['contains', 'equals', 'not_contains', 'starts', 'not_equals', 'in', 'empty', 'not_empty', 'duplicate'],
  number: ['equals', 'gt', 'lt', 'between', 'empty', 'not_empty'],
  date: ['age_gt', 'age_lt', 'age_between', 'date_after', 'date_before', 'equals', 'empty', 'not_empty'],
  nin: ['equals', 'contains', 'in', 'nin_invalid', 'nin_valid', 'duplicate', 'empty', 'not_empty'] };
const NOVAL = new Set(['empty', 'not_empty', 'nin_invalid', 'nin_valid', 'duplicate']), TWO = new Set(['between', 'age_between']);
function filterUI(el, m, spec, onChange) {
  const kind = c => c.c === m.key_c ? 'nin' : (c.type || 'text');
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
    const f = spec.filters[+i]; if (['nin', 'number'].includes(kind(colOf(f.c))) || String(f.op).startsWith('age')) return;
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
  let offset = 0; const LIM = 100;
  el.innerHTML = `<div class="row" style="align-items:center"><div><h1>${esc(m.name)}</h1><div class="mute" id="sub"></div></div>
    <div class="row right"><a class="btn" href="#/t/${id}/stats">${icon('chart')}${t('stats')}</a>${can('agent') ? `<button id="bCols">${icon('table')}${t('settings')}</button>` : ''}</div></div>
    ${m.key_c ? '' : `<div class="note" style="margin-top:12px">${t('err_no_nin_column')}</div>`}
    <div class="toolbar"><div class="search">${icon('search')}<input type="text" id="q" placeholder="${t('search_ph')}" value="${esc(spec.q)}"></div></div>
    <div id="flt"></div>
    <div class="toolbar"><b id="cnt"></b><span class="right row">${can('agent') ? `<button id="bAdd">${icon('plus')}${t('add_row').replace('+ ', '')}</button><button id="bDel" class="danger" hidden>${t('delete_shown')}</button>` : ''}
      <button id="bSave">${icon('bookmark')}${t('save_search')}</button><button id="bPrn">${icon('log')}${t('print')}</button><button class="pri" id="bExp">${icon('download')}${t('export')}</button></span></div>
    <div id="grid"></div><p class="small mute" style="margin-top:10px">${t('sample_note')} ${can('agent') ? t('click_to_edit') : t('read_only')}</p>`;
  const sub = () => { $('#sub').textContent = `${N(m.rows)} ${t('rows')} · ${m.cols.length} ${t('columns')}${m.source ? ' · ' + m.source : ''}`; };
  sub();
  const cols = () => m.cols.map(c => ({ k: c.c, name: c.name }));
  async function load() {
    const r = await api('POST', `/tables/${id}/query`, { spec, offset, limit: LIM });
    const filtered = !!(spec.q || spec.filters.length);
    $('#cnt').textContent = filtered ? t('results', { n: N(r.total), t: N(m.rows) }) : `${N(r.total)} ${t('rows')}`;
    const bd = $('#bDel'); if (bd) bd.hidden = !filtered || !r.total;
    grid($('#grid'), { cols: cols(), rows: r.rows, total: r.total, offset, limit: LIM, sort: spec.sort, ninKey: m.key_c,
      onSort: s => { spec.sort = s; offset = 0; load().catch(fail); }, onPage: o => { offset = o; load().catch(fail); },
      onRow: row => rowModal(m, row, async () => { m = await api('GET', '/tables/' + id); sub(); load().catch(fail); }) });
  }
  filterUI($('#flt'), m, spec, () => { offset = 0; load().catch(fail); });
  $('#q').oninput = debounce(e => { spec.q = e.target.value; offset = 0; load().catch(fail); }, 350);
  $('#bExp').onclick = () => exportModal({ kind: 'table', id: Number(id), spec }, cols(), m.name);
  $('#bPrn').onclick = () => window.open(`print/${Number(id)}?lang=${LANG}&spec=${encodeURIComponent(JSON.stringify(spec))}`, '_blank');
  $('#bSave').onclick = async () => { const n = await promptBox(t('save_search'), t('query_name'), ''); if (!n) return; try { await api('POST', '/queries', { name: n, kind: 'filter', spec: { table: Number(id), ...spec } }); toast(t('query_saved'), 'good'); } catch (e) { fail(e); } };
  if ($('#bAdd')) $('#bAdd').onclick = () => rowModal(m, null, async () => { m = await api('GET', '/tables/' + id); sub(); load().catch(fail); });
  if ($('#bDel')) $('#bDel').onclick = async () => {
    try {
      const p = await api('POST', `/tables/${id}/delete-rows`, { spec });
      if (!(await confirmBox(t('confirm_delete_rows', { n: N(p.preview) }), true))) return;
      const r = await api('POST', `/tables/${id}/delete-rows`, { spec, expect: p.preview });
      toast(t('rows_deleted', { n: N(r.deleted) }), 'good'); m = await api('GET', '/tables/' + id); sub(); offset = 0; load().catch(fail);
    } catch (e) { fail(e); }
  };
  if ($('#bCols')) $('#bCols').onclick = () => colsModal(m, async nm => { if (!nm) return go('tables'); m = nm; render(); });
  await load();
}
function rowModal(m, row, onDone) {
  const isNew = !row, ro = !can('agent');
  const md = modal(`<div class="mhead"><h2>${isNew ? t('new_row') : t('edit_row')}</h2><button class="ghost" data-close aria-label="${t('close')}">${icon('x')}</button></div>
    <form id="rf" class="stack">${m.cols.map(c => `<label>${esc(c.name)}${c.c === m.key_c ? ' <span class="pill">NIN</span>' : ''}<input type="text" name="${c.c}" value="${esc(row ? row[c.c] : '')}"${ro ? ' readonly' : ''}${c.type === 'date' ? ' placeholder="jj/mm/aaaa"' : ''}></label>`).join('')}
    <div class="mfoot">${!isNew && !ro ? `<button type="button" class="danger" id="rDel" style="margin-inline-end:auto">${t('delete')}</button>` : ''}<button type="button" data-close>${ro ? t('close') : t('cancel')}</button>${ro ? '' : `<button class="pri">${t('save')}</button>`}</div></form>`);
  $('#rf', md.el).onsubmit = async e => {
    e.preventDefault(); if (ro) return;
    const values = Object.fromEntries(m.cols.map(c => [c.c, $(`[name="${c.c}"]`, md.el).value]));
    try { if (isNew) await api('POST', `/tables/${m.id}/rows`, { values }); else await api('PUT', `/tables/${m.id}/rows/${row._id}`, { values }); md.close(); toast(t('row_saved'), 'good'); onDone(); } catch (err) { fail(err); }
  };
  const del = $('#rDel', md.el);
  if (del) del.onclick = async () => { md.close(); if (!(await confirmBox(t('confirm_delete_row'), true))) return; try { await api('DELETE', `/tables/${m.id}/rows/${row._id}`); toast(t('row_deleted'), 'good'); onDone(); } catch (e) { fail(e); } };
}
function colsModal(m, onDone) {
  const md = modal(`<div class="mhead"><h2>${t('settings')}</h2><button class="ghost" data-close>${icon('x')}</button></div>
    <label>${t('table_name')}<input type="text" id="tn" value="${esc(m.name)}"></label>
    <label>${t('nin_col')}<select id="tk"><option value="">${t('none')}</option>${m.cols.map(c => `<option value="${c.c}"${c.c === m.key_c ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <div class="scroll" style="max-height:340px"><table><thead><tr><th>${t('col_name')}</th><th>${t('col_type')}</th></tr></thead><tbody>${m.cols.map(c => `<tr><td><input type="text" data-cn="${c.c}" value="${esc(c.name)}"></td><td><select data-ct="${c.c}">${['text', 'number', 'date'].map(x => `<option value="${x}"${c.type === x ? ' selected' : ''}>${t('t_' + x)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>
    <div class="mfoot">${can('admin') ? `<button class="danger" id="td" style="margin-inline-end:auto">${t('delete_table')}</button>` : ''}<button data-close>${t('cancel')}</button><button class="pri" id="ts">${t('save')}</button></div>`, true);
  $('#ts', md.el).onclick = async () => {
    try {
      const nm = await api('PUT', `/tables/${m.id}`, { name: $('#tn', md.el).value.trim(), key_c: $('#tk', md.el).value || null, cols: m.cols.map(c => ({ c: c.c, name: $(`[data-cn="${c.c}"]`, md.el).value.trim(), type: $(`[data-ct="${c.c}"]`, md.el).value })) });
      md.close(); toast(t('saved'), 'good'); onDone(nm);
    } catch (e) { fail(e); }
  };
  const td = $('#td', md.el);
  if (td) td.onclick = async () => { md.close(); if (!(await confirmBox(t('confirm_delete_table', { name: m.name }), true))) return; try { await api('DELETE', `/tables/${m.id}`); onDone(null); } catch (e) { fail(e); } };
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
    <h2>${t('ins_cols')}</h2><div class="grid">${d.columns.map(p => { const fp = d.rows ? Math.round(p.filled / d.rows * 100) : 0; return `<div class="card colcard"><h3>${esc(p.name)}${p.c === m.key_c ? ' <span class="pill">NIN</span>' : ''}</h3>
      <div class="small mute">${t('t_' + p.type)} · ${t('filled', { p: fp })} · ${t('distinct', { n: N(p.distinct) })}</div><div class="fillbar"><i class="${fp < 80 ? 'low' : ''}" style="width:${fp}%"></i></div>
      ${p.type === 'number' && p.min != null ? `<div class="small">min ${N(p.min)} · max ${N(p.max)} · moy. ${N(Math.round(p.avg))}</div>` : ''}
      ${p.type === 'date' && p.min ? `<div class="small">${p.min.slice(6, 8)}/${p.min.slice(4, 6)}/${p.min.slice(0, 4)} → ${p.max.slice(6, 8)}/${p.max.slice(4, 6)}/${p.max.slice(0, 4)}</div>` : ''}
      ${p.c !== m.key_c && p.distinct < d.rows * 0.9 ? bars(p.top.slice(0, 5).map(x => ({ k: x.v, n: x.n })), p.filled) : ''}</div>`; }).join('')}</div>`;
  el.onclick = async e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    const a = d.findings[+b.dataset.f].action;
    if (a.filters) { S.pending = { table: Number(id), spec: { q: '', match: 'all', filters: a.filters, sort: a.sort || null } }; return go('t/' + id); }
    if (a.clean) { S.pendingClean = { table: Number(id), op: a.clean, c: a.c }; return go('clean'); }
    const ex = $('#extra'); ex.innerHTML = `<p class="mute">${t('loading')}</p>`; ex.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      if (a.view === 'suspects') {
        const r = await api('GET', `/tables/${id}/suspects`);
        ex.innerHTML = `<h2>${t('suspects_title')}</h2><p class="mute">${t('suspects_d')}</p><div id="sg"></div>`;
        grid($('#sg'), { cols: m.cols.map(c => ({ k: c.c, name: c.name })), rows: r.rows, total: r.rows.length, offset: 0, limit: r.rows.length || 1, ninKey: m.key_c, onRow: can('agent') ? row => rowModal(m, row, () => render()) : null });
      } else if (a.view === 'near_nin') {
        const pairs = d.nearNin || [];
        ex.innerHTML = `<h2>${t('near_nin_title')}</h2><p class="mute">${t('near_nin_d')}</p><div class="card"><div class="scroll"><table><thead><tr><th>NIN</th><th>NIN</th><th>${t('reason')}</th></tr></thead><tbody>${pairs.map(p => `<tr><td class="num">${esc(p.a)}</td><td class="num">${esc(p.b)}</td><td class="mute">${p.swapped ? t('near_nin_swap') : t('near_nin_digit')}</td></tr>`).join('')}</tbody></table></div></div>`;
      } else if (a.view === 'regyear') {
        const rows = d.regBad || [];
        ex.innerHTML = `<h2>${t('regyear_title')}</h2><p class="mute">${t('regyear_d')}</p><div class="card"><div class="scroll"><table><thead><tr><th>NIN</th><th>${t('reg')}</th><th>${t('birth_year')}</th></tr></thead><tbody>${rows.map(r => `<tr><td class="num">${esc(r.nin)}</td><td class="num">${esc(r.reg)}</td><td class="num">${esc(r.birth)}</td></tr>`).join('')}</tbody></table></div></div>`;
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
  const ok = S.tables.filter(x => x.key_c);
  el.innerHTML = `<h1>${t('cross_title')}</h1><p class="mute">${t('cross_sub')}</p>`;
  if (ok.length < 2) { el.innerHTML += `<div class="note">${t('need_two')}</div>`; return; }
  const pc = S.pendingCross; S.pendingCross = null;
  ok.sort((x, y) => y.rows - x.rows);
  const opt = sel => ok.map(x => `<option value="${x.id}"${x.id === sel ? ' selected' : ''}>${esc(x.name)} (${N(x.rows)})</option>`).join('');
  el.innerHTML += `<div class="card row" style="margin-top:14px"><label>${t('table_a')}<select id="ca">${opt(pc ? pc.a : ok[0].id)}</select></label><label>${t('table_b')}<select id="cb">${opt(pc ? pc.b : ok[1].id)}</select></label><button class="pri big" id="cg">${icon('cross')}${t('cross_go')}</button></div><div id="cr"></div>`;
  let st = null, cur = { cols: [] }; const LIM = 100;
  const run = () => { st = { a: Number($('#ca').value), b: Number($('#cb').value), mode: 'both', spec: { q: '', filters: [], sort: null }, offset: 0 }; draw(true).catch(fail); };
  $('#cg').onclick = run;
  async function draw(full) {
    const r = await api('POST', '/cross', { a: st.a, b: st.b, mode: st.mode, spec: st.spec, offset: st.offset, limit: LIM });
    const [na, nb] = r.names, c = r.counts, tot = c.onlyA + c.both + c.onlyB || 1;
    const seg = (mode, n, label, color) => `<button class="seg${st.mode === mode ? ' on' : ''}" data-m="${mode}" style="flex:${Math.max(.12, n / tot)};background:${color}"><b>${N(n)}</b><span>${esc(label)}</span></button>`;
    const side = st.mode === 'onlyB' ? 'b_' : 'a_';
    if (full || !$('#cbar')) {
      $('#cr').innerHTML = `<div class="bar" id="cbar"></div><div class="chips" id="cchips"></div><div id="cins" style="margin-top:12px"></div>
        <div class="toolbar"><div class="search">${icon('search')}<input type="text" id="cq" placeholder="${t('search_ph')}"></div></div>
        <div class="toolbar"><b id="ccnt"></b><span class="right row"><button id="csq">${icon('bookmark')}${t('save_search')}</button>${can('agent') ? `<button id="cst">${icon('table')}${t('save_as_table')}</button>` : ''}<button class="pri" id="cex">${icon('download')}${t('export')}</button></span></div><div id="cgr"></div>`;
      $('#cq').oninput = debounce(e => { st.spec.q = e.target.value; st.offset = 0; draw().catch(fail); }, 350);
      $('#cr').addEventListener('click', e => { const s = e.target.closest('[data-m]'); if (s) { st.mode = s.dataset.m; st.offset = 0; st.spec.sort = null; draw().catch(fail); } });
      $('#cex').onclick = () => exportModal({ kind: 'cross', a: st.a, b: st.b, mode: st.mode, spec: srvSpec() }, cur.cols, `${na} x ${nb}`);
      $('#csq').onclick = async () => { const n = await promptBox(t('save_search'), t('query_name'), `${na} × ${nb}`); if (!n) return; try { await api('POST', '/queries', { name: n, kind: 'cross', spec: { a: st.a, b: st.b, mode: st.mode, spec: st.spec } }); toast(t('query_saved'), 'good'); } catch (e) { fail(e); } };
      if ($('#cst')) $('#cst').onclick = async () => { const n = await promptBox(t('save_as_table'), t('table_name'), `${na} × ${nb}`); if (!n) return; try { const x = await api('POST', '/cross/save', { a: st.a, b: st.b, mode: st.mode, spec: srvSpec(), name: n }); toast(t('saved_table', { n: N(x.rows) }), 'good'); } catch (e) { fail(e); } };
    }
    $('#cbar').innerHTML = seg('onlyA', c.onlyA, t('only_in', { name: na }), 'var(--a)') + seg('both', c.both, t('in_both'), 'var(--good)') + seg('onlyB', c.onlyB, t('only_in', { name: nb }), 'var(--b)');
    $('#cchips').innerHTML = `<button class="chip${st.mode === 'conflicts' ? ' on' : ''}" data-m="conflicts">${icon('alert')}${t('conflicts')} · ${N(c.conflicts)}</button>`;
    $('#cins').innerHTML = `<div class="insight">${icon('bulb')}<div>${t('cross_insight', { p: Math.round(c.both / Math.max(1, c.both + c.onlyA) * 100), a: esc(na), b: esc(nb) })}
      ${r.emptyNin[0] ? '<br>' + t('no_nin_warn', { a: esc(na), n: N(r.emptyNin[0]) }) : ''}${r.emptyNin[1] ? '<br>' + t('no_nin_warn', { a: esc(nb), n: N(r.emptyNin[1]) }) : ''}
      ${st.mode === 'conflicts' || st.mode === 'both' ? `<br><span class="small">${r.pairs.length ? t('compared', { list: r.pairs.map(esc).join(', ') }) : ''}</span>` : ''}</div></div>
      ${st.mode === 'conflicts' ? `<p class="mute" style="margin-top:8px">${t('conflicts_d')}</p>` : ''}`;
    $('#ccnt').textContent = `${N(r.total)} ${t('rows')}`;
    cur = { cols: r.cols.map(x => ({ k: x.k, name: x.name })) };
    grid($('#cgr'), { cols: cur.cols, rows: r.rows, total: r.total, offset: st.offset, limit: LIM, sort: st.spec.sort ? { c: side + st.spec.sort.c, dir: st.spec.sort.dir } : null, ninKey: 'nin',
      onSort: s => { st.spec.sort = s && s.c.startsWith(side) ? { c: s.c.slice(2), dir: s.dir } : null; st.offset = 0; draw().catch(fail); },
      onPage: o => { st.offset = o; draw().catch(fail); } });
  }
  const srvSpec = () => st.spec;
  if (pc) { st = { a: pc.a, b: pc.b, mode: pc.mode || 'both', spec: { q: '', filters: [], sort: null, ...(pc.spec || {}) }, offset: 0 }; await draw(true); }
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
  const us = await api('GET', '/users');
  el.innerHTML = `<div class="row" style="align-items:center;margin-bottom:14px"><h1>${t('users')}</h1><button class="pri right" id="ua">${icon('plus')}${t('u_add')}</button></div>
    <div class="scroll"><table><thead><tr><th>${t('fullname')}</th><th>${t('username')}</th><th>${t('role')}</th><th title="${t('quota_hint')}">${t('quota_col')}</th><th></th><th></th></tr></thead><tbody>${us.map(u => `<tr>
    <td>${esc(u.name)}</td><td>${esc(u.username)}</td><td><select data-role="${u.id}" style="width:auto">${['admin', 'agent', 'lecteur'].map(r => `<option value="${r}"${u.role === r ? ' selected' : ''}>${t('r_' + r)}</option>`).join('')}</select></td>
    <td><input type="number" min="0" step="1000" value="${u.max_rows || 0}" data-quota="${u.id}" style="width:100px" title="${t('quota_hint')}"></td>
    <td>${u.locked_until > Date.now() ? `<span class="pill bad">${t('locked')}</span>` : u.active ? `<span class="pill">${t('active')}</span>` : `<span class="pill grey">${t('disabled')}</span>`}</td>
    <td class="row" style="flex-wrap:nowrap">${u.locked_until > Date.now() ? `<button data-unlock="${u.id}">${t('unlock')}</button>` : ''}<button data-pass="${u.id}">${t('reset_pass')}</button><button data-act="${u.id}" data-v="${u.active ? 0 : 1}" class="${u.active ? 'danger' : ''}">${u.active ? t('disable') : t('enable')}</button></td></tr>`).join('')}</tbody></table></div>
    <div class="card small mute" style="margin-top:14px">${['admin', 'agent', 'lecteur'].map(r => `<b>${t('r_' + r)}</b> : ${t('r_' + r + '_d')}`).join('<br>')}</div>`;
  const upd = async (id, body) => { try { await api('PUT', '/users/' + id, body); toast(t('user_saved'), 'good'); render(); } catch (e) { fail(e); render(); } };
  el.onchange = e => {
    const r = e.target.closest('[data-role]'); if (r) upd(r.dataset.role, { role: r.value });
    const q = e.target.closest('[data-quota]'); if (q) upd(q.dataset.quota, { maxRows: Number(q.value) || 0 });
  };
  el.onclick = async e => {
    const a = e.target.closest('[data-act]'), p = e.target.closest('[data-pass]'), u = e.target.closest('[data-unlock]');
    if (a) upd(a.dataset.act, { active: Number(a.dataset.v) });
    if (u) upd(u.dataset.unlock, { unlock: 1 });
    if (p) { const v = await promptBox(t('reset_pass'), t('pass_rule'), ''); if (v) upd(p.dataset.pass, { password: v }); }
    if (e.target.closest('#ua')) {
      const md = modal(`<div class="mhead"><h2>${t('u_add')}</h2><button class="ghost" data-close>${icon('x')}</button></div><form id="uf" class="stack">
        <label>${t('fullname')}<input type="text" id="un2" required></label><label>${t('username')}<input type="text" id="uu" required autocapitalize="none"></label>
        <label>${t('password')}<input type="text" id="up" required></label><div class="small mute">${t('pass_rule')}</div>
        <label>${t('quota_col')}<input type="number" min="0" step="1000" id="uq" value="0"><span class="small mute">${t('quota_hint')}</span></label>
        <label>${t('role')}</label><div class="radio">${['agent', 'lecteur', 'admin'].map((r, i) => `<label><input type="radio" name="ur" value="${r}"${i ? '' : ' checked'}><span><b>${t('r_' + r)}</b><br><span class="small mute">${t('r_' + r + '_d')}</span></span></label>`).join('')}</div>
        <div class="mfoot"><button type="button" data-close>${t('cancel')}</button><button class="pri">${t('save')}</button></div></form>`);
      $('#uf', md.el).onsubmit = async ev => { ev.preventDefault(); try { await api('POST', '/users', { name: $('#un2', md.el).value.trim(), username: $('#uu', md.el).value.trim(), password: $('#up', md.el).value, role: $('input[name=ur]:checked', md.el).value, maxRows: Number($('#uq', md.el).value) || 0 }); md.close(); toast(t('user_saved'), 'good'); render(); } catch (err) { fail(err); } };
    }
  };
}
async function pageAudit(el) {
  if (!can('admin')) return go('');
  let off = 0; const LIM = 100;
  el.innerHTML = `<h1>${t('audit')}</h1><div class="row" style="margin-top:10px"><button id="ap">${icon('trash')}${t('prune_journal')}</button></div><div id="ag" style="margin-top:14px"></div>`;
  $('#ap').onclick = async () => { if (!(await confirmBox(t('prune_journal_q'), true))) return; try { const r = await api('POST', '/audit/prune', { olderThanDays: 365 }); toast(t('pruned_n', { n: r.pruned }), 'good'); load(); } catch (e) { fail(e); } };
  const load = async () => {
    const r = await api('GET', `/audit?limit=${LIM}&offset=${off}`);
    grid($('#ag'), { cols: [{ k: 'when', name: t('when') }, { k: 'username', name: t('who') }, { k: 'what', name: t('what') }, { k: 'detail', name: t('detail') }],
      rows: r.rows.map(x => ({ ...x, when: D(x.ts), what: t('a_' + x.action) })), total: r.total, offset: off, limit: LIM, onPage: o => { off = o; load().catch(fail); } });
  };
  await load();
}
async function pageAccount(el) {
  let ss = []; try { ss = await api('GET', '/sessions'); } catch (e) { /* older server */ }
  el.innerHTML = `<h1>${t('account')}</h1><div class="grid" style="margin-top:14px"><form class="card stack" id="f1"><label>${t('fullname')}<input type="text" id="an" value="${esc(S.user.name)}"></label>
    <label>${t('language')}</label><div class="radio"><label><input type="radio" name="al" value="fr"${LANG === 'fr' ? ' checked' : ''}> Français</label><label><input type="radio" name="al" value="ar"${LANG === 'ar' ? ' checked' : ''}> العربية</label></div>
    <button class="pri">${t('save')}</button></form>
    <form class="card stack" id="f2"><h3>${t('change_pass')}</h3><label>${t('old_pass')}<input type="password" id="op" autocomplete="current-password" required></label><label>${t('new_pass')}<input type="password" id="np" autocomplete="new-password" required></label><div class="small mute">${t('pass_rule')}</div><button class="pri">${t('save')}</button></form>
    <div class="card stack"><h3>${t('sessions')}</h3>${ss.length ? ss.map(s => `<div class="row small" style="align-items:center"><b class="num">${D(s.created)}</b><span class="mute">${esc(s.user || '')}</span><span class="mute">${esc((s.ip || '').slice(0, 18))}</span>${s.mine ? `<span class="pill">${t('this_session')}</span>` : ''}</div>`).join('') : `<p class="mute">${t('loading')}</p>`}
      <button id="sa">${t('logout_others')}</button></div></div>`;
  $('#f1').onsubmit = async e => { e.preventDefault(); try { const l = $('input[name=al]:checked').value; const r = await api('PUT', '/me', { name: $('#an').value.trim(), lang: l }); S.user = r.user; setLang(l, false); toast(t('saved'), 'good'); render(); } catch (err) { fail(err); } };
  $('#f2').onsubmit = async e => { e.preventDefault(); try { await api('PUT', '/me', { oldPassword: $('#op').value, newPassword: $('#np').value }); toast(t('saved'), 'good'); e.target.reset(); } catch (err) { fail(err); } };
  const sa = $('#sa'); if (sa) sa.onclick = async () => { if (!(await confirmBox(t('logout_others') + ' ?', true))) return; try { const r = await api('DELETE', '/sessions'); toast(t('saved'), 'good'); render(); } catch (err) { fail(err); } };
}

/* ================= personne & corbeille ================= */
async function pagePerson(el, q) {
  q = q ? decodeURIComponent(q) : '';
  el.innerHTML = `<h1>${t('person_title')}</h1><p class="mute">${t('person_sub')}</p>
    <div class="card row" style="margin:12px 0"><input id="pq" type="text" value="${esc(q)}" placeholder="${t('person_ph')}" style="flex:1" autocomplete="off"><button class="pri" id="pb">${icon('person')}${t('search')}</button></div><div id="pr"></div>`;
  const run = async () => {
    const v = $('#pq').value.trim(); if (!v) return;
    const pr = $('#pr'); pr.innerHTML = `<p class="mute">${t('loading')}</p>`;
    try {
      const body = /^[\d\s\-]{6,}$/.test(v) ? { nin: v.replace(/\D/g, '') } : { q: v };
      const r = await api('POST', '/person', body);
      if (!r.total) { pr.innerHTML = `<div class="card">${t('person_none')}</div>`; return; }
      pr.innerHTML = `<p class="mute">${t('person_found', { n: N(r.total), t: N(r.tables.length) })}</p>` +
        r.tables.map(x => `<h2>${esc(x.name)} <a class="small" href="#/t/${x.id}">${t('open')}</a></h2><div id="pg${x.id}" style="margin-bottom:18px"></div>`).join('');
      for (const x of r.tables) grid($('#pg' + x.id), { cols: x.cols.map(c => ({ k: c.c, name: c.name })), rows: x.rows, total: x.rows.length, offset: 0, limit: x.rows.length || 1, ninKey: x.key });
    } catch (e) { fail(e); pr.innerHTML = ''; }
  };
  $('#pb').onclick = run;
  $('#pq').onkeydown = e => { if (e.key === 'Enter') run(); };
  if (q) run();
}

async function pageTrash(el) {
  const d = await api('GET', '/trash?limit=200');
  el.innerHTML = `<h1>${t('trash_title')}</h1><p class="mute">${t('trash_sub')}</p>
    <div class="row" style="margin:12px 0;align-items:center"><span class="mute">${t('trash_count', { n: N(d.total) })}</span>
      ${d.rows.length && can('agent') ? `<button class="pri right" id="ra">${t('restore_all')}</button>` : ''}
      ${d.rows.length && can('admin') ? `<button class="right" id="pp">${t('purge')}</button>` : ''}</div>
    ${d.rows.length ? `<div class="card"><div class="scroll"><table><thead><tr><th>${t('when')}</th><th>${t('tables')}</th><th>NIN</th><th>${t('reason')}</th><th>${t('who')}</th><th></th></tr></thead><tbody>${d.rows.map(r => `<tr><td class="num">${D(r.ts)}</td><td>${esc(r.table_name)}</td><td class="num">${esc(r.nin)}</td><td class="mute">${esc(t('r_' + r.reason))}</td><td>${esc(r.by_user)}</td><td><button data-r="${r.id}" ${can('agent') ? '' : 'disabled'}>${t('restore')}</button></td></tr>`).join('')}</tbody></table></div></div>` : `<div class="card">${t('trash_empty')}</div>`}`;
  el.onclick = async e => {
    const b = e.target.closest('[data-r]');
    try {
      if (b) { const r = await api('POST', '/trash/restore', { ids: [Number(b.dataset.r)] }); toast(t('restored_n', { n: r.restored }), 'good'); return render(); }
      if (e.target.closest('#ra')) { const r = await api('POST', '/trash/restore', { ids: d.rows.map(x => x.id) }); toast(t('restored_n', { n: r.restored }), 'good'); return render(); }
      if (e.target.closest('#pp')) {
        if (!(await confirmBox(t('purge_confirm'), true))) return;
        const r = await api('POST', '/trash/purge', { olderThanDays: 30 }); toast(t('purged_n', { n: r.purged }), 'good'); return render();
      }
    } catch (err) { fail(err); }
  };
}

/* ================= import : column mapping ================= */
function askMapping(p, cb) {
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const md = modal(`<div class="mhead"><h2>${t('map_title')}</h2></div><p class="mute">${t('map_sub')}</p>
    <div class="stack">${p.headers.map((h, i) => `<div class="row" style="align-items:center"><b>${esc(h)}</b><select data-m="${i}" style="flex:1">
      <option value="new">${t('map_new')}</option>${p.cols.map(c => `<option value="${c.c}">${esc(c.name)}</option>`).join('')}<option value="ignore">${t('map_ignore')}</option></select></div>`).join('')}</div>
    <div class="mfoot"><button data-close>${t('cancel')}</button><button class="pri" id="mk">${t('confirm')}</button></div>`, true);
  p.headers.forEach((h, i) => {
    const sel = md.el.querySelector('[data-m="' + i + '"]');
    const ex = p.cols.find(c => fold(c.name) === fold(h));
    if (ex) sel.value = ex.c;
  });
  $('#mk', md.el).onclick = () => {
    const map = p.headers.map((h, i) => md.el.querySelector('[data-m="' + i + '"]').value);
    md.close(); cb(map);
  };
}

/* ================= start ================= */
(async () => {
  try { const s = await api('GET', '/state'); S.user = s.user; S.setup = s.setup; if (S.user && S.user.lang) LANG = S.user.lang; } catch (e) { /* offline */ }
  render();
})();
})();
