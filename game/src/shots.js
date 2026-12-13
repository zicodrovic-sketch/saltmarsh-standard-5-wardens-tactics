// Deterministic screenshot staging (?shot=1..4&seed=7). Each shot arranges a
// real mid-game state through the same state machine the player uses:
//  1 cover — move range + path preview + turn queue + attack forecast
//  2 alchemist splash attack range with forecast panel open
//  3 enemy phase: Brine Brute strike, damage numbers, status icons
//  4 campaign victory: roster + all 3 causeways held
import { pathTo, key } from './grid.js';

function place(state, name, x, y, hp) {
  const u = state.units.find((unit) => unit.name === name);
  if (u) { u.x = x; u.y = y; if (hp != null) u.hp = hp; }
  return u;
}
function setActive(state, unit, actedNames = []) {
  state.queueIdx = state.queue.indexOf(unit);
  state.active = unit;
  state.inspect = unit;
  for (const u of state.queue) u.acted = actedNames.includes(u.name);
  unit.acted = false;
  state.cursor = { x: unit.x, y: unit.y };
}

export function stageShot(n, api) {
  const { state, startCampaign, loadMap, buildQueue, refreshHighlights,
    openForecast, log, floater, addStatus } = api;
  startCampaign();

  if (n === 1) {
    loadMap(0);
    state.screen = 'battle'; state.phase = 'player'; state.round = 3;
    place(state, 'Fen', 5, 3, 17);
    place(state, 'Tova', 2, 2, 18);
    place(state, 'Maren', 2, 4, 24);
    place(state, 'Alba', 3, 5, 22);
    place(state, 'Brin', 1, 5, 19);
    const husks = state.units.filter((u) => u.enemyId === 'husk');
    const slingers = state.units.filter((u) => u.enemyId === 'slinger');
    Object.assign(husks[0], { x: 6, y: 3, hp: 9 });
    Object.assign(husks[1], { x: 7, y: 5, hp: 16 });
    Object.assign(husks[2], { x: 8, y: 4, hp: 12 });
    Object.assign(slingers[0], { x: 5, y: 2, hp: 13 });
    Object.assign(slingers[1], { x: 8, y: 6, hp: 10 });
    buildQueue();
    const tova = state.units.find((u) => u.name === 'Tova');
    setActive(state, tova, ['Fen']);
    state.mode = 'move'; state.hasMoved = false;
    log('Fen darts up the causeway and backstabs a Mire Husk for 11.');
    log('Round 3 — Tova takes aim from the reed bed.');
    refreshHighlights();
    // Path preview toward the shell bank + forecast vs the slinger in range.
    state.pathPreview = pathTo(state.moveRange, 4, 2);
    state.cursor = { x: 4, y: 2 };
    state.forecast = api.forecastPanel(tova, slingers[0]);
    state.hintTitle = "Tova's activation";
    state.hint = 'Blue tiles: move range. Dots: path preview. Click the Silt Slinger to confirm the shot.';
    void key;
  } else if (n === 2) {
    loadMap(0);
    state.screen = 'battle'; state.phase = 'player'; state.round = 4;
    place(state, 'Fen', 3, 2, 14);
    place(state, 'Tova', 1, 2, 15);
    place(state, 'Maren', 4, 4, 21);
    place(state, 'Alba', 3, 5, 22);
    place(state, 'Brin', 5, 4, 19);
    const husks = state.units.filter((u) => u.enemyId === 'husk');
    const slingers = state.units.filter((u) => u.enemyId === 'slinger');
    Object.assign(husks[0], { x: 6, y: 4, hp: 16 });
    Object.assign(husks[1], { x: 6, y: 3, hp: 13 });
    Object.assign(husks[2], { x: 7, y: 4, hp: 16 });
    Object.assign(slingers[0], { x: 8, y: 2, hp: 13 });
    Object.assign(slingers[1], { x: 9, y: 6, hp: 13 });
    buildQueue();
    const brin = state.units.find((u) => u.name === 'Brin');
    setActive(state, brin, ['Fen', 'Tova', 'Maren', 'Alba']);
    state.hasMoved = true;
    log('Maren braces on the stone road. The husks bunch up in the shallows…');
    log('Brin shakes a flask. Splash will soak the whole knot of them.');
    openForecast('attack', husks[0]); // sets attack tiles + splash tiles + panel
    state.hintTitle = 'Splash flask ready';
    state.hint = 'Red: flask range. Pale tiles: splash neighbours.';
  } else if (n === 3) {
    loadMap(1);
    state.screen = 'battle'; state.phase = 'enemy'; state.mode = 'enemy'; state.round = 5;
    place(state, 'Fen', 4, 3, 12);
    place(state, 'Tova', 2, 2, 18);
    place(state, 'Maren', 5, 4, 18);
    place(state, 'Alba', 4, 5, 20);
    place(state, 'Brin', 3, 5, 16);
    const brute = state.units.find((u) => u.enemyId === 'brute');
    Object.assign(brute, { x: 6, y: 4, hp: 27 });
    const husks = state.units.filter((u) => u.enemyId === 'husk');
    Object.assign(husks[0], { x: 7, y: 2, hp: 16 });
    Object.assign(husks[1], { x: 7, y: 6, hp: 8 });
    Object.assign(husks[2], { x: 6, y: 3, hp: 16 });
    const fen = state.units.find((u) => u.name === 'Fen');
    const maren = state.units.find((u) => u.name === 'Maren');
    addStatus(fen, 'soaked', 1);
    addStatus(maren, 'braced', 1);
    addStatus(husks[1], 'rooted', 1);
    buildQueue();
    setActive(state, brute, state.queue.filter((u) => u.speed > brute.speed).map((u) => u.name));
    state.inspect = brute;
    state.forecast = api.forecastPanel(brute, maren);
    state.hintTitle = 'Enemy phase';
    state.hint = 'The Brine Brute slams into braced Maren — her spear will answer.';
    log('Fen ends in shallow water — Soaked (-2 move).');
    log('Brin roots a Mire Husk in resin.');
    log('Brine Brute advances and strikes Maren!');
    maren.flashUntil = performance.now() + 60000;
    floater(maren, '-6', '#d64541', true);
    floater(brute, 'COUNTER -5', '#e9a13b');
    // Keep the staged numbers on screen until the shutter fires.
    for (const f of state.floaters) f.born += 60000;
    refreshHighlights();
  } else if (n === 4) {
    loadMap(2);
    state.round = 9;
    place(state, 'Fen', 6, 3, 14);
    place(state, 'Tova', 5, 2, 18);
    place(state, 'Maren', 7, 4, 19);
    place(state, 'Alba', 6, 5, 22);
    place(state, 'Brin', 5, 5, 11);
    for (const u of state.units) if (u.side === 'foe') { u.alive = false; u.hp = 0; }
    state.stats = { foesDown: 18, damageDealt: 214 };
    buildQueue();
    state.active = state.queue[0];
    state.screen = 'campaign-victory';
    state.phase = 'over';
    log('The last Brine Brute topples into the channel. The bell rings!');
    refreshHighlights();
  }
}
