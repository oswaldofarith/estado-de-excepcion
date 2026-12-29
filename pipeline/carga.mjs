// ¿La página carga siempre? Abre el juego varias veces y, si «jugar» no se habilita, dice qué quedó pendiente. Uso: node pipeline/carga.mjs <veces> <suerte|0>
import { chromium } from 'playwright';
const veces = +process.argv[2], suerte = +process.argv[3], base = process.env.BASE; let mal = 0;
for (let i = 1; i <= veces; i++) {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(), pend = new Map(), notas = [], t0 = Date.now(), s = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  p.on('request', (r) => pend.set(r, s())); p.on('requestfinished', (r) => pend.delete(r));
  p.on('requestfailed', (r) => { pend.delete(r); notas.push(`${s()} falló ${r.url().slice(-60)} ${r.failure()?.errorText}`); });
  p.on('response', (r) => { if (r.status() >= 400) notas.push(`${s()} ${r.status()} ${r.url().slice(-60)}`); });
  p.on('pageerror', (e) => notas.push(`${s()} error ${String(e.stack).slice(0, 300)}`)); p.on('console', (m) => { if (m.type() !== 'log') notas.push(`${s()} ${m.type()} ${m.text().slice(0, 200)}`); });
  p.on('crash', () => notas.push(s() + ' se cayó la pestaña'));
  if (suerte) await p.addInitScript((n) => { let s = 20261229 + n * 7919; Math.random = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }, suerte);
  let ok = true;
  try { await p.goto(`${base}?hora=11&en=-7223,-17079`, { waitUntil: 'load', timeout: 100000 }); await p.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 100000 }); } catch (e) { ok = false; notas.push(String(e.message).split('\n')[0]); }
  if (!ok) { mal++; notas.push('botón: ' + await Promise.race([p.evaluate(() => document.getElementById('play')?.textContent + ' | ' + document.body.innerText.slice(0, 200).replace(/\n/g, ' / ')).catch(String), new Promise((r) => setTimeout(() => r('la página no contesta'), 8000))])); }
  console.log(`CARGA ${i} ${ok ? 'ok' : 'FALLA'} ${s()} pendientes ${pend.size}`); if (!ok) for (const [r, t] of pend) console.log('CARGA   pendiente desde', t, r.url().slice(-80));
  for (const n of notas.slice(0, ok ? 4 : 25)) console.log('CARGA   ', n);
  await b.close();
}
console.log(`CARGA total: ${veces - mal} de ${veces}`); process.exit(mal ? 1 : 0);
