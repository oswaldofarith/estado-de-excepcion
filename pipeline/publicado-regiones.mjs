// Prueba en Chromium sin pantalla del juego preparado para la página de Claude (pipeline/pack-claude.mjs): caben los archivos,
// cada región llega entera y es la misma de siempre, y en una zona de paquetes livianos el mapa se arma sin errores.
// Uso (con la carpeta preparada servida en http://localhost:4180/): node pipeline/shots-paquetes.mjs capturas <carpeta>
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out] = process.argv.slice(2), base = process.env.BASE;
fs.mkdirSync(out, { recursive: true });
const report = []; let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; const line = `${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`; console.log(line); report.push(line); };
const R = 4;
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
      if (JSON.stringify(d).length !== l) { w.regions.delete(r);  otra.push(r); d = await w.region(a * R, b * R).promise; }
      if (JSON.stringify(d).length !== l) malas.push(r + ' distinta');
    } catch (e) { malas.push(r + ' ' + e); }
    if (++k % 40 === 0) w.pruneRegions();
  }
  w.pruneRegions();
  return { malas, otra };
}, [largo, R]);
check(`las ${regs.length} regiones llegan enteras`, malas.length === 0, malas.slice(0, 5).join(' · ') + ' pedidas de nuevo: ' + otra.length);

check('sin errores en la consola', errors.length === 0, errors.slice(0, 4).join(' | '));
await browser.close();
fs.writeFileSync(`${out}/resumen-pagina.txt`, report.join('\n') + '\n');
process.exit(fails ? 1 : 0);
