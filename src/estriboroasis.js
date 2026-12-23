// El Parque Oasis de Estribor y la casa de al lado (arte original, formas simplificadas). Todo sale de la foto
// aérea que mandó Oswaldo, ajustada al mapa en pipeline/estribor-oasis.json (places.celeste.estribor.parque y .casa):
//  - el parque: el césped entre el parterre de los ficus y el malecón, los senderos, las jardineras redondas, la
//    glorieta de techo oscuro, los juegos para niños, las palmas reales, los olivos negros, los guayacanes (los más
//    florecidos de amarillo) y los ficus grandes del parterre de enfrente, con los carros parqueados en la calle.
//  - la casa: la de los renders (frente, esquina, lateral, ingreso, las dos de atrás y la toma nocturna), sin carros
//    en el garaje: dos losas gruesas en L con vuelos grandes, aletas y paneles de lamas de madera, la piedra laja del
//    garaje y del ingreso, el vidrio de marcos negros, las jardineras con enredaderas, el cobogó de greca hacia el
//    parque sobre el zócalo, la terraza de madera del fondo con el comedor y la hamaca, y la cerca de listones.
import * as THREE from 'three';
import { Builder, PRIM, M, addFlatPolygon } from './geom.js';
import { glowMat, NIGHT, poolMat } from './fx.js';
import { heightAt } from './terrain.js';
import { rng, obx, bench, lamp, parkedCar, palm } from './oeste.js';
import { face } from './celestemuros.js';

const TAU = Math.PI * 2;
const CARS = ['#f2f2ee', '#1f2a36', '#9aa3ab', '#7a1f24', '#2b4c7e', '#d9d6cf', '#3d4a3f'];
const pairs = (f) => { const o = []; for (let i = 0; i + 1 < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const pointIn = (x, z, f) => {
  let c = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], zi = f[i + 1], xj = f[j], zj = f[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};

// ---------- los árboles ----------
// palma real: tronco gris claro, liso y alto, con la panza abajo, el capitel verde y las hojas largas
export function royalPalm(b, x, y, z, s = 1, r = Math.random) {
  const H = 13 * s;
  b.addGeometry(PRIM.cyl8, M(x, y + H * 0.2, z, 0.62 * s, H * 0.4, 0.62 * s), '#c3bdb0');
  b.addGeometry(PRIM.cyl8, M(x, y + H * 0.65, z, 0.46 * s, H * 0.7, 0.46 * s), '#cbc6ba');
  b.addGeometry(PRIM.cyl8, M(x, y + H + 1.2 * s, z, 0.5 * s, 2.4 * s, 0.5 * s), '#6f9a4a');
  const top = y + H + 2.4 * s, n = 10;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + r() * 0.3, t = k % 3 === 0 ? 0.25 : -0.35 - r() * 0.3;
    b.addGeometry(PRIM.box, M(x + Math.cos(a) * 2.0 * s, top + Math.sin(t) * 2 * s, z + Math.sin(a) * 2.0 * s, 4.4 * s, 0.12, 0.85 * s, -a, 0, t), k % 2 ? '#4f8a3a' : '#5d9842');
  }
}
// olivo negro: tronco corto y la copa en pisos planos, verde oscuro
export function olivoNegro(b, x, y, z, s = 1) {
  b.addGeometry(PRIM.cyl6, M(x, y + 1.3 * s, z, 0.4 * s, 2.6 * s, 0.4 * s), '#4a3d33');
  const tiers = [[2.6, 8.4, '#2f5a2c'], [3.5, 7.6, '#335f2e'], [4.4, 6.4, '#3a6a33'], [5.2, 4.6, '#3f7036']];
  for (const [h, w, c] of tiers) b.addGeometry(PRIM.ico, M(x, y + h * s, z, w * s, 0.55 * s, w * s, x * 0.37), c);
  b.addGeometry(PRIM.box, M(x, y + 3.3 * s, z, 0.16 * s, 1.6 * s, 3.2 * s, x), '#4a3d33');
}
// guayacán: tronco torcido gris y la copa redonda; florecido, toda amarilla y con la alfombra de flores abajo
export function guayacan(b, x, y, z, s = 1, flor = true) {
  b.addGeometry(PRIM.cyl6, M(x, y + 1.6 * s, z, 0.32 * s, 3.2 * s, 0.32 * s, 0, 0.08, 0.06), '#7d7468');
  const c1 = flor ? '#f2c81e' : '#5f8f3a', c2 = flor ? '#e6b512' : '#527f33';
  b.addGeometry(PRIM.ico, M(x, y + 4.6 * s, z, 5.4 * s, 3.4 * s, 5.4 * s, x), c1);
  b.addGeometry(PRIM.ico, M(x + 1.2 * s, y + 5.4 * s, z - 0.8 * s, 3.4 * s, 2.4 * s, 3.4 * s, z), c2);
  if (flor) b.addGeometry(PRIM.cyl16, M(x, y + 0.03, z, 6.5 * s, 0.03, 6.5 * s), '#e9c43a');
}
// ficus grande: tronco grueso y una copa ancha, muy tupida y oscura
export function ficusGrande(b, x, y, z, s = 1) {
  b.addGeometry(PRIM.cyl8, M(x, y + 1.5 * s, z, 1.0 * s, 3 * s, 1.0 * s), '#6e6457');
  b.addGeometry(PRIM.ico, M(x, y + 5.8 * s, z, 10.5 * s, 6.4 * s, 10.5 * s, x), '#2c5a2a');
  b.addGeometry(PRIM.ico, M(x + 1.5 * s, y + 7.4 * s, z + 1 * s, 7.4 * s, 4.6 * s, 7.4 * s, z), '#356b30');
}

// ---------- el Parque Oasis ----------
export function estParque(ce, Pq) {
  const g = new THREE.Group(), b = new Builder(), gl = new Builder(), low = ce.north.lowSpec, r = rng(2080);
  const H = (x, z) => heightAt(x, z);
  // los senderos (el de tierra que baja hacia el malecón, de color más oscuro)
  Pq.sen.forEach((f, si) => {
    const P = pairs(f), col = si === 1 ? '#b8a27f' : '#ddd3bf', wd = si === 1 ? 1.6 : 2.0;
    for (let i = 0; i + 1 < P.length; i++) {
      const [x1, z1] = P[i], [x2, z2] = P[i + 1], l = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      obx(b, mx, H(mx, mz) - 0.02, mz, l + wd * 0.6, 0.07, wd, a, col);
      // bancas y faroles a los lados
      const nx = -Math.sin(a), nz = Math.cos(a);
      for (let t = 4; t < l - 2; t += low ? 18 : 11) {
        const s = (i + Math.round(t)) % 2 ? 1 : -1, x = x1 + ((x2 - x1) * t) / l + nx * s * (wd / 2 + 0.8), z = z1 + ((z2 - z1) * t) / l + nz * s * (wd / 2 + 0.8);
        if (!pointIn(x, z, Pq.p)) continue;
        if ((i + si) % 2) bench(b, x, H(x, z), z, a); else lamp(b, gl, x, H(x, z), z, 4.2);
      }
    }
  });
  // las jardineras redondas con su bordillo
  for (const [x, z] of pairs(Pq.jard)) {
    const y = H(x, z);
    b.addGeometry(PRIM.cyl16, M(x, y + 0.2, z, 3.6, 0.4, 3.6), '#e3dccd');
    b.addGeometry(PRIM.cyl16, M(x, y + 0.25, z, 3.1, 0.42, 3.1), '#4f8a3a');
    b.addGeometry(PRIM.sphere, M(x, y + 0.9, z, 1.6, 1.1, 1.6), '#3e7a35');
  }
  // la glorieta: losa, columnas, techo oscuro a cuatro aguas y las mesas de adentro
  {
    const [cx, cz, ga, L, D] = Pq.glo, ca = Math.cos(ga), sa = Math.sin(ga), y = H(cx, cz);
    const P = (u, v, yy) => [cx + u * ca - v * sa, yy, cz + u * sa + v * ca], X = (u, v) => cx + u * ca - v * sa, Z = (u, v) => cz + u * sa + v * ca;
    obx(b, cx, y - 0.1, cz, L + 1, 0.3, D + 1, ga, '#d4cbb8');
    for (const u of [-L / 2 + 0.5, 0, L / 2 - 0.5]) for (const v of [-D / 2 + 0.5, D / 2 - 0.5]) obx(b, X(u, v), y + 0.2, Z(u, v), 0.45, 3.2, 0.45, ga, '#efe9dc');
    obx(b, cx, y + 3.4, cz, L + 0.4, 0.35, D + 0.4, ga, '#6d5a47');
    const ye = y + 3.75, rise = 2.2, e = 1.0, u0 = -L / 2 - e, u1 = L / 2 + e, v0 = -D / 2 - e, v1 = D / 2 + e, d = (v1 - v0) / 2;
    face(b, [P(u0, v0, ye), P(u1, v0, ye), P(u1 - d, 0, ye + rise), P(u0 + d, 0, ye + rise)], '#4a4d50');
    face(b, [P(u0, v1, ye), P(u1, v1, ye), P(u1 - d, 0, ye + rise), P(u0 + d, 0, ye + rise)], '#4a4d50');
    face(b, [P(u0, v0, ye), P(u0, v1, ye), P(u0 + d, 0, ye + rise)], '#55585b');
    face(b, [P(u1, v0, ye), P(u1, v1, ye), P(u1 - d, 0, ye + rise)], '#55585b');
    for (const u of [-3.5, 0, 3.5]) {
      obx(b, X(u, 0), y + 0.8, Z(u, 0), 2.2, 0.08, 1.0, ga, '#8a6a4a');
      obx(b, X(u, 0), y + 0.2, Z(u, 0), 0.2, 0.6, 0.2, ga, '#5a5d60');
      for (const v of [-1, 1]) obx(b, X(u, v), y + 0.2, Z(u, v), 2.2, 0.28, 0.35, ga, '#8a6a4a');
    }
    gl.addGeometry(PRIM.sphere, M(cx, y + 3.2, cz, 0.4, 0.4, 0.4), '#fff1c8');
  }
  // los juegos para niños: piso de caucho, la torre con su resbaladera, los columpios y el sube y baja
  {
    const [jx, jz] = Pq.juegos, y = H(jx, jz);
    b.addGeometry(PRIM.cyl16, M(jx, y + 0.03, jz, 13, 0.06, 11), '#b5553a');
    obx(b, jx - 2, y, jz, 1.8, 1.6, 1.8, 0, '#2f74b5');
    obx(b, jx - 2, y + 1.6, jz, 2.0, 0.12, 2.0, 0, '#f2c230');
    b.addGeometry(PRIM.cone4, M(jx - 2, y + 3.3, jz, 2.6, 1.2, 2.6, Math.PI / 4), '#d0342c');
    for (const dx of [-0.85, 0.85]) for (const dz of [-0.85, 0.85]) obx(b, jx - 2 + dx, y + 1.6, jz + dz, 0.12, 1.2, 0.12, 0, '#2f74b5');
    b.addGeometry(PRIM.box, M(jx - 2, y + 0.85, jz + 2.4, 0.8, 0.08, 3.2, 0, -0.5), '#f2c230');
    // columpios
    for (const dz of [-1.4, 1.4]) { b.addGeometry(PRIM.box, M(jx + 2.4, y + 1.2, jz + dz, 0.1, 2.6, 0.1, 0, 0, 0.25), '#c9302c'); b.addGeometry(PRIM.box, M(jx + 3.6, y + 1.2, jz + dz, 0.1, 2.6, 0.1, 0, 0, -0.25), '#c9302c'); }
    obx(b, jx + 3, y + 2.4, jz, 0.12, 0.12, 3.2, 0, '#c9302c');
    for (const dz of [-0.6, 0.6]) { obx(b, jx + 3, y + 0.55, jz + dz, 0.5, 0.06, 0.3, 0, '#222'); obx(b, jx + 3, y + 0.6, jz + dz, 0.03, 1.8, 0.03, 0, '#777'); }
    obx(b, jx + 0.5, y + 0.3, jz - 3.2, 3.4, 0.1, 0.3, 0, '#3f9a4a');
    obx(b, jx + 0.5, y, jz - 3.2, 0.3, 0.35, 0.3, 0, '#f2c230');
  }
  // los árboles: palmas reales, olivos negros, guayacanes y los ficus del parterre
  for (const [x, z] of pairs(Pq.palmas)) royalPalm(b, x, H(x, z), z, 0.9 + r() * 0.3, r);
  for (const [x, z] of pairs(Pq.olivos)) olivoNegro(b, x, H(x, z), z, 0.85 + r() * 0.3);
  for (let i = 0; i + 2 < Pq.guay.length; i += 3) { const x = Pq.guay[i], z = Pq.guay[i + 1]; guayacan(b, x, H(x, z), z, 0.85 + r() * 0.3, !!Pq.guay[i + 2]); }
  // el parterre de enfrente: césped de bordillo a bordillo (tapa la acera de la isla) y los ficus encima, con su sombra de hojas
  if (Pq.parterre) addFlatPolygon(b, Pq.parterre, 0.19, '#5e9a43', H);
  for (const [x, z] of pairs(Pq.ficus)) {
    b.addGeometry(PRIM.cyl16, M(x, H(x, z) + 0.2, z, 3.4, 0.02, 3.4), '#4c8236');
    ficusGrande(b, x, H(x, z) + 0.19, z, 0.8 + r() * 0.2);
  }
  // los carros parqueados en la calle del lado del parque (en paralelo)
  {
    const P = pairs(Pq.parq), [ax, az] = P[0], [bx, bz] = P[P.length - 1], a = Math.atan2(bz - az, bx - ax);
    P.forEach(([x, z], i) => { if (i === 1 || (low && i % 2)) return; parkedCar(b, x, H(x, z), z, a, CARS[i % CARS.length]); });
  }
  // el letrero del parque, mirando hacia la calle
  {
    const P = pairs(Pq.sen[1]), [x, z] = P[0], [x2, z2] = P[1], l = Math.hypot(x - x2, z - z2), nx = (x - x2) / l, nz = (z - z2) / l;
    const sx = x - nz * 3.2, sz = z + nx * 3.2, sy = H(sx, sz), a = Math.atan2(nz, nx) + Math.PI / 2;
    obx(b, sx, sy, sz, 4.6, 1.1, 0.5, a, '#e8e3d8');
    g.add(ce.h.put(ce.h.sign('PARQUE OASIS', 4.2, 0.8, { bg: '#2f6b45', fg: '#ffffff', sub: 'ESTRIBOR' }), sx + nx * 0.27, sy + 0.6, sz + nz * 0.27, nx, nz));
  }
  if (b.idx.length) g.add(ce.mesh(b));
  if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
  return g;
}

// ---------- la casa junto al Parque Oasis ----------
// Rehecha según las siete imágenes que mandó Oswaldo (fachada frontal, esquina, lateral, ingreso, las dos de atrás y la
// toma nocturna), sin carros en el garaje. Las superficies llevan texturas dibujadas aquí mismo (piedra laja, lamas de
// madera, cobogó de greca, adoquín con juntas de césped, microcemento y vidrio con reflejo de árboles) y las plantas son
// hojas con su forma recortada. De noche no hay luces reales: cada vértice guarda cuánta luz le llega de los focos de la
// lista (bañadores al pie de las aletas, apliques de la piedra, focos de los aleros, estacas del jardín y la tira bajo el
// zócalo) y brilla con su propio color teñido de ámbar, como en la toma nocturna.

// ---------- texturas (una sola vez, en un canvas) ----------
const TEX = {};
function ctex(key, w, h, draw) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h, rng(key.length * 7919 + w * 31 + h));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return (TEX[key] = t);
}
// ruido suave que se repite cada n celdas (para que la textura no tenga costura)
function vnoise(r, n) {
  const g = new Float32Array(n * n);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const at = (x, y) => g[(((y % n) + n) % n) * n + (((x % n) + n) % n)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
const pix = (g, W, H, fn) => {
  const img = g.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, c = fn(x, y);
    d[i] = Math.max(0, Math.min(255, c[0])); d[i + 1] = Math.max(0, Math.min(255, c[1])); d[i + 2] = Math.max(0, Math.min(255, c[2])); d[i + 3] = c.length > 3 ? c[3] : 255;
  }
  g.putImageData(img, 0, 0);
};
// microcemento: gris casi blanco con manchas suaves (se multiplica por el color de cada pieza)
const texCemento = () => ctex('cemento', 256, 256, (g, W, H, r) => {
  const n1 = vnoise(r, 6), n2 = vnoise(r, 32);
  pix(g, W, H, (x, y) => { const v = (0.85 + 0.09 * n1((x / W) * 6, (y / H) * 6) + 0.05 * n2((x / W) * 32, (y / H) * 32) + (r() - 0.5) * 0.035) * 255; return [v, v, v]; });
});
// piedra laja: lajas irregulares de tonos arena, ocre y gris con la junta oscura (tile de 1.5 m)
const texPiedra = () => ctex('piedra', 384, 384, (g, W, H, r) => {
  const N = 40, P = [], pal = [[182, 164, 140], [160, 142, 118], [196, 180, 156], [142, 126, 106], [174, 150, 116], [152, 140, 126], [188, 166, 132], [130, 118, 102]];
  for (let i = 0; i < N; i++) P.push([r() * W, r() * H, pal[Math.floor(r() * pal.length)], 0.88 + r() * 0.24, 0.6 + r() * 0.8]);
  const n = vnoise(r, 48);
  pix(g, W, H, (x, y) => {
    let d1 = 1e9, d2 = 1e9, k1 = 0;
    for (let i = 0; i < N; i++) {
      let dx = Math.abs(x - P[i][0]); dx = Math.min(dx, W - dx);
      let dy = Math.abs(y - P[i][1]); dy = Math.min(dy, H - dy);
      const q = (dx * dx) * P[i][4] + (dy * dy) / P[i][4];
      if (q < d1) { d2 = d1; d1 = q; k1 = i; } else if (q < d2) d2 = q;
    }
    const e = Math.sqrt(d2) - Math.sqrt(d1), gr = (r() - 0.5) * 18 + (n((x / W) * 48, (y / H) * 48) - 0.5) * 26;
    if (e < 2.6) return [78 + gr * 0.3, 70 + gr * 0.3, 62 + gr * 0.3];
    const [c, t] = [P[k1][2], P[k1][3]], sh = t * (e < 7 ? 0.78 + 0.22 * ((e - 2.6) / 4.4) : 1) * (1.04 - 0.1 * Math.min(1, Math.sqrt(d1) / 60));
    return [c[0] * sh + gr, c[1] * sh + gr, c[2] * sh + gr];
  });
});
// lamas de madera: seis listones por tile (0.45 m) con la junta oscura entre ellos; con hueco = transparente
const texLamas = (hueco) => ctex(hueco ? 'listones' : 'lamas', 256, 256, (g, W, H, r) => {
  const B = 6, bw = W / B, n8 = vnoise(r, 8), n64 = vnoise(r, 64), tone = Array.from({ length: B }, () => [0.88 + r() * 0.22, r() * 6]);
  pix(g, W, H, (x, y) => {
    const b = Math.floor(x / bw), lx = x - b * bw, gap = hueco ? bw * 0.36 : 6;
    if (lx < gap) return hueco ? [40, 26, 18, 0] : [46, 29, 19];
    const [t, ph] = tone[b];
    const grain = 0.9 + 0.08 * Math.sin(Math.PI * 2 * ((y / H) * 7) + 3 * n8((x / W) * 8 + b, (y / H) * 8) + ph) + 0.08 * (n64((x / W) * 64, (y / H) * 64) - 0.5);
    const e = lx < gap + 3 ? 0.74 : lx > bw - 3 ? 1.07 : 1, k = t * grain * e;
    return [176 * k, 106 * k, 60 * k, 255];
  });
});
// cobogó de greca: bloques de 33 cm con su marco y la espiral cuadrada; lo demás, hueco
const texCobogo = () => ctex('cobogo', 256, 256, (g, W, H, r) => {
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#d2ccc1'; g.lineWidth = 10; g.lineCap = 'square'; g.lineJoin = 'miter';
  const s = 128, q = (a) => 6 + a * 16.6;
  for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) {
    const ox = bx * s, oy = by * s, P = (a, b) => [ox + q(a), oy + q(b)];
    g.strokeRect(ox + 5, oy + 5, s - 10, s - 10);
    g.beginPath();
    const path = [[0, 2], [5, 2], [5, 5], [2, 5], [2, 3.6], [3.6, 3.6]];
    path.forEach(([a, b], i) => { const [px, py] = P(a, b); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
    g.stroke();
  }
  const img = g.getImageData(0, 0, W, H), d = img.data, n = vnoise(r, 32);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const p = i / 4, k = 0.86 + 0.14 * n(((p % W) / W) * 32, (Math.floor(p / W) / H) * 32) + (r() - 0.5) * 0.06;
    d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
});
// adoquín cuadrado de 60 cm con las juntas de césped
const texAdoquin = () => ctex('adoquin', 256, 256, (g, W, H, r) => {
  const n = vnoise(r, 32), cell = W / 2;
  pix(g, W, H, (x, y) => {
    const lx = x % cell, ly = y % cell;
    if (lx < 11 || ly < 11) { const k = 0.75 + r() * 0.45; return [86 * k, 132 * k, 58 * k]; }
    const k = 0.9 + 0.1 * n((x / W) * 32, (y / H) * 32) + (r() - 0.5) * 0.05 - (lx < 14 || ly < 14 ? 0.12 : 0);
    return [206 * k, 200 * k, 188 * k];
  });
});
// vidrio: reflejo del cielo arriba y de los árboles en la franja del medio, oscuro abajo
const texVidrio = () => ctex('vidrio', 256, 256, (g, W, H, r) => {
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#8a9aa2'); grd.addColorStop(0.3, '#5d6d74'); grd.addColorStop(1, '#2a3438');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.filter = 'blur(7px)';
  for (let k = 0; k < 18; k++) {
    g.fillStyle = `rgba(${30 + r() * 20},${46 + r() * 26},${34 + r() * 14},${0.55 + r() * 0.3})`;
    g.beginPath(); g.ellipse(r() * W, H * (0.38 + r() * 0.4), 18 + r() * 34, 22 + r() * 40, 0, 0, Math.PI * 2); g.fill();
  }
  g.filter = 'none';
  g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(W * 0.62, 0, W * 0.08, H);
});
// enredadera colgante: un montón de hojitas arriba y las tiras que caen, de largo distinto
const texEnredadera = () => ctex('enredadera', 128, 256, (g, W, H, r) => {
  g.clearRect(0, 0, W, H);
  const leaf = (x, y, s) => { g.fillStyle = `hsl(${88 + r() * 28},${42 + r() * 20}%,${24 + r() * 22}%)`; g.beginPath(); g.ellipse(x, y, s, s * 0.7, r() * 3, 0, Math.PI * 2); g.fill(); };
  for (let k = 0; k < 46; k++) {
    let x = r() * W; const len = H * (0.3 + Math.pow(r(), 0.7) * 0.68), ph = r() * 6;
    for (let t = 6; t < len; t += 3.2) { const xx = x + Math.sin(t * 0.035 + ph) * 3; leaf(((xx % W) + W) % W, t, 2.4 + r() * 2.2 * (1 - (t / H) * 0.5)); }
  }
  for (let k = 0; k < 140; k++) leaf(r() * W, r() * 26, 3 + r() * 3.5);
});
// hoja de plátano: larga, con la vena del medio clara y los cortes del viento en el borde (base abajo, punta arriba)
const texPlatano = () => ctex('platano', 64, 256, (g, W, H, r) => {
  const cuts = Array.from({ length: 22 }, () => [r() * H * 0.9 + H * 0.05, r() < 0.5 ? -1 : 1, 0.45 + r() * 0.7]);
  pix(g, W, H, (x, y) => {
    const t = 1 - y / H, half = 29 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.97)), 0.5) * Math.min(1, t / 0.05), dx = x - 31.5, ax = Math.abs(dx);
    if (ax > half) return [0, 0, 0, 0];
    for (const [yc, sd, sl] of cuts) if (Math.sign(dx) === sd && ax > 3 && Math.abs(y - yc - ax * sl) < 0.9) return [0, 0, 0, 0];
    if (ax < 1.6) return [210, 222, 150, 255];
    const k = (0.9 + 0.08 * Math.sin((y + ax * 0.9) * 1.1)) * (ax > half - 1.5 ? 0.82 : 1) * (1.05 - 0.2 * (ax / 30));
    return [128 * k, 184 * k, 78 * k, 255];
  });
});
// hoja de oreja de elefante: corazón con la punta abajo y las venas que salen del pecíolo (arriba)
const texOreja = () => ctex('oreja', 128, 128, (g, W, H) => {
  pix(g, W, H, (x, y) => {
    const px = (x - 64) / 58, py = (H - y) / H; // py: 1 arriba (el pecíolo), 0 la punta
    const yy = 1 - py, w = Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, yy * 0.95 + 0.08))), 0.7) * (1 - 0.55 * Math.max(0, yy - 0.55));
    if (Math.abs(px) > w || (yy < 0.16 && Math.abs(px) < (0.16 - yy) * 2.2)) return [0, 0, 0, 0];
    const ang = Math.atan2(px, yy + 0.05), vein = Math.pow(Math.abs(Math.cos(ang * 7)), 30) > 0.5 || Math.abs(px) < 0.025;
    const k = 0.92 + 0.08 * (1 - Math.abs(px));
    return vein ? [120, 190, 96, 255] : [56 * k, 132 * k, 52 * k, 255];
  });
});
// los rayos que el bañador deja en el alero por entre las lamas
const texRayos = () => ctex('rayos', 128, 128, (g, W, H) => {
  pix(g, W, H, (x, y) => {
    const dx = x - 64, dy = y - 64, rr = Math.hypot(dx, dy) / 64, ang = Math.atan2(dy, dx);
    const a = (0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(ang * 9)), 5)) * Math.pow(Math.max(0, 1 - rr), 1.7);
    return [255, 255, 255, a * 255];
  });
});

// el material de cada textura: la luz de noche sale del atributo aWash (x = fuerza; y = 1 si es la luz de adentro, ámbar)
const MATS = {};
function casaMat(key, map, alpha = false) {
  if (MATS[key]) return MATS[key];
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: alpha ? 0.5 : 0, side: alpha ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = NIGHT;
    sh.vertexShader = 'attribute vec2 aWash;\nvarying vec2 vWash;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWash = aWash;');
    sh.fragmentShader = 'uniform float uNight;\nvarying vec2 vWash;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float lumW = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  vec3 washC = vWash.y > 0.5 ? vec3(1.0, 0.64, 0.3) * (0.7 + 0.9 * lumW) : diffuseColor.rgb * vec3(1.75, 1.25, 0.8);
  totalEmissiveRadiance += washC * vWash.x * uNight;`);
  };
  m.customProgramCacheKey = () => 'gye-casaoasis-4' + (alpha ? 'a' : 'o');
  return (MATS[key] = m);
}
let RAYS = null;
function raysMat() {
  if (RAYS) return RAYS;
  RAYS = new THREE.MeshBasicMaterial({ map: texRayos(), color: '#ffc27a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  RAYS.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = NIGHT;
    sh.fragmentShader = 'uniform float uNight;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= uNight * 0.85;');
  };
  RAYS.customProgramCacheKey = () => 'gye-casaoasis-rayos';
  return RAYS;
}

// marco: o = el filo del frente del techo, u a lo largo del frente hacia el garaje (este), v hacia el fondo (sur), h desde
// el piso del garaje. Desde la calle se ve el garaje a la izquierda y el lado del parque, con el cobogó, a la derecha.
export const CASA_CUERPO = [-6.8, 6.0, 0, 27.6]; // u0, u1, v0, v1 del cuerpo (para el sólido)
export function estCasa(ce, C) {
  const g = new THREE.Group(), low = ce.north.lowSpec, r = rng(3377);
  const [ox, oz] = C.o, [ux, uz] = C.u, vx = -uz, vz = ux;
  const X = (u, v) => ox + ux * u + vx * v, Z = (u, v) => oz + uz * u + vz * v;
  const y = Math.min(...[[-7, -2], [6.5, -2], [6.5, 30], [-7, 30], [0, 14]].map(([u, v]) => heightAt(X(u, v), Z(u, v)))) + 0.05;
  const SEG = low ? 1.6 : 0.42; // tamaño de la malla en las caras que se iluminan de noche
  // los grupos, uno por textura; cada uno guarda su luz de noche por vértice
  const G = {};
  const grp = (k, map, alpha, sh = true) => (G[k] = { b: new Builder(), w: [], map, alpha, sh });
  grp('plain', texCemento()); grp('piedra', texPiedra()); grp('lamas', texLamas(false)); grp('adoquin', texAdoquin()); grp('vidrio', texVidrio());
  grp('cobogo', texCobogo(), true, false); grp('listones', texLamas(true), true, false); grp('enred', texEnredadera(), true, false);
  grp('platano', texPlatano(), true, false); grp('oreja', texOreja(), true, false);
  const gl = new Builder(), pl = new Builder(), ry = new Builder();

  // ---------- los focos de la noche (en el marco de la casa) ----------
  // [u, v, h, tipo, fuerza, radio]: 0 bañador que sube, 1 aplique de pared (luz arriba y abajo), 2 foco del alero que baja
  const LUZ = [];
  const luz = (u, v, h, t, k = 1, rr = 0.6) => LUZ.push([u, v, h, t, k, rr]);
  const lightAt = (u, v, h) => {
    let s = 0;
    for (const [lu, lv, lh, t, k, rr] of LUZ) {
      const du = u - lu, dv = v - lv, d2 = du * du + dv * dv, dh = h - lh;
      if (d2 > 30) continue;
      if (t === 0) { if (dh < -0.25) continue; s += k * Math.exp(-d2 / (rr * rr)) * (0.3 + 0.7 * Math.exp(-Math.max(0, dh) / 2.4)); }
      else if (t === 1) { const sp = 0.2 + 0.34 * Math.abs(dh); s += k * Math.exp(-d2 / (sp * sp)) * Math.exp(-Math.abs(dh) / 1.5) * (Math.abs(dh) < 0.12 ? 0.4 : 1); }
      else { if (dh > 0.05) continue; const sp = rr + 0.32 * -dh; s += k * Math.exp(-d2 / (sp * sp)) * Math.exp(dh / 3.2); }
    }
    return Math.min(1.25, s);
  };
  // cómo se ilumina cada pieza: nada, una luz pareja, la de adentro (ámbar) o la de los focos de la lista
  const NO = null, K = (k) => () => [k, 0], ADENTRO = (k) => () => [k, 1], FOCOS = (s = 1, base = 0) => (u, v, h) => [Math.min(1.3, base + s * lightAt(u, v, h)), 0];
  const ZOCALO = (u, v, h) => [Math.min(1.3, 0.9 * Math.exp(-Math.max(0, 0.4 - h) / 0.16) + lightAt(u, v, h) * 0.6), 0]; // la tira de luz bajo el borde del zócalo
  const pend = []; // la luz se calcula al final, cuando la lista de focos está completa
  const wash = (Gk, i0, L) => pend.push([Gk, i0, Gk.b.count, L]);
  const _c = new THREE.Color();
  // caja en el marco de la casa: u0..u1, v0..v1, h0..h1, con su textura a escala sc = [ancho, alto] en metros por tile
  const tbox = (Gk, u0, u1, v0, v1, h0, h1, col, sc = [3, 3], L = NO, mask = 63) => {
    const B = Gk.b, i0 = B.count, c = _c.set(col), [s1, s2] = sc, seg = L ? SEG : 0;
    const F = [[[-1, 0, 0], [u0, v0, h0], [0, v1 - v0, 0], [0, 0, h1 - h0]], [[1, 0, 0], [u1, v0, h0], [0, v1 - v0, 0], [0, 0, h1 - h0]],
      [[0, -1, 0], [u0, v0, h0], [u1 - u0, 0, 0], [0, 0, h1 - h0]], [[0, 1, 0], [u0, v1, h0], [u1 - u0, 0, 0], [0, 0, h1 - h0]],
      [[0, 0, -1], [u0, v0, h0], [u1 - u0, 0, 0], [0, v1 - v0, 0]], [[0, 0, 1], [u0, v0, h1], [u1 - u0, 0, 0], [0, v1 - v0, 0]]];
    for (let f = 0; f < 6; f++) {
      if (!(mask & (1 << f))) continue;
      const [n, o, A, Bv] = F[f], la = Math.hypot(...A), lb = Math.hypot(...Bv);
      const na = seg ? Math.max(1, Math.min(60, Math.ceil(la / seg))) : 1, nb = seg ? Math.max(1, Math.min(60, Math.ceil(lb / seg))) : 1;
      const wnx = ux * n[0] + vx * n[1], wny = n[2], wnz = uz * n[0] + vz * n[1], base = B.count;
      for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
        const s = i / na, t = j / nb, pu = o[0] + A[0] * s + Bv[0] * t, pv = o[1] + A[1] * s + Bv[1] * t, ph = o[2] + A[2] * s + Bv[2] * t;
        const tu = f < 2 ? pv / s1 : pu / s1, tv = f < 4 ? ph / s2 : pv / s1;
        B.vert(X(pu, pv), y + ph, Z(pu, pv), wnx, wny, wnz, c, tu, tv);
      }
      const P = (k) => [B.pos[k * 3], B.pos[k * 3 + 1], B.pos[k * 3 + 2]], a0 = P(base), a1 = P(base + 1), a2 = P(base + na + 1);
      const e1 = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], e2 = [a2[0] - a0[0], a2[1] - a0[1], a2[2] - a0[2]];
      const flip = (e1[1] * e2[2] - e1[2] * e2[1]) * wnx + (e1[2] * e2[0] - e1[0] * e2[2]) * wny + (e1[0] * e2[1] - e1[1] * e2[0]) * wnz < 0;
      for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
        const q = base + j * (na + 1) + i;
        if (flip) B.quad(q, q + na + 1, q + na + 2, q + 1); else B.quad(q, q + 1, q + na + 2, q + na + 1);
      }
    }
    wash(Gk, i0, L);
  };
  const box = (u0, u1, v0, v1, h0, h1, col, L = NO, mask = 63) => tbox(G.plain, u0, u1, v0, v1, h0, h1, col, [4, 4], L, mask);
  // una cara suelta (cuatro puntos en el marco, [u, v, h]) con su uv; doble cara en los grupos con transparencia
  const card = (Gk, p, uv, col, L = NO) => {
    const B = Gk.b, i0 = B.count, c = _c.set(col);
    const W = p.map(([u, v, h]) => [X(u, v), y + h, Z(u, v)]);
    const e1 = [W[1][0] - W[0][0], W[1][1] - W[0][1], W[1][2] - W[0][2]], e2 = [W[3][0] - W[0][0], W[3][1] - W[0][1], W[3][2] - W[0][2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    W.forEach((q, k) => B.vert(q[0], q[1], q[2], nx, ny, nz, c, uv[k][0], uv[k][1]));
    B.quad(i0, i0 + 1, i0 + 2, i0 + 3);
    wash(Gk, i0, L);
  };
  const prim = (geo, u, v, h, su, sh, sv, col, L = NO, rot = 0) => {
    const i0 = G.plain.b.count;
    G.plain.b.addGeometry(geo, M(X(u, v), y + h, Z(u, v), su, sh, sv, -Math.atan2(uz, ux) + rot), col);
    wash(G.plain, i0, L);
  };
  // el foco que brilla (gl) y el charco de luz que deja en el piso (pl)
  const bulb = (u, v, h, s = 0.12) => gl.addGeometry(PRIM.box, M(X(u, v), y + h, Z(u, v), s, s * 0.45, s, -Math.atan2(uz, ux)), '#fff1c8');
  const pool = (u, v, h, rr) => {
    const i = pl.count, cc = new THREE.Color('#ffd9a0'), q = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
    for (const [a, b, s, t] of q) pl.vert(X(u + a * rr, v + b * rr), y + h, Z(u + a * rr, v + b * rr), 0, 1, 0, cc, s, t);
    pl.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  };
  // los rayos en el alero: una estrella de luz pegada debajo de la losa, centrada sobre la lama
  const rays = (u, v, h, s) => {
    const i = ry.count, cc = new THREE.Color('#ffffff'), q = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
    for (const [a, b, ss, t] of q) ry.vert(X(u + a * s, v + b * s), y + h, Z(u + a * s, v + b * s), 0, -1, 0, cc, ss, t);
    ry.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };

  // ---------- plantas ----------
  // mata de plátano: el tallo y las hojas largas que suben y se doblan, con el pliegue de la vena del medio
  const platano = (u, v, h, s) => {
    prim(PRIM.cyl8, u, v, h + 0.9 * s, 0.26 * s, 1.8 * s, 0.26 * s, '#8a8a52', FOCOS(0.7));
    prim(PRIM.cyl8, u, v, h + 0.25 * s, 0.34 * s, 0.5 * s, 0.34 * s, '#6f6040', FOCOS(0.7));
    const N = low ? 5 : 10;
    for (let k = 0; k < N; k++) {
      const az = (k / N) * TAU + r() * 0.5, p0 = 1.35 - (k % 3) * 0.28 - r() * 0.15, L = (1.8 + r() * 0.9) * s, Wd = 0.62 * s, nS = low ? 3 : 6;
      const du = Math.cos(az), dv = Math.sin(az), wu = -dv, wv = du, B = G.platano.b, i0 = B.count, c = _c.set(k % 3 ? '#ffffff' : '#e6f0d8');
      let pu = u + du * 0.08, pv = v + dv * 0.08, ph = h + (1.75 + r() * 0.35) * s;
      const rows = [];
      for (let j = 0; j <= nS; j++) {
        const t = j / nS, th = p0 - Math.pow(t, 1.3) * (p0 + 0.45 + r() * 0.3), half = Wd / 2, fold = half * 0.22;
        rows.push([[pu - wu * half, pv - wv * half, ph - fold], [pu, pv, ph], [pu + wu * half, pv + wv * half, ph - fold], t]);
        pu += du * Math.cos(th) * (L / nS); pv += dv * Math.cos(th) * (L / nS); ph += Math.sin(th) * (L / nS);
      }
      for (const [a, m, b, t] of rows) for (const [[qu, qv, qh], s1] of [[a, 0], [m, 0.5], [b, 1]]) B.vert(X(qu, qv), y + qh, Z(qu, qv), 0, 1, 0, c, s1, t);
      for (let j = 0; j < nS; j++) { const q = i0 + j * 3; B.quad(q, q + 1, q + 4, q + 3); B.quad(q + 1, q + 2, q + 5, q + 4); }
      wash(G.platano, i0, FOCOS(0.75, 0.04));
    }
  };
  // oreja de elefante: unas hojas grandes en corazón, inclinadas hacia afuera sobre sus pecíolos
  const oreja = (u, v, h, s) => {
    const N = low ? 3 : 6;
    for (let k = 0; k < N; k++) {
      const az = (k / N) * TAU + r() * 0.6, du = Math.cos(az), dv = Math.sin(az), hh = h + (0.55 + r() * 0.5) * s, out = (0.25 + r() * 0.2) * s;
      const au = u + du * out, av = v + dv * out, dip = 0.55 + r() * 0.35, L = (0.75 + r() * 0.25) * s, Wd = 0.7 * L;
      prim(PRIM.cyl6, u + du * out * 0.5, v + dv * out * 0.5, h + (hh - h) / 2, 0.04, hh - h, 0.04, '#5f8f3a');
      const tu = au + du * Math.cos(dip) * L, tv = av + dv * Math.cos(dip) * L, th = hh - Math.sin(dip) * L + 0.25 * s, half = Wd / 2;
      card(G.oreja, [[tu + dv * half, tv - du * half, th], [tu - dv * half, tv + du * half, th], [au - dv * half, av + du * half, hh + 0.05], [au + dv * half, av - du * half, hh + 0.05]], [[1, 0], [0, 0], [0, 1], [1, 1]], k % 2 ? '#ffffff' : '#dfeccd', FOCOS(0.7, 0.03));
    }
  };
  // mata baja con flores amarillas
  const mata = (u, v, h, s, flor = true) => {
    prim(PRIM.sphere, u, v, h + 0.25 * s, 0.9 * s, 0.55 * s, 0.9 * s, r() < 0.5 ? '#3f7a35' : '#4c8a3a', FOCOS(0.6));
    if (flor && !low) for (let k = 0; k < 6; k++) prim(PRIM.sphere, u + (r() - 0.5) * 0.7 * s, v + (r() - 0.5) * 0.7 * s, h + 0.48 * s, 0.13, 0.1, 0.13, '#f0c62a', FOCOS(0.5));
  };
  // enredaderas que cuelgan del borde de una losa: e = dirección del borde, n = hacia afuera
  const cuelga = (u0, v0, u1, v1, nu, nv, h, n) => {
    const L0 = Math.hypot(u1 - u0, v1 - v0), eu = (u1 - u0) / L0, ev = (v1 - v0) / L0;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5 + (r() - 0.5) * 0.6) / n, cu = u0 + (u1 - u0) * t, cv = v0 + (v1 - v0) * t, w = 0.55 + r() * 0.55, L = 0.5 + Math.pow(r(), 1.6) * 1.7, off = 0.04 + r() * 0.12;
      const a = [cu - eu * w / 2 + nu * off, cv - ev * w / 2 + nv * off], b = [cu + eu * w / 2 + nu * off, cv + ev * w / 2 + nv * off], bul = 0.18 + r() * 0.2, s0 = r();
      card(G.enred, [[a[0], a[1], h + 0.35], [b[0], b[1], h + 0.35], [b[0] + nu * bul, b[1] + nv * bul, h - L], [a[0] + nu * bul, a[1] + nv * bul, h - L]],
        [[s0, 1], [s0 + w / 1.1, 1], [s0 + w / 1.1, 1 - (L + 0.35) / 2.6], [s0, 1 - (L + 0.35) / 2.6]], '#ffffff', FOCOS(0.55, 0.07));
    }
  };
  // jardinera al borde de la losa, con su mata encima
  const jardinera = (u0, u1, v0, v1, h, along) => {
    box(u0, u1, v0, v1, h, h + 0.42, '#8e8a84', FOCOS(0.4));
    const L = along === 'u' ? u1 - u0 : v1 - v0, n = Math.max(2, Math.round(L / (low ? 1.6 : 0.8)));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, cu = along === 'u' ? u0 + L * t : (u0 + u1) / 2, cv = along === 'u' ? (v0 + v1) / 2 : v0 + L * t;
      prim(PRIM.sphere, cu, cv, h + 0.5, 1.0, 0.45, 1.0, k % 3 ? '#4a7f30' : '#5f9538', FOCOS(0.4, 0.05));
    }
  };

  const GRIS = '#827e78', GRIS2 = '#77736d', LOSA = '#928e88', CANTO = '#6a6661', CIELO = '#bdb8b0', MARCO = '#1d1e20', BLANCO = '#ffffff';
  const H0 = 0.45, LM = 3.75, LMt = 4.15, H1 = 4.15, TECHO = 7.25, TECHOt = 7.85; // zócalo, losa del medio (abajo/arriba), piso de arriba, techo

  // ---------- el piso: césped, el adoquín del garaje, la vereda de la entrada y el zócalo ----------
  box(-8.6, 6.8, -2, 35.2, -0.3, 0.02, '#69a04a', NO, 32);
  tbox(G.adoquin, 0.6, 5.9, -2, 7.8, -0.3, 0.06, BLANCO, [1.2, 1.2], FOCOS(0.5), 32);
  box(-3.3, -1.6, -2, 1.3, -0.3, 0.07, '#b9b4aa', FOCOS(0.5), 32);
  // las gradas flotantes del ingreso y el zócalo de concreto con su borde y la tira de luz debajo
  box(-3.4, -1.5, 1.3, 1.95, 0.07, 0.2, '#aaa59c', FOCOS(0.6));
  box(-3.4, -1.5, 1.95, 2.6, 0.2, 0.34, '#aaa59c', FOCOS(0.6));
  box(-7.4, 0.5, 2.6, 28.0, -0.2, 0.37, '#8d8984', ZOCALO, 63 - 16);
  box(0.5, 5.9, 7.8, 28.0, -0.2, 0.37, '#8d8984', ZOCALO, 63 - 16);
  box(-7.5, 0.5, 2.5, 28.1, 0.37, H0, '#9a968f', FOCOS(0.4), 63 - 16);
  box(0.5, 6.0, 7.8, 28.1, 0.37, H0, '#9a968f', FOCOS(0.4), 63 - 16);
  for (const [u0, u1, v0, v1] of [[-7.45, -7.4, 2.6, 28], [-7.4, 0.5, 2.55, 2.6]]) gl.addGeometry(PRIM.box, M(X((u0 + u1) / 2, (v0 + v1) / 2), y + 0.33, Z((u0 + u1) / 2, (v0 + v1) / 2), Math.abs(u1 - u0) + 0.001, 0.03, Math.abs(v1 - v0) + 0.001, -Math.atan2(uz, ux)), '#ffe2b0');

  // ---------- el garaje abierto, sin carros: los pilares y el muro de piedra, el fondo gris con la puerta ----------
  tbox(G.piedra, 5.9, 6.7, -0.8, 7.8, 0, LM, '#f4efe8', [1.5, 1.5], FOCOS(1));
  tbox(G.piedra, -0.4, 0.6, -0.8, 7.8, 0, LM, '#f4efe8', [1.5, 1.5], FOCOS(1));
  box(-0.62, -0.5, -0.78, -0.66, 0, LM, '#6d6a66'); // la bajante
  box(0.6, 5.9, 7.8, 8.1, 0, LM, GRIS, FOCOS(0.5));
  box(2.7, 3.7, 7.74, 7.8, 0.06, 2.5, '#2a2a2a');
  // ---------- el ingreso: el porche bajo la losa, la pared de lamas con la puerta pivotante y la jardinera ----------
  tbox(G.lamas, -6.4, -0.4, 6.5, 6.8, H0, LM, BLANCO, [0.45, 2.4], FOCOS(0.9, 0.05));
  box(-3.5, -2.2, 6.44, 6.5, H0, 3.4, '#5d3a24', FOCOS(0.8));
  box(-2.45, -2.4, 6.36, 6.42, 1.2, 2.6, '#c9c9c6');
  box(-4.6, -3.5, 1.9, 3.2, 0.06, 1.3, '#9b968e', FOCOS(0.5));
  oreja(-4.05, 2.55, 1.3, 1.0);
  for (const v of [1.4, 3.4, 5.4]) { luz(-0.47, v, 2.35, 1, 1.4); box(-0.52, -0.4, v - 0.07, v + 0.07, 2.2, 2.5, '#1c1c1c'); bulb(-0.53, v, 2.52, 0.06); bulb(-0.53, v, 2.18, 0.06); }
  for (const [u, v] of [[-4.2, 4.6], [-2.0, 4.6], [-5.6, 3.0]]) { luz(u, v, LM, 2, 0.7, 0.5); bulb(u, v, LM - 0.02, 0.18); pool(u, v, H0 + 0.01, 1.8); }
  // ---------- el lado del parque (u = -6.8): piedra junto a la entrada, lamas, el vidrio corredizo y detrás del cobogó, vidrio y madera ----------
  tbox(G.piedra, -6.9, -6.4, 4.6, 6.8, H0, LM, '#f4efe8', [1.5, 1.5], FOCOS(1));
  box(-7.4, -6.5, 2.9, 4.4, H0, 1.4, '#9b968e', FOCOS(0.5)); // la jardinera de concreto de la esquina
  mata(-6.95, 3.65, 1.4, 1.0, false); oreja(-6.95, 3.65, 1.4, 0.8);
  tbox(G.lamas, -6.9, -6.6, 6.8, 10.6, H0, LM, BLANCO, [0.45, 2.4], FOCOS(1, 0.04));
  tbox(G.vidrio, -6.82, -6.76, 10.6, 13.6, H0, LM, BLANCO, [3, 3.3], ADENTRO(0.85));
  for (const v of [10.6, 12.1, 13.6]) box(-6.86, -6.72, v - 0.05, v + 0.05, H0, LM, MARCO);
  box(-6.86, -6.72, 10.6, 13.6, LM - 0.12, LM, MARCO);
  tbox(G.lamas, -6.9, -6.6, 13.6, 14.3, H0, LM, BLANCO, [0.45, 2.4], FOCOS(1, 0.04));
  for (const [v0, v1, vid] of [[14.3, 15.2, 0], [15.2, 18.6, 1], [18.6, 21.4, 0], [21.4, 24.8, 1], [24.8, 27.0, 0]]) {
    if (vid) { tbox(G.vidrio, -6.82, -6.76, v0, v1, H0, LM, BLANCO, [3, 3.3], ADENTRO(0.8)); box(-6.86, -6.72, (v0 + v1) / 2 - 0.04, (v0 + v1) / 2 + 0.04, H0, LM, MARCO); }
    else tbox(G.lamas, -6.9, -6.6, v0, v1, H0, LM, BLANCO, [0.45, 2.4], FOCOS(0.9, 0.06));
  }
  // el cobogó sobre el borde del zócalo, con su tapa de concreto
  tbox(G.cobogo, -7.32, -7.16, 14.5, 28.0, H0, 2.65, BLANCO, [0.66, 0.66], FOCOS(1, 0.03), 3);
  box(-7.34, -7.14, 14.45, 28.05, 2.65, 2.72, '#bdb7ad', FOCOS(0.6));
  box(-7.34, -7.14, 14.45, 14.55, H0, 2.65, '#bdb7ad', FOCOS(0.6));
  for (let k = 0; k < (low ? 5 : 10); k++) { const v = 15.2 + k * 1.35; luz(-7.55, v, H0, 0, 0.95, 0.75); bulb(-7.55, v, H0 + 0.05, 0.1); }
  for (const v of [7.6, 9.6, 13.95]) { luz(-7.1, v, H0, 0, 1.0, 0.6); bulb(-7.1, v, H0 + 0.05, 0.1); }
  for (const v of [5.2, 6.2]) { luz(-7.1, v, H0, 0, 1.1, 0.55); bulb(-7.1, v, H0 + 0.05, 0.1); }
  // la planta baja por dentro del garaje y del lado de atrás
  box(0.6, 5.9, 8.1, 27.0, H0, LM, GRIS, NO, 63 - 32 - 16);
  box(-6.6, 0.6, 6.8, 27.0, H0, LM, GRIS, NO, 63 - 32 - 16);
  // ---------- el fondo de la planta baja: vidrio de piso a techo, la columna redonda, la terraza de madera, el comedor y la hamaca ----------
  tbox(G.vidrio, -6.6, 3.4, 26.96, 27.02, H0, LM, BLANCO, [3, 3.3], ADENTRO(0.75), 12);
  for (let k = 0; k <= 4; k++) box(-6.6 + k * 2.5 - 0.05, -6.6 + k * 2.5 + 0.05, 26.94, 27.06, H0, LM, MARCO);
  box(3.4, 5.9, 26.9, 27.05, H0, LM, GRIS, FOCOS(0.5));
  prim(PRIM.cyl16, 5.4, 28.2, (H0 + LM) / 2, 0.42, LM - H0, 0.42, '#d2cdc4', FOCOS(0.6));
  tbox(G.lamas, -6.8, 6.0, 28.0, 31.6, -0.2, H0, '#e6d3bf', [0.45, 2.4], FOCOS(0.6));
  tbox(G.lamas, -6.6, 5.8, 31.6, 32.2, -0.2, 0.3, '#e6d3bf', [0.45, 2.4], FOCOS(0.6));
  tbox(G.lamas, -6.4, 5.6, 32.2, 32.8, -0.2, 0.15, '#e6d3bf', [0.45, 2.4], FOCOS(0.6));
  box(-2.0, 1.4, 28.6, 29.6, 1.18, 1.24, '#6a4a32', FOCOS(0.5));
  for (const u of [-1.7, 1.1]) box(u - 0.05, u + 0.05, 28.7, 29.5, H0, 1.18, '#3b2a1e');
  for (const u of [-1.4, -0.3, 0.8]) for (const [v, s] of [[28.2, -1], [30.0, 1]]) {
    box(u - 0.24, u + 0.24, v - 0.22, v + 0.22, 0.88, 0.95, '#cdb89a', FOCOS(0.5));
    box(u - 0.24, u + 0.24, v + s * 0.2 - 0.04, v + s * 0.2 + 0.04, 0.95, 1.55, '#cdb89a', FOCOS(0.5));
    for (const du of [-0.2, 0.2]) box(u + du - 0.025, u + du + 0.025, v - 0.02, v + 0.02, H0, 0.88, '#5a4330');
  }
  // la hamaca colgada del techo de la losa, con su fleco
  for (let k = 0; k <= 10; k++) {
    const t = k / 10, uu = -5.6 + t * 3.0, hh = 1.25 + 0.55 * Math.pow(2 * t - 1, 2);
    box(uu - 0.16, uu + 0.16, 28.15, 29.1, hh - 0.04, hh, '#e8dcc2', FOCOS(0.6));
    if (k % 2 === 0 && !low) box(uu - 0.02, uu + 0.02, 28.12, 29.13, hh - 0.25, hh - 0.04, '#d8c9a8');
  }
  for (const [u, hh] of [[-5.75, 1.8], [-2.45, 1.8]]) box(u - 0.015, u + 0.015, 28.6, 28.65, hh, LM, '#8a7a5c');
  for (const [u, v] of [[-4.2, 28.3], [-0.2, 28.3], [3.2, 28.3]]) { luz(u, v, LM, 2, 0.7, 0.5); bulb(u, v, LM - 0.02, 0.16); pool(u, v, H0 + 0.01, 1.9); }
  // el patio de atrás: la cerca de listones del fondo y el muro gris del lado
  tbox(G.listones, -8.6, 6.8, 35.0, 35.06, -0.2, 1.85, BLANCO, [0.45, 2.4], NO, 12);
  box(-8.6, 6.8, 35.0, 35.06, 1.85, 1.9, '#7a4a2a');
  box(6.75, 6.95, 8.1, 35.0, -0.2, 2.4, '#b9b3a8');

  // ---------- la losa del medio: gris, con vuelo grande hacia la calle, hacia el parque y hacia atrás ----------
  box(-7.6, 6.6, -1.5, 28.6, LM, LMt, LOSA, FOCOS(0.35, 0.05), 63 - 16);
  box(-7.6, 6.6, -1.5, 28.6, LM - 0.01, LM, CIELO, FOCOS(0.6, 0.38), 16); // el cielo raso, encendido por sus focos
  for (let k = 0; k < 8; k++) { const u = -7.0 + k * 1.85; luz(u, -1.05, LM, 2, 0.65, 0.45); bulb(u, -1.05, LM - 0.02, 0.15); pool(u, -1.05, 0.08, 1.6); }
  for (let k = 0; k < 9; k++) { const v = 1.0 + k * 3.1; luz(-7.15, v, LM, 2, 0.6, 0.45); bulb(-7.15, v, LM - 0.02, 0.15); pool(-7.6, v, 0.06, 1.7); }
  for (const [u, v] of [[2.0, 1.4], [4.6, 1.4], [2.0, 5.2], [4.6, 5.2]]) { luz(u, v, LM, 2, 0.8, 0.5); bulb(u, v, LM - 0.02, 0.2); pool(u, v, 0.09, 2.1); }
  // los pilares de la esquina del garaje: bañadores al pie
  for (const [u, v] of [[6.3, -0.95], [0.1, -0.95]]) { luz(u, v, 0.05, 0, 1.25, 0.55); bulb(u, v, 0.1, 0.12); }
  // las jardineras del borde, con las enredaderas que cuelgan (al frente, del lado del parque y atrás)
  jardinera(-7.6, 6.6, -1.5, -1.0, LMt, 'u');
  jardinera(-7.6, -7.1, -1.0, 28.6, LMt, 'v');
  jardinera(-7.1, 6.6, 28.1, 28.6, LMt, 'u');
  cuelga(-7.6, -1.5, 6.6, -1.5, 0, -1, LM + 0.1, low ? 6 : 13);
  cuelga(-7.6, -1.5, -7.6, 28.6, -1, 0, LM + 0.1, low ? 5 : 10);
  cuelga(-7.6, 28.6, 6.6, 28.6, 0, 1, LM + 0.1, low ? 8 : 18);

  // ---------- la planta alta ----------
  // el volumen grande sobre el garaje: vidrio de piso a techo detrás de siete aletas gruesas de madera
  box(-2.0, 6.0, 0.6, 25.6, H1, TECHO, GRIS2, FOCOS(0.35), 63 - 16 - 4);
  box(-2.0, -1.7, 0.6, 0.66, H1, TECHO, GRIS2, FOCOS(0.4), 4);
  box(5.7, 6.0, 0.6, 0.66, H1, TECHO, GRIS2, FOCOS(0.4), 4);
  tbox(G.vidrio, -1.7, 5.7, 0.56, 0.62, H1, 6.75, BLANCO, [3.7, 3.0], ADENTRO(0.85), 4);
  box(-1.7, 5.7, 0.5, 0.62, 6.75, TECHO, '#2a2b2d', ADENTRO(0.2), 4); // la franja oscura de arriba
  for (let k = 0; k <= 6; k++) { const uu = -1.7 + (7.4 * k) / 6; box(uu - 0.03, uu + 0.03, 0.48, 0.6, H1, 6.75, MARCO); }
  for (let k = 0; k < 7; k++) {
    const uu = -1.45 + (6.9 * k) / 6;
    tbox(G.lamas, uu - 0.19, uu + 0.19, -0.25, 0.55, H1, TECHO, BLANCO, [0.45, 2.4], FOCOS(1, 0.03));
    luz(uu, -0.4, H1 + 0.05, 0, 1.05, 0.5); bulb(uu, -0.4, H1 + 0.1, 0.1); rays(uu, -0.6, TECHO - 0.02, 1.15);
  }
  // el volumen bajo sobre el ingreso: muro gris con dos apliques y cuatro aletas de lamas, con su losa más baja
  box(-6.4, -2.0, 1.9, 6.6, H1, 6.6, GRIS, FOCOS(0.5), 63 - 16);
  for (const [k, uu] of [[0, -5.65], [1, -4.85], [2, -4.05], [3, -3.25]]) {
    const dv = k === 2 ? 0.15 : 0;
    tbox(G.lamas, uu - 0.22, uu + 0.22, 1.35 + dv, 1.9, H1, 6.6, BLANCO, [0.45, 2.4], FOCOS(1, 0.03));
    luz(uu, 1.15, H1 + 0.05, 0, 1.0, 0.5); bulb(uu, 1.15, H1 + 0.1, 0.1);
  }
  for (const uu of [-6.1, -2.4]) { luz(uu, 1.86, 5.6, 1, 1.2); box(uu - 0.08, uu + 0.08, 1.8, 1.9, 5.45, 5.75, '#1c1c1c'); bulb(uu, 1.78, 5.78, 0.05); }
  box(-7.0, -2.0, 0.7, 6.9, 6.6, 7.0, LOSA, FOCOS(0.3), 63 - 16);
  box(-7.0, -2.0, 0.7, 6.9, 6.59, 6.6, CIELO, FOCOS(0.5, 0.3), 16);
  box(-7.02, -1.98, 0.68, 6.92, 7.0, 7.06, CANTO);
  // el ala del parque: muro gris con la ventana grande y la angosta, y el balcón con su baranda detrás de once lamas
  box(-6.4, -2.0, 6.6, 25.6, H1, TECHO, GRIS2, FOCOS(0.45), 63 - 16 - 1);
  box(-6.4, -6.3, 15.2, 25.6, H1, TECHO, GRIS2, FOCOS(0.45), 1);
  tbox(G.vidrio, -5.16, -5.1, 6.9, 15.0, H1, 6.95, BLANCO, [3, 3], ADENTRO(0.85), 1);
  for (let k = 0; k <= 4; k++) box(-5.2, -5.06, 6.9 + k * 2.025 - 0.04, 6.9 + k * 2.025 + 0.04, H1, 6.95, MARCO);
  box(-6.4, -5.1, 6.6, 6.9, H1, TECHO, GRIS2, FOCOS(0.4));
  box(-6.4, -5.1, 15.0, 15.2, H1, TECHO, GRIS2, FOCOS(0.4));
  tbox(G.vidrio, -6.4, -6.3, 6.9, 15.0, H1 + 0.1, 5.15, BLANCO, [3, 3], K(0.05), 1); // la baranda de vidrio
  box(-6.45, -6.35, 6.9, 15.0, 5.15, 5.2, '#d7d7d4');
  tbox(G.vidrio, -6.46, -6.4, 15.9, 19.2, 4.5, 6.95, BLANCO, [3.3, 2.5], ADENTRO(0.8), 1);
  box(-6.5, -6.38, 15.85, 19.25, 6.95, 7.02, MARCO); box(-6.5, -6.38, 15.85, 19.25, 4.45, 4.5, MARCO);
  tbox(G.vidrio, -6.46, -6.4, 22.4, 23.2, 4.4, 6.95, BLANCO, [1, 2.5], ADENTRO(0.75), 1);
  for (let k = 0; k < 11; k++) {
    const vv = 7.3 + k * 0.72, du = k % 2 ? 0.16 : 0;
    tbox(G.listones, -6.98 + du, -6.9 + du, vv - 0.27, vv + 0.27, LMt + 0.42, TECHO, BLANCO, [0.45, 2.4], FOCOS(1.05, 0.04), 3);
    box(-6.99 + du, -6.89 + du, vv - 0.28, vv + 0.28, TECHO - 0.08, TECHO, '#7a4a2a', FOCOS(0.8));
    box(-6.99 + du, -6.89 + du, vv - 0.28, vv - 0.24, LMt + 0.42, TECHO, '#8a5530', FOCOS(1));
    box(-6.99 + du, -6.89 + du, vv + 0.24, vv + 0.28, LMt + 0.42, TECHO, '#8a5530', FOCOS(1));
    luz(-6.94 + du, vv, LMt + 0.45, 0, 1.05, 0.48); bulb(-6.75, vv, LMt + 0.5, 0.09); rays(-6.95, vv, TECHO - 0.02, 1.1);
  }
  // el fondo de arriba: vidrio hacia la terraza, la baranda y cuatro paneles de lamas en la esquina del parque
  tbox(G.vidrio, -1.6, 5.6, 25.56, 25.62, H1, 6.95, BLANCO, [3.6, 2.8], ADENTRO(0.8), 8);
  for (let k = 0; k <= 4; k++) box(-1.6 + k * 1.8 - 0.04, -1.6 + k * 1.8 + 0.04, 25.55, 25.66, H1, 6.95, MARCO);
  tbox(G.vidrio, -7.0, 6.5, 28.0, 28.06, LMt + 0.42, 5.4, BLANCO, [3, 3], K(0.05), 12);
  box(-7.0, 6.5, 27.98, 28.08, 5.4, 5.45, MARCO);
  for (let k = 0; k < 4; k++) {
    const uu = -5.8 + k * 0.78;
    tbox(G.listones, uu - 0.27, uu + 0.27, 26.9, 26.98, LMt + 0.42, TECHO, BLANCO, [0.45, 2.4], FOCOS(1.0, 0.04), 12);
    box(uu - 0.28, uu + 0.28, 26.88, 27.0, TECHO - 0.08, TECHO, '#7a4a2a', FOCOS(0.8));
    luz(uu, 27.1, LMt + 0.45, 0, 1.0, 0.48); bulb(uu, 27.15, LMt + 0.5, 0.09); rays(uu, 27.2, TECHO - 0.02, 1.0);
  }
  oreja(-1.0, 28.35, LMt + 0.42, 1.2); oreja(2.6, 28.35, LMt + 0.42, 1.1); oreja(-6.2, 27.6, LMt + 0.42, 1.0);

  // ---------- los techos: dos losas grises y gruesas que se juntan en L, con su canto oscuro y el alero claro ----------
  const techo = (u0, u1, v0, v1) => {
    box(u0, u1, v0, v1, TECHO, TECHOt, LOSA, FOCOS(0.3, 0.04), 63 - 16);
    box(u0 + 0.04, u1 - 0.04, v0 + 0.04, v1 - 0.04, TECHOt, TECHOt + 0.07, CANTO, NO, 63 - 16);
    box(u0, u1, v0, v1, TECHO - 0.01, TECHO, CIELO, FOCOS(0.55, 0.22), 16);
  };
  techo(-2.8, 6.8, -1.7, 29.0);
  techo(-7.8, -2.8, 6.3, 29.0);
  for (let k = 0; k < 5; k++) { const uu = -2.2 + k * 2.1; luz(uu, -1.2, TECHO, 2, 0.4, 0.5); bulb(uu, -1.2, TECHO - 0.02, 0.16); }
  for (let k = 0; k < 6; k++) { const vv = 9 + k * 3.6; luz(-7.4, vv, TECHO, 2, 0.4, 0.5); bulb(-7.4, vv, TECHO - 0.02, 0.16); }
  for (let k = 0; k < 5; k++) { const uu = -6.5 + k * 3; luz(uu, 28.2, TECHO, 2, 0.45, 0.5); bulb(uu, 28.2, TECHO - 0.02, 0.18); }

  // ---------- el jardín: matas de plátano, orejas de elefante y flores, cada una con su foco de estaca ----------
  for (const [u, v, s] of [[-7.2, -1.2, 1.15], [-2.6, -0.8, 1.0], [6.4, -1.7, 1.1], [-8.0, 9.5, 1.05], [-8.0, 21.0, 1.0], [-1.0, 33.0, 0.95]]) {
    platano(u, v, 0, s); luz(u + 0.55, v - 0.45, 0.05, 0, 0.9, 1.5); bulb(u + 0.55, v - 0.45, 0.1, 0.1); pool(u, v, 0.05, 2.0);
  }
  for (const [u, v, s] of [[-5.8, -0.9, 1.1], [-4.6, 0.6, 0.9], [-1.0, 0.2, 0.95], [5.8, 33.4, 1.1], [-6.8, 33.0, 1.0], [-8.1, 15.0, 0.9]]) {
    oreja(u, v, 0, s); luz(u + 0.4, v + 0.3, 0.05, 0, 0.7, 1.1); pool(u, v, 0.05, 1.2);
  }
  for (const [u, v] of [[-7.8, 1.0], [-6.6, 0.0], [-3.9, -1.2], [-8.0, 6.5], [-8.1, 12.5], [-8.1, 18.0], [-8.1, 24.5], [-3.0, 33.8], [2.0, 34.0], [4.0, 33.2]]) mata(u, v, 0, 0.9 + r() * 0.4);
  // las luces redondas del piso, a lo largo del borde del césped y de la vereda
  for (let k = 0; k < (low ? 5 : 11); k++) { const u = -8.2 + k * 0.62; gl.addGeometry(PRIM.cyl8, M(X(u, -1.85), y + 0.08, Z(u, -1.85), 0.2, 0.05, 0.2), '#fff1c8'); pool(u, -1.85, 0.08, 0.65); }
  for (const v of [-1.5, -0.5, 0.5]) { gl.addGeometry(PRIM.cyl8, M(X(-3.45, v), y + 0.1, Z(-3.45, v), 0.18, 0.05, 0.18), '#fff1c8'); pool(-3.45, v, 0.1, 0.6); }

  // ---------- la luz de noche de cada vértice, ahora que están todos los focos ----------
  for (const [Gk, i0, i1, L] of pend) {
    for (let i = i0; i < i1; i++) {
      if (!L) { Gk.w[i * 2] = 0; Gk.w[i * 2 + 1] = 0; continue; }
      const dx = Gk.b.pos[i * 3] - ox, dz = Gk.b.pos[i * 3 + 2] - oz, res = L(dx * ux + dz * uz, dx * vx + dz * vz, Gk.b.pos[i * 3 + 1] - y);
      Gk.w[i * 2] = res[0]; Gk.w[i * 2 + 1] = res[1];
    }
  }
  for (const k of Object.keys(G)) {
    const Gk = G[k];
    if (!Gk.b.idx.length) continue;
    const geo = Gk.b.build();
    const w = new Float32Array(Gk.b.count * 2);
    for (let i = 0; i < w.length; i++) w[i] = Gk.w[i] || 0;
    geo.setAttribute('aWash', new THREE.BufferAttribute(w, 2));
    const m = new THREE.Mesh(geo, casaMat(k, Gk.map, Gk.alpha));
    if (!low) { m.receiveShadow = true; m.castShadow = Gk.sh; }
    g.add(m);
  }
  if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
  if (pl.idx.length) { const m = new THREE.Mesh(pl.build(), poolMat); m.renderOrder = 2; g.add(m); }
  if (ry.idx.length) { const m = new THREE.Mesh(ry.build(), raysMat()); m.renderOrder = 3; g.add(m); }
  return g;
}
