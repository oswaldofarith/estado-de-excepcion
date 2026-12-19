// Capturas de los modelos de carros en un Chromium sin pantalla (WebGL por software):
// - hojas con todos los modelos, de a doce, vistos de tres cuartos por delante, desde arriba (como la
//   cámara del juego) y de tres cuartos por detrás, cada uno solo frente al cielo
// - todos estacionados en filas con la cámara del juego (computadora y teléfono), de día y de noche
// - de noche, un carro chocado de frente: los faros tienen que seguir pegados al carro
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-cars.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
const sizes = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

async function open(size, q) {
  const ctx = await browser.newContext(sizes[size]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(200000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(3000);
  return { ctx, page, errors };
}
const save = (file, url) => fs.writeFileSync(`${out}/${file}`, Buffer.from(url.split(',')[1], 'base64'));

// ---------- hojas de modelos ----------
{
  const { ctx, page, errors } = await open('pc', 'en=seminario&hora=11');
  const all = await page.evaluate(() => {
    const g = window.__gye;
    for (const v of [...g.traffic.vehicles]) g.traffic.removeVehicle(v);
    g.showroom(0);
    const types = g.traffic.vehicles.map((v) => v.type);
    for (const v of [...g.traffic.vehicles]) g.traffic.removeVehicle(v);
    return types.concat(['propio', 'pol_sportage', 'pol_cerato', 'pol_tasman', 'pol_z9', 'mil_poer', 'muni_dmax', 'ambulancia', 'cisterna', 'basura']);
  });
  const per = 12;
  const sheets = [];
  for (let i = 0; i < all.length; i += per) sheets.push(all.slice(i, i + per));
  for (let si = 0; si < sheets.length; si++) {
    const url = await page.evaluate(async (list) => {
      const g = window.__gye, P = g.player.pos, T = g.traffic;
      const V = g.ownCar.constructor;
      const tw = 400, th = 250, sheet = document.createElement('canvas');
      sheet.width = tw * 3; sheet.height = th * list.length;
      const cx = sheet.getContext('2d');
      cx.fillStyle = '#222'; cx.fillRect(0, 0, sheet.width, sheet.height);
      const cam = g.camera.clone();
      cam.fov = 40; cam.aspect = g.renderer.domElement.width / g.renderer.domElement.height; cam.updateProjectionMatrix();
      for (let r = 0; r < list.length; r++) {
        const type = list[r];
        let v;
        try { v = new V(T.world, type, P.x + 3, P.z + 3, 0); T.addVehicle(v); } catch (e) { cx.fillStyle = '#f66'; cx.fillText(type + ' ' + e, 10, r * th + 20); continue; }
        // solo el carro y las luces frente al cielo
        const saved = [];
        let o = v.mesh;
        while (o.parent) { for (const c of o.parent.children) if (c !== o && !c.isLight) { saved.push([c, c.visible]); c.visible = false; } o = o.parent; }
        const L = v.t.L || 4.5, k = Math.max(1, L / 4.6);
        const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx;
        const views = [[4.4 * k, 2.8 * k, 1.5, 0.6], [-3.2 * k, 1.6 * k, 9.5 * k, 0.4], [-4.6 * k, -2.6 * k, 1.6, 0.6]];
        for (let c = 0; c < 3; c++) {
          const [a, b, h, ly] = views[c];
          cam.position.set(v.pos.x + fx * a + sx * b, v.y + h, v.pos.z + fz * a + sz * b);
          cam.lookAt(v.pos.x, v.y + ly, v.pos.z);
          g.renderer.render(g.scene, cam);
          const src = g.renderer.domElement, sw = src.width, sh = src.height;
          // recorte centrado con la proporción de la casilla
          const cw = Math.min(sw, sh * tw / th), ch = cw * th / tw;
          cx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, c * tw, r * th, tw, th);
        }
        for (const [c, vis] of saved) c.visible = vis;
        cx.fillStyle = 'rgba(0,0,0,0.55)'; cx.fillRect(0, r * th, 260, 22);
        cx.fillStyle = '#fff'; cx.font = '14px sans-serif';
        const name = v.t.model ? v.t.model.name + (v.t.taxi ? ' · taxi' : '') : type;
        cx.fillText(name + ' (' + type + ')', 6, r * th + 16);
        T.removeVehicle(v);
      }
      return sheet.toDataURL('image/jpeg', 0.82);
    }, sheets[si]);
    save(`hoja-${si + 1}.jpg`, url);
    console.log('hoja', si + 1, sheets[si].length, 'modelos');
  }
  report.push({ file: 'hoja-*.jpg', types: all.length, errors: [...errors] });
  await ctx.close();
}

// ---------- los cuatro con más detalle: Deepal S05, Haval H6, Sonata e Ioniq 5 ----------
// Cada uno de tres cuartos por delante y por detrás, de lado, de cerca junto al personaje (a su altura)
// y desde arriba como en el juego; y una hoja de noche con las luces prendidas.
{
  const { ctx, page, errors } = await open('pc', 'en=seminario&hora=11');
  const list = [['Deepal S05', '#c5cacf'], ['Haval H6', '#ecece8'], ['Hyundai Sonata', '#1f3550'], ['Hyundai Ioniq 5', '#9fa59a']];
  for (const night of [false, true]) {
    if (night) await page.evaluate(() => { const g = window.__gye; for (let i = 0; i < 9; i++) g.daynight && g.daynight.skip && g.daynight.skip(1); });
    const url = await page.evaluate(async ({ list, night }) => {
      const g = window.__gye, P = g.player.pos, T = g.traffic, V = g.ownCar.constructor;
      for (const v of [...T.vehicles]) if (v !== g.ownCar) T.removeVehicle(v);
      const views = night ? [[5.2, 2.6, 1.3, 0.6, 34], [-5.2, -2.6, 1.3, 0.6, 34]]
        : [[5.2, 2.6, 1.3, 0.6, 34], [-5.2, -2.6, 1.3, 0.6, 34], [0.2, 6.5, 0.9, 0.7, 34], [2.2, 3.0, 1.7, 0.4, 44], [0, 0, 0, 0, 13]];
      const tw = 360, th = 230, cols = views.length;
      const sheet = document.createElement('canvas');
      sheet.width = tw * cols; sheet.height = th * list.length;
      const cx = sheet.getContext('2d');
      cx.fillStyle = '#222'; cx.fillRect(0, 0, sheet.width, sheet.height);
      const cam = g.camera.clone();
      cam.aspect = g.renderer.domElement.width / g.renderer.domElement.height;
      for (let r = 0; r < list.length; r++) {
        const [name, paint] = list[r];
        const id = 'm_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
        const v = new V(T.world, id, P.x + 3, P.z + 3, 0);
        T.addVehicle(v);
        g.repaintCar(v, paint);
        v.lights = night;
        await new Promise((res) => setTimeout(res, 50));
        const saved = [];
        let o = v.mesh;
        while (o.parent) { for (const ch of o.parent.children) if (ch !== o && !ch.isLight && ch !== g.player.mesh) { saved.push([ch, ch.visible]); ch.visible = false; } o = o.parent; }
        const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx;
        for (let c = 0; c < cols; c++) {
          const [a, bb, h, ly, fov] = views[c];
          cam.fov = fov; cam.updateProjectionMatrix();
          if (fov < 20) cam.position.set(v.pos.x, v.y + 30, v.pos.z + 12.6);
          else cam.position.set(v.pos.x + fx * a + sx * bb, v.y + h, v.pos.z + fz * a + sz * bb);
          cam.lookAt(v.pos.x, v.y + ly, v.pos.z);
          g.renderer.render(g.scene, cam);
          const src = g.renderer.domElement, sw = src.width, sh = src.height;
          const cw = Math.min(sw, sh * tw / th), chh = cw * th / tw;
          cx.drawImage(src, (sw - cw) / 2, (sh - chh) / 2, cw, chh, c * tw, r * th, tw, th);
        }
        for (const [ch, vis] of saved) ch.visible = vis;
        cx.fillStyle = 'rgba(0,0,0,0.6)'; cx.fillRect(0, r * th, 190, 22);
        cx.fillStyle = '#fff'; cx.font = '15px sans-serif';
        cx.fillText(name, 6, r * th + 16);
        T.removeVehicle(v);
      }
      return sheet.toDataURL('image/jpeg', 0.88);
    }, { list, night });
    save(`cuatro-${night ? 'noche' : 'dia'}.jpg`, url);
    console.log('cuatro', night ? 'noche' : 'día');
  }
  report.push({ file: 'cuatro-*.jpg', errors: [...errors] });
  await ctx.close();
}

// ---------- los más comunes en Guayaquil, de cerca y desde arriba como en el juego ----------
// Cada modelo en cuatro pinturas (blanco, plata, rojo y negro), con la cámara inclinada como la del
// juego, para ver si se distinguen sin mirar la placa: techo, barras, quemacocos, capó, largo.
{
  const { ctx, page, errors } = await open('pc', 'en=seminario&hora=11');
  const names = ['Kia Sportage', 'Hyundai Tucson', 'Chery Tiggo 2 Pro', 'Chery Tiggo 4 Pro', 'Hyundai Creta', 'Kia Seltos', 'Nissan Kicks', 'Chevrolet Tracker',
    'BYD Yuan Plus', 'BYD Yuan Pro', 'BYD Sealion', 'Deepal S05', 'Chevrolet Groove', 'Kia Picanto', 'Chevrolet Spark', 'Suzuki Swift', 'Hyundai Grand i10'];
  const paints = ['#ecece8', '#a7abaf', '#9a1c1c', '#1c1e21'];
  const half = Math.ceil(names.length / 2);
  for (const [pi, list] of [[1, names.slice(0, half)], [2, names.slice(half)]]) {
    const url = await page.evaluate(async ({ list, paints }) => {
      const g = window.__gye, P = g.player.pos, T = g.traffic, V = g.ownCar.constructor;
      for (const v of [...T.vehicles]) if (v !== g.ownCar) T.removeVehicle(v);
      const tw = 300, th = 190, cols = paints.length + 1;
      const sheet = document.createElement('canvas');
      sheet.width = tw * cols; sheet.height = th * list.length;
      const cx = sheet.getContext('2d');
      cx.fillStyle = '#222'; cx.fillRect(0, 0, sheet.width, sheet.height);
      const cam = g.camera.clone();
      cam.aspect = g.renderer.domElement.width / g.renderer.domElement.height;
      for (let r = 0; r < list.length; r++) {
        const id = 'm_' + list[r].toLowerCase().replace(/[^a-z0-9]+/g, '_');
        for (let c = 0; c < cols; c++) {
          const v = new V(T.world, id, P.x + 3, P.z + 3, 0);
          T.addVehicle(v);
          if (c < paints.length) g.repaintCar(v, paints[c]);
          const saved = [];
          let o = v.mesh;
          while (o.parent) { for (const ch of o.parent.children) if (ch !== o && !ch.isLight) { saved.push([ch, ch.visible]); ch.visible = false; } o = o.parent; }
          if (c < paints.length) {
            // como la cámara del juego: desde arriba, inclinada hacia el sur
            cam.fov = 13; cam.updateProjectionMatrix();
            cam.position.set(v.pos.x, v.y + 30, v.pos.z + 12.6);
          } else {
            // tres cuartos por delante, para ver la trompa y los aros
            cam.fov = 30; cam.updateProjectionMatrix();
            cam.position.set(v.pos.x + 6.5, v.y + 3.2, v.pos.z + 5.5);
          }
          cam.lookAt(v.pos.x, v.y + 0.6, v.pos.z);
          g.renderer.render(g.scene, cam);
          const src = g.renderer.domElement, sw = src.width, sh = src.height;
          const cw = Math.min(sw, sh * tw / th), chh = cw * th / tw;
          cx.drawImage(src, (sw - cw) / 2, (sh - chh) / 2, cw, chh, c * tw, r * th, tw, th);
          for (const [ch, vis] of saved) ch.visible = vis;
          T.removeVehicle(v);
        }
        cx.fillStyle = 'rgba(0,0,0,0.6)'; cx.fillRect(0, r * th, 200, 22);
        cx.fillStyle = '#fff'; cx.font = '15px sans-serif';
        cx.fillText(list[r], 6, r * th + 16);
      }
      return sheet.toDataURL('image/jpeg', 0.85);
    }, { list, paints });
    save(`comunes-${pi}.jpg`, url);
    console.log('comunes', pi, list.length, 'modelos');
  }
  report.push({ file: 'comunes-*.jpg', models: names.length, errors: [...errors] });
  await ctx.close();
}

// ---------- con la cámara del juego ----------
for (const [size, hour] of [['pc', 11], ['tel', 11], ['pc', 20.5]]) {
  const { ctx, page, errors } = await open(size, `en=seminario&hora=${hour}`);
  const n = await page.evaluate(() => {
    const g = window.__gye;
    for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) g.traffic.removeVehicle(v);
    return g.showroom(0);
  });
  await page.waitForTimeout(3000);
  const tag = `${size}-${hour > 18 ? 'noche' : 'dia'}`;
  await page.screenshot({ path: `${out}/juego-${tag}.png` });
  for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1200); }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/juego-${tag}-cerca.png` });
  const info = await page.evaluate(() => {
    const g = window.__gye, r = g.renderer.info;
    const far = g.traffic.vehicles.filter((v) => v.mesh && v.mesh.userData.body && v.mesh.userData.body.geometry.index && v.mesh.userData.body.geometry.index.count / 3 < 600).length;
    return { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, farBodies: far };
  });
  // de noche: un carro chocado de frente, de cerca, para ver que las luces siguen en su sitio
  if (hour > 18) {
    const url = await page.evaluate(async () => {
      const g = window.__gye, vs = g.traffic.vehicles, v = vs.find((o) => o.type === 'm_kia_sportage') || vs[0];
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx;
      v.lights = true;
      for (let i = 0; i < 3; i++) g.damage.apply(v, { imp: 20, x: v.pos.x + fx * v.t.L / 2 + sx * 0.6, z: v.pos.z + fz * v.t.L / 2 + sz * 0.6, nx: -fx, nz: -fz }, true);
      const cam = g.camera.clone();
      cam.fov = 42; cam.updateProjectionMatrix();
      const shots = [];
      for (const [a, b, h] of [[5.5, 3, 1.7], [-1.5, 6, 2.5]]) {
        cam.position.set(v.pos.x + fx * a + sx * b, v.y + h, v.pos.z + fz * a + sz * b);
        cam.lookAt(v.pos.x + fx * 1.5, v.y + 0.5, v.pos.z + fz * 1.5);
        g.renderer.render(g.scene, cam);
        shots.push(g.renderer.domElement.toDataURL('image/jpeg', 0.85));
      }
      return shots;
    });
    url.forEach((u, i) => save(`noche-choque-${i + 1}.jpg`, u));
  }
  report.push({ file: `juego-${tag}.png`, size, models: n, ...info, errors });
  console.log(JSON.stringify(report[report.length - 1]));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
await browser.close();
const bad = report.filter((r) => r.errors && r.errors.length);
if (bad.length) { console.error('errores en la consola:', JSON.stringify(bad.map((r) => r.errors))); process.exit(1); }
