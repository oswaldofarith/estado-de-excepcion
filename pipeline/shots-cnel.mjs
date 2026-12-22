// Capturas del edificio de CNEL EP en La Garzota en un Chromium sin pantalla, en computadora y teléfono: empieza en
// ?en=cnel, comprueba que el jugador quede a la vista y el nombre del lugar, espera que se arme y toma la vista del
// juego y vistas de cerca con una cámara aparte (frente, esquina oeste, desde arriba con el patio, la pileta, las
// camionetas blancas de los costados y de noche).
// También revisa que la Terminal Terrestre y el Estadio Modelo sigan apareciendo y que no se atraviese la pared.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-cnel.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => {
  results.push({ size, name, ok, extra });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
// vistas en el marco del edificio: u (hacia el oeste), v (hacia la René Idrovo), alto de la cámara, punto mirado (u, v, y)
const VIEWS = {
  frente: [-14, 48, 2, [4, 20, 7]],
  calle: [-34, 46, 1.7, [0, 18, 8]],
  esquina: [44, 50, 3, [20, 10, 6]],
  oeste: [44, -10, 2, [26, -4, 7]],
  arriba: [-30, 70, 60, [0, 0, 0]],
  patio: [0, 6, 30, [0, -4, 0]],
  pileta: [5, 9, 9, [0, 0, 1.5]],
  costado: [-40, 22, 4, [-31, -4, 0.8]],
  atras: [-22, -48, 5, [-2, -31, 0.8]],
};
async function shot(page, [u, v, y, [lu, lv, ly]]) {
  const data = await page.evaluate(([u, v, y, lu, lv, ly]) => {
    const g = window.__gye, c = g.landmarks.north.kennedy.cnel, f = c.f, s = g.landmarks.north.sites.find((q) => q.key === 'cnelgarzota');
    const y0 = s && s.obj ? s.obj.position.y : 0;
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.5, 3000);
    const [x, z] = f.F(u, v), [lx, lz] = f.F(lu, lv);
    cam.position.set(x, y0 + y, z); cam.lookAt(lx, y0 + ly, lz);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [u, v, y, lu, lv, ly]);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=cnel&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  const has = await page.evaluate(() => !!(window.__gye.landmarks.north.kennedy && window.__gye.landmarks.north.kennedy.cnel));
  check(size, 'el edificio está en los datos', has);
  if (!has) { await ctx.close(); continue; }
  const start = await page.evaluate(() => { const g = window.__gye, c = g.landmarks.north.kennedy.cnel.f; return Math.hypot(g.player.pos.x - c.cx, g.player.pos.z - c.cz); });
  check(size, '?en=cnel empieza a la vista', start < 60, `a ${start.toFixed(0)} m del centro`);
  check(size, 'se arma el edificio', await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'cnelgarzota'); return s && s.obj; }, 40000));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  const near = await page.evaluate(() => { const g = window.__gye, i = g.landmarks.info.find((x) => x.key === 'cnel'), p = g.player.pos; return { label: i ? i.name : '', d: i ? Math.hypot(i.x - p.x, i.z - p.z) : -1, place: (document.getElementById('place') || {}).innerText || '' }; });
  check(size, 'lugar cercano: CNEL', near.d >= 0 && near.d < 60, `${near.label} a ${near.d.toFixed(0)} m · «${near.place.replace(/\s+/g, ' ').slice(0, 60)}»`);
  check(size, 'el De Bronce ya no está en la manzana', await page.evaluate(() => !window.__gye.landmarks.info.some((i) => i.key === 'bronce')));
  await page.screenshot({ path: `${out}/${size}-cnel.png` });
  for (const [name, V] of Object.entries(VIEWS)) {
    if (tel && !['frente', 'arriba'].includes(name)) continue;
    fs.writeFileSync(`${out}/${size}-cnel-${name}.png`, await shot(page, V));
  }
  if (!tel) {
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    fs.writeFileSync(`${out}/${size}-cnel-noche.png`, await shot(page, VIEWS.frente));
    fs.writeFileSync(`${out}/${size}-cnel-noche-calle.png`, await shot(page, VIEWS.calle));
    await page.evaluate(() => window.__gye.daynight.skip(-10));
    // la pared no se atraviesa: se camina paso a paso desde la calle hacia el centro
    const c = await page.evaluate(() => {
      const g = window.__gye, f = g.landmarks.north.kennedy.cnel.f, [x, z] = f.F(-10, 40), p = { x, z }, push = { x: 0, z: 0 };
      for (let i = 0; i < 200; i++) { p.x -= f.nx * 0.25; p.z -= f.nz * 0.25; g.world.collide(p, 0.45, push); }
      return Math.hypot(p.x - f.cx, p.z - f.cz);
    });
    check(size, 'no se atraviesa la pared', c > 25, `queda a ${c.toFixed(1)} m del centro`);
    // la Terminal Terrestre y el Estadio Modelo siguen en el mapa y con su ?en=
    for (const [k, en] of [['terminal', 'terminal'], ['estadio', 'estadio']]) {
      const r = await page.evaluate(([k, en]) => { const g = window.__gye; return { pos: !!g.landmarks.pos[en], info: g.landmarks.info.some((i) => i.key === k || (i.name || '').toLowerCase().includes(k === 'estadio' ? 'modelo' : 'terminal terrestre')) }; }, [k, en]);
      check(size, `${k} sigue en el juego`, r.pos && r.info);
    }
    await page.goto(base + '?en=terminal&hora=10', { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await page.click('#play');
    await page.waitForTimeout(4000);
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${out}/${size}-inicio-terminal.png` });
    await page.goto(base + '?en=estadio&hora=10', { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await page.click('#play');
    await page.waitForTimeout(4000);
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${out}/${size}-inicio-estadio.png` });
  }
  check(size, 'sin errores en la consola', errors.length === 0, [...new Set(errors)].slice(0, 6).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
