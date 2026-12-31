// Mira los caminos de tierra en la página ya publicada y busca parpadeo contra el terreno: dibuja varios cuadros seguidos
// moviendo la cámara 1 cm y cuenta los puntos que saltan de color, con la tierra puesta y sin ella.
// Uso: BASE=https://… node pipeline/publicado-tierra.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas', base = process.env.BASE;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const VISTAS = {
  joya: ['en=-4282,-15538', [[[-4288, 1.9, -15552], [-4276, 0, -15527]], [[-4270, 80, -15540], [-4295, 0, -15590]], [[-4268, 2.4, -15470], [-4271.8, 0, -15488]]]],
  curva: ['en=-4318,-15688', [[[-4334, 1.8, -15716], [-4305, 0, -15640]], [[-4334, 25, -15716], [-4305, 0, -15640]]]],
};
const report = [];
await Promise.all(Object.entries(VISTAS).flatMap(([key, [q, vs]]) => ['alta', 'media'].map(async (cal) => {
  const errors = [], row = { key, cal, errors };
  try {
    const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${base}?${q}&hora=15.5&cielo=despejado&lluvia=no&calidad=${cal}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await page.click('#play'); await page.waitForTimeout(9000);
    row.vistas = await page.evaluate((vs) => {
      const g = window.__gye, r = g.renderer, gl = r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, t = [];
      g.scene.traverse((o) => { if (o.name === 'tierra') t.push(o); });
      const y = (p) => [p[0], p[1] + g.suelo.heightAt(p[0], p[2]), p[2]];
      const foto = (c, l, k) => { const cam = g.camera; cam.position.set(c[0] + k * 0.01, c[1] + k * 0.004, c[2] + k * 0.007); cam.lookAt(...l); cam.updateMatrixWorld(); r.render(g.scene, cam); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      const saltan = (c, l) => { const f = [0, 1, 2, 3].map((k) => foto(c, l, k)); let n = 0; for (let i = 0; i < f[0].length; i += 4) { let m = 0; for (let k = 1; k < 4; k++) m = Math.max(m, Math.abs(f[k][i] - f[k - 1][i]) + Math.abs(f[k][i + 1] - f[k - 1][i + 1])); if (m > 60) n++; } return n; };
      return vs.map(([c, l]) => { const a = y(c), b = y(l), con = saltan(a, b); for (const o of t) o.visible = false; const sin = saltan(a, b); for (const o of t) o.visible = true; return { con, sin, de: W * H, mallas: t.length }; });
    }, vs);
    await page.screenshot({ path: `${out}/${key}-${cal}.jpg`, type: 'jpeg', quality: 85 });
  } catch (e) { row.failed = String(e); }
  report.push(row); console.log(JSON.stringify(row));
})));
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report));
if (report.some((r) => r.failed || r.errors.length)) process.exit(1);
