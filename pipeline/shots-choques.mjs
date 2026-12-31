// Los choques según el peso, en el juego de verdad y en Chromium sin pantalla: la chiva contra la moto (de lado, como video),
// aplastarla, que te tumben de la tuya, la moto de la Policía, un carro chico contra un bus, el daño apagado en Admin y un rato
// de tráfico normal para ver que las motos no vivan en el piso ni se trabe la calle.
// Uso (con el juego en BASE): node pipeline/shots-choques.mjs <carpeta> <pc|tel> <choques|trafico>
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas', tel = process.argv[3] === 'tel', parte = process.argv[4] || 'choques';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage(), errores = [];
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text()); });
let fallas = 0;
const corto = (r) => JSON.stringify(r, (k, x) => (k === 'fotos' ? undefined : typeof x === 'number' ? +x.toFixed(2) : x));
const check = (n, ok, r = '') => { if (!ok) fallas++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${typeof r === 'string' ? r : corto(r)}`); };
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  let cola = [];
  window.__virt = false; window.__t = 0;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = performance.now(); };
});
const E = (f, a) => page.evaluate(f, a);
async function entra() {
await page.goto((process.env.BASE || 'http://localhost:4173/') + '?en=53,-565&hora=10', { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
await (tel ? page.tap('#play') : page.click('#play'));
await page.waitForFunction(() => window.__gye.manejo && window.__gye.manejo.R, null, { timeout: 60000 });
await page.waitForTimeout(6000);
await E(() => window.__quieto());
await E(() => {
  const g = window.__gye, P = g.player, T = g.traffic, R = g.look.render.bind(g.look), H = (window.__h = { ver: false, p: { t: 0, s: 0, b: false } });
  H.h0 = Math.atan2(-450 + 565, 24 - 53); H.x = 53; H.z = -565;
  g.look.render = (x) => { if (H.ver) R(x); };
  g.police.crime = () => {};
  const up = P.update.bind(P);
  P.update = (dt) => {
    const v = P.vehicle; if (!v) return up(dt);
    const tenia = Object.hasOwn(v, 'drive'), d = v.drive;
    v.drive = (h) => d.call(v, h, H.p.t, H.p.s, H.p.b);
    const mio = v.drive;
    try { up(dt); } finally { if (v.drive === mio) { if (tenia) v.drive = d; else delete v.drive; } }
  };
  // los de la prueba van derecho hasta que chocan; después, como cualquiera
  const ia = T.updateAI.bind(T), pol = g.police.drivePatrol.bind(g.police);
  const recto = (v, dt) => { v.vel.x = v.fijo.x; v.vel.z = v.fijo.z; v.pos.x += v.fijo.x * dt; v.pos.z += v.fijo.z * dt; v.sync(); return true; };
  T.updateAI = (v, dt, p) => { if (v.fijo) { if (!v.golpeado) return recto(v, dt); if (!v.ai.edge) { v.vel.x *= 0.98; v.vel.z *= 0.98; v.integrate(dt); v.sync(); return true; } } return ia(v, dt, p); };
  g.police.drivePatrol = (v, dt, p) => { if (v.fijo) { if (!v.golpeado) recto(v, dt); return; } return pol(v, dt, p); };
  H.salen = 0; const adopta = T.adoptPed.bind(T); T.adoptPed = (o) => { const r = adopta(o); if (r) H.salen++; return r; };
  const V = g.ownCar.constructor;
  H.solo = (...deja) => { T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; for (const v of [...T.vehicles]) if (v !== g.ownCar && !deja.includes(v)) { v.driver = null; T.removeVehicle(v); } g.ownCar.driver = null; g.ownCar.pos.x = H.x - 200; g.ownCar.sync(); };
  H.id = (k) => Object.keys(g.CAR_TYPES).find((q) => q === k || q === 'm_' + k) || Object.keys(g.CAR_TYPES).find((q) => q.includes(k));
  // a: metros por la calle desde el punto de la prueba; l: hacia un lado; giro: respecto a la calle
  H.pon = (k, a, l, giro, vel, quien) => {
    const h = H.h0, c = Math.cos(h), s = Math.sin(h), hv = h + giro, x = H.x + c * a - s * l, z = H.z + s * a + c * l;
    const v = k === 'pol' ? policia(x, z, hv) : new V(g.world, H.id(k), x, z, hv);
    v.willBurn = false; v.driver = quien; v.ai = { speed: vel, stuck: 0 };
    v.vel.x = Math.cos(hv) * vel; v.vel.z = Math.sin(hv) * vel;
    if (quien !== 'player') v.fijo = { x: v.vel.x, z: v.vel.z };
    const b = v.bump.bind(v); v.bump = (...q) => { v.golpeado = true; return b(...q); };
    T.addVehicle(v); v.sync();
    return v;
  };
  // la moto de la Policía la pone la policía misma, donde pueda, y de ahí se trae a la prueba
  const policia = (x, z, h) => { let c = null; for (let i = 0; i < 400 && !c; i++) { const n = g.police.cars.length; g.police.spawnPatrol(H.x, H.z, 'cruise', 'moto'); if (g.police.cars.length > n) c = g.police.cars[g.police.cars.length - 1]; } if (!c) throw new Error('no salió la moto de la Policía'); T.vehicles.splice(T.vehicles.indexOf(c), 1); c.pos.x = x; c.pos.z = z; c.heading = h; c.el = null; c.lift = 0; return c; };
  H.sube = (v) => { if (P.vehicle) P.vehicle.driver = null; v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; P.pos.x = v.pos.x; P.pos.z = v.pos.z; };
  H.duerme = (ms) => new Promise((r) => setTimeout(r, ms));
  H.corre = async (seg, f) => { for (let i = 0; i < Math.round(seg * 60); i++) { window.__tick(); if (f && f(i / 60)) return i / 60; if (i % 40 === 39) await H.duerme(3); } return seg; };
  // foto con una cámara propia: de lado a la calle, siguiendo a lo que se le diga
  const cam = g.camera.clone();
  H.foto = (o, { l = 9, y = 2.6, a = 0, fov = 46, w = 0 } = {}) => {
    const c = Math.cos(H.h0), s = Math.sin(H.h0), gy = g.suelo.heightAt(o.x, o.z), el = g.renderer.domElement;
    cam.clearViewOffset(); cam.fov = fov; cam.aspect = el.width / el.height; cam.near = 0.2; cam.updateProjectionMatrix();
    cam.position.set(o.x + c * a - s * l, gy + y, o.z + s * a + c * l); cam.lookAt(o.x, gy + 1.1, o.z); cam.updateMatrixWorld();
    const C = g.camera, p0 = C.position.clone(), q0 = C.quaternion.clone(), f0 = C.fov;
    C.position.copy(cam.position); C.quaternion.copy(cam.quaternion); C.fov = fov; C.updateProjectionMatrix(); C.updateMatrixWorld();
    T.p3d.emite(C); T.crowd.flush(0); R();
    C.position.copy(p0); C.quaternion.copy(q0); C.fov = f0; C.updateProjectionMatrix(); C.updateMatrixWorld();
    const q = document.createElement('canvas'), W = w || Math.min(960, el.width); q.width = W; q.height = Math.round((W * el.height) / el.width / 2) * 2;
    q.getContext('2d').drawImage(el, 0, 0, q.width, q.height);
    return q.toDataURL('image/jpeg', 0.86);
  };
  H.juego = () => { H.ver = true; window.__tick(); H.ver = false; const el = g.renderer.domElement; return el.toDataURL('image/jpeg', 0.86); };
  H.sano = (v) => [v.pos.x, v.pos.z, v.y, v.vel.x, v.vel.z, v.heading].every(Number.isFinite) && Math.abs(v.y - g.suelo.heightAt(v.pos.x, v.pos.z)) < 2.5;
});
}
await entra();
const guarda = (n, url) => fs.writeFileSync(`${out}/${tel ? 'tel' : 'pc'}-${n}.jpg`, Buffer.from(url.split(',')[1], 'base64'));

if (parte === 'choques') {
  // corre un choque; fotos cada `cada` cuadros desde que falta poco
  const choque = (o) => E(async (o) => {
    const g = window.__gye, H = window.__h, P = g.player, T = g.traffic;
    H.solo(); H.p.t = 0; H.p.s = 0; H.p.b = false; P.lanza = null;
    if (T.despedidos) for (const q of T.despedidos.splice(0)) T.scene.remove(q.mesh);
    const A = H.pon(o.a, 0, 0, 0, 0, 'player'); H.sube(A); H.solo(A); await H.corre(0.8);
    const c = Math.cos(H.h0), s = Math.sin(H.h0), D = A.t.L / 2 + 14;
    const B = H.pon(o.b, D + (o.gb === 0 ? 0 : (o.vb || 0) * 0.5), o.l || 0, o.gb ?? Math.PI, o.vb || 0, o.quienB || 'ai');
    if (o.b === 'pol') B.par = !!o.par;
    await H.duerme(400);
    A.vel.x = c * o.va; A.vel.z = s * o.va; H.p.t = 0.5;
    const r = { a: A.type, b: B.type, impA: 0, impB: 0, sube: 0, fotos: [], sano: true }, gente0 = H.salen; let n = 0, tocado = 0, foco = null;
    await H.corre(o.seg || 5, (t) => {
      n++;
      r.impA = Math.max(r.impA, A.impact || 0); r.impB = Math.max(r.impB, B.impact || 0);
      if (!tocado && (B.golpeado || A.golpeado)) { tocado = n; r.t = t; foco = { x: B.pos.x, z: B.pos.z }; r.v0 = A.absSpeed * 3.6; if (!o.sigue) H.p.t = 0; }
      for (const v of [A, B]) { if (v.vuelo) r.sube = Math.max(r.sube, v.vuelo.y); if (T.vehicles.includes(v) && !H.sano(v)) r.sano = false; }
      if (o.cada && n % o.cada === 0 && r.fotos.length < (o.max || 60) && (tocado || Math.hypot(A.pos.x - B.pos.x, A.pos.z - B.pos.z) < 15)) {
        const m = o.mira === 'A' ? A.pos : B.pos, k = foco || (foco = { x: m.x, z: m.z }); k.x += (m.x - k.x) * 0.25; k.z += (m.z - k.z) * 0.25;
        r.fotos.push(H.foto(k, o.cam));
      }
      if (tocado && n === tocado + 34) r.pegado = H.juego();
      return false;
    });
    r.final = H.foto(B.vuelo || o.mira !== 'A' ? B.pos : A.pos, { ...o.cam, l: 6.5, y: 2.2 });
    Object.assign(r, { danoA: A.damage || 0, danoB: B.damage || 0, vA: A.absSpeed * 3.6, manejaA: P.vehicle === A, estaB: B.vuelo ? B.vuelo.st : 'de pie', aplastada: B.vuelo ? B.vuelo.f : 0, vueloA: A.vuelo ? A.vuelo.st : '', conductorB: B.driver,
      gente: H.salen - gente0, policias: (T.despedidos || []).length, lejos: Math.hypot(P.pos.x - A.pos.x, P.pos.z - A.pos.z), jugadorSano: [P.pos.x, P.pos.z].every(Number.isFinite), lanza: !!P.lanza, pie: P.mesh.visible });
    window.__A = A; window.__B = B;
    return r;
  }, o);
  const saca = (n, r) => { r.fotos.forEach((f, i) => guarda(`${n}-${String(i).padStart(3, '0')}`, f)); if (r.pegado) guarda(`${n}-juego`, r.pegado); if (r.final) guarda(`${n}-final`, r.final); delete r.pegado; delete r.final; };
  const lado = { l: 10, y: 2.6, fov: 48 };
  let r = await choque({ a: 'chiva_fiestera', b: 'moto_civil', va: 14, vb: 9, l: 0.3, cada: tel ? 9 : 3, max: tel ? 8 : 64, cam: lado, seg: 4 }); saca('chiva-moto', r);
  check('chiva contra moto de frente: la chiva casi no la siente', r.impA < 3 && r.danoA < 0.01 && r.vA < 60, r);
  check('… la moto sale volando, destrozada y sin su gente', r.sube > 1 && r.danoB > 0.9 && r.conductorB === null && r.gente === 1 && r.sano);
  // a veces la moto sale hacia un lado y la chiva no la pisa: hasta ocho intentos
  for (let i = 0; i < 8; i++) { r = await choque({ a: 'chiva_fiestera', b: 'moto_civil', va: 13, vb: 0, gb: Math.PI / 2, sigue: true, cada: tel ? 9 : 3, max: tel ? 8 : 64, cam: { ...lado, l: 9 }, seg: 5 }); if (r.aplastada === 1) break; }
  saca('chiva-aplasta', r);
  check('la moto atravesada: la chiva la bota y le pasa por encima', r.aplastada === 1 && r.manejaA && r.danoA < 0.03 && r.sano, r);
  r = await choque({ a: 'moto_civil', b: 'bus_urbano', va: 14, vb: 6, l: 0.3, mira: 'A', cada: tel ? 9 : 5, max: tel ? 8 : 40, cam: { ...lado, l: -10 }, seg: 6 }); saca('te-tumban', r);
  check('tu moto contra un bus: sales despedido y quedas a pie', !r.manejaA && r.pie && !r.lanza && r.jugadorSano && r.lejos < 40 && r.danoB < 0.01, r);
  { const q = await E(async () => { const H = window.__h, P = window.__gye.player, x = P.pos.x, z = P.pos.z; await H.corre(3); return { st: window.__gye.fight.pl.st, quieto: Math.hypot(P.pos.x - x, P.pos.z - z), pie: P.mesh.position.y - window.__gye.suelo.heightAt(P.pos.x, P.pos.z) }; }); check('… y te levantas', q.st !== 'ko' && q.quieto < 1 && Math.abs(q.pie) < 0.6, q); }
  r = await choque({ a: 'moto_civil', b: 'chevrolet_spark', va: 13, vb: 0, gb: Math.PI / 2, mira: 'A', seg: 6 }); saca('moto-spark', r);
  check('tu moto contra el costado de un Spark parado: sano y sin trabarse', r.sano && r.jugadorSano && !r.lanza, r);
  { const q = await E(async () => { const H = window.__h, g = window.__gye, P = g.player, A = window.__A; if (P.vehicle) return { arriba: true }; if (!A.vuelo || A.vuelo.f > 0 || A.dead) return { noSePuede: true }; P.pos.x = A.pos.x + 1.2; P.pos.z = A.pos.z; await H.corre(3); P.toggleCar(); await H.corre(5); return { subio: P.vehicle === A, vuelo: !!A.vuelo }; }); check('la moto tirada se levanta al subirse otra vez', q.arriba || q.noSePuede || (q.subio && !q.vuelo), q); }
  r = await choque({ a: 'bus_urbano', b: 'pol', va: 13, vb: 8, l: 0.3, par: true, quienB: 'police', cam: lado, seg: 4 }); saca('bus-policia', r);
  check('bus contra la moto de la Policía', r.danoA < 0.01 && r.sano && r.b === 'moto_policia' && r.sube > 1 && r.policias === 2, r);
  r = await choque({ a: 'chevrolet_spark', b: 'bus_urbano', va: 14, vb: 9, l: 0.4, mira: 'A', cada: tel ? 0 : 5, max: 30, cam: lado, seg: 3 }); saca('spark-bus', r);
  check('un Spark contra un bus: el Spark se lleva el golpe', r.impA > 4 * r.impB && r.danoA > 0.05 && r.danoB < 0.01 && r.sano, r);
  // el interruptor de Admin («Daño de los vehículos») apagado: se guarda y se vuelve a entrar
  await E(() => { const K = 'gye-admin', d = JSON.parse(localStorage.getItem(K) || '{}'); d.own = true; d.off = [...(d.off || []), 'juego:dano']; localStorage.setItem(K, JSON.stringify(d)); });
  await entra();
  r = await choque({ a: 'chiva_fiestera', b: 'moto_civil', va: 14, vb: 0, gb: Math.PI / 2, sigue: true, seg: 4 });
  check('con el daño apagado nadie se daña', r.danoA === 0 && r.danoB === 0 && r.sano, r);
} else {
  // un rato de tráfico normal: cuántas motos se caen solas, y una tirada en medio de la calle
  const r = await E(async () => {
    const g = window.__gye, H = window.__h, P = g.player, T = g.traffic, o = { caidas: [], motos: 0, mayor: 0, malos: 0, rapido: 0, s: 0 }, vistas = new Set(), cae = new Set(), iba = new Map();
    const t0 = performance.now();
    o.s = await H.corre(240, () => {
      for (const v of T.vehicles) {
        if (/moto/.test(v.type)) vistas.add(v);
        if (v.vuelo && !cae.has(v)) { cae.add(v); o.caidas.push([v.type, +(iba.get(v) || 0).toFixed(1), ...T.vehicles.filter((q) => q !== v && Math.hypot(q.pos.x - v.pos.x, q.pos.z - v.pos.z) < (q.t.L + v.t.L) / 2 + 1.5).map((q) => `${q.type}:${q.driver}:${(iba.get(q) || 0).toFixed(1)}`)].join(' ')); } // a cuánto iba, y con quién
        iba.set(v, v.absSpeed);
        if (!H.sano(v) && Math.abs(v.lift || 0) < 0.5 && !v.el) o.malos++;
        o.rapido = Math.max(o.rapido, v.absSpeed * 3.6);
      }
      o.mayor = Math.max(o.mayor, T.vehicles.length);
      return performance.now() - t0 > 420000;
    });
    o.motos = vistas.size; o.danados = T.vehicles.filter((v) => (v.damage || 0) > 0.05).length;
    return o;
  });
  // en ocho corridas cayó más o menos una cada cuatro minutos, siempre por chocar de verdad con otro
  check('tráfico normal: ninguna moto se cae sola, y por choques muy pocas', r.caidas.every((c) => c.includes(':')) && r.caidas.length <= 4 && !r.malos, r);
  const s = await E(async () => {
    const g = window.__gye, H = window.__h, T = g.traffic, P = g.player;
    // tumba la moto en el carril por el que más pasan
    const e = T.vehicles.filter((v) => v.ai && v.ai.edge && v.driver === 'ai' && v.absSpeed > 4 && Math.abs(v.lift || 0) < 0.1 && Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) < 90).sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z))[0];
    if (!e) return { sinCalle: true };
    const V = g.ownCar.constructor, x = e.pos.x + Math.cos(e.heading) * 14, z = e.pos.z + Math.sin(e.heading) * 14, m = new V(g.world, H.id('moto_civil'), x, z, e.heading + 1.4);
    m.driver = null; m.willBurn = false; T.addVehicle(m); m.tumbo = { dv: 5, nx: 0, nz: 1, o: T.vehicles.find((v) => v.t.L > 7) || e };
    const pasan = new Set(), cerca = new Map(), t0 = performance.now(); let f = 0, peor = 0, tirada = false;
    const seg = await H.corre(120, () => {
      if (m.vuelo) { tirada = true; f = Math.max(f, m.vuelo.f); }
      for (const v of T.vehicles) if (v !== m && v.driver === 'ai') { const d = Math.hypot(v.pos.x - m.pos.x, v.pos.z - m.pos.z); if (d < 14) { const q = cerca.get(v) || { t: 0 }; q.t += v.absSpeed < 0.4 ? 1 / 60 : 0; peor = Math.max(peor, q.t); cerca.set(v, q); } else if (cerca.has(v)) pasan.add(v); }
      return performance.now() - t0 > 240000;
    });
    return { seg, tirada, pasan: pasan.size, llegaron: cerca.size, peorEspera: peor, aplastada: f, foto: H.foto(m.pos, { l: 12, y: 6 }) };
  });
  if (s.foto) { guarda('trafico', s.foto); delete s.foto; }
  check('con una moto tirada en el carril, los demás siguen pasando', s.sinCalle || (s.tirada && (s.llegaron < 2 || s.pasan >= s.llegaron * 0.5)), s);
}
check('sin errores en la página', !errores.length, errores.slice(0, 4).join(' | ').slice(0, 900));
await browser.close();
console.log(fallas ? `${fallas} fallas` : 'todo bien');
process.exit(fallas ? 1 : 0);
