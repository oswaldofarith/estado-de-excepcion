// Capturas del Guasmo Sur y el puerto en un Chromium sin pantalla (WebGL por software), en tamaño de
// computadora y de teléfono: revisa que cada lugar nuevo cargue sin errores y cómo se ve.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-guasmo.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
const prefix = '';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
const spots = [
  { key: 'puerto', q: 'en=puerto&hora=15', tel: true },
  { key: 'andec', q: 'en=andec&hora=15' },
  { key: 'planetario', q: 'en=planetario&hora=16' },
  { key: 'basenaval', q: 'en=basenaval&hora=9' },
  { key: 'hospitalguasmo', q: 'en=hospitalguasmo&hora=15' },
  { key: 'maternidad', q: 'en=maternidad&hora=11' },
  { key: 'monasterio', q: 'en=monasterio&hora=17' },
  { key: 'cartonera', q: 'en=cartonera&hora=15' },
  { key: 'playita', q: 'en=playita&hora=12', tel: true },
  { key: 'mercadoplayita', q: 'en=mercadoplayita&hora=19' },
  { key: 'plazita', q: 'en=plazita&hora=20', tel: true },
  { key: 'pedregal', q: 'en=pedregal&hora=15' },
  { key: 'fertisa', q: 'en=fertisa&hora=15' },
  { key: 'cia', q: 'en=bomberosguasmo&hora=10' },
];
// SOLO=andec,puerto captura solo esos lugares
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
      // la hora no avanza mientras se toman las capturas
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(1500);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info;
        return { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, programs: (r.programs || []).length, hour: g.daynight.hour.toFixed(2), calidad: g.look ? g.look.name : '-' };
      });
      const file = `${prefix}${size.name}-${spot.key}.png`;
      await page.screenshot({ path: `${out}/${file}` });
      // vista desde lo alto sobre el lugar (la cámara del juego se reemplaza solo para esta captura)
      const seen = await page.evaluate((key) => {
        const g = window.__gye, lm = g.landmarks, it = (lm.info || []).find((i) => i.key === key);
        if (!it) return null;
        const h = Math.max(70, Math.min(140, it.r * 1.3));
        const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
        r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(it.x, h, it.z + h * 0.75); cam.lookAt(it.x, 0, it.z); } orig(sc, cam); };
        return { x: Math.round(it.x), z: Math.round(it.z), h: Math.round(h) };
      }, spot.key);
      await page.waitForTimeout(4000);
      await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}-alto.png` });
      // en el puerto, otra vista más baja sobre el muelle donde empieza el personaje (grúas y barcos)
      if (spot.key === 'puerto') {
        await page.evaluate(() => {
          const g = window.__gye, p = g.player.pos, r = g.renderer, orig = window.__orig || r.render.bind(r);
          r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(p.x - 60, 70, p.z + 60); cam.lookAt(p.x + 20, 0, p.z - 20); } orig(sc, cam); };
        });
        await page.waitForTimeout(4000);
        await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}-muelle.png` });
      }
      // qué sitios hechos a mano hay cerca y cuáles ya se armaron (con su caja y cuántas mallas)
      const sites = await page.evaluate(() => {
        const g = window.__gye, n = g.landmarks.north, p = g.player.pos, out = [];
        for (const s of n.sites) {
          const d = Math.hypot(s.x - p.x, s.z - p.z) - s.r;
          if (d > n.near) continue;
          let meshes = 0, box = null;
          if (s.obj) {
            s.obj.traverse((m) => { if (m.isMesh) meshes++; });
            const b = new s.obj.position.constructor(), B = new s.obj.position.constructor();
            try { const bb = { min: b.set(Infinity, Infinity, Infinity), max: B.set(-Infinity, -Infinity, -Infinity) };
              s.obj.traverse((m) => { if (m.isMesh && m.geometry) { m.geometry.computeBoundingBox(); const q = m.geometry.boundingBox; bb.min.min(q.min); bb.max.max(q.max); } });
              box = [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(Math.round);
            } catch (e) { box = String(e); }
          }
          out.push({ k: s.key, d: Math.round(d), built: !!s.obj, inScene: !!(s.obj && s.obj.parent), meshes, box });
        }
        return out.sort((a, b) => a.d - b.d).slice(0, 25);
      });
      // prueba de ANDEC y del muelle: solo el sitio, sin niebla, desde arriba, y el detalle de sus mallas
      let solo = null;
      const SK = { andec: 'andec', puerto: 'muelle8', planetario: 'planetario' }[spot.key];
      if (SK) {
        solo = await page.evaluate((sk) => {
          const g = window.__gye, n = g.landmarks.north, s = n.sites.find((q) => q.key === sk);
          if (!s || !s.obj) return { none: true };
          const det = [];
          s.obj.traverse((m) => { if (m.isMesh) { const a = m.geometry.attributes.position; m.geometry.computeBoundingSphere(); const bs = m.geometry.boundingSphere;
            const st = {}; for (const nm of ['position', 'normal', 'color', 'uv']) { const at = m.geometry.attributes[nm]; if (!at) { st[nm] = null; continue; } let bad = 0, lo = Infinity, hi = -Infinity; for (let i = 0; i < at.array.length; i++) { const v = at.array[i]; if (!Number.isFinite(v)) bad++; else { if (v < lo) lo = v; if (v > hi) hi = v; } } st[nm] = [at.array.length, bad, +lo.toFixed(2), +hi.toFixed(2)]; }
            const ix = m.geometry.index; st.index = ix ? [ix.array.length, ix.array.constructor.name, Math.max(...ix.array.slice(0, 200000)), a.count] : null;
            det.push({ st, n: a ? a.count : 0, vis: m.visible, mv: m.material.visible, op: m.material.opacity, tr: m.material.transparent, side: m.material.side, fc: m.frustumCulled, ly: m.layers.mask, bs: [bs.center.x, bs.center.y, bs.center.z, bs.radius].map(Math.round), wp: [m.matrixWorld.elements[12], m.matrixWorld.elements[13], m.matrixWorld.elements[14]].map(Math.round), type: m.material.type, mapped: !!m.material.map }); } });
          let up = s.obj, chain = [];
          while (up) { chain.push(up.visible); up = up.parent; }
          const bb = det.reduce((a, d) => d.n > a.n ? d : a, det[0]);
          const r = g.renderer, orig = window.__orig || r.render.bind(r);
          // cuántos triángulos dibuja el cuadro con y sin el sitio, y el sitio en rojo encima de todo
          const cam = g.camera;
          cam.position.set(bb.bs[0], 180, bb.bs[2] + 120); cam.lookAt(bb.bs[0], 0, bb.bs[2]); cam.updateMatrixWorld();
          r.info.autoReset = false;
          r.info.reset(); orig(g.scene, cam); const withT = r.info.render.triangles;
          s.obj.visible = false; r.info.reset(); orig(g.scene, cam); const withoutT = r.info.render.triangles; s.obj.visible = true;
          r.info.autoReset = true;
          const red = new s.obj.children[0].material.constructor({ color: 0xff0000 });
          red.fog = false;
          s.obj.traverse((m) => { if (m.isMesh) { m.material = red; } });
          r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(bb.bs[0], 180, bb.bs[2] + 120); cam.lookAt(bb.bs[0], 0, bb.bs[2]); } orig(sc, cam); };
          // qué mallas cubren el centro del sitio (posibles tapas)
          const px = bb.bs[0], pz = bb.bs[2], cover = [];
          g.scene.updateMatrixWorld(true);
          g.scene.traverse((m) => {
            if (!m.isMesh || !m.geometry || !m.visible) return;
            let inSite = false; for (let q = m; q; q = q.parent) if (q === s.obj) inSite = true;
            if (inSite) return;
            if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
            const b0 = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
            if (px < b0.min.x || px > b0.max.x || pz < b0.min.z || pz > b0.max.z) return;
            const names = []; for (let q = m; q && q !== g.scene; q = q.parent) names.push(q.name || q.type);
            cover.push({ names: names.join('<'), mat: m.material.type, n: m.geometry.attributes.position.count, y: [b0.min.y, b0.max.y].map(Math.round), xz: [b0.min.x, b0.min.z, b0.max.x, b0.max.z].map(Math.round), ro: m.renderOrder, dt: m.material.depthTest, dw: m.material.depthWrite });
          });
          cover.sort((a, b) => b.y[1] - a.y[1]);
          return { cover: cover.slice(0, 20), pp: [g.player.pos.x, g.player.pos.y, g.player.pos.z].map(Math.round), det, chain, withT, withoutT, cam: [cam.position.x, cam.position.y, cam.position.z, cam.far].map(Math.round) };
        }, SK);
        await page.waitForTimeout(3000);
        await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}-solo.png` });
      }
      report.push({ file, seen, sites, solo, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
    } catch (e) {
      report.push({ file: `${prefix}${size.name}-${spot.key}`, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/${prefix}resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
