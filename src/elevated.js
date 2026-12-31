// Pasos a desnivel y túneles: calles a otra altura que la del suelo.
// Cada vía es una polilínea con un perfil de altura por distancia (s). Un carro "entra" a la vía
// solo por sus extremos, donde la vía está a la altura del suelo; así el que cruza por debajo
// (o por encima del túnel) sigue en su nivel. Mientras está en la vía, las barandas o paredes lo contienen.
import { asfaltoOn, EDADES } from './asfalto.js';
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { glowMat, poolMat } from './fx.js';
import { patchWet } from './lluvia.js';
import { patchSurface } from './superficies.js';
import { patchLamps } from './noche.js';
import { smooth, perfilPaso } from './pasoperfil.js';

const POOL_Q = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();

const TRAMP = 45; // rampa de entrada de los túneles
const DEPTH = -7.5; // profundidad del túnel
export const XRAY = 1; // capa que se dibuja encima de todo cuando el jugador va por un túnel

const TECHO = 5.95; // tierra que hace falta encima de la calzada del túnel para que ya no se vea la zanja

export class Elevated {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.paths = [];
    this.cells = new Map();
    this.xray = false;
    this.desde = -1; // qué tan hondo empieza el túnel (main.js lo cambia con la cámara detrás del carro)
    this.inTunnel = null; // nombre del túnel donde va el jugador
  }

  async init() {
    let data = null;
    try { data = await fetch('./data/elevated.json').then((r) => (r.ok ? r.json() : null)); } catch { data = null; }
    if (!data) return;
    for (const t of data.tunnels || []) this.add('t', t);
    for (const o of data.overpasses || []) this.add('o', o);
    this.buildMeshes();
    this.world.elev = this;
  }

  add(kind, d) {
    const pts = [];
    for (let i = 0; i < d.p.length; i += 2) pts.push([d.p[i], d.p[i + 1]]);
    const s = [0];
    for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = s[s.length - 1];
    if (L < 20) return;
    const p = { kind, n: d.n || (kind === 't' ? 'Túnel' : ''), w: d.w, hw: d.w / 2 + (kind === 't' ? 1.2 : 0.8), pts, s, L, g: d.g || 0 };
    if (kind === 'o') {
      Object.assign(p, perfilPaso(d, L));
      p.col = d.c || null; // dónde van sus columnas (pipeline/pasos.mjs)
    } else {
      p.sA = 0; p.sB = L;
      const r = Math.min(TRAMP, L / 3);
      p.prof = (x) => DEPTH * smooth(Math.min(x, L - x) / r);
    }
    p.base0 = heightAt(pts[0][0], pts[0][1]);
    p.base1 = heightAt(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    if (kind === 't') [p.zA, p.zB] = this.zanja(p);
    p.id = this.paths.length;
    this.paths.push(p);
    // índice espacial por tramo
    for (let i = 0; i < pts.length - 1; i++) {
      if (s[i + 1] < p.sA || s[i] > p.sB) continue;
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
      const i0 = Math.floor((Math.min(x1, x2) - p.hw) / 30), i1 = Math.floor((Math.max(x1, x2) + p.hw) / 30);
      const j0 = Math.floor((Math.min(z1, z2) - p.hw) / 30), j1 = Math.floor((Math.max(z1, z2) + p.hw) / 30);
      for (let ci = i0; ci <= i1; ci++) for (let cj = j0; cj <= j1; cj++) {
        const k = ci * 100003 + cj;
        let l = this.cells.get(k);
        if (!l) this.cells.set(k, (l = []));
        l.push([p, i]);
      }
    }
  }

  // hasta dónde va la zanja descubierta en cada boca del túnel: donde el cerro ya da para el techo
  zanja(p) {
    const S = this.samples(p, 0, p.L, 2), off = p.w / 2 + 0.8;
    const hay = S.map((q) => Math.min(...[-off, 0, off].map((o) => heightAt(q.x - q.tz * o, q.z + q.tx * o))) - this.yAt(p, q.s, q.x, q.z) > TECHO);
    const tope = Math.min(p.L / 3, TRAMP + 6), a = hay.indexOf(true), z = hay.lastIndexOf(true);
    return [a < 0 ? tope : Math.min(tope, S[a].s), z < 0 ? p.L - tope : Math.max(p.L - tope, S[z].s)];
  }

  // la losa que cubre (x,z) con m metros de margen: su altura sobre el suelo; null si no hay
  losa(x, z, m = 0) {
    for (const [ox, oz] of [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]]) {
      const cand = this.near(x + ox, z + oz);
      if (cand) for (const [p, idx] of cand) {
        if (p.kind !== 'o') continue;
        const q = this.project(p, x, z, idx);
        if (q && q.d < p.hw + m && q.s >= p.sA && q.s <= p.sB) return p.prof(q.s);
      }
      if (!m) break;
    }
    return null;
  }

  // ¿un árbol aquí atravesaría una losa o crecería dentro de la zanja de un túnel?
  estorba(x, z, m = 2.5) {
    if (this.losa(x, z, m) !== null) return true;
    const cand = this.near(x, z);
    if (cand) for (const [p, idx] of cand) {
      if (p.kind !== 't') continue;
      const q = this.project(p, x, z, idx);
      if (q && q.d < p.hw + m && (q.s < p.zA + 2 || q.s > p.zB - 2)) return true;
    }
    return false;
  }

  // otra vía elevada que pasa por (x,z) a la misma altura y: por ahí se cambia de una a otra, sin baranda en medio
  empalme(p, x, z, y, s = null, margen = 0) {
    const cand = this.near(x, z);
    if (cand) for (const [o, idx] of cand) {
      if (o.kind !== 'o') continue;
      let ids = idx;
      if (o === p) { // un lazo que vuelve sobre sí mismo
        if (s === null) continue;
        ids = new Set([...idx].filter((i) => s < o.s[i] - 25 || s > o.s[i + 1] + 25)); // sin el tramo donde ya va
        if (!ids.size) continue;
      }
      const q = this.project(o, x, z, ids);
      if (!q || q.s < o.sA || q.s > o.sB || q.d > o.hw - margen) continue;
      if (Math.abs(this.yAt(o, q.s, x, z) - y) < 0.9) return { o, q };
    }
    return null;
  }

  // ¿la baranda del lado sd se abre en q? (ahí entra o sale otra vía a la misma altura)
  abierta(p, q, sd) {
    const o = sd * (p.w / 2 + 0.7), x = q.x - q.tz * o, z = q.z + q.tx * o;
    return !!this.empalme(p, x, z, this.yAt(p, q.s, q.x, q.z), q.s, 0.4);
  }

  // altura de la calzada en la distancia s
  yAt(p, s, x, z) {
    if (p.kind === 'o') return heightAt(x, z) + p.prof(s);
    return p.base0 + (p.base1 - p.base0) * (s / p.L) + p.prof(s);
  }

  // proyecta (x,z) sobre la vía: distancia s, desvío lateral (con signo) y tangente
  project(p, x, z, only = null) {
    let best = null, bd = Infinity;
    const n = p.pts.length;
    for (let i = 0; i < n - 1; i++) {
      if (only && !only.has(i)) continue;
      const [x1, z1] = p.pts[i], [x2, z2] = p.pts[i + 1];
      const dx = x2 - x1, dz = z2 - z1, l = p.s[i + 1] - p.s[i] || 1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (l * l)));
      const px = x1 + dx * t, pz = z1 + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < bd) {
        bd = d;
        const tx = dx / l, tz = dz / l;
        best = { s: p.s[i] + l * t, lat: (x - px) * -tz + (z - pz) * tx, tx, tz, d };
      }
    }
    return best;
  }

  near(x, z) {
    const l = this.cells.get(Math.floor(x / 30) * 100003 + Math.floor(z / 30));
    if (!l) return null;
    const by = new Map();
    for (const [p, i] of l) { if (!by.has(p)) by.set(p, new Set()); by.get(p).add(i); }
    return by;
  }

  // las vías elevadas o túneles por los que va una calle del grafo: donde coinciden, tienen el mismo eje
  viasDe(e) {
    if (e.vias) return e.vias;
    const S = (e.vias = new Set()), l = e.len || 1, dx = (e.b.x - e.a.x) / l, dz = (e.b.z - e.a.z) / l;
    const n = Math.max(4, Math.ceil(l / 6)), otras = new Set();
    const en = (k) => [e.a.x + dx * l * (k / n), e.a.z + dz * l * (k / n)];
    for (let k = 0; k <= n; k++) for (const p of (this.near(...en(k)) || new Map()).keys()) otras.add(p);
    for (const p of otras) {
      let junto = 0, va = true;
      for (let k = 0; k <= n && va; k++) {
        const q = this.project(p, ...en(k));
        if (q.s < 0.5 || q.s > p.L - 0.5) continue; // antes de su punta o después: la calle sigue sola
        if (q.d < 1.5 && (k === 0 || k === n || Math.abs(q.tx * dx + q.tz * dz) > 0.9)) junto++; else va = false;
      }
      if (va && junto > 1 && (junto - 1) * (l / n) >= Math.min(10, l * 0.5)) S.add(p);
    }
    return S;
  }

  // las alturas (sobre el suelo) por las que una calle pasa por su nudo n
  alturas(e, n) {
    const k = n === e.a ? 'altA' : 'altB';
    if (e[k]) return e[k];
    const h = [];
    for (const p of this.viasDe(e)) {
      const q = this.project(p, n.x, n.z);
      if (q.d < 2 && q.s >= p.sA && q.s <= p.sB) h.push(p.prof(q.s));
    }
    return (e[k] = h.length ? h : [0]);
  }

  // ¿se pasa de una calle a la otra en ese nudo sin caerse? (hay enlaces que en el mapa nacen de media rampa)
  empalman(e, f, n) {
    const B = this.alturas(f, n);
    return this.alturas(e, n).some((h) => B.some((o) => Math.abs(h - o) < 0.9));
  }

  // el tráfico sabe por qué calle va: no se sube a una rampa que solo le pasa al lado, ni sigue por ella cuando su calle
  // se separa (quien maneja, en cambio, va por donde lo lleve el volante)
  suya(v, p) {
    const e = v.ai && v.ai.edge, f = v.ai && v.ai.next;
    if (!e || !e.a) return true;
    return this.viasDe(e).has(p) || !!(f && f.a && this.viasDe(f).has(p));
  }

  // altura de un vehículo; actualiza su estado. El carro del tráfico que entra a la rampa cuando ya va subiendo toma su
  // altura en unos metros, no de un salto
  surface(v) {
    if (!v.ai || !v.ai.edge) return this.altura(v);
    const y0 = v.y, el = v.el, y = this.altura(v);
    if (v.el !== el && y0 !== undefined && Math.abs(y - y0) > 0.12 && Math.abs(y - y0) < 1.3) v.entra = { d: y0 - y, x: v.pos.x, z: v.pos.z };
    if (!v.entra) return y;
    const f = 1 - Math.hypot(v.pos.x - v.entra.x, v.pos.z - v.entra.z) / 8;
    if (f <= 0) { v.entra = null; return y; }
    return y + v.entra.d * f;
  }

  // la altura exacta donde va (v.el = vía en la que va, o null)
  altura(v) {
    const x = v.pos.x, z = v.pos.z, g = heightAt(x, z);
    if (v.el) {
      const p = v.el, q = this.project(p, x, z);
      // pasó la punta de una vía que se une arriba con otra: sigue en la otra
      const paso = q && p.kind === 'o' && ((p.altaA && q.s < 0.01) || (p.altaB && q.s > p.L - 0.01)) && q.d * q.d - q.lat * q.lat > 0.1;
      if (q && !paso && q.s >= p.sA - 0.5 && q.s <= p.sB + 0.5 && Math.abs(q.lat) < p.hw + 1.5) {
        const y = this.yAt(p, q.s, x, z);
        // en los extremos (a ras del suelo) puede salirse por el costado
        if (Math.abs(y - g) < 1.2 && Math.abs(q.lat) > p.hw) v.el = null;
        else {
          // sale por el costado hacia otra vía que va a la misma altura: se pasa antes de quedarse sin losa
          const j = p.kind === 'o' && Math.abs(q.lat) > p.hw - 0.9 && this.empalme(p, x, z, y);
          if (j && j.o !== p && j.o.hw - j.q.d > p.hw - Math.abs(q.lat) + 0.3) { v.el = j.o; v.elQ = j.q; const h = this.yAt(j.o, j.q.s, x, z); v.lift = h - g; return h; } v.elQ = q; v.lift = y - g; return y; }
      } else v.el = null;
    }
    const cand = this.near(x, z);
    if (cand) {
      const prev = v.y ?? g;
      for (const [p, idx] of cand) {
        const q = this.project(p, x, z, idx);
        if (!q || Math.abs(q.lat) > p.hw || q.s < p.sA || q.s > p.sB) continue;
        const y = this.yAt(p, q.s, x, z);
        if (Math.abs(y - prev) < 0.9 && this.suya(v, p)) { v.el = p; v.elQ = q; v.lift = y - g; return y; }
      }
    }
    v.elQ = null;
    v.lift = 0;
    return g;
  }

  // barandas y paredes: no se cae del puente ni atraviesa la pared del túnel
  constrain(v) {
    const p = v.el, q = v.elQ;
    if (!p || !q || Math.abs(v.lift) < 1.2) return false;
    const lim = p.hw - v.r - 0.2;
    if (Math.abs(q.lat) > lim) {
      const j = p.kind === 'o' && this.empalme(p, v.pos.x, v.pos.z, this.yAt(p, q.s, v.pos.x, v.pos.z), null, v.r + 0.2);
      if (j) { v.el = j.o; v.elQ = j.q; return true; }
      const sg = Math.sign(q.lat), push = Math.abs(q.lat) - lim;
      const nx = -q.tz * sg, nz = q.tx * sg; // hacia afuera
      v.pos.x -= nx * push; v.pos.z -= nz * push;
      const vn = v.vel.x * nx + v.vel.z * nz;
      if (vn > 0) {
        v.vel.x -= nx * vn * 1.3; v.vel.z -= nz * vn * 1.3;
        v.vel.x *= 0.92; v.vel.z *= 0.92;
        if (v.bump) v.bump(vn, v.pos.x + nx * v.r, v.pos.z + nz * v.r, -nx, -nz); else v.impact = Math.max(v.impact, vn);
      }
    }
    return true; // va elevado o bajo tierra: los edificios no cuentan
  }

  // pendiente de la vía en la dirección del carro (para frenar en la subida)
  slope(v) {
    const p = v.el, q = v.elQ;
    if (!p || !q) return null;
    const ds = 1.5;
    const s0 = Math.max(p.sA, q.s - ds), s1 = Math.min(p.sB, q.s + ds);
    const dy = (p.prof(s1) - p.prof(s0)) / (s1 - s0 || 1);
    return dy * (Math.cos(v.heading) * q.tx + Math.sin(v.heading) * q.tz);
  }

  // el punto de la vía en la distancia s, con su dirección
  punto(p, s) {
    let i = 0;
    while (i < p.s.length - 2 && p.s[i + 1] < s) i++;
    const l = p.s[i + 1] - p.s[i] || 1, t = (s - p.s[i]) / l, [x1, z1] = p.pts[i], [x2, z2] = p.pts[i + 1];
    return { s, x: x1 + (x2 - x1) * t, z: z1 + (z2 - z1) * t, tx: (x2 - x1) / l, tz: (z2 - z1) / l };
  }

  // ---------- mallas ----------
  samples(p, a, b, step) {
    const out = [];
    const ss = [];
    for (let s = a; s < b - 0.5; s += step) ss.push(s);
    ss.push(b);
    let i = 0;
    for (const s of ss) {
      while (i < p.s.length - 2 && p.s[i + 1] < s) i++;
      const l = p.s[i + 1] - p.s[i] || 1, t = (s - p.s[i]) / l;
      const [x1, z1] = p.pts[i], [x2, z2] = p.pts[i + 1];
      out.push({ s, x: x1 + (x2 - x1) * t, z: z1 + (z2 - z1) * t, tx: (x2 - x1) / l, tz: (z2 - z1) / l });
    }
    // tangentes suavizadas en las esquinas
    for (let k = 0; k < out.length; k++) {
      const A = out[Math.max(0, k - 1)], B = out[Math.min(out.length - 1, k + 1)];
      const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1;
      out[k].tx = dx / l; out[k].tz = dz / l;
    }
    return out;
  }

  buildMeshes() {
    // Los pasos elevados de toda la ciudad iban en una sola malla (más de 600 mil triángulos) que se dibujaba entera
    // en cada cuadro, se mirara a donde se mirara. Ahora va una malla por cuadro de 1 km: three.js descarta sola las
    // que quedan fuera de la vista y lo que se ve no cambia.
    const CELL = 1000, cells = new Map();
    const cellAt = (S) => {
      const q = S[S.length >> 1], k = `${Math.floor(q.x / CELL)}_${Math.floor(q.z / CELL)}`;
      let g = cells.get(k);
      if (!g) cells.set(k, (g = { deck: new Builder(), struct: new Builder(), bulbs: new Builder(), pools: new Builder() }));
      return g;
    };
    const tDeck = new Builder(), tWall = new Builder(), tLamps = new Builder();
    const asphalt = new THREE.Color(asfaltoOn ? EDADES[1] : '#4a4d53'), line = new THREE.Color('#f2f2ee'), concrete = new THREE.Color('#bdb8ae');
    const strip = (b, S, hw, yf, color, y0 = 0) => {
      const base = b.count;
      for (const q of S) {
        const y = yf(q) + y0;
        b.vert(q.x - q.tz * hw, y, q.z + q.tx * hw, 0, 1, 0, color);
        b.vert(q.x + q.tz * hw, y, q.z - q.tx * hw, 0, 1, 0, color);
      }
      for (let k = 0; k < S.length - 1; k++) { const a = base + k * 2; b.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    };
    const wall = (b, S, off, yf, h, th, color, every = 1, skip = null) => {
      for (let k = 0; k < S.length - 1; k += every) {
        const A = S[k], B = S[Math.min(S.length - 1, k + every)];
        if (skip && skip(A, B)) continue;
        const ax = A.x - A.tz * off, az = A.z + A.tx * off, bx = B.x - B.tz * off, bz = B.z + B.tx * off;
        const ya = yf(A), yb = yf(B), len = Math.hypot(bx - ax, bz - az);
        if (len < 0.05) continue;
        const pitch = Math.atan2(yb - ya, len);
        b.addGeometry(PRIM.box, M((ax + bx) / 2, (ya + yb) / 2 + h / 2, (az + bz) / 2, len + 0.1, h, th, Math.atan2(-(bz - az), bx - ax), 0, pitch), color);
      }
    };
    // una franja apoyada en el relieve: puntos a lo ancho cada 2,5 m, para que no flote ni se hunda en una ladera
    const pegada = (b, S, hw, color, y0) => {
      const m = Math.max(1, Math.ceil((hw * 2) / 2.5)), base = b.count;
      for (const q of S) for (let c = 0; c <= m; c++) {
        const o = hw - (c / m) * hw * 2, x = q.x - q.tz * o, z = q.z + q.tx * o;
        b.vert(x, heightAt(x, z) + y0, z, 0, 1, 0, color);
      }
      for (let k = 0; k < S.length - 1; k++) for (let c = 0; c < m; c++) { const a = base + k * (m + 1) + c; b.idx.push(a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2); }
    };
    for (const p of this.paths) {
      if (p.kind === 'o') {
        const S = this.samples(p, p.sA, p.sB, 3);
        if (!S.length) continue;
        const { deck, struct, bulbs, pools } = cellAt(S);
        const yf = (q) => this.yAt(p, q.s, q.x, q.z);
        strip(deck, S, p.w / 2 + 0.6, yf, asphalt, 0.14);
        // la avenida sigue a nivel por debajo: calzada para pasar junto a las rampas y entre las columnas
        if (p.g > p.w + 1) pegada(deck, S, p.g / 2, asphalt, 0.085);
        // línea del centro (o de carriles en una vía de un sentido)
        if (p.w >= 7) strip(deck, S, 0.12, yf, line, 0.16);
        // losa, barandas y columnas
        wall(struct, S, 0, (q) => yf(q) - 1.1, 1.2, p.w + 1.4, concrete);
        // la baranda empieza donde la rampa ya levantó: a ras del suelo se puede salir hacia el carril lateral
        // y se abre donde otra vía elevada se une a la misma altura
        for (const sd of [-1, 1]) wall(struct, S, sd * (p.w / 2 + 0.7), yf, 1.0, 0.45, concrete, 1,
          (A, B) => (p.prof(A.s) < 0.6 && p.prof(B.s) < 0.6) || this.abierta(p, A, sd) || this.abierta(p, B, sd));
        let lastCol = -99, lastLamp = -99;
        for (const q of S) {
          const y = yf(q), g = heightAt(q.x, q.z);
          if (!p.col && y - g > 3 && q.s - lastCol > 16) {
            lastCol = q.s;
            struct.addGeometry(PRIM.box, M(q.x, g + (y - g - 1) / 2, q.z, 1.6, y - g - 1, p.w * 0.55, Math.atan2(-q.tz, q.tx)), '#a9a49a');
          }
          if (y - g > 1.5 && q.s - lastLamp > 30) {
            let sd = (Math.floor(q.s / 30) % 2) ? 1 : -1;
            if (this.abierta(p, q, sd)) sd = -sd; // donde se junta con otra vía no hay borde: el poste va al otro lado
            if (this.abierta(p, q, sd)) continue; // ni de un lado ni del otro: sigue hasta que haya borde
            lastLamp = q.s;
            const off = sd * (p.w / 2 + 0.7);
            const lx = q.x - q.tz * off, lz = q.z + q.tx * off;
            struct.addGeometry(PRIM.cyl6, M(lx, y + 3, lz, 0.18, 6, 0.18), '#3b3f44');
            bulbs.addGeometry(PRIM.box, M(lx + q.tz * sd * 1.2, y + 6, lz - q.tx * sd * 1.2, 0.6, 0.22, 0.6), '#fff1c8');
            // charco de luz sobre la calzada del paso elevado (antes el farol no alumbraba nada)
            pools.addGeometry(POOL_Q, M(lx + q.tz * sd * 1.6, y + 0.2, lz - q.tx * sd * 1.6, 9, 1, 9), '#ffffff', true);
          }
        }
        // columnas en su sitio: k = 0, una al centro o a un lado (a: desvío, b: ancho); k = 1, dos con una viga encima
        // (a y b: el desvío de cada una), para que la calle de abajo pase libre entre ellas
        for (const [sc, k, a, b] of p.col || []) {
          const q = this.punto(p, sc), y = this.yAt(p, sc, q.x, q.z), ry = Math.atan2(-q.tz, q.tx);
          const P = (o) => [q.x - q.tz * o, q.z + q.tx * o];
          const palo = (o, ancho, alto) => { const [x, z] = P(o), g = heightAt(x, z) - 0.4; struct.addGeometry(PRIM.box, M(x, (g + alto) / 2, z, ancho < 1.2 ? 1.1 : 1.6, alto - g, ancho, ry), '#a9a49a'); };
          const viga = (o0, o1) => { const [x, z] = P((o0 + o1) / 2); struct.addGeometry(PRIM.box, M(x, y - 1.55, z, 1.8, 0.95, Math.abs(o1 - o0), ry), '#b3aea4'); };
          if (k === 1) { palo(a, 1.3, y - 1.1); palo(b, 1.3, y - 1.1); viga(Math.min(a, b, -p.w / 2) - 0.65, Math.max(a, b, p.w / 2) + 0.65); }
          else { palo(a, b, y - 1); if (Math.abs(a) > 0.1 || b < p.w * 0.4) viga(-p.w * 0.45, p.w * 0.45); }
        }
      } else {
        const S = this.samples(p, 0, p.L, 4);
        if (!S.length) continue;
        const { struct } = cellAt(S);
        const yf = (q) => this.yAt(p, q.s, q.x, q.z);
        // dentro: calzada, paredes y luces (capa de rayos X)
        strip(tDeck, S, p.w / 2 + 0.8, yf, new THREE.Color('#3c3f45'), 0.1);
        strip(tDeck, S, 0.14, yf, line, 0.13);
        for (const sd of [-1, 1]) wall(tWall, S, sd * (p.w / 2 + 1.1), yf, 5.5, 0.6, new THREE.Color('#d8d2c4'));
        for (const q of S) {
          if (Math.floor(q.s / 4) % 3) continue;
          for (const sd of [-1, 1]) {
            const off = sd * (p.w / 2 + 0.7);
            tLamps.addGeometry(PRIM.box, M(q.x - q.tz * off, yf(q) + 4.6, q.z + q.tx * off, 1.6, 0.25, 0.3, Math.atan2(-q.tz, q.tx)), '#ffe9a8');
          }
        }
        // fuera: bocas del túnel con muros de contención y la viga del portal
        // (solo hasta donde el cerro ya da para el techo; más adentro el túnel va por debajo y arriba sigue el cerro)
        for (const [a, b, dir] of [[0, p.zA, 1], [p.zB, p.L, -1]]) {
          const R = this.samples(p, a, b, 3), hw = p.w / 2 + 0.8;
          if (R.length < 2) continue;
          pegada(struct, R, hw, new THREE.Color('#26282c'), 0.16);
          for (const sd of [-1, 1]) { const o = sd * (p.w / 2 + 1.1); wall(struct, R, o, (q) => heightAt(q.x - q.tz * o, q.z + q.tx * o) - 0.3, 1.3, 0.7, concrete); }
          const q = dir > 0 ? R[R.length - 1] : R[0];
          const g = Math.min(...[-hw, 0, hw].map((o) => heightAt(q.x - q.tz * o, q.z + q.tx * o))), G = Math.max(...[-hw, 0, hw].map((o) => heightAt(q.x - q.tz * o, q.z + q.tx * o)));
          struct.addGeometry(PRIM.box, M(q.x, (g + G + 1.8) / 2, q.z, 2.4, G - g + 1.8, p.w + 3.4, Math.atan2(-q.tz, q.tx)), '#9d978b');
        }
      }
    }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const road = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const add = (b, m, layer = 0) => {
      if (b.empty) return null;
      const mesh = new THREE.Mesh(b.build(), m);
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      if (layer) mesh.layers.set(layer);
      this.scene.add(mesh);
      return mesh;
    };
    for (const g of cells.values()) {
      add(g.struct, mat);
      add(g.deck, road);
      add(g.bulbs, glowMat);
      const pm = add(g.pools, poolMat);
      if (pm) pm.renderOrder = 2;
    }
    patchSurface(road, 'road'); // mismo grano y manchas que el asfalto de abajo (superficies.js)
    patchWet(road, false, 0.3); // la calzada del paso elevado también se moja (lluvia.js)
    patchLamps(road); // y recibe la luz de sus postes en el piso (noche.js)
    add(tDeck, road, XRAY);
    this.tPared = add(tWall, mat, XRAY); // con la cámara detrás del carro se cambian por otras (bocatunel.js)
    this.tLuz = add(tLamps, glowMat, XRAY);
    // velo oscuro bajo el túnel: tapa la ciudad de arriba mientras se maneja adentro
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ color: '#0b0d12', transparent: true, opacity: 0.6, depthWrite: false }));
    veil.rotation.x = -Math.PI / 2;
    veil.layers.set(XRAY);
    veil.renderOrder = -1;
    this.veil = veil;
    this.scene.add(veil);
  }

  // cada cuadro: qué carros se ven por rayos X y si el jugador va en un túnel
  update(player, vehicles) {
    const v = player.vehicle;
    const under = v && v.el && v.el.kind === 't' && v.lift < this.desde;
    this.inTunnel = under ? v.el.n : null;
    this.xray = !!under;
    if (under) this.veil.position.set(v.pos.x, DEPTH - 0.5, v.pos.z);
    for (const c of vehicles) {
      const deep = c.el && c.el.kind === 't' && c.lift < this.desde;
      // con la cámara detrás del carro, el que todavía asoma por la boca se dibuja también con la ciudad
      const x = deep ? (this.desde > -1 && c.lift > -4.5 ? 2 : 1) : 0;
      if (x !== (c.xray || 0)) { c.xray = x; this.capa(c); }
    }
  }

  capa(c) {
    c.mesh.traverse((o) => { o.layers.set(c.xray ? XRAY : 0); if (c.xray === 2) o.layers.enable(0); });
  }
}
