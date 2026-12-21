// El relieve de los cerros leído en Node (lo mismo que src/terrain.js en el juego): public/data/terrain.json + .bin.
// Lo usan los pasos que van después de build-terrain.mjs (build-laderas.mjs).
import { readFileSync } from 'node:fs';

export function loadTerrain(dir = new URL('../public/data/', import.meta.url)) {
  const meta = JSON.parse(readFileSync(new URL('terrain.json', dir)));
  const bytes = new Uint8Array(readFileSync(new URL('terrain.bin', dir)));
  const { cell, step, n, cells } = meta;
  const count = cells.length / 2;
  let i0 = Infinity, j0 = Infinity, i1 = -Infinity, j1 = -Infinity;
  for (let k = 0; k < count; k++) {
    i0 = Math.min(i0, cells[2 * k]); i1 = Math.max(i1, cells[2 * k]);
    j0 = Math.min(j0, cells[2 * k + 1]); j1 = Math.max(j1, cells[2 * k + 1]);
  }
  const W = i1 - i0 + 1, H = j1 - j0 + 1, index = new Int32Array(W * H).fill(-1);
  for (let k = 0; k < count; k++) index[(cells[2 * k + 1] - j0) * W + cells[2 * k] - i0] = k;
  const data = new Float32Array(count * n * n);
  for (let k = 0; k < count; k++) {
    const lo = meta.lo[k], q = meta.q[k], o = k * n * n;
    for (let i = 0; i < n * n; i++) data[o + i] = lo + bytes[o + i] * q;
  }
  const per = cell / step;
  const tileAt = (i, j) => {
    const a = i - i0, b = j - j0;
    if (a < 0 || b < 0 || a >= W || b >= H) return -1;
    return index[b * W + a];
  };
  function heightAt(x, z) {
    const ci = Math.floor(x / cell), cj = Math.floor(z / cell), t = tileAt(ci, cj);
    if (t < 0) return 0;
    const fx = (x - ci * cell) / step, fz = (z - cj * cell) / step;
    let i = Math.floor(fx), j = Math.floor(fz);
    if (i >= per) i = per - 1;
    if (j >= per) j = per - 1;
    const u = fx - i, v = fz - j, o = t * n * n + j * n + i;
    return (data[o] * (1 - u) + data[o + 1] * u) * (1 - v) + (data[o + n] * (1 - u) + data[o + n + 1] * u) * v;
  }
  // pendiente (subida por metro) y la dirección en que sube
  function slopeAt(x, z, d = 3) {
    const gx = (heightAt(x + d, z) - heightAt(x - d, z)) / (2 * d);
    const gz = (heightAt(x, z + d) - heightAt(x, z - d)) / (2 * d);
    return { s: Math.hypot(gx, gz), gx, gz };
  }
  const maxAt = (i, j) => { const t = tileAt(i, j); return t < 0 ? 0 : meta.max[t]; };
  return { meta, heightAt, slopeAt, tileAt, maxAt, hills: meta.hills || [] };
}
