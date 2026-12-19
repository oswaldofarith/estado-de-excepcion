// Capturas de sanagustin.js en un Chromium sin pantalla, en computadora y teléfono: va a la Iglesia de San Agustín
// (Pedro Moncayo y Urdaneta), espera que se arme, toma la vista del juego y vistas de la fachada, la portada, las torres
// y la cúpula, la casona de soportales, el colegio sobre Pedro Moncayo, el patio, desde arriba y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-sanagustin.mjs capturas
// Con BASE=<dirección del juego publicado> prueba el juego publicado.
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
// vistas fijas (x, altura sobre el suelo, z), sacadas de los marcos de sanagustin.js
const VIEWS = [{"name":"fachada","eye":[-449.8,9,-402.3],"look":[-440.7,17,-449.4]},{"name":"oblicua","eye":[-489.2,22,-420.1],"look":[-436.3,13,-466.9]},{"name":"portada","eye":[-440.8,3,-433.1],"look":[-437.8,10,-448.8]},{"name":"colegio","eye":[-441.5,7,-558.9],"look":[-443.8,9,-516]},{"name":"aerea","eye":[-357.3,85,-383.3],"look":[-415.8,0,-487.6]},{"name":"casona","eye":[-398.2,5,-421.2],"look":[-407.6,6,-444.4]},{"name":"patio","eye":[-369.4,30,-540.7],"look":[-414.9,5,-495.6]},{"name":"cupula","eye":[-391.7,32,-477.8],"look":[-431.7,24,-480.3]}];
async function shot(page, V) {
  const data = await page.evaluate((V) => {
    const g = window.__gye, s = g.landmarks.north.sites.find((q) => q.key === 'sanagustin');
    const T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    const y0 = s.obj ? s.obj.position.y : 0;
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    cam.position.set(V.eye[0], y0 + V.eye[1], V.eye[2]);
    cam.lookAt(V.look[0], y0 + V.look[1], V.look[2]);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, V);
  return Buffer.from(data.split(',')[1], 'base64');
}


async function probe(page, V, pts) {
  return page.evaluate(([V, pts]) => {
    const g = window.__gye, s = g.landmarks.north.sites.find((q) => q.key === 'sanagustin');
    const T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    const y0 = s.obj ? s.obj.position.y : 0;
    cam.position.set(V.eye[0], y0 + V.eye[1], V.eye[2]); cam.lookAt(V.look[0], y0 + V.look[1], V.look[2]); cam.updateMatrixWorld(true);
    g.scene.updateMatrixWorld(true);
    const V3 = cam.position.constructor;
    const res = [];
    for (const [nx, ny] of pts) {
      const o = cam.position.clone(), d = new V3(nx, ny, 0.5).unproject(cam).sub(o).normalize();
      let best = null;
      const A = new V3(), B = new V3(), C = new V3(), e1 = new V3(), e2 = new V3(), pv = new V3(), tv = new V3(), qv = new V3();
      g.scene.traverse((m) => {
        if (!m.isMesh || !m.geometry || !m.visible || m.isInstancedMesh) return;
        let vis = true; for (let q = m; q; q = q.parent) if (!q.visible) vis = false; if (!vis) return;
        const pos = m.geometry.getAttribute('position'); if (!pos) return;
        const idx = m.geometry.index, n = idx ? idx.count : pos.count, W = m.matrixWorld;
        for (let i = 0; i < n; i += 3) {
          const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
          A.fromBufferAttribute(pos, ia).applyMatrix4(W); B.fromBufferAttribute(pos, ib).applyMatrix4(W); C.fromBufferAttribute(pos, ic).applyMatrix4(W);
          if (A.distanceTo(o) > 80 && B.distanceTo(o) > 80 && C.distanceTo(o) > 80) continue;
          e1.subVectors(B, A); e2.subVectors(C, A); pv.crossVectors(d, e2); const det = e1.dot(pv); if (Math.abs(det) < 1e-9) continue;
          tv.subVectors(o, A); const u = tv.dot(pv) / det; if (u < 0 || u > 1) continue; qv.crossVectors(tv, e1); const v = d.dot(qv) / det; if (v < 0 || u + v > 1) continue;
          const t = e2.dot(qv) / det; if (t > 0.5 && (!best || t < best.t)) {
            const col = m.geometry.getAttribute('color');
            const chain = []; for (let q = m; q; q = q.parent) chain.push((q.name || q.type) + (q.userData && Object.keys(q.userData).length ? JSON.stringify(q.userData).slice(0, 60) : ''));
            best = { t: +t.toFixed(2), p: o.clone().addScaledVector(d, t).toArray().map((x) => +x.toFixed(1)), chain: chain.slice(0, 6).join(' < '), n: pos.count, col: col ? [col.getX(ia), col.getY(ia), col.getZ(ia)].map((x) => +x.toFixed(2)) : null, mat: m.material && m.material.type, tri: [A, B, C].map((P) => P.toArray().map((x) => +x.toFixed(1))) };
          }
        }
      });
      res.push({ nx, ny, best });
    }
    return res;
  }, [V, pts]);
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=sanagustin&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  const ok = await page.evaluate(() => {
    const g = window.__gye, i = g.landmarks.info.find((y) => y.key === 'sanagustin');
    if (!i) return false;
    g.player.heading = Math.atan2(i.z - g.player.pos.z, i.x - g.player.pos.x);
    return true;
  });
  check(size, '?en=sanagustin existe', ok);
  if (!ok) { await ctx.close(); continue; }
  check(size, 'se arma San Agustín', await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'sanagustin'); return s && s.obj; }, 40000));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  const info = await page.evaluate(() => {
    const g = window.__gye, p = g.player.pos, r = {};
    for (const k of ['sanagustin', 'colegiosanagustin']) { const i = g.landmarks.info.find((x) => x.key === k); r[k] = i ? { name: i.name, d: Math.hypot(i.x - p.x, i.z - p.z) } : null; }
    const s = g.landmarks.north.sites.find((q) => q.key === 'sanagustin');
    let tris = 0; if (s && s.obj) s.obj.traverse((m) => { if (m.isMesh && m.geometry.index) tris += m.geometry.index.count / 3; });
    return { r, tris, blocked: typeof g.world.blocked === 'function' ? g.world.blocked(g.landmarks.info.find((x) => x.key === 'sanagustin').x, g.landmarks.info.find((x) => x.key === 'sanagustin').z) : null };
  });
  for (const [k, v] of Object.entries(info.r)) check(size, 'está en el mapa: ' + k, v && v.d < 120, v ? `${v.name} a ${v.d.toFixed(0)} m del jugador` : '');
  results.push({ size, name: 'triángulos de San Agustín', ok: true, extra: String(Math.round(info.tris)) });
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  if (!tel) fs.writeFileSync(`${out}/sonda.json`, JSON.stringify(await probe(page, VIEWS.find((v) => v.name === 'colegio'), [[0.03, 0.42], [0.2, 0.42], [0.3, 0.3], [-0.2, 0.4], [0.1, 0.33]]), null, 1));
  for (const V of VIEWS) if (!tel || ['fachada', 'oblicua', 'colegio', 'aerea'].includes(V.name)) fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V));
  if (!tel) {
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    for (const n of ['fachada', 'colegio']) fs.writeFileSync(`${out}/${size}-noche-${n}.png`, await shot(page, VIEWS.find((v) => v.name === n)));
    await page.evaluate(() => window.__gye.daynight.skip(-10));
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo (swiftshader)', ok: true, extra: fps.toFixed(1) });
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  // el otro punto de partida: frente al colegio
  await page.goto(base + sep + 'en=colegiosanagustin&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  await page.evaluate(() => { const g = window.__gye, i = g.landmarks.info.find((y) => y.key === 'colegiosanagustin'); if (i) g.player.heading = Math.atan2(i.z - g.player.pos.z, i.x - g.player.pos.x); });
  await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'sanagustin'); return s && s.obj && window.__gye.world.pending === 0; }, 60000);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/${size}-juego-colegio.png` });
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
