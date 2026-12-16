// Prueba de jugar solo con el teclado (y de los botones del celular) en un Chromium sin pantalla.
// Empieza con Enter, sube al carro con Espacio, maneja, frena, se baja con Espacio, alterna caminar y correr
// con Shift, abre el mapa con M y marca un destino con Enter. Guarda capturas y resumen en la carpeta dada.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-keys.mjs capturas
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
const state = (page) => page.evaluate(() => {
  const p = window.__gye.player;
  return { inCar: !!p.vehicle, near: !!p.near, running: !!p.running, speed: p.vehicle ? p.vehicle.absSpeed : p.speed,
    started: document.getElementById('start').classList.contains('hidden'), map: window.__gye.cityMap.isOpen,
    dest: !!window.__gye.cityMap.hud.dest, keys: document.getElementById('keys').innerText, hint: document.getElementById('hint').textContent };
});
const waitFor = async (page, fn, ms = 20000) => { try { await page.waitForFunction(fn, null, { timeout: ms }); return true; } catch { return false; } };

// ---------- computadora: solo teclado ----------
{
  const size = 'pc';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.screenshot({ path: `${out}/pc-inicio.png` });
  // panel de controles con Tab y Enter, y Esc lo cierra
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const infoOpen = await page.evaluate(() => !document.getElementById('info').classList.contains('hidden'));
  await page.screenshot({ path: `${out}/pc-controles.png` });
  await page.keyboard.press('Escape');
  const infoClosed = await page.evaluate(() => document.getElementById('info').classList.contains('hidden'));
  check(size, 'panel de controles con Tab, Enter y Esc', infoOpen && infoClosed);
  // Enter empieza aunque ningún botón tenga el foco
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Enter');
  check(size, 'Enter empieza el juego', await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), 5000));
  await page.waitForTimeout(3000);
  let s = await state(page);
  check(size, 'ayuda de teclas a pie en pantalla', /Shift/.test(s.keys) && /Espacio/.test(s.keys), JSON.stringify(s.keys.slice(0, 60)));
  // el taxi está estacionado al lado del punto de inicio
  check(size, 'carro cerca al empezar', s.near, s.hint);
  await page.screenshot({ path: `${out}/pc-a-pie.png` });
  await page.keyboard.press('Space');
  check(size, 'Espacio sube al carro', await waitFor(page, () => !!window.__gye.player.vehicle, 5000));
  await page.waitForTimeout(800);
  s = await state(page);
  check(size, 'ayuda de teclas cambia al manejar', /freno de mano/.test(s.keys));
  // acelera
  await page.keyboard.down('KeyW'); await page.waitForTimeout(3500);
  s = await state(page);
  check(size, 'W acelera', s.speed > 2, `vel ${s.speed.toFixed(1)} m/s`);
  await page.screenshot({ path: `${out}/pc-manejando.png` });
  await page.keyboard.up('KeyW');
  // Espacio en marcha: freno, no baja
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  check(size, 'Espacio en marcha no te baja', (await state(page)).inCar);
  // frena con Espacio sostenido hasta parar
  await page.keyboard.down('Space');
  const stopped = await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.absSpeed < 0.3, 20000);
  await page.keyboard.up('Space');
  check(size, 'Espacio sostenido frena hasta parar', stopped);
  await page.waitForTimeout(1200);
  await page.keyboard.press('Space');
  check(size, 'Espacio con el carro detenido te baja', await waitFor(page, () => !window.__gye.player.vehicle, 5000));
  // E sube y E baja
  await page.keyboard.press('KeyE');
  const eIn = await waitFor(page, () => !!window.__gye.player.vehicle, 4000);
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyE');
  const eOut = await waitFor(page, () => !window.__gye.player.vehicle, 4000);
  check(size, 'E sube y baja', eIn && eOut);
  // Shift alterna caminar y correr
  await page.keyboard.press('Shift');
  await page.waitForTimeout(400);
  const r1 = (await state(page)).running;
  await page.keyboard.down('KeyD'); await page.waitForTimeout(1500);
  const runSpeed = (await state(page)).speed;
  await page.keyboard.up('KeyD');
  await page.keyboard.press('Shift');
  await page.waitForTimeout(400);
  const r2 = (await state(page)).running;
  await page.keyboard.down('KeyA'); await page.waitForTimeout(1500);
  const walkSpeed = (await state(page)).speed;
  await page.keyboard.up('KeyA');
  check(size, 'Shift alterna correr y caminar', r1 && !r2 && runSpeed > walkSpeed + 1, `correr ${runSpeed.toFixed(1)} caminar ${walkSpeed.toFixed(1)}`);
  // mapa: M abre, flechas mueven, Enter marca destino, M cierra
  await page.keyboard.press('KeyM');
  await waitFor(page, () => window.__gye.cityMap.isOpen && window.__gye.cityMap.data, 20000);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(700); await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/pc-mapa.png` });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const dest = (await state(page)).dest;
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(500);
  s = await state(page);
  check(size, 'mapa con teclado: Enter marca destino y M cierra', dest && !s.map);
  check(size, 'cerrar el mapa no cambió caminar o correr', !s.running);
  // K oculta la ayuda
  await page.keyboard.press('KeyK');
  await page.waitForTimeout(400);
  check(size, 'K oculta la ayuda de teclas', /ver teclas/.test((await state(page)).keys));
  await page.screenshot({ path: `${out}/pc-ayuda-oculta.png` });
  await page.keyboard.press('KeyK');
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- teléfono: botones táctiles ----------
{
  const size = 'tel';
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.tap('#play');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/tel-a-pie.png` });
  await page.tap('#btn-b');
  await page.waitForTimeout(500);
  let s = await state(page);
  const lbl = await page.textContent('#btn-b');
  check(size, 'botón Correr alterna a correr', s.running && lbl === 'Caminar', lbl);
  await page.tap('#btn-b');
  await page.waitForTimeout(500);
  check(size, 'botón otra vez vuelve a caminar', !(await state(page)).running);
  await page.tap('#btn-enter');
  check(size, 'botón Subir sube al carro', await waitFor(page, () => !!window.__gye.player.vehicle, 5000));
  await page.waitForTimeout(800);
  check(size, 'en el carro el botón dice Freno y Bajar', (await page.textContent('#btn-b')) === 'Freno' && (await page.textContent('#btn-enter')) === 'Bajar');
  await page.screenshot({ path: `${out}/tel-carro.png` });
  check(size, 'la ayuda de teclas no sale en el celular', await page.evaluate(() => getComputedStyle(document.getElementById('keys')).display === 'none'));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
