// El juego tal como queda publicado: sin marcas de prueba, conserva la partida y la vista de siempre, y la V funciona al manejar.
// Uso: BASE=… node pipeline/publicado-vista.mjs carpeta [tel]
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out = 'capturas', eq = 'pc'] = process.argv.slice(2), tel = eq === 'tel', base = process.env.BASE;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let mal = 0; const errores = [];
const check = (n, ok, x = '') => { if (!ok) mal++; console.log(`${ok ? 'ok   ' : 'FALLA'} [${eq}] ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); };
async function abre(guardado) {
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(300000);
  page.on('pageerror', (e) => errores.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text()); });
  await page.addInitScript((g) => { if (sessionStorage.getItem('puesto')) return; sessionStorage.setItem('puesto', '1'); for (const k in g) localStorage.setItem(k, g[k]); }, guardado);
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled);
  return { page, ctx, toca: (s) => (tel ? page.tap(s) : page.click(s)) };
}
const st = (page) => page.evaluate(() => { const g = window.__gye, p = g.player, c = g.camera, v = p.vehicle, q = v || p; const dx = c.position.x - q.pos.x, dz = c.position.z - q.pos.z; return { low: +g.lowView.toFixed(2), en: !!v, plata: g.wallet.money, alto: +(c.position.y - g.suelo.groundY(q.pos.x, q.pos.z)).toFixed(1), atras: v ? +(-(dx * Math.cos(v.heading) + dz * Math.sin(v.heading))).toFixed(1) : null, vel: v ? +(v.speed * 3.6).toFixed(0) : 0, pref: localStorage.getItem('gye-vista'), claves: Object.keys(localStorage) }; });
const espera = (page, f) => page.waitForFunction(f, null, { timeout: 240000, polling: 500 }).then(() => true, () => false);
const PARTIDA = JSON.stringify({ v: 1, savedAt: Date.now() - 6e5, money: 812.5, hour: 10, player: { x: 53, z: -565, heading: 0, inOwn: false }, progress: { jobs: 3, earned: 60, since: 1 }, extra: {} });
const vista = (page) => (tel ? page.tap('#btn-view') : page.keyboard.press('v'));

{ // quien ya juega con la vista de arriba
  const { page, ctx, toca } = await abre({ 'estado-de-excepcion.partida': PARTIDA });
  const h = await page.evaluate(() => ({ d: { ...document.documentElement.dataset }, t: document.title }));
  check('sin marcas de la página de prueba', !('partida' in h.d) && !('vista' in h.d) && !/prueba/i.test(h.t), h);
  await toca('#play'); await page.waitForTimeout(5000);
  let s = await st(page);
  check('conserva su partida y no crea otra', s.plata === 812.5 && !s.claves.some((k) => /partida\./.test(k)), s);
  check('empieza con la vista de arriba', s.low === 0 && s.alto > 12, s);
  await page.evaluate(() => { const g = window.__gye, c = g.ownCar, p = g.player; p.pos.x = c.pos.x + Math.sin(c.heading) * 2; p.pos.z = c.pos.z - Math.cos(c.heading) * 2; });
  await page.evaluate(() => window.__gye.player.toggleCar());
  await espera(page, () => !!window.__gye.player.vehicle); await page.waitForTimeout(6000);
  s = await st(page); check('al subirse sigue la vista de arriba', s.en && s.low === 0 && s.alto > 12, s);
  await page.screenshot({ path: `${out}/${eq}-1-arriba.jpg`, type: 'jpeg', quality: 80 });
  await vista(page);
  await espera(page, () => window.__gye.lowView > 0.99); await page.waitForTimeout(4000);
  s = await st(page); check('la V (o Vista) pone la cámara detrás del carro', s.en && s.low > 0.99 && s.atras > 4 && s.atras < 14 && s.alto < 7, s);
  if (!tel) { await page.keyboard.down('w'); await espera(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.speed > 5); s = await st(page); check('acelera con W y la cámara lo sigue', s.vel > 17 && s.atras > 4 && s.atras < 16, s); await page.keyboard.up('w'); }
  await page.screenshot({ path: `${out}/${eq}-2-detras.jpg`, type: 'jpeg', quality: 80 });
  await vista(page);
  await espera(page, () => window.__gye.lowView === 0); await page.waitForTimeout(3000);
  s = await st(page); check('y la vuelve a poner arriba', s.low === 0 && s.alto > 12 && s.pref === 'arriba', s);
  await ctx.close();
}
{ // quien a pie ya usaba la vista baja
  const { page, ctx, toca } = await abre({ 'estado-de-excepcion.partida': PARTIDA, 'gye-vista': 'baja' });
  await toca('#play'); await page.waitForTimeout(6000);
  const s = await st(page); check('quien usaba la vista baja a pie la conserva', s.low > 0.9 && s.plata === 812.5 && s.pref === 'baja', s);
  await ctx.close();
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4));
await browser.close();
console.log(mal ? `${mal} fallas` : 'Todo bien'); process.exit(mal ? 1 : 0);
