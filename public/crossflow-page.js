/* Combo 1.1 — page « Croiser » : un tableau où l'on pose des fichiers (cartes) et où l'on relie
 * une colonne à une autre. Le fichier ⭐ est le point de départ ; le résultat suit les liens. */
(function () {
  'use strict';
  const A = window.Sahl, F = window.SahlFlow;
  const L = () => (A.LANG() === 'ar' ? 1 : 0);
  const T = {
    title: ['Croiser des fichiers', 'مقارنة الملفات'],
    sub: ['Posez vos fichiers, reliez une colonne à une autre, choisissez quoi garder.', 'ضع ملفاتك، اربط عموداً بآخر، واختر ما تحتفظ به.'],
    s1: ['Glissez des fichiers sur le tableau', 'اسحب الملفات إلى اللوحة'], s2: ['Tirez une colonne vers une colonne d’un autre fichier', 'اسحب عموداً نحو عمود في ملف آخر'], s3: ['Touchez le lien pour choisir quoi garder', 'المس الرابط لتختار ما تحتفظ به'],
    files: ['Vos fichiers', 'ملفاتك'], tables: ['Vos tableaux', 'جداولك'], search: ['Chercher un fichier…', 'ابحث عن ملف…'], upload: ['Envoyer un fichier', 'إرسال ملف'],
    drop: ['Glissez vos fichiers ici', 'اسحب ملفاتك إلى هنا'], dropSub: ['ou touchez un fichier dans la liste pour l’ajouter', 'أو المس ملفاً في القائمة لإضافته'],
    rows: ['lignes', 'سطر'], cols: ['colonnes', 'أعمدة'], main: ['Fichier de départ', 'ملف البداية'], setMain: ['Partir de ce fichier', 'البدء من هذا الملف'], remove: ['Retirer', 'إزالة'],
    autoLink: ['Relier automatiquement à…', 'ربط تلقائي بـ…'], pickTarget: ['Touchez maintenant l’autre fichier', 'المس الآن الملف الآخر'], tapCol: ['Touchez maintenant une colonne d’un autre fichier', 'المس الآن عموداً في ملف آخر'],
    noGuess: ['Aucune colonne commune trouvée : tirez vous-même une colonne vers l’autre.', 'لم يُعثر على عمود مشترك: اسحب عموداً بنفسك.'],
    common: ['en commun', 'مشترك'],
    m_both: ['Garder ceux qui sont dans les deux', 'الاحتفاظ بالموجودين في الاثنين'], m_all: ['Garder tout le monde + ajouter les infos', 'الاحتفاظ بالجميع + إضافة المعلومات'],
    m_missing: ['Garder ceux qui manquent dans l’autre', 'الاحتفاظ بالغائبين عن الآخر'], m_flag: ['Ajouter une colonne OUI / NON', 'إضافة عمود نعم / لا'],
    s_both: ['dans les deux', 'في الاثنين'], s_all: ['tous + infos', 'الكل + معلومات'], s_missing: ['manquent', 'غائبون'], s_flag: ['OUI / NON', 'نعم / لا'],
    delLink: ['Supprimer le lien', 'حذف الرابط'], unreached: ['Ce lien n’est pas relié au fichier ⭐', 'هذا الرابط غير متصل بالملف ⭐'],
    result: ['Résultat', 'النتيجة'], resultEmpty: ['Posez au moins deux fichiers et reliez-les.', 'ضع ملفين على الأقل واربطهما.'],
    download: ['Télécharger Excel', 'تنزيل إكسل'], toTable: ['Créer une table', 'إنشاء جدول'], toAtelier: ['Continuer dans l’Atelier', 'المتابعة في الورشة'],
    namePrompt: ['Nom du résultat', 'اسم النتيجة'], done: ['Fichier prêt.', 'الملف جاهز.'], tableDone: ['Table créée : {n} lignes.', 'تم إنشاء جدول: {n} سطر.'],
    sample: ['Aperçu sur les 2 000 premières lignes de chaque fichier ; le résultat final se calcule sur les fichiers entiers.', 'معاينة على أول 2000 سطر من كل ملف؛ النتيجة النهائية تُحسب على الملفات كاملة.'],
    clear: ['Tout effacer', 'مسح الكل'], clearAsk: ['Retirer tous les fichiers du tableau ?', 'إزالة كل الملفات من اللوحة؟'], max: ['10 fichiers au maximum.', '10 ملفات كحد أقصى.'],
    from: ['depuis', 'من'], loading: ['Chargement…', 'جارٍ التحميل…'], more: ['… et {n} autres lignes', '… و{n} سطر آخر'],
    reader: ['Pour enregistrer le résultat, il faut le rôle Agent.', 'لحفظ النتيجة يلزم دور «عون».'],
  };
  const t = k => (T[k] || [k, k])[L()];
  const COLORS = ['#14a37f', '#0ea5e9', '#8b5cf6', '#f59e0b', '#ec4899', '#ef4444', '#06b6d4', '#84cc16', '#a855f7', '#64748b'];

  const S = { el: null, files: [], tables: [], nodes: [], links: [], main: null, data: {}, sel: null, auto: null, q: '', seq: 1 };
  const save = () => { try { localStorage.setItem('combo_flow', JSON.stringify({ nodes: S.nodes, links: S.links, main: S.main })); } catch (e) { /* private mode */ } };
  const restore = () => { try { const v = JSON.parse(localStorage.getItem('combo_flow') || 'null'); if (v && Array.isArray(v.nodes)) { S.nodes = v.nodes; S.links = v.links || []; S.main = v.main; } } catch (e) { /* ignore */ } };
  const srcName = id => { const f = S.files.find(x => 'f:' + x.id === id); if (f) return f.name; const tb = S.tables.find(x => 't:' + x.id === id); return tb ? tb.name : (S.data[id] && S.data[id].name) || id; };
  const colorOf = id => (S.nodes.find(n => n.id === id) || {}).color || '#64748b';

  async function loadData(id) {
    if (S.data[id]) return S.data[id];
    const r = await A.api('GET', '/game/data?limit=2000&file=' + encodeURIComponent(id));
    S.data[id] = { cols: r.cols, rows: r.rows, name: r.name };
    return S.data[id];
  }
  async function addNode(id, x, y) {
    if (S.nodes.some(n => n.id === id)) { flash(id); return; }
    if (S.nodes.length >= 10) { A.toast(t('max')); return; }
    const used = new Set(S.nodes.map(n => n.color));
    const n = { id, x: x == null ? 30 + (S.nodes.length % 3) * 270 : x, y: y == null ? 30 + Math.floor(S.nodes.length / 3) * 300 : y, color: COLORS.find(c => !used.has(c)) || COLORS[0] };
    S.nodes.push(n); if (!S.main) S.main = id;
    drawBoard();
    try { await loadData(id); } catch (e) { A.fail(e); S.nodes = S.nodes.filter(x => x.id !== id); if (S.main === id) S.main = (S.nodes[0] || {}).id || null; }
    // a second file arrives: link it to the first one automatically when a common column is obvious
    if (S.nodes.length >= 2 && !S.links.some(l => l.a === id || l.b === id)) {
      const other = S.nodes.find(m => m.id !== id && S.data[m.id]);
      if (other && S.data[id]) { const g = F.guess(S.data[other.id], S.data[id]); if (g && g.sc > 0.3) S.links.push({ id: 'l' + Date.now(), a: other.id, ca: g.a, b: id, cb: g.b, mode: 'both' }); }
    }
    save(); drawBoard(); drawResult();
  }
  function flash(id) { const el = S.el.querySelector(`.xn[data-node="${CSS.escape(id)}"]`); if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }

  /* ------------------------------------------------------------------ page */
  async function page(main, preset) {
    S.el = main; S.sel = null; S.auto = null;
    restore();
    main.innerHTML = `<div class="xf">
      <header class="xf-head"><div><h1>🔀 ${t('title')}</h1><p>${t('sub')}</p></div>
        <ol class="xf-steps"><li><b>1</b>${t('s1')}</li><li><b>2</b>${t('s2')}</li><li><b>3</b>${t('s3')}</li></ol></header>
      <div class="xf-main">
        <aside class="xf-side"><div class="xf-search">${A.icon('search')}<input type="search" id="xfq" placeholder="${A.esc(t('search'))}"></div>
          <div id="xflist" class="xf-list"><div class="xf-muted">${t('loading')}</div></div>
          <button class="xf-up" id="xfup">${A.icon('upload')}${t('upload')}</button><input type="file" id="xffile" hidden accept=".xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.txt,.dbf"></aside>
        <section class="xf-board" id="xfboard"><div class="xf-canvas" id="xfcanvas"><svg class="xf-svg" id="xfsvg"></svg></div><div class="xf-hint" id="xfhint" hidden></div>
          <button class="xf-clear" id="xfclear" hidden>🗑 ${t('clear')}</button></section>
      </div>
      <section class="xf-result" id="xfres"></section></div>`;
    try {
      const [files, tables] = await Promise.all([A.api('GET', '/game/files').catch(() => []), A.api('GET', '/tables').catch(() => [])]);
      S.files = files; S.tables = tables;
    } catch (e) { A.fail(e); }
    // keep only sources that still exist
    const exists = id => S.files.some(f => 'f:' + f.id === id) || S.tables.some(x => 't:' + x.id === id);
    S.nodes = S.nodes.filter(n => exists(n.id)); S.links = S.links.filter(l => S.nodes.some(n => n.id === l.a) && S.nodes.some(n => n.id === l.b));
    if (!S.nodes.some(n => n.id === S.main)) S.main = (S.nodes[0] || {}).id || null;
    drawList(); drawBoard(); wire();
    await Promise.all(S.nodes.map(n => loadData(n.id).catch(() => null)));
    if (preset && exists(preset)) { if (!S.nodes.some(n => n.id === preset)) await addNode(preset); S.main = preset; save(); }
    drawBoard(); drawResult();
  }

  function drawList() {
    const box = S.el.querySelector('#xflist'); if (!box) return;
    const q = S.q.toLowerCase();
    const item = (id, name, rows, ic) => `<button class="xf-file${S.nodes.some(n => n.id === id) ? ' on' : ''}" draggable="true" data-src="${A.esc(id)}" title="${A.esc(name)}"><span class="xf-ic">${ic}</span><span class="xf-fn"><b>${A.esc(name)}</b><small>${A.N(rows || 0)} ${t('rows')}</small></span><span class="xf-add">＋</span></button>`;
    const fl = S.files.filter(f => !q || f.name.toLowerCase().includes(q)), tl = S.tables.filter(x => !q || x.name.toLowerCase().includes(q));
    box.innerHTML = (fl.length ? `<h4>${t('files')}</h4>` + fl.map(f => item('f:' + f.id, f.name, f.rows, '📄')).join('') : '')
      + (tl.length ? `<h4>${t('tables')}</h4>` + tl.map(x => item('t:' + x.id, x.name, x.rows, '▦')).join('') : '')
      || `<div class="xf-muted">—</div>`;
  }

  /* ------------------------------------------------------------------ board */
  function nodeHTML(n) {
    const ds = S.data[n.id], isMain = S.main === n.id;
    const linked = new Set(S.links.flatMap(l => [l.a === n.id ? l.ca : null, l.b === n.id ? l.cb : null]).filter(Boolean));
    return `<div class="xn${isMain ? ' main' : ''}${S.auto === n.id ? ' autosrc' : ''}" data-node="${A.esc(n.id)}" style="--n:${n.color};transform:translate(${n.x}px,${n.y}px)">
      <div class="xn-h" data-drag>
        <span class="xn-ic">${n.id.startsWith('t:') ? '▦' : '📄'}</span>
        <div class="xn-t"><b>${A.esc(srcName(n.id))}</b><small>${ds ? `${A.N(ds.rows.length)}${ds.rows.length >= 2000 ? '+' : ''} ${t('rows')} · ${ds.cols.length} ${t('cols')}` : t('loading')}</small></div>
      </div>
      <div class="xn-tools"><button data-main title="${A.esc(t('setMain'))}" class="${isMain ? 'on' : ''}">⭐${isMain ? ' ' + t('main') : ''}</button><button data-auto title="${A.esc(t('autoLink'))}">🔗</button><button data-rm title="${A.esc(t('remove'))}">✕</button></div>
      <div class="xn-cols">${ds ? ds.cols.map(c => `<div class="xc${linked.has(c.c) ? ' linked' : ''}${S.sel && S.sel.node === n.id && S.sel.col === c.c ? ' sel' : ''}" data-col="${A.esc(c.c)}"><span class="xc-n">${A.esc(c.name)}</span><span class="xc-dot" aria-hidden="true"></span></div>`).join('') : ''}</div>
    </div>`;
  }
  function drawBoard() {
    const cv = S.el && S.el.querySelector('#xfcanvas'); if (!cv) return;
    cv.querySelectorAll('.xn, .xl-badge, .xf-empty').forEach(x => x.remove());
    if (!S.nodes.length) cv.insertAdjacentHTML('beforeend', `<div class="xf-empty"><div>📂➡️🔀</div><b>${t('drop')}</b><small>${t('dropSub')}</small></div>`);
    cv.insertAdjacentHTML('beforeend', S.nodes.map(nodeHTML).join(''));
    const w = Math.max(900, ...S.nodes.map(n => n.x + 260)), h = Math.max(460, ...S.nodes.map(n => n.y + 360));
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    S.el.querySelector('#xfclear').hidden = !S.nodes.length;
    S.el.querySelectorAll('.xn-cols').forEach(x => x.addEventListener('scroll', drawLinks, { passive: true }));
    drawLinks(); drawList();
  }
  // a column chip's anchor (board coordinates), on the side facing the other node; clamped to its list when scrolled away
  function anchor(nodeId, col, towardX) {
    const cv = S.el.querySelector('#xfcanvas'), nEl = cv.querySelector(`.xn[data-node="${CSS.escape(nodeId)}"]`); if (!nEl) return null;
    const chip = nEl.querySelector(`.xc[data-col="${CSS.escape(col)}"]`), list = nEl.querySelector('.xn-cols');
    const base = cv.getBoundingClientRect(), nr = nEl.getBoundingClientRect();
    let y;
    if (chip && list) { const cr = chip.getBoundingClientRect(), lr = list.getBoundingClientRect(); y = Math.min(Math.max(cr.top + cr.height / 2, lr.top + 6), lr.bottom - 6); }
    else y = nr.top + 30;
    const right = towardX > nr.left + nr.width / 2;
    return { x: (right ? nr.right : nr.left) - base.left, y: y - base.top, right };
  }
  function linkGeom(l) {
    const na = S.el.querySelector(`.xn[data-node="${CSS.escape(l.a)}"]`), nb = S.el.querySelector(`.xn[data-node="${CSS.escape(l.b)}"]`); if (!na || !nb) return null;
    const ra = na.getBoundingClientRect(), rb = nb.getBoundingClientRect();
    const p = anchor(l.a, l.ca, rb.left + rb.width / 2), q = anchor(l.b, l.cb, ra.left + ra.width / 2); if (!p || !q) return null;
    const dx = Math.max(50, Math.abs(q.x - p.x) / 2);
    const d = `M${p.x},${p.y} C${p.x + (p.right ? dx : -dx)},${p.y} ${q.x + (q.right ? dx : -dx)},${q.y} ${q.x},${q.y}`;
    return { d, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 };
  }
  function orientation() {
    // which way each link is followed from the ⭐ file
    const res = {}; if (!S.main) return res;
    const seen = new Set([S.main]); let go = true;
    while (go) { go = false; for (const l of S.links) { if (res[l.id]) continue; if (seen.has(l.a) && !seen.has(l.b)) { res[l.id] = { from: l.a, to: l.b, fc: l.ca, tc: l.cb }; seen.add(l.b); go = true; } else if (seen.has(l.b) && !seen.has(l.a)) { res[l.id] = { from: l.b, to: l.a, fc: l.cb, tc: l.ca }; seen.add(l.a); go = true; } } }
    return res;
  }
  function drawLinks() {
    const cv = S.el && S.el.querySelector('#xfcanvas'); if (!cv) return;
    const svg = cv.querySelector('#xfsvg'); svg.setAttribute('width', cv.style.width); svg.setAttribute('height', cv.style.height);
    cv.querySelectorAll('.xl-badge').forEach(x => x.remove());
    const ori = orientation();
    let paths = '';
    for (const l of S.links) {
      const g = linkGeom(l); if (!g) continue;
      const o = ori[l.id], col = o ? colorOf(o.to) : '#cbd5e1';
      paths += `<path d="${g.d}" class="xl${o ? '' : ' off'}" style="--l:${col}"/><path d="${g.d}" class="xl-hit" data-link="${A.esc(l.id)}"/>`;
      let label = t('unreached'), n = '';
      if (o && S.data[o.from] && S.data[o.to]) {
        const c = F.counts(S.data[o.from], o.fc, S.data[o.to], o.tc);
        if (c) { n = `<b>${A.N(c.both)}</b> ${t('common')}`; label = t('s_' + (l.mode || 'both')); }
      }
      cv.insertAdjacentHTML('beforeend', `<button class="xl-badge${o ? '' : ' off'}" data-link="${A.esc(l.id)}" style="--l:${col};transform:translate(${Math.round(g.mx)}px,${Math.round(g.my)}px) translate(-50%,-50%)">${n ? `<span class="xl-n">${n}</span>` : ''}<span class="xl-m">${A.esc(label)}</span></button>`);
    }
    svg.innerHTML = paths + (S.drag ? `<path d="${S.drag.d}" class="xl temp"/>` : '');
  }

  /* --------------------------------------------------------------- result */
  function drawResult() {
    const box = S.el && S.el.querySelector('#xfres'); if (!box) return;
    if (!S.main || !S.data[S.main] || S.nodes.length < 2 || !S.links.length) { box.innerHTML = `<div class="xf-r-empty">🔀 ${t('resultEmpty')}</div>`; return; }
    let r; try { r = F.run(S.data, { main: S.main, links: S.links }); } catch (e) { box.innerHTML = `<div class="xf-r-empty">${A.esc(e.message)}</div>`; return; }
    const ds = r.ds, show = ds.rows.slice(0, 100);
    box.innerHTML = `<div class="xf-r-head"><h2>✨ ${t('result')}</h2>
        <span class="xf-r-stat"><b>${A.N(ds.rows.length)}</b> ${t('rows')} · <b>${ds.cols.length}</b> ${t('cols')}</span>
        <span class="xf-r-from">⭐ ${t('from')} <i style="--n:${colorOf(S.main)}"></i>${A.esc(srcName(S.main))}</span>
        <span class="xf-r-acts"><button id="xfdl" ${A.can('agent') ? '' : 'disabled'}>⬇ ${t('download')}</button><button id="xftb" ${A.can('agent') ? '' : 'disabled'}>▦ ${t('toTable')}</button><button id="xfat" class="primary" ${A.can('agent') ? '' : 'disabled'}>🃏 ${t('toAtelier')}</button></span></div>
      <div class="xf-r-scroll"><table><thead><tr><th class="rn">#</th>${ds.cols.map(c => `<th style="--n:${colorOf(c.src)}">${A.esc(c.name)}</th>`).join('')}</tr></thead>
        <tbody>${show.map((row, i) => `<tr><td class="rn">${i + 1}</td>${row.map(v => `<td>${A.esc(String(v == null ? '' : v).slice(0, 80))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="xf-r-foot">${ds.rows.length > show.length ? A.esc(t('more').replace('{n}', A.N(ds.rows.length - show.length))) + ' · ' : ''}${t('sample')}${A.can('agent') ? '' : ' · ' + t('reader')}</div>`;
    const body = () => ({ nodes: S.nodes.map(n => n.id), main: S.main, links: S.links });
    box.querySelector('#xfdl').onclick = async () => {
      const name = await A.promptBox(t('namePrompt'), t('namePrompt'), S.nodes.map(n => srcName(n.id).replace(/\.[^.]+$/, '')).join(' x ').slice(0, 80)); if (name == null) return;
      try { const b = await A.apiRaw('POST', '/flow/run', { ...body(), name, format: 'xlsx' }); const blob = new Blob([b.body], { type: 'application/octet-stream' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = b.filename || 'croisement.xlsx'; document.body.appendChild(a); a.click(); a.remove(); A.toast(t('done'), 'good'); } catch (e) { A.fail(e); }
    };
    const mkTable = async () => {
      const name = await A.promptBox(t('namePrompt'), t('namePrompt'), S.nodes.map(n => srcName(n.id).replace(/\.[^.]+$/, '')).join(' x ').slice(0, 80)); if (name == null) return null;
      try { const x = await A.api('POST', '/flow/run', { ...body(), name, toTable: name }); A.toast(t('tableDone').replace('{n}', A.N(x.rows)), 'good'); return x; } catch (e) { A.fail(e); return null; }
    };
    box.querySelector('#xftb').onclick = mkTable;
    box.querySelector('#xfat').onclick = async () => { const x = await mkTable(); if (x && window.SahlAtelier) { const st = window.SahlAtelier.state(); st.srcId = 't:' + x.table; st.ds = null; A.go('atelier'); setTimeout(() => { const sel = document.querySelector('#atsrc'); if (sel) { sel.value = 't:' + x.table; sel.dispatchEvent(new Event('change')); } }, 600); } };
  }

  /* ---------------------------------------------------- link popover */
  function linkMenu(id, x, y) {
    closeMenu();
    const l = S.links.find(k => k.id === id); if (!l) return;
    const o = orientation()[id];
    const c = o && S.data[o.from] && S.data[o.to] ? F.counts(S.data[o.from], o.fc, S.data[o.to], o.tc) : null;
    const cnt = { both: c && c.both, all: c && (c.both + c.onlyA), missing: c && c.onlyA, flag: c && (c.both + c.onlyA) };
    const fromN = o ? srcName(o.from) : srcName(l.a), toN = o ? srcName(o.to) : srcName(l.b);
    const colN = (node, code) => ((S.data[node] || { cols: [] }).cols.find(k => k.c === code) || {}).name || code;
    const m = document.createElement('div'); m.className = 'xl-menu'; m.id = 'xlmenu';
    m.innerHTML = `<div class="xl-mh"><span style="--n:${colorOf(o ? o.from : l.a)}">${A.esc(colN(o ? o.from : l.a, o ? o.fc : l.ca))}</span> ⇄ <span style="--n:${colorOf(o ? o.to : l.b)}">${A.esc(colN(o ? o.to : l.b, o ? o.tc : l.cb))}</span></div>
      ${o ? '' : `<p class="xl-warn">⚠ ${t('unreached')}</p>`}
      ${F.MODES.map(md => `<button data-mode="${md}" class="${(l.mode || 'both') === md ? 'on' : ''}"><span class="xl-ico">${{ both: '🤝', all: '➕', missing: '🙋', flag: '✅' }[md]}</span><span><b>${t('m_' + md)}</b><small>${A.esc(fromN)} → ${A.esc(toN)}</small></span>${cnt[md] != null ? `<em>${A.N(cnt[md])}</em>` : ''}</button>`).join('')}
      <button data-del class="xl-del">🗑 ${t('delLink')}</button>`;
    document.body.appendChild(m);
    const w = Math.min(330, innerWidth - 20);
    m.style.width = w + 'px'; m.style.insetInlineStart = (A.LANG() === 'ar' ? Math.max(10, innerWidth - x - w / 2) : Math.max(10, Math.min(x - w / 2, innerWidth - w - 10))) + 'px';
    m.style.top = Math.max(10, Math.min(y + 14, innerHeight - m.offsetHeight - 10)) + 'px';
    m.onclick = e => {
      const b = e.target.closest('[data-mode]'); if (b) { l.mode = b.dataset.mode; closeMenu(); save(); drawLinks(); drawResult(); return; }
      if (e.target.closest('[data-del]')) { S.links = S.links.filter(k => k.id !== id); closeMenu(); save(); drawBoard(); drawResult(); }
    };
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }
  const outside = e => { if (!e.target.closest('#xlmenu')) closeMenu(); };
  function closeMenu() { const m = document.getElementById('xlmenu'); if (m) m.remove(); document.removeEventListener('pointerdown', outside, true); }

  /* ------------------------------------------------------------- input */
  function hint(txt) { const h = S.el.querySelector('#xfhint'); if (!h) return; h.hidden = !txt; h.textContent = txt || ''; }
  function addLink(a, ca, b, cb) {
    if (a === b) return;
    S.links = S.links.filter(l => !((l.a === a && l.b === b) || (l.a === b && l.b === a))); // one link per pair of files
    S.links.push({ id: 'l' + Date.now() + (S.seq++), a, ca, b, cb, mode: 'both' });
    S.sel = null; hint(''); save(); drawBoard(); drawResult();
  }
  function wire() {
    const el = S.el, board = el.querySelector('#xfboard'), cv = el.querySelector('#xfcanvas');
    el.querySelector('#xfq').oninput = e => { S.q = e.target.value; drawList(); };
    el.querySelector('#xflist').onclick = e => { const b = e.target.closest('[data-src]'); if (b) addNode(b.dataset.src); };
    el.querySelector('#xflist').addEventListener('dragstart', e => { const b = e.target.closest('[data-src]'); if (b) e.dataTransfer.setData('text/plain', 'src:' + b.dataset.src); });
    board.addEventListener('dragover', e => { e.preventDefault(); board.classList.add('over'); });
    board.addEventListener('dragleave', () => board.classList.remove('over'));
    board.addEventListener('drop', e => {
      e.preventDefault(); board.classList.remove('over');
      const v = e.dataTransfer.getData('text/plain') || ''; if (!v.startsWith('src:')) return;
      const r = cv.getBoundingClientRect(); addNode(v.slice(4), Math.max(10, e.clientX - r.left - 110), Math.max(10, e.clientY - r.top - 30));
    });
    el.querySelector('#xfup').onclick = () => el.querySelector('#xffile').click();
    el.querySelector('#xffile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const r = await A.apiRaw('POST', '/game/open', f, { 'x-filename': encodeURIComponent(f.name) }); const j = JSON.parse(new TextDecoder().decode(r.body)); S.files = await A.api('GET', '/game/files'); drawList(); await addNode('f:' + j.file); } catch (er) { A.fail(er); }
      e.target.value = '';
    };
    el.querySelector('#xfclear').onclick = async () => { if (!(await A.confirmBox(t('clearAsk')))) return; S.nodes = []; S.links = []; S.main = null; save(); drawBoard(); drawResult(); };

    // node buttons, link badges, tap-to-link
    cv.addEventListener('click', e => {
      const badge = e.target.closest('.xl-badge'), hit = e.target.closest('.xl-hit');
      if (badge || hit) { const r = (badge || hit).getBoundingClientRect(); return linkMenu((badge || hit).dataset.link, r.left + r.width / 2, badge ? r.bottom : e.clientY); }
      const nEl = e.target.closest('.xn'); if (!nEl) return;
      const id = nEl.dataset.node;
      if (e.target.closest('[data-main]')) { S.main = id; save(); drawBoard(); drawResult(); return; }
      if (e.target.closest('[data-rm]')) { S.nodes = S.nodes.filter(n => n.id !== id); S.links = S.links.filter(l => l.a !== id && l.b !== id); if (S.main === id) S.main = (S.nodes[0] || {}).id || null; save(); drawBoard(); drawResult(); return; }
      if (e.target.closest('[data-auto]')) { S.auto = S.auto === id ? null : id; hint(S.auto ? t('pickTarget') : ''); drawBoard(); return; }
      if (S.auto && S.auto !== id) {
        const g = S.data[S.auto] && S.data[id] ? F.guess(S.data[S.auto], S.data[id]) : null; const from = S.auto; S.auto = null;
        if (g) addLink(from, g.a, id, g.b); else { hint(''); A.toast(t('noGuess')); drawBoard(); }
      }
    });

    // pointer: move nodes by their header; drag a column onto another file's column (or tap one, then the other)
    let act = null;
    cv.addEventListener('pointerdown', e => {
      if (e.button) return;
      const nEl = e.target.closest('.xn'); if (!nEl || e.target.closest('button')) return;
      const id = nEl.dataset.node, n = S.nodes.find(k => k.id === id);
      const chip = e.target.closest('.xc');
      if (e.target.closest('[data-drag]')) { act = { kind: 'move', n, el: nEl, sx: e.clientX, sy: e.clientY, x0: n.x, y0: n.y }; nEl.setPointerCapture(e.pointerId); nEl.classList.add('moving'); e.preventDefault(); }
      else if (chip) { act = { kind: 'col', node: id, col: chip.dataset.col, sx: e.clientX, sy: e.clientY, moved: false, pid: e.pointerId }; }
    });
    cv.addEventListener('pointermove', e => {
      if (!act) return;
      if (act.kind === 'move') {
        act.n.x = Math.max(0, act.x0 + (e.clientX - act.sx)); act.n.y = Math.max(0, act.y0 + (e.clientY - act.sy));
        act.el.style.transform = `translate(${act.n.x}px,${act.n.y}px)`; drawLinks(); return;
      }
      if (!act.moved && Math.hypot(e.clientX - act.sx, e.clientY - act.sy) > 6) { act.moved = true; try { cv.setPointerCapture(act.pid); } catch (er) { /* ignore */ } cv.classList.add('linking'); }
      if (act.moved) {
        const r = cv.getBoundingClientRect(), p = anchor(act.node, act.col, e.clientX); if (!p) return;
        const x = e.clientX - r.left, y = e.clientY - r.top, dx = Math.max(40, Math.abs(x - p.x) / 2);
        S.drag = { d: `M${p.x},${p.y} C${p.x + (p.right ? dx : -dx)},${p.y} ${x + (x > p.x ? -dx : dx)},${y} ${x},${y}` }; drawLinks();
        cv.querySelectorAll('.xc.target').forEach(c => c.classList.remove('target'));
        const over = document.elementFromPoint(e.clientX, e.clientY), oc = over && over.closest('.xc'), on = oc && oc.closest('.xn');
        if (oc && on.dataset.node !== act.node) oc.classList.add('target');
      }
    });
    const end = e => {
      if (!act) return;
      const a = act; act = null; cv.classList.remove('linking');
      if (a.kind === 'move') { a.el.classList.remove('moving'); save(); drawBoard(); return; }
      S.drag = null; cv.querySelectorAll('.xc.target').forEach(c => c.classList.remove('target'));
      if (a.moved) {
        const over = document.elementFromPoint(e.clientX, e.clientY), oc = over && over.closest('.xc'), on = oc && oc.closest('.xn');
        if (oc && on.dataset.node !== a.node) addLink(a.node, a.col, on.dataset.node, oc.dataset.col); else drawLinks();
        return;
      }
      // a tap: select this column, or link it to the column selected before
      if (S.sel && S.sel.node !== a.node) addLink(S.sel.node, S.sel.col, a.node, a.col);
      else { S.sel = S.sel && S.sel.node === a.node && S.sel.col === a.col ? null : { node: a.node, col: a.col }; hint(S.sel ? t('tapCol') : ''); drawBoard(); }
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', () => { act = null; S.drag = null; cv.classList.remove('linking'); drawLinks(); });
    addEventListener('resize', () => { if (document.body.contains(cv)) drawLinks(); });
  }

  window.SahlCrossPage = { page };
})();
