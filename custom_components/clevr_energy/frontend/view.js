import { renderSavings } from './savings.js';
// Christmas season: the moving dots of each flow become a string of coloured bulbs (red, amber, green, blue).
// The four colours are four copies of the path, a quarter period apart (also when motion is reduced and nothing moves);
// the animation moves them together.
const XMAS_COLORS = ['#FF4D4D', '#FFB020', '#2BD46B', '#4C8DFF'];
function flowDots(v, ref, d, col, gap) {
  if (!v.xmas) return '<path ' + ref + ' d="' + d + '" stroke="' + col + '" stroke-width="7" stroke-dasharray="0.1 ' + gap + '"></path>';
  const period = gap * 4;
  let out = '<g ' + ref + ' data-period="' + period + '">';
  XMAS_COLORS.forEach((c, k) => {
    out += '<path d="' + d + '" data-ph="' + (k * gap) + '" stroke="' + c + '" stroke-opacity="0.35" stroke-width="14" stroke-dasharray="0.1 ' + (period - 0.1) + '" stroke-dashoffset="' + (-k * gap) + '"></path>';
    out += '<path d="' + d + '" data-ph="' + (k * gap) + '" stroke="' + c + '" stroke-width="7" stroke-dasharray="0.1 ' + (period - 0.1) + '" stroke-dashoffset="' + (-k * gap) + '"></path>';
  });
  return out + '</g>';
}

/** Payback: the building blocks of a system's card, shared by solar and battery. */
function systemParts(bind, escape) {
  const field = (label, inner, hint) => `<label class="sys-field"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
  const amount = (value, set, unit, label, placeholder = 'Not set') => `<span class="sys-amount"><input type="number" min="0" aria-label="${escape(label)}" placeholder="${escape(placeholder)}" value="${escape(value)}" ${bind('onchange', set)}><i>${escape(unit)}</i></span>`;
  const day = (value, set, label) => `<input type="date" class="pay-input" aria-label="${escape(label)}" value="${escape(value)}" ${bind('onchange', set)}>`;
  const result = x => !x.ready ? '' : `<div class="sys-result"><div class="sys-pct"><b>${escape(x.pct)}</b> recovered<em>${escape(x.made)}</em></div><div class="sys-bar"><i style="width:${escape(x.w)}"></i></div>`
    + `<dl><div><dt>Saved</dt><dd>${escape(x.net)}</dd></div><div><dt>Remaining</dt><dd>${escape(x.rem)}</dd></div><div><dt>Break-even</dt><dd title="${escape(x.beSub)}">${escape(x.be)}</dd></div></dl></div>`;
  const dots = list => list.map(a => `<span class="sys-dot"><i style="background:${escape(a.col)}"></i>${escape(a.name)}</span>`).join('');

  const head = (title, detail, remove) => `<header><h4>${title}</h4>${detail}${remove ? `<button class="tariff-remove" ${bind('onclick', remove)} title="Remove the upgrade" aria-label="Remove the upgrade">×</button>` : ''}</header>`;
  const add = (go, note) => `<button class="tariff-add sys-add" ${bind('onclick', go)}>+ Add an upgrade</button><span class="sys-add-note">${note}</span>\n`;
  return {field, amount, day, result, dots, head, add};
}

/** Payback, Solar: one card per solar system, with its inputs and its own recovery. */
function solarSystems(v, bind, escape) {
  const s = v.solar, up = s.upgrade, {field, amount, day, result, dots, head, add} = systemParts(bind, escape);
  const earlier = (x, name) => !x.gap ? '' : field(`Produced before ${escape(s.from)}`, amount(x.pre, x.setPre, 'kWh', `${name}: energy produced before the records began`, x.auto || 'Not known'),
    'Home Assistant has no records from before this date. ' + (x.auto ? `${escape(x.auto)} kWh comes from the inverter’s total counter; type another value to replace it.` : 'Enter the energy from the inverter or its app to include it.'));

  let html = `<div class="sys-title">YOUR SOLAR</div>\n<section class="sys-card" data-sys="initial">`;
  if (up) html += head('Initial system', s.byArray ? dots(s.initial.arrays) : '');
  html += `<div class="sys-fields">${field('Installed cost', amount(v.pCost, v.setCost, v.currency, 'Installed solar cost'), up ? '' : 'Panels, inverters, mounting and installation')}`
    + `${field('Commissioning date', day(v.pComm, v.setComm, 'Solar commissioning date'))}${earlier(s.initial, 'Initial system')}</div>`;
  if (s.split) html += result(s.initial);
  html += '</section>\n';

  if (up) {
    html += `<section class="sys-card" data-sys="upgrade">${head('Upgrade', s.byArray ? dots(up.arrays.filter(a => a.on)) : '', up.remove)}`;
    html += `<div class="sys-fields">${field('Cost of the upgrade', amount(up.cost, up.setCost, v.currency, 'Cost of the upgrade'), 'Without the battery, which has its own payback')}${field('Commissioning date', day(up.comm, up.setComm, 'Upgrade commissioning date'))}`;
    if (!s.byArray) html += field('Share of solar production', amount(up.share, up.setShare, '%', 'Upgrade share of solar production'), 'With one PV array the two systems cannot be measured apart. Enter the part the new panels make.');
    html += `${earlier(up, 'Upgrade')}</div>`;
    if (s.byArray) html += `<div class="sys-arrays" role="group" aria-label="PV arrays added by the upgrade"><span>PV arrays it added</span>${up.arrays.map(a =>
      `<button class="sys-array${a.on ? ' on' : ''}" aria-pressed="${!!a.on}" ${bind('onclick', a.toggle)}><i style="background:${escape(a.col)}"></i>${escape(a.name)}${a.label ? ` <small>${escape(a.label)}</small>` : ''}</button>`).join('')}</div>`;
    if (up.missing) html += `<div class="sys-missing">Enter ${escape(up.missing)} to track the upgrade. Until then all solar counts for the initial system.</div>`;
    else if (up.waiting) html += `<div class="sys-missing">The upgrade is tracked as soon as Home Assistant has recorded energy ${s.byArray ? 'for each PV array ' : ''}after its date. Until then all solar counts for the initial system.</div>`;
    if (s.split) html += result(up);
    html += '</section>\n';
  } else if (s.canUpgrade) {
    html += add(s.addUpgrade, 'Added panels or an inverter later? Track them with their own cost and date.');
  }
  return html;
}

/** Payback, Battery: the battery and, once it has a cost and a date, modules added later. */
function batterySystems(v, bind, escape) {
  const s = v.battery, up = s.upgrade, {field, amount, day, result, head, add} = systemParts(bind, escape);
  const size = text => text ? `<span class="sys-dot">${escape(text)}</span>` : '';
  let html = `<div class="sys-title">YOUR BATTERY</div>\n<section class="sys-card battery" data-sys="initial">${up ? head('Initial battery', size(s.initial.size)) : ''}`;
  html += `<div class="sys-fields">${field('Installed cost', amount(v.pCost, v.setCost, v.currency, 'Installed battery cost'), up ? 'Without the capacity added later' : 'Battery and its installation')}${field('Commissioning date', day(v.pComm, v.setComm, 'Battery commissioning date'))}</div>`;
  html += `${s.split ? result(s.initial) : ''}</section>\n`;
  if (up) {
    html += `<section class="sys-card battery" data-sys="upgrade">${head('Upgrade', size(up.size), up.remove)}<div class="sys-fields">`
      + field('Cost of the upgrade', amount(up.cost, up.setCost, v.currency, 'Cost of the upgrade')) + field('Commissioning date', day(up.comm, up.setComm, 'Upgrade commissioning date'))
      + field('Capacity added', amount(up.add, up.setAdd, 'kWh', 'Capacity added')) + field('Total capacity now', amount(up.total, up.setTotal, 'kWh', 'Total capacity now')) + '</div>';
    if (up.missing) html += `<div class="sys-missing">Enter ${escape(up.missing)} to track the upgrade. Until then all savings count for the initial battery.</div>`;
    else if (up.waiting) html += `<div class="sys-missing">The upgrade is tracked as soon as Home Assistant has recorded battery energy after its date. Until then all savings count for the initial battery.</div>`;
    if (s.split) html += `${result(up)}<p class="sys-share">Both parts share one meter, so this is an estimate: the upgrade gets ${escape(up.share)} of the savings from its date on, its part of the total capacity.</p>`;
    html += '</section>\n';
  } else if (s.canUpgrade) html += add(s.addUpgrade, 'Added battery modules later? Track them with their own cost and date.');
  return html;
}

export function renderView(v, bind, escape) {
  let html = "";
  html += "<div style=\"min-height:100%;background:#0B1220;color:#E2E8F0;font-family:Inter, system-ui, sans-serif;position:relative\">\n";
  html += "<header style=\"height:60px;display:flex;align-items:center;gap:16px;padding:0 16px;border-bottom:1px solid rgba(148,163,184,0.14);background:#0B1220;position:relative;z-index:30\">\n";
  if (v.menuButton) {
    html += "  <button class=\"ha-menu\" " + bind("onclick", v.toggleMenu) + " title=\"Home Assistant menu\" aria-label=\"Home Assistant menu\"><svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\"><path fill=\"currentColor\" d=\"M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z\"/></svg></button>\n";
  }
  html += "  <div style=\"display:flex;align-items:center;gap:10px;flex-shrink:0\">\n";
  html += "    <div class=\"brand-mark\" style=\"width:30px;height:30px;border-radius:8px;background:#2F80ED;display:grid;place-items:center;font-family:Orbitron, sans-serif;font-weight:700;font-size:15px;color:#fff\">C</div>\n";
  if (v.wide) {
    html += "      <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:15px;letter-spacing:0.08em;color:#F1F5F9\">CLEVR <span style=\"color:#6AA6F5\">ENERGY</span><div class=\"brand-version\" title=\"Clevr Energy \u00B7 Sky House\">" + escape(v.versionLabel) + "</div></div>\n";
  }
  html += "  </div>\n";
  html += "  <nav style=\"display:flex;gap:2px;padding:3px;background:#111A2C;border-radius:999px;border:1px solid rgba(148,163,184,0.14)\">\n";
  for (const n of v.navItems) {
    html += "      <button " + bind("onclick", n.go) + " title=\"" + escape(n.title || n.label) + "\" style=\"border:0;cursor:pointer;padding:7px 14px;border-radius:999px;box-shadow:" + escape(n.ring || "none") + ";font-family:Inter, sans-serif;font-weight:600;font-size:13px;background:" + escape(n.bg) + ";color:" + escape(n.fg) + "\">" + escape(n.label) + (n.dot ? "<span class=\"nav-dot\" aria-hidden=\"true\"></span>" : "") + "</button>\n";
  }
  html += "  </nav>\n";
  html += "  <div style=\"flex:1\"></div>";
  if (v.gridDown) html += "<div class=\"grid-alert\" role=\"alert\"><span></span>" + escape(v.gridBanner) + "</div>";
  if (v.feedDown) html += "<div class=\"feed-status\" role=\"status\" title=\"Live values are blank until Clevr Victron receives data from the GX.\"><span></span>" + escape(v.feedText) + "</div>";
  if (v.hasWx) html += "<button class=\"wx-chip\" " + bind("onclick", v.openWeather) + " title=\"" + escape(v.wxTitle) + "\" aria-label=\"" + escape(v.wxTitle) + "\"><ha-icon icon=\"" + escape(v.wxIcon) + "\">" + escape(v.wxGlyph) + "</ha-icon><span class=\"wx-name\">" + escape(v.wxName) + "</span>" + (v.wxTemp ? "<b>" + escape(v.wxTemp) + "</b>" : "") + "</button>";
  html += "<button class=\"object-menu\" " + bind("onclick", v.openObjects) + " title=\"Components\" aria-label=\"Components\"><svg class=\"object-icon\" viewBox=\"0 0 16 16\" width=\"16\" height=\"16\" aria-hidden=\"true\"><rect x=\"2\" y=\"2\" width=\"5\" height=\"5\" rx=\"1.2\"/><rect x=\"9\" y=\"2\" width=\"5\" height=\"5\" rx=\"1.2\"/><rect x=\"2\" y=\"9\" width=\"5\" height=\"5\" rx=\"1.2\"/><rect x=\"9\" y=\"9\" width=\"5\" height=\"5\" rx=\"1.2\"/></svg><span class=\"object-label\">Components</span></button>\n";
  html += "</header>\n";
  html += "<div style=\"position:relative\">\n";
  html += "  <div style=\"position:relative;height:" + escape(v.sceneH) + ";overflow:hidden;background:" + escape(v.skyHor) + "\">\n";
  html += "    <svg viewBox=\"0 0 1600 900\" preserveAspectRatio=\"xMidYMax meet\" style=\"position:absolute;left:0;top:0;width:100%;height:calc(100% - " + escape(v.svgBottom) + ");display:block;overflow:visible;transform:translateX(" + escape(v.shift) + ");transition:transform 560ms cubic-bezier(.16,1,.3,1)\">\n";
  html += "      <defs>\n";
  if (v.xmas) html += "        <radialGradient id=\"xmasHalo\"><stop offset=\"0\" stop-color=\"#FFD27A\" stop-opacity=\"0.28\"></stop><stop offset=\"1\" stop-color=\"#FFD27A\" stop-opacity=\"0\"></stop></radialGradient>\n";
  html += "        <linearGradient id=\"sky\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"-120\" x2=\"0\" y2=\"570\">\n";
  html += "          <stop offset=\"0\" stop-color=\"" + escape(v.skyTop) + "\"></stop>\n";
  html += "          <stop offset=\"0.55\" stop-color=\"" + escape(v.skyMid) + "\"></stop>\n";
  html += "          <stop offset=\"1\" stop-color=\"" + escape(v.skyHor) + "\"></stop>\n";
  html += "        </linearGradient>\n";
  html += "        <radialGradient id=\"sunGlow\">\n";
  html += "          <stop offset=\"0\" stop-color=\"" + escape(v.glowCol) + "\" stop-opacity=\"0.9\"></stop>\n";
  html += "          <stop offset=\"0.3\" stop-color=\"" + escape(v.glowCol) + "\" stop-opacity=\"0.38\"></stop>\n";
  html += "          <stop offset=\"1\" stop-color=\"" + escape(v.glowCol) + "\" stop-opacity=\"0\"></stop>\n";
  html += "        </radialGradient>\n";
  html += "        <linearGradient id=\"panelG\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\">\n";
  html += "          <stop offset=\"0\" stop-color=\"#1B2A4C\"></stop>\n";
  html += "          <stop offset=\"0.5\" stop-color=\"" + escape(v.panelSheen) + "\"></stop>\n";
  html += "          <stop offset=\"1\" stop-color=\"#16223F\"></stop>\n";
  html += "        </linearGradient>\n";
  html += "        <linearGradient id=\"fogG\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\">\n";
  html += "          <stop offset=\"0\" stop-color=\"#E8EDF2\" stop-opacity=\"0\"></stop>\n";
  html += "          <stop offset=\"0.5\" stop-color=\"#E8EDF2\" stop-opacity=\"0.8\"></stop>\n";
  html += "          <stop offset=\"1\" stop-color=\"#E8EDF2\" stop-opacity=\"0.2\"></stop>\n";
  html += "        </linearGradient>\n";
  html += "        <pattern id=\"rainP\" width=\"40\" height=\"80\" patternUnits=\"userSpaceOnUse\">\n";
  html += "          <line x1=\"30\" y1=\"2\" x2=\"23\" y2=\"24\" stroke=\"#DCE6F2\" stroke-width=\"1.4\" stroke-opacity=\"0.7\"></line>\n";
  html += "          <line x1=\"12\" y1=\"44\" x2=\"5\" y2=\"66\" stroke=\"#DCE6F2\" stroke-width=\"1.4\" stroke-opacity=\"0.55\"></line>\n";
  html += "        </pattern>\n";
  html += "        <pattern id=\"snowP\" width=\"120\" height=\"120\" patternUnits=\"userSpaceOnUse\">\n";
  html += "          <circle cx=\"20\" cy=\"18\" r=\"2.6\" fill=\"#FFFFFF\"></circle>\n";
  html += "          <circle cx=\"78\" cy=\"40\" r=\"2\" fill=\"#FFFFFF\"></circle>\n";
  html += "          <circle cx=\"48\" cy=\"82\" r=\"3\" fill=\"#FFFFFF\"></circle>\n";
  html += "          <circle cx=\"104\" cy=\"100\" r=\"2.2\" fill=\"#FFFFFF\"></circle>\n";
  html += "          <circle cx=\"10\" cy=\"70\" r=\"1.8\" fill=\"#FFFFFF\"></circle>\n";
  html += "        </pattern>\n";
  html += "      </defs>\n";
  html += "      <rect x=\"-3000\" y=\"-2000\" width=\"7600\" height=\"2600\" fill=\"url(#sky)\"></rect>\n";
  html += "      <g opacity=\"" + escape(v.starOp) + "\" fill=\"#FFFFFF\">\n";
  html += "        <circle cx=\"120\" cy=\"190\" r=\"1.4\"></circle><circle cx=\"260\" cy=\"130\" r=\"1\"></circle><circle cx=\"410\" cy=\"220\" r=\"1.6\"></circle>\n";
  html += "        <circle cx=\"540\" cy=\"150\" r=\"1\"></circle><circle cx=\"690\" cy=\"110\" r=\"1.3\"></circle><circle cx=\"880\" cy=\"160\" r=\"1\"></circle>\n";
  html += "        <circle cx=\"990\" cy=\"120\" r=\"1.6\"></circle><circle cx=\"1130\" cy=\"200\" r=\"1.1\"></circle><circle cx=\"1270\" cy=\"140\" r=\"1.4\"></circle>\n";
  html += "        <circle cx=\"1400\" cy=\"230\" r=\"1\"></circle><circle cx=\"1510\" cy=\"170\" r=\"1.5\"></circle><circle cx=\"340\" cy=\"300\" r=\"1\"></circle>\n";
  html += "        <circle cx=\"1210\" cy=\"300\" r=\"1\"></circle><circle cx=\"760\" cy=\"250\" r=\"0.9\"></circle><circle cx=\"60\" cy=\"320\" r=\"1.2\"></circle>\n";
  html += "      </g>\n";
  html += "      <path d=\"" + escape(v.arcD) + "\" fill=\"none\" stroke=\"#FFFFFF\" stroke-opacity=\"" + escape(v.arcOp) + "\" stroke-width=\"2\" stroke-dasharray=\"1 11\" stroke-linecap=\"round\"></path>\n";
  html += "      <g opacity=\"" + escape(v.arcOp) + "\" font-family=\"JetBrains Mono, monospace\" font-size=\"15\" fill=\"#FFFFFF\">\n";
  html += "        <circle cx=\"" + escape(v.riseX) + "\" cy=\"560\" r=\"4\" fill=\"#FFFFFF\"></circle>\n";
  html += "        <circle cx=\"" + escape(v.setX) + "\" cy=\"560\" r=\"4\" fill=\"#FFFFFF\"></circle>\n";
  html += "      </g>\n";
  html += "      <foreignObject x=\"" + escape(v.riseFoX) + "\" y=\"522\" width=\"120\" height=\"24\" opacity=\"" + escape(v.arcOp) + "\">\n";
  html += "        <div style=\"text-align:center;font-family:JetBrains Mono, monospace;font-size:15px;color:#FFFFFF\">↑ " + escape(v.riseT) + "</div>\n";
  html += "      </foreignObject>\n";
  html += "      <foreignObject x=\"" + escape(v.setFoX) + "\" y=\"522\" width=\"120\" height=\"24\" opacity=\"" + escape(v.arcOp) + "\">\n";
  html += "        <div style=\"text-align:center;font-family:JetBrains Mono, monospace;font-size:15px;color:#FFFFFF\">" + escape(v.setT) + " ↓</div>\n";
  html += "      </foreignObject>\n";
  html += "      <g opacity=\"" + escape(v.moonOp) + "\" transform=\"translate(" + escape(v.moonX) + " " + escape(v.moonY) + ")\">\n";
  html += "        <circle r=\"60\" fill=\"#C9D6F0\" fill-opacity=\"0.08\"></circle>\n";
  html += "        <circle r=\"22\" fill=\"#E9EEF8\"></circle>\n";
  html += "        <circle cx=\"10\" cy=\"-7\" r=\"19\" fill=\"" + escape(v.skyTop) + "\"></circle>\n";
  html += "      </g>\n";
  html += "      <rect x=\"-3000\" y=\"-2000\" width=\"7600\" height=\"2570\" fill=\"" + escape(v.veilCol) + "\" opacity=\"" + escape(v.veilOp) + "\"></rect>\n";
  html += "      <g opacity=\"" + escape(v.sunOp) + "\" transform=\"translate(" + escape(v.sunX) + " " + escape(v.sunY) + ")\" style=\"pointer-events:none\">\n";
  html += "        <circle r=\"200\" fill=\"url(#sunGlow)\"></circle>\n";
  html += "        <g stroke=\"" + escape(v.sunCore) + "\" stroke-width=\"8\" stroke-linecap=\"round\">\n";
  html += "          <animateTransform attributeName=\"transform\" type=\"rotate\" from=\"0\" to=\"360\" dur=\"60s\" repeatCount=\"indefinite\"></animateTransform>\n";
  html += "          <line x1=\"0\" y1=\"-54\" x2=\"0\" y2=\"-74\"></line><line x1=\"38.2\" y1=\"-38.2\" x2=\"52.3\" y2=\"-52.3\"></line>\n";
  html += "          <line x1=\"54\" y1=\"0\" x2=\"74\" y2=\"0\"></line><line x1=\"38.2\" y1=\"38.2\" x2=\"52.3\" y2=\"52.3\"></line>\n";
  html += "          <line x1=\"0\" y1=\"54\" x2=\"0\" y2=\"74\"></line><line x1=\"-38.2\" y1=\"38.2\" x2=\"-52.3\" y2=\"52.3\"></line>\n";
  html += "          <line x1=\"-54\" y1=\"0\" x2=\"-74\" y2=\"0\"></line><line x1=\"-38.2\" y1=\"-38.2\" x2=\"-52.3\" y2=\"-52.3\"></line>\n";
  html += "        </g>\n";
  html += "        <circle r=\"42\" fill=\"" + escape(v.sunCore) + "\" stroke=\"#FFFFFF\" stroke-width=\"3\"></circle>\n";
  html += "        <circle cx=\"-10\" cy=\"-10\" r=\"18\" fill=\"#FFFFFF\" fill-opacity=\"0.35\"></circle>\n";
  html += "      </g>\n";
  // Native SVG text: WebKit misplaces styled HTML inside foreignObject (0.2.9).
  html += "      <g transform=\"translate(" + escape(v.sunLblX) + " " + escape(v.sunLblY) + ")\" opacity=\"" + escape(v.sunLblOp) + "\" text-anchor=\"middle\" font-family=\"JetBrains Mono, monospace\" font-size=\"15\" fill=\"#FFFFFF\" stroke=\"rgba(15,23,42,0.28)\" stroke-width=\"3\" stroke-linejoin=\"round\" paint-order=\"stroke\" class=\"sun-label\">\n";
  html += "        <text x=\"115\" y=\"16\" font-weight=\"500\">" + escape(v.timeStr) + "</text>\n";
  html += "        <text x=\"115\" y=\"36\" fill-opacity=\"0.85\">az " + escape(v.azStr) + "° · el " + escape(v.elStr) + "°</text>\n";
  html += "      </g>\n";
  html += "      <g opacity=\"" + escape(v.cloudOp) + "\" fill=\"" + escape(v.cloudFill) + "\">\n";
  html += "        <g>\n";
  html += "          <animateTransform attributeName=\"transform\" type=\"translate\" from=\"-400 0\" to=\"2000 0\" dur=\"140s\" begin=\"-50s\" repeatCount=\"indefinite\"></animateTransform>\n";
  html += "          <g transform=\"translate(0 170)\"><ellipse cx=\"0\" cy=\"0\" rx=\"95\" ry=\"28\"></ellipse><ellipse cx=\"40\" cy=\"-20\" rx=\"60\" ry=\"34\"></ellipse><ellipse cx=\"-38\" cy=\"-12\" rx=\"46\" ry=\"26\"></ellipse></g>\n";
  html += "        </g>\n";
  html += "        <g>\n";
  html += "          <animateTransform attributeName=\"transform\" type=\"translate\" from=\"-400 0\" to=\"2000 0\" dur=\"180s\" begin=\"-130s\" repeatCount=\"indefinite\"></animateTransform>\n";
  html += "          <g transform=\"translate(0 300)\"><ellipse cx=\"0\" cy=\"0\" rx=\"120\" ry=\"30\"></ellipse><ellipse cx=\"50\" cy=\"-22\" rx=\"70\" ry=\"38\"></ellipse><ellipse cx=\"-50\" cy=\"-12\" rx=\"56\" ry=\"28\"></ellipse></g>\n";
  html += "        </g>\n";
  html += "        <g>\n";
  html += "          <animateTransform attributeName=\"transform\" type=\"translate\" from=\"-400 0\" to=\"2000 0\" dur=\"160s\" begin=\"-10s\" repeatCount=\"indefinite\"></animateTransform>\n";
  html += "          <g transform=\"translate(0 240)\"><ellipse cx=\"0\" cy=\"0\" rx=\"80\" ry=\"22\"></ellipse><ellipse cx=\"30\" cy=\"-16\" rx=\"48\" ry=\"28\"></ellipse></g>\n";
  html += "        </g>\n";
  html += "      </g>\n";
  html += "      <g opacity=\"" + escape(v.heavyOp) + "\" fill=\"" + escape(v.cloudFill) + "\">\n";
  html += "        <g>\n";
  html += "          <animateTransform attributeName=\"transform\" type=\"translate\" from=\"-500 0\" to=\"2000 0\" dur=\"120s\" begin=\"-90s\" repeatCount=\"indefinite\"></animateTransform>\n";
  html += "          <g transform=\"translate(0 130)\"><ellipse cx=\"0\" cy=\"0\" rx=\"160\" ry=\"40\"></ellipse><ellipse cx=\"70\" cy=\"-26\" rx=\"90\" ry=\"46\"></ellipse><ellipse cx=\"-70\" cy=\"-14\" rx=\"80\" ry=\"36\"></ellipse></g>\n";
  html += "        </g>\n";
  html += "        <g>\n";
  html += "          <animateTransform attributeName=\"transform\" type=\"translate\" from=\"-500 0\" to=\"2000 0\" dur=\"150s\" begin=\"-30s\" repeatCount=\"indefinite\"></animateTransform>\n";
  html += "          <g transform=\"translate(0 220)\"><ellipse cx=\"0\" cy=\"0\" rx=\"180\" ry=\"42\"></ellipse><ellipse cx=\"80\" cy=\"-30\" rx=\"100\" ry=\"50\"></ellipse><ellipse cx=\"-90\" cy=\"-10\" rx=\"80\" ry=\"34\"></ellipse></g>\n";
  html += "        </g>\n";
  html += "        <g>\n";
  html += "          <animateTransform attributeName=\"transform\" type=\"translate\" from=\"-500 0\" to=\"2000 0\" dur=\"170s\" begin=\"-150s\" repeatCount=\"indefinite\"></animateTransform>\n";
  html += "          <g transform=\"translate(0 90)\"><ellipse cx=\"0\" cy=\"0\" rx=\"150\" ry=\"36\"></ellipse><ellipse cx=\"60\" cy=\"-22\" rx=\"86\" ry=\"42\"></ellipse></g>\n";
  html += "        </g>\n";
  html += "      </g>\n";
  html += "      <g style=\"filter:brightness(" + escape(v.bright) + ") saturate(" + escape(v.sat) + ");transition:filter 300ms\">\n";
  html += "        <path d=\"M-3000 566 L-3000 524 L-300 524 C 0 520 140 500 400 522 C 560 534 640 500 800 506 C 980 512 1100 492 1260 500 C 1400 508 1500 520 1900 516 L4600 516 L4600 566 Z\" fill=\"" + escape(v.hillFill) + "\"></path>\n";
  html += "        <rect x=\"-3000\" y=\"560\" width=\"7600\" height=\"3000\" fill=\"" + escape(v.groundFill) + "\"></rect>\n";
  html += "        <polygon points=\"760,370 1360,670 900,880 300,620\" fill=\"" + escape(v.padFill) + "\"></polygon>\n";
  html += "        <polygon points=\"" + escape(v.shadowPts) + "\" fill=\"#1B2433\" opacity=\"" + escape(v.shadowOp) + "\"></polygon>\n";
  if (v.xmas) {
    html += "        <g>" + v.xmasTrees.map(t => t.body).join("") + "</g>\n";
  } else {
    html += "        <g>\n";
    html += "          <rect x=\"206\" y=\"560\" width=\"8\" height=\"44\" fill=\"#6B5444\"></rect>\n";
    html += "          <ellipse cx=\"210\" cy=\"530\" rx=\"36\" ry=\"50\" fill=\"" + escape(v.treeFill) + "\"></ellipse>\n";
    html += "          <ellipse cx=\"200\" cy=\"518\" rx=\"18\" ry=\"28\" fill=\"#FFFFFF\" fill-opacity=\"0.12\"></ellipse>\n";
    html += "          <rect x=\"146\" y=\"600\" width=\"7\" height=\"34\" fill=\"#6B5444\"></rect>\n";
    html += "          <ellipse cx=\"150\" cy=\"578\" rx=\"26\" ry=\"36\" fill=\"" + escape(v.treeFill) + "\"></ellipse>\n";
    html += "          <rect x=\"1446\" y=\"620\" width=\"8\" height=\"44\" fill=\"#6B5444\"></rect>\n";
    html += "          <ellipse cx=\"1450\" cy=\"590\" rx=\"38\" ry=\"52\" fill=\"" + escape(v.treeFill) + "\"></ellipse>\n";
    html += "          <ellipse cx=\"1440\" cy=\"576\" rx=\"18\" ry=\"28\" fill=\"#FFFFFF\" fill-opacity=\"0.12\"></ellipse>\n";
    html += "        </g>\n";
  }
  html += "        <g stroke=\"#3A3A3A\" fill=\"none\">\n";
  html += "          <path d=\"M 300 412 Q 160 450 -60 428 L -900 410\" stroke-width=\"1.5\"></path>\n";
  html += "          <path d=\"M 300 420 Q 160 458 -60 436 L -900 418\" stroke-width=\"1.5\"></path>\n";
  html += "          <path d=\"" + escape(v.gridD) + "\" stroke=\"#2A3242\" stroke-width=\"2\"></path>\n";
  html += "        </g>\n";
  html += "        <line x1=\"300\" y1=\"590\" x2=\"300\" y2=\"396\" stroke=\"#6E5A48\" stroke-width=\"7\" stroke-linecap=\"round\"></line>\n";
  html += "        <line x1=\"280\" y1=\"414\" x2=\"320\" y2=\"410\" stroke=\"#6E5A48\" stroke-width=\"5\" stroke-linecap=\"round\"></line>\n";
  html += "        <circle cx=\"284\" cy=\"410\" r=\"3\" fill=\"#CBD5E1\"></circle>\n";
  html += "        <circle cx=\"316\" cy=\"406\" r=\"3\" fill=\"#CBD5E1\"></circle>\n";
  if (v.isGeneric) {
    html += "        <polygon points=\"680,210 1040,390 1160,440 800,260\" fill=\"#2C3646\" stroke=\"#1B2433\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "        <polygon points=\"920,730 1160,610 1160,440 920,560\" fill=\"#D8CFC1\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "        <polygon points=\"920,560 1160,440 1040,390\" fill=\"#CCC2B3\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "        <g transform=\"matrix(1 -0.5 0 1 920 730)\">\n";
    html += "          <rect x=\"0\" y=\"-10\" width=\"240\" height=\"10\" fill=\"#B8AD9C\"></rect>\n";
    html += "          <rect x=\"10\" y=\"-115\" width=\"32\" height=\"115\" fill=\"#3D4B60\" stroke=\"#2A3242\" stroke-width=\"1.4\"></rect>\n";
    html += "          <circle cx=\"36\" cy=\"-56\" r=\"2\" fill=\"#E2E8F0\"></circle>\n";
    html += "          <rect x=\"60\" y=\"-130\" width=\"40\" height=\"60\" rx=\"3\" fill=\"#ECEEF1\" stroke=\"#2A3242\" stroke-width=\"1.4\"></rect>\n";
    html += "          <rect x=\"60\" y=\"-86\" width=\"40\" height=\"16\" fill=\"#3A3F47\"></rect>\n";
    html += "          <rect x=\"65\" y=\"-124\" width=\"18\" height=\"4\" fill=\"#E2001A\"></rect>\n";
    html += "          <rect x=\"88\" y=\"-125\" width=\"8\" height=\"6\" fill=\"#1B2433\"></rect>\n";
    html += "          <text x=\"65\" y=\"-106\" font-family=\"Inter, sans-serif\" font-size=\"7\" font-weight=\"700\" fill=\"#4B5563\">FRONIUS</text>\n";
    html += "          <text x=\"65\" y=\"-98\" font-family=\"Inter, sans-serif\" font-size=\"6.5\" fill=\"#6B7280\">Symo</text>\n";
    html += "        </g>\n";
    html += "        <g transform=\"matrix(1 0.5 0 1 560 550)\">\n";
    html += "          <rect x=\"0\" y=\"-170\" width=\"360\" height=\"170\" fill=\"#F3EDE3\" stroke=\"#2A3242\" stroke-width=\"1.4\"></rect>\n";
    html += "          <rect x=\"0\" y=\"-10\" width=\"360\" height=\"10\" fill=\"#C9BFB0\"></rect>\n";
    html += "          <rect x=\"22\" y=\"-135\" width=\"94\" height=\"95\" fill=\"" + escape(v.glass) + "\" stroke=\"#2A3242\" stroke-width=\"1.4\"></rect>\n";
    html += "          <line x1=\"69\" y1=\"-135\" x2=\"69\" y2=\"-40\" stroke=\"#2A3242\" stroke-width=\"1.2\"></line>\n";
    html += "          <rect x=\"18\" y=\"-42\" width=\"102\" height=\"4\" fill=\"#B9AE9E\"></rect>\n";
    html += "        </g>\n";
    html += v.layers.walls + v.layers.back;
    html += "        <polygon points=\"560,380 920,560 1040,390 680,210\" fill=\"" + escape(v.roofFill) + "\" stroke=\"#1B2433\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "        <line x1=\"560\" y1=\"380\" x2=\"920\" y2=\"560\" stroke=\"#1B2433\" stroke-width=\"3\"></line>\n";
    html += "        <line x1=\"680\" y1=\"210\" x2=\"1040\" y2=\"390\" stroke=\"#1B2433\" stroke-width=\"3\"></line>\n";
    html += v.layers.roof;
    html += "        <polygon points=\"1068,636 1082,643 1082,533 1068,526\" fill=\"#164A8A\" stroke=\"#2A3242\" stroke-width=\"1.2\" stroke-linejoin=\"round\"></polygon>\n";
    html += "        <polygon points=\"1068,526 1116,502 1130,509 1082,533\" fill=\"#3B7CC9\" stroke=\"#2A3242\" stroke-width=\"1.2\" stroke-linejoin=\"round\"></polygon>\n";
    html += "        <g transform=\"matrix(1 -0.5 0 1 934 737)\">\n";
    html += "          <rect x=\"148\" y=\"-130\" width=\"48\" height=\"110\" rx=\"3\" fill=\"#1F5FAE\" stroke=\"" + escape(v.batStroke) + "\" stroke-width=\"" + escape(v.batStrokeW) + "\"></rect>\n";
    html += "          <rect x=\"156\" y=\"-120\" width=\"32\" height=\"90\" rx=\"2\" fill=\"#0E2744\"></rect>\n";
    html += "          <rect x=\"156\" y=\"" + escape(v.socY) + "\" width=\"32\" height=\"" + escape(v.socH) + "\" rx=\"2\" fill=\"#34C77B\"></rect>\n";
    if (v.hasReserve) html += "          <line x1=\"146\" x2=\"198\" y1=\"" + escape(v.reserveY) + "\" y2=\"" + escape(v.reserveY) + "\" stroke=\"#FFC94A\" stroke-width=\"4\" stroke-linecap=\"round\"><title>ESS reserve</title></line>\n";
    html += "          <text x=\"156\" y=\"-18\" font-family=\"Inter, sans-serif\" font-size=\"9\" font-weight=\"700\" fill=\"#FFFFFF\">victron</text>\n";
    html += "        </g>\n";
  }
  if (v.isMine) {
    html += v.layers.back;
    html += "<polygon points=\"820,230 1000,320 740,450 560,360\" fill=\"#D3CDC2\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += v.layers.roof;
    html += "<polygon points=\"740,740 1000,610 1000,320 740,450\" fill=\"#D6CEC0\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "<g transform=\"matrix(1 -0.5 0 1 740 740)\">\n";
    html += "  <rect x=\"0\" y=\"-8\" width=\"260\" height=\"8\" fill=\"#B8AD9C\"></rect>\n";
    html += "  <rect x=\"20\" y=\"-264\" width=\"40\" height=\"50\" fill=\"#6B5F52\"></rect>\n";
    html += "  <rect x=\"26\" y=\"-258\" width=\"30\" height=\"40\" fill=\"" + escape(v.glass) + "\" stroke=\"#2A3242\" stroke-width=\"1.2\"></rect>\n";
    html += "  <rect x=\"118\" y=\"-182\" width=\"24\" height=\"24\" fill=\"" + escape(v.glass) + "\" stroke=\"#2A3242\" stroke-width=\"1.2\"></rect>\n";
    html += "  <rect x=\"190\" y=\"-182\" width=\"24\" height=\"24\" fill=\"" + escape(v.glass) + "\" stroke=\"#2A3242\" stroke-width=\"1.2\"></rect>\n";
    html += "  <rect x=\"118\" y=\"-100\" width=\"24\" height=\"24\" fill=\"" + escape(v.glass) + "\" stroke=\"#2A3242\" stroke-width=\"1.2\"></rect>\n";
    html += "  <rect x=\"14\" y=\"-128\" width=\"36\" height=\"58\" rx=\"3\" fill=\"#ECEEF1\" stroke=\"#2A3242\" stroke-width=\"1.3\"></rect>\n";
    html += "  <rect x=\"14\" y=\"-86\" width=\"36\" height=\"16\" fill=\"#3A3F47\"></rect>\n";
    html += "  <rect x=\"18\" y=\"-122\" width=\"17\" height=\"4\" fill=\"#E2001A\"></rect>\n";
    html += "  <rect x=\"38\" y=\"-123\" width=\"8\" height=\"6\" fill=\"#1B2433\"></rect>\n";
    html += "  <text x=\"18\" y=\"-104\" font-family=\"Inter, sans-serif\" font-size=\"6.5\" font-weight=\"700\" fill=\"#4B5563\">FRONIUS</text>\n";
    html += "  <text x=\"18\" y=\"-96\" font-family=\"Inter, sans-serif\" font-size=\"6\" fill=\"#6B7280\">Symo</text>\n";
    html += "</g>\n";
    html += v.layers.right;
    html += "<polygon points=\"560,650 740,740 740,450 560,360\" fill=\"#E7E0D3\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "<g transform=\"matrix(1 0.5 0 1 560 650)\">\n";
    html += "  <rect x=\"0\" y=\"-8\" width=\"180\" height=\"8\" fill=\"#C9BFB0\"></rect>\n";
    html += "  <rect x=\"26\" y=\"-56\" width=\"30\" height=\"56\" fill=\"#5A3E2E\" stroke=\"#2A3242\" stroke-width=\"1.2\"></rect>\n";
    html += "  <rect x=\"12\" y=\"-70\" width=\"60\" height=\"7\" fill=\"#2A2F36\"></rect>\n";
    html += "  <rect x=\"14\" y=\"-63\" width=\"56\" height=\"5\" fill=\"#000000\" fill-opacity=\"0.18\"></rect>\n";
    html += "  <circle cx=\"42\" cy=\"-55\" r=\"3.5\" fill=\"#F4F1E8\"></circle>\n";
    html += "</g>\n";
    html += v.layers.left;
    html += "<line x1=\"560\" y1=\"360\" x2=\"740\" y2=\"450\" stroke=\"#2F343B\" stroke-width=\"3.5\"></line>\n";
    html += "<line x1=\"740\" y1=\"450\" x2=\"1000\" y2=\"320\" stroke=\"#2F343B\" stroke-width=\"3.5\"></line>\n";
    html += "<polygon points=\"1000,425 1090,470 950,540 860,495\" fill=\"#4A515B\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "<polygon points=\"950,725 1090,655 1090,470 950,540\" fill=\"#2E343C\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "<polygon points=\"860,680 950,725 950,540 860,495\" fill=\"#3C434D\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "<g transform=\"matrix(1 0.5 0 1 860 680)\" stroke=\"#2A3037\" stroke-width=\"1.2\"><line x1=\"11\" y1=\"-185\" x2=\"11\" y2=\"0\"></line><line x1=\"22\" y1=\"-185\" x2=\"22\" y2=\"0\"></line><line x1=\"33\" y1=\"-185\" x2=\"33\" y2=\"0\"></line><line x1=\"44\" y1=\"-185\" x2=\"44\" y2=\"0\"></line><line x1=\"55\" y1=\"-185\" x2=\"55\" y2=\"0\"></line><line x1=\"66\" y1=\"-185\" x2=\"66\" y2=\"0\"></line><line x1=\"77\" y1=\"-185\" x2=\"77\" y2=\"0\"></line></g>\n";
    html += "<g transform=\"matrix(1 -0.5 0 1 950 725)\" stroke=\"#23282F\" stroke-width=\"1.2\"><line x1=\"14\" y1=\"-185\" x2=\"14\" y2=\"0\"></line><line x1=\"28\" y1=\"-185\" x2=\"28\" y2=\"0\"></line><line x1=\"42\" y1=\"-185\" x2=\"42\" y2=\"0\"></line><line x1=\"56\" y1=\"-185\" x2=\"56\" y2=\"0\"></line><line x1=\"70\" y1=\"-185\" x2=\"70\" y2=\"0\"></line><line x1=\"84\" y1=\"-185\" x2=\"84\" y2=\"0\"></line><line x1=\"98\" y1=\"-185\" x2=\"98\" y2=\"0\"></line><line x1=\"112\" y1=\"-185\" x2=\"112\" y2=\"0\"></line><line x1=\"126\" y1=\"-185\" x2=\"126\" y2=\"0\"></line></g>\n";
    html += "<g transform=\"matrix(1 0.5 0 1 860 680)\"><rect x=\"44\" y=\"-120\" width=\"26\" height=\"38\" fill=\"" + escape(v.glass) + "\" stroke=\"#1B2433\" stroke-width=\"1.2\"></rect></g>\n";
    html += "<polygon points=\"802,709 826,721 826,621 802,609\" fill=\"#164A8A\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "<polygon points=\"802,609 826,621 868,600 844,588\" fill=\"#3B7CC9\" stroke=\"#2A3242\" stroke-width=\"1.4\" stroke-linejoin=\"round\"></polygon>\n";
    html += "<g transform=\"matrix(1 -0.5 0 1 826 721)\">\n";
    html += "  <rect x=\"0\" y=\"-100\" width=\"42\" height=\"100\" rx=\"2\" fill=\"#1F5FAE\" stroke=\"" + escape(v.batStroke) + "\" stroke-width=\"" + escape(v.batStrokeW) + "\"></rect>\n";
    html += "  <rect x=\"8\" y=\"-88\" width=\"26\" height=\"64\" rx=\"2\" fill=\"#0E2744\"></rect>\n";
    html += "  <rect x=\"8\" y=\"" + escape(v.socY2) + "\" width=\"26\" height=\"" + escape(v.socH2) + "\" rx=\"2\" fill=\"#34C77B\"></rect>\n";
    if (v.hasReserve) html += "  <line x1=\"-2\" x2=\"44\" y1=\"" + escape(v.reserveY2) + "\" y2=\"" + escape(v.reserveY2) + "\" stroke=\"#FFC94A\" stroke-width=\"4\" stroke-linecap=\"round\"><title>ESS reserve</title></line>\n";
    html += "  <text x=\"8\" y=\"-9\" font-family=\"Inter, sans-serif\" font-size=\"8\" font-weight=\"700\" fill=\"#FFFFFF\">victron</text>\n";
    html += "</g>\n";
  }
  html += v.layers.front;
  html += "      </g>\n";
  html += "      <g opacity=\"" + escape(v.fogOp) + "\">\n";
  html += "        <rect x=\"-3000\" y=\"430\" width=\"7600\" height=\"260\" fill=\"url(#fogG)\"></rect>\n";
  html += "      </g>\n";
  if (v.isGeneric) {
    html += "      <g fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n";
  // One flow path per PV array, from its panels to the PV junction.
    for (const a of v.arrayViews) html += "        <path d=\"" + escape(a.track) + "\" data-track=\"a" + a.i + "\" stroke=\"" + escape(a.col) + "\" stroke-opacity=\"" + escape(a.trackOp) + "\" stroke-width=\"3\"></path>" + flowDots(v, bind("ref", a.ref), "" + escape(a.track) + "", "" + escape(a.col) + "", 15) + "\n";
    html += "        <path d=\"" + escape(v.pvJunction) + "\" data-track=\"pv\" stroke=\"#F5B82E\" stroke-opacity=\"" + escape(v.track.pv) + "\" stroke-width=\"3\"></path>\n";
    html += "        <path d=\"M 985 572 L 920 605 L 860 575\" data-track=\"home\" stroke=\"#A78BFA\" stroke-opacity=\"" + escape(v.track.home) + "\" stroke-width=\"3\"></path>\n";
    html += "        <path d=\"M 1020 590 L 1068 566\" data-track=\"bat\" stroke=\"#34C77B\" stroke-opacity=\"" + escape(v.track.bat) + "\" stroke-width=\"3\"></path>\n";
    html += "        <path d=\"M 300 412 Q 440 450 560 398\" data-track=\"grid\" stroke=\"" + escape(v.gridTrackCol) + "\" stroke-dasharray=\"" + escape(v.gridDash) + "\" stroke-opacity=\"" + escape(v.track.grid) + "\" stroke-width=\"3\"></path>\n";
    html += "        " + flowDots(v, bind("ref", v.pvRef), "" + escape(v.pvJunction) + "", "#F5B82E", 15) + "\n";
    html += "        " + flowDots(v, bind("ref", v.homeRef), "M 985 572 L 920 605 L 860 575", "#A78BFA", 15) + "\n";
    html += "        " + flowDots(v, bind("ref", v.batRef), "M 1020 590 L 1068 566", "#34C77B", 12) + "\n";
    html += "        " + flowDots(v, bind("ref", v.gridRef), "M 300 412 Q 440 450 560 398", "#4C9AFF", 15) + "\n";
    html += "      </g>\n";
  }
  if (v.isMine) {
    html += "      <g fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n";
  // One flow path per PV array, from its panels to the PV junction.
    for (const a of v.arrayViews) html += "        <path d=\"" + escape(a.track) + "\" data-track=\"a" + a.i + "\" stroke=\"" + escape(a.col) + "\" stroke-opacity=\"" + escape(a.trackOp) + "\" stroke-width=\"3\"></path>" + flowDots(v, bind("ref", a.ref), "" + escape(a.track) + "", "" + escape(a.col) + "", 15) + "\n";
    html += "        <path d=\"M 740 568 L 740 630 L 754 623\" data-track=\"pv\" stroke=\"#F5B82E\" stroke-opacity=\"" + escape(v.track.pv) + "\" stroke-width=\"3\"></path>" + flowDots(v, bind("ref", v.pvRef), "M 740 568 L 740 630 L 754 623", "#F5B82E", 12) + "\n";
    html += "        <path d=\"M 760 635 L 740 645 L 722 636\" data-track=\"home\" stroke=\"#A78BFA\" stroke-opacity=\"" + escape(v.track.home) + "\" stroke-width=\"3\"></path>" + flowDots(v, bind("ref", v.homeRef), "M 760 635 L 740 645 L 722 636", "#A78BFA", 12) + "\n";
    html += "        <path d=\"M 790 626 L 810 631\" data-track=\"bat\" stroke=\"#34C77B\" stroke-opacity=\"" + escape(v.track.bat) + "\" stroke-width=\"3\"></path>" + flowDots(v, bind("ref", v.batRef), "M 790 626 L 810 631", "#34C77B", 10) + "\n";
    html += "        <path d=\"M 300 412 Q 430 470 560 470\" data-track=\"grid\" stroke=\"" + escape(v.gridTrackCol) + "\" stroke-dasharray=\"" + escape(v.gridDash) + "\" stroke-opacity=\"" + escape(v.track.grid) + "\" stroke-width=\"3\"></path>" + flowDots(v, bind("ref", v.gridRef), "M 300 412 Q 430 470 560 470", "#4C9AFF", 15) + "\n";
    html += "      </g>\n";
  }
  if (v.isGeneric) {
    html += "      <g transform=\"matrix(1 0.5 0 1 560 550)\">\n";
    html += "        <rect x=\"23\" y=\"-134\" width=\"45\" height=\"93\" fill=\"#FFC872\" opacity=\"" + escape(v.glowOp) + "\"></rect>\n";
    html += "        <rect x=\"70\" y=\"-134\" width=\"45\" height=\"93\" fill=\"#FFC872\" opacity=\"" + escape(v.glowOp) + "\"></rect>\n";
    html += "        <rect x=\"136\" y=\"-124\" width=\"204\" height=\"84\" rx=\"6\" fill=\"#0B1220\" fill-opacity=\"0.93\"></rect>\n";
    html += "        <foreignObject x=\"136\" y=\"-124\" width=\"204\" height=\"84\">\n";
    html += "          <div style=\"padding:12px 14px;font-family:Inter, sans-serif\">\n";
    html += "            <div style=\"display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;letter-spacing:0.12em;color:#94A3B8\"><span style=\"width:14px;height:4px;border-radius:2px;background:#A78BFA\"></span>HOME</div>\n";
    html += "            <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:32px;line-height:1;color:#F8FAFC;margin-top:8px;white-space:nowrap\">" + escape(v.homeV) + "<span style=\"font-size:15px;color:#94A3B8;margin-left:6px\">kW</span></div>\n";
    html += "          </div>\n";
    html += "        </foreignObject>\n";
    html += "      </g>\n";
  }
  if (v.isMine) {
    html += "      <g transform=\"matrix(1 0.5 0 1 560 650)\">\n";
    html += "        <rect x=\"16\" y=\"-154\" width=\"154\" height=\"72\" rx=\"6\" fill=\"#0B1220\" fill-opacity=\"0.93\"></rect>\n";
    html += "        <foreignObject x=\"16\" y=\"-154\" width=\"154\" height=\"72\">\n";
    html += "          <div style=\"padding:10px 12px;font-family:Inter, sans-serif\">\n";
    html += "            <div style=\"display:flex;align-items:center;gap:7px;font-size:11px;font-weight:600;letter-spacing:0.12em;color:#94A3B8\"><span style=\"width:12px;height:4px;border-radius:2px;background:#A78BFA\"></span>HOME</div>\n";
    html += "            <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:26px;line-height:1;color:#F8FAFC;margin-top:7px;white-space:nowrap\">" + escape(v.homeV) + "<span style=\"font-size:13px;color:#94A3B8;margin-left:5px\">kW</span></div>\n";
    html += "          </div>\n";
    html += "        </foreignObject>\n";
    html += "      </g>\n";
  }
  html += "      <g opacity=\"" + escape(v.rainOp) + "\">\n";
  html += "        <g>\n";
  html += "          <animateTransform attributeName=\"transform\" type=\"translate\" from=\"0 -80\" to=\"0 0\" dur=\"0.32s\" repeatCount=\"indefinite\"></animateTransform>\n";
  html += "          <rect x=\"-3000\" y=\"-2000\" width=\"7600\" height=\"4000\" fill=\"url(#rainP)\"></rect>\n";
  html += "        </g>\n";
  html += "      </g>\n";
  html += "      <g opacity=\"" + escape(v.snowFallOp) + "\">\n";
  html += "        <g>\n";
  html += "          <animateTransform attributeName=\"transform\" type=\"translate\" from=\"0 -120\" to=\"0 0\" dur=\"6s\" repeatCount=\"indefinite\"></animateTransform>\n";
  html += "          <rect x=\"-3000\" y=\"-2000\" width=\"7600\" height=\"4000\" fill=\"url(#snowP)\"></rect>\n";
  html += "        </g>\n";
  html += "      </g>\n";
  if (v.xmas) {
    // The Christmas lights glow above the day/night dimming, but stay under the labels and cards.
    // Their click areas come last, above the scene's other click areas.
    html += "      <g pointer-events=\"none\" aria-hidden=\"true\">" + v.xmasHouse.lights + v.xmasTrees.map(t => t.lights).join("") + "</g>\n";
  }
  html += "      <g stroke=\"#FFFFFF\" stroke-opacity=\"0.7\" stroke-width=\"1.2\">\n";
  html += "        <line x1=\"" + escape(300 + Number(v.solarCardW)) + "\" y1=\"130\" x2=\"" + escape(v.solLx) + "\" y2=\"" + escape(v.solLy) + "\"></line>\n";
  html += "        <line x1=\"" + escape(v.batLx) + "\" y1=\"" + escape(v.batLy) + "\" x2=\"1180\" y2=\"" + escape(v.batLy2) + "\" class=\"lift\"></line>\n";
  html += "      </g>\n";
  html += "      <circle cx=\"" + escape(v.solLx) + "\" cy=\"" + escape(v.solLy) + "\" r=\"4\" fill=\"#FFFFFF\"></circle>\n";
  html += "      <foreignObject x=\"300\" y=\"40\" width=\"" + escape(v.solarCardW) + "\" height=\"" + escape(v.solarCardH) + "\">\n";
  html += "        <div style=\"height:100%;background:rgba(11,18,32,0.9);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:16px 18px;font-family:Inter, sans-serif;display:flex;gap:18px\">\n";
  html += "        <div style=\"flex-shrink:0\">\n";
  html += "          <div style=\"display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:0.12em;color:#94A3B8\"><span style=\"width:16px;height:4px;border-radius:2px;background:#F5B82E\"></span>SOLAR</div>\n";
  html += "          <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:36px;line-height:1;color:#F8FAFC;margin-top:12px;white-space:nowrap\">" + escape(v.pvV) + "<span style=\"font-size:16px;color:#94A3B8;margin-left:8px\">kW</span></div>\n";
  if (v.hasSolarRows) {
    html += "          <div style=\"font-size:12px;color:#94A3B8;margin-top:10px\">" + escape(v.solarTotalNote) + "</div>\n";
  } else {
    html += "          <div style=\"font-size:12px;color:#CBD5E1;margin-top:10px;white-space:nowrap\">" + escape(v.solarSub) + "</div>\n";
  }
  html += "        </div>\n";
  if (v.hasSolarRows) {
    html += "        <div style=\"flex:1;min-width:0;display:grid;grid-template-columns:repeat(" + escape(v.solarCols) + ",minmax(0,1fr));grid-auto-flow:column;grid-template-rows:repeat(" + escape(Math.ceil(v.solarRows.length / v.solarCols)) + ",auto);align-content:center;gap:12px 18px;border-left:1px solid rgba(148,163,184,0.16);padding-left:16px\">\n";
    for (const r of v.solarRows) {
      html += "          <div><div style=\"display:flex;align-items:baseline;gap:7px;font-size:14px;font-weight:500;color:#E2E8F0;white-space:nowrap\"><span style=\"width:10px;height:10px;border-radius:2px;background:" + escape(r.col) + ";flex-shrink:0;align-self:center\"></span><span style=\"overflow:hidden;text-overflow:ellipsis\">" + escape(r.name) + "</span><span style=\"margin-left:auto;font-family:Orbitron, sans-serif;font-weight:700;font-size:19px;color:#F8FAFC\">" + escape(r.val) + "</span><span style=\"font-size:12px;color:#94A3B8\">kW</span></div>";
      html += "<div style=\"display:flex;align-items:center;gap:7px;margin-top:6px\"><div style=\"flex:1;height:6px;border-radius:3px;background:rgba(148,163,184,0.18);overflow:hidden\"><div style=\"height:100%;width:" + escape(r.barW) + ";background:" + escape(r.col) + "\"></div></div><span style=\"font-family:JetBrains Mono, monospace;font-size:12px;color:#CBD5E1;min-width:34px;text-align:right\">" + escape(r.pct) + "</span></div></div>\n";
    }
    html += "        </div>\n";
  }
  html += "        </div>\n";
  html += "      </foreignObject>\n";
  html += "      <foreignObject class=\"lift\" x=\"" + escape(v.gridX) + "\" y=\"" + escape(v.gridTagY) + "\" width=\"222\" height=\"" + escape(v.gridCardH) + "\">\n";
  html += "        <div style=\"height:100%;background:rgba(11,18,32,0.9);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:16px 18px;font-family:Inter, sans-serif\">\n";
  html += "          <div style=\"display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:0.12em;color:#94A3B8\"><span style=\"width:16px;height:4px;border-radius:2px;background:#4C9AFF\"></span>GRID · " + escape(v.gridLbl) + "</div>\n";
  html += "          <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:36px;line-height:1;color:#F8FAFC;margin-top:12px;white-space:nowrap\">" + escape(v.gridV) + "<span style=\"font-size:16px;color:#94A3B8;margin-left:8px\">" + escape(v.gridUnit) + "</span></div>\n";
  if (v.hasGridPhases) {
    html += "          <div class=\"grid-phases\">";
    for (const r of v.gridPhaseRows) html += "<div title=\"" + escape(r.title) + "\"><span>" + escape(r.name) + "</span><i><b style=\"width:" + escape(r.w) + ";background:" + escape(r.col) + "\"></b></i><em>" + escape(r.val) + "</em></div>";
    html += "</div>\n";
  }
  if (v.hasGridStats) html += "          " + "<div class=\"grid-stats\"><div class=\"grid-stats-head\"><span>" + escape(v.gridPeriodLabel) + "</span><b>\u21BB</b></div><div class=\"grid-stats-cols\"><div class=\"exp\"><small>\u2193 Exported</small><strong>" + escape(v.gridExp) + "</strong></div><div class=\"imp\"><small>\u2191 Imported</small><strong>" + escape(v.gridImp) + "</strong></div></div></div>" + "\n";
  html += "        </div>\n";
  html += "      </foreignObject>\n";
  if (v.showPulse) {
    html += "        <circle cx=\"" + escape(v.pulseX) + "\" cy=\"" + escape(v.pulseY) + "\" r=\"40\" fill=\"none\" stroke=\"#34C77B\" stroke-width=\"3\">\n";
    html += "          <animate attributeName=\"r\" from=\"38\" to=\"92\" dur=\"2.2s\" repeatCount=\"indefinite\"></animate>\n";
    html += "          <animate attributeName=\"stroke-opacity\" from=\"0.9\" to=\"0\" dur=\"2.2s\" repeatCount=\"indefinite\"></animate>\n";
    html += "        </circle>\n";
  }
  html += "      <g role=\"button\" tabindex=\"0\" aria-label=\"Open battery history\" " + bind("onkeydown", v.batKey) + " " + bind("onclick", v.openHistory) + " " + bind("onmouseenter", v.batEnter) + " " + bind("onmouseleave", v.batLeave) + " style=\"cursor:pointer\">\n";
  html += "        <polygon points=\"" + escape(v.hitPts) + "\" fill=\"#000000\" fill-opacity=\"0\"></polygon>\n";
  html += "        <foreignObject class=\"lift\" x=\"1180\" y=\"" + escape(v.batY) + "\" width=\"222\" height=\"" + escape(v.batCardH) + "\">\n";
  html += "          <div style=\"height:100%;background:rgba(11,18,32,0.93);border:1.5px solid " + escape(v.batTagStroke) + ";border-radius:12px;padding:16px 18px 0;font-family:Inter, sans-serif;display:flex;flex-direction:column;transition:border-color 200ms\">\n";
  html += "            <div style=\"display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:0.12em;color:#94A3B8\"><span style=\"width:16px;height:4px;border-radius:2px;background:#34C77B\"></span>VICTRON</div>\n";
  html += "            <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:44px;line-height:1;color:#F8FAFC;margin-top:12px\">" + escape(v.socNum) + "<span style=\"font-size:20px;color:#94A3B8;margin-left:4px\">%</span></div>\n";
  if (v.hasCap) html += "            <div style=\"font-size:14px;font-weight:500;color:#CBD5E1;margin-top:7px;white-space:nowrap\">" + escape(v.storedLine) + "</div>\n";
  // Painted with background layers only: Safari/WebKit places positioned or transformed
  // elements inside an SVG foreignObject at the wrong spot.
  html += "            <div class=\"bat-bar\" style=\"--soc:" + escape(v.socPct) + ";--res:" + escape(v.hasReserve ? v.reservePct : "-20px") + "\" title=\"" + escape(v.hasReserve ? "Yellow mark: ESS reserve " + v.reservePct : "State of charge") + "\"></div>";
  if (v.hasReserve) html += v.reserveLabelLeft
    ? "<div class=\"bat-bar-label\"><span style=\"flex:0 0 " + escape(v.reservePct) + "\"></span><span>reserve " + escape(v.reservePct) + "</span></div>"
    : "<div class=\"bat-bar-label\"><span style=\"flex:0 0 " + escape(v.reservePct) + ";display:flex;justify-content:flex-end\"><span>reserve " + escape(v.reservePct) + "</span></span></div>";
  html += "\n";
  html += "            <div style=\"font-size:15px;font-weight:600;color:#34C77B;margin-top:8px;white-space:nowrap\">" + escape(v.batV) + " kW <span style=\"color:#94A3B8;font-weight:500\">" + escape(v.batState) + "</span></div>\n";
  if (v.batForecast) html += "            <div style=\"font-size:13px;color:#F5C55A;margin-top:4px;white-space:nowrap\">" + escape(v.batForecast) + "</div>\n";
  if (!v.paybackSet) html += "            <div class=\"payback-hint\" role=\"link\" " + bind("onclick", v.openPayback) + " title=\"Enter your electricity prices and battery cost to see the payback\"><span>Set up payback</span><span>\u2192</span></div>\n";
  html += "            <div style=\"margin-top:" + (v.paybackSet ? "auto" : "0") + ";border-top:1px solid rgba(255,255,255,0.1);display:flex;justify-content:space-between;align-items:center;padding:10px 0 12px;font-size:14px;font-weight:600;color:" + escape(v.histLinkCol) + "\"><span>Battery history</span><span style=\"font-size:16px\">→</span></div>\n";
  html += "          </div>\n";
  html += "        </foreignObject>\n";
  html += "      </g>\n";
  for (const a of v.arrayViews) {
    html += '<g class="array-badge" transform="translate(' + escape(a.badgeX) + ' ' + escape(a.badgeY) + ')" aria-hidden="true"><rect x="' + escape(-a.badgeW / 2) + '" y="-16" width="' + escape(a.badgeW) + '" height="32" rx="8" fill="#101b2c" /><g opacity="' + escape(v.badgeOp) + '"><rect x="' + escape(-a.badgeW / 2 + 10) + '" y="-5" width="10" height="10" rx="2" fill="' + escape(a.col) + '"/><text text-anchor="middle" x="8" y="5" fill="#fff" font-family="Inter,sans-serif" font-size="15">' + escape(a.badgeText) + '</text></g></g>';
  }
  for (const spot of v.hotspots) {
    html += "<g class=\"hotspot\" role=\"button\" tabindex=\"0\" aria-label=\"" + escape(spot.label) + "\" " + bind("onclick", spot.go) + " " + bind("onkeydown", spot.key) + "><title>" + escape(spot.label) + "</title><path d=\"" + escape(spot.path) + "\"/></g>\n";
  }
  if (v.hasGridStats) html += "<g class=\"hotspot\" role=\"button\" tabindex=\"0\" aria-label=\"Show grid totals for another period\" " + bind("onclick", v.cycleGridPeriod) + "><title>Tap for today, this week, this month, this year</title><path d=\"M" + escape(v.gridX) + " " + escape(v.gridStatsY) + " h222 v96 h-222Z\"></path></g>\n";
  if (v.xmas) {
    // Click areas of the Christmas lights: each tree and the house is a button.
    const h = v.xmasHouse;
    html += "<g class=\"xmas-hit\" role=\"button\" tabindex=\"0\" aria-pressed=\"" + (h.lit ? "true" : "false") + "\" aria-label=\"" + escape(h.label) + "\" " + bind("onclick", h.go) + " " + bind("onkeydown", h.key) + "><title>" + escape(h.label) + "</title><path class=\"xmas-area\" d=\"" + escape(h.d) + "\" stroke-width=\"20\"></path></g>\n";
    for (const t of v.xmasTrees) html += "<g class=\"xmas-hit\" role=\"button\" tabindex=\"0\" aria-pressed=\"" + (t.lit ? "true" : "false") + "\" aria-label=\"" + escape(t.label) + "\" " + bind("onclick", t.go) + " " + bind("onkeydown", t.key) + "><title>" + escape(t.label) + "</title><path class=\"xmas-area tree\" d=\"" + escape(t.hit) + "\"></path></g>\n";
  }
  html += "    </svg>\n";
  html += "  </div>\n";
  if (v.narrow) {
    html += "    <div style=\"display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-flow:row dense;gap:8px;padding:12px 12px 0\">\n";
    if (v.gridDown) html += "      <div role=\"alert\" style=\"grid-column:1 / -1;display:flex;align-items:center;gap:8px;background:rgba(220,38,38,0.22);border:1px solid rgba(248,113,113,0.6);color:#FECACA;border-radius:12px;padding:10px 14px;font-size:13px;font-weight:700\"><span style=\"width:8px;height:8px;border-radius:50%;background:#F87171;flex-shrink:0\"></span>" + escape(v.gridBanner) + "</div>\n";
    html += "      <button " + bind("onclick", v.openSolar) + " style=\"text-align:left;border:0;color:inherit;font-family:inherit;cursor:pointer;background:#111A2C;border-radius:12px;padding:12px 14px;" + (v.hasSolarRows ? "grid-column:1 / -1;" : "") + "\"><div style=\"display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\"><span style=\"width:12px;height:3px;border-radius:2px;background:#F5B82E\"></span>SOLAR<span style=\"margin-left:auto;color:#F5B82E;font-size:14px\">→</span></div><div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:24px;color:#F8FAFC;margin-top:6px\">" + escape(v.pvV) + " <span style=\"font-size:12px;color:#94A3B8\">kW</span></div>";
    if (v.hasSolarRows) {
      html += "<div style=\"display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px\">";
      for (const r of v.solarRows) {
        html += "<div style=\"min-width:0\"><div style=\"display:flex;align-items:center;gap:6px;font-size:12px;color:#CBD5E1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis\"><span style=\"width:8px;height:8px;border-radius:2px;background:" + escape(r.col) + ";flex-shrink:0\"></span>" + escape(r.name) + "</div><div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:17px;color:#F8FAFC;margin-top:4px\">" + escape(r.val) + " <span style=\"font-family:Inter, sans-serif;font-size:11px;font-weight:500;color:#94A3B8\">kW" + (r.pct ? " · " + escape(r.pct) : "") + "</span></div><div style=\"height:4px;border-radius:2px;background:rgba(148,163,184,0.18);margin-top:6px;overflow:hidden\"><div style=\"height:100%;width:" + escape(r.barW) + ";background:" + escape(r.col) + "\"></div></div></div>";
      }
      html += "</div>";
    }
    html += "</button>\n";
    html += "      <div style=\"background:#111A2C;border-radius:12px;padding:12px 14px\"><div style=\"display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\"><span style=\"width:12px;height:3px;border-radius:2px;background:#A78BFA\"></span>HOME</div><div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:24px;color:#F8FAFC;margin-top:6px\">" + escape(v.homeV) + " <span style=\"font-size:12px;color:#94A3B8\">kW</span></div></div>\n";
    html += "      <div style=\"background:#111A2C;border-radius:12px;padding:12px 14px;" + (v.hasGridStats || v.hasGridPhases ? "grid-column:1 / -1;" : "") + "\"><div style=\"display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\"><span style=\"width:12px;height:3px;border-radius:2px;background:#4C9AFF\"></span>GRID · " + escape(v.gridLbl) + "</div><div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:24px;color:#F8FAFC;margin-top:6px\">" + escape(v.gridV) + " <span style=\"font-size:12px;color:#94A3B8\">" + escape(v.gridUnit) + "</span></div>" + (v.hasGridPhases ? "<div class=\"grid-phases\">" + v.gridPhaseRows.map(r => "<div title=\"" + escape(r.title) + "\"><span>" + escape(r.name) + "</span><i><b style=\"width:" + escape(r.w) + ";background:" + escape(r.col) + "\"></b></i><em>" + escape(r.val) + "</em></div>").join("") + "</div>" : "") + (v.hasGridStats ? "<button class=\"grid-stats-btn\" " + bind("onclick", v.cycleGridPeriod) + ">" + "<div class=\"grid-stats\"><div class=\"grid-stats-head\"><span>" + escape(v.gridPeriodLabel) + "</span><b>\u21BB</b></div><div class=\"grid-stats-cols\"><div class=\"exp\"><small>\u2193 Exported</small><strong>" + escape(v.gridExp) + "</strong></div><div class=\"imp\"><small>\u2191 Imported</small><strong>" + escape(v.gridImp) + "</strong></div></div></div>" + "</button>" : "") + "</div>\n";
    html += "      <button " + bind("onclick", v.openHistory) + " style=\"text-align:left;border:1px solid rgba(52,199,123,0.4);background:#111A2C;border-radius:12px;padding:12px 14px;cursor:pointer;color:inherit;font-family:inherit\"><div style=\"display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\"><span style=\"width:12px;height:3px;border-radius:2px;background:#34C77B\"></span>BATTERY<span style=\"margin-left:auto;color:#34C77B\">→</span></div><div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:24px;color:#F8FAFC;margin-top:6px\">" + escape(v.socNum) + "<span style=\"font-size:12px;color:#94A3B8\">%</span></div>" + (v.hasCap ? "<div style=\"font-size:12px;color:#CBD5E1;margin-top:2px\">" + escape(v.storedLine) + "</div>" : "") + "<div style=\"font-size:12px;font-weight:600;color:#34C77B;margin-top:2px\">" + escape(v.batV) + " kW " + escape(v.batState) + "</div>" + (v.batForecast ? "<div style=\"font-size:12px;color:#F5C55A;margin-top:2px\">" + escape(v.batForecast) + "</div>" : "") + "</button>\n";
    html += "    </div>\n";
  }
  if (v.demo) {
    html += "<div style=\"position:" + escape(v.ovPos) + ";top:16px;right:16px;width:" + escape(v.ovW) + ";margin:" + escape(v.ovMargin) + ";background:rgba(11,18,32,0.84);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(148,163,184,0.16);border-radius:16px;padding:14px;z-index:7;max-height:calc(100% - 32px);overflow-y:auto\">\n";
    html += "    <button " + bind("onclick", v.toggleCond) + " style=\"width:100%;display:flex;justify-content:space-between;align-items:center;gap:10px;background:none;border:0;padding:0;cursor:pointer;font-family:Inter, sans-serif;text-align:left\">\n";
    html += "      <div style=\"min-width:0\">\n";
    html += "        <div style=\"font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\">PREVIEW CONDITIONS</div>\n";
    html += "        <div style=\"font-size:14px;font-weight:600;color:#F1F5F9;margin-top:3px\">" + escape(v.condSummary) + "</div>\n";
    html += "      </div>\n";
    html += "      <span style=\"color:#94A3B8;font-size:14px;transform:rotate(" + escape(v.condRot) + ");transition:transform 200ms\">▾</span>\n";
    html += "    </button>\n";
    if (v.condShow) {
      html += "    <div style=\"font-size:12px;font-weight:600;color:#CBD5E1;margin-top:14px\">Weather</div>\n";
      html += "    <div style=\"display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:6px\">\n";
      for (const c of v.wxChips) {
        html += "        <button " + bind("onclick", c.go) + " style=\"border:1px solid " + escape(c.bd) + ";background:" + escape(c.bg) + ";color:" + escape(c.fg) + ";border-radius:8px;padding:7px 4px;font-family:Inter, sans-serif;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis\">" + escape(c.label) + "</button>\n";
      }
      html += "    </div>\n";
      html += "    <div style=\"font-family:JetBrains Mono, monospace;font-size:11px;color:#64748B;margin-top:8px;line-height:1.5\">weather.pirateweather: <span style=\"color:#CBD5E1\">" + escape(v.haState) + "</span><br>fallback: weather.forecast_home</div>\n";
      html += "    <div style=\"font-size:12px;font-weight:600;color:#CBD5E1;margin-top:14px\">Day</div>\n";
      html += "    <div style=\"display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:6px\">\n";
      for (const c of v.dateChips) {
        html += "        <button " + bind("onclick", c.go) + " style=\"border:1px solid " + escape(c.bd) + ";background:" + escape(c.bg) + ";color:" + escape(c.fg) + ";border-radius:8px;padding:7px 4px;font-family:Inter, sans-serif;font-size:12px;font-weight:600;cursor:pointer\">" + escape(c.label) + "</button>\n";
      }
      html += "    </div>\n";
      html += "    <div style=\"font-size:12px;font-weight:600;color:#CBD5E1;margin-top:14px\">House</div>\n";
      html += "    <div style=\"display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;margin-top:6px\">\n";
      for (const c of v.houseChips) {
        html += "        <button " + bind("onclick", c.go) + " style=\"border:1px solid " + escape(c.bd) + ";background:" + escape(c.bg) + ";color:" + escape(c.fg) + ";border-radius:8px;padding:7px 4px;font-family:Inter, sans-serif;font-size:12px;font-weight:600;cursor:pointer\">" + escape(c.label) + "</button>\n";
      }
      html += "    </div>\n";
      html += "    <div style=\"font-family:JetBrains Mono, monospace;font-size:11px;color:#64748B;margin-top:8px\">sun.sun: <span style=\"color:#CBD5E1\">az " + escape(v.azStr) + "° · el " + escape(v.elStr) + "°</span></div>\n";
      html += "    <div style=\"font-size:11px;color:#64748B;margin-top:10px\">Preview changes the scene only.</div>\n";
    }
    html += "  </div>";
  }
  html += "  <div class=\"scrub-bar\" style=\"position:" + escape(v.ovPos) + ";left:16px;right:" + escape(v.scrubRight) + ";bottom:16px;margin:" + escape(v.scrubMargin) + ";max-width:1120px;transition:right 560ms cubic-bezier(.16,1,.3,1);background:rgba(11,18,32,0.86);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(148,163,184,0.16);border-radius:18px;padding:12px 16px;display:flex;align-items:center;gap:16px;flex-wrap:wrap;z-index:5\">\n";
  html += "    <div style=\"display:" + (v.rangeMode ? "none" : "flex") + ";align-items:center;gap:8px;flex-shrink:0\">\n";
  html += "    <button " + bind("onclick", v.togglePlay) + " title=\"" + escape(v.playTitle) + "\" aria-label=\"" + escape(v.playTitle) + "\" style=\"width:46px;height:46px;border-radius:50%;border:0;background:#2F80ED;color:#fff;display:grid;place-items:center;cursor:pointer;flex-shrink:0\">\n";
  if (v.playing) {
    html += "        <svg width=\"16\" height=\"16\" viewBox=\"0 0 16 16\"><rect x=\"3\" y=\"2\" width=\"3.5\" height=\"12\" rx=\"1\" fill=\"#fff\"></rect><rect x=\"9.5\" y=\"2\" width=\"3.5\" height=\"12\" rx=\"1\" fill=\"#fff\"></rect></svg>\n";
  }
  if (v.paused) {
    html += "        <svg width=\"16\" height=\"16\" viewBox=\"0 0 16 16\"><path d=\"M4 2 L14 8 L4 14 Z\" fill=\"#fff\"></path></svg>\n";
  }
  html += "    </button>\n";
  html += "    <button " + bind("onclick", v.replay) + " title=\"" + escape(v.replayTitle) + "\" aria-label=\"" + escape(v.replayTitle) + "\" class=\"replay-btn\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 12a9 9 0 1 0 3-6.7\"/><path d=\"M3 4v5h5\"/></svg></button>\n";
  html += "    </div>\n";
  html += "    <div style=\"min-width:196px\">\n";
  html += "      <div class=\"range-chips\" role=\"tablist\" aria-label=\"Chart period\">";
  for (const c of v.rangeChips) html += "<button role=\"tab\" aria-selected=\"" + (c.on ? "true" : "false") + "\" class=\"" + (c.on ? "on" : "") + "\" " + bind("onclick", c.go) + ">" + escape(c.label) + "</button>";
  html += "</div>\n";
  html += "      <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:26px;color:#F8FAFC;line-height:1\">" + escape(v.bigLabel) + "</div>\n";
  if (v.hasDateNav) {
    html += "      <div class=\"day-nav\"><button " + bind("onclick", v.prevDay) + (v.canPrev ? "" : " disabled") + " aria-label=\"Previous day\" title=\"Previous day\">\u2039</button>" + (v.rangeMode ? "<label><span>" + escape(v.rangeLabel) + "</span></label>" : "<label title=\"Pick a day to replay\"><span>" + escape(v.dateFull) + "</span><input type=\"date\" value=\"" + escape(v.dateValue) + "\" min=\"" + escape(v.dateMin) + "\" max=\"" + escape(v.dateMax) + "\" " + bind("onchange", v.onDate) + " aria-label=\"Day to replay\"></label>") + "<button " + bind("onclick", v.nextDay) + (v.canNext ? "" : " disabled") + " aria-label=\"Next day\" title=\"Next day\">\u203A</button></div>\n";
    html += "      <div style=\"font-size:12px;color:#94A3B8;margin-top:3px\">" + escape(v.modeLabel) + "</div>\n";
  } else {
    html += "      <div style=\"font-size:12px;color:#94A3B8;margin-top:5px\">" + escape(v.dateFull) + " · " + escape(v.modeLabel) + "</div>\n";
  }
  html += "    </div>\n";
  html += "    <div style=\"flex:1;min-width:min(100%, 280px)\">\n";
  html += "      <div style=\"display:flex;gap:8px\">\n";
  html += "        <div style=\"width:34px;flex-shrink:0;position:relative;height:110px;font-family:JetBrains Mono, monospace;font-size:10px;color:#94A3B8;text-align:right\">\n";
  html += "          <div style=\"position:absolute;right:0;top:-6px\">" + escape(v.upMaxL) + "</div>\n";
  html += "          <div style=\"position:absolute;right:0;top:" + escape(v.zeroPx) + ";transform:translateY(-50%);color:#E2E8F0\">0</div>\n";
  html += "          <div style=\"position:absolute;right:0;bottom:-6px\">" + escape(v.dnMaxL) + "</div>\n";
  html += "        </div>\n";
  html += "        <div " + bind("ref", v.trackRef) + " role=\"slider\" tabindex=\"0\" aria-label=\"Preview time of day\" aria-valuemin=\"0\" aria-valuemax=\"1439\" aria-valuenow=\"" + escape(v.minuteValue) + "\" aria-valuetext=\"" + escape(v.timeStr) + "\" " + bind("onkeydown", v.trackKey) + " " + bind("onpointerdown", v.trackDown) + " " + bind("onpointermove", v.trackMove) + " " + bind("onpointerup", v.trackUp) + " " + bind("onpointercancel", v.trackUp) + " " + bind("onmouseleave", v.trackLeave) + " style=\"position:relative;flex:1;min-width:0;height:110px;cursor:ew-resize;touch-action:none;user-select:none\">\n";
  html += "          <div class=\"bars" + (v.chartLoading ? " loading" : "") + "\" data-focus=\"" + escape(v.legendFocus) + "\" style=\"--zero:" + escape(v.zeroPx) + ";position:absolute;inset:0;display:flex;gap:2px\">\n";
  for (const hr of v.hours) {
    html += "              <div style=\"flex:1;min-width:0;display:flex;flex-direction:column;opacity:" + escape(hr.op) + ";background:" + escape(hr.bg) + ";border-radius:3px\">\n";
    html += "                <div style=\"height:" + escape(v.zeroPx) + ";display:flex;flex-direction:column;justify-content:flex-end\">\n";
    html += "                  <div class=\"forecast-bar\" data-k=\"fc\" style=\"height:" + escape(hr.f) + "\"></div>\n";
    html += "                  <div style=\"display:flex;flex-direction:column;border-radius:4px 4px 0 0;overflow:hidden\">\n";
    html += "                    <div data-k=\"grid\" style=\"height:" + escape(hr.g) + ";background:#4C9AFF\"></div>\n";
    html += "                    <div data-k=\"bat\" style=\"height:" + escape(hr.b) + ";background:#34C77B\"></div>\n";
    for (const part of hr.parts) html += "                    <div data-k=\"" + escape(part.k) + "\" style=\"height:" + escape(part.h) + ";background:" + escape(part.col) + "\"></div>\n";
    html += "                    <div data-k=\"solar\" style=\"height:" + escape(hr.s) + ";background:#F5B82E\"></div>\n";
    html += "                  </div>\n";
    html += "                </div>\n";
    html += "                <div style=\"flex:1;display:flex;flex-direction:column\">\n";
    html += "                  <div style=\"display:flex;flex-direction:column;border-radius:0 0 4px 4px;overflow:hidden\">\n";
    html += "                    <div data-k=\"bat\" style=\"height:" + escape(hr.c) + ";background:#1F7A4D;box-shadow:inset 0 0 0 1px #34C77B\"></div>\n";
    html += "                    <div data-k=\"grid\" style=\"height:" + escape(hr.e) + ";background:#2B4F86;box-shadow:inset 0 0 0 1px #4C9AFF\"></div>\n";
    html += "                  </div>\n";
    html += "                </div>\n";
    html += "              </div>\n";
  }
  html += "          </div>\n";
  html += "          <div style=\"position:absolute;left:0;right:0;top:" + escape(v.zeroPx) + ";height:1px;background:rgba(226,232,240,0.55);pointer-events:none\"></div>\n";
  if (v.barTip && !v.dragging) {
    const t = v.barTip;
    html += "          <div class=\"bar-tip\" role=\"tooltip\" style=\"left:" + escape(t.left) + ";transform:translateX(" + escape(t.shift) + ")\">\n";
    html += "            <div class=\"bar-tip-head\"><span>" + escape(t.title) + "</span>" + (t.tag ? "<span class=\"bar-tip-tag" + (t.tag === "Forecast" ? " fc" : "") + "\">" + escape(t.tag) + "</span>" : "") + "</div>\n";
    for (const sec of t.sections) {
      html += "            <div class=\"bar-tip-sec\"><div class=\"bar-tip-label\"><span>" + escape(sec.label) + "</span><span>" + (sec.total ? escape(sec.total) + " kWh" : "") + "</span></div>\n";
      if (!sec.rows.length && !sec.bare) html += "              <div class=\"bar-tip-row none\">none</div>\n";
      for (const r of sec.rows) html += "              <div class=\"bar-tip-row\"><i class=\"" + (r.dashed ? "forecast-key" : "bar-tip-sw") + "\" style=\"" + escape(r.sw) + "\"></i><span>" + escape(r.name) + "</span><b>" + escape(r.val) + "</b></div>\n";
      html += "            </div>\n";
    }
    if (t.foot) html += "            <div class=\"bar-tip-foot\">" + escape(t.foot) + "</div>\n";
    html += "          </div>\n";
  }

  if (v.showHead) {
  html += "          <div style=\"position:absolute;top:-6px;bottom:-4px;left:" + escape(v.headPct) + ";width:2px;margin-left:-1px;background:#FFFFFF;pointer-events:none;box-shadow:0 0 8px rgba(255,255,255,0.6)\">\n";
  html += "            <div style=\"position:absolute;top:-6px;left:-6px;width:14px;height:14px;border-radius:50%;background:#FFFFFF;box-shadow:0 0 0 3px rgba(47,128,237,0.7)\"></div>\n";
  html += "          </div>\n";
  }
  html += "        </div>\n";
  html += "      </div>\n";
  if (v.rangeTicks) {
    html += "      <div style=\"display:flex;gap:2px;margin:5px 0 0 42px;font-family:JetBrains Mono, monospace;font-size:11px;color:#94A3B8;pointer-events:none\">";
    for (const t of v.rangeTicks) html += "<span style=\"flex:1;min-width:0;text-align:center;white-space:nowrap\">" + escape(t) + "</span>";
    html += "</div>\n";
  } else {
    html += "      <div style=\"display:flex;justify-content:space-between;margin:5px 0 0 42px;font-family:JetBrains Mono, monospace;font-size:11px;color:#94A3B8;pointer-events:none\">\n";
    html += "        <span>00</span><span>06</span><span>12</span><span>18</span><span>24</span>\n";
    html += "      </div>\n";
  }
  html += "      <div class=\"bar-legend\" data-focus=\"" + escape(v.legendFocus) + "\" style=\"display:flex;gap:12px;flex-wrap:wrap;align-items:center;font-size:12px;color:#CBD5E1;margin-top:6px\">\n";
  // Each key highlights its part in every bar while hovered; a tap pins it (touch screens).
  const key = (k, label, swatch, title) => "        <span class=\"lg" + (v.legendFocus === k ? " on" : "") + "\" data-k=\"" + escape(k) + "\" " + bind("onmouseenter", v.legendEnter(k)) + " " + bind("onmouseleave", v.legendLeave) + " " + bind("onclick", v.legendTap(k)) + (title ? " title=\"" + escape(title) + "\"" : "") + ">" + swatch + escape(label) + "</span>\n";
  const box = col => "<span style=\"width:10px;height:10px;border-radius:2px;background:" + escape(col) + "\"></span>";
  if (v.chartSplit) {
    v.arrayLegend.forEach((a, i) => { html += key("a" + i, a.name, box(a.col)); });
  } else {
    html += key("solar", "Solar", box("#F5B82E"));
  }
  html += key("bat", "Battery", box("#34C77B"));
  html += key("grid", "Grid", box("#4C9AFF"));
  if (v.hasForecast) html += key("fc", "Forecast", "<span class=\"forecast-key\"></span>", v.forecastSource ? "Forecast: " + v.forecastSource : "Solar forecast");
  html += "      </div>\n";
  html += "    </div>\n";
  html += "    <div class=\"bar-actions\">";
  if (v.todayHint) html += "<span class=\"today-hint\" title=\"" + escape(v.todayHint.title) + "\">" + escape(v.todayHint.label) + "</span>";
  if (v.tomorrowHint) html += "<button class=\"tomorrow-hint\" " + bind("onclick", v.tomorrowHint.go) + ">" + escape(v.tomorrowHint.label) + " \u203A</button>";
  html += "    <button " + bind("onclick", v.goNow) + " class=\"now-btn" + (v.isLiveNow ? " live" : "") + "\" title=\"" + escape(v.nowTitle) + "\" aria-label=\"" + escape(v.nowTitle) + "\"><span></span>" + escape(v.nowLabel) + "</button>\n";
  html += "    </div>\n";
  html += "  </div>\n";
  // Statistics box: compact (key figures) by default; its button shows the totals line and the full summary.
  if (v.summary || v.hourInfo) {
    const item = i => "<span class=\"" + escape(i.tone || "") + "\" title=\"" + escape(i.title || i.label) + "\">" + escape(i.label) + " <b" + (i.col ? " style=\"color:" + escape(i.col) + "\"" : "") + ">" + escape(i.value) + "</b></span>";
    const keys = (v.summary || []).filter(i => i.label === "Solar" || i.label === "Self-sufficiency");
    html += "  <section class=\"stats-box" + (v.statsOpen ? " open" : "") + "\" aria-label=\"Energy statistics\" style=\"position:" + escape(v.statsPos) + "\">\n";
    html += "    <div class=\"stats-head\"><span class=\"stats-title\">" + escape(v.statsTitle) + "</span>";
    if (!v.statsOpen) html += "<span class=\"stats-keys\">" + keys.map(item).join("") + "</span>";
    html += "<button class=\"stats-toggle\" " + bind("onclick", v.toggleStats) + " aria-expanded=\"" + (v.statsOpen ? "true" : "false") + "\" title=\"" + (v.statsOpen ? "Show less" : "Show all statistics") + "\" aria-label=\"" + (v.statsOpen ? "Show less" : "Show all statistics") + "\"><svg viewBox=\"0 0 12 12\" width=\"12\" height=\"12\"><path d=\"M2.5 4.5 6 8l3.5-3.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg></button></div>\n";
    if (v.statsOpen) {
      html += "    <div class=\"hour-info\" title=\"" + escape(v.hourInfo) + "\">" + escape(v.hourInfo) + "</div>\n";
      if (v.summary) html += "    <div class=\"day-summary\">" + v.summary.map(item).join("") + "</div>\n";
      html += "    <div class=\"stats-note\">Chart: \u2191 home used \u00B7 \u2193 surplus stored or exported</div>\n";
    }
    html += "  </section>\n";
  }
  html += "</div>\n";
  html += "<div " + bind("onclick", v.closeDrawer) + " style=\"position:absolute;inset:60px 0 0 0;background:rgba(2,6,16,0.5);opacity:" + escape(v.scrimOp) + ";pointer-events:" + escape(v.scrimPe) + ";transition:opacity 400ms;z-index:24\"></div>\n";
  html += "<div role=\"region\" aria-label=\"Energy details\" " + escape(v.drawerInert) + " style=\"position:absolute;top:60px;right:0;bottom:0;width:" + escape(v.drawerW) + ";max-width:100%;background:#0E1626;border-left:1px solid rgba(148,163,184,0.16);box-shadow:-30px 0 60px rgba(0,0,0,0.4);transform:" + escape(v.drawerTf) + ";transition:transform 560ms cubic-bezier(.16,1,.3,1);z-index:25;overflow-y:auto;visibility:" + escape(v.drawerVisibility) + "\">\n";
  html += "  <div style=\"padding:22px 24px 40px\">\n";
  html += "    <div style=\"display:flex;align-items:center;gap:14px\">\n";
  html += "      <div style=\"width:42px;height:42px;border-radius:11px;background:rgba(52,199,123,0.14);display:grid;place-items:center;flex-shrink:0\">\n";
  html += "        " + (v.isBatteryDrawer ? "" : "<svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\"><path fill=\"none\" stroke=\"#34C77B\" stroke-width=\"2\" stroke-linejoin=\"round\" d=\"M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5\"/></svg>") + "<svg " + (v.isBatteryDrawer ? "" : "style=\"display:none\" ") + "width=\"18\" height=\"24\" viewBox=\"0 0 18 24\"><rect x=\"1\" y=\"3\" width=\"16\" height=\"20\" rx=\"3\" fill=\"none\" stroke=\"#34C77B\" stroke-width=\"2\"></rect><rect x=\"6\" y=\"0\" width=\"6\" height=\"3\" rx=\"1\" fill=\"#34C77B\"></rect><rect x=\"4\" y=\"" + escape(v.iconSocY) + "\" width=\"10\" height=\"" + escape(v.iconSocH) + "\" rx=\"1\" fill=\"#34C77B\"></rect></svg>\n";
  html += "      </div>\n";
  html += "      <div style=\"flex:1;min-width:0\">\n";
  html += "        <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:20px;letter-spacing:0.04em;color:#F1F5F9\">" + escape(v.drawerTitle) + "</div>\n";
  if (v.isSavings) {
    html += "<div style=\"font-size:13px;color:#94A3B8;margin-top:3px\">What solar and the battery saved, next to last year</div>";
  } else if (v.isPayback) {
    html += "<div style=\"font-size:13px;color:#94A3B8;margin-top:3px\">Savings from your solar and your battery, tracked separately</div>";
  } else if (v.isBatteryDrawer) {
    html += "<div style=\"font-size:13px;color:#94A3B8;margin-top:3px\">" + escape(v.socNum) + "%" + (v.hasCap ? " · " + escape(v.storedLine) : "") + " · <span style=\"color:#34C77B\">" + escape(v.batV) + " kW</span> " + escape(v.batState) + " at " + escape(v.timeStr) + "</div>" + (v.reserveLine ? "<div style=\"font-size:12px;color:#64748B;margin-top:2px\">ESS" + escape(v.reserveLine) + (v.batForecast ? " \u00B7 " + escape(v.batForecast) : "") + "</div>" : "");
  }
  html += "      </div>\n";
  html += "      <button " + bind("onclick", v.closeDrawer) + " title=\"Back to scene\" style=\"width:38px;height:38px;border-radius:10px;border:1px solid rgba(148,163,184,0.25);background:transparent;color:#CBD5E1;font-size:20px;line-height:1;cursor:pointer;flex-shrink:0\">×</button>\n";
  html += "    </div>\n";
  html += "    <div style=\"display:" + (v.isBatteryDrawer ? "flex" : "none") + ";gap:26px;border-bottom:1px solid rgba(148,163,184,0.16);margin-top:18px\">\n";
  for (const t of v.tabs) {
    html += "        <button " + bind("onclick", t.go) + " style=\"background:none;border:0;border-bottom:2px solid " + escape(t.line) + ";margin-bottom:-1px;padding:12px 0;font-family:Inter, sans-serif;font-size:14px;font-weight:600;color:" + escape(t.fg) + ";cursor:pointer\">" + escape(t.label) + "</button>\n";
  }
  html += "    </div>\n";
  if (v.isDetail) {
    html += "      <p class=\"detail-note\">" + escape(v.detailNote) + "</p>\n";
    html += "      <div class=\"detail-grid\">";
    for (const row of v.detailRows) {
      html += "        <section><div>" + escape(row.label) + "</div><strong>" + escape(row.value) + "</strong></section>\n";
    }
    html += "</div>\n";
    if (v.hasLinks) {
      html += "<nav class=\"detail-links\">";
      for (const item of v.detailLinks) {
        html += "<button " + bind("onclick", item.go) + ">" + escape(item.label) + "</button>";
      }
      html += "</nav>";
    }
    if (v.hasGridTable) {
      html += "<table class=\"grid-table\"><thead><tr><th></th><th class=\"exp\">\u2193 Exported</th><th class=\"imp\">\u2191 Imported</th><th>Net</th></tr></thead><tbody>";
      for (const r of v.gridPeriodRows) html += "<tr" + (r.on ? " class=\"on\"" : "") + "><th>" + escape(r.label) + "</th><td class=\"exp\">" + escape(r.exp) + "</td><td class=\"imp\">" + escape(r.imp) + "</td><td class=\"" + escape(r.netTone) + "\">" + escape(r.net) + "</td></tr>";
      html += "</tbody></table><p class=\"detail-note\" style=\"margin-top:8px\">From the grid counters in Home Assistant Energy. Net is exported minus imported. Weeks start on Monday; today counts completed hours.</p>\n";
    }
    if (v.hasPhases) {
      html += "<div class=\"phase-grid\">";
      for (const r of v.phaseRows) {
        html += "<div class=\"phase-row\"><strong>" + escape(r.name) + "</strong><div>";
        html += "<div class=\"phase-line\" title=\"" + escape(r.gridTitle) + "\"><span>Grid</span><div class=\"phase-track centered\"><i style=\"left:" + escape(r.gridLeft) + ";width:" + escape(r.gridW) + ";background:" + escape(r.gridCol) + "\"></i></div><em>" + escape(r.grid) + "</em></div>";
        html += "<div class=\"phase-line\"><span>Loads</span><div class=\"phase-track\"><i style=\"left:0;width:" + escape(r.loadsW) + ";background:#A78BFA\"></i></div><em>" + escape(r.loads) + "</em></div>";
        html += "</div></div>";
      }
      html += "</div><p class=\"detail-note\" style=\"margin-top:10px\">" + escape(v.phaseNote) + "</p>\n";
    }
    if (v.hasArraySplit) {
      html += "<h3 class=\"split-title\">By array \u00B7 " + escape(v.splitWhen) + "</h3><div class=\"array-split\">";
      for (const a of v.arraySplit) {
        html += "<section style=\"--array:" + escape(a.col) + "\"><div class=\"array-name\"><span></span>" + escape(a.name) + "</div><strong>" + escape(a.now) + "</strong><div class=\"array-share\"><i style=\"width:" + escape(a.barW) + "\"></i></div><dl><dt>Today</dt><dd>" + escape(a.today) + "</dd><dt>Share today</dt><dd>" + escape(a.share) + "</dd></dl></section>";
      }
      html += "</div>\n";
    }
    if (v.hasProduction) {
      html += "<h3>Recorded production by hour</h3>\n";
      if (v.productionLegend.length) {
        html += "<div class=\"production-legend\">";
        for (const l of v.productionLegend) html += "<span><i style=\"background:" + escape(l.col) + "\"></i>" + escape(l.name) + "</span>";
        html += "</div>";
      }
      html += "        <ol class=\"production\" aria-label=\"Hourly production\">";
      for (const bar of v.production) {
        html += "<li title=\"" + escape(bar.title) + "\" aria-label=\"" + escape(bar.title) + "\"><b style=\"height:" + escape(bar.height) + "\">";
        for (const seg of bar.segments) html += "<i style=\"flex:" + escape(seg.flex) + ";background:" + escape(seg.col) + "\"></i>";
        html += "</b><span>" + escape(bar.label) + "</span></li>";
      }
      html += "</ol>\n";
    }
  }
  if (v.isSavings) html += renderSavings(v.savings, bind, escape);
  if (v.isHistory) {
    html += "      <div style=\"display:flex;flex-wrap:wrap;gap:6px;margin-top:20px\">\n";
    for (const c of v.periodChips) {
      html += "          <button " + bind("onclick", c.go) + " style=\"border:1px solid " + escape(c.bd) + ";background:" + escape(c.bg) + ";color:" + escape(c.fg) + ";border-radius:999px;padding:7px 14px;font-family:Inter, sans-serif;font-size:13px;font-weight:600;cursor:pointer\">" + escape(c.label) + "</button>\n";
    }
    html += "      </div>\n";
    html += "      <div style=\"display:flex;align-items:center;gap:10px;margin-top:20px\">\n";
    if (v.hasNav) {
      html += "          <button " + bind("onclick", v.prev) + " style=\"width:36px;height:36px;border-radius:10px;border:1px solid rgba(148,163,184,0.25);background:transparent;color:#E2E8F0;font-size:18px;cursor:pointer;opacity:" + escape(v.prevOp) + ";flex-shrink:0\">‹</button>\n";
    }
    html += "        <div style=\"flex:1;min-width:0\">\n";
    html += "          <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:22px;color:#F1F5F9\">" + escape(v.hTitle) + "</div>\n";
    html += "          <div style=\"font-size:13px;color:#CBD5E1;margin-top:5px\">" + escape(v.hRange) + "</div>\n";
    html += "        </div>\n";
    if (v.hasNav) {
      html += "          <button " + bind("onclick", v.next) + " style=\"width:36px;height:36px;border-radius:10px;border:1px solid rgba(148,163,184,0.25);background:transparent;color:#E2E8F0;font-size:18px;cursor:pointer;opacity:" + escape(v.nextOp) + ";flex-shrink:0\">›</button>\n";
    }
    html += "      </div>\n";
    if (v.isCustom) {
      html += "        <div style=\"display:flex;gap:10px;flex-wrap:wrap;margin-top:14px\">\n";
      html += "          <label style=\"display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600;color:#94A3B8\">From\n";
      html += "            <input type=\"date\" value=\"" + escape(v.cFrom) + "\" min=\"" + escape(v.firstDate) + "\" max=\"" + escape(v.lastDate) + "\" " + bind("onchange", v.setFrom) + " style=\"background:#0B1220;border:1px solid rgba(148,163,184,0.25);border-radius:10px;color:#F1F5F9;padding:9px 10px;font-family:Inter, sans-serif;font-size:14px\">\n";
      html += "          </label>\n";
      html += "          <label style=\"display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600;color:#94A3B8\">To\n";
      html += "            <input type=\"date\" value=\"" + escape(v.cTo) + "\" min=\"" + escape(v.firstDate) + "\" max=\"" + escape(v.lastDate) + "\" " + bind("onchange", v.setTo) + " style=\"background:#0B1220;border:1px solid rgba(148,163,184,0.25);border-radius:10px;color:#F1F5F9;padding:9px 10px;font-family:Inter, sans-serif;font-size:14px\">\n";
      html += "          </label>\n";
      html += "        </div>\n";
    }
    html += "      <div style=\"display:inline-flex;align-items:center;gap:8px;margin-top:14px;padding:6px 10px;border-radius:8px;background:" + escape(v.noteBg) + ";color:" + escape(v.noteFg) + ";font-size:12px;font-weight:600\">\n";
    html += "        <span style=\"width:6px;height:6px;border-radius:50%;background:" + escape(v.noteFg) + "\"></span>" + escape(v.hNote) + "\n";
    html += "      </div>\n";
    html += "      <div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-top:16px\">\n";
    html += "        <div style=\"background:#111A2C;border:1px solid rgba(148,163,184,0.12);border-radius:14px;padding:16px 18px\">\n";
    html += "          <div style=\"display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\"><span style=\"width:12px;height:12px;border-radius:3px;background:#34C77B\"></span>CHARGED</div>\n";
    html += "          <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:32px;color:#F8FAFC;margin-top:10px;white-space:nowrap\">" + escape(v.tCh) + " <span style=\"font-size:14px;color:#94A3B8\">kWh</span></div>\n";
    html += "        </div>\n";
    html += "        <div style=\"background:#111A2C;border:1px solid rgba(148,163,184,0.12);border-radius:14px;padding:16px 18px\">\n";
    html += "          <div style=\"display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\"><span style=\"width:12px;height:12px;border-radius:3px;background:#A78BFA\"></span>DISCHARGED</div>\n";
    html += "          <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:32px;color:#F8FAFC;margin-top:10px;white-space:nowrap\">" + escape(v.tDis) + " <span style=\"font-size:14px;color:#94A3B8\">kWh</span></div>\n";
    html += "        </div>\n";
    html += "      </div>\n";
    html += "      <div style=\"display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:12px;color:#94A3B8;margin-top:10px\">\n";
    html += "        <span>Discharged ÷ charged: <span style=\"color:#E2E8F0\">" + escape(v.tRatio) + "</span> · difference " + escape(v.tDiff) + " kWh</span>\n";
    html += "        <span style=\"color:" + escape(v.srcFg) + ";font-weight:600\">" + escape(v.srcLabel) + "</span>\n";
    html += "      </div>\n";
    html += "      <div style=\"background:#141E33;border:1px solid rgba(148,163,184,0.16);border-radius:16px;margin-top:18px;overflow:hidden\">\n";
    html += "        <div style=\"padding:18px 20px 0\">\n";
    html += "          <div style=\"display:flex;justify-content:space-between;gap:10px;align-items:center\">\n";
    html += "            <div style=\"display:flex;align-items:center;gap:10px;font-size:15px;font-weight:600;color:#F1F5F9\">\n";
    html += "              <svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#34C77B\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 3v18h18\"></path><path d=\"M7 14v3\"></path><path d=\"M11 9v8\"></path><path d=\"M15 12v5\"></path><path d=\"M19 6v11\"></path></svg>\n";
    html += "              Charge &amp; discharge per " + escape(v.bucketUnit) + "\n";
    html += "            </div>\n";
    html += "            <div style=\"font-size:11px;font-weight:600;letter-spacing:0.04em;color:" + escape(v.barsFg) + ";border:1px solid " + escape(v.barsFg) + ";border-radius:999px;padding:3px 9px;opacity:0.9\">" + escape(v.barsLabel) + "</div>\n";
    html += "          </div>\n";
    html += "          <div style=\"margin-top:16px;font-size:13px;color:#94A3B8\">Most charged " + escape(v.peakUnit) + "</div>\n";
    html += "          <div style=\"display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-top:4px\">\n";
    html += "            <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:26px;color:#F8FAFC\">" + escape(v.peakName) + "</div>\n";
    html += "            <div style=\"font-size:15px;font-weight:600;color:#3FE08C\">↑ " + escape(v.peakVal) + " kWh</div>\n";
    html += "          </div>\n";
    html += "        </div>\n";
    html += "        <div " + bind("onmouseleave", v.clearHov) + " style=\"position:relative;height:300px;margin:22px 16px 0 0;padding-left:52px\">\n";
    html += "          <div style=\"position:absolute;left:8px;top:-16px;font-family:JetBrains Mono, monospace;font-size:11px;color:#94A3B8\">kWh</div>\n";
    html += "          <div style=\"position:absolute;left:58px;top:2px;font-size:11px;font-weight:600;color:#34C77B;letter-spacing:0.06em\">↑ INTO BATTERY</div>\n";
    html += "          <div style=\"position:absolute;left:58px;bottom:32px;font-size:11px;font-weight:600;color:#A78BFA;letter-spacing:0.06em\">↓ OUT OF BATTERY</div>\n";
    for (const k of v.ticks) {
      html += "            <div style=\"position:absolute;left:52px;right:0;bottom:" + escape(k.b) + ";height:1px;background:" + escape(k.line) + "\"></div>\n";
      html += "            <div style=\"position:absolute;left:0;width:44px;bottom:" + escape(k.b) + ";transform:translateY(50%);text-align:right;font-family:JetBrains Mono, monospace;font-size:12px;color:#94A3B8\">" + escape(k.label) + "</div>\n";
    }
    html += "          <div style=\"position:absolute;left:52px;right:0;top:0;bottom:28px;display:flex\">\n";
    for (const b of v.buckets) {
      html += "              <div " + bind("onmouseenter", b.enter) + " role=\"button\" tabindex=\"0\" aria-label=\"" + escape(b.tName) + ": " + escape(b.tC) + " kWh charged, " + escape(b.tX) + " kWh discharged\" " + bind("onkeydown", b.key) + " " + bind("onclick", b.click) + " style=\"flex:1;min-width:0;height:100%;display:flex;flex-direction:column;background:" + escape(b.hl) + ";border-radius:8px;cursor:" + escape(b.cur) + ";position:relative;transition:background 120ms\">\n";
      html += "                <div style=\"flex:1;display:flex;align-items:flex-end;justify-content:center;opacity:" + escape(b.op) + ";transition:opacity 120ms\">\n";
      html += "                  <div style=\"width:" + escape(b.barW) + ";max-width:30px;height:" + escape(b.chP) + ";min-height:0;background:" + escape(b.chCol) + ";border-radius:6px 6px 1px 1px\"></div>\n";
      html += "                </div>\n";
      html += "                <div style=\"flex:1;display:flex;align-items:flex-start;justify-content:center;opacity:" + escape(b.op) + ";transition:opacity 120ms\">\n";
      html += "                  <div style=\"width:" + escape(b.barW) + ";max-width:30px;height:" + escape(b.dP) + ";background:" + escape(b.dCol) + ";border-radius:1px 1px 6px 6px\"></div>\n";
      html += "                </div>\n";
      html += "                <div style=\"position:absolute;left:50%;bottom:-24px;transform:translateX(-50%);font-family:JetBrains Mono, monospace;font-size:12px;color:#CBD5E1;white-space:nowrap\">" + escape(b.lbl) + "</div>\n";
      if (b.isPeak) {
        html += "                  <div style=\"position:absolute;left:50%;bottom:calc(50% + " + escape(b.chHalf) + " + 4px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;pointer-events:none\">\n";
        html += "                    <div style=\"font-size:11px;font-weight:700;color:#3FE08C;letter-spacing:0.04em\">PEAK</div>\n";
        html += "                    <div style=\"width:1.5px;height:12px;background:#3FE08C;margin-top:2px\"></div>\n";
        html += "                  </div>\n";
      }
      if (b.isHov) {
        html += "                  <div style=\"position:absolute;left:" + escape(b.tipL) + ";right:" + escape(b.tipR) + ";transform:" + escape(b.tipT) + ";bottom:calc(50% + " + escape(b.chHalf) + " + 10px);z-index:3;min-width:170px;background:#0B1220;border:1px solid rgba(148,163,184,0.3);border-radius:10px;padding:10px 12px;box-shadow:0 10px 30px rgba(0,0,0,0.45);pointer-events:none;white-space:nowrap\">\n";
        html += "                    <div style=\"font-size:12px;font-weight:600;color:#F1F5F9\">" + escape(b.tName) + "</div>\n";
        html += "                    <div style=\"display:flex;justify-content:space-between;gap:14px;margin-top:6px;font-size:13px\"><span style=\"color:#34C77B\">↑ Charged</span><span style=\"font-family:JetBrains Mono, monospace;color:#F1F5F9\">" + escape(b.tC) + " kWh</span></div>\n";
        html += "                    <div style=\"display:flex;justify-content:space-between;gap:14px;margin-top:3px;font-size:13px\"><span style=\"color:#A78BFA\">↓ Discharged</span><span style=\"font-family:JetBrains Mono, monospace;color:#F1F5F9\">" + escape(b.tX) + " kWh</span></div>\n";
        html += "                    <div style=\"font-size:11px;color:#6AA6F5;margin-top:6px\">" + escape(b.tDrill) + "</div>\n";
        html += "                  </div>\n";
      }
      html += "              </div>\n";
    }
    html += "          </div>\n";
    html += "        </div>\n";
    html += "        <div style=\"display:flex;gap:18px;flex-wrap:wrap;padding:30px 20px 14px;font-size:13px;color:#CBD5E1\">\n";
    html += "          <span style=\"display:flex;align-items:center;gap:8px\"><span style=\"width:12px;height:12px;border-radius:3px;background:#34C77B\"></span>Charged</span>\n";
    html += "          <span style=\"display:flex;align-items:center;gap:8px\"><span style=\"width:12px;height:12px;border-radius:3px;background:#A78BFA\"></span>Discharged</span>\n";
    html += "          <span style=\"color:#64748B\">" + escape(v.hoverText) + "</span>\n";
    html += "        </div>\n";
    html += "        <div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;background:#0F1729;border-top:1px solid rgba(148,163,184,0.14);padding:16px 20px\">\n";
    html += "          <div><div style=\"font-size:12px;color:#94A3B8\">Most discharged</div><div style=\"font-size:15px;font-weight:600;color:#F1F5F9;margin-top:4px\">" + escape(v.peakXName) + "</div><div style=\"font-size:13px;color:#A78BFA;margin-top:2px\">↓ " + escape(v.peakXVal) + " kWh</div></div>\n";
    html += "          <div><div style=\"font-size:12px;color:#94A3B8\">Average per " + escape(v.peakUnit) + "</div><div style=\"font-size:15px;font-weight:600;color:#F1F5F9;margin-top:4px\">↑ " + escape(v.avgC) + " · ↓ " + escape(v.avgX) + " kWh</div></div>\n";
    html += "        </div>\n";
    html += "      </div>\n";
    if (v.isYear) {
      html += "        <div style=\"background:#141E33;border:1px solid rgba(148,163,184,0.16);border-radius:16px;margin-top:14px;overflow:hidden\">\n";
      html += "          <div style=\"padding:18px 20px 0;display:flex;justify-content:space-between;gap:10px;align-items:center\">\n";
      html += "            <div style=\"display:flex;align-items:center;gap:10px;font-size:15px;font-weight:600;color:#F1F5F9\">\n";
      html += "              <svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#34C77B\" stroke-width=\"2\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"12\" r=\"4\"></circle><path d=\"M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1\"></path></svg>\n";
      html += "              Charging through the year\n";
      html += "            </div>\n";
      html += "            <div style=\"font-size:11px;font-weight:600;color:#F5C55A;border:1px solid #F5C55A;border-radius:999px;padding:3px 9px;opacity:0.9\">Monthly energy</div>\n";
      html += "          </div>\n";
      html += "          <div style=\"position:relative;width:100%;max-width:360px;margin:6px auto 0\">\n";
      html += "          <svg viewBox=\"-170 -170 340 340\" style=\"width:100%;height:auto;display:block\">\n";
      html += "            <circle r=\"132\" fill=\"none\" stroke=\"#94A3B8\" stroke-opacity=\"0.3\" stroke-dasharray=\"2 5\"></circle>\n";
      for (const s of v.spokes) {
        html += "              <line x1=\"0\" y1=\"" + escape(s.y1) + "\" x2=\"0\" y2=\"" + escape(s.y2) + "\" transform=\"" + escape(s.rot) + "\" stroke=\"" + escape(s.col) + "\" stroke-opacity=\"" + escape(s.op) + "\" stroke-width=\"15\" stroke-linecap=\"round\"></line>\n";
      }
      html += "          </svg>\n";
      for (const s of v.spokes) {
        html += "            <div style=\"position:absolute;left:" + escape(s.lxP) + ";top:" + escape(s.lyP) + ";transform:translate(-50%,-50%);font-family:Inter, sans-serif;font-size:14px;font-weight:600;color:" + escape(s.mlCol) + "\">" + escape(s.ml) + "</div>\n";
      }
      html += "          <div style=\"position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;pointer-events:none\">\n";
      html += "            <div style=\"font-family:Orbitron, sans-serif;font-size:20px;font-weight:700;color:#F8FAFC\">" + escape(v.yTotal) + "</div>\n";
      html += "            <div style=\"font-size:11px;color:#94A3B8;margin-top:2px;white-space:nowrap\">kWh " + escape(v.yLabel) + "</div>\n";
      html += "          </div>\n";
      html += "          </div>\n";
      html += "          <div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;background:#0F1729;border-top:1px solid rgba(148,163,184,0.14);padding:16px 20px;margin-top:6px\">\n";
      html += "            <div><div style=\"font-size:12px;color:#94A3B8\">Top 3 months</div><div style=\"font-size:15px;font-weight:600;color:#F1F5F9;margin-top:4px\">" + escape(v.top3) + "</div><div style=\"font-size:13px;color:#34C77B;margin-top:2px\">" + escape(v.top3Share) + " of the year's charging</div></div>\n";
      html += "            <div><div style=\"font-size:12px;color:#94A3B8\">Quietest month</div><div style=\"font-size:15px;font-weight:600;color:#F1F5F9;margin-top:4px\">" + escape(v.lowestM) + "</div></div>\n";
      html += "          </div>\n";
      html += "        </div>\n";
    }
    html += "      <div style=\"font-size:12px;line-height:1.6;color:#64748B;margin-top:16px\"></div>\n";
  }
  if (v.isPayback) {
    html += "      <div style=\"font-size:14px;line-height:1.55;color:#CBD5E1;margin-top:18px\">Solar and battery are tracked separately, each with its own cost and break-even. Each is compared with your bill without it, so the two savings add up without counting any kWh twice.</div>\n";
    html += "      <div class=\"pb-picks\" role=\"tablist\" aria-label=\"Payback for\">\n";
    for (const k of v.pbPicks) {
      html += "        <button class=\"pb-pick" + (k.on ? " on" : "") + "\" role=\"tab\" aria-selected=\"" + (k.on ? "true" : "false") + "\" data-k=\"" + escape(k.key) + "\" style=\"--pc:" + escape(k.color) + "\" " + bind("onclick", k.go) + ">";
      html += "<span class=\"pb-pick-name\">" + escape(k.name) + "</span><span class=\"pb-pick-pct\">" + escape(k.pct) + "<small> recovered</small></span>";
      html += "<span class=\"pb-pick-bar\"><i style=\"width:" + escape(k.w) + "\"></i></span><span class=\"pb-pick-sub\">" + escape(k.sub) + "</span></button>\n";
    }
    html += "      </div>\n";
    html += "      <div style=\"display:flex;align-items:center;gap:8px;margin-top:22px;font-size:12px;font-weight:600;letter-spacing:0.1em;color:" + escape(v.pbColor) + "\"><span style=\"width:8px;height:8px;border-radius:2px;background:" + escape(v.pbColor) + "\"></span>" + escape(v.pbName.toUpperCase()) + " PAYBACK</div>\n";
    html += "      <div style=\"font-size:13px;line-height:1.55;color:#94A3B8;margin-top:6px\">" + escape(v.pbIntro) + "</div>\n";
    if (v.isSolar ? v.solar.split : v.battery.split) html += "      <div class=\"sys-both\">" + (v.isSolar ? "Both systems together" : "Battery and upgrade together") + "</div>\n";
    html += "      <div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:12px\">\n";
    html += "        <div style=\"background:#111A2C;border:1px solid rgba(148,163,184,0.12);border-radius:14px;padding:14px 16px\">\n";
    html += "          <div style=\"font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\">NET SAVINGS TO DATE</div>\n";
    html += "          <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:26px;color:" + escape(v.netFg) + ";margin-top:8px;white-space:nowrap\">" + escape(v.rNet) + " <span style=\"font-size:13px;color:#94A3B8\">" + escape(v.currency) + "</span></div>\n";
    html += "        </div>\n";
    html += "        <div style=\"background:#111A2C;border:1px solid rgba(148,163,184,0.12);border-radius:14px;padding:14px 16px\">\n";
    html += "          <div style=\"font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\">COST RECOVERED</div>\n";
    html += "          <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:26px;color:#F8FAFC;margin-top:8px\">" + escape(v.rPct) + "</div>\n";
    html += "          <div style=\"height:6px;border-radius:3px;background:rgba(148,163,184,0.18);margin-top:10px;overflow:hidden\"><div style=\"height:100%;width:" + escape(v.rPctW) + ";background:" + escape(v.pbColor) + ";border-radius:3px\"></div></div>\n";
    html += "        </div>\n";
    html += "        <div style=\"background:#111A2C;border:1px solid rgba(148,163,184,0.12);border-radius:14px;padding:14px 16px\">\n";
    html += "          <div style=\"font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\">REMAINING COST</div>\n";
    html += "          <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:26px;color:#F8FAFC;margin-top:8px;white-space:nowrap\">" + escape(v.rRem) + " <span style=\"font-size:13px;color:#94A3B8\">" + escape(v.currency) + "</span></div>\n";
    html += "        </div>\n";
    html += "        <div style=\"background:#111A2C;border:1px solid rgba(148,163,184,0.12);border-radius:14px;padding:14px 16px\">\n";
    html += "          <div style=\"font-size:11px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\">EST. BREAK-EVEN</div>\n";
    html += "          <div style=\"font-family:Orbitron, sans-serif;font-weight:700;font-size:26px;color:#F8FAFC;margin-top:8px\">" + escape(v.rBe) + "</div>\n";
    html += "          <div style=\"font-size:12px;color:#94A3B8;margin-top:4px\">" + escape(v.rBeSub) + "</div>\n";
    html += "        </div>\n";
    html += "      </div>\n";
    if (v.pMissing) {
      html += "        <div style=\"margin-top:10px;padding:10px 12px;border-radius:10px;background:rgba(245,184,46,0.1);color:#F5C55A;font-size:13px\">Enter " + escape(v.missingList) + " to calculate payback.</div>\n";
    }
    html += v.isSolar ? solarSystems(v, bind, escape) : batterySystems(v, bind, escape);
    html += "      <div class=\"pb-shared\"><div style=\"font-size:12px;font-weight:600;letter-spacing:0.1em;color:#94A3B8\">TARIFFS <span style=\"font-weight:500;letter-spacing:0;color:#64748B\">· shared by solar and battery</span></div>\n";
    html += "      <label class=\"pb-currency\">Currency <select class=\"pay-input\" aria-label=\"Currency\" " + bind("onchange", v.setCurrency) + ">" + v.currencyOptions.map(o => "<option value=\"" + escape(o.value) + "\"" + (o.on ? " selected" : "") + ">" + escape(o.label) + "</option>").join("") + "</select></label></div>\n";
    html += "      <div style=\"font-size:12px;line-height:1.5;color:#94A3B8;margin-top:6px\">Prices per kWh in " + escape(v.currency) + ". When your prices change, add a new period: the current one ends on the date you choose and every recorded day is valued at the prices in force on that day.</div>\n";
    html += "      <div class=\"tariff-table\" role=\"table\" aria-label=\"Tariff periods\">\n";
    html += "        <div class=\"tariff-row tariff-head\" role=\"row\"><span>From</span><span>Until</span><span>Import</span><span>Export credit</span><span title=\"Price paid when the battery charges from the grid. Empty: same as import.\">Grid charging</span><span>" + escape(v.savedLabel) + "</span><span></span></div>\n";
    for (const t of v.tariffRows) {
      // Each cell carries its column name, shown as a label on phones where the header row is hidden.
      const cell = (cls, label, inner) => "<span class=\"tc " + cls + "\" data-l=\"" + label + "\">" + inner + "</span>";
      html += "        <div class=\"tariff-row\" role=\"row\">";
      html += cell("tc-from", "From", "<span class=\"tariff-from\">" + escape(t.from) + "</span>");
      html += cell("tc-until", "Until", t.last ? "<span class=\"tariff-now\">Now</span>" : "<input type=\"date\" class=\"pay-input\" aria-label=\"Period " + (t.i + 1) + " ends\" value=\"" + escape(t.until) + "\" " + bind("onchange", t.setUntil) + ">");
      html += cell("tc-imp", "Import", "<input type=\"number\" min=\"0\" step=\"0.01\" class=\"pay-input\" placeholder=\"Not set\" aria-label=\"Import tariff, period " + (t.i + 1) + "\" value=\"" + escape(t.imp) + "\" " + bind("onchange", t.setImp) + ">");
      html += cell("tc-exp", "Export credit", "<input type=\"number\" min=\"0\" step=\"0.01\" class=\"pay-input\" placeholder=\"Not set\" aria-label=\"Export credit, period " + (t.i + 1) + "\" value=\"" + escape(t.exp) + "\" " + bind("onchange", t.setExp) + ">");
      html += cell("tc-pgc", "Grid charging", "<input type=\"number\" min=\"0\" step=\"0.01\" class=\"pay-input\" placeholder=\"same\" title=\"Empty: same as the import tariff\" aria-label=\"Grid charging price, period " + (t.i + 1) + "\" value=\"" + escape(t.pgc) + "\" " + bind("onchange", t.setPgc) + ">");
      html += cell("tc-saved", v.savedLabel, "<span class=\"tariff-saved\">" + escape(t.saved) + "</span>");
      html += v.canRemoveTariff ? "<button class=\"tariff-remove\" " + bind("onclick", t.remove) + " title=\"Remove this period\" aria-label=\"Remove tariff period " + (t.i + 1) + "\">\u00D7</button>" : "<span class=\"tariff-remove-space\"></span>";
      html += "</div>\n";
    }
    html += "      </div>\n";
    html += "      <button class=\"tariff-add\" " + bind("onclick", v.addTariff) + ">+ New tariff period</button>\n";
    html += "      <div style=\"display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px\">\n";
    html += "        <button " + bind("onclick", v.fillExample) + " style=\"border:1px solid rgba(47,128,237,0.5);background:rgba(47,128,237,0.12);color:#9EC5F9;border-radius:999px;padding:8px 14px;font-family:Inter, sans-serif;font-size:13px;font-weight:600;cursor:pointer\">Try example values</button>\n";
    html += "        <button " + bind("onclick", v.clearInputs) + " style=\"border:1px solid rgba(148,163,184,0.25);background:transparent;color:#CBD5E1;border-radius:999px;padding:8px 14px;font-family:Inter, sans-serif;font-size:13px;font-weight:600;cursor:pointer\">Clear</button>\n";
    if (v.isExample) {
      html += "          <span style=\"font-size:12px;color:#F5C55A\">Example values: solar 28,000 and battery 22,000 " + escape(v.currency) + " · first recorded day · a tariff period for each year</span>\n";
    }
    html += "      </div>\n";
    html += "      <button " + bind("onclick", v.savePayback) + " style=\"background:#2F80ED;border:0;border-radius:10px;padding:8px 14px;color:#fff;cursor:pointer;margin-top:12px\">Save assumptions</button><span role=\"status\" style=\"margin-left:10px;font-size:13px\">" + escape(v.saveStatus) + "</span>\n";
    if (v.isSolar) {
      html += "      <div style=\"font-size:12px;font-weight:600;letter-spacing:0.1em;color:#94A3B8;margin-top:26px\">WHERE YOUR SOLAR WENT</div>\n";
      html += "      <div style=\"background:#111A2C;border:1px solid rgba(148,163,184,0.12);border-radius:14px;padding:16px;margin-top:10px;display:flex;flex-direction:column;gap:14px\">\n";
      const line = (name, k, w, val, color, note) => {
        html += "        <div>\n";
        html += "          <div style=\"display:flex;justify-content:space-between;gap:10px;font-size:13px;color:#CBD5E1\"><span>" + name + " <span style=\"color:#64748B\">" + escape(k) + " kWh</span></span><span style=\"font-family:JetBrains Mono, monospace;color:" + color + "\">" + escape(val) + "</span></div>\n";
        html += "          <div style=\"height:10px;border-radius:4px;background:rgba(148,163,184,0.12);margin-top:6px;overflow:hidden\"><div style=\"height:100%;width:" + escape(w) + ";background:" + color + ";border-radius:4px\"></div></div>\n";
        html += "          <div style=\"font-size:12px;color:#94A3B8;margin-top:5px\">" + note + "</div>\n";
        html += "        </div>\n";
      };
      line("Used in the home", v.sUsedK, v.sUsedW, v.sUsedV, "#F5B82E", "Purchases avoided, at the import price");
      line("Exported to the grid", v.sExpK, v.sExpW, v.sExpV, "#4C9AFF", "Earned the export credit");
      line("Stored in the battery", v.sStoK, v.sStoW, v.sStoV, "#34C77B", "Counted at the export credit; what the battery adds on top is in the battery payback");
      if (v.sBefK) html += "        <div style=\"border-top:1px solid rgba(148,163,184,0.14);padding-top:12px\"><div style=\"display:flex;justify-content:space-between;gap:10px;font-size:13px;color:#CBD5E1\"><span>Before the records began <span style=\"color:#64748B\">" + escape(v.sBefK) + " kWh</span></span><span style=\"font-family:JetBrains Mono, monospace;color:#CBD5E1\">" + escape(v.sBefV) + "</span></div><div style=\"font-size:12px;color:#94A3B8;margin-top:5px\">Estimated with the same mix of own use and export as the recorded days</div></div>\n";
      html += "        <div style=\"border-top:1px solid rgba(148,163,184,0.14);padding-top:12px;display:flex;justify-content:space-between;font-size:13px\"><span style=\"color:#F1F5F9;font-weight:600\">Net savings · " + escape(v.sAllK) + " kWh produced</span><span style=\"font-family:JetBrains Mono, monospace;color:#F1F5F9;font-weight:600\">" + escape(v.sNetV) + "</span></div>\n";
      html += "        <div style=\"font-size:12px;line-height:1.55;color:#64748B\">Energy basis: " + escape(v.sBasisNote) + ". Storage uses the battery's \u201Ccharge that came from solar\u201D share (" + escape(v.sShare) + "%), set in the battery payback.</div>\n";
      if (v.sHasWarn) html += "        <div style=\"font-size:12px;color:#F5C55A\">" + escape(v.sWarnText) + "</div>\n";
      html += "      </div>\n";
    }
    if (v.isBatteryPb) {
      html += "      <div style=\"font-size:12px;font-weight:600;letter-spacing:0.1em;color:#94A3B8;margin-top:26px\">ASSUMPTIONS</div>\n";
      html += "      <div style=\"background:#111A2C;border:1px dashed rgba(245,184,46,0.4);border-radius:14px;padding:16px;margin-top:10px;display:flex;flex-direction:column;gap:16px\">\n";
      html += "        <div style=\"font-size:12px;line-height:1.55;color:#94A3B8\">Your sensors record total energy into and out of the battery, not where it came from or went. These two shares fill that gap. Change them to match what you know.</div>\n";
      html += "        <label style=\"display:flex;flex-direction:column;gap:6px\">\n";
      html += "          <div style=\"display:flex;justify-content:space-between;gap:10px;font-size:13px;font-weight:600;color:#E2E8F0\"><span>Charge that came from solar surplus</span><span style=\"font-family:Orbitron, sans-serif;color:#F5B82E\">" + escape(v.sShare) + "%</span></div>\n";
      html += "          <input type=\"range\" min=\"0\" max=\"100\" step=\"5\" value=\"" + escape(v.sShare) + "\" " + bind("onchange", v.setS) + ">\n";
      html += "          <div style=\"font-size:12px;color:#94A3B8\">The other " + escape(v.gShare) + "% is treated as grid charging. Solar that was stored is export credit you didn't receive.</div>\n";
      html += "        </label>\n";
      html += "        <label style=\"display:flex;flex-direction:column;gap:6px\">\n";
      html += "          <div style=\"display:flex;justify-content:space-between;gap:10px;font-size:13px;font-weight:600;color:#E2E8F0\"><span>Discharge that replaced grid purchases</span><span style=\"font-family:Orbitron, sans-serif;color:#A78BFA\">" + escape(v.dShare) + "%</span></div>\n";
      html += "          <input type=\"range\" min=\"0\" max=\"100\" step=\"5\" value=\"" + escape(v.dShare) + "\" " + bind("onchange", v.setD) + ">\n";
      html += "          <div style=\"font-size:12px;color:#94A3B8\">The rest is treated as exported or otherwise not avoiding a purchase.</div>\n";
      html += "        </label>\n";

      html += "        <div style=\"font-size:12px;line-height:1.55;color:#94A3B8\">Energy basis: <span style=\"color:#E2E8F0\">" + escape(v.basisCh) + " kWh charged · " + escape(v.basisDis) + " kWh discharged</span> (" + escape(v.basisNote) + "). Round-trip losses are included because charge and discharge are measured separately.</div>\n";
    if (v.hasWarn) {
      html += "          <div style=\"font-size:12px;color:#F5C55A\">" + escape(v.warnText) + "</div>\n";
    }
      html += "      </div>\n";
      html += "      <div style=\"font-size:12px;font-weight:600;letter-spacing:0.1em;color:#94A3B8;margin-top:26px\">BILL COMPARISON · SAME SOLAR</div>\n";
      html += "      <div style=\"background:#111A2C;border:1px solid rgba(148,163,184,0.12);border-radius:14px;padding:16px;margin-top:10px;display:flex;flex-direction:column;gap:14px\">\n";
      html += "        <div>\n";
      html += "          <div style=\"display:flex;justify-content:space-between;gap:10px;font-size:13px;color:#CBD5E1\"><span>Without battery</span><span style=\"font-family:Orbitron, sans-serif;font-weight:700;color:#F1F5F9\">" + escape(v.billWithout) + " " + escape(v.currency) + "</span></div>\n";
      html += "          <div style=\"height:12px;border-radius:4px;background:rgba(148,163,184,0.12);margin-top:6px;overflow:hidden\"><div style=\"height:100%;width:" + escape(v.billWithoutW) + ";background:#4C9AFF;border-radius:4px\"></div></div>\n";
      html += "          <div style=\"font-size:12px;color:#94A3B8;margin-top:5px\">Buys " + escape(v.kAvoided) + " kWh more from the grid, earns credit on " + escape(v.kForgone) + " kWh more export</div>\n";
      html += "        </div>\n";
      html += "        <div>\n";
      html += "          <div style=\"display:flex;justify-content:space-between;gap:10px;font-size:13px;color:#CBD5E1\"><span>With battery</span><span style=\"font-family:Orbitron, sans-serif;font-weight:700;color:#F1F5F9\">" + escape(v.billWith) + " " + escape(v.currency) + "</span></div>\n";
      html += "          <div style=\"height:12px;border-radius:4px;background:rgba(148,163,184,0.12);margin-top:6px;overflow:hidden\"><div style=\"height:100%;width:" + escape(v.billWithW) + ";background:#34C77B;border-radius:4px\"></div></div>\n";
      html += "          <div style=\"font-size:12px;color:#94A3B8;margin-top:5px\">Adds " + escape(v.kGrid) + " kWh of grid charging</div>\n";
      html += "        </div>\n";
      html += "        <div style=\"border-top:1px solid rgba(148,163,184,0.14);padding-top:12px;display:grid;grid-template-columns:1fr auto;gap:6px 12px;font-size:13px\">\n";
      html += "          <span style=\"color:#CBD5E1\">Purchases avoided</span><span style=\"font-family:JetBrains Mono, monospace;color:#34C77B;text-align:right\">" + escape(v.vAvoided) + "</span>\n";
      html += "          <span style=\"color:#CBD5E1\">Export credit forgone</span><span style=\"font-family:JetBrains Mono, monospace;color:#F5B82E;text-align:right\">" + escape(v.vForgone) + "</span>\n";
      html += "          <span style=\"color:#CBD5E1\">Cost of grid charging</span><span style=\"font-family:JetBrains Mono, monospace;color:#F5B82E;text-align:right\">" + escape(v.vGrid) + "</span>\n";
      html += "          <span style=\"color:#F1F5F9;font-weight:600\">Net savings</span><span style=\"font-family:JetBrains Mono, monospace;color:#F1F5F9;font-weight:600;text-align:right\">" + escape(v.vNet) + "</span>\n";
      html += "        </div>\n";
      html += "        <div style=\"font-size:12px;line-height:1.55;color:#64748B\">Figures cover the energy basis above. Bill amounts show only the battery-affected part of each bill (imports for that energy minus export credit), so they are comparable to each other but not to your full invoice.</div>\n";
      html += "      </div>\n";
  }
    }
  html += "  </div>\n";
  html += "</div>\n";
  html += "</div>\n";
  return html;
}
