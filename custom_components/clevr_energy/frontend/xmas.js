// Christmas season (1 December – 10 January by default): fir trees that light up one at a time when
// selected, a string of lights along the house edges, and coloured bulbs instead of the flow dots.
// Everything here draws in scene coordinates (viewBox 1600 x 900).

export const XMAS_COLORS = ['#FF4D4D', '#FFB020', '#2BD46B', '#4C8DFF'];

/** Is the season on for this local calendar day? mode: 'auto' (default), 'on' or 'off'. */
export function xmasSeason(day, mode = 'auto') {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  const d = new Date(day), month = d.getUTCMonth(), date = d.getUTCDate();
  return month === 11 || (month === 0 && date <= 10);
}

/** The three trees of the scene, where the round trees stand the rest of the year. */
export const TREES = [
  { x: 210, base: 604, h: 136, w: 86 },
  { x: 150, base: 634, h: 100, w: 64 },
  { x: 1450, base: 664, h: 142, w: 90 },
];

const r1 = n => +n.toFixed(1);

/** The three tiers of a fir: bottom y, top y and half width of each, bottom tier first. */
function tiers(t) {
  const H = t.h - 14, out = [];
  for (let k = 0; k < 3; k++) {
    const yb = t.base - 14 - k * H * 0.27;
    const yt = k === 2 ? t.base - t.h : yb - H * 0.47;
    out.push({ yb, yt, hw: t.w / 2 * (1 - k * 0.24) });
  }
  return out;
}

/** The tree itself: trunk and three tiers, lit side and shaded side, with snow caps when it snows. */
export function firBody(t, snow) {
  let svg = `<rect x="${t.x - 4.5}" y="${t.base - 18}" width="9" height="18" fill="#6B5444"/>`;
  for (const { yb, yt, hw } of tiers(t)) {
    svg += `<polygon points="${r1(t.x - hw)},${r1(yb)} ${t.x},${r1(yt)} ${t.x},${r1(yb + 3)}" fill="#2F7A4C"/>`;
    svg += `<polygon points="${t.x},${r1(yt)} ${r1(t.x + hw)},${r1(yb)} ${t.x},${r1(yb + 3)}" fill="#22603B"/>`;
    if (snow) {
      const f = 0.42, y = yt + (yb - yt) * f;
      svg += `<polygon points="${r1(t.x - hw * f)},${r1(y)} ${t.x},${r1(yt)} ${r1(t.x + hw * f)},${r1(y)} ${t.x},${r1(y - 3)}" fill="#EEF3F7" opacity="0.92"/>`;
      svg += `<path d="M${r1(t.x - hw)} ${r1(yb)} L${t.x} ${r1(yb + 3)} L${r1(t.x + hw)} ${r1(yb)}" stroke="#EEF3F7" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.8"/>`;
    }
  }
  return svg;
}

/** Where the bulbs hang: one diagonal garland per tier, inside its outline. */
function bulbs(t) {
  const out = [];
  tiers(t).forEach(({ yb, yt, hw }, k) => {
    const n = Math.max(3, Math.round(hw * 2 / 12));
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) / n;
      const y = yb - 7 - u * (yb - yt) * 0.3;
      const half = hw * (y - yt) / (yb - yt) * 0.86;
      out.push({ x: t.x - half + u * 2 * half, y, c: XMAS_COLORS[(k * 3 + j) % 4], d: ((k * 7 + j * 3) % 10) / 10 });
    }
  });
  return out;
}

function star(x, y, r) {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    p.push(`${r1(x + rr * Math.cos(a))},${r1(y + rr * Math.sin(a))}`);
  }
  return p.join(' ');
}

/**
 * Bulbs and star of one tree, drawn above the scene's day/night dimming so they glow at night.
 * Unlit, they are small grey bulbs and an outline star: a hint that the tree can be lit.
 */
export function treeLights(t, lit) {
  const top = t.base - t.h - 4;
  let svg = '';
  if (lit) svg += `<ellipse cx="${t.x}" cy="${r1(t.base - t.h * 0.45)}" rx="${r1(t.w * 0.75)}" ry="${r1(t.h * 0.62)}" fill="url(#xmasHalo)"/>`;
  // Lit: warm-white fairy lights with red, gold and blue baubles between them, so they never look like
  // the multicoloured bulbs on the power lines. Unlit: small grey bulbs, a hint that the tree can be lit.
  bulbs(t).forEach((b, i) => {
    const x = r1(b.x), y = r1(b.y);
    if (!lit) { svg += `<circle cx="${x}" cy="${y}" r="2.2" fill="#8A968F" opacity="0.75"/>`; return; }
    if (i % 3 === 1) {
      const c = BAUBLES[(i / 3 | 0) % BAUBLES.length];
      svg += `<circle cx="${x}" cy="${r1(b.y + 2)}" r="4.4" fill="${c}"/><circle cx="${r1(b.x - 1.4)}" cy="${r1(b.y + 0.6)}" r="1.3" fill="#FFFFFF" opacity="0.75"/>`;
    } else {
      svg += `<g class="xtw" style="animation-delay:-${b.d * 1.8}s"><circle cx="${x}" cy="${y}" r="5" fill="${WARM_GLOW}" opacity="0.5"/><circle cx="${x}" cy="${y}" r="2.2" fill="${WARM}"/></g>`;
    }
  });
  svg += lit
    ? `<circle cx="${t.x}" cy="${top}" r="17" fill="#FFD54A" opacity="0.3"/><polygon points="${star(t.x, top, 10)}" fill="#FFD54A" stroke="#FFF3B0" stroke-width="1"/>`
    : `<polygon points="${star(t.x, top, 8)}" fill="none" stroke="#B8C2BC" stroke-width="1.4" opacity="0.8"/>`;
  return svg;
}

/** Tap area of a tree. */
export function treeHit(t) {
  return `M${r1(t.x - t.w / 2 - 4)} ${t.base} L${t.x} ${t.base - t.h - 18} L${r1(t.x + t.w / 2 + 4)} ${t.base}Z`;
}

/** The decorations' own colours: warm white, unlike the red/amber/green/blue power-line bulbs. */
const WARM = '#FFF4D6', WARM_GLOW = '#FFC96B';
const BAUBLES = ['#D93A3A', '#E8B83A', '#3A6FD9'];

/**
 * The edges of each house that carry the light string (roof edges and the outer corners; not the front corner,
 * where the power lines run), and the front eaves that also carry icicle lights.
 */
export const CONTOURS = {
  pitched: {
    d: 'M560 550 L560 380 L680 210 L1040 390 L1160 440 L1160 610 M560 380 L920 560 L1040 390',
    eaves: [[560, 380, 920, 560]],
  },
  flat: {
    d: 'M560 650 L560 360 L820 230 L1000 320 L1000 425 M560 360 L740 450 L1000 320',
    eaves: [[560, 360, 740, 450], [740, 450, 1000, 320]],
  },
};

/** Icicle strands hanging from the eaves: short vertical lines of bulbs of varying length. */
function icicles(eaves) {
  const lengths = [14, 22, 10, 26, 16, 12, 20, 9];
  let d = '', n = 0;
  for (const [x0, y0, x1, y1] of eaves) {
    const len = Math.hypot(x1 - x0, y1 - y0), steps = Math.floor(len / 13);
    for (let i = 1; i < steps; i++) {
      const u = i / steps, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + 4;
      d += `M${r1(x)} ${r1(y)} v${lengths[n++ % lengths.length]}`;
    }
  }
  return d;
}

/**
 * The light string along the house. Unlit: a dark wire with small grey bulbs. Lit: dense warm-white fairy
 * lights that twinkle, with icicle strands under the front eaves; nothing like the power-line bulbs.
 */
export function contourLights(house, lit) {
  const { d, eaves } = house;
  let svg = `<path d="${d}" stroke="#2A2F36" stroke-width="1.6" fill="none" stroke-linejoin="round"/>`;
  if (!lit) return svg + `<path d="${d}" stroke="#8A968F" stroke-opacity="0.8" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="0.1 9.9" fill="none"/>`;
  const ice = icicles(eaves);
  svg += `<path d="${ice}" stroke="#2A2F36" stroke-width="1" fill="none" opacity="0.6"/>`;
  // Two interleaved sets that twinkle out of step.
  [[0, 1.9], [5, 2.6]].forEach(([off, dur], k) => {
    const dash = `stroke-dasharray="0.1 9.9" stroke-dashoffset="${-off}" stroke-linecap="round" fill="none"`;
    svg += `<g class="xtw" style="animation-duration:${dur}s;animation-delay:-${k * 0.7}s"><path d="${d}" stroke="${WARM_GLOW}" stroke-opacity="0.45" stroke-width="9" ${dash}/><path d="${d}" stroke="${WARM}" stroke-width="3.6" ${dash}/></g>`;
    const idash = `stroke-dasharray="0.1 7.9" stroke-dashoffset="${-k * 4}" stroke-linecap="round" fill="none"`;
    svg += `<g class="xtw" style="animation-duration:${dur + 0.4}s;animation-delay:-${k * 1.1}s"><path d="${ice}" stroke="${WARM_GLOW}" stroke-opacity="0.35" stroke-width="7" ${idash}/><path d="${ice}" stroke="${WARM}" stroke-width="3" ${idash}/></g>`;
  });
  return svg;
}
