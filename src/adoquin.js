// Calles adoquinadas de la regeneración urbana: la Víctor Emilio Estrada en Urdesa, la 9 de Octubre,
// Panamá, Pedro Carbo, Carchi (tramo norte), Julián Coronel, la zona bancaria y el Barrio Centenario.
// Se dibuja un manto de adoquines encima de la calzada (las líneas, cebras y aceras de streets.js quedan arriba).
import * as THREE from 'three';

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'trunk_link', 'primary_link', 'secondary_link']);
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'road', 'living_street', 'service',
  'primary_link', 'secondary_link', 'tertiary_link', 'trunk_link', 'pedestrian']);

// calles enteras por nombre (z negativo es el norte); `zMax` corta la calle al sur de esa latitud
const BY_NAME = [
  { re: /victor emilio estrada/ },
  { re: /9 de octubre/ },
  { re: /^panama$/ },
  { re: /pedro carbo/ },
  { re: /julian coronel/ },
  { re: /^carchi$/, zMax: 600 }, // desde el norte hasta la altura de la Colón (aproximado)
];
// zonas: la bancaria (de la P. Icaza a la Clemente Ballén, entre Pedro Carbo y el Malecón) y las calles internas
// del Barrio Centenario (polígono de OSM)
const ZONES = [
  { name: 'zona bancaria', skip: /simon bolivar/, p: grow([281, -67, 448, 9, 331, 371, 166, 318], 9) },
  { name: 'Barrio Centenario', minor: true, p: [-929, 3617, -886, 3267, -879, 3257, -765, 2645, -214, 2896, -266, 3246, -333, 3580, -273, 3715, -289, 3757, -680, 3666, -720, 3910, -747, 3791, -833, 3660, -874, 3631] },
];
for (const z of ZONES) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < z.p.length; i += 2) { x0 = Math.min(x0, z.p[i]); x1 = Math.max(x1, z.p[i]); z0 = Math.min(z0, z.p[i + 1]); z1 = Math.max(z1, z.p[i + 1]); }
  z.box = [x0, z0, x1, z1];
}
// agranda un polígono convexo `m` metros desde su centro (para incluir las calles del borde)
function grow(p, m) {
  let cx = 0, cz = 0; const n = p.length / 2;
  for (let i = 0; i < p.length; i += 2) { cx += p[i] / n; cz += p[i + 1] / n; }
  const o = [];
  for (let i = 0; i < p.length; i += 2) { const dx = p[i] - cx, dz = p[i + 1] - cz, l = Math.hypot(dx, dz) || 1; o.push(p[i] + (dx / l) * m, p[i + 1] + (dz / l) * m); }
  return o;
}
function inPoly(p, x, z) {
  let ins = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}

// ¿va adoquinada esta calle? Devuelve una función (x, z) → bool, o null si no se adoquina nada de ella
export function pavedTest(r) {
  if (!DRIVE.has(r.t) || r.b) return null;
  const n = r.n ? norm(r.n) : '';
  if (n) for (const b of BY_NAME) if (b.re.test(n)) return b.zMax != null ? (x, z) => z <= b.zMax : () => true;
  const zs = [];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < r.p.length; i += 2) { x0 = Math.min(x0, r.p[i]); x1 = Math.max(x1, r.p[i]); z0 = Math.min(z0, r.p[i + 1]); z1 = Math.max(z1, r.p[i + 1]); }
  for (const zn of ZONES) {
    if (zn.skip && zn.skip.test(n)) continue;
    if (zn.minor && (MAJOR.has(r.t) || r.t === 'service')) continue; // las avenidas del borde (Domingo Comín, Quito) y sus carriles laterales siguen de asfalto
    if (x1 < zn.box[0] || x0 > zn.box[2] || z1 < zn.box[1] || z0 > zn.box[3]) continue;
    zs.push(zn.p);
  }
  if (!zs.length) return null;
  return (x, z) => zs.some((p) => inPoly(p, x, z));
}

// manto de adoquines sobre la calzada (y del asfalto + 0.006), con UV en metros para que el dibujo no se estire
const TILE = 2.4; // metros que cubre la textura
export function addPaving(b, r, y, hfn, test) {
  const STEP = hfn ? 5 : 3; // en el cerro, los mismos puntos del asfalto (veredas.js): si no, el asfalto asoma entre los adoquines
  const pts = [];
  for (let i = 0; i < r.p.length; i += 2) pts.push([r.p[i], r.p[i + 1]]);
  // puntos cada 3 m con su distancia acumulada
  const dense = [[pts[0][0], pts[0][1], 0]];
  let dist = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(L / STEP));
    for (let s = 1; s <= k; s++) dense.push([ax + ((bx - ax) * s) / k, az + ((bz - az) * s) / k, dist + (L * s) / k]);
    dist += L;
  }
  if (dist < 1) return;
  const inside = dense.map((p) => test(p[0], p[1]));
  const hw = r.w / 2, col = _white;
  let i = 0;
  while (i < dense.length) {
    if (!inside[i]) { i++; continue; }
    let j = i;
    while (j + 1 < dense.length && inside[j + 1]) j++;
    // el tramo se extiende medio paso hacia los vecinos de afuera para no dejar huecos en el borde de la zona
    const run = dense.slice(Math.max(0, i - (i > 0 ? 1 : 0)), j + 2);
    if (run.length >= 2) {
      const base = b.count;
      for (let k = 0; k < run.length; k++) {
        const p = run[k], prev = run[Math.max(0, k - 1)], next = run[Math.min(run.length - 1, k + 1)];
        let tx = next[0] - prev[0], tz = next[1] - prev[1];
        const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        const nx = -tz, nz = tx;
        const lx = p[0] + nx * hw, lz = p[1] + nz * hw, rx = p[0] - nx * hw, rz = p[1] - nz * hw;
        const v = p[2] / TILE;
        b.vert(lx, (hfn ? hfn(lx, lz) : 0) + y, lz, 0, 1, 0, col, 0, v);
        b.vert(rx, (hfn ? hfn(rx, rz) : 0) + y, rz, 0, 1, 0, col, r.w / TILE, v);
      }
      for (let k = 0; k < run.length - 1; k++) { const a = base + k * 2; b.idx.push(a, a + 3, a + 1, a, a + 2, a + 3); }
    }
    i = j + 1;
  }
}
// la vuelta de una calle adoquinada donde se junta con la siguiente (los remates de veredas.js), con el dibujo en el
// sentido de la calle; plano.P da los puntos del borde
export function addPavingRemates(b, plano, y, hfn, test) {
  for (const m of plano.remates) {
    const t = m.c.prop && test(m.c.r);
    if (!t || !t(m.x, m.z)) continue;
    const [ux, uz] = m.giro[0], o = b.count, v = (x, z) => b.vert(x, (hfn ? hfn(x, z) : 0) + y(m.c.r), z, 0, 1, 0, _white, ((x - m.x) * ux + (z - m.z) * uz + m.c.hw) / TILE, ((z - m.z) * ux - (x - m.x) * uz) / TILE);
    v(m.x, m.z);
    for (const g of m.giro) { const q = plano.P(m, g, 0); v(q[0], q[1]); }
    for (let i = 1; i < m.giro.length; i++) b.idx.push(o, o + i + 1, o + i);
  }
}
const _white = new THREE.Color('#ffffff');

// textura: adoquín rectangular trabado, gris con algunas piezas ocres, juntas oscuras
let _mat = null;
export function pavingMaterial() {
  if (_mat) return _mat;
  const S = 256, c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#5b5a57'; // junta
  g.fillRect(0, 0, S, S);
  let k = 7;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  const tones = ['#8b8986', '#93908c', '#84827e', '#989590', '#8e8b86', '#93846f', '#8a7b68']; // grises y unas ocres
  // piezas de 24 x 12 cm (la textura mide 2.4 m): 10 x 20 piezas, en hileras trabadas
  const pw = S / 10, ph = S / 20;
  for (let row = 0; row < 20; row++) {
    const off = row % 2 ? pw / 2 : 0;
    for (let col = -1; col < 10; col++) {
      const x = col * pw + off, yy = row * ph;
      const t = rnd();
      g.fillStyle = t < 0.12 ? tones[5 + (t < 0.06 ? 0 : 1)] : tones[Math.floor(rnd() * 5)];
      g.fillRect(x + 1, yy + 1, pw - 2, ph - 2);
      // brillo leve arriba-izquierda, sombra abajo: relieve de la pieza
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x + 1, yy + 1, pw - 2, 1.5);
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x + 1, yy + ph - 2.5, pw - 2, 1.5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return _mat;
}
