// Rendering: the whole ford on one 1280x480 canvas — board left, command panel right,
// turn-order strip on top. Units are drawn as distinct silhouettes (spear, coil, staff,
// shield, claw, spitter, brute, wraith) so classes read at a glance, even shrunk.

import { CLASSES, COLS, ROWS, TIDE_FINAL_ROUND } from './config.js';
import { tileAt, unitAt, living, manhattan, isFlooded, isDeep, isLit, byId } from './state.js';
import { reachable, inRangeBand, abilityBand, SELF_ABILITIES, hasSight, previewAttack } from './rules.js';

export const W = 1280, H = 480;
export const BOARD = { x: 14, y: 40, tile: 54 };
export const PANEL = { x: 678, y: 40, w: 588, h: 426 };
export let buttons = [];

const tilePx = (x, y) => [BOARD.x + x * BOARD.tile, BOARD.y + y * BOARD.tile];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size = 14, color = '#e8eef7', bold = false, align = 'left') {
  ctx.font = `${bold ? '700 ' : ''}${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

const TILE_COLORS = {
  '.': ['#5b6472', '#525a68'], '^': ['#7d8798', '#707b8d'], '~': ['#1d4e5e', '#1a4655'],
  '=': ['#0d2f45', '#0b2a3f'], 'r': ['#2e5c46', '#29523e'], 'o': ['#4a3a20', '#42331c'],
  's': ['#8a6d2f', '#7d6329'], '#': ['#3a3f4a', '#333842'], 'b': ['#7a5a38', '#6e5132'],
};

function drawTiles(ctx, g, time) {
  for (const t of g.tiles) {
    const [px, py] = tilePx(t.x, t.y);
    const s = BOARD.tile;
    const flooded = isFlooded(g, t);
    let [c1, c2] = TILE_COLORS[t.ch];
    if (flooded) { c1 = '#17506b'; c2 = '#14465f'; }
    ctx.fillStyle = (t.x + t.y) % 2 ? c1 : c2;
    ctx.fillRect(px, py, s, s);
    // stone joints / plank lines / water shimmer, cheap but textured
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
    if (t.ch === 'b') { ctx.beginPath(); for (let i = 1; i < 4; i++) { ctx.moveTo(px, py + (s / 4) * i); ctx.lineTo(px + s, py + (s / 4) * i); } ctx.stroke(); }
    if (t.ch === '^' || t.ch === 's') { ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(px + 3, py + 3, s - 6, 5); }
    if (t.ch === 'r') {
      ctx.strokeStyle = '#57b07c'; ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const rx = px + 7 + ((i * 37 + t.x * 13) % 40);
        ctx.beginPath(); ctx.moveTo(rx, py + s - 5);
        ctx.quadraticCurveTo(rx + 3, py + 22, rx + ((i % 3) - 1) * 5, py + 9 + (i % 3) * 4); ctx.stroke();
      }
    }
    if (t.ch === 'o') {
      ctx.fillStyle = 'rgba(20,14,6,0.75)';
      ctx.beginPath(); ctx.ellipse(px + s / 2, py + s / 2, 19, 13, 0.4, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(150,110,255,0.35)';
      ctx.beginPath(); ctx.ellipse(px + s / 2 - 6, py + s / 2 - 4, 9, 4, 0.4, 0, 7); ctx.fill();
      text(ctx, 'OIL', px + s / 2, py + s - 5, 9, '#e8c98a', true, 'center');
    }
    if (t.ch === 's') {
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(px + s / 2, py + 15, 6, 0, 7); ctx.fill();
      text(ctx, 'SHRINE', px + s / 2, py + s - 5, 9, '#ffe9a8', true, 'center');
    }
    if (t.ch === '#') {
      ctx.fillStyle = '#565e6e'; ctx.fillRect(px + 11, py + 5, s - 22, s - 8);
      ctx.fillStyle = '#6b7488'; ctx.fillRect(px + 11, py + 5, s - 22, 7);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.strokeRect(px + 11.5, py + 5.5, s - 23, s - 9);
    }
    if (isDeep(t) || flooded || t.ch === '~') {
      ctx.strokeStyle = 'rgba(140,220,255,0.5)'; ctx.lineWidth = 2;
      const wob = Math.sin(time * 2 + t.x * 1.3 + t.y) * 3;
      ctx.beginPath(); ctx.moveTo(px + 6, py + 18 + wob);
      ctx.quadraticCurveTo(px + s / 2, py + 12 + wob, px + s - 6, py + 18 + wob); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + 10, py + 36 - wob);
      ctx.quadraticCurveTo(px + s / 2, py + 42 - wob, px + s - 10, py + 36 - wob); ctx.stroke();
    }
    if (t.fire > 0) {
      for (let i = 0; i < 5; i++) {
        const fx = px + 10 + i * 9, fh = 20 + Math.sin(time * 9 + i * 2 + t.x) * 7;
        const grad = ctx.createLinearGradient(0, py + s - 4, 0, py + s - 4 - fh);
        grad.addColorStop(0, '#ff6a2a'); grad.addColorStop(1, '#ffd23e');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.moveTo(fx - 5, py + s - 4); ctx.lineTo(fx, py + s - 4 - fh); ctx.lineTo(fx + 5, py + s - 4); ctx.fill();
      }
    }
    // lantern light warms the stone; darkness beyond it is the husks' country
    if (isLit(g, t.x, t.y)) { ctx.fillStyle = 'rgba(255,190,90,0.13)'; ctx.fillRect(px, py, s, s); }
    else { ctx.fillStyle = 'rgba(6,10,26,0.16)'; ctx.fillRect(px, py, s, s); }
  }
}

function drawOverlays(ctx, g) {
  const sel = byId(g, g.selectedId);
  if (!sel || sel.side !== 'player' || g.phase !== 'player' || g.over) return;
  const s = BOARD.tile;
  if (g.mode === 'move' && !sel.moved) {
    const range = reachable(g, sel);
    for (const node of range.values()) {
      if (node.x === sel.x && node.y === sel.y) continue;
      const [px, py] = tilePx(node.x, node.y);
      ctx.fillStyle = 'rgba(90,170,255,0.34)';
      ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
      ctx.fillStyle = 'rgba(220,240,255,0.9)';
      ctx.beginPath(); ctx.arc(px + s / 2, py + s / 2, 3, 0, 7); ctx.fill();
    }
    if (g.hover && range.has(g.hover.y * COLS + g.hover.x)) {
      let node = range.get(g.hover.y * COLS + g.hover.x);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
      ctx.beginPath();
      while (node) { const [px, py] = tilePx(node.x, node.y); const cx = px + s / 2, cy = py + s / 2; node.from ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); node = node.from; }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  const band = g.mode === 'attack' ? CLASSES[sel.cls].range : abilityBand(g.mode);
  if (g.mode !== 'move') {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - sel.x) + Math.abs(y - sel.y);
      if (d < band[0] || d > band[1]) continue;
      const [px, py] = tilePx(x, y);
      ctx.fillStyle = 'rgba(255,90,80,0.20)';
      ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
    }
    for (const e of living(g, g.mode === 'mend' ? 'player' : 'enemy')) {
      if (inRangeBand(sel, e, band) && hasSight(g, sel, e)) {
        const [px, py] = tilePx(e.x, e.y);
        ctx.strokeStyle = '#ff5348'; ctx.lineWidth = 3;
        ctx.strokeRect(px + 3, py + 3, s - 6, s - 6);
        // corner ticks read as a target reticle even at thumbnail size
        ctx.lineWidth = 4;
        for (const [cx, cy, dx, dy] of [[px + 3, py + 3, 1, 1], [px + s - 3, py + 3, -1, 1], [px + 3, py + s - 3, 1, -1], [px + s - 3, py + s - 3, -1, -1]]) {
          ctx.beginPath(); ctx.moveTo(cx + dx * 11, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * 11); ctx.stroke();
        }
      }
    }
  }
  const [px, py] = tilePx(sel.x, sel.y);
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3;
  ctx.strokeRect(px + 1.5, py + 1.5, s - 3, s - 3);
  if (g.cursor) {
    const [cx, cy] = tilePx(g.cursor.x, g.cursor.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    ctx.strokeRect(cx + 5, cy + 5, s - 10, s - 10);
  }
}

// One silhouette per class: cloak shapes, hats, weapons and lanterns drawn from primitives.
function drawUnit(ctx, g, u, time) {
  const s = BOARD.tile;
  const bob = Math.sin(time * 3 + u.id * 1.7) * 1.6;
  const shake = u.shake > 0 ? (Math.random() - 0.5) * 6 * u.shake : 0;
  const lunge = u.lunge > 0 ? Math.sin(u.lunge * Math.PI) * 12 : 0;
  const [bx, by] = tilePx(u.drawX, u.drawY);
  const cx = bx + s / 2 + shake + u.lungeDir[0] * lunge;
  const cy = by + s / 2 + 4 + bob + u.lungeDir[1] * lunge;
  const c = CLASSES[u.cls];
  const dim = u.side === 'player' && u.done && g.phase === 'player';

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, by + s - 7, 17, 5, 0, 0, 7); ctx.fill();
  if (u.side === 'player') { // lantern halo
    const halo = ctx.createRadialGradient(cx, cy - 8, 4, cx, cy - 8, 46);
    halo.addColorStop(0, 'rgba(255,205,110,0.5)'); halo.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy - 8, 46, 0, 7); ctx.fill();
  }
  ctx.save();
  if (dim) ctx.globalAlpha = 0.55;
  const body = u.flash > 0.4 ? '#ffffff' : c.color;
  // cloak / torso: a bell shape, wider for the brute and bulwark
  const wide = u.cls === 'brute' || u.cls === 'bulwark' ? 19 : 14;
  ctx.fillStyle = c.dark;
  ctx.beginPath();
  ctx.moveTo(cx - wide, cy + 19); ctx.quadraticCurveTo(cx - wide, cy - 12, cx, cy - 16);
  ctx.quadraticCurveTo(cx + wide, cy - 12, cx + wide, cy + 19); ctx.closePath(); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx - wide + 4, cy + 17); ctx.quadraticCurveTo(cx - wide + 4, cy - 9, cx, cy - 13);
  ctx.quadraticCurveTo(cx + wide - 4, cy - 9, cx + wide - 4, cy + 17); ctx.closePath(); ctx.fill();
  // head
  ctx.fillStyle = u.side === 'player' ? '#f2c79b' : '#d8d2c4';
  ctx.beginPath(); ctx.arc(cx, cy - 19, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#1c2430';
  ctx.beginPath(); ctx.arc(cx - 3, cy - 19, 1.6, 0, 7); ctx.arc(cx + 3, cy - 19, 1.6, 0, 7); ctx.fill();
  if (u.side === 'enemy') { // glowing eyes in the dark
    ctx.fillStyle = u.cls === 'wraith' ? '#c8a8ff' : '#ff5348';
    ctx.beginPath(); ctx.arc(cx - 3, cy - 19, 2.2, 0, 7); ctx.arc(cx + 3, cy - 19, 2.2, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = c.dark; ctx.lineWidth = 3; ctx.lineCap = 'round';
  if (u.cls === 'warden') { // spear + lantern
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 18); ctx.lineTo(cx + 20, cy - 30); ctx.stroke();
    ctx.fillStyle = '#dfe7f2'; ctx.beginPath(); ctx.moveTo(cx + 20, cy - 38); ctx.lineTo(cx + 16, cy - 27); ctx.lineTo(cx + 24, cy - 27); ctx.fill();
    ctx.fillStyle = '#ffd23e'; ctx.fillRect(cx - 22, cy - 6, 9, 12);
    ctx.strokeStyle = '#8a4b12'; ctx.lineWidth = 2; ctx.strokeRect(cx - 22, cy - 6, 9, 12);
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(cx - 17.5, cy, 3, 0, 7); ctx.fill();
  } else if (u.cls === 'sparkwright') { // coil staff with orbiting sparks + goggles
    ctx.beginPath(); ctx.moveTo(cx + 13, cy + 18); ctx.lineTo(cx + 17, cy - 24); ctx.stroke();
    ctx.strokeStyle = '#7ee0ff'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(cx + 17, cy - 30, 4 + i * 3.5, time * 4 + i, time * 4 + i + 4); ctx.stroke(); }
    ctx.strokeStyle = '#14586e'; ctx.beginPath(); ctx.arc(cx - 3.5, cy - 20, 3.4, 0, 7); ctx.arc(cx + 3.5, cy - 20, 3.4, 0, 7); ctx.stroke();
  } else if (u.cls === 'tidecaller') { // wave staff + shell crest
    ctx.beginPath(); ctx.moveTo(cx + 13, cy + 18); ctx.lineTo(cx + 16, cy - 26); ctx.stroke();
    ctx.strokeStyle = '#8ff0c8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx + 16, cy - 30, 7, Math.PI * 0.2, Math.PI * 1.7); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 16, cy - 30, 3.5, Math.PI * 1.2, Math.PI * 2.6); ctx.stroke();
    ctx.fillStyle = '#fff0d8'; ctx.beginPath(); ctx.arc(cx, cy - 28, 5, Math.PI, 0); ctx.fill();
  } else if (u.cls === 'bulwark') { // tower shield with lantern crest
    ctx.fillStyle = '#b8862e'; roundRect(ctx, cx - 4, cy - 16, 24, 36, 6); ctx.fill();
    ctx.fillStyle = '#ffd97e'; roundRect(ctx, cx, cy - 12, 16, 28, 4); ctx.fill();
    ctx.fillStyle = '#8a4b12'; ctx.beginPath(); ctx.arc(cx + 8, cy + 2, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(cx + 8, cy + 2, 2.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a5a10'; ctx.fillRect(cx - 9, cy - 30, 18, 5); // helm brim
  } else if (u.cls === 'husk') { // tattered hood + claws
    ctx.fillStyle = '#4a443c';
    ctx.beginPath(); ctx.moveTo(cx - 10, cy - 14); ctx.lineTo(cx, cy - 32); ctx.lineTo(cx + 10, cy - 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = 2;
    for (const sgn of [-1, 1]) for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(cx + sgn * 15, cy + 6 + i * 4); ctx.lineTo(cx + sgn * 23, cy + 2 + i * 5); ctx.stroke();
    }
  } else if (u.cls === 'spitter') { // bulbous throat sac
    ctx.fillStyle = '#a8e063'; ctx.beginPath(); ctx.arc(cx, cy - 8, 10 + Math.sin(time * 5 + u.id) * 1.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#5c8a2a'; ctx.beginPath(); ctx.arc(cx - 3, cy - 11, 3, 0, 7); ctx.arc(cx + 4, cy - 6, 2.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3d5c1a'; ctx.beginPath(); ctx.moveTo(cx - 6, cy - 27); ctx.lineTo(cx - 11, cy - 36); ctx.moveTo(cx + 6, cy - 27); ctx.lineTo(cx + 11, cy - 36); ctx.stroke();
  } else if (u.cls === 'brute') { // huge fists, barnacles
    ctx.fillStyle = '#c96a5c';
    ctx.beginPath(); ctx.arc(cx - 21, cy + 8, 9, 0, 7); ctx.arc(cx + 21, cy + 8, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8e2d4';
    for (const [ox, oy] of [[-9, -4], [7, 2], [-2, 9]]) { ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 3, 0, 7); ctx.fill(); }
  } else if (u.cls === 'wraith') { // translucent drift, no feet, trailing wisps
    ctx.globalAlpha = 0.82;
    ctx.strokeStyle = '#c8a8ff'; ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * 9, cy + 16);
      ctx.quadraticCurveTo(cx + i * 13, cy + 26, cx + i * 7 + Math.sin(time * 4 + i) * 3, cy + 32); ctx.stroke();
    }
    ctx.fillStyle = '#e6dbff'; ctx.beginPath(); ctx.arc(cx, cy - 30, 4, 0, 7); ctx.fill();
  }
  ctx.restore();
  // name + HP bar
  text(ctx, u.name, cx, by + 11, 10, u.side === 'player' ? '#ffe9a8' : '#f0c8c0', true, 'center');
  const bw = 40;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(cx - bw / 2, by + s - 6, bw, 5);
  ctx.fillStyle = u.hp / u.maxHp > 0.4 ? '#6fe07a' : '#ff5348';
  ctx.fillRect(cx - bw / 2, by + s - 6, (bw * u.hp) / u.maxHp, 5);
  const tags = [u.poison && 'PSN', u.blind && 'BLIND', u.guarding && 'GUARD'].filter(Boolean).join(' ');
  if (tags) text(ctx, tags, cx, by + 21, 8, '#ffd23e', true, 'center');
}

function drawBeamsAndFloaters(ctx, g) {
  for (const b of g.beams) {
    const [x1, y1] = tilePx(b.x1, b.y1), [x2, y2] = tilePx(b.x2, b.y2);
    const s = BOARD.tile;
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - b.t * 1.6);
    if (b.radius) {
      const grad = ctx.createRadialGradient(x1 + s / 2, y1 + s / 2, 6, x1 + s / 2, y1 + s / 2, b.radius * s);
      grad.addColorStop(0, 'rgba(255,240,190,0.85)'); grad.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(x1 + s / 2, y1 + s / 2, b.radius * s, 0, 7); ctx.fill();
    } else {
      ctx.strokeStyle = b.cls === 'sparkwright' ? '#7ee0ff' : b.cls === 'tidecaller' ? '#8ff0c8' : '#ffd9a0';
      ctx.lineWidth = 3.5; ctx.beginPath();
      const segs = 7;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const jx = i > 0 && i < segs ? (Math.random() - 0.5) * 16 : 0;
        const jy = i > 0 && i < segs ? (Math.random() - 0.5) * 16 : 0;
        const px = x1 + s / 2 + (x2 - x1) * t + jx, py = y1 + s / 2 - 12 + (y2 - y1) * t + jy;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const f of g.floaters) {
    const [px, py] = tilePx(f.x, f.y);
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - f.t / 1.4);
    text(ctx, f.text, px + BOARD.tile / 2, py + 26 - f.t * 26, 17, f.color, true, 'center');
    ctx.restore();
  }
}

function drawTopStrip(ctx, g) {
  ctx.fillStyle = '#101827'; ctx.fillRect(0, 0, W, 34);
  text(ctx, 'EMBERLINE — THE DROWNING FORD', 14, 23, 16, '#ffd97e', true);
  // turn order: wardens then husks, acted units dimmed, phase highlighted
  let x = 392;
  text(ctx, 'TURN ORDER', x, 22, 11, '#8fa3bf', true); x += 86;
  const order = [...living(g, 'player'), ...living(g, 'enemy')];
  for (const u of order) {
    const active = (g.phase === 'player' && u.side === 'player' && !u.done) || (g.phase === 'enemy' && u.side === 'enemy');
    ctx.fillStyle = CLASSES[u.cls].color;
    ctx.beginPath(); ctx.arc(x + 11, 17, 11, 0, 7); ctx.fill();
    if (active) { ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x + 11, 17, 13, 0, 7); ctx.stroke(); }
    text(ctx, u.name[0], x + 11, 22, 12, '#101827', true, 'center');
    x += 31;
  }
  const tideMsg = g.round < 2 ? 'tide takes shallows next round'
    : g.round < 5 ? `causeway floods round 5` : 'CAUSEWAY FLOODING';
  text(ctx, `ROUND ${g.round}/${TIDE_FINAL_ROUND} · ${tideMsg}`, W - 14, 23, 14, g.round >= 5 ? '#ff8a7e' : '#9fd8f0', true, 'right');
}

function button(ctx, id, x, y, w, h, label, sub, opts = {}) {
  const { active = false, disabled = false, danger = false } = opts;
  ctx.fillStyle = disabled ? '#232c3d' : active ? '#8a5a14' : danger ? '#6e2a20' : '#2a3850';
  roundRect(ctx, x, y, w, h, 7); ctx.fill();
  ctx.strokeStyle = active ? '#ffd23e' : '#46587a'; ctx.lineWidth = active ? 2.5 : 1.5;
  roundRect(ctx, x, y, w, h, 7); ctx.stroke();
  text(ctx, label, x + w / 2, y + (sub ? 19 : h / 2 + 5), 14, disabled ? '#6b7a92' : '#f2f6fc', true, 'center');
  if (sub) text(ctx, sub, x + w / 2, y + 36, 10.5, disabled ? '#55637a' : '#b9c8de', false, 'center');
  if (!disabled) buttons.push({ id, x, y, w, h });
}

function wrap(ctx, s, x, y, maxW, size = 13, color = '#c9d4e8', lh = 17) {
  ctx.font = `${size}px "Segoe UI", system-ui, sans-serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) { text(ctx, line, x, yy, size, color); line = w; yy += lh; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color);
  return yy + lh;
}

function drawPanel(ctx, g, ui) {
  const { x, y, w, h } = PANEL;
  ctx.fillStyle = '#141e30'; roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = '#33455f'; ctx.lineWidth = 1.5; roundRect(ctx, x, y, w, h, 10); ctx.stroke();
  const px = x + 16;
  text(ctx, g.mapName, px, y + 26, 17, '#ffd97e', true);
  text(ctx, `Score ${g.score} · Husks dispersed ${g.kills} · ${living(g, 'enemy').length} remain`, x + w - 16, y + 26, 13, '#9fd8f0', true, 'right');
  // tide meter: eight pips, floods marked
  for (let r = 1; r <= TIDE_FINAL_ROUND; r++) {
    const tx = px + (r - 1) * 34;
    ctx.fillStyle = r <= g.round ? '#2a9fd8' : '#24344c';
    roundRect(ctx, tx, y + 36, 28, 12, 3); ctx.fill();
    if (r === 2 || r === 5 || r === 8) text(ctx, r === 8 ? 'END' : 'FLOOD', tx + 14, y + 61, 8, '#ff8a7e', true, 'center');
  }
  text(ctx, 'TIDE', px + TIDE_FINAL_ROUND * 34 + 6, y + 47, 11, '#8fa3bf', true);
  text(ctx, g.phase === 'player' ? 'YOUR TURN' : 'HUSK TURN', x + w - 16, y + 47, 14, g.phase === 'player' ? '#6fe07a' : '#ff8a7e', true, 'right');

  const sel = byId(g, g.selectedId);
  const focus = (g.hover && unitAt(g, g.hover.x, g.hover.y)) || sel;
  let yy = y + 78;
  if (focus) {
    const c = CLASSES[focus.cls];
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(px + 13, yy - 5, 13, 0, 7); ctx.fill();
    text(ctx, focus.name[0], px + 13, yy, 14, '#101827', true, 'center');
    text(ctx, `${focus.name} — ${c.title}`, px + 34, yy, 16, '#f2f6fc', true);
    text(ctx, `HP ${focus.hp}/${focus.maxHp} · Move ${c.move} · Dmg ${c.dmg} · Range ${c.range[0]}–${c.range[1]}`, px + 34, yy + 18, 13, '#b9c8de');
    text(ctx, c.blurb, px + 34, yy + 34, 12, '#8fa3bf');
    yy += 46;
  }
  // action buttons for the selected warden
  if (sel && sel.side === 'player' && g.phase === 'player' && !g.over) {
    const c = CLASSES[sel.cls];
    const bw = (w - 32 - 12) / 3;
    button(ctx, 'mode:move', px, yy, bw, 44, `Move ${sel.moved ? '✓' : ''}`, 'blue tiles · key 1', { active: g.mode === 'move', disabled: sel.moved });
    button(ctx, 'mode:attack', px + bw + 6, yy, bw, 44, `Attack ${sel.acted ? '✓' : ''}`, `range ${c.range[0]}–${c.range[1]} · click husk`, { active: g.mode === 'attack', disabled: sel.acted });
    button(ctx, 'wait', px + (bw + 6) * 2, yy, bw, 44, 'Wait', 'end this warden', { disabled: sel.done });
    yy += 50;
    c.abilities.forEach((ab, i) => {
      button(ctx, `mode:${ab.id}`, px + i * (bw + 6), yy, bw, 44, `${ab.name} ${sel.acted ? '✓' : ''}`, `key ${ab.key}`, { active: g.mode === ab.id, disabled: sel.acted });
    });
    button(ctx, 'endturn', px + (bw + 6) * 2, yy, bw, 44, 'END TURN ▸', 'Space', { danger: true });
    yy += 52;
    const activeAb = c.abilities.find((a) => a.id === g.mode);
    if (activeAb) yy = wrap(ctx, `${activeAb.name}: ${activeAb.desc}`, px, yy + 4, w - 32, 13, '#ffe9a8') + 2;
  } else if (g.phase === 'player' && !g.over) {
    yy = wrap(ctx, 'Click a warden (or press Tab). Blue tiles are moves, red tiles are range. Lantern light gives +15% to hit and dazzles husks; reeds give cover; the tide floods low tiles and drags whoever stands in them.', px, yy + 4, w - 32, 13.5) + 4;
  }
  // damage preview box — the same numbers resolveAttack will use
  const prev = ui.preview;
  if (prev) {
    ctx.fillStyle = '#1d2a42'; roundRect(ctx, px, yy, w - 32, 74, 8); ctx.fill();
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 1.5; roundRect(ctx, px, yy, w - 32, 74, 8); ctx.stroke();
    text(ctx, prev.title, px + 12, yy + 22, 15, '#ffd97e', true);
    text(ctx, prev.line, px + 12, yy + 43, 14, '#f2f6fc', true);
    text(ctx, prev.reasons || 'clean shot', px + 12, yy + 63, 12.5, '#9fd8f0');
    yy += 82;
  }
  // battle log
  text(ctx, 'BATTLE LOG', px, yy + 6, 11, '#8fa3bf', true);
  yy += 12;
  const lines = g.log.slice(ui.preview ? -4 : -6);
  for (const line of lines) { if (yy > y + h - 52) break; yy = wrap(ctx, line, px, yy + 13, w - 32, 12.5, '#c9d4e8', 15); }
  // footer controls
  text(ctx, 'Mouse select/move/target · Tab warden · 1/2/3 actions · Space end turn · R restart · M mute', px, y + h - 12, 11, '#6b7a92');
}

function drawBanner(ctx, g) {
  if (g.banner) {
    ctx.save(); ctx.globalAlpha = Math.min(1, g.bannerT * 2);
    ctx.fillStyle = 'rgba(8,12,24,0.72)'; ctx.fillRect(0, 196, BOARD.x + COLS * BOARD.tile + 14, 74);
    text(ctx, g.banner, (BOARD.x + COLS * BOARD.tile) / 2 + 7, 242, 34, '#ffd97e', true, 'center');
    ctx.restore();
  }
  if (g.over) {
    ctx.fillStyle = 'rgba(8,12,24,0.78)'; ctx.fillRect(0, 34, W, H - 34);
    const won = g.over === 'campaign';
    text(ctx, won ? 'THE FORD IS LIT AGAIN' : g.over === 'won' ? 'FORD CLEARED' : 'THE LANTERNS GO OUT', W / 2, 190, 44, won || g.over === 'won' ? '#ffd97e' : '#ff8a7e', true, 'center');
    text(ctx, g.overText || '', W / 2, 228, 17, '#e8eef7', false, 'center');
    text(ctx, `Score ${g.score} · Husks dispersed ${g.kills} · Accuracy ${g.shotsFired ? Math.round((g.shotsHit / g.shotsFired) * 100) : 0}%`, W / 2, 262, 16, '#9fd8f0', true, 'center');
    button(ctx, g.over === 'won' ? 'nextmap' : 'restart', W / 2 - 130, 292, 260, 50,
      g.over === 'won' ? 'Cross the next ford ▸' : 'Light the lanterns again', 'Enter');
  }
  if (g.title) {
    ctx.fillStyle = 'rgba(8,12,24,0.55)'; ctx.fillRect(0, 34, BOARD.x + COLS * BOARD.tile + 14, H - 34);
    const cx = (BOARD.x + COLS * BOARD.tile) / 2 + 7;
    text(ctx, 'EMBERLINE', cx, 150, 52, '#ffd97e', true, 'center');
    text(ctx, 'THE DROWNING FORD', cx, 186, 22, '#9fd8f0', true, 'center');
    text(ctx, 'Four lantern-wardens. Three fords. One rising tide.', cx, 222, 16, '#e8eef7', false, 'center');
    text(ctx, 'Shove husks into deep water · chain sparks through the wet · ignite the oil', cx, 248, 14, '#b9c8de', false, 'center');
    text(ctx, 'Click a warden to begin', cx, 292, 17, '#6fe07a', true, 'center');
  }
}

export function draw(ctx, g, ui, time) {
  buttons = [];
  ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, H);
  drawTopStrip(ctx, g);
  drawTiles(ctx, g, time);
  drawOverlays(ctx, g);
  const sorted = [...living(g, 'enemy'), ...living(g, 'player')].sort((a, b) => a.drawY - b.drawY);
  for (const u of sorted) drawUnit(ctx, g, u, time);
  drawBeamsAndFloaters(ctx, g);
  drawPanel(ctx, g, ui);
  drawBanner(ctx, g);
}
export { previewAttack, SELF_ABILITIES };
