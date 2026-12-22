import { nf, hhmm } from './sky.js';
import { sumRecorded, wallClock, productionDetails, todaySolarSnapshot, todaySolarParts } from './data.js';

const names = {objects:'Components',sun:'Total solar production',fronius:'Fronius inverter',house:'House consumption',grid:'Grid exchange',phases:'Phases',history:'Battery history',savings:'Savings',payback:'Payback'};
const kw = w => w == null ? '—' : `${nf(w / 1000, 2)} kW`;
const kwh = e => e == null ? '—' : `${nf(e, 2)} kWh`;
const arrayOf = (self, id) => self.arrays.find(a => 'arr' + a.i === id);
const nameOf = (self, id) => names[id] || arrayOf(self, id)?.name || 'Energy details';
export function drawerTitle() { return nameOf(this, this.state.drawer); }
export function hotspots(mine, sx, sy, showSun, cardBottom = 164, cardRight = 522, gridH = 96, arrayViews = [], gridPos = null) {
  const shape = {
    house: mine ? 'M576 504 L730 581 L730 653 L576 576Z' : 'M696 494 L900 596 L900 680 L696 578Z',
    grid: `M279 393 H321 V592 H279Z M${gridPos?.x ?? 322} ${gridPos?.y ?? (mine ? 520 : 458)} h222 v${gridH} h-222Z`,
    fronius: mine ? 'M754 605 L790 587 L790 645 L754 663Z' : 'M980 570 L1020 550 L1020 610 L980 630Z',
  };
  // Each PV array: its panels and its label open the array's drawer.
  for (const a of arrayViews) if (a.id) shape['arr' + a.i] = a.hot;
  shape.sun = `M300 40 H${cardRight} V${cardBottom} H300Z`;
  if (showSun) shape.sun += ` M${sx-52} ${sy}a52 52 0 1 0 104 0a52 52 0 1 0 -104 0Z`; 
  return Object.entries(shape).map(([id,path]) => {
    const go = () => this.setState({drawer:id,playing:false});
    return {path,label:nameOf(this,id),go,key:event => this.activate(event,go)};
  });
}
export function detailView() {
  const id = this.state.drawer;
  const today = this.today;
  const extra = productionDetails(this.hass?.states || {}, this.config, this.zone);
  const details = (label,value) => ({label,value});
  let detailRows = [], detailLinks = [], production = [], detailNote = '', arraySplit = [], productionLegend = [], phaseRows = [], phaseNote = '', gridTable = 0;
  const phases = this.live.phases || [];
  const shown = this.shown || {};
  const when = shown.at ? `at ${shown.at}` : 'now';
  const link = (part,label=nameOf(this,part)) => ({label,go:() => this.setState({drawer:part})});
  const todayTotal = key => sumRecorded(today,key);
  if (id === 'objects') {
    detailLinks = ['sun', ...this.config.fronius_power_sources?.length ? ['fronius'] : [], ...this.arrays.map(a => 'arr' + a.i), 'house','grid', ...phases.length > 1 ? ['phases'] : [], 'history'].map(key => link(key));
    detailNote = this.config.discovery_missing ? 'Sky House could not find a configured Clevr Victron installation.' : 'Open a component here or select it in the scene.';
  }
  if (id === 'sun') {
    const states = this.hass?.states || {};
    const current = todaySolarSnapshot(states,this.zone,this.config);
    const parts = todaySolarParts(states,this.zone,this.config);
    const arrays = this.arrays;
    // Today's energy per array: the GX energy snapshot when it maps onto the array, else completed Recorder hours.
    const todayOf = a => parts && a.snapshot_field && parts[a.snapshot_field] != null ? parts[a.snapshot_field] : todayTotal(a.id);
    const todays = arrays.map(todayOf);
    const known = todays.every(v => v != null);
    const produced = arrays.length > 1 && known ? todays.reduce((a,b) => a+b,0) : current ?? todayTotal('pv');
    detailRows = [details('Recorded so far',kwh(produced)),details('Estimated remaining',kwh(extra.remaining)),
      details(shown.at ? `Solar power at ${shown.at}` : 'Solar power now',kw(shown.pv ?? this.live.pv)),
      details('Projected total',kwh(produced == null || extra.remaining == null ? null : produced + extra.remaining))];
    if (arrays.length > 1) {
      const powers = arrays.map(a => (shown.arrays || [])[a.i]?.w ?? null);
      const totalPower = powers.every(w => w != null) ? powers.reduce((t,w) => t + Math.max(0,w),0) : null;
      arraySplit = arrays.map((a,i) => {
        const share = known && produced > 0 ? todays[i] / produced : null;
        return {name:a.name,col:a.col,now:kw(powers[i]),today:kwh(todays[i]),share:share == null ? '—' : `${nf(share*100,0)}%`,
          barW: totalPower > 1 ? `${(Math.max(0,powers[i])/totalPower*100).toFixed(1)}%` : '0%'};
      });
    }
    detailNote = current == null ? 'Recorded energy includes completed Recorder hours. The projected total adds the remaining forecast.' : 'Today’s totals come from Clevr Victron’s energy snapshot. The chart shows completed Recorder hours.';
    if (extra.remaining == null) detailNote += ' A current remaining-production forecast is unavailable.';
    const split = arrays.length > 1 && today.some(row => arrays.every(a => row[a.id] != null));
    const value = row => split ? arrays.reduce((t,a) => t + (row[a.id] ?? 0),0) : row.pv;
    const rows = today.filter(row => split ? arrays.some(a => row[a.id] != null) : row.pv != null);
    const maximum = Math.max(.001,...rows.map(row => value(row) ?? 0));
    production = rows.map(row => {
      const label = hhmm(wallClock(row.at,this.zone).minute);
      const segments = split ? arrays.map(a => ({flex:Math.max(0,row[a.id] ?? 0),col:a.col})) : [{flex:1,col:'#F5B82E'}];
      const title = split ? `${label} · ` + arrays.map(a => `${a.name} ${kwh(row[a.id])}`).join(' · ') : `${label} · ${kwh(row.pv)}`;
      return {label,title,segments,height:`${Math.max(1,value(row)/maximum*100)}%`};
    });
    if (split) productionLegend = arrays.map(a => ({name:a.name,col:a.col}));
    detailLinks = [...this.config.fronius_power_sources?.length ? [link('fronius')] : [], ...arrays.map(a => link('arr' + a.i))];
  }
  if (id === 'fronius') {
    detailRows = [details('Current AC power',kw(extra.fronius)),details('Recorded today',kwh(todayTotal('fronius')))];
    detailNote = 'AC output reported by the Fronius through the Clevr Victron feed.';
    if (extra.fronius == null || todayTotal('fronius') == null) detailNote += ' A live reading or a recorded energy counter is currently unavailable.';
    detailLinks = [link('sun','Total solar production')];
  }
  const array = arrayOf(this, id);
  if (array) {
    const live = (shown.arrays || [])[array.i]?.w ?? this.live.pvA?.[array.i];
    const parts = todaySolarParts(this.hass?.states || {},this.zone,this.config);
    const recorded = parts && array.snapshot_field && parts[array.snapshot_field] != null ? parts[array.snapshot_field] : todayTotal(array.id);
    const place = {roof:'Roof',left:'Left wall',right:'Right wall',back:'Back of the house',ground:'Ground mount / carport',fence:'Fence'}[array.place];
    detailRows = [details(shown.at ? `Array power at ${shown.at}` : 'Array power now',kw(live)),details('Recorded today',kwh(recorded)),
      details('Place',place),details('Measured by',array.label || '—')];
    detailNote = this.config.arrays_configured ? 'Change the place, name or measuring devices with the PV array entry on the Sky House integration page.'
      : 'Detected automatically from the Victron device names. Add PV arrays on the Sky House integration page to choose places and devices yourself.';
    if (live == null && array.power_complete === false) detailNote += ' One of its devices has no power sensor, so live power is unavailable.';
    else if (live == null || recorded == null) detailNote += ' A live reading or a recorded energy counter is currently unavailable.';
    detailLinks = [link('sun','Total solar production'), ...this.arrays.filter(a => a !== array).map(a => link('arr' + a.i))];
  }
  if (id === 'house') {
    const hours = today.map(row => this.estimateHour(row)).filter(Boolean);
    detailRows = [details('Current house load',kw(this.live.home)),details('Recorded or derived today',kwh(todayTotal('home') ?? sumRecorded(hours,'home')))];
    detailNote = 'Where a house energy meter is unavailable, the hourly total is derived from solar, grid and battery energy flows.';
    if (phases.length > 1) detailLinks = [link('phases','Load per phase')];
  }
  if (id === 'grid') {
    const grid = this.live.grid;
    detailRows = [details(grid == null ? 'Current grid power' : grid > 20 ? 'Importing' : grid < -20 ? 'Exporting' : 'Balanced',kw(grid == null ? null : Math.abs(grid))),details('Imported today',kwh(todayTotal('import'))),details('Exported today',kwh(todayTotal('export')))];
    detailNote = 'Import and export totals use the grid counters selected in Home Assistant Energy.';
    if (this.live.gridUp === false) detailNote = 'The grid is disconnected. The house runs on the battery and solar. ' + detailNote;
    if (phases.length > 1) detailLinks = [link('phases','Grid per phase')];
    gridTable = this.gridDaily.length;
  }
  if (id === 'phases') {
    // Grid bars are centred: import to the right, export to the left. Load bars start at zero.
    const peak = Math.max(100,...phases.flatMap(p => [Math.abs(p.grid ?? 0),p.loads ?? 0]));
    phaseRows = phases.map(p => ({name:p.name,
      grid:p.grid == null ? '—' : `${p.grid > 20 ? '\u2191 ' : p.grid < -20 ? '\u2193 ' : ''}${kw(Math.abs(p.grid))}`,
      gridTitle:p.grid == null ? 'No grid reading' : p.grid > 20 ? 'Importing' : p.grid < -20 ? 'Exporting' : 'Balanced',
      gridLeft:p.grid == null ? '50%' : `${50 - Math.max(0,-p.grid)/peak*50}%`,gridW:p.grid == null ? '0%' : `${Math.abs(p.grid)/peak*50}%`,
      gridCol:(p.grid ?? 0) < -20 ? '#4ADE80' : (p.grid ?? 0) > 20 ? '#FCA5A5' : '#94A3B8',
      loads:kw(p.loads),loadsW:`${Math.max(0,p.loads ?? 0)/peak*100}%`}));
    const loads = phases.map(p => p.loads).filter(v => v != null);
    const spread = loads.length > 1 ? Math.max(...loads) - Math.min(...loads) : null;
    const busiest = spread == null ? null : phases.find(p => p.loads === Math.max(...loads));
    detailRows = [details('Grid now',kw(this.live.grid)),details('House load now',kw(this.live.home)),
      details('Load spread between phases',kw(spread)),details('Busiest phase',busiest ? busiest.name : '—')];
    phaseNote = 'Grid: \u2191 import, \u2193 export, per phase. Loads add the AC input and AC output consumption on each phase.';
    detailNote = 'Live values from the Clevr Victron snapshot. Large differences between phases can trip a single-phase limit even when the total looks fine.';
    detailLinks = [link('grid'),link('house')];
  }
  return {isDetail:!!id && !['history','savings','payback'].includes(id),detailRows,detailNote,detailLinks,hasLinks:!!detailLinks.length,production,hasProduction:!!production.length,
    arraySplit,hasArraySplit:arraySplit.length > 1,splitWhen:when,productionLegend,phaseRows,hasPhases:phaseRows.length > 0,phaseNote,hasGridTable:id === 'grid' && gridTable > 0};
}
