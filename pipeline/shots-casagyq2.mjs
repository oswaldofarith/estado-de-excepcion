// Capturas de la casa de Guayas y Quil 2 (src/casagyq2.js) en un Chromium sin pantalla, en computadora y teléfono,
// de día y de noche: entra por ?en=casagyq2, revisa que se arme con el modelo que toca y que las paredes detengan.
// Uso (con el juego en http://localhost:4173/): SIZES=pc,tel node pipeline/shots-casagyq2.mjs capturas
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
const PARTE = process.env.PARTE || '';
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// el marco: s por la Rumiñahui (a la derecha de quien mira la fachada), t alejándose de la calle (src/casagyq2.js)
const A = [193.8, 9562.1], U = [0.82578, 0.56399], N = [U[1], -U[0]], S0 = 37.5, T0 = 5.8;
const W = (s, t) => [A[0] + U[0] * s + N[0] * t, A[1] + U[1] * s + N[1] * t];
// vistas: desde (s, t, alto) hacia (s, t, alto)
const views = [
  { name: 'frente', from: [37.5, -11.5, 6], to: [37.5, 6, 6] },
  { name: 'izquierda', from: [27, -4.6, 1.7], to: [37.4, 7, 5] },
  { name: 'derecha', from: [48, -4.6, 1.7], to: [37.6, 7, 5] },
  { name: 'porton', from: [36.2, 0, 1.7], to: [36.6, 6, 1.9] },
  { name: 'arriba', from: [25, -13, 21], to: [37.5, 13, 5] },
  { name: 'atras', from: [23, 38, 19], to: [37.5, 14, 6] },
  { name: 'cuadra', from: [4, -1, 2.2], to: [38, 5, 5] },
];

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function shot(page, V) {
  const data = await page.evaluate(([f, t]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.3, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y0 = g.player.pos.y || 0, hy = () => y0;
    cam.position.set(f[0], hy(f[0], f[1]) + f[2], f[1]);
    cam.lookAt(t[0], hy(t[0], t[1]) + t[2], t[1]);
    g.renderer.render(g.scene, cam); g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [[...W(V.from[0], V.from[1]), V.from[2]], [...W(V.to[0], V.to[1]), V.to[2]]]);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of (process.env.SIZES || 'pc,tel').split(',')) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  // la máquina de pruebas tiene 4 núcleos y el juego la toma por modesta: así se prueba la versión completa
  if (!tel) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 8 }));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=casagyq2&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  if (await closeTalk(page)) await page.waitForTimeout(1000);
  const [cx, cz] = W(S0, T0 + 9.8);
  const st = await page.evaluate(([cx, cz]) => {
    const g = window.__gye, p = g.player.pos;
    g.player.heading = Math.atan2(cz - p.z, cx - p.x);
    return { pos: [p.x, p.z], d: Math.hypot(p.x - cx, p.z - cz) };
  }, [cx, cz]);
  check(size, '?en=casagyq2 empieza frente a la casa', st.d < 40, `en ${st.pos.map((v) => v.toFixed(1))} · a ${st.d.toFixed(1)} m`);
  const niveles = tel ? 1 : 2;
  const t0m = Date.now(), armada = await waitFor(page, (n) => {
    const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'casa-gyq2'), l = s && s.obj && s.obj.children.find((o) => o.isLOD);
    return l && l.levels.length === n && l.levels.every((v) => v.object.material.map.image);
  }, 150000, niveles);
  const que = await page.evaluate(() => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'casa-gyq2'), l = s && s.obj && s.obj.children.find((o) => o.isLOD); return [!!(s && s.obj), l ? l.levels.map((v) => v.distance + ':' + v.object.geometry.index.count / 3) : null, window.__gye.world.pending]; });
  check(size, tel ? 'se arma la casa, con el modelo ligero' : 'se arma la casa, con el modelo de cerca y el de lejos', armada, `${JSON.stringify(que)} en ${Math.round((Date.now() - t0m) / 1000)} s`);
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  // caminar contra las paredes por los cuatro lados: 20 m en pasos de 10 cm; uno se queda afuera
  const lados = [['frente', 36.5, 2, 36.5, 22], ['izquierda', 30.5, 14, 50.5, 14], ['derecha (adelante)', 44.5, 11, 24.5, 11], ['frente derecha', 40, 2, 40, 22]];
  for (const [n, s0, t0, s1, t1] of lados) {
    const r = await page.evaluate(([a, b]) => {
      const w = window.__gye.world, p = { x: a[0], z: a[1], y: 0 }, L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L * 0.1, dz = (b[1] - a[1]) / L * 0.1;
      for (let i = 0; i < L * 10; i++) { p.x += dx; p.z += dz; w.collide(p, 0.4, { hit: false }); }
      return [p.x, p.z];
    }, [W(s0, t0), W(s1, t1)]);
    const dx = r[0] - A[0], dz = r[1] - A[1], s = dx * U[0] + dz * U[1], t = dx * N[0] + dz * N[1];
    check(size, `la pared detiene: ${n}`, !(Math.abs(s - S0) < 4 && t > T0 && t < T0 + 19.6), `queda en s ${s.toFixed(1)}, t ${t.toFixed(1)}`);
  }
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  const tomar = async (suf, cuales) => { for (const V of views) if (!cuales || cuales.includes(V.name)) fs.writeFileSync(`${out}/${size}-${V.name}${suf}.png`, await shot(page, V)); };
  // PARTE=dia|noche reparte las capturas en dos corridas (en computadora, sin tarjeta de video, cada una tarda)
  if (PARTE !== 'noche') {
    await tomar('', tel ? ['frente', 'izquierda', 'porton', 'arriba'] : null);
  }
  if (PARTE !== 'dia') {
    // en la tarde el sol le da de frente
    await page.evaluate(() => window.__gye.daynight.skip(5.5));
    await page.waitForTimeout(1500);
    await tomar('-tarde', tel ? ['izquierda'] : ['frente', 'arriba']);
    await page.evaluate(() => window.__gye.daynight.skip(4.5));
    await page.waitForTimeout(1500);
    await tomar('-noche', tel ? ['izquierda'] : ['frente', 'izquierda', 'porton']);
    await page.screenshot({ path: `${out}/${size}-juego-noche.png` });
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
