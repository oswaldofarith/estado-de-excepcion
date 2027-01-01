// Pantalla de Créditos (botón «Créditos» de la portada, o del menú ⚙️ Opciones jugando) y la de controles
// (controls.js: F1 o ?). Va aparte de main.js para que funcione aunque el juego todavía esté cargando o no pueda
// arrancar. Se maneja también con teclado: Tab recorre los botones y enlaces, Enter abre, Esc cierra.
import './version.js'; // primero: si hay una versión nueva, se carga esa
import { controls, overlayOpened, overlayClosed } from './controls.js';

const infoEl = document.getElementById('info');
const infoBtn = document.getElementById('btn-info');
const closeBtn = document.getElementById('info-close');
const sheet = infoEl.querySelector('.sheet');
let back = null;

// los créditos que piden las licencias de los modelos 3D de los carros salen de su propia lista (car3d.mjs)
let carsLoaded = false;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function loadCars() {
  if (carsLoaded) return;
  carsLoaded = true;
  const ul = document.getElementById('cred-cars');
  fetch('./carros3d/index.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))).then((list) => {
    const theirs = list.filter((c) => c.url), ours = list.filter((c) => !c.url);
    ul.innerHTML = theirs.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a> <span>de ${esc(c.author)}</span></li>`).join('') +
      ours.map((c) => `<li class="own">${esc(c.title)}</li>`).join('');
  }).catch(() => { carsLoaded = false; ul.innerHTML = '<li>No se pudo cargar la lista de modelos; vuelve a abrir los créditos.</li>'; });
}

export function openCredits() {
  if (!infoEl.classList.contains('hidden')) return;
  if (controls.isOpen) controls.close();
  back = document.activeElement;
  loadCars();
  infoEl.classList.remove('hidden');
  sheet.scrollTop = 0;
  closeBtn.focus({ preventScroll: true });
  overlayOpened();
}
function close() {
  if (infoEl.classList.contains('hidden')) return;
  infoEl.classList.add('hidden');
  const to = back && document.contains(back) && back !== document.body && back.offsetParent !== null ? back : null;
  back = null;
  if (to) to.focus({ preventScroll: true });
  else if (!document.getElementById('start').classList.contains('hidden')) infoBtn.focus({ preventScroll: true });
  else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  overlayClosed();
}
infoBtn.addEventListener('click', openCredits);
closeBtn.addEventListener('click', close);
for (const b of document.querySelectorAll('[data-open-credits]')) b.addEventListener('click', openCredits);
infoEl.addEventListener('click', (ev) => { if (ev.target === infoEl) close(); });
window.__creditos = { open: openCredits, close };
// fase de captura: con los créditos abiertos ninguna tecla del juego actúa
addEventListener('keydown', (ev) => {
  if (infoEl.classList.contains('hidden') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.code === 'F1' || ev.key === '?') return; // controls.js cambia a la pantalla de controles
  ev.stopImmediatePropagation();
  if (ev.key === 'Escape') { ev.preventDefault(); close(); return; }
  // con el panel abierto, Tab se queda dentro del panel
  if (ev.key === 'Tab') {
    const f = [...infoEl.querySelectorAll('button, a[href]')];
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); }
    else if (!ev.shiftKey && (i === -1 || i === f.length - 1)) { ev.preventDefault(); f[0].focus(); }
    return;
  }
  if (ev.key === 'Enter' || ev.key === ' ') {
    const a = document.activeElement;
    if (!(a && infoEl.contains(a) && (a.tagName === 'BUTTON' || a.tagName === 'A'))) ev.preventDefault();
    return;
  }
  // el panel tiene texto largo: las flechas lo desplazan
  if (ev.key === 'ArrowDown' || ev.key === 'PageDown') { sheet.scrollBy(0, ev.key === 'PageDown' ? sheet.clientHeight * 0.8 : 40); ev.preventDefault(); }
  else if (ev.key === 'ArrowUp' || ev.key === 'PageUp') { sheet.scrollBy(0, ev.key === 'PageUp' ? -sheet.clientHeight * 0.8 : -40); ev.preventDefault(); }
  else ev.preventDefault();
}, true);
