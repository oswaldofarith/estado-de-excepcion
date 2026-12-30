// La vista detrás del vehículo (V manejando), probada en Chromium con el reloj del juego (1/60 s por cuadro).
// Uso (con el juego en BASE): node pipeline/shots-vistacarro.mjs <carpeta> <parte> [tel] [hora] [antes]
//  tipos    cada clase de vehículo: qué tanto tapa, la reversa, subirse y bajarse
//  centro   rutas por el centro con tráfico · rapida  la Perimetral a fondo: qué aparece delante de la cámara y a qué distancia
//  puentes  por encima y por debajo de los pasos elevados · tuneles  los cinco túneles
//  joystick el joystick del celular · rend  cuánto dibuja, contra la vista de arriba y la de a pie
//  video-…  cuadros para un video (centro, rapida, puente, noche)
//  bocas    las dos bocas de cada túnel, entrando y saliendo, con el bus y con el carro (también n0…n4)
//  atras    la mirada hacia atrás (X) con cada clase de vehículo y un carro detrás · mandos  sus teclas y su botón
//  video-atras  cuadros para un video de esa mirada
//  atras, como opción de centro, rapida, puentes y tuneles: lo mismo, pero mirando siempre hacia atrás
//  tactil: una computadora que el juego trata como celular (1536×714, con pantalla táctil, ratón y teclas)
//  n0…n4: con «tuneles», solo ese (el de San Eduardo es largo)
//  antes: sin el cuidado de lo que nace delante de la cámara, para comparar
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', parte = 'tipos', ...op] = process.argv.slice(2);
const tel = op.includes('tel'), antes = op.includes('antes'), hora = +(op.find((x) => /^[\d.]+$/.test(x)) || 10);
const viendo = op.includes('atras'), tactil = op.includes('tactil');
const cual = op.find((x) => /^n\d$/.test(x)) ? +op.find((x) => /^n\d$/.test(x)).slice(1) : null; // n0…n4: solo ese túnel
const video = parte.startsWith('video-') ? parte.slice(6) : null;
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : tactil ? { viewport: { width: 1536, height: 714 }, hasTouch: true } : { viewport: video ? { width: 960, height: 540 } : { width: 1280, height: 720 } });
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
const LUGAR = { rapida: '-7195.6,-9707.4', 'video-rapida': '-7195.6,-9707.4' }[parte] || '53,-565';
const calidad = parte === 'rend' ? (tel ? '&calidad=baja' : '&calidad=alta') : '';
await page.goto(`${base}?en=${LUGAR}&hora=${hora}&lluvia=no${calidad}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
if (tel) await page.tap('#play'); else await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo ? window.__gye.manejo.R : true, null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(3500);
await page.evaluate(() => { const h = document.getElementById('keys'); if (h) h.style.display = 'none'; });
await E(() => window.__quieto());
await E(([antes, viendo]) => {
  const g = window.__gye, P = g.player, T = g.traffic, W = g.world, V = g.ownCar.constructor, C = g.camera, D = 180 / Math.PI;
  const R = g.look.render.bind(g.look);
  window.__ver = false; g.look.render = (x) => { if (window.__ver) R(x); };
  const rr = g.look.renderer, dib = rr.render.bind(rr); rr.render = (...a) => { if (window.__ver) dib(...a); }; // en los túneles se dibuja en dos pasadas: solo al tomar la foto
  g.daynight.update = () => g.daynight.apply();
  g.police.crime = () => {}; g.damage.off = true;
  if (antes) { delete T.nace; delete T.spawnCar; delete T.spawnPed; const u = W.update.bind(W); W.update = (x, z) => u(x, z); }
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
  H.corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; for (; i < n; i++) { if (viendo && P.vehicle && P.vistaCarro && !P.mirandoAtras) H.tecla('keydown'); window.__tick(); if (i % 30 === 29) await espera(4); if (f && f(P.vehicle, i / 60)) break; } return i / 60; };
  H.tecla = (t, code = 'KeyX') => dispatchEvent(new KeyboardEvent(t, { code }));
  H.tipo = (k) => { const K = Object.keys(g.CAR_TYPES); return K.includes(k) ? k : K.find((q) => q.startsWith(k)); };
  H.pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.sync(); };
  // un paso que empieza arriba, unido a otro: el carro se pone sobre la losa y no debajo
  H.arriba = (v, p) => { const el = g.elevated, q = el.project(p, v.pos.x, v.pos.z); v.el = p; v.elQ = q; v.y = el.yAt(p, q.s, v.pos.x, v.pos.z); v.lift = p.prof(q.s); v.sync(); };
  H.nuevo = (k, x, z, h) => { if (k === 'propio') { H.pon(g.ownCar, x, z, h); return g.ownCar; } const v = new V(W, H.tipo(k), x, z, h); T.addVehicle(v); return v; };
  H.sube = (v) => { if (P.vehicle && P.vehicle !== v) { P.vehicle.driver = null; P.vehicle.vel.x = P.vehicle.vel.z = 0; } v.driver = 'player'; v.keep = true; v.fuel = 1; P.vehicle = v; P.mesh.visible = false; P.pos.x = v.pos.x; P.pos.z = v.pos.z; };
  H.solo = () => { T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; for (const v of [...T.vehicles]) if (v !== P.vehicle && v !== g.ownCar) T.removeVehicle(v); };
  H.trazo = (pts) => { const Q = []; for (let k = 0; k < pts.length - 1; k++) { const [a, b] = pts[k], [c, d] = pts[k + 1], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 3)); for (let q = 0; q < n; q++) Q.push([a + ((c - a) * q) / n, b + ((d - b) * q) / n]); } Q.push(pts[pts.length - 1]); return { P: Q, i: 0, d: 1e9 }; };
  H.ruta = async (x, z) => { const v = P.vehicle; await g.hud.ruta.load(); const net = g.hud.ruta.net, r = net.route(v.pos.x, v.pos.z, x, z, 'car') || net.route(v.pos.x, v.pos.z, x, z, 'any'); if (!r) return null; const q = []; for (let k = 0; k < r.pts.length; k += 2) q.push([r.pts[k], r.pts[k + 1]]); return (H.r = H.trazo(q)); };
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
  // ---- lo que se vigila en cada cuadro ----
  const caja = (dx, dz, h, hl, hw) => { const c = Math.cos(h), s = Math.sin(h); return Math.abs(dx * c + dz * s) < hl && Math.abs(dz * c - dx * s) < hw; };
  H.seVe = (x, z, y = 1.2) => { // a qué distancia se ve ese punto (0: no se ve)
    const cx = C.position.x, cz = C.position.z, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), co = Math.cos(ang(H.mira(), Math.atan2(dz, dx)));
    const half = Math.atan(Math.tan((C.fov * Math.PI) / 360) * C.aspect);
    if (co < Math.cos(half)) return 0;
    for (let k = 3; k < d - 5; k += 2) { const a = cx + (dx * k) / d, b = cz + (dz * k) / d; if (W.blocked(a, b) && !W.inWater(a, b)) return 0; }
    return d;
  };
  let todas = null; // columnas de los pasos elevados, como en elevated.js
  const cols = (x, z) => {
    if (!todas) { todas = []; const el = g.elevated; for (const p of el.paths) { if (p.kind !== 'o') continue;
      if (p.col) { for (const [sc, k, a, b] of p.col) { const q = el.punto(p, sc), y = el.yAt(p, sc, q.x, q.z) - 1; for (const [o, w] of k === 1 ? [[a, 1.3], [b, 1.3]] : [[a, b]]) todas.push({ x: q.x - q.tz * o, z: q.z + q.tx * o, y, h: Math.atan2(q.tz, q.tx), hw: w / 2 }); } continue; }
      let last = -99; for (const q of el.samples(p, p.sA, p.sB, 3)) { const h = el.yAt(p, q.s, q.x, q.z); if (h - g.suelo.heightAt(q.x, q.z) > 3 && q.s - last > 16) { last = q.s; todas.push({ x: q.x, z: q.z, y: h - 1, h: Math.atan2(q.tz, q.tx), hw: p.w * 0.275 }); } } } }
    return todas.filter((q) => Math.abs(q.x - x) < 8 && Math.abs(q.z - z) < 8);
  };
  H.vigila = () => {
    const m = { n: 0, edificio: 0, losa: 0, vehiculo: 0, suelo: 0, tapa: 0, columna: 0, salto: 0, giro: 0, vmax: 0, dmin: 99, carros: [], gente: [], trozos: [], fueC: [], fueG: [], atras: 0, ej: [] };
    const V0 = new Set(T.vehicles), G0 = new Set(T.peds), K0 = new Set([...W.chunks].filter(([, c]) => c.state === 'built').map(([k]) => k));
    let px = null, py, pz, pm;
    m.paso = (v) => {
      if (!v) return; m.n++;
      const c = C.position, el = g.elevated, apunta = (q) => { m[q]++; if (m.ej.length < 12 && (m[q] % 30) === 1) m.ej.push([q, Math.round(c.x), +c.y.toFixed(1), Math.round(c.z), Math.round(v.pos.x), Math.round(v.pos.z), +v.lift.toFixed(1)]); };
      m.vmax = Math.max(m.vmax, v.absSpeed); if (P.mirandoAtras) m.atras++;
      // lo que se quitó estando a la vista
      for (const [S, L, q] of [[V0, T.vehicles, m.fueC], [G0, T.peds, m.fueG]]) if (S.size) { const A = new Set(L); for (const o of S) if (!A.has(o)) { S.delete(o); const d = H.seVe(o.pos.x, o.pos.z); if (d) q.push([Math.round(d), o.type || 'gente']); } }
      const cerca = el.near(c.x, c.z); let sobre = false;
      if (cerca) for (const [p, idx] of cerca) { const q = el.project(p, c.x, c.z, idx); if (!q || q.s < p.sA || q.s > p.sB || Math.abs(q.lat) > p.w / 2 + 0.6) continue; const y = el.yAt(p, q.s, c.x, c.z); if (p.kind === 'o' && c.y > y - 1.15 && c.y < y + 0.12) apunta('losa'); sobre = sobre || (p.kind === 'o' ? c.y > y : p === v.el); }
      if (!sobre && Math.abs(v.lift) < 1 && W.blocked(c.x, c.z) && !W.inWater(c.x, c.z)) apunta('edificio');
      if (!(v.el && v.el.kind === 't') && !sobre && c.y < g.suelo.heightAt(c.x, c.z) + 0.3) apunta('suelo');
      for (const o of T.vehicles) if (o !== v && Math.hypot(o.pos.x - c.x, o.pos.z - c.z) < 12 && c.y < o.y + o.t.H && c.y > o.y && caja(c.x - o.pos.x, c.z - o.pos.z, o.heading, o.t.L / 2, o.t.W / 2)) { apunta('vehiculo'); break; }
      if (caja(c.x - v.pos.x, c.z - v.pos.z, v.heading, v.t.L / 2 + 0.2, v.t.W / 2 + 0.2) && c.y < v.y + v.t.H) apunta('vehiculo');
      if (Math.abs(v.lift) < 1.2 && cols(c.x, c.z).some((q) => c.y < q.y && caja(c.x - q.x, c.z - q.z, q.h, 0.8, q.hw))) apunta('columna');
      m.dmin = Math.min(m.dmin, Math.hypot(c.x - v.pos.x, c.z - v.pos.z));
      if (px !== null) { m.salto = Math.max(m.salto, Math.hypot(c.x - px - v.vel.x / 60, c.y - py, c.z - pz - v.vel.z / 60)); m.giro = Math.max(m.giro, Math.abs(ang(pm, H.mira())) * D * 60); }
      px = c.x; py = c.y; pz = c.z; pm = H.mira();
      for (const o of T.vehicles) if (!V0.has(o)) { V0.add(o); const d = H.seVe(o.pos.x, o.pos.z); m.nCarros = (m.nCarros || 0) + 1; if (d) m.carros.push([Math.round(d), o.type]); }
      for (const o of T.peds) if (!G0.has(o)) { G0.add(o); const d = H.seVe(o.pos.x, o.pos.z); m.nGente = (m.nGente || 0) + 1; if (d) m.gente.push(Math.round(d)); }
      for (const [k, ch] of W.chunks) if (ch.state === 'built' && !K0.has(k)) { K0.add(k); let d = 1e9; for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const q = Math.hypot((ch.i + a / 4) * W.C - c.x, (ch.j + b / 4) * W.C - c.z), an = ang(H.mira(), Math.atan2((ch.j + b / 4) * W.C - c.z, (ch.i + a / 4) * W.C - c.x)); if (Math.abs(an) < 0.8) d = Math.min(d, q); } if (d < 1e9) m.trozos.push(Math.round(d)); }
    };
    m.fin = () => { const o = { ...m }; delete o.paso; delete o.fin; const s = (l) => l.sort((a, b) => a - b); o.carros = m.carros.sort((a, b) => a[0] - b[0]).slice(0, 14).map((q) => q.join(' ')); o.vistosC = m.carros.length; o.cerca100 = m.carros.filter((q) => q[0] < 100).length; o.vistosG = m.gente.length; o.gente = s(m.gente).slice(0, 14); o.trozos = s(m.trozos).slice(0, 14); o.vmax = m.vmax * 3.6; return o; };
    return m;
  };
  // cuánto de la pantalla ocupa el vehículo que se maneja
  H.ocupa = () => { const v = P.vehicle, w = C.position.clone(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const c = Math.cos(v.heading), s = Math.sin(v.heading); for (const a of [-1, 1]) for (const b of [-1, 1]) for (const h of [0, v.t.H]) { w.set(v.pos.x + (a * v.t.L * c) / 2 - (b * v.t.W * s) / 2, v.y + h, v.pos.z + (a * v.t.L * s) / 2 + (b * v.t.W * c) / 2).project(C); x0 = Math.min(x0, w.x); x1 = Math.max(x1, w.x); y0 = Math.min(y0, w.y); y1 = Math.max(y1, w.y); } return { ancho: (x1 - x0) / 2, alto: (y1 - y0) / 2, abajo: (y0 + 1) / 2, arriba: (y1 + 1) / 2 }; };
}, [antes, viendo]);
const foto = async (n) => { await E(() => { window.__ver = true; window.__tick(); window.__tick(); }); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 86, timeout: 120000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0])); await E(() => { window.__ver = false; }); };
// dónde se va el tiempo de cada cuadro: anda hasta que se pone lento y saca el perfil de la CPU
const perfil = async (n) => {
  const cdp = await ctx.newCDPSession(page); await cdp.send('Profiler.enable');
  let hecho = false; const L = [], t0 = Date.now();
  while (Date.now() - t0 < 200000 && L.length < 60) {
    const lento = L.length && L[L.length - 1][0] > 40;
    if (lento && !hecho) await cdp.send('Profiler.start');
    const q = await E(async (lento) => { const g = window.__gye, H = window.__H, v = g.player.vehicle, r = window.__reloj, a = r(); let k = 0; await H.corre(lento ? 1 : 4, () => { k++; return !g.player.vehicle || H.r.d < 8; }); return [+((r() - a) / k).toFixed(1), k, v ? [Math.round(v.pos.x), Math.round(v.pos.z), +v.lift.toFixed(1), +v.speed.toFixed(1), +v.damage.toFixed(2)] : null, g.traffic.vehicles.length, g.traffic.peds.length, +H.r.d.toFixed(0), g.lowView]; }, lento);
    if (lento && !hecho) {
      hecho = true; const { profile: P } = await cdp.send('Profiler.stop'), dt = {}, self = {};
      P.samples.forEach((id, k) => { dt[id] = (dt[id] || 0) + (P.timeDeltas[k] || 0); });
      const N = new Map(P.nodes.map((x) => [x.id, x])), total = {};
      const suma = (id, en) => { const x = N.get(id), k = `${x.callFrame.functionName || '?'}:${x.callFrame.lineNumber}:${x.callFrame.columnNumber}`, nuevo = !en.has(k); let t = dt[id] || 0; self[k] = (self[k] || 0) + t; if (nuevo) en.add(k); for (const c of x.children || []) t += suma(c, en); if (nuevo) { en.delete(k); total[k] = (total[k] || 0) + t; } return t; };
      suma(P.nodes[0].id, new Set());
      const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 28).map(([k, t]) => `${k} ${(t / 1000).toFixed(0)}ms`);
      console.log('PROPIO', JSON.stringify(top(self))); console.log('TOTAL', JSON.stringify(top(total)));
      await foto(`${n}-lento`);
    }
    L.push(q); console.log(JSON.stringify(q)); if (q[5] < 8) break;
  }
  res.medidas[n] = L;
};
const H0 = Math.atan2(-450 + 565, 24 - 53);
const pre = `${tel ? 'tel' : 'pc'}-${parte}${hora >= 19 ? '-noche' : ''}${antes ? '-antes' : ''}${viendo ? '-atras' : ''}${tactil ? '-tactil' : ''}`;
const limpio = (n, m) => check(`${n}: la cámara no se mete en nada`, m.edificio + m.losa + m.vehiculo + m.suelo + m.columna <= m.n * 0.004, m);

if (parte === 'tipos') {
  const tipos = ['propio', 'sedan', 'taxi', 'moto_', 'mototaxi', 'bus_urbano', 'metro', 'rig_p0', 'camion_p0', 'ambulancia', 'basura', 'mixer_0', 'pol_', 'mis_tahoe'];
  for (const k of tipos) {
    const r = await E(async ([k, h]) => {
      const g = window.__gye, H = window.__H, P = g.player;
      if (k !== 'propio' && !H.tipo(k)) return { falta: true, hay: Object.keys(g.CAR_TYPES).filter((q) => /tahoe|deepal|moto/i.test(q)).slice(0, 12) };
      const v = H.nuevo(k, 53, -565, h); H.sube(v); H.solo(); g.setView(true); H.p.piloto = null; Object.assign(H.p, { t: 0, s: 0, b: false });
      await H.corre(2.5);
      const o = { id: v.type, L: v.t.L, H: v.t.H, vista: g.lowView, quieto: H.ocupa(), d: Math.hypot(g.camera.position.x - v.pos.x, g.camera.position.z - v.pos.z), y: g.camera.position.y - v.y, mira: H.ang(v.heading, H.mira()) };
      H.p.t = 1; await H.corre(5, (v) => v.speed > 10); o.v = v.speed * 3.6; return o;
    }, [k, H0]);
    if (r.falta) { nota(`${k} no está`, r.hay); continue; }
    await foto(`${pre}-${k.replace(/_$/, '')}`);
    const f = await E(async () => {
      const g = window.__gye, H = window.__H, P = g.player, v = P.vehicle, o = {};
      const m = H.vigila(); H.p.s = 0.8; await H.corre(1.2, m.paso); H.p.s = 0; o.derrape = H.ang(v.heading, H.mira()); await H.corre(1, m.paso);
      H.p.t = -1; o.frena = await H.corre(8, (q) => { m.paso(q); return q.speed < -2; }); o.volteaTras = await H.corre(5, (q) => { m.paso(q); return Math.abs(H.ang(q.heading + Math.PI, H.mira())) < 0.4; }); o.atras = H.ang(v.heading, H.mira()); o.m = m.fin(); return o;
    });
    if (['propio', 'bus_urbano', 'rig_p0', 'moto_'].includes(k)) await foto(`${pre}-${k.replace(/_$/, '')}-reversa`);
    const b = await E(async () => {
      const g = window.__gye, H = window.__H, P = g.player, v = P.vehicle, o = {};
      H.p.t = 1; o.vuelve = await H.corre(6, (q) => q.speed > 1 && Math.abs(H.ang(q.heading, H.mira())) < 0.3); H.p.t = 0; H.p.b = true; await H.corre(1.5); H.p.b = false; v.vel.x = v.vel.z = 0;
      const c = g.camera.position; let px, py, pz, pm, ant = 0; const mide = (q) => { if (px !== undefined) { const d = Math.hypot(c.x - px, c.y - py, c.z - pz); o[q] = Math.max(o[q] || 0, Math.abs(d - ant)); o[q + 'G'] = Math.max(o[q + 'G'] || 0, Math.abs(H.ang(pm, H.mira())) * 57.3); ant = d; } px = c.x; py = c.y; pz = c.z; pm = H.mira(); };
      mide('baja'); P.toggleCar(true); await H.corre(3.5, () => mide('baja')); o.bajó = !P.vehicle; o.camina = P.camYaw != null; P.near = v; P.toggleCar(true); o.sube_s = await H.corre(9, () => { mide(P.vehicle ? 'sube' : 'aPie'); return !!P.vehicle; }); await H.corre(2, () => mide('sube')); o.subió = P.vehicle === v; o.fin = H.ang(v.heading, H.mira());
      if (!P.vehicle) H.sube(v); return o;
    });
    nota(k, { ...r, ...f, ...b });
    check(`${k}: se ve entero y deja ver la calle`, r.vista > 0.95 && r.quieto.abajo > 0 && r.quieto.arriba < 0.8 && r.quieto.ancho < (tel ? 0.95 : 0.6) && Math.abs(r.mira) < 0.05, r.quieto);
    check(`${k}: en reversa mira atrás y después vuelve`, Math.abs(f.atras) > 2.6 && f.volteaTras < 2.2 && b.vuelve < 5, { tras: f.volteaTras, atras: f.atras, vuelve: b.vuelve });
    check(`${k}: se baja y se sube sin cortes`, b.bajó && b.subió && b.baja < 0.6 && b.sube < 0.6 && b.bajaG < 9 && b.subeG < 9, b);
    limpio(k, f.m);
    await E(() => { const g = window.__gye, v = g.player.vehicle; if (v && v !== g.ownCar) { window.__H.sube(g.ownCar); g.traffic.removeVehicle(v); } });
  }
} else if (parte === 'atras') {
  // un carro va siempre 10 m detrás de la cola: con X se lo tiene que ver, vaya uno en moto o en tráiler
  for (const k of ['propio', 'sedan', 'moto_', 'mototaxi', 'bus_urbano', 'metro', 'rig_p0', 'camion_p0', 'basura', 'pol_']) {
    const n = k.replace(/_$/, '');
    const a = await E(async ([k, h]) => {
      const g = window.__gye, H = window.__H, T = g.traffic, C = g.camera;
      if (k !== 'propio') H.pon(g.ownCar, -400, -900, 0); const v = H.nuevo(k, 53, -565, h); H.sube(v); H.solo(); g.setView(true); H.p.piloto = null; Object.assign(H.p, { t: 0, s: 0, b: false });
      const f = H.nuevo('sedan', 53 - Math.cos(h) * 60, -565 - Math.sin(h) * 60, h); f.driver = 'prueba'; H.f = f;
      const cola = v.rear ? Math.max(v.t.L / 2, Math.hypot(v.rear.x - v.pos.x, v.rear.z - v.pos.z) + Math.max(...(v.t.rearCircles || [2]).map(Math.abs)) + v.t.W / 2) : v.t.L / 2;
      H.sigue = () => { const d = cola + 10 + f.t.L / 2; H.pon(f, v.pos.x - Math.cos(v.heading) * d, v.pos.z - Math.sin(v.heading) * d, v.heading); };
      // qué parte del frente del que sigue se ve: dentro del cuadro y sin el vehículo propio en medio
      const cajas = [[v.pos, () => v.heading, v.t.L / 2]]; if (v.rear && Number.isFinite(v.rear.x)) cajas.push([v.rear, () => v.rear.h ?? v.heading, cola - Math.hypot(v.rear.x - v.pos.x, v.rear.z - v.pos.z)]);
      H.seLoVe = () => { let ok = 0, n = 0; const p = C.position.clone(), c = Math.cos(f.heading), s = Math.sin(f.heading); for (const w of [-0.6, -0.3, 0, 0.3, 0.6]) for (const [y, m] of [[0.5, 0], [0.8, 0], [1, 1.2], [1.4, 1.8]]) { n++; const k = f.t.L / 2 - m, x = f.pos.x + c * k - s * w, z = f.pos.z + s * k + c * w, Y = f.y + y; p.set(x, Y, z).project(C); if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue; let libre = true; for (let q = 0.02; q < 1 && libre; q += 0.02) { const a = C.position.x + (x - C.position.x) * q, b = C.position.z + (z - C.position.z) * q, h = C.position.y + (Y - C.position.y) * q; if (h < v.y + v.t.H) for (const [o, r, l] of cajas) { const e = Math.cos(r()), u = Math.sin(r()), dx = a - o.x, dz = b - o.z; if (Math.abs(dx * e + dz * u) < l && Math.abs(dz * e - dx * u) < v.t.W / 2) libre = false; } } if (libre) ok++; } return ok / n; };
      await H.corre(2.5, H.sigue); H.p.t = 1; await H.corre(5, (v) => { H.sigue(); return v.speed > 10; });
      return { id: v.type, L: v.t.L, H: v.t.H, cola, v: v.speed * 3.6, mira: H.ang(v.heading, H.mira()) };
    }, [k, H0]);
    if (n === 'propio') await foto(`${pre}-${n}-1-antes`);
    const lado = () => E(() => { const g = window.__gye, H = window.__H, v = g.player.vehicle, c = g.camera.position; return { mira: H.ang(v.heading + Math.PI, H.mira()), delante: (c.x - v.pos.x) * Math.cos(v.heading) + (c.z - v.pos.z) * Math.sin(v.heading), alto: c.y - v.y, seVe: H.seLoVe(), ocupa: H.ocupa(), on: g.player.mirandoAtras }; });
    await page.keyboard.down('x');
    await E(() => { window.__tick(); window.__H.sigue(); }); const b = await lado();
    const m = await E(async () => { const H = window.__H, m = H.vigila(); await H.corre(0.7, (v) => { H.sigue(); m.paso(v); }); const o = m.fin(); return { n: o.n, edificio: o.edificio, losa: o.losa, vehiculo: o.vehiculo, suelo: o.suelo, columna: o.columna, salto: o.salto, giro: o.giro, ej: o.ej }; });
    await foto(`${pre}-${n}-2-atras`); await E(() => window.__H.sigue()); const c = await lado();
    await page.keyboard.up('x');
    const d = await E(() => { const g = window.__gye, H = window.__H, v = g.player.vehicle, c = g.camera.position; window.__tick(); return { mira: H.ang(v.heading, H.mira()), dif: Math.hypot(c.x - g.vistaCarro.pos.x, c.y - g.vistaCarro.pos.y, c.z - g.vistaCarro.pos.z), on: g.player.mirandoAtras }; });
    if (n === 'propio') await foto(`${pre}-${n}-3-despues`);
    nota(n, { ...a, b, c, d, m });
    check(`${n}: con X la cámara pasa adelante mirando atrás`, Math.abs(b.mira) < 0.05 && b.delante > 1 && b.on, { mira: b.mira, delante: b.delante });
    check(`${n}: se ve al que viene detrás`, b.seVe >= 0.4 && c.seVe >= 0.4, { al: b.seVe, despues: c.seVe, alto: c.alto });
    check(`${n}: el vehículo no tapa la calle`, c.ocupa.arriba < 0.72 && c.ocupa.ancho < (tel ? 0.95 : 0.6), c.ocupa);
    check(`${n}: llega ya acomodada, sin saltos`, m.salto < 0.35 && m.giro < 60, { salto: m.salto, giro: m.giro });
    check(`${n}: al soltar vuelve a la de adelante de una`, Math.abs(d.mira) < 0.15 && d.dif < 0.05 && !d.on, d);
    limpio(n, m);
    await E(() => { const g = window.__gye, H = window.__H, v = g.player.vehicle; g.traffic.removeVehicle(H.f); if (v !== g.ownCar) { H.sube(g.ownCar); g.traffic.removeVehicle(v); } });
  }
  // el tráfico quita los carros trabados que quedaron atrás: mirando atrás, no a la vista
  const t = await E(async (h) => {
    const g = window.__gye, H = window.__H, T = g.traffic, v = g.ownCar; H.pon(v, 53, -565, h); H.sube(v); H.solo(); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(1.5);
    let c = null, d = 64; for (; d < 110 && !c; d += 3) { const x = v.pos.x - Math.cos(h) * d, z = v.pos.z - Math.sin(h) * d; if (!g.world.blocked(x, z, 1.5)) c = H.nuevo('sedan', x, z, h); }
    H.tecla('keydown'); await H.corre(0.3); const ve = H.seVe(c.pos.x, c.pos.z); c.driver = 'ai'; c.ai = { stuck: 20 }; c.pilot = () => true;
    await H.corre(2.5); const sigue = T.vehicles.includes(c); H.tecla('keyup'); await H.corre(0.5); return { ve, sigue, luego: T.vehicles.includes(c), d };
  }, H0);
  check('un carro trabado no se borra mientras se lo mira, y después sí', t.ve > 0 && t.sigue && !t.luego, t);
} else if (parte === 'mandos') {
  const pie = async (s) => E((s) => window.__H.corre(s), s);
  const est = () => E(() => { const g = window.__gye, H = window.__H, P = g.player, v = P.vehicle, r = document.getElementById('btn-atras').getBoundingClientRect(); return { on: P.mirandoAtras, gas: v && v.wantThrottle, v: v && v.speed * 3.6, touch: g.input.touchMode, stick: g.input.stickActive, golpes: g.fight.stats.swings, boton: r.width > 0, atras: v ? Math.abs(H.ang(v.heading, H.mira())) > 2.6 : null }; });
  const listo = (vista = true, v0 = 0) => E(async ([h, vista, v0]) => { const g = window.__gye, H = window.__H, v = g.ownCar; H.p = null; H.pon(v, 53, -565, h); H.sube(v); H.solo(); g.damage.repair(v); g.setView(vista); await H.corre(2.6); H.pon(v, 53, -565, h); v.vel.x = Math.cos(h) * v0; v.vel.z = Math.sin(h) * v0; window.__tick(); }, [H0, vista, v0]);
  const K = page.keyboard;
  await listo();
  await K.down('x'); await pie(0.05); await K.up('x'); await pie(0.7); const t1 = await est(); await pie(0.9); const t2 = await est();
  check('un toque corto deja ver un momento y vuelve solo', t1.on && t1.atras && !t2.on && !t2.atras, [t1, t2]);
  await K.down('x'); await pie(3); const s1 = await est(); await K.up('x'); await pie(0.02); const s2 = await est();
  check('apretada se queda; al soltar vuelve', s1.on && s1.atras && !s2.on && !s2.atras, [s1, s2]);
  // el timón y el gas no cambian mirando atrás
  const vuelta = async (x) => { await listo(true, 8); if (x) await K.down('x'); await K.down('w'); await pie(0.6); await K.down('d'); await pie(0.8); const m = await est(); await K.up('d'); await pie(0.4); const r = await E(() => { const v = window.__gye.player.vehicle; return [v.pos.x, v.pos.z, v.heading, v.speed]; }); await K.up('w'); if (x) await K.up('x'); await pie(0.05); return { r, on: m.on }; };
  const g1 = await vuelta(false), g2 = await vuelta(true);
  check('W y D hacen lo mismo mirando atrás', !g1.on && g2.on && Math.hypot(g1.r[0] - g2.r[0], g1.r[1] - g2.r[1]) < 0.6 && Math.abs(g1.r[2] - g2.r[2]) < 0.05 && Math.abs(g1.r[2] - H0) > 0.1, [g1, g2]);
  await listo(); await K.down('x'); await pie(0.4); await K.press('v'); await pie(0.1); const v1 = await est(); await K.up('x'); await pie(2.5);
  check('con V se pasa a la vista de arriba y deja de mirar atrás', !v1.on, v1);
  await listo(false); await K.down('x'); await pie(0.5); const a1 = await est(); await K.up('x'); check('en la vista de arriba, X no hace nada', !a1.on && !a1.boton && a1.golpes === s1.golpes, a1);
  await listo(); await K.down('x'); await pie(0.5); await E(() => dispatchEvent(new Event('blur'))); await pie(0.05); const b1 = await est(); await K.up('x'); check('si la ventana pierde el foco, vuelve', !b1.on, b1);
  await K.down('x'); await pie(0.5); await K.down('m'); await K.up('m'); await page.waitForTimeout(400); await K.down('Escape'); await K.up('Escape'); await K.up('x'); await page.waitForTimeout(400); await pie(0.1); const m1 = await est(); check('al volver del mapa ya no mira atrás', !m1.on, m1);
  await listo(); await K.down('x'); await pie(1); await K.press('e'); await pie(0.1); await pie(2.5); const e1 = await est(); await K.up('x');
  const e2 = await E(() => !window.__gye.player.vehicle); check('al bajarse se acaba, y no queda una patada pendiente', e2 && !e1.on && !e1.boton && e1.golpes === s1.golpes, e1);
  await K.press('x'); await pie(0.6); const p1 = await est(); check('a pie, X sigue siendo la patada', p1.golpes > e1.golpes, p1);
  if (!tel) { // arrastrar con el ratón mira alrededor también hacia atrás, y no mueve la de adelante
    await listo(); await K.down('x'); await pie(0.3); await page.mouse.move(1000, 300); await page.mouse.down(); await page.mouse.move(1120, 300, { steps: 4 }); await pie(0.1); const q = await E(() => { const g = window.__gye; return [g.vistaAtras.gx, g.vistaCarro.gx]; }); await page.mouse.up(); await K.up('x'); await pie(0.1);
    check('arrastrar gira la vista de atrás y no la de adelante', Math.abs(q[0]) > 0.3 && Math.abs(q[1]) < 0.01, q);
  }
  const centro = (id) => page.evaluate((id) => { const b = document.getElementById(id).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, id);
  if (tactil) {
    // W apretada y clic en el botón con el ratón: sigue acelerando
    await listo(true, 6); await K.down('w'); await pie(0.4); const [bx, by] = await centro('btn-atras'); await page.mouse.move(bx, by); await page.mouse.down(); await pie(0.8); const q = await est(); await foto(`${pre}-boton`); await page.mouse.up(); await pie(0.05); const z = await est(); await K.up('w');
    check('con el ratón en el botón mira atrás y W sigue acelerando', q.on && q.atras && q.gas > 0.9 && !z.on && z.gas > 0.9, [q, z]);
    // el joystick con el ratón y la X: sigue acelerando
    await listo(true, 6); await page.mouse.move(120, 560); await page.mouse.down(); await page.mouse.move(120, 505, { steps: 3 }); await pie(0.4); await K.down('x'); await pie(0.8); const j = await est(); await K.up('x'); await pie(0.05); const j2 = await est(); await page.mouse.up(); await pie(0.05);
    check('con el joystick y la X mira atrás y sigue acelerando', j.on && j.stick && j.gas > 0.5 && !j2.on && j2.gas > 0.5, [j, j2]);
  }
  if (tel) {
    const cdp = await ctx.newCDPSession(page), dedos = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await listo(true, 6); const [bx, by] = await centro('btn-atras'), J = { x: 90, y: 645, id: 1 }, B = { x: bx, y: by, id: 2 };
    await dedos('touchStart', [{ ...J, y: 700 }]); await dedos('touchMove', [J]); await page.waitForTimeout(60); await pie(0.4); const a = await est();
    await dedos('touchStart', [J, B]); await page.waitForTimeout(60); await pie(0.8); const b = await est(); await foto(`${pre}-dos-dedos`);
    await dedos('touchMove', [{ ...J, x: 130, y: 660 }, B]); await page.waitForTimeout(60); const h0 = await E(() => window.__gye.player.vehicle.heading); await pie(0.6); const giro = await E((h) => window.__H.ang(h, window.__gye.player.vehicle.heading), h0);
    await dedos('touchEnd', [B]); await page.waitForTimeout(60); await pie(0.05); const c = await est(); await dedos('touchEnd', []); await page.waitForTimeout(60);
    check('con un dedo en el joystick y otro en el botón mira atrás y sigue andando', a.gas > 0.5 && b.on && b.atras && b.gas > 0.5 && b.stick && !c.on, [a, b, c]);
    check('mirando atrás, el joystick a la derecha gira a la derecha', giro > 0.08, { giro });
  }
  if (tel || tactil) { // el botón no tapa nada, con la sirena puesta y en varias pantallas
    await listo(); await pie(5);
    for (const [w, h] of tel ? [[390, 844], [360, 740], [320, 568], [844, 390], [740, 360], [667, 375]] : [[1536, 714], [1280, 720], [1920, 960]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(250); await pie(0.3);
      const r = await page.evaluate(() => {
        const S = document.getElementById('btn-siren'), esc = S && S.classList.contains('hidden'); if (esc) S.classList.remove('hidden');
        const R = (e) => e.getBoundingClientRect(), b = R(document.getElementById('btn-atras')), o = [];
        for (const e of document.querySelectorAll('.tbtn, #corner button, #minimap, #dash, #street, #attrib, #toast.show, #hint.show, #stick-base')) { if (e.id === 'btn-atras') continue; const q = R(e); if (q.width && q.left < b.right && q.right > b.left && q.top < b.bottom && q.bottom > b.top) o.push(e.id); }
        const t = document.getElementById('btn-atras'), x = { x: b.x, y: b.y, w: b.width, dentro: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, choca: o, texto: t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1, arriba: document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === t };
        if (esc) S.classList.add('hidden'); return x;
      });
      check(`el botón cabe en ${w}×${h} y no tapa a otro`, r.w > 40 && r.dentro && !r.choca.length && r.texto && r.arriba, r);
      await foto(`${pre}-${w}x${h}`);
    }
  }
} else if (parte === 'centro' || parte === 'rapida') {
  const metas = parte === 'centro' ? [[640, -760], [330, -1500], [-620, -900]] : [[-4000, 0]];
  await E(([h, rap]) => { const g = window.__gye, H = window.__H; const v = g.ownCar; H.pon(v, g.player.pos.x, g.player.pos.z, h); H.sube(v); g.setView(true); }, [H0, parte === 'rapida']);
  for (const [i, m] of metas.entries()) {
    const n = parte === 'rapida' ? 4 : 2;
    const ok = await E(async ([m, rap]) => { const g = window.__gye, H = window.__H, v = g.player.vehicle; const r = await H.ruta(m[0], m[1]); if (!r) return false; if (rap) { const h = Math.atan2(r.P[3][1] - r.P[1][1], r.P[3][0] - r.P[1][0]); H.pon(v, r.P[1][0], r.P[1][1], h); } H.piloto(rap ? 38 : 14); await H.corre(3); H.m = H.vigila(); return true; }, [m, parte === 'rapida']);
    if (!ok) { check(`ruta ${i + 1}`, false); continue; }
    for (let k = 0; k < n; k++) { await E(async (s) => { const H = window.__H; await H.corre(s, (v) => { H.m.paso(v); return !v || H.r.d < 14; }); }, parte === 'rapida' ? 20 : 25); await foto(`${pre}-${i + 1}-${k + 1}`); }
    const f = await E(() => ({ ...window.__H.m.fin(), resta: Math.round(window.__H.r.d), avance: window.__H.r.i * 3 }));
    nota(`${parte} ${i + 1}`, f); limpio(`${parte} ${i + 1}`, f);
    if (viendo) { check(`${parte} ${i + 1}: mira atrás todo el camino`, f.atras > f.n * 0.97, { atras: f.atras, n: f.n }); check(`${parte} ${i + 1}: ningún carro desaparece a la vista`, !f.fueC.some((q) => q[0] < 200), f.fueC); check(`${parte} ${i + 1}: nadie desaparece a menos de 60 m`, !f.fueG.some((q) => q[0] < 60), f.fueG); }
    if (!antes) check(`${parte} ${i + 1}: ningún carro sale de la nada a menos de 100 m`, f.cerca100 === 0, `${f.cerca100} de ${f.nCarros || 0}`);
  }
} else if (parte === 'puentes' || parte === 'tuneles') {
  const L = await E((tun) => {
    const g = window.__gye, el = g.elevated, r = [];
    window.__H.sube(g.ownCar); window.__H.solo(); g.setView(true);
    el.paths.forEach((p, i) => { if ((p.kind === 't') === tun) r.push([i, p.n, p.sB - p.sA]); });
    return tun ? r : r.filter((q) => q[2] > 120).filter((q, i, a) => i % Math.ceil(a.length / 14) === 0);
  }, parte === 'tuneles');
  const clase = ['propio', 'bus_urbano', 'moto_'];
  for (const [j, [i, n]] of L.entries()) {
    if (cual !== null && j !== cual) continue;
    if (op.includes('arriba')) await E(() => window.__gye.setView(false));
    for (const modo of parte === 'tuneles' ? (op.includes('perfil') ? ['vuelta'] : ['ida', 'vuelta']) : ['encima', 'debajo']) {
      const tipo = clase[(j + (modo === 'vuelta' ? 1 : 0)) % 3];
      const fotos = parte === 'tuneles' ? [0.1, 0.5, 0.9] : [0.5];
      const ok = await E(async ([i, modo, tipo]) => {
        const g = window.__gye, H = window.__H, el = g.elevated, p = el.paths[i];
        let S = el.samples(p, p.altaA ? 2 : Math.max(0, p.sA - 5), Math.min(p.L, p.sB + 5), 3).map((q) => [q.x, q.z]); if (modo === 'vuelta') S.reverse();
        if (modo === 'debajo') { // se cruza por debajo, de lado, donde la losa va más alta y el camino está libre
          const Q = el.samples(p, p.sA, p.sB, 6); let b = null;
          for (const q of Q) { const y = el.yAt(p, q.s, q.x, q.z) - g.suelo.heightAt(q.x, q.z); if (y < 4.5) continue; for (const a of [0.9, 1.57, 2.2]) { const t = Math.atan2(q.tz, q.tx) + a; let libre = true; for (let k = -55; k <= 55 && libre; k += 2.5) { const x = q.x + Math.cos(t) * k, z = q.z + Math.sin(t) * k; if (g.world.blocked(x, z, 1.6)) libre = false; const c = el.near(x, z); if (c) for (const [o, ix] of c) { const w = el.project(o, x, z, ix); if (w && Math.abs(w.lat) < o.w / 2 + 1 && w.s > o.sA && w.s < o.sB && el.yAt(o, w.s, x, z) - g.suelo.heightAt(x, z) < 4) libre = false; } } if (libre && (!b || y > b.y)) b = { y, q, t }; } }
          if (!b) return null;
          S = [-55, 55].map((k) => [b.q.x + Math.cos(b.t) * k, b.q.z + Math.sin(b.t) * k]);
        }
        const h = Math.atan2(S[1][1] - S[0][1], S[1][0] - S[0][0]);
        g.player.pos.x = S[0][0]; g.player.pos.z = S[0][1];
        if (tipo !== 'propio') H.pon(g.ownCar, 53, -565, 0); const v = H.nuevo(tipo, S[0][0], S[0][1], h); H.sube(v); H.solo(); g.damage.repair(v); const pon = () => { H.pon(v, S[0][0], S[0][1], h); if (modo === 'encima' && p.altaA) H.arriba(v, p); }; pon(); H.p.piloto = null; Object.assign(H.p, { t: 0, s: 0, b: true }); H.r = null;
        for (let k = 0; k < 40 && (k < 4 || g.world.pending); k++) { await H.corre(0.25); await new Promise((r) => setTimeout(r, 60)); }
        pon(); await H.corre(0.8); H.p.b = false;
        H.r = H.trazo(S); H.piloto(14); H.m = H.vigila(); H.hondo = 0; H.tope = 0; return true;
      }, [i, modo, tipo]);
      if (!ok) continue;
      if (op.includes('perfil')) { await perfil(`${pre}-${i}-${modo}`); continue; }
      for (const f of [...fotos, 1.1]) {
        await E(async (f) => { const H = window.__H, g = window.__gye; await H.corre(40, (v) => { H.m.paso(v); if (g.vistaCarro.hondo) H.hondo++; if (g.vistaCarro.bajo > 0.5) H.tope++; return !v || H.r.d < 8 || H.r.i / H.r.P.length >= f; }); }, f);
        if (f < 1 && (parte === 'tuneles' ? j < 5 : j < 5)) await foto(`${pre}-${i}-${modo}-${Math.round(f * 100)}`);
      }
      const f = await E(() => { const g = window.__gye, H = window.__H, v = g.player.vehicle, o = { ...H.m.fin(), hondo: H.hondo, agachada: H.tope, d: H.r.d }; if (v && v !== g.ownCar) { H.sube(g.ownCar); g.traffic.removeVehicle(v); } for (const k of ['carros', 'gente', 'trozos']) delete o[k]; return o; });
      nota(`${n} ${i} ${modo} (${tipo})`, f); limpio(`${n} ${i} ${modo}`, f); if (parte === 'tuneles') check(`${n} ${i} ${modo}: llega al otro lado`, f.d < 12, { d: f.d });
    }
  }
} else if (parte === 'bocas') {
  const L = await E(() => { const g = window.__gye, r = []; window.__H.sube(g.ownCar); window.__H.solo(); g.setView(true); g.elevated.paths.forEach((p, i) => { if (p.kind === 't') r.push([i, p.n]); }); return r; });
  for (const [j, [i, n]] of L.entries()) {
    if (cual !== null && j !== cual) continue;
    for (const boca of ['A', 'B']) for (const modo of ['entra', 'sale']) for (const tipo of modo === 'entra' ? ['bus_urbano', 'propio'] : ['propio']) for (const baja of tipo === 'bus_urbano' ? [true, false] : [true]) {
      const id = `${i}-${boca}-${modo}-${tipo}${baja ? '' : '-arriba'}`;
      await E(async ([i, boca, modo, tipo, baja]) => {
        const g = window.__gye, H = window.__H, el = g.elevated, p = el.paths[i], l = Math.min(75, p.L / 2);
        g.setView(baja);
        let S = (boca === 'A' ? el.samples(p, 0, l, 3) : el.samples(p, p.L - l, p.L, 3)).map((q) => [q.x, q.z, el.yAt(p, q.s, q.x, q.z)]);
        if ((boca === 'A') === (modo === 'sale')) S.reverse(); if (modo === 'entra' && tipo === 'propio') { const [q, r] = S, d = Math.hypot(r[0] - q[0], r[1] - q[1]), u = [(r[0] - q[0]) / d, (r[1] - q[1]) / d]; for (const k of [10, 20, 30]) S.unshift([q[0] - u[0] * k, q[1] - u[1] * k, q[2]]); }
        const h = Math.atan2(S[1][1] - S[0][1], S[1][0] - S[0][0]);
        g.player.pos.x = S[0][0]; g.player.pos.z = S[0][1];
        if (tipo !== 'propio') H.pon(g.ownCar, 53, -565, 0); const v = H.nuevo(tipo, S[0][0], S[0][1], h), pon = () => { H.pon(v, S[0][0], S[0][1], h); if (modo === 'sale') { v.y = S[0][2]; el.surface(v); v.sync(); } };
        H.sube(v); H.solo(); g.damage.repair(v); pon(); H.p.piloto = null; Object.assign(H.p, { t: 0, s: 0, b: true }); H.r = null;
        for (let k = 0; k < 40 && (k < 4 || g.world.pending); k++) { await H.corre(0.25); await new Promise((r) => setTimeout(r, 60)); }
        pon(); await H.corre(0.6); H.p.b = false; H.r = H.trazo(S.map((q) => [q[0], q[1]])); H.piloto(10); H.m = H.vigila(); H.T = [];
      }, [i, boca, modo, tipo, baja]);
      for (let k = 0; k < 15; k++) {
        const fin = await E(async () => { const g = window.__gye, H = window.__H, f = H.m; await H.corre(1, (v) => { f.paso(v); return !v || H.r.d < 6; }); const v = g.player.vehicle, c = g.camera.position, F = g.manejo.f, h = g.suelo.heightAt; H.T.push({ x: v.pos.x, z: v.pos.z, y: v.y, piso: h(v.pos.x, v.pos.z), lift: v.lift, v: v.speed, capa: F && F.capa, cam: [c.x, c.y, c.z], pisoCam: h(c.x, c.z), hondo: g.vistaCarro.hondo, xray: g.elevated.xray, d: H.r.d }); return H.r.d < 6; });
        if (baja || k === 1) await foto(`${id}-${k}`); if (k === 0 && modo === 'entra' && tipo === 'propio') { await E(() => { const b = window.__gye.bocas; b.guarda = b.bocas; b.bocas = []; }); await foto(`${id}-${k}-sintunel`); await E(() => { const b = window.__gye.bocas; b.bocas = b.guarda; }); }
        if (fin) break;
      }
      const f = await E(() => { const g = window.__gye, H = window.__H, v = g.player.vehicle, F = g.manejo.f, o = { d: H.r.d, dano: v.damage, T: H.T, cerca: [] };
        if (F) for (const [k, m] of F.muros) if (Math.hypot(m.x - v.pos.x, m.z - v.pos.z) < 9 + m.l / 2) o.cerca.push(k);
        if (v !== g.ownCar) { H.sube(g.ownCar); g.traffic.removeVehicle(v); } return o; });
      nota(id, f); check(`${n} ${id}: pasa la boca`, f.d < 25 || f.T.length < 15, { d: f.d });
    }
  }
} else if (parte === 'joystick') {
  await E((h) => { const g = window.__gye, H = window.__H; H.pon(g.ownCar, 53, -565, h); H.sube(g.ownCar); H.solo(); H.p = null; g.setView(false); }, H0);
  await E(() => window.__H.corre(1.5));
  const cdp = await ctx.newCDPSession(page);
  const dedo = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await foto(`${pre}-arriba`);
  const b0 = await page.evaluate(() => { const b = document.getElementById('btn-view').getBoundingClientRect(), otros = ['btn-horn', 'btn-b', 'btn-cam', 'btn-enter', 'btn-siren'].map((i) => document.getElementById(i)).filter((e) => e && e.offsetParent).map((e) => [e.id, e.getBoundingClientRect()]).filter(([, r]) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top).map((q) => q[0]); return { se: b.width > 0, x: b.x, y: b.y, choca: otros }; });
  check('el botón Vista se ve manejando y no tapa a otro', b0.se && !b0.choca.length, b0);
  await page.evaluate(() => { const b = document.getElementById('btn-view').getBoundingClientRect(); window.__c = [b.x + b.width / 2, b.y + b.height / 2]; });
  const [bx, by] = await E(() => window.__c); await page.touchscreen.tap(bx, by);
  await E(() => window.__H.corre(2.5)); check('el botón pone la cámara detrás', await E(() => window.__gye.lowView > 0.95 && window.__gye.player.vistaCarro));
  const X = 90, Y = 700;
  const lleva = async (dx, dy, seg, v0 = 0) => { await E(async ([h, v0]) => { const H = window.__H, v = window.__gye.ownCar; H.pon(v, 53, -565, h); await H.corre(0.6); v.vel.x = Math.cos(v.heading) * v0; v.vel.z = Math.sin(v.heading) * v0; }, [H0, v0]); await dedo('touchStart', X, Y); await dedo('touchMove', X + dx * 0.5, Y + dy * 0.5); await dedo('touchMove', X + dx, Y + dy); await page.waitForTimeout(80); const r = await E(async (s) => { const H = window.__H, v = window.__gye.player.vehicle, h = v.heading; let vm = 0; await H.corre(s, () => { vm = Math.abs(v.speed) > Math.abs(vm) ? v.speed : vm; }); return { v: v.speed * 3.6, giro: H.ang(h, v.heading), gas: v.wantThrottle, mira: H.ang(v.heading, H.mira()) }; }, seg); return r; };
  const suelta = async () => { await dedo('touchEnd'); await page.waitForTimeout(60); };
  const a = await lleva(0, -55, 2.5); await foto(`${pre}-acelera`); await suelta(); check('arriba acelera derecho', a.v > 20 && Math.abs(a.giro) < 0.12, a);
  const d = await lleva(40, -38, 0.9, 7); await foto(`${pre}-gira`); await suelta(); check('a la derecha gira a la derecha', d.giro > 0.15 && d.v > 5, d);
  const i = await lleva(-40, -38, 0.9, 7); await suelta(); check('a la izquierda gira a la izquierda', i.giro < -0.15, i);
  const f = await lleva(0, 55, 3.6, 7); await foto(`${pre}-reversa`); await suelta(); check('abajo frena y retrocede mirando atrás', f.v < -5 && Math.abs(f.mira) > 2.4, f);
  await E(() => window.__H.corre(2)); await page.touchscreen.tap(bx, by); await E(() => window.__H.corre(3)); check('el botón vuelve a la vista de arriba', await E(() => window.__gye.lowView < 0.02 && !window.__gye.player.vistaCarro));
} else if (parte === 'rend') {
  const sitios = [['centro', 53, -565, H0], ['perimetral', -7195.6, -9707.4, 1.44], ['orellana', -3267.9, -11154.1, -1.8], ['malecon', 640, -760, -1.3]];
  for (const [n, x, z, h] of sitios) {
    const r = {};
    for (const q of ['arriba', 'carro', 'pie']) {
      r[q] = await E(async ([x, z, h, q]) => {
        const g = window.__gye, H = window.__H, P = g.player, v = g.ownCar;
        H.p.piloto = null; Object.assign(H.p, { t: 0, s: 0, b: true });
        if (q === 'pie') { P.toggleCar(true); await H.corre(2); } else { H.pon(v, x, z, h); H.sube(v); v.heading = h; }
        g.setView(q !== 'arriba');
        for (let k = 0; k < 60 && (k < 14 || g.world.pending); k++) { await H.corre(0.25); await new Promise((r) => setTimeout(r, 50)); }
        const gl = g.renderer.getContext(), px = new Uint8Array(4), T = [], J = [], i = g.renderer.info, au = i.autoReset; i.autoReset = false; let calls = 0, tris = 0;
        for (let k = 0; k < 9; k++) { window.__ver = false; let t = window.__reloj(); window.__tick(); J.push(window.__reloj() - t); window.__ver = true; i.reset(); t = window.__reloj(); window.__tick(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); T.push(window.__reloj() - t); calls = Math.max(calls, i.render.calls); tris = Math.max(tris, i.render.triangles); }
        window.__ver = false; i.autoReset = au; const med = (l) => l.sort((a, b) => a - b)[l.length >> 1];
        return { calls, tris, ms: Math.round(med(T)), js: +med(J).toFixed(1), carros: g.traffic.vehicles.length, gente: g.traffic.peds.length };
      }, [x, z, h, q]);
      await foto(`${pre}-${n}-${q}`);
    }
    nota(n, r);
  }
} else if (video) {
  const V = { centro: { m: [640, -760], v: 13, s: 13, a: 2 }, noche: { m: [640, -760], v: 13, s: 10, a: 6 }, rapida: { m: [-4000, 0], v: 38, s: 12, a: 9 }, atras: { m: [640, -760], v: 11, s: 11, a: 3 }, puente: { s: 13, v: 15, a: 0.5 } }[video];
  await E(async ([V, h0, video]) => {
    const g = window.__gye, H = window.__H, v = g.ownCar; H.sube(v); g.setView(true); let h = h0, x = g.player.pos.x, z = g.player.pos.z;
    if (video === 'puente') { const el = g.elevated, p = el.paths.find((q) => q.n === 'José Julián Coronel' && q.kind === 'o' && q.L > 500) || el.paths.find((q) => q.kind === 'o' && q.L > 300), S = el.samples(p, Math.max(0, p.sA - 4), p.sB, 3).map((q) => [q.x, q.z]); H.r = H.trazo(S); }
    else { H.pon(v, x, z, h0); await H.ruta(...V.m); }
    [x, z] = H.r.P[1]; h = Math.atan2(H.r.P[3][1] - z, H.r.P[3][0] - x); H.pon(v, x, z, h); H.p.b = true; H.p.t = 0;
    for (let k = 0; k < 60 && (k < 12 || g.world.pending); k++) { await H.corre(0.25); await new Promise((r) => setTimeout(r, 60)); }
    H.pon(v, x, z, h); H.p.b = false; H.piloto(V.v); await H.corre(V.a);
  }, [V, H0, video]);
  // video-atras: un carro va pisándole los talones; se lo mira tres segundos apretando y otra vez con un toque
  if (video === 'atras') await E(async (hora) => {
    const g = window.__gye, H = window.__H, v = g.player.vehicle, R = []; const f = H.nuevo('sedan', v.pos.x - 60, v.pos.z, 0); f.driver = 'prueba';
    H.lleva = () => { R.push([v.pos.x, v.pos.z, v.heading]); while (R.length > 2 && Math.hypot(R[1][0] - v.pos.x, R[1][1] - v.pos.z) > 13) R.shift(); H.pon(f, ...R[0]); };
    await H.corre(2, H.lleva);
  }, hora);
  fs.mkdirSync(`${out}/${video}`, { recursive: true });
  for (let k = 0; k < V.s * 20; k++) {
    if (video === 'atras') await E((k) => { const H = window.__H; if (k === 50 || k === 150) H.tecla('keydown'); if (k === 110 || k === 153) H.tecla('keyup'); H.lleva(); }, k);
    await E(() => { window.__ver = false; window.__tick(); window.__tick(); window.__ver = true; window.__tick(); });
    await page.screenshot({ path: `${out}/${video}/${String(k).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 80, timeout: 120000 });
  }
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
res.fallas = fallas;
fs.writeFileSync(`${out}/${pre}.json`, JSON.stringify(res, r2, 1));
await browser.close();
console.log(fallas ? `=== ${fallas} fallas` : '=== todo bien');
process.exit(fallas ? 1 : 0);
