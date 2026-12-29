// Prueba de las fotos de perfil en QuéFue, en computadora y en un celular vertical, a pie y en el carro: llega el
// mensaje de Cafiva Baby y se revisa su foto en la lista, en «escribiendo…» y en la cabecera del chat; después, la de
// todos los demás contactos y el círculo del historial de misiones.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-perfil.mjs capturas [pc|tel]
// ANTES=1: solo captura (con el juego de main, para comparar), sin exigir la foto nueva.
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', solo = process.argv[3], antes = !!process.env.ANTES;
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok && !antes) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

for (const size of ['pc', 'tel']) {
  if (solo && solo !== size) continue;
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base + '?hora=16&mision=cafivas', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  const shot = (n) => page.screenshot({ path: `${out}/${size}-${n}.png` });
  // la foto cargó, es redonda y (si toca) es el recorte nuevo; de paso, una captura ampliada del círculo
  const foto = async (donde, sel, archivo) => {
    const ok = await waitFor(page, (s) => { const i = document.querySelector(s); return !!i && i.complete && i.naturalWidth > 0; }, 10000, sel);
    const r = await page.evaluate((s) => { const i = document.querySelector(s); if (!i) return null; const b = i.getBoundingClientRect(); return { src: i.getAttribute('src').slice(0, 60), nat: `${i.naturalWidth}x${i.naturalHeight}`, w: Math.round(b.width), h: Math.round(b.height), top: b.top >= 0 && b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight }; }, sel);
    check(size, donde, ok && !!r && r.w > 20 && Math.abs(r.w - r.h) <= 2 && r.top && (!archivo || r.src.includes(archivo)), JSON.stringify(r));
  };

  // ---------- llega su mensaje: el aviso ----------
  check(size, 'llega el aviso de Cafiva Baby', await waitFor(page, () => /Cafiva Baby/.test(document.getElementById('toast').textContent), 60000));
  await shot('1-aviso');
  await waitFor(page, () => window.__gye.phone.threads.some((t) => t.who === 'baby' && t.offer), 20000);

  for (const where of ['pie', 'carro']) {
    if (where === 'carro') await page.evaluate(() => { const g = window.__gye, v = g.ownCar, P = g.player; v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; });
    await page.waitForTimeout(500);
    await page.evaluate(() => { const p = window.__gye.phone; p.view = 'list'; p.open(); });
    await waitFor(page, () => window.__gye.phone.isOpen, 5000);
    await page.evaluate(() => { const p = window.__gye.phone; if (p.view !== 'list') { p.view = 'list'; p.chat = null; p.paint(); } });
    await foto(`${where}: su foto en la lista`, '#phone [data-chat="baby"] .ph-av', 'foto-baby');
    await page.waitForTimeout(700);
    await shot(`2-lista-${where}`);
    if (tel) await page.tap('#phone [data-chat="baby"]'); else await page.click('#phone [data-chat="baby"]');
    await waitFor(page, () => window.__gye.phone.view === 'chat', 5000);
    await foto(`${where}: su foto en la cabecera del chat`, '#phone .ph-chat-head .ph-av', 'foto-baby');
    await page.waitForTimeout(700);
    await shot(`3-chat-${where}`);
    await page.evaluate(() => window.__gye.phone.close());
  }

  // ---------- los demás contactos, y «escribiendo…» la primera vez ----------
  await page.evaluate(() => {
    const p = window.__gye.phone;
    p.threads = [];
    for (const who of ['jj', 'aracely', 'kleber', 'karina', 'lalo']) { const th = p.thread(who); th.msgs.push({ text: 'Hola', t: '16:30' }); th.read = 1; }
    p.typing = 'baby'; p.view = 'list'; p.open(); p.view = 'list'; p.paint();
  });
  await foto('su foto en «escribiendo…»', '#phone .ph-ghost .ph-av', 'foto-baby');
  await foto('la de JJ, sin el marco', '#phone [data-chat="jj"] .ph-av', 'foto-jj');
  await foto('la de la Señora Chelita, sin el marco', '#phone [data-chat="aracely"] .ph-av', 'foto-chelita');
  await foto('la de Goyo, sin el marco', '#phone [data-chat="kleber"] .ph-av', 'foto-goyo');
  for (const who of ['karina', 'lalo']) await foto(`la de ${who}`, `#phone [data-chat="${who}"] .ph-av`);
  await page.waitForTimeout(700);
  await shot('4-contactos');
  await page.evaluate(() => { const p = window.__gye.phone; p.typing = null; p.close(); });

  // ---------- el círculo del historial ----------
  await page.evaluate(() => { const g = window.__gye, h = g.historial; for (const f of h.lista()) g.missions.done.add(f.m.id); h.open(); }); // con todo completado, para que salgan las fotos
  await waitFor(page, () => window.__gye.historial.isOpen, 5000);
  await page.waitForTimeout(700);
  const n = await page.evaluate(() => { const l = [...document.querySelectorAll('#hist .h-pic img')]; return { n: l.length, mal: l.filter((i) => !i.complete || !i.naturalWidth).length, baby: l.some((i) => (i.getAttribute('src') || '').includes('foto-baby')) }; });
  check(size, 'historial: las fotos cargan, y la de Cafiva Baby es la nueva', n.n > 0 && n.mal === 0 && n.baby, JSON.stringify(n));
  await shot('5-historial');

  check(size, 'sin errores de JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
