// Capturas de la Isla Mocolí y las urbanizaciones de la vía a Samborondón (mocoli.js) en un Chromium sin pantalla
// (WebGL por software), en tamaño de computadora y de teléfono: revisa que cada lugar cargue sin errores, cuánto dibuja
// y cómo se ve, que la isla sea tierra y que el Terminal Terrestre y el Estadio Modelo sigan en el juego.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-mocoli.mjs carpeta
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
  { key: 'mo-isla', q: 'en=islamocoli&hora=10', tel: true },
  { key: 'mo-puente', q: 'en=puentemocoli&hora=17', tel: true },
  { key: 'mo-redondel', q: 'en=redondelmocoli&hora=9', tel: true },
  { key: 'mo-golf', q: 'en=golfmocoli&hora=11', tel: true },
  { key: 'mo-feria', q: 'en=feriamocoli&hora=19' },
  { key: 'mo-sub', q: 'en=subestacionmocoli&hora=12' },
  { key: 'mo-pacifica', q: 'en=pacificamocoli&hora=10', tel: true },
  { key: 'mo-puertomocoli', q: 'en=puertomocoli&hora=16' },
  { key: 'mo-lagosol', q: 'en=lagosolsamborondon&hora=11', tel: true },
  { key: 'mo-lagunadorada', q: 'en=lagunadoradasamborondon&hora=15' },
  { key: 'mo-entrelagos', q: 'en=entrelagossamborondon&hora=10' },
  { key: 'mo-terrasol', q: 'en=terrasolsamborondon&hora=12', tel: true },
  { key: 'mo-lapuntilla', q: 'en=lapuntillasamborondon&hora=17' },
  { key: 'mo-apolo', q: 'en=apolomocoli&hora=10' },
  // El Batán y el Buijo (cerramientos nuevos) y la portada nueva al estilo de las garitas de Ciudad Celeste
  { key: 'mo-airesdebatan', q: 'en=airesdebatansamborondon&hora=10', tel: true, gate: true },
  { key: 'mo-lagunadelsol', q: 'en=lagunadelsolsamborondon&hora=16', gate: true },
  { key: 'mo-elcortijo', q: 'en=elcortijosamborondon&hora=11', tel: true, gate: true },
  { key: 'mo-vistaalparque', q: 'en=vistaalparquesamborondon&hora=9', gate: true },
  { key: 'mo-lalaguna', q: 'en=lalagunasamborondon&hora=12', gate: true },
  { key: 'mo-veredadelrio', q: 'en=veredadelriosamborondon&hora=15', gate: true },
  { key: 'mo-riberadelbuijo', q: 'en=riberadelbuijosamborondon&hora=10', gate: true },
  { key: 'mo-agoracitypark', q: 'en=agoracityparksamborondon&hora=13', gate: true },
  { key: 'mo-jardinesetapafuentes', q: 'en=jardinesetapafuentessamborondon&hora=19', gate: true },
  { key: 'mo-lagosol', q: 'en=lagosolsamborondon&hora=20', gate: true, tag: 'noche' },
  // lo que ya estaba, para ver que no se perdió
  { key: 'terminal', q: 'en=terminal&hora=12', tel: true, need: 'terminal' },
  { key: 'estadio', q: 'en=estadio&hora=16', tel: true, need: 'estadio' },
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
      const name = spot.key + (spot.tag ? '-' + spot.tag : '');
      const file = `${size.name}-${name}.png`;
      await page.screenshot({ path: `${out}/${file}` });
      // vista desde lo alto sobre el lugar (la cámara del juego se reemplaza solo para esta captura)
      const seen = await page.evaluate((key) => {
        const g = window.__gye, it = (g.landmarks.info || []).find((i) => i.key === key);
        if (!it) return null;
        const h = Math.max(70, Math.min(150, it.r * 0.9));
        const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
        r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(it.x, h, it.z + h * 0.75); cam.lookAt(it.x, 0, it.z); } orig(sc, cam); };
        return { x: Math.round(it.x), z: Math.round(it.z), h: Math.round(h) };
      }, spot.key);
      await page.waitForTimeout(4000);
      const tri2 = await page.evaluate(() => window.__gye.renderer.info.render.triangles);
      await page.screenshot({ path: `${out}/${size.name}-${name}-alto.png` });
      // la portada de cerca, desde la calle de afuera a la altura de una persona
      let portada = null;
      if (spot.gate) {
        // el jugador se pone afuera de la portada (detrás de la cámara) para que la zona se arme, y luego la cámara
        // la mira desde la calle a la altura de una persona
        portada = await page.evaluate((key) => {
          const g = window.__gye, S = g.landmarks.north.places.mocoli, G = (S.gates || []).filter((q) => q.key === key && !q.via).sort((a, b) => b.main - a.main)[0];
          if (!G) return null;
          g.player.pos.x = G.x + G.ox * 30; g.player.pos.z = G.z + G.oz * 30;
          g.player.heading = Math.atan2(-G.oz, -G.ox);
          return { x: Math.round(G.x), z: Math.round(G.z), st: G.st || null };
        }, spot.key);
        if (portada) {
          await page.waitForTimeout(6000);
          // cámara propia (como en shots-celeste): desde la calle de afuera, a la altura de una persona
          const data = await page.evaluate((key) => {
            const g = window.__gye, S = g.landmarks.north.places.mocoli, G = (S.gates || []).filter((q) => q.key === key && !q.via).sort((a, b) => b.main - a.main)[0];
            const tx = -G.oz, tz = G.ox, ex = G.x + G.ox * 19 - tx * 6, ez = G.z + G.oz * 19 - tz * 6;
            const y0 = g.suelo.heightAt(G.x, G.z), y1 = g.suelo.heightAt(ex, ez);
            const T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.5, 6000);
            cam.position.set(ex, y1 + 1.8, ez);
            cam.lookAt(G.x, y0 + 3.5, G.z);
            (window.__orig || g.renderer.render.bind(g.renderer))(g.scene, cam);
            return g.renderer.domElement.toDataURL('image/png');
          }, spot.key);
          fs.writeFileSync(`${out}/${size.name}-${name}-portada.png`, Buffer.from(data.split(',')[1], 'base64'));
        }
      }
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
      // la isla es tierra en el juego, y lo que ya estaba sigue armándose
      const checks = await page.evaluate((need) => {
        const g = window.__gye, n = g.landmarks.north, w = n.world, it = (g.landmarks.info || []).find((i) => i.key === 'mo-isla');
        return { islaSeca: it && w.inWater ? !w.inWater(it.x, it.z) : null, need: need ? !!n.sites.find((s) => s.key === need) : null };
      }, spot.need || null);
      if (checks.islaSeca === false) errors.push('la Isla Mocolí está en el agua');
      if (checks.need === false) errors.push('falta el lugar ' + spot.need);
      report.push({ file, seen, portada, checks, tri_alto: tri2, sites, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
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
