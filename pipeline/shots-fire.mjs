// Prueba de las estaciones de bomberos en un Chromium sin pantalla (computadora y teléfono): empieza en
// ?en=bomberos, revisa que la estación se arme con sus dos camiones cisterna, sube a uno, prende la sirena
// (L o el botón Sirena), maneja un poco y abre el mapa. Guarda capturas y resumen en la carpeta dada.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-fire.mjs capturas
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
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
// el jugador se para al lado del camión del primer puesto, del lado de las oficinas
const besideTruck = (page) => page.evaluate(() => {
  const g = window.__gye, s = g.fire.stations.find((q) => q.key === 'cia2') || g.fire.stations.find((q) => q.obj);
  const t = s && s.slots[0];
  if (!t) return false;
  g.player.pos.x = t.pos.x + s.f.ux * 2.8; g.player.pos.z = t.pos.z + s.f.uz * 2.8;
  return true;
});
const info = (page) => page.evaluate(() => {
  const g = window.__gye, s = g.fire.stations.find((q) => q.key === 'cia2');
  const v = g.player.vehicle;
  return { built: !!(s && s.obj), trucks: s ? s.slots.filter(Boolean).length : 0, fire: !!(v && v.fire), siren: !!(v && v.siren), speed: v ? v.absSpeed : 0,
    spot: document.getElementById('spot') ? document.getElementById('spot').textContent : '', keys: (document.getElementById('keys') || {}).innerText || '',
    dist: s ? Math.hypot(g.player.pos.x - s.c.x, g.player.pos.z - s.c.z) : -1 };
});

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=bomberos&hora=16', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  let s = await info(page);
  check(size, '?en=bomberos empieza cerca de la Compañía 2', s.dist >= 0 && s.dist < 120, `a ${s.dist.toFixed(0)} m`);
  check(size, 'la estación se arma con dos camiones', await waitFor(page, () => { const q = window.__gye.fire.stations.find((x) => x.key === 'cia2'); return q && q.obj && q.slots.filter(Boolean).length === 2; }, 30000));
  await page.screenshot({ path: `${out}/${size}-llegada.png` });
  await besideTruck(page);
  await page.waitForTimeout(2500);
  s = await info(page);
  check(size, 'aviso del lugar al acercarse', /Bomberos/.test(s.spot), s.spot);
  await page.screenshot({ path: `${out}/${size}-estacion.png` });
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  check(size, 'subir al camión cisterna', await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.fire, 6000));
  await page.waitForTimeout(800);
  if (tel) {
    check(size, 'aparece el botón Sirena', await page.evaluate(() => !document.getElementById('btn-siren').classList.contains('hidden')));
    await page.tap('#btn-siren');
  } else {
    s = await info(page);
    check(size, 'la ayuda de teclas muestra L', /sirena/.test(s.keys));
    await page.keyboard.press('KeyL');
  }
  check(size, 'sirena y luces prendidas', await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.siren, 4000));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${size}-camion-sirena.png` });
  if (!tel) {
    await page.keyboard.down('KeyW'); await page.waitForTimeout(4000); await page.keyboard.up('KeyW');
    s = await info(page);
    check(size, 'el camión avanza', s.speed > 1.5, `vel ${s.speed.toFixed(1)} m/s`);
    await page.screenshot({ path: `${out}/${size}-camion-saliendo.png` });
    // de noche, con las luces
    await page.evaluate(() => { const g = window.__gye; g.daynight.skip(5); });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${size}-noche.png` });
    // mapa M de cerca
    await page.keyboard.press('KeyM');
    await waitFor(page, () => window.__gye.cityMap.isOpen && window.__gye.cityMap.data, 20000);
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Equal'); await page.waitForTimeout(150); }
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${size}-mapa.png` });
    await page.keyboard.press('KeyM');
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
