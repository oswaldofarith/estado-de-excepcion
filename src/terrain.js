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
