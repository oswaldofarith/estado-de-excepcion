// Capturas del Palacio Municipal, el Yacht Club Naval con el BAE Guayas y el agua del río con lechuguines, en un
// Chromium sin pantalla (WebGL por software), en computadora y teléfono, de día, al atardecer y de noche.
// La cámara del juego se reemplaza solo para estas capturas. Las vistas aéreas del río se toman también con main
// (prefijo «antes-») para comparar el agua.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-palacio.mjs carpeta prefijo [antes]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
const prefix = process.argv[3] || '';
const antes = process.argv[4] === 'antes';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

// marcos (iguales a los de municipio.js y guayas.js): x hacia el Malecón / la proa
const PC = [295.7, 394.6], PE = [0.973, 0.233], PS = [-0.233, 0.973];
const pal = (x, z) => [PC[0] + PE[0] * x + PS[0] * z, PC[1] + PE[1] * x + PS[1] * z];
const SC = [427.18, 382.24], SH = [0.1948, -0.981], SN = [0.981, 0.1948];
const ship = (x, z) => [SC[0] + SH[0] * x + SN[0] * z, SC[1] + SH[1] * x + SN[1] * z];
const cam = (eye, ey, look, ly) => ({ eye, ey, look, ly });
const CAMS = {
  plaza: cam(pal(8, -49), 1.8, pal(0, -30), 13),
  malecon: cam(pal(52, 6), 2.2, pal(28, 2), 13),
  esquina: cam(pal(60, -45), 3, pal(20, -15), 14),
  alto: cam(pal(90, -85), 75, pal(0, 0), 8),
  muelle: cam(ship(-22, -15), 2.0, ship(4, 0), 10),
  rio: cam(ship(-15, 55), 7, ship(2, 0), 12),
  popa: cam(ship(-52, -9), 4, ship(-31, 0), 3.5),
  proa: cam(ship(62, 14), 6, ship(33, 0), 7),
  barcoalto: cam(ship(-60, 70), 55, ship(0, -10), 0),
  rioalto: cam([400, 300.1], 270, [400, 300], 0),
  riobajo: cam([470, 460], 14, [430, 330], 0),
};
const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
  { name: 'baja', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=baja' },
];
const spots = antes
  ? [{ key: 'dia', q: 'en=391,373.5&hora=10&lluvia=no', cams: ['rioalto', 'riobajo', 'malecon', 'alto'] }]
  : [
    { key: 'dia', q: 'en=palaciomunicipal&hora=10&lluvia=no', cams: ['plaza', 'malecon', 'esquina', 'alto', 'rioalto', 'riobajo'] },
    { key: 'barco', q: 'en=baeguayas&hora=10.5&lluvia=no', cams: ['muelle', 'rio', 'popa', 'proa', 'barcoalto'] },
    { key: 'tarde', q: 'en=yachtclubnaval&hora=17.6&lluvia=no', cams: ['rio', 'esquina', 'riobajo'] },
    { key: 'noche', q: 'en=palaciomunicipal&hora=21&lluvia=no', cams: ['plaza', 'malecon', 'esquina', 'rio', 'muelle'] },
  ];
const solo = (process.env.SOLO || '').split(',').filter(Boolean);
for (const size of sizes) {
  for (const spot of spots) {
    if (solo.length && !solo.includes(spot.key)) continue;
    if (antes && size.name !== 'pc') continue;
    if (size.name === 'baja' && spot.key !== 'dia' && spot.key !== 'barco') continue;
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
      await page.waitForTimeout(8000);
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(1000);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info, p = g.player.pos, w = g.world.waterFx || {};
        const on = (d) => (d ? d.items.filter((it) => it.on).length : -1);
        return { pos: [p.x, p.z].map(Math.round), calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, balsas: on(w.drift), matas: on(w.drift2) };
      });
      await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}-juego.png` });
      const tris = {};
      for (const name of spot.cams) {
        const c = CAMS[name];
        await page.evaluate((c) => {
          const g = window.__gye, r = g.renderer;
          window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
          r.render = (sc, cm) => { if (cm === g.camera) { cm.position.set(c.eye[0], c.ey, c.eye[1]); cm.lookAt(c.look[0], c.ly, c.look[1]); } orig(sc, cm); };
        }, c);
        await page.waitForTimeout(name.includes('alto') ? 4000 : 2600);
        tris[name] = await page.evaluate(() => window.__gye.renderer.info.render.triangles);
        await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}-${name}.png` });
      }
      report.push({ file: `${prefix}${size.name}-${spot.key}`, load_s: Math.round((Date.now() - t0) / 1000), ...info, tris, errors });
    } catch (e) {
      report.push({ file: `${prefix}${size.name}-${spot.key}`, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/${prefix}resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(antes ? 0 : 1); }
