// Capturas de los árboles en un Chromium sin pantalla (WebGL por software), en computadora y teléfono:
// el juego en varias avenidas del listado, una vista desde lo alto de cada avenida y la fila de las
// 13 especies (showroom). Guarda imágenes y un resumen (llamadas de dibujo, triángulos, árboles por
// especie, errores de la consola). Uso (con el juego en http://localhost:4173/): node pipeline/shots-trees.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];
// [x, z] del mapa (metros; x = este, z = sur)
const spots = [
  { key: 'seminario', q: 'en=seminario&hora=10', look: [39, 336] },
  { key: 'orellana', q: 'en=-1425,-3001&hora=9.5', look: [-1425, -3001] },
  { key: 'urdesa-estrada', q: 'en=-2928,-2421&hora=16', look: [-2928, -2421] },
  { key: 'nueve-octubre', q: 'en=-700,-250&hora=11', look: [-700, -250] },
  { key: 'americas', q: 'en=-463,-3803&hora=15', look: [-463, -3803] },
  { key: 'tanca-marengo', q: 'en=-2934,-4871&hora=10', look: [-2934, -4871] },
  { key: 'noche', q: 'en=-1425,-3001&hora=20.5', look: null, telOnly: true },
];

// dibuja la escena con una cámara aparte y devuelve la imagen (PNG en base64)
async function shot(page, cam) {
  const data = await page.evaluate((c) => {
    const g = window.__gye, T = g.camera.constructor;
    const cam2 = new T(c.fov || 50, innerWidth / innerHeight, 1, 3000);
    cam2.position.set(c.p[0], c.p[1], c.p[2]);
    cam2.lookAt(c.t[0], c.t[1], c.t[2]);
    g.world.forest.uni.uTreeP.value.set(0, 1e5, 0); // sin copas transparentes
    g.renderer.render(g.scene, cam2);
    return g.renderer.domElement.toDataURL('image/png');
  }, cam);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of sizes) {
  for (const spot of spots) {
    if (size.name === 'pc' && spot.telOnly) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    await page.goto(base + '?' + spot.q, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await page.click('#play');
    await page.waitForTimeout(7000);
    await page.waitForFunction(() => window.__gye.world.pending === 0, null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const info = await page.evaluate(() => {
      const g = window.__gye, r = g.renderer.info, f = g.world.forest.stats();
      return { calls: r.render.calls, triangles: r.render.triangles, trees: f.total, near: f.near, far: f.far, by: f.by, pos: [Math.round(g.player.pos.x), Math.round(g.player.pos.z)] };
    });
    await page.screenshot({ path: `${out}/${size.name}-${spot.key}.png` });
    if (size.name === 'pc' && spot.look) {
      const [x, z] = spot.look;
      // desde lo alto, mirando la avenida
      fs.writeFileSync(`${out}/${size.name}-${spot.key}-alto.png`, await shot(page, { p: [x - 70, 55, z + 70], t: [x, 2, z] }));
      // a la altura de una persona
      fs.writeFileSync(`${out}/${size.name}-${spot.key}-bajo.png`, await shot(page, { p: [x - 28, 3, z + 22], t: [x + 10, 5, z - 10], fov: 60 }));
    }
    if (spot.key === 'seminario') {
      // las 13 especies en fila, en una explanada cerca del jugador
      const p = info.pos;
      await page.evaluate(([x, z]) => window.__gye.world.forest.showroom(x, z), [p[0] + 400, p[1] + 400]);
      // todos con el modelo de detalle (de cerca)
      await page.evaluate(([x, z]) => { const f = window.__gye.world.forest; f.near = 1e5; f.rebuild(x, z); }, [p[0] + 400, p[1] + 400]);
      const sx = p[0] + 400, sz = p[1] + 400;
      fs.writeFileSync(`${out}/${size.name}-especies.png`, await shot(page, { p: [sx, 16, sz + 95], t: [sx, 7, sz + 10], fov: 55 }));
      fs.writeFileSync(`${out}/${size.name}-especies-izq.png`, await shot(page, { p: [sx - 36, 8, sz + 40], t: [sx - 36, 7, sz], fov: 60 }));
      fs.writeFileSync(`${out}/${size.name}-especies-der.png`, await shot(page, { p: [sx + 36, 8, sz + 40], t: [sx + 36, 7, sz], fov: 60 }));
      fs.writeFileSync(`${out}/${size.name}-especies-atras.png`, await shot(page, { p: [sx, 8, sz + 64], t: [sx, 7, sz + 23], fov: 60 }));
    }
    report.push({ size: size.name, spot: spot.key, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.errors.length)) { console.error('hubo errores en la consola'); process.exit(1); }
