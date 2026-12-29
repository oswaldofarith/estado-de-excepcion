// Prueba en Chromium sin pantalla de la mototaxi (src/mototaxi.js): las mismas vistas de las láminas; circulando en un
// barrio, de día y de noche, en computadora y teléfono, con lo que pesa en pantalla; de lejos, chocada, quemada y
// arreglada; cómo se sube y se baja el jugador, paso a paso; manejarla y chocarla; y cómo sale en el panel.
// Uso (con el juego servido en http://localhost:4173/): PARTE=<laminas|pc-dia|pc-noche|tel-dia|tel-noche|subir|manejar-pc|manejar-tel|panel|sectores-<pc|tel>-<1|2|3>> node pipeline/shots-mototaxi.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
const PARTE = process.env.PARTE || '', want = (p) => !PARTE || PARTE === p;
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; const line = `${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`; console.log(line); report.push(line); };
const TOPE = { pc: 12, tel: 7 }; // mototaxis a la vez, como mucho (mototaxi.js)
const sizes = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  medio: { viewport: { width: 800, height: 500 }, deviceScaleFactor: 1 }, // manejar en computadora: más chica, que sin tarjeta gráfica va muy despacio
};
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
const shot = async (page, file) => { try { await page.screenshot({ path: `${out}/${file}`, timeout: 90000 }); } catch (e) { console.log('sin captura', file, String(e).split('\n')[0]); } };

const HELPERS = () => {
  const g = window.__gye;
  const H = {};
  H.level = (v) => v.mesh.userData.body.userData.nivel ?? -1;
  H.llantas = (v) => { // el punto más bajo de cada llanta contra la calle dibujada (m): + en el aire, − hundida
    v.mesh.updateMatrixWorld(true);
    return v.mesh.userData.body.userData.wheels.filter((w) => w.visible).map((w) => {
      const P = w.geometry.attributes.position, q = w.position.clone(); let y = 1e9, x = 0, z = 0;
      for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i).applyMatrix4(w.matrixWorld); if (q.y < y) { y = q.y; x = q.x; z = q.z; } }
      const piso = g.suelo.groundY(x, z, y + 0.1); // mientras la cuadra no tiene su índice, contesta el terreno justo: ahí no se mide
      return Math.abs(piso - g.suelo.heightAt(x, z)) < 1e-9 ? null : +(y - piso).toFixed(3);
    }).filter((n) => n !== null);
  };
  H.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  H.waitLevel = async (v, lv, ms = 30000) => {
    const t0 = performance.now();
    while (H.level(v) !== lv && performance.now() - t0 < ms) await H.sleep(100);
    return H.level(v) === lv;
  };
  // un vehículo de ese tipo en (x, z), con el lugar despejado
  H.pon = (type, x, z, h, libre = 14) => {
    const T = g.traffic;
    for (const v of [...T.vehicles]) if (!v.prueba && v !== g.player.vehicle && Math.hypot(v.pos.x - x, v.pos.z - z) < libre) { if (v === g.ownCar) { v.pos.x += 60; v.sync(); } else T.removeVehicle(v); }
    const v = new g.ownCar.constructor(T.world, type, x, z, h);
    v.prueba = true; T.addVehicle(v); v.sync();
    return v;
  };
  // tres golpes: la trompa, un costado y la cola
  H.crash = (v) => {
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx, L = v.t.L / 2, W = v.t.W / 2;
    const at = (a, b, nx, nz, imp) => g.damage.apply(v, { imp, x: v.pos.x + fx * a + sx * b, z: v.pos.z + fz * a + sz * b, nx, nz }, true);
    for (let i = 0; i < 2; i++) at(L, 0.5, -fx, -fz, 16);
    at(-0.6, W, -sx, -sz, 12); at(-L, -0.4, fx, fz, 14);
  };
  // el jugador en un punto junto al vehículo: lx hacia adelante, lz hacia su derecha
  H.stand = (v, lx, lz) => {
    const p = g.player, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    p.pos.x = v.pos.x + fx * lx - fz * lz; p.pos.z = v.pos.z + fz * lx + fx * lz;
    p.heading = Math.atan2(v.pos.z - p.pos.z, v.pos.x - p.pos.x);
  };
  H.alone = (v) => {
    const saved = [];
    let o = v.mesh;
    while (o.parent) { for (const c of o.parent.children) if (c !== o && !c.isLight) { saved.push([c, c.visible]); c.visible = false; } o = o.parent; }
    return () => { for (const [c, vis] of saved) c.visible = vis; };
  };
  H.shoot = (cx, v, view, col, row, tw, th) => {
    const [a, b, h, ly, fov] = view;
    // el lienzo del juego puede ser vertical (teléfono): se dibuja con su proporción y se recorta la franja del
    // centro, abriendo el campo para que a lo ancho entre lo mismo que en una pantalla de 16:10
    const cv = g.renderer.domElement, asp = cv.width / cv.height, cwv = Math.min(cv.width, cv.height * tw / th);
    const cam = g.camera.clone();
    cam.aspect = asp;
    const tanH = Math.tan(fov * Math.PI / 360) * (tw / th) * (cv.width / cwv);
    cam.fov = Math.atan(tanH / asp) * 360 / Math.PI; cam.updateProjectionMatrix();
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx;
    cam.position.set(v.pos.x + fx * a + sx * b, v.y + h, v.pos.z + fz * a + sz * b);
    cam.lookAt(v.pos.x + fx * (view[5] || 0), v.y + ly, v.pos.z + fz * (view[5] || 0));
    g.renderer.render(g.scene, cam);
    const src = g.renderer.domElement, sw = src.width, sh = src.height;
    const cw = Math.min(sw, sh * tw / th), ch = cw * th / tw;
    cx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, col * tw, row * th, tw, th);
  };
  H.sheet = (v, views, cols, tw, th, alone) => {
    const c = document.createElement('canvas');
    c.width = cols * tw; c.height = Math.ceil(views.length / cols) * th;
    const cx = c.getContext('2d');
    const back = alone ? H.alone(v) : () => {};
    views.forEach((vw, i) => H.shoot(cx, v, vw, i % cols, Math.floor(i / cols), tw, th));
    back();
    return c.toDataURL('image/jpeg', 0.9);
  };
  H.fps = async (ms = 4000) => {
    let n = 0, run = true;
    const tick = () => { n++; if (run) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    await H.sleep(ms);
    run = false;
    return Math.round((n * 1000) / ms * 10) / 10;
  };
  H.low = async () => { g.setView(true); for (let i = 0; i < 300 && !(g.lowView > 0.99); i++) await H.sleep(100); };
  H.tris = (v) => { let n = 0; v.mesh.traverse((o) => { if (o.isMesh && o.geometry) { const g2 = o.geometry; n += (g2.index ? g2.index.count : g2.attributes.position.count) / 3; } }); return Math.round(n); };
  window.__H = H;
};


// [adelante, al costado (+ derecha), altura, a dónde mira, campo, corrido hacia adelante]
const VIEWS = [[5.6, 3.6, 1.7, 0.85, 34], [5.6, -3.6, 1.7, 0.85, 34], [-5.6, 3.6, 1.8, 0.85, 34], [-5.6, -3.6, 1.8, 0.85, 34], [0, 7.6, 1.3, 0.85, 30], [0, -7.6, 1.3, 0.85, 30]];
const CRASH = [VIEWS[0], VIEWS[2], VIEWS[3]];
// como las láminas: de lejos y con campo cerrado, casi sin perspectiva
const LAMINAS = { frente: [40, 0, 0.84, 0.84, 3.0], atras: [-40, 0, 0.84, 0.84, 3.0], izquierda: [0, -40, 0.84, 0.84, 4.3], derecha: [0, 40, 0.84, 0.84, 4.3] };
const DENTRO = [[1.9, -1.9, 1.55, 1.05, 44], [-0.25, -2.6, 1.25, 1.0, 44, 0.15], [2.6, 0.5, 1.35, 1.05, 40], [-1.6, 1.9, 1.75, 1.0, 44, 0.2]];
const SUBURBIO = '-2813,-72';
const pone = (page, ia) => page.evaluate(async (ia) => { // en la calle, donde nace el carro del jugador, que se corre a otra parte
  const g = window.__gye, H = window.__H, c = g.ownCar, x = c.pos.x, z = c.pos.z, h = c.heading;
  c.pos.x += 400; c.sync(); c.mesh.visible = false;
  const v = (window.__car = H.pon('mototaxi', x, z, h, 26));
  if (ia) { v.driver = 'prueba'; v.sync(); }
  H.stand(v, -3.5, 5);
  const ok = await H.waitLevel(v, 0, 90000);
  return { ok, sector: g.world.sectors.at(x, z), mesh: v.mesh.userData.body.material.map ? v.mesh.userData.body.material.map.image.width : 0 };
}, ia);
// el chofer de las que andan solas lo pone el tráfico: aquí se lo pide para la de prueba
const conChofer = (page) => page.evaluate(async () => {
  const g = window.__gye, H = window.__H, v = window.__car;
  v.driver = 'ai'; v.keep = true; v.ai = { stuck: 0, wp: { x: v.pos.x, z: v.pos.z }, from: v.pos, to: v.pos, edge: { t: 'residential' } };
  const u = g.traffic.updateAI; g.traffic.updateAI = function (q, ...r) { if (q === v) return true; return u.call(this, q, ...r); };
  for (let i = 0; i < 300 && !v.mesh.userData.body.userData.chofer; i++) await H.sleep(200);
  v.sync(); await H.sleep(800); v.sync();
  const c = v.mesh.userData.body.userData.chofer;
  return !!c && c.visible;
});
const hoja = (page, vs, cols, alone, tw = 720, th = 450) => page.evaluate(([vs, cols, alone, tw, th]) => window.__H.sheet(window.__car, vs, cols, tw, th, alone), [vs, cols, alone, tw, th]);

if (want('laminas')) {
  const { ctx, page, errors } = await open('pc', `hora=12&en=${SUBURBIO}`);
  await page.evaluate(HELPERS);
  const r = await pone(page, false);
  check('láminas: aparece con su modelo', r.ok && r.mesh > 0, JSON.stringify(r));
  await page.waitForTimeout(1500);
  for (const [k, v] of Object.entries(LAMINAS)) save(`lamina-${k}.jpg`, await hoja(page, [v], 1, true, 1000, 1000));
  save('modelo.jpg', await hoja(page, VIEWS, 3, false, 900, 560));
  save('de-cerca-sin-chofer.jpg', await hoja(page, DENTRO, 2, false, 900, 560));
  const ch = await conChofer(page);
  check('láminas: el chofer se ve sentado', ch);
  save('de-cerca-con-chofer.jpg', await hoja(page, DENTRO, 2, false, 900, 560));
  save('chofer-solo.jpg', await hoja(page, [[0, -5, 1.1, 0.95, 26, 0.2], [0, 5, 1.1, 0.95, 26, 0.2], [4, 0, 1.1, 0.95, 26], [2.2, -3, 2.4, 0.9, 30, 0.2]], 2, true, 900, 700));
  // de lejos: la malla liviana; al volver, la completa
  const lv = await page.evaluate(async (vs) => {
    const g = window.__gye, H = window.__H, v = window.__car, p = g.player, x = p.pos.x, z = p.pos.z, o = {};
    p.pos.x = v.pos.x + 80; o.lejos = await H.waitLevel(v, 1, 60000); o.tris = H.tris(v); o.hoja = H.sheet(v, vs, 3, 720, 450, true);
    p.pos.x = x; p.pos.z = z; o.cerca = await H.waitLevel(v, 0, 60000); o.trisCerca = H.tris(v); return o;
  }, CRASH);
  save('lejos.jpg', lv.hoja); delete lv.hoja;
  check('láminas: de lejos usa la malla liviana y de cerca vuelve la completa', lv.lejos && lv.cerca && lv.tris < 6000, JSON.stringify(lv));
  await page.evaluate(() => window.__H.crash(window.__car));
  await page.waitForTimeout(2500);
  save('chocada.jpg', await hoja(page, CRASH, 3, true));
  const q = await page.evaluate(async (vs) => {
    const g = window.__gye, H = window.__H, v = window.__car, b = v.mesh.userData.body, m0 = !!b.material.map, dent = !!b.userData.dentGeo;
    const espera = async (si) => { for (let i = 0; i < 600 && b.userData.glass.visible !== si; i++) await H.sleep(100); };
    g.damage.char(v); await espera(false); const m1 = !!b.material.map, h = H.sheet(v, vs, 3, 720, 450, true), vid = b.userData.glass.visible, f1 = !!b.userData.fork.material.map;
    v.burnt = v.fire = false; g.damage.repair(v); await espera(true); v.sync();
    return { h, dent, m0, m1, vid, f1, m2: !!b.material.map, dent2: !!b.userData.dentGeo, vid2: b.userData.glass.visible, f2: !!b.userData.fork.material.map, lv: H.level(v), ruedas: b.userData.wheels.filter((w) => w.visible).length };
  }, CRASH);
  save('quemada.jpg', q.h); delete q.h;
  check('láminas: se abolla, se quema toda y al arreglarla queda como nueva', q.dent && q.m0 && !q.m1 && !q.vid && !q.f1 && q.m2 && !q.dent2 && q.vid2 && q.f2 && q.lv === 0 && q.ruedas === 3, JSON.stringify(q));
  save('arreglada.jpg', await hoja(page, CRASH, 3, true));
  check('láminas: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

for (const size of ['pc', 'tel']) for (const [mom, hora] of [['dia', 11], ['noche', 20.5]]) {
  const tag = `${size}-${mom}`;
  if (!want(tag)) continue;
  const { ctx, page, errors } = await open(size, `hora=${hora}&en=${SUBURBIO}`);
  await page.evaluate(HELPERS);
  const antes = await page.evaluate(() => { const r = window.__gye.renderer.info; return { triangles: r.render.triangles, llamadas: r.render.calls, texturas: r.memory.textures }; });
  const r = await pone(page, true), ch = await conChofer(page);
  check(`${tag}: con su modelo y su chofer`, r.ok && ch, JSON.stringify(r));
  await page.waitForTimeout(2500);
  save(`${tag}-mototaxi.jpg`, await hoja(page, VIEWS, 2, false, 900, 560));
  save(`${tag}-barrio.jpg`, await hoja(page, [[9, -5.5, 2.6, 0.9, 46]], 1, false, 1400, 875));
  save(`${tag}-barrio-atras.jpg`, await hoja(page, [[-9, 5, 2.8, 0.9, 46]], 1, false, 1400, 875));
  await page.evaluate(() => window.__H.low());
  await page.waitForTimeout(2500);
  await shot(page, `${tag}-juego.png`);
  await page.evaluate(() => window.__gye.setView(false));
  await page.waitForTimeout(6000);
  await shot(page, `${tag}-juego-arriba.png`);
  const peso = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, r = g.renderer.info, v = window.__car;
    const m = async () => { const fps = await H.fps(4000); return { fps, triangles: r.render.triangles, calls: r.render.calls }; };
    const con = await m(); v.mesh.visible = false; const sin = await m(); v.mesh.visible = true; const con2 = await m();
    return { con, sin, con2, tris: H.tris(v), texturas: r.memory.textures };
  });
  check(`${tag}: peso en pantalla de una`, peso.tris < 40000, JSON.stringify({ antes, ...peso }));
  // el tráfico la saca solo por estas calles (y no pasa del máximo)
  const tr = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, T = g.traffic, p = g.player, n = { mototaxi: 0, otros: 0 }, v0 = window.__car;
    T.removeVehicle(v0);
    for (const v of T.vehicles.filter((q) => q.type === 'mototaxi')) T.removeVehicle(v);
    let max = 0;
    for (let i = 0; i < 400; i++) {
      const a = new Set(T.vehicles); T.spawnCar(p.pos.x, p.pos.z);
      const v = T.vehicles.find((q) => !a.has(q)); if (!v) continue;
      if (v.type === 'mototaxi') { n.mototaxi++; max = Math.max(max, T.vehicles.filter((q) => q.type === 'mototaxi').length); if (n.mototaxi === 1) window.__sola = v; } else { n.otros++; T.removeVehicle(v); }
    }
    return { ...n, max };
  });
  check(`${tag}: el tráfico la saca solo`, tr.mototaxi > 0 && tr.max <= TOPE[size], JSON.stringify(tr));
  if (size === 'pc') await page.setViewportSize(sizes.medio.viewport); // sin tarjeta gráfica, en grande casi no avanza
  const va = await page.evaluate(async (vs) => {
    const g = window.__gye, H = window.__H, T = g.traffic, p = g.player;
    let v = window.__sola, a = [v.pos.x, v.pos.z], o = null, ll = [], otras = 0, listos = 0;
    for (let i = 0; i < 720; i++) { // en Actions de noche va a medio cuadro por segundo
      if (!T.vehicles.includes(v)) { // el tráfico quita los que quedaron lejos: se sigue a otra
        const b = T.vehicles.find((q) => q.type === 'mototaxi' && q.ai);
        if (!b) { for (let k = 0; k < 20; k++) T.spawnCar(p.pos.x, p.pos.z); await H.sleep(250); continue; }
        v = b; a = [v.pos.x, v.pos.z]; otras++; listos = 0;
      }
      await H.sleep(250); p.pos.x = v.pos.x - Math.cos(v.heading) * 7 - Math.sin(v.heading) * 5; p.pos.z = v.pos.z - Math.sin(v.heading) * 7 + Math.cos(v.heading) * 5;
      const ud = v.mesh.userData.body.userData;
      // el apoyo en la calle se acomoda de a poco, en unos diez cuadros, desde que la cuadra está lista: se miden los siguientes
      if (H.level(v) === 0) { const m = H.llantas(v); if (m.length === 3) { if (++listos > 12) ll.push(...m); } else listos = 0; }
      if (ll.length >= 3 && H.level(v) === 0 && ud.chofer && ud.chofer.visible && v.absSpeed > 2 && Math.hypot(v.pos.x - a[0], v.pos.z - a[1]) > 12) { o = H.sheet(v, vs, 2, 900, 560, false); break; }
    }
    return { o, llantas: [Math.min(...ll), Math.max(...ll), ll.length], otras, nivel: H.level(v), sigue: T.vehicles.includes(v), d: +Math.hypot(v.pos.x - a[0], v.pos.z - a[1]).toFixed(1), vel: +v.absSpeed.toFixed(1), calle: v.ai && v.ai.edge ? [v.ai.edge.t, v.ai.edge.name] : null };
  }, [[7, -4.5, 2.2, 0.9, 44], [-7, 4.5, 2.4, 0.9, 44]]);
  if (va.o) save(`${tag}-andando-sola.jpg`, va.o);
  check(`${tag}: andando sola, las tres llantas pisan la calle`, va.llantas[2] >= 3 && va.llantas[0] > -0.05 && va.llantas[1] < 0.05, JSON.stringify(va.llantas));
  check(`${tag}: anda sola por el barrio con su chofer`, !!va.o, JSON.stringify({ ...va, o: undefined }));
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- subir y bajar, cuadro por cuadro ----------
if (want('subir')) {
  for (const [vista, baja] of [['cerca', true], ['arriba', false]]) {
    const { ctx, page, errors } = await open('medio', `hora=11&en=${SUBURBIO}`);
    await page.evaluate(HELPERS);
    const r = await pone(page, false);
    check(`subir ${vista}: aparece`, r.ok);
    if (baja) await page.evaluate(() => window.__H.low()); else await page.evaluate(async () => { window.__gye.setView(false); await window.__H.sleep(5000); });
    const VS = [[2.6, -3.6, 1.7, 0.95, 42, 0.1], [-1.2, -4.2, 1.6, 0.95, 42, 0.1]];
    const s = await page.evaluate(async ([VS]) => {
      const g = window.__gye, H = window.__H, p = g.player, v = window.__car, up = p.update, tw = 460, th = 400, DT = 1 / 40, out = {};
      const paso = (n) => { for (let i = 0; i < n; i++) up.call(p, DT); };
      const tira = async (hasta, cuantos, cada, listo) => {
        const c = document.createElement('canvas'); c.width = cuantos * tw; c.height = VS.length * th; const cx = c.getContext('2d');
        for (let i = 0; i < cuantos; i++) { VS.forEach((w, k) => H.shoot(cx, v, w, i, k, tw, th)); paso(cada); await H.sleep(0); }
        return c.toDataURL('image/jpeg', 0.88);
      };
      H.stand(v, 0.3, -2.4); paso(2);
      p.update = () => {}; // el juego sigue, pero el jugador avanza solo cuando se le pide
      out.go = p.toggleCar();
      for (let i = 0; i < 400 && p.entering && p.entering.phase !== 'board'; i++) paso(1);
      out.sube = await tira(0, 9, 7);
      for (let i = 0; i < 200 && p.entering; i++) paso(1);
      out.dentro = p.vehicle === v;
      await H.sleep(1500);
      out.visible = p.mesh.visible;
      out.sentado = H.sheet(v, [[1.9, -1.9, 1.55, 1.05, 44], [-0.25, -2.6, 1.25, 1.0, 44, 0.15], [2.6, 0.5, 1.35, 1.05, 40], [-1.6, 1.9, 1.75, 1.0, 44, 0.2], [0, -5, 1.1, 0.95, 26, 0.2], [2.2, 2.6, 2.6, 0.9, 34, 0.2]], 3, 720, 560, false);
      p.update = up; await H.sleep(300); p.update = () => {};
      v.vel.x = v.vel.z = 0;
      out.off = p.toggleCar();
      out.baja = await tira(0, 9, 5);
      for (let i = 0; i < 200 && (p.leaving || p.busyT > 0); i++) paso(1);
      out.fuera = !p.vehicle && p.mesh.visible && !p.mesh.userData.board; out.giro = [p.mesh.rotation.x, p.mesh.rotation.z];
      out.escala = +(p.mesh.scale.x / (p.mesh.userData.baseScale * g.gente.k)).toFixed(3);
      p.update = up; await H.sleep(800);
      out.parado = H.sheet(v, VS, 2, 720, 560, false);
      return out;
    }, [VS]);
    for (const k of ['sube', 'sentado', 'baja', 'parado']) { save(`subir-${vista}-${k}.jpg`, s[k]); delete s[k]; }
    check(`subir ${vista}: sube, se lo ve sentado y baja entero`, s.go === 'ok' && s.dentro && s.visible && s.off === 'ok' && s.fuera && Math.abs(s.escala - 1) < 0.03 && Math.abs(s.giro[0]) < 0.01, JSON.stringify(s));
    check(`subir ${vista}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}

// ---------- manejarla y chocarla ----------
for (const size of ['pc', 'tel']) {
  if (!want('manejar-' + size)) continue;
  const { ctx, page, errors } = await open(size === 'pc' ? 'medio' : size, `hora=11&en=${SUBURBIO}`);
  await page.evaluate(HELPERS);
  const r = await pone(page, false);
  check(`${size}: aparece con su modelo`, r.ok);
  await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car; g.setView(true); v.locked = false; H.stand(v, 0.3, -2.2); await H.sleep(300); return g.player.toggleCar(); });
  let inside = false;
  for (let i = 0; i < 1500 && !inside; i++) { inside = await page.evaluate(() => window.__gye.player.vehicle === window.__car); await page.waitForTimeout(150); }
  check(`${size}: se sube`, inside);
  await page.waitForTimeout(3000);
  await shot(page, `${size}-sentado.png`);
  const mide = () => page.evaluate(() => { const v = window.__car, ud = v.mesh.userData.body.userData, w = ud.wheels || [], p = window.__gye.player.mesh; v.mesh.updateMatrixWorld(true); const q = v.mesh.userData.body.worldToLocal(p.position.clone()); return { llantas: window.__H.llantas(v), alto: +(v.mesh.position.y - window.__gye.suelo.groundY(v.pos.x, v.pos.z, v.mesh.position.y)).toFixed(3), x: v.pos.x, z: v.pos.z, h: v.heading, vel: +v.absSpeed.toFixed(1), lv: window.__H.level(v), dir: w[0] ? +w[0].rotation.y.toFixed(2) : null, horquilla: +ud.fork.rotation.y.toFixed(2), manubrio: +(ud.vuelta || 0).toFixed(2), ve: p.visible, sitio: q.toArray().map((n) => +n.toFixed(2)), alabeo: +v.mesh.userData.body.rotation.x.toFixed(3) }; });
  const antes = await mide();
  await page.keyboard.down('w');
  const lejos = async (d, ms) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { if (await page.evaluate(([x, z, d]) => Math.hypot(window.__car.pos.x - x, window.__car.pos.z - z) > d, [antes.x, antes.z, d])) return; await page.waitForTimeout(200); } };
  await lejos(8, 120000);
  const recto = await mide();
  await shot(page, `${size}-manejando.png`);
  await page.keyboard.down('d'); await page.waitForTimeout(2500);
  const va = await mide();
  save(`${size}-doblando.jpg`, await page.evaluate(() => window.__H.sheet(window.__car, [[4.4, -3.4, 1.7, 0.9, 40], [3.6, 1.2, 1.6, 0.95, 40], [-4.4, -3, 1.9, 0.9, 40], [1.2, -2.6, 2.4, 1.0, 44, 0.3]], 2, 900, 560, false)));
  await shot(page, `${size}-doblando.png`);
  await page.keyboard.up('d'); await page.keyboard.up('w');
  check(`${size}: anda, la rueda delantera y el manubrio giran, y él va sentado adentro`, Math.hypot(va.x - antes.x, va.z - antes.z) > 6 && Math.abs(va.dir) > 0.05 && Math.abs(va.horquilla - va.dir) < 0.05 && recto.llantas.length === 3 && [...antes.llantas, ...recto.llantas].every((n) => Math.abs(n) < 0.05) && Math.abs(recto.alto) < 0.06 && Math.abs(antes.alto) < 0.06 && va.ve && recto.ve && va.lv === 0 && Math.abs(va.sitio[0] - 0.14) < 0.03 && Math.abs(va.sitio[1]) < 0.03 && Math.abs(va.sitio[2]) < 0.03, JSON.stringify({ antes, recto, va }));
  const c2 = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, v = window.__car, T = g.traffic, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    const o = new v.constructor(T.world, 'm_chevrolet_aveo', v.pos.x + fx * 7, v.pos.z + fz * 7, v.heading + Math.PI / 2); T.addVehicle(o);
    const b = v.mesh.userData.body;
    for (let i = 0; i < 600 && !b.userData.dentGeo; i++) { v.vel.x = fx * 13; v.vel.z = fz * 13; await H.sleep(100); }
    await H.sleep(1200);
    return { dent: !!b.userData.dentGeo, dentro: g.player.vehicle === v, ve: g.player.mesh.visible, d: +Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z).toFixed(1) };
  });
  check(`${size}: al chocar contra otro carro se abolla`, c2.dent && c2.dentro && c2.ve, JSON.stringify(c2));
  await shot(page, `${size}-choque.png`);
  let outR = '', fuera = false;
  for (let i = 0; i < 100 && outR !== 'ok'; i++) { outR = await page.evaluate(() => { const g = window.__gye, v = window.__car; v.vel.x = v.vel.z = 0; return v.absSpeed > 1 ? 'fast' : g.player.toggleCar(); }); if (outR !== 'ok') await page.waitForTimeout(300); }
  for (let i = 0; i < 800 && !fuera; i++) { fuera = await page.evaluate(() => !window.__gye.player.vehicle && !window.__gye.player.leaving && !(window.__gye.player.busyT > 0)); await page.waitForTimeout(150); }
  await page.waitForTimeout(1500);
  const fin = await page.evaluate(() => { const m = window.__gye.player.mesh; return { ve: m.visible, rx: m.rotation.x, rz: m.rotation.z, e: +(m.scale.x / (m.userData.baseScale * window.__gye.gente.k)).toFixed(2), pose: !!m.userData.board }; });
  check(`${size}: se baja y queda de pie`, outR === 'ok' && fuera && fin.ve && !fin.pose && Math.abs(fin.e - 1) < 0.05 && Math.abs(fin.rx) + Math.abs(fin.rz) < 0.01, JSON.stringify(fin));
  await shot(page, `${size}-abajo.png`);
  check(`${size}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- sector por sector: en los de Oswaldo el tráfico la saca, y en los demás barrios no ----------
const SITIOS = [['guasmo', 'El Guasmo', -1357, 6807], ['pascuales', 'Pascuales', -5588, -12671], ['duran', 'Durán', 4973, -1207], ['bastion', 'Flor de Bastión', -9090, -9386], ['trinitaria', 'Isla Trinitaria', -4440, 5164],
  ['socio', 'Socio Vivienda', -9700, -6860], ['toral', 'Jaime Toral', -10185, -9036], ['sinai', 'Monte Sinaí', -14650, -7209], ['prosperina', 'Prosperina', -6626, -6095], ['popular', 'Bastión Popular', -4730, -10600],
  ['florida', 'La Florida', -6001, -7476], ['jacome', 'Pancho Jácome', -6674, -6950], ['mapasingue', 'Mapasingue', -4182, -3750], ['suburbio', 'Suburbio', -5700, 3700], ['fortin', 'El Fortín', -7718, -8569],
  ['sanfrancisco', 'San Francisco', -7750, -15800], ['montalvo', 'Juan Montalvo', -4941, -7411], ['mucholote', 'Mucho Lote', -4321, -11392], ['ranchos', 'Los Ranchos', -5509, -10700], ['paraiso', 'Paraíso de la Flor', -7695, -9638],
  ['nicolas', 'San Nicolás', -4400, -13620], ['quinto', 'Quinto Guayas Oeste', -5250, -8790], ['montebello', 'Monte Bello', -6438, -8127], ['valerio', 'Valerio Estacio', -9011, -8299], ['nuevaprosperina', 'Nueva Prosperina', -9163, -7646],
  ['sergiotoral', 'Sergio Toral', -11362, -9137], ['31octubre', '31 de Octubre', -10547, -8239], ['reynaldo', 'Reynaldo Quiñónez', -10650, -7126], [null, 'Los Vergeles', -2300, -11300], [null, 'Urdesa Central', -1865, -2130]];
for (const size of ['pc', 'tel']) for (const parte of [1, 2, 3, 4, 5, 6]) {
  if (!want(`sectores-${size}-${parte}`)) continue;
  for (const [id, nombre, x, z] of SITIOS.slice((parte - 1) * 5, parte * 5)) {
    const { ctx, page, errors } = await open(size === 'pc' ? 'medio' : size, `hora=11&en=${x},${z}`);
    await page.evaluate(HELPERS);
    const r = await page.evaluate(async (hay) => {
      const g = window.__gye, H = window.__H, T = g.traffic, p = g.player, n = { mototaxi: 0, otros: 0 };
      for (const v of T.vehicles.filter((q) => q.type === 'mototaxi')) { n.yaHabia = (n.yaHabia || 0) + 1; T.removeVehicle(v); }
      let max = 0;
      for (let i = 0; i < 600; i++) {
        const a = new Set(T.vehicles); T.spawnCar(p.pos.x, p.pos.z);
        const v = T.vehicles.find((q) => !a.has(q)); if (!v) continue;
        if (v.type === 'mototaxi') { n.mototaxi++; max = Math.max(max, T.vehicles.filter((q) => q.type === 'mototaxi').length); } else { n.otros++; T.removeVehicle(v); }
      }
      n.max = max; n.barrio = g.world.sectors.at(p.pos.x, p.pos.z);
      if (!hay) return n;
      // la más cercana al jugador, con el jugador a su lado hasta que tenga su modelo y su chofer
      for (let i = 0; i < 480; i++) {
        let v = T.vehicles.filter((q) => q.type === 'mototaxi' && q.ai).sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z))[0];
        if (!v) { for (let k = 0; k < 40; k++) T.spawnCar(p.pos.x, p.pos.z); await H.sleep(250); continue; }
        const c = Math.cos(v.heading), s = Math.sin(v.heading);
        p.pos.x = v.pos.x - c * 7 - s * 5; p.pos.z = v.pos.z - s * 7 + c * 5;
        await H.sleep(250);
        const ud = v.mesh.userData.body.userData;
        if (i > 24 && H.level(v) === 0 && ud.chofer && ud.chofer.visible) {
          n.foto = H.sheet(v, [[8, -5, 2.6, 0.9, 50]], 1, 1200, 750, false);
          n.calle = v.ai.edge.name; n.suya = T.popular(v.ai.edge); n.barrio = g.world.sectors.at(v.pos.x, v.pos.z); break;
        }
      }
      return n;
    }, !!id);
    if (r.foto) save(`sector-${size}-${id}.jpg`, r.foto);
    const ok = id ? r.mototaxi > 0 && r.max <= TOPE[size] && !!r.foto && r.suya : r.mototaxi === 0 && !r.yaHabia && r.otros > 20;
    delete r.foto;
    check(`${size}: ${nombre}: ${id ? 'circulan' : 'no sale ninguna'}`, ok, JSON.stringify(r));
    check(`${size}: ${nombre}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}

// ---------- en el panel: sale con su nombre y su modelo, y sin colores que escoger ----------
if (want('panel')) {
  const { ctx, page, errors } = await open('pc', 'hora=11&en=' + SUBURBIO);
  await page.evaluate(async () => { const g = window.__gye; g.admin.open(); await new Promise((r) => setTimeout(r, 1500)); const it = g.admin.items.find((q) => q.type === 'mototaxi'); g.admin.show(it, true); });
  await page.waitForTimeout(15000);
  const r = await page.evaluate(() => { const a = window.__gye.admin, m = a.model; let vid = false; if (m) m.traverse((o) => { if (o.isMesh && o.material.transparent && o.material.opacity < 0.5 && o.material.side === 2) vid = true; }); return { cur: a.cur && a.cur.name, vid, colores: document.querySelectorAll('#admin [data-coladd]').length, chips: document.querySelectorAll('#admin [data-paint]').length }; });
  check('panel: la mototaxi con su modelo completo y sin colores', r.cur === 'Mototaxi' && r.vid && r.colores === 0, JSON.stringify(r));
  await shot(page, 'panel.png');
  check('panel: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen${PARTE ? '-' + PARTE : ''}.txt`, report.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
