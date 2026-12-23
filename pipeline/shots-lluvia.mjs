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
  // cielo nublado (lo normal en Guayaquil), medio nublado y despejado, de día, de tarde y de noche
  { key: 'arriba-nublado-dia', q: 'en=seminario&hora=10.5&lluvia=no&cielo=nublado', tel: true },
  { key: 'arriba-despejado-dia', q: 'en=seminario&hora=10.5&lluvia=no&cielo=despejado' },
  { key: 'baja-nublado-dia', q: 'en=seminario&hora=10.5&lluvia=no&cielo=nublado&vista=baja', tel: true },
  { key: 'baja-medio-tarde', q: 'en=seminario&hora=17.3&lluvia=no&cielo=medio&vista=baja', tel: true },
  { key: 'baja-despejado-dia', q: 'en=seminario&hora=10.5&lluvia=no&cielo=despejado&vista=baja' },
  { key: 'baja-nublado-noche', q: 'en=seminario&hora=21&lluvia=no&cielo=nublado&vista=baja', tel: true },
  // sin forzar el cielo: como empieza una partida (16:30)
  { key: 'baja-inicio', q: 'en=seminario&hora=16.5&lluvia=no&vista=baja' },
  // vista baja: el personaje en el charco de luz de un poste (los pies no se tapan) y la luna sin nubes
  { key: 'baja-poste-seco', q: 'en=seminario&hora=21&lluvia=no&vista=baja', lamp: true },
  { key: 'baja-luna', q: 'en=seminario&hora=19.3&lluvia=no&cielo=despejado&vista=baja', moon: true },
  { key: 'bares-noche-mojado', q: 'en=-287,-314&hora=21&lluvia=mojado' },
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
        return { calls: r.render.calls, triangles: r.render.triangles, programs: (r.programs || []).length, hour: g.daynight.hour.toFixed(2), calidad: g.look ? g.look.name : '-', clima: g.lluvia.label, lluvia: +g.lluvia.rain.toFixed(2), mojado: +g.lluvia.wet.toFixed(2), nubes: +g.lluvia.cloud.toFixed(2), letreros: signs, reflejosAgua: streaks, postesPiso: g.noche.lampList ? g.noche.lampList.length / 7 : 0, postesCerca: g.noche.lampN || 0, distPiso: Math.round(g.noche.lampNear || 0) };
      });
      const file = `${prefix}${size.name}-${spot.key}.png`;
      await page.screenshot({ path: `${out}/${file}`, timeout: 120000 });
      for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1300); }
      await page.waitForTimeout(1500);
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
