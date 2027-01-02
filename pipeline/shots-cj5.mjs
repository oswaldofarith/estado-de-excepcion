// El Jeep CJ-5 V8 de 1977 en Chromium con el reloj del juego (src/abierto.js, src/carmodels.js).
// Uso (con el juego en BASE): node pipeline/shots-cj5.mjs <carpeta> <parte> [tel] [hora]
//  fila    en piso plano, al lado del CJ-5 y del Swift: por los cuatro lados como en la lámina, con alguien del tráfico y contigo al volante, con
//          el timón girado y de lejos
//  bordo   te subes y te bajas, cuadro por cuadro, y cómo se ve todo desde arriba, desde atrás y por dentro
//  colores sus diez colores de fábrica · calle sale en el tráfico y se lo ve andando · maneja tú en él, con las dos cámaras
//  loma    sube una loma de tierra de verdad, al lado de lo que hace un Vitara (PARTE = x,z del sitio)
//  loco    a lo loco un minuto y quieto otro: no se vuelca solo · garitas entra y sale por varias urbanizaciones sin chocar
//  rend    cuánto cuesta dibujarlo, contra un Haval H6 y la D-Max · panel su ficha en Admin, con sus colores
import { chromium } from 'playwright';
import fs from 'node:fs';
import { COLORES } from '../src/colores.js';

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
const LUGAR = parte === 'calle' && process.env.PARTE ? process.env.PARTE : ['fila', 'bordo', 'panel', 'colores'].includes(parte) ? '-7195.6,-9707.4' : '53,-565';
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
const pre = `cj5-${tel ? 'tel' : 'pc'}-${parte}${hora >= 19 ? '-noche' : ''}${process.env.PARTE ? '-' + process.env.PARTE.replace(',', '_') : ''}`;
const ID = 'm_jeep_cj_5_v8', OTRO = 'm_toyota_land_cruiser_fj40', COLOR = '#f57c14', COLOTRO = '#5284a5';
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
  // el sitio más plano de esa misma calle, para compararlo con la lámina
  H.plano = (x, z, h) => { const y = g.suelo.groundY, co = Math.cos(h), si = Math.sin(h); let m = [9, x, z]; for (let k = -45; k <= 45; k += 1.5) { const a = x + co * k, b = z + si * k, q = [[-1.6, -0.8], [-1.6, 0.8], [1.6, -0.8], [1.6, 0.8], [0, -3], [0, 3]].map(([l, w]) => y(a + co * l - si * w, b + si * l + co * w)), d = Math.max(...q) - Math.min(...q) + Math.abs(k) * 1e-4; if (d < m[0]) m = [d, a, b]; } return m; };
  // cuánto le falta a cada llanta para tocar el piso (m): negativo, hundida
  H.llantas = (v) => { const r = v.mesh.userData.body.userData.wheels || []; return r.map((q) => { q.updateWorldMatrix(true, false); const e = q.matrixWorld.elements; return +(e[13] - 0.4 - g.suelo.groundY(e[12], e[14])).toFixed(3); }); };
  H.tris = (v) => { let n = 0; v.mesh.traverse((m) => { if (m.isMesh && m.visible) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return Math.round(n); };
});
if (parte === 'fila') {
  const r = await E(async ([ID, OTRO, COLOR, COLOTRO, X, Z, tel, y]) => {
    const g = window.__gye, H = window.__H, P = g.player, h = 1.44, co = Math.cos(h), si = Math.sin(h), S = {}, o = {}; g.setView(true); H.solo(); await H.listo(); H.sinPatrullas();
    for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) { v.keep = false; g.traffic.removeVehicle(v); } for (const c of [...g.police.cars]) g.police.dropCar(c);
    { const q = H.plano(X, Z, h); o.plano = q[0]; X = q[1]; Z = q[2]; } const en = (k) => [X - si * 3.0 * k, Z + co * 3.0 * k]; P.pos.x = X - co * 8; P.pos.z = Z - si * 8;
    const a = H.pinta(ID, COLOR, ...en(0), h); const V = [a, H.pinta(OTRO, COLOTRO, ...en(1), h), H.pinta('m_suzuki_swift', '#e9eae6', ...en(-1), h)], ud = () => a.mesh.userData.body.userData;
    o.listas = await H.puestos([a, V[1]]); await H.corre(1); o.pintura = ud().key; o.tris = V.map(H.tris); o.luces = !!(a.lights || a.glowR);
    const base = { pos: { x: X, z: Z }, heading: h, mesh: { position: { y: a.mesh.position.y } } }, w = tel ? 390 : 1280, F = [9, -5.5, 2.6, 0.5, 40];
    S.frente = H.hoja(base, [F], w, w * 0.5625); S.atras = H.hoja(base, [[-9, -5.5, 2.9, 0.5, 40]], w, w * 0.5625);
    for (const v of V.slice(1)) H.pon(v, X + 4000, Z, h); await H.corre(0.4);
    // como la lámina: de lejos y con campo cerrado, casi sin perspectiva
    const L = { frente: [34, 0.01, 0.95, 0.9, 3.7], atras: [-34, 0.01, 0.95, 0.9, 3.7], izquierda: [-0.2, -34, 0.95, 0.9, 6.2], derecha: [-0.2, 34, 0.95, 0.9, 6.2] };
    P.mesh.visible = false; // que nadie tape el carro
    for (const [k, c] of Object.entries(L)) S['lamina-' + k] = H.hoja(a, [c], w / 2, w * 0.36);
    P.mesh.visible = true;
    S.llantas = H.hoja(a, [[1.2, -3.4, 0.35, 0.3, 62], [-1.0, 3.4, 0.35, 0.3, 62]], w / 2, w * 0.32); // las cuatro en el piso
    o.ejes = H.llantas(a);
    // alguien del tráfico al volante
    a.driver = 'ai'; a.ai = { stuck: 0, wp: { x: a.pos.x, z: a.pos.z }, from: a.pos, to: a.pos, edge: { t: 'residential' } }; const u = g.traffic.updateAI; g.traffic.updateAI = function (q, ...r) { if (q === a) return true; return u.call(this, q, ...r); };
    for (let i = 0; i < 100 && !(ud().chofer && ud().chofer.visible); i++) { await H.corre(0.1); await new Promise((r) => setTimeout(r, 100)); } o.chofer = !!(ud().chofer && ud().chofer.visible);
    S.chofer = H.hoja(a, [[4.2, -3.6, 1.9, y, 32], [-4.0, -3.4, 2.5, y, 32]], w / 2, w * 0.4); S.chofer2 = H.hoja(a, [[0.01, -5, 1.5, 1.15, 26], [0.3, 3.6, 2.6, 1.05, 34]], w / 2, w * 0.4);
    a.driver = null; await H.corre(1); o.vacio = !(ud().chofer && ud().chofer.visible); g.traffic.updateAI = u;
    // tú al volante, derecho y con el timón girado a cada lado: giran las ruedas de adelante y el volante, y las manos van con él
    H.sube(a); const T = []; for (const s of [0, 1, -1]) {
      Object.assign(H.p, { t: 0, s, b: true }); await H.corre(0.9);
      T.push({ s, vis: P.mesh.visible, vuelta: +(ud().vuelta || 0).toFixed(2), ruedas: (ud().wheels || []).slice(0, 2).map((q) => { q.updateWorldMatrix(true, false); const e = q.matrixWorld.elements; return +H.ang(h, Math.atan2(e[2], e[0])).toFixed(2); }) });
      S[s ? (s > 0 ? 'timon-der' : 'timon-izq') : 'tu'] = H.hoja(a, [[4.2, -3.2, 1.8, y, 33], [-1.7, -0.75, 2.05, 1.3, 46]], w / 2, w * 0.4);
    }
    S.tu2 = H.hoja(a, [[-5.2, 0.4, 2.6, y, 32], [0.2, -0.3, 6.5, 0.8, 34]], w / 2, w * 0.4); o.timon = T; H.p.s = 0; P.vehicle = null; a.driver = null; P.mesh.visible = true; await H.corre(0.3);
    V.slice(1).forEach((v, i) => H.pon(v, ...en(i ? -1 : 1), h)); P.pos.x = X - co * 60; P.pos.z = Z - si * 60; await H.corre(1.5); o.lejos = [ud().level, !!a.mesh.userData.body.material.map, H.tris(a)]; S.lejos = H.hoja(base, [F], w, w * 0.5625);
    return { o, S };
  }, [ID, OTRO, COLOR, COLOTRO, X, Z, tel, 0.95]);
  for (const [n, u] of Object.entries(r.S)) guarda(`${pre}-${n}`, u);
  const o = r.o, [d, de, iz] = o.timon;
  check('sale con su modelo y en naranja', o.listas && !o.luces && o.pintura.includes(COLOR.slice(1)), o);
  check('liviano', o.tris[0] < 29000, o.tris);
  check('las cuatro llantas en el piso', o.ejes.length === 4 && o.ejes.every((q) => Math.abs(q) < 0.025), { ejes: o.ejes, plano: o.plano });
  check('el chofer del tráfico va sentado a la vista, y parado no hay nadie', o.chofer && o.vacio, o);
  check('tú vas a la vista y giran las ruedas y el volante', o.timon.every((q) => q.vis) && Math.abs(d.vuelta) < 0.05 && de.vuelta > 0.5 && iz.vuelta < -0.5 && de.ruedas[0] * iz.ruedas[0] < 0, o.timon);
  check('de lejos, la liviana con su mismo dibujo', o.lejos[0] !== 0 && o.lejos[1] && o.lejos[2] < 7000, o.lejos);
} else if (parte === 'bordo') {
  const r = await E(async ([ID, COLOR, X, Z, tel]) => {
    const g = window.__gye, H = window.__H, P = g.player, h = 1.44, o = {}, w = tel ? 390 : 400, S = []; g.setView(true); H.solo(); await H.listo(); H.sinPatrullas(); H.pon(g.ownCar, X + 4000, Z, h);
    for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) { v.keep = false; g.traffic.removeVehicle(v); } for (const c of [...g.police.cars]) g.police.dropCar(c);
    const v = H.pinta(ID, COLOR, X, Z, h), co = Math.cos(h), si = Math.sin(h); P.pos.x = X + si * 2.4; P.pos.z = Z - co * 2.4; o.puesto = await H.puestos([v]); v.fuel = 1; await H.corre(0.5);
    const serie = async (n, seg, fin) => { const c = document.createElement('canvas'), N = 12, cx = c.getContext('2d'); c.width = w * 4; c.height = w * 3; let t = 0; o[n] = []; H.p = { t: 0, s: 0, b: true };
      for (let i = 0; i < N; i++) { const im = new Image(); im.src = H.hoja(v, [[1.7, -4.3, 2.0, 0.95, 36]], w, w); await im.decode(); cx.drawImage(im, (i % 4) * w, Math.floor(i / 4) * w); o[n].push(P.mesh.visible); await H.corre(seg / N); t += seg / N; if (fin && fin()) { /* igual se completa la hoja */ } } return c.toDataURL('image/jpeg', 0.88); };
    P.toggleCar(true); for (let i = 0; i < 60 && !v.boarding; i++) await H.corre(0.05); o.u1 = await serie('sube', 2.4); await H.corre(1.5); o.dentro = P.vehicle === v; o.visto = P.mesh.visible;
    o.u2 = H.hoja(v, [[-5.5, 0.01, 2.6, 1.0, 34], [0.01, -0.2, 6, 0.8, 36], [1.5, -0.39, 1.75, 1.45, 42], [-0.9, -2.2, 1.7, 1.15, 44]], w, w);
    P.toggleCar(); o.u3 = await serie('baja', 1.5); await H.corre(1); o.fuera = !P.vehicle && P.mesh.visible; o.lejos = Math.hypot(P.pos.x - v.pos.x, P.pos.z - v.pos.z); return o;
  }, [ID, COLOR, X, Z, tel]);
  for (const [k, n] of [['u1', 'sube'], ['u2', 'dentro'], ['u3', 'baja']]) { guarda(`${pre}-${n}`, r[k]); delete r[k]; }
  check('te subes y quedas sentado a la vista', r.puesto && r.dentro && r.visto, r);
  check('no desapareces en ningún momento', [...r.sube, ...r.baja].every(Boolean), r);
  check('te bajas a su lado', r.fuera && r.lejos > 0.8 && r.lejos < 3.6, r);
} else if (parte === 'colores') {
  const r = await E(async ([ID, L, X, Z, tel]) => {
    const g = window.__gye, H = window.__H, P = g.player, h = 1.44, co = Math.cos(h), si = Math.sin(h); g.setView(true); H.solo(); await H.listo(); H.sinPatrullas(); H.pon(g.ownCar, X + 4000, Z, h);
    for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) { v.keep = false; g.traffic.removeVehicle(v); } for (const c of [...g.police.cars]) g.police.dropCar(c);
    P.pos.x = X - co * 9; P.pos.z = Z - si * 9; const V = L.map((c, i) => { const a = (i < 5 ? 2.4 : -2.4), b = ((i % 5) - 2) * 2.5; return H.pinta(ID, c, X + a * co - b * si, Z + a * si + b * co, h); });
    const listas = await H.puestos(V, 250), base = { pos: { x: X, z: Z }, heading: h, mesh: { position: { y: V[0].mesh.position.y } } }, w = tel ? 390 : 1280; await H.corre(1);
    return { listas: listas || V.every((v) => !!v.mesh.userData.body.material.map), niveles: V.map((v) => v.mesh.userData.body.userData.level), u: H.hoja(base, [[11, -6, 6.6, 0.3, 48]], w, w * 0.5625) };
  }, [ID, COLORES[ID].map((c) => c[1]), X, Z, tel]);
  guarda(`${pre}-todos`, r.u); check('los diez colores de fábrica, con su modelo', r.listas, r.niveles);
} else if (parte === 'loma') { // a fondo loma arriba, por la tierra, en el mismo sitio y uno después del otro
  const [cx, cz] = (process.env.PARTE || '-4460,-15500').split(',').map(Number);
  const r = await E(async ([ID, cx, cz]) => {
    const g = window.__gye, H = window.__H, P = g.player, alto = g.suelo.heightAt, S = [], o = { pend: [] }; H.sinPatrullas(); H.sube(g.ownCar); H.solo(); g.setView(true); Object.assign(H.p, { t: 0, s: 0, b: true });
    const va = async (x, z) => { const v = P.vehicle; for (let i = 0; i < 300; i++) { H.pon(v, x, z, v.heading); P.pos.x = x; P.pos.z = z; g.world.update(x, z); window.__tick(); await new Promise((r) => setTimeout(r, 40)); if (i > 15 && !g.world.pending) break; } };
    await va(cx, cz);
    for (let a = 0; a < 48; a++) for (let d = 60; d < 420; d += 12) { // tramos de 45 m que suben parejo, entre 45 y 92 %
      const u = (a * Math.PI) / 24, x = cx + Math.cos(u) * d, z = cz + Math.sin(u) * d; let gx = (alto(x + 6, z) - alto(x - 6, z)) / 12, gz = (alto(x, z + 6) - alto(x, z - 6)) / 12; const h = Math.atan2(gz, gx), H0 = alto(x, z); let mi = 9, ma = 0, y = H0;
      for (let k = 5; k <= 45; k += 5) { const q = alto(x + Math.cos(h) * k, z + Math.sin(h) * k), p = (q - y) / 5; y = q; mi = Math.min(mi, p); ma = Math.max(ma, p); } if (mi > 0.45 && ma < 0.92) S.push([x, z, h, mi, ma, (y - H0) / 45]);
    }
    o.sitios = S.length; S.sort((a, b) => b[5] - a[5]); o.R = [];
    for (const s of [...S.slice(0, 3), ...S.slice(3).filter((_, i, l) => i % Math.max(1, Math.floor(l.length / 3)) === 0).slice(0, 3)]) {
      const q = { pend: s[5] }; o.R.push(q);
      for (const [n, t] of [['cj5', ID], ['vitara', 'm_chevrolet_vitara'], ['swift', 'm_suzuki_swift']]) {
        const v = H.nuevo(t, s[0], s[1], s[2]); H.sube(v); H.solo(); await va(s[0], s[1]); H.pon(v, s[0], s[1], s[2]); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(1.2); const y0 = v.mesh.position.y; Object.assign(H.p, { t: 1, b: false }); let up = 1, imp = 0, m = 0;
        await H.corre(6, () => { up = Math.min(up, v.fis ? v.fis.up : 1); imp = Math.max(imp, v.impact || 0); m = Math.max(m, v.mesh.position.y - y0); v.fuel = 1; return m > 18; }); q[n] = [m, v.speed, up, imp]; if (n === 'cj5' && m > (o.mejor || 5)) { o.mejor = m; await H.puestos([v], 60); o.u = H.hoja(v, [[-7, -4.5, 1.6, 1, 46], [4, -7, 1.2, 1, 46]], 640, 460); H.p.t = 1; }
        H.p.t = 0; if (n === 'cj5') g.traffic.vehicles.forEach(() => {}); H.sube(g.ownCar); g.traffic.removeVehicle(v);
      }
    }
    return o;
  }, [ID, cx, cz]);
  if (r.u) guarda(`${pre}-sube`, r.u); delete r.u; nota('la loma', r); const L = r.R.filter((q) => q.cj5[3] < 0.5 && !(q.cj5[2] > 0.97 && q.cj5[0] < 0.05) && !(q.cj5[2] < 0.3 && q.vitara[2] < 0.3) && ['cj5', 'vitara', 'swift'].some((k) => q[k][0] > 0.05 || Math.abs(q[k][1]) > 0.05)), // sin contar donde cae en algo plano (un patio, una losa) y encerrado, hay un tronco, la ladera voltea a los dos o ninguno se mueve ni un paso
    su = (k) => L.reduce((s, q) => s + Math.max(0, q[k][0]), 0);
  check('hay lomas empinadas donde probar', r.sitios > 2 && L.length > 2, `${r.sitios} sitios, ${L.length} de ${r.R.length} probados valen`);
  check('sube por la tierra en todas', L.every((q) => q.cj5[0] > 5), L.map((q) => [q.pend, q.cj5[0]]));
  const E70 = L.filter((q) => q.pend > 0.7); if (E70.length) check('en las de más de 70 % sube y el Vitara se queda atrás', E70.reduce((s, q) => s + q.cj5[0] - q.vitara[0], 0) > 0, E70);
  check('y trepa mucho más que un Swift', su('cj5') > su('swift') * 1.5, { cj5: su('cj5'), vitara: su('vitara'), swift: su('swift') });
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
      return { r: { era, max, cerca: H.cerca(v), abollada: !!v.mesh.userData.body.userData.dentGeo, key: v.mesh.userData.body.userData.key }, u: H.hoja(v, [[5.2, -3.6, 1.8, 0.85, 38], [-5.2, 3.6, 2.4, 0.85, 38]], 620, 520) };
    }, [ID, baja]);
    if (!u) { check('sale sola en el tráfico', false, vista); break; }
    if (!baja) { guarda(`${pre}-cerca`, u.u); check('sale en el tráfico con su modelo, su conductor y andando', (u.r.cerca || u.r.abollada) && u.r.era === 'ai' && u.r.max > 3, u.r); } await foto(`${pre}-${vista}`);
  }
} else if (parte === 'maneja') {
  const H0 = Math.atan2(-450 + 565, 24 - 53);
  const ok = await E(async ([t, h]) => { const g = window.__gye, H = window.__H; H.sinPatrullas(); const v = (window.__m = H.nuevo(t, 53, -565, h)); H.sube(v); H.solo(); H.p = { t: 0, s: 0, b: true }; await H.listo(); return H.puestos([v]); }, [ID, H0]);
  check('con su modelo', ok);
  for (const [vista, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async ([baja, h]) => {
      const g = window.__gye, H = window.__H, v = window.__m, ang = () => (v.mesh.userData.body.userData.wheels || []).map((q) => { let s = ''; q.traverse((m) => { s += m.rotation.x.toFixed(3) + m.rotation.y.toFixed(3) + m.rotation.z.toFixed(3); }); return s; }).join();
      g.setView(baja); H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(2.5); const a = ang(); Object.assign(H.p, { t: 1, b: false }); await H.corre(1.1); const b = ang(); await H.corre(1.1); return { vel: v.speed, y: v.mesh.position.y, mia: g.player.vehicle === v, ruedas: (v.mesh.userData.body.userData.wheels || []).length, giran: a !== b, nombre: g.modelLabel ? g.modelLabel(v) : '' };
    }, [baja, H0]);
    check(`${vista}: se maneja y giran las ruedas`, r.mia && r.vel > 6 && r.ruedas === 4 && r.giran, r); await foto(`${pre}-${vista}`);
  }
} else if (parte === 'loco') {
  const H0 = Math.atan2(-450 + 565, 24 - 53);
  const ok = await E(async ([t, h]) => { const g = window.__gye, H = window.__H; H.sinPatrullas(); const v = (window.__m = H.nuevo(t, 53, -565, h)); H.sube(v); H.solo(); H.p = { t: 0, s: 0, b: true }; g.setView(true); await H.listo(); return H.puestos([v]); }, [ID, H0]);
  check('con su modelo', ok);
  const q = await E(async () => { // parado un minuto: no camina, no tiembla y no se ladea
    const H = window.__H, v = window.__m, o = { x: v.pos.x, z: v.pos.z, up: 1, y0: 9, y1: -9 }; Object.assign(H.p, { t: 0, s: 0, b: false }); await H.corre(3);
    await H.corre(60, () => { o.up = Math.min(o.up, v.fis ? v.fis.up : 1); const y = v.mesh.position.y; o.y0 = Math.min(o.y0, y); o.y1 = Math.max(o.y1, y); }); return { up: o.up, sube: o.y1 - o.y0, camina: Math.hypot(v.pos.x - o.x, v.pos.z - o.z), fisica: !!v.fis };
  });
  check('quieto un minuto, ni camina ni se ladea', q.fisica && q.up > 0.98 && q.sube < 0.04 && q.camina < 1.5, q);
  const r = await E(async () => { // volantazos al azar por las calles de alrededor, chocando con lo que toque
    const g = window.__gye, H = window.__H, v = window.__m; let sem = 7, t = 0, s = 0, b = false, k = 0; const az = () => (sem = (sem * 16807) % 2147483647) / 2147483647, o = { up: 1, vuelco: 0, max: 0, sano: true };
    H.p.piloto = (v, dt) => { if ((k -= dt) <= 0) { k = 0.3 + az() * 1.4; t = az() < 0.75 ? 1 : -1; s = az() * 2 - 1; b = az() < 0.12; } return { t, s, b }; };
    await H.corre(150, () => { if (v.damage > 0.5) { if (v.fire && typeof v.fire === 'object') { g.damage.burning.delete(v); v.fire = null; } v.burnt = false; g.damage.repair(v); v.willBurn = false; } v.fuel = 1; g.player.health = 100; const u = v.fis ? v.fis.up : 1; o.up = Math.min(o.up, u); if (u < 0.35) o.vuelco += 1 / 60; o.max = Math.max(o.max, v.absSpeed * 3.6); o.sano = o.sano && [v.pos.x, v.pos.z, v.y, v.heading].every(Number.isFinite); return !g.player.vehicle; });
    H.p.piloto = null; o.dentro = g.player.vehicle === v; o.fin = [v.pos.x, v.pos.z]; return o;
  });
  check('dos minutos y medio a lo loco y no se vuelca', r.dentro && r.sano && r.vuelco < 0.5 && r.max > 40, r);
  const b = await E(async (h) => { // tú te bajas y te vuelves a subir, con la tecla del juego
    const g = window.__gye, H = window.__H, P = g.player, v = window.__m, o = {}; Object.assign(H.p, { t: 0, s: 0, b: true }); H.pon(v, 53, -565, h); await H.corre(2.5); H.p.b = false; await H.corre(0.5);
    P.toggleCar(true); let abre = 0; await H.corre(0.7, () => { const d = v.mesh.userData.body.userData.doors || {}; for (const x of Object.values(d)) abre = Math.max(abre, Math.abs((x.g || x).rotation ? (x.g || x).rotation.y : 0)); }); o.u = H.hoja(v, [[2.6, -5.2, 2.0, 0.95, 40]], 760, 520); await H.corre(2.5, () => { const d = v.mesh.userData.body.userData.doors || {}; for (const x of Object.values(d)) abre = Math.max(abre, Math.abs((x.g || x).rotation ? (x.g || x).rotation.y : 0)); });
    o.abre = abre; o.baja = !P.vehicle && P.mesh.visible; o.lejos = Math.hypot(P.pos.x - v.pos.x, P.pos.z - v.pos.z); P.toggleCar(true); let sube = -1; await H.corre(8, (_, t) => { if (P.vehicle === v) { sube = t; return true; } return false; }); o.sube = sube; await H.corre(1.5); o.dentro = P.vehicle === v; o.v = H.hoja(v, [[3.6, -4.4, 1.9, 0.95, 38]], 760, 520); return o;
  }, H0);
  guarda(`${pre}-baja`, b.u); guarda(`${pre}-dentro`, b.v); delete b.u; delete b.v;
  check('te bajas junto a él y te vuelves a subir', b.baja && b.lejos > 0.8 && b.lejos < 3.6 && b.dentro, b);
  const s = await E(async (h) => { // la bocina y el motor: que el sonido propio esté puesto
    const g = window.__gye, H = window.__H, v = window.__m; Object.assign(H.p, { t: 1, s: 0, b: false }); H.pon(v, 53, -565, h); let a = 0; await H.corre(3, () => { a = Math.max(a, v.absSpeed); return a > 12; }); return { vel: a, snd: v.t.model && v.t.model.o.snd };
  }, H0);
  check('acelera con su propio sonido', s.vel > 8 && !!s.snd, s); await foto(`${pre}-anda`);
} else if (parte === 'garitas') {
  const L = await E(async () => { const g = window.__gye, H = window.__H; H.sinPatrullas(); H.sube(g.ownCar); H.solo(); await g.hud.ruta.load(); return Object.entries(g.landmarks.pos).filter(([k]) => /^garita/.test(k)).map(([k, q]) => [k, q[0], q[1]]); });
  nota('garitas del mapa', L.length); let hechas = 0;
  for (const [k, gx, gz] of L) {
    if (hechas >= 4) break;
    const r = await E(async ([t, k, gx, gz]) => {
      const g = window.__gye, H = window.__H, P = g.player, net = g.hud.ruta.net; let R = null;
      // la calle que pasa junto a la garita, de un lado al otro
      for (let i = 0; i < 16 && !R; i++) for (const lado of [8, 7, 9, 5, 11]) {
        const a = (i * Math.PI) / 8, b = a + (lado * Math.PI) / 8, q = net.route(gx + Math.cos(a) * 48, gz + Math.sin(a) * 48, gx + Math.cos(b) * 48, gz + Math.sin(b) * 48, 'car'); if (!q || q.len > 170 || q.len < 60) continue;
        const pts = []; for (let j = 0; j < q.pts.length; j += 2) pts.push([q.pts[j], q.pts[j + 1]]); const z = H.trazo(pts); let d = 1e9, en = 0; z.P.forEach((p, j) => { const e = Math.hypot(p[0] - gx, p[1] - gz); if (e < d) { d = e; en = j; } }); if (d < 14 && en > 4 && en < z.P.length - 5) { R = z; break; }
      }
      if (!R) return null;
      const v = window.__m && g.traffic.vehicles.includes(window.__m) ? window.__m : (window.__m = H.nuevo(t, R.P[0][0], R.P[0][1], 0)); H.sube(v); H.solo(); g.setView(true); const O = [];
      for (const dir of [1, -1]) {
        const Q = dir > 0 ? R.P : [...R.P].reverse(), h = Math.atan2(Q[2][1] - Q[0][1], Q[2][0] - Q[0][0]); H.p.piloto = null; H.r = null; Object.assign(H.p, { t: 0, s: 0, b: true }); H.pon(v, Q[0][0], Q[0][1], h); await H.listo(); H.pon(v, Q[0][0], Q[0][1], h); g.damage.repair(v); await H.corre(1);
        H.r = { P: Q, i: 0, d: 1e9 }; H.piloto(9); const o = { dir, imp: 0, up: 1 }; let u = null, dm = 1e9;
        o.s = await H.corre(60, () => { o.imp = Math.max(o.imp, v.impact || 0); o.up = Math.min(o.up, v.fis ? v.fis.up : 1); const e = Math.hypot(v.pos.x - gx, v.pos.z - gz); if (e < 15 && !u) { u = H.hoja(v, [[-8, -3, 3.4, 1.2, 50], [9, 4, 3, 1.2, 50]], 620, 460); } dm = Math.min(dm, e); return H.r.d < 7; });
        o.d = H.r.d; o.cerca = dm; O.push(o); if (u && dir > 0) O.foto = u;
      }
      H.p.piloto = null; return { O, foto: O.foto };
    }, [ID, k, gx, gz]);
    if (!r) continue;
    hechas++; if (r.foto) guarda(`${pre}-${k}`, r.foto);
    check(`${k}: entra y sale sin trabarse`, r.O.every((o) => o.d < 9 && o.up > 0.7), r.O);
  }
  check('se probaron varias garitas', hechas >= 2, `${hechas}`);
} else if (parte === 'rend') {
  for (const [n, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async ([baja, ID, COLOR]) => {
      const g = window.__gye, H = window.__H, P = g.player, h = 1.8, x = 53, z = -565, R = {}, i = g.renderer.info, gl = g.renderer.getContext(), px = new Uint8Array(4), med = (l) => l.sort((a, b) => a - b)[l.length >> 1], co = Math.cos(h), si = Math.sin(h);
      H.sinPatrullas(); H.pon(g.ownCar, x, z, h); H.sube(g.ownCar); g.setView(baja); Object.assign(H.p, { t: 0, s: 0, b: true }); if (!window.__V) H.solo();
      if (!window.__V) { window.__V = { 'un Haval H6': H.pinta('m_haval_h6', '#d9dad6', x + 5, z, h), 'la D-Max': H.pinta('m_chevrolet_d_max', '#a81c22', x + 5, z, h), 'el CJ-5': H.pinta(ID, COLOR, x + 5, z, h) }; for (const v of Object.values(window.__V)) v.driver = 'gente'; await H.listo(); window.__puestos = await H.puestos(Object.values(window.__V)); }
      const V = window.__V, lejos = (v) => H.pon(v, x + 4000, z, h), mide = async (nom) => {
        const q = (R[nom] ||= { T: [], calls: 0, tris: 0 }); await H.corre(0.8); i.autoReset = false;
        for (let k = 0; k < 14; k++) { window.__ver = false; window.__tick(); window.__ver = true; i.reset(); const t = window.__reloj(); window.__tick(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (k > 1) q.T.push(window.__reloj() - t); q.calls = Math.max(q.calls, i.render.calls); q.tris = Math.max(q.tris, i.render.triangles); }
        window.__ver = false; i.autoReset = true;
      };
      Object.values(V).forEach(lejos);
      for (let vez = 0; vez < 2; vez++) { await mide('nada'); for (const [nom, v] of Object.entries(V)) { H.pon(v, x + co * 7 + si * 3, z + si * 7 - co * 3, h); await H.puestos([v], 60); await mide(nom); lejos(v); } }
      return Object.fromEntries(Object.entries(R).map(([k, q]) => [k, { calls: q.calls, tris: q.tris, ms: Math.round(med(q.T)) }]));
    }, [baja, ID, COLOR]);
    for (const [k, q] of Object.entries(r)) nota(`${n}, ${k}`, q);
    const de = (k) => r[k].tris - r.nada.tris, techo = Math.max(de('un Haval H6'), 1) * 1.25 + 1500;
    check(`${n}: se mide con cada una a la vista`, Object.keys(r).every((k) => k === 'nada' || de(k) > 2000));
    check(`${n}: no cuesta más que las demás`, de('el CJ-5') < Math.max(techo, de('la D-Max') * 1.25, 31000 * (tel ? 1 : 1.7)) && r['el CJ-5'].calls - r.nada.calls < 34, { haval: de('un Haval H6'), dmax: de('la D-Max'), cj5: de('el CJ-5') });
  }
} else if (parte === 'panel') {
  await E(async () => { window.__virt = false; window.__ver = true; });
  const r = await E(async (ID) => {
    const g = window.__gye, espera = (ms) => new Promise((r) => setTimeout(r, ms)); g.admin.open(); await espera(1500); const n = g.admin.items.filter((q) => q.type === ID).length, it = g.admin.items.find((q) => q.type === ID); if (!it) return { n }; g.admin.show(it, true); await espera(9000);
    const m = g.admin.model, b = m && (m.children[0].userData.body || m.children[0]); return { n, cur: g.admin.cur && g.admin.cur.name, sub: it.sub, grupo: it.group, dibujo: !!(b && b.material.map), pintura: g.admin.view.paint, chips: document.querySelectorAll('#admin [data-paint]').length, calle: g.admin.sampleColors(ID, 200), sale: g.admin.sample(4000, 0, 0).count[ID] || 0 };
  }, ID);
  check('sale una vez, con su modelo y entre las hechas con Tripo', r.n === 1 && r.dibujo && /Tripo/.test(r.grupo), r);
  check('sale a la calle en sus colores', r.calle.length > 4 && r.sale > 8, r);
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
