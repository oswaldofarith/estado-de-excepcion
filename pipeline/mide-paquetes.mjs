// Cuánto tarda en cargar el juego y cada modelo, y cuánto se baja, con los modelos en archivos sueltos (ANTES) y juntos (AHORA),
// en Chromium sin pantalla y con la red de un celular o de una casa simulada. Se alternan las dos para que la máquina no las sesgue.
// Uso (con las dos carpetas servidas por sirve.mjs): ANTES=http://localhost:4174/ AHORA=http://localhost:4173/ node pipeline/mide-paquetes.mjs <lista.json> <pc|tel> <juego|0|1|2>
//   juego: de abrir la página a poder jugar; 0, 1, 2: un tercio de los modelos cada uno (así corren a la vez en máquinas aparte)
//   lista.json: { "carros3d/x.json": [".webp", "-m.webp"], … } (lo que pack-claude.mjs junta: sale de index.html)
import { chromium } from 'playwright';
import fs from 'node:fs';

const [lista, equipo = 'pc', parte = 'juego'] = process.argv.slice(2), tel = equipo === 'tel', M = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(lista, 'utf8'))).filter((_, i) => i % 3 === +parte));
const LADOS = [['antes', process.env.ANTES], ['ahora', process.env.AHORA]];
const RED = tel ? { latency: 80, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 } : { latency: 20, downloadThroughput: 50e6 / 8, uploadThroughput: 20e6 / 8 };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const abre = async (solo) => {
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(), c = await ctx.newCDPSession(page), g = { b: 0, n: 0, mal: 0 };
  page.setDefaultTimeout(240000);
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.send('Network.emulateNetworkConditions', { offline: false, ...RED });
  if (tel) await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  c.on('Network.loadingFinished', (e) => { g.b += e.encodedDataLength; g.n++; });
  c.on('Network.loadingFailed', (e) => { if (!/BLOCKED|ERR_FAILED/.test(e.errorText)) { g.mal++; console.log('no llegó', e.type, e.errorText); } });
  if (solo) await page.route(/\/assets\/.*\.js/, (r) => r.abort()); // sin el juego: solo la página y su guion
  return { ctx, page, g };
};
const mediana = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], suma = (a) => a.reduce((x, y) => x + y, 0);

if (parte !== 'juego') {
// ---------- cada modelo: como lo pide el juego, su .json y sus dibujos a la vez ----------
const R = { antes: {}, ahora: {} }, peso = { antes: 0, ahora: 0 }, pedidos = { antes: 0, ahora: 0 };
const P = {}; for (const [k, u] of LADOS) { P[k] = await abre(true); await P[k].page.goto(u, { waitUntil: 'load' }); await P[k].page.waitForTimeout(500); P[k].g.b = P[k].g.n = 0; }
let i = 0;
for (const [j, s] of Object.entries(M)) for (let v = 0; v < (tel ? 5 : 7); v++) for (const [k] of (i++ % 2 ? LADOS : [...LADOS].reverse())) {
  const b0 = P[k].g.b, n0 = P[k].g.n;
  const ms = await P[k].page.evaluate(async ([j, s]) => {
    const t = performance.now(), id = './' + j.slice(0, -5);
    await Promise.all([fetch('./' + j).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), ...s.map((x) => new Promise((si, no) => { const m = document.createElementNS('http://www.w3.org/1999/xhtml', 'img'); m.onload = () => m.decode().then(si, no); m.onerror = () => no(new Error('sin dibujo ' + id + x)); m.crossOrigin = 'anonymous'; m.src = id + x; }))]);
    return performance.now() - t;
  }, [j, s]);
  (R[k][j] ||= []).push(ms);
  if (!v) { await P[k].page.waitForTimeout(30); peso[k] += P[k].g.b - b0; pedidos[k] += P[k].g.n - n0; }
  await P[k].page.reload({ waitUntil: 'load' }); // que nada quede en memoria de una vuelta a otra
}
const T = {}; for (const [k] of LADOS) { T[k] = Object.fromEntries(Object.entries(R[k]).map(([j, a]) => [j, mediana(a)])); await P[k].ctx.close(); }
const ids = Object.keys(M), dif = ids.map((j) => [T.ahora[j] - T.antes[j], j]).sort((a, b) => b[0] - a[0]);
for (const [k] of LADOS) console.log(`${equipo} modelos ${k}: ${ids.length} en ${(suma(Object.values(T[k])) / 1000).toFixed(2)} s, cada uno ${mediana(Object.values(T[k])).toFixed(0)} ms (el más lento ${Math.max(...Object.values(T[k])).toFixed(0)}), ${(peso[k] / 1e6).toFixed(2)} MB en ${pedidos[k]} bajadas`);
console.log('los que más empeoran:', dif.slice(0, 3).map(([d, j]) => `${j} ${d.toFixed(0)} ms`).join(', '), '· los que más mejoran:', dif.slice(-3).map(([d, j]) => `${j} ${d.toFixed(0)} ms`).join(', '));

const raros = ids.filter((j) => LADOS.some(([k]) => Math.max(...R[k][j]) > 2.5 * T.antes[j] + 100));
for (const j of raros) console.log('  saltos en', j, LADOS.map(([k]) => k + ' ' + R[k][j].map((x) => x.toFixed(0)).join(' ')).join(' · '));
console.log(`vueltas con salto: ${LADOS.map(([k]) => k + ' ' + suma(ids.map((j) => R[k][j].filter((x) => x > 2.5 * T.antes[j] + 100).length))).join(', ')} de ${ids.length * (tel ? 5 : 7)}`);
const lento = suma(Object.values(T.ahora)) / suma(Object.values(T.antes)), pesa = peso.ahora / peso.antes;
console.log(`modelos: tiempo ×${lento.toFixed(3)}, descarga ×${pesa.toFixed(3)}`);
await browser.close();
// el tiempo se juzga con todos los modelos juntos (cada tercio trae unos pocos carros grandes, y uno solo lo mueve); la descarga, en cada parte
const libreta = `/tmp/medida-${equipo}.json`, todo = { ...(parte !== '0' && fs.existsSync(libreta) ? JSON.parse(fs.readFileSync(libreta, 'utf8')) : {}), [parte]: LADOS.map(([k]) => suma(Object.values(T[k]))) };
fs.writeFileSync(libreta, JSON.stringify(todo));
let mal = pesa > 1.02 || lento > 1.1;
if (Object.keys(todo).length === 3) {
  const [a, b] = [0, 1].map((n) => suma(Object.values(todo).map((x) => x[n])));
  console.log(`${equipo} todos los modelos: ${(a / 1000).toFixed(2)} s antes, ${(b / 1000).toFixed(2)} s ahora, ×${(b / a).toFixed(3)}`); mal ||= b / a > 1.05;
}
process.exit(mal ? 1 : 0);
}

// ---------- el juego: de abrir la página a poder jugar ----------
const J = { antes: [], ahora: [] }, B = { antes: [], ahora: [] };
for (let v = 0; v < 3; v++) for (const [k, u] of (v % 2 ? LADOS : [...LADOS].reverse())) {
  const { ctx, page, g } = await abre(false), t = Date.now();
  await page.goto(u + '?hora=10&lluvia=no', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__gye?.player && !document.getElementById('play').disabled, null, { polling: 100 });
  if (g.b < 1e6) throw new Error('el juego no llegó a cargar');
  J[k].push(Date.now() - t); B[k].push(g.b);
  await ctx.close();
}
for (const [k] of LADOS) console.log(`${equipo} juego ${k}: listo en ${(mediana(J[k]) / 1000).toFixed(2)} s (${J[k].map((x) => (x / 1000).toFixed(1)).join(', ')}), ${(mediana(B[k]) / 1e6).toFixed(2)} MB`);
await browser.close();
const lento = mediana(J.ahora) / mediana(J.antes);
console.log(`juego: ×${lento.toFixed(3)}`);
process.exit(lento > 1.1 ? 1 : 0);
