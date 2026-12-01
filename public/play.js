'use strict';
/* Sahl "Atelier": change a spreadsheet by playing cards. Pick a file (the level), play cards from the deck,
   chain them into combos, watch the preview change live, then play the combo on the whole file. */
(() => {
const H = window.SAHL, O = window.OPS;
const { api, esc, N, toast, fail, modal, go, S, can, confirmBox } = H;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const li = () => ({ fr: 0, ar: 1, en: 2 }[H.lang()] ?? 0);
const L = a => (Array.isArray(a) ? a[li()] || a[0] : a);
const fmtT = (s, v) => { for (const k in v || {}) s = s.split('{' + k + '}').join(v[k]); return s; };

/* ---------- words used on this screen ---------- */
const W = {
  title: ['Atelier', 'الورشة', 'Workshop'],
  pick_title: ['Choisis ton fichier, la partie commence', 'اختر ملفك وتبدأ اللعبة', 'Pick your file, the game begins'],
  pick_sub: ['Chaque carte change ton fichier. Combine-les comme tu veux : tu vois le résultat tout de suite, rien n’est abîmé.', 'كل بطاقة تغيّر ملفك. ادمجها كما تريد: ترى النتيجة فورًا ولا يتضرر شيء.', 'Each card changes your file. Combine them as you like: you see the result at once, nothing gets damaged.'],
  drop: ['Dépose ton fichier Excel ici', 'ضع ملف إكسل هنا', 'Drop your Excel file here'], drop_or: ['ou clique pour le choisir · xlsx, xls, csv, ods, dbf', 'أو انقر لاختياره · xlsx, xls, csv, ods, dbf', 'or click to choose it · xlsx, xls, csv, ods, dbf'],
  recent: ['Tes fichiers', 'ملفاتك', 'Your files'], tables: ['Tes tableaux enregistrés', 'جداولك المحفوظة', 'Your saved tables'], my_cards: ['Tes cartes', 'بطاقاتك', 'Your cards'],
  rows: ['lignes', 'سطر', 'rows'], cols: ['colonnes', 'عمود', 'columns'], change_file: ['Changer de fichier', 'تغيير الملف', 'Change file'], sheet: ['Feuille', 'الورقة', 'Sheet'],
  level: ['Niveau', 'المستوى', 'Level'], discovered: ['cartes découvertes', 'بطاقة مكتشفة', 'cards discovered'], badges: ['Trophées', 'الجوائز', 'Trophies'],
  deck: ['Tes cartes', 'بطاقاتك', 'Your cards'], for_you: ['Pour toi', 'لك', 'For you'], mine: ['Mes cartes', 'بطاقاتي', 'My cards'], all: ['Toutes', 'الكل', 'All'],
  search: ['Que veux-tu faire ? (ex. doublons, âge, trier…)', 'ماذا تريد أن تفعل؟ (مثلاً: المكررات، العمر، الترتيب…)', 'What do you want to do? (e.g. duplicates, age, sort…)'],
  combo: ['Ton combo', 'تركيبتك', 'Your combo'], combo_empty: ['Touche une carte pour la jouer. Tu peux en enchaîner autant que tu veux.', 'المس بطاقة للعبها. يمكنك ربط أي عدد منها.', 'Tap a card to play it. Chain as many as you like.'],
  play_all: ['Jouer sur tout le fichier', 'العب على الملف كاملًا', 'Play on the whole file'], save_card: ['Sauver ce combo comme carte', 'حفظ التركيبة كبطاقة', 'Save this combo as a card'],
  preview: ['Aperçu', 'معاينة', 'Preview'], preview_of: ['sur les {n} premières lignes', 'على أول {n} سطر', 'on the first {n} rows'], of_total: ['sur {n}', 'من {n}', 'of {n}'],
  missions: ['Missions trouvées dans ton fichier', 'مهام عُثر عليها في ملفك', 'Missions found in your file'], mission_go: ['Jouer', 'العب', 'Play'],
  add: ['Jouer la carte', 'العب البطاقة', 'Play the card'], save: ['Enregistrer', 'حفظ', 'Save'], cancel: ['Annuler', 'إلغاء', 'Cancel'], remove: ['Retirer', 'إزالة', 'Remove'],
  pause: ['Mettre en pause', 'إيقاف مؤقت', 'Pause'], resume: ['Réactiver', 'إعادة التفعيل', 'Turn back on'], edit: ['Régler', 'ضبط', 'Adjust'], up: ['Monter', 'أعلى', 'Up'], down: ['Descendre', 'أسفل', 'Down'],
  choose: ['— choisir —', '— اختر —', '— choose —'], none: ['(aucune)', '(لا شيء)', '(none)'], all_cols: ['Vide = toutes les colonnes', 'فارغ = كل الأعمدة', 'Empty = all columns'],
  result_rows: ['{a} → {b} lignes', '{a} ← {b} سطر', '{a} → {b} rows'], new_col: ['nouvelle colonne', 'عمود جديد', 'new column'],
  file_other: ['Un autre de tes fichiers', 'ملف آخر من ملفاتك', 'Another of your files'], upload_other: ['Envoyer un autre fichier', 'إرسال ملف آخر', 'Upload another file'],
  insert: ['Insérer', 'إدراج', 'Insert'], formula_help: ['Touche un nom de colonne ou une fonction pour l’ajouter. Texte entre guillemets, ; entre les valeurs.', 'المس اسم عمود أو دالة لإضافتها. النص بين علامتي تنصيص، و ; بين القيم.', 'Tap a column name or a function to add it. Text in quotes, ; between values.'],
  running: ['Les cartes travaillent sur tout ton fichier…', 'البطاقات تعمل على ملفك كاملًا…', 'The cards are working on your whole file…'],
  won: ['Bravo !', 'أحسنت!', 'Well done!'], won_sub: ['Ton fichier est prêt.', 'ملفك جاهز.', 'Your file is ready.'], download: ['Télécharger', 'تنزيل', 'Download'],
  to_table: ['En faire un tableau', 'تحويله إلى جدول', 'Make it a table'], again: ['Rejouer ce combo sur un autre fichier', 'إعادة هذه التركيبة على ملف آخر', 'Replay this combo on another file'], keep: ['Continuer à jouer', 'مواصلة اللعب', 'Keep playing'],
  format: ['Format du fichier', 'صيغة الملف', 'File format'], out_name: ['Nom du fichier', 'اسم الملف', 'File name'], go: ['C’est parti !', 'هيا بنا!', 'Let’s go!'],
  card_name: ['Nom de ta carte', 'اسم بطاقتك', 'Your card’s name'], card_pic: ['Image', 'الصورة', 'Picture'], card_color: ['Couleur', 'اللون', 'Colour'],
  card_saved: ['Nouvelle carte créée ! Elle est dans « Mes cartes » pour toute ton équipe.', 'تم إنشاء بطاقة جديدة! إنها في «بطاقاتي» لكل فريقك.', 'New card created! It is in “My cards” for your whole team.'],
  new_card: ['Nouvelle carte découverte !', 'بطاقة جديدة مكتشفة!', 'New card discovered!'], new_badge: ['Nouveau trophée !', 'جائزة جديدة!', 'New trophy!'], level_up: ['Niveau supérieur !', 'مستوى جديد!', 'Level up!'],
  combo_x: ['COMBO ×{n}', 'تركيبة ×{n}', 'COMBO ×{n}'], xp: ['+{n} XP', '+{n} نقطة', '+{n} XP'], is_new: ['NOUVEAU', 'جديد', 'NEW'],
  reader: ['Tu peux essayer toutes les cartes. Pour enregistrer le résultat, demande le rôle Agent à ton administrateur.', 'يمكنك تجربة كل البطاقات. لحفظ النتيجة اطلب دور «عون» من المدير.', 'You can try every card. To save the result, ask your administrator for the Agent role.'],
  undo: ['Annuler la dernière action (Ctrl+Z)', 'التراجع عن آخر إجراء (Ctrl+Z)', 'Undo last action (Ctrl+Z)'], clear: ['Tout retirer', 'إزالة الكل', 'Remove all'],
  no_cards: ['Aucune carte ne correspond. Essaie un autre mot, ou la carte « Formule magique ».', 'لا توجد بطاقة مطابقة. جرّب كلمة أخرى أو بطاقة «المعادلة السحرية».', 'No card matches. Try another word, or the “Magic formula” card.'],
  no_mine: ['Joue quelques cartes puis « Sauver ce combo comme carte » : ta carte apparaîtra ici.', 'العب بعض البطاقات ثم «حفظ التركيبة كبطاقة»: ستظهر بطاقتك هنا.', 'Play a few cards then “Save this combo as a card”: it will show up here.'],
  steps_n: ['{n} cartes', '{n} بطاقات', '{n} cards'], by: ['par {x}', 'بواسطة {x}', 'by {x}'], loading: ['Chargement…', 'جارٍ التحميل…', 'Loading…'],
  empty_file: ['Ce fichier est vide.', 'هذا الملف فارغ.', 'This file is empty.'], step_err: ['Cette carte a un souci', 'هذه البطاقة فيها مشكلة', 'This card has a problem'],
  album: ['Album des trophées', 'ألبوم الجوائز', 'Trophy album'], drag_hint: ['Glisse une carte ici, ou touche-la', 'اسحب بطاقة إلى هنا أو المسها', 'Drag a card here, or tap it'],
  more_rows: ['… et {n} autres lignes', '… و{n} سطر آخر', '… and {n} more rows'], delete_card: ['Supprimer cette carte ?', 'حذف هذه البطاقة؟', 'Delete this card?'],
};
const w = (k, v) => fmtT(L(W[k] || [k]), v);

const LEVELS = [0, 100, 250, 500, 900, 1400, 2000, 2800, 3800, 5000, 6500, 8500, 11000];
const LEVEL_N = [['Débutant', 'مبتدئ', 'Beginner'], ['Apprenti', 'متدرب', 'Apprentice'], ['Explorateur', 'مستكشف', 'Explorer'], ['Bricoleur', 'حِرَفي', 'Tinkerer'], ['Artisan', 'صانع ماهر', 'Craftsman'], ['Expert', 'خبير', 'Expert'],
  ['Maître des tableaux', 'سيد الجداول', 'Table master'], ['Champion', 'بطل', 'Champion'], ['Magicien', 'ساحر', 'Wizard'], ['Grand magicien', 'الساحر الأكبر', 'Grand wizard'], ['Légende', 'أسطورة', 'Legend'], ['Légende ★★', 'أسطورة ★★', 'Legend ★★'], ['Légende ★★★', 'أسطورة ★★★', 'Legend ★★★']];
const levelOf = xp => { let l = 0; while (l + 1 < LEVELS.length && xp >= LEVELS[l + 1]) l++; return l; };
const BADGES = [
  ['first', '🎉', ['Premier pas', 'الخطوة الأولى', 'First step'], ['Jouer un combo sur un fichier', 'لعب تركيبة على ملف', 'Play a combo on a file']],
  ['combo3', '🔥', ['Combo ×3', 'تركيبة ×3', 'Combo ×3'], ['3 cartes dans un même combo', '3 بطاقات في تركيبة واحدة', '3 cards in one combo']],
  ['combo5', '⚡', ['Combo ×5', 'تركيبة ×5', 'Combo ×5'], ['5 cartes dans un même combo', '5 بطاقات في تركيبة واحدة', '5 cards in one combo']],
  ['combo8', '🌪️', ['Méga combo', 'تركيبة عملاقة', 'Mega combo'], ['8 cartes dans un même combo', '8 بطاقات في تركيبة واحدة', '8 cards in one combo']],
  ['clean', '🧹', ['Grand ménage', 'تنظيف شامل', 'Spring clean'], ['Découvrir 5 cartes Nettoyer', 'اكتشاف 5 بطاقات تنظيف', 'Discover 5 Clean cards']],
  ['find', '🕵️', ['Détective', 'المحقق', 'Detective'], ['Découvrir 4 cartes Trouver', 'اكتشاف 4 بطاقات بحث', 'Discover 4 Find cards']],
  ['mix', '🧩', ['Assembleur', 'المُجمِّع', 'Assembler'], ['Combiner deux fichiers', 'دمج ملفين', 'Combine two files']],
  ['sum', '📊', ['Analyste', 'المحلل', 'Analyst'], ['Faire un résumé ou un tableau croisé', 'إنشاء ملخص أو جدول محوري', 'Make a summary or a pivot']],
  ['wizard', '🧙', ['Apprenti sorcier', 'الساحر المتدرب', 'Sorcerer’s apprentice'], ['Utiliser la Formule magique', 'استعمال المعادلة السحرية', 'Use the Magic formula']],
  ['creator', '⭐', ['Créateur', 'المبدع', 'Creator'], ['Créer ta propre carte', 'إنشاء بطاقتك الخاصة', 'Create your own card']],
  ['mission', '🎯', ['Chasseur de missions', 'صائد المهام', 'Mission hunter'], ['Accomplir 3 missions', 'إنجاز 3 مهام', 'Complete 3 missions']],
  ['worlds', '🌍', ['Tour du monde', 'جولة حول العالم', 'World tour'], ['Une carte de chaque monde', 'بطاقة من كل عالم', 'One card from every world']],
  ['c25', '🃏', ['Collectionneur', 'جامع البطاقات', 'Collector'], ['Découvrir 25 cartes', 'اكتشاف 25 بطاقة', 'Discover 25 cards']],
  ['c50', '👑', ['Grand collectionneur', 'الجامع الكبير', 'Great collector'], ['Découvrir 50 cartes', 'اكتشاف 50 بطاقة', 'Discover 50 cards']],
  ['big', '🐘', ['Poids lourd', 'الوزن الثقيل', 'Heavyweight'], ['Traiter 100 000 lignes au total', 'معالجة 100 000 سطر إجمالًا', 'Process 100,000 rows in total']],
];

/* ---------- state ---------- */
const G = { src: null, name: '', sheet: undefined, sheets: [], base: null, steps: [], files: {}, game: { xp: 0, badges: [], seen: [], runs: 0, rows: 0, missions: 0 }, cards: [], world: 'for', q: '', hist: [], gameLoaded: false, uid: 1 };
const WORLD = Object.fromEntries(O.WORLDS.map(x => [x.id, x]));
const colorOf = s => (s.id === 'custom' ? s.color : (WORLD[(O.byId[s.id] || {}).w] || {}).c) || '#888';
const deep = x => JSON.parse(JSON.stringify(x));

async function loadGame() {
  if (G.gameLoaded) return;
  try { G.game = Object.assign(G.game, await api('GET', '/me/game')); } catch (e) { /* keep defaults */ }
  try { G.cards = await api('GET', '/cards'); } catch (e) { G.cards = []; }
  G.gameLoaded = true;
}
const saveGame = (() => { let h; return () => { clearTimeout(h); h = setTimeout(() => api('PUT', '/me/game', G.game).catch(() => {}), 800); }; })();

/* ---------- rewards ---------- */
function burst(text, kind) {
  const d = document.createElement('div'); d.className = 'gburst ' + (kind || ''); d.textContent = text; document.body.appendChild(d);
  setTimeout(() => d.remove(), 1600);
}
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti'; const cs = ['#1fa67a', '#2f7de1', '#e8890c', '#e0457b', '#8b5cf6', '#f5c518'];
  for (let i = 0; i < 70; i++) { const p = document.createElement('i'); p.style.left = Math.random() * 100 + '%'; p.style.background = cs[i % cs.length]; p.style.animationDelay = (Math.random() * .5) + 's'; p.style.animationDuration = (1.6 + Math.random() * 1.4) + 's'; p.style.transform = `rotate(${Math.random() * 360}deg)`; box.appendChild(p); }
  document.body.appendChild(box); setTimeout(() => box.remove(), 3500);
}
function gainXP(n) {
  const before = levelOf(G.game.xp); G.game.xp += n; const after = levelOf(G.game.xp);
  burst(w('xp', { n }), 'xp'); drawHud();
  if (after > before) setTimeout(() => { confetti(); burst(`${w('level_up')} ${L(LEVEL_N[after])}`, 'lvl'); }, 700);
  saveGame();
}
function badge(id) {
  if (G.game.badges.includes(id)) return; const b = BADGES.find(x => x[0] === id); if (!b) return;
  G.game.badges.push(id); setTimeout(() => burst(`${b[1]} ${w('new_badge')} ${L(b[2])}`, 'badge'), 1100); saveGame(); drawHud();
}
function discover(id) {
  if (!O.byId[id] || G.game.seen.includes(id)) return;
  G.game.seen.push(id); burst(`🃏 ${w('new_card')}`, 'card'); G.game.xp += 5;
  const seen = G.game.seen.map(x => O.byId[x]).filter(Boolean);
  if (seen.filter(c => c.w === 'clean').length >= 5) badge('clean');
  if (seen.filter(c => c.w === 'find').length >= 4) badge('find');
  if (O.WORLDS.every(x => seen.some(c => c.w === x.id))) badge('worlds');
  if (G.game.seen.length >= 25) badge('c25'); if (G.game.seen.length >= 50) badge('c50');
  if (id === 'formula') badge('wizard'); if (O.byId[id].w === 'mix') badge('mix'); if (['group', 'pivot', 'count_values'].includes(id)) badge('sum');
  saveGame();
}

/* ---------- smart guesses: pre-fill a card with the most likely columns ---------- */
function colInfo(t) {
  const rows = t.rows.slice(0, 400);
  return t.cols.map((c, i) => {
    const v = rows.map(r => String(r[i] ?? '').trim()).filter(Boolean); const n = v.length || 1;
    const nums = v.filter(x => O.num(x) != null).length / n, dates = v.filter(x => O.date(x)).length / n;
    const distinct = new Set(v.map(O.fold)).size;
    return { c, i, filled: v.length / (rows.length || 1), nums, dates, distinct, cat: v.length > 5 && distinct <= Math.max(2, v.length * .3) && distinct < 60,
      spaces: v.filter(x => /\s/.test(x)).length / n, phone: /t[eé]l|phone|mobile|portable|هاتف|جوال/i.test(c) || v.filter(x => /^\+?[\d\s.\-]{9,16}$/.test(x) && x.replace(/\D/g, '').length >= 9).length / n > .7,
      email: /mail|courriel|بريد/i.test(c) || v.filter(x => /@/.test(x)).length / n > .7,
      dob: /naiss|birth|ddn|dob|ميلاد|ازدياد/i.test(c), name: /^(nom|name|prénom|prenom|nom ?complet|full ?name|الاسم|اللقب)/i.test(c), id: /^(id|code|matricule|n°|num|nin|ref|référence)/i.test(c) || (distinct === v.length && v.length > 5 && dates < .5) };
  });
}
function guess(card, cols, t) {
  const info = colInfo(t); const by = f => info.filter(f).sort((a, b) => (a.cat && b.cat ? (a.name - b.name) || (a.distinct - b.distinct) : 0)).map(x => x.c);
  const first = l => l[0];
  const g = {
    age: { col: first(by(x => x.dob)) || first(by(x => x.dates > .8)) }, date_part: { col: first(by(x => x.dates > .8)) }, fix_dates: { cols: by(x => x.dates > .6) }, date_range: { col: first(by(x => x.dates > .8)) },
    days_between: { col: first(by(x => x.dates > .8)) }, add_days: { col: first(by(x => x.dates > .8)) },
    fix_numbers: { cols: by(x => x.nums > .6 && !x.id && !x.phone) }, round: { cols: by(x => x.nums > .8 && !x.id && !x.phone) }, phone: { cols: by(x => x.phone) }, email: { cols: by(x => x.email) },
    split: { col: first(by(x => x.name && x.spaces > .5)) || first(by(x => x.spaces > .6 && x.nums < .2 && x.dates < .2)) },
    group: { by: [first(by(x => x.cat)) || ''].filter(Boolean), vals: by(x => x.nums > .9 && !x.id && !x.phone && !x.cat).slice(0, 2) }, count_values: { col: first(by(x => x.cat)) }, pivot: { rowc: by(x => x.cat)[0], colc: by(x => x.cat)[1] },
    split_sheets: { col: first(by(x => x.cat)) }, split_files: { col: first(by(x => x.cat)) }, distinct: { cols: [first(by(x => x.cat))].filter(Boolean) },
    top: { col: first(by(x => x.nums > .9 && !x.id && !x.phone)) }, sort: { col: first(by(x => x.name)) || cols[0] }, rank: { col: first(by(x => x.nums > .9 && !x.id && !x.phone)) },
    running: { col: first(by(x => x.nums > .9 && !x.id && !x.phone)) }, percent: { col: first(by(x => x.nums > .9 && !x.id && !x.phone)) }, buckets: { col: first(by(x => x.nums > .9 && !x.id && !x.phone)) },
    sum_row: { cols: by(x => x.nums > .9 && !x.id && !x.phone).slice(0, 3) }, totals_row: {}, excel_sci: { cols: by(x => x.id) }, pad: { cols: by(x => x.id && x.nums > .9) },
    dedupe: { cols: by(x => x.id).slice(0, 1) }, dups_only: { cols: by(x => x.id).slice(0, 1) }, count_in: { col: first(by(x => x.id)) || first(by(x => x.cat)) },
    join: { cols: by(x => x.name).slice(0, 2) }, fill_down: { cols: by(x => x.filled < .9 && x.filled > .1 && x.cat) }, case: { cols: by(x => x.name || x.cat) },
    lookup: { col: first(by(x => x.id)) }, in_other: { col: first(by(x => x.id)) }, not_in_other: { col: first(by(x => x.id)) }, compare: { col: first(by(x => x.id)) },
    bad_rows: { col: first(by(x => x.dates > .6 || x.nums > .6 || x.email || x.phone)), kind: '' }, group_calc: { col: first(by(x => x.cat)), val: first(by(x => x.nums > .9 && !x.id && !x.phone)) },
    keep_if: { c: { col: first(by(x => x.cat)) || cols[0], op: 'eq', value: '' } }, drop_if: { c: { col: cols[0], op: 'empty' } }, if_col: { c: { col: first(by(x => x.dob)) || first(by(x => x.nums > .9)) || cols[0], op: first(by(x => x.dob)) ? 'agegt' : 'gt', value: first(by(x => x.dob)) ? '60' : '' } },
  }[card.id] || {};
  if (card.id === 'bad_rows' && g.col) { const x = info.find(y => y.c === g.col); g.kind = x.email ? 'email' : x.phone ? 'phone' : x.dates > .6 ? 'date' : x.nums > .6 ? 'number' : 'any'; }
  for (const k of Object.keys(g)) if (g[k] == null || (Array.isArray(g[k]) && !g[k].length && !card.p.find(p => p.k === k && p.opt))) delete g[k];
  return g;
}

/* ---------- running the combo on the sample ---------- */
function ctxFor() {
  return { name: G.name, file: id => {
    const f = G.files[id];
    if (f && f.cols) return f;
    if (!f) { G.files[id] = 'loading'; api('GET', `/play/sample?src=${encodeURIComponent(id)}&n=5000`).then(r => { G.files[id] = r; compute(); drawAll(); }).catch(e => { G.files[id] = { error: e.message }; fail(e); }); }
    if (f && f.error) throw new O.StepError('need_file');
    throw new O.StepError('file_loading');
  } };
}
let R = { tables: [], logs: [], final: null };
function compute() {
  if (!G.base) return;
  let t = { cols: G.base.cols, rows: G.base.rows }; const tables = [], logs = []; const ctx = ctxFor();
  for (const s of G.steps) { tables.push(t); const r = O.run(t, [s], ctx); logs.push(r.log[0]); if (!r.log[0].error) t = r.table; }
  R = { tables, logs, final: t };
}
const colsBefore = i => (R.tables[i] || R.final || G.base).cols;

/* ---------- describing a step ---------- */
function stepName(s) { return s.id === 'custom' ? s.name : L((O.byId[s.id] || {}).n || s.id); }
function stepEmoji(s) { return s.id === 'custom' ? s.emoji : (O.byId[s.id] || {}).e || '❔'; }
function fileName(id) { const f = (H.cache.files || []).find(x => 'f' + x.id === id); if (f) return f.name; const tb = (S.tables || []).find(x => 't' + x.id === id); return tb ? tb.name : id; }
function stepSummary(s) {
  if (s.id === 'custom') return w('steps_n', { n: s.steps.length });
  const c = O.byId[s.id]; if (!c) return ''; const p = s.p || {}; const out = [];
  for (const d of c.p) {
    const v = p[d.k] ?? d.d; if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
    if (d.t === 'cond') { if (!v.col) continue; out.push(`${v.col} ${L(O.COND_L[v.op || 'eq'])}${O.NOVAL.has(v.op) ? '' : ' « ' + (v.value ?? '') + ' »'}${v.op === 'between' ? ' – « ' + (v.value2 ?? '') + ' »' : ''}`); }
    else if (d.t === 'sel') out.push(L(O.OPT[v] || [v]));
    else if (d.t === 'file') out.push('📄 ' + fileName(v));
    else if (Array.isArray(v)) out.push(v.join(', '));
    else out.push(String(v).length > 40 ? String(v).slice(0, 38) + '…' : String(v));
  }
  return out.join(' · ');
}
function errMsg(lg) { if (!lg || !lg.error) return ''; return fmtT(L(O.ERR[lg.error] || [lg.msg || lg.error]), { x: lg.arg ?? '' }); }

/* ---------- page ---------- */
let EL = null;
async function page(el, src) {
  EL = el; document.body.classList.add('playing');
  await loadGame();
  if (!src) return pickScreen(el);
  if (G.src !== src || !G.base) {
    el.innerHTML = `<div class="ghud-wrap">${hudHtml()}</div><div class="gload"><div class="gspin">🃏</div>${w('loading')}</div>`;
    try {
      const r = await api('GET', `/play/sample?src=${encodeURIComponent(src)}&n=2000${G.sheet && G.src === src ? '&sheet=' + encodeURIComponent(G.sheet) : ''}`);
      if (G.src !== src) { G.steps = []; G.hist = []; }
      G.src = src; G.name = r.name; G.sheets = r.sheets || []; G.sheet = r.sheet; G.base = { cols: r.cols, rows: r.rows, total: r.total };
      if (!S.tables.length) H.loadTables().catch(() => {});
    } catch (e) { fail(e); return go('play'); }
  }
  compute();
  board(el);
}

/* ---------- 1. pick a file ---------- */
async function pickScreen(el) {
  el.innerHTML = `<div class="ghud-wrap">${hudHtml()}</div>
    <section class="gpick"><div class="gpick-l"><h1>${w('pick_title')}</h1><p>${w('pick_sub')}</p>
      <label class="gdrop" id="gdrop"><input type="file" id="gfi" accept=".xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.txt,.dbf" hidden>
        <span class="gdrop-ic">📂</span><b>${w('drop')}</b><small>${w('drop_or')}</small><span class="gprog" hidden><i></i></span></label>
      ${can('agent') ? '' : `<p class="note">${w('reader')}</p>`}</div>
      <div class="gpick-r" aria-hidden="true">${['🧽', '🔍', '🧙', '📊', '🧩', '🎯'].map((e, i) => `<div class="gfan" style="--i:${i};--c:${O.WORLDS[[0, 1, 4, 6, 5, 3][i]].c}"><span>${e}</span></div>`).join('')}</div></section>
    <section><h2>${w('recent')}</h2><div class="glevels" id="glf"><div class="mute">${w('loading')}</div></div></section>
    <section id="gltw"><h2>${w('tables')}</h2><div class="glevels" id="glt"></div></section>
    ${G.cards.length ? `<section><h2>${w('my_cards')}</h2><div class="gdeck mini">${G.cards.slice(0, 8).map(c => cardHtml({ id: 'custom', card: c })).join('')}</div></section>` : ''}`;
  const fi = $('#gfi'), dz = $('#gdrop');
  const up = async f => {
    if (!f) return; if (!can('agent')) return toast(w('reader'));
    const pg = $('.gprog', dz); pg.hidden = false;
    try { const r = await H.uploadLib(f, 'Atelier', x => { $('i', pg).style.width = Math.round(x * 100) + '%'; }); go('play/f' + r.id); } catch (e) { fail(e); pg.hidden = true; }
  };
  fi.onchange = () => up(fi.files[0]);
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); up(e.dataTransfer.files[0]); };
  try {
    const [fl, tb] = await Promise.all([api('GET', '/files'), H.loadTables()]);
    H.cache.files = fl.files;
    const data = fl.files.filter(f => /\.(xlsx|xlsm|xlsb|xls|ods|csv|txt|dbf)$/i.test(f.name)).slice(0, 12);
    $('#glf').innerHTML = data.length ? data.map((f, i) => `<a class="glevel" href="#/play/f${f.id}" style="--c:${O.WORLDS[i % O.WORLDS.length].c}"><span class="glevel-n">${i + 1}</span><b>${esc(f.name)}</b><small>${esc(f.folder || '')} · ${H.D(f.ts)}</small></a>`).join('') : `<div class="mute">—</div>`;
    if (tb.length) $('#glt').innerHTML = tb.slice(0, 12).map((x, i) => `<a class="glevel tb" href="#/play/t${x.id}" style="--c:${O.WORLDS[(i + 3) % O.WORLDS.length].c}"><span class="glevel-n">▦</span><b>${esc(x.name)}</b><small>${N(x.rows)} ${w('rows')}</small></a>`).join('');
    else $('#gltw').remove();
  } catch (e) { fail(e); }
  el.onclick = e => { const c = e.target.closest('[data-card]'); if (c) toast(w('pick_title')); };
}

/* ---------- 2. the board ---------- */
function hudHtml() {
  const g = G.game, lv = levelOf(g.xp), lo = LEVELS[lv], hi = LEVELS[lv + 1] || lo + 2500, pct = Math.min(100, Math.round((g.xp - lo) / (hi - lo) * 100));
  return `<div class="ghud" id="ghud"><div class="glv"><span class="glv-n">${lv + 1}</span><div><b>${esc(L(LEVEL_N[lv]))}</b><div class="gxp"><i style="width:${pct}%"></i></div><small>${N(g.xp)} / ${N(hi)} XP</small></div></div>
    <button class="ghud-b" data-album>🃏 <b>${g.seen.length}</b>/${O.CARDS.length} <span>${w('discovered')}</span></button>
    <button class="ghud-b" data-album>🏆 <b>${g.badges.length}</b>/${BADGES.length} <span>${w('badges')}</span></button></div>`;
}
function drawHud() { const h = $('#ghud'); if (h) h.outerHTML = hudHtml(); }

function board(el) {
  const multi = G.sheets && G.sheets.length > 1 && G.src[0] === 'f';
  el.innerHTML = `<div class="ghud-wrap">${hudHtml()}</div>
    <div class="gfile"><span class="gfile-ic">📄</span><div><b>${esc(G.name)}</b><small>${N(G.base.total)} ${w('rows')} · ${G.base.cols.length} ${w('cols')}</small></div>
      ${multi ? `<label class="gsheet">${w('sheet')}<select id="gsheet">${G.sheets.map(s => `<option${s === G.sheet ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>` : ''}
      <a class="gbtn ghost" href="#/play">${w('change_file')}</a></div>
    <div class="gboard">
      <div class="gstage"><div id="gscore"></div><div id="gmiss"></div><div id="gprev"></div>
        <section class="gdeckw"><div class="gtabs" id="gtabs"></div><div class="gsearch"><span>🔎</span><input id="gq" type="search" placeholder="${esc(w('search'))}" value="${esc(G.q)}"></div><div class="gdeck" id="gdeck"></div></section></div>
      <aside class="gcombo" id="gcombo"></aside>
    </div><div class="gfab" id="gfab" hidden></div>`;
  if ($('#gsheet')) $('#gsheet').onchange = e => { G.sheet = e.target.value; G.base = null; page(EL, G.src); };
  $('#gq').oninput = H.debounce(e => { G.q = e.target.value; drawDeck(); }, 150);
  drawAll(); drawTabs(); drawDeck();
  el.onclick = onClick; el.ondragstart = onDragStart; el.ondragover = onDragOver; el.ondrop = onDrop; el.ondragend = () => $$('.gchain .over, .gcombo.over').forEach(x => x.classList.remove('over'));
}
function drawAll() { drawScore(); drawMissions(); drawPreview(); drawCombo(); }

let lastCounts = null;
function drawScore() {
  const box = $('#gscore'); if (!box) return;
  const f = R.final, b = G.base, n = G.steps.filter(s => !s.off).length;
  const cRows = f.rows.length, cCols = f.cols.length;
  box.innerHTML = `<div class="gscore"><div class="gsc"><span>${w('rows')}</span><b data-count="${cRows}">${N(lastCounts ? lastCounts[0] : cRows)}</b><small>${b.rows.length < b.total ? w('of_total', { n: N(b.rows.length) }) : ''}</small></div>
    <div class="gsc"><span>${w('cols')}</span><b data-count="${cCols}">${N(lastCounts ? lastCounts[1] : cCols)}</b></div>
    ${n >= 2 ? `<div class="gcx${n >= 5 ? ' hot' : ''}">${w('combo_x', { n })}</div>` : ''}
    <div class="gsc-note">${w('preview')} ${b.rows.length < b.total ? w('preview_of', { n: N(b.rows.length) }) : ''}</div></div>`;
  $$('[data-count]', box).forEach(x => countUp(x, Number(x.textContent.replace(/\D/g, '')) || 0, Number(x.dataset.count)));
  lastCounts = [cRows, cCols];
}
function countUp(el, a, b) { if (a === b) { el.textContent = N(b); return; } const t0 = performance.now(); const step = now => { const k = Math.min(1, (now - t0) / 450); el.textContent = N(Math.round(a + (b - a) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); el.parentNode.classList.remove('pop'); void el.offsetWidth; el.parentNode.classList.add('pop'); }

function drawMissions() {
  const box = $('#gmiss'); if (!box) return;
  const ms = O.missions(R.final);
  if (!ms.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="gmiss"><b>⚡ ${w('missions')}</b><div class="gmiss-l">${ms.map((m, i) => `<button class="gm" data-mission="${i}" style="--c:${colorOf(m.step)}"><span>${O.byId[m.step.id].e}</span>${esc(fmtT(L(O.MISSION_L[m.k]), { n: N(m.n), col: m.col || '' }))}<em>${w('mission_go')}</em></button>`).join('')}</div></div>`;
  box._ms = ms;
}

function drawPreview() {
  const box = $('#gprev'); if (!box) return;
  const t = R.final, base = new Set(G.base.cols), show = t.rows.slice(0, 60);
  if (!t.cols.length) { box.innerHTML = `<div class="note">${w('empty_file')}</div>`; return; }
  box.innerHTML = `<div class="gtable"><table><thead><tr><th class="rn">#</th>${t.cols.map(c => `<th class="${base.has(c) ? '' : 'newc'}">${esc(c)}${base.has(c) ? '' : ` <span class="gnew">${w('new_col')}</span>`}</th>`).join('')}</tr></thead>
    <tbody>${show.map((r, i) => `<tr><td class="rn">${i + 1}</td>${t.cols.map((c, k) => `<td class="${base.has(c) ? '' : 'newc'}">${esc(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${t.rows.length > show.length ? `<p class="mute small gmore">${w('more_rows', { n: N(t.rows.length - show.length) })}</p>` : ''}
    ${t.splitBy || t.chunk ? `<p class="note">🎁 ${esc(stepName(G.steps.filter(s => ['split_sheets', 'split_files', 'chunks'].includes(s.id)).pop() || { id: 'chunks' }))}</p>` : ''}`;
}

function drawCombo() {
  const box = $('#gcombo'); if (!box) return;
  const n = G.steps.length;
  const fab = $('#gfab'); if (fab) { fab.hidden = !n; fab.innerHTML = `<b>🔗 ${w('combo')} · ${w('steps_n', { n })}</b><button data-tocombo>${w('edit')}</button>${can('agent') ? `<button class="go" data-run>▶</button>` : ''}`; }
  box.innerHTML = `<div class="gcombo-h"><h2>🔗 ${w('combo')}</h2><span class="right row">${G.hist.length ? `<button class="gico" data-undo title="${esc(w('undo'))}">↶</button>` : ''}${n ? `<button class="gico" data-clear title="${esc(w('clear'))}">🗑</button>` : ''}</span></div>
    ${n ? '' : `<div class="gcombo-empty"><div class="gslot">＋</div><p>${w('combo_empty')}</p></div>`}
    <ol class="gchain">${G.steps.map((s, i) => { const lg = R.logs[i] || {}; const err = errMsg(lg);
      return `<li class="gstep${s.off ? ' off' : ''}${err ? ' err' : ''}" draggable="true" data-step="${i}" style="--c:${colorOf(s)}">
        <span class="gstep-n">${i + 1}</span><span class="gstep-e">${stepEmoji(s)}</span>
        <div class="gstep-t"><b>${esc(stepName(s))}</b><small>${esc(stepSummary(s))}</small>${err ? `<em class="gerr">⚠ ${esc(err)}</em>` : ''}
          ${!err && !s.off && (lg.dRows || lg.dCols) ? `<span class="gdelta">${lg.dRows ? `${lg.dRows > 0 ? '+' : ''}${N(lg.dRows)} ${w('rows')}` : ''}${lg.dRows && lg.dCols ? ' · ' : ''}${lg.dCols ? `${lg.dCols > 0 ? '+' : ''}${lg.dCols} ${w('cols')}` : ''}</span>` : ''}</div>
        <span class="gstep-a"><button data-sedit="${i}" title="${esc(w('edit'))}">✎</button><button data-soff="${i}" title="${esc(w(s.off ? 'resume' : 'pause'))}">${s.off ? '▶' : '❚❚'}</button>
          <button data-sup="${i}" title="${esc(w('up'))}"${i ? '' : ' disabled'}>▲</button><button data-sdown="${i}" title="${esc(w('down'))}"${i < n - 1 ? '' : ' disabled'}>▼</button><button data-sdel="${i}" title="${esc(w('remove'))}">✕</button></span></li>`; }).join('')}</ol>
    ${n ? `<p class="gdrag">${w('drag_hint')}</p><button class="gplay" data-run${can('agent') ? '' : ' disabled'}>▶ ${w('play_all')}</button>
      <button class="gbtn" data-savecard${can('agent') ? '' : ' disabled'}>⭐ ${w('save_card')}</button>${can('agent') ? '' : `<p class="note small">${w('reader')}</p>`}` : ''}`;
}

function drawTabs() {
  const box = $('#gtabs'); if (!box) return;
  const tabs = [['for', '⚡', W.for_you, '#f5a623'], ...O.WORLDS.map(x => [x.id, x.e, x.n, x.c]), ['mine', '⭐', W.mine, '#d4a017'], ['all', '🃏', W.all, '#334155']];
  box.innerHTML = tabs.map(([id, e, n, c]) => `<button class="gtab${G.world === id ? ' on' : ''}" data-world="${id}" style="--c:${c}"><span>${e}</span>${esc(L(n))}</button>`).join('');
}
function cardHtml(item) {
  if (item.id === 'custom') { const c = item.card; return `<button class="gcard mine" draggable="true" data-custom="${c.id}" style="--c:${esc(c.color)}"><span class="gc-top"><span class="gc-e">${esc(c.emoji)}</span></span><b>${esc(c.name)}</b><small>${w('steps_n', { n: c.steps.length })} · ${esc(w('by', { x: c.username || '' }))}</small>${item.del ? `<span class="gc-del" data-delcard="${c.id}" title="${esc(w('remove'))}">✕</span>` : ''}</button>`; }
  const c = O.byId[item.id]; const isNew = !G.game.seen.includes(c.id);
  return `<button class="gcard" draggable="true" data-card="${c.id}" style="--c:${WORLD[c.w].c}"><span class="gc-top"><span class="gc-e">${c.e}</span></span><b>${esc(L(c.n))}</b><small>${esc(L(c.d))}</small>${isNew ? `<span class="gc-new">${w('is_new')}</span>` : ''}</button>`;
}
function drawDeck() {
  const box = $('#gdeck'); if (!box) return;
  const q = O.fold(G.q); let items;
  const match = c => !q || [L(c.n), L(c.d), ...c.n, ...c.d].some(x => O.fold(x).includes(q));
  if (q) items = [...G.cards.filter(c => O.fold(c.name).includes(q)).map(c => ({ id: 'custom', card: c })), ...O.CARDS.filter(match).map(c => ({ id: c.id }))];
  else if (G.world === 'mine') items = G.cards.map(c => ({ id: 'custom', card: c, del: 1 }));
  else if (G.world === 'all') items = O.CARDS.map(c => ({ id: c.id }));
  else if (G.world === 'for') {
    // cards that fix what was found, then the favourites of a beginner, then the team's own cards
    const ms = O.missions(R.final || G.base).map(m => m.step.id);
    const fav = ['trim', 'dedupe', 'keep_if', 'sort', 'group', 'formula', 'split', 'join', 'lookup', 'age', 'count_values', 'keep_cols'];
    items = [...G.cards.slice(0, 3).map(c => ({ id: 'custom', card: c })), ...[...new Set([...ms, ...fav])].map(id => ({ id }))];
  } else items = O.CARDS.filter(c => c.w === G.world).map(c => ({ id: c.id }));
  box.innerHTML = items.length ? items.map(cardHtml).join('') : `<p class="mute">${w(G.world === 'mine' && !q ? 'no_mine' : 'no_cards')}</p>`;
}

/* ---------- playing cards ---------- */
function pushHist() { G.hist.push(deep(G.steps)); if (G.hist.length > 50) G.hist.shift(); }
function addStep(step, at) {
  pushHist(); step.uid = G.uid++;
  if (at == null || at > G.steps.length) G.steps.push(step); else G.steps.splice(at, 0, step);
  if (step.id !== 'custom') discover(step.id);
  compute(); drawAll(); drawDeck();
  const li = $$('.gstep')[at == null ? G.steps.length - 1 : at]; if (li) { li.classList.add('flyin'); li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  const n = G.steps.filter(s => !s.off).length; if (n >= 3 && n % 1 === 0) burst(w('combo_x', { n }), 'combo');
}
function playCard(id, at) {
  const c = O.byId[id]; const cols = colsBefore(at == null ? G.steps.length : at);
  const p = guess(c, cols, R.final || G.base);
  // everything already known (defaults or good guesses): play it at once; the ✎ button adjusts it later
  const has = v => v != null && v !== '' && !(Array.isArray(v) && !v.length);
  const ready = c.p.every(d => d.t === 'cond' ? !!(p.c && p.c.col && (O.NOVAL.has(p.c.op) || has(p.c.value))) : d.t === 'file' || d.t === 'ocol' || d.t === 'ocols' ? false : d.opt || d.t === 'sel' || has(d.d) || has(p[d.k]));
  if (ready) return addStep({ id, p }, at);
  editStep({ id, p }, at, true);
}
function playCustom(cid, at) {
  const c = G.cards.find(x => x.id === Number(cid)); if (!c) return;
  addStep({ id: 'custom', card: c.id, name: c.name, emoji: c.emoji, color: c.color, steps: deep(c.steps) }, at);
  api('PUT', `/cards/${c.id}`, { used: 1 }).catch(() => {});
}

/* the card sheet: set a card's options, with a live before / after */
function editStep(step, at, isNew) {
  if (step.id === 'custom') return editCustom(step, at);
  const c = O.byId[step.id], color = WORLD[c.w].c, idx = isNew ? (at == null ? G.steps.length : at) : at;
  const t0 = isNew ? (idx >= G.steps.length ? R.final : R.tables[idx]) : R.tables[idx];
  const cols = t0.cols; const p = Object.assign({}, ...c.p.map(d => ({ [d.k]: deep(d.d ?? (d.t === 'cols' || d.t === 'ocols' ? [] : d.t === 'cond' ? { col: '', op: 'eq', value: '' } : '')) })), deep(step.p || {}));
  const otherCols = () => { const f = G.files[p.file]; return f && f.cols ? f.cols : []; };
  const opt = (v, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>`;
  const colSel = (k, cur, list, optional) => `<select data-k="${k}"><option value="">${optional ? w('none') : w('choose')}</option>${list.map(x => `${opt(x, cur)}${esc(x)}</option>`).join('')}</select>`;
  function field(d) {
    const lab = L(O.PL[d.l || d.k] || O.PL[d.t] || [d.k]); const v = p[d.k];
    switch (d.t) {
      case 'col': return `<label>${esc(lab)}${colSel(d.k, v, cols, d.opt)}</label>`;
      case 'ocol': return `<label>${esc(lab)}${colSel(d.k, v, otherCols(), d.opt)}</label>`;
      case 'cols': case 'ocols': { const list = d.t === 'ocols' ? otherCols() : cols; return `<div class="gfield"><span>${esc(lab)}${d.opt || d.t === 'ocols' ? ` <small class="mute">(${w('all_cols')})</small>` : ''}</span><div class="gchips" data-multi="${d.k}">${list.map(x => `<button type="button" class="gchip${(v || []).includes(x) ? ' on' : ''}" data-v="${esc(x)}">${esc(x)}</button>`).join('') || `<small class="mute">${w('loading')}</small>`}</div></div>`; }
      case 'num': return `<label>${esc(lab)}<input type="number" data-k="${d.k}" value="${esc(v ?? '')}"></label>`;
      case 'text': return d.big ? `<label>${esc(lab)}<textarea data-k="${d.k}" rows="${d.k === 'f' ? 2 : 4}" dir="auto">${esc(v ?? '')}</textarea></label>${d.k === 'f' ? formulaHelp(cols) : ''}` : `<label>${esc(lab)}<input type="text" data-k="${d.k}" value="${esc(v ?? '')}" dir="auto"></label>`;
      case 'sel': return `<div class="gfield"><span>${esc(lab)}</span><div class="gseg" data-seg="${d.k}">${d.opts.map(o => `<button type="button" class="${String(v) === o ? 'on' : ''}" data-v="${esc(o)}">${esc(L(O.OPT[o] || [o]))}</button>`).join('')}</div></div>`;
      case 'file': return `<label>${esc(lab)}<select data-k="file"><option value="">${w('choose')}</option>${(H.cache.files || []).filter(f => /\.(xlsx|xlsm|xls|ods|csv|txt|dbf)$/i.test(f.name) && 'f' + f.id !== G.src).map(f => `${opt('f' + f.id, v)}📄 ${esc(f.name)}</option>`).join('')}${(S.tables || []).filter(x => 't' + x.id !== G.src).map(x => `${opt('t' + x.id, v)}▦ ${esc(x.name)}</option>`).join('')}</select></label>
        <label class="gbtn small gup">⬆ ${w('upload_other')}<input type="file" hidden id="gup2" accept=".xlsx,.xlsm,.xls,.ods,.csv,.txt,.dbf"></label>`;
      case 'cond': { const cv = v || {}; return `<div class="gcond"><label>${L(O.PL.cond_col)}${colSel('c.col', cv.col, cols)}</label>
        <label>&nbsp;<select data-k="c.op">${O.CONDS.map(o => `${opt(o, cv.op || 'eq')}${esc(L(O.COND_L[o]))}</option>`).join('')}</select></label>
        ${O.NOVAL.has(cv.op) ? '' : `<label>${L(O.PL.value)}<input type="text" data-k="c.value" value="${esc(cv.value ?? '')}" dir="auto" list="gvals"></label>`}
        ${cv.op === 'between' ? `<label>${L(O.PL.value2)}<input type="text" data-k="c.value2" value="${esc(cv.value2 ?? '')}" dir="auto"></label>` : ''}
        <datalist id="gvals">${valuesOf(t0, cv.col).map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>`; }
      default: return '';
    }
  }
  const md = modal(`<div class="gsheet-card" style="--c:${color}"><div class="gsc-head"><span class="gsc-e">${c.e}</span><div><h2>${esc(L(c.n))}</h2><p>${esc(L(c.d))}</p></div></div>
    <form id="gsf" class="stack"><div id="gfields"></div><div id="glive" class="glive"></div>
    <div class="mfoot"><button type="button" data-close>${w('cancel')}</button><button class="pri gpri" type="submit">${isNew ? '🃏 ' + w('add') : w('save')}</button></div></form></div>`, true);
  const box = $('#gfields', md.el);
  const draw = () => { box.innerHTML = c.p.map(field).join(''); live(); };
  function live() {
    const s = { id: c.id, p }; let r; try { r = O.run(t0, [s], ctxFor()); } catch (e) { r = { log: [{ error: 'error' }], table: t0 }; }
    const lg = r.log[0]; const el = $('#glive', md.el);
    if (lg.error) { el.innerHTML = `<div class="gerrbox">⚠ ${esc(errMsg(lg))}</div>`; return; }
    const tt = r.table; const added = tt.cols.filter(x => !t0.cols.includes(x));
    const show = added.length ? added.slice(0, 3) : tt.cols.slice(0, 4);
    const ctxCols = added.length ? [] : [];
    el.innerHTML = `<div class="glive-h"><b>${w('result_rows', { a: N(t0.rows.length), b: N(tt.rows.length) })}</b>${added.length ? `<span class="gnew">+ ${added.map(esc).join(', ')}</span>` : ''}</div>
      <div class="gtable mini"><table><thead><tr>${show.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${tt.rows.slice(0, 5).map(rw => `<tr>${show.map(x => `<td>${esc(rw[tt.cols.indexOf(x)])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  const set = (k, v) => { if (k.startsWith('c.')) { p.c = Object.assign({}, p.c || {}, { [k.slice(2)]: v }); } else p[k] = v; };
  box.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; set(k, e.target.value); live(); });
  box.addEventListener('change', e => {
    const k = e.target.dataset.k;
    if (e.target.id === 'gup2' && e.target.files[0]) { H.uploadLib(e.target.files[0], 'Atelier').then(async r => { const fl = await api('GET', '/files'); H.cache.files = fl.files; p.file = 'f' + r.id; draw(); loadOther(); }).catch(fail); return; }
    if (!k) return; set(k, e.target.value);
    if (k === 'file') { loadOther(); }
    if (k === 'c.op' || k === 'c.col' || k === 'file') draw(); else live();
  });
  box.addEventListener('click', e => {
    const ch = e.target.closest('.gchip'); if (ch) { const k = ch.parentNode.dataset.multi; const v = ch.dataset.v; const a = new Set(p[k] || []); a.has(v) ? a.delete(v) : a.add(v); p[k] = (p[k] || []).concat(v).filter(x => a.has(x)).filter((x, i, l) => l.indexOf(x) === i); ch.classList.toggle('on'); live(); return; }
    const sg = e.target.closest('.gseg button'); if (sg) { p[sg.parentNode.dataset.seg] = sg.dataset.v; $$('button', sg.parentNode).forEach(b => b.classList.toggle('on', b === sg)); live(); return; }
    const ins = e.target.closest('[data-ins]'); if (ins) { const ta = $('textarea[data-k="f"]', box); const s0 = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, s0) + ins.dataset.ins + ta.value.slice(ta.selectionEnd ?? s0); p.f = ta.value; ta.focus(); const pos = s0 + ins.dataset.ins.length - (ins.dataset.ins.endsWith('()') ? 1 : 0); ta.setSelectionRange(pos, pos); live(); }
  });
  function loadOther() {
    if (!p.file || (G.files[p.file] && G.files[p.file].cols)) return;
    G.files[p.file] = 'loading';
    api('GET', `/play/sample?src=${encodeURIComponent(p.file)}&n=5000`).then(r => {
      G.files[p.file] = r;
      // find the common column by looking at the values: the pair of columns that share the most values
      if ('other' in p && (isNew || !p.other)) {
        const sets = r.cols.map((c, j) => new Set(r.rows.slice(0, 3000).map(x => O.fold(x[j])).filter(v => v.length > 1)));
        let best = null;
        t0.cols.forEach((c, i) => { const vals = t0.rows.slice(0, 400).map(x => O.fold(x[i])).filter(v => v.length > 1); if (!vals.length) return; const uniq = new Set(vals).size / vals.length;
          sets.forEach((st, j) => { const hit = vals.filter(v => st.has(v)).length / vals.length * (0.5 + uniq / 2); if (!best || hit > best.s) best = { s: hit, a: c, b: r.cols[j] }; }); });
        if (best && best.s > 0.05) { p.col = best.a; p.other = best.b; }
        else { p.other = r.cols.find(x => O.fold(x) === O.fold(p.col || '')) || r.cols[0]; }
      }
      draw();
    }).catch(e => { delete G.files[p.file]; fail(e); });
  }
  draw(); loadOther();
  $('#gsf', md.el).onsubmit = e => {
    e.preventDefault();
    const s = { id: c.id, p: deep(p) };
    if (isNew) { md.close(); addStep(s, at); }
    else { pushHist(); s.uid = step.uid; s.off = step.off; G.steps[at] = s; md.close(); compute(); drawAll(); }
  };
}
function valuesOf(t, col) { const i = t.cols.indexOf(col); if (i < 0) return []; const m = new Map(); t.rows.forEach(r => { const v = String(r[i] ?? '').trim(); if (v) m.set(v, (m.get(v) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => x[0]); }
function formulaHelp(cols) {
  const fr = ['SI(;"";"")', 'ARRONDI(;0)', 'ET()', 'OU()', 'GAUCHE(;3)', 'DROITE(;3)', 'MAJUSCULE()', 'NBCAR()', 'ANNEE()', 'AGE()', 'JOURS(;)', 'AUJOURDHUI()', 'SIVIDE(;"")', 'CONTIENT(;"")'];
  const en = ['IF(;"";"")', 'ROUND(;0)', 'AND()', 'OR()', 'LEFT(;3)', 'RIGHT(;3)', 'UPPER()', 'LEN()', 'YEAR()', 'AGE()', 'DAYS(;)', 'TODAY()', 'IFEMPTY(;"")', 'CONTAINS(;"")'];
  const fns = H.lang() === 'en' ? en : fr;
  return `<div class="gfhelp"><small class="mute">${w('formula_help')}</small><div class="gchips">${cols.map(c => `<button type="button" class="gchip col" data-ins="[${esc(c)}]">${esc(c)}</button>`).join('')}</div>
    <div class="gchips">${['+', '-', '*', '/', '&', '>', '<', '='].map(o => `<button type="button" class="gchip op" data-ins=" ${o} ">${o}</button>`).join('')}${fns.map(f => `<button type="button" class="gchip fn" data-ins="${esc(f.replace(/\(.*\)$/, '()'))}">${esc(f.replace(/\(.*\)$/, ''))}</button>`).join('')}</div></div>`;
}
function editCustom(step, at) {
  const md = modal(`<div class="gsheet-card" style="--c:${esc(step.color)}"><div class="gsc-head"><span class="gsc-e">${esc(step.emoji)}</span><div><h2>${esc(step.name)}</h2><p>${w('steps_n', { n: step.steps.length })}</p></div></div>
    <ol class="gchain mini">${step.steps.map((s, i) => `<li class="gstep" style="--c:${colorOf(s)}"><span class="gstep-n">${i + 1}</span><span class="gstep-e">${stepEmoji(s)}</span><div class="gstep-t"><b>${esc(stepName(s))}</b><small>${esc(stepSummary(s))}</small></div></li>`).join('')}</ol>
    <p class="mute small">${L(['Pour changer une étape, ouvre la carte : ses cartes prennent sa place dans ton combo.', 'لتغيير خطوة، افتح البطاقة: تأخذ بطاقاتها مكانها في تركيبتك.', 'To change a step, open the card: its cards take its place in your combo.'])}</p>
    <div class="mfoot"><button data-close>${w('cancel')}</button><button class="pri gpri" id="gopen">${L(['Ouvrir la carte', 'فتح البطاقة', 'Open the card'])}</button></div></div>`, true);
  $('#gopen', md.el).onclick = () => { pushHist(); G.steps.splice(at, 1, ...deep(step.steps).map(s => ({ ...s, uid: G.uid++ }))); md.close(); compute(); drawAll(); };
}

/* ---------- clicks, drag and drop ---------- */
function onClick(e) {
  const x = e.target;
  const del = x.closest('[data-delcard]'); if (del) { e.stopPropagation(); return deleteCard(del.dataset.delcard); }
  const card = x.closest('[data-card]'); if (card) return playCard(card.dataset.card);
  const cu = x.closest('[data-custom]'); if (cu) return playCustom(cu.dataset.custom);
  const tab = x.closest('[data-world]'); if (tab) { G.world = tab.dataset.world; G.q = ''; const q = $('#gq'); if (q) q.value = ''; drawTabs(); drawDeck(); return; }
  const ms = x.closest('[data-mission]'); if (ms) { const m = $('#gmiss')._ms[+ms.dataset.mission]; G.game.missions = (G.game.missions || 0) + 1; if (G.game.missions >= 3) badge('mission'); addStep(deep(m.step)); gainXP(15); return; }
  const num = k => Number(x.closest(`[data-${k}]`).dataset[k]);
  if (x.closest('[data-sedit]')) return editStep(G.steps[num('sedit')], num('sedit'));
  if (x.closest('[data-soff]')) { const i = num('soff'); pushHist(); G.steps[i].off = !G.steps[i].off; compute(); drawAll(); return; }
  if (x.closest('[data-sup]')) { const i = num('sup'); pushHist(); [G.steps[i - 1], G.steps[i]] = [G.steps[i], G.steps[i - 1]]; compute(); drawAll(); return; }
  if (x.closest('[data-sdown]')) { const i = num('sdown'); pushHist(); [G.steps[i + 1], G.steps[i]] = [G.steps[i], G.steps[i + 1]]; compute(); drawAll(); return; }
  if (x.closest('[data-sdel]')) { const i = num('sdel'); pushHist(); const li = $$('.gstep')[i]; G.steps.splice(i, 1); if (li) { li.classList.add('flyout'); setTimeout(() => { compute(); drawAll(); }, 220); } else { compute(); drawAll(); } return; }
  if (x.closest('[data-undo]')) return undo();
  if (x.closest('[data-clear]')) { pushHist(); G.steps = []; compute(); drawAll(); return; }
  if (x.closest('[data-run]')) return runAll();
  if (x.closest('[data-tocombo]')) return $('#gcombo').scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (x.closest('[data-savecard]')) return saveCard();
  if (x.closest('[data-album]')) return album();
}
function undo() { if (!G.hist.length) return; G.steps = G.hist.pop(); compute(); drawAll(); }
document.addEventListener('keydown', e => {
  if (!document.body.classList.contains('playing') || !$('#gcombo') || !$('#modal').hidden) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); undo(); }
});
let drag = null;
function onDragStart(e) {
  const c = e.target.closest('[data-card],[data-custom],[data-step]'); if (!c) return;
  drag = c.dataset.step != null ? { step: +c.dataset.step } : c.dataset.card ? { card: c.dataset.card } : { custom: c.dataset.custom };
  e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'card'); } catch (er) { /* ignore */ }
}
function dropIndex(e) { const li = e.target.closest('.gstep[data-step]'); if (!li) return G.steps.length; const r = li.getBoundingClientRect(); return +li.dataset.step + (e.clientY > r.top + r.height / 2 ? 1 : 0); }
function onDragOver(e) { if (!drag || !e.target.closest('#gcombo')) return; e.preventDefault(); $$('.gchain .over').forEach(x => x.classList.remove('over')); const li = e.target.closest('.gstep'); if (li) li.classList.add('over'); else $('#gcombo').classList.add('over'); }
function onDrop(e) {
  if (!drag || !e.target.closest('#gcombo')) return; e.preventDefault(); $$('.over').forEach(x => x.classList.remove('over'));
  const at = dropIndex(e), d = drag; drag = null;
  if (d.step != null) { if (at === d.step || at === d.step + 1) return; pushHist(); const [s] = G.steps.splice(d.step, 1); G.steps.splice(at > d.step ? at - 1 : at, 0, s); compute(); drawAll(); }
  else if (d.card) playCard(d.card, at); else playCustom(d.custom, at);
}

/* ---------- play on the whole file ---------- */
function runAll() {
  if (!can('agent')) return toast(w('reader'));
  const bad = R.logs.findIndex((l, i) => l && l.error && !G.steps[i].off);
  if (bad >= 0) { toast(`${w('step_err')} (${bad + 1}) : ${errMsg(R.logs[bad])}`, 'bad'); $$('.gstep')[bad].classList.add('shake'); setTimeout(() => $$('.gstep')[bad] && $$('.gstep')[bad].classList.remove('shake'), 600); return; }
  const base = G.name.replace(/\.[^.]+$/, '');
  const md = modal(`<div class="gsheet-card" style="--c:#1fa67a"><div class="gsc-head"><span class="gsc-e">▶</span><div><h2>${w('play_all')}</h2><p>${esc(G.name)} · ${N(G.base.total)} ${w('rows')} · ${w('steps_n', { n: G.steps.filter(s => !s.off).length })}</p></div></div>
    <form id="grf" class="stack"><label>${w('out_name')}<input type="text" id="grn" value="${esc(base)} (${esc(L(['atelier', 'ورشة', 'workshop']))})" dir="auto"></label>
    <div class="gfield"><span>${w('format')}</span><div class="gseg" id="grfmt">${[['xlsx', 'Excel (.xlsx)'], ['xls', 'Excel 97 (.xls)'], ['csv', 'CSV']].map(([v, l], i) => `<button type="button" data-v="${v}" class="${i ? '' : 'on'}">${l}</button>`).join('')}</div></div>
    <div class="mfoot"><button type="button" data-close>${w('cancel')}</button><button class="pri gpri" type="submit">🚀 ${w('go')}</button></div></form></div>`);
  let fmt = 'xlsx';
  $('#grfmt', md.el).onclick = e => { const b = e.target.closest('button'); if (!b) return; fmt = b.dataset.v; $$('#grfmt button', md.el).forEach(x => x.classList.toggle('on', x === b)); };
  $('#grf', md.el).onsubmit = async e => {
    e.preventDefault(); const name = $('#grn', md.el).value.trim();
    md.el.innerHTML = `<div class="grun"><div class="grun-cards">${G.steps.filter(s => !s.off).slice(0, 6).map((s, i) => `<span style="--c:${colorOf(s)};--i:${i}">${stepEmoji(s)}</span>`).join('')}</div><p>${w('running')}</p><div class="gbar"><i></i></div></div>`;
    try {
      const steps = G.steps.map(({ uid, ...s }) => s);
      const r = await api('POST', '/play/run', { src: G.src, sheet: G.sheet, steps, format: fmt, name });
      md.close(); won(r);
    } catch (er) { md.close(); fail(er); }
  };
}
function won(r) {
  const n = G.steps.filter(s => !s.off).length;
  let xp = 20 + 15 * n + (n >= 3 ? 30 : 0) + (n >= 5 ? 80 : 0) + (n >= 8 ? 150 : 0);
  G.game.runs = (G.game.runs || 0) + 1; G.game.rows = (G.game.rows || 0) + (r.rowsIn || 0);
  confetti();
  const md = modal(`<div class="gwin"><div class="gwin-star">🏆</div><h2>${w('won')}</h2><p>${w('won_sub')}</p>
    <div class="gwin-score"><div><b>${N(r.rowsIn)}</b><span>${w('rows')}</span></div><span>→</span><div><b>${N(r.rowsOut)}</b><span>${w('rows')}</span></div><div class="gwin-xp">+${xp} XP</div></div>
    <div class="gwin-files">${r.outputs.map(o => `<a class="gfileout" href="/api/files/${o.id}/download" download>⬇ ${esc(o.name)} <small>${N(o.rows)} ${w('rows')}</small></a>`).join('')}</div>
    <div class="row gwin-act">${r.outputs.length === 1 ? `<button class="gbtn" data-totable="${r.outputs[0].id}">▦ ${w('to_table')}</button>` : ''}<a class="gbtn" href="#/play">🔁 ${w('again')}</a><button class="pri gpri" data-close>${w('keep')}</button></div></div>`, true);
  const tb = $('[data-totable]', md.el); if (tb) tb.onclick = async () => { try { const x = await api('POST', `/files/${tb.dataset.totable}/import`, {}); S.pendingJob = { job: x.job, name: r.outputs[0].name }; md.close(); go('import'); } catch (e) { fail(e); } };
  setTimeout(() => {
    gainXP(xp); badge('first'); if (n >= 3) badge('combo3'); if (n >= 5) badge('combo5'); if (n >= 8) badge('combo8'); if (G.game.rows >= 100000) badge('big');
  }, 400);
}

/* ---------- your own cards ---------- */
const EMOJIS = ['⭐', '🚀', '💡', '🧪', '🛠️', '🍀', '🎯', '🔥', '💎', '🐉', '🦊', '🌈', '🍕', '📌', '🧭', '🪄'];
const COLORS = ['#f5a623', '#1fa67a', '#2f7de1', '#8b5cf6', '#e0457b', '#0ea5b7', '#c2410c', '#475569'];
function saveCard() {
  if (!G.steps.length) return;
  let emoji = EMOJIS[0], color = COLORS[0];
  const md = modal(`<div class="gsheet-card" style="--c:#d4a017"><div class="gsc-head"><span class="gsc-e" id="gpe">⭐</span><div><h2>${w('save_card')}</h2><p>${w('steps_n', { n: G.steps.length })}</p></div></div>
    <form id="gcf" class="stack"><label>${w('card_name')}<input type="text" id="gcn" required maxlength="60" dir="auto" placeholder="${esc(L(['Ex. Nettoyage du mois', 'مثلاً: تنظيف الشهر', 'E.g. Monthly clean-up']))}"></label>
    <div class="gfield"><span>${w('card_pic')}</span><div class="gemo" id="gemo">${EMOJIS.map((x, i) => `<button type="button" class="${i ? '' : 'on'}" data-v="${x}">${x}</button>`).join('')}</div></div>
    <div class="gfield"><span>${w('card_color')}</span><div class="gemo col" id="gcol">${COLORS.map((x, i) => `<button type="button" class="${i ? '' : 'on'}" data-v="${x}" style="background:${x}" aria-label="${x}"></button>`).join('')}</div></div>
    <div class="mfoot"><button type="button" data-close>${w('cancel')}</button><button class="pri gpri" type="submit">⭐ ${w('save')}</button></div></form></div>`);
  $('#gemo', md.el).onclick = e => { const b = e.target.closest('button'); if (!b) return; emoji = b.dataset.v; $('#gpe', md.el).textContent = emoji; $$('#gemo button', md.el).forEach(x => x.classList.toggle('on', x === b)); };
  $('#gcol', md.el).onclick = e => { const b = e.target.closest('button'); if (!b) return; color = b.dataset.v; $('.gsheet-card', md.el).style.setProperty('--c', color); $$('#gcol button', md.el).forEach(x => x.classList.toggle('on', x === b)); };
  $('#gcf', md.el).onsubmit = async e => {
    e.preventDefault();
    try {
      await api('POST', '/cards', { name: $('#gcn', md.el).value, emoji, color, steps: G.steps.filter(s => !s.off).map(({ uid, off, ...s }) => s) });
      md.close(); G.cards = await api('GET', '/cards'); toast(w('card_saved'), 'good'); badge('creator'); gainXP(40); G.world = 'mine'; drawTabs(); drawDeck();
    } catch (er) { fail(er); }
  };
}
async function deleteCard(id) {
  if (!(await confirmBox(w('delete_card'), true))) return;
  try { await api('DELETE', `/cards/${id}`, {}); G.cards = await api('GET', '/cards'); drawDeck(); } catch (e) { fail(e); }
}
function album() {
  const seen = new Set(G.game.seen);
  modal(`<div class="mhead"><h2>🏆 ${w('album')}</h2><button class="ghost" data-close>✕</button></div>
    <div class="galbum">${BADGES.map(b => { const has = G.game.badges.includes(b[0]); return `<div class="gbadge${has ? ' on' : ''}"><span>${has ? b[1] : '🔒'}</span><b>${esc(L(b[2]))}</b><small>${esc(L(b[3]))}</small></div>`; }).join('')}</div>
    <h3 style="margin-top:18px">🃏 ${seen.size}/${O.CARDS.length} ${w('discovered')}</h3>
    ${O.WORLDS.map(wd => `<div class="galw"><b style="color:${wd.c}">${wd.e} ${esc(L(wd.n))}</b><div>${O.CARDS.filter(c => c.w === wd.id).map(c => `<span class="gmini${seen.has(c.id) ? ' on' : ''}" title="${esc(L(c.n))}" style="--c:${wd.c}">${seen.has(c.id) ? c.e : '?'}</span>`).join('')}</div></div>`).join('')}`, true);
}

window.PLAY = { page, leave: () => document.body.classList.remove('playing') };
})();
