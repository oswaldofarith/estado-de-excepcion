// Prueba en Chromium sin pantalla de la partida guardada (computadora 1440×900 y teléfono 390×844):
// 1) partida nueva en Sauces 9 con $5; se gana plata, el Deepal se mueve, se pinta, se golpea y se descarga;
// 2) al volver, «Continuar» y cuándo se guardó, y todo sigue igual (también la sección de misiones);
// 3) si guardaste manejando tu carro, sigues adentro;
// 4) «Partida nueva» pide confirmar, borra y vuelve a empezar en Sauces 9 con $5;
// 5) un navegador que no deja usar localStorage: el juego arranca igual y la pantalla de inicio lo avisa.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-save.mjs capturas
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
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, ms = 20000) => { try { await page.waitForFunction(fn, null, { timeout: ms }); return true; } catch { return false; } };
const ready = (page) => page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
const press = async (page, sel, phone) => { if (phone) await page.tap(sel); else await page.click(sel); };
const startInfo = (page) => page.evaluate(() => ({
  play: document.getElementById('play').textContent,
  info: document.getElementById('save-info').classList.contains('hidden') ? '' : document.getElementById('save-info').textContent,
  warn: document.getElementById('save-info').classList.contains('warn'),
  newBtn: !document.getElementById('btn-new').classList.contains('hidden'),
}));
async function play(page, phone) {
  await press(page, '#play', phone);
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), 8000);
  await page.waitForTimeout(2500);
}
const KEY = 'estado-de-excepcion.partida';

async function run(size, viewport, phone) {
  const opts = phone ? { viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport };
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // ---------- 1) partida nueva ----------
  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  await ready(page);
  let s = await startInfo(page);
  check(size, 'sin partida: el botón dice Jugar y no hay «Partida nueva»', /jugar/i.test(s.play) && !s.info && !s.newBtn, `«${s.play}»`);
  await play(page, phone);
  let st = await page.evaluate(() => { const g = window.__gye; return { money: g.wallet.money, d: g.ownCar ? Math.hypot(g.ownCar.pos.x - g.player.pos.x, g.ownCar.pos.z - g.player.pos.z) : -1 }; });
  check(size, 'empieza con $5 y el Deepal al lado', st.money === 5 && st.d >= 0 && st.d < 9, `$${st.money}, carro a ${st.d.toFixed(1)} m`);
  const want = await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    g.wallet.add(37.5);
    g.progress.jobs = 2; g.progress.earned = 37.5;
    // el carro avanza 14 m por su calle, se pinta de rojo, se golpea de frente y queda al 62%
    c.pos.x += Math.cos(c.heading) * 14; c.pos.z += Math.sin(c.heading) * 14; c.sync();
    g.repaintCar(c, '#b3261e');
    c.fuel = 0.62;
    const fx = Math.cos(c.heading), fz = Math.sin(c.heading);
    g.damage.apply(c, { x: c.pos.x + fx * 2.3, z: c.pos.z + fz * 2.3, nx: -fx, nz: -fz, imp: 17 }, true);
    p.pos.x += 3; p.pos.z += 2;
    g.daynight.hour = 14;
    g.saveGame.register('misiones', { save: () => ({ prueba: 1, actual: 'entrega' }) });
    const ok = g.saveGame.write();
    const raw = JSON.parse(localStorage.getItem('estado-de-excepcion.partida') || 'null');
    return { ok, raw, car: { x: c.pos.x, z: c.pos.z, damage: c.damage }, player: { x: p.pos.x, z: p.pos.z } };
  });
  check(size, 'se guardó en el navegador', want.ok && want.raw && want.raw.money === 42.5 && want.raw.car && want.raw.car.paint === '#b3261e' && want.raw.car.dents.length === 1,
    want.raw ? `$${want.raw.money}, ${JSON.stringify(want.raw).length} bytes` : 'nada');
  await shot(page, `${out}/${size}-1-antes-de-cerrar.png`);

  // ---------- 2) al volver: Continuar (sin ?hora, para que mande la hora guardada) ----------
  await page.goto(base, { waitUntil: 'load' });
  await ready(page);
  s = await startInfo(page);
  check(size, 'al volver el botón dice Continuar y cuándo se guardó, sin la plata ni el carro', /continuar/i.test(s.play) && /^Partida guardada (hace|ayer|el) /.test(s.info) && !/\$|Deepal|trabajo/.test(s.info) && s.newBtn, `«${s.play}» · «${s.info}»`);
  await shot(page, `${out}/${size}-2-inicio-continuar.png`);
  await play(page, phone);
  st = await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    return {
      money: g.wallet.money, jobs: g.progress.jobs, paint: c && c.paint, fuel: c && c.fuel, damage: c && c.damage,
      dents: c ? g.damage.snapshot(c).dents.length : 0, car: c && { x: c.pos.x, z: c.pos.z }, player: { x: p.pos.x, z: p.pos.z },
      hour: g.daynight.hour, misiones: g.saveGame.extra.misiones, toast: (document.querySelector('#toast') || document.body).textContent.slice(0, 300),
      dented: !!(c && c.mesh.userData.body.userData.dentGeo),
    };
  });
  check(size, 'vuelve con $42,50 y 2 trabajos', st.money === 42.5 && st.jobs === 2, `$${st.money}`);
  check(size, 'el Deepal rojo, al 62%, abollado', st.paint === '#b3261e' && Math.abs(st.fuel - 0.62) < 0.001 && st.dents === 1 && st.dented && Math.abs(st.damage - want.car.damage) < 0.002, `${st.paint} ${st.fuel} daño ${st.damage}`);
  const dc = Math.hypot(st.car.x - want.car.x, st.car.z - want.car.z), dp = Math.hypot(st.player.x - want.player.x, st.player.z - want.player.z);
  check(size, 'el Deepal y el personaje donde quedaron', dc < 0.5 && dp < 6, `carro a ${dc.toFixed(2)} m, personaje a ${dp.toFixed(2)} m`);
  check(size, 'la hora guardada (las 2 de la tarde)', st.hour >= 14 && st.hour < 14.6, st.hour.toFixed(2));
  check(size, 'la sección de misiones se conservó', !!st.misiones && st.misiones.prueba === 1, JSON.stringify(st.misiones));
  check(size, 'el aviso dice que sigue donde lo dejó', /Seguimos donde lo dejaste/.test(st.toast) && /42,50/.test(st.toast), st.toast.slice(0, 160));
  await shot(page, `${out}/${size}-3-continuar.png`);

  // ---------- 3) guardar manejando el Deepal ----------
  const inCar = await page.evaluate(async () => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    const fx = Math.cos(c.heading), fz = Math.sin(c.heading);
    p.pos.x = c.pos.x + fz * 2.2; p.pos.z = c.pos.z - fx * 2.2;
    const r = p.toggleCar();
    await new Promise((res) => setTimeout(res, 600));
    g.saveGame.write();
    return { r, inOwn: JSON.parse(localStorage.getItem('estado-de-excepcion.partida')).player.inOwn };
  });
  await page.reload({ waitUntil: 'load' });
  await ready(page);
  await play(page, phone);
  const driving = await page.evaluate(() => window.__gye.player.vehicle === window.__gye.ownCar);
  check(size, 'guardado manejando: vuelve adentro de su carro', inCar.inOwn && driving, `${inCar.r}, adentro: ${driving}`);
  await shot(page, `${out}/${size}-4-en-el-carro.png`);

  // ---------- 4) partida nueva ----------
  await page.reload({ waitUntil: 'load' });
  await ready(page);
  await press(page, '#btn-new', phone);
  const box = await page.evaluate(() => !document.getElementById('new-confirm').classList.contains('hidden'));
  check(size, '«Partida nueva» pide confirmar', box);
  await shot(page, `${out}/${size}-5-confirmar-nueva.png`);
  await press(page, '#new-no', phone);
  const kept = await page.evaluate((k) => document.getElementById('new-confirm').classList.contains('hidden') && !!localStorage.getItem(k), KEY);
  check(size, 'Cancelar no borra nada', kept);
  await press(page, '#btn-new', phone);
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), press(page, '#new-yes', phone)]);
  await ready(page);
  s = await startInfo(page);
  const gone = await page.evaluate((k) => localStorage.getItem(k), KEY);
  check(size, 'tras confirmar: sin partida y el botón dice Jugar', gone === null && /jugar/i.test(s.play) && !s.info, `«${s.play}»`);
  await play(page, phone);
  st = await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    const h = g.police.posts.find((q) => q.k === 'upc' && q.n === 'Sauces 9');
    return { money: g.wallet.money, paint: c && c.paint, d: c ? Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) : -1, upc: h ? Math.hypot(h.b.x - p.pos.x, h.b.z - p.pos.z) : -1, damage: c && c.damage, jobs: g.progress.jobs };
  });
  check(size, 'partida nueva: $5 en Sauces 9 con el Deepal sano y plateado', st.money === 5 && !st.paint && !st.damage && st.d >= 0 && st.d < 9 && st.upc > 0 && st.upc < 20 && st.jobs === 0,
    `$${st.money}, carro a ${st.d.toFixed(1)} m, UPC a ${st.upc.toFixed(1)} m`);
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();

  // ---------- 5) navegador sin localStorage ----------
  const ctx2 = await browser.newContext(opts);
  await ctx2.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('El acceso al almacenamiento no está permitido', 'SecurityError'); } });
  });
  const p2 = await ctx2.newPage();
  const err2 = [];
  p2.on('pageerror', (e) => err2.push(String(e)));
  p2.on('console', (m) => { if (m.type() === 'error') err2.push(m.text()); });
  await p2.goto(base + '?hora=10', { waitUntil: 'load' });
  await ready(p2);
  s = await startInfo(p2);
  check(size, 'sin almacenamiento: la pantalla de inicio lo avisa', s.warn && /no deja guardar/.test(s.info) && /jugar/i.test(s.play), `«${s.info}»`);
  await shot(p2, `${out}/${size}-6-sin-almacenamiento.png`);
  await play(p2, phone);
  const ok2 = await p2.evaluate(() => { const g = window.__gye; g.wallet.add(3); return { money: g.wallet.money, saved: g.saveGame.write(), running: document.getElementById('start').classList.contains('hidden') }; });
  check(size, 'sin almacenamiento: el juego corre igual', ok2.running && ok2.money === 8 && ok2.saved === false, JSON.stringify(ok2));
  await p2.waitForTimeout(1500);
  check(size, 'sin almacenamiento: sin errores en la consola', err2.length === 0, err2.slice(0, 3).join(' | '));
  await ctx2.close();
}

await run('computadora', { width: 1440, height: 900 }, false);
await run('telefono', { width: 390, height: 844 }, true);
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
