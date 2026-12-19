// Capturas de circo.js en un Chromium sin pantalla, en computadora y teléfono: va al circo de la Joaquín Orrantia,
// espera que se arme, toma la vista del juego, vistas desde arriba y de lado, otra unos segundos después (los juegos se mueven) y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-circo.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const KEYS = ['circo', 'ruedamoscovita'];

async function aerial(page, key, ang, tilt) {
  const data = await page.evaluate(([k, ang, tilt]) => {
    const g = window.__gye, s = g.landmarks.north.sites.find((q) => q.key === (k === 'ruedamoscovita' ? 'circo' : k));
    const T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    const y0 = s.obj ? s.obj.position.y : 0, cx = s.x, cz = s.z, R = Math.max(40, s.r * 0.75);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const d = R * 1.4;
    cam.position.set(cx + Math.cos(ang) * d * Math.cos(tilt), y0 + d * Math.sin(tilt), cz + Math.sin(ang) * d * Math.cos(tilt));
    cam.lookAt(cx, y0, cz);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [key, ang, tilt]);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=circo&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  for (const key of KEYS) {
    const ok = await page.evaluate((k) => {
      const g = window.__gye, q = g.landmarks.pos[k], s = g.landmarks.north.sites.find((y) => y.key === 'circo');
      if (!q || !s) return false;
      g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25;
      g.player.heading = Math.atan2(s.z - g.player.pos.z, s.x - g.player.pos.x);
      return true;
    }, key);
    check(size, `?en=${key} existe`, ok);
    if (!ok) continue;
    check(size, `se arma ${key}`, await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'circo'); return s && s.obj; }, 40000, key));
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.waitForTimeout(2500);
    const near = await page.evaluate((k) => {
      const g = window.__gye, i = g.landmarks.info.find((x) => x.key === 'circo'), p = g.player.pos;
      return { label: i ? i.name : '', d: i ? Math.hypot(i.x - p.x, i.z - p.z) : -1 };
    }, key);
    check(size, `está en el mapa: ${key}`, near.d >= 0, `${near.label} a ${near.d.toFixed(0)} m del jugador`);
    await page.screenshot({ path: `${out}/${size}-${key}.png` });
    fs.writeFileSync(`${out}/${size}-${key}-arriba.png`, await aerial(page, key, 0.7, 0.75));
    if (!tel) fs.writeFileSync(`${out}/${size}-${key}-lado.png`, await aerial(page, key, 2.6, 0.35));
    if (!tel && key === 'circo') {
      for (const [i, [a, t]] of [[4.2, 0.3], [5.4, 0.25], [1.2, 0.5]].entries()) fs.writeFileSync(`${out}/${size}-${key}-vista${i + 1}.png`, await aerial(page, key, a, t));
      await page.evaluate(() => { window.__zoom = 0.35; });
      fs.writeFileSync(`${out}/${size}-${key}-cerca1.png`, await aerial(page, key, 3.4, 0.35));
      await page.waitForTimeout(3000);
      fs.writeFileSync(`${out}/${size}-${key}-cerca2.png`, await aerial(page, key, 3.4, 0.35));
      await page.evaluate(() => { window.__zoom = 0.75; });
    }
    if (!tel && key === 'circo') {
      await page.evaluate(() => window.__gye.daynight.skip(10));
      await page.waitForTimeout(1500);
      fs.writeFileSync(`${out}/${size}-${key}-noche.png`, await aerial(page, key, 0.7, 0.45));
      await page.evaluate(() => window.__gye.daynight.skip(-10));
    }
  }
  if (!tel) {
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo (swiftshader)', ok: true, extra: fps.toFixed(1) });
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
