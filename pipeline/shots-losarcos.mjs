// Capturas de Los Arcos Plaza y Los Arcos Plaza 2 (src/losarcos.js) en un Chromium sin pantalla, en computadora y
// teléfono: entra por ?en=losarcosplaza y ?en=losarcosplaza2, revisa que los dos edificios se armen, que el bloque
// genérico de la manzana y las casas de relleno ya no estén, que el Del Portal siga en su sitio, y toma las vistas de
// las fotos de referencia, de día y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-losarcos.mjs capturas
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

// el marco de la manzana (src/losarcos.js): s hacia la calle Julhes (este), t hacia la Av. Los Arcos (sur)
const O = [1976, -5690], ANG = (2.2 * Math.PI) / 180, CA = Math.cos(ANG), SA = Math.sin(ANG);
const W = (s, t) => [O[0] + s * CA - t * SA, O[1] + s * SA + t * CA];
// vistas: desde (s, t, alto) hacia (s, t, alto)
const views = [
  { name: 'este', from: [150, 10, 70], to: [5, 0, 12], tel: true },
  { name: 'sureste', from: [110, 120, 45], to: [0, 10, 12], tel: true },
  { name: 'frente-sur', from: [-4, 100, 9], to: [-2, 34, 13] },
  { name: 'esquina', from: [62, 78, 5], to: [25, 40, 12], tel: true },
  { name: 'plaza2', from: [85, -5, 22], to: [18, -22, 13], tel: true },
  { name: 'noreste', from: [100, -110, 50], to: [5, -20, 12] },
  { name: 'oeste', from: [-110, -10, 60], to: [0, 0, 10] },
  { name: 'calle', from: [56, 25, 1.7], to: [20, 0, 11] },
  { name: 'pasaje', from: [36, 10, 1.7], to: [-8, 8, 6] },
  { name: 'aerea', from: [5, 32, 230], to: [5, 0, 0] },
];
const nightViews = ['este', 'sureste', 'esquina', 'plaza2', 'calle'];
const SITES = ['los-arcos-plaza', 'los-arcos-plaza-2'];

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function shot(page, V) {
  const data = await page.evaluate(([f, t]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.3, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y0 = g.suelo.heightAt(1976, -5690);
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

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  // la máquina de pruebas tiene pocos núcleos y el juego la toma por un equipo modesto: en «pc» se pide la versión completa
  if (!tel) await page.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // ?en=losarcosplaza2 primero (solo el punto de partida), y luego ?en=losarcosplaza para todo lo demás
  if (!tel) {
    const p2 = await enter(page, tel, 'losarcosplaza2'), d2 = W(40, -17);
    const dd = Math.hypot(p2[0] - d2[0], p2[1] - d2[1]);
    check(size, '?en=losarcosplaza2 empieza en la calle, frente a Los Arcos Plaza 2', dd < 60, `en ${p2.map((v) => v.toFixed(1))} · a ${dd.toFixed(1)} m de la entrada`);
  }
  const p1 = await enter(page, tel, 'losarcosplaza'), d1 = W(35, 40);
  const dd1 = Math.hypot(p1[0] - d1[0], p1[1] - d1[1]);
  check(size, '?en=losarcosplaza empieza en la calle, frente a Los Arcos Plaza', dd1 < 60, `en ${p1.map((v) => v.toFixed(1))} · a ${dd1.toFixed(1)} m del edificio`);
  const gone = [[1973.2, -5716.9], [1978.9, -5649.7], [2023.0, -5730.7], [2021.5, -5671.5], [2019.4, -5638.0]];
  // (dos de estos puntos estaban en el lote del Village Plaza, que ahora se despeja en villageplaza.js: se corrieron a
  // la calle Julhes)
  const keep = [[2046, -5700], [1912, -5700], [1976, -5600], [2040, -5640], [2021.3, -5805.3]];
  const st = await page.evaluate(([gone, keep]) => {
    const g = window.__gye;
    return { gone: gone.map(([x, z]) => g.world.isExcluded(x, z)), keep: keep.map(([x, z]) => g.world.isExcluded(x, z)),
      info: ['losarcosplaza', 'losarcosplaza2', 'delportal'].map((k) => !!g.landmarks.info.find((i) => i.key === k)),
      old: !!g.landmarks.info.find((i) => i.key === 'sb-arcos') || !!g.landmarks.north.sites.find((y) => y.key === 'sb-arcos') };
  }, [gone, keep]);
  check(size, 'el bloque genérico de la manzana y las casas de relleno se quitan', st.gone.every(Boolean), st.gone.join());
  check(size, 'lo de alrededor se queda', !st.keep.some(Boolean), st.keep.join());
  check(size, 'los dos edificios (y el Del Portal) están en la lista de lugares', st.info.every(Boolean), st.info.join());
  check(size, 'la torre de hotel inventada que había antes ya no está', !st.old);
  for (const k of [...SITES, 'edificio-del-portal']) check(size, 'se arma ' + k, await waitFor(page, (k) => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === k); return s && s.obj; }, 180000, k));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  const day = await page.evaluate((SITES) => {
    const g = window.__gye, r = { tris: 0, meshes: 0, bad: 0, hour: g.daynight.hour, low: !!g.landmarks.north.lowSpec, q: g.world.facadeQ };
    for (const k of SITES) {
      const s = g.landmarks.north.sites.find((y) => y.key === k); if (!s || !s.obj) continue;
      s.obj.traverse((m) => { if (!m.isMesh) return; r.meshes++; const p = m.geometry.attributes.position; r.tris += (m.geometry.index ? m.geometry.index.count : p.count) / 3; for (let i = 0; i < p.array.length; i += 31) if (!Number.isFinite(p.array[i])) r.bad++; });
    }
    r.tris = Math.round(r.tris);
    // carros de verdad en el parqueo del frente
    r.cars = -1;
    try { const P = g.parked; const L = (P && (P.cars || P.list || P.live)) || null; if (L && L.length !== undefined) r.cars = [...L].filter((c) => { const p = c.pos || c.position || c; return p && Math.hypot(p.x - 1976, p.z - (-5690)) < 90; }).length; } catch { /* sin lista */ }
    return r;
  }, SITES);
  check(size, 'los modelos no tienen valores rotos', day.bad === 0 && day.tris > 5000, `${day.meshes} mallas · ${day.tris} triángulos · carros cerca: ${day.cars} · versión ${day.low ? 'modesta' : 'completa'} (calidad ${day.q})`);
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  for (const V of views) { if (tel && !V.tel) continue; fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V)); }

  // ---- de noche ----
  await page.evaluate(() => window.__gye.daynight.skip(11)); // las 9 de la noche
  await page.waitForTimeout(4000);
  await closeTalk(page);
  const night = await page.evaluate((SITES) => {
    const g = window.__gye; let glow = 0, em = 0;
    for (const k of SITES) { const s = g.landmarks.north.sites.find((y) => y.key === k); if (s && s.obj) s.obj.traverse((m) => { if (m.isMesh && m.material.emissive && !m.material.transparent && m.material.emissiveIntensity > 0.3) { glow++; em = m.material.emissiveIntensity; } }); }
    return { hour: +g.daynight.hour.toFixed(2), glow, em: +em.toFixed(2) };
  }, SITES);
  check(size, 'de noche se prenden las oficinas y las vitrinas', night.glow >= 2 && (night.hour > 19 || night.hour < 5), JSON.stringify(night));
  await page.screenshot({ path: `${out}/${size}-juego-noche.png` });
  for (const V of views) { if (!nightViews.includes(V.name) || (tel && !V.tel)) continue; fs.writeFileSync(`${out}/${size}-${V.name}-noche.png`, await shot(page, V)); }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
