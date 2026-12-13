// Enemy AI: each husk plans one honest move — close in, prefer lit-avoiding and
// low-health targets, spitters keep their distance, the wraith hunts the wounded.
// Plans are returned as steps so the controller can animate them one at a time.

import { CLASSES } from './config.js';
import { living, manhattan, tileAt, isLit, isFlooded } from './state.js';
import { reachable, pathTo, hasSight, inRangeBand, previewAttack } from './rules.js';

function scoreShot(g, enemy, target, from) {
  const ghost = { ...enemy, x: from.x, y: from.y };
  if (!inRangeBand(ghost, target) || !hasSight(g, ghost, target)) return -Infinity;
  const p = previewAttack(g, ghost, target);
  let score = (p.hit / 100) * p.dmg;
  if (p.dmg >= target.hp) score += 40;               // finish the wounded
  score += (1 - target.hp / target.maxHp) * 6;       // focus fire
  if (target.cls === 'tidecaller' || target.cls === 'sparkwright') score += 2;
  return score;
}

export function planEnemyTurn(g, enemy) {
  const range = reachable(g, enemy);
  const targets = living(g, 'player');
  let best = null;
  for (const node of range.values()) {
    const t = tileAt(g, node.x, node.y);
    let tileScore = -node.cost * 0.05;
    if (isLit(g, node.x, node.y)) tileScore -= 1.5;          // husks shy from lantern light
    if (isFlooded(g, t)) tileScore -= 4;                     // and from the rising tide
    if (t.fire > 0) tileScore -= 8;
    if (t.terrain.cover) tileScore += 1;
    for (const target of targets) {
      const shot = scoreShot(g, enemy, target, node);
      if (shot === -Infinity) continue;
      const total = shot + tileScore;
      if (!best || total > best.total) best = { total, node, target };
    }
    // No shot from here: value closing the distance instead.
    const nearest = Math.min(...targets.map((u) => manhattan(node, u)));
    const approach = -nearest * 1.2 + tileScore;
    if (!best || approach > best.total) {
      if (!best || best.target == null || approach > best.total) {
        if (!best || approach > best.total) best = { total: approach, node, target: null };
      }
    }
  }
  if (!best) return { path: null, target: null };
  const path = pathTo(range, best.node.x, best.node.y);
  return { path: path && path.length > 1 ? path : null, target: best.target };
}

export const enemyOrder = (g) =>
  living(g, 'enemy').sort((a, b) => CLASSES[b.cls].move - CLASSES[a.cls].move || a.id - b.id);
