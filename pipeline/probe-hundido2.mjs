// Diagnóstico 2: se lleva al personaje a varios puntos de Puerto Santa Ana con la vista baja y la cámara
// mirando a los cerros, y se anota la altura del personaje, del piso y de la superficie más alta bajo él.
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const TAG = process.env.TAG || '';
const QUALS = (process.env.QUALS || 'alta').split(',');
const PTS = (process.env.PTS || '767,-1366,90;740,-1358,110;700,-1350,120;660,-1350,90;975,-1282,60;990,-1262,40').split(';').map((s) => s.split(',').map(Number));
const report = [];
const errors = [];
for (const q of QUALS) {
const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${base}?en=757,-1405&hora=15&lluvia=si&vista=baja&calidad=${q}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
await page.click('#play');
await page.waitForTimeout(8000);
for (const [x, z, hd] of PTS) {
  await page.evaluate(([x, z, hd]) => { const g = window.__gye, p = g.player; p.pos.x = x; p.pos.z = z; p.heading = hd * Math.PI / 180; p.gy = null; p.sync(); }, [x, z, hd]);
  await page.waitForTimeout(3500);
  await page.evaluate(([x, z, hd]) => { const g = window.__gye, p = g.player; p.pos.x = x; p.pos.z = z; p.heading = hd * Math.PI / 180; }, [x, z, hd]);
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const g = window.__gye, p = g.player, m = p.mesh.position;
    const tri = (ax, ay, az, bx, by, bz, cx, cy, cz, x, z) => {
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) return null;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) return null;
      return u * ay + v * by + w * cy;
    };
    const list = [];
    g.scene.traverse((o) => {
      if (!o.isMesh || !o.visible || o.isInstancedMesh || o.isSkinnedMesh) return;
      const geo = o.geometry; if (!geo || !geo.attributes.position) return;
      let q = o; while (q) { if (q === p.mesh) return; q = q.parent; }
      if (!geo.boundingBox) geo.computeBoundingBox();
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      if (Math.abs(e[0] - 1) > 1e-3 || Math.abs(e[5] - 1) > 1e-3 || Math.abs(e[10] - 1) > 1e-3) return;
      const bb = geo.boundingBox, tx = e[12], ty = e[13], tz = e[14], x = m.x, z = m.z;
      if (x < bb.min.x + tx || x > bb.max.x + tx || z < bb.min.z + tz || z > bb.max.z + tz) return;
      const pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : null;
      const n = idx ? idx.length / 3 : pos.length / 9;
      let best = -Infinity;
      for (let t = 0; t < n; t++) {
        const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
        const y = tri(pos[a * 3] + tx, pos[a * 3 + 1] + ty, pos[a * 3 + 2] + tz, pos[b * 3] + tx, pos[b * 3 + 1] + ty, pos[b * 3 + 2] + tz, pos[c * 3] + tx, pos[c * 3 + 1] + ty, pos[c * 3 + 2] + tz, x, z);
        if (y !== null && y > best && y < m.y + 4) best = y;
      }
      if (best === -Infinity) return;
      const chain = []; let r = o; while (r && chain.length < 5) { chain.push((r.name || r.type) + (r.userData && Object.keys(r.userData).length ? '{' + Object.keys(r.userData).join(',') + '}' : '')); r = r.parent; }
      const mt = Array.isArray(o.material) ? o.material[0] : o.material;
      list.push({ y: +best.toFixed(2), chain: chain.join('<'), mat: mt && mt.type, color: mt && mt.color && '#' + mt.color.getHexString(), verts: geo.attributes.position.count, key: mt && mt.customProgramCacheKey ? String(mt.customProgramCacheKey()).slice(0, 40) : '', bb: [bb.min.x + tx, bb.max.x + tx, bb.min.y + ty, bb.max.y + ty, bb.min.z + tz, bb.max.z + tz].map((v) => Math.round(v)) });
    });
    list.sort((a, b) => b.y - a.y);
    return { hero: [m.x, m.y, m.z].map((v) => +v.toFixed(2)), gy: +g.suelo.groundY(m.x, m.z, m.y).toFixed(2), h: +g.suelo.heightAt(m.x, m.z).toFixed(2), inWater: g.world.inWater(m.x, m.z), cam: [g.camera.position.x, g.camera.position.y, g.camera.position.z].map((v) => +v.toFixed(1)), under: list.slice(0, 6) };
  });
  const f = `${TAG}${q}-${x}_${z}.png`;
  await page.screenshot({ path: `${out}/${f}` });
  const over = info.under.filter((u) => u.y > info.hero[1] + 0.3);
  report.push({ tag: TAG, q, x, z, f, tapado: over.length > 0, ...info });
  console.log(JSON.stringify(report[report.length - 1]));
}
await ctx.close();
}
report.push({ errors });
await browser.close();
fs.writeFileSync(`${out}/${TAG}probe2.json`, JSON.stringify(report, null, 1));
