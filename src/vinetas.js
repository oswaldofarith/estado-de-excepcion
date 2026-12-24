// Las viñetas de «Las Cafivas»: imágenes de cómic que ya traen los diálogos, una tras otra, a pantalla completa.
//  · En horizontal se ve la página entera. En un celular vertical, cuadro por cuadro, para que las letras se lean.
//  · Enter, Espacio, clic o un toque: la siguiente. ← vuelve una. Esc o «Saltar»: termina la secuencia.
//  · Mientras están abiertas el juego se pausa, igual que con una escena de diálogo (talk.js: isOpen).
import { VINETAS } from './story.js';

const GUARDA = 450; // ms sin hacer caso a los toques al abrir (vienes de estar golpeando o manejando)
const CAMBIO = 160;

export class Vinetas {
  constructor(talk) {
    this.talk = talk; talk.vin = this;
    this.el = null; this.lista = null; this.i = 0; this.done = null; this.set = null; this.t0 = 0;
    this.imgs = new Map();
    addEventListener('keydown', (e) => {
      if (!this.lista) return;
      e.stopImmediatePropagation();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (['Enter', 'NumpadEnter', 'Space', 'KeyE', 'ArrowRight', 'ArrowDown'].includes(e.code)) { e.preventDefault(); if (!e.repeat) this.sigue(); }
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') { e.preventDefault(); if (!e.repeat) this.atras(); }
      else if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) this.salta(); }
      else if (e.code === 'Tab') e.preventDefault();
    }, true);
    addEventListener('resize', () => { if (this.lista) this.reencuadra(); });
  }

  get isOpen() { return !!this.lista; }
  // la imagen n que se está viendo (para las pruebas)
  get actual() { return this.lista ? this.lista[this.i].n : 0; }

  // las baja antes de que hagan falta
  precarga(set, ns) {
    const S = VINETAS[set];
    for (const n of ns) {
      const url = `${S.dir}${n}.webp`;
      if (this.imgs.has(url) || typeof Image === 'undefined') continue;
      const im = new Image(); im.decoding = 'async'; im.src = url;
      im.onerror = () => this.imgs.delete(url);
      this.imgs.set(url, im);
    }
  }

  build() {
    if (this.el) return;
    const el = document.createElement('div');
    el.id = 'vin'; el.className = 'hidden';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Viñetas de la misión');
    el.innerHTML = `<div class="vin-vista"><img alt="" draggable="false"><p class="vin-texto"></p></div>
      <div class="vin-pie"><span class="vin-n"></span><span class="vin-sig"></span><button type="button" class="vin-salta">Saltar ⏭</button></div>`;
    document.body.appendChild(el);
    this.el = el;
    this.img = el.querySelector('img'); this.txt = el.querySelector('.vin-texto');
    this.num = el.querySelector('.vin-n'); this.sig = el.querySelector('.vin-sig');
    this.img.addEventListener('load', () => el.classList.remove('carga', 'falla'));
    // sin imagen (se cayó la conexión): queda contado en palabras y se puede seguir
    this.img.addEventListener('error', () => { if (this.img.getAttribute('src')) { el.classList.remove('carga'); el.classList.add('falla'); } });
    el.querySelector('.vin-salta').addEventListener('click', (e) => { e.stopPropagation(); this.salta(); });
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('.vin-salta')) return; e.preventDefault(); this.sigue(); });
  }

  vertical() { return innerWidth < innerHeight * 0.95; }
  pasos(ns) {
    const S = VINETAS[this.set], out = [];
    for (const n of ns) {
      if (this.vertical()) for (const p of S[n].p) out.push({ n, p });
      else out.push({ n, p: null });
    }
    return out;
  }

  // set: qué juego de imágenes; ns: cuáles y en qué orden; done: al terminar
  open(set, ns, { done = null } = {}) {
    this.build();
    this.set = set; this.ns = ns; this.done = done;
    this.lista = this.pasos(ns); this.i = 0;
    this.precarga(set, ns);
    this.el.classList.remove('hidden');
    document.body.classList.add('talk-on');
    if (this.talk.onOpen) this.talk.onOpen();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    this.t0 = performance.now() + GUARDA;
    this.pinta();
  }

  pinta() {
    const S = VINETAS[this.set], { n } = this.lista[this.i], url = `${S.dir}${n}.webp`;
    if (this.img.dataset.n !== this.set + n) {
      this.img.dataset.n = this.set + n;
      this.el.classList.remove('falla');
      this.el.classList.add('carga');
      this.img.src = url; this.img.alt = S[n].t; this.txt.textContent = S[n].t;
      if (this.img.complete && this.img.naturalWidth) this.el.classList.remove('carga');
    }
    this.encuadra();
    const N = this.lista.length;
    this.num.textContent = N > 1 ? `${this.i + 1} de ${N}` : '';
    this.sig.textContent = document.body.classList.contains('touch') ? 'Toca para seguir ▶' : 'Enter o clic para seguir ▶';
  }

  // la página completa, o solo un cuadro (lo demás se recorta)
  encuadra() {
    const S = VINETAS[this.set], { p } = this.lista[this.i], im = this.img;
    const pie = 46, vw = innerWidth, vh = innerHeight - pie;
    const [a, b, c, d] = p || [0, 0, 1, 1];
    const w = (c - a) * S.w, h = (d - b) * S.h, k = Math.min((vw - (p ? 12 : 0)) / w, (vh - (p ? 12 : 0)) / h);
    im.style.width = `${S.w * k}px`; im.style.height = `${S.h * k}px`;
    im.style.left = `${vw / 2 - ((a + c) / 2) * S.w * k}px`;
    im.style.top = `${vh / 2 - ((b + d) / 2) * S.h * k}px`;
    im.style.clipPath = p ? `inset(${b * 100}% ${(1 - c) * 100}% ${(1 - d) * 100}% ${a * 100}%)` : '';
  }
  // al girar el teléfono se queda en la misma imagen
  reencuadra() {
    const n = this.lista[this.i].n;
    this.lista = this.pasos(this.ns);
    this.i = Math.max(0, this.lista.findIndex((x) => x.n === n));
    this.pinta();
  }

  sigue() {
    if (!this.lista || performance.now() < this.t0) return;
    this.t0 = performance.now() + CAMBIO;
    if (this.i + 1 >= this.lista.length) return this.close();
    this.i++; this.pinta();
  }
  atras() { if (this.lista && this.i > 0) { this.i--; this.pinta(); } }
  salta() { if (this.lista && performance.now() >= this.t0) this.close(); }

  close() {
    if (!this.lista) return;
    this.lista = null;
    this.el.classList.add('hidden');
    document.body.classList.remove('talk-on');
    const done = this.done; this.done = null;
    if (this.talk.onClose) this.talk.onClose();
    if (done) done();
  }
}
