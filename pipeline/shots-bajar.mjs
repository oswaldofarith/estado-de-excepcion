// Tomar un carro, acelerar y bajarse, medido en segundos del JUEGO y no del reloj: aquí se dibuja muy lento y
// cada cuadro vale como mucho 0,05 s, así que contar segundos de reloj hace fallar cosas que en el juego andan bien.
// El juego se avanza cuadro por cuadro (1/60 s) con el mismo bucle de siempre (main.js) y teclas de verdad.
// Uso (con el juego en BASE): node pipeline/shots-bajar.mjs <carpeta> <pc|tel> [medir]
//  medir: solo anota las medidas (para ver cómo está otra versión); nada cuenta como falla.
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', tam = process.argv[3] || 'pc', medir = process.argv[4] === 'medir', tel = tam === 'tel';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1200, height: 750 } });
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const errores = [], res = [];
let fallas = 0;
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text() + ' ' + (m.location().url || '')); });
const check = (n, ok, extra = '') => { if (!ok && !medir) fallas++; const s = `${ok ? 'ok   ' : medir ? 'MAL  ' : 'FALLA'} [${tam}] ${n} ${extra}`; res.push(s); console.log(s); };
const nota = (n, v) => { const s = `medida [${tam}] ${n}: ${typeof v === 'string' ? v : JSON.stringify(v)}`; res.push(s); console.log(s); };

await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window), reloj = performance.now.bind(performance);
  let cola = [];
  window.__virt = false; window.__t = 0;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  performance.now = () => (window.__virt && window.__t ? window.__t : reloj()); // las puertas van con este reloj
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = reloj(); };
});
await page.goto(base + '?en=53,-565&hora=10', { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
if (tel) await page.tap('#play'); else await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo && window.__gye.manejo.R, null, { timeout: 90000 }).catch(() => nota('Rapier', 'no cargó'));
await page.waitForTimeout(3000);
await page.evaluate(() => window.__quieto());
await page.evaluate(() => {
  const g = window.__gye, P = g.player, T = g.traffic, V = g.ownCar.constructor, el = g.renderer.domElement;
  const R = g.look.render.bind(g.look);
  window.__ver = false; g.look.render = (x) => { if (window.__ver) R(x); };
  g.damage.off = true;
  T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {};
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const H = (window.__H = {});
  H.solo = (...q) => { for (const v of [...T.vehicles]) if (!q.includes(v)) T.removeVehicle(v); };
  const loc = (v, p) => { const c = Math.cos(v.heading), s = Math.sin(v.heading), dx = p.x - v.pos.x, dz = p.z - v.pos.z; return { x: dx * c + dz * s, z: dz * c - dx * s }; };
  // cuánto se mete un punto en la carrocería vista desde arriba (0 = afuera)
  const dentro = (v, p) => { const q = loc(v, p); return Math.max(0, Math.min(v.t.L / 2 - Math.abs(q.x), v.t.W / 2 - Math.abs(q.z))); };
  const ang = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  H.mira = () => { const e = g.camera.matrixWorld.elements; return Math.atan2(-e[10], -e[8]); };
  H.pon = async (tipo, { ia = false, vel = 0, h = Math.atan2(115, -29) } = {}) => {
    P.vehicle = null; P.entering = null; P.mesh.visible = true;
    const v = tipo === 'propio' ? g.ownCar : new V(g.world, Object.keys(g.CAR_TYPES).find((k) => k.startsWith(tipo)), 53, -565, h);
    if (!T.vehicles.includes(v)) T.addVehicle(v);
    H.solo(v);
    v.pos.x = 53; v.pos.z = -565; v.heading = h; v.vel.x = Math.cos(h) * vel; v.vel.z = Math.sin(h) * vel; v.el = null; v.elQ = null; v.lift = 0; v.driver = null; v.keep = true; v.sync();
    if (ia) { v.driver = 'ai'; v.pilot = (w, dt) => { w.drive(dt, w.speed < vel ? 0.5 : 0, 0, false); return true; }; v.ai = { edge: {}, stuck: 0 }; }
    return (H.v = v);
  };
  H.junto = (v, a, b) => { const c = Math.cos(v.heading), s = Math.sin(v.heading); P.pos.x = v.pos.x + a * c - b * s; P.pos.z = v.pos.z + a * s + b * c; P.heading = Math.atan2(v.pos.z - P.pos.z, v.pos.x - P.pos.x); P.speed = 0; P.gy = null; P.sync(); };
  // sentado manejando, sin la subida (para las medidas de la cámara y de la bajada)
  H.sube = (v) => { v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; P.pos.x = v.pos.x; P.pos.z = v.pos.z; };
  // avanza y anota; f devuelve true para parar
  H.corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; for (; i < n; i++) { window.__tick(); if (i % 40 === 39) await espera(3); if (f && f(i / 60)) break; } return i / 60; };
  H.adn = (v) => { const p = P.pos, h = P.mesh.userData.bones ? P.mesh.userData.bones[0].getWorldPosition(P.mesh.position.clone()) : null; return { d: dentro(v, p), h, l: loc(v, p) }; };
  // un cuadro de la pantalla, chico, para las tiras
  H.tira = [];
  H.cuadro = (t, cam) => {
    const w = innerWidth < 600 ? 260 : 400, h = innerWidth < 600 ? 400 : 250, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    let k = g.camera;
    if (cam) { const v = H.v, W = v.t.W, C = Math.cos(cam.h ?? v.heading), S = Math.sin(cam.h ?? v.heading), o = cam.o || v.pos; k = g.camera.clone(); k.near = 0.3; k.far = 400; k.fov = 40; k.aspect = el.width / el.height; k.updateProjectionMatrix();
      const at = (a, b) => [o.x + a * C - b * S, o.z + a * S + b * C], [px, pz] = at(cam.a, cam.b), [lx, lz] = at(cam.la, cam.lb); k.position.set(px, v.y + cam.y, pz); k.lookAt(lx, v.y + 0.8, lz); }
    g.renderer.render(g.scene, k);
    const cw = Math.min(el.width, el.height * w / h), ch = cw * h / w; x.drawImage(el, (el.width - cw) / 2, (el.height - ch) / 2, cw, ch, 0, 0, w, h);
    x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 0, w, 20); x.fillStyle = '#fff'; x.font = '14px sans-serif'; x.fillText(t, 5, 15); H.tira.push(c);
  };
  H.hoja = (cols) => { const T0 = H.tira; H.tira = []; if (!T0.length) return null; const w = T0[0].width, h = T0[0].height, s = document.createElement('canvas'); s.width = w * cols; s.height = h * Math.ceil(T0.length / cols); const x = s.getContext('2d'); T0.forEach((c, i) => x.drawImage(c, (i % cols) * w, Math.floor(i / cols) * h)); return s.toDataURL('image/jpeg', 0.85); };

  // tomar un carro con conductor que viene a vel m/s
  H.tomar = async (vel) => {
    for (const q of [...g.carjack.list]) g.carjack.remove(q); // el conductor del carro anterior
    const v = await H.pon('m_kia_rio', { ia: true, vel }); g.setView(false);
    H.junto(v, 0.3, -v.t.W / 2 - 1.3); await H.corre(0.1); H.junto(v, 0.3, -v.t.W / 2 - 1.3); P.nearestCar && (P.near = v);
    const r = { r: P.toggleCar(true), v0: +v.absSpeed.toFixed(1), estados: [], hondo: 0, rodó: 0, salto: 0 }, x0 = v.pos.x, z0 = v.pos.z, o0 = { x: v.pos.x, z: v.pos.z }, h0 = v.heading;
    let ult = '', q = null, prox = 0, my = v.mesh.position.y;
    r.T = await H.corre(12, (t) => {
      r.salto = Math.max(r.salto, Math.abs(v.mesh.position.y - my)); my = v.mesh.position.y;
      q = q || g.carjack.list[0];
      if (q) { const s = q.st + '/' + q.mood; if (s !== ult) { r.estados.push([+t.toFixed(2), s]); ult = s; }
        if (g.carjack.list.includes(q) && t > 0.55) r.hondo = Math.max(r.hondo, dentro(v, q.pos)); }
      if (t >= prox && t < 3.1) { H.cuadro(`${t.toFixed(1)} s`, { o: o0, h: h0, a: -4.5, b: -6, y: 3.4, la: 1, lb: -0.6 }); prox += 0.25; }
      if (r.subió === undefined && P.vehicle === v) r.subió = +t.toFixed(2);
      return P.vehicle === v && q && q.st !== 'exit' && t > 3.2;
    });
    r.rodó = +Math.hypot(v.pos.x - x0, v.pos.z - z0).toFixed(2); r.hondo = +r.hondo.toFixed(2); r.salto = +r.salto.toFixed(3); r.sale = q ? q.st : null; r.hoja = H.hoja(6);
    return r;
  };
  // baja del carro que rueda a vel m/s: cuánto se separa el carro del cuerpo mientras sale del asiento
  H.bajar = async (tipo, vel, baja, clave) => {
    g.setView(baja);
    const v = await H.pon(tipo, { vel: 0 }); H.sube(v); await H.corre(2.2);
    if (vel) { input(1); await H.corre(6, () => v.speed >= vel); input(0); }
    const r = { v0: +v.absSpeed.toFixed(2), salto: 0, camS: 0, hondo: 0, corre: 0 }, o0 = { x: v.pos.x, z: v.pos.z }, h0 = v.heading;
    const m = v.mesh, y0 = m.position.y, c = g.camera.position; let px = c.x, py = c.y, pz = c.z, pv = 0, mx = m.position.x, my = y0, mz = m.position.z, prox = 0, tb = null, xb = 0, zb = 0, hb = 0;
    r.r = P.toggleCar();
    const T1 = 3.2; let quieto = null;
    await H.corre(T1, (t) => {
      const cv = Math.hypot(c.x - px, c.y - py, c.z - pz) * 60; if (t > 0) r.camS = Math.max(r.camS, Math.abs(cv - pv)); pv = cv; px = c.x; py = c.y; pz = c.z;
      r.salto = Math.max(r.salto, Math.abs(m.position.y - my)); my = m.position.y;
      if (!P.vehicle && tb === null) { tb = t; xb = v.pos.x; zb = v.pos.z; }
      if (tb !== null) { const f = P.leaving; if (f) r.corre = Math.max(r.corre, Math.hypot(v.pos.x - (f.f0 || f.f).x, v.pos.z - (f.f0 || f.f).z)); }
      if (tb !== null && t > tb + 0.9) r.hondo = Math.max(r.hondo, dentro(v, P.pos));
      if (quieto === null && v.absSpeed < 0.1) quieto = +t.toFixed(2);
      if (t >= prox && prox < 2.9) { H.cuadro(`${t.toFixed(2)} s · ${(v.absSpeed * 3.6).toFixed(0)} km/h`, clave === 'juego' ? null : { o: o0, h: h0, a: -3.6, b: -5, y: 2.2, la: 1.3, lb: -0.6 }); prox += clave === 'juego' ? 0.25 : 0.2; }
    });
    r.bajó = tb === null ? null : +tb.toFixed(2); r.quieto = quieto; r.rodó = +Math.hypot(v.pos.x - o0.x, v.pos.z - o0.z).toFixed(2);
    for (const k of ['salto', 'camS', 'hondo', 'corre']) r[k] = +r[k].toFixed(3);
    r.fuera = !P.vehicle && P.mesh.visible && !P.leaving && !P.mesh.userData.board; r.dist = +Math.hypot(P.pos.x - v.pos.x, P.pos.z - v.pos.z).toFixed(2);
    r.hoja = H.hoja(clave === 'juego' ? 6 : 5); v.keep = false; return r;
  };
  // teclas del teclado, como las aprieta la persona
  const input = (H.input = (s) => dispatchEvent(new KeyboardEvent(s ? 'keydown' : 'keyup', { code: 'KeyW', bubbles: true })));
  // la cámara al acelerar, y al volver a pie
  H.camara = async () => {
    g.setView(false); const v = await H.pon('propio'); H.junto(v, 0, -2.6);
    await H.corre(3); const f = () => ({ fov: +g.camera.fov.toFixed(2), alto: +(g.camera.position.y - (P.vehicle ? v.y : 0)).toFixed(1), v: +v.absSpeed.toFixed(1) });
    const r = { pie: f() }; H.sube(v); await H.corre(4); r.quieto = f(); H.cuadro('quieto'); input(1); r.serie = [];
    let prox = 1; await H.corre(7, (t) => { if (t >= prox) { r.serie.push([prox, f()]); prox++; } }); r.rapido = f(); H.cuadro(`${(v.absSpeed * 3.6).toFixed(0)} km/h`); input(0);
    v.vel.x = v.vel.z = 0; r.hoja = H.hoja(2); return r;
  };
  // vista baja: manejar un rato, dar la vuelta y bajarse. ¿Hacia dónde queda mirando la cámara?
  H.vista = async (tipo, seg, giro) => {
    g.setView(true); const v = await H.pon(tipo); H.junto(v, 0, -v.t.W / 2 - 1); await H.corre(3);
    H.sube(v); await H.corre(seg); v.vel.x = v.vel.z = 0; v.heading += giro; if (g.manejo.v) g.manejo.soltar(); v.sync(); await H.corre(0.05); v.vel.x = v.vel.z = 0;
    const r = { r: P.toggleCar(), serie: [], gira: 0, tapa: 0 }; let prox = 0, a0 = null, n = 0;
    await H.corre(4, (t) => {
      const a = H.mira(), c = g.camera.position, s = g.lowView;
      if (a0 !== null && s > 0.5) r.gira = Math.max(r.gira, Math.abs(ang(a0, a)) * 60 * 57.3); a0 = a;
      if (s > 0.9) { // ¿la cámara está metida en el vehículo, o el vehículo queda entre ella y el pecho del personaje?
        n++; let tapa = false;
        for (let k = 0; k <= 40 && !tapa; k++) { const w = k / 40, q = { x: c.x + (P.pos.x - c.x) * w, z: c.z + (P.pos.z - c.z) * w }, y = c.y + (v.y + 1.3 - c.y) * w - v.y; tapa = dentro(v, q) > 0.12 && y < v.t.H * (v.t.H > 2 ? 1 : 0.75); }
        if (tapa) r.tapa++;
      }
      if (t >= prox) { r.serie.push([+t.toFixed(2), +s.toFixed(2), Math.round(ang(P.heading, a) * 57.3)]); H.cuadro(`${t.toFixed(1)} s`); prox += 0.4; }
    });
    r.gira = Math.round(r.gira); r.tapa = n ? +(r.tapa / n).toFixed(2) : 0; r.hoja = H.hoja(5); return r;
  };
});
const E = (f, a) => page.evaluate(f, a);
const guarda = (n, r) => { if (r && r.hoja) { fs.writeFileSync(`${out}/${tam}-${n}.jpg`, Buffer.from(r.hoja.split(',')[1], 'base64')); delete r.hoja; } nota(n, r); return r || {}; };
const intenta = async (n, f, a) => { try { return guarda(n, await E(f, a)); } catch (e) { check(`${n}: se pudo medir`, false, String(e).slice(0, 700)); return null; } };

const c = await intenta('camara', () => window.__H.camara());
if (c) {
  check('manejando quieto, la cámara está más alta que a pie', c.quieto.alto > c.pie.alto + 5, `${c.pie.alto}→${c.quieto.alto} m`);
  check('al ir rápido la cámara se aleja y abre el ángulo', c.rapido.v > 16 && c.rapido.fov > c.quieto.fov + 1.5 && c.rapido.alto > c.quieto.alto + 5, `fov ${c.quieto.fov}→${c.rapido.fov} · altura ${c.quieto.alto}→${c.rapido.alto} m · ${c.rapido.v} m/s`);
}
for (const vel of [0, 5]) {
  const r = await intenta(`tomar-${vel}`, (v) => window.__H.tomar(v), vel);
  if (!r) continue;
  check(`tomar un carro ${vel ? 'andando' : 'parado'}: queda manejando y el conductor se bajó`, r.subió !== undefined && r.sale && r.sale !== 'exit', `${r.subió} s · ${r.sale}`);
  check(`tomar un carro ${vel ? 'andando' : 'parado'}: el conductor no queda metido en el carro`, r.hondo < 0.25, `${r.hondo} m`);
  check(`tomar un carro ${vel ? 'andando' : 'parado'}: el carro no salta al subirse`, r.salto < 0.03, `${r.salto} m en un cuadro`);
}
for (const [tipo, vel] of [['propio', 0], ['propio', 3], ['propio', 5.5], ['bus_urbano', 5], ['moto_', 5]]) {
  const n = `bajar-${tipo.replace('_', '')}-${vel}`, r = await intenta(n, ([t, v]) => window.__H.bajar(t, v, false, 'lado'), [tipo, vel]);
  if (!r) continue;
  check(`${n}: queda de pie al lado`, r.r === 'ok' && r.fuera && r.hondo < 0.05, JSON.stringify(r));
  check(`${n}: el carro no se le va mientras sale del asiento`, r.corre < 0.15, `${r.corre} m`);
  check(`${n}: el carro no baja de golpe`, r.salto < 0.03, `${r.salto} m en un cuadro`);
}
for (const [baja, vel] of [[false, 5.5], [true, 5.5]]) await intenta(`bajar-juego-${baja ? 'baja' : 'arriba'}`, ([v, b]) => window.__H.bajar('propio', v, b, 'juego'), [vel, baja]);
for (const [tipo, seg, giro] of [['propio', 0.8, 2.6], ['propio', 4, 2.6], ['bus_urbano', 4, 0]]) {
  const n = `vista-${tipo}-${seg}`, r = await intenta(n, (a) => window.__H.vista(...a), [tipo, seg, giro]);
  if (!r) continue;
  check(`${n}: la cámara baja no queda mirándolo de frente`, Math.abs(r.serie.at(-1)[2]) < 120, `${r.serie.at(-1)[2]}°`);
  check(`${n}: el vehículo no tapa al personaje`, r.tapa < 0.1, `${Math.round(r.tapa * 100)} % del tiempo`);
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | ').slice(0, 900));
fs.writeFileSync(`${out}/${tam}-resumen.txt`, res.join('\n') + '\n');
await browser.close();
process.exit(fallas ? 1 : 0);
