// Capturas del Monumento a los Héroes del Cenepa (src/cenepa.js) en un Chromium sin pantalla, en computadora y
// teléfono: entra por ?en=cenepa, revisa que la torre, el grupo de bronce y el muro se armen, que se suba por las
// gradas y que la torre no se atraviese, y toma las vistas de las fotos de referencia, de día y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-cenepa.mjs capturas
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

// el marco del lugar (src/cenepa.js): u de la torre hacia la plaza, v hacia el sur; la torre va en u = -16,75
const A = [-646.5, -6575.5], N = [-661.2, -6577.9], L = Math.hypot(A[0] - N[0], A[1] - N[1]), FX = (A[0] - N[0]) / L, FZ = (A[1] - N[1]) / L;
const W = (u, v) => [A[0] + u * FX - v * FZ, A[1] + u * FZ + v * FX];
// vistas: desde (u, v, alto) hacia (u, v, alto)
const views = [
  { name: 'frente', from: [9, -1, 2.2], to: [-16.7, 0, 7.5], tel: true },
  { name: 'oblicua', from: [21, -24, 2.4], to: [-12, 2, 6], tel: true },
  { name: 'bronce', from: [-5, 11, 10.5], to: [-16.7, 0, 15.3], tel: true },
  { name: 'bronce-frente', from: [-3, -2, 8], to: [-16.7, 0, 15] },
  { name: 'muro', from: [-1, 0, 2], to: [-14, 15, 2.2], tel: true },
  { name: 'muro-norte', from: [-1, 0, 2], to: [-14, -15, 2.2] },
  { name: 'gradas', from: [9, 17, 1.8], to: [-8, -6, 1.5] },
  { name: 'atras', from: [-40, -20, 7], to: [-16, 0, 7] },
  { name: 'plaza', from: [44, 8, 9], to: [-10, 0, 3], tel: true },
  { name: 'dron', from: [40, 34, 34], to: [-4, 0, 3], tel: true },
  { name: 'aerea', from: [17, 1, 92], to: [16.8, 1, 0] },
];
const nightViews = ['frente', 'oblicua', 'bronce', 'muro', 'plaza', 'dron'];
const SITES = ['cenepa'];

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function shot(page, V) {
  const data = await page.evaluate(([f, t]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.3, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y0 = g.suelo.heightAt(-620, -6571);
    cam.position.set(f[0], y0 + f[2], f[1]);
    cam.lookAt(t[0], y0 + t[2], t[1]);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [[...W(V.from[0], V.from[1]), V.from[2]], [...W(V.to[0], V.to[1]), V.to[2]]]);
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

for (const size of (process.env.EQUIPO || 'pc,tel').split(',')) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  // la máquina de pruebas tiene pocos núcleos y el juego la toma por un equipo modesto: en «pc» se pide la versión completa
  if (!tel) await page.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const p1 = await enter(page, tel, 'cenepa'), d1 = W(-16.75, 0);
  const dd1 = Math.hypot(p1[0] - d1[0], p1[1] - d1[1]);
  check(size, '?en=cenepa empieza en la plaza, frente a la torre', dd1 < 45, `en ${p1.map((v) => v.toFixed(1))} · a ${dd1.toFixed(1)} m de la torre`);
  const st = await page.evaluate(() => {
    const g = window.__gye;
    return { info: g.landmarks.info.filter((i) => i.key === 'cenepa').length, sites: g.landmarks.north.sites.filter((y) => y.key === 'cenepa').length, roldos: g.landmarks.info.filter((i) => /rold/i.test(i.key)).length };
  });
  check(size, 'un solo monumento en la lista de lugares', st.info === 1 && st.sites === 1, JSON.stringify(st));
  for (const k of SITES) check(size, 'se arma ' + k, await waitFor(page, (k) => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === k); return s && s.obj; }, 180000, k));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  // a pie: las gradas suben a la plataforma; la torre y el muro no se atraviesan
  const pts = [W(9, 3), W(1.65, 3), W(0.55, 3), W(-6, 3)], tower = [W(-14.9, 0.5), W(-19, 4.9), W(-19, -4.9)], wall = [0.9, -0.9].map((t) => W(-19.6 * Math.cos(t), 19.6 * Math.sin(t)));
  await page.evaluate(([x, z]) => { const p = window.__gye.player.pos; p.x = x; p.z = z; }, W(5, 3));
  await waitFor(page, ([p, q]) => { const g = window.__gye.suelo.groundY; return g(p[0], p[1], 0.4) - g(q[0], q[1], 0.4) > 0.2; }, 60000, [pts[3], pts[0]]);
  const walk = await page.evaluate(([pts, tower, wall]) => {
    const g = window.__gye, hit = ([x, z]) => { const o = {}; g.world.collide({ x, y: 0, z }, 0.45, o); return !!o.hit; };
    let ref = 0.1; const hs = pts.map(([x, z]) => { ref = g.suelo.groundY(x, z, ref); return +ref.toFixed(3); });
    return { hs, free: pts.map((p) => !hit(p)), tower: tower.map(hit), wall: wall.map(hit) };
  }, [pts, tower, wall]);
  check(size, 'las tres gradas suben a la plataforma', walk.hs[0] < walk.hs[1] && walk.hs[1] < walk.hs[2] && walk.hs[2] < walk.hs[3], walk.hs.join(' · '));
  check(size, 'la plaza y las gradas quedan libres', walk.free.every(Boolean), walk.free.join());
  check(size, 'la torre y el muro no se atraviesan', walk.tower.every(Boolean) && walk.wall.every(Boolean), JSON.stringify([walk.tower, walk.wall]));
  // la gente de la calle pasea por la plaza baja, no hundida en la plataforma
  const gente = await page.evaluate(([c, f]) => {
    const g = window.__gye, w = g.world, T = g.traffic;
    const dentro = (x, z) => { const dx = x - c[0], dz = z - c[1], u = dx * f[0] + dz * f[1]; return u < 2.2 && Math.hypot(dx, dz) < 21.8; };
    const peds = T && T.peds ? T.peds : null;
    return { corta: !!(w.walkCut && w.walkCut(c[0] + 12 * f[0], c[1] + 12 * f[1], c[0] - 8 * f[0], c[1] - 8 * f[1])), pisos: [-6, 0.5, 1.6, 9, 60].map((u) => +w.pisoY(c[0] + u * f[0], c[1] + u * f[1]).toFixed(2)).join(), libre: !(w.walkCut && w.walkCut(c[0] + 12 * f[0], c[1] + 12 * f[1], c[0] + 28 * f[0], c[1] + 28 * f[1])), peatones: peds && peds.length, enPlataforma: peds && peds.filter((p) => dentro(p.pos.x, p.pos.z)).length };
  }, [A, [FX, FZ]]);
  check(size, 'los peatones van por la plaza baja y no por la plataforma', gente.corta && gente.libre && gente.pisos === '0.45,0.3,0.15,0.1,0' && !gente.enPlataforma, JSON.stringify(gente));
  const day = await page.evaluate((SITES) => {
    const g = window.__gye, r = { tris: 0, meshes: 0, bad: 0, hour: g.daynight.hour, low: !!g.landmarks.north.lowSpec, q: g.world.facadeQ };
    for (const k of SITES) {
      const s = g.landmarks.north.sites.find((y) => y.key === k); if (!s || !s.obj) continue;
      s.obj.traverse((m) => { if (!m.isMesh) return; r.meshes++; const p = m.geometry.attributes.position; r.tris += (m.geometry.index ? m.geometry.index.count : p.count) / 3; for (let i = 0; i < p.array.length; i += 31) if (!Number.isFinite(p.array[i])) r.bad++; const e = m.matrixWorld.elements; if (m.material.uniforms && m.material.uniforms.uTint && Math.hypot(e[12] - m.parent.children[0].matrixWorld.elements[12], e[14] - m.parent.children[0].matrixWorld.elements[14]) > 0.001) r.bad++; });
    }
    r.tris = Math.round(r.tris);
    return r;
  }, SITES);
  check(size, 'el modelo no tiene valores rotos', day.bad === 0 && day.tris > 3000, `${day.meshes} mallas · ${day.tris} triángulos · versión ${day.low ? 'modesta' : 'completa'} (calidad ${day.q})`);
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  for (const V of views) { if (tel && !V.tel) continue; fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V)); }

  // ---- de noche ----
  await page.evaluate(() => window.__gye.daynight.skip(11)); // las 9 de la noche
  await page.waitForTimeout(4000);
  await closeTalk(page);
  const night = await page.evaluate((SITES) => {
    const g = window.__gye; let glow = 0, flood = 0;
    for (const k of SITES) { const s = g.landmarks.north.sites.find((y) => y.key === k); if (s && s.obj) s.obj.traverse((m) => { if (!m.isMesh) return; if (m.material.emissive && m.material.emissiveIntensity > 0.5) glow++; if (m.material.uniforms && m.material.uniforms.uNight && m.material.visible) flood++; }); }
    return { hour: +g.daynight.hour.toFixed(2), glow, flood };
  }, SITES);
  check(size, 'de noche se prenden los faroles y los reflectores de la torre', night.glow >= 1 && night.flood >= 1 && (night.hour > 19 || night.hour < 5), JSON.stringify(night));
  await page.screenshot({ path: `${out}/${size}-juego-noche.png` });
  for (const V of views) { if (!nightViews.includes(V.name) || (tel && !V.tel)) continue; fs.writeFileSync(`${out}/${size}-${V.name}-noche.png`, await shot(page, V)); }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
