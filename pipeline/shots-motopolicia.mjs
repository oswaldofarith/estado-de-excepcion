// La moto de la Policía (src/motopolicia.js) en el juego, en Chromium con el reloj del juego (1/60 s por cuadro).
// Uso (con el juego en BASE): node pipeline/shots-motopolicia.mjs <carpeta> <parte> [tel] [hora]
//  poses     tu personaje manejándola, de cerca y desde cuatro lados: detenido, andando, en curva, frenando, chocada
//  patrulla  con su policía: detenida, andando y con las luces; la malla de lejos al lado de la de cerca; abollada y quemada
//  vistas    la pantalla del juego: desde arriba y con la cámara detrás, manejándola y con la patrulla al lado
//  persigue  sale sola a dar vueltas y a perseguirte · sube  cómo se sube y se baja · tunel  adentro de un túnel
//  barrios   las parejas de los barrios peligrosos: salen solas, van dos, se quedan ahí y en el centro no hay
//  con «par», patrulla y persigue son con los dos policías en la misma moto
//  rend      cuánto cuesta dibujarla, contra la moto de la calle y un patrullero · panel  su ficha en Admin
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', parte = 'poses', ...op] = process.argv.slice(2);
const tel = op.includes('tel'), antes = op.includes('antes'), par = op.includes('par'), hora = +(op.find((x) => /^[\d.]+$/.test(x)) || 10);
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
const CAZA = ['53,-565', '-6000,3300', '-2623,4826', '-12754,-8509'];
const LUGAR = parte === 'caza' ? CAZA[+process.env.PARTE || 0] : parte === 'barrios' ? '-2623,4826' : par && parte === 'persigue' ? '-2200,8200' : ['poses', 'patrulla', 'panel'].includes(parte) ? '-7195.6,-9707.4' : '53,-565';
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
const pre = `${tel ? 'tel' : 'pc'}-${parte}${par ? '-par' : ''}${hora >= 19 ? '-noche' : ''}${antes ? '-antes' : ''}`;
const bien = (n, r) => { if (antes) nota(n, r); else check(n, r.el && !r.muñeco && r.pose && Math.abs(r.y) < 0.02 && Math.abs(r.z) < 0.02, r); };
const CAM = [[3.0, 2.4, 1.5], [0.1, -3.8, 1.2], [-3.4, 1.9, 1.9], [0.4, 1.4, 4.2, 0.8, 36]]; // de frente, de costado, de atrás y de arriba

const ID = 'moto_policia';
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
if (parte === 'poses') {
  const listo = await E(async (ID) => { const g = window.__gye, H = window.__H, P = g.player; H.sinPatrullas(); const v = (window.__m = H.nuevo(ID, P.pos.x, P.pos.z, 1.44)); H.sube(v); H.solo(); g.setView(true); H.p.b = true; await H.listo(); return H.baja([v]); }, ID);
  check('bajó el modelo', listo);
  const pose = async (n, titulo, f, a) => { const r = await E(async ([src, a, CAM, t]) => { const H = window.__H, g = window.__gye, v = window.__m; await (0, eval)(`(${src})`)(g, H, v, a); return { r: { ...H.ve(v), ...H.como(v) }, u: H.hoja(v, CAM, 620, 520, t) }; }, [f.toString(), a, CAM, titulo]); guarda(`${pre}-${n}`, r.u); bien(titulo, r.r); check(`${titulo}: entera, con sus dos ruedas y sin el policía`, r.r.nivel === 0 && r.r.ruedas === 2 && !r.r.policia, r.r); return r.r; };
  const otra = async (g, H, v, q) => { H.pon(v, -7195.6, -9707.4, 1.44); H.p.b = false; H.p.s = 0; H.p.t = 1; await H.corre(q.seg); if (q.s) { H.p.s = q.s; H.p.t = q.t ?? 0.4; await H.corre(q.ya ?? 0.7); } if (q.b) { H.p.t = 0; H.p.b = true; await H.corre(q.ya ?? 0.3); } };
  await pose('0-detenido', 'Detenido', async (g, H, v) => { H.p.b = true; H.p.s = 0; await H.corre(1); });
  const dt = await pose('1-timon', 'Detenido, timón a la derecha', async (g, H, v) => { H.p.b = true; H.p.s = 1; await H.corre(1); });
  await pose('2-anda', 'Acelerando', otra, { seg: 1.2 });
  const d = await pose('3-derecha', 'Curva a la derecha', otra, { seg: 2, s: 0.8 }), i = await pose('4-izquierda', 'Curva a la izquierda', otra, { seg: 2, s: -0.8 });
  await pose('5-frena', 'Frenando', otra, { seg: 3, b: 1 });
  check('el timón gira y ella se acuesta para el lado de la curva', dt.vuelta < -0.2 && d.vuelta < 0 && i.vuelta > 0 && d.giro > 0.05 && i.giro < -0.05, { parado: dt.vuelta, d, i });
  const u = await E(async ([CAM, X, Z]) => {
    const g = window.__gye, H = window.__H, v = window.__m, h = 1.44; H.pon(v, X, Z, h); g.damage.off = false; const cae = v.fire;
    const w = H.nuevo('m_chevrolet_aveo', X + Math.cos(h) * 26, Z + Math.sin(h) * 26, h + Math.PI / 2); w.driver = null; w.keep = true;
    Object.assign(H.p, { t: 1, s: 0, b: false }); let max = 0; await H.corre(6, () => { max = Math.max(max, v.impact || 0); return v.impact > 2; }); H.p.t = 0; H.p.b = true; await H.corre(1.5); g.damage.off = true;
    const ud = v.mesh.userData.body.userData; return { r: H.como(v), max, sigue: g.player.vehicle === v, dent: !!ud.dentGeo, corre: ud.corre, u: H.hoja(v, CAM, 620, 520, 'Chocada'), cae };
  }, [CAM, X, Z]);
  guarda(`${pre}-6-chocada`, u.u); delete u.u; check('choca, se abolla y sigue en la moto', u.max > 2 && u.sigue && u.dent, u);
} else if (parte === 'patrulla') {
  const r = await E(async ([X, Z, CAM, par]) => {
    const g = window.__gye, H = window.__H, P = g.player, h = 1.44, F = {}, o = {}; g.setView(true); await H.listo(); P.pos.x = X - 6; P.pos.z = Z; P.mesh.visible = true; H.solo(); H.conPatrullas();
    const c = await H.patrulla('moto', X, Z, h, par); if (!c) return { c: false }; H.sinPatrullas(); o.baja = await H.baja([c], (u) => u.partes); await H.corre(0.6);
    o.parada = H.ve(c); F['0-detenida'] = H.hoja(c, CAM, 620, 520, 'Detenida');
    c.lights = true; await H.corre(0.4); F['1-luces'] = H.hoja(c, CAM, 620, 520, 'Con las luces'); await H.corre(0.17); F['2-luces'] = H.hoja(c, CAM, 620, 520, 'Con las luces, el otro lado');
    // andando: la lleva ella misma
    const anda = async (s, seg) => { H.pon(c, X, Z, h); const f = Object.getPrototypeOf(c).drive.bind(c); c.drive = () => {}; for (let i = 0; i < seg * 60; i++) { window.__tick(); if (i > (seg - 0.9) * 60) f(1 / 60, 0.6, s, false); else f(1 / 60, 1, 0, false); c.sync(); } P.pos.x = c.pos.x - 6; P.pos.z = c.pos.z; g.traffic.timer = 0; await H.corre(1 / 60); delete c.drive; };
    await anda(0, 1.6); o.anda = H.ve(c); F['3-andando'] = H.hoja(c, CAM, 620, 520, 'Andando');
    await anda(0.8, 1.3); o.curva = H.ve(c); F['4-curva'] = H.hoja(c, CAM, 620, 520, 'En curva');
    // la de lejos
    c.lights = false; H.pon(c, X, Z, h); P.pos.x = X - 6; P.pos.z = Z; { const f = Object.getPrototypeOf(c).drive.bind(c); for (let i = 0; i < 60; i++) f(1 / 60, 0, 0, true); H.pon(c, X, Z, h); } await H.corre(0.6); // ya derecha F['5-cerca'] = H.hoja(c, [[4.5, 4.5, 2.2, 0.85, 22], [0, 0.4, 14, 0.8, 12]], 620, 520, 'La de cerca');
    const b = g.traffic.busCerca; g.traffic.busCerca = -20; await H.corre(0.6); o.lejos = H.ve(c); F['5-lejos'] = H.hoja(c, [[4.5, 4.5, 2.2, 0.85, 22], [0, 0.4, 14, 0.8, 12]], 620, 520, 'La de lejos'); g.traffic.busCerca = b; await H.corre(0.6);
    // abollada y quemada
    g.damage.off = false; for (let i = 0; i < 3; i++) g.damage.dent(c, { x: c.pos.x + Math.cos(h), z: c.pos.z + Math.sin(h), nx: -Math.cos(h), nz: -Math.sin(h) }, 1, true); await H.corre(0.4); F['6-abollada'] = H.hoja(c, CAM, 620, 520, 'Abollada');
    c.burnt = true; g.damage.char && g.damage.char(c); await H.corre(0.5); o.quemada = H.ve(c); F['7-quemada'] = H.hoja(c, CAM, 620, 520, 'Quemada');
    return { c: true, o, F };
  }, [X, Z, CAM, par]);
  for (const [n, u] of Object.entries(r.F || {})) guarda(`${pre}-${n}`, u);
  const o = r.o || {};
  check('sale la patrulla en moto y baja su modelo y su policía', r.c && o.baja, o);
  if (r.c && par) check('van dos, de cerca y de lejos', [o.parada, o.anda, o.curva, o.lejos].every((q) => q.par), o);
  if (r.c) { check('detenida, andando y en curva va el policía encima', [o.parada, o.anda, o.curva].every((q) => q.nivel === 0 && q.policia && q.partes === 3 && q.ruedas === 2), o); check('de lejos es una malla con su policía', o.lejos.nivel === 1 && !o.lejos.dir && !o.lejos.ruedas && o.lejos.policia, o.lejos); check('se acuesta en la curva', Math.abs(o.curva.giro) > 0.03, o.curva); check('quemada no lleva a nadie', !o.quemada.policia, o.quemada); }
} else if (parte === 'vistas') {
  const H0 = Math.atan2(-450 + 565, 24 - 53);
  const ok = await E(async ([h, ID]) => {
    const g = window.__gye, H = window.__H, P = g.player; const v = (window.__m = H.nuevo(ID, P.pos.x, P.pos.z, h)); H.sube(v); H.solo(); H.p.b = true; await H.listo(); window.__h = h; H.conPatrullas();
    const c = (window.__c = await H.patrulla('moto', P.pos.x, P.pos.z + 30, h)); H.sinPatrullas(); if (c) c.lights = true; return !!c && H.baja([v, c]);
  }, [H0, ID]);
  check('la mía y la patrulla, con su modelo', ok);
  for (const [vista, baja] of [['arriba', false], ['detras', true]]) for (const [n, q] of [['detenido', { seg: 0 }], ['andando', { seg: 2.2 }], ['curva', { seg: 1.4, s: 0.8 }]]) {
    const r = await E(async ([baja, q]) => {
      const g = window.__gye, H = window.__H, v = window.__m, c = window.__c, h = window.__h; g.setView(baja); H.pon(v, 53, -565, h); Object.assign(H.p, { t: 0, s: 0, b: true }); await H.corre(2.5);
      if (q.seg) { H.pon(v, 53, -565, h); Object.assign(H.p, { t: 1, b: false }); await H.corre(q.seg); if (q.s) { H.p.s = q.s; H.p.t = 0.5; await H.corre(0.6); } }
      const co = Math.cos(v.heading), si = Math.sin(v.heading); if (c) { H.pon(c, v.pos.x + co * 4.5 + si * 2.2, v.pos.z + si * 4.5 - co * 2.2, v.heading); if (q.seg) { c.vel.x = v.vel.x; c.vel.z = v.vel.z; } g.traffic.timer = 0; }
      await H.corre(1 / 30); return { ...H.como(v), patrulla: c && H.ve(c) };
    }, [baja, q]);
    bien(`${vista} ${n}`, r); check(`${vista} ${n}: el policía va en la suya`, r.patrulla && r.patrulla.policia, r.patrulla); await foto(`${pre}-${vista}-${n}`);
  }
} else if (parte === 'persigue') {
  const ronda = await E(async (par) => {
    const g = window.__gye, H = window.__H, P = g.player, S = { nac: 0, dist: 0, max: 0, trabada: 0, seg: 0 }; g.setView(false); H.solo(); P.mesh.visible = true; if (par) window.__aqui = [P.pos.x, P.pos.z]; let c = null, x = 0, z = 0;
    for (let k = 0; k < 90 * 6; k++) {
      await H.corre(1 / 6); const m = g.police.cars.find((q) => q.kind === 'moto' && q.driver === 'police' && !!q.par === par);
      if (!m && k % 30 === 29) for (const q of [...g.police.cars]) if (q.driver === 'police' && q.kind === 'pol') g.police.dropCar(q); // en el teléfono sale una sola patrulla, y no siempre es la moto
      if (m !== c) { c = m; if (c) { S.nac++; x = c.pos.x; z = c.pos.z; } } if (!c) continue;
      S.seg += 1 / 6; S.dist += Math.hypot(c.pos.x - x, c.pos.z - z); x = c.pos.x; z = c.pos.z; S.max = Math.max(S.max, c.absSpeed); S.trabada = Math.max(S.trabada, c.nav.stucks || 0); if (S.seg > 45) break;
    }
    window.__c = c; if (par && c) window.__aqui = [c.pos.x, c.pos.z]; return S; // en la calle por donde iba
  }, par);
  check('da vueltas por la ciudad sin trabarse', ronda.nac > 0 && ronda.dist > 120 && ronda.trabada < 4, ronda);
  const caza = await E(async () => {
    const g = window.__gye, H = window.__H, P = g.player, Q = g.police; const [x, z] = window.__aqui || [53, -565]; H.pon(g.ownCar, x, z, 1.8); H.sube(g.ownCar); Object.assign(H.p, { t: 0, s: 0, b: true }); g.setView(true); for (const c of [...Q.cars]) Q.dropCar(c); await H.listo(); await H.corre(1);
    // de tres a ocho veces 40 s, porque según la calle donde aparece se queda trabada, igual que un patrullero (la parte caza lo mide):
    // de cada patrulla que persigue, lo más cerca que llegó
    const S = { en: [Math.round(P.pos.x), Math.round(P.pos.z)], cerca: 1e9, max: 0, motos: 0, t: 0, luces: false, todas: [] }; Q.level = 3; Q.seen = true;
    for (let vez = 0; vez < 8 && (vez < 3 || S.cerca >= 13); vez++) {
      const de = new Map(); for (const c of [...Q.cars]) Q.dropCar(c); Q.lastSeen.x = P.pos.x; Q.lastSeen.z = P.pos.z;
      for (let k = 0; k < 40 * 6; k++) {
        Q.level = 3; Q.hidden = 0; await H.corre(1 / 6); const T = Q.cars.filter((q) => q.driver === 'police' && q.mode === 'chase' && (q.kind === 'moto' || q.kind === 'pol')), M = T.filter((q) => q.kind === 'moto'); S.motos = Math.max(S.motos, M.length);
        for (const c of T) { const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z), e = de.get(c) || de.set(c, { k: c.kind, par: !!c.par, de: Math.round(d), min: d, t0: k / 6 }).get(c); if (d < e.min) { e.min = d; e.t = k / 6 - e.t0; } }
        for (const c of M) { const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z); S.max = Math.max(S.max, c.absSpeed); S.luces ||= c.lights; if (d < S.cerca) { S.cerca = d; S.t = k / 6; } if (d < 14 || !window.__c || !Q.cars.includes(window.__c)) window.__c = c; }
        if (vez >= 2 && M.some((c) => Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) < 13)) break;
      }
      S.todas.push(...[...de.values()].map((e) => `${e.k}${e.par ? ' (dos)' : ''}: de ${e.de} a ${Math.round(e.min)} m en ${Math.round(e.t || 0)} s`));
    }
    return S;
  });
  check('se suma a la persecución y te alcanza', caza.motos > 0 && caza.cerca < 30 && caza.luces, caza);
  await foto(`${pre}-detras`); await E(async () => { window.__gye.setView(false); await window.__H.corre(1); }); await foto(`${pre}-arriba`);
  const u = await E((CAM) => (window.__c ? { r: { ...window.__H.ve(window.__c), par: !!window.__c.par }, u: window.__H.hoja(window.__c, CAM, 620, 520, 'En la persecución') } : null), CAM); if (u) { guarda(`${pre}-moto`, u.u); check(par ? 'con los dos policías encima' : 'con su policía encima', u.r.policia && u.r.par === par, u.r); }
} else if (parte === 'caza') { // la moto contra el patrullero: salen de la misma calle, uno por vez, y se mide si te alcanzan en 40 s
  const [X, Z] = LUGAR.split(',').map(Number), T = [];
  for (let k = 0; k < 14; k++) {
    const r = await E(async ([k, X, Z]) => {
      const g = window.__gye, H = window.__H, P = g.player, Q = g.police, azar = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      if (!window.__caza) { window.__caza = Q.spawnPatrol.bind(Q); H.sinPatrullas(); H.pon(g.ownCar, X, Z, 1.8); H.sube(g.ownCar); Object.assign(H.p, { t: 0, s: 0, b: true }); g.setView(true); H.solo(); await H.listo(); }
      const nace = window.__caza, R = {}; let ini = null; const suyo = Math.random;
      for (const kind of ['moto', 'pol']) {
        for (const c of [...Q.cars]) if (c.driver === 'police') Q.dropCar(c);
        H.pon(g.ownCar, X, Z, 1.8); let c = null; for (let n = 0; n < 300 && !c; n++) { c = nace(P.pos.x, P.pos.z, 'chase', kind); if (!c && n % 20 === 19) await H.corre(0.1); }
        if (!c) return null;
        if (!ini) ini = { x: c.pos.x, z: c.pos.z, h: c.heading, from: c.nav.from, to: c.nav.to, edge: c.nav.edge }; else { H.pon(c, ini.x, ini.z, ini.h); c.nav = { from: ini.from, to: ini.to, edge: ini.edge, stuck: 0, back: 0 }; }
        Math.random = azar(k * 977 + 5); const S = { min: 1e9, t: 0, quieta: 0, atras: 0, dist: 0, traza: [] }; let x = c.pos.x, z = c.pos.z;
        for (let n = 0; n < 240 && Q.cars.includes(c); n++) {
          Q.level = 3; Q.hidden = 0; Q.seen = true; Q.lastSeen.x = P.pos.x; Q.lastSeen.z = P.pos.z; await H.corre(1 / 6); const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z);
          S.dist += Math.hypot(c.pos.x - x, c.pos.z - z); x = c.pos.x; z = c.pos.z; if (c.absSpeed < 1) S.quieta += 1 / 6; if (c.nav.back > 0) S.atras += 1 / 6;
          if (n % 3 === 0) S.traza.push([+(x - X).toFixed(1), +(z - Z).toFixed(1), +c.heading.toFixed(2), +c.speed.toFixed(1), +c.nav.to.x.toFixed(0) - X, +c.nav.to.z.toFixed(0) - Z, +(c.nav.back || 0).toFixed(1), +(c.lift || 0).toFixed(1), +(c.damage || 0).toFixed(2)]);
          if (d < S.min) { S.min = d; S.t = n / 6; } if (d < 14) break;
        }
        S.sigue = Q.cars.includes(c); Math.random = suyo; R[kind] = S;
      }
      return R;
    }, [k, X, Z]);
    if (!r) { console.log('sin patrulla', k); continue; }
    T.push(r); const u = (s) => `${Math.round(s.min)} m en ${Math.round(s.t)} s (quieta ${s.quieta.toFixed(0)} s, atrás ${s.atras.toFixed(0)} s, anduvo ${Math.round(s.dist)} m${s.sigue ? '' : ', la quitaron'})`; console.log(k, 'moto', u(r.moto), '| pol', u(r.pol));
  }
  const ll = (k) => T.filter((r) => r[k].min < 14).length; fs.writeFileSync(`${out}/caza.json`, JSON.stringify(T));
  check('la moto te alcanza tantas veces como el patrullero', ll('moto') >= ll('pol') - 2, { moto: ll('moto'), pol: ll('pol'), de: T.length });
} else if (parte === 'barrios') { // el juego solo, con su tráfico y su gente
  const Z0 = [['Las Malvinas', -2623, 4826], ['El Guasmo', -2200, 8200], ['Isla Trinitaria', -4600, 5200], ['Suburbio', -6000, 3300], ['Monte Sinaí', -12754, -8509], ['Flor de Bastión', -9845, -10305]];
  const lista = tel ? [Z0[1], Z0[3], Z0[4]] : Z0, max = tel ? 1 : 2;
  await E((tel) => { window.__gye.police.lowSpec = tel; }, tel); // esta máquina cuenta como teléfono por sus pocos núcleos
  for (const [nom, x, z] of [...lista, ['Centro', 53, -565]]) {
    const r = await E(async ([x, z, centro]) => {
      const g = window.__gye, H = window.__H, P = g.player, Q = g.police, S = { t: null, max: 0, todas: 0, dist: 0, fuera: 0, n: 0, trabada: 0, dos: 0 }; Q.level = 0; for (const c of [...Q.cars]) Q.dropCar(c);
      P.vehicle = null; P.mesh.visible = true; g.setView(false);
      const cal = () => { let b = null, m = 1e9; for (const c of [0]) for (let a = 0; a < 6.28; a += 0.5) for (let d = 0; d < 60; d += 6) { const u = x + Math.cos(a) * d, w = z + Math.sin(a) * d; if (d < m && !g.world.blocked(u, w, 0.6)) { m = d; b = [u, w]; } } return b || [x, z]; };
      P.pos.x = x; P.pos.z = z; await H.listo(); [P.pos.x, P.pos.z] = cal(); const q = [P.pos.x, P.pos.z], de = new Map();
      for (let k = 0; k < 60 * 6; k++) {
        await H.corre(1 / 6); P.pos.x = q[0]; P.pos.z = q[1]; P.health = 100; const T = Q.cars.filter((c) => c.driver === 'police' && c.kind === 'moto'), M = T.filter((c) => c.par);
        S.todas = Math.max(S.todas, T.length); S.max = Math.max(S.max, M.length); if (M.length && S.t === null) S.t = k / 6;
        for (const c of M) { const a = de.get(c); if (a) S.dist += Math.hypot(c.pos.x - a[0], c.pos.z - a[1]); de.set(c, [c.pos.x, c.pos.z]); S.n++; if (c.nav && !Q.enPeligro(c.nav.edge)) S.fuera++; S.trabada = Math.max(S.trabada, c.nav.stucks || 0); }
        if (centro ? k > 45 * 6 : S.max >= centro.max && k > 45 * 6) break;
      }
      S.parejas = de.size; S.fuera = S.n ? S.fuera / S.n : 0; S.sector = g.world.sectors.at(q[0], q[1]);
      // para la foto: a unos metros de la que esté más cerca, andando sola
      const c = (window.__c = [...de.keys()].filter((c) => Q.cars.includes(c)).sort((a, b) => Math.hypot(a.pos.x - q[0], a.pos.z - q[1]) - Math.hypot(b.pos.x - q[0], b.pos.z - q[1]))[0]);
      if (c && !centro) { P.pos.x = c.pos.x; P.pos.z = c.pos.z; await H.listo(); }
      return S;
    }, [x, z, nom === 'Centro']);
    if (nom === 'Centro') { check('en el centro no hay parejas, solo la moto de siempre', r.max === 0 && r.todas <= 1, r); continue; }
    check(`${nom}: salen parejas en moto`, r.max >= 1 && r.max <= max && r.dist > 60, r); check(`${nom}: se quedan en su barrio`, r.fuera < 0.15 && r.trabada < 4, r);
    for (const [vista, baja] of [['arriba', false], ['detras', true]]) {
      const u = await E(async ([baja, CAM, nom]) => {
        const g = window.__gye, H = window.__H, P = g.player, c = window.__c; if (!c || !g.police.cars.includes(c)) return null; g.setView(baja);
        const pega = () => { const h = c.heading; P.pos.x = c.pos.x - Math.cos(h) * 6 - Math.sin(h) * 1.5; P.pos.z = c.pos.z - Math.sin(h) * 6 + Math.cos(h) * 1.5; P.heading = h; P.health = 100; }; pega(); g.traffic.timer = 0; await H.corre(2.5, () => { pega(); }); return { r: H.ve(c), u: H.hoja(c, CAM, 620, 520, nom) };
      }, [baja, CAM, nom]);
      if (!u) { nota(`${nom}: ya se había ido`, vista); break; }
      const k = nom.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ /g, '-');
      if (!baja) { guarda(`${pre}-${k}-moto`, u.u); check(`${nom}: van dos`, u.r.policia && u.r.par, u.r); } await foto(`${pre}-${k}-${vista}`);
    }
  }
} else if (parte === 'tunel') { // entra manejando al más corto y se detiene en la mitad
  for (const [vista, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async ([baja, ID]) => {
      const espera = (ms) => new Promise((r) => setTimeout(r, ms)), g = window.__gye, H = window.__H, P = g.player, el = g.elevated, p = el.paths.filter((q) => q.kind === 't').sort((a, b) => a.sB - a.sA - b.sB + b.sA)[0]; H.sinPatrullas();
      const S = el.samples(p, Math.max(0, p.sA - 5), Math.min(p.L, p.sB + 5), 3).map((q) => [q.x, q.z]), h = Math.atan2(S[1][1] - S[0][1], S[1][0] - S[0][0]);
      if (window.__m) { P.vehicle = null; g.traffic.removeVehicle(window.__m); } P.pos.x = S[0][0]; P.pos.z = S[0][1]; P.mesh.visible = true;
      const v = (window.__m = H.nuevo(ID, S[0][0], S[0][1], h)); H.sube(v); H.solo(); g.setView(baja); H.p.piloto = null; H.r = null; Object.assign(H.p, { t: 0, s: 0, b: true }); await H.listo(); await H.baja([v]);
      H.pon(v, S[0][0], S[0][1], h); await H.corre(0.8); H.p.b = false; H.r = H.trazo(S); H.piloto(14); await H.corre(40, () => H.r.i / H.r.P.length >= 0.5);
      const capas = (o) => { const q = new Set(); o.traverse((m) => m.isMesh && q.add(m.layers.mask)); return [...q].join(); };
      // la pareja, delante de la mía
      H.conPatrullas(); let c = null, pareja = null; const pasa = P.pos.x; c = window.__c || (window.__c = await H.patrulla('moto', 53, -565, h, true)); H.sinPatrullas();
      if (c) { c.lights = true; const co = Math.cos(v.heading), si = Math.sin(v.heading), pega = () => { c.pos.x = v.pos.x + co * 5; c.pos.z = v.pos.z + si * 5; c.heading = v.heading; c.el = v.el; c.elQ = v.elQ; c.lift = v.lift; c.vel.x = c.vel.z = 0; }; c.keep = true; const va = () => { pega(); c.sync(); }; v.vel.x = v.vel.z = 0; H.p.piloto = null; Object.assign(H.p, { t: 0, s: 0, b: true }); for (let k = 0; k < 40; k++) { await H.corre(0.1, va); const u = c.mesh.userData.body.userData; if (u.partes && u.par) break; await espera(100); } await H.corre(0.6, va); va(); pareja = { capas: capas(c.mesh.userData.body), lift: c.lift, ...H.ve(c) }; }
      return { pareja, ...H.como(v), moto: capas(v.mesh.userData.body), suyas: capas(P.mesh), lift: v.lift, n: p.n };
    }, [baja, ID]);
    bien(`túnel ${vista}`, r); check(`túnel ${vista}: adentro, toda en la misma capa`, r.moto === r.suyas && r.lift < -1.5, r); check(`túnel ${vista}: la pareja, en la misma capa`, !r.pareja || r.pareja.capas === r.moto, r.pareja); await foto(`${pre}-${vista}`);
  }
} else if (parte === 'sube') {
  for (const lado of [-1, 1]) {
    const r = await E(async ([lado, ID]) => {
      const g = window.__gye, H = window.__H, P = g.player, h = 1.2; const x = 53, z = -565; H.sinPatrullas();
      for (const w of [...g.traffic.vehicles]) if (w !== g.ownCar) { if (P.vehicle === w) P.vehicle = null; g.traffic.removeVehicle(w); }
      P.vehicle = null; P.entering = null; P.mesh.visible = true; H.solo(); const v = (window.__m = H.nuevo(ID, x, z, h)); v.locked = false; v.driver = null; v.keep = true; v.fuel = 1; g.setView(true); H.p.b = false;
      P.pos.x = x + 0.2 * Math.cos(h) - lado * 2 * Math.sin(h); P.pos.z = z + 0.2 * Math.sin(h) + lado * 2 * Math.cos(h); P.heading = Math.atan2(z - P.pos.z, x - P.pos.x); await H.listo(); await H.baja([v]);
      const T = [], cam = [[-2.8, lado * -3.0, 1.7, 0.85, 34]], tira = (t) => T.push(H.hoja(v, cam, 360, 400, t));
      const una = async (seg, nom, fin) => { for (let i = 0; i <= seg * 60; i++) { if (i % 7 === 0) tira(`${nom} ${(i / 60).toFixed(2)} s`); await H.corre(1 / 60); if (fin && fin()) { tira(`${nom} ${(i / 60).toFixed(2)} s, listo`); break; } } };
      P.near = v; const st = P.toggleCar(true); await una(5, 'sube', () => P.vehicle === v); const dentro = P.vehicle === v; const c = H.como(v); await una(0.4, 'sentado'); H.p.b = true; await H.corre(0.6);
      const off = P.toggleCar(true); await una(1.8, 'baja'); await H.corre(1);
      const m = P.mesh; return { T, st, off, dentro, c, fuera: !P.vehicle && m.visible && !m.userData.board };
    }, [lado, ID]);
    const nom = `${pre}-${lado < 0 ? 'izq' : 'der'}`;
    const u = await E(async (T) => { const cols = 7, c = document.createElement('canvas'), I = await Promise.all(T.map((t) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = t; }))); c.width = cols * 360; c.height = Math.ceil(I.length / cols) * 400; const x = c.getContext('2d'); I.forEach((i, k) => x.drawImage(i, (k % cols) * 360, Math.floor(k / cols) * 400)); return c.toDataURL('image/jpeg', 0.85); }, r.T);
    guarda(nom, u); delete r.T; check(`${nom}: sube y se queda a la vista`, r.dentro && r.c.el, r); check(`${nom}: baja y queda de pie`, r.fuera, r);
  }
} else if (parte === 'rend') { // en la misma página y alternados
  for (const [n, baja] of [['arriba', false], ['detras', true]]) {
    const r = await E(async ([baja, ID]) => {
      const g = window.__gye, H = window.__H, P = g.player, h = 1.8, x = 53, z = -565, R = {}, i = g.renderer.info, gl = g.renderer.getContext(), px = new Uint8Array(4), med = (l) => l.sort((a, b) => a - b)[l.length >> 1];
      const V = (window.__V ||= { 'manejar la moto de la calle': H.nuevo('moto_', x, z, h), 'manejar la moto de la Policía': H.nuevo(ID, x, z, h), 'manejar un Soluto': H.nuevo('m_kia_soluto', x, z, h) });
      for (const v of Object.values(V)) v.keep = true; g.setView(baja); Object.assign(H.p, { t: 0, s: 0, b: true });
      const fuera = (v) => { v.driver = null; H.pon(v, x + 4000, z, h); }, mide = async (nom) => {
        const q = (R[nom] ||= { T: [], J: [], calls: 0, tris: 0 }); await H.corre(0.8); i.autoReset = false;
        for (let k = 0; k < 14; k++) { window.__ver = false; let t = window.__reloj(); window.__tick(); q.J.push(window.__reloj() - t); window.__ver = true; i.reset(); t = window.__reloj(); window.__tick(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (k > 1) q.T.push(window.__reloj() - t); q.calls = Math.max(q.calls, i.render.calls); q.tris = Math.max(q.tris, i.render.triangles); }
        window.__ver = false; i.autoReset = true;
      };
      const solo = () => { for (const v of [...g.traffic.vehicles]) if (!v.keep && v !== g.ownCar) g.traffic.removeVehicle(v); }; H.solo = solo; g.traffic.maxCars = g.traffic.maxPeds = 0; g.traffic.life.spawnAny = () => {};
      if (!window.__listo) { window.__listo = true; H.sube(V['manejar la moto de la Policía']); await H.listo(); H.conPatrullas(); window.__pm = await H.patrulla('moto', x + 9, z, h); window.__pp = await H.patrulla('moto', x + 9, z, h, true); window.__pc = await H.patrulla('pol', x + 9, z, h); H.sinPatrullas(); if (window.__pm) await H.baja([V['manejar la moto de la Policía'], window.__pm, window.__pp], (u, v) => v === V['manejar la moto de la Policía'] || u.partes); for (const c of [window.__pm, window.__pp, window.__pc]) if (c) c.lights = true; }
      solo(); const pm = window.__pm, pp = window.__pp, pc = window.__pc, lejos = (c) => c && H.pon(c, x + 4000, z, h);
      for (let vez = 0; vez < 2; vez++) {
        lejos(pm); lejos(pp); lejos(pc);
        for (const [nom, v] of Object.entries(V)) { for (const w of Object.values(V)) if (w !== v) fuera(w); H.pon(v, x, z, h); H.sube(v); await mide(nom); }
        const co = Math.cos(h), si = Math.sin(h), al = (c) => H.pon(c, x + co * 5 + si * 3, z + si * 5 - co * 3, h);
        await mide('al lado, nada'); if (pm) { al(pm); await mide('al lado, la patrulla en moto'); lejos(pm); } if (pp) { al(pp); await mide('al lado, la pareja en moto'); lejos(pp); } if (pc) { al(pc); await mide('al lado, un patrullero'); lejos(pc); }
      }
      if (pp) H.pon(pp, x + Math.cos(h) * 5 + Math.sin(h) * 3, z + Math.sin(h) * 5 - Math.cos(h) * 3, h);
      const v = V['manejar la moto de la Policía']; for (const w of Object.values(V)) if (w !== v) fuera(w); H.pon(v, x, z, h); H.sube(v); await H.corre(1);
      return Object.fromEntries(Object.entries(R).map(([k, q]) => [k, { calls: q.calls, tris: q.tris, ms: Math.round(med(q.T)), js: +med(q.J).toFixed(2) }]));
    }, [baja, ID]);
    for (const [k, q] of Object.entries(r)) nota(`${n}, ${k}`, q); await foto(`${pre}-${n}`);
  }
} else if (parte === 'panel') {
  await E(async () => { window.__virt = false; window.__ver = true; });
  const r = await E(async (ID) => {
    const g = window.__gye, espera = (ms) => new Promise((r) => setTimeout(r, ms)); g.admin.open(); await espera(1500); const n = g.admin.items.filter((q) => q.type === ID).length, it = g.admin.items.find((q) => q.type === ID); if (!it) return { n }; g.admin.show(it, true); await espera(9000);
    const m = g.admin.model, u = m && m.children[0].userData.body.userData; return { n, cur: g.admin.cur && g.admin.cur.name, grupo: it.group, dir: !!(u && u.dir && u.dir.visible), partes: u && u.partes && u.partes.length, colores: document.querySelectorAll('#admin [data-coladd]').length };
  }, ID);
  check('Admin: sale una vez, con su modelo, su policía y entre las hechas con Tripo', r.n === 1 && r.dir && r.partes === 3 && /Tripo/.test(r.grupo), r);
  await page.waitForTimeout(1000); await page.screenshot({ path: `${out}/${pre}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
res.fallas = fallas;
fs.writeFileSync(`${out}/${pre}.json`, JSON.stringify(res, r2, 1));
await browser.close();
console.log(fallas ? `=== ${fallas} fallas` : '=== todo bien');
process.exit(fallas && !antes ? 1 : 0);
