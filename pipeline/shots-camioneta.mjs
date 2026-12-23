// Prueba en Chromium sin pantalla de la Ceibo Chongón, la camioneta grande de tres filas de diseño propio
// (pipeline/ceibo-chongon.mjs). Revisa que de cerca se vea con su modelo detallado, que se abran las cuatro
// puertas, el capó y la compuerta, que a pie E (o el botón grande) abra lo que quede a mano y Espacio suba al
// carro, que al arrancar se cierre todo, que figure en el panel de administración y en los créditos. Deja hojas
// del carro solo (de día y de noche, cerrado y abierto) y capturas del juego en computadora y en teléfono.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-camioneta.mjs capturas
// Con PARTE=dia|pc-noche|tel-dia|tel-noche|mini|manejo|admin corre solo esa parte (en Actions van a la vez).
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
  // la camioneta estacionada detrás del carro propio, en la misma calle
  H.place = (color, back = 9.5) => {
    const c = g.ownCar, T = g.traffic, fx = Math.cos(c.heading), fz = Math.sin(c.heading);
    for (const v of [...T.vehicles]) if (v !== c && Math.hypot(v.pos.x - c.pos.x, v.pos.z - c.pos.z) < 40) T.removeVehicle(v);
    const v = new c.constructor(T.world, 'm_ceibo_chongon', c.pos.x - fx * back, c.pos.z - fz * back, c.heading);
    T.addVehicle(v);
    if (color) g.repaintCar(v, color);
    window.__car = v;
    return v;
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
const CLOSED = [[6.4, 4.4, 1.9, 0.9, 30], [0, 9.4, 1.3, 0.95, 30], [-6.6, 4.4, 2.0, 0.95, 30], [9.6, 0, 1.3, 0.9, 26], [-9.6, 0, 1.4, 0.95, 26], [-1.5, -6.6, 7.2, 0.6, 30]];
// en la calle (con casas a la derecha y el carro propio adelante): de tres cuartos por los dos lados
const STREET = [[6.4, 4.4, 1.9, 0.9, 30], [-6.6, 4.4, 2.0, 0.95, 30], [6.4, -4.4, 1.9, 0.9, 30], [-6.6, -4.4, 2.0, 0.95, 30]];
const STREET_OPEN = [[6.6, 4.8, 2.3, 0.95, 32], [-6.8, 4.8, 2.4, 1.0, 32], [6.6, -4.8, 2.3, 0.95, 32], [-6.8, -4.8, 2.4, 1.0, 32]];
// la cámara del juego fija para las capturas con botones: [adelante, al costado, altura, altura a la que mira, campo]
const GAME = {
  pc: { front: [7.0, 4.8, 2.0, 0.9, 40], rear: [-7.2, 5.0, 2.4, 0.95, 40], rearL: [-7.2, -5.0, 2.4, 0.95, 40] },
  tel: { front: [8.6, -7.4, 2.6, 0.9, 70], rear: [-9.0, -7.6, 3.0, 0.95, 70], rearL: [-9.0, -7.6, 3.0, 0.95, 70] },
};
const OPEN = [[6.6, 4.8, 2.3, 0.95, 32], [-6.8, 4.8, 2.4, 1.0, 32], [0.2, -10.2, 1.6, 1.0, 32], [-0.9, 3.3, 1.5, 0.95, 62, -0.9], [5.4, 0.9, 2.5, 1.0, 40, 1.6], [-5.6, 0.5, 1.9, 0.95, 44, -1.4]];

// ---------- 1) computadora, de día: hojas del carro cerrado y abierto, y lo que abre E según dónde estés ----------
if (want('dia')) {
  const { ctx, page, errors } = await open('pc', 'hora=11');
  await page.evaluate(HELPERS);
  const st = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H;
    await H.waitLevel(g.ownCar, 0, 60000);
    const v = H.place('#1f3a68');
    const det = await H.waitLevel(v, 0, 60000);
    const m = H.leaves(v);
    return { name: v.t.model.name, id: v.t.model.id, L: v.t.L, det, tris: H.tris(v), leaves: m ? H.ALL.filter((k) => m[k]) : [], closed: H.openFrac(v) };
  });
  check('pc: la Ceibo Chongón se arma con su modelo detallado', st.name === 'Ceibo Chongón' && st.id === 'm_ceibo_chongon' && st.det, JSON.stringify(st));
  check('pc: trae las cuatro puertas, el capó y la compuerta', st.leaves.length === 6, st.leaves.join(' '));
  await page.waitForTimeout(1000);
  save('chongon-dia.jpg', await page.evaluate((V) => window.__H.sheet(window.__car, V, 3, 720, 450, true), CLOSED));
  const op = await page.evaluate(() => window.__H.openAll(window.__car));
  check('pc: las cuatro puertas, el capó y la compuerta se abren del todo', Object.values(op).length === 6 && Object.values(op).every((f) => f > 0.97), JSON.stringify(op));
  save('chongon-dia-abierta.jpg', await page.evaluate((V) => window.__H.sheet(window.__car, V, 3, 720, 450, true), OPEN));
  // otros colores, abierta y cerrada, para ver la pintura y el interior
  save('chongon-colores.jpg', await page.evaluate(async (V) => {
    const g = window.__gye, H = window.__H, v = window.__car;
    const c = document.createElement('canvas'), tw = 720, th = 450, cols = ['#f3f3f0', '#16181b', '#a51f24', '#b9bec3'];
    c.width = tw * 2; c.height = th * cols.length;
    const cx = c.getContext('2d');
    for (let r = 0; r < cols.length; r++) {
      g.repaintCar(v, cols[r]);
      await H.sleep(400);
      await H.openAll(v);
      const back = H.alone(v);
      H.shoot(cx, v, V[0], 0, r, tw, th); H.shoot(cx, v, V[1], 1, r, tw, th);
      back();
    }
    g.repaintCar(v, '#1f3a68');
    return c.toDataURL('image/jpeg', 0.9);
  }, OPEN));
  // la vista del juego, con todo abierto, desde atrás a la derecha
  await page.evaluate(async (V) => { const H = window.__H, v = window.__car; H.stand(v, -1.0, v.t.W / 2 + 0.7); await H.low(); H.lock(v, V); }, GAME.pc.rear);
  await page.waitForTimeout(6000);
  await shot(page, 'pc-dia-abierta.png');
  const cl = await page.evaluate(() => window.__H.closeAll(window.__car));
  check('pc: todo se vuelve a cerrar', Object.values(cl).every((f) => !(f > 0.01)), JSON.stringify(cl));
  await page.evaluate((V) => { const H = window.__H, v = window.__car; H.stand(v, 0.6, v.t.W / 2 + 0.7); H.lock(v, V); }, GAME.pc.front);
  await page.waitForTimeout(6000);
  await shot(page, 'pc-dia-cerrada.png');
  await page.evaluate(() => { window.__H.free(); window.__gye.setView(false); });
  // qué abre E según dónde está parado el jugador
  const zones = await page.evaluate(() => {
    const g = window.__gye, H = window.__H, v = window.__car, p = g.player, o = {};
    const L = v.t.L, W = v.t.W;
    for (const [k, lx, lz] of [['atras', -L / 2 - 0.7, 0], ['adelante', L / 2 + 0.7, 0], ['atrasDer', -1.0, W / 2 + 0.7], ['atrasIzq', -1.0, -W / 2 - 0.7], ['adelanteIzq', 0.6, -W / 2 - 0.7], ['adelanteDer', 0.6, W / 2 + 0.7]]) {
      H.stand(v, lx, lz);
      o[k] = p.panelNear(p.nearestCar()) || '-';
    }
    // en un carro del tráfico sin esas hojas, nada
    H.stand(g.ownCar, -g.ownCar.t.L / 2 - 0.7, 0);
    o.otroCarro = p.panelNear(p.nearestCar()) || '-';
    return o;
  });
  check('pc: detrás la compuerta, delante el capó, a los lados de atrás su puerta; junto a las de adelante, subir', zones.atras === 'gate' && zones.adelante === 'hood' && zones.atrasDer === 'rr' && zones.atrasIzq === 'rl' && zones.adelanteIzq === '-' && zones.adelanteDer === '-' && zones.otroCarro === '-', JSON.stringify(zones));
  // el aviso en pantalla cambia
  await page.evaluate(() => { const H = window.__H, v = window.__car; H.stand(v, -v.t.L / 2 - 0.7, 0); });
  await page.waitForTimeout(6000);
  const hint = await page.evaluate(() => document.getElementById('hint').textContent);
  check('pc: detrás de la camioneta el aviso dice que E abre la compuerta', /E para abrir la compuerta/.test(hint) && /Espacio para subir/.test(hint), hint);
  await page.evaluate(async (V) => { const H = window.__H; await H.low(); H.lock(window.__car, V); }, GAME.pc.rearL);
  await page.waitForTimeout(6000);
  await shot(page, 'pc-dia-aviso-compuerta.png');
  // en el tráfico: la calle la sortea entre los detallados
  check('pc: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ---------- 2) de día y de noche, en computadora y en teléfono: la vista del juego cerrada y abierta ----------
for (const [size, hour, color] of [['pc', 20.5, '#b9bec3'], ['tel', 11, '#f3f3f0'], ['tel', 20.5, '#a51f24']]) {
  const tag = `${size}-${hour > 18 ? 'noche' : 'dia'}`;
  if (!want(tag)) continue;
  const { ctx, page, errors } = await open(size, `hora=${hour}`);
  await page.evaluate(HELPERS);
  const det = await page.evaluate(async ([color, G]) => {
    const g = window.__gye, H = window.__H;
    await H.waitLevel(g.ownCar, 0, 60000);
    const v = H.place(color);
    const ok = await H.waitLevel(v, 0, 60000);
    H.stand(v, 0.6, -v.t.W / 2 - 0.7); // junto a la puerta del conductor
    await H.low();
    H.lock(v, G.front);
    return ok;
  }, [color, GAME[size]]);
  check(`${tag}: modelo detallado`, det);
  await page.waitForTimeout(8000);
  await shot(page, `${tag}-cerrada.png`);
  save(`chongon-${tag}.jpg`, await page.evaluate((V) => window.__H.sheet(window.__car, V, 2, 720, 450, false), STREET));
  // el jugador detrás: el botón grande (o E) abre la compuerta
  const tap = await page.evaluate(async (V) => {
    const g = window.__gye, H = window.__H, v = window.__car, p = g.player;
    H.stand(v, -v.t.L / 2 - 0.7, 0);
    H.lock(v, V);
    for (let i = 0; i < 100 && p.nearPanel !== 'gate'; i++) await H.sleep(200);
    const o = { near: p.nearPanel, btn: document.getElementById('btn-enter').textContent, hint: document.getElementById('hint').textContent };
    o.r = p.toggleCar();
    for (let i = 0; i < 600 && !(H.openFrac(v).gate > 0.97); i++) await H.sleep(150); // sin tarjeta gráfica va a menos de un cuadro por segundo
    o.gate = H.openFrac(v).gate; o.inCar = !!p.vehicle || !!p.entering;
    for (let i = 0; i < 50 && !p.nearPanelOpen; i++) await H.sleep(200);
    o.btn2 = document.getElementById('btn-enter').textContent;
    // el aviso del teléfono tiene que caber sin tapar los botones redondos de la derecha
    const hr = document.getElementById('hint').getBoundingClientRect();
    o.hint2 = document.getElementById('hint').textContent; o.hintRight = Math.round(hr.right); o.wide = innerWidth;
    return o;
  }, GAME[size].rearL);
  check(`${tag}: detrás de la camioneta, el botón abre la compuerta y no sube al carro`, tap.near === 'gate' && tap.r === 'open' && tap.gate > 0.97 && !tap.inCar, JSON.stringify(tap));
  if (size === 'tel') check(`${tag}: el botón grande dice Abrir y después Cerrar`, tap.btn === 'Abrir' && tap.btn2 === 'Cerrar', `${tap.btn} → ${tap.btn2} · ${tap.hint}`);
  await page.waitForTimeout(6000);
  await shot(page, `${tag}-compuerta.png`);
  if (size === 'tel') {
    // el aviso más largo (la puerta de atrás, abierta) cabe a la izquierda de los botones redondos
    const hint = await page.evaluate(async () => {
      const g = window.__gye, H = window.__H, v = window.__car, p = g.player;
      H.stand(v, -1.0, -v.t.W / 2 - 0.7);
      for (let i = 0; i < 100 && p.nearPanel !== 'rl'; i++) await H.sleep(200);
      p.toggleCar();
      for (let i = 0; i < 100 && !p.nearPanelOpen; i++) await H.sleep(200);
      await H.sleep(1500);
      const el = document.getElementById('hint'), r = el.getBoundingClientRect();
      const btns = [...document.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((b) => b.width > 0 && b.left > innerWidth / 2 && b.bottom > r.top && b.top < r.bottom);
      return { text: el.textContent, right: Math.round(r.right), wide: innerWidth, firstBtn: btns.length ? Math.round(Math.min(...btns.map((b) => b.left))) : null };
    });
    check(`${tag}: el aviso de la puerta de atrás cabe en la pantalla sin tapar botones`, /Toca «Cerrar»: puerta de atrás/.test(hint.text) && hint.right <= hint.wide - 8 && (hint.firstBtn == null || hint.right <= hint.firstBtn), JSON.stringify(hint));
    await page.waitForTimeout(4000);
    await shot(page, `${tag}-puerta-atras.png`);
  }
  // todo abierto, desde adelante a la derecha y desde atrás a la izquierda
  const op = await page.evaluate(async (V) => { const H = window.__H, v = window.__car; const f = await H.openAll(v); H.stand(v, -v.t.L / 2 - 0.7, 0); H.lock(v, V); return f; }, GAME[size].rear);
  check(`${tag}: todo abierto`, Object.values(op).every((f) => f > 0.97), JSON.stringify(op));
  await page.waitForTimeout(6000);
  await shot(page, `${tag}-abierta.png`);
  save(`chongon-${tag}-abierta.jpg`, await page.evaluate((V) => window.__H.sheet(window.__car, V, 2, 720, 450, false), STREET_OPEN));
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ---------- 3) ventana chica (va a más cuadros por segundo): abrir y cerrar a mano, subir, manejar y que se cierre sola ----------
if (want('mini')) {
  const { ctx, page, errors } = await open('mini', 'hora=11');
  await page.evaluate(HELPERS);
  const r = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, p = g.player, o = {};
    await H.waitLevel(g.ownCar, 0, 60000);
    const v = H.place('#1f3a68');
    await H.waitLevel(v, 0, 60000);
    o.fps = await H.fps(3000);
    const L = v.t.L, W = v.t.W;
    const wait = async (k, want) => { for (let i = 0; i < 400; i++) { const f = H.openFrac(v)[k] || 0; if (want ? f > 0.97 : f < 0.01) return f; await H.sleep(50); } return H.openFrac(v)[k]; };
    // cada hoja: E la abre, se queda abierta, E la cierra
    o.each = {};
    for (const [k, lx, lz] of [['gate', -L / 2 - 0.7, 0], ['hood', L / 2 + 0.7, 0], ['rr', -1.0, W / 2 + 0.7], ['rl', -1.0, -W / 2 - 0.7]]) {
      H.stand(v, lx, lz);
      const r1 = p.toggleCar(), a = await wait(k, true);
      await H.sleep(1500);
      const stay = H.openFrac(v)[k];
      const r2 = p.toggleCar(), b = await wait(k, false);
      o.each[k] = { r1, a, stay, r2, b, on: !!p.vehicle || !!p.entering };
    }
    // con la compuerta y una puerta de atrás abiertas, Espacio sube al carro (no cierra nada) y al arrancar se cierran solas
    H.stand(v, -L / 2 - 0.7, 0); p.toggleCar(); await wait('gate', true);
    H.stand(v, -1.0, -W / 2 - 0.7); p.toggleCar(); await wait('rl', true);
    o.before = H.openFrac(v);
    for (let i = 0; i < 200 && p.near !== v; i++) await H.sleep(50); // para que player.near se ponga al día
    o.space = p.spaceAction();
    for (let i = 0; i < 1500 && p.vehicle !== v; i++) await H.sleep(20);
    o.inside = p.vehicle === v;
    o.stillOpen = H.openFrac(v);
    o.label = document.querySelector('#toast').textContent.replace(/\s+/g, ' ').slice(0, 90);
    for (let i = 0; i < 80; i++) { v.vel.x = Math.cos(v.heading) * 6; v.vel.z = Math.sin(v.heading) * 6; await H.sleep(50); }
    o.speed = +v.absSpeed.toFixed(1);
    await wait('gate', false); await wait('rl', false);
    o.after = H.openFrac(v);
    o.level = H.level(v);
    return o;
  });
  const e = r.each || {};
  check('mini: E abre y cierra la compuerta, el capó y cada puerta de atrás, y se quedan abiertos mientras tanto',
    ['gate', 'hood', 'rr', 'rl'].every((k) => e[k] && e[k].r1 === 'open' && e[k].a > 0.97 && e[k].stay > 0.97 && e[k].r2 === 'close' && e[k].b < 0.01 && !e[k].on), JSON.stringify(e));
  check('mini: Espacio sube al carro aunque estés junto a la puerta de atrás', r.space === 'ok' && r.inside, `${r.space} · ${r.label}`);
  check('mini: el aviso al subir dice Ceibo Chongón', /Ceibo Chong[oó]n/.test(r.label || ''), r.label);
  check('mini: al arrancar, lo que quedó abierto se cierra solo', r.before.gate > 0.97 && r.before.rl > 0.97 && r.after.gate < 0.01 && r.after.rl < 0.01, `antes ${JSON.stringify(r.before)} · manejando a ${r.speed} m/s ${JSON.stringify(r.after)} · ${r.fps} cuadros por segundo`);
  check('mini: manejándola sigue detallada', r.level === 0, `nivel ${r.level}`);
  check('mini: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ---------- 4) manejando, en computadora y teléfono ----------
for (const size of ['pc', 'tel']) {
  if (!want('manejo')) break;
  const { ctx, page, errors } = await open(size, 'hora=11');
  await page.evaluate(HELPERS);
  const ok = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, p = g.player;
    await H.waitLevel(g.ownCar, 0, 60000);
    const v = H.place('#16181b', -12); // adelante del carro propio, con la calle libre
    await H.waitLevel(v, 0, 60000);
    H.stand(v, 0.6, -v.t.W / 2 - 0.7);
    const r = p.toggleCar();
    for (let i = 0; i < 3000 && p.vehicle !== v; i++) await H.sleep(20);
    for (let i = 0; i < 40; i++) { v.vel.x = Math.cos(v.heading) * 7; v.vel.z = Math.sin(v.heading) * 7; await H.sleep(100); }
    return { r, inside: p.vehicle === v, level: H.level(v) };
  });
  check(`${size}: se sube por la puerta del conductor y se maneja`, ok.r === 'ok' && ok.inside && ok.level === 0, JSON.stringify(ok));
  await shot(page, `${size}-dia-manejando.png`);
  await page.keyboard.press('c');
  await page.waitForTimeout(5000);
  await page.keyboard.press('c');
  await page.waitForTimeout(8000);
  await page.evaluate(async () => { const v = window.__car; for (let i = 0; i < 40; i++) { v.vel.x = Math.cos(v.heading) * 7; v.vel.z = Math.sin(v.heading) * 7; await window.__H.sleep(100); } });
  await shot(page, `${size}-dia-manejando-zoom.png`);
  check(`${size} (manejando): sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ---------- 5) el panel de administración y los créditos ----------
for (const size of ['pc', 'tel']) {
  if (!want('admin')) break;
  const { ctx, page, errors } = await open(size, 'en=seminario&hora=11');
  await page.evaluate(HELPERS);
  const info = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, a = g.admin, o = {};
    try {
      a.open('car');
      await H.sleep(800);
      const it = a.catalog().find((q) => q.id === 'car:m_ceibo_chongon');
      o.item = it ? { name: it.name, group: it.group, sub: it.sub, toggle: it.toggle } : null;
      if (it) {
        a.show(it); a.paintList(true);
        for (let i = 0; i < 300 && !a.hasDoors; i++) await H.sleep(200);
        o.doors = a.hasDoors;
        o.btn = [...document.querySelectorAll('#admin [data-tool]')].map((b) => b.textContent).join(' | ');
      }
    } catch (e) { o.err = String(e); }
    o.credits = (g.options.credits ? g.options.credits() : []).filter((c) => /ceibo_chongon/.test(c.id)).map((c) => c.title);
    return o;
  });
  check(`${size} administración: la Ceibo Chongón está entre los carros de la calle, y se puede apagar`, !!info.item && info.item.name === 'Ceibo Chongón' && /Tráfico/.test(info.item.group) && !!info.item.toggle && !info.err, JSON.stringify(info));
  check(`${size} administración: el visor ofrece «Abrir todo»`, info.doors === 'todo' && /Abrir todo/.test(info.btn || ''), info.btn);
  await page.waitForTimeout(6000);
  await shot(page, `${size}-admin-cerrada.png`);
  const sel = '#admin [data-tool="open"]';
  if (await page.$(sel)) { if (size === 'tel') await page.tap(sel); else await page.click(sel); }
  await page.waitForTimeout(15000);
  const opened = await page.evaluate(() => window.__gye.admin.view.open === true && /Cerrar/.test(document.querySelector('#admin [data-tool="open"]')?.textContent || ''));
  check(`${size} administración: el botón abre puertas, capó y compuerta`, opened);
  await shot(page, `${size}-admin-abierta.png`);
  check(`${size} créditos: figura como diseño propio`, info.credits.length === 1 && /diseño propio/.test(info.credits[0]), info.credits.join(' '));
  check(`${size} administración: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen${PARTE ? '-' + PARTE : ''}.txt`, report.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
