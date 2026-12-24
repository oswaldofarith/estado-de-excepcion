// Capturas del Terminal Terrestre Jaime Roldós Aguilera (src/terminalterrestre.js y src/terminalbuses.js) en un Chromium
// sin pantalla, en computadora y teléfono: entra por ?en=terminalterrestre, revisa que se arme, que la pirámide de antes ya
// no esté, que haya taxis y buses parqueados y que los buses urbanos entren, paren y salgan de los andenes, y toma las
// vistas de las fotos de referencia, de día y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-terminal.mjs capturas [pc|tel]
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

// el marco del edificio (src/terminalterrestre.js): s a lo largo (al este) y t hacia el parqueo de atrás (al sur)
const O = [442.4, -5366.9], ANG = -0.3763, CA = Math.cos(ANG), SA = Math.sin(ANG);
const W = (s, t) => [O[0] + s * CA - t * SA, O[1] + s * SA + t * CA];
// los andenes: por radio y ángulo desde el centro de los arcos (0 este, 90 hacia el edificio)
const CC = [447.5, -5536.5], P = (r, a) => [CC[0] + r * Math.cos((a * Math.PI) / 180), CC[1] + r * Math.sin((a * Math.PI) / 180)];
// vistas: desde (x, z, alto) hacia (x, z, alto)
const views = [
  { name: 'dron', from: [...W(215, -150), 62], to: [...W(25, -45), 5], tel: true },
  { name: 'andenes', from: [...P(30, 270), 34], to: [...P(70, 95), 3], tel: true },
  { name: 'anden', from: [...P(66, 60), 2.4], to: [...P(66, 105), 3.2], tel: true },
  { name: 'calzada', from: [...P(63, 40), 2.2], to: [...P(64, 85), 2.6] },
  { name: 'foto', from: [...W(185, 8), 9], to: [...W(90, 0), 9], tel: true },
  { name: 'taxis', from: [...W(140, -40), 6], to: [...W(108, 5), 2], tel: true },
  { name: 'frente', from: [...W(-10, -118), 9], to: [...W(20, -28), 11], tel: true },
  { name: 'plaza', from: [...W(-50, -75), 2], to: [...W(10, -45), 5] },
  { name: 'atras', from: [...W(140, 175), 45], to: [...W(10, 45), 5], tel: true },
  { name: 'bahias', from: [...W(-40, 78), 4], to: [...W(10, 42), 5], tel: true },
  { name: 'patio', from: [...W(-60, 130), 26], to: [...W(60, 110), 0] },
  { name: 'aerea', from: [...W(20, -20), 330], to: [...W(20, -21), 0] },
];
const nightViews = ['dron', 'andenes', 'anden', 'foto', 'frente', 'bahias'];
const SITES = ['terminal'], ATRAS = ['atras', 'bahias', 'patio'];

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function shot(page, V) {
  const data = await page.evaluate(([f, t]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.3, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y0 = g.suelo.heightAt(442.4, -5366.9);
    cam.position.set(f[0], y0 + f[2], f[1]);
    cam.lookAt(t[0], y0 + t[2], t[1]);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [V.from, V.to]);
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

for (const size of process.argv[3] ? [process.argv[3]] : ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  // la máquina de pruebas tiene pocos núcleos y el juego la toma por un equipo modesto: en «pc» se pide la versión completa
  if (!tel) await page.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const p1 = await enter(page, tel, 'terminalterrestre'), d1 = W(107, -52);
  const dd1 = Math.hypot(p1[0] - d1[0], p1[1] - d1[1]);
  check(size, '?en=terminalterrestre empieza en la plaza, entre los taxis y los andenes', dd1 < 6, `en ${p1.map((v) => v.toFixed(1))} · a ${dd1.toFixed(1)} m`);
  const st = await page.evaluate(() => { const g = window.__gye, i = g.landmarks.info.filter((o) => o.key === 'terminal'); return { n: i.length, name: i[0] && i[0].name, sites: g.landmarks.north.sites.filter((y) => /terminal/.test(y.key)).map((y) => y.key) }; });
  check(size, 'el terminal sale una sola vez en la lista de lugares', st.n === 1 && /Rold/.test(st.name), JSON.stringify(st));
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
    r.taxi = !!g.parked.findType('taxi_p', 548, -5400, 130); r.bus = !!g.parked.findType('bus', 470, -5290, 200);
    return r;
  }, SITES);
  check(size, 'el modelo no tiene valores rotos', day.bad === 0 && day.tris > 5000, `${day.meshes} mallas · ${day.tris} triángulos · versión ${day.low ? 'modesta' : 'completa'} (calidad ${day.q})`);
  check(size, 'hay taxis parqueados adelante y buses atrás', day.taxi && day.bus, JSON.stringify([day.taxi, day.bus]));
  // los buses urbanos: tres minutos de juego adelantados paso a paso (aquí se dibujan pocos cuadros por segundo)
  const bus = await page.evaluate(() => {
    const g = window.__gye, s = g.landmarks.north.sites.find((y) => y.key === 'terminal'), seen = new Set(), stop = new Set(), out = new Set(), r = { max: 0, sum: 0, n: 0 };
    for (let i = 0; i < 3600; i++) {
      s.anim(0.05, i * 0.05); g.traffic.update(0.05, g.player);
      const L = g.traffic.vehicles.filter((v) => v.anden && v.pilot);
      for (const v of L) { const a = v.anden.st; if (a === 'entra') seen.add(v); if (a === 'para') stop.add(v); if (a === 'sale') out.add(v); }
      r.max = Math.max(r.max, L.length); r.sum += L.length; r.n++;
    }
    return { entran: seen.size, paran: stop.size, salen: out.size, max: r.max, media: +(r.sum / r.n).toFixed(1) };
  });
  check(size, 'de día los buses urbanos entran, paran y salen de los andenes', bus.entran >= 4 && bus.paran >= 5 && bus.salen >= 4 && bus.media >= 2.5, JSON.stringify(bus));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  // los vehículos parqueados se dibujan enteros cerca del jugador: para las vistas de atrás se lo lleva allá
  const go = async (V) => { const to = ATRAS.includes(V.name) ? W(20, 62) : W(107, -52); if (go.at === to[0]) return; go.at = to[0]; await page.evaluate(([x, z]) => { const p = window.__gye.player.pos; p.x = x; p.z = z; }, to); await page.waitForTimeout(6000); };
  for (const V of views) { if (tel && !V.tel) continue; await go(V); fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V)); }

  // ---- de noche ----
  await go(views[0]);
  await page.evaluate(() => window.__gye.daynight.skip(11)); // las 9 de la noche
  await page.waitForTimeout(4000);
  await closeTalk(page);
  const night = await page.evaluate((SITES) => {
    const g = window.__gye; let glow = 0, em = 0, wash = 0;
    for (const k of SITES) { const s = g.landmarks.north.sites.find((y) => y.key === k); if (s && s.obj) s.obj.traverse((m) => { if (!m.isMesh || !m.material.emissive || m.material.transparent) return; if (m.userData.own) wash = Math.max(wash, m.material.emissiveIntensity); else if (m.material.emissiveIntensity > 0.5) { glow++; em = m.material.emissiveIntensity; } }); }
    return { hour: +g.daynight.hour.toFixed(2), glow, em: +em.toFixed(2), wash: +wash.toFixed(2) };
  }, SITES);
  check(size, 'de noche se prenden las luces y las cubiertas de los andenes quedan iluminadas', night.glow >= 1 && night.wash > 0.4 && (night.hour > 19 || night.hour < 5), JSON.stringify(night));
  await page.screenshot({ path: `${out}/${size}-juego-noche.png` });
  for (const V of views) { if (!nightViews.includes(V.name) || (tel && !V.tel)) continue; await go(V); fs.writeFileSync(`${out}/${size}-${V.name}-noche.png`, await shot(page, V)); }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
