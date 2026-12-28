// Escenas de diálogo de las misiones (missions.js): una pantalla encima del juego, en estilo cómic,
// con el retrato de quien habla, su nombre y el texto, que se escribe letra por letra.
//  · A la izquierda va el protagonista (Tú) y a la derecha la otra persona; el que habla se ilumina.
//  · El narrador ('narra') sale en un recuadro al centro, sin retrato.
//  · Enter, Espacio, clic o un toque: completa la línea o pasa a la siguiente. Esc o «Saltar»: termina la escena.
//  · De fondo va una postal de Guayaquil (postales.js), con una sombra abajo para que el texto se lea.
// Mientras la escena está abierta, el juego se pausa (main.js) y las teclas son solo de la escena.
import { CHARACTERS } from './story.js';
import { portraitURL } from './portraits.js';
import { postalURL } from './postales.js';

const CPS = 46; // letras por segundo
const escapeHTML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const urls = {};
export function portraitOf(id) {
  if (urls[id]) return urls[id];
  const c = CHARACTERS[id];
  if (!c) return '';
  urls[id] = c.img ? c.img : portraitURL(id, { ...c.look, alt: c.name });
  return urls[id];
}
// la foto de perfil, para los círculos pequeños (chats de QuéFue, historial): un recorte de la cara, si lo tiene
export const fotoOf = (id) => (CHARACTERS[id] && CHARACTERS[id].foto) || portraitOf(id);

export class Talk {
  constructor() {
    this.el = null;
    this.lines = null; this.i = 0; this.shown = 0; this.full = '';
    this.done = null; this.raf = 0; this.t0 = 0;
    this.onOpen = null; this.onClose = null; // main.js: pausa y retoma el juego
    // en la fase de captura, para que ninguna otra tecla del juego (J, M, G…) actúe con la escena abierta
    addEventListener('keydown', (e) => {
      if (!this.lines) return;
      e.stopImmediatePropagation();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (['Enter', 'NumpadEnter', 'Space', 'KeyE', 'ArrowRight', 'ArrowDown'].includes(e.code)) { e.preventDefault(); if (!e.repeat) this.advance(); }
      else if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); this.close(); }
      else if (['ArrowUp', 'ArrowLeft', 'Tab'].includes(e.code)) e.preventDefault();
    }, true);
  }

  // también cuentan las viñetas de «Las Cafivas» (vinetas.js), que pausan el juego igual que una escena
  get isOpen() { return !!this.lines || !!(this.vin && this.vin.isOpen); }

  build() {
    if (this.el) return;
    const el = document.createElement('div');
    el.id = 'talk';
    el.className = 'hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Escena de la misión');
    el.innerHTML = `
      <picture class="tk-bg"><source media="(max-aspect-ratio: 4/5)"><img alt="" draggable="false"></picture>
      <div class="tk-shade"></div>
      <div class="tk-top"><span class="tk-chip"></span><span class="tk-postal"></span><button type="button" class="tk-skip">Saltar ⏭</button></div>
      <div class="tk-stage">
        <figure class="tk-fig tk-left"><div class="tk-frame"><img alt="" draggable="false"></div><figcaption></figcaption></figure>
        <figure class="tk-fig tk-right"><div class="tk-frame"><img alt="" draggable="false"></div><figcaption></figcaption></figure>
      </div>
      <div class="tk-box" aria-live="polite">
        <div class="tk-name"><b></b><small></small></div>
        <p class="tk-text"></p>
        <div class="tk-next"><span class="tk-arrow">▶</span><span class="tk-key"></span></div>
      </div>`;
    document.body.appendChild(el);
    this.el = el;
    this.chip = el.querySelector('.tk-chip');
    this.bg = el.querySelector('.tk-bg'); this.bgSrc = el.querySelector('.tk-bg source'); this.bgImg = el.querySelector('.tk-bg img');
    this.postalEl = el.querySelector('.tk-postal');
    this.bgImg.addEventListener('load', () => this.bg.classList.add('on'));
    this.bgImg.addEventListener('error', () => this.bg.classList.remove('on'));
    this.figL = el.querySelector('.tk-left'); this.figR = el.querySelector('.tk-right');
    this.box = el.querySelector('.tk-box');
    this.nameEl = el.querySelector('.tk-name b'); this.roleEl = el.querySelector('.tk-name small');
    this.textEl = el.querySelector('.tk-text');
    this.keyEl = el.querySelector('.tk-key');
    el.querySelector('.tk-skip').addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    // tocar o hacer clic en cualquier parte avanza
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('.tk-skip')) return; e.preventDefault(); this.advance(); });
  }

  // la postal de fondo (o ninguna, con el fondo oscuro de siempre)
  setPostal(p) {
    const id = p ? p.id : '';
    this.el.classList.toggle('has-postal', !!p);
    this.postalEl.textContent = p ? `📮 ${p.name}` : '';
    if (this.bg.dataset.id === id) return;
    this.bg.dataset.id = id;
    this.bg.classList.remove('on');
    if (!p) { this.bgSrc.removeAttribute('srcset'); this.bgImg.removeAttribute('src'); return; }
    this.bgSrc.srcset = postalURL(p, true);
    this.bgImg.style.objectPosition = p.focus || '50% 45%';
    this.bgImg.alt = `Postal de Guayaquil: ${p.name}`;
    this.bgImg.src = postalURL(p);
    if (this.bgImg.complete && this.bgImg.naturalWidth) this.bg.classList.add('on');
  }

  // abre una escena: lines = [[quién, texto], …]; title: nombre de la misión; postal: fondo; done: al terminar
  open(lines, { title = '', done = null, postal = null } = {}) {
    const ls = (lines || []).filter((l) => l && l[1]);
    if (!ls.length) { if (done) done(); return; }
    this.build();
    this.lines = ls; this.i = -1; this.done = done;
    this.chip.textContent = title;
    this.chip.classList.toggle('hidden', !title);
    this.setPostal(postal);
    // los dos que conversan en esta escena: Tú a la izquierda, y a la derecha la primera otra persona que habla
    this.left = 'tu';
    this.right = null;
    this.el.classList.remove('hidden');
    document.body.classList.add('talk-on');
    if (this.onOpen) this.onOpen();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    this.next();
  }

  next() {
    this.i++;
    if (this.i >= this.lines.length) return this.close();
    const [who, text] = this.lines[this.i];
    const narr = who === 'narra' || !CHARACTERS[who];
    this.el.classList.toggle('narra', narr);
    if (!narr && who !== 'tu') this.right = who;
    // retratos: si nadie más habló aún, a la derecha queda la próxima persona que va a hablar
    if (!this.right) {
      const nx = this.lines.slice(this.i).find((l) => l[0] !== 'tu' && l[0] !== 'narra' && CHARACTERS[l[0]]);
      if (nx) this.right = nx[0];
    }
    this.setFig(this.figL, this.left, who === this.left);
    this.setFig(this.figR, this.right, who === this.right && who !== 'tu');
    this.el.classList.toggle('solo', !this.right);
    const c = CHARACTERS[who];
    this.nameEl.textContent = narr ? '' : c.name;
    this.roleEl.textContent = narr ? '' : c.role || '';
    this.box.dataset.side = narr ? 'mid' : who === 'tu' ? 'left' : 'right';
    this.full = text;
    this.shown = 0;
    this.textEl.textContent = '';
    this.t0 = performance.now();
    this.keyEl.textContent = document.body.classList.contains('touch') ? 'Toca para seguir' : 'Enter';
    this.el.classList.remove('ready');
    cancelAnimationFrame(this.raf);
    const tick = (now) => {
      if (!this.lines) return;
      const n = Math.min(this.full.length, Math.floor(((now - this.t0) / 1000) * CPS));
      if (n !== this.shown) { this.shown = n; this.textEl.textContent = this.full.slice(0, n); }
      if (n < this.full.length) this.raf = requestAnimationFrame(tick);
      else this.el.classList.add('ready');
    };
    this.raf = requestAnimationFrame(tick);
  }

  setFig(fig, id, active) {
    if (!id || !CHARACTERS[id]) { fig.classList.add('hidden'); return; }
    fig.classList.remove('hidden');
    const img = fig.querySelector('img');
    const src = portraitOf(id);
    if (img.dataset.id !== id) { img.dataset.id = id; img.src = src; img.alt = CHARACTERS[id].name; }
    fig.dataset.id = id;
    fig.classList.toggle('framed', !!CHARACTERS[id].framed);
    fig.querySelector('figcaption').textContent = CHARACTERS[id].name;
    fig.classList.toggle('on', !!active);
  }

  // Enter o toque: si la línea aún se escribe, la completa; si no, la siguiente
  advance() {
    if (!this.lines) return;
    if (this.shown < this.full.length) {
      cancelAnimationFrame(this.raf);
      this.shown = this.full.length;
      this.textEl.textContent = this.full;
      this.el.classList.add('ready');
      return;
    }
    this.next();
  }

  close() {
    if (!this.lines) return;
    cancelAnimationFrame(this.raf);
    this.lines = null;
    this.el.classList.add('hidden');
    document.body.classList.remove('talk-on');
    const done = this.done;
    this.done = null;
    if (this.onClose) this.onClose();
    if (done) done();
  }
}

export { escapeHTML };
