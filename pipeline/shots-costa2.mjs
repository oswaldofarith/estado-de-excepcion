// Capturas de la Vía a la Costa del km 10 al peaje de Chongón (costa2.js) en un Chromium sin pantalla (WebGL por software),
// en tamaño de computadora y de teléfono: revisa que cada lugar cargue sin errores, cuánto dibuja y cómo se ve.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-costa2.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
// key: lugar de lm.info para la vista de lo alto; tel: también en teléfono
const spots = [
  { key: 'holcim', q: 'en=holcim&hora=10', tel: true },
  { key: 'c2-canteraholcim', q: 'en=canteraholcim&hora=11', tel: true },
  { key: 'c2-huayco', q: 'en=huayco&hora=9' },
  { key: 'c2-sanantonio', q: 'en=sanantonio&hora=15' },
  { key: 'puertohondo', q: 'en=puertohondo&hora=12', tel: true },
  { key: 'peajechongon', q: 'en=peajechongon&hora=17', tel: true },
  { key: 'chongon', q: 'en=chongon&hora=11' },
  { key: 'c2-terranostra', q: 'en=terranostra&hora=10', tel: true },
  { key: 'c2-costasol', q: 'en=costasol&hora=16' },
  { key: 'c2-u-viadivento', q: 'en=viadivento&hora=12' },
  { key: 'c2-farodelporto', q: 'en=farodelporto&hora=9' },
  { key: 'c2-portoalegre', q: 'en=portoalegre&hora=14' },
  { key: 'pe-i1536683426', q: 'en=cargill&hora=13' },
  { key: 'cerroblanco', q: 'en=cerroblanco&hora=8', tel: true },
];
const solo = (process.env.SOLO || '').split(',').filter(Boolean);
for (const size of sizes) {
  for (const spot of spots) {
    if (solo.length && !solo.includes(spot.key)) continue;
    if (size.name === 'tel' && !spot.tel) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    try {
      await page.goto(`${base}?${spot.q}&${size.q}`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(7000);
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(1500);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info, p = g.player.pos;
        return { pos: [p.x, p.y, p.z].map(Math.round), calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures };
      });
      const file = `${size.name}-${spot.key}.png`;
      await page.screenshot({ path: `${out}/${file}` });
      // vista desde lo alto sobre el lugar (la cámara del juego se reemplaza solo para esta captura)
      const seen = await page.evaluate((key) => {
        const g = window.__gye, it = (g.landmarks.info || []).find((i) => i.key === key);
        if (!it) return null;
        const h = Math.max(70, Math.min(150, it.r * 0.9));
        const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
        r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(it.x, h, it.z + h * 0.75); cam.lookAt(it.x, 0, it.z); } orig(sc, cam); };
        return { x: Math.round(it.x), z: Math.round(it.z), h: Math.round(h) };
      }, spot.key);
      await page.waitForTimeout(4000);
      const tri2 = await page.evaluate(() => window.__gye.renderer.info.render.triangles);
      await page.screenshot({ path: `${out}/${size.name}-${spot.key}-alto.png` });
      const sites = await page.evaluate(() => {
        const g = window.__gye, n = g.landmarks.north, p = g.player.pos, list = [];
        for (const s of n.sites) {
          const d = Math.hypot(s.x - p.x, s.z - p.z) - s.r;
          if (d > n.near) continue;
          let meshes = 0; if (s.obj) s.obj.traverse((m) => { if (m.isMesh) meshes++; });
          list.push({ k: s.key, d: Math.round(d), built: !!s.obj, meshes });
        }
        return list.sort((a, b) => a.d - b.d).slice(0, 12);
      });
      report.push({ file, seen, tri_alto: tri2, sites, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
    } catch (e) {
      report.push({ file: `${size.name}-${spot.key}`, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
