// Quien ya jugó recibe la versión nueva sin recargar a la fuerza (src/version.js). Un servidor como GitHub Pages (todo se
// guarda diez minutos en el navegador, con ETag) pasa de una versión a otra mientras el navegador tiene guardada la de antes.
// Uso: node pipeline/prueba-version.mjs <armado A> <armado B, con otra versión> <armado sin esto> <A para la página de Claude> <carpeta de capturas>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';

const [A, B, SIN, CLAUDE, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const TIPO = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
let raiz = A, guarda = 600, miente = '', pedidos = [];
http.createServer((q, r) => {
  let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f.endsWith('/')) f += 'index.html';
  const p = path.join(raiz, f);
  let b = null; try { b = fs.readFileSync(p); } catch { /* 404 */ }
  if (miente && f === '/version.json') b = Buffer.from(JSON.stringify({ v: miente }));
  const tag = b && '"' + createHash('md5').update(b).digest('hex') + '"', igual = b && q.headers['if-none-match'] === tag;
  pedidos.push([f, b ? (igual ? 304 : 200) : 404]);
  r.writeHead(b ? (igual ? 304 : 200) : 404, { 'Content-Type': TIPO[path.extname(p)] || 'application/octet-stream', 'Cache-Control': `max-age=${guarda}`, ...(tag ? { ETag: tag } : {}) });
  r.end(b && !igual ? b : undefined);
}).listen(4174);
const URL_ = 'http://localhost:4174/';
const v = (d) => JSON.parse(fs.readFileSync(path.join(d, 'version.json'), 'utf8')).v, vA = v(A), vB = v(B);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let mal = 0;
const check = (n, ok, x = '') => { console.log(ok ? 'ok  ' : 'FALLA', n, x); if (!ok) mal++; };
const nuevo = (tel) => browser.newContext(tel ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 800, height: 500 } });
const version = (p) => p.evaluate(() => { const m = document.querySelector('meta[name="version"]'); return m ? m.content : ''; }).catch(() => '…');
const lista = (p) => p.waitForFunction(() => { const b = document.getElementById('play'); return window.__gye && b && !b.disabled; }, null, { timeout: 240000 });
const hasta = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((s) => setTimeout(s, 400)); } return false; };
const entra = async (p) => { await p.goto(URL_ + '?calidad=baja', { waitUntil: 'load' }); await lista(p); };
const veces = (f) => pedidos.filter((q) => q[0] === f).length;
check('cada armado lleva su versión', vA && vB && vA !== vB, `${vA} ${vB}`);

{ // 1. abre el juego otra vez, con la versión de antes guardada
  raiz = A; const c = await nuevo(), p = await c.newPage(); await entra(p);
  check('la primera vez, la que hay', (await version(p)) === vA);
  pedidos = []; await p.goto('about:blank'); await p.goto(URL_ + '?calidad=baja', { waitUntil: 'load' }); await lista(p); await p.waitForTimeout(3000);
  check('sin versión nueva, no recarga ni molesta', (await version(p)) === vA && !(await p.$('#version-nueva')) && veces('/index.html') === 0, `index.html pedido ${veces('/index.html')} veces`);
  raiz = B; pedidos = []; await p.goto('about:blank'); await p.goto(URL_ + '?calidad=baja', { waitUntil: 'commit' });
  check('al abrirlo, pasa solo a la nueva', await hasta(async () => (await version(p)) === vB, 90000), await version(p));
  await lista(p);
  check('con una sola recarga', veces('/index.html') <= 2 && veces('/version.json') === 2, `index.html ${veces('/index.html')}, version.json ${veces('/version.json')}`);
  check('y con los datos nuevos', await p.evaluate(() => fetch('./data/manifest.json').then((r) => r.text())).then((t) => t.endsWith(' ')));
  const r = pedidos.filter((q) => /\.json$/.test(q[0]) && q[0] !== '/version.json'), g = r.filter((q) => q[1] === 304).length;
  check('lo que no cambió no se baja de nuevo', g > r.length / 2, `${g} de ${r.length} contestados con «igual»`);
  await c.close();
}
for (const tel of [false, true]) { // 2. la pestaña quedó abierta, jugando
  const n = tel ? 'tel' : 'pc'; raiz = A; const c = await nuevo(tel), p = await c.newPage(); await entra(p);
  if (tel) await p.tap('#play'); else await p.click('#play');
  await p.waitForTimeout(4000); await p.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) t.close(); window.__gye.wallet.money = 77; });
  raiz = B; await p.waitForTimeout(61000); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  check(`[${n}] jugando, avisa y no interrumpe`, await hasta(() => p.$('#version-nueva'), 30000) && (await version(p)) === vA);
  const caja = await p.evaluate(() => { const r = document.getElementById('version-nueva').getBoundingClientRect(); return [r.left, r.right, innerWidth].map(Math.round); });
  check(`[${n}] el aviso cabe`, caja[0] >= 0 && caja[1] <= caja[2], caja.join());
  await p.screenshot({ path: `${out}/${n}-version-aviso.png`, timeout: 90000 });
  if (tel) await p.tap('#version-nueva .ya'); else await p.click('#version-nueva .ya');
  check(`[${n}] con el botón, pasa a la nueva`, await hasta(async () => (await version(p)) === vB, 120000), await version(p));
  await lista(p);
  check(`[${n}] y sigue la partida`, (await p.evaluate(() => window.__gye.wallet.money)) === 77, String(await p.evaluate(() => window.__gye.wallet.money)));
  await c.close();
}
{ // 3. el servidor anuncia otra, pero entrega la misma: no se queda recargando
  raiz = A; miente = 'otra'; pedidos = []; const c = await nuevo(), p = await c.newPage(); await p.goto(URL_ + '?calidad=baja', { waitUntil: 'load' });
  check('si la nueva todavía no llega, avisa', await hasta(() => p.$('#version-nueva').catch(() => null), 120000)); await p.waitForTimeout(15000);
  check('y no da vueltas', veces('/version.json') === 2, `version.json ${veces('/version.json')}`);
  await p.click('#version-nueva .no'); check('el aviso se puede quitar', await p.evaluate(() => getComputedStyle(document.getElementById('version-nueva')).display === 'none'));
  miente = ''; await c.close();
}
{ // 4. la de la página de Claude, sin version.json: como siempre
  raiz = CLAUDE; const c = await nuevo(), p = await c.newPage(), e = []; p.on('pageerror', (x) => e.push(String(x))); await entra(p); await p.waitForTimeout(3000);
  check('empacada para la página de Claude: arranca igual, sin avisos', !(await p.$('#version-nueva')) && e.length === 0, e.join(' | ')); await c.close();
}
{ // 5. las versiones de antes de esto: con lo guardado vigente se quedan; al vencer (en Pages, diez minutos) pasan
  raiz = SIN; const c = await nuevo(), p = await c.newPage(); await entra(p);
  raiz = B; await p.goto('about:blank'); await p.goto(URL_ + '?calidad=baja', { waitUntil: 'load' });
  check('una versión sin esto se queda con lo guardado (así pasaba)', (await version(p)) === ''); await c.close();
  guarda = 3; raiz = SIN; const d = await nuevo(), q = await d.newPage(); await entra(q);
  raiz = B; await q.waitForTimeout(4000); await q.goto('about:blank'); await q.goto(URL_ + '?calidad=baja', { waitUntil: 'load' });
  check('y cuando eso vence, al abrirla de nuevo pasa a la nueva', (await version(q)) === vB); await d.close();
}
await browser.close();
console.log(mal ? `versión: ${mal} fallas` : 'versión: todo bien');
process.exit(mal ? 1 : 0);
