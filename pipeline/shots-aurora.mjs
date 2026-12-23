// Capturas de Villa Italia y La Rioja (La Aurora) en un Chromium sin pantalla (WebGL por software),
// en tamaño de computadora y de teléfono: revisa que cada lugar cargue sin errores, cuánto dibuja y cómo se ve.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-aurora.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
// key: lugar de lm.info para la vista de lo alto; tel: también en teléfono
const spots = [
  { key: 'villaitalia', q: 'en=villaitalia&hora=10', tel: true },
  { key: 'verona', q: 'en=verona&hora=11', tel: true },
  { key: 'padova', q: 'en=padova&hora=15' },
  { key: 'perugia', q: 'en=perugia&hora=9' },
  { key: 'baypark', q: 'en=baypark&hora=19' },
  { key: 'marbella', q: 'en=marbella&hora=12', tel: true },
  { key: 'portil', q: 'en=portil&hora=16' },
  { key: 'lamancha', q: 'en=lamancha&hora=12', tel: true },
  { key: 'bolonia', q: 'en=bolonia&hora=10', tel: true },
  { key: 'garitabolonia', q: 'en=garitabolonia&hora=11', tel: true, low: true },
  { key: 'clubbolonia', q: 'en=clubbolonia&hora=15', low: true },
  // el club desde lo alto: la reja, las piscinas, las canchas y el parquecito de abajo
  { key: 'clubboloniaarriba', q: 'en=clubbolonia&hora=11', tel: true, at: { x: -5566, z: -15222, r: 70 } },
  { key: 'parquebolonia', q: 'en=parquebolonia&hora=10', low: true, at: { x: -5572.5, z: -15172, ox: -0.75, oz: 0.66, r: 20, d: 16 } },
  { key: 'futbolbolonia', q: 'en=futbolbolonia&hora=16', low: true },
  // el patio de adelante con sus plantas, en Almería y en La Mancha (sin rejas)
  { key: 'riojapatio', q: 'en=almeria&hora=10', tel: true, low: true, at: { x: -5257.2, z: -15157.9, ox: -0.473, oz: 0.881, r: 12, d: 8, cy: 2.6 } },
  { key: 'manchapatio', q: 'en=lamancha&hora=15', low: true, at: { x: -5953.7, z: -15423.7, ox: -0.23, oz: -0.973, r: 12, d: 8, cy: 2.6 } },
  // los vecinos paseando sus perros (a todos los peatones cercanos se les da un perro para la foto)
  { key: 'perros', q: 'en=bolonia&hora=10', tel: true, perros: true },
  // y en Ciudad Celeste
  { key: 'celestepatio', q: 'en=tercerredondel&hora=10', low: true, at: { x: 4592.9, z: -13232.5, ox: -0.223, oz: -0.975, r: 12, d: 9, cy: 2.6 } },
  { key: 'asturias', q: 'en=asturias&hora=9', low: true },
  // la casa de la foto frente al club de Bolonia (sin letrero: el punto va aquí)
  { key: 'casabolonia', q: 'en=casabolonia&hora=10', tel: true, low: true, at: { x: -5547.1, z: -15187.5, ox: -0.876, oz: -0.483, r: 20, d: 15 } },
];
const solo = (process.env.SOLO || '').split(',').filter(Boolean);
for (const size of sizes) {
  for (const spot of spots) {
    if (solo.length && !solo.includes(spot.key)) continue;
    if (size.name === 'tel' && !spot.tel) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    try {
      await page.goto(`${base}?${spot.q}&${size.q}`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(7000);
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(1500);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info, p = g.player.pos;
        return { pos: [p.x, p.y, p.z].map(Math.round), calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures };
      });
      const file = `${size.name}-${spot.key}.png`;
      await page.screenshot({ path: `${out}/${file}` });
      // los perros: cada peatón cercano saca uno de cada raza; la cámara sigue al más cercano, de lado y bajita
      if (spot.perros) await page.evaluate(() => {
        const g = window.__gye, t = g.traffic, p0 = g.player.pos;
        const list = t.peds.filter((p) => Math.hypot(p.pos.x - p0.x, p.pos.z - p0.z) < 120).sort((a, b) => Math.hypot(a.pos.x - p0.x, a.pos.z - p0.z) - Math.hypot(b.pos.x - p0.x, b.pos.z - p0.z));
        list.forEach((p, k) => { p.dog = { r: k % 12, x: null, z: null, ry: 0, ph: 0, sniff: 0, ox: 0.4, oz: 1.2, t: 3, sp: 0 }; p.h.leash = true; p.speed = 1.1; });
        window.__dogPeds = list;
      });
      // vista desde lo alto sobre el lugar (la cámara del juego se reemplaza solo para esta captura)
      const seen = await page.evaluate(([key, low, at]) => {
        const g = window.__gye, it = at || (g.landmarks.info || []).find((i) => i.key === key) || (key === 'perros' ? { x: 0, z: 0, r: 0 } : null);
        if (!it) return null;
        const h = low ? (it.cy != null ? g.suelo.heightAt(it.x, it.z) + it.cy : 9) : Math.max(70, Math.min(150, it.r * 0.9));
        const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
        // low: a la altura de la calle, desde afuera (ox, oz) o en diagonal, mirando el lugar
        const ox = it.ox != null ? it.ox : 0.6, oz = it.oz != null ? it.oz : 0.8, d = low ? (it.d || 26) : 0;
        if (key === 'perros') {
          r.render = (sc, cam) => {
            const l = (window.__dogPeds || []).filter((p) => p.dog && p.dog.x != null && g.traffic.peds.includes(p)), p = l[0];
            if (cam === g.camera && p) { const d = p.dog, mx = (p.pos.x + d.x) / 2, mz = (p.pos.z + d.z) / 2, fx = Math.cos(p.heading), fz = Math.sin(p.heading), y = g.suelo.heightAt(mx, mz); cam.position.set(mx - fz * 4 + fx * 2.5, y + 1.9, mz + fx * 4 + fz * 2.5); cam.lookAt(mx, y + 0.5, mz); }
            orig(sc, cam);
          };
          return { x: 0, z: 0, h: 0 };
        }
        r.render = (sc, cam) => { if (cam === g.camera) { if (low) { cam.position.set(it.x + ox * d, h, it.z + oz * d); cam.lookAt(it.x, it.cy != null ? h - it.cy + 1.2 : 4, it.z); } else { cam.position.set(it.x, h, it.z + h * 0.75); cam.lookAt(it.x, 0, it.z); } } orig(sc, cam); };
        return { x: Math.round(it.x), z: Math.round(it.z), h: Math.round(h) };
      }, [spot.key, !!spot.low, spot.at || null]);
      // espera a que se armen los sitios cercanos (se arman de a poco), hasta 40 s
      for (let t = 0; t < 40; t++) {
        const pend = await page.evaluate(() => { const g = window.__gye, n = g.landmarks.north, p = g.player.pos; return n.sites.filter((s) => !s.obj && Math.hypot(s.x - p.x, s.z - p.z) - s.r < -20).length; });
        if (!pend) break;
        await page.waitForTimeout(1000);
      }
      await page.waitForTimeout(3000);
      const tri2 = await page.evaluate(() => window.__gye.renderer.info.render.triangles);
      await page.screenshot({ path: `${out}/${size.name}-${spot.key}-alto.png` });
      const sites = await page.evaluate(() => {
        const g = window.__gye, n = g.landmarks.north, p = g.player.pos, list = [];
        for (const s of n.sites) {
          const d = Math.hypot(s.x - p.x, s.z - p.z) - s.r;
          if (d > n.near) continue;
          let meshes = 0; if (s.obj) s.obj.traverse((m) => { if (m.isMesh) meshes++; });
          const dbg = [];
          if (s.obj && s.key.includes('bolonia')) s.obj.traverse((m) => {
            if (!m.isMesh || !m.geometry) return;
            const pa = m.geometry.attributes.position; if (!pa) return;
            let nan = 0; for (let i = 0; i < pa.array.length; i++) if (!Number.isFinite(pa.array[i])) nan++;
            m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox;
            dbg.push({ n: pa.count, nan, vis: m.visible, inScene: !!s.obj.parent, ix: m.geometry.index ? m.geometry.index.count : -1,
              min: [bb.min.x, bb.min.y, bb.min.z].map(Math.round), max: [bb.max.x, bb.max.y, bb.max.z].map(Math.round), fc: m.frustumCulled });
          });
          list.push({ k: s.key, d: Math.round(d), built: !!s.obj, meshes, ...(dbg.length ? { dbg } : {}) });
        }
        return list.sort((a, b) => a.d - b.d).slice(0, 12);
      });
      const perros = spot.perros ? await page.evaluate(() => { const g = window.__gye, P = g.traffic.perros, l = (window.__dogPeds || []).filter((p) => p.dog && g.traffic.peds.includes(p)); return { n: l.length, cnt: P.cnt, leash: P.nleash, uno: l[0] ? { ped: [l[0].pos.x, l[0].pos.z], dog: [l[0].dog.x, l[0].dog.z], y: g.suelo.heightAt(l[0].pos.x, l[0].pos.z), vis: P.bodies[l[0].dog.r].visible, enEscena: !!P.bodies[l[0].dog.r].parent } : null }; }) : undefined;
      report.push({ file, seen, perros, tri_alto: tri2, sites, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
    } catch (e) {
      report.push({ file: `${size.name}-${spot.key}`, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
