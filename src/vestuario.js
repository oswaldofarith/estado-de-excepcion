// La ropa del protagonista: la chaqueta de cuero de siempre y cuatro conjuntos más (fútbol, casual, terno y ejercicio).
// Se cambia junto al portón de la casa esquinera de Sauces 9 (casar7.js), a unos pasos del punto de partida: a pie junto a la
// marca, E (o el botón grande, que ahí dice «Ropa») abre el ropero y el juego se pausa mientras escoges.
// Cada conjunto es una malla con los mismos huesos que la de siempre (public/ropa, hechas por pipeline/ropa): solo se baja y
// se dibuja el que lleva puesto, y al cambiarse se suelta el anterior. Lo escogido va en la partida guardada (save.js).
// En el teclado: flechas o W/S para escoger, Enter o Espacio (o el número) para ponérselo, E o Esc cierran.
import * as THREE from 'three';
import { cortaRopa, visteHeroe } from './hero.js';
import { ROPERO } from './casar7.js';
import { JobMarks } from './jobmarks.js';

export const ROPA = [
  { id: 'chaqueta', nombre: 'Chaqueta de cuero', nota: 'La de siempre: camisa estampada, jean y botas' },
  { id: 'futbol', nombre: 'Uniforme de fútbol', nota: 'Camiseta amarilla, pantaloneta negra, medias largas y pupillos' },
  { id: 'casual', nombre: 'Casual', nota: 'Camiseta básica, pantalón de vestir y sneakers blancos' },
  { id: 'terno', nombre: 'Terno ejecutivo', nota: 'Terno moderno con corbata vino' },
  { id: 'workout', nombre: 'Ropa de ejercicio', nota: 'Camiseta deportiva, calentador, gorra y zapatos para correr' },
];
const BASE = './ropa/';

const bajada = async (id) => {
  const r = await fetch(BASE + id + '.json');
  if (!r.ok) throw new Error(r.status);
  const D = await r.json();
  return cortaRopa(D, await new THREE.TextureLoader().loadAsync('data:image/webp;base64,' + D.tex));
};

export class Vestuario {
  constructor({ player, scene, lm, alCrear, onChange, onOpen, onClose, isBusy, baja = bajada }) {
    Object.assign(this, { player, alCrear, onChange, onOpen, onClose, isBusy, baja });
    this.id = 'chaqueta'; // la que lleva puesta
    this.ropa = null; // su malla y su textura (null: la chaqueta, que viene con el juego)
    this.pide = 0; this.listo = Promise.resolve(true);
    this.isOpen = false; this.sel = 0; this.aviso = ''; this.espera = null;
    if (lm) lm.info.push({ key: 'ropero', name: 'Ropero de Sauces 9', desc: 'Junto al portón de la casa esquinera te cambias de ropa: acércate a pie a la marca y presiona E, o toca «Ropa».', r: 9, x: ROPERO.x, z: ROPERO.z, short: 'Ropa', kind: 'ropa' });
    if (typeof document === 'undefined') return;
    this.marca = scene ? new JobMarks(scene) : null;
    this.el = document.getElementById('ropa');
    // El botón grande abre el ropero al poner el dedo: ese mismo toque, al levantarlo, no escoge ni cierra nada
    if (this.el) this.el.addEventListener('pointerdown', () => { this.toque = true; });
    if (this.el) this.el.addEventListener('click', (e) => {
      if (!this.toque && e.detail) return;
      const b = e.target.closest('[data-id]');
      if (b) return this.escoge(b.dataset.id);
      if (e.target === this.el || e.target.closest('[data-close]')) this.close();
    });
    addEventListener('keydown', (e) => this.key(e), true);
  }

  // Le pone un conjunto. Devuelve si pudo: sin conexión se queda con lo que llevaba
  pon(id) {
    const r = ROPA.find((x) => x.id === id);
    if (!r) return Promise.resolve(false);
    const n = ++this.pide;
    return (this.listo = (async () => {
      let ropa = null;
      if (id !== 'chaqueta' && id === this.id) return true;
      if (id !== 'chaqueta') try { ropa = await this.baja(id); } catch (e) { console.warn('ropa', id, e); return false; }
      if (n !== this.pide) { if (ropa) ropa.dispose(); return false; } // mientras bajaba escogió otra
      const vieja = this.ropa;
      if (ropa) ropa.id = id;
      this.ropa = ropa; this.id = id;
      visteHeroe(this.player.mesh, ropa);
      if (ropa && this.alCrear) this.alCrear(this.player.mesh);
      if (vieja) vieja.dispose();
      return true;
    })());
  }

  // cada cuadro: ¿está a pie junto a la marca? Lo usan keyboard.js (E), hud.js (la pista) y el botón grande
  update(dt, camera) {
    const p = this.player, d = Math.hypot(p.pos.x - ROPERO.x, p.pos.z - ROPERO.z);
    p.nearRopa = d < ROPERO.r && !p.vehicle && !p.entering && !p.leaving && !p.noCar;
    const m = this.marca;
    if (!m) return;
    if (d < 45) { if (!m.kind) m.show('ropa', ROPERO.x, ROPERO.z, 2, '👕'); m.update(dt, camera, p.pos); } else if (m.kind) m.hide();
  }

  // ---------- el ropero ----------
  get touch() { return document.body.classList.contains('touch'); }
  open() {
    if (this.isOpen || !this.el || (this.isBusy && this.isBusy())) return;
    this.isOpen = true; this.toque = false; this.aviso = ''; this.espera = null;
    this.sel = Math.max(0, ROPA.findIndex((r) => r.id === this.id));
    this.paint();
    this.el.classList.remove('hidden');
    if (this.onOpen) this.onOpen();
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.add('hidden');
    if (this.onClose) this.onClose();
  }
  key(e) {
    if (!this.isOpen || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const c = e.code, n = /^(Digit|Numpad)([1-9])$/.exec(c), N = ROPA.length;
    if (c === 'ArrowDown' || c === 'KeyS') { this.sel = (this.sel + 1) % N; return this.paint(); }
    if (c === 'ArrowUp' || c === 'KeyW') { this.sel = (this.sel + N - 1) % N; return this.paint(); }
    if (e.repeat) return;
    if (c === 'Escape' || c === 'KeyE') return this.close();
    if (n && +n[2] <= N) return this.escoge(ROPA[+n[2] - 1].id);
    if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') return this.escoge(ROPA[this.sel].id);
  }
  async escoge(id) {
    if (this.espera) return;
    this.sel = ROPA.findIndex((r) => r.id === id);
    if (id === this.id) return this.close();
    this.espera = id; this.aviso = ''; this.paint();
    const ok = await this.pon(id);
    this.espera = null;
    if (ok) { this.close(); if (this.onChange) this.onChange(ROPA[this.sel]); return; }
    this.aviso = 'No se pudo traer esa ropa. Revisa tu conexión y vuelve a intentar.';
    if (this.isOpen) this.paint();
  }
  paint() {
    this.el.innerHTML = `<div class="sheet"><button type="button" class="close" data-close aria-label="Cerrar">✕</button>
      <h2>👕 Cambiarte de ropa</h2>
      ${this.aviso ? `<p class="r-aviso" role="alert">${this.aviso}</p>` : ''}
      <div class="r-lista">${ROPA.map((r, i) => `<button type="button" data-id="${r.id}" class="r-fila${r.id === this.id ? ' puesta' : ''}${i === this.sel && !this.touch ? ' sel' : ''}"${this.espera ? ' disabled' : ''}>
        <i style="background-image:url(${BASE}mini.webp);background-position:${i * 25}% 0"></i>
        <span class="r-txt"><b>${this.touch ? '' : `<kbd>${i + 1}</kbd> `}${r.nombre}</b><small>${r.nota}</small></span>
        <em>${this.espera === r.id ? 'Un momento…' : r.id === this.id ? 'Puesta' : ''}</em></button>`).join('')}</div>
      ${this.touch ? '' : '<p class="r-pie">Flechas y Enter para ponértela · Esc para cerrar</p>'}</div>`;
    const s = this.el.querySelector('.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
  }

  // ---------- la partida ----------
  save() { return { id: this.id }; }
  load(d) { if (d && ROPA.some((r) => r.id === d.id)) this.pon(d.id); }
}
