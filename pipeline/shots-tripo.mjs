// Prueba en Chromium sin pantalla de los dos carros con textura (pipeline/carros-tripo): el Deepal S05, que es el del
// personaje y también sale en la calle, y la Chevrolet Tahoe negra de «Las Cafivas». Hojas de cada uno de día y de
// noche, en otros colores, con las puertas abiertas, chocado, quemado y arreglado; el del personaje al lado al empezar;
// el panel de administración; los ajustes y la partida de cuando el carro era el Ceibo Estero; y cuánto pesa en pantalla.
// Uso (con el juego servido en http://localhost:4173/): PARTE=<pc-dia|pc-noche|tel-dia|tel-noche|admin|partida> node pipeline/shots-tripo.mjs capturas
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
  window.__H = H;
};
// vistas: [adelante, al costado (+ = a la derecha del carro), altura de la cámara, altura a la que mira, campo, mira más adelante]
const VIEWS = [[6.2, 4.2, 1.8, 0.8, 30], [0, 9.0, 1.3, 0.85, 30], [-6.4, 4.2, 1.9, 0.85, 30], [9.4, 0, 1.3, 0.8, 26], [-9.4, 0, 1.4, 0.85, 26], [-1.5, -6.6, 7.0, 0.6, 30]];
const DOORS = [[6.4, 4.6, 2.2, 0.85, 32], [3.4, -5.2, 1.7, 0.85, 36], [-1.2, -3.6, 1.5, 0.9, 52], [0.2, -10, 1.6, 0.9, 32]];
const CRASH = [[6.2, 4.2, 1.8, 0.8, 30], [-6.4, 4.2, 1.9, 0.85, 30], [-6.4, -4.2, 1.9, 0.85, 30]];
const CARS = [['deepal', 'm_deepal_s05', 'm_deepal_s05'], ['tahoe', 'mis_tahoe', 'm_chevrolet_tahoe']];

for (const size of ['pc', 'tel']) for (const [mom, hora] of [['dia', 11], ['noche', 20.5]]) {
  const tag = `${size}-${mom}`;
  if (!want(tag)) continue;
  const { ctx, page, errors } = await open(size, 'hora=' + hora);
  const sheet = (vs, cols, alone) => page.evaluate(([vs, cols, alone]) => window.__H.sheet(window.__car, vs, cols, 720, 450, alone), [vs, cols, alone]);
  await page.evaluate(HELPERS);
  const st = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, c = g.ownCar, p = g.player;
    const det = await H.waitLevel(c, 0, 90000), b = c.mesh.userData.body;
    window.__car = c;
    return { name: c.t.model.name, own: !!c.t.own, ev: c.t.ev, d: +Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z).toFixed(1), det, tris: H.tris(c), doors: !!b.userData.doors, wheels: (b.userData.wheels || []).length, tex: b.material.map ? b.material.map.image.width : 0 };
  });
  check(`${tag}: tu carro es el Deepal S05 y está al lado, con su modelo`, st.name === 'Deepal S05' && st.own && st.ev && st.d < 9 && st.det && st.doors && st.wheels === 4 && st.tex > 0, JSON.stringify(st));
  await page.waitForTimeout(1500);
  await shot(page, `${tag}-inicio.png`);
  save(`${tag}-tuyo.jpg`, await sheet(VIEWS.slice(0, 3), 3, false));
  for (const [quien, tipo, det] of CARS) {
    const r = await page.evaluate(async ([tipo]) => {
      const g = window.__gye, H = window.__H, v = H.place(tipo, tipo === 'mis_tahoe' ? null : '#c5cacf');
      const ok = await H.waitLevel(v, 0, 90000), b = v.mesh.userData.body, box = new g.THREE.Box3().setFromBufferAttribute(b.geometry.attributes.position);
      return { ok, tris: H.tris(v), wheels: (b.userData.wheels || []).length, doors: Object.keys(H.openFrac(v)), L: +(box.max.x - box.min.x).toFixed(2), W: +(box.max.z - box.min.z).toFixed(2), H: +box.max.y.toFixed(2), t: [v.t.L, v.t.W, v.t.H], tag: g.modelLabel(v) };
    }, [tipo]);
    check(`${tag} ${quien}: modelo, ruedas y puertas en su lugar y con su tamaño`, r.ok && r.wheels === 4 && r.doors.length === 2 && Math.abs(r.L - r.t[0]) < 0.1 && Math.abs(r.H - r.t[2]) < 0.12, JSON.stringify(r));
    save(`${quien}-${tag}.jpg`, await sheet(VIEWS, 3, mom === 'dia'));
    if (mom === 'noche') continue;
    // de lejos (los otros dos niveles de detalle)
    const lv = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car, p = g.player, x = p.pos.x, z = p.pos.z; const o = {}; v._x = 1; const mv = async (d) => { p.pos.x = v.pos.x + d; p.pos.z = v.pos.z; await H.sleep(100); let l = H.level(v); for (let i = 0; i < 60 && l === 0; i++) { await H.sleep(250); l = H.level(v); } return [l, !!v.mesh.userData.body.material.map, (v.mesh.userData.body.userData.wheels || []).length]; }; o.lejos = await mv(50); p.pos.x = x; p.pos.z = z; o.cerca = await H.waitLevel(v, 0, 30000); o.map = !!v.mesh.userData.body.material.map; return o; });
    check(`${tag} ${quien}: a 50 m usa el liviano y de cerca vuelve el suyo`, lv.lejos[0] !== 0 && !lv.lejos[1] && lv.lejos[2] === 0 && lv.cerca && lv.map, JSON.stringify(lv));
    const ab = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car; g.swingDoor(v, 1, 900); g.swingDoor(v, -1, 900); for (let i = 0; i < 200 && !(H.openFrac(v)[1] > 0.97 && H.openFrac(v)[-1] > 0.97); i++) await H.sleep(150); return H.openFrac(v); });
    check(`${tag} ${quien}: abre las dos puertas de adelante`, ab[1] > 0.97 && ab[-1] > 0.97, JSON.stringify(ab));
    save(`${quien}-${tag}-puertas.jpg`, await sheet(DOORS, 2, true));
    const ce = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car; g.swingDoor(v, 1, -1); g.swingDoor(v, -1, -1); for (let i = 0; i < 200 && (H.openFrac(v)[1] > 0 || H.openFrac(v)[-1] > 0); i++) await H.sleep(150); return H.openFrac(v); });
    check(`${tag} ${quien}: y las cierra`, ce[1] === 0 && ce[-1] === 0, JSON.stringify(ce));
    // chocado, quemado y arreglado
    await page.evaluate(() => { const H = window.__H, v = window.__car; H.crash(v); });
    await page.waitForTimeout(2500);
    save(`${quien}-${tag}-chocado.jpg`, await sheet(CRASH, 3, true));
    const q = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car, b = v.mesh.userData.body, m0 = !!b.material.map, dent = !!b.userData.dentGeo; g.damage.char(v); await H.sleep(1500); const m1 = !!b.material.map; v.burnt = v.fire = false; g.damage.repair(v); await H.sleep(1500); return { dent, m0, m1, m2: !!b.material.map, dent2: !!b.userData.dentGeo, lv: H.level(v) }; });
    check(`${tag} ${quien}: se abolla, se quema y al arreglarlo queda como nuevo`, q.dent && q.m0 && !q.m1 && q.m2 && !q.dent2 && q.lv === 0, JSON.stringify(q));
    save(`${quien}-${tag}-arreglado.jpg`, await sheet(CRASH, 3, true));
    if (quien === 'deepal') {
      // otros colores de la calle: la pintura cambia y los vidrios, las luces y los plásticos no
      for (const col of ['#a51f24', '#1f3a68', '#16181b', '#f3f3f0']) {
        const ok = await page.evaluate(async (col) => { const g = window.__gye, H = window.__H; const v = H.place('m_deepal_s05', col); return H.waitLevel(v, 0, 30000); }, col);
        check(`${tag} deepal: de color ${col}`, ok);
        save(`deepal-${tag}-color-${col.slice(1)}.jpg`, await sheet(CRASH, 3, true));
      }
    }
  }
  // cuánto le cuesta al teléfono: triángulos y dibujos con los dos a la vista y sin ellos
  const peso = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, r = g.renderer.info, T = window.__car;
    const m = async () => { const fps = await H.fps(4000); return { fps, triangles: r.render.triangles, calls: r.render.calls }; };
    const con = await m(); g.ownCar.mesh.visible = false; T.mesh.visible = false; const sin = await m(); g.ownCar.mesh.visible = T.mesh.visible = true;
    return { con, sin, texturas: r.memory.textures };
  });
  check(`${tag}: peso en pantalla de los dos juntos`, peso.con.triangles - peso.sin.triangles < 90000, JSON.stringify(peso));
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- el panel de administración ----------
for (const size of ['pc', 'tel']) {
  if (!want('admin')) break;
  const { ctx, page, errors } = await open(size, 'en=seminario&hora=11');
  await page.evaluate(HELPERS);
  for (const [id, re] of [['veh:propio', /^Deepal S05/], ['veh:mis_tahoe', /^Chevrolet Tahoe/], ['car:m_deepal_s05', /^Deepal S05/]]) {
    const o = await page.evaluate(async (id) => {
      const a = window.__gye.admin, H = window.__H;
      if (!a.isOpen) a.open('car');
      await H.sleep(800);
      const it = a.catalog().find((q) => q.id === id);
      if (!it) return null;
      a.show(it); a.paintList(true);
      for (let i = 0; i < 300 && (a.waitDetail || !a.hasDoors); i++) await H.sleep(200);
      return { name: it.name, group: it.group, sub: it.sub, lock: it.lock, doors: a.hasDoors };
    }, id);
    check(`${size} administración: ${id} se ve con su modelo`, !!o && re.test(o.name) && o.doors === 'puertas', JSON.stringify(o));
    await page.waitForTimeout(6000);
    await shot(page, `${size}-admin-${id.replace(/\W+/g, '-')}.png`);
  }
  const t = await page.evaluate(() => { const g = window.__gye; return { ceibo: g.admin.catalog().filter((q) => /Ceibo Estero/.test(q.name)).length, cr: g.options.credits().filter((c) => /deepal|tahoe|estero/.test(c.id)).map((c) => c.title) }; });
  check(`${size} administración: ya no hay Ceibo Estero`, t.ceibo === 0 && t.cr.length === 2 && !/Estero/.test(t.cr.join()), JSON.stringify(t));
  check(`${size} administración: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- la partida y los ajustes de cuando el carro era el Ceibo Estero ----------
if (want('partida')) {
  const partida = { v: 1, savedAt: Date.now() - 1e6, money: 137.5, hour: 11, player: { x: 0, z: 0, heading: 0, inOwn: false }, car: { x: 0, z: 0, heading: 0, paint: '#2f6fb0', fuel: 0.6, damage: 0.2, dead: false, burnt: false, pull: 0, broken: null, dents: [[2.1, 0.2, -1, 0, 0.4]] }, progress: { jobs: 2, earned: 20, since: 1 }, extra: {} };
  const ajustes = { own: true, sec: 2, off: [], colors: { m_ceibo_estero: ['#2f6fb0', '#a51f24'] }, freq: {}, texts: { 'nombre:m_ceibo_estero': 'Mi Nave' }, pick: { m_ceibo_estero: '#2f6fb0' } };
  for (const [caso, conAjustes] of [['con nombre y color puestos', true], ['sin tocar el panel', false]]) {
    const ctx = await browser.newContext(sizes.pc), page = await ctx.newPage(), errors = [];
    page.setDefaultTimeout(300000);
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    // la partida se arma donde empieza el juego, para que el carro caiga en una calle
    await page.goto(base + '?hora=11', { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    const p0 = await page.evaluate(() => { const g = window.__gye, c = g.ownCar; return { x: g.player.pos.x, z: g.player.pos.z, cx: c.pos.x, cz: c.pos.z, h: c.heading }; });
    const d = structuredClone(partida); d.player.x = p0.x; d.player.z = p0.z; d.car.x = p0.cx; d.car.z = p0.cz; d.car.heading = p0.h;
    await page.goto('about:blank');
    await ctx.addInitScript(([d, a]) => { if (sessionStorage.getItem('ya')) return; sessionStorage.setItem('ya', '1'); localStorage.setItem('estado-de-excepcion.partida', JSON.stringify(d)); if (a) localStorage.setItem('gye-admin', JSON.stringify(a)); else localStorage.removeItem('gye-admin'); }, [d, conAjustes ? ajustes : null]);
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await shot(page, `partida-${conAjustes ? 'ajustes' : 'normal'}-portada.png`);
    const portada = await page.evaluate(() => document.body.innerText);
    await page.click('#play');
    await page.waitForTimeout(4000);
    await page.evaluate(HELPERS);
    const r = await page.evaluate(async () => { const g = window.__gye, H = window.__H, c = g.ownCar; const det = await H.waitLevel(c, 0, 60000); return { det, money: g.wallet.money, paint: c.paint || c.t.paint, label: JSON.stringify(g.modelLabel(c)), toast: document.querySelector('#toast').textContent.slice(0, 200) }; });
    check(`partida vieja ${caso}: abre con su plata y con el Deepal`, r.det && r.money === 137.5 && r.paint === '#2f6fb0' && (conAjustes ? /Mi Nave/ : /Deepal S05/).test(r.label), JSON.stringify(r));
    check(`partida vieja ${caso}: nada dice Ceibo`, !/Ceibo (al|calcinado|como|Estero)/.test(portada) && !/Ceibo/.test(r.toast), r.toast);
    await shot(page, `partida-${conAjustes ? 'ajustes' : 'normal'}.png`);
    check(`partida vieja ${caso}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}
fs.writeFileSync(`${out}/resumen${PARTE ? '-' + PARTE : ''}.txt`, report.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
