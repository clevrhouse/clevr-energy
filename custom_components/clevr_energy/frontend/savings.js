// Savings: what solar and the battery saved in a month or a year, next to the same days a year earlier.
// Money uses the same rules as Payback, day by day, so both screens always agree.
import { DAY, wallClock, tariffPeriods, tariffOn, solarSplit, currencyCode } from './data.js';
import { arrayHistory } from './solar-systems.js';
import { MON, MONF, nf, fdw } from './sky.js';

const month = (y, m) => Date.UTC(y, m, 1);
const LAST = '#64748B';
/** The same calendar day a year earlier; null for 29 February. */
export function yearBefore(day) {
  const d = new Date(day), t = Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate());
  return new Date(t).getUTCMonth() === d.getUTCMonth() ? t : null;
}

/** One entry per recorded day: energy in kWh and, when tariffs are complete, money. Missing readings stay null. */
export function savingsDays({solar, battery, grid, arrays, meterIds, has, periods, solarShare, dischargeShare}) {
  const days = new Map(), at = day => { if (!days.has(day)) days.set(day, {day, arr: {}}); return days.get(day); };
  const parts = r => { const v = arrays.map(a => r[a.id]); return v.length && v.every(x => x != null) ? v.reduce((a, b) => a + b, 0) : null; };
  for (const r of solar) at(r.day).pv = r.pv ?? parts(r);
  for (const r of battery) Object.assign(at(r.day), {charge: r.charge, discharge: r.discharge});
  for (const r of grid) Object.assign(at(r.day), {imp: r.import, exp: r.export});
  const history = arrayHistory(solar, arrays, meterIds);
  for (const a of arrays) for (const [day, v] of history.get(a.id)) at(day).arr[a.id] = v;
  for (const d of days.values()) {
    // A meter that is not installed counts as zero; one that is installed but silent makes the day unknown.
    const val = (key, on) => d[key] ?? (on ? null : 0);
    const pv = val('pv', has.pv), imp = val('imp', has.imp), exp = val('exp', has.exp);
    const charge = d.charge ?? 0, discharge = d.discharge ?? 0;   // no reading: before the battery was there
    d.pv = has.pv ? d.pv ?? null : null; d.imp ??= null; d.exp ??= null;
    d.home = [pv, imp, exp].includes(null) ? null : Math.max(0, pv + discharge + imp - charge - exp);
    d.saved = d.direct = d.viaBattery = d.exported = null;
    if (!periods || pv == null || (!has.pv && d.charge == null && d.discharge == null)) continue;
    const p = tariffOn(periods, d.day), x = solarSplit({pv, export: d.exp, charge}, solarShare);
    d.direct = x.used * p.imp;
    d.exported = x.exported * p.exp;
    d.viaBattery = x.stored * p.exp + discharge * dischargeShare * p.imp - charge * solarShare * p.exp - charge * (1 - solarShare) * p.gridPrice;
    d.saved = d.direct + d.exported + d.viaBattery;
  }
  return days;
}

const total = (list, get) => { let sum = 0, n = 0; for (const d of list) { const v = d && get(d); if (v != null) { sum += v; n++; } } return n ? {sum, n} : null; };
/** A value now and a year earlier, over the days that have it in both years. */
export function compare(days, range, get) {
  let now = 0, before = 0, n = 0;
  for (const day of range) {
    const past = yearBefore(day), a = days.get(day), b = past == null ? null : days.get(past);
    const x = a && get(a), y = b && get(b);
    if (x == null || y == null) continue;
    now += x; before += y; n++;
  }
  return n ? {now, before, n, change: before > 0 ? now / before - 1 : null} : null;
}
/** An array that lost clearly more than the others against last year, over at least minDays. */
export function laggingArray(list, minDays) {
  const known = list.filter(a => a.cmp && a.cmp.n >= minDays && a.cmp.before >= 20);
  if (known.length < 2) return null;
  const sum = (l, k) => l.reduce((s, a) => s + a.cmp[k], 0);
  const scored = known.map(a => { const rest = known.filter(b => b !== a); return {a, own: a.cmp.now / a.cmp.before, others: sum(rest, 'now') / sum(rest, 'before')}; })
    .filter(s => s.others > 0 && s.own < 0.9 && s.own < s.others * 0.8).sort((x, y) => x.own / x.others - y.own / y.others);
  return scored[0] || null;
}

export function savingsView() {
  const st = this.state, today = this.clock.day, currency = currencyCode(st, this.hass), arrays = this.arrays, g = this.groups;
  const {periods, problems} = tariffPeriods(st.tariffs), priced = !problems.length;
  const local = rows => (rows || []).map(r => ({...r, day: wallClock(r.at, this.zone).day}));
  const has = {pv: !!g.pv?.length || arrays.some(a => a.energy.length), imp: !!g.import?.length, exp: !!g.export?.length};
  const days = this.memo('savingsDays', [this.solarDaily, this.daily, this.gridDaily, arrays, st.tariffs, st.sShare, st.dShare, this.zone], () =>
    savingsDays({solar: local(this.solarDaily), battery: local(this.daily), grid: local(this.gridDaily), arrays, meterIds: g.pv || [], has,
      periods: priced ? periods : null, solarShare: st.sShare / 100, dischargeShare: st.dShare / 100}));
  const known = [...days.values()].filter(d => d.day < today && (d.pv != null || d.imp != null || d.discharge != null)).map(d => d.day);
  if (!known.length || !this.recordsReady) return {empty: true, loading: !this.recordsReady};
  const first = known.reduce((a, b) => Math.min(a, b));

  // Only completed days count, so a period in progress is compared with the same days of last year.
  const yearly = st.svPeriod === 'year', last = new Date(today - DAY);
  const newest = yearly ? month(last.getUTCFullYear(), 0) : month(last.getUTCFullYear(), last.getUTCMonth());
  const f = new Date(first), oldest = yearly ? month(f.getUTCFullYear(), 0) : month(f.getUTCFullYear(), f.getUTCMonth());
  const snap = t => { const d = new Date(t); return yearly ? month(d.getUTCFullYear(), 0) : month(d.getUTCFullYear(), d.getUTCMonth()); };
  const from = Math.max(oldest, Math.min(newest, snap(st.svAt ?? newest)));
  const d0 = new Date(from), y = d0.getUTCFullYear(), m = d0.getUTCMonth();
  const to = yearly ? month(y + 1, 0) : month(y, m + 1), stop = Math.min(to, today);
  const range = []; for (let t = from; t < stop; t += DAY) range.push(t);
  const move = n => yearly ? month(y + n, 0) : month(y, m + n);
  const go = (n, ok) => () => { if (ok) this.setState({svAt: move(n), svHov: null}); };

  const sumNow = get => total(range.map(t => days.get(t)), get);
  const money = v => `${nf(v, Math.abs(v) < 100 ? 1 : 0)} ${currency}`.trim(), energy = v => `${nf(v, v < 100 ? 1 : 0)} kWh`;
  const metrics = [
    ...priced ? [{key: 'saved', label: 'Saved', get: d => d.saved, fmt: money, good: 1, col: '#4ADE80'}] : [],
    ...has.pv ? [{key: 'pv', label: 'Solar produced', get: d => d.pv, fmt: energy, good: 1, col: '#F5B82E'}] : [],
    ...arrays.length > 1 ? arrays.map(a => ({key: a.place, label: a.name, get: d => d.arr[a.id], fmt: energy, good: 1, col: a.col, sub: true, array: a})) : [],
    {key: 'home', label: 'Home use', get: d => d.home, fmt: energy, good: 0, col: '#A78BFA'},
    ...has.imp ? [{key: 'imp', label: 'Imported', get: d => d.imp, fmt: energy, good: -1, col: '#4C9AFF'}] : [],
    ...has.exp ? [{key: 'exp', label: 'Exported', get: d => d.exp, fmt: energy, good: 1, col: '#38BDF8'}] : [],
  ].filter(x => sumNow(x.get));
  const metric = metrics.find(x => x.key === st.svMetric) || metrics[0];
  const change = (c, good) => c == null ? null : {text: Math.abs(c) < 0.005 ? '0%' : `${c > 0 ? '+' : '\u2212'}${nf(Math.abs(c) * 100, 0)}%`,
    tone: !good || Math.abs(c) < 0.005 ? '' : c * good > 0 ? 'up' : 'down'};
  const rows = metrics.map(x => {
    const cmp = compare(days, range, x.get), all = sumNow(x.get);
    return {...x, cmp, on: x === metric, now: x.fmt(cmp ? cmp.now : all.sum), before: cmp ? x.fmt(cmp.before) : '—', change: change(cmp?.change, x.good),
      go: () => this.setState({svMetric: x.key, svHov: null})};
  });
  const pair = compare(days, range, d => d.home != null && d.imp != null ? 1 : null);
  if (has.imp && has.pv && pair) {
    const both = get => compare(days, range, d => d.home != null && d.imp != null ? get(d) : null), home = both(d => d.home), imp = both(d => d.imp);
    const share = k => home[k] > 0 ? Math.max(0, 1 - imp[k] / home[k]) * 100 : null, a = share('now'), b = share('before');
    if (a != null && b != null) { const diff = Math.round(a) - Math.round(b); rows.push({key: 'self', label: 'Self-sufficiency', now: nf(a, 0) + '%', before: nf(b, 0) + '%', still: true,
      change: {text: `${diff > 0 ? '+' : diff < 0 ? '\u2212' : ''}${Math.abs(diff)} pts`, tone: diff > 0 ? 'up' : diff < 0 ? 'down' : ''}}); }
  }

  // The chart: days of the month or months of the year, last year's bar beside this year's.
  const dayList = (a, b) => { const out = []; for (let t = a; t < b; t += DAY) out.push(t); return out; };
  const past = list => list.map(yearBefore).filter(t => t != null).map(t => days.get(t));
  const buckets = yearly ? MON.map((name, i) => {
    const a = month(y, i), b = month(y, i + 1), list = dayList(a, Math.min(b, Math.max(a, stop))), partial = list.length && stop < b;
    return {label: name, name: `${MONF[i]}${partial ? ` (to ${new Date(stop - DAY).getUTCDate()} ${name})` : ''}`, now: total(list.map(t => days.get(t)), metric.get),
      before: total(past(list.length ? list : dayList(a, b)), metric.get), open: list.length ? () => this.setState({svPeriod: 'month', svAt: a, svHov: null}) : null};
  }) : dayList(from, to).map((t, i) => ({label: i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : '', name: fdw(t), now: t < stop ? total([days.get(t)], metric.get) : null, before: total(past([t]), metric.get)}));
  const max = Math.max(...buckets.flatMap(b => [b.now?.sum ?? 0, b.before?.sum ?? 0]), 1e-9), h = v => v ? Math.max(1.5, Math.max(0, v.sum) / max * 100) : 0;
  const bars = buckets.map((b, i) => ({label: b.label, now: h(b.now), before: h(b.before), on: st.svHov === i,
    title: `${b.name}: ${b.now ? metric.fmt(b.now.sum) : 'no record'}, ${y - 1}: ${b.before ? metric.fmt(b.before.sum) : 'no record'}`,
    enter: () => { if (this.state.svHov !== i) this.setState({svHov: i}); }, go: b.open || (() => this.setState({svHov: i}))}));
  const best = buckets.reduce((a, b, i) => b.now && (a < 0 || b.now.sum > buckets[a].now.sum) ? i : a, -1);
  const shown = buckets[st.svHov] || null, pick = shown || buckets[best];
  const read = pick ? {name: shown ? pick.name : `Highest: ${pick.name}`, now: pick.now ? metric.fmt(pick.now.sum) : 'no record', before: pick.before ? metric.fmt(pick.before.sum) : 'no record'} : null;

  const saved = priced ? sumNow(d => d.saved) : null, savedCmp = priced ? compare(days, range, d => d.saved) : null;
  const piece = (label, key, col, note) => { const v = sumNow(d => d[key])?.sum ?? 0; return {label, col, note, value: money(v), w: saved.sum > 0 ? Math.max(0, v / saved.sum * 100) : 0}; };
  const main = compare(days, range, priced ? d => d.saved : has.pv ? d => d.pv : d => d.home);
  // In the low winter sun, clouds alone shift output between a roof and a wall, so a single month is only judged
  // from April to September, and a year once it holds 120 days. Every array is measured on the same days.
  const judged = yearly || (m >= 3 && m <= 8), all = d => arrays.every(a => d.arr[a.id] != null);
  const lag = judged ? laggingArray(metrics.filter(x => x.array).map(x => ({name: x.label, cmp: compare(days, range, d => all(d) ? x.get(d) : null)})), yearly ? 120 : 14) : null;
  const others = metrics.filter(x => x.array).length > 2 ? 'arrays' : 'array';
  const pct = v => `${nf(Math.abs(v - 1) * 100, 0)}% ${v < 1 ? 'less' : 'more'}`;
  const partial = stop < to, till = new Date(stop - DAY);
  return {
    title: yearly ? String(y) : `${MONF[m]} ${y}`, year: y, lastYear: y - 1, yearly,
    span: partial ? (yearly ? `1 January to ${till.getUTCDate()} ${MONF[till.getUTCMonth()]}` : range.length > 1 ? `1 to ${till.getUTCDate()} ${MONF[m]}` : `1 ${MONF[m]}`) + ', completed days' : '',
    chips: [['month', 'Month'], ['year', 'Year']].map(([k, label]) => ({label, on: (yearly ? 'year' : 'month') === k, go: () => this.setState({svPeriod: k, svAt: from === newest ? null : k === 'year' ? from : Math.min(month(y, 11), stop - DAY), svHov: null})})),
    canPrev: from > oldest, canNext: from < newest, prev: go(-1, from > oldest), next: go(1, from < newest),
    priced, openPayback: () => this.setState({drawer: 'payback'}),
    saved: saved && {value: nf(saved.sum, Math.abs(saved.sum) < 100 ? 1 : 0), currency, change: change(savedCmp?.change, 1),
      // Days missing from either year are left out of the comparison, so then it states both of its own sums.
      versus: !savedCmp ? '' : savedCmp.n < saved.n ? `On the ${savedCmp.n} days both years have on record: ${money(savedCmp.now)}, against ${money(savedCmp.before)} in ${y - 1}`
        : `${money(Math.abs(savedCmp.now - savedCmp.before))} ${savedCmp.now >= savedCmp.before ? 'more' : 'less'} than on the same days in ${y - 1} (${money(savedCmp.before)})`},
    pieces: saved ? [...has.pv ? [piece('Used directly', 'direct', '#F5B82E', 'Solar used in the home as it was made, at the import price')] : [],
      ...g.discharge?.length ? [piece('Through the battery', 'viaBattery', '#34C77B', 'Battery energy used in the home at the import price, minus any grid charging')] : [],
      ...has.exp ? [piece('Exported', 'exported', '#4C9AFF', 'Solar sent to the grid, at the export credit')] : []] : [],
    rows, hasBefore: rows.some(r => r.cmp), bars, read, metric: {label: metric.label, col: metric.col}, lastCol: LAST, leave: () => { if (this.state.svHov != null) this.setState({svHov: null}); },
    note: !main ? `There are no records from ${yearly ? y - 1 : `${MONF[m]} ${y - 1}`} to compare with.`
      : main.n < range.length ? `Compared on the ${main.n} of ${range.length} days that are on record in both years.` : '',
    lag: lag && `${lag.a.name} made ${pct(lag.own)} than on the same days last year, while the other ${others} ${Math.abs(lag.others - 1) < 0.02 ? 'stayed level' : `made ${pct(lag.others)}`}. Dirt, shade or a fault can cause that.`,
  };
}
export function renderSavings(v, bind, escape) {
  const e = escape;
  if (v.empty) return `<p class="detail-note">${v.loading ? 'Loading your energy records…' : 'No completed days are on record yet. Set up grid, solar and battery in the Energy dashboard; figures appear here after the first full day.'}</p>`;
  const delta = c => c ? `<em class="sv-delta ${c.tone}">${e(c.text)}</em>` : '';
  let html = `<div class="sv-bar"><div class="sv-chips" role="group" aria-label="Period">${v.chips.map(c => `<button class="${c.on ? 'on' : ''}" aria-pressed="${c.on}" ${bind('onclick', c.go)}>${e(c.label)}</button>`).join('')}</div></div>`;
  html += `<div class="sv-nav"><button ${bind('onclick', v.prev)} ${v.canPrev ? '' : 'disabled'} aria-label="Previous ${v.yearly ? 'year' : 'month'}">‹</button><div><h3>${e(v.title)}</h3>${v.span ? `<span>${e(v.span)}</span>` : ''}</div><button ${bind('onclick', v.next)} ${v.canNext ? '' : 'disabled'} aria-label="Next ${v.yearly ? 'year' : 'month'}">›</button></div>`;
  if (v.saved) {
    html += `<section class="sv-card"><div class="sv-total"><b>${e(v.saved.value)}</b><span>${e(v.saved.currency)} saved</span>${delta(v.saved.change)}</div>`;
    if (v.saved.versus) html += `<p class="sv-vs">${e(v.saved.versus)}</p>`;
    html += `<div class="sv-stack">${v.pieces.map(p => `<i style="width:${p.w}%;background:${p.col}"></i>`).join('')}</div><dl class="sv-pieces">${v.pieces.map(p => `<div title="${e(p.note)}"><dt><i style="background:${p.col}"></i>${e(p.label)}</dt><dd>${e(p.value)}</dd></div>`).join('')}</dl></section>`;
  } else html += `<section class="sv-card sv-prices"><p>Enter your electricity prices to see what you saved.</p><button ${bind('onclick', v.openPayback)}>Enter prices</button></section>`;
  if (v.lag) html += `<p class="sv-lag">${e(v.lag)}</p>`;
  html += `<div class="sv-chart-head"><h4>${e(v.metric.label)} ${v.yearly ? 'by month' : 'by day'}</h4><span><i style="background:${v.metric.col}"></i>${e(v.year)}</span><span><i style="background:${v.lastCol}"></i>${e(v.lastYear)}</span></div>`;
  html += `<p class="sv-read">${v.read ? `<span>${e(v.read.name)}</span> <b>${e(v.read.now)}</b> <span>${e(v.lastYear)}: ${e(v.read.before)}</span>` : 'No records'}</p>`;
  html += `<div class="sv-chart${v.yearly ? ' year' : ''}" ${bind('onmouseleave', v.leave)}>${v.bars.map(b => `<button class="${b.on ? 'on' : ''}" aria-label="${e(b.title)}" ${bind('onmouseenter', b.enter)} ${bind('onclick', b.go)}><span class="sv-pair"><i style="height:${b.now}%;background:${v.metric.col}"></i><i style="height:${b.before}%;background:${v.lastCol}"></i></span><small>${e(b.label)}</small></button>`).join('')}</div>`;
  html += `<table class="sv-table"><thead><tr><th></th><th>${e(v.year)}</th><th>${e(v.lastYear)}</th><th>Change</th></tr></thead><tbody>${v.rows.map(r =>
    `<tr class="${r.on ? 'on' : ''}${r.sub ? ' sub' : ''}"><th scope="row">${r.still ? `<span>${e(r.label)}</span>` : `<button aria-pressed="${!!r.on}" title="Show in the chart" ${bind('onclick', r.go)}><i style="background:${r.col}"></i>${e(r.label)}</button>`}</th><td>${e(r.now)}</td><td>${e(r.before)}</td><td>${r.change ? delta(r.change) : '—'}</td></tr>`).join('')}</tbody></table>`;
  if (v.note) html += `<p class="sv-note">${e(v.note)}</p>`;
  html += `<p class="sv-note">Savings are compared with having neither solar nor a battery, at the Payback tariff of each day. Today is added once the day is complete.</p>`;
  return html;
}
