// El oeste de Guayaquil (arte original, formas simplificadas): el Estadio Monumental con el Paseo de
// Glorias, la Ciudad Deportiva Carlos Pérez Perasso, el consulado de Estados Unidos («la embajada»),
// la Universidad Católica, las iglesias de San Pedro y de El Paraíso, el mirador del Cerro Paraíso en
// Bellavista, la central térmica de El Salitral, las portadas de los túneles de San Eduardo y los carteles
// de los puentes de la 17 y El Velero. Como en north.js, cada lugar se arma al acercarse y se libera al
// alejarse. Los contornos vienen de OpenStreetMap (data/places.json → west).
import { persona } from './gentefija.js';
import { PORTADAS } from './bocatunel.js';
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { edgesNear, distToEdge } from './graph.js';
import { heightAt } from './terrain.js';
import { parkStall } from './parked.js';
import { asiento } from './bancas.js';

const TAU = Math.PI * 2;
const netMat = new THREE.MeshLambertMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
const glassMat = new THREE.MeshLambertMaterial({ color: '#27415a', transparent: true, opacity: 0.8 });
const _cc = new Map();
const C = (h) => { let c = _cc.get(h); if (!c) _cc.set(h, (c = new THREE.Color(h))); return c; };
const YEL = '#f5c400', BLK = '#1b1b1b', RED = '#c8102e';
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
function obx(b, x, y, z, L, H, W, a, col) { b.addGeometry(PRIM.box, M(x, y + H / 2, z, L, H, W, -a), col); }
// cuadrilátero con la cara hacia "hint"
function quad(b, a, bb, c, d, col, hint) {
  const ux = bb[0] - a[0], uy = bb[1] - a[1], uz = bb[2] - a[2];
  const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const flip = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0;
  if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const k = C(col);
  const i0 = b.vert(a[0], a[1], a[2], nx, ny, nz, k), i1 = b.vert(bb[0], bb[1], bb[2], nx, ny, nz, k);
  const i2 = b.vert(c[0], c[1], c[2], nx, ny, nz, k), i3 = b.vert(d[0], d[1], d[2], nx, ny, nz, k);
  if (flip) b.idx.push(i0, i3, i2, i0, i2, i1); else b.idx.push(i0, i1, i2, i0, i2, i3);
}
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
  const box = (b, u, v, y, l, h, w, col, extra = 0) => { const [x, z] = F(u, v); b.addGeometry(PRIM.box, M(x, y + h / 2, z, l, h, w, -a - extra), col); };
  return { cx, cz, L: Lf, D, nx, nz, tx, tz, a, F, rect, box };
}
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
function tree(b, x, y, z, s, leaf = '#4f8a3f') {
  b.addGeometry(PRIM.cyl6, M(x, y + 1.5 * s, z, 0.35 * s, 3 * s, 0.35 * s), '#6b5641');
  b.addGeometry(PRIM.ico, M(x, y + 4 * s, z, 3.4 * s, 2.8 * s, 3.4 * s, x), leaf);
}
function palm(b, x, y, z, s = 1) {
  b.addGeometry(PRIM.cyl6, M(x, y + 4 * s, z, 0.4 * s, 8 * s, 0.4 * s), '#8a7a62');
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; b.addGeometry(PRIM.box, M(x + Math.cos(a) * 1.6 * s, y + 7.8 * s, z + Math.sin(a) * 1.6 * s, 3.4 * s, 0.15, 0.8 * s, -a, 0, -0.35), '#4c8a3c'); }
}
function bench(b, x, y, z, a) { asiento(b, x, y, z, a); obx(b, x, y + 0.42, z, 1.8, 0.1, 0.5, a, '#8a6a4a'); obx(b, x, y, z, 1.6, 0.42, 0.4, a, '#6b6f73'); }
function lamp(b, gl, x, y, z, h = 4.5) {
  b.addGeometry(PRIM.cyl6, M(x, y + h / 2, z, 0.16, h, 0.16), '#2f3438');
  gl.addGeometry(PRIM.sphere, M(x, y + h + 0.2, z, 0.55, 0.55, 0.55), '#fff1c8');
}
// carro parqueado: ya no es decorado, es un puesto con un carro de verdad que se puede tomar y manejar (parked.js)
function parkedCar(b, x, y, z, a, col) { parkStall(b, x, y, z, a); }
// estatua sencilla de una persona (pies en y)
function figure(b, x, y, z, a, s, cloth, skin = cloth) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const P = (u, v) => [x + u * ca - v * sa, z + u * sa + v * ca];
  for (const v of [-0.17, 0.17]) { const [px, pz] = P(0, v * s); b.addGeometry(PRIM.box, M(px, y + 0.45 * s, pz, 0.22 * s, 0.9 * s, 0.22 * s, -a), cloth); }
  b.addGeometry(PRIM.box, M(x, y + 1.25 * s, z, 0.34 * s, 0.75 * s, 0.6 * s, -a), cloth);
  for (const v of [-0.38, 0.38]) { const [px, pz] = P(0.05 * s, v * s); b.addGeometry(PRIM.box, M(px, y + 1.25 * s, pz, 0.16 * s, 0.7 * s, 0.16 * s, -a), cloth); }
  b.addGeometry(PRIM.sphere, M(x, y + 1.82 * s, z, 0.34 * s, 0.4 * s, 0.34 * s), skin);
}
// bandera en su asta: la tela mira hacia (nx, nz)
function flag(b, x, y0, z, h, nx, nz, kind = 'ec') {
  b.addGeometry(PRIM.cyl6, M(x, y0 + h / 2, z, 0.18, h, 0.18), '#d9dcdf');
  const tx = -nz, tz = nx, a = Math.atan2(tz, tx), w = 3.8;
  const cx = x + tx * (w / 2 + 0.15), cz = z + tz * (w / 2 + 0.15);
  if (kind === 'us') {
    // franjas rojas y blancas con el cantón azul (simplificada, sin estrellas)
    const n = 13, th = 2.0 / n;
    for (let k = 0; k < n; k++) obx(b, cx, y0 + h - 0.2 - (k + 1) * th, cz, w, th, 0.05, a, k % 2 ? '#ffffff' : '#b22234');
    const cw = w * 0.4, ch = th * 7;
    obx(b, x + tx * (cw / 2 + 0.15), y0 + h - 0.2 - ch, z + tz * (cw / 2 + 0.15), cw, ch, 0.08, a, '#3c3b6e');
    return;
  }
  const bands = { ec: [['#f7d117', 1.0], ['#1f4fa0', 0.5], ['#d0342c', 0.5]], gye: [['#5bb5e6', 0.4], ['#ffffff', 0.4], ['#5bb5e6', 0.4], ['#ffffff', 0.4], ['#5bb5e6', 0.4]] }[kind];
  let y = y0 + h - 0.2;
  for (const [c, t] of bands) { obx(b, cx, y - t, cz, w, t, 0.06, a, c); y -= t; }
}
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
// superelipse (n = 4: casi un rectángulo de esquinas redondas), como la planta del Monumental
const se = (t, A, B, n = 4) => { const c = Math.cos(t), s = Math.sin(t); return [A * Math.sign(c) * Math.abs(c) ** (2 / n), B * Math.sign(s) * Math.abs(s) ** (2 / n)]; };

export class Oeste {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.west) || {};
    this.S = S; this.w = w;
    const FR = S.front || {};
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const at = (f, d) => f.F(0, f.D / 2 + d);
    const fr = (this.fr = {});
    const F = (k, ring = S[k]) => (ring ? (fr[k] = frame(ring, FR[k])) : null);

    // ---------- Estadio Monumental ----------
    if (S.monumental) {
      const ob = orientedBox(S.monumental);
      this.monSolid(ob);
      w.treeClear.push({ x: ob.cx, z: ob.cz, r: Math.max(ob.L, ob.Wd) * 0.55 });
      info('monumental', 'Estadio Monumental Isidro Romero Carbo', 'El estadio más grande del país, casa de Barcelona Sporting Club, sobre la Av. Barcelona al pie del cerro San Eduardo: graderías amarillas en dos pisos, palcos y rampas en las esquinas.', ob.cx, ob.cz, 160, { short: 'Monumental', big: true });
      north.site('monumental', ob.cx, ob.cz, 150, () => this.monumental(ob));
      const f = F('monumental');
      lm.pos.monumental = lm.pos.estadiomonumental = at(f, 30);
    }
    if (S.glorias) {
      const G = S.glorias;
      info('glorias', 'Paseo de Glorias', 'Estatuas y placas de los ídolos amarillos junto al Monumental (diseño propio).', G.x, G.z, 35, { short: 'Paseo de Glorias' });
      north.site('glorias', G.x, G.z, 30, () => this.glorias(G));
      lm.pos.glorias = [G.x + 12, G.z + 12];
    }

    // ---------- Ciudad Deportiva Carlos Pérez Perasso ----------
    if (S.deportiva) {
      const f = F('deportiva');
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.min(f.L, f.D) * 0.45 });
      info('deportiva', 'Ciudad Deportiva Carlos Pérez Perasso', 'El complejo de entrenamiento de Barcelona en San Eduardo: canchas, graderías pequeñas, la residencia de los juveniles y su portada amarilla.', f.cx, f.cz, 260, { short: 'Ciudad Deportiva', big: true });
      north.site('deportiva', f.cx, f.cz, 300, () => this.deportiva(f));
      const e = this.entryOf(S.deportiva);
      lm.pos.deportiva = lm.pos.ciudaddeportiva = e ? [e.x + e.nx * 22, e.z + e.nz * 22] : at(f, 20);
    }

    // ---------- la «embajada»: Consulado General de Estados Unidos ----------
    if (S.embajada) {
      const f = F('embajada');
      // el edificio principal es sólido
      const bl = this.embBlock(f);
      this.north.solid(h.ccw(f.rect(...bl)));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.min(f.L, f.D) * 0.4 });
      info('embajada', 'Consulado General de Estados Unidos («la embajada»)', 'En la Av. José Rodríguez Bonín y calle Santa Ana, en San Eduardo: el edificio de la misión, su muro con reja, garitas, la bandera y la fila de las citas de visa.', f.cx, f.cz, 120, { short: 'Embajada EE. UU.' });
      north.site('embajada', f.cx, f.cz, 120, () => this.embajada(f));
      lm.pos.embajada = lm.pos.consulado = at(f, 18);
    }

    // ---------- Universidad Católica ----------
    if (S.ucsg) {
      const e = this.entryOf(S.ucsg);
      const [cx, cz] = cen(S.ucsg);
      info('catolica', 'Universidad Católica de Santiago de Guayaquil', 'La UCSG, en la Av. Carlos Julio Arosemena: su portada, la cruz de la entrada y los pabellones del campus.', cx, cz, 280, { short: 'U. Católica', big: true });
      if (e) {
        const mx = e.x - e.nx * 24, mz = e.z - e.nz * 24;
        w.exclusions.push({ x: mx, z: mz, r: 9 });
        w.treeClear.push({ x: mx, z: mz, r: 9 });
        north.site('ucsg', e.x, e.z, 40, () => this.ucsg(e));
        lm.pos.catolica = lm.pos.ucsg = [e.x + e.nx * 18, e.z + e.nz * 18];
      } else lm.pos.catolica = lm.pos.ucsg = [cx, cz];
    }

    // ---------- iglesias de San Pedro y de El Paraíso ----------
    if (S.sanpedro) {
      const f = F('sanpedro');
      info('sanpedro', 'Capilla San Pedro', 'La capilla de la Ciudadela San Pedro, junto a la Av. Barcelona.', f.cx, f.cz, 40, { short: 'Capilla San Pedro' });
      north.site('sanpedro', f.cx, f.cz, 30, () => this.church(f, { wall: '#f2efe6', trim: '#3d6fb5', roof: '#a5533a', name: 'SAN PEDRO', tower: 14 }));
      this.post('sanpedro-nave', f.cx, f.cz, Math.min(f.L, f.D) * 0.8);
      lm.pos.capillasanpedro = at(f, 10);
    }
    if (S.paraiso) {
      const f = F('paraiso');
      info('iglesiaparaiso', 'Iglesia Santa María del Paraíso', 'La iglesia de la Ciudadela El Paraíso, en la calle Los Ciruelos, al pie del Cerro Paraíso.', f.cx, f.cz, 45, { short: 'Santa María del Paraíso' });
      north.site('paraiso', f.cx, f.cz, 35, () => this.church(f, { wall: '#efe4d2', trim: '#8a4b2f', roof: '#7c5a44', name: 'SANTA MARÍA DEL PARAÍSO', tower: 18, modern: true }));
      this.post('paraiso-nave', f.cx, f.cz, Math.min(f.L, f.D) * 0.8);
      lm.pos.iglesiaparaiso = at(f, 10);
    }

    // ---------- mirador del Cerro Paraíso (Bellavista) ----------
    if (S.mirador) {
      const ob = orientedBox(S.mirador);
      info('mirador', 'Mirador del Cerro Paraíso', 'El mirador de Bellavista en la ladera del Cerro Paraíso: terraza con baranda, pérgola y catalejos para ver la ciudad y el estero.', ob.cx, ob.cz, 70, { short: 'Mirador' });
      north.site('mirador', ob.cx, ob.cz, 60, () => this.mirador(ob));
      lm.pos.mirador = lm.pos.miradorbellavista = [ob.cx + 8, ob.cz + 8];
    }

    // ---------- El Salitral ----------
    if (S.salitral) {
      const [cx, cz] = S.salitralGen ? cen(S.salitralGen) : cen(S.salitral);
      info('salitral', 'Central térmica El Salitral (Ing. Gonzalo Cevallos)', 'La central termoeléctrica de El Salitral, en la Vía a la Costa: sala de máquinas, chimeneas, tanques de combustible y la subestación (formas aproximadas).', cx, cz, 220, { short: 'El Salitral', big: true });
      north.site('salitral', cx, cz, 220, () => this.salitral());
      if (S.salitralGen) this.north.solid(h.ccw(S.salitralGen));
      for (const p of S.salitralPlants || []) { const [x, z] = cen(p); const ob = orientedBox(p); this.post('tanque-' + Math.round(x), x, z, Math.min(ob.L, ob.Wd) * 0.85); }
      const f = F('salitral');
      lm.pos.salitral = f ? at(f, 15) : [cx, cz + 60];
    }

    // ---------- túneles de San Eduardo ----------
    (S.tunnelMouths || []).forEach((m, i) => {
      PORTADAS.push(m);
      info('tunel-se-' + i, 'Túneles de San Eduardo', 'Las dos galerías que cruzan el cerro San Eduardo por la Av. del Bombero, entre Urdesa y la Av. Barcelona.', m.x, m.z, 60, { short: i ? undefined : 'Túneles San Eduardo' });
      north.site('tunel-se-' + i, m.x, m.z, 40, () => this.portal(m));
      lm.pos[i ? 'tunelsur' : 'tunelnorte'] = [m.x + m.ox * 60, m.z + m.oz * 60];
    });
    if (S.tunnelMouths && S.tunnelMouths.length) {
      // el lado norte (z menor) es el de Urdesa / Los Ceibos
      const byZ = [...S.tunnelMouths].sort((a, b) => a.z - b.z);
      lm.pos.tunelnorte = [byZ[0].x + byZ[0].ox * 60, byZ[0].z + byZ[0].oz * 60];
      const s = byZ[byZ.length - 1];
      lm.pos.tunelsur = lm.pos.tunel = lm.pos.tuneles = [s.x + s.ox * 60, s.z + s.oz * 60];
    }

    // ---------- puentes de la 17 y El Velero ----------
    const META = {
      p17: ['Puente de la 17', 'Estero Salado', 'Cruza un brazo del Estero Salado junto a la Av. Barcelona, entre Bellavista y el Suburbio.', 'Puente de la 17'],
      velero: ['Puente del Velero', 'Estero Salado', 'Lleva la Av. Barcelona sobre el Estero Salado, entre la Ciudadela Ferroviaria y San Pedro.', 'Puente El Velero'],
    };
    for (const key of ['p17', 'velero']) {
      const list = (S.bridges || []).filter((b) => b.k === key);
      if (!list.length) continue;
      const pts = list.flatMap((b) => [[b.p[0], b.p[1]], [b.p[b.p.length - 2], b.p[b.p.length - 1]]]);
      const x = pts.reduce((s, p) => s + p[0], 0) / pts.length, z = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const m = META[key];
      info('puente-' + key, m[0], m[2], x, z, 80, { short: m[3] });
      list.forEach((b, k) => {
        const p = b.p, dx = p[2] - p[0], dz = p[3] - p[1], L = Math.hypot(dx, dz) || 1;
        if (w.inWater(p[0], p[1])) return;
        const sx = p[0] - (dx / L) * 4, sz = p[1] - (dz / L) * 4;
        north.site(`cartel-${key}-${k}`, sx, sz, 10, () => this.bridgeSign(sx, sz, dx / L, dz / L, b.w, m[0], m[1]));
      });
      const start = pts.find((q) => !w.inWater(q[0], q[1])) || pts[0];
      lm.pos[key === 'p17' ? 'puente17' : 'velero'] = [start[0] - 20, start[1] - 20];
      if (key === 'velero') lm.pos.puentevelero = lm.pos.velero;
    }

    // ---------- barrios para ?en= ----------
    for (const [k, p] of Object.entries(S.spots || {})) lm.pos[k] = [p.x, p.z];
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
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }
  sign(g, text, w, ht, opts, f, u, v, y, off = 0.12) { const [x, z] = f.F(u, v); g.add(this.h.put(this.h.sign(text, w, ht, opts), x + f.nx * off, y, z + f.nz * off, f.nx, f.nz)); }
  roadGap(x, z) {
    let best = Infinity;
    for (const e of edgesNear(x, z, 40)) best = Math.min(best, distToEdge(e, x, z).d - (e.w || 6) / 2);
    return best;
  }
  clear(x, z, m) { const g = this.roadGap(x, z); return !isFinite(g) || g > m; }
  // punto de la orilla del contorno más cercano a la calle (para la portada), con la normal hacia afuera
  entryOf(ring) {
    const S = this.S, n = ring.length / 2, [cx, cz] = cen(ring);
    // sin calles cargadas todavía: el lado que mira a la calle según el pipeline
    let best = null;
    const fr = (() => { for (const k of Object.keys(S)) if (S[k] === ring) return S.front && S.front[k]; return null; })();
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x = (ring[i * 2] + ring[j * 2]) / 2, z = (ring[i * 2 + 1] + ring[j * 2 + 1]) / 2;
      const L = Math.hypot(ring[j * 2] - ring[i * 2], ring[j * 2 + 1] - ring[i * 2 + 1]);
      if (L < 18) continue;
      const g = this.roadGap(x, z);
      const score = isFinite(g) ? g : fr ? -((x - cx) * fr[0] + (z - cz) * fr[1]) : 0;
      if (!best || score < best.score) best = { score, x, z };
    }
    if (!best) return null;
    let nx = best.x - cx, nz = best.z - cz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    return { x: best.x - nx * 3, z: best.z - nz * 3, nx, nz };
  }

  // ---------- Estadio Monumental ----------
  monDims(ob) {
    const A = ob.L / 2, B = ob.Wd / 2;
    return { A, B, ai: Math.min(65, A - 40), bi: Math.min(45, B - 32) };
  }
  // anillo exterior e interior sólidos, con un paso en cada cabecera para entrar a la cancha
  monSolid(ob) {
    const { A, B, ai, bi } = this.monDims(ob), g = 4.5, ux = Math.cos(ob.angle), uz = Math.sin(ob.angle);
    const P = (u, v) => [ob.cx + u * ux - v * uz, ob.cz + u * uz + v * ux];
    const seg = (u0, v0, u1, v1) => { const [x0, z0] = P(u0, v0), [x1, z1] = P(u1, v1); this.w.addSeg(this.w.waterSegs, x0, z0, x1, z1); };
    for (const [a, b] of [[A - 6, B - 6], [ai + 2, bi + 2]]) {
      const N = 48;
      for (let i = 0; i < N; i++) {
        const t0 = (i / N) * TAU, t1 = ((i + 1) / N) * TAU;
        const [u0, v0] = se(t0, a, b), [u1, v1] = se(t1, a, b);
        if (Math.abs(v0) < g && Math.abs(v1) < g) continue; // paso en las cabeceras
        seg(u0, v0, u1, v1);
      }
    }
    for (const e of [-1, 1]) for (const s of [-1, 1]) seg(e * (A - 6), s * g, e * (ai + 2), s * g);
  }
  monumental(ob) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), nb = new Builder(), gb = new Builder();
    const a = ob.angle, ux = Math.cos(a), uz = Math.sin(a);
    const P = (u, v) => [ob.cx + u * ux - v * uz, ob.cz + u * uz + v * ux];
    const f = { F: P, box: (bb, u, v, y, l, hh, ww, col, extra = 0) => { const [x, z] = P(u, v); bb.addGeometry(PRIM.box, M(x, y + hh / 2, z, l, hh, ww, -a - extra), col); } };
    const { A, B, ai, bi } = this.monDims(ob);
    const AO = A - 6, BO = B - 6; // fachada (por fuera quedan las rampas)
    const PL = 105, PW = 68;
    // cancha
    f.box(b, 0, 0, 0, 2 * ai, 0.08, 2 * bi, '#3f7f37');
    const nS = 14;
    for (let k = 0; k < nS; k++) f.box(b, -PL / 2 + (PL * (k + 0.5)) / nS, 0, 0.08, PL / nS, 0.04, PW, k % 2 ? '#4f9a45' : '#5aa84e');
    const ly = 0.12, hl = PL / 2, hw = PW / 2;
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
    // graderías: dos pisos de superelipse; amarillo casi todo, con sectores negros y una franja roja
    const N = 72;
    const colOf = (i, tier, row) => {
      const t = (i + 0.5) / N; // 0..1 alrededor
      const sector = Math.floor(t * 16);
      if (tier === 1 && row === 0) return RED;
      if (sector % 4 === 2) return row % 2 ? BLK : '#2a2a2a';
      return row % 2 ? YEL : '#e9b800';
    };
    // anillo k (0 = cancha, 1 = fachada) y la altura de cada fila
    const ring = (t, k) => { const [u0, v0] = se(t, ai, bi), [u1, v1] = se(t, AO, BO); return P(u0 + (u1 - u0) * k, v0 + (v1 - v0) * k); };
    const tiers = [
      { k0: 0.02, k1: 0.44, h0: 1.6, h1: 13, rows: 6 },
      { k0: 0.52, k1: 1.0, h0: 17, h1: 36, rows: 8 },
    ];
    const [mcx, mcz] = P(0, 0);
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * TAU, t1 = ((i + 1) / N) * TAU;
      tiers.forEach((T, ti) => {
        for (let r = 0; r < T.rows; r++) {
          const k0 = T.k0 + ((T.k1 - T.k0) * r) / T.rows, k1 = T.k0 + ((T.k1 - T.k0) * (r + 1)) / T.rows;
          const y0 = T.h0 + ((T.h1 - T.h0) * r) / T.rows, y1 = T.h0 + ((T.h1 - T.h0) * (r + 1)) / T.rows;
          const A0 = ring(t0, k0), B0 = ring(t1, k0), A1 = ring(t0, k1), B1 = ring(t1, k1);
          quad(b, [A0[0], y0, A0[1]], [B0[0], y0, B0[1]], [B1[0], y1, B1[1]], [A1[0], y1, A1[1]], colOf(i, ti, r), [0, 1, 0]);
        }
        // contrahuella del borde de abajo
        const A0 = ring(t0, T.k0), B0 = ring(t1, T.k0), base = ti ? 13.5 : 0;
        quad(b, [A0[0], base, A0[1]], [B0[0], base, B0[1]], [B0[0], T.h0, B0[1]], [A0[0], T.h0, A0[1]], ti ? '#2d3238' : '#9aa0a6', [mcx - A0[0], 0, mcz - A0[1]]);
      });
      // pasillo entre los dos pisos y la hilera de palcos (vidrio oscuro, se encienden de noche)
      const C0 = ring(t0, 0.44), C1 = ring(t1, 0.44), D0 = ring(t0, 0.52), D1 = ring(t1, 0.52);
      quad(b, [C0[0], 13, C0[1]], [C1[0], 13, C1[1]], [D1[0], 13, D1[1]], [D0[0], 13, D0[1]], '#c9c5bb', [0, 1, 0]);
      const E0 = ring(t0, 0.49), E1 = ring(t1, 0.49);
      quad(gb, [E0[0], 13.6, E0[1]], [E1[0], 13.6, E1[1]], [E1[0], 16.8, E1[1]], [E0[0], 16.8, E0[1]], '#27415a', [mcx - E0[0], 0, mcz - E0[1]]);
      if (i % 2 === 0) { const [x, z] = ring((t0 + t1) / 2, 0.488); gl.addGeometry(PRIM.box, M(x, 15.2, z, 1.6, 1.4, 0.2, -(t0 + a)), '#ffe6b0'); }
      // fachada exterior: concreto con pilastras, una franja amarilla arriba y otra negra
      const O0 = ring(t0, 1), O1 = ring(t1, 1), out = [O0[0] - mcx, 0, O0[1] - mcz];
      quad(b, [O0[0], 0, O0[1]], [O1[0], 0, O1[1]], [O1[0], 33, O1[1]], [O0[0], 33, O0[1]], i % 3 ? '#d4cfc4' : '#c2bcaf', out);
      quad(b, [O0[0], 33, O0[1]], [O1[0], 33, O1[1]], [O1[0], 36.5, O1[1]], [O0[0], 36.5, O0[1]], YEL, out);
      quad(b, [O0[0], 36.5, O0[1]], [O1[0], 36.5, O1[1]], [O1[0], 38, O1[1]], [O0[0], 38, O0[1]], BLK, out);
      quad(b, [O0[0], 6, O0[1]], [O1[0], 6, O1[1]], [O1[0], 7.2, O1[1]], [O0[0], 7.2, O0[1]], YEL, out);
      if (i % 3 === 0) b.addGeometry(PRIM.box, M(O0[0], 17, O0[1], 1.6, 34, 1.6, -(t0 + a)), '#b8b2a5');
      if (i % 6 === 3) gl.addGeometry(PRIM.box, M((O0[0] + O1[0]) / 2, 2, (O0[1] + O1[1]) / 2, 3, 3, 0.2, -Math.atan2(O1[1] - O0[1], O1[0] - O0[0])), '#ffe9c2');
    }
    // rampas en espiral en las cuatro esquinas
    for (const t of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
      const [u, v] = se(t, A - 1, B - 1), [x, z] = P(u, v);
      b.addGeometry(PRIM.cyl16, M(x, 17, z, 7, 34, 7), '#bdb7aa');
      for (let k = 0; k < 14; k++) {
        const ang = k * 1.1, y = 1.5 + k * 2.4;
        const rx = x + Math.cos(ang) * 5.2, rz = z + Math.sin(ang) * 5.2;
        b.addGeometry(PRIM.box, M(rx, y, rz, 6.5, 0.5, 2.6, -ang - Math.PI / 2, 0, 0.35), '#d9d4c9');
        b.addGeometry(PRIM.box, M(rx + Math.cos(ang) * 1.3, y + 0.7, rz + Math.sin(ang) * 1.3, 6.5, 1.0, 0.15, -ang - Math.PI / 2, 0, 0.35), YEL);
      }
    }
    // torres de luz y pantallas en las cabeceras
    for (const t of [0.62, Math.PI - 0.62, Math.PI + 0.62, -0.62]) {
      const [u, v] = se(t, AO - 2, BO - 2), [x, z] = P(u, v);
      b.addGeometry(PRIM.cyl8, M(x, 38 + 9, z, 1.1, 18, 1.1), '#7d868c');
      const ang = -Math.atan2(mcz - z, mcx - x) + Math.PI / 2;
      b.addGeometry(PRIM.box, M(x, 56.5, z, 9, 4, 1.2, ang), '#3b434a');
      gl.addGeometry(PRIM.box, M(x + (mcx - x) * 0.006, 56.6, z + (mcz - z) * 0.006, 8.2, 3.3, 0.4, ang), '#fff7da');
    }
    for (const e of [-1, 1]) {
      f.box(b, e * (AO - 10), 0, 36, 1.4, 10, 26, '#2d3439');
      f.box(gl, e * (AO - 10.8), 0, 37, 0.2, 8, 24, '#ffd166');
    }
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gb.build(), glassMat));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    g.add(new THREE.Mesh(nb.build(), netMat));
    for (const e of [-1, 1]) {
      const sg = this.h.sign('ESTADIO MONUMENTAL', 40, 5, { bg: YEL, fg: '#111111', sub: 'ISIDRO ROMERO CARBO' });
      const [x, z] = P(0, e * (BO + 0.3));
      this.h.put(sg, x, 26, z, -uz * e, ux * e);
      g.add(sg);
    }
    g.position.y = heightAt(ob.cx, ob.cz);
    return g;
  }
  // Paseo de Glorias: estatuas de jugadores en pedestales a lo largo de una vereda (diseño propio)
  glorias(G) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), S = this.S;
    let dx = 1, dz = 0;
    if (S.monumental) { const [cx, cz] = cen(S.monumental); const vx = cx - G.x, vz = cz - G.z, l = Math.hypot(vx, vz) || 1; dx = -vz / l; dz = vx / l; }
    const a = Math.atan2(dz, dx), y0 = heightAt(G.x, G.z);
    for (let k = 0; k < 6; k++) {
      const s = -20 + k * 8, x = G.x + dx * s, z = G.z + dz * s, y = heightAt(x, z);
      obx(b, x, y - 0.6, z, 8, 0.72, 6, a, '#c9c2b2');
      obx(b, x, y, z, 1.6, 1.8, 1.6, a, '#3b3b3b');
      obx(b, x, y + 1.8, z, 1.8, 0.15, 1.8, a, YEL);
      figure(b, x, y + 1.95, z, a + Math.PI / 2 + (k % 2 ? 0.3 : -0.3), 1.25, '#9c7a3c');
      obx(b, x - dz * 1.2, y + 0.4, z + dx * 1.2, 1.2, 0.8, 0.1, a, '#d8c690');
      if (k % 2 === 0) lamp(b, gl, x + dz * 3.2, y, z - dx * 3.2, 4);
    }
    const ys = heightAt(G.x + dx * 24, G.z + dz * 24) || y0;
    twoSided(g, this.h, 'PASEO DE GLORIAS', 8, 1.2, { bg: BLK, fg: YEL }, G.x + dx * 24, ys + 3.2, G.z + dz * 24, dx, dz, 0.3);
    obx(b, G.x + dx * 24, ys - 0.5, G.z + dz * 24, 0.4, 3.1, 8.4, a, '#3b3b3b');
    return this.pack(g, b, null, gl);
  }

  // ---------- Ciudad Deportiva Carlos Pérez Perasso ----------
  deportiva(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), nb = new Builder(), S = this.S, ring = S.deportiva;
    const rnd = rng(33), H = (x, z) => heightAt(x, z);
    const pitches = (S.deportivaPitches || []).map((p) => ({ p, ob: orientedBox(p) }));
    for (const { ob } of pitches) {
      const A = ob.L / 2, B = ob.Wd / 2, ux = ob.ux, uz = ob.uz, y = H(ob.cx, ob.cz); // cada cancha en su explanada
      const P = (u, v) => [ob.cx + u * ux - v * uz, ob.cz + u * uz + v * ux];
      const fp = { F: P, box: (bb, u, v, yy, l, hh, ww, col, extra = 0) => { const [x, z] = P(u, v); bb.addGeometry(PRIM.box, M(x, yy + hh / 2, z, l, hh, ww, -ob.angle - extra), col); } };
      const L = Math.max(30, ob.L - 6), W = Math.max(20, ob.Wd - 6), hl = L / 2, hw = W / 2, ly = y + 0.12;
      const n = 10;
      for (let k = 0; k < n; k++) fp.box(b, -hl + (L * (k + 0.5)) / n, 0, y + 0.05, L / n, 0.05, W, k % 2 ? '#4f9a45' : '#5aa84e');
      line(fp, b, -hl, -hw, hl, -hw, ly); line(fp, b, -hl, hw, hl, hw, ly);
      line(fp, b, -hl, -hw, -hl, hw, ly); line(fp, b, hl, -hw, hl, hw, ly); line(fp, b, 0, -hw, 0, hw, ly);
      circle(fp, b, 0, 0, Math.min(9.15, W * 0.13), ly, '#f4f4f0', 16);
      const big = L > 80, gw = big ? 7.32 : 5;
      for (const e of [-1, 1]) {
        const u0 = e * hl, ad = big ? 16.5 : 10, aw = big ? 20.15 : W * 0.3;
        line(fp, b, u0, -aw, u0 - e * ad, -aw, ly); line(fp, b, u0, aw, u0 - e * ad, aw, ly); line(fp, b, u0 - e * ad, -aw, u0 - e * ad, aw, ly);
        for (const v of [-gw / 2, gw / 2]) fp.box(b, u0 + e * 0.06, v, ly, 0.12, 2.3, 0.12, '#ffffff');
        fp.box(b, u0 + e * 0.06, 0, ly + 2.24, 0.12, 0.12, gw + 0.12, '#ffffff');
        fp.box(nb, u0 + e * 1.1, 0, ly, 0.04, 2.3, gw, 0);
      }
      // malla alta detrás de los arcos y una gradería pequeña en un lado
      for (const e of [-1, 1]) fp.box(nb, e * (A - 0.5), 0, y, 0.05, 6, Math.min(W, 40), 0);
      if (big) for (let k = 0; k < 4; k++) fp.box(b, 0, -(B + 1.5 + k * 0.9), y, Math.min(40, L * 0.4), 0.6 + k * 0.6, 0.9, k % 2 ? YEL : '#d8d4ca');
    }
    const inPitch = (x, z, m) => pitches.some(({ p, ob }) => Math.hypot(x - ob.cx, z - ob.cz) < Math.max(ob.L, ob.Wd) / 2 + m && (pointIn(x, z, p) || Math.hypot(x - ob.cx, z - ob.cz) < Math.min(ob.L, ob.Wd) / 2 + m));
    // muro amarillo y negro por el contorno, con la portada en la entrada
    const e = this.entryOf(ring);
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x0 = ring[i * 2], z0 = ring[i * 2 + 1], x1 = ring[j * 2], z1 = ring[j * 2 + 1];
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1) continue;
      const k = Math.ceil(L / 12);
      for (let q = 0; q < k; q++) {
        const xm = x0 + ((x1 - x0) * (q + 0.5)) / k, zm = z0 + ((z1 - z0) * (q + 0.5)) / k;
        if (e && Math.hypot(xm - e.x, zm - e.z) < 9) continue;
        if (!this.clear(xm, zm, 0.5)) continue;
        const ang = Math.atan2(z1 - z0, x1 - x0), y = Math.min(H(x0 + ((x1 - x0) * q) / k, z0 + ((z1 - z0) * q) / k), H(x0 + ((x1 - x0) * (q + 1)) / k, z0 + ((z1 - z0) * (q + 1)) / k)) - 0.5;
        obx(b, xm, y, zm, L / k, 2.9, 0.3, ang, q % 2 ? YEL : '#f0e6c8');
        obx(b, xm, y + 2.9, zm, L / k, 0.3, 0.34, ang, BLK);
      }
    }
    if (e) {
      const tx = -e.nz, tz = e.nx, ang = Math.atan2(tz, tx), y = H(e.x, e.z);
      for (const s of [-1, 1]) obx(b, e.x + tx * s * 7, H(e.x + tx * s * 7, e.z + tz * s * 7) - 0.5, e.z + tz * s * 7, 1.6, 7.5, 1.6, ang, YEL);
      obx(b, e.x, y + 7, e.z, 16, 1.4, 1.8, ang, BLK);
      twoSided(g, this.h, 'CIUDAD DEPORTIVA', 12, 1.6, { bg: YEL, fg: '#111111', sub: 'CARLOS PÉREZ PERASSO' }, e.x, y + 7.7, e.z, e.nx, e.nz, 0.95);
      this.post('cd-porton-a', e.x + tx * 7, e.z + tz * 7, 1.8); this.post('cd-porton-b', e.x - tx * 7, e.z - tz * 7, 1.8);
      // residencia de juveniles y el edificio de administración, junto a la entrada
      let placed = 0;
      for (let r = 30; r < 220 && placed < 2; r += 10) for (const side of [0, -1, 1]) {
        if (placed >= 2) break;
        const bx = e.x - e.nx * r + tx * side * 40, bz = e.z - e.nz * r + tz * side * 40;
        if (!pointIn(bx, bz, ring) || inPitch(bx, bz, 22) || !this.clear(bx, bz, 20)) continue;
        if (this._cdB && this._cdB.some(([qx, qz]) => Math.hypot(qx - bx, qz - bz) < 45)) continue;
        (this._cdB = this._cdB || []).push([bx, bz]);
        const L = placed ? 36 : 48, W = placed ? 16 : 14, BH = placed ? 8 : 12;
        const fb = frame([bx - (L / 2) * tx - (W / 2) * e.nx, bz - (L / 2) * tz - (W / 2) * e.nz, bx + (L / 2) * tx - (W / 2) * e.nx, bz + (L / 2) * tz - (W / 2) * e.nz, bx + (L / 2) * tx + (W / 2) * e.nx, bz + (L / 2) * tz + (W / 2) * e.nz, bx - (L / 2) * tx + (W / 2) * e.nx, bz - (L / 2) * tz + (W / 2) * e.nz], [e.nx, e.nz]);
        // base: la esquina más baja, para que no quede volando en la ladera
        const by = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => H(...fb.F((su * L) / 2, (sv * W) / 2)))) - 0.3;
        this.block(bw, fb, -L / 2, L / 2, -W / 2, W / 2, by, by + BH, '#f4f1e8', '#c9c4b8');
        fb.box(b, 0, W / 2 + 0.05, by + BH - 1.2, L, 1.2, 0.1, YEL);
        this.sign(g, placed ? 'ADMINISTRACIÓN' : 'RESIDENCIA', 9, 1.1, { bg: BLK, fg: YEL }, fb, 0, W / 2, by + BH - 3.2, 0.15);
        this.solidOnce('cd-b' + placed, fb.rect(-L / 2, L / 2, -W / 2, W / 2));
        placed++;
      }
    }
    // árboles y faroles entre canchas
    let t = 0;
    const ob = orientedBox(ring);
    for (let k = 0; k < 500 && t < 70; k++) {
      const u = (rnd() - 0.5) * ob.L, v = (rnd() - 0.5) * ob.Wd;
      const x = ob.cx + u * ob.ux - v * ob.uz, z = ob.cz + u * ob.uz + v * ob.ux;
      if (!pointIn(x, z, ring) || inPitch(x, z, 6) || !this.clear(x, z, 3)) continue;
      if (this._cdB && this._cdB.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < 32)) continue;
      const y = H(x, z);
      if (t % 3) tree(b, x, y - 0.2, z, 0.9 + rnd() * 0.5); else palm(b, x, y - 0.2, z, 0.9);
      if (t % 5 === 0) lamp(b, gl, x + 2, H(x + 2, z + 2) - 0.2, z + 2, 8);
      t++;
    }
    return this.pack(g, b, bw, gl, [[nb, netMat]]);
  }

  // ---------- la «embajada» ----------
  embBlock(f) { const L = Math.min(80, f.L * 0.42), D = Math.min(34, f.D * 0.3); return [-L / 2, L / 2, -D / 2 - f.D * 0.08, D / 2 - f.D * 0.08]; }
  embajada(f) {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), S = this.S, ring = S.embajada;
    const y = heightAt(f.cx, f.cz);
    // edificio de la misión: podio, cuatro pisos con bandas de ventanas y un pórtico de entrada
    const [u0, u1, v0, v1] = this.embBlock(f);
    this.block(bw, f, u0, u1, v0, v1, y, y + 4, '#e7dfcf', '#d5ccba', false);
    this.block(bw, f, u0 + 2, u1 - 2, v0 + 1.5, v1 - 1.5, y + 4, y + 18, '#efe8da', '#c8c1b3');
    for (let k = 0; k < 4; k++) f.box(gl, (u0 + u1) / 2, v1 - 1.45, y + 5.3 + k * 3.3, (u1 - u0) - 6, 1.2, 0.1, '#a9c4d8');
    f.box(b, (u0 + u1) / 2, v1 + 4, y, 14, 0.4, 8, '#d9d4c9');
    for (const s of [-1, 1]) f.box(b, (u0 + u1) / 2 + s * 6.5, v1 + 7.5, y, 0.7, 5, 0.7, '#f4f1ea');
    f.box(b, (u0 + u1) / 2, v1 + 4.5, y + 5, 15, 0.6, 7.5, '#f4f1ea');
    // patio delantero: astas con las banderas y el parqueadero
    const [px, pz] = f.F(0, v1 + 16);
    flag(b, px - f.tx * 4, y, pz - f.tz * 4, 12, f.nx, f.nz, 'us');
    flag(b, px + f.tx * 4, y, pz + f.tz * 4, 10, f.nx, f.nz, 'ec');
    const cols = ['#e8e8e8', '#1f2a36', '#8a929a', '#3a5f8a', '#f2f2f2', '#2f2f2f'];
    for (let k = 0; k < 14; k++) {
      const u = -f.L * 0.38 + k * 5.5;
      if (u > f.L * 0.38) break;
      const [x, z] = f.F(u, -f.D * 0.36);
      parkedCar(b, x, y, z, f.a + Math.PI / 2, cols[k % cols.length]);
    }
    // muro con reja por todo el contorno y la puerta hacia la calle
    const [gx, gz] = f.F(0, f.D / 2 - 1);
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x0 = ring[i * 2], z0 = ring[i * 2 + 1], x1 = ring[j * 2], z1 = ring[j * 2 + 1];
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1) continue;
      const k = Math.ceil(L / 8), ang = Math.atan2(z1 - z0, x1 - x0);
      for (let q = 0; q < k; q++) {
        const xm = x0 + ((x1 - x0) * (q + 0.5)) / k, zm = z0 + ((z1 - z0) * (q + 0.5)) / k;
        if (Math.hypot(xm - gx, zm - gz) < 7) continue;
        if (!this.clear(xm, zm, 0.3)) continue;
        obx(b, xm, y, zm, L / k, 2.6, 0.5, ang, '#e3dccd');
        obx(b, xm, y + 2.6, zm, L / k, 1.4, 0.06, ang, '#2d3237');
        if (q % 2 === 0) lamp(b, gl, xm, y + 2.6, zm, 1.6);
      }
    }
    // garitas, bolardos y la cola de las citas bajo un toldo
    for (const s of [-1, 1]) {
      const [x, z] = f.F(s * 7.5, f.D / 2 - 3);
      obx(b, x, y, z, 3, 3, 3, f.a, '#d9d2c2');
      obx(gl, x + f.nx * 1.52, y + 1.2, z + f.nz * 1.52, 2.2, 1.1, 0.05, f.a, '#bcd6e8');
      obx(b, x, y + 3, z, 3.6, 0.3, 3.6, f.a, '#5b6168');
    }
    for (let k = -8; k <= 8; k++) { const [x, z] = f.F(k * 2.2, f.D / 2 + 2.5); b.addGeometry(PRIM.cyl8, M(x, y + 0.5, z, 0.45, 1, 0.45), '#3a3f45'); }
    const [qx, qz] = f.F(f.L * 0.25, f.D / 2 + 2);
    obx(b, qx, y + 3, qz, 26, 0.2, 3.5, f.a, '#ece7dd');
    for (const s of [-1, 1]) obx(b, qx + f.tx * s * 12.5, y, qz + f.tz * s * 12.5, 0.15, 3, 0.15, f.a, '#5b6168');
    for (let k = 0; k < 10; k++) { const [x, z] = f.F(f.L * 0.25 - 11 + k * 2.3, f.D / 2 + 2); persona(b, x, y, z, f.a + Math.PI / 2); }
    this.sign(g, 'CONSULADO GENERAL DE LOS ESTADOS UNIDOS', 18, 1.2, { bg: '#1c2b44', fg: '#ffffff', sub: 'GUAYAQUIL' }, f, 0, v1 + 0.1, y + 14.5, 0.2);
    // jardín con palmeras entre el muro y el edificio
    for (let k = 0; k < 8; k++) { const [x, z] = f.F(-f.L * 0.4 + k * (f.L * 0.8 / 7), f.D / 2 - 8); if (this.clear(x, z, 2)) palm(b, x, y, z, 0.9); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Universidad Católica: portada y la cruz de la entrada ----------
  ucsg(e) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(e.x, e.z), tx = -e.nz, tz = e.nx, ang = Math.atan2(tz, tx);
    const WINE = '#7a1f2b';
    for (const s of [-1, 1]) {
      obx(b, e.x + tx * s * 9, y, e.z + tz * s * 9, 2.4, 8.5, 2.4, ang, '#f4f1ea');
      obx(b, e.x + tx * s * 9, y + 8.5, e.z + tz * s * 9, 3, 0.6, 3, ang, WINE);
      this.post('ucsg-porton-' + s, e.x + tx * s * 9, e.z + tz * s * 9, 2.6);
    }
    obx(b, e.x, y + 8.5, e.z, 21, 1.8, 2, ang, WINE);
    twoSided(g, this.h, 'UNIVERSIDAD CATÓLICA', 16, 1.4, { bg: WINE, fg: '#ffffff', sub: 'DE SANTIAGO DE GUAYAQUIL' }, e.x, y + 9.4, e.z, e.nx, e.nz, 1.05);
    // la cruz blanca sobre su pedestal, adentro (diseño propio)
    const mx = e.x - e.nx * 24, mz = e.z - e.nz * 24, my = heightAt(mx, mz);
    obx(b, mx, my, mz, 6, 1.2, 6, ang, '#c9c2b2');
    obx(b, mx, my + 1.2, mz, 3, 2.4, 3, ang, '#e2ddd1');
    obx(b, mx, my + 3.6, mz, 1.1, 15, 1.1, ang, '#ffffff');
    obx(b, mx, my + 13.5, mz, 6.5, 1.1, 1.1, ang, '#ffffff');
    gl.addGeometry(PRIM.box, M(mx, my + 3.7, mz, 0.4, 0.2, 7, -ang), '#ffe9b5');
    for (let k = 0; k < 6; k++) { const t = (k / 6) * TAU; bench(b, mx + Math.cos(t) * 7, my, mz + Math.sin(t) * 7, t + Math.PI / 2); }
    for (const s of [-1, 1]) for (let k = 1; k <= 3; k++) palm(b, e.x - e.nx * (k * 6) + tx * s * 6, heightAt(e.x - e.nx * k * 6, e.z - e.nz * k * 6), e.z - e.nz * (k * 6) + tz * s * 6, 0.9);
    return this.pack(g, b, null, gl);
  }

  // ---------- iglesias ----------
  church(f, o) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(f.cx, f.cz);
    const L = Math.max(10, f.D * 0.95), W = Math.max(8, f.L * 0.8), H = o.modern ? 9 : 7;
    // nave a lo largo de v (hacia la calle), techo a dos aguas
    f.box(b, 0, 0, y, W, H, L, o.wall);
    const [cx, cz] = f.F(0, 0);
    b.addGeometry(GABLE, M(cx, y + H, cz, L + 0.6, o.modern ? 6 : 3.5, W + 0.8, -f.a - Math.PI / 2), o.roof);
    // fachada con portón, rosetón y la torre del campanario a un lado
    f.box(b, 0, L / 2 + 0.05, y, 3, 4.2, 0.2, o.trim);
    f.box(gl, 0, L / 2 + 0.06, y + H - 1.5, 1.8, 1.8, 0.1, '#ffe2a0');
    for (let k = -1; k <= 1; k += 2) for (let q = 0; q < 3; q++) f.box(gl, k * (W / 2 + 0.05), L / 2 - 2 - q * (L / 3.5), y + 3, 0.1, 2.2, 1, '#f2d38a', Math.PI / 2);
    const tw = 3.4, th = o.tower, tu = W / 2 - tw / 2 + (o.modern ? 1.2 : 0);
    f.box(b, tu, L / 2 - tw / 2, y, tw, th, tw, o.wall);
    f.box(b, tu, L / 2 - tw / 2, y + th - 3, tw + 0.2, 0.3, tw + 0.2, o.trim);
    f.box(gl, tu, L / 2 + 0.06, y + th - 2.2, 1.2, 1.4, 0.1, '#ffe9b5');
    const [kx, kz] = f.F(tu, L / 2 - tw / 2);
    if (o.modern) b.addGeometry(PRIM.cone4, M(kx, y + th + 2, kz, tw * 1.3, 4, tw * 1.3, -f.a + Math.PI / 4), o.roof);
    else b.addGeometry(PRIM.cone8, M(kx, y + th + 1.5, kz, tw, 3, tw), o.roof);
    const top = y + th + (o.modern ? 4 : 3);
    b.addGeometry(PRIM.box, M(kx, top + 1.1, kz, 0.25, 2.2, 0.25), '#f4f1ea');
    b.addGeometry(PRIM.box, M(kx, top + 1.5, kz, 1.2, 0.25, 0.25, -f.a), '#f4f1ea');
    this.sign(g, o.name, Math.min(10, W * 0.9), 0.8, { bg: o.trim }, f, -tw / 2, L / 2, y + 4.6, 0.15);
    return this.pack(g, b, null, gl);
  }

  // ---------- mirador del Cerro Paraíso ----------
  mirador(ob) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const ux = ob.ux, uz = ob.uz, a = ob.angle;
    const P = (u, v) => [ob.cx + u * ux - v * uz, ob.cz + u * uz + v * ux];
    const L = Math.min(30, ob.L * 0.5), W = Math.min(12, ob.Wd * 0.5);
    let top = -Infinity, low = Infinity;
    for (const [u, v] of [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2], [0, 0]]) { const hh = heightAt(...P(u, v)); top = Math.max(top, hh); low = Math.min(low, hh); }
    const y = top + 0.6;
    const [cx, cz] = P(0, 0);
    obx(b, cx, y - 0.4, cz, L, 0.4, W, a, '#b08a62');
    for (const [u, v] of [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2], [0, -W / 2], [0, W / 2]]) {
      const [x, z] = P(u, v), gh = heightAt(x, z);
      b.addGeometry(PRIM.box, M(x, (gh + y) / 2, z, 0.5, y - gh + 0.2, 0.5, -a), '#6b5641');
    }
    // baranda y pérgola
    for (const s of [-1, 1]) {
      const [x, z] = P(0, s * W / 2);
      obx(b, x, y + 1, z, L, 0.12, 0.12, a, '#4a3b2c');
      const [x2, z2] = P(s * L / 2, 0);
      obx(b, x2, y + 1, z2, 0.12, 0.12, W, a, '#4a3b2c');
    }
    for (let k = 0; k <= 10; k++) for (const s of [-1, 1]) { const [x, z] = P(-L / 2 + (k * L) / 10, s * W / 2); b.addGeometry(PRIM.box, M(x, y + 0.5, z, 0.1, 1, 0.1, -a), '#4a3b2c'); }
    for (const s of [-1, 1]) for (const e of [-1, 1]) { const [x, z] = P(e * L * 0.3, s * W * 0.3); b.addGeometry(PRIM.box, M(x, y + 1.5, z, 0.3, 3, 0.3, -a), '#6b5641'); }
    for (let k = 0; k < 9; k++) { const [x, z] = P(-L * 0.32 + (k * L * 0.64) / 8, 0); obx(b, x, y + 3, z, 0.25, 0.2, W * 0.75, a, '#6b5641'); }
    // catalejos y bancas
    for (const u of [-L * 0.4, L * 0.4]) {
      const [x, z] = P(u, W / 2 - 0.8);
      b.addGeometry(PRIM.cyl6, M(x, y + 0.6, z, 0.15, 1.2, 0.15), '#3b3f44');
      b.addGeometry(PRIM.cyl8, M(x, y + 1.3, z, 0.25, 0.8, 0.25, -a, Math.PI / 2), '#2f6db5');
    }
    for (const u of [-L * 0.15, L * 0.15]) { const [x, z] = P(u, -W / 2 + 1); bench(b, x, y, z, a); }
    for (const u of [-L / 2, L / 2]) { const [x, z] = P(u, 0); lamp(b, gl, x, y, z, 3.5); }
    const [sx, sz] = P(0, -W / 2 - 1);
    twoSided(g, this.h, 'MIRADOR CERRO PARAÍSO', 8, 1, { bg: '#2f5d36', sub: 'Bellavista' }, sx, y + 2.6, sz, -Math.sin(a) * -1, Math.cos(a) * -1, 0.1);
    obx(b, sx, y, sz, 0.3, 2.2, 7, a, '#4a3b2c');
    return this.pack(g, b, null, gl);
  }

  // ---------- El Salitral: la central térmica ----------
  salitral() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), S = this.S;
    const [cx, cz] = S.salitralGen ? cen(S.salitralGen) : cen(S.salitral);
    const y = heightAt(cx, cz);
    // sala de máquinas
    let gf = null;
    if (S.salitralGen) {
      gf = frame(S.salitralGen, S.front.salitral);
      this.block(bw, gf, -gf.L / 2, gf.L / 2, -gf.D / 2, gf.D / 2, y, y + 18, '#c9ced2', '#8f969c', false);
      for (let k = 0; k < 6; k++) gf.box(b, -gf.L / 2 + (k + 0.5) * (gf.L / 6), gf.D / 2 + 0.05, y + 2, 0.4, 16, 0.1, '#6b737a');
      gf.box(b, 0, gf.D / 2 + 0.06, y + 15, gf.L, 1.2, 0.1, '#1f4f8a');
      // tres chimeneas detrás, con franjas rojas y blancas
      for (let k = -1; k <= 1; k++) {
        const [x, z] = gf.F(k * gf.L * 0.28, -gf.D / 2 - 7);
        b.addGeometry(PRIM.cyl12, M(x, y + 1, z, 5, 2, 5), '#8f969c');
        for (let q = 0; q < 8; q++) b.addGeometry(PRIM.cyl12, M(x, y + 2 + q * 6.5 + 3.25, z, 3.6 - q * 0.12, 6.5, 3.6 - q * 0.12), q % 2 ? '#ffffff' : '#c8352e');
        gl.addGeometry(PRIM.sphere, M(x, y + 55, z, 0.6, 0.6, 0.6), '#ff4a3a');
        this.post('salitral-chim' + k, x, z, 5);
      }
      this.sign(g, 'CENTRAL TÉRMICA EL SALITRAL', 20, 1.6, { bg: '#1f4f8a', sub: 'Ing. Gonzalo Cevallos Guzmán' }, gf, 0, gf.D / 2, y + 10, 0.2);
    }
    // tanques de combustible
    for (const p of S.salitralPlants || []) {
      const [x, z] = cen(p), ob = orientedBox(p), r = Math.min(ob.L, ob.Wd) * 0.42, yy = heightAt(x, z);
      b.addGeometry(PRIM.cyl16, M(x, yy + 6, z, r * 2, 12, r * 2), '#eef0f0');
      b.addGeometry(PRIM.cyl16, M(x, yy + 12.2, z, r * 2 - 0.4, 0.4, r * 2 - 0.4), '#c8ccce');
      for (let q = 0; q < 10; q++) { const t = q * 0.32; b.addGeometry(PRIM.box, M(x + Math.cos(t) * (r + 0.4), yy + 0.6 + q * 1.15, z + Math.sin(t) * (r + 0.4), 1.4, 0.15, 0.8, -t - Math.PI / 2), '#5b6168'); }
      obx(b, x, yy, z, r * 2 + 6, 1, r * 2 + 6, ob.angle, '#a9a397');
    }
    // subestación: transformadores y pórticos
    if (S.salitralSub) {
      const ob = orientedBox(S.salitralSub), sf = frame(S.salitralSub), yy = heightAt(ob.cx, ob.cz);
      const L = sf.L * 0.8, D = sf.D * 0.8;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const u = -L / 2 + (i + 0.5) * (L / 4), v = -D / 4 + j * (D / 2);
        sf.box(b, u, v, yy, 4, 3.2, 3, '#7d868c');
        sf.box(b, u, v, yy + 3.2, 3, 1.2, 0.6, '#5b6168');
      }
      for (let i = 0; i <= 4; i++) { const u = -L / 2 + (i * L) / 4; for (const v of [-D / 2, D / 2]) sf.box(b, u, v, yy, 0.5, 12, 0.5, '#9aa3a9'); sf.box(b, u, 0, yy + 12, 0.5, 0.5, D, '#9aa3a9'); }
      // cerca
      const n = S.salitralSub.length / 2, R = S.salitralSub;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, x0 = R[i * 2], z0 = R[i * 2 + 1], x1 = R[j * 2], z1 = R[j * 2 + 1], Lg = Math.hypot(x1 - x0, z1 - z0);
        if (Lg > 1) obx(b, (x0 + x1) / 2, yy, (z0 + z1) / 2, Lg, 2.4, 0.06, Math.atan2(z1 - z0, x1 - x0), '#6b737a');
      }
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- portada de los túneles de San Eduardo ----------
  portal(m) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(m.x, m.z), tx = -m.oz, tz = m.ox, ang = Math.atan2(tz, tx);
    const W = m.w + 8, CLR = 6.4, H = 13;
    const at = (u, d = 0) => [m.x + tx * u + m.ox * d, m.z + tz * u + m.oz * d];
    // pilares a los lados y entre galerías
    const gal = m.g && m.g.length ? m.g : [[0, m.w]];
    const piers = [[-W / 2, -m.w / 2 - 0.3], [m.w / 2 + 0.3, W / 2]];
    for (let i = 0; i < gal.length - 1; i++) piers.push([gal[i][0] + gal[i][1] / 2 + 0.3, gal[i + 1][0] - gal[i + 1][1] / 2 - 0.3]);
    for (const [u0, u1] of piers) {
      if (u1 - u0 < 0.5) continue;
      const [x, z] = at((u0 + u1) / 2);
      obx(b, x, y, z, u1 - u0, H, 2.2, ang, '#bdb6a7');
      this.post('portal-' + Math.round(x) + '-' + Math.round(z), x, z, Math.min(2.2, u1 - u0));
    }
    // dintel sobre la calzada, con el letrero, y la cornisa
    const [x, z] = at(0);
    obx(b, x, y + CLR, z, W, H - CLR, 2.2, ang, '#cbc4b5');
    obx(b, x, y + H, z, W + 1, 0.8, 3, ang, '#8f887a');
    obx(b, x, y + CLR - 0.4, z, m.w, 0.4, 2.4, ang, '#2d3237');
    for (const [u] of gal) { const [lx, lz] = at(u, 1.15); gl.addGeometry(PRIM.box, M(lx, y + CLR - 0.5, lz, 6, 0.25, 0.25, -ang), '#ffe9a8'); }
    const [sx, sz] = at(0, 1.2);
    g.add(this.h.put(this.h.sign('TÚNELES DE SAN EDUARDO', Math.min(22, m.w * 0.8), 2.2, { bg: '#1e5a3a', sub: 'Av. del Bombero' }), sx, y + CLR + 3.2, sz, m.ox, m.oz));
    // muros de ala que se meten en el cerro
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const d = 2 + k * 4, [wx, wz] = at(s * (W / 2 + 0.5), d), hh = Math.max(1, H - k * 3);
        obx(b, wx, heightAt(wx, wz) - 1, wz, 1, hh + 1, 4, ang + Math.PI / 2, '#b3ac9d');
      }
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- cartel a la entrada de un puente ----------
  bridgeSign(x, z, dx, dz, w, name, sub) {
    const g = new THREE.Group(), b = new Builder();
    const nx = dz, nz = -dx; // a la derecha del sentido de circulación
    const px = x + nx * (w / 2 + 2), pz = z + nz * (w / 2 + 2), y = heightAt(px, pz);
    const ang = Math.atan2(dz, dx);
    for (const s of [-1, 1]) obx(b, px + dx * s * 1.6, y, pz + dz * s * 1.6, 0.2, 4.4, 0.2, ang, '#8d949a');
    g.add(this.h.put(this.h.sign(name.toUpperCase(), 4.4, 1.5, { bg: '#1e6b3a', sub }), px - nx * 0.15, y + 3.6, pz - nz * 0.15, -dx, -dz));
    this.post('cartel-' + Math.round(px) + '-' + Math.round(pz), px, pz, 0.6);
    return this.pack(g, b, null, null);
  }
}

// herramientas compartidas con ceibos.js
export { rng, cen, pointIn, obx, frame, line, circle, tree, palm, bench, lamp, parkedCar, figure, flag, twoSided, glassMat };
