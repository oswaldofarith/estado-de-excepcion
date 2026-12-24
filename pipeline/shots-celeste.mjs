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
  ['buijo', 'ce-buijo', 'ce-buijo'], ['riocentroplaza', 'ce-riocentro', 'ce-riocentro'], ['santuario', 'ce-santuario', 'ce-santuario'], ['entradaschoenstatt', 'ce-sch-entrada', 'ce-sch-entrada'], ['bicentenario', 'ce-bicentenario', 'ce-bicentenario'], ['parquemagno', 'ce-etapa-magno', 'ce-urb-magno'],
  ['plazaceleste', 'ce-plazaceleste', 'ce-plazaceleste'], ['piazzaceleste', 'ce-piazza', 'ce-piazza'], ['plazamia', 'ce-plazamia', 'ce-plazamia'],
  ['humboldtsamborondon', 'ce-humboldt', 'ce-humboldt'], ['colegiohumboldtsamborondon', 'ce-humb-cerco', 'ce-humboldt'], ['canchahumboldt', 'ce-humb-dep', 'ce-humboldt'], ['portoceleste', 'ce-porto', 'ce-porto'], ['estribor', 'ce-etapa-estribor', 'ce-urb-estribor'],
  ['clubbabor', 'ce-clubbabor', 'ce-clubbabor'], ['islaceleste', 'ce-malecon', 'ce-isla'], ['areasocialestribor', 'ce-estsocial', 'ce-estsocial'], ['parqueoasis', 'ce-oasis', 'ce-oasis'], ['casaoasis', 'ce-casaoasis', 'ce-casaoasis'], ['areaverdeestribor', 'ce-estverde', 'ce-estverde']];
// SOLO=humboldt (por ejemplo) prueba solo los lugares cuyo ?en= lo contiene, sin las vistas generales
const SOLO = process.env.SOLO || '';
if (SOLO) KEYS.splice(0, KEYS.length, ...KEYS.filter((r) => r[0].includes(SOLO)));
const NIGHT = ['plazaceleste', 'piazzaceleste', 'clubbabor', 'areasocialestribor'];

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
    const d = Math.max(center && center[4] ? 4 : 28, S * k) * (innerWidth < innerHeight ? 1.25 : 1);
    cam.position.set(cx + Math.cos(ang) * d * Math.cos(tilt), cy + d * Math.sin(tilt), cz + Math.sin(ang) * d * Math.cos(tilt));
    cam.lookAt(cx, cy, cz);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [key, ang, tilt, k, center, FIND_OBJ]);
  return Buffer.from(data.split(',')[1], 'base64');
}

// cada ?en= nuevo, cargado de verdad por la dirección: que exista, que el jugador y su carro no queden dentro de un
// edificio (los de OSM y los de celeste.js) ni en el agua, y una captura de cómo se ve al empezar
const EN = ['plazabatan', 'batantown', 'colegiomenor', 'buijo', 'riocentroplaza', 'hipermarket', 'santuario', 'schoenstatt', 'entradaschoenstatt', 'bicentenario', 'parquemagno', 'plazaceleste', 'piazzaceleste', 'plazamia',
  'humboldtsamborondon', 'colegiohumboldtsamborondon', 'kinderhumboldt', 'canchahumboldt', 'portoceleste', 'estribor', 'clubbabor', 'islaceleste', 'areasocialestribor', 'piscinaestribor', 'parqueoasis', 'oasisestribor', 'casaoasis', 'areaverdeestribor', 'garitababor', 'garitalacostanera', 'garitalaestela', 'laestelaceleste', 'viasamborondon', 'elbatan', 'ciudadceleste', 'tercerredondel'];
const INSIDE = `(g, x, z) => {
  if (g.world.blocked(x, z, 0)) return 'edificio o agua';
  const S = (g.landmarks.north && g.landmarks.north.places && g.landmarks.north.places.celeste) || {};
  const pin = (r) => { let c = false; for (let i = 0, j = r.length / 2 - 1; i < r.length / 2; j = i++) { const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  for (const [k, r] of Object.entries(S)) if (!['isla', 'islaPuente', 'fach'].includes(k) && Array.isArray(r) && r.length >= 6 && typeof r[0] === 'number' && pin(r)) return 'dentro de ' + k;
  return '';
}`;
// una vista desde un punto hacia otro (x, y sobre el suelo, z)
async function look(page, from, to) {
  const data = await page.evaluate(([a, b]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000), y = g.player.mesh.position.y;
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    cam.position.set(a[0], y + a[1], a[2]); cam.lookAt(b[0], y + b[1], b[2]);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [from, to]);
  return Buffer.from(data.split(',')[1], 'base64');
}
async function spawnPass(ctx, size, tel) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  for (const key of EN.filter((k) => k.includes(SOLO))) {
    await page.goto(base + '?en=' + key + '&hora=10', { waitUntil: 'load', timeout: 90000 });
    const ready = await waitFor(page, () => !document.getElementById('play').disabled, 240000);
    if (!ready) { check(size, `?en=${key} carga`, false); continue; }
    if (tel) await page.tap('#play'); else await page.click('#play');
    await page.waitForTimeout(2500);
    const st = await page.evaluate(([k, F]) => {
      const g = window.__gye, q = g.landmarks.pos[k], p = g.player.pos, c = g.ownCar, f = eval(F);
      return { known: !!q, d: q ? Math.hypot(q[0] - p.x, q[1] - p.z) : -1, p: f(g, p.x, p.z), c: c ? f(g, c.pos.x, c.pos.z) : 'sin carro', x: p.x, z: p.z };
    }, [key, INSIDE]);
    check(size, `?en=${key} existe`, st.known);
    check(size, `?en=${key} el jugador empieza afuera`, st.known && !st.p && st.d < 120, `${st.p || 'afuera'}, a ${st.d.toFixed(0)} m del lugar (${st.x.toFixed(0)}, ${st.z.toFixed(0)})`);
    check(size, `?en=${key} el carro queda afuera`, !st.c, st.c || 'afuera');
    await page.screenshot({ path: `${out}/${size}-en-${key}.png` });
  }
  check(size, 'sin errores al cargar cada ?en=', errors.length === 0, errors.slice(0, 5).join(' | '));
  await page.close();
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
  if (!tel && (!SOLO || 'humboldt'.includes(SOLO) || SOLO.includes('humboldt'))) {
    // el Colegio Alemán Humboldt de cerca: la reja del frente desde la avenida, las lamas de Köln y Hamburg, el kínder, las canchas y la pista
    const ok = await page.evaluate(() => { const g = window.__gye, q = g.landmarks.pos.humboldtsamborondon; if (!q) return false; g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; return true; });
    if (ok) {
      await waitFor(page, () => window.__gye.world.pending === 0 && ['ce-humboldt', 'ce-humb-cerco', 'ce-humb-dep'].every((k) => (window.__gye.landmarks.north.sites.find((s) => s.key === k) || {}).obj), 90000);
      await page.waitForTimeout(3000);
      const H = await page.evaluate(() => window.__gye.landmarks.north.places.celeste.humb);
      const B = (k) => H.blds.find((o) => o.k === k);
      const P = (o, u, v) => [o.x + o.ux * u - o.uz * v, o.z + o.uz * u + o.ux * v];
      const G = H.gates.find((g) => g.main);
      if (G) {
        const tx = -G.oz, tz = G.ox;
        fs.writeFileSync(`${out}/${size}-humb-entrada.png`, await look(page, [G.x + G.ox * 28 + tx * 10, 5, G.z + G.oz * 28 + tz * 10], [G.x, 2.5, G.z]));
        fs.writeFileSync(`${out}/${size}-humb-reja.png`, await look(page, [G.x + G.ox * 9 + tx * 40, 2.2, G.z + G.oz * 9 + tz * 40], [G.x + tx * 70, 1.5, G.z + tz * 70]));
      }
      for (const k of ['koln', 'hamburg', 'bremen', 'leipzig']) {
        const o = B(k); if (!o) continue;
        const fv = o.fv || -1, [cx, cz] = P(o, 0, fv * (o.D / 2)), [ex, ez] = P(o, o.L * 0.35, fv * (o.D / 2 + 32));
        fs.writeFileSync(`${out}/${size}-humb-${k}.png`, await look(page, [ex, 7, ez], [cx, 6, cz]));
      }
      const m = B('munchen');
      if (m) {
        const dx = H.plaza.x - m.x, dz = H.plaza.z - m.z, l = Math.hypot(dx, dz);
        fs.writeFileSync(`${out}/${size}-humb-kinder.png`, await look(page, [m.x + (dx / l) * 60, 14, m.z + (dz / l) * 60], [m.x, 3, m.z]));
      }
      fs.writeFileSync(`${out}/${size}-humb-canchas.png`, await look(page, [H.cubierta.x + 30, 18, H.cubierta.z - 35], [H.cubierta.x, 2, H.cubierta.z]));
      if (H.pista) { let x = 0, z = 0; const n = H.pista.length / 2; for (let i = 0; i < H.pista.length; i += 2) { x += H.pista[i] / n; z += H.pista[i + 1] / n; } fs.writeFileSync(`${out}/${size}-humb-pista.png`, await look(page, [x - 120, 45, z + 40], [x, 0, z])); }
      fs.writeFileSync(`${out}/${size}-humb-aire.png`, await look(page, [H.plaza.x + 60, 190, H.plaza.z + 170], [H.plaza.x + 60, 0, H.plaza.z]));
    } else check(size, 'Humboldt de cerca', false, 'sin ?en=humboldtsamborondon');
  }
  if (!tel && !SOLO) {
    // vistas generales: la Av. León Febres Cordero desde el Primer Redondel y la isla desde el aire
    await page.evaluate(() => { const g = window.__gye, q = g.landmarks.pos.plazaceleste; g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; });
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.waitForTimeout(2000);
    const c = await page.evaluate(() => { const i = window.__gye.landmarks.info, f = (k) => i.find((q) => q.key === k); return [f('ce-plazaceleste'), f('ce-isla')].map((q) => q && [q.x, q.z]); });
    if (c[0]) fs.writeFileSync(`${out}/${size}-vista-avenida.png`, await view(page, null, 1.9, 0.22, 1, [c[0][0], 20, c[0][1], 700]));
    if (c[1]) fs.writeFileSync(`${out}/${size}-vista-isla.png`, await view(page, null, 0.6, 0.6, 1, [c[1][0], 0, c[1][1], 900]));
    // las portadas de las etapas, de frente desde la calle de afuera: los tres modelos de garita
    for (const k of ['babor', 'lacostanera', 'laestela', 'estribor', 'labrisa', 'ladorada']) {
      const ok = await page.evaluate((k) => { const g = window.__gye, q = g.landmarks.pos['garita' + k]; if (!q) return false; g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; return true; }, k);
      if (!ok) { check(size, `garita de ${k}`, false, 'sin ?en='); continue; }
      await waitFor(page, (k) => window.__gye.world.pending === 0 && window.__gye.landmarks.north.sites.some((s) => s.key === 'ce-etapa-' + k && s.obj), 60000, k);
      await page.waitForTimeout(2500);
      for (const [nm, side, up, dist] of [['frente', 0, 5, 30], ['lado', 0.75, 9, 34]]) {
        const data = await page.evaluate(([k, side, up, dist]) => {
          const g = window.__gye, C = g.landmarks.north.places.celeste, G = (C.egates || []).find((q) => q.key === k && q.main && !q.via) || (C.egates || []).find((q) => q.key === k);
          const T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 3000), y = g.player.mesh.position.y;
          if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
          const tx = -G.oz, tz = G.ox, ca = Math.cos(side), sa = Math.sin(side);
          const dx = G.ox * ca + tx * sa, dz = G.oz * ca + tz * sa;
          cam.position.set(G.x + dx * dist, y + up, G.z + dz * dist);
          cam.lookAt(G.x, y + 4, G.z);
          g.renderer.render(g.scene, cam);
          return g.renderer.domElement.toDataURL('image/png');
        }, [k, side, up, dist]);
        fs.writeFileSync(`${out}/${size}-garita-${k}-${nm}.png`, Buffer.from(data.split(',')[1], 'base64'));
      }
    }
    // Estribor desde el aire y una calle entre las casas
    await page.evaluate(() => { const g = window.__gye, q = g.landmarks.pos.areasocialestribor; g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; });
    await waitFor(page, () => window.__gye.world.pending === 0 && window.__gye.landmarks.north.sites.filter((s) => s.key.startsWith('ce-estcasas-')).some((s) => s.obj), 60000);
    await page.waitForTimeout(3000);
    const e = await page.evaluate(() => { const i = window.__gye.landmarks.info, f = (k) => i.find((q) => q.key === k); return [f('ce-urb-estribor'), f('ce-estsocial')].map((q) => q && [q.x, q.z]); });
    if (e[0]) fs.writeFileSync(`${out}/${size}-vista-estribor.png`, await view(page, null, 0.9, 0.62, 1, [e[0][0], 0, e[0][1], 330]));
    if (e[1]) fs.writeFileSync(`${out}/${size}-vista-estribor-casas.png`, await view(page, null, 2.2, 0.32, 1, [e[1][0] - 60, 4, e[1][1] + 20, 110]));
    // el Parque Oasis con la casa de al lado desde arriba, y la casa desde la calle y desde el parque
    await page.evaluate(() => { const g = window.__gye, q = g.landmarks.pos.casaoasis; g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; });
    await waitFor(page, () => window.__gye.world.pending === 0 && ['ce-oasis', 'ce-casaoasis'].every((k) => (window.__gye.landmarks.north.sites.find((s) => s.key === k) || {}).obj), 60000);
    await page.waitForTimeout(3000);
    const oc = await page.evaluate(() => { const i = window.__gye.landmarks.info, f = (k) => i.find((q) => q.key === k); return [f('ce-oasis'), f('ce-casaoasis')].map((q) => q && [q.x, q.z]); });
    if (oc[0]) fs.writeFileSync(`${out}/${size}-vista-oasis.png`, await view(page, null, 1.57, 0.85, 1, [oc[0][0] + 10, 0, oc[0][1], 120]));
    if (oc[0]) fs.writeFileSync(`${out}/${size}-vista-oasis-ras.png`, await view(page, null, 1.2, 0.18, 1, [oc[0][0], 3, oc[0][1], 55]));
    if (oc[1]) {
      // la casa desde los mismos lados que las imágenes de Oswaldo: frente, esquina del parque, lateral, ingreso y las dos de atrás
      const cv = await page.evaluate(() => {
        const C = window.__gye.landmarks.north.places.celeste.estribor.casa, [ox, oz] = C.o, [ux, uz] = C.u, vx = -uz, vz = ux;
        const P = (u, v) => [ox + ux * u + vx * v, oz + uz * u + vz * v], A = (du, dv) => Math.atan2(uz * du + vz * dv, ux * du + vx * dv);
        return { vistas: [
          ['frente', P(2.2, 2), 3.9, A(0, -1), 0.06, 24], ['esquina', P(-3.5, 8), 3.6, A(-0.75, -0.66), 0.08, 30], ['lateral', P(-6, 15), 3.4, A(-1, 0.12), 0.05, 19],
          ['ingreso', P(-2.6, 3.5), 3.2, A(-0.45, -0.9), 0.1, 13], ['atras', P(-0.5, 25.5), 3.6, A(-0.2, 1), -0.1, 9], ['atras-cerca', P(1, 26), 2.8, A(-0.65, 0.76), -0.02, 8.5], ['atras-alto', P(0, 24), 6, A(0, 1), 0.38, 19],
        ] };
      });
      // la altura del piso de la casa: lo más bajo de su modelo (el césped del solar)
      const hy = await page.evaluate(() => {
        const s = window.__gye.landmarks.north.sites.find((q) => q.key === 'ce-casaoasis');
        let m = Infinity;
        if (s && s.obj) { s.obj.updateMatrixWorld(true); s.obj.traverse((o) => { if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (Number.isFinite(b.min.y)) m = Math.min(m, b.min.y); }); }
        return Number.isFinite(m) ? m + 0.3 : 0;
      });
      for (const [nm, [x, z], h, ang, tilt, d] of cv.vistas) fs.writeFileSync(`${out}/${size}-casaoasis-${nm}.png`, await view(page, null, ang, tilt, 1, [x, h + hy, z, d, true]));
      // de noche, como la toma nocturna: los bañadores en las lamas y la piedra, los aleros, la luz de adentro y los focos del jardín
      await page.evaluate(() => window.__gye.daynight.skip(10));
      await page.waitForTimeout(1500);
      for (const [nm, [x, z], h, ang, tilt, d] of cv.vistas) if (nm !== 'atras-cerca') fs.writeFileSync(`${out}/${size}-casaoasis-${nm}-noche.png`, await view(page, null, ang, tilt, 1, [x, h + hy, z, d, true]));
      await page.evaluate(() => window.__gye.daynight.skip(-10));
      await page.waitForTimeout(800);
    }
    // el parterre de los ficus frente al parque: césped de bordillo a bordillo y los ficus encima
    const pt = await page.evaluate(() => { const P = window.__gye.landmarks.north.places.celeste.estribor.parque.parterre; if (!P) return null; let x = 0, z = 0; for (let i = 0; i < P.length; i += 2) { x += P[i] * 2 / P.length; z += P[i + 1] * 2 / P.length; } return [x, z]; });
    if (pt) {
      fs.writeFileSync(`${out}/${size}-parterre-ficus.png`, await view(page, null, 1.9, 0.5, 1, [pt[0], 2, pt[1], 48]));
      fs.writeFileSync(`${out}/${size}-parterre-ficus-ras.png`, await view(page, null, 0.3, 0.12, 1, [pt[0], 2, pt[1], 30]));
    }
    // las fachadas de las fotos en una calle de La Estela y en Estribor
    for (const k of ['laestelaceleste', 'lacostanera']) {
      const ok = await page.evaluate((k) => { const g = window.__gye, q = g.landmarks.pos[k] || g.landmarks.pos['garita' + k]; if (!q) return false; g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; return true; }, k);
      if (!ok) continue;
      await waitFor(page, () => window.__gye.world.pending === 0 && window.__gye.landmarks.north.sites.some((s) => s.key.startsWith('ce-fach-') && s.obj), 60000);
      await page.waitForTimeout(3000);
      // tres casas cercanas de modelos distintos, vistas desde la calle
      const hs = await page.evaluate(() => {
        const g = window.__gye, F = g.landmarks.north.places.celeste.fach, p = g.player.pos, all = [];
        for (let i = 0; i + 6 < F.length; i += 7) {
          const mx = (F[i] + F[i + 2]) / 2, mz = (F[i + 1] + F[i + 3]) / 2, W = Math.hypot(F[i + 2] - F[i], F[i + 3] - F[i + 1]), sg = F[i + 4] < 0 ? -1 : 1;
          all.push({ mx, mz, nx: (-(F[i + 3] - F[i + 1]) / W) * sg, nz: ((F[i + 2] - F[i]) / W) * sg, fm: F[i + 6], d: Math.hypot(mx - p.x, mz - p.z) });
        }
        all.sort((a, b) => a.d - b.d);
        const out = [], seen = new Set();
        for (const h of all) { if (h.d > 260 || seen.has(h.fm)) continue; seen.add(h.fm); out.push(h); if (out.length === 3) break; }
        return out;
      });
      for (const h of hs) {
        const data = await page.evaluate((h) => {
          const g = window.__gye, T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 6000);
          cam.position.set(h.mx - h.nx * 17 + h.nz * 4, 4.5, h.mz - h.nz * 17 - h.nx * 4);
          cam.lookAt(h.mx + h.nx * 3, 4, h.mz + h.nz * 3);
          g.renderer.render(g.scene, cam);
          return g.renderer.domElement.toDataURL('image/png');
        }, h);
        fs.writeFileSync(`${out}/${size}-fachada-${k}-modelo${h.fm}.png`, Buffer.from(data.split(',')[1], 'base64'));
      }
    }
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo (swiftshader)', ok: true, extra: fps.toFixed(1) });
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await page.close(); // la página de arriba queda dibujando Estribor y le quita la CPU a la prueba de llegada
  await spawnPass(ctx, size, tel);
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
