// Prueba en Chromium sin pantalla de «Cómo se maneja» en el panel de administración (fichas.js y admin.js): cada vehículo
// tiene sus parámetros con el dato real al lado, lo que se cambia se siente en «Probar», queda guardado, no toca a los demás
// y se puede restablecer uno o todos.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-fichas.mjs capturas [pc|tel|acostado]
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
page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
const shot = (n) => page.screenshot({ path: `${out}/${size}-fichas-${n}.png`, timeout: 90000 }).catch(() => console.log('sin captura', n));
const toca = (sel) => (tel ? page.tap(sel) : page.click(sel));
const abre = async () => { await page.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__gye && window.__gye.admin && window.__gye.admin.isOpen, null, { timeout: 240000 }); await page.waitForTimeout(3000); };
const escoge = (id) => page.evaluate((i) => { const a = window.__gye.admin, it = a.items.find((q) => q.tab === 'car' && q.id === i); a.show(it); const v = document.querySelector('#admin [data-ver="opts"]'); if (v && getComputedStyle(v).display !== 'none') v.click(); }, id);
const guarda = () => page.evaluate(() => (JSON.parse(localStorage.getItem('gye-admin') || '{}').manejo) || {});
const M = '#admin .adm-edit.man';
const baja = (sel) => page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel);
const pon = async (k, v) => { // como quien arrastra la barra: cambia el número y se guarda al soltar
  await baja(`${M} [data-mk="${k}"]`);
  await page.evaluate(([s, n]) => { const e = document.querySelector(s); e.value = n; if (e.tagName === 'INPUT') e.dispatchEvent(new Event('input', { bubbles: true })); }, [`${M} [data-mk="${k}"]`, String(v)]);
  const txt = await page.evaluate((s) => { const o = document.querySelector(s).closest('.mq').querySelector('output'); return o ? o.textContent : ''; }, `${M} [data-mk="${k}"]`);
  await page.evaluate((s) => document.querySelector(s).dispatchEvent(new Event('change', { bubbles: true })), `${M} [data-mk="${k}"]`);
  return txt;
};
try {
  await abre();
  // ---------- todos ----------
  const L = await page.evaluate(() => { const a = window.__gye.admin; return a.items.filter((i) => i.tab === 'car').map((it) => { a.show(it); const E = document.querySelector('#admin .adm-edit.man'); return { id: it.id, n: it.name, filas: E ? E.querySelectorAll('.mq').length : 0, real: E ? E.querySelectorAll('.mq small').length && /Real: /.test(E.textContent) : false, ficha: E ? /ficha real/.test(E.textContent) : false, malo: E ? /NaN|undefined|null|Infinity/.test(E.textContent) : true }; }); });
  const mal = L.filter((q) => q.filas !== 13 || !q.real || !q.ficha || q.malo);
  check(`los ${L.length} vehículos del panel tienen sus 13 parámetros y su dato real`, L.length > 80 && !mal.length, mal.map((q) => q.id).join(' '));
  // ---------- se ve bien ----------
  const id = L.find((q) => /hilux/i.test(q.n) && !/pl[aá]tano|carga/i.test(q.n)).id, otro = L.find((q) => /soluto/i.test(q.n)).id;
  await escoge(id); await page.waitForTimeout(800); await baja(M); await page.waitForTimeout(400); await shot('1-hilux');
  const v = await page.evaluate((s) => { const E = document.querySelector(s), r = E.getBoundingClientRect(), W = innerWidth; const fuera = [...E.querySelectorAll('label,input,select,output,small,button,summary')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.right > Math.min(W, r.right) + 1 || q.left < r.left - 1); }).length;
    const barras = [...E.querySelectorAll('input[type=range]')].map((e) => e.getBoundingClientRect()); return { ancho: Math.round(r.width), fuera, barra: Math.round(Math.min(...barras.map((b) => b.width))), alto: Math.round(Math.min(...barras.map((b) => b.height))) }; }, M);
  check('nada se sale de su sitio y las barras se pueden arrastrar', v.fuera === 0 && v.barra >= 90 && v.alto >= (tel ? 20 : 12), JSON.stringify(v));
  await baja(`${M} [data-mk="trac"]`); await page.waitForTimeout(300); await shot('2-hilux-abajo');
  // ---------- cambiar ----------
  const txt = await pon('vmax', 30); check('el número cambia mientras se arrastra', txt === '30 km/h', txt);
  await pon('trac', 'D');
  let g = await guarda(); const c = Object.keys(g)[0];
  check('queda guardado, solo en ese vehículo', Object.keys(g).length === 1 && g[c].vmax === 30 && g[c].trac === 'D', JSON.stringify(g));
  const marca = await page.evaluate((s) => [...document.querySelectorAll(s + ' .mq.otro')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()), M);
  check('dice cuál cambió y cuánto era de fábrica', marca.length === 2 && /de fábrica: 134 km\/h/.test(marca[0]), marca.join(' | '));
  await baja(M); await page.waitForTimeout(300); await shot('3-cambiado');
  // ---------- se siente ----------
  const prueba = async (nom) => {
    await baja('#admin [data-probar]'); await toca('#admin [data-probar]'); await page.waitForTimeout(500);
    await toca('#probar [data-lugar="narcisa"]'); await toca('#probar [data-gente="0"]'); await toca('#probar [data-si]');
    await page.waitForFunction(() => { const q = window.__gye; return document.getElementById('travel').classList.contains('hidden') && !q.admin.isOpen && q.player.vehicle && q.prueba.v === q.player.vehicle; }, null, { timeout: 90000 });
    await page.waitForTimeout(1500);
    await page.keyboard.down('KeyW');
    const r = await page.evaluate(async () => { let m = 0; const t0 = performance.now(); while (performance.now() - t0 < 25000) { await new Promise((k) => setTimeout(k, 200)); const p = window.__gye.player.vehicle; m = Math.max(m, p.absSpeed * 3.6); if (m > 60) break; } return m; });
    await shot(nom); await page.keyboard.up('KeyW');
    return r;
  };
  const lento = await prueba('4-prueba-a-30'); check('en «Probar» no pasa de los 30 km/h que se le puso', lento > 20 && lento < 33, lento.toFixed(1));
  // ---------- sigue ahí al volver, y se restablece ----------
  await abre(); g = await guarda(); check('al volver a entrar sigue cambiado', g[c] && g[c].vmax === 30);
  await escoge(otro); check('otro vehículo sigue de fábrica', await page.evaluate((s) => !document.querySelector(s + ' .mq.otro') && document.querySelector(s + ' [data-manreset=""]').hidden, M));
  await escoge(id); await page.waitForTimeout(400);
  await baja(`${M} [data-manreset="trac"]`); await toca(`${M} [data-manreset="trac"]`); g = await guarda();
  check('se restablece uno solo', g[c] && g[c].vmax === 30 && !('trac' in g[c]), JSON.stringify(g));
  await baja(`${M} [data-manreset=""]`); await toca(`${M} [data-manreset=""]`); g = await guarda();
  check('y todos a la vez', !Object.keys(g).length && await page.evaluate((s) => !document.querySelector(s + ' .mq.otro') && document.querySelector(s + ' [data-mk="vmax"]').value === '134', M), JSON.stringify(g));
  await page.waitForTimeout(300); await shot('5-restablecido');
  const normal = await prueba('6-prueba-normal'); check('y vuelve a correr como siempre', normal > 45, normal.toFixed(1));
  await abre(); await escoge(L.find((q) => /chiva/i.test(q.n)).id); await page.waitForTimeout(800); await baja(M); await page.waitForTimeout(300); await shot('7-chiva');
  check('sin errores', !errors.length, errors.join(' | '));
} catch (e) { fails++; console.log('FALLA', String(e).slice(0, 600)); await shot('error'); }
await browser.close();
console.log(fails ? `${fails} FALLAS` : 'todo bien');
process.exit(fails ? 1 : 0);
