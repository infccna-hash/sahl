/* Sahl — l'Atelier : le fichier est le niveau, les cartes sont les coups.
 * Trois zones : rail (fichier + combo + suggestions), pont de cartes, panneau de données.
 * Aperçu instantané dans le navigateur (même moteur que le serveur), exécution sur le fichier entier.
 */
(function () {
  'use strict';
  const A = window.Sahl;          // helpers de l'app (api, t, esc, icon…)
  const C = window.SahlCards;     // le moteur partagé
  const L = () => (document.documentElement.lang === 'ar' ? 1 : 0);
  const lab = l => (l && (l[L() ? 'ar' : 'fr'] || l.fr)) || '';

  const T = {
    pick: ['Choisir un fichier…', 'اختر ملفاً…'],
    pickT: ['Choisissez un fichier pour commencer', 'اختر ملفاً للبدء'],
    open: ['Ouvrir', 'فتح'],
    deck: ['Cartes', 'البطاقات'],
    custom: ['Mes cartes', 'بطاقاتي'],
    all: ['Toutes', 'الكل'],
    search: ['Rechercher une carte…', 'ابحث عن بطاقة…'],
    noResult: ['Aucune carte ne correspond.', 'لا توجد بطاقة مطابقة.'],
    combo: ['Votre combo', 'تسلسلك'],
    emptyCombo: ['Aucune carte jouée. Choisissez une carte au centre, ou une suggestion ci-dessus.', 'لا توجد بطاقة. اختر بطاقة من الوسط أو اقتراحاً من الأعلى.'],
    play: ['Jouer sur le fichier entier', 'تشغيل على الملف كله'],
    toTable: ['Créer une table', 'إنشاء جدول'],
    saveCard: ['Enregistrer comme carte', 'حفظ كبطاقة'],
    reset: ['Recommencer', 'البدء من جديد'],
    undo: ['Défaire', 'تراجع'],
    fresh: ['Nouvelle carte — jamais jouée', 'بطاقة جديدة — لم تُلعب بعد'],
    preview: ['Aperçu', 'معاينة'],
    rows: ['lignes', 'سطراً'],
    col: ['colonne', 'عمود'],
    cols: ['colonnes', 'أعمدة'],
    limitNote: ['Aperçu sur les {n} premières lignes · le résultat final se calcule sur tout le fichier.', 'المعاينة على أول {n} سطراً · النتيجة النهائية تُحسب على كل الملف.'],
    suggest: ['Suggéré pour ce fichier', 'مقترح لهذا الملف'],
    noSuggest: ['Rien à signaler dans cet aperçu.', 'لا شيء يُذكر في هذه المعاينة.'],
    add: ['Ajouter au combo', 'أضف إلى التسلسل'],
    cancel: ['Annuler', 'إلغاء'],
    remove: ['Retirer', 'إزالة'],
    pause: ['Mettre en pause', 'إيقاف مؤقت'],
    resume: ['Reprendre', 'استئناف'],
    run: ['Combinaison…', 'تشغيل…'],
    done: ['Fichier prêt.', 'الملف جاهز.'],
    tableDone: ['Table créée : {n} lignes.', 'تم إنشاء الجدول: {n} سطراً.'],
    namePrompt: ['Nom du fichier ou de la table', 'اسم الملف أو الجدول'],
    savePrompt: ['Nom de votre carte', 'اسم بطاقتك'],
    saved: ['Carte enregistrée.', 'تم حفظ البطاقة.'],
    other: ['Autre fichier', 'الملف الآخر'],
    needOther: ['Choisissez d’abord l’autre fichier.', 'اختر الملف الآخر أولاً.'],
    needFile: ['Choisissez d’abord un fichier.', 'اختر ملفاً أولاً.'],
    level: ['Niveau', 'المستوى'],
    xp: ['XP', 'نقطة'],
    trophies: ['Trophées', 'كؤوس'],
    newTag: ['NOUVEAU', 'جديد'],
    cardsFound: ['cartes découvertes', 'بطاقة مكتشفة'],
    nextLvl: ['prochain niveau', 'المستوى التالي'],
    maxLvl: ['niveau maximum', 'أعلى مستوى'],
    comboX: ['COMBO ×{n}', 'تسلسل ×{n}'],
    err: ['Cette carte ne peut pas s’appliquer ici.', 'لا يمكن تطبيق هذه البطاقة هنا.'],
    fullReport: ['{a} → {b} lignes', '{a} → {b} سطراً'],
    formula: ['Formule', 'المعادلة'],
    insertCol: ['Colonne', 'عمود'],
    magicHelp: ['Fonctions : SI, ARRONDI, GAUCHE, DROITE, ANNEE, MOIS, AGE, CONCAT, NBCAR, MAJUSCULE, MINUSCULE. Les colonnes s’écrivent [Nom].', 'الدوال: SI، ARRONDI، GAUCHE، DROITE، ANNEE، MOIS، AGE، CONCAT، NBCAR، MAJUSCULE، MINUSCULE. الأعمدة تُكتب [الاسم].'],
  };
  const t = k => (T[k] || [k, k])[L()];

  const LEVELS = [[0, ['Débutant', 'مبتدئ']], [50, ['Curieux', 'فضولي']], [150, ['Apprenti', 'متعلم']], [400, ['Confirmé', 'متمكن']], [900, ['Expert', 'خبير']], [1800, ['Maître', 'أستاذ']], [3500, ['Légende', 'أسطورة']]];
  const levelOf = xp => { let r = LEVELS[0]; for (const l of LEVELS) if (xp >= l[0]) r = l; return r; };
  const TROPHIES = [
    ['first', x => x.used.length >= 1, 'Première carte', 'أول بطاقة'],
    ['ten', x => x.used.length >= 10, 'Dix cartes', 'عشر بطاقات'],
    ['all', x => x.used.length >= C.CARDS.length, 'Toutes les cartes', 'كل البطاقات'],
    ['combo3', x => x.combos >= 1, 'Combo ×3', 'تسلسل ×3'],
    ['combo5', x => x.combos >= 3, 'Trois combos', 'ثلاثة تسلسلات'],
    ['run1', x => x.runs >= 1, 'Premier fichier', 'أول ملف'],
    ['run10', x => x.runs >= 10, 'Dix fichiers', 'عشرة ملفات'],
    ['save1', x => x.saves >= 1, 'Première carte à soi', 'أول بطاقة خاصة'],
    ['save5', x => x.saves >= 5, 'Cinq cartes à soi', 'خمس بطاقات خاصة'],
    ['xp500', x => x.xp >= 500, '500 XP', '500 نقطة'],
    ['xp2000', x => x.xp >= 2000, '2000 XP', '2000 نقطة'],
    ['cleaner', x => x.groups.clean, 'Nettoyeur', 'منظّف'],
    ['hunter', x => x.groups.find, 'Chercheur', 'باحث'],
    ['joiner', x => x.groups.join, 'Assembleur', 'جامع'],
    ['legend', x => x.xp >= 3500, 'Légende', 'أسطورة'],
  ];
  const GROUP_EMOJI = { clean: '🧹', find: '🔍', order: '↕️', cols: '🧱', calc: '🧮', join: '🧩', sum: '📊', out: '🎁' };
  const CARD_EMOJI = {
    trim: '🧽', spacesIn: '🫧', upper: '🔠', lower: '🔡', proper: '🎩', accents: '✨', digits: '🔢', replace: '🔁', fill: '🪣', noEmpty: '🗑️', dedupe: '👯', dedupeCol: '🧬', trimAll: '🧼', invisible: '👻', toText: '🔤',
    contains: '🔎', notContains: '🚫', equals: '🎯', starts: '🚀', emptyRows: '🕳️', notEmpty: '✅', regex: '🧪', between: '📏', dupesOnly: '🕵️',
    sortAsc: '🔼', sortDesc: '🔽', sortNum: '🔢', sortDate: '📅', reverse: '🔃', firstN: '✋', lastN: '🔚', everyNth: '🎲', sortLength: '📐',
    keepCols: '🎯', dropCols: '❌', renameCol: '🏷️', copyCol: '📑', splitCol: '🪓', mergeCols: '🔗', leftN: '⬅️', rightN: '➡️', prefix: '⏮️', suffix: '⏭️', constCol: '➕', transpose: '🔄', moveFirst: '🥇',
    arith: '➗', roundCol: '⭕', toNumber: '💯', age: '🎂', extract: '📆', dateFmt: '🗓️', daysBetween: '⏳', percent: '📈', maskNin: '🎭', magic: '🧙', toDate: '📅', concatRow: '🧵',
    joinLeft: '🤝', joinInner: '💞', lookup: '🎣', present: '🙋', appendRows: '📚', conflicts: '⚔️',
    groupCount: '🍰', groupSum: '🧺', distinct: '💎', topValues: '🏆', totalRow: '🧾', countAll: '🔢', profile: '🩺', countByYear: '📅', splitByValue: '🗂️',
  };
  const TROPHY_EMOJI = { first: '🎉', ten: '🔟', all: '👑', combo3: '🔥', combo5: '⚡', run1: '📦', run10: '🚚', save1: '⭐', save5: '🌟', xp500: '💪', xp2000: '🦾', cleaner: '🧹', hunter: '🕵️', joiner: '🧩', legend: '🐉' };
  const emojiFor = c => (c && (CARD_EMOJI[c.id] || (c.custom ? '⭐' : GROUP_EMOJI[c.group]))) || '🃏';
  const GROUP_ICON = { clean: 'clean', find: 'search', order: 'log', cols: 'table', calc: 'chart', join: 'cross', sum: 'chart', out: 'download' };
  const iconFor = c => GROUP_ICON[c.group] || 'cards';

  const S = {
    files: [], tables: [], saves: [], ds: null, srcId: '', otherId: '', otherDs: null,
    chain: [], undo: [], prog: { xp: 0, level: 'Débutant', used: [], trophies: [] },
    runs: 0, combos: 0, limit: 2000, el: null, tab: 'all', q: '',
  };

  /* ------------------------------------------------------------- chargement */
  async function loadLists() {
    const [files, tables, saves, prog] = await Promise.all([
      A.api('GET', '/game/files').catch(() => []),
      A.api('GET', '/tables').catch(() => []),
      A.api('GET', '/game/saves').catch(() => []),
      A.api('GET', '/game/progress').catch(() => ({ xp: 0, used: [], trophies: [] })),
    ]);
    S.files = files; S.tables = tables; S.saves = saves;
    S.prog = Object.assign({ xp: 0, level: 'Débutant', used: [], trophies: [] }, prog);
  }
  async function loadSrc(id) {
    S.srcId = id; S.ds = null; S.chain = []; S.otherId = ''; S.otherDs = null;
    if (!id) { paint(); return; }
    const r = await A.api('GET', '/game/data?limit=' + S.limit + '&file=' + encodeURIComponent(id));
    S.ds = { cols: r.cols, rows: r.rows, name: r.name };
    paint();
  }
  async function loadOther(id) {
    S.otherId = id; S.otherDs = null;
    if (!id) return;
    const r = await A.api('GET', '/game/data?limit=' + S.limit + '&file=' + encodeURIComponent(id));
    S.otherDs = { cols: r.cols, rows: r.rows, name: r.name };
  }

  /* ------------------------------------------------------------------ aperçu */
  function applyChain(base) {
    const src = base || S.ds;
    if (!src) return { ds: null, err: null };
    try {
      const out = C.apply(src, S.chain, { other: () => S.otherDs, saved: S.saves, preview: true });
      return { ds: out.ds, err: null };
    } catch (e) {
      return { ds: src, err: e };
    }
  }
  const deckCards = () => C.list({ saved: S.saves });

  /* ------------------------------------------------------------------- coquille */
  function sourceOptions(sel) {
    const opts = [];
    for (const f of S.files) opts.push(`<option value="f:${f.id}"${sel === 'f:' + f.id ? ' selected' : ''}>${A.esc(f.name)} · ${A.N(f.rows)}</option>`);
    for (const tb of S.tables) opts.push(`<option value="t:${tb.id}"${sel === 't:' + tb.id ? ' selected' : ''}>${A.esc(tb.name)} · ${A.N(tb.rows)}</option>`);
    return opts.join('');
  }
  const hasSources = () => S.files.length || S.tables.length;

  function shell() {
    return `
    <div class="hud"><details class="lvl" id="atlvl"><summary></summary><div class="lvlpop" id="atlvlpop"></div></details></div>
    <div class="at" id="atroot">
      <aside class="rail">
        <div class="filecard">
          <div class="fc-head">
            <span class="fc-ico">${A.icon('table')}</span>
            <div class="fc-txt"><b id="atfname">${t('pick')}</b><span id="atfmeta"></span></div>
          </div>
          <div class="fc-row">
            <select id="atsrc" aria-label="${t('pick')}">${hasSources() ? `<option value="">${t('pick')}</option>${sourceOptions(S.srcId)}` : `<option value="">${t('pick')}</option>`}</select>
            <button id="atopen">${A.icon('upload')}${t('open')}</button>
            <input type="file" id="atfile" hidden accept=".xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.txt,.dbf">
          </div>
        </div>
        <section class="combo" id="atcombo"></section>
        <section class="sugg" id="atsugg"></section>
      </aside>

      <section class="work">
        <div class="deckbar">
          <div class="tabs" id="attabs"></div>
          <div class="search">${A.icon('search')}<input id="atq" type="search" placeholder="${t('search')}" aria-label="${t('search')}"></div>
          <button class="tab mine" id="atmine" hidden></button>
        </div>
        <div class="deck" id="atdeck"></div>
      </section>

      <section class="pv" id="atpv"></section>
    </div>
    <div class="burst" id="atburst"></div>`;
  }

  /* -------------------------------------------------------------------- rail */
  function renderFileCard() {
    const nameEl = S.el.querySelector('#atfname');
    const metaEl = S.el.querySelector('#atfmeta');
    const sel = S.el.querySelector('#atsrc');
    if (!nameEl) return;
    const cur = S.srcId && S.ds ? S.ds : null;
    if (cur) {
      nameEl.textContent = cur.name || '—';
      metaEl.textContent = `${A.N(cur.rows.length)} ${t('rows')} · ${A.N(cur.cols.length)} ${t('cols')}`;
    } else {
      nameEl.textContent = t('pick');
      metaEl.textContent = '';
    }
    if (sel) {
      const want = S.srcId ? sourceOptions(S.srcId) : '';
      sel.innerHTML = `<option value="">${t('pick')}</option>` + want;
      sel.value = S.srcId || '';
    }
  }

  function renderCombo() {
    const el = S.el.querySelector('#atcombo');
    if (!el) return;
    const cards = deckCards();
    const rows = S.chain.map((st, i) => {
      const c = cards.find(x => x.id === st.card);
      const label = c ? lab(c.label) || c.label.fr : st.card;
      const sub = stepParams(st, c);
      return `<div class="step ${st.off ? 'off' : ''}" draggable="true" data-i="${i}" style="--c:${(c && c.color) || 'var(--brand)'}">
        <span class="num">${i + 1}</span><span class="se" aria-hidden="true">${emojiFor(c)}</span>
        <div class="txt"><b>${A.esc(label)}</b>${sub ? `<span>${A.esc(sub)}</span>` : ''}</div>
        <div class="ops">
          <button data-off="${i}" title="${st.off ? t('resume') : t('pause')}">${st.off ? '▶' : '❚❚'}</button>
          <button data-del="${i}" title="${t('remove')}">${A.icon('x')}</button>
        </div></div>`;
    }).join('');
    const live = S.chain.filter(x => !x.off).length;
    el.innerHTML = `<div class="c-head"><b>🔗 ${t('combo')}${S.chain.length ? ' · ' + S.chain.length : ''}</b>${live >= 2 ? `<span class="cx${live >= 5 ? ' hot' : ''}">${t('comboX').replace('{n}', live)}</span>` : ''}
        ${S.chain.length ? `<button id="atreset">${t('reset')}</button>` : ''}</div>
      <div class="steps" id="atstrip">${rows || `<div class="steps-empty">${t('emptyCombo')}</div>`}</div>
      <div class="c-foot">
        <button id="atrun" class="primary" ${S.ds && S.chain.length && A.can('agent') ? '' : 'disabled'}>▶ ${t('play')}</button>
        <button id="atsave" ${S.chain.length && A.can('agent') ? '' : 'disabled'}>⭐ ${t('saveCard')}</button>
      </div>`;
    wireCombo();
  }

  function stepParams(st, c) {
    if (!c || !c.params || !c.params.length) return '';
    const parts = [];
    for (const p of c.params) {
      const v = st.p && st.p[p.k];
      if (v == null || v === '') continue;
      if (p.type === 'col') parts.push(colName(v));
      else if (p.type === 'ocol' || p.type === 'oval') parts.push(colNameIn(S.otherDs, v));
      else if (p.type === 'cols') parts.push((v || []).length + ' ' + t('cols'));
      else parts.push(String(v).slice(0, 18));
    }
    return parts.join(' · ');
  }
  function colNameIn(ds, code) {
    if (!ds) return code;
    const c = ds.cols.find(x => x.c === code);
    return c ? c.name : code;
  }
  function colName(code) {
    if (!S.ds) return code;
    const c = S.ds.cols.find(x => x.c === code);
    return c ? c.name : code;
  }

  // The engine flags repeated values in every column and plays whole-row "Doublons" for each.
  // Repeats are normal in a category column (Service, Commune): keep a duplicate suggestion only for
  // identifier-like columns (mostly unique values) and play "Doublons sur une colonne" on that column.
  function tidySuggest(list) {
    const out = [];
    for (const s of list) {
      if (s.card !== 'dedupe') { out.push(s); continue; }
      if (!S.ds || !s.col) continue;
      const i = S.ds.cols.findIndex(c => c.c === s.col.c); if (i < 0) continue;
      const vals = S.ds.rows.slice(0, 500).map(r => r[i]).filter(v => v != null && String(v).trim() !== '');
      const distinct = new Set(vals.map(v => C.fold(v))).size;
      // un identifiant n'a pas d'espace : « Agent 5 » est un nom, le dédupliquer supprimerait
      // une vraie personne qui porte le même nom.
      const tokenRatio = vals.filter(v => !/\s/.test(String(v).trim())).length / vals.length;
      if (vals.length >= 5 && distinct >= vals.length * 0.9 && tokenRatio >= 0.9) {
        out.push({ ...s, card: 'dedupeCol', p: { col: s.col.c } });
      }
    }
    return out;
  }
  function renderSuggest() {
    const el = S.el.querySelector('#atsugg');
    if (!el) return;
    const head = `<h4>${t('suggest')}</h4>`;
    if (!S.ds) { el.innerHTML = head + `<div class="sg-none">${t('noSuggest')}</div>`; return; }
    const sugs = tidySuggest(C.suggest(S.ds)).slice(0, 6);
    el.innerHTML = head + (sugs.length
      ? `<div class="sg">${sugs.map((s, i) => {
        const c = C.get(s.card);
        const label = c ? lab(c.label) || c.label.fr : s.card;
        return `<button data-sugg="${i}"><i></i><div>${A.esc(label)}<br><span>${A.esc(lab(s.why))}</span></div></button>`;
      }).join('')}</div>`
      : `<div class="sg-none">${t('noSuggest')}</div>`);
    el.querySelectorAll('[data-sugg]').forEach(b => b.onclick = () => { const s = sugs[Number(b.dataset.sugg)]; addStep(s.card, s.p); });
  }

  /* ------------------------------------------------------------------- cartes */
  function renderTabs() {
    const el = S.el.querySelector('#attabs');
    if (!el) return;
    const cards = deckCards();
    const gc = id => ((C.GROUPS.find(g => g.id === id) || {}).color) || (cards.find(c => c.group === id) || {}).color || 'var(--brand)';
    const tab = (id, label, n) => `<button class="tab ${S.tab === id ? 'on' : ''}" data-tab="${id}" style="--c:${id === 'all' ? 'var(--brand)' : gc(id)}"><span class="te" aria-hidden="true">${id === 'all' ? '🃏' : GROUP_EMOJI[id] || '🃏'}</span>${A.esc(label)}<b>${n}</b></button>`;
    const groups = C.GROUPS.filter(g => cards.some(c => c.group === g.id && !c.custom));
    el.innerHTML = tab('all', t('all'), cards.length)
      + groups.map(g => tab(g.id, lab(g.label) || g.id, cards.filter(c => c.group === g.id && !c.custom).length)).join('');
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; paint(); });
    const mine = S.el.querySelector('#atmine');
    const custom = cards.filter(c => c.custom).length;
    if (mine) {
      mine.innerHTML = `${A.esc(t('custom'))}<b>${custom}</b>`;
      mine.classList.toggle('mine', true);
      mine.classList.toggle('on', S.tab === 'custom');
      mine.hidden = !custom;
      if (S.tab === 'custom' && !custom) S.tab = 'all';
    }
  }

  function renderDeck() {
    const el = S.el.querySelector('#atdeck');
    if (!el) return;
    const cards = deckCards();
    const q = (S.q || '').trim().toLowerCase();
    const hit = c => {
      if (!q) return true;
      const l = (lab(c.label) || '').toLowerCase();
      const d = (lab(c.desc) || '').toLowerCase();
      return l.includes(q) || d.includes(q) || String(c.id).toLowerCase().includes(q);
    };
    let list = cards.filter(hit);
    if (S.tab === 'custom') list = list.filter(c => c.custom);
    else if (S.tab !== 'all') list = list.filter(c => c.group === S.tab);
    if (!list.length) { el.innerHTML = `<div class="deck-empty">${t('noResult')}</div>`; return; }
    let h = '';
    if (S.tab === 'all') {
      for (const g of C.GROUPS) {
        const sub = list.filter(c => c.group === g.id && !c.custom);
        if (!sub.length) continue;
        h += `<div class="grp"><h4>${A.esc(lab(g.label) || g.id)}</h4></div>` + sub.map(cardHTML).join('');
      }
      const custom = list.filter(c => c.custom);
      if (custom.length) h += `<div class="grp"><h4>${t('custom')}</h4></div>` + custom.map(cardHTML).join('');
    } else {
      h = list.map(cardHTML).join('');
    }
    el.innerHTML = h;
  }
  function cardHTML(c) {
    const seen = S.prog.used.includes(c.id);
    const label = lab(c.label) || c.label.fr;
    const dsc = lab(c.desc);
    return `<article class="acard ${c.custom ? 'saved' : ''}${seen ? '' : ' fresh'}" data-id="${A.esc(c.id)}" draggable="true" title="${A.esc(label)}${dsc ? ' — ' + A.esc(dsc) : ''}" style="--c:${c.color || 'var(--brand)'}">
      <span class="art" aria-hidden="true"><span class="emo">${emojiFor(c)}</span></span>
      ${seen ? '' : `<span class="ribbon" title="${t('fresh')}">${t('newTag')}</span>`}
      <b>${A.esc(label)}</b>${dsc ? `<p>${A.esc(dsc)}</p>` : ''}
    </article>`;
  }

  /* ------------------------------------------------------- panneau de données */
  function renderPreview() {
    const el = S.el.querySelector('#atpv');
    if (!el) return;
    if (!S.ds) {
      el.innerHTML = `<div class="pv-head"><h3>${t('preview')}</h3></div><div class="pv-empty">${t('pickT')}</div>`;
      return;
    }
    const { ds, err } = applyChain();
    if (err) {
      el.innerHTML = `<div class="pv-head"><h3>${t('preview')}</h3></div>
        <div class="pv-err">${t('err')} <code>${A.esc(err.message)}</code></div>`;
      return;
    }
    const before = S.ds.rows.length, after = ds.rows.length;
    const newCols = new Set(ds.cols.filter(c => !S.ds.cols.some(o => o.name === c.name)).map(c => c.c));
    const show = ds.rows.slice(0, 200);
    const cls = after > before ? 'up' : after < before ? 'down' : '';
    el.innerHTML = `<div class="pv-head">
        <h3>${t('preview')}</h3>
        <span class="pv-stat"><b class="${cls}">${A.N(after)}</b> ${t('rows')} · <b>${A.N(ds.cols.length)}</b> ${t('cols')}</span>
        ${newCols.size ? `<span class="pv-tag">+${newCols.size} ${newCols.size > 1 ? t('cols') : t('col')}</span>` : ''}
        <div class="pv-acts">
          <button id="atundo" class="ghost" ${S.undo.length ? '' : 'disabled'}>${A.icon('x')}${t('undo')}</button>
          <button id="attbl" class="ghost" ${S.chain.length && A.can('agent') ? '' : 'disabled'}>${A.icon('table')}${t('toTable')}</button>
        </div></div>
      <div class="pv-scroll"><table>
        <thead><tr><th class="rn">#</th>${ds.cols.map(c => `<th>${newCols.has(c.c) ? '<i class="cdot"></i>' : ''}${A.esc(c.name)}</th>`).join('')}</tr></thead>
        <tbody>${show.map((r, i) => `<tr><td class="rn">${i + 1}</td>${ds.cols.map((c, j) => `<td class="${c.type === 'number' ? 'mono' : ''}">${A.esc(String(r[j] == null ? '' : r[j]).slice(0, 120))}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <div class="pv-foot"><span class="note">${t('limitNote').replace('{n}', A.N(S.limit))}</span></div>`;
    const un = el.querySelector('#atundo'); if (un) un.onclick = undo;
    const tb = el.querySelector('#attbl'); if (tb) tb.onclick = makeTable;
  }

  function renderLevel() {
    const d = S.el.querySelector('#atlvl');
    if (!d) return;
    const lv = levelOf(S.prog.xp), nxt = LEVELS.find(l => l[0] > S.prog.xp);
    const pct = nxt ? Math.round((S.prog.xp - lv[0]) / (nxt[0] - lv[0]) * 100) : 100;
    const idx = LEVELS.indexOf(lv) + 1, found = S.prog.used.filter(id => C.CARDS.some(c => c.id === id)).length;
    d.querySelector('summary').innerHTML = `<span class="medal">${idx}</span>
      <span class="lv-t"><b>${A.esc(lv[1][L()] || lv[1][0])}</b><span class="mini"><i style="width:${pct}%"></i></span>
        <span class="xp">${A.N(S.prog.xp)}${nxt ? ' / ' + A.N(nxt[0]) : ''} ${t('xp')} · ${nxt ? t('nextLvl') : t('maxLvl')}</span></span>
      <span class="hb">🃏 <b>${found}</b>/${C.CARDS.length} <i>${t('cardsFound')}</i></span>
      <span class="hb">🏆 <b>${S.prog.trophies.length}</b>/${TROPHIES.length} <i>${t('trophies')}</i></span>`;
    d.querySelector('#atlvlpop').innerHTML = `<h5>${t('trophies')} · ${S.prog.trophies.length}/${TROPHIES.length}</h5>
      <div class="troph">${TROPHIES.map(([id, , fr, ar]) => `<span class="${S.prog.trophies.includes(id) ? 'on' : ''}" title="${A.esc(L() ? ar : fr)}"><em>${S.prog.trophies.includes(id) ? TROPHY_EMOJI[id] || '🏆' : '🔒'}</em><small>${A.esc(L() ? ar : fr)}</small></span>`).join('')}</div>`;
  }

  // Le HUD (niveau/XP) change la hauteur du bloc : la colonne de travail doit se caler sur la
  // place réelle qui reste sous lui, sinon elle dépasse le bas de l'écran.
  function syncTop() {
    const at = S.el && S.el.querySelector('#atroot');
    if (!at) return;
    const top = Math.round(at.getBoundingClientRect().top + window.scrollY);
    at.style.setProperty('--atTop', top + 'px');
  }

  function paint() {
    if (!S.el) return;
    renderFileCard(); renderCombo(); renderSuggest(); renderTabs(); renderDeck(); renderPreview(); renderLevel();
    syncTop();
  }

  /* -------------------------------------------------------------- combo ops */
  function snapshot() { S.undo.push(JSON.stringify(S.chain)); if (S.undo.length > 40) S.undo.shift(); }
  function undo() {
    if (!S.undo.length) return;
    S.chain = JSON.parse(S.undo.pop()); paint();
  }
  function addStep(cardId, p) {
    snapshot();
    const c = C.get(cardId, { saved: S.saves });
    if (!c) return;
    S.chain.push({ card: cardId, p: p || autoParams(c), off: false });
    markUsed(cardId);
    if (S.chain.filter(x => !x.off).length % 3 === 0) burst('COMBO ×' + S.chain.filter(x => !x.off).length);
    paint(); saveProg();
  }
  function autoParams(c) {
    const p = C.defaults(c);
    if (!S.ds) return p;
    for (const prm of c.params || []) {
      if (prm.type === 'col' && !p[prm.k]) {
        const guess = guessCol(c.id, prm.k);
        if (guess) p[prm.k] = guess;
      }
    }
    return p;
  }
  function guessCol(cardId, k) {
    const cols = S.ds.cols;
    const pick = re => { const c = cols.find(c => re.test(c.name)); return c && c.c; };
    if (k === 'col' || k === 'a') {
      if (/^(age|extract|dateFmt|daysBetween|toDate|countByYear)$/.test(cardId)) return pick(/date|naissance|né|born|تاريخ/i) || (cols.find(c => c.type === 'date') || {}).c;
      if (/^(roundCol|toNumber|percent|groupSum|arith)$/.test(cardId)) return (cols.find(c => c.type === 'number') || {}).c;
      if (cardId === 'maskNin') return pick(/nin|nni|identifiant|رقم/i);
      if (cardId === 'joinLeft' || cardId === 'joinInner' || cardId === 'lookup') return guessJoin();
      return pick(/email|mail|nom|name|ville|city/i) || (cols[0] || {}).c;
    }
    if (k === 'val') return (cols.find(c => c.type === 'number') || {}).c;
    return null;
  }
  function guessJoin() {
    if (!S.otherDs || !S.ds) return null;
    const g = C.guessKey(S.ds, S.otherDs);
    return g ? g.col : null;
  }
  function markUsed(id) { if (!S.prog.used.includes(id)) { S.prog.used.push(id); S.prog.xp += 10; float('+10 ' + t('xp')); } }
  function float(txt, cls) {
    const d = document.createElement('div'); d.className = 'xpfloat ' + (cls || ''); d.textContent = txt;
    document.body.appendChild(d); setTimeout(() => d.remove(), 1400);
  }
  function confetti() {
    const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    const cs = ['#0e7a62', '#0ea5e9', '#f59e0b', '#ec4899', '#8b5cf6', '#22c55e'];
    for (let i = 0; i < 60; i++) { const p = document.createElement('i'); p.style.insetInlineStart = (Math.random() * 100) + '%'; p.style.background = cs[i % cs.length]; p.style.animationDelay = (Math.random() * .4) + 's'; p.style.animationDuration = (1.5 + Math.random() * 1.2) + 's'; box.appendChild(p); }
    document.body.appendChild(box); setTimeout(() => box.remove(), 3200);
  }
  function burst(txt) {
    const b = S.el && S.el.querySelector('#atburst'); if (!b) return;
    b.innerHTML = `<span>🔥 ${A.esc(txt)}</span>`;
    setTimeout(() => { b.innerHTML = ''; }, 950);
    S.combos++;
  }
  async function saveProg() {
    S.prog.level = levelOf(S.prog.xp)[1][0];
    const grp = new Set(S.prog.used.map(id => (C.get(id, { saved: S.saves }) || {}).group).filter(Boolean));
    const ctx = { xp: S.prog.xp, used: S.prog.used, combos: S.combos, runs: S.runs, saves: S.saves.length, groups: { clean: grp.has('clean'), find: grp.has('find'), join: grp.has('join') } };
    for (const [id, fn, fr] of TROPHIES) if (!S.prog.trophies.includes(id) && fn(ctx)) { S.prog.trophies.push(id); A.toast('🏆 ' + fr, 'good'); }
    try { await A.api('POST', '/game/progress', { xp: S.prog.xp, level: String(levelOf(S.prog.xp)[1]), used: S.prog.used, trophies: S.prog.trophies }); } catch (e) { }
  }

  /* ------------------------------------------------------- feuille d'une carte */
  function openCard(id, init) {
    const c = C.get(id, { saved: S.saves });
    if (!c) return;
    if (c.custom) { addStep(id, {}); return; }
    if (!S.ds) { A.toast(t('needFile')); return; }
    if (!(c.params || []).length) { addStep(c.id, {}); return; }
    const p = Object.assign(autoParams(c), init || {});
    const fields = [];
    if (c.group === 'join') {
      fields.push(`<div class="fld"><label>${t('other')}</label><select id="cat"><option value="">—</option>${sourceOptions(S.otherId)}</select></div>`);
    }
    for (const prm of c.params || []) {
      const v = p[prm.k] != null ? p[prm.k] : (prm.def != null ? prm.def : '');
      if (prm.type === 'col') {
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><select data-k="${prm.k}">${S.ds.cols.map(x => `<option value="${x.c}"${x.c === v ? ' selected' : ''}>${A.esc(x.name)}</option>`).join('')}</select></div>`);
      } else if (prm.type === 'ocol' || prm.type === 'oval') {
        const cols = S.otherDs ? S.otherDs.cols : [];
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><select data-k="${prm.k}">${cols.length ? cols.map(x => `<option value="${x.c}"${x.c === v ? ' selected' : ''}>${A.esc(x.name)}</option>`).join('') : `<option value="">${t('needOther')}</option>`}</select></div>`);
      } else if (prm.type === 'cols') {
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><span class="chips">${S.ds.cols.map(x => `<label><input type="checkbox" data-k="${prm.k}" value="${x.c}" ${(v || []).includes(x.c) ? 'checked' : ''}>${A.esc(x.name)}</label>`).join('')}</span></div>`);
      } else if (prm.type === 'select') {
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><select data-k="${prm.k}">${(prm.options || []).map(o => `<option value="${o.v}"${String(o.v) === String(v) ? ' selected' : ''}>${A.esc(lab(o.l))}</option>`).join('')}</select></div>`);
      } else if (prm.type === 'number') {
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><input type="number" data-k="${prm.k}" value="${A.esc(v)}"></div>`);
      } else {
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><input type="text" data-k="${prm.k}" value="${A.esc(v)}"></div>`);
      }
    }
    if (c.id === 'magic') {
      fields.push(`<div class="fld"><label>${t('formula')}</label><div class="fx">${['SI(', 'ARRONDI(', 'GAUCHE(', 'DROITE(', 'ANNEE(', 'MOIS(', 'AGE(', 'CONCAT(', 'NBCAR(', 'MAJUSCULE(', 'MINUSCULE('].map(f => `<button type="button" data-fx="${f}">${f.replace('(', '')}</button>`).join('')}${S.ds.cols.slice(0, 8).map(x => `<button type="button" data-col="${A.esc(x.name)}">[${A.esc(x.name)}]</button>`).join('')}</div>
        <span class="sg-none" style="padding:0">${t('magicHelp')}</span></div>`);
    }

    const host = document.createElement('div');
    host.className = 'sheet';
    host.innerHTML = `<div class="shade"></div>
      <div class="panel-sheet" style="--c:${c.color || 'var(--brand)'}">
        <div class="sh-head"><span class="sh-art" aria-hidden="true">${emojiFor(c)}</span>
          <div><h3>${A.esc(lab(c.label))}</h3><p>${A.esc(lab(c.desc))}</p></div>
          <button class="sh-x" title="${t('cancel')}">×</button></div>
        <div class="sh-body">${fields.join('')}<div class="sh-prev" id="catp"></div></div>
        <div class="sh-foot"><button data-x>${t('cancel')}</button><button class="primary" data-ok>${t('add')}</button></div>
      </div>`;
    document.body.appendChild(host);

    const close = () => { host.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    host.querySelector('.shade').onclick = close;
    host.querySelector('.sh-x').onclick = close;
    host.querySelector('[data-x]').onclick = close;

    const read = () => {
      const p2 = {};
      host.querySelectorAll('[data-k]').forEach(e => {
        const k = e.dataset.k;
        if (e.type === 'checkbox') { p2[k] = p2[k] || []; if (e.checked) p2[k].push(e.value); }
        else p2[k] = e.type === 'number' ? Number(e.value) : e.value;
      });
      return p2;
    };
    const mini = () => {
      const box = host.querySelector('#catp');
      try {
        const out = C.apply(S.ds, [{ card: c.id, p: read() }], { other: () => S.otherDs, saved: S.saves });
        const a = S.ds.rows.length, b = out.ds.rows.length, nc = out.ds.cols.length - S.ds.cols.length;
        const sample = out.ds.rows[0] || [];
        box.innerHTML = `${t('fullReport').replace('{a}', A.N(a)).replace('{b}', A.N(b))}${nc ? ` · +${nc} ${nc > 1 ? t('cols') : t('col')}` : ''}
          <br><span class="mute">${sample.slice(-3).map(v => A.esc(String(v).slice(0, 24))).join(' · ')}</span>`;
      } catch (e) { box.textContent = t('err') + ' ' + e.message; }
    };
    host.querySelectorAll('[data-k]').forEach(e => { e.onchange = mini; e.oninput = mini; });
    if (c.id === 'magic') {
      const inp = host.querySelector('input[data-k="formula"]');
      host.querySelectorAll('[data-fx]').forEach(b => b.onclick = () => { if (inp) { inp.value += b.dataset.fx; inp.focus(); mini(); } });
      host.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { if (inp) { inp.value += '[' + b.dataset.col + ']'; inp.focus(); mini(); } });
    }
    const at = host.querySelector('#cat');
    if (at) at.onchange = async () => {
      const keep = read();
      try { await loadOther(at.value); } catch (e) { A.fail(e); return; }
      close();
      openCard(id, keep);
    };
    host.querySelector('[data-ok]').onclick = () => { const p2 = read(); close(); addStep(c.id, p2); };
    mini();
  }

  /* ---------------------------------------------------------- exécution full */
  async function runFull() {
    if (!S.ds || !S.chain.length) return;
    const name = await A.promptBox(t('namePrompt'), t('namePrompt'), (S.ds.name || 'atelier').replace(/\.[^.]+$/, '') + ' — atelier');
    if (name == null) return;
    A.toast(t('run'));
    try {
      const buf = await A.apiRaw('POST', '/game/run', { file: S.srcId, chain: S.chain, other: S.otherId || undefined, name, format: 'xlsx' });
      const blob = new Blob([buf.body], { type: 'application/octet-stream' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = buf.filename || 'atelier.xlsx';
      document.body.appendChild(a); a.click(); a.remove();
      S.runs++; S.prog.xp += 30; A.toast(t('done'), 'good'); confetti(); float('+30 ' + t('xp'), 'big'); saveProg(); paint();
    } catch (e) { A.fail(e); }
  }
  async function makeTable() {
    if (!S.ds || !S.chain.length) return;
    const name = await A.promptBox(t('namePrompt'), t('namePrompt'), (S.ds.name || 'Atelier') + ' (atelier)');
    if (name == null) return;
    try {
      const r = await A.api('POST', '/game/run', { file: S.srcId, chain: S.chain, other: S.otherId || undefined, name, toTable: name });
      A.toast(t('tableDone').replace('{n}', A.N(r.rows)), 'good');
      S.runs++; S.prog.xp += 30; confetti(); float('+30 ' + t('xp'), 'big'); saveProg();
      await loadLists(); paint();
    } catch (e) { A.fail(e); }
  }
  async function saveCombo() {
    if (!S.chain.length) return;
    const name = await A.promptBox(t('savePrompt'), t('savePrompt'), 'Mon combo ' + (S.saves.length + 1));
    if (name == null) return;
    const colors = ['#0e7a62', '#2f4b8f', '#b46f00', '#7a4bb4', '#b42318'];
    try {
      await A.api('POST', '/game/saves', { name, chain: S.chain.map(s => ({ card: s.card, p: s.p })), color: colors[S.saves.length % colors.length], icon: 'star' });
      S.saves = await A.api('GET', '/game/saves');
      S.prog.xp += 25; A.toast(t('saved'), 'good'); saveProg(); paint();
    } catch (e) { A.fail(e); }
  }

  /* ------------------------------------------------------------------ câblage */
  function wireCombo() {
    const el = S.el;
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = e => { e.stopPropagation(); snapshot(); S.chain.splice(Number(b.dataset.del), 1); paint(); });
    el.querySelectorAll('[data-off]').forEach(b => b.onclick = e => { e.stopPropagation(); snapshot(); const i = Number(b.dataset.off); S.chain[i].off = !S.chain[i].off; paint(); });
    const rs = el.querySelector('#atreset'); if (rs) rs.onclick = () => { snapshot(); S.chain = []; paint(); };
    const rn = el.querySelector('#atrun'); if (rn) rn.onclick = runFull;
    const sv = el.querySelector('#atsave'); if (sv) sv.onclick = saveCombo;
    const strip = el.querySelector('#atstrip');
    if (strip) {
      strip.addEventListener('dragover', e => e.preventDefault());
      strip.addEventListener('drop', e => {
        e.preventDefault();
        const data = e.dataTransfer.getData('text/plain') || '';
        if (data.startsWith('card:')) addStep(data.slice(5), null);
        if (data.startsWith('step:')) {
          const from = Number(data.slice(5)); const to = e.target.closest('.step');
          if (to) { const i = Number(to.dataset.i); snapshot(); const [x] = S.chain.splice(from, 1); S.chain.splice(i, 0, x); paint(); }
        }
      });
      strip.querySelectorAll('.step').forEach(st => st.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', 'step:' + st.dataset.i)));
    }
  }

  /* --------------------------------------------------------------------- page */
  async function page(main) {
    S.el = main;
    await loadLists();
    main.innerHTML = shell();
    if (!window.__atResize) {
      window.__atResize = 1;
      window.addEventListener('resize', () => { if (S.el && document.body.contains(S.el)) paint(); });
    }

    const openBtn = main.querySelector('#atopen'), fileIn = main.querySelector('#atfile'), sel = main.querySelector('#atsrc');
    openBtn.onclick = () => fileIn.click();
    fileIn.onchange = async () => {
      const f = fileIn.files[0]; if (!f) return;
      try {
        A.toast(t('run'));
        const r = await A.apiRaw('POST', '/game/open', f, { 'x-filename': encodeURIComponent(f.name) });
        const j = JSON.parse(new TextDecoder().decode(r.body));
        await loadLists();
        await loadSrc('f:' + j.file);
      } catch (e) { A.fail(e); }
    };
    sel.onchange = () => loadSrc(sel.value);

    const deck = main.querySelector('#atdeck');
    deck.onclick = e => { const card = e.target.closest('.acard'); if (card) openCard(card.dataset.id); };
    deck.addEventListener('dragstart', e => {
      const card = e.target.closest('.acard');
      if (card) e.dataTransfer.setData('text/plain', 'card:' + card.dataset.id);
    });
    const q = main.querySelector('#atq');
    q.oninput = () => { S.q = q.value; renderDeck(); };
    const mine = main.querySelector('#atmine'); if (mine) mine.onclick = () => { S.tab = S.tab === 'custom' ? 'all' : 'custom'; paint(); };

    document.onkeydown = e => {
      if (!document.body.contains(main)) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && S.undo.length) { e.preventDefault(); undo(); }
    };

    if (!S.srcId && hasSources()) {
      const first = S.files.length ? 'f:' + S.files[0].id : 't:' + S.tables[0].id;
      await loadSrc(first);
    } else {
      paint();
    }
  }

  window.SahlAtelier = { page, state: () => S };
})();
