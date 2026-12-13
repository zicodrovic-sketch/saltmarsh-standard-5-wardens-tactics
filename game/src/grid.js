// Grid math: terrain lookup, Dijkstra movement range with terrain costs,
// path reconstruction, Manhattan attack ranges.
import { BOARD_W, BOARD_H, TERRAIN } from './config.js';

export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const key = (x, y) => `${x},${y}`;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const terrainAt = (map, x, y) => TERRAIN[map.rows[y][x]];
export const terrainCharAt = (map, x, y) => map.rows[y][x];

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// All tiles `unit` can reach with `movePoints`, honouring terrain costs.
// Occupied tiles block passage for foes and cannot be stopped on by anyone;
// allies may be passed through. Returns Map key -> {x,y,cost,prev}.
export function movementRange(map, units, unit, movePoints) {
  const occupied = new Map();
  for (const u of units) if (u.alive && u !== unit) occupied.set(key(u.x, u.y), u);
  const start = key(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const t = terrainAt(map, nx, ny);
      if (!isFinite(t.cost)) continue;
      const occ = occupied.get(key(nx, ny));
      if (occ && occ.side !== unit.side) continue; // cannot pass through foes
      const cost = cur.cost + t.cost;
      if (cost > movePoints) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot END on an occupied tile (except own start), but the node stays
  // in the map so paths through allies still reconstruct correctly.
  for (const [k, node] of best) {
    node.blocked = k !== start && occupied.has(k);
  }
  return best;
}

// Reconstruct the step list from a movementRange result to (x,y).
export function pathTo(range, x, y) {
  const path = [];
  let node = range.get(key(x, y));
  if (!node) return path;
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev ? range.get(node.prev) : null; }
  return path;
}

// Effective attack range of a unit standing at (x,y): shell banks stretch
// ranged units (range max >= 2) by +1.
export function effectiveRange(map, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = unit.range;
  const bonus = hi >= 2 && terrainCharAt(map, x, y) === '^' ? 1 : 0;
  return [lo, hi + bonus];
}

export function tilesInRange(map, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = effectiveRange(map, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < BOARD_H; ty++) for (let tx = 0; tx < BOARD_W; tx++) {
    const d = manhattan(x, y, tx, ty);
    if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}
