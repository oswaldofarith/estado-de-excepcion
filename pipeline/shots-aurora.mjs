// Capturas de Villa Italia y La Rioja (La Aurora) en un Chromium sin pantalla (WebGL por software),
// en tamaño de computadora y de teléfono: revisa que cada lugar cargue sin errores, cuánto dibuja y cómo se ve.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-aurora.mjs carpeta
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
  { key: 'sb-riocentro', q: 'en=riocentroentrerios&hora=11', tel: true },
  { key: 'sb-village', q: 'en=villageplaza&hora=10' },
  { key: 'sb-piazza', q: 'en=piazzasamborondon&hora=12', tel: true },
  { key: 'sb-teatro', q: 'en=sanchezaguilar&hora=16' },
  { key: 'sb-arcos', q: 'en=arcosplaza&hora=11', tel: true },
  { key: 'sb-kennedy', q: 'en=kennedysamborondon&hora=10' },
  { key: 'sb-uees', q: 'en=uees&hora=12', tel: true },
  { key: 'sb-business', q: 'en=businesscenter&hora=15' },
  { key: 'sb-liceo', q: 'en=liceopanamericano&hora=9' },
  { key: 'sb-lagos', q: 'en=plazalagos&hora=17' },
];
const ENKEYS = ['riocentroentrerios','lasterrazas','villageplaza','businesscenter','piazzasamborondon','latorre','bocca','sanchezaguilar','arcosplaza','kennedysamborondon','cenu','ipac','uees','ueesdeportes','alhambra','lamoderna','marbol','liceopanamericano','plazanavona','plazalagos','entrerios','kilometro25'];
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
      const enkeys = await page.evaluate((ks) => { const P = window.__gye.landmarks.pos; return { faltan: ks.filter((k) => !P[k]) }; }, ENKEYS);
      const signs = await page.evaluate((key) => { const s = window.__gye.landmarks.north.sites.find((t) => t.key === key); const out = []; if (s && s.obj) s.obj.traverse((m) => { const t = m.material && m.material.map; if (t && t.image && t.image.width && m.geometry && m.geometry.type === 'PlaneGeometry') out.push(t.image.width + 'x' + t.image.height); }); return { built: !!(s && s.obj), planes: out.length }; }, spot.key);
      report.push({ file, seen, enkeys, signs, tri_alto: tri2, sites, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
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
