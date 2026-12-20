// Norte de Guayaquil, segunda parte (arte original, formas simplificadas): La Garzota, Alborada,
// Sauces, Brisas y Acuarela del Río y los puentes hacia Samborondón y Durán.
// Garzocentro 2000, Plaza Mayor con sus monumentos, el Santuario de la Alborada, la iglesia
// Santa Isabel (Sauces 6), el Mercado de Sauces 9, el monumento a los Héroes del Cenepa,
// el bosque urbano nativo del redondel Antonio Parra Velasco y los carteles de los puentes.
// Como en north.js, cada lugar se arma al acercarse y se libera al alejarse.
// Los contornos vienen de OpenStreetMap (data/places.json → north2).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { parkStall } from './parked.js';

const TAU = Math.PI * 2;
// techo a dos aguas: prisma triangular a lo largo de z (base y=0, cumbrera y=1)
const ROOF = (() => {
  const A0 = [-0.5, 0, -0.5], A1 = [-0.5, 0, 0.5], B0 = [0.5, 0, -0.5], B1 = [0.5, 0, 0.5], C0 = [0, 1, -0.5], C1 = [0, 1, 0.5];
  const t = [A1, B1, C1, A0, C0, B0, A0, A1, C1, A0, C1, C0, B0, C0, C1, B0, C1, B1].flat();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3));
  g.computeVertexNormals();
  return g;
})();
// campana monumental (dos troncos de cono unidos en la cintura, base y=0, alto=1)
const BELL_SKIRT = new THREE.CylinderGeometry(0.32, 0.52, 0.55, 16).translate(0, 0.275, 0);
const BELL_CROWN = new THREE.CylinderGeometry(0.20, 0.32, 0.45, 16).translate(0, 0.775, 0);
// bóveda: medio cilindro con el eje a lo largo de x y el arco hacia arriba
const VAULT = new THREE.CylinderGeometry(0.5, 0.5, 1, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
const TYMPAN = new THREE.CylinderGeometry(0.5, 0.5, 1, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
// generador determinista para que el bosque y los puestos salgan siempre iguales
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
// punto local (u a lo largo, v a lo ancho) de una caja orientada
const local = (ob) => (u, v) => [ob.cx + u * ob.ux - v * ob.uz, ob.cz + u * ob.uz + v * ob.ux];
// caja orientada con base en y
function obx(b, x, y, z, L, H, W, a, col) { b.addGeometry(PRIM.box, M(x, y + H / 2, z, L, H, W, -a), col); }
function ringCentroid(p) {
  let x = 0, z = 0; const n = p.length / 2;
  for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; }
  return [x / n, z / n];
}

// ---------- árboles nativos del bosque seco de la costa ----------
function guayacan(b, x, z, s) {
  b.addGeometry(PRIM.cyl6, M(x, 1.8 * s, z, 0.35 * s, 3.6 * s, 0.35 * s), '#6e5a44');
  const Y = ['#f2c81e', '#f5d33a', '#e8b71a'];
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + x;
    b.addGeometry(PRIM.ico, M(x + Math.cos(a) * 1.1 * s, (4.4 + (k % 2) * 0.7) * s, z + Math.sin(a) * 1.1 * s, 2.6 * s, 2 * s, 2.6 * s, a), Y[k % 3]);
  }
}
function ceibo(b, x, z, s) {
  // tronco abombado gris verdoso y copa ancha y plana
  b.addGeometry(PRIM.sphere, M(x, 2.2 * s, z, 1.7 * s, 4.4 * s, 1.7 * s), '#8f9a7e');
  b.addGeometry(PRIM.cyl8, M(x, 4.8 * s, z, 0.8 * s, 2 * s, 0.8 * s), '#8f9a7e');
  for (const [u, v] of [[0, 0], [1.6, 0.6], [-1.4, 0.9], [0.4, -1.6]]) b.addGeometry(PRIM.ico, M(x + u * s, 6.3 * s, z + v * s, 4.4 * s, 1.5 * s, 4 * s, u), '#6f9a52');
}
function algarrobo(b, x, z, s) {
  b.addGeometry(PRIM.cyl6, M(x, 1.1 * s, z, 0.45 * s, 2.2 * s, 0.45 * s), '#5a4433');
  b.addGeometry(PRIM.ico, M(x, 3.1 * s, z, 5.6 * s, 2.2 * s, 5 * s, x), '#3e6e35');
  b.addGeometry(PRIM.ico, M(x + 1.1 * s, 3.8 * s, z - 0.6 * s, 3.4 * s, 1.6 * s, 3.2 * s), '#4a7d3d');
}
function laurel(b, x, z, s) {
  b.addGeometry(PRIM.cyl6, M(x, 2.2 * s, z, 0.4 * s, 4.4 * s, 0.4 * s), '#6b5641');
  b.addGeometry(PRIM.ico, M(x, 6 * s, z, 3.4 * s, 5 * s, 3.4 * s, z), '#4f8a3f');
  b.addGeometry(PRIM.ico, M(x + 0.5 * s, 7.4 * s, z, 2.2 * s, 2.6 * s, 2.2 * s), '#5d9a49');
}
function arbusto(b, x, z, s) { b.addGeometry(PRIM.ico, M(x, 0.6 * s, z, 1.8 * s, 1.3 * s, 1.8 * s, x), '#4e7f3a'); }
// persona sencilla (estatua o soldado): pies en y
function figure(b, x, y, z, a, s, cloth, skin = '#7a5a43', helmet = null) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const P = (u, v) => [x + u * ca - v * sa, z + u * sa + v * ca];
  for (const v of [-0.17, 0.17]) { const [px, pz] = P(0, v * s); b.addGeometry(PRIM.box, M(px, y + 0.45 * s, pz, 0.22 * s, 0.9 * s, 0.22 * s, -a), cloth); }
  b.addGeometry(PRIM.box, M(x, y + 1.25 * s, z, 0.34 * s, 0.75 * s, 0.6 * s, -a), cloth);
  for (const v of [-0.38, 0.38]) { const [px, pz] = P(0.05 * s, v * s); b.addGeometry(PRIM.box, M(px, y + 1.25 * s, pz, 0.16 * s, 0.7 * s, 0.16 * s, -a), cloth); }
  b.addGeometry(PRIM.sphere, M(x, y + 1.82 * s, z, 0.34 * s, 0.4 * s, 0.34 * s), skin);
  if (helmet) b.addGeometry(PRIM.hemi, M(x, y + 1.88 * s, z, 0.46 * s, 0.4 * s, 0.46 * s), helmet);
}
function bench(b, x, z, a) {
  obx(b, x, 0.42, z, 1.8, 0.1, 0.5, a, '#8a6a4a');
  obx(b, x, 0, z, 1.6, 0.42, 0.4, a, '#6b6f73');
}
// carro parqueado: ya no es decorado, es un puesto con un carro de verdad que se puede tomar y manejar (parked.js)
function parkedCar(b, x, z, a, col) { parkStall(b, x, 0, z, a); }

export class Sauces {
  // h: ayudas de north.js (sign, put, ccw, mesh…)
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, N = (north.places && north.places.north2) || {};
    this.N = N;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    const o = w.manifest.origin, KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
    const ll = (lat, lon) => [(lon - o.lon) * KX, (o.lat - lat) * KZ];

    if (N.garzocentro) {
      const [x, z] = ringCentroid(N.garzocentro);
      // los edificios de OSM del Garzocentro se dibujan aquí con portales y locales
      for (const r of N.garzoBlds || []) { const [bx, bz] = ringCentroid(r); w.exclusions.push({ x: bx, z: bz, r: 2.5 }); north.solid(h.ccw(r)); }
      info('garzocentro', 'Garzocentro 2000', 'El centro comercial abierto de La Garzota: locales con portales, bancos y supermercado.', x, z, 90, { short: 'Garzocentro' });
      north.site('garzocentro', x, z, 110, () => this.garzocentro());
      lm.pos.garzocentro = [x - 40, z - 40];
    }
    if (N.plazaMayor && N.plazaMayor.length) {
      const pm = this.plazaFrame();
      for (const u of [-70, -25, 20, 62, 96]) {
        const [tx, tz] = pm.f(u, 0);
        w.treeClear.push({ x: tx, z: tz, r: 26 });
      }
      const [cx, cz] = pm.f(40, 0);
      info('plazamayor', 'Plaza Mayor', 'El centro comercial museo al aire libre de la Alborada, con las esculturas de Endara Crow: el tren volador en la fachada, los caballos tirando campanas, la mazorca de colores y la fuente Danza de los Peces.', cx, cz, 110, { short: 'Plaza Mayor' });
      north.site('plazamayor', cx, cz, 115, () => this.plazaMayor());
      // punto de partida (?en=plazamayor) sobre la Av. Rodolfo Baquerizo Nazur, frente al tren volador y la entrada principal
      const [sx, sz] = pm.f(56, -36);
      lm.pos.plazamayor = [sx - 25, sz - 25];
    }
    if (N.alborada) {
      w.nameHooks.push({ re: /Santuario.*Alborada/i, fn: () => ({}) });
      const [x, z] = ringCentroid(N.alborada);
      info('alborada', 'Santuario de Nuestra Señora de la Alborada', 'La iglesia de la Alborada, con su campanario blanco.', x, z, 50, { short: 'Iglesia' });
      north.site('iglesia-alborada', x, z, 40, () => this.church(N.alborada, { name: 'Alborada', tower: '#f4f1ea', body: '#efe6d2', roof: '#9a5a3c' }));
      lm.pos.iglesia = [x - 25, z - 25];
    }
    if (N.santaIsabel) {
      const S = N.santaIsabel;
      w.exclusions.push({ x: S.x, z: S.z, r: 20 });
      w.treeClear.push({ x: S.x, z: S.z, r: 18 });
      // contorno: 30 × 15 m con la fachada hacia la calle
      const ux = Math.cos(S.a), uz = Math.sin(S.a), fl = Math.hypot(...S.f) || 1, fx = S.f[0] / fl, fz = S.f[1] / fl;
      // el eje largo va de la calle hacia adentro (perpendicular a la calle)
      const cx = S.x - fx * 4, cz = S.z - fz * 4;
      const ring = [];
      for (const [a, c] of [[-15, -7.5], [15, -7.5], [15, 7.5], [-15, 7.5]]) ring.push(cx + a * -fx + c * ux, cz + a * -fz + c * uz);
      this.santaRing = h.ccw(ring);
      this.santaFront = [fx, fz];
      north.solid(this.santaRing);
      info('santaisabel', 'Iglesia Santa Isabel Madre del Precursor', 'La iglesia de Sauces 6, junto al redondel del bosque nativo.', S.x, S.z, 45, { short: 'Sta. Isabel' });
      north.site('santaisabel', S.x, S.z, 30, () => this.church(this.santaRing, { name: 'Santa Isabel', tower: '#f6f2e8', body: '#f1e9d6', roof: '#7f4a35', front: this.santaFront, bells: true }));
      lm.pos.santaisabel = [S.x + fx * 30 - 20, S.z + fz * 30 - 20];
    }
    if (N.mercado) {
      const [x, z] = ringCentroid(N.mercado);
      info('mercado', 'Mercado Municipal de Sauces 9', 'Frutas, mariscos, legumbres y comedores bajo la bóveda del mercado.', x, z, 70, { short: 'Mercado' });
      north.site('mercado', x, z, 60, () => this.market(N.mercado));
      lm.pos.mercado = [x - 35, z - 35];
    }
    if (N.cenepa) {
      const C = N.cenepa, rIn = Math.max(5, C.r - 8.5);
      w.exclusions.push({ x: C.x, z: C.z, r: rIn });
      w.treeClear.push({ x: C.x, z: C.z, r: rIn });
      info('cenepa', 'Monumento a los Héroes del Cenepa', 'En el redondel de Sauces: homenaje a los soldados de la guerra del Cenepa de 1995.', C.x, C.z, 45, { short: 'Cenepa' });
      north.site('cenepa', C.x, C.z, rIn, () => this.cenepa(C.x, C.z, rIn));
      lm.pos.cenepa = [C.x - 25 - C.r, C.z - 25];
    }
    if (N.bosque) {
      const B = N.bosque, rIn = Math.max(6, B.r - 8.5);
      w.exclusions.push({ x: B.x, z: B.z, r: rIn });
      w.treeClear.push({ x: B.x, z: B.z, r: rIn });
      info('bosque', 'Bosque urbano nativo', 'Guayacanes, ceibos, algarrobos y laureles plantados en el redondel Antonio Parra Velasco.', B.x, B.z, 40, { short: 'Bosque' });
      north.site('bosque', B.x, B.z, rIn, () => this.forest(B.x, B.z, rIn));
      lm.pos.bosque = [B.x - 25 - B.r, B.z - 25];
    }
    // puentes: un cartel en cada cabecera (los tableros, barandas y faroles los arma world.js)
    const groups = new Map();
    for (const br of N.bridges || []) {
      if (br.w < 5) continue; // la ciclovía va con su puente
      const key = /Guasamda/i.test(br.n) ? 'guasamda' : /Mendoza/i.test(br.n) ? 'mendoza' : /Daule/i.test(br.n) ? 'joya' : 'perez';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(br);
    }
    const META = {
      perez: ['Puente de la Unidad Nacional', 'Carlos Pérez Perasso', 'Cruza el río Daule entre Guayaquil y La Puntilla.', 'Puente U. Nacional'],
      mendoza: ['Puente de la Unidad Nacional', 'Rafael Mendoza Avilés', 'Cruza el río Babahoyo entre La Puntilla y Durán.', 'Puente a Durán'],
      guasamda: ['Puente Sauces–Samborondón', 'Guayaquil · Samborondón', 'Une la Av. Narcisa de Jesús, en Sauces, con La Puntilla.', 'Puente Samborondón'],
      joya: ['Puente Guayaquil–Daule', 'Hacia La Joya · La Aurora', 'Cruza el río Daule entre Metrópolis y La Joya, en La Aurora.', 'Puente a La Joya'],
    };
    for (const [key, list] of groups) {
      const pts = list.flatMap((b) => [[b.p[0], b.p[1]], [b.p[b.p.length - 2], b.p[b.p.length - 1]]]);
      const x = pts.reduce((s, p) => s + p[0], 0) / pts.length, z = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const m = META[key];
      info('puente-' + key, `${m[0]} (${m[1]})`, m[2], x, z, 220, { short: m[3], big: key !== 'mendoza' });
      for (const [k, b] of list.entries()) {
        // un cartel al empezar cada calzada (en el sentido de circulación)
        const p = b.p, dx = p[2] - p[0], dz = p[3] - p[1], L = Math.hypot(dx, dz) || 1;
        if (w.inWater(p[0], p[1])) continue; // tramo que empieza sobre el río: sin cartel
        const sx = p[0] + (dx / L) * 6, sz = p[1] + (dz / L) * 6;
        north.site(`cartel-${key}-${k}`, sx, sz, 10, () => this.bridgeSign(sx, sz, dx / L, dz / L, b.w, m[0], m[1]));
      }
      const start = pts.find((q) => !w.inWater(q[0], q[1])) || pts[0];
      for (const k of key === 'guasamda' ? ['puentesauces', 'guasamda'] : key === 'mendoza' ? ['puenteduran'] : key === 'joya' ? ['puentelajoya', 'puentedaule'] : ['puente', 'unidadnacional']) lm.pos[k] = [start[0] - 25, start[1] - 25];
    }
    // barrios para ?en=
    Object.assign(lm.pos, {
      garzota: ll(-2.1440, -79.8870), alborada: ll(-2.1345, -79.9040), sauces: ll(-2.1255, -79.8965),
      brisas: ll(-2.1295, -79.8845), acuarela: ll(-2.1335, -79.8835), samborondon: ll(-2.1440, -79.8650),
      metropolis: ll(-2.0665, -79.9120), metropolis1: ll(-2.0685, -79.9093), metropolis2: ll(-2.0640, -79.9160),
      veranda: ll(-2.0639, -79.9100), laperla: ll(-2.0573, -79.9073), romareda: ll(-2.0606, -79.9040), lajoya: ll(-2.0490, -79.9142),
    });
  }

  mesh(b) { return this.north.mesh(b); }
  // sólido permanente que se agrega una sola vez (los lugares se arman y desarman muchas veces)
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  // pilar o base cuadrada sólida de lado d
  post(key, x, z, d) {
    const r = d / 2;
    this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]);
  }

  // ---------- Garzocentro 2000 ----------
  garzocentro() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), N = this.N, h = this.h;
    const TOLDO = ['#d1495b', '#00798c', '#edae49', '#30638e', '#3bb273', '#7768ae', '#f78154'];
    const [gx, gz] = ringCentroid(N.garzocentro);
    (N.garzoBlds || []).forEach((r0, idx) => {
      const r = h.ccw(r0);
      addPrism(b, r, 0, 7.6, idx % 3 ? '#f2ede2' : '#e9dcc4', '#9a9a96', { windows: true });
      // cornisa y franja de color del centro comercial
      addPrism(b, r, 7.6, 8.4, '#c8423b', '#b8b6b0', { windows: false });
      // portal: columnas y techo al lado que mira al centro del parqueo
      const ob = orientedBox(r), f = local(ob);
      const vx = -ob.uz, vz = ob.ux;
      const side = (gx - ob.cx) * vx + (gz - ob.cz) * vz >= 0 ? 1 : -1;
      const off = ob.Wd / 2 + 1.6;
      const [px, pz] = f(0, side * off);
      obx(b, px, 3.4, pz, ob.L, 0.35, 3.4, ob.angle, '#e7e2d6');
      for (let u = -ob.L / 2 + 1; u <= ob.L / 2 - 0.9; u += Math.max(3.5, ob.L / Math.round(ob.L / 4.5))) {
        const [cx, cz] = f(u, side * (off + 1.4));
        b.addGeometry(PRIM.box, M(cx, 1.7, cz, 0.45, 3.4, 0.45), '#d8d2c4');
      }
      // locales: vitrinas y letreros de colores
      const nLoc = Math.max(1, Math.round(ob.L / 7));
      for (let k = 0; k < nLoc; k++) {
        const u = -ob.L / 2 + (k + 0.5) * (ob.L / nLoc);
        const [sx, sz] = f(u, side * (ob.Wd / 2 + 0.08));
        obx(b, sx, 0.4, sz, ob.L / nLoc - 1, 2.4, 0.12, ob.angle, '#3b5068');
        const [lx, lz] = f(u, side * (ob.Wd / 2 + 0.15));
        obx(b, lx, 4.2, lz, ob.L / nLoc - 1.4, 1.1, 0.2, ob.angle, TOLDO[(k + idx) % TOLDO.length]);
        if (k % 2 === 0) obx(gl, lx, 4.35, lz, ob.L / nLoc - 2.2, 0.8, 0.24, ob.angle, '#fff3d6');
      }
    });
    // tótem con el nombre, en la esquina del predio más cercana a la avenida
    const p = N.garzocentro;
    let best = 0;
    for (let i = 0; i < p.length; i += 2) if (p[i + 1] > p[best + 1]) best = i;
    const tx = p[best] + (gx - p[best]) * 0.08, tz = p[best + 1] + (gz - p[best + 1]) * 0.08;
    b.addGeometry(PRIM.box, M(tx, 6, tz, 2.2, 12, 1.2), '#c8423b');
    b.addGeometry(PRIM.box, M(tx, 12.4, tz, 3.2, 0.8, 1.6), '#f2ede2');
    const ang = Math.atan2(gz - tz, gx - tx);
    for (const s of [-1, 1]) g.add(h.put(h.sign('GARZOCENTRO', 6, 2.2, { bg: '#c8423b', sub: '2000' }), tx + Math.sin(ang) * 0.62 * s, 9.5, tz - Math.cos(ang) * 0.62 * s, Math.sin(ang) * s, -Math.cos(ang) * s));
    // carros estacionados en el patio
    const R = rng(77);
    for (let k = 0, tries = 0; k < 14 && tries < 200; tries++) {
      const x = gx + (R() - 0.5) * 120, z = gz + (R() - 0.5) * 120;
      if (!pointIn(x, z, p) || this.north.world.blocked(x, z, 3.5)) continue;
      parkedCar(b, x, z, Math.atan2(p[3] - p[1], p[2] - p[0]) + (R() < 0.5 ? 0 : Math.PI), ['#c0392b', '#f4f4f0', '#2c3e50', '#7f8c8d', '#1f5fa8', '#d4ac0d'][k % 6]);
      k++;
    }
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // marco local (u a lo largo del complejo, v hacia Zapotillo, -v hacia Av. Rodolfo Baquerizo Nazur)
  plazaFrame() {
    const pts = this.N.plazaMayor.flat(), r0 = this.N.plazaMayor[0];
    let best = 0, ux = 1, uz = 0;
    for (let i = 0; i < r0.length; i += 2) {
      const j = (i + 2) % r0.length, dx = r0[j] - r0[i], dz = r0[j + 1] - r0[i + 1], len = Math.hypot(dx, dz);
      if (len > best) { best = len; ux = dx / len; uz = dz / len; }
    }
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      const u = pts[i] * ux + pts[i + 1] * uz, v = -pts[i] * uz + pts[i + 1] * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, L = u1 - u0, W = v1 - v0, ang = Math.atan2(uz, ux);
    const f = (u, v) => [(um + u) * ux - (vm + v) * uz, (um + u) * uz + (vm + v) * ux];
    return { um, vm, ux, uz, L, W, ang, f };
  }

  // ---------- Plaza Mayor (Alborada) y esculturas de Gonzalo Endara Crow ----------
  plazaMayor() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    const { ux, uz, ang, f } = this.plazaFrame();
    const boxUV = (dst, u, y, v, su, sy, sv, col, rz = 0, rx = 0) => {
      const [x, z] = f(u, v);
      dst.addGeometry(PRIM.box, M(x, y + sy / 2, z, su, sy, sv, -ang, rx, rz), col);
    };
    const partUV = (dst, geo, u, y, v, su, sy, sv, col, ry = 0, rx = 0, rz = 0) => {
      const [x, z] = f(u, v);
      dst.addGeometry(geo, M(x, y, z, su, sy, sv, -ang + ry, rx, rz), col);
    };
    const rectRing = (u0, v0, u1, v1) => h.ccw([...f(u0, v0), ...f(u1, v0), ...f(u1, v1), ...f(u0, v1)]);
    const TOLDO = ['#d1495b', '#1f5fa8', '#edae49', '#22a18f', '#e06d2b', '#7a3ea1'];

    // piso de adoquín terracota (Plaza Mayor 1 y Plaza Mayor 2) y bahía de parqueo en Baquerizo
    boxUV(b, 56.5, 0, 0, 102, 0.1, 50, '#c98b6b');
    boxUV(b, -49, 0, 5, 108, 0.1, 39, '#c98b6b');
    boxUV(b, -73, 0, -18.2, 56, 0.06, 7.5, '#5b6066');
    for (let u = -96; u <= -48; u += 4.5) boxUV(b, u, 0.07, -18.2, 0.14, 0.02, 5.4, '#e8e5dc');
    // paseo peatonal central en piedra crema uniendo ambas etapas
    boxUV(b, 4, 0.1, 0, 200, 0.06, 15.2, '#e4dac8');

    // pabellones comerciales con portales, vitrinas nocturnas y toldos coloridos
    const addWing = (key, u0, u1, v0, v1, col, portalSide, streetSign) => {
      const ring = rectRing(u0, v0, u1, v1);
      addPrism(b, ring, 0, 8.2, col, '#a39b8f', { windows: true });
      addPrism(b, ring, 8.2, 9.0, '#1f5fa8', '#b8b1a5', { windows: false });
      this.solidOnce(key, ring);
      const uc = (u0 + u1) / 2, len = u1 - u0, vc = (v0 + v1) / 2, wid = v1 - v0;
      const vEdge = portalSide > 0 ? v1 : v0;
      // portal cubierto mirando hacia la plaza (o hacia la avenida)
      for (const s of portalSide === 0 ? [-1, 1] : [portalSide]) {
        const edge = s > 0 ? v1 : v0;
        boxUV(b, uc, 3.35, edge + s * 1.65, len, 0.3, 3.3, '#efe9dc');
        for (let u = u0 + 1.8; u <= u1 - 1.8; u += Math.max(3.6, len / Math.round(len / 4.4))) {
          boxUV(b, u, 0, edge + s * 3.05, 0.48, 3.35, 0.48, '#e8e1d2');
        }
        boxUV(gl, uc, 0.45, edge + s * 0.08, len * 0.88, 2.3, 0.14, '#ffe9c2');
        const nAw = Math.max(2, Math.round(len / 8));
        for (let k = 0; k < nAw; k++) {
          const au = u0 + (k + 0.5) * (len / nAw);
          boxUV(b, au, 3.65, edge + s * 0.8, len / nAw - 1.1, 0.45, 1.5, TOLDO[(k + Math.abs(Math.round(u0))) % TOLDO.length]);
        }
      }
      if (streetSign) {
        const [sx, sz] = f(uc, vEdge - 0.14);
        g.add(h.put(h.sign('PLAZA MAYOR', 14, 2.1, { bg: '#1f5fa8', sub: 'ALBORADA' }), sx, 6.2, sz, uz, -ux));
      }
      const [px, pz] = f(uc, vc + (vc > 0 ? -wid / 2 - 0.14 : wid / 2 + 0.14));
      const fnx = vc > 0 ? uz : -uz, fnz = vc > 0 ? -ux : ux;
      g.add(h.put(h.sign('PLAZA MAYOR', 12, 1.8, { bg: '#1f5fa8', sub: 'ALBORADA' }), px, 6.2, pz, fnx, fnz));
    };

    // Ala Oeste (lado Zapotillo, en dos bloques separados por el pasaje transversal)
    addWing('pm-zap-1', 10, 98, 12.2, 24.2, '#f3e3c3', -1, false);
    addWing('pm-zap-2', -96, -2, 12.2, 24.2, '#e8eef0', -1, false);
    // Ala Norte-Este de Plaza Mayor 2 (junto a la bahía de parqueo en Baquerizo)
    addWing('pm-baq-2', -42, -4, -21.8, -12.2, '#f1e5cd', 0, true);
    // Ala Principal sobre Av. Rodolfo Baquerizo Nazur (dividida por el pórtico de entrada en u=44..68)
    addWing('pm-baq-1a', 10, 44, -23.6, -12.2, '#f3e3c3', 0, false);
    addWing('pm-baq-1b', 68, 93, -23.6, -12.2, '#e8eef0', 0, false);

    // Pórtico / puente de entrada central en Av. Rodolfo Baquerizo Nazur (paso libre abajo, galería arriba)
    for (const uCol of [44.8, 67.2]) for (const vCol of [-22.6, -13.2]) {
      const [cx, cz] = f(uCol, vCol);
      this.post(`pm-col-${uCol}-${vCol}`, cx, cz, 1.4);
      boxUV(b, uCol, 0, vCol, 1.4, 4.9, 1.4, '#efe9dc');
    }
    boxUV(b, 56, 4.9, -17.9, 24.4, 3.6, 11.4, '#f5ecd9');
    boxUV(b, 56, 8.5, -17.9, 24.8, 0.8, 11.8, '#1f5fa8');
    boxUV(gl, 56, 5.4, -23.68, 18, 1.6, 0.12, '#ffe9c2');
    // gran letrero principal mirando a Av. Rodolfo Baquerizo Nazur y otro hacia Segundo Cueva Celi
    const [fsx, fsz] = f(56, -23.8);
    g.add(h.put(h.sign('PLAZA MAYOR', 18, 2.5, { bg: '#1f5fa8', sub: 'MUSEO AL AIRE LIBRE · ALBORADA' }), fsx, 6.9, fsz, uz, -ux));
    const [scx, scz] = f(93.16, -17.9);
    g.add(h.put(h.sign('PLAZA MAYOR', 10, 1.9, { bg: '#1f5fa8', sub: 'ALBORADA' }), scx, 6.2, scz, ux, uz));

    // =========================================================================
    // 1. EL TREN VOLADOR DE ENDARA CROW (suspendido en la fachada principal)
    // =========================================================================
    {
      const tu0 = 56, ty0 = 9.75, tv0 = -24.75, pitch = 0.065;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const tf = (tu, ty, tv) => [tu0 + tu * cp - ty * sp, ty0 + tu * sp + ty * cp, tv0 + tv];
      const tBox = (dst, tu, ty, tv, su, sy, sv, col, rz = 0) => {
        const [u, y, v] = tf(tu, ty, tv);
        partUV(dst, PRIM.box, u, y, v, su, sy, sv, col, 0, 0, rz + pitch);
      };
      const tPart = (dst, geo, tu, ty, tv, su, sy, sv, col, ry = 0, rx = 0, rz = 0) => {
        const [u, y, v] = tf(tu, ty, tv);
        partUV(dst, geo, u, y, v, su, sy, sv, col, ry, rx, rz + pitch);
      };

      // ménsulas y rieles voladores saliendo de la fachada sobre Baquerizo
      for (let tu = -15; tu <= 16; tu += 4.4) {
        const [u, y, v] = tf(tu, -0.35, 0.7);
        boxUV(b, u, 8.7, v, 0.45, Math.max(0.5, y - 8.7), 2.5, '#2b3036');
        tBox(b, tu, -0.18, 0, 0.24, 0.14, 1.85, '#3b2e24');
      }
      for (const rv of [-0.72, 0.72]) tBox(b, 0.5, -0.05, rv, 34, 0.16, 0.16, '#d8aa2d');

      // --- Locomotora de vapor (tu = +4.2 .. +16.4, rumbo +u) ---
      tBox(b, 10.1, 0.75, 0, 11.4, 0.45, 2.25, '#22252a'); // bastidor negro
      tBox(b, 16.0, 0.72, 0, 0.5, 0.55, 2.4, '#c92a2a'); // parachoques
      tPart(b, PRIM.cone4, 16.3, 0.45, 0, 1.5, 1.2, 2.0, '#22252a', 0, 0, -Math.PI / 2); // limpiavías
      // caldera cilíndrica roja con anillos dorados y caja de humos negra
      tPart(b, PRIM.cyl16, 11.5, 2.05, 0, 2.15, 6.8, 2.15, '#c92a2a', 0, 0, -Math.PI / 2);
      tPart(b, PRIM.cyl16, 15.1, 2.05, 0, 2.2, 1.3, 2.2, '#1f2328', 0, 0, -Math.PI / 2);
      for (const ringU of [9.0, 11.2, 13.4, 14.4]) {
        tPart(b, PRIM.cyl16, ringU, 2.05, 0, 2.24, 0.14, 2.24, '#e6b830', 0, 0, -Math.PI / 2);
      }
      // fanal delantero luminoso de noche
      tPart(b, PRIM.cyl12, 15.85, 2.25, 0, 0.62, 0.35, 0.62, '#22252a', 0, 0, -Math.PI / 2);
      tPart(gl, PRIM.cyl12, 16.02, 2.25, 0, 0.5, 0.14, 0.5, '#fff3b8', 0, 0, -Math.PI / 2);
      // domo de vapor dorado y chimenea con penacho de humo escultórico
      tPart(b, PRIM.hemi, 11.3, 3.05, 0, 1.05, 0.9, 1.05, '#e6b830');
      tPart(b, PRIM.cyl8, 14.8, 3.55, 0, 0.62, 1.25, 0.62, '#1f2328');
      tPart(b, PRIM.cyl8, 14.8, 4.25, 0, 0.9, 0.28, 0.9, '#e6b830');
      for (const [su, sy, sr] of [[14.3, 4.95, 0.78], [13.4, 5.45, 1.02], [12.1, 5.8, 1.18], [10.6, 6.0, 0.95]]) {
        tPart(b, PRIM.sphere, su, sy, 0, sr, sr * 0.85, sr, '#f4f3ee');
      }
      // cabina del maquinista
      tBox(b, 6.1, 2.35, 0, 3.4, 2.75, 2.55, '#c92a2a');
      tBox(b, 6.1, 3.85, 0, 3.9, 0.32, 2.85, '#e6b830');
      tBox(b, 6.1, 2.75, 0, 2.2, 1.05, 2.62, '#28333d');
      tBox(gl, 6.1, 2.75, 0, 1.8, 0.75, 2.66, '#ffe8aa');
      // ruedas motrices rojas con bielas doradas
      for (const wu of [6.4, 8.6, 10.8]) {
        for (const ws of [-1, 1]) {
          tPart(b, PRIM.cyl12, wu, 0.85, ws * 1.05, 1.5, 0.24, 1.5, '#c92a2a', 0, Math.PI / 2, 0);
          tPart(b, PRIM.cyl8, wu, 0.85, ws * 1.18, 0.55, 0.08, 0.55, '#e6b830', 0, Math.PI / 2, 0);
        }
      }
      for (const ws of [-1, 1]) tBox(b, 8.6, 0.85, ws * 1.24, 4.6, 0.16, 0.1, '#d8dbe0');
      for (const wu of [13.2, 14.9]) {
        for (const ws of [-1, 1]) tPart(b, PRIM.cyl8, wu, 0.5, ws * 1.05, 0.85, 0.22, 0.85, '#22252a', 0, Math.PI / 2, 0);
      }

      // --- Dos vagones coloridos detrás de la locomotora ---
      const addCoach = (cu, bodyCol, roofCol, stripeCol) => {
        tBox(b, cu, 0.75, 0, 8.4, 0.35, 2.3, '#22252a');
        tBox(b, cu, 2.15, 0, 8.2, 2.45, 2.45, bodyCol);
        tBox(b, cu, 1.65, 0, 8.26, 0.28, 2.5, stripeCol);
        tBox(b, cu, 3.52, 0, 8.5, 0.38, 2.65, roofCol);
        for (let k = -1.5; k <= 1.5; k += 1) {
          tBox(b, cu + k * 1.85, 2.45, 0, 1.15, 0.85, 2.52, '#28333d');
          tBox(gl, cu + k * 1.85, 2.45, 0, 0.9, 0.65, 2.56, '#ffebb5');
        }
        for (const bu of [cu - 2.7, cu + 2.7]) {
          for (const wu of [bu - 0.55, bu + 0.55]) {
            for (const ws of [-1, 1]) tPart(b, PRIM.cyl8, wu, 0.48, ws * 1.05, 0.8, 0.22, 0.8, '#22252a', 0, Math.PI / 2, 0);
          }
        }
        tBox(b, cu + 4.5, 0.75, 0, 0.9, 0.22, 0.45, '#22252a');
      };
      addCoach(-0.8, '#1f5fa8', '#f2c230', '#f5f1e6');
      addCoach(-10.4, '#1c8f70', '#e06a24', '#f2c230');
    }

    // =========================================================================
    // 2. LOS CABALLOS TIRANDO CAMPANAS (corazón de la plaza central)
    // =========================================================================
    {
      const cu = 56, cv = 0;
      const [cx, cz] = f(cu, cv);
      this.post('pm-caballos', cx, cz, 5.2);
      // pedestal escalonado de piedra clara con zócalo terracota
      boxUV(b, cu, 0.12, cv, 7.6, 0.36, 4.8, '#d9d2c4');
      boxUV(b, cu, 0.48, cv, 6.6, 0.42, 3.8, '#b86b4b');
      boxUV(b, cu, 0.90, cv, 6.2, 0.32, 3.5, '#eae3d5');
      for (const su of [-2.8, 2.8]) for (const sv of [-1.5, 1.5]) {
        boxUV(gl, cu + su, 1.22, cv + sv, 0.4, 0.12, 0.4, '#fff2c8');
      }
      // orientados mirando hacia el pórtico de entrada (dirección -v, hacia Av. Baquerizo Nazur)
      // transform local (lu = adelante hacia -v, lv = derecha hacia +u)
      const hp = (lu, ly, lv) => [cu + lv, 1.22 + ly, cv - lu];
      const hBox = (dst, lu, ly, lv, su, sy, sv, col, rz = 0, rx = 0) => {
        const [u, y, v] = hp(lu, ly, lv);
        partUV(dst, PRIM.box, u, y, v, sv, sy, su, col, 0, -rz, rx);
      };
      const hPart = (dst, geo, lu, ly, lv, su, sy, sv, col, rz = 0, rx = 0) => {
        const [u, y, v] = hp(lu, ly, lv);
        partUV(dst, geo, u, y, v, sv, sy, su, col, 0, -rz, rx);
      };

      const addHorse = (lvOff, bodyCol, maneCol) => {
        // torso, pecho y grupa
        hPart(b, PRIM.sphere, 0.95, 1.28, lvOff, 1.75, 0.85, 0.72, bodyCol);
        hPart(b, PRIM.sphere, 1.55, 1.35, lvOff, 0.8, 0.78, 0.68, bodyCol);
        // cuello arqueado, cabeza, hocico y orejas
        hBox(b, 1.92, 1.82, lvOff, 0.56, 0.95, 0.36, bodyCol, 0.55);
        hBox(b, 2.28, 2.18, lvOff, 0.72, 0.36, 0.3, bodyCol, 0.32);
        hPart(b, PRIM.cone4, 2.08, 2.48, lvOff - 0.1, 0.14, 0.25, 0.14, bodyCol);
        hPart(b, PRIM.cone4, 2.08, 2.48, lvOff + 0.1, 0.14, 0.25, 0.14, bodyCol);
        // crin vibrante y cola flotante
        for (let k = 0; k < 4; k++) {
          hPart(b, PRIM.sphere, 1.68 + k * 0.12, 1.68 + k * 0.22, lvOff, 0.3, 0.25, 0.16, maneCol);
        }
        hBox(b, 0.05, 1.25, lvOff, 0.65, 0.18, 0.18, maneCol, -0.65);
        // 4 patas en galope dinámico (delanteras alzadas hacia adelante, traseras impulsando)
        hBox(b, 1.72, 0.78, lvOff - 0.22, 0.18, 0.85, 0.18, bodyCol, -0.65);
        hBox(b, 1.56, 0.66, lvOff + 0.22, 0.18, 0.85, 0.18, bodyCol, -0.35);
        hBox(b, 0.34, 0.52, lvOff - 0.22, 0.2, 0.98, 0.2, bodyCol, 0.38);
        hBox(b, 0.44, 0.56, lvOff + 0.22, 0.2, 0.98, 0.2, bodyCol, 0.18);
        // arnés / collera dorada
        hBox(b, 1.56, 1.32, lvOff, 0.14, 0.76, 0.76, '#e2b535', 0.25);
      };
      // Caballo azul cobalto (guiño al Caballo Azul de Plaza Mayor) y Caballo ocre dorado
      addHorse(-0.78, '#1e5cb3', '#4fb3ea');
      addHorse(0.78, '#d98428', '#f2e8d4');

      // tirantes / cadenas doradas desde los arneses hasta el carro de la campana
      for (const lv of [-0.78, 0.78]) {
        hBox(b, 0.1, 1.05, lv * 0.78, 2.35, 0.07, 0.07, '#e2b535', -0.12);
      }
      // carroza baja con ruedas y gran arco portando la campana monumental
      hBox(b, -1.35, 0.36, 0, 1.8, 0.22, 2.15, '#1f5fa8');
      for (const lv of [-1.15, 1.15]) {
        hPart(b, PRIM.cyl12, -1.35, 0.44, lv, 0.88, 0.14, 0.88, '#d49b2a', 0, 0, Math.PI / 2);
      }
      for (const lv of [-0.92, 0.92]) hBox(b, -1.35, 1.55, lv, 0.22, 2.25, 0.22, '#f4efe2');
      hBox(b, -1.35, 2.68, 0, 0.35, 0.28, 2.15, '#c92a2a');
      // la gran campana de bronce dorado + badajo + dos campanitas de acento
      hPart(b, BELL_SKIRT, -1.35, 0.92, 0, 1.48, 1.58, 1.48, '#d49b2a');
      hPart(b, BELL_CROWN, -1.35, 0.92, 0, 1.48, 1.58, 1.48, '#e3ae38');
      hPart(b, PRIM.sphere, -1.35, 0.85, 0, 0.28, 0.28, 0.28, '#4a3820');
      for (const lv of [-0.88, 0.88]) {
        hPart(b, BELL_SKIRT, -1.35, 2.02, lv, 0.45, 0.52, 0.45, '#e3ae38');
        hPart(b, BELL_CROWN, -1.35, 2.02, lv, 0.45, 0.52, 0.45, '#e3ae38');
      }
      // placa frontal en el pedestal
      const [plx, plz] = f(cu, cv - 2.45);
      g.add(h.put(h.sign('CABALLOS Y CAMPANA', 2.8, 0.72, { bg: '#5b3f26', fg: '#f4e09c', sub: 'ENDARA CROW' }), plx, 0.86, plz, uz, -ux));
    }

    // =========================================================================
    // 3. LA MAZORCA DE COLORES (choclo monumental de Endara Crow)
    // =========================================================================
    {
      const mu = 25, mv = 0;
      const [mx, mz] = f(mu, mv);
      this.post('pm-mazorca', mx, mz, 3.6);
      // pedestal circular escalonado con anillos azul y crema
      b.addGeometry(PRIM.cyl16, M(mx, 0.28, mz, 4.6, 0.36, 4.6), '#dfd8c8');
      b.addGeometry(PRIM.cyl16, M(mx, 0.68, mz, 3.5, 0.44, 3.5), '#1f5fa8');
      b.addGeometry(PRIM.cyl16, M(mx, 1.02, mz, 3.1, 0.24, 3.1), '#f2ede2');
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + Math.PI / 4;
        gl.addGeometry(PRIM.box, M(mx + Math.cos(a) * 1.95, 0.52, mz + Math.sin(a) * 1.95, 0.35, 0.14, 0.35), '#fff2c8');
      }
      // núcleo de la mazorca y chalas (hojas abiertas en la base)
      b.addGeometry(PRIM.cyl12, M(mx, 3.7, mz, 1.25, 4.8, 1.25), '#f5e8c8');
      const LEAF = ['#28854b', '#38b06d', '#1f7a6e'];
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * TAU;
        b.addGeometry(PRIM.box, M(mx + Math.cos(a) * 1.02, 2.05, mz + Math.sin(a) * 1.02, 0.24, 2.2, 0.72, -a, 0, -0.45), LEAF[k % 3]);
      }
      // 9 anillos de granos multicolores formando el perfil cónico-ovalado de la mazorca
      const KERNEL = ['#f2c230', '#d63838', '#2364b8', '#7a3ea1', '#ea7724', '#22a18f', '#78b833', '#f6efd9'];
      for (let row = 0; row < 9; row++) {
        const t = row / 8;
        const yy = 1.65 + row * 0.52;
        const rad = 0.88 * Math.sin(Math.PI * (0.18 + t * 0.72));
        const nK = row < 7 ? 10 : 7;
        for (let k = 0; k < nK; k++) {
          const a = (k / nK) * TAU + row * 0.32;
          const col = KERNEL[(row * 3 + k * 2) % KERNEL.length];
          b.addGeometry(PRIM.sphere, M(mx + Math.cos(a) * rad, yy, mz + Math.sin(a) * rad, 0.52, 0.48, 0.52), col);
        }
      }
      // remate superior de la mazorca (espiga dorada y verde)
      b.addGeometry(PRIM.cone8, M(mx, 6.45, mz, 0.72, 1.0, 0.72), '#f2c230');
      b.addGeometry(PRIM.cone8, M(mx, 6.85, mz, 0.32, 0.7, 0.32), '#38b06d');
      const [plx, plz] = f(mu, mv - 2.35);
      g.add(h.put(h.sign('MAZORCA DE COLORES', 2.6, 0.68, { bg: '#28854b', fg: '#fff3c4', sub: 'ENDARA CROW' }), plx, 0.72, plz, uz, -ux));
    }

    // =========================================================================
    // 4. FUENTE "LA DANZA DE LOS PECES" (esquina Baquerizo Nazur y Segundo Cueva)
    // =========================================================================
    {
      const fu = 100.5, fv = -15.5;
      const [fx, fz] = f(fu, fv);
      this.post('pm-peces', fx, fz, 7.6);
      b.addGeometry(PRIM.cyl16, M(fx, 0.35, fz, 9.6, 0.7, 9.6), '#e6dfd0');
      b.addGeometry(PRIM.cyl16, M(fx, 0.55, fz, 9.8, 0.25, 9.8), '#1f5fa8');
      b.addGeometry(PRIM.cyl16, M(fx, 0.64, fz, 8.6, 0.08, 8.6), '#4da6d6');
      b.addGeometry(PRIM.cyl8, M(fx, 1.4, fz, 1.15, 1.8, 1.15), '#e9e4d8');
      b.addGeometry(PRIM.cyl8, M(fx, 2.35, fz, 2.5, 0.26, 2.5), '#d98a5b');
      const jet = new Builder();
      jet.addGeometry(PRIM.cone8, M(fx, 3.45, fz, 0.9, 2.1, 0.9), '#d8ecf7');
      const jm = new THREE.Mesh(jet.build(), new THREE.MeshLambertMaterial({ color: '#d8ecf7', transparent: true, opacity: 0.75 }));
      jm.userData.own = true;
      g.add(jm);
      const FISH = ['#2364b8', '#ea7724', '#f2c230', '#d63838', '#22a18f'];
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + 0.3, rr = 2.65, col = FISH[k];
        const px = fx + Math.cos(a) * rr, pz = fz + Math.sin(a) * rr;
        b.addGeometry(PRIM.sphere, M(px, 1.35, pz, 1.35, 0.55, 0.45, -a, 0, 0.55), col);
        b.addGeometry(PRIM.cone4, M(px - Math.cos(a) * 0.7, 0.98, pz - Math.sin(a) * 0.7, 0.45, 0.5, 0.45, -a, 0, -1.0), col);
        b.addGeometry(PRIM.box, M(px, 1.72, pz, 0.45, 0.35, 0.08, -a, 0, 0.45), '#f5eedc');
      }
      gl.addGeometry(PRIM.cyl8, M(fx, 0.75, fz, 2.2, 0.14, 2.2), '#bce8ff');
    }

    // =========================================================================
    // 5. PLAZOLETA DE ESFERAS Y CAMPANA EN PLAZA MAYOR 2
    // =========================================================================
    {
      const eu = -48, ev = 0;
      const [ex, ez] = f(eu, ev);
      this.post('pm-esferas', ex, ez, 4.2);
      b.addGeometry(PRIM.cyl16, M(ex, 0.22, ez, 6.2, 0.28, 6.2), '#dfd8c8');
      b.addGeometry(PRIM.cyl16, M(ex, 0.48, ez, 4.8, 0.26, 4.8), '#c97855');
      // tres esferas coloridas (motivo recurrente de Endara Crow) y arco con campana
      for (const [du, dv, rr, col] of [[-1.1, -0.7, 1.35, '#1f5fa8'], [1.1, -0.6, 1.15, '#d63838'], [0, 1.0, 1.25, '#f2c230']]) {
        const [sx, sz] = f(eu + du, ev + dv);
        b.addGeometry(PRIM.sphere, M(sx, 0.61 + rr * 0.48, sz, rr, rr, rr), col);
      }
      boxUV(b, eu, 0.61, ev - 1.5, 0.22, 3.2, 0.22, '#f4efe2');
      boxUV(b, eu, 0.61, ev + 1.5, 0.22, 3.2, 0.22, '#f4efe2');
      boxUV(b, eu, 3.7, ev, 0.28, 0.28, 3.25, '#f4efe2');
      const [bx, bz] = f(eu, ev);
      b.addGeometry(BELL_SKIRT, M(bx, 2.55, bz, 0.95, 1.05, 0.95), '#d49b2a');
      b.addGeometry(BELL_CROWN, M(bx, 2.55, bz, 0.95, 1.05, 0.95), '#e3ae38');
    }

    // bancas, faroles y carros estacionados en Plaza Mayor 2
    for (let u = -88; u <= 92; u += 12) {
      if (Math.abs(u - 56) < 11 || Math.abs(u - 25) < 6 || Math.abs(u + 48) < 6) continue;
      for (const s of [-1, 1]) {
        const [x, z] = f(u, s * 8.6);
        if (Math.round(u / 12) % 2) bench(b, x, z, ang);
        else {
          b.addGeometry(PRIM.cyl6, M(x, 2.3, z, 0.16, 4.6, 0.16), '#2f3337');
          gl.addGeometry(PRIM.sphere, M(x, 4.7, z, 0.56, 0.56, 0.56), '#fff2c8');
        }
      }
    }
    const PARK_COL = ['#c0392b', '#f4f4f0', '#2c3e50', '#1f5fa8', '#d4ac0d', '#7f8c8d'];
    for (let k = 0, u = -92; u <= -52; u += 9, k++) {
      const [px, pz] = f(u, -18.2);
      parkedCar(b, px, pz, ang + Math.PI / 2, PARK_COL[k % PARK_COL.length]);
    }
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- iglesias: nave, campanario y cruz ----------
  church(ring, o) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    const ob = orientedBox(ring), f = local(ob);
    // fachada: el extremo del eje largo que mira hacia afuera (o el indicado)
    let fs = 1;
    if (o.front) fs = o.front[0] * ob.ux + o.front[1] * ob.uz >= 0 ? 1 : -1;
    const L = ob.L, W = ob.Wd, H = Math.min(13, 6 + W * 0.35);
    // nave con muros y techo a dos aguas
    const nave = [];
    for (const [u, v] of [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]]) nave.push(...f(u, v));
    addPrism(b, h.ccw(nave), 0, H, o.body, o.roof, { windows: false });
    const roofH = W * 0.38;
    // prisma triangular: largo en z local → lo giramos para que el largo vaya en u
    b.addGeometry(ROOF, M(ob.cx, H, ob.cz, W + 0.8, roofH, L + 0.6, -ob.angle + Math.PI / 2), o.roof);
    // ventanales en los muros largos
    for (let u = -L / 2 + 3; u <= L / 2 - 3; u += 3.6) for (const s of [-1, 1]) {
      const [wx, wz] = f(u, s * (W / 2 + 0.06));
      obx(b, wx, 2.2, wz, 1.1, 4.2, 0.12, ob.angle, '#6aa0c8');
    }
    // campanario a un lado de la fachada
    const tw = Math.max(3.2, W * 0.32), th = H + 12;
    const [tx, tz] = f(fs * (L / 2 - tw / 2 + 0.6), -(W / 2 - tw / 2 + 0.6));
    obx(b, tx, 0, tz, tw, th, tw, ob.angle, o.tower);
    // vanos de las campanas
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [vx, vz] = [tx + (du * ob.ux - dv * ob.uz) * (tw / 2 + 0.05), tz + (du * ob.uz + dv * ob.ux) * (tw / 2 + 0.05)];
      obx(b, vx, th - 4.4, vz, du ? 0.12 : tw * 0.5, 2.6, du ? tw * 0.5 : 0.12, ob.angle, '#3d3a36');
    }
    if (o.bells) b.addGeometry(PRIM.cone8, M(tx, th - 3.4, tz, 1.4, 1.5, 1.4), '#b8862b');
    b.addGeometry(PRIM.cone4, M(tx, th + 2.4, tz, tw * 1.25, 4.8, tw * 1.25, -ob.angle + Math.PI / 4), o.roof);
    // cruz
    b.addGeometry(PRIM.box, M(tx, th + 5.6, tz, 0.22, 2.2, 0.22), '#d4ac0d');
    b.addGeometry(PRIM.box, M(tx, th + 6, tz, 1.2, 0.22, 0.22, -ob.angle + Math.PI / 2), '#d4ac0d');
    // fachada: portada, rosetón y frontón con cruz
    const [px, pz] = f(fs * (L / 2 + 0.08), 0);
    obx(b, px, 0, pz, 0.2, 4.6, 3.2, ob.angle, '#6b4a2f');
    b.addGeometry(PRIM.cyl12, M(px + ob.ux * fs * 0.05, H - 2.4, pz + ob.uz * fs * 0.05, 2.4, 0.15, 2.4, -ob.angle, 0, Math.PI / 2), '#4d79a8');
    const [cx2, cz2] = f(fs * (L / 2 + 0.1), 0);
    b.addGeometry(PRIM.box, M(cx2, H + roofH + 0.9, cz2, 0.18, 1.8, 0.18), '#d4ac0d');
    b.addGeometry(PRIM.box, M(cx2, H + roofH + 1.2, cz2, 0.18, 0.18, 1, -ob.angle), '#d4ac0d');
    // atrio con gradas
    const [ax, az] = f(fs * (L / 2 + 3), 0);
    obx(b, ax, 0, az, 5, 0.3, W * 0.9, ob.angle, '#e2ddd1');
    obx(b, ax + ob.ux * fs * 0.8, 0.3, az + ob.uz * fs * 0.8, 3.4, 0.3, W * 0.7, ob.angle, '#e2ddd1');
    // luz en el campanario para la noche
    gl.addGeometry(PRIM.box, M(tx, th - 3.5, tz, tw * 0.55, 2, tw * 0.55, -ob.angle), '#ffe2a0');
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- Mercado Municipal de Sauces 9 ----------
  market(ring0) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    const ring = h.ccw(ring0), ob = orientedBox(ring), f = local(ob);
    const L = ob.L * 0.82, W = Math.min(ob.Wd * 0.7, 40);
    const [cx, cz] = f(0, 0);
    const hall = [];
    for (const [u, v] of [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]]) hall.push(cx + u * ob.ux - v * ob.uz, cz + u * ob.uz + v * ob.ux);
    const hr = h.ccw(hall);
    this.solidOnce('mercado', hr);
    addPrism(b, hr, 0, 4.2, '#f0e6c8', '#c9c5bb', { windows: false });
    // zócalo verde y portones
    addPrism(b, hr, 0, 1.1, '#3f8a5a', '#3f8a5a', { windows: false });
    for (let u = -L / 2 + 6; u <= L / 2 - 6; u += 12) for (const s of [-1, 1]) {
      const [x, z] = f(u, s * (W / 2 + 0.06));
      obx(b, x, 0, z, 3.6, 3.3, 0.14, ob.angle, '#3d3a36');
    }
    // bóveda de lámina (medio cilindro a lo largo) con lucernario
    b.addGeometry(VAULT, M(cx, 4.2, cz, L + 1.2, W * 0.6, W + 1.2, -ob.angle), '#b9c2c9');
    obx(b, cx, 4.0 + W * 0.3, cz, L + 1.2, 0.5, 2.2, ob.angle, '#e6eef2');
    // tímpanos en los extremos
    for (const s of [-1, 1]) {
      const [x, z] = f(s * (L / 2 + 0.6), 0);
      b.addGeometry(TYMPAN, M(x, 4.2, z, 0.3, W * 0.6, W + 1.2, -ob.angle), '#f0e6c8');
      g.add(h.put(h.sign('MERCADO MUNICIPAL', 18, 2.4, { bg: '#3f8a5a', sub: 'SAUCES 9' }), ...[x + ob.ux * s * 0.5, 5.8, z + ob.uz * s * 0.5], ob.ux * s, ob.uz * s));
    }
    // puestos con sombrillas y cajas de frutas en la vereda del lado largo
    const R = rng(9), FR = ['#e84a2c', '#f2b632', '#3bb273', '#f78154', '#7a3b8f', '#e9d34a'];
    const UMB = ['#d1495b', '#00798c', '#edae49', '#30638e', '#f4f4f0'];
    for (const s of [-1, 1]) for (let u = -L / 2 + 4; u <= L / 2 - 4; u += 7) {
      if (R() < 0.35) continue;
      const [x, z] = f(u + (R() - 0.5) * 2, s * (W / 2 + 4.2));
      if (this.north.world.blocked(x, z, 1.5)) continue;
      obx(b, x, 0, z, 2.4, 0.9, 1.4, ob.angle, '#8a6a4a');
      for (let k = 0; k < 3; k++) obx(b, x + ob.ux * (k - 1) * 0.75, 0.9, z + ob.uz * (k - 1) * 0.75, 0.6, 0.3, 1, ob.angle, FR[Math.floor(R() * FR.length)]);
      b.addGeometry(PRIM.cyl6, M(x, 1.3, z, 0.08, 2.6, 0.08), '#555');
      b.addGeometry(PRIM.cone8, M(x, 2.75, z, 3.4, 0.7, 3.4), UMB[Math.floor(R() * UMB.length)]);
    }
    gl.addGeometry(PRIM.box, M(cx, 4.0 + W * 0.3 + 0.3, cz, L * 0.9, 0.1, 1.4, -ob.angle), '#fff3d6');
    g.add(this.mesh(b));
    g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- Monumento a los Héroes del Cenepa ----------
  cenepa(x, z, rIn) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    // isla de césped con borde y un anillo de gradas
    b.addGeometry(PRIM.cyl16, M(x, 0.12, z, rIn * 2, 0.24, rIn * 2), '#d8d2c4');
    b.addGeometry(PRIM.cyl16, M(x, 0.2, z, rIn * 2 - 1.2, 0.22, rIn * 2 - 1.2), '#6fa957');
    const base = Math.min(rIn * 1.1, 10);
    this.post('cenepa', x, z, base * 0.8);
    b.addGeometry(PRIM.cyl16, M(x, 0.45, z, base, 0.5, base), '#cfc8b8');
    b.addGeometry(PRIM.cyl16, M(x, 0.9, z, base * 0.75, 0.5, base * 0.75), '#d8d2c4');
    // estela alta: tres hojas de hormigón que se juntan arriba, con una franja tricolor
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU;
      b.addGeometry(PRIM.box, M(x + Math.cos(a) * 0.9, 9, z + Math.sin(a) * 0.9, 0.7, 16, 2.2, -a, 0, 0.06 * (k % 2 ? 1 : -1)), '#ece8de');
    }
    const COLS = [['#f2c81e', 1.4], ['#1f4fa0', 0.7], ['#d0342c', 0.7]];
    let y = 12.5;
    for (const [c, hh] of COLS) { b.addGeometry(PRIM.cyl12, M(x, y + hh / 2, z, 2.6, hh, 2.6), c); y += hh; }
    b.addGeometry(PRIM.cone8, M(x, 18.2, z, 1.6, 2.4, 1.6), '#ece8de');
    // soldados de bronce alrededor (figuras simples, originales)
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + Math.PI / 3, r = base * 0.32;
      const sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
      figure(b, sx, 1.15, sz, a, 1.25, '#5f6b3a', '#6b4c2a', '#4b5530');
      // fusil al hombro
      b.addGeometry(PRIM.box, M(sx - Math.sin(a) * 0.35, 3.1, sz + Math.cos(a) * 0.35, 0.1, 1.5, 0.1, -a, 0, 0.4), '#3a3226');
    }
    // asta con la bandera
    const fx = x + rIn * 0.6, fz = z;
    b.addGeometry(PRIM.cyl6, M(fx, 6, fz, 0.16, 12, 0.16), '#d8d8d2');
    const flag = new Builder();
    for (const [c, yy, hh] of [['#f2c81e', 11.1, 0.9], ['#1f4fa0', 10.42, 0.45], ['#d0342c', 9.97, 0.45]]) flag.addGeometry(PRIM.box, M(fx + 1.3, yy, fz, 2.6, hh, 0.05), c);
    g.add(this.north.mesh(flag));
    // placa
    b.addGeometry(PRIM.box, M(x, 1.5, z + base * 0.4, 2.4, 1.2, 0.3), '#6b4c2a');
    g.add(this.h.put(this.h.sign('HÉROES DEL CENEPA', 2.3, 0.6, { bg: '#6b4c2a', fg: '#f2d27a', sub: '1995' }), x, 1.6, z + base * 0.4 + 0.17, 0, 1));
    // reflectores para la noche
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; gl.addGeometry(PRIM.box, M(x + Math.cos(a) * base * 0.45, 1.25, z + Math.sin(a) * base * 0.45, 0.6, 0.3, 0.6), '#fff2c8'); }
    gl.addGeometry(PRIM.cyl12, M(x, 13.5, z, 2.7, 2.6, 2.7), '#ffe9b0');
    g.add(this.mesh(b));
    const glm = new THREE.Mesh(gl.build(), glowMat);
    g.add(glm);
    return g;
  }

  // ---------- bosque urbano nativo (redondel Antonio Parra Velasco) ----------
  forest(x, z, rIn) {
    const g = new THREE.Group(), b = new Builder(), gr = new Builder();
    gr.addGeometry(PRIM.cyl16, M(x, 0.12, z, rIn * 2, 0.24, rIn * 2), '#d8d2c4');
    gr.addGeometry(PRIM.cyl16, M(x, 0.2, z, rIn * 2 - 1, 0.22, rIn * 2 - 1), '#5e8f45');
    // sendero en anillo y dos entradas
    const pr = rIn * 0.55;
    for (let k = 0; k < 28; k++) {
      const a0 = (k / 28) * TAU, a1 = ((k + 1) / 28) * TAU, L = 2 * pr * Math.sin(Math.PI / 28) + 0.2;
      const am = (a0 + a1) / 2;
      gr.addGeometry(PRIM.box, M(x + Math.cos(am) * pr, 0.33, z + Math.sin(am) * pr, L, 0.04, 1.6, -am + Math.PI / 2), '#c9b48c');
    }
    for (const a of [0.3, 0.3 + Math.PI]) gr.addGeometry(PRIM.box, M(x + Math.cos(a) * (pr + rIn) / 2, 0.33, z + Math.sin(a) * (pr + rIn) / 2, rIn - pr, 0.04, 1.6, -a), '#c9b48c');
    // árboles: guayacanes en el borde (florecen amarillo), ceibos y algarrobos adentro
    const R = rng(1995);
    const placed = [];
    const n = Math.min(90, Math.floor((Math.PI * rIn * rIn) / 22));
    for (let k = 0, tries = 0; k < n && tries < n * 30; tries++) {
      const a = R() * TAU, rr = Math.sqrt(R()) * (rIn - 2.2);
      if (Math.abs(rr - pr) < 1.6) continue;
      const tx = x + Math.cos(a) * rr, tz = z + Math.sin(a) * rr;
      if (placed.some(([px, pz]) => Math.hypot(px - tx, pz - tz) < 3.2)) continue;
      placed.push([tx, tz]);
      const s = 0.75 + R() * 0.5, edge = rr > rIn * 0.72, q = R();
      if (edge && q < 0.6) guayacan(b, tx, tz, s);
      else if (q < 0.25) ceibo(b, tx, tz, s * 1.1);
      else if (q < 0.55) algarrobo(b, tx, tz, s);
      else if (q < 0.8) laurel(b, tx, tz, s);
      else arbusto(b, tx, tz, s * 1.3);
      k++;
    }
    // bancas en el sendero y un letrero de madera
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.8; bench(b, x + Math.cos(a) * (pr + 1.6), z + Math.sin(a) * (pr + 1.6), a + Math.PI / 2); }
    const sa = 0.3, sx = x + Math.cos(sa) * (rIn - 1.2), sz = z + Math.sin(sa) * (rIn - 1.2);
    for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(sx - Math.sin(sa) * s * 1.4, 0.9, sz + Math.cos(sa) * s * 1.4, 0.18, 1.8, 0.18), '#6b4a2f');
    g.add(this.h.put(this.h.sign('BOSQUE URBANO NATIVO', 3.2, 0.9, { bg: '#5b3f26', fg: '#f4e7c8', sub: 'Guayacán · Ceibo · Algarrobo' }), sx + Math.cos(sa) * 0.1, 1.6, sz + Math.sin(sa) * 0.1, Math.cos(sa), Math.sin(sa)));
    g.add(this.north.mesh(gr, undefined, false));
    g.add(this.mesh(b));
    return g;
  }

  // ---------- cartel verde sobre la calzada al entrar a un puente ----------
  bridgeSign(x, z, ux, uz, w, name, sub) {
    const g = new THREE.Group(), b = new Builder();
    const nx = -uz, nz = ux, half = w / 2 + 1.2, H = 6.6;
    for (const s of [-1, 1]) b.addGeometry(PRIM.cyl8, M(x + nx * s * half, H / 2, z + nz * s * half, 0.45, H, 0.45), '#8d949a');
    b.addGeometry(PRIM.box, M(x, H, z, w + 2.8, 0.4, 0.4, Math.atan2(-nz, nx)), '#8d949a');
    g.add(this.mesh(b));
    // el cartel mira a los carros que llegan (hacia atrás de la calzada)
    g.add(this.h.put(this.h.sign(name.toUpperCase(), Math.min(w + 1, 14), 2.4, { bg: '#1e6b3a', sub }), x - ux * 0.25, H + 1.4, z - uz * 0.25, -ux, -uz));
    return g;
  }
}

function pointIn(x, z, p) {
  let inside = false;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
