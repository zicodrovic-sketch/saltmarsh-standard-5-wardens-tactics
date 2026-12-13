// Enemy AI: pick a destination + optional target for one activation.
// Prefers kills, then wounded / low-defense Wardens, then cover and safety;
// otherwise advances toward the nearest Warden along the causeway.
import { movementRange, pathTo, key, manhattan, terrainAt } from './grid.js';
import { forecast, canAttackFrom, movePointsFor } from './combat.js';

export function planActivation(map, units, unit) {
  const wardens = units.filter((u) => u.alive && u.side === 'warden');
  if (!wardens.length) return { path: [{ x: unit.x, y: unit.y }], target: null };
  const range = movementRange(map, units, unit, movePointsFor(unit));

  let best = null;
  for (const node of range.values()) {
    if (node.blocked) continue;
    for (const target of wardens) {
      if (!canAttackFrom(map, unit, node.x, node.y, target)) continue;
      const ghost = { ...unit, x: node.x, y: node.y };
      const fc = forecast(map, units, ghost, target);
      const expected = fc.dmg * fc.hit / 100;
      let score = expected * 3;
      if (fc.dmg >= target.hp) score += 40;                    // secure the kill
      score += (1 - target.hp / target.maxHp) * 12;            // finish the wounded
      score += (6 - target.def) * 1.5;                         // soft targets first
      if (fc.counter) score -= fc.counter.dmg * fc.counter.hit / 100 * 1.2;
      score += terrainAt(map, node.x, node.y).cover * 2;       // stand in reeds
      score -= node.cost * 0.15;
      if (!best || score > best.score) best = { score, node, target };
    }
  }
  if (best) return { path: pathTo(range, best.node.x, best.node.y), target: best.target };

  // No attack available: close the distance to the nearest Warden,
  // preferring cover and tiles that threaten next round.
  let bestNode = range.get(key(unit.x, unit.y)), bestScore = -Infinity;
  for (const node of range.values()) {
    if (node.blocked) continue;
    const nearest = Math.min(...wardens.map((w) => manhattan(node.x, node.y, w.x, w.y)));
    let score = -nearest * 4 + terrainAt(map, node.x, node.y).cover * 2 - node.cost * 0.1;
    if (unit.range[1] >= 2 && nearest === 1) score -= 6; // slingers keep distance
    if (score > bestScore) { bestScore = score; bestNode = node; }
  }
  return { path: pathTo(range, bestNode.x, bestNode.y), target: null };
}

// Threat tiles a foe could strike next activation (for the intent display):
// every tile within move+range reach, approximated by Manhattan envelope.
export function threatTiles(map, units, unit) {
  const reach = movePointsFor(unit) + unit.range[1];
  const tiles = [];
  for (let y = 0; y < map.rows.length; y++) for (let x = 0; x < map.rows[0].length; x++) {
    if (manhattan(unit.x, unit.y, x, y) <= reach) tiles.push({ x, y });
  }
  return tiles;
}
