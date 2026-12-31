import { renderView } from './view.js';
import { renderVals } from './scene.js';
import { detailView, drawerTitle, hotspots } from './details.js';
import { historyView, paybackView, stepPeriod } from './history.js';
import { savingsView } from './savings.js';
import { DAY, HOUR, readLive, feedStatus, energyIds, readWeather, watchedIds, wallClock, localInstant, statistics, readings, estimateHour, number, pvArrays, statsOpenSaved, xmasSaved, saveXmas, normalizeTariffs, tariffPeriods, tariffOn, currencyCode } from './data.js';
import { sunPos, RAD, clamp, hhmm, nf } from './sky.js';
import { xmasSeason, TREES, CONTOURS, firBody, treeLights, treeHit, contourLights } from './xmas.js';

const ROOT = new URL('.',import.meta.url);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
const ESCAPE = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const escape = value => String(value ?? '').replace(/[&<>"']/g,char => ESCAPE[char]);
const events = ['click','keydown','pointerdown','pointermove','pointerup','pointercancel','mouseenter','mouseleave','change'];
// Animated flow paths: the PV junction, one per PV array (a0..a5), home, battery and grid.
const flows = {pv:'pvRef',a0:'pvA0Ref',a1:'pvA1Ref',a2:'pvA2Ref',a3:'pvA3Ref',a4:'pvA4Ref',a5:'pvA5Ref',home:'homeRef',bat:'batRef',grid:'gridRef'};
// Older releases called the shapes "generic" (pitched roof) and "mine" (flat roof).
const houseShape = value => ({mine:'flat',generic:'pitched'})[value] || (value === 'flat' ? 'flat' : 'pitched');
const fonts = [['Orbitron','Orbitron-Medium.ttf','500'],['Orbitron','Orbitron-Bold.ttf','700'],['Inter','Inter.ttf','400 700'],['JetBrains Mono','JetBrainsMono.ttf','400 500']];
for (const [family,file,weight] of fonts) {
  const face = new FontFace(family,`url(${new URL(`fonts/${file}`,ROOT)})`,{weight});
  face.load().then(loaded => document.fonts.add(loaded)).catch(() => {});
}

// Keep existing nodes for animation, pointer capture, focus and partially edited inputs.
function updateChildren(parent, nextParent) {
  let current = parent.firstChild;
  for (const next of nextParent.childNodes) {
    if (!current) { parent.append(next.cloneNode(true)); continue; }
    const following = current.nextSibling;
    if (current.nodeName !== next.nodeName || current.namespaceURI !== next.namespaceURI) {
      current.replaceWith(next.cloneNode(true));
    } else if (current.nodeType === Node.ELEMENT_NODE) {
      for (const attr of Array.from(current.attributes)) if (!next.hasAttribute(attr.name)) current.removeAttribute(attr.name);
      for (const attr of next.attributes) {
        if (current.getAttribute(attr.name) !== attr.value) {
          current.setAttributeNS(attr.namespaceURI,attr.name,attr.value);
          if (attr.name === 'value' && current.localName === 'input') current.value = attr.value;
        }
      }
      updateChildren(current,next);
    } else if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
    current = following;
  }
  while (current) { const sibling = current.nextSibling; current.remove(); current = sibling; }
}

class SkyHouse extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:'open'});
    this.mount = document.createElement('main');
    const style = document.createElement('link');
    style.rel = 'stylesheet'; style.href = new URL('sky-house.css',ROOT).href;
    this.shadowRoot.append(style,this.mount);
    this.draft = document.createElement('template');
    this.config = {}; this.overrides = {};
    this.state = {minute:null,dateKey:'today',weather:null,house:'pitched',legendFocus:null,legendPin:null,period:'year',drawer:null,playing:false,hov:null,hovH:null,
      pCost:'',pComm:'',solCost:'',solComm:'',solPre:'',solUp:null,batUp:null,svPeriod:'month',svAt:null,svMetric:null,svHov:null,pbView:'solar',tariffs:normalizeTariffs(),pCur:'',sShare:90,dShare:100,cFrom:'',cTo:'',gridPeriod:'day',range:'day',rangeDay:null,barOpen:false,statsOpen:statsOpenSaved(),xmasLights:xmasSaved()};
    this.arrays = []; this.daily = []; this.solarDaily = []; this.today = []; this.historyHours = new Map(); this.socHours = new Map(); this.groups = {}; this.live = {};
    this.replayDays = new Map(); this.forecast = {source:null,hours:new Map()}; this.gridDaily = []; this.ranges = new Map(); this.chartCount = 24;
    this.memos = new Map(); this.historyVersion = 0;
    this.offsets = Object.fromEntries(Object.keys(flows).map(key => [key,0]));
    for (const [key,ref] of Object.entries(flows)) this[ref] = {key};
    this.trackRef = {key:'track',current:null};
    for (const type of events) this.mount.addEventListener(type,event => this.handleEvent(event),true);
    this.mount.addEventListener('focusout',event => this.finishDate(event.target),true);
    // Pressing a button first completes the field that was being edited, which can move the page.
    // Keep the button in place until it is released, so the click is not lost.
    this.release = () => { if (!this.pressed) return; clearTimeout(this.pressed); this.pressed = null; setTimeout(() => this.schedule()); };
    this.mount.addEventListener('pointerdown',event => {
      if (!event.target.closest?.('button')) return;
      clearTimeout(this.pressed); this.pressed = setTimeout(this.release,1500);
    },true);
  }
  setConfig(config) { this.overrides = {...config}; this.applyConfiguration(); }
  set hass(value) {
    const previous = this._hass;
    this._hass = value;
    if (!previous) { if (this.isConnected) this.loadSettings(); this.schedule(); return; }
    if (previous.config !== value.config || previous.dockedSidebar !== value.dockedSidebar || this.changed(previous.states, value.states)) this.schedule();
  }
  changed(before, after) {
    if (!this.watched) return true;
    for (const id of this.watched) if (before[id] !== after[id]) return true;
    return false;
  }
  set narrow(value) { if (this._narrow !== value) { this._narrow = value; this.schedule(); } }
  get narrow() { return this._narrow; }
  get menuButton() {
    return this.localName === 'clevr-sky-house-panel' && (this._narrow || this._hass?.dockedSidebar === 'always_hidden');
  }
  toggleMenu() { this.dispatchEvent(new Event('hass-toggle-menu', {bubbles:true, composed:true})); }
  /** Open Home Assistant's own dialog for an entity (the weather forecast, for example). */
  moreInfo(entityId) {
    if (entityId) this.dispatchEvent(new CustomEvent('hass-more-info', {bubbles:true, composed:true, detail:{entityId}}));
  }
  memo(name, deps, compute) {
    const cached = this.memos.get(name);
    if (cached && cached.deps.length === deps.length && cached.deps.every((dep,i) => Object.is(dep,deps[i]))) return cached.value;
    const value = compute();
    this.memos.set(name,{deps,value});
    return value;
  }
  get hass() { return this._hass; }
  get zone() { return this.hass?.config?.time_zone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; }
  get clock() { return wallClock(Date.now(),this.zone); }
  getCardSize() { return 12; }
  connectedCallback() {
    this.observer = new ResizeObserver(entries => {
      const width = Math.round(entries[0].contentRect.width);
      const height = Math.max(260,window.innerHeight - Math.max(0,this.getBoundingClientRect().top));
      if (width && (width !== this.state.vw || height !== this.state.vh)) this.setState({vw:width,vh:height});
    });
    this.observer.observe(this);
    this.resize = () => this.setState({vh:Math.max(260,window.innerHeight-Math.max(0,this.getBoundingClientRect().top))});
    window.addEventListener('resize',this.resize);
    for (const type of ['pointerup','pointercancel']) window.addEventListener(type,this.release,true);
    this.interval = setInterval(() => { this.refresh(false); this.schedule(); },30000);
    this.loadSettings();
    this.schedule();
  }
  disconnectedCallback() {
    this.observer?.disconnect();
    window.removeEventListener('resize',this.resize);
    for (const type of ['pointerup','pointercancel']) window.removeEventListener(type,this.release,true);
    clearInterval(this.interval);
    cancelAnimationFrame(this.frame); this.frame=null;
    cancelAnimationFrame(this.motionFrame); this.motionFrame=null;
  }
  applyConfiguration() {
    this.config = {...this.savedMapping,...this.overrides};
    this.state.house = houseShape(this.config.house);
    this.arrays = pvArrays(this.config);
    this.watched = null;
    this.groups = energyIds(this.prefs,this.config,this.hass?.states || {});
    this.schedule();
    if (this.prefsLoaded) this.refresh(true);
  }
  async loadSettings() {
    if (!this.hass || this.loadingSettings) return;
    this.restoreCache();
    this.loadingSettings = true;
    const [settings,prefs] = await Promise.allSettled([
      this.hass.callWS({type:'clevr_energy/settings'}), this.hass.callWS({type:'energy/get_prefs'}),
    ]);
    this.loadingSettings = false;
    this.savedMapping = settings.value?.mapping || {};
    this.prefs = prefs.value;
    this.prefsLoaded = true;
    if (settings.value?.payback && !this.settingsLoaded) {
      const {pImp, pExp, pPgc, ...rest} = settings.value.payback;
      Object.assign(this.state,rest,{tariffs:normalizeTariffs(settings.value.payback)});
    }
    this.settingsLoaded = true;
    this.applyConfiguration();
  }
  setState(update) {
    const next = typeof update === 'function' ? update(this.state) : update;
    const previous = this.state.drawer;
    Object.assign(this.state,next);
    if (next.drawer && !previous) this.returnFocus = this.shadowRoot.activeElement;
    if (Object.hasOwn(next,'drawer') && next.drawer !== previous) this.focusDrawer = next.drawer ? 'open':'close';
    if (this.state.period === 'day' && this.state.drawer === 'history') this.loadDay(this.state.selected ?? this.clock.day);
    this.schedule();
  }
  async save() {
    if (this.saving) return;
    this.saving = true; this.saveStatus = 'Saving…'; this.schedule();
    const keys = ['pCost','pComm','solCost','solComm','solPre','solUp','batUp','tariffs','pCur','sShare','dShare'];
    try {
      await this.hass.callWS({type:'clevr_energy/save_payback',values:Object.fromEntries(keys.map(key => [key,this.state[key]]))});
      this.saveStatus = this.state.example ? 'Saved example assumptions' : 'Saved';
    } catch (error) { this.saveStatus = error?.message || 'Unable to save assumptions'; }
    this.saving = false; this.schedule();
  }
  async refresh(force) {
    if (!this.hass || !this.prefsLoaded || (!force && Date.now() - (this.refreshedAt || 0) < 300000)) return;
    const request = this.refreshRequest = (this.refreshRequest || 0)+1;
    this.refreshedAt = Date.now();
    const zone = this.zone, day = this.clock.day;
    const groups = this.groups;
    const battery = {charge:groups.charge,discharge:groups.discharge};
    const extras = {
      ...this.arrayEnergy(),
      fronius: this.config.fronius_energy ? [this.config.fronius_energy] : this.config.fronius_energy_sources?.length ?
        this.config.fronius_energy_sources : [],
    };
    const all = {...groups,...extras};
    this.historyLoading = true;
    // Keep what is on screen (fresh or from the browser cache) until each new answer arrives.
    if (force) { this.historyHours.clear(); this.historyVersion++; this.dayRequests = new Map(); }
    this.schedule();
    const end = Math.floor(Date.now()/HOUR)*HOUR;
    const socId = this.config.soc_history || this.config.battery_soc;
    const current = () => request === this.refreshRequest;
    const gridGroups = {import:groups.import || [],export:groups.export || []};
    // Each answer is shown as soon as it lands: today's hours first, the long daily series later.
    const hourly = statistics(this.hass,Object.values(all).flat(),localInstant(day,0,zone),end,'hour').then(rows => {
      if (!current()) return;
      this.today = readings(rows,all); this.todayDay = day; this.todayError = false;
      this.historyHours.set(day,this.today); this.historyVersion++; this.historyLoading = false; this.schedule();
    },() => { if (current()) { this.todayError = true; this.historyLoading = false; this.schedule(); } });
    // 5-minute statistics exist from the sensor's first minutes and give a finer preview than hourly means.
    const soc = (socId ? statistics(this.hass,[socId],localInstant(day,0,zone),Date.now(),'5minute',['mean']) : Promise.resolve({})).then(rows => {
      if (!current()) return;
      this.socHours = new Map((rows[socId] || []).filter(row => number(row.mean) != null).map(row => [row.start,number(row.mean)]));
      this.schedule();
    },() => {});
    const forecast = this.hass.callWS({type:'clevr_energy/solar_forecast'}).then(value => {
      const hours = new Map();
      for (const [stamp,wh] of Object.entries(value?.wh_hours || {})) {
        const at = Date.parse(stamp);
        if (Number.isFinite(at) && Number.isFinite(wh)) { const hour = Math.floor(at/HOUR)*HOUR; hours.set(hour,(hours.get(hour) || 0)+wh/1000); }
      }
      this.forecast = {source:value?.source || null,hours}; this.schedule();
    },() => {});
    const gridDaily = statistics(this.hass,Object.values(gridGroups).flat(),localInstant(Date.UTC(2000,0,1),0,zone),end,'day').then(rows => {
      this.gridDaily = readings(rows,gridGroups); this.schedule();
    },() => {});
    // Daily solar production and export since the first record, for the solar payback.
    const solarGroups = {pv:groups.pv || [],export:groups.export || [],...this.arrayEnergy()};
    const solarDaily = statistics(this.hass,Object.values(solarGroups).flat(),localInstant(Date.UTC(2000,0,1),0,zone),end,'day').then(rows => {
      if (current()) { this.solarDaily = readings(rows,solarGroups); this.schedule(); }
    },() => {});
    const daily = statistics(this.hass,Object.values(battery).flat(),localInstant(Date.UTC(2000,0,1),0,zone),end,'day').then(rows => {
      if (!current()) return;
      this.historyError = ''; this.daily = readings(rows,battery);
      if (!this.state.cFrom) {
        this.state.cFrom = this.daily.length ? new Date(wallClock(this.daily[0].at,zone).day).toISOString().slice(0,10) : '';
        this.state.cTo = new Date(day).toISOString().slice(0,10);
      }
      this.schedule();
    },() => { if (current()) { this.historyError = 'Recorder battery statistics are unavailable.'; this.schedule(); } });
    if (this.state.range !== 'day') this.loadRange();
    await Promise.allSettled([hourly,soc,forecast,gridDaily,solarDaily,daily]);
    if (current()) { this.recordsReady = true; this.schedule(); this.saveCache(); }
  }
  /** Browser storage key; a dashboard card with its own entity overrides keeps a separate copy. */
  cacheKey() {
    const text = JSON.stringify(this.overrides || {});
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
    return 'clevr-energy-cache:' + hash.toString(36);
  }
  /** Keep the last settings and today's history so the next visit draws the bars at once. */
  saveCache() {
    try {
      localStorage.setItem(this.cacheKey(),JSON.stringify({v:2,saved:Date.now(),zone:this.zone,day:this.todayDay,
        mapping:this.savedMapping,prefs:this.prefs,today:this.today,soc:[...this.socHours],
        forecast:{source:this.forecast.source,hours:[...this.forecast.hours]},gridDaily:this.gridDaily}));
    } catch { /* storage full or blocked: the panel simply loads fresh next time */ }
  }
  /** Draw from the browser copy while the fresh data loads. Only today's copy is used. */
  restoreCache() {
    if (this.restored || !this.hass) return;
    this.restored = true;
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem(this.cacheKey()) || 'null'); } catch { cache = null; }
    if (cache?.v !== 2 || cache.zone !== this.zone || !cache.mapping) return;
    this.savedMapping = cache.mapping; this.prefs = cache.prefs;
    this.applyConfiguration();
    if (cache.day === this.clock.day && Array.isArray(cache.today)) {
      this.today = cache.today; this.todayDay = cache.day; this.historyHours.set(cache.day,this.today); this.historyVersion++;
      this.socHours = new Map(cache.soc || []);
    }
    this.forecast = {source:cache.forecast?.source || null,hours:new Map(cache.forecast?.hours || [])};
    this.gridDaily = cache.gridDaily || [];
    this.schedule();
  }
  async loadDay(day) {
    if (!this.hass || !this.prefsLoaded || this.historyHours.has(day)) return;
    this.dayRequests ??= new Map();
    const requests = this.dayRequests;
    if (requests.has(day)) return;
    const ids = {charge:this.groups.charge,discharge:this.groups.discharge};
    requests.set(day,true); this.dayLoading = true; this.dayError = '';
    try {
      const rows = await statistics(this.hass,Object.values(ids).flat(),localInstant(day,0,this.zone),
        Math.min(localInstant(day+DAY,0,this.zone),Math.floor(Date.now()/HOUR)*HOUR),'hour');
      if (requests === this.dayRequests) { this.historyHours.set(day,readings(rows,ids)); this.historyVersion++; }
    } catch { if(requests === this.dayRequests) this.dayError = 'Hourly battery statistics are unavailable.'; }
    requests.delete(day); if(requests === this.dayRequests) this.dayLoading = !!requests.size;
    this.schedule();
  }
  /** The calendar day being shown: today, a replayed day, or null for the solstice/equinox demos. */
  shownDay() {
    const key = this.state.dateKey;
    return key === 'today' ? this.clock.day : key?.startsWith('d:') ? Number(key.slice(2)) : null;
  }
  isToday() { return this.state.dateKey === 'today'; }
  isFuture() { const day = this.shownDay(); return day != null && day > this.clock.day; }
  /** Local days covered by the solar forecast, each with its total kWh. */
  forecastDays() {
    return this.memo('forecastDays',[this.forecast,this.zone],() => {
      const days = new Map();
      for (const [at,kwh] of this.forecast.hours) { const day = wallClock(at,this.zone).day; days.set(day,(days.get(day) || 0)+kwh); }
      return days;
    });
  }
  /** Grid export and import per calendar period, from daily Recorder statistics (today counts completed hours). */
  gridTotals() {
    return this.memo('gridTotals',[this.gridDaily,this.clock.day,this.zone],() => {
      const today = this.clock.day, date = new Date(today);
      const starts = {day:today, week:today - ((date.getUTCDay()+6)%7)*DAY, month:Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1),
        year:Date.UTC(date.getUTCFullYear(),0,1), all:-Infinity};
      const totals = Object.fromEntries(Object.keys(starts).map(key => [key,{exp:0,imp:0,known:false}]));
      for (const row of this.gridDaily) {
        const day = wallClock(row.at,this.zone).day;
        for (const [key,start] of Object.entries(starts)) if (day >= start && day <= today) {
          if (row.export != null) { totals[key].exp += row.export; totals[key].known = true; }
          if (row.import != null) { totals[key].imp += row.import; totals[key].known = true; }
        }
      }
      return totals;
    });
  }
  forecastAt(day, hour) { return this.forecast.hours.get(localInstant(day,hour*60,this.zone)) ?? null; }
  dayRows(day) { return day === this.todayDay ? this.today : this.replayDays.get(day)?.rows || []; }
  daySoc(day) { return day === this.clock.day ? this.socHours : this.replayDays.get(day)?.soc || new Map(); }
  setDay(day) {
    if (day === this.clock.day) { this.setState({dateKey:'today',minute:null,playing:false}); return; }
    if (day > this.clock.day) {
      // Future days show the solar forecast only.
      if (this.forecastDays().has(day)) this.setState({dateKey:`d:${day}`,minute:this.state.minute ?? 720,playing:false});
      return;
    }
    this.setState({dateKey:`d:${day}`,minute:this.state.minute ?? 720,playing:false});
    this.loadReplayDay(day);
  }
  async loadReplayDay(day) {
    if (!this.hass || !this.prefsLoaded || this.replayDays.has(day)) return;
    const record = {rows:[],soc:new Map(),loading:true};
    this.replayDays.set(day,record); this.schedule();
    const zone = this.zone, start = localInstant(day,0,zone), end = localInstant(day+DAY,0,zone);
    const all = {...this.groups,...this.arrayEnergy()};
    const socId = this.config.soc_history || this.config.battery_soc;
    // 5-minute statistics are kept about 10 days; older days use hourly means.
    const socPeriod = Date.now() - start < 9*DAY ? '5minute' : 'hour';
    const [rows,soc] = await Promise.allSettled([statistics(this.hass,Object.values(all).flat(),start,end,'hour'),
      socId ? statistics(this.hass,[socId],start,end,socPeriod,['mean']) : Promise.resolve({})]);
    record.rows = rows.status === 'fulfilled' ? readings(rows.value,all) : [];
    record.error = rows.status === 'rejected';
    record.soc = new Map(soc.status === 'fulfilled' ? (soc.value[socId] || []).filter(row => number(row.mean) != null).map(row => [row.start,number(row.mean)]) : []);
    record.loading = false;
    this.schedule();
  }
  /** Week / month / year view of the bottom chart: bounds, labels and bar index for a day. */
  rangeBounds(range = this.state.range, anchor = this.state.rangeDay ?? this.clock.day) {
    const date = new Date(anchor), y = date.getUTCFullYear(), m = date.getUTCMonth();
    const fmt = (options, day) => new Intl.DateTimeFormat(undefined, {...options, timeZone:'UTC'}).format(new Date(day));
    if (range === 'week') {
      const start = anchor - ((date.getUTCDay()+6)%7)*DAY;
      return {range,start,end:start+7*DAY,count:7,index:day => Math.round((day-start)/DAY),dayOf:i => start+i*DAY,
        label:`${fmt({day:'numeric',month:'short'},start)} – ${fmt({day:'numeric',month:'short'},start+6*DAY)}`,short:`Week ${isoWeek(start)}`,
        ticks:Array.from({length:7},(_,i) => fmt({weekday:'short'},start+i*DAY))};
    }
    if (range === 'month') {
      const start = Date.UTC(y,m,1), end = Date.UTC(y,m+1,1), count = Math.round((end-start)/DAY);
      return {range,start,end,count,index:day => Math.round((day-start)/DAY),dayOf:i => start+i*DAY,
        label:fmt({month:'long',year:'numeric'},start),short:fmt({month:'short'},start),
        ticks:Array.from({length:count},(_,i) => [0,6,13,20,27].includes(i) ? String(i+1) : '')};
    }
    const start = Date.UTC(y,0,1);
    return {range:'year',start,end:Date.UTC(y+1,0,1),count:12,index:day => new Date(day).getUTCMonth(),dayOf:i => Date.UTC(y,i,1),
      label:String(y),short:String(y),ticks:Array.from({length:12},(_,i) => fmt({month:'narrow'},Date.UTC(y,i,1)))};
  }
  setRange(range) {
    if (range === 'day') { this.setState({range:'day'}); return; }
    const anchor = this.state.range === 'day' ? this.shownDay() ?? this.clock.day : this.state.rangeDay ?? this.clock.day;
    this.setState({range,rangeDay:this.rangeBounds(range,Math.min(anchor,this.clock.day)).start,playing:false,hovH:null});
    this.loadRange();
  }
  shiftRange(direction) {
    const b = this.rangeBounds(), date = new Date(b.start);
    const next = b.range === 'week' ? b.start + direction*7*DAY : b.range === 'month'
      ? Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+direction,1) : Date.UTC(date.getUTCFullYear()+direction,0,1);
    if (next > this.clock.day) return;
    this.setState({rangeDay:next,hovH:null}); this.loadRange();
  }
  /** Daily (week, month) or monthly (year) statistics for the shown range; ranges that include today refresh every 5 minutes. */
  async loadRange() {
    if (!this.hass || !this.prefsLoaded) return;
    const b = this.rangeBounds(), key = `${b.range}:${b.start}`, cached = this.ranges.get(key);
    const current = b.end > this.clock.day;
    if (cached && (cached.loading || !current || Date.now() - cached.at < 300000)) return;
    const record = {rows:cached?.rows || [],loading:true,at:Date.now()};
    this.ranges.set(key,record); this.schedule();
    const all = {...this.groups,...this.arrayEnergy()};
    try {
      const stats = await statistics(this.hass,Object.values(all).flat(),localInstant(b.start,0,this.zone),
        current ? Math.floor(Date.now()/HOUR)*HOUR : localInstant(b.end,0,this.zone),b.range === 'year' ? 'month' : 'day');
      record.rows = readings(stats,all); record.error = false;
    } catch { record.error = true; }
    record.loading = false; record.at = Date.now();
    this.schedule();
  }
  rangeChart(state) {
    const b = this.rangeBounds(), record = this.ranges.get(`${b.range}:${b.start}`);
    if (!record) this.loadRange();
    this.chartCount = b.count;
    const series = Array(b.count).fill(null);
    for (const row of record?.rows || []) {
      const i = b.index(wallClock(row.at,this.zone).day);
      const sample = i >= 0 && i < b.count ? this.estimateHour(row) : null;
      if (sample) series[i] = sample;
    }
    const above = Math.max(.2,...series.map(o => o?.home ?? 0)), below = Math.max(.05,...series.map(o => o ? o.c+o.e : 0));
    const up = Math.round(clamp(above/(above+below),.25,.85)*110);
    const scale = Math.min(up/above,(110-up)/below), px = x => `${(x ?? 0)*scale}px`;
    const hours = series.map((o,i) => ({s:px(o?.split ? 0 : o?.s),parts:this.solarParts(o,px),b:px(o?.b),g:px(o?.g),c:px(o?.c),e:px(o?.e),f:'0px',
      op:o ? 1 : .32,bg:state.hovH === i ? 'rgba(255,255,255,.08)' : 'transparent'}));
    const all = series.filter(Boolean);
    const total = key => all.reduce((a,row) => a+(row[key] ?? 0),0);
    const name = i => new Intl.DateTimeFormat(undefined, b.range === 'year' ? {month:'long',year:'numeric',timeZone:'UTC'}
      : {weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(b.dayOf(i)));
    const hov = state.hovH == null ? null : series[state.hovH];
    const hourInfo = state.hovH != null && state.hovH < b.count
      ? `${name(state.hovH)} · ` + (hov ? `${kwhText(hov.pv)} solar · ${kwhText(hov.home)} home · ${kwhText(hov.imported)} imported · ${kwhText(hov.exported)} exported · tap to open` : 'No data')
      : record?.loading && !all.length ? 'Loading…' : record?.error ? 'Statistics for this period are unavailable'
      : all.length ? `${b.label} · ${kwhText(total('pv'))} solar · ${kwhText(total('home'))} home` : 'No energy data for this period';
    const tip = state.hovH != null && state.hovH < b.count ? this.barCard(state.hovH,b.count,hov,null,name(state.hovH),
      b.range !== 'year' && b.dayOf(state.hovH) === this.clock.day ? 'So far' : null,
      hov ? (b.range === 'year' ? 'Click to open this month' : b.dayOf(state.hovH) <= this.clock.day ? 'Click to open this day' : '') : 'No recorded energy') : null;
    return {hours,zeroPx:`${up}px`,upMaxL:nf(up/scale,1),dnMaxL:nf((110-up)/scale,1),hourInfo,barTip:tip,chartSplit:all.some(o => o.split),
      hasForecast:false,forecastSource:null,summary:this.daySummary(all),todayHint:null,tomorrowHint:null,rangeTicks:b.ticks};
  }
  /** Tap on a week/month bar opens that day; on a year bar, that month. */
  openRangeBar(i) {
    const b = this.rangeBounds();
    if (i < 0 || i >= b.count) return;
    if (b.range === 'year') { this.setState({range:'month',rangeDay:b.dayOf(i),hovH:null}); this.loadRange(); return; }
    const day = b.dayOf(i);
    if (day > this.clock.day) return;
    this.setState({range:'day',hovH:null}); this.setDay(day);
  }
  /** Date picker values for the bottom bar. */
  dateNav() {
    const day = this.shownDay(), today = this.clock.day, iso = d => new Date(d).toISOString().slice(0,10);
    const first = this.daily.length ? wallClock(this.daily[0].at,this.zone).day : today - 365*DAY;
    const current = day ?? today;
    const last = Math.max(today,...[...this.forecastDays().keys()]);
    return {hasDateNav: day != null, dateValue: iso(current), dateMin: iso(first), dateMax: iso(last),
      canPrev: current > first, canNext: current < last,
      prevDay: () => this.setDay(current - DAY), nextDay: () => this.setDay(current + DAY),
      onDate: event => { const value = Date.parse(`${event.target.value}T00:00:00Z`); if (Number.isFinite(value)) this.setDay(Math.max(first,value)); }};
  }
  /** Energy counters per PV array (statistics groups a0, a1, ...). A partly metered array gets none. */
  arrayEnergy() {
    return Object.fromEntries(this.arrays.map(a => [a.id, a.energy_complete === false ? [] : a.energy]));
  }
  solarDay() {
    const zone = this.zone, d = this.clock.day, now = new Date(d), year = now.getUTCFullYear();
    const day = this.state.dateKey === 'solstice' ? Date.UTC(year,5,21) : this.state.dateKey === 'equinox' ? Date.UTC(year,2,20) : this.shownDay() ?? d;
    const lat = this.hass?.config?.latitude ?? 0, lon = this.hass?.config?.longitude ?? 0;
    const key = `${day}|${zone}|${lat}|${lon}`;
    if (this.sunDay?.key === key) return this.sunDay;
    const midnight = localInstant(day,0,zone);
    const n = Math.round((day-Date.UTC(year,0,1))/DAY)+1;
    const tz = (day-midnight)/HOUR;
    const points = Array.from({length:1440},(_,i) => sunPos(n,tz,i,lat,lon));
    let rise = points.findIndex(p => p.el > -.83), set = points.findLastIndex(p => p.el > -.83);
    const sun = this.hass?.states?.[this.config.sun || 'sun.sun']?.attributes;
    const next = key => {
      const parsed = Date.parse(sun?.[key]);
      return Number.isFinite(parsed) ? wallClock(parsed,zone) : null;
    };
    const rising = next('next_rising'), setting = next('next_setting');
    if (rising?.day === day) rise = rising.minute;
    if (setting?.day === day) set = setting.minute;
    const maxEl = Math.max(...points.map(p => p.el));
    const arc = points.filter((p,i) => i%4===0 && p.el>-2).map(p => this.toXY(p.el,p.az,maxEl).map(n => n.toFixed(1)).join(' ')).join(' L');
    this.sunDay = {key,day,points,rise:rise<0?null:rise,set:set<0?null:set,maxEl,arc:arc?'M'+arc:''};
    return this.sunDay;
  }
  toXY(el, az, maxEl) {
    const x = 800 + 760*Math.tanh((az-180)/70);
    const y = el>0 ? 560-Math.sin(el*RAD)/Math.sin(Math.max(5,maxEl)*RAD)*(380+60*maxEl/70) : 560-el*8;
    return [x,y];
  }
  estimateHour(row) {
    const sample = estimateHour(row,Boolean(this.groups.export?.length),this.arrays.length);
    // The local day, so money can use the tariff in force on it.
    if (sample) sample.day = wallClock(row.at,this.zone).day;
    return sample;
  }
  previewSoc(minute, day = this.clock.day) {
    const soc = this.daySoc(day);
    if (!soc.size) return null;
    const at = localInstant(day,Math.floor(minute/5)*5,this.zone);
    if (soc.has(at)) return soc.get(at);
    const hour = localInstant(day,Math.floor(minute/60)*60,this.zone);
    const values = [...soc].filter(([start]) => start >= hour && start < hour+HOUR).map(([,mean]) => mean);
    return values.length ? values.reduce((a,b) => a+b,0)/values.length : null;
  }
  previewReading(minute) {
    const day = this.shownDay();
    if (day != null && day > this.clock.day) {
      const kwh = this.forecastAt(day,Math.floor(minute/60));
      return {pv:kwh == null ? null : kwh*1000,forecast:true};
    }
    if (day == null || (this.isToday() && this.todayDay !== this.clock.day)) return {};
    // The current hour has no completed statistics yet: up to now, show the live readings.
    const now = this.clock.minute;
    if (this.isToday() && Math.floor(minute/60) === Math.floor(now/60) && minute <= now) return {...this.live};
    const soc = this.previewSoc(minute,day);
    const row = this.dayRows(day).find(r => Math.floor(wallClock(r.at,this.zone).minute/60) === Math.floor(minute/60));
    if (!row) return {soc};
    const bag = this.estimateHour(row);
    return {soc,
      pv:row.pv == null ? null : row.pv*1000, pvA:this.arrays.map(a => row[a.id] == null ? null : row[a.id]*1000),
      home:bag ? bag.home*1000 : null, bat:row.charge != null && row.discharge != null ? (row.charge-row.discharge)*1000:null,
      grid:row.import != null && row.export != null ? (row.import-row.export)*1000:null};
  }
  hourChart(S, state) {
    if (state.range !== 'day') return this.rangeChart(state);
    this.chartCount = 24;
    const series = Array(24).fill(null);
    const day = this.shownDay(), today = this.isToday();
    const rows = day == null ? [] : this.dayRows(day);
    for (const row of rows) {
      const hour = Math.floor(wallClock(row.at,this.zone).minute/60);
      const sample = this.estimateHour(row);
      if (sample && series[hour]) for (const k of Object.keys(sample))
        series[hour][k] = k === 'split' ? series[hour][k] && sample[k] : k === 'day' ? sample[k] : (series[hour][k] ?? 0) + (sample[k] ?? 0);
      else if (sample) series[hour] = {...sample};
    }
    // Forecast for hours after the last completed one (today only).
    const forecast = Array(24).fill(null);
    if (this.isFuture()) for (let h = 0; h < 24; h++) forecast[h] = this.forecastAt(day,h);
    else if (today && this.forecast.hours.size) {
      const lastDone = series.findLastIndex(Boolean);
      for (let h = Math.max(lastDone+1,Math.floor(this.clock.minute/60)); h < 24; h++) {
        const kwh = this.forecast.hours.get(localInstant(this.clock.day,h*60,this.zone));
        if (kwh != null) forecast[h] = kwh;
      }
    }
    const above = Math.max(.2,...series.map(o => o?.home ?? 0),...forecast.map(f => f ?? 0));
    const below = Math.max(.05,...series.map(o => o ? o.c+o.e : 0));
    const up = Math.round(clamp(above/(above+below),.25,.85)*110);
    const scale = Math.min(up/above,(110-up)/below), px = x => `${(x ?? 0)*scale}px`;
    const split = series.some(o => o?.split);
    // Hours without a per-array split keep the plain solar colour.
    const hours = series.map((o,i) => ({s:px(o?.split ? 0 : o?.s),parts:this.solarParts(o,px),
      b:px(o?.b),g:px(o?.g),c:px(o?.c),e:px(o?.e),f:forecast[i] == null || o ? '0px' : px(forecast[i]),
      op:o || forecast[i] != null ? 1 : .32,bg:state.hovH===i?'rgba(255,255,255,.08)':'transparent'}));
    const hour = state.hovH == null ? null : series[state.hovH];
    const all = series.filter(Boolean);
    const total = key => all.reduce((a,b) => a+(b[key] ?? 0),0);
    const forecastLeft = forecast.reduce((a,f) => a+(f ?? 0),0);
    const hovForecast = state.hovH == null ? null : forecast[state.hovH];
    const hourInfo = state.hovH != null ? `${hhmm(state.hovH*60)} · ${hour ? `${nf(hour.home,2)} kWh home · ${nf(hour.pv,2)} solar · ${nf(hour.c,2)} stored · ${nf(hour.e,2)} exported`
      : hovForecast != null ? `${nf(hovForecast,2)} kWh solar forecast` : 'No completed data'}`
      : all.length ? `Recorded hours · ${nf(total('home'),1)} kWh home · ${nf(total('pv'),1)} solar` + (forecastLeft > .05 ? ` · ${nf(forecastLeft,1)} kWh forecast to come` : '')
      : this.isFuture() ? (forecastLeft > 0 ? `Solar forecast · ${nf(forecastLeft,1)} kWh` + (this.forecast.source ? ` · ${this.forecast.source}` : '') : 'No forecast for this day')
      : this.replayDays.get(day)?.loading ? 'Loading this day…' : (today ? this.todayError : this.replayDays.get(day)?.error) ? 'Statistics for this day are unavailable' : 'No completed hourly energy data';
    let tip = null;
    if (state.hovH != null) {
      const h = state.hovH, fc = hour ? null : hovForecast;
      tip = this.barCard(h,24,hour,fc,`${hhmm(h*60)} \u2013 ${hhmm((h+1)*60)}`,
        hour ? 'Recorded' : fc != null ? 'Forecast' : null,
        hour ? '' : fc != null ? (this.forecast.source ? `Forecast from ${this.forecast.source}` : '') : today && h >= Math.floor(this.clock.minute/60) ? 'Not recorded yet' : 'No recorded energy');
    }
    return {hours,zeroPx:`${up}px`,upMaxL:nf(up/scale,1),dnMaxL:nf((110-up)/scale,1),hourInfo,barTip:tip,chartSplit:split,hasForecast:forecast.some(f => f != null),
      forecastSource:this.forecast.source,summary:this.isFuture() ? null : this.daySummary(all),todayHint:this.todayHint(today,series,forecastLeft),tomorrowHint:this.tomorrowHint(today),
      chartLoading:Boolean(today && this.historyLoading && !this.today.length)};
  }
  /**
   * The hover card for one bar: where that hour's (or day's) energy came from and went, with the same
   * colour squares as the bar. o is the estimated sample, fc the solar forecast in kWh.
   */
  barCard(i, count, o, fc, title, tag, foot) {
    const kwh = v => v >= 100 ? nf(v,0) : v >= 10 ? nf(v,1) : nf(v,2);
    const row = (name, v, sw) => v != null && v >= .005 ? {name, val:kwh(v), sw} : null;
    const solid = c => `background:${c}`, ring = (fill, edge) => `background:${fill};box-shadow:inset 0 0 0 1.5px ${edge}`;
    const sections = [];
    if (o) {
      const solarRows = o.split ? this.arrays.map(a => row(a.name, o['s'+a.i], solid(a.col))) : [row('Solar', o.s, solid('#F5B82E'))];
      sections.push({label:'\u2191 Into the home', total:kwh(o.home),
        rows:[...solarRows, row('Battery', o.b, solid('#34C77B')), row('Grid', o.g, solid('#4C9AFF'))].filter(Boolean)});
      const surplus = (o.c ?? 0) + (o.e ?? 0);
      sections.push({label:'\u2193 Surplus', total:kwh(surplus),
        rows:[row('Into the battery', o.c, ring('#1F7A4D','#34C77B')), row('Exported', o.e, ring('#2B4F86','#4C9AFF'))].filter(Boolean)});
      const produced = this.arrays.length > 1 ? this.arrays.map(a => row(a.name, o['k'+a.i], solid(a.col))).filter(Boolean) : [];
      sections.push({label:'\u2600 Solar produced', total:kwh(o.pv ?? 0), rows:produced, bare:true});
      sections.push({label:'Imported from grid', total:kwh(o.imported ?? 0), rows:[], bare:true});
    }
    if (fc != null) sections.push({label:'Forecast', total:'', rows:[{name:'Solar forecast', val:kwh(fc), sw:'', dashed:true}]});
    const pct = (i + .5) / count * 100;
    return {title, tag, foot, empty:!sections.length, sections,
      left:`${pct}%`, shift: pct < 18 ? '-14px' : pct > 82 ? 'calc(-100% + 14px)' : '-50%'};
  }
  /** Christmas decorations: the option (auto, on, off) and, on auto, today's date in the Home Assistant time zone. */
  isXmas() { return xmasSeason(this.clock.day, this.config.seasonal || 'auto'); }
  /** View values for the Christmas decorations: SVG for the trees and the house lights, and their toggles. */
  xmasView(flat, snow) {
    if (!this.isXmas()) return {xmas: false};
    const lights = this.state.xmasLights;
    const keyed = go => e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    const trees = TREES.map((t, i) => {
      const lit = !!lights.trees[i], go = () => this.toggleXmas('tree', i);
      return {body: firBody(t, snow), lights: treeLights(t, lit), hit: treeHit(t), lit, go, key: keyed(go),
        label: lit ? 'Switch off the Christmas tree lights' : 'Light up the Christmas tree'};
    });
    const house = CONTOURS[flat ? 'flat' : 'pitched'], d = house.d, go = () => this.toggleXmas('house');
    return {xmas: true, xmasTrees: trees,
      xmasHouse: {lights: contourLights(house, lights.house), d, lit: lights.house, go, key: keyed(go),
        label: lights.house ? 'Switch off the house lights' : 'Light up the house'}};
  }
  /** Light or unlight one tree, or the house; remembered in this browser. */
  toggleXmas(part, i) {
    const cur = this.state.xmasLights, next = {trees: [...cur.trees], house: cur.house};
    if (part === 'house') next.house = !next.house; else next.trees[i] = !next.trees[i];
    saveXmas(next); this.setState({xmasLights: next});
  }
  /** One bar segment per PV array: its share of the solar used in the home. */
  solarParts(o, px) {
    return this.arrays.map(a => ({h:px(o?.split ? o['s'+a.i] : 0),col:a.col,k:'a'+a.i}));
  }
  /**
   * Today's whole forecast, from midnight to midnight, while there is still sun to come. Some providers drop the
   * hours that have passed: those count as produced.
   */
  todayHint(today, series, left) {
    if (!today || !(left > .05)) return null;
    let total = 0;
    for (let h = 0; h < 24; h++) total += this.forecastAt(this.clock.day,h) ?? series[h]?.pv ?? 0;
    return {label:`Today: ${nf(total,1)} kWh forecast`,
      title:`Solar forecast for the whole day, ${nf(left,1)} kWh of it still to come` + (this.forecast.source ? ` · ${this.forecast.source}` : '')};
  }
  /** Tomorrow's forecast, one tap away from today's chart. */
  tomorrowHint(today) {
    if (!today) return null;
    const tomorrow = this.clock.day + DAY, total = this.forecastDays().get(tomorrow);
    return total > 0 ? {label:`Tomorrow: ${nf(total,1)} kWh forecast`,go:() => this.setDay(tomorrow)} : null;
  }
  /** Day totals from completed hours: self-sufficiency, self-consumption, grid exchange and its value. */
  daySummary(all) {
    if (!all.length) return null;
    const total = key => all.reduce((a,b) => a+(b[key] ?? 0),0);
    const home = total('home'), pv = total('pv'), imported = total('imported'), exported = total('exported');
    const st = this.state, currency = currencyCode(st,this.hass);
    const {periods, problems} = tariffPeriods(st.tariffs);
    const arrays = this.arrays;
    const split = arrays.length > 1 && all.some(row => row.split);
    const items = [
      {label:'Solar',value:kwhText(pv),tone:'sol',title:'Solar energy produced'},
      ...split ? arrays.map(a => ({label:a.name,value:kwhText(total('k'+a.i)),col:a.col,title:`${a.name} · ${a.label || 'solar'}`})) : [],
      {label:'Self-sufficiency',value:home > 0 ? `${nf(clamp(1-imported/home,0,1)*100,0)}%` : '—',title:'Share of home use not taken from the grid'},
      {label:'Self-consumption',value:pv > 0 ? `${nf(clamp((pv-exported)/pv,0,1)*100,0)}%` : '—',title:'Share of solar used in the house or stored'},
      {label:'Imported',value:kwhText(imported),tone:'imp'},{label:'Exported',value:kwhText(exported),tone:'exp'},
    ];
    if (!problems.length) {
      // Each hour or day at the tariff in force on its date.
      let net = 0;
      const used = new Set();
      for (const row of all) {
        const p = tariffOn(periods,row.day ?? this.clock.day); used.add(p);
        net += (row.exported ?? 0)*p.exp - (row.imported ?? 0)*p.imp;
      }
      const one = used.size === 1 ? [...used][0] : null;
      items.push({label:'Grid balance',tone:net >= 0 ? 'exp' : 'imp',value:`${net >= 0 ? '+' : '\u2212'}${nf(Math.abs(net),2)} ${currency}`.trim(),
        title:one ? `Export ${nf(exported,1)} kWh × ${one.exp} − import ${nf(imported,1)} kWh × ${one.imp}, using the Payback tariffs`
          : `Export and import valued at the Payback tariff of each day (${used.size} tariff periods)`});
    }
    return items;
  }
  setMinuteFromX(x) {
    const r = this.trackRef.current?.getBoundingClientRect();
    if (this.state.range !== 'day') { if (r?.width) this.openRangeBar(Math.floor((x-r.left)/r.width*this.chartCount)); this.dragging = false; return; }
    if (r?.width) this.setState({minute:clamp((x-r.left)/r.width*1440,0,1439),playing:false});
  }
  /** Play from the scrubber position; from live, or from the end of today's data, start at midnight. */
  play(restart = false) {
    const st = this.state;
    if (st.playing && !restart) { this.setState({playing:false}); return; }
    const today = this.isToday(), now = this.clock.minute;
    const atEnd = st.minute == null || (today ? st.minute >= now - 1 : st.minute >= 1438);
    this.playTime = 0;
    this.setState({playing:true, minute: restart || atEnd ? 0 : st.minute});
  }
  activate(event,fn) { if (['Enter',' '].includes(event.key)) { event.preventDefault(); fn(); } }
  trackKeys(event) {
    if (this.state.range !== 'day') {
      const k = this.state.hovH ?? -1, next = {ArrowRight:k+1,ArrowLeft:k-1}[event.key];
      if (next != null) { event.preventDefault(); this.setState({hovH:clamp(next,0,this.chartCount-1)}); }
      else if (event.key === 'Enter' && this.state.hovH != null) { event.preventDefault(); this.openRangeBar(this.state.hovH); }
      return;
    }
    const current = this.state.minute ?? this.clock.minute;
    const value = {ArrowRight:current+15,ArrowLeft:current-15,Home:0,End:1439}[event.key];
    if (value == null) return;
    event.preventDefault(); this.setState({minute:clamp(value,0,1439),playing:false});
  }
  navStep(direction) {
    const view = this.history();
    if (direction<0 ? !view.canPrev : !view.canNext) return;
    this.setState({selected:stepPeriod(this.state,this.clock.day,direction),hov:null});
  }
  schedule() {
    if (!this.isConnected || this.frame != null) return;
    this.frame=requestAnimationFrame(() => {this.frame=null;if (!this.pressed) this.render();});
  }
  /**
   * Browsers report a typed date after every digit (year 2, 20, 202, 2024). Hold those reports until the field is
   * left or Enter is pressed. A day picked in the calendar is reported at once.
   */
  holdDate(event) {
    const node = event.target;
    if (node?.localName !== 'input' || node.type !== 'date') return false;
    if (event.type === 'pointerdown') this.typedDate = null;
    else if (event.type === 'keydown') {
      if (event.key === 'Enter') this.finishDate(node);
      else if (!event.altKey && /^(\d|Backspace|Delete|ArrowUp|ArrowDown)$/.test(event.key)) this.typedDate = node;
      else if (!['Tab','Shift','ArrowLeft','ArrowRight'].includes(event.key)) this.typedDate = null;
    } else if (event.type === 'change' && this.typedDate === node) { this.dateChanged = true; return true; }
    return false;
  }
  finishDate(node) {
    if (this.typedDate !== node || !node) return;
    const changed = this.dateChanged;
    this.typedDate = null; this.dateChanged = false;
    if (!changed || !node.isConnected) return;
    const [year,rest] = [parseInt(node.value,10),node.value.slice(4)];
    if (year < 100) node.value = `${2000+year}${rest}`;
    else if (year < 1990) { node.value = node.getAttribute('value') || ''; return; }
    node.dispatchEvent(new Event('change',{bubbles:true}));
  }
  handleEvent(event) {
    if (this.holdDate(event)) return;
    if (event.type === 'keydown' && event.key === 'Escape' && this.state.drawer) { this.setState({drawer:null}); return; }
    const attr = `data-on${event.type}`;
    for (const node of event.composedPath()) {
      if (node === this.mount) break;
      const id = node.getAttribute?.(attr);
      if (id == null) continue;
      if (['mouseenter','mouseleave'].includes(event.type) && event.target!==node) return;
      const handler = this.handlers[id];
      if (handler) handler(new Proxy(event,{get:(target,key) => {
        if (key === 'currentTarget') return node;
        const value = Reflect.get(target,key,target);
        return typeof value === 'function' ? value.bind(target) : value;
      }}));
      return;
    }
  }
  render() {
    const states = this.hass?.states || {};
    this.live = readLive(states,this.config);
    this.feed = feedStatus(states,this.config);
    this.weatherInfo = readWeather(states,this.config);
    this.weather = this.weatherInfo.kind;
    this.watched = new Set([...watchedIds(this.config), this.weatherInfo.id].filter(Boolean));
    const sun = states[this.config.sun || 'sun.sun']?.attributes;
    const el = number(sun?.elevation), az = number(sun?.azimuth);
    this.sun = el == null || az == null ? null : {el,az};
    this.handlers = [];
    const bind = (type,value) => {
      if (type === 'ref') return `data-ref="${value.key}"`;
      const id = this.handlers.push(value)-1;
      return `data-${type}="${id}"`;
    };
    this.draft.innerHTML = renderView(renderVals.call(this),bind,escape);
    const active = this.shadowRoot.activeElement, label = active?.getAttribute('aria-label');
    updateChildren(this.mount,this.draft.content);
    // Results that appear above a field can replace or reuse it: keep the focus on the same field.
    if (label && active.matches('input,select') && (!active.isConnected || active.getAttribute('aria-label') !== label)) this.mount.querySelector(`${active.localName}[aria-label="${CSS.escape(label)}"]`)?.focus({preventScroll:true});
    this.trackRef.current = this.mount.querySelector('[data-ref="track"]');
    this.motionPaths = Object.fromEntries(Object.keys(flows).map(key => [key,this.mount.querySelector(`[data-ref="${key}"]`)]));
    const svg = this.mount.querySelector('svg[viewBox="0 0 1600 900"]');
    if (REDUCED.matches) svg?.pauseAnimations?.(); else svg?.unpauseAnimations?.();
    if (this.focusDrawer === 'open') this.mount.querySelector('[title="Back to scene"]')?.focus();
    if (this.focusDrawer === 'close') (this.returnFocus?.isConnected ? this.returnFocus : this.mount.querySelector('.object-menu'))?.focus();
    this.focusDrawer = null;
    if (this.motionFrame == null) this.motionFrame = requestAnimationFrame(t => this.animate(t));
  }
  animate(time) {
    if (!this.isConnected) { this.motionFrame=null; return; }
    const dt = Math.min(.05,(time-(this.motionTime ?? time))/1000);
    this.motionTime=time;
    for (const [key,path] of Object.entries(this.motionPaths || {})) {
      if (!path) continue;
      const p = this.cur[key] || 0, amount = Math.abs(p);
      path.style.opacity = amount<25 ? '0':'1';
      if (!REDUCED.matches) {
        this.offsets[key] -= Math.sign(p)*(24+90*Math.min(1,amount/4000))*dt;
        if (path.dataset.period) {
          // Christmas bulbs: each colour copy keeps its quarter-period phase.
          const period = +path.dataset.period, base = this.offsets[key] % period;
          for (const part of path.children) part.style.strokeDashoffset = base - +part.dataset.ph;
        } else path.style.strokeDashoffset = this.offsets[key] % 1500;
      }
    }
    if (this.state.playing && !this.dragging) {
      this.playTime = (this.playTime || 0)+dt;
      if (this.playTime >= .05) {
        const next = this.state.minute+this.playTime*40;
        // Today has no data after now: stop there and return to live readings.
        if (this.isToday() && next >= this.clock.minute) Object.assign(this.state,{minute:null,playing:false});
        else if (this.shownDay() != null && !this.isToday() && next >= 1439) Object.assign(this.state,{minute:1439,playing:false});
        else this.state.minute = next%1440;
        this.playTime=0; this.schedule();
      }
    }
    this.motionFrame=requestAnimationFrame(t => this.animate(t));
  }
  history() {
    const st = this.state;
    return this.memo('history',[this.daily,this.historyVersion,st.period,st.selected,st.cFrom,st.cTo,this.clock.day,this.zone,
      this.historyLoading,this.dayLoading,this.historyError,this.dayError],() => historyView.call(this));
  }
  payback() {
    const st = this.state;
    return this.memo('payback',[this.daily,this.solarDaily,this.arrays,st.solCost,st.solComm,st.solPre,st.solUp,st.batUp,st.pCost,st.pComm,st.tariffs,st.pCur,st.sShare,st.dShare,this.clock.day,this.zone,
      this.hass?.config?.currency],() => paybackView.call(this));
  }
  savings() {
    const st = this.state;
    return this.memo('savings',[this.daily,this.solarDaily,this.gridDaily,this.arrays,this.groups,st.tariffs,st.pCur,st.sShare,st.dShare,st.svPeriod,st.svAt,st.svMetric,st.svHov,
      this.clock.day,this.zone,this.recordsReady,this.hass?.config?.currency],() => savingsView.call(this));
  }
  detailView = detailView;
  drawerTitle = drawerTitle;
  hotspots = hotspots;
}

class SkyHousePanel extends SkyHouse {}
if (!customElements.get('clevr-sky-house-card')) customElements.define('clevr-sky-house-card',SkyHouse);
if (!customElements.get('clevr-sky-house-panel')) customElements.define('clevr-sky-house-panel',SkyHousePanel);
window.customCards ??= [];
if (!window.customCards.some(card => card.type==='clevr-sky-house-card')) {
  window.customCards.push({type:'clevr-sky-house-card',name:'Clevr Energy · Sky House',description:'Victron energy scene, history and payback'});
}

/** ISO 8601 week number of a UTC-midnight day. */
function isoWeek(day) {
  const d = new Date(day);
  const thursday = Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+3-((d.getUTCDay()+6)%7));
  const year = new Date(thursday).getUTCFullYear();
  return 1 + Math.floor((thursday - Date.UTC(year,0,1))/(7*DAY));
}

/** kWh with sensible precision; MWh from 1000 kWh. */
function kwhText(kwh) {
  if (kwh == null || !Number.isFinite(kwh)) return '\u2014';
  return Math.abs(kwh) >= 1000 ? `${nf(kwh/1000,2)} MWh` : `${nf(kwh,Math.abs(kwh) >= 100 ? 0 : 1)} kWh`;
}
