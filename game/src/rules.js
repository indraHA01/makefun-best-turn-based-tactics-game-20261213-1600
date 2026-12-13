// Rules: movement ranges, line of sight, damage previews with reasons, and every action
// a unit can take. The preview the player reads is computed by the same code that resolves
// the shot, so the numbers on screen are never a lie.

import { CLASSES, COLS, ROWS } from './config.js';
import { tileAt, unitAt, living, manhattan, isFlooded, isDeep, isWet, isLit, log, floater } from './state.js';

export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Breadth-first movement range honouring terrain cost, flood, bodies and the wraith's drift.
export function reachable(g, unit) {
  const cls = CLASSES[unit.cls];
  const best = new Map([[unit.y * COLS + unit.x, { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const queue = [best.get(unit.y * COLS + unit.x)];
  while (queue.length) {
    const cur = queue.shift();
    for (const [dx, dy] of DIRS) {
      const x = cur.x + dx, y = cur.y + dy;
      const t = tileAt(g, x, y);
      if (!t) continue;
      let cost = t.terrain.cost;
      if (unit.cls === 'wraith') cost = 1;
      if (isFlooded(g, t) && unit.cls !== 'wraith') cost = Math.max(cost, 2);
      if (!isFinite(cost)) continue;
      const occupant = unitAt(g, x, y);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass through foes
      const total = cur.cost + cost;
      if (total > cls.move) continue;
      const key = y * COLS + x;
      if (!best.has(key) || best.get(key).cost > total) {
        const node = { x, y, cost: total, from: cur };
        best.set(key, node);
        queue.push(node);
      }
    }
  }
  for (const [key, node] of best) {
    if (unitAt(g, node.x, node.y) && !(node.x === unit.x && node.y === unit.y)) best.delete(key);
  }
  return best;
}

export function pathTo(range, x, y) {
  let node = range.get(y * COLS + x);
  if (!node) return null;
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.from; }
  return path;
}

// Pillars block sight; everything else is low enough to shoot over.
export function hasSight(g, a, b) {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
    const y = Math.round(a.y + ((b.y - a.y) * i) / steps);
    if ((x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
    const t = tileAt(g, x, y);
    if (t && t.terrain.blocksSight) return false;
  }
  return true;
}

export function inRangeBand(unit, target, band = CLASSES[unit.cls].range) {
  const d = manhattan(unit, target);
  return d >= band[0] && d <= band[1];
}

// Flanking: an ally standing on the far side of the target opens it up.
export function isFlanked(g, attacker, target) {
  const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
  const beyond = unitAt(g, target.x + dx, target.y + dy);
  return !!(beyond && beyond.side === attacker.side && beyond.id !== attacker.id);
}

// The full preview: hit chance with every modifier named, damage, crit and kill check.
export function previewAttack(g, attacker, target, dmgOverride = null) {
  const cls = CLASSES[attacker.cls];
  const reasons = [];
  let hit = 85;
  const tTile = tileAt(g, target.x, target.y);
  const aTile = tileAt(g, attacker.x, attacker.y);
  if (tTile.terrain.cover) { hit -= tTile.terrain.cover; reasons.push(`reeds cover −${tTile.terrain.cover}%`); }
  if (aTile.terrain.high && !tTile.terrain.high) { hit += 10; reasons.push('high stone +10%'); }
  if (attacker.side === 'player' && isLit(g, target.x, target.y)) { hit += 15; reasons.push('lantern light +15%'); }
  if (attacker.side === 'enemy' && isLit(g, attacker.x, attacker.y)) { hit -= 15; reasons.push('dazzled by lanterns −15%'); }
  if (attacker.blind > 0) { hit -= 35; reasons.push('blinded −35%'); }
  if (isWet(g, tTile) && attacker.cls === 'sparkwright') reasons.push('wet target: chain conducts');
  const flanked = isFlanked(g, attacker, target);
  if (flanked) reasons.push('flanked: crits bite');
  hit = Math.max(5, Math.min(100, hit));
  let dmg = dmgOverride ?? cls.dmg;
  if (target.side === 'player' && living(g, 'player').some(
    (u) => u.cls === 'bulwark' && u.id !== target.id && manhattan(u, target) === 1)) {
    dmg = Math.max(1, dmg - 3);
    reasons.push("Bram's guard −3 dmg");
  }
  return { hit, dmg, critDmg: Math.ceil(dmg * 1.5), critChance: flanked ? 35 : 10, reasons, kills: dmg >= target.hp };
}

export function dealDamage(g, target, amount, source, color = '#ffdf8a') {
  target.hp -= amount;
  target.flash = 1; target.shake = 1;
  floater(g, target.x, target.y, `−${amount}`, color);
  if (target.hp <= 0) {
    target.hp = 0;
    floater(g, target.x, target.y - 0.4, target.side === 'enemy' ? 'DISPERSED' : 'DOWN', '#ffffff');
    log(g, `${target.name} ${target.side === 'enemy' ? 'comes apart like wet ash' : 'falls — the lantern gutters'}.`);
    if (target.side === 'enemy') { g.kills++; g.score += 100; }
  }
  return target.hp <= 0;
}

// Shove a unit in a direction; deep water and fire punish the landing, walls stop it short.
export function pushUnit(g, target, dx, dy, distance) {
  let moved = 0;
  for (let i = 0; i < distance; i++) {
    const nx = target.x + dx, ny = target.y + dy;
    const t = tileAt(g, nx, ny);
    if (!t || unitAt(g, nx, ny) || t.terrain.blocksSight) {
      dealDamage(g, target, 2, 'slam', '#ffb347');
      log(g, `${target.name} slams into ${t ? 'an obstacle' : 'the ford edge'} (+2).`);
      break;
    }
    target.x = nx; target.y = ny; moved++;
    if (isDeep(t)) {
      log(g, `${target.name} goes into deep water!`);
      dealDamage(g, target, 6, 'drown', '#7ee0ff');
      break;
    }
  }
  const t = tileAt(g, target.x, target.y);
  if (moved && t && t.fire > 0) dealDamage(g, target, 4, 'fire', '#ff8a5c');
  if (moved && t && isFlooded(g, t)) floater(g, target.x, target.y, 'SOAKED', '#7ee0ff');
  return moved;
}

// Resolve one attack roll. Returns a report the UI turns into beams, sounds and log lines.
export function resolveAttack(g, attacker, target, dmgOverride = null) {
  const p = previewAttack(g, attacker, target, dmgOverride);
  attacker.lunge = 1;
  attacker.lungeDir = [Math.sign(target.x - attacker.x), Math.sign(target.y - attacker.y)];
  g.beams.push({ x1: attacker.x, y1: attacker.y, x2: target.x, y2: target.y, t: 0, cls: attacker.cls });
  if (attacker.side === 'player') g.shotsFired++;
  const roll = g.rng() * 100;
  if (roll > p.hit) {
    const why = p.reasons.find((r) => r.includes('−')) || 'the ford mist';
    floater(g, target.x, target.y, 'MISS', '#c9d4e8');
    log(g, `${attacker.name} misses ${target.name} — ${why}. (${p.hit}% to hit)`);
    return { hit: false, preview: p };
  }
  const crit = g.rng() * 100 < p.critChance;
  const dmg = crit ? p.critDmg : p.dmg;
  if (attacker.side === 'player') { g.shotsHit++; g.score += dmg * 2 + (crit ? 25 : 0); }
  log(g, `${attacker.name} hits ${target.name} for ${dmg}${crit ? ' — CRITICAL, the flank paid off' : ''}.`);
  const died = dealDamage(g, target, dmg, attacker.cls);
  if (!died && attacker.cls === 'spitter') { target.poison = 2; floater(g, target.x, target.y, 'POISONED', '#a8e063'); }
  if (!died && attacker.cls === 'wraith') attacker.hp = Math.min(attacker.maxHp, attacker.hp + 2);
  if (!died && attacker.cls === 'brute') {
    pushUnit(g, target, Math.sign(target.x - attacker.x) || 1, Math.sign(target.y - attacker.y), 1);
  }
  // Sparks and flares set oil alight under the target.
  const tTile = tileAt(g, target.x, target.y);
  if (tTile.terrain.oil && (attacker.cls === 'sparkwright')) igniteTile(g, tTile);
  return { hit: true, crit, dmg, died, preview: p };
}

export function igniteTile(g, t) {
  if (t.fire > 0) return;
  t.fire = 2;
  log(g, 'The oil slick catches — fire on the causeway!');
  const u = unitAt(g, t.x, t.y);
  if (u) dealDamage(g, u, 5, 'fire', '#ff8a5c');
  for (const [dx, dy] of DIRS) {
    const n = tileAt(g, t.x + dx, t.y + dy);
    if (n && n.terrain.oil && n.fire === 0 && g.rng() < 0.7) igniteTile(g, n);
  }
}

// Ability targeting bands, shared by input, AI-free preview and the screenshot scenes.
export function abilityBand(id) {
  return { shove: [1, 1], flare: [0, 0], chain: [1, 3], ignite: [0, 3], wave: [1, 3], mend: [0, 3], slam: [0, 0], guard: [0, 0] }[id] || [1, 1];
}
export const SELF_ABILITIES = new Set(['flare', 'slam', 'guard']);

export function applyAbility(g, unit, abilityId, target) {
  unit.acted = true;
  if (abilityId === 'shove') {
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    log(g, `Mara shoves ${target.name} toward the water.`);
    dealDamage(g, target, 2, 'shove', '#ffb347');
    if (target.hp > 0) pushUnit(g, target, dx, dy, 2);
  } else if (abilityId === 'flare') {
    let n = 0;
    for (const e of living(g, 'enemy')) if (manhattan(unit, e) <= 2) { e.blind = 1; n++; floater(g, e.x, e.y, 'BLINDED', '#ffe9a8'); }
    g.beams.push({ x1: unit.x, y1: unit.y, x2: unit.x, y2: unit.y, t: 0, cls: 'flare', radius: 2 });
    log(g, `Lantern Flare! ${n} husk${n === 1 ? '' : 's'} blinded for a round.`);
    g.score += n * 15;
  } else if (abilityId === 'chain') {
    const first = resolveAttack(g, unit, target, 5);
    const wet = isWet(g, tileAt(g, target.x, target.y));
    const radius = wet ? 2 : 1;
    for (const e of living(g, 'enemy')) {
      if (e.id === target.id || manhattan(target, e) > radius) continue;
      g.beams.push({ x1: target.x, y1: target.y, x2: e.x, y2: e.y, t: 0, cls: 'sparkwright' });
      log(g, `The spark arcs to ${e.name}${wet ? ' through the water' : ''}.`);
      dealDamage(g, e, wet ? 4 : 3, 'chain', '#7ee0ff');
    }
    return first;
  } else if (abilityId === 'ignite') {
    igniteTile(g, tileAt(g, target.x, target.y));
  } else if (abilityId === 'wave') {
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    const victims = living(g, 'enemy').filter((e) => {
      const along = dx !== 0 ? (e.y === unit.y && Math.sign(e.x - unit.x) === dx) : (e.x === unit.x && Math.sign(e.y - unit.y) === dy);
      return along && manhattan(unit, e) <= 3;
    });
    g.beams.push({ x1: unit.x, y1: unit.y, x2: unit.x + dx * 3, y2: unit.y + dy * 3, t: 0, cls: 'tidecaller' });
    log(g, `Sella calls the wave — ${victims.length} swept back.`);
    for (const v of victims) { dealDamage(g, v, 3, 'wave', '#8ff0c8'); if (v.hp > 0) pushUnit(g, v, dx, dy, 2); }
  } else if (abilityId === 'mend') {
    target.hp = Math.min(target.maxHp, target.hp + 7);
    target.poison = 0;
    floater(g, target.x, target.y, '+7', '#8ff0c8');
    log(g, `Sella mends ${target.name} (+7, poison cleansed).`);
  } else if (abilityId === 'slam') {
    let n = 0;
    for (const e of living(g, 'enemy')) {
      if (manhattan(unit, e) !== 1) continue;
      n++;
      dealDamage(g, e, 4, 'slam', '#ffd97e');
      if (e.hp > 0) pushUnit(g, e, Math.sign(e.x - unit.x), Math.sign(e.y - unit.y), 1);
    }
    log(g, `Gate Slam! ${n} husk${n === 1 ? '' : 's'} hurled back.`);
  } else if (abilityId === 'guard') {
    unit.guarding = true;
    floater(g, unit.x, unit.y, 'OVERWATCH', '#ffd97e');
    log(g, 'Bram plants his shield — the first husk to step beside him eats steel.');
  }
  return { hit: true };
}

// Start-of-round upkeep: poison, fire, shrine mending, and the tide collecting its due.
export function upkeep(g, side) {
  for (const u of living(g, side)) {
    if (u.poison > 0) { u.poison--; log(g, `Brine poison burns ${u.name}.`); dealDamage(g, u, 2, 'poison', '#a8e063'); }
    const t = tileAt(g, u.x, u.y);
    if (u.hp > 0 && t.fire > 0) dealDamage(g, u, 4, 'fire', '#ff8a5c');
    if (u.hp > 0 && isFlooded(g, t) && u.cls !== 'wraith') {
      log(g, `The tide drags at ${u.name} in the flooded tile.`);
      dealDamage(g, u, 3, 'tide', '#7ee0ff');
    }
    if (u.hp > 0 && t.terrain.shrine && u.side === 'player') {
      u.hp = Math.min(u.maxHp, u.hp + 3);
      floater(g, u.x, u.y, 'SHRINE +3', '#ffe9a8');
    }
  }
  for (const t of g.tiles) if (t.fire > 0) t.fire--;
}

export function checkEnd(g) {
  if (living(g, 'enemy').length === 0) return 'won';
  if (living(g, 'player').length === 0) return 'lost';
  return null;
}
export { COLS, ROWS };
