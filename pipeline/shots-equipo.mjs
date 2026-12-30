// Prueba en navegadores sin pantalla de en qué equipo cree el juego que está (src/equipo.js) y qué cambia: botones táctiles,
// calidad gráfica y qué pasa en una PC con pantalla táctil al tocarla y al volver al teclado o al ratón.
// Los equipos son simulados. Uso: node pipeline/shots-equipo.mjs capturas   (BASE: el juego servido; ANTES=1: solo fotos y datos)
import { chromium, webkit, firefox, devices } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', antes = !!process.env.ANTES;
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const results = []; let fails = 0;
const check = (eq, name, ok, extra = '') => { results.push({ eq, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${eq}] ${name} ${extra}`); };
const W = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const LIN = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const PC = { viewport: { width: 1536, height: 714 }, deviceScaleFactor: 1.25, userAgent: W };
const AMBOS = { grueso: false, fino: true, algunGrueso: true, algunFino: true };
const { defaultBrowserType: _a, ...pixel } = devices['Pixel 7 landscape'], { defaultBrowserType: _b, ...iphone } = devices['iPhone 14 landscape'], { defaultBrowserType: _c, ...tab } = devices['Galaxy Tab S4 landscape'];
// punteros: lo que contesta el navegador de verdad en ese equipo, donde la simulación no lo da
const EQ = {
  'pc-sin-tactil': { ctx: PC, punteros: { ...AMBOS, algunGrueso: false }, movil: false, tactil: false },
  'pc-tactil': { ctx: { ...PC, hasTouch: true }, punteros: AMBOS, movil: false, tactil: false },
  'pc-tactil-dedo-principal': { ctx: { ...PC, hasTouch: true }, punteros: { ...AMBOS, grueso: true, fino: false }, movil: false, tactil: false },
  'tableta-windows': { ctx: { ...PC, hasTouch: true }, punteros: { grueso: true, fino: false, algunGrueso: true, algunFino: false }, movil: false, tactil: true },
  'android': { ctx: pixel, movil: true, tactil: true },
  'android-sitio-de-escritorio': { ctx: { ...pixel, userAgent: LIN }, movil: true, tactil: true },
  'tableta-android': { ctx: tab, movil: true, tactil: true },
  'iphone': { ctx: iphone, movil: true, tactil: true },
  'ipad-como-mac': { ctx: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: MAC }, toques: 5, movil: true, tactil: true },
};
const PARTIDA = 'estado-de-excepcion.partida';
const guardado = {};
const listo = (page) => page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
const datos = (page) => page.evaluate(() => {
  const g = window.__gye, vis = (id) => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, q = (s) => matchMedia(s).matches;
  return { cuerpo: document.body.classList.contains('touch'), botones: vis('touch'), teclas: vis('keys'), calidad: document.body.dataset.calidad, nitidez: g.renderer.getPixelRatio(), suave: g.renderer.getContextAttributes().antialias,
    radio: g.world.radius, sombra: g.look.sun.shadow.mapSize.x, x: g.player.pos.x, z: g.player.pos.z,
    navegador: `coarse ${q('(pointer: coarse)')} fine ${q('(pointer: fine)')} any-fine ${q('(any-pointer: fine)')} ontouchstart ${'ontouchstart' in window} toques ${navigator.maxTouchPoints}` };
});
const foto = (page, n) => page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0]));
const espera = async (page, fn, arg, ms = 60000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// Espacio junto al carro: sube. El dibujo sin tarjeta gráfica va a uno o dos cuadros por segundo: se espera con calma y se cuenta qué pasó
async function espacio(page, eq) {
  await espera(page, () => !window.__gye.player.maneuver && window.__gye.input.nearCar, null, 120000); // termina de bajarse
  const como = () => page.evaluate(() => { const p = window.__gye.player, m = p.maneuver, i = window.__gye.input; return JSON.stringify({ cerca: i.nearCar, enCarro: !!p.vehicle, maniobra: m ? { fase: m.phase || 'baja', t: +m.t.toFixed(2), falta: m.len ? +(m.len - m.q).toFixed(2) : 0 } : null, ocupado: p.busyT, golpe: !!p.fBusy, espacio: i.spacePressed, cuadros: window.__gye.renderer.info.render.frame, pos: [+p.pos.x.toFixed(1), +p.pos.z.toFixed(1)], modal: [...document.querySelectorAll('body > div:not(.hidden)')].map((d) => d.id).join(',') }); });
  console.log(`     [${eq}] antes de Espacio ${await como()}`);
  await page.keyboard.press('Space');
  let ok = false;
  for (let i = 0; i < 9 && !ok; i++) { ok = await espera(page, () => !!window.__gye.player.vehicle, null, 20000); console.log(`     [${eq}] ${(i + 1) * 20} s ${await como()}`); }
  check(eq, 'Espacio lo sube al carro', ok);
}

async function abre(browser, eq, conPartida) {
  const E = EQ[eq], ctx = await browser.newContext(E.ctx);
  await ctx.addInitScript(({ punteros: p, toques, partida }) => {
    Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 8 }); // como un equipo corriente; las máquinas de prueba tienen menos
    if (toques) Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => toques });
    if (p) {
      const real = window.matchMedia.bind(window), R = { '(pointer: coarse)': p.grueso, '(pointer: fine)': p.fino, '(any-pointer: coarse)': p.algunGrueso, '(any-pointer: fine)': p.algunFino };
      window.matchMedia = (q) => (q in R ? { matches: R[q], media: q, addEventListener() {}, removeEventListener() {} } : real(q));
    }
    if (partida && !localStorage.getItem(partida[0])) for (let i = 0; i < partida.length; i += 2) localStorage.setItem(partida[i], partida[i + 1]);
  }, { punteros: E.punteros, toques: E.toques, partida: conPartida });
  const page = await ctx.newPage(), errores = [];
  page.on('pageerror', (e) => errores.push(String(e)));
  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  await listo(page);
  await page.evaluate(() => { window.__gye.look.degrade = () => false; }); // aquí se dibuja sin tarjeta gráfica: que la lentitud de la máquina no baje la calidad
  return { ctx, page, errores };
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const solo = process.env.SOLO ? process.env.SOLO.split(',') : null;

// una partida y unos ajustes guardados con el juego
let partida;
{
  const { ctx, page } = await abre(browser, 'pc-sin-tactil');
  await page.click('#play'); await page.waitForTimeout(3000);
  const t = await page.evaluate((k) => { const g = window.__gye; g.wallet.add(63.6); g.saveGame.write(); return localStorage.getItem(k); }, PARTIDA);
  partida = [PARTIDA, t, 'gye-volumen', JSON.stringify({ master: 40 }), 'gye-vista', 'baja'];
  await ctx.close();
}

for (const eq of Object.keys(EQ)) {
  if (solo && !solo.includes(eq)) continue;
  const E = EQ[eq], { ctx, page, errores } = await abre(browser, eq, partida);
  let d = await datos(page);
  console.log(`[${eq}] ${d.navegador} · clase táctil ${d.cuerpo} · calidad ${d.calidad} · nitidez ${d.nitidez} · bordes suaves ${d.suave} · radio ${d.radio} · sombras ${d.sombra}`);
  if (['pc-tactil', 'android', 'ipad-como-mac'].includes(eq)) await foto(page, `${eq}-portada`);
  if (!antes) {
    check(eq, E.tactil ? 'abre con los botones de la pantalla' : 'abre con teclado y ratón', d.cuerpo === E.tactil);
    check(eq, E.movil ? 'calidad de celular, como antes' : 'calidad de computadora', E.movil ? d.calidad === 'media' && !d.suave && d.nitidez <= 1.5 && d.radio === 300 : d.calidad === 'alta' && d.suave && d.radio === 400 && d.sombra === 2048, `${d.calidad}, nitidez ${d.nitidez}, radio ${d.radio}`);
  }
  if (E.tactil) await page.tap('#play'); else await page.click('#play');
  await espera(page, () => document.getElementById('start').classList.contains('hidden'));
  await page.waitForTimeout(5000);
  d = await datos(page);
  await foto(page, `${eq}-jugando`);
  if (antes && eq === 'pc-sin-tactil') await espacio(page, eq);
  if (!antes) {
    check(eq, E.tactil ? 'jugando: se ven los botones y no la ayuda de teclas' : 'jugando: sin botones y con la ayuda de teclas', d.botones === E.tactil && d.teclas === !E.tactil);
    check(eq, 'la partida y los ajustes siguen', await page.evaluate((n) => window.__gye.wallet.money > 60 && localStorage.getItem('gye-volumen') === n && localStorage.getItem('gye-vista') === 'baja', partida[3]));
    const anda = async (haz, suelta) => { const a = await datos(page); await haz(); const ok = await espera(page, ([x, z]) => Math.hypot(window.__gye.player.pos.x - x, window.__gye.player.pos.z - z) > 1, [a.x, a.z], 60000); await suelta(); return ok; };
    const cdp = await ctx.newCDPSession(page), H = page.viewportSize().height;
    const dedo = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    // hacia abajo: adelante, a tres pasos, está el Deepal y no deja seguir
    const joystick = () => anda(async () => { await dedo('touchStart', 120, H - 130); await dedo('touchMove', 120, H - 80); }, () => dedo('touchEnd'));
    const hay = (v) => espera(page, (v) => document.body.classList.contains('touch') === v && document.getElementById('touch').classList.contains('hidden') === !v, v, 8000);
    if (E.movil) {
      check(eq, 'el joystick mueve', await joystick());
      await page.keyboard.press('KeyL'); await page.mouse.move(300, 200); await page.mouse.move(420, 240); await page.waitForTimeout(500);
      check(eq, 'una tecla o un ratón no le quitan los botones, como antes', (await datos(page)).botones);
    } else {
      check(eq, 'W mueve al protagonista', await anda(() => page.keyboard.down('KeyW'), () => page.keyboard.up('KeyW')));
      check(eq, 'sigue sin botones', !(await datos(page)).botones);
    }
    if (!E.movil && E.ctx.hasTouch) {
      await page.touchscreen.tap(700, 200);
      check(eq, 'tocar la pantalla pone los botones', await hay(true));
      await page.waitForTimeout(1500); await foto(page, `${eq}-al-tocar`);
      check(eq, 'el joystick mueve', await joystick());
      const corre = await page.evaluate(() => window.__gye.input.runToggle);
      await page.tap('#btn-b');
      check(eq, '«Correr» responde', await espera(page, (c) => window.__gye.input.runToggle !== c, corre, 15000));
      await page.tap('#btn-b');
      await page.tap('#btn-opts'); check(eq, 'Opciones abre con el dedo', await espera(page, () => !document.getElementById('opts').classList.contains('hidden'), null, 15000));
      await page.tap('#opts [data-close]');
      await page.keyboard.down('KeyW');
      check(eq, 'una tecla los quita', await hay(false));
      await page.keyboard.up('KeyW');
      check(eq, 'la pista vuelve a su sitio, abajo y de un renglón', await espera(page, () => { const h = document.getElementById('hint'), r = h.getBoundingClientRect(); return !h.style.top && r.height < 60 && r.bottom > innerHeight - 60; }, null, 8000));
      await page.waitForTimeout(1500); await foto(page, `${eq}-vuelve-al-teclado`);
      await page.touchscreen.tap(700, 200); const otra = await hay(true); await page.waitForTimeout(1000);
      await page.mouse.move(500, 300); await page.mouse.move(640, 330);
      check(eq, 'mover el ratón también los quita', otra && await hay(false));
      check(eq, 'y W sigue moviendo', await anda(() => page.keyboard.down('KeyW'), () => page.keyboard.up('KeyW')));
      // un dedo en el joystick mientras se mueve el ratón: no se le quita el mando de la mano
      await page.touchscreen.tap(700, 200); await hay(true);
      await dedo('touchStart', 120, H - 130); await page.waitForTimeout(1000); await page.mouse.move(700, 300); await page.mouse.move(800, 330); await page.waitForTimeout(400);
      check(eq, 'con el dedo en el joystick, el ratón no lo quita', (await datos(page)).botones); await dedo('touchEnd');
    }
    // al Deepal, que está al lado: con el dedo si se está tocando la pantalla, y con las teclas (el dibujo sin tarjeta gráfica es lento: de ahí la espera)
    if (!E.movil) {
      const enCarro = (v) => espera(page, (v) => !!window.__gye.player.vehicle === v, v, 180000);
      if (!await espera(page, () => window.__gye.input.nearCar, null, 5000)) { await page.keyboard.down('KeyW'); await espera(page, () => window.__gye.input.nearCar, null, 60000); await page.keyboard.up('KeyW'); }
      if (E.ctx.hasTouch) { await page.touchscreen.tap(700, 200); await hay(true); await page.tap('#btn-enter'); check(eq, '«Subir» lo sube al carro', await enCarro(true)); await page.waitForTimeout(1000); await page.keyboard.press('KeyE'); check(eq, 'E lo baja', await enCarro(false)); }
      await espacio(page, eq);
      await page.waitForTimeout(1000); await page.keyboard.press('KeyE'); check(eq, 'E lo baja del carro', await enCarro(false));
    }
    check(eq, 'sin errores', !errores.length, errores.slice(0, 2).join(' | '));
  }
  await ctx.close();
}
await browser.close();

// los otros motores: el de Safari (iPhone, iPad) y Firefox. Solo cómo abre: sin tarjeta gráfica no se juega ahí
if (!antes && (!solo || solo.includes('motores'))) for (const [motor, nombre, eqs] of [[webkit, 'motor de Safari', ['iphone', 'ipad-como-mac', 'pc-sin-tactil']], [firefox, 'Firefox', ['pc-sin-tactil', 'pc-tactil']]]) {
  const b = await motor.launch();
  for (const eq of eqs) {
    const E = EQ[eq], c = { ...E.ctx }; if (motor === firefox) c.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0'; else if (eq === 'pc-sin-tactil') c.userAgent = MAC;
    const ctx = await b.newContext(c), page = await ctx.newPage();
    // al simular el toque, Firefox dice que no hay ratón: en una PC de verdad contesta que sí
    if (motor === firefox && E.punteros) await ctx.addInitScript((p) => {
      const real = window.matchMedia.bind(window), R = { '(pointer: coarse)': p.grueso, '(pointer: fine)': p.fino, '(any-pointer: coarse)': p.algunGrueso, '(any-pointer: fine)': p.algunFino };
      window.matchMedia = (q) => (q in R ? { matches: R[q], media: q, addEventListener() {}, removeEventListener() {} } : real(q));
    }, E.punteros);
    if (E.toques) await ctx.addInitScript((n) => Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => n }), E.toques);
    await page.goto(base, { waitUntil: 'load' });
    const d = await page.evaluate(() => ({ cuerpo: document.body.classList.contains('touch'), n: `coarse ${matchMedia('(pointer: coarse)').matches} fine ${matchMedia('(pointer: fine)').matches} ontouchstart ${'ontouchstart' in window}` }));
    check(`${nombre}: ${eq}`, E.tactil ? 'abre con los botones de la pantalla' : 'abre con teclado y ratón', d.cuerpo === E.tactil, d.n);
    await ctx.close();
  }
  await b.close();
}
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.eq}] ${r.name} ${r.extra}`).join('\n') + '\n');
console.log(`${results.length} pruebas, ${fails} fallas`);
if (fails && !antes) process.exit(1);
