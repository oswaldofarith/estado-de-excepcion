// Cuenta en todo el mapa las intersecciones donde la vereda queda encima de la calzada: arma cada cuadro con las
// mismas funciones del juego (veredas.js y streets.js), lo pinta visto desde arriba con celdas de 25 cm y compara la
// altura de la vereda con la del asfalto, juntando cada cuadro con sus vecinos. Tarda cerca de un minuto.
//   node --max-old-space-size=6000 pipeline/contar-veredas.mjs [carpeta del repo] [resultado.json]
// Falla si más de 20 intersecciones tienen 0,5 m² o más de vereda sobre la calzada.
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
const repo = path.resolve(process.argv[2] || '.'), out = process.argv[3];
const DR = new Set(['motorway','trunk','primary','secondary','tertiary','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','residential','unclassified','living_street','service','road']);
const NW = 4;
if (isMainThread) {
  const t0 = Date.now();
  const cols = [];
  const D = path.join(repo, 'public/data/regions/');
  const w = {};
  for (const f of fs.readdirSync(D)) { const c = +f.split('_')[0]; w[c] = (w[c] || 0) + fs.statSync(D + f).size; }
  const cs = Object.entries(w).map(([c, s]) => [+c, s]).sort((a, b) => b[1] - a[1]);
  const jobs = cs.map((c) => c[0]);
  const res = { cruces: [], otros: 0, otrosPts: [], tris: 0, ms: 0, chunks: 0, maxMs: 0 };
  await Promise.all(Array.from({ length: NW }, () => new Promise((ok, ko) => {
    const wk = new Worker(new URL(import.meta.url), { workerData: { repo }});
    const next = () => { const c = jobs.shift(); if (c === undefined) { wk.postMessage(null); ok(); } else wk.postMessage(c); };
    wk.on('message', (m) => { if (m.listo) return next(); for (const c of m.cruces) res.cruces.push(c); res.otros += m.otros; res.otrosPts.push(...m.otrosPts); res.tris += m.tris; res.ms += m.ms; res.chunks += m.chunks; res.maxMs = Math.max(res.maxMs, m.maxMs); next(); });
    wk.on('error', ko);
  })));
  if (out) fs.writeFileSync(out, JSON.stringify(res));
  const malas = res.cruces.filter((e) => e.det + e.base >= 0.5).sort((a, b) => b.det + b.base - a.det - a.base), m2 = res.cruces.reduce((a, e) => a + e.det + e.base, 0);
  console.log(`intersecciones ${res.cruces.length}, con vereda sobre la calzada ${malas.length} (${m2.toFixed(0)} m²); fuera de las intersecciones ${res.otros.toFixed(0)} m²`);
  console.log(`cuadros ${res.chunks}, ${(res.ms / res.chunks).toFixed(1)} ms cada uno, triángulos ${res.tris}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  for (const e of malas.slice(0, 10)) console.log(`  ${e.x},${e.z}: ${(e.det + e.base).toFixed(1)} m²`);
  if (malas.length > 20) { console.error('demasiadas veredas sobre la calzada'); process.exit(1); }
} else {
  const imp = (f) => import(pathToFileURL(path.join(workerData.repo, 'src', f)).href);
  const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
  globalThis.fetch = async (f) => { const b = fs.readFileSync(path.join(workerData.repo, 'public/data', f)); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
  const { Builder } = await imp('geom.js');
  const S = await imp('streets.js');
  const T = await imp('terrain.js');
  const V = await imp('veredas.js');
  await T.loadTerrain('');
  const three = await import('three');
  const WALKC = ['#b3b4b0', '#bbbbb5', '#acaeaa', '#ebe7dc'].map((c) => new three.Color(c));
  const C = 200, PX = 0.25, N = C / PX;
  const D = path.join(workerData.repo, 'public/data/regions/');
  const regs = new Map();
  const reg = (i, j) => { const k = i + '_' + j; if (!regs.has(k)) regs.set(k, fs.existsSync(D + k + '.json') ? JSON.parse(fs.readFileSync(D + k + '.json')) : {}); return regs.get(k); };
  const chunk = (i, j) => reg(Math.floor(i / 4), Math.floor(j / 4))[i + '_' + j];
  const built = new Map(); const st = { ms: 0, maxMs: 0, tris: 0, chunks: 0 };
  const geo = (i, j) => {
    const k = i + '_' + j; let g = built.get(k); if (g !== undefined) return g;
    const d = chunk(i, j); if (!d || !d.roads.length) { built.set(k, null); return null; }
    const hilly = T.hillsNear(i * C, j * C, (i + 1) * C, (j + 1) * C), hfn = hilly ? T.heightAt : null;
    const base = new Builder(), roads = new Builder(), det = new Builder(), x = () => new Builder();
    const ground = d.roads.filter((r) => !r.u && !r.e);
    const t0 = performance.now();
    const plano = V.planoDeCalles(ground, V.vecinasDeRegion(reg(Math.floor(i / 4), Math.floor(j / 4)), i, j), hfn), k1 = (q) => new three.Color(q);
    V.dibujarCalzadas(plano, base, roads, { base: k1('#bdb6a8'), major: k1('#45484e'), asphalt: k1('#4b4e54') });
    S.addStreetDetail(ground, { plano, flat: det, marks: x(), sem: x(), bulbs: x(), pools: x(), hfn, box: { x0: i * C, z0: j * C, x1: (i + 1) * C, z1: (j + 1) * C }, tier: 2, metro: [], isFree: () => true });
    const ms = performance.now() - t0; st.ms += ms; st.maxMs = Math.max(st.maxMs, ms); st.chunks++; st.tris += (base.idx.length + roads.idx.length + det.idx.length) / 3;
    const tri = (b, f) => { const o = []; for (let t = 0; t < b.idx.length; t += 3) { const v = [b.idx[t], b.idx[t + 1], b.idx[t + 2]]; if (f && !v.every((q) => f(b, q))) continue; for (const q of v) o.push(b.pos[q * 3], b.pos[q * 3 + 1], b.pos[q * 3 + 2]); } return Float64Array.from(o); };
    const isW = (b, q) => b.nor[q * 3 + 1] > 0.9 && WALKC.some((c) => Math.abs(c.r - b.col[q * 3]) < 1e-4 && Math.abs(c.g - b.col[q * 3 + 1]) < 1e-4 && Math.abs(c.b - b.col[q * 3 + 2]) < 1e-4);
    g = { roads: tri(roads), base: tri(base), det: tri(det, isW), hilly };
    built.set(k, g); return g;
  };
  const raster = (t, H, x0, z0) => {
    for (let o = 0; o < t.length; o += 9) {
      const ax = (t[o] - x0) / PX - 0.5, ay = t[o + 1], az = (t[o + 2] - z0) / PX - 0.5, bx = (t[o + 3] - x0) / PX - 0.5, by = t[o + 4], bz = (t[o + 5] - z0) / PX - 0.5, cx = (t[o + 6] - x0) / PX - 0.5, cy = t[o + 7], cz = (t[o + 8] - z0) / PX - 0.5;
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
      const j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), j1 = Math.min(N - 1, Math.floor(Math.max(az, bz, cz)));
      if (j1 < j0 || Math.max(ax, bx, cx) < 0 || Math.min(ax, bx, cx) > N) continue;
      const E = [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]];
      for (let j = j0; j <= j1; j++) {
        let lo = Infinity, hi = -Infinity;
        for (const [x, z, X, Z] of E) { if (z === Z) { if (z === j) { lo = Math.min(lo, x, X); hi = Math.max(hi, x, X); } continue; } if ((z <= j && Z >= j) || (Z <= j && z >= j)) { const q = x + ((X - x) * (j - z)) / (Z - z); lo = Math.min(lo, q); hi = Math.max(hi, q); } }
        const i0 = Math.max(0, Math.ceil(lo)), i1 = Math.min(N - 1, Math.floor(hi));
        for (let i = i0; i <= i1; i++) { const l1 = ((bz - cz) * (i - cx) + (cx - bx) * (j - cz)) / d, l2 = ((cz - az) * (i - cx) + (ax - cx) * (j - cz)) / d; const y = l1 * ay + l2 * by + (1 - l1 - l2) * cy, k = j * N + i; if (y > H[k]) H[k] = y; }
      }
    }
  };
  const HA = new Float32Array(N * N), HB = new Float32Array(N * N), HD = new Float32Array(N * N);
  parentPort.on('message', (col) => {
    if (col === null) { process.exit(0); }
    built.clear(); regs.clear(); st.ms = st.maxMs = st.tris = st.chunks = 0;
    // cruces globales de esta columna y sus vecinas
    const nodes = new Map();
    const files = fs.readdirSync(D).filter((f) => Math.abs(+f.split('_')[0] - col) <= 1).map((f) => f.slice(0, -5).split('_').map(Number));
    for (const [ri, rj] of files) { const R = reg(ri, rj); for (const ck in R) R[ck].roads.forEach((r) => {
      if (!DR.has(r.t) || r.u || r.e) return; const n = r.p.length / 2;
      for (let i = 0; i < n; i++) { const k = r.p[i * 2] + ',' + r.p[i * 2 + 1]; let e = nodes.get(k); if (!e) nodes.set(k, (e = { x: r.p[i * 2], z: r.p[i * 2 + 1], deg: 0, calle: 0, w: 0, ch: new Map(), dirs: [], br: 0, t: new Set() }));
        const dg = i === 0 || i === n - 1 ? 1 : 2; e.deg += dg; if (r.t !== 'service') e.calle += dg; e.w = Math.max(e.w, r.w); e.ch.set(ck, (e.ch.get(ck) || 0) + dg); e.t.add(r.t); if (r.b) e.br = 1;
        for (const s of [-1, 1]) if (i + s >= 0 && i + s < n) e.dirs.push(Math.atan2(r.p[(i + s) * 2 + 1] - e.z, r.p[(i + s) * 2] - e.x)); }
    }); }
    const GR = 20, grid = new Map(), cr = [];
    for (const e of nodes.values()) if (e.deg >= 3) { e.r = e.w / 2 + 8; e.det = 0; e.base = 0; e.falta = 0; cr.push(e); for (let a = Math.floor((e.x - e.r) / GR); a <= Math.floor((e.x + e.r) / GR); a++) for (let b = Math.floor((e.z - e.r) / GR); b <= Math.floor((e.z + e.r) / GR); b++) { const k = a * 100003 + b; (grid.get(k) || grid.set(k, []).get(k)).push(e); } }
    let otros = 0; const otrosPts = [];
    for (const [ri, rj] of files) if (ri === col) for (const ck in reg(ri, rj)) {
      const [i, j] = ck.split('_').map(Number); const x0 = i * C, z0 = j * C; let any = false;
      HA.fill(-1e9); HB.fill(-1e9); HD.fill(-1e9);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const g = geo(i + a, j + b); if (!g) continue; any = true; raster(g.roads, HA, x0, z0); raster(g.base, HB, x0, z0); raster(g.det, HD, x0, z0); }
      if (!any) continue;
      let ox = 0, oz = 0, on = 0;
      for (let k = 0; k < N * N; k++) {
        const y = HA[k], top = Math.max(HB[k], HD[k]);
        if (top < -1e8) continue;
        const malo = y > -1e8 && top > y + 0.002, falta = y < -1e8 && HD[k] < -1e8;
        if (!malo && !falta) continue;
        const x = x0 + ((k % N) + 0.5) * PX, z = z0 + (Math.floor(k / N) + 0.5) * PX;
        const l = grid.get(Math.floor(x / GR) * 100003 + Math.floor(z / GR)); let best = null, bd = 1e9;
        if (l) for (const e of l) { const q = Math.hypot(e.x - x, e.z - z) - e.r; if (q < 0 && q < bd) { bd = q; best = e; } }
        if (best) { if (malo) { if (HD[k] > y + 0.002) best.det += PX * PX; else best.base += PX * PX; if (!best.p) best.p = [x, z]; } else if (falta && Math.hypot(best.x - x, best.z - z) < best.w / 2 + 3.5) best.falta += PX * PX; }
        else if (malo) { otros += PX * PX; ox += x; oz += z; on++; }
      }
      if (on > 16) otrosPts.push([ox / on, oz / on, on * PX * PX]);
      // soltar chunks lejanos no hace falta: una columna de regiones cabe en memoria
    }
    const ct = (e) => { e.dirs.sort((a, b) => a - b); let m = 9; for (let q = 0; q < e.dirs.length; q++) { let d = (e.dirs[(q + 1) % e.dirs.length] - e.dirs[q] + Math.PI * 2) % (Math.PI * 2); m = Math.min(m, d); } return Math.round(m * 57.3); };
    parentPort.postMessage({ cruces: cr.filter((e) => Math.floor(e.x / 800) === col).map((e) => ({ x: e.x, z: e.z, deg: e.deg, calle: e.calle, w: e.w, ch: e.ch.size, max: Math.max(...e.ch.values()), ang: ct(e), det: +e.det.toFixed(2), base: +e.base.toFixed(2), falta: +e.falta.toFixed(2), br: e.br, cerro: T.heightAt(e.x, e.z) > 0.05 ? 1 : 0, p: e.p })), otros, otrosPts, ...st });
  });
  parentPort.postMessage({ listo: 1 });
}
