// Prueba en Chromium sin pantalla del motor y el pito en el panel de administración (motor.js), oyendo de verdad lo que sale:
// antes del primer toque no suena nada; con él suena el motor parado; ↑ o «Acelerar» lo aceleran y al soltar vuelve; el pito;
// silencio; ← y → recorren la lista; y se corta al cambiar de pestaña, al preguntar dónde probar y al cerrar.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-motor.mjs capturas [pc|tel|acostado]
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas', size = process.argv[3] || 'pc';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const T = { pc: { viewport: { width: 1440, height: 900 } }, tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, acostado: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true } };
let fails = 0;
const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${n} ${x}`); };
const tel = size !== 'pc', ctx = await browser.newContext(T[size]), page = await ctx.newPage(), errors = [];
// como en un navegador de verdad: el sonido no arranca hasta que hay un clic, un dedo que se levanta o una tecla (aquí los
// evaluate de la prueba cuentan como toque y no dejarían ver ese caso)
await page.addInitScript(() => {
  let tocado = false; const De = window.AudioContext;
  for (const ev of ['mousedown', 'touchend', 'keydown']) window.addEventListener(ev, (e) => { if (e.isTrusted) tocado = true; }, true);
  window.AudioContext = class extends De { constructor(...a) { super(...a); if (!tocado) super.suspend(); } resume() { return tocado ? super.resume() : Promise.resolve(); } };
});
page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
const shot = (n) => page.screenshot({ path: `${out}/${size}-motor-${n}.png`, timeout: 90000 }).catch(() => console.log('sin captura', n));
const cdp = tel ? await ctx.newCDPSession(page) : null;
const punto = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const aprieta = async (k) => { const p = await punto(`#admin [data-motor="${k}"]`); if (tel) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); else { await page.mouse.move(p.x, p.y); await page.mouse.down(); } };
const suelta = async () => { if (tel) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); };
const toca = (sel) => (tel ? page.tap(sel) : page.click(sel));
// lo que sale por el parlante: nivel (RMS) y dónde está el grueso del sonido, en medio segundo
const oye = () => page.evaluate(async () => {
  const m = window.__gye.admin.motor, a = m.a;
  if (!a || !a.ctx) return { nivel: 0, hz: 0, estado: 'sin' };
  const an = a.ctx.createAnalyser(); an.fftSize = 8192; an.smoothingTimeConstant = 0; a.out.connect(an);
  const b = new Float32Array(an.fftSize), f = new Float32Array(an.frequencyBinCount); let s = 0, n = 0, num = 0, den = 0, alt = 0;
  for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 180)); an.getFloatTimeDomainData(b); for (const v of b) { s += v * v; n++; } an.getFloatFrequencyData(f); f.forEach((d, k) => { const p = 10 ** (d / 10); const h = k * a.ctx.sampleRate / an.fftSize; num += p * h; den += p; if (h > 200) alt += p; }); }
  a.out.disconnect(an);
  return { nivel: Math.sqrt(s / n), agudo: Math.sqrt(s / n * alt / (den || 1)), hz: num / (den || 1), aguja: a.aguja || 0, estado: a.ctx.state, juego: (window.__gye.sound.ctx || {}).state };
});
const di = (o) => `nivel ${o.nivel.toFixed(4)}, ${o.hz.toFixed(0)} Hz, sobre 200 Hz ${(o.agudo || 0).toFixed(4)}, ${o.estado}`;
const cur = () => page.evaluate(() => window.__gye.admin.cur.id);
const escoge = async (re, malo = 'x^') => { const id = await page.evaluate(([r, n]) => { const a = window.__gye.admin, it = a.items.find((i) => i.tab === 'car' && new RegExp(r, 'i').test(i.name) && !new RegExp(n, 'i').test(i.name)); a.show(it); a.paintList(true); return it.id; }, [re, malo]); await page.waitForTimeout(1200); return id; };
try {
  await page.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__gye && window.__gye.admin && window.__gye.admin.isOpen, null, { timeout: 240000 });
  await page.waitForTimeout(3000);
  await escoge('hilux');
  let q = await oye(); check('antes del primer toque el navegador no deja sonar', q.nivel === 0, di(q));
  check('y se ve apagado', await page.evaluate(() => document.querySelector('#admin [data-motor="son"]').textContent === '🔇'));
  await toca('#admin [data-motor="son"]'); await page.waitForTimeout(1200);
  const ral = await oye(); check('con el primer toque, el motor parado', ral.nivel > 0.003, di(ral));
  check('y se ve encendido', await page.evaluate(() => document.querySelector('#admin [data-motor="son"]').textContent === '🔊'));
  const c = await page.evaluate(() => { const V = document.querySelector('#admin .adm-view').getBoundingClientRect(), B = [...document.querySelectorAll('#admin .adm-motor button')].map((e) => e.getBoundingClientRect()), O = [...document.querySelectorAll('#admin .adm-tools button, #admin .adm-help, #admin .adm-chip')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect()).filter((r) => r.width);
    return { dentro: B.every((r) => r.left >= V.left && r.top >= V.top && r.right <= V.right && r.bottom <= V.bottom), choca: B.some((r) => O.some((o) => r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom)), n: B.length }; });
  check('los tres botones se ven enteros y no tapan otros', c.n === 3 && c.dentro && !c.choca, JSON.stringify(c));
  await shot('1-parado');
  await aprieta('gas'); await page.waitForTimeout(1800);
  let ace = await oye(); await shot('2-acelerando');
  // (con el motor grabado el grueso del sonido no siempre sube: el diésel golpetea en ralentí; lo que sube son las vueltas y el nivel)
  check('«Acelerar» sube el motor', ace.nivel > ral.nivel * 1.4 && ace.aguja > ral.aguja + 0.2, `${di(ral)}, aguja ${ral.aguja.toFixed(2)} → ${di(ace)}, aguja ${ace.aguja.toFixed(2)}`);
  check('sin moverse del vehículo ni abrir nada', /hilux/i.test(await cur()));
  await suelta(); await page.waitForTimeout(3500);
  q = await oye(); check('al soltar vuelve a ralentí', q.nivel < ral.nivel * 1.5 && q.nivel > ral.nivel * 0.5, di(q));
  await aprieta('pito'); await page.waitForTimeout(500);
  q = await oye(); check('el pito suena', q.nivel > ral.nivel * 2 && q.hz > 350, di(q));
  await suelta(); await page.waitForTimeout(700);
  q = await oye(); check('y se calla al soltar', q.nivel < ral.nivel * 1.5, di(q));
  if (!tel) {
    const id0 = await cur();
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1800);
    ace = await oye(); check('la flecha arriba acelera y no cambia de vehículo', ace.nivel > ral.nivel * 1.4 && await cur() === id0, di(ace));
    await page.keyboard.up('ArrowUp');
    await page.keyboard.down('KeyH'); await page.waitForTimeout(400); q = await oye(); await page.keyboard.up('KeyH'); check('la H es el pito', q.hz > 350, di(q));
    await page.keyboard.press('ArrowDown'); check('la flecha abajo no hace nada', await cur() === id0);
    await page.keyboard.press('ArrowRight'); const id1 = await cur(); await page.keyboard.press('ArrowLeft');
    check('→ y ← recorren la lista', id1 !== id0 && await cur() === id0, id1);
    await page.keyboard.press('Digit2'); await page.waitForTimeout(500); const p0 = await cur(); await page.keyboard.press('ArrowDown'); check('en Personas, ↑ y ↓ siguen escogiendo', await cur() !== p0);
    await page.keyboard.press('Digit1'); await page.waitForTimeout(500);
  }
  await escoge('f-600|f600'); q = await oye(); check('la F-600 suena a camión', q.nivel > 0.003, di(q));
  await escoge('escarabajo'); q = await oye(); check('el Escarabajo suena', q.nivel > 0.003, di(q));
  await escoge('deepal'); await page.waitForTimeout(1000); q = await oye(); check('el eléctrico, parado, calla', q.nivel < 0.002, di(q));
  await shot('3-electrico');
  check('dice que parado no suena, sin tapar el nombre', await page.evaluate(() => { const s = document.querySelector('#admin .adm-motor span').getBoundingClientRect(), n = document.querySelector('#admin .adm-chip').getBoundingClientRect(); return s.width > 0 && !(n.width && n.right > s.left && n.top < s.bottom && s.top < n.bottom); }));
  await aprieta('gas'); await page.waitForTimeout(2500); q = await oye(); check('y zumba al acelerar', q.nivel > 0.002, di(q)); await suelta();
  if (size === 'tel') { await page.tap('#admin [data-ver="lista"]'); await page.waitForTimeout(800); await shot('4-lista'); await page.tap('#admin [data-ver="opts"]'); }
  await escoge('hilux'); await page.waitForTimeout(500);
  await toca('#admin [data-motor="son"]'); await page.waitForTimeout(500);
  q = await oye(); check('el botón de silencio calla', q.nivel < 0.0005, di(q));
  check('sin tocar el sonido del juego', await page.evaluate(() => !window.__gye.sound.muted && localStorage.getItem('gye-sound') !== 'off'));
  await toca('#admin [data-motor="son"]'); await page.waitForTimeout(700); q = await oye(); check('y vuelve', q.nivel > 0.003, di(q));
  await toca('#admin [data-probar]'); await page.waitForTimeout(1200); q = await oye(); check('al preguntar dónde probar, silencio', q.nivel < 0.0005, di(q));
  await toca('#probar [data-no]'); await page.waitForTimeout(1200); q = await oye(); check('al cancelar, suena otra vez', q.nivel > 0.003, di(q));
  await page.evaluate(() => window.__gye.admin.setTab('ped')); await page.waitForTimeout(900); q = await oye(); check('en otra pestaña, silencio', q.nivel < 0.0005 && await page.evaluate(() => !document.querySelector('#admin .adm-motor').getClientRects().length), di(q));
  await page.evaluate(() => window.__gye.admin.setTab('car')); await page.waitForTimeout(900);
  await page.evaluate(() => window.__gye.admin.close()); await page.waitForTimeout(500);
  check('al cerrar el panel, nada', await page.evaluate(() => !window.__gye.admin.motor.a));
  check('ningún error en la página', !errors.length, errors.slice(0, 4).join(' / '));
} catch (e) { check('la prueba terminó', false, String(e).slice(0, 400)); }
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
