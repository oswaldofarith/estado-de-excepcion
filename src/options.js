// Menú de opciones del juego: tecla O o el botón ⚙️ de la esquina. El juego se pausa mientras está abierto.
// Cada opción es un interruptor de sí o no que se guarda en este navegador (localStorage 'gye-opciones'),
// aparte de la partida: «Partida nueva» no la borra, y con ?en= (lugares de prueba) también se lee.
//
// PARA SUMAR UNA OPCIÓN: agrégala a OPTIONS (clave, ícono, nombre, qué pasa encendida y apagada, valor
// de fábrica) y léela con prefs.<clave> donde haga falta. options.onChange(clave, valor) avisa al cambiar.
// En el teclado: flechas o W/S para moverse, Enter o Espacio para cambiarla (o el número), O o Esc cierran.
//
// VOLUMEN: debajo de los interruptores van las barras de volumen (general, carro, calle, radio y música). La lista y los
// valores los pone el juego en options.volume = { items, get(clave), set(clave, 0 a 100) } (audio.js los guarda
// aparte, en 'gye-volumen'). Con el teclado, las flechas izquierda y derecha suben y bajan la barra elegida.

import { controls } from './controls.js';

export const OPTIONS = [
  {
    key: 'gasto', icon: '⛽', label: 'Gasto de combustible y batería', def: true,
    on: 'El carro que manejas gasta gasolina, diésel o batería al andar; sin carga no acelera.',
    off: 'Ningún carro gasta: el tanque o la batería se quedan como están y nunca te quedas varado.',
  },
  {
    key: 'lluvia', icon: '🌧️', label: 'Lluvia de invierno', def: true,
    on: 'De diciembre a mayo caen aguaceros en la tarde o la noche y las calles quedan mojadas; en verano, a veces garúa en la mañana.',
    off: 'Nunca llueve: el cielo sigue despejado y las calles secas.',
  },
  {
    key: 'carros3d', icon: '🚘', label: 'Carros reales de cerca', def: true,
    on: 'Los carros que tienes cerca se ven con modelos 3D detallados de los carros de verdad; se bajan cuando te acercas.',
    off: 'Todos los carros usan los modelos sencillos del juego: baja menos datos y va más fluido en celulares viejos.',
  },
];

const KEY = 'gye-opciones';
const escapeHTML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// valores actuales (los de fábrica, y encima lo guardado)
export const prefs = Object.fromEntries(OPTIONS.map((o) => [o.key, o.def]));
try {
  const saved = JSON.parse(globalThis.localStorage.getItem(KEY) || '{}');
  for (const o of OPTIONS) if (saved && typeof saved[o.key] === 'boolean') prefs[o.key] = saved[o.key];
} catch { /* sin almacenamiento o dato roto: quedan los de fábrica */ }

function store() {
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); return true; } catch { return false; }
}

// otros paneles que, abiertos, no dejan abrir este (mapa, pantalla de inicio, gasolinera, Metrovía, teléfono, administración)
const BLOCKERS = ['map', 'start', 'shop', 'metro', 'phone', 'admin'];
const blocked = () => BLOCKERS.some((id) => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); });

export class Options {
  constructor({ onOpen, onClose, isBusy } = {}) {
    this.onOpen = onOpen; this.onClose = onClose; this.isBusy = isBusy; // isBusy: () => true si otra escena tapa (diálogos)
    this.onChange = null;
    this.volume = null; // { items: [{ key, icon, label }], get: (k) => 0..100, set: (k, v) => guardó }
    this.credits = null; // () => [{ id, title, author, license, url }] (car3d.js); los créditos se ven en la pantalla de Créditos
    this.isOpen = false; this.sel = 0;
    this.el = document.getElementById('opts');
    this.btn = document.getElementById('btn-opts');
    this.enabled = false; // se habilita cuando el juego arranca
    if (this.btn) this.btn.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    // las barras de volumen: al arrastrar no se repinta la hoja (se soltaría la barra), solo cambia el número
    if (this.el) this.el.addEventListener('input', (e) => {
      const r = e.target.closest && e.target.closest('[data-vol]');
      if (!r) return;
      this.sel = OPTIONS.length + this.vols.findIndex((v) => v.key === r.dataset.vol);
      this.setVol(r.dataset.vol, +r.value, false);
      const row = r.closest('.opt-vol'), out = row && row.querySelector('output');
      if (out) out.textContent = this.volLabel(+r.value);
      r.style.setProperty('--v', `${+r.value}%`);
    });
    if (this.el) this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-opt]');
      if (b) { this.sel = +b.dataset.opt; return this.toggle(OPTIONS[this.sel].key); }
      // «Controles» y «Créditos» cierran las opciones y abren su pantalla (controls.js, start.js)
      const go = e.target.closest('[data-go]');
      if (go) { this.close(); return go.dataset.go === 'controles' ? controls.open() : document.getElementById('btn-info').click(); }
      if (e.target.closest('[data-close]') || e.target === this.el) this.close();
    });
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!this.isOpen) {
        if (e.code === 'KeyO' && !e.repeat && this.enabled && !blocked() && !(this.isBusy && this.isBusy())) { e.preventDefault(); e.stopImmediatePropagation(); this.open(); }
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat && (e.code === 'KeyO' || e.code === 'Escape')) return;
      if (e.code === 'Escape' || e.code === 'KeyO') return this.close();
      if (e.code === 'F1') { if (!e.repeat) { this.close(); controls.open(); } return; } // la ayuda del pie lo ofrece
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (n && +n[2] <= OPTIONS.length) { this.sel = +n[2] - 1; return this.toggle(OPTIONS[this.sel].key); }
      const total = OPTIONS.length + this.vols.length;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { this.sel = (this.sel + total - 1) % total; return this.paint(); }
      if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'Tab') { this.sel = (this.sel + 1) % total; return this.paint(); }
      if (this.sel >= OPTIONS.length) { // una barra de volumen: izquierda baja, derecha sube
        const v = this.vols[this.sel - OPTIONS.length];
        const d = e.code === 'ArrowLeft' || e.code === 'KeyA' ? -10 : e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' ? 10 : 0;
        if (d && v) this.setVol(v.key, this.volume.get(v.key) + d, true);
        return;
      }
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') return this.toggle(OPTIONS[this.sel].key);
    }, true);
  }

  open() {
    if (this.isOpen || !this.el || !this.enabled) return;
    this.isOpen = true;
    this.saveFailed = false;
    this.paint();
    this.el.classList.remove('hidden');
    if (this.btn) this.btn.classList.add('on');
    if (this.onOpen) this.onOpen();
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.add('hidden');
    if (this.btn) this.btn.classList.remove('on');
    if (this.onClose) this.onClose();
  }

  set(key, value) {
    if (!(key in prefs) || prefs[key] === !!value) return;
    prefs[key] = !!value;
    if (!store()) this.saveFailed = true;
    if (this.onChange) this.onChange(key, prefs[key]);
  }
  toggle(key) { this.set(key, !prefs[key]); if (this.isOpen) this.paint(); }

  get vols() { return this.volume ? this.volume.items : []; }
  volLabel(v) { return v <= 0 ? 'Sin sonido' : `${v} %`; }
  setVol(key, value, repaint) {
    if (!this.volume) return;
    const v = Math.max(0, Math.min(100, Math.round(value / 10) * 10));
    if (v === this.volume.get(key)) return;
    if (this.volume.set(key, v) === false) this.saveFailed = true;
    if (repaint && this.isOpen) this.paint();
  }

  paint() {
    if (!this.el) return;
    const touch = document.body.classList.contains('touch');
    const rows = OPTIONS.map((o, i) => {
      const on = !!prefs[o.key];
      return `<button class="opt-row${i === this.sel && !touch ? ' sel' : ''}" data-opt="${i}" role="switch" aria-checked="${on}">
        ${touch ? '' : `<kbd>${i + 1}</kbd>`}<span class="ico">${o.icon}</span>
        <span class="txt"><b>${escapeHTML(o.label)}</b><small>${escapeHTML(on ? o.on : o.off)}</small></span>
        <span class="sw${on ? ' on' : ''}" aria-hidden="true"><i></i></span><span class="state">${on ? 'Encendido' : 'Apagado'}</span></button>`;
    }).join('');
    const vols = this.vols.map((o, i) => {
      const v = this.volume.get(o.key);
      return `<label class="opt-vol${OPTIONS.length + i === this.sel && !touch ? ' sel' : ''}"><span class="ico">${o.icon}</span>
        <span class="txt"><b>${escapeHTML(o.label)}</b><input type="range" min="0" max="100" step="10" value="${v}" data-vol="${o.key}" style="--v:${v}%" aria-label="${escapeHTML(o.label)}"></span>
        <output>${this.volLabel(v)}</output></label>`;
    }).join('');
    this.el.innerHTML = `<div class="sheet"><button class="close" data-close aria-label="Cerrar">✕</button>
      <h2>⚙️ Opciones</h2>
      <div class="sub">El juego está en pausa. Tus opciones se guardan en este navegador.</div>
      ${rows}
      ${vols ? `<h3 class="opt-h">🔊 Volumen</h3>${this.volume.muted && this.volume.muted() ? `<div class="opt-mute">El sonido está apagado: enciéndelo con ${touch ? 'el botón 🔇' : 'la tecla <kbd>N</kbd> o el botón 🔇'} para oír los cambios.</div>` : ''}${vols}` : ''}
      <div class="opt-links"><button data-go="controles">🎮 Controles y atajos</button><button data-go="creditos">📜 Créditos</button></div>
      ${this.saveFailed ? '<div class="warn">Este navegador no deja guardar: la opción vale hasta que cierres el juego.</div>' : ''}
      <div class="foot">${touch ? 'Toca un interruptor para cambiarlo · toca fuera para cerrar' : '<kbd>Enter</kbd> o el número cambia la opción · <kbd>←</kbd> <kbd>→</kbd> volumen · <kbd>O</kbd> o <kbd>Esc</kbd> cierra · <kbd>F1</kbd> controles'}</div></div>`;
  }
}
