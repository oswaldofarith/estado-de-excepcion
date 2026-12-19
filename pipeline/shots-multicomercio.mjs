// Capturas de multicomercio.js en un Chromium sin pantalla, en computadora y teléfono: va al Edificio Multicomercio
// (Cuenca y Eloy Alfaro), espera que se arme, toma la vista del juego, vistas desde arriba y de lado, de cerca a la cerca
// y de noche (el edificio a oscuras y los focos ámbar).
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-multicomercio.mjs capturas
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

// cámara libre: ang alrededor del edificio, tilt hacia arriba, d distancia, y altura a la que mira
async function view(page, ang, tilt, d, ly = 18) {
  const data = await page.evaluate(([ang, tilt, d, ly]) => {
    const g = window.__gye, s = g.landmarks.north.sites.find((q) => q.key === 'multicomercio');
    const T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    const y0 = s.obj ? s.obj.position.y : 0;
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    cam.position.set(s.x + Math.cos(ang) * d * Math.cos(tilt), y0 + ly + d * Math.sin(tilt), s.z + Math.sin(ang) * d * Math.cos(tilt));
    cam.lookAt(s.x, y0 + ly, s.z);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [ang, tilt, d, ly]);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=multicomercio&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  const ok = await page.evaluate(() => {
    const g = window.__gye, s = g.landmarks.north.sites.find((y) => y.key === 'multicomercio');
    if (!s) return false;
    g.player.heading = Math.atan2(s.z - g.player.pos.z, s.x - g.player.pos.x);
    return true;
  });
  check(size, '?en=multicomercio existe', ok);
  if (!ok) { await ctx.close(); continue; }
  check(size, 'se arma el Multicomercio', await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'multicomercio'); return s && s.obj; }, 40000));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  const near = await page.evaluate(() => {
    const g = window.__gye, i = g.landmarks.info.find((x) => x.key === 'multicomercio'), p = g.player.pos;
    return { label: i ? i.name : '', d: i ? Math.hypot(i.x - p.x, i.z - p.z) : -1, blocked: g.world.blocked(i.x, i.z) };
  });
  check(size, 'está en el mapa', near.d >= 0 && near.d < 90, `${near.label} a ${near.d.toFixed(0)} m del jugador`);
  // la cerca no deja pasar: el jugador intenta caminar hacia el edificio
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  fs.writeFileSync(`${out}/${size}-arriba.png`, await view(page, 0.9, 0.9, 120, 10));
  fs.writeFileSync(`${out}/${size}-esquina.png`, await view(page, -1.2, 0.18, 95, 16));
  if (!tel) {
    // las cuatro caras y de cerca a la cerca
    for (const [i, a] of [-0.3, 1.25, 2.85, 4.4].entries()) fs.writeFileSync(`${out}/${size}-lado${i + 1}.png`, await view(page, a, 0.22, 100, 16));
    fs.writeFileSync(`${out}/${size}-cerca.png`, await view(page, -1.05, 0.05, 48, 2));
    fs.writeFileSync(`${out}/${size}-torres.png`, await view(page, -0.7, 0.35, 60, 30));
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    fs.writeFileSync(`${out}/${size}-noche.png`, await view(page, -1.2, 0.2, 95, 16));
    fs.writeFileSync(`${out}/${size}-noche-cerca.png`, await view(page, -1.05, 0.05, 48, 2));
    await page.evaluate(() => window.__gye.daynight.skip(-10));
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
