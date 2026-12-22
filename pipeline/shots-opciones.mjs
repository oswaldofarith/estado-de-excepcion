// Prueba en Chromium sin pantalla del menú de opciones (options.js), en computadora 1440×900 y teléfono 390×844:
// 1) el botón ⚙️ está en la esquina; O (o tocar ⚙️) abre el menú y el juego se pausa;
// 2) el gasto de combustible y batería viene encendido; se apaga con Enter (o tocando el interruptor);
// 3) apagado: el carro que manejas no gasta al andar, el medidor lleva ∞ y, con la batería en 0, el carro acelera igual;
// 4) la opción sigue apagada al recargar la página (y «Partida nueva» no la toca);
// 5) encendido otra vez: el carro gasta y, en 0, no acelera;
// 6) la Terminal Terrestre y el Estadio Modelo siguen en el juego.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-opciones.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, ms = 20000) => { try { await page.waitForFunction(fn, null, { timeout: ms }); return true; } catch { return false; } };
const ready = (page) => page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
const press = async (page, sel, phone) => { if (phone) await page.tap(sel); else await page.click(sel); };
async function play(page, phone) {
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), 8000);
  await page.waitForTimeout(2500);
}
const isOpen = (page) => page.evaluate(() => !document.getElementById('opts').classList.contains('hidden'));
const sw = (page) => page.evaluate(() => { const b = document.querySelector('#opts [data-opt="0"]'); return b ? b.getAttribute('aria-checked') : null; });
const stored = (page) => page.evaluate(() => localStorage.getItem('gye-opciones'));
async function openOpts(page, phone) {
  if (phone) await page.tap('#btn-opts'); else await page.keyboard.press('KeyO');
  return waitFor(page, () => !document.getElementById('opts').classList.contains('hidden'), 5000);
}
async function closeOpts(page, phone) {
  if (phone) await page.tap('#opts .close'); else await page.keyboard.press('Escape');
  await waitFor(page, () => document.getElementById('opts').classList.contains('hidden'), 5000);
  await page.waitForTimeout(400);
}
// sube al Deepal (está al lado al empezar) y despeja el tráfico de alrededor
async function intoOwnCar(page, phone) {
  await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    p.pos.x = c.pos.x - Math.sin(c.heading) * 2.2; p.pos.z = c.pos.z + Math.cos(c.heading) * 2.2;
    for (const o of g.traffic.vehicles.slice()) if (o !== c && o.driver === 'ai' && !o.metro && !o.route && !o.police && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 120) g.traffic.removeVehicle(o);
  });
  // con pocos cuadros por segundo el juego tarda en notar el carro al lado: se espera antes de tocar Subir
  await waitFor(page, () => window.__gye.player.near === window.__gye.ownCar, 20000);
  if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  const ok = await waitFor(page, () => window.__gye.player.vehicle === window.__gye.ownCar, 45000);
  if (!ok) console.log('  no subió:', await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player, b = document.getElementById('btn-enter');
    return JSON.stringify({ veh: p.vehicle ? (p.vehicle === c ? 'propio' : 'otro') : null, near: p.near ? (p.near === c ? 'propio' : 'otro') : null,
      entering: p.entering && { t: +p.entering.t.toFixed(2), dur: +p.entering.dur.toFixed(2) }, act: p.mesh.userData.act || null, busy: p.busyT,
      d: +Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z).toFixed(1), lift: c.lift, dead: !!c.dead, driver: c.driver === p ? 'yo' : c.driver,
      btn: b && { txt: b.textContent, hidden: b.classList.contains('hidden'), disp: getComputedStyle(b).display },
      opts: !document.getElementById('opts').classList.contains('hidden'), hora: g.daynight.hour });
  }));
  return ok;
}
// mueve el carro 5 m por cuadro, 40 veces (200 m), como si anduviera: ¿cuánto gastó?
const roll = (page) => page.evaluate(async () => {
  const g = window.__gye, c = g.ownCar;
  const f0 = c.fuel;
  for (let i = 0; i < 40; i++) {
    c.wantThrottle = 1;
    c.pos.x += Math.cos(c.heading) * 5; c.pos.z += Math.sin(c.heading) * 5;
    g.fuel.update(0.016, g.player);
  }
  c.pos.x -= Math.cos(c.heading) * 200; c.pos.z -= Math.sin(c.heading) * 200;
  g.fuel.update(0.016, g.player); g.fuel.lastPos = { x: c.pos.x, z: c.pos.z };
  return { f0, f1: c.fuel, txt: document.getElementById('fuel-txt').textContent, free: document.getElementById('fuel').classList.contains('free') };
});
// con la batería en 0: ¿acelera al pedirle (drive con el pedal a fondo)?
const pushEmpty = (page) => page.evaluate(() => {
  const g = window.__gye, c = g.ownCar;
  c.fuel = 0; c.speed = 0;
  for (let i = 0; i < 30; i++) c.drive(0.033, 1, 0, false);
  const sp = c.speed;
  c.speed = 0;
  return sp;
});

async function run(size, viewport, phone) {
  const ctx = await browser.newContext(phone ? { viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  await ready(page);
  check(size, 'antes de jugar la tecla O no abre nada', await (async () => { if (!phone) await page.keyboard.press('KeyO'); return !(await isOpen(page)); })());
  await play(page, phone);
  const btn = await page.evaluate(() => { const b = document.getElementById('btn-opts'); const r = b && b.getBoundingClientRect(); return r ? { w: r.width, h: r.height, x: r.x, y: r.y, vis: r.width > 0 && r.x < innerWidth && r.y < innerHeight } : null; });
  check(size, 'el botón ⚙️ se ve en la esquina', !!btn && btn.vis, btn ? `${Math.round(btn.x)},${Math.round(btn.y)} ${Math.round(btn.w)}×${Math.round(btn.h)}` : 'no está');

  // ---------- 1) abrir: el juego se pausa ----------
  const opened = await openOpts(page, phone);
  check(size, phone ? 'tocar ⚙️ abre las opciones' : 'la tecla O abre las opciones', opened);
  const h0 = await page.evaluate(() => window.__gye.daynight.hour);
  await page.waitForTimeout(1500);
  const h1 = await page.evaluate(() => window.__gye.daynight.hour);
  check(size, 'con el menú abierto el juego está en pausa', h0 === h1, `${h0} → ${h1}`);
  check(size, 'el gasto viene encendido', (await sw(page)) === 'true');
  await shot(page, `${out}/${size}-1-opciones-encendido.png`);

  // ---------- 2) apagar ----------
  if (phone) await page.tap('#opts [data-opt="0"] .sw'); else await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check(size, 'el interruptor queda apagado y se guarda', (await sw(page)) === 'false' && /"gasto":false/.test((await stored(page)) || ''), String(await stored(page)));
  await shot(page, `${out}/${size}-2-opciones-apagado.png`);
  await closeOpts(page, phone);
  const h2 = await page.evaluate(() => window.__gye.daynight.hour);
  // con WebGL por software a veces pasa más de un segundo entre cuadros: se espera a que corra el reloj
  await page.waitForFunction((h) => window.__gye.daynight.hour !== h, h2, { timeout: 15000 }).catch(() => {});
  const h3 = await page.evaluate(() => window.__gye.daynight.hour);
  check(size, 'el menú se cierra y el juego sigue', !(await isOpen(page)) && h3 !== h2, `${h2} → ${h3}`);

  // ---------- 3) manejando, sin gasto ----------
  const inCar = await intoOwnCar(page, phone);
  check(size, 'sube a su Deepal', inCar);
  if (inCar) {
    await page.evaluate(() => { window.__gye.ownCar.fuel = 0.35; });
    const r = await roll(page);
    check(size, 'apagado: 200 m sin gastar batería', r.f1 === r.f0, `${r.f0} → ${r.f1}`);
    check(size, 'apagado: el medidor lleva ∞', r.free && /∞/.test(r.txt), `«${r.txt}»`);
    const sp = await pushEmpty(page);
    check(size, 'apagado: con la batería en 0 el carro acelera', sp > 1, `${sp.toFixed(2)} m/s`);
    await page.evaluate(() => { window.__gye.ownCar.fuel = 0.35; });
    if (!phone) {
      // de verdad, con la tecla W
      await page.evaluate(() => { const c = window.__gye.ownCar; c.fuel = 0; window.__p0 = { x: c.pos.x, z: c.pos.z }; });
      await page.keyboard.down('KeyW');
      const moved = await waitFor(page, () => { const c = window.__gye.ownCar; return Math.hypot(c.pos.x - window.__p0.x, c.pos.z - window.__p0.z) > 8; }, 30000);
      await page.keyboard.up('KeyW');
      check(size, 'apagado: con W anda aunque la batería esté en 0', moved);
      await page.evaluate(() => { window.__gye.ownCar.fuel = 0.35; });
    }
    await shot(page, `${out}/${size}-3-manejando-sin-gasto.png`);
  }

  // ---------- 4) recargar: sigue apagado ----------
  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  await ready(page);
  await play(page, phone);
  await openOpts(page, phone);
  check(size, 'al recargar la página sigue apagado', (await sw(page)) === 'false');

  // ---------- 5) encender otra vez ----------
  if (phone) await page.tap('#opts [data-opt="0"]'); else await page.keyboard.press('Digit1');
  await page.waitForTimeout(300);
  check(size, 'se enciende otra vez', (await sw(page)) === 'true' && /"gasto":true/.test((await stored(page)) || ''));
  await closeOpts(page, phone);
  if (await intoOwnCar(page, phone)) {
    await page.evaluate(() => { window.__gye.ownCar.fuel = 0.35; });
    const r = await roll(page);
    check(size, 'encendido: 200 m gastan batería', r.f1 < r.f0, `${r.f0} → ${r.f1.toFixed(4)}`);
    check(size, 'encendido: el medidor sin ∞', !r.free && !/∞/.test(r.txt), `«${r.txt}»`);
    const sp = await pushEmpty(page);
    check(size, 'encendido: con la batería en 0 no acelera', sp < 0.01, `${sp.toFixed(2)} m/s`);
    await page.evaluate(() => { window.__gye.ownCar.fuel = 0.35; });
  } else check(size, 'sube a su Deepal (2)', false);

  // ---------- 6) lugares de siempre ----------
  for (const [k, word] of [['terminal', 'terminal terrestre'], ['estadio', 'modelo']]) {
    const r = await page.evaluate(([k, word]) => { const g = window.__gye; return { pos: !!g.landmarks.pos[k], info: g.landmarks.info.some((i) => i.key === k || (i.name || '').toLowerCase().includes(word)) }; }, [k, word]);
    check(size, `${k} sigue en el juego`, r.pos && r.info);
  }
  check(size, 'sin errores en la consola', errors.length === 0, [...new Set(errors)].slice(0, 6).join(' | '));
  await ctx.close();
}

await run('pc', { width: 1440, height: 900 }, false);
await run('tel', { width: 390, height: 844 }, true);
await browser.close();
console.log(fails ? `${fails} FALLAS` : 'todo bien');
process.exit(fails ? 1 : 0);
