// Capturas del Rectorado de la ESPOL (con su jardín, la tortuga, el tótem, la garita y el obelisco) y del aeropuerto
// José Joaquín de Olmedo (fachada de vidrio, alero curvo, viaducto de salidas, muro de piedra con jardín, oficinas y
// el parqueo con carros de verdad) en un Chromium sin pantalla, en computadora y teléfono: entra por ?en=rectorado,
// ?en=espolplaza, ?en=aeropuerto y ?en=aeropuertoparqueo, toma la vista del juego y vistas con una cámara aparte, y
// en el parqueo se sube a un carro parqueado y lo maneja unos metros.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-lugares-jj.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// cámara aparte: frame = 'rect' (el del Rectorado) o 'aero' (el de la terminal); (u, v) del ojo y del punto mirado
// la altura del suelo sale del edificio armado (lo más bajo de sus piezas), porque el jugador no guarda su altura
async function view(page, frame, eye, look, file, site = frame === 'rect' ? 'cb-rectorado' : 'aeropuerto') {
  const data = await page.evaluate(([frame, eye, look, site]) => {
    const g = window.__gye, N = g.landmarks.north, f = frame === 'rect' ? N.ceibos.fr.rectorado : N.airportF;
    if (!f) return null;
    const s = N.sites.find((y) => y.key === site);
    let y0 = Infinity;
    if (s && s.obj) s.obj.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      o.updateMatrixWorld(true);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, e = o.matrixWorld.elements;
      if (bb && isFinite(bb.min.y) && Math.abs(e[1]) + Math.abs(e[9]) < 1e-6) y0 = Math.min(y0, bb.min.y * e[5] + e[13]);
    });
    if (!isFinite(y0)) y0 = 0;
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    // lo que el juego esconde cuando el jugador está debajo (el alero y el viaducto) se ve en estas vistas
    const hid = [];
    if (s && s.obj) s.obj.traverse((o) => { if (o.isMesh && !o.visible) { o.visible = true; hid.push(o); } });
    const T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.5, 4000);
    const [ex, ez] = f.F(eye[0], eye[1]), [lx, lz] = f.F(look[0], look[1]);
    cam.position.set(ex, y0 + eye[2], ez);
    cam.lookAt(lx, y0 + look[2], lz);
    g.renderer.render(g.scene, cam);
    const url = g.renderer.domElement.toDataURL('image/png');
    for (const o of hid) o.visible = false;
    return url;
  }, [frame, eye, look, site]);
  if (data) fs.writeFileSync(`${out}/${file}.png`, Buffer.from(data.split(',')[1], 'base64'));
  return !!data;
}
async function go(page, key) {
  await page.evaluate((k) => {
    const g = window.__gye, q = g.landmarks.pos[k], v = g.player.vehicle;
    if (v) { v.vel.x = v.vel.z = 0; g.player.toggleCar(); }
    g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; g.world.update(g.player.pos.x, g.player.pos.z);
  }, key);
}
const built = (page, key) => waitFor(page, (k) => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === k); return s && s.obj; }, 60000, key);

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=rectorado&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  // ---------- Rectorado de la ESPOL ----------
  check(size, 'se arma el Rectorado', await built(page, 'cb-rectorado'));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  const d0 = await page.evaluate(() => { const g = window.__gye, f = g.landmarks.north.ceibos.fr.rectorado; return Math.hypot(g.player.pos.x - f.cx, g.player.pos.z - f.cz); });
  check(size, '?en=rectorado empieza a la vista del Rectorado', d0 < 110, `a ${d0.toFixed(0)} m del centro`);
  await page.screenshot({ path: `${out}/${size}-rect-0-juego.png` });
  await view(page, 'rect', [-8, 78, 9], [0, 10, 5], `${size}-rect-1-frente`);
  await view(page, 'rect', [-46, 56, 5], [-24, 30, 3], `${size}-rect-2-jardin-tortuga`);
  await view(page, 'rect', [20, 46, 6], [30, 6, 6], `${size}-rect-3-portico`);
  await view(page, 'rect', [-12, 58, 3.5], [-6, 44, 2.5], `${size}-rect-4-garita-totem`);
  await view(page, 'rect', [10, 120, 95], [0, -10, 0], `${size}-rect-5-aerea`);
  await go(page, 'espolplaza');
  check(size, 'se arma la plaza del obelisco', await built(page, 'cb-espol-plaza'));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2000);
  await view(page, 'rect', [-5, -50, 6], [-40, -75, 7], `${size}-rect-6-obelisco`, 'cb-espol-plaza');
  await view(page, 'rect', [-70, -40, 28], [-40, -75, 4], `${size}-rect-7-obelisco-astas`, 'cb-espol-plaza');
  // ---------- Aeropuerto José Joaquín de Olmedo ----------
  await go(page, 'aeropuerto');
  check(size, 'se arma el aeropuerto', await built(page, 'aeropuerto'));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(3000);
  const ap = await page.evaluate(() => { const N = window.__gye.landmarks.north; return { f: !!N.airportF, cars: N.airportCars || 0, parqueo: !!window.__gye.landmarks.pos.aeropuertoparqueo }; });
  check(size, 'la terminal nueva está armada', ap.f);
  check(size, 'el parqueo tiene puestos con carros', ap.cars > 100, `${ap.cars} puestos`);
  check(size, '?en=aeropuertoparqueo existe', ap.parqueo);
  await page.screenshot({ path: `${out}/${size}-aero-0-juego.png` });
  // donde se deja a JJ (bajo el alero y el viaducto): se esconden para que la cámara de arriba vea al jugador
  await page.evaluate(() => { const g = window.__gye, q = g.missions.places.aeropuerto; g.player.pos.x = q.x; g.player.pos.z = q.z; });
  await page.waitForTimeout(1500);
  const cov = await page.evaluate(() => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'aeropuerto'); let n = 0; s.obj.traverse((o) => { if (o.isMesh && !o.visible) n++; }); return n; });
  check(size, 'bajo el alero se esconden el alero y el viaducto', cov > 0, `${cov} piezas escondidas`);
  await page.screenshot({ path: `${out}/${size}-aero-0b-bajo-alero.png` });
  await go(page, 'aeropuerto');
  await page.waitForTimeout(800);
  await view(page, 'aero', [80, 125, 10], [50, 44, 12], `${size}-aero-1-fachada`);
  await view(page, 'aero', [-10, 82, 4], [40, 50, 10], `${size}-aero-2-viaducto-alero`);
  await view(page, 'aero', [-75, 60, 4], [-34, 20, 8], `${size}-aero-3-muro-jardin`);
  await view(page, 'aero', [-140, 40, 14], [-75, 22, 8], `${size}-aero-4-oficinas`);
  await view(page, 'aero', [-120, 260, 120], [40, 60, 0], `${size}-aero-5-aerea`);
  await view(page, 'aero', [60, 70, 40], [60, 150, 0], `${size}-aero-6-parqueo`);
  // en el parqueo: carros de verdad que se manejan
  await go(page, 'aeropuertoparqueo');
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.evaluate(() => { const g = window.__gye, q = g.landmarks.pos.aeropuertoparqueo; g.player.pos.x = q[0]; g.player.pos.z = q[1]; });
  await page.waitForTimeout(4000);
  const cars = await page.evaluate(() => {
    const g = window.__gye, p = g.player.pos;
    return g.traffic.vehicles.filter((v) => v.parkSlot && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 60).map((v) => ({ x: v.pos.x, z: v.pos.z, d: Math.hypot(v.pos.x - p.x, v.pos.z - p.z) })).sort((a, b) => a.d - b.d);
  });
  check(size, 'hay carros de verdad en el parqueo del aeropuerto', cars.length > 0, `${cars.length} a menos de 60 m`);
  await page.screenshot({ path: `${out}/${size}-aero-7-parqueo-juego.png` });
  if (cars.length) {
    const r = await page.evaluate((c) => {
      const g = window.__gye, P = g.player, v = g.traffic.vehicles.find((w) => w.parkSlot && Math.abs(w.pos.x - c.x) < 0.01 && Math.abs(w.pos.z - c.z) < 0.01);
      if (!v) return { err: 'no está' };
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      P.pos.x = v.pos.x + fz * (v.t.W / 2 + 1); P.pos.z = v.pos.z - fx * (v.t.W / 2 + 1);
      window.__park = v;
      P.toggleCar();
      return { started: !!(P.entering || P.vehicle) };
    }, cars[0]);
    // subir tiene animación (unos 0.8 s de juego); con WebGL por software son 20 s o más
    if (r.started) {
      r.inCar = await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle === window.__park, 45000);
      await page.evaluate(() => { window.__slot = window.__gye.player.vehicle && window.__gye.player.vehicle.parkSlot; });
      r.inCar = r.inCar && await page.evaluate(() => !!window.__slot);
    }
    check(size, 'se sube a un carro del parqueo', r.inCar, JSON.stringify(r));
    if (r.inCar) {
      await page.waitForTimeout(600);
      await page.keyboard.down('KeyW');
      for (let t = 0; t < 40; t++) { await page.waitForTimeout(1000); if (await page.evaluate(() => { const v = window.__gye.player.vehicle, s = window.__slot; return v && Math.hypot(v.pos.x - s.x, v.pos.z - s.z) > 4; })) break; }
      await page.keyboard.up('KeyW');
      const m = await page.evaluate(() => { const v = window.__gye.player.vehicle, s = window.__slot; return v ? Math.hypot(v.pos.x - s.x, v.pos.z - s.z) : 0; });
      check(size, 'el carro del parqueo se maneja', m > 3, `se movió ${m.toFixed(1)} m`);
      await page.screenshot({ path: `${out}/${size}-aero-8-manejando.png` });
    }
  }
  check(size, 'sin errores de JavaScript', !errors.length, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails} fallas` : 'Todo bien');
process.exit(fails ? 1 : 0);
