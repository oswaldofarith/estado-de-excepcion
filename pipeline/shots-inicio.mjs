// Prueba en Chromium sin pantalla del punto de partida: sin ?en=, el personaje empieza en Sauces 9,
// en la vereda de enfrente de la UPC y mirando hacia ella, con su Deepal S05 estacionado al lado
// (computadora 1440×900 y teléfono 390×844). Guarda capturas y un resumen en la carpeta dada.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-inicio.mjs capturas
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
  await page.waitForTimeout(2500);
  // con swiftshader el juego va a 2 o 3 cuadros por segundo, y el letrero se escribe
  // a los 0.3 s de juego (6 cuadros): se espera a que diga algo antes de leerlo
  await waitFor(page, () => document.getElementById('zone').textContent !== '', 15000);
  const st = await page.evaluate(() => {
    const g = window.__gye, p = g.player, c = g.ownCar;
    const h = g.police.posts.find((q) => q.k === 'upc' && q.n === 'Sauces 9');
    const want = h ? Math.atan2(h.b.z - p.pos.z, h.b.x - p.pos.x) : 0;
    const dh = Math.abs(Math.atan2(Math.sin(p.heading - want), Math.cos(p.heading - want)));
    return {
      upc: !!h, dUpc: h ? Math.hypot(h.b.x - p.pos.x, h.b.z - p.pos.z) : -1, dh, built: !!(h && h.obj),
      car: c ? { name: c.t.model.name, d: Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z), alive: g.traffic.vehicles.includes(c) } : null,
      zone: document.getElementById('zone').textContent, street: document.getElementById('street').textContent,
      toast: (document.querySelector('#toast') || document.body).textContent.slice(0, 400),
      pos: [p.pos.x, p.pos.z],
    };
  });
  check(size, 'empieza frente a la UPC de Sauces 9', st.upc && st.dUpc > 4 && st.dUpc < 20, `a ${st.dUpc.toFixed(1)} m de la garita, en ${st.pos.map((v) => v.toFixed(1))}`);
  check(size, 'mira hacia la UPC', st.dh < 0.35, `desvío ${st.dh.toFixed(2)} rad`);
  check(size, 'la garita y su retén están armados', st.built);
  check(size, 'el Ceibo Estero está estacionado al lado', !!st.car && st.car.name === 'Ceibo Estero' && st.car.alive && st.car.d < 9, st.car ? `a ${st.car.d.toFixed(1)} m` : 'no hay carro propio');
  check(size, 'el letrero dice Sauces 9', /Sauces 9/.test(st.zone), `«${st.street}» / «${st.zone}»`);
  check(size, 'el aviso de bienvenida habla de Sauces 9', /Sauces 9/.test(st.toast));
  await shot(page, `${out}/${size}-inicio.png`);
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await play('computadora', { width: 1440, height: 900 }, false);
await play('telefono', { width: 390, height: 844 }, true);
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
