// Prueba en Chromium sin pantalla del juego preparado para la página de Claude (pipeline/pack-claude.mjs): caben los archivos,
// cada región llega entera y es la misma de siempre, y en una zona de paquetes livianos el mapa se arma sin errores. También que
// cada modelo y sus dibujos, que viajan en un solo archivo, llegan iguales a los originales, y que un corte de red se recupera.
// Uso (con la carpeta preparada servida en http://localhost:4180/): node pipeline/shots-paquetes.mjs capturas <carpeta>
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [out, dir] = process.argv.slice(2), base = process.env.BASE || 'http://localhost:4180/';
fs.mkdirSync(out, { recursive: true });
const report = []; let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; const line = `${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`; console.log(line); report.push(line); };
let n = 0; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : n++; })(dir);
check('caben en la página, con sitio para más', n <= 505, `${n} archivos de 512`);
const m = JSON.parse(fs.readFileSync(path.join(dir, 'data/manifest.json'), 'utf8')), R = m.region || 4;
const orig = new URL('../public/data/regions/', import.meta.url), regs = fs.readdirSync(orig).map((f) => f.replace('.json', ''));
const largo = Object.fromEntries(regs.map((k) => [k, JSON.stringify(JSON.parse(fs.readFileSync(new URL(k + '.json', orig), 'utf8'))).length]));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 800, height: 500 } })).newPage();
page.setDefaultTimeout(300000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (q) => { if (q.type() === 'error' && !/Failed to load resource/.test(q.text())) errors.push(q.text()); });
// lo que no se encuentra, con su nombre; terrain.bin no va en esta página: el juego pide después terrain.bin.json (terrain.js)
page.on('response', (r) => { if (r.status() >= 400 && !/\/data\/terrain\.bin$/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
page.on('requestfailed', (r) => errors.push('no llegó ' + r.url()));
await page.goto(base + '?en=cnel&hora=10', { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
await page.click('#play');
await page.waitForFunction(() => window.__gye.world.pending === 0, null, { timeout: 120000 }).catch(() => {});
await page.screenshot({ path: `${out}/pagina-inicio.png`, timeout: 90000 }).catch(() => {});

// todas las regiones, por el mismo camino que usa el juego, y comparadas con las de siempre
const { malas, otra } = await page.evaluate(async ([largo, R]) => {
  const w = window.__gye.world, malas = [], otra = [];
  let k = 0;
  for (const [r, l] of Object.entries(largo)) {
    const [a, b] = r.split('_').map(Number);
    try {
      let d = await w.region(a * R, b * R).promise;
      // las de alrededor ya las está usando el juego, que les anota cosas encima: esas se piden de nuevo
      if (JSON.stringify(d).length !== l) { w.regions.delete(r); w.packs.clear(); otra.push(r); d = await w.region(a * R, b * R).promise; }
      if (JSON.stringify(d).length !== l) malas.push(r + ' distinta');
    } catch (e) { malas.push(r + ' ' + e); }
    if (++k % 40 === 0) w.pruneRegions();
  }
  w.pruneRegions();
  return { malas, otra };
}, [largo, R]);
check(`las ${regs.length} regiones llegan enteras`, malas.length === 0, malas.slice(0, 5).join(' · ') + ' pedidas de nuevo: ' + otra.length);

// caminar por una zona de paquetes livianos: la que más cuadros con mapa tiene
const livianas = new Map();
for (const k of Object.keys(m.chunks)) { const [i, j] = k.split('_').map(Number), g = [i, j].map((v) => Math.floor(Math.floor(v / R) / m.regionPack)).join('_'); if (m.packIn[g]) livianas.set(g, [...(livianas.get(g) || []), [i, j]]); }
const zona = [...livianas].sort((a, b) => b[1].length - a[1].length)[0], [ci, cj] = zona[1][zona[1].length >> 1];
const v = await page.evaluate(async ([i, j]) => {
  const g = window.__gye, w = g.world, k = i + '_' + j;
  g.player.pos.x = (i + 0.5) * w.C; g.player.pos.z = (j + 0.5) * w.C;
  for (let t = 0; t < 300; t++) { await new Promise((r) => setTimeout(r, 200)); if (w.chunks.get(k) && w.pending === 0) break; }
  return { cargado: !!w.chunks.get(k), faltan: w.pending, paquetes: [...w.packs.keys()] };
}, [ci, cj]);
check(`una zona liviana (${zona[0]}, en ${m.packIn[zona[0]]}) se arma`, v.cargado && v.faltan === 0 && v.paquetes.includes(m.packIn[zona[0]]), JSON.stringify(v));
await page.screenshot({ path: `${out}/pagina-liviana.png`, timeout: 90000 }).catch(() => {});
// ---------- los modelos con sus dibujos adentro (paquetes-pagina.js) ----------
const pub = new URL('../public/', import.meta.url), lista = JSON.parse(fs.readFileSync(path.join(dir, 'index.html'), 'utf8').match(/\}\)\((\{.*\})\);\n<\/script>/)[1]);
const pide = (j, s) => page.evaluate(async ([j, s]) => {
  const id = './' + j.slice(0, -5);
  const t = fetch('./' + j).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); });
  const im = s.map((x) => new Promise((si, no) => { const m = document.createElementNS('http://www.w3.org/1999/xhtml', 'img'); m.onload = () => m.decode().then(() => si([m.src.split(',')[1], m.naturalWidth]), no); m.onerror = () => no(new Error('sin dibujo')); m.crossOrigin = 'anonymous'; m.src = id + x; }));
  const [a, ...b] = await Promise.allSettled([t, ...im]);
  return { json: a.value ?? null, img: b.map((q) => q.value ?? null) };
}, [j, s]);
const rotos = [];
for (const [j, s] of Object.entries(lista)) {
  const r = await pide(j, s), igual = r.json === fs.readFileSync(new URL(j, pub), 'utf8') && s.every((x, i) => r.img[i] && r.img[i][1] > 0 && Buffer.from(r.img[i][0], 'base64').equals(fs.readFileSync(new URL(j.slice(0, -5) + x, pub))));
  if (!igual) rotos.push(j);
}
check(`los ${Object.keys(lista).length} modelos y sus ${Object.values(lista).flat().length} dibujos llegan iguales y se ven`, !rotos.length, rotos.join(', '));
// dos cortes seguidos se recuperan; si no llega nunca, falta solo ese
const [uno, otro] = ['carros3d/m_swm_g01.json', 'carros3d/m_haval_h6.json'], n0 = errors.length;
await page.waitForTimeout(16000); // que se suelte lo que quedó en memoria
let va = 0; await page.route('**/' + uno, (r) => (++va < 3 ? r.abort() : r.continue()));
let r = await pide(uno, lista[uno]);
check('dos cortes de red seguidos y el modelo llega', va === 3 && !!r.json && r.img.every(Boolean), va + ' intentos');
await page.unroute('**/' + uno); await page.waitForTimeout(16000);
va = 0; await page.route('**/' + uno, (q) => (++va < 2 ? q.fulfill({ path: new URL(uno, pub).pathname, contentType: 'application/json' }) : q.continue()));
r = await pide(uno, lista[uno]);
check('si el navegador guardó el modelo de antes, baja el nuevo', va === 2 && !!r.json && r.img.every(Boolean), va + ' intentos');
await page.unroute('**/' + uno); await page.waitForTimeout(16000);
await page.route('**/' + uno, (q) => q.abort());
const [x, y] = await Promise.all([pide(uno, lista[uno]), pide(otro, lista[otro])]);
check('si un modelo no llega, los demás sí', !x.json && !x.img.some(Boolean) && !!y.json && y.img.every(Boolean));
await page.unroute('**/' + uno);
r = await pide(uno, lista[uno]);
check('y al pedirlo otra vez, llega', !!r.json && r.img.every(Boolean));
errors.splice(n0); // los cortes de arriba son a propósito
check('sin errores en la consola', errors.length === 0, errors.slice(0, 4).join(' | '));
await browser.close();
fs.writeFileSync(`${out}/resumen-pagina.txt`, report.join('\n') + '\n');
process.exit(fails ? 1 : 0);
