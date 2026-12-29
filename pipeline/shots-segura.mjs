// Prueba en Chromium sin pantalla de la camioneta negra de Segura EP (src/seguraep.js, pipeline/segura-ep): las vistas de sus
// láminas, el balde con los militares, patrullando de día y de noche con las luces, de lejos, chocada y quemada, llevársela y
// manejarla, y su ficha del panel; en computadora y teléfono.
// Uso (con el juego servido en http://localhost:4173/): PARTE=<balde|pc-dia|pc-noche|tel-dia|tel-noche|patrulla-dia|patrulla-noche|manejar-pc|manejar-tel|panel> node pipeline/shots-segura.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
const PARTE = process.env.PARTE || '', want = (p) => !PARTE || PARTE === p;
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; const line = `${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`; console.log(line); report.push(line); };
const sizes = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  medio: { viewport: { width: 800, height: 500 }, deviceScaleFactor: 1 }, // manejar en computadora: más chica, que sin tarjeta gráfica va a menos de un cuadro por segundo
  mini: { viewport: { width: 320, height: 200 }, deviceScaleFactor: 1 },
};
async function open(size, q) {
  const ctx = await browser.newContext(sizes[size]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(3000);
  return { ctx, page, errors };
}
const save = (file, url) => fs.writeFileSync(`${out}/${file}`, Buffer.from(url.split(',')[1], 'base64'));
const shot = async (page, file) => { try { await page.screenshot({ path: `${out}/${file}`, timeout: 90000 }); } catch (e) { console.log('sin captura', file, String(e).split('\n')[0]); } };

const HELPERS = () => {
  const g = window.__gye;
  const H = {};
  H.ALL = [1, -1, 'rr', 'rl', 'hood', 'gate'];
  H.level = (v) => v.mesh.userData.body.userData.level ?? 1;
  H.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  H.waitLevel = async (v, lv, ms = 30000) => {
    const t0 = performance.now();
    while (H.level(v) !== lv && performance.now() - t0 < ms) await H.sleep(100);
    return H.level(v) === lv;
  };
  // un carro de ese tipo estacionado detrás del propio, en la misma calle
  H.place = (type, color, back = 9.5) => {
    const c = g.ownCar, T = g.traffic, fx = Math.cos(c.heading), fz = Math.sin(c.heading);
    for (const v of [...T.vehicles]) if (v !== c && Math.hypot(v.pos.x - c.pos.x, v.pos.z - c.pos.z) < 40) T.removeVehicle(v);
    const v = new c.constructor(T.world, type, c.pos.x - fx * back, c.pos.z - fz * back, c.heading);
    T.addVehicle(v);
    if (color) g.repaintCar(v, color);
    window.__car = v;
    return v;
  };
  // tres golpes: la trompa, un costado y la cola
  H.crash = (v) => {
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx, L = v.t.L / 2, W = v.t.W / 2;
    const at = (a, b, nx, nz, imp) => g.damage.apply(v, { imp, x: v.pos.x + fx * a + sx * b, z: v.pos.z + fz * a + sz * b, nx, nz }, true);
    for (let i = 0; i < 2; i++) at(L, 0.5, -fx, -fz, 16);
    at(-0.6, W, -sx, -sz, 14); at(-L, -0.4, fx, fz, 14);
  };
  // el jugador en un punto junto a la camioneta: lx hacia adelante, lz hacia su derecha
  H.stand = (v, lx, lz) => {
    const p = g.player, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    p.pos.x = v.pos.x + fx * lx - fz * lz; p.pos.z = v.pos.z + fz * lx + fx * lz;
    p.heading = Math.atan2(v.pos.z - p.pos.z, v.pos.x - p.pos.x);
  };
  H.alone = (v) => {
    const saved = [];
    let o = v.mesh;
    while (o.parent) { for (const c of o.parent.children) if (c !== o && !c.isLight && !String(c.name).startsWith('militar')) { saved.push([c, c.visible]); c.visible = false; } o = o.parent; }
    return () => { for (const [c, vis] of saved) c.visible = vis; };
  };
  H.shoot = (cx, v, view, col, row, tw, th) => {
    const [a, b, h, ly, fov] = view;
    // el lienzo del juego puede ser vertical (teléfono): se dibuja con su proporción y se recorta la franja del
    // centro, abriendo el campo para que a lo ancho entre lo mismo que en una pantalla de 16:10
    const cv = g.renderer.domElement, asp = cv.width / cv.height, cwv = Math.min(cv.width, cv.height * tw / th);
    const cam = g.camera.clone();
    cam.aspect = asp;
    const tanH = Math.tan(fov * Math.PI / 360) * (tw / th) * (cv.width / cwv);
    cam.fov = Math.atan(tanH / asp) * 360 / Math.PI; cam.updateProjectionMatrix();
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx;
    cam.position.set(v.pos.x + fx * a + sx * b, v.y + h, v.pos.z + fz * a + sz * b);
    cam.lookAt(v.pos.x + fx * (view[5] || 0), v.y + ly, v.pos.z + fz * (view[5] || 0));
    // los militares se colocan una vez por cuadro según la cámara: aquí, para esta (sola, todos completos)
    g.scene.updateMatrixWorld(); g.militares.emite(0, H.sola ? null : cam);
    g.renderer.render(g.scene, cam);
    const src = g.renderer.domElement, sw = src.width, sh = src.height;
    const cw = Math.min(sw, sh * tw / th), ch = cw * th / tw;
    cx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, col * tw, row * th, tw, th);
  };
  H.sheet = (v, views, cols, tw, th, alone) => {
    const c = document.createElement('canvas');
    c.width = cols * tw; c.height = Math.ceil(views.length / cols) * th;
    const cx = c.getContext('2d');
    const back = alone ? H.alone(v) : () => {}; H.sola = !!alone;
    views.forEach((vw, i) => H.shoot(cx, v, vw, i % cols, Math.floor(i / cols), tw, th));
    back();
    return c.toDataURL('image/jpeg', 0.9);
  };
  H.fps = async (ms = 4000) => {
    let n = 0, run = true;
    const tick = () => { n++; if (run) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    await H.sleep(ms);
    run = false;
    return Math.round((n * 1000) / ms * 10) / 10;
  };
  // la cámara del juego puesta en un punto fijo junto al carro mientras dura la captura (los avisos y los
  // botones siguen siendo los del juego); H.free() la suelta
  H.lock = (v, view) => {
    const cam = g.camera, [a, b, h, ly, fov] = view;
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx;
    const proto = Object.getPrototypeOf(cam).updateMatrixWorld;
    cam.updateMatrixWorld = function (force) {
      this.position.set(v.pos.x + fx * a + sx * b, v.y + h, v.pos.z + fz * a + sz * b);
      this.lookAt(v.pos.x, v.y + ly, v.pos.z);
      if (Math.abs(this.fov - fov) > 0.01) { this.fov = fov; this.updateProjectionMatrix(); }
      return proto.call(this, force);
    };
  };
  H.free = () => { delete g.camera.updateMatrixWorld; };
  H.low = async () => { g.setView(true); for (let i = 0; i < 300 && !(g.lowView > 0.99); i++) await H.sleep(100); };
  H.leaves = (v) => v.mesh.userData.body.userData.doors || null;
  // cuánto está abierta cada hoja, de 0 a 1
  H.openFrac = (v) => {
    const m = H.leaves(v), o = {};
    if (m) for (const k of H.ALL) if (m[k]) o[k] = +(m[k].rotation[m[k].userData.axis] / m[k].userData.open).toFixed(2);
    return o;
  };
  H.openAll = async (v, secs = 900) => {
    for (const k of H.ALL) g.swingDoor(v, k, secs);
    for (let i = 0; i < 400; i++) { const f = H.openFrac(v); if (H.ALL.every((k) => f[k] > 0.97)) break; await H.sleep(150); }
    return H.openFrac(v);
  };
  H.closeAll = async (v) => {
    for (const k of H.ALL) g.swingDoor(v, k, -1);
    for (let i = 0; i < 400; i++) { const f = H.openFrac(v); if (H.ALL.every((k) => !(f[k] > 0.01))) break; await H.sleep(150); }
    return H.openFrac(v);
  };
  H.tris = (v) => { let n = 0; v.mesh.traverse((o) => { if (o.isMesh && o.geometry) { const g2 = o.geometry; n += (g2.index ? g2.index.count : g2.attributes.position.count) / 3; } }); return Math.round(n); };
  // cuánto se hunde (+) o flota (−) en la calle dibujada, en metros: el punto más bajo de cada esquina del carro (la llanta)
  // contra la altura de la calle justo ahí
  H.hunde = (v) => {
    v.mesh.updateMatrixWorld(true);
    const p = new g.THREE.Vector3(), c = [null, null, null, null], fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    v.mesh.userData.body.traverse((o) => {
      if (!o.isMesh || !o.visible || o === v.mesh.userData.beam || !o.geometry.attributes.position) return;
      if (o.material && o.material.transparent && o.material.opacity < 0.9) return;
      const a = o.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
        const dx = p.x - v.pos.x, dz = p.z - v.pos.z, k = (dx * fx + dz * fz > 0 ? 0 : 2) + (-dx * fz + dz * fx > 0 ? 0 : 1);
        if (!c[k] || p.y < c[k][1]) c[k] = [p.x, p.y, p.z];
      }
    });
    const e = c.map((q) => (q ? +(g.suelo.groundY(q[0], q[2], q[1]) - q[1]).toFixed(3) : null));
    const s = (v.mesh.userData.sombras || [])[0];
    return { nivel: H.level(v), esquinas: e, peor: Math.max(...e.map((n) => Math.abs(n))), antes: +(g.suelo.groundY(v.pos.x, v.pos.z, v.y) - v.y).toFixed(3), sombra: s ? +(v.mesh.position.y + s.position.y - g.suelo.groundY(v.pos.x, v.pos.z, v.mesh.position.y)).toFixed(3) : null };
  };
  // como estaba antes, sobre el terreno: para comparar en la misma captura
  H.comoAntes = (v, f) => {
    const y = v.mesh.position.y, l = v.mesh.userData.sombras || [], ys = l.map((o) => o.position.y);
    v.mesh.position.y = v.y; for (const o of l) o.position.y = 0.16;
    const r = f();
    v.mesh.position.y = y; l.forEach((o, i) => { o.position.y = ys[i]; });
    return r;
  };
  window.__H = H;
};
// la camioneta como sale de patrulla, con los militares a bordo, quieta detrás del carro propio
const PONE = async (luces) => {
  const g = window.__gye, H = window.__H, c = g.ownCar, P = g.police, fx = Math.cos(c.heading), fz = Math.sin(c.heading);
  for (const v of [...g.traffic.vehicles]) if (v !== c && Math.hypot(v.pos.x - c.pos.x, v.pos.z - c.pos.z) < 40) g.traffic.removeVehicle(v);
  let v = null;
  for (let i = 0; i < 400 && !v; i++) { v = P.spawnPatrol(g.player.pos.x, g.player.pos.z, 'cruise', 'muni'); if (!v) await H.sleep(100); }
  if (!v) return { sale: false };
  v.mode = 'parked'; v.lights = luces; v.speed = 0; v.vel.x = v.vel.z = 0;
  v.pos.x = c.pos.x - fx * 9.5; v.pos.z = c.pos.z - fz * 9.5; v.heading = c.heading; v.sync();
  window.__car = v;
  const det = await H.waitLevel(v, 0, 90000), M = g.militares;
  for (let i = 0; i < 300 && !(M.mallas && M.mallas[0].mesh.material.map); i++) await H.sleep(200); // el modelo del militar
  await H.sleep(1500);
  for (let i = 0; i < 100 && H.hunde(v).peor > 0.04; i++) await H.sleep(300); // con pocos cuadros por segundo tarda en asentarse en la calle
  const b = v.mesh.userData.body, box = new g.THREE.Box3().setFromBufferAttribute(b.geometry.attributes.position);
  return { sale: true, det, micas: !!v.micas, squad: v.squad.visible ? v.squad.children.filter((s) => s.isObject3D && M.puestos.has(s)).length : 0, militares: !!M.mallas, tris: H.tris(v), wheels: (b.userData.wheels || []).length, doors: Object.keys(H.openFrac(v)), tex: b.material.map ? b.material.map.image.width : 0, L: +(box.max.x - box.min.x).toFixed(2), W: +(box.max.z - box.min.z).toFixed(2), H: +box.max.y.toFixed(2), t: [v.t.L, v.t.W, v.t.H], tag: g.modelLabel(v), hunde: H.hunde(v) };
};
// adelante, al costado (+ derecha), altura, a dónde mira, campo, hacia adelante
const VIEWS = [[6.2, -4.2, 1.8, 0.9, 32], [0, -9.0, 1.5, 1.05, 32], [-6.4, -4.2, 2.3, 1.05, 32], [-6.4, 4.2, 2.3, 1.05, 32], [0, 9.0, 1.5, 1.05, 32], [6.2, 4.2, 1.8, 0.9, 32]];
const BALDE = {
  atras: [-7.6, 0.01, 2.7, 1.55, 24, -1.7], arriba: [-1.75, -0.02, 8.5, 1.5, 22, -1.75], izquierda: [-1.75, -6.4, 2.2, 1.5, 26, -1.75], derecha: [-1.75, 6.4, 2.2, 1.5, 26, -1.75],
  'atras-izquierda': [-5.2, -3.9, 3.2, 1.5, 28, -1.7], 'atras-derecha': [-5.2, 3.9, 3.2, 1.5, 28, -1.7], 'frente-izquierda': [2.4, -4.4, 3.0, 1.6, 28, -1.5], 'frente-derecha': [2.4, 4.4, 3.0, 1.6, 28, -1.5],
  dentro: [-3.9, 0.01, 3.3, 1.35, 44, -1.6],
};
const CRASH = [[6.2, -4.2, 1.8, 0.8, 30], [-6.4, -4.2, 2.3, 0.95, 32], [-6.4, 4.2, 2.3, 0.95, 32]];
const HOJAS = { frente: [60, 0, 1.0, 1.0, 2.3], atras: [-60, 0, 1.0, 1.0, 2.3], izquierda: [0, -60, 1.05, 1.05, 3.25], derecha: [0, 60, 1.05, 1.05, 3.25], arriba: [0, -0.02, 61, 0.8, 3.25], frente34: [7.6, -6.2, 2.0, 0.9, 19], atras34: [-7.9, 5.8, 2.6, 0.95, 19] };
const ID = 'veh:muni_dmax';
const hojas = (page) => (vs, cols, alone, tw = 720, th = 450) => page.evaluate(([vs, cols, alone, tw, th]) => window.__H.sheet(window.__car, vs, cols, tw, th, alone), [vs, cols, alone, tw, th]);
const bien = (r) => r.sale && r.det && r.micas && r.tex > 0 && r.wheels === 4 && r.doors.length === 2 && r.squad === 5 && r.militares && Math.abs(r.L - r.t[0]) < 0.1 && Math.abs(r.W - r.t[1]) < 0.12;

// ---------- el balde de cerca ----------
if (want('balde')) {
  const { ctx, page, errors } = await open('pc', 'hora=13');
  await page.evaluate(HELPERS);
  const r = await page.evaluate(PONE, false), sheet = hojas(page);
  check('balde: sale con su modelo, los militares y las luces', bien(r), JSON.stringify(r));
  for (const [k, v] of Object.entries(BALDE)) save(`balde-${k}.jpg`, await sheet([v], 1, true, 1280, 800));
  save('balde-calle.jpg', await sheet([BALDE['atras-izquierda'], BALDE['frente-derecha']], 2, false, 960, 600));
  check('balde: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

for (const size of ['pc', 'tel']) for (const [mom, hora] of [['dia', 13], ['noche', 20.5]]) {
  const tag = `${size}-${mom}`;
  if (!want(tag)) continue;
  const { ctx, page, errors } = await open(size, 'hora=' + hora);
  await page.evaluate(HELPERS);
  const r = await page.evaluate(PONE, mom === 'noche'), sheet = hojas(page);
  check(`${tag}: sale con su modelo, los militares y las luces`, bien(r), JSON.stringify(r));
  check(`${tag}: las llantas pisan la calle`, r.sale && r.hunde.peor < 0.04, JSON.stringify(r.hunde));
  save(`segura-${tag}.jpg`, await sheet(VIEWS, 3, mom === 'dia'));
  save(`segura-${tag}-calle.jpg`, await sheet([VIEWS[0]], 1, false, 1200, 750));
  if (mom === 'noche') {
    // dos momentos del destello
    for (const k of [0, 1]) {
      await page.evaluate(async (k) => { const H = window.__H, v = window.__car; for (let i = 0; i < 200; i++) { if ((v.glowR.visible ? 0 : 1) === k && (v.glowR.visible || v.glowB.visible)) break; await H.sleep(20); } }, k);
      save(`segura-${tag}-luces-${k}.jpg`, await page.evaluate(([vs, k]) => { const v = window.__car; v.glowR.visible = !k; v.glowB.visible = !!k; v.red.material = k ? v.off[0] : v.on[0]; v.blue.material = k ? v.on[1] : v.off[1]; return window.__H.sheet(v, vs, 2, 900, 560, false); }, [[VIEWS[0], VIEWS[2]], k]));
    }
    const lejos = await page.evaluate(async (vs) => { const v = window.__car; v.glowR.visible = true; v.red.material = v.on[0]; return window.__H.sheet(v, vs, 2, 900, 560, false); }, [[26, -5, 2.2, 1.2, 36], [-30, 4, 2.4, 1.2, 36]]);
    save(`segura-${tag}-luces-lejos.jpg`, lejos);
  } else {
    if (size === 'pc') for (const [k, v] of Object.entries(HOJAS)) save(`vista-${k}.jpg`, await sheet([v], 1, true, 1280, 800));
    const lv = await page.evaluate(async (vs) => {
      const g = window.__gye, H = window.__H, v = window.__car, p = g.player, x = p.pos.x, z = p.pos.z, o = {};
      const mv = async (d) => { p.pos.x = v.pos.x + d; p.pos.z = v.pos.z; await H.sleep(100); let l = H.level(v); for (let i = 0; i < 60 && l === 0; i++) { await H.sleep(250); l = H.level(v); } await H.sleep(300); return [l, !!v.mesh.userData.body.material.map, H.tris(v)]; };
      o.lejos = await mv(50); o.hunde = H.hunde(v).peor; o.hoja = H.sheet(v, vs, 3, 720, 450, true);
      p.pos.x = x; p.pos.z = z; o.cerca = await H.waitLevel(v, 0, 30000); await H.sleep(500); o.tris = H.tris(v); return o;
    }, [VIEWS[0], VIEWS[1], VIEWS[3]]);
    save(`segura-${tag}-lejos.jpg`, lv.hoja); delete lv.hoja;
    check(`${tag}: a 50 m usa la liviana, con su mismo dibujo y sin flotar, y de cerca vuelve la completa`, lv.lejos[0] !== 0 && lv.lejos[1] && lv.lejos[2] < 7000 && lv.hunde < 0.06 && lv.cerca && lv.tris > 15000, JSON.stringify(lv));
    const ab = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car; const ya = () => { const f = H.openFrac(v); return f[1] > 0.97 && f[-1] > 0.97; }; for (let i = 0; i < 200 && !ya(); i++) { if (!(i % 20)) for (const k of [1, -1]) g.swingDoor(v, k, 900); await H.sleep(150); } return [ya(), H.openFrac(v)]; });
    check(`${tag}: abre las dos puertas de adelante`, ab[0], JSON.stringify(ab));
    save(`segura-${tag}-puertas.jpg`, await sheet([[6.4, -4.6, 2.2, 0.95, 32], [3.4, -5.2, 1.7, 0.95, 36], [-1.2, -3.6, 1.6, 1.0, 52], [0.2, -10, 1.6, 1.0, 32]], 2, true));
    await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car; for (const k of [1, -1]) g.swingDoor(v, k, -1); await H.sleep(2500); H.crash(v); await H.sleep(2500); });
    save(`segura-${tag}-chocada.jpg`, await sheet(CRASH, 3, true));
    const q = await page.evaluate(async () => {
      const g = window.__gye, H = window.__H, v = window.__car, b = v.mesh.userData.body, o = { dent: !!b.userData.dentGeo, squad0: v.squad.visible };
      g.damage.char(v); await H.sleep(1200); o.negra = !b.material.map; o.squad1 = v.squad.visible; o.luces = v.lights || v.glowR.visible || v.glowB.visible; return o;
    });
    save(`segura-${tag}-quemada.jpg`, await sheet(CRASH, 3, true));
    check(`${tag}: chocada se abolla y sigue con sus militares; quemada se queda sin ellos y sin luces`, q.dent && q.squad0 && q.negra && !q.squad1 && !q.luces, JSON.stringify(q));
  }
  const peso = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, r = g.renderer.info, T = window.__car, m = async () => { const fps = await H.fps(4000); return { fps, triangles: r.render.triangles, calls: r.render.calls }; };
    const con = await m(); T.mesh.visible = false; const sin = await m(); T.mesh.visible = true; return { con, sin, texturas: r.memory.textures };
  });
  check(`${tag}: peso en pantalla`, peso.con.triangles - peso.sin.triangles < 80000, JSON.stringify(peso));
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- patrullando de verdad ----------
for (const [mom, hora] of [['dia', 13], ['noche', 20.5]]) {
  if (!want('patrulla-' + mom)) continue;
  const { ctx, page, errors } = await open('medio', 'hora=' + hora);
  await page.evaluate(HELPERS);
  const sola = await page.evaluate(async () => { const g = window.__gye, H = window.__H; for (let i = 0; i < 1800; i++) { const v = g.police.cars.find((c) => c.kind === 'muni' && c.driver === 'police' && c.mode !== 'parked'); if (v) { window.__car = v; return { seg: i / 10, squad: v.squad.visible }; } await H.sleep(100); } return null; });
  check(`patrulla ${mom}: sale sola a dar vueltas con los militares`, !!sola && sola.squad, JSON.stringify(sola));
  if (sola) {
    // el jugador va a su lado, para verla de cerca mientras anda
    const r = await page.evaluate(async (noche) => {
      const g = window.__gye, H = window.__H, v = window.__car, p = g.player, o = { foto: [] };
      const junto = () => { const fx = Math.cos(v.heading), fz = Math.sin(v.heading); p.pos.x = v.pos.x - fx * 6 - fz * 6; p.pos.z = v.pos.z - fz * 6 + fx * 6; };
      for (let i = 0; i < 900 && H.level(v) !== 0; i++) { junto(); await H.sleep(100); }
      o.lv = H.level(v); const x = v.pos.x, z = v.pos.z; let max = 0, tot = 0, lx = x, lz = z;
      const w0 = (v.mesh.userData.body.userData.wheels || []).map((q) => q.quaternion.toArray());
      if (noche) v.lights = true;
      for (let i = 0; i < 500 && o.foto.length < 6; i++) {
        junto(); await H.sleep(100); max = Math.max(max, v.absSpeed); tot += Math.hypot(v.pos.x - lx, v.pos.z - lz); lx = v.pos.x; lz = v.pos.z;
        if (tot > (o.foto.length + 1) * 5) o.foto.push(H.sheet(v, o.foto.length % 2 ? [[-7.4, -4.6, 2.7, 1.1, 38]] : [[7.6, 4.8, 2.3, 1.1, 38]], 1, 1100, 690, false));
      }
      o.tot = +tot.toFixed(1); o.max = +max.toFixed(1); o.hunde = H.hunde(v).peor; o.squad = v.squad.visible; o.cuerpos = g.militares.vistos; o.cajas = g.militares.enCajas;
      o.giro = (v.mesh.userData.body.userData.wheels || []).map((q, i) => +(1 - Math.abs(q.quaternion.toArray().reduce((s, n, k) => s + n * w0[i][k], 0))).toFixed(3));
      return o;
    }, mom === 'noche');
    r.foto.forEach((f, i) => save(`patrulla-${mom}-${i}.jpg`, f)); delete r.foto;
    check(`patrulla ${mom}: anda por la calle con los militares, le giran las llantas y no flota`, r.lv === 0 && r.tot > 5 && r.squad && r.cuerpos >= 5 && !r.cajas && r.hunde < 0.12 && r.giro.some((n) => n > 0.001), JSON.stringify(r));
    // y si te persigue, prende la barra
    const c = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car; let a = 0, b = 0; for (let i = 0; i < 400 && !(a && b); i++) { g.police.level = Math.max(1, g.police.level); g.police.lastSeen.x = v.pos.x; g.police.lastSeen.z = v.pos.z; v.mode = 'chase'; v.lights = true; if (v.red.material === v.on[0]) a++; if (v.blue.material === v.on[1]) b++; await H.sleep(60); } return [a, b, v.squad.visible]; });
    check(`patrulla ${mom}: persiguiendo destella roja y azul`, c[0] > 0 && c[1] > 0, JSON.stringify(c));
  }
  check(`patrulla ${mom}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- llevársela, manejarla, chocarla y bajarse ----------
for (const size of ['pc', 'tel']) {
  if (!want('manejar-' + size)) continue;
  const { ctx, page, errors } = await open(size === 'pc' ? 'medio' : size, 'hora=11');
  await page.evaluate(HELPERS);
  const angulo = () => page.evaluate(() => { const f = window.__H.openFrac(window.__car); return Math.max(f[1] || 0, f[-1] || 0); });
  const r0 = await page.evaluate(PONE, true);
  // en el sitio del carro del personaje, que está bien estacionado y con la calle libre adelante
  await page.evaluate(() => { const g = window.__gye, v = window.__car, c = g.ownCar; v.pos.x = c.pos.x; v.pos.z = c.pos.z; v.sync(); c.pos.x += 400; c.mesh.position.x += 400; c.mesh.visible = false; g.setView(true); window.__H.stand(v, 3.2, -4.6); });
  check(`${size}: aparece con su modelo y sus militares`, bien(r0), JSON.stringify(r0));
  await page.waitForTimeout(9000);
  await shot(page, `${size}-a-pie.png`);
  const go = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car, p = g.player; H.stand(v, 0.2, -1.9); await H.sleep(300); const r = p.toggleCar(); return { r, mio: !!p.entering && p.entering.v === v || p.vehicle === v }; });
  let inside = false, foto = false, maxIn = 0;
  for (let i = 0; i < 1500 && !inside; i++) {
    const a = await angulo(); maxIn = Math.max(maxIn, a);
    if (!foto && a > 0.3) { foto = true; await shot(page, `${size}-subiendo.png`); }
    inside = await page.evaluate(() => window.__gye.player.vehicle === window.__car);
    await page.waitForTimeout(150);
  }
  check(`${size}: se sube por la puerta del conductor`, inside, JSON.stringify(go) + ` puerta ${maxIn.toFixed(2)}`);
  const robo = await page.evaluate(async () => { const g = window.__gye, v = window.__car; await window.__H.sleep(1500); return { squad: v.squad.visible, luces: v.lights || v.glowR.visible || v.glowB.visible, alerta: g.police.level }; });
  check(`${size}: los militares se bajan, la barra se apaga y sube la alerta`, !robo.squad && !robo.luces, JSON.stringify(robo));
  await page.waitForTimeout(3000);
  // manejar con las teclas: adelante y doblando; las ruedas giran y las de adelante doblan
  const antes = await page.evaluate(() => { const v = window.__car, w = v.mesh.userData.body.userData.wheels; return { x: v.pos.x, z: v.pos.z, h: v.heading, w: w.map((q) => q.quaternion.toArray()) }; });
  await page.keyboard.press('c'); await page.waitForTimeout(3000); await page.keyboard.press('c'); // el zoom más cercano
  await page.keyboard.down('w');
  const lejos = async (d, ms) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { if (await page.evaluate(([x, z, d]) => Math.hypot(window.__car.pos.x - x, window.__car.pos.z - z) > d, [antes.x, antes.z, d])) return; await page.waitForTimeout(200); } };
  // a varias distancias: en una sola, si dieron vueltas justas, parecería que no giraron
  const ruedas = () => page.evaluate(() => window.__car.mesh.userData.body.userData.wheels.map((q) => q.quaternion.toArray())), pasos = [];
  await lejos(3, 60000); pasos.push(await ruedas());
  await lejos(5, 60000); pasos.push(await ruedas());
  await page.keyboard.down('d');
  await lejos(8, 30000);
  const va = await page.evaluate(() => { const v = window.__car, w = v.mesh.userData.body.userData.wheels; return { x: v.pos.x, z: v.pos.z, h: v.heading, vel: +v.absSpeed.toFixed(1), w: w.map((q) => q.quaternion.toArray()), lv: window.__H.level(v), pos: w.map((q) => q.position.toArray().map((n) => +n.toFixed(2))) }; });
  await shot(page, `${size}-manejando.png`);
  await page.keyboard.up('d'); await page.keyboard.up('w');
  const hm = await page.evaluate(() => window.__H.hunde(window.__car));
  check(`${size}: manejándolo, las llantas pisan la calle`, hm.peor < 0.06, JSON.stringify(hm));
  save(`segura-${size}-andando.jpg`, await page.evaluate(() => window.__H.sheet(window.__car, [[6.4, -4.4, 1.9, 0.8, 34], [-6.6, -3.6, 2.2, 0.85, 34]], 2, 900, 560, false)));
  const giro = antes.w.map((q0, i) => Math.max(...[...pasos, va.w].map((w) => +(1 - Math.abs(w[i].reduce((s, n, k) => s + n * q0[k], 0))).toFixed(3))));
  check(`${size}: anda, dobla y le giran las ruedas`, Math.hypot(va.x - antes.x, va.z - antes.z) > 2 && va.lv === 0 && giro.filter((n) => n > 0.0005).length >= 3, JSON.stringify({ d: +Math.hypot(va.x - antes.x, va.z - antes.z).toFixed(1), dh: +(va.h - antes.h).toFixed(2), vel: va.vel, giro, pos: va.pos }));
  const fps = await page.evaluate(async () => { const H = window.__H, r = window.__gye.renderer.info; return { fps: await H.fps(5000), triangles: r.render.triangles, calls: r.render.calls }; });
  check(`${size}: manejando`, true, JSON.stringify(fps));
  // un choque de verdad contra otro carro parado adelante
  const ch = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, v = window.__car, T = g.traffic, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    const o = new v.constructor(T.world, 'm_chevrolet_aveo', v.pos.x + fx * 9, v.pos.z + fz * 9, v.heading + Math.PI / 2); T.addVehicle(o);
    const b = v.mesh.userData.body, d0 = v.damage ?? null;
    for (let i = 0; i < 600 && !b.userData.dentGeo; i++) { v.vel.x = fx * 17; v.vel.z = fz * 17; await H.sleep(100); }
    await H.sleep(1200);
    return { dent: !!b.userData.dentGeo, d0, d1: v.damage ?? null, dentro: g.player.vehicle === v, lv: H.level(v) };
  });
  check(`${size}: al chocar contra otro carro se abolla`, ch.dent && ch.dentro, JSON.stringify(ch));
  save(`segura-${size}-choque-calle.jpg`, await page.evaluate((V) => window.__H.sheet(window.__car, V, 3, 720, 450, false), CRASH));
  await shot(page, `${size}-choque.png`);
  let outR = '', maxOut = 0;
  for (let i = 0; i < 100 && outR !== 'ok'; i++) { outR = await page.evaluate(() => { const g = window.__gye, v = window.__car; v.vel.x = v.vel.z = 0; return v.absSpeed > 1 ? 'fast' : g.player.toggleCar(); }); if (outR !== 'ok') await page.waitForTimeout(300); }
  let fuera = false;
  for (let i = 0; i < 800 && !fuera; i++) { const a = await angulo(); maxOut = Math.max(maxOut, a); if (i === 6) await shot(page, `${size}-bajando.png`); fuera = await page.evaluate(() => !window.__gye.player.vehicle && !(window.__gye.player.busyT > 0)); await page.waitForTimeout(150); }
  check(`${size}: se baja`, outR === 'ok' && fuera, `${outR}, puerta ${maxOut.toFixed(2)}`);
  check(`${size}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- el panel de administración ----------
for (const size of ['pc', 'tel']) {
  if (!want('panel')) break;
  const { ctx, page, errors } = await open(size, 'en=seminario&hora=11');
  await page.evaluate(HELPERS);
  const o = await page.evaluate(async (id) => {
    const a = window.__gye.admin, H = window.__H;
    if (!a.isOpen) a.open('car');
    await H.sleep(800);
    const it = a.catalog().filter((q) => /Segura EP/.test(q.name));
    if (!it.length) return null;
    a.show(it.find((q) => q.id === id) || it[0]); a.paintList(true);
    for (let i = 0; i < 300 && (a.waitDetail || !a.hasDoors); i++) await H.sleep(200);
    return { n: it.length, name: it[0].name, group: it[0].group, sub: it[0].sub, doors: a.hasDoors };
  }, ID);
  check(`${size} panel: la camioneta de Segura EP se ve con su modelo y sale una sola vez, en «Hechos con Tripo»`, !!o && o.n === 1 && o.doors === 'puertas', JSON.stringify(o));
  await page.waitForTimeout(6000);
  await shot(page, `${size}-panel.png`);
  check(`${size} panel: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen${PARTE ? '-' + PARTE : ''}.txt`, report.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
