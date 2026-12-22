// Capturas del bosque tropical de los cerros protegidos (src/bosque.js) en un Chromium sin pantalla, en
// computadora y teléfono: entra por ?en=saneduardo, va a cada cerro, revisa que se planten los árboles y toma
// vistas desde el aire, una dentro del bosque, una de lejos desde la Vía a la Costa y la del juego.
// Guarda los triángulos dibujados y lo que cuenta bosque.stats() en el resumen.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-bosque.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const KX = 111320 * Math.cos((-2.1917 * Math.PI) / 180), proj = (lat, lon) => [(lon + 79.8835) * KX, (-2.1917 - lat) * 110574];

const views = [
  { name: 'cerro-blanco', at: proj(-2.160, -80.02), h: 230, d: 330 },
  { name: 'cerro-blanco-cementera', at: proj(-2.168, -80.045), h: 200, d: 300 },
  { name: 'cerro-blanco-portal-al-sol', at: proj(-2.176, -79.985), h: 220, d: 320 },
  { name: 'cerro-azul', at: proj(-2.165, -79.966), h: 230, d: 330 },
  { name: 'san-eduardo', at: proj(-2.176, -79.936), h: 200, d: 280 },
  { name: 'cerro-paraiso', at: proj(-2.179, -79.917), h: 200, d: 280 },
  { name: 'cerro-colorado', at: proj(-2.076, -79.906), h: 220, d: 320 },
  // dentro del bosque, a la altura de las copas
  { name: 'dentro-cerro-blanco', at: proj(-2.160, -80.02), h: 22, d: 40, y: 8 },
  // de lejos: desde la Vía a la Costa hacia la cordillera
  { name: 'desde-via-a-la-costa', at: proj(-2.1790, -80.020), cam: proj(-2.1805, -80.021), camY: 30, look: proj(-2.160, -80.020), lookY: 70 },
];
const TEL = new Set(['cerro-blanco', 'san-eduardo', 'cerro-colorado', 'dentro-cerro-blanco', 'desde-via-a-la-costa']);

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function goTo(page, x, z) {
  await closeTalk(page);
  await page.evaluate(([x, z]) => {
    const g = window.__gye, v = g.player.vehicle;
    if (v && v.pos) { v.pos.x = x; v.pos.z = z; if (v.vel) { v.vel.x = 0; v.vel.z = 0; } }
    g.player.pos.x = x; g.player.pos.z = z; g.world.update(x, z);
  }, [x, z]);
  await waitFor(page, () => window.__gye.world.pending === 0, 90000);
  await page.waitForTimeout(1500);
}
async function shot(page, V) {
  const data = await page.evaluate((V) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const H = g.suelo.heightAt;
    if (V.cam) {
      cam.position.set(V.cam[0], H(V.cam[0], V.cam[1]) + V.camY, V.cam[1]);
      cam.lookAt(V.look[0], V.lookY, V.look[1]);
    } else {
      const [x, z] = V.at, y0 = H(x, z);
      cam.position.set(x - V.d * 0.6, y0 + V.h, z + V.d * 0.8);
      cam.lookAt(x, y0 + (V.y || 10), z);
    }
    g.renderer.render(g.scene, cam);
    const tris = g.renderer.info.render.triangles, calls = g.renderer.info.render.calls;
    return { png: g.renderer.domElement.toDataURL('image/png'), tris, calls };
  }, V);
  return { buf: Buffer.from(data.png.split(',')[1], 'base64'), tris: data.tris, calls: data.calls };
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=saneduardo&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  if (await closeTalk(page)) await page.waitForTimeout(1000);
  const mask = await page.evaluate(() => !!(window.__gye.world.bosque && window.__gye.world.bosque.data));
  check(size, 'se carga la máscara del bosque (data/bosque.json)', mask);
  for (const V of views) {
    if (tel && !TEL.has(V.name)) continue;
    await goTo(page, V.at[0], V.at[1]);
    const st = await page.evaluate(() => window.__gye.world.bosque.stats());
    const s = await shot(page, V);
    fs.writeFileSync(`${out}/${size}-${V.name}.png`, s.buf);
    check(size, `bosque en ${V.name}`, st.total > 300, `${st.total} árboles · cerca ${st.near} · medio ${st.mid} · lejos ${st.far} · ${Math.round(st.tris / 1000)} mil triángulos del bosque · ${Math.round(s.tris / 1000)} mil en toda la vista · ${s.calls} llamadas`);
  }
  // en el juego, parado en el bosque de San Eduardo
  const SE = views.find((v) => v.name === 'san-eduardo');
  await goTo(page, SE.at[0], SE.at[1]);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/${size}-juego-san-eduardo.png` });
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
  results.push({ size, name: 'cuadros por segundo en San Eduardo (swiftshader)', ok: true, extra: fps.toFixed(1) });
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
