// Capturas de Nuevo Samborondón (nuevosamb.js: la casa club y la garita de La Costa, el Guayaquil Country Club con el
// golf y la portada, el Hospital Santiago con sus torres y el Hombre Renacido), en un Chromium sin pantalla (WebGL por
// software), en tamaño de computadora y de teléfono: revisa que cada lugar cargue sin errores, cuánto dibuja (lo que pesa
// en el teléfono) y cómo se ve desde el personaje y desde lo alto.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-nuevosamb.mjs carpeta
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
// key: lugar de lm.info para la vista de lo alto (si no está, desde el personaje); tel: también en teléfono
const spots = [
  { key: 'ns-lacosta', name: 'lacosta-club', q: 'en=casaclublacosta&hora=10', tel: true, suelo: 4 },
  { key: 'ns-lacostaurb', name: 'lacosta-garita', q: 'en=entradalacosta&hora=17', suelo: 3, mira: 'frente' },
  { key: 'ns-countryclub', name: 'country', q: 'en=countryclubsamborondon&hora=11', tel: true, suelo: 5 },
  { key: 'ns-golf', name: 'golf', q: 'en=golfsamborondon&hora=16' },
  // el club calcado de la imagen satelital (countryclub.js): las canchas de tenis y de fútbol, y el salón al sur de la vía
  { name: 'country-canchas', q: 'en=8130,-13790&hora=10', tel: true, suelo: 3 },
  { name: 'country-sur', q: 'en=7880,-13700&hora=15', suelo: 3 },
  { key: 'ns-countryclub', name: 'country-portada', q: 'en=portadacountry&hora=9', tel: true, suelo: 4, mira: 'frente' },
  { key: 'ns-hospital', name: 'hospital', q: 'en=hospitalsantiago&hora=10', tel: true, suelo: 14 },
  { key: 'ns-hospital', name: 'hospital-noche', q: 'en=hospitalsantiago&hora=20', suelo: 14 },
  { key: 'ns-renacido', name: 'renacido', q: 'en=hombrerenacido&hora=9', tel: true, suelo: 3 },
  { key: 'ns-renacido', name: 'renacido-tarde', q: 'en=hombrerenacido&hora=17', suelo: 3 },
  { key: 'ns-santiago', name: 'santiago', q: 'en=santiagodelnuevosamborondon&hora=13' },
  // los arrozales (arrozal.js): en un cuadro sin calles al oeste del club, al norte hacia Guachapelí y de lejos
  { key: 'arroz', name: 'arrozal', q: 'en=7620,-12904&hora=10', tel: true, suelo: 1 },
  { key: 'arroz', name: 'arrozal-norte', q: 'en=7064,-15668&hora=16', suelo: 1 },
  { key: 'arroz', name: 'arrozal-lejos', q: 'en=6400,-12300&hora=11', lejos: true },
];
const useXZ = false;
const solo = (process.env.SOLO || '').split(',').filter(Boolean);
for (const size of sizes) {
  for (const spot of spots) {
    const name = spot.name || spot.key.replace(/^ns-/, '');
    if (solo.length && !solo.includes(name)) continue;
    if (size.name === 'tel' && !spot.tel) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    try {
      const q = useXZ && spot.xz ? spot.q.replace(/en=[^&]+/, 'en=' + spot.xz) : spot.q;
      await page.goto(`${base}?${q}&${size.q}`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(7000);
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(1500);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info, p = g.player.pos;
        return { pos: [p.x, p.y, p.z].map(Math.round), calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, hud: (document.querySelector('#hud-street, #street, .street') || {}).textContent || '' };
      });
      const file = `${size.name}-${name}.png`;
      await page.screenshot({ path: `${out}/${file}` });
      // vista a la altura de la gente, desde atrás del personaje y mirando el lugar (o hacia donde mira el personaje)
      if (spot.suelo != null) {
        await page.evaluate(([key, ly, mira]) => {
          const g = window.__gye, p0 = g.player.pos, p = { x: p0.x, y: Number.isFinite(p0.y) ? p0.y : 0, z: p0.z }, it = (g.landmarks.info || []).find((i) => i.key === key);
          let fx, fz;
          if (it && mira !== 'frente') { const d = Math.hypot(it.x - p.x, it.z - p.z) || 1; fx = (it.x - p.x) / d; fz = (it.z - p.z) / d; }
          else { fx = Math.cos(g.player.heading); fz = Math.sin(g.player.heading); }
          const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
          const lx = it && mira !== 'frente' ? it.x : p.x + fx * 40, lz = it && mira !== 'frente' ? it.z : p.z + fz * 40;
          r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(p.x - fx * 9, p.y + 3.2, p.z - fz * 9); cam.lookAt(lx, p.y + ly, lz); } orig(sc, cam); };
        }, [spot.key, spot.suelo, spot.mira || '']);
        await page.waitForTimeout(3000);
        await page.screenshot({ path: `${out}/${size.name}-${name}-suelo.png` });
      }
      // vista desde lo alto sobre el lugar (la cámara del juego se reemplaza solo para esta captura)
      const seen = await page.evaluate(([key, lejos]) => {
        const g = window.__gye, it = (g.landmarks.info || []).find((i) => i.key === key) || { x: g.player.pos.x, z: g.player.pos.z, r: 120, none: true };
        const h = lejos ? 260 : Math.max(70, Math.min(150, it.r * 0.9));
        const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
        // lejos: desde arriba y atrás, mirando 1,5 km hacia el noreste (la malla gruesa de los arrozales)
        r.render = (sc, cam) => { if (cam === g.camera) { if (lejos) { cam.position.set(it.x - 200, h, it.z + 300); cam.lookAt(it.x + 700, 0, it.z - 1200); } else { cam.position.set(it.x, h, it.z + h * 0.75); cam.lookAt(it.x, 0, it.z); } } orig(sc, cam); };
        return { x: Math.round(it.x), z: Math.round(it.z), h: Math.round(h), none: !!it.none };
      }, [spot.key, !!spot.lejos]);
      await page.waitForTimeout(4000);
      const tri2 = await page.evaluate(() => window.__gye.renderer.info.render.triangles);
      await page.screenshot({ path: `${out}/${size.name}-${name}-alto.png` });
      const sites = await page.evaluate(() => {
        const g = window.__gye, n = g.landmarks.north, p = g.player.pos, list = [];
        for (const s of n.sites) {
          const d = Math.hypot(s.x - p.x, s.z - p.z) - s.r;
          if (d > n.near) continue;
          let meshes = 0; if (s.obj) s.obj.traverse((m) => { if (m.isMesh) meshes++; });
          list.push({ k: s.key, d: Math.round(d), built: !!s.obj, meshes });
        }
        return list.sort((a, b) => a.d - b.d).slice(0, 12);
      });
      if (!useXZ && spot.key && spot.key.startsWith('ns-') && seen && seen.none) errors.push('falta el lugar ' + spot.key);
      report.push({ file, seen, tri_alto: tri2, sites, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
    } catch (e) {
      report.push({ file: `${size.name}-${name}`, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
