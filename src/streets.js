// Detalle de las calles (arte propio, formas simples): aceras elevadas con bordillo y cuneta,
// líneas pintadas (carriles, línea amarilla al centro, bordes, pasos cebra y líneas de pare),
// faroles con cabeza LED, semáforos que cambian de color, paradas de bus y basureros.
// Todo se fusiona por chunk: aceras, postes y paradas van en la malla plana del chunk; las líneas
// en una malla con textura recortada; los semáforos en una malla con su propio material.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { poolGeo } from './fx.js';
import { registerStop } from './stops.js';
import { enRioja } from './cerradas.js';
import { zebraSkips, zebraKey } from './cebras.js';

const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const MARKED = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const LIT = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'primary_link', 'secondary_link', 'tertiary_link', 'pedestrian']);
// peso de cada clase para decidir dónde hay semáforo
const RANK = { motorway: 0, trunk: 3, primary: 3, secondary: 2, tertiary: 1.6, residential: 1, unclassified: 1, road: 1, primary_link: 0.5, secondary_link: 0.5, tertiary_link: 0.5, trunk_link: 0.5, motorway_link: 0, living_street: 0.4, service: 0.3 };
const BUS_ROADS = new Set(['trunk', 'primary', 'secondary']);
const BIN_ROADS = new Set(['primary', 'secondary', 'tertiary', 'pedestrian', 'trunk']);
const hash2 = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

// alturas: calzada 0.10–0.12 (world.js), acera 0.17 (bajita: los peatones caminan a nivel del suelo)
const WALK = 1.7; // ancho de la acera a cada lado (world.js dibuja la franja base de w + 3.4)
const Y_WALK = 0.17, Y_LIP = 0.178;
const C = {
  walk: new THREE.Color('#b3b4b0'), walk2: new THREE.Color('#bbbbb5'), walk3: new THREE.Color('#acaeaa'),
  lip: new THREE.Color('#ebe7dc'), face: new THREE.Color('#d9d4c8'),
  pole: new THREE.Color('#7d8389'), poleDark: new THREE.Color('#4a4f55'), head: new THREE.Color('#6b7177'),
  lens: new THREE.Color('#fff6e2'), white: new THREE.Color('#ffffff'),
};
const TAPER = new THREE.CylinderGeometry(0.07, 0.12, 1, 6);

// ---------------- líneas pintadas ----------------
// Atlas de 8 columnas: 0 blanca continua, 1 blanca discontinua, 2 doble amarilla, 3 amarilla discontinua,
// 4 cebra, 5 amarilla continua. v corre a lo largo de la línea (se repite).
const COLS = 8;
function markTexture() {
  const W = 32 * COLS, H = 64;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  const white = '#f3f1ea', yellow = '#e9b923';
  const col = (k, color, x0, x1, y0 = 0, y1 = H) => { g.fillStyle = color; g.fillRect(k * 32 + x0, y0, x1 - x0, y1 - y0); };
  col(0, white, 0, 32);
  col(1, white, 0, 32, 0, 24);
  col(2, yellow, 0, 11); col(2, yellow, 21, 32);
  col(3, yellow, 0, 32, 0, 24);
  col(4, white, 0, 32, 0, 32);
  col(5, yellow, 0, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
let _markMat = null;
export function markMaterial() {
  if (!_markMat) {
    _markMat = new THREE.MeshLambertMaterial({
      vertexColors: true, map: markTexture(), alphaTest: 0.45,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    });
  }
  return _markMat;
}
const PAINT = { white: 0, whiteDash: 1, double: 2, yellowDash: 3, zebra: 4, yellow: 5 };

// ---------------- semáforos ----------------
// u del vértice: -1 carcasa; 0 rojo, 1 amarillo, 2 verde. v: desfase del ciclo (cada eje del cruce va a contramano).
const SEM_T = { value: 0 };
let _semMat = null;
export function semMaterial() {
  if (_semMat) return _semMat;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSemT = SEM_T;
    sh.vertexShader = 'attribute vec2 aSem;\nuniform float uSemT;\nvarying float vSemOn;\nvarying vec3 vSemCol;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vSemOn = 0.0; vSemCol = vec3(0.0);
  if (aSem.x > -0.5) {
    // ciclo de 32 s: verde 0–42 %, amarillo 42–50 %, rojo 50–100 %
    float ph = fract(uSemT / 32.0 + aSem.y);
    float st = ph < 0.42 ? 2.0 : (ph < 0.5 ? 1.0 : 0.0);
    vSemOn = abs(aSem.x - st) < 0.5 ? 1.0 : 0.0;
    vSemCol = aSem.x < 0.5 ? vec3(1.0, 0.09, 0.05) : (aSem.x < 1.5 ? vec3(1.0, 0.58, 0.05) : vec3(0.12, 1.0, 0.48));
  }`);
    sh.fragmentShader = 'varying float vSemOn;\nvarying vec3 vSemCol;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += vSemCol * vSemOn * 1.7;`);
  };
  m.customProgramCacheKey = () => 'gye-semaforo-1';
  _semMat = m;
  return m;
}
export function semMesh(b) {
  const g = b.build();
  g.setAttribute('aSem', g.getAttribute('uv'));
  const mesh = new THREE.Mesh(g, semMaterial());
  mesh.matrixAutoUpdate = false;
  mesh.onBeforeRender = () => { SEM_T.value = performance.now() / 1000; };
  return mesh;
}
function addSem(b, geo, m, col, u, v) {
  const s = b.count;
  b.addGeometry(geo, m, col);
  for (let i = s; i < b.count; i++) { b.uv[i * 2] = u; b.uv[i * 2 + 1] = v; }
}

// ---------------- utilidades de líneas ----------------
function toPts(flat) { const o = []; for (let i = 0; i < flat.length; i += 2) o.push([flat[i], flat[i + 1]]); return o; }
function cumul(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; }
function pointAt(pts, cum, d) {
  let i = 1;
  while (i < pts.length - 1 && cum[i] < d) i++;
  const a = pts[i - 1], b = pts[i], L = cum[i] - cum[i - 1] || 1, t = Math.max(0, Math.min(1, (d - cum[i - 1]) / L));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / L, (b[1] - a[1]) / L];
}
// tramo de la polilínea entre las distancias a y b (con puntos cada `step` m si hay relieve)
function subLine(pts, cum, a, b, step) {
  const out = [];
  const s = pointAt(pts, cum, a);
  out.push([s[0], s[1]]);
  for (let i = 1; i < pts.length - 1; i++) if (cum[i] > a && cum[i] < b) out.push(pts[i]);
  const e = pointAt(pts, cum, b);
  out.push([e[0], e[1]]);
  if (!step) return out;
  const dense = [out[0]];
  for (let i = 1; i < out.length; i++) {
    const [ax, az] = out[i - 1], [bx, bz] = out[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return dense;
}
// normales izquierdas (con inglete) de cada punto
function normals(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    let d1x = p[0] - prev[0], d1z = p[1] - prev[1], d2x = next[0] - p[0], d2z = next[1] - p[1];
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    if (i === 0) { d1x = d2x; d1z = d2z; }
    if (i === pts.length - 1) { d2x = d1x; d2z = d1z; }
    let tx = d1x + d2x, tz = d1z + d2z;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx;
    const miter = Math.min(2, 1 / Math.max(0.35, nx * -d1z + nz * d1x));
    out.push([nx * miter, nz * miter]);
  }
  return out;
}
// banda plana entre dos desplazamientos laterales (o0, o1) a la altura y
// slab: la banda es una acera de losas; la uv lleva los metros desde el borde (u, desde 8) y a lo largo (v),
// y superficies.js dibuja con eso las juntas siguiendo la calle
function band(b, pts, nrm, o0, o1, y, col, hfn, slab = false) {
  const hi = Math.max(o0, o1), lo = Math.min(o0, o1);
  const base = b.count;
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i], [nx, nz] = nrm[i];
    const lx = x + nx * hi, lz = z + nz * hi, rx = x + nx * lo, rz = z + nz * lo;
    if (slab) {
      if (i) dist += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      b.vert(lx, (hfn ? hfn(lx, lz) : 0) + y, lz, 0, 1, 0, col, 8 + hi - lo, dist);
      b.vert(rx, (hfn ? hfn(rx, rz) : 0) + y, rz, 0, 1, 0, col, 8, dist);
      continue;
    }
    b.vert(lx, (hfn ? hfn(lx, lz) : 0) + y, lz, 0, 1, 0, col);
    b.vert(rx, (hfn ? hfn(rx, rz) : 0) + y, rz, 0, 1, 0, col);
  }
  for (let i = 0; i < pts.length - 1; i++) { const a = base + i * 2; b.idx.push(a, a + 3, a + 1, a, a + 2, a + 3); }
}
// cara vertical del bordillo en el desplazamiento o, de y0 a y1, mirando hacia `facing` (±1 lateral)
function face(b, pts, nrm, o, y0, y1, facing, col, hfn) {
  const base = b.count;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i], [nx, nz] = nrm[i];
    const px = x + nx * o, pz = z + nz * o, g = hfn ? hfn(px, pz) : 0;
    const l = Math.hypot(nx, nz) || 1, fx = (nx / l) * facing, fz = (nz / l) * facing;
    b.vert(px, g + y0, pz, fx, 0, fz, col);
    b.vert(px, g + y1, pz, fx, 0, fz, col);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = base + i * 2, A = pts[i], B = pts[i + 1];
    // orden según hacia dónde mira la cara
    const tx = B[0] - A[0], tz = B[1] - A[1];
    const [nx, nz] = nrm[i];
    const front = (tx * nz - tz * nx) * facing; // (t × up) · (n·facing)
    if (front > 0) b.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    else b.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
}
// línea pintada: tira de ancho `wd` sobre la polilínea, con la columna del atlas
function paint(b, pts, wd, y, kind, period, hfn) {
  if (pts.length < 2) return;
  const nrm = normals(pts), hw = wd / 2;
  const u0 = (kind + 0.06) / COLS, u1 = (kind + 0.94) / COLS;
  const base = b.count;
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i) dist += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const [x, z] = pts[i], [nx, nz] = nrm[i];
    const v = period ? dist / period : 0.25;
    const lx = x + nx * hw, lz = z + nz * hw, rx = x - nx * hw, rz = z - nz * hw;
    b.vert(lx, (hfn ? hfn(lx, lz) : 0) + y, lz, 0, 1, 0, C.white, u0, v);
    b.vert(rx, (hfn ? hfn(rx, rz) : 0) + y, rz, 0, 1, 0, C.white, u1, v);
  }
  for (let i = 0; i < pts.length - 1; i++) { const a = base + i * 2; b.idx.push(a, a + 3, a + 1, a, a + 2, a + 3); }
}
function offsetPts(pts, nrm, o) { return pts.map((p, i) => [p[0] + nrm[i][0] * o, p[1] + nrm[i][1] * o]); }

// ---------------- cruces ----------------
// vértices compartidos por calles de carro; grado = segmentos que llegan (3 o más = cruce)
function findCrossings(roads) {
  const map = new Map();
  roads.forEach((r, ri) => {
    if (!DRIVE.has(r.t)) return;
    const n = r.p.length / 2;
    for (let i = 0; i < n; i++) {
      const k = r.p[i * 2] + ',' + r.p[i * 2 + 1];
      let e = map.get(k);
      if (!e) map.set(k, (e = { x: r.p[i * 2], z: r.p[i * 2 + 1], deg: 0, arms: [] }));
      e.deg += i === 0 || i === n - 1 ? 1 : 2;
      e.arms.push({ ri, i, n });
    }
  });
  const out = new Map();
  for (const [k, e] of map) if (e.deg >= 3) out.set(k, e);
  for (const e of out.values()) {
    const ranks = e.arms.map((a) => RANK[roads[a.ri].t] ?? 0.5).sort((a, b) => b - a);
    // brazos que cuentan (un vértice en medio de la calle son dos brazos): hacen falta 3 de calles de verdad
    let segs = 0;
    for (const a of e.arms) if ((RANK[roads[a.ri].t] ?? 0.5) >= 0.9) segs += a.i === 0 || a.i === a.n - 1 ? 1 : 2;
    e.sig = segs >= 3 && ranks[0] + ranks[1] >= 3 && ranks[0] >= 1.6 && !e.arms.some((a) => roads[a.ri].t === 'motorway');
    // ancho de la otra calle, para cortar aceras y líneas antes del cruce
    e.wOther = (ri) => { let w = 0; for (const a of e.arms) if (a.ri !== ri) w = Math.max(w, roads[a.ri].w); return w; };
  }
  // dos semáforos muy juntos (avenida con parterre): se quedan los dos; uno a menos de 9 m de otro, no
  const sigs = [...out.values()].filter((e) => e.sig);
  for (let i = 0; i < sigs.length; i++) for (let j = 0; j < i; j++) {
    if (sigs[j].sig && Math.hypot(sigs[i].x - sigs[j].x, sigs[i].z - sigs[j].z) < 9) { sigs[i].sig = false; break; }
  }
  return out;
}
// tramos libres de la calle r (fuera de los cruces), con el corte `pad` además de media calle cruzada
function freeSpans(r, ri, pts, cum, crossings, pad, padSig) {
  const cut = [];
  for (let i = 0; i < pts.length; i++) {
    const e = crossings.get(r.p[i * 2] + ',' + r.p[i * 2 + 1]);
    if (!e) continue;
    const t = e.wOther(ri) / 2 + (e.sig ? padSig : pad);
    cut.push([cum[i] - t, cum[i] + t]);
  }
  cut.sort((a, b) => a[0] - b[0]);
  const L = cum[cum.length - 1], spans = [];
  let t = 0;
  for (const [a, b] of cut) { if (a > t + 1) spans.push([t, a]); t = Math.max(t, b); }
  if (L > t + 1) spans.push([t, L]);
  return spans;
}

// índice de tramos de calle del chunk: ¿el punto cae sobre otra calzada? (para no tapar una calle vecina)
function roadIndex(roads) {
  const CS = 20, cells = new Map();
  roads.forEach((r, ri) => {
    if (!DRIVE.has(r.t)) return;
    const hw = r.w / 2;
    for (let i = 0; i < r.p.length - 2; i += 2) {
      const sg = [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], hw, ri];
      const i0 = Math.floor((Math.min(sg[0], sg[2]) - hw) / CS), i1 = Math.floor((Math.max(sg[0], sg[2]) + hw) / CS);
      const j0 = Math.floor((Math.min(sg[1], sg[3]) - hw) / CS), j1 = Math.floor((Math.max(sg[1], sg[3]) + hw) / CS);
      for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) {
        const k = a * 100003 + b;
        let l = cells.get(k);
        if (!l) cells.set(k, (l = []));
        l.push(sg);
      }
    }
  });
  return (x, z, ri, pad = 0.1) => {
    const l = cells.get(Math.floor(x / CS) * 100003 + Math.floor(z / CS));
    if (!l) return false;
    for (const [ax, az, bx, bz, hw, rj] of l) {
      if (rj === ri) continue;
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < hw + pad) return true;
    }
    return false;
  };
}

// ---------------- todo junto ----------------
// ctx: { flat, marks, sem, bulbs, pools, hfn, box:{x0,z0,x1,z1}, tier, metro:[{x,z}], isFree(x,z) }
export function addStreetDetail(roads, ctx) {
  const { flat, marks, sem, bulbs, pools, hfn, box, tier } = ctx;
  const inBox = (x, z) => x >= box.x0 && x < box.x1 && z >= box.z0 && z < box.z1;
  const free = (x, z) => inBox(x, z) && (!ctx.isFree || ctx.isFree(x, z));
  const crossings = findCrossings(roads);
  const onRoad = roadIndex(roads);
  const step = hfn ? 5 : 0;
  const nearCross = (x, z, r) => { for (const e of crossings.values()) if (Math.abs(e.x - x) < r && Math.abs(e.z - z) < r && Math.hypot(e.x - x, e.z - z) < r) return true; return false; };
  const metro = ctx.metro || [];
  const nearMetro = (x, z, r) => metro.some((s) => Math.abs(s.x - x) < r && Math.abs(s.z - z) < r);

  roads.forEach((r, ri) => {
    if (!DRIVE.has(r.t) || r.b) return;
    const pts = toPts(r.p), cum = cumul(pts), L = cum[cum.length - 1];
    if (L < 2) return;
    const hw = r.w / 2;
    // --- aceras elevadas con bordillo (no en entradas de servicio) ---
    if (r.t !== 'service') {
      const sides = r.m ? [-r.m] : [1, -1];
      const walkCol = [C.walk, C.walk2, C.walk3][Math.floor(hash2(r.p[0], r.p[1]) * 3)];
      for (const [a, b] of freeSpans(r, ri, pts, cum, crossings, 0.3, 0.3)) {
        const sp0 = subLine(pts, cum, a, b, 6), nrm0 = normals(sp0);
        for (const s of sides) {
          // la acera se corta donde caería sobre otra calzada (carriles paralelos, curvas de un cruce)
          const ok = sp0.map((p, i) => !onRoad(p[0] + nrm0[i][0] * s * (hw + 1.0), p[1] + nrm0[i][1] * s * (hw + 1.0), ri, 0.6));
          let i = 0;
          while (i < sp0.length) {
            if (!ok[i]) { i++; continue; }
            let j = i;
            while (j + 1 < sp0.length && ok[j + 1]) j++;
            if (j > i) {
              const sp = sp0.slice(i, j + 1), nrm = nrm0.slice(i, j + 1);
              // la cuneta es la propia calzada; la cara del bordillo baja hasta ella (sin capas casi a la misma altura)
              face(flat, sp, nrm, s * (hw + 0.02), 0.06, Y_LIP, -s, C.face, hfn);
              band(flat, sp, nrm, s * (hw + 0.02), s * (hw + 0.26), Y_LIP, C.lip, hfn);
              band(flat, sp, nrm, s * (hw + 0.26), s * (hw + WALK), Y_WALK, walkCol, hfn, true);
            }
            i = j + 1;
          }
        }
      }
    }
    // --- líneas pintadas ---
    if (MARKED.has(r.t) && r.w >= 6.4) {
      const yl = (MARKED.has(r.t) && !r.o && r.w >= 9 ? 0.12 : 0.1) + 0.012;
      const oneway = !!(r.o || r.m);
      const edgeWhite = r.t === 'trunk' || r.t === 'primary' || r.t === 'motorway';
      for (const [a, b] of freeSpans(r, ri, pts, cum, crossings, 1.6, 5.6)) {
        const sp = subLine(pts, cum, a, b, step), nrm = normals(sp);
        const line = (o, wd, kind, period) => paint(marks, o ? offsetPts(sp, nrm, o) : sp, wd, yl, kind, period, hfn);
        if (oneway) {
          const lanes = Math.max(1, Math.min(5, Math.round(r.w / 3.4)));
          for (let k = 1; k < lanes; k++) line(-hw + (k * r.w) / lanes, 0.16, PAINT.whiteDash, 9);
          if (r.m) line(r.m * (hw - 0.4), 0.16, PAINT.yellow, 0);
          if (edgeWhite) line(-(r.m || 1) * (hw - 0.4), 0.16, PAINT.white, 0);
          else if (!r.m && r.w >= 9) { line(hw - 0.4, 0.14, PAINT.white, 0); line(-hw + 0.4, 0.14, PAINT.white, 0); }
        } else {
          const per = Math.max(1, Math.round(r.w / 6.8));
          if (per >= 2 && r.t !== 'tertiary') line(0, 0.46, PAINT.double, 0);
          else line(0, 0.16, PAINT.yellowDash, 9);
          for (let k = 1; k < per; k++) for (const s of [1, -1]) line(s * k * (hw / per), 0.16, PAINT.whiteDash, 9);
          if (edgeWhite) for (const s of [1, -1]) line(s * (hw - 0.4), 0.16, PAINT.white, 0);
        }
      }
    }
    // --- basureros: papeleras en la acera; contenedores en calles de barrio ---
    if (tier >= 1 || hash2(r.p[1], r.p[0]) < 0.5) {
      const bins = BIN_ROADS.has(r.t), cont = r.t === 'residential' && tier >= 1;
      if (bins || cont) {
        const stepB = bins ? 52 : 150;
        let k = 0;
        for (let d = 9 + hash2(r.p[2] || 0, r.p[0]) * stepB; d < L - 4; d += stepB) {
          const [x, z, ux, uz] = pointAt(pts, cum, bins ? d : lejosDelFarol(r, d));
          const s = r.t === 'pedestrian' ? 1 : r.m ? -r.m : (k++ % 2 ? 1 : -1);
          const nx = -uz, nz = ux;
          if (r.t === 'pedestrian') {
            const off = hw - 0.6;
            const bx = x + nx * s * off, bz = z + nz * s * off;
            if (free(bx, bz)) addBin(flat, bx, (hfn ? hfn(bx, bz) : 0) + 0.08, bz);
            continue;
          }
          if (nearCross(x, z, 9)) continue;
          if (bins) {
            const off = hw + 0.75, bx = x + nx * s * off, bz = z + nz * s * off;
            if (free(bx, bz) && !onRoad(bx, bz, ri)) addBin(flat, bx, (hfn ? hfn(bx, bz) : 0) + Y_WALK, bz);
          } else {
            // en la acera, pegado al bordillo: el carril llega casi hasta el borde y los carros se lo llevaban por delante
            const off = hw + CONTENEDOR, bx = x + nx * s * off, bz = z + nz * s * off, fx = bx + nx * s * 0.6, fz = bz + nz * s * 0.6;
            const pisa = [[-0.8, -0.56], [0.8, -0.56], [-0.8, 0.56], [0.8, 0.56]].some(([l, a]) => onRoad(bx + ux * l + nx * a, bz + uz * l + nz * a, -1, 0)); // ni una esquina en la calzada: ni en otra calle ni en una curva de esta
            if (free(bx, bz) && free(fx, fz) && !pisa && !onRoad(bx, bz, ri, 0.8) && !enRioja(bx, bz)) addContainer(flat, bx, (hfn ? hfn(bx, bz) : 0) + Y_WALK, bz, Math.atan2(-uz, ux), hash2(bx, bz));
          }
        }
      }
    }
    // --- paradas de bus en avenidas (nunca encima de una estación de la Metrovía) ---
    if (BUS_ROADS.has(r.t) && r.w >= 9 && L > 40) {
      let k = Math.floor(hash2(r.p[0], r.p[1] + 7) * 2);
      for (let d = 60 + hash2(r.p[1], r.p[0] + 3) * 260; d < L - 20; d += 380) {
        const [x, z, ux, uz] = pointAt(pts, cum, d);
        // en sentido único, la parada va a la derecha de quien maneja; con parterre, por fuera
        const s = r.m ? -r.m : r.o ? -1 : (k++ % 2 ? 1 : -1);
        const nx = -uz, nz = ux, off = hw + 1.05;
        const cx = x + nx * s * off, cz = z + nz * s * off;
        if (!free(cx, cz) || nearCross(x, z, 26) || nearMetro(cx, cz, 110) || onRoad(cx, cz, ri, 1.2)) continue;
        addBusStop(flat, bulbs, cx, (hfn ? hfn(cx, cz) : 0) + Y_WALK, cz, ux, uz, nx * s, nz * s, hash2(cx, cz));
        registerStop(cx, (hfn ? hfn(cx, cz) : 0) + Y_WALK, cz, ux, uz, nx * s, nz * s); // gente esperando (citylife.js)
      }
    }
  });

  // --- semáforos, pasos cebra y líneas de pare en los cruces con avenida ---
  // las cebras que caerían encima de otra no se pintan (cebras.js)
  const sinCebra = zebraSkips(crossings, roads, (t) => DRIVE.has(t));
  for (const e of crossings.values()) {
    if (!e.sig || !free(e.x, e.z)) continue;
    const gy = hfn ? hfn(e.x, e.z) : 0;
    const off = hash2(e.x, e.z);
    let axis = null; // primer brazo: fase A; los que se cruzan con él: fase B
    for (const a of e.arms) {
      const r = roads[a.ri];
      if (!DRIVE.has(r.t) || r.t === 'service') continue;
      for (const dir of [-1, 1]) {
        const j = a.i + dir;
        if (j < 0 || j >= a.n) continue;
        let px = r.p[j * 2] - e.x, pz = r.p[j * 2 + 1] - e.z;
        const len = Math.hypot(px, pz);
        if (len < 4) continue;
        const dx = px / len, dz = pz / len;
        const wo = e.wOther(a.ri) / 2, hw = r.w / 2;
        const lx = -dz, lz = dx; // izquierda de la dirección que sale del cruce
        // paso cebra (3 m) y línea de pare
        const zc = wo + 2.6;
        if (zc + 3 < len && !sinCebra.has(zebraKey(e, a, dir))) {
          const cx = e.x + dx * zc, cz = e.z + dz * zc;
          const yl = (MARKED.has(r.t) && !r.o && r.w >= 9 ? 0.12 : 0.1) + 0.013;
          paint(marks, [[cx + lx * (hw - 0.35), cz + lz * (hw - 0.35)], [cx - lx * (hw - 0.35), cz - lz * (hw - 0.35)]], 3, yl, PAINT.zebra, 1.1, hfn);
          // quien llega al cruce viene en sentido -d: si la calle es de una sola vía, solo cuando dir = -1
          const comes = !r.o || dir === -1;
          if (comes) {
            const sx = e.x + dx * (zc + 2.1), sz = e.z + dz * (zc + 2.1);
            // carril de llegada: a la derecha de quien viene (= izquierda de d)
            const o0 = r.o || r.m ? -hw + 0.3 : 0.15, o1 = hw - 0.3;
            paint(marks, [[sx + lx * o0, sz + lz * o0], [sx + lx * o1, sz + lz * o1]], 0.45, yl + 0.001, PAINT.white, 0, hfn);
          }
        }
        const comes = !r.o || dir === -1;
        if (!comes || !sem) continue;
        if (!axis) axis = [dx, dz];
        const phase = (Math.abs(dx * axis[0] + dz * axis[1]) > 0.6 ? 0 : 0.5) + off;
        // poste en la esquina derecha de quien llega, detrás del paso cebra
        const back = Math.min(len - 1, wo + 1.0);
        const qx = e.x + dx * back + lx * (hw + 0.75), qz = e.z + dz * back + lz * (hw + 0.75);
        if (onRoad(qx, qz, a.ri, 0.2)) continue;
        addSignal(sem, qx, gy, qz, dx, dz, -lx, -lz, r.w >= 10 ? Math.min(hw + 0.2, 7) : 0, phase % 1);
      }
    }
  }
}

// semáforo: poste, brazo sobre la calle (si es ancha) y cabezas mirando a quien llega (dirección d)
function addSignal(b, x, gy, z, dx, dz, ax, az, arm, phase) {
  const ry = Math.atan2(dx, dz);
  const H = arm ? 6.0 : 3.6;
  addSem(b, PRIM.cyl6, M(x, gy + H / 2, z, 0.2, H, 0.2), '#8c9298', -1, 0);
  addSem(b, PRIM.box, M(x, gy + 0.35, z, 0.3, 0.7, 0.3, ry), '#f2c230', -1, 0); // base pintada
  const head = (hx, hy, hz) => {
    addSem(b, PRIM.box, M(hx - dx * 0.17, hy, hz - dz * 0.17, 0.62, 1.32, 0.04, ry), '#16171a', -1, 0); // placa
    addSem(b, PRIM.box, M(hx, hy, hz, 0.38, 1.06, 0.3, ry), '#26282c', -1, 0);
    const lens = ['#3d0e0b', '#3b2b07', '#0b3a1e'];
    for (let k = 0; k < 3; k++) {
      const ly = hy + 0.34 - k * 0.34;
      addSem(b, PRIM.box, M(hx + dx * 0.17, ly, hz + dz * 0.17, 0.24, 0.24, 0.06, ry), lens[k], k, phase);
      addSem(b, PRIM.box, M(hx + dx * 0.25, ly + 0.15, hz + dz * 0.25, 0.28, 0.035, 0.16, ry), '#26282c', -1, 0); // visera
    }
  };
  if (arm) {
    const L = arm;
    const ary = Math.atan2(ax, az);
    addSem(b, PRIM.box, M(x + ax * L / 2, gy + H - 0.2, z + az * L / 2, 0.14, 0.14, L, ary), '#8c9298', -1, 0);
    head(x + ax * L, gy + H - 0.95, z + az * L);
    head(x + ax * L * 0.45, gy + H - 0.95, z + az * L * 0.45);
  }
  head(x, gy + (arm ? 3.0 : H - 0.35), z);
}

// papelera verde sobre su poste
function addBin(b, x, y, z) {
  b.addGeometry(PRIM.cyl6, M(x, y + 0.45, z, 0.08, 0.9, 0.08), '#4a4f55');
  b.addGeometry(PRIM.cyl8, M(x, y + 0.78, z, 0.46, 0.62, 0.46), '#2f6b3a');
  b.addGeometry(PRIM.cyl8, M(x, y + 1.11, z, 0.5, 0.06, 0.5), '#24512c');
}
// contenedor de basura con tapa, en la acera y pegado al bordillo; quien camina (a 1,5 m de la calzada) pasa por detrás
export const CONTENEDOR = 0.62; // del borde de la calzada a su centro
// si le toca junto a un farol de la acera (addStreetLamps), se corre a lo largo de la calle
function lejosDelFarol(r, d) {
  const u = d - LAMP_STEP * 0.5 - hash2(r.p[0], r.p[1]) * 10, falta = u - Math.round(u / LAMP_STEP) * LAMP_STEP;
  return Math.abs(falta) < 1.6 ? d + (1.6 - falta) : d;
}
function addContainer(b, x, y, z, ry, h) {
  const body = h < 0.7 ? '#2e5f3a' : '#3d4c5c';
  b.addGeometry(PRIM.box, M(x, y + 0.62, z, 1.5, 1.04, 1.05, ry), body);
  b.addGeometry(PRIM.box, M(x, y + 1.17, z, 1.56, 0.08, 1.12, ry, 0.08), h < 0.7 ? '#244a2d' : '#2d3946');
  b.addGeometry(PRIM.box, M(x, y + 0.06, z, 1.2, 0.12, 0.8, ry), '#202224');
}
// parada de bus: techo con la franja de los colores de la Metrovía, panel trasero, banca,
// letrero azul y un aviso iluminado (de noche se enciende)
const AD = ['#f2d36b', '#9fd8ea', '#f2a490', '#bfe28a', '#e9b8e2'];
function addBusStop(b, bulbs, cx, y, cz, ux, uz, bx, bz, h) {
  const ry = Math.atan2(-uz, ux); // eje x local a lo largo de la calle
  const P = (along, lat) => [cx + ux * along + bx * lat, cz + uz * along + bz * lat];
  const put = (bb, along, lat, y0, sx, sy, sz, col, rx = 0) => {
    const [x, z] = P(along, lat);
    bb.addGeometry(PRIM.box, M(x, y + y0 + sy / 2, z, sx, sy, sz, ry, 0, rx), col);
  };
  // postes y techo
  for (const a of [-1.9, 1.9]) { put(b, a, 0.62, 0, 0.1, 2.5, 0.1, '#8c9298'); put(b, a, -0.5, 0, 0.08, 2.45, 0.08, '#8c9298'); }
  put(b, 0, 0.05, 2.5, 4.5, 0.1, 1.7, '#e2e6e8');
  put(b, 0, -0.86, 2.44, 4.55, 0.2, 0.06, '#1f7a8c');
  put(b, 0, -0.9, 2.4, 4.55, 0.05, 0.04, '#7fbf3f');
  // panel trasero (vidrio esmerilado) y banca
  put(b, 0, 0.64, 0.35, 3.7, 1.85, 0.05, '#a9c4cc');
  put(b, -0.3, 0.38, 0.42, 2.5, 0.07, 0.42, '#3c4a55');
  for (const a of [-1.3, 0.7]) put(b, a, 0.38, 0, 0.07, 0.42, 0.36, '#3c4a55');
  // aviso iluminado en un costado
  put(bulbs, 2.35, 0.1, 0.25, 0.12, 1.75, 1.05, AD[Math.floor(h * AD.length)]);
  put(b, 2.35, 0.1, 0.15, 0.18, 0.12, 1.15, '#8c9298');
  // letrero de parada: poste con placa azul y un cuadro blanco
  put(b, -2.55, -0.55, 0, 0.08, 2.9, 0.08, '#8c9298');
  put(b, -2.55, -0.55, 2.35, 0.05, 0.55, 0.5, '#1f5fa8');
  put(b, -2.55, -0.55, 2.47, 0.06, 0.3, 0.28, '#f4f4f0');
}

// ---------------- faroles ----------------
// postes de acero con brazo y cabeza LED; de noche, la luz llega al piso como un charco suave
const LAMP_STEP = 30;
export function addStreetLamps(roads, flat, bulbs, pools, hfn, x0, z0, x1, z1, ocupado) {
  for (const r of roads) {
    if (!LIT.has(r.t) || r.b) continue;
    const ped = r.t === 'pedestrian';
    const big = !ped && r.w >= 12;
    let acc = LAMP_STEP * 0.5 + hash2(r.p[0], r.p[1]) * 10, k = 0;
    for (let i = 0; i < r.p.length - 2; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.1) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      while (acc < len) {
        // calzada con parterre: los postes van solo por la acera de afuera
        const side = ped ? 0 : r.m ? -r.m : (k++ % 2 ? 1 : -1);
        const off = ped ? 0 : r.w / 2 + 0.75;
        const px = ax + ux * acc - uz * side * off, pz = az + uz * acc + ux * side * off;
        acc += LAMP_STEP;
        if (px < x0 || px >= x1 || pz < z0 || pz >= z1) continue;
        if (ocupado && ocupado(px, pz)) continue; // andén de la Metrovía
        const g0 = hfn ? hfn(px, pz) : 0, gy = g0 + (ped ? 0.08 : Y_WALK);
        if (ped) {
          // farol de paseo: poste bajo con linterna
          flat.addGeometry(TAPER, M(px, gy + 1.9, pz, 1, 3.8, 1), C.poleDark);
          flat.addGeometry(PRIM.box, M(px, gy + 4.32, pz, 0.46, 0.1, 0.46), C.poleDark);
          bulbs.addGeometry(PRIM.box, M(px, gy + 4.05, pz, 0.3, 0.42, 0.3), C.lens);
          pools.addGeometry(poolGeo, M(px, g0 + 0.24, pz, 9, 1, 9), '#ffffff', true);
          pools.addGeometry(poolGeo, M(px, gy + 4.5, pz, 1.1, 1, 1.1), '#ffffff', true);
          continue;
        }
        const H = big ? 8.6 : 7.0, A = big ? 2.2 : 1.7;
        const dx = uz * side, dz = -ux * side; // brazo hacia la calle
        const ry = Math.atan2(dx, dz);
        flat.addGeometry(PRIM.box, M(px, gy + 0.3, pz, 0.32, 0.6, 0.32, ry), C.poleDark);
        flat.addGeometry(TAPER, M(px, gy + H / 2, pz, 1, H, 1), C.pole);
        // brazo con una leve subida y cabeza plana
        flat.addGeometry(PRIM.box, M(px + dx * A / 2, gy + H + 0.12, pz + dz * A / 2, 0.08, 0.08, A, ry, -0.12), C.pole);
        const hx = px + dx * (A + 0.25), hz = pz + dz * (A + 0.25);
        flat.addGeometry(PRIM.box, M(hx, gy + H + 0.25, hz, 0.4, 0.12, 0.78, ry), C.head);
        bulbs.addGeometry(PRIM.box, M(hx, gy + H + 0.18, hz, 0.32, 0.03, 0.6, ry), C.lens);
        pools.addGeometry(poolGeo, M(hx, g0 + 0.24, hz, big ? 16 : 14, 1, big ? 16 : 14), '#ffffff', true);
        pools.addGeometry(poolGeo, M(hx, gy + H + 0.33, hz, 1.3, 1, 1.3), '#ffffff', true);
      }
      acc -= len;
    }
  }
}
