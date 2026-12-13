// Emberline: The Drowning Ford — static data: unit classes, terrain, and the three ford maps.
// Every name, class and map here is original to this game.

export const COLS = 12;
export const ROWS = 8;
export const TIDE_FINAL_ROUND = 8; // when round 8 ends the ford is fully under water

// Terrain keyed by the map characters below. height decides when the tide takes a tile:
// height 0 floods from round 2, height 1 from round 5, height 2 never floods.
export const TERRAIN = {
  '.': { name: 'Causeway stone', height: 1, cost: 1, cover: 0 },
  '^': { name: 'High stone', height: 2, cost: 1, cover: 0, high: true },
  '~': { name: 'Shallows', height: 0, cost: 2, cover: 0, wet: true },
  '=': { name: 'Deep water', height: -1, cost: Infinity, cover: 0, wet: true },
  'r': { name: 'Reeds', height: 0, cost: 1, cover: 20 },
  'o': { name: 'Oil slick', height: 1, cost: 1, cover: 0, oil: true },
  's': { name: 'Lantern shrine', height: 2, cost: 1, cover: 0, shrine: true },
  '#': { name: 'Broken pillar', height: 2, cost: Infinity, cover: 0, blocksSight: true },
  'b': { name: 'Plank bridge', height: 1, cost: 1, cover: 0 },
};

export const CLASSES = {
  warden: {
    side: 'player', title: 'Lantern Warden', name: 'Mara', hp: 21, move: 4, dmg: 7,
    range: [1, 2], color: '#ffb347', dark: '#8a4b12', weapon: 'spear',
    blurb: 'Spear reach 2. Shoves husks into the tide.',
    abilities: [
      { id: 'shove', name: 'Shove', key: '2', desc: 'Push an adjacent enemy 2 tiles. Into water or oil hurts.' },
      { id: 'flare', name: 'Lantern Flare', key: '3', desc: 'Blind every enemy within 2 tiles (-35% to hit, 1 round).' },
    ],
  },
  sparkwright: {
    side: 'player', title: 'Sparkwright', name: 'Ivo', hp: 16, move: 4, dmg: 5,
    range: [2, 3], color: '#7ee0ff', dark: '#14586e', weapon: 'coil',
    blurb: 'Coil arcs 2-3 tiles. Wet husks conduct the chain.',
    abilities: [
      { id: 'chain', name: 'Chain Spark', key: '2', desc: 'Zap a target; arcs to nearby enemies, harder through water.' },
      { id: 'ignite', name: 'Ignite Oil', key: '3', desc: 'Set an oil slick within 3 tiles ablaze (5 dmg, burns 2 rounds).' },
    ],
  },
  tidecaller: {
    side: 'player', title: 'Tidecaller', name: 'Sella', hp: 17, move: 5, dmg: 5,
    range: [1, 3], color: '#8ff0c8', dark: '#14604a', weapon: 'staff',
    blurb: 'Calls the ford itself. Pushes lines, mends wardens.',
    abilities: [
      { id: 'wave', name: 'Wave Push', key: '2', desc: 'A wave shoves every enemy in a line 2 tiles away.' },
      { id: 'mend', name: 'Mend', key: '3', desc: 'Heal an ally within 3 tiles for 7. Cleanses poison.' },
    ],
  },
  bulwark: {
    side: 'player', title: 'Bulwark', name: 'Bram', hp: 29, move: 3, dmg: 8,
    range: [1, 1], color: '#ffd97e', dark: '#7a5a10', weapon: 'shield',
    blurb: 'A walking gate. Allies beside him take 3 less damage.',
    abilities: [
      { id: 'slam', name: 'Gate Slam', key: '2', desc: 'Hit every adjacent enemy for 4 and shove them back 1.' },
      { id: 'guard', name: 'Hold the Line', key: '3', desc: 'Overwatch: strike the first enemy that moves beside Bram.' },
    ],
  },
  husk: {
    side: 'enemy', title: 'Ashen Husk', hp: 11, move: 4, dmg: 4, range: [1, 1],
    color: '#c9c2b8', dark: '#4a443c', weapon: 'claw', blurb: 'It remembers being a ferryman. It claws anyway.',
  },
  spitter: {
    side: 'enemy', title: 'Brine Spitter', hp: 10, move: 3, dmg: 3, range: [2, 3],
    color: '#a8e063', dark: '#3d5c1a', weapon: 'spit', blurb: 'Spits brine that poisons for 2 rounds.',
  },
  brute: {
    side: 'enemy', title: 'Drowned Brute', hp: 21, move: 3, dmg: 7, range: [1, 1],
    color: '#e08a7e', dark: '#6e2a20', weapon: 'fist', blurb: 'Slow, huge, and its blows shove you toward deep water.',
  },
  wraith: {
    side: 'enemy', title: 'Ford Wraith', hp: 11, move: 6, dmg: 4, range: [1, 1],
    color: '#c8a8ff', dark: '#4a2a7a', weapon: 'drain', blurb: 'Drifts over water and stone alike. Drains 2 life per hit.',
  },
};

// Three fords, west (wardens) to east (husks). P = warden start order, letters = enemy class.
export const MAPS = [
  {
    name: 'Ford I — The Low Causeway',
    intro: 'Cross before the tide does. Shove husks into the shallows.',
    rows: [
      '....~~r.....',
      '.P..~~..h...',
      '.P.^bb...s..',
      '....bb.o.h..',
      '.P..~~..t...',
      '.P.r~~...h..',
      '....~~.^....',
      '..^..~~.....',
    ],
    enemies: { h: 'husk', t: 'spitter' },
  },
  {
    name: 'Ford II — Oil and Reeds',
    intro: 'The ferrymen stored lamp oil here. Ivo has ideas.',
    rows: [
      '..r..==..t..',
      '.P...==.h...',
      '.P.^oo==..B.',
      '....oo.bb...',
      '.P..r=.bb.h.',
      '.P...==..w..',
      '..s..==.h...',
      '....r==.....',
    ],
    enemies: { h: 'husk', t: 'spitter', B: 'brute', w: 'wraith' },
  },
  {
    name: 'Ford III — The Sunken Gate',
    intro: 'Hold the gate shrine. The tide takes the low road first.',
    rows: [
      '...~~#...t..',
      '.P.~~..h....',
      '.P.^bb.o.B..',
      '....bsb.....',
      '.P..bb..w...',
      '.P.~~.o..h..',
      '...~~#...t..',
      '..^..~~.....',
    ],
    enemies: { h: 'husk', t: 'spitter', B: 'brute', w: 'wraith' },
  },
];

export const PLAYER_ORDER = ['warden', 'sparkwright', 'tidecaller', 'bulwark'];
