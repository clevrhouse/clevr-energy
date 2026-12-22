// Where PV arrays sit on the two drawn houses, in scene coordinates (viewBox 1600 x 900).
// Each place has: panel artwork, the flow path from the panels to the PV junction, a label
// position and a tap area. The look is fixed: a place always shows the same block of panels.

const PANEL = 'fill="url(#panelG)" stroke="#A9BBD6" stroke-linejoin="round"';
const GRID = 'stroke="#7A90B8" stroke-width="1"';
const SNOW = op => `fill="#EEF3F7" opacity="${op}"`;
const pts = list => list.map(([x, y]) => `${+x.toFixed(1)},${+y.toFixed(1)}`).join(' ');

/** A tilted panel row as on a flat roof or a ground rack; (x, y) is its front-left corner. */
function tiltRow(x, y, snowOp, legs = false) {
  const fl = [x, y], fr = [x + 144, y + 72], br = [x + 182, y + 37], bl = [x + 38, y - 35];
  let svg = '';
  if (legs) {
    svg += `<g stroke="#4B5563" stroke-width="3" stroke-linecap="round"><line x1="${x + 38}" y1="${y - 33}" x2="${x + 38}" y2="${y + 19}"/>` +
      `<line x1="${x + 182}" y1="${y + 39}" x2="${x + 182}" y2="${y + 91}"/><line x1="${x + 4}" y1="${y + 2}" x2="${x + 4}" y2="${y + 14}"/>` +
      `<line x1="${x + 140}" y1="${y + 70}" x2="${x + 140}" y2="${y + 82}"/></g>`;
  }
  svg += `<polygon points="${pts([fr, br, [x + 182, y + 53]])}" fill="#3A4252"/>`;
  svg += `<polygon points="${pts([fl, fr, br, bl])}" ${PANEL} stroke-width="1.2"/>`;
  for (const k of [36, 72, 108]) svg += `<line x1="${x + k}" y1="${y + k / 2}" x2="${x + k + 38}" y2="${y + k / 2 - 35}" ${GRID}/>`;
  svg += `<polygon points="${pts([fl, fr, br, bl])}" ${SNOW(snowOp)}/>`;
  return svg;
}

/** A block of panels on a wall: (ox, oy) is the wall's bottom-left, dir +0.5 runs down-right, -0.5 up-right. */
function wallBlock(ox, oy, dir, x, y, w, h, cols, rows, snowOp) {
  let svg = `<g transform="matrix(1 ${dir} 0 1 ${ox} ${oy})"><rect x="${x}" y="${y}" width="${w}" height="${h}" ${PANEL} stroke-width="1.3"/><g ${GRID}>`;
  for (let c = 1; c < cols; c++) svg += `<line x1="${x + w * c / cols}" y1="${y}" x2="${x + w * c / cols}" y2="${y + h}"/>`;
  for (let r = 1; r < rows; r++) svg += `<line x1="${x}" y1="${y + h * r / rows}" x2="${x + w}" y2="${y + h * r / rows}"/>`;
  return svg + `</g><rect x="${x}" y="${y}" width="${w}" height="${h}" ${SNOW(snowOp * 0.5)}/></g>`;
}

/** Bifacial panels on a fence along the front-right edge of the lawn. */
function fence(ox, oy, snowOp) {
  let svg = `<g transform="matrix(1 -0.5 0 1 ${ox} ${oy})"><g stroke="#5B6472" stroke-width="4" stroke-linecap="round">`;
  for (let x = 0; x <= 220; x += 55) svg += `<line x1="${x}" y1="0" x2="${x}" y2="-60"/>`;
  svg += '</g>';
  for (let x = 0; x < 220; x += 55) {
    svg += `<rect x="${x + 3}" y="-56" width="49" height="44" ${PANEL} stroke-width="1.1"/>` +
      `<line x1="${x + 27.5}" y1="-56" x2="${x + 27.5}" y2="-12" ${GRID}/>`;
  }
  return svg + `<rect x="0" y="-58" width="220" height="5" ${SNOW(snowOp)}/></g>`;
}

export const HOUSES = {
  // Gable house: the front roof face is in view; the PV junction is the front corner under the eaves.
  pitched: {
    junction: 'M 920 560 L 1000 520 L 1000 560',
    places: {
      roof: {
        draw: s => `<polygon points="603.2,374 905.6,525.2 996.8,396 694.4,244.8" ${PANEL} stroke-width="1.4"/>` +
          `<g stroke="#7A90B8" stroke-width="1" stroke-opacity="0.8"><line x1="678.8" y1="411.8" x2="770" y2="282.6"/><line x1="754.4" y1="449.6" x2="845.6" y2="320.4"/>` +
          `<line x1="830" y1="487.4" x2="921.2" y2="358.2"/><line x1="648.8" y1="309.4" x2="951.2" y2="460.6"/></g>` +
          `<polygon points="603.2,374 905.6,525.2 996.8,396 694.4,244.8" ${SNOW(s)}/>`,
        track: 'M 926 448 L 866 533 L 920 560', badge: [800, 334], hot: 'M603 374 L694 245 L997 396 L906 525Z', layer: 'roof',
      },
      left: {
        draw: s => wallBlock(560, 550, 0.5, 136, -166, 204, 36, 6, 1, s),
        track: 'M 900 572 L 920 582 L 920 560', badge: [640, 428], hot: 'M696 450 L900 552 L900 592 L696 490Z', layer: 'walls',
      },
      right: {
        draw: s => wallBlock(920, 730, -0.5, 10, -168, 220, 30, 6, 1, s),
        track: 'M 930 572 L 920 577 L 920 560', badge: [1150, 410], hot: 'M928 556 L1152 444 L1152 478 L928 590Z', layer: 'walls',
      },
      back: {
        // Not visible from this side: a label, and power arriving over the ridge.
        draw: () => '',
        track: 'M 1000 370 L 1000 520', badge: [1150, 330], hot: '', layer: 'back',
      },
      ground: {
        draw: s => tiltRow(675, 762.5, s, true) + tiltRow(620, 790, s, true),
        track: 'M 857 799.5 L 958 749 L 920 730 L 920 560', badge: [430, 850], hot: 'M620 790 L764 862 L857 799.5 L713 727.5Z', layer: 'front',
      },
      fence: {
        draw: s => fence(955, 858, s),
        track: 'M 965 828 L 920 805.5 L 920 560', badge: [1000, 760], hot: 'M955 858 L1175 748 L1175 688 L955 798Z', layer: 'front',
      },
    },
  },
  // Flat-roof house with a dark annex: tilted rows on the roof; the junction is the front corner.
  flat: {
    junction: 'M 740 568 L 740 630 L 754 623',
    places: {
      roof: {
        draw: s => [[763, 276.5], [708, 304], [653, 331.5], [598, 359]].map(([x, y]) => tiltRow(x, y, s)).join(''),
        track: 'M 780 330 L 740 450 L 740 568', badge: [800, 334], hot: 'M598 359 L803 239 L947 311 L744 433Z', layer: 'roof',
      },
      left: {
        draw: s => `<g transform="matrix(1 0.5 0 1 560 650)"><line x1="3" y1="-170" x2="3" y2="-6" stroke="#9CA3AF" stroke-width="2.5"/></g>` +
          wallBlock(560, 650, 0.5, 6, -284, 168, 112, 6, 2, s),
        track: 'M 650 523 L 740 568', badge: [650, 466], hot: 'M566 369 L734 453 L734 566 L566 482Z', layer: 'left',
      },
      right: {
        draw: s => wallBlock(740, 740, -0.5, 76, -284, 176, 84, 6, 2, s),
        track: 'M 816 502 L 740 540 L 740 568', badge: [1060, 300], hot: 'M816 418 L992 330 L992 414 L816 502Z', layer: 'right',
      },
      back: {
        draw: () => '',
        track: 'M 820 232 L 792 330 L 752 456 L 752 562 L 740 568', badge: [1130, 228], hot: '', layer: 'back',
      },
      ground: {
        draw: s => tiltRow(607, 762.5, s, true) + tiltRow(552, 790, s, true),
        track: 'M 789 799.5 L 705 757.5 L 740 740 L 740 568', badge: [430, 850], hot: 'M552 790 L696 862 L789 799.5 L645 727.5Z', layer: 'front',
      },
      fence: {
        draw: s => fence(955, 858, s),
        track: 'M 965 828 L 764.5 727.75 L 740 740 L 740 568', badge: [1000, 760], hot: 'M955 858 L1175 748 L1175 688 L955 798Z', layer: 'front',
      },
    },
  },
};

/** Badge width for a label, so long array names still fit. */
export const badgeWidth = text => Math.max(140, Math.min(320, Math.round(text.length * 7.9 + 28)));
