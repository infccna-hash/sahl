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
    download: ['Télécharger', 'تنزيل'],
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
    forYou: ['Pour toi', 'لك'],
    replay: ['Rejouer ma dernière recette', 'إعادة آخر وصفة'],
    replayN: ['{n} cartes · {d}', '{n} بطاقات · {d}'],
    missions: ['Missions', 'المهام'],
    missionDone: ['Mission accomplie !', 'تمت المهمة!'],
    allDone: ['Toutes les missions sont faites. Bravo !', 'أنجزت كل المهام. أحسنت!'],
    stepView: ['Aperçu après l’étape {n}', 'المعاينة بعد الخطوة {n}'],
    seeFinal: ['Voir le résultat final', 'عرض النتيجة النهائية'],
    stepHint: ['Touchez une étape pour voir le fichier juste après elle.', 'المس خطوة لرؤية الملف بعدها مباشرة.'],
    missingCol: ['Colonne « {x} » introuvable à cette étape', 'العمود «{x}» غير موجود في هذه الخطوة'],
    stepFail: ['Cette carte n’a pas pu s’appliquer : {x}', 'تعذر تطبيق هذه البطاقة: {x}'],
    badSteps: ['{n} carte(s) du combo ont un souci : elles sont ignorées dans l’aperçu.', '{n} بطاقة في التسلسل فيها مشكلة: تم تجاهلها في المعاينة.'],
    manyTrophies: ['{n} nouveaux trophées : {x}', '{n} كؤوس جديدة: {x}'],
    cardsLbl: ['cartes', 'بطاقات'],
    // croiser
    crossBtn: ['Croiser avec un autre fichier', 'المقارنة مع ملف آخر'],
    crossT: ['Croiser deux fichiers', 'مقارنة ملفين'],
    crossWith: ['Avec le fichier', 'مع الملف'],
    crossPick: ['Choisissez le deuxième fichier', 'اختر الملف الثاني'],
    crossUp: ['Envoyer un fichier', 'إرسال ملف'],
    keyHere: ['Colonne commune, ici', 'العمود المشترك هنا'],
    keyThere: ['Colonne commune, dans l’autre', 'العمود المشترك في الآخر'],
    cmpHere: ['Comparer ici', 'المقارنة هنا'],
    cmpThere: ['avec, dans l’autre', 'مع، في الآخر'],
    segBoth: ['Dans les deux', 'في الاثنين'],
    segA: ['Seulement ici', 'هنا فقط'],
    segB: ['Seulement dans l’autre', 'في الآخر فقط'],
    segC: ['Valeurs différentes', 'قيم مختلفة'],
    segNote: ['Comptés sur les {n} premières lignes de chaque fichier ; le résultat final se calcule sur tout le fichier.', 'محسوبة على أول {n} سطر من كل ملف؛ النتيجة النهائية تُحسب على الملف كله.'],
    addBoth: ['Garder ceux qui sont dans les deux (avec les colonnes de l’autre)', 'الاحتفاظ بالموجودين في الاثنين (مع أعمدة الآخر)'],
    addA: ['Garder ceux qui manquent dans l’autre', 'الاحتفاظ بالغائبين عن الآخر'],
    addB: ['Ouvrir l’autre fichier et garder ceux qui manquent ici', 'فتح الملف الآخر والاحتفاظ بالغائبين هنا'],
    addC: ['Garder les lignes aux valeurs différentes', 'الاحتفاظ بالأسطر ذات القيم المختلفة'],
    swapAsk: ['Cela ouvre l’autre fichier comme fichier principal et remplace votre combo. Continuer ?', 'سيفتح هذا الملف الآخر كملف رئيسي ويستبدل تسلسلك. متابعة؟'],
    noKey: ['Aucune colonne commune trouvée : choisissez-les vous-même.', 'لم يُعثر على عمود مشترك: اخترهما بنفسك.'],
    close: ['Fermer', 'إغلاق'],
    here: ['ici', 'هنا'], there: ['autre', 'الآخر'],
    // colonnes
    colFilter: ['Filtrer par valeur…', 'تصفية حسب القيمة…'],
    fvT: ['Filtrer « {c} »', 'تصفية «{c}»'], fvSub: ['Cochez les valeurs à garder (ou à enlever).', 'حدّد القيم المراد الاحتفاظ بها (أو حذفها).'],
    fvSearch: ['Chercher une valeur…', 'ابحث عن قيمة…'], fvAll: ['Tout cocher', 'تحديد الكل'], fvNone: ['Tout décocher', 'إلغاء الكل'],
    fvKeep: ['Garder les cochées ({n})', 'الاحتفاظ بالمحدّدة ({n})'], fvDrop: ['Enlever les cochées', 'حذف المحدّدة'],
    fvEmpty: ['(vide)', '(فارغ)'], fvMore: ['Autres filtres : contient, commence par, entre…', 'تصفيات أخرى: يحتوي، يبدأ بـ، بين…'],
    fvSample: ['Valeurs trouvées dans les {n} premières lignes ; le filtre s’applique à tout le fichier.', 'القيم الموجودة في أول {n} سطر؛ التصفية تُطبّق على الملف كله.'],
    fvDistinct: ['{n} valeurs différentes', '{n} قيمة مختلفة'], fvShown: ['{n} affichées — cherchez pour voir les autres', '{n} معروضة — ابحث لرؤية البقية'],
    fvNot: ['sauf', 'ما عدا'],
    fvLabel: ['Filtre par valeurs', 'تصفية حسب القيم'],
    recipes: ['Combos prêts', 'تسلسلات جاهزة'], recipeSub: ['Un travail courant en un clic. Les colonnes sont devinées ; vérifiez-les puis jouez.', 'عمل شائع بنقرة واحدة. الأعمدة مُخمّنة؛ تحقق منها ثم العب.'],
    recipePlay: ['Jouer ce combo ({n} cartes)', 'تشغيل هذا التسلسل ({n} بطاقات)'], recipeCards: ['{n} cartes', '{n} بطاقات'], recipeAdded: ['Combo ajouté !', 'أُضيف التسلسل!'],
    roleWhich: ['Quelle colonne ?', 'أي عمود؟'], recipeSteps: ['Ce que fait ce combo', 'ماذا يفعل هذا التسلسل'],
    role_id: ['Identifiant (code, matricule, n° dossier)', 'المعرّف (رمز، رقم تسجيل، رقم ملف)'], role_name: ['Nom', 'الاسم'], role_date: ['Date', 'التاريخ'], role_dob: ['Date de naissance', 'تاريخ الميلاد'],
    role_num: ['Montant / nombre', 'المبلغ / الرقم'], role_cat: ['Catégorie (état, commune, service…)', 'الفئة (الحالة، البلدية، المصلحة…)'], role_cat2: ['Deuxième catégorie', 'الفئة الثانية'],
    role_phone: ['Téléphone', 'الهاتف'], role_email: ['E-mail', 'البريد الإلكتروني'],
    fvAlso: ['aussi écrit : {x}', 'مكتوبة أيضاً: {x}'], colOnly: ['Garder = « {v} »', 'الاحتفاظ بـ = «{v}»'], colNotEmpty: ['Garder les cases remplies', 'الاحتفاظ بالخانات المملوءة'],
    colAsc: ['Trier A → Z / petit → grand', 'ترتيب تصاعدي'], colDesc: ['Trier Z → A / grand → petit', 'ترتيب تنازلي'], colTrim: ['Enlever les espaces', 'حذف الفراغات'],
    colRename: ['Renommer…', 'إعادة تسمية…'], colCount: ['Compter chaque valeur', 'عدّ كل قيمة'], colDistinct: ['Valeurs distinctes', 'القيم المختلفة'], colDrop: ['Supprimer la colonne', 'حذف العمود'],
    colTip: ['Touchez un titre de colonne pour la filtrer, la trier ou la supprimer.', 'المس عنوان عمود لتصفيته أو ترتيبه أو حذفه.'],
    // mes cartes
    editCard: ['Modifier ma carte', 'تعديل بطاقتي'], delCard: ['Supprimer ma carte', 'حذف بطاقتي'], delAsk: ['Supprimer la carte « {n} » ?', 'حذف البطاقة «{n}»؟'],
    cardName: ['Nom', 'الاسم'], cardPic: ['Image', 'الصورة'], cardColor: ['Couleur', 'اللون'], cardSteps: ['Ses cartes', 'بطاقاتها'],
    useMine: ['Remplacer par mon combo actuel ({n} cartes)', 'استبدالها بتسلسلي الحالي ({n} بطاقات)'], putInCombo: ['Mettre ses cartes dans mon combo', 'وضع بطاقاتها في تسلسلي'],
    saveBtn: ['Enregistrer', 'حفظ'], cardEdited: ['Carte modifiée.', 'تم تعديل البطاقة.'], cardDeleted: ['Carte supprimée.', 'تم حذف البطاقة.'],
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
    fillDown: '⬇️', phoneDz: '📞', padZeros: '0️⃣', mapValues: '🗺️', emailFix: '📧', greater: '⬆️', less: '⬇️', dateAfter: '⏩', dateBefore: '⏪', ageOver: '🧓', endsWith: '🔚', sampleN: '🎲', topN: '🏆', keepLatest: '🕰️',
    rankCol: '🥇', unpivot: '🧱', headerRow: '🪜', colsEqual: '⚖️', ifThen: '🚦', buckets: '📶', runningTotal: '📈', sumCols: '➕', countOf: '🔁', lenCol: '📏', groupCalcCol: '🧺', groupStats: '📊', pivot: '🧊',
    groupCount: '🍰', groupSum: '🧺', distinct: '💎', topValues: '🏆', totalRow: '🧾', countAll: '🔢', profile: '🩺', countByYear: '📅', splitByValue: '🗂️',
  };
  const TROPHY_EMOJI = { first: '🎉', ten: '🔟', all: '👑', combo3: '🔥', combo5: '⚡', run1: '📦', run10: '🚚', save1: '⭐', save5: '🌟', xp500: '💪', xp2000: '🦾', cleaner: '🧹', hunter: '🕵️', joiner: '🧩', legend: '🐉' };
  // L'icône d'une carte Perso vient de l'utilisateur : on ne garde que les caractères non ASCII,
  // ce qui interdit < > & " ' et tout balisage, sans casser les emoji.
  const cleanIcon = v => String(v == null ? '' : v).replace(/[\x00-\x7f]/g, '').slice(0, 8);
  const emojiFor = c => (c && (CARD_EMOJI[c.id] || (c.custom ? (cleanIcon(c.icon) || '⭐') : GROUP_EMOJI[c.group]))) || '🃏';
  const safeColor = v => (/^#[0-9a-f]{3,8}$/i.test(String(v || '')) ? v : 'var(--brand)');
  const GROUP_ICON = { clean: 'clean', find: 'search', order: 'log', cols: 'table', calc: 'chart', join: 'cross', sum: 'chart', out: 'download' };
  const iconFor = c => GROUP_ICON[c.group] || 'cards';

  const S = {
    files: [], tables: [], saves: [], ds: null, srcId: '', otherId: '', otherDs: null,
    chain: [], undo: [], prog: { xp: 0, level: 'Débutant', used: [], trophies: [] },
    runs: 0, combos: 0, limit: 2000, el: null, tab: 'for', q: '', focus: -1, errs: {}, cross: null, wantCross: false, names: {},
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
    S.srcId = id; S.ds = null; S.chain = []; S.focus = -1; S.otherId = ''; S.otherDs = null;
    if (!id) { paint(); return; }
    const r = await A.api('GET', '/game/data?limit=' + S.limit + '&file=' + encodeURIComponent(id));
    S.ds = { cols: r.cols, rows: r.rows, name: r.name };
    if (S.wantCross) { openCross(); return; }
    paint();
  }
  async function loadOther(id) {
    S.otherId = id; S.otherDs = null;
    if (!id) return;
    const r = await A.api('GET', '/game/data?limit=' + S.limit + '&file=' + encodeURIComponent(id));
    S.otherDs = { cols: r.cols, rows: r.rows, name: r.name };
  }

  /* ------------------------------------------------------------------ aperçu */
  // Column codes a step points at (its own parameters), to name a missing column instead of failing silently.
  function stepCols(st) {
    const c = C.get(st.card, { saved: S.saves }); const out = [];
    for (const p of paramsOf(c)) {
      const v = st.p && st.p[p.k];
      if (p.type === 'col' && v) out.push(v);
      if (p.type === 'cols' && Array.isArray(v)) out.push(...v);
    }
    return out;
  }
  // Runs the combo one card at a time. upto = index of the last step to apply (-1 = all).
  function applyChain(base, upto) {
    const src = base || S.ds;
    if (!src) return { ds: null, err: null, errs: {} };
    const ctx = { other: () => S.otherDs, saved: S.saves, preview: true };
    let cur = src; const errs = {};
    const last = upto == null || upto < 0 ? S.chain.length - 1 : Math.min(upto, S.chain.length - 1);
    for (let i = 0; i <= last; i++) {
      const st = S.chain[i]; if (!st || st.off) continue;
      const miss = stepCols(st).find(code => !cur.cols.some(c => c.c === code));
      if (miss) { const nm = (S.ds && S.ds.cols.find(c => c.c === miss) || {}).name || S.names[miss] || miss; errs[i] = t('missingCol').replace('{x}', nm); continue; }
      try { cur = C.apply(cur, [st], ctx).ds; for (const c of cur.cols) S.names[c.c] = c.name; } catch (e) { errs[i] = t('stepFail').replace('{x}', e.message); }
    }
    if (upto == null || upto < 0) S.errs = errs;
    return { ds: cur, err: null, errs };
  }
  const deckCards = () => C.list({ saved: S.saves });
  // 14 "cell" cards (trim, upper, lower, accents, digits, replace, fill…) work on p.col but do not declare it:
  // without this they were played with no column and changed nothing.
  const COL_PARAM = { k: 'col', type: 'col', label: { fr: 'Colonne', ar: 'العمود' } };
  const paramsOf = c => (!c ? [] : c.needs === 'col' && !(c.params || []).some(p => p.k === 'col') ? [COL_PARAM, ...(c.params || [])] : (c.params || []));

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
          <button class="crossbtn" id="atcross">⚔️ ${t('crossBtn')}</button>
        </div>
        <section class="combo" id="atcombo"></section>
        <section class="quests" id="atquests"></section>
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
    <div class="burst" id="atburst"></div><div class="mbar" id="atmbar" hidden></div>`;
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
      const label = st.card === 'regex' && st.p && Array.isArray(st.p._vals) ? '🔍 ' + t('fvLabel') : c ? lab(c.label) || c.label.fr : st.card;
      const sub = stepParams(st, c);
      const er = S.errs[i];
      return `<div class="step ${st.off ? 'off' : ''}${er ? ' err' : ''}${S.focus === i ? ' focus' : ''}" draggable="true" data-i="${i}" data-view="${i}" style="--c:${safeColor(c && c.color)}" title="${A.esc(t('stepHint'))}">
        <span class="num">${i + 1}</span><span class="se" aria-hidden="true">${emojiFor(c)}</span>
        <div class="txt"><b>${A.esc(label)}</b>${sub ? `<span>${A.esc(sub)}</span>` : ''}${er ? `<em class="serr">⚠ ${A.esc(er)}</em>` : ''}</div>
        <div class="ops">
          <button data-off="${i}" title="${st.off ? t('resume') : t('pause')}">${st.off ? '▶' : '❚❚'}</button>
          <button data-del="${i}" title="${t('remove')}">${A.icon('x')}</button>
        </div></div>`;
    }).join('');
    const live = S.chain.filter(x => !x.off).length;
    el.innerHTML = `<div class="c-head"><b>🔗 ${t('combo')}${S.chain.length ? ' · ' + S.chain.length : ''}</b>${live >= 2 ? `<span class="cx${live >= 5 ? ' hot' : ''}">${t('comboX').replace('{n}', live)}</span>` : ''}
        ${S.chain.length ? `<button id="atreset">${t('reset')}</button>` : ''}</div>
      <div class="steps" id="atstrip">${rows || `<div class="steps-empty">${t('emptyCombo')}</div>${lastRecipe() && S.ds ? `<button class="replay" id="atreplay">🔁 ${t('replay')}<small>${A.esc(t('replayN').replace('{n}', lastRecipe().chain.length).replace('{d}', new Date(lastRecipe().at).toLocaleDateString(L() ? 'ar-DZ' : 'fr-FR')))}</small></button>` : ''}`}</div>
      <div class="c-foot">
        <button id="atrun" class="primary" ${S.ds && S.chain.length && A.can('agent') ? '' : 'disabled'}>▶ ${t('play')}</button>
        <button id="atsave" ${S.chain.length && A.can('agent') ? '' : 'disabled'}>⭐ ${t('saveCard')}</button>
      </div>`;
    // phones: a bar that stays at the bottom with the combo size and the play button
    const mb = S.el.querySelector('#atmbar');
    if (mb) { mb.hidden = !S.chain.length; mb.innerHTML = `<b>🔗 ${S.chain.length} ${t('cardsLbl')}</b><button data-tocombo>${t('combo')}</button><button class="primary" data-mrun ${S.ds && S.chain.length && A.can('agent') ? '' : 'disabled'}>▶</button>`; }
    wireCombo();
  }

  function stepParams(st, c) {
    if (!c || !paramsOf(c).length) return '';
    if (st.card === 'regex' && st.p && Array.isArray(st.p._vals)) {
      const vs = st.p._vals.map(v => v === '' ? t('fvEmpty') : v);
      return `${colName(st.p.col)} · ${st.p._not ? t('fvNot') + ' ' : ''}${vs.slice(0, 3).join(', ')}${vs.length > 3 ? ' +' + (vs.length - 3) : ''}`;
    }
    const parts = [];
    for (const p of paramsOf(c)) {
      const v = st.p && st.p[p.k];
      if (v == null || v === '') continue;
      if (p.type === 'col') parts.push(colName(v));
      else if (p.type === 'ocol' || p.type === 'oval') parts.push(colNameIn(S.otherDs, v));
      else if (p.type === 'cols') parts.push((v || []).length <= 3 ? (v || []).map(colName).join(', ') : (v || []).length + ' ' + t('cols'));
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
    return c ? c.name : (S.names[code] || code);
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
  const QUESTS = [
    ['clean3', ['Nettoie un fichier avec 3 cartes « Nettoyer »', 'نظّف ملفاً بـ 3 بطاقات «تنظيف»'], ch => ch.filter(s => (C.get(s.card, { saved: S.saves }) || {}).group === 'clean').length >= 3],
    ['dupes', ['Trouve ou supprime les doublons', 'اعثر على المكررات أو احذفها'], ch => ch.some(s => /^(dedupe|dedupeCol|dupesOnly)$/.test(s.card))],
    ['calc', ['Calcule une nouvelle colonne', 'احسب عموداً جديداً'], ch => ch.some(s => /^(magic|arith|age|percent|daysBetween|extract)$/.test(s.card))],
    ['sum', ['Fais un résumé par groupe', 'أنشئ ملخصاً حسب المجموعات'], ch => ch.some(s => /^(groupCount|groupSum|topValues|countByYear|distinct)$/.test(s.card))],
    ['join', ['Combine deux fichiers', 'ادمج ملفين'], ch => ch.some(s => (C.get(s.card, { saved: S.saves }) || {}).group === 'join')],
    ['run', ['Joue un combo sur le fichier entier', 'شغّل تسلسلاً على الملف كاملاً'], () => S.runs > 0 || S.prog.trophies.includes('run1')],
  ];
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } return v; };
  const questsDone = () => store('combo_quests') || [];
  function checkQuests() {
    const done = questsDone(); let gained = 0;
    for (const [id, , test] of QUESTS) if (!done.includes(id) && test(S.chain.filter(s => !s.off))) { done.push(id); gained += 25; }
    if (gained) { store('combo_quests', done); S.prog.xp += gained; float('🎯 ' + t('missionDone') + ' +' + gained + ' ' + t('xp'), 'big'); saveProg(); renderQuests(); renderLevel(); }
  }
  function renderQuests() {
    const el = S.el.querySelector('#atquests'); if (!el) return;
    const done = questsDone(), next = QUESTS.find(q => !done.includes(q[0]));
    el.innerHTML = `<h4>🎯 ${t('missions')} <span>${done.length}/${QUESTS.length}</span></h4><div class="qbar"><i style="width:${Math.round(done.length / QUESTS.length * 100)}%"></i></div>
      ${next ? `<ol>${QUESTS.map(q => `<li class="${done.includes(q[0]) ? 'ok' : q === next ? 'next' : ''}">${done.includes(q[0]) ? '✅' : q === next ? '👉' : '⬜'} ${A.esc(q[1][L()])}</li>`).join('')}</ol>` : `<p>${t('allDone')}</p>`}`;
  }
  const lastRecipe = () => { const r = store('combo_last'); return r && Array.isArray(r.chain) && r.chain.length ? r : null; };
  const keepRecipe = () => store('combo_last', { chain: JSON.parse(JSON.stringify(S.chain)), at: Date.now() });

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
    const tab = (id, label, n) => `<button class="tab ${S.tab === id ? 'on' : ''}" data-tab="${id}" style="--c:${id === 'all' ? 'var(--brand)' : id === 'for' ? '#e0457b' : id === 'recipes' ? '#0f9b8e' : gc(id)}"><span class="te" aria-hidden="true">${id === 'all' ? '🃏' : id === 'for' ? '⚡' : id === 'recipes' ? '🧩' : GROUP_EMOJI[id] || '🃏'}</span>${A.esc(label)}<b>${n}</b></button>`;
    const groups = C.GROUPS.filter(g => cards.some(c => c.group === g.id && !c.custom));
    el.innerHTML = tab('for', t('forYou'), forYou().length) + tab('recipes', t('recipes'), RECIPES.length) + tab('all', t('all'), cards.length)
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

  /* ------------------------------------------------------------ combos prêts */
  // '@role' = a column found on the file (asked when unsure); '@new' = the column made by the card just before
  const RECIPES = [
    { id: 'menage', e: '🧼', n: ['Grand ménage', 'تنظيف شامل'], d: ['Espaces en trop partout, lignes vides et lignes en double supprimées.', 'حذف الفراغات الزائدة والأسطر الفارغة والمكررة.'], steps: [['trimAll', {}], ['noEmpty', {}], ['dedupe', {}]] },
    { id: 'onePer', e: '👯', n: ['Un seul par personne', 'شخص واحد لكل معرّف'], d: ['Garde la première ligne de chaque identifiant.', 'الاحتفاظ بأول سطر لكل معرّف.'], steps: [['trim', { col: '@id' }], ['dedupeCol', { col: '@id' }]] },
    { id: 'latest', e: '🕰️', n: ['Garder le plus récent', 'الاحتفاظ بالأحدث'], d: ['Pour chaque identifiant, la ligne à la date la plus récente.', 'لكل معرّف، السطر ذو التاريخ الأحدث.'], steps: [['keepLatest', { col: '@id', date: '@date' }]] },
    { id: 'dupes', e: '🕵️', n: ['Montrer les doublons', 'إظهار المكررات'], d: ['Seulement les lignes répétées, rangées ensemble.', 'الأسطر المكررة فقط، مرتبة معاً.'], steps: [['dupesOnly', {}], ['sortAsc', { col: '@id' }]] },
    { id: 'phones', e: '📞', n: ['Téléphones propres', 'أرقام هاتف نظيفة'], d: ['Format 0XXXXXXXXX, sans les lignes sans téléphone.', 'صيغة 0XXXXXXXXX، دون الأسطر بلا هاتف.'], steps: [['phoneDz', { col: '@phone' }], ['notEmpty', { col: '@phone' }]] },
    { id: 'emails', e: '📧', n: ['E-mails propres', 'بريد إلكتروني نظيف'], d: ['En minuscules, sans vides, chaque adresse une fois.', 'بأحرف صغيرة، بلا فراغ، كل عنوان مرة واحدة.'], steps: [['emailFix', { col: '@email' }], ['notEmpty', { col: '@email' }], ['dedupeCol', { col: '@email' }]] },
    { id: 'dates', e: '📅', n: ['Dates uniformes', 'تواريخ موحّدة'], d: ['Toutes les dates en jj/mm/aaaa.', 'كل التواريخ بصيغة يي/شش/سسسس.'], steps: [['dateFmt', { col: '@date', style: 'dmy' }]] },
    { id: 'ages', e: '🎂', n: ['Pyramide des âges', 'هرم الأعمار'], d: ['Âge depuis la date de naissance, tranches 0-17 / 18-59 / 60+, puis le compte.', 'العمر من تاريخ الميلاد، فئات 0-17 / 18-59 / 60+، ثم العدد.'], steps: [['age', { col: '@dob' }], ['buckets', { col: '@new', cuts: '18, 60' }], ['groupStats', { col: '@new' }]] },
    { id: 'ageCol', e: '🧓', n: ['Ajouter âge et tranche', 'إضافة العمر والفئة'], d: ['Deux colonnes en plus, sans rien enlever.', 'عمودان إضافيان دون حذف أي شيء.'], steps: [['age', { col: '@dob' }], ['buckets', { col: '@new', cuts: '18, 60' }]] },
    { id: 'byCat', e: '📊', n: ['Résumé par catégorie', 'ملخص حسب الفئة'], d: ['Nombre de lignes et total des montants pour chaque catégorie.', 'عدد الأسطر ومجموع المبالغ لكل فئة.'], steps: [['groupStats', { col: '@cat', val: '@num', fn: 'sum' }]] },
    { id: 'pivot', e: '🧊', n: ['Tableau croisé', 'جدول محوري'], d: ['Une catégorie en lignes, une autre en colonnes, avec les totaux.', 'فئة في الأسطر وأخرى في الأعمدة مع المجاميع.'], steps: [['pivot', { col: '@cat', col2: '@cat2' }]] },
    { id: 'top', e: '🏆', n: ['Les 10 plus gros', 'أكبر 10'], d: ['Les 10 plus grands montants.', 'أكبر 10 مبالغ.'], steps: [['topN', { col: '@num', n: 10, dir: 'desc' }]] },
    { id: 'print', e: '🧾', n: ['Liste prête à imprimer', 'قائمة جاهزة للطباعة'], d: ['Propre, noms en Majuscule, triée par nom, ligne de total.', 'نظيفة، الأسماء بحرف كبير، مرتبة حسب الاسم، سطر مجموع.'], steps: [['trimAll', {}], ['proper', { col: '@name' }], ['sortAsc', { col: '@name' }], ['totalRow', {}]] },
    { id: 'sheets', e: '🗂️', n: ['Une feuille par catégorie', 'ورقة لكل فئة'], d: ['Le fichier Excel aura une feuille par valeur (commune, état…).', 'سيحتوي ملف إكسل على ورقة لكل قيمة.'], steps: [['splitByValue', { col: '@cat', mode: 'sheet' }]] },
    { id: 'files', e: '📦', n: ['Un fichier par catégorie', 'ملف لكل فئة'], d: ['Un fichier séparé par valeur, dans un ZIP.', 'ملف منفصل لكل قيمة داخل ZIP.'], steps: [['splitByValue', { col: '@cat', mode: 'file' }]] },
    { id: 'todo', e: '🚦', n: ['Repérer les cases vides', 'تحديد الخانات الفارغة'], d: ['Une colonne « À compléter » là où la catégorie est vide.', 'عمود «للإكمال» حيث الفئة فارغة.'], steps: [['ifThen', { col: '@cat', op: 'empty', yes: 'À compléter', no: '', name: 'À compléter' }]] },
    { id: 'sample', e: '🎲', n: ['Échantillon de contrôle', 'عينة للمراقبة'], d: ['20 lignes tirées au hasard.', '20 سطراً مختاراً عشوائياً.'], steps: [['sampleN', { n: 20 }]] },
    { id: 'years', e: '📈', n: ['Nombre par année', 'العدد حسب السنة'], d: ['Combien de lignes pour chaque année d’une date.', 'عدد الأسطر لكل سنة.'], steps: [['countByYear', { col: '@date' }]] },
    { id: 'names', e: '✂️', n: ['Séparer nom et prénom', 'فصل اللقب والاسم'], d: ['« Benali Karim » → deux colonnes.', '«بن علي كريم» ← عمودان.'], steps: [['trim', { col: '@name' }], ['splitCol', { col: '@name', sep: ' ' }]] },
    { id: 'codes', e: '🔢', n: ['Codes propres', 'رموز نظيفة'], d: ['Sans espaces et tous de la même longueur (00042).', 'بلا فراغات وبنفس الطول (00042).'], steps: [['trim', { col: '@id' }], ['padZeros', { col: '@id', n: 5 }]] },
    { id: 'money', e: '💰', n: ['Montants propres et total', 'مبالغ نظيفة ومجموع'], d: ['Montants lisibles comme des nombres, arrondis, ligne de total.', 'المبالغ كأرقام، مقرّبة، مع سطر مجموع.'], steps: [['toNumber', { col: '@num' }], ['roundCol', { col: '@num', n: 2 }], ['totalRow', {}]] },
    { id: 'groupRow', e: '🧺', n: ['Total du groupe sur chaque ligne', 'مجموع المجموعة في كل سطر'], d: ['Ex. total de la commune à côté de chaque personne.', 'مثلاً مجموع البلدية بجانب كل شخص.'], steps: [['groupCalcCol', { col: '@cat', val: '@num', fn: 'sum' }]] },
    { id: 'health', e: '🩺', n: ['Bilan du fichier', 'فحص الملف'], d: ['Pour chaque colonne : remplissage, valeurs, types.', 'لكل عمود: نسبة الملء والقيم والأنواع.'], steps: [['profile', {}]] },
    { id: 'missing', e: '🙋', n: ['Qui manque dans l’autre fichier ?', 'من الغائب عن الملف الآخر؟'], d: ['Ouvre le croisement avec un deuxième fichier.', 'يفتح المقارنة مع ملف ثانٍ.'], action: 'cross' },
    { id: 'bring', e: '🎣', n: ['Ramener des infos d’un autre fichier', 'جلب معلومات من ملف آخر'], d: ['Comme RECHERCHEV : une colonne de l’autre fichier à côté de chaque ligne.', 'مثل VLOOKUP: عمود من الملف الآخر بجانب كل سطر.'], action: 'lookup' },
  ];
  function roleGuess(role, ds) {
    const cols = ds.cols, pick = re => (cols.find(c => re.test(c.name)) || {}).c;
    const uniq = () => { let best = null; ds.cols.forEach((c, i) => { const v = ds.rows.slice(0, 500).map(r => String(r[i] == null ? '' : r[i]).trim()).filter(Boolean); if (v.length < 3) return; const u = new Set(v.map(x => x.toLowerCase())).size / v.length; if (!best || u > best.u) best = { u, c: c.c }; }); return best && best.c; };
    switch (role) {
      case 'id': return pick(/^(id|code|matricule|n°|num|nin|dossier|ref|identifiant)/i) || uniq();
      case 'name': return pick(/^(nom|name|nom complet|full ?name|اللقب|الاسم)/i) || pick(/nom|name/i);
      case 'dob': return pick(/naiss|birth|ddn|ميلاد|ازدياد/i) || (cols.find(c => c.type === 'date') || {}).c || pick(/date/i);
      case 'date': return (cols.find(c => c.type === 'date') || {}).c || pick(/date|تاريخ/i);
      case 'num': return (cols.find(c => c.type === 'number' && !/^(id|code|matricule|n°|num|tel|t[eé]l)/i.test(c.name)) || cols.find(c => c.type === 'number') || {}).c || pick(/montant|prix|salaire|somme|amount|مبلغ/i);
      case 'cat': return catCol();
      case 'cat2': return catCol(true);
      case 'phone': return pick(/t[eé]l|phone|mobile|portable|هاتف|جوال/i);
      case 'email': return pick(/mail|courriel|بريد/i);
    }
    return null;
  }
  const rolesOf = r => [...new Set((r.steps || []).flatMap(([, p]) => Object.values(p).filter(v => typeof v === 'string' && v.startsWith('@') && v !== '@new').map(v => v.slice(1))))];
  function recipeHTML(r) {
    return `<article class="acard recipe" data-recipe="${r.id}" style="--c:#0f9b8e" title="${A.esc(r.n[L()])} — ${A.esc(r.d[L()])}">
      <span class="art" aria-hidden="true"><span class="stack"><i></i><i></i></span><span class="emo">${r.e}</span></span>
      <span class="rcount">${r.action ? '⚔️' : t('recipeCards').replace('{n}', r.steps.length)}</span>
      <b>${A.esc(r.n[L()])}</b><p>${A.esc(r.d[L()])}</p></article>`;
  }
  function playRecipe(id) {
    const r = RECIPES.find(x => x.id === id); if (!r) return;
    if (!S.ds) { A.toast(t('needFile')); return; }
    if (r.action === 'cross') return openCross();
    if (r.action === 'lookup') return openCard('lookup');
    const cur = applyChain().ds || S.ds, roles = rolesOf(r), pickRole = {};
    roles.forEach(k => { pickRole[k] = roleGuess(k, cur) || ''; });
    const host = document.createElement('div'); host.className = 'sheet';
    host.innerHTML = `<div class="shade"></div><div class="panel-sheet" style="--c:#0f9b8e">
      <div class="sh-head"><span class="sh-art">${r.e}</span><div><h3>${A.esc(r.n[L()])}</h3><p>${A.esc(r.d[L()])}</p></div><button class="sh-x" data-x title="${t('cancel')}">×</button></div>
      <div class="sh-body">
        ${roles.map(k => `<div class="fld"><label>${t('role_' + k)}</label><select data-role="${k}">${cur.cols.map(c => `<option value="${A.esc(c.c)}"${c.c === pickRole[k] ? ' selected' : ''}>${A.esc(c.name)}</option>`).join('')}</select></div>`).join('')}
        <div class="fld"><label>${t('recipeSteps')}</label><div class="steps">${r.steps.map(([cid], i) => { const c = C.get(cid, { saved: S.saves }); return `<div class="step" style="--c:${(c && c.color) || 'var(--brand)'}"><span class="num">${i + 1}</span><span class="se">${emojiFor(c)}</span><div class="txt"><b>${A.esc(c ? lab(c.label) : cid)}</b><span>${A.esc(c ? lab(c.desc) : '')}</span></div></div>`; }).join('')}</div></div>
      </div>
      <div class="sh-foot"><button data-x>${t('cancel')}</button><button class="primary" id="rcgo">🧩 ${t('recipePlay').replace('{n}', r.steps.length)}</button></div></div>`;
    document.body.appendChild(host);
    const close = () => host.remove();
    host.onclick = e => { if (e.target.closest('.shade') || e.target.closest('[data-x]')) close(); };
    host.querySelectorAll('[data-role]').forEach(sel => { sel.onchange = () => { pickRole[sel.dataset.role] = sel.value; }; if (!pickRole[sel.dataset.role]) pickRole[sel.dataset.role] = sel.value; });
    host.querySelector('#rcgo').onclick = () => {
      // fill in the columns, following the columns each card creates on the way
      let ds = cur, lastNew = null; const steps = [];
      for (const [cid, p0] of r.steps) {
        const p = {};
        for (const [k, v] of Object.entries(p0)) p[k] = typeof v === 'string' && v.startsWith('@') ? (v === '@new' ? lastNew : pickRole[v.slice(1)]) : v;
        const st = { card: cid, p, off: false };
        const before = new Set(ds.cols.map(c => c.c));
        try { ds = C.apply(ds, [st], { other: () => S.otherDs, saved: S.saves, preview: true }).ds; } catch (er) { /* shown on the step */ }
        const made = ds.cols.filter(c => !before.has(c.c)); if (made.length) lastNew = made[made.length - 1].c;
        steps.push(st);
      }
      close(); snapshot(); S.focus = -1;
      for (const st of steps) { S.chain.push(st); markUsed(st.card); }
      burst(t('recipeAdded') + ' ×' + steps.length); paint(); saveProg(); checkQuests();
    };
  }

  // The fixes this file needs, then the cards beginners use most
  const STARTER = ['trim', 'dedupeCol', 'proper', 'fill', 'sortAsc', 'contains', 'keepCols', 'splitCol', 'mergeCols', 'groupCount', 'magic', 'lookup', 'age', 'totalRow'];
  function forYou() {
    const ids = [...(S.ds ? tidySuggest(C.suggest(S.ds)).map(s => s.card) : []), ...STARTER];
    return [...new Set(ids)].map(id => C.get(id, { saved: S.saves })).filter(Boolean);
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
    // the search also finds ready-made combos
    const recHits = q && S.tab !== 'recipes' ? RECIPES.filter(r => (r.n.join(' ') + ' ' + r.d.join(' ')).toLowerCase().includes(q)) : [];
    if (S.tab === 'recipes') {
      const qq = q; const rs = RECIPES.filter(r => !qq || (r.n.join(' ') + ' ' + r.d.join(' ')).toLowerCase().includes(qq));
      el.innerHTML = `<div class="grp"><h4>🧩 ${t('recipes')}</h4><p class="rsub">${t('recipeSub')}</p></div>` + (rs.length ? rs.map(recipeHTML).join('') : `<div class="deck-empty">${t('noResult')}</div>`);
      return;
    }
    if (S.tab === 'for') { const f = forYou().map(c => c.id); list = list.filter(c => f.includes(c.id)).sort((a, b) => f.indexOf(a.id) - f.indexOf(b.id)); }
    else if (S.tab === 'custom') list = list.filter(c => c.custom);
    else if (S.tab !== 'all') list = list.filter(c => c.group === S.tab);
    if (!list.length && !recHits.length) { el.innerHTML = `<div class="deck-empty">${t('noResult')}</div>`; return; }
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
    if (recHits.length) h = `<div class="grp"><h4>🧩 ${t('recipes')}</h4></div>` + recHits.map(recipeHTML).join('') + h;
    if (S.tab === 'for' && !q) h = `<div class="grp"><h4>🧩 ${t('recipes')}</h4></div>` + ['menage', 'onePer', 'byCat', 'missing'].map(id => recipeHTML(RECIPES.find(r => r.id === id))).join('') + `<div class="grp"><h4>⚡ ${t('forYou')}</h4></div>` + h;
    el.innerHTML = h;
  }
  function cardHTML(c) {
    const seen = S.prog.used.includes(c.id);
    const label = lab(c.label) || c.label.fr;
    const dsc = lab(c.desc);
    return `<article class="acard ${c.custom ? 'saved' : ''}${seen ? '' : ' fresh'}" data-id="${A.esc(c.id)}" draggable="true" title="${A.esc(label)}${dsc ? ' — ' + A.esc(dsc) : ''}" style="--c:${safeColor(c.color)}">
      <span class="art" aria-hidden="true"><span class="emo">${emojiFor(c)}</span></span>
      ${seen || c.custom ? '' : `<span class="ribbon" title="${t('fresh')}">${t('newTag')}</span>`}
      ${c.custom && A.can('agent') ? `<span class="sv-acts"><button data-editsave="${A.esc(c.id.slice(6))}" title="${t('editCard')}">✏️</button><button data-delsave="${A.esc(c.id.slice(6))}" title="${t('delCard')}">🗑</button></span>` : ''}
      <b>${A.esc(label)}</b>${dsc ? `<p>${A.esc(dsc)}</p>` : ''}
    </article>`;
  }

  /* ------------------------------------------------------- panneau de données */
  function renderPreview() {
    const el = S.el.querySelector('#atpv');
    if (!el) return;
    if (S.cross && S.ds) { renderCross(el); applyChain(); return; }
    if (!S.ds) {
      el.innerHTML = `<div class="pv-head"><h3>${t('preview')}</h3></div><div class="pv-empty">${t('pickT')}</div>`;
      return;
    }
    const full = applyChain(); const nbad = Object.keys(full.errs).length;
    const focus = S.focus >= 0 && S.focus < S.chain.length ? S.focus : -1; if (focus < 0) S.focus = -1;
    const { ds, err } = focus >= 0 ? applyChain(null, focus) : full;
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
          <button id="atdl" class="pv-dl" ${S.chain.length && A.can('agent') ? '' : 'disabled'}>⬇ ${t('download')}</button>
        </div></div>
      ${focus >= 0 ? `<div class="pv-focus">🔍 ${t('stepView').replace('{n}', focus + 1)} <button id="atfinal">${t('seeFinal')}</button></div>` : ''}
      ${nbad ? `<div class="pv-warn">⚠ ${t('badSteps').replace('{n}', nbad)}</div>` : ''}
      <div class="pv-scroll"><table>
        <thead><tr><th class="rn">#</th>${ds.cols.map(c => `<th><button class="colbtn" data-colmenu="${A.esc(c.c)}" title="${A.esc(t('colTip'))}">${newCols.has(c.c) ? '<i class="cdot"></i>' : ''}${A.esc(c.name)}<span aria-hidden="true">▾</span></button></th>`).join('')}</tr></thead>
        <tbody>${show.map((r, i) => `<tr><td class="rn">${i + 1}</td>${ds.cols.map((c, j) => `<td class="${c.type === 'number' ? 'mono' : ''}">${A.esc(String(r[j] == null ? '' : r[j]).slice(0, 120))}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <div class="pv-foot"><span class="note">${t('limitNote').replace('{n}', A.N(S.limit))}</span></div>`;
    const un = el.querySelector('#atundo'); if (un) un.onclick = undo;
    const fi = el.querySelector('#atfinal'); if (fi) fi.onclick = () => { S.focus = -1; paint(); };
    el.querySelectorAll('[data-colmenu]').forEach(b => b.onclick = e => { e.stopPropagation(); colMenu(b, b.dataset.colmenu, ds); });
    const tb = el.querySelector('#attbl'); if (tb) tb.onclick = makeTable;
    const dl = el.querySelector('#atdl'); if (dl) dl.onclick = runFull;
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

  /* ------------------------------------------------- titres de colonnes = boutons */
  function colMenu(anchor, code, ds) {
    closeColMenu();
    const col = ds.cols.find(c => c.c === code); if (!col) return;
    const i = ds.cols.indexOf(col);
    const counts = new Map(); for (const r of ds.rows) { const v = String(r[i] == null ? '' : r[i]).trim(); if (v) counts.set(v, (counts.get(v) || 0) + 1); }
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const isNum = col.type === 'number', isDate = col.type === 'date';
    const m = document.createElement('div'); m.className = 'colmenu'; m.id = 'atcolmenu';
    m.innerHTML = `<div class="cm-h">${A.esc(col.name)}</div>
      ${top.length ? `<div class="cm-vals">${top.map(([v, n], k) => `<button data-cv="${k}" title="${A.esc(t('colOnly').replace('{v}', v))}">= ${A.esc(v.slice(0, 24))} <small>${A.N(n)}</small></button>`).join('')}</div>` : ''}
      <button data-ca="filter">🔍 ${t('colFilter')}</button><button data-ca="notEmpty">✅ ${t('colNotEmpty')}</button>
      <button data-ca="asc">🔼 ${t('colAsc')}</button><button data-ca="desc">🔽 ${t('colDesc')}</button>
      <button data-ca="trim">🧽 ${t('colTrim')}</button><button data-ca="rename">🏷️ ${t('colRename')}</button>
      <button data-ca="count">🍰 ${t('colCount')}</button><button data-ca="distinct">💎 ${t('colDistinct')}</button>
      <button data-ca="drop" class="cm-danger">❌ ${t('colDrop')}</button>`;
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect(), rtl = document.documentElement.dir === 'rtl';
    const w = Math.min(280, innerWidth - 24);
    const start = rtl ? Math.max(12, Math.min(innerWidth - r.right, innerWidth - w - 12)) : Math.max(12, Math.min(r.left, innerWidth - w - 12));
    m.style.insetInlineStart = start + 'px'; m.style.top = Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 12) + 'px'; m.style.width = w + 'px';
    const add = (card, p) => { closeColMenu(); S.focus = -1; addStep(card, p); };
    m.onclick = e => {
      const v = e.target.closest('[data-cv]'); if (v) return add('equals', { col: code, q: top[Number(v.dataset.cv)][0] });
      const a = e.target.closest('[data-ca]'); if (!a) return;
      switch (a.dataset.ca) {
        case 'filter': closeColMenu(); return valuePicker(code, ds);
        case 'rename': closeColMenu(); return openCard('renameCol', { col: code, name: col.name });
        case 'notEmpty': return add('notEmpty', { col: code });
        case 'asc': return add(isNum ? 'sortNum' : isDate ? 'sortDate' : 'sortAsc', isNum ? { col: code, dir: 'asc' } : { col: code });
        case 'desc': if (isDate) { add('sortDate', { col: code }); return addStep('reverse', {}); } return add(isNum ? 'sortNum' : 'sortDesc', isNum ? { col: code, dir: 'desc' } : { col: code });
        case 'trim': return add('trim', { col: code });
        case 'count': return add('groupCount', { col: code });
        case 'distinct': return add('distinct', { col: code });
        case 'drop': return add('dropCols', { list: [code] });
      }
    };
    setTimeout(() => document.addEventListener('click', closeColMenu, { once: true }), 0);
  }
  /* ---------------------- filtre par valeurs, comme le filtre d'Excel */
  const reEsc = v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  function valuePicker(code, ds) {
    const col = ds.cols.find(c => c.c === code); if (!col) return;
    const i = ds.cols.indexOf(col);
    // one line per value; spellings that differ only by capitals or spaces are the same value for the filter
    const g = new Map(); // key -> { n, spell: Map(spelling -> count) } ; '' = empty cells
    for (const r of ds.rows) {
      const raw = String(r[i] == null ? '' : r[i]).trim().replace(/\s+/g, ' '), k = raw.toLowerCase();
      const e = g.get(k) || { n: 0, spell: new Map() }; e.n++; e.spell.set(raw, (e.spell.get(raw) || 0) + 1); g.set(k, e);
    }
    const label = new Map(), also = new Map(), m = new Map();
    for (const [k, e] of g) { const sp = [...e.spell].sort((a, b) => b[1] - a[1]).map(x => x[0]); label.set(k, sp[0]); also.set(k, sp.slice(1)); m.set(k, e.n); }
    const all = [...m].sort((a, b) => b[1] - a[1] || label.get(a[0]).localeCompare(label.get(b[0]), 'fr', { numeric: true }));
    const max = all.length ? all[0][1] : 1, total = ds.rows.length || 1;
    const picked = new Set(); let q = '';
    const host = document.createElement('div'); host.className = 'sheet';
    host.innerHTML = `<div class="shade"></div><div class="panel-sheet" style="--c:#8b5cf6">
      <div class="sh-head"><span class="sh-art">🔍</span><div><h3>${A.esc(t('fvT').replace('{c}', col.name))}</h3><p>${t('fvSub')}</p></div><button class="sh-x" data-x title="${t('cancel')}">×</button></div>
      <div class="sh-body">
        <div class="fv-top"><input type="search" id="fvq" placeholder="${A.esc(t('fvSearch'))}" dir="auto"><button type="button" id="fvall">${t('fvAll')}</button><button type="button" id="fvnone">${t('fvNone')}</button></div>
        <div class="fv-info" id="fvinfo"></div>
        <div class="fv-list" id="fvlist"></div>
        ${S.ds && S.ds.rows.length >= S.limit ? `<p class="fv-note">${t('fvSample').replace('{n}', A.N(S.limit))}</p>` : ''}
        <button type="button" class="fv-more" id="fvmore">${t('fvMore')}</button>
      </div>
      <div class="sh-foot"><button type="button" id="fvdrop" disabled>${t('fvDrop')}</button><button type="button" class="primary" id="fvkeep" disabled></button></div></div>`;
    document.body.appendChild(host);
    const $h = s2 => host.querySelector(s2);
    const shown = () => all.filter(([v]) => !q || (v || t('fvEmpty').toLowerCase()).includes(q));
    const draw = () => {
      const list = shown(), lim = list.slice(0, 300);
      $h('#fvlist').innerHTML = lim.map(([v, n]) => `<label class="fv-row${picked.has(v) ? ' on' : ''}"><input type="checkbox" data-v="${A.esc(v)}" ${picked.has(v) ? 'checked' : ''}>
        <span class="fv-v${v === '' ? ' fv-none' : ''}">${A.esc(v === '' ? t('fvEmpty') : label.get(v))}${also.get(v).length ? `<small>${A.esc(t('fvAlso').replace('{x}', also.get(v).slice(0, 3).join(', ')))}</small>` : ''}</span><span class="fv-bar"><i style="width:${Math.max(3, Math.round(n / max * 100))}%"></i></span><span class="fv-n">${A.N(n)} · ${Math.round(n / total * 100)}%</span></label>`).join('');
      $h('#fvinfo').textContent = t('fvDistinct').replace('{n}', A.N(all.length)) + (list.length > lim.length ? ' · ' + t('fvShown').replace('{n}', lim.length) : '');
      const n = [...picked].reduce((s2, v) => s2 + (m.get(v) || 0), 0);
      $h('#fvkeep').textContent = '✅ ' + t('fvKeep').replace('{n}', A.N(n) + ' ' + t('rows'));
      $h('#fvkeep').disabled = $h('#fvdrop').disabled = !picked.size;
    };
    draw();
    const close = () => host.remove();
    $h('#fvq').oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
    $h('#fvlist').onchange = e => { const v = e.target.dataset.v; if (v == null) return; e.target.checked ? picked.add(v) : picked.delete(v); draw(); };
    $h('#fvall').onclick = () => { shown().forEach(([v]) => picked.add(v)); draw(); };
    $h('#fvnone').onclick = () => { picked.clear(); draw(); };
    $h('#fvmore').onclick = () => { close(); openCard('contains', { col: code }); };
    const apply = not => {
      const vals = all.map(x => x[0]).filter(v => picked.has(v)).map(k => label.get(k));
      const alts = vals.map(v => (v === '' ? '' : reEsc(v))).join('|');
      const re = not ? `^(?!\\s*(?:${alts})\\s*$)` : `^\\s*(?:${alts})\\s*$`;
      close(); S.focus = -1; addStep('regex', { col: code, re, _vals: vals, _not: !!not });
    };
    $h('#fvkeep').onclick = () => apply(false);
    $h('#fvdrop').onclick = () => apply(true);
    host.onclick = e => { if (e.target.closest('.shade') || e.target.closest('[data-x]')) close(); };
    setTimeout(() => $h('#fvq').focus(), 50);
  }
  function closeColMenu() { const m = document.getElementById('atcolmenu'); if (m) m.remove(); }

  /* ------------------------------------------------------------- croiser */
  function openCross() {
    // Croiser now has its own page (several files, links between columns); start it from the current file
    return A.go('cross' + (S.srcId ? '/' + encodeURIComponent(S.srcId) : ''));
  }
  function openCrossPanel() {
    if (!S.ds) { S.wantCross = true; A.toast(t('needFile')); return; }
    S.wantCross = false; S.focus = -1;
    S.cross = { seg: 'both', key: null, cmp: null };
    paint();
    const pv = S.el.querySelector('#atpv'); if (pv) pv.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function crossCounts(A0, B, x) {
    const ia = A0.cols.findIndex(c => c.c === x.key.col), ib = B.cols.findIndex(c => c.c === x.key.ocol);
    const ca = x.cmp ? A0.cols.findIndex(c => c.c === x.cmp.here) : -1, cb = x.cmp ? B.cols.findIndex(c => c.c === x.cmp.there) : -1;
    const bmap = new Map(); for (const r of B.rows) { const k = C.fold(r[ib]); if (k && !bmap.has(k)) bmap.set(k, r); }
    const akeys = new Set(); const both = [], onlyA = [], conf = [];
    for (const r of A0.rows) {
      const k = C.fold(r[ia]); if (!k) { onlyA.push(r); continue; } akeys.add(k);
      const m = bmap.get(k);
      if (!m) { onlyA.push(r); continue; }
      both.push([r, m]);
      if (ca >= 0 && cb >= 0 && C.fold(r[ca]) !== C.fold(m[cb])) conf.push([r, m]);
    }
    const onlyB = B.rows.filter(r => { const k = C.fold(r[ib]); return !k || !akeys.has(k); });
    return { both, onlyA, onlyB, conf, ia, ib, ca, cb };
  }
  // Shared column = values found in the other file AND unique on both sides (a code, an e-mail), not a repeated name
  function bestKey(A0, B) {
    let best = null;
    const prof = (ds, j, n) => { const v = ds.rows.slice(0, n).map(r => C.fold(r[j])).filter(Boolean); return { v, set: new Set(v) }; };
    const pb = B.cols.map((c, j) => prof(B, j, 5000));
    A0.cols.forEach((ca, i) => {
      const pa = prof(A0, i, 2000); if (pa.v.length < 3) return;
      const ua = pa.set.size / pa.v.length;
      B.cols.forEach((cb, j) => {
        const q = pb[j]; if (q.v.length < 3) return;
        let hit = 0; for (const v of pa.v) if (q.set.has(v)) hit++;
        const ratio = hit / pa.v.length; if (ratio < 0.15) return;
        const sc = ratio * ua * (q.set.size / q.v.length) + (C.fold(ca.name) === C.fold(cb.name) ? 0.02 : 0);
        if (!best || sc > best.sc) best = { sc, col: ca.c, ocol: cb.c };
      });
    });
    return best;
  }
  function renderCross(el) {
    const x = S.cross, A0 = applyChain().ds || S.ds, B = S.otherDs;
    const opts = sourceOptions(S.otherId).replace(new RegExp(`<option value="${S.srcId}"[^>]*>[^<]*</option>`), '');
    let body = '';
    if (B) {
      if (!x.key || !A0.cols.some(c => c.c === x.key.col) || !B.cols.some(c => c.c === x.key.ocol)) {
        const g = bestKey(A0, B); x.key = g ? { col: g.col, ocol: g.ocol } : { col: A0.cols[0].c, ocol: B.cols[0].c }; x.guessed = !!g;
        const same = A0.cols.find(c => c.c !== x.key.col && B.cols.some(o => o.c !== x.key.ocol && C.fold(o.name) === C.fold(c.name)));
        x.cmp = same ? { here: same.c, there: B.cols.find(o => o.c !== x.key.ocol && C.fold(o.name) === C.fold(same.name)).c } : null;
      }
      const r = crossCounts(A0, B, x);
      const sel = (id, cols, v, none) => `<select id="${id}">${none ? '<option value="">—</option>' : ''}${cols.map(c => `<option value="${A.esc(c.c)}"${c.c === v ? ' selected' : ''}>${A.esc(c.name)}</option>`).join('')}</select>`;
      const tile = (seg, n, label, cls) => `<button class="xt ${cls}${x.seg === seg ? ' on' : ''}" data-seg="${seg}"><b>${A.N(n)}</b><span>${label}</span></button>`;
      const showA = A0.cols.slice(0, 6), showB = B.cols.slice(0, 6);
      let rows = '', head = '';
      if (x.seg === 'both') { head = [...showA.map(c => c.name), ...showB.filter(c => c.c !== x.key.ocol).slice(0, 3).map(c => c.name + ' (' + t('there') + ')')]; rows = r.both.slice(0, 150).map(([a, b]) => [...showA.map(c => a[A0.cols.indexOf(c)]), ...showB.filter(c => c.c !== x.key.ocol).slice(0, 3).map(c => b[B.cols.indexOf(c)])]); }
      else if (x.seg === 'onlyA') { head = showA.map(c => c.name); rows = r.onlyA.slice(0, 150).map(a => showA.map(c => a[A0.cols.indexOf(c)])); }
      else if (x.seg === 'onlyB') { head = showB.map(c => c.name); rows = r.onlyB.slice(0, 150).map(b => showB.map(c => b[B.cols.indexOf(c)])); }
      else { head = [A0.cols[r.ia].name, (r.ca >= 0 ? A0.cols[r.ca].name : '') + ' (' + t('here') + ')', (r.cb >= 0 ? B.cols[r.cb].name : '') + ' (' + t('there') + ')']; rows = r.conf.slice(0, 150).map(([a, b]) => [a[r.ia], a[r.ca], b[r.cb]]); }
      const act = { both: 'addBoth', onlyA: 'addA', onlyB: 'addB', conflicts: 'addC' }[x.seg];
      body = `<div class="xkeys"><label>${t('keyHere')}${sel('xk1', A0.cols, x.key.col)}</label><label>${t('keyThere')}${sel('xk2', B.cols, x.key.ocol)}</label>
          <label>${t('cmpHere')}${sel('xc1', A0.cols, x.cmp && x.cmp.here, true)}</label><label>${t('cmpThere')}${sel('xc2', B.cols, x.cmp && x.cmp.there, true)}</label></div>
        ${x.guessed === false ? `<div class="pv-warn">⚠ ${t('noKey')}</div>` : ''}
        <div class="xtiles">${tile('both', r.both.length, t('segBoth'), 'g')}${tile('onlyA', r.onlyA.length, t('segA'), 'b')}${tile('onlyB', r.onlyB.length, t('segB'), 'p')}${tile('conflicts', r.conf.length, t('segC'), 'r')}</div>
        <div class="pv-scroll xscroll"><table><thead><tr><th class="rn">#</th>${head.map(h => `<th>${A.esc(h)}</th>`).join('')}</tr></thead>
          <tbody>${rows.map((rw, k) => `<tr><td class="rn">${k + 1}</td>${rw.map(v => `<td>${A.esc(String(v == null ? '' : v).slice(0, 80))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="xfoot"><span class="note">${t('segNote').replace('{n}', A.N(S.limit))}</span>
          <button class="primary" id="xadd" ${(x.seg === 'conflicts' && !x.cmp) || !A.can('agent') ? 'disabled' : ''}>➕ ${t(act)}</button></div>`;
    } else {
      body = `<div class="pv-empty xempty">${t('crossPick')}</div>`;
    }
    el.innerHTML = `<div class="pv-head xhead"><h3>⚔️ ${t('crossT')}</h3>
        <label class="xwith">${t('crossWith')}<select id="xsrc"><option value="">${t('crossPick')}</option>${opts}</select></label>
        <button id="xup">${A.icon('upload')}${t('crossUp')}</button><input type="file" id="xfile" hidden accept=".xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.txt,.dbf">
        <button class="xclose" id="xclose" title="${t('close')}">✕</button></div>${body}`;
    const q = s2 => el.querySelector(s2);
    q('#xclose').onclick = () => { S.cross = null; paint(); };
    q('#xsrc').onchange = async e => { try { x.key = null; await loadOther(e.target.value); } catch (er) { A.fail(er); } paint(); };
    q('#xup').onclick = () => q('#xfile').click();
    q('#xfile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const rr = await A.apiRaw('POST', '/game/open', f, { 'x-filename': encodeURIComponent(f.name) }); const j = JSON.parse(new TextDecoder().decode(rr.body)); await loadLists(); x.key = null; await loadOther('f:' + j.file); paint(); } catch (er) { A.fail(er); }
    };
    if (!B) return;
    el.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => { x.seg = b.dataset.seg; paint(); });
    const upd = () => { x.key = { col: q('#xk1').value, ocol: q('#xk2').value }; x.guessed = true; x.cmp = q('#xc1').value && q('#xc2').value ? { here: q('#xc1').value, there: q('#xc2').value } : null; paint(); };
    ['#xk1', '#xk2', '#xc1', '#xc2'].forEach(id => { q(id).onchange = upd; });
    q('#xadd').onclick = () => crossAdd(x, A0);
  }
  async function crossAdd(x, A0) {
    const k = x.key;
    // the code the engine will give to a column added after the current combo
    const nextCode = ds => { let n = ds.cols.length; while (ds.cols.some(c => c.c === 'c' + n)) n++; return 'c' + n; };
    const keepAbsent = (ds, col, ocol) => { const nc = nextCode(ds); return [['present', { col, ocol, name: 'Présent' }], ['equals', { col: nc, q: 'NON' }], ['dropCols', { list: [nc] }]]; };
    let steps = [];
    if (x.seg === 'both') steps = [['joinInner', { col: k.col, ocol: k.ocol }]];
    else if (x.seg === 'onlyA') steps = keepAbsent(A0, k.col, k.ocol);
    else if (x.seg === 'conflicts') steps = [['conflicts', { col: k.col, ocol: k.ocol, vhere: x.cmp.here, vcol: x.cmp.there }]];
    else {
      if (S.chain.length && !(await A.confirmBox(t('swapAsk')))) return;
      const mainId = S.srcId, otherId = S.otherId;
      try { await loadSrc(otherId); await loadOther(mainId); } catch (er) { A.fail(er); return; }
      steps = keepAbsent(S.ds, k.ocol, k.col);
    }
    S.cross = null;
    for (const [card, p] of steps) addStep(card, p);
  }

  /* ------------------------------------------------------------- mes cartes */
  const PICS = ['⭐', '🚀', '💡', '🧪', '🛠️', '🍀', '🎯', '🔥', '💎', '🐉', '🦊', '🌈', '📌', '🧭', '🪄', '📦'];
  const COLORS = ['#0e7a62', '#0ea5e9', '#2f4b8f', '#7a4bb4', '#e0457b', '#b46f00', '#b42318', '#475569'];
  function editSaved(id) {
    const sv = S.saves.find(x => String(x.id) === String(id)); if (!sv) return;
    let chain = typeof sv.chain === 'string' ? JSON.parse(sv.chain) : (sv.chain || []);
    let pic = sv.icon && /[^\x00-\x7f]/.test(sv.icon) ? sv.icon : '⭐', color = sv.color || COLORS[0];
    const host = document.createElement('div'); host.className = 'sheet';
    const draw = () => {
      host.innerHTML = `<div class="shade"></div><div class="panel-sheet" style="--c:${A.esc(color)}">
        <div class="sh-head"><span class="sh-art">${pic}</span><div><h3>${t('editCard')}</h3><p>${A.esc(sv.name)}</p></div><button class="sh-x" data-x title="${t('cancel')}">×</button></div>
        <div class="sh-body">
          <div class="fld"><label>${t('cardName')}</label><input type="text" id="svn" value="${A.esc(sv.name)}" maxlength="60" dir="auto"></div>
          <div class="fld"><label>${t('cardPic')}</label><div class="pics">${PICS.map(e => `<button type="button" data-pic="${e}" class="${e === pic ? 'on' : ''}">${e}</button>`).join('')}</div></div>
          <div class="fld"><label>${t('cardColor')}</label><div class="pics sw">${COLORS.map(c => `<button type="button" data-col="${c}" class="${c === color ? 'on' : ''}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div></div>
          <div class="fld"><label>${t('cardSteps')} · ${chain.length}</label><div class="steps">${chain.map((st, i) => { const c = C.get(st.card, { saved: S.saves }); return `<div class="step" style="--c:${safeColor(c && c.color)}"><span class="num">${i + 1}</span><span class="se">${emojiFor(c)}</span><div class="txt"><b>${A.esc(c ? lab(c.label) : st.card)}</b><span>${A.esc(stepParams(st, c))}</span></div><div class="ops"><button data-rmstep="${i}" title="${t('remove')}" ${chain.length < 2 ? 'disabled' : ''}>✕</button></div></div>`; }).join('')}</div></div>
          ${S.chain.length ? `<button class="wide" id="svmine">🔁 ${t('useMine').replace('{n}', S.chain.length)}</button>` : ''}
          <button class="wide" id="svput">📥 ${t('putInCombo')}</button>
        </div>
        <div class="sh-foot"><button class="danger" id="svdel">🗑 ${t('delCard')}</button><span class="sp"></span><button data-x>${t('cancel')}</button><button class="primary" id="svok">${t('saveBtn')}</button></div></div>`;
    };
    draw(); document.body.appendChild(host);
    const close = () => host.remove();
    host.onclick = async e => {
      const g = s2 => e.target.closest(s2);
      if (g('.shade') || g('[data-x]')) return close();
      const keepName = () => { const n = host.querySelector('#svn'); if (n) sv.name = n.value; };
      if (g('[data-pic]')) { keepName(); pic = g('[data-pic]').dataset.pic; return draw(); }
      if (g('[data-col]')) { keepName(); color = g('[data-col]').dataset.col; return draw(); }
      if (g('[data-rmstep]')) { keepName(); chain.splice(Number(g('[data-rmstep]').dataset.rmstep), 1); return draw(); }
      if (g('#svmine')) { keepName(); chain = S.chain.filter(s2 => !s2.off).map(s2 => ({ card: s2.card, p: s2.p })); return draw(); }
      if (g('#svput')) { snapshot(); S.chain = S.chain.concat(chain.map(s2 => ({ card: s2.card, p: JSON.parse(JSON.stringify(s2.p || {})), off: false }))); close(); paint(); return; }
      if (g('#svdel')) { if (!(await A.confirmBox(t('delAsk').replace('{n}', sv.name), true))) return; try { await A.api('DELETE', '/game/saves/' + sv.id); S.saves = await A.api('GET', '/game/saves'); close(); A.toast(t('cardDeleted'), 'good'); paint(); } catch (er) { A.fail(er); } return; }
      if (g('#svok')) {
        const name = host.querySelector('#svn').value.trim(); if (!name) return host.querySelector('#svn').focus();
        try { await A.api('PUT', '/game/saves/' + sv.id, { name, chain, color, icon: pic }); S.saves = await A.api('GET', '/game/saves'); close(); A.toast(t('cardEdited'), 'good'); paint(); } catch (er) { A.fail(er); }
      }
    };
  }
  async function deleteSaved(id) {
    const sv = S.saves.find(x => String(x.id) === String(id)); if (!sv) return;
    if (!(await A.confirmBox(t('delAsk').replace('{n}', sv.name), true))) return;
    try { await A.api('DELETE', '/game/saves/' + sv.id); S.saves = await A.api('GET', '/game/saves'); A.toast(t('cardDeleted'), 'good'); paint(); } catch (e) { A.fail(e); }
  }

  function paint() {
    if (!S.el) return;
    renderFileCard(); renderPreview(); renderCombo(); renderQuests(); renderSuggest(); renderTabs(); renderDeck(); renderLevel();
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
    paint(); saveProg(); checkQuests();
  }
  function autoParams(c) {
    const p = C.defaults(c);
    if (!S.ds) return p;
    for (const prm of paramsOf(c)) {
      if (prm.type === 'col' && !p[prm.k] && !prm.optional) {
        const guess = guessCol(c.id, prm.k);
        if (guess) p[prm.k] = guess;
      }
    }
    return p;
  }
  // a "category" column: few different values (Etat, Commune, Service…)
  function catCol(second) {
    const ds = S.ds, list = [];
    ds.cols.forEach((c, i) => { const v = ds.rows.slice(0, 500).map(r => String(r[i] == null ? '' : r[i]).trim()).filter(Boolean); if (v.length < 5) return; const d = new Set(v.map(x => x.toLowerCase())).size; if (d > 1 && d <= Math.max(3, v.length * 0.3) && d < 60 && c.type !== 'number' && !/^(nom|name|pr[ée]nom|first|last|اللقب|الاسم)/i.test(c.name)) list.push([c.c, d]); });
    list.sort((a, b) => a[1] - b[1]);
    return (list[second ? 1 : 0] || list[0] || [])[0] || (ds.cols[0] || {}).c;
  }
  function guessCol(cardId, k) {
    const cols = S.ds.cols;
    const pick = re => { const c = cols.find(c => re.test(c.name)); return c && c.c; };
    if (k === 'col' || k === 'a') {
      if (/^(age|extract|dateFmt|daysBetween|toDate|countByYear|ageOver|dateAfter|dateBefore)$/.test(cardId)) return pick(/date|naissance|né|born|تاريخ/i) || (cols.find(c => c.type === 'date') || {}).c;
      if (/^(roundCol|toNumber|percent|groupSum|arith|greater|less|topN|rankCol|runningTotal|buckets)$/.test(cardId)) return (cols.find(c => c.type === 'number') || {}).c;
      if (cardId === 'phoneDz') return pick(/t[eé]l|phone|mobile|portable|هاتف/i);
      if (cardId === 'emailFix') return pick(/mail|courriel|بريد/i);
      if (/^(groupStats|pivot|groupCalcCol|fillDown|mapValues)$/.test(cardId)) return catCol();
      if (cardId === 'keepLatest' || cardId === 'padZeros') return pick(/^(id|code|matricule|n°|num|nin|dossier|ref)/i) || (cols[0] || {}).c;
      if (cardId === 'maskNin') return pick(/nin|nni|identifiant|رقم/i);
      if (cardId === 'joinLeft' || cardId === 'joinInner' || cardId === 'lookup') return guessJoin();
      return pick(/email|mail|nom|name|ville|city/i) || (cols[0] || {}).c;
    }
    if (k === 'val') return (cols.find(c => c.type === 'number') || {}).c;
    if (k === 'date') return pick(/date|naissance|entr|paiement|تاريخ/i) || (cols.find(c => c.type === 'date') || {}).c;
    if (k === 'col2') { const a = catCol(true); return a; }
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
    const fresh = [];
    for (const [id, fn, fr, ar] of TROPHIES) if (!S.prog.trophies.includes(id) && fn(ctx)) { S.prog.trophies.push(id); fresh.push((TROPHY_EMOJI[id] || '🏆') + ' ' + (L() ? ar : fr)); }
    if (fresh.length === 1) A.toast('🏆 ' + fresh[0], 'good');
    else if (fresh.length > 1) A.toast('🏆 ' + t('manyTrophies').replace('{n}', fresh.length).replace('{x}', fresh.join(', ')), 'good');
    try { await A.api('POST', '/game/progress', { xp: S.prog.xp, level: String(levelOf(S.prog.xp)[1]), used: S.prog.used, trophies: S.prog.trophies }); } catch (e) { }
  }

  /* ------------------------------------------------------- feuille d'une carte */
  function openCard(id, init) {
    const c = C.get(id, { saved: S.saves });
    if (!c) return;
    if (c.custom) { addStep(id, {}); return; }
    if (!S.ds) { A.toast(t('needFile')); return; }
    if (!paramsOf(c).length) { addStep(c.id, {}); return; }
    const p = Object.assign(autoParams(c), init || {});
    const fields = [];
    const curCols = (applyChain().ds || S.ds).cols; // columns made by earlier cards can be chosen too
    if (c.group === 'join') {
      fields.push(`<div class="fld"><label>${t('other')}</label><select id="cat"><option value="">—</option>${sourceOptions(S.otherId)}</select></div>`);
    }
    for (const prm of paramsOf(c)) {
      const v = p[prm.k] != null ? p[prm.k] : (prm.def != null ? prm.def : '');
      if (prm.type === 'col') {
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><select data-k="${prm.k}">${prm.optional ? `<option value="">—</option>` : ''}${curCols.map(x => `<option value="${x.c}"${x.c === v ? ' selected' : ''}>${A.esc(x.name)}</option>`).join('')}</select></div>`);
      } else if (prm.type === 'ocol' || prm.type === 'oval') {
        const cols = S.otherDs ? S.otherDs.cols : [];
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><select data-k="${prm.k}">${cols.length ? cols.map(x => `<option value="${x.c}"${x.c === v ? ' selected' : ''}>${A.esc(x.name)}</option>`).join('') : `<option value="">${t('needOther')}</option>`}</select></div>`);
      } else if (prm.type === 'cols') {
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><span class="chips">${curCols.map(x => `<label><input type="checkbox" data-k="${prm.k}" value="${x.c}" ${(v || []).includes(x.c) ? 'checked' : ''}>${A.esc(x.name)}</label>`).join('')}</span></div>`);
      } else if (prm.type === 'select') {
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><select data-k="${prm.k}">${(prm.options || []).map(o => `<option value="${o.v}"${String(o.v) === String(v) ? ' selected' : ''}>${A.esc(lab(o.l))}</option>`).join('')}</select></div>`);
      } else if (prm.type === 'number') {
        fields.push(`<div class="fld"><label>${A.esc(lab(prm.label))}</label><input type="number" data-k="${prm.k}" value="${A.esc(v)}"></div>`);
      } else {
        fields.push(prm.multi ? `<div class="fld"><label>${A.esc(lab(prm.label))}</label><textarea data-k="${prm.k}" rows="4" dir="auto">${A.esc(v)}</textarea></div>` : `<div class="fld"><label>${A.esc(lab(prm.label))}</label><input type="text" data-k="${prm.k}" value="${A.esc(v)}"></div>`);
      }
    }
    if (c.id === 'magic') {
      fields.push(`<div class="fld"><label>${t('formula')}</label><div class="fx">${['SI(', 'ARRONDI(', 'GAUCHE(', 'DROITE(', 'ANNEE(', 'MOIS(', 'AGE(', 'CONCAT(', 'NBCAR(', 'MAJUSCULE(', 'MINUSCULE('].map(f => `<button type="button" data-fx="${f}">${f.replace('(', '')}</button>`).join('')}${S.ds.cols.slice(0, 8).map(x => `<button type="button" data-col="${A.esc(x.name)}">[${A.esc(x.name)}]</button>`).join('')}</div>
        <span class="sg-none" style="padding:0">${t('magicHelp')}</span></div>`);
    }

    const host = document.createElement('div');
    host.className = 'sheet';
    host.innerHTML = `<div class="shade"></div>
      <div class="panel-sheet" style="--c:${safeColor(c.color)}">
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
        const out = C.apply(applyChain().ds || S.ds, [{ card: c.id, p: read() }], { other: () => S.otherDs, saved: S.saves });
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
  const jobOpts = (title, more) => ({
    title, icon: '🃏',
    name: id => { const f = S.files.find(x => 'f:' + x.id === id), tb = S.tables.find(x => 't:' + x.id === id); return (f || tb || {}).name || id; },
    card: id => { const c = C.get(id, { saved: S.saves }); return c ? (emojiFor(c) + ' ' + (lab(c.label) || c.label.fr)) : id; },
    ...more,
  });
  const reward = () => { S.runs++; S.prog.xp += 30; keepRecipe(); confetti(); float('+30 ' + t('xp'), 'big'); saveProg(); checkQuests(); };
  async function runFull() {
    if (!S.ds || !S.chain.length) return;
    const name = await A.promptBox(t('namePrompt'), t('namePrompt'), (S.ds.name || 'atelier').replace(/\.[^.]+$/, '') + ' — atelier');
    if (name == null) return;
    // background job: progress bar while the whole file goes through the cards, then a « Télécharger » button
    await A.job('game', { file: S.srcId, chain: S.chain, other: S.otherId || undefined, name, format: 'xlsx' }, jobOpts(name, {
      onDone: () => { reward(); paint(); },
    }));
  }
  async function makeTable() {
    if (!S.ds || !S.chain.length) return;
    const name = await A.promptBox(t('namePrompt'), t('namePrompt'), (S.ds.name || 'Atelier') + ' (atelier)');
    if (name == null) return;
    await A.job('game', { file: S.srcId, chain: S.chain, other: S.otherId || undefined, name, toTable: name }, jobOpts(name, {
      onDone: async () => { reward(); await loadLists(); paint(); },
    }));
  }
  async function saveCombo() {
    if (!S.chain.length) return;
    const name = await A.promptBox(t('savePrompt'), t('savePrompt'), 'Mon combo ' + (S.saves.length + 1));
    if (name == null) return;
    const colors = ['#0e7a62', '#2f4b8f', '#b46f00', '#7a4bb4', '#b42318'];
    try {
      await A.api('POST', '/game/saves', { name, chain: S.chain.filter(s => !s.off).map(s => ({ card: s.card, p: s.p })), color: colors[S.saves.length % colors.length], icon: PICS[S.saves.length % PICS.length] });
      S.saves = await A.api('GET', '/game/saves');
      S.prog.xp += 25; A.toast(t('saved'), 'good'); saveProg(); paint();
    } catch (e) { A.fail(e); }
  }

  /* ------------------------------------------------------------------ câblage */
  function wireCombo() {
    const el = S.el;
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = e => { e.stopPropagation(); snapshot(); S.chain.splice(Number(b.dataset.del), 1); paint(); });
    el.querySelectorAll('[data-off]').forEach(b => b.onclick = e => { e.stopPropagation(); snapshot(); const i = Number(b.dataset.off); S.chain[i].off = !S.chain[i].off; paint(); });
    const rs = el.querySelector('#atreset'); if (rs) rs.onclick = () => { snapshot(); S.chain = []; S.focus = -1; paint(); };
    el.querySelectorAll('[data-view]').forEach(st => st.addEventListener('click', e => { if (e.target.closest('button')) return; const i = Number(st.dataset.view); S.focus = S.focus === i ? -1 : i; paint(); }));
    const rp = el.querySelector('#atreplay'); if (rp) rp.onclick = () => { const r = lastRecipe(); if (!r) return; snapshot(); S.chain = JSON.parse(JSON.stringify(r.chain)); paint(); checkQuests(); };
    const mbar = el.querySelector('#atmbar');
    if (mbar) { const go = mbar.querySelector('[data-tocombo]'); if (go) go.onclick = () => el.querySelector('#atcombo').scrollIntoView({ behavior: 'smooth', block: 'start' });
      const mr = mbar.querySelector('[data-mrun]'); if (mr) mr.onclick = runFull; }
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
  async function page(main, opts) {
    S.el = main; S.cross = null; S.wantCross = !!(opts && opts.cross);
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
    deck.onclick = e => {
      const ed = e.target.closest('[data-editsave]'); if (ed) { e.stopPropagation(); return editSaved(ed.dataset.editsave); }
      const dl = e.target.closest('[data-delsave]'); if (dl) { e.stopPropagation(); return deleteSaved(dl.dataset.delsave); }
      const rc = e.target.closest('[data-recipe]'); if (rc) return playRecipe(rc.dataset.recipe);
      const card = e.target.closest('.acard'); if (card) openCard(card.dataset.id);
    };
    const xb = main.querySelector('#atcross'); if (xb) xb.onclick = openCross;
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
    } else if (S.wantCross && S.ds) {
      openCross();
    } else {
      paint();
    }
  }

  window.SahlAtelier = { page, state: () => S };
})();
