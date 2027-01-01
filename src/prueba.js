// Probar un vehículo desde el panel de administración: el botón «Probar» de cada uno pregunta dónde (cuatro
// calles o cuatro cerros sin calle) y si con gente y tráfico o sin nada, y te deja al volante. Este
// módulo tiene los lugares, la pregunta y los botones que se ven mientras dura la prueba; main.js la arma.
// Mientras dura se oye solo el vehículo (sin radio ni calle, audio.js), no se guarda la partida, no hay trabajos ni misiones y la policía no te busca; al cerrar el panel
// después de probar, la página se recarga y la partida sigue donde estaba.
import { CAR_TYPES, Vehicle } from './actors.js';
import { repaintCar } from './carmodels.js';
import { FireTruck } from './fire.js';
import { Ambulance } from './ambulance.js';
import { PatrolCar } from './police.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Cada lugar. En una calle: el tramo del mapa (de a hacia b), a cuántos metros de a se sale y cuánto a la derecha del eje.
// En un cerro (monte): el punto, en terreno plano y despejado, y hacia dónde queda la subida, en grados (solo: no hay
// calles cerca y no pasa nadie). Los puntos de los cerros los revisa pipeline/smoke-probar.mjs con el relieve de verdad: si cambia el relieve o el mapa, hay que volver a correrla.
export const LUGARES = [
  { id: 'lomas', name: 'Lomas de Urdesa', sub: 'Subidas y curvas', a: [-3017, -3258], b: [-2892, -3229], u: 20, der: 2.5 }, // Francisco Huerta Rendón
  { id: 'narcisa', name: 'Narcisa de Jesús', sub: 'Autopista recta', a: [38, -8282], b: [49, -8085], u: 40, der: 3.2 },
  { id: 'samborondon', name: 'Vía a Samborondón', sub: 'Avenida larga', a: [1070.5, -10341.7], b: [1076, -10446], u: 24, der: 3.6 },
  { id: 'mapasingue', name: 'Mapasingue', sub: 'Calle muy empinada', a: [-5135, -4401], b: [-5029.9, -4457.9], u: 81, der: 2 }, // Calle 17B NO: a los 40 m empieza la cuesta
  { id: 'penon', name: 'Peñón del Río', sub: 'Durán, el más suave', monte: true, p: [5960, -7432], g: 165 },
  { id: 'joya', name: 'Cerro de La Joya', sub: 'Daule, loma larga', monte: true, p: [-4150, -15427], g: 150 },
  { id: 'grande', name: 'Cerro Grande', sub: 'Durán, subida pareja', monte: true, solo: true, p: [10460, -1560], g: 300 },
  { id: 'costa', name: 'Vía a la Costa', sub: 'El más duro', monte: true, p: [-13160, -1210], g: 255 },
];
export function salida(L) {
  if (L.p) return { x: L.p[0], z: L.p[1], h: Math.atan2(Math.sin((L.g * Math.PI) / 180), Math.cos((L.g * Math.PI) / 180)) };
  const h = Math.atan2(L.b[1] - L.a[1], L.b[0] - L.a[0]), ux = Math.cos(h), uz = Math.sin(h);
  return { x: L.a[0] + ux * L.u - uz * L.der, z: L.a[1] + uz * L.u + ux * L.der, h };
}

// el vehículo tal como está en el panel: { tipo, color, name }. Los de emergencia van con su clase, para que tengan
// sus luces (y la sirena, si la tienen)
const PATRULLA = { mil_poer: 'mil', muni_dmax: 'muni', moto_policia: 'moto' };
export function creaVehiculo(world, spec, x, z, h) {
  const k = spec.tipo;
  let v;
  if (k === 'cisterna') v = new FireTruck(world, x, z, h);
  else if (k === 'ambulancia') v = new Ambulance(world, x, z, h);
  else if (PATRULLA[k] || k.startsWith('pol_')) v = new PatrolCar(world, x, z, h, PATRULLA[k] || 'pol', k);
  else v = new Vehicle(world, k, x, z, h);
  if (spec.color) repaintCar(v, spec.color);
  v.fuel = 1;
  return v;
}
export const tipoValido = (k) => !!CAR_TYPES[k];

const BLOQUEA = new Set(['KeyM', 'KeyP', 'KeyJ', 'KeyG', 'KeyB', 'Tab']); // mapa, teléfono, trabajo, gasolinera, metro, historial

export class Prueba {
  // onEmpieza(spec, lugar, conGente), onReinicia(), onVuelve(); ocupado(): hay otra pantalla encima; precarga(lugar)
  constructor(o) {
    Object.assign(this, o);
    this.activa = false; // hay una prueba en marcha (o el panel abierto después de una)
    this.isOpen = false; // la pregunta, en pantalla
    this.spec = null; this.v = null; this.en = null; // en: { L, gente } de la prueba en marcha
    this.lugar = 'lomas'; this.gente = true; // lo último que se escogió
    this.dlg = null; this.bar = null;
    // va antes que el panel (se crea primero): con la pregunta abierta, las teclas son de ella
    addEventListener('keydown', (e) => this.tecla(e), true);
  }
  get L() { return LUGARES.find((l) => l.id === this.lugar); }

  // ---------- la pregunta ----------
  pregunta(spec, aviso = '') {
    if (this.isOpen) return;
    this.antes = document.activeElement;
    this.isOpen = true;
    this.pide = spec;
    if (!this.dlg) {
      this.dlg = document.createElement('div');
      this.dlg.id = 'probar';
      document.body.appendChild(this.dlg);
      this.dlg.addEventListener('click', (e) => {
        if (e.target === this.dlg || e.target.closest('[data-no]')) return this.cierra();
        const l = e.target.closest('[data-lugar]'), g = e.target.closest('[data-gente]');
        if (l) return this.escoge(l.dataset.lugar, this.gente);
        if (g) return this.escoge(this.lugar, g.dataset.gente === '1');
        if (e.target.closest('[data-si]')) this.empieza();
      });
    }
    const cambia = this.activa && spec === this.spec && !aviso;
    if (cambia && this.en) { this.lugar = this.en.L.id; this.gente = this.en.gente; }
    this.dlg.innerHTML = `<div class="caja" role="dialog" aria-modal="true" aria-labelledby="probar-t">
      <h2 id="probar-t">${cambia ? 'Cambiar de lugar' : 'Probar'}<small>${esc(spec.name)}</small></h2>${aviso ? `<p class="mal" role="alert">${esc(aviso)}</p>` : ''}
      <p id="probar-d">¿Dónde lo quieres probar?</p>
      <div class="lugares" role="radiogroup" aria-labelledby="probar-d">${[false, true].map((m) => `<p class="grupo" role="presentation">${m ? 'Cerros, sin calle' : 'En la calle'}</p>` + LUGARES.filter((l) => !!l.monte === m).map((l) => `<button role="radio" data-lugar="${l.id}"><b>${l.name}</b><small>${l.sub}</small></button>`).join('')).join('')}</div>
      <p id="probar-g">¿Con quién alrededor?</p>
      <div class="gente" role="radiogroup" aria-labelledby="probar-g"><button role="radio" data-gente="1"><b>Con gente y tráfico</b><small data-quien></small></button><button role="radio" data-gente="0"><b>Sin nada</b><small>Todo vacío</small></button></div>
      <div class="pie"><button data-no>Cancelar</button><button data-si>${cambia ? 'Ir ahí' : 'Empezar la prueba'}</button></div></div>`;
    this.dlg.classList.remove('hidden');
    this.escoge(this.lugar, this.gente);
    this.dlg.querySelector('[data-si]').focus({ preventScroll: true });
  }
  escoge(lugar, gente) {
    this.lugar = lugar; this.gente = gente;
    for (const b of this.dlg.querySelectorAll('[role="radio"]')) {
      const on = b.dataset.lugar ? b.dataset.lugar === lugar : (b.dataset.gente === '1') === gente;
      b.setAttribute('aria-checked', on); b.classList.toggle('on', on);
    }
    this.dlg.querySelector('[data-quien]').textContent = this.L.solo ? 'Aquí no pasa nadie' : this.L.monte ? 'En las calles cercanas' : 'Peatones y otros vehículos';
    if (this.precarga) this.precarga(this.L); // el mapa de ese lugar ya va bajando mientras se escoge lo demás
  }
  cierra() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.dlg.classList.add('hidden');
    if (this.antes && this.antes.isConnected && this.antes.focus) this.antes.focus({ preventScroll: true });
    if (this.onCierra) this.onCierra();
  }
  empieza() {
    const spec = this.pide;
    this.antes = null;
    this.cierra();
    this.onEmpieza(spec, this.L, this.gente);
  }

  tecla(e) {
    if (this.isOpen) {
      e.stopImmediatePropagation();
      const c = e.code, foco = document.activeElement, dentro = this.dlg.contains(foco);
      if (c === 'Escape') { e.preventDefault(); this.cierra(); return; }
      if (c === 'Enter' || c === 'NumpadEnter') {
        e.preventDefault();
        if (e.repeat) return;
        if (dentro && foco.matches('[data-no]')) this.cierra(); else this.empieza();
        return;
      }
      if (c === 'ArrowUp' || c === 'ArrowDown' || c === 'KeyW' || c === 'KeyS') {
        e.preventDefault();
        const i = LUGARES.indexOf(this.L), n = LUGARES.length;
        this.escoge(LUGARES[(i + (c === 'ArrowUp' || c === 'KeyW' ? n - 1 : 1)) % n].id, this.gente);
      } else if (c === 'ArrowLeft' || c === 'ArrowRight' || c === 'KeyA' || c === 'KeyD') { e.preventDefault(); this.escoge(this.lugar, !this.gente); }
      else if (/^(Digit|Numpad)[1-8]$/.test(c)) { e.preventDefault(); this.escoge(LUGARES[+c.slice(-1) - 1].id, this.gente); }
      else if (c === 'Tab') { // el foco no se sale de la pregunta
        const f = [...this.dlg.querySelectorAll('button')], i = f.indexOf(foco);
        e.preventDefault();
        f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      }
      return;
    }
    if (!this.activa || this.ocupado()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = /^(Digit|Numpad)[1-3]$/.test(e.code) ? +e.code.slice(-1) : 0;
    if (k) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.accion(k); }
    else if (BLOQUEA.has(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }

  // ---------- los botones de la prueba ----------
  accion(k) {
    if (!this.activa || this.isOpen || this.ocupado()) return;
    if (k === 1) this.onReinicia();
    else if (k === 2) this.pregunta(this.spec);
    else this.onVuelve();
  }
  barra(on) {
    document.body.classList.toggle('probando', on);
    if (on && !this.bar) {
      this.bar = document.createElement('div');
      this.bar.id = 'prueba-bar';
      this.bar.setAttribute('role', 'group');
      this.bar.setAttribute('aria-label', 'Prueba de vehículo');
      this.bar.innerHTML = [['Reiniciar', '', '↺'], ['Cambiar', ' lugar', '📍'], ['', 'Volver al ', '🛠️', 'Admin']]
        .map(([t, l, i, f = ''], n) => `<button data-n="${n + 1}"><kbd>${n + 1}</kbd><i aria-hidden="true">${i}</i><span>${t}${l}${f}</span></button>`).join('');
      this.bar.addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) { b.blur(); this.accion(+b.dataset.n); } });
      document.getElementById('hud').appendChild(this.bar);
    }
    if (this.bar) this.bar.classList.toggle('hidden', !on);
  }
}
