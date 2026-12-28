// Prueba en Chromium sin pantalla del carro del personaje, el Ceibo Estero (SUV eléctrico de diseño propio:
// pipeline/ceibo-estero.mjs). Revisa que al empezar esté al lado con su modelo detallado, que se vea detallado
// aunque la opción «Carros reales de cerca» esté apagada, que la puerta se abra al subir y al bajar, que los
// avisos digan su nombre y cuánto pesa en pantalla. Deja hojas del carro solo (de día y de noche, con las
// puertas abiertas) y capturas del juego a pie y manejando, en computadora y en teléfono.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-suv.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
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
  H.level = (v) => v.mesh.userData.body.userData.level ?? 1;
  H.waitLevel = async (v, lv, ms = 30000) => {
    const t0 = performance.now();
    while (H.level(v) !== lv && performance.now() - t0 < ms) await new Promise((r) => setTimeout(r, 100));
    return H.level(v) === lv;
  };
  H.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // esconde todo menos el carro (y las luces de la escena)
  H.alone = (v) => {
    const saved = [];
    let o = v.mesh;
    while (o.parent) { for (const c of o.parent.children) if (c !== o && !c.isLight) { saved.push([c, c.visible]); c.visible = false; } o = o.parent; }
    return () => { for (const [c, vis] of saved) c.visible = vis; };
  };
  H.shoot = (cx, v, view, col, row, tw, th) => {
    const [a, b, h, ly, fov] = view;
    const cam = g.camera.clone();
    cam.aspect = tw / th;
    cam.fov = fov; cam.updateProjectionMatrix();
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), sx = -fz, sz = fx;
    cam.position.set(v.pos.x + fx * a + sx * b, v.y + h, v.pos.z + fz * a + sz * b);
    cam.lookAt(v.pos.x, v.y + ly, v.pos.z);
    g.renderer.render(g.scene, cam);
    const src = g.renderer.domElement, sw = src.width, sh = src.height;
    const cw = Math.min(sw, sh * tw / th), ch = cw * th / tw;
    cx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, col * tw, row * th, tw, th);
  };
  // hoja con varias vistas del carro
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
  H.doorAngle = (v, side = -1) => { const dm = v.mesh.userData.body.userData.doors; return dm ? +dm[side].rotation.y.toFixed(2) : null; };
  H.tris = (v) => { let n = 0; v.mesh.traverse((o) => { if (o.isMesh && o.geometry) { const g2 = o.geometry; n += (g2.index ? g2.index.count : g2.attributes.position.count) / 3; } }); return Math.round(n); };
  window.__H = H;
};
// vistas: [adelante, al costado, altura de la cámara, altura a la que mira, campo]
const VIEWS = [[5.2, 3.6, 1.7, 0.75, 30], [0, 7.2, 1.2, 0.8, 30], [-5.2, 3.6, 1.8, 0.8, 30], [7.6, 0, 1.2, 0.75, 26], [-7.6, 0, 1.3, 0.8, 26], [-1.5, -5.5, 5.5, 0.6, 30]];

// ---------- 1) computadora, de día: al empezar, hojas del carro, puertas, subir, manejar, bajar ----------
{
  const { ctx, page, errors } = await open('pc', 'hora=11');
  await page.evaluate(HELPERS);
  const st = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, c = g.ownCar, p = g.player;
    const det = await H.waitLevel(c, 0, 60000);
    return { name: c.t.model.name, own: !!c.t.own, ev: c.t.ev, d: Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z), det, tris: H.tris(c), doors: !!c.mesh.userData.body.userData.doors, wheels: c.mesh.userData.body.children.length,
      inTraffic: g.traffic.vehicles.filter((v) => v !== c && v.t && v.t.model && /Ceibo Estero/.test(v.t.model.name)).length };
  });
  check('pc: el Ceibo Estero está al lado al empezar', st.name === 'Ceibo Estero' && st.own && st.ev && st.d < 9, JSON.stringify(st));
  check('pc: se ve con su modelo detallado', st.det && st.doors, `${st.tris} triángulos`);
  check('pc: no sale en el tráfico', st.inTraffic === 0);
  await page.waitForTimeout(1500);
  await shot(page, 'pc-dia-a-pie.png');
  save('ceibo-dia.jpg', await page.evaluate((V) => window.__H.sheet(window.__gye.ownCar, V, 3, 720, 450, true), VIEWS));
  // las dos puertas abiertas (hoja del carro solo)
  save('ceibo-puertas.jpg', await page.evaluate(async (V) => {
    const g = window.__gye, H = window.__H, c = g.ownCar;
    g.swingDoor(c, -1, 60); g.swingDoor(c, 1, 60);
    for (let i = 0; i < 300 && Math.abs(H.doorAngle(c, -1)) < 1.1; i++) await H.sleep(200);
    window.__open = [H.doorAngle(c, -1), H.doorAngle(c, 1)];
    const url = H.sheet(c, [V[0], [3.2, -4.6, 1.6, 0.8, 34], [-1.0, -3.4, 1.5, 0.9, 50], [5.0, -3.0, 2.6, 0.7, 30]], 2, 720, 450, true);
    return url;
  }, VIEWS));
  const opened = await page.evaluate(() => window.__open);
  check('pc: las dos puertas delanteras se abren del todo', Math.abs(opened[0]) > 1.1 && Math.abs(opened[1]) > 1.1, JSON.stringify(opened));
  // el juego con la vista baja y la puerta abierta, de frente al carro
  await page.evaluate(async () => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    p.pos.x = c.pos.x + Math.sin(c.heading) * 4.6 + Math.cos(c.heading) * 1.2; p.pos.z = c.pos.z - Math.cos(c.heading) * 4.6 + Math.sin(c.heading) * 1.2;
    p.heading = Math.atan2(c.pos.z - p.pos.z, c.pos.x - p.pos.x);
    g.setView(true);
  });
  await page.waitForTimeout(12000);
  await shot(page, 'pc-dia-puerta-abierta.png');
  await page.evaluate(() => window.__gye.setView(false));
  // con la opción «Carros reales de cerca» apagada sigue detallado
  const off = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H;
    g.options.set('carros3d', false);
    await H.sleep(2500);
    const lv = H.level(g.ownCar);
    g.options.set('carros3d', true);
    await H.sleep(1500);
    return lv;
  });
  check('pc: con «Carros reales de cerca» apagado el Ceibo sigue detallado', off === 0, `nivel ${off}`);
  // recargar para dejar las puertas como al empezar
  await ctx.close();
  check('pc (inicio): sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
}
for (const [size, hour] of [['pc', 11], ['pc', 20.5], ['tel', 11], ['tel', 20.5]]) {
  const tag = `${size}-${hour > 18 ? 'noche' : 'dia'}`;
  const { ctx, page, errors } = await open(size, `hora=${hour}`);
  await page.evaluate(HELPERS);
  const det = await page.evaluate(() => window.__H.waitLevel(window.__gye.ownCar, 0, 60000));
  check(`${tag}: modelo detallado`, det);
  await page.waitForTimeout(1500);
  await shot(page, `${tag}-a-pie.png`);
  // la vista baja, detrás del hombro (la prueba corre sin tarjeta gráfica: va a menos de un cuadro por segundo)
  await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    p.pos.x = c.pos.x + Math.sin(c.heading) * 4.6 - Math.cos(c.heading) * 1.0; p.pos.z = c.pos.z - Math.cos(c.heading) * 4.6 - Math.sin(c.heading) * 1.0;
    p.heading = Math.atan2(c.pos.z - p.pos.z, c.pos.x - p.pos.x);
    g.setView(true);
  });
  await page.waitForTimeout(12000);
  await shot(page, `${tag}-a-pie-vista-baja.png`);
  if (hour > 18) save(`ceibo-${tag}.jpg`, await page.evaluate((V) => window.__H.sheet(window.__gye.ownCar, V.slice(0, 3), 3, 720, 450, false), VIEWS));
  // subir: la puerta del conductor se abre y se cierra
  const go = await page.evaluate(async () => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    // al lado de la puerta del conductor
    p.pos.x = c.pos.x + Math.sin(c.heading) * 1.9; p.pos.z = c.pos.z - Math.cos(c.heading) * 1.9;
    const r = p.toggleCar(), mine = !!p.entering && p.entering.v === c;
    // primero se para junto a la puerta y después la abre
    let sw = null;
    for (let i = 0; i < 900 && !(sw && sw.until > performance.now()); i++) { await window.__H.sleep(50); sw = c.doorSwing && c.doorSwing[-1]; }
    return { r, mine, swing: !!sw && sw.until > performance.now() };
  });
  check(`${tag}: al subir se manda abrir la puerta del conductor`, go.r === 'ok' && go.mine && go.swing, JSON.stringify(go));
  let maxIn = 0, shotDone = false, lab = '', inside = false;
  for (let i = 0; i < 600 && !(inside && lab); i++) {
    const s = await page.evaluate(() => ({ a: window.__H.doorAngle(window.__gye.ownCar), in: window.__gye.player.vehicle === window.__gye.ownCar, t: document.querySelector('#toast').textContent }));
    if (/Ceibo Estero/.test(s.t)) lab = s.t;
    inside = s.in;
    maxIn = Math.max(maxIn, Math.abs(s.a || 0));
    if (!shotDone && Math.abs(s.a || 0) > 0.25) { await shot(page, `${tag}-subiendo.png`); shotDone = true; }
    await page.waitForTimeout(200);
  }
  check(`${tag}: sube al carro`, inside, `ángulo máximo visto de la puerta ${maxIn.toFixed(2)} (la prueba va muy lenta; la medida buena es la de «mini»)`);
  check(`${tag}: el aviso al subir dice Ceibo Estero`, /Ceibo Estero/.test(lab), lab.replace(/\s+/g, ' ').slice(0, 120));
  // manejar un poco
  await page.evaluate(async () => { const c = window.__gye.ownCar; for (let i = 0; i < 60; i++) { c.vel.x = Math.cos(c.heading) * 7; c.vel.z = Math.sin(c.heading) * 7; await window.__H.sleep(100); } });
  await shot(page, `${tag}-manejando.png`);
  // el zoom más cercano (tecla C)
  await page.keyboard.press('c');
  await page.waitForTimeout(5000);
  await page.keyboard.press('c');
  await page.waitForTimeout(8000);
  await page.evaluate(async () => { const c = window.__gye.ownCar; for (let i = 0; i < 60; i++) { c.vel.x = Math.cos(c.heading) * 7; c.vel.z = Math.sin(c.heading) * 7; await window.__H.sleep(100); } });
  await shot(page, `${tag}-manejando-zoom.png`);
  const m = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, r = g.renderer.info;
    const fps = await H.fps(4000);
    const withCar = { triangles: r.render.triangles, calls: r.render.calls };
    g.ownCar.mesh.visible = false;
    await H.fps(3000);
    const without = { triangles: r.render.triangles, calls: r.render.calls };
    g.ownCar.mesh.visible = true;
    return { withCar, without, carTris: H.tris(g.ownCar), level: H.level(g.ownCar), fps };
  });
  check(`${tag}: manejando sigue detallado`, m.level === 0, JSON.stringify(m));
  // frenar y bajar: la puerta se abre otra vez
  let outR = '';
  for (let i = 0; i < 100 && outR !== 'ok'; i++) {
    outR = await page.evaluate(() => { const g = window.__gye, c = g.ownCar; c.vel.x = 0; c.vel.z = 0; if (c.absSpeed > 1) return 'fast'; const r = g.player.toggleCar(); const sw = c.doorSwing; return r === 'ok' && sw && (sw[-1].until > performance.now() || sw[1].until > performance.now()) ? 'ok' : r + ' sin puerta'; });
    if (outR !== 'ok' && outR !== 'fast') break;
    if (outR !== 'ok') await page.waitForTimeout(300);
  }
  let maxOut = 0;
  for (let i = 0; i < 40; i++) {
    const a = await page.evaluate(() => Math.max(Math.abs(window.__H.doorAngle(window.__gye.ownCar, -1) || 0), Math.abs(window.__H.doorAngle(window.__gye.ownCar, 1) || 0)));
    maxOut = Math.max(maxOut, a);
    if (i === 8) await shot(page, `${tag}-bajando.png`);
    await page.waitForTimeout(200);
  }
  const outside = await page.evaluate(() => !window.__gye.player.vehicle);
  check(`${tag}: al bajar se manda abrir la puerta`, outR === 'ok' && outside, `${outR}, ángulo máximo visto ${maxOut.toFixed(2)}`);
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ---------- ventana chica: va a más cuadros por segundo, para ver moverse la puerta al subir y al bajar ----------
{
  const { ctx, page, errors } = await open('mini', 'hora=11');
  await page.evaluate(HELPERS);
  const r = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, c = g.ownCar, p = g.player;
    await H.waitLevel(c, 0, 60000);
    const fps = await H.fps(3000);
    // la puerta se abre durante un tiempo de reloj: si la prueba se traba un cuadro largo, se lo come. Por eso
    // hasta tres intentos; basta con ver uno completo de subida y uno de bajada
    let r1 = '', r2 = '', inside = false, maxIn = 0, maxOut = 0, closedIn = 9, closedOut = 9, tries = 0;
    for (; tries < 3 && !(maxIn > 0.5 && maxOut > 0.5); tries++) {
      p.pos.x = c.pos.x + Math.sin(c.heading) * 1.9; p.pos.z = c.pos.z - Math.cos(c.heading) * 1.9;
      await H.sleep(600);
      r1 = p.toggleCar();
      let mi = 0, mo = 0;
      for (let i = 0; i < 1500 && p.vehicle !== c; i++) { await H.sleep(20); mi = Math.max(mi, Math.abs(H.doorAngle(c, -1))); }
      for (let i = 0; i < 150; i++) { await H.sleep(20); mi = Math.max(mi, Math.abs(H.doorAngle(c, -1))); }
      inside = p.vehicle === c; closedIn = Math.abs(H.doorAngle(c, -1));
      c.vel.x = 0; c.vel.z = 0;
      r2 = p.toggleCar();
      for (let i = 0; i < 250; i++) { await H.sleep(20); mo = Math.max(mo, Math.abs(H.doorAngle(c, -1)), Math.abs(H.doorAngle(c, 1))); }
      closedOut = Math.max(Math.abs(H.doorAngle(c, -1)), Math.abs(H.doorAngle(c, 1)));
      maxIn = Math.max(maxIn, mi); maxOut = Math.max(maxOut, mo);
      for (let i = 0; i < 200 && p.busyT > 0; i++) await H.sleep(50);
      await H.sleep(1500);
    }
    return { fps, tries, r1, r2, inside, out: !p.vehicle, maxIn, maxOut, closedIn, closedOut };
  });
  check('mini: al subir la puerta del conductor se abre y se vuelve a cerrar', r.inside && r.maxIn > 0.5 && r.closedIn < 0.05, JSON.stringify(r));
  check('mini: al bajar la puerta se abre y se vuelve a cerrar', r.out && r.maxOut > 0.5 && r.closedOut < 0.05, `${r.fps} cuadros por segundo`);
  check('mini: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ---------- viaje con el mapa: el aviso nombra al Ceibo; panel de administración ----------
{
  const { ctx, page, errors } = await open('pc', 'en=seminario&hora=11');
  await page.evaluate(HELPERS);
  const info = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H;
    const a = g.admin, out = {};
    try {
      const items = a.catalog();
      const it = items.find((q) => q.type === 'propio');
      out.item = it ? { name: it.name, group: it.group, lock: it.lock } : null;
    } catch (e) { out.err = String(e); }
    out.credits = (g.options.credits ? g.options.credits() : []).filter((c) => /ceibo_estero/i.test(c.id)).map((c) => c.title);
    return out;
  });
  check('administración: el Ceibo Estero está en la lista', !!info.item && /Ceibo Estero/.test(info.item.name), JSON.stringify(info));
  check('créditos: el Ceibo figura como diseño propio', info.credits.length === 1, info.credits.join(' '));
  check('viaje/administración: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen.txt`, report.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
