// Relieve de los cerros (Santa Ana, del Carmen, Sauces 9, Lomas de Urdesa, Mapasingue, San Eduardo,
// Mirador del Norte y San Felipe) a partir del modelo de elevación Copernicus (pipeline/build-terrain.mjs).
// El terreno viene en mosaicos de 200 m (los mismos cuadros del mapa) con una altura cada 10 m;
// fuera de los mosaicos el suelo está a 0.
let T = null;

export async function loadTerrain(base) {
  try {
    const [meta, raw] = await Promise.all([
      fetch(base + 'terrain.json').then((r) => (r.ok ? r.json() : null)),
      fetch(base + 'terrain.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
    ]);
    if (!meta) return null;
    const { cell, step, n, cells, max } = meta;
    const count = cells.length / 2;
    // donde no se puede servir un .bin (la página de Claude), el mismo contenido va en base64 en terrain.bin.json
    let bin = raw && raw.byteLength === count * n * n ? raw : null;
    if (!bin) {
      const j = await fetch(base + 'terrain.bin.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (j && j.b64) { const s = atob(j.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); bin = u.buffer; }
    }
    if (!bin || bin.byteLength !== count * n * n) return null;
    let i0 = Infinity, j0 = Infinity, i1 = -Infinity, j1 = -Infinity;
    for (let k = 0; k < count; k++) {
      i0 = Math.min(i0, cells[k * 2]); i1 = Math.max(i1, cells[k * 2]);
      j0 = Math.min(j0, cells[k * 2 + 1]); j1 = Math.max(j1, cells[k * 2 + 1]);
    }
    const W = i1 - i0 + 1, H = j1 - j0 + 1;
    const index = new Int32Array(W * H).fill(-1);
    for (let k = 0; k < count; k++) index[(cells[k * 2 + 1] - j0) * W + (cells[k * 2] - i0)] = k;
    const data = decode(meta, new Uint8Array(bin), count, n);
    T = { cell, step, n, per: cell / step, i0, j0, W, H, index, data, max: Float32Array.from(max), meta };
    return meta;
  } catch (e) {
    console.warn('sin relieve', e);
    return null;
  }
}

// cada mosaico: n×n bytes; altura = lo + byte × q (lo y q por mosaico, en terrain.json)
function decode(meta, bytes, count, n) {
  const out = new Float32Array(count * n * n);
  for (let k = 0; k < count; k++) {
    const lo = meta.lo[k], q = meta.q[k], o = k * n * n;
    for (let i = 0; i < n * n; i++) out[o + i] = lo + bytes[o + i] * q;
  }
  return out;
}

export const terrainMeta = () => (T ? T.meta : null);

// índice del mosaico del cuadro (i, j), o -1 si es plano
function tileAt(i, j) {
  const a = i - T.i0, b = j - T.j0;
  if (a < 0 || b < 0 || a >= T.W || b >= T.H) return -1;
  return T.index[b * T.W + a];
}

export function heightAt(x, z) {
  if (!T) return 0;
  const ci = Math.floor(x / T.cell), cj = Math.floor(z / T.cell);
  const t = tileAt(ci, cj);
  if (t < 0) return 0;
  const fx = (x - ci * T.cell) / T.step, fz = (z - cj * T.cell) / T.step;
  let i = Math.floor(fx), j = Math.floor(fz);
  if (i >= T.per) i = T.per - 1;
  if (j >= T.per) j = T.per - 1;
  const u = fx - i, v = fz - j, n = T.n, o = t * n * n + j * n + i, d = T.data;
  return (d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + n] * (1 - u) + d[o + n + 1] * u) * v;
}

// ¿hay relieve en el rectángulo?
export function hillsNear(x0, z0, x1, z1) {
  if (!T) return false;
  for (let j = Math.floor(z0 / T.cell); j <= Math.floor(z1 / T.cell); j++)
    for (let i = Math.floor(x0 / T.cell); i <= Math.floor(x1 / T.cell); i++) if (tileAt(i, j) >= 0) return true;
  return false;
}

// altura máxima del cuadro (i, j); 0 si es plano
export function cellMax(i, j) {
  if (!T) return 0;
  const t = tileAt(i, j);
  return t < 0 ? 0 : T.max[t];
}

// recorre los mosaicos: fn(i, j, max)
export function eachTile(fn) {
  if (!T) return;
  const c = T.meta.cells;
  for (let k = 0; k < c.length / 2; k++) fn(c[k * 2], c[k * 2 + 1], T.max[k]);
}

// Mallas gruesas del relieve (los cerros lejanos de la vista baja en horizon.js y el fondo de world.js):
// con un vértice cada S metros, al pie de un cerro empinado la recta entre un vértice alto y uno bajo pasa
// por encima del suelo llano. En Puerto Santa Ana, junto al Cerro del Carmen, quedaba hasta 17 m encima y
// tapaba la calle, la gente y medio cuerpo del personaje. Esto calcula cuánto bajar cada vértice para que la
// malla quede siempre al menos `margin` bajo el relieve fino: se miran los nodos del relieve dentro de cada
// celda y, donde la malla queda encima, se bajan las esquinas de ese triángulo según su peso en el punto
// (lo mínimo que alcanza), hasta que ningún punto quede encima. Las cimas casi no se mueven.
// cells: [[i, j], ...] celdas dibujadas, partidas por la diagonal (i+1, j)–(i, j+1); base(i, j): altura del
// vértice sin corregir; key(i, j): clave del vértice. Devuelve un Map clave → metros que hay que bajarlo.
export function coarseDrops(S, ox, oz, cells, base, margin = 1, key = (i, j) => i * 1048576 + j) {
  const drop = new Map();
  if (!T) return drop;
  const st = T.step;
  const pts = []; // por punto que queda encima: 3 claves, 3 pesos, altura de la malla sin corregir, tope, 3 alturas de esquina
  for (const [i, j] of cells) {
    const x0 = ox + i * S, z0 = oz + j * S;
    if (!hillsNear(x0, z0, x0 + S, z0 + S)) continue;
    const A = base(i, j), Bv = base(i + 1, j), Dv = base(i, j + 1), E = base(i + 1, j + 1);
    const hi = Math.max(A, Bv, Dv, E);
    for (let zi = Math.ceil(z0 / st); zi * st < z0 + S; zi++) {
      const z = zi * st, v = (z - z0) / S;
      for (let xi = Math.ceil(x0 / st); xi * st < x0 + S; xi++) {
        const x = xi * st, u = (x - x0) / S;
        const t = heightAt(x, z) - margin;
        if (t >= hi) continue; // la malla no puede estar encima
        if (u + v <= 1) {
          const y = A + (Bv - A) * u + (Dv - A) * v;
          if (y > t) pts.push(key(i, j), key(i + 1, j), key(i, j + 1), 1 - u - v, u, v, y, t, A, Bv, Dv);
        } else {
          const y = E + (Dv - E) * (1 - u) + (Bv - E) * (1 - v);
          if (y > t) pts.push(key(i + 1, j + 1), key(i, j + 1), key(i + 1, j), u + v - 1, 1 - u, 1 - v, y, t, E, Dv, Bv);
        }
      }
    }
  }
  const d = (k) => drop.get(k) || 0;
  const ROUNDS = 40;
  for (let it = 0; it < ROUNDS; it++) {
    let left = 0;
    for (let p = 0; p < pts.length; p += 11) {
      const ka = pts[p], kb = pts[p + 1], kc = pts[p + 2], wa = pts[p + 3], wb = pts[p + 4], wc = pts[p + 5];
      const e = pts[p + 6] - wa * d(ka) - wb * d(kb) - wc * d(kc) - pts[p + 7];
      if (e <= 1e-3) continue;
      left++;
      if (it < ROUNDS - 1) {
        // lo mínimo: cada esquina baja según su peso en el punto
        const n2 = wa * wa + wb * wb + wc * wc;
        drop.set(ka, d(ka) + (e * wa) / n2); drop.set(kb, d(kb) + (e * wb) / n2); drop.set(kc, d(kc) + (e * wc) / n2);
      } else {
        // última vuelta: las tres esquinas parejo, que siempre alcanza
        drop.set(ka, d(ka) + e); drop.set(kb, d(kb) + e); drop.set(kc, d(kc) + e);
      }
    }
    if (!left) break;
  }
  return drop;
}
