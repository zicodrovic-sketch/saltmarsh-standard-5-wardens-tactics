// Saltmarsh Standard — static design data: terrain, classes, enemies, maps.
// Original bright tidal-causeway tactics: 5 Wardens, 3 causeways, 12 rounds.

export const BOARD_W = 10;
export const BOARD_H = 8;
export const ROUND_LIMIT = 12; // the tide bell: win before round 12 ends

// Terrain keyed by the character used in map rows.
// cost: movement points to enter (Infinity = impassable).
// cover: defense bonus + hit-chance penalty for attackers shooting into it.
export const TERRAIN = {
  '.': { id: 'stone',   name: 'Causeway Stone', cost: 1,        cover: 0, blurb: 'Firm old road. Normal movement.' },
  '~': { id: 'shallow', name: 'Shallow Water',  cost: 2,        cover: 0, blurb: 'Costs 2 move. Leaves you Soaked (-2 move).' },
  '#': { id: 'deep',    name: 'Deep Channel',   cost: Infinity, cover: 0, blurb: 'Impassable. The tide owns it.' },
  'r': { id: 'reeds',   name: 'Reed Bed',       cost: 1,        cover: 2, blurb: 'Cover: +2 DEF, attackers -15% hit.' },
  'S': { id: 'shrine',  name: 'Tide Shrine',    cost: 1,        cover: 0, blurb: 'Heals 4 HP at the start of your activation.' },
  '^': { id: 'shell',   name: 'Shell Bank',     cost: 1,        cover: 0, blurb: 'High ground: ranged units +1 range, +2 damage.' },
};
export const TERRAIN_ORDER = ['.', '~', '#', 'r', 'S', '^'];

// The five Wardens of the Saltmarsh Standard. range = [min, max] Manhattan.
export const CLASSES = {
  spear: {
    id: 'spear', name: 'Maren', title: 'Spear Warden', glyph: 'S',
    hp: 27, atk: 9, def: 5, move: 4, speed: 6, range: [1, 1], hit: 90,
    color: '#2e7d6b', trim: '#ffd166',
    ability: { id: 'brace', name: 'Brace', cooldown: 0,
      text: 'Plant the spear: +3 DEF and a guaranteed counter until next activation.' },
    passive: 'Counters every melee attacker in reach.',
  },
  longbow: {
    id: 'longbow', name: 'Tova', title: 'Longbow', glyph: 'L',
    hp: 18, atk: 8, def: 3, move: 4, speed: 7, range: [2, 3], hit: 88,
    color: '#c96f2e', trim: '#fff3d6',
    ability: { id: 'piercing', name: 'Piercing Shot', cooldown: 2,
      text: 'A shot that ignores cover and deals +3 damage.' },
    passive: 'Cannot attack adjacent foes. Shell banks extend her reach.',
  },
  alchemist: {
    id: 'alchemist', name: 'Brin', title: 'Alchemist', glyph: 'A',
    hp: 19, atk: 7, def: 3, move: 4, speed: 5, range: [1, 2], hit: 92,
    color: '#7b5ea7', trim: '#a8e6cf',
    ability: { id: 'resin', name: 'Rooting Resin', cooldown: 2,
      text: 'Hurl resin at range 1-2: target is Rooted (cannot move) for 1 round.' },
    passive: 'Flasks splash: foes beside the target take half damage and get Soaked.',
  },
  scout: {
    id: 'scout', name: 'Fen', title: 'Scout', glyph: 'F',
    hp: 20, atk: 8, def: 3, move: 6, speed: 9, range: [1, 1], hit: 94,
    color: '#3a86c8', trim: '#eaf6ff',
    ability: { id: 'dash', name: 'Causeway Dash', cooldown: 2,
      text: 'Gain +3 movement this activation, even after moving.' },
    passive: 'Backstab: +4 damage when the target is flanked by another Warden.',
  },
  standard: {
    id: 'standard', name: 'Alba', title: 'Standard-Bearer', glyph: 'B',
    hp: 22, atk: 6, def: 4, move: 4, speed: 6, range: [1, 1], hit: 88,
    color: '#c8452c', trim: '#ffe9a8',
    ability: { id: 'mend', name: 'Mend', cooldown: 1,
      text: 'Heal an adjacent ally (or herself) for 8 HP.' },
    passive: 'Banner aura: adjacent Wardens gain +1 ATK.',
  },
};
export const ROSTER_ORDER = ['scout', 'longbow', 'spear', 'standard', 'alchemist'];

// The things that come up with the tide.
export const ENEMIES = {
  husk: {
    id: 'husk', name: 'Mire Husk', glyph: 'H',
    hp: 16, atk: 7, def: 2, move: 4, speed: 5, range: [1, 1], hit: 85,
    color: '#5d6b3a', trim: '#cfe08a',
    text: 'A drowned scarecrow of reed and silt. Walks straight at you.',
  },
  slinger: {
    id: 'slinger', name: 'Silt Slinger', glyph: 'G',
    hp: 13, atk: 6, def: 2, move: 4, speed: 6, range: [2, 3], hit: 86,
    color: '#8a6d3b', trim: '#f2d492',
    text: 'Hurls baked silt pellets from the reed beds.',
  },
  brute: {
    id: 'brute', name: 'Brine Brute', glyph: 'X',
    hp: 34, atk: 11, def: 5, move: 3, speed: 3, range: [1, 1], hit: 82,
    color: '#4a4e69', trim: '#9ad1d4',
    text: 'A walking salt-crusted anchor. Slow, and it hits like the tide.',
  },
};

// Three causeways. Rows are BOARD_H strings of BOARD_W terrain characters.
// wardens / foes: [classOrEnemyId, x, y] starting tiles.
export const MAPS = [
  {
    id: 'gull-causeway', name: 'Map 1 — Gull Causeway',
    objective: 'Defeat the tide-foes before the bell (round 12).',
    intro: 'The first causeway out of the marsh village. Husks are already ' +
      'wading in from the channels — hold the stone road and drive them back.',
    rows: [
      '....~~....',
      '.rr.~~..r.',
      '.rr....^^.',
      '...##.....',
      '..S##..~~.',
      '....~~.~~.',
      '.^^.~~..r.',
      '....~~....',
    ],
    wardens: [['scout', 1, 3], ['longbow', 0, 2], ['spear', 1, 4], ['standard', 0, 4], ['alchemist', 0, 5]],
    foes: [['husk', 8, 2], ['husk', 8, 5], ['slinger', 9, 3], ['husk', 7, 4], ['slinger', 9, 6]],
  },
  {
    id: 'reedmarket-crossing', name: 'Map 2 — Reedmarket Crossing',
    objective: 'Defeat the tide-foes before the bell (round 12).',
    intro: 'The old reedmarket stalls stand empty and a Brine Brute has ' +
      'claimed the shrine crossing. Use the reed beds — and mind the slingers.',
    rows: [
      '..r..##.r.',
      '.rr..##...',
      '....~~.^^.',
      '.^^.~~....',
      '....S...r.',
      '.r..~~.rr.',
      '....~~....',
      '..^^.##.r.',
    ],
    wardens: [['scout', 1, 4], ['longbow', 0, 3], ['spear', 2, 4], ['standard', 0, 5], ['alchemist', 1, 5]],
    foes: [['husk', 8, 1], ['slinger', 9, 2], ['brute', 7, 4], ['husk', 8, 6], ['slinger', 9, 5], ['husk', 6, 3]],
  },
  {
    id: 'bellwater-ford', name: 'Map 3 — Bellwater Ford',
    objective: 'Defeat the tide-foes before the bell (round 12).',
    intro: 'The bellwater ford, where the tide bell hangs. Two brutes guard ' +
      'the far bank. Ring the bell with a victory, Wardens.',
    rows: [
      '.r..~~..r.',
      '....~~.^^.',
      '.^^.##....',
      '....##.r..',
      '..r.S...~~',
      '....~~....',
      '.r..~~.^^.',
      '....~~..r.',
    ],
    wardens: [['scout', 1, 3], ['longbow', 0, 2], ['spear', 1, 4], ['standard', 0, 4], ['alchemist', 0, 6]],
    foes: [['brute', 8, 3], ['husk', 7, 1], ['slinger', 9, 2], ['husk', 7, 5], ['slinger', 9, 6], ['brute', 8, 5], ['husk', 6, 4]],
  },
];

export const STATUS_INFO = {
  soaked: { name: 'Soaked', glyph: '~', text: '-2 movement next activation.' },
  rooted: { name: 'Rooted', glyph: 'R', text: 'Cannot move this activation.' },
  braced: { name: 'Braced', glyph: '+', text: '+3 DEF, guaranteed counter.' },
};
