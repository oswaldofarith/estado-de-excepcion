// Capturas de los vendedores ambulantes (barrio.js, con el cuerpo animado de crowd.js): un muestrario
// de cerca con uno de cada tipo, en la vista alta y en la baja, y la calle de barrio con los que pasan,
// en computadora y teléfono. Guarda las imágenes y un resumen (llamadas de dibujo, triángulos,
// milisegundos por cuadro de los vendedores, errores de la consola) en la carpeta dada.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-vendedores.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
const sizes = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
async function open(size, q) {
  const ctx = await browser.newContext(sizes[size]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(150000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(5000);
  return { ctx, page, errors };
}
const save = (name, urls) => urls.forEach((u, i) => fs.writeFileSync(`${out}/${name}${urls.length > 1 ? '-' + (i + 1) : ''}.jpg`, Buffer.from(u.split(',')[1], 'base64')));

// muestrario: uno de cada tipo, quietos, con una cámara aparte (vista alta: gente.k = 1; vista baja: 0.64)
{
  const { ctx, page, errors } = await open('pc', 'en=seminario&hora=10.5');
  for (const [name, low] of [['muestrario-alta', false], ['muestrario-baja', true]]) {
    const shots = await page.evaluate((low) => {
      const g = window.__gye, P = g.player.pos, y = (P.y ?? 0);
      g.gente.k = low ? 0.64 : 1; // el tamaño de la gente de cada vista (el jugador empieza en el carro: no hay vista baja)
      for (const v of [...g.traffic.vehicles]) g.traffic.removeVehicle(v);
      const x0 = P.x + 6, z0 = P.z + 3;
      const vs = g.barrio.muestrario(x0, z0, y);
      for (let f = 0; f < 30; f++) g.barrio.update(1 / 30, P.x, P.z);
      const cam = g.camera.clone(), o = [];
      const view = (cx, cy, cz, lx, ly, lz, fov) => {
        cam.position.set(cx, y + cy, cz); cam.lookAt(lx, y + ly, lz); cam.fov = fov; cam.updateProjectionMatrix();
        g.renderer.render(g.scene, cam); o.push(g.renderer.domElement.toDataURL('image/jpeg', 0.9));
      };
      const xm = x0 + 2.5 * 6, sc = g.gente.k / 0.64;
      view(xm, 5 * sc, z0 + 20, xm, 1.0, z0, 50); // la fila entera
      view(x0 + 1.2 * sc, 1.8 * sc, z0 + 6 * sc, x0 + 1.2 * sc, 1.2 * sc, z0, 45); // frutas, de lado
      view(x0 + 6 + sc, 1.8 * sc, z0 + 6 * sc, x0 + 6 + sc, 1.2 * sc, z0, 45); // helados
      view(x0 + 18 - 2.5 * sc, 1.9 * sc, z0 + 2.2 * sc, x0 + 18 + 0.3 * sc, 1.25 * sc, z0, 45); // raspados, desde atrás: las manos en el manubrio
      view(x0 + 30 + 4 * sc, 1.9 * sc, z0 + sc, x0 + 30 + 0.2 * sc, 1.2 * sc, z0, 45); // puesto, de frente
      const r = g.renderer.info.render;
      return { o, n: g.barrio.people, calls: r.calls, tri: r.triangles };
    }, low);
    save(name, shots.o);
    report.push({ spot: name, people: shots.n, calls: shots.calls, triangles: shots.tri, errors: [...errors] });
    console.log(JSON.stringify(report.at(-1)));
  }
  await page.evaluate(() => window.__gye.barrio.muestrario());
  await ctx.close();
}

// en la calle: se adelanta el reloj para que salgan los que caminan, y se mide cuánto tardan por cuadro
const spots = [
  { key: 'malvinas', q: 'en=malvinas&hora=10', size: 'pc' },
  { key: 'suburbio', q: 'en=-5300,2400&hora=11', size: 'pc' },
  { key: 'caraguay', q: 'en=-410,3870&hora=9', size: 'tel' },
  { key: 'malvinas-noche', q: 'en=malvinas&hora=20.5', size: 'tel' },
];
for (const spot of spots) {
  const { ctx, page, errors } = await open(spot.size, spot.q);
  const sim = await page.evaluate(() => {
    const g = window.__gye, P = g.player.pos, b = g.barrio;
    for (let k = 0; k < 600; k++) b.update(0.05, P.x, P.z);
    const t0 = performance.now();
    for (let k = 0; k < 60; k++) b.update(1 / 60, P.x, P.z);
    return { msVendedores: +((performance.now() - t0) / 60).toFixed(2), conCuerpo: b.people, carretillas: b.visible, caminando: b.walkers.length };
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${spot.size}-${spot.key}.png` });
  // de cerca: los tres vendedores más cercanos al jugador
  const near = await page.evaluate(() => {
    const g = window.__gye, P = g.player.pos, b = g.barrio, o = [];
    const vs = [...b.staff].sort((a, c) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(c.x - P.x, c.z - P.z)).slice(0, 3);
    const cam = g.camera.clone();
    for (const v of vs) {
      const c = Math.cos(v.ry), s = Math.sin(v.ry);
      // al costado, un poco adelante, mirando a la persona y su carretilla
      cam.position.set(v.x + c * 2.5 - s * 5, v.y + 2.2, v.z - s * 2.5 - c * 5);
      cam.lookAt(v.x + c * 0.8, v.y + 1.1, v.z - s * 0.8); cam.fov = 45; cam.updateProjectionMatrix();
      g.renderer.render(g.scene, cam); o.push(g.renderer.domElement.toDataURL('image/jpeg', 0.88));
    }
    return o;
  });
  save(`${spot.size}-${spot.key}-vendedor`, near);
  const info = await page.evaluate(() => { const r = window.__gye.renderer.info.render; return { calls: r.calls, triangles: r.triangles }; });
  report.push({ spot: spot.key, size: spot.size, ...sim, ...info, errors });
  console.log(JSON.stringify(report.at(-1)));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 1));
await browser.close();
if (report.some((r) => r.errors.length)) { console.log('hubo errores en la consola'); process.exitCode = 1; }
