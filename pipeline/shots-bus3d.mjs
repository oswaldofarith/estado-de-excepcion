// El articulado de la Metrovía hecho con las láminas (src/bus3d.js), en el juego de verdad y en Chromium sin pantalla.
// Uso (con el juego en BASE): node pipeline/shots-bus3d.mjs <carpeta> <pc|tel>-<parte>
//  hojas:  los dos costados, frente, atrás, arriba y tres cuartos, recto y doblado, de día; y de noche con sus luces.
//  calle:  un bus de una troncal llega a su estación, para con las puertas en el andén y sigue; se busca su curva más cerrada.
//  manejo: el jugador lo maneja, dobla, choca, y se baja; el bus se abolla, se quema y se arregla.
//  peso:   seis articulados a la vista: triángulos, dibujos, memoria y tiempo por cuadro (corre igual en main, para comparar).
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
    H.enCalle = () => { P.pos.x = 50; P.pos.z = -570; const h = Math.atan2(115, -29), v = H.nuevo('metro', 53 + Math.cos(h) * 14, -565 + Math.sin(h) * 14, h); return v; };
    H.lejosMio = () => { if (g.ownCar) { g.ownCar.pos.x += 60; g.ownCar.pos.z += 60; g.ownCar.sync(); } };
    H.lv = (v) => v.mesh.userData.body.userData.busLv;
    H.listo = async (v, lv = 1, ms = 40000) => { const t = performance.now(); while (H.lv(v) !== lv && performance.now() - t < ms) { await H.corre(0.4); await espera(60); } return H.lv(v) === lv; };
    H.tris = (v) => { let n = 0; v.mesh.traverse((o) => { if (o.isMesh && o.visible && o.geometry) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); };
    H.rel = (v) => { const a = v.rear.h - v.heading; return Math.atan2(Math.sin(a), Math.cos(a)); };
    // dobla el bus quieto: pone la cola a ese ángulo
    H.dobla = (v, rel) => { const j = 8.3582 / 2 + 0.4829, T = 5.2462 / 2 + 0.4829, c = Math.cos, s = Math.sin, h = v.heading, hx = v.pos.x - c(h) * j, hz = v.pos.z - s(h) * j; v.rear = { x: hx - c(h + rel) * T, z: hz - s(h + rel) * T, h: h + rel }; v.sync(); };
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
const CX = -3.15; // el centro del bus completo, desde el centro de la cabina
const LISO = '53,-565';

if (parte === 'hojas') {
  await abrir(`en=${LISO}&hora=11`);
  const r = await E(async () => {
    const g = window.__gye, H = window.__H; H.solo(); g.daynight.speed = 0;
    H.lejosMio(); const v = (window.__v = H.enCalle());
    const ok = await H.listo(v), U = v.mesh.userData, b = U.body;
    return { ok, tris: H.tris(v), ruedas: b.userData.wheels.length + U.rear.userData.body.userData.wheels.length, tex: b.material.map.image.width, t: [v.t.L, v.t.W, v.t.H] };
  });
  check('llega el modelo entero, con seis ruedas y su textura', r.ok && r.ruedas === 6 && r.tex >= 1024, r);
  await foto('costado-izquierdo.jpg', [[CX, -40, 1.6, 1.6, 0, CX, 15.4]], 1, 1800, 440, true);
  await foto('costado-derecho.jpg', [[CX, 40, 1.6, 1.6, 0, CX, 15.4]], 1, 1800, 440, true);
  await foto('frente-atras.jpg', [[40, 0, 1.65, 1.65, 0, 0, 3.9], [-50, 0, 1.65, 1.65, 0, 0, 3.9]], 2, 720, 720, true);
  await foto('arriba.jpg', [[CX, 0, 40, 0, 0, CX, 15.4]], 1, 1800, 440, true);
  await foto('tres-cuartos.jpg', [[11, -8, 3.2, 1.4, 38, -1.5], [11, 8, 3.2, 1.4, 38, -1.5], [-17, -8, 3.4, 1.4, 38, -4], [-17, 8, 3.4, 1.4, 38, -4]], 2, 900, 560, false);
  for (const [n, a] of [['derecha', 0.6], ['izquierda', -0.6]]) {
    const q = await E(async (a) => { const H = window.__H, v = window.__v; H.dobla(v, a); return +H.rel(v).toFixed(2); }, a);
    check(`se dobla (${n})`, Math.abs(Math.abs(q) - 0.6) < 0.02, String(q));
    await foto(`doblado-${n}.jpg`, [[-4, -13, 5, 1.3, 42, -4.5], [-4, 13, 5, 1.3, 42, -4.5], [-4.6, 0, 40, 0, 0, -4.6, 14], [-4.6, -5.5, 2.1, 1.6, 50, -4.7]], 2, 900, 560, true);
  }
  await E(() => window.__H.dobla(window.__v, 0));
  // de lejos
  const l = await E(async () => { const g = window.__gye, H = window.__H, v = window.__v, p = g.player.pos, x = p.x, z = p.z; window.__pos = [x, z]; p.x += 85; const ok = await H.listo(v, 2); return { ok, tris: H.tris(v) }; });
  check('a 85 m usa el liviano', l.ok && l.tris < 1100, l);
  await foto('lejos.jpg', [[70, -4, 7, 1.2, 13, CX], [-80, 4, 7, 1.2, 13, CX]], 2, 900, 440, false);
  const c = await E(async () => { const g = window.__gye, H = window.__H, p = g.player.pos; [p.x, p.z] = window.__pos; return H.listo(window.__v, 1); });
  check('y de cerca vuelve el entero', c);
  // de noche, andando
  await abrir(`en=${LISO}&hora=20.5`);
  await E(async () => { const g = window.__gye, H = window.__H; H.solo(); H.lejosMio(); const v = (window.__v = H.enCalle()); await H.listo(v); v.driver = 'parado'; v.sync(); });
  await foto('noche.jpg', [[12, -8, 3.2, 1.4, 38, -1.5], [-18, 8, 3.4, 1.4, 38, -4]], 2, 900, 560, false);
}

if (parte === 'calle') {
  await abrir('en=metrovia&hora=10');
  // una estación de la troncal donde el andén queda a la izquierda, y después la curva más cerrada de ese recorrido
  const r = await E(async () => {
    const g = window.__gye, H = window.__H, T = g.traffic, L = T.life; g.damage.off = true;
    L.spawnAny = () => {};
    for (const b of [...L.buses]) T.removeVehicle(b);
    const at = (R, s) => { let i = 0; while (i < R.n - 2 && R.s[i + 1] < s) i++; const l = R.s[i + 1] - R.s[i] || 1, t = (s - R.s[i]) / l, x0 = R.p[2 * i], z0 = R.p[2 * i + 1], x1 = R.p[2 * i + 2], z1 = R.p[2 * i + 3]; return { i, x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, dx: (x1 - x0) / l, dz: (z1 - z0) / l }; };
    window.__pone = async (R, s) => {
      const q = at(R, s), p = g.player.pos;
      p.x = q.x + 14; p.z = q.z + 14; await H.corre(2); await H.espera(1500); await H.corre(1);
      const l = L.laneAt(q.x, q.z, q.dx, q.dz);
      for (const o of [...T.vehicles]) if (o !== g.ownCar && Math.hypot(o.pos.x - q.x, o.pos.z - q.z) < 45) T.removeVehicle(o);
      const v = H.nuevo('metro', q.x - q.dz * l.lane, q.z + q.dx * l.lane, Math.atan2(q.dz, q.dx));
      Object.assign(v, { driver: 'ai', metro: true, id: 9000 + Math.random(), keep: true, ai: { speed: 6, stuck: 0, lane: l.lane, major: l.major }, route: { r: R, s, k: 1e6, i: q.i, lane: l.lane, want: l.lane, laneT: 1 }, dock: { st: 'cruise', s: null, last: null, scan: 0, t: 0 } });
      L.buses.push(v); window.__v = v;
      return v;
    };
    // [recorrido, estación, a cuántos metros de su inicio]
    const cand = [];
    for (const R of L.routes) if (/^T[123]$/.test(R.ref)) for (const i of R.st) {
      const s = L.stations[i]; if (s.k === 'p' || s.k === 't' || s.l < 28) continue;
      let bd = 40, bs = 0; for (let d = 90; d < R.len - 60; d += 4) { const q = at(R, d), e = Math.hypot(q.x - s.x, q.z - s.z); if (e < bd) { bd = e; bs = d; } }
      if (!bs) continue;
      const q = at(R, bs), l = L.laneAt(q.x, q.z, q.dx, q.dz), x = q.x - q.dz * l.lane, z = q.z + q.dx * l.lane;
      const izq = (s.x - x) * -q.dz + (s.z - z) * q.dx < -1;
      const dir = Math.sign(q.dx * s.ux + q.dz * s.uz) || 1, sd = Math.sign((x - s.x) * -s.uz + (z - s.z) * s.ux);
      if (izq && L.doors(s).includes(sd) && sd * dir > 0) cand.push([R, s, bs]);
    }
    const prueba = [];
    for (const [R, s, d] of cand.slice(0, 40).filter((_, i) => i % 5 === 0)) {
      const v = await window.__pone(R, d - 62); let paro = false;
      const t = await H.corre(40, () => (window.__gye.player.pos.x = v.pos.x + 12, window.__gye.player.pos.z = v.pos.z + 12, paro = v.dock.st === 'dwell' && v.dock.t < 5));
      prueba.push([R.ref, s.n, paro, +t.toFixed(1)]);
      if (paro) { const q = v.dock.s, ox = v.pos.x - q.x, oz = v.pos.z - q.z; await H.listo(v); return { prueba, cand: cand.length, est: q.n, ref: R.ref, izq: (-ox) * -Math.sin(v.heading) + (-oz) * Math.cos(v.heading) < 0, lv: H.lv(v), waiting: q.waiting.length }; }
      T.removeVehicle(v);
    }
    return { prueba, cand: cand.length };
  });
  check('para en la estación con el andén a su izquierda', !!r.est && r.izq && r.lv === 1, r);
  if (r.est) {
    await foto('estacion.jpg', [[12, 10, 5, 1.2, 42, -2.5], [-6, -5.2, 1.9, 1.5, 75, -1], [-19, 7, 4.5, 1.2, 40, -3], [CX, 0, 34, 0, 50, CX]], 2, 900, 560, false);
    await foto('avenida.jpg', [[17, 6.5, 3.2, 1.6, 40, -2]], 1, 1500, 844, false);
    await pantalla('juego-estacion.jpg');
    const s = await E(async () => { const H = window.__H, v = window.__v, g = window.__gye, x = v.pos.x, z = v.pos.z; await H.corre(16, () => (g.player.pos.x = v.pos.x + 12, g.player.pos.z = v.pos.z + 12, Math.hypot(v.pos.x - x, v.pos.z - z) > 45)); return +Math.hypot(v.pos.x - x, v.pos.z - z).toFixed(1); });
    check('y después sigue su camino', s > 12, `${s} m`);
    await foto('avenida-andando.jpg', [[16, 7, 3, 1.5, 40, -2], [-20, 6, 3.6, 1.5, 40, -3]], 2, 900, 560, false);
  }
  // la curva más cerrada de las troncales, siguiéndolo de punta a punta
  const c = await E(async () => {
    const g = window.__gye, H = window.__H, T = g.traffic, L = T.life; if (window.__v) T.removeVehicle(window.__v);
    const C = [];
    for (const R of L.routes) if (/^T[123]$/.test(R.ref)) for (let d = 60; d < R.len - 80; d += 6) {
      const h = (s) => { let i = 0; while (i < R.n - 2 && R.s[i + 1] < s) i++; return Math.atan2(R.p[2 * i + 3] - R.p[2 * i + 1], R.p[2 * i + 2] - R.p[2 * i]); };
      const a = h(d + 14) - h(d - 14), t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (t > 1 && t < 2.2) C.push([t, R, d]);
    }
    C.sort((a, b) => b[0] - a[0]);
    const res = []; let mejor = null;
    const usadas = [];
    for (const [t, R, d] of C) {
      if (res.length >= 3) break;
      if (usadas.some(([r2, d2]) => r2 === R && Math.abs(d2 - d) < 80)) continue; usadas.push([R, d]);
      const v = await window.__pone(R, d - 32); let m = 0, choques = 0, hueco = 0;
      await H.corre(22, () => { g.player.pos.x = v.pos.x + 12; g.player.pos.z = v.pos.z + 12; const a = Math.abs(H.rel(v)); if (v.impact > 2) choques++; if (a > m) m = a; if (a < m - 0.02 && m > 0.3) { hueco = 1; return true; } });
      res.push([R.ref, +(t * 57.3).toFixed(0), +(m * 57.3).toFixed(0), choques]);
      if (!mejor || m > mejor) { mejor = m; await H.listo(v); window.__c = [v, m]; window.__v = v; window.__foto = H.foto(v, [[9, 13, 6, 1.2, 46, -4], [-15, -11, 6, 1.2, 46, -4], [-4, 0, 32, 0, 48, -4], [-4.6, H.rel(v) > 0 ? 7 : -7, 2.4, 1.6, 55, -4.7]], 2, 900, 560, false); }
      if (window.__v !== v) T.removeVehicle(v);
    }
    return { res, mejor: +(mejor * 57.3).toFixed(0) };
  });
  check('se dobla en las curvas de las troncales', c.mejor > 15, c);
  guarda('curva.jpg', await E(() => window.__foto));
}

if (parte === 'manejo') {
  await abrir(`en=${LISO}&hora=10`);
  await page.waitForFunction(() => window.__gye.manejo && window.__gye.manejo.R, null, { timeout: 90000 });
  const r = await E(async () => {
    const g = window.__gye, H = window.__H, P = g.player, h = Math.atan2(-450 + 565, 24 - 53);
    const v = (window.__v = H.nuevo('metro', 53, -565, h));
    await H.listo(v); H.solo(); if (!g.traffic.vehicles.includes(v)) g.traffic.addVehicle(v);
    // sube de verdad, por la puerta
    P.pos.x = v.pos.x + Math.sin(h) * 2.2; P.pos.z = v.pos.z - Math.cos(h) * 2.2; await H.corre(0.2);
    P.toggleCar(true); const ts = await H.corre(8, () => P.vehicle === v);
    const o = { sube: P.vehicle === v, ts };
    if (P.vehicle !== v) { v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; }
    window.__p = { t: 0, s: 0, b: false }; await H.corre(1);
    o.fis = !!v.fis; window.__p.t = 1; let vm = 0; await H.corre(5, () => { vm = Math.max(vm, v.speed); return v.speed > 8; }); o.kmh = +(vm * 3.6).toFixed(0);
    window.__p.t = 0.35; window.__p.s = 1; let m = 0; await H.corre(2.4, () => { m = Math.max(m, Math.abs(H.rel(v))); }); o.dobla = +(m * 57.3).toFixed(0); o.giro = +v.steerVis.toFixed(2);
    return o;
  });
  check('se sube por la puerta y lo maneja', r.sube && r.fis && r.kmh > 15, r);
  check('la cola lo sigue al doblar', r.dobla > 10 && r.dobla < 41, String(r.dobla));
  await foto('manejo-giro.jpg', [[10, 11, 4.5, 1.3, 44, -4], [-15, -10, 4.5, 1.3, 44, -4], [-4, 0, 30, 0, 48, -4], [6.2, -4.2, 1.3, 0.9, 40, 1.8]], 2, 900, 560, false);
  await pantalla('juego-manejando.jpg');
  const c = await E(async () => {
    const g = window.__gye, H = window.__H, P = g.player; window.__p = { t: 0, s: 0, b: true }; await H.corre(1); P.toggleCar(true); await H.corre(4);
    if (P.vehicle) { P.vehicle.driver = null; P.vehicle = null; } g.traffic.removeVehicle(window.__v);
    const h0 = Math.atan2(115, -29), v = (window.__v = H.nuevo('metro', 53, -565, h0)); P.pos.x = 50; P.pos.z = -570; await H.listo(v);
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
    const V = []; for (let i = 0; i < 6; i++) V.push(H.nuevo('metro', P.x + 8 + (i % 2) * 17, P.z - 8 + Math.floor(i / 2) * 5, 0));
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
  check('seis articulados a la vista', r.con.tri > r.sin.tri, r);
  const bajo = pedidos.filter((u) => /metrovia(-m)?\.(json|webp)/.test(u)).length;
  check('archivos del bus que se bajaron', true, String(bajo));
  await foto('seis.jpg', [[-24, 14, 12, 1, 46, 8]], 1, 1200, 700, false);
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
fs.writeFileSync(`${out}/${size}-${parte}.txt`, lineas.join('\n') + '\n');
await browser.close();
process.exit(fallas ? 1 : 0);
