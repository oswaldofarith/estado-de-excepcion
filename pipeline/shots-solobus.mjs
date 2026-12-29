// Capturas en Chromium del «SOLO BUS» de las estaciones de la Metrovía (computadora 1440×900 y teléfono 390×844), con las
// mismas cámaras para el juego de antes y el de ahora: apuntan al centro del carril según src/solobus.js de esta rama.
// Uso (con el juego en BASE): node pipeline/shots-solobus.mjs capturas [antes|ahora|todas]
// (todas: cada marca del mapa, solo desde arriba, en cuatro tandas)
import { chromium } from 'playwright';
import fs from 'node:fs';
import { SOLO_BUS } from '../src/solobus.js';

const out = process.argv[2] || 'capturas', cual = process.argv[3] || 'ahora', todas = cual === 'todas', ahora = todas || cual === 'ahora';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const S = JSON.parse(fs.readFileSync(new URL('../public/data/metroroutes.json', import.meta.url), 'utf8')).stations;
const size = process.env.PANTALLA || 'pc', tel = size === 'tel', T = +(process.env.TANDA || 0);
const LISTA = (process.env.CUALES || (todas ? S.flatMap((s, i) => (SOLO_BUS[`${s.x},${s.z}`] ? [i] : [])).join() : tel ? '86,85,12,57,108' : '86,85,5,56,88,89,96,57,108,32,59,77,97,16,12,107,9,14,13,6,2,3,78')).split(',').map(Number).filter((i, k) => !T || k % (todas ? 4 : 2) === T - 1);
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, arg = null, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const settle = async (page, ms = 2500) => { await waitFor(page, () => window.__gye.world.pending === 0, null, 90000); await page.waitForTimeout(ms); };
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// cámara en el marco de la marca: p metros a lo largo (sentido del bus), q a la derecha, h de alto
const vista = async (page, [x, z, a], [p, q, h], [tp, tq, th], fov = 50) => Buffer.from((await page.evaluate(([x, z, a, p, q, h, tp, tq, th, fov]) => {
  const g = window.__gye, c = Math.cos(a), n = Math.sin(a), P = (u, v) => [x + u * c - v * n, z + u * n + v * c];
  const cam = new g.THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.3, 6000);
  if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
  const y = g.suelo.heightAt(x, z), [cx, cz] = P(p, q), [tx, tz] = P(tp, tq);
  if (Math.abs(p - tp) + Math.abs(q - tq) < 0.5) cam.up.set(c, 0, n);
  cam.position.set(cx, y + h, cz); cam.lookAt(tx, y + th, tz);
  g.renderer.render(g.scene, cam);
  return g.renderer.domElement.toDataURL('image/jpeg', 0.9);
}, [x, z, a, p, q, h, tp, tq, th, fov])).split(',')[1], 'base64');

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const s0 = S[LISTA[0]];
await page.goto(`${base}?en=${s0.x + 8},${s0.z + 34}&hora=10`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
if (tel) await page.tap('#play'); else await page.click('#play');
await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), null, 8000);
await settle(page, 4000);

for (const i of LISTA) {
  const s = S[i], marcas = SOLO_BUS[`${s.x},${s.z}`];
  for (const [k, m] of marcas.entries()) {
    const n = `${size}-${String(i).padStart(3, '0')}-${slug(s.n)}-${k + 1}`, c = Math.cos(m[2]), q = Math.sin(m[2]);
    // el jugador, detrás de las letras y de las cámaras
    await page.evaluate(([x, z]) => { const p = window.__gye.player; p.pos.x = x; p.pos.z = z; }, [m[0] - 19 * c, m[1] - 19 * q]);
    if (!k) await page.waitForTimeout(todas ? 1500 : 3000);
    await settle(page, k ? 800 : todas ? 1200 : 2500);
    await page.evaluate(([x, z]) => window.__gye.landmarks.prepare(x, z, 60), [s.x, s.z]);
    await page.waitForTimeout(500);
    const D = tel ? 1.35 : 1;
    fs.writeFileSync(`${out}/${n}-arriba-${cual}.jpg`, await vista(page, m, [0, 0, 17 * D], [0, 0, 0]));
    if (!todas) {
    fs.writeFileSync(`${out}/${n}-chofer-${cual}.jpg`, await vista(page, m, [-10 * D, 0, 3.2], [3, 0, 0]));
    if ([85, 86, 56, 89].includes(i)) { // como en la captura de Oswaldo: de noche, desde el carril de al lado
      const h = await page.evaluate(() => { const d = window.__gye.daynight, h = d.hour; d.hour = 19; d.apply(); return h; });
      const st = Math.sign((s.x - m[0]) * -q + (s.z - m[1]) * c) || 1; // de qué lado queda el andén
      await page.waitForTimeout(400);
      fs.writeFileSync(`${out}/${n}-noche-${cual}.jpg`, await vista(page, m, [-6.5 * D, -st * 5 * D, 4 * D], [1, st * 0.5, 0], 55));
      await page.evaluate((h) => { const d = window.__gye.daynight; d.hour = h; d.apply(); }, h);
    }
    }
    if (ahora) {
      // la marca que de verdad quedó puesta en el juego
      const r = await page.evaluate(([x, z]) => { let d = 99; window.__gye.scene.traverse((o) => { if (o.isMesh && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters.height === 6.5 && o.geometry.parameters.width === 2.6) { const p = o.getWorldPosition(new window.__gye.THREE.Vector3()); d = Math.min(d, Math.hypot(p.x - x, p.z - z)); } }); return d; }, m);
      check(`${s.n} ${k + 1}: la marca está en su sitio`, r < 0.05, r.toFixed(2));
    }
  }
}
await page.screenshot({ path: `${out}/${size}-${T}-juego-${cual}.jpg`, type: 'jpeg', quality: 88, timeout: 90000 }).catch(() => {});
if (ahora) check('sin errores en la consola', errors.length === 0, errors.slice(0, 4).join(' | '));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
