'use strict';
// "Smart" table analysis: column profiles plus plain-language findings with a one-click filter.
const { db, V } = require('./db');
const { store } = require('./ctx');
const { concept } = require('./util');

const cache = new Map(); // 'org:table' -> {at, data}
const ck = id => `${store().org.id}:${id}`;

// only a column whose title says what it is: any date column is not necessarily a birth date (hire date, invoice date…)
function findCol(m, kind) { return m.cols.find(c => concept(c.name) === kind) || null; }

function analyse(m) {
  const hit = cache.get(ck(m.id));
  if (hit && hit.at === m.updated_at) return hit.data;
  const t = V(m.id), N = m.rows || db.prepare(`select count(*) n from ${t}`).get().n;
  const F = []; // findings: {level, key, vars, action}
  const one = (sql, ...p) => db.prepare(sql).get(...p);

  // Column profiles
  const columns = m.cols.map(c => {
    const e = c.c;
    const r = one(`select sum(trim(${e})<>'') filled, count(distinct ${e}) distinct_n, sum(${e}<>trim(${e})) spaces from ${t}`);
    const top = db.prepare(`select ${e} v, count(*) n from ${t} where trim(${e})<>'' group by ${e} order by n desc limit 6`).all();
    const p = { c: c.c, name: c.name, type: c.type, filled: r.filled || 0, distinct: r.distinct_n || 0, spaces: r.spaces || 0, top };
    if (c.type === 'number') Object.assign(p, one(`select min(num(${e})) min, max(num(${e})) max, avg(num(${e})) avg from ${t} where num(${e}) is not null`));
    if (c.type === 'date') { const d = one(`select min(nullif(d8(${e}),'')) min, max(nullif(d8(${e}),'')) max from ${t}`); p.min = d.min; p.max = d.max; }
    return p;
  });

  // Identifier quality (any identifier: NIN, matricule, email, phone, several columns…)
  let ident = null;
  if (m.key && N) {
    const k = m.key.cols[0], kind = m.key.kind;
    const sciCols = ['nin', 'digits', 'phone'].includes(kind) ? m.key.cols.map(c => `${c} like '%e+%'`).join(' or ') : '0';
    const bad = { nin: `(length(_nin)<>18 or _nin glob '*[^0-9]*')`, email: `_nin not like '%_@_%._%'`, phone: `length(_nin) not between 9 and 15` }[kind] || '0';
    ident = one(`select sum(coalesce(_nin,'')='') empty, sum(${sciCols}) sci, sum(coalesce(_nin,'')<>'' and ${bad}) invalid from ${t}`);
    const d = one(`select count(*) ids, coalesce(sum(n),0) rows from (select count(*) n from ${t} where _nin<>'' group by _nin having n>1)`);
    Object.assign(ident, { dupIds: d.ids, dupRows: d.rows, kind, cols: m.key.cols.map(c => m.cols.find(x => x.c === c).name).join(' + ') });
    const v = { col: ident.cols };
    if (ident.sci) F.push({ level: 'bad', key: 'key_sci', vars: { ...v, n: ident.sci }, action: { filters: [{ c: k, op: 'contains', v: 'e+' }] } });
    if (ident.invalid - ident.sci > 0) F.push({ level: 'bad', key: 'key_invalid_' + kind, vars: { ...v, n: ident.invalid - ident.sci }, action: { filters: [{ c: k, op: 'key_invalid' }] } });
    if (ident.empty) F.push({ level: 'warn', key: 'key_empty', vars: { ...v, n: ident.empty }, action: { filters: [{ c: k, op: 'key_empty' }] } });
    if (ident.dupIds) F.push({ level: 'warn', key: 'key_dup', vars: { ...v, n: ident.dupIds, rows: ident.dupRows }, action: { filters: [{ c: k, op: 'key_dup' }], sort: { c: k, dir: 'asc' } } });
    if (!ident.sci && !ident.invalid && !ident.empty && !ident.dupIds) F.push({ level: 'good', key: 'key_ok', vars: { ...v, n: N } });
  } else if (N) F.push({ level: 'info', key: 'no_key', vars: {}, action: { settings: 1 } });

  // People: same name + birth date recorded several times (under different identifiers when there is one)
  const nom = findCol(m, 'nom'), pre = findCol(m, 'prenom'), dob = findCol(m, 'dob');
  let suspects = 0;
  if (nom && dob) {
    const having = m.key ? `count(distinct _nin)>1` : 'count(*)>1';
    suspects = one(`select count(*) n from (select 1 from ${t} where trim(${nom.c})<>'' and d8(${dob.c})<>''${m.key ? " and _nin<>''" : ''}
      group by fold(${nom.c}), ${pre ? `fold(${pre.c}),` : ''} d8(${dob.c}) having ${having})`).n;
    if (suspects) F.push({ level: 'bad', key: m.key ? 'same_person' : 'same_person_nokey', vars: { n: suspects }, action: { view: 'suspects' } });
  }

  // Ages
  let ages = null;
  if (dob) {
    const a = one(`select avg(age(${dob.c})) avg, sum(age(${dob.c})>105) old, sum(d8(${dob.c})>strftime('%Y%m%d','now')) future,
      sum(age(${dob.c})<18) minors, sum(trim(${dob.c})<>'' and d8(${dob.c})='') bad from ${t}`);
    const b = db.prepare(`with x as (select cast(age(${dob.c}) as integer) a from ${t} where age(${dob.c}) is not null)
      select case when a<30 then '<30' when a>=90 then '90+' else ((a/10)*10)||'-'||((a/10)*10+9) end k, count(*) n, min(a) mn from x group by k order by mn`).all();
    ages = { col: dob.c, name: dob.name, avg: a.avg, buckets: b };
    if (a.future) F.push({ level: 'bad', key: 'dob_future', vars: { n: a.future, col: dob.name }, action: { filters: [{ c: dob.c, op: 'date_after', v: new Date().toISOString().slice(0, 10) }] } });
    if (a.old) F.push({ level: 'warn', key: 'age_old', vars: { n: a.old, col: dob.name }, action: { filters: [{ c: dob.c, op: 'age_gt', v: 105 }] } });
    if (a.bad) F.push({ level: 'warn', key: 'dob_bad', vars: { n: a.bad, col: dob.name } });
    if (a.minors) F.push({ level: 'info', key: 'minors', vars: { n: a.minors }, action: { filters: [{ c: dob.c, op: 'age_lt', v: 18 }] } });
  }

  // Phones (Algerian mobile/fixed: 9-10 digits)
  const tel = findCol(m, 'tel');
  if (tel) {
    const n = one(`select count(*) n from ${t} where trim(${tel.c})<>'' and length(nin(${tel.c})) not in (9,10)`).n;
    if (n) F.push({ level: 'warn', key: 'tel_bad', vars: { n, col: tel.name } });
  }

  // Amount outliers
  for (const c of m.cols.filter(c => c.type === 'number' && concept(c.name) === 'montant')) {
    const s = one(`select avg(num(${c.c})) a, avg(num(${c.c})*num(${c.c})) a2 from ${t} where num(${c.c}) is not null`);
    if (s.a == null) continue;
    const sd = Math.sqrt(Math.max(0, s.a2 - s.a * s.a)); if (!sd) continue;
    const lim = s.a + 4 * sd;
    const n = one(`select count(*) n from ${t} where num(${c.c}) > ?`, lim).n;
    if (n) F.push({ level: 'warn', key: 'outliers', vars: { n, col: c.name, lim: Math.round(lim) }, action: { filters: [{ c: c.c, op: 'gt', v: String(Math.round(lim)) }], sort: { c: c.c, dir: 'desc' } } });
  }

  // Column-level observations
  for (const p of columns) {
    if (!N) break;
    const fill = p.filled / N;
    if (p.filled === 0) F.push({ level: 'info', key: 'col_empty', vars: { col: p.name } });
    else if (fill < 0.2) F.push({ level: 'info', key: 'col_sparse', vars: { col: p.name, pct: Math.round(fill * 100) }, action: { filters: [{ c: p.c, op: 'not_empty' }] } });
    else if (fill < 0.9 && p.c !== m.key_c && ['nom', 'prenom', 'dob', 'commune'].includes(concept(p.name))) F.push({ level: 'warn', key: 'col_missing', vars: { col: p.name, n: N - p.filled }, action: { filters: [{ c: p.c, op: 'empty' }] } });
    if (p.spaces > 0 && p.spaces > N * 0.01) F.push({ level: 'info', key: 'col_spaces', vars: { col: p.name, n: p.spaces }, action: { clean: 'trim', c: p.c } });
    if (p.distinct > 1 && p.distinct <= 40 && fill > 0.5 && p.top[0] && p.top[0].n / p.filled >= 0.6 && p.c !== m.key_c)
      F.push({ level: 'info', key: 'dominant', vars: { col: p.name, v: p.top[0].v, pct: Math.round(p.top[0].n / p.filled * 100) }, action: { filters: [{ c: p.c, op: 'equals', v: p.top[0].v }] } });
    // same value written several ways (case / accents / spaces)
    if (p.distinct > 1 && p.distinct <= 2000 && p.type === 'text' && p.c !== m.key_c) {
      const v = one(`select count(*) n from (select fold(${p.c}) f from ${t} where trim(${p.c})<>'' group by f having count(distinct ${p.c})>1)`).n;
      if (v) F.push({ level: 'info', key: 'variants', vars: { col: p.name, n: v }, action: { view: 'variants', c: p.c } });
    }
  }

  const order = { bad: 0, warn: 1, info: 2, good: 3 };
  F.sort((a, b) => order[a.level] - order[b.level]);
  const data = { rows: N, columns, ident, ages, suspects, findings: F, summary: { commune: (findCol(m, 'commune') || {}).c || null, sexe: (findCol(m, 'sexe') || {}).c || null } };
  cache.set(ck(m.id), { at: m.updated_at, data });
  return data;
}

function suspectRows(m, limit = 500) {
  const nom = findCol(m, 'nom'), pre = findCol(m, 'prenom'), dob = findCol(m, 'dob');
  if (!nom || !dob) return { cols: [], rows: [] };
  const t = V(m.id);
  const g = `fold(${nom.c})||'|'||${pre ? `fold(${pre.c})` : "''"}||'|'||d8(${dob.c})`;
  const rows = db.prepare(`select _id, _nin, ${m.cols.map(c => c.c).join(',')}, ${g} grp from ${t}
    where ${g} in (select ${g} from ${t} where trim(${nom.c})<>'' and d8(${dob.c})<>''${m.key ? " and _nin<>''" : ''} group by ${g} having ${m.key ? 'count(distinct _nin)>1' : 'count(*)>1'})
    order by grp limit ?`).all(limit);
  return { rows };
}

function variantRows(m, c) {
  const col = m.cols.find(x => x.c === c); if (!col) return [];
  return db.prepare(`select fold(v) f, group_concat(v, ' | ') forms, sum(n) n from (select ${c} v, count(*) n from ${V(m.id)} where trim(${c})<>'' group by ${c})
    group by f having count(*)>1 order by n desc limit 200`).all();
}

module.exports = { analyse, suspectRows, variantRows, clearCache: id => cache.delete(ck(id)) };
