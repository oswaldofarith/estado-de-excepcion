// Capturas de seminario.js en un Chromium sin pantalla, en computadora y teléfono: va al Parque Seminario, espera que se
// arme, toma la vista del juego y vistas de la fachada de la Catedral, la portada, el rosetón, las torres, el ábside, el
// parque con el monumento a Bolívar, la estatua de cerca, el Unipark Hotel, desde arriba y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-seminario.mjs capturas
// Con BASE=<dirección del juego publicado> prueba el juego publicado.
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
// vistas fijas (x, altura sobre el suelo, z), sacadas de los marcos de seminario.js
const VIEWS = [{"name":"fachada","eye":[28,10,333],"look":[-30,18,318]},{"name":"portada","eye":[-8,3,327],"look":[-20.5,8,323.5]},{"name":"torres","eye":[-2,6,335],"look":[-21,36,321]},{"name":"aerea","eye":[110,120,430],"look":[-10,10,315]},{"name":"abside","eye":[-150,60,260],"look":[-60,15,320]},{"name":"parque","eye":[75,14,380],"look":[25,2,325]},{"name":"bolivar","eye":[46,8,326],"look":[34.5,9.5,331]},{"name":"bolivar-frente","eye":[44,9,333],"look":[34.5,10,331]},{"name":"unipark","eye":[42,14,350],"look":[52,24,285]},{"name":"unicentro","eye":[30,3,305],"look":[55,6,282]}];
async function shot(page, V) {
  const data = await page.evaluate((V) => {
    const g = window.__gye, s = g.landmarks.north.sites.find((q) => q.key === 'seminario');
    const T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    const y0 = s.obj ? s.obj.position.y : 0;
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    cam.position.set(V.eye[0], y0 + V.eye[1], V.eye[2]);
    cam.lookAt(V.look[0], y0 + V.look[1], V.look[2]);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, V);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=parqueseminario&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  const ok = await page.evaluate(() => {
    const g = window.__gye, i = g.landmarks.info.find((y) => y.key === 'seminario');
    if (!i) return false;
    g.player.heading = Math.atan2(i.z - g.player.pos.z, i.x - g.player.pos.x);
    return true;
  });
  check(size, '?en=parqueseminario existe', ok);
  if (!ok) { await ctx.close(); continue; }
  check(size, 'se arma el Seminario', await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'seminario'); return s && s.obj; }, 40000));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  const info = await page.evaluate(() => {
    const g = window.__gye, p = g.player.pos, r = {};
    for (const k of ['catedral', 'seminario', 'bolivar', 'unipark']) { const i = g.landmarks.info.find((x) => x.key === k); r[k] = i ? { name: i.name, d: Math.hypot(i.x - p.x, i.z - p.z) } : null; }
    const s = g.landmarks.north.sites.find((q) => q.key === 'seminario');
    let tris = 0; if (s && s.obj) s.obj.traverse((m) => { if (m.isMesh && m.geometry.index) tris += m.geometry.index.count / 3; });
    return { r, tris, blocked: typeof g.world.blocked === 'function' ? g.world.blocked(g.landmarks.info.find((x) => x.key === 'seminario').x, g.landmarks.info.find((x) => x.key === 'seminario').z) : null };
  });
  for (const [k, v] of Object.entries(info.r)) check(size, 'está en el mapa: ' + k, v && v.d < 150, v ? `${v.name} a ${v.d.toFixed(0)} m del jugador` : '');
  results.push({ size, name: 'triángulos del Seminario', ok: true, extra: String(Math.round(info.tris)) });
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  for (const V of VIEWS) if (!tel || ['fachada', 'bolivar', 'unipark', 'aerea'].includes(V.name)) fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V));
  if (!tel) {
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    for (const n of ['fachada', 'parque', 'unipark']) fs.writeFileSync(`${out}/${size}-noche-${n}.png`, await shot(page, VIEWS.find((v) => v.name === n)));
    await page.evaluate(() => window.__gye.daynight.skip(-10));
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo (swiftshader)', ok: true, extra: fps.toFixed(1) });
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  // el otro punto de partida: frente al Unipark
  await page.goto(base + sep + 'en=unipark&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  await page.evaluate(() => { const g = window.__gye, i = g.landmarks.info.find((y) => y.key === 'unipark'); if (i) g.player.heading = Math.atan2(i.z - g.player.pos.z, i.x - g.player.pos.x); });
  await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'seminario'); return s && s.obj && window.__gye.world.pending === 0; }, 60000);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/${size}-juego-unipark.png` });
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
