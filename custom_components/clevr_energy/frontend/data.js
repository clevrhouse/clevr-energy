export const DAY = 86400000;
export const HOUR = 3600000;
export const number = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const unique = values => [...new Set(values.filter(Boolean))];
const sum = values => values.length && values.every(value => value != null) ? values.reduce((a, b) => a + b, 0) : null;

function watts(states, id) {
  const entry = states[id];
  const value = number(entry?.state);
  if (value == null) return null;
  const factor = { W: 1, kW: 1000, MW: 1000000 }[entry.attributes?.unit_of_measurement];
  return factor ? value * factor : null;
}
// Solar shades for up to six PV arrays: the first two match Home Assistant's Energy dashboard
// (light for the AC-coupled inverter, deep amber for the MPPT).
export const PV_COLORS = ['#FFD45C', '#E8920C', '#FFF1A1', '#F6B93B', '#B8650A', '#FFC48A'];
export const PV_PLACES = ['roof', 'left', 'right', 'back', 'ground', 'fence'];
/**
 * The PV arrays to show, in order. Sky House sends them as config.arrays; a card configured by hand
 * may still use the older roof/wall keys (roof_source, solar_roof, roof_energy, and the same for wall).
 */
export function pvArrays(config) {
  const handMapped = ['solar_roof', 'solar_wall', 'roof_energy', 'wall_energy'].some(key => config[key]);
  let list = Array.isArray(config.arrays) && (config.arrays_configured || !handMapped) ? config.arrays : null;
  if (!list) {
    list = [];
    for (const [role, place] of [['roof', 'roof'], ['wall', 'left']]) {
      const source = config[`${role}_source`], override = config[`solar_${role}`];
      if (!source && !override) continue;
      list.push({name: role === 'roof' ? 'Roof' : 'Wall', place, label: source?.label || 'Solar',
        power: override ? [override] : source?.power ? [source.power] : source?.powers || [], power_complete: true,
        snapshot_field: override ? null : source?.snapshot_field || null,
        energy: config[`${role}_energy`] ? [config[`${role}_energy`]] : source?.energy || []});
    }
  }
  const seen = new Set();
  return list.filter(a => PV_PLACES.includes(a.place) && !seen.has(a.place) && seen.add(a.place)).slice(0, 6)
    .map((a, i) => ({...a, id: 'a' + i, i, col: PV_COLORS[i], energy: a.energy || [], power: a.power || []}));
}
function snapshot(states, id) {
  const entity = states[id];
  if (!entity || ['unknown','unavailable'].includes(entity.state)) return null;
  try {
    const raw = entity.attributes.snapshot;
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return value?.v === 1 && value.mq === 1 && value.ga != null && value.ga <= 90 && Number.isFinite(value.at) && Date.now() / 1000 - value.at <= 120 ? value : null;
  } catch { return null; }
}
function phases(values, mask) {
  if (!Number.isInteger(mask)) return null;
  if (!mask) return 0;
  return sum([0,1,2].filter(i => mask & (1 << i)).map(i => number(values?.[i])));
}
const ON = new Set(['on','1','true','connected','yes','grid']);
const OFF = new Set(['off','0','false','disconnected','no','not connected','240']);
/** Grid connection: Clevr Victron's snapshot field when present, else the optional sensor. null = unknown. */
function gridConnected(states, config, live) {
  if (live && (live.gc === 0 || live.gc === 1)) return live.gc === 1;
  const state = config.grid_connected ? String(states[config.grid_connected]?.state ?? '').toLowerCase() : '';
  if (ON.has(state)) return true;
  if (OFF.has(state)) return false;
  const value = Number(state);
  return state !== '' && Number.isFinite(value) ? value > 0 : null;
}
/** Per-phase grid and load power (W) from the snapshot; phases outside the masks are left out. */
function phaseRows(live, cfg) {
  if (!live) return [];
  const has = (mask, i) => mask == null || (mask >> i) & 1;
  return [0,1,2].map(i => ({
    name: `L${i+1}`,
    grid: has(cfg?.gm, i) ? number(live.g?.[i]) : null,
    loads: has(cfg?.am, i) || has(cfg?.cm, i) ? sum([has(cfg?.am, i) ? number(live.a?.[i]) ?? 0 : 0, has(cfg?.cm, i) ? number(live.c?.[i]) ?? 0 : 0]) : null,
  })).filter(row => row.grid != null || row.loads != null);
}
/** Usable capacity configured in Clevr Victron. It is a setting, so a stale snapshot still provides it. */
function configuredCapacity(states, config) {
  try {
    const raw = states[config.snapshot || 'sensor.clevr_victron_live_snapshot']?.attributes?.snapshot;
    const cap = number((typeof raw === 'string' ? JSON.parse(raw) : raw)?.cfg?.cap);
    return cap > 0 ? cap : null;
  } catch { return null; }
}
/** Why live values may be missing, read from the snapshot's own health fields. */
export function feedStatus(states, config) {
  const entity = states[config.snapshot || 'sensor.clevr_victron_live_snapshot'];
  if (!entity || ['unknown','unavailable'].includes(entity.state)) return {ok:false, text:'Waiting for the Clevr Victron live feed'};
  try {
    const raw = entity.attributes.snapshot;
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Number.isFinite(value?.at) || Date.now()/1000 - value.at > 120) return {ok:false, text:'Clevr Victron live feed is not updating'};
    if (value.mq !== 1) return {ok:false, text:'Home Assistant MQTT is disconnected'};
    if (value.ga == null) return {ok:false, text:'Waiting for the first GX message'};
    if (value.ga > 90) return {ok:false, text:`No GX data for ${value.ga < 3600 ? Math.round(value.ga/60) + ' min' : 'over an hour'}`};
    return {ok:true, text:''};
  } catch { return {ok:false, text:'Clevr Victron live feed is unreadable'}; }
}
export function readLive(states, config) {
  const snap = snapshot(states, config.snapshot || 'sensor.clevr_victron_live_snapshot');
  const live = snap?.L;
  const cfg = snap?.cfg;
  // All values come from one GX snapshot when it is fresh, so the flows balance.
  const snapshotPV = snap ? (number(snap.H?.mp) == null && !live?.ms && live?.pv == null
    ? (cfg?.pvn ? number(snap.H?.ap) : 0) : sum([cfg?.pvn ? number(snap.H?.ap) : 0, number(snap.H?.mp)])) : null;
  const registeredPv = sum((config.pv_power_sources || []).map(id => watts(states,id)));
  // Each array: the matching snapshot aggregate when it covers the array exactly, else its own sensors.
  const arrayPower = a => {
    const fromSnap = snap && a.snapshot_field ? number(snap.H?.[a.snapshot_field]) : null;
    if (fromSnap != null) return fromSnap;
    return a.power_complete === false ? null : sum(a.power.map(id => watts(states, id)));
  };
  const arrays = pvArrays(config);
  const pvA = arrays.map(arrayPower);
  const mappedPv = arrays.length && !config.pv_power_sources?.length ? sum(pvA) : null;
  const grid = config.grid_power ? watts(states, config.grid_power) : phases(live?.g, cfg?.gm);
  const bat = config.battery_power ? watts(states, config.battery_power) : number(live?.bp);
  const socEntity = config.battery_soc ? number(states[config.battery_soc]?.state) : null;
  return {
    pv: config.solar_power ? watts(states, config.solar_power) : snapshotPV ?? registeredPv ?? mappedPv,
    pvA,
    home: config.home_power ? watts(states, config.home_power) : sum([phases(live?.a, cfg?.am), phases(live?.c, cfg?.cm)]),
    grid: grid == null ? null : grid * (config.invert_grid ? -1 : 1),
    bat: bat == null ? null : bat * (config.invert_battery ? -1 : 1),
    soc: number(live?.soc) ?? (socEntity != null && socEntity >= 0 && socEntity <= 100 ? socEntity : null),
    // Usable capacity and ESS minimum SOC as configured in Clevr Victron (cfg.cap, L.mn).
    cap: configuredCapacity(states, config),
    reserve: number(live?.mn),
    gridUp: gridConnected(states, config, live),
    phases: phaseRows(live, cfg),
  };
}
/** Entity IDs whose changes can alter what the panel shows. */
export function watchedIds(config) {
  const ids = [config.snapshot || 'sensor.clevr_victron_live_snapshot', config.energy_snapshot || 'sensor.clevr_victron_energy_snapshot',
    config.sun || 'sun.sun', config.battery_soc, config.forecast_remaining, config.grid_connected,
    ...(config.pv_power_sources || []), ...(config.fronius_power_sources || []),
    ...pvArrays(config).flatMap(a => a.power),
    ...['solar_power','home_power','grid_power','battery_power','fronius_power'].map(key => config[key])];
  return [...new Set(ids.filter(id => typeof id === 'string'))];
}
export function energyIds(prefs, config, states) {
  const sources = prefs?.energy_sources || [];
  const collect = (type, fields) => unique(sources.filter(s => s.type === type).flatMap(s => fields.map(f => s[f])));
  const grid = (direction, legacy) => unique([...collect('grid', [direction]), ...sources.filter(s => s.type === 'grid').flatMap(s => (s[legacy] || []).map(x => x[direction]))]);
  const resolve = (role, override, configured) => {
    if (override) return [override];
    if (configured.length && !config.site_scoped_statistics) return configured;
    const discovered = config.discovered_statistics?.[role];
    if (discovered?.length || config.site_scoped_statistics) return discovered || [];
    return [];
  };
  return {
    charge: resolve('charge', config.battery_charge, collect('battery', ['stat_energy_to','stat_energy_from_grid','stat_energy_from_solar'])),
    discharge: resolve('discharge', config.battery_discharge, collect('battery', ['stat_energy_from','stat_energy_to_home','stat_energy_to_grid'])),
    pv: resolve('pv', null, collect('solar', ['stat_energy_from'])), home: config.site_scoped_statistics ? [] : collect('home', ['stat_energy_to']),
    import: resolve('import', config.grid_import, grid('stat_energy_from','flow_from')),
    export: resolve('export', config.grid_export, grid('stat_energy_to','flow_to')),
  };
}
const CONDITIONS = { sunny:'clear', 'clear-night':'clear', partlycloudy:'partly', cloudy:'cloudy', rainy:'rain', pouring:'rain', lightning:'rain', 'lightning-rainy':'rain', snowy:'snow', 'snowy-rainy':'snow', hail:'snow', fog:'fog', windy:'partly', 'windy-variant':'partly', exceptional:'cloudy' };
export function weatherEntity(states, config) {
  const preferred = [config.weather, config.weather_fallback, 'weather.pirateweather', 'weather.forecast_home'];
  const others = Object.keys(states).filter(id => id.startsWith('weather.')).sort();
  return [...preferred, ...others].find(id => id && CONDITIONS[states[id]?.state]) || null;
}
export function readWeather(states, config) {
  const id = weatherEntity(states, config);
  const entity = id ? states[id] : null;
  const cloud = number(entity?.attributes?.cloud_coverage);
  return { kind: entity ? CONDITIONS[entity.state] : 'clear', cloud: cloud == null ? null : Math.max(0, Math.min(100, cloud)), id,
    state: entity?.state ?? null, temp: number(entity?.attributes?.temperature), unit: entity?.attributes?.temperature_unit || '\u00B0C' };
}
const clocks = new Map();
export function wallClock(ms, zone) {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  }));
  const parts = Object.fromEntries(clocks.get(zone).formatToParts(ms).map(p => [p.type, Number(p.value)]));
  return { day: Date.UTC(parts.year, parts.month - 1, parts.day), minute: parts.hour * 60 + parts.minute };
}
export function localInstant(day, minute, zone) {
  const target = day + minute * 60000;
  let guess = target;
  for (let i=0; i<4; i++) {
    const observed = wallClock(guess,zone);
    const correction = target - observed.day - observed.minute * 60000;
    if (!correction) return guess;
    guess += correction;
  }
  return guess;
}
export async function statistics(hass, ids, start, end, period, types = ['change','sum']) {
  const list = unique(ids);
  if (end <= start || !list.length) return {};
  return hass.callWS({ type:'recorder/statistics_during_period', start_time:new Date(start).toISOString(),
    end_time:new Date(end).toISOString(), statistic_ids:list, period, units:{energy:'kWh'}, types });
}
export function readings(rows, groups) {
  const byTime = new Map();
  for (const [id, series] of Object.entries(rows)) {
    for (const entry of series) {
      if (!Number.isFinite(entry.start) || (number(entry.change) == null && number(entry.sum) == null)) continue;
      if (!byTime.has(entry.start)) byTime.set(entry.start, { at:entry.start, end:entry.end, meters:{} });
      byTime.get(entry.start).meters[id] = number(entry.change);
    }
  }
  return [...byTime.values()].sort((a,b) => a.at-b.at).map(row => Object.assign(row,
    Object.fromEntries(Object.entries(groups).map(([key, ids]) => [key, sum(ids.map(id => row.meters[id]))]))));
}
export function sumRecorded(rows, field) {
  return sum(rows.map(r => r[field]).filter(v => v != null));
}
export function estimateHour(row, hasExport, arrayCount = 0) {
  const {pv, charge, discharge, import: imported, export: exported} = row;
  if ([pv, charge, discharge, imported].some(v => v == null) || (hasExport && exported == null)) return null;
  const e = exported ?? 0;
  const home = Math.max(0, row.home ?? (pv + discharge + imported - charge - e));
  const s = Math.min(Math.max(0,pv), home);
  const b = Math.min(Math.max(0,discharge), home-s);
  // Solar used in the home, split by each array's share of the hour's production (s0, s1, ...);
  // k0, k1, ... are the energy each array produced.
  const parts = Array.from({length: arrayCount}, (_, i) => row['a' + i]);
  const produced = parts.reduce((t, v) => t + Math.max(0, v ?? 0), 0);
  const split = arrayCount > 1 && parts.every(v => v != null) && produced > 0;
  const perArray = {};
  parts.forEach((v, i) => { perArray['s' + i] = split ? s * Math.max(0, v) / produced : null; perArray['k' + i] = v ?? null; });
  return {s,split,...perArray,b,g:home-s-b,c:Math.max(0,charge),e:Math.max(0,e),pv,home,
    bat:charge-discharge,grid:imported-e,imported,exported:e,charge,discharge};
}
export function payback({charge, discharge, cost, imp, exp, gridPrice, solarShare, dischargeShare, days}) {
  const kAv = discharge * dischargeShare, kFg = charge * solarShare, kGr = charge * (1-solarShare);
  const avoided = kAv * imp, forgone = kFg * exp, grid = kGr * gridPrice;
  const net = avoided - forgone - grid;
  const rem = Math.max(0, cost - net);
  return {kAv,kFg,kGr,avoided,forgone,grid,net,rem,pct:net/cost,rate:net/days};
}

/** Today's solar energy per meter from Clevr Victron's energy snapshot: meters[0] is the MPPT total, meters[1] the AC PV total. */
export function todaySolarParts(states, zone, config = {}) {
  const entity = states[config.energy_snapshot || 'sensor.clevr_victron_energy_snapshot'];
  if (!entity || ['unknown','unavailable'].includes(entity.state)) return null;
  try {
    const raw = entity.attributes.snapshot;
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (data?.v !== 1 || !Number.isFinite(data.at) || Date.now()/1000-data.at > 180 ||
      wallClock(data.at*1000,zone).day !== wallClock(Date.now(),zone).day) return null;
    return {mp: number(data.meters?.[0]?.today), ap: number(data.meters?.[1]?.today)};
  } catch { return null; }
}
export function todaySolarSnapshot(states, zone, config = {}) {
  const entity = states[config.energy_snapshot || 'sensor.clevr_victron_energy_snapshot'];
  if (!entity || ['unknown','unavailable'].includes(entity.state)) return null;
  try {
    const raw = entity.attributes.snapshot;
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (data?.v !== 1 || !Number.isFinite(data.at) || Date.now()/1000-data.at > 180 ||
      wallClock(data.at*1000,zone).day !== wallClock(Date.now(),zone).day) return null;
    return sum(data.meters.slice(0,2).map(m => number(m.today)));
  } catch { return null; }
}

export function productionDetails(states, config, zone) {
  const snap = snapshot(states, config.snapshot || 'sensor.clevr_victron_live_snapshot');
  const entry = states[config.forecast_remaining];
  const unitFactor = {Wh:.001,kWh:1,MWh:1000}[entry?.attributes?.unit_of_measurement];
  const specified = number(entry?.state);
  const freshForecast = snap?.fu && wallClock(snap.fu*1000,zone).day === wallClock(Date.now(),zone).day;
  return {
    fronius:config.fronius_power ? watts(states,config.fronius_power) : snap?.L?.fr ? number(snap.L.pw) : config.fronius_power_sources?.length ? sum(config.fronius_power_sources.map(id => watts(states,id))) : null,
    remaining:unitFactor && specified != null && specified >= 0 ? specified*unitFactor : freshForecast ? number(snap?.F?.[1]) : null,
  };
}

// Whether the statistics box was left expanded (kept per browser).
const STATS_KEY = 'clevr-energy-stats-open';
export function statsOpenSaved() { try { return localStorage.getItem(STATS_KEY) === '1'; } catch { return false; } }
const XMAS_KEY = 'clevr-sky-xmas';
/** Which Christmas lights are on in this browser: {trees: [bool, bool, bool], house: bool}. */
export function xmasSaved() {
  try { const v = JSON.parse(localStorage.getItem(XMAS_KEY) || '{}'); return {trees: Array.isArray(v.trees) ? v.trees.map(Boolean) : [], house: !!v.house}; }
  catch { return {trees: [], house: false}; }
}
export function saveXmas(value) { try { localStorage.setItem(XMAS_KEY, JSON.stringify(value)); } catch { /* private mode */ } }
export function saveStatsOpen(open) { try { localStorage.setItem(STATS_KEY, open ? '1' : '0'); } catch { /* private mode */ } }

// ---- Tariff periods -------------------------------------------------------------------------
// Prices change over the years, so payback and grid balances use a list of tariff periods.
// Each period: {until:'YYYY-MM-DD' or '' for the current one, imp, exp, pgc} as entered (strings).
// A period runs from the day after the previous one's "until" to its own "until" (inclusive).

/** An empty current period. */
export const blankTariff = () => ({until: '', imp: '', exp: '', pgc: ''});

/** Saved settings to a tariff list; older releases stored one import/export price (pImp, pExp, pPgc). */
export function normalizeTariffs(saved = {}) {
  const list = Array.isArray(saved.tariffs) ? saved.tariffs : null;
  if (list?.length) return list.map(t => ({until: t.until || '', imp: str(t.imp), exp: str(t.exp), pgc: str(t.pgc)}));
  if (saved.pImp !== undefined || saved.pExp !== undefined) return [{until: '', imp: str(saved.pImp), exp: str(saved.pExp), pgc: str(saved.pPgc)}];
  return [blankTariff()];
}
const str = v => v == null ? '' : String(v);
const dayOf = iso => { const t = Date.parse(`${iso}T00:00:00Z`); return Number.isFinite(t) ? t : null; };

/**
 * Parsed periods with day ranges (UTC-midnight day stamps, as used for local calendar days),
 * plus any problem a person should fix. A period with no price is reported, not guessed.
 */
export function tariffPeriods(tariffs) {
  const periods = [], problems = [];
  let start = null;
  tariffs.forEach((t, i) => {
    const last = i === tariffs.length - 1;
    const end = last ? null : dayOf(t.until);
    const imp = number(t.imp), exp = number(t.exp), pgc = t.pgc === '' ? null : number(t.pgc);
    if (!last && end == null) problems.push(`an end date for tariff period ${i + 1}`);
    if (end != null && start != null && end < start) problems.push(`a later end date for tariff period ${i + 1}`);
    if (imp == null || imp < 0) problems.push(`an import tariff for period ${i + 1}`);
    if (exp == null || exp < 0) problems.push(`an export credit for period ${i + 1}`);
    if (pgc != null && pgc < 0) problems.push(`a non-negative grid-charging price for period ${i + 1}`);
    periods.push({start, end, imp, exp, gridPrice: pgc ?? imp});
    start = end == null ? null : end + DAY;
  });
  return {periods, problems};
}
/** The period whose dates include this day; days after the last end date use the current period. */
export function tariffOn(periods, day) {
  for (const p of periods) if ((p.start == null || day >= p.start) && (p.end == null || day <= p.end)) return p;
  return periods.at(-1) || null;
}

/**
 * Battery payback valued day by day at the tariff of each day. Rows: {day, charge, discharge} in kWh.
 * The projection uses the average daily energy so far at the current (last) period's prices.
 */
export function paybackByTariff(rows, periods, {cost, solarShare, dischargeShare}) {
  let kAv = 0, kFg = 0, kGr = 0, avoided = 0, forgone = 0, grid = 0;
  const byPeriod = periods.map(() => ({net: 0, days: 0}));
  const value = (row, p) => {
    const ch = row.charge ?? 0, dis = row.discharge ?? 0;
    return dis * dischargeShare * p.imp - ch * solarShare * p.exp - ch * (1 - solarShare) * p.gridPrice;
  };
  for (const row of rows) {
    const p = tariffOn(periods, row.day), i = periods.indexOf(p);
    const ch = row.charge ?? 0, dis = row.discharge ?? 0;
    const av = dis * dischargeShare, fg = ch * solarShare, gr = ch * (1 - solarShare);
    kAv += av; kFg += fg; kGr += gr;
    avoided += av * p.imp; forgone += fg * p.exp; grid += gr * p.gridPrice;
    byPeriod[i].net += value(row, p); byPeriod[i].days++;
  }
  const net = avoided - forgone - grid, rem = Math.max(0, cost - net);
  return {kAv, kFg, kGr, avoided, forgone, grid, net, rem, pct: net / cost, byPeriod, ...projection(rows, periods, value)};
}

/**
 * Solar payback, kept apart from the battery's: each day's solar is valued against having no panels.
 * Used in the home: the import price. Exported: the export credit. Stored in the battery: the export credit
 * too, because that is what it would have earned without a battery; what the battery adds on top is the
 * battery's own saving. The two paybacks therefore add up without counting any kWh twice.
 * Rows: {day, pv, export, charge} in kWh; solarShare is the battery charge that came from solar. With two solar
 * systems, `own` is one system's part of pv: it gets the same part of that day's own use, export and storage.
 */
export function solarSplit(row, solarShare) {
  const pv = Math.max(0, row.pv ?? 0);
  const stored = Math.min(pv, Math.max(0, row.charge ?? 0) * solarShare);
  const exported = Math.min(pv - stored, Math.max(0, row.export ?? 0));
  const part = row.own == null ? 1 : pv > 0 ? Math.min(1, Math.max(0, row.own / pv)) : 0;
  return {pv: pv * part, stored: stored * part, exported: exported * part, used: Math.max(0, pv - stored - exported) * part};
}
export function solarByTariff(rows, periods, {cost, solarShare}) {
  let kUsed = 0, kExp = 0, kSto = 0, vUsed = 0, vExp = 0, vSto = 0, pv = 0;
  const byPeriod = periods.map(() => ({net: 0, days: 0}));
  const value = (row, p) => { const x = solarSplit(row, solarShare); return x.used * p.imp + (x.exported + x.stored) * p.exp; };
  for (const row of rows) {
    const p = tariffOn(periods, row.day), i = periods.indexOf(p), x = solarSplit(row, solarShare);
    pv += x.pv; kUsed += x.used; kExp += x.exported; kSto += x.stored;
    vUsed += x.used * p.imp; vExp += x.exported * p.exp; vSto += x.stored * p.exp;
    byPeriod[i].net += value(row, p); byPeriod[i].days++;
  }
  const net = vUsed + vExp + vSto, rem = Math.max(0, cost - net);
  return {pv, kUsed, kExp, kSto, vUsed, vExp, vSto, net, rem, pct: net / cost, byPeriod, ...projection(rows, periods, value)};
}

/**
 * Daily saving going forward, at today's prices. With a year or more of records it uses the last
 * 365 days, so summer and winter both count; with less, the average so far (which leans on the season).
 */
function projection(rows, periods, value) {
  if (!rows.length) return {rate: 0, fullYear: false};
  const lastDay = rows.at(-1).day, fullYear = lastDay - rows[0].day >= 364 * DAY;
  const from = fullYear ? lastDay - 364 * DAY : rows[0].day;
  const now = periods.at(-1);
  let total = 0;
  for (const row of rows) if (row.day >= from) total += value(row, now);
  return {rate: total / ((lastDay - from) / DAY + 1), fullYear};
}

/** Currency shown with money: chosen in Payback, else Home Assistant's own. */
export function currencyCode(state, hass) { return state.pCur || hass?.config?.currency || ''; }
