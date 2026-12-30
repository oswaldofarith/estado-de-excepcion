// Recorrido por puentes, cerros y vías elevadas buscando errores, en Chromium con el reloj del juego (1/60 s por cuadro).
// Los sitios salen de recorrido-vias.json (medidos con los datos del mapa). No cambia nada del juego.
// Uso (con el juego en BASE): node pipeline/shots-recorrido-vias.mjs <carpeta> <lomas|puentes|fotos|trafico|pie> <k> <de>
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', parte = 'fotos', k = '0', de = '1', ...op] = process.argv.slice(2);
const tel = false, antes = false;
const S = JSON.parse(fs.readFileSync(new URL('./recorrido-vias.json', import.meta.url)));
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1120, height: 630 } });
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const errores = [], res = [];
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text()); });
const r2 = (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x);
const nota = (o) => { res.push(o); console.log(JSON.stringify(o, r2)); };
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
await page.goto(`${base}?en=53,-565&hora=10&lluvia=no&calidad=media`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo ? window.__gye.manejo.R : true, null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(3500);
await E(() => window.__quieto());
await E((antes) => {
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
  H.corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; for (; i < n; i++) { window.__tick(); if (i % 30 === 29) await espera(4); if (f && f(P.vehicle, i / 60)) break; } return i / 60; };
  H.tipo = (k) => { const K = Object.keys(g.CAR_TYPES); return K.includes(k) ? k : K.find((q) => q.startsWith(k)); };
  H.pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.sync(); };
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
    if (!todas) { todas = []; const el = g.elevated; for (const p of el.paths) { if (p.kind !== 'o') continue; if (p.col) { for (const [s, dos, a, b] of p.col) { const q = el.punto(p, s), y = el.yAt(p, s, q.x, q.z) - 1; for (const [o, w] of dos ? [[a, 1.3], [b, 1.3]] : [[a, b]]) todas.push({ x: q.x - q.tz * o, z: q.z + q.tx * o, y, h: Math.atan2(q.tz, q.tx), hw: w / 2 }); } continue; } let last = -99; for (const q of el.samples(p, p.sA, p.sB, 3)) { const h = el.yAt(p, q.s, q.x, q.z); if (h - g.suelo.heightAt(q.x, q.z) > 3 && q.s - last > 16) { last = q.s; todas.push({ x: q.x, z: q.z, y: h - 1, h: Math.atan2(q.tz, q.tx), hw: p.w * 0.275 }); } } } }
    return todas.filter((q) => Math.abs(q.x - x) < 8 && Math.abs(q.z - z) < 8);
  };
  H.vigila = () => {
    const m = { n: 0, edificio: 0, losa: 0, vehiculo: 0, suelo: 0, tapa: 0, columna: 0, salto: 0, giro: 0, vmax: 0, dmin: 99, carros: [], gente: [], trozos: [], ej: [] };
    const V0 = new Set(T.vehicles), G0 = new Set(T.peds), K0 = new Set([...W.chunks].filter(([, c]) => c.state === 'built').map(([k]) => k));
    let px = null, py, pz, pm;
    m.paso = (v) => {
      if (!v) return; m.n++;
      const c = C.position, el = g.elevated, apunta = (q) => { m[q]++; if (m.ej.length < 12 && (m[q] % 30) === 1) m.ej.push([q, Math.round(c.x), +c.y.toFixed(1), Math.round(c.z), Math.round(v.pos.x), Math.round(v.pos.z), +v.lift.toFixed(1)]); };
      m.vmax = Math.max(m.vmax, v.absSpeed);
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
}, antes);
await E(() => {
  const g = window.__gye, H = window.__H, P = g.player, W = g.world, T3 = g.THREE, dib = g.look.renderer.render;
  // cámara propia para las fotos: el juego sigue igual, solo cambia desde dónde se mira
  g.look.renderer.render = (sc, cam, ...a) => { const c = window.__cam; if (c && cam === g.camera) { cam.position.set(c[0], c[1], c[2]); cam.lookAt(c[3], c[4], c[5]); cam.near = 0.5; cam.far = 1500; cam.fov = c[6] || 50; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); } dib(sc, cam, ...a); };
  const st = document.createElement('style'); st.textContent = 'body *{visibility:hidden!important} canvas.__juego{visibility:visible!important}'; document.head.append(st); g.renderer.domElement.classList.add('__juego');
  // espera a que esté dibujado lo de alrededor
  H.listo = async (x, z, h = 0) => { const v = P.vehicle; if (v) H.pon(v, x, z, h); else { P.pos.x = x; P.pos.z = z; } P.pos.x = x; P.pos.z = z; const p0 = H.p; H.p = { t: 0, s: 0, b: true }; await H.corre(1); for (let i = 0; i < 160 && W.pending > 0; i++) { await new Promise((r) => setTimeout(r, 100)); await H.corre(0.1); } if (v) H.pon(v, x, z, h); await H.corre(0.6); H.p = p0; };
  // qué hay encima en un punto: la calle o el terreno (rayo hacia abajo sobre lo que se pisa)
  const rc = new T3.Raycaster(), abajo = new T3.Vector3(0, -1, 0), o = new T3.Vector3();
  H.piso = (x, z) => { const ch = W.chunks.get(`${Math.floor(x / W.C)}_${Math.floor(z / W.C)}`); if (!ch || !ch.group) return null; const M = []; ch.group.traverse((q) => { if (q.isMesh && q.userData.walk) M.push(q); }); o.set(x, g.suelo.heightAt(x, z) + 60, z); rc.set(o, abajo); const hit = rc.intersectObjects(M, false); const calle = hit.find((q) => q.object.material.__gyeCharcos), otro = hit.find((q) => !q.object.material.__gyeCharcos); return { calle: calle ? calle.point.y : null, otro: otro ? otro.point.y : null, h: g.suelo.heightAt(x, z) }; };
  H.dir = (L, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  H.cerca = (L, x, z) => { let b = 0, bd = 1e9; L.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; b = i; } }); return b; };
  // recorre una línea con el piloto y anota la altura, los golpes y los trabados
  H.maneja = async (L, vmax, tope, elev = null) => {
    const r = (H.r = H.trazo(L)), v = P.vehicle, m = { choques: 0, fuerte: 0, atascos: 0, vuelco: 0, aire: 0, pend: 0, caida: 0, ymin: 1e9, ymax: -1e9, donde: [], agua: 0, tapado: 0, n: 0, camSuelo: 0, camEdif: 0 };
    v.damage = 0; g.damage.repair(v); v.fuel = 1; g.police.level = 0; g.police.heat = 0; H.piloto(vmax);
    const Y = []; let quieto = 0, parado = false, fin = 0; const cam = H.vigila();
    const s = await H.corre(tope, (v) => {
      if (!v) { m.fuera = true; return true; }
      m.n++; cam.paso(v); const y = v.y, x = v.pos.x, z = v.pos.z; m.ymin = Math.min(m.ymin, y); m.ymax = Math.max(m.ymax, y);
      Y.push([x, z, y]); while (Y.length > 1 && Math.hypot(Y[0][0] - x, Y[0][1] - z) > 10) Y.shift();
      const d = Math.hypot(Y[0][0] - x, Y[0][1] - z); if (d > 7) { const q = Math.abs(y - Y[0][2]) / d; if (q > m.pend) { m.pend = q; m.pendEn = [Math.round(x), Math.round(z), +Y[0][2].toFixed(1), +y.toFixed(1)]; } }
      if (v.impact > 1) { m.choques++; if (v.impact > 6) { m.fuerte++; if (m.donde.length < 6) m.donde.push(['golpe', Math.round(x), Math.round(z), +v.impact.toFixed(1)]); } }
      if (v.fis && v.fis.up < 0.35) m.vuelco += 1 / 60;
      if (W.inWater && W.inWater(x, z) && !W.onBridge?.(x, z)) m.agua++;
      quieto = v.absSpeed < 0.6 ? quieto + 1 / 60 : 0; if (quieto > 2 && !parado) { parado = true; m.atascos++; if (m.donde.length < 6) m.donde.push(['trabado', Math.round(x), Math.round(z)]); } if (quieto === 0) parado = false;
      return H.r.d < 8 || (H.r.i > H.r.P.length - 4 && ++fin > 60);
    });
    H.p.piloto = null; const c = cam.fin(); return { s, llego: H.r.i / H.r.P.length, d: H.r.d, ...m, cam: { losa: c.losa, suelo: c.suelo, edificio: c.edificio, columna: c.columna, dmin: c.dmin, salto: c.salto, ej: c.ej.slice(0, 5) } };
  };
});
// una foto con la cámara libre (o la del juego si no se da)
const foto = async (n, cam = null) => {
  await E((cam) => { window.__cam = cam; window.__gye.look.fogMul = cam ? 3 : 1; window.__ver = true; window.__tick(1); window.__tick(1); }, cam);
  await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 80, timeout: 120000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0]));
  await E(() => { window.__ver = false; window.__cam = null; window.__gye.look.fogMul = 1; });
};
// tres vistas de un punto de una línea: desde atrás en alto, de costado, y la cámara detrás del carro
const vistas = async (id, x, z, P, el = null, fin = null) => {
  const c = await E(async ([x, z, P, el, fin]) => {
    const g = window.__gye, H = window.__H, h = g.suelo.heightAt; let t, y, x1 = x, z1 = z, atras;
    if (el !== null) { const p = g.elevated.paths[el], q = g.elevated.project(p, x, z), s = q ? q.s : fin === 'fin' ? p.sB : p.sA, S = g.elevated.samples(p, p.sA, p.sB, 2); let b = S[0]; for (const o of S) if (Math.abs(o.s - s) < Math.abs(b.s - s)) b = o; t = [b.tx, b.tz]; if (fin === 'ini') t = [-t[0], -t[1]]; y = g.elevated.yAt(p, b.s, b.x, b.z); const sa = Math.max(p.sA, Math.min(p.sB, b.s - (fin === 'ini' ? -26 : 26))); let a = S[0]; for (const o of S) if (Math.abs(o.s - sa) < Math.abs(a.s - sa)) a = o; atras = [a.x, a.z, el, a.s]; }
    else { const L = H.trazo(P).P, i = H.cerca(L, x, z); t = H.dir(L, i); if (h(...L[Math.max(0, i - 7)]) < h(...L[Math.min(L.length - 1, i + 7)])) t = [-t[0], -t[1]]; y = h(x, z); x1 = L[i][0]; z1 = L[i][1]; atras = [x1 - t[0] * 20, z1 - t[1] * 20]; const j = H.cerca(L, ...atras); atras = L[j]; }
    await H.listo(atras[0], atras[1], Math.atan2(t[1], t[0]));
    const alto = Math.max(y, h(x1 - t[0] * 34, z1 - t[1] * 34), h(x1 + t[1] * 34, z1 - t[0] * 34)); const n = [-t[1], t[0]];
    return { a: [x1 - t[0] * 36 + n[0] * 16, alto + 24, z1 - t[1] * 36 + n[1] * 16, x1 + t[0] * 6, y, z1 + t[1] * 6, 55], b: [x1 + n[0] * 34 + t[0] * 4, Math.max(y, h(x1 + n[0] * 34, z1 + n[1] * 34)) + 9, z1 + n[1] * 34 + t[1] * 4, x1, y, z1, 55], c: [x1, y + 70, z1 + 30, x1, y, z1, 55], atras, h: Math.atan2(t[1], t[0]) };
  }, [x, z, P, el, fin]);
  await foto(`${id}-1`, c.a); await foto(`${id}-2`, c.b); await foto(`${id}-3`, c.c);
  await E(async ([a, h]) => { const g = window.__gye, H = window.__H, v = g.player.vehicle; H.pon(v, a[0], a[1], h); if (a.length > 2 && v) { const p = g.elevated.paths[a[2]]; if (p.prof(a[3]) > 0.5) { v.el = p; v.elQ = g.elevated.project(p, a[0], a[1]); v.sync(); } } g.setView(true); H.p.piloto = null; Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(1.6); }, [c.atras, c.h]);
  await foto(`${id}-4`);
};
const T0 = Date.now(), mio = (L) => L.filter((_, i) => i % +de === +k), quedan = () => Date.now() - T0 < 32 * 60e3;
await E(() => { const g = window.__gye; window.__H.sube(g.ownCar); g.setView(true); });
if (parte !== 'trafico') await E(() => window.__H.solo());

if (parte === 'fotos') {
  for (const f of mio(S.fotos)) { if (!quedan()) { nota({ sinTiempo: f.id }); continue; } try { await vistas(f.id, f.x, f.z, f.P, f.el ?? null, f.fin); nota({ id: f.id, ok: 1 }); } catch (e) { nota({ id: f.id, error: String(e).slice(0, 200) }); } }
} else if (parte === 'detalle') {
  // vistas elegidas a mano: punto, rumbo desde donde se mira, distancia y alto de la cámara
  const DD = JSON.parse(fs.readFileSync(new URL('./recorrido-detalle.json', import.meta.url)));
  for (const f of mio(DD)) {
    if (!quedan()) { nota({ sinTiempo: f.id }); continue; }
    try {
      const c = await E(async (f) => { const g = window.__gye, H = window.__H, h = g.suelo.heightAt, a = f.az * Math.PI / 180, x = f.x + Math.cos(a) * f.dist, z = f.z + Math.sin(a) * f.dist; await H.listo(f.x, f.z, 0); g.setView(true); return [x, Math.max(h(x, z), h(f.x, f.z)) + f.alt, z, f.x, h(f.x, f.z) + (f.dy || 0), f.z, 55]; }, f);
      await foto(f.id, c); nota({ id: f.id, ok: 1 });
    } catch (e) { nota({ id: f.id, error: String(e).slice(0, 200) }); }
  }
} else if (parte === 'lomas') {
  for (const f of mio(S.lomas)) {
    if (!quedan()) { nota({ sinTiempo: f.id }); continue; }
    try {
      const r = await E(async (f) => {
        const g = window.__gye, H = window.__H, h = g.suelo.heightAt, L = f.P, t = Math.atan2(L[1][1] - L[0][1], L[1][0] - L[0][0]); await H.listo(f.x, f.z, t);
        // la calle contra el terreno, cada 3 m y a lo ancho
        const Q = H.trazo(L).P; let n = 0, tapa = 0, mas = 0, en = null; for (let i = 0; i < Q.length; i++) { const d = H.dir(Q, i); for (const s of [-0.3, 0, 0.3]) { const x = Q[i][0] - d[1] * f.w * s, z = Q[i][1] + d[0] * f.w * s, p = H.piso(x, z); if (!p || p.calle === null) continue; n++; const e = (p.otro ?? -99) - p.calle; if (e > 0.02) { tapa++; if (e > mas) { mas = e; en = [Math.round(x), Math.round(z)]; } } } }
        await H.listo(L[0][0], L[0][1], t); const ida = await H.maneja(L, 13, 60);
        const V = [...L].reverse(), t2 = Math.atan2(V[1][1] - V[0][1], V[1][0] - V[0][0]); await H.listo(V[0][0], V[0][1], t2); const vuelta = await H.maneja(V, 13, 60);
        return { id: f.id, n: f.n, x: f.x, z: f.z, tapa: n ? tapa / n : null, mas, en, ida, vuelta };
      }, f);
      nota(r); if (r.mas > 0.35 || Math.max(r.ida.pend, r.vuelta.pend) > 0.45 || Math.min(r.ida.llego, r.vuelta.llego) < 0.9) await vistas(`loma-${f.id}`, ...(r.mas > 0.35 && r.en ? r.en : [f.x, f.z]), f.P);
    } catch (e) { nota({ id: f.id, error: String(e).slice(0, 200) }); }
  }
} else if (parte === 'puentes' || parte === 'pesados') {
  for (const f of mio(S.puentes)) {
    if (!quedan()) { nota({ sinTiempo: f.id }); continue; }
    try {
      for (const [tipo, dir] of parte === 'pesados' ? [['bus_urbano', -1], ['rig_p0', 1]] : [['propio', 1], ['bus_urbano', -1], ['rig_p0', 1]]) {
        const r = await E(async ([f, tipo, dir]) => {
          const g = window.__gye, H = window.__H, L = dir > 0 ? f.P : [...f.P].reverse(), h = Math.atan2(L[1][1] - L[0][1], L[1][0] - L[0][0]);
          await H.listo(L[0][0], L[0][1], h); const v = H.nuevo(tipo, L[0][0], L[0][1], h); H.sube(v); H.solo(); if (v !== g.ownCar) H.pon(g.ownCar, L[0][0] + 900, L[0][1] + 900, 0); await H.corre(0.6);
          const r = await H.maneja(L, 20, 25 + (f.L + 140) / 7); const o = { id: f.id, n: f.n, L: f.L, tipo, dir, en: [Math.round(L[0][0]), Math.round(L[0][1])], ...r };
          if (v !== g.ownCar) { H.sube(g.ownCar); g.traffic.removeVehicle(v); } return o;
        }, [f, tipo, dir]);
        nota(r);
      }
      if (parte === 'pesados') continue;
      const M = f.P[Math.floor((f.b[0] + f.b[1]) / 2)]; const largo = await E(([P, b]) => { const Q = window.__H.trazo(P.slice(b[0], b[1] + 1)).P; return Q[Math.floor(Q.length / 2)]; }, [f.P, f.b]);
      await vistas(`${f.id}-medio`, ...(largo || M), f.P); await vistas(`${f.id}-ini`, ...f.P[f.b[0]], f.P); if (f.L > 150) await vistas(`${f.id}-fin`, ...f.P[f.b[1]], f.P);
    } catch (e) { nota({ id: f.id, error: String(e).slice(0, 200) }); }
  }
} else if (parte === 'choque') {
  // con qué choca en medio de un puente: lo que hay a 12 m en el momento del golpe, y una foto
  const Q = [['p73', 'propio', 1], ['p73', 'rig_p0', 1], ['p29', 'propio', 1], ['p12', 'propio', 1], ['p67', 'rig_p0', 1], ['p34', 'rig_p0', 1], ['p37', 'propio', 1]];
  for (const [id, tipo, dir] of mio(Q)) {
    const f = S.puentes.find((q) => q.id === id); if (!f) { nota({ id, falta: 1 }); continue; }
    try {
      const r = await E(async ([f, tipo, dir]) => {
        const g = window.__gye, H = window.__H, W = g.world, L = dir > 0 ? f.P : [...f.P].reverse(), h = Math.atan2(L[1][1] - L[0][1], L[1][0] - L[0][0]);
        await H.listo(L[0][0], L[0][1], h); const v = H.nuevo(tipo, L[0][0], L[0][1], h); H.sube(v); H.solo(); if (v !== g.ownCar) H.pon(g.ownCar, L[0][0] + 900, L[0][1] + 900, 0); await H.corre(0.6);
        H.r = H.trazo(L); H.piloto(20); const G = [], vistos = [];
        await H.corre(25 + (f.L + 140) / 7, (v) => { if (!v) return true;
          if (v.impact > 6 && G.length < 3) { const cerca = g.traffic.vehicles.filter((o) => o !== v && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 14).map((o) => [o.type, Math.round(o.pos.x), Math.round(o.pos.z), +o.absSpeed.toFixed(1), !!o.ai, !!o.keep, o.driver || '']); const cu = Math.cos(v.heading), su = Math.sin(v.heading), bl = []; for (let a = -2; a < 9; a++) for (let b = -4; b < 5; b++) if (W.blocked(v.pos.x + cu * a - su * b, v.pos.z + su * a + cu * b)) bl.push([a, b]); G.push({ x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), y: +v.y.toFixed(2), rumbo: +v.heading.toFixed(2), imp: +v.impact.toFixed(1), cerca, bloqueado: bl.slice(0, 20), peds: g.traffic.peds.filter((o) => Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 8).length }); return true; }
          return H.r.d < 8; });
        H.p.piloto = null; const x = v.pos.x, z = v.pos.z; return { id: f.id, tipo, G, x, z, n: g.traffic.vehicles.length, h: v.heading };
      }, [f, tipo, dir]);
      nota(r); if (r.G.length) { await foto(`choque-${id}-${tipo}-1`, [r.x - Math.cos(r.h) * 16, 9, r.z - Math.sin(r.h) * 16, r.x + Math.cos(r.h) * 6, 0, r.z + Math.sin(r.h) * 6, 55]); await foto(`choque-${id}-${tipo}-2`, [r.x, 45, r.z + 14, r.x, 0, r.z, 55]); }
      await E(() => { const g = window.__gye, H = window.__H, v = g.player.vehicle; if (v !== g.ownCar) { H.sube(g.ownCar); g.traffic.removeVehicle(v); } });
    } catch (e) { nota({ id, error: String(e).slice(0, 200) }); }
  }
} else if (parte === 'trafico') {
  // con tráfico: parado junto a cada paso o puente, mira a qué altura va cada carro y cuáles se quedan trabados
  const L = await E((ps) => { const el = window.__gye.elevated, r = []; el.paths.forEach((p, i) => { const S = el.samples(p, p.sA, p.sB, 5), m = S[Math.floor(S.length / 2)]; if (!r.some((q) => Math.hypot(q.x - m.x, q.z - m.z) < 160)) r.push({ id: 'via' + i, n: p.n, x: m.x, z: m.z }); }); for (const f of ps) { const m = f.P[f.b[0]]; if (!r.some((q) => Math.hypot(q.x - m[0], q.z - m[1]) < 160)) r.push({ id: f.id, n: f.n, x: m[0], z: m[1] }); } return r; }, S.puentes);
  for (const f of mio(L)) {
    if (!quedan()) { nota({ sinTiempo: f.id }); continue; }
    const r = await E(async (f) => {
      const g = window.__gye, H = window.__H, T = g.traffic, P = g.player, h = g.suelo.heightAt, el = g.elevated, W = g.world;
      // a pie y sin que lo atropellen: el jugador queda al lado, quieto
      let x = f.x, z = f.z; for (let a = 0; a < 40; a++) { const q = [f.x + Math.cos(a) * (14 + a), f.z + Math.sin(a) * (14 + a)]; if (!W.blocked(q[0], q[1], 2) && !el.near(q[0], q[1]) && !(W.inWater && W.inWater(q[0], q[1]))) { [x, z] = q; break; } }
      await H.listo(x, z); const M = new Map(), malos = new Map(), nota = (k, v, e) => { const id = k + (M.get(v)?.id ?? ''); if (!malos.has(id)) malos.set(id, [k, v.type, Math.round(v.pos.x), Math.round(v.pos.z), e]); };
      let nid = 0, n = 0; g.police.level = 0;
      await H.corre(75, (q, t) => {
        if (Math.round(t * 60) % 6) return false; n++;
        for (const v of T.vehicles) { if (v === g.ownCar || Math.hypot(v.pos.x - f.x, v.pos.z - f.z) > 170) continue;
          let m = M.get(v); if (!m) M.set(v, (m = { id: nid++, x: v.pos.x, z: v.pos.z, y: v.y, q: 0 }));
          const d = Math.hypot(v.pos.x - m.x, v.pos.z - m.z), dy = Math.abs(v.y - m.y), esp = v.el ? (() => { const e = el.project(v.el, v.pos.x, v.pos.z); return e ? el.yAt(v.el, e.s, v.pos.x, v.pos.z) : null; })() : h(v.pos.x, v.pos.z);
          if (d < 6 && dy > 1.2 && m.n) nota('salto', v, +(v.y - m.y).toFixed(1)); if (esp !== null && Math.abs(v.y - esp) > 0.8) nota('altura', v, +(v.y - esp).toFixed(1));
          if (!v.el && W.inWater && W.inWater(v.pos.x, v.pos.z) && !W.enPuente?.(v.pos.x, v.pos.z)) m.agua = (m.agua || 0) + 1;
          if (v.ai && v.absSpeed < 0.3) { m.q += 0.1; if (m.q > 35) nota('parado', v, Math.round(m.q)); } else m.q = 0; m.x = v.pos.x; m.z = v.pos.z; m.y = v.y; m.n = 1; }
        for (const p of T.peds) { if (Math.hypot(p.pos.x - f.x, p.pos.z - f.z) > 120) continue; const c = el.near(p.pos.x, p.pos.z); if (c && !(p.down > 0)) for (const [q, i] of c) { const e = el.project(q, p.pos.x, p.pos.z, i); if (!e || q.kind !== 'o' || Math.abs(e.lat) > q.w / 2) continue; const a = q.prof(e.s); if (a > 0.4 && a < 1.7) { const k = 'gente' + Math.round(p.pos.x / 10) + Math.round(p.pos.z / 10); if (!malos.has(k)) malos.set(k, ['gente en rampa', '', Math.round(p.pos.x), Math.round(p.pos.z), +a.toFixed(1)]); } } }
        return false;
      });
      return { id: f.id, n: f.n, x: Math.round(f.x), z: Math.round(f.z), carros: M.size, enVia: [...M.keys()].filter((v) => v.el).length, malos: [...malos.values()].slice(0, 14) };
    }, f);
    nota(r);
    const p = r.malos.find((q) => q[0] !== 'gente en rampa'); if (p) await foto(`traf-${f.id}`, await E(([x, z]) => { const y = window.__gye.suelo.heightAt(x, z); return [x + 14, y + 26, z + 24, x, y + 2, z, 50]; }, [p[2], p[3]]));
  }
} else if (parte === 'pie') {
  // a pie: caminar las lomas con cortes y los puentes peatonales, y bajarse del carro arriba de un puente
  const anda = async (id, L, seg) => {
    await E(async ([P0]) => { const g = window.__gye, H = window.__H, P = g.player; if (P.vehicle) { P.vehicle.driver = null; P.vehicle = null; P.mesh.visible = true; } g.setView(true); await H.listo(P0[0], P0[1]); }, [L[0]]);
    await page.keyboard.down('KeyW');
    const r = await E(async ([L, seg]) => {
      const g = window.__gye, H = window.__H, P = g.player, r = H.trazo(L); let i = 0, dy = 0, en = null, y0 = null, hunde = 0, flota = 0, enH = null, quieto = 0, tr = null, x0 = P.pos.x, z0 = P.pos.z;
      const s = await H.corre(seg, () => {
        let d = 1e9, b = i; for (let j = i; j < Math.min(r.P.length, i + 12); j++) { const e = Math.hypot(r.P[j][0] - P.pos.x, r.P[j][1] - P.pos.z); if (e < d) { d = e; b = j; } } i = b; const q = r.P[Math.min(r.P.length - 1, i + 2)]; P.heading = Math.atan2(q[1] - P.pos.z, q[0] - P.pos.x);
        const y = P.mesh.position.y; if (y0 !== null && Math.abs(y - y0) > dy) { dy = Math.abs(y - y0); en = [Math.round(P.pos.x), Math.round(P.pos.z), +y0.toFixed(1), +y.toFixed(1)]; } y0 = y;
        const p = g.suelo.groundY(P.pos.x, P.pos.z, y); if (p - y > hunde) { hunde = p - y; enH = [Math.round(P.pos.x), Math.round(P.pos.z)]; } flota = Math.max(flota, y - p);
        const m = Math.hypot(P.pos.x - x0, P.pos.z - z0); x0 = P.pos.x; z0 = P.pos.z; quieto = m < 0.004 ? quieto + 1 : 0; if (quieto > 120 && !tr) tr = [Math.round(P.pos.x), Math.round(P.pos.z)]; return i >= r.P.length - 3 || quieto > 240;
      });
      return { s, llego: i / r.P.length, saltoPorCuadro: dy, en, hunde, enH, flota, trabado: tr, agua: g.world.inWater ? g.world.inWater(P.pos.x, P.pos.z) : null };
    }, [L, seg]);
    await page.keyboard.up('KeyW'); nota({ id, ...r }); await foto(`pie-${id}`); return r;
  };
  for (const [i, f] of S.pie.entries()) if (i % +de === +k) { try { await anda('peatonal' + i, f.P, 420); } catch (e) { nota({ id: 'peatonal' + i, error: String(e).slice(0, 200) }); } }
  for (const f of S.lomas.filter((q) => q.g === 'corte').slice(0, 24)) if (+f.id.replace(/\D/g, '') % +de === +k && quedan()) { try { await anda(f.id, f.P, 220); } catch (e) { nota({ id: f.id, error: String(e).slice(0, 200) }); } }
  // bajarse del carro arriba
  const N = await E(() => window.__gye.elevated.paths.length); const B = [...S.puentes.slice(0, 20).map((f) => ({ id: f.id, n: f.n, P: f.P, b: f.b })), ...Array.from({ length: N }, (_, i) => ({ id: 'via' + i, el: i }))].filter((_, i) => i % +de === +k);
  for (const f of B) { if (!quedan()) { nota({ sinTiempo: f.id }); continue; } try {
    const r = await E(async (f) => {
      const g = window.__gye, H = window.__H, P = g.player; if (!P.vehicle) H.sube(g.ownCar); const v = P.vehicle; let L; if (f.el != null) { const p = g.elevated.paths[f.el]; L = g.elevated.samples(p, p.sA, p.sB, 3).map((q) => [q.x, q.z]); } else L = H.trazo(f.P.slice(f.b[0], f.b[1] + 1)).P;
      const h = Math.atan2(L[1][1] - L[0][1], L[1][0] - L[0][0]); await H.listo(L[0][0], L[0][1], h); H.r = { P: L, i: 0, d: 1e9 }; H.piloto(14); await H.corre(60, () => H.r.i >= L.length / 2); H.p.piloto = null; Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(3);
      const a = [v.pos.x, v.pos.z, v.y], lift = v.lift; P.toggleCar(true); await H.corre(4); const bajo = !P.vehicle; await H.corre(2);
      return { bajo, lift, carro: a, yo: [P.pos.x, P.pos.z, P.mesh.position.y], lejos: Math.hypot(P.pos.x - a[0], P.pos.z - a[1]), dy: P.mesh.position.y - a[2], carroDespues: [v.pos.x, v.pos.z, v.y, v.lift], agua: g.world.inWater ? g.world.inWater(P.pos.x, P.pos.z) : null };
    }, f); nota({ id: f.id, n: f.n, bajarse: 1, ...r }); if (r.lejos > 8 || Math.abs(r.dy) > 1.5 || r.agua) await foto(`bajar-${f.id}`);
  } catch (e) { nota({ id: f.id, error: String(e).slice(0, 200) }); } }
}
nota({ errores: errores.length, ej: errores.slice(0, 4).map((e) => e.slice(0, 300)) });
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(res, r2));
await browser.close();
