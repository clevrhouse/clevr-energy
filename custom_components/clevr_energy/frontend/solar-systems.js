// Payback for one or two systems, solar or battery. Solar: the initial installation and an optional later upgrade, each with its
// own cost, date and PV arrays. Pure functions, no DOM. Days are UTC midnights of the local calendar day.
import { DAY, tariffOn, solarByTariff } from './data.js';

const total = values => values.reduce((a, b) => a + b, 0);

/**
 * Daily energy of each PV array, as far back as possible. An array's own counter may be newer than the solar
 * meters of the Energy dashboard; when one of those meters clearly measures the same panels (its days match the
 * array's days), it supplies the days before the array's counter started.
 * rows: {day, pv, export, charge, meters: {id: kWh}, [arrayId]: kWh}. Returns Map(arrayId -> Map(day -> kWh)).
 */
export function arrayHistory(rows, arrays, meterIds) {
  const history = new Map(arrays.map(a => [a.id, new Map(rows.filter(r => r[a.id] != null).map(r => [r.day, r[a.id]]))]));
  const taken = new Set(arrays.flatMap(a => a.energy || []));
  for (const id of meterIds) {
    if (taken.has(id)) continue;
    const fits = arrays.map(a => {
      const both = rows.filter(r => r[a.id] != null && r.meters?.[id] != null), sum = total(both.map(r => r[a.id]));
      return {a, days: both.length, off: sum > 0 ? total(both.map(r => Math.abs(r.meters[id] - r[a.id]))) / sum : Infinity};
    }).filter(f => f.days >= 7).sort((x, y) => x.off - y.off);
    // The same panels: daily totals within 20 %, and no other array comes close.
    if (!fits.length || fits[0].off > 0.2 || (fits[1] && fits[1].off < fits[0].off * 2)) continue;
    const series = history.get(fits[0].a.id);
    for (const r of rows) if (!series.has(r.day) && r.meters?.[id] != null) series.set(r.day, r.meters[id]);
  }
  return history;
}

/**
 * Give each day's production to the two systems. upgrade: {day, ids} (its arrays) or {day, share} (0..1).
 * Days that cannot be measured per array use the average share of the days that can; before the upgrade such days
 * belong to the initial system. Returns {initial, upgrade, estimated}; rows carry `own`, the system's kWh.
 */
export function splitSystems(rows, arrays, history, upgrade) {
  const mine = upgrade.ids ? arrays.filter(a => upgrade.ids.includes(a.id)) : [];
  const others = arrays.filter(a => !mine.includes(a));
  const sumOf = (list, day) => { const v = list.map(a => history.get(a.id)?.get(day)); return v.length && v.every(x => x != null) ? total(v) : null; };
  const measured = rows.map(r => {
    if (!upgrade.ids) return r.day < upgrade.day ? 0 : r.pv * upgrade.share;
    const own = sumOf(mine, r.day), rest = sumOf(others, r.day);
    const value = own ?? (rest == null ? null : r.pv - rest);
    return value == null ? null : Math.min(r.pv, Math.max(0, value));
  });
  let known = 0, knownPv = 0, estimated = 0;
  rows.forEach((r, i) => { if (measured[i] != null && r.day >= upgrade.day) { known += measured[i]; knownPv += r.pv; } });
  const share = knownPv > 0 ? known / knownPv : null;
  const initial = [], later = [];
  rows.forEach((r, i) => {
    let own = measured[i];
    if (own == null) {
      if (r.day < upgrade.day) own = 0;
      else if (share == null) return;
      else { own = r.pv * share; estimated++; }
    }
    initial.push({...r, own: r.pv - own});
    if (r.day >= upgrade.day) later.push({...r, own});
  });
  return {initial, upgrade: later, estimated};
}

/**
 * One system: its recorded days from its date on, plus the energy it made before the records began.
 * before: kWh made before the first record. It is spread evenly over those days, valued at the tariff of each
 * day, with the same mix of own use and export credit as the recorded days.
 */
export function valueSystem(rows, periods, {cost, day, solarShare, before}) {
  const basis = rows.filter(r => r.day >= day);
  if (!basis.length) return null;
  const out = solarByTariff(basis, periods, {cost, solarShare});
  const days = Math.round((basis[0].day - day) / DAY);
  out.first = basis[0].day; out.last = basis.at(-1).day; out.days = basis.length;
  out.kBefore = 0; out.vBefore = 0;
  if (before > 0 && days > 0 && out.pv > 0) {
    const used = out.kUsed / out.pv, perDay = before / days;
    for (let d = day; d < basis[0].day; d += DAY) {
      const p = tariffOn(periods, d), v = perDay * (used * p.imp + (1 - used) * p.exp), slot = out.byPeriod[periods.indexOf(p)];
      out.vBefore += v; slot.net += v; slot.days++;
    }
    out.kBefore = before;
  }
  return settle(out, cost);
}
function settle(out, cost) {
  out.cost = cost;
  if (out.vBefore) out.net += out.vBefore;
  out.rem = Math.max(0, cost - out.net); out.pct = out.net / cost;
  return out;
}

/**
 * Battery: the original battery and modules added later share one meter, so from the upgrade's day on each gets
 * the part of the charge and discharge that matches its part of the capacity. share: the upgrade's part (0..1).
 */
export function splitBattery(rows, day, share) {
  const part = f => r => ({...r, charge: r.charge == null ? null : r.charge * f, discharge: r.discharge == null ? null : r.discharge * f});
  return {initial: rows.map(r => r.day < day ? r : part(1 - share)(r)), upgrade: rows.filter(r => r.day >= day).map(part(share))};
}

/** Both systems together: every total and the daily rate is the sum of the two. */
export function combineSystems(list) {
  const sum = key => total(list.map(s => s[key]));
  const out = {first: Math.min(...list.map(s => s.first)), last: Math.max(...list.map(s => s.last)), days: Math.max(...list.map(s => s.days)), fullYear: list.every(s => s.fullYear),
    byPeriod: list[0].byPeriod.map((_, i) => ({net: total(list.map(s => s.byPeriod[i].net)), days: Math.max(...list.map(s => s.byPeriod[i].days))}))};
  for (const key of ['pv', 'kUsed', 'kExp', 'kSto', 'vUsed', 'vExp', 'vSto', 'kBefore', 'vBefore', 'net', 'rate', 'cost']) out[key] = sum(key);
  out.rem = Math.max(0, out.cost - out.net); out.pct = out.net / out.cost;
  return out;
}

/**
 * Energy an array made that is not in the records: its lifetime counter minus everything recorded.
 * null when the counter is missing, or resets (a daily counter reads less than what was recorded).
 */
export function unrecorded(array, states, series) {
  const factor = {Wh: 0.001, kWh: 1, MWh: 1000}, ids = array.energy || [];
  const values = ids.map(id => { const s = states?.[id], f = factor[s?.attributes?.unit_of_measurement], v = parseFloat(s?.state); return f && Number.isFinite(v) ? v * f : null; });
  if (!values.length || values.some(v => v == null) || !series?.size) return null;
  const rest = total(values) - total([...series.values()]);
  return rest >= -1 ? Math.max(0, rest) : null;
}
