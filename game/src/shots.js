// Screenshot scenes (?shot=cover|move|wave|finale). Each one builds a real mid-battle
// state with the game's own rules — units placed, damage dealt, abilities resolved —
// then freezes it with overlays and previews showing, exactly as a player would see it.

import { createGame, living, tileAt, log, floater } from './state.js';
import { applyAbility } from './rules.js';

function place(g, cls, x, y, hp = null, nth = 0) {
  const u = g.units.filter((v) => v.cls === cls)[nth];
  if (!u) return null;
  u.x = x; u.y = y; u.drawX = x; u.drawY = y; u.placed = true;
  if (hp !== null) u.hp = hp;
  return u;
}

function prune(g) { g.units = g.units.filter((u) => u.side === 'player' || u.placed); }

function select(g, unit, mode, hover) {
  prune(g);
  g.selectedId = unit.id;
  g.mode = mode;
  g.hover = hover;
  g.cursor = hover;
  g.title = false;
}

export function setupShot(name) {
  if (name === 'move') {
    // Round 2 on Ford I: shallows flooded, Mara plotting a path across the planks.
    const g = createGame(0, 11);
    g.round = 2; g.score = 240; g.kills = 1;
    const mara = place(g, 'warden', 3, 2, 16);
    place(g, 'sparkwright', 2, 3, 14);
    place(g, 'tidecaller', 3, 5, 12);
    place(g, 'bulwark', 2, 4, 24);
    place(g, 'husk', 8, 3, 7, 0);
    place(g, 'husk', 9, 5, 12, 1);
    place(g, 'spitter', 9, 2, 10);
    g.units = g.units.filter((u) => !(u.cls === 'husk' && u.hp === 12 && u.x < 5));
    log(g, 'Round 2: shallows and reeds flood. Standing in them drags 3 HP.');
    log(g, 'Mara shoves Husk toward the water. SOAKED.');
    select(g, mara, 'move', { x: 6, y: 2 });
    return g;
  }
  if (name === 'wave') {
    // Ford III: Sella's wave has just swept two husks back; Mara's flare still glows.
    const g = createGame(2, 23);
    g.round = 4; g.score = 890; g.kills = 3;
    const mara = place(g, 'warden', 6, 3, 13);
    place(g, 'sparkwright', 4, 2, 11);
    const sella = place(g, 'tidecaller', 4, 4, 15);
    place(g, 'bulwark', 5, 5, 21);
    place(g, 'husk', 7, 4, 6, 0);
    place(g, 'husk', 8, 5, 9, 1);
    place(g, 'brute', 9, 3, 17);
    place(g, 'wraith', 8, 2, 8);
    place(g, 'spitter', 10, 6, 10);
    applyAbility(g, mara, 'flare', mara);
    mara.acted = false;
    floater(g, 7, 4, '−3', '#8ff0c8');
    floater(g, 8, 5, 'SOAKED', '#7ee0ff');
    log(g, 'Sella calls the wave — 2 swept back into the shallows.');
    select(g, sella, 'wave', { x: 7, y: 4 });
    return g;
  }
  if (name === 'finale') {
    // Ford I endgame: one brute left, Bram on overwatch, Mara lining up the kill.
    const g = createGame(0, 31);
    g.round = 6; g.score = 1240; g.kills = 4;
    const mara = place(g, 'warden', 7, 3, 9);
    place(g, 'sparkwright', 6, 2, 8);
    place(g, 'tidecaller', 6, 5, 11);
    const bram = place(g, 'bulwark', 8, 4, 14);
    bram.guarding = true;
    const brute = { id: 99, cls: 'brute', side: 'enemy', x: 9, y: 3, hp: 6, maxHp: 21, name: 'Brute', moved: false, acted: false, done: false, poison: 0, blind: 0, guarding: false, flash: 0, shake: 0, lunge: 0, lungeDir: [0, 0], drawX: 9, drawY: 3, placed: true };
    g.units = g.units.filter((u) => u.side === 'player');
    g.units.push(brute);
    log(g, 'Round 6: the causeway is flooding — only high stone stays dry.');
    log(g, 'Bram plants his shield — overwatch set.');
    log(g, 'One husk left. Finish it before the tide finishes everyone.');
    select(g, mara, 'attack', { x: 9, y: 3 });
    return g;
  }
  // cover: Ford II mid-battle — oil ablaze, Ivo chaining sparks into a wet brute.
  const g = createGame(1, 17);
  g.round = 3; g.score = 640; g.kills = 2;
  place(g, 'warden', 6, 4, 15);
  const ivo = place(g, 'sparkwright', 5, 3, 12);
  place(g, 'tidecaller', 3, 4, 13);
  place(g, 'bulwark', 6, 3, 23);
  place(g, 'husk', 8, 4, 5, 0);
  place(g, 'husk', 9, 6, 9, 1);
  const brute = place(g, 'brute', 8, 3, 16);
  place(g, 'wraith', 9, 3, 11);
  place(g, 'spitter', 9, 0, 7);
  tileAt(g, 4, 2).fire = 2;
  tileAt(g, 4, 3).fire = 2;
  g.beams.push({ x1: ivo.x, y1: ivo.y, x2: brute.x, y2: brute.y, t: 0.05, cls: 'sparkwright' });
  g.beams.push({ x1: brute.x, y1: brute.y, x2: 9, y2: 3, t: 0.05, cls: 'sparkwright' });
  floater(g, 8, 3, '−5', '#7ee0ff');
  floater(g, 9, 3, 'ARC −4', '#7ee0ff');
  floater(g, 8, 4, 'BLINDED', '#ffe9a8');
  log(g, 'The oil slick catches — fire on the causeway!');
  log(g, 'Ivo hits Drowned Brute for 5. The spark arcs through the water.');
  select(g, ivo, 'chain', { x: brute.x, y: brute.y });
  return g;
}
export { living };
