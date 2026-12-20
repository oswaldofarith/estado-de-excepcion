// Sauces 9 con más detalle, a partir del croquis de manzanas que mandó Oswaldo (cruzado con las calles y peatonales
// de OpenStreetMap, que en Sauces 9 vienen casi completas: el croquis no está a escala, así que manda OSM).
//
// - Casas adosadas de uno a tres pisos, en lotes angostos (5,5 a 7 m), que dan de frente a las peatonales y a las
//   calles, con su patio delantero cerrado con reja (src/sauces9.js las dibuja con los frentes que se guardan aquí).
//   El fondo de cada casa llega hasta la mitad de la manzana, donde se topa con la casa de la peatonal de atrás.
// - Los bloques multifamiliares en U de los Sectores 1 y 2 (en el croquis, las "U" naranjas alrededor de los
//   parqueaderos "R"): cuatro pisos, cada uno con sus dos alas y el cuerpo del fondo.
// - Nada se construye en los parqueaderos, el parque del mercado, la explanada ni el mercado (son áreas de OSM), ni
//   alrededor de la UPC de Sauces 9 (el punto de partida del juego) ni de la antena del croquis.
// Lo aproximado (porque el croquis no lo dice o no está a escala): el número de pisos y el color de cada casa, el
// ancho de los lotes, la posición y el giro de cada bloque en U y el sitio exacto de la antena.
//
// Lo llama build-chunks.mjs: inSauces9 para que el relleno genérico no ponga casas aquí, y sauces9Fill antes de ese
// relleno. Devuelve places.sauces9 para src/sauces9.js.
import { ORIGIN } from './config.mjs';

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];

// el marco del croquis: A es la esquina de la Isidro Ayora con la calle de Sauces 7 (arriba a la izquierda en el
// croquis); u va por la Isidro Ayora hacia Sauces 6 y v hacia Sauces 3
const A = [-1127, -6176], U = [-0.62019, -0.78445], V = [0.78445, -0.62019];
const G = (u, v) => [A[0] + u * U[0] + v * V[0], A[1] + u * U[1] + v * V[1]];
// de la Isidro Ayora (v = 0) a la calle del lado de Sauces 3 (v ≈ 625), y de la calle de Sauces 7 (u = 0) a la
// avenida del lado de Sauces 6 (u ≈ 745)
export const S9_RING = [G(-3, -3), G(748, -3), G(748, 628), G(-3, 628)];
export function inSauces9(x, z) {
  const dx = x - A[0], dz = z - A[1];
  const u = dx * U[0] + dz * U[1], v = dx * V[0] + dz * V[1];
  return u > -3 && u < 748 && v > -3 && v < 628;
}

// la UPC de Sauces 9 (pipeline/build-police.mjs) y la antena que marca el croquis al pie de la manzana L5
const UPC = P(-2.1294822, -79.8955337);
const ANTENNA = G(147, 337);
// los bloques en U: centro y hacia dónde mira el patio (el lado abierto); del croquis, pasados al mapa con la
// misma transformación que alinea sus manzanas con las de OSM. Los 16 primeros son del Sector 2, los otros del Sector 1.
const BLOCKS = [
  [-1216.9, -6495.4, -1.502], [-1234.0, -6507.9, -1.101], [-1260.6, -6538.3, -0.22], [-1276.7, -6564.1, 0.235],
  [-1195.3, -6504.3, -1.952], [-1204.7, -6529.5, -1.984], [-1245.2, -6551.3, 0.075], [-1261.0, -6579.3, 0.566],
  [-1178.7, -6518.0, -2.411], [-1216.4, -6553.2, 0.931], [-1218.3, -6579.3, 1.405], [-1236.0, -6596.1, 1.121],
  [-1161.7, -6540.8, -2.986], [-1151.9, -6555.7, 3.031], [-1167.3, -6577.4, 2.586], [-1186.0, -6592.0, 2.134],
  [-864.7, -6424.2, -1.102], [-869.8, -6440.0, -0.892], [-824.8, -6444.6, -1.82], [-808.7, -6455.5, -2.319],
  [-849.6, -6473.5, -0.591], [-784.8, -6474.2, -2.957],
];
// los Sectores 2 y 1 (el blanco del croquis alrededor de los bloques): ahí no van casas adosadas, solo los bloques
const SECTORS = [
  [[-1218.9, -6477.2], [-1262.1, -6523.1], [-1257.4, -6530.9], [-1266.7, -6528.0], [-1289.3, -6547.3], [-1288.5, -6573.5],
    [-1270.5, -6590.6], [-1237.7, -6611.1], [-1213.7, -6614.4], [-1202.0, -6604.5], [-1194.1, -6608.0], [-1177.2, -6601.0],
    [-1138.3, -6578.9], [-1130.8, -6559.4], [-1140.7, -6536.9], [-1170.7, -6510.0], [-1200.2, -6489.6]],
  [[-865.3, -6406.3], [-890.4, -6433.6], [-884.9, -6440.3], [-867.6, -6454.9], [-872.6, -6479.2], [-869.8, -6483.8],
    [-835.8, -6485.0], [-831.1, -6470.1], [-798.7, -6468.2], [-798.1, -6485.9], [-781.6, -6485.7], [-758.3, -6482.3],
    [-757.0, -6475.2], [-854.2, -6399.0]],
];
const pip = (x, z, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
};
// OSM: el parque del mercado, la explanada (entre el parque y el mercado) y el mercado
const PARK_ID = 544937231, EXPLANADA_ID = 430652998, MARKET_ID = 47675658;

// casas pintadas como en Sauces: pasteles con alguna de color fuerte
const PAL = ['#f3ead8', '#efe0c4', '#e8eef0', '#f6e7dc', '#e4ead9', '#f2dfd0', '#fbf6ec', '#dfe6ea', '#f4e9b8', '#e7d7e5',
  '#d9e8e0', '#f2c6a0', '#cfe3c1', '#f5d76e', '#a9cbe0', '#f0b8b8', '#b9d7a8', '#f7c873'];
const BLOCK_PAL = ['#efe6d2', '#e9dcc6', '#e3e6df', '#f1e3cf'];
const ROOF = ['#8c8c8c', '#a39b8f', '#7d7a74', '#b5aea2', '#9a8f80'];
const FRONT = new Set(['residential', 'unclassified', 'living_street', 'tertiary', 'secondary', 'primary', 'service', 'pedestrian', 'footway', 'steps']);
const AVENUE = new Set(['primary', 'secondary', 'trunk', 'primary_link', 'secondary_link']);

export function sauces9Fill(ctx) {
  const { roadSegs, grid, gi, fillRing, rectFree, getChunk, chunkKey, flat, ringArea, centroid, r1, rng, ways, wayRing } = ctx;
  const R = rng(20261220);
  const ringOf = (id) => { const w = ways.get(id); return w ? wayRing(w) : null; };
  const park = ringOf(PARK_ID), expl = ringOf(EXPLANADA_ID), market = ringOf(MARKET_ID);
  // la explanada, el parque y el mercado quedan abiertos: ninguna casa encima
  const open = [park, expl, market].filter(Boolean);
  for (const r of open) fillRing(r, 2);
  const free = (x, z) => Math.hypot(x - UPC[0], z - UPC[1]) > 18 && Math.hypot(x - ANTENNA[0], z - ANTENNA[1]) > 8;
  // la base de la antena queda libre
  { const r = []; for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; r.push([ANTENNA[0] + Math.cos(a) * 6, ANTENNA[1] + Math.sin(a) * 6]); } fillRing(r, 2); }
  const push = (ring, levels, col, extra = {}) => {
    if (ringArea(ring) < 0) ring = ring.slice().reverse();
    fillRing(ring, 3);
    const [bx, bz] = centroid(ring);
    getChunk(chunkKey(bx, bz)).buildings.push({ h: r1(levels * 3 + 0.8), c: col, rc: ROOF[Math.floor(R() * ROOF.length)], p: flat(ring), g: 1, ...extra });
  };

  // ---- los bloques en U de los Sectores 1 y 2 ----
  let blocks = 0;
  const placedBlocks = [];
  // si el croquis (que no está a escala) pone el bloque sobre una calle o un parqueadero, se corre unos metros
  const NUDGE = [[0, 0]];
  for (const r of [4, 8, 12]) for (let k = 0; k < 8; k++) NUDGE.push([Math.cos((k / 8) * Math.PI * 2) * r, Math.sin((k / 8) * Math.PI * 2) * r]);
  BLOCKS.forEach(([bx0, bz0, a], bi) => {
    const sector = SECTORS[bi < 16 ? 0 : 1];
    const fx = Math.cos(a), fz = Math.sin(a); // hacia el patio abierto
    const rx = -fz, rz = fx; // a lo ancho
    for (const s of [1, 0.85]) for (const [ox, oz] of NUDGE) {
      const cx = bx0 + ox, cz = bz0 + oz;
      if (!pip(cx, cz, sector) || !free(cx, cz)) continue;
      const L = (u, v) => [cx + rx * u + fx * v, cz + rz * u + fz * v];
      const rect = (u0, u1, v0, v1) => [L(u0, v0), L(u1, v0), L(u1, v1), L(u0, v1)];
      const W = 8 * s, D = 6.5 * s, arm = 5 * s, back = 5 * s;
      const parts = [rect(-W, W, -D, -D + back), rect(-W, -W + arm, -D + back, D), rect(W - arm, W, -D + back, D)];
      // un margen de 1,5 m alrededor para que no quede pegado a la calle ni a otro bloque
      const big = rect(-W - 1.5, W + 1.5, -D - 1.5, D + 1.5);
      if (!rectFree(big)) continue;
      const col = BLOCK_PAL[Math.floor(R() * BLOCK_PAL.length)];
      for (const p of parts) push(p, 4, col, { u9: 1 });
      placedBlocks.push([Math.round(cx * 10) / 10, Math.round(cz * 10) / 10, a]);
      blocks++;
      return;
    }
  });

  // ---- casas adosadas a lo largo de las peatonales y las calles ----
  const segs = roadSegs.filter((s) => FRONT.has(s.type) && inSauces9((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2));
  // primero las peatonales: en Sauces 9 las casas dan de frente a ellas
  const rank = (s) => (s.type === 'footway' || s.type === 'pedestrian' || s.type === 'steps' ? 0 : AVENUE.has(s.type) ? 2 : 1);
  segs.sort((a, b) => rank(a) - rank(b));
  let houses = 0, fronts = 0;
  for (const s of segs) {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], len = Math.hypot(dx, dz);
    if (len < 6) continue;
    const ux = dx / len, uz = dz / len;
    const foot = !s.drive, ave = AVENUE.has(s.type);
    // la reja va al filo de la peatonal o de la vereda; el patio delantero, entre la reja y la casa
    const fence = foot ? s.w / 2 + 0.2 : s.w / 2 + 1.9;
    const patio = ave ? 0 : foot ? 1.6 : 1.5;
    const off = fence + patio;
    for (const side of [-1, 1]) {
      const nx = -uz * side, nz = ux * side;
      let t = 0.5 + R() * 1.5;
      while (t < len - 4) {
        const cx = s.a[0] + ux * t, cz = s.a[1] + uz * t;
        const lotW = ave ? 6 + R() * 2 : 5.5 + R() * 1.5;
        if (t + lotW > len + 1) break;
        const hx = cx + ux * 3 + nx * (off + 4), hz = cz + uz * 3 + nz * (off + 4);
        if (!inSauces9(cx, cz) || !free(hx, hz) || SECTORS.some((r) => pip(hx, hz, r)) || open.some((r) => pip(hx, hz, r) || pip(cx + nx * (off + 1), cz + nz * (off + 1), r))) { t += 3; continue; }
        // hasta dónde llega el fondo: la mitad de la manzana si atrás hay otra peatonal, o hasta lo que haya
        const mx = cx + ux * lotW / 2 + nx * off, mz = cz + uz * lotW / 2 + nz * off;
        let depth = 10 + R() * 3;
        for (let d = 1; d <= 26; d += 1) {
          const i = gi(mx + nx * d, mz + nz * d);
          if (i < 0) { depth = Math.min(depth, d - 1); break; }
          const v = grid[i];
          if (v === 0) continue;
          depth = Math.min(v === 1 ? d / 2 - 0.4 : d - 1.2, 14);
          break;
        }
        if (depth < 4.5) { t += 2; continue; }
        const p0 = [cx + nx * off, cz + nz * off], p1 = [p0[0] + ux * lotW, p0[1] + uz * lotW];
        let placed = false;
        for (const k of [1, 0.85, 0.7]) {
          const d = depth * k;
          if (d < 4.5) break;
          const rect = [p0, p1, [p1[0] + nx * d, p1[1] + nz * d], [p0[0] + nx * d, p0[1] + nz * d]];
          if (!rectFree(rect)) continue;
          const lv = R();
          const levels = ave ? 2 + (lv < 0.3 ? 1 : 0) : lv < 0.3 ? 1 : lv < 0.85 ? 2 : 3;
          push(rect, levels, PAL[Math.floor(R() * PAL.length)], ave ? { s: 1 } : {});
          houses++;
          placed = true;
          if (patio > 0) {
            // el frente con reja (de a a b, con la casa a la izquierda) y el fondo del patio
            let a = [cx + nx * fence, cz + nz * fence], b = [a[0] + ux * lotW, a[1] + uz * lotW];
            if (side < 0) [a, b] = [b, a];
            const ck = getChunk(chunkKey((a[0] + b[0]) / 2, (a[1] + b[1]) / 2));
            (ck.s9 = ck.s9 || []).push(r1(a[0]), r1(a[1]), r1(b[0]), r1(b[1]), r1(patio));
            fronts++;
          }
          break;
        }
        t += placed ? lotW : 2;
      }
    }
  }

  const cen = (r) => (r ? centroid(r).map(r1) : null);
  return {
    ring: flat(S9_RING), sectors: SECTORS.map(flat), blocks: placedBlocks, ant: ANTENNA.map(r1), upc: UPC.map(r1),
    park: park ? flat(park) : null, expl: expl ? flat(expl) : null, market: market ? flat(market) : null,
    parkC: cen(park), explC: cen(expl), marketC: cen(market),
    stats: { houses, blocks, fronts },
    notes: [
      'Calles, peatonales, parqueaderos, parque, explanada y mercado: de OpenStreetMap (coinciden con el croquis).',
      'Aproximado: pisos, colores y ancho de cada casa; posición y giro de los bloques en U; sitio de la antena.',
    ],
  };
}
