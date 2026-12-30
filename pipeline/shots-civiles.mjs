// Las versiones de civil de la D-Max de Segura EP, la Z9 y la moto de la Policía, en Chromium con el reloj del juego.
// Uso (con el juego en BASE): node pipeline/shots-civiles.mjs <carpeta> <parte> [tel] [hora]
//  fila    cada oficial con las suyas de civil al lado, en varios colores: de frente, de atrás, de lejos y con las puertas abiertas
//  moto    la moto con quien la lleva: parada, andando, en curva, de lejos, abollada y quemada, y tu personaje en ella
//  calle   el juego solo: se espera a que salgan en el tráfico y se las ve andando (PARTE = x,z del sitio)
//  maneja  tú en cada una, con las dos cámaras · tunel  la moto adentro de un túnel
//  rend    cuánto cuesta dibujarlas, contra un Haval H6 y una moto de la calle · panel  sus fichas en Admin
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
const LUGAR = parte === 'calle' && process.env.PARTE ? process.env.PARTE : ['fila', 'moto', 'panel'].includes(parte) ? '-7195.6,-9707.4' : '53,-565';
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
const pre = `${tel ? 'tel' : 'pc'}-${parte}${hora >= 19 ? '-noche' : ''}${process.env.PARTE ? '-' + process.env.PARTE.replace(',', '_') : ''}`;
const bien = (n, r) => check(n, r.el && r.pose && Math.abs(r.y) < 0.02 && Math.abs(r.z) < 0.02, r);
const CAM = [[3.0, 2.4, 1.5], [0.1, -3.8, 1.2], [-3.4, 1.9, 1.9], [0.4, 1.4, 4.2, 0.8, 36]]; // de frente, de costado, de atrás y de arriba

const ID = 'moto_civil', CIV = ['m_chevrolet_d_max', 'm_dongfeng_z9', ID];
await E(() => {
  const g = window.__gye, H = window.__H, P = g.player, espera = (ms) => new Promise((r) => setTimeout(r, ms));
  // una patrulla con su policía, puesta donde se diga
  const nace = g.police.spawnPatrol.bind(g.police);
  H.patrulla = async (kind, x, z, h, par = false) => { let c = null; for (let k = 0; k < 400 && !c; k++) { c = nace(P.pos.x, P.pos.z, 'cruise', kind); if (!c && k % 20 === 19) await H.corre(0.1); } if (!c) return null; c.par = par; H.pon(c, x, z, h); c.mode = 'parked'; c.lights = false; c.keep = true; return c; };
  H.sinPatrullas = () => { g.police.spawnPatrol = () => null; for (const c of [...g.police.cars]) if (!c.keep) g.police.dropCar(c); };
  H.conPatrullas = () => { g.police.spawnPatrol = nace; };
  H.baja = async (vs, f = () => true) => { for (let k = 0; k < 120; k++) { await H.corre(0.1); if (vs.every((v) => { const u = v.mesh.userData.body.userData; return u.dir && f(u, v); })) return true; await espera(100); } return false; }; // ya bajó el modelo
  H.ve = (v) => { const b = v.mesh.userData.body, u = b.userData; return { nivel: u.nivel, dir: !!(u.dir && u.dir.visible), ruedas: (u.wheels || []).filter((w) => w.parent && w.visible).length, policia: !!(u.piloto && u.piloto.visible), par: !!u.par, partes: u.partes ? u.partes.length : 0, vuelta: +(u.vuelta || 0).toFixed(3), giro: +b.rotation.x.toFixed(2), vel: +v.speed.toFixed(1), y: +v.mesh.position.y.toFixed(2) }; };
});
const X = -7195.6, Z = -9707.4;
await E(() => {
  const g = window.__gye, H = window.__H, K = g.CAR_TYPES;
  // uno de estos colores: un tipo aparte con esa pintura, como los estacionados; en la moto, el color que lleva puesto
  H.pinta = (id, color, x, z, h) => {
    if (id !== 'moto_civil') { const t = 'prueba_' + id + color.slice(1); K[t] ||= { ...K[id], paint: color }; const v = H.nuevo(t, x, z, h); v.keep = true; v.driver = null; return v; }
    const v = H.nuevo(id, x, z, h), u = v.mesh.userData.body.userData; u.color = color; u.nivel = undefined; v.keep = true; return v;
  };
  H.cerca = (v) => { const b = v.mesh.userData.body, u = b.userData; return u.nivel !== undefined ? u.nivel === 0 && !!u.dir : u.level === 0 && !!b.material.map; };
  H.puestos = async (vs, n = 150) => { for (let k = 0; k < n; k++) { await H.corre(0.1); if (vs.every(H.cerca) && vs.every((v) => v.driver !== 'gente' || v.mesh.userData.body.userData.partes)) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  H.tris = (v) => { let n = 0; v.mesh.traverse((m) => { if (m.isMesh && m.visible) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return Math.round(n); };
});
if (parte === 'fila') {
  // [oficial, tipo de civil, colores, separación]
  const F = [['muni', 'm_chevrolet_d_max', ['#e9eae6', '#a81c22', '#24406e'], 3.4], ['pol', 'm_dongfeng_z9', ['#17181a', '#d9dad6', '#7a2020'], 3.4], ['moto', ID, ['#a81c22', '#1b1d20', '#1f4a9c'], 1.9]];
  for (const [kind, id, col, sep] of F) {
    const r = await E(async ([kind, id, col, sep, X, Z, tel]) => {
      const g = window.__gye, H = window.__H, P = g.player, h = 1.44, co = Math.cos(h), si = Math.sin(h), S = {}, o = {}; g.setView(true); H.solo(); await H.listo(); H.sinPatrullas();
      for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) { v.keep = false; g.traffic.removeVehicle(v); } for (const c of [...g.police.cars]) g.police.dropCar(c);
      const en = (k) => [X - si * sep * k, Z + co * sep * k]; P.pos.x = X - co * 8; P.pos.z = Z - si * 8; H.conPatrullas();
      let c = null; const quiere = { pol: 'pol_z9', muni: 'muni_dmax', moto: 'moto_policia' }[kind];
      for (let k = 0; k < 60 && !c; k++) { c = await H.patrulla(kind, ...en(-1.5), h); if (c && c.type !== quiere) { c.keep = false; g.police.dropCar(c); c = null; } } H.sinPatrullas(); if (!c) return { c: false };
      const V = col.map((q, k) => H.pinta(id, q, ...en(k - 0.5), h)); if (id === 'moto_civil') for (const v of V) v.driver = 'gente';
      g.traffic.busCerca = 60; g.traffic.motoCerca = 9; o.listas = await H.puestos([c, ...V]); await H.corre(1);
      const base = { pos: { x: X, z: Z }, heading: h, mesh: { position: { y: V[0].mesh.position.y } } }, w = tel ? 390 : 1280, m = id === 'moto_civil';
      const cam = m ? { frente: [6.6, 4.2, 2.2, 0.8, 34], atras: [-6.6, 4.2, 2.3, 0.8, 34] } : { frente: [11.5, -7, 3.4, 0.7, 40], atras: [-11.5, -7, 3.8, 0.7, 40] };
      for (const [n, q] of Object.entries(cam)) S[n] = H.hoja(base, [q], w, w * 0.5625);
      S.una = H.hoja(V[0], m ? [[3.0, 2.4, 1.5], [-3.0, -2.2, 1.9]] : [[6.2, -4.4, 1.9, 0.85, 32], [-6.2, 4.4, 2.3, 0.9, 32]], w / 2, w * 0.4);
      o.tris = V.map(H.tris); o.oficial = H.tris(c); o.luces = V.some((v) => v.lights || v.glowR); o.nombre = g.modelLabel ? g.modelLabel(V[0]) : '';
      if (!m) {
        for (let i = 0; i < 20; i++) { for (const v of V) for (const k of [1, -1]) g.swingDoor(v, k, 900); await H.corre(0.1); } S.puertas = H.hoja(base, [cam.frente], w, w * 0.5625); o.abre = V.every((v) => Object.keys(v.mesh.userData.body.userData.doors || {}).length >= 2);
        const x = P.pos.x; P.pos.x = X - co * 60; P.pos.z = Z - si * 60; await H.corre(1.5); o.lejos = V.map((v) => [v.mesh.userData.body.userData.level, !!v.mesh.userData.body.material.map, H.tris(v)]); S.lejos = H.hoja(base, [cam.frente], w, w * 0.5625); P.pos.x = x;
      }
      return { c: true, o, S };
    }, [kind, id, col, sep, X, Z, tel]);
    for (const [n, u] of Object.entries(r.S || {})) guarda(`${pre}-${id}-${n}`, u);
    const o = r.o || {};
    check(`${id}: sale con su modelo al lado de la oficial`, r.c && o.listas && !o.luces, o);
    if (o.lejos) check(`${id}: de lejos, la liviana con su mismo dibujo`, o.lejos.every(([l, t, n]) => l !== 0 && t && n < 7000), o.lejos);
  }
} else if (parte === 'moto') {
  const r = await E(async ([ID, X, Z, CAM]) => {
    const g = window.__gye, H = window.__H, P = g.player, h = 1.44, F = {}, o = {}; g.setView(true); H.solo(); H.sinPatrullas(); await H.listo(); P.pos.x = X - 6; P.pos.z = Z;
    const G = []; for (let q = 0; q < 6; q++) { const v = H.pinta(ID, ['#a81c22', '#1b1d20', '#1f4a9c', '#e4e5e2', '#5b6168', '#c9541a'][q], X - Math.sin(h) * (q - 2.5) * 1.8, Z + Math.cos(h) * (q - 2.5) * 1.8, h); v.driver = 'gente'; v.mesh.userData.body.userData.quien = q; G.push(v); }
    g.traffic.busCerca = 60; g.traffic.motoCerca = 9; o.listas = await H.puestos(G); await H.corre(0.6); const m = G[2];
    const base = { pos: { x: X, z: Z }, heading: h, mesh: { position: { y: m.mesh.position.y } } };
    F['0-todos'] = H.hoja(base, [[8.4, 3.6, 2.2, 0.9, 40]], 1280, 620); F['1-todos-atras'] = H.hoja(base, [[-8.4, 3.6, 2.4, 0.9, 40]], 1280, 620); F['1-cascos'] = H.hoja(base, [[4.8, 1.0, 2.3, 1.55, 46]], 1280, 560);
    for (const v of G) if (v !== m) H.pon(v, X + 4000, Z, h);
    o.parada = H.ve(m); F['2-parada'] = H.hoja(m, CAM, 620, 520, 'Parada');
    const anda = async (s, seg) => { H.pon(m, X, Z, h); for (let i = 0; i < seg * 60; i++) { window.__tick(); m.drive(1 / 60, i > (seg - 0.9) * 60 && s ? 0.6 : 1, i > (seg - 0.9) * 60 ? s : 0, false); m.sync(); } P.pos.x = m.pos.x - 6; P.pos.z = m.pos.z; g.traffic.timer = 0; const d = m.drive; m.drive = () => {}; await H.corre(1 / 60); delete m.drive; if (m.drive !== d) m.drive = d; };
    await anda(0, 1.6); o.anda = H.ve(m); F['3-andando'] = H.hoja(m, CAM, 620, 520, 'Andando');
    await anda(0.8, 1.3); o.curva = H.ve(m); F['4-curva'] = H.hoja(m, CAM, 620, 520, 'En curva');
    for (let i = 0; i < 60; i++) m.drive(1 / 60, 0, 0, true); H.pon(m, X, Z, h); P.pos.x = X - 6; P.pos.z = Z; await H.corre(0.6);
    F['5-cerca'] = H.hoja(m, [[4.5, 4.5, 2.2, 0.85, 22], [0, 0.4, 14, 0.8, 12]], 620, 520, 'La de cerca'); g.traffic.busCerca = -20; await H.corre(0.6); o.lejos = H.ve(m); F['5-lejos'] = H.hoja(m, [[4.5, 4.5, 2.2, 0.85, 22], [0, 0.4, 14, 0.8, 12]], 620, 520, 'La de lejos'); g.traffic.busCerca = 60; await H.corre(0.6);
    H.sube(m); H.p.b = true; await H.corre(1.2); o.mia = { ...H.ve(m), ...H.como(m) }; F['6-tuya'] = H.hoja(m, CAM, 620, 520, 'Contigo');
    P.vehicle = null; P.mesh.visible = true; m.driver = 'gente'; P.pos.x = X - 6; P.pos.z = Z;
    g.damage.off = false; for (let i = 0; i < 3; i++) g.damage.dent(m, { x: m.pos.x + Math.cos(h), z: m.pos.z + Math.sin(h), nx: -Math.cos(h), nz: -Math.sin(h) }, 1, true); await H.corre(0.4); F['7-abollada'] = H.hoja(m, CAM, 620, 520, 'Abollada');
    m.burnt = true; g.damage.char && g.damage.char(m); await H.corre(0.5); o.quemada = H.ve(m); F['8-quemada'] = H.hoja(m, CAM, 620, 520, 'Quemada');
    return { o, F };
  }, [ID, X, Z, CAM]);
  for (const [n, u] of Object.entries(r.F)) guarda(`${pre}-${n}`, u);
  const o = r.o;
  check('bajó el modelo y su gente', o.listas, o);
  check('parada, andando y en curva va alguien con casco', [o.parada, o.anda, o.curva].every((q) => q.nivel === 0 && q.policia && q.partes === 2 && q.ruedas === 2), o);
  check('se acuesta en la curva', Math.abs(o.curva.giro) > 0.03, o.curva);
  check('de lejos es una malla con su conductor', o.lejos.nivel === 1 && !o.lejos.dir && !o.lejos.ruedas && o.lejos.policia, o.lejos);
  bien('contigo encima, sin nadie más', o.mia); check('contigo no va el otro', !o.mia.policia, o.mia);
  check('quemada no lleva a nadie', !o.quemada.policia, o.quemada);
} else if (parte === 'calle') { // el juego solo, con su tráfico de siempre
  const r = await E(async ([CIV, tel]) => {
    const g = window.__gye, H = window.__H, P = g.player, T = g.traffic, S = { n: 0, vistas: {}, motos: 0, max: 0, policia: 0 }, [x, z] = [P.pos.x, P.pos.z]; P.vehicle = null; P.mesh.visible = true; g.setView(false); await H.listo();
    const ya = new Set(), va = new Map();
    for (let k = 0; k < (tel ? 240 : 180) * 4; k++) {
      await H.corre(1 / 4); P.pos.x = x; P.pos.z = z; P.health = 100; g.police.level = 0; let m = 0;
      for (const v of T.vehicles) { if (v.driver !== 'ai') continue; if (v.type === 'moto_civil') m++; if (!ya.has(v)) { ya.add(v); S.n++; S.vistas[v.type] = (S.vistas[v.type] || 0) + 1; } if (CIV.includes(v.type)) { const a = va.get(v) || { d: 0, max: 0, x: v.pos.x, z: v.pos.z }; a.d += Math.hypot(v.pos.x - a.x, v.pos.z - a.z); a.x = v.pos.x; a.z = v.pos.z; a.max = Math.max(a.max, v.absSpeed); va.set(v, a); if (v.police || v.glowR) S.policia++; } }
      S.max = Math.max(S.max, m); if (k > 45 * 4 && CIV.every((t) => T.vehicles.some((v) => v.driver === 'ai' && v.type === t && va.has(v) && va.get(v).d > 25))) break;
    }
    S.anda = {}; for (const [v, a] of va) { const q = (S.anda[v.type] ||= { n: 0, d: 0, max: 0 }); q.n++; q.d = Math.max(q.d, a.d); q.max = Math.max(q.max, a.max); }
    window.__va = va; S.tope = T.motoCerca; return S;
  }, [CIV, tel]);
  nota('el tráfico', r); const son = CIV.filter((t) => r.anda[t]); check('salen solas y andan', son.length >= (tel ? 2 : 3) && son.some((t) => r.anda[t].d > 25 && r.anda[t].max > 3), r.anda); check('no son de la policía ni se pasan de motos', !r.policia && r.max <= r.tope, r);
  for (const t of CIV) for (const [vista, baja] of [['arriba', false], ['detras', true]]) {
    const u = await E(async ([t, baja, CAM]) => {
      const g = window.__gye, H = window.__H, P = g.player, T = g.traffic, saca = () => { for (let k = 0; k < 900; k++) { const n = T.vehicles.length; T.spawnCar(P.pos.x, P.pos.z); const v = T.vehicles[T.vehicles.length - 1]; if (T.vehicles.length > n) { if (v.type === t) return v; T.removeVehicle(v); } } return null; }, L = T.vehicles.filter((v) => v.driver === 'ai' && v.type === t).sort((a, b) => b.absSpeed - a.absSpeed), v = window.__sigue && T.vehicles.includes(window.__sigue) && window.__sigue.type === t ? window.__sigue : L[0] || saca(); if (!v) return null; window.__sigue = v; g.setView(baja); H.p = { t: 0, s: 0, b: false };
      const m = t === 'moto_civil', pega = () => { const h = v.heading, a = m ? 5 : 8, b = m ? 2.2 : 3.4; P.pos.x = v.pos.x - Math.cos(h) * a - Math.sin(h) * b; P.pos.z = v.pos.z - Math.sin(h) * a + Math.cos(h) * b; P.heading = h; P.health = 100; }; pega(); await H.listo(); const era = v.driver;
      for (let k = 0; k < 40; k++) { await H.corre(0.1, () => { pega(); }); if (H.cerca(v)) break; await new Promise((r) => setTimeout(r, 100)); } v.keep = true; await H.corre(3, () => { pega(); return v.absSpeed > 4; });
      return { r: { era, vel: v.absSpeed, cerca: H.cerca(v), abollada: !!v.mesh.userData.body.userData.dentGeo, color: v.mesh.userData.body.userData.color || v.mesh.userData.body.userData.key }, u: H.hoja(v, m ? CAM : [[6.2, -4.4, 1.9, 0.85, 34], [-6.2, 4.4, 2.3, 0.9, 34]], 620, 520) };
    }, [t, baja, CAM]);
    if (!u) { nota(`${t}: ya se había ido`, vista); break; }
    if (!baja) { guarda(`${pre}-${t}`, u.u); check(`${t}: con su modelo y su conductor`, (u.r.cerca || u.r.abollada) && u.r.era === 'ai', u.r); } await foto(`${pre}-${t}-${vista}`);
  }
} else if (parte === 'maneja') {
  const H0 = Math.atan2(-450 + 565, 24 - 53);
  for (const t of CIV) {
    const ok = await E(async ([t, h]) => { const g = window.__gye, H = window.__H, P = g.player; H.sinPatrullas(); if (window.__m) { const w = window.__m; P.vehicle = null; w.keep = false; g.traffic.removeVehicle(w); } const v = (window.__m = H.nuevo(t, 53, -565, h)); H.sube(v); H.solo(); H.p = { t: 0, s: 0, b: true }; await H.listo(); return H.puestos([v]); }, [t, H0]);
    check(`${t}: con su modelo`, ok);
    for (const [vista, baja] of [['arriba', false], ['detras', true]]) {
      const r = await E(async ([baja, h]) => { const g = window.__gye, H = window.__H, v = window.__m; g.setView(baja); H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(2.5); Object.assign(H.p, { t: 1, b: false }); await H.corre(2.2); return { vel: v.speed, y: v.mesh.position.y, mia: g.player.vehicle === v }; }, [baja, H0]);
      check(`${t}, ${vista}: se maneja`, r.mia && r.vel > 6, r); await foto(`${pre}-${t}-${vista}`);
    }
  }
} else if (parte === 'tunel') {
  for (const [vista, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async ([baja, ID]) => {
      const espera = (ms) => new Promise((r) => setTimeout(r, ms)), g = window.__gye, H = window.__H, P = g.player, el = g.elevated, p = el.paths.filter((q) => q.kind === 't').sort((a, b) => a.sB - a.sA - b.sB + b.sA)[0]; H.sinPatrullas();
      const S = el.samples(p, Math.max(0, p.sA - 5), Math.min(p.L, p.sB + 5), 3).map((q) => [q.x, q.z]), h = Math.atan2(S[1][1] - S[0][1], S[1][0] - S[0][0]);
      for (const w of [window.__m, window.__c]) if (w) { P.vehicle = null; w.keep = false; g.traffic.removeVehicle(w); } P.pos.x = S[0][0]; P.pos.z = S[0][1]; P.mesh.visible = true;
      const v = (window.__m = H.nuevo('m_dongfeng_z9', S[0][0], S[0][1], h)); H.sube(v); H.solo(); g.setView(baja); H.p.piloto = null; H.r = null; Object.assign(H.p, { t: 0, s: 0, b: true }); await H.listo(); await H.puestos([v]);
      H.pon(v, S[0][0], S[0][1], h); await H.corre(0.8); H.p.b = false; H.r = H.trazo(S); H.piloto(14); await H.corre(40, () => H.r.i / H.r.P.length >= 0.5);
      const capas = (o) => { const q = new Set(); o.traverse((m) => m.isMesh && q.add(m.layers.mask)); return [...q].join(); };
      const c = (window.__c = H.pinta(ID, '#c9541a', v.pos.x + 6, v.pos.z, v.heading)); c.driver = 'gente'; const co = Math.cos(v.heading), si = Math.sin(v.heading), va = () => { c.pos.x = v.pos.x + co * 7; c.pos.z = v.pos.z + si * 7; c.heading = v.heading; c.el = v.el; c.elQ = v.elQ; c.lift = v.lift; c.vel.x = c.vel.z = 0; c.sync(); };
      v.vel.x = v.vel.z = 0; H.p.piloto = null; Object.assign(H.p, { t: 0, s: 0, b: true }); for (let k = 0; k < 60; k++) { await H.corre(0.1, va); if (c.mesh.userData.body.userData.partes && c.mesh.userData.body.userData.dir) break; await espera(100); } await H.corre(0.6, va); va();
      return { z9: capas(v.mesh.userData.body), moto: capas(c.mesh.userData.body), lift: v.lift, va: H.ve(c), n: p.n };
    }, [baja, ID]);
    check(`túnel ${vista}: la Z9 y la moto adentro, en la misma capa`, r.moto === r.z9 && r.lift < -1.5 && r.va.policia, r); await foto(`${pre}-${vista}`);
  }
} else if (parte === 'rend') {
  for (const [n, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async ([baja, ID]) => {
      const g = window.__gye, H = window.__H, P = g.player, h = 1.8, x = 53, z = -565, R = {}, i = g.renderer.info, gl = g.renderer.getContext(), px = new Uint8Array(4), med = (l) => l.sort((a, b) => a - b)[l.length >> 1], co = Math.cos(h), si = Math.sin(h);
      H.sinPatrullas(); H.pon(g.ownCar, x, z, h); H.sube(g.ownCar); g.setView(baja); Object.assign(H.p, { t: 0, s: 0, b: true }); if (!window.__V) H.solo();
      if (!window.__V) { window.__V = { 'un Haval H6': H.pinta('m_haval_h6', '#d9dad6', x + 5, z, h), 'la D-Max de civil': H.pinta('m_chevrolet_d_max', '#a81c22', x + 5, z, h), 'la Z9 de civil': H.pinta('m_dongfeng_z9', '#17181a', x + 5, z, h), 'la moto con su gente': H.pinta(ID, '#1f4a9c', x + 5, z, h) }; for (const v of Object.values(window.__V)) v.driver = 'gente'; await H.listo(); window.__puestos = await H.puestos(Object.values(window.__V)); }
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
    const de = (k) => r[k].tris - r.nada.tris, techo = Math.max(de('un Haval H6'), 1) * 1.25 + 1500; check(`${n}: se mide con cada una a la vista`, Object.keys(r).every((k) => k === 'nada' || de(k) > 2000));
    check(`${n}: no cuestan más que las demás`, ['la D-Max de civil', 'la Z9 de civil', 'la moto con su gente'].every((k) => de(k) < techo && r[k].calls - r.nada.calls < 34), { haval: de('un Haval H6'), dmax: de('la D-Max de civil'), z9: de('la Z9 de civil'), moto: de('la moto con su gente') });
  }
} else if (parte === 'panel') {
  await E(async () => { window.__virt = false; window.__ver = true; });
  for (const t of CIV) {
    const r = await E(async (ID) => {
      const g = window.__gye, espera = (ms) => new Promise((r) => setTimeout(r, ms)); g.admin.open(); await espera(1500); const n = g.admin.items.filter((q) => q.type === ID).length, it = g.admin.items.find((q) => q.type === ID); if (!it) return { n }; g.admin.show(it, true); await espera(9000);
      const m = g.admin.model, b = m && (m.children[0].userData.body || m.children[0]); return { n, cur: g.admin.cur && g.admin.cur.name, grupo: it.group, dibujo: !!(b && b.material.map), partes: b && b.userData.partes && b.userData.partes.length };
    }, t);
    check(`Admin: ${t} sale una vez, con su modelo y entre las hechas con Tripo`, r.n === 1 && r.dibujo && /Tripo/.test(r.grupo), r);
    await page.waitForTimeout(1000); await page.screenshot({ path: `${out}/${pre}-${t}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
  }
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
res.fallas = fallas;
fs.writeFileSync(`${out}/${pre}.json`, JSON.stringify(res, r2, 1));
await browser.close();
console.log(fallas ? `=== ${fallas} fallas` : '=== todo bien');
process.exit(fallas ? 1 : 0);
