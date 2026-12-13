// HUD: top bar, initiative turn-order queue, right panel (unit card,
// forecast, action buttons, combat log), terrain legend, overlay screens.
import { LAYOUT, drawPortrait, drawFigure } from './render.js';
import { TERRAIN, TERRAIN_ORDER, ROUND_LIMIT, STATUS_INFO, MAPS } from './config.js';

const INK = '#3d2f1c';
const PAPER = '#fdf6e0';
const PANEL = '#f7ecd2';

function text(ctx, str, x, y, size = 16, color = INK, align = 'left', bold = false) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, size = 15, color = INK, lineH = 20) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    const trial = line ? `${line} ${w}` : w;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, yy, size, color); line = w; yy += lineH;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, color);
  return yy + lineH;
}
export function drawButton(ctx, state, id, x, y, w, h, label, enabled = true, primary = false) {
  state.buttons.push({ id, x, y, w, h, enabled });
  ctx.fillStyle = !enabled ? '#d8cbb0' : primary ? '#2e7d6b' : '#fff8e6';
  ctx.strokeStyle = primary && enabled ? '#1f5a4d' : '#a67c2e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill(); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 17, !enabled ? '#9a8a6d' : primary ? '#fff' : INK, 'center', true);
}

export function drawTopBar(ctx, state) {
  ctx.fillStyle = '#2e5a50';
  ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.topBarH);
  text(ctx, 'SALT MARSH STANDARD', 18, 20, 21, '#ffe9a8', 'left', true);
  text(ctx, '5 Wardens · 3 Causeways · 12 Rounds', 18, 41, 13.5, '#cfe8dd');
  text(ctx, state.map.name, 430, 20, 19, '#fff', 'left', true);
  text(ctx, state.map.objective, 430, 41, 13.5, '#cfe8dd');
  // round + tide bell pips
  const foes = state.units.filter((u) => u.alive && u.side === 'foe').length;
  text(ctx, `ROUND ${state.round} / ${ROUND_LIMIT}`, 1010, 19, 20, '#ffe9a8', 'center', true);
  for (let i = 0; i < ROUND_LIMIT; i++) {
    ctx.fillStyle = i < state.round ? '#e9a13b' : 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(938 + i * 13, 41, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  text(ctx, `Foes left: ${foes}`, 1152, 19, 17, '#fff', 'center', true);
  text(ctx, 'tide bell at 12', 1152, 41, 12.5, '#cfe8dd', 'center');
  drawButton(ctx, state, 'help', 1216, 8, 26, 38, '?', true);
  drawButton(ctx, state, 'mute', 1246, 8, 26, 38, state.muted ? '✕' : '♪', true);
}

export function drawQueue(ctx, state) {
  const y = LAYOUT.queueY;
  ctx.fillStyle = '#f1e3bd';
  ctx.fillRect(0, y, LAYOUT.W, LAYOUT.queueH);
  ctx.fillStyle = '#a67c2e'; ctx.fillRect(0, y + LAYOUT.queueH - 3, LAYOUT.W, 3);
  text(ctx, 'TURN', 16, y + 20, 17, INK, 'left', true);
  text(ctx, 'ORDER', 16, y + 42, 17, INK, 'left', true);
  text(ctx, 'speed →', 16, y + 60, 12, '#7a6440');
  const order = state.queue; // full round order, acted units stay visible dimmed
  const x0 = 92, avail = LAYOUT.W - x0 - 12;
  const chipW = Math.min(104, avail / Math.max(1, order.length));
  order.forEach((unit, i) => {
    const x = x0 + i * chipW;
    const isActive = unit === state.active;
    if (isActive) {
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.roundRect(x + 1, y + 4, chipW - 4, LAYOUT.queueH - 12, 10); ctx.fill();
      ctx.fillStyle = '#e9a13b';
      ctx.beginPath();
      ctx.moveTo(x + chipW / 2 - 8, y + 2); ctx.lineTo(x + chipW / 2 + 8, y + 2);
      ctx.lineTo(x + chipW / 2, y + 12); ctx.closePath(); ctx.fill();
    }
    drawPortrait(ctx, unit, x + 4, y + 12, 44, { active: isActive, acted: unit.acted && !isActive });
    const nameX = x + 52;
    text(ctx, unit.shortName || unit.name, nameX, y + 22, 14.5, unit.alive ? INK : '#b09a72', 'left', true);
    text(ctx, unit.alive ? `HP ${unit.hp}` : 'fallen', nameX, y + 40, 12.5, unit.side === 'warden' ? '#2e7d6b' : '#a03a30');
    text(ctx, `spd ${unit.speed}`, nameX, y + 55, 11.5, '#7a6440');
    if (unit.acted && !isActive && unit.alive)
      text(ctx, '✓', x + 12, y + 20, 16, '#2e7d6b', 'center', true);
    if (i < order.length - 1)
      text(ctx, '›', x + chipW - 3, y + 36, 18, '#a67c2e', 'center', true);
  });
}

function statLine(ctx, label, value, x, y) {
  text(ctx, label, x, y, 14, '#7a6440', 'left', true);
  text(ctx, String(value), x + 60, y, 16, INK, 'left', true);
}

export function drawPanel(ctx, state) {
  const { panelX: x, panelY: y, panelW: w, panelH: h } = LAYOUT;
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = '#a67c2e'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
  const unit = state.inspect || state.active;
  let cy = y + 16;
  if (unit) {
    drawPortrait(ctx, unit, x + 16, cy, 86, { active: unit === state.active });
    const tx = x + 116;
    text(ctx, unit.name, tx, cy + 16, 27, INK, 'left', true);
    text(ctx, unit.title, tx, cy + 42, 16.5, unit.side === 'warden' ? '#2e7d6b' : '#a03a30', 'left', true);
    // HP bar
    ctx.fillStyle = '#d8cbb0'; ctx.beginPath(); ctx.roundRect(tx, cy + 54, 300, 16, 6); ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#58b368' : frac > 0.25 ? '#e9a13b' : '#d64541';
    if (frac > 0) { ctx.beginPath(); ctx.roundRect(tx, cy + 54, 300 * frac, 16, 6); ctx.fill(); }
    text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, tx + 150, cy + 62, 14, '#fff', 'center', true);
    cy += 100;
    statLine(ctx, 'ATK', unit.atk, x + 20, cy);
    statLine(ctx, 'DEF', unit.def, x + 130, cy);
    statLine(ctx, 'MOVE', unit.move, x + 240, cy);
    statLine(ctx, 'SPD', unit.speed, x + 356, cy);
    cy += 26;
    statLine(ctx, 'RANGE', `${unit.range[0]}–${unit.range[1]}`, x + 20, cy);
    statLine(ctx, 'HIT', `${unit.hit}%`, x + 130, cy);
    const statusText = unit.statuses.length
      ? unit.statuses.map((s) => STATUS_INFO[s.id].name).join(', ') : '—';
    text(ctx, 'STATUS', x + 240, cy, 14, '#7a6440', 'left', true);
    text(ctx, statusText, x + 312, cy, 15, '#a03a30', 'left', true);
    cy += 24;
    if (unit.ability) {
      const cd = unit.cooldown > 0 ? ` (cooldown ${unit.cooldown})` : '';
      text(ctx, `✦ ${unit.ability.name}${cd}`, x + 20, cy, 16, '#5b4390', 'left', true);
      cy = wrap(ctx, unit.ability.text, x + 20, cy + 20, w - 40, 14, INK, 18);
      cy = wrap(ctx, unit.passive, x + 20, cy + 2, w - 40, 13.5, '#7a6440', 17);
    } else if (unit.text) {
      cy = wrap(ctx, unit.text, x + 20, cy + 4, w - 40, 14, INK, 18);
    }
  }
  cy += 8;
  // Forecast / hint box
  const boxH = 118;
  ctx.fillStyle = PAPER; ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x + 14, cy, w - 28, boxH, 10); ctx.fill(); ctx.stroke();
  if (state.forecast) {
    const f = state.forecast;
    text(ctx, f.title, x + 30, cy + 20, 17, '#a03a30', 'left', true);
    f.lines.forEach((line, i) => text(ctx, line, x + 30, cy + 46 + i * 22, 16, INK));
    if (f.confirmLabel)
      drawButton(ctx, state, 'confirm', x + w - 176, cy + boxH - 52, 148, 40, f.confirmLabel, true, true);
  } else {
    text(ctx, state.hintTitle || 'Your move', x + 30, cy + 20, 17, '#2e5a50', 'left', true);
    wrap(ctx, state.hint || '', x + 30, cy + 46, w - 60, 15, INK, 20);
  }
  cy += boxH + 14;
  // Action buttons
  const bw = (w - 28 - 18) / 4;
  const labels = state.buttonLabels;
  ['attack', 'ability', 'undo', 'wait'].forEach((id, i) => {
    drawButton(ctx, state, id, x + 14 + i * (bw + 6), cy, bw, 46,
      labels[id].label, labels[id].enabled, id === 'attack' && labels[id].enabled);
  });
  cy += 58;
  drawButton(ctx, state, 'endturn', x + 14, cy, bw * 2 + 6, 40, 'End Activation ⏎', state.canEnd, false);
  drawButton(ctx, state, 'restart', x + 14 + bw * 2 + 12, cy, bw, 40, 'Restart', true);
  drawButton(ctx, state, 'newcampaign', x + 14 + bw * 3 + 18, cy, bw, 40, 'New Game', true);
  cy += 54;
  // Combat log
  text(ctx, 'BATTLE LOG', x + 20, cy, 14, '#7a6440', 'left', true);
  cy += 8;
  const logH = y + h - cy - 12;
  ctx.fillStyle = 'rgba(255,248,230,0.7)';
  ctx.beginPath(); ctx.roundRect(x + 14, cy, w - 28, logH, 8); ctx.fill();
  const lines = state.log.slice(-Math.floor(logH / 20));
  lines.forEach((line, i) => text(ctx, line, x + 26, cy + 14 + i * 20, 14.5, INK));
}

export function drawLegend(ctx, state) {
  const y = LAYOUT.legendY;
  text(ctx, 'TERRAIN', 16, y + 14, 14, INK, 'left', true);
  let x = 96;
  const swatch = { '.': '#e2d09e', '~': '#7fd4c9', '#': '#1f7a8c', 'r': '#a9d18e', 'S': '#f6e3a1', '^': '#f7e8dd' };
  const short = { '.': 'stone', '~': 'shallow · cost 2', '#': 'deep · blocked', 'r': 'reeds · +2 DEF', 'S': 'shrine · heal 4', '^': 'shell bank · +range' };
  for (const ch of TERRAIN_ORDER) {
    ctx.fillStyle = swatch[ch]; ctx.strokeStyle = '#a67c2e'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x, y + 2, 24, 24, 5); ctx.fill(); ctx.stroke();
    text(ctx, TERRAIN[ch].name.split(' ')[0], x + 30, y + 9, 13.5, INK, 'left', true);
    text(ctx, short[ch], x + 30, y + 25, 12, '#7a6440');
    x += 30 + Math.max(ctx.measureText(TERRAIN[ch].name.split(' ')[0]).width,
      ctx.measureText(short[ch]).width) + 26;
  }
  text(ctx, 'H = help · Tab = next unit · Space = wait', LAYOUT.W - 16, y + 16, 13, '#7a6440', 'right');
  void state;
}

function overlayBox(ctx, w, h) {
  ctx.fillStyle = 'rgba(46,70,60,0.55)';
  ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
  const x = (LAYOUT.W - w) / 2, y = (LAYOUT.H - h) / 2;
  ctx.fillStyle = PAPER; ctx.strokeStyle = '#a67c2e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
  return { x, y };
}

export function drawIntro(ctx, state) {
  const { x, y } = overlayBox(ctx, 760, 470);
  text(ctx, state.map.name, x + 380, y + 52, 34, '#2e5a50', 'center', true);
  wrap(ctx, state.map.intro, x + 60, y + 104, 640, 18, INK, 26);
  text(ctx, state.map.objective, x + 380, y + 216, 18, '#a03a30', 'center', true);
  text(ctx, 'Wardens act in speed order — watch the TURN ORDER strip.', x + 380, y + 248, 16, INK, 'center');
  const wardens = state.units.filter((u) => u.side === 'warden');
  wardens.forEach((u, i) => {
    const px = x + 70 + i * 128;
    drawPortrait(ctx, u, px, y + 282, 84, {});
    text(ctx, u.name, px + 42, y + 382, 16, INK, 'center', true);
    text(ctx, u.title, px + 42, y + 402, 12.5, '#7a6440', 'center');
    text(ctx, `HP ${u.hp}/${u.maxHp}`, px + 42, y + 420, 12.5, '#2e7d6b', 'center', true);
  });
  drawButton(ctx, state, 'begin', x + 280, y + 436 - 28, 200, 48, 'Begin Battle ▶', true, true);
}

export function drawEndScreen(ctx, state) {
  const won = state.screen === 'victory' || state.screen === 'campaign-victory';
  const { x, y } = overlayBox(ctx, 820, 520);
  const title = state.screen === 'campaign-victory' ? 'THE BELL RINGS — CAMPAIGN WON!'
    : won ? 'VICTORY — CAUSEWAY HELD!' : 'THE TIDE TAKES THE CAUSEWAY';
  text(ctx, title, x + 410, y + 54, 32, won ? '#2e7d6b' : '#a03a30', 'center', true);
  const sub = state.screen === 'campaign-victory'
    ? 'All 3 causeways held. The Saltmarsh Standard flies over Bellwater Ford.'
    : won ? `${state.map.name} cleared in round ${state.round} of ${ROUND_LIMIT}. Wardens mend (+50% HP) for the next causeway.`
    : state.defeatReason || 'The Wardens fall back to the village.';
  wrap(ctx, sub, x + 70, y + 100, 680, 17, INK, 24);
  // campaign progress: 3 causeways
  MAPS.forEach((m, i) => {
    const px = x + 90 + i * 230;
    const done = i < state.mapIndex || (won && i === state.mapIndex);
    ctx.fillStyle = done ? '#dff0e2' : '#f1e3bd';
    ctx.strokeStyle = '#a67c2e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(px, y + 156, 200, 74, 10); ctx.fill(); ctx.stroke();
    text(ctx, done ? '✓ HELD' : i === state.mapIndex ? '✦ THIS MAP' : '· AHEAD', px + 100, y + 180, 15, done ? '#2e7d6b' : INK, 'center', true);
    text(ctx, m.name.replace(/^Map \d — /, ''), px + 100, y + 206, 15.5, INK, 'center', true);
  });
  const wardens = state.units.filter((u) => u.side === 'warden');
  wardens.forEach((u, i) => {
    const px = x + 80 + i * 136;
    drawPortrait(ctx, u, px, y + 258, 92, { acted: !u.alive });
    text(ctx, u.name, px + 46, y + 366, 16, INK, 'center', true);
    text(ctx, u.alive ? `HP ${u.hp}/${u.maxHp}` : 'fallen', px + 46, y + 388, 13.5, u.alive ? '#2e7d6b' : '#a03a30', 'center', true);
  });
  const foesDown = state.stats.foesDown, dmg = state.stats.damageDealt;
  text(ctx, `Foes defeated: ${foesDown} · Damage dealt: ${dmg} · Rounds: ${state.round}`,
    x + 410, y + 428, 16, INK, 'center', true);
  if (state.screen === 'victory')
    drawButton(ctx, state, 'nextmap', x + 230, y + 452, 360, 50, 'March to the Next Causeway ▶', true, true);
  else if (state.screen === 'campaign-victory')
    drawButton(ctx, state, 'newcampaign', x + 260, y + 452, 300, 50, 'New Campaign', true, true);
  else {
    drawButton(ctx, state, 'restart', x + 150, y + 452, 240, 50, 'Retry This Map', true, true);
    drawButton(ctx, state, 'newcampaign', x + 430, y + 452, 240, 50, 'New Campaign', true);
  }
}

export function drawHelp(ctx, state) {
  const { x, y } = overlayBox(ctx, 920, 640);
  text(ctx, 'HOW TO PLAY — SALTMARSH STANDARD', x + 460, y + 44, 27, '#2e5a50', 'center', true);
  const lines = [
    'Goal: defeat every tide-foe on each of the 3 causeways before the tide bell — round 12.',
    'Turn order: units act one at a time in SPEED order (strip at the top). Blue tiles = where',
    'the active Warden can move; red tiles = attack range. Click a blue tile to move (path is',
    'previewed), then click a foe to see the forecast, and confirm. Undo takes the move back.',
    '',
    'Mouse: click tiles, foes and buttons.  Keys: arrows/WASD move the cursor, Enter confirms,',
    'Esc cancels, Tab inspects the next unit, Space waits, H help, M mute.',
    '',
    'Terrain: shallow water costs 2 move and Soaks (-2 move); deep channels are impassable;',
    'reeds give +2 DEF cover; the tide shrine heals 4; shell banks give ranged units +1 range.',
    '',
    'Wardens: Maren the Spear (brace + counter) · Tova the Longbow (range 2–3, piercing shot)',
    'Brin the Alchemist (splash flasks, rooting resin) · Fen the Scout (fast, backstab, dash)',
    'Alba the Standard-Bearer (heals, +1 ATK aura). Foes hunt your wounded — guard them!',
    '',
    'Statuses: Soaked -2 move · Rooted cannot move · Braced +3 DEF. Between maps the',
    'Wardens recover half their missing HP; the fallen return at half health.',
  ];
  lines.forEach((line, i) => text(ctx, line, x + 50, y + 92 + i * 27, 16.5, INK));
  drawButton(ctx, state, 'closehelp', x + 360, y + 566, 200, 48, 'Close (H)', true, true);
  void drawFigure;
}
