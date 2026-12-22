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
const fps = (page) => page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res((n / 2).toFixed(1)); }; requestAnimationFrame(f); }));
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
  // Créditos con Tab y Enter (el enlace de la portada), con la lista de carros; Esc los cierra
  const vis = (id) => page.evaluate((i) => !document.getElementById(i).classList.contains('hidden'), id);
  await page.keyboard.press('Tab');
  check(size, 'el enlace de la portada dice Créditos', (await page.evaluate(() => document.activeElement && document.activeElement.textContent.trim())) === 'Créditos');
  await page.keyboard.press('Enter');
  const credOpen = await vis('info');
  const cars = await waitFor(page, () => document.querySelectorAll('#cred-cars a').length >= 10, 10000);
  const credTxt = await page.evaluate(() => document.getElementById('info').innerText);
  await page.screenshot({ path: `${out}/pc-creditos.png` });
  await page.evaluate(() => { const s = document.querySelector('#info .sheet'); s.scrollTop = s.scrollHeight; });
  await page.screenshot({ path: `${out}/pc-creditos-abajo.png` });
  await page.keyboard.press('Escape');
  check(size, 'Créditos: abren con Tab y Enter, Esc los cierra', credOpen && !(await vis('info')));
  check(size, 'Créditos: oswaldofarith primero, luego Claude, Gemini, OpenStreetMap y carros', cars && /oswaldofarith/.test(credTxt) && credTxt.indexOf('oswaldofarith') < credTxt.indexOf('Claude') && /Gemini/.test(credTxt) && /OpenStreetMap/.test(credTxt) && /CC BY 4\.0/.test(credTxt));
  // F1 abre los controles en la portada; ← → cambian de pestaña; F1 cierra
  await page.keyboard.press('F1');
  const ctrlOpen = await vis('ctrls');
  const groups = await page.evaluate(() => [...document.querySelectorAll('#ctrls [data-pane="pc"] .cg h3')].map((h) => h.textContent.trim()));
  await page.screenshot({ path: `${out}/pc-controles.png` });
  await page.keyboard.press('ArrowRight');
  const touchTab = await page.evaluate(() => !document.querySelector('#ctrls [data-pane="touch"]').classList.contains('hidden'));
  await page.screenshot({ path: `${out}/pc-controles-tactil.png` });
  await page.keyboard.press('F1');
  check(size, 'F1 abre y cierra los controles en la portada', ctrlOpen && !(await vis('ctrls')), groups.join(' | '));
  check(size, 'controles: seis grupos y pestaña táctil', groups.length === 6 && touchTab);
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
  // subir tarda unos 0.8 s de juego; con WebGL por software (1 a 4 cuadros por segundo) son 20 s o más
  check(size, 'Espacio sube al carro', await waitFor(page, () => !!window.__gye.player.vehicle, 45000));
  check(size, 'ayuda de teclas cambia al manejar', await waitFor(page, () => /freno de mano/.test(document.getElementById('keys').innerText), 20000));
  // acelera
  await page.keyboard.down('KeyW');
  await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.absSpeed > 2, 30000);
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
  // con WebGL por software hay pocos cuadros por segundo: se espera a que el juego cuente el carro como parado
  await waitFor(page, () => (window.__gye.player.stoppedT || 0) > 0.5, 30000);
  await page.keyboard.press('Space');
  check(size, 'Espacio con el carro detenido te baja', await waitFor(page, () => !window.__gye.player.vehicle, 5000));
  // E sube y E baja
  await page.keyboard.press('KeyE');
  const eIn = await waitFor(page, () => !!window.__gye.player.vehicle, 45000);
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyE');
  const eOut = await waitFor(page, () => !window.__gye.player.vehicle, 20000);
  check(size, 'E sube y baja', eIn && eOut);
  // Shift alterna caminar y correr
  await page.keyboard.press('Shift');
  const r1 = await waitFor(page, () => window.__gye.player.running, 10000);
  await page.keyboard.down('KeyD');
  const ran = await waitFor(page, () => window.__gye.player.speed > 7, 30000);
  const runSpeed = (await state(page)).speed;
  await page.keyboard.up('KeyD');
  await page.keyboard.press('Shift');
  const r2 = await waitFor(page, () => !window.__gye.player.running, 10000);
  await page.keyboard.down('KeyA');
  const walked = await waitFor(page, () => window.__gye.player.speed > 3.5 && window.__gye.player.speed < 5, 30000);
  const walkSpeed = (await state(page)).speed;
  await page.keyboard.up('KeyA');
  check(size, 'Shift alterna correr y caminar', r1 && r2 && ran && walked, `correr ${runSpeed.toFixed(1)} caminar ${walkSpeed.toFixed(1)} m/s`);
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
  check(size, 'K oculta la ayuda de teclas del todo', await waitFor(page, () => { const k = document.getElementById('keys'); return !k.innerText.trim() && getComputedStyle(k).display === 'none'; }, 15000));
  check(size, 'al ocultarla avisa que K la vuelve a mostrar', /K las vuelve a mostrar/.test(await page.textContent('#hint')));
  await page.screenshot({ path: `${out}/pc-ayuda-oculta.png` });
  await page.keyboard.press('KeyK');
  check(size, 'K la vuelve a mostrar', await waitFor(page, () => /ocultar esta ayuda/.test(document.getElementById('keys').innerText), 15000));
  // F1 jugando: abre los controles, pausa el juego y las teclas del juego no actúan (M no abre el mapa)
  check(size, 'la ayuda de teclas menciona F1', /F1/.test((await state(page)).keys));
  await page.keyboard.press('F1');
  const inGame = await vis('ctrls');
  const t0 = await page.evaluate(() => window.__gye.daynight.t ?? window.__gye.daynight.hour ?? window.__gye.daynight.label);
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(1500);
  const t1 = await page.evaluate(() => window.__gye.daynight.t ?? window.__gye.daynight.hour ?? window.__gye.daynight.label);
  await page.screenshot({ path: `${out}/pc-controles-jugando.png` });
  const mapWhile = await page.evaluate(() => window.__gye.cityMap.isOpen);
  await page.keyboard.press('Escape');
  check(size, 'F1 jugando: abre, pausa, M no actúa y Esc cierra', inGame && !mapWhile && t0 === t1 && !(await vis('ctrls')), `${t0} → ${t1}`);
  // ? (Shift + la tecla de ?) también abre, sin dejar cambiado caminar o correr
  const run0 = (await state(page)).running;
  await page.keyboard.down('Shift'); await page.keyboard.press('Slash'); await page.keyboard.up('Shift');
  const qOpen = await vis('ctrls');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  check(size, '? abre los controles sin cambiar caminar o correr', qOpen && (await state(page)).running === run0);
  // desde Opciones: botones Controles y Créditos
  await page.keyboard.press('KeyO');
  await waitFor(page, () => window.__gye.options.isOpen, 5000);
  await page.screenshot({ path: `${out}/pc-opciones.png` });
  await page.click('#opts [data-go="controles"]');
  const fromOpts = await vis('ctrls') && !(await page.evaluate(() => window.__gye.options.isOpen));
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyO');
  await waitFor(page, () => window.__gye.options.isOpen, 5000);
  await page.click('#opts [data-go="creditos"]');
  const credGame = await vis('info');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/pc-creditos-jugando.png` });
  await page.keyboard.press('Escape');
  check(size, 'Opciones: botones Controles y Créditos', fromOpts && credGame && !(await vis('info')));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log('cuadros por segundo (software):', await fps(page));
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
  // en la portada: «ver todos los controles» abre la pantalla en la pestaña táctil; Créditos
  const vis = (id) => page.evaluate((i) => !document.getElementById(i).classList.contains('hidden'), id);
  await page.screenshot({ path: `${out}/tel-inicio.png` });
  await page.tap('#start .tip-ctrls');
  const tOpen = await vis('ctrls');
  const tTab = await page.evaluate(() => !document.querySelector('#ctrls [data-pane="touch"]').classList.contains('hidden'));
  await page.screenshot({ path: `${out}/tel-controles.png` });
  await page.tap('#ctrls [data-close]');
  check(size, 'portada: botón de controles abre la pestaña táctil y ✕ cierra', tOpen && tTab && !(await vis('ctrls')));
  await page.tap('#btn-info');
  await waitFor(page, () => document.querySelectorAll('#cred-cars a').length >= 10, 10000);
  await page.screenshot({ path: `${out}/tel-creditos.png` });
  await page.evaluate(() => { const s = document.querySelector('#info .sheet'); s.scrollTop = s.scrollHeight / 2; });
  await page.screenshot({ path: `${out}/tel-creditos-medio.png` });
  await page.tap('#info-close');
  check(size, 'portada: Créditos abre y cierra', !(await vis('info')));
  // acostado: el botón de controles sigue en la portada
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  const landBtn = await page.evaluate(() => { const b = document.querySelector('#start .tip-ctrls'); return !!b && b.offsetParent !== null; });
  await page.screenshot({ path: `${out}/tel-inicio-acostado.png` });
  await page.tap('#start .tip-ctrls');
  await page.screenshot({ path: `${out}/tel-controles-acostado.png` });
  await page.tap('#ctrls [data-close]');
  check(size, 'acostado: botón de controles visible', landBtn);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.tap('#play');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/tel-a-pie.png` });
  // jugando: ⚙️ y luego «Controles y atajos»
  await page.tap('#btn-opts');
  await waitFor(page, () => window.__gye.options.isOpen, 5000);
  await page.screenshot({ path: `${out}/tel-opciones.png` });
  await page.tap('#opts [data-go="controles"]');
  const gOpen = await vis('ctrls');
  await page.tap('#ctrls [data-close]');
  check(size, 'jugando: ⚙️ → Controles abre y cierra', gOpen && !(await vis('ctrls')));
  await page.tap('#btn-b');
  const tr = await waitFor(page, () => window.__gye.player.running && document.getElementById('btn-b').textContent === 'Caminar', 20000);
  const lbl = await page.textContent('#btn-b');
  check(size, 'botón Correr alterna a correr', tr, lbl);
  await page.tap('#btn-b');
  check(size, 'botón otra vez vuelve a caminar', await waitFor(page, () => !window.__gye.player.running && document.getElementById('btn-b').textContent === 'Correr', 20000));
  await page.tap('#btn-enter');
  check(size, 'botón Subir sube al carro', await waitFor(page, () => !!window.__gye.player.vehicle, 45000));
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
