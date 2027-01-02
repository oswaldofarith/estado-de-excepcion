// El gusanito en Chromium con el reloj del juego.
// Uso (con el juego en BASE): node pipeline/shots-gusanito.mjs <carpeta> <parte> [tel] [hora]
//  lamina  quieto en la calle, de frente, de atrás y de los dos lados, de cerca y de lejos; la gente sentada; con quien maneja
//  maneja  tú en él: cómo sale, doblando con los vagones, en reversa, frenando, con las dos cámaras
//  choca   contra un carro con la cabeza y con un vagón; quemado y arreglado
//  loco    a lo loco un par de minutos: no se vuelca, ni se sueltan ni se enredan los vagones; tú te bajas y te vuelves a subir
//  calle   el juego solo: sale en el tráfico del barrio, lleno de gente, y da sus vueltas sin trabarse
//  musica  su canción suena a bordo y de cerca, la radio se calla y las luces van con ella
//  rend    cuánto cuesta dibujarlo, contra un bus articulado · panel  su ficha en Admin
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', parte = 'maneja', ...op] = process.argv.slice(2);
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
const BARRIO = '-2813,-72', AVENIDA = '53,-565';
const LUGAR = process.env.PARTE || (['maneja', 'loco', 'rend', 'musica', 'choca'].includes(parte) ? AVENIDA : BARRIO);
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
  // de cerca, desde (a, b, h) en metros del vehículo: adelante, a su derecha y hacia arriba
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
const pre = `gusanito-${tel ? 'tel' : 'pc'}-${parte}${hora >= 19 ? '-noche' : ''}`;
const ID = 'gusanito', NV = 3;
await E(() => {
  const g = window.__gye, H = window.__H;
  H.sinPatrullas = () => { g.police.spawnPatrol = () => null; for (const c of [...g.police.cars]) if (!c.keep) g.police.dropCar(c); };
  H.piezas = (v) => [v.mesh.userData.body, ...v.mesh.userData.vagones.map((q) => q.userData.body)];
  H.cerca = (v) => v.mesh.userData.vagones ? H.piezas(v).every((b) => b.userData.nivel === 0 && b.userData.gente && b.userData.gente.visible) : true;
  H.puestos = async (vs, n = 250) => { for (let k = 0; k < n; k++) { await H.corre(0.1); if (vs.every(H.cerca)) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  H.tris = (v) => { let n = 0; v.mesh.traverse((m) => { if (m.isMesh && m.visible) n += (m.geometry.index ? Math.min(m.geometry.index.count, m.geometry.drawRange.count) : m.geometry.attributes.position.count) / 3; }); return Math.round(n); };
  // cuánto se separa cada lanza de su gancho, cuánto doblan, a qué altura van sobre la calle y cuánto se hunde alguna rueda
  H.tren = (v) => {
    const T = v.t.tren; let x = v.pos.x - Math.cos(v.heading) * T.gancho, z = v.pos.z - Math.sin(v.heading) * T.gancho, e = 0;
    for (const r of v.vagones) { e = Math.max(e, Math.hypot(r.ex + Math.cos(r.h) * T.ojo - x, r.ez + Math.sin(r.h) * T.ojo - z)); x = r.ex - Math.cos(r.h) * T.atras; z = r.ez - Math.sin(r.h) * T.atras; }
    return { gancho: e, rel: v.vagones.map((r) => +r.rel.toFixed(2)), piso: v.vagones.map((r) => +(r.alto - g.suelo.groundY(r.ex, r.ez, r.alto)).toFixed(3)), pitch: v.vagones.map((r) => +r.pitch.toFixed(3)), vs: v.vagones.map((r) => +r.vs.toFixed(2)) };
  };
  // el tren entero a la vista: el centro de la toma va en el medio del tren
  H.medio = (v) => { const r = v.vagones, q = [v.pos, ...r], n = q.length; return { pos: { x: q.reduce((s, p) => s + p.x, 0) / n, z: q.reduce((s, p) => s + p.z, 0) / n }, heading: v.heading, mesh: v.mesh }; };
  H.noche = (h) => { g.daynight.hour = h; g.daynight.apply(); };
  H.prepara = async (x, z, h, chofer = 'ai') => {
    g.setView(true); H.sinPatrullas(); H.pon(g.ownCar, x + 4000, z, h); H.solo();
    const v = (window.__m = H.nuevo('gusanito', x, z, h)); v.keep = true;
    if (chofer === 'yo') H.sube(v); else { v.driver = chofer; const u = g.traffic.updateAI; g.traffic.updateAI = function (q, ...r) { return q === v ? true : u.call(this, q, ...r); }; g.player.pos.x = x - Math.cos(h) * 6 + Math.sin(h) * 5; g.player.pos.z = z - Math.sin(h) * 6 - Math.cos(h) * 5; }
    H.p = { t: 0, s: 0, b: true }; await H.listo(); return H.puestos([v]);
  };
});
const W = tel ? 390 : 1280, H0 = Math.atan2(-450 + 565, 24 - 53);
const casa = await E(() => { const c = window.__gye.ownCar; return [c.pos.x, c.pos.z, c.heading]; });

if (parte === 'lamina') {
  const r = await E(async ([W, c]) => {
    const g = window.__gye, H = window.__H, o = {}, S = {}; o.listo = await H.prepara(...c); const v = window.__m; await H.corre(1.5); g.player.mesh.visible = false;
    o.tren = H.tren(v); o.tris = H.tris(v); const q = H.medio(v), w = W, h = W * 0.5625;
    S.entero = H.hoja(q, [[11, -9, 3.2, 0.9, 50]], w, h); S.entero2 = H.hoja(q, [[-10, 9.5, 3.4, 0.9, 50]], w, h); S.lado = H.hoja(q, [[0.01, -16, 1.6, 1.0, 34]], w, h * 0.7); S.derecha = H.hoja(q, [[0.01, 16, 1.6, 1.0, 34]], w, h * 0.7);
    S.frente = H.hoja(v, [[6.5, -3.4, 1.7, 1.05, 32], [7.5, 0.01, 1.5, 1.1, 22]], w / 2, h * 0.75); S.arriba = H.hoja(q, [[-2, 3, 22, 0.5, 44]], w, h);
    const r = v.vagones[1], g1 = { pos: { x: r.x, z: r.z }, heading: r.h, mesh: v.mesh }; S.gente = H.hoja(g1, [[1.2, -4.6, 1.9, 1.15, 40], [-0.5, 4.4, 1.5, 1.15, 40]], w / 2, h * 0.75);
    S.chofer = H.hoja(v, [[1.2, -3.2, 1.7, 1.15, 40], [2.6, -2.2, 1.6, 1.1, 42]], w / 2, h * 0.75); o.chofer = !!(v.mesh.userData.body.userData.chofer && v.mesh.userData.body.userData.chofer.visible);
    g.player.pos.x += 90; for (let k = 0; k < 40 && H.piezas(v)[0].userData.nivel !== 1; k++) await H.corre(0.25); o.lejos = [H.piezas(v).map((b) => b.userData.nivel), H.tris(v)]; S.lejos = H.hoja(q, [[22, -20, 5, 1, 26]], w, h); return { o, S };
  }, [W, casa]);
  for (const [k, u] of Object.entries(r.S)) guarda(`${pre}-${k}`, u);
  const o = r.o;
  check('sale con su modelo, sus vagones y su gente', o.listo && o.tren.rel.length === NV, o);
  check('los vagones pisan la calle y van enganchados', o.tren.gancho < 0.03 && o.tren.piso.every((y) => Math.abs(y) < 0.06), o.tren);
  check('con su chofer', o.chofer);
  check('de lejos, el liviano', o.lejos[0].every((n) => n === 1) && o.lejos[1] < 30000, o.lejos);
} else if (parte === 'maneja') {
  const ok = await E(async (h) => window.__H.prepara(53, -565, h, 'yo'), H0);
  check('tú en él, con su modelo', ok);
  // desde parado, lleno: cuánto tarda y qué tan parejo van los vagones
  for (const gente of [33, 1]) {
    const r = await E(async ([h, gente]) => {
      const g = window.__gye, H = window.__H, v = window.__m, o = { gente, ficha: null }; if (g.adminPrefs && g.adminPrefs.ficha) o.hay = true;
      H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(2); Object.assign(H.p, { t: 1, b: false }); let m = 0; await H.corre(9, (_, t) => { m = Math.max(m, v.absSpeed * 3.6); if (!o.a30 && m > 30) o.a30 = t; if (!o.a50 && m > 50) o.a50 = t; return m > 62; }); o.max = m; o.tren = H.tren(v); return o;
    }, [H0, gente]);
    if (gente === 33) check('lleno sale con ganas y los vagones lo siguen', r.a50 && r.a50 < 6 && r.tren.gancho < 0.05, r);
  }
  for (const [vista, baja] of [['arriba', false], ['detras', true]]) { await E(async ([b, h]) => { const H = window.__H, v = window.__m; window.__gye.setView(b); H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(2.5); Object.assign(H.p, { t: 0.7, s: 0, b: false }); await H.corre(2.2); }, [baja, H0]); await foto(`${pre}-${vista}`); }
  const d = await E(async ([h, W]) => {
    const g = window.__gye, H = window.__H, v = window.__m, S = {}, o = { rel: 0, gancho: 0, up: 1 }; const mira = () => { const t = H.tren(v); o.rel = Math.max(o.rel, ...t.rel.map(Math.abs)); o.gancho = Math.max(o.gancho, t.gancho); o.up = Math.min(o.up, v.fis ? v.fis.up : 1); };
    H.pon(v, 53, -565, h); g.setView(true); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(1.5); Object.assign(H.p, { t: 0.55, s: 0, b: false }); await H.corre(1.6, mira); H.p.s = -0.75; await H.corre(2.0, mira); o.doblando = H.tren(v); o.vel = v.speed * 3.6;
    S.doblando = H.hoja(H.medio(v), [[6, -12, 7, 0.6, 50]], W, W * 0.5625); S['doblando-arriba'] = H.hoja(H.medio(v), [[-1, 1, 21, 0.5, 46]], W, W * 0.5625); return { o, S };
  }, [H0, W]);
  for (const [k, u] of Object.entries(d.S)) guarda(`${pre}-${k}`, u); await foto(`${pre}-doblando-juego`);
  check('dobla con los vagones detrás, enganchados y sin cruzarse', d.o.gancho < 0.05 && d.o.rel > 0.1 && d.o.rel < 1.13 && d.o.up > 0.85, d.o);
  const a = await E(async ([h, W]) => {
    const g = window.__gye, H = window.__H, v = window.__m, o = { rel: 0 }; H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(1.5); const [x, z] = [v.pos.x, v.pos.z]; Object.assign(H.p, { t: -0.7, s: 0, b: false }); await H.corre(5, () => { o.rel = Math.max(o.rel, ...H.tren(v).rel.map(Math.abs)); }); o.atras = Math.hypot(v.pos.x - x, v.pos.z - z); o.tren = H.tren(v); o.u = H.hoja(H.medio(v), [[8, -11, 6, 0.6, 50]], W, W * 0.5625); return o;
  }, [H0, W]);
  guarda(`${pre}-reversa`, a.u); delete a.u; check('en reversa no se cruza', a.atras > 5 && a.rel < 0.6, a);
  const f = await E(async (h) => { const H = window.__H, v = window.__m, o = { rel: 0, max: 0 }; H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(1.5); Object.assign(H.p, { t: 1, s: 0, b: false }); await H.corre(8, () => { o.max = Math.max(o.max, v.speed * 3.6); return v.speed > 13; }); const [x, z] = [v.pos.x, v.pos.z]; Object.assign(H.p, { t: -1 }); o.s = await H.corre(6, () => { o.rel = Math.max(o.rel, ...H.tren(v).rel.map(Math.abs)); return v.speed < 0.3; }); o.m = Math.hypot(v.pos.x - x, v.pos.z - z); return o; }, H0);
  check('frena con todo el peso atrás', f.max > 35 && f.m < 24, f);
} else if (parte === 'choca') {
  await E(async (h) => window.__H.prepara(53, -565, h, 'yo'), H0);
  const r = await E(async ([h, W]) => {
    const g = window.__gye, H = window.__H, v = window.__m, o = {}, S = {}, co = Math.cos(h), si = Math.sin(h); g.damage.off = false;
    H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(1.5); const c = H.nuevo('m_chevrolet_aveo', 53 + co * 16, -565 + si * 16, h + 1.2); await H.corre(1); Object.assign(H.p, { t: 1, b: false }); const cx = c.pos.x, cz = c.pos.z;
    o.up = 1; o.rel = 0; o.gancho = 0; await H.corre(4, () => { const t = H.tren(v); o.up = Math.min(o.up, v.fis ? v.fis.up : 1); o.rel = Math.max(o.rel, ...t.rel.map(Math.abs)); o.gancho = Math.max(o.gancho, t.gancho); }); o.corrio = Math.hypot(c.pos.x - cx, c.pos.z - cz); o.dent = !!v.mesh.userData.body.userData.dentGeo; o.dano = v.damage; S.choque = H.hoja(v, [[7, -6, 2.6, 0.9, 44]], W, W * 0.5625);
    // un carro parado justo donde va a barrer el vagón: no lo atraviesa
    g.traffic.removeVehicle(c); g.damage.repair(v); H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(1.5); const r = v.vagones[1], d = H.nuevo('m_chevrolet_aveo', r.x + co * 9 - si * 2.25, r.z + si * 9 + co * 2.25, h); await H.corre(0.5); const dx = d.pos.x, dz = d.pos.z; Object.assign(H.p, { t: 0.6, s: 0.5, b: false }); let dm = 9; await H.corre(4, () => { for (const q of v.vagones) dm = Math.min(dm, Math.hypot(q.x - d.pos.x, q.z - d.pos.z)); }); o.barre = Math.hypot(d.pos.x - dx, d.pos.z - dz); o.cerca = dm; S.barre = H.hoja(H.medio(v), [[4, 13, 8, 0.6, 50]], W, W * 0.5625); g.traffic.removeVehicle(d);
    H.pon(v, 53, -565, h); await H.corre(1); g.damage.char(v); await H.corre(1); S.quemado = H.hoja(H.medio(v), [[11, -9, 3.2, 0.9, 50]], W, W * 0.5625); o.gente = H.piezas(v).some((b) => b.userData.gente && b.userData.gente.visible); v.burnt = false; v.fire = null; v.dead = false; g.damage.repair(v); await H.corre(1); S.arreglado = H.hoja(H.medio(v), [[11, -9, 3.2, 0.9, 50]], W, W * 0.5625); o.focos = H.piezas(v).every((b) => b.userData.focos.every((m) => m.visible)); return { o, S };
  }, [H0, W]);
  for (const [k, u] of Object.entries(r.S)) guarda(`${pre}-${k}`, u);
  check('choca de frente: empuja al otro, no se enreda ni se voltea', r.o.corrio > 0.3 && r.o.up > 0.8 && r.o.rel < 1.13 && r.o.gancho < 0.05, r.o);
  check('quemado se queda sin gente ni luces, y arreglado vuelve', !r.o.gente && r.o.focos, r.o);
} else if (parte === 'loco') {
  check('con su modelo', await E(async (h) => window.__H.prepara(53, -565, h, 'yo'), H0));
  const q = await E(async () => { const H = window.__H, v = window.__m, o = { x: v.pos.x, z: v.pos.z, up: 1 }; Object.assign(H.p, { t: 0, s: 0, b: false }); await H.corre(3); await H.corre(20, () => { o.up = Math.min(o.up, v.fis ? v.fis.up : 1); }); return { up: o.up, camina: Math.hypot(v.pos.x - o.x, v.pos.z - o.z), fisica: !!v.fis }; });
  check('quieto, ni camina ni se ladea', q.fisica && q.up > 0.98 && q.camina < 1.5, q);
  const r = await E(async () => {
    const g = window.__gye, H = window.__H, v = window.__m; let sem = 7, t = 0, s = 0, b = false, k = 0; const az = () => (sem = (sem * 16807) % 2147483647) / 2147483647, o = { up: 1, vuelco: 0, max: 0, sano: true, gancho: 0, rel: 0, vuela: 0, hunde: 0, salta: 0 }; let ant = null;
    H.p.piloto = (v, dt) => { if ((k -= dt) <= 0) { k = 0.3 + az() * 1.4; t = az() < 0.72 ? 1 : -1; s = az() * 2 - 1; b = az() < 0.12; } return { t, s, b }; };
    await H.corre(130, () => {
      if (v.damage > 0.5) { if (v.fire && typeof v.fire === 'object') { g.damage.burning.delete(v); v.fire = null; } v.burnt = false; g.damage.repair(v); v.willBurn = false; } v.fuel = 1; g.player.health = 100;
      const u = v.fis ? v.fis.up : 1, T = H.tren(v); o.up = Math.min(o.up, u); if (u < 0.35) o.vuelco += 1 / 60; o.max = Math.max(o.max, v.absSpeed * 3.6); o.gancho = Math.max(o.gancho, T.gancho); o.rel = Math.max(o.rel, ...T.rel.map(Math.abs)); o.vuela = Math.max(o.vuela, ...T.piso); o.hunde = Math.min(o.hunde, ...T.piso);
      const P = v.vagones.map((r) => [r.x, r.z]); const C = [v.pos.x, v.pos.z]; if (ant) { const m = Math.hypot(C[0] - ant.C[0], C[1] - ant.C[1]); o.saltaCabeza = Math.max(o.saltaCabeza || 0, m); if (m < 0.5) P.forEach((p, i) => { const d = Math.hypot(p[0] - ant[i][0], p[1] - ant[i][1]); if (d > o.salta) { o.salta = d; o.como = { i, rel: T.rel, toca: v.vagones.map((r) => +r.toca.toFixed(2)), vel: v.speed }; } }); } P.C = C; ant = P; o.sano = o.sano && v.vagones.every((r) => [r.x, r.z, r.h, r.alto].every(Number.isFinite)); return !g.player.vehicle;
    });
    H.p.piloto = null; o.dentro = g.player.vehicle === v; return o;
  });
  check('dos minutos a lo loco: no se vuelca, ni se sueltan, ni vuelan, ni se enredan', r.dentro && r.sano && r.vuelco < 0.5 && r.max > 35 && r.gancho < 0.05 && r.rel < 1.13 && r.salta < 1.6, r); await foto(`${pre}-fin`);
  const b = await E(async ([h, W]) => {
    const g = window.__gye, H = window.__H, P = g.player, v = window.__m, o = {}; Object.assign(H.p, { t: 0, s: 0, b: true }); H.pon(v, 53, -565, h); g.setView(true); await H.corre(2.5); H.p.b = false; await H.corre(0.5); o.v = H.hoja(v, [[1.4, -3.4, 1.8, 1.1, 42], [3.0, -2.4, 1.7, 1.1, 42]], W / 2, W * 0.42); o.sentado = P.mesh.visible;
    P.toggleCar(true); await H.corre(0.6); o.u = H.hoja(v, [[2.2, -4.6, 2.0, 1.0, 40]], W, W * 0.5625); await H.corre(2.5); o.baja = !P.vehicle && P.mesh.visible; o.lejos = Math.hypot(P.pos.x - v.pos.x, P.pos.z - v.pos.z); P.toggleCar(true); let sube = -1; await H.corre(8, (_, t) => { if (P.vehicle === v) { sube = t; return true; } return false; }); o.sube = sube; await H.corre(1.5); o.dentro = P.vehicle === v; return o;
  }, [H0, W]);
  guarda(`${pre}-baja`, b.u); guarda(`${pre}-sentado`, b.v); delete b.u; delete b.v;
  check('te ves sentado, te bajas junto a él y te vuelves a subir', b.sentado && b.baja && b.lejos > 0.8 && b.lejos < 3.6 && b.dentro, b);
} else if (parte === 'calle') {
  const r = await E(async ([tel, W]) => {
    const g = window.__gye, H = window.__H, P = g.player, T = g.traffic, S = {}, o = {}; P.vehicle = null; P.mesh.visible = true; g.setView(true); await H.listo(); H.sinPatrullas(); g.damage.off = false;
    for (const v of T.vehicles.filter((q) => q.type === 'gusanito')) T.removeVehicle(v);
    const [x, z] = [P.pos.x, P.pos.z]; let v = null; for (let k = 0; k < 400 && !v; k++) { T.spawnGusanito(P.pos.x, P.pos.z); v = T.vehicles.find((q) => q.type === 'gusanito'); } o.sale = !!v; if (!v) return { o, S };
    o.solo = T.spawnGusanito(P.pos.x, P.pos.z) ? T.vehicles.filter((q) => q.type === 'gusanito').length : 1; window.__m = v; v.keep = true;
    const pega = () => { const h = v.heading; P.pos.x = v.pos.x - Math.cos(h) * 9 + Math.sin(h) * 6; P.pos.z = v.pos.z - Math.sin(h) * 9 - Math.cos(h) * 6; P.heading = h; P.health = 100; }; pega(); await H.listo(); o.listo = await H.puestos([v], 120);
    Object.assign(o, { d: 0, quieto: 0, peor: 0, max: 0, rel: 0, gancho: 0, hunde: 0, vuela: 0, abollado: 0, giros: 0 }); let a = [v.pos.x, v.pos.z], q = 0, h0 = v.heading, foto = 0;
    await H.corre(150, (_, t) => { pega(); const e = H.tren(v); o.d += Math.hypot(v.pos.x - a[0], v.pos.z - a[1]); a = [v.pos.x, v.pos.z]; if (v.absSpeed < 0.3) { q += 1 / 60; o.quieto += 1 / 60; o.peor = Math.max(o.peor, q); if (q > 12 && !S.trabado) { const b = v.ai && v.ai.blk, d = (k) => (k ? { t: k.type || k.t || typeof k, driver: k.driver, d: k.pos ? +Math.hypot(k.pos.x - v.pos.x, k.pos.z - v.pos.z).toFixed(1) : 0, suyo: k.ai && k.ai.blk ? k.ai.blk.type || 'otro' : null, stuck: k.ai && k.ai.stuck } : null); o.porque = { blk: d(b), pega: d(v.ai && v.ai.pega), rel: e.rel, calle: v.ai && v.ai.edge && v.ai.edge.name, en: [v.pos.x, v.pos.z] }; S.trabado = H.hoja(H.medio(v), [[-3, 4, 24, 0.5, 50]], W, W * 0.5625); } } else q = 0; o.max = Math.max(o.max, v.absSpeed); const m = Math.max(...e.rel.map(Math.abs)); o.rel = Math.max(o.rel, m); o.gancho = Math.max(o.gancho, e.gancho); o.hunde = Math.min(o.hunde, ...e.piso); o.vuela = Math.max(o.vuela, ...e.piso); if (Math.abs(H.ang(h0, v.heading)) > 1.2) { o.giros++; h0 = v.heading; } if (m > 0.45 && !S.doblando) { S.doblando = H.hoja(H.medio(v), [[4, -12, 8, 0.6, 52]], W, W * 0.5625); } return !T.vehicles.includes(v); });
    o.sigue = T.vehicles.includes(v); S.andando = H.hoja(H.medio(v), [[11, -7, 3.2, 0.9, 52]], W, W * 0.5625); return { o, S };
  }, [tel, W]);
  for (const [k, u] of Object.entries(r.S)) guarda(`${pre}-${k}`, u);
  check('el tráfico lo saca, uno a la vez, con su gente', r.o.sale && r.o.solo === 1 && r.o.listo, r.o);
  check('pasea por el barrio sin trabarse y dobla las esquinas', r.o.sigue && r.o.d > 250 && r.o.peor < 40 && r.o.rel < 1.13 && r.o.gancho < 0.05, r.o);
  await foto(`${pre}-detras`); await E(async () => { const g = window.__gye, H = window.__H; g.setView(false); await H.corre(6, () => { const v = window.__m, P = g.player; P.pos.x = v.pos.x - Math.cos(v.heading) * 9; P.pos.z = v.pos.z - Math.sin(v.heading) * 9; }); }); await foto(`${pre}-arriba`);
  const n = await E(() => { const g = window.__gye, T = g.traffic, P = g.player; T.removeVehicle(window.__m); let n = 0, otros = 0; for (let i = 0; i < 1500; i++) { const a = T.vehicles.length; T.spawnCar(P.pos.x, P.pos.z); if (T.vehicles.length > a) { const v = T.vehicles[T.vehicles.length - 1]; if (v.type === 'gusanito') n++; else otros++; T.removeVehicle(v); } } return { n, otros, hora: g.daynight.hour }; });
  check(hora > 15 ? 'de tarde y de noche sale solo, pocas veces' : 'de mañana no sale', hora > 15 ? n.n > 3 && n.n < n.otros * 0.08 : n.n === 0, n);
} else if (parte === 'musica') {
  check('tú en él', await E(async (h) => window.__H.prepara(53, -565, h, 'yo'), H0));
  const r = await E(async () => {
    const g = window.__gye, H = window.__H, G = g.sound.ambiente.gusanito, o = {}, v = window.__m, espera = (ms) => new Promise((r) => setTimeout(r, ms)); o.estado = g.sound.ctx && g.sound.ctx.state;
    for (let k = 0; k < 80 && !G.s; k++) { await H.corre(0.2); await espera(150); } o.suena = !!G.s; o.abordo = G.s && G.s.abordo; await H.corre(2); await espera(1500); await H.corre(0.5); o.vol = G.s && G.s.g.gain.value; o.radio = !!(g.radio.cur || g.radio.playing || g.radio.on); o.radioEstado = Object.keys(g.radio).filter((k) => typeof g.radio[k] !== 'object').map((k) => [k, String(g.radio[k]).slice(0, 30)]).slice(0, 20);
    const P = g.player; P.toggleCar(true); await H.corre(3.5); await espera(600); await H.corre(0.5); o.abajo = !P.vehicle; o.afuera = G.s ? { abordo: G.s.abordo, near: G.near, lp: G.s.lp.frequency.value } : null;
    P.pos.x = v.pos.x + 45; P.pos.z = v.pos.z; await H.corre(2); await espera(1500); await H.corre(0.5); o.a45 = G.s ? { near: G.near, lp: G.s.lp.frequency.value, vol: G.s.g.gain.value } : null; P.pos.x = v.pos.x + 160; await H.corre(3); o.lejos = !G.s; return o;
  });
  check('a bordo suena su canción', r.suena && r.abordo && r.vol > 0.3, r); check('al bajarte sigue sonando desde el gusanito, más lejos se apaga', r.afuera && !r.afuera.abordo && r.a45 && r.a45.near < r.afuera.near && r.lejos, r);
} else if (parte === 'rend') {
  for (const [n, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async (baja) => {
      const g = window.__gye, H = window.__H, h = 1.8, x = 53, z = -565, R = {}, i = g.renderer.info, gl = g.renderer.getContext(), px = new Uint8Array(4), med = (l) => l.sort((a, b) => a - b)[l.length >> 1], co = Math.cos(h), si = Math.sin(h);
      H.sinPatrullas(); H.pon(g.ownCar, x, z, h); H.sube(g.ownCar); g.setView(baja); Object.assign(H.p, { t: 0, s: 0, b: true }); if (!window.__V) { H.solo(); window.__V = { 'el articulado': H.nuevo('metro', x + 5, z, h), 'el gusanito': H.nuevo('gusanito', x + 5, z, h) }; for (const v of Object.values(window.__V)) { v.driver = 'gente'; v.keep = true; } await H.listo(); window.__p = await H.puestos([window.__V['el gusanito']]); }
      const V = window.__V, lejos = (v) => H.pon(v, x + 4000, z, h), mide = async (nom) => { const q = (R[nom] ||= { T: [], calls: 0, tris: 0 }); await H.corre(0.8); i.autoReset = false; for (let k = 0; k < 14; k++) { window.__ver = false; window.__tick(); window.__ver = true; i.reset(); const t = window.__reloj(); window.__tick(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (k > 1) q.T.push(window.__reloj() - t); q.calls = Math.max(q.calls, i.render.calls); q.tris = Math.max(q.tris, i.render.triangles); } window.__ver = false; i.autoReset = true; };
      Object.values(V).forEach(lejos); for (let vez = 0; vez < 2; vez++) { await mide('nada'); for (const [nom, v] of Object.entries(V)) { H.pon(v, x + co * 9 + si * 3.4, z + si * 9 - co * 3.4, h); await H.puestos([v], 60); await mide(nom); lejos(v); } }
      return Object.fromEntries(Object.entries(R).map(([k, q]) => [k, { calls: q.calls, tris: q.tris, ms: Math.round(med(q.T)) }]));
    }, baja);
    for (const [k, q] of Object.entries(r)) nota(`${n}, ${k}`, q);
    check(`${n}: no se dispara lo que cuesta`, r['el gusanito'].tris - r.nada.tris < 260000 && r['el gusanito'].calls - r.nada.calls < 90, r);
  }
} else if (parte === 'panel') {
  await E(async () => { window.__virt = false; window.__ver = true; });
  const r = await E(async (ID) => {
    const g = window.__gye, espera = (ms) => new Promise((r) => setTimeout(r, ms)); g.admin.open(); await espera(1500); const L = g.admin.items.filter((q) => q.type === ID), it = L[0]; if (!it) return { n: 0 }; g.admin.show(it, true); await espera(14000);
    const m = g.admin.model; let gente = 0, vag = 0; if (m) m.traverse((o) => { if (o.userData.gente) gente++; if (o.userData.vagones) vag = o.userData.vagones.length; }); return { n: L.length, cur: g.admin.cur && g.admin.cur.name, grupo: it.group, gente, vag, ficha: document.querySelector('#admin') ? document.querySelector('#admin').innerText.slice(0, 1500) : '' };
  }, ID);
  check('sale una vez, entre los hechos con Tripo, con sus vagones y su gente', r.n === 1 && /Tripo/.test(r.grupo) && r.vag === NV && r.gente === NV + 1, r);
  await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/${pre}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
res.fallas = fallas;
fs.writeFileSync(`${out}/${pre}.json`, JSON.stringify(res, r2, 1));
await browser.close();
console.log(fallas ? `=== ${fallas} fallas` : '=== todo bien');
process.exit(fallas ? 1 : 0);
