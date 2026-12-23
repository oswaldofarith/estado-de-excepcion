// Capturas de los pasos a desnivel y los parterres de las avenidas principales (Guayaquil, Daule y Samborondón) en un
// Chromium sin pantalla (WebGL por software): una vista desde lo alto y otra a la altura de la calle en cada punto,
// para ver que el tablero ya no tapa toda la avenida, que queda calzada a nivel a sus lados y que el parterre no pisa carriles.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ PRE=despues node pipeline/shots-pasos.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const pre = process.env.PRE || 'despues';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
// x,z del punto; a: rumbo de la cámara (grados, 0 = mira al norte); h: altura de la vista alta
const spots = [
  { name: 'paso-orellana', x: -2583, z: -5970, a: 20 },
  { name: 'paso-americas', x: -182, z: -5084, a: 30 },
  { name: 'paso-narcisa', x: 135, z: -5702, a: 0 },
  { name: 'paso-perimetral', x: -7180, z: -3920, a: 0 },
  { name: 'paso-viadaule', x: -4836, z: -3219, a: 0 },
  { name: 'paso-25dejulio', x: -1544, z: 4350, a: 0 },
  { name: 'paso-samborondon', x: 2023, z: -4270, a: 0 },
  { name: 'paso-bombero', x: -5305, z: -3148, a: 0 },
  { name: 'paso-baquerizo', x: -1220, z: -5108, a: 40 },
  { name: 'paso-tanca', x: -948, z: -3042, a: 0 },
  { name: 'parterre-narcisa', x: -3713, z: -13238, a: 0, h: 60 },
  { name: 'parterre-orellana', x: -2506, z: -6979, a: 0, h: 60 },
  { name: 'parterre-25dejulio', x: -1795, z: 8256, a: 0, h: 60 },
  { name: 'parterre-viadaule', x: -5000, z: -3556, a: 0, h: 60 },
  { name: 'parterre-samborondon', x: 1508, z: -8591, a: 0, h: 60 },
  { name: 'parterre-ponce', x: -5350, z: -7221, a: 0, h: 60 },
];
const solo = (process.env.SOLO || '').split(',').filter(Boolean);
for (const spot of spots) {
  if (solo.length && !solo.includes(spot.name)) continue;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const t0 = Date.now();
  try {
    await page.goto(`${base}?en=${spot.x},${spot.z}&hora=11&calidad=alta`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await page.click('#play');
    await page.waitForTimeout(7000);
    await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
    const view = async (h, back, tag) => {
      await page.evaluate(({ x, z, a, h, back }) => {
        const g = window.__gye, r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
        const rad = (a * Math.PI) / 180, y0 = g.suelo.heightAt(x, z);
        r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(x - Math.sin(rad) * back, y0 + h, z + Math.cos(rad) * back); cam.lookAt(x, y0, z); } orig(sc, cam); };
      }, { x: spot.x, z: spot.z, a: spot.a || 0, h, back });
      await page.waitForTimeout(3500);
      await page.screenshot({ path: `${out}/${pre}-${spot.name}-${tag}.png` });
    };
    await view(spot.h || 85, (spot.h || 85) * 0.55, 'alto');
    await view(9, 55, 'calle');
    const info = await page.evaluate(() => { const g = window.__gye, r = g.renderer.info, p = g.player.pos; return { pos: [p.x, p.y, p.z].map(Math.round), calls: r.render.calls, triangles: r.render.triangles }; });
    report.push({ name: spot.name, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
  } catch (e) {
    report.push({ name: spot.name, failed: String(e), errors });
  }
  console.log(JSON.stringify(report[report.length - 1]));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen-${pre}.json`, JSON.stringify(report, null, 2));
if (pre === 'despues' && report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
