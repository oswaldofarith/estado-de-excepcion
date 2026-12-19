// Capturas de celeste.js en un Chromium sin pantalla, en computadora y teléfono: va a cada lugar de Ciudad Celeste, El Batán
// e Isla Celeste con su ?en=, espera que se arme y toma la vista del juego y vistas de cerca desde arriba y de lado; en
// computadora también dos vistas generales (la Av. León Febres Cordero y la isla) y vistas de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-celeste.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
// [?en=, sitio que se arma, aviso del mapa]
const KEYS = [['plazabatan', 'ce-plazabatan', 'ce-plazabatan'], ['batantown', 'ce-batantown', 'ce-batantown'], ['colegiomenor', 'ce-colmenor', 'ce-colmenor'],
  ['buijo', 'ce-buijo', 'ce-buijo'], ['bicentenario', 'ce-bicentenario', 'ce-bicentenario'], ['parquemagno', 'ce-gate-magno', 'ce-urb-magno'],
  ['plazaceleste', 'ce-plazaceleste', 'ce-plazaceleste'], ['piazzaceleste', 'ce-piazza', 'ce-piazza'], ['plazamia', 'ce-plazamia', 'ce-plazamia'],
  ['humboldtsamborondon', 'ce-humboldt', 'ce-humboldt'], ['portoceleste', 'ce-porto', 'ce-porto'], ['estribor', 'ce-gate-estribor', 'ce-urb-estribor'],
  ['clubbabor', 'ce-clubbabor', 'ce-clubbabor'], ['islaceleste', 'ce-malecon', 'ce-isla']];
const NIGHT = ['plazaceleste', 'piazzaceleste', 'clubbabor'];

// el objeto del lugar en la escena y su aviso
const FIND_OBJ = `(g, [en, sk, ik]) => {
  const i = g.landmarks.info.find((q) => q.key === ik);
  const s = g.landmarks.north.sites.find((q) => q.key === sk);
  return { obj: s && s.obj, i };
}`;

async function view(page, key, ang, tilt, k = 1.15, center = null) { // key: la fila de KEYS
  const data = await page.evaluate(([key, ang, tilt, k, center, F]) => {
    const g = window.__gye, find = eval(F);
    let cx, cy, cz, S;
    if (center) [cx, cy, cz, S] = center;
    else {
      const { obj, i } = find(g, key);
      let box = null;
      if (obj) {
        obj.updateMatrixWorld(true);
        obj.traverse((m) => {
          if (!m.isMesh || !m.geometry || m.userData.text || m.renderOrder >= 3 || (m.material && m.material.blending === 2)) return; // sin letreros ni haces de luz
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
          if (b.isEmpty() || ![b.min.x, b.max.x, b.min.y, b.max.y].every(Number.isFinite)) return;
          if (b.max.x - b.min.x > 2000) return; // haces de luz y planos enormes
          box = box ? box.union(b) : b;
        });
      }
      if (box) { cx = (box.min.x + box.max.x) / 2; cy = (box.min.y + box.max.y) / 2; cz = (box.min.z + box.max.z) / 2; S = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z); }
      else { cx = i.x; cz = i.z; cy = g.player.mesh.position.y; S = i.r * 1.5; }
    }
    const T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 6000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const d = Math.max(28, S * k) * (innerWidth < innerHeight ? 1.25 : 1);
    cam.position.set(cx + Math.cos(ang) * d * Math.cos(tilt), cy + d * Math.sin(tilt), cz + Math.sin(ang) * d * Math.cos(tilt));
    cam.lookAt(cx, cy, cz);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [key, ang, tilt, k, center, FIND_OBJ]);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=plazabatan&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  for (const row of KEYS) {
    const key = row[0];
    const ok = await page.evaluate(([k, F]) => {
      const g = window.__gye, q = g.landmarks.pos[k[0]], { i } = eval(F)(g, k);
      if (!q || !i) return false;
      g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25;
      g.player.heading = Math.atan2(i.z - g.player.pos.z, i.x - g.player.pos.x);
      return true;
    }, [row, FIND_OBJ]);
    check(size, `?en=${key} existe y está en el mapa`, ok);
    if (!ok) continue;
    check(size, `se arma ${key}`, await waitFor(page, (k) => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === k); return s && s.obj; }, 40000, row[1]));
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.waitForTimeout(5000); // que la cámara termine de llegar
    const st = await page.evaluate(([k, F]) => {
      const g = window.__gye, { i } = eval(F)(g, k), p = g.player.pos;
      return { d: Math.hypot(i.x - p.x, i.z - p.z), y: g.player.mesh.position.y, name: i.name };
    }, [row, FIND_OBJ]);
    check(size, `jugador bien parado en ${key}`, Number.isFinite(st.y) && st.d < 400, `${st.name}, a ${st.d.toFixed(0)} m, altura ${st.y.toFixed(1)}`);
    await page.screenshot({ path: `${out}/${size}-${key}.png` });
    fs.writeFileSync(`${out}/${size}-${key}-cerca.png`, await view(page, row, 0.7, 0.55));
    if (!tel) fs.writeFileSync(`${out}/${size}-${key}-lado.png`, await view(page, row, 2.6, 0.15, 0.95));
    if (!tel && NIGHT.includes(key)) {
      await page.evaluate(() => window.__gye.daynight.skip(10));
      await page.waitForTimeout(1500);
      fs.writeFileSync(`${out}/${size}-${key}-noche.png`, await view(page, row, 0.7, 0.35));
      await page.evaluate(() => window.__gye.daynight.skip(-10));
      await page.waitForTimeout(800);
    }
  }
  if (!tel) {
    // vistas generales: la Av. León Febres Cordero desde el Primer Redondel y la isla desde el aire
    await page.evaluate(() => { const g = window.__gye, q = g.landmarks.pos.plazaceleste; g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; });
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.waitForTimeout(2000);
    const c = await page.evaluate(() => { const i = window.__gye.landmarks.info, f = (k) => i.find((q) => q.key === k); return [f('ce-plazaceleste'), f('ce-isla')].map((q) => q && [q.x, q.z]); });
    if (c[0]) fs.writeFileSync(`${out}/${size}-vista-avenida.png`, await view(page, null, 1.9, 0.22, 1, [c[0][0], 20, c[0][1], 700]));
    if (c[1]) fs.writeFileSync(`${out}/${size}-vista-isla.png`, await view(page, null, 0.6, 0.6, 1, [c[1][0], 0, c[1][1], 900]));
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo (swiftshader)', ok: true, extra: fps.toFixed(1) });
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
