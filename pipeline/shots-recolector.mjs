// Prueba en Chromium sin pantalla del recolector de basura (src/recolector.js): parado en una calle de barrio con sus dos
// recolectores en el estribo, de día y de noche; las mismas vistas de las láminas; de lejos; recogiendo con la baliza;
// chocado, quemado y arreglado; lo que pesa en pantalla; y subirse, manejarlo, chocarlo y bajarse, en computadora y teléfono.
// Uso (con el juego servido en http://localhost:4173/): PARTE=<pc-dia|pc-noche|tel-dia|tel-noche|manejar-pc|manejar-tel> node pipeline/shots-recolector.mjs capturas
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
const sizes = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  medio: { viewport: { width: 800, height: 500 }, deviceScaleFactor: 1 }, // manejar en computadora: más chica, que sin tarjeta gráfica va a menos de un cuadro por segundo
  mini: { viewport: { width: 320, height: 200 }, deviceScaleFactor: 1 },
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
  // en una calle de barrio (no avenida) de las que ya recorre el tráfico: la más larga y recta cerca del jugador
  H.calle = () => {
    const p = g.player.pos, visto = new Set(), cola = g.traffic.vehicles.filter((v) => v.ai && v.ai.edge).map((v) => v.ai.edge);
    let m = null, mm = -1;
    while (cola.length && visto.size < 4000) {
      const e = cola.shift(); if (!e || visto.has(e)) continue; visto.add(e);
      const l = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z), d = Math.hypot((e.a.x + e.b.x) / 2 - p.x, (e.a.z + e.b.z) / 2 - p.z);
      if (d > 500) continue;
      if (!e.major && e.drive && !e.steps && e.t === 'residential' && !/^(Av|Ví?a )/i.test(e.name || '') && l > 45 && Math.min(l, 90) - d * 0.3 > mm) { mm = Math.min(l, 90) - d * 0.3; m = e; }
      for (const n of [e.a, e.b]) for (const o of n.edges) if (!visto.has(o)) cola.push(o);
    }
    return m;
  };
  H.enCalle = (type, e, t) => {
    const l = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z), ux = (e.b.x - e.a.x) / l, uz = (e.b.z - e.a.z) / l, lane = e.oneway ? 0 : Math.max(1.6, e.w * 0.25);
    return H.pon(type, e.a.x + ux * l * t - uz * lane, e.a.z + uz * l * t + ux * lane, Math.atan2(uz, ux), 13);
  };
  // tres golpes: la trompa, un costado y la cola
  H.crash = (v) => {
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx, L = v.t.L / 2, W = v.t.W / 2;
    const at = (a, b, nx, nz, imp) => g.damage.apply(v, { imp, x: v.pos.x + fx * a + sx * b, z: v.pos.z + fz * a + sz * b, nx, nz }, true);
    for (let i = 0; i < 2; i++) at(L, 0.5, -fx, -fz, 16);
    at(-0.6, W, -sx, -sz, 14); at(-L, -0.4, fx, fz, 14);
  };
  // el jugador en un punto junto a la camioneta: lx hacia adelante, lz hacia su derecha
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
  // cuánto queda cada llanta sobre (+) o bajo (−) la calle dibujada
  H.llantas = (v) => {
    v.mesh.updateMatrixWorld(true);
    const b = new g.THREE.Box3(), p = new g.THREE.Vector3();
    return (v.mesh.userData.body.userData.wheels || []).map((w) => { b.setFromObject(w, true); w.getWorldPosition(p); return +(b.min.y - g.suelo.groundY(p.x, p.z, v.y)).toFixed(3); });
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

// [adelante, al costado (+ derecha), altura, a dónde mira, campo, punto de mira a lo largo]
const VIEWS = [[11.5, 7.5, 3.4, 1.6, 32], [11.5, -7.5, 3.4, 1.6, 32], [-11.5, 7.5, 3.4, 1.6, 32], [-11.5, -7.5, 3.4, 1.6, 32], [0, 17, 2.2, 1.7, 25], [0, -17, 2.2, 1.7, 25]];
const CRASH = [VIEWS[0], VIEWS[2], VIEWS[3]];
const ESTRIBO = [[-9.2, 4.6, 2.1, 1.45, 30, -4], [-9.2, -4.6, 2.1, 1.45, 30, -4], [-4.2, 7, 1.7, 1.4, 28, -4.2], [-11.5, 0.3, 1.9, 1.4, 26, -4]];
// como las láminas: de lejos y con campo cerrado, casi sin perspectiva
const LAMINAS = { frente: [60, 0, 1.7, 1.7, 4.0], atras: [-60, 0, 1.7, 1.7, 4.0], izquierda: [0, -60, 1.7, 1.7, 6.4], derecha: [0, 60, 1.7, 1.7, 6.4], delante34: [40, -30, 13, 1.6, 6.4], detras34: [-40, -30, 13, 1.6, 6.4] };
const EN = process.env.EN || '-468,7104';

for (const size of ['pc', 'tel']) for (const [mom, hora] of [['dia', 11], ['noche', 20.5]]) {
  const tag = `${size}-${mom}`;
  if (!want(tag)) continue;
  const { ctx, page, errors } = await open(size, `hora=${hora}&en=${EN}`);
  await page.evaluate(HELPERS);
  const sheet = (vs, cols, alone, tw = 720, th = 450) => page.evaluate(([vs, cols, alone, tw, th]) => window.__H.sheet(window.__R, vs, cols, tw, th, alone), [vs, cols, alone, tw, th]);
  const r = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H;
    let e = null; for (let i = 0; i < 100 && !(e = H.calle()); i++) await H.sleep(500);
    if (!e) return { sinCalle: true };
    const v = (window.__R = H.enCalle('basura', e, 0.5));
    H.stand(v, 3, 6);
    const o = { calle: e.name || e.t, L: Math.round(Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z)), donde: [Math.round(v.pos.x), Math.round(v.pos.z)], ok: await H.waitLevel(v, 0, 90000) };
    const b = v.mesh.userData.body, c = new g.THREE.Box3().setFromBufferAttribute(b.geometry.attributes.position), p = v.mesh.userData.gente;
    const w = new g.THREE.Box3().setFromBufferAttribute(p.geometry.attributes.position);
    Object.assign(o, { tris: H.tris(v), tex: b.material.map ? b.material.map.image.width : 0, ruedas: (b.userData.wheels || []).length, largo: +(c.max.x - c.min.x).toFixed(2), alto: +c.max.y.toFixed(2), pies: +w.min.y.toFixed(3), letreros: b.children.filter((q) => q.userData.letrero).length });
    return o;
  });
  const ll = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__R; let l = [], h = 0; for (let i = 0; i < 60; i++) { h = +(g.suelo.groundY(v.pos.x, v.pos.z, v.y) - g.suelo.heightAt(v.pos.x, v.pos.z)).toFixed(3); if (h > 0.02) break; await H.sleep(500); } l = H.llantas(v); return { calle: h, l }; });
  check(`${tag}: las llantas pisan la calle, ni hundidas ni en el aire`, ll.calle > 0.02 && ll.l.length === 6 && ll.l.every((n) => Math.abs(n) < 0.05), JSON.stringify(ll));
  check(`${tag}: el camión con su modelo, seis ruedas y sus recolectores en el estribo`, r.ok && r.tex > 0 && r.ruedas === 6 && Math.abs(r.pies - 0.622) < 0.01 && !r.letreros, JSON.stringify(r));
  if (mom === 'noche') await page.evaluate(() => { window.__R.driver = 'prueba'; window.__R.sync(); });
  await page.waitForTimeout(2500);
  save(`${tag}-calle.jpg`, await sheet([[-14, -3.2, 2.7, 1.5, 44, 1]], 1, false, 1600, 1000));
  save(`${tag}-calle-frente.jpg`, await sheet([[14, -3.4, 2.4, 1.6, 44, 0]], 1, false, 1600, 1000));
  save(`${tag}-vistas.jpg`, await sheet(VIEWS, 2, false, 900, 560));
  save(`${tag}-estribo.jpg`, await sheet(ESTRIBO, 2, false, 900, 560));
  await shot(page, `${tag}-juego.png`);
  // recogiendo: la baliza encendida
  const bal = await page.evaluate(async () => { const v = window.__R, H = window.__H, u = v.mesh.userData, vio = [0, 0]; v.ai = { pick: 99, speed: 0 }; for (let i = 0; i < 40; i++) { v.t.onSync(v); vio[+u.beacon.visible]++; await H.sleep(70); } u.beacon.visible = true; const o = v.t.onSync; return { vio }; });
  await page.evaluate(() => { const v = window.__R; Object.defineProperty(v.mesh.userData.beacon, 'visible', { value: true, writable: true, configurable: true }); });
  save(`${tag}-baliza.jpg`, await page.evaluate(() => { const v = window.__R; v.mesh.userData.beacon.visible = true; return window.__H.sheet(v, [[11.5, -7.5, 3.4, 1.6, 32], [-11.5, 7.5, 3.4, 1.6, 32]], 2, 900, 560, false); }));
  check(`${tag}: la baliza parpadea al recoger`, bal.vio[0] > 3 && bal.vio[1] > 3, JSON.stringify(bal));
  await page.evaluate(() => { const v = window.__R; v.ai = null; v.t.onSync(v); });
  if (mom === 'dia') {
    if (size === 'pc') for (const [k, v] of Object.entries(LAMINAS)) save(`lamina-${k}.jpg`, await sheet([v], 1, true, 1600, 1000));
    // de lejos: la malla liviana con el mismo dibujo; al volver, la completa
    const lv = await page.evaluate(async (vs) => {
      const g = window.__gye, H = window.__H, v = window.__R, p = g.player, x = p.pos.x, z = p.pos.z, o = {};
      p.pos.x = v.pos.x + 80; o.lejos = await H.waitLevel(v, 1, 60000); o.tris = H.tris(v); o.hoja = H.sheet(v, vs, 3, 720, 450, true);
      p.pos.x = x; p.pos.z = z; o.cerca = await H.waitLevel(v, 0, 60000); return o;
    }, CRASH);
    save(`${tag}-lejos.jpg`, lv.hoja); delete lv.hoja;
    check(`${tag}: de lejos usa la malla liviana y de cerca vuelve la completa`, lv.lejos && lv.cerca && lv.tris < 3000, JSON.stringify(lv));
  }
  const peso = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, r = g.renderer.info, v = window.__R;
    const m = async () => { const fps = await H.fps(4000); return { fps, triangles: r.render.triangles, calls: r.render.calls }; };
    const con = await m(); v.mesh.visible = false; const sin = await m(); v.mesh.visible = true; const con2 = await m();
    return { con, sin, con2, texturas: r.memory.textures };
  });
  check(`${tag}: peso en pantalla`, peso.con.triangles - peso.sin.triangles < 40000, JSON.stringify(peso));
  if (mom === 'dia') {
    await page.evaluate(() => window.__H.crash(window.__R));
    await page.waitForTimeout(2500);
    save(`${tag}-chocado.jpg`, await sheet(CRASH, 3, true));
    const q = await page.evaluate(async (vs) => { const g = window.__gye, H = window.__H, v = window.__R, b = v.mesh.userData.body, p = v.mesh.userData.gente, m0 = !!b.material.map, dent = !!b.userData.dentGeo; g.damage.char(v); v.sync(); await H.sleep(1200); const m1 = !!b.material.map, g1 = p.visible, hoja = H.sheet(v, vs, 3, 720, 450, true); v.burnt = v.fire = false; g.damage.repair(v); v.sync(); await H.sleep(1200); return { hoja, dent, m0, m1, g1, m2: !!b.material.map, g2: p.visible, dent2: !!b.userData.dentGeo, lv: H.level(v) }; }, CRASH);
    save(`${tag}-quemado.jpg`, q.hoja); delete q.hoja;
    check(`${tag}: se abolla, se quema (sin nadie en el estribo) y al arreglarlo queda como nuevo`, q.dent && q.m0 && !q.m1 && !q.g1 && q.m2 && q.g2 && !q.dent2 && q.lv === 0, JSON.stringify(q));
  }
  // uno del tráfico, que recorre el barrio solo y se detiene a recoger
  if (size === 'pc' && mom === 'dia') {
    const s = await page.evaluate(async () => {
      const g = window.__gye, H = window.__H, T = g.traffic, e = H.calle(); T.removeVehicle(window.__R);
      const v = (window.__R = H.enCalle('basura', e, 0.15)); v.driver = 'ai'; v.ai = { from: e.a, to: e.b, edge: e, lane: e.oneway ? 0 : Math.max(1.6, e.w * 0.25), speed: 5, stuck: 0, gNext: 8 }; T.pickNext(v);
      const x = v.pos.x, z = v.pos.z, p = g.player; let pick = false, d = 0;
      for (let i = 0; i < 900 && !(pick && v.ai && v.ai.speed < 0.6); i++) { p.pos.x = v.pos.x - 9; p.pos.z = v.pos.z - 5; pick = !!(v.ai && v.ai.pick > 0); d = Math.hypot(v.pos.x - x, v.pos.z - z); await H.sleep(100); }
      return { pick, d: +d.toFixed(1), quieto: +v.absSpeed.toFixed(2), nivel: H.level(v) };
    });
    check(`${tag}: en el tráfico avanza y se detiene a recoger`, s.pick && s.d > 3 && s.quieto < 1, JSON.stringify(s));
    save(`${tag}-recogiendo.jpg`, await sheet([[-14, -3.4, 2.7, 1.5, 44, 1]], 1, false, 1600, 1000));
  }
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- en el panel de administración: el modelo entero ----------
if (want('admin')) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base + '?admin', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('#admin [data-id="veh:basura"]'), null, { timeout: 240000 });
  await page.evaluate(() => document.querySelector('#admin [data-id="veh:basura"]').scrollIntoView({ block: 'center' }));
  await page.click('#admin [data-id="veh:basura"] .txt');
  await page.waitForTimeout(3000);
  const ok = await page.waitForFunction(() => { const l = document.querySelector('#admin .adm-loading'); return l && l.classList.contains('hidden'); }, null, { timeout: 60000 }).then(() => true, () => false);
  await page.waitForTimeout(3000);
  await shot(page, 'admin.png');
  check('admin: se ve el modelo entero y sin errores', ok && !errors.length, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

// ---------- subirse, manejarlo, chocarlo y bajarse ----------
for (const size of ['pc', 'tel']) {
  if (!want('manejar-' + size)) continue;
  const { ctx, page, errors } = await open(size === 'pc' ? 'medio' : size, 'hora=11&en=' + EN);
  await page.evaluate(HELPERS);
  const ok = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, c = g.ownCar, x = c.pos.x, z = c.pos.z, h = c.heading;
    c.pos.x += 400; c.sync(); c.mesh.visible = false;
    const v = (window.__car = H.pon('basura', x, z, h, 24));
    v.locked = false; const d = await H.waitLevel(v, 0, 90000); g.setView(true);
    H.stand(v, 2.6, -4.6);
    return d;
  });
  check(`${size}: aparece con su modelo`, ok);
  await page.waitForTimeout(6000);
  await shot(page, `${size}-a-pie.png`);
  const go = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car, p = g.player; H.stand(v, 2.0, -2.4); await H.sleep(300); return p.toggleCar(); });
  let inside = false, foto = false;
  for (let i = 0; i < 1500 && !inside; i++) {
    const a = await page.evaluate(() => { const s = window.__car.doorSwing; return s ? Math.max(s[1].e || 0, s[-1].e || 0) : 0; });
    if (!foto && a > 0.5) { foto = true; save(`${size}-puerta.jpg`, await page.evaluate(() => window.__H.sheet(window.__car, [[8, -6, 2.2, 1.5, 40, 2.6]], 1, 1100, 690, false))); }
    inside = await page.evaluate(() => window.__gye.player.vehicle === window.__car);
    await page.waitForTimeout(150);
  }
  check(`${size}: se sube por la puerta del conductor`, go === 'ok' && inside && foto, String(go));
  await page.waitForTimeout(3000);
  const mide = () => page.evaluate(() => { const v = window.__car, w = v.mesh.userData.body.userData.wheels || []; return { x: v.pos.x, z: v.pos.z, h: v.heading, vel: +v.absSpeed.toFixed(1), lv: window.__H.level(v), piso: window.__H.llantas(v), w: w.map((q) => q.quaternion.toArray()), pos: w.map((q) => q.position.toArray().map((n) => +n.toFixed(2))) }; });
  const antes = await mide();
  await page.keyboard.down('w');
  const lejos = async (d, ms) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { if (await page.evaluate(([x, z, d]) => Math.hypot(window.__car.pos.x - x, window.__car.pos.z - z) > d, [antes.x, antes.z, d])) return; await page.waitForTimeout(200); } };
  await lejos(6, 120000);
  await page.keyboard.down('d'); await lejos(9, 40000);
  const va = await mide();
  await shot(page, `${size}-manejando.png`);
  await page.keyboard.up('d'); await page.keyboard.up('w');
  save(`${size}-andando.jpg`, await page.evaluate(() => window.__H.sheet(window.__car, [[12, -7.5, 2.6, 1.4, 34], [-12, -7, 3, 1.4, 34]], 2, 900, 560, false)));
  const giro = va.w.map((q, i) => +(1 - Math.abs(q.reduce((s, n, k) => s + n * antes.w[i][k], 0))).toFixed(3));
  check(`${size}: anda y le giran las ruedas`, va.w.length === 6 && Math.hypot(va.x - antes.x, va.z - antes.z) > 2 && va.lv === 0 && giro.filter((n) => n > 0.0005).length >= 5 && va.pos.every((p) => p[1] > 0.3 && p[1] < 0.75), JSON.stringify({ d: +Math.hypot(va.x - antes.x, va.z - antes.z).toFixed(1), vel: va.vel, giro, pos: va.pos }));
  check(`${size}: manejándolo, las llantas pisan la calle`, [antes, va].every((m) => m.piso.length === 6 && m.piso.every((n) => Math.abs(n) < 0.06)), JSON.stringify({ quieto: antes.piso, andando: va.piso }));
  const ch = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, v = window.__car, T = g.traffic, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    const o = new v.constructor(T.world, 'm_chevrolet_aveo', v.pos.x + fx * 11, v.pos.z + fz * 11, v.heading + Math.PI / 2); T.addVehicle(o);
    const b = v.mesh.userData.body;
    for (let i = 0; i < 600 && !b.userData.dentGeo; i++) { v.vel.x = fx * 15; v.vel.z = fz * 15; await H.sleep(100); }
    await H.sleep(1200);
    return { dent: !!b.userData.dentGeo, dentro: g.player.vehicle === v, d: +Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z).toFixed(1) };
  });
  check(`${size}: al chocar contra otro carro se abolla`, ch.dent && ch.dentro, JSON.stringify(ch));
  await shot(page, `${size}-choque.png`);
  let outR = '', fuera = false;
  for (let i = 0; i < 100 && outR !== 'ok'; i++) { outR = await page.evaluate(() => { const g = window.__gye, v = window.__car; v.vel.x = v.vel.z = 0; return v.absSpeed > 1 ? 'fast' : g.player.toggleCar(); }); if (outR !== 'ok') await page.waitForTimeout(300); }
  for (let i = 0; i < 800 && !fuera; i++) { fuera = await page.evaluate(() => !window.__gye.player.vehicle && !(window.__gye.player.busyT > 0)); await page.waitForTimeout(150); }
  check(`${size}: se baja`, outR === 'ok' && fuera, outR);
  check(`${size}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen${PARTE ? '-' + PARTE : ''}.txt`, report.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
