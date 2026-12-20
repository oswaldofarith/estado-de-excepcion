// Viajar en la Aerovía: a pie junto a la estación de Av. Quito y 9 de Octubre, la de Los 4 Mosqueteros o la de
// Durán, B (o el botón 🚇) abre el menú con las tres estaciones. Se escoge dónde bajarse, se paga el pasaje y el
// personaje aparece al pie de la torre de esa estación; mientras tanto se ve la escena de la cabina sobre el río.
// El reloj avanza lo que dura el viaje (17 minutos de punta a punta, según OSM). El Deepal se queda donde estaba.
// MetroRide (metroride.js) le pasa la tecla B y el botón cuando el personaje está junto a una de estas estaciones.
import { money$ } from './economy.js';
import { AERO_STOPS, AERO_BLUE } from './aerovia.js';

export const AERO_FARE = 0.7; // pasaje de la Aerovía (dólares)
const LINE_MIN = 17; // minutos de punta a punta (aerialway:duration en OSM)
const WAIT = 2; // minutos de espera en la estación
const NEAR = 8; // a cuántos metros de la sala (o de la torre) se puede abrir el menú
const escapeHTML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class AeroRide {
  constructor(frames, { wallet, daynight, onRide, canRide, onOpen }) {
    // las estaciones a donde se viaja, en el orden del cable (del centro a Durán)
    this.frames = frames;
    this.stops = frames.filter((f) => f.stop).sort((a, b) => a.sa - b.sa);
    const all = frames.map((f) => f.sa);
    this.span = all.length > 1 ? Math.max(...all) - Math.min(...all) : 1;
    this.wallet = wallet; this.daynight = daynight; this.onRide = onRide; this.canRide = canRide; this.onOpen = onOpen;
    this.hud = null; this.player = null; this.el = null;
    this.isOpen = false; this.at = null; this.from = null; this.sel = 0; this.t = 0;
    addEventListener('keydown', (e) => {
      if (!this.isOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyB') return; // la B la maneja MetroRide (abre y cierra este menú)
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape') return this.close();
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (n && +n[2] <= this.stops.length) { const k = +n[2] - 1; if (k !== this.from) return this.choose(k); return; }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { this.sel = this.step(-1); return this.paint(); }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { this.sel = this.step(1); return this.paint(); }
      if (e.code === 'Enter' || e.code === 'Space') return this.choose(this.sel);
    }, true);
  }

  setHUD(hud) {
    this.hud = hud;
    this.el = document.getElementById('aero');
    if (this.el) this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-go]');
      if (b && !b.disabled) return this.choose(+b.dataset.go);
      if (e.target.closest('[data-close]') || e.target === this.el) this.close();
    });
  }
  touch() { return document.body.classList.contains('touch'); }

  // la estación junto a la que está parado (bajo la sala, junto a la torre o a la boletería)
  stationAt(x, z) {
    let best = null, bd = Infinity;
    this.stops.forEach((f, i) => {
      const ox = x - f.x, oz = z - f.z;
      if (Math.abs(ox) > 90 || Math.abs(oz) > 90) return;
      const u = ox * f.ux + oz * f.uz, v = ox * f.vx + oz * f.vz;
      let d = Math.hypot(Math.max(0, Math.abs(u) - f.L / 2), Math.max(0, Math.abs(v) - f.W / 2));
      d = Math.min(d, Math.hypot(x - f.foot.x, z - f.foot.z) - 4, Math.hypot(x - f.tower.x, z - f.tower.z) - 6);
      if (d < NEAR && d < bd) { bd = d; best = i; }
    });
    return best;
  }
  minutes(a, b) { return Math.max(3, Math.round(WAIT + (LINE_MIN * Math.abs(this.stops[b].sa - this.stops[a].sa)) / this.span)); }
  step(d) {
    let k = this.sel;
    for (let i = 0; i < this.stops.length; i++) { k = (k + d + this.stops.length) % this.stops.length; if (k !== this.from) return k; }
    return this.sel;
  }

  // B o 🚇: devuelve true si el personaje está junto a una estación de la Aerovía (si no, sigue la Metrovía)
  action() {
    if (this.isOpen) { this.close(); return true; }
    const p = this.player;
    if (!p || !this.hud || p.vehicle) return false;
    const at = this.stationAt(p.pos.x, p.pos.z);
    if (at == null) return false;
    this.open(at);
    return true;
  }
  open(i) {
    if (!this.el) return;
    const why = this.canRide ? this.canRide() : null;
    if (why) { this.hud && this.hud.toast(`<b>Aerovía</b>${why}`, 5); return; }
    this.from = i;
    this.sel = this.step(1);
    // la otra punta, si se está en una terminal
    if (i === 0) this.sel = this.stops.length - 1;
    this.isOpen = true;
    if (this.onOpen) this.onOpen();
    this.paint();
    this.el.classList.remove('hidden');
  }
  close() {
    this.isOpen = false;
    if (this.el) this.el.classList.add('hidden');
  }

  paint() {
    if (!this.el) return;
    const here = this.stops[this.from];
    const rows = this.stops.map((f, k) => {
      const nm = escapeHTML(f.stop.name), sub = `<small>${escapeHTML(f.stop.sub)}</small>`;
      if (k === this.from) return `<div class="mrow here" style="--c:${AERO_BLUE}"><i></i><span>${nm}${sub}</span><em>Estás aquí</em></div>`;
      return `<button class="mrow${k === this.sel ? ' sel' : ''}" data-go="${k}" style="--c:${AERO_BLUE}"><i></i><span>${nm}${sub}</span><em>${this.minutes(this.from, k)} min</em></button>`;
    }).join('');
    const pc = this.touch() ? '' : `<div class="keys"><kbd>↑</kbd> <kbd>↓</kbd> o <kbd>1</kbd>–<kbd>${this.stops.length}</kbd> estación · <kbd>Enter</kbd> viajar · <kbd>Esc</kbd> cerrar</div>`;
    const poor = this.wallet.money < AERO_FARE ? ', y no te alcanza' : '';
    this.el.innerHTML = `<div class="sheet"><button class="close" data-close aria-label="Cerrar">✕</button>
      <h2>Aerovía · ${escapeHTML(here.stop.name)}</h2>
      <div class="sub">Escoge en qué estación te bajas: el pasaje cuesta ${money$(AERO_FARE)}${poor}. La cabina cruza el río Guayas.</div>
      <div class="mlist">${rows}</div>${pc}</div>`;
  }

  choose(k) {
    if (k == null || k === this.from || !this.stops[k]) return;
    if (this.canRide) { const why = this.canRide(); if (why) { this.close(); this.hud && this.hud.toast(`<b>Aerovía</b>${why}`, 5); return; } }
    if (!this.wallet.spend(AERO_FARE)) { this.hud && this.hud.toast(`<b>No te alcanza para el pasaje</b>Cuesta ${money$(AERO_FARE)}. Gana algo en un trabajo (${this.touch() ? 'botón 💼' : 'tecla J'}) y vuelve.`, 5); return; }
    const a = this.stops[this.from], b = this.stops[k];
    this.close();
    const min = this.minutes(this.from, k);
    const mid = this.frames.filter((f) => (f.sa - a.sa) * (f.sa - b.sa) < 0).sort((p, q) => (p.sa - q.sa) * Math.sign(b.sa - a.sa)).map((f) => (f.stop ? f.stop.name : f.n));
    const via = mid.length ? `, pasando por ${mid.join(' y ')}` : '';
    this.onRide(b, { name: b.stop.name, min, text: `${min} minutos en la Aerovía${via}.` });
  }

  // cada cuadro (antes que MetroRide.update, que enciende el botón 🚇)
  update(dt, player) {
    this.player = player;
    if ((this.t -= dt) > 0) return;
    this.t = 0.25;
    const at = player.vehicle ? null : this.stationAt(player.pos.x, player.pos.z);
    if (at != null && at !== this.at && this.hud) this.hud.flash(`Aerovía · ${this.stops[at].stop.name}: ${this.touch() ? 'toca 🚇' : 'B'} para escoger dónde bajarte`, 4);
    this.at = at;
    if (this.isOpen && at == null) this.close();
  }
}
