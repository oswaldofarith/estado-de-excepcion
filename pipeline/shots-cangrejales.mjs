// Capturas del Bulevar de Los Sauces (la zona de los cangrejales) de día y de noche, en computadora y teléfono,
// en Chromium sin pantalla (WebGL por software). Llega con ?en=cangrejales y mira desde la calle y desde arriba.
// Uso: BASE=http://localhost:4173/ node pipeline/shots-cangrejales.mjs carpeta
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
const spots = [
  { key: 'llegada-noche', q: 'en=cangrejales&hora=21' },
  { key: 'llegada-dia', q: 'en=cangrejales&hora=13' },
  { key: 'mesas-noche', q: 'en=cangrejales&hora=22', look: 'mesa' },
  { key: 'mesas-dia', q: 'en=cangrejales&hora=12', look: 'mesa' },
  { key: 'arriba-noche', q: 'en=cangrejales&hora=21', look: 'arriba' },
  { key: 'norte-noche', q: 'en=-1860,-7745&hora=20', look: 'mesa' },
  { key: 'sur-noche', q: 'en=-1862,-7390&hora=23', look: 'mesa' },
  { key: 'baja-noche', q: 'en=cangrejales&hora=21', only: 'tel', extra: 'calidad=baja' },
  // vista baja: la gente, las mesas y las sillas a tamaño real, con el protagonista parado junto a una mesa
  { key: 'mesas-vista-baja', q: 'en=cangrejales&hora=21', look: 'baja', low: true },
];
for (const size of sizes) {
  for (const spot of spots) {
    if (spot.only && spot.only !== size.name) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    try {
      await page.goto(`${base}?${spot.q}&${spot.extra || size.q}`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(8000);
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(2000);
      if (spot.low) {
        await page.evaluate(() => window.__gye.setView(true));
        await page.waitForFunction(() => window.__gye.gente.k < 0.7, null, { timeout: 30000 });
      }
      if (spot.look) {
        const ok = await page.evaluate((kind) => {
          const g = window.__gye, c = g.cangrejales, p = g.player, cam = g.camera;
          if (!c) return false;
          let best = null, bd = Infinity;
          for (const part of c.parts.values()) for (const s of part.seats) { const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z + 12); if (d < bd) { bd = d; best = s; } }
          if (!best) return false;
          if (kind === 'baja') {
            // parado al lado de la mesa; la cámara mira desde la vereda, del otro lado del personaje
            p.pos.x = best.tx + (best.tz - best.z) * 1.6; p.pos.z = best.tz + (best.x - best.tx) * 1.6; p.speed = 0; p.sync();
            c.lookA = Math.atan2(p.pos.z - best.tz, p.pos.x - best.tx) + 0.5;
            return true;
          }
          const t = kind === 'arriba'
            ? { x: best.x + 4, y: 0, z: best.z + 30, cx: best.x - 40, cy: 34, cz: best.z - 55 }
            : kind === 'baja'
              ? { x: best.tx, y: best.y + 0.9, z: best.tz, cx: best.tx - 4.5, cy: best.y + 1.9, cz: best.tz - 3.5 }
              : { x: best.x + 1.5, y: 1.4, z: best.z, cx: best.x - 9, cy: 3.2, cz: best.z - 7 };
          const la = cam.lookAt.bind(cam);
          cam.lookAt = () => { cam.position.set(t.cx, t.cy, t.cz); la(t.x, t.y, t.z); };
          return true;
        }, spot.look);
        if (!ok) throw new Error('no hay mesas cerca');
        await page.waitForTimeout(2500);
      }
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info, c = g.cangrejales, p = g.player;
        return {
          calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, programs: (r.programs || []).length,
          calidad: g.look ? g.look.name : '-', gente: c ? c.visible : -1, carros: c ? c.parked : -1, locales: c ? c.stats : null,
          jugador: [Math.round(p.pos.x * 10) / 10, Math.round(p.pos.z * 10) / 10], carro: g.ownCar ? [Math.round(g.ownCar.pos.x * 10) / 10, Math.round(g.ownCar.pos.z * 10) / 10] : null,
          aviso: document.getElementById('toast') ? document.getElementById('toast').innerText.slice(0, 120) : '',
        };
      });
      if (spot.look === 'baja') {
        // cámara propia (la de la vista baja sigue al personaje): de lado, a la altura de los ojos
        const url = await page.evaluate(() => {
          const g = window.__gye, p = g.player, cam = g.camera.clone(), c = g.renderer.domElement;
          const y = p.mesh.position.y;
          cam.fov = 45; cam.near = 0.2; cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
          const a = (g.cangrejales.lookA || 0);
          cam.position.set(p.pos.x + Math.cos(a) * 5.5, y + 1.7, p.pos.z + Math.sin(a) * 5.5);
          cam.up.set(0, 1, 0); cam.lookAt(p.pos.x - Math.cos(a) * 0.8, y + 1.0, p.pos.z - Math.sin(a) * 0.8);
          g.renderer.render(g.scene, cam);
          return c.toDataURL('image/png');
        });
        fs.writeFileSync(`${out}/${size.name}-${spot.key}.png`, Buffer.from(url.split(',')[1], 'base64'));
      } else await page.screenshot({ path: `${out}/${size.name}-${spot.key}.png`, timeout: 120000 });
      if (!spot.look) {
        for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1300); }
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${out}/${size.name}-${spot.key}-cerca.png`, timeout: 120000 });
      }
      report.push({ file: `${size.name}-${spot.key}`, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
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
