// Capturas del memorial a Jaime Roldós y Martha Bucaram (src/roldos.js) en un Chromium sin pantalla, en computadora y
// teléfono: entra por ?en=roldos, revisa que el memorial se arme, que el monumento inventado de antes ya no esté, que
// se pueda caminar por el camino y que las piezas sean sólidas, y toma las vistas de las fotos de referencia, de día
// y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-roldos.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// el marco del memorial (src/roldos.js): u a lo largo del camino hacia las velas, v a la derecha de quien entra
const R0 = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8')).north3.roldos;
const O = [R0.x - 0.9, R0.z - 0.2], TL = Math.hypot(0.907, 0.421), TX = 0.907 / TL, TZ = -0.421 / TL, NX = -TZ, NZ = TX;
const W = (u, v) => [O[0] + u * TX + v * NX, O[1] + u * TZ + v * NZ];
// vistas: desde (u, v, alto) hacia (u, v, alto)
const views = [
  { name: 'frente', from: [-31, 0.3, 1.9], to: [-19, 0, 2.6], tel: true },
  { name: 'figuras', from: [-26.6, 0.2, 1.7], to: [-21.9, 0, 1.3], fov: 42, tel: true },
  { name: 'figuras-lado', from: [-25.2, -3.2, 1.6], to: [-21.9, 0.1, 1.3], fov: 42 },
  { name: 'placa', from: [-22.6, -3.4, 1.3], to: [-19.9, -1.9, 0.8], fov: 42 },
  { name: 'camino', from: [-15.5, 0, 1.8], to: [15, 0, 6] },
  { name: 'velas', from: [33, 0, 1.7], to: [14, 0, 6], tel: true },
  { name: 'lado', from: [-14, 24, 1.8], to: [2, 0, 4] },
  { name: 'calle', from: [-58, 6, 3], to: [0, 0, 5], tel: true },
  { name: 'dron', from: [-45, 38, 48], to: [0, 0, 0], tel: true },
  { name: 'aerea', from: [0, 0.5, 105], to: [0, 0, 0] },
];
const nightViews = ['frente', 'figuras', 'velas', 'lado', 'calle', 'dron'];
const KEY = 'roldos';

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function shot(page, V) {
  const data = await page.evaluate(([f, t, fov, o]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(fov, innerWidth / innerHeight, 0.3, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y0 = g.suelo.heightAt(o[0], o[1]);
    cam.position.set(f[0], y0 + f[2], f[1]);
    cam.lookAt(t[0], y0 + t[2], t[1]);
    // el personaje no sale en las vistas (llega justo al punto desde donde se toma la del frente)
    const pm = g.player.mesh, pv = pm ? pm.visible : false;
    if (pm) pm.visible = false;
    g.renderer.render(g.scene, cam);
    if (pm) pm.visible = pv;
    return g.renderer.domElement.toDataURL('image/png');
  }, [[...W(V.from[0], V.from[1]), V.from[2]], [...W(V.to[0], V.to[1]), V.to[2]], V.fov || 55, O]);
  return Buffer.from(data.split(',')[1], 'base64');
}
async function enter(page, tel, key) {
  await page.goto(base + sep + 'en=' + key + '&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  if (await closeTalk(page)) await page.waitForTimeout(1000);
  return page.evaluate(() => { const p = window.__gye.player.pos; return [p.x, p.z]; });
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  // la máquina de pruebas tiene pocos núcleos y el juego la toma por un equipo modesto: en «pc» se pide la versión completa
  if (!tel) await page.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const p1 = await enter(page, tel, KEY), d1 = W(-29.5, 0.4);
  const dd1 = Math.hypot(p1[0] - d1[0], p1[1] - d1[1]);
  check(size, '?en=roldos empieza en la explanada, frente a las dos figuras', dd1 < 8, `en ${p1.map((v) => v.toFixed(1))} · a ${dd1.toFixed(1)} m del punto de llegada`);
  check(size, 'se arma el memorial', await waitFor(page, (k) => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === k); return s && s.obj; }, 180000, KEY));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  // por dónde se camina y qué es sólido
  const free = [[0, 0], [-15, 0], [8, 0], [-21.9, 2.2], [-27, 0], [0, 12], [19.2, 0]].map(([u, v]) => W(u, v));
  // un círculo en el centro de cada pieza, algo más grande que ella: tiene que chocar con sus bordes
  const hard = [[11.5, 1.4, 0.6], [11.5, -4.2, 0.6], [4.2, 9, 0.6], [-3.3, -2, 0.6], [-11.1, 2.3, 0.6], [-19.2, -1.9, 1.05], [-19.2, 5.7, 1.05], [19.2, 5, 0.6], [19.2, -5, 0.6], [-21.9, -0.62, 0.5], [-21.82, 0.62, 0.5]].map(([u, v, r]) => [...W(u, v), r]);
  const st = await page.evaluate(([free, hard, KEY]) => {
    const g = window.__gye;
    const hit = ([x, z, r = 0.3]) => { const o = g.world.collide({ x, z }, r, { x: 0, z: 0, hit: false }); return !!(o && (o.hit || Math.hypot(o.x, o.z) > 1e-4)); };
    const info = g.landmarks.info.filter((i) => i.key === KEY);
    const r = { free: free.map(hit), hard: hard.map(hit), info: info.length, name: info[0] && info[0].name, sites: g.landmarks.north.sites.filter((y) => y.key === KEY).length, tris: 0, meshes: 0, bad: 0, top: 0,
      hour: g.daynight.hour, low: !!g.landmarks.north.lowSpec, heading: g.player.heading, px: g.player.pos.x, pz: g.player.pos.z };
    const s = g.landmarks.north.sites.find((y) => y.key === KEY);
    if (s && s.obj) s.obj.traverse((m) => { if (!m.isMesh) return; r.meshes++; const p = m.geometry.attributes.position; r.tris += (m.geometry.index ? m.geometry.index.count : p.count) / 3; for (let i = 0; i < p.array.length; i++) { if (!Number.isFinite(p.array[i])) r.bad++; else if (i % 3 === 1 && !m.isInstancedMesh) r.top = Math.max(r.top, p.array[i]); }
      const nn = m.geometry.attributes.normal; if (nn) for (let i = 0; i < nn.count; i++) if (!(Math.hypot(nn.getX(i), nn.getY(i), nn.getZ(i)) > 0.5)) r.bad++; });
    r.tris = Math.round(r.tris); r.y0 = g.suelo.heightAt(s.x, s.z);
    return r;
  }, [free, hard, KEY]);
  check(size, 'se puede caminar por el camino, la explanada y el césped', !st.free.some(Boolean), st.free.join());
  check(size, 'las velas, los pilares, las columnas, los templetes y las figuras son sólidos', st.hard.every(Boolean), st.hard.join());
  check(size, 'el memorial está una sola vez en la lista de lugares, con su nombre nuevo', st.info === 1 && st.sites === 1 && /Martha Bucaram/.test(st.name || ''), `${st.name}`);
  check(size, 'el modelo no tiene valores rotos y las velas llegan a su altura', st.bad === 0 && st.tris > 3000 && Math.abs(st.top - st.y0 - 13) < 0.5, `${st.meshes} mallas · ${st.tris} triángulos · punto más alto ${(st.top - st.y0).toFixed(2)} m · versión ${st.low ? 'modesta' : 'completa'}`);
  // al llegar, el personaje mira hacia el memorial
  const toC = Math.atan2(O[1] - st.pz, O[0] - st.px), dh = Math.abs(Math.atan2(Math.sin(st.heading - toC), Math.cos(st.heading - toC)));
  check(size, 'al llegar, el personaje mira hacia el memorial', dh < 0.5, `giro de diferencia ${dh.toFixed(2)} rad`);
  // la pantalla del juego tal como la ve quien juega (con los efectos de imagen): no puede salir vacía
  const seen = async (name) => {
    const buf = await page.screenshot({ path: `${out}/${size}-${name}.png` });
    return page.evaluate(async (b64) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
      const c = document.createElement('canvas'); c.width = 80; c.height = 80;
      const x = c.getContext('2d'); x.drawImage(im, im.width * 0.3, im.height * 0.35, im.width * 0.4, im.height * 0.35, 0, 0, 80, 80);
      const d = x.getImageData(0, 0, 80, 80).data; let m = 0, q = 0; const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; m += l; q += l * l; }
      return Math.sqrt(Math.max(0, q / n - (m / n) ** 2));
    }, buf.toString('base64'));
  };
  const dev = await seen('juego');
  check(size, 'la pantalla del juego muestra la ciudad al llegar', dev > 6, `variación ${dev.toFixed(1)}`);
  for (const V of views) { if (tel && !V.tel) continue; fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V)); }

  // ---- de noche ----
  await page.evaluate(() => window.__gye.daynight.skip(11)); // las 9 de la noche
  await page.waitForTimeout(4000);
  await closeTalk(page);
  const night = await page.evaluate((KEY) => {
    const g = window.__gye; let glow = 0, wash = 0, pools = 0;
    const s = g.landmarks.north.sites.find((y) => y.key === KEY);
    if (s && s.obj) s.obj.traverse((m) => { if (!m.isMesh) return; if (m.isInstancedMesh) { pools += m.count; return; } if (!m.material.emissive || m.material.transparent) return; if (m.material.customProgramCacheKey && /roldos-luz/.test(m.material.customProgramCacheKey())) wash++; else if (m.material.emissiveIntensity > 0.5) glow++; });
    return { hour: +g.daynight.hour.toFixed(2), glow, wash, pools };
  }, KEY);
  check(size, 'de noche se prenden los reflectores y el memorial queda bañado de luz', night.glow >= 1 && night.wash >= 1 && night.pools > 5 && (night.hour > 19 || night.hour < 5), JSON.stringify(night));
  const devN = await seen('juego-noche');
  check(size, 'la pantalla del juego muestra la ciudad de noche', devN > 6, `variación ${devN.toFixed(1)}`);
  for (const V of views) { if (!nightViews.includes(V.name) || (tel && !V.tel)) continue; fs.writeFileSync(`${out}/${size}-${V.name}-noche.png`, await shot(page, V)); }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
