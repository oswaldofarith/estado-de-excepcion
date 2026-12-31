// El VW Escarabajo (m_vw_escarabajo) en Chromium con el reloj del juego.
// Uso (con el juego en BASE): node pipeline/shots-escarabajo.mjs <carpeta> <parte> [tel] [hora]
//  fila    al lado del Haval H6 y el Sonata: de frente, de atrás, de cerca, con las puertas abiertas, con el timón girado y de lejos
//  calle   el juego solo: sale en el tráfico y se lo ve andando (PARTE = x,z del sitio)
//  maneja  tú en él, con las dos cámaras
//  abrir   a pie: adelante E abre el baúl y atrás la tapa del motor · colores  varios juntos, cada uno con sus aros
//  rend    cuánto cuesta dibujarlo, contra un Haval H6 y el Sonata · panel  su ficha en Admin, con sus colores
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', parte = 'fila', ...op] = process.argv.slice(2);
const tel = op.includes('tel'), hora = +(op.find((x) => /^[\d.]+$/.test(x)) || 10);
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const errores = [], res = { parte, op, pruebas: [], medidas: {} };
let fallas = 0;
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text() + ' ' + (m.location().url || '')); });
const r2 = (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x);
const check = (n, ok, extra = '') => { if (typeof extra !== 'string') extra = JSON.stringify(extra, r2); res.pruebas.push({ n, ok: !!ok, extra }); if (!ok) fallas++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${extra}`); };
const nota = (n, v) => { res.medidas[n] = v; console.log(`medida ${n}: ${JSON.stringify(v, r2)}`); };
const E = (f, a) => page.evaluate(f, a);

await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window), reloj = performance.now.bind(performance);
  let cola = [];
  window.__virt = false; window.__t = 0; window.__reloj = reloj;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  performance.now = () => (window.__virt && window.__t ? window.__t : reloj());
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = reloj(); };
});
const LUGAR = parte === 'calle' && process.env.PARTE ? process.env.PARTE : ['fila', 'panel', 'abrir', 'colores'].includes(parte) ? '-7195.6,-9707.4' : '53,-565';
const calidad = parte === 'rend' ? (tel ? '&calidad=baja' : '&calidad=alta') : '';
await page.goto(`${base}?en=${LUGAR}&hora=${hora}&lluvia=no${calidad}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
if (tel) await page.tap('#play'); else await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo ? window.__gye.manejo.R : true, null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(3500);
await page.evaluate(() => { const h = document.getElementById('keys'); if (h) h.style.display = 'none'; });
await E(() => window.__quieto());
await E(() => {
  const g = window.__gye, P = g.player, T = g.traffic, W = g.world, V = g.ownCar.constructor, C = g.camera, D = 180 / Math.PI;
  const R = g.look.render.bind(g.look);
  window.__ver = false; g.look.render = (x) => { if (window.__ver) R(x); };
  const rr = g.look.renderer, dib = rr.render.bind(rr); rr.render = (...a) => { if (window.__ver) dib(...a); }; // en los túneles se dibuja en dos pasadas: solo al tomar la foto
  g.daynight.update = () => g.daynight.apply();
  g.police.crime = () => {}; g.police.bust = () => {}; g.damage.off = true;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const H = (window.__H = { p: { t: 0, s: 0, b: false } });
  // el que maneja en la prueba va dentro de player.update, por el mismo camino que las teclas y el joystick
  const up = P.update.bind(P);
  P.update = (dt) => {
    const v = P.vehicle;
    if (!v || !H.p) return up(dt);
    const tenia = Object.hasOwn(v, 'drive'), d = v.drive;
    v.drive = (h) => { const q = H.p.piloto ? H.p.piloto(v, h) : H.p; d.call(v, h, q.t, q.s, q.b); };
    const mio = v.drive;
    try { up(dt); } finally { if (v.drive === mio) { if (tenia) v.drive = d; else delete v.drive; } }
  };
  const ang = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  H.ang = ang;
  H.mira = () => { const e = C.matrixWorld.elements; return Math.atan2(-e[10], -e[8]); };
  H.corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; for (; i < n; i++) { window.__tick(); if (i % 30 === 29) await espera(4); if (f && f(P.vehicle, i / 60)) break; } return i / 60; };
  H.tipo = (k) => { const K = Object.keys(g.CAR_TYPES); return K.includes(k) ? k : K.find((q) => q.startsWith(k)); };
  H.pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.sync(); };
  H.nuevo = (k, x, z, h) => { if (k === 'propio') { H.pon(g.ownCar, x, z, h); return g.ownCar; } const v = new V(W, H.tipo(k), x, z, h); T.addVehicle(v); return v; };
  H.sube = (v) => { if (P.vehicle && P.vehicle !== v) { P.vehicle.driver = null; P.vehicle.vel.x = P.vehicle.vel.z = 0; } v.driver = 'player'; v.keep = true; v.fuel = 1; P.vehicle = v; P.mesh.visible = false; P.pos.x = v.pos.x; P.pos.z = v.pos.z; };
  H.solo = () => { T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; for (const v of [...T.vehicles]) if (v !== P.vehicle && v !== g.ownCar) T.removeVehicle(v); };
  H.trazo = (pts) => { const Q = []; for (let k = 0; k < pts.length - 1; k++) { const [a, b] = pts[k], [c, d] = pts[k + 1], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 3)); for (let q = 0; q < n; q++) Q.push([a + ((c - a) * q) / n, b + ((d - b) * q) / n]); } Q.push(pts[pts.length - 1]); return { P: Q, i: 0, d: 1e9 }; };
  // apunta a un punto de la ruta más adelante; si se traba, retrocede
  H.piloto = (vmax = 16) => {
    let last = P.vehicle.heading, quieto = 0, atras = 0;
    H.p.piloto = (v, dt) => {
      const r = H.r, sp = v.speed; if (!r) return { t: 0, s: 0, b: true };
      let i = r.i, d = 1e9; for (let j = r.i; j < Math.min(r.P.length, r.i + 40); j++) { const e = Math.hypot(r.P[j][0] - v.pos.x, r.P[j][1] - v.pos.z); if (e < d) { d = e; i = j; } }
      r.i = i; let j = i, a = 0; const lej = 7 + v.absSpeed * 0.75; while (j < r.P.length - 1 && a < lej) { a += 3; j++; }
      let k = j; a = 0; while (k < r.P.length - 1 && a < 14 + sp * (vmax > 20 ? 1.8 : 0.9)) { a += 3; k++; }
      const an = (x) => Math.atan2(r.P[x][1] - v.pos.z, r.P[x][0] - v.pos.x);
      const diff = ang(v.heading, an(j)), curva = Math.abs(ang(an(j), an(k))), yaw = ang(last, v.heading) / Math.max(dt, 1e-3); last = v.heading;
      r.d = Math.hypot(r.P[r.P.length - 1][0] - v.pos.x, r.P[r.P.length - 1][1] - v.pos.z);
      if (v.damage > 0.5) { if (v.fire && typeof v.fire === 'object') { g.damage.burning.delete(v); v.fire = null; } v.burnt = false; g.damage.repair(v); v.willBurn = false; }
      if (atras > 0) { atras -= dt; return { t: -0.9, s: -Math.sign(diff) * 0.8, b: false }; }
      quieto = Math.abs(sp) < 0.5 ? quieto + dt : 0; if (quieto > 2.5) { quieto = 0; atras = 1.6; }
      const m = Math.min(v.t.max * 0.92, curva > 0.7 || Math.abs(diff) > 0.7 ? 6 : curva > 0.35 ? 9 : curva > 0.15 ? Math.min(vmax, 18) : vmax);
      let s = Math.max(-1, Math.min(1, diff * 2.4 - yaw * 0.22)); if (sp < 0) s = -s;
      return { t: sp > m + 2 ? -0.5 : sp > m ? 0.1 : 1, s, b: false };
    };
  };
  // de cerca, desde (a, b, h) en metros de la moto: adelante, a su derecha y hacia arriba
  H.hoja = (v, camaras, w = 620, h = 520, titulo = '') => {
    window.__ver = true;
    const c = document.createElement('canvas'), el = g.renderer.domElement, cols = camaras.length; c.width = w * cols; c.height = h; const cx = c.getContext('2d');
    const co = Math.cos(v.heading), si = Math.sin(v.heading), y = v.mesh.position.y;
    camaras.forEach(([a, b, alto, mira = 0.85, fov = 30], i) => {
      const cam = C.clone(); cam.aspect = el.width / el.height; const cw = Math.min(el.width, (el.height * w) / h), ch = (cw * h) / w;
      cam.fov = 2 * D * Math.atan(Math.tan(fov / 2 / D) * (el.height / ch)); cam.near = 0.1; cam.updateProjectionMatrix();
      cam.position.set(v.pos.x + a * co - b * si, y + alto, v.pos.z + a * si + b * co); cam.lookAt(v.pos.x, y + mira, v.pos.z); cam.updateMatrixWorld(true);
      g.renderer.setRenderTarget(null); g.renderer.render(g.scene, cam);
      cx.drawImage(el, (el.width - cw) / 2, (el.height - ch) / 2, cw, ch, i * w, 0, w, h);
    });
    if (titulo) { cx.fillStyle = 'rgba(0,0,0,.65)'; cx.fillRect(0, 0, 330, 34); cx.fillStyle = '#fff'; cx.font = '21px sans-serif'; cx.fillText(titulo, 10, 24); }
    window.__ver = false; return c.toDataURL('image/jpeg', 0.88);
  };
  H.listo = async () => { for (let k = 0; k < 60 && (k < 12 || g.world.pending); k++) { await H.corre(0.25); await espera(50); } };
});
const guarda = (n, url) => fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
const foto = async (n) => { await E(() => { window.__ver = true; window.__tick(); window.__tick(); }); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 86, timeout: 120000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0])); await E(() => { window.__ver = false; }); };
const pre = `${tel ? 'tel' : 'pc'}-${parte}${hora >= 19 ? '-noche' : ''}${process.env.PARTE ? '-' + process.env.PARTE.replace(',', '_') : ''}`;
const ID = 'm_vw_escarabajo';
await E(() => {
  const g = window.__gye, H = window.__H, P = g.player, espera = (ms) => new Promise((r) => setTimeout(r, ms));
  H.sinPatrullas = () => { g.police.spawnPatrol = () => null; for (const c of [...g.police.cars]) if (!c.keep) g.police.dropCar(c); };
});
const X = -7195.6, Z = -9707.4;
await E(() => {
  const g = window.__gye, H = window.__H, K = g.CAR_TYPES;
  // uno de estos colores: un tipo aparte con esa pintura, como los estacionados; en la moto, el color que lleva puesto
  H.pinta = (id, color, x, z, h) => {
    const t = 'prueba_' + id + color.slice(1); K[t] ||= { ...K[id], paint: color }; const v = H.nuevo(t, x, z, h); v.keep = true; v.driver = null; return v;
  };
  H.cerca = (v) => { const b = v.mesh.userData.body, u = b.userData; return u.nivel !== undefined ? u.nivel === 0 && !!u.dir : u.level === 0 && !!b.material.map; };
  H.puestos = async (vs, n = 150) => { for (let k = 0; k < n; k++) { await H.corre(0.1); if (vs.every(H.cerca) && vs.every((v) => v.driver !== 'gente' || v.mesh.userData.body.userData.partes)) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  H.tris = (v) => { let n = 0; v.mesh.traverse((m) => { if (m.isMesh && m.visible) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return Math.round(n); };
});
if (parte === 'fila') {
  const r = await E(async ([ID, X, Z, tel]) => {
    const g = window.__gye, H = window.__H, P = g.player, h = 1.44, co = Math.cos(h), si = Math.sin(h), S = {}, o = {}; g.setView(true); H.solo(); await H.listo(); H.sinPatrullas();
    for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) { v.keep = false; g.traffic.removeVehicle(v); } for (const c of [...g.police.cars]) g.police.dropCar(c);
    const en = (k) => [X - si * 3.4 * k, Z + co * 3.4 * k]; P.pos.x = X - co * 8; P.pos.z = Z - si * 8;
    const a = H.pinta(ID, '#86b4c9', ...en(0), h); const V = [a, H.pinta('m_haval_h6', '#e9eae6', ...en(1), h), H.pinta('m_hyundai_sonata', '#b9bec3', ...en(-1), h)];
    o.listas = await H.puestos(V); await H.corre(1); o.pintura = a.mesh.userData.body.userData.key; o.tris = V.map(H.tris); o.luces = !!(a.lights || a.glowR);
    const base = { pos: { x: X, z: Z }, heading: h, mesh: { position: { y: a.mesh.position.y } } }, w = tel ? 390 : 1280, F = [11.5, -7, 3.4, 0.7, 40];
    S.frente = H.hoja(base, [F], w, w * 0.5625); S.atras = H.hoja(base, [[-11.5, -7, 3.8, 0.7, 40]], w, w * 0.5625);
    for (const v of V.slice(1)) H.pon(v, X + 4000, Z, h); await H.corre(0.4);
    S.una = H.hoja(a, [[6.4, -4.4, 2.1, 1.0, 34], [-6.4, 4.4, 2.9, 1.0, 34]], w / 2, w * 0.4); S.lado = H.hoja(a, [[0.01, -11, 1.3, 1.0, 31], [11, 0.01, 1.2, 1.0, 16]], w / 2, w * 0.35);
    P.pos.x -= si * 9; P.pos.z += co * 9; await H.corre(0.2); S.lamina = H.hoja(a, [[7.4, -5.6, 1.7, 0.75, 27], [-7.4, 5.6, 1.9, 0.75, 27], [11, 0.01, 0.9, 0.75, 13], [-11, 0.01, 0.9, 0.75, 13]], 640, 500);
    // el timón: las de adelante giran
    H.sube(a); Object.assign(H.p, { t: 0, s: 1, b: true }); await H.corre(0.8); S.timon = H.hoja(a, [[6.2, -4.2, 1.5, 0.9, 34]], w, w * 0.5625); o.ruedas = (a.mesh.userData.body.userData.wheels || []).map((q) => { q.updateWorldMatrix(true, false); const e = q.matrixWorld.elements; return +H.ang(h, Math.atan2(e[2], e[0])).toFixed(2); }); H.p.s = 0; P.vehicle = null; a.driver = null; P.mesh.visible = true;
    for (let i = 0; i < 20; i++) { for (const k of [1, -1]) g.swingDoor(a, k, 900); await H.corre(0.1); } S.puertas = H.hoja(a, [[4.6, -5.4, 2.0, 1.0, 36], [0.2, 6.6, 1.9, 1.0, 36]], w / 2, w * 0.4); o.abre = Object.keys(a.mesh.userData.body.userData.doors || {}).length;
    V.slice(1).forEach((v, i) => H.pon(v, ...en(i ? -1 : 1), h)); P.pos.x = X - co * 60; P.pos.z = Z - si * 60; await H.corre(1.5); o.lejos = [a.mesh.userData.body.userData.level, !!a.mesh.userData.body.material.map, H.tris(a)]; S.lejos = H.hoja(base, [F], w, w * 0.5625);
    return { o, S };
  }, [ID, X, Z, tel]);
  for (const [n, u] of Object.entries(r.S)) guarda(`${pre}-${n}`, u);
  const o = r.o;
  check('sale con su modelo y del color de la lámina', o.listas && !o.luces && /86b4c9/.test(o.pintura), o);
  check('liviano como los demás', o.tris[0] < Math.max(o.tris[1], o.tris[2]) * 1.35 + 1500, o.tris);
  check('abren las dos puertas, el baúl y el motor', o.abre >= 5, o);
  check('de lejos, el liviano con su mismo dibujo', o.lejos[0] !== 0 && o.lejos[1] && o.lejos[2] < 7000, o.lejos);
} else if (parte === 'abrir') {
  const r = await E(async ([ID, X, Z, tel]) => {
    const g = window.__gye, H = window.__H, P = g.player, h = 1.44, co = Math.cos(h), si = Math.sin(h), S = {}, o = {}, w = tel ? 390 : 640;
    g.setView(true); H.solo(); await H.listo(); H.sinPatrullas(); for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) { v.keep = false; g.traffic.removeVehicle(v); }
    const a = (window.__m = H.pinta(ID, '#86b4c9', X, Z, h)); await H.puestos([a]);
    for (const [n, lx, cam] of [['baul', 1, [[3.4, -1.7, 2.3, 0.8, 34], [4.6, 0.01, 2.2, 0.8, 26]]], ['motor', -1, [[-3.4, 1.7, 1.7, 0.7, 34], [-4.4, 0.01, 1.3, 0.7, 26]]]]) {
      const d = (a.t.L / 2 + 0.7) * lx; P.pos.x = X + co * d; P.pos.z = Z + si * d; await H.corre(0.6);
      const q = (o[n] = { cerca: P.nearPanel, aviso: document.getElementById('hint').textContent }); q.hizo = P.toggleCar(); await H.corre(2.5); q.otro = document.getElementById('hint').textContent; q.subio = !!(P.vehicle || P.entering);
      const m = a.mesh.userData.body.userData.doors[lx > 0 ? 'hood' : 'gate']; q.giro = m.rotation[m.userData.axis] / m.userData.open; P.pos.x += si * 5; P.pos.z -= co * 5; await H.corre(0.1); S[n] = H.hoja(a, cam, w, w * 0.8);
      if (lx > 0) { window.__ver = true; await H.corre(0.05); window.__ver = false; }
    }
    return { o, S };
  }, [ID, X, Z, tel]);
  for (const [n, u] of Object.entries(r.S)) guarda(`${pre}-${n}`, u);
  await foto(`${pre}-juego`);
  check('adelante se abre el baúl', r.o.baul.cerca === 'hood' && /baúl/.test(r.o.baul.aviso) && /[Cc]errar/.test(r.o.baul.otro) && r.o.baul.hizo === 'open' && !r.o.baul.subio && r.o.baul.giro > 0.97, r.o.baul);
  check('atrás se abre el motor', r.o.motor.cerca === 'gate' && /motor/.test(r.o.motor.aviso) && /[Cc]errar/.test(r.o.motor.otro) && r.o.motor.hizo === 'open' && !r.o.motor.subio && r.o.motor.giro > 0.97, r.o.motor);
} else if (parte === 'colores') {
  const u = await E(async ([ID, X, Z, tel]) => {
    const g = window.__gye, H = window.__H, P = g.player, h = 1.44, co = Math.cos(h), si = Math.sin(h), w = tel ? 390 : 1280;
    g.setView(true); H.solo(); await H.listo(); H.sinPatrullas(); for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) { v.keep = false; g.traffic.removeVehicle(v); }
    const L = ['#e8dfc8', '#a3282a', '#5f8f86', '#d9a52a'], V = L.map((c, i) => H.pinta(ID, c, X - si * 2.5 * (i - 1.5), Z + co * 2.5 * (i - 1.5), h)); P.pos.x = X - co * 9; P.pos.z = Z - si * 9; await H.puestos(V);
    const aro = V.map((v) => { const b = v.mesh.userData.body, c = (m) => [...m.geometry.attributes.color.array.slice(0, 3)].map((x) => +x.toFixed(2)).join(); return c(b) === c(b.userData.wheels[0]); });
    return { aro, u: H.hoja({ pos: { x: X, z: Z }, heading: h, mesh: V[0].mesh }, [[8.6, -6.2, 2.6, 0.6, 42]], w, w * 0.5625) };
  }, [ID, X, Z, tel]);
  guarda(pre, u.u); check('cada uno con sus aros del color de la carrocería', u.aro.every(Boolean), u.aro);
} else if (parte === 'calle') { // el juego solo, con su tráfico de siempre
  const r = await E(async ([ID, tel]) => {
    const g = window.__gye, H = window.__H, P = g.player, T = g.traffic, S = { n: 0, vistas: 0, parqueadas: 0 }, [x, z] = [P.pos.x, P.pos.z]; P.vehicle = null; P.mesh.visible = true; g.setView(false); await H.listo();
    const ya = new Set(), va = new Map();
    for (let k = 0; k < (tel ? 240 : 180) * 4; k++) {
      await H.corre(1 / 4); P.pos.x = x; P.pos.z = z; P.health = 100; g.police.level = 0;
      for (const v of T.vehicles) { if (v.driver !== 'ai') continue; if (!ya.has(v)) { ya.add(v); S.n++; if (v.type === ID) S.vistas++; } if (v.type === ID) { const a = va.get(v) || { d: 0, max: 0, x: v.pos.x, z: v.pos.z }; a.d += Math.hypot(v.pos.x - a.x, v.pos.z - a.z); a.x = v.pos.x; a.z = v.pos.z; a.max = Math.max(a.max, v.absSpeed); va.set(v, a); } }
      if (k > 180 && [...va].some(([v, a]) => a.d > 25 && T.vehicles.includes(v))) break;
    }
    S.anda = [...va.values()].map((a) => [a.d, a.max]); return S;
  }, [ID, tel]);
  nota('el tráfico', r);
  for (const [vista, baja] of [['arriba', false], ['detras', true]]) {
    const u = await E(async ([t, baja]) => {
      const g = window.__gye, H = window.__H, P = g.player, T = g.traffic, saca = () => { for (let k = 0; k < 1500; k++) { const n = T.vehicles.length; T.spawnCar(P.pos.x, P.pos.z); const v = T.vehicles[T.vehicles.length - 1]; if (T.vehicles.length > n) { if (v.type === t) return v; T.removeVehicle(v); } } return null; }, L = T.vehicles.filter((v) => v.driver === 'ai' && v.type === t).sort((a, b) => b.absSpeed - a.absSpeed), v = window.__sigue && T.vehicles.includes(window.__sigue) ? window.__sigue : L[0] || saca(); if (!v) return null; window.__sigue = v; g.setView(baja);
      const pega = () => { const h = v.heading; P.pos.x = v.pos.x - Math.cos(h) * 8 - Math.sin(h) * 3.4; P.pos.z = v.pos.z - Math.sin(h) * 8 + Math.cos(h) * 3.4; P.heading = h; P.health = 100; }; pega(); await H.listo(); const era = v.driver;
      for (let k = 0; k < 40; k++) { await H.corre(0.1, () => { pega(); }); if (H.cerca(v)) break; await new Promise((r) => setTimeout(r, 100)); } v.keep = true; let max = 0; await H.corre(12, () => { pega(); max = Math.max(max, v.absSpeed); return v.absSpeed > 5; });
      return { r: { era, max, cerca: H.cerca(v), abollada: !!v.mesh.userData.body.userData.dentGeo, key: v.mesh.userData.body.userData.key }, u: H.hoja(v, [[6.4, -4.4, 2.1, 1.0, 34], [-6.4, 4.4, 2.9, 1.0, 34]], 620, 520) };
    }, [ID, baja]);
    if (!u) { check('sale solo en el tráfico', false, vista); break; }
    if (!baja) { guarda(`${pre}-cerca`, u.u); check('sale en el tráfico con su modelo, su conductor y andando', (u.r.cerca || u.r.abollada) && u.r.era === 'ai' && u.r.max > 3, u.r); } await foto(`${pre}-${vista}`);
  }
} else if (parte === 'maneja') {
  const H0 = Math.atan2(-450 + 565, 24 - 53);
  const ok = await E(async ([t, h]) => { const g = window.__gye, H = window.__H; H.sinPatrullas(); const v = (window.__m = H.pinta(t, '#86b4c9', 53, -565, h)); H.sube(v); H.solo(); for (const p of [...(g.traffic.peds || [])]) if (Math.hypot(p.pos.x - 53, p.pos.z + 565) < 60) p.pos.x += 400; H.p = { t: 0, s: 0, b: true }; await H.listo(); return H.puestos([v]); }, [ID, H0]);
  check('con su modelo', ok);
  for (const [vista, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async ([baja, h]) => {
      const g = window.__gye, H = window.__H, v = window.__m, ang = () => (v.mesh.userData.body.userData.wheels || []).map((q) => { let s = ''; q.traverse((m) => { s += m.rotation.x.toFixed(3) + m.rotation.y.toFixed(3) + m.rotation.z.toFixed(3); }); return s; }).join();
      g.setView(baja); H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(2.5); const a = ang(); Object.assign(H.p, { t: 1, b: false }); await H.corre(1.1); const b = ang(); await H.corre(1.1); return { vel: v.speed, y: v.mesh.position.y, mia: g.player.vehicle === v, ruedas: (v.mesh.userData.body.userData.wheels || []).length, giran: a !== b, nombre: g.modelLabel ? g.modelLabel(v) : '' };
    }, [baja, H0]);
    check(`${vista}: se maneja y giran las ruedas`, r.mia && r.vel > 6 && r.ruedas === 4 && r.giran, r); await foto(`${pre}-${vista}`);
  }
} else if (parte === 'rend') {
  for (const [n, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async ([baja, ID]) => {
      const g = window.__gye, H = window.__H, P = g.player, h = 1.8, x = 53, z = -565, R = {}, i = g.renderer.info, gl = g.renderer.getContext(), px = new Uint8Array(4), med = (l) => l.sort((a, b) => a - b)[l.length >> 1], co = Math.cos(h), si = Math.sin(h);
      H.sinPatrullas(); H.pon(g.ownCar, x, z, h); H.sube(g.ownCar); g.setView(baja); Object.assign(H.p, { t: 0, s: 0, b: true }); if (!window.__V) H.solo();
      if (!window.__V) { window.__V = { 'un Haval H6': H.pinta('m_haval_h6', '#d9dad6', x + 5, z, h), 'el Sonata': H.pinta('m_hyundai_sonata', '#b9bec3', x + 5, z, h), 'el Escarabajo': H.pinta(ID, '#86b4c9', x + 5, z, h) }; for (const v of Object.values(window.__V)) v.driver = 'gente'; await H.listo(); window.__puestos = await H.puestos(Object.values(window.__V)); }
      const V = window.__V, lejos = (v) => H.pon(v, x + 4000, z, h), mide = async (nom) => {
        const q = (R[nom] ||= { T: [], calls: 0, tris: 0 }); await H.corre(0.8); i.autoReset = false;
        for (let k = 0; k < 14; k++) { window.__ver = false; window.__tick(); window.__ver = true; i.reset(); const t = window.__reloj(); window.__tick(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (k > 1) q.T.push(window.__reloj() - t); q.calls = Math.max(q.calls, i.render.calls); q.tris = Math.max(q.tris, i.render.triangles); }
        window.__ver = false; i.autoReset = true;
      };
      Object.values(V).forEach(lejos);
      for (let vez = 0; vez < 2; vez++) { await mide('nada'); for (const [nom, v] of Object.entries(V)) { H.pon(v, x + co * 7 + si * 3, z + si * 7 - co * 3, h); await H.puestos([v], 60); await mide(nom); lejos(v); } }
      return Object.fromEntries(Object.entries(R).map(([k, q]) => [k, { calls: q.calls, tris: q.tris, ms: Math.round(med(q.T)) }]));
    }, [baja, ID]);
    for (const [k, q] of Object.entries(r)) nota(`${n}, ${k}`, q);
    const de = (k) => r[k].tris - r.nada.tris, techo = Math.max(de('un Haval H6'), 1) * 1.25 + 1500; check(`${n}: se mide con cada uno a la vista`, Object.keys(r).every((k) => k === 'nada' || de(k) > 2000));
    check(`${n}: no cuesta más que los demás`, de('el Escarabajo') < Math.max(techo, de('el Sonata') * 1.25) && r['el Escarabajo'].calls - r.nada.calls < 34, { haval: de('un Haval H6'), sonata: de('el Sonata'), escarabajo: de('el Escarabajo') });
  }
} else if (parte === 'panel') {
  await E(async () => { window.__virt = false; window.__ver = true; });
  const r = await E(async (ID) => {
    const g = window.__gye, espera = (ms) => new Promise((r) => setTimeout(r, ms)); g.admin.open(); await espera(1500); const n = g.admin.items.filter((q) => q.type === ID).length, it = g.admin.items.find((q) => q.type === ID); if (!it) return { n }; g.admin.show(it, true); await espera(9000);
    const m = g.admin.model, b = m && (m.children[0].userData.body || m.children[0]); return { n, cur: g.admin.cur && g.admin.cur.name, sub: it.sub, grupo: it.group, dibujo: !!(b && b.material.map), pintura: g.admin.view.paint, chips: document.querySelectorAll('#admin [data-paint]').length, calle: g.admin.sampleColors(ID, 200), sale: g.admin.sample(4000, 0, 0).count[ID] || 0 };
  }, ID);
  check('sale una vez, con su modelo y entre los hechos con Tripo', r.n === 1 && r.dibujo && /Tripo/.test(r.grupo), r);
  check('sale a la calle en sus colores de fábrica', r.calle.length > 3 && r.sale > 20, r);
  await page.waitForTimeout(1000); await page.screenshot({ path: `${out}/${pre}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
  const c = await E(async (ID) => {
    const g = window.__gye, espera = (ms) => new Promise((r) => setTimeout(r, ms)); g.admin.addColor('#e8e4d8'); await espera(4000); const m = g.admin.model, b = m.children[0].userData.body || m.children[0], a = b.geometry.attributes.color.array, o = { calle: g.admin.sampleColors(ID, 300).sort(), blanco: Math.max(...a.slice(0, 3000)) }; return o;
  }, ID);
  check('con otro color en el panel, se pinta y también sale en ese', c.calle.includes('#e8e4d8') && c.blanco > 0.5, c);
  await page.screenshot({ path: `${out}/${pre}-claro.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
res.fallas = fallas;
fs.writeFileSync(`${out}/${pre}.json`, JSON.stringify(res, r2, 1));
await browser.close();
console.log(fallas ? `=== ${fallas} fallas` : '=== todo bien');
process.exit(fallas ? 1 : 0);
