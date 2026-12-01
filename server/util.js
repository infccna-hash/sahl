'use strict';
// Shared text helpers: NIN normalisation, accent folding, date parsing, similarity.

const norm = v => String(v ?? '').replace(/[\s\-'’.]/g, '').trim();

const fold = v => String(v ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// Any common date text -> 'YYYYMMDD' (or '' when not a date)
function d8(v) {
  const t = String(v ?? '').trim();
  let m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (m) {
    let y = +m[3]; if (y < 100) y += y > 30 ? 1900 : 2000;
    const mo = +m[2], d = +m[1];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    return String(y) + String(mo).padStart(2, '0') + String(d).padStart(2, '0');
  }
  m = t.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/);
  if (m) return m[1] + m[2].padStart(2, '0') + m[3].padStart(2, '0');
  m = t.match(/^(\d{4})$/); // year only
  if (m) return m[1] + '0101';
  return '';
}

function ninProblem(v) {
  const t = String(v ?? '').trim();
  if (!t) return 'empty';
  if (/e\+/i.test(t)) return 'scientific';
  const n = norm(t);
  if (/\D/.test(n)) return 'letters';
  if (n.length !== 18) return 'length';
  return '';
}

function jw(a, b) {
  if (a === b) return 1;
  const la = a.length, lb = b.length; if (!la || !lb) return 0;
  const md = Math.max(0, (Math.max(la, lb) >> 1) - 1);
  const ma = new Array(la).fill(false), mb = new Array(lb).fill(false); let m = 0;
  for (let i = 0; i < la; i++) {
    const lo = Math.max(0, i - md), hi = Math.min(lb - 1, i + md);
    for (let j = lo; j <= hi; j++) if (!mb[j] && a[i] === b[j]) { ma[i] = mb[j] = true; m++; break; }
  }
  if (!m) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < la; i++) { if (!ma[i]) continue; while (!mb[k]) k++; if (a[i] !== b[k]) t++; k++; }
  const j = (m / la + m / lb + (m - t / 2) / m) / 3; let l = 0;
  while (l < 4 && a[l] === b[l]) l++;
  return j + l * 0.1 * (1 - j);
}

// Column meaning from its title (French, English, Arabic)
const CONCEPTS = [
  ['nom', /^(nom|name|last ?name|nom de famille|surname|اللقب)$/i],
  ['prenom', /pr[eé]nom|first ?name|^الاسم/i],
  ['dob', /naiss|birth|ddn|dob|date.?n\b|تاريخ.*ازدياد|تاريخ الميلاد/i],
  ['sexe', /^(sexe|sex|genre|gender|الجنس)$/i],
  ['commune', /commune|ville|city|lieu|البلدية/i],
  ['wilaya', /wilaya|الولاية/i],
  ['tel', /t[eé]l|phone|mobile|portable|الهاتف/i],
  ['montant', /montant|amount|pension|salaire|somme|المبلغ/i],
];
const concept = c => (CONCEPTS.find(x => x[1].test(String(c).trim())) || [null])[0];

function guessKey(cols) {
  const i = cols.findIndex(c => /^\s*nin\s*$/i.test(c));
  if (i >= 0) return i;
  const j = cols.findIndex(c => /\bnin\b|nni|n°\s*id|identifiant|national|التعريف/i.test(c));
  return j >= 0 ? j : 0;
}

// Guess a column type from sample values
function guessType(name, values) {
  const v = values.filter(x => x !== '' && x != null).slice(0, 300);
  if (!v.length) return 'text';
  if (concept(name) === 'dob' || v.filter(x => d8(x)).length / v.length > 0.8) return 'date';
  if (v.filter(x => /^-?\d+([.,]\d+)?$/.test(String(x).replace(/\s/g, ''))).length / v.length > 0.9 &&
      !v.some(x => String(x).replace(/\s/g, '').length >= 12)) return 'number';
  return 'text';
}

// Excel cell -> display text (dates as dd/mm/yyyy)
function cellText(x, X) {
  if (!x) return '';
  const p = n => (n < 10 ? '0' : '') + n;
  if (x.t === 'd' && x.v instanceof Date) { const d = x.v; return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear(); }
  if (x.t === 'n' && x.z && X.SSF.is_date(x.z)) { try { return X.SSF.format('dd/mm/yyyy', x.v); } catch (e) { /* ignore */ } }
  if (x.w != null) return String(x.w).trim();
  return x.v == null ? '' : String(x.v).trim();
}


/* ---------- identifiers: any column(s), compared the right way ---------- */
const KEY_KINDS = ['nin', 'digits', 'phone', 'email', 'text'];
function keyPart(kind, v) {
  const t = String(v ?? '').trim();
  if (!t) return '';
  switch (kind) {
    case 'nin': return norm(t);
    case 'digits': return t.replace(/\D/g, '');
    case 'phone': { let d = t.replace(/\D/g, ''); if (d.startsWith('00213')) d = '0' + d.slice(5); else if (d.startsWith('213') && d.length === 12) d = '0' + d.slice(3); return d; }
    case 'email': return t.toLowerCase().replace(/\s/g, '');
    default: return fold(t);
  }
}
// One column: normalized by kind. Several columns: each part folded (dates as YYYYMMDD); any empty part = no key.
function skey(kind, ...vals) {
  if (vals.length <= 1) return keyPart(KEY_KINDS.includes(kind) ? kind : 'text', vals[0]);
  const parts = vals.map(v => d8(v) || fold(v));
  return parts.some(x => !x) ? '' : parts.join('|');
}
function keyProblem(kind, v) {
  const t = String(v ?? '').trim();
  if (!t) return 'empty';
  if (kind === 'nin') return ninProblem(t);
  if (kind === 'email') return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t) ? '' : 'email';
  if (kind === 'phone') { const d = keyPart('phone', t); return d.length >= 9 && d.length <= 15 ? '' : 'phone'; }
  if (kind === 'digits') return /\d/.test(t) ? '' : 'digits';
  return '';
}
// Suggest how to compare a column, from its title and values.
function guessKind(name, values) {
  const v = values.map(x => String(x ?? '').trim()).filter(Boolean).slice(0, 500);
  if (!v.length) return 'text';
  const share = f => v.filter(f).length / v.length;
  if (share(x => /^\d{18}$/.test(norm(x))) > 0.6 || /^\s*nin\s*$|\bnin\b|nni|التعريف/i.test(name)) return 'nin';
  if (share(x => x.includes('@')) > 0.8) return 'email';
  if (concept(name) === 'tel' || share(x => /^0[5-7]\d{8}$/.test(x.replace(/\D/g, ''))) > 0.8) return 'phone';
  if (share(x => /^[\d\s.\-/]+$/.test(x)) > 0.9) return 'digits';
  return 'text';
}
// Which column looks like an identifier: id-like title first, then a column whose values are (nearly) all different.
function guessKeyCol(header, rows) {
  const byName = header.findIndex(h => /^\s*(nin|id|identifiant|matricule|code|référence|reference|ref|n°|numéro|numero|email|e-mail)\s*$/i.test(String(h)));
  if (byName >= 0) return byName;
  const loose = header.findIndex(h => /\bnin\b|nni|identifiant|matricule|التعريف|\bcode\b|\bid\b/i.test(String(h)));
  if (loose >= 0) return loose;
  const sample = rows.slice(0, 500);
  for (let i = 0; i < header.length; i++) {
    const vals = sample.map(r => String(r[i] ?? '').trim()).filter(Boolean);
    if (vals.length >= Math.max(3, sample.length * 0.95) && new Set(vals).size === vals.length) return i;
  }
  return -1;
}

module.exports = { norm, fold, d8, ninProblem, jw, concept, guessKey, guessType, cellText, KEY_KINDS, keyPart, skey, keyProblem, guessKind, guessKeyCol };
