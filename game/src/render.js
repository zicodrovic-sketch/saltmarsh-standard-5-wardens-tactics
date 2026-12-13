// Board + unit rendering: bright saltmarsh palette, all art procedural.
// Layout constants live here; ui.js draws panels into the same frame.
import { BOARD_W, BOARD_H, TERRAIN, STATUS_INFO } from './config.js';
import { terrainCharAt, key } from './grid.js';

export const LAYOUT = {
  W: 1280, H: 800,
  topBarH: 54, queueY: 54, queueH: 70,
  boardX: 16, boardY: 136, tile: 76,
  panelX: 792, panelW: 472, panelY: 136, panelH: 606,
  legendY: 750,
};
export const tileCenter = (x, y) => ({
  px: LAYOUT.boardX + x * LAYOUT.tile + LAYOUT.tile / 2,
  py: LAYOUT.boardY + y * LAYOUT.tile + LAYOUT.tile / 2,
});
export function tileAtPixel(px, py) {
  const x = Math.floor((px - LAYOUT.boardX) / LAYOUT.tile);
  const y = Math.floor((py - LAYOUT.boardY) / LAYOUT.tile);
  return x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H ? { x, y } : null;
}

const TILE_COLORS = {
  '.': ['#e8d9ae', '#dfcd9c'], '~': ['#7fd4c9', '#6fc8bd'], '#': ['#1f7a8c', '#1a6b7c'],
  'r': ['#a9d18e', '#9cc67f'], 'S': ['#f6e3a1', '#efd98d'], '^': ['#f7e8dd', '#f0d9c8'],
};

// Deterministic per-tile decoration hash (no RNG state consumed).
const hash = (x, y, salt = 0) => {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0; return ((h * 1274126177) >>> 0) / 4294967296;
};

function drawTile(ctx, map, x, y, time) {
  const { boardX, boardY, tile } = LAYOUT;
  const px = boardX + x * tile, py = boardY + y * tile;
  const ch = terrainCharAt(map, x, y);
  ctx.fillStyle = TILE_COLORS[ch][(x + y) % 2];
  ctx.fillRect(px, py, tile, tile);
  ctx.strokeStyle = 'rgba(90,70,40,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, tile, tile); ctx.clip();
  if (ch === '.') { // causeway flagstones
    ctx.strokeStyle = 'rgba(120,95,55,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const hx = px + 8 + hash(x, y, i) * (tile - 24), hy = py + 10 + i * 22;
      ctx.strokeRect(hx, hy, 20, 14);
    }
  } else if (ch === '~' || ch === '#') { // animated wavelets
    ctx.strokeStyle = ch === '~' ? 'rgba(255,255,255,0.55)' : 'rgba(190,240,245,0.5)';
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 22 + Math.sin(time / 700 + x + i) * 2;
      const wx = px + 8 + hash(x, y, i + 9) * 18;
      ctx.beginPath(); ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 12, wy - 5, wx + 24, wy);
      ctx.quadraticCurveTo(wx + 36, wy + 5, wx + 48, wy); ctx.stroke();
    }
  } else if (ch === 'r') { // reed stalks with seed heads
    for (let i = 0; i < 7; i++) {
      const rx = px + 8 + hash(x, y, i + 20) * (tile - 16);
      const rh = 26 + hash(x, y, i + 30) * 22;
      ctx.strokeStyle = '#4e7d3a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(rx, py + tile - 6);
      ctx.quadraticCurveTo(rx + 3, py + tile - rh / 2, rx + (hash(x, y, i) - 0.5) * 8, py + tile - rh);
      ctx.stroke();
      ctx.fillStyle = '#8a6d3b';
      ctx.beginPath(); ctx.ellipse(rx, py + tile - rh, 3.5, 7, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === 'S') { // tide shrine: stone arch + bell
    ctx.strokeStyle = '#a67c2e'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(px + 16, py + tile - 8); ctx.lineTo(px + 16, py + 26);
    ctx.quadraticCurveTo(px + tile / 2, py + 6, px + tile - 16, py + 26);
    ctx.lineTo(px + tile - 16, py + tile - 8); ctx.stroke();
    ctx.fillStyle = '#e9b949';
    ctx.beginPath(); ctx.arc(px + tile / 2, py + 34, 9, Math.PI, 0); ctx.fill();
    ctx.fillRect(px + tile / 2 - 11, py + 34, 22, 5);
    ctx.beginPath(); ctx.arc(px + tile / 2, py + 44, 3.5, 0, Math.PI * 2); ctx.fill();
  } else if (ch === '^') { // shell bank: scattered shells
    for (let i = 0; i < 6; i++) {
      const sx = px + 10 + hash(x, y, i + 40) * (tile - 20);
      const sy = py + 10 + hash(x, y, i + 50) * (tile - 20);
      ctx.fillStyle = i % 2 ? '#f2b8c6' : '#ffffff';
      ctx.beginPath(); ctx.arc(sx, sy, 6, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(180,120,130,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  ctx.restore();
}

// Procedural unit figure: distinct silhouette + weapon per class/enemy kind.
export function drawFigure(ctx, unit, cx, cy, scale = 1, acted = false) {
  const s = scale;
  ctx.save();
  ctx.translate(cx, cy);
  if (acted) ctx.globalAlpha = 0.45;
  // shadow
  ctx.fillStyle = 'rgba(60,50,30,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 24 * s, 20 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
  const body = unit.color, trim = unit.trim;
  const kind = unit.classId || unit.enemyId;
  ctx.lineJoin = 'round';
  if (kind === 'brute') {
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.roundRect(-22 * s, -16 * s, 44 * s, 40 * s, 10 * s); ctx.fill();
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.arc(-9 * s, -26 * s, 7 * s, 0, Math.PI * 2); ctx.arc(9 * s, -26 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8f6f7';
    ctx.beginPath(); ctx.arc(-9 * s, -26 * s, 3 * s, 0, Math.PI * 2); ctx.arc(9 * s, -26 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d7e6e8'; ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.moveTo(-24 * s, 6 * s); ctx.lineTo(-32 * s, 22 * s);
    ctx.moveTo(24 * s, 6 * s); ctx.lineTo(32 * s, 22 * s); ctx.stroke();
  } else if (kind === 'husk') {
    ctx.strokeStyle = '#6b5433'; ctx.lineWidth = 4 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -14 * s); ctx.lineTo(0, 24 * s);
    ctx.moveTo(-20 * s, -4 * s); ctx.lineTo(20 * s, -10 * s); ctx.stroke();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(-13 * s, -8 * s); ctx.lineTo(13 * s, -8 * s);
    ctx.lineTo(8 * s, 24 * s); ctx.lineTo(-8 * s, 24 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9c08a';
    ctx.beginPath(); ctx.arc(0, -20 * s, 10 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2f1c';
    ctx.beginPath(); ctx.arc(-3.5 * s, -21 * s, 1.8 * s, 0, Math.PI * 2);
    ctx.arc(3.5 * s, -21 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'slinger') {
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(-14 * s, 24 * s); ctx.quadraticCurveTo(-16 * s, -12 * s, 0, -16 * s);
    ctx.quadraticCurveTo(16 * s, -12 * s, 14 * s, 24 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e5cfa3';
    ctx.beginPath(); ctx.arc(2 * s, -20 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(12 * s, -6 * s); ctx.quadraticCurveTo(26 * s, -22 * s, 20 * s, -32 * s); ctx.stroke();
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.arc(20 * s, -33 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
  } else {
    // Wardens: cloak trapezoid + head + class weapon.
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(-15 * s, 24 * s); ctx.lineTo(-9 * s, -10 * s);
    ctx.lineTo(9 * s, -10 * s); ctx.lineTo(15 * s, 24 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-15 * s, 18 * s, 30 * s, 5 * s);
    ctx.fillStyle = '#f2c99a';
    ctx.beginPath(); ctx.arc(0, -19 * s, 9.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, -21 * s, 10 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = '#5d4630'; ctx.lineCap = 'round';
    if (kind === 'spear') {
      ctx.lineWidth = 3.5 * s;
      ctx.beginPath(); ctx.moveTo(15 * s, 24 * s); ctx.lineTo(19 * s, -34 * s); ctx.stroke();
      ctx.fillStyle = '#dfe6ea';
      ctx.beginPath(); ctx.moveTo(19 * s, -44 * s); ctx.lineTo(14.5 * s, -32 * s);
      ctx.lineTo(23.5 * s, -32 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = trim;
      ctx.beginPath(); ctx.arc(-13 * s, 4 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.arc(-13 * s, 4 * s, 5.5 * s, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'longbow') {
      ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.5 * s;
      ctx.beginPath(); ctx.arc(14 * s, -6 * s, 20 * s, -Math.PI * 0.55, Math.PI * 0.55); ctx.stroke();
      ctx.strokeStyle = '#f5efe0'; ctx.lineWidth = 1.6 * s;
      ctx.beginPath(); ctx.moveTo(14 * s + 20 * s * Math.cos(-Math.PI * 0.55), -6 * s + 20 * s * Math.sin(-Math.PI * 0.55));
      ctx.lineTo(14 * s + 20 * s * Math.cos(Math.PI * 0.55), -6 * s + 20 * s * Math.sin(Math.PI * 0.55)); ctx.stroke();
    } else if (kind === 'alchemist') {
      ctx.fillStyle = '#a8e6cf';
      ctx.beginPath(); ctx.arc(16 * s, -2 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5fbfa5'; ctx.fillRect(13 * s, -16 * s, 6 * s, 7 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(13 * s, -5 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = trim;
      ctx.beginPath(); ctx.arc(-14 * s, 6 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'scout') {
      ctx.strokeStyle = '#cfd8de'; ctx.lineWidth = 3.5 * s;
      ctx.beginPath(); ctx.moveTo(12 * s, 2 * s); ctx.lineTo(24 * s, -12 * s); ctx.stroke();
      ctx.fillStyle = trim;
      ctx.beginPath(); ctx.moveTo(-10 * s, -24 * s); ctx.lineTo(0, -34 * s); ctx.lineTo(4 * s, -22 * s); ctx.closePath(); ctx.fill();
    } else if (kind === 'standard') {
      ctx.lineWidth = 3.5 * s;
      ctx.beginPath(); ctx.moveTo(-16 * s, 24 * s); ctx.lineTo(-16 * s, -38 * s); ctx.stroke();
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.moveTo(-16 * s, -38 * s); ctx.lineTo(8 * s, -32 * s);
      ctx.lineTo(-16 * s, -24 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = trim;
      ctx.beginPath(); ctx.arc(-9 * s, -31 * s, 3.6 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// Small portrait chip used by the turn queue and unit cards.
export function drawPortrait(ctx, unit, x, y, size, opts = {}) {
  ctx.save();
  ctx.fillStyle = unit.side === 'warden' ? '#fdf6e0' : '#e9e2d4';
  ctx.strokeStyle = opts.active ? '#e9a13b' : 'rgba(90,70,40,0.45)';
  ctx.lineWidth = opts.active ? 4 : 2;
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 8); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 8); ctx.clip();
  drawFigure(ctx, unit, x + size / 2, y + size * 0.62, size / 76, opts.acted);
  ctx.restore();
  // class glyph badge
  ctx.fillStyle = unit.color;
  ctx.beginPath(); ctx.arc(x + size - 9, y + 9, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(unit.glyph, x + size - 9, y + 10);
}

function drawUnitOnBoard(ctx, state, unit, time) {
  const { tile } = LAYOUT;
  const { px, py } = tileCenter(unit.x, unit.y);
  const bob = unit === state.active && state.phase === 'player' ? Math.sin(time / 280) * 2.5 : 0;
  const dx = unit.animX != null ? unit.animX : px;
  const dy = (unit.animY != null ? unit.animY : py) + bob;
  if (unit.flashUntil && time < unit.flashUntil) {
    ctx.fillStyle = 'rgba(255,70,50,0.35)';
    ctx.beginPath(); ctx.arc(dx, dy, tile * 0.42, 0, Math.PI * 2); ctx.fill();
  }
  drawFigure(ctx, unit, dx, dy + 4, 0.92, unit.acted && unit !== state.active);
  // HP bar + name
  const bw = 56, bx = dx - bw / 2, by = dy - tile / 2 + 3;
  ctx.fillStyle = 'rgba(40,32,20,0.75)';
  ctx.beginPath(); ctx.roundRect(bx - 2, by - 15, bw + 4, 26, 5); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11.5px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`${unit.name} ${unit.hp}`, dx, by - 8);
  ctx.fillStyle = '#5a4a33'; ctx.fillRect(bx, by, bw, 6);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#58b368' : frac > 0.25 ? '#e9a13b' : '#d64541';
  ctx.fillRect(bx, by, bw * frac, 6);
  // status icons
  unit.statuses.forEach((s, i) => {
    const ix = dx - tile / 2 + 11 + i * 20, iy = dy + tile / 2 - 12;
    ctx.fillStyle = s.id === 'soaked' ? '#2e86ab' : s.id === 'rooted' ? '#6b8e4e' : '#e9a13b';
    ctx.beginPath(); ctx.arc(ix, iy, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText(STATUS_INFO[s.id].glyph, ix, iy + 0.5);
  });
}

export function drawBoard(ctx, state, time) {
  const { boardX, boardY, tile } = LAYOUT;
  // frame
  ctx.fillStyle = '#8a6d3b';
  ctx.beginPath(); ctx.roundRect(boardX - 6, boardY - 6, BOARD_W * tile + 12, BOARD_H * tile + 12, 10); ctx.fill();
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) drawTile(ctx, state.map, x, y, time);

  const paint = (tiles, fill, stroke) => {
    for (const t of tiles) {
      ctx.fillStyle = fill;
      ctx.fillRect(boardX + t.x * tile + 2, boardY + t.y * tile + 2, tile - 4, tile - 4);
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2.5;
        ctx.strokeRect(boardX + t.x * tile + 3, boardY + t.y * tile + 3, tile - 6, tile - 6); }
    }
  };
  if (state.threatTiles && state.threatTiles.length)
    paint(state.threatTiles, 'rgba(214,69,65,0.13)', null);
  if (state.moveTiles && state.moveTiles.length)
    paint(state.moveTiles, 'rgba(58,134,200,0.38)', 'rgba(30,90,160,0.8)');
  if (state.attackTiles && state.attackTiles.length)
    paint(state.attackTiles, 'rgba(214,69,65,0.34)', 'rgba(160,30,30,0.85)');
  if (state.abilityTiles && state.abilityTiles.length)
    paint(state.abilityTiles, 'rgba(123,94,167,0.38)', 'rgba(90,60,140,0.9)');
  if (state.splashTiles && state.splashTiles.length)
    paint(state.splashTiles, 'rgba(168,230,207,0.45)', 'rgba(60,160,130,0.9)');

  // path preview dots
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#1e5aa0'; ctx.lineWidth = 2;
    for (const p of state.pathPreview.slice(1)) {
      const { px, py } = tileCenter(p.x, p.y);
      ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  // active unit ring + cursor
  if (state.active && state.active.alive) {
    const { px, py } = tileCenter(state.active.x, state.active.y);
    ctx.strokeStyle = '#e9a13b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(px - tile / 2 + 3, py - tile / 2 + 3, tile - 6, tile - 6, 8); ctx.stroke();
  }
  if (state.cursor) {
    const { px, py } = tileCenter(state.cursor.x, state.cursor.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(px - tile / 2 + 6, py - tile / 2 + 6, tile - 12, tile - 12);
    ctx.setLineDash([]);
  }
  if (state.hoverUnit && state.hoverUnit.alive) {
    const { px, py } = tileCenter(state.hoverUnit.x, state.hoverUnit.y);
    ctx.strokeStyle = state.hoverUnit.side === 'foe' ? '#d64541' : '#58b368';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(px, py, tile * 0.46, 0, Math.PI * 2); ctx.stroke();
  }

  const sorted = state.units.filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnitOnBoard(ctx, state, u, time);

  // floating combat numbers
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of state.floaters) {
    const age = Math.max(0, (time - f.born) / 1400);
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age * age;
    ctx.font = `bold ${f.big ? 30 : 24}px Georgia, serif`;
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(40,32,20,0.85)';
    const fy = f.py - age * 46;
    ctx.strokeText(f.text, f.px, fy);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.px, fy);
    ctx.globalAlpha = 1;
  }
  void TERRAIN; void key;
}
