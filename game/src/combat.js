// Combat: attack forecasts, resolution, counterattacks, splash, statuses.
import { terrainAt, terrainCharAt, manhattan, effectiveRange } from './grid.js';

export const hasStatus = (unit, id) => unit.statuses.some((s) => s.id === id);
export function addStatus(unit, id, rounds) {
  unit.statuses = unit.statuses.filter((s) => s.id !== id);
  unit.statuses.push({ id, rounds });
}

// Attack power including the Standard-Bearer's banner aura (+1 ATK adjacent).
export function attackPower(units, unit) {
  let atk = unit.atk;
  if (unit.side === 'warden') {
    const banner = units.some((u) => u.alive && u.classId === 'standard' && u !== unit &&
      manhattan(u.x, u.y, unit.x, unit.y) === 1);
    if (banner) atk += 1;
  }
  return atk;
}

export function defenseOf(map, unit, ignoreCover = false) {
  let def = unit.def;
  if (!ignoreCover) def += terrainAt(map, unit.x, unit.y).cover;
  if (hasStatus(unit, 'braced')) def += 3;
  return def;
}

// Scout backstab: target is adjacent to a different Warden than the attacker.
export function isFlanked(units, attacker, target) {
  return units.some((u) => u.alive && u.side === attacker.side && u !== attacker &&
    manhattan(u.x, u.y, target.x, target.y) === 1);
}

export function canAttackFrom(map, attacker, ax, ay, target) {
  const [lo, hi] = effectiveRange(map, attacker, ax, ay);
  const d = manhattan(ax, ay, target.x, target.y);
  return d >= lo && d <= hi;
}

// Full forecast shown to the player before confirming an attack.
// opts: { piercing } ignores cover and adds damage (Longbow ability).
export function forecast(map, units, attacker, target, opts = {}) {
  const ignoreCover = !!opts.piercing;
  let dmg = attackPower(units, attacker) - defenseOf(map, target, ignoreCover);
  if (opts.piercing) dmg += 3;
  if (attacker.classId === 'scout' && isFlanked(units, attacker, target)) dmg += 4;
  if (attacker.range[1] >= 2 && terrainCharAt(map, attacker.x, attacker.y) === '^') dmg += 2;
  dmg = Math.max(1, dmg);
  let hit = attacker.hit;
  if (!ignoreCover && terrainAt(map, target.x, target.y).cover > 0) hit -= 15;
  hit = Math.max(5, Math.min(100, hit));
  // Counterattack if the defender survives and the attacker is in its range.
  let counter = null;
  if (canAttackFrom(map, target, target.x, target.y, attacker)) {
    let cdmg = Math.max(1, attackPower(units, target) - defenseOf(map, attacker));
    if (target.classId === 'scout' && isFlanked(units, target, attacker)) cdmg += 4;
    let chit = target.hit;
    if (terrainAt(map, attacker.x, attacker.y).cover > 0) chit -= 15;
    if (hasStatus(target, 'braced')) chit = 100;
    counter = { dmg: cdmg, hit: Math.max(5, Math.min(100, chit)) };
  }
  return { dmg, hit, counter, lethal: dmg >= target.hp };
}

// Resolve one strike. Returns an event list the UI animates/logs:
// {type:'hit'|'miss'|'counter-hit'|'counter-miss'|'splash'|'death', unit, amount}
export function resolveAttack(map, units, attacker, target, rng, opts = {}) {
  const events = [];
  const fc = forecast(map, units, attacker, target, opts);
  const strike = (from, to, dmg, hit, kind) => {
    if (rng.chance(hit)) {
      const amount = Math.max(1, dmg + rng.int(-1, 1));
      to.hp -= amount;
      events.push({ type: kind, unit: to, amount });
      if (to.hp <= 0 && to.alive) {
        to.hp = 0; to.alive = false;
        events.push({ type: 'death', unit: to, amount: 0 });
      }
      return true;
    }
    events.push({ type: kind === 'hit' ? 'miss' : 'counter-miss', unit: to, amount: 0 });
    return false;
  };
  const landed = strike(attacker, target, fc.dmg, fc.hit, 'hit');
  // Alchemist flasks splash onto foes beside the target and soak them.
  if (landed && attacker.classId === 'alchemist') {
    for (const u of units) {
      if (!u.alive || u.side === attacker.side || u === target) continue;
      if (manhattan(u.x, u.y, target.x, target.y) === 1) {
        const amount = Math.max(1, Math.floor(fc.dmg / 2));
        u.hp -= amount;
        addStatus(u, 'soaked', 1);
        events.push({ type: 'splash', unit: u, amount });
        if (u.hp <= 0) { u.hp = 0; u.alive = false; events.push({ type: 'death', unit: u, amount: 0 }); }
      }
    }
  }
  if (target.alive && fc.counter) {
    strike(target, attacker, fc.counter.dmg, fc.counter.hit, 'counter-hit');
  }
  return events;
}

// Tick statuses at the start of a unit's activation. Returns expired ids.
export function tickStatuses(unit) {
  const expired = [];
  for (const s of unit.statuses) { s.rounds -= 1; if (s.rounds < 0) expired.push(s.id); }
  unit.statuses = unit.statuses.filter((s) => s.rounds >= 0);
  return expired;
}

export function movePointsFor(unit) {
  if (hasStatus(unit, 'rooted')) return 0;
  let mv = unit.move;
  if (hasStatus(unit, 'soaked')) mv -= 2;
  return Math.max(0, mv);
}
