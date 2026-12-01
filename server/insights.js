'use strict';
// "Smart" table analysis: column profiles plus plain-language findings with a one-click filter.
const { db, T } = require('./db');
const { concept, ninParts, d8 } = require('./util');

const cache = new Map(); // id -> {at, data}

function findCol(m, kind) { return m.cols.find(c => concept(c.name) === kind) || (kind === 'dob' ? m.cols.find(c => c.type === 'date') : null); }

function analyse(m) {
  const hit = cache.get(m.id);
  if (hit && hit.at === m.updated_at) return hit.data;
  const t = T(m.id), N = m.rows || db.prepare(`select count(*) n from ${t}`).get().n;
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

  // NIN quality
  let nin = null;
  if (m.key_c && N) {
    const k = m.key_c;
    nin = one(`select sum(trim(${k})='') empty, sum(${k} like '%e+%' or ${k} like '%E+%') sci,
      sum(trim(${k})<>'' and (length(_nin)<>18 or _nin glob '*[^0-9]*')) invalid from ${t}`);
    const d = one(`select count(*) nins, coalesce(sum(n),0) rows from (select count(*) n from ${t} where _nin<>'' group by _nin having n>1)`);
    nin.dupNins = d.nins; nin.dupRows = d.rows;
    if (nin.sci) F.push({ level: 'bad', key: 'nin_sci', vars: { n: nin.sci }, action: { filters: [{ c: k, op: 'contains', v: 'e+' }] } });
    if (nin.invalid - nin.sci > 0) F.push({ level: 'bad', key: 'nin_invalid', vars: { n: nin.invalid - nin.sci }, action: { filters: [{ c: k, op: 'nin_invalid' }, { c: k, op: 'not_empty' }] } });
    if (nin.empty) F.push({ level: 'warn', key: 'nin_empty', vars: { n: nin.empty }, action: { filters: [{ c: k, op: 'empty' }] } });
    if (nin.dupNins) F.push({ level: 'warn', key: 'nin_dup', vars: { n: nin.dupNins, rows: nin.dupRows }, action: { filters: [{ c: k, op: 'duplicate' }], sort: { c: k, dir: 'asc' } } });
    if (!nin.sci && !nin.invalid && !nin.empty && !nin.dupNins) F.push({ level: 'good', key: 'nin_ok', vars: { n: N } });
  }

  // People: same name + birth date under different NINs
  const nom = findCol(m, 'nom'), pre = findCol(m, 'prenom'), dob = findCol(m, 'dob');
  let suspects = 0;
  if (nom && dob && m.key_c) {
    suspects = one(`select count(*) n from (select 1 from ${t} where trim(${nom.c})<>'' and d8(${dob.c})<>'' and _nin<>''
      group by fold(${nom.c}), ${pre ? `fold(${pre.c}),` : ''} d8(${dob.c}) having count(distinct _nin)>1)`).n;
    if (suspects) F.push({ level: 'bad', key: 'same_person', vars: { n: suspects }, action: { view: 'suspects' } });
  }

  // Same person, two NIN one digit apart or a transposition: the classic typo that
  // splits a person in two and makes the crossing report a false "only in A".
  let nearNin = [];
  if (m.key_c && nom) {
    const g = `fold(${nom.c})||'|'||${pre ? `fold(${pre.c})` : "''"}`;
    const cand = db.prepare(`select _id,_nin,x from (select _id,_nin,${g} x from ${t} where length(_nin)=18 and trim(${nom.c})<>'') where x in
      (select x from (select ${g} x, count(distinct _nin) c from ${t} where length(_nin)=18 and trim(${nom.c})<>'' group by x having c>1)) limit 5000`).all();
    const byG = new Map();
    for (const r of cand) { if (!byG.has(r.x)) byG.set(r.x, []); byG.get(r.x).push(r); }
    const seenPair = new Set();
    for (const rows of byG.values()) {
      if (rows.length > 60) continue;
      for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
        const a = rows[i]._nin, b = rows[j]._nin;
        if (a === b) continue;
        let diff = 0;
        for (let k = 0; k < 18; k++) if (a[k] !== b[k]) diff++;
        const swapped = diff === 2 && a.split('').slice(0, 17).some((ch, k) => ch === b[k + 1] && a[k + 1] === b[k]);
        if (diff === 1 || swapped) {
          const k = a < b ? a + b : b + a;
          if (seenPair.has(k)) continue; seenPair.add(k);
          nearNin.push({ a, b, swapped });
        }
      }
      if (nearNin.length > 200) break;
    }
    if (nearNin.length) F.push({ level: 'bad', key: 'nin_typo', vars: { n: nearNin.length }, action: { view: 'near_nin' } });
  }

  // Année d'inscription au registre des naissances vs année de naissance.
  // Décret 10-210 : le NIN ne contient PAS la date de naissance, seulement les trois
  // derniers chiffres de l'année d'inscription (positions 3-5). Une inscription
  // antérieure à la naissance est donc impossible.
  let regBad = [];
  if (m.key_c && dob) {
    const rows = db.prepare(`select ${m.key_c} nin, ${dob.c} d from ${t} where length(${m.key_c})=18 limit 200000`).all();
    for (const r of rows) {
      const p = ninParts(r.nin), iso = d8(r.d);
      if (!p || !iso) continue;
      const diff = p.regYY - Number(iso.slice(2, 4)); // siècle supposé identique
      if (diff <= -1 && diff >= -49) regBad.push({ nin: String(r.nin).trim(), reg: p.regYY, birth: iso.slice(0, 4) });
      if (regBad.length > 200) break;
    }
    if (regBad.length) F.push({ level: 'bad', key: 'nin_regyear', vars: { n: regBad.length }, action: { view: 'regyear' } });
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

  // Text dates where day and month are both <= 12: nothing in the data proves which is which
  for (const c of m.cols.filter(c => c.type === 'date')) {
    const vals = db.prepare(`select distinct ${c.c} v from ${t} where trim(${c.c})<>'' limit 500`).all().map(r => String(r.v).trim());
    let amb = 0, sure = 0;
    for (const v of vals) {
      const mm = v.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
      if (!mm) continue;
      if (+mm[1] > 12 || +mm[2] > 12) sure++; else amb++;
    }
    if (amb && !sure) F.push({ level: 'warn', key: 'date_ambig', vars: { col: c.name, n: amb }, action: { clean: 'swap_dates', c: c.c } });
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
  const data = { rows: N, columns, nin, ages, suspects, nearNin, regBad, findings: F, summary: { commune: (findCol(m, 'commune') || {}).c || null, sexe: (findCol(m, 'sexe') || {}).c || null } };
  cache.set(m.id, { at: m.updated_at, data });
  return data;
}

function suspectRows(m, limit = 500) {
  const nom = findCol(m, 'nom'), pre = findCol(m, 'prenom'), dob = findCol(m, 'dob');
  if (!nom || !dob) return { cols: [], rows: [] };
  const t = T(m.id);
  const g = `fold(${nom.c})||'|'||${pre ? `fold(${pre.c})` : "''"}||'|'||d8(${dob.c})`;
  const rows = db.prepare(`select _id, _nin, ${m.cols.map(c => c.c).join(',')}, ${g} grp from ${t}
    where ${g} in (select ${g} from ${t} where trim(${nom.c})<>'' and d8(${dob.c})<>'' and _nin<>'' group by ${g} having count(distinct _nin)>1)
    order by grp limit ?`).all(limit);
  return { rows };
}

function variantRows(m, c) {
  const col = m.cols.find(x => x.c === c); if (!col) return [];
  return db.prepare(`select fold(v) f, group_concat(v, ' | ') forms, sum(n) n from (select ${c} v, count(*) n from ${T(m.id)} where trim(${c})<>'' group by ${c})
    group by f having count(*)>1 order by n desc limit 200`).all();
}

module.exports = { analyse, suspectRows, variantRows, clearCache: id => cache.delete(id) };
