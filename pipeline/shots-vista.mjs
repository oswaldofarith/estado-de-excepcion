// Capturas de la vista baja a pie (V): detrás del hombro, mirando alrededor, caminando y de vuelta
// a la vista de arriba, en tamaño de computadora y de teléfono, de día, al atardecer y de noche.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-vista.mjs carpeta [prefijo]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
const prefix = process.argv[3] || '';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const only = process.env.SOLO ? process.env.SOLO.split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=baja' },
];
const spots = [
  { key: 'malecon-dia', q: 'hora=10.5' },
  { key: 'centro-atardecer', q: 'en=seminario&hora=17.7' },
  { key: 'centro-noche', q: 'en=seminario&hora=20.5' },
  { key: 'centro-lluvia', q: 'en=seminario&hora=15&lluvia=si' },
  { key: 'santaana', q: 'en=santaana&hora=16.5' },
  { key: 'kennedy', q: 'en=-1823,-3641&hora=10' },
  { key: 'sauces', q: 'en=-1470,-7282&hora=11' },
  { key: 'guasmo', q: 'en=778,7193&hora=16' },
  { key: 'riocentro', q: 'en=riocentroplaza&hora=11' },
  { key: 'carros', q: 'en=-1823,-3641&hora=10', cars: true },
];

for (const size of sizes) {
  for (const spot of spots) {
    if (only && !only.includes(spot.key)) continue;
    if (size.name === 'tel' && (spot.key === 'kennedy' || spot.key === 'guasmo' || spot.key === 'riocentro')) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    const name = `${prefix}${size.name}-${spot.key}`;
    const stats = () => page.evaluate(() => {
      const g = window.__gye, r = g.renderer.info, c = g.camera;
      return { calls: r.render.calls, triangles: r.render.triangles, lowView: +g.lowView.toFixed(2), cam: [c.position.x, c.position.y, c.position.z].map((v) => Math.round(v * 10) / 10), fov: Math.round(c.fov), towers: g.horizon.towers ? g.horizon.towers.length : 0, streetTris: g.streetLevel.tris, hillTris: g.horizon.hillTris || 0, calidad: g.look ? g.look.name : '-' };
    });
    try {
      await page.goto(`${base}?${spot.q}&${size.q}&vista=baja`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(8000);
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      if (spot.cars) {
        // carros junto al personaje para ver las proporciones: uno al lado, otros adelante
        await page.evaluate(() => {
          const g = window.__gye, p = g.player, vs = g.traffic.vehicles;
          const V = vs.length ? vs[0].constructor : null;
          if (!V) return;
          const h = p.heading, fx = Math.cos(h), fz = Math.sin(h), rx = -fz, rz = fx;
          const put = (t, f, r, a) => g.traffic.addVehicle(new V(g.world, t, p.pos.x + fx * f + rx * r, p.pos.z + fz * f + rz * r, h + a));
          put('sedan', 0.5, 2.4, 0); put('pickup', 7, -0.5, Math.PI / 2); put('taxi', 4, -3, 0); put('bus_urbano', 15, 2, Math.PI / 2);
        });
        await page.waitForTimeout(1500);
      }
      await page.waitForTimeout(2500);
      const shots = {};
      await page.screenshot({ path: `${out}/${name}-baja.png` });
      shots.baja = await stats();
      // mirar alrededor: arrastrar sobre la ciudad
      const { width, height } = size.viewport;
      await page.mouse.move(width * 0.7, height * 0.45);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(width * 0.7 + i * (size.name === 'pc' ? 45 : 18), height * 0.45 - i * 3);
      await page.mouse.up();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${out}/${name}-mira.png` });
      shots.mira = await stats();
      // caminar hacia adelante: la cámara vuelve detrás
      if (size.name === 'pc') {
        await page.keyboard.down('w'); await page.waitForTimeout(3500); await page.keyboard.up('w');
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${out}/${name}-camina.png` });
        shots.camina = await stats();
        await page.keyboard.press('v');
      } else {
        await page.tap('#btn-view');
      }
      await page.waitForFunction(() => window.__gye.lowView < 0.01, null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${out}/${name}-arriba.png` });
      shots.arriba = await stats();
      report.push({ file: name, load_s: Math.round((Date.now() - t0) / 1000), shots, errors });
    } catch (e) {
      report.push({ file: name, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/${prefix}resumen-vista.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
