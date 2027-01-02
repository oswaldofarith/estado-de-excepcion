// Los carros chocados en Chromium, con el reloj del juego: las tapas de los faros rotos y el humo.
// Uso (con el juego en BASE): node pipeline/shots-tapas.mjs <carpeta> <parte> [tel] [hora]
//  pares   unos cuantos modelos con el mismo golpe atrás y adelante, de cerca y a media distancia (para antes y después)
//  todos   todos los vehículos del juego, chocados adelante y atrás (PARTE = k/n: el pedazo k de n)
//  humo    uno destrozado que echa humo negro, a los 1, 3 y 6 segundos, y manejándolo
//  juego   tú, de verdad contra un camión parado: la pantalla entera
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', parte = 'pares', ...op] = process.argv.slice(2);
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
const LUGAR = parte === 'calle' && process.env.PARTE ? process.env.PARTE : parte !== 'juego' ? '-7195.6,-9707.4' : '53,-565';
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
  g.police.crime = () => {}; g.police.bust = () => {};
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
  H.corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; for (; i < n; i++) { window.__tick(); if (i % 30 === 29) await espera(4); if (f && f(P.vehicle, i / 60)) break; } return i / 60; };
  H.pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.sync(); };
  H.nuevo = (k, x, z, h) => { const v = new V(W, k, x, z, h); T.addVehicle(v); return v; };
  H.sube = (v) => { if (P.vehicle && P.vehicle !== v) { P.vehicle.driver = null; P.vehicle.vel.x = P.vehicle.vel.z = 0; } v.driver = 'player'; v.keep = true; v.fuel = 1; P.vehicle = v; P.mesh.visible = false; P.pos.x = v.pos.x; P.pos.z = v.pos.z; };
  H.solo = () => { T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; for (const v of [...T.vehicles]) if (v !== P.vehicle && v !== g.ownCar) T.removeVehicle(v); };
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
const pre = `tapas-${tel ? 'tel' : 'pc'}-${parte}${hora >= 19 ? '-noche' : ''}${process.env.PARTE ? '-' + process.env.PARTE.replace(',', '_') : ''}`;
const X = -7195.6, Z = -9707.4;
await E(([X, Z]) => {
  const g = window.__gye, H = window.__H, K = g.CAR_TYPES, P = g.player, h = 1.44, co = Math.cos(h), si = Math.sin(h);
  H.h = h;
  H.vacio = async () => { g.police.spawnPatrol = () => null; H.solo(); await H.listo(); for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) { v.keep = false; g.traffic.removeVehicle(v); } for (const c of [...g.police.cars]) g.police.dropCar(c); H.pon(g.ownCar, X + 4000, Z, h); };
  H.pinta = (id, color, x, z) => { let t = id; if (color && K[id].model) { t = 'prueba_' + id + color.slice(1); K[t] ||= { ...K[id], paint: color }; } const v = H.nuevo(t, x, z, h); v.keep = true; v.driver = null; v.willBurn = false; return v; };
  H.ve = (d) => { P.pos.x = X - co * d; P.pos.z = Z - si * d - 3; }; // desde qué distancia se lo ve: de eso depende su malla
  // hasta que llegue su modelo y deje de cambiar
  H.puesto = async (v, n = 60) => { let g0 = null, q = 0; for (let k = 0; k < n && q < 8; k++) { await H.corre(0.1); await new Promise((r) => setTimeout(r, 60)); const b = v.mesh.userData.body.geometry, u = v.mesh.userData.body.userData; q = b === g0 && (k > 24 || u.level === 0 || u.nivel === 0) ? q + 1 : 0; g0 = b; } };
  // el mismo golpe siempre: dónde (medio largo, medio ancho), hacia dónde y qué tan fuerte
  H.choca = async (v, [a, b, nx, nz, imp]) => { const x = a * v.t.L / 2, z = b * v.t.W / 2; v.willBurn = false; v.bump(imp, v.pos.x + x * co - z * si, v.pos.z + x * si + z * co, nx * co - nz * si, nx * si + nz * co); await H.corre(0.05); v.damage = 0.3; v.dead = false; };
  // de atrás y de adelante, cabiendo entero
  H.dos = (v, w, alto, titulo) => { const L = v.t.L, d = Math.max(3.4, L * 1.12 + 0.6), m = Math.min(1.5, v.t.H * 0.45); return H.hoja(v, [[-d, -d * 0.45, m + d * 0.22, m, 34], [d, -d * 0.45, m + d * 0.22, m, 34]], w, alto, titulo); };
}, [X, Z]);
const ATRAS = [-1, 0, 1, 0, 22], FRENTE = [1, 0, -1, 0, 22];
if (parte === 'pares') {
  const LISTA = [['m_hyundai_tucson', '#e9eae6'], ['m_suzuki_swift', '#e9eae6'], ['m_ceibo_chongon', '#e9eae6'], ['m_chevrolet_aveo', '#e9eae6'], ['m_chevrolet_vitara_4x4', '#e9eae6'], ['mototaxi'], ['moto_civil'], ['bus_urbano'], ['basura'], ['metro2_T4'], ['cisterna'], ['ambulancia']];
  for (const [id, color] of LISTA) for (const [vista, d] of [['cerca', 7], ['lejos', 52]]) {
    const u = await E(async ([id, color, d, A, F, X, Z, tel]) => {
      const g = window.__gye, H = window.__H; if (!g.CAR_TYPES[id]) return null;
      if (!H.ya) { g.setView(true); await H.vacio(); H.ya = 1; }
      H.ve(d); const v = H.pinta(id, color, X, Z); await H.puesto(v); await H.choca(v, A); await H.choca(v, F); await H.corre(3);
      const r = H.dos(v, tel ? 390 : 640, tel ? 300 : 460); v.keep = false; g.traffic.removeVehicle(v); await H.corre(0.1); return r;
    }, [id, color, d, ATRAS, FRENTE, X, Z, tel]);
    if (u) guarda(`${pre}-${id}-${vista}`, u); else check('hay ' + id, false);
  }
} else if (parte === 'todos') {
  const [k, n] = (process.env.PARTE || '0/1').split('/').map(Number);
  const ids = await E(() => { const K = window.__gye.CAR_TYPES, ya = new Set(); return Object.keys(K).filter((t) => { if (/^(park_|prueba_)/.test(t)) return false; const q = K[t].model ? K[t].model.id + (K[t].taxi ? 'tx' : '') + (K[t].livery || '') + (K[t].carga || '') : t; if (ya.has(q)) return false; ya.add(q); return true; }); });
  nota('vehículos', ids.length);
  for (const id of ids.filter((_, i) => i % n === k)) {
    const u = await E(async ([id, A, F, X, Z]) => {
      const g = window.__gye, H = window.__H, S = []; if (!H.ya) { g.setView(true); await H.vacio(); H.ya = 1; }
      for (const d of [7, 52]) { H.ve(d); const v = H.pinta(id, '#e9eae6', X, Z); await H.puesto(v, 45); await H.choca(v, A); await H.choca(v, F); await H.corre(1.5); S.push(H.dos(v, 400, 300, d < 10 ? id : '')); v.keep = false; g.traffic.removeVehicle(v); await H.corre(0.1); }
      return S;
    }, [id, ATRAS, FRENTE, X, Z]);
    guarda(`${id}-cerca`, u[0]); guarda(`${id}-lejos`, u[1]);
  }
} else if (parte === 'humo') {
  const S = await E(async ([X, Z, tel, A, F]) => {
    const g = window.__gye, H = window.__H, S = {}, w = tel ? 390 : 1100, al = tel ? 700 : 620; g.setView(true); await H.vacio(); H.ve(7);
    for (const d of [0.65, 0.85, 1]) {
      const v = H.pinta('m_hyundai_tucson', '#e9eae6', X, Z); await H.puesto(v); await H.choca(v, A); await H.choca(v, F); v.damage = d; v.dead = d > 0.87;
      for (const t of [1, 2, 3]) { await H.corre(t); S[`quieto-${d}-${t}`] = H.hoja(v, [[-8.5, -2.4, 3.2, 1.3, 42]], w, al, `golpeado ${d}, ${[1, 3, 6][t - 1]} s`); }
      v.keep = false; g.traffic.removeVehicle(v); await H.corre(6);
    }
    return S;
  }, [X, Z, tel, ATRAS, FRENTE]);
  for (const [n, u] of Object.entries(S)) guarda(`${pre}-${n}`, u);
} else if (parte === 'juego') {
  const h = Math.atan2(-450 + 565, 24 - 53);
  for (const id of ['m_hyundai_tucson', 'm_suzuki_swift']) for (const [modo, baja] of [['frente', true], ['atras', false]]) {
    const r = await E(async ([id, h, modo, baja]) => {
      const g = window.__gye, H = window.__H, P = g.player, K = g.CAR_TYPES, x = 53, z = -565, co = Math.cos(h), si = Math.sin(h); g.police.spawnPatrol = () => null; g.setView(baja);
      if (P.vehicle) { const o = P.vehicle; P.vehicle = null; o.driver = null; o.keep = false; if (o !== g.ownCar) g.traffic.removeVehicle(o); }
      K['prueba_' + id] ||= { ...K[id], paint: '#e9eae6' }; const v = H.nuevo('prueba_' + id, x, z, h); v.willBurn = false; H.sube(v); H.solo(); H.p = { t: 0, s: 0, b: true }; await H.listo(); await H.puesto(v);
      // el camión le queda adelante, o le viene por atrás
      const s = modo === 'frente' ? 1 : -1, c = H.nuevo('cisterna', x + co * 26 * s, z + si * 26 * s, h); c.keep = true; c.driver = null; await H.corre(0.5);
      const q = modo === 'frente' ? v : c; if (q === v) H.p.b = false; else H.p.b = true;
      for (let k = 0; k < 150 && !(v.damage > 0); k++) { q.vel.x = co * 19; q.vel.z = si * 19; await H.corre(1 / 60); }
      H.p = { t: 0, s: 0, b: true }; c.vel.x = c.vel.z = 0; await H.corre(0.2); if (modo === 'atras') H.pon(c, c.pos.x - co * 30, c.pos.z - si * 30, h); await H.corre(2.5); window.__v = v;
      const B = v.mesh.userData.body.userData; return { dano: v.damage, rotos: B.broken, tapas: (B.covers || []).length, S: H.dos(v, 640, 460) };
    }, [id, h, modo, baja]);
    guarda(`${pre}-${id}-${modo}-cerca`, r.S); delete r.S; await foto(`${pre}-${id}-${modo}`);
    check(`${id}, choque de verdad (${modo}): se le rompen las luces`, r.tapas > 0, r);
  }
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4));
fs.writeFileSync(`${out}/${pre}.json`, JSON.stringify(res, null, 1));
await browser.close();
process.exit(fallas ? 1 : 0);
