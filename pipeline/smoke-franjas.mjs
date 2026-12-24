// Prueba rápida de las franjas verdes de afuera de las urbanizaciones cerradas de Samborondón (pipeline/franjas.mjs,
// src/franjas.js). Revisa los datos: que franjas.json esté al día con los muros y las calles, que el césped no se
// meta en las salidas, en los edificios ni dentro de las urbanizaciones, y que ningún árbol quede en la calzada, en
// la vereda, dentro de un muro o tapando una portada. Y el armado: que el césped entre en la malla del suelo mirando
// hacia arriba. Uso: node pipeline/smoke-franjas.mjs   (el armado necesita three instalado; sin él se salta con aviso)
import fs from 'node:fs';
import { franjas } from './franjas.mjs';

const DATA = new URL('../public/data/', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, DATA), 'utf8'));
let bad = 0;
const fail = (...a) => { console.error('MAL:', ...a); bad++; };

const raw = fs.readFileSync(new URL('franjas.json', DATA), 'utf8');
const F = JSON.parse(raw);
const fresh = franjas({ write: false });
if (JSON.stringify(fresh) !== raw) fail('franjas.json está viejo: hay que correr «node pipeline/franjas.mjs»');
console.log(`franjas: ${F.n.urbs} de ${F.n.de} urbanizaciones, ${F.n.m} m, ${F.n.arboles} árboles, ${Object.keys(F.chunks).length} chunks, ${Math.round(raw.length / 1024)} KB`);
if (F.n.urbs < 150) fail('muy pocas urbanizaciones con franja', F.n.urbs);
if (F.n.arboles < 1500) fail('muy pocos árboles', F.n.arboles);
if (raw.length > 220 * 1024) fail('el archivo creció demasiado', raw.length);

const places = read('places.json'), manifest = read('manifest.json');
const C = manifest.chunk || 200, RS = C * (manifest.region || 4);
const pip = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const bbox = (p) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } return [x0, z0, x1, z1]; };
const rings = [];
for (const S of Object.values(places)) if (S && Array.isArray(S.etapas)) for (const e of S.etapas) if (e.p && e.p.length >= 6) rings.push({ p: e.p, bb: bbox(e.p), n: e.n });
const gates = [...(places.mocoli?.gates || []), ...(places.celeste?.egates || [])];
const inRing = (x, z) => rings.find((r) => x > r.bb[0] && x < r.bb[2] && z > r.bb[1] && z < r.bb[3] && pip(r.p, x, z));
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const regs = new Map();
const chunkData = (i, j) => {
  const k = Math.floor((i * C) / RS) + '_' + Math.floor((j * C) / RS);
  if (!regs.has(k)) { const f = new URL(`regions/${k}.json`, DATA); regs.set(k, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}); }
  return regs.get(k)[i + '_' + j];
};
const around = (x, z) => { const i = Math.floor(x / C), j = Math.floor(z / C), out = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = chunkData(i + a, j + b); if (c) out.push(c); } return out; };

const cen = (p) => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / (p.length / 2), z / (p.length / 2)]; };
const hid = new Set();
let nh = 0;
for (const [key, c] of Object.entries(F.chunks)) for (let i = 0; i < (c.x || []).length; i += 2) {
  const [a, b] = key.split('_').map(Number), x = c.x[i], z = c.x[i + 1];
  // la casa vive en el chunk de los datos que la trae: ahí la busca world.js
  const h = (chunkData(a, b)?.buildings || []).find((q) => { const [cx, cz] = cen(q.p); return Math.abs(cx - x) < 0.6 && Math.abs(cz - z) < 0.6; });
  if (!h) { fail('casa quitada que no está en su chunk', key, x, z); continue; }
  if (!h.g || h.n || h.k) fail('se quita un edificio que no es de relleno', x, z);
  if (inRing(x, z)) fail('se quita una casa de adentro de una urbanización', x, z);
  hid.add(h); nh++;
}
console.log('casas de relleno que se quitan de la franja:', nh);
if (nh !== F.n.casas) fail('la cuenta de casas quitadas no cuadra', nh, F.n.casas);

let quads = 0, trees = 0, maxOut = 0;
for (const [key, c] of Object.entries(F.chunks)) {
  const [ci, cj] = key.split('_').map(Number);
  for (const g of c.g) {
    if (g.length < 8 || g.length % 4) { fail('cinta mal formada en', key); continue; }
    for (let i = 0; i + 7 < g.length; i += 4) {
      quads++;
      const mx = (g[i] + g[i + 2] + g[i + 4] + g[i + 6]) / 4, mz = (g[i + 1] + g[i + 3] + g[i + 5] + g[i + 7]) / 4;
      if (Math.floor(mx / C) !== ci || Math.floor(mz / C) !== cj) fail('pedazo de césped en otro chunk', key, mx.toFixed(1), mz.toFixed(1));
      for (let k = i; k < i + 8; k += 2) maxOut = Math.max(maxOut, ci * C - g[k], g[k] - (ci + 1) * C, cj * C - g[k + 1], g[k + 1] - (cj + 1) * C);
      const r = inRing(mx, mz);
      if (r) fail('césped dentro de una urbanización:', r.n, mx.toFixed(1), mz.toFixed(1));
      for (const G of gates) if (Math.hypot(mx - G.x, mz - G.z) < G.w / 2) fail('césped en una salida', G.key, mx.toFixed(1), mz.toFixed(1));
      for (const ch of around(mx, mz)) for (const b of ch.buildings || []) if (!hid.has(b) && pip(b.p, mx, mz)) fail('césped bajo un edificio', mx.toFixed(1), mz.toFixed(1));
    }
  }
  for (let i = 0; i < c.t.length; i += 2) {
    trees++;
    const x = c.t[i], z = c.t[i + 1];
    if (Math.floor(x / C) !== ci || Math.floor(z / C) !== cj) fail('árbol en otro chunk', key, x, z);
    const r = inRing(x, z);
    if (r) fail('árbol dentro de una urbanización:', r.n, x, z);
    for (const G of gates) if (Math.hypot(x - G.x, z - G.z) < G.w / 2 + (G.via ? 4.5 : 12)) fail('árbol tapando una portada', G.key, x, z);
    for (const ch of around(x, z)) {
      for (const rd of ch.roads || []) {
        if (!DRIVE.has(rd.t) || rd.u || rd.e || rd.b) continue;
        for (let k = 0; k + 3 < rd.p.length; k += 2) if (segDist(x, z, rd.p[k], rd.p[k + 1], rd.p[k + 2], rd.p[k + 3]) < rd.w / 2 + 1.7 + 0.5) { fail('árbol en la calle o la vereda', x, z); k = 1e9; }
      }
      for (const b of ch.buildings || []) if (!hid.has(b) && pip(b.p, x, z)) fail('árbol dentro de un edificio', x, z);
    }
  }
}
console.log(`${quads} pedazos de césped (${quads * 2} triángulos en todo el mapa), ${trees} árboles; un pedazo se sale como mucho ${maxOut.toFixed(1)} m de su chunk`);
if (trees !== F.n.arboles) fail('la cuenta de árboles no cuadra', trees, F.n.arboles);
if (maxOut > 25) fail('un pedazo se sale demasiado de su chunk', maxOut);

// el armado: el césped entra en la malla del suelo, con la cara hacia arriba y sobre el terreno
let Builder = null, Franjas = null;
try { ({ Builder } = await import('../src/geom.js')); ({ Franjas } = await import('../src/franjas.js')); } catch (e) { console.warn('sin three instalado: se salta el armado (' + String(e.message).split('\n')[0] + ')'); }
if (Builder) {
  const fr = new Franjas();
  fr.chunks = F.chunks;
  let total = 0, down = 0, off = 0;
  for (const key of Object.keys(F.chunks)) {
    const b = new Builder();
    const n = fr.ground(b, key, (x, z) => 0.5, null);
    total += n;
    if (b.idx.length !== n * 6) fail('índices de más o de menos en', key);
    for (let i = 0; i < b.idx.length; i += 3) {
      const [a, c, d] = [b.idx[i], b.idx[i + 1], b.idx[i + 2]].map((k) => [b.pos[k * 3], b.pos[k * 3 + 1], b.pos[k * 3 + 2]]);
      const ny = (c[2] - a[2]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[2] - a[2]);
      if (ny < -1e-6) down++; // 0: la punta de un abanico de esquina
      if (a[1] < 0.537 || a[1] > 0.555) off++;
    }
  }
  console.log(`armado: ${total} pedazos en la malla del suelo`);
  if (down) fail(down, 'triángulos de césped miran hacia abajo');
  if (off) fail(off, 'triángulos de césped fuera de su altura');
  if (total < quads) fail('se armaron menos pedazos que los del archivo', total, quads);
  const b2 = new Builder();
  if (fr.ground(b2, Object.keys(F.chunks)[0], null, () => true) !== 0) fail('el piso de un lugar hecho a mano no se respeta');
  if (new Franjas().ground(new Builder(), '0_0', null, null) !== 0 || new Franjas().trees('0_0').length) fail('sin datos debería quedar como antes');
}
if (bad) { console.error(bad, 'errores'); process.exit(1); }
console.log('franjas: todo bien');
