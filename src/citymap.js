// Mapa de la ciudad a pantalla completa: se abre con M (o el botón de mapa / tocando el minimapa en el celular).
// Muestra toda la ciudad (calles, agua, parques, barrios, lugares y cerros) con la posición y el rumbo del
// jugador. Se arrastra para moverse, se acerca con la rueda o pellizcando, y un toque marca un destino que
// luego señala el minimapa. Mientras está abierto, el juego queda en pausa (main.js).
// Los datos salen de data/citymap.json (pipeline/build-map.mjs); el agua es la misma que carga el mundo.

import { terrainMeta } from './terrain.js';
import { camiseta } from './camiseta.js';

const CELL = 1000; // rejilla de 1 km para dibujar solo lo que está a la vista
const PIECE = 48; // puntos por tramo de línea guardado en una celda

const ROAD = [
  // color, borde, ancho real (m), ancho mínimo en pantalla (px), escala desde la que se dibuja (px por metro)
  { c: '#ffd27a', k: '#c48f35', w: 16, min: 2.2, from: 0 },
  { c: '#fff6d6', k: '#c9b88e', w: 11, min: 1.5, from: 0 },
  { c: '#ffffff', k: '#cfc6b3', w: 7.5, min: 0.8, from: 0.085 },
  { c: '#d4c3a0', k: null, w: 2.5, min: 0.7, from: 0.45 },
  { c: '#bdb8ae', k: null, w: 40, min: 1.5, from: 0 },
];
const AREA = { a: '#d9d5cc', u: '#ebe0c9', p: '#b9d89e', c: '#a5d18b', z: '#efe9dc' };
const AREA_ORDER = ['a', 'u', 'p', 'c', 'z'];
const LAND = '#ebe5d6';
const WATER = '#7fb2d6';

function decode(e) {
  const out = new Float32Array(e.length);
  let x = 0, z = 0;
  for (let i = 0; i < e.length; i += 2) { x += e[i]; z += e[i + 1]; out[i] = x; out[i + 1] = z; }
  return out;
}

export class CityMap {
  constructor({ world, landmarks, hud, getPlayer, onOpen, onClose }) {
    this.world = world; this.lm = landmarks; this.hud = hud; this.getPlayer = getPlayer;
    this.onOpen = onOpen; this.onClose = onClose;
    this.el = document.getElementById('map');
    this.cv = document.getElementById('map-canvas');
    this.ctx = this.cv.getContext('2d');
    this.whereEl = document.getElementById('map-where');
    this.destBox = document.getElementById('map-dest');
    this.destText = document.getElementById('map-dest-text');
    this.msgEl = document.getElementById('map-msg');
    this.onTravel = null; // main.js: lleva al personaje y a su Deepal al destino
    this.isOpen = false;
    this.data = null; this.loading = null;
    this.s = 0; this.cx = 0; this.cz = 0; this.zoomPref = null;
    this.ptrs = new Map(); this.gesture = null;
    this.keys = new Set(); this.dirty = false; this.lastT = 0;
    this.dpr = 1;
    this.bindUI();
  }

  // ---------- datos ----------
  load() {
    if (!this.loading) {
      this.loading = fetch('./data/citymap.json').then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then((d) => { this.prepare(d); this.redraw(); }).catch((e) => {
        console.error(e);
        this.loading = null;
        this.loadErr = true; this.redraw();
      });
    }
    return this.loading;
  }

  prepare(d) {
    const cells = new Map();
    const cellFor = (x, z) => {
      const k = Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
      let c = cells.get(k);
      if (!c) cells.set(k, (c = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity, roads: [null, null, null, null, null], areas: {} }));
      return c;
    };
    const grow = (c, p, a, b) => {
      for (let i = a; i < b; i += 2) {
        if (p[i] < c.x0) c.x0 = p[i]; if (p[i] > c.x1) c.x1 = p[i];
        if (p[i + 1] < c.z0) c.z0 = p[i + 1]; if (p[i + 1] > c.z1) c.z1 = p[i + 1];
      }
    };
    // puntos de las calles para carros (clases 0 a 2) cada ~40 m, para buscar la calle más cercana al trasladarse
    const drive = this.drive = new Map();
    const addPt = (x, z) => {
      const k = Math.floor(x / 100) * 100003 + Math.floor(z / 100);
      let l = drive.get(k);
      if (!l) drive.set(k, (l = []));
      l.push(x, z);
    };
    d.roads.forEach((list, cls) => {
      for (const e of list) {
        const p = decode(e);
        if (cls <= 2) {
          for (let i = 0; i < p.length - 2; i += 2) {
            const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 40));
            for (let k = 0; k < n; k++) addPt(p[i] + (dx * k) / n, p[i + 1] + (dz * k) / n);
          }
          addPt(p[p.length - 2], p[p.length - 1]);
        }
        // tramos de hasta PIECE puntos, cada uno en la celda de su punto medio
        for (let a = 0; a < p.length - 2; a += (PIECE - 1) * 2) {
          const b = Math.min(p.length, a + PIECE * 2);
          const m = a + (((b - a) / 2) & ~1);
          const c = cellFor(p[m], p[m + 1]);
          grow(c, p, a, b);
          const path = c.roads[cls] || (c.roads[cls] = new Path2D());
          path.moveTo(p[a], p[a + 1]);
          for (let i = a + 2; i < b; i += 2) path.lineTo(p[i], p[i + 1]);
        }
      }
    });
    for (const k of AREA_ORDER) {
      for (const e of d.areas[k] || []) {
        const p = decode(e);
        let sx = 0, sz = 0;
        for (let i = 0; i < p.length; i += 2) { sx += p[i]; sz += p[i + 1]; }
        const c = cellFor(sx / (p.length / 2), sz / (p.length / 2));
        grow(c, p, 0, p.length);
        const path = c.areas[k] || (c.areas[k] = new Path2D());
        path.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
        path.closePath();
      }
    }
    // agua: la misma del mundo
    const water = [];
    for (const w of this.world.waterBoxes) {
      const path = new Path2D(), p = w.p;
      path.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
      path.closePath();
      water.push({ path, x0: w.x0, x1: w.x1, z0: w.z0, z1: w.z1 });
    }
    // lugares del juego (los que tienen posición)
    const places = this.lm.info.filter((i) => Number.isFinite(i.x) && (i.x || i.z));
    const hills = (terrainMeta()?.hills || []).filter(Boolean);
    this.data = {
      cells: [...cells.values()], water, places, hills,
      names: d.names.map(([x, z, a, c, len, n]) => ({ x, z, a: a / 100, c, len, n })),
      hoods: d.hoods.map(([x, z, a, n]) => ({ x, z, r: Math.sqrt(a), n })),
    };
  }

  // ---------- abrir y cerrar ----------
  open() {
    if (this.isOpen) return;
    const pl = this.getPlayer();
    if (!pl) return;
    this.isOpen = true;
    this.el.classList.remove('hidden');
    this.resize();
    this.cx = pl.pos.x; this.cz = pl.pos.z;
    const W = innerWidth, H = innerHeight;
    // la primera vez: unos 2,4 km a lo ancho de la pantalla (lo más angosto); después, el último acercamiento
    this.s = this.clampS(this.zoomPref || Math.min(W, H) / 2400);
    const where = [this.hud?.street?.textContent, this.hud?.zone?.textContent].filter((t) => t && t !== '—').join(' · ');
    this.whereEl.textContent = where ? 'Estás en ' + where : '';
    this.paintDest();
    this.load();
    if (this.hud && this.hud.ruta) this.hud.ruta.load(); // la red de calles para la ruta al destino (ruta.js)
    this.redraw();
    this.onOpen && this.onOpen();
    this.lastT = performance.now();
    requestAnimationFrame((t) => this.tick(t));
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.zoomPref = this.s;
    this.el.classList.add('hidden');
    this.ptrs.clear(); this.gesture = null; this.keys.clear();
    if (this.msgEl) this.msgEl.classList.add('hidden');
    this.onClose && this.onClose();
  }

  toggle() { this.isOpen ? this.close() : this.open(); }

  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.cv.width = Math.round(innerWidth * this.dpr);
    this.cv.height = Math.round(innerHeight * this.dpr);
    if (this.isOpen) { this.s = this.clampS(this.s); this.redraw(); }
  }

  clampS(s) {
    const B = this.world.bounds;
    const sMin = Math.min(innerWidth / ((B.maxX - B.minX) * 1.08), innerHeight / ((B.maxZ - B.minZ) * 1.08));
    return Math.max(sMin, Math.min(4, s));
  }
  clampCenter() {
    const B = this.world.bounds;
    this.cx = Math.max(B.minX, Math.min(B.maxX, this.cx));
    this.cz = Math.max(B.minZ, Math.min(B.maxZ, this.cz));
  }

  // pantalla <-> mundo
  toWorld(px, py) { return [this.cx + (px - innerWidth / 2) / this.s, this.cz + (py - innerHeight / 2) / this.s]; }
  toScreen(x, z) { return [(x - this.cx) * this.s + innerWidth / 2, (z - this.cz) * this.s + innerHeight / 2]; }

  zoomAt(px, py, f) {
    const [wx, wz] = this.toWorld(px, py);
    this.s = this.clampS(this.s * f);
    // el punto bajo el dedo o el cursor se queda quieto
    this.cx = wx - (px - innerWidth / 2) / this.s;
    this.cz = wz - (py - innerHeight / 2) / this.s;
    this.clampCenter();
    this.redraw();
  }

  // ---------- controles ----------
  bindUI() {
    const $ = (id) => document.getElementById(id);
    $('map-close').addEventListener('click', () => this.close());
    $('map-zin').addEventListener('click', () => this.zoomAt(innerWidth / 2, innerHeight / 2, 1.6));
    $('map-zout').addEventListener('click', () => this.zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.6));
    $('map-center').addEventListener('click', () => this.center());
    $('map-dest-clear').addEventListener('click', () => this.setDest(null));
    this.goBtn = $('map-go');
    this.goBtn.addEventListener('click', () => this.travel());
    addEventListener('resize', () => this.resize());

    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => {
      if (this.kbd) { this.kbd = false; this.redraw(); }
      cv.setPointerCapture(e.pointerId);
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.ptrs.size === 1) this.gesture = { tap: true, t: performance.now(), sx: e.clientX, sy: e.clientY };
      else if (this.gesture) this.gesture.tap = false;
      this.pinch = null;
    });
    cv.addEventListener('pointermove', (e) => {
      const p = this.ptrs.get(e.pointerId);
      if (!p) return;
      const nx = e.clientX, ny = e.clientY;
      if (this.ptrs.size === 1) {
        if (this.gesture && Math.hypot(nx - this.gesture.sx, ny - this.gesture.sy) > 8) this.gesture.tap = false;
        if (!this.gesture || !this.gesture.tap) {
          this.cx -= (nx - p.x) / this.s; this.cz -= (ny - p.y) / this.s;
          this.clampCenter(); this.redraw();
        }
        p.x = nx; p.y = ny;
      } else if (this.ptrs.size >= 2) {
        // pellizco: acerca con la distancia entre los dedos y arrastra con el punto medio
        const [a, b] = [...this.ptrs.values()];
        const before = { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
        p.x = nx; p.y = ny;
        const after = { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
        this.cx -= (after.mx - before.mx) / this.s; this.cz -= (after.my - before.my) / this.s;
        if (before.d > 10) this.zoomAt(after.mx, after.my, after.d / before.d);
        else { this.clampCenter(); this.redraw(); }
      }
    });
    const up = (e) => {
      if (!this.ptrs.has(e.pointerId)) return;
      this.ptrs.delete(e.pointerId);
      const g = this.gesture;
      if (this.ptrs.size === 0) {
        if (g && g.tap && e.type === 'pointerup' && performance.now() - g.t < 450) this.tapAt(e.clientX, e.clientY);
        this.gesture = null;
      }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      this.zoomAt(e.clientX, e.clientY, Math.exp(-dy * 0.0018));
    }, { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    // Safari en iPhone: que el pellizco mueva el mapa y no acerque la página
    this.el.addEventListener('gesturestart', (e) => e.preventDefault());

    addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.repeat && (e.code === 'KeyM' || e.code === 'Escape')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.code === 'Escape' || e.code === 'KeyM') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'PageUp') this.zoomAt(innerWidth / 2, innerHeight / 2, 1.4);
      else if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.code === 'PageDown') this.zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.4);
      else if (e.code === 'KeyC' || e.code === 'Space' || e.code === 'Home') this.center();
      else if (e.code === 'Delete' || e.code === 'Backspace') this.setDest(null);
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') { this.kbd = true; this.tapAt(innerWidth / 2, innerHeight / 2); }
      else if (e.code === 'KeyT') { e.stopImmediatePropagation(); if (!e.repeat) this.travel(); } // T, fuera del mapa, adelanta la hora
      else if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) this.keys.add(e.code);
      else return;
      // con el teclado aparece una mira en el centro del mapa
      if (!this.kbd) { this.kbd = true; this.redraw(); }
      e.preventDefault();
    }, true);
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  center() {
    const pl = this.getPlayer();
    if (pl) { this.cx = pl.pos.x; this.cz = pl.pos.z; this.redraw(); }
  }

  // con el mapa abierto, WASD o las flechas lo desplazan
  tick(t) {
    if (!this.isOpen) return;
    const dt = Math.min(0.05, (t - this.lastT) / 1000);
    this.lastT = t;
    const k = (c) => this.keys.has(c);
    const mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    const mz = (k('KeyS') || k('ArrowDown') ? 1 : 0) - (k('KeyW') || k('ArrowUp') ? 1 : 0);
    if (mx || mz) {
      const v = (k('ShiftLeft') || k('ShiftRight') ? 1400 : 650) / this.s * dt; // pantallas por segundo, más o menos
      this.cx += mx * v; this.cz += mz * v;
      this.clampCenter(); this.redraw();
    }
    requestAnimationFrame((tt) => this.tick(tt));
  }

  // ---------- destino ----------
  tapAt(px, py) {
    if (!this.data) return;
    const [wx, wz] = this.toWorld(px, py);
    const B = this.world.bounds;
    if (wx < B.minX || wx > B.maxX || wz < B.minZ || wz > B.maxZ) return; // fuera del mapa jugable
    // si el toque cae sobre un lugar marcado, el destino es ese lugar
    let best = null, bd = 22;
    for (const i of this.data.places) {
      if (!this.placeVisible(i)) continue;
      const [sx, sy] = this.toScreen(i.x, i.z);
      const d = Math.hypot(sx - px, sy - py);
      if (d < bd) { bd = d; best = i; }
    }
    if (best) this.setDest({ x: best.x, z: best.z, name: best.name.replace(/^Metrovía · /, 'Metrovía ') });
    else {
      const zone = this.hud && this.hud.sectors ? this.hud.sectors.at(wx, wz) : null;
      const water = this.world.inWater(wx, wz);
      this.setDest({ x: wx, z: wz, name: water ? 'un punto en el agua' : zone || 'el punto marcado' });
    }
  }

  // punto de calle para carros más cercano a (x, z), hasta r metros; null si no hay
  nearestDrive(x, z, r = 300) {
    if (!this.drive) return null;
    let best = null, bd = r;
    const i0 = Math.floor((x - r) / 100), i1 = Math.floor((x + r) / 100), j0 = Math.floor((z - r) / 100), j1 = Math.floor((z + r) / 100);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = this.drive.get(i * 100003 + j);
      if (!l) continue;
      for (let k = 0; k < l.length; k += 2) {
        const d = Math.hypot(l[k] - x, l[k + 1] - z);
        if (d < bd) { bd = d; best = { x: l[k], z: l[k + 1], d }; }
      }
    }
    return best;
  }

  // ---------- trasladarse al destino (main.js hace el viaje) ----------
  travel() {
    const d = this.hud && this.hud.dest;
    if (!d) { this.say('Primero marca en el mapa a dónde quieres ir.'); return; }
    if (!this.onTravel) return;
    if (!this.data) { this.say('El mapa todavía se está cargando.'); return; }
    const road = this.nearestDrive(d.x, d.z, 350); // dónde dejar el carro; null si no hay calle cerca (se llega a pie)
    const why = this.onTravel(d, road); // null si se puede; si no, el motivo
    if (why) { this.say(why); return; }
    this.close();
  }

  say(msg) {
    if (!this.msgEl) return;
    this.msgEl.textContent = msg;
    this.msgEl.classList.remove('hidden');
    clearTimeout(this.msgT);
    this.msgT = setTimeout(() => this.msgEl.classList.add('hidden'), 4000);
  }

  setDest(d) {
    if (this.hud) this.hud.setDest(d);
    this.paintDest();
    this.redraw();
  }

  paintDest() {
    const d = this.hud && this.hud.dest;
    this.destBox.classList.toggle('hidden', !d);
    if (!d) return;
    const pl = this.getPlayer();
    // con la ruta ya calculada (ruta.js), lo que hay que recorrer por la calle; si no, en línea recta
    const left = this.hud.ruta ? this.hud.ruta.left : -1;
    const km = (left >= 0 ? left : pl ? Math.hypot(d.x - pl.pos.x, d.z - pl.pos.z) : 0) / 1000;
    const dist = km < 1 ? Math.round(km * 100) * 10 + ' m' : km.toLocaleString('es-EC', { maximumFractionDigits: 1 }) + ' km';
    // en el teléfono el nombre y la distancia van en dos renglones (style.css), para que la distancia no se corte
    this.destText.innerHTML = `<span class="md-name"><b>Destino:</b> ${escapeHTML(d.name)}</span><span class="md-sep"> · </span><span class="md-dist">${dist} ${left >= 0 ? 'por la calle' : 'en línea recta'}</span>`;
    if (this.goBtn) this.goBtn.classList.toggle('hidden', !!d.job || !this.onTravel);
  }

  // ---------- dibujo ----------
  redraw() {
    if (this.dirty || !this.isOpen) return;
    this.dirty = true;
    requestAnimationFrame(() => { this.dirty = false; if (this.isOpen) this.draw(); });
  }

  placeVisible(i) {
    if (i.kind === 'metro') return this.s > 0.32;
    if (i.kind === 'fuel' || i.kind === 'ev' || i.kind === 'ropa') return this.s > 0.2;
    return i.big || this.s > 0.16;
  }

  draw() {
    const c = this.ctx, dpr = this.dpr, W = innerWidth, H = innerHeight, s = this.s;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#c9c2b2'; c.fillRect(0, 0, W, H);
    if (!this.data) {
      c.fillStyle = '#3a3a3a'; c.font = '600 16px system-ui, sans-serif'; c.textAlign = 'center';
      c.fillText(this.loadErr ? 'No se pudo cargar el mapa. Ciérralo y vuelve a abrirlo.' : 'Cargando el mapa…', W / 2, H / 2);
      return;
    }
    const D = this.data;
    const [vx0, vz0] = this.toWorld(0, 0), [vx1, vz1] = this.toWorld(W, H);
    const vis = (b) => !(b.x1 < vx0 || b.x0 > vx1 || b.z1 < vz0 || b.z0 > vz1);
    // tierra dentro del área del juego
    const B = this.world.bounds;
    const k = s * dpr;
    c.setTransform(k, 0, 0, k, (W / 2 - this.cx * s) * dpr, (H / 2 - this.cz * s) * dpr);
    c.fillStyle = LAND; c.fillRect(B.minX, B.minZ, B.maxX - B.minX, B.maxZ - B.minZ);
    // agua
    c.fillStyle = WATER;
    for (const w of D.water) if (vis(w)) c.fill(w.path);
    const cells = D.cells.filter(vis);
    // parques, canchas, campus
    for (const key of AREA_ORDER) {
      if (key === 'c' && s < 0.12) continue;
      c.fillStyle = AREA[key];
      for (const cl of cells) if (cl.areas[key]) c.fill(cl.areas[key]);
    }
    // calles: primero los bordes, luego el relleno
    c.lineCap = 'round'; c.lineJoin = 'round';
    const order = [4, 3, 2, 1, 0];
    for (const pass of [0, 1]) {
      for (const cls of order) {
        const R = ROAD[cls];
        if (s < R.from) continue;
        const px = Math.max(R.min, R.w * s);
        if (pass === 0) {
          if (!R.k || px < 2.4) continue;
          c.strokeStyle = R.k; c.lineWidth = (px + 1.6) / s;
        } else {
          c.strokeStyle = R.c; c.lineWidth = px / s;
        }
        if (cls === 3) c.setLineDash([3 / s, 2.5 / s]); else c.setLineDash([]);
        for (const cl of cells) if (cl.roads[cls]) c.stroke(cl.roads[cls]);
      }
    }
    c.setLineDash([]);
    // borde del mapa jugable
    c.strokeStyle = '#8a7f6a'; c.lineWidth = 1.5 / s; c.setLineDash([6 / s, 5 / s]);
    c.strokeRect(B.minX, B.minZ, B.maxX - B.minX, B.maxZ - B.minZ);
    c.setLineDash([]);

    // ---------- textos y marcas (en píxeles) ----------
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const taken = [];
    const free = (x0, y0, x1, y1) => {
      for (const r of taken) if (x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]) return false;
      return true;
    };
    const take = (x0, y0, x1, y1) => taken.push([x0, y0, x1, y1]);
    const halo = (txt, x, y) => { c.strokeText(txt, x, y); c.fillText(txt, x, y); };
    c.lineJoin = 'round'; c.textBaseline = 'middle'; c.textAlign = 'center';

    // jugador y destino primero, para que sus textos tengan prioridad
    const pl = this.getPlayer();
    const [ppx, ppy] = pl ? this.toScreen(pl.pos.x, pl.pos.z) : [-1e4, -1e4];
    take(ppx - 16, ppy - 16, ppx + 16, ppy + 16);
    take(0, H - 52, 150, H); // la escala
    const dest = this.hud && this.hud.dest;
    let dpx = -1e4, dpy = -1e4;
    if (dest) { [dpx, dpy] = this.toScreen(dest.x, dest.z); take(dpx - 12, dpy - 30, dpx + 12, dpy + 2); }

    // la ruta al destino, calle por calle (ruta.js), debajo de los rótulos: borde blanco y el color del destino
    const ruta = dest && this.hud.ruta && this.hud.ruta.r ? this.hud.ruta : null;
    if (ruta) {
      const col = dest.look === 'pick' ? '#e09b00' : dest.look === 'drop' ? '#1f9d55' : '#7b2cbf';
      const ox = innerWidth / 2 - this.cx * s, oy = innerHeight / 2 - this.cz * s;
      c.save();
      c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath();
      ruta.trace((x, z) => c.moveTo(x * s + ox, z * s + oy), (x, z) => c.lineTo(x * s + ox, z * s + oy));
      c.strokeStyle = '#ffffff'; c.lineWidth = 8; c.stroke();
      c.strokeStyle = col; c.lineWidth = 4.5; c.stroke();
      // de donde estás a la ruta y del último punto de calle al destino, punteado
      c.lineWidth = 2.5; c.setLineDash([7, 6]);
      const e = ruta.end, [ex, ey] = this.toScreen(e[0], e[1]), [ax, ay] = this.toScreen(ruta.ax, ruta.az);
      c.beginPath();
      if (Math.hypot(ax - ppx, ay - ppy) > 14) { c.moveTo(ppx, ppy); c.lineTo(ax, ay); }
      if (Math.hypot(dest.x - e[0], dest.z - e[1]) > 12) { c.moveTo(ex, ey); c.lineTo(dpx, dpy); }
      c.stroke();
      c.restore();
    }
    if (this.overlay) this.overlay(c, (x, z) => this.toScreen(x, z), s, W, H, free, take); // puestos policiales (police.js)

    // lugares
    c.font = '700 11px system-ui, sans-serif';
    c.strokeStyle = '#ffffffe6'; c.lineWidth = 3;
    const places = D.places.filter((i) => this.placeVisible(i));
    places.sort((a, b) => (b.big ? 1 : 0) - (a.big ? 1 : 0));
    for (const i of places) {
      const [x, y] = this.toScreen(i.x, i.z);
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      if (i.kind === 'metro') {
        c.fillStyle = '#1f6f8b'; c.fillRect(x - 5, y - 5, 10, 10);
        c.fillStyle = '#fff'; c.font = '800 8px system-ui, sans-serif'; c.fillText('M', x, y + 0.5);
        c.font = '700 11px system-ui, sans-serif';
        continue;
      }
      if (i.kind === 'hosp') {
        // hospital (hospitals.js): cuadradito azul con una H y, de cerca, su nombre corto
        const h = s >= 0.3 ? 6 : 4.5;
        c.fillStyle = '#1f5fa8'; c.fillRect(x - h, y - h, h * 2, h * 2);
        c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(x - h, y - h, h * 2, h * 2);
        c.fillStyle = '#fff'; c.font = '900 9px system-ui, sans-serif'; c.fillText('H', x, y + 0.5);
        c.font = '700 11px system-ui, sans-serif';
        take(x - h, y - h, x + h, y + h);
        if (s < 0.3) continue;
        const tw = c.measureText(i.short).width;
        if (!free(x - tw / 2 - 2, y + h + 2, x + tw / 2 + 2, y + h + 15)) continue;
        take(x - tw / 2 - 2, y + h + 2, x + tw / 2 + 2, y + h + 15);
        c.strokeStyle = '#ffffffe6'; c.lineWidth = 3; c.fillStyle = '#163f73';
        halo(i.short, x, y + h + 8.5);
        continue;
      }
      if (i.kind === 'fuel' || i.kind === 'ev') {
        // gasolinera (fuel.js): cuadradito naranja con una G (verde con un rayo, la electrolinera)
        const h = s >= 0.3 ? 5.5 : 4;
        c.fillStyle = i.kind === 'ev' ? '#2b8a4a' : '#d9480f'; c.fillRect(x - h, y - h, h * 2, h * 2);
        c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(x - h, y - h, h * 2, h * 2);
        c.fillStyle = '#fff'; c.font = '900 9px system-ui, sans-serif'; c.fillText(i.kind === 'ev' ? '⚡' : 'G', x, y + 0.5);
        c.font = '700 11px system-ui, sans-serif';
        take(x - h, y - h, x + h, y + h);
        continue;
      }
      if (i.kind === 'ropa') {
        // el ropero (vestuario.js): cuadradito celeste con una camiseta
        const h = s >= 0.3 ? 7 : 5.5;
        c.fillStyle = '#1479b8'; c.fillRect(x - h, y - h, h * 2, h * 2);
        c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(x - h, y - h, h * 2, h * 2);
        camiseta(c, x, y, h * 0.7);
        take(x - h, y - h, x + h, y + h);
        continue;
      }
      if (i.kind === 'fire') {
        // estación de bomberos (fire.js): cuadradito rojo con una B y, de cerca, su número
        const h = s >= 0.3 ? 6 : 4.5;
        c.fillStyle = '#c8161d'; c.fillRect(x - h, y - h, h * 2, h * 2);
        c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(x - h, y - h, h * 2, h * 2);
        c.fillStyle = '#fff'; c.font = '900 9px system-ui, sans-serif'; c.fillText('B', x, y + 0.5);
        c.font = '700 11px system-ui, sans-serif';
        take(x - h, y - h, x + h, y + h);
        if (s < 0.38) continue;
        const tw = c.measureText(i.short).width;
        if (!free(x - tw / 2 - 2, y + h + 2, x + tw / 2 + 2, y + h + 15)) continue;
        take(x - tw / 2 - 2, y + h + 2, x + tw / 2 + 2, y + h + 15);
        c.strokeStyle = '#ffffffe6'; c.lineWidth = 3; c.fillStyle = '#8e0f14';
        halo(i.short, x, y + h + 8.5);
        continue;
      }
      c.fillStyle = i.big ? '#d62839' : '#e5484d';
      c.beginPath(); c.arc(x, y, i.big ? 5 : 3.6, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke();
      const label = i.short || (i.name.length < 22 ? i.name : '');
      if (!label || (!i.big && s < 0.38)) continue;
      const tw = c.measureText(label).width;
      if (!free(x - tw / 2 - 2, y - 19, x + tw / 2 + 2, y - 6)) continue;
      take(x - tw / 2 - 2, y - 19, x + tw / 2 + 2, y - 6);
      c.strokeStyle = '#ffffffe6'; c.lineWidth = 3; c.fillStyle = '#7a1420';
      halo(label, x, y - 12);
    }

    // cerros
    c.font = 'italic 700 12px system-ui, sans-serif';
    for (const h of D.hills) {
      const [x, y] = this.toScreen(h.x, h.z);
      if (x < -60 || y < -20 || x > W + 60 || y > H + 20) continue;
      const t = '▲ ' + h.name;
      const tw = c.measureText(t).width;
      if (!free(x - tw / 2, y - 8, x + tw / 2, y + 8)) continue;
      take(x - tw / 2, y - 8, x + tw / 2, y + 8);
      c.strokeStyle = '#fffc'; c.lineWidth = 3; c.fillStyle = '#6b4b2a';
      halo(t, x, y);
    }

    // barrios: los grandes primero; un barrio se rotula si cabe en la pantalla a esta escala
    for (const h of D.hoods) {
      if (h.x < B.minX || h.x > B.maxX || h.z < B.minZ || h.z > B.maxZ) continue;
      const size = h.r * s;
      if (size < 34) continue;
      const [x, y] = this.toScreen(h.x, h.z);
      if (x < -100 || y < -30 || x > W + 100 || y > H + 30) continue;
      const fs = Math.max(11, Math.min(17, 9 + size / 40));
      c.font = `800 ${fs.toFixed(1)}px system-ui, sans-serif`;
      const t = h.n.toUpperCase();
      const tw = c.measureText(t).width;
      if (tw > size * 2.6) continue;
      const box = [x - tw / 2 - 6, y - fs / 2 - 2, x + tw / 2 + 6, y + fs / 2 + 2];
      if (box[0] < 2 || box[2] > W - 2 || !free(...box)) continue;
      take(...box);
      c.strokeStyle = '#ffffffcc'; c.lineWidth = 3.5; c.fillStyle = '#4a3f55';
      halo(t, x, y);
    }

    // nombres de calles, a lo largo de la calle
    const minS = [0.2, 0.3, 0.7];
    c.font = '600 11px system-ui, sans-serif';
    for (const n of D.names) {
      if (s < minS[n.c]) continue;
      const [x, y] = this.toScreen(n.x, n.z);
      if (x < -80 || y < -20 || x > W + 80 || y > H + 20) continue;
      const tw = c.measureText(n.n).width;
      if (tw > n.len * s * 1.15) continue;
      const ca = Math.abs(Math.cos(n.a)), sa = Math.abs(Math.sin(n.a));
      const hw = (tw / 2) * ca + 7 * sa, hh = (tw / 2) * sa + 7 * ca;
      if (!free(x - hw, y - hh, x + hw, y + hh)) continue;
      take(x - hw, y - hh, x + hw, y + hh);
      c.save(); c.translate(x, y); c.rotate(n.a);
      c.strokeStyle = '#ffffffee'; c.lineWidth = 3; c.fillStyle = '#5a4e3c';
      halo(n.n, 0, 0);
      c.restore();
    }

    // destino: el alfiler (y la línea punteada desde el jugador si no hay ruta)
    if (dest) {
      // los trabajos: amarillo donde espera la persona, verde donde se la deja (jobs.js)
      const col = dest.look === 'pick' ? '#e09b00' : dest.look === 'drop' ? '#1f9d55' : '#7b2cbf';
      // sin ruta todavía (se está cargando, o no hay camino): la línea recta punteada de siempre
      if (!ruta) {
        c.strokeStyle = col; c.lineWidth = 2.5; c.setLineDash([7, 6]);
        c.beginPath(); c.moveTo(ppx, ppy); c.lineTo(dpx, dpy); c.stroke();
        c.setLineDash([]);
      }
      if (dpx > -30 && dpy > -40 && dpx < W + 30 && dpy < H + 10) drawPin(c, dpx, dpy, col);
      else edgeArrow(c, W, H, dpx, dpy, col);
    }
    // jugador: flecha con su rumbo; si quedó fuera de la vista, una flecha en el borde
    if (pl) {
      const hd = pl.vehicle ? pl.vehicle.heading : pl.heading;
      if (ppx > -10 && ppy > -10 && ppx < W + 10 && ppy < H + 10) {
        c.fillStyle = '#1d6fd833'; c.beginPath(); c.arc(ppx, ppy, 17, 0, Math.PI * 2); c.fill();
        c.save(); c.translate(ppx, ppy); c.rotate(hd);
        c.fillStyle = '#1d4ed8'; c.strokeStyle = '#fff'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(12, 0); c.lineTo(-8, 7.5); c.lineTo(-4, 0); c.lineTo(-8, -7.5); c.closePath();
        c.fill(); c.stroke();
        c.restore();
      } else edgeArrow(c, W, H, ppx, ppy, '#1d4ed8');
    }

    // escala
    const target = 110 / s;
    const p10 = Math.pow(10, Math.floor(Math.log10(target)));
    const m = [1, 2, 5, 10].map((f) => f * p10).filter((v) => v <= target).pop() || p10;
    const bl = m * s;
    const bx = 20, by = H - 30;
    c.fillStyle = '#ffffffd9'; c.fillRect(bx - 6, by - 18, bl + 12, 28);
    c.strokeStyle = '#333'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(bx, by - 4); c.lineTo(bx, by + 2); c.lineTo(bx + bl, by + 2); c.lineTo(bx + bl, by - 4); c.stroke();
    c.fillStyle = '#333'; c.font = '700 11px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', bx + bl / 2, by - 9);

    // mira en el centro cuando se usa el teclado: Enter marca ese punto como destino
    if (this.kbd) {
      const mx = W / 2, my = H / 2;
      c.save();
      c.strokeStyle = '#fff'; c.lineWidth = 5;
      c.beginPath(); c.arc(mx, my, 11, 0, Math.PI * 2);
      c.moveTo(mx - 20, my); c.lineTo(mx - 6, my); c.moveTo(mx + 6, my); c.lineTo(mx + 20, my);
      c.moveTo(mx, my - 20); c.lineTo(mx, my - 6); c.moveTo(mx, my + 6); c.lineTo(mx, my + 20);
      c.stroke();
      c.strokeStyle = '#7b2cbf'; c.lineWidth = 2.2; c.stroke();
      c.fillStyle = '#ffffffe6'; c.strokeStyle = '#0006'; c.lineWidth = 1;
      c.font = '700 12px system-ui, sans-serif'; c.textAlign = 'center';
      const txt = 'Enter: marcar destino aquí';
      const tw = c.measureText(txt).width + 14;
      c.beginPath(); c.roundRect ? c.roundRect(mx - tw / 2, my + 26, tw, 20, 10) : c.rect(mx - tw / 2, my + 26, tw, 20); c.fill(); c.stroke();
      c.fillStyle = '#2b1240'; c.fillText(txt, mx, my + 40);
      c.restore();
    }
  }
}

function drawPin(c, x, y, col = '#7b2cbf') {
  c.save();
  c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x - 4, y - 8, x - 10, y - 13, x - 10, y - 20);
  c.arc(x, y - 20, 10, Math.PI, Math.PI * 2);
  c.bezierCurveTo(x + 10, y - 13, x + 4, y - 8, x, y);
  c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y - 20, 3.6, 0, Math.PI * 2); c.fill();
  c.restore();
}

// flecha pegada al borde de la pantalla que apunta hacia algo que quedó fuera de la vista
function edgeArrow(c, W, H, x, y, color) {
  const cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy;
  const m = 26, t = Math.min(Math.abs((W / 2 - m) / (dx || 1e-6)), Math.abs((H / 2 - m) / (dy || 1e-6)));
  const ex = cx + dx * t, ey = cy + dy * t, a = Math.atan2(dy, dx);
  c.save(); c.translate(ex, ey); c.rotate(a);
  c.fillStyle = color; c.strokeStyle = '#fff'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(13, 0); c.lineTo(-7, 9); c.lineTo(-7, -9); c.closePath(); c.fill(); c.stroke();
  c.restore();
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}
