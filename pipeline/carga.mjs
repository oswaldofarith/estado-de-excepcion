// ¿El juego arranca siempre? Lo abre N veces y, si no llega al botón de jugar en 90 s, dice qué pedido falta, qué error
// hubo y en qué estaba. Uso: BASE=… N=8 node pipeline/carga.mjs
import { chromium } from 'playwright';
const bases = (process.env.BASE || 'http://localhost:4173/').split(','), N = +(process.env.N || 8), LIM = 90000;
let mal = 0; const ts = [], por = bases.map(() => []);
for (let k = 0; k < N; k++) {
  const v = k % bases.length, base = bases[v], noche = (k / bases.length | 0) % 2, browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage();
  await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
  const ev = [], faltan = new Map(), t0 = Date.now(), di = (s) => ev.push(`${((Date.now() - t0) / 1000).toFixed(1)} ${s}`);
  page.on('request', (r) => faltan.set(r, Date.now())); page.on('requestfinished', (r) => faltan.delete(r));
  page.on('requestfailed', (r) => { faltan.delete(r); di(`pedido fallido ${r.url().split('/').slice(-2).join('/')} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 400) di(`respuesta ${r.status()} ${r.url().split('/').slice(-2).join('/')}`); });
  page.on('pageerror', (e) => di('error ' + String(e.stack || e).slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error') di('consola ' + m.text().slice(0, 300)); });
  page.on('crash', () => di('SE CAYÓ LA PESTAÑA'));
  const cdp = await ctx.newCDPSession(page); await cdp.send('Debugger.enable');
  const pila = () => new Promise((si) => { const f = setTimeout(() => si('(no contesta)'), 8000); cdp.once('Debugger.paused', async (e) => { clearTimeout(f); await cdp.send('Debugger.resume').catch(() => {}); si(e.callFrames.slice(0, 10).map((c) => `${c.functionName || '?'}:${c.location.lineNumber + 1}:${c.location.columnNumber}`).join(' < ')); }); cdp.send('Debugger.pause').catch(() => {}); });
  let ok = false;
  try {
    await page.goto(`${base}?en=-105.6,111.5&hora=${noche ? 21 : 13}&lluvia=${noche ? 'si' : 'mojado'}&cielo=nublado&calidad=alta`, { waitUntil: 'commit', timeout: LIM });
    await page.waitForFunction(() => { const b = document.getElementById('play'); return !!(window.__gye && window.__gye.manejo && b && !b.disabled); }, null, { timeout: LIM, polling: 250 }); ok = true;
  } catch (e) { di(String(e).split('\n')[0]); }
  const s = (Date.now() - t0) / 1000; ts.push(s); por[v].push(s);
  if (!ok) {
    mal++; console.log(`FALLA carga ${k + 1}: no arrancó en ${s.toFixed(0)} s`);
    const txt = await Promise.race([page.evaluate(() => document.getElementById('loading')?.textContent), new Promise((q) => setTimeout(() => q('(la página no contesta)'), 8000))]).catch((e) => String(e));
    console.log('     texto:', txt); for (const [r, t] of faltan) console.log(`     pendiente hace ${((Date.now() - t) / 1000).toFixed(0)} s: ${r.url()}`);
    for (let i = 0; i < 2; i++) console.log('     pila:', await pila());
  } else console.log(`ok   carga ${k + 1} en ${s.toFixed(1)} s`);
  if (!ok || ev.length) for (const e of ev.slice(0, 12)) console.log('     ·', e);
  await Promise.race([browser.close(), new Promise((q) => setTimeout(q, 10000))]);
}
console.log(`${mal ? 'FALLA' : 'ok  '} arrancó ${N - mal} de ${N}; mediana ${ts.sort((a, b) => a - b)[N >> 1].toFixed(1)} s, peor ${ts.at(-1).toFixed(1)} s`);
por.forEach((a, i) => { a.sort((x, y) => x - y); console.log(`arrancó-par ${bases[i]} mediana ${a[a.length >> 1].toFixed(2)} s, de ${a[0].toFixed(2)} a ${a.at(-1).toFixed(2)}`); });
process.exit(mal ? 1 : 0);
