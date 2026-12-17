// Capturas del juego en un Chromium sin pantalla (WebGL por software), en tamaño de computadora y
// de teléfono, junto a una estación de la Metrovía y en el Parque Seminario. Guarda las imágenes y
// un resumen (llamadas de dibujo, triángulos, actores, errores de la consola) en la carpeta dada.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-life.mjs capturas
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
const spots = [
  { key: 'metrovia', q: 'en=metrovia&hora=10' },
  { key: 'seminario', q: 'en=seminario&hora=11' },
  { key: 'noche', q: 'en=metrovia&hora=20.5' },
];

for (const size of sizes) {
  for (const spot of spots) {
    if (size.name === 'pc' && spot.key === 'noche') continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    page.setDefaultTimeout(150000); // con árboles y fachadas, cada cuadro por software tarda más
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    await page.goto(base + '?' + spot.q, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await page.click('#play');
    // un rato en tiempo real (pocos cuadros por segundo con WebGL por software)
    await page.waitForTimeout(6000);
    // fuerza un bus de la Metrovía cerca y adelanta la simulación 40 s sin dibujar
    const sim = await page.evaluate(async () => {
      const g = window.__gye, T = g.traffic, P = g.player;
      for (let k = 0; k < 3; k++) T.life.spawnAny(P.pos.x, P.pos.z, true);
      const t0 = performance.now();
      let docked = 0;
      for (let k = 0; k < 800; k++) {
        T.update(0.05, P);
        docked = Math.max(docked, T.life.stats().docked);
      }
      return { ms: (performance.now() - t0) / 800, docked };
    });
    // si hay un bus en un andén, se deja la cámara ahí unos cuadros
    await page.waitForTimeout(2500);
    const info = await page.evaluate(() => {
      const g = window.__gye, r = g.renderer.info;
      return { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, stats: g.traffic.stats(), hour: g.daynight.hour.toFixed(1) };
    });
    const file = `${size.name}-${spot.key}.png`;
    await page.screenshot({ path: `${out}/${file}` });
    // vista más cercana para ver detalles (botón de zoom de la cámara)
    for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1200); }
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/${size.name}-${spot.key}-cerca.png` });
    report.push({ file, size: size.name, spot: spot.key, load_s: Math.round((Date.now() - t0) / 1000), sim, ...info, errors });
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
// todos los modelos de carros estacionados en filas, vistos de cerca
{
  const ctx = await browser.newContext(sizes[0]);
  const page = await ctx.newPage();
    page.setDefaultTimeout(150000); // con árboles y fachadas, cada cuadro por software tarda más
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=seminario&hora=11', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(3000);
  const n = await page.evaluate(() => {
    const g = window.__gye;
    // sin tráfico alrededor para que se vean solo los modelos
    for (const v of [...g.traffic.vehicles]) g.traffic.removeVehicle(v);
    return g.showroom(0);
  });
  for (const zoom of ['lejos', 'cerca']) {
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/modelos-${zoom}.png` });
    for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1200); }
  }
  // de cerca, de tres cuartos por delante y por detrás: algunos modelos para ver faros, parrilla,
  // calaveras y aros (se esconden los demás y se dibuja con una cámara aparte)
  const close = ['m_byd_seal', 'm_deepal_s05', 'm_kia_ev5', 'm_toyota_hilux', 'm_hyundai_tucson', 'm_kia_rio', 'm_chevrolet_aveo', 'm_mazda_3', 'm_haval_h6', 'm_chevrolet_spark', 'm_ford_f_150', 'm_nissan_kicks'];
  for (const type of close) {
    const shots = await page.evaluate((type) => {
      const g = window.__gye, vs = g.traffic.vehicles, v = vs.find((o) => o.type === type);
      if (!v) return null;
      for (const o of vs) if (o.mesh) o.mesh.visible = o === v;
      const cam = g.camera.clone(), out = [];
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx;
      for (const [a, b] of [[4.2, 2.6], [-4.4, -2.4]]) {
        cam.position.set(v.pos.x + fx * a + sx * b, 1.45, v.pos.z + fz * a + sz * b);
        cam.lookAt(v.pos.x, 0.65, v.pos.z);
        cam.fov = 42; cam.updateProjectionMatrix();
        g.renderer.render(g.scene, cam);
        out.push(g.renderer.domElement.toDataURL('image/jpeg', 0.85));
      }
      for (const o of vs) if (o.mesh) o.mesh.visible = true;
      return out;
    }, type);
    if (!shots) continue;
    shots.forEach((u, i) => fs.writeFileSync(`${out}/cerca-${type.slice(2)}-${i ? 'atras' : 'frente'}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
  }
  // doce peatones distintos de cerca (ropa, edades y gestos), con una cámara aparte
  const ppl = await page.evaluate(() => {
    const g = window.__gye, P = g.player.pos, y = P.y ?? 0;
    for (const v of [...g.traffic.vehicles]) g.traffic.removeVehicle(v);
    const hs = g.traffic.showPeople(P.x + 6, P.z, y);
    const cam = g.camera.clone(), out = [];
    for (const [cx, cz, cy, lz] of [[P.x + 6, P.z + 8.5, 1.6, P.z + 1], [P.x + 4.2, P.z + 4.3, 1.75, P.z + 2]]) {
      cam.position.set(cx, y + cy, cz);
      cam.lookAt(cx, y + 0.95, lz);
      cam.fov = 45; cam.updateProjectionMatrix();
      g.renderer.render(g.scene, cam);
      out.push(g.renderer.domElement.toDataURL('image/jpeg', 0.88));
    }
    for (const h of hs) g.traffic.crowd.remove(h);
    return out;
  });
  ppl.forEach((u, i) => fs.writeFileSync(`${out}/gente-${i ? 'cerca' : 'grupo'}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
  // los buses de la Metrovía: el articulado azul y los nuevos de cada troncal, uno al lado del otro
  const nb = await page.evaluate(() => {
    const g = window.__gye;
    for (const v of [...g.traffic.vehicles]) g.traffic.removeVehicle(v);
    return g.traffic.life.showBuses(g.player.pos.x, g.player.pos.z - 4, 0.5);
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/buses.png` });
  report.push({ file: 'modelos-lejos.png', size: 'pc', spot: 'modelos', models: n, buses: nb, errors });
  console.log(JSON.stringify(report[report.length - 1]));
  await ctx.close();
}
// una parada de bus de calle (lejos de la Metrovía, donde no se ponen): en Boyacá o en otra avenida
{
  const ctx = await browser.newContext(sizes[0]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(150000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=17,-422&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(4000);
  // gente esperando en la parada de bus de calle más cercana, vista desde la calzada
  const stopShot = await page.evaluate(async () => {
    const g = window.__gye, L = g.traffic.life, P = g.player.pos;
    // las paradas salen pocas (no cerca de cruces ni de la Metrovía): si no hay una cerca, se cargan
    // los chunks de otras avenidas donde streets.js suele poner una
    let st = L.nearestStop(P.x, P.z);
    const spots = [[17, -422], [495, -130], [-109, -650], [289, -678], [-763, -115], [92, 827]];
    for (const [x, z] of spots) {
      if (st && Math.hypot(st.x - P.x, st.z - P.z) < 400) break;
      g.world.frameBudget = 50;
      P.x = x; P.z = z;
      for (let k = 0; k < 400 && (k < 3 || g.world.pending); k++) { g.world.update(x, z); await new Promise((r) => setTimeout(r, 40)); }
      st = L.nearestStop(x, z);
    }
    if (!st) return null;
    P.x = st.x - st.bx * 3; P.z = st.z - st.bz * 3;
    for (let k = 0; k < 40; k++) L.updateStops(0.5, st.x, st.z, 1);
    for (let k = 0; k < 4 && st.people.length < 4; k++) L.addStopPerson(st, true);
    for (let k = 0; k < 4; k++) L.updateStops(0.05, st.x, st.z, 1);
    g.traffic.crowd.flush(0); // manda las posiciones nuevas a la tarjeta de video
    const cam = g.camera.clone();
    cam.position.set(st.x - st.bx * 7 + st.ux * 2.5, st.y + 1.7, st.z - st.bz * 7 + st.uz * 2.5);
    cam.lookAt(st.x, st.y + 0.9, st.z);
    cam.fov = 50; cam.updateProjectionMatrix();
    g.renderer.render(g.scene, cam);
    return { url: g.renderer.domElement.toDataURL('image/jpeg', 0.88), d: Math.round(Math.hypot(st.x - P.x, st.z - P.z)), n: st.people.length, seated: st.people.filter((p) => p.seat).length };
  });
  if (stopShot) fs.writeFileSync(`${out}/gente-parada.jpg`, Buffer.from(stopShot.url.split(',')[1], 'base64'));
  report.push({ file: 'gente-parada.jpg', size: 'pc', spot: 'parada', parada: stopShot && { d: stopShot.d, n: stopShot.n, seated: stopShot.seated }, stats: await page.evaluate(() => window.__gye.traffic.stats()), errors });
  console.log(JSON.stringify(report[report.length - 1]));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.errors.length)) { console.error('hubo errores en la consola'); process.exit(1); }
