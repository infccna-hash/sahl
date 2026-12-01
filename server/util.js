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

// NIN algérien, 18 chiffres — décret exécutif n° 10-210 du 16 septembre 2010, art. 4 :
//   [1-2]   sexe + mention de l'acte (bis, ter, quart, présumé) + né en Algérie ou à l'étranger + naturalisation
//   [3-5]   les trois derniers chiffres de l'ANNÉE D'INSCRIPTION au registre des naissances
//   [6-9]   code de la commune (ou du pays) de naissance
//   [10-14] numéro de l'acte de naissance
//   [15-16] numéro de série des registres par année
//   [17-18] clé de contrôle
// La date de naissance n'est PAS dans le NIN : seulement l'année d'inscription.
function ninParts(v) {
  const s = norm(v);
  if (!/^\d{18}$/.test(s)) return null;
  return { sex: s.slice(0, 2), regYY: Number(s.slice(3, 5)), commune: s.slice(5, 9), act: s.slice(9, 14), serie: s.slice(14, 16), key: s.slice(16, 18) };
}

/* Un CSV n'annonce pas son encodage. Node lit en UTF-8 par défaut mais beaucoup d'exports
 * (Excel FR, vieux logiciels) sont en windows-1252, et un CSV UTF-8 sans BOM (export web,
 * Google Sheets) arrivait décodé en 1252 : « Radié » devenait « RadiÃ© ». On essaie donc UTF-8
 * strict, puis on retombe sur windows-1252. */
function csvText(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.toString('utf8').replace(/^\uFEFF/, '');
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le').replace(/^\uFEFF/, '');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (e) { return new TextDecoder('windows-1252').decode(buf); }
}
const isCsvName = n => /\.(csv|txt)$/i.test(String(n || ''));

module.exports = { norm, fold, d8, ninProblem, ninParts, jw, concept, guessKey, guessType, cellText, csvText, isCsvName };
