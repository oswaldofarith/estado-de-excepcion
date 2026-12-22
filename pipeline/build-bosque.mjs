// Bosque tropical de los cerros protegidos: Cerro Blanco, Cerro Azul, San Eduardo, Cerro Paraíso y Cerro Colorado.
// Arma una máscara de celdas de 10 m (20×20 por chunk) donde va bosque denso; src/bosque.js pone un árbol por celda
// y pinta el suelo de verde.
//
// Dónde va el bosque:
//   - dentro del contorno de OpenStreetMap de cada bosque protector (Bosque Protector Cerro Blanco, el bosque de
//     Cerro Azul, Bosques de Bellavista para San Eduardo y Paraíso, Bosque Protector Cerro Colorado);
//   - y en las lomas que esos contornos dejan fuera pero que en las imágenes satelitales también son bosque: toda la
//     cordillera de Cerro Blanco y Cerro Azul al norte de la Vía a la Costa y al oeste de la Perimetral (sobre la
//     planta de cemento, detrás de Puerto Azul, Terra Nostra, Laguna Club y Portal al Sol), y las lomas vacías de
//     Cerro Colorado hacia Metrópolis y la Narcisa de Jesús. Ahí cuenta como loma lo que sube más de MIN_H.
// Dónde no: calles y caminos (con un margen), cerca de casas (también las de las laderas), en las canteras, la
// planta de cemento y la franja de bancos de cantera sobre ella, terrenos residenciales, industriales o
// comerciales, cementerios, agua, canchas, parqueos, plazas, colegios y parques chicos de barrio.
// Es aproximado: los contornos de OSM son gruesos y la franja de las canteras está trazada a ojo sobre la imagen.
// Salida: public/data/bosque.json { cell, n, zones, chunks: { "i_j": [zona, máscara en base64] } }
// Uso: node pipeline/build-bosque.mjs  (después de build-laderas.mjs)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { ORIGIN, CHUNK } from './config.mjs';
import { loadTerrain } from './terrain-node.mjs';

const OUT = new URL('../public/data/', import.meta.url);
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const CELL = 10, N = CHUNK / CELL;
const MIN_H = 2; // m sobre la llanura para contar como loma
const ZONES = ['Cerro Blanco', 'Cerro Azul', 'San Eduardo', 'Cerro Paraíso', 'Cerro Colorado'];
// contornos de OSM (way) y su zona; Bosques de Bellavista se parte en el túnel de San Eduardo
const WOODS = { 1006615647: 0, 916722417: 1, 1105676429: 2, 551285299: 4 };
const TUNNEL_LON = -79.927;
// recuadro de trabajo (m): de Cerro Blanco a Cerro Colorado
const X0 = -22600, X1 = -1000, Z0 = -14200, Z1 = 1600;
const W = Math.ceil((X1 - X0) / CELL), H = Math.ceil((Z1 - Z0) / CELL);
const zone = new Int8Array(W * H).fill(-1), block = new Uint8Array(W * H);

const T = loadTerrain(OUT);
const osm = JSON.parse(gunzipSync(readFileSync(new URL('raw/osm.json.gz', import.meta.url))));
const nodes = new Map();
for (const e of osm.elements) if (e.type === 'node') nodes.set(e.id, e);
const ways = new Map();
for (const e of osm.elements) if (e.type === 'way') ways.set(e.id, e);
const ringOf = (w) => w.nodes.map((id) => nodes.get(id)).filter(Boolean).flatMap((n) => proj(n.lat, n.lon));
const ll = (pts) => pts.flatMap(([lat, lon]) => proj(lat, lon));

// ---------------------------------------------------------------- pintar en la grilla
// relleno de un polígono (coordenadas del mundo, planas) por filas; fn(índice de celda)
function fill(p, fn, holes = []) {
  let zmin = Infinity, zmax = -Infinity;
  for (let k = 1; k < p.length; k += 2) { zmin = Math.min(zmin, p[k]); zmax = Math.max(zmax, p[k]); }
  const j0 = Math.max(0, Math.floor((zmin - Z0) / CELL)), j1 = Math.min(H - 1, Math.floor((zmax - Z0) / CELL));
  for (let j = j0; j <= j1; j++) {
    const z = Z0 + (j + 0.5) * CELL, xs = [];
    for (const q of [p, ...holes]) {
      for (let a = 0, b = q.length - 2; a < q.length; b = a, a += 2) {
        const za = q[a + 1], zb = q[b + 1];
        if (za > z !== zb > z) xs.push(q[a] + ((z - za) / (zb - za)) * (q[b] - q[a]));
      }
    }
    xs.sort((u, v) => u - v);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - X0) / CELL - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - X0) / CELL - 0.5));
      for (let i = i0; i <= i1; i++) fn(j * W + i);
    }
  }
}
// celdas cuyo centro queda a menos de r de un tramo de línea
function nearLine(p, r, fn, closed = false) {
  const n = p.length / 2;
  for (let k = 0; k < (closed ? n : n - 1); k++) {
    const ax = p[k * 2], az = p[k * 2 + 1], bx = p[((k + 1) % n) * 2], bz = p[((k + 1) % n) * 2 + 1];
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - X0) / CELL)), i1 = Math.min(W - 1, Math.floor((Math.max(ax, bx) + r - X0) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - Z0) / CELL)), j1 = Math.min(H - 1, Math.floor((Math.max(az, bz) + r - Z0) / CELL));
    if (i0 > i1 || j0 > j1) continue;
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = X0 + (i + 0.5) * CELL, z = Z0 + (j + 0.5) * CELL;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) fn(j * W + i);
    }
  }
}
const cellXZ = (c) => [X0 + ((c % W) + 0.5) * CELL, Z0 + (Math.floor(c / W) + 0.5) * CELL];
const area = (p) => { let s = 0; for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2) s += p[b] * p[a + 1] - p[a] * p[b + 1]; return Math.abs(s) / 2; };

// ---------------------------------------------------------------- dónde va el bosque
// 1) los contornos de los bosques protectores
for (const [id, zn] of Object.entries(WOODS)) {
  const w = ways.get(+id);
  if (!w) { console.warn('falta el contorno', id); continue; }
  const tx = proj(ORIGIN.lat, TUNNEL_LON)[0];
  fill(ringOf(w), (c) => { zone[c] = zn === 2 && cellXZ(c)[0] > tx ? 3 : zn; });
}
// 2) la cordillera de Cerro Blanco y Cerro Azul: al norte de la Vía a la Costa, al oeste de la Perimetral
const costa = [];
for (const w of ways.values()) {
  if (!w.tags || w.tags.highway !== 'trunk' || !/V[ií]a a la Costa/i.test(w.tags.name || '')) continue;
  for (const id of w.nodes) { const n = nodes.get(id); if (n && n.lon < -79.957 && n.lon > -80.09) costa.push([n.lat, n.lon]); }
}
costa.sort((a, b) => b[1] - a[1]); // de este a oeste
// la vía tiene dos calzadas: por cada tramo de 0,002° queda la del norte
const costaN = [];
for (let lon = -79.957; lon > -80.09; lon -= 0.002) {
  const p = costa.filter((q) => q[1] <= lon && q[1] > lon - 0.002);
  if (p.length) costaN.push([Math.max(...p.map((q) => q[0])), lon - 0.001]);
}
const PERIMETRAL = [[-2.1981, -79.9582], [-2.1949, -79.9587], [-2.1878, -79.9558], [-2.1864, -79.9534], [-2.1843, -79.9518], [-2.1818, -79.9486], [-2.1725, -79.9466], [-2.1605, -79.9466], [-2.1558, -79.9481], [-2.1531, -79.9475], [-2.1444, -79.9464], [-2.1200, -79.9464]];
// anillo: noroeste, noreste, la Perimetral de norte a sur y la Vía a la Costa de este a oeste
const beltRing = ll([[-2.1200, -80.0800], ...PERIMETRAL.slice().reverse(), ...costaN]);
const azulX = proj(ORIGIN.lat, -79.99)[0];
fill(beltRing, (c) => {
  if (zone[c] >= 0) return;
  const [x, z] = cellXZ(c);
  if (T.heightAt(x, z) < MIN_H) return;
  zone[c] = x > azulX ? 1 : 0;
});
// 3) Cerro Colorado: las lomas vacías alrededor del contorno, y el bosque que en la imagen satelital sigue fuera de
// él, hasta la Narcisa de Jesús y bajando al Jardín Botánico (trazado sobre la imagen: 33 px por milésima de grado
// desde el trébol de la Francisco de Orellana y la Narcisa de Jesús, en el píxel 205, 330)
const COLORADO = ll([[-2.0600, -79.9180], [-2.0600, -79.8930], [-2.0910, -79.8930], [-2.0910, -79.9180]]);
fill(COLORADO, (c) => {
  if (zone[c] >= 0) return;
  const [x, z] = cellXZ(c);
  if (T.heightAt(x, z) >= MIN_H + 1) zone[c] = 4;
});
const pxC = (pts) => ll(pts.map(([u, v]) => [-2.07446 - (v - 330) / 33000, -79.9196 + (u - 205) / 33000]));
const COLORADO_IMG = pxC([[290, 290], [450, 170], [600, 110], [700, 60], [728, 60], [728, 640], [660, 700], [560, 730], [470, 700], [450, 560], [470, 430], [470, 380], [330, 380]]);
fill(COLORADO_IMG, (c) => { if (zone[c] < 0) zone[c] = 4; });

// ---------------------------------------------------------------- dónde no
const BLOCK_LANDUSE = new Set(['residential', 'industrial', 'commercial', 'retail', 'construction', 'cemetery', 'landfill', 'brownfield', 'railway', 'garages']);
let nQ = 0;
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
  const p = ringOf(w);
  if (p.length < 6) continue;
  if (t.landuse === 'quarry') { nQ++; fill(p, (c) => (block[c] = 1)); nearLine(p, 20, (c) => (block[c] = 1), true); }
  else if (BLOCK_LANDUSE.has(t.landuse) || t.amenity === 'grave_yard' || t.natural === 'water' || t.waterway === 'riverbank' || t.natural === 'bare_rock' || t.landuse === 'reservoir' || t.landuse === 'basin') {
    fill(p, (c) => (block[c] = 1));
  }
}
// la franja de bancos de cantera sobre la planta de cemento y la tierra removida junto a Portal al Sol (trazadas
// sobre la imagen satelital: píxel → lon/lat con 17 px por milésima de grado desde -80.068, -2.1538)
const px = (pts) => ll(pts.map(([u, v]) => [-2.1538 - v / 17000, -80.068 + u / 17000]));
const BANCOS = px([[30, 325], [200, 315], [330, 365], [560, 405], [800, 438], [800, 495], [560, 478], [330, 455], [200, 425], [30, 405]]);
const PORTAL = px([[1050, 385], [1200, 380], [1330, 410], [1330, 500], [1050, 505]]);
const PLANTA = px([[290, 395], [640, 400], [640, 545], [290, 545]]);
for (const p of [BANCOS, PORTAL, PLANTA]) fill(p, (c) => (block[c] = 1));

// calles, casas y áreas del juego (ya con las casas de las laderas)
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const STREET = new Set(['residential', 'living_street', 'unclassified']); // calles de barrio: sin bosque a los lados
const AREA_BLOCK = new Set(['pitch', 'campus', 'parking', 'plaza', 'airfield', 'apron', 'water']);
const RDIR = new URL('regions/', OUT);
let nB = 0, nR = 0;
for (const f of readdirSync(RDIR)) {
  const reg = JSON.parse(readFileSync(new URL(f, RDIR)));
  for (const [k, d] of Object.entries(reg)) {
    const [ci, cj] = k.split('_').map(Number);
    if ((ci + 1) * CHUNK < X0 || ci * CHUNK > X1 || (cj + 1) * CHUNK < Z0 || cj * CHUNK > Z1) continue;
    for (const b of d.buildings) { nB++; fill(b.p, (c) => (block[c] = 1)); nearLine(b.p, 7, (c) => (block[c] = 1), true); }
    for (const r of d.roads) {
      if (r.u) continue; // túneles: bajo el cerro
      nR++;
      const m = DRIVE.has(r.t) ? r.w / 2 + 5 : r.t === 'steps' ? r.w / 2 + 4 : r.w / 2 + 2.5;
      nearLine(r.p, m, (c) => (block[c] = 1));
      if (STREET.has(r.t)) nearLine(r.p, 18, (c) => (block[c] = 1));
    }
    for (const a of d.areas) {
      if (AREA_BLOCK.has(a.k) || (a.k === 'park' && area(a.p) < 30000)) fill(a.p, (c) => (block[c] = 1));
    }
  }
}

// ---------------------------------------------------------------- salida por chunk
const manifest = JSON.parse(readFileSync(new URL('manifest.json', OUT)));
const loaded = (i, j) => {
  if (`${i}_${j}` in manifest.chunks) return true;
  const B = manifest.bounds;
  if ((i + 1) * CHUNK <= B.minX || i * CHUNK >= B.maxX || (j + 1) * CHUNK <= B.minZ || j * CHUNK >= B.maxZ) return false;
  for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) if (T.heightAt(i * CHUNK + a * 50, j * CHUNK + b * 50) >= 1.5) return true;
  return false;
};
const chunks = {};
const per = new Array(ZONES.length).fill(0);
let cells = 0;
for (let cj = Math.floor(Z0 / CHUNK); cj * CHUNK < Z1; cj++) for (let ci = Math.floor(X0 / CHUNK); ci * CHUNK < X1; ci++) {
  const bits = new Uint8Array((N * N) / 8), cnt = new Array(ZONES.length).fill(0);
  let any = 0;
  for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
    const i = Math.floor((ci * CHUNK - X0) / CELL) + q, j = Math.floor((cj * CHUNK - Z0) / CELL) + r;
    if (i < 0 || j < 0 || i >= W || j >= H) continue;
    const c = j * W + i;
    if (zone[c] < 0 || block[c]) continue;
    const bit = r * N + q;
    bits[bit >> 3] |= 1 << (bit & 7);
    cnt[zone[c]]++; any++;
  }
  if (!any || !loaded(ci, cj)) continue;
  const zn = cnt.indexOf(Math.max(...cnt));
  chunks[`${ci}_${cj}`] = [zn, Buffer.from(bits).toString('base64')];
  per[zn] += any; cells += any;
}
writeFileSync(new URL('bosque.json', OUT), JSON.stringify({ cell: CELL, n: N, zones: ZONES, chunks }));
console.log('bosque:', Object.keys(chunks).length, 'chunks,', cells, 'celdas (', (cells / 100).toFixed(0), 'ha );',
  ZONES.map((z, k) => `${z} ${(per[k] / 100).toFixed(0)} ha`).join(', '), `; ${nQ} canteras, ${nB} casas, ${nR} calles`);
