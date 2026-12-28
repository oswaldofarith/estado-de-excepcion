// Prueba en Chromium sin pantalla del bus urbano (src/busurbano.js): el de la Troncal 4 en su parada y el de calle detrás,
// de día y de noche; las mismas vistas de las láminas; de lejos; chocado, quemado y arreglado;
// en un andén; y subirse, manejarlo, chocarlo y bajarse, en computadora y teléfono, con lo que pesa en pantalla.
// Uso (con el juego servido en http://localhost:4173/): PARTE=<pc-dia|pc-noche|tel-dia|tel-noche|anden|manejar-pc|manejar-tel|terminales-pc|terminales-tel|calles|peso> node pipeline/shots-busurbano.mjs capturas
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
  // arrimado a una parada: del lado del andén que dicen los datos, mirando hacia dir
  H.para = (type, s, dir = 1, sd = s.d & 1 ? 1 : -1, u = 3.6) => {
    const off = sd * (s.w / 2 + 1.5), a = Math.atan2(s.uz * dir, s.ux * dir);
    return H.pon(type, s.x + u * dir * s.ux - off * s.uz, s.z + u * dir * s.uz + off * s.ux, a);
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

// [adelante, al costado (+ derecha), altura, a dónde mira, campo]
const VIEWS = [[13, 8.5, 3.4, 1.6, 30], [13, -8.5, 3.4, 1.6, 30], [-13, 8.5, 3.6, 1.6, 30], [-13, -8.5, 3.6, 1.6, 30], [0, 19, 2.2, 1.7, 27], [0, -19, 2.2, 1.7, 27]];
const CRASH = [VIEWS[0], VIEWS[2], VIEWS[3]];
// como las láminas: de lejos y con campo cerrado, casi sin perspectiva
const LAMINAS = { frente: [60, 0, 1.75, 1.75, 4.0], atras: [-60, 0, 1.75, 1.75, 4.0], izquierda: [0, -60, 1.75, 1.75, 8.0], derecha: [0, 60, 1.75, 1.75, 8.0] };
const EN = { arbol: '-4640,858', nino: '-1053,1378' };
const PARADA = { arbol: 'El Árbol', nino: 'Hospital del Niño' };

for (const size of ['pc', 'tel']) for (const [mom, hora] of [['dia', 11], ['noche', 20.5]]) {
  const tag = `${size}-${mom}`;
  if (!want(tag)) continue;
  const { ctx, page, errors } = await open(size, `hora=${hora}&en=${EN.arbol}`);
  await page.evaluate(HELPERS);
  const sheet = (quien, vs, cols, alone, tw = 720, th = 450) => page.evaluate(([q, vs, cols, alone, tw, th]) => window.__H.sheet(window[q], vs, cols, tw, th, alone), [quien, vs, cols, alone, tw, th]);
  const antes = await page.evaluate(() => { const r = window.__gye.renderer.info; return { triangles: r.render.triangles, texturas: r.memory.textures, geos: r.memory.geometries }; });
  const r = await page.evaluate(async (nombre) => {
    const g = window.__gye, H = window.__H, L = g.traffic.life, p = g.player;
    const s = L.stations.filter((q) => q.n === nombre).sort((a, b) => Math.hypot(a.x - p.pos.x, a.z - p.pos.z) - Math.hypot(b.x - p.pos.x, b.z - p.pos.z))[0];
    window.__s = s;
    const T4 = (window.__T4 = H.para('metro2_T4', s)), fx = Math.cos(T4.heading), fz = Math.sin(T4.heading);
    // el de calle, detrás, y uno de otra troncal, en la misma calle
    const calle = (window.__calle = H.pon('bus_urbano', T4.pos.x - fx * 17, T4.pos.z - fz * 17, T4.heading, 9));
    window.__bus = H.pon('metro2_T1', T4.pos.x - fx * 33, T4.pos.z - fz * 33, T4.heading, 9);
    H.stand(T4, -4, 5.5);
    const o = { ok: [await H.waitLevel(T4, 0, 90000), await H.waitLevel(calle, 0, 90000)] };
    for (const [k, v] of [['t4', T4], ['calle', calle]]) {
      const b = v.mesh.userData.body, c = new g.THREE.Box3().setFromBufferAttribute(b.geometry.attributes.position);
      o[k] = { tris: H.tris(v), tex: b.material.map ? b.material.map.image.width : 0, ruedas: (b.userData.wheels || []).length, L: +(c.max.x - c.min.x).toFixed(2), H: +c.max.y.toFixed(2) };
    }
    o.otroDibujo = T4.mesh.userData.body.material.map !== calle.mesh.userData.body.material.map && T4.mesh.userData.body.geometry === calle.mesh.userData.body.geometry;
    // la vereda, a la derecha del bus
    const dx = s.x - T4.pos.x, dz = s.z - T4.pos.z; o.vereda = +(-dx * fz + dz * fx).toFixed(2);
    return o;
  }, PARADA.arbol);
  check(`${tag}: los dos buses con su modelo, su dibujo y sus ruedas`, r.ok[0] && r.ok[1] && r.t4.tex > 0 && r.calle.tex > 0 && r.t4.ruedas === 4 && r.otroDibujo, JSON.stringify(r));
  check(`${tag}: la vereda de la parada queda a su derecha`, r.vereda > 1.5 && r.vereda < 4, String(r.vereda));
  if (mom === 'noche') await page.evaluate(() => { for (const q of ['__T4', '__calle', '__bus']) { window[q].driver = 'prueba'; window[q].sync(); } });
  await page.waitForTimeout(2500);
  save(`${tag}-t4.jpg`, await sheet('__T4', VIEWS, 2, false, 900, 560));
  save(`${tag}-calle.jpg`, await sheet('__calle', VIEWS, 2, false, 900, 560));
  save(`${tag}-parada.jpg`, await sheet('__T4', [[10, -7, 2.6, 1.5, 42]], 1, false, 1400, 875));
  save(`${tag}-los-dos.jpg`, await sheet('__calle', [[24, -13, 5.5, 1.2, 40, 6]], 1, false, 1400, 875));
  save(`${tag}-con-otra-troncal.jpg`, await sheet('__calle', [[-28, -15, 7, 1.2, 40, -5]], 1, false, 1400, 875));
  await shot(page, `${tag}-juego.png`);
  if (mom === 'dia') {
    if (size === 'pc') for (const [q, n] of [['__T4', 't4'], ['__calle', 'calle']]) for (const [k, v] of Object.entries(LAMINAS)) save(`lamina-${n}-${k}.jpg`, await sheet(q, [v], 1, true, 1400, 875));
    // de lejos: la malla liviana con el mismo dibujo; al volver, la completa
    const lv = await page.evaluate(async (vs) => {
      const g = window.__gye, H = window.__H, v = window.__T4, p = g.player, x = p.pos.x, z = p.pos.z, o = {};
      p.pos.x = v.pos.x + 90; o.lejos = await H.waitLevel(v, 1, 60000); o.tris = H.tris(v); o.hoja = H.sheet(v, vs, 3, 720, 450, true);
      p.pos.x = x; p.pos.z = z; o.cerca = await H.waitLevel(v, 0, 60000); return o;
    }, CRASH);
    save(`${tag}-lejos.jpg`, lv.hoja); delete lv.hoja;
    check(`${tag}: de lejos usa la malla liviana y de cerca vuelve la completa`, lv.lejos && lv.cerca && lv.tris < 3000, JSON.stringify(lv));
    await page.evaluate(() => window.__H.crash(window.__calle));
    await page.waitForTimeout(2500);
    save(`${tag}-chocado.jpg`, await sheet('__calle', CRASH, 3, true));
    const q = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__calle, b = v.mesh.userData.body, m0 = !!b.material.map, dent = !!b.userData.dentGeo; g.damage.char(v); await H.sleep(1200); const m1 = !!b.material.map; v.burnt = v.fire = false; g.damage.repair(v); await H.sleep(1200); return { dent, m0, m1, m2: !!b.material.map, dent2: !!b.userData.dentGeo, lv: H.level(v) }; });
    check(`${tag}: se abolla, se quema y al arreglarlo queda como nuevo`, q.dent && q.m0 && !q.m1 && q.m2 && !q.dent2 && q.lv === 0, JSON.stringify(q));
  }
  const peso = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, r = g.renderer.info, vs = [window.__T4, window.__calle];
    const m = async () => { const fps = await H.fps(4000); return { fps, triangles: r.render.triangles, calls: r.render.calls }; };
    const ve = (b) => vs.forEach((v) => { v.mesh.visible = b; });
    const con = await m(); ve(false); const sin = await m(); ve(true); const con2 = await m();
    return { con, sin, con2, texturas: r.memory.textures };
  });
  check(`${tag}: peso en pantalla de los dos buses juntos`, peso.con.triangles - peso.sin.triangles < 60000, JSON.stringify({ antes, ...peso }));
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- en una estación con andén en medio de la avenida, y uno de verdad que llega solo ----------
if (want('anden')) {
  const { ctx, page, errors } = await open('medio', 'hora=11&en=' + EN.nino);
  await page.evaluate(HELPERS);
  const r = await page.evaluate(async (nombre) => {
    const g = window.__gye, H = window.__H, L = g.traffic.life, s = L.stations.find((q) => q.n === nombre), o = {};
    window.__T4 = H.para('metro2_T4', s, 1, 1); H.stand(window.__T4, 2, 9);
    o.ok = await H.waitLevel(window.__T4, 0, 90000);
    const v = window.__T4, dx = s.x - v.pos.x, dz = s.z - v.pos.z; o.anden = +(-dx * Math.sin(v.heading) + dz * Math.cos(v.heading)).toFixed(2);
    // los que manda el horario
    const tipos = {}; for (let i = 0; i < 12; i++) { const b = L.spawnRouteBus(s.x, s.z, false); if (b) tipos[b.type] = (tipos[b.type] || 0) + 1; }
    o.tipos = tipos; return o;
  }, PARADA.nino);
  check('andén: el bus queda con las puertas dobles hacia el andén', r.ok && r.anden < -3, JSON.stringify(r));
  save('anden.jpg', await page.evaluate((v) => window.__H.sheet(window.__T4, v, 2, 900, 560, false), [[13, 9, 4.2, 1.8, 36], [2, -9, 5.2, 1.8, 60], [-13, 9, 4.2, 1.8, 36], [16, 1, 7, 1.5, 36]]));
  await page.evaluate(() => { const T = window.__gye.traffic; for (const v of [...T.vehicles]) if (v !== window.__T4 && v !== window.__gye.ownCar && Math.hypot(v.pos.x - window.__T4.pos.x, v.pos.z - window.__T4.pos.z) < 25) T.removeVehicle(v); });
  check('andén: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- subirse, manejarlo, chocarlo y bajarse ----------
for (const size of ['pc', 'tel']) {
  if (!want('manejar-' + size)) continue;
  const { ctx, page, errors } = await open(size === 'pc' ? 'medio' : size, 'hora=11&en=' + EN.arbol);
  await page.evaluate(HELPERS);
  const ok = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, c = g.ownCar, x = c.pos.x, z = c.pos.z, h = c.heading;
    c.pos.x += 400; c.sync(); c.mesh.visible = false;
    const v = (window.__car = H.pon('bus_urbano', x, z, h, 24));
    v.locked = false; const d = await H.waitLevel(v, 0, 90000); g.setView(true);
    H.stand(v, 5.2, -4.6);
    return d;
  });
  check(`${size}: aparece con su modelo`, ok);
  await page.waitForTimeout(6000);
  await shot(page, `${size}-a-pie.png`);
  const go = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car, p = g.player; H.stand(v, 4.6, -2.4); await H.sleep(300); return p.toggleCar(); });
  let inside = false, foto = false;
  for (let i = 0; i < 1500 && !inside; i++) {
    const a = await page.evaluate(() => { const s = window.__car.doorSwing; return s ? Math.max(s[1].e || 0, s[-1].e || 0) : 0; });
    if (!foto && a > 0.5) { foto = true; save(`${size}-puerta.jpg`, await page.evaluate(() => window.__H.sheet(window.__car, [[9, -5.5, 2.2, 1.5, 40, 4]], 1, 1100, 690, false))); }
    inside = await page.evaluate(() => window.__gye.player.vehicle === window.__car);
    await page.waitForTimeout(150);
  }
  check(`${size}: se sube por la puerta del conductor`, go === 'ok' && inside && foto, String(go));
  await page.waitForTimeout(3000);
  const mide = () => page.evaluate(() => { const v = window.__car, w = v.mesh.userData.body.userData.wheels || []; return { x: v.pos.x, z: v.pos.z, h: v.heading, vel: +v.absSpeed.toFixed(1), lv: window.__H.level(v), w: w.map((q) => q.quaternion.toArray()), pos: w.map((q) => q.position.toArray().map((n) => +n.toFixed(2))) }; });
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
  check(`${size}: anda y le giran las ruedas`, Math.hypot(va.x - antes.x, va.z - antes.z) > 2 && va.lv === 0 && giro.filter((n) => n > 0.0005).length >= 3 && va.pos.every((p) => p[1] > 0.3 && p[1] < 0.75), JSON.stringify({ d: +Math.hypot(va.x - antes.x, va.z - antes.z).toFixed(1), vel: va.vel, giro, pos: va.pos }));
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
// ---------- los terminales: todos los buses parqueados y los que circulan son el urbano o el articulado ----------
const quita = (page) => page.evaluate(() => { return { tipos: Object.keys(window.__gye.CAR_TYPES).filter((k) => k === 'bus' || /^(bus_p|bus_urb\d|metro_p)/.test(k)) }; });
const LUG = { terrestre: ['terminalterrestre', 'bus'], costa: ['terminalcosta', 'bus'], sur: ['terminal25', 'metro'] };
for (const size of ['pc', 'tel']) {
  if (!want('terminales-' + size)) continue;
  for (const [n, [en, pre]] of Object.entries(LUG)) {
    const { ctx, page, errors } = await open(size === 'pc' ? 'medio' : size, 'hora=11&en=' + en);
    await page.evaluate(HELPERS);
    const r = await page.evaluate(async (pre) => {
      const g = window.__gye, H = window.__H, p = g.player, o = { hay: false };
      for (let i = 0; i < 600 && !(window.__q = g.parked.findType(pre, p.pos.x, p.pos.z, 500)); i++) await H.sleep(100);
      const q = window.__q; if (!q) return o;
      // al lado del primero, por donde haya campo: se vuelve de verdad y se ve entero
      p.pos.x = q.x + Math.cos(q.a) * 11; p.pos.z = q.z + Math.sin(q.a) * 11;
      let v = null; const lleno = () => { const u = v.mesh.userData.body.userData; return u.nivel === 0 || u.busLv === 1; };
      for (let i = 0; i < 900 && !(v && lleno()); i++) { v = g.traffic.vehicles.find((w) => w.parkSlot && Math.hypot(w.pos.x - q.x, w.pos.z - q.z) < 1.5); await H.sleep(100); }
      window.__v = v || { pos: { x: q.x, z: q.z }, y: p.y || 0, heading: q.a };
      await H.sleep(4000);
      const cuenta = {}; for (const w of g.traffic.vehicles) if (/bus|metro/.test(w.type)) cuenta[w.type] = (cuenta[w.type] || 0) + 1;
      return { hay: true, tipo: v && v.type, lleno: !!v && lleno(), cuenta, puestos: g.parked.stats };
    }, pre);
    check(`${size} ${n}: el parqueado es el nuevo, con su modelo entero`, r.hay && r.lleno && r.tipo === (pre === 'bus' ? 'bus_urbano' : 'metro'), JSON.stringify(r));
    if (r.hay) {
      const f = (vs, cols) => page.evaluate(([vs, cols]) => window.__H.sheet(window.__v, vs, cols, 1100, 690, false), [vs, cols]);
      save(`${size}-${n}-cerca.jpg`, await f([[15, -9, 4.5, 1.4, 46]], 1));
      save(`${size}-${n}-arriba.jpg`, await f([[45, -30, 32, 0, 48, -10]], 1));
      save(`${size}-${n}-atras.jpg`, await f([[-26, 14, 8, 1, 48, -4]], 1));
      // vuelve a ser dibujo al alejarse un poco: la versión liviana, en su mismo sitio
      const lej = await page.evaluate(async () => {
        const g = window.__gye, H = window.__H, p = g.player, q = window.__q, a = [p.pos.x, p.pos.z];
        p.pos.x = q.x + Math.cos(q.a) * 78; p.pos.z = q.z + Math.sin(q.a) * 78;
        for (let i = 0; i < 200; i++) { await H.sleep(100); const s = g.parked.findType('', q.x, q.z, 1.5); if (s && s.st === 0) break; }
        await H.sleep(2500);
        const tp = window.__gye.parked.models.get(q.type), hoja = H.sheet({ pos: { x: q.x, z: q.z }, y: window.__v.y, heading: q.a }, [[15, -9, 4.5, 1.4, 46], [-26, 14, 8, 1, 48, -4]], 2, 1100, 690, false);
        const o = { dibujados: tp ? tp.n : 0, tri: tp ? tp.geo.index.count / 3 : 0, mid: g.parked.stats.mid, box: g.parked.stats.box, hoja }; p.pos.x = a[0]; p.pos.z = a[1]; return o;
      });
      save(`${size}-${n}-media.jpg`, lej.hoja); delete lej.hoja;
      check(`${size} ${n}: a media distancia se dibujan con el mismo modelo`, lej.dibujados > 0 && lej.tri > 100 && lej.tri < 4000, JSON.stringify(lej));
    }
    const viejos = await quita(page);
    check(`${size} ${n}: no queda ningún modelo simple`, !viejos.tipos.length, viejos.tipos.join(', '));
    check(`${size} ${n}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}

// ---------- las avenidas y las troncales con el tráfico que sale solo ----------
if (want('calles')) {
  const { ctx, page, errors } = await open('medio', 'hora=11&en=' + EN.arbol);
  await page.evaluate(HELPERS);
  const r = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, T = g.traffic, p = g.player, vistos = {}, sin = {}; let foto = null;
    for (const [x, z] of [[p.pos.x, p.pos.z], [53, -565], [-1053, 1378], [-1500, -3000]]) {
      p.pos.x = x; p.pos.z = z;
      for (let i = 0; i < 180; i++) {
        await H.sleep(250);
        for (const v of T.vehicles) if (/bus|metro/.test(v.type)) {
          vistos[v.type] = (vistos[v.type] || 0) + 1;
          const u = v.mesh.userData.body.userData; if (v.t.dibujo && u.nivel === undefined) sin[v.type] = (sin[v.type] || 0) + 1;
          if (!foto && v.type === 'bus_urbano' && v.driver === 'ai' && Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < 45 && u.nivel === 0) { foto = v; }
        }
        // a los 15 s, si ninguno pasó cerca, uno se acerca al que ya anda por ahí
        const q = !foto && i > 60 && i % 20 === 0 && T.vehicles.find((v) => v.type === 'bus_urbano' && v.driver === 'ai');
        if (q) { p.pos.x = q.pos.x + Math.cos(q.heading) * 14 - Math.sin(q.heading) * 7; p.pos.z = q.pos.z + Math.sin(q.heading) * 14 + Math.cos(q.heading) * 7; }
        if (foto && !window.__fotos) window.__fotos = H.sheet(foto, [[17, -10, 5, 1.3, 44], [-17, 10, 5, 1.3, 44]], 2, 1100, 690, false);
        if (i > 60 && window.__fotos && i % 60 === 0 && Object.keys(vistos).length > 2) break;
      }
    }
    return { vistos, sin, foto: window.__fotos || null };
  });
  if (r.foto) save('calles-avenida.jpg', r.foto);
  check('calles: sale el bus urbano, y ninguno sin su modelo', r.vistos.bus_urbano > 0 && !Object.keys(r.sin).length, JSON.stringify({ vistos: r.vistos, sin: r.sin, foto: !!r.foto }));
  const viejos = await quita(page);
  check('calles: no queda ningún modelo simple', !viejos.tipos.length, viejos.tipos.join(', '));
  check('calles: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- lo que pesa en el teléfono, contra el juego de antes (BASE0), en los mismos sitios ----------
if (want('peso')) {
  const T = {};
  for (const [cual, url] of [['antes', process.env.BASE0], ['ahora', base]]) {
    if (!url) continue;
    for (const en of ['terminalterrestre', 'terminal25', EN.arbol]) {
      const ctx = await browser.newContext(sizes.tel), page = await ctx.newPage();
      page.setDefaultTimeout(300000);
      await page.goto(`${url}?hora=11&en=${en}`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.evaluate(HELPERS);
      await page.waitForTimeout(45000);
      const m = await page.evaluate(async () => {
        const g = window.__gye, H = window.__H, r = g.renderer.info, L = [], F = [];
        for (let i = 0; i < 8; i++) { F.push(await H.fps(3000)); L.push([r.render.triangles, r.render.calls]); }
        const med = (q) => q.slice().sort((a, b) => a - b)[q.length >> 1];
        return { fps: med(F), triangulos: med(L.map((q) => q[0])), llamadas: med(L.map((q) => q[1])), texturas: r.memory.textures, geometrias: r.memory.geometries, buses: g.traffic.vehicles.filter((v) => /bus|metro/.test(v.type)).length, dibujos: g.parked.stats.mid };
      });
      T[en] = { ...T[en], [cual]: m };
      console.log(cual, en, JSON.stringify(m));
      await shot(page, `peso-${cual}-${en.replace(/\W+/g, '_')}.png`);
      await ctx.close();
    }
  }
  for (const [en, { antes, ahora }] of Object.entries(T)) check(`peso en ${en}: no se pone lento`, !antes || (ahora.fps >= antes.fps * 0.8 && ahora.triangulos < antes.triangulos + 90000), JSON.stringify({ antes, ahora }));
}
fs.writeFileSync(`${out}/resumen${PARTE ? '-' + PARTE : ''}.txt`, report.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
