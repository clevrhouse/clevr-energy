import { RAD, MON, MONF, WX, clamp, hhmm, nf, fd, fdw, iso } from './sky.js';
import { skyAt, mix, smooth, hull, sgn } from './sky.js';
import { HOUSES, badgeWidth } from './houses.js';
import { saveStatsOpen, blankTariff, currencyCode, tariffPeriods, number } from './data.js';
// Release version, read from this module's own URL: /clevr_energy_static/<version>/scene.js
const VERSION = (import.meta.url.match(/clevr_energy_static\/([^/]+)\//) || [])[1] || '';
const kw = watts => watts == null ? null : watts / 1000;
// The Solar card occupies x 300-522 and y 40 to 40+height of the scene. Keep the sun's
// label above the sun (the house is below it) and slide it sideways off the card.
const sunLabel = (sx, sy, cardBottom, cardRight) => {
  const y = Math.max(4, sy - 132);
  let x = sx - 115;
  if (x + 230 > 290 && x < cardRight + 10 && y < cardBottom + 10 && y + 50 > 30) x = sx < (300 + cardRight) / 2 ? 290 - 230 - 8 : cardRight + 18;
  return [x, y];
};
/** Stored energy from SOC and the usable capacity configured in Clevr Victron. */
function batteryEnergy(cap, soc, reserve, bat, live, clockMinute) {
  const marker = reserve == null ? {hasReserve: false} : {hasReserve: true, reservePct: clamp(reserve, 0, 100) + '%', reserveLabelLeft: reserve < 40,
    reserveY: -30 - 90 * clamp(reserve, 0, 100) / 100, reserveY2: -24 - 64 * clamp(reserve, 0, 100) / 100};
  const socPct = soc == null ? '0%' : clamp(soc, 0, 100) + '%';
  const forecast = live ? batteryForecast(cap, soc, reserve, bat, clockMinute) : '';
  const extra = (forecast ? 22 : 0) + (marker.hasReserve ? 17 : 0);
  if (cap == null) return { hasCap: false, storedLine: '', reserveLine: '', batCardH: 180 + extra, socPct, batForecast: forecast, ...marker };
  const capText = nf(cap, cap % 1 ? 1 : 0);
  const stored = soc == null ? null : cap * clamp(soc, 0, 100) / 100;
  const usable = stored == null || reserve == null ? null : Math.max(0, cap * (clamp(soc, 0, 100) - reserve) / 100);
  return {
    hasCap: true, batCardH: 204 + extra, socPct, batForecast: forecast, ...marker,
    storedLine: (stored == null ? '\u2014' : nf(stored, stored < 10 ? 2 : 1)) + ' of ' + capText + ' kWh',
    reserveLine: reserve == null ? '' : ' \u00B7 reserve ' + nf(reserve, 0) + '% \u00B7 ' + (usable == null ? '\u2014' : nf(usable, 2)) + ' kWh usable',
  };
}
/** "Full at 14:20" / "Reserve at 02:10" from the present power, capacity and ESS reserve. */
function batteryForecast(cap, soc, reserve, bat, clockMinute) {
  if (soc == null || bat == null) return '';
  if (Math.abs(bat) < 50) {
    if (reserve != null && soc <= reserve + 1) return 'Holding at reserve ' + nf(reserve, 0) + '%';
    if (soc >= 99.5) return 'Full';
    return cap != null && reserve != null ? 'Idle \u00B7 ' + nf(cap * (soc - reserve) / 100, 1) + ' kWh above reserve' : '';
  }
  if (cap == null) return '';
  const target = bat > 0 ? 100 : (reserve ?? 0);
  const kwh = cap * Math.abs(target - soc) / 100;
  if (bat > 0 ? soc >= 99.5 : soc <= target + 0.5) return bat > 0 ? '' : 'At reserve';
  const minutes = kwh / (Math.abs(bat) / 1000) * 60;
  const when = minutes > 36 * 60 ? 'in ' + Math.round(minutes / 1440) + ' days'
    : (minutes + clockMinute >= 1440 ? 'tomorrow ' : 'at ') + hhmm((clockMinute + minutes) % 1440);
  return (bat > 0 ? 'Full ' : 'Reserve ' + nf(target, 0) + '% ') + when;
}
export function durationText(minutes) {
  if (minutes == null || !Number.isFinite(minutes)) return '';
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return h ? `${h} h ${m} m` : `${m} m`;
}
/** Small per-phase grid bars for the grid card (live only). */
function gridPhases(phases, down) {
  const rows = (phases || []).filter(p => p.grid != null);
  if (rows.length < 2 || down) return { hasGridPhases: false, gridPhaseRows: [], gridCardH: 96 };
  const peak = Math.max(100, ...rows.map(p => Math.abs(p.grid)));
  return { hasGridPhases: true, gridCardH: 96 + rows.length * 25 + 10,
    gridPhaseRows: rows.map(p => ({ name: p.name, val: sgn(kw(p.grid), 2), w: (Math.abs(p.grid) / peak * 100).toFixed(1) + '%',
      col: p.grid < -20 ? '#4ADE80' : p.grid > 20 ? '#FCA5A5' : '#94A3B8', title: p.name + (p.grid > 20 ? ' importing ' : p.grid < -20 ? ' exporting ' : ' balanced ') + nf(kw(Math.abs(p.grid)), 2) + ' kW' })) };
}
const PERIODS = [['day', 'Today'], ['week', 'This week'], ['month', 'This month'], ['year', 'This year']];
const energyText = kwh => kwh == null ? '\u2014' : kwh >= 1000 ? nf(kwh / 1000, 2) + ' MWh' : nf(kwh, kwh >= 100 ? 0 : 1) + ' kWh';
/** Exported (left) and imported (right) energy for the grid card's chosen period. */
function gridPeriodStats(st) {
  const totals = this.gridTotals();
  const index = Math.max(0, PERIODS.findIndex(([key]) => key === st.gridPeriod));
  const [key, label] = PERIODS[index];
  const t = totals[key];
  if (!this.gridDaily.length) return { hasGridStats: false };
  return { hasGridStats: true, gridPeriodLabel: label, gridExp: t.known ? energyText(t.exp) : '\u2014', gridImp: t.known ? energyText(t.imp) : '\u2014',
    cycleGridPeriod: () => this.setState({ gridPeriod: PERIODS[(index + 1) % PERIODS.length][0] }),
    gridPeriodRows: [...PERIODS, ['all', 'All time']].map(([k, l]) => ({ label: l, exp: totals[k].known ? energyText(totals[k].exp) : '\u2014',
      imp: totals[k].known ? energyText(totals[k].imp) : '\u2014', netTone: !totals[k].known ? '' : totals[k].exp - totals[k].imp >= 0 ? 'exp' : 'imp', net: totals[k].known ? (totals[k].exp - totals[k].imp >= 0 ? '+' : '\u2212') + energyText(Math.abs(totals[k].exp - totals[k].imp)) : '\u2014',
      on: k === key })) };
}
/** Day / Week / Month / Year selector and the range view of the bottom bar. */
function rangeVals(st, mi) {
  const rangeMode = st.range !== 'day';
  const chips = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year']]
    .map(([key, label]) => ({ label, on: st.range === key, go: () => this.setRange(key) }));
  const base = { rangeMode, rangeChips: chips, showHead: !rangeMode, bigLabel: hhmm(mi) };
  if (!rangeMode) return base;
  const b = this.rangeBounds(), date = new Date(b.start);
  const nextStart = b.range === 'week' ? b.start + 7 * 86400000 : b.range === 'month'
    ? Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) : Date.UTC(date.getUTCFullYear() + 1, 0, 1);
  return { ...base, bigLabel: b.short, hasDateNav: true, rangeLabel: b.label, modeLabel: 'History \u00B7 tap a bar to open it',
    canPrev: true, canNext: nextStart <= this.clock.day, prevDay: () => this.shiftRange(-1), nextDay: () => this.shiftRange(1) };
}
// Home Assistant's icon for each weather condition (the same MDI icons its weather cards use).
const WX_ICONS = {sunny:'weather-sunny', 'clear-night':'weather-night', partlycloudy:'weather-partly-cloudy', cloudy:'weather-cloudy',
  rainy:'weather-rainy', pouring:'weather-pouring', lightning:'weather-lightning', 'lightning-rainy':'weather-lightning-rainy',
  snowy:'weather-snowy', 'snowy-rainy':'weather-snowy-rainy', hail:'weather-hail', fog:'weather-fog', windy:'weather-windy',
  'windy-variant':'weather-windy-variant', exceptional:'alert-circle-outline'};
const WX_GLYPH = {clear:'\u2600', partly:'\u26C5', cloudy:'\u2601', rain:'\u2614', snow:'\u2744', fog:'\u2601'};
const WX_NAMES = {sunny:'Sunny', 'clear-night':'Clear', partlycloudy:'Partly cloudy', cloudy:'Cloudy', rainy:'Rainy', pouring:'Pouring',
  lightning:'Lightning', 'lightning-rainy':'Thunderstorm', snowy:'Snowy', 'snowy-rainy':'Sleet', hail:'Hail', fog:'Fog', windy:'Windy',
  'windy-variant':'Windy', exceptional:'Exceptional'};
/** The live weather chip in the header: icon, condition and temperature, as the weather entity reports them. */
function weatherChip(hass, info, night) {
  const entity = info?.id ? hass?.states?.[info.id] : null;
  if (!entity || !info.state) return {hasWx: false};
  const state = info.state === 'partlycloudy' && night ? 'partlycloudy-night' : info.state;
  const icon = 'mdi:' + (state === 'partlycloudy-night' ? 'weather-night-partly-cloudy' : WX_ICONS[info.state] || 'weather-cloudy');
  let name = WX_NAMES[info.state] || info.state;
  try { if (typeof hass.formatEntityState === 'function') name = hass.formatEntityState(entity) || name; } catch (e) {}
  let temp = info.temp == null ? '' : nf(info.temp, 1) + ' ' + info.unit;
  try { if (info.temp != null && typeof hass.formatEntityAttributeValue === 'function') temp = hass.formatEntityAttributeValue(entity, 'temperature') || temp; } catch (e) {}
  const cloud = info.cloud == null ? '' : ' \u00B7 ' + Math.round(info.cloud) + '% cloud';
  return {hasWx: true, wxIcon: icon, wxGlyph: info.state === 'clear-night' || state === 'partlycloudy-night' ? '\u263E' : WX_GLYPH[info.kind] || '\u2601', wxName: name, wxTemp: temp,
    wxTitle: name + (temp ? ' \u00B7 ' + temp : '') + cloud + ' \u2014 ' + (entity.attributes?.friendly_name || info.id) + '. Tap for the forecast.'};
}
const trackOpacity = power => Math.abs(power ?? 0) >= 25 ? 0.35 : 0.07;
export function renderVals() {
    const st = this.state, S = this.solarDay(), shape = st.house === 'flat' ? 'flat' : 'pitched', mineH = shape === 'flat';
    const W = {...WX[st.weather || this.weather]};
    const cover = this.weatherInfo?.cloud;
    if (!st.weather && cover != null && ['clear','partly','cloudy'].includes(this.weather)) {
      W.cloud = clamp(cover / 60, 0, 1);
      W.heavy = smooth(cover, 60, 95);
      W.gray = 0.5 * smooth(cover, 50, 100);
    }
    // How much the cloud deck hides the sun disc: the reported cover when known, else the condition's heaviness.
    const veil = !st.weather && cover != null ? Math.max(smooth(cover, 70, 100), W.heavy) : W.heavy;
    const mi = Math.min(1439, Math.floor(st.minute ?? this.clock.minute));
    const point = st.minute == null && this.sun ? this.sun : S.points[mi];
    const {el, az} = point;
    const shown = st.minute == null ? this.live : this.previewReading(mi);
    const {pv, home:load, bat, grid} = shown;
    const soc = clamp((shown.soc ?? 0) / 100, 0, 1);
    // PV arrays to draw. Without any known array the roof shows the total.
    const real = this.arrays || [];
    const drawn = real.length ? real : [{id: null, i: 0, name: 'Solar', place: 'roof', label: '', col: '#F5B82E'}];
    const powerOf = a => a.id ? shown.pvA?.[a.i] ?? null : pv;
    this.cur = {pv, home:load, bat, grid};
    for (const a of drawn) this.cur['a' + a.i] = powerOf(a);
    const gridDown = st.minute == null && this.live.gridUp === false;
    const outageLeft = gridDown && this.live.cap != null && shown.soc != null && bat < -50
      ? durationText(this.live.cap * Math.max(0, shown.soc - (this.live.reserve ?? 0)) / 100 / (Math.abs(bat) / 1000) * 60) : '';
    const gridPh = gridPhases(st.minute == null ? this.live.phases : null, gridDown);
    const gridSt = gridPeriodStats.call(this, st);
    // Solar card: the total plus each array, live or at the previewed time.
    const arrays = real.map(a => ({...a, w: powerOf(a)}));
    const partsKnown = arrays.length > 1 && arrays.every(a => a.w != null);
    const solarTotal = partsKnown ? arrays.reduce((t, a) => t + Math.max(0, a.w), 0) : pv;
    const solarRows = arrays.length > 1 ? arrays.map(a => {
      const share = partsKnown && solarTotal > 1 ? Math.max(0, a.w) / solarTotal : null;
      return {name: a.name, col: a.col, val: nf(kw(a.w), 2), pct: share == null ? '' : nf(share * 100, 0) + '%', barW: share == null ? '0%' : (share * 100).toFixed(1) + '%'};
    }) : [];
    // Two arrays fit beside the total; three or more go in two columns.
    const solarCols = solarRows.length > 2 ? 2 : 1, solarRowsPerCol = Math.ceil(solarRows.length / solarCols);
    const solarCardH = solarRows.length > 1 ? Math.max(124, 34 + solarRowsPerCol * 46) : 124;
    const solarCardW = solarRows.length > 2 ? 660 : solarRows.length > 1 ? 470 : 222;
    this.shown = {...shown, pv: solarTotal, arrays, at: st.minute == null ? null : hhmm(mi)};
    const vw = st.vw || window.innerWidth || 1440, vh = st.vh || window.innerHeight || 900;
    const wide = vw >= 900 && vw / Math.max(1, vh - 60) >= 1.2;
    const drawerW = wide ? Math.max(360, Math.min(640, Math.round(vw * 0.48))) : Math.max(320, vw);
    const L = smooth(el, -8, 10);
    let [sTop, sMid, sHor] = skyAt(el);
    const gray = [mix('#151A24', '#8592A3', L), mix('#1E2430', '#A9B3C0', L), mix('#2A303B', '#C6CDD6', L)];
    sTop = mix(sTop, gray[0], W.gray); sMid = mix(sMid, gray[1], W.gray); sHor = mix(sHor, gray[2], W.gray);
    const [sx, sy] = this.toXY(el, az, S.maxEl);
    const mp = S.points[(mi + 720) % 1440];
    const [mx, my] = this.toXY(mp.el * 0.85, mp.az, Math.max(30, S.maxEl));
    const rise = this.toXY(0.01, S.points[S.rise].az, S.maxEl), set = this.toXY(0.01, S.points[S.set].az, S.maxEl);
    // Panels, flow paths, labels and tap areas of each array, for the chosen house shape.
    const house = HOUSES[shape], snowLayer = (st.weather || this.weather) === 'snow' ? 0.88 : 0;
    const layers = {roof: '', walls: '', back: '', left: '', right: '', front: ''};
    const arrayViews = drawn.map(a => {
      const geo = house.places[a.place] || house.places.roof;
      layers[geo.layer] += geo.draw(snowLayer);
      const w = powerOf(a);
      const text = (a.id ? a.name + (a.label ? ' \u00B7 ' + a.label : '') : 'Solar') + '  ' + nf(kw(w), 2) + ' kW';
      const bw = badgeWidth(text), [bx, by] = geo.badge;
      return {id: a.id, i: a.i, col: a.col, track: geo.track, ref: this['pvA' + a.i + 'Ref'], trackOp: trackOpacity(w),
        badgeX: bx, badgeY: by, badgeW: bw, badgeText: text,
        hot: geo.hot + ` M${bx - bw / 2} ${by - 16} h${bw} v32 h${-bw}Z`};
    });
    const batteryVals = batteryEnergy(this.live.cap, shown.soc, this.live.reserve, bat, st.minute == null, this.clock.minute);
    // Until prices and the battery cost are entered, point people to Payback from the battery card and the header.
    const tariffsOk = !tariffPeriods(st.tariffs).problems.length;
    const paybackSet = number(st.pCost) > 0 && tariffsOk, solarSet = number(st.solCost) > 0 && tariffsOk;
    if (!paybackSet) batteryVals.batCardH += 34;
    const gridY = mineH ? 520 : 458, gridX = 322, batY = 610;
    const lead = arrayViews.find(a => (drawn[a.i] || {}).place === 'roof');
    // shadow
    let shadowPts = '0,0', shadowOp = 0;
    if (el > 1) {
      const Ls = Math.min(260, 250 / Math.tan(el * RAD)), sE = -Ls * Math.sin(az * RAD), sN = -Ls * Math.cos(az * RAD);
      const dx = sE * -0.707 + sN * 0.707, dy = sE * 0.707 + sN * 0.707, ox = dx - dy, oy = (dx + dy) / 2;
      const fp = mineH ? [[820, 520], [1090,655], [950,725], [740, 740], [560, 650]] : [[800, 430], [1160, 610], [920, 730], [560, 550]];
      shadowPts = hull(fp.concat(fp.map(p => [p[0] + ox, p[1] + oy]))).map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      shadowOp = 0.22 * smooth(el, 0, 8) * (1 - W.gray);
    }
    const snow = (st.weather || this.weather) === 'snow';
    const H = this.history(), P = this.payback();
    const maxV = Math.max(0.001, ...H.B.map(b => Math.max(b.c ?? 0, b.x ?? 0)));
    const raw = maxV / 2, p10 = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(k => k * p10).find(k => k >= raw);
    const top = step * 2, n = H.B.length, dense = n > 16;
    const dec = step < 1 ? 1 : 0;
    const ticks = [-2, -1, 0, 1, 2].map(k => ({ b: 'calc(28px + (100% - 28px) * ' + ((k + 2) / 4) + ')', label: nf(Math.abs(step * k), dec), line: k === 0 ? 'rgba(226,232,240,0.45)' : 'rgba(148,163,184,0.14)' }));
    const hb = st.hov != null ? H.B[st.hov] : null;
    let pkC = 0, pkX = 0;
    H.B.forEach((b, k) => { if (b.c > H.B[pkC]?.c) pkC = k; if (b.x > H.B[pkX]?.x) pkX = k; });
    const live = H.B.filter(b => b.c != null || b.x != null), avgC = live.reduce((a, b) => a + b.c, 0) / Math.max(1, live.length), avgX = live.reduce((a, b) => a + b.x, 0) / Math.max(1, live.length);
    const buckets = H.B.map((b, k) => {
      const hov = st.hov === k, peak = k === pkC && b.c > 0;
      return {
        lbl: b.lbl, chP: (b.c / top * 100) + '%', dP: (b.x / top * 100) + '%', chHalf: (b.c / top * 50) + '%', barW: dense ? '72%' : '58%',
        chCol: hov ? '#6EE7A8' : peak ? '#3FE08C' : '#34C77B', dCol: hov ? '#C4B5FD' : '#A78BFA',
        op: st.hov == null || hov ? 1 : 0.4, hl: hov ? 'rgba(255,255,255,0.06)' : 'transparent', cur: b.drill ? 'pointer' : 'default',
        isPeak: peak && !hov, isHov: hov,
        tipL: k < n / 3 ? '0' : k > (2 * n) / 3 ? 'auto' : '50%', tipR: k > (2 * n) / 3 ? '0' : 'auto', tipT: k >= n / 3 && k <= (2 * n) / 3 ? 'translateX(-50%)' : 'none',
        tName: b.name, tC: nf(b.c, 2), tX: nf(b.x, 2), tDrill: b.drill ? 'Click to open' : '',
        enter: () => this.state.hov !== k && this.setState({ hov: k }), click: b.drill || (() => this.setState({ hov: k })), key: e => this.activate(e, b.drill || (() => this.setState({ hov: k })))
      };
    });
    const isYear = st.period === 'year';
    const ySum = H.B.reduce((a, b) => a + b.c, 0) || 1;
    const sorted = H.B.map((b, k) => [b.c, k]).sort((a, b) => b[0] - a[0]);
    const top3 = sorted.filter(t => t[0] != null).slice(0, 3), top3Share = top3.reduce((a, t) => a + t[0], 0) / ySum;
    const lowest = sorted.filter(t => t[0] != null).slice(-1)[0];
    const spokes = isYear ? H.B.map((b, k) => {
      const a = k * 30 * RAD, len = 10 + (b.c / Math.max(0.001, (H.B[pkC]?.c ?? 0))) * 78;
      return { rot: 'rotate(' + (k * 30) + ')', y1: -50, y2: -50 - len, col: k === pkC ? '#3FE08C' : '#34C77B', op: b.c > 0 ? (k === pkC ? 1 : 0.7) : 0.15,
        lxP: ((Math.sin(a) * 148 + 170) / 340 * 100) + '%', lyP: ((-Math.cos(a) * 148 + 170) / 340 * 100) + '%', ml: MON[k][0], mlCol: k === pkC ? '#6EE7A8' : '#94A3B8' };
    }) : [];
    const sampleBars = !H.recorded;
    const hoverText = H.B.some(b => b.drill) ? 'Hover for values · click a bar to drill down' : 'Hover a bar for values';
    void hb;
    const chip = (on, label, go) => ({ label, go, bg: on ? 'rgba(47,128,237,0.22)' : 'transparent', bd: on ? 'rgba(47,128,237,0.7)' : 'rgba(148,163,184,0.2)', fg: on ? '#F1F5F9' : '#94A3B8' });
    const open = tab => () => this.setState({ drawer: tab, playing: false });
    const bw2 = Math.max(P.avoided != null ? P.avoided - P.forgone : 0, P.grid || 0, 1);
    const f0 = v => v == null ? '—' : nf(v, 0);
    const money = v => v == null ? '—' : (v >= 0 ? '+' : '\u2212') + nf(Math.abs(v), 0) + ' ' + currencyCode(st, this.hass);
    const curHov = this.state.hoverBat || st.drawer === 'history';

    const currency = currencyCode(st, this.hass);
    // Solar and battery payback are separate; one is shown at a time, picked from the two summary cards.
    const isSolar = st.pbView !== 'battery', Q = isSolar ? P.solar : P;
    const pick = (key, R, color, name) => ({ key, name, on: (key === 'solar') === isSolar, color,
      pct: R.ready ? nf(Math.max(0, R.pct) * 100, 0) + '%' : '—', w: R.ready ? clamp(R.pct * 100, 0, 100) + '%' : '0%',
      sub: R.ready ? (R.be === 'Reached' ? 'Cost recovered' : 'Break-even ' + R.be) : 'Not set up · tap to add',
      go: () => this.setState({ pbView: key }) });
    const comms = [st.solComm, st.pComm].filter(Boolean).sort();
    // The solar systems: the initial installation and, once its cost and date are set, an optional upgrade.
    const up = st.solUp, setUp = patch => this.setState({ solUp: { ...st.solUp, ...patch }, example: false });
    const system = (R, given, set) => ({ ready: !!R.ready,
      pct: R.ready ? nf(Math.max(0, R.pct) * 100, 1) + '%' : '', w: R.ready ? clamp(R.pct * 100, 0, 100) + '%' : '0%',
      net: R.ready ? nf(R.net, 0) + ' ' + currency : '', rem: R.ready ? nf(R.rem, 0) + ' ' + currency : '', be: R.be || '', beSub: R.beSub || '',
      made: !R.ready ? '' : R.made != null ? nf(R.made, 0) + ' kWh delivered' : nf(R.pv + R.kBefore, 0) + ' kWh produced',
      gap: !!R.gap, pre: given ?? '', auto: R.auto == null ? '' : nf(R.auto, 0), setPre: e => set(e.target.value) });
    const listed = list => list.join(', ').replace(/, ([^,]*)$/, ' and $1');
    const bu = st.batUp, setBu = patch => this.setState({ batUp: { ...st.batUp, ...patch }, example: false }), capText = this.live.cap > 0 ? String(+this.live.cap.toFixed(1)) : '';
    const kwhOf = v => v > 0 ? nf(v, v % 1 ? 1 : 0) + ' kWh' : '';
    const battery = { canUpgrade: P.canUpgrade, split: P.split, initial: { ...system(P.initial || {}), size: bu && P.split ? kwhOf(number(bu.total) - number(bu.add)) : '' },
      addUpgrade: () => setBu({ cost: '', comm: '', add: '', total: capText }),
      upgrade: bu && P.canUpgrade ? { ...system(P.upgrade || {}), cost: bu.cost, comm: bu.comm, add: bu.add, total: bu.total, size: kwhOf(number(bu.add)), share: P.split ? nf(P.share * 100, 0) + '%' : '',
        missing: listed(P.upMissing), waiting: P.waiting, setCost: e => setBu({ cost: e.target.value }), setComm: e => setBu({ comm: e.target.value }), setAdd: e => setBu({ add: e.target.value }), setTotal: e => setBu({ total: e.target.value }),
        remove: () => this.setState({ batUp: null }) } : null };
    const solar = { canUpgrade: P.solar.canUpgrade, split: P.solar.split, byArray: P.solar.byArray, from: P.solar.recordsFrom == null ? '' : fd(P.solar.recordsFrom),
      initial: { ...system(P.solar.initial, st.solPre, v => this.setState({ solPre: v })),
        arrays: this.arrays.filter(a => !(up?.arrays || []).includes(a.place)).map(a => ({ name: a.name, col: a.col })) },
      addUpgrade: () => setUp({ cost: '', comm: '', share: '', pre: '', arrays: this.arrays.length > 1 ? this.arrays.slice(1).map(a => a.place) : [] }),
      upgrade: up && P.solar.canUpgrade ? { ...system(P.solar.upgrade, up.pre, v => setUp({ pre: v })), cost: up.cost, comm: up.comm, share: up.share,
        missing: listed(P.solar.upMissing), waiting: P.solar.waiting, setCost: e => setUp({ cost: e.target.value }), setComm: e => setUp({ comm: e.target.value }), setShare: e => setUp({ share: e.target.value }),
        remove: () => this.setState({ solUp: null }),
        arrays: this.arrays.map(a => ({ name: a.name, label: a.label, col: a.col, on: (up.arrays || []).includes(a.place),
          toggle: () => setUp({ arrays: (up.arrays || []).includes(a.place) ? up.arrays.filter(x => x !== a.place) : [...(up.arrays || []), a.place] }) })) } : null };
    // Tariff periods: each row ends on its "until" date; the last row is the current tariff.
    const setTariff = (i, key) => e => this.setState({ tariffs: st.tariffs.map((t, j) => j === i ? { ...t, [key]: e.target.value } : t), example: false });
    const yesterday = iso(this.clock.day - 86400000);
    const tariffRows = st.tariffs.map((t, i) => {
      const last = i === st.tariffs.length - 1, prev = st.tariffs[i - 1];
      const from = i === 0 ? (comms[0] ? fd(Date.parse(comms[0] + 'T00:00:00Z')) : 'Start') : prev.until ? fd(Date.parse(prev.until + 'T00:00:00Z') + 86400000) : '…';
      const saved = Q.ready && Q.byPeriod ? Q.byPeriod[i] : null;
      return { i, last, from, until: t.until, imp: t.imp, exp: t.exp, pgc: t.pgc,
        saved: saved && saved.days ? (saved.net < 0 ? '\u2212' : '') + nf(Math.abs(saved.net), 0) + ' ' + currency : '—',
        setUntil: setTariff(i, 'until'), setImp: setTariff(i, 'imp'), setExp: setTariff(i, 'exp'), setPgc: setTariff(i, 'pgc'),
        remove: () => this.setState({ tariffs: st.tariffs.filter((_, j) => j !== i).map((x, j, all) => j === all.length - 1 ? { ...x, until: '' } : x) }) };
    });
    const haCurrency = this.hass?.config?.currency || '';
    return {
      ...this.detailView(), demo: !!this.config.demo, drawerInert: st.drawer ? '' : 'inert', drawerVisibility: st.drawer ? 'visible' : 'hidden',
      drawerTitle: this.drawerTitle(), isBatteryDrawer: ['history','savings','payback'].includes(st.drawer),
      minuteValue: mi, modeLabel: this.isFuture() ? 'Forecast' : !this.isToday() && this.shownDay() != null ? 'Replay' : st.minute == null ? 'Live' : 'Time preview',
      ...this.dateNav(), ...rangeVals.call(this, st, mi), firstDate: H.first, lastDate: H.last, currency,
      batKey: e => this.activate(e, open('history')), trackKey: e => this.trackKeys(e),
      openObjects: open('objects'), hotspots: this.hotspots(mineH, sx, sy, el > -3, 40 + solarCardH, 300 + solarCardW, gridPh.gridCardH, arrayViews, {x: gridX, y: gridY}), savePayback: () => this.save(), saveStatus: this.saveStatus || '',
      wide, narrow: !wide,
      feedDown: !this.feed?.ok && st.minute == null, feedText: this.feed?.text || '',
      versionLabel: VERSION ? 'v' + VERSION : '',
      menuButton: this.menuButton, toggleMenu: () => this.toggleMenu(),
      ...weatherChip(this.hass, this.weatherInfo, (this.sun?.el ?? el) < -0.8), openWeather: () => this.moreInfo(this.weatherInfo?.id),
      navItems: [['Live', null], ['Battery', 'history'], ['Savings', 'savings'], ['Payback', 'payback']].map(([label, tab]) => {
        const previewing = !tab && st.minute != null;
        const on = st.drawer === tab && !previewing;
        const hint = tab === 'payback' && !paybackSet && !solarSet;
        return { label: previewing ? '\u21BA Live' : label, title: previewing ? 'Back to live readings' : hint ? 'Payback: enter your electricity prices and solar or battery cost' : label, dot: hint,
          go: tab ? open(tab) : () => this.setState({ drawer: null, minute: null, dateKey: 'today', weather: null, playing: false }),
          bg: on ? '#2F80ED' : 'transparent', fg: on ? '#FFFFFF' : previewing ? '#F5C55A' : '#94A3B8',
          ring: previewing ? 'inset 0 0 0 1px rgba(245,184,46,0.55)' : 'none' };
      }),
      sceneH: wide ? Math.max(420, vh - 60) + 'px' : Math.max(260, Math.round(vw * 0.72)) + 'px',
      shift: wide && st.drawer ? -Math.round(drawerW / 2) + 'px' : '0px',
      skyTop: sTop, skyMid: sMid, skyHor: sHor,
      starOp: (1 - smooth(el, -12, -3)) * (1 - W.gray), arcOp: 0.25 + 0.35 * L,
      arcD: S.arc || 'M0 0', riseX: rise[0], setX: set[0], riseT: S.rise == null ? '—' : hhmm(S.rise), setT: S.set == null ? '—' : hhmm(S.set), riseM: S.rise, setM: S.set, setW: 1440 - S.set,
      sunX: sx, sunY: sy, sunOp: el > -3 ? (1 - 0.95 * W.gray) * (1 - 0.72 * veil) : 0, sunCore: mix('#FF7A2E', '#FFC21A', smooth(el, 0, 15)), glowCol: mix('#FF8A3D', '#FFE08A', smooth(el, 0, 20)),
      sunLblOp: el > 0.5 ? 1 : 0, sunLblX: sunLabel(sx, sy, 40 + solarCardH, 300 + solarCardW)[0], sunLblY: sunLabel(sx, sy, 40 + solarCardH, 300 + solarCardW)[1], sunLblAlign: 'center',
      openSolar: open('sun'),
      solarTotalNote: 'Total' + (st.minute == null ? ' now' : ' at ' + hhmm(mi)),
      solarCardH, solarCardW, hasSolarRows: solarRows.length > 1, solarRows, solarCols,
      arrayViews, layers, pvJunction: house.junction,
      // Legend hover (or a tap to pin, for touch): highlight that part in every bar.
      legendFocus: st.legendPin || st.legendFocus || '',
      legendEnter: key => () => { if (st.legendFocus !== key) this.setState({legendFocus: key}); },
      legendLeave: () => { if (st.legendFocus) this.setState({legendFocus: null}); },
      legendTap: key => () => this.setState({legendPin: st.legendPin === key ? null : key}),
      riseFoX: rise[0] - 60, setFoX: set[0] - 60,
      isGeneric: !mineH, isMine: mineH,
      ...this.xmasView(mineH, snow),
      gridD: mineH ? 'M 300 412 Q 430 470 560 470' : 'M 300 412 Q 440 450 560 398',
      solLx: lead ? (mineH ? 620 : 684) : arrayViews[0].badgeX, solLy: lead ? (mineH ? 450 : 306) : arrayViews[0].badgeY - 16, batLx: mineH ? 868 : 1130, batLy: mineH ? 640 : 566,
      gridTagY: gridY, gridTop: gridY, gridX, batY, batLy2: batY + 40, pulseX: mineH ? 835 : 1099, pulseY: mineH ? 655 : 572,
      hitPts: mineH ? '796,715 872,700 872,585 796,600' : '1056,652 1142,622 1142,490 1056,518',
      socY2: -24 - 64 * soc, socH2: 64 * soc,
      badgeOp: el > -3 || Math.abs(pv ?? 0) >= 25 ? 1 : 0.55,
      track: {pv: trackOpacity(pv), home: trackOpacity(load), bat: trackOpacity(bat), grid: gridDown ? 0.55 : trackOpacity(grid)},
      arrayLegend: real.map(a => ({name: a.name, col: a.col})),
      solarSub: real.length === 1 ? real[0].name + (real[0].label ? ' \u00B7 ' + real[0].label : '') : 'Total PV',
      houseChips: [['pitched', 'Pitched roof'], ['flat', 'Flat roof']].map(([k, l]) => ({ label: l, go: () => this.setState({ house: k }), bg: st.house === k ? 'rgba(47,128,237,0.22)' : 'transparent', bd: st.house === k ? 'rgba(47,128,237,0.7)' : 'rgba(148,163,184,0.2)', fg: st.house === k ? '#F1F5F9' : '#94A3B8' })),
      // The scene leaves room for the collapsed bar; the opened bar overlays the bottom of the scene.
      svgBottom: wide ? '204px' : '0px', ...this.hourChart(S, {...st,minute:mi}),
      condShow: !wide || st.condOpen, condRot: !wide || st.condOpen ? '180deg' : '0deg', toggleCond: () => this.setState(s => ({ condOpen: !s.condOpen })),
      condSummary: ((st.weather || this.weather) === 'clear' && el < 0 ? 'Clear night' : W.full) + ' · ' + fd(S.day) + (mineH ? ' · Flat roof' : ' · Pitched roof'),
      moonOp: el < -3 && mp.el > 0 ? (1 - smooth(el, -6, -3)) * (1 - 0.6 * W.gray) : 0, moonX: mx, moonY: my,
      veilCol: gray[1], veilOp: W.gray * 0.55,
      cloudOp: W.cloud * (0.55 + 0.4 * L), heavyOp: W.heavy * (0.5 + 0.4 * L), cloudFill: mix('#3A4458', snow ? '#F1F4F8' : (W.heavy > 0.9 ? '#B9C2CE' : '#FFFFFF'), L),
      bright: (0.36 + 0.64 * L) * (1 - 0.18 * W.gray), sat: 0.55 + 0.45 * L * (1 - 0.5 * W.gray),
      hillFill: snow ? '#DCE4EA' : '#9DB3B6', groundFill: snow ? '#EEF2F5' : '#A8BA8C', padFill: snow ? '#F6F8FA' : '#BFCB9F', treeFill: snow ? '#7E9A85' : '#5E8A5A',
      roofFill: snow ? '#E6ECF2' : '#3E4A5C', snowOp: snow ? 0.88 : 0, panelSheen: mix('#22355E', '#5D7FB8', smooth(el, 2, 30) * (1 - W.gray)),
      glass: mix('#FFC66E', '#A9C8E2', smooth(el, -4, 4)), glowOp: 0.9 * (1 - smooth(el, -6, 2)),
      shadowPts, shadowOp,
      fogOp: (st.weather || this.weather) === 'fog' ? 0.85 : 0, rainOp: (st.weather || this.weather) === 'rain' ? 1 : 0, snowFallOp: snow ? 0.95 : 0,
      pvRef: this.pvRef, homeRef: this.homeRef, batRef: this.batRef, gridRef: this.gridRef, trackRef: this.trackRef,
      pvV: nf(kw(solarTotal), 2), homeV: nf(kw(load), 2), gridV: gridDown ? 'OFF' : sgn(kw(grid), 2), gridLbl: gridDown ? 'LOST' : this.isFuture() ? 'NOT FORECAST' : grid == null ? 'UNAVAILABLE' : grid > 20 ? 'IMPORT' : grid < -20 ? 'EXPORT' : 'BALANCED',
      gridUnit: gridDown ? '' : 'kW', drawerOpenWide: wide && !!st.drawer,
      ...gridPh, ...gridSt, gridCardH: gridPh.gridCardH + (gridSt.hasGridStats ? 96 : 0),
      // Tap target over the export/import section (it cycles the period); the rest of the card opens Grid exchange.
      gridStatsY: gridY + gridPh.gridCardH, gridHotH: gridPh.gridCardH,
      gridDown, gridBanner: gridDown ? 'Grid lost \u00B7 running on battery' + (outageLeft ? ' \u00B7 reserve in ' + outageLeft : '') : '',
      gridTrackCol: gridDown ? '#F87171' : '#4C9AFF', gridDash: gridDown ? '6 10' : 'none',
      ...batteryVals,
      batV: sgn(kw(bat), 2), batState: this.isFuture() ? 'not forecast' : bat == null ? 'unavailable' : bat > 20 ? 'charging' : bat < -20 ? 'discharging' : 'idle', socNum: shown.soc == null ? '—' : String(Math.round(soc * 100)),
      socY: -30 - 90 * soc, socH: 90 * soc, iconSocH: 16 * soc, iconSocY: 21 - 16 * soc,
      batStroke: curHov ? '#34C77B' : '#2A3242', batStrokeW: curHov ? 3 : 1.4, batTagStroke: curHov ? '#34C77B' : 'rgba(255,255,255,0.1)', histLinkCol: curHov ? '#6EE7A8' : '#34C77B',
      showPulse: !st.drawer, openHistory: open('history'), batEnter: () => this.setState({ hoverBat: true }), batLeave: () => this.setState({ hoverBat: false }),
      timeStr: hhmm(mi), dateFull: fdw(S.day), azStr: nf(az, 1), elStr: nf(el, 1),
      haState: W.ha,
      wxChips: Object.keys(WX).map(k => chip((st.weather || this.weather) === k, WX[k].label, () => this.setState({ weather: k }))),
      dateChips: [['today','Today'],['equinox','Mar equinox'],['solstice','Jun solstice']].map(([k,l]) => chip(st.dateKey === k,l, () => this.setState({dateKey:k,minute:mi}))),
      scrubRight: wide && st.drawer ? (drawerW + 16) + 'px' : '16px',
      ovPos: wide ? 'absolute' : 'static', ovW: wide ? '272px' : 'auto', ovMargin: wide ? '0' : '12px', scrubMargin: wide ? '0 auto' : '12px',
      playing: st.playing, paused: !st.playing,
      togglePlay: () => this.play(), replay: () => this.play(true),
      replayTitle: this.isToday() ? 'Replay today from midnight' : this.isFuture() ? 'Play this day\u2019s forecast from midnight' : 'Replay this day from midnight',
      playTitle: st.playing ? 'Pause' : st.minute == null ? 'Play today from midnight to now' : 'Play from ' + hhmm(mi),
      openPhases: open('phases'),
      goNow: () => this.setState({ minute: null, dateKey: 'today', weather:null, playing: false }),
      barOpen: false,
      // Statistics box (top right): compact by default, expanded with its button; remembered per browser.
      statsOpen: st.statsOpen, statsPos: wide ? 'absolute' : 'static',
      statsTitle: st.range !== 'day' ? this.rangeBounds().label : this.isToday() ? 'Today'
        : this.shownDay() == null ? 'Preview day' : new Date(this.shownDay()).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'}),
      toggleStats: () => { saveStatsOpen(!st.statsOpen); this.setState({statsOpen: !st.statsOpen}); },
      isLiveNow: st.minute == null && this.isToday(), nowLabel: st.minute == null && this.isToday() ? 'Live' : 'Now',
      nowTitle: st.minute == null && this.isToday() ? 'Showing live readings' : 'Back to live readings',
      pvArea: S.pvA, loadLine: S.ld, socLine: S.sl, headPct: (mi / 1440 * 100).toFixed(3) + '%',
      trackDown: e => { this.dragging = true; if (this.state.hovH != null && this.state.range === 'day') this.setState({ hovH: null }); e.currentTarget.setPointerCapture && e.currentTarget.setPointerCapture(e.pointerId); this.setMinuteFromX(e.clientX); },
      trackMove: e => { if (this.dragging) this.setMinuteFromX(e.clientX); else { const r = this.trackRef.current && this.trackRef.current.getBoundingClientRect(); if (r) { const n = this.chartCount || 24, k = clamp(Math.floor((e.clientX - r.left) / r.width * n), 0, n - 1); if (k !== this.state.hovH) this.setState({ hovH: k }); } } },
      trackLeave: () => this.setState({ hovH: null }),
      trackUp: () => { this.dragging = false; },
      scrimOp: !wide && st.drawer ? 1 : 0, scrimPe: !wide && st.drawer ? 'auto' : 'none',
      drawerW: drawerW + 'px', drawerTf: st.drawer ? 'translateX(0)' : 'translateX(105%)',
      closeDrawer: () => this.setState({ drawer: null }),
      tabs: [['Battery history', 'history'], ['Savings', 'savings'], ['Payback', 'payback']].map(([label, k]) => ({ label, go: () => this.setState({ drawer: k }), fg: st.drawer === k ? '#F1F5F9' : '#64748B', line: st.drawer === k ? '#34C77B' : 'transparent' })),
      isHistory: st.drawer === 'history', isPayback: st.drawer === 'payback', isSavings: st.drawer === 'savings', savings: st.drawer === 'savings' ? this.savings() : null,
      paybackSet, openPayback: e => { e.stopPropagation?.(); this.setState({ drawer: 'payback', pbView: 'battery', playing: false }); },
      periodChips: [['day', 'Day'], ['month', 'Month'], ['year', 'Year'], ['all', 'All years'], ['custom', 'Custom']].map(([k, l]) => chip(st.period === k, l, () => this.setState({ period: k, hov: null }))),
      hasNav: H.hasNav, prevOp: H.canPrev ? 1 : 0.3, nextOp: H.canNext ? 1 : 0.3, prev: () => this.navStep(-1), next: () => this.navStep(1),
      hTitle: H.title, hRange: H.range, hNote: H.note, isCustom: st.period === 'custom', cFrom: st.cFrom, cTo: st.cTo,
      setFrom: e => this.setState({ cFrom: e.target.value, hov: null }), setTo: e => this.setState({ cTo: e.target.value, hov: null }),
      noteBg: H.recorded && !H.partial ? 'rgba(52,199,123,0.12)' : 'rgba(245,184,46,0.12)', noteFg: H.recorded && !H.partial ? '#6EE7A8' : '#F5C55A',
      tCh: nf(H.tot[0], 2), tDis: nf(H.tot[1], 2), tRatio: H.tot[0] > 0 && H.tot[1] != null ? nf(H.tot[1] / H.tot[0] * 100, 1) + '%' : '—', tDiff: nf(H.tot.every(x => x != null) ? H.tot[0] - H.tot[1] : null, 2),
      srcLabel: H.recorded ? 'Recorded totals' : 'No recorded data', srcFg: H.recorded ? '#6EE7A8' : '#F5C55A',
      bucketUnit: H.unit, barsLabel: sampleBars ? 'Bars unavailable' : 'Bars: recorded', barsFg: sampleBars ? '#F5C55A' : '#6EE7A8',
      ticks, buckets, hoverText, clearHov: () => this.setState({ hov: null }),
      peakName: H.B[pkC] ? H.B[pkC].name.replace(/ \(.*\)$/, '') : '—', peakVal: H.B[pkC] ? nf(H.B[pkC]?.c, H.B[pkC]?.c < 10 ? 2 : 1) : '—',
      peakXName: H.B[pkX] ? H.B[pkX].name.replace(/ \(.*\)$/, '') : '—', peakXVal: H.B[pkX] ? nf(H.B[pkX]?.x, H.B[pkX]?.x < 10 ? 2 : 1) : '—',
      avgC: nf(avgC, avgC < 10 ? 2 : 1), avgX: nf(avgX, avgX < 10 ? 2 : 1), peakUnit: H.unit,
      isYear, spokes, yTotal: nf(H.tot[0], 0), yLabel: 'charged in ' + st.year,
      top3: top3.map(t => MON[t[1]]).join(', '), top3Share: top3.length ? nf(top3Share * 100, 0) + '%' : '—', lowestM: lowest ? MONF[lowest[1]] : '—',
      pbPicks: [pick('solar', P.solar, '#F5B82E', 'Solar'), pick('battery', P, '#34C77B', 'Battery')], isSolar, isBatteryPb: !isSolar,
      solar, battery, pbName: isSolar ? 'Solar' : 'Battery', pbColor: isSolar ? '#F5B82E' : '#34C77B',
      pbIntro: isSolar ? 'Compared with no solar panels. Solar used in the home is valued at the import price; solar exported or stored in the battery at the export credit.'
        : 'Compared with the same solar installation without a battery. Only the parts of the bill the battery changes are counted.',
      rNet: Q.ready ? (Q.net < 0 ? '\u2212' : '') + nf(Math.abs(Q.net), 0) : '—', netFg: Q.ready && Q.net < 0 ? '#F87171' : '#F8FAFC',
      rPct: Q.ready ? nf(Math.max(0, Q.pct) * 100, 1) + '%' : '—', rPctW: Q.ready ? clamp(Q.pct * 100, 0, 100) + '%' : '0%',
      rRem: Q.ready ? nf(Q.rem, 0) : '—', rBe: Q.ready ? Q.be : '—', rBeSub: Q.ready ? Q.beSub : 'needs the inputs above',
      pMissing: Q.missing.length > 0, missingList: Q.missing.join(', '),
      pCost: isSolar ? st.solCost : st.pCost, pComm: isSolar ? st.solComm : st.pComm, tariffRows, savedLabel: isSolar ? 'Solar saving' : 'Battery saving', canRemoveTariff: st.tariffs.length > 1,
      // Close the current period yesterday and start a new one today with the same prices, ready to edit.
      addTariff: () => this.setState({ tariffs: [...st.tariffs.slice(0, -1), { ...st.tariffs.at(-1), until: st.tariffs.at(-1).until || yesterday }, { ...st.tariffs.at(-1), until: '' }] }),
      currencyOptions: [['', haCurrency ? `${haCurrency} (Home Assistant)` : 'Home Assistant currency'], ...['EUR', 'USD', 'GBP', 'RON', 'CHF', 'PLN', 'HUF', 'CZK', 'SEK', 'NOK', 'DKK', 'AUD', 'CAD']
        .filter(c => c !== haCurrency).map(c => [c, c])].map(([value, label]) => ({ value, label, on: st.pCur === value })),
      setCurrency: e => this.setState({ pCur: e.target.value }),
      setCost: e => this.setState(isSolar ? { solCost: e.target.value } : { pCost: e.target.value }), setComm: e => this.setState(isSolar ? { solComm: e.target.value } : { pComm: e.target.value }),
      fillExample: () => {
        // One period per calendar year from commissioning to now, with prices rising each year.
        const comm = H.first || iso(this.clock.day), y = new Date(this.clock.day).getUTCFullYear();
        const years = []; for (let yr = Math.max(+comm.slice(0, 4), y - 2); yr < y; yr++) years.push(yr);
        const prices = [['0.80', '0.30'], ['1.10', '0.35'], ['1.30', '0.35']].slice(-(years.length + 1));
        const tariffs = prices.map(([imp, exp], i) => ({ until: i < years.length ? `${years[i]}-12-31` : '', imp, exp, pgc: '' }));
        this.setState({ pCost: '22000', pComm: comm, solCost: '28000', solComm: comm, solPre: '', solUp: null, batUp: null, tariffs, sShare: 90, dShare: 100, example: true }); },
      clearInputs: () => this.setState({ pCost: '', pComm: '', solCost: '', solComm: '', solPre: '', solUp: null, batUp: null, tariffs: [blankTariff()], pCur: '', example:false }),
      isExample: st.example,
      sShare: st.sShare, gShare: 100 - st.sShare, dShare: st.dShare,
      setS: e => this.setState({ sShare: +e.target.value }), setD: e => this.setState({ dShare: +e.target.value }),
      basisCh: nf(P.ch, 2), basisDis: nf(P.dis, 2), basisNote: P.basisNote, hasWarn: !!P.warn, warnText: P.warn,
      kAvoided: nf(P.kAv, 0), kForgone: nf(P.kFg, 0), kGrid: nf(P.kGr, 0),
      billWithout: P.avoided != null ? f0(P.avoided - P.forgone) : '—', billWith: P.avoided != null ? f0(P.grid) : '—',
      billWithoutW: P.avoided != null ? clamp((P.avoided - P.forgone) / bw2 * 100, 0, 100) + '%' : '0%', billWithW: P.avoided != null ? clamp(P.grid / bw2 * 100, 0, 100) + '%' : '0%',
      sUsedK: nf(P.solar.kUsed, 0), sExpK: nf(P.solar.kExp, 0), sStoK: nf(P.solar.kSto, 0), sPvK: nf(P.solar.pv, 0),
      sUsedV: money(P.solar.vUsed), sExpV: money(P.solar.vExp), sStoV: money(P.solar.vSto), sNetV: money(P.solar.net),
      sUsedW: P.solar.pv ? clamp(P.solar.kUsed / P.solar.pv * 100, 0, 100) + '%' : '0%', sExpW: P.solar.pv ? clamp(P.solar.kExp / P.solar.pv * 100, 0, 100) + '%' : '0%',
      sStoW: P.solar.pv ? clamp(P.solar.kSto / P.solar.pv * 100, 0, 100) + '%' : '0%',
      sBefK: P.solar.kBefore ? nf(P.solar.kBefore, 0) : '', sBefV: money(P.solar.vBefore), sAllK: nf((P.solar.pv || 0) + (P.solar.kBefore || 0), 0),
      sBasisNote: P.solar.basisNote, sHasWarn: !!P.solar.warn, sWarnText: P.solar.warn, sReady: !!P.solar.ready,
      vAvoided: money(P.avoided), vForgone: P.forgone == null ? '—' : '\u2212' + nf(P.forgone, 0) + ' ' + currency, vGrid: P.grid == null ? '—' : '\u2212' + nf(P.grid, 0) + ' ' + currency, vNet: money(P.net)
    };
  }
