// Capturas de los techos de casas según el barrio, en un Chromium sin pantalla, en computadora y teléfono.
// Va a un barrio de cada nivel (alto: Entre Ríos en Samborondón y Los Ceibos; medio: Sauces 3 y la Alborada;
// popular: Batallón del Suburbio y Cristo del Consuelo), toma la vista del juego y una vista de cerca desde
// arriba, y cuenta los triángulos de un cuadro con la cámara del juego.
// Con BASE0 (el juego de main en otro puerto) hace lo mismo "antes", para comparar.
// Uso: node pipeline/shots-techos.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const runs = [['despues', process.env.BASE || 'http://localhost:4173/']];
if (process.env.BASE0) runs.push(['antes', process.env.BASE0]);
const SPOTS = [
  ['alto-entrerios', 1689, -4779], ['alto-ceibos', -5039, -3441],
  ['medio-sauces3', -445, -7052], ['medio-alborada', -1948, -5346],
  ['popular-batallon', -6083, 3932], ['popular-cristo', -2283, 2960],
];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

async function aerial(page, x, z, h, tilt) {
  const data = await page.evaluate(([x, z, h, tilt]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(45, innerWidth / innerHeight, 0.5, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    cam.position.set(x - h * Math.cos(tilt) * 0.6, h, z + h * Math.cos(tilt));
    cam.lookAt(x, 0, z);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/jpeg', 0.85);
  }, [x, z, h, tilt]);
  return Buffer.from(data.split(',')[1], 'base64');
}

const tri = {};
for (const [tag, base] of runs) for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}?en=${SPOTS[0][1]},${SPOTS[0][2]}&hora=10`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  for (const [name, x, z] of SPOTS) {
    await page.evaluate(([x, z]) => { const g = window.__gye; g.player.pos.x = x; g.player.pos.z = z; }, [x, z]);
    await page.waitForTimeout(800);
    check(size, `${tag} ${name}: se arma`, await waitFor(page, () => window.__gye.world.pending === 0, 90000));
    await page.waitForTimeout(2500);
    const t = await page.evaluate(() => {
      const g = window.__gye, info = g.renderer.info, ar = info.autoReset;
      info.autoReset = false; info.reset();
      g.renderer.render(g.scene, g.camera);
      const n = info.render.triangles, c = info.render.calls;
      info.autoReset = ar;
      return { n, c };
    });
    tri[`${tag}/${size}/${name}`] = t.n;
    results.push({ size, name: `${tag} triángulos ${name}`, ok: true, extra: `${t.n} triángulos, ${t.c} llamadas` });
    console.log(`     [${size}] ${tag} ${name}: ${t.n} triángulos, ${t.c} llamadas`);
    await page.screenshot({ path: `${out}/${tag}-${size}-${name}.jpg`, quality: 85 });
    fs.writeFileSync(`${out}/${tag}-${size}-${name}-cerca.jpg`, await aerial(page, x, z, 38, 0.9));
  }
  if (!tel) {
    await page.evaluate(([x, z]) => { const g = window.__gye; g.player.pos.x = x; g.player.pos.z = z; }, [SPOTS[0][1], SPOTS[0][2]]);
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    fs.writeFileSync(`${out}/${tag}-${size}-noche-entrerios.jpg`, await aerial(page, SPOTS[0][1], SPOTS[0][2], 38, 0.9));
    await page.evaluate(() => window.__gye.daynight.skip(-10));
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: `${tag} cuadros por segundo (swiftshader)`, ok: true, extra: fps.toFixed(1) });
  }
  check(size, `${tag} sin errores en la consola`, errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
// comparación con main: el cambio no debe sumar más del 3 % de triángulos en ningún lugar
if (runs.length > 1) for (const k of Object.keys(tri)) if (k.startsWith('despues/')) {
  const k0 = k.replace('despues/', 'antes/');
  if (tri[k0] == null) continue;
  const d = (tri[k] / tri[k0] - 1) * 100;
  check(k.split('/')[1], `triángulos ${k.split('/')[2]} contra main`, d < 3, `${tri[k0]} → ${tri[k]} (${d.toFixed(1)} %)`);
}
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
