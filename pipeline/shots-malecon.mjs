// Capturas de la reja del Malecón 2000 con sus entradas, el piso de adoquines, La Perla girada, el Edificio La Previsora y
// la Universidad de las Artes (malecon2000.js, penas.js, previsora.js, uartes.js) en un Chromium sin pantalla (WebGL por
// software), en tamaño de computadora y de teléfono, de día y de noche. Revisa que cargue sin errores, cuánto dibuja, que la
// reja choque fuera de las entradas y deje pasar por ellas, y que ningún peatón de la ciudad camine atravesándola.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-malecon.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';
import { LINE, GATES } from '../src/malecon2000-data.js';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

// un punto a s metros a lo largo de la reja (desde la Plaza Olmedo), corrido d metros hacia la avenida, a la altura y
const at = (s, d = 0) => {
  for (let i = 0; i < LINE.length - 1; i++) {
    const [ax, az, sa] = LINE[i], [bx, bz, sb] = LINE[i + 1];
    if (s <= sb || i === LINE.length - 2) {
      const t = (s - sa) / (sb - sa), L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
      return [ax + (bx - ax) * t + dz * d, az + (bz - az) * t - dx * d];
    }
  }
};
const gate = (k) => GATES.find((g) => g.key === k).s;
const TM = gate('tomasmartinez'), NO = gate('9deoctubre');
const v = (from, y, to, ty = 1.2) => ({ from, y, to, ty });

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
const spots = [
  { key: 'reja', q: 'en=malecontomasmartinez&hora=10&lluvia=no', views: {
    // desde la vereda de la avenida, frente a la entrada de la Tomás Martínez
    entrada: v(at(TM + 22, 2), 1.7, at(TM - 4, -3), 1.6),
    // caminando por la vereda junto a la reja, mirando a lo largo de ella
    vereda: v(at(TM - 60, 2.2), 1.7, at(TM - 10, 0.6), 1.5),
    // dentro del Malecón, mirando la reja desde el lado del río
    adentro: v(at(TM - 40, -9), 1.7, at(TM - 25, 0), 1.3),
    // desde lo alto: reja, entrada y piso
    alto: v(at(TM - 5, 25), 55, at(TM, -25), 0),
    // pruebas del piso a ras del suelo
    adentro4: v(at(TM - 40, -9), 4, at(TM - 25, 0), 1.3),
    adentrolejos: v(at(TM - 40, -30), 1.7, at(TM - 25, 0), 1.3),
    adentrosinsombra: { ...v(at(TM - 40, -9), 1.7, at(TM - 25, 0), 1.3), nosh: true },
  } },
  { key: 'perla', q: 'en=perla&hora=10&lluvia=no', views: {
    perla: v([935, -560], 18, [849, -583], 25),
    perlasur: v([862, -470], 3, [849, -583], 20),
    // desde lo alto, como la foto aérea: el MAAC, el cine y La Perla sobre el piso naranja
    aerea: v([760, -560], 140, [860, -650], 0),
  } },
  { key: 'edificios', q: 'en=previsora&hora=10&lluvia=no', views: {
    previsora: v([452, 92], 1.7, [412, 30], 60),
    previsoralejos: v([520, 140], 25, [412, 30], 55),
    entrada9: v(at(NO, 10), 1.7, at(NO, -15), 2),
    uartes: v([376, 330], 1.7, [330, 300], 10),
    uartesesquina: v([369, 266], 2, [347, 286], 9),
    uartesalto: v([395, 360], 70, [315, 300], 0),
  } },
  { key: 'noche', q: 'en=previsora&hora=21&lluvia=no', views: {
    previsora: v([452, 92], 1.7, [412, 30], 60),
    uartes: v([376, 330], 1.7, [330, 300], 10),
    previsoralejos: v([520, 140], 25, [412, 30], 55),
    entrada9: v(at(NO, 10), 1.7, at(NO, -15), 2),
  } },
];
const solo = (process.env.SOLO || '').split(',').filter(Boolean);
for (const size of sizes) {
  for (const spot of spots) {
    if (solo.length && !solo.includes(spot.key)) continue;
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
      // la reja: choca a 30 m de la entrada y no en la entrada; y los peatones que hay ahora no cruzan la reja
      const checks = await page.evaluate(({ wall, door }) => {
        const g = window.__gye, w = g.world;
        const hit = (p) => w.collide({ x: p[0], z: p[1] }, 0.5).hit;
        const peds = (g.traffic.peds || g.traffic.pedestrians || []).filter((p) => p.edge);
        const cut = peds.filter((p) => w.walkCut && w.walkCut(p.edge.a.x, p.edge.a.z, p.edge.b.x, p.edge.b.z)).length;
        return { walkCut: !!w.walkCut, choca_en_la_reja: hit(wall), choca_en_la_entrada: hit(door), peatones: peds.length, peatones_cruzando_reja: cut };
      }, spot.key === 'reja' ? { wall: at(TM - 30), door: at(TM) } : { wall: at(NO + 40), door: at(NO) });
      if (!checks.walkCut) errors.push('falta world.walkCut');
      if (!checks.choca_en_la_reja) errors.push('la reja no choca');
      if (checks.choca_en_la_entrada) errors.push('la entrada está cerrada');
      if (checks.peatones_cruzando_reja) errors.push('peatones atravesando la reja: ' + checks.peatones_cruzando_reja);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info, p = g.player.pos;
        return { pos: [p.x, p.y, p.z].map(Math.round), calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries };
      });
      await page.screenshot({ path: `${out}/${size.name}-${spot.key}-juego.png` });
      // la cámara del juego se reemplaza solo para estas capturas
      // espera a que estén armados los sitios cercanos (se arma uno cada 0,4 s)
      const ready = await page.waitForFunction(() => {
        const g = window.__gye, n = g.landmarks.north, p = g.player.pos;
        return n.sites.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) - s.r < 150).every((s) => s.obj);
      }, null, { timeout: 90000 }).then(() => true, () => false);
      if (!ready) info.aviso = 'sitios cercanos sin armar después de 90 s';
      info.piso = {};
      for (const [name, c] of Object.entries(spot.views)) {
        await page.evaluate((c) => {
          const g = window.__gye, r = g.renderer;
          window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
          if (c.nosh || window.__sh !== undefined) {
            if (c.nosh) { window.__sh = window.__sh ?? r.shadowMap.enabled; r.shadowMap.enabled = false; }
            else if (window.__sh !== undefined) { r.shadowMap.enabled = window.__sh; delete window.__sh; }
            g.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
          }
          r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(c.from[0], c.y, c.from[1]); cam.lookAt(c.to[0], c.ty, c.to[1]); } orig(sc, cam);
            if (window.__probe) { const cv = window.__pc || (window.__pc = document.createElement('canvas')); cv.width = 1; cv.height = 1; const x = cv.getContext('2d'); const el = r.domElement; x.drawImage(el, el.width * 0.62, el.height * 0.85, 1, 1, 0, 0, 1, 1); window.__px = Array.from(x.getImageData(0, 0, 1, 1).data.slice(0, 3)); } };
        }, c);
        await page.waitForTimeout(3500);
        // el piso del Malecón debajo de la cámara: armado o no
        info.piso[name] = await page.evaluate((c) => {
          const s = window.__gye.landmarks.north.sites.find((s) => s.key.startsWith('malecon-piso-') && +s.key.slice(13) <= c.from[1] && c.from[1] < +s.key.slice(13) + 90);
          return s ? (s.obj ? 'armado' : 'sin armar') : 'fuera';
        }, c);
        if (name === 'adentro') {
          // qué objeto pinta el suelo de beige: se esconde uno por uno y se mira un punto del piso
          info.culpable = await page.evaluate(async (c) => {
            const g = window.__gye, [x, z] = c.from, frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            window.__probe = true; await frame(); await frame();
            const base = window.__px, cands = [];
            g.scene.traverse((o) => {
              if (!(o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine) || !o.visible) return;
              const gm = o.geometry; if (!gm) return; if (!gm.boundingBox) gm.computeBoundingBox();
              const b = gm.boundingBox.clone().applyMatrix4(o.matrixWorld);
              if (o.isInstancedMesh || b.min.x - 40 <= x && b.max.x + 40 >= x && b.min.z - 40 <= z && b.max.z + 40 >= z) cands.push([o, b]);
            });
            const out = [];
            for (const [o, b] of cands) {
              o.visible = false; await frame();
              const p = window.__px; o.visible = true;
              if (p && Math.abs(p[0] - base[0]) + Math.abs(p[1] - base[1]) + Math.abs(p[2] - base[2]) > 12) {
                const m = [].concat(o.material)[0] || {};
                out.push({ px: p, y: [b.min.y.toFixed(2), b.max.y.toFixed(2)], x: [b.min.x.toFixed(0), b.max.x.toFixed(0)], z: [b.min.z.toFixed(0), b.max.z.toFixed(0)], tipo: o.type + '/' + m.type, color: m.color && m.color.getHexString(), side: m.side, tris: gm_tris(o), ud: JSON.stringify(o.userData).slice(0, 80), padres: nombres(o) });
              }
            }
            window.__probe = false;
            function gm_tris(o) { const gm = o.geometry; return gm.index ? gm.index.count / 3 : (gm.attributes.position ? gm.attributes.position.count / 3 : 0); }
            function nombres(o) { const n = []; for (let p = o.parent; p && n.length < 4; p = p.parent) n.push(p.name || p.type); return n.join('<'); }
            return { base, n: cands.length, out: out.slice(0, 12) };
          }, c);
          // qué hay en el suelo bajo la cámara (para revisar el piso)
          info.suelo = await page.evaluate((c) => {
            const g = window.__gye, out = [], [x, z] = c.from;
            g.scene.traverse((o) => {
              if (!o.isMesh || !o.geometry) return;
              const gm = o.geometry; if (!gm.boundingBox) gm.computeBoundingBox();
              const b = gm.boundingBox.clone().applyMatrix4(o.matrixWorld);
              if (b.min.x > x || b.max.x < x || b.min.z > z || b.max.z < z || b.min.y > 1.2) return;
              let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false;
              const m = Array.isArray(o.material) ? o.material[0] : o.material;
              out.push({ y: [b.min.y.toFixed(2), b.max.y.toFixed(2)], vis, tipo: m && m.type, color: m && m.color && m.color.getHexString(), map: !!(m && m.map), vc: !!(m && m.vertexColors), off: m && m.polygonOffset ? [m.polygonOffsetFactor, m.polygonOffsetUnits] : 0, depthTest: m && m.depthTest, transp: m && m.transparent, ro: o.renderOrder, tris: gm.index ? gm.index.count / 3 : 0, n: o.name || (o.parent && o.parent.name) || '' });
            });
            return out.slice(0, 40);
          }, c);
        }
        await page.screenshot({ path: `${out}/${size.name}-${spot.key}-${name}.png` });
      }
      report.push({ file: `${size.name}-${spot.key}`, checks, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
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
