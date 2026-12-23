// Capturas del centro comercial Village Plaza (src/villageplaza.js) en un Chromium sin pantalla, en computadora y
// teléfono: entra por ?en=villageplaza, revisa que el edificio se arme, que la caja genérica de antes y las casas de
// relleno del lote ya no estén, que los vecinos sigan en su sitio, y toma las vistas de las fotos de referencia, de día
// y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-villageplaza.mjs capturas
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

// el marco del lote (src/villageplaza.js): s hacia la Av. Samborondón (este), t hacia la Av. Los Arcos (sur)
const O = [2114, -5715], ANG = (3.8 * Math.PI) / 180, CA = Math.cos(ANG), SA = Math.sin(ANG);
const W = (s, t) => [O[0] + s * CA - t * SA, O[1] + s * SA + t * CA];
// vistas: desde (s, t, alto) hacia (s, t, alto)
const views = [
  { name: 'dron', from: [150, 165, 62], to: [12, 25, 10], tel: true },
  { name: 'sur', from: [-12, 120, 7], to: [22, 60, 14], tel: true },
  { name: 'esquina', from: [79, 95.5, 2.4], to: [50, 66, 17], tel: true },
  { name: 'este', from: [130, 35, 14], to: [50, 38, 13] },
  { name: 'torre', from: [78, 96, 10], to: [50, 67, 24], tel: true },
  { name: 'restaurantes', from: [29, 95, 3], to: [20, 72, 7] },
  { name: 'portal', from: [80, 40, 2.5], to: [56, 38, 10] },
  { name: 'calle', from: [68, 108, 1.7], to: [50, 68, 15] },
  { name: 'arcos', from: [-24, 97, 5], to: [-32, 66, 8] },
  { name: 'cupula', from: [18, 2, 48], to: [30, 40, 21] },
  { name: 'noroeste', from: [-150, -140, 70], to: [0, 0, 10] },
  { name: 'aerea', from: [2, 25, 260], to: [2, 0, 0] },
];
const nightViews = ['dron', 'sur', 'esquina', 'este', 'torre', 'calle'];
const SITES = ['village-plaza'];

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function shot(page, V) {
  const data = await page.evaluate(([f, t]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.3, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y0 = g.suelo.heightAt(2114, -5715);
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

  const p1 = await enter(page, tel, 'villageplaza'), d1 = W(47, 92);
  const dd1 = Math.hypot(p1[0] - d1[0], p1[1] - d1[1]);
  check(size, '?en=villageplaza empieza en la calle, frente al Village Plaza', dd1 < 70, `en ${p1.map((v) => v.toFixed(1))} · a ${dd1.toFixed(1)} m de la entrada sur`);
  const gone = [[-45, 71], [22, 93], [75, 86], [52, 40], [-50, 0], [0, 0]].map(([s, t]) => W(s, t));
  const keep = [[48, -25], [45, -42], [68, -65], [-20, -100], [-80, 0], [-66.9, 19.5], [-68.9, 79.7], [115, 40], [0, 118]].map(([s, t]) => W(s, t));
  const st = await page.evaluate(([gone, keep]) => {
    const g = window.__gye;
    return { gone: gone.map(([x, z]) => g.world.isExcluded(x, z)), keep: keep.map(([x, z]) => g.world.isExcluded(x, z)),
      info: ['villageplaza'].map((k) => !!g.landmarks.info.find((i) => i.key === k)),
      old: !!g.landmarks.info.find((i) => i.key === 'sb-village') || !!g.landmarks.north.sites.find((y) => y.key === 'sb-village') };
  }, [gone, keep]);
  check(size, 'las casas de relleno del lote se quitan', st.gone.every(Boolean), st.gone.join());
  check(size, 'lo de alrededor se queda', !st.keep.some(Boolean), st.keep.join());
  check(size, 'el Village Plaza está en la lista de lugares', st.info.every(Boolean), st.info.join());
  check(size, 'la caja genérica que había antes ya no está', !st.old);
  for (const k of SITES) check(size, 'se arma ' + k, await waitFor(page, (k) => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === k); return s && s.obj; }, 180000, k));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  const day = await page.evaluate((SITES) => {
    const g = window.__gye, r = { tris: 0, meshes: 0, bad: 0, hour: g.daynight.hour, low: !!g.landmarks.north.lowSpec, q: g.world.facadeQ };
    for (const k of SITES) {
      const s = g.landmarks.north.sites.find((y) => y.key === k); if (!s || !s.obj) continue;
      s.obj.traverse((m) => { if (!m.isMesh) return; r.meshes++; const p = m.geometry.attributes.position; r.tris += (m.geometry.index ? m.geometry.index.count : p.count) / 3; for (let i = 0; i < p.array.length; i += 31) if (!Number.isFinite(p.array[i])) r.bad++; });
    }
    r.tris = Math.round(r.tris);
    // carros de verdad en los parqueos
    r.cars = -1;
    try { const P = g.parked; const L = (P && (P.cars || P.list || P.live)) || null; if (L && L.length !== undefined) r.cars = [...L].filter((c) => { const p = c.pos || c.position || c; return p && Math.hypot(p.x - 2114, p.z - (-5715)) < 130; }).length; } catch { /* sin lista */ }
    return r;
  }, SITES);
  check(size, 'el modelo no tiene valores rotos', day.bad === 0 && day.tris > 5000, `${day.meshes} mallas · ${day.tris} triángulos · carros cerca: ${day.cars} · versión ${day.low ? 'modesta' : 'completa'} (calidad ${day.q})`);
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  for (const V of views) { if (tel && !V.tel) continue; fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V)); }

  // ---- de noche ----
  await page.evaluate(() => window.__gye.daynight.skip(11)); // las 9 de la noche
  await page.waitForTimeout(4000);
  await closeTalk(page);
  const night = await page.evaluate((SITES) => {
    const g = window.__gye; let glow = 0, em = 0, wash = 0;
    for (const k of SITES) { const s = g.landmarks.north.sites.find((y) => y.key === k); if (s && s.obj) s.obj.traverse((m) => { if (!m.isMesh || !m.material.emissive || m.material.transparent) return; if (m.material.emissiveIntensity > 0.5) { glow++; em = m.material.emissiveIntensity; } else if (m.userData.own && m.material.emissiveIntensity > 0.1) wash = m.material.emissiveIntensity; }); }
    return { hour: +g.daynight.hour.toFixed(2), glow, em: +em.toFixed(2), wash: +wash.toFixed(2) };
  }, SITES);
  check(size, 'de noche se prenden las ventanas, los arcos y la cúpula, y las torres quedan iluminadas', night.glow >= 1 && night.wash > 0.1 && (night.hour > 19 || night.hour < 5), JSON.stringify(night));
  await page.screenshot({ path: `${out}/${size}-juego-noche.png` });
  for (const V of views) { if (!nightViews.includes(V.name) || (tel && !V.tel)) continue; fs.writeFileSync(`${out}/${size}-${V.name}-noche.png`, await shot(page, V)); }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
