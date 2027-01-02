// El tráiler cargado que se vuelca, en el juego de verdad y en Chromium sin pantalla: se ladean y se vuelcan juntos el cabezal y
// lo que lleva atrás (src/quintarueda.js). Corre igual con main, para comparar la misma maniobra antes y después.
// Uso (con el juego en BASE): node pipeline/shots-volcado.mjs <carpeta> <pc|tel>-<ladera|curva|orilla|reversa|flota>
//  flota: cada vehículo con algo atrás anda, dobla, frena, se lo deja y se vuelve a tomar.
// El reloj es propio (1/60 s por cuadro): sale igual aunque aquí se dibuje lento.
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', [size, parte] = (process.argv[3] || 'pc-ladera').split('-'), ANTES = !!process.env.ANTES;
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(size === 'tel' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
const errores = []; let fallas = 0;
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { const t = m.text(); if (/Rapier falló/.test(t) || (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || ''))) errores.push(t + ' ' + (m.location().url || '')); });
const check = (n, ok, extra = '') => { if (!ok && !ANTES) fallas++; console.log(`${ok ? 'ok   ' : ANTES ? 'antes' : 'FALLA'} ${size}-${parte}: ${n} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`); };
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  let cola = [];
  window.__virt = false; window.__t = 0;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = performance.now(); };
});
const E = (f, a) => page.evaluate(f, a);
await page.goto(base + `?en=53,-565&hora=${parte === 'orilla' ? 20 : 11}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
if (size === 'tel') await page.tap('#play'); else await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo && window.__gye.manejo.R, null, { timeout: 60000 });
await page.waitForTimeout(2000);
await E(async () => {
  const g = window.__gye, P = g.player, THREE = g.THREE, H = (window.__H = {});
  const R = g.look.render.bind(g.look);
  window.__ver = true; g.look.render = (x) => { if (window.__ver) R(x); };
  window.__p = { t: 0, s: 0, b: false };
  const up = P.update.bind(P);
  P.update = (dt) => { // maneja por el mismo camino que el joystick
    const v = P.vehicle;
    if (!v) return up(dt);
    const tenia = Object.hasOwn(v, 'drive'), d = v.drive;
    v.drive = (h) => { const q = window.__p, [t, s, b] = q.f ? q.f(v) : [q.t, q.s, q.b]; d.call(v, h, t, s, b); };
    const mio = v.drive;
    try { up(dt); } finally { if (v.drive === mio) { if (tenia) v.drive = d; else delete v.drive; } }
  };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  H.corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; window.__ver = false; for (; i < n; i++) { window.__tick(); if (i % 30 === 29) await espera(4); if (f && f(i / 60)) break; } window.__ver = true; return i / 60; };
  H.nuevo = (tipo, x, z, h) => { const V = g.ownCar.constructor, v = new V(g.world, tipo, x, z, h); g.traffic.addVehicle(v); return v; };
  H.sube = (v) => { if (P.vehicle) { P.vehicle.driver = null; P.vehicle.vel.x = P.vehicle.vel.z = 0; } v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; };
  H.pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.rear = null; v.sync(); };
  H.solo = () => { const T = g.traffic; T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; for (const v of [...T.vehicles]) if (v !== P.vehicle && v !== g.ownCar) T.removeVehicle(v); g.police.level = 0; g.police.heat = 0; };
  // cuánto está ladeado lo que se dibuja, en grados: el cabezal y lo de atrás
  const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
  H.ladeo = (v) => { v.mesh.updateMatrixWorld(true); return [v.mesh.userData.body, v.mesh.userData.rear.userData.body].map((o) => Math.round((Math.acos(Math.max(-1, Math.min(1, _v.set(0, 1, 0).applyQuaternion(o.getWorldQuaternion(_q)).y))) * 180) / Math.PI)); };
  // cuánto se separa el enganche dibujado, en metros: la quinta rueda del cabezal y el perno de lo de atrás
  H.hueco = (v) => { const r = v.t.remolque; if (!r) return null; v.mesh.updateMatrixWorld(true); const a = v.mesh.userData.body.localToWorld(new THREE.Vector3(-r.gancho, r.alto, 0)), b = v.mesh.userData.rear.userData.body.localToWorld(new THREE.Vector3(r.perno, r.alto, 0)); return +a.distanceTo(b).toFixed(3); };
  // una tira de cuadros desde una cámara quieta respecto del mundo: dir, hacia dónde queda la cámara
  H.cv = null;
  H.cuadro = (v, dir, lejos, alto, tw, th, i, n, cols) => {
    if (!H.cv || i === 0) { H.cv = document.createElement('canvas'); H.cv.width = tw * cols; H.cv.height = th * Math.ceil(n / cols); }
    window.__ver = true; window.__tick(); // que se dibuje con las luces de ahora
    const el = g.renderer.domElement, asp = el.width / el.height, cw = Math.min(el.width, (el.height * tw) / th), ch = (cw * th) / tw, cam = g.camera.clone();
    cam.aspect = asp; const t = Math.tan((46 * Math.PI) / 360) * (tw / th) * (el.width / cw); cam.fov = (Math.atan(t / asp) * 360) / Math.PI; cam.near = 0.1; cam.updateProjectionMatrix();
    const r = v.rear || v.pos, mx = v.pos.x * 0.55 + r.x * 0.45, mz = v.pos.z * 0.55 + r.z * 0.45, x = mx + Math.cos(dir) * lejos, z = mz + Math.sin(dir) * lejos;
    cam.position.set(x, Math.max(v.y + alto, g.suelo.heightAt(x, z) + 2), z); cam.lookAt(mx, v.y + 1.4, mz);
    g.renderer.render(g.scene, cam);
    H.cv.getContext('2d').drawImage(el, (el.width - cw) / 2, (el.height - ch) / 2, cw, ch, (i % cols) * tw, Math.floor(i / cols) * th, tw, th);
  };
  H.tira = () => H.cv.toDataURL('image/jpeg', 0.88);
  // busca un sitio: pendiente entre a y b grados (sin cambiar de rumbo) en un tramo de largo × ancho, cerca de (x, z)
  H.busca = async (a, b, largo, ancho, tope, cerca = null) => {
    const h = g.suelo.heightAt, B = g.world.bounds, C = [], paso = a > 10 ? 14 : 60;
    for (let x = B.minX + 100; x < B.maxX - 100; x += paso) for (let z = B.minZ + 100; z < B.maxZ - 100; z += paso) {
      const gx = (h(x + 4, z) - h(x - 4, z)) / 8, gz = (h(x, z + 4) - h(x, z - 4)) / 8, p = (Math.atan(Math.hypot(gx, gz)) * 180) / Math.PI;
      if (p < a || p > b) continue;
      const rumbo = Math.atan2(gx, -gz) ; let bien = true; // a lo largo de la cota
      const fx = Math.cos(rumbo), fz = Math.sin(rumbo);
      for (let q = -largo * 0.35; q <= largo * 0.65 && bien; q += 5) for (const w of [-ancho / 2, 0, ancho / 2]) {
        const X = x + fx * q - fz * w, Z = z + fz * q + fx * w, u = (h(X + 3, Z) - h(X - 3, Z)) / 6, k = (h(X, Z + 3) - h(X, Z - 3)) / 6, pp = (Math.atan(Math.hypot(u, k)) * 180) / Math.PI, d = Math.atan2(u, -k);
        if (pp < a - 4 || pp > b + 4 || (a > 10 && Math.cos(d - rumbo) < 0.8)) { bien = false; break; }
      }
      if (bien && (!cerca || cerca(x, z))) C.push([x, z, rumbo, Math.hypot(x - 53, z + 565)]);
    }
    C.sort((p, q) => p[3] - q[3]);
    for (const [x, z, r] of C.slice(0, tope)) {
      P.vehicle.vel.x = 0; H.pon(P.vehicle, x, z, r); window.__p = { t: 0, s: 0, b: true };
      await H.corre(1.2); await espera(700); await H.corre(0.4); // que carguen las cuadras
      let libre = true;
      for (let q = -largo * 0.35; q <= largo * 0.65 && libre; q += 3) for (let w = -ancho / 2; w <= ancho / 2; w += 3) if (g.world.blocked(x + Math.cos(r) * q - Math.sin(r) * w, z + Math.sin(r) * q + Math.cos(r) * w, 1.2)) { libre = false; break; }
      if (libre) return { x, z, r, n: C.length };
    }
    return { n: C.length };
  };
  g.damage.off = true; await window.__quieto(); H.sube(g.ownCar); H.solo(); g.daynight.speed = 0;
});
const guarda = (f) => E(() => window.__H.tira()).then((u) => fs.writeFileSync(`${out}/${size}-${f}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
const pantalla = async (f) => { try { await E(() => { window.__ver = true; window.__tick(); window.__tick(); }); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${size}-${f}.jpg`, type: 'jpeg', quality: 85, timeout: 90000 }); } catch (e) { console.log('sin captura', f, String(e).split('\n')[0]); } };
// se sube a uno nuevo en (x, z), espera su modelo entero y lo lanza a v m/s
const toma = (tipo, x, z, r, v = 0) => E(async ([tipo, x, z, r, v]) => {
  const g = window.__gye, H = window.__H, a = g.player.vehicle; window.__p = { t: 0, s: 0, b: true };
  const n = (window.__v = H.nuevo(tipo, x, z, r)); H.sube(n); if (a && a !== g.ownCar) g.traffic.removeVehicle(a); H.solo(); H.pon(n, x, z, r);
  for (let i = 0; i < 60 && n.mesh.userData.body.userData.rigLv !== 1 && /^rig_p[0-5]$|^rig_p1/.test(tipo); i++) { await H.corre(0.3); await new Promise((q) => setTimeout(q, 100)); }
  H.pon(n, x, z, r); await H.corre(0.5); H.pon(n, x, z, r); n.vel.x = Math.cos(r) * v; n.vel.z = Math.sin(r) * v; n.sync();
  return [n.t.L, !!n.fis, !!(n.fis && n.fis.rem)];
}, [tipo, x, z, r, v]);
// corre la maniobra y va poniendo cuadros en la tira; devuelve lo que se ladeó cada uno
const maniobra = (o) => E(async (o) => {
  const g = window.__gye, H = window.__H, v = window.__v, r0 = v.heading, S = { ladeo: [0, 0], dif: 0, hueco: 0, pasos: [] };
  window.__p = { f: o.gas === undefined ? (v) => [v.speed < o.v ? 0.6 : 0, o.recto ? Math.max(-1, Math.min(1, Math.atan2(Math.sin(r0 - v.heading), Math.cos(r0 - v.heading)) * 3)) : o.s, false] : () => [o.gas, o.s, false] };
  for (let i = 0; i < o.n; i++) {
    if (i) await H.corre(o.cada, () => { const [a, b] = H.ladeo(v); S.ladeo = [Math.max(S.ladeo[0], a), Math.max(S.ladeo[1], b)]; S.dif = Math.max(S.dif, Math.abs(a - b)); const h = H.hueco(v); if (h !== null) S.hueco = Math.max(S.hueco, h); return false; });
    H.cuadro(v, r0 + o.dir, o.lejos || 19, o.alto || 6, o.tw, o.th, i, o.n, o.cols); S.pasos.push(H.ladeo(v).join('/'));
  }
  return S;
}, { tw: size === 'tel' ? 390 : 640, th: size === 'tel' ? 300 : 400, n: 6, cols: size === 'tel' ? 2 : 3, ...o });
const juntos = (s) => s.ladeo[0] > 60 && s.ladeo[1] > 60 && s.dif < 30 && !(s.hueco > 0.12);

if (parte === 'ladera' || parte === 'orilla') {
  const L = await E((o) => {
    const g = window.__gye, W = g.world.waterSegs, S = 8;
    const agua = (x, z) => { for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (W.get((Math.floor(x / S) + i) * 100003 + Math.floor(z / S) + j)) return true; return false; };
    return window.__H.busca(o ? 24 : 33, o ? 42 : 40, o ? 26 : 45, o ? 5 : 8, 30, o ? agua : null);
  }, parte === 'orilla');
  check('hay una ladera despejada', L.x !== undefined, L);
  if (L.x !== undefined) for (const [tipo, n] of parte === 'orilla' ? [['rig_p0', '40']] : [['rig_p0', '40'], ['rig_p6', '20'], ['rig_p8', 'furgon'], ['rig_p10', 'vacio']]) {
    const t = await toma(tipo, L.x, L.z, L.r, 6);
    // del lado de abajo (la cuesta sube hacia un costado: se mira desde el otro)
    const abajo = await E(({ x, z, r }) => { const h = window.__gye.suelo.heightAt, s = h(x - Math.sin(r) * 5, z + Math.cos(r) * 5) > h(x + Math.sin(r) * 5, z - Math.cos(r) * 5); return s ? -1 : 1; }, L);
    const s = await maniobra({ v: 8, recto: true, dir: abajo * 1.25, cada: 0.55 }); await guarda(`${parte}-${n}`);
    check(`${n}: ${n === 'vacio' ? 'vacío y cargado van iguales adelante y atrás' : 'si se vuelca uno, se vuelca el otro'}`, n === 'vacio' ? s.dif < 30 : s.ladeo[0] > 60 || s.ladeo[1] > 60 ? juntos(s) : s.dif < 30, { ...s, t });
  }
  await pantalla(`${parte}-pantalla`);
} else if (parte === 'curva') {
  const L = await E(() => window.__H.busca(-1, 1.2, 130, 60, 40));
  check('hay un plano despejado', L.x !== undefined, L);
  if (L.x !== undefined) {
    for (const [tipo, n] of [['rig_p0', '40'], ['rig_p6', '20'], ['rig_p8', 'furgon'], ['rig_p10', 'vacio'], ['metro', 'metro']]) {
      await toma(tipo, L.x - Math.cos(L.r) * 20, L.z - Math.sin(L.r) * 20, L.r, 22.5);
      const s = await maniobra({ v: 23, s: 1, dir: 0.9, cada: 0.5 }); await guarda(`curva-${n}`);
      const c = /40|20|furgon/.test(n); check(`${n} a 80 a fondo de volante: ${c ? 'se vuelcan los dos' : 'no se vuelca'}`, c ? juntos(s) : s.ladeo[0] < 30 && s.ladeo[1] < 30, s);
      if (n !== '40') continue;
      const q = await E(async () => { // en reposo, y cuánto tarda en pararse solo
        const H = window.__H, v = window.__v; window.__p = { t: 0, s: 0, b: false };
        await H.corre(6, () => v.absSpeed < 0.3); const a = H.ladeo(v), t = await H.corre(5, () => H.ladeo(v)[0] < 20); return { a, t: +t.toFixed(1), b: H.ladeo(v), hueco: H.hueco(v), cae: !v.fis };
      });
      check('volcado, se queda echado y después se paran los dos', q.a[0] > 60 && q.a[1] > 60 && q.t < 3 && q.b[0] < 20 && q.b[1] < 20, q); await pantalla('curva-parado');
    }
  }
} else if (parte === 'reversa') {
  const L = await E(() => window.__H.busca(-1, 2, 90, 46, 40));
  check('hay un plano despejado', L.x !== undefined, L);
  if (L.x !== undefined) for (const [tipo, n] of [['rig_p0', '40'], ['rig_p6', '20'], ['metro', 'metro']]) {
    await toma(tipo, L.x + Math.cos(L.r) * 15, L.z + Math.sin(L.r) * 15, L.r);
    const s = await maniobra({ gas: -0.5, s: 1, dir: 1.9, cada: 1.1, alto: 12, lejos: 20 }); await guarda(`reversa-${n}`);
    const rel = await E(() => { const v = window.__v, a = v.rear.h - v.heading; return Math.round((Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI); });
    check(`${n}: en reversa se dobla hasta su tope, de pie`, s.ladeo[0] < 15 && s.ladeo[1] < 15 && Math.abs(rel) > 15 && Math.abs(rel) < (n === 'metro' ? 44 : 80), { ...s, rel });
  }
} else if (parte === 'flota') {
  const L = await E(() => window.__H.busca(-1, 2, 120, 50, 40));
  check('hay un plano despejado', L.x !== undefined, L);
  const tipos = await E(() => Object.keys(window.__gye.CAR_TYPES).filter((k) => window.__gye.CAR_TYPES[k].art));
  console.log('con algo atrás:', tipos.join(' '));
  if (L.x !== undefined) for (const tipo of tipos) {
    const t = await toma(tipo, L.x - Math.cos(L.r) * 20, L.z - Math.sin(L.r) * 20, L.r);
    const r = await E(async () => {
      const g = window.__gye, H = window.__H, v = window.__v, P = g.player, o = {}; let hueco = 0, max = 0; const mira = () => { hueco = Math.max(hueco, H.hueco(v) ?? 0); max = Math.max(max, ...H.ladeo(v)); return false; };
      window.__p = { t: 1, s: 0, b: false }; await H.corre(6, () => { mira(); return v.speed > 11; }); o.v = Math.round(v.speed * 3.6); o.ms = +g.manejo.ms.toFixed(2);
      window.__p = { t: 0.3, s: 0.6, b: false }; await H.corre(2, mira); window.__p = { f: (v) => [v.speed > 0.6 ? -1 : 0, 0, false] }; await H.corre(6, mira); window.__p = { t: 0, s: 0, b: true }; await H.corre(1, mira);
      Object.assign(o, { hueco, max, quieto: +v.absSpeed.toFixed(2), dano: v.damage });
      const rx = v.rear.x, rz = v.rear.z; P.toggleCar(true); await H.corre(2); const wy = v.mesh.userData.rear.userData.body;
      o.baja = !P.vehicle && !v.fis; o.brinca = +Math.hypot(v.rear.x - rx, v.rear.z - rz).toFixed(2); o.pie = H.ladeo(v); o.ruedas = (wy.userData.wheels || []).every((w) => Math.abs(w.position.y - (w.userData.y0 ?? w.position.y)) < 0.01);
      H.sube(v); await H.corre(1); o.otra = !!v.fis; o.pie2 = H.ladeo(v);
      return o;
    });
    check(`${tipo}: anda, dobla, frena, se deja y se vuelve a tomar`, r.v > 30 && r.hueco < 0.06 && r.max < 15 && r.quieto < 0.2 && r.baja && r.otra && r.brinca < 0.6 && r.pie[1] < 8 && r.pie2[1] < 8 && r.ruedas, { ...r, t });
  }
}
check('sin errores', !errores.length, errores.slice(0, 3).join(' | '));
await browser.close();
process.exit(fallas ? 1 : 0);
