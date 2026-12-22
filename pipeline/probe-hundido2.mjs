// Diagnóstico 2: se lleva al personaje a varios puntos de Puerto Santa Ana con la vista baja y la cámara
// mirando a los cerros, y se anota la altura del personaje, del piso y de la superficie más alta bajo él.
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const PTS = (process.env.PTS || '800,-1395,90;790,-1385,90;815,-1380,120;780,-1405,80;830,-1400,110;805,-1360,90;760,-1345,90;850,-1380,150').split(';').map((s) => s.split(',').map(Number));
const report = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${base}?en=757,-1405&hora=15&lluvia=si&vista=baja&calidad=alta`, { waitUntil: 'load' });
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
  const f = `p2-${x}_${z}.png`;
  await page.screenshot({ path: `${out}/${f}` });
  report.push({ x, z, f, ...info });
  console.log(JSON.stringify(report[report.length - 1]));
}
report.push({ errors });
await browser.close();
fs.writeFileSync(`${out}/probe2.json`, JSON.stringify(report, null, 1));
