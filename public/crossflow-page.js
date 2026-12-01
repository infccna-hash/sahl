/* Combo 1.1 — page « Croiser » : un créateur de requêtes à la manière de Microsoft Access.
 * En haut, le ruban (type de requête, valeurs distinctes, renvoyer, requêtes enregistrées).
 * Au milieu, les tables posées sur le tableau et leurs jointures (propriétés de la jointure).
 * En bas, la grille : Champ, Table, Opération, Tri, Afficher, Critères, Ou, Renommer.
 * Puis la feuille de données (ou le SQL) et les sorties : Excel, nouvelle table, ajout à une table. */
(function () {
  'use strict';
  const A = window.Sahl, F = window.SahlFlow;
  const L = () => (A.LANG() === 'ar' ? 1 : 0);
  const T = {
    title: ['Croiser des fichiers', 'مقارنة الملفات'],
    sub: ['Comme une requête Access : posez vos tables, reliez-les, choisissez les champs.', 'مثل استعلام Access: ضع جداولك، اربطها، واختر الحقول.'],
    files: ['Vos fichiers', 'ملفاتك'], tables: ['Vos tableaux', 'جداولك'], search: ['Chercher un fichier…', 'ابحث عن ملف…'], upload: ['Envoyer un fichier', 'إرسال ملف'],
    drop: ['Glissez vos fichiers ici', 'اسحب ملفاتك إلى هنا'], dropSub: ['ou touchez un fichier dans la liste pour l’ajouter', 'أو المس ملفاً في القائمة لإضافته'],
    rows: ['lignes', 'سطر'], cols: ['colonnes', 'أعمدة'], main: ['Départ', 'البداية'], setMain: ['Partir de ce fichier', 'البدء من هذا الملف'], remove: ['Retirer', 'إزالة'],
    autoLink: ['Relier automatiquement à…', 'ربط تلقائي بـ…'], pickTarget: ['Touchez maintenant l’autre fichier', 'المس الآن الملف الآخر'], tapCol: ['Touchez maintenant une colonne d’un autre fichier', 'المس الآن عموداً في ملف آخر'],
    noGuess: ['Aucune colonne commune trouvée : tirez vous-même une colonne vers l’autre.', 'لم يُعثر على عمود مشترك: اسحب عموداً بنفسك.'],
    keyAdded: ['Champ ajouté à la jointure (clé composée).', 'أضيف الحقل إلى الربط (مفتاح مركب).'],
    common: ['en commun', 'مشترك'], allFields: ['Tous les champs', 'كل الحقول'], toGrid: ['Ajouter à la grille', 'إضافة إلى الشبكة'],
    unreached: ['Ce lien n’est pas relié au fichier ⭐', 'هذا الرابط غير متصل بالملف ⭐'],
    // ribbon
    qtype: ['Type de requête', 'نوع الاستعلام'],
    q_select: ['Sélection', 'تحديد'], q_totals: ['Totaux', 'إجماليات'], q_crosstab: ['Analyse croisée', 'جدولة توافقية'], q_dups: ['Doublons', 'التكرارات'], q_union: ['Union', 'اتحاد'],
    d_select: ['Choisissez des champs, triez, filtrez avec des critères. Une jointure par lien entre deux tables.', 'اختر الحقول، رتّب، وصفِّ بالمعايير. ربط واحد لكل رابط بين جدولين.'],
    d_totals: ['Regroupez des lignes et calculez Somme, Moyenne, Compte, Min, Max… par groupe (ligne « Opération »).', 'جمّع الأسطر واحسب المجموع، المتوسط، العدد… لكل مجموعة (سطر «العملية»).'],
    d_crosstab: ['Un tableau croisé : un champ en lignes, un champ en colonnes, une valeur calculée dans chaque case.', 'جدول توافقي: حقل في الأسطر، حقل في الأعمدة، وقيمة محسوبة في كل خانة.'],
    d_dups: ['Trouvez les lignes qui se répètent sur les champs cochés « Comparer ».', 'اعثر على الأسطر المتكررة في الحقول المؤشَّرة «قارن».'],
    d_union: ['Empilez les fichiers les uns sous les autres ; les colonnes de même nom sont alignées. Les liens sont ignorés.', 'ضع الملفات بعضها تحت بعض؛ تُحاذى الأعمدة ذات الاسم نفسه. تُتجاهل الروابط.'],
    distinct: ['Valeurs distinctes', 'قيم مميزة'], topLbl: ['Renvoyer', 'إرجاع'], topAll: ['Tout', 'الكل'],
    unionAll: ['Garder les doublons (UNION ALL)', 'الاحتفاظ بالتكرارات (UNION ALL)'],
    saveQ: ['Enregistrer', 'حفظ'], openQ: ['Mes requêtes', 'استعلاماتي'], qName: ['Nom de la requête', 'اسم الاستعلام'], qSaved: ['Requête enregistrée.', 'تم حفظ الاستعلام.'],
    noQ: ['Aucune requête enregistrée pour l’instant.', 'لا يوجد استعلام محفوظ بعد.'], qMissing: ['Certains fichiers de cette requête n’existent plus.', 'بعض ملفات هذا الاستعلام لم تعد موجودة.'],
    open: ['Ouvrir', 'فتح'], del: ['Supprimer', 'حذف'], newQ: ['Nouvelle requête', 'استعلام جديد'], newAsk: ['Vider le tableau et la grille ?', 'إفراغ اللوحة والشبكة؟'],
    // join dialog
    jTitle: ['Propriétés de la jointure', 'خصائص الربط'], jLeft: ['Table de gauche', 'الجدول الأيسر'], jRight: ['Table de droite', 'الجدول الأيمن'],
    jKeys: ['Champs reliés', 'الحقول المرتبطة'], jAddKey: ['＋ Ajouter un champ (clé composée)', '＋ إضافة حقل (مفتاح مركب)'], jSwap: ['Intervertir', 'تبديل'],
    j_inner: ['Seulement les lignes dont les champs reliés sont égaux dans les deux tables', 'فقط الأسطر التي تتساوى حقولها المرتبطة في الجدولين'],
    j_left: ['Toutes les lignes de « {a} » et seulement celles de « {b} » qui correspondent', 'كل أسطر «{a}» وفقط ما يطابقها من «{b}»'],
    j_right: ['Toutes les lignes de « {b} » et seulement celles de « {a} » qui correspondent', 'كل أسطر «{b}» وفقط ما يطابقها من «{a}»'],
    j_full: ['Toutes les lignes des deux tables, reliées quand c’est possible', 'كل أسطر الجدولين، مرتبطة عند الإمكان'],
    j_anti: ['Les lignes de « {a} » qui n’ont pas de correspondance dans « {b} »', 'أسطر «{a}» التي لا مقابل لها في «{b}»'],
    j_antiB: ['Les lignes de « {b} » qui n’ont pas de correspondance dans « {a} »', 'أسطر «{b}» التي لا مقابل لها في «{a}»'],
    j_flag: ['Toutes les lignes de « {a} » + une colonne OUI / NON « présent dans {b} »', 'كل أسطر «{a}» + عمود نعم / لا «موجود في {b}»'],
    jt_inner: ['Jointure interne', 'ربط داخلي'], jt_left: ['Jointure gauche', 'ربط أيسر'], jt_right: ['Jointure droite', 'ربط أيمن'], jt_full: ['Jointure complète', 'ربط كامل'],
    jt_anti: ['Non-correspondance', 'عدم تطابق'], jt_antiB: ['Non-correspondance', 'عدم تطابق'], jt_flag: ['Présence OUI / NON', 'وجود نعم / لا'],
    s_inner: ['dans les deux', 'في الاثنين'], s_left: ['tout {a}', 'كل {a}'], s_right: ['tout {b}', 'كل {b}'], s_full: ['tout', 'الكل'], s_anti: ['{a} sans {b}', '{a} بدون {b}'], s_antiB: ['{b} sans {a}', '{b} بدون {a}'], s_flag: ['OUI / NON', 'نعم / لا'],
    delLink: ['Supprimer la jointure', 'حذف الربط'], ok: ['OK', 'موافق'],
    // grid
    grid: ['Grille de la requête', 'شبكة الاستعلام'], addAll: ['＊ Tous les champs', '＊ كل الحقول'], addExpr: ['ƒx Champ calculé', 'ƒx حقل محسوب'], critHelp: ['Aide critères', 'مساعدة المعايير'], clearGrid: ['Vider la grille', 'إفراغ الشبكة'],
    r_field: ['Champ', 'الحقل'], r_table: ['Table', 'الجدول'], r_total: ['Opération', 'العملية'], r_xt: ['Analyse', 'التحليل'], r_cmp: ['Comparer', 'قارن'], r_sort: ['Tri', 'الفرز'], r_show: ['Afficher', 'إظهار'],
    r_crit: ['Critères', 'المعايير'], r_or: ['Ou', 'أو'], r_alias: ['Renommer', 'إعادة تسمية'],
    addField: ['＋ Ajouter un champ…', '＋ إضافة حقل…'], expr: ['ƒx Champ calculé…', 'ƒx حقل محسوب…'], exprPh: ['Annuel: [Salaire]*12', 'سنوي: [Salaire]*12'], calc: ['Calculé', 'محسوب'],
    sortNone: ['(aucun)', '(بدون)'], asc: ['Croissant', 'تصاعدي'], desc: ['Décroissant', 'تنازلي'],
    a_group: ['Regroupement', 'تجميع'], a_sum: ['Somme', 'مجموع'], a_avg: ['Moyenne', 'متوسط'], a_min: ['Min', 'أدنى'], a_max: ['Max', 'أقصى'], a_count: ['Compte', 'عدد'], a_first: ['Premier', 'الأول'], a_last: ['Dernier', 'الأخير'], a_where: ['Où (filtre)', 'حيث (تصفية)'],
    x_none: ['—', '—'], x_row: ['En-tête de ligne', 'رأس السطر'], x_col: ['En-tête de colonne', 'رأس العمود'], x_val: ['Valeur', 'القيمة'],
    critPh: ['ex. >5000', 'مثال: >5000'], orPh: ['ex. Oran', 'مثال: Oran'],
    left: ['Vers la gauche', 'إلى اليسار'], right: ['Vers la droite', 'إلى اليمين'], rmField: ['Retirer ce champ', 'إزالة هذا الحقل'],
    gridEmpty: ['Grille vide : tous les champs des tables reliées sont affichés (*). Ajoutez des champs pour choisir, trier, filtrer ou calculer.', 'الشبكة فارغة: تُعرض كل حقول الجداول المرتبطة (*). أضف حقولاً لتختار، ترتّب، تصفّي أو تحسب.'],
    xtNeed: ['Analyse croisée : choisissez au moins un « En-tête de ligne », un « En-tête de colonne » et une « Valeur ».', 'الجدولة التوافقية: اختر «رأس سطر» و«رأس عمود» و«قيمة» على الأقل.'],
    totNeed: ['Totaux : ajoutez des champs, puis choisissez pour chacun Regroupement, Somme, Compte…', 'الإجماليات: أضف حقولاً ثم اختر لكل واحد تجميع، مجموع، عدد…'],
    // help
    helpTitle: ['Écrire un critère', 'كتابة معيار'],
    helpRows: [[
      ['Alger', 'égal à Alger (majuscules et accents ignorés)'], ['<>suspendu', 'différent de suspendu'], ['>5000', 'plus grand que 5000'], ['<=31/12/2020', 'jusqu’au 31/12/2020'],
      ['Entre 10 Et 20', 'de 10 à 20 compris'], ['Comme "Ben*"', 'commence par Ben (* = n’importe quoi, ? = une lettre)'], ['*ali*', 'contient ali'],
      ['Dans (Alger;Oran)', 'l’une de ces valeurs'], ['Est Null', 'case vide'], ['Est Pas Null', 'case remplie'], ['Pas Alger', 'tout sauf Alger'],
      ['>Date()-30', 'depuis 30 jours'], ['>5 Et <10', 'les deux conditions'], ['Alger Ou Oran', 'l’une ou l’autre'],
    ], [
      ['Alger', 'يساوي Alger (دون اعتبار الحروف الكبيرة)'], ['<>suspendu', 'يختلف عن suspendu'], ['>5000', 'أكبر من 5000'], ['<=31/12/2020', 'حتى 31/12/2020'],
      ['Entre 10 Et 20', 'من 10 إلى 20'], ['Comme "Ben*"', 'يبدأ بـ Ben (* = أي شيء، ? = حرف)'], ['*ali*', 'يحتوي ali'],
      ['Dans (Alger;Oran)', 'إحدى هذه القيم'], ['Est Null', 'خانة فارغة'], ['Est Pas Null', 'خانة مملوءة'], ['Pas Alger', 'الكل ما عدا Alger'],
      ['>Date()-30', 'منذ 30 يوماً'], ['>5 Et <10', 'الشرطان معاً'], ['Alger Ou Oran', 'أحدهما'],
    ]],
    helpOr: ['La ligne « Ou » : une ligne est gardée si TOUS les critères de la ligne « Critères » sont vrais, OU si tous ceux de la ligne « Ou » le sont.', 'سطر «أو»: يُحتفظ بالسطر إذا تحققت كل معايير سطر «المعايير»، أو كل معايير سطر «أو».'],
    helpExpr: ['Champ calculé : Nom: formule, avec les colonnes entre crochets. Ex. Annuel: [Salaire]*12 · Âge: AGE([Date de naissance]) · Statut: SI([Net]>0;"payé";"non")', 'حقل محسوب: الاسم: معادلة، والأعمدة بين معقوفين. مثال: Annuel: [Salaire]*12'],
    // result
    result: ['Résultat', 'النتيجة'], datasheet: ['Feuille de données', 'ورقة البيانات'], sqlView: ['SQL', 'SQL'], copy: ['Copier', 'نسخ'], copied: ['Copié.', 'تم النسخ.'],
    resultEmpty: ['Posez au moins un fichier sur le tableau.', 'ضع ملفاً واحداً على الأقل في اللوحة.'],
    download: ['Télécharger Excel', 'تنزيل إكسل'], toTable: ['Créer une table', 'إنشاء جدول'], append: ['Ajouter à une table…', 'إضافة إلى جدول…'], toAtelier: ['Continuer dans l’Atelier', 'المتابعة في الورشة'],
    namePrompt: ['Nom du résultat', 'اسم النتيجة'], done: ['Fichier prêt.', 'الملف جاهز.'], tableDone: ['Table créée : {n} lignes.', 'تم إنشاء جدول: {n} سطر.'],
    appTitle: ['Ajouter le résultat à une table', 'إضافة النتيجة إلى جدول'], appSub: ['Les colonnes sont versées dans les colonnes de même nom. Les autres sont ignorées.', 'تُصب الأعمدة في الأعمدة ذات الاسم نفسه. ويُتجاهل الباقي.'],
    appMatch: ['{n} colonne(s) en commun', '{n} عمود مشترك'], appDone: ['{n} lignes ajoutées à « {t} ».', 'أضيف {n} سطر إلى «{t}».'], appSkip: ['Ignorées : {c}', 'تم تجاهل: {c}'], appAsk: ['Ajouter {n} lignes à « {t} » ?', 'إضافة {n} سطر إلى «{t}»؟'],
    sample: ['Aperçu sur les 2 000 premières lignes de chaque fichier ; Excel et les tables se calculent sur les fichiers entiers.', 'معاينة على أول 2000 سطر من كل ملف؛ إكسل والجداول تُحسب على الملفات كاملة.'],
    clear: ['Tout effacer', 'مسح الكل'], max: ['10 fichiers au maximum.', '10 ملفات كحد أقصى.'],
    loading: ['Chargement…', 'جارٍ التحميل…'], more: ['… et {n} autres lignes', '… و{n} سطر آخر'],
    reader: ['Pour enregistrer le résultat, il faut le rôle Agent.', 'لحفظ النتيجة يلزم دور «عون».'],
    f_join: ['après jointures', 'بعد الربط'], f_crit: ['après critères', 'بعد المعايير'], f_groups: ['groupes', 'مجموعات'], f_union: ['fichiers empilés', 'ملفات مكدسة'],
    tooMany: ['Trop de lignes : une jointure multiplie les lignes (plusieurs correspondances). Ajoutez un champ à la jointure ou un critère.', 'أسطر كثيرة جداً: الربط يضاعف الأسطر. أضف حقلاً إلى الربط أو معياراً.'],
  };
  const t = k => (T[k] || [k, k])[L()];
  const tf = (k, o) => t(k).replace(/\{(\w+)\}/g, (m, x) => (o[x] != null ? o[x] : m));
  const COLORS = ['#14a37f', '#0ea5e9', '#8b5cf6', '#f59e0b', '#ec4899', '#ef4444', '#06b6d4', '#84cc16', '#a855f7', '#64748b'];
  const QTYPES = [['select', '🔎'], ['totals', 'Σ'], ['crosstab', '▦'], ['dups', '👯'], ['union', '🧱']];
  const JOIN_UI = ['inner', 'left', 'right', 'full', 'anti', 'antiB', 'flag'];
  const AGGS = ['group', 'sum', 'avg', 'min', 'max', 'count', 'first', 'last', 'where'];
  const TOPS = ['', '5', '10', '25', '100', '500', '5%', '25%'];
  const LEGACY = { both: 'inner', all: 'left', missing: 'anti', flag: 'flag' };

  const S = { el: null, files: [], tables: [], nodes: [], links: [], main: null, data: {}, sel: null, auto: null, q: '', seq: 1,
    fields: [], qtype: 'select', distinct: false, top: '', unionAll: true, view: 'data', fseq: 1 };
  const normLink = l => {
    const keys = Array.isArray(l.keys) && l.keys.length ? l.keys : (l.ca && l.cb ? [{ ca: l.ca, cb: l.cb }] : []);
    const join = JOIN_UI.includes(l.join) ? l.join : LEGACY[l.mode] || 'inner';
    return { id: l.id, a: l.a, b: l.b, keys, join, ca: (keys[0] || {}).ca, cb: (keys[0] || {}).cb };
  };
  const state = () => ({ nodes: S.nodes, links: S.links, main: S.main, fields: S.fields, qtype: S.qtype, distinct: S.distinct, top: S.top, unionAll: S.unionAll });
  const save = () => { try { localStorage.setItem('combo_flow', JSON.stringify(state())); } catch (e) { /* private mode */ } };
  const load = v => {
    S.nodes = Array.isArray(v.nodes) ? v.nodes : []; S.links = (v.links || []).map(normLink); S.main = v.main || null;
    S.fields = Array.isArray(v.fields) ? v.fields.map(f => ({ ...f, id: f.id || 'f' + (S.fseq++) })) : [];
    S.qtype = QTYPES.some(q => q[0] === v.qtype) ? v.qtype : 'select'; S.distinct = !!v.distinct; S.top = TOPS.includes(v.top) ? v.top : ''; S.unionAll = v.unionAll !== false;
  };
  const restore = () => { try { const v = JSON.parse(localStorage.getItem('combo_flow') || 'null'); if (v && Array.isArray(v.nodes)) load(v); } catch (e) { /* ignore */ } };
  const savedQs = () => { try { return JSON.parse(localStorage.getItem('combo_queries') || '[]') || []; } catch (e) { return []; } };
  const putQs = list => { try { localStorage.setItem('combo_queries', JSON.stringify(list.slice(0, 40))); } catch (e) { /* ignore */ } };
  const srcName = id => { if (id === '@u') return 'Union'; const f = S.files.find(x => 'f:' + x.id === id); if (f) return f.name; const tb = S.tables.find(x => 't:' + x.id === id); return tb ? tb.name : (S.data[id] && S.data[id].name) || id; };
  const short = (id, n) => { const s = srcName(id).replace(/\.[^.]+$/, ''); return n && s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const colorOf = id => (S.nodes.find(n => n.id === id) || {}).color || '#64748b';
  const colName = (node, code) => ((S.data[node] || { cols: [] }).cols.find(k => k.c === code) || {}).name || code;
  const unionDs = () => F.union(S.data, { nodes: S.nodes.map(n => n.id).filter(id => S.data[id]), unionAll: true, unionSource: true });
  const topOf = () => (S.top ? { n: parseFloat(S.top), pct: S.top.endsWith('%') } : null);
  const plan = () => ({ type: S.qtype, main: S.main, nodes: S.nodes.map(n => n.id), links: S.links, distinct: S.distinct, top: topOf(), unionAll: S.unionAll,
    fields: S.fields.filter(f => (S.qtype === 'union') === (f.src === '@u') || f.expr != null).map(({ id, ...f }) => f) });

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
    const n = { id, x: x == null ? 30 + (S.nodes.length % 3) * 340 : x, y: y == null ? 30 + Math.floor(S.nodes.length / 3) * 300 : y, color: COLORS.find(c => !used.has(c)) || COLORS[0] };
    S.nodes.push(n); if (!S.main) S.main = id;
    drawBoard();
    try { await loadData(id); } catch (e) { A.fail(e); S.nodes = S.nodes.filter(x => x.id !== id); if (S.main === id) S.main = (S.nodes[0] || {}).id || null; }
    // a second file arrives: link it automatically when a common column is obvious (Access does the same with same-name keys)
    if (S.nodes.length >= 2 && !S.links.some(l => l.a === id || l.b === id)) {
      const other = S.nodes.find(m => m.id !== id && S.data[m.id]);
      if (other && S.data[id]) { const g = F.guess(S.data[other.id], S.data[id]); if (g && g.sc > 0.3) S.links.push(normLink({ id: 'l' + Date.now(), a: other.id, b: id, keys: [{ ca: g.a, cb: g.b }], join: 'inner' })); }
    }
    save(); drawAll();
  }
  function flash(id) { const el = S.el.querySelector(`.xn[data-node="${CSS.escape(id)}"]`); if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }

  /* ------------------------------------------------------------------ page */
  async function page(main, preset) {
    S.el = main; S.sel = null; S.auto = null;
    restore();
    main.innerHTML = `<div class="xf">
      <header class="xf-head"><div><h1>🔀 ${t('title')}</h1><p>${t('sub')}</p></div></header>
      <div class="xf-ribbon" id="xfrib"></div>
      <div class="xf-main">
        <aside class="xf-side"><div class="xf-search">${A.icon('search')}<input type="search" id="xfq" placeholder="${A.esc(t('search'))}"></div>
          <div id="xflist" class="xf-list"><div class="xf-muted">${t('loading')}</div></div>
          <button class="xf-up" id="xfup">${A.icon('upload')}${t('upload')}</button><input type="file" id="xffile" hidden accept=".xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.txt,.dbf"></aside>
        <section class="xf-board" id="xfboard"><div class="xf-canvas" id="xfcanvas"><svg class="xf-svg" id="xfsvg"></svg></div><div class="xf-hint" id="xfhint" hidden></div>
          <button class="xf-clear" id="xfclear" hidden>🗑 ${t('clear')}</button></section>
      </div>
      <section class="xq" id="xq"></section>
      <section class="xf-result" id="xfres"></section></div>`;
    try {
      const [files, tables] = await Promise.all([A.api('GET', '/game/files').catch(() => []), A.api('GET', '/tables').catch(() => [])]);
      S.files = files; S.tables = tables;
    } catch (e) { A.fail(e); }
    pruneMissing();
    drawRibbon(); drawList(); drawBoard(); wire();
    await Promise.all(S.nodes.map(n => loadData(n.id).catch(() => null)));
    if (preset && exists(preset)) { if (!S.nodes.some(n => n.id === preset)) await addNode(preset); S.main = preset; save(); }
    drawAll();
  }
  const exists = id => S.files.some(f => 'f:' + f.id === id) || S.tables.some(x => 't:' + x.id === id);
  function pruneMissing() {
    S.nodes = S.nodes.filter(n => exists(n.id)); const ids = new Set(S.nodes.map(n => n.id));
    S.links = S.links.filter(l => ids.has(l.a) && ids.has(l.b));
    S.fields = S.fields.filter(f => f.expr != null || f.src === '@u' || ids.has(f.src));
    if (!ids.has(S.main)) S.main = (S.nodes[0] || {}).id || null;
  }
  function drawAll() { drawRibbon(); drawBoard(); drawGrid(); drawResult(); }

  /* ------------------------------------------------------------- ribbon */
  function drawRibbon() {
    const box = S.el && S.el.querySelector('#xfrib'); if (!box) return;
    box.innerHTML = `<div class="xr-group"><span class="xr-lbl">${t('qtype')}</span><div class="xr-types" role="radiogroup">${QTYPES.map(([q, ic]) => `<button role="radio" aria-checked="${S.qtype === q}" data-qt="${q}" class="${S.qtype === q ? 'on' : ''}"><span class="xr-ic">${ic}</span>${t('q_' + q)}</button>`).join('')}</div></div>
      <div class="xr-group xr-opts">
        <label class="xr-chk"><input type="checkbox" id="xrdist" ${S.distinct ? 'checked' : ''}>${t('distinct')}</label>
        <label class="xr-top">${t('topLbl')} <select id="xrtop">${TOPS.map(v => `<option value="${v}" ${S.top === v ? 'selected' : ''}>${v || t('topAll')}</option>`).join('')}</select></label>
        ${S.qtype === 'union' ? `<label class="xr-chk"><input type="checkbox" id="xrall" ${S.unionAll ? 'checked' : ''}>${t('unionAll')}</label>` : ''}
      </div>
      <div class="xr-group xr-save"><button id="xrnew">📄 ${t('newQ')}</button><button id="xrsave">💾 ${t('saveQ')}</button><button id="xropen">📂 ${t('openQ')}<span class="xr-n">${savedQs().length || ''}</span></button></div>
      <p class="xr-desc">${t('d_' + S.qtype)}</p>`;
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
    const linked = new Set(S.links.flatMap(l => l.keys.flatMap(k => [l.a === n.id ? k.ca : null, l.b === n.id ? k.cb : null])).filter(Boolean));
    const inGrid = new Set(S.fields.filter(f => f.src === n.id).map(f => f.col));
    return `<div class="xn${isMain ? ' main' : ''}${S.auto === n.id ? ' autosrc' : ''}" data-node="${A.esc(n.id)}" style="--n:${n.color};transform:translate(${n.x}px,${n.y}px)">
      <div class="xn-h" data-drag>
        <span class="xn-ic">${n.id.startsWith('t:') ? '▦' : '📄'}</span>
        <div class="xn-t"><b>${A.esc(srcName(n.id))}</b><small>${ds ? `${A.N(ds.rows.length)}${ds.rows.length >= 2000 ? '+' : ''} ${t('rows')} · ${ds.cols.length} ${t('cols')}` : t('loading')}</small></div>
      </div>
      <div class="xn-tools"><button data-main title="${A.esc(t('setMain'))}" class="${isMain ? 'on' : ''}">⭐${isMain ? ' ' + t('main') : ''}</button><button data-auto title="${A.esc(t('autoLink'))}">🔗</button><button data-rm title="${A.esc(t('remove'))}">✕</button></div>
      <div class="xn-cols">${ds ? `<div class="xc xc-all" data-all><span class="xc-n">＊ ${t('allFields')}</span><button class="xc-add" data-addall title="${A.esc(t('toGrid'))}">＋</button></div>` + ds.cols.map(c => `<div class="xc${linked.has(c.c) ? ' linked' : ''}${inGrid.has(c.c) ? ' ingrid' : ''}${S.sel && S.sel.node === n.id && S.sel.col === c.c ? ' sel' : ''}" data-col="${A.esc(c.c)}"><span class="xc-dot" aria-hidden="true"></span><span class="xc-n">${A.esc(c.name)}</span><button class="xc-add" data-addf title="${A.esc(t('toGrid'))}">＋</button></div>`).join('') : ''}</div>
    </div>`;
  }
  function drawBoard() {
    const cv = S.el && S.el.querySelector('#xfcanvas'); if (!cv) return;
    cv.querySelectorAll('.xn, .xl-badge, .xf-empty').forEach(x => x.remove());
    if (!S.nodes.length) cv.insertAdjacentHTML('beforeend', `<div class="xf-empty"><div>📂➡️🔀</div><b>${t('drop')}</b><small>${t('dropSub')}</small></div>`);
    cv.insertAdjacentHTML('beforeend', S.nodes.map(nodeHTML).join(''));
    const w = Math.max(900, ...S.nodes.map(n => n.x + 260)), h = Math.max(460, ...S.nodes.map(n => n.y + 360));
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    cv.classList.toggle('union', S.qtype === 'union');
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
  function pairGeom(l, k) {
    const na = S.el.querySelector(`.xn[data-node="${CSS.escape(l.a)}"]`), nb = S.el.querySelector(`.xn[data-node="${CSS.escape(l.b)}"]`); if (!na || !nb) return null;
    const ra = na.getBoundingClientRect(), rb = nb.getBoundingClientRect();
    const p = anchor(l.a, k.ca, rb.left + rb.width / 2), q = anchor(l.b, k.cb, ra.left + ra.width / 2); if (!p || !q) return null;
    const dx = Math.max(50, Math.abs(q.x - p.x) / 2);
    const d = `M${p.x},${p.y} C${p.x + (p.right ? dx : -dx)},${p.y} ${q.x + (q.right ? dx : -dx)},${q.y} ${q.x},${q.y}`;
    return { d, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2, aLeft: p.x <= q.x };
  }
  function orientation() {
    const res = {}; if (!S.main) return res;
    const seen = new Set([S.main]); let go = true;
    while (go) { go = false; for (const l of S.links) { if (res[l.id]) continue; if (seen.has(l.a) && !seen.has(l.b)) { res[l.id] = { from: l.a, to: l.b }; seen.add(l.b); go = true; } else if (seen.has(l.b) && !seen.has(l.a)) { res[l.id] = { from: l.b, to: l.a }; seen.add(l.a); go = true; } else if (seen.has(l.a) && seen.has(l.b)) { res[l.id] = { from: l.a, to: l.b, extra: true }; } } }
    return res;
  }
  // the Venn picture of a join: which part of the two circles is kept
  let vseq = 0;
  function venn(join, ca, cb, mirror) {
    const id = 'vn' + (vseq++), A1 = '<circle cx="15" cy="13" r="10"/>', B1 = '<circle cx="27" cy="13" r="10"/>';
    const mix = `color-mix(in srgb, ${ca} 50%, ${cb})`;
    const fillA = `<circle cx="15" cy="13" r="10" style="fill:${ca}"/>`, fillB = `<circle cx="27" cy="13" r="10" style="fill:${cb}"/>`;
    const lens = c => `<circle cx="15" cy="13" r="10" clip-path="url(#${id})" style="fill:${c}"/>`;
    const body = {
      inner: lens(mix), left: fillA + lens(mix), right: fillB + lens(mix), full: fillA + fillB + lens(mix),
      anti: fillA + lens('#fff'), antiB: fillB + lens('#fff'), flag: fillA + lens(mix),
    }[join] || lens(mix);
    return `<svg class="venn${mirror ? ' mir' : ''}" viewBox="0 0 42 26" width="42" height="26" aria-hidden="true"><defs><clipPath id="${id}">${B1}</clipPath></defs>${body}<g class="vo" style="stroke:${ca}">${A1}</g><g class="vo${join === 'flag' ? ' dash' : ''}" style="stroke:${cb}">${B1}</g></svg>`;
  }
  function drawLinks() {
    const cv = S.el && S.el.querySelector('#xfcanvas'); if (!cv) return;
    const svg = cv.querySelector('#xfsvg'); svg.setAttribute('width', cv.style.width); svg.setAttribute('height', cv.style.height);
    cv.querySelectorAll('.xl-badge').forEach(x => x.remove());
    const ori = orientation(), uni = S.qtype === 'union';
    let paths = '';
    for (const l of S.links) {
      const o = ori[l.id], col = o && !uni ? colorOf(o.to) : '#cbd5e1';
      let first = null;
      for (const k of l.keys) {
        const g = pairGeom(l, k); if (!g) continue; if (!first) first = g;
        paths += `<path d="${g.d}" class="xl${o && !uni ? '' : ' off'}" style="--l:${col}"/><path d="${g.d}" class="xl-hit" data-link="${A.esc(l.id)}"/>`;
      }
      if (!first) continue;
      let n = '';
      if (o && S.data[l.a] && S.data[l.b]) { const c = F.counts(S.data[l.a], l.keys.map(k => k.ca), S.data[l.b], l.keys.map(k => k.cb)); if (c) n = `<b>${A.N(c.both)}</b> ${t('common')}`; }
      const label = o ? tf('s_' + l.join, { a: short(l.a, 12), b: short(l.b, 12) }) : t('unreached');
      cv.insertAdjacentHTML('beforeend', `<button class="xl-badge${o && !uni ? '' : ' off'}" data-link="${A.esc(l.id)}" title="${A.esc(t('jTitle'))}" style="--l:${col};transform:translate(${Math.round(first.mx)}px,${Math.round(first.my)}px) translate(-50%,-50%)">${venn(l.join, colorOf(l.a), colorOf(l.b), !first.aLeft)}<span class="xl-txt">${n ? `<span class="xl-n">${n}${l.keys.length > 1 ? ` · 🔑${l.keys.length}` : ''}</span>` : ''}<span class="xl-m">${A.esc(label)}</span></span></button>`);
    }
    svg.innerHTML = paths + (S.drag ? `<path d="${S.drag.d}" class="xl temp"/>` : '');
  }

  /* ------------------------------------------------------- join dialog */
  function joinDialog(id) {
    const l = S.links.find(k => k.id === id); if (!l) return;
    const da = S.data[l.a], db = S.data[l.b];
    const counted = {};
    if (da && db) {
      for (const j of JOIN_UI) {
        try { counted[j] = F.query({ a: da, b: db }, { main: 'a', links: [{ id: 'x', a: 'a', b: 'b', keys: l.keys, join: j }] }, { cap: 200000 }).ds.rows.length; } catch (e) { counted[j] = null; }
      }
    }
    const opt = (ds, v) => (ds ? ds.cols.map(c => `<option value="${A.esc(c.c)}" ${c.c === v ? 'selected' : ''}>${A.esc(c.name)}</option>`).join('') : '');
    const names = { a: short(l.a, 40), b: short(l.b, 40) };
    const md = A.modal(`<div class="mhead"><h2>🔗 ${t('jTitle')}</h2></div>
      <div class="xj">
        <div class="xj-tabs"><div style="--n:${colorOf(l.a)}"><small>${t('jLeft')}</small><b>${A.esc(names.a)}</b></div><button type="button" id="xjswap" title="${A.esc(t('jSwap'))}">⇄</button><div style="--n:${colorOf(l.b)}"><small>${t('jRight')}</small><b>${A.esc(names.b)}</b></div></div>
        <h3>${t('jKeys')}</h3>
        <div class="xj-keys">${l.keys.map((k, i) => `<div class="xj-key" data-i="${i}"><select data-side="ca" aria-label="${A.esc(names.a)}">${opt(da, k.ca)}</select><span>=</span><select data-side="cb" aria-label="${A.esc(names.b)}">${opt(db, k.cb)}</select><button type="button" data-rmkey ${l.keys.length < 2 ? 'disabled' : ''} title="${A.esc(t('rmField'))}">✕</button></div>`).join('')}
          <button type="button" class="xj-addkey" id="xjadd">${t('jAddKey')}</button></div>
        <div class="xj-opts" role="radiogroup">${JOIN_UI.map((j, i) => `<button type="button" role="radio" aria-checked="${l.join === j}" data-join="${j}" class="${l.join === j ? 'on' : ''}"><span class="xj-num">${i + 1}</span>${venn(j, colorOf(l.a), colorOf(l.b))}<span class="xj-txt"><b>${t('jt_' + j)}</b><small>${A.esc(tf('j_' + j, names))}</small></span>${counted[j] != null ? `<em>${A.N(counted[j])}</em>` : (da && db ? '<em>200 000+</em>' : '')}</button>`).join('')}</div>
      </div>
      <div class="mfoot"><button type="button" class="danger-l" id="xjdel">🗑 ${t('delLink')}</button><button type="button" class="pri" data-close>${t('ok')}</button></div>`, true);
    const el = md.el;
    const redo = () => { md.close(); save(); drawBoard(); drawGrid(); drawResult(); joinDialog(id); };
    el.querySelectorAll('[data-join]').forEach(b => { b.onclick = () => { l.join = b.dataset.join; redo(); }; });
    el.querySelectorAll('.xj-key select').forEach(s => { s.onchange = () => { const i = +s.closest('.xj-key').dataset.i; l.keys[i][s.dataset.side] = s.value; l.ca = l.keys[0].ca; l.cb = l.keys[0].cb; redo(); }; });
    el.querySelectorAll('[data-rmkey]').forEach(b => { b.onclick = () => { const i = +b.closest('.xj-key').dataset.i; l.keys.splice(i, 1); l.ca = l.keys[0].ca; l.cb = l.keys[0].cb; redo(); }; });
    el.querySelector('#xjadd').onclick = () => {
      const usedA = new Set(l.keys.map(k => k.ca)), usedB = new Set(l.keys.map(k => k.cb));
      const ca = (da.cols.find(c => !usedA.has(c.c)) || da.cols[0]).c;
      const cb = (db.cols.find(c => !usedB.has(c.c) && F.fold(c.name) === F.fold(colName(l.a, ca))) || db.cols.find(c => !usedB.has(c.c)) || db.cols[0]).c;
      l.keys.push({ ca, cb }); redo();
    };
    el.querySelector('#xjswap').onclick = () => { [l.a, l.b] = [l.b, l.a]; l.keys = l.keys.map(k => ({ ca: k.cb, cb: k.ca })); l.join = { left: 'right', right: 'left', anti: 'antiB', antiB: 'anti' }[l.join] || l.join; l.ca = l.keys[0].ca; l.cb = l.keys[0].cb; redo(); };
    el.querySelector('#xjdel').onclick = () => { S.links = S.links.filter(k => k.id !== id); md.close(); save(); drawAll(); };
  }

  /* ---------------------------------------------------------------- grid */
  function fieldSources() {
    // the tables offered in the « Champ » list: every file on the board (or the union of them)
    if (S.qtype === 'union') { const U = unionDs(); return [{ id: '@u', name: 'Union', cols: U.cols }]; }
    return S.nodes.filter(n => S.data[n.id]).map(n => ({ id: n.id, name: short(n.id), cols: S.data[n.id].cols }));
  }
  function fieldOptions(f, srcs) {
    return srcs.map(s => `<optgroup label="${A.esc(s.name)}">${s.cols.map(c => `<option value="${A.esc(s.id + '|' + c.c)}" ${f && f.src === s.id && f.col === c.c ? 'selected' : ''}>${A.esc(c.name)}</option>`).join('')}</optgroup>`).join('')
      + `<option value="@expr" ${f && f.expr != null ? 'selected' : ''}>${t('expr')}</option>`;
  }
  function addFields(list) { for (const f of list) S.fields.push({ id: 'f' + (S.fseq++), show: true, sort: '', crit: '', or: '', agg: S.qtype === 'totals' ? 'group' : '', alias: '', xt: '', key: S.qtype === 'dups', ...f }); save(); drawBoard(); drawGrid(); drawResult(); }
  function drawGrid() {
    const box = S.el && S.el.querySelector('#xq'); if (!box) return;
    const srcs = fieldSources(), qt = S.qtype;
    const visible = S.fields.filter(f => f.expr != null || (qt === 'union' ? f.src === '@u' : f.src !== '@u'));
    const cell = (f, html) => `<td data-f="${A.esc(f.id)}" style="--n:${f.expr != null ? '#a855f7' : colorOf(f.src)}">${html}</td>`;
    const row = (cls, label, fn, extra) => `<tr class="${cls}"><th scope="row">${label}</th>${visible.map(f => cell(f, fn(f))).join('')}<td class="xq-new">${extra || ''}</td></tr>`;
    const sel = (k, f, opts) => `<select data-k="${k}">${opts.map(([v, lbl]) => `<option value="${v}" ${(f[k] || '') === v ? 'selected' : ''}>${A.esc(lbl)}</option>`).join('')}</select>`;
    const inp = (k, f, ph) => `<input type="text" data-k="${k}" value="${A.esc(f[k] || '')}" placeholder="${A.esc(ph || '')}" spellcheck="false">`;
    const chk = (k, f) => `<label class="xq-chk"><input type="checkbox" data-k="${k}" ${k === 'show' ? (f.show !== false ? 'checked' : '') : (f[k] ? 'checked' : '')}><span></span></label>`;
    const tableOf = f => (f.expr != null ? `<span class="xq-tb calc">ƒx ${t('calc')}</span>` : `<span class="xq-tb"><i></i>${A.esc(f.src === '@u' ? 'Union' : short(f.src, 22))}</span>`);
    const fieldCell = f => (f.expr != null
      ? `<select data-k="field" class="xq-fsel">${fieldOptions(f, srcs)}</select><input type="text" data-k="expr" class="xq-expr" value="${A.esc(f.expr)}" placeholder="${A.esc(t('exprPh'))}" spellcheck="false">`
      : `<select data-k="field" class="xq-fsel">${fieldOptions(f, srcs)}</select>`);
    const addSel = `<select id="xqadd" class="xq-addsel"><option value="">${t('addField')}</option>${fieldOptions(null, srcs).replace(/ selected/g, '')}</select>`;
    let note = '';
    if (!visible.length) note = t('gridEmpty');
    else if (qt === 'crosstab' && !(visible.some(f => f.xt === 'row') && visible.some(f => f.xt === 'col') && visible.some(f => f.xt === 'val'))) note = t('xtNeed');
    box.innerHTML = `<div class="xq-bar"><h2>🧮 ${t('grid')}</h2>
        <button id="xqall" ${srcs.length ? '' : 'disabled'}>${t('addAll')}</button><button id="xqexpr">${t('addExpr')}</button><button id="xqhelp">❔ ${t('critHelp')}</button>
        ${visible.length ? `<button id="xqclear" class="xq-clear">🧹 ${t('clearGrid')}</button>` : ''}</div>
      <div class="xq-scroll"><table class="xq-grid"><tbody>
        ${row('r-field', t('r_field'), fieldCell, addSel)}
        ${row('r-table', t('r_table'), tableOf)}
        ${qt === 'totals' ? row('r-total', 'Σ ' + t('r_total'), f => sel('agg', f, AGGS.map(a => [a, t('a_' + a)]))) : ''}
        ${qt === 'crosstab' ? row('r-xt', '▦ ' + t('r_xt'), f => sel('xt', f, [['', t('x_none')], ['row', t('x_row')], ['col', t('x_col')], ['val', t('x_val')]]) + (f.xt === 'val' ? sel('agg', f, AGGS.filter(a => a !== 'group' && a !== 'where').map(a => [a, t('a_' + a)])) : '')) : ''}
        ${qt === 'dups' ? row('r-cmp', '👯 ' + t('r_cmp'), f => chk('key', f)) : ''}
        ${row('r-sort', t('r_sort'), f => sel('sort', f, [['', t('sortNone')], ['asc', '↑ ' + t('asc')], ['desc', '↓ ' + t('desc')]]))}
        ${qt === 'crosstab' ? '' : row('r-show', t('r_show'), f => chk('show', f))}
        ${row('r-crit', t('r_crit'), f => inp('crit', f, t('critPh')))}
        ${row('r-or', t('r_or'), f => inp('or', f, t('orPh')))}
        ${row('r-alias', t('r_alias'), f => inp('alias', f, f.expr != null ? '' : (colName(f.src === '@u' ? null : f.src, f.col) || '')))}
        <tr class="r-mv"><th scope="row"></th>${visible.map((f, i) => cell(f, `<div class="xq-mv"><button data-mv="-1" ${i ? '' : 'disabled'} title="${A.esc(t(L() ? 'right' : 'left'))}">${L() ? '▶' : '◀'}</button><button data-rmf title="${A.esc(t('rmField'))}">✕</button><button data-mv="1" ${i < visible.length - 1 ? '' : 'disabled'} title="${A.esc(t(L() ? 'left' : 'right'))}">${L() ? '◀' : '▶'}</button></div>`)).join('')}<td class="xq-new"></td></tr>
      </tbody></table></div>
      ${note ? `<p class="xq-note">💡 ${A.esc(note)}</p>` : ''}`;
    // union columns: give them names in the Renommer placeholder
    if (qt === 'union') { const U = srcs[0]; box.querySelectorAll('tr.r-alias td[data-f]').forEach(td => { const f = S.fields.find(x => x.id === td.dataset.f); const c = f && U.cols.find(x => x.c === f.col); const i = td.querySelector('input'); if (c && i && f.expr == null) i.placeholder = c.name; }); }
  }
  let typing = null;
  function onGridInput(e) {
    const td = e.target.closest('td[data-f]'); const k = e.target.dataset.k;
    if (!td || !k) return;
    const f = S.fields.find(x => x.id === td.dataset.f); if (!f) return;
    if (k === 'field') {
      const v = e.target.value;
      if (v === '@expr') { delete f.src; delete f.col; f.expr = f.expr || ''; }
      else { const [src, col] = [v.slice(0, v.lastIndexOf('|')), v.slice(v.lastIndexOf('|') + 1)]; delete f.expr; f.src = src; f.col = col; }
      save(); drawBoard(); drawGrid(); drawResult();
      if (v === '@expr') { const i = S.el.querySelector(`td[data-f="${CSS.escape(f.id)}"] .xq-expr`); if (i) i.focus(); }
      return;
    }
    if (e.target.type === 'checkbox') f[k] = e.target.checked;
    else f[k] = e.target.value;
    save();
    if (e.target.tagName === 'INPUT' && e.target.type === 'text') { clearTimeout(typing); typing = setTimeout(drawResult, 350); return; }
    if (k === 'xt') drawGrid();
    drawResult();
  }

  /* --------------------------------------------------------------- result */
  let lastRun = null;
  function drawResult() {
    const box = S.el && S.el.querySelector('#xfres'); if (!box) return;
    const ok = S.qtype === 'union' ? S.nodes.some(n => S.data[n.id]) : S.main && S.data[S.main];
    if (!ok) { box.innerHTML = `<div class="xf-r-empty">🔀 ${t('resultEmpty')}</div>`; lastRun = null; return; }
    let r, err = '';
    try { r = F.query(S.data, plan(), { cap: 200000 }); } catch (e) { err = e.message === 'too_many_rows' ? t('tooMany') : e.message === 'crosstab_roles' ? t('xtNeed') : e.message; }
    lastRun = r || null;
    const sqlText = (() => { try { return F.sql(S.data, plan(), id => short(id)); } catch (e) { return ''; } })();
    const ds = r ? r.ds : { cols: [], rows: [] }, show = ds.rows.slice(0, 100);
    const info = r ? r.info : {};
    const flow = [];
    if (r) {
      if (S.qtype === 'union') flow.push(`<span>🧱 <b>${info.union || 0}</b> ${t('f_union')}</span>`);
      else if (S.links.length) flow.push(`<span>🔗 <b>${A.N(info.joined)}</b> ${t('f_join')}</span>`);
      if (info.matched != null && info.groups == null && info.matched !== info.joined && S.qtype !== 'union') flow.push(`<span>🔎 <b>${A.N(info.matched)}</b> ${t('f_crit')}</span>`);
      if (info.groups != null) flow.push(`<span>Σ <b>${A.N(info.groups)}</b> ${t('f_groups')}</span>`);
    }
    const can = A.can('agent') && !!r;
    box.innerHTML = `<div class="xf-r-head"><h2>✨ ${t('result')}</h2>
        <div class="xf-r-tabs" role="tablist"><button role="tab" data-view="data" aria-selected="${S.view === 'data'}" class="${S.view === 'data' ? 'on' : ''}">📋 ${t('datasheet')}</button><button role="tab" data-view="sql" aria-selected="${S.view === 'sql'}" class="${S.view === 'sql' ? 'on' : ''}">⌨ ${t('sqlView')}</button></div>
        ${r ? `<span class="xf-r-stat"><b>${A.N(ds.rows.length)}</b> ${t('rows')} · <b>${ds.cols.length}</b> ${t('cols')}</span>` : ''}
        ${flow.length ? `<span class="xf-r-flow">${flow.join('<i>›</i>')}</span>` : ''}
        <span class="xf-r-acts"><button id="xfdl" ${can ? '' : 'disabled'}>⬇ ${t('download')}</button><button id="xftb" ${can ? '' : 'disabled'}>▦ ${t('toTable')}</button><button id="xfap" ${can ? '' : 'disabled'}>➕ ${t('append')}</button><button id="xfat" class="primary" ${can ? '' : 'disabled'}>🃏 ${t('toAtelier')}</button></span></div>
      ${err ? `<div class="xf-r-err">⚠ ${A.esc(err)}</div>` : ''}
      ${S.view === 'sql'
        ? `<div class="xf-sql"><button id="xfcopy">📋 ${t('copy')}</button><pre dir="ltr">${A.esc(sqlText)}</pre></div>`
        : (r ? `<div class="xf-r-scroll"><table><thead><tr><th class="rn">#</th>${ds.cols.map(c => `<th style="--n:${c.src ? colorOf(c.src) : '#a855f7'}">${A.esc(c.name)}</th>`).join('')}</tr></thead>
        <tbody>${show.map((row, i) => `<tr><td class="rn">${i + 1}</td>${row.map((v, j) => `<td class="${ds.cols[j].type === 'number' ? 'num' : ''}">${A.esc(String(v == null ? '' : v).slice(0, 80))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '')}
      <div class="xf-r-foot">${ds.rows.length > show.length && S.view === 'data' ? A.esc(tf('more', { n: A.N(ds.rows.length - show.length) })) + ' · ' : ''}${t('sample')}${A.can('agent') ? '' : ' · ' + t('reader')}</div>`;
    box.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => { S.view = b.dataset.view; drawResult(); }; });
    const cp = box.querySelector('#xfcopy'); if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(sqlText); A.toast(t('copied'), 'good'); } catch (e) { /* no clipboard */ } };
    const body = () => ({ nodes: S.nodes.map(n => n.id), main: S.main || (S.nodes[0] || {}).id, links: S.links, query: plan() });
    const defName = () => S.nodes.map(n => short(n.id)).join(' x ').slice(0, 80);
    box.querySelector('#xfdl').onclick = async () => {
      const name = await A.promptBox(t('namePrompt'), t('namePrompt'), defName()); if (name == null) return;
      try { const b = await A.apiRaw('POST', '/flow/run', { ...body(), name, format: 'xlsx' }); const blob = new Blob([b.body], { type: 'application/octet-stream' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = b.filename || 'croisement.xlsx'; document.body.appendChild(a); a.click(); a.remove(); A.toast(t('done'), 'good'); } catch (e) { A.fail(e); }
    };
    const mkTable = async () => {
      const name = await A.promptBox(t('namePrompt'), t('namePrompt'), defName()); if (name == null) return null;
      try { const x = await A.api('POST', '/flow/run', { ...body(), name, toTable: name }); A.toast(tf('tableDone', { n: A.N(x.rows) }), 'good'); S.tables = await A.api('GET', '/tables').catch(() => S.tables); drawList(); return x; } catch (e) { A.fail(e); return null; }
    };
    box.querySelector('#xftb').onclick = mkTable;
    box.querySelector('#xfap').onclick = () => appendDialog(body, ds);
    box.querySelector('#xfat').onclick = async () => { const x = await mkTable(); if (x && window.SahlAtelier) { const st = window.SahlAtelier.state(); st.srcId = 't:' + x.table; st.ds = null; A.go('atelier'); setTimeout(() => { const s = document.querySelector('#atsrc'); if (s) { s.value = 't:' + x.table; s.dispatchEvent(new Event('change')); } }, 600); } };
  }
  // requête Ajout : choose an existing table; columns go where the names match
  async function appendDialog(body, ds) {
    let tables = S.tables;
    try { tables = await A.api('GET', '/tables'); S.tables = tables; } catch (e) { /* keep */ }
    const names = new Set(ds.cols.map(c => F.fold(c.name)));
    const list = tables.map(tb => ({ tb, n: (tb.cols || []).filter(c => names.has(F.fold(c.name))).length })).sort((a, b) => b.n - a.n);
    const md = A.modal(`<div class="mhead"><h2>➕ ${t('appTitle')}</h2></div><p class="xa-sub">${t('appSub')}</p>
      <div class="xa-list">${list.map(({ tb, n }) => `<button type="button" data-t="${tb.id}" ${n ? '' : 'disabled'}><span>▦</span><span><b>${A.esc(tb.name)}</b><small>${A.N(tb.rows || 0)} ${t('rows')} · ${A.esc(tf('appMatch', { n }))}</small></span></button>`).join('') || `<p class="xf-muted">—</p>`}</div>
      <div class="mfoot"><button type="button" data-close>${A.t('cancel')}</button></div>`, true);
    md.el.querySelectorAll('[data-t]').forEach(b => {
      b.onclick = async () => {
        const tb = tables.find(x => String(x.id) === b.dataset.t); md.close();
        if (!(await A.confirmBox(tf('appAsk', { n: A.N((lastRun && lastRun.ds.rows.length) || 0) + (S.nodes.some(n => (S.data[n.id] || { rows: [] }).rows.length >= 2000) ? '+' : ''), t: tb.name })))) return;
        try {
          const x = await A.api('POST', '/flow/run', { ...body(), appendTo: tb.id });
          A.toast(tf('appDone', { n: A.N(x.rows), t: tb.name }) + (x.skipped && x.skipped.length ? ' ' + tf('appSkip', { c: x.skipped.join(', ') }) : ''), 'good');
        } catch (e) { A.fail(e); }
      };
    });
  }

  /* ----------------------------------------------------- saved queries */
  async function saveQuery() {
    const name = await A.promptBox(t('saveQ'), t('qName'), S.qname || S.nodes.map(n => short(n.id)).join(' x ').slice(0, 60)); if (!name) return;
    const list = savedQs().filter(q => q.name !== name);
    list.unshift({ name, at: Date.now(), ...JSON.parse(JSON.stringify(state())) });
    putQs(list); S.qname = name; A.toast(t('qSaved'), 'good'); drawRibbon();
  }
  function openQueries() {
    const list = savedQs();
    const icon = q => (QTYPES.find(x => x[0] === q.qtype) || QTYPES[0])[1];
    const md = A.modal(`<div class="mhead"><h2>📂 ${t('openQ')}</h2></div>
      <div class="xa-list">${list.map((q, i) => `<div class="xa-q"><button type="button" data-open="${i}"><span>${icon(q)}</span><span><b>${A.esc(q.name)}</b><small>${A.esc(t('q_' + (q.qtype || 'select')))} · ${q.nodes.map(n => A.esc(short(n.id, 18))).join(' × ')} · ${new Date(q.at).toLocaleDateString(L() ? 'ar-DZ' : 'fr-FR')}</small></span></button><button type="button" class="xa-del" data-delq="${i}" title="${A.esc(t('del'))}">🗑</button></div>`).join('') || `<p class="xf-muted">${t('noQ')}</p>`}</div>
      <div class="mfoot"><button type="button" data-close>${A.t('cancel')}</button></div>`, true);
    md.el.querySelectorAll('[data-open]').forEach(b => {
      b.onclick = async () => {
        const q = list[+b.dataset.open]; md.close();
        load(q); S.qname = q.name;
        const before = S.nodes.length; pruneMissing(); if (S.nodes.length < before) A.toast(t('qMissing'));
        save(); drawAll();
        await Promise.all(S.nodes.map(n => loadData(n.id).catch(() => null))); drawAll();
      };
    });
    md.el.querySelectorAll('[data-delq]').forEach(b => { b.onclick = () => { const l = savedQs(); l.splice(+b.dataset.delq, 1); putQs(l); md.close(); drawRibbon(); openQueries(); }; });
  }
  function critHelp() {
    const rows = T.helpRows[L()];
    A.modal(`<div class="mhead"><h2>❔ ${t('helpTitle')}</h2></div>
      <div class="xh"><table><tbody>${rows.map(([c, d]) => `<tr><td><code dir="ltr">${A.esc(c)}</code></td><td>${A.esc(d)}</td></tr>`).join('')}</tbody></table>
      <p>${A.esc(t('helpOr'))}</p><p>${A.esc(t('helpExpr'))}</p></div>
      <div class="mfoot"><button type="button" class="pri" data-close>${t('ok')}</button></div>`, true);
  }

  /* ------------------------------------------------------------- input */
  function hint(txt) { const h = S.el.querySelector('#xfhint'); if (!h) return; h.hidden = !txt; h.textContent = txt || ''; }
  function addLink(a, ca, b, cb) {
    if (a === b) return;
    const ex = S.links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    if (ex) {
      // a second line between the same two tables = one more field in the same join (composite key), like Access
      const k = ex.a === a ? { ca, cb } : { ca: cb, cb: ca };
      if (!ex.keys.some(x => x.ca === k.ca && x.cb === k.cb)) { if (ex.keys.length >= 8) return; ex.keys.push(k); A.toast(t('keyAdded')); }
    } else S.links.push(normLink({ id: 'l' + Date.now() + (S.seq++), a, b, keys: [{ ca, cb }], join: 'inner' }));
    S.sel = null; hint(''); save(); drawBoard(); drawGrid(); drawResult();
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
    const reset = () => { S.nodes = []; S.links = []; S.main = null; S.fields = []; S.qname = ''; save(); drawAll(); };
    el.querySelector('#xfclear').onclick = async () => { if (await A.confirmBox(t('newAsk'))) reset(); };

    // ribbon
    const rib = el.querySelector('#xfrib');
    rib.addEventListener('click', async e => {
      const qt = e.target.closest('[data-qt]');
      if (qt) {
        S.qtype = qt.dataset.qt;
        if (S.qtype === 'totals') S.fields.forEach(f => { if (!f.agg) f.agg = 'group'; });
        save(); drawAll(); return;
      }
      if (e.target.closest('#xrsave')) return saveQuery();
      if (e.target.closest('#xropen')) return openQueries();
      if (e.target.closest('#xrnew')) { if (await A.confirmBox(t('newAsk'))) reset(); }
    });
    rib.addEventListener('change', e => {
      if (e.target.id === 'xrdist') S.distinct = e.target.checked;
      else if (e.target.id === 'xrtop') S.top = e.target.value;
      else if (e.target.id === 'xrall') S.unionAll = e.target.checked;
      else return;
      save(); drawResult();
    });

    // grid
    const q = el.querySelector('#xq');
    q.addEventListener('change', e => {
      if (e.target.id === 'xqadd') {
        const v = e.target.value; if (!v) return;
        if (v === '@expr') addFields([{ expr: '' }]);
        else addFields([{ src: v.slice(0, v.lastIndexOf('|')), col: v.slice(v.lastIndexOf('|') + 1) }]);
        const last = S.fields[S.fields.length - 1]; if (last && last.expr != null) { const i = el.querySelector(`td[data-f="${CSS.escape(last.id)}"] .xq-expr`); if (i) i.focus(); }
        return;
      }
      if (e.target.type !== 'text') onGridInput(e);
    });
    q.addEventListener('input', e => { if (e.target.type === 'text') onGridInput(e); });
    q.addEventListener('click', async e => {
      if (e.target.closest('#xqall')) {
        const srcs = fieldSources();
        // Access « * » : every field of every table that takes part in the query
        const ori = orientation(), inQ = new Set([S.main, ...Object.values(ori).map(o => o.to)]);
        return addFields((S.qtype === 'union' ? srcs : srcs.filter(x => inQ.has(x.id))).flatMap(x => x.cols.map(c => ({ src: x.id, col: c.c })))
          .filter(f => !S.fields.some(g => g.src === f.src && g.col === f.col)).slice(0, 60 - S.fields.length));
      }
      if (e.target.closest('#xqexpr')) { addFields([{ expr: '' }]); const last = S.fields[S.fields.length - 1]; const i = el.querySelector(`td[data-f="${CSS.escape(last.id)}"] .xq-expr`); if (i) i.focus(); return; }
      if (e.target.closest('#xqhelp')) return critHelp();
      if (e.target.closest('#xqclear')) { S.fields = S.fields.filter(f => (S.qtype === 'union') !== (f.src === '@u') && f.expr == null); save(); drawBoard(); drawGrid(); drawResult(); return; }
      const td = e.target.closest('td[data-f]'); if (!td) return;
      const i = S.fields.findIndex(f => f.id === td.dataset.f); if (i < 0) return;
      if (e.target.closest('[data-rmf]')) { S.fields.splice(i, 1); save(); drawBoard(); drawGrid(); drawResult(); return; }
      const mv = e.target.closest('[data-mv]');
      if (mv) {
        // move among the visible fields
        const vis = S.fields.filter(f => f.expr != null || (S.qtype === 'union' ? f.src === '@u' : f.src !== '@u'));
        const vi = vis.indexOf(S.fields[i]), other = vis[vi + Number(mv.dataset.mv)]; if (!other) return;
        const j = S.fields.indexOf(other); [S.fields[i], S.fields[j]] = [S.fields[j], S.fields[i]];
        save(); drawGrid(); drawResult();
      }
    });

    // node buttons, link badges, tap-to-link, add-to-grid
    cv.addEventListener('click', e => {
      const badge = e.target.closest('.xl-badge'), hit = e.target.closest('.xl-hit');
      if (badge || hit) return joinDialog((badge || hit).dataset.link);
      const nEl = e.target.closest('.xn'); if (!nEl) return;
      const id = nEl.dataset.node;
      if (e.target.closest('[data-addf]')) { const c = e.target.closest('.xc').dataset.col; if (S.qtype === 'union') { const U = unionDs(); const want = F.fold(colName(id, c)); const uc = U.cols.find(x => F.fold(x.name) === want); if (uc) addFields([{ src: '@u', col: uc.c }]); } else addFields([{ src: id, col: c }]); return; }
      if (e.target.closest('[data-addall]')) {
        if (S.qtype === 'union') { const U = unionDs(); return addFields(U.cols.filter(c => !S.fields.some(f => f.src === '@u' && f.col === c.c)).map(c => ({ src: '@u', col: c.c }))); }
        return addFields(S.data[id].cols.filter(c => !S.fields.some(f => f.src === id && f.col === c.c)).slice(0, 60 - S.fields.length).map(c => ({ src: id, col: c.c })));
      }
      if (e.target.closest('[data-main]')) { S.main = id; save(); drawBoard(); drawGrid(); drawResult(); return; }
      if (e.target.closest('[data-rm]')) { S.nodes = S.nodes.filter(n => n.id !== id); S.links = S.links.filter(l => l.a !== id && l.b !== id); S.fields = S.fields.filter(f => f.src !== id); if (S.main === id) S.main = (S.nodes[0] || {}).id || null; save(); drawAll(); return; }
      if (e.target.closest('[data-auto]')) { S.auto = S.auto === id ? null : id; hint(S.auto ? t('pickTarget') : ''); drawBoard(); return; }
      if (S.auto && S.auto !== id) {
        const g = S.data[S.auto] && S.data[id] ? F.guess(S.data[S.auto], S.data[id]) : null; const from = S.auto; S.auto = null;
        if (g) addLink(from, g.a, id, g.b); else { hint(''); A.toast(t('noGuess')); drawBoard(); }
      }
    });

    // pointer: move nodes by their header; drag a column onto another file's column (or tap one, then the other)
    let act = null, lastTap = null;
    cv.addEventListener('pointerdown', e => {
      if (e.button) return;
      const nEl = e.target.closest('.xn'); if (!nEl || e.target.closest('button')) return;
      const id = nEl.dataset.node, n = S.nodes.find(k => k.id === id);
      const chip = e.target.closest('.xc[data-col]');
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
        const over = document.elementFromPoint(e.clientX, e.clientY), oc = over && over.closest('.xc[data-col]'), on = oc && oc.closest('.xn');
        if (oc && on.dataset.node !== act.node) oc.classList.add('target');
      }
    });
    const end = e => {
      if (!act) return;
      const a = act; act = null; cv.classList.remove('linking');
      if (a.kind === 'move') { a.el.classList.remove('moving'); save(); drawBoard(); return; }
      S.drag = null; cv.querySelectorAll('.xc.target').forEach(c => c.classList.remove('target'));
      if (a.moved) {
        const over = document.elementFromPoint(e.clientX, e.clientY), oc = over && over.closest('.xc[data-col]'), on = oc && oc.closest('.xn');
        if (oc && on.dataset.node !== a.node) addLink(a.node, a.col, on.dataset.node, oc.dataset.col); else drawLinks();
        return;
      }
      // a second tap on the same column = double-click = add it to the grid (the chip was redrawn in between, so no native dblclick)
      const now = Date.now();
      if (lastTap && lastTap.node === a.node && lastTap.col === a.col && now - lastTap.at < 450) { lastTap = null; S.sel = null; hint(''); addFields([{ src: a.node, col: a.col }]); return; }
      lastTap = { node: a.node, col: a.col, at: now };
      if (S.sel && S.sel.node !== a.node) addLink(S.sel.node, S.sel.col, a.node, a.col);
      else { S.sel = S.sel && S.sel.node === a.node && S.sel.col === a.col ? null : { node: a.node, col: a.col }; hint(S.sel ? t('tapCol') : ''); drawBoard(); }
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', () => { act = null; S.drag = null; cv.classList.remove('linking'); drawLinks(); });
    addEventListener('resize', () => { if (document.body.contains(cv)) drawLinks(); });
  }

  window.SahlCrossPage = { page };
})();
