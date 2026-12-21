// Capturas de la Isla Santay, sus dos puentes peatonales y el sur de Durán (santay.js: las ciudadelas, el hospital, el
// Club Difare, la UMO, el Imperio y las fábricas de la vía Durán–Tambo) en un Chromium sin pantalla (WebGL por software),
// en tamaño de computadora y de teléfono: revisa que cada lugar cargue sin errores, cuánto dibuja (lo que pesa en el
// teléfono) y cómo se ve, y que el Malecón y el colegio de Durán sigan.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-santay.mjs carpeta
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
  { key: 'sa-ecoaldea', q: 'en=islasantay&hora=10', tel: true },
  { key: 'sa-basculante', q: 'en=puentebasculantemedio&hora=17', tel: true },
  { key: 'sa-puenteduran', q: 'en=puentesantaymedio&hora=8', tel: true },
  { key: 'sa-cocodrilera', q: 'en=cocodrilera&hora=11' },
  { key: 'sa-mirador', q: 'en=miradorsantay&hora=16' },
  { key: 'sa-muelle', q: 'en=muellesantay&hora=12' },
  { key: 'sd-hospital', q: 'en=hospitalortegamoreira&hora=10', tel: true },
  { key: 'sd-difare', q: 'en=clubdifare&hora=15', tel: true },
  { key: 'sd-umo', q: 'en=umo&hora=9', tel: true },
  { key: 'sd-imperio', q: 'en=imperio&hora=19', tel: true },
  { key: 'sd-loshelechos', q: 'en=loshelechos&hora=12' },
  { key: 'sd-elbosque', q: 'en=elbosque&hora=14' },
  { key: 'sd-brisasdesantay', q: 'en=brisasdesantay&hora=10' },
  { key: 'sd-panorama', q: 'en=panorama&hora=13' },
  { key: 'sd-ladelia', q: 'en=ladelia&hora=11' },
  { key: 'pe-zona-duran', q: 'en=6987,-818&hora=15' },
  // lo que ya estaba, para ver que no se perdió
  { key: 'du-malecon', q: 'en=maleconduran&hora=12', tel: true },
  { key: 'du-isla', q: 'en=colegioislasantay&hora=10' },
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
      // lo que ya estaba sigue armándose
      const checks = await page.evaluate((need) => {
        const n = window.__gye.landmarks.north;
        return { need: need ? !!n.sites.find((s) => s.key === need) : null };
      }, spot.need || null);
      if (checks.need === false) errors.push('falta el lugar ' + spot.need);
      report.push({ file, seen, checks, tri_alto: tri2, sites, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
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
