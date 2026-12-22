// Diagnóstico: qué malla queda por encima del piso donde se para el personaje (Puerto Santa Ana y otros puntos).
// Uso: BASE=http://localhost:4173/ node pipeline/probe-hundido.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const SPOTS = (process.env.SPOTS || '745,-1405;760,-1390;720,-1420;790,-1380').split(';');
const report = [];
for (const s of SPOTS) {
  for (const ll of ['si', 'no']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    try {
      await page.goto(`${base}?en=${s}&hora=15&lluvia=${ll}&calidad=alta`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(9000);
      const info = await page.evaluate(() => {
        const g = window.__gye;
        const p = g.player.mesh.position;
        const res = { pos: [p.x, p.y, p.z].map((v) => +v.toFixed(2)), groundY: +(+g.suelo.groundY(p.x, p.z, p.y)).toFixed(2), heightAt: +g.suelo.heightAt(p.x, p.z).toFixed(2) };
        // rayos hacia abajo en una grilla: la primera superficie y lo que es
        const hits = [];
        const meshes = [];
        g.scene.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
        res.meshCount = meshes.length;
        res.note = 'ok';
        const describe = (o) => {
          const chain = []; let q = o; while (q && chain.length < 6) { chain.push((q.name || q.type) + (q.userData && Object.keys(q.userData).length ? '{' + Object.keys(q.userData).join(',') + '}' : '')); q = q.parent; }
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          const pos = o.geometry && o.geometry.attributes.position;
          return { chain: chain.join(' < '), mat: m && m.type, color: m && m.color && '#' + m.color.getHexString(), vcol: !!(m && m.vertexColors), verts: pos ? pos.count : 0, ro: o.renderOrder, layers: o.layers.mask, matName: m && m.name, cacheKey: m && m.customProgramCacheKey ? String(m.customProgramCacheKey()) : '' };
        };
        res.describeFn = true;
        window.__probeMeshes = meshes;
        window.__describe = describe;
        return res;
      });
      // rayos con el Raycaster del módulo three del juego (lo tomamos de import dinámico del bundle si existe)
      const rays = await page.evaluate(() => {
        const g = window.__gye, meshes = window.__probeMeshes, describe = window.__describe;
        const p = g.player.pos;
        // Raycaster: construido a partir de la clase que usa el renderer no está expuesta; hacemos intersección manual por triángulos
        const out = [];
        const tri = (ax, ay, az, bx, by, bz, cx, cy, cz, x, z) => {
          const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
          if (Math.abs(d) < 1e-9) return null;
          const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v;
          if (u < -1e-6 || v < -1e-6 || w < -1e-6) return null;
          return u * ay + v * by + w * cy;
        };
        const pts = [];
        for (let dz = -30; dz <= 30; dz += 10) for (let dx = -30; dx <= 30; dx += 10) pts.push([p.x + dx, p.z + dz]);
        for (const [x, z] of pts) {
          const list = [];
          for (const o of meshes) {
            const geo = o.geometry; if (!geo || !geo.attributes.position) continue;
            if (!geo.boundingBox) geo.computeBoundingBox();
            o.updateWorldMatrix(true, false);
            const e = o.matrixWorld.elements;
            // solo mallas sin rotación (casi todas las del mundo)
            if (Math.abs(e[0] - 1) > 1e-3 || Math.abs(e[5] - 1) > 1e-3 || Math.abs(e[10] - 1) > 1e-3) continue;
            const bb = geo.boundingBox, tx = e[12], ty = e[13], tz = e[14];
            if (x < bb.min.x + tx || x > bb.max.x + tx || z < bb.min.z + tz || z > bb.max.z + tz) continue;
            if (o.isInstancedMesh) continue;
            const pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : null;
            const n = idx ? idx.length / 3 : pos.length / 9;
            let best = -Infinity;
            for (let t = 0; t < n; t++) {
              const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
              const y = tri(pos[a * 3] + tx, pos[a * 3 + 1] + ty, pos[a * 3 + 2] + tz, pos[b * 3] + tx, pos[b * 3 + 1] + ty, pos[b * 3 + 2] + tz, pos[c * 3] + tx, pos[c * 3 + 1] + ty, pos[c * 3 + 2] + tz, x, z);
              if (y !== null && y > best && y < 3) best = y;
            }
            if (best > -Infinity) list.push({ y: +best.toFixed(2), ...describe(o) });
          }
          list.sort((a, b) => b.y - a.y);
          out.push({ x: +x.toFixed(1), z: +z.toFixed(1), h: +g.suelo.heightAt(x, z).toFixed(2), gy: +g.suelo.groundY(x, z).toFixed(2), top: list.slice(0, 5) });
        }
        return out;
      });
      await page.screenshot({ path: `${out}/probe-${s.replace(/[,]/g, '_')}-${ll}.png` });
      report.push({ spot: s, lluvia: ll, ...info, rays, errors });
    } catch (e) {
      report.push({ spot: s, lluvia: ll, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]).slice(0, 3000));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/probe.json`, JSON.stringify(report, null, 1));
