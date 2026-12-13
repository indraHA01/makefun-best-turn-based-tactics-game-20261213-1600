// Game state: builds a ford from config, tracks units, tide, fire and the battle log.
// Pure data plus a seeded RNG, so a screenshot scene and a real game share one code path.

import { CLASSES, MAPS, PLAYER_ORDER, TERRAIN, COLS, ROWS } from './config.js';

let nextId = 1;

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeUnit(cls, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, side: c.side, x, y, hp: c.hp, maxHp: c.hp,
    name: c.name || c.title.split(' ').pop(), moved: false, acted: false, done: false,
    poison: 0, blind: 0, guarding: false, flash: 0, shake: 0, lunge: 0, lungeDir: [0, 0],
    drawX: x, drawY: y,
  };
}

export function createGame(mapIndex = 0, seed = 7, carryHp = null) {
  nextId = 1;
  const map = MAPS[mapIndex];
  const tiles = [];
  const units = [];
  let playerSlot = 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      let ch = map.rows[y][x];
      if (ch === 'P') {
        const cls = PLAYER_ORDER[playerSlot++];
        const u = makeUnit(cls, x, y);
        if (carryHp && carryHp[cls]) u.hp = Math.min(u.maxHp, carryHp[cls] + 6);
        units.push(u);
        ch = '.';
      } else if (map.enemies[ch]) {
        units.push(makeUnit(map.enemies[ch], x, y));
        ch = ch === 'w' ? '~' : '.';
      }
      tiles.push({ x, y, ch, terrain: TERRAIN[ch], fire: 0 });
    }
  }
  return {
    mapIndex, mapName: map.name, intro: map.intro, tiles, units,
    round: 1, phase: 'player', selectedId: null, mode: 'move', // move | attack | ability id
    cursor: { x: 1, y: 1 }, hover: null, rng: makeRng(seed), seed,
    log: [`${map.name}. ${map.intro}`], floaters: [], beams: [], score: 0,
    over: null, banner: null, bannerT: 0, kills: 0, shotsFired: 0, shotsHit: 0,
  };
}

export const tileAt = (g, x, y) =>
  x < 0 || y < 0 || x >= COLS || y >= ROWS ? null : g.tiles[y * COLS + x];

export const unitAt = (g, x, y) => g.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
export const byId = (g, id) => g.units.find((u) => u.id === id) || null;
export const living = (g, side) => g.units.filter((u) => u.hp > 0 && u.side === side);
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// The tide: round 2 takes the shallows, round 5 takes the causeway, round 8 ends the map.
export function floodLevel(round) {
  if (round >= 5) return 1;
  if (round >= 2) return 0;
  return -1;
}
export const isFlooded = (g, t) => t.terrain.height <= floodLevel(g.round) && t.ch !== '=';
export const isDeep = (t) => t.ch === '=';
export const isWet = (g, t) => t.terrain.wet || isFlooded(g, t);

// Lantern light: every living warden lights a diamond of radius 3. Husks hate it.
export function isLit(g, x, y) {
  return living(g, 'player').some((u) => Math.abs(u.x - x) + Math.abs(u.y - y) <= 3);
}

export function log(g, text) {
  g.log.push(text);
  if (g.log.length > 40) g.log.shift();
}

export function floater(g, x, y, text, color = '#fff') {
  g.floaters.push({ x, y, text, color, t: 0 });
}
