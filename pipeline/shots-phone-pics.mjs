// Prueba del teléfono sobre las ilustraciones (public/telefono/), en computadora y en un celular vertical:
// a pie se ve la mano con el celular en la vereda, y manejando una de las fotos del interior del carro;
// en las dos, la app QuéFue tiene que quedar completa sobre la pantalla del celular de la imagen.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-phone-pics.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base + '?hora=16', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(2500);
  for (const where of ['pie', 'carro']) {
    if (where === 'carro') await page.evaluate(() => { const g = window.__gye, v = g.ownCar, P = g.player; v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; });
    await page.evaluate(() => { const p = window.__gye.phone; p.enabled = true; p.open(); });
    const ok = await waitFor(page, (w) => { const i = document.querySelector('#phone.pic .ph-pic-bg'); return !!i && i.complete && i.naturalWidth > 0 && i.src.includes(w === 'pie' ? 'a-pie' : 'carro-'); }, 8000, where)
      && (await page.evaluate(() => document.querySelector('#phone .ph-pic-bg').decode().then(() => true, () => false)));
    check(size, `${where}: se ve la ilustración del celular en la mano`, ok);
    const r = await page.evaluate(() => { const b = document.querySelector('#phone .ph-pic-scr').getBoundingClientRect(), h = document.querySelector('#phone .ph-head').getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, hb: h.bottom, w: innerWidth, h: innerHeight }; });
    check(size, `${where}: la pantalla del celular entra completa`, r.l >= -2 && r.t >= -2 && r.r <= r.w + 2 && r.b <= r.h + 2 && r.r - r.l > 200, JSON.stringify(r));
    check(size, `${where}: la app tapa la pantalla de la imagen`, r.hb > r.t && r.hb < r.b, JSON.stringify(r));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${size}-telefono-${where}.png` });
    await page.evaluate(() => window.__gye.phone.close());
    check(size, `${where}: al cerrar vuelve el juego`, await page.evaluate(() => !document.body.classList.contains('phone-pic') && document.getElementById('phone').classList.contains('hidden')));
  }
  check(size, 'sin errores de JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
process.exit(fails ? 1 : 0);
