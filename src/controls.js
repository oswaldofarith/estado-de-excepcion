// Pantalla de controles y atajos: F1 (o ?) la abre y la cierra desde la portada o jugando; en el celular, el
// botón «Controles» del menú ⚙️ Opciones o «ver todos los controles» en la portada. El juego se pausa mientras
// está abierta (main.js pone los ganchos con setOverlayHooks). Tiene dos pestañas, Teclado y Táctil; abre en la
// del aparato que estás usando. Con el teclado: ← → cambian de pestaña, ↑ ↓ desplazan, Esc, F1 o ? cierran.
//
// También lleva lo común a las pantallas que tapan todo (esta y la de Créditos, start.js): saber si alguna está
// abierta y avisarle al juego al abrir y cerrar.

const hooks = { onOpen: null, onClose: null, isBusy: null, running: null, flipRun: null };
// main.js: onOpen/onClose pausan y retoman el juego; isBusy() dice si otra escena manda (diálogo, viaje…)
export function setOverlayHooks(h) { Object.assign(hooks, h); }
const shown = (id) => { const el = document.getElementById(id); return !!el && !el.classList.contains('hidden'); };
export function overlayOpen() { return shown('ctrls') || shown('info') || shown('hist') || shown('ropa'); } // hist: el historial de misiones (historial.js); ropa: el ropero (vestuario.js)
// start.js avisa al abrir y cerrar los créditos, para pausar el juego si se abren desde las opciones
let pausedBy = 0;
export function overlayOpened() { if (pausedBy++ === 0 && hooks.onOpen && hooks.running && hooks.running()) hooks.onOpen(); }
export function overlayClosed() { if (pausedBy > 0 && --pausedBy === 0 && hooks.onClose && hooks.running && hooks.running()) hooks.onClose(); }

const k = (...keys) => keys.map((x) => `<kbd>${x}</kbd>`).join('');
const t = (...btns) => btns.map((x) => `<span class="tb">${x}</span>`).join('');
const o = ' <i>o</i> ';

// [ícono, título, filas [teclas, qué hace]]
const PC = [
  ['🚶', 'A pie', [
    [k('W', 'A', 'S', 'D') + o + k('↑', '←', '↓', '→'), 'caminar'],
    [k('Shift'), 'cambiar entre caminar y correr'],
    [k('Espacio'), 'saltar, o subir al carro que tengas al lado'],
    [k('E') + o + k('F') + o + k('Enter'), 'subir al carro; en la Ceibo Chongón, parado detrás abre la compuerta, delante el capó y junto a una puerta de atrás, esa puerta (<b>Espacio</b> siempre sube)'],
    [k('V'), 'vista baja detrás del hombro: <b>W</b> avanza, <b>A D</b> giran, <b>S</b> te da la vuelta; arrastra el ratón para mirar'],
  ]],
  ['🥊', 'Pelea, a pie', [
    [k('U') + o + k('Z'), 'puñete'],
    [k('I') + o + k('X'), 'patada; en el aire tras saltar, o corriendo, sale la patada con salto'],
    [k('Y'), 'cubrirte de los golpes, mientras la aprietas'],
    [k('U', 'U', 'U'), 'combo: derecha, izquierda y gancho'],
    [k('U', 'I', 'I'), 'combo: puñete, patada baja y patada alta'],
    [k('I', 'I', 'I'), 'combo: patada baja, patada de frente y patada alta'],
    ['De frente', 'peleando siempre miras a tu oponente: ' + k('A', 'D') + ' te mueven a los lados, ' + k('W') + ' hacia él y ' + k('S') + ' hacia atrás'],
    ['Lado ×2', 'evasión rápida a ese costado; con ' + k('U') + ', gancho lateral'],
    ['Atrás ×2', 'te alejas del alcance de sus puños'],
    ['Adelante ×2', 'te acercas de golpe; con ' + k('U') + ' o ' + k('I') + ', puñete o patada voladora'],
    ['🖱️ Botón derecho', 'peleando, apretado y arrastrando te mueve; un tirón corto vale por dos toques'],
    ['Tumbar', 'tres golpes seguidos a la misma persona; la patada con salto la tumba de una'],
  ]],
  ['🚗', 'Manejando', [
    [k('W') + ' ' + k('S'), 'acelerar · frenar y reversa'],
    [k('A') + ' ' + k('D'), 'girar'],
    [k('Espacio'), 'freno de mano; con el carro parado, te bajas'],
    [k('E') + o + k('F') + o + k('Enter'), 'bajarte'],
    [k('V'), 'vista detrás del vehículo o desde arriba; con la de atrás, arrastra el ratón para mirar'],
    [k('X'), 'en la vista detrás del vehículo, mirar atrás mientras la aprietas; con un toque, un momento'],
    [k('H'), 'pito'],
    [k('L'), 'sirena y luces (bomberos y ambulancia)'],
    [k('R') + ' ' + k('Q'), 'emisora siguiente · anterior'],
  ]],
  ['🏙️', 'En la ciudad', [
    [k('M'), 'mapa de Guayaquil'],
    [k('G'), 'gasolinera: cargar, arreglar o pintar; lejos, marca la más cercana'],
    [k('B'), 'Metrovía y Aerovía: en el andén escoges a dónde; lejos, marca la estación más cercana'],
    [k('E'), 'junto a la marca 🚪, en la misma casa: abrir la puerta; también se abre sola si caminas hacia ella'],
    [k('E'), 'junto a la marca 👕, en la casa esquinera de Sauces 9: cambiarte de ropa'],
    [k('J'), 'empezar o dejar un trabajo (bomberos, ambulancia o taxi)'],
    [k('T'), 'adelantar una hora'],
    [k('C'), 'zoom de la cámara'],
  ]],
  ['📱', 'Teléfono y misiones', [
    [k('P'), 'abrir o cerrar el teléfono'],
    [k('↑') + ' ' + k('↓'), 'elegir un chat o una respuesta'],
    [k('Enter') + o + k('1') + ' ' + k('2'), 'abrir el chat o responder'],
    [k('Esc'), 'volver'],
    [k('Enter') + o + k('Espacio'), 'seguir el diálogo de una misión'],
    [k('Tab'), 'historial de misiones: ver las completadas y las que faltan, y repetir una'],
  ]],
  ['🗺️', 'Con el mapa abierto', [
    [k('W', 'A', 'S', 'D') + o + k('↑', '←', '↓', '→'), 'mover el mapa (con <b>Shift</b>, más rápido)'],
    [k('+') + ' ' + k('−'), 'acercar · alejar'],
    [k('Enter'), 'marcar de destino lo que está en la mira'],
    [k('T'), 'ir al destino al instante'],
    [k('Supr'), 'quitar el destino'],
    [k('C'), 'volver a donde estás'],
    [k('M') + o + k('Esc'), 'cerrar el mapa'],
  ]],
  ['⚙️', 'Menús y sonido', [
    [k('O'), 'opciones del juego y volumen'],
    [k('N'), 'silenciar o activar el sonido'],
    [k('K'), 'mostrar u ocultar la ayuda de teclas'],
    [k('F1') + o + k('?'), 'esta pantalla de controles'],
    [k('Esc'), 'cerrar cualquier menú'],
    [k('Enter') + o + k('Espacio'), 'en la portada: jugar · <b>Tab</b> recorre los botones'],
  ]],
];
const TOUCH = [
  ['🚶', 'A pie', [
    ['🕹️ Joystick', 'arrastra a la izquierda de la pantalla para moverte; al borde, corres'],
    [t('Correr'), 'cambiar entre caminar y correr'],
    [t('Saltar'), 'el botón grande; junto a un carro dice <b>Subir</b>, y en la Ceibo Chongón dice <b>Abrir</b> si estás detrás (la compuerta), delante (el capó) o junto a una puerta de atrás'],
    [t('Vista'), 'cámara baja detrás del hombro: arrastra un dedo sobre la ciudad para mirar'],
  ]],
  ['🥊', 'Pelea, a pie', [
    [t('Puñete'), 'lanzar un puñete'],
    [t('Patada'), 'lanzar una patada; en el aire tras saltar, o corriendo, sale la patada con salto'],
    [t('Cubrir'), 'cubrirte de los golpes, mientras lo aprietas'],
    [t('Puñete') + ' ×3', 'combo: derecha, izquierda y gancho'],
    [t('Puñete') + ' ' + t('Patada') + ' ×2', 'combo: puñete, patada baja y patada alta'],
    [t('Patada') + ' ×3', 'combo: patada baja, patada de frente y patada alta'],
    ['De frente', 'peleando siempre miras a tu oponente: el joystick te mueve a los lados, hacia él o hacia atrás'],
    ['🕹️ Lado ×2', 'evasión rápida a ese costado; con ' + t('Puñete') + ', gancho lateral'],
    ['🕹️ Atrás ×2', 'te alejas del alcance de sus puños'],
    ['🕹️ Adelante ×2', 'te acercas de golpe; con ' + t('Puñete') + ' o ' + t('Patada') + ', golpe volador'],
    ['Tumbar', 'tres golpes seguidos a la misma persona; la patada con salto la tumba de una'],
  ]],
  ['🚗', 'Manejando', [
    ['🕹️ Joystick', 'el carro va hacia donde apuntes; en la vista de atrás, arriba acelera, a los lados gira y abajo retrocede'],
    [t('Vista'), 'cámara detrás del vehículo o desde arriba'],
    [t('Mirar atrás'), 'en la vista detrás del vehículo, ver quién te sigue mientras lo aprietas; con un toque, un momento'],
    [t('Freno'), 'frena mientras lo aprietas'],
    [t('Bajar'), 'bajarte del carro'],
    [t('Pito'), 'tocar el pito'],
    [t('Sirena'), 'sirena y luces (bomberos y ambulancia)'],
    [t('📻'), 'cambiar de emisora; su nombre sale un momento'],
  ]],
  ['🏙️', 'En la ciudad', [
    [t('🗺️ Mapa'), 'mapa de Guayaquil; también tocando el minimapa'],
    [t('⛽'), 'gasolinera: cargar, arreglar o pintar'],
    [t('🚇'), 'Metrovía y Aerovía'],
    [t('Abrir'), 'el botón grande, junto a la marca 🚪 de la misma casa: abrir la puerta; también se abre sola si caminas hacia ella'],
    [t('Ropa'), 'el botón grande, junto a la marca 👕 de la casa esquinera de Sauces 9: cambiarte de ropa'],
    [t('💼 Trabajo'), 'aparece en un camión de bomberos, una ambulancia o un taxi'],
    [t('☀ reloj'), 'tócalo para adelantar una hora'],
    [t('Zoom'), 'acercar o alejar la cámara'],
  ]],
  ['📱', 'Teléfono y misiones', [
    [t('📱'), 'abrir el teléfono; el punto rojo avisa que te escribieron'],
    [t('📋'), 'historial de misiones: ver las completadas y las que faltan, y repetir una'],
    ['👆 Toca', 'el chat para abrirlo y una respuesta para contestar'],
    ['👆 Toca', 'la escena de una misión para seguir el diálogo'],
  ]],
  ['🗺️', 'Con el mapa abierto', [
    ['☝️ Arrastra', 'para recorrer la ciudad'],
    ['🤏 Pellizca', 'para acercar o alejar'],
    ['👆 Toca', 'un punto o un lugar para marcarlo de destino'],
    [t('🚗 Ir ahí'), 'llegar al destino al instante'],
    [t('✕'), 'cerrar el mapa'],
  ]],
  ['⚙️', 'Menús y sonido', [
    [t('⚙️'), 'opciones del juego, volumen, controles y créditos'],
    [t('🔊'), 'silenciar o activar el sonido'],
    ['👆 Toca fuera', 'de un menú para cerrarlo'],
  ]],
];

const group = ([ico, title, rows]) => `<section class="cg"><h3><span>${ico}</span>${title}</h3>
  ${rows.map(([keys, what]) => `<div class="cr"><span class="ck">${keys}</span><span class="cw">${what}</span></div>`).join('')}</section>`;

const coarse = () => document.body.classList.contains('touch');

class Controls {
  constructor() {
    // sin página (pruebas en Node) no se arma nada
    this.el = typeof document !== 'undefined' && document.getElementById ? document.getElementById('ctrls') : null;
    this.isOpen = false; this.tab = 'pc'; this.back = null;
    if (!this.el) return;
    this.el.innerHTML = `<div class="sheet" role="document">
      <button class="close" data-close aria-label="Cerrar">✕</button>
      <h2>🎮 Controles y atajos</h2>
      <div class="ctabs" role="tablist">
        <button role="tab" data-tab="pc">⌨️ Teclado</button><button role="tab" data-tab="touch">👆 Táctil</button>
      </div>
      <div class="cgrid" data-pane="pc">${PC.map(group).join('')}</div>
      <div class="cgrid" data-pane="touch">${TOUCH.map(group).join('')}</div>
      <p class="ctip">Empiezas con $5: los trabajos pagan y la plata se gasta en las gasolineras. La partida se guarda sola en este navegador.</p>
      <div class="cfoot"><span class="pc-only">${k('F1')}, ${k('?')} o ${k('Esc')} cierra · ${k('←')} ${k('→')} cambian de pestaña · ${k('↑')} ${k('↓')} desplazan</span><span class="touch-only">Toca fuera o ✕ para cerrar</span></div>
    </div>`;
    this.sheet = this.el.querySelector('.sheet');
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (b) return this.setTab(b.dataset.tab);
      if (e.target.closest('[data-close]') || e.target === this.el) this.close();
    });
    // fase de captura: con la pantalla abierta ninguna otra tecla del juego (M, J, Enter…) actúa
    addEventListener('keydown', (e) => this.key(e), true);
  }

  setTab(tab) {
    this.tab = tab;
    for (const b of this.el.querySelectorAll('[data-tab]')) { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
    for (const p of this.el.querySelectorAll('[data-pane]')) p.classList.toggle('hidden', p.dataset.pane !== tab);
    this.sheet.classList.toggle('touch-tab', tab === 'touch');
  }

  canOpen() {
    if (!this.el) return false;
    // con otro panel abierto (mapa, gasolinera, Metrovía, teléfono, opciones, administración, historial) no se abre encima
    if (['map', 'shop', 'metro', 'aero', 'phone', 'opts', 'admin', 'hist', 'ropa', 'travel', 'new-confirm'].some(shown)) return false;
    if (hooks.isBusy && hooks.isBusy()) return false;
    return true;
  }

  open() {
    if (this.isOpen || !this.el) return;
    // si estaban los créditos abiertos, esta pantalla los reemplaza
    const credits = document.getElementById('info');
    if (credits && !credits.classList.contains('hidden')) document.getElementById('info-close').click();
    this.isOpen = true;
    this.back = document.activeElement;
    this.setTab(coarse() ? 'touch' : 'pc');
    this.el.classList.remove('hidden');
    this.sheet.scrollTop = 0;
    this.el.querySelector('[data-close]').focus({ preventScroll: true });
    overlayOpened();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.add('hidden');
    if (this.back && this.back.focus && document.contains(this.back) && this.back !== document.body) this.back.focus({ preventScroll: true });
    else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    this.back = null;
    overlayClosed();
  }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const toggle = e.code === 'F1' || e.key === '?';
    if (!this.isOpen) {
      if (!toggle || e.repeat || !this.canOpen()) return;
      e.preventDefault(); e.stopImmediatePropagation();
      // el ? se escribe con Shift, y Shift jugando cambia entre caminar y correr: se deshace ese cambio
      if (e.key === '?' && e.shiftKey && hooks.running && hooks.running() && hooks.flipRun) hooks.flipRun();
      this.open();
      return;
    }
    e.stopImmediatePropagation();
    if (e.code === 'Tab') {
      // el foco se queda dentro: cerrar y las dos pestañas
      const f = [...this.el.querySelectorAll('button')];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? f.length - 1 : 1) + f.length) % f.length].focus();
      return;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      const a = document.activeElement;
      if (a && this.el.contains(a) && a.tagName === 'BUTTON') return; // el botón enfocado responde solo
      e.preventDefault();
      return;
    }
    e.preventDefault();
    if (e.repeat && (toggle || e.code === 'Escape')) return;
    if (toggle || e.code === 'Escape') return this.close();
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') return this.setTab(this.tab === 'pc' ? 'touch' : 'pc');
    const s = this.sheet;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') s.scrollBy(0, 60);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') s.scrollBy(0, -60);
    else if (e.code === 'PageDown') s.scrollBy(0, s.clientHeight * 0.8);
    else if (e.code === 'PageUp') s.scrollBy(0, -s.clientHeight * 0.8);
  }
}

export const controls = new Controls();
