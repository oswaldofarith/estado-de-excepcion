// La carga pesada (arte original, formas simplificadas, letreros con el nombre y sin logotipos).
// 1) Por dónde van los tráileres y camiones con cajón: cada uno lleva un destino (a: el Puerto Marítimo; b: TPG,
//    Naportec, Fertisa o un patio de la 25 de Julio; d: la salida por la vía a Daule; l: la salida por La Aurora) y
//    en cada cruce toma la calle que más lo acerca, según los campos de distancia que calcula pipeline/carga.mjs (los
//    vértices del grafo traen f = [a, b, d, l]). Así entran por el puente Vicente Rocafuerte o bajan por la vía a
//    Daule, recorren la Perimetral entera y llegan a los puertos; ahí esperan un rato (cargan o descargan) y vuelven a
//    salir, unos por La Aurora y otros por la vía a Daule, hasta donde termina el mapa (ahí se quedan parados mientras
//    el jugador esté cerca, para no desaparecer a la vista: traffic.js).
//    No se meten a las calles de barrio. traffic.js los hace aparecer y les pregunta por dónde seguir.
// 2) Los patios de contenedores de las empresas que los guardan, en sus lotes de OpenStreetMap junto a la Perimetral
//    y la 25 de Julio: bloques de contenedores apilados, el muro con el portón y la garita, las grúas apiladoras, las
//    torres de luz y los tráileres esperando; y la fila de tráileres estacionados en el borde de la calle antes de la
//    entrada de Contecon, Fertisa y TPG. Cada lugar se arma al acercarse y se libera al alejarse (north.site).
import * as THREE from 'three';
import { Builder, PRIM, M, addFlatPolygon } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { rng, obx, lamp } from './oeste.js';
import { BOX_COLORS, RIG_SPAN } from './trailer.js';
import { parkSlot } from './parked.js';

// ---------- 1) el tráfico de carga ----------
const TYPES = [['trailer40', 0.4], ['trailer20', 0.13], ['trailerVan', 0.17], ['camion', 0.3]];
export function cargoType(rnd = Math.random) {
  let r = rnd();
  for (const [t, w] of TYPES) if ((r -= w) < 0) return t;
  return 'trailer40';
}
const F = (n, g) => (n && n.f && n.f[g] !== undefined ? n.f[g] : -1);
const EXIT = (g) => g >= 2;
// una de las dos salidas (la otra si desde aquí no se llega a esa)
const exitFor = (n, rnd) => { const g = rnd() < 0.5 ? 2 : 3; return F(n, g) >= 0 ? g : 5 - g; };
const onNet = (e) => !!(e.a.f && e.b.f);
// cuántos de los carros que aparecen en esta calle son de carga: en la ruta, uno de cada tres; cerca de los puertos,
// más de la mitad (la distancia del campo cuenta con peso: unos 1500 son un par de kilómetros por la 25 de Julio)
export function cargoShare(e) {
  // (no aparecen en las calles de barrio, aunque alguna quede en la ruta para entrar a un patio)
  if (!onNet(e) || /residential|living_street|unclassified|service/.test(e.t)) return 0;
  const near = [0, 1].some((g) => F(e.a, g) >= 0 && F(e.a, g) < 1500);
  return near ? 0.6 : e.major || /trunk|primary|link/.test(e.t) ? 0.4 : 0.2;
}
// el plan de un tráiler que aparece en la arista e: el destino y el sentido en que la recorre (bajando por su campo)
export function cargoPlan(e, rnd = Math.random) {
  if (!onNet(e)) return null;
  const x = rnd() < 0.5 ? 2 : 3, y = 5 - x;
  const order = rnd() < 0.42 ? [0, x, 1, y] : rnd() < 0.55 ? [x, 0, 1, y] : [1, 0, x, y];
  for (const g of order) {
    const fa = F(e.a, g), fb = F(e.b, g);
    if (fa < 0 || fb < 0 || fa === fb) continue;
    const [from, to] = fa > fb ? [e.a, e.b] : [e.b, e.a];
    if (e.oneway && from !== e.a) continue;
    return { g, from, to, type: cargoType(rnd) };
  }
  return null;
}
// la siguiente calle: la que baja más por el campo de su destino. Si llegó, cambia de destino (del puerto a la
// salida, o de la salida a un puerto) y espera un rato donde está. Devuelve undefined si está fuera de la ruta
// (traffic.js sigue con su sorteo de siempre, sin calles de barrio).
export function cargoNext(v, ai, rnd = Math.random) {
  const c = v.cargo, n = ai.to;
  if (!c || !n.f) return undefined;
  if (c.leave) return undefined;
  if (F(n, c.g) === 0) {
    // en la salida del norte se va de la ciudad (sigue derecho hasta donde termina el mapa); si desde ahí se pudiera
    // llegar a un puerto, regresaría
    if (EXIT(c.g)) {
      c.g = rnd() < 0.6 ? 0 : 1; if (F(n, c.g) < 0) c.g = 1 - c.g;
      if (F(n, c.g) < 0) { c.leave = true; return undefined; }
    } else { c.g = exitFor(n, rnd); c.stopAt = n; }
  }
  // (si desde aquí no se llega a su destino, va a otro)
  if (F(n, c.g) < 0) { const o = [exitFor(n, rnd), 0, 1].find((g) => F(n, g) > 0); if (o === undefined) return undefined; c.g = o; }
  const cur = F(n, c.g);
  let best = null, bf = cur;
  for (const e of n.edges) {
    if (!e.drive || e.steps || (e.oneway && e.a !== n)) continue;
    const o = e.a === n ? e.b : e.a, f = F(o, c.g);
    if (f >= 0 && f < bf) { bf = f; best = e; }
  }
  return best || undefined;
}
// espera en el puerto: se detiene junto al vértice de llegada entre 12 y 35 s
export function cargoHold(v, ai, dist, dt) {
  const c = v.cargo;
  if (!c) return false;
  if (c.stopAt && c.stopAt === ai.from && !(c.dwell > 0)) { c.dwell = 12 + Math.random() * 23; c.stopAt = null; }
  if (c.stopAt && c.stopAt === ai.to && dist < 12) { c.dwell = 12 + Math.random() * 23; c.stopAt = null; }
  if (c.dwell > 0) { c.dwell -= dt; return true; }
  return false;
}

// ---------- 2) los patios y las filas ----------
const CH = 2.59; // alto de un contenedor
const BOXES = BOX_COLORS.concat(['#a8322a', '#36668f']);
const WALL = '#cfcac0', BAND = '#8a8f94';
// grúa apiladora (reach stacker): el cuerpo sobre cuatro ruedas grandes, la cabina, la pluma inclinada y el
// spreader colgando con un contenedor; mira hacia a
function reachStacker(b, x, y, z, a, R) {
  const col = ['#e0a526', '#c0392b', '#e8742c', '#2f6db5'][Math.floor(R() * 4)];
  const ca = Math.cos(a), sa = Math.sin(a), P = (u, v) => [x + ca * u - sa * v, z + sa * u + ca * v];
  const [bx, bz] = P(-0.5, 0);
  obx(b, bx, y + 0.7, bz, 7.5, 1.5, 3.2, a, col);
  obx(b, ...[P(-3.6, 0)[0]], y + 0.9, P(-3.6, 0)[1], 1.6, 1.9, 3.0, a, '#3a3d40'); // contrapeso
  const [cx, cz] = P(-1.2, -1.0);
  obx(b, cx, y + 2.2, cz, 1.9, 2.1, 1.3, a, '#2b3640'); // cabina
  obx(b, cx, y + 4.3, cz, 2.1, 0.12, 1.5, a, col);
  for (const u of [2.2, -2.6]) for (const v of [-1.55, 1.55]) { const [wx, wz] = P(u, v); b.addGeometry(PRIM.cyl12, M(wx, y + 0.8, wz, 1.6, 0.6, 1.6, -a, Math.PI / 2, 0), '#1a1a1a'); }
  // la pluma: de atrás, arriba de la cabina, hacia adelante y arriba
  const [px, pz] = P(1.6, 0.6);
  b.addGeometry(PRIM.box, M(px, y + 5.6, pz, 9.5, 0.9, 0.9, -a, 0, 0.55), col);
  const [sx, sz] = P(5.6, 0.6);
  obx(b, sx, y + 7.6, sz, 0.4, 0.9, 0.4, a, '#2a2d30');
  // el spreader con un contenedor de 20 o de 40
  const len = R() < 0.5 ? 6.1 : 12.2;
  obx(b, sx, y + 7.2, sz, 2.6, 0.4, len, a, '#e0a526');
  obx(b, sx, y + 7.2 - CH, sz, 2.44, CH - 0.04, len, a, BOXES[Math.floor(R() * BOXES.length)]);
}
// pila de contenedores de 40: las de abajo juntas y la de arriba de otro color (dos cajas por pila)
function stack(b, x, y, z, a, tiers, R, len = 12.2) {
  if (tiers > 1) obx(b, x, y, z, len, (tiers - 1) * CH - 0.04, 2.42, a, BOXES[Math.floor(R() * BOXES.length)]);
  obx(b, x, y + (tiers - 1) * CH, z, len, CH - 0.04, 2.42, a, BOXES[Math.floor(R() * BOXES.length)]);
}

export class Carga {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, C = (north.places && north.places.carga) || {};
    this.C = C; this.w = w;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    for (const [x, z] of C.hide || []) w.exclusions.push({ x, z, r: 3 });
    for (const d of C.depots || []) {
      const lot = [];
      for (let i = 0; i < d.lot.length; i += 2) lot.push([d.lot[i], d.lot[i + 1]]);
      let cx = 0, cz = 0;
      for (const [x, z] of lot) { cx += x; cz += z; }
      cx /= lot.length; cz /= lot.length;
      const r = Math.max(...lot.map(([x, z]) => Math.hypot(x - cx, z - cz)));
      w.treeClear.push({ x: cx, z: cz, r: r * 0.9 });
      // cada bloque de pilas es sólido (se camina y se maneja por los pasillos)
      for (const bl of d.blocks) north.solid(h.ccw(this.blockRing(d, bl)));
      // (los tráileres esperando ya no son sólidos: son de verdad, parked.js, y se pueden tomar y manejar)
      const where = d.z === 'n' ? 'junto a la Perimetral, entre la Prosperina y la vía a Daule' : 'junto a la Av. 25 de Julio, camino al Puerto Marítimo';
      const key = 'cg-' + d.k;
      info(key, d.n, `Patio de contenedores ${where}: las pilas de contenedores de colores, las grúas apiladoras moviéndolos y los tráileres que entran a dejarlos o a recogerlos por el portón con su garita.`, cx, cz, Math.min(160, r), { short: d.n });
      const slug = d.n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const [gx, gz, gnx, gnz] = d.gate;
      if (!lm.pos[slug]) lm.pos[slug] = [gx + gnx * 22 - 25, gz + gnz * 22 - 25]; // main.js corre 25 m al este y al sur
      north.site(key, cx, cz, r + 20, () => this.depot(d, lot));
    }
    // la fila de tráileres en la entrada de cada puerto
    // (en el celular, los ocho primeros)
    for (const q0 of C.queues || []) {
      const q = north.lowSpec ? { k: q0.k, s: q0.s.slice(0, 8) } : q0;
      let x = 0, z = 0;
      for (const s of q.s) { x += s[0]; z += s[1]; }
      x /= q.s.length; z /= q.s.length;
      const r = Math.max(...q.s.map((s) => Math.hypot(s[0] - x, s[1] - z))) + 20;
      north.site('cg-fila-' + q.k, x, z, r, () => this.queue(q));
    }
  }
  rigRing(x, z, a) {
    const ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux, f = RIG_SPAN[0], bk = RIG_SPAN[1], hw = 1.35, out = [];
    for (const [u, v] of [[f, -hw], [f, hw], [-bk, hw], [-bk, -hw]]) out.push(x + ux * u + vx * v, z + uz * u + vz * v);
    return out;
  }
  blockRing(d, [x, z, c, r]) {
    const a = d.a, ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux;
    const BL = c * 12.2 + (c - 1) * 0.4, BW = r * 2.5 + (r - 1) * 0.3, out = [];
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(x + ux * su * BL / 2 + vx * sv * BW / 2, z + uz * su * BL / 2 + vz * sv * BW / 2);
    return out;
  }
  depot(d, lot) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), R = rng(7000 + (d.k % 100000));
    const lowSpec = !!this.north.lowSpec;
    const a = d.a, ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux;
    // el piso del patio: asfalto gastado en todo el lote
    addFlatPolygon(b, d.lot, 0.04, '#8f8f89', heightAt);
    // los bloques: el piso de concreto y las pilas
    for (const [x, z, c, r] of d.blocks) {
      const BL = c * 12.2 + (c - 1) * 0.4, BW = r * 2.5 + (r - 1) * 0.3, y = heightAt(x, z);
      obx(b, x, y + 0.07, z, BL + 3, 0.05, BW + 3, a, '#a3a6a8');
      // en el celular, una caja por media fila (la misma silueta con muchos menos triángulos)
      if (lowSpec) for (let j = 0; j < r; j++) for (let hlf = 0; hlf < 2; hlf++) {
        const n = hlf ? c - Math.floor(c / 2) : Math.floor(c / 2);
        if (!n) continue;
        const L = n * 12.6 - 0.4, u = -BL / 2 + (hlf ? Math.floor(c / 2) * 12.6 : 0) + L / 2, v = -BW / 2 + 1.25 + j * 2.8;
        const tiers = 1 + Math.floor(R() * 4);
        obx(b, x + ux * u + vx * v, y, z + uz * u + vz * v, L, tiers * CH, 2.42, a, BOXES[Math.floor(R() * BOXES.length)]);
      }
      for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) {
        const u = -BL / 2 + 6.1 + i * 12.6, v = -BW / 2 + 1.25 + j * 2.8;
        const tiers = R() < 0.08 ? 0 : 1 + Math.floor(R() * (R() < 0.35 ? 2 : 5));
        if (!tiers) continue;
        const px = x + ux * u + vx * v, pz = z + uz * u + vz * v;
        if (lowSpec) continue;
        if (R() < 0.12) { stack(b, px + ux * 3.06, y, pz + uz * 3.06, a, tiers, R, 6.0); stack(b, px - ux * 3.06, y, pz - uz * 3.06, a, Math.max(1, tiers - 1), R, 6.0); }
        else stack(b, px, y, pz, a, tiers, R);
      }
    }
    // el muro del lote, con el portón abierto
    const [gx, gz, gnx, gnz] = d.gate;
    for (let i = 0; i < lot.length; i++) {
      const [ax, az] = lot[i], [bx, bz] = lot[(i + 1) % lot.length], L = Math.hypot(bx - ax, bz - az);
      if (L < 1) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L, wa = Math.atan2(tz, tx);
      // tramos de 6 m, menos los que caen en el portón (12 m de ancho)
      const n = Math.max(1, Math.round(L / (lowSpec ? 15 : 6)));
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * L, t1 = ((k + 1) / n) * L, mx = ax + tx * (t0 + t1) / 2, mz = az + tz * (t0 + t1) / 2;
        if (Math.hypot(mx - gx, mz - gz) < 7.5) continue;
        const y = heightAt(mx, mz);
        obx(b, mx, y, mz, t1 - t0 + 0.05, 2.2, 0.22, wa, WALL);
        if (!lowSpec) obx(b, mx, y + 2.2, mz, t1 - t0 + 0.05, 0.25, 0.28, wa, BAND);
      }
    }
    // el portón: dos columnas, la garita a un lado, la pluma a rayas y el letrero con el nombre arriba
    {
      const ta = Math.atan2(gnx, -gnz), tx = Math.cos(ta), tz = Math.sin(ta), y = heightAt(gx, gz);
      for (const s of [-1, 1]) obx(b, gx + tx * s * 6.6, y, gz + tz * s * 6.6, 0.9, 5.2, 0.9, ta, '#b9b4aa');
      obx(b, gx, y + 5.2, gz, 14.2, 0.8, 0.7, ta, '#3b4a5a');
      const [kx, kz] = [gx + tx * 9.2 - gnx * 2.5, gz + tz * 9.2 - gnz * 2.5];
      obx(b, kx, y, kz, 2.8, 2.6, 2.6, ta, '#e9e6de');
      obx(b, kx, y + 2.6, kz, 3.4, 0.25, 3.2, ta, '#3b4a5a');
      for (const s of [-1, 1]) obx(b, kx + gnx * 1.31 * s, y + 1.2, kz + gnz * 1.31 * s, 2.0, 0.9, 0.04, ta, '#1e2a35');
      // las plumas (entrada y salida), a rayas rojas y blancas
      for (const s of [-1, 1]) {
        const px = gx + tx * s * 5.8, pz = gz + tz * s * 5.8;
        obx(b, px, y, pz, 0.35, 1.1, 0.35, ta, '#f2c230');
        for (let k = 0; k < 5; k++) obx(b, px - tx * s * (0.6 + k * 1.05), y + 1.0, pz - tz * s * (0.6 + k * 1.05), 1.0, 0.12, 0.12, ta, k % 2 ? '#f4f4f0' : '#c0392b');
      }
      lamp(b, gl, gx + tx * 6.6 - gnx * 1.2, y, gz + tz * 6.6 - gnz * 1.2, 6.5);
      this.signs.push([d.n, Math.min(12, 2.2 + d.n.length * 0.55), 1.1, { bg: '#1f2a36', fg: '#ffffff', sub: 'Patio de contenedores' }, gx + gnx * 0.4, y + 6.35, gz + gnz * 0.4, gnx, gnz]);
    }
    // grúas apiladoras, tráileres esperando y torres de luz
    for (const [x, z, ra] of d.rs) reachStacker(b, x, heightAt(x, z), z, ra, R);
    for (const [i, [x, z, ra, box]] of d.pk.entries()) if (!lowSpec || i % 2 === 0) parkSlot(x, z, ra, { owner: b, type: box ? (R() < 0.2 ? 'rig_van' : 'rig_box') : 'rig_flat' });
    let nl = 0;
    for (const [x, z, c, r] of d.blocks) {
      if (R() > 0.3 || nl > 5) continue;
      const BW = r * 2.5 + (r - 1) * 0.3, BL = c * 12.2 + (c - 1) * 0.4, px = x + vx * (BW / 2 + 3) + ux * BL / 2, pz = z + vz * (BW / 2 + 3) + uz * BL / 2, y = heightAt(px, pz);
      b.addGeometry(PRIM.cyl6, M(px, y + 9, pz, 0.45, 18, 0.45), '#7d858b');
      obx(b, px, y + 18, pz, 2.6, 0.5, 0.6, a, '#5b5f63');
      for (const s of [-1, 1]) gl.addGeometry(PRIM.box, M(px + ux * s * 0.8, y + 17.9, pz + uz * s * 0.8, 0.8, 0.35, 0.65, -a), '#fff1c8');
      nl++;
    }
    return this.pack(g, b, gl);
  }
  queue(q) {
    const g = new THREE.Group(), b = new Builder(), R = rng(9100 + q.k.length * 31 + q.s.length);
    for (const [x, z, a] of q.s) {
      const r = R();
      parkSlot(x, z, a, { owner: b, type: r < 0.62 ? 'rig_box' : r < 0.75 ? 'rig_box20' : r < 0.88 ? 'rig_van' : 'rig_flat' });
    }
    // el Builder vacío igual se arma: así los tráileres de la fila existen mientras exista el lugar
    if (b.empty) b.addGeometry(PRIM.box, M(q.s[0][0], heightAt(q.s[0][0], q.s[0][1]) - 2, q.s[0][1], 0.01, 0.01, 0.01), '#000000');
    return this.pack(g, b);
  }
  get signs() { return (this._signs = this._signs || []); }
  pack(g, b, gl) {
    if (b && b.idx.length) g.add(this.north.mesh(b));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    for (const [text, wd, ht, opts, x, y, z, nx, nz] of this.signs) g.add(this.h.put(this.h.sign(text, wd, ht, opts), x, y, z, nx, nz));
    this._signs = [];
    return g;
  }
}
