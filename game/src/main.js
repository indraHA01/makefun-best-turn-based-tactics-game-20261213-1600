// Emberline: The Drowning Ford — controller. Owns the turn loop, animation queue,
// enemy phase sequencing, previews and win/lose flow across the three fords.

import { CLASSES, MAPS, TIDE_FINAL_ROUND } from './config.js';
import { createGame, byId, living, unitAt, tileAt, log, manhattan } from './state.js';
import {
  reachable, pathTo, hasSight, inRangeBand, previewAttack, resolveAttack,
  applyAbility, abilityBand, SELF_ABILITIES, upkeep, checkEnd,
} from './rules.js';
import { planEnemyTurn, enemyOrder } from './ai.js';
import { draw, W, H } from './render.js';
import { attachInput } from './input.js';
import { sfx } from './audio.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
let g = createGame(0, Number(params.get('seed')) || 7);
g.title = true;
let queue = [];        // animation steps: {dur, update(t), done()}
let busy = false;
let campaignScore = 0;

function select(unit) {
  g.selectedId = unit ? unit.id : null;
  g.mode = unit && !unit.moved ? 'move' : 'attack';
  if (unit) { g.cursor = { x: unit.x, y: unit.y }; sfx.select(); }
}

function animateMove(unit, path, done) {
  if (!path || path.length < 2) { done && done(); return; }
  sfx.move();
  let step = 0;
  const advance = () => {
    if (step >= path.length - 1) { unit.drawX = unit.x; unit.drawY = unit.y; done && done(); return; }
    const from = path[step], to = path[++step];
    queue.push({
      dur: 0.13,
      update: (t) => { unit.drawX = from.x + (to.x - from.x) * t; unit.drawY = from.y + (to.y - from.y) * t; },
      done: advance,
    });
  };
  advance();
}

function afterAction(unit) {
  if (unit.moved && unit.acted) unit.done = true;
  const end = checkEnd(g);
  if (end) return finishMap(end);
  if (unit.done) {
    const next = living(g, 'player').find((u) => !u.done);
    select(next || null);
    if (!next) log(g, 'All wardens have acted — END TURN when ready.');
  } else {
    g.mode = unit.moved ? 'attack' : 'move';
  }
}

function finishMap(result) {
  if (result === 'won') {
    const tideBonus = Math.max(0, (TIDE_FINAL_ROUND - g.round)) * 50;
    g.score += 300 + tideBonus;
    campaignScore += g.score;
    if (g.mapIndex >= MAPS.length - 1) {
      g.over = 'campaign';
      g.overText = `All three fords lit. Campaign score ${campaignScore}. The ferrymen can rest.`;
      sfx.win();
    } else {
      g.over = 'won';
      g.overText = `${g.mapName} cleared in round ${g.round} (+${300 + tideBonus} with tide bonus). Wardens mend +6 crossing.`;
      sfx.win();
    }
  } else {
    g.over = 'lost';
    g.overText = result === 'drowned'
      ? 'Round 8 ended with husks still standing — the ford takes everyone.'
      : 'The last lantern gutters out over black water.';
    sfx.lose();
  }
}

function playerTile(tile) {
  if (g.over || g.phase !== 'player' || busy) return;
  g.title = false;
  g.cursor = tile;
  const clicked = unitAt(g, tile.x, tile.y);
  const sel = byId(g, g.selectedId);
  if (clicked && clicked.side === 'player' && g.mode !== 'mend') { select(clicked); return; }
  if (!sel || sel.done) { if (clicked) select(null); return; }

  if (g.mode === 'move' && !sel.moved) {
    const range = reachable(g, sel);
    const path = pathTo(range, tile.x, tile.y);
    if (path && path.length > 1) {
      sel.x = tile.x; sel.y = tile.y; sel.moved = true;
      busy = true;
      animateMove(sel, path, () => { busy = false; checkGuardTrigger(sel); afterAction(sel); });
    }
    return;
  }
  if (g.mode === 'attack' && clicked && clicked.side === 'enemy' && !sel.acted) {
    if (!inRangeBand(sel, clicked)) { log(g, `${clicked.name} is out of ${sel.name}'s range ${CLASSES[sel.cls].range.join('–')}.`); return; }
    if (!hasSight(g, sel, clicked)) { log(g, 'A broken pillar blocks the shot.'); return; }
    sel.acted = true;
    const r = resolveAttack(g, sel, clicked);
    r.hit ? sfx.hit() : sfx.miss();
    if (r.died) sfx.death();
    afterAction(sel);
    return;
  }
  if (!SELF_ABILITIES.has(g.mode) && g.mode !== 'move' && g.mode !== 'attack' && !sel.acted) {
    const band = abilityBand(g.mode);
    const target = g.mode === 'ignite' ? tile : clicked;
    if (!target) return;
    const dist = Math.abs(tile.x - sel.x) + Math.abs(tile.y - sel.y);
    if (dist < band[0] || dist > band[1]) { log(g, `That target is outside the ability's reach.`); return; }
    if (g.mode === 'ignite' && !tileAt(g, tile.x, tile.y).terrain.oil) { log(g, 'No oil slick there to ignite.'); return; }
    if (g.mode === 'mend' && (!clicked || clicked.side !== 'player')) return;
    if ((g.mode === 'shove' || g.mode === 'chain' || g.mode === 'wave') && (!clicked || clicked.side !== 'enemy')) return;
    applyAbility(g, sel, g.mode, target);
    ({ chain: sfx.spark, wave: sfx.wave, ignite: sfx.fire, mend: sfx.heal, shove: sfx.hit })[g.mode]?.();
    afterAction(sel);
  }
}

// Bram's overwatch: fires when an enemy ends a move beside him (checked in enemy phase).
function checkGuardTrigger(mover) {
  if (mover.side !== 'enemy') return;
  const bram = living(g, 'player').find((u) => u.cls === 'bulwark' && u.guarding);
  if (bram && manhattan(bram, mover) === 1) {
    bram.guarding = false;
    log(g, `Overwatch! Bram strikes ${mover.name} as it steps in.`);
    resolveAttack(g, bram, mover);
    sfx.hit();
  }
}

function endPlayerTurn() {
  if (g.phase !== 'player' || g.over || busy) return;
  g.phase = 'enemy';
  g.selectedId = null;
  g.banner = 'HUSK TURN'; g.bannerT = 1.1;
  const foes = enemyOrder(g);
  let i = 0;
  const nextFoe = () => {
    if (checkEnd(g)) return finishMap(checkEnd(g));
    if (i >= foes.length) return startPlayerRound();
    const foe = foes[i++];
    if (foe.hp <= 0) return nextFoe();
    const plan = planEnemyTurn(g, foe);
    const strike = () => {
      checkGuardTrigger(foe);
      if (foe.hp > 0 && plan.target && plan.target.hp > 0 && inRangeBand(foe, plan.target) && hasSight(g, foe, plan.target)) {
        const r = resolveAttack(g, foe, plan.target);
        r.hit ? sfx.hit() : sfx.miss();
        if (r.died) sfx.death();
      }
      queue.push({ dur: 0.42, update: () => {}, done: nextFoe });
    };
    if (plan.path) {
      const dest = plan.path[plan.path.length - 1];
      foe.x = dest.x; foe.y = dest.y;
      animateMove(foe, plan.path, strike);
    } else strike();
  };
  queue.push({ dur: 0.55, update: () => {}, done: nextFoe });
}

function startPlayerRound() {
  upkeep(g, 'enemy');
  if (checkEnd(g)) return finishMap(checkEnd(g));
  g.round++;
  if (g.round > TIDE_FINAL_ROUND) return finishMap('drowned');
  g.phase = 'player';
  for (const u of living(g, 'player')) { u.moved = false; u.acted = false; u.done = false; u.guarding = false; }
  for (const u of living(g, 'enemy')) if (u.blind > 0) u.blind--;
  upkeep(g, 'player');
  if (checkEnd(g)) return finishMap(checkEnd(g));
  if (g.round === 2) { g.banner = 'THE TIDE TAKES THE SHALLOWS'; sfx.tide(); log(g, 'Round 2: shallows and reeds flood. Standing in them drags 3 HP.'); }
  else if (g.round === 5) { g.banner = 'THE CAUSEWAY IS FLOODING'; sfx.tide(); log(g, 'Round 5: the causeway itself floods. High stone and shrines stay dry.'); }
  else g.banner = `ROUND ${g.round}`;
  g.bannerT = 1.4;
  select(living(g, 'player')[0] || null);
}

function restart(mapIndex = 0, carry = null) {
  const score = mapIndex === 0 ? 0 : campaignScore;
  if (mapIndex === 0) campaignScore = 0;
  g = createGame(mapIndex, 7 + mapIndex * 13, carry);
  g.score = mapIndex === 0 ? 0 : g.score;
  queue = []; busy = false;
  select(living(g, 'player')[0]);
  log(g, `Objective: disperse every husk before round ${TIDE_FINAL_ROUND} ends.`);
  return score;
}

function handleButton(id) {
  g.title = false;
  const sel = byId(g, g.selectedId);
  if (id.startsWith('mode:')) {
    const mode = id.slice(5);
    if (sel && SELF_ABILITIES.has(mode) && !sel.acted) {
      applyAbility(g, sel, mode, sel);
      ({ flare: sfx.flare, slam: sfx.hit, guard: sfx.select })[mode]?.();
      afterAction(sel);
    } else if (sel) { g.mode = mode; sfx.select(); }
  } else if (id === 'wait' && sel) { sel.moved = true; sel.acted = true; afterAction(sel); }
  else if (id === 'endturn') endPlayerTurn();
  else if (id === 'restart') restart(0);
  else if (id === 'nextmap') {
    const carry = {};
    for (const u of g.units) if (u.side === 'player') carry[u.cls] = Math.max(1, u.hp);
    restart(g.mapIndex + 1, carry);
  }
}

function handleKey(key) {
  g.title = false;
  if (key === 'm' || key === 'M') { log(g, sfx.toggleMute() ? 'Sound off.' : 'Sound on.'); return; }
  if (key === 'r' || key === 'R') { restart(0); return; }
  if (g.over) { if (key === 'Enter') handleButton(g.over === 'won' ? 'nextmap' : 'restart'); return; }
  if (key === 'Tab') {
    const wardens = living(g, 'player').filter((u) => !u.done);
    if (wardens.length) {
      const idx = wardens.findIndex((u) => u.id === g.selectedId);
      select(wardens[(idx + 1) % wardens.length]);
    }
  } else if (key === ' ') endPlayerTurn();
  else if (key === 'Enter') playerTile({ ...g.cursor });
  else if (key.startsWith('Arrow')) {
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[key];
    g.cursor.x = Math.max(0, Math.min(11, g.cursor.x + d[0]));
    g.cursor.y = Math.max(0, Math.min(7, g.cursor.y + d[1]));
    g.hover = { ...g.cursor };
  } else if (['1', '2', '3'].includes(key)) {
    const sel = byId(g, g.selectedId);
    if (!sel) return;
    if (key === '1') g.mode = 'move';
    else {
      const ab = CLASSES[sel.cls].abilities[Number(key) - 2];
      if (ab) handleButton(`mode:${ab.id}`);
    }
  }
}

// The preview box: exact hit/damage for attacks, tile facts for moves.
function currentPreview() {
  const sel = byId(g, g.selectedId);
  if (!sel || !g.hover || g.phase !== 'player') return null;
  const target = unitAt(g, g.hover.x, g.hover.y);
  if ((g.mode === 'attack' || g.mode === 'chain') && target && target.side === 'enemy') {
    const p = previewAttack(g, sel, target, g.mode === 'chain' ? 5 : null);
    return {
      title: `${sel.name} → ${target.name} (${CLASSES[target.cls].title}, HP ${target.hp})`,
      line: `${p.hit}% to hit · ${p.dmg} dmg · crit ${p.critChance}% for ${p.critDmg}${p.kills ? ' · KILLS' : ''}${g.mode === 'chain' ? ' · arcs to neighbours' : ''}`,
      reasons: p.reasons.join(' · '),
    };
  }
  if ((g.mode === 'wave' || g.mode === 'shove') && target && target.side === 'enemy') {
    return {
      title: `${sel.name} → ${target.name} (${CLASSES[target.cls].title}, HP ${target.hp})`,
      line: g.mode === 'wave' ? 'Wave: 3 dmg and shoved 2 tiles — into water if you aim well' : 'Shove: 2 dmg and pushed 2 tiles — deep water adds 6',
      reasons: 'positioning is the weapon: water, oil and fire finish what pushes start',
    };
  }
  if (g.mode === 'move') {
    const t = tileAt(g, g.hover.x, g.hover.y);
    const range = reachable(g, sel);
    const node = range.get(g.hover.y * 12 + g.hover.x);
    return {
      title: `${t.terrain.name}${target ? ` — ${target.name}, HP ${target.hp}` : ''}`,
      line: node ? `Move cost ${node.cost}/${CLASSES[sel.cls].move} — click to move` : 'Out of reach this turn',
      reasons: [t.terrain.cover && `cover −${t.terrain.cover}% to be hit`, t.terrain.high && 'high ground +10% to hit',
        t.terrain.oil && 'oil: sparks set it ablaze', t.terrain.shrine && 'shrine mends +3/round'].filter(Boolean).join(' · '),
    };
  }
  return null;
}

attachInput(canvas, {
  hover: (tile) => { g.hover = tile; if (tile) g.cursor = tile; },
  tile: playerTile,
  button: handleButton,
  key: handleKey,
});

if (params.get('shot')) {
  g = setupShot(params.get('shot'));
} else {
  select(living(g, 'player')[0]);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (queue.length) {
    const step = queue[0];
    step.t = (step.t || 0) + dt;
    step.update(Math.min(1, step.t / step.dur));
    if (step.t >= step.dur) { queue.shift(); step.done && step.done(); }
  }
  for (const u of g.units) {
    u.flash = Math.max(0, u.flash - dt * 3);
    u.shake = Math.max(0, u.shake - dt * 3);
    u.lunge = Math.max(0, u.lunge - dt * 2.4);
  }
  g.floaters = g.floaters.filter((f) => (f.t += dt) < 1.4);
  g.beams = g.beams.filter((b) => (b.t += dt) < 0.65);
  if (g.bannerT > 0) { g.bannerT -= dt; if (g.bannerT <= 0) g.banner = null; }
  draw(ctx, g, { preview: currentPreview() }, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
