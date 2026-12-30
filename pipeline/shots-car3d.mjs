// Capturas de los carros detallados de cerca (car3d.js) en un Chromium sin pantalla:
// - hoja de día: cada modelo detallado de tres cuartos por delante, por detrás y de lado, y al final el de siempre
// - hoja de noche: los mismos con las luces prendidas
// - el carro del jugador (Deepal S05) de cerca, y un carro detallado chocado de noche
// - la vista del juego con todos estacionados (computadora y teléfono, de día y de noche), con y sin los detallados,
//   con triángulos dibujados y cuadros por segundo de cada caso
// - las ruedas: que giren cuando el carro avanza
// - las puertas: cada modelo de cerca, cerrado y con las puertas abiertas, y que la del lado se abra cuando el jugador sube
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-car3d.mjs capturas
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
const ids = JSON.parse(fs.readFileSync('public/carros3d/index.json', 'utf8')).map((e) => e.id);

async function open(size, q) {
  const ctx = await browser.newContext(sizes[size]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(300000);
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

// en la página: pone un carro, espera a que le llegue el modelo detallado (o el de siempre) y lo fotografía
const HELPERS = () => {
  const g = window.__gye;
  const H = {};
  H.clear = () => { for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) g.traffic.removeVehicle(v); };
  H.level = (v) => v.mesh.userData.body.userData.level ?? 1;
  H.waitLevel = async (v, lv, ms = 20000) => {
    const t0 = performance.now();
    while (H.level(v) !== lv && performance.now() - t0 < ms) await new Promise((r) => setTimeout(r, 100));
    return H.level(v) === lv;
  };
  H.alone = (v) => {
    const saved = [];
    let o = v.mesh;
    while (o.parent) { for (const c of o.parent.children) if (c !== o && !c.isLight) { saved.push([c, c.visible]); c.visible = false; } o = o.parent; }
    return () => { for (const [c, vis] of saved) c.visible = vis; };
  };
  H.shoot = (cx, v, view, col, row, tw, th) => {
    const [a, b, h, ly, fov] = view;
    const cam = g.camera.clone();
    cam.aspect = g.renderer.domElement.width / g.renderer.domElement.height;
    cam.fov = fov; cam.updateProjectionMatrix();
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx;
    cam.position.set(v.pos.x + fx * a + sx * b, v.y + h, v.pos.z + fz * a + sz * b);
    cam.lookAt(v.pos.x, v.y + ly, v.pos.z);
    g.renderer.render(g.scene, cam);
    const src = g.renderer.domElement, sw = src.width, sh = src.height;
    const cw = Math.min(sw, sh * tw / th), ch = cw * th / tw;
    cx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, col * tw, row * th, tw, th);
  };
  H.label = (cx, text, row, th, w = 300) => {
    cx.fillStyle = 'rgba(0,0,0,0.6)'; cx.fillRect(0, row * th, w, 22);
    cx.fillStyle = '#fff'; cx.font = '15px sans-serif'; cx.fillText(text, 6, row * th + 16);
  };
  H.fps = async (ms = 4000) => {
    let n = 0, run = true;
    const tick = () => { n++; if (run) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    await new Promise((r) => setTimeout(r, ms));
    run = false;
    return Math.round((n * 1000) / ms * 10) / 10;
  };
  window.__H = H;
};

// ---------- hojas de los modelos, de día y de noche ----------
{
  const { ctx, page, errors } = await open('pc', 'en=seminario&hora=11');
  await page.evaluate(HELPERS);
  const paints = ['#c5cacf', '#ecece8', '#9a1c1c', '#1f3550', '#1c1e21'];
  for (const night of [false, true]) {
    if (night) await page.evaluate(() => { const g = window.__gye; for (let i = 0; i < 9; i++) g.daynight && g.daynight.skip && g.daynight.skip(1); });
    const res = await page.evaluate(async ({ ids, paints, night }) => {
      const g = window.__gye, H = window.__H, P = g.player.pos, T = g.traffic, V = g.ownCar.constructor;
      H.clear();
      const views = night ? [[5.4, 2.8, 1.3, 0.6, 34], [-5.4, -2.8, 1.3, 0.6, 34]]
        : [[5.4, 2.8, 1.3, 0.6, 34], [-5.4, -2.8, 1.3, 0.6, 34], [0.2, 6.8, 0.9, 0.7, 34], [3.2, 4.2, 3.4, 0.4, 34]];
      const tw = 360, th = 230, cols = views.length + (night ? 0 : 1);
      const sheet = document.createElement('canvas');
      sheet.width = tw * cols; sheet.height = th * ids.length;
      const cx = sheet.getContext('2d');
      cx.fillStyle = '#222'; cx.fillRect(0, 0, sheet.width, sheet.height);
      const info = [];
      for (let r = 0; r < ids.length; r++) {
        const id = ids[r];
        g.options.set('carros3d', true);
        const v = new V(T.world, id, P.x + 3, P.z + 3, 0);
        T.addVehicle(v);
        g.repaintCar(v, paints[r % paints.length]);
        v.lights = night;
        const ok = await H.waitLevel(v, 0);
        await new Promise((res) => setTimeout(res, 100));
        const back = H.alone(v);
        views.forEach((vw, c) => H.shoot(cx, v, vw, c, r, tw, th));
        const geo = v.mesh.userData.body.geometry;
        const tris = geo.index ? geo.index.count / 3 : 0;
        if (!night) {
          // el de siempre, para comparar
          g.options.set('carros3d', false);
          await H.waitLevel(v, 1, 5000);
          H.shoot(cx, v, views[0], views.length, r, tw, th);
          g.options.set('carros3d', true);
        }
        back();
        H.label(cx, `${v.t.model.name}${ok ? '' : ' (SIN DETALLE)'} · ${tris} tri`, r, th);
        info.push({ id, detailed: ok, tris });
        T.removeVehicle(v);
      }
      return { url: sheet.toDataURL('image/jpeg', 0.86), info };
    }, { ids, paints, night });
    save(`detalle-${night ? 'noche' : 'dia'}.jpg`, res.url);
    report.push({ file: `detalle-${night ? 'noche' : 'dia'}.jpg`, models: res.info });
    console.log('hoja', night ? 'noche' : 'día', JSON.stringify(res.info));
  }
  report.push({ file: 'detalle-*.jpg', errors: [...errors] });
  await ctx.close();
}

// ---------- de cerca y con las puertas abiertas ----------
{
  const { ctx, page, errors } = await open('pc', 'en=seminario&hora=11');
  await page.evaluate(HELPERS);
  const res = await page.evaluate(async ({ ids }) => {
    const g = window.__gye, H = window.__H, P = g.player.pos, T = g.traffic, V = g.ownCar.constructor;
    H.clear();
    const paints = ['#9a1c1c', '#c5cacf', '#1f3550', '#ecece8', '#2f5d3a'];
    const views = [[4.2, -2.6, 1.25, 0.7, 40], [4.6, -3.4, 1.7, 0.75, 40], [-0.4, -5.2, 1.2, 0.8, 36]];
    const tw = 480, th = 300;
    const sheet = document.createElement('canvas');
    sheet.width = tw * views.length; sheet.height = th * ids.length;
    const cx = sheet.getContext('2d');
    cx.fillStyle = '#222'; cx.fillRect(0, 0, sheet.width, sheet.height);
    const info = [];
    for (let r = 0; r < ids.length; r++) {
      const v = new V(T.world, ids[r], P.x + 3, P.z + 3, 0);
      T.addVehicle(v);
      g.options.set('carros3d', true);
      g.repaintCar(v, paints[r % paints.length]);
      const ok = await H.waitLevel(v, 0, 60000);
      await new Promise((res) => setTimeout(res, 100));
      const back = H.alone(v);
      H.shoot(cx, v, views[0], 0, r, tw, th);
      g.swingDoor(v, 1, 60); g.swingDoor(v, -1, 60);
      for (let i = 0; i < 14; i++) { v.sync(); await new Promise((res) => setTimeout(res, 50)); }
      const dm = v.mesh.userData.body.userData.doors;
      H.shoot(cx, v, views[1], 1, r, tw, th);
      H.shoot(cx, v, views[2], 2, r, tw, th);
      back();
      H.label(cx, `${v.t.model.name}${ok ? '' : ' (SIN DETALLE)'}${dm ? '' : ' (SIN PUERTAS)'}`, r, th);
      info.push({ id: ids[r], doors: !!dm, open: dm ? +dm[-1].rotation.y.toFixed(2) : null });
      T.removeVehicle(v);
    }
    return { url: sheet.toDataURL('image/jpeg', 0.86), info };
  }, { ids });
  save('puertas.jpg', res.url);
  // el jugador sube a un carro detallado: la puerta de su lado se abre y después se cierra
  const enter = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, pl = g.player, T = g.traffic, V = g.ownCar.constructor;
    H.clear();
    const v = new V(T.world, 'm_hyundai_tucson', pl.pos.x + 2, pl.pos.z + 2, 0);
    T.addVehicle(v);
    const det = await H.waitLevel(v, 0, 60000);
    // al lado del conductor, y el carro propio lejos para que no sea el más cercano
    const own = g.ownCar, ox = own.pos.x, oz = own.pos.z;
    own.pos.x += 40; own.pos.z += 40;
    pl.pos.x = v.pos.x + Math.sin(v.heading) * 2; pl.pos.z = v.pos.z - Math.cos(v.heading) * 2;
    const r = pl.toggleCar();
    const chosen = pl.entering ? pl.entering.v === v : null;
    const ang = () => { const dm = v.mesh.userData.body.userData.doors; return dm ? +dm[-1].rotation.y.toFixed(2) : null; };
    const angs = [];
    for (let i = 0; i < 60 && pl.vehicle !== v; i++) { await new Promise((res) => setTimeout(res, 200)); angs.push(ang()); }
    const inside = pl.vehicle === v;
    for (let i = 0; i < 10; i++) { await new Promise((res) => setTimeout(res, 200)); angs.push(ang()); }
    if (inside) { v.vel.x = 0; v.vel.z = 0; pl.toggleCar(); }
    const out = [];
    for (let i = 0; i < 15; i++) { await new Promise((res) => setTimeout(res, 200)); out.push(ang()); }
    own.pos.x = ox; own.pos.z = oz;
    return { detailed: det, toggle: r, chosen, inside, enterAngles: angs, exitAngles: out };
  });
  report.push({ file: 'puertas.jpg', models: res.info, enter, errors: [...errors] });
  console.log('puertas', JSON.stringify(res.info), JSON.stringify(enter));
  await ctx.close();
}

// ---------- el carro del jugador, las ruedas y un choque de noche ----------
{
  const { ctx, page, errors } = await open('pc', 'en=seminario&hora=20.5');
  await page.evaluate(HELPERS);
  const res = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, P = g.player.pos, T = g.traffic, V = g.ownCar.constructor;
    H.clear();
    const shots = {}, info = {};
    // el Deepal del jugador
    const own = g.ownCar;
    info.ownType = own.type;
    info.ownDetailed = await H.waitLevel(own, 0);
    {
      const tw = 640, th = 400, c = document.createElement('canvas');
      c.width = tw * 2; c.height = th;
      const cx = c.getContext('2d');
      own.lights = true;
      const back = H.alone(own);
      H.shoot(cx, own, [5, 2.6, 1.2, 0.6, 36], 0, 0, tw, th);
      H.shoot(cx, own, [-5, -2.6, 1.2, 0.6, 36], 1, 0, tw, th);
      back();
      shots.propio = c.toDataURL('image/jpeg', 0.88);
    }
    // ruedas: avanza el carro y mira si giran
    const v = new V(T.world, 'm_chevrolet_aveo', P.x + 6, P.z + 3, 0);
    T.addVehicle(v);
    info.aveoDetailed = await H.waitLevel(v, 0);
    const ws = v.mesh.userData.body.userData.wheels || [];
    info.wheels = ws.length;
    const r0 = ws.length ? ws[0].rotation.z : null;
    // sin chofer el tráfico lo frena en cada cuadro: se le da velocidad antes de cada sync(), como haría update()
    const spins = [];
    for (let i = 0; i < 10; i++) { v.vel.x = Math.cos(v.heading) * 8; v.vel.z = Math.sin(v.heading) * 8; v.sync(); spins.push(+ws[0].rotation.z.toFixed(2)); await new Promise((r) => setTimeout(r, 50)); }
    info.spins = spins;
    info.wheelTurned = ws.length ? Math.abs(ws[0].rotation.z - r0) > 0.05 : false;
    T.removeVehicle(v);
    // choque de frente, de noche, con un detallado
    const w = new V(T.world, 'm_renault_duster', P.x + 3, P.z + 3, 0);
    T.addVehicle(w);
    info.choqueDetailed = await H.waitLevel(w, 0);
    w.lights = true;
    const fx = Math.cos(w.heading), fz = Math.sin(w.heading), sx = -fz, sz = fx;
    for (let i = 0; i < 3; i++) g.damage.apply(w, { imp: 20, x: w.pos.x + fx * w.t.L / 2 + sx * 0.6, z: w.pos.z + fz * w.t.L / 2 + sz * 0.6, nx: -fx, nz: -fz }, true);
    await new Promise((r) => setTimeout(r, 300));
    info.dented = !!w.mesh.userData.body.userData.dentGeo;
    {
      const tw = 640, th = 400, c = document.createElement('canvas');
      c.width = tw * 2; c.height = th;
      const cx = c.getContext('2d');
      const back = H.alone(w);
      H.shoot(cx, w, [5.5, 3, 1.7, 0.5, 42], 0, 0, tw, th);
      H.shoot(cx, w, [-1.5, 6, 2.5, 0.5, 42], 1, 0, tw, th);
      back();
      shots.choque = c.toDataURL('image/jpeg', 0.88);
    }
    T.removeVehicle(w);
    return { shots, info };
  });
  save('propio-noche.jpg', res.shots.propio);
  save('choque-noche.jpg', res.shots.choque);
  report.push({ file: 'propio-noche.jpg / choque-noche.jpg', ...res.info, errors });
  console.log(JSON.stringify(res.info));
  await ctx.close();
}

// ---------- con la cámara del juego: con y sin detallados, computadora y teléfono, día y noche ----------
for (const [size, hour] of [['pc', 11], ['tel', 11], ['pc', 20.5], ['tel', 20.5]]) {
  const { ctx, page, errors } = await open(size, `en=seminario&hora=${hour}`);
  await page.evaluate(HELPERS);
  const tag = `${size}-${hour > 18 ? 'noche' : 'dia'}`;
  await page.evaluate(() => { window.__H.clear(); return window.__gye.showroom(0); });
  for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1200); }
  const row = { file: `juego-${tag}`, size };
  for (const on of [true, false]) {
    await page.evaluate((on) => window.__gye.options.set('carros3d', on), on);
    await page.waitForTimeout(on ? 8000 : 3000);
    await page.screenshot({ path: `${out}/juego-${tag}-${on ? 'detalle' : 'antes'}.png` });
    const m = await page.evaluate(async () => {
      const g = window.__gye, H = window.__H, r = g.renderer.info;
      const near = g.traffic.vehicles.filter((v) => v.mesh && v.mesh.userData.body && H.level(v) === 0).length;
      const fps = await H.fps(4000);
      return { triangles: r.render.triangles, calls: r.render.calls, detailed: near, fps };
    });
    row[on ? 'conDetalle' : 'sinDetalle'] = m;
  }
  row.errors = errors;
  report.push(row);
  console.log(JSON.stringify(row));
  await ctx.close();
}

// ---------- el tráfico de verdad: solo modelos detallados, en colores distintos ----------
for (const [size, hour] of [['pc', 11], ['tel', 11], ['tel', 20.5]]) {
  const { ctx, page, errors } = await open(size, `en=seminario&hora=${hour}`);
  await page.evaluate(HELPERS);
  await page.waitForTimeout(9000);
  const tag = `${size}-${hour > 18 ? 'noche' : 'dia'}`;
  await page.screenshot({ path: `${out}/trafico-${tag}.png` });
  for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1200); }
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/trafico-${tag}-cerca.png` });
  const m = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, r = g.renderer.info, vs = g.traffic.vehicles.filter((v) => v.t && v.t.model);
    const models = {}, paints = new Set();
    for (const v of vs) { models[v.t.model.id + (v.t.taxi ? '_tx' : '')] = (models[v.t.model.id + (v.t.taxi ? '_tx' : '')] || 0) + 1; if (v.paint) paints.add(v.paint); }
    const fps = await H.fps(4000);
    return { cars: vs.length, detailedNow: vs.filter((v) => H.level(v) === 0).length, models, paints: paints.size, triangles: r.render.triangles, calls: r.render.calls, fps };
  });
  report.push({ file: `trafico-${tag}`, size, ...m, errors });
  console.log(JSON.stringify(report[report.length - 1]));
  await ctx.close();
}

fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
await browser.close();
const bad = report.filter((r) => r.errors && r.errors.length);
if (bad.length) { console.error('errores en la consola:', JSON.stringify(bad.map((r) => r.errors))); process.exit(1); }
