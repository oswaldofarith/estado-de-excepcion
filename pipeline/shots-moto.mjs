// Tu personaje manejando la moto (src/enmoto.js), en Chromium con el reloj del juego (1/60 s por cuadro).
// Uso (con el juego en BASE): node pipeline/shots-moto.mjs <carpeta> <parte> [tel] [hora] [antes]
//  poses   de cerca y desde cuatro lados: detenido, andando, a fondo, en curva, frenando, chocando y en reversa
//  vistas  la pantalla del juego: desde arriba y con la cámara detrás · tunel  adentro de un túnel, desde arriba y detrás
//  sube    subirse y bajarse por los dos lados, cuadro por cuadro · rend  cuánto cuesta dibujarlo
//  antes: con la versión publicada, para comparar (no se revisa nada)
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', parte = 'poses', ...op] = process.argv.slice(2);
const tel = op.includes('tel'), antes = op.includes('antes'), hora = +(op.find((x) => /^[\d.]+$/.test(x)) || 10);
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
const LUGAR = parte === 'poses' ? '-7195.6,-9707.4' : '53,-565';
const calidad = parte === 'rend' ? (tel ? '&calidad=baja' : '&calidad=alta') : '';
await page.goto(`${base}?en=${LUGAR}&hora=${hora}&lluvia=no${calidad}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
if (tel) await page.tap('#play'); else await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo ? window.__gye.manejo.R : true, null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(3500);
await page.evaluate(() => { const h = document.getElementById('keys'); if (h) h.style.display = 'none'; });
if (process.env.ROPA) check('con ' + process.env.ROPA, await E((id) => window.__gye.vestuario.pon(id), process.env.ROPA)); // con otra ropa (vestuario.js)
await E(() => window.__quieto());
await E(() => {
  const g = window.__gye, P = g.player, T = g.traffic, W = g.world, V = g.ownCar.constructor, C = g.camera, D = 180 / Math.PI;
  const R = g.look.render.bind(g.look);
  window.__ver = false; g.look.render = (x) => { if (window.__ver) R(x); };
  const rr = g.look.renderer, dib = rr.render.bind(rr); rr.render = (...a) => { if (window.__ver) dib(...a); }; // en los túneles se dibuja en dos pasadas: solo al tomar la foto
  g.daynight.update = () => g.daynight.apply();
  g.police.crime = () => {}; g.damage.off = true;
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
  // cómo va: el protagonista a la vista y el muñeco no, y sus manos (huesos) contra el manubrio
  H.como = (v) => {
    const m = P.mesh, r = v.mesh.userData.rider, b = v.mesh.userData.body; v.mesh.updateMatrixWorld(true); m.updateMatrixWorld(true);
    const q = b.worldToLocal(m.position.clone());
    return { el: m.visible, muñeco: !!(r && r.visible && v.driver !== null), pose: !!m.userData.board, x: +q.x.toFixed(3), y: +q.y.toFixed(3), z: +q.z.toFixed(3), giro: +b.rotation.x.toFixed(2), vel: +v.speed.toFixed(1) };
  };
  H.listo = async () => { for (let k = 0; k < 60 && (k < 12 || g.world.pending); k++) { await H.corre(0.25); await espera(50); } };
});
const guarda = (n, url) => fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
const foto = async (n) => { await E(() => { window.__ver = true; window.__tick(); window.__tick(); }); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 86, timeout: 120000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0])); await E(() => { window.__ver = false; }); };
const pre = `${tel ? 'tel' : 'pc'}-${parte}${hora >= 19 ? '-noche' : ''}${antes ? '-antes' : ''}`;
const bien = (n, r) => { if (antes) nota(n, r); else check(n, r.el && !r.muñeco && r.pose && Math.abs(r.y) < 0.02 && Math.abs(r.z) < 0.02, r); };
const CAM = [[3.0, 2.4, 1.5], [0.1, -3.8, 1.2], [-3.4, 1.9, 1.9], [0.4, 1.4, 4.2, 0.8, 36]]; // de frente, de costado, de atrás y de arriba

if (parte === 'poses') {
  await E(async () => { const g = window.__gye, H = window.__H, P = g.player; const v = (window.__m = H.nuevo('moto_', P.pos.x, P.pos.z, 1.44)); H.sube(v); H.solo(); g.setView(true); H.p.b = true; await H.listo(); });
  const pose = async (n, titulo, f, a) => { const r = await E(async ([src, a, CAM, t]) => { const H = window.__H, g = window.__gye, v = window.__m; await (0, eval)(`(${src})`)(g, H, v, a); return { r: H.como(v), u: H.hoja(v, CAM, 620, 520, t) }; }, [f.toString(), a, CAM, titulo]); guarda(`${pre}-${n}`, r.u); bien(titulo, r.r); return r.r; };
  const otra = async (g, H, v, q) => { H.pon(v, -7195.6, -9707.4, 1.44); H.p.b = false; H.p.s = 0; H.p.t = 1; await H.corre(q.seg); if (q.s) { H.p.s = q.s; H.p.t = q.t ?? 0.4; await H.corre(q.ya ?? 0.7); } if (q.b) { H.p.t = 0; H.p.b = true; await H.corre(q.ya ?? 0.3); } if (q.r) { H.p.t = q.r; await H.corre(q.ya); } };
  await pose('0-detenido', 'Detenido', async (g, H, v) => { H.p.b = true; await H.corre(1); });
  await pose('1-arranca', 'Acelerando', otra, { seg: 0.7 });
  await pose('2-rapido', 'A fondo', otra, { seg: 5 });
  const d = await pose('3-derecha', 'Curva a la derecha', otra, { seg: 2, s: 0.8 }), i = await pose('4-izquierda', 'Curva a la izquierda', otra, { seg: 2, s: -0.8 });
  await pose('5-frena', 'Frenando', otra, { seg: 3, b: 1 });
  const at = await pose('6-reversa', 'En reversa', async (g, H, v) => { H.pon(v, -7195.6, -9707.4, 1.44); H.p.b = false; H.p.s = 0; H.p.t = -1; await H.corre(1.6); });
  if (!antes) check('se acuesta para el lado de la curva y retrocede', d.giro * i.giro < 0 && Math.abs(d.giro) > 0.08 && at.vel < -0.5, { d: d.giro, i: i.giro, vel: at.vel });
  // contra un carro parado, unos cuadros después del golpe
  const u = await E(async (CAM) => {
    const g = window.__gye, H = window.__H, v = window.__m, o = [], h = 1.44, x = -7195.6, z = -9707.4; H.pon(v, x, z, h);
    const w = H.nuevo('m_chevrolet_aveo', x + Math.cos(h) * 26, z + Math.sin(h) * 26, h + Math.PI / 2); w.driver = null; w.keep = true;
    Object.assign(H.p, { t: 1, s: 0, b: false }); let max = 0; const s = await H.corre(6, () => { max = Math.max(max, v.impact || 0); return v.impact > 2; });
    for (const [n, t] of [[0, 'Choque'], [5, 'Choque, 0.1 s después'], [12, 'Choque, 0.3 s después'], [60, 'Un segundo y medio después']]) { H.p.t = 0; H.p.b = n > 5; await H.corre(n / 60); o.push({ r: H.como(v), u: H.hoja(v, CAM, 620, 520, t) }); }
    return { o, s, max, sigue: g.player.vehicle === v };
  }, CAM);
  u.o.forEach((q, k) => { guarda(`${pre}-7-choque${k}`, q.u); bien('choque ' + k, q.r); });
  if (!antes) check('chocó y sigue en la moto', u.max > 2 && u.sigue, { s: u.s, max: u.max });
} else if (parte === 'vistas') {
  const H0 = Math.atan2(-450 + 565, 24 - 53);
  await E(async (h) => { const g = window.__gye, H = window.__H, P = g.player; const v = (window.__m = H.nuevo('moto_', P.pos.x, P.pos.z, h)); H.sube(v); H.solo(); H.p.b = true; await H.listo(); window.__h = h; }, H0);
  for (const [vista, baja] of [['arriba', false], ['detras', true]]) for (const [n, q] of [['detenido', { seg: 0 }], ['andando', { seg: 2.2 }], ['curva', { seg: 1.4, s: 0.8 }], ['frena', { seg: 2, b: 1 }]]) {
    const r = await E(async ([baja, q]) => {
      const g = window.__gye, H = window.__H, v = window.__m; g.setView(baja); H.pon(v, 53, -565, window.__h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(2.5);
      if (q.seg) { H.pon(v, 53, -565, window.__h); Object.assign(H.p, { t: 1, b: false }); await H.corre(q.seg); if (q.s) { H.p.s = q.s; H.p.t = 0.5; await H.corre(0.6); } if (q.b) { H.p.t = 0; H.p.b = true; await H.corre(0.3); } }
      return H.como(v);
    }, [baja, q]);
    bien(`${vista} ${n}`, r); await foto(`${pre}-${vista}-${n}`);
  }
} else if (parte === 'tunel') { // entra manejando al más corto y se detiene en la mitad
  for (const [vista, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async (baja) => {
      const g = window.__gye, H = window.__H, P = g.player, el = g.elevated, p = el.paths.filter((q) => q.kind === 't').sort((a, b) => a.sB - a.sA - b.sB + b.sA)[0];
      const S = el.samples(p, Math.max(0, p.sA - 5), Math.min(p.L, p.sB + 5), 3).map((q) => [q.x, q.z]), h = Math.atan2(S[1][1] - S[0][1], S[1][0] - S[0][0]);
      if (window.__m) { P.vehicle = null; g.traffic.removeVehicle(window.__m); } P.pos.x = S[0][0]; P.pos.z = S[0][1]; P.mesh.visible = true;
      const v = (window.__m = H.nuevo('moto_', S[0][0], S[0][1], h)); H.sube(v); H.solo(); g.setView(baja); H.p.piloto = null; H.r = null; Object.assign(H.p, { t: 0, s: 0, b: true }); await H.listo();
      H.pon(v, S[0][0], S[0][1], h); await H.corre(0.8); H.p.b = false; H.r = H.trazo(S); H.piloto(14); await H.corre(40, () => H.r.i / H.r.P.length >= 0.5);
      const capas = (o) => { const q = new Set(); o.traverse((m) => m.isMesh && q.add(m.layers.mask)); return [...q].join(); };
      return { ...H.como(v), moto: capas(v.mesh.userData.body), suyas: capas(P.mesh), lift: v.lift, n: p.n, i: H.r.i / H.r.P.length };
    }, baja);
    bien(`túnel ${vista}`, r); if (!antes) check(`túnel ${vista}: adentro, y se dibuja junto con la moto`, r.moto === r.suyas && r.lift < -1.5, r); await foto(`${pre}-${vista}`);
  }
} else if (parte === 'sube') {
  for (const lado of [-1, 1]) for (const baja of [true, false]) {
    if (lado > 0 && !baja) continue;
    const r = await E(async ([lado, baja]) => {
      const g = window.__gye, H = window.__H, P = g.player, h = 1.2; const x = 53, z = -565;
      for (const w of [...g.traffic.vehicles]) if (w !== g.ownCar) { if (P.vehicle === w) P.vehicle = null; g.traffic.removeVehicle(w); }
      P.vehicle = null; P.entering = null; P.mesh.visible = true; H.solo(); const v = (window.__m = H.nuevo('moto_', x, z, h)); v.locked = false; v.driver = null; v.keep = true; v.fuel = 1; g.setView(baja); H.p.b = false;
      P.pos.x = x + 0.2 * Math.cos(h) - lado * 2 * Math.sin(h); P.pos.z = z + 0.2 * Math.sin(h) + lado * 2 * Math.cos(h); P.heading = Math.atan2(z - P.pos.z, x - P.pos.x); await H.listo();
      const T = [], cam = baja ? [[-2.8, lado * -3.0, 1.7, 0.85, 34]] : [[-3, -2.5, 6, 0.8, 26]], tira = (t) => T.push(H.hoja(v, cam, 360, 400, t));
      const una = async (seg, nom, fin) => { for (let i = 0; i <= seg * 60; i++) { if (i % 7 === 0) tira(`${nom} ${(i / 60).toFixed(2)} s`); await H.corre(1 / 60); if (fin && fin()) { tira(`${nom} ${(i / 60).toFixed(2)} s, listo`); break; } } };
      P.near = v; const st = P.toggleCar(true); await una(5, 'sube', () => P.vehicle === v); const dentro = P.vehicle === v; const c = H.como(v); await una(0.4, 'sentado'); H.p.b = true; await H.corre(0.6);
      const off = P.toggleCar(true); await una(1.8, 'baja'); await H.corre(1);
      const m = P.mesh; return { T, st, off, dentro, c, fuera: !P.vehicle && m.visible && !m.userData.board, giro: [m.rotation.x, m.rotation.z], e: m.scale.x / (m.userData.baseScale * g.gente.k), capas: m.children.length };
    }, [lado, baja]);
    const nom = `${pre}-${lado < 0 ? 'izq' : 'der'}-${baja ? 'cerca' : 'arriba'}`;
    const u = await E(async (T) => { const cols = 7, c = document.createElement('canvas'), I = await Promise.all(T.map((t) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = t; }))); c.width = cols * 360; c.height = Math.ceil(I.length / cols) * 400; const x = c.getContext('2d'); I.forEach((i, k) => x.drawImage(i, (k % cols) * 360, Math.floor(k / cols) * 400)); return c.toDataURL('image/jpeg', 0.85); }, r.T);
    guarda(nom, u); delete r.T;
    if (antes) nota(nom, r); else { check(`${nom}: sube y se queda a la vista`, r.dentro && r.c.el && !r.c.muñeco, r); check(`${nom}: baja y queda de pie, de su tamaño`, r.fuera && Math.abs(r.giro[0]) + Math.abs(r.giro[1]) < 0.01 && Math.abs(r.e - 1) < 0.03, r); }
  }
} else if (parte === 'rend') { // en la misma página y alternados: con él, y con el muñeco de antes
  for (const [n, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async (baja) => {
      const g = window.__gye, H = window.__H, P = g.player, v = (window.__m ||= H.nuevo('moto_', 53, -565, 1.8)); H.sube(v); Object.assign(H.p, { t: 0, s: 0, b: true }); g.setView(baja); H.solo(); await H.listo();
      const gl = g.renderer.getContext(), px = new Uint8Array(4), i = g.renderer.info, m = P.mesh, rd = v.mesh.userData.rider, R = {}; i.autoReset = false; let modo = 'él';
      const fija = (o, f) => { let q = o.visible; Object.defineProperty(o, 'visible', { configurable: true, get: () => (modo === 'él' ? q : f), set: (x) => { q = x; } }); return () => { delete o.visible; o.visible = q; }; };
      const quita = [fija(m, false), fija(rd, true)];
      for (let k = 0; k < 40; k++) { modo = k % 2 ? 'muñeco' : 'él'; const q = (R[modo] ||= { T: [], J: [], calls: 0, tris: 0 }); window.__ver = false; let t = window.__reloj(); window.__tick(); q.J.push(window.__reloj() - t); window.__ver = true; i.reset(); t = window.__reloj(); window.__tick(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (k > 3) q.T.push(window.__reloj() - t); q.calls = Math.max(q.calls, i.render.calls); q.tris = Math.max(q.tris, i.render.triangles); }
      for (const f of quita) f(); window.__ver = false; i.autoReset = true; const med = (l) => l.sort((a, b) => a - b)[l.length >> 1];
      return Object.fromEntries(Object.entries(R).map(([k, q]) => [k, { calls: q.calls, tris: q.tris, ms: Math.round(med(q.T)), js: +med(q.J).toFixed(2) }]));
    }, baja);
    nota(n, r); await foto(`${pre}-${n}`);
  }
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
res.fallas = fallas;
fs.writeFileSync(`${out}/${pre}.json`, JSON.stringify(res, r2, 1));
await browser.close();
console.log(fallas ? `=== ${fallas} fallas` : '=== todo bien');
process.exit(fallas && !antes ? 1 : 0);
