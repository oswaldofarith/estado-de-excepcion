// Prueba en Chromium sin pantalla de lo que se oye al probar un vehículo desde el panel (prueba.js, audio.js): con la radio del
// carro sonando en la partida se entra al panel y se prueba uno; ahí no suena ni sale la radio (tampoco con R o su botón), ni la
// calle, ni los carros que pasan; se oyen el motor y las llantas, también en un eléctrico; y al volver a la partida, la radio
// sigue como estaba. Mide el nivel de verdad en cada canal.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-prueba-sonido.mjs capturas [pc|tel|acostado]
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas', size = process.argv[3] || 'pc';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const T = { pc: { viewport: { width: 1440, height: 900 } }, tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, acostado: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true } };
let fails = 0;
const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${n} ${x}`); };
const tel = size !== 'pc', ctx = await browser.newContext(T[size]), page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
const shot = (n) => page.screenshot({ path: `${out}/${size}-oido-${n}.png`, timeout: 90000 }).catch(() => console.log('sin captura', n));
const toca = (sel) => (tel ? page.tap(sel) : page.click(sel));
const ready = () => page.waitForFunction(() => window.__gye && window.__gye.admin && window.__gye.player && !document.getElementById('play').disabled, null, { timeout: 240000 });
const ve = (id) => page.evaluate((i) => { const e = document.getElementById(i); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, id);
// nivel (RMS) de cada canal y de lo que sale al parlante, en total y de 200 Hz para arriba (lo que da el parlante de un teléfono)
const oye = () => page.evaluate(async () => {
  const S = window.__gye.sound, c = S.ctx, R = {}, N = { radio: S.radioBus, calle: S.ambOut, sale: S.out }, A = {};
  for (const k in N) { A[k] = c.createAnalyser(); A[k].fftSize = 8192; A[k].smoothingTimeConstant = 0; N[k].connect(A[k]); R[k] = 0; }
  const b = new Float32Array(8192), f = new Float32Array(4096); let alt = 0, tot = 0; const n = 8;
  for (let i = 0; i < n; i++) {
    await new Promise((r) => setTimeout(r, 200));
    for (const k in A) { A[k].getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; R[k] += s / b.length; }
    A.sale.getFloatFrequencyData(f); f.forEach((d, k) => { const p = 10 ** (d / 10); tot += p; if (k * c.sampleRate / 8192 > 200) alt += p; });
  }
  for (const k in A) { N[k].disconnect(A[k]); R[k] = Math.sqrt(R[k] / n); }
  return { ...R, agudo: R.sale * Math.sqrt(alt / (tot || 1)), estado: c.state };
});
const di = (o) => `radio ${o.radio.toFixed(4)}, calle ${o.calle.toFixed(4)}, sale ${o.sale.toFixed(4)}, sobre 200 Hz ${o.agudo.toFixed(4)}, ${o.estado}`;
// el vehículo que se maneja, como si fuera a esa velocidad y pisando así (sin pantalla el juego va muy lento para correr de verdad)
const finge = (kmh, pisa) => page.evaluate(([k, p]) => {
  const S = window.__gye.sound; S.__up ||= S.update.bind(S); S.__doble ||= new WeakMap(); // un solo doble por vehículo: si cambia, suenan la puerta y el arranque
  const doble = (v) => { let d = S.__doble.get(v); if (!d) S.__doble.set(v, (d = { t: v.t, type: v.type, fis: v.fis, damage: 0, impact: 0, slip: 0 })); d.absSpeed = k / 3.6; d.throttle = p; return d; };
  S.update = k === null ? S.__up : (dt, e) => S.__up(dt, e.vehicle ? { ...e, vehicle: doble(e.vehicle) } : e);
}, [kmh, pisa]);
const alVolante = () => page.evaluate(() => { const g = window.__gye, v = g.ownCar; v.driver = 'player'; g.player.vehicle = v; g.player.mesh.visible = false; v.radio = 2; });
const escoge = async (re) => { const n = await page.evaluate((r) => { const a = window.__gye.admin, it = a.items.find((i) => i.tab === 'car' && new RegExp(r, 'i').test(i.name)); a.show(it); a.paintList(true); a.verOpts(true); return it.name; }, re); await page.waitForTimeout(900); return n; };
try {
  await page.goto(base + '?hora=11', { waitUntil: 'domcontentloaded' });
  await ready(); await toca('#play'); await page.waitForTimeout(3000);
  await alVolante(); await page.waitForTimeout(6000);
  let q = await oye(); check('en la partida, la radio del carro suena', q.radio > 0.005 && await page.evaluate(() => window.__gye.radio.idx === 2), di(q));
  check('y se oye la calle', q.calle > 0, di(q));
  check('su botón está en pantalla', await ve('btn-radio') && (tel || await ve('radio')));
  const volAntes = await page.evaluate(() => JSON.stringify([localStorage.getItem('gye-radio'), localStorage.getItem('gye-volumen'), localStorage.getItem('gye-sound')]));
  await page.evaluate(() => window.__gye.admin.open()); await page.waitForTimeout(2500);
  for (const [re, kmh, min, ralenti] of [['hilux', 60, 0.02, true], ['deepal', 60, 0.015, false], ['f-600|f600', 50, 0.02, true]]) {
    const nombre = await escoge(re);
    await toca('#admin [data-probar]'); await page.waitForTimeout(400);
    await toca('#probar [data-lugar="samborondon"]'); await toca('#probar [data-gente="1"]');
    await toca('#probar [data-si]');
    await page.waitForFunction(() => { const g = window.__gye; return document.getElementById('travel').classList.contains('hidden') && !g.admin.isOpen && g.player.vehicle && g.prueba.v === g.player.vehicle; }, null, { timeout: 90000 });
    await finge(0, 0); await page.waitForTimeout(7000); // que terminen la puerta y el arranque
    q = await oye(); check(`${nombre}: sin radio ni calle`, q.radio === 0 && q.calle === 0, di(q));
    check(`${nombre}: ${ralenti ? 'parado se oye el motor' : 'parado calla'}`, ralenti ? q.agudo > 0.006 : q.sale < 0.004, di(q));
    check(`${nombre}: la radio no sale en pantalla`, !await ve('radio') && !await ve('btn-radio') && !/emisora/i.test(await page.evaluate(() => document.getElementById('keys').textContent)));
    if (re === 'hilux') {
      await shot('1-sin-radio');
      if (!tel) { await page.keyboard.press('KeyR'); await page.keyboard.press('KeyQ'); }
      await page.evaluate(() => { document.getElementById('btn-radio').click(); document.getElementById('radio').click(); }); await page.waitForTimeout(2500);
      q = await oye(); check('ni la R ni su botón la prenden', q.radio === 0 && await page.evaluate(() => !window.__gye.radio.on && window.__gye.radio.idx === -1 && !/radio|📻/i.test(document.getElementById('hint').textContent + document.getElementById('toast').textContent)), di(q));
    }
    await finge(kmh, 0); await page.waitForTimeout(3000);
    q = await oye(); check(`${nombre}: a ${kmh} km/h sin pisar se oye rodar`, q.agudo > min && q.radio === 0 && q.calle === 0, di(q));
    const rueda = q;
    await finge(kmh, 1); await page.waitForTimeout(2500);
    q = await oye(); check(`${nombre}: y pisando, también el motor`, q.sale > rueda.sale * 1.02 && q.sale < 0.5, di(q));
    await finge(110, 0.5); await page.waitForTimeout(2500); q = await oye(); console.log(`     [${size}] ${nombre} a 110 km/h: ${di(q)}`);
    await finge(null); await toca('#prueba-bar [data-n="3"]'); await page.waitForTimeout(2000);
  }
  check('los gustos guardados no cambian', volAntes === await page.evaluate(() => JSON.stringify([localStorage.getItem('gye-radio'), localStorage.getItem('gye-volumen'), localStorage.getItem('gye-sound')])), volAntes);
  await page.evaluate(() => { window.__antes = true; window.__gye.admin.close(); });
  await page.waitForFunction(() => !window.__antes, null, { timeout: 30000 });
  await ready(); await toca('#play'); await page.waitForTimeout(3000); await alVolante(); await page.waitForTimeout(6000);
  q = await oye(); check('de vuelta en la partida, la radio y la calle como antes', q.radio > 0.005 && q.calle > 0 && await ve('btn-radio'), di(q));
  await shot('2-de-vuelta');
  check('ningún error en la página', !errors.length, errors.slice(0, 4).join(' / '));
} catch (e) { check('la prueba terminó', false, String(e).slice(0, 400)); }
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
