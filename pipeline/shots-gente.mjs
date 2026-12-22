// Capturas de la gente de la calle (crowd.js con ropa.js): un muestrario de ropa de cerca y la gente
// caminando en varias zonas de la ciudad (Capwell, Gold's Gym del WTC, Suburbio, centro y mercados),
// en computadora y teléfono. Guarda las imágenes y un resumen (llamadas de dibujo, triángulos,
// milisegundos por cuadro de la gente, errores de la consola) en la carpeta dada.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-gente.mjs capturas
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
const spots = [
  { key: 'capwell', q: 'en=-1144,1560&hora=10', size: 'pc' },
  { key: 'goldsgym-wtc', q: 'en=-1597,-3070&hora=9', size: 'pc' },
  { key: 'suburbio', q: 'en=-5300,2400&hora=11', size: 'pc' },
  { key: 'centro', q: 'en=-300,900&hora=12', size: 'pc' },
  { key: 'mercado-central', q: 'en=-462,364&hora=10', size: 'pc' },
  { key: 'caraguay', q: 'en=-410,3870&hora=9', size: 'tel' },
  { key: 'centro-noche', q: 'en=-300,900&hora=20.5', size: 'tel' },
];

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

// muestrario de ropa de cerca, con una cámara aparte
{
  const { ctx, page, errors } = await open('pc', 'en=seminario&hora=10.5');
  const shots = await page.evaluate(() => {
    const g = window.__gye, P = g.player.pos, y = P.y ?? 0;
    for (const v of [...g.traffic.vehicles]) g.traffic.removeVehicle(v);
    const x0 = P.x + 8, z0 = P.z;
    const hs = g.traffic.showOutfits(x0, z0, y);
    const cam = g.camera.clone(), out = [];
    const view = (cx, cy, cz, lx, ly, lz, fov) => {
      cam.position.set(cx, y + cy, cz); cam.lookAt(lx, y + ly, lz); cam.fov = fov; cam.updateProjectionMatrix();
      g.renderer.render(g.scene, cam); out.push(g.renderer.domElement.toDataURL('image/jpeg', 0.9));
    };
    view(x0, 2.2, z0 + 14, x0, 1.2, z0 + 1.2, 45); // las dos filas
    view(x0 - 2.0, 1.7, z0 + 5.2, x0 - 2.0, 1.25, z0, 40); // indígenas de la primera fila, de cerca
    view(x0 + 2.4, 1.7, z0 + 5.2, x0 + 2.4, 1.25, z0, 40); // camisetas de fútbol, de cerca
    view(x0, 1.9, z0 + 7.8, x0, 1.25, z0 + 2.4, 44); // segunda fila (centro, gimnasio, barrio)
    view(x0 - 2.0, 1.9, z0 - 4.5, x0 - 2.0, 1.3, z0 + 0.6, 44); // de espaldas: trenzas y ponchos
    // caminando: los mismos, en paso, sin gestos
    for (const h of hs) h.act = null;
    for (let f = 0; f < 18; f++) { hs.forEach((h, k) => { const p = h.lp; g.traffic.crowd.pose(h, p[0] + 0.05, p[1], p[2], 0, 0.4, 0.02); }); g.traffic.crowd.flush(1 / 30); }
    view(x0, 2.0, z0 + 9, x0, 1.2, z0 + 1, 44);
    const st = g.renderer.info.render;
    return { out, n: hs.length, calls: st.calls, tri: st.triangles };
  });
  save('muestrario', shots.out);
  report.push({ spot: 'muestrario', people: shots.n, calls: shots.calls, triangles: shots.tri, errors });
  console.log(JSON.stringify(report.at(-1)));
  await ctx.close();
}

for (const spot of spots) {
  const { ctx, page, errors } = await open(spot.size, spot.q);
  // adelanta la simulación para que salga gente alrededor, y mide cuánto tarda la gente por cuadro
  const sim = await page.evaluate(() => {
    const g = window.__gye, T = g.traffic, P = g.player;
    for (let k = 0; k < 300; k++) T.update(0.05, P);
    const cr = T.crowd, t0 = performance.now();
    for (let k = 0; k < 40; k++) { for (let i = 0; i < cr.n; i++) { const h = cr.owners[i]; if (h.posed) { const p = h.lp; cr.pose(h, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]); } } cr.flush(1 / 60); }
    const msPose = (performance.now() - t0) / 40;
    // de qué va vestida la gente que hay
    const c = {};
    for (let i = 0; i < cr.n; i++) {
      const L = cr.owners[i].look, inc = (k) => (c[k] = (c[k] || 0) + 1);
      inc('personas'); if (L.pat === 1) inc('emelec'); if (L.pat === 2) inc('barcelona'); if (L.pat === 3) inc('seleccion'); if (L.pat === 4) inc('guayabera'); if (L.pat === 5) inc('traje');
      if (L.pat === 6) inc('top'); if (L.slim) inc('licra'); if (L.hem > 0.5 && L.hem < 0.7) inc('pantaloneta'); if (L.hat === 'cap') inc('gorra'); if (L.glasses) inc('gafas'); if (L.indig) inc('indigena');
    }
    return { msPose: +msPose.toFixed(2), ropa: c };
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${spot.size}-${spot.key}.png` });
  for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1200); }
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${spot.size}-${spot.key}-cerca.png` });
  // de cerca, a la altura de los ojos: las tres personas más cercanas al jugador
  const near = await page.evaluate(() => {
    const g = window.__gye, P = g.player.pos, cr = g.traffic.crowd, outp = [];
    const hs = cr.owners.slice(0, cr.n).filter((h) => h.posed).sort((a, b) => Math.hypot(a.lp[0] - P.x, a.lp[2] - P.z) - Math.hypot(b.lp[0] - P.x, b.lp[2] - P.z)).slice(0, 3);
    const cam = g.camera.clone();
    for (const h of hs) {
      const [x, y, z, hd] = h.lp;
      cam.position.set(x + Math.cos(hd) * 4.2 + Math.sin(hd) * 1.5, y + 2.0, z + Math.sin(hd) * 4.2 - Math.cos(hd) * 1.5);
      cam.lookAt(x, y + 1.3, z); cam.fov = 45; cam.updateProjectionMatrix();
      g.renderer.render(g.scene, cam); outp.push(g.renderer.domElement.toDataURL('image/jpeg', 0.88));
    }
    const r = g.renderer.info.render;
    return { outp, calls: r.calls, tri: r.triangles };
  });
  save(`${spot.size}-${spot.key}-persona`, near.outp);
  const info = await page.evaluate(() => { const g = window.__gye, r = g.renderer.info; return { calls: r.render.calls, triangles: r.render.triangles, stats: g.traffic.stats() }; });
  report.push({ spot: spot.key, size: spot.size, ...sim, ...info, errors });
  console.log(JSON.stringify(report.at(-1)));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 1));
await browser.close();
if (report.some((r) => r.errors.length)) { console.log('hubo errores en la consola'); process.exitCode = 1; }
