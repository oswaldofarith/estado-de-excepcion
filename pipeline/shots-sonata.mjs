// Prueba en Chromium sin pantalla del Hyundai Sonata con textura (pipeline/carros-tripo): las mismas vistas de sus hojas de
// referencia, de día y de noche, en otros colores, con las puertas abiertas, chocado, quemado y arreglado, de lejos, y
// subirse, manejarlo, chocarlo y bajarse; en computadora y teléfono, con lo que pesa en pantalla.
// Uso (con el juego servido en http://localhost:4173/): PARTE=<pc-dia|pc-noche|tel-dia|tel-noche|manejar-pc|manejar-tel|llantas-pc|llantas-tel|panel> node pipeline/shots-sonata.mjs capturas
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
    while (o.parent) { for (const c of o.parent.children) if (c !== o && !c.isLight) { saved.push([c, c.visible]); c.visible = false; } o = o.parent; }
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
    g.renderer.render(g.scene, cam);
    const src = g.renderer.domElement, sw = src.width, sh = src.height;
    const cw = Math.min(sw, sh * tw / th), ch = cw * th / tw;
    cx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, col * tw, row * th, tw, th);
  };
  H.sheet = (v, views, cols, tw, th, alone) => {
    const c = document.createElement('canvas');
    c.width = cols * tw; c.height = Math.ceil(views.length / cols) * th;
    const cx = c.getContext('2d');
    const back = alone ? H.alone(v) : () => {};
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
// tres vistas en perspectiva para mirar el conjunto: [adelante, al costado, altura, a dónde mira, campo]
const VIEWS = [[6.2, 4.2, 1.8, 0.8, 30], [0, 9.0, 1.3, 0.85, 30], [-6.4, 4.2, 1.9, 0.85, 30], [9.4, 0, 1.3, 0.8, 26], [-9.4, 0, 1.4, 0.85, 26], [-1.5, -6.6, 7.0, 0.6, 30]];
const DOORS = [[6.4, 4.6, 2.2, 0.85, 32], [3.4, -5.2, 1.7, 0.85, 36], [-1.2, -3.6, 1.5, 0.9, 52], [0.2, -10, 1.6, 0.9, 32]];
const CRASH = [[6.2, 4.2, 1.8, 0.8, 30], [-6.4, 4.2, 1.9, 0.85, 30], [-6.4, -4.2, 1.9, 0.85, 30]];
// las vistas de sus hojas: las ortogonales se toman de muy lejos con campo cerrado, para que casi no haya perspectiva
const HOJAS = { frente: [60, 0, 0.88, 0.88, 2.0], atras: [-60, 0, 0.88, 0.88, 2.0], izquierda: [0, -60, 0.88, 0.88, 3.15], derecha: [0, 60, 0.88, 0.88, 3.15], arriba: [0, -0.02, 61, 0.8, 3.15], frente34: [7.6, -6.2, 1.9, 0.72, 17], atras34: [-7.9, 5.8, 1.9, 0.72, 17] };
const GRIS = '#b9bec3', ID = 'm_hyundai_sonata';

for (const size of ['pc', 'tel']) for (const [mom, hora] of [['dia', 11], ['noche', 20.5]]) {
  const tag = `${size}-${mom}`;
  if (!want(tag)) continue;
  const { ctx, page, errors } = await open(size, 'hora=' + hora);
  const sheet = (vs, cols, alone, tw = 720, th = 450) => page.evaluate(([vs, cols, alone, tw, th]) => window.__H.sheet(window.__car, vs, cols, tw, th, alone), [vs, cols, alone, tw, th]);
  await page.evaluate(HELPERS);
  const r = await page.evaluate(async ([tipo, color]) => {
    const g = window.__gye, H = window.__H, v = H.place(tipo, color);
    const ok = await H.waitLevel(v, 0, 90000), b = v.mesh.userData.body, box = new g.THREE.Box3().setFromBufferAttribute(b.geometry.attributes.position);
    return { ok, tris: H.tris(v), wheels: (b.userData.wheels || []).length, doors: Object.keys(H.openFrac(v)), tex: b.material.map ? b.material.map.image.width : 0, L: +(box.max.x - box.min.x).toFixed(2), W: +(box.max.z - box.min.z).toFixed(2), H: +box.max.y.toFixed(2), t: [v.t.L, v.t.W, v.t.H], tag: g.modelLabel(v) };
  }, [ID, GRIS]);
  check(`${tag}: modelo, ruedas y puertas en su lugar y con su tamaño`, r.ok && r.tex > 0 && r.wheels === 4 && r.doors.length === 2 && Math.abs(r.L - r.t[0]) < 0.1 && Math.abs(r.H - r.t[2]) < 0.12, JSON.stringify(r));
  save(`sonata-${tag}.jpg`, await sheet(VIEWS, 3, mom === 'dia'));
  save(`sonata-${tag}-calle.jpg`, await sheet([VIEWS[0]], 1, false, 1200, 750));
  if (mom === 'dia') {
    if (size === 'pc') for (const [k, v] of Object.entries(HOJAS)) save(`vista-${k}.jpg`, await sheet([v], 1, true, 1280, 800));
    // de lejos: a 50 m el dibujado (el de siempre) y a 100 m el liviano; de cerca vuelve el suyo
    const lv = await page.evaluate(async () => {
      const g = window.__gye, H = window.__H, v = window.__car, p = g.player, x = p.pos.x, z = p.pos.z, o = {};
      const mv = async (d) => { p.pos.x = v.pos.x + d; p.pos.z = v.pos.z; await H.sleep(100); let l = H.level(v); for (let i = 0; i < 60 && l === 0; i++) { await H.sleep(250); l = H.level(v); } return [l, !!v.mesh.userData.body.material.map]; };
      o.lejos = await mv(50); o.hoja = H.sheet(v, [[6.2, 4.2, 1.8, 0.8, 30], [0, 9.0, 1.3, 0.85, 30], [-6.4, 4.2, 1.9, 0.85, 30]], 3, 720, 450, true);
      p.pos.x = x; p.pos.z = z; o.cerca = await H.waitLevel(v, 0, 30000); o.map = !!v.mesh.userData.body.material.map; return o;
    });
    save(`sonata-${tag}-media.jpg`, lv.hoja); delete lv.hoja;
    check(`${tag}: a 50 m usa el liviano y de cerca vuelve el suyo`, lv.lejos[0] !== 0 && !lv.lejos[1] && lv.cerca && lv.map, JSON.stringify(lv));
    const puertas = (a) => page.evaluate(async (a) => { const g = window.__gye, H = window.__H, v = window.__car; g.swingDoor(v, 1, a ? 900 : -1); g.swingDoor(v, -1, a ? 900 : -1); const ya = () => { const f = H.openFrac(v); return a ? f[1] > 0.97 && f[-1] > 0.97 : f[1] === 0 && f[-1] === 0; }; for (let i = 0; i < 200 && !ya(); i++) await H.sleep(150); return [ya(), H.openFrac(v)]; }, a);
    const ab = await puertas(true); check(`${tag}: abre las dos puertas de adelante`, ab[0], JSON.stringify(ab));
    save(`sonata-${tag}-puertas.jpg`, await sheet(DOORS, 2, true));
    const ce = await puertas(false); check(`${tag}: y las cierra`, ce[0], JSON.stringify(ce));
    await page.evaluate(() => { window.__H.crash(window.__car); });
    await page.waitForTimeout(2500);
    save(`sonata-${tag}-chocado.jpg`, await sheet(CRASH, 3, true));
    const q = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car, b = v.mesh.userData.body, m0 = !!b.material.map, dent = !!b.userData.dentGeo; g.damage.char(v); await H.sleep(1500); const m1 = !!b.material.map; v.burnt = v.fire = false; g.damage.repair(v); await H.sleep(1500); return { dent, m0, m1, m2: !!b.material.map, dent2: !!b.userData.dentGeo, lv: H.level(v) }; });
    check(`${tag}: se abolla, se quema y al arreglarlo queda como nuevo`, q.dent && q.m0 && !q.m1 && q.m2 && !q.dent2 && q.lv === 0, JSON.stringify(q));
    save(`sonata-${tag}-arreglado.jpg`, await sheet(CRASH, 3, true));
    for (const col of ['#a51f24', '#1f3a68', '#16181b', '#f3f3f0']) {
      const ok = await page.evaluate(async ([id, col]) => { const H = window.__H, v = H.place(id, col); return H.waitLevel(v, 0, 30000); }, [ID, col]);
      check(`${tag}: de color ${col}`, ok);
      save(`sonata-${tag}-color-${col.slice(1)}.jpg`, await sheet(CRASH, 3, true));
    }
  }
  const peso = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, r = g.renderer.info, T = window.__car;
    const m = async () => { const fps = await H.fps(4000); return { fps, triangles: r.render.triangles, calls: r.render.calls }; };
    const con = await m(); T.mesh.visible = false; const sin = await m(); T.mesh.visible = true; const con2 = await m();
    return { con, sin, con2, texturas: r.memory.textures };
  });
  check(`${tag}: peso en pantalla`, peso.con.triangles - peso.sin.triangles < 50000, JSON.stringify(peso));
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- las llantas sobre la calle: el Sonata, el Haval H6 y el ORA 5 en el mismo sitio ----------
// adelante, al costado, altura, a dónde mira, campo, hacia adelante: la llanta de adelante, la de atrás y el costado, a ras de calle
const LLANTAS = [[1.9, 3.4, 0.55, 0.3, 26, 1.45], [-1.8, 3.4, 0.55, 0.3, 26, -1.4], [0, 8.2, 0.7, 0.6, 36, 0]];
for (const size of ['pc', 'tel']) {
  if (!want('llantas-' + size)) continue;
  const { ctx, page, errors } = await open(size, 'hora=11');
  await page.evaluate(HELPERS);
  for (const id of [ID, 'm_haval_h6', 'm_great_wall_ora_5']) {
    const n = id.slice(2), r = await page.evaluate(async ([id, V]) => {
      const g = window.__gye, H = window.__H, v = H.place(id, null), p = g.player, x = p.pos.x, z = p.pos.z, o = {};
      o.det = await H.waitLevel(v, 0, 90000);
      for (let i = 0; i < 150 && !v.apoyo.en; i++) await H.sleep(200);
      o.quieto = H.hunde(v);
      o.foto = H.sheet(v, V, 3, 900, 560, false);
      o.fotoAntes = H.comoAntes(v, () => H.sheet(v, V, 3, 900, 560, false));
      // andando como los del tráfico, 12 m por la misma calle
      const c = Math.cos(v.heading), s = Math.sin(v.heading);
      v.driver = 'ai'; o.peorAndando = 0; o.medio = 0;
      for (let i = 0; i < 120; i++) { v.pos.x -= c * 0.1; v.pos.z -= s * 0.1; v.sync(); if (i % 10 === 9) { const h = H.hunde(v); o.medio += h.peor / 12; if (h.peor > o.peorAndando) { o.peorAndando = h.peor; o.donde = [i, ...h.esquinas, +v.apoyo.y.toFixed(3)]; } } }
      for (let i = 0; i < 120; i++) { v.pos.x += c * 0.1; v.pos.z += s * 0.1; v.sync(); }
      v.driver = null; v.sync();
      // los livianos de lejos
      for (const [k, d, nv] of [['media', 50, 1], ['lejos', 100, 2]]) { p.pos.x = v.pos.x + d; p.pos.z = v.pos.z; await H.waitLevel(v, nv, 30000); o[k] = H.hunde(v); if (k === 'lejos') o.fotoLejos = H.sheet(v, V, 3, 900, 560, false); }
      p.pos.x = x; p.pos.z = z;
      return o;
    }, [id, LLANTAS]);
    save(`llantas-${size}-${n}.jpg`, r.foto); save(`llantas-${size}-${n}-antes.jpg`, r.fotoAntes); save(`llantas-${size}-${n}-lejos.jpg`, r.fotoLejos);
    delete r.foto; delete r.fotoAntes; delete r.fotoLejos;
    check(`${size}: ${n} estacionado pisa la calle`, r.det && r.quieto.nivel === 0 && r.quieto.peor < 0.025, JSON.stringify(r.quieto));
    check(`${size}: ${n} andando en el tráfico pisa la calle`, r.medio < 0.02 && r.peorAndando < 0.08, JSON.stringify([+r.medio.toFixed(3), r.peorAndando, r.donde]));
    check(`${size}: ${n} de lejos pisa la calle`, r.media.peor < 0.05 && r.lejos.peor < 0.05, JSON.stringify([r.media, r.lejos]));
    check(`${size}: ${n}, la sombra a ras de la calle`, r.quieto.sombra > 0.01 && r.quieto.sombra < 0.045, String(r.quieto.sombra));
  }
  // el recolector y la mototaxi, que tenían su propio arreglo de altura: que no se sume a este
  for (const id of ['basura', 'mototaxi']) {
    const r = await page.evaluate(async ([id, V]) => {
      const g = window.__gye, H = window.__H, v = H.place(id, null, 13), o = {}, near = (n) => !!v.mesh.userData.body.userData.wheels && n;
      for (let i = 0; i < 600 && !(near(1) && v.apoyo.en); i++) await H.sleep(150);
      v.sync(); o.ruedas = (v.mesh.userData.body.userData.wheels || []).length; o.quieto = H.hunde(v);
      o.foto = H.sheet(v, V, 3, 900, 560, false);
      const c = Math.cos(v.heading), s = Math.sin(v.heading);
      v.driver = 'ai'; o.peor = 0; o.medio = 0;
      for (let i = 0; i < 120; i++) { v.pos.x -= c * 0.1; v.pos.z -= s * 0.1; v.sync(); if (i % 10 === 9) { const h = H.hunde(v); o.medio += h.peor / 12; if (h.peor > o.peor) { o.peor = h.peor; o.donde = [i, ...h.esquinas, +v.apoyo.y.toFixed(3)]; } } }
      g.traffic.removeVehicle(v);
      return o;
    }, [id, LLANTAS]);
    save(`llantas-${size}-${id}.jpg`, r.foto); delete r.foto;
    check(`${size}: ${id} pisa la calle, quieto y andando, con un solo arreglo`, r.ruedas > 0 && r.quieto.peor < 0.05 && r.medio < 0.05 && r.peor < 0.09, JSON.stringify(r));
  }
  // los que ya andan y están parqueados por ahí, de cualquier tipo
  // 25 miradas, una por segundo: cada una con el cabeceo del frenazo y sin él (la carrocería se inclina un momento al frenar o acelerar)
  const todos = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, p = g.player.pos, l = [];
    await H.sleep(4000);
    for (let n = 0; n < 25; n++) {
      for (const v of g.traffic.vehicles) if (!v.el && v.driver !== 'player' && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 90) {
        const con = H.hunde(v), b = v.mesh.userData.body, z = b.rotation.z; b.rotation.z = z - (v.pitchVis || 0); const sin = H.hunde(v); b.rotation.z = z; v.mesh.updateMatrixWorld(true);
        l.push([n, v.type, v.driver || 'quieto', con.nivel, sin.peor, con.peor, +(v.pitchVis || 0).toFixed(3), con.antes, +v.apoyo.y.toFixed(3), +(v.apoyo.p || 0).toFixed(3), v.apoyo.ya ? 1 : 0, v.ai && v.ai.turn ? +v.ai.turn.toFixed(2) : 0, +v.absSpeed.toFixed(1), g.suelo.pisoListo(v.pos.x, v.pos.z) ? 1 : 0, sin.esquinas.join('/')]);
      }
      await H.sleep(1000);
    }
    return l.sort((a, b) => b[4] - a[4]);
  });
  const carros = todos.filter((q) => q[1].startsWith('m_')), mal = carros.filter((q) => q[4] > 0.07);
  check(`${size}: los demás carros de la calle también (${mal.length} de ${carros.length} miradas)`, mal.length <= carros.length * 0.03, todos.slice(0, 25).map((q) => JSON.stringify(q)).join('\n     '));
  console.log('     con el frenazo:', carros.filter((q) => q[5] > 0.07).length, 'de', carros.length);
  check(`${size} llantas: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- subirse, manejarlo, chocarlo y bajarse ----------
for (const size of ['pc', 'tel']) {
  if (!want('manejar-' + size)) continue;
  const { ctx, page, errors } = await open(size === 'pc' ? 'medio' : size, 'hora=11');
  await page.evaluate(HELPERS);
  const angulo = () => page.evaluate(() => { const f = window.__H.openFrac(window.__car); return Math.max(f[1] || 0, f[-1] || 0); });
  const ok = await page.evaluate(async ([id, col]) => {
    const g = window.__gye, H = window.__H;
    // se cambia por el del personaje, que está bien estacionado y con la calle libre adelante
    const v = H.place(id, col, 0.01), c = g.ownCar; c.pos.x += 400; c.mesh.position.x += 400; c.mesh.visible = false;
    v.locked = false; const d = await H.waitLevel(v, 0, 60000); g.setView(true);
    H.stand(v, 3.2, -4.6);
    return d;
  }, [ID, GRIS]);
  check(`${size}: aparece con su modelo`, ok);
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
  check(`${size}: se sube por la puerta del conductor`, go.r === 'ok' && inside, JSON.stringify(go) + ` puerta ${maxIn.toFixed(2)}`);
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
  save(`sonata-${size}-andando.jpg`, await page.evaluate(() => window.__H.sheet(window.__car, [[6.4, -4.4, 1.9, 0.8, 34], [-6.6, -3.6, 2.2, 0.85, 34]], 2, 900, 560, false)));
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
  save(`sonata-${size}-choque-calle.jpg`, await page.evaluate((V) => window.__H.sheet(window.__car, V, 3, 720, 450, false), CRASH));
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
    const it = a.catalog().filter((q) => /Hyundai Sonata/.test(q.name));
    if (!it.length) return null;
    a.show(it.find((q) => q.id === id) || it[0]); a.paintList(true);
    for (let i = 0; i < 300 && (a.waitDetail || !a.hasDoors); i++) await H.sleep(200);
    return { n: it.length, name: it[0].name, doors: a.hasDoors };
  }, 'car:' + ID);
  check(`${size} panel: el Hyundai Sonata se ve con su modelo y sale una sola vez`, !!o && o.n === 1 && o.doors === 'puertas', JSON.stringify(o));
  await page.waitForTimeout(6000);
  await shot(page, `${size}-panel.png`);
  check(`${size} panel: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen${PARTE ? '-' + PARTE : ''}.txt`, report.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
