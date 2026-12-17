// Prueba en Chromium sin pantalla del manejo con peso, el daño visible, la cámara y el conductor que se baja
// (computadora 1440×900 y teléfono 390×844). Guarda capturas y un resumen en la carpeta dada.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-drive.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => {
  results.push({ size, name, ok, extra });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
// con WebGL por software una captura puede tardar mucho mientras el juego corre: se espera más y, si
// aun así no sale, se anota y la prueba sigue
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// pone al jugador a pie junto a un carro de la IA (no bus) y devuelve si lo encontró
const nextToAiCar = (page) => page.evaluate(() => {
  const g = window.__gye, p = g.player;
  if (p.vehicle) return false;
  let best = null, bd = 1e9;
  for (const v of g.traffic.vehicles) {
    if (v.driver !== 'ai' || v.metro || v.route || Math.abs(v.lift || 0) > 0.5) continue;
    const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z);
    if (d < bd) { bd = d; best = v; }
  }
  if (!best) return false;
  const fx = Math.cos(best.heading), fz = Math.sin(best.heading);
  p.pos.x = best.pos.x - fz * (best.t.W / 2 + 1.2); p.pos.z = best.pos.z + fx * (best.t.W / 2 + 1.2);
  best.ai.speed = 0; best.vel.x = best.vel.z = 0; // que espere al jugador
  window.__testCar = best;
  return true;
});
const snapState = (page) => page.evaluate(() => {
  const g = window.__gye, v = g.player.vehicle;
  return { inCar: !!v, speed: v ? v.absSpeed : 0, fov: g.camera.fov, camY: g.camera.position.y - (v ? v.y : 0), sliding: v ? v.sliding : false,
    damage: v ? v.damage : 0, victims: g.carjack ? g.carjack.list.map((q) => q.st + '/' + q.mood) : [], dented: g.damage.stats().dented };
});

async function play(size, viewport, phone) {
  const ctx = await browser.newContext(phone ? { viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), 8000);
  // la ciudad se llena de carros
  await waitFor(page, () => window.__gye.traffic.vehicles.filter((v) => v.driver === 'ai' && !v.metro).length >= 4, 60000);
  await page.waitForTimeout(2500);

  // ---- el carro propio: Deepal S05 Mercury Silver estacionado al lado del personaje ----
  const own = await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    if (!c) return null;
    return { name: c.t.model.name, paint: c.t.paint, ev: !!c.t.ev, d: Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z), alive: g.traffic.vehicles.includes(c) };
  });
  check(size, 'el Deepal S05 Mercury Silver está al lado del personaje', !!own && own.name === 'Deepal S05' && own.ev && own.alive && own.d < 9,
    own ? `${own.paint} · a ${own.d.toFixed(1)} m` : 'no hay carro propio');
  if (own) {
    // de cerca: con la tecla C la cámara baja (zoom 0.65) para verlo
    if (!phone) { await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC'); }
    await page.waitForTimeout(1500);
    await shot(page, `${out}/${size}-carro-propio.png`);
    if (!phone) { await page.keyboard.press('KeyC'); await page.waitForTimeout(800); }
  }

  // ---- tomar un carro con conductor ----
  const found = await nextToAiCar(page);
  check(size, 'hay un carro del tráfico cerca para tomar', found);
  if (found) {
    await page.waitForTimeout(600);
    if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
    const took = await waitFor(page, () => window.__gye.player.vehicle === window.__testCar, 8000);
    const s = await snapState(page);
    check(size, 'al tomar el carro el conductor se baja', took && s.victims.length === 1, s.victims.join(','));
    await waitFor(page, () => window.__gye.carjack.list.some((q) => q.st !== 'exit'), 15000);
    await shot(page, `${out}/${size}-conductor.png`);
    const s2 = await snapState(page);
    check(size, 'el conductor protesta, huye o va a la policía', s2.victims.length === 1 && !/exit/.test(s2.victims[0]), s2.victims.join(','));
  }

  // ---- manejo: acelerar (cámara se aleja y abre el ángulo) ----
  const rest = await snapState(page);
  if (!phone) {
    await page.keyboard.down('KeyW');
    const fast = await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.absSpeed > 16, 45000);
    await page.waitForTimeout(1200);
    const run = await snapState(page);
    await shot(page, `${out}/${size}-rapido.png`);
    check(size, 'la cámara se aleja y abre el ángulo con la velocidad', fast && run.fov > rest.fov + 1.5 && run.camY > rest.camY + 5,
      `fov ${rest.fov.toFixed(1)}→${run.fov.toFixed(1)} · altura ${rest.camY.toFixed(0)}→${run.camY.toFixed(0)} · ${run.speed.toFixed(1)} m/s`);
    // curva con freno de mano: derrapa
    await page.evaluate(() => { window.__slid = false; const f = () => { const v = window.__gye.player.vehicle; if (v && v.sliding) window.__slid = true; if (!window.__slidStop) requestAnimationFrame(f); }; f(); });
    await page.keyboard.down('KeyD'); await page.keyboard.down('Space');
    const slid = await waitFor(page, () => window.__slid, 20000);
    await shot(page, `${out}/${size}-derrape.png`);
    await page.keyboard.up('Space'); await page.keyboard.up('KeyD'); await page.keyboard.up('KeyW');
    await page.evaluate(() => { window.__slidStop = true; });
    check(size, 'freno de mano en curva hace derrapar', slid);
  }

  // ---- daño: tres golpes fuertes en la trompa ----
  const hasCar = await page.evaluate(() => !!window.__gye.player.vehicle);
  if (hasCar) {
    await page.evaluate(() => {
      const v = window.__gye.player.vehicle, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      const at = (s, side) => v.bump(s, v.pos.x + fx * v.t.L / 2 - fz * side, v.pos.z + fz * v.t.L / 2 + fx * side, -fx, -fz);
      at(16, 0.6); setTimeout(() => at(18, -0.6), 400); setTimeout(() => at(20, 0), 900); setTimeout(() => at(17, 0.3), 1400);
    });
    const dmg = await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.damage > 0.6, 20000);
    await page.waitForTimeout(2500);
    // acercar la cámara para que se vean las abolladuras y el humo
    if (!phone) { await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC'); await page.waitForTimeout(2500); }
    const s = await snapState(page);
    await shot(page, `${out}/${size}-danio.png`);
    const smoke = await page.evaluate(() => window.__gye.damage.smoke.life.some((l) => l > 0));
    const lights = await page.evaluate(() => { const b = window.__gye.player.vehicle.mesh.userData.body.userData.broken; return b ? b.f.filter(Boolean).length : 0; });
    check(size, 'los choques abollan, rompen faros y sacan humo', dmg && s.dented >= 1 && smoke && lights >= 1, `daño ${s.damage.toFixed(2)} · faros rotos ${lights} · humo ${smoke}`);
    if (!phone) { await page.keyboard.press('KeyC'); }
  }
  // ---- de noche: luces rotas ----
  if (!phone && hasCar) {
    await page.evaluate(() => { const d = window.__gye.daynight; for (let i = 0; i < 9; i++) d.skip(1); });
    await page.waitForTimeout(3000);
    await shot(page, `${out}/${size}-noche-danio.png`);
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await play('pc', { width: 1440, height: 900 }, false);
await play('tel', { width: 390, height: 844 }, true);
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
