// Teclado + controles táctiles. Expone un estado común para el jugador y el carro.
export const input = {
  moveX: 0, moveY: 0, // ejes en pantalla: x derecha, y arriba (norte)
  throttle: 0, steer: 0, // modo clásico de teclado para el carro
  run: false, brake: false, touchMode: false, stickActive: false,
  enterPressed: false, camPressed: false, timePressed: false, horn: false,
};
const keys = new Set();
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
input.touchMode = isTouch;

addEventListener('keydown', (e) => {
  if (e.repeat) { if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); return; }
  keys.add(e.code);
  if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') input.enterPressed = true;
  if (e.code === 'KeyC') input.camPressed = true;
  if (e.code === 'KeyT') input.timePressed = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  input.touchMode = false;
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
let bHeld = false, hornHeld = false;
export function initTouch() {
  const zone = document.getElementById('stick-zone');
  const base = document.getElementById('stick-base');
  const knob = document.getElementById('stick-knob');
  const R = 55;
  const place = (x, y) => { base.style.left = x + 'px'; base.style.top = y + 'px'; };
  const rect = () => zone.getBoundingClientRect();
  zone.addEventListener('pointerdown', (e) => {
    if (stick.id !== null) return;
    zone.setPointerCapture(e.pointerId);
    const r = rect();
    stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
    place(e.clientX - r.left, e.clientY - r.top);
    input.touchMode = true;
    input.stickActive = true;
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    stick.x = dx / R; stick.y = -dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const end = (e) => {
    if (e.pointerId !== stick.id) return;
    stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    knob.style.transform = '';
    input.stickActive = false;
    const r = rect();
    place(90, r.height - 110);
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);

  const btn = (id, down, up) => {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); input.touchMode = true; down(); });
    if (up) { el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }
  };
  btn('btn-enter', () => (input.enterPressed = true));
  btn('btn-b', () => (bHeld = true), () => (bHeld = false));
  btn('btn-cam', () => (input.camPressed = true));
  btn('btn-horn', () => (hornHeld = true), () => (hornHeld = false));
  document.getElementById('touch').classList.remove('hidden');
}

export function pollInput() {
  const k = (c) => keys.has(c);
  const up = k('KeyW') || k('ArrowUp'), down = k('KeyS') || k('ArrowDown');
  const left = k('KeyA') || k('ArrowLeft'), right = k('KeyD') || k('ArrowRight');
  let mx = (right ? 1 : 0) - (left ? 1 : 0), my = (up ? 1 : 0) - (down ? 1 : 0);
  if (stick.id !== null) { mx = stick.x; my = stick.y; }
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  input.moveX = mx; input.moveY = my;
  input.horn = k('KeyH') || hornHeld;
  input.throttle = (up ? 1 : 0) - (down ? 1 : 0);
  input.steer = (right ? 1 : 0) - (left ? 1 : 0);
  input.run = k('ShiftLeft') || k('ShiftRight') || bHeld || (stick.id !== null && Math.hypot(stick.x, stick.y) > 0.92);
  input.brake = k('Space') || bHeld;
}
export function consumeEnter() { const v = input.enterPressed; input.enterPressed = false; return v; }
export function consumeCam() { const v = input.camPressed; input.camPressed = false; return v; }
export { isTouch };

export function consumeTime() { const v = input.timePressed; input.timePressed = false; return v; }

// al volver del mapa: se olvidan las teclas de una sola vez que se apretaron con el juego en pausa
export function clearPresses() { input.enterPressed = input.camPressed = input.timePressed = false; }
