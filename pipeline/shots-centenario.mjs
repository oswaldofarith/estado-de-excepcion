// Capturas de centenario.js en un Chromium sin pantalla, en computadora y teléfono: va al Parque Centenario, espera que
// se arme, toma la vista del juego y vistas de la Columna de los Próceres (de frente, la base, el fuste y la cima), de
// cada estatua de los accesos, de la Fuente de los Leones, desde arriba y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-centenario.mjs capturas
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
// vistas fijas (x, altura sobre el suelo, z), sacadas del marco de centenario.js
const VIEWS = [{"name":"frente","eye":[-416.7,4,-191.4],"look":[-473.2,13,-204.8]},{"name":"columna","eye":[-449.2,12,-208],"look":[-473.2,16,-204.8]},{"name":"cima","eye":[-463.1,25,-207],"look":[-473.2,25,-204.8]},{"name":"base","eye":[-463.1,3,-193.4],"look":[-473.2,4,-204.8]},{"name":"aerea","eye":[-410.4,70,-102.1],"look":[-476.1,0,-195.2]},{"name":"aurigas","eye":[-379.2,4,-180.4],"look":[-397.4,3.5,-185.9]},{"name":"auriga","eye":[-388.3,4.5,-188.4],"look":[-397.4,4.5,-185.9]},{"name":"cronos","eye":[-535.8,3.5,-239.5],"look":[-525.3,3.5,-234.2]},{"name":"hermes","eye":[-466.7,3.5,-291.7],"look":[-468.7,3.5,-279.8]},{"name":"aplicadas","eye":[-474.6,3.5,-90.2],"look":[-473.5,3.5,-101.2]},{"name":"fuente","eye":[-504.6,4,-149.6],"look":[-522.3,1.5,-141.2]},{"name":"paseo","eye":[-424.8,2,-192.2],"look":[-473.2,10,-204.8]}];
async function shot(page, V) {
  const data = await page.evaluate((V) => {
    const g = window.__gye, s = g.landmarks.north.sites.find((q) => q.key === 'centenario');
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
  await page.goto(base + sep + 'en=centenario&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  const ok = await page.evaluate(() => {
    const g = window.__gye, i = g.landmarks.info.find((y) => y.key === 'centenario');
    if (!i) return false;
    g.player.heading = Math.atan2(i.z - g.player.pos.z, i.x - g.player.pos.x);
    return true;
  });
  check(size, '?en=centenario existe', ok);
  if (!ok) { await ctx.close(); continue; }
  check(size, 'se arma el Parque Centenario', await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'centenario'); return s && s.obj; }, 40000));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  const info = await page.evaluate(() => {
    const g = window.__gye, p = g.player.pos, r = {};
    for (const k of ['centenario', 'proceres', 'aurigas', 'cronos', 'hermes', 'artesaplicadas']) { const i = g.landmarks.info.find((x) => x.key === k); r[k] = i ? { name: i.name, d: Math.hypot(i.x - p.x, i.z - p.z) } : null; }
    const s = g.landmarks.north.sites.find((q) => q.key === 'centenario');
    let tris = 0; if (s && s.obj) s.obj.traverse((m) => { if (m.isMesh && m.geometry.index) tris += m.geometry.index.count / 3; });
    return { r, tris, blocked: typeof g.world.blocked === 'function' ? g.world.blocked(g.landmarks.info.find((x) => x.key === 'centenario').x, g.landmarks.info.find((x) => x.key === 'centenario').z) : null };
  });
  for (const [k, v] of Object.entries(info.r)) check(size, 'está en el mapa: ' + k, v && v.d < (k === 'centenario' || k === 'proceres' ? 60 : 140), v ? `${v.name} a ${v.d.toFixed(0)} m del jugador` : '');
  results.push({ size, name: 'triángulos del parque', ok: true, extra: String(Math.round(info.tris)) });
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  for (const V of VIEWS) if (!tel || ['frente', 'columna', 'aurigas', 'aerea'].includes(V.name)) fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V));
  if (!tel) {
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    for (const n of ['frente', 'columna']) fs.writeFileSync(`${out}/${size}-noche-${n}.png`, await shot(page, VIEWS.find((v) => v.name === n)));
    await page.evaluate(() => window.__gye.daynight.skip(-10));
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo (swiftshader)', ok: true, extra: fps.toFixed(1) });
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  // otros puntos de partida: los Aurigas y Hermes
  for (const k of ['aurigas', 'hermes']) {
    await page.goto(base + sep + 'en=' + k + '&hora=10', { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    if (tel) await page.tap('#play'); else await page.click('#play');
    await page.waitForTimeout(4000);
    await page.evaluate((k) => { const g = window.__gye, i = g.landmarks.info.find((y) => y.key === k); if (i) g.player.heading = Math.atan2(i.z - g.player.pos.z, i.x - g.player.pos.x); }, k);
    await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'centenario'); return s && s.obj && window.__gye.world.pending === 0; }, 60000);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${out}/${size}-juego-${k}.png` });
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
