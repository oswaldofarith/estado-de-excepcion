// La Garzota, la avenida de las Américas, Kennedy y Urdesa (arte original, formas simplificadas):
// el templo budista, los edificios De Plata, De Bronce y el azul de la CNEL, el monumento a
// Roldós, las manos de la Fraternidad Guayaquileña, el centro comercial El Terminal, el Sky
// Building, el Centro de Convenciones, el Cuartel Modelo, los hospitales Omni, Clínica Kennedy
// Alborada y Clínica Kennedy, el Parque Japonés, el Hilton Colón, el World Trade Center, el
// Gobierno Zonal, Guayarte, la Plaza Triángulo y su parque, La Redonda y el portón de Las Lomas.
// Como en north.js, cada lugar se arma al acercarse y se libera al alejarse.
// Los contornos vienen de OpenStreetMap (data/places.json → north3).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';

const TAU = Math.PI * 2;
// techo de cuatro aguas: tronco de pirámide de base 1 × 1 (se escala a lo largo y ancho)
const HIP = new THREE.CylinderGeometry(0.36, 0.7071, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
// bóveda cerrada con el eje a lo largo de x
const VAULT = new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
const ID = new THREE.Matrix4();
// punto (x, z) con altura y → x, y, z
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
function ringCentroid(p) {
  let x = 0, z = 0; const n = p.length / 2;
  for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; }
  return [x / n, z / n];
}
function pointIn(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// anillo encogido hacia su centro
function shrink(p, k) {
  const [cx, cz] = ringCentroid(p), o = [];
  for (let i = 0; i < p.length; i += 2) o.push(cx + (p[i] - cx) * k, cz + (p[i + 1] - cz) * k);
  return o;
}
// caja con base en y, girada a
function obx(b, x, y, z, L, H, W, a, col) { b.addGeometry(PRIM.box, M(x, y + H / 2, z, L, H, W, -a), col); }
// techo en abanico: del borde del anillo a un vértice sobre el centro
function fanRoof(b, p, y0, h, col) {
  const [cx, cz] = ringCentroid(p), t = [];
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    t.push(p[i], y0, p[i + 1], cx, y0 + h, cz, p[j], y0, p[j + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3));
  g.computeVertexNormals();
  // las caras deben mirar hacia arriba sea cual sea el sentido del anillo
  const n = g.getAttribute('normal');
  if (n.count && n.getY(0) < 0) { for (let i = 0; i < t.length; i += 9) { for (let k = 0; k < 3; k++) { const s = t[i + k]; t[i + k] = t[i + 6 + k]; t[i + 6 + k] = s; } } g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals(); }
  b.addGeometry(g, ID, col);
  g.dispose();
}
// marco de un edificio: u a lo largo de la fachada, v hacia la calle (v = D/2 es la fachada)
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
  return { cx, cz, L: Lf, D, nx, nz, tx, tz, a, F, rect };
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
function tree(b, x, z, s, leaf = '#4f8a3f') {
  b.addGeometry(PRIM.cyl6, M(x, 1.5 * s, z, 0.35 * s, 3 * s, 0.35 * s), '#6b5641');
  b.addGeometry(PRIM.ico, M(x, 4 * s, z, 3.4 * s, 2.8 * s, 3.4 * s, x), leaf);
}
function palm(b, x, z, s = 1) {
  b.addGeometry(PRIM.cyl6, M(x, 4 * s, z, 0.4 * s, 8 * s, 0.4 * s), '#8a7a62');
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; b.addGeometry(PRIM.box, M(x + Math.cos(a) * 1.6 * s, 7.8 * s, z + Math.sin(a) * 1.6 * s, 3.4 * s, 0.15, 0.8 * s, -a, 0, -0.35), '#4c8a3c'); }
}
function bench(b, x, z, a) {
  obx(b, x, 0.42, z, 1.8, 0.1, 0.5, a, '#8a6a4a');
  obx(b, x, 0, z, 1.6, 0.42, 0.4, a, '#6b6f73');
}
function parkedCar(b, x, z, a, col) {
  obx(b, x, 0.25, z, 4.3, 0.75, 1.8, a, col);
  obx(b, x - Math.cos(a) * 0.3, 1.0, z - Math.sin(a) * 0.3, 2.3, 0.55, 1.6, a, '#2b3640');
}
function ambulance(b, x, z, a) {
  obx(b, x, 0.3, z, 5.6, 2.2, 2.1, a, '#f4f4f0');
  obx(b, x + Math.cos(a) * 1.2, 1.4, z + Math.sin(a) * 1.2, 2.6, 0.35, 2.14, a, '#d0342c');
  obx(b, x - Math.cos(a) * 2.2, 2.5, z - Math.sin(a) * 2.2, 0.5, 0.2, 1.2, a, '#2f6db5');
}
function patrol(b, x, z, a) {
  obx(b, x, 0.25, z, 4.5, 0.8, 1.85, a, '#f4f4f0');
  obx(b, x, 0.55, z, 4.52, 0.22, 1.87, a, '#2f6b3a');
  obx(b, x - Math.cos(a) * 0.3, 1.05, z - Math.sin(a) * 0.3, 2.3, 0.55, 1.65, a, '#2b3640');
  obx(b, x - Math.cos(a) * 0.3, 1.6, z - Math.sin(a) * 0.3, 0.4, 0.15, 1.2, a, '#2f6db5');
}
// bandera del Ecuador (o de Guayaquil) en su asta: la tela mira hacia (nx, nz)
function flag(b, x, z, h, nx, nz, kind = 'ec') {
  b.addGeometry(PRIM.cyl6, M(x, h / 2, z, 0.18, h, 0.18), '#d9dcdf');
  const tx = -nz, tz = nx, a = Math.atan2(tz, tx), w = 3.6;
  const cx = x + tx * (w / 2 + 0.15), cz = z + tz * (w / 2 + 0.15);
  const bands = kind === 'ec'
    ? [['#f7d117', 1.2], ['#1f4fa0', 0.6], ['#d0342c', 0.6]]
    : [['#5bb5e6', 0.48], ['#ffffff', 0.48], ['#5bb5e6', 0.48], ['#ffffff', 0.48], ['#5bb5e6', 0.48]];
  let y = h - 0.2;
  for (const [c, t] of bands) { obx(b, cx, y - t, cz, w, t, 0.06, a, c); y -= t; }
}
// letrero en dos caras (adelante y atrás)
function twoSided(g, h, text, w, ht, opts, x, y, z, nx, nz, off = 0.1) {
  g.add(h.put(h.sign(text, w, ht, opts), x + nx * off, y, z + nz * off, nx, nz));
  g.add(h.put(h.sign(text, w, ht, opts), x - nx * off, y, z - nz * off, -nx, -nz));
}

export class Kennedy {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, N = (north.places && north.places.north3) || {};
    this.N = N; this.w = w;
    const FR = N.front || {};
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // los edificios del mapa que reemplazan estos modelos
    for (const [x, z] of N.hide || []) w.exclusions.push({ x, z, r: 3 });
    const at = (fr, d) => { const [x, z] = fr.F(0, fr.D / 2 + d); return [x - 0, z - 0]; };
    this.fr = {};
    const F = (k) => (N[k] ? (this.fr[k] = frame(N[k], FR[k])) : null);

    // ---------- La Garzota ----------
    if (F('templo')) {
      const f = this.fr.templo;
      this.solidOnce('templo-salon', f.rect(-f.L * 0.36, f.L * 0.36, -f.D * 0.42, f.D * 0.12));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      info('templo', 'Templo budista Yuan Heng', 'El templo chino de La Garzota: pagoda de cinco pisos, techos rojos de puntas levantadas y su arco de entrada.', f.cx, f.cz, 60, { short: 'Templo chino' });
      north.site('templo', f.cx, f.cz, 40, () => this.templo());
      lm.pos.templo = lm.pos.templochino = at(f, 22);
    }
    if (F('plata')) {
      const f = this.fr.plata;
      this.solidOnce('plata', f.rect(-f.L / 2 + 2, f.L / 2 - 2, -f.D / 2 + 2, f.D / 2 - 2));
      info('plata', 'Edificio De Plata', 'Uno de los edificios de oficinas de La Garzota, de vidrio plateado, en la Av. Guillermo Pareja.', f.cx, f.cz, 45, { short: 'De Plata' });
      north.site('plata', f.cx, f.cz, 35, () => this.plata());
      lm.pos.plata = lm.pos.edificioplata = at(f, 18);
    }
    if (F('electrica')) {
      const f = this.fr.electrica, half = f.L / 2;
      // la manzana se reparte entre el edificio azul de la CNEL y el De Bronce
      this.cnelU = [-half + 2, -2], this.bronceU = [2, half - 2];
      this.solidOnce('cnel', f.rect(this.cnelU[0], this.cnelU[1], -f.D / 2 + 3, f.D / 2 - 3));
      this.solidOnce('bronce', f.rect(this.bronceU[0], this.bronceU[1], -f.D / 2 + 6, f.D / 2 - 6));
      const [ax, az] = f.F(-half / 2, 0), [bx, bz] = f.F(half / 2, 0);
      info('cnel', 'Edificio azul de CNEL EP', 'El edificio de vidrio azul de la empresa eléctrica (CNEL EP) en La Garzota.', ax, az, 35, { short: 'CNEL EP' });
      info('bronce', 'Edificio De Bronce', 'El edificio de vidrios color bronce, junto al edificio azul de la CNEL.', bx, bz, 30, { short: 'De Bronce' });
      north.site('electrica', f.cx, f.cz, 40, () => this.electrica());
      const [px, pz] = f.F(-half / 2, f.D / 2 + 18), [qx, qz] = f.F(half / 2, f.D / 2 + 18);
      lm.pos.cnel = [px, pz]; lm.pos.bronce = [qx, qz];
    }
    if (N.roldos) {
      const R = N.roldos, rIn = Math.max(6, R.r - 9);
      w.exclusions.push({ x: R.x, z: R.z, r: rIn });
      w.treeClear.push({ x: R.x, z: R.z, r: rIn });
      this.post('roldos', R.x, R.z, 9);
      info('roldos', 'Monumento a Jaime Roldós Aguilera', 'En el redondel de La Garzota: homenaje al presidente Jaime Roldós y a Martha Bucaram de Roldós.', R.x, R.z, 50, { short: 'Roldós' });
      north.site('roldos', R.x, R.z, rIn, () => this.roldos(R.x, R.z, rIn));
      lm.pos.roldos = [R.x - R.r - 22, R.z - 18];
    }

    // ---------- avenida de las Américas ----------
    if (N.manos) {
      const m = N.manos;
      this.post('manos', m.x, m.z, 8);
      w.treeClear.push({ x: m.x, z: m.z, r: 7 });
      info('manos', 'Monumento de las manos', 'Dos manos de aluminio de 12 metros entrelazadas en la Av. de las Américas: la Fraternidad Guayaquileña.', m.x, m.z, 40, { short: 'Las manos' });
      north.site('manos', m.x, m.z, 10, () => this.manos(m));
      lm.pos.manos = [m.x + m.f[0] * 26 - m.f[1] * 8, m.z + m.f[1] * 26 + m.f[0] * 8];
    }
    if (N.terminal) {
      const [x, z] = ringCentroid(N.terminal);
      for (const [i, r] of (N.terminalBlds || []).entries()) this.solidOnce('term' + i, r);
      info('elterminal', 'Centro comercial El Terminal', 'Bloques de locales junto a la Terminal Terrestre: electrodomésticos, repuestos, ropa y comida.', x, z, 120, { short: 'El Terminal' });
      north.site('elterminal', x, z, 130, () => this.elTerminal());
      const fr = frame(N.terminal, FR.terminal);
      lm.pos.elterminal = at(fr, 20);
    }
    if (F('sky')) {
      const f = this.fr.sky;
      this.solidOnce('sky', f.rect(-f.L / 2 + 2, f.L / 2 - 2, -f.D / 2 + 2, f.D / 2 - 2));
      info('sky', 'Sky Building', 'La torre de vidrio de diez pisos frente a la Av. de las Américas, cerca del aeropuerto.', f.cx, f.cz, 60, { short: 'Sky Building' });
      north.site('sky', f.cx, f.cz, 55, () => this.sky());
      lm.pos.sky = at(f, 20);
    }
    if (F('convenciones')) {
      const f = this.fr.convenciones, H = this.convHall();
      this.solidOnce('conv', f.rect(-H.L / 2, H.L / 2, H.v0, H.v1));
      info('convenciones', 'Centro de Convenciones de Guayaquil', 'El Centro de Convenciones Simón Bolívar: ferias, congresos y conciertos bajo su gran bóveda.', f.cx, f.cz, 120, { short: 'Convenciones', big: true });
      north.site('convenciones', f.cx, f.cz, 140, () => this.convenciones());
      lm.pos.convenciones = at(f, 18);
    }
    if (F('cuartel')) {
      const f = this.fr.cuartel;
      this.cuartelLayout();
      for (const s of this.cuartelWalls) w.addSeg(w.waterSegs, s[0], s[1], s[2], s[3]);
      this.solidOnce('cuartel-hq', this.cuartelHQ.ring);
      info('cuartel', 'Cuartel Modelo', 'El cuartel de la Policía Nacional en Guayaquil, con su muro, su patio de formación y la bandera.', f.cx, f.cz, 140, { short: 'Cuartel Modelo', big: true });
      north.site('cuartel', f.cx, f.cz, 150, () => this.cuartel());
      const G = this.cuartelMain;
      lm.pos.cuartel = lm.pos.cuartelmodelo = [G.x + G.ox * 24, G.z + G.oz * 24];
    }

    // ---------- hospitales ----------
    if (F('omni')) {
      const f = this.fr.omni;
      this.solidOnce('omni', f.rect(-f.L / 2 + 4, f.L / 2 - 4, -f.D / 2 + 4, f.D / 2 - 6));
      info('omni', 'Omni Hospital', 'El hospital de la Av. Abel Romeo Castillo, con su torre blanca y azul y el helipuerto en la azotea.', f.cx, f.cz, 60, { short: 'Omni Hospital' });
      north.site('omni', f.cx, f.cz, 50, () => this.omni());
      lm.pos.omni = lm.pos.omnihospital = at(f, 16);
    }
    if (F('kennedyAlborada')) {
      const f = this.fr.kennedyAlborada;
      for (const s of [-1, 1]) this.solidOnce('cka' + s, f.rect(s < 0 ? -f.L / 2 + 3 : 3, s < 0 ? -3 : f.L / 2 - 3, -f.D / 2 + 3, f.D / 2 - 6));
      info('kennedyalborada', 'Clínica Kennedy Alborada', 'Las dos torres de la clínica en la Alborada, por la Av. Rodolfo Baquerizo Nazur.', f.cx, f.cz, 55, { short: 'Kennedy Alborada' });
      north.site('kennedyalborada', f.cx, f.cz, 45, () => this.kennedyAlborada());
      lm.pos.kennedyalborada = at(f, 16);
    }
    if (N.kennedy) {
      this.solidOnce('ck', N.kennedy);
      if (N.kennedyCE) this.solidOnce('ckce', N.kennedyCE);
      const f = F('kennedy');
      info('clinicakennedy', 'Hospital Clínica Kennedy', 'El hospital de la Nueva Kennedy, junto al Policentro: hospitalización, emergencia y consulta externa.', f.cx, f.cz, 90, { short: 'Clínica Kennedy' });
      north.site('clinicakennedy', f.cx, f.cz, 90, () => this.clinicaKennedy());
      lm.pos.clinicakennedy = at(f, 16);
    }

    // ---------- Kennedy ----------
    if (F('japones')) {
      const f = this.fr.japones;
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.55 });
      this.japLayout();
      const J = this.jap, tx = J.gx, tz = J.gz;
      for (const s of [-1, 1]) this.post('torii' + s, tx + J.gate.tx * 2.6 * s, tz + J.gate.tz * 2.6 * s, 0.8);
      this.post('pagoda', J.pag.x, J.pag.z, 5);
      info('japones', 'Parque Japonés', 'Un jardín japonés en plena Kennedy: puerta torii, estanque con puente rojo, faroles de piedra y cerezos.', f.cx, f.cz, 70, { short: 'Parque Japonés' });
      north.site('japones', f.cx, f.cz, 80, () => this.japones());
      lm.pos.japones = lm.pos.parquejapones = [tx + J.gate.nx * 18, tz + J.gate.nz * 18];
    }
    if (F('hilton')) {
      const f = this.fr.hilton;
      this.solidOnce('hilton', N.hilton);
      info('hilton', 'Hotel Hilton Colón', 'El hotel de la Av. Francisco de Orellana, en la Kennedy Norte, con su entrada techada y piscina.', f.cx, f.cz, 80, { short: 'Hilton Colón' });
      north.site('hilton', f.cx, f.cz, 75, () => this.hilton());
      lm.pos.hilton = at(f, 18);
    }
    if (F('wtc')) {
      const f = this.fr.wtc;
      this.solidOnce('wtc', N.wtc);
      info('wtc', 'World Trade Center Guayaquil', 'Las torres de vidrio oscuro del World Trade Center, en la Av. Francisco de Orellana.', f.cx, f.cz, 80, { short: 'WTC', big: true });
      north.site('wtc', f.cx, f.cz, 80, () => this.wtc());
      lm.pos.wtc = at(f, 18);
    }
    if (F('zonal')) {
      const f = this.fr.zonal;
      this.solidOnce('zonal', N.zonal);
      info('gobiernozonal', 'Gobierno Zonal de Guayaquil', 'El antiguo Ministerio del Litoral, hoy Gobierno Zonal, en la Kennedy Norte.', f.cx, f.cz, 45, { short: 'Gob. Zonal' });
      north.site('gobiernozonal', f.cx, f.cz, 40, () => this.zonal());
      lm.pos.gobiernozonal = lm.pos.ministerio = at(f, 18);
    }

    // ---------- Urdesa ----------
    if (F('guayarte')) {
      const f = this.fr.guayarte;
      this.guayLayout();
      for (const [i, c] of this.guayBoxes.entries()) this.solidOnce('guay' + i, c.ring);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.55 });
      info('guayarte', 'Plaza Guayarte', 'La plaza gastronómica de Urdesa hecha con contenedores de colores, junto al puente.', f.cx, f.cz, 55, { short: 'Guayarte' });
      north.site('guayarte', f.cx, f.cz, 50, () => this.guayarte());
      lm.pos.guayarte = at(f, 14);
    }
    if (F('triangulo')) {
      const f = this.fr.triangulo;
      this.triRing = h.ccw(shrink(N.triangulo, 0.78));
      this.solidOnce('triangulo', this.triRing);
      info('triangulo', 'Plaza Triángulo', 'El centro comercial de Urdesa en la Víctor Emilio Estrada, famoso por sus bares y restaurantes.', f.cx, f.cz, 60, { short: 'Plaza Triángulo' });
      north.site('triangulo', f.cx, f.cz, 65, () => this.triangulo());
      lm.pos.triangulo = lm.pos.plazatriangulo = at(f, 14);
    }
    if (F('parqueTriangular')) {
      const f = this.fr.parqueTriangular;
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      info('parquetriangular', 'Parque triangular', 'Una placita con árboles y bancas en Urdesa Central.', f.cx, f.cz, 25, { short: 'Parque' });
      north.site('parquetriangular', f.cx, f.cz, 20, () => this.parqueTriangular());
      lm.pos.parquetriangular = at(f, 10);
    }
    if (F('redonda')) {
      const f = this.fr.redonda;
      this.solidOnce('redonda', N.redonda);
      info('redonda', 'Iglesia La Redonda', 'La parroquia San Antonio María Claret de Urdesa, la iglesia redonda de la calle Todos los Santos.', f.cx, f.cz, 50, { short: 'La Redonda' });
      north.site('redonda', f.cx, f.cz, 40, () => this.redonda());
      lm.pos.redonda = lm.pos.rotonda = at(f, 16);
    }
    if (N.porton) {
      const P = N.porton, y = heightAt(P.x, P.z), px = -P.uz, pz = P.ux, d = P.w / 2 + 1.8;
      for (const s of [-1, 1]) this.post('porton' + s, P.x + px * d * s, P.z + pz * d * s, 2.4);
      const gx = P.x + px * (d + 4.5) - P.ux * 3, gz = P.z + pz * (d + 4.5) - P.uz * 3;
      this.post('porton-caseta', gx, gz, 3.4);
      this.portonY = y;
      info('porton', 'El Portón de Las Lomas', 'La entrada de la urbanización en las lomas de Urdesa, con su arco y su garita.', P.x, P.z, 35, { short: 'El Portón' });
      north.site('porton', P.x, P.z, 15, () => this.porton(P));
      lm.pos.porton = [P.x - P.ux * 24, P.z - P.uz * 24];
    }
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || this.w.mat.build : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  post(key, x, z, d) { const r = d / 2; this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]); }
  // grupo con sus tres capas: concreto, vidrio con ventanas y lo que brilla de noche
  pack(g, b, bw, gl) {
    if (b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  // bloque rectangular del marco f entre u0..u1 y v0..v1
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }
  // techo de cuatro aguas con aleros y puntas levantadas (estilo chino)
  chineseRoof(b, gl, f, u, v, L, W, y, hgt, col) {
    const [x, z] = f.F(u, v);
    b.addGeometry(PRIM.box, M(x, y + 0.2, z, L + 2.4, 0.4, W + 2.4, -f.a), '#7d1f14');
    b.addGeometry(HIP, M(x, y + 0.4, z, L + 2.2, hgt, W + 2.2, -f.a), col);
    b.addGeometry(PRIM.box, M(x, y + 0.4 + hgt, z, L * 0.5, 0.5, 0.7, -f.a), '#d6a531');
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [cx, cz] = f.F(u + su * (L / 2 + 1.5), v + sv * (W / 2 + 1.5));
      const ox = f.tx * su + f.nx * sv, oz = f.tz * su + f.nz * sv;
      b.addGeometry(PRIM.cone8, M(cx + ox * 0.3, y + 0.75, cz + oz * 0.3, 0.45, 1.6, 0.45, 0, Math.atan2(oz, 1) * 0.5, -Math.atan2(ox, 1) * 0.5), '#d6a531');
      if (gl) gl.addGeometry(PRIM.sphere, M(cx, y - 0.9, cz, 0.6, 0.8, 0.6), '#ff5b3a');
    }
  }

  // ---------- Templo budista Yuan Heng ----------
  templo() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), f = this.fr.templo, h = this.h;
    const L = f.L, D = f.D, RED = '#c0281c', ROOF = '#a8321f', WALL = '#f0d9a8';
    // plataforma de piedra con escalinata hacia la calle
    const p = this.block(b, f, -L / 2 + 1, L / 2 - 1, -D / 2 + 1, D / 2 - 1, 0, 0.9, '#b8b2a6', '#cfc8ba', false);
    for (let k = 0; k < 3; k++) { const [sx, sz] = f.F(0, D / 2 - 1 + 0.5 + k * 0.55); obx(b, sx, 0, sz, 10, 0.9 - k * 0.3, 0.6, f.a, '#c8c1b3'); }
    // patio de adelante con un incensario de bronce
    const [ix, iz] = f.F(0, D * 0.3);
    b.addGeometry(PRIM.cyl8, M(ix, 1.5, iz, 1.6, 1.2, 1.6), '#8a6a2e');
    b.addGeometry(PRIM.cyl8, M(ix, 0.9 + 0.3, iz, 0.6, 0.6, 0.6), '#6e5224');
    b.addGeometry(HIP, M(ix, 2.1, iz, 1.6, 0.8, 1.6, -f.a), '#6e5224');
    // salón principal: muros crema, columnas rojas y techo de doble alero
    const hu = L * 0.36, v0 = -D * 0.42, v1 = D * 0.12;
    this.block(b, f, -hu, hu, v0, v1, 0.9, 8.5, WALL, '#8a2a1c', false);
    for (let u = -hu + 1; u <= hu - 0.9; u += (2 * hu - 2) / 7) { const [cx, cz] = f.F(u, v1 + 1.6); b.addGeometry(PRIM.cyl8, M(cx, 4.7, cz, 0.7, 7.6, 0.7), RED); }
    const [dx, dz] = f.F(0, v1 + 0.08);
    obx(b, dx, 0.9, dz, 5.4, 5.6, 0.2, f.a, '#d6a531');
    obx(b, dx, 0.9, dz, 0.1, 5.6, 0.24, f.a, '#8a6a2e');
    this.chineseRoof(b, gl, f, 0, (v0 + v1) / 2 + 0.8, 2 * hu, v1 - v0 + 1.6, 8.5, 3.6, ROOF);
    this.chineseRoof(b, null, f, 0, (v0 + v1) / 2 + 0.8, 2 * hu * 0.62, (v1 - v0) * 0.5, 13, 3, ROOF);
    const [mx, mz] = f.F(0, (v0 + v1) / 2 + 0.8);
    this.block(b, f, -hu * 0.62, hu * 0.62, (v0 + v1) / 2 + 0.8 - (v1 - v0) * 0.25, (v0 + v1) / 2 + 0.8 + (v1 - v0) * 0.25, 12.1, 13, RED, RED, false);
    // pagoda de cinco pisos detrás del salón
    const pv = v0 + 2, base = Math.min(15, D * 0.4);
    let y = 8.5;
    for (let k = 0; k < 5; k++) {
      const s = base * (1 - k * 0.14), hh = k ? 3.4 : 4.6;
      const r = this.block(b, f, -s / 2, s / 2, pv - s / 2, pv + s / 2, y, y + hh, k % 2 ? RED : WALL, '#8a2a1c', false);
      // ventanas que brillan
      const [wx, wz] = f.F(0, pv + s / 2 + 0.06);
      obx(gl, wx, y + hh * 0.35, wz, s * 0.4, hh * 0.35, 0.1, f.a, '#ffcf7a');
      y += hh;
      this.chineseRoof(b, gl, f, 0, pv, s, s, y, 1.8, ROOF);
      y += 1.4;
    }
    const [tx, tz] = f.F(0, pv);
    b.addGeometry(PRIM.cyl8, M(tx, y + 1.6, tz, 0.5, 3.2, 0.5), '#d6a531');
    for (let k = 0; k < 4; k++) b.addGeometry(PRIM.sphere, M(tx, y + 0.8 + k * 0.85, tz, 1.1 - k * 0.2, 0.4, 1.1 - k * 0.2), '#d6a531');
    // arco de entrada (pailou) con puertas doradas
    const av = D / 2 - 2.2;
    for (const s of [-1, 1]) {
      const [px, pz] = f.F(s * 2.6, av);
      b.addGeometry(PRIM.cyl8, M(px, 3.6, pz, 0.8, 7.2, 0.8), RED);
      b.addGeometry(PRIM.box, M(px, 0.9, pz, 1.4, 0.8, 1.4, -f.a), '#9e978a');
      // leones guardianes
      const [lx, lz] = f.F(s * 5.2, av + 0.8);
      b.addGeometry(PRIM.box, M(lx, 1.4, lz, 1.2, 1, 1.2, -f.a), '#b8b2a6');
      b.addGeometry(PRIM.box, M(lx, 2.4, lz, 0.9, 1.4, 1.6, -f.a), '#d4cfc4');
      b.addGeometry(PRIM.sphere, M(...[lx + f.nx * 0.4, 3.4, lz + f.nz * 0.4], 1.1, 1, 1.1), '#d4cfc4');
      const [gx, gz] = f.F(s * 1.25, av);
      obx(b, gx, 0.9, gz, 2.4, 4.6, 0.15, f.a, '#d6a531');
    }
    const [ax, az] = f.F(0, av);
    obx(b, ax, 7.2, az, 7.6, 0.6, 1, f.a, RED);
    obx(b, ax, 5.8, az, 6.2, 0.5, 0.8, f.a, '#1f5f4a');
    b.addGeometry(HIP, M(ax, 7.8, az, 9, 1.4, 2, -f.a), ROOF);
    for (const s of [-1, 1]) { const [lx, lz] = f.F(s * 3.8, av + 0.6); gl.addGeometry(PRIM.sphere, M(lx, 6.2, lz, 0.7, 0.9, 0.7), '#ff4a2e'); }
    g.add(h.put(h.sign('TEMPLO BUDISTA', 5.6, 1, { bg: '#1f5f4a', fg: '#f5d77a' }), ...[ax + f.nx * 0.45, 6.05, az + f.nz * 0.45], f.nx, f.nz));
    g.add(h.put(h.sign('TIERRA SAGRADA BAJO EL CIELO', 5.6, 1, { bg: '#1f5f4a', fg: '#f5d77a' }), ...[ax - f.nx * 0.45, 6.05, az - f.nz * 0.45], -f.nx, -f.nz));
    return this.pack(g, b, null, gl);
  }

  // ---------- Edificio De Plata ----------
  plata() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.plata, h = this.h;
    const L = f.L, D = f.D;
    this.block(bw, f, -L / 2 + 2, L / 2 - 2, -D / 2 + 2, D / 2 - 2, 0, 15, '#c4ccd3', '#9aa1a8');
    this.block(b, f, -L / 2 + 1.6, L / 2 - 1.6, -D / 2 + 1.6, D / 2 - 1.6, 15, 16.2, '#e3e7ea', '#a8afb5', false);
    for (const y of [5, 10]) this.block(b, f, -L / 2 + 1.8, L / 2 - 1.8, -D / 2 + 1.8, D / 2 - 1.8, y - 0.25, y + 0.25, '#e8ebee', '#a8afb5', false);
    // entrada techada
    const [ex, ez] = f.F(0, D / 2 + 1.5);
    obx(b, ex, 3.6, ez, 12, 0.4, 5, f.a, '#e3e7ea');
    for (const s of [-1, 1]) { const [cx, cz] = f.F(s * 5.6, D / 2 + 3.6); b.addGeometry(PRIM.cyl8, M(cx, 1.8, cz, 0.5, 3.6, 0.5), '#d0d5d9'); }
    const [lx, lz] = f.F(0, D / 2 - 1.9);
    obx(gl, lx, 0.3, lz, 10, 3, 0.1, f.a, '#fff1d0');
    const [sx, sz] = f.F(0, D / 2 - 1.85);
    g.add(h.put(h.sign('EDIFICIO DE PLATA', 16, 2, { bg: '#7d868e', sub: 'LA GARZOTA' }), sx, 12.5, sz, f.nx, f.nz));
    return this.pack(g, b, bw, gl);
  }

  // ---------- Edificio azul de CNEL EP y Edificio De Bronce ----------
  electrica() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.electrica, h = this.h;
    const D = f.D, [c0, c1] = this.cnelU, [b0, b1] = this.bronceU;
    // CNEL: siete pisos de vidrio azul con aletas blancas
    this.block(bw, f, c0, c1, -D / 2 + 3, D / 2 - 3, 0, 25, '#2f6fb5', '#8f9aa3');
    this.block(b, f, c0 - 0.4, c1 + 0.4, -D / 2 + 2.6, D / 2 - 2.6, 25, 26.4, '#f2f4f5', '#c2c8cc', false);
    for (let u = c0 + 1.5; u <= c1 - 1.4; u += (c1 - c0 - 3) / 6) { const [fx, fz] = f.F(u, D / 2 - 2.6); obx(b, fx, 0, fz, 0.5, 25, 0.9, f.a, '#f2f4f5'); }
    const [kx, kz] = f.F((c0 + c1) / 2, D / 2 - 2.5);
    obx(b, kx, 3.8, kz, c1 - c0 - 2, 0.4, 4, f.a, '#f2f4f5');
    obx(gl, kx, 0.3, kz, (c1 - c0) * 0.6, 3, 0.15, f.a, '#e8f3ff');
    const [cx, cz] = f.F((c0 + c1) / 2, 0);
    // letrero en la azotea, adelante y atrás
    obx(b, cx, 26.4, cz, (c1 - c0) * 0.7, 0.3, 0.4, f.a, '#c2c8cc');
    twoSided(g, h, 'CNEL EP', (c1 - c0) * 0.62, 3.2, { bg: '#1f4f8f', sub: 'CORPORACIÓN NACIONAL DE ELECTRICIDAD' }, cx, 28.4, cz, f.nx, f.nz, 0.25);
    flag(b, ...f.F(c1 + 1.6, D / 2 + 3), 12, f.nx, f.nz);
    // De Bronce: seis pisos de vidrio bronce con remate dorado
    this.block(bw, f, b0, b1, -D / 2 + 6, D / 2 - 6, 0, 21, '#9a6b3c', '#7a6a58');
    this.block(b, f, b0 - 0.3, b1 + 0.3, -D / 2 + 5.7, D / 2 - 5.7, 21, 22.6, '#c8a061', '#a08a6a', false);
    this.block(b, f, b0 - 0.3, b1 + 0.3, -D / 2 + 5.7, D / 2 - 5.7, 0, 1.2, '#5e4a36', '#5e4a36', false);
    const [bx, bz] = f.F((b0 + b1) / 2, D / 2 - 5.65);
    g.add(h.put(h.sign('EDIFICIO DE BRONCE', (b1 - b0) * 0.7, 1.8, { bg: '#5e4a36', fg: '#f3d9a4' }), bx, 18.5, bz, f.nx, f.nz));
    const [ex, ez] = f.F((b0 + b1) / 2, D / 2 - 4.5);
    obx(b, ex, 3.4, ez, 8, 0.35, 2.6, f.a, '#c8a061');
    obx(gl, ex, 0.3, ez, 6, 2.8, 0.12, f.a, '#ffe2b0');
    return this.pack(g, b, bw, gl);
  }

  // ---------- Monumento a Jaime Roldós (diseño propio) ----------
  roldos(x, z, rIn) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    b.addGeometry(PRIM.cyl16, M(x, 0.2, z, rIn * 2 + 0.6, 0.4, rIn * 2 + 0.6), '#c9c4b8');
    b.addGeometry(PRIM.cyl16, M(x, 0.43, z, rIn * 2 - 0.4, 0.06, rIn * 2 - 0.4), '#5d8f45');
    // caminos en cruz y anillo de flores
    for (const a of [0, Math.PI / 2]) obx(b, x, 0.44, z, rIn * 2 - 1, 0.06, 2.4, a, '#d6cfbf');
    for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU; b.addGeometry(PRIM.ico, M(x + Math.cos(a) * rIn * 0.55, 0.6, z + Math.sin(a) * rIn * 0.55, 1.4, 0.9, 1.4, a), k % 2 ? '#e0457b' : '#f2c81e'); }
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.39; palm(b, x + Math.cos(a) * rIn * 0.82, z + Math.sin(a) * rIn * 0.82, 1.1); }
    // pedestal escalonado
    b.addGeometry(PRIM.box, M(x, 0.6, z, 9, 1.2, 9), '#bdb6a8');
    b.addGeometry(PRIM.box, M(x, 1.6, z, 6.4, 0.8, 6.4), '#d8d2c4');
    b.addGeometry(PRIM.box, M(x, 2.5, z, 4.6, 1, 3), '#cfc8ba');
    // dos alas blancas que se levantan (el vuelo)
    for (const s of [-1, 1]) {
      b.addGeometry(PRIM.box, M(x + s * 1.6, 9, z - 0.8, 0.7, 13, 2.6, 0, 0, s * 0.26), '#f4f2ec');
      b.addGeometry(PRIM.box, M(x + s * 3.3, 14.4, z - 0.8, 0.5, 4, 2, 0, 0, s * 0.6), '#f4f2ec');
    }
    b.addGeometry(PRIM.sphere, M(x, 15.6, z - 0.8, 1.2, 1.2, 1.2), '#e2b84a');
    // las figuras de bronce, una al lado de la otra, mirando al sur
    figure(b, x - 0.75, 3, z + 0.4, Math.PI / 2, 1.5, '#7a5a35');
    figure(b, x + 0.75, 3, z + 0.4, Math.PI / 2, 1.42, '#7a5a35');
    b.addGeometry(PRIM.box, M(x, 4.85, z + 0.45, 0.9, 0.18, 0.18), '#7a5a35');
    for (const [sx, sz] of [[3.4, 3.4], [-3.4, 3.4], [3.4, -3.4], [-3.4, -3.4]]) gl.addGeometry(PRIM.sphere, M(x + sx, 2.1, z + sz, 0.5, 0.5, 0.5), '#fff2c8');
    g.add(h.put(h.sign('JAIME ROLDÓS AGUILERA', 4.2, 0.9, { bg: '#5e4a36', fg: '#f3d9a4', sub: 'MARTHA BUCARAM DE ROLDÓS' }), x, 2.5, z + 1.52, 0, 1));
    g.add(h.put(h.sign('JAIME ROLDÓS AGUILERA', 4.2, 0.9, { bg: '#5e4a36', fg: '#f3d9a4', sub: 'MARTHA BUCARAM DE ROLDÓS' }), x, 2.5, z - 1.52, 0, -1));
    return this.pack(g, b, null, gl);
  }

  // ---------- Las manos: Fraternidad Guayaquileña (diseño propio) ----------
  manos(m) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    const x = m.x, z = m.z, fx = m.f[0], fz = m.f[1], tx = -fz, tz = fx, a = Math.atan2(fz, fx);
    const AL = '#cfd4d8', AL2 = '#aeb4ba';
    b.addGeometry(PRIM.box, M(x, 0.6, z, 10, 1.2, 10, -a), '#b9b3a6');
    b.addGeometry(PRIM.box, M(x, 1.6, z, 7, 0.8, 7, -a), '#d2ccbf');
    b.addGeometry(PRIM.cyl16, M(x, 2.2, z, 4.4, 0.4, 4.4), '#e3ded3');
    // dos antebrazos que suben inclinados el uno hacia el otro
    for (const s of [-1, 1]) {
      b.addGeometry(PRIM.cyl8, M(x + tx * s * 1.18, 5.65, z + tz * s * 1.18, 1.5, 6.6, 1.3, -a, -s * 0.13 * fx, -s * 0.13 * fz), s < 0 ? AL : AL2);
      // palma
      const px = x + tx * s * 0.75, pz = z + tz * s * 0.75;
      b.addGeometry(PRIM.box, M(px, 10.2, pz, 2.8, 3, 0.9, -a, 0, 0), s < 0 ? AL : AL2);
      // pulgar
      b.addGeometry(PRIM.cyl6, M(px + fx * 0.9 * s, 10.6, pz + fz * 0.9 * s, 0.55, 2.2, 0.55, 0, fz * 0.5 * s, -fx * 0.5 * s), s < 0 ? AL : AL2);
      // dedos entrelazados por arriba
      for (let k = 0; k < 4; k++) {
        const u = -1.05 + k * 0.7 + (s < 0 ? 0 : 0.35);
        const dx = x + fx * u - tx * s * 0.25, dz = z + fz * u - tz * s * 0.25;
        b.addGeometry(PRIM.cyl6, M(dx, 12.3, dz, 0.5, 2.2 - Math.abs(u) * 0.2, 0.5, 0, -s * 0.5 * tz, s * 0.5 * tx), s < 0 ? AL : AL2);
      }
    }
    for (const s of [-1, 1]) for (const t of [-1, 1]) gl.addGeometry(PRIM.sphere, M(x + fx * 4.2 * s + tx * 4.2 * t, 1.35, z + fz * 4.2 * s + tz * 4.2 * t, 0.45, 0.45, 0.45), '#fff2c8');
    g.add(h.put(h.sign('FRATERNIDAD GUAYAQUILEÑA', 5.6, 0.7, { bg: '#4a4f55', fg: '#f1f3f5' }), x + fx * 3.52, 1.6, z + fz * 3.52, fx, fz));
    return this.pack(g, b, null, gl);
  }

  // ---------- Centro comercial El Terminal ----------
  elTerminal() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const TOLDO = ['#d1495b', '#00798c', '#edae49', '#30638e', '#3bb273', '#7768ae', '#f78154'];
    const blds = this.N.terminalBlds || [];
    let biggest = 0, bigA = 0;
    blds.forEach((r0, idx) => {
      const r = this.h.ccw(r0), ob = orientedBox(r);
      if (ob.L * ob.Wd > bigA) { bigA = ob.L * ob.Wd; biggest = idx; }
      addPrism(bw, r, 0, 11, idx % 2 ? '#efe3c8' : '#e2e8ea', '#9c9a94');
      addPrism(b, r, 11, 12, '#1f5fa8', '#b8b6b0', { windows: false });
      // portales a ambos lados largos con locales y letreros
      for (const side of [-1, 1]) {
        const off = ob.Wd / 2;
        const P = (u, v) => [ob.cx + u * ob.ux - v * ob.uz, ob.cz + u * ob.uz + v * ob.ux];
        const [px, pz] = P(0, side * (off + 1.8));
        obx(b, px, 3.6, pz, ob.L, 0.3, 3.6, ob.angle, '#e7e2d6');
        for (let u = -ob.L / 2 + 1; u <= ob.L / 2 - 0.9; u += Math.max(4, ob.L / Math.round(ob.L / 5))) { const [cx, cz] = P(u, side * (off + 3.3)); b.addGeometry(PRIM.box, M(cx, 1.8, cz, 0.4, 3.6, 0.4), '#d8d2c4'); }
        const n = Math.max(1, Math.round(ob.L / 6));
        for (let k = 0; k < n; k++) {
          const u = -ob.L / 2 + (k + 0.5) * (ob.L / n);
          const [sx, sz] = P(u, side * (off + 0.1));
          obx(gl, sx, 0.4, sz, ob.L / n - 1.2, 2.4, 0.12, ob.angle, '#ffeccc');
          const [lx, lz] = P(u, side * (off + 0.2));
          obx(b, lx, 4.3, lz, ob.L / n - 1.2, 1.1, 0.2, ob.angle, TOLDO[(k + idx * 3) % TOLDO.length]);
        }
      }
      const [lx, lz] = [ob.cx, ob.cz];
      const nx = -ob.uz, nz = ob.ux;
      twoSided(g, h, 'BLOQUE ' + 'ABCDEFG'[idx], 6, 1.2, { bg: '#1f5fa8' }, lx + nx * (ob.Wd / 2 + 0.25), 9.6, lz + nz * (ob.Wd / 2 + 0.25), nx, nz, 0);
      twoSided(g, h, 'BLOQUE ' + 'ABCDEFG'[idx], 6, 1.2, { bg: '#1f5fa8' }, lx - nx * (ob.Wd / 2 + 0.25), 9.6, lz - nz * (ob.Wd / 2 + 0.25), -nx, -nz, 0);
    });
    // letrero grande en el bloque más grande, mirando a la avenida
    const fr = frame(this.N.terminal, (this.N.front || {}).terminal);
    if (blds.length) {
      const ob = orientedBox(blds[biggest]);
      let nx = -ob.uz, nz = ob.ux;
      if (nx * fr.nx + nz * fr.nz < 0) { nx = -nx; nz = -nz; }
      g.add(h.put(h.sign('EL TERMINAL', Math.min(ob.L * 0.7, 40), 4, { bg: '#1f5fa8', sub: 'CENTRO COMERCIAL' }), ob.cx + nx * (ob.Wd / 2 + 0.3), 14.5, ob.cz + nz * (ob.Wd / 2 + 0.3), nx, nz));
      b.addGeometry(PRIM.box, M(ob.cx + nx * (ob.Wd / 2 + 0.1), 14.5, ob.cz + nz * (ob.Wd / 2 + 0.1), 2, 5, 0.3, -Math.atan2(-nx, nz)), '#16324f');
    }
    // tótem junto a la calle
    const [tx, tz] = fr.F(0, fr.D / 2 - 3);
    b.addGeometry(PRIM.box, M(tx, 7, tz, 2.4, 14, 1.4, -fr.a), '#1f5fa8');
    twoSided(g, h, 'EL TERMINAL', 2.2, 7, { bg: '#1f5fa8', fg: '#ffffff' }, tx, 9, tz, fr.nx, fr.nz, 0.75);
    // carros entre los bloques
    const R = rng(91), p = this.N.terminal;
    for (let k = 0, tries = 0; k < 22 && tries < 400; tries++) {
      const x = fr.cx + (R() - 0.5) * fr.L, z = fr.cz + (R() - 0.5) * fr.L;
      if (!pointIn(x, z, p) || this.w.blocked(x, z, 3.5)) continue;
      parkedCar(b, x, z, fr.a + (R() < 0.5 ? 0 : Math.PI / 2), ['#c0392b', '#f4f4f0', '#2c3e50', '#7f8c8d', '#1f5fa8', '#d4ac0d'][k % 6]);
      k++;
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Sky Building ----------
  sky() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.sky, h = this.h;
    const L = f.L, D = f.D, Lt = Math.min(L - 6, 46), Dt = Math.min(D - 4, 24);
    this.block(bw, f, -L / 2 + 2, L / 2 - 2, -D / 2 + 2, D / 2 - 2, 0, 7.5, '#5d8fa8', '#c9ced2');
    this.block(bw, f, -Lt / 2, Lt / 2, -Dt / 2, Dt / 2, 7.5, 37, '#3f7f99', '#9aa4ab');
    this.block(b, f, -Lt / 2 - 0.4, Lt / 2 + 0.4, -Dt / 2 - 0.4, Dt / 2 + 0.4, 37, 38, '#f2f4f5', '#c2c8cc', false);
    this.block(bw, f, -Lt / 2 + 3, Lt / 2 - 3, -Dt / 2 + 2, Dt / 2 - 2, 38, 41.5, '#7fb3c9', '#d8dde0');
    // franjas blancas entre pisos y la corona que brilla de noche
    for (let y = 10.5; y < 37; y += 6) this.block(b, f, -Lt / 2 - 0.2, Lt / 2 + 0.2, -Dt / 2 - 0.2, Dt / 2 + 0.2, y, y + 0.3, '#eef2f4', '#c2c8cc', false);
    const [cx, cz] = f.F(0, 0);
    obx(gl, cx, 41.5, cz, Lt - 6.4, 0.6, Dt - 4.4, f.a, '#9fe8ff');
    twoSided(g, h, 'SKY BUILDING', Lt * 0.66, 3, { bg: '#16324f' }, ...P3(f.F(0, 0), 39.8), f.nx, f.nz, Dt / 2 - 1.9);
    const [ex, ez] = f.F(0, D / 2 + 2);
    obx(b, ex, 3.8, ez, 14, 0.4, 6, f.a, '#f2f4f5');
    for (const s of [-1, 1]) { const [px, pz] = f.F(s * 6.5, D / 2 + 4.6); b.addGeometry(PRIM.cyl8, M(px, 1.9, pz, 0.5, 3.8, 0.5), '#d8dde0'); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Centro de Convenciones Simón Bolívar ----------
  convHall() {
    const f = this.fr.convenciones;
    const p = this.N.convenciones;
    for (let k = 1; k > 0.3; k -= 0.05) {
      const L = Math.min(150, f.L * 0.6) * k, Dh = Math.min(58, f.D * 0.62) * k, v0 = -Dh / 2 - f.D * 0.06, v1 = Dh / 2 - f.D * 0.06;
      const pts = [[-L / 2, v0], [L / 2, v0], [L / 2, v1 + 9], [-L / 2, v1 + 9], [0, v1 + 9]];
      if (pts.every(([u, v]) => pointIn(...f.F(u, v), p))) return { L, D: Dh, v0, v1 };
    }
    const L = f.L * 0.3, Dh = f.D * 0.3;
    return { L, D: Dh, v0: -Dh / 2, v1: Dh / 2 };
  }
  convenciones() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.convenciones, h = this.h, H = this.convHall();
    const vm = (H.v0 + H.v1) / 2;
    // explanada
    addPrism(b, this.h.ccw(this.N.convenciones.slice()), 0, 0.12, '#d6cfbf', '#d6cfbf', { windows: false });
    this.block(bw, f, -H.L / 2, H.L / 2, H.v0, H.v1, 0, 11, '#d9dde0', '#c3c9ce');
    // gran bóveda metálica a lo largo
    const [cx, cz] = f.F(0, vm);
    b.addGeometry(VAULT, M(cx, 11, cz, H.L + 3, 15, H.D + 3, -f.a), '#b8c2ca');
    for (let k = -3; k <= 3; k++) { const [rx, rz] = f.F((k * H.L) / 7.4, vm); b.addGeometry(VAULT, M(rx, 11.05, rz, 0.8, 15.3, H.D + 3.4, -f.a), '#8e9aa4'); }
    // vestíbulo de vidrio y alero hacia la calle
    const lv0 = H.v1, lv1 = H.v1 + 9;
    this.block(bw, f, -H.L * 0.3, H.L * 0.3, lv0, lv1, 0, 8, '#7fb0c8', '#e9ecee');
    const [ax, az] = f.F(0, lv1 + 4);
    obx(b, ax, 8.2, az, H.L * 0.66, 0.5, 9, f.a, '#eef1f3');
    for (let u = -H.L * 0.3; u <= H.L * 0.3 + 0.1; u += H.L * 0.1) { const [px, pz] = f.F(u, lv1 + 7.8); b.addGeometry(PRIM.cyl8, M(px, 4.1, pz, 0.6, 8.2, 0.6), '#e2e6e9'); }
    const [gx, gz] = f.F(0, lv1 + 0.1);
    obx(gl, gx, 0.4, gz, H.L * 0.56, 6, 0.12, f.a, '#fff1d0');
    const [sx, sz] = f.F(0, lv1 + 8.5);
    g.add(h.put(h.sign('CENTRO DE CONVENCIONES DE GUAYAQUIL', Math.min(46, H.L * 0.6), 3.4, { bg: '#16324f', sub: 'SIMÓN BOLÍVAR' }), sx, 10.6, sz, f.nx, f.nz));
    // fila de banderas del Ecuador y de Guayaquil
    for (let k = -4; k <= 4; k++) flag(b, ...f.F(k * 7, H.v1 + 20), 11, f.nx, f.nz, k % 2 ? 'gye' : 'ec');
    // carros en el parqueo de los lados
    const R = rng(33);
    for (let k = 0, tries = 0; k < 26 && tries < 300; tries++) {
      const u = (R() - 0.5) * (f.L - 16), v = (R() - 0.5) * (f.D - 8);
      if (Math.abs(u) < H.L / 2 + 6 && v > H.v0 - 6) continue;
      const [x, z] = f.F(u, v);
      if (!pointIn(x, z, this.N.convenciones) || this.w.blocked(x, z, 3.5)) continue;
      parkedCar(b, x, z, f.a + Math.PI / 2, ['#c0392b', '#f4f4f0', '#2c3e50', '#7f8c8d', '#1f5fa8'][k % 5]);
      k++;
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Cuartel Modelo ----------
  cuartelLayout() {
    const N = this.N, f = this.fr.cuartel, p = this.h.ccw(N.cuartel.slice());
    const n = p.length / 2, [cx, cz] = ringCentroid(p);
    // muro a 1 m hacia adentro del borde
    const W = shrink(p, 1 - 1.5 / Math.max(f.L, f.D));
    // portón principal: la entrada del lado que mira a la calle
    const gates = (N.cuartelGates || []).map((g) => ({ ...g }));
    let main = null, best = -Infinity;
    for (const gt of gates) { const d = (gt.x - cx) * f.nx + (gt.z - cz) * f.nz; if (d > best) { best = d; main = gt; } }
    if (!main) { const [x, z] = f.F(0, f.D / 2); main = { x, z, w: 10 }; gates.push(main); }
    const ol = Math.hypot(main.x - cx, main.z - cz) || 1;
    main.ox = (main.x - cx) / ol; main.oz = (main.z - cz) / ol;
    this.cuartelMain = main; this.cuartelGatesAll = gates;
    // tramos del muro sin los huecos de las entradas
    const walls = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = W[i * 2], az = W[i * 2 + 1], bx = W[j * 2], bz = W[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const cuts = [];
      for (const gt of gates) {
        const t = (gt.x - ax) * ux + (gt.z - az) * uz, d = Math.abs(-(gt.x - ax) * uz + (gt.z - az) * ux);
        if (d < 6 && t > -gt.w && t < L + gt.w) cuts.push([t - gt.w / 2 - (gt === main ? 2 : 0), t + gt.w / 2 + (gt === main ? 2 : 0)]);
      }
      cuts.sort((a, b) => a[0] - b[0]);
      let t0 = 0;
      for (const [c0, c1] of cuts) { if (c0 > t0) walls.push([ax + ux * t0, az + uz * t0, ax + ux * Math.min(c0, L), az + uz * Math.min(c0, L)]); t0 = Math.max(t0, c1); }
      if (t0 < L) walls.push([ax + ux * t0, az + uz * t0, bx, bz]);
    }
    this.cuartelWalls = walls.filter((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) > 0.5);
    // edificio del comando: detrás del portón principal, sin pisar los edificios que ya están
    const keep = N.cuartelBlds || [];
    const inX = -main.ox, inZ = -main.oz, tX = -inZ, tZ = inX, a = Math.atan2(tZ, tX);
    const rectAt = (s, d) => { const x0 = main.x + inX * d + tX * s, z0 = main.z + inZ * d + tZ * s, o = []; for (const [u, v] of [[-24, -7], [24, -7], [24, 7], [-24, 7]]) o.push(x0 + u * tX + v * inX, z0 + u * tZ + v * inZ); return { x: x0, z: z0, ring: o }; };
    let hq = null;
    outer: for (const d of [46, 60, 76, 92]) for (const s of [0, -30, 30, -55, 55]) {
      const r = rectAt(s, d);
      let ok = true;
      for (let i = 0; i < 8 && ok; i += 2) if (!pointIn(r.ring[i], r.ring[i + 1], p)) ok = false;
      for (const k of keep) { if (!ok) break; for (let i = 0; i < k.length; i += 2) if (pointIn(k[i], k[i + 1], r.ring)) ok = false; for (let i = 0; i < 8; i += 2) if (pointIn(r.ring[i], r.ring[i + 1], k)) ok = false; const [kx, kz] = ringCentroid(k); if (pointIn(kx, kz, r.ring)) ok = false; }
      if (ok) { hq = r; break outer; }
    }
    if (!hq) hq = rectAt(0, 46);
    this.cuartelHQ = { ...hq, a, inX, inZ, tX, tZ };
  }
  cuartel() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h;
    const WALL = '#ece6d4', GREEN = '#2f5d3a';
    for (const [ax, az, bx, bz] of this.cuartelWalls) {
      const L = Math.hypot(bx - ax, bz - az), a = Math.atan2(bz - az, bx - ax);
      obx(b, (ax + bx) / 2, 0, (az + bz) / 2, L, 3, 0.4, a, WALL);
      obx(b, (ax + bx) / 2, 3, (az + bz) / 2, L, 0.35, 0.55, a, GREEN);
    }
    // portones
    for (const gt of this.cuartelGatesAll) {
      const main = gt === this.cuartelMain;
      const [cx, cz] = ringCentroid(this.N.cuartel);
      const ol = Math.hypot(gt.x - cx, gt.z - cz) || 1, ox = (gt.x - cx) / ol, oz = (gt.z - cz) / ol;
      // se alinea con el muro más cercano
      let best = null;
      for (const s of this.cuartelWalls) { const mx = (s[0] + s[2]) / 2, mz = (s[1] + s[3]) / 2, d = Math.hypot(mx - gt.x, mz - gt.z); if (!best || d < best.d) best = { d, a: Math.atan2(s[3] - s[1], s[2] - s[0]) }; }
      const a = best ? best.a : Math.atan2(oz, ox) + Math.PI / 2, tx = Math.cos(a), tz = Math.sin(a);
      let nx = -tz, nz = tx;
      if (nx * ox + nz * oz < 0) { nx = -nx; nz = -nz; }
      const half = gt.w / 2 + (main ? 2 : 0);
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(gt.x + tx * half * s, main ? 3 : 2, gt.z + tz * half * s, 1.4, main ? 6 : 4, 1.4, -a), main ? GREEN : WALL);
      if (main) {
        obx(b, gt.x, 6, gt.z, half * 2 + 1.4, 1.6, 1.2, a, GREEN);
        twoSided(g, h, 'CUARTEL MODELO', half * 1.7, 1.3, { bg: '#2f5d3a', sub: 'POLICÍA NACIONAL' }, gt.x, 6.8, gt.z, nx, nz, 0.65);
        // garita y pluma
        const kx = gt.x + tx * (half + 3) - nx * 3, kz = gt.z + tz * (half + 3) - nz * 3;
        obx(b, kx, 0, kz, 3, 3, 3, a, WALL);
        obx(b, kx, 3, kz, 3.6, 0.4, 3.6, a, GREEN);
        obx(gl, kx + nx * 1.52, 1.2, kz + nz * 1.52, 2, 1, 0.08, a, '#fff2c8');
        b.addGeometry(PRIM.box, M(gt.x + tx * (half - 3.5) - nx * 1.5, 3.4, gt.z + tz * (half - 3.5) - nz * 1.5, 7, 0.22, 0.22, -a, 0, 1.0), '#d0342c');
        gl.addGeometry(PRIM.sphere, M(gt.x + tx * half, 6.4, gt.z + tz * half, 0.5, 0.5, 0.5), '#fff2c8');
        gl.addGeometry(PRIM.sphere, M(gt.x - tx * half, 6.4, gt.z - tz * half, 0.5, 0.5, 0.5), '#fff2c8');
      }
    }
    // comando: tres pisos crema con franja verde, patio de formación y bandera
    const Q = this.cuartelHQ;
    addPrism(bw, this.h.ccw(Q.ring), 0, 11, '#efe8d6', '#9b9890');
    addPrism(b, this.h.ccw(Q.ring), 11, 12.2, GREEN, '#a9a59c', { windows: false });
    const fx = Q.x - Q.inX * 7.3, fz = Q.z - Q.inZ * 7.3;
    obx(b, fx - Q.inX * 2, 3.8, fz - Q.inZ * 2, 12, 0.4, 4, Q.a, '#efe8d6');
    for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(fx - Q.inX * 3.6 + Q.tX * 5.4 * s, 1.9, fz - Q.inZ * 3.6 + Q.tZ * 5.4 * s, 0.6, 3.8, 0.6), '#efe8d6');
    obx(gl, fx, 0.3, fz, 6, 3, 0.1, Q.a, '#fff1d0');
    g.add(h.put(h.sign('POLICÍA NACIONAL DEL ECUADOR', 20, 1.6, { bg: '#2f5d3a' }), fx - Q.inX * 0.05, 9.4, fz - Q.inZ * 0.05, -Q.inX, -Q.inZ));
    const px = Q.x - Q.inX * 22, pz = Q.z - Q.inZ * 22;
    obx(b, px, 0, pz, 34, 0.1, 22, Q.a, '#a9aaa6');
    flag(b, px - Q.inX * 8, pz - Q.inZ * 8, 14, -Q.inX, -Q.inZ);
    // patrulleros estacionados
    for (let k = 0; k < 6; k++) patrol(b, Q.x + Q.tX * (-15 + k * 6) - Q.inX * 11.5, Q.z + Q.tZ * (-15 + k * 6) - Q.inZ * 11.5, Q.a + Math.PI / 2);
    // árboles a lo largo del muro de adentro
    const p = this.N.cuartel;
    const R = rng(55);
    for (let k = 0, tries = 0; k < 18 && tries < 200; tries++) {
      const i = Math.floor(R() * (p.length / 2)) * 2, j = (i + 2) % p.length, t = R();
      const [cx, cz] = ringCentroid(p);
      let x = p[i] + (p[j] - p[i]) * t, z = p[i + 1] + (p[j + 1] - p[i + 1]) * t;
      x += (cx - x) * 0.06; z += (cz - z) * 0.06;
      if (this.w.blocked(x, z, 3) || pointIn(x, z, Q.ring)) continue;
      tree(b, x, z, 1.1);
      k++;
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Omni Hospital ----------
  omni() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.omni, h = this.h;
    const L = f.L, D = f.D, u0 = -L / 2 + 4, u1 = L / 2 - 4, v0 = -D / 2 + 4, v1 = D / 2 - 6;
    this.block(bw, f, u0, u1, v0, v1, 0, 14, '#f1f3f4', '#b9bfc4');
    const tu0 = u0 + 4, tu1 = (u0 + u1) / 2 + 8, tv0 = v0 + 3, tv1 = v1 - 4;
    this.block(bw, f, tu0, tu1, tv0, tv1, 14, 34, '#4b86b4', '#c9ced2');
    for (let y = 17.5; y < 34; y += 3.5) this.block(b, f, tu0 - 0.15, tu1 + 0.15, tv0 - 0.15, tv1 + 0.15, y, y + 0.35, '#f6f7f8', '#c9ced2', false);
    this.block(b, f, tu0 - 0.4, tu1 + 0.4, tv0 - 0.4, tv1 + 0.4, 34, 35, '#f6f7f8', '#d4d8db', false);
    // helipuerto en la azotea
    const [hx, hz] = f.F((tu0 + tu1) / 2, (tv0 + tv1) / 2);
    b.addGeometry(PRIM.cyl16, M(hx, 35.1, hz, Math.min(tu1 - tu0, tv1 - tv0) * 0.8, 0.2, Math.min(tu1 - tu0, tv1 - tv0) * 0.8), '#5a6066');
    b.addGeometry(PRIM.cyl16, M(hx, 35.22, hz, Math.min(tu1 - tu0, tv1 - tv0) * 0.7, 0.06, Math.min(tu1 - tu0, tv1 - tv0) * 0.7), '#f2c230');
    b.addGeometry(PRIM.cyl16, M(hx, 35.26, hz, Math.min(tu1 - tu0, tv1 - tv0) * 0.62, 0.06, Math.min(tu1 - tu0, tv1 - tv0) * 0.62), '#5a6066');
    for (const s of [-1, 1]) { const [lx, lz] = f.F((tu0 + tu1) / 2 + s * 1.6, (tv0 + tv1) / 2); obx(b, lx, 35.3, lz, 0.7, 0.05, 5, f.a, '#ffffff'); }
    const [mx, mz] = f.F((tu0 + tu1) / 2, (tv0 + tv1) / 2);
    obx(b, mx, 35.3, mz, 3.2, 0.05, 0.7, f.a, '#ffffff');
    twoSided(g, h, 'OMNI HOSPITAL', (tu1 - tu0) * 0.8, 2.6, { bg: '#1f4f8f' }, ...f.F((tu0 + tu1) / 2, (tv0 + tv1) / 2), 31.4, f.nx, f.nz, (tv1 - tv0) / 2 + 0.2);
    // emergencia: alero rojo y ambulancias
    const eu = u1 - 10, [ex, ez] = f.F(eu, v1 + 3);
    obx(b, ex, 4, ez, 14, 0.45, 6, f.a, '#f6f7f8');
    obx(b, ex, 4.45, ez, 14.2, 0.5, 6.2, f.a, '#d0342c');
    g.add(h.put(h.sign('EMERGENCIA', 9, 1.2, { bg: '#d0342c' }), ...P3(f.F(eu, v1 + 6.15), 5.2), f.nx, f.nz));
    obx(gl, ...P3(f.F(eu, v1 + 0.06), 0.3), 8, 3, 0.1, f.a, '#fff6e0');
    ambulance(b, ...f.F(eu - 3, v1 + 4), f.a + Math.PI / 2);
    ambulance(b, ...f.F(eu + 3.2, v1 + 4.5), f.a + Math.PI / 2);
    const [ix, iz] = f.F(u0 + 12, v1 + 0.06);
    obx(gl, ix, 0.3, iz, 10, 3, 0.1, f.a, '#fff1d0');
    const [cx, cz] = f.F(u0 + 12, v1 + 2.5);
    obx(b, cx, 4, cz, 14, 0.4, 5, f.a, '#4b86b4');
    return this.pack(g, b, bw, gl);
  }

  // ---------- Clínica Kennedy Alborada ----------
  kennedyAlborada() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.kennedyAlborada, h = this.h;
    const L = f.L, D = f.D, v0 = -D / 2 + 3, v1 = D / 2 - 6;
    this.block(bw, f, -L / 2 + 3, L / 2 - 3, v0, v1, 0, 7, '#eef1f2', '#b5bbc0');
    for (const s of [-1, 1]) {
      const u0 = s < 0 ? -L / 2 + 3 : 3, u1 = s < 0 ? -3 : L / 2 - 3;
      this.block(bw, f, u0, u1, v0 + 2, v1 - 2, 7, 26, '#f3f5f6', '#b5bbc0');
      this.block(bw, f, u0 + 2, u1 - 2, v1 - 2.05, v1 - 1.6, 8, 25, '#3d9a97', '#3d9a97');
      this.block(b, f, u0 - 0.3, u1 + 0.3, v0 + 1.7, v1 - 1.7, 26, 27, '#3d9a97', '#c9ced2', false);
    }
    // puente entre las dos torres
    this.block(bw, f, -3, 3, -4, 4, 16, 19, '#7fc1bd', '#c9ced2');
    twoSided(g, h, 'CLÍNICA KENNEDY', 12, 1.8, { bg: '#2c7f7c', sub: 'ALBORADA' }, ...P3(f.F(-L / 4, (v0 + v1) / 2), 22), f.nx, f.nz, (v1 - v0) / 2 - 1.8);
    const [ex, ez] = f.F(L / 4, v1 + 3);
    obx(b, ex, 3.8, ez, 12, 0.45, 6, f.a, '#d0342c');
    g.add(h.put(h.sign('EMERGENCIA', 8, 1.1, { bg: '#d0342c' }), ...P3(f.F(L / 4, v1 + 6.1), 4.9), f.nx, f.nz));
    obx(gl, ...P3(f.F(0, v1 + 0.06), 0.3), L * 0.5, 3, 0.1, f.a, '#fff6e0');
    ambulance(b, ...f.F(L / 4 + 2, v1 + 4.2), f.a + Math.PI / 2);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Hospital Clínica Kennedy (Nueva Kennedy) ----------
  clinicaKennedy() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), h = this.h, N = this.N;
    const r = this.h.ccw(N.kennedy.slice()), f = this.fr.kennedy;
    addPrism(bw, r, 0, 30, '#f2f4f5', '#b8bec3');
    addPrism(b, r, 30, 31.2, '#1f5fa8', '#c9ced2', { windows: false });
    for (const y of [6, 12, 18, 24]) addPrism(bw, shrink(r, 1.004), y - 0.2, y + 0.2, '#3a72b0', '#3a72b0', { windows: false });
    twoSided(g, h, 'HOSPITAL CLÍNICA KENNEDY', Math.min(30, f.L * 0.5), 2.6, { bg: '#1f5fa8' }, f.cx, 27, f.cz, f.nx, f.nz, f.D / 2 + 0.4);
    // cruz verde en la azotea
    obx(gl, f.cx, 31.2, f.cz, 6, 1.6, 1.6, f.a, '#3bd16f');
    obx(gl, f.cx, 31.2, f.cz, 1.6, 1.6, 6, f.a, '#3bd16f');
    if (N.kennedyCE) {
      const rc = this.h.ccw(N.kennedyCE.slice()), fc = frame(N.kennedyCE, (N.front || {}).kennedyCE);
      addPrism(bw, rc, 0, 18, '#eef1f2', '#b8bec3');
      addPrism(b, rc, 18, 19, '#1f5fa8', '#c9ced2', { windows: false });
      g.add(h.put(h.sign('CONSULTA EXTERNA', Math.min(16, fc.L * 0.6), 1.6, { bg: '#1f5fa8' }), ...P3(fc.F(0, fc.D / 2 + 0.3), 15), fc.nx, fc.nz));
    }
    const [ex, ez] = f.F(f.L * 0.25, f.D / 2 + 3);
    obx(b, ex, 4, ez, 14, 0.45, 6, f.a, '#d0342c');
    g.add(h.put(h.sign('EMERGENCIA', 9, 1.2, { bg: '#d0342c' }), ...P3(f.F(f.L * 0.25, f.D / 2 + 6.15), 5.1), f.nx, f.nz));
    obx(gl, ...P3(f.F(0, f.D / 2 + 0.08), 0.3), f.L * 0.6, 3, 0.1, f.a, '#fff6e0');
    ambulance(b, ...f.F(f.L * 0.25 - 3, f.D / 2 + 4), f.a + Math.PI / 2);
    ambulance(b, ...f.F(f.L * 0.25 + 3, f.D / 2 + 4.4), f.a + Math.PI / 2);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Parque Japonés ----------
  // el parque es casi un triángulo: la puerta va en el lado que da a la calle, el estanque al medio
  japLayout() {
    const p = this.h.ccw(this.N.japones.slice()), fr = (this.N.front || {}).japones || [0, 1], n = p.length / 2;
    const edges = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      edges.push({ ax, az, bx, bz, L, tx: (bx - ax) / L, tz: (bz - az) / L, nx: (bz - az) / L, nz: -(bx - ax) / L });
    }
    const edgeDist = (x, z) => Math.min(...edges.map((e) => { const t = Math.max(0, Math.min(e.L, (x - e.ax) * e.tx + (z - e.az) * e.tz)); return Math.hypot(x - e.ax - e.tx * t, z - e.az - e.tz * t); }));
    let gate = null;
    for (const e of edges) if (e.L > 12) { const sc = e.nx * fr[0] + e.nz * fr[1] + e.L / 400; if (!gate || sc > gate.sc) gate = { ...e, sc }; }
    const gx = (gate.ax + gate.bx) / 2 - gate.nx * 3.5, gz = (gate.az + gate.bz) / 2 - gate.nz * 3.5;
    // estanque: el punto más hondo del parque
    let pond = null, pag = null;
    const [cx, cz] = ringCentroid(p);
    for (let u = -80; u <= 80; u += 3) for (let v = -80; v <= 80; v += 3) {
      const x = cx + u, z = cz + v;
      if (!pointIn(x, z, p)) continue;
      const d = edgeDist(x, z) - Math.hypot(x - gx, z - gz) * 0.05;
      if (!pond || d > pond.d) pond = { x, z, d };
    }
    pond.r = Math.max(5, Math.min(13, edgeDist(pond.x, pond.z) * 0.55));
    for (let u = -80; u <= 80; u += 3) for (let v = -80; v <= 80; v += 3) {
      const x = cx + u, z = cz + v;
      if (!pointIn(x, z, p) || edgeDist(x, z) < 6) continue;
      const d = Math.hypot(x - pond.x, z - pond.z), dg = Math.hypot(x - gx, z - gz);
      if (d < pond.r * 1.6 + 6 || dg < 14) continue;
      const sc = d + dg;
      if (!pag || sc > pag.sc) pag = { x, z, sc };
    }
    if (!pag) pag = { x: pond.x + pond.r * 2, z: pond.z };
    this.jap = { p, gate, gx, gz, pond, pag, edgeDist };
  }
  japones() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h, R = rng(808);
    if (!this.jap) this.japLayout();
    const { p, gate, gx, gz, pond, pag, edgeDist } = this.jap;
    const ga = Math.atan2(gate.tz, gate.tx);
    addPrism(b, p, 0, 0.14, '#9aa08a', '#6a9a4c', { windows: false });
    // camino de grava de la puerta al estanque y a la pagoda
    const path = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); obx(b, (x0 + x1) / 2, 0.14, (z0 + z1) / 2, L, 0.05, 2.6, Math.atan2(z1 - z0, x1 - x0), '#d9d1bf'); };
    path(gx + gate.nx * 3, gz + gate.nz * 3, pond.x, pond.z);
    path(pond.x, pond.z, pag.x, pag.z);
    // estanque con peces y puente rojo arqueado (cruza en la dirección del camino)
    const pr = pond.r, dx = pond.x - gx, dz = pond.z - gz, dl = Math.hypot(dx, dz) || 1, bx = dx / dl, bz = dz / dl, ba = Math.atan2(bz, bx);
    b.addGeometry(PRIM.cyl16, M(pond.x, 0.15, pond.z, pr * 2.3, 0.1, pr * 2.3), '#8d8a80');
    b.addGeometry(PRIM.cyl16, M(pond.x, 0.2, pond.z, pr * 2.1, 0.06, pr * 2.1), '#3f7fa3');
    for (let k = 0; k < 7; k++) b.addGeometry(PRIM.sphere, M(pond.x + (R() - 0.5) * pr * 1.4, 0.26, pond.z + (R() - 0.5) * pr * 1.4, 0.6, 0.15, 0.35), '#e86a2a');
    for (let k = 0; k <= 10; k++) {
      const t = k / 10 - 0.5, y = 0.3 + Math.cos(t * Math.PI) * 1.5;
      const x = pond.x + bx * t * pr * 2.4, z = pond.z + bz * t * pr * 2.4;
      obx(b, x, y, z, pr * 0.26, 0.25, 2.6, ba, '#c0281c');
      for (const s of [-1, 1]) obx(b, x - bz * 1.3 * s, y + 0.25, z + bx * 1.3 * s, pr * 0.26, 0.8, 0.12, ba, '#c0281c');
    }
    // torii en la entrada
    for (const s of [-1, 1]) b.addGeometry(PRIM.cyl8, M(gx + gate.tx * 2.6 * s, 3, gz + gate.tz * 2.6 * s, 0.6, 6, 0.6), '#d13a1f');
    obx(b, gx, 4.6, gz, 6.8, 0.4, 0.5, ga, '#d13a1f');
    obx(b, gx, 6, gz, 8.2, 0.45, 0.7, ga, '#d13a1f');
    obx(b, gx, 6.45, gz, 8.8, 0.3, 0.8, ga, '#2b2b2b');
    for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(gx + gate.tx * 4.3 * s, 6.55, gz + gate.tz * 4.3 * s, 0.9, 0.3, 0.8, -ga, 0, s * 0.35), '#2b2b2b');
    obx(b, gx, 4.9, gz, 0.3, 1.1, 0.7, ga, '#d13a1f');
    twoSided(g, h, 'PARQUE JAPONÉS', 2.8, 0.9, { bg: '#2b2b2b', fg: '#f3e6c8' }, gx, 5.3, gz, gate.nx, gate.nz, 0.3);
    // pagoda de tres pisos
    let y = 0;
    for (let k = 0; k < 3; k++) {
      const s = 5 - k * 1.1;
      obx(b, pag.x, y, pag.z, s, 2.4, s, ga, k ? '#f3e6c8' : '#d13a1f');
      gl.addGeometry(PRIM.box, M(pag.x, y + 1.3, pag.z, s * 0.4, 0.8, s + 0.04, -ga), '#ffd89a');
      y += 2.4;
      b.addGeometry(HIP, M(pag.x, y, pag.z, s + 2, 1.1, s + 2, -ga), '#3a3a3a');
      y += 0.8;
    }
    b.addGeometry(PRIM.cyl6, M(pag.x, y + 1.2, pag.z, 0.25, 2.4, 0.25), '#b08d3a');
    // faroles de piedra
    const lamps = [[gx - gate.nx * 3 + gate.tx * 4, gz - gate.nz * 3 + gate.tz * 4], [gx - gate.nx * 3 - gate.tx * 4, gz - gate.nz * 3 - gate.tz * 4]];
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.6; lamps.push([pond.x + Math.cos(a) * (pr * 1.2 + 2), pond.z + Math.sin(a) * (pr * 1.2 + 2)]); }
    for (const [lx, lz] of lamps) {
      if (!pointIn(lx, lz, p)) continue;
      b.addGeometry(PRIM.box, M(lx, 0.5, lz, 0.9, 1, 0.9, -ga), '#9c978c');
      b.addGeometry(PRIM.cyl6, M(lx, 1.4, lz, 0.4, 0.8, 0.4), '#9c978c');
      b.addGeometry(PRIM.box, M(lx, 2.1, lz, 1, 0.6, 1, -ga), '#a8a397');
      gl.addGeometry(PRIM.box, M(lx, 2.1, lz, 0.6, 0.4, 1.04, -ga), '#ffd89a');
      b.addGeometry(HIP, M(lx, 2.4, lz, 1.6, 0.5, 1.6, -ga), '#8c877c');
    }
    // cerezos, pinos y bambú (lejos de caminos, estanque y pagoda)
    const segDist = (x, z, x0, z0, x1, z1) => { const ex = x1 - x0, ez = z1 - z0, L2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / L2)); return Math.hypot(x - x0 - ex * t, z - z0 - ez * t); };
    const [cx, cz] = ringCentroid(p);
    for (let k = 0, tries = 0; k < 30 && tries < 600; tries++) {
      const x = cx + (R() - 0.5) * 150, z = cz + (R() - 0.5) * 150;
      if (!pointIn(x, z, p) || edgeDist(x, z) < 2.5 || Math.hypot(x - pond.x, z - pond.z) < pr * 1.2 + 3 || Math.hypot(x - pag.x, z - pag.z) < 6) continue;
      if (segDist(x, z, gx, gz, pond.x, pond.z) < 3.5 || segDist(x, z, pond.x, pond.z, pag.x, pag.z) < 3.5 || Math.hypot(x - gx, z - gz) < 6) continue;
      const kind = k % 3;
      if (kind === 0) { b.addGeometry(PRIM.cyl6, M(x, 1.3, z, 0.3, 2.6, 0.3), '#5a4433'); b.addGeometry(PRIM.ico, M(x, 3.4, z, 3.4, 2.4, 3.4, x), k % 2 ? '#f2a7c3' : '#f7c4d8'); }
      else if (kind === 1) { b.addGeometry(PRIM.cyl6, M(x, 1.4, z, 0.3, 2.8, 0.3), '#5a4433'); for (let t = 0; t < 3; t++) b.addGeometry(PRIM.ico, M(x + (t - 1) * 0.8, 2.6 + t * 0.7, z, 2.6 - t * 0.5, 0.8, 2.2 - t * 0.4, t), '#2f5d3a'); }
      else for (let t = 0; t < 6; t++) b.addGeometry(PRIM.cyl6, M(x + (R() - 0.5) * 1.4, 2.6, z + (R() - 0.5) * 1.4, 0.16, 5.2, 0.16), '#7aa33f');
      k++;
    }
    for (const t of [0.3, 0.6]) { const x = gx + (pond.x - gx) * t - bz * 2.6, z = gz + (pond.z - gz) * t + bx * 2.6; bench(b, x, z, ba); }
    return this.pack(g, b, null, gl);
  }

  // ---------- Hotel Hilton Colón ----------
  hilton() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.hilton, h = this.h;
    const r = this.h.ccw(this.N.hilton.slice());
    addPrism(bw, r, 0, 9, '#e9e4da', '#b9b4aa');
    addPrism(b, r, 9, 9.8, '#c9b98f', '#c2bdb2', { windows: false });
    const Lt = f.L * 0.6, Dt = Math.min(20, f.D * 0.32), tv = f.D * 0.05;
    this.block(bw, f, -Lt / 2, Lt / 2, tv - Dt / 2, tv + Dt / 2, 9.8, 42, '#ece6dc', '#b9b4aa');
    for (const s of [-1, 0, 1]) this.block(b, f, s * Lt * 0.3 - 1.2, s * Lt * 0.3 + 1.2, tv + Dt / 2, tv + Dt / 2 + 0.6, 9.8, 43, '#c9b98f', '#c9b98f', false);
    this.block(b, f, -Lt / 2 - 0.5, Lt / 2 + 0.5, tv - Dt / 2 - 0.5, tv + Dt / 2 + 0.5, 42, 43.5, '#c9b98f', '#c2bdb2', false);
    twoSided(g, h, 'HILTON COLÓN', Lt * 0.5, 3.2, { bg: '#16324f' }, ...P3(f.F(0, tv), 39.6), f.nx, f.nz, Dt / 2 + 0.35);
    // entrada techada con columnas y banderas
    const [ex, ez] = f.F(0, f.D / 2 + 4);
    obx(b, ex, 5, ez, 18, 0.6, 9, f.a, '#e9e4da');
    for (const s of [-1, 1]) for (const v of [4.4, 8.2]) { const [cx, cz] = f.F(s * 8, f.D / 2 + v); b.addGeometry(PRIM.cyl8, M(cx, 2.5, cz, 0.7, 5, 0.7), '#d9d2c4'); }
    obx(gl, ex, 4.7, ez, 16, 0.3, 8, f.a, '#fff1d0');
    obx(gl, ...P3(f.F(0, f.D / 2 + 0.1), 0.3), 14, 3.4, 0.1, f.a, '#fff1d0');
    for (let k = -2; k <= 2; k++) flag(b, ...f.F(14 + k * 4, f.D / 2 + 7), 9, f.nx, f.nz, k % 2 ? 'gye' : 'ec');
    // piscina en la terraza de atrás
    const [qx, qz] = f.F(0, -f.D * 0.33);
    obx(b, qx, 9.8, qz, Math.min(24, f.L * 0.3), 0.12, 7, f.a, '#e6e2da');
    obx(b, qx, 9.9, qz, Math.min(22, f.L * 0.28), 0.06, 5.6, f.a, '#3fb6d3');
    return this.pack(g, b, bw, gl);
  }

  // ---------- World Trade Center Guayaquil ----------
  wtc() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.wtc, h = this.h;
    const r = this.h.ccw(this.N.wtc.slice());
    addPrism(bw, r, 0, 10, '#33506b', '#8e98a1');
    addPrism(b, r, 10, 10.8, '#d6dade', '#9aa3ab', { windows: false });
    const S = Math.min(24, f.D * 0.55), hs = [64, 56];
    [-1, 1].forEach((s, i) => {
      const u = s * f.L * 0.24;
      this.block(bw, f, u - S / 2, u + S / 2, -S / 2, S / 2, 10.8, hs[i], '#2e4a66', '#8e98a1');
      this.block(b, f, u - S / 2 - 0.4, u + S / 2 + 0.4, -S / 2 - 0.4, S / 2 + 0.4, hs[i], hs[i] + 1.2, '#d6dade', '#aab2b9', false);
      this.block(bw, f, u - S / 2 + 3, u + S / 2 - 3, -S / 2 + 3, S / 2 - 3, hs[i] + 1.2, hs[i] + 5, '#456a8c', '#c2c8cc');
      const [ax, az] = f.F(u, 0);
      b.addGeometry(PRIM.cyl6, M(ax, hs[i] + 9, az, 0.3, 8, 0.3), '#d6dade');
      gl.addGeometry(PRIM.sphere, M(ax, hs[i] + 13.2, az, 0.6, 0.6, 0.6), '#ff4a3a');
      // aristas claras
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [cx, cz] = f.F(u + su * S / 2, sv * S / 2); b.addGeometry(PRIM.box, M(cx, (10.8 + hs[i]) / 2, cz, 0.7, hs[i] - 10.8, 0.7, -f.a), '#c7ced4'); }
      twoSided(g, h, 'WORLD TRADE CENTER', S * 0.86, 2.4, { bg: '#16324f', sub: 'GUAYAQUIL' }, ax, hs[i] - 3, az, f.nx, f.nz, S / 2 + 0.2);
    });
    const [ex, ez] = f.F(0, f.D / 2 + 2.5);
    obx(b, ex, 5, ez, 16, 0.5, 5, f.a, '#d6dade');
    obx(gl, ...P3(f.F(0, f.D / 2 + 0.1), 0.3), 14, 4, 0.1, f.a, '#fff1d0');
    return this.pack(g, b, bw, gl);
  }

  // ---------- Gobierno Zonal (antiguo Ministerio del Litoral) ----------
  zonal() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.zonal, h = this.h;
    const r = this.h.ccw(this.N.zonal.slice());
    addPrism(bw, r, 0, 18, '#f2f0ea', '#a9a59c');
    addPrism(b, r, 18, 19.2, '#1f4f8f', '#b8b4ab', { windows: false });
    // pórtico de columnas a la calle
    const [px, pz] = f.F(0, f.D / 2 + 3);
    obx(b, px, 7, pz, 20, 0.8, 6.4, f.a, '#f6f4ee');
    for (let u = -9; u <= 9.1; u += 3) { const [cx, cz] = f.F(u, f.D / 2 + 5.6); b.addGeometry(PRIM.cyl8, M(cx, 3.5, cz, 0.8, 7, 0.8), '#f6f4ee'); }
    for (let k = 0; k < 3; k++) { const [sx, sz] = f.F(0, f.D / 2 + 6.6 + k * 0.6); obx(b, sx, 0, sz, 22, 0.6 - k * 0.2, 0.6, f.a, '#d6d1c6'); }
    obx(gl, ...P3(f.F(0, f.D / 2 + 0.1), 0.3), 12, 4, 0.1, f.a, '#fff1d0');
    g.add(h.put(h.sign('GOBIERNO ZONAL DE GUAYAQUIL', 18, 1.6, { bg: '#1f4f8f', sub: 'MINISTERIO DEL LITORAL' }), ...P3(f.F(0, f.D / 2 + 6.3), 8.4), f.nx, f.nz));
    flag(b, ...f.F(-14, f.D / 2 + 7), 14, f.nx, f.nz);
    flag(b, ...f.F(14, f.D / 2 + 7), 14, f.nx, f.nz, 'gye');
    return this.pack(g, b, bw, gl);
  }

  // ---------- Plaza Guayarte (Urdesa) ----------
  guayLayout() {
    const f = this.fr.guayarte, boxes = [];
    const COLS = ['#d1495b', '#00798c', '#edae49', '#30638e', '#3bb273', '#7768ae', '#f78154', '#e85d75'];
    // contenedores alrededor del borde, mirando al centro de la plaza
    const n = Math.max(2, Math.floor((f.L - 10) / 13));
    for (const side of [-1, 1]) for (let k = 0; k < n; k++) {
      const u = -((n - 1) * 13) / 2 + k * 13, v = side * (f.D / 2 - 4.5);
      boxes.push({ u, v, L: 12.2, W: 2.5, col: COLS[(k * 2 + (side > 0 ? 1 : 0)) % COLS.length], top: k % 2 === 0, side });
    }
    // si el contenedor se sale del predio (no es un rectángulo), se corre hacia el centro
    const inside = (r) => { for (let i = 0; i < 8; i += 2) if (!pointIn(r[i], r[i + 1], this.N.guayarte)) return false; return true; };
    this.guayBoxes = [];
    for (const c of boxes) {
      for (let dv = 0; dv < f.D * 0.3; dv += 1.5) {
        const v = c.v - c.side * dv, ring = f.rect(c.u - c.L / 2, c.u + c.L / 2, v - c.W / 2 - 0.1, v + c.W / 2 + 0.1);
        if (inside(ring)) { this.guayBoxes.push({ ...c, v, ring }); break; }
      }
    }
  }
  guayarte() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), f = this.fr.guayarte, h = this.h, R = rng(4242);
    addPrism(b, this.h.ccw(this.N.guayarte.slice()), 0, 0.12, '#c9a98a', '#c9a98a', { windows: false });
    for (const c of this.guayBoxes) {
      const [x, z] = f.F(c.u, c.v);
      const box = (y, col) => {
        obx(b, x, y, z, c.L, 2.6, c.W, f.a, col);
        for (let t = -c.L / 2 + 1; t < c.L / 2; t += 1.2) { const [rx, rz] = [x + f.tx * t, z + f.tz * t]; obx(b, rx, y + 0.1, rz, 0.12, 2.4, c.W + 0.08, f.a, col); }
      };
      box(0, c.col);
      // ventana de atención con toldo, hacia el centro
      const ix = x - f.nx * c.side * (c.W / 2 + 0.06), iz = z - f.nz * c.side * (c.W / 2 + 0.06);
      obx(gl, ix, 0.9, iz, c.L * 0.6, 1.1, 0.08, f.a, '#fff0c8');
      obx(b, ix - f.nx * c.side * 0.7, 2.2, iz - f.nz * c.side * 0.7, c.L * 0.7, 0.12, 1.4, f.a, '#f4f1ea');
      if (c.top) { box(2.62, c.col === '#edae49' ? '#30638e' : '#edae49'); obx(b, x, 5.25, z, c.L, 1, 0.1, f.a, '#9a9a96'); }
    }
    // mesas con sombrillas y luces colgadas
    const n = Math.max(3, Math.floor(f.L / 10));
    for (let k = 0; k < n; k++) for (const v of [-f.D * 0.12, f.D * 0.12]) {
      const [x, z] = f.F(-f.L * 0.38 + (k * f.L * 0.76) / (n - 1), v + (R() - 0.5) * 2);
      if (!pointIn(x, z, this.N.guayarte)) continue;
      b.addGeometry(PRIM.cyl8, M(x, 0.4, z, 1.2, 0.08, 1.2), '#f4f1ea');
      b.addGeometry(PRIM.cyl6, M(x, 1.3, z, 0.08, 2.6, 0.08), '#8a8a86');
      b.addGeometry(PRIM.cone8, M(x, 2.7, z, 3.2, 0.7, 3.2), ['#d1495b', '#00798c', '#edae49', '#3bb273'][k % 4]);
    }
    for (const s of [-1, 1]) {
      for (let k = 0; k <= 6; k++) {
        const [x, z] = f.F(-f.L * 0.42 + (k * f.L * 0.84) / 6, s * f.D * 0.3);
        const [x2, z2] = f.F(-f.L * 0.42 + ((k + 1) * f.L * 0.84) / 6, s * f.D * 0.3);
        if (!pointIn(x, z, this.N.guayarte)) continue;
        b.addGeometry(PRIM.cyl6, M(x, 2.5, z, 0.12, 5, 0.12), '#555a5f');
        if (k < 6 && pointIn(x2, z2, this.N.guayarte)) for (let t = 1; t < 6; t++) { const [lx, lz] = f.F(-f.L * 0.42 + ((k + t / 6) * f.L * 0.84) / 6, s * f.D * 0.3); gl.addGeometry(PRIM.sphere, M(lx, 4.6 - Math.sin((t / 6) * Math.PI) * 0.5, lz, 0.25, 0.25, 0.25), '#ffd27a'); }
      }
    }
    // pared con mural y el letrero
    let mu = -f.L / 2 + 2;
    while (mu < 0 && !(pointIn(...f.F(mu, f.D * 0.25), this.N.guayarte) && pointIn(...f.F(mu, -f.D * 0.25), this.N.guayarte))) mu += 2;
    const [mx, mz] = f.F(mu, 0);
    obx(b, mx, 0, mz, 0.5, 4, f.D * 0.5, f.a, '#f4f1ea');
    for (let k = 0; k < 6; k++) { const [qx, qz] = f.F(mu + 0.27, (k - 2.5) * f.D * 0.07); obx(b, qx, 0.4 + R() * 2, qz, 0.06, 1 + R(), 2 + R() * 3, f.a, ['#d1495b', '#00798c', '#edae49', '#7768ae', '#3bb273', '#f78154'][k]); }
    const [sx, sz] = f.F(0, f.D / 2 - 0.5);
    b.addGeometry(PRIM.box, M(sx, 3.5, sz, 0.4, 7, 0.4), '#2b2b2b');
    g.add(h.put(h.sign('GUAYARTE', 10, 2.4, { bg: '#d1495b', sub: 'PLAZA GASTRONÓMICA · URDESA' }), sx + f.nx * 0.3, 6.2, sz + f.nz * 0.3, f.nx, f.nz));
    return this.pack(g, b, null, gl);
  }

  // ---------- Plaza Triángulo ----------
  triangulo() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.triangulo, h = this.h;
    const r = this.triRing;
    addPrism(bw, r, 0, 8, '#f3efe6', '#a7a59e');
    addPrism(b, r, 8, 9.2, '#0f8b8d', '#b9b6ae', { windows: false });
    // vitrinas y portal alrededor
    const big = shrink(r, 1.06);
    addPrism(b, big, 3.4, 3.8, '#e9e4da', '#d9d3c6', { windows: false });
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, L = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]);
      if (L < 4) continue;
      const a = Math.atan2(r[j + 1] - r[i + 1], r[j] - r[i]), nx = (r[j + 1] - r[i + 1]) / L, nz = -(r[j] - r[i]) / L;
      obx(gl, (r[i] + r[j]) / 2 + nx * 0.06, 0.4, (r[i + 1] + r[j + 1]) / 2 + nz * 0.06, L * 0.85, 2.6, 0.1, a, '#ffe9c2');
      for (let t = 2; t < L - 1; t += 4.5) { const px = r[i] + (r[j] - r[i]) * (t / L) + nx * 2.6, pz = r[i + 1] + (r[j + 1] - r[i + 1]) * (t / L) + nz * 2.6; b.addGeometry(PRIM.box, M(px, 1.7, pz, 0.35, 3.4, 0.35), '#d8d2c4'); }
    }
    twoSided(g, h, 'PLAZA TRIÁNGULO', 16, 2.2, { bg: '#0f8b8d', sub: 'URDESA' }, ...P3(f.F(0, 0), 6.3), f.nx, f.nz, f.D * 0.39 + 0.3);
    // tótem triangular en la esquina
    const [tx, tz] = f.F(f.L * 0.38, f.D / 2 - 2);
    b.addGeometry(new THREE.CylinderGeometry(1.4, 1.4, 1, 3), M(tx, 5, tz, 1, 10, 1), '#0f8b8d');
    g.add(h.put(h.sign('PLAZA TRIÁNGULO', 1.8, 6, { bg: '#0f8b8d' }), tx + f.nx * 0.75, 5.5, tz + f.nz * 0.75, f.nx, f.nz));
    return this.pack(g, b, bw, gl);
  }

  // ---------- Parque triangular ----------
  parqueTriangular() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), f = this.fr.parqueTriangular, p = this.N.parqueTriangular;
    addPrism(b, this.h.ccw(p.slice()), 0, 0.25, '#bfb8aa', '#6a9a4c', { windows: false });
    const [cx, cz] = ringCentroid(p);
    b.addGeometry(PRIM.cyl16, M(cx, 0.45, cz, 4, 0.4, 4), '#e3ded3');
    b.addGeometry(PRIM.cyl16, M(cx, 0.66, cz, 3.4, 0.05, 3.4), '#5b9ac4');
    b.addGeometry(PRIM.cyl8, M(cx, 1.1, cz, 0.6, 1, 0.6), '#e3ded3');
    for (let i = 0; i < p.length; i += 2) {
      const x = p[i] + (cx - p[i]) * 0.3, z = p[i + 1] + (cz - p[i + 1]) * 0.3;
      if (Math.hypot(x - cx, z - cz) < 3.5) continue;
      tree(b, x, z, 1.1, i % 4 ? '#4f8a3f' : '#d76aa0');
      bench(b, x + (cx - x) * 0.4, z + (cz - z) * 0.4, Math.atan2(cz - z, cx - x) + Math.PI / 2);
    }
    gl.addGeometry(PRIM.sphere, M(cx + f.tx * 3, 3.8, cz + f.tz * 3, 0.4, 0.4, 0.4), '#fff2c8');
    b.addGeometry(PRIM.cyl6, M(cx + f.tx * 3, 1.8, cz + f.tz * 3, 0.12, 3.6, 0.12), '#3a3f44');
    return this.pack(g, b, null, gl);
  }

  // ---------- La Redonda (San Antonio María Claret) ----------
  redonda() {
    const g = new THREE.Group(), b = new Builder(), bw = new Builder(), gl = new Builder(), f = this.fr.redonda, h = this.h;
    const r = this.h.ccw(this.N.redonda.slice()), [cx, cz] = ringCentroid(r);
    addPrism(b, r, 0, 9, '#f1e7d2', '#a0522d', { windows: false });
    // ventanales de colores alrededor
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, L = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]); if (L < 2) continue;
      const a = Math.atan2(r[j + 1] - r[i + 1], r[j] - r[i]), nx = (r[j + 1] - r[i + 1]) / L, nz = -(r[j] - r[i]) / L;
      obx(gl, (r[i] + r[j]) / 2 + nx * 0.06, 3, (r[i + 1] + r[j + 1]) / 2 + nz * 0.06, Math.min(1.4, L * 0.5), 4.4, 0.08, a, ['#ffcf6b', '#7fb7ff', '#ff8a7a'][(i / 2) % 3]);
    }
    addPrism(b, shrink(r, 1.03), 9, 9.6, '#e2d6bc', '#a0522d', { windows: false });
    fanRoof(b, shrink(r, 1.04), 9.6, 10, '#a0522d');
    b.addGeometry(PRIM.cyl8, M(cx, 20.6, cz, 1.4, 2, 1.4), '#f1e7d2');
    b.addGeometry(PRIM.box, M(cx, 23.4, cz, 0.35, 3.6, 0.35), '#f6f2e8');
    b.addGeometry(PRIM.box, M(cx, 24.3, cz, 1.8, 0.35, 0.35, -f.a), '#f6f2e8');
    // campanario al lado de la entrada
    const [tx, tz] = f.F(f.L / 2 - 2, f.D / 2 + 1);
    obx(b, tx, 0, tz, 4.4, 20, 4.4, f.a, '#f1e7d2');
    obx(b, tx, 14, tz, 4.8, 0.4, 4.8, f.a, '#e2d6bc');
    for (const [su, sv] of [[1, 0], [0, 1]]) obx(b, tx, 15.4, tz, su ? 4.5 : 2, 3, sv ? 4.5 : 2, f.a, '#3a3530');
    b.addGeometry(PRIM.cone4, M(tx, 22, tz, 4.4, 4, 4.4, -f.a + Math.PI / 4), '#a0522d');
    b.addGeometry(PRIM.box, M(tx, 25.2, tz, 0.25, 2.6, 0.25), '#f6f2e8');
    b.addGeometry(PRIM.box, M(tx, 25.8, tz, 1.3, 0.25, 0.25, -f.a), '#f6f2e8');
    gl.addGeometry(PRIM.sphere, M(tx, 16, tz, 0.9, 1, 0.9), '#ffe9b0');
    // pórtico de entrada
    const [px, pz] = f.F(0, f.D / 2 + 2);
    obx(b, px, 5, pz, 9, 0.6, 4.4, f.a, '#e2d6bc');
    for (const s of [-1, 1]) { const [qx, qz] = f.F(s * 3.8, f.D / 2 + 3.8); b.addGeometry(PRIM.cyl8, M(qx, 2.5, qz, 0.6, 5, 0.6), '#f6f2e8'); }
    obx(b, ...P3(f.F(0, f.D / 2 + 0.05), 0), 3.2, 4.4, 0.12, f.a, '#6b4a2e');
    g.add(h.put(h.sign('PARROQUIA SAN ANTONIO MARÍA CLARET', 8.6, 0.9, { bg: '#6b4a2e', fg: '#f6ecd6', sub: 'LA REDONDA · URDESA' }), ...P3(f.F(0, f.D / 2 + 4.25), 5.9), f.nx, f.nz));
    return this.pack(g, b, bw, gl);
  }

  // ---------- El Portón de Las Lomas ----------
  porton(P) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    const y0 = this.portonY || 0, px = -P.uz, pz = P.ux, d = P.w / 2 + 1.8, a = Math.atan2(pz, px);
    const STONE = '#9b8f7d', WHITE = '#f3efe6';
    for (const s of [-1, 1]) {
      const x = P.x + px * d * s, z = P.z + pz * d * s;
      b.addGeometry(PRIM.box, M(x, y0 + 3.2, z, 2.4, 6.4, 2.4, -a), STONE);
      b.addGeometry(PRIM.box, M(x, y0 + 6.6, z, 2.9, 0.5, 2.9, -a), WHITE);
      gl.addGeometry(PRIM.sphere, M(x, y0 + 7.3, z, 0.6, 0.7, 0.6), '#fff2c8');
      // muros bajos a los lados
      obx(b, x + px * s * 5, y0, z + pz * s * 5, 8, 2.2, 0.5, a, STONE);
    }
    // arco con tejado
    obx(b, P.x, y0 + 6.9, P.z, d * 2 + 2.4, 1.4, 1.2, a, WHITE);
    b.addGeometry(HIP, M(P.x, y0 + 8.3, P.z, d * 2 + 3.2, 1.2, 2, -a), '#a0522d');
    twoSided(g, h, 'EL PORTÓN DE LAS LOMAS', d * 1.6, 1.1, { bg: '#5e4a36', fg: '#f6ecd6' }, P.x, y0 + 7.6, P.z, -P.ux, -P.uz, 0.62);
    // garita con ventana encendida y pluma levantada
    const gx = P.x + px * (d + 4.5) - P.ux * 3, gz = P.z + pz * (d + 4.5) - P.uz * 3;
    obx(b, gx, y0, gz, 3.2, 2.9, 3.2, a, WHITE);
    b.addGeometry(HIP, M(gx, y0 + 2.9, gz, 4, 1.1, 4, -a), '#a0522d');
    obx(gl, gx - P.ux * 1.62, y0 + 1.1, gz - P.uz * 1.62, 2.2, 1, 0.06, a, '#fff2c8');
    const bx = P.x + px * (d - 0.6) - P.ux * 2, bz = P.z + pz * (d - 0.6) - P.uz * 2;
    b.addGeometry(PRIM.box, M(bx - px * 2.4, y0 + 3, bz - pz * 2.4, 5.4, 0.2, 0.2, -a, 0, -0.9), '#d0342c');
    for (let k = 0; k < 3; k++) b.addGeometry(PRIM.box, M(bx - px * (1.2 + k * 1.4), y0 + 2.3 + k * 1.1, bz - pz * (1.2 + k * 1.4), 0.5, 0.22, 0.22, -a, 0, -0.9), '#ffffff');
    // jardineras con palmas
    for (const s of [-1, 1]) palm(b, P.x + px * (d + 2) * s + P.ux * 4, P.z + pz * (d + 2) * s + P.uz * 4, 0.9);
    g.position.y = 0;
    return this.pack(g, b, null, gl);
  }
}

// piezas que reusan otros barrios (norte4.js)
export { HIP, VAULT, P3, rng, ringCentroid, pointIn, shrink, obx, fanRoof, frame, figure, tree, palm, bench, parkedCar, flag, twoSided };
