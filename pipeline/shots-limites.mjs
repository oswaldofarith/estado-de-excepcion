// Capturas de los límites del mapa (sambonorte.js y las urbanizaciones de la vía a Salitre en mocoli.js) en un Chromium
// sin pantalla (WebGL por software), en tamaño de computadora y de teléfono: el peaje de Samborondón, el del PAN, el
// redondel, el Puente Alterno Norte, la ECOTEC, Plaza Málaga y Málaga 1 y 2; y los límites de antes (el peaje de Chongón
// y El Pantanal), el Terminal Terrestre y el Estadio Modelo para ver que siguen en el juego.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-limites.mjs carpeta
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
  { key: 'peajesamborondon', q: 'en=peajesamborondon&hora=10', tel: true },
  { key: 'peajepan', q: 'en=peajepan&hora=16', tel: true },
  { key: 'sn-redondel', q: 'en=redondelsamborondon&hora=9', tel: true },
  { key: 'sn-pan', q: 'en=pan&hora=17', tel: true },
  { key: 'sn-ecotec', q: 'en=ecotecsamborondon&hora=11' },
  { key: 'sn-plazamalaga', q: 'en=plazamalaga&hora=12', tel: true },
  { key: 'mo-malaga1', q: 'en=malaga1salitre&hora=10', tel: true },
  { key: 'mo-malaga2', q: 'en=malaga2salitre&hora=15' },
  { key: 'mo-lagranvittoria', q: 'en=lagranvittoriasalitre&hora=11' },
  { key: 'sn-barranca', q: 'en=barranca&hora=13' },
  // los límites de antes y lo que ya estaba, para ver que no se perdió
  { key: 'peajechongon', q: 'en=peajechongon&hora=12', need: null },
  { key: 'vd-zoo', q: 'en=pantanal&hora=10', need: null },
  { key: 'terminal', q: 'en=terminal&hora=12', tel: true, need: 'terminal' },
  { key: 'estadio', q: 'en=estadio&hora=16', tel: true, need: 'estadio' },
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
          let meshes = 0, vis = 0; const bb = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
          if (s.obj) s.obj.traverse((m) => {
            if (!m.isMesh) return; meshes++; if (m.visible && m.parent && m.parent.visible !== false) vis++;
            const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; if (!b) return;
            bb.x0 = Math.min(bb.x0, b.min.x); bb.x1 = Math.max(bb.x1, b.max.x); bb.y0 = Math.min(bb.y0, b.min.y); bb.y1 = Math.max(bb.y1, b.max.y); bb.z0 = Math.min(bb.z0, b.min.z); bb.z1 = Math.max(bb.z1, b.max.z);
          });
          for (const k in bb) bb[k] = Math.round(bb[k]);
          list.push({ k: s.key, d: Math.round(d), built: !!s.obj, meshes, vis, inScene: !!(s.obj && s.obj.parent), bb: s.obj && s.key.startsWith('sn-') ? bb : undefined });
        }
        return list.sort((a, b) => a.d - b.d).slice(0, 12);
      });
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
