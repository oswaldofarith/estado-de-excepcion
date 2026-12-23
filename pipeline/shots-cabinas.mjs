// Prueba en Chromium sin pantalla de las cabinas de la Aerovía que pasan por los cables (computadora 1440×900 y
// teléfono 390×844), de día y de noche:
// 1) están, se dibujan (antes three las recortaba y solo se veían los cables), se mueven y cada cable va en un sentido;
// 2) cerca del jugador siempre hay cabinas: junto a las estaciones del centro, Los 4 Mosqueteros y Durán, y bajo la
//    línea en la calle Julián Coronel y en el Malecón;
// 3) capturas del juego tal como se ve (vista de arriba y vista baja) y vistas de la línea desde un costado;
// 4) de noche las ventanas se encienden.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-cabinas.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const note = (size, name, extra) => { results.push({ size, name, ok: true, extra }); console.log(`info [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, arg = null, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const settle = async (page, ms = 3000) => { await waitFor(page, () => window.__gye.world.pending === 0, null, 90000); await page.waitForTimeout(ms); };

// dónde están las cabinas ahora y cuánto se dibuja con y sin ellas
const cabins = (page, advance = 0) => page.evaluate((advance) => {
  const g = window.__gye, c = g.landmarks.aeroCabins;
  if (!c) return null;
  if (advance) c.time = c.time + advance; // adelanta el reloj de las cabinas (no depende de lo lento del navegador de prueba)
  const a = c.mesh.instanceMatrix.array, P = [];
  for (let i = 0; i < c.count; i++) P.push([a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14], a[i * 16], a[i * 16 + 2]]);
  const p = g.player.pos;
  const near = P.filter((q) => Math.hypot(q[0] - p.x, q[2] - p.z) < 160).length;
  // triángulos que se dibujan con la cámara del juego, con las cabinas y sin ellas
  const tri = () => { g.renderer.render(g.scene, g.camera); return [g.renderer.info.render.triangles, g.renderer.info.render.calls]; };
  const [t1, c1] = tri();
  c.mesh.visible = false; c.windows.visible = false;
  const [t0, c0] = tri();
  c.mesh.visible = true; c.windows.visible = true;
  return {
    count: c.count, P, near, tri: t1, drawn: t1 - t0, calls: c1, callsCab: c1 - c0,
    geoTri: c.mesh.geometry.index.count / 3 + c.windows.geometry.index.count / 3,
    glow: c.windows.material.emissiveIntensity, lap: c.route.T, len: c.route.length, low: g.lowView,
    nan: [...a.subarray(0, c.count * 16)].filter((v) => !Number.isFinite(v)).length,
  };
}, advance);
// vista de la línea con una cámara aparte: desde (x, z) + (dx, dy, dz) mirando a (x, y, z)
async function view(page, x, y, z, dx, dy, dz, fov = 50) {
  const data = await page.evaluate(([x, y, z, dx, dy, dz, fov]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(fov, innerWidth / innerHeight, 0.5, 8000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    cam.position.set(x + dx, y + dy, z + dz);
    cam.lookAt(x, y, z);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  }, [x, y, z, dx, dy, dz, fov]);
  return Buffer.from(data.split(',')[1], 'base64');
}
const goto = async (page, x, z) => { await page.evaluate(([x, z]) => { const p = window.__gye.player; p.pos.x = x; p.pos.z = z; }, [x, z]); await settle(page, 3500); };

// puntos bajo la línea (metros del mapa): [nombre, archivo, x, z]
const SPOTS = [
  ['calle Julián Coronel, bajo la línea', 'julian-coronel', -272, -889],
  ['Malecón, junto a Los 4 Mosqueteros', 'malecon', 640, -728],
];
const VIEWS = { pc: { viewport: { width: 1440, height: 900 } }, tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(VIEWS[size]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=aeroviacentro&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), null, 8000);
  await settle(page, 4000);

  const c0 = await cabins(page);
  check(size, 'están las cabinas de la Aerovía', !!c0 && c0.count >= 60, c0 ? `${c0.count} cabinas en un circuito de ${c0.len.toFixed(0)} m (vuelta de ${(c0.lap / 60).toFixed(1)} min)` : 'no hay');
  if (!c0) { await ctx.close(); continue; }
  check(size, 'sin números malos en las posiciones', c0.nan === 0, String(c0.nan));
  check(size, 'se dibujan junto a la estación del centro (antes quedaban recortadas)', c0.drawn >= c0.count * c0.geoTri * 0.99, `${c0.drawn} triángulos de cabinas de ${c0.tri} del cuadro; ${c0.callsCab} llamadas de ${c0.calls}`);
  check(size, 'hay cabinas cerca del jugador en el centro', c0.near >= 3, `${c0.near} a menos de 160 m`);
  // se mueven, hacia adelante, y los dos sentidos llevan las mismas
  const c1 = await cabins(page, 2);
  let moved = 0, back = 0, go = 0, come = 0, jump = 0;
  for (let i = 0; i < c0.count; i++) {
    const a = c0.P[i], b = c1.P[i], dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz);
    if (d > 0.8) moved++;
    if (d > 20) jump++;
    if (dx * a[3] + dz * a[4] < -0.2) back++;
    if (a[3] > 0.3) go++; else if (a[3] < -0.3) come++;
  }
  check(size, 'las cabinas se mueven', moved >= c0.count * 0.97 && !jump, `${moved} de ${c0.count} avanzaron en 2 s; saltos: ${jump}`);
  check(size, 'ninguna va hacia atrás', back === 0, String(back));
  check(size, 'pasan en los dos sentidos', go >= c0.count * 0.3 && Math.abs(go - come) <= 4, `${go} hacia Durán y ${come} hacia el centro`);
  await shot(page, `${out}/${size}-dia-1-centro.png`);

  const tour = async (tag) => {
    for (const [name, file, x, z] of SPOTS) {
      await goto(page, x, z);
      const c = await cabins(page);
      check(size, `${tag}: se ven cabinas en ${name}`, c.near >= 2 && c.drawn >= c.count * c.geoTri * 0.99, `${c.near} a menos de 160 m; ${c.drawn} triángulos de cabinas de ${c.tri}`);
      await shot(page, `${out}/${size}-${tag}-2-${file}.png`);
      if (file === 'julian-coronel') {
        // vista baja (a la altura de la calle): las cabinas contra el cielo
        await page.evaluate(() => window.__gye.setView(true));
        await page.waitForTimeout(3500);
        await shot(page, `${out}/${size}-${tag}-3-${file}-vista-baja.png`);
        const lv = await cabins(page);
        check(size, `${tag}: en la vista baja también se dibujan`, lv.drawn >= lv.count * lv.geoTri * 0.99, `${lv.drawn} triángulos`);
        await page.evaluate(() => window.__gye.setView(false));
        await page.waitForTimeout(2500);
      }
      // la línea vista de costado y desde arriba (cámara aparte)
      fs.writeFileSync(`${out}/${size}-${tag}-4-${file}-costado.jpg`, await view(page, x, 24, z, 20, 14, 95, tel ? 62 : 46));
      if (!tel) fs.writeFileSync(`${out}/${size}-${tag}-5-${file}-a-lo-largo.jpg`, await view(page, x + 60, 26, z, -150, 22, 26, 40));
    }
    // la línea sobre el río Guayas, mirando hacia Durán desde la orilla
    fs.writeFileSync(`${out}/${size}-${tag}-5-rio.jpg`, await view(page, 1000, 33, -676, -260, 2, 56, tel ? 60 : 38));
    for (const [name, key] of [['Los 4 Mosqueteros', 'mosqueteros'], ['Durán', 'duran']]) {
      const f = await page.evaluate((key) => { const f = window.__gye.aeroRide.frames.find((q) => q.stop && q.stop.key === key); return f ? { x: f.x, z: f.z, fx: f.foot.x, fz: f.foot.z, a: f.a } : null; }, key);
      if (!f) { check(size, `está la estación ${name}`, false); continue; }
      await goto(page, f.fx, f.fz);
      const c = await cabins(page);
      // cuántas hay dentro de la sala en este momento
      const inside = c.P.filter((q) => Math.hypot(q[0] - f.x, q[2] - f.z) < 24).length;
      check(size, `${tag}: pasan cabinas por la estación ${name}`, inside >= 2 && c.drawn > 0, `${inside} dentro o entrando; ${c.near} a menos de 160 m`);
      await shot(page, `${out}/${size}-${tag}-6-estacion-${key}.png`);
      if (!tel) for (const [ang, tilt, d, t2] of [[0.8, 0.3, 75, 'a'], [-1.57, 0.1, 46, 'b']]) {
        const a = f.a + ang;
        fs.writeFileSync(`${out}/${size}-${tag}-7-estacion-${key}-${t2}.jpg`, await view(page, f.x, 11, f.z, Math.cos(a) * d * Math.cos(tilt), d * Math.sin(tilt), Math.sin(a) * d * Math.cos(tilt)));
      }
    }
  };
  await tour('dia');
  note(size, 'ventanas de día', `brillo ${c1.glow.toFixed(2)}`);
  if (!tel) {
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    note(size, 'cuadros por segundo (swiftshader, no es la velocidad real)', fps.toFixed(1));
  }
  // cuánto tarda en acomodarlas en cada cuadro
  const cost = await page.evaluate(() => {
    const c = window.__gye.landmarks.aeroCabins, t0 = performance.now();
    for (let i = 0; i < 200; i++) c.time = c.time + 0.016;
    return (performance.now() - t0) / 200;
  });
  check(size, 'acomodar las cabinas en un cuadro cuesta menos de 0,5 ms', cost < 0.5, `${cost.toFixed(3)} ms`);

  // de noche
  await page.evaluate(() => { const d = window.__gye.daynight; d.skip(((21.5 - d.hour) % 24 + 24) % 24); });
  await page.waitForTimeout(4000);
  const cn = await cabins(page);
  check(size, 'de noche las ventanas de las cabinas se encienden', cn.glow > 0.5, `brillo ${cn.glow.toFixed(2)}`);
  await tour('noche');
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.txt`, results.map((r) => `${r.ok ? 'ok   ' : 'FALLA'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
