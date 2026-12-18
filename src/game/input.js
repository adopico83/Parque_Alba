// Controles: teclado (flechas/WASD, espacio, C/Enter, N) y táctiles grandes (cruceta y botones).
import { initAudio } from './audio.js';

export const input = { x: 0, y: 0 };
const keys = new Set();
const actions = {};
let enabled = false;
export function onAction(name, fn) { actions[name] = fn; }
export function enableInput() { enabled = true; }

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'enter'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  if (!enabled) { if (k === 'enter' || k === ' ') actions.start?.(); return; }
  if (k === ' ') actions.scooter?.();
  if (k === 'c' || k === 'enter') actions.swing?.();
  if (k === 'n') actions.time?.();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());

const pad = document.getElementById('pad');
const arrows = { up: pad.querySelector('.up'), down: pad.querySelector('.down'), left: pad.querySelector('.left'), right: pad.querySelector('.right') };
const padState = { id: null, x: 0, y: 0 };
function padFrom(e) {
  const r = pad.getBoundingClientRect();
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = -(e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const m = Math.hypot(dx, dy);
  if (m < 0.18) { dx = dy = 0; } else { dx /= m; dy /= m; }   // siempre a toda velocidad: más fácil para peques
  padState.x = dx; padState.y = dy;
}
pad.addEventListener('pointerdown', (e) => { e.preventDefault(); padState.id = e.pointerId; pad.setPointerCapture(e.pointerId); padFrom(e); initAudio(); });
pad.addEventListener('pointermove', (e) => { if (e.pointerId === padState.id) padFrom(e); });
const padEnd = (e) => { if (e.pointerId === padState.id) { padState.id = null; padState.x = padState.y = 0; } };
pad.addEventListener('pointerup', padEnd); pad.addEventListener('pointercancel', padEnd); pad.addEventListener('lostpointercapture', padEnd);

export const buttons = { scooter: document.getElementById('bScooter'), swing: document.getElementById('bSwing'), time: document.getElementById('bTime') };
for (const [name, b] of Object.entries(buttons)) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); initAudio(); b.classList.add('press'); actions[name]?.(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => b.classList.remove('press'));
  b.addEventListener('click', (e) => e.preventDefault());
}

export function readInput() {
  let x = 0, y = 0;
  if (keys.has('arrowup') || keys.has('w')) y += 1;
  if (keys.has('arrowdown') || keys.has('s')) y -= 1;
  if (keys.has('arrowleft') || keys.has('a')) x -= 1;
  if (keys.has('arrowright') || keys.has('d')) x += 1;
  if (padState.id !== null) { x = padState.x; y = padState.y; }
  const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  input.x = x; input.y = y;
  const th = 0.38;
  arrows.up.classList.toggle('act', y > th); arrows.down.classList.toggle('act', y < -th);
  arrows.left.classList.toggle('act', x < -th); arrows.right.classList.toggle('act', x > th);
  return input;
}
export { pad };
