// Input: mouse selection/targeting and full keyboard play (Tab cycles wardens,
// arrows move the cursor, Enter confirms, 1/2/3 pick actions, Space ends the turn).

import { BOARD, buttons } from './render.js';
import { COLS, ROWS } from './config.js';

export function attachInput(canvas, handlers) {
  const toCanvas = (ev) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) / r.width) * canvas.width,
      y: ((ev.clientY - r.top) / r.height) * canvas.height,
    };
  };
  const toTile = (p) => {
    const x = Math.floor((p.x - BOARD.x) / BOARD.tile);
    const y = Math.floor((p.y - BOARD.y) / BOARD.tile);
    return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
  };

  canvas.addEventListener('mousemove', (ev) => {
    const p = toCanvas(ev);
    handlers.hover(toTile(p), p);
  });
  canvas.addEventListener('click', (ev) => {
    const p = toCanvas(ev);
    const btn = buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (btn) { handlers.button(btn.id); return; }
    const tile = toTile(p);
    if (tile) handlers.tile(tile);
  });
  window.addEventListener('keydown', (ev) => {
    const key = ev.key;
    if ([' ', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) ev.preventDefault();
    handlers.key(key);
  });
}
