// Los vehículos hechos con Tripo en el panel de administración (src/admin.js, src/tripo.js), en Chromium sin pantalla.
// PARTE: pc (1440×900), tel (390×844, táctil). Uno por uno, tocando su fila: se ve su modelo entero con su dibujo, su
// nombre y, si es de la calle, sus colores; el buscador y el botón «hechos con Tripo» los encuentran; con «Carros reales
// de cerca» apagada también salen enteros; al ir y volver varias veces no se pierde nada, y el juego sigue bien al cerrar.
// PARTE: antes-pc, antes-tel: solo anota y captura qué sale hoy en el juego publicado (BASE), sin exigir nada.
// Uso (con el juego servido en http://localhost:4173/): PARTE=pc node pipeline/shots-panel.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';
import { TRIPO } from '../src/tripo.js';

const out = process.argv[2] || 'capturas', parte = process.env.PARTE || 'pc', antes = parte.startsWith('antes'), phone = parte.endsWith('tel');
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const FICHAS = [...new Set(Object.entries(TRIPO).filter(([id]) => fs.existsSync(`public/carros3d/${id}.json`)).flatMap(([, f]) => f))]; // (el tráiler viene en dos archivos)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage(), errores = [];
page.on('pageerror', (e) => errores.push(String(e).split('\n')[0]));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|404/.test(m.text())) errores.push(m.text().slice(0, 200)); });
const espera = async (fn, arg, ms = 60000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const foto = async (n) => { try { await page.screenshot({ path: `${out}/${phone ? 'tel' : 'pc'}-${n}.png`, timeout: 90000 }); } catch (e) { console.log('sin captura', n, String(e).split('\n')[0]); } };
const toca = (s) => (phone ? page.tap(s) : page.click(s));
const abre = async (q = '') => {
  await page.goto(base + '?admin&hora=11' + q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  return espera(() => !document.getElementById('admin').classList.contains('hidden'), null, 15000);
};
// en el celular de pie la lista y las opciones del escogido se turnan debajo del modelo
const aLista = async () => { if (phone && await page.evaluate(() => { const l = document.querySelector('#admin [data-ver="lista"]'); return !!l && !l.classList.contains('on'); })) { await page.tap('#admin [data-ver="lista"]'); await page.waitForTimeout(150); } };
const fila = async (id) => {
  await aLista();
  const s = `#admin [data-id="${id}"]`;
  if (!(await page.evaluate((q) => { const el = document.querySelector(q); if (el) el.scrollIntoView({ block: 'center' }); return !!el; }, s))) return false;
  await toca(s + ' .txt');
  return espera((i) => window.__gye.admin.cur.id === i, id, 5000);
};
// el modelo que se está viendo: cuántos triángulos tienen las mallas con dibujo y cuánto mide
const mide = () => page.evaluate(() => {
  const a = window.__gye.admin; let tri = 0, conDibujo = 0, ruedas = 0;
  a.model.updateMatrixWorld(true);
  a.model.traverse((o) => { if (!o.isMesh || !o.visible) return; const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; tri += n; if (o.material.map && o.material.map.image) conDibujo += n; if (o.userData.front !== undefined) ruedas++; });
  const b = a.boxOf(a.model), l = document.querySelector('#admin .adm-loading');
  return { tri: Math.round(tri), conDibujo: Math.round(conDibujo), largo: +Math.max(b.max.x - b.min.x, b.max.z - b.min.z).toFixed(2), alto: +(b.max.y - b.min.y).toFixed(2), piso: +b.min.y.toFixed(2), cargando: !l.classList.contains('hidden'), nombre: document.querySelector('#admin .adm-opts .cab b, #admin .adm-info .nm b').textContent };
});
const entero = () => espera(() => { const a = window.__gye.admin; let n = 0; if (a.model) a.model.traverse((o) => { if (o.isMesh && o.material.map && o.material.map.image) n += (o.geometry.index ? o.geometry.index.count : 0) / 3; }); return n > 3500 && document.querySelector('#admin .adm-loading').classList.contains('hidden'); }, null, 45000);

check('el panel se abre', await abre());
await page.waitForTimeout(1500);
await foto('01-abre');
const lista = await page.evaluate(() => window.__gye.admin.items.filter((q) => q.tab === 'car').map((q) => [q.group, q.name, q.id]));
if (antes) {
  for (const [g, n, id] of lista) console.log(`${g} | ${n} | ${id}`);
  console.log('NO ESTÁN: ' + FICHAS.filter((f) => !lista.some((q) => q[2] === f)).join(', '));
  for (const f of FICHAS) if (await fila(f)) { const ok = await entero(); console.log(f, ok ? 'entero' : 'SENCILLO', JSON.stringify(await mide())); await foto('antes-' + f.replace(/\W+/g, '-')); }
  await browser.close();
  process.exit(0);
}

// ---------- el botón y la lista ----------
await toca('#admin [data-tripo]');
await page.waitForTimeout(400);
const vistas = await page.evaluate(() => [...document.querySelectorAll('#admin .adm-row[data-id]')].map((q) => q.dataset.id));
check('el botón deja solo los hechos con Tripo', vistas.length === FICHAS.length && FICHAS.every((f) => vistas.includes(f)), vistas.join(', '));
await foto('02-hechos-con-tripo');

// ---------- cada uno ----------
const LARGO = { 'car:m_haval_h6': 4.65, 'car:m_great_wall_ora_5': 4.47, 'car:m_deepal_s05': 4.62, 'veh:metro': 14.57, 'veh:bus_urbano': 13, 'veh:metro2_T4': 13, 'veh:basura': 10 };
let k = 3;
for (const f of FICHAS) {
  if (!(await fila(f))) { check(f + ' se puede escoger', false); continue; }
  const ok = await entero(), m = await mide();
  check(`${m.nombre}: se ve su modelo entero`, ok && !m.cargando, JSON.stringify(m));
  if (LARGO[f]) check(`${m.nombre}: mide lo suyo y está en el piso`, Math.abs(m.largo - LARGO[f]) < 0.7 && Math.abs(m.piso) < 0.1, `${m.largo} m`);
  const q = await page.evaluate(() => { const it = window.__gye.admin.cur, chips = [...document.querySelectorAll('#admin .adm-opts .chip [data-paint]')].map((c) => c.dataset.paint), calle = it.toggle ? window.__gye.admin.sampleColors(it.m.id, 4000) : []; return { calle: !!it.toggle, colores: chips.length, enLaCalle: calle.length, faltan: calle.filter((c) => !chips.includes(c)), sw: !!document.querySelector(`#admin [data-sw="${it.id}"]`) }; });
  // cada modelo tiene su propia paleta: el panel muestra justo los colores con que sale a la calle
  if (q.calle) check(`${m.nombre}: con sus colores y su interruptor`, q.colores >= 1 && q.colores === q.enLaCalle && !q.faltan.length && q.sw, JSON.stringify(q));
  await page.evaluate(() => { const a = window.__gye.admin; a.controls.autoRotate = false; a.fit(); });
  await page.waitForTimeout(900);
  await foto(`${String(k++).padStart(2, '0')}-${f.replace(/\W+/g, '-')}`);
}

// ---------- ir y volver: el fuelle y las ruedas no se pierden ni se amontonan ----------
if (await fila('veh:metro') && await entero()) {
  const uno = await mide();
  for (let i = 0; i < 4; i++) { await fila('veh:basura'); await fila('veh:metro'); }
  const otro = await mide();
  check('ir y volver al articulado lo deja igual', uno.tri === otro.tri && Math.abs(uno.largo - otro.largo) < 0.01, `${uno.tri} → ${otro.tri}`);
}

// ---------- el buscador ----------
const escribe = async (t) => { await aLista(); await page.fill('#admin .adm-search', t); await page.waitForTimeout(250); return page.evaluate(() => [...document.querySelectorAll('#admin .adm-row[data-id]')].map((q) => q.dataset.id)); };
for (const [t, f] of [['tahoe', 'veh:mis_tahoe'], ['Haval', 'car:m_haval_h6'], ['ora 5', 'car:m_great_wall_ora_5'], ['metrovia', 'veh:metro'], ['troncal 4', 'veh:metro2_T4'], ['bus urbano', 'veh:bus_urbano'], ['recolector', 'veh:basura']])
  check(`buscar «${t}»`, (await escribe(t)).includes(f));
await foto('90-buscar');
check('sin buscar vuelven todos', (await escribe('')).length > 60);
await page.evaluate(() => { const g = [...document.querySelectorAll('#admin .adm-group')].find((q) => /tripo/i.test(q.textContent)); g.scrollIntoView({ block: 'start' }); });
await page.waitForTimeout(300);
await foto('91-lista-completa');

// ---------- al cerrar, el juego sigue ----------
await toca('#admin [data-close]');
await page.waitForTimeout(500);
await page.evaluate(() => document.activeElement && document.activeElement.blur());
await toca('#play');
await page.waitForTimeout(4000);
check('al cerrar el panel se puede jugar', await page.evaluate(() => document.getElementById('start').classList.contains('hidden')));

// ---------- con «Carros reales de cerca» apagada también salen enteros ----------
await page.evaluate(() => window.__gye.options.toggle('carros3d'));
await page.waitForTimeout(300);
await page.evaluate(() => window.__gye.admin.open('car'));
await fila('car:m_suzuki_swift');
check('la opción quedó apagada: el Swift sale sencillo', await page.evaluate(() => !document.querySelector('#admin [data-tool="detail"]')));
for (const f of ['car:m_haval_h6', 'car:m_great_wall_ora_5', 'veh:metro']) { await fila(f); check(`${f} entero con los carros reales apagados`, await entero()); }
check('sin errores en la página', !errores.length, errores.slice(0, 4).join(' | '));
await browser.close();
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
