// Viajar en la Metrovía: a pie junto a una estación o parada de las troncales 1 a 4, B (o el botón 🚇)
// abre el menú con las troncales y sus paradas en orden. Se escoge el destino, se paga el pasaje y el
// personaje aparece en esa estación; el reloj avanza lo que dura el viaje (con transbordo si la troncal
// de destino no pasa por la estación de partida). El Deepal se queda estacionado donde estaba.
// Los recorridos y el orden de las paradas vienen de metroroutes.json (pipeline/metro-lines.mjs).
import { money$ } from './economy.js';
import { LINE_COLOR, lineName } from './metrovia.js';

export const FARE = 0.3; // pasaje de la Metrovía (dólares)
const V = 6.5; // m/s, velocidad comercial con paradas (como los buses de citylife.js)
const WAIT = 3; // minutos de espera en el andén
const TRANSFER = 5; // minutos más por cada transbordo
const NEAR = 9; // a cuántos metros del andén se puede abrir el menú
const escapeHTML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const baseOf = (s) => s.b || s.n || 'Estación';

export class MetroRide {
  constructor(data, { wallet, daynight, onRide, canRide, onOpen }) {
    this.onOpen = onOpen;
    this.stations = data.stations || [];
    this.wallet = wallet; this.daynight = daynight; this.onRide = onRide; this.canRide = canRide;
    this.hud = null; this.player = null;
    this.isOpen = false; this.at = null; this.t = 0; this.tab = 0; this.sel = 0;
    // cada troncal: sus destinos en el orden del recorrido (las dos paradas Este y Oeste son un solo destino)
    this.lines = (data.lines || []).filter((L) => L.dirs && L.dirs.length).map((L) => {
      const order = [];
      const add = (name, after) => {
        if (order.includes(name)) return;
        const k = after == null ? -1 : order.indexOf(after);
        if (k < 0) order.push(name); else order.splice(k + 1, 0, name);
      };
      L.dirs[0].st.forEach((i) => add(baseOf(this.stations[i])));
      // las del otro sentido que no están en el primero (en el Centro la vuelta va por otras calles)
      const back = L.dirs[1] ? L.dirs[1].st.slice().reverse() : [];
      let prev = null;
      for (const i of back) { const n = baseOf(this.stations[i]); add(n, prev); prev = n; }
      return { ...L, order, color: LINE_COLOR[L.ref] || L.color };
    });
    this.served = new Set(this.lines.flatMap((L) => L.dirs.flatMap((d) => d.st)));
    this.el = null; this.btn = null;
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !this.player) return;
      const map = document.getElementById('map'), start = document.getElementById('start');
      if ((map && !map.classList.contains('hidden')) || (start && !start.classList.contains('hidden'))) return;
      // otro panel abierto encima (opciones, teléfono, escena de diálogo, controles, créditos, administración,
      // pantalla de viaje, gasolinera): la B no abre la Metrovía ni la Aerovía por debajo
      const shown = (id) => { const el = document.getElementById(id); return !!el && !el.classList.contains('hidden'); };
      if (['opts', 'phone', 'talk', 'ctrls', 'info', 'admin', 'hist', 'ropa', 'travel', 'shop'].some(shown)) return;
      if (!this.isOpen) { if (e.code === 'KeyB' && !e.repeat) { e.preventDefault(); this.action(); } return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape' || (e.code === 'KeyB' && !e.repeat)) return this.close();
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (n && +n[2] <= this.lines.length) { this.tab = +n[2] - 1; this.sel = this.firstSel(); return this.paint(); }
      const L = this.lines[this.tab];
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { this.tab = (this.tab + this.lines.length - 1) % this.lines.length; this.sel = this.firstSel(); return this.paint(); }
      if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'Tab') { this.tab = (this.tab + 1) % this.lines.length; this.sel = this.firstSel(); return this.paint(); }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { this.sel = Math.max(0, this.sel - 1); return this.paint(true); }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { this.sel = Math.min(L.order.length - 1, this.sel + 1); return this.paint(true); }
      if (e.code === 'Enter' || e.code === 'Space') return this.choose(L.ref, L.order[this.sel]);
    }, true);
  }

  setHUD(hud) {
    this.hud = hud;
    this.el = document.getElementById('metro');
    this.btn = document.getElementById('btn-metro');
    if (this.btn) this.btn.addEventListener('click', () => this.action());
    if (this.el) this.el.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { this.tab = +t.dataset.tab; this.sel = this.firstSel(); return this.paint(); }
      const b = e.target.closest('[data-go]');
      if (b && !b.disabled) return this.choose(b.dataset.line, b.dataset.go);
      if (e.target.closest('[data-close]') || e.target === this.el) this.close();
    });
  }

  // ---------- dónde está el jugador ----------
  // la estación o parada (de las troncales 1 a 4) junto a la que está parado, a pie
  stationAt(x, z) {
    let best = null, bd = Infinity;
    for (const [i, s] of this.stations.entries()) {
      if (!this.served.has(i)) continue;
      const ox = x - s.x, oz = z - s.z;
      if (Math.abs(ox) > 60 || Math.abs(oz) > 60) continue;
      const ux = Math.cos(s.a), uz = Math.sin(s.a);
      const u = ox * ux + oz * uz, v = -ox * uz + oz * ux;
      // el andén, su rampa y escalera (estaciones elevadas) y un margen a los lados
      const ext = s.k === 'p' || s.k === 't' ? 2 : 9;
      const du = Math.max(0, Math.abs(u) - (s.l / 2 + ext)), dv = Math.max(0, Math.abs(v) - s.w / 2);
      const d = Math.hypot(du, dv);
      if (d < NEAR && d < bd) { bd = d; best = i; }
    }
    return best;
  }
  linesAt(i) {
    const n = baseOf(this.stations[i]);
    return this.lines.filter((L) => L.order.includes(n)).map((L) => L.ref);
  }

  // ---------- el viaje ----------
  // distancia en metros de la parada a a la b por la troncal (por el sentido en que b viene después de a)
  rideLen(L, a, b) {
    let best = null;
    for (const d of L.dirs) {
      const ia = d.st.findIndex((i) => baseOf(this.stations[i]) === a);
      let ib = -1;
      for (let k = ia + 1; ia >= 0 && k < d.st.length; k++) if (baseOf(this.stations[d.st[k]]) === b) { ib = k; break; }
      if (ia < 0 || ib < 0) continue;
      const m = d.sa[ib] - d.sa[ia];
      if (!best || m < best.m) best = { m, stop: d.st[ib], from: d.st[ia], dir: d };
    }
    return best;
  }
  // de la estación de partida al destino `name` de la troncal `ref`: directo o con un transbordo
  plan(from, ref, name) {
    const here = baseOf(this.stations[from]);
    const L = this.lines.find((x) => x.ref === ref);
    if (!L || name === here) return null;
    const direct = L.order.includes(here) ? this.rideLen(L, here, name) : null;
    if (direct) return { legs: [{ L, from: here, to: name, m: direct.m }], stop: direct.stop, m: direct.m, transfers: 0 };
    // transbordo: una estación con el mismo nombre en las dos troncales, o dos a menos de 300 m
    let best = null;
    for (const A of this.lines) {
      if (A === L || !A.order.includes(here)) continue;
      for (const t of A.order) {
        if (t === here) continue;
        const t2s = L.order.filter((n) => n === t || this.close2(n, t));
        for (const t2 of t2s) {
          if (t2 === name) continue;
          const a = this.rideLen(A, here, t), b = this.rideLen(L, t2, name);
          if (!a || !b) continue;
          const m = a.m + b.m + (t2 === t ? 0 : 250);
          if (!best || m < best.m) best = { legs: [{ L: A, from: here, to: t, m: a.m }, { L, from: t2, to: name, m: b.m }], stop: b.stop, m, transfers: 1, walk: t2 !== t };
        }
      }
    }
    if (best) return best;
    // sin transbordo posible: viaje directo hasta la estación más cercana por línea recta (no debería pasar)
    const st = L.dirs.flatMap((d) => d.st).find((i) => baseOf(this.stations[i]) === name);
    if (st == null) return null;
    const s0 = this.stations[from], s1 = this.stations[st], m = Math.hypot(s1.x - s0.x, s1.z - s0.z) * 1.4;
    return { legs: [{ L, from: here, to: name, m }], stop: st, m, transfers: 1 };
  }
  close2(a, b) {
    if (!this._near) this._near = new Map();
    const k = a < b ? a + '|' + b : b + '|' + a;
    if (!this._near.has(k)) {
      const A = this.stations.filter((s) => baseOf(s) === a), B = this.stations.filter((s) => baseOf(s) === b);
      this._near.set(k, A.some((p) => B.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 300)));
    }
    return this._near.get(k);
  }
  minutes(p) { return Math.round(WAIT + p.m / V / 60 + p.transfers * TRANSFER); }

  // ---------- B o 🚇 ----------
  action() {
    if (this.isOpen) return this.close();
    // junto a una estación de la Aerovía, la B y el botón abren su menú (aeroride.js)
    if (this.aero) { if (this.aero.isOpen) return this.aero.close(); if (this.aero.action()) return; }
    const p = this.player;
    if (!p || !this.hud) return;
    if (p.vehicle) { this.hud.toast('<b>Metrovía</b>Bájate del carro y acércate al andén de una estación para viajar.', 4); return; }
    this.at = this.stationAt(p.pos.x, p.pos.z); // con la posición de ahora (update la revisa cada cuarto de segundo)
    if (this.at == null) {
      // lejos: marca la estación más cercana en el minimapa
      let best = null, bd = Infinity;
      for (const [i, s] of this.stations.entries()) {
        if (!this.served.has(i)) continue;
        const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
        if (d < bd) { bd = d; best = s; }
      }
      if (!best) return;
      this.hud.setDest({ x: best.x, z: best.z, name: 'Metrovía · ' + baseOf(best) });
      const dist = bd < 1000 ? Math.round(bd / 10) * 10 + ' m' : (bd / 1000).toLocaleString('es-EC', { maximumFractionDigits: 1 }) + ' km';
      this.hud.toast(`<b>Metrovía · ${escapeHTML(baseOf(best))}</b>La estación más cercana, a ${dist}. Quedó marcada en el minimapa. Al llegar al andén, ${this.touch() ? 'toca 🚇' : 'presiona B'} para escoger a dónde ir.`, 6);
      return;
    }
    this.open(this.at);
  }
  touch() { return document.body.classList.contains('touch'); }

  open(i) {
    if (!this.el) return;
    const why = this.canRide ? this.canRide() : null;
    if (why) { this.hud && this.hud.toast(`<b>Metrovía</b>${why}`, 5); return; }
    this.from = i;
    const mine = this.linesAt(i);
    this.tab = Math.max(0, this.lines.findIndex((L) => L.ref === mine[0]));
    this.sel = this.firstSel();
    this.isOpen = true;
    if (this.onOpen) this.onOpen();
    this.paint();
    this.el.classList.remove('hidden');
  }
  close() {
    this.isOpen = false;
    if (this.el) this.el.classList.add('hidden');
  }
  firstSel() {
    const L = this.lines[this.tab], here = this.from != null ? baseOf(this.stations[this.from]) : null;
    const k = L ? L.order.indexOf(here) : -1;
    return k >= 0 ? Math.min(L.order.length - 1, k + 1) : 0;
  }

  paint(keepScroll) {
    if (!this.el) return;
    const here = baseOf(this.stations[this.from]);
    const mine = this.linesAt(this.from);
    const L = this.lines[this.tab];
    const tabs = this.lines.map((x, k) => `<button class="mtab${k === this.tab ? ' on' : ''}" data-tab="${k}" style="--c:${x.color}"><b>${escapeHTML(x.tag || x.ref)}</b><small>${escapeHTML(x.long)}</small></button>`).join('');
    const rows = L.order.map((n, k) => {
      if (n === here) return `<div class="mrow here" style="--c:${L.color}"><i></i><span>${escapeHTML(n)}</span><em>Estás aquí</em></div>`;
      const p = this.plan(this.from, L.ref, n);
      if (!p) return `<button class="mrow" disabled style="--c:${L.color}"><i></i><span>${escapeHTML(n)}</span><em>sin ruta</em></button>`;
      const via = p.transfers && p.legs.length > 1 ? `transbordo en ${escapeHTML(p.legs[0].to)}` : '';
      return `<button class="mrow${k === this.sel ? ' sel' : ''}" data-line="${L.ref}" data-go="${escapeHTML(n)}" style="--c:${L.color}"><i></i><span>${escapeHTML(n)}${via ? `<small>${via}</small>` : ''}</span><em>${this.minutes(p)} min</em></button>`;
    }).join('');
    const pc = this.touch() ? '' : `<div class="keys"><kbd>1</kbd>–<kbd>${this.lines.length}</kbd> o <kbd>←</kbd> <kbd>→</kbd> troncal · <kbd>↑</kbd> <kbd>↓</kbd> parada · <kbd>Enter</kbd> viajar · <kbd>Esc</kbd> cerrar</div>`;
    const lst = this.el.querySelector('.mlist'), top = keepScroll && lst ? lst.scrollTop : 0;
    this.el.innerHTML = `<div class="sheet"><button class="close" data-close aria-label="Cerrar">✕</button>
      <h2>Metrovía · ${escapeHTML(here)}</h2>
      <div class="sub">Pasa${mine.length > 1 ? 'n' : ''} la${mine.length > 1 ? 's' : ''} ${mine.map(lineName).join(' y ')}. Escoge a dónde ir: el pasaje cuesta ${money$(FARE)}${this.wallet.money < FARE ? ', y no te alcanza' : ''}.</div>
      <div class="mtabs" style="--n:${this.lines.length}">${tabs}</div>
      <div class="mlist">${rows}</div>${pc}</div>`;
    const list = this.el.querySelector('.mlist');
    if (keepScroll) list.scrollTop = top;
    const sel = list.querySelector('.sel');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  }

  choose(ref, name) {
    const p = this.plan(this.from, ref, name);
    if (!p) return;
    if (this.canRide) { const why = this.canRide(); if (why) { this.close(); this.hud && this.hud.toast(`<b>Metrovía</b>${why}`, 5); return; } }
    if (!this.wallet.spend(FARE)) { this.hud && this.hud.toast(`<b>No te alcanza para el pasaje</b>Cuesta ${money$(FARE)}. Gana algo en un trabajo (${this.touch() ? 'botón 💼' : 'tecla J'}) y vuelve.`, 5); return; }
    this.close();
    const min = this.minutes(p);
    const leg = p.legs.map((l) => lineName(l.L.ref)).join(' y ');
    const via = p.legs.length > 1 ? `, con transbordo en ${p.legs[0].to}` : '';
    this.onRide(this.stations[p.stop], { name, min, text: `${min} minutos en la ${leg}${via}.` });
  }

  // ---------- cada cuadro ----------
  update(dt, player) {
    this.player = player;
    if ((this.t -= dt) > 0) return;
    this.t = 0.25;
    const at = player.vehicle ? null : this.stationAt(player.pos.x, player.pos.z);
    if (at != null && at !== this.at && this.hud) this.hud.flash(this.touch() ? `Metrovía · ${baseOf(this.stations[at])}: toca 🚇 para escoger a dónde ir` : `Metrovía · ${baseOf(this.stations[at])}: B para escoger a dónde ir`, 4);
    this.at = at;
    const on = this.aero && this.aero.at != null ? 'aero' : at != null;
    if (this.hud && this.hud.metroAt !== on) { this.hud.metroAt = on; this.hud.keysState = ''; }
    if (this.btn) this.btn.classList.toggle('on', !!on);
    if (this.isOpen && at == null) this.close();
  }
}
