// Capturas de las franjas verdes de afuera de las urbanizaciones cerradas de Samborondón (src/franjas.js): la misma
// vista antes (sin data/franjas.json, como estaba el juego) y después, de día y de noche, en computadora y teléfono.
// La cámara se pone sola a lo largo del muro, frente a una portada o desde arriba. De paso mide llamadas de dibujo,
// triángulos y cuadros por segundo antes y después. Chromium sin pantalla (WebGL por software).
// Uso: BASE=http://localhost:4173/ node pipeline/shots-franjas.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const DATA = new URL('../public/data/', import.meta.url);
const F = JSON.parse(fs.readFileSync(new URL('franjas.json', DATA), 'utf8'));
const places = JSON.parse(fs.readFileSync(new URL('places.json', DATA), 'utf8'));
const gates = [...(places.mocoli?.gates || []), ...(places.celeste?.egates || [])];

// el pedazo de franja más cercano a un punto: centro, dirección a lo largo del muro y hacia la calle
const pieces = [];
for (const c of Object.values(F.chunks)) for (const g of c.g) for (let i = 0; i + 7 < g.length; i += 4) {
  const ix = (g[i] + g[i + 4]) / 2, iz = (g[i + 1] + g[i + 5]) / 2, ox = (g[i + 2] + g[i + 6]) / 2, oz = (g[i + 3] + g[i + 7]) / 2;
  const L = Math.hypot(g[i + 4] - g[i], g[i + 5] - g[i + 1]) || 1, w = Math.hypot(ox - ix, oz - iz) || 1;
  pieces.push({ ix, iz, ox, oz, w, ux: (g[i + 4] - g[i]) / L, uz: (g[i + 5] - g[i + 1]) / L, nx: (ox - ix) / w, nz: (oz - iz) / w });
}
const nearest = ([x, z]) => pieces.reduce((b, p) => (Math.hypot(p.ix - x, p.iz - z) < Math.hypot(b.ix - x, b.iz - z) ? p : b));
const view = (s) => {
  if (s.cam) return s;
  if (s.gate) {
    const G = gates.filter((g) => g.key === s.gate).sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0))[0];
    if (!G) throw new Error('no hay portada ' + s.gate);
    const lx = -G.oz, lz = G.ox, d = s.dist || 30;
    return { en: [G.x + G.ox * 9, G.z + G.oz * 9], cam: [G.x + G.ox * d + lx * 13, s.h || 8, G.z + G.oz * d + lz * 13], look: [G.x + lx * -3, 2, G.z + lz * -3] };
  }
  const p = nearest(s.near), k = s.flip ? -1 : 1, ux = p.ux * k, uz = p.uz * k;
  const mx = (p.ix + p.ox) / 2, mz = (p.iz + p.oz) / 2;
  if (s.air) return { en: [p.ox + p.nx * 4, p.oz + p.nz * 4], cam: [mx + p.nx * 38 - ux * 45, 48, mz + p.nz * 38 - uz * 45], look: [mx + ux * 25, 0, mz + uz * 25] };
  return { en: [p.ox + p.nx * 4 + ux * 6, p.oz + p.nz * 4 + uz * 6], cam: [p.ox + p.nx * 4.5 - ux * 16, s.h || 4.6, p.oz + p.nz * 4.5 - uz * 16], look: [mx + ux * 30, 0.6, mz + uz * 30] };
};

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
const spots = [
  { key: 'elrio-dia', near: [2298, -6479], hora: 10, tel: true },
  { key: 'elrio-noche', near: [2298, -6479], hora: 21, tel: true },
  { key: 'elrio-aire-dia', near: [2298, -6479], hora: 10, air: true },
  { key: 'castelago-dia', near: [1108, -10701], hora: 15 },
  { key: 'airesdebatan-noche', near: [1706, -12302], hora: 21 },
  { key: 'laserena-dia', near: [4132, -13002], hora: 10, tel: true },
  { key: 'bluebay-dia', near: [2490, -10574], hora: 11 },
  { key: 'rinconada-portada-dia', en: [2304, -6712], cam: [2286, 17, -6700], look: [2318, 1, -6742], hora: 10, tel: true },
  { key: 'rinconada-portada-noche', en: [2304, -6712], cam: [2286, 17, -6700], look: [2318, 1, -6742], hora: 21 },
];

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
for (const size of sizes) {
  for (const spot of spots) {
    if (size.name === 'tel' && !spot.tel) continue;
    let v;
    try { v = view(spot); } catch (e) { report.push({ file: `${size.name}-${spot.key}`, failed: String(e), errors: [] }); continue; }
    for (const fase of ['antes', 'despues']) {
      const ctx = await browser.newContext(size);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error' && !/franjas\.json|404/.test(m.text())) errors.push(m.text()); });
      if (fase === 'antes') await page.route('**/data/franjas.json', (r) => r.fulfill({ status: 404, body: '' }));
      const file = `${size.name}-${spot.key}-${fase}`;
      const t0 = Date.now();
      try {
        await page.goto(`${base}?en=${v.en.map((n) => Math.round(n)).join(',')}&hora=${spot.hora}&${size.q}`, { waitUntil: 'load' });
        await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
        await page.click('#play');
        await page.waitForTimeout(6000);
        await page.evaluate((t) => {
          const g = window.__gye, d = g.daynight, cam = g.camera;
          d.update = () => d.apply();
          // los muros y portadas cercanos, de una vez (en el juego se arman uno cada 0,4 s)
          if (g.landmarks) g.landmarks.prepare(g.player.pos.x, g.player.pos.z, 400);
          const la = cam.lookAt.bind(cam);
          cam.lookAt = () => { cam.position.set(t.cam[0], t.cam[1], t.cam[2]); la(t.look[0], t.look[1], t.look[2]); };
        }, v);
        await page.waitForTimeout(3500);
        const info = await page.evaluate(async () => {
          const g = window.__gye, r = g.renderer.info, fr = g.world.franjas;
          const fps = await new Promise((res) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 4000) requestAnimationFrame(f); else res(Math.round((n * 10000) / (performance.now() - t)) / 10); }; requestAnimationFrame(f); });
          // un cuadro completo: en calidad alta son varias pasadas (sombra, escena, brillo) y se suman todas
          r.autoReset = false;
          const una = () => new Promise((res) => requestAnimationFrame(() => { r.reset(); requestAnimationFrame(() => res([r.render.calls, r.render.triangles])); }));
          const m = [];
          for (let i = 0; i < 5; i++) m.push(await una());
          r.autoReset = true;
          m.sort((a, b) => a[0] - b[0]);
          return { calls: m[2][0], triangles: m[2][1], geometries: r.memory.geometries, fps, franjas: fr ? Object.keys(fr.chunks).length : -1, calidad: g.look ? g.look.name : '-' };
        });
        await page.screenshot({ path: `${out}/${file}.png`, timeout: 120000 });
        report.push({ file, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
      } catch (e) {
        report.push({ file, failed: String(e), errors });
      }
      console.log(JSON.stringify(report[report.length - 1]));
      await ctx.close();
    }
  }
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
// antes y después, lado a lado
const pair = (k) => [report.find((r) => r.file === k + '-antes'), report.find((r) => r.file === k + '-despues')];
const lines = ['vista | llamadas antes → después | triángulos antes → después | cuadros/s antes → después'];
for (const size of sizes) for (const s of spots) { const [a, d] = pair(`${size.name}-${s.key}`); if (a && d && !a.failed && !d.failed) lines.push(`${size.name}-${s.key} | ${a.calls} → ${d.calls} | ${a.triangles} → ${d.triangles} | ${a.fps} → ${d.fps}`); }
fs.writeFileSync(`${out}/rendimiento.txt`, lines.join('\n') + '\n');
console.log(lines.join('\n'));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
