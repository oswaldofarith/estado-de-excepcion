// Prueba en Chromium sin pantalla del viaje en la Aerovía (computadora 1440×900 y teléfono 390×844):
// 1) se empieza al pie de la estación de Av. Quito y 9 de Octubre (?en=aeroviacentro): el juego avisa que se puede
//    viajar y el botón 🚇 se enciende;
// 2) se abre el menú (B o 🚇), con las tres estaciones, y se escoge Los 4 Mosqueteros: se ve la escena de la cabina
//    (la versión horizontal en la computadora y la vertical en el teléfono), se cobra el pasaje y el personaje aparece
//    al pie de esa estación;
// 3) de Los 4 Mosqueteros a Durán, y de Durán de vuelta al centro;
// 4) vistas de cerca de las cuatro estaciones (también Julián Coronel, que no es destino) y de la línea sobre el río.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-aerovia.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const note = (size, name, extra) => { results.push({ size, name, ok: true, extra }); console.log(`info [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, arg = null, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const settle = async (page, ms = 3000) => { await waitFor(page, () => window.__gye.world.pending === 0, null, 90000); await page.waitForTimeout(ms); };

const state = (page) => page.evaluate(() => {
  const g = window.__gye, R = g.aeroRide, p = g.player;
  return {
    p: { x: p.pos.x, z: p.pos.z }, onFoot: !p.vehicle, money: g.wallet.money,
    at: R.at != null ? R.stops[R.at].stop.key : null, btnOn: document.getElementById('btn-metro').classList.contains('on'),
    open: !document.getElementById('aero').classList.contains('hidden'),
    metroOpen: !document.getElementById('metro').classList.contains('hidden'),
    traveling: !document.getElementById('travel').classList.contains('hidden'),
    toast: (document.getElementById('toast') || document.body).textContent.slice(0, 240),
    tri: g.renderer.info.render.triangles,
  };
});
// vista de una estación desde afuera (sin el jugador en medio)
async function view(page, name, ang = 0.8, tilt = 0.45, d = 70, lookY = 9) {
  const data = await page.evaluate(([name, ang, tilt, d, lookY]) => {
    const g = window.__gye, f = g.aeroRide.frames.find((q) => q.n === name);
    if (!f) return null;
    const T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 8000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const D = d * (innerWidth < innerHeight ? 1.5 : 1), y = g.player.mesh.position.y;
    const a = f.a + ang;
    cam.position.set(f.x + Math.cos(a) * D * Math.cos(tilt), y + lookY + D * Math.sin(tilt), f.z + Math.sin(a) * D * Math.cos(tilt));
    cam.lookAt(f.x, y + lookY, f.z);
    g.renderer.render(g.scene, cam);
    return { png: g.renderer.domElement.toDataURL('image/png'), tri: g.renderer.info.render.triangles };
  }, [name, ang, tilt, d, lookY]);
  return data && { png: Buffer.from(data.png.split(',')[1], 'base64'), tri: data.tri };
}
async function openMenu(page, tel) {
  if (tel) await page.tap('#btn-metro'); else await page.keyboard.press('KeyB');
  return waitFor(page, () => !document.getElementById('aero').classList.contains('hidden'), null, 5000);
}
async function pick(page, tel, k) {
  const row = page.locator(`#aero .mrow[data-go="${k}"]`);
  if (!(await row.count())) return false;
  if (tel) await row.tap(); else await page.keyboard.press(`Digit${k + 1}`);
  return true;
}
async function rideShot(page, size, path) {
  const ok = await waitFor(page, () => { const im = document.querySelector('#travel.ride .ride-img'); return im && im.complete && im.naturalWidth > 0; }, null, 15000);
  const r = await page.evaluate(() => { const im = document.querySelector('#travel .ride-img'); return im ? { pos: getComputedStyle(im).objectPosition, src: im.currentSrc || im.src, w: im.naturalWidth, h: im.naturalHeight, text: document.querySelector('#travel .ride-text').textContent } : null; });
  if (ok) await shot(page, path);
  const tel = size === 'tel';
  check(size, 'se ve la escena de la cabina de la Aerovía durante el viaje', ok && r && /\/aerovia\//.test(r.src) && (tel ? r.h > r.w : r.w > r.h), r ? `${r.src.split('/').slice(-2).join('/')} ${r.w}×${r.h}; «${r.text}»` : 'sin imagen');
  check(size, 'la escena no corta el logo (anclada abajo a la izquierda)', r && r.pos === '0% 100%', r ? r.pos : '');
}
async function waitArrive(page, k) {
  const t0 = Date.now();
  const ok = await waitFor(page, (k) => {
    const g = window.__gye, f = g.aeroRide.stops[k], p = g.player.pos;
    return document.getElementById('travel').classList.contains('hidden') && Math.hypot(p.x - f.foot.x, p.z - f.foot.z) < 8;
  }, k, 180000);
  return { ok, secs: (Date.now() - t0) / 1000 };
}
async function trip(page, size, tel, k, label, file) {
  const st0 = await state(page);
  check(size, `se abre el menú de la Aerovía (${st0.at})`, await openMenu(page, tel));
  const menu = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#aero .mrow')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()), sub: (document.querySelector('#aero .sub') || { textContent: '' }).textContent }));
  check(size, 'el menú muestra las tres estaciones', menu.rows.length === 3, menu.rows.join(' | ') + ' — ' + menu.sub);
  check(size, 'el menú de la Metrovía no se abre a la vez', !(await state(page)).metroOpen);
  await shot(page, `${out}/${size}-${file}-menu.png`);
  const money0 = st0.money;
  check(size, `${label} está en el menú`, await pick(page, tel, k));
  await rideShot(page, size, `${out}/${size}-${file}-viaje.png`);
  const arr = await waitArrive(page, k);
  await page.waitForTimeout(600);
  const st = await state(page);
  check(size, `aparece al pie de la estación ${label}`, arr.ok, `en ${arr.secs.toFixed(0)} s, en (${st.p.x.toFixed(1)}, ${st.p.z.toFixed(1)}); aviso: ${st.toast}`);
  check(size, 'cobra el pasaje de $0,70', Math.abs(money0 - st.money - 0.7) < 1e-6, `de ${money0} a ${st.money}`);
  check(size, 'llega a pie', st.onFoot);
  await settle(page, 2500);
  const st2 = await state(page);
  check(size, `en ${label} se puede volver a viajar`, st2.at != null && st2.btnOn, `estación: ${st2.at}`);
  await shot(page, `${out}/${size}-${file}-llegada.png`);
}

const VIEWS = { pc: { viewport: { width: 1440, height: 900 } }, tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(VIEWS[size]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=aeroviacentro&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), null, 8000);
  await settle(page, 4000);

  let st = await state(page);
  check(size, 'aparece al pie de la estación de Av. Quito y 9 de Octubre', st.at === 'centro', `estación: ${st.at}, en (${st.p.x.toFixed(0)}, ${st.p.z.toFixed(0)})`);
  check(size, 'el botón 🚇 se enciende junto a la estación', st.btnOn);
  note(size, 'triángulos en la estación del centro', String(st.tri));
  await page.evaluate(() => window.__gye.wallet.add(3));
  await shot(page, `${out}/${size}-1-centro.png`);

  await trip(page, size, tel, 1, 'Los 4 Mosqueteros', '2-mosqueteros');
  await trip(page, size, tel, 2, 'Durán', '3-duran');
  await trip(page, size, tel, 0, 'Av. Quito y 9 de Octubre', '4-centro');
  // Esc o ✕ cierra el menú
  await openMenu(page, tel);
  if (tel) await page.tap('#aero .close'); else await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check(size, 'el menú se cierra', !(await state(page)).open);

  // vistas de cerca
  if (!tel) {
    for (const [name, file] of [['Parque Centenario', 'centro'], ['Julián Coronel', 'julian-coronel'], ['Cuatro Mosqueteros', 'mosqueteros'], ['Durán', 'duran']]) {
      const q = await page.evaluate((name) => { const g = window.__gye, f = g.aeroRide.frames.find((q) => q.n === name); if (!f) return false; g.player.pos.x = f.foot.x; g.player.pos.z = f.foot.z; return true; }, name);
      check(size, `está la estación ${name}`, q);
      if (!q) continue;
      await settle(page, 3000);
      for (const [ang, tilt, d, tag] of [[0.8, 0.35, 70, 'a'], [2.4, 0.25, 55, 'b'], [-1.57, 0.08, 40, 'c']]) {
        const v = await view(page, name, ang, tilt, d);
        if (v) fs.writeFileSync(`${out}/${size}-5-${file}-${tag}.png`, v.png);
      }
    }
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    note(size, 'cuadros por segundo (swiftshader)', fps.toFixed(1));
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
// otras formas de pantalla: solo la escena del viaje
for (const [size, opts] of [['ancha', { viewport: { width: 1920, height: 820 } }], ['tel-lado', { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }], ['tel-alto', { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true }]]) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  const v = opts.viewport.height > opts.viewport.width;
  await page.evaluate((v) => {
    const el = document.getElementById('travel');
    el.className = 'ride';
    el.innerHTML = `<img class="ride-img" alt="" src="./aerovia/viaje-${v ? 'vertical' : 'horizontal'}.webp" /><div class="ride-text">🚡 Viajando a Durán…<small>Llegando a la estación</small></div>`;
  }, v);
  const ok = await waitFor(page, () => { const im = document.querySelector('#travel .ride-img'); return im && im.complete && im.naturalWidth > 0; }, null, 15000);
  await page.waitForTimeout(400);
  await shot(page, `${out}/${size}-viaje-aerovia.png`);
  check(size, `escena de la Aerovía en ${opts.viewport.width}×${opts.viewport.height}`, ok);
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
