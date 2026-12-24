export const RAD = Math.PI / 180, DAY = 86400000;
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONF = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const WD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const WX = {
  clear: { label: 'Clear', full: 'Clear', ha: 'sunny', pv: 1, gray: 0, cloud: 0, heavy: 0 },
  partly: { label: 'Partly', full: 'Partly cloudy', ha: 'partlycloudy', pv: 0.72, gray: 0.1, cloud: 0.9, heavy: 0 },
  cloudy: { label: 'Cloudy', full: 'Cloudy', ha: 'cloudy', pv: 0.28, gray: 0.5, cloud: 1, heavy: 0.95 },
  rain: { label: 'Rain', full: 'Rain', ha: 'rainy', pv: 0.16, gray: 0.62, cloud: 1, heavy: 1 },
  snow: { label: 'Snow', full: 'Snow', ha: 'snowy', pv: 0.06, gray: 0.42, cloud: 0.8, heavy: 0.8 },
  fog: { label: 'Fog', full: 'Fog', ha: 'fog', pv: 0.3, gray: 0.5, cloud: 0.2, heavy: 0 }
};
const SKY = [
  [-18, ['#060B19', '#0B1430', '#16223F']],
  [-8, ['#0E1838', '#2A2F5C', '#4A3F6B']],
  [-2, ['#223766', '#7A5E8E', '#E2876A']],
  [4, ['#3B6AAE', '#C99A86', '#F4C08A']],
  [12, ['#3E86D2', '#86BBE8', '#D6E8F4']],
  [25, ['#2F7FD6', '#7DB8EB', '#CFE6F6']]
];
const h2r = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const r2h = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = h2r(a), B = h2r(b); return r2h(A.map((v, i) => v + (B[i] - v) * t)); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const nf = (v, d) => v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = (v, d) => v == null ? '—' : (v > 0.005 ? '+' : v < -0.005 ? '\u2212' : '') + nf(Math.abs(v), d);
const hhmm = m => { m = ((Math.floor(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const fd = t => { const d = new Date(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const fdw = t => WD[new Date(t).getUTCDay()] + ' ' + fd(t);
const iso = t => new Date(t).toISOString().slice(0, 10);
// Years before 1990 are half-typed dates (0202), so they count as not entered.
const parseD = s => { const t = Date.parse(s + 'T00:00:00Z'); return isNaN(t) || t < Date.UTC(1990, 0, 1) ? null : t; };

export function sunPos(N, tz, min, latitude, longitude) {
  const g = 2 * Math.PI / 365 * (N - 1 + (min / 60 - 12) / 24);
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const tst = min + eot + 4 * longitude - 60 * tz;
  const ha = (tst / 4 - 180) * RAD, lat = latitude * RAD;
  const cz = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const el = 90 - Math.acos(clamp(cz, -1, 1)) / RAD;
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) / RAD + 180;
  return { el, az };
}
function skyAt(el) {
  if (el <= SKY[0][0]) return SKY[0][1];
  for (let i = 1; i < SKY.length; i++) if (el <= SKY[i][0]) { const a = SKY[i - 1], b = SKY[i], t = (el - a[0]) / (b[0] - a[0]); return a[1].map((c, j) => mix(c, b[1][j], t)); }
  return SKY[SKY.length - 1][1];
}
function hull(pts) {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

export { MON, MONF, WX, clamp, hhmm, nf, fd, fdw, iso, parseD };
export { skyAt, mix, smooth, hull, sgn };
