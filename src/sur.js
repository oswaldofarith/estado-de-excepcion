// El sur de Guayaquil (arte original, formas simplificadas): el Estadio George Capwell, el Parque
// Forestal con el Teatro Centro Cívico, el Ágora y el monumento a la Patria Joven, el colegio
// Sagrados Corazones, el Mall del Sur, la Universidad Politécnica Salesiana, el Hospital Alcívar,
// SERLI, los Bloques del IESS y los de La Saiba, el parque de la Armada con el cañonero BAE Abdón
// Calderón, Industrial Molinera, la planta sur de CNEL, el colegio 9 de Octubre y los parques
// Chile y España. Como en north.js, cada lugar se arma al acercarse y se libera al alejarse.
// Los contornos vienen de OpenStreetMap (data/places.json → south).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { edgesNear, distToEdge } from './graph.js';

const TAU = Math.PI * 2;
const ID = new THREE.Matrix4();
const netMat = new THREE.MeshLambertMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
const waterMat = new THREE.MeshLambertMaterial({ color: '#3f86a8', transparent: true, opacity: 0.85 });
// bóveda con el eje a lo largo de x (techo de cancha cubierta)
const VAULT = new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
const P3 = (p, y) => [p[0], y, p[1]];
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function cen(p) { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [(x * 2) / p.length, (z * 2) / p.length]; }
function pointIn(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function shrink(p, k) { const [cx, cz] = cen(p), o = []; for (let i = 0; i < p.length; i += 2) o.push(cx + (p[i] - cx) * k, cz + (p[i + 1] - cz) * k); return o; }
// caja con base en y, girada a
function obx(b, x, y, z, L, H, W, a, col) { b.addGeometry(PRIM.box, M(x, y + H / 2, z, L, H, W, -a), col); }
// marco de un contorno: u a lo largo de la fachada, v hacia la calle (v = D/2 es la fachada)
function frame(ring, front) {
  const ob = orientedBox(ring);
  const Ax = ob.ux, Az = ob.uz, Bx = -ob.uz, Bz = ob.ux;
  const fx = front ? front[0] : Bx, fz = front ? front[1] : Bz;
  const dA = fx * Ax + fz * Az, dB = fx * Bx + fz * Bz;
  let nx, nz, Lf, D;
  if (Math.abs(dB) >= Math.abs(dA)) { const s = dB >= 0 ? 1 : -1; nx = Bx * s; nz = Bz * s; Lf = ob.L; D = ob.Wd; }
  else { const s = dA >= 0 ? 1 : -1; nx = Ax * s; nz = Az * s; Lf = ob.Wd; D = ob.L; }
  const tx = -nz, tz = nx;
  const cx = ob.cx, cz = ob.cz, a = Math.atan2(tz, tx);
  const F = (u, v) => [cx + u * tx + v * nx, cz + u * tz + v * nz];
  const rect = (u0, u1, v0, v1) => { const o = []; for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) o.push(...F(u, v)); return o; };
  // caja en coordenadas del marco (u, v), base en y
  const box = (b, u, v, y, l, h, w, col, extra = 0) => { const [x, z] = F(u, v); b.addGeometry(PRIM.box, M(x, y + h / 2, z, l, h, w, -a - extra), col); };
  return { cx, cz, L: Lf, D, nx, nz, tx, tz, a, F, rect, box };
}
// marco desde un rectángulo {x, z, L, W, a}
function frameRect(fp, front) {
  const ux = Math.cos(fp.a), uz = Math.sin(fp.a), r = [];
  for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) r.push(fp.x + su * fp.L / 2 * ux - sv * fp.W / 2 * uz, fp.z + su * fp.L / 2 * uz + sv * fp.W / 2 * ux);
  return frame(r, front);
}
// línea pintada en el piso
function line(f, b, u0, v0, u1, v1, y, col = '#f4f4f0', w = 0.12) {
  const l = Math.hypot(u1 - u0, v1 - v0); if (l < 0.01) return;
  f.box(b, (u0 + u1) / 2, (v0 + v1) / 2, y, l + w, 0.03, w, col, Math.atan2(v1 - v0, u1 - u0));
}
function circle(f, b, u, v, r, y, col, n = 18, from = 0, to = TAU) {
  for (let k = 0; k < n; k++) {
    const t0 = from + ((to - from) * k) / n, t1 = from + ((to - from) * (k + 1)) / n;
    line(f, b, u + Math.cos(t0) * r, v + Math.sin(t0) * r, u + Math.cos(t1) * r, v + Math.sin(t1) * r, y, col);
  }
}
function tree(b, x, z, s, leaf = '#4f8a3f') {
  b.addGeometry(PRIM.cyl6, M(x, 1.5 * s, z, 0.35 * s, 3 * s, 0.35 * s), '#6b5641');
  b.addGeometry(PRIM.ico, M(x, 4 * s, z, 3.4 * s, 2.8 * s, 3.4 * s, x), leaf);
}
function palm(b, x, z, s = 1) {
  b.addGeometry(PRIM.cyl6, M(x, 4 * s, z, 0.4 * s, 8 * s, 0.4 * s), '#8a7a62');
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; b.addGeometry(PRIM.box, M(x + Math.cos(a) * 1.6 * s, 7.8 * s, z + Math.sin(a) * 1.6 * s, 3.4 * s, 0.15, 0.8 * s, -a, 0, -0.35), '#4c8a3c'); }
}
function bench(b, x, z, a) { obx(b, x, 0.42, z, 1.8, 0.1, 0.5, a, '#8a6a4a'); obx(b, x, 0, z, 1.6, 0.42, 0.4, a, '#6b6f73'); }
function lamp(b, gl, x, z, h = 4.5) {
  b.addGeometry(PRIM.cyl6, M(x, h / 2, z, 0.16, h, 0.16), '#2f3438');
  gl.addGeometry(PRIM.sphere, M(x, h + 0.2, z, 0.55, 0.55, 0.55), '#fff1c8');
}
function parkedCar(b, x, z, a, col) {
  obx(b, x, 0.25, z, 4.3, 0.75, 1.8, a, col);
  obx(b, x - Math.cos(a) * 0.3, 1.0, z - Math.sin(a) * 0.3, 2.3, 0.55, 1.6, a, '#2b3640');
}
function ambulance(b, x, z, a) {
  obx(b, x, 0.3, z, 5.6, 2.2, 2.1, a, '#f4f4f0');
  obx(b, x + Math.cos(a) * 1.2, 1.4, z + Math.sin(a) * 1.2, 2.6, 0.35, 2.14, a, '#d0342c');
}
function truck(b, x, z, a, col) {
  const ca = Math.cos(a), sa = Math.sin(a);
  obx(b, x + ca * 4.2, 0.4, z + sa * 4.2, 2.4, 2.6, 2.4, a, col);
  obx(b, x - ca * 1.2, 0.9, z - sa * 1.2, 8, 2.8, 2.5, a, '#e9e6de');
  for (const u of [-3.6, 0.6, 4.2]) for (const v of [-1.15, 1.15]) b.addGeometry(PRIM.cyl8, M(x + u * ca - v * sa, 0.5, z + u * sa + v * ca, 1, 0.4, 1, -a, 0, Math.PI / 2), '#202020');
}
// persona sencilla (estatua): pies en y
function figure(b, x, y, z, a, s, cloth, skin = cloth) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const P = (u, v) => [x + u * ca - v * sa, z + u * sa + v * ca];
  for (const v of [-0.17, 0.17]) { const [px, pz] = P(0, v * s); b.addGeometry(PRIM.box, M(px, y + 0.45 * s, pz, 0.22 * s, 0.9 * s, 0.22 * s, -a), cloth); }
  b.addGeometry(PRIM.box, M(x, y + 1.25 * s, z, 0.34 * s, 0.75 * s, 0.6 * s, -a), cloth);
  for (const v of [-0.38, 0.38]) { const [px, pz] = P(0.05 * s, v * s); b.addGeometry(PRIM.box, M(px, y + 1.25 * s, pz, 0.16 * s, 0.7 * s, 0.16 * s, -a), cloth); }
  b.addGeometry(PRIM.sphere, M(x, y + 1.82 * s, z, 0.34 * s, 0.4 * s, 0.34 * s), skin);
}
// bandera en su asta: la tela mira hacia (nx, nz)
function flag(b, x, z, h, nx, nz, kind = 'ec') {
  b.addGeometry(PRIM.cyl6, M(x, h / 2, z, 0.18, h, 0.18), '#d9dcdf');
  const tx = -nz, tz = nx, a = Math.atan2(tz, tx), w = 3.6;
  const cx = x + tx * (w / 2 + 0.15), cz = z + tz * (w / 2 + 0.15);
  const bands = {
    ec: [['#f7d117', 1.2], ['#1f4fa0', 0.6], ['#d0342c', 0.6]],
    gye: [['#5bb5e6', 0.48], ['#ffffff', 0.48], ['#5bb5e6', 0.48], ['#ffffff', 0.48], ['#5bb5e6', 0.48]],
    navy: [['#1f3f7a', 0.8], ['#ffffff', 0.8], ['#1f3f7a', 0.8]],
    es: [['#c60b1e', 0.6], ['#ffc400', 1.2], ['#c60b1e', 0.6]],
    cl: [['#ffffff', 1.2], ['#d52b1e', 1.2]],
  }[kind];
  let y = h - 0.2;
  for (const [c, t] of bands) { obx(b, cx, y - t, cz, w, t, 0.06, a, c); y -= t; }
}
// letrero en dos caras
function twoSided(g, h, text, w, ht, opts, x, y, z, nx, nz, off = 0.1) {
  g.add(h.put(h.sign(text, w, ht, opts), x + nx * off, y, z + nz * off, nx, nz));
  g.add(h.put(h.sign(text, w, ht, opts), x - nx * off, y, z - nz * off, -nx, -nz));
}
// techo a dos aguas: prisma triangular de largo 1 (eje x), alto 1, ancho 1
const GABLE = (() => {
  const g = new THREE.BufferGeometry();
  const v = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6, 8, 10, 9, 11, 13, 12]);
  g.computeVertexNormals();
  return g;
})();

export class Sur {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.south) || {};
    this.S = S; this.w = w;
    const FR = S.front || {};
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const at = (f, d) => f.F(0, f.D / 2 + d);
    const fr = (this.fr = {});
    const F = (k, ring = S[k]) => (ring ? (fr[k] = frame(ring, FR[k])) : null);

    // ---------- Estadio George Capwell ----------
    if (S.capwell) {
      const ob = orientedBox(S.capwell);
      this.capOb = ob;
      this.capwellSolid(ob);
      info('capwell', 'Estadio George Capwell', 'El estadio de Emelec en el barrio del Centenario, entre la Av. Quito y la calle San Martín: graderías azules y torres de luz.', ob.cx, ob.cz, 140, { short: 'Capwell', big: true });
      north.site('capwell', ob.cx, ob.cz, 120, () => this.capwell(ob));
      const f = F('capwell');
      lm.pos.capwell = lm.pos.estadiocapwell = at(f, 28);
    }

    // ---------- Parque Forestal y el Centro Cívico ----------
    if (S.forestal) {
      const [x, z] = cen(S.forestal);
      info('forestal', 'Parque Forestal', 'El gran parque del sur, con sus árboles, la piscina olímpica, el Ágora y el Teatro Centro Cívico Eloy Alfaro.', x, z, 260, { short: 'Parque Forestal', big: true });
      north.site('forestal', x, z, 260, () => this.forestal());
      lm.pos.forestal = [x, z];
    }
    if (F('teatro')) {
      const f = fr.teatro;
      this.solidOnce('teatro', shrink(S.teatro, 0.97));
      info('civico', 'Teatro Centro Cívico Eloy Alfaro', 'El teatro del Parque Forestal: su gran caja escénica de concreto, el vestíbulo de vidrio y la marquesina.', f.cx, f.cz, 70, { short: 'Centro Cívico' });
      north.site('teatro', f.cx, f.cz, 45, () => this.teatro());
      lm.pos.civico = lm.pos.centrocivico = lm.pos.teatro = at(f, 22);
    }
    if (S.agora) {
      const A = S.agora;
      info('agora', 'Ágora del Centro Cívico', 'El anfiteatro al aire libre junto al teatro, con sus graderías en semicírculo.', A.x, A.z, 30, { short: 'Ágora' });
      north.site('agora', A.x, A.z, A.r + 4, () => this.agora(A));
      lm.pos.agora = [A.x + A.r + 10, A.z];
    }
    if (S.patria) {
      const P = S.patria;
      this.post('patria', P.x, P.z, 4.5);
      info('patriajoven', 'Monumento a la Patria Joven', 'En el Parque Forestal: una columna blanca y un joven con la bandera (diseño propio).', P.x, P.z, 30, { short: 'Patria Joven' });
      north.site('patria', P.x, P.z, 8, () => this.patria(P));
      lm.pos.patriajoven = [P.x + 14, P.z + 6];
    }
    if (F('artes')) {
      const f = fr.artes;
      this.solidOnce('artes', S.artes);
      info('artes', 'Plaza de Artes y Oficios', 'La torre de la plaza de artes y oficios, junto al instituto de artes del Parque Forestal.', f.cx, f.cz, 30, { short: 'Artes y Oficios' });
      north.site('artes', f.cx, f.cz, 15, () => this.artes());
    }

    // ---------- colegios ----------
    if (F('sagrados')) {
      const f = fr.sagrados;
      this.sagLayout();
      for (const [k, r] of this.sag.solids.entries()) this.solidOnce('sag' + k, r);
      info('sagrados', 'Colegio Sagrados Corazones', 'La unidad educativa de las religiosas de los Sagrados Corazones, junto al Parque Forestal: pabellón con arcos, capilla y cancha cubierta.', f.cx, f.cz, 80, { short: 'Sagrados Corazones' });
      north.site('sagrados', f.cx, f.cz, 80, () => this.sagrados());
      lm.pos.sagrados = lm.pos.sagradoscorazones = at(f, 12);
    }
    if (F('nueve')) {
      const f = fr.nueve;
      this.nueveLayout();
      for (const [k, r] of this.nv.solids.entries()) this.solidOnce('nv' + k, r);
      info('nuevedeoctubre', 'Colegio Experimental 9 de Octubre', 'El colegio fiscal de la calle Chile, cerca del Parque España: pabellones alrededor de su patio y la bandera.', f.cx, f.cz, 50, { short: 'Colegio 9 de Octubre' });
      north.site('nueve', f.cx, f.cz, 45, () => this.nueve());
      lm.pos.nuevedeoctubre = lm.pos.colegio9 = at(f, 10);
    }

    // ---------- Mall del Sur ----------
    if (F('mallsur')) {
      const f = fr.mallsur;
      this.solidOnce('mallsur', this.h.ccw(S.mallsur));
      info('mallsur', 'Mall del Sur', 'El gran centro comercial del sur, en la Av. 25 de Julio: tiendas, patio de comidas y cines.', f.cx, f.cz, 160, { short: 'Mall del Sur', big: true });
      north.site('mallsur', f.cx, f.cz, 150, () => this.mallSur());
      lm.pos.mallsur = lm.pos.malldelsur = at(f, 30);
    }

    // ---------- Universidad Politécnica Salesiana ----------
    if (F('salesiana')) {
      const f = fr.salesiana;
      this.upsLayout();
      for (const [k, r] of this.ups.solids.entries()) this.solidOnce('ups' + k, r);
      if (F('salesianaOf')) this.solidOnce('upsof', this.upsOfRing());
      info('salesiana', 'Universidad Politécnica Salesiana', 'La sede de Guayaquil en el barrio del Centenario: sus bloques de aulas, la plaza y la estatua de Don Bosco.', f.cx, f.cz, 110, { short: 'Salesiana', big: true });
      north.site('salesiana', f.cx, f.cz, 120, () => this.salesiana());
      lm.pos.salesiana = lm.pos.ups = at(f, 14);
    }

    // ---------- Hospital Alcívar (sin contorno en OSM: esquina de Coronel y Cañar) ----------
    if (S.alcivar) {
      const f = (fr.alcivar = frameRect(S.alcivar, FR.alcivarRing));
      this.solidOnce('alcivar', f.rect(-f.L / 2 + 1, f.L / 2 - 1, -f.D / 2 + 1, f.D / 2 - 4));
      info('alcivar', 'Hospital Alcívar', 'El hospital de la calle Coronel y Cañar, en el Centenario: torre blanca con vidrios azules y su emergencia.', f.cx, f.cz, 60, { short: 'Hospital Alcívar' });
      north.site('alcivar', f.cx, f.cz, 45, () => this.alcivar());
      lm.pos.alcivar = lm.pos.clinicaalcivar = at(f, 14);
    }

    // ---------- SERLI ----------
    if (F('serli')) {
      const f = fr.serli;
      this.serliLayout();
      for (const [k, r] of this.sr.solids.entries()) this.solidOnce('serli' + k, r);
      info('serli', 'SERLI', 'El centro de rehabilitación SERLI, junto al Parque Forestal: pabellones bajos, jardines y su piscina de terapia.', f.cx, f.cz, 80, { short: 'SERLI' });
      north.site('serli', f.cx, f.cz, 90, () => this.serli());
      lm.pos.serli = at(f, 12);
    }

    // ---------- los bloques ----------
    if (S.iessBlocks && S.iessBlocks.p.length) {
      const B = S.iessBlocks, ux = Math.cos(B.a), uz = Math.sin(B.a);
      this.iessRings = B.p.map(([x, z]) => {
        const r = [];
        for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) r.push(x + su * B.L / 2 * ux - sv * B.W / 2 * uz, z + su * B.L / 2 * uz + sv * B.W / 2 * ux);
        return this.h.ccw(r);
      });
      for (const [k, r] of this.iessRings.entries()) this.solidOnce('iess' + k, r);
      const [x, z] = cen(S.iess);
      info('bloques', 'Bloques del IESS', 'Los bloques multifamiliares del Seguro Social junto al Parque Forestal: edificios de cuatro pisos con sus escaleras y tanques de agua.', x, z, 120, { short: 'Bloques del IESS' });
      north.site('iess', x, z, 150, () => this.bloques(this.iessRings, 4, 11));
      lm.pos.bloques = lm.pos.iess = F('iess') ? at(fr.iess, 10) : [x, z];
    }
    if (S.saiba && S.saiba.length) {
      this.saibaRings = S.saiba.map((r) => this.h.ccw(r));
      for (const [k, r] of this.saibaRings.entries()) this.solidOnce('saiba' + k, r);
      const pts = this.saibaRings.map(cen), x = pts.reduce((s, p) => s + p[0], 0) / pts.length, z = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      info('bloquessaiba', 'Bloques de La Saiba', 'Los bloques de departamentos de La Saiba, alrededor de su parque.', x, z, 70, { short: 'Bloques Saiba' });
      north.site('saibablq', x, z, 60, () => this.bloques(this.saibaRings, 4, 23));
      lm.pos.saiba = lm.pos.bloquessaiba = [x + 30, z];
    }

    // ---------- Parque de la Armada y el BAE Calderón ----------
    if (F('armada')) {
      const f = fr.armada;
      info('armada', 'Parque de la Armada', 'El complejo naval Jambelí, junto a la Primera Zona Naval: anclas, cañones y el cañonero BAE Abdón Calderón.', f.cx, f.cz, 90, { short: 'Parque de la Armada', big: true });
      north.site('armada', f.cx, f.cz, 80, () => this.armada());
      lm.pos.armada = lm.pos.parquearmada = at(f, 12);
    }
    if (F('calderon')) {
      const f = fr.calderon;
      this.solidOnce('calderon', f.rect(-Math.min(f.L, 38) / 2 - 1, Math.min(f.L, 38) / 2 + 1, -5, 5));
      info('calderon', 'Cañonero BAE Abdón Calderón', 'El buque héroe del combate de Jambelí (1941), exhibido en tierra en el parque de la Armada.', f.cx, f.cz, 45, { short: 'BAE Calderón' });
      north.site('calderon', f.cx, f.cz, 30, () => this.calderon());
      lm.pos.calderon = lm.pos.baecalderon = at(f, 14);
    }
    if (F('museoNaval')) {
      const f = fr.museoNaval;
      this.solidOnce('museonaval', f.rect(-f.L / 2 + 2, f.L / 2 - 2, -f.D / 2 + 2, f.D / 2 - 2));
      north.site('museonaval', f.cx, f.cz, 25, () => this.museoNaval());
    }

    // ---------- Industrial Molinera ----------
    if (F('molinera')) {
      const f = fr.molinera;
      this.molLayout();
      for (const [k, r] of this.mol.solids.entries()) this.solidOnce('mol' + k, r);
      info('molinera', 'Industrial Molinera', 'El molino de trigo junto al río, con su fila de silos y la torre del molino.', f.cx, f.cz, 160, { short: 'Molinera', big: true });
      north.site('molinera', f.cx, f.cz, 160, () => this.molinera());
      lm.pos.molinera = at(f, 16);
    }

    // ---------- CNEL ----------
    if (F('cnel')) {
      const f = fr.cnel;
      this.cnelLayout();
      for (const [k, r] of this.cn.solids.entries()) this.solidOnce('cnel' + k, r);
      info('cnelsur', 'Planta Sur de CNEL', 'La planta de la empresa eléctrica en el sur, junto a la subestación Astillero: la vieja casa de máquinas con sus chimeneas y el patio de transformadores.', f.cx, f.cz, 90, { short: 'CNEL Sur' });
      north.site('cnel', f.cx, f.cz, 90, () => this.cnel());
      lm.pos.cnelsur = lm.pos.plantasur = at(f, 12);
    }

    // ---------- parques Chile y España ----------
    if (F('chile')) {
      const f = fr.chile;
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.min(f.L, f.D) * 0.3 });
      this.post('chile-busto', f.cx, f.cz, 2.6);
      info('parquechile', 'Parque Chile', 'Una plaza con árboles en la calle Chile, con su busto, estrella de jardín y bancas (monumento de diseño propio).', f.cx, f.cz, 35, { short: 'Parque Chile' });
      north.site('chile', f.cx, f.cz, 30, () => this.parqueChile());
      lm.pos.parquechile = at(f, 8);
    }
    if (F('espana')) {
      const f = fr.espana;
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.min(f.L, f.D) * 0.32 });
      this.post('espana-fuente', f.cx, f.cz, 9);
      info('parqueespana', 'Parque España', 'El parque del barrio del Astillero con su pileta de azulejos, pérgolas y faroles (diseño propio).', f.cx, f.cz, 45, { short: 'Parque España' });
      north.site('espana', f.cx, f.cz, 45, () => this.parqueEspana());
      lm.pos.parqueespana = at(f, 8);
    }
    // barrios del sur para ?en=
    const o = w.manifest.origin, KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
    const ll = (lat, lon) => [(lon - o.lon) * KX, (o.lat - lat) * KZ];
    Object.assign(lm.pos, {
      centenario: ll(-2.2195, -79.8905), centrosur: ll(-2.2050, -79.8890), lasaiba: ll(-2.2255, -79.8935),
      acacias: ll(-2.2235, -79.9010), sur: ll(-2.2160, -79.8920),
    });
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  post(key, x, z, d) { const r = d / 2; this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]); }
  pack(g, b, bw, gl, extra = []) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    for (const [bb, m] of extra) if (bb.idx.length) g.add(new THREE.Mesh(bb.build(), m));
    return g;
  }
  // bloque rectangular del marco f entre u0..u1 y v0..v1 (vidrio con ventanas si windows)
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }
  sign(g, text, w, ht, opts, f, u, v, y, off = 0.12) { const [x, z] = f.F(u, v); g.add(this.h.put(this.h.sign(text, w, ht, opts), x + f.nx * off, y, z + f.nz * off, f.nx, f.nz)); }

  // ---------- Estadio George Capwell ----------
  capDims(ob) {
    const A = ob.L / 2, B = ob.Wd / 2;
    return { A, B, ai: Math.min(A - 14, 60), bi: Math.min(B - 14, 41) };
  }
  capwellSolid(ob) {
    const { A, B, ai, bi } = this.capDims(ob), g = 4, ux = Math.cos(ob.angle), uz = Math.sin(ob.angle);
    const P = (u, v) => [ob.cx + u * ux - v * uz, ob.cz + u * uz + v * ux];
    const seg = (u0, v0, u1, v1) => { const [x0, z0] = P(u0, v0), [x1, z1] = P(u1, v1); this.w.addSeg(this.w.waterSegs, x0, z0, x1, z1); };
    for (const [a, b] of [[A - 1, B - 1], [ai, bi]]) {
      seg(-a, -b, a, -b); seg(-a, b, a, b);
      for (const e of [-1, 1]) { seg(e * a, -b, e * a, -g); seg(e * a, g, e * a, b); }
    }
    for (const e of [-1, 1]) for (const s of [-1, 1]) seg(e * (A - 1), s * g, e * ai, s * g);
  }
  capwell(ob) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), nb = new Builder();
    const a = ob.angle, ux = Math.cos(a), uz = Math.sin(a);
    const P = (u, v) => [ob.cx + u * ux - v * uz, ob.cz + u * uz + v * ux];
    const f = { F: P, box: (bb, u, v, y, l, hh, ww, col, extra = 0) => { const [x, z] = P(u, v); bb.addGeometry(PRIM.box, M(x, y + hh / 2, z, l, hh, ww, -a - extra), col); } };
    const { A, B, ai, bi } = this.capDims(ob), y = 0;
    const PL = Math.min(105, 2 * ai - 8), PW = Math.min(68, 2 * bi - 6);
    f.box(b, 0, 0, y, 2 * ai, 0.08, 2 * bi, '#6f8f5e');
    const nS = 14;
    for (let k = 0; k < nS; k++) f.box(b, -PL / 2 - 2 + ((PL + 4) * (k + 0.5)) / nS, 0, y + 0.08, (PL + 4) / nS, 0.04, PW + 4, k % 2 ? '#4f9a45' : '#5aa84e');
    const ly = y + 0.12, hl = PL / 2, hw = PW / 2;
    line(f, b, -hl, -hw, hl, -hw, ly); line(f, b, -hl, hw, hl, hw, ly);
    line(f, b, -hl, -hw, -hl, hw, ly); line(f, b, hl, -hw, hl, hw, ly); line(f, b, 0, -hw, 0, hw, ly);
    circle(f, b, 0, 0, 9.15, ly, '#f4f4f0', 22);
    for (const e of [-1, 1]) {
      const u0 = e * hl, u1 = e * (hl - 16.5), u2 = e * (hl - 5.5);
      line(f, b, u0, -20.15, u1, -20.15, ly); line(f, b, u0, 20.15, u1, 20.15, ly); line(f, b, u1, -20.15, u1, 20.15, ly);
      line(f, b, u0, -9.16, u2, -9.16, ly); line(f, b, u0, 9.16, u2, 9.16, ly); line(f, b, u2, -9.16, u2, 9.16, ly);
      for (const v of [-3.66, 3.66]) f.box(b, u0 + e * 0.06, v, ly, 0.12, 2.44, 0.12, '#ffffff');
      f.box(b, u0 + e * 0.06, 0, ly + 2.38, 0.12, 0.12, 7.44, '#ffffff');
      f.box(nb, u0 + e * 1.1, 0, ly, 0.04, 2.44, 7.32, 0);
      for (const v of [-3.66, 3.66]) f.box(nb, u0 + e * 0.6, v, ly, 1.1, 2.44, 0.04, 0);
      f.box(nb, u0 + e * 0.6, 0, ly + 2.42, 1.1, 0.04, 7.32, 0);
    }
    // graderías: azul eléctrico y celeste (los colores del equipo de casa), muy empinadas
    const SEAT = ['#1d4f9c', '#1d4f9c', '#5fb4e6', '#1d4f9c', '#f4f4f0', '#1d4f9c', '#5fb4e6'];
    const longD = B - 1 - bi, endD = A - 1 - ai;
    const nL = 12, nE = 9;
    for (let k = 0; k < nL; k++) {
      const d0 = (longD * k) / nL, hgt = 1.2 + 1.9 * (k + 1), col = k === nL - 1 ? '#d6d9dc' : SEAT[k % SEAT.length];
      for (const e of [-1, 1]) {
        f.box(b, 0, e * (bi + (d0 + longD) / 2), y, 2 * (A - 1), hgt, longD - d0, col);
        f.box(b, 0, e * (bi + d0 + 0.15), y + hgt, 2 * (A - 1), 0.05, 0.3, '#2a3036');
      }
    }
    for (let k = 0; k < nE; k++) {
      const d0 = (endD * k) / nE, hgt = 1.2 + 1.7 * (k + 1), col = k === nE - 1 ? '#d6d9dc' : SEAT[(k + 2) % SEAT.length];
      for (const e of [-1, 1]) for (const s of [-1, 1]) f.box(b, e * (ai + (d0 + endD) / 2), s * (bi / 2 + 3), y, endD - d0, hgt, bi - 6, col);
    }
    // fachada exterior: muro azul con franjas blancas y bocas de acceso
    for (const e of [-1, 1]) {
      f.box(b, 0, e * (B - 0.6), y, 2 * A - 2, 3.2, 0.8, '#1d4f9c');
      f.box(b, 0, e * (B - 0.55), y + 12, 2 * A - 2, 1.2, 0.9, '#f4f4f0');
      f.box(b, 0, e * (B - 0.55), y + 20, 2 * A - 2, 2, 0.9, '#1d4f9c');
      for (let k = -3; k <= 3; k++) f.box(gl, k * (A / 4), e * (B - 0.1), y + 0.4, 3, 2.4, 0.1, '#ffe9c2');
    }
    // techos en voladizo sobre las dos tribunas largas
    for (const e of [-1, 1]) {
      for (let k = 0; k <= 8; k++) f.box(b, -A * 0.8 + (1.6 * A * k) / 8, e * (B - 1.5), y, 0.9, 26, 0.9, '#9aa3a9');
      f.box(b, 0, e * (B - longD / 2 - 2), y + 26, 1.7 * A, 0.5, longD + 4, '#eef1f3');
      f.box(b, 0, e * (bi + 2), y + 25.4, 1.7 * A, 0.9, 0.4, '#1d4f9c');
    }
    // torres de luz en las esquinas
    for (const e of [-1, 1]) for (const s of [-1, 1]) {
      const [x, z] = P(e * (A - 4), s * (B - 4));
      b.addGeometry(PRIM.cyl8, M(x, y + 20, z, 1.1, 40, 1.1), '#7d868c');
      f.box(b, e * (A - 4), s * (B - 4), y + 39, 7, 3.4, 1.2, '#3b434a', -Math.atan2(s, e) + Math.PI / 4);
      f.box(gl, e * (A - 4.6), s * (B - 4.6), y + 39.2, 6.2, 2.8, 0.4, '#fff7da', -Math.atan2(s, e) + Math.PI / 4);
    }
    // marcador sobre una cabecera
    f.box(b, -(A - 3), 0, y + 14, 1, 8, 18, '#2d3439');
    f.box(gl, -(A - 3.6), 0, y + 15, 0.2, 6, 16.4, '#ffd166');
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    g.add(new THREE.Mesh(nb.build(), netMat));
    for (const e of [-1, 1]) {
      const sg = this.h.sign('ESTADIO GEORGE CAPWELL', 34, 4, { bg: '#1d4f9c', sub: 'Barrio del Centenario · Guayaquil' });
      const [x, z] = P(0, e * (B + 0.2));
      this.h.put(sg, x, y + 16, z, -uz * e, ux * e);
      g.add(sg);
    }
    return g;
  }

  // ---------- Parque Forestal ----------
  forestal() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), S = this.S, ring = S.forestal;
    const ob = orientedBox(ring), rnd = rng(77);
    // lo que ya ocupa el parque: teatro, ágora, piscina, colegio, monumento
    const busy = [];
    if (this.fr.teatro) busy.push([this.fr.teatro.cx, this.fr.teatro.cz, 42]);
    if (S.agora) busy.push([S.agora.x, S.agora.z, S.agora.r + 6]);
    if (S.piscina) { const [x, z] = cen(S.piscina); busy.push([x, z, 40]); }
    if (S.patria) busy.push([S.patria.x, S.patria.z, 8]);
    if (this.fr.artes) busy.push([this.fr.artes.cx, this.fr.artes.cz, 12]);
    if (this.fr.sagrados) busy.push([this.fr.sagrados.cx, this.fr.sagrados.cz, 85]);
    const free = (x, z, m) => pointIn(x, z, ring) && !busy.some(([bx, bz, r]) => Math.hypot(x - bx, z - bz) < r + m) && this.clear(x, z, m);
    // un bosque: guayacanes, samanes y ceibos (de ahí el nombre)
    const LEAF = ['#4f8a3f', '#5d9a45', '#3f7a38', '#e2c23a', '#6aa04c'];
    let n = 0;
    for (let k = 0; k < 900 && n < 140; k++) {
      const u = (rnd() - 0.5) * ob.L, v = (rnd() - 0.5) * ob.Wd;
      const x = ob.cx + u * ob.ux - v * ob.uz, z = ob.cz + u * ob.uz + v * ob.ux;
      if (!free(x, z, 3)) continue;
      tree(b, x, z, 0.9 + rnd() * 0.7, LEAF[Math.floor(rnd() * LEAF.length)]);
      n++;
    }
    // juegos infantiles, bancas y faroles en claros
    let play = 0, benches = 0;
    for (let k = 0; k < 600 && (play < 3 || benches < 30); k++) {
      const u = (rnd() - 0.5) * ob.L * 0.9, v = (rnd() - 0.5) * ob.Wd * 0.9;
      const x = ob.cx + u * ob.ux - v * ob.uz, z = ob.cz + u * ob.uz + v * ob.ux;
      if (play < 3 && free(x, z, 9)) { this.playground(b, x, z, rnd() * TAU); busy.push([x, z, 10]); play++; continue; }
      if (benches < 30 && free(x, z, 2)) { const a = rnd() * TAU; bench(b, x, z, a); lamp(b, gl, x + Math.cos(a) * 2, z + Math.sin(a) * 2); benches++; }
    }
    // portada con el nombre, frente a la avenida
    const e = this.entry(ring);
    if (e) {
      const { x, z, nx, nz } = e, tx = -nz, tz = nx, a = Math.atan2(tz, tx);
      for (const s of [-1, 1]) obx(b, x + tx * s * 6, 0, z + tz * s * 6, 1.4, 6, 1.4, a, '#8a6f55');
      obx(b, x, 6, z, 14, 1.2, 1.6, a, '#5d4a37');
      twoSided(g, this.h, 'PARQUE FORESTAL', 11, 1.3, { bg: '#2f5d36' }, x, 6.6, z, nx, nz, 0.85);
      this.post('forestal-portada-a', x + tx * 6, z + tz * 6, 1.6); this.post('forestal-portada-b', x - tx * 6, z - tz * 6, 1.6);
    }
    return this.pack(g, b, null, gl);
  }
  playground(b, x, z, a) {
    const ca = Math.cos(a), sa = Math.sin(a), P = (u, v) => [x + u * ca - v * sa, z + u * sa + v * ca];
    // columpios
    for (const u of [-2.4, 2.4]) { const [px, pz] = P(u - 3, 0); obx(b, px, 0, pz, 0.15, 2.6, 2.2, a, '#d0342c'); }
    { const [px, pz] = P(-3, 0); obx(b, px, 2.5, pz, 5, 0.15, 0.15, a, '#d0342c'); for (const u of [-1.2, 1.2]) { const [qx, qz] = P(-3 + u, 0); obx(b, qx, 0.5, qz, 0.5, 0.06, 0.4, a, '#2f6db5'); } }
    // resbaladera
    { const [px, pz] = P(3, 0); obx(b, px, 0, pz, 1.4, 2.2, 1.4, a, '#f2c230'); const [sx, sz] = P(4.8, 0); b.addGeometry(PRIM.box, M(sx, 1.1, sz, 3.2, 0.12, 0.9, -a, 0, -0.6), '#2f8f5b'); }
    // piso de caucho
    const [cx, cz] = P(0, 0);
    obx(b, cx, 0, cz, 12, 0.05, 6, a, '#c96d3a');
  }
  // punto de la orilla del contorno más cerca de la avenida más ancha
  entry(ring) {
    let best = null;
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x = (ring[i * 2] + ring[j * 2]) / 2, z = (ring[i * 2 + 1] + ring[j * 2 + 1]) / 2;
      const L = Math.hypot(ring[j * 2] - ring[i * 2], ring[j * 2 + 1] - ring[i * 2 + 1]);
      if (L < 20) continue;
      const g = this.roadGap(x, z);
      if (!best || g < best.g) best = { g, x, z, i, j };
    }
    if (!best) return null;
    const [cx, cz] = cen(ring);
    let nx = best.x - cx, nz = best.z - cz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    return { x: best.x - nx * 4, z: best.z - nz * 4, nx, nz };
  }
  // distancia a la calle más cercana (con las calles cargadas en el mundo)
  roadGap(x, z) {
    let best = Infinity;
    for (const e of edgesNear(x, z, 40)) best = Math.min(best, distToEdge(e, x, z).d - (e.w || 6) / 2);
    return best;
  }
  clear(x, z, m) { const g = this.roadGap(x, z); return !isFinite(g) || g > m; }

  // ---------- Teatro Centro Cívico Eloy Alfaro ----------
  teatro() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.teatro, h = this.h;
    const L = f.L * 0.95, D = f.D * 0.95;
    // podio de concreto y la sala (de atrás hacia adelante sube la caja escénica)
    this.block(b, f, -L / 2, L / 2, -D / 2, D / 2, 0, 1.2, '#b9b6ae', '#c9c5bb', false);
    this.block(b, f, -L / 2 + 2, L / 2 - 2, -D / 2 + 2, D * 0.1, 1.2, 14, '#d8d4ca', '#bdb8ad', false);
    // caja escénica: el volumen alto de concreto al fondo
    this.block(b, f, -L * 0.3, L * 0.3, -D / 2 + 2, -D * 0.18, 1.2, 25, '#cfcac0', '#a9a49a', false);
    for (let k = -2; k <= 2; k++) { const [x, z] = f.F(k * L * 0.12, -D * 0.18 + 0.1); obx(b, x, 2, z, 0.6, 22, 0.4, f.a, '#bdb8ad'); }
    // techo inclinado de la sala, de la caja escénica al vestíbulo
    {
      const [x, z] = f.F(0, -D * 0.04);
      b.addGeometry(PRIM.box, M(x, 18, z, L - 6, 0.8, D * 0.32, -f.a, -0.42, 0), '#b2ada3');
    }
    // vestíbulo de vidrio y la gran marquesina
    this.block(bw, f, -L / 2 + 4, L / 2 - 4, D * 0.1, D / 2 - 6, 1.2, 9, '#3e6f8a', '#cfcac0', true);
    obx(gl, ...P3(f.F(0, D / 2 - 5.9), 2), L - 9, 5, 0.1, f.a, '#ffe9c2');
    f.box(b, 0, D / 2 - 3, 9, L + 2, 0.9, 9, '#e7e4dc');
    for (let k = -4; k <= 4; k++) f.box(b, k * (L / 9), D / 2 + 0.6, 1.2, 0.5, 7.8, 0.5, '#9a958c');
    // escalinata de entrada
    for (let k = 0; k < 4; k++) f.box(b, 0, D / 2 + 1.5 + k * 0.6, 0, L * 0.6, 1.2 - k * 0.3, 0.6, '#c9c5bb');
    this.sign(g, 'TEATRO CENTRO CÍVICO', L * 0.6, 2.4, { bg: '#2b2f33', sub: 'Eloy Alfaro' }, f, 0, D / 2 + 1.6, 11.4, 0.4);
    // faroles de la plaza
    for (const s of [-1, 1]) lamp(b, gl, ...f.F(s * L * 0.42, D / 2 + 8), 5);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Ágora ----------
  agora(A) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const r = Math.max(10, A.r), x = A.x, z = A.z;
    // escenario circular al centro-norte y graderías en semicírculo hacia el sur
    b.addGeometry(PRIM.cyl16, M(x, 0.4, z - r * 0.35, r * 0.6, 0.8, r * 0.45), '#c9c5bb');
    obx(b, x, 0.8, z - r * 0.55, r * 0.9, 4.5, 0.4, 0, '#a9a49a');
    for (let k = 0; k < 5; k++) {
      const rr = r * (0.45 + k * 0.12);
      for (let i = 0; i < 14; i++) {
        const t = Math.PI * 0.08 + (Math.PI * 0.84 * (i + 0.5)) / 14;
        const px = x + Math.cos(t) * rr, pz = z - r * 0.2 + Math.sin(t) * rr;
        b.addGeometry(PRIM.box, M(px, (0.5 + k * 0.5) / 2, pz, (Math.PI * rr) / 14 + 0.3, 0.5 + k * 0.5, r * 0.12, -(t + Math.PI / 2)), k % 2 ? '#d8d4ca' : '#c2bdb2');
      }
    }
    for (const s of [-1, 1]) lamp(b, gl, x + s * r * 0.7, z - r * 0.5, 6);
    return this.pack(g, b, null, gl);
  }

  // ---------- Monumento a la Patria Joven (diseño propio) ----------
  patria(P) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    for (let k = 0; k < 3; k++) b.addGeometry(PRIM.box, M(P.x, 0.3 + k * 0.6, P.z, 8 - k * 2, 0.6, 8 - k * 2), '#c9c5bb');
    b.addGeometry(PRIM.box, M(P.x, 1.8 + 8, P.z, 1.4, 16, 1.4), '#f1eee6');
    b.addGeometry(PRIM.cone4, M(P.x, 18.6, P.z, 1.6, 1.6, 1.6, Math.PI / 4), '#f1eee6');
    figure(b, P.x + 1.6, 1.8, P.z, Math.PI / 2, 1.5, '#7a6a52');
    flag(b, P.x + 2.4, P.z + 0.6, 7, 0, 1, 'ec');
    gl.addGeometry(PRIM.box, M(P.x, 1.85, P.z + 2.1, 3, 0.1, 0.1), '#ffe2a0');
    return this.pack(g, b, null, gl);
  }

  // ---------- Plaza de Artes y Oficios ----------
  artes() {
    const g = new THREE.Group(), b = new Builder(), f = this.fr.artes;
    const L = Math.min(f.L, 9), D = Math.min(f.D, 9);
    this.block(b, f, -L / 2, L / 2, -D / 2, D / 2, 0, 18, '#b5654a', '#8c4a3a', false);
    for (let k = 0; k < 4; k++) this.block(b, f, -L / 2 - 0.3, L / 2 + 0.3, -D / 2 - 0.3, D / 2 + 0.3, 4 + k * 4, 4.4 + k * 4, '#e8dcc4', '#8c4a3a', false);
    b.addGeometry(PRIM.cone4, M(f.cx, 18 + 2.5, f.cz, Math.max(L, D) * 1.45, 5, Math.max(L, D) * 1.45, -f.a + Math.PI / 4), '#8c4a3a');
    g.add(this.mesh(b));
    this.sign(g, 'ARTES Y OFICIOS', L * 0.95, 1.1, { bg: '#2b2f33' }, f, 0, D / 2, 14);
    return g;
  }

  // ---------- Colegio Sagrados Corazones ----------
  sagLayout() {
    const f = this.fr.sagrados, L = f.L, D = f.D, solids = [];
    // pabellón principal a lo largo de la calle, capilla en un extremo, cancha cubierta atrás
    const P = { u0: -L / 2 + 6, u1: L / 2 - 22, v0: D / 2 - 20, v1: D / 2 - 6 };
    const C = { u0: L / 2 - 20, u1: L / 2 - 6, v0: D / 2 - 34, v1: D / 2 - 6 };
    const K = { u0: -L / 2 + 10, u1: -L / 2 + 10 + Math.min(44, L * 0.4), v0: -D / 2 + 8, v1: -D / 2 + 8 + Math.min(30, D * 0.3) };
    const W = { u0: -L / 2 + 6, u1: -L / 2 + 18, v0: -D / 2 + 42, v1: D / 2 - 22 };
    for (const r of [P, C, W]) solids.push(f.rect(r.u0, r.u1, r.v0, r.v1));
    this.sag = { P, C, K, W, solids };
  }
  sagrados() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.sagrados, { P, C, K, W } = this.sag;
    const WALL = '#f2ecdc', TRIM = '#3c6fa8', ROOF = '#9c5a43';
    // pabellón de tres pisos con galería de arcos en la planta baja
    this.block(bw, f, P.u0, P.u1, P.v0, P.v1 - 3, 0, 11.4, WALL, ROOF, true);
    for (let y = 3.8; y < 11; y += 3.8) this.block(b, f, P.u0 - 0.1, P.u1 + 0.1, P.v0 - 0.1, P.v1 - 2.9, y, y + 0.3, TRIM, ROOF, false);
    f.box(b, (P.u0 + P.u1) / 2, P.v1 - 1.5, 3.6, P.u1 - P.u0, 0.4, 3, WALL);
    for (let u = P.u0 + 1; u <= P.u1 - 1; u += 3.2) { f.box(b, u, P.v1 - 0.2, 0, 0.6, 3.6, 0.6, WALL); f.box(b, u + 1.6, P.v1 - 0.2, 2.9, 2.6, 0.7, 0.5, WALL); }
    // techo de teja a dos aguas
    { const [x, z] = f.F((P.u0 + P.u1) / 2, (P.v0 + P.v1 - 3) / 2); b.addGeometry(GABLE, M(x, 11.4, z, P.u1 - P.u0 + 1, 3, P.v1 - P.v0 - 2, -f.a), ROOF); }
    // capilla con campanario y cruz
    this.block(b, f, C.u0, C.u1, C.v0, C.v1 - 4, 0, 10, '#f6f1e6', ROOF, false);
    { const [x, z] = f.F((C.u0 + C.u1) / 2, (C.v0 + C.v1 - 4) / 2); b.addGeometry(GABLE, M(x, 10, z, C.v1 - C.v0 - 3, 4, C.u1 - C.u0 + 0.8, -f.a - Math.PI / 2), ROOF); }
    const [tx, tz] = f.F((C.u0 + C.u1) / 2, C.v1 - 3);
    obx(b, tx, 0, tz, 5, 19, 5, f.a, '#f6f1e6');
    obx(b, tx, 15, tz, 5.4, 0.5, 5.4, f.a, TRIM);
    b.addGeometry(PRIM.cone4, M(tx, 21, tz, 6.4, 4, 6.4, -f.a + Math.PI / 4), ROOF);
    obx(b, tx, 23, tz, 0.3, 3, 0.3, f.a, '#e9e6de'); obx(b, tx, 24.2, tz, 1.6, 0.3, 0.3, f.a, '#e9e6de');
    obx(gl, ...P3(f.F((C.u0 + C.u1) / 2, C.v1 - 0.45), 6), 2.2, 0.1, 0.1, f.a, '#ffe2a0');
    // dos corazones en el frontón de la capilla (rojos)
    for (const s of [-1, 1]) { const [hx, hz] = f.F((C.u0 + C.u1) / 2 + s * 0.8, C.v1 - 0.45); b.addGeometry(PRIM.sphere, M(hx, 17, hz, 1.2, 1.2, 0.3, -f.a), '#c8323a'); }
    // pabellón lateral
    this.block(bw, f, W.u0, W.u1, W.v0, W.v1, 0, 7.6, WALL, '#c9c4b8', true);
    this.block(b, f, W.u0 - 0.1, W.u1 + 0.1, W.v0 - 0.1, W.v1 + 0.1, 3.7, 4, TRIM, '#c9c4b8', false);
    // cancha cubierta con bóveda
    const [kx, kz] = f.F((K.u0 + K.u1) / 2, (K.v0 + K.v1) / 2), kl = K.u1 - K.u0, kw = K.v1 - K.v0;
    obx(b, kx, 0, kz, kl, 0.06, kw, f.a, '#3f7fb0');
    for (const s of [-1, 1]) for (let k = 0; k <= 5; k++) { const [px, pz] = f.F(K.u0 + (kl * k) / 5, s < 0 ? K.v0 : K.v1); obx(b, px, 0, pz, 0.4, 6, 0.4, f.a, '#8f979c'); }
    b.addGeometry(VAULT, M(kx, 6, kz, kl + 2, kw * 0.35, kw + 1, -f.a), '#cfd6db');
    for (const s of [-1, 1]) { const [px, pz] = f.F((K.u0 + K.u1) / 2 + s * (kl / 2 - 1.5), (K.v0 + K.v1) / 2); obx(b, px, 2.4, pz, 0.2, 1.1, 1.8, f.a + Math.PI / 2, '#f4f4f0'); }
    flag(b, ...f.F(P.u0 + 4, D_FRONT(f) - 2), 9, f.nx, f.nz, 'ec');
    this.sign(g, 'SAGRADOS CORAZONES', Math.min(26, P.u1 - P.u0 - 4), 2.2, { bg: TRIM, sub: 'Unidad Educativa Bilingüe' }, f, (P.u0 + P.u1) / 2, P.v1 - 2.95, 9.2);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Colegio Experimental 9 de Octubre ----------
  nueveLayout() {
    const f = this.fr.nueve, L = f.L, D = f.D, d = 10, solids = [];
    const A = [-L / 2 + 2, L / 2 - 2, D / 2 - 2 - d, D / 2 - 2];
    const B = [-L / 2 + 2, -L / 2 + 2 + d, -D / 2 + 2, D / 2 - 2 - d];
    const C = [L / 2 - 2 - d, L / 2 - 2, -D / 2 + 2, D / 2 - 2 - d];
    for (const r of [A, B, C]) solids.push(f.rect(...r));
    this.nv = { A, B, C, solids };
  }
  nueve() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.nueve, { A, B, C } = this.nv;
    const WALL = '#efe1b5', TRIM = '#2f5d9c';
    for (const r of [A, B, C]) {
      this.block(bw, f, ...r, 0, 11, WALL, '#c9c4b8', true);
      for (const y of [3.6, 7.3]) this.block(b, f, r[0] - 0.1, r[1] + 0.1, r[2] - 0.1, r[3] + 0.1, y, y + 0.35, TRIM, '#c9c4b8', false);
    }
    // portada central en la fachada
    f.box(b, 0, A[3] + 0.6, 0, 8, 13.5, 1.4, '#f6f1e6');
    obx(gl, ...P3(f.F(0, A[3] + 1.35), 1), 4, 2.6, 0.1, f.a, '#ffe2a0');
    // patio con la cancha y el asta
    const [px, pz] = f.F(0, (B[2] + A[2]) / 2);
    obx(b, px, 0, pz, Math.max(6, C[0] - B[1] - 4), 0.05, Math.max(6, A[2] - B[2] - 4), f.a, '#c96d3a');
    flag(b, ...f.F(0, A[2] - 3), 10, f.nx, f.nz, 'ec');
    this.sign(g, 'COLEGIO 9 DE OCTUBRE', Math.min(22, f.L - 8), 2, { bg: TRIM, sub: 'Fiscal Experimental' }, f, 0, A[3] + 1.4, 11.6);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Mall del Sur ----------
  mallSur() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.mallsur, h = this.h;
    const ring = h.ccw(this.S.mallsur), H = 16;
    addPrism(b, ring, 0, H, '#f2efe8', '#cfd2d4', { windows: false });
    addPrism(b, ring, 3.6, 4.4, '#c8553a', '#cfd2d4', { windows: false });
    addPrism(b, ring, H - 2.6, H - 1, '#2f6db5', '#cfd2d4', { windows: false });
    // entradas: atrio de vidrio en la fachada y en los extremos
    const L = f.L, D = f.D;
    for (const [u, v, nx, nz, w] of [[0, D / 2, f.nx, f.nz, Math.min(30, L * 0.3)], [-L / 2, 0, -f.tx, -f.tz, Math.min(24, D * 0.4)], [L / 2, 0, f.tx, f.tz, Math.min(24, D * 0.4)]]) {
      const [x, z] = f.F(u, v), a = Math.atan2(nz, nx) + Math.PI / 2;
      obx(bw, x + nx * 1.5, 0, z + nz * 1.5, w, H + 4, 3, a, '#5f93b8');
      obx(b, x + nx * 6, 6, z + nz * 6, w + 6, 0.6, 9, a, '#f6f6f4');
      for (const s of [-1, 1]) obx(b, x + nx * 10 - nz * s * (w / 2 + 2), 0, z + nz * 10 + nx * s * (w / 2 + 2), 0.5, 6, 0.5, a, '#9aa0a6');
      obx(gl, x + nx * 3.1, 0.3, z + nz * 3.1, w * 0.8, 4, 0.1, a, '#ffe9c2');
      g.add(h.put(h.sign('MALL DEL SUR', Math.min(26, w + 2), Math.min(26, w + 2) / 6, { bg: '#ffffff', fg: '#c8553a' }), x + nx * 3.2, H + 1.5, z + nz * 3.2, nx, nz));
    }
    // vitrinas encendidas a lo largo de la fachada
    for (const s of [-1, 1]) { const [x, z] = f.F(s * L * 0.3, D / 2 + 0.06); obx(gl, x, 0.4, z, L * 0.28, 3, 0.1, f.a, '#ffe9c2'); }
    // claraboyas y equipos del techo
    for (const s of [-0.3, 0, 0.3]) { const [x, z] = f.F(s * L, 0); b.addGeometry(PRIM.hemi, M(x, H, z, 14, 5, 14), '#a9d0ea'); }
    const rnd = rng(31);
    for (let k = 0; k < 10; k++) { const [x, z] = f.F((rnd() - 0.5) * L * 0.8, (rnd() - 0.5) * D * 0.7); obx(b, x, H, z, 4, 1.8, 3, f.a, '#b5b9bc'); }
    // parqueo delante con carros
    const COLS = ['#c8423b', '#f4f4f0', '#2b2f33', '#7d868c', '#2f6db5', '#e0b23a'];
    for (let k = 0; k < 18; k++) {
      const u = -L * 0.4 + (L * 0.8 * k) / 17, v = D / 2 + 14 + (k % 3) * 0.3;
      const [x, z] = f.F(u, v);
      if (this.clear(x, z, 3) && k % 4 !== 1) parkedCar(b, x, z, f.a + Math.PI / 2, COLS[k % COLS.length]);
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Universidad Politécnica Salesiana ----------
  upsLayout() {
    const f = this.fr.salesiana, L = f.L, D = f.D, solids = [];
    // bloque principal en L: uno a lo largo de la calle y otro al costado; plaza al medio
    const A = [-L / 2 + 4, L / 2 - 4, D / 2 - 18, D / 2 - 4];
    const B = [-L / 2 + 4, -L / 2 + 20, -D / 2 + 4, D / 2 - 22];
    const C = [L / 2 - 30, L / 2 - 4, -D / 2 + 4, -D / 2 + 18];
    for (const r of [A, B, C]) solids.push(f.rect(...r));
    this.ups = { A, B, C, solids };
  }
  upsOfRing() { const f = this.fr.salesianaOf; return f.rect(-f.L / 2 + 3, f.L / 2 - 3, -f.D / 2 + 3, f.D / 2 - 3); }
  salesiana() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.salesiana, { A, B, C } = this.ups;
    const WALL = '#f3f4f2', BLUE = '#1f4f8f';
    this.block(bw, f, ...A, 0, 18, '#7fa6c8', '#c9ced2', true);
    for (let y = 3.6; y < 18; y += 3.6) this.block(b, f, A[0] - 0.15, A[1] + 0.15, A[2] - 0.15, A[3] + 0.15, y, y + 0.4, WALL, '#c9ced2', false);
    this.block(b, f, A[0] - 0.3, A[1] + 0.3, A[2] - 0.3, A[3] + 0.3, 18, 19, BLUE, '#d4d8db', false);
    this.block(bw, f, ...B, 0, 14.4, WALL, '#c9ced2', true);
    this.block(b, f, B[0] - 0.2, B[1] + 0.2, B[2] - 0.2, B[3] + 0.2, 14.4, 15.2, BLUE, '#c9ced2', false);
    this.block(bw, f, ...C, 0, 10.8, WALL, '#c9ced2', true);
    // portal de entrada con el escudo (círculo azul) y la plaza
    f.box(b, 0, A[3] + 1.5, 0, 12, 7, 3, BLUE);
    f.box(b, 0, A[3] + 3.3, 7, 14, 0.6, 3.6, WALL);
    obx(gl, ...P3(f.F(0, A[3] + 3.05), 1), 8, 4, 0.1, f.a, '#ffe9c2');
    const [px, pz] = f.F((B[1] + A[1]) / 2, (A[2] + C[3]) / 2);
    obx(b, px, 0, pz, Math.max(8, A[1] - B[1] - 8), 0.06, Math.max(8, A[2] - C[3] - 6), f.a, '#d8d2c4');
    // Don Bosco sobre su pedestal (diseño propio)
    obx(b, px, 0, pz, 2.2, 2.4, 2.2, f.a, '#c9c5bb');
    figure(b, px, 2.4, pz, f.a + Math.PI / 2, 1.3, '#2b2b30', '#d9c6a5');
    for (let k = 0; k < 6; k++) palm(b, ...f.F(B[1] + 4 + k * ((A[1] - B[1] - 8) / 5), C[3] + 3), 0.8);
    this.sign(g, 'UNIVERSIDAD POLITÉCNICA SALESIANA', Math.min(34, A[1] - A[0] - 6), 2.6, { bg: BLUE, sub: 'Sede Guayaquil' }, f, 0, A[3], 14.6, 0.3);
    flag(b, ...f.F(A[0] + 6, A[3] + 6), 10, f.nx, f.nz, 'ec');
    flag(b, ...f.F(A[0] + 10, A[3] + 6), 10, f.nx, f.nz, 'gye');
    // oficinas al lado
    const fo = this.fr.salesianaOf;
    if (fo) {
      this.block(bw, fo, -fo.L / 2 + 3, fo.L / 2 - 3, -fo.D / 2 + 3, fo.D / 2 - 3, 0, 10.8, WALL, '#c9ced2', true);
      this.block(b, fo, -fo.L / 2 + 2.8, fo.L / 2 - 2.8, -fo.D / 2 + 2.8, fo.D / 2 - 2.8, 10.8, 11.6, BLUE, '#c9ced2', false);
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital Alcívar ----------
  alcivar() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.alcivar, h = this.h;
    const L = f.L, D = f.D, u0 = -L / 2 + 1, u1 = L / 2 - 1, v0 = -D / 2 + 1, v1 = D / 2 - 4;
    this.block(bw, f, u0, u1, v0, v1, 0, 9, '#f1f3f4', '#b9bfc4');
    const tu0 = u0 + 3, tu1 = u1 - 8, tv0 = v0 + 3, tv1 = v1 - 3;
    this.block(bw, f, tu0, tu1, tv0, tv1, 9, 42, '#5b8fbf', '#c9ced2');
    for (let y = 12.3; y < 42; y += 3.3) this.block(b, f, tu0 - 0.15, tu1 + 0.15, tv0 - 0.15, tv1 + 0.15, y, y + 0.35, '#f6f7f8', '#c9ced2', false);
    // franja vertical blanca en la esquina
    this.block(b, f, tu1 - 5, tu1 + 0.3, tv1 - 5, tv1 + 0.3, 9, 44, '#f6f7f8', '#d4d8db', false);
    this.block(b, f, tu0 - 0.4, tu1 + 0.4, tv0 - 0.4, tv1 + 0.4, 42, 43, '#f6f7f8', '#d4d8db', false);
    twoSided(g, h, 'HOSPITAL ALCÍVAR', Math.min(18, tu1 - tu0 - 2), 2.2, { bg: '#1d6f5f' }, ...P3(f.F((tu0 + tu1) / 2, (tv0 + tv1) / 2), 39), f.nx, f.nz, (tv1 - tv0) / 2 + 0.25);
    // emergencia
    const eu = u1 - 6, [ex, ez] = f.F(eu, v1 + 3);
    obx(b, ex, 4, ez, 10, 0.45, 6, f.a, '#f6f7f8'); obx(b, ex, 4.45, ez, 10.2, 0.5, 6.2, f.a, '#d0342c');
    g.add(h.put(h.sign('EMERGENCIA', 8, 1.1, { bg: '#d0342c' }), ...P3(f.F(eu, v1 + 6.15), 5.2), f.nx, f.nz));
    ambulance(b, ...f.F(eu - 2, v1 + 4), f.a + Math.PI / 2);
    obx(gl, ...P3(f.F(u0 + 10, v1 + 0.06), 0.3), 9, 3, 0.1, f.a, '#fff1d0');
    return this.pack(g, b, bw, gl);
  }

  // ---------- SERLI ----------
  serliLayout() {
    const f = this.fr.serli, L = f.L, D = f.D, solids = [];
    const A = [-L / 2 + 5, L / 2 - 5, D / 2 - 18, D / 2 - 5];
    const B = [-L / 2 + 5, -L / 2 + 19, -D / 2 + 6, D / 2 - 26];
    const C = [L / 2 - 19, L / 2 - 5, -D / 2 + 6, D / 2 - 26];
    for (const r of [A, B, C]) solids.push(f.rect(...r));
    this.sr = { A, B, C, solids };
  }
  serli() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.serli, { A, B, C } = this.sr;
    const WALL = '#f4efe2', GREEN = '#3f8f5f';
    for (const r of [A, B, C]) {
      this.block(bw, f, ...r, 0, 7.4, WALL, '#c9c4b8', true);
      this.block(b, f, r[0] - 0.2, r[1] + 0.2, r[2] - 0.2, r[3] + 0.2, 7.4, 8, GREEN, '#c9c4b8', false);
    }
    // rampa de acceso con baranda (es un centro de rehabilitación)
    for (let k = 0; k < 2; k++) { const [x, z] = f.F(-8 + k * 16, A[3] + 2.5); b.addGeometry(PRIM.box, M(x, 0.4, z, 14, 0.2, 2.2, -f.a, 0, k ? 0.06 : -0.06), '#c9c5bb'); }
    f.box(b, 0, A[3] + 3.7, 0.4, 30, 1, 0.1, '#9aa0a6');
    // jardín central con piscina de terapia cubierta por un alero
    const cu = (B[1] + C[0]) / 2, cv = (B[2] + A[2]) / 2, cw = C[0] - B[1] - 10, cd = A[2] - B[2] - 10;
    const [px, pz] = f.F(cu, cv);
    obx(b, px, 0, pz, Math.max(6, cw * 0.5), 0.3, Math.max(4, cd * 0.35), f.a, '#d8d2c4');
    const water = new Builder();
    obx(water, px, 0.32, pz, Math.max(5, cw * 0.45), 0.02, Math.max(3, cd * 0.3), f.a, '#ffffff');
    for (const s of [-1, 1]) for (const t of [-1, 1]) { const [qx, qz] = f.F(cu + s * cw * 0.27, cv + t * cd * 0.2); obx(b, qx, 0, qz, 0.3, 4, 0.3, f.a, '#8f979c'); }
    obx(b, px, 4, pz, cw * 0.6, 0.25, cd * 0.45, f.a, '#e7ecee');
    const rnd = rng(9);
    for (let k = 0; k < 14; k++) { const [x, z] = f.F(cu + (rnd() - 0.5) * cw, cv + (rnd() - 0.5) * cd); if (Math.hypot(x - px, z - pz) > Math.max(cw, cd) * 0.3) tree(b, x, z, 0.7, '#5d9a45'); }
    this.sign(g, 'SERLI', 10, 2, { bg: GREEN, sub: 'Centro de rehabilitación' }, f, 0, A[3] + 0.2, 6);
    return this.pack(g, b, bw, gl, [[water, waterMat]]);
  }

  // ---------- los bloques: cuatro pisos, escalera exterior, tanques en la azotea ----------
  bloques(rings, floors, seed) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), rnd = rng(seed);
    const COLS = ['#e9d8a6', '#d9e4dc', '#f0d5c0', '#d6dfea', '#efe6c8', '#e6cfc7'];
    for (const r of rings) {
      const ob = orientedBox(r), H = floors * 2.8, col = COLS[Math.floor(rnd() * COLS.length)];
      addPrism(bw, r, 0, H, col, '#b9b6ae', { windows: true });
      const a = ob.angle, ux = ob.ux, uz = ob.uz, px = -uz, pz = ux;
      // franjas de piso
      for (let k = 1; k < floors; k++) addPrism(b, shrink(r, 1.01), k * 2.8 - 0.15, k * 2.8 + 0.1, '#f4f4f0', '#b9b6ae', { windows: false });
      // caja de escalera al frente, con calados
      for (const s of ob.L > 26 ? [-0.25, 0.25] : [0]) {
        const sx = ob.cx + ux * ob.L * s + px * (ob.Wd / 2 + 1.4), sz = ob.cz + uz * ob.L * s + pz * (ob.Wd / 2 + 1.4);
        obx(b, sx, 0, sz, 3.4, H + 1.2, 2.8, a, '#cfcac0');
        for (let k = 0; k < floors; k++) obx(b, sx + px * 1.42, k * 2.8 + 1, sz + pz * 1.42, 2.6, 1.2, 0.05, a, '#7f7a70');
        obx(gl, sx + px * 1.44, 0.3, sz + pz * 1.44, 1.2, 2, 0.05, a, '#ffe9c2');
      }
      // tanques de agua y ropa tendida en la azotea
      for (const s of [-0.3, 0.3]) b.addGeometry(PRIM.cyl8, M(ob.cx + ux * ob.L * s, H + 0.9, ob.cz + uz * ob.L * s, 1.6, 1.8, 1.6), s < 0 ? '#2b2f33' : '#3a5a8a');
      obx(b, ob.cx - px * ob.Wd * 0.2, H + 1.2, ob.cz - pz * ob.Wd * 0.2, ob.L * 0.4, 0.8, 0.04, a, ['#d0342c', '#f2c230', '#2f6db5'][Math.floor(rnd() * 3)]);
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Parque de la Armada ----------
  armada() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), f = this.fr.armada, h = this.h;
    const L = f.L, D = f.D;
    // explanada, palmeras en hilera y faroles
    for (let k = 0; k < 8; k++) { const u = -L / 2 + 6 + ((L - 12) * k) / 7; palm(b, ...f.F(u, D / 2 - 4)); lamp(b, gl, ...f.F(u + 4, D / 2 - 6)); }
    // anclas, cañones antiguos y bancas
    const anchor = (x, z, a) => {
      obx(b, x, 0, z, 2.4, 0.4, 2.4, a, '#c9c5bb');
      obx(b, x, 0.4, z, 0.4, 4, 0.4, a, '#2b2f33');
      obx(b, x, 4, z, 2.2, 0.3, 0.3, a, '#2b2f33');
      b.addGeometry(PRIM.cyl16, M(x, 0.9, z, 3.2, 0.3, 3.2, -a, Math.PI / 2, 0), '#2b2f33');
    };
    anchor(...f.F(-L * 0.3, D / 2 - 12), f.a);
    anchor(...f.F(L * 0.3, D / 2 - 12), f.a);
    for (const s of [-1, 1]) {
      const [x, z] = f.F(s * L * 0.15, D / 2 - 14);
      obx(b, x, 0, z, 1.6, 0.8, 2.4, f.a, '#5a4632');
      b.addGeometry(PRIM.cyl8, M(x, 1.2, z, 0.6, 3, 0.6, -f.a, Math.PI / 2, 0), '#2f3438');
    }
    for (let k = 0; k < 6; k++) bench(b, ...f.F(-L / 2 + 10 + k * ((L - 20) / 5), -D * 0.1), f.a);
    // mástiles: Ecuador, Guayaquil y la Armada
    [['ec', -4], ['navy', 0], ['gye', 4]].forEach(([k, u]) => flag(b, ...f.F(u, D / 2 - 8), 11, f.nx, f.nz, k));
    // portada
    const [ex, ez] = f.F(0, D / 2 - 1);
    for (const s of [-1, 1]) obx(b, ex + f.tx * s * 5, 0, ez + f.tz * s * 5, 1, 4.5, 1, f.a, '#f4f4f0');
    obx(b, ex, 4.5, ez, 11, 0.8, 1.2, f.a, '#1f3f7a');
    twoSided(g, h, 'PARQUE DE LA ARMADA', 9.6, 1, { bg: '#1f3f7a' }, ex, 4.9, ez, f.nx, f.nz, 0.65);
    return this.pack(g, b, null, gl);
  }

  // ---------- el cañonero BAE Abdón Calderón, en tierra ----------
  calderon() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), f = this.fr.calderon, h = this.h;
    const Lb = Math.min(f.L * 0.92, 36), a = f.a;
    // pileta seca (agua de adorno) y la cuna de concreto
    const water = new Builder();
    f.box(b, 0, 0, 0, Lb + 6, 0.5, 11, '#c9c5bb');
    f.box(water, 0, 0.5, 0, Lb + 4.6, 0.04, 9.6, '#ffffff');
    for (const u of [-Lb * 0.3, 0, Lb * 0.3]) f.box(b, u, 0, 0.5, 1.6, 1.6, 4.6, '#9aa0a6');
    // casco gris con línea de flotación roja, proa afilada
    const y0 = 2.1;
    f.box(b, -Lb * 0.06, 0, y0, Lb * 0.82, 1.4, 5.6, '#8b2a24');
    f.box(b, -Lb * 0.06, 0, y0 + 1.4, Lb * 0.84, 2.2, 6.2, '#6f7a80');
    for (let k = 0; k < 4; k++) { const t = k / 4; f.box(b, Lb * (0.36 + t * 0.12), 0, y0 + 0.4 * (1 - t), Lb * 0.12, 3.2 - t * 0.4, 5.8 * (1 - t * 0.7), '#6f7a80'); }
    f.box(b, -Lb * 0.06, 0, y0 + 3.6, Lb * 0.86, 0.15, 6.4, '#a58b6a'); // cubierta de madera
    // superestructura blanca, puente, chimenea y mástil
    f.box(b, -Lb * 0.05, 0, y0 + 3.75, Lb * 0.28, 2.4, 4, '#ecebe6');
    f.box(b, Lb * 0.05, 0, y0 + 6.15, Lb * 0.12, 2, 3.6, '#ecebe6');
    f.box(gl, Lb * 0.11 + 0.01, 0, y0 + 6.9, 0.1, 0.6, 3, '#ffe9c2');
    { const [x, z] = f.F(-Lb * 0.12, 0); b.addGeometry(PRIM.cyl12, M(x, y0 + 8, z, 1.6, 4, 1.6), '#2b2f33'); }
    { const [x, z] = f.F(Lb * 0.0, 0); b.addGeometry(PRIM.cyl6, M(x, y0 + 11, z, 0.3, 10, 0.3), '#d9dcdf'); obx(b, x, y0 + 13, z, 0.2, 0.2, 4, a, '#d9dcdf'); }
    // cañones de proa y popa
    for (const [u, s] of [[Lb * 0.28, 1], [-Lb * 0.36, -1]]) {
      const [x, z] = f.F(u, 0);
      b.addGeometry(PRIM.cyl12, M(x, y0 + 4.1, z, 1.6, 0.8, 1.6), '#5a6066');
      const [cx, cz] = f.F(u + s * 1.6, 0);
      b.addGeometry(PRIM.cyl8, M(cx, y0 + 4.5, cz, 0.35, 3, 0.35, -a, 0, Math.PI / 2), '#3b4045');
    }
    // barandas
    for (const s of [-1, 1]) f.box(b, -Lb * 0.06, s * 3.05, y0 + 3.75, Lb * 0.84, 0.8, 0.08, '#d9dcdf');
    // número en el casco
    for (const s of [-1, 1]) {
      const [x, z] = f.F(Lb * 0.3, s * 3.12);
      g.add(h.put(h.sign('C-11', 2.4, 1, { bg: '#6f7a80' }), x, y0 + 2.4, z, -f.tx * 0 + f.nx * s, f.nz * s));
    }
    this.sign(g, 'BAE ABDÓN CALDERÓN', 12, 1.4, { bg: '#1f3f7a', sub: 'Combate de Jambelí · 1941' }, f, 0, 5.6, 1.6, 0.05);
    return this.pack(g, b, null, gl, [[water, waterMat]]);
  }
  museoNaval() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), f = this.fr.museoNaval;
    const L = f.L, D = f.D;
    this.block(bw, f, -L / 2 + 2, L / 2 - 2, -D / 2 + 2, D / 2 - 2, 0, 6, '#f4f4f0', '#9aa0a6', true);
    this.block(b, f, -L / 2 + 1.6, L / 2 - 1.6, -D / 2 + 1.6, D / 2 - 1.6, 6, 6.8, '#1f3f7a', '#9aa0a6', false);
    this.sign(g, 'MUSEO NAVAL', Math.min(12, L - 6), 1.4, { bg: '#1f3f7a' }, f, 0, D / 2 - 2, 4.6);
    return this.pack(g, b, bw, null);
  }

  // ---------- Industrial Molinera ----------
  molLayout() {
    const f = this.fr.molinera, L = f.L, D = f.D, solids = [];
    const nS = Math.max(4, Math.min(10, Math.floor((L * 0.45) / 10.5)));
    const sv = D / 2 - 18; // fila de silos cerca de la calle
    const su0 = -L / 2 + 14;
    const silos = [];
    for (let k = 0; k < nS; k++) silos.push([su0 + k * 10.5, sv]);
    const sw = [su0 - 6, su0 + (nS - 1) * 10.5 + 6, sv - 6, sv + 6];
    const mill = [sw[1] + 4, sw[1] + 4 + Math.min(34, L * 0.15), D / 2 - 30, D / 2 - 6];
    const sheds = [];
    for (let k = 0; k < 3; k++) { const v0 = -D / 2 + 8 + k * ((D - 50) / 3); sheds.push([-L / 2 + 10, L / 2 - 30, v0, v0 + (D - 50) / 3 - 8]); }
    solids.push(f.rect(...sw), f.rect(...mill), ...sheds.map((r) => f.rect(...r)));
    this.mol = { silos, sw, mill, sheds, solids };
  }
  molinera() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.molinera, { silos, sw, mill, sheds } = this.mol;
    const H = 32;
    for (const [u, v] of silos) {
      const [x, z] = f.F(u, v);
      b.addGeometry(PRIM.cyl16, M(x, H / 2, z, 10, H, 10), '#ebe7dd');
      b.addGeometry(PRIM.cone8, M(x, H + 1, z, 10.2, 2, 10.2), '#d6d2c8');
      for (let k = 1; k < 6; k++) b.addGeometry(PRIM.cyl16, M(x, k * 5.4, z, 10.15, 0.25, 10.15), '#c9c5bb');
    }
    // galería de bandas transportadoras sobre los silos
    f.box(b, (sw[0] + sw[1]) / 2, (sw[2] + sw[3]) / 2, H + 2, sw[1] - sw[0], 3, 3.4, '#b8b3a8');
    // torre del molino
    this.block(bw, f, ...mill, 0, 40, '#f0ebe0', '#bdb8ad', true);
    this.block(b, f, mill[0] + 4, mill[1] - 4, mill[2] + 4, mill[2] + 12, 40, 46, '#e6e1d6', '#bdb8ad', false);
    f.box(b, mill[0] - (mill[0] - sw[1]) / 2, sw[2] + 6, H + 2, mill[0] - sw[1] + 2, 3, 3, '#b8b3a8');
    // galpones con techo a dos aguas y muelles de carga
    for (const r of sheds) {
      this.block(b, f, ...r, 0, 9, '#dcd7cc', '#9aa3a9', false);
      const [x, z] = f.F((r[0] + r[1]) / 2, (r[2] + r[3]) / 2);
      b.addGeometry(GABLE, M(x, 9, z, r[1] - r[0] + 0.6, 3.5, r[3] - r[2] + 0.6, -f.a), '#9aa3a9');
      for (let k = 0; k < 4; k++) f.box(b, r[0] + 10 + k * ((r[1] - r[0] - 20) / 3), r[3] + 0.1, 0, 4.5, 5, 0.2, '#5a6066');
    }
    // camiones esperando carga
    const TCOL = ['#c8423b', '#2f6db5', '#f2c230'];
    for (let k = 0; k < 3; k++) { const [x, z] = f.F(sheds[0][0] + 14 + k * 16, sheds[0][3] + 7); truck(b, x, z, f.a, TCOL[k]); }
    // nombre en lo alto de los silos y de la torre
    this.sign(g, 'INDUSTRIAL MOLINERA', Math.min(44, sw[1] - sw[0] - 4), 4, { bg: '#ffffff', fg: '#b3262c' }, f, (sw[0] + sw[1]) / 2, sw[3] - 0.6, H - 6, 0.8);
    twoSided(g, this.h, 'MOLINERA', 14, 2.4, { bg: '#b3262c' }, ...P3(f.F((mill[0] + mill[1]) / 2, (mill[2] + mill[3]) / 2), 36), f.nx, f.nz, (mill[3] - mill[2]) / 2 + 0.2);
    for (let k = 0; k < 4; k++) gl.addGeometry(PRIM.sphere, M(...P3(f.F(sw[0] + k * ((sw[1] - sw[0]) / 3), sw[3]), H + 4), 0.6, 0.6, 0.6), '#ff5b3a');
    return this.pack(g, b, bw, gl);
  }

  // ---------- Planta sur de CNEL ----------
  cnelLayout() {
    const f = this.fr.cnel, L = f.L, D = f.D, solids = [];
    const office = [-L / 2 + 4, -L / 2 + 4 + Math.min(40, L * 0.3), -D / 2 + 6, D / 2 - 6];
    const hall = [office[1] + 6, office[1] + 6 + Math.min(52, L * 0.35), -D / 2 + 8, D / 2 - 10];
    const yard = [hall[1] + 6, L / 2 - 4, -D / 2 + 4, D / 2 - 4];
    solids.push(f.rect(...office), f.rect(...hall));
    this.cn = { office, hall, yard, solids };
    // el patio va cercado
    const [a0, a1, b0, b1] = yard;
    for (const [u0, v0, u1, v1] of [[a0, b0, a1, b0], [a1, b0, a1, b1], [a1, b1, a0, b1], [a0, b1, a0, b0]]) {
      const [x0, z0] = f.F(u0, v0), [x1, z1] = f.F(u1, v1);
      this.w.addSeg(this.w.waterSegs, x0, z0, x1, z1);
    }
  }
  cnel() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.cnel, { office, hall, yard } = this.cn;
    const BLUE = '#1f5fa8', ORANGE = '#f28c28';
    // edificio de oficinas
    this.block(bw, f, ...office, 0, 14, '#eef1f3', '#b9bfc4', true);
    this.block(b, f, office[0] - 0.2, office[1] + 0.2, office[2] - 0.2, office[3] + 0.2, 14, 15, BLUE, '#b9bfc4', false);
    this.block(b, f, office[0] - 0.15, office[1] + 0.15, office[3] - 0.5, office[3] + 0.15, 3.4, 4, ORANGE, '#b9bfc4', false);
    // casa de máquinas antigua: ladrillo, ventanales y dos chimeneas
    this.block(b, f, ...hall, 0, 16, '#a85a3e', '#7d7a74', false);
    for (let k = 0; k < 6; k++) f.box(gl, hall[0] + 5 + k * ((hall[1] - hall[0] - 10) / 5), hall[3] + 0.06, 4, 3, 8, 0.1, '#fff1d0');
    { const [x, z] = f.F((hall[0] + hall[1]) / 2, (hall[2] + hall[3]) / 2); b.addGeometry(GABLE, M(x, 16, z, hall[1] - hall[0] + 0.6, 4, hall[3] - hall[2] + 0.6, -f.a), '#7d7a74'); }
    for (const s of [-0.25, 0.25]) {
      const [x, z] = f.F((hall[0] + hall[1]) / 2 + s * (hall[1] - hall[0]), hall[2] + 4);
      b.addGeometry(PRIM.cyl12, M(x, 18, z, 3.2, 36, 3.2, 0, 0, 0), '#b4655a');
      b.addGeometry(PRIM.cyl12, M(x, 33, z, 3.4, 1.2, 3.4), '#f4f4f0');
      b.addGeometry(PRIM.cyl12, M(x, 30, z, 3.4, 1.2, 3.4), '#d0342c');
      gl.addGeometry(PRIM.sphere, M(x, 36.6, z, 0.6, 0.6, 0.6), '#ff5b3a');
    }
    // patio de transformadores con cerca
    const [a0, a1, b0, b1] = yard;
    for (const [u0, v0, u1, v1] of [[a0, b0, a1, b0], [a1, b0, a1, b1], [a1, b1, a0, b1], [a0, b1, a0, b0]]) {
      const [x0, z0] = f.F(u0, v0), [x1, z1] = f.F(u1, v1), l = Math.hypot(x1 - x0, z1 - z0);
      obx(b, (x0 + x1) / 2, 0, (z0 + z1) / 2, l, 2.6, 0.08, Math.atan2(z1 - z0, x1 - x0), '#9aa0a6');
    }
    const nu = Math.max(2, Math.floor((a1 - a0) / 9)), nv = Math.max(1, Math.floor((b1 - b0) / 10));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const u = a0 + ((a1 - a0) * (i + 0.5)) / nu, v = b0 + ((b1 - b0) * (j + 0.5)) / nv, [x, z] = f.F(u, v);
      obx(b, x, 0, z, 3, 3, 2.2, f.a, '#7d868c');
      for (const s of [-0.8, 0, 0.8]) { const [px, pz] = f.F(u + s, v); b.addGeometry(PRIM.cyl6, M(px, 4, pz, 0.35, 2, 0.35), '#b07a4a'); }
      if (i % 2 === 0) { const [px, pz] = f.F(u, v + 3.5); obx(b, px, 0, pz, 0.4, 9, 0.4, f.a, '#8f979c'); obx(b, px, 8.6, pz, 5, 0.3, 0.3, f.a, '#8f979c'); }
    }
    this.sign(g, 'CNEL EP', Math.min(12, office[1] - office[0] - 4), 2, { bg: BLUE, sub: 'Planta Sur' }, f, (office[0] + office[1]) / 2, office[3], 11);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Parque Chile (diseño propio) ----------
  parqueChile() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), f = this.fr.chile;
    const L = f.L, D = f.D;
    // estrella de jardín alrededor del busto
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU - Math.PI / 2; b.addGeometry(PRIM.cone4, M(f.cx + Math.cos(a) * 3.2, 0.15, f.cz + Math.sin(a) * 3.2, 2.4, 0.3, 5, -a + Math.PI / 2, Math.PI / 2, 0), '#d0342c'); }
    b.addGeometry(PRIM.cyl16, M(f.cx, 0.1, f.cz, 9, 0.2, 9), '#5aa84e');
    obx(b, f.cx, 0, f.cz, 1.6, 2.2, 1.6, f.a, '#d8d4ca');
    obx(b, f.cx, 2.2, f.cz, 0.9, 0.6, 0.6, f.a, '#6b5a3a');
    b.addGeometry(PRIM.sphere, M(f.cx, 3.15, f.cz, 0.7, 0.85, 0.7), '#6b5a3a');
    flag(b, ...f.F(-3, 3), 7, f.nx, f.nz, 'cl');
    flag(b, ...f.F(3, 3), 7, f.nx, f.nz, 'ec');
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; bench(b, f.cx + Math.cos(a) * 8, f.cz + Math.sin(a) * 8, a + Math.PI / 2); lamp(b, gl, f.cx + Math.cos(a) * 10, f.cz + Math.sin(a) * 10); }
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; const r = Math.min(L, D) * 0.4; tree(b, f.cx + Math.cos(a) * r, f.cz + Math.sin(a) * r, 0.8); }
    return this.pack(g, b, null, gl);
  }

  // ---------- Parque España (diseño propio) ----------
  parqueEspana() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), f = this.fr.espana, water = new Builder();
    const L = f.L, D = f.D, x = f.cx, z = f.cz;
    // pileta octogonal de azulejos rojos y amarillos, con surtidor
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; obx(b, x + Math.cos(a) * 4.2, 0, z + Math.sin(a) * 4.2, 3.6, 0.8, 0.5, a + Math.PI / 2, k % 2 ? '#c60b1e' : '#ffc400'); }
    water.addGeometry(PRIM.cyl16, M(x, 0.6, z, 8, 0.04, 8), '#ffffff');
    b.addGeometry(PRIM.cyl12, M(x, 1.2, z, 1.4, 2.4, 1.4), '#e8dcc4');
    b.addGeometry(PRIM.cyl12, M(x, 2.5, z, 3, 0.3, 3), '#e8dcc4');
    b.addGeometry(PRIM.sphere, M(x, 3, z, 0.6, 0.6, 0.6), '#e8dcc4');
    // pérgolas en dos lados con bancas de azulejo
    for (const s of [-1, 1]) {
      const [px, pz] = f.F(0, s * D * 0.3);
      for (let k = -3; k <= 3; k++) { const [qx, qz] = f.F(k * 3, s * D * 0.3); obx(b, qx, 0, qz, 0.35, 2.8, 0.35, f.a, '#f4efe2'); }
      obx(b, px, 2.8, pz, 20, 0.3, 3, f.a, '#8a6a4a');
      obx(b, px, 0, pz, 18, 0.5, 0.8, f.a, '#3f7fb0');
    }
    // faroles de hierro y arbustos
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) lamp(b, gl, ...f.F(u * L * 0.32, v * D * 0.15), 4);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; const r = Math.min(L, D) * 0.42; tree(b, x + Math.cos(a) * r, z + Math.sin(a) * r, 0.85); }
    flag(b, ...f.F(-4, D * 0.15), 7, f.nx, f.nz, 'es');
    flag(b, ...f.F(4, D * 0.15), 7, f.nx, f.nz, 'ec');
    return this.pack(g, b, null, gl, [[water, waterMat]]);
  }
}
// fachada (v) de un marco
function D_FRONT(f) { return f.D / 2; }
export { rng, cen, pointIn, shrink, obx, frame, frameRect, line, tree, palm, bench, lamp, parkedCar, truck, figure, flag, twoSided, GABLE, VAULT };
