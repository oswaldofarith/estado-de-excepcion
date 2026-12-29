// El tráiler hecho con la lámina (src/trailer3d.js), con y sin contenedor, en el juego de verdad y en Chromium sin pantalla.
// Uso (con el juego en BASE): node pipeline/shots-trailer3d.mjs <carpeta> <pc|tel>-<parte>
//  hojas:  los dos costados, frente, atrás, arriba y tres cuartos, con y sin contenedor, recto y doblado; de lejos y de noche.
//  calle:  uno del tráfico va por su ruta de carga y dobla en una esquina; y los parqueados del puerto.
//  manejo: el jugador se sube, lo maneja, dobla, choca y se baja; se abolla, se quema y se arregla.
//  peso:   seis a la vista: triángulos, dibujos, memoria y tiempo por cuadro (corre igual en main, para comparar).
// El reloj es propio (1/60 s por cuadro): sale igual aunque aquí se dibuje lento.
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', [size, parte] = (process.argv[3] || 'pc-hojas').split('-');
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(size === 'tel' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const errores = [], pedidos = [];
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text() + ' ' + (m.location().url || '')); });
page.on('request', (r) => pedidos.push(r.url()));
let fallas = 0;
const lineas = [];
const check = (n, ok, extra = '') => { if (!ok) fallas++; const l = `${ok ? 'ok   ' : 'FALLA'} ${size}-${parte}: ${n} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`; lineas.push(l); console.log(l); };
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  let cola = [];
  window.__virt = false; window.__t = 0;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = performance.now(); };
});
const E = (f, a) => page.evaluate(f, a);
async function abrir(q) {
  await page.goto(base + '?' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (size === 'tel') await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(2500);
  await E(() => {
    const g = window.__gye, P = g.player, THREE = g.THREE, H = {};
    const R = g.look.render.bind(g.look);
    window.__ver = true; g.look.render = (x) => { if (window.__ver) R(x); };
    window.__p = null;
    const up = P.update.bind(P);
    P.update = (dt) => {
      const v = P.vehicle;
      if (!v || !window.__p) return up(dt);
      const tenia = Object.hasOwn(v, 'drive'), d = v.drive, p = window.__p;
      v.drive = (h) => d.call(v, h, p.t, p.s, p.b);
      const mio = v.drive;
      try { up(dt); } finally { if (v.drive === mio) { if (tenia) v.drive = d; else delete v.drive; } }
    };
    const espera = (H.espera = (ms) => new Promise((r) => setTimeout(r, ms)));
    H.corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; window.__ver = false; for (; i < n; i++) { window.__tick(); if (i % 30 === 29) await espera(4); if (f && f(i / 60)) break; } window.__ver = true; return i / 60; };
    H.nuevo = (tipo, x, z, h) => { const V = g.ownCar.constructor, v = new V(g.world, tipo, x, z, h); g.traffic.addVehicle(v); return v; };
    H.solo = () => { const T = g.traffic; T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; for (const v of [...T.vehicles]) if (v !== P.vehicle && v !== g.ownCar) T.removeVehicle(v); };
    // en Boyacá, derecho y despejado
    H.enCalle = (tipo = 'rig_p0') => { P.pos.x = 50; P.pos.z = -570; const h = Math.atan2(115, -29), v = H.nuevo(tipo, 53 + Math.cos(h) * 14, -565 + Math.sin(h) * 14, h); return v; };
    H.lejosMio = () => { if (g.ownCar) { g.ownCar.pos.x += 60; g.ownCar.pos.z += 60; g.ownCar.sync(); } };
    H.lv = (v) => v.mesh.userData.body.userData.rigLv;
    H.listo = async (v, lv = 1, ms = 40000) => { const t = performance.now(); while (H.lv(v) !== lv && performance.now() - t < ms) { await H.corre(0.4); await espera(60); } return H.lv(v) === lv; };
    H.tris = (v) => { let n = 0; v.mesh.traverse((o) => { if (o.isMesh && o.visible && o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); };
    H.rel = (v) => { const a = v.rear.h - v.heading; return Math.atan2(Math.sin(a), Math.cos(a)); };
    // dobla el bus quieto: pone la cola a ese ángulo
    H.dobla = (v, rel) => { const j = 2.7, T = 5.3, c = Math.cos, s = Math.sin, h = v.heading, hx = v.pos.x - c(h) * j, hz = v.pos.z - s(h) * j; v.rear = { x: hx - c(h + rel) * T, z: hz - s(h + rel) * T, h: h + rel }; v.sync(); };
    H.noche = (v, on) => { v.driver = on ? 'ai' : null; };
    // vista [adelante, a la derecha, alto, alto al que mira, campo, mira adelante, orto] desde el centro del bus
    H.foto = (v, views, cols, tw, th, limpio) => {
      const c = document.createElement('canvas'); c.width = cols * tw; c.height = Math.ceil(views.length / cols) * th;
      const cx = c.getContext('2d'), tapados = [], fondo = g.scene.background, niebla = g.scene.fog;
      if (limpio) {
        for (let o = v.mesh; o.parent; o = o.parent) for (const q of o.parent.children) if (q !== o && !q.isLight && q.visible) { tapados.push(q); q.visible = false; }
        g.scene.background = new THREE.Color('#d9dde0'); g.scene.fog = null;
      }
      const el = g.renderer.domElement, asp = el.width / el.height;
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading), en = (a, b) => [v.pos.x + fx * a - fz * b, v.pos.z + fz * a + fx * b];
      views.forEach(([a, b, h, ly, campo, la = 0, orto = 0, lb = 0], i) => {
        const cw = Math.min(el.width, (el.height * tw) / th);
        let cam;
        if (orto) { const w = (orto / 2) * (el.width / cw), q = w / asp; cam = new THREE.OrthographicCamera(-w, w, q, -q, 0.1, 400); }
        else { cam = g.camera.clone(); cam.aspect = asp; const t = Math.tan((campo * Math.PI) / 360) * (tw / th) * (el.width / cw); cam.fov = (Math.atan(t / asp) * 360) / Math.PI; cam.near = 0.1; }
        cam.updateProjectionMatrix();
        const [x, z] = en(a, b), [mx, mz] = en(la, lb);
        cam.position.set(x, v.y + h, z); if (h > 25) cam.up.set(fz, 0, -fx); cam.lookAt(mx, v.y + ly, mz);
        g.renderer.render(g.scene, cam);
        const ch = (cw * th) / tw;
        cx.drawImage(el, (el.width - cw) / 2, (el.height - ch) / 2, cw, ch, (i % cols) * tw, Math.floor(i / cols) * th, tw, th);
      });
      for (const q of tapados) q.visible = true;
      g.scene.background = fondo; g.scene.fog = niebla;
      return c.toDataURL('image/jpeg', 0.9);
    };
    window.__H = H;
  });
  await E(() => window.__quieto());
}
const guarda = (f, url) => fs.writeFileSync(`${out}/${size}-${f}`, Buffer.from(url.split(',')[1], 'base64'));
const foto = (f, views, cols, tw, th, limpio) => E(([v, c, w, h, l]) => window.__H.foto(window.__v, v, c, w, h, l), [views, cols, tw, th, !!limpio]).then((u) => guarda(f, u));
const pantalla = async (f) => { try { await E(() => { window.__ver = true; window.__tick(); window.__tick(); }); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${size}-${f}`, type: 'jpeg', quality: 85, timeout: 90000 }); } catch (e) { console.log('sin captura', f, String(e).split('\n')[0]); } };
const CX = -5.1; // el centro del tráiler completo, desde el centro del cabezal
const LISO = '53,-565';

if (parte === 'hojas') {
  await abrir(`en=${LISO}&hora=11`);
  for (const [tipo, n] of [['rig_p0', 'con'], ['rig_p10', 'sin']]) {
    const r = await E(async (tipo) => {
      const g = window.__gye, H = window.__H; if (window.__v) g.traffic.removeVehicle(window.__v); H.solo(); g.daynight.speed = 0;
      H.lejosMio(); const v = (window.__v = H.enCalle(tipo));
      const ok = await H.listo(v), U = v.mesh.userData, b = U.body;
      return { ok, tris: H.tris(v), ruedas: b.userData.wheels.length + U.rear.userData.body.userData.wheels.length, tex: b.material.map.image.width, t: [v.t.L, v.t.W, v.t.H] };
    }, tipo);
    check(`${n} contenedor: llega el modelo entero, con doce ruedas y su textura`, r.ok && r.ruedas === 12 && r.tex >= 1024, r);
    await foto(`${n}-costado-izquierdo.jpg`, [[CX, -40, 2.3, 2.3, 0, CX, 19.4]], 1, 1800, 480, true);
    await foto(`${n}-costado-derecho.jpg`, [[CX, 40, 2.3, 2.3, 0, CX, 19.4]], 1, 1800, 480, true);
    await foto(`${n}-frente-atras.jpg`, [[40, 0, 2.1, 2.1, 0, 0, 4.6], [-60, 0, 2.1, 2.1, 0, 0, 4.6]], 2, 720, 720, true);
    await foto(`${n}-arriba.jpg`, [[CX, 0, 40, 0, 0, CX, 19.4]], 1, 1800, 440, true);
    await foto(`${n}-tres-cuartos.jpg`, [[11, -8, 3, 1.9, 44, -2.5], [11, 8, 3, 1.9, 44, -2.5], [-21, -9, 4, 1.7, 42, -6], [-21, 9, 4, 1.7, 42, -6]], 2, 900, 560, false);
    await foto(`${n}-detalles.jpg`, [[7.5, -3.6, 2, 1.7, 40, 1.5], [-3, -6.5, 2.6, 1.3, 50, -3], [-14, -6, 2, 0.8, 50, -12], [-3, 6.5, 2.2, 1.2, 55, -2]], 2, 900, 560, false);
    const q = await E(async () => { const H = window.__H, v = window.__v; H.dobla(v, 0.8); return +H.rel(v).toFixed(2); });
    check(`${n} contenedor: se dobla`, Math.abs(q - 0.8) < 0.02, String(q));
    await foto(`${n}-doblado.jpg`, [[-5, -15, 6, 1.6, 46, -5], [-5, 15, 6, 1.6, 46, -5], [-5, 0, 40, 0, 0, -5, 19], [-3, -7, 3.6, 1.6, 50, -2.6]], 2, 900, 560, true);
    await E(() => window.__H.dobla(window.__v, 0));
    const l = await E(async () => { const g = window.__gye, H = window.__H, v = window.__v, p = g.player.pos, x = p.x, z = p.z; window.__pos = [x, z]; p.x += 85; const ok = await H.listo(v, 2); return { ok, tris: H.tris(v) }; });
    check(`${n} contenedor: a 85 m usa el liviano`, l.ok && l.tris < 5200, l);
    await foto(`${n}-lejos.jpg`, [[70, -8, 7, 1.5, 16, CX], [-80, 8, 7, 1.5, 16, CX]], 2, 900, 440, false);
    const c = await E(async () => { const g = window.__gye, H = window.__H, p = g.player.pos; [p.x, p.z] = window.__pos; return H.listo(window.__v, 1); });
    check(`${n} contenedor: y de cerca vuelve el entero`, c);
  }
  await abrir(`en=${LISO}&hora=20.5`);
  for (const [tipo, n] of [['rig_p0', 'con'], ['rig_p10', 'sin']]) {
    await E(async (tipo) => { const g = window.__gye, H = window.__H; if (window.__v && g.traffic.vehicles.includes(window.__v)) g.traffic.removeVehicle(window.__v); H.solo(); H.lejosMio(); const v = (window.__v = H.enCalle(tipo)); await H.listo(v); v.driver = 'parado'; v.sync(); }, tipo);
    await foto(`${n}-noche.jpg`, [[11, -7, 2.8, 1.8, 46, -1.5], [-21, -9, 4, 1.7, 42, -6]], 2, 900, 560, false);
  }
}

if (parte === 'calle') {
  await abrir('en=puerto&hora=16');
  await E(() => { const D = window.__gye.daynight; D.update = () => { D.hour = 15.5; D.apply(); }; }); // siempre de día, para las fotos
  // uno del tráfico, por su ruta de carga: se lo sigue hasta que dobla
  const c = await E(async () => {
    const g = window.__gye, H = window.__H, T = g.traffic, P = g.player; g.damage.off = true; g.daynight.speed = 0;
    await H.corre(2);
    const res = []; let mejor = 0;
    const busca = () => { for (let k = 0; k < 4000; k++) { const n = T.vehicles.length; T.spawnCar(P.pos.x, P.pos.z); if (T.vehicles.length > n) { const v = T.vehicles[T.vehicles.length - 1]; if (v.type === 'trailer40') return v; T.removeVehicle(v); } } return null; };
    const sigue = (v) => { P.pos.x = v.pos.x + 13; P.pos.z = v.pos.z + 13; };
    // cerca de los retornos de la 25 de Julio (en el puerto y en la Perimetral), donde se dobla de verdad
    const lugares = [[-2021, 8500], [-1300, 5500], [-1410, 5250], [-2021, 8500], [-1267, 6100], [-4390, 5150]];
    for (let k = 0; k < 6 && mejor < 0.6; k++) {
      [P.pos.x, P.pos.z] = lugares[k]; await H.corre(1.5); await H.espera(1500); await H.corre(0.5);
      for (const o of [...T.vehicles]) if (o.driver === 'ai' && !o.metro && !o.parkSlot) T.removeVehicle(o); // que quepa uno de carga
      const v = busca(); if (!v) { res.push('no salió ' + lugares[k]); continue; }
      sigue(v); await H.corre(0.6, () => sigue(v)); await H.espera(1200); await H.listo(v);
      const x0 = v.pos.x, z0 = v.pos.z; let m = 0, quieto = 0;
      const t = await H.corre(70, () => { sigue(v); if (!T.vehicles.includes(v)) return true; const a = Math.abs(H.rel(v)); if (a > m) m = a; quieto = v.speed < 0.3 ? quieto + 1 : 0; return quieto > 900 || (a < m - 0.03 && m > 0.5); });
      res.push([v.mesh.userData.pinta.box ? 'con' : 'sin', +(m * 57.3).toFixed(0), +Math.hypot(v.pos.x - x0, v.pos.z - z0).toFixed(0), +t.toFixed(0), H.lv(v)]);
      if (m > mejor && T.vehicles.includes(v)) { mejor = m; await H.listo(v); window.__v = v; const d = H.rel(v) > 0 ? 1 : -1; window.__foto = H.foto(v, [[9, d * 14, 6.5, 1.6, 48, -4], [-18, d * 12, 6.5, 1.6, 48, -5], [-5.1, 0, 36, 0, 52, -5.1], [-3, d * 8, 3, 1.6, 55, -3]], 2, 900, 560, false); }
      if (T.vehicles.includes(v) && mejor < 0.6) T.removeVehicle(v);
    }
    return { res, mejor: +(mejor * 57.3).toFixed(0) };
  });
  check('uno del tráfico anda por su ruta y se dobla en la esquina', c.mejor > 15, c);
  if (c.mejor) { guarda('curva.jpg', await E(() => window.__foto)); await foto('avenida.jpg', [[20, 8, 3.4, 1.9, 42, -2]], 1, 1500, 844, false); await pantalla('juego-calle.jpg'); }
  // los del patio: el dibujo de lejos (una sola malla por puesto) y el de verdad al acercarse
  const p = await E(async () => {
    const g = window.__gye, H = window.__H, P = g.player, o = [];
    for (const [pre, clase] of [['rig_p0', 'rig_box'], ['rig_p10', 'rig_flat']]) {
      // el patio de contenedores junto a la 25 de Julio (y si ahí no hay, la fila de afuera del puerto)
      let s = null;
      for (const L of [[-1825, 8440], [-2577, 9300]]) {
        P.pos.x = L[0]; P.pos.z = L[1];
        for (let i = 0; i < 8 && !s; i++) { await H.corre(0.7); await H.espera(700); s = g.parked.findType(clase, P.pos.x, P.pos.z, 260); }
        if (s) break;
      }
      if (!s) { o.push([pre, 'no hay']); continue; }
      P.pos.x = s.x + 60; P.pos.z = s.z + 20; await H.corre(2); await H.espera(2500); await H.corre(2);
      const f = { pos: { x: s.x, z: s.z }, heading: s.a, y: g.parked.ground ? g.landmarks && P.pos.y || 0 : 0 }; 
      window['__' + pre] = H.foto(f, [[14, -13, 6, 1.8, 50, -5], [-26, 12, 7, 1.8, 50, -5]], 2, 900, 560, false);
      P.pos.x = s.x - Math.sin(s.a) * 7; P.pos.z = s.z + Math.cos(s.a) * 7; await H.corre(2);
      const v = g.traffic.vehicles.find((w) => w.parkSlot && Math.hypot(w.pos.x - s.x, w.pos.z - s.z) < 0.5); if (v) await H.listo(v);
      o.push([pre, !!v, v && v.type, v && H.lv(v)]);
      if (v) window['__c' + pre] = H.foto(v, [[14, -13, 6, 1.8, 50, -5], [-26, 12, 7, 1.8, 50, -5]], 2, 900, 560, false);
    }
    return o;
  });
  for (const pre of ['rig_p0', 'rig_p10']) for (const [k, n] of [['__', 'lejos'], ['__c', 'cerca']]) { const u = await E((q) => window[q] || null, k + pre); if (u) guarda(`patio-${pre === 'rig_p0' ? 'con' : 'sin'}-${n}.jpg`, u); }
  check('en el puerto hay parqueados, con y sin contenedor, y de cerca son de verdad', p.every((q) => q[1] === true && q[3] === 1), p);
}

if (parte === 'manejo') {
  await abrir(`en=${LISO}&hora=10`);
  await page.waitForFunction(() => window.__gye.manejo && window.__gye.manejo.R, null, { timeout: 90000 });
  const r = await E(async () => {
    const g = window.__gye, H = window.__H, P = g.player, h = Math.atan2(-450 + 565, 24 - 53);
    const v = (window.__v = H.nuevo('rig_p0', 53, -565, h));
    await H.listo(v); H.solo(); if (!g.traffic.vehicles.includes(v)) g.traffic.addVehicle(v);
    P.pos.x = v.pos.x + Math.cos(h) * 1.5 + Math.sin(h) * 2.4; P.pos.z = v.pos.z + Math.sin(h) * 1.5 - Math.cos(h) * 2.4; await H.corre(0.2);
    P.toggleCar(true); window.__sube = []; const ts = await H.corre(8, (t) => { if (window.__sube.length < 8 && t > 0.5 * window.__sube.length) { window.__ver = true; window.__sube.push(H.foto(v, [[4.6, -6, 2.4, 1.5, 42, 1.4]], 1, 520, 420, false)); window.__ver = false; } return P.vehicle === v; });
    const o = { sube: P.vehicle === v, ts };
    if (P.vehicle !== v) { v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; }
    window.__p = { t: 0, s: 0, b: false }; await H.corre(1);
    const alto = () => { let m = [9, -9]; for (const w of [...v.mesh.userData.body.userData.wheels, ...v.mesh.userData.rear.userData.body.userData.wheels]) { const p = w.getWorldPosition(new g.THREE.Vector3()); w.geometry.computeBoundingBox(); const a = p.y + w.geometry.boundingBox.min.y - v.y; m = [Math.min(m[0], a), Math.max(m[1], a)]; } return m.map((q) => +q.toFixed(3)); };
    o.suelo = alto();
    o.fis = !!v.fis; window.__p.t = 1; let vm = 0; await H.corre(7, () => { vm = Math.max(vm, v.speed); return v.speed > 8; }); o.kmh = +(vm * 3.6).toFixed(0);
    window.__p.t = 0.35; window.__p.s = 1; let m = 0; await H.corre(2.6, () => { m = Math.max(m, Math.abs(H.rel(v))); }); o.dobla = +(m * 57.3).toFixed(0); o.giro = +v.steerVis.toFixed(2);
    return o;
  });
  check('se sube por la puerta y lo maneja', r.sube && r.fis && r.kmh > 15, r);
  check('el remolque lo sigue al doblar', r.dobla > 8 && r.dobla < 75, String(r.dobla));
  const S = await E(() => window.__sube); for (let i = 0; i < S.length; i++) guarda(`sube-${i}.jpg`, S[i]);
  await foto('manejo-giro.jpg', [[11, 11, 4.5, 1.6, 46, -4], [-19, -10, 5, 1.6, 46, -5], [-5, 0, 34, 0, 50, -5], [6.8, -4.4, 1.5, 1.1, 42, 2]], 2, 900, 560, false);
  await pantalla('juego-manejando.jpg');
  const c = await E(async () => {
    const g = window.__gye, H = window.__H, P = g.player; window.__p = { t: 0, s: 0, b: true }; await H.corre(1); P.toggleCar(true); await H.corre(4);
    if (P.vehicle) { P.vehicle.driver = null; P.vehicle = null; } g.traffic.removeVehicle(window.__v);
    const h0 = Math.atan2(115, -29), v = (window.__v = H.nuevo('rig_p10', 53, -565, h0)); P.pos.x = 50; P.pos.z = -570; await H.listo(v);
    v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; window.__p = { t: 0, s: 0, b: false }; await H.corre(1); window.__p.t = 1; g.damage.off = false;
    // un carro atravesado delante
    const f = [Math.cos(v.heading), Math.sin(v.heading)], o = H.nuevo('sedan', v.pos.x + f[0] * 26, v.pos.z + f[1] * 26, v.heading + 1.57);
    let golpe = 0; await H.corre(7, () => { golpe = Math.max(golpe, v.impact || 0); return golpe > 2 && v.speed < 3; });
    const b = v.mesh.userData.body, movio = Math.hypot(o.vel.x, o.vel.z);
    window.__p.t = 0; window.__p.b = true; await H.corre(2);
    return { golpe: +golpe.toFixed(1), abolla: !!b.userData.dentGeo, dano: +v.damage.toFixed(2), carro: +o.damage.toFixed(2), movio: +movio.toFixed(1) };
  });
  check('choca con un carro', c.golpe > 1, c);
  await foto('choque.jpg', [[11, 6, 2.6, 1.2, 42, 1.5], [11, -6, 2.6, 1.2, 42, 1.5]], 2, 900, 560, false);
  const q = await E(async () => {
    const g = window.__gye, H = window.__H, v = window.__v, b = v.mesh.userData.body, L = v.t.L / 2, W = v.t.W / 2, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    const at = (a, s, nx, nz, imp) => g.damage.apply(v, { imp, x: v.pos.x + fx * a - fz * s, z: v.pos.z + fz * a + fx * s, nx, nz }, true);
    at(L, 0.5, -fx, -fz, 16); at(L, 0.3, -fx, -fz, 16); at(1, W, fz, -fx, 14); await H.corre(0.5); const u = b.userData, o = { abolla: !!u.dentGeo };
    window.__f1 = H.foto(v, [[11, 6, 2.6, 1.2, 42, 1.5], [6, 9, 2.6, 1.2, 42, 1]], 2, 900, 560, false);
    g.damage.char(v); await H.corre(1.5); o.negro = !b.material.map; v.burnt = false; v.fire = null; g.damage.burning.delete(v); g.damage.repair(v); await H.corre(1); o.nuevo = !!b.material.map && !u.dentGeo && H.lv(v) === 1;
    g.player.toggleCar(true); await H.corre(3); o.baja = !g.player.vehicle; return o;
  });
  guarda('abollado.jpg', await E(() => window.__f1));
  check('se abolla, se quema, se arregla y se baja', q.abolla && q.negro && q.nuevo && q.baja, q);
  await foto('arreglado.jpg', [[11, 6, 2.6, 1.2, 42, 1.5]], 1, 900, 560, false);
}

if (parte === 'peso') {
  await abrir(`en=${LISO}&hora=11`);
  const r = await E(async () => {
    const g = window.__gye, H = window.__H, P = g.player.pos, gl = g.renderer.getContext(), px = new Uint8Array(4); H.solo();
    const V = []; for (let i = 0; i < 6; i++) V.push(H.nuevo('rig_p0', P.x + 8 + (i % 2) * 20, P.z - 8 + Math.floor(i / 2) * 5, 0));
    await H.corre(2); await H.espera(6000); await H.corre(3);
    g.camera.updateMatrixWorld(true);
    const cam = g.camera.clone(); cam.position.set(P.x - 14, 14, P.z + 16); cam.lookAt(P.x + 14, 1, P.z - 3); cam.updateMatrixWorld(true);
    const mide = () => { const t = []; let i; for (let k = 0; k < 14; k++) { const a = performance.now(); g.renderer.info.autoReset = false; g.renderer.info.reset(); g.renderer.render(g.scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); i = { tri: g.renderer.info.render.triangles, dib: g.renderer.info.render.calls }; g.renderer.info.autoReset = true; } t.sort((a, b) => a - b); return { ms: +t[7].toFixed(1), ...i }; };
    // lo que cuesta moverlos: la cuenta por cuadro sin dibujar, con los seis doblándose
    const mueve = () => { const a = performance.now(); for (let k = 0; k < 600; k++) for (const v of V) { v.heading += 0.004; v.sync(); } return +((performance.now() - a) / 600).toFixed(3); };
    const con = mide(); const mem = { geo: g.renderer.info.memory.geometries, tex: g.renderer.info.memory.textures }; const sync = mueve();
    for (const v of V) v.mesh.visible = false; const sin = mide(); for (const v of V) v.mesh.visible = true;
    window.__v = V[2];
    return { con, sin, sync, mem, lv: V.map((v) => H.lv(v)), tris: H.tris(V[0]) };
  });
  check('seis tráileres a la vista', r.con.tri > r.sin.tri, r);
  const bajo = pedidos.filter((u) => /trailer_(cabezal|remolque)(-m)?\.(json|webp)/.test(u)).length;
  check('archivos del tráiler que se bajaron', true, String(bajo));
  await foto('seis.jpg', [[-26, 18, 13, 1, 50, 6]], 1, 1200, 700, false);
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
fs.writeFileSync(`${out}/${size}-${parte}.txt`, lineas.join('\n') + '\n');
await browser.close();
process.exit(fallas ? 1 : 0);
