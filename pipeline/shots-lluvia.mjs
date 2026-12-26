// Capturas de la lluvia y la noche con vida (lluvia.js, noche.js) en un Chromium sin pantalla (WebGL por
// software), en tamaño de computadora y de teléfono: noche seca y con aguacero, tarde de lluvia, calle mojada
// con letreros, atardecer (sombras), puentes con su fila de faroles y un monumento iluminado.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-lluvia.mjs carpeta prefijo
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
const prefix = process.argv[3] || '';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=media' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
const spots = [
  // luz de los postes y luz roja trasera de los carros de noche, con la calle mojada y seca
  { key: 'poste-mojado-arriba', q: 'en=seminario&hora=21&lluvia=mojado&cielo=nublado', tel: true, lamp: true },
  { key: 'poste-mojado-baja', q: 'en=seminario&hora=21&lluvia=mojado&cielo=nublado&vista=baja', tel: true, lamp: true },
  { key: 'poste-seco-arriba', q: 'en=seminario&hora=21&lluvia=no&cielo=nublado', lamp: true },
  { key: 'carro-mojado-arriba', q: 'en=seminario&hora=21&lluvia=mojado&cielo=nublado', tel: true, car: true },
  { key: 'carro-mojado-baja', q: 'en=seminario&hora=21&lluvia=mojado&cielo=nublado&vista=baja', car: true },
];

for (const size of sizes) {
  for (const spot of spots) {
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
      if (spot.trees) {
        // guayacán, flamboyán y samán frente a la cámara, para ver la sombra bajo la copa y las flores caídas
        await page.evaluate(() => {
          const g = window.__gye, p = g.player, f = g.world.forest, keys = f.stats().tris.map((t) => t.key);
          const d = new g.camera.position.constructor(); g.camera.getWorldDirection(d); d.y = 0; d.normalize();
          const sx = -d.z, sz = d.x, out = [];
          for (const [key, a, b] of [['guayacan', 9, 0], ['flamboyan', 16, -11], ['saman', 18, 11]]) {
            const x = p.pos.x + d.x * a + sx * b, z = p.pos.z + d.z * a + sz * b;
            out.push(keys.indexOf(key), x, g.suelo.heightAt(x, z), z, 1);
          }
          f.setChunk('__prueba', out);
          if (location.search.includes('rojo=1')) f.aoMat.color.set('#ff0000');
        });
        await page.waitForTimeout(3000);
      }
      if (spot.car) {
        // sube a su carro y avanza un poco, para ver detrás el reflejo rojo de las luces traseras
        await page.evaluate(() => { const g = window.__gye, c = g.ownCar, p = g.player; if (c) { p.pos.x = c.pos.x + 1.5; p.pos.z = c.pos.z + 1.5; } });
        await page.waitForTimeout(500);
        const r0 = await page.evaluate(() => { const p = window.__gye.player; return p.vehicle ? 'ya' : String(p.toggleCar()); });
        await page.waitForTimeout(6000);
        const r1 = await page.evaluate(() => { const g = window.__gye, p = g.player, c = g.ownCar;
          if (!p.vehicle && c) { p.entering = null; p.vehicle = c; c.driver = p; p.mesh.visible = false; return 'forzado'; } return p.vehicle ? 'dentro' : 'sin carro'; });
        console.log('carro', spot.key, r0, r1);
        await page.keyboard.down('w'); await page.waitForTimeout(1800); await page.keyboard.up('w');
        await page.waitForTimeout(2500);
      }
      if (spot.lamp || spot.moon) {
        // al lado de un poste de la calle (o mirando hacia la luna) y unos pasos para que la cámara se acomode
        await page.evaluate(({ lamp, moon }) => {
          const g = window.__gye, p = g.player, L = g.noche.lampList;
          if (lamp && L) {
            let best = -1, bd = 1e9;
            for (let i = 0; i < L.length; i += 7) {
              if (L[i + 3] < 6 || L[i + 3] > 8.5) continue;
              const d = Math.hypot(L[i] - p.pos.x, L[i + 2] - p.pos.z);
              if (d < bd) { bd = d; best = i; }
            }
            if (best >= 0) { p.pos.x = L[best] + 1.2; p.pos.z = L[best + 2] + 1.2; }
          }
          if (moon) {
            // la luna sale frente al sol; para la captura se pone el sol justo detrás de la cámara
            const d = g.daynight, f = new g.camera.position.constructor();
            d.update = () => { d.apply(); g.camera.getWorldDirection(f); d.dir.set(-f.x, -(f.y + 0.45), -f.z).normalize(); };
          }
        }, { lamp: !!spot.lamp, moon: !!spot.moon });
        await page.waitForTimeout(3000);
        await page.keyboard.down('w'); await page.waitForTimeout(250); await page.keyboard.up('w');
      }
      await page.waitForTimeout(2500);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info;
        let signs = 0, streaks = 0;
        g.scene.traverse((o) => {
          if (o.material === g.noche.neonMat && o.geometry.index) signs += o.geometry.index.count / 6;
          if (o.material === g.noche.streakMat) streaks += o.geometry.instanceCount;
        });
        return { calls: r.render.calls, triangles: r.render.triangles, programs: (r.programs || []).length, hour: g.daynight.hour.toFixed(2), calidad: g.look ? g.look.name : '-', clima: g.lluvia.label, lluvia: +g.lluvia.rain.toFixed(2), mojado: +g.lluvia.wet.toFixed(2), nubes: +g.lluvia.cloud.toFixed(2), letreros: signs, reflejosAgua: streaks, postesPiso: g.noche.lampList ? g.noche.lampList.length / 7 : 0, postesCerca: g.noche.lampN || 0, distPiso: Math.round(g.noche.lampNear || 0), ao: (() => { try { const f = g.world.forest, a = f.ao, m = a.instanceMatrix.array; return { n: a.count, vis: a.visible, inScene: !!a.parent, op: f.aoMat && f.aoMat.opacity, y: m[13], base: f.aoBase && f.aoBase.length, s: m[0], near: f.stats().near, px: g.player.pos.x, py: g.player.pos.y, aoR: f.aoR }; } catch (e) { return String(e); } })() };
      });
      const file = `${prefix}${size.name}-${spot.key}.png`;
      await page.screenshot({ path: `${out}/${file}`, timeout: 120000 });
      for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1300); }
      await page.waitForTimeout(3000);
      await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}-cerca.png` });
      report.push({ file, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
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
