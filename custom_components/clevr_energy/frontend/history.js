import { DAY, HOUR, localInstant, wallClock, sumRecorded, number, tariffPeriods, paybackByTariff, currencyCode } from './data.js';
import { arrayHistory, splitSystems, valueSystem, combineSystems, unrecorded, splitBattery } from './solar-systems.js';
import { MON, MONF, hhmm, nf, iso, fd, fdw, parseD } from './sky.js';

const serial = (year, month=0, day=1) => Date.UTC(year,month,day);
export function rangeFor(state, today) {
  const period = state.period;
  const selected = Math.min(state.selected ?? today,today);
  const d = new Date(selected), y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (period === 'day') return [selected, selected+DAY, 'hour', fdw(selected)];
  if (period === 'month') return [serial(y,m),serial(y,m+1),'day',`${MONF[m]} ${y}`];
  if (period === 'year') return [serial(y),serial(y+1),'month',String(y)];
  if (period === 'all') return [serial(2000),today+DAY,'year','All years'];
  const from = parseD(state.cFrom) ?? today, to = parseD(state.cTo) ?? today;
  return [from,to+DAY,to-from < 62*DAY ? 'day':'month','Custom range'];
}
function annotate(row, zone) { return {...row, day: wallClock(row.at,zone).day}; }
function dayKey(day, unit) {
  const d = new Date(day);
  if(unit === 'year') return serial(d.getUTCFullYear());
  if(unit === 'month') return serial(d.getUTCFullYear(),d.getUTCMonth());
  return day;
}
export function historyView() {
  const st = this.state, today = this.clock.day, zone = this.zone;
  const daily = this.daily.map(row => annotate(row, zone));
  const valid = daily.filter(row => row.charge != null || row.discharge != null);
  const first = valid[0]?.day, last = valid.at(-1)?.day;
  const [from,to,unit,title] = rangeFor(st,today);
  const start = st.period === 'custom' && first != null ? Math.max(first,from) : from;
  const stop = st.period === 'custom' && last != null ? Math.min(last+DAY,to) : to;
  const record = (at, minute, rows, end) => {
    const n = new Date(at), m = n.getUTCMonth(), y = n.getUTCFullYear();
    const drill = period => () => this.setState({period,selected:at,hov:null});
    const c = sumRecorded(rows,'charge'), x = sumRecorded(rows,'discharge');
    const seen = rows.filter(r => r.charge != null || r.discharge != null);
    const expected = unit === 'hour' ? 1 : Math.round((end-at)/DAY);
    const partial = seen.length < expected || seen.some(r => r.charge == null || r.discharge == null) || (seen.length && seen.some(r => r.day === today));
    const has = c != null || x != null;
    if(unit === 'hour') return {c,x,partial,lbl:minute % 180 === 0 ? hhmm(minute).slice(0,2):'',name:hhmm(minute),drill:null};
    if(unit === 'day') return {c,x,partial,lbl:n.getUTCDate() % 5 === 0 || n.getUTCDate() === 1 ? String(n.getUTCDate()):'',name:fdw(at),drill:has ? drill('day'):null};
    if(unit === 'month') return {c,x,partial,lbl:MON[m],name:`${MONF[m]} ${y}${partial && has ? ' · partial':''}`,drill:has ? drill('month'):null};
    return {c,x,partial,lbl:`${y}${partial && has ? '*' : ''}`,name:`${y}${partial && has ? ' · partial':''}`,drill:has ? drill('year'):null};
  };
  const B = [];
  if (unit === 'hour' && Number.isFinite(start)) {
    const hours = this.historyHours.get(start) || [];
    const hoursByTime = new Map(hours.map(r => [r.at,{...r,day:start}]));
    const end = localInstant(stop,0,zone);
    for (let t=localInstant(start,0,zone); t<end; t+=HOUR) {
      const minute = wallClock(t,zone).minute;
      if (hoursByTime.has(t)) B.push(record(start,minute,[hoursByTime.get(t)],start+DAY));
      else B.push(record(start,minute,[],start+DAY));
    }
  } else if (start < stop && (unit !== 'year' || first != null)) {
    const actualStart = unit === 'year' ? dayKey(first,unit) : dayKey(start,unit);
    const lastBucket = unit === 'year' ? dayKey(last,unit) : dayKey(stop-DAY,unit);
    let rows = daily.filter(r => r.day >= start && r.day < stop);
    const grouped = new Map();
    for (const row of rows) {
      const key = dayKey(row.day,unit);
      if (!grouped.has(key)) grouped.set(key,[]);
      grouped.get(key).push(row);
    }
    for (let t=actualStart; t<=lastBucket;) {
      const d = new Date(t);
      const end = unit === 'year' ? serial(d.getUTCFullYear()+1) : unit === 'month' ? serial(d.getUTCFullYear(),d.getUTCMonth()+1) : t+DAY;
      B.push(record(t,0,grouped.get(t)||[],end));
      t=end;
    }
  }
  const charge = sumRecorded(B,'c'), discharge = sumRecorded(B,'x');
  const shown = valid.filter(r => r.day>=start && r.day<stop);
  const recorded = charge != null || discharge != null;
  const partial = B.some(b => b.partial);
  const range = shown.length ? `${fd(shown[0].day)} – ${fd(shown.at(-1).day)}` : (start < stop ? `${fd(start)} – ${fd(stop-DAY)}` : 'Select dates within the recorded range');
  const error = this.historyError || (unit === 'hour' && this.dayError);
  const loading = this.historyLoading || (unit === 'hour' && this.dayLoading);
  return {B,title,range,unit,tot:[charge,discharge],recorded,partial,
    note:error || (loading ? 'Loading statistics…' : !recorded ? 'No data recorded in this period' : partial ? 'Partial coverage · recorded totals only' : 'Recorded Home Assistant statistics'),
    first: first == null ? '' : iso(first), last: last == null ? iso(today) : iso(last),
    hasNav:['day','month','year'].includes(st.period), canPrev: first != null && from>first, canNext: to<=today};
}
export function stepPeriod(state, today, direction) {
  const d = new Date(state.selected ?? today), y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (state.period === 'day') return d.valueOf()+direction*DAY;
  if (state.period === 'month') return serial(y,m+direction);
  return serial(y+direction);
}
export function paybackView() {
  const st = this.state;
  const {periods, problems} = tariffPeriods(st.tariffs);
  const currency = currencyCode(st,this.hass);
  const battery = batteryPayback.call(this, periods, problems, currency);
  return {...battery, solar: solarPayback.call(this, periods, problems, currency)};
}
/** Break-even date from the remaining cost and the projected daily saving. */
function breakEven(out, last, currency) {
  if (out.rem === 0) return {...out,be:'Reached',beSub:'Cost fully recovered'};
  if (out.rate <= 0) return {...out,be:'Not reached',beSub:'Savings are not positive at current tariffs'};
  const until = out.rem/out.rate, date = new Date(last+until*DAY);
  return {...out,be:Number.isFinite(+date) ? `${MON[date.getUTCMonth()]} ${date.getUTCFullYear()}` : 'Beyond range',
    beSub:`~${nf(until/365.25,1)} years at ${nf(out.rate*365.25,0)} ${currency}/yr, at current tariffs`};
}
function batteryPayback(periods, problems, currency) {
  const st = this.state;
  const data = this.daily.map(row => annotate(row,this.zone)).filter(row => row.charge != null || row.discharge != null);
  const first = data[0]?.day, last = data.at(-1)?.day, comm = parseD(st.pComm);
  const cost = number(st.pCost);
  const missing = [];
  if (!(cost > 0)) missing.push('a positive installed cost');
  if (comm == null) missing.push('commissioning date');
  const canUpgrade = !missing.length;
  missing.push(...problems);
  // Modules added later: their own cost and date, and a part of the savings by capacity.
  const up = st.batUp, upCost = number(up?.cost), upComm = parseD(up?.comm), add = number(up?.add), size = number(up?.total), upMissing = [];
  if (up) {
    if (!(upCost > 0)) upMissing.push('its cost');
    if (upComm == null) upMissing.push('its commissioning date');
    else if (comm != null && upComm <= comm) upMissing.push('a date after the initial battery');
    if (!(add > 0)) upMissing.push('the capacity it added');
    if (!(size > 0)) upMissing.push('the total capacity now');
    else if (add >= size) upMissing.push('a total capacity larger than what it added');
  }
  const basis = data.filter(row => comm == null || row.day >= comm);
  const ch = sumRecorded(basis,'charge'), dis = sumRecorded(basis,'discharge');
  const basisNote = basis.length ? `${fd(basis[0].day)} – ${fd(last)} · recorded energy` : 'no matched Recorder statistics';
  let warn = '';
  if (comm != null && comm < first) warn = `Coverage starts on ${fd(first)}. Earlier savings are excluded.`;
  if (comm != null && comm > last) warn = 'Commissioning is after the latest recorded data.';
  if (!warn && basis.some(row => row.charge == null || row.discharge == null)) warn = 'Some periods are missing a counter. Savings use only the available energy totals.';
  if (!warn && basis.length && basis.length < (last-basis[0].day)/DAY+1) warn = 'Some days have no recorded energy. The projection includes those gaps in the elapsed time.';
  const ready = !missing.length && ch != null && dis != null && basis.length > 0;
  const out = { missing, ch, dis, basisNote, warn, ready, periods, upMissing, canUpgrade, split: false, initial: {}, upgrade: {} };
  if (!ready) return out;
  // Each recorded day is valued at the tariff in force on that day.
  const value = (rows, price) => paybackByTariff(rows,periods,{cost:price,solarShare:st.sShare/100,dischargeShare:st.dShare/100});
  if (up && canUpgrade && !upMissing.length) {
    const share = add/size, parts = splitBattery(basis,upComm,share);
    if (!parts.upgrade.length) out.waiting = true;
    else {
      const one = value(parts.initial,cost), two = value(parts.upgrade,upCost);
      const used = rows => sumRecorded(rows,'discharge') ?? 0;
      Object.assign(out, value(basis,cost+upCost), {split: true, share, rate: one.rate+two.rate,
        initial: {...breakEven(one,last,currency), ready: true, made: used(parts.initial)}, upgrade: {...breakEven(two,last,currency), ready: true, made: used(parts.upgrade)}});
      return breakEven(out,last,currency);
    }
  }
  Object.assign(out, value(basis,cost));
  return breakEven(out,last,currency);
}
/** Solar production per day: the solar meters, or the PV arrays' own energy sensors when no solar meter is set. */
function solarRows() {
  const ids = this.arrays.map(a => a.id), charge = new Map();
  for (const row of this.daily) if (row.charge != null) charge.set(wallClock(row.at,this.zone).day,row.charge);
  return (this.solarDaily || []).map(row => {
    const parts = ids.map(id => row[id]);
    const pv = row.pv ?? (parts.length && parts.every(v => v != null) ? parts.reduce((a,b) => a+b,0) : null);
    const day = wallClock(row.at,this.zone).day;
    return {day, pv, export: row.export, charge: charge.get(day) ?? null, meters: row.meters, ...Object.fromEntries(ids.map((id,i) => [id,parts[i]]))};
  }).filter(row => row.pv != null);
}
/** The initial solar system and, when one is set up, its later upgrade; each tracked on its own. */
function solarPayback(periods, problems, currency) {
  const st = this.state, arrays = this.arrays, up = st.solUp;
  const data = solarRows.call(this);
  const first = data[0]?.day, last = data.at(-1)?.day, comm = parseD(st.solComm), cost = number(st.solCost);
  const missing = [];
  if (!(cost > 0)) missing.push('a positive installed cost');
  if (comm == null) missing.push('commissioning date');
  const canUpgrade = !missing.length;
  missing.push(...problems);

  // The upgrade: which arrays it added, or its share of production when the arrays cannot tell.
  const upComm = parseD(up?.comm), upCost = number(up?.cost), byArray = arrays.length > 1;
  const upIds = up ? arrays.filter(a => (up.arrays || []).includes(a.place)).map(a => a.id) : [];
  const upShare = number(up?.share), upMissing = [];
  if (up) {
    if (!(upCost > 0)) upMissing.push('its cost');
    if (upComm == null) upMissing.push('its commissioning date');
    else if (comm != null && upComm <= comm) upMissing.push('a date after the initial system');
    if (byArray && !upIds.length) upMissing.push('the PV arrays it added');
    if (byArray && upIds.length === arrays.length) upMissing.push('at least one PV array left for the initial system');
    if (!byArray && !(upShare > 0 && upShare < 100)) upMissing.push('its share of production');
  }
  let split = canUpgrade && !!up && !upMissing.length;

  const history = arrayHistory(data, arrays, this.groups.pv || []);
  let rows = split ? splitSystems(data, arrays, history, byArray ? {day: upComm, ids: upIds} : {day: upComm, share: upShare/100}) : {initial: data, upgrade: [], estimated: 0};
  // Nothing recorded yet that tells the two apart: everything counts for the initial system until there is.
  const waiting = split && !rows.upgrade.length;
  if (waiting) { split = false; rows = {initial: data, upgrade: [], estimated: 0}; }
  // What the inverters' lifetime counters say was made before the records; a typed value replaces it.
  const counter = list => { const v = list.map(a => unrecorded(a,this.hass?.states,history.get(a.id))); return v.length && v.every(x => x != null) ? v.reduce((a,b) => a+b,0) : null; };
  const autoFirst = !split || byArray ? counter(arrays.filter(a => !split || !upIds.includes(a.id))) : first <= upComm ? counter(arrays) : null;
  const autoUp = split && byArray ? counter(arrays.filter(a => upIds.includes(a.id))) : null;
  const before = (typed, auto) => typed === '' || typed == null ? auto ?? 0 : Math.max(0, number(typed) ?? 0);
  const gap = day => day != null && first != null && day < first;

  const basis = data.filter(row => comm == null || row.day >= comm);
  const basisNote = basis.length ? `${fd(basis[0].day)} – ${fd(last)} · recorded energy` : 'no solar energy statistics found';
  const out = {missing, upMissing, waiting, canUpgrade, split, byArray, periods, basisNote, recordsFrom: first,
    initial: {gap: gap(comm), auto: autoFirst}, upgrade: {gap: split && gap(upComm), auto: autoUp}};
  const warn = [];
  if (comm != null && last != null && comm > last) warn.push('Commissioning is after the latest recorded data.');
  if (gap(comm) && !before(st.solPre,autoFirst)) warn.push(`Records start on ${fd(first)}. Earlier savings are not included.`);
  if (rows.estimated) warn.push(`${rows.estimated} ${rows.estimated === 1 ? 'day has' : 'days have'} no reading per array. They are divided by the average share of the other days.`);
  if (!this.groups.export?.length) warn.push('No grid export statistics: solar that was not stored is counted as used in the home.');
  if (basis.length && basis.length < (last-basis[0].day)/DAY+1) warn.push('Some days have no recorded solar energy. The projection includes those gaps in the elapsed time.');
  out.warn = warn.join(' ');
  if (missing.length || !basis.length) return {...out, ready: false};

  const solarShare = st.sShare/100;
  const one = valueSystem(rows.initial,periods,{cost,day:comm,solarShare,before:before(st.solPre,autoFirst)});
  const two = split ? valueSystem(rows.upgrade,periods,{cost:upCost,day:upComm,solarShare,before:before(up.pre,autoUp)}) : null;
  if (one) Object.assign(out.initial, breakEven(one,last,currency), {ready: true});
  if (two) Object.assign(out.upgrade, breakEven(two,last,currency), {ready: true});
  if (!one) return {...out, ready: false};
  return {...breakEven(two ? combineSystems([one,two]) : one,last,currency), ...out, ready: true};
}
