// Saltmarsh Standard — game state machine and input.
// 5 Wardens, 3 causeways, 12 rounds: individual speed-order activations,
// terrain tactics, forecasts, abilities, enemy AI, campaign progression.
import { CLASSES, ENEMIES, MAPS, ROSTER_ORDER, ROUND_LIMIT } from './config.js';
import { makeRng, seedFromQuery } from './rng.js';
import { movementRange, pathTo, tilesInRange, unitAt, manhattan, terrainCharAt, key } from './grid.js';
import { forecast, resolveAttack, canAttackFrom, addStatus, hasStatus, movePointsFor } from './combat.js';
import { planActivation, threatTiles } from './ai.js';
import { LAYOUT, drawBoard, tileCenter, tileAtPixel } from './render.js';
import { drawTopBar, drawQueue, drawPanel, drawLegend, drawIntro, drawEndScreen, drawHelp } from './ui.js';
import { sfx, toggleMute, isMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  screen: 'intro', phase: 'player', mode: 'move',
  mapIndex: 0, map: MAPS[0], units: [], queue: [], queueIdx: 0, active: null,
  round: 1, cursor: { x: 1, y: 3 }, hoverUnit: null, inspect: null,
  moveTiles: [], attackTiles: [], abilityTiles: [], splashTiles: [],
  threatTiles: [], pathPreview: [], forecast: null,
  hintTitle: '', hint: '', log: [], floaters: [], buttons: [],
  hasMoved: false, movedFrom: null, pending: null, helpOpen: false,
  muted: false, defeatReason: '', stats: { foesDown: 0, damageDealt: 0 },
  rosterHp: {}, rng: makeRng(seedFromQuery(location.search)),
  buttonLabels: {}, canEnd: false, runToken: 0,
};
window.__saltmarsh = state;
state.tileCenterPx = (x, y) => tileCenter(x, y);
state.reachableTiles = () => state.moveTiles.slice();
state.attackableFoes = () => state.units
  .filter((u) => u.alive && u.side === 'foe' && state.active &&
    canAttackFrom(state.map, state.active, state.active.x, state.active.y, u))
  .map((u) => ({ name: u.name, x: u.x, y: u.y, hp: u.hp }));

const ABILITY_SHORT = { brace: '✦ Brace', piercing: '✦ Piercing', resin: '✦ Resin', dash: '✦ Dash', mend: '✦ Mend' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const aliveWardens = () => state.units.filter((u) => u.alive && u.side === 'warden');
const aliveFoes = () => state.units.filter((u) => u.alive && u.side === 'foe');
const log = (line) => { state.log.push(line); if (state.log.length > 60) state.log.shift(); };
function floater(unit, text, color, big = false) {
  const { px, py } = tileCenter(unit.x, unit.y);
  state.floaters.push({ px, py: py - 30, text, color, born: performance.now(), big });
}

function makeUnit(def, side, x, y, hpOverride) {
  return {
    ...def, side, x, y, alive: true, acted: false, statuses: [], cooldown: 0,
    maxHp: def.hp, hp: hpOverride != null ? hpOverride : def.hp,
    classId: side === 'warden' ? def.id : null,
    enemyId: side === 'foe' ? def.id : null,
    title: side === 'warden' ? def.title : 'Tide-foe',
    shortName: side === 'warden' ? def.name : def.name.split(' ').pop(),
    animX: null, animY: null, flashUntil: 0,
  };
}

function loadMap(index) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.round = 1;
  state.units = [
    ...state.map.wardens.map(([id, x, y]) => makeUnit(CLASSES[id], 'warden', x, y, state.rosterHp[id])),
    ...state.map.foes.map(([id, x, y]) => makeUnit(ENEMIES[id], 'foe', x, y)),
  ];
  state.log = [`— ${state.map.name} —`, state.map.objective];
  state.floaters = [];
  state.pending = null; state.forecast = null;
  buildQueue();
  state.active = state.queue[0] || null;
  state.inspect = state.active;
  state.screen = 'intro';
  refreshHighlights();
}

function startCampaign() {
  state.rosterHp = {};
  for (const id of ROSTER_ORDER) state.rosterHp[id] = CLASSES[id].hp;
  state.stats = { foesDown: 0, damageDealt: 0 };
  state.runToken++;
  loadMap(0);
}

function buildQueue() {
  state.queue = state.units.filter((u) => u.alive).sort((a, b) =>
    b.speed - a.speed || (a.side === b.side ? a.name.localeCompare(b.name) : a.side === 'warden' ? -1 : 1));
  for (const u of state.queue) u.acted = false;
  state.queueIdx = 0;
}

function beginBattle() {
  state.screen = 'battle';
  state.runToken++;
  buildQueue();
  log(`Round 1 — the tide is coming in. Bell at round ${ROUND_LIMIT}.`);
  startActivation();
}

function checkEnd() {
  if (aliveFoes().length === 0) {
    // Wardens mend between maps; the fallen return at half health.
    for (const u of state.units.filter((w) => w.side === 'warden')) {
      state.rosterHp[u.classId] = u.alive
        ? Math.min(u.maxHp, u.hp + Math.ceil((u.maxHp - u.hp) / 2))
        : Math.ceil(u.maxHp / 2);
    }
    state.screen = state.mapIndex >= MAPS.length - 1 ? 'campaign-victory' : 'victory';
    state.phase = 'over';
    sfx.victory(); sfx.bell();
    return true;
  }
  if (aliveWardens().length === 0) {
    state.defeatReason = 'Every Warden has fallen. The marsh keeps the causeway tonight.';
    state.screen = 'defeat'; state.phase = 'over'; sfx.defeat();
    return true;
  }
  return false;
}

function startActivation() {
  if (checkEnd()) return;
  while (state.queueIdx < state.queue.length && !state.queue[state.queueIdx].alive) state.queueIdx++;
  if (state.queueIdx >= state.queue.length) {
    state.round++;
    if (state.round > ROUND_LIMIT) {
      state.defeatReason = `The tide bell rings at round ${ROUND_LIMIT} with foes still on the causeway. The water wins.`;
      state.screen = 'defeat'; state.phase = 'over'; sfx.bell(); sfx.defeat();
      return;
    }
    buildQueue();
    log(`— Round ${state.round} of ${ROUND_LIMIT} —`);
    if (state.round === ROUND_LIMIT) { log('The bell rope creaks… last round!'); sfx.bell(); }
    return startActivation();
  }
  const unit = state.queue[state.queueIdx];
  state.active = unit;
  state.inspect = unit;
  state.hasMoved = false; state.movedFrom = null; state.pending = null; state.forecast = null;
  state.cursor = { x: unit.x, y: unit.y };
  unit.statuses = unit.statuses.filter((s) => s.id !== 'braced');
  if (unit.cooldown > 0) unit.cooldown--;
  if (terrainCharAt(state.map, unit.x, unit.y) === 'S' && unit.hp < unit.maxHp) {
    const healed = Math.min(4, unit.maxHp - unit.hp);
    unit.hp += healed;
    floater(unit, `+${healed}`, '#58b368');
    log(`${unit.name} rests at the tide shrine (+${healed} HP).`);
    sfx.heal();
  }
  if (unit.side === 'foe') {
    state.phase = 'enemy'; state.mode = 'enemy';
    state.hintTitle = 'Enemy phase';
    state.hint = `${unit.name} is moving… watch the TURN ORDER strip for who acts next.`;
    refreshHighlights();
    runEnemyActivation(unit, state.runToken);
  } else {
    state.phase = 'player'; state.mode = 'move';
    state.hintTitle = `${unit.name}'s activation`;
    state.hint = movePointsFor(unit) === 0
      ? `${unit.name} is Rooted and cannot move — attack, use an ability, or wait.`
      : `Click a blue tile to move ${unit.name} (path previewed), click a foe in range to attack, or use ${unit.ability.name}.`;
    refreshHighlights();
  }
}

function endActivation() {
  const unit = state.active;
  if (unit) {
    unit.acted = true;
    // Soaked / Rooted last through this activation, then wash off.
    unit.statuses = unit.statuses.filter((s) => s.id === 'braced');
    if (unit.alive && terrainCharAt(state.map, unit.x, unit.y) === '~') {
      addStatus(unit, 'soaked', 1);
      log(`${unit.name} ends in shallow water — Soaked (-2 move).`);
    }
  }
  state.queueIdx++;
  state.pending = null; state.forecast = null;
  startActivation();
}

function refreshHighlights() {
  state.moveTiles = []; state.attackTiles = []; state.abilityTiles = [];
  state.splashTiles = []; state.pathPreview = [];
  const unit = state.active;
  if (state.screen === 'battle' && state.phase === 'player' && unit && unit.alive) {
    if (state.mode === 'move' && !state.hasMoved) {
      const range = movementRange(state.map, state.units, unit, movePointsFor(unit));
      state.moveRange = range;
      state.moveTiles = [...range.values()].filter((n) => !n.blocked && !(n.x === unit.x && n.y === unit.y));
    }
    if (state.mode === 'action' || state.mode === 'attack' || state.mode === 'forecast') {
      state.attackTiles = tilesInRange(state.map, unit)
        .filter((t) => { const u = unitAt(state.units, t.x, t.y); return !u || u.side === 'foe'; });
    }
    if (state.mode === 'ability' && unit.ability) {
      const id = unit.ability.id;
      if (id === 'resin' || id === 'piercing') {
        state.abilityTiles = tilesInRange(state.map, unit)
          .filter((t) => { const u = unitAt(state.units, t.x, t.y); return u && u.side === 'foe'; });
        if (id === 'piercing') state.attackTiles = tilesInRange(state.map, unit);
      } else if (id === 'mend') {
        state.abilityTiles = state.units
          .filter((u) => u.alive && u.side === 'warden' && manhattan(u.x, u.y, unit.x, unit.y) <= 1)
          .map((u) => ({ x: u.x, y: u.y }));
      }
    }
    if (state.pending && state.pending.kind === 'attack' && unit.classId === 'alchemist') {
      const t = state.pending.target;
      state.splashTiles = state.units
        .filter((u) => u.alive && u.side === 'foe' && u !== t && manhattan(u.x, u.y, t.x, t.y) === 1)
        .map((u) => ({ x: u.x, y: u.y }));
    }
  }
  refreshHud();
}

function refreshHud() {
  const unit = state.active;
  const playerTurn = state.screen === 'battle' && state.phase === 'player' && unit;
  const foesInRange = playerTurn ? state.attackableFoes().length : 0;
  state.buttonLabels = {
    attack: { label: '⚔ Attack', enabled: !!playerTurn && foesInRange > 0 },
    ability: {
      label: unit && unit.ability ? ABILITY_SHORT[unit.ability.id] : '✦ Ability',
      enabled: !!playerTurn && unit.cooldown === 0,
    },
    undo: { label: '↩ Undo', enabled: !!playerTurn && state.hasMoved && !state.pending },
    wait: { label: 'Wait', enabled: !!playerTurn },
  };
  state.canEnd = !!playerTurn;
  state.activeName = unit ? unit.name : null;
  state.foesLeft = aliveFoes().length;
}

function forecastPanel(attacker, target, opts = {}) {
  const fc = forecast(state.map, state.units, attacker, target, opts);
  const lines = [
    `Damage ${fc.dmg}   ·   Hit ${fc.hit}%${fc.lethal ? '   ·   LETHAL ☠' : ''}`,
    fc.counter
      ? `Counter: ${fc.counter.dmg} dmg · ${fc.counter.hit}% hit`
      : 'No counterattack — out of their reach.',
  ];
  if (attacker.classId === 'alchemist') lines.push('Splash: neighbours take half + Soaked.');
  if (attacker.classId === 'scout' && fc.dmg > attacker.atk) lines.push('Backstab! Target is flanked (+4).');
  if (opts.piercing) lines.push('Piercing: ignores reed cover, +3 damage.');
  return {
    title: `${attacker.name} → ${target.name} (HP ${target.hp})`,
    lines, confirmLabel: opts.confirm ? 'Strike! ⚔' : null,
  };
}

function animatePath(unit, path, token) {
  return new Promise((resolve) => {
    if (!path || path.length < 2) { resolve(); return; }
    let seg = 0, t0 = performance.now();
    const SEG_MS = 150;
    const step = (now) => {
      if (token !== state.runToken) { unit.animX = unit.animY = null; resolve(); return; }
      const a = tileCenter(path[seg].x, path[seg].y);
      const b = tileCenter(path[seg + 1].x, path[seg + 1].y);
      const t = Math.min(1, (now - t0) / SEG_MS);
      unit.animX = a.px + (b.px - a.px) * t;
      unit.animY = a.py + (b.py - a.py) * t;
      if (t >= 1) {
        seg++; t0 = now;
        if (terrainCharAt(state.map, path[seg].x, path[seg].y) === '~') sfx.splashStep();
        else sfx.step();
        if (seg >= path.length - 1) {
          unit.x = path[path.length - 1].x; unit.y = path[path.length - 1].y;
          unit.animX = unit.animY = null;
          resolve(); return;
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

async function applyCombatEvents(attacker, events, token) {
  for (const ev of events) {
    if (token !== state.runToken) return;
    if (ev.type === 'hit' || ev.type === 'counter-hit' || ev.type === 'splash') {
      ev.unit.flashUntil = performance.now() + 350;
      floater(ev.unit, `-${ev.amount}`, ev.type === 'splash' ? '#2e86ab' : '#d64541', ev.amount >= 9);
      if (attacker.side === 'warden' && ev.unit.side === 'foe') state.stats.damageDealt += ev.amount;
      log(ev.type === 'splash'
        ? `Splash soaks ${ev.unit.name} for ${ev.amount}.`
        : ev.type === 'counter-hit'
          ? `${ev.unit === attacker ? 'Counter hits' : 'Counter'} ${ev.unit.name} for ${ev.amount}.`
          : `${attacker.name} hits ${ev.unit.name} for ${ev.amount}.`);
      if (ev.type === 'counter-hit') sfx.counter(); else sfx.hit();
    } else if (ev.type === 'miss' || ev.type === 'counter-miss') {
      floater(ev.unit, 'MISS', '#7a6440');
      log(`${ev.type === 'miss' ? attacker.name : ev.unit.name} misses ${ev.unit.name}.`);
      sfx.miss();
    } else if (ev.type === 'death') {
      floater(ev.unit, 'FALLEN', '#a03a30', true);
      log(`${ev.unit.name} falls!`);
      if (ev.unit.side === 'foe') state.stats.foesDown++;
      sfx.death();
    }
    await sleep(330);
  }
}

async function runEnemyActivation(unit, token) {
  await sleep(420);
  if (token !== state.runToken || state.screen !== 'battle') return;
  const plan = planActivation(state.map, state.units, unit);
  if (plan.path.length > 1) {
    const dest = plan.path[plan.path.length - 1];
    log(`${unit.name} advances to (${dest.x + 1},${dest.y + 1}).`);
    await animatePath(unit, plan.path, token);
    if (token !== state.runToken) return;
  }
  if (plan.target && plan.target.alive &&
      canAttackFrom(state.map, unit, unit.x, unit.y, plan.target)) {
    state.inspect = unit;
    state.forecast = forecastPanel(unit, plan.target);
    await sleep(480);
    if (token !== state.runToken) return;
    const events = resolveAttack(state.map, state.units, unit, plan.target, state.rng);
    await applyCombatEvents(unit, events, token);
    if (token !== state.runToken) return;
  } else {
    log(`${unit.name} holds its ground, watching.`);
  }
  await sleep(260);
  if (token !== state.runToken || state.screen !== 'battle') return;
  state.forecast = null;
  endActivation();
}

async function playerMoveTo(tile) {
  const unit = state.active;
  const path = pathTo(state.moveRange, tile.x, tile.y);
  if (!path.length) return;
  state.movedFrom = { x: unit.x, y: unit.y };
  state.phase = 'anim';
  refreshHighlights();
  await animatePath(unit, path, state.runToken);
  state.hasMoved = true;
  state.phase = 'player';
  state.mode = 'action';
  const foes = state.attackableFoes();
  state.hintTitle = `${unit.name} moved`;
  state.hint = foes.length
    ? `Foes in range: ${foes.map((f) => f.name).join(', ')}. Click one for the forecast, use ${unit.ability.name}, Undo, or Wait.`
    : `No foe in reach. Use ${unit.ability.name}, Undo the move, or Wait to end ${unit.name}'s activation.`;
  log(`${unit.name} moves to (${unit.x + 1},${unit.y + 1}).`);
  refreshHighlights();
}

async function confirmPending() {
  const pending = state.pending;
  if (!pending) return;
  const unit = state.active;
  state.pending = null; state.forecast = null;
  state.phase = 'anim';
  refreshHighlights();
  if (pending.kind === 'attack' || pending.kind === 'piercing') {
    if (pending.kind === 'piercing') { unit.cooldown = unit.ability.cooldown; sfx.ability(); }
    const events = resolveAttack(state.map, state.units, unit, pending.target, state.rng,
      { piercing: pending.kind === 'piercing' });
    await applyCombatEvents(unit, events, state.runToken);
  } else if (pending.kind === 'resin') {
    unit.cooldown = unit.ability.cooldown;
    addStatus(pending.target, 'rooted', 1);
    floater(pending.target, 'ROOTED', '#6b8e4e', true);
    log(`${unit.name} roots ${pending.target.name} in resin — it cannot move!`);
    sfx.ability();
    await sleep(500);
  } else if (pending.kind === 'mend') {
    unit.cooldown = unit.ability.cooldown;
    const healed = Math.min(8, pending.target.maxHp - pending.target.hp);
    pending.target.hp += healed;
    floater(pending.target, `+${healed}`, '#58b368', true);
    log(`${unit.name} mends ${pending.target.name} (+${healed} HP).`);
    sfx.heal();
    await sleep(500);
  }
  if (state.screen !== 'battle') return;
  endActivation();
}

function openForecast(kind, target) {
  const unit = state.active;
  state.pending = { kind, target };
  state.mode = 'forecast';
  if (kind === 'attack' || kind === 'piercing') {
    state.forecast = forecastPanel(unit, target, { confirm: true, piercing: kind === 'piercing' });
  } else if (kind === 'resin') {
    state.forecast = {
      title: `${unit.name} → ${target.name}: Rooting Resin`,
      lines: ['Target is Rooted: cannot move on its next activation.', 'No damage — but a rooted brute is a safe brute.'],
      confirmLabel: 'Hurl Resin ✦',
    };
  } else if (kind === 'mend') {
    const healed = Math.min(8, target.maxHp - target.hp);
    state.forecast = {
      title: `${unit.name} mends ${target.name}`,
      lines: [`Heal ${healed} HP (${target.hp} → ${target.hp + healed} of ${target.maxHp}).`, 'The banner steadies every nearby Warden.'],
      confirmLabel: 'Mend ✚',
    };
  }
  refreshHighlights();
}

function cancelPending() {
  state.pending = null; state.forecast = null;
  state.mode = state.hasMoved ? 'action' : 'move';
  refreshHighlights();
}

function useAbilityButton() {
  const unit = state.active;
  if (!unit || unit.cooldown > 0) return;
  const id = unit.ability.id;
  sfx.select();
  if (id === 'brace') {
    addStatus(unit, 'braced', 1);
    floater(unit, 'BRACED', '#e9a13b', true);
    log(`${unit.name} braces behind her spear (+3 DEF, sure counter).`);
    sfx.ability();
    endActivation();
  } else if (id === 'dash') {
    unit.cooldown = unit.ability.cooldown;
    state.hasMoved = false;
    state.mode = 'move';
    state.moveRange = movementRange(state.map, state.units, unit, 3);
    state.moveTiles = [...state.moveRange.values()].filter((n) => !n.blocked && !(n.x === unit.x && n.y === unit.y));
    state.hintTitle = 'Causeway Dash';
    state.hint = `${unit.name} darts on — click a blue tile for +3 movement, then act as usual.`;
    log(`${unit.name} dashes along the causeway!`);
    sfx.ability();
    refreshHud();
  } else {
    state.mode = 'ability';
    state.pending = null; state.forecast = null;
    state.hintTitle = unit.ability.name;
    state.hint = id === 'mend'
      ? 'Click an adjacent ally (or Alba herself) to mend.'
      : `Click a foe in range ${unit.range[0]}–${unit.range[1]} to target ${unit.ability.name}.`;
    refreshHighlights();
  }
}

function handleButton(id) {
  const unit = state.active;
  if (id === 'help') { state.helpOpen = true; return; }
  if (id === 'closehelp') { state.helpOpen = false; return; }
  if (id === 'mute') { state.muted = toggleMute(); return; }
  if (id === 'begin') { sfx.select(); beginBattle(); return; }
  if (id === 'nextmap') { state.runToken++; loadMap(state.mapIndex + 1); return; }
  if (id === 'restart') {
    state.runToken++;
    // Restore roster HP as it was entering this map is unknowable after a
    // loss; retry with the campaign roster healed to at least half.
    for (const wid of ROSTER_ORDER)
      state.rosterHp[wid] = Math.max(state.rosterHp[wid] || 0, Math.ceil(CLASSES[wid].hp / 2));
    loadMap(state.mapIndex);
    return;
  }
  if (id === 'newcampaign') { startCampaign(); return; }
  if (state.screen !== 'battle' || state.phase !== 'player' || !unit) return;
  if (id === 'confirm') { confirmPending(); return; }
  if (id === 'attack') {
    state.mode = 'attack'; state.pending = null; state.forecast = null;
    state.hintTitle = 'Choose a target';
    state.hint = `Red tiles are ${unit.name}'s attack range (${unit.range[0]}–${unit.range[1]}). Click a foe for the forecast.`;
    sfx.select(); refreshHighlights();
  } else if (id === 'ability') useAbilityButton();
  else if (id === 'undo' && state.hasMoved && state.movedFrom) {
    unit.x = state.movedFrom.x; unit.y = state.movedFrom.y;
    state.hasMoved = false; state.movedFrom = null; state.mode = 'move';
    state.hintTitle = `${unit.name}'s activation`;
    state.hint = 'Move undone. Click a blue tile to move somewhere else.';
    log(`${unit.name} steps back.`);
    sfx.select(); refreshHighlights();
  } else if (id === 'wait' || id === 'endturn') {
    log(`${unit.name} waits, watching the tide.`);
    endActivation();
  }
}

function handleTileClick(tile) {
  if (state.screen !== 'battle' || state.phase !== 'player') return;
  const unit = state.active;
  const clicked = unitAt(state.units, tile.x, tile.y);
  state.cursor = tile;
  if (clicked) state.inspect = clicked;

  if (state.mode === 'forecast' && state.pending) {
    if (clicked === state.pending.target) { confirmPending(); return; }
    cancelPending();
  }
  if (state.mode === 'ability') {
    const valid = state.abilityTiles.some((t) => t.x === tile.x && t.y === tile.y);
    if (valid && clicked) {
      const kind = unit.ability.id === 'mend' ? 'mend'
        : unit.ability.id === 'resin' ? 'resin' : 'piercing';
      openForecast(kind, clicked);
      return;
    }
    cancelPending();
    return;
  }
  // Clicking a foe in range opens the forecast from move/action/attack modes.
  if (clicked && clicked.side === 'foe' &&
      canAttackFrom(state.map, unit, unit.x, unit.y, clicked)) {
    sfx.select();
    openForecast('attack', clicked);
    return;
  }
  if (state.mode === 'move' && !state.hasMoved) {
    const node = state.moveRange && state.moveRange.get(key(tile.x, tile.y));
    if (node && !node.blocked && !(tile.x === unit.x && tile.y === unit.y)) { playerMoveTo(tile); return; }
  }
  if (clicked && clicked.side === 'warden' && clicked !== unit) {
    state.hintTitle = clicked.name;
    state.hint = clicked.acted
      ? `${clicked.name} has already acted this round. ${unit.name} is active — see the TURN ORDER strip.`
      : `${clicked.name} acts later this round. ${unit.name} is active now.`;
    refreshHud();
  }
}

function updateHover(tile) {
  state.cursor = tile;
  const hovered = unitAt(state.units, tile.x, tile.y);
  state.hoverUnit = hovered;
  if (hovered) state.inspect = hovered;
  else if (state.active) state.inspect = state.active;
  state.threatTiles = hovered && hovered.side === 'foe' && state.screen === 'battle'
    ? threatTiles(state.map, state.units, hovered) : [];
  state.pathPreview = [];
  if (state.phase === 'player' && state.mode === 'move' && state.moveRange &&
      state.moveRange.has(key(tile.x, tile.y))) {
    state.pathPreview = pathTo(state.moveRange, tile.x, tile.y);
  }
  // Hovering a foe in range previews the forecast (confirm needs a click).
  if (state.phase === 'player' && !state.pending && hovered && hovered.side === 'foe' &&
      state.active && canAttackFrom(state.map, state.active, state.active.x, state.active.y, hovered)) {
    state.forecast = forecastPanel(state.active, hovered);
  } else if (!state.pending && state.phase === 'player') {
    state.forecast = null;
  }
}

function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (ev.clientX - rect.left) * (LAYOUT.W / rect.width),
    py: (ev.clientY - rect.top) * (LAYOUT.H / rect.height),
  };
}
canvas.addEventListener('mousemove', (ev) => {
  const { px, py } = canvasPos(ev);
  const tile = tileAtPixel(px, py);
  if (tile) updateHover(tile);
});
canvas.addEventListener('click', (ev) => {
  const { px, py } = canvasPos(ev);
  const btn = [...state.buttons].reverse()
    .find((b) => b.enabled && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  if (btn) { handleButton(btn.id); return; }
  const tile = tileAtPixel(px, py);
  if (tile) handleTileClick(tile);
});

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'h') { state.helpOpen = !state.helpOpen; return; }
  if (k === 'm') { state.muted = toggleMute(); return; }
  if (state.helpOpen) { if (k === 'escape') state.helpOpen = false; return; }
  if (state.screen === 'intro' && (k === 'enter' || k === ' ')) { beginBattle(); return; }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    ev.preventDefault();
    const [dx, dy] = dirs[k];
    updateHover({
      x: Math.max(0, Math.min(9, state.cursor.x + dx)),
      y: Math.max(0, Math.min(7, state.cursor.y + dy)),
    });
  } else if (k === 'enter') {
    if (state.pending) confirmPending();
    else handleTileClick(state.cursor);
  } else if (k === 'escape') {
    if (state.pending || state.mode === 'ability' || state.mode === 'attack') cancelPending();
  } else if (k === 'tab') {
    ev.preventDefault();
    const wardens = aliveWardens();
    const i = wardens.indexOf(state.inspect);
    const next = wardens[(i + 1) % wardens.length];
    if (next) updateHover({ x: next.x, y: next.y });
  } else if (k === ' ') {
    ev.preventDefault();
    if (state.phase === 'player') handleButton('wait');
  }
});

function draw(now) {
  state.buttons = [];
  state.floaters = state.floaters.filter((f) => now - f.born < 1400);
  ctx.fillStyle = '#f3e5c3';
  ctx.fillRect(0, 0, LAYOUT.W, LAYOUT.H);
  drawBoard(ctx, state, now);
  drawTopBar(ctx, state);
  drawQueue(ctx, state);
  drawPanel(ctx, state);
  drawLegend(ctx, state);
  if (state.screen === 'intro') drawIntro(ctx, state);
  else if (state.screen !== 'battle') drawEndScreen(ctx, state);
  if (state.helpOpen) drawHelp(ctx, state);
  requestAnimationFrame(draw);
}

// Boot: normal campaign, or a deterministic staged screenshot state.
startCampaign();
const shotMatch = /[?&]shot=(\d)/.exec(location.search);
if (shotMatch) {
  stageShot(parseInt(shotMatch[1], 10), {
    state, startCampaign, loadMap, buildQueue, refreshHighlights, openForecast,
    forecastPanel, log, floater, addStatus,
  });
} else {
  state.screen = 'intro';
}
refreshHighlights();
requestAnimationFrame(draw);
