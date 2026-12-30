// Carros negros sobre el asfalto: capturas con la cámara del juego para ver si se distinguen de la calle.
// Pone en fila, en el carril del Deepal del personaje, cuatro carros negros de modelos distintos, uno
// blanco y uno gris (para comparar), y saca la vista del juego y un acercamiento a la fila, de día, al
// atardecer y de noche (toque de queda), en computadora y teléfono.
// Uso: node pipeline/shots-negros.mjs capturas   (BASE=https://… para probar la versión publicada)
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
const tag = process.env.TAG || 'despues';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const sizes = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const report = [];
const ROW = [['m_kia_sportage', '#16181b'], ['m_hyundai_sonata', '#16181b'], ['m_chevrolet_aveo', '#f3f3f0'], ['m_chery_tiggo_4_pro', '#16181b'],
  ['m_toyota_hilux', '#16181b'], ['m_chevrolet_spark', '#6d7378'], ['m_suzuki_swift', '#16181b']];

const SPOTS = (process.env.SPOTS || 'seminario,rotonda').split(',');
for (const spot of SPOTS) for (const size of ['pc', 'tel']) {
  const ctx = await browser.newContext(sizes[size]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(200000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=' + spot + '&hora=11', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(4000);
  const placed = await page.evaluate((ROW) => {
    const g = window.__gye, T = g.traffic, own = g.ownCar, V = own.constructor;
    for (const v of [...T.vehicles]) if (v !== own) T.removeVehicle(v);
    T.maxCars = 0; T.target = 0; // que no salgan más carros mientras se toman las capturas
    const fx = Math.cos(own.heading), fz = Math.sin(own.heading);
    const list = [];
    ROW.forEach(([type, paint], i) => {
      const k = i < 3 ? -(i + 1) : i - 2; // tres atrás del Deepal y cuatro adelante
      const v = new V(T.world, type, own.pos.x + fx * k * 6.2, own.pos.z + fz * k * 6.2, own.heading);
      T.addVehicle(v);
      g.repaintCar(v, paint);
      list.push(type + ' ' + paint);
    });
    // el personaje al lado de la fila, para que la cámara del juego la tenga al centro
    g.player.pos.x = own.pos.x - fz * 3.2; g.player.pos.z = own.pos.z + fx * 3.2;
    return list;
  }, ROW);
  // diagnóstico: de qué color sale el asfalto junto al Deepal y qué lo oscurece (textura, sombra)
  if (size === 'pc' && spot === SPOTS[0]) {
    const d = await page.evaluate(() => {
      const g = window.__gye, own = g.ownCar, R = g.renderer, gl = R.getContext();
      const d = window.__gye.daynight; d.hour = 11; d.apply();
      const fx = Math.cos(own.heading), fz = Math.sin(own.heading);
      const P = own.mesh.position.clone(); P.x += fz * 2.6; P.z -= fx * 2.6; P.y += 0.12;
      const C = new (P.constructor)();
      const px = () => {
        R.setRenderTarget(null); R.render(g.scene, g.camera);
        C.copy(P).project(g.camera);
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, x = Math.round((C.x + 1) / 2 * w), y = Math.round((C.y + 1) / 2 * h);
        const b = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
        return [x, y, Array.from(b.slice(0, 3)).map((v) => v.toString(16).padStart(2, '0')).join('')];
      };
      const out = {};
      out.base = px();
      const roadMat = g.world.mat.road, map = roadMat.map;
      roadMat.map = null; roadMat.needsUpdate = true; out.sinTextura = px(); roadMat.map = map; roadMat.needsUpdate = true;
      const sun = g.look.sun; const cs = sun.castShadow; sun.castShadow = false; out.sinSombra = px(); sun.castShadow = cs;
      out.sol = [sun.intensity, sun.color.getHexString(), sun.position.toArray().map((v) => Math.round(v))];
      return out;
    });
    console.log('ASFALTO', JSON.stringify(d));
    report.push({ asfalto: d });
  }
  for (const [name, hour] of [['dia', 11], ['tarde', 17.2], ['noche', 21.5]]) {
    await page.evaluate((h) => { const d = window.__gye.daynight; d.hour = h; d.apply(); }, hour);
    await page.waitForTimeout(2500);
    await page.evaluate((h) => { const d = window.__gye.daynight; d.hour = h; d.apply(); }, hour);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${tag}-${spot}-${size}-${name}.jpg`, type: 'jpeg', quality: 85 });
    // acercamiento a la fila con la misma inclinación de la cámara del juego
    const url = await page.evaluate(() => {
      const g = window.__gye, own = g.ownCar, cam = g.camera.clone();
      const dir = new (cam.position.constructor)().subVectors(cam.position, own.mesh.position).normalize();
      cam.fov = 26; cam.updateProjectionMatrix();
      cam.position.copy(own.mesh.position).addScaledVector(dir, 62);
      cam.lookAt(own.mesh.position);
      g.renderer.render(g.scene, cam);
      const tri = g.renderer.info.render.triangles;
      return { img: g.renderer.domElement.toDataURL('image/jpeg', 0.88), tri };
    });
    fs.writeFileSync(`${out}/${tag}-${spot}-${size}-${name}-cerca.jpg`, Buffer.from(url.img.split(',')[1], 'base64'));
    const tri = await page.evaluate(() => window.__gye.renderer.info.render.triangles);
    report.push({ spot, size, name, placed: placed.length, triangles: tri, errors: [...errors] });
    console.log(spot, size, name, 'triángulos', tri, errors.length ? 'ERRORES ' + errors.join(' | ') : '');
  }
  await ctx.close();
}
fs.writeFileSync(`${out}/${tag}-resumen.json`, JSON.stringify(report, null, 2));
await browser.close();
