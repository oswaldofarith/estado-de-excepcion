// Capturas de subir y bajar de los vehículos (subir.js, puerta.js) en un Chromium sin pantalla. El juego se avanza
// cuadro por cuadro (a 30 por segundo) desde la página, así la secuencia sale igual por lenta que vaya la máquina:
// - una hoja por vehículo: del lugar donde estaba parado a manejando, y bajando
// - los cuadros sueltos para armar el video (cuadros/)
// - la pantalla del juego en computadora y en teléfono, desde arriba y con la vista baja
// Uso (con el juego servido en BASE): node pipeline/shots-subir.mjs carpeta [antes]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', antes = process.argv[3] === 'antes';
fs.mkdirSync(out + '/cuadros', { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; const s = `${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`; report.push(s); console.log(s); };
const sizes = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  mini: { viewport: { width: 760, height: 500 }, deviceScaleFactor: 1 },
};
const save = (file, url) => fs.writeFileSync(`${out}/${file}`, Buffer.from(url.split(',')[1], 'base64'));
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

const HELPERS = () => {
  const g = window.__gye, H = window.__H = {}, T = g.traffic, V = g.ownCar.constructor, P = g.player;
  const o = g.ownCar, spot = { x: o.pos.x, z: o.pos.z, h: o.heading };
  H.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  H.at = (v, a, b) => { const c = Math.cos(v.heading), s = Math.sin(v.heading); return [v.pos.x + a * c - b * s, v.pos.z + a * s + b * c]; };
  // un vehículo solo, en el puesto del carro propio
  H.put = async (id, detailed = true) => {
    P.vehicle = null; P.entering = null; P.mesh.visible = true;
    for (const v of [...T.vehicles]) T.removeVehicle(v);
    g.options.set('carros3d', detailed);
    if (!g.CAR_TYPES[id]) id = Object.keys(g.CAR_TYPES).find((k) => k.startsWith(id));
    const v = new V(T.world, id, spot.x, spot.z, spot.h);
    v.driver = null; T.addVehicle(v);
    P.pos.x = spot.x + 4; P.pos.z = spot.z + 4;
    const t0 = performance.now();
    while (detailed && (v.mesh.userData.body.userData.level ?? 1) !== 0 && performance.now() - t0 < 15000) await H.sleep(150);
    for (const w of [...T.vehicles]) if (w !== v) T.removeVehicle(w);
    return v;
  };
  // las puertas van con el reloj: durante la secuencia el reloj avanza con los cuadros, no con la máquina
  const reloj = performance.now.bind(performance);
  let virt = null;
  performance.now = () => virt ?? reloj();
  H.freeze = (on) => { virt = on ? reloj() : null; };
  H.step = (dt = 1 / 30) => {
    if (virt !== null) virt += dt * 1000;
    for (const w of [...T.vehicles]) if (w !== H.v && !H.keep) T.removeVehicle(w);
    P.update(dt); T.update(dt, P); if (g.carjack && H.keep) g.carjack.update(dt, P, g.camera);
  };
  // foto desde (a, b, h) en metros del vehículo, mirando a (la, lb, lh)
  H.shoot = (cx, v, c, x, y, w, h) => {
    const cam = g.camera.clone(), el = g.renderer.domElement;
    cam.aspect = el.width / el.height; cam.fov = c.fov || 34; cam.updateProjectionMatrix();
    const [px, pz] = H.at(v, c.a, c.b), [lx, lz] = H.at(v, c.la, c.lb);
    cam.position.set(px, v.y + c.h, pz); cam.lookAt(lx, v.y + c.lh, lz);
    g.renderer.render(g.scene, cam);
    const cw = Math.min(el.width, el.height * w / h), ch = cw * h / w;
    cx.drawImage(el, (el.width - cw) / 2, (el.height - ch) / 2, cw, ch, x, y, w, h);
  };
  H.cam = (v, name) => {
    const L = v.t.L, W = v.t.W, big = L > 6.6 || v.t.H > 3, x = big ? L / 2 - 1.2 : L < 2.6 ? 0 : 0.35;
    const k = big ? 1.45 : L < 2.6 ? 0.85 : 1;
    if (name === 'atrás') return { a: x - 3.4 * k, b: -W / 2 - 3.0 * k, h: 1.75 * k, la: x, lb: -W / 2 + 0.1, lh: big ? 1.35 : 0.8, fov: 36 };
    if (name === 'frente') return { a: x + 3.0 * k, b: -W / 2 - 3.6 * k, h: 1.6 * k, la: x - 0.2, lb: -W / 2 + 0.1, lh: big ? 1.35 : 0.8, fov: 36 };
    return { a: x - 5.6 * k, b: -W / 2 - 3.6 * k, h: 5.2 * k, la: x, lb: -W / 2 + 0.6, lh: 0.7, fov: 34 }; // alto
  };
  H.label = (cx, t, x, y, w) => { cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(x, y, w, 20); cx.fillStyle = '#fff'; cx.font = '14px sans-serif'; cx.fillText(t, x + 5, y + 15); };
  // la secuencia: sube desde (a, b) y luego baja. Devuelve la hoja y, si se piden, los cuadros del video
  H.seq = async (id, { a, b, detailed = true, view = 'atrás', off = true, film = 0, ai = false, wall = false, name = id }) => {
    H.keep = ai || wall;
    const v = H.v = await H.put(id, detailed), W2 = v.t.W / 2, tw = 330, th = 270;
    if (wall) { const [x, z] = H.at(v, 0, -v.t.W - 0.3); const u = new V(T.world, 'propio', x, z, v.heading); u.driver = null; T.addVehicle(u); }
    if (ai) { v.driver = 'ai'; v.ai = v.ai || {}; }
    H.freeze(true);
    const [x, z] = H.at(v, a, b);
    P.pos.x = x; P.pos.z = z; P.heading = Math.atan2(v.pos.z - z, v.pos.x - x); P.speed = 0;
    for (let i = 0; i < 12; i++) { const d = v.driver; if (ai) v.driver = null; H.step(); if (ai) v.driver = d; }
    const f = document.createElement('canvas'); f.width = 640; f.height = 420; const fc = f.getContext('2d');
    const cam = H.cam(v, view), r = { frames: [], side: 0, T: 0, off: 0 }, tiles = [];
    const tile = (t) => { const c = document.createElement('canvas'); c.width = tw; c.height = th; const cx = c.getContext('2d'); H.shoot(cx, v, cam, 0, 0, tw, th); H.label(cx, t, 0, 0, tw); tiles.push(c); };
    const grab = () => { H.shoot(fc, v, cam, 0, 0, 640, 420); r.frames.push(f.toDataURL('image/jpeg', 0.82)); };
    const run = (secs, every, title, end) => {
      let next = 0;
      for (let i = 0; i <= secs * 30; i++) {
        if (i / 30 >= next - 1e-6) { tile(`${title} ${(i / 30).toFixed(2)} s`); next += every; }
        if (film && i % film === 0) grab();
        H.step();
        const [ , lz] = (() => { const dx = P.pos.x - v.pos.x, dz = P.pos.z - v.pos.z, c = Math.cos(v.heading), s = Math.sin(v.heading); return [dx * c + dz * s, dz * c - dx * s]; })();
        if (P.entering && P.entering.phase === 'board' && !r.side) r.side = Math.sign(lz);
        if (end && end()) { r.T = i / 30; tile(`${title} ${(i / 30).toFixed(2)} s`); break; }
      }
    };
    r.st = P.toggleCar(true);
    run(6, 0.2, 'sube', () => P.vehicle === v);
    r.in = P.vehicle === v;
    for (let i = 0; i < 18; i++) { H.step(); if (film && i % film === 0) grab(); }
    tile('manejando');
    if (off && r.in) { r.offR = P.toggleCar(); const dx = P.pos.x - v.pos.x, dz = P.pos.z - v.pos.z; r.off = Math.sign(dz * Math.cos(v.heading) - dx * Math.sin(v.heading)); run(1.6, 0.2, 'baja'); }
    const cols = 6, rows = Math.ceil(tiles.length / cols), s = document.createElement('canvas');
    s.width = tw * cols; s.height = th * rows + 24; const cx = s.getContext('2d');
    cx.fillStyle = '#15181c'; cx.fillRect(0, 0, s.width, s.height); cx.fillStyle = '#fff'; cx.font = 'bold 16px sans-serif'; cx.fillText(name, 8, 17);
    tiles.forEach((c, i) => cx.drawImage(c, (i % cols) * tw, 24 + Math.floor(i / cols) * th));
    r.url = s.toDataURL('image/jpeg', 0.86);
    r.board = !!P.mesh.userData.board; r.scale = P.mesh.scale.x / (P.mesh.userData.baseScale * g.gente.k);
    P.vehicle = null; P.entering = null; P.mesh.visible = true; v.driver = null;
    H.freeze(false);
    return r;
  };
};

// ---------- hojas por vehículo ----------
const solo = process.env.SOLO ? process.env.SOLO.split(',') : null;
for (const low of [true, false]) {
  if (solo && !solo.some((k) => k !== 'pantalla' && k.startsWith('arriba') === !low)) continue;
  const { ctx, page, errors } = await open('mini', 'en=seminario&hora=11');
  await page.evaluate((b) => window.__gye.setView(b), low);
  await page.waitForTimeout(9000);
  await page.evaluate(HELPERS);
  const list = low ? [
    ['propio-derecha', 'propio', { a: 0.2, b: 2.2, film: 2, name: 'Desde el lado del pasajero' }],
    ['propio-puerta', 'propio', { a: 0, b: -2.6, view: 'frente', name: 'Desde el lado del conductor' }],
    ['kia-simple', 'm_chevrolet_spark', { a: -2.6, b: 0.4, detailed: false, name: 'Carro chico, sin el modelo detallado' }],
    ['tahoe', 'mis_tahoe', { a: 0, b: 2.6, name: 'La Tahoe de «Las Cafivas»' }],
    ['hilux', 'm_toyota_hilux', { a: 0, b: 2.4, name: 'Camioneta' }],
    ['bus', 'bus_urbano', { a: 3, b: -3, view: 'frente', name: 'Bus' }],
    ['camion', 'camion', { a: 2, b: -3, name: 'Camión' }],
    ['moto', 'moto_', { a: 0, b: 1.8, name: 'Moto' }],
    ['robado', 'm_chevrolet_aveo', { a: 0, b: -2.8, ai: true, off: false, name: 'Con otro manejando' }],
    ['tapado', 'propio', { a: 0, b: 2.4, wall: true, view: 'alto', name: 'Con otro carro pegado a la puerta del conductor' }],
  ] : [
    ['arriba-propio', 'propio', { a: 0.2, b: 2.6, view: 'alto', film: 2, name: 'Vista de arriba' }],
    ['arriba-taxi', 'taxi', { a: -2.8, b: 0.3, view: 'alto', name: 'Vista de arriba, taxi' }],
    ['arriba-bus', 'bus_urbano', { a: 3, b: 3, view: 'alto', name: 'Vista de arriba, bus' }],
    ['arriba-moto', 'moto_', { a: 0, b: -1.8, view: 'alto', name: 'Vista de arriba, moto' }],
  ];
  for (const [file, id, o] of list) {
    if (solo && !solo.includes(file)) continue;
    if (antes && !['propio-derecha', 'propio-puerta', 'arriba-propio', 'bus', 'moto'].includes(file)) continue;
    let r;
    try { r = await page.evaluate(([i, q]) => window.__H.seq(i, q), [id, o]); } catch (e) { check(file, false, String(e).slice(0, 600)); continue; }
    save(`hoja-${file}.jpg`, r.url);
    r.frames.forEach((u, i) => save(`cuadros/${file}-${String(i).padStart(3, '0')}.jpg`, u));
    if (!antes) {
      check(`${file}: queda manejando`, r.in, `${r.T.toFixed(2)} s, ${r.st}`);
      check(`${file}: por la puerta ${file === 'tapado' ? 'libre' : 'del conductor'}`, r.side === (file === 'tapado' ? 1 : -1), String(r.side));
      if (o.off !== false) check(`${file}: al bajar queda de pie y de su tamaño`, r.offR === 'ok' && r.off === (file === 'tapado' ? 1 : -1) && !r.board && Math.abs(r.scale - 1) < 0.02, JSON.stringify({ off: r.off, board: r.board, scale: r.scale }));
    }
  }
  check('sin errores en la consola', !errors.length, errors.slice(0, 4).join(' | ').slice(0, 800));
  await ctx.close();
}
// ---------- la pantalla del juego ----------
if (!antes && (!solo || solo.includes('pantalla'))) for (const size of ['pc', 'tel']) for (const low of [false, true]) {
  const tag = `${size}-${low ? 'baja' : 'arriba'}`;
  const { ctx, page, errors } = await open(size, 'en=seminario&hora=11');
  await page.evaluate((b) => window.__gye.setView(b), low);
  await page.waitForTimeout(9000);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { const g = window.__gye, H = window.__H, c = g.ownCar, p = g.player, [x, z] = H.at(c, -0.3, -2.3); for (const v of [...g.traffic.vehicles]) if (v !== c) g.traffic.removeVehicle(v); p.pos.x = x; p.pos.z = z; p.heading = c.heading; });
  await page.waitForTimeout(6000);
  // con el botón de verdad: E en la computadora, «Subir» en el teléfono
  if (size === 'pc') await page.keyboard.press('e'); else await page.evaluate(() => window.__gye.player.toggleCar());
  // se detiene el tiempo en cada momento para la foto
  for (const [n, bt] of [['abriendo', 0.45], ['entrando', 0.8], ['sentado', 1.15]]) {
    const ok = await page.evaluate(async (bt) => { const g = window.__gye, p = g.player; const up = p.constructor.prototype.update; const t0 = performance.now();
      p.update = up; while (performance.now() - t0 < 120000) { const e = p.entering; if (!e) { if (p.vehicle || performance.now() - t0 > 20000) return false; await new Promise((r) => requestAnimationFrame(r)); continue; } if (e.phase === 'board' && e.bt >= bt) { p.update = () => {}; return true; } await new Promise((r) => requestAnimationFrame(r)); } return false; }, bt);
    if (ok) { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/${tag}-${n}.png` }); }
  }
  await page.evaluate(() => { const p = window.__gye.player; delete p.update; });
  const inside = await page.waitForFunction(() => window.__gye.player.vehicle === window.__gye.ownCar, null, { timeout: 90000 }).then(() => true, () => false);
  check(`${tag}: sube con el botón y queda manejando`, inside);
  check(`${tag}: sin errores en la consola`, !errors.length, errors.slice(0, 3).join(' | ').slice(0, 600));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen.txt`, report.join('\n') + '\n');
await browser.close();
process.exit(fails ? 1 : 0);
