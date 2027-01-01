// Teclado + controles táctiles. Expone un estado común para el jugador y el carro.
import { esMovil, tactilAlAbrir } from './equipo.js';
export const input = {
  moveX: 0, moveY: 0, // ejes en pantalla: x derecha, y arriba (norte)
  throttle: 0, steer: 0, // modo clásico de teclado para el carro
  run: false, brake: false, touchMode: false, stickActive: false,
  enterPressed: false, camPressed: false, timePressed: false, horn: false,
  spacePressed: false, // Espacio recién apretado: tecla de acción a pie (y para bajarse con el carro detenido)
  runToggle: false, // Shift (o el botón «Correr») cambia entre caminar y correr
  cojo: false, // lo pone el jugador: cojeando no puede correr
  quiereCorrer: false, // …y lo pidió: keyboard.js le dice por qué no
  inVehicle: false, // lo pone el jugador; cambia lo que hace el botón «Correr/Freno» del celular
  nearRopa: false, // junto al ropero (vestuario.js), el botón grande es «Ropa»
  nearPuerta: false, // frente a la puerta de una casa a la que se entra (entradas.js), «Abrir»
  nearCar: false, // lo pone el jugador: a pie con un carro al lado, el botón grande es «Subir»; si no, «Saltar»
  soundPressed: false, keysPressed: false,
  radioDir: 0, // R: emisora siguiente (+1), Q: la anterior (-1)
  viewPressed: false, // V (o el botón «Vista»): cámara de arriba o baja detrás del hombro
  lookDX: 0, lookDY: 0, // arrastre en la pantalla (pixeles) para girar la cámara baja
  // manejando con la vista baja, X apretada (o el botón «Mirar atrás»): la cámara mira hacia atrás (main.js). mirando lo pone main.js
  atras: false, atrasPressed: false, mirando: false,
  punchPressed: false, kickPressed: false, // U o Z: puñete; I o X: patada (fight.js los encadena en combos); manejando, X mira atrás
  // dos toques seguidos hacia el mismo lado (flechas, WASD o joystick) o un tirón con el botón derecho del ratón:
  // { x derecha, y arriba } en la pantalla. fight.js lo vuelve evasión; sin un oponente delante no hace nada
  dash: null,
  foco: false, // lo pone fight.js: hay un oponente enfocado (el botón derecho del ratón solo mueve en ese caso)
  guard: false, // Y apretada (o el botón «Cubrir»): cubrirse de los golpes
};
const keys = new Set();
const LADO = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const DOBLE = 280, DOBLE_STICK = 420; // ms entre un toque y el otro
let toque = { x: 0, y: 0, t: -1e9 };
// anota un toque hacia (x, y); si es el segundo seguido hacia el mismo lado, es una evasión
function toca(x, y, ms, t) {
  if (t - toque.t < ms && x * toque.x + y * toque.y > 0.75) { input.dash = { x, y }; toque.t = -1e9; } else toque = { x, y, t };
}
// ¿se juega con los botones de la pantalla? En celulares y tabletas, siempre. En una PC con pantalla táctil cambia
// solo: tocar la pantalla los pone; una tecla o el ratón los quitan. La clase «touch» del cuerpo lo dice a los demás.
let tactil = tactilAlAbrir, listo = false, ultimoToque = -1e9;
input.touchMode = tactil;
export const esTactil = () => tactil;
function ponTactil(v) {
  if (v === tactil) return;
  tactil = v;
  document.body.classList.toggle('touch', v);
  if (listo) document.getElementById('touch').classList.toggle('hidden', !v);
  if (!v) { input.touchMode = false; bHeld = hornHeld = guardHeld = atrasHeld = false; } // un botón escondido ya no avisa que lo soltaron
}
if (!esMovil) {
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { ultimoToque = e.timeStamp; ponTactil(true); } }, true);
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') ultimoToque = e.timeStamp;
    else if (tactil && e.pointerType === 'mouse' && stick.id === null && e.timeStamp - ultimoToque > 800 && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) ponTactil(false);
  }, true);
  // el teclado en pantalla de Windows, al escribir en un cuadro de texto, no cuenta
  addEventListener('keydown', (e) => { if (tactil && stick.id === null && !(e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) ponTactil(false); }, true);
}

// con el mapa de la ciudad o un menú abierto, las teclas son de ellos y no del juego
const mapEl = document.getElementById('map');
const startEl = document.getElementById('start');
const gameKeys = () => (!mapEl || mapEl.classList.contains('hidden')) && (!startEl || startEl.classList.contains('hidden'));
addEventListener('keydown', (e) => {
  if (e.repeat) { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); return; }
  keys.add(e.code);
  if (!gameKeys() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (LADO[e.code]) toca(LADO[e.code][0], LADO[e.code][1], DOBLE, e.timeStamp);
  if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter' || e.code === 'NumpadEnter') input.enterPressed = true;
  if (e.code === 'Space') input.spacePressed = true;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.runToggle = !input.runToggle;
  if (e.code === 'KeyC') input.camPressed = true;
  if (e.code === 'KeyV') input.viewPressed = true;
  if (e.code === 'KeyT') input.timePressed = true;
  if (e.code === 'KeyN') input.soundPressed = true;
  if (e.code === 'KeyK') input.keysPressed = true;
  if (e.code === 'KeyR') input.radioDir = 1;
  if (e.code === 'KeyQ') input.radioDir = -1;
  if (e.code === 'KeyU' || e.code === 'KeyZ') input.punchPressed = true;
  if (e.code === 'KeyX' && input.inVehicle) { input.atrasPressed = true; return; } // sin soltar el joystick de quien maneja con él
  if (e.code === 'KeyI' || e.code === 'KeyX') input.kickPressed = true;
  // que Espacio o Enter no vuelvan a apretar un botón que quedó enfocado ni muevan la página
  if (['Space', 'Enter', 'NumpadEnter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  input.touchMode = false;
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); raton.on = false; atrasHeld = false; });

let stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
// el botón derecho del ratón, apretado y arrastrando, es un joystick (solo peleando)
const raton = { on: false, ox: 0, oy: 0, x: 0, y: 0, t: 0 };
let empujado = false; // el joystick ya pasó del medio (para contar un toque, tiene que volver y salir otra vez)
let bHeld = false, hornHeld = false, guardHeld = false, atrasHeld = false;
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
    empujado = false;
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
    const m = Math.hypot(stick.x, stick.y);
    if (!empujado && m > 0.6) { empujado = true; toca(stick.x / m, stick.y / m, DOBLE_STICK, e.timeStamp); } else if (empujado && m < 0.35) empujado = false;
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
  // el botón grande: «Subir» o «Bajar» del carro; a pie y sin carro cerca, «Saltar»
  btn('btn-enter', () => { if (input.inVehicle || input.nearCar || input.nearRopa || input.nearPuerta) input.enterPressed = true; else input.spacePressed = true; });
  // «Correr» a pie cambia entre caminar y correr; en el carro, mientras se aprieta, frena
  btn('btn-b', () => { bHeld = true; if (!input.inVehicle) input.runToggle = !input.runToggle; }, () => (bHeld = false));
  btn('btn-cam', () => (input.camPressed = true));
  btn('btn-view', () => (input.viewPressed = true));
  btn('btn-horn', () => (hornHeld = true), () => (hornHeld = false));
  // «Mirar atrás» no cambia el modo táctil: con el ratón se lo aprieta mientras se maneja con las teclas
  const atras = document.getElementById('btn-atras'), suelta = () => { atrasHeld = false; };
  atras.addEventListener('pointerdown', (e) => { e.preventDefault(); atras.setPointerCapture(e.pointerId); atrasHeld = input.atrasPressed = true; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) atras.addEventListener(t, suelta);
  // pelea a pie: cada toque es un golpe; «Cubrir» vale mientras se aprieta
  btn('btn-punch', () => (input.punchPressed = true));
  btn('btn-kick', () => (input.kickPressed = true));
  btn('btn-guard', () => (guardHeld = true), () => (guardHeld = false));
  listo = true;
  document.getElementById('touch').classList.toggle('hidden', !tactil);
}

export function pollInput() {
  const k = (c) => keys.has(c);
  const up = k('KeyW') || k('ArrowUp'), down = k('KeyS') || k('ArrowDown');
  const left = k('KeyA') || k('ArrowLeft'), right = k('KeyD') || k('ArrowRight');
  let mx = (right ? 1 : 0) - (left ? 1 : 0), my = (up ? 1 : 0) - (down ? 1 : 0);
  if (stick.id !== null) { mx = stick.x; my = stick.y; } else if (raton.on && input.foco && !mx && !my) { mx = raton.x; my = raton.y; }
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  input.moveX = mx; input.moveY = my;
  input.horn = k('KeyH') || hornHeld;
  input.throttle = (up ? 1 : 0) - (down ? 1 : 0);
  input.steer = (right ? 1 : 0) - (left ? 1 : 0);
  // a pie: Shift o el botón dejan corriendo; en el celular, llevar el joystick al borde también corre
  if (input.cojo && input.runToggle) { input.runToggle = false; input.quiereCorrer = true; }
  input.run = !input.cojo && (input.runToggle || (stick.id !== null && Math.hypot(stick.x, stick.y) > 0.92));
  input.brake = k('Space') || (bHeld && input.inVehicle);
  input.atras = input.inVehicle && (k('KeyX') || atrasHeld);
  input.guard = !input.inVehicle && (k('KeyY') || guardHeld);
}
export function consumeEnter() { const v = input.enterPressed; input.enterPressed = false; return v; }
export function consumeSpace() { const v = input.spacePressed; input.spacePressed = false; return v; }
export function consumePunch() { const v = input.punchPressed; input.punchPressed = false; return v; }
export function consumeKick() { const v = input.kickPressed; input.kickPressed = false; return v; }
export function consumeSound() { const v = input.soundPressed; input.soundPressed = false; return v; }
export function consumeRadio() { const v = input.radioDir; input.radioDir = 0; return v; }
export function consumeKeys() { const v = input.keysPressed; input.keysPressed = false; return v; }
export function consumeCam() { const v = input.camPressed; input.camPressed = false; return v; }
export function consumeAtras() { const v = input.atrasPressed; input.atrasPressed = false; return v; }
export function consumeView() { const v = input.viewPressed; input.viewPressed = false; return v; }
// cuánto se arrastró desde la última vez (para girar la cámara baja)
export function consumeLook(out) { out.x = input.lookDX; out.y = input.lookDY; input.lookDX = input.lookDY = 0; return out; }

// Arrastrar sobre la ciudad (un dedo fuera del joystick, o el ratón con el botón apretado) gira la cámara baja.
// Lo que no sea la vista baja ignora el arrastre (main.js lo descarta).
export function initLook(canvas) {
  const drag = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    const d = drag.get(e.pointerId);
    if (!d) return;
    input.lookDX += e.clientX - d.x; input.lookDY += e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
  });
  const end = (e) => drag.delete(e.pointerId);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.style.touchAction = 'none';
  // peleando, el botón derecho: apretado y arrastrando mueve al personaje; un tirón corto es la evasión hacia ese lado
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => { if (e.button === 2) Object.assign(raton, { on: true, ox: e.clientX, oy: e.clientY, x: 0, y: 0, t: e.timeStamp }); });
  addEventListener('mousemove', (e) => {
    if (!raton.on) return;
    if (!(e.buttons & 2)) { raton.on = false; return; }
    const dx = e.clientX - raton.ox, dy = e.clientY - raton.oy, m = Math.max(70, Math.hypot(dx, dy));
    raton.x = dx / m; raton.y = -dy / m;
  });
  addEventListener('mouseup', (e) => {
    if (e.button !== 2 || !raton.on) return;
    raton.on = false;
    const dx = e.clientX - raton.ox, dy = e.clientY - raton.oy, m = Math.hypot(dx, dy);
    if (m > 24 && e.timeStamp - raton.t < 300) input.dash = { x: dx / m, y: -dy / m };
  });
}

export function consumeTime() { const v = input.timePressed; input.timePressed = false; return v; }

// al volver del mapa: se olvidan las teclas de una sola vez que se apretaron con el juego en pausa
export function clearPresses() {
  input.enterPressed = input.camPressed = input.timePressed = input.spacePressed = input.soundPressed = input.keysPressed = input.viewPressed = false;
  input.punchPressed = input.kickPressed = false; input.dash = null;
  input.atrasPressed = atrasHeld = false;
  input.radioDir = 0; input.lookDX = input.lookDY = 0;
}
