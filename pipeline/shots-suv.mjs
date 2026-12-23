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
      inTraffic: g.traffic.vehicles.filter((v) => v !== c && v.t && v.t.model && /Ceibo/.test(v.t.model.name)).length };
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
    g.swingDoor(c, -1, 30); g.swingDoor(c, 1, 30);
    await H.sleep(1500);
    const url = H.sheet(c, [V[0], [3.2, -4.6, 1.6, 0.8, 34], [-1.0, -3.4, 1.5, 0.9, 50], [5.0, -3.0, 2.6, 0.7, 30]], 2, 720, 450, true);
    return url;
  }, VIEWS));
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
  if (hour > 18) save(`ceibo-${tag}.jpg`, await page.evaluate((V) => window.__H.sheet(window.__gye.ownCar, V.slice(0, 3), 3, 720, 450, false), VIEWS));
  // subir: la puerta del conductor se abre y se cierra
  await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    // al lado de la puerta del conductor
    p.pos.x = c.pos.x + Math.sin(c.heading) * 1.9; p.pos.z = c.pos.z - Math.cos(c.heading) * 1.9;
    window.__r = p.toggleCar();
  });
  let maxIn = 0, shotDone = false, lab = '';
  for (let i = 0; i < 50; i++) {
    const s = await page.evaluate(() => ({ a: window.__H.doorAngle(window.__gye.ownCar), in: window.__gye.player.vehicle === window.__gye.ownCar, t: document.querySelector('#toast').textContent }));
    if (/Ceibo Estero/.test(s.t)) lab = s.t;
    maxIn = Math.max(maxIn, Math.abs(s.a || 0));
    if (!shotDone && Math.abs(s.a || 0) > 0.6) { await shot(page, `${tag}-subiendo.png`); shotDone = true; }
    if (s.in && lab && Math.abs(s.a || 0) < 0.02 && i > 5) break;
    await page.waitForTimeout(150);
  }
  const inside = await page.evaluate(() => window.__gye.player.vehicle === window.__gye.ownCar);
  check(`${tag}: sube y la puerta se abre`, inside && maxIn > 0.5, `ángulo máximo ${maxIn.toFixed(2)}`);
  if (!lab) for (let i = 0; i < 20 && !lab; i++) { const t = await page.evaluate(() => document.querySelector('#toast').textContent); if (/Ceibo Estero/.test(t)) lab = t; else await page.waitForTimeout(150); }
  check(`${tag}: el aviso al subir dice Ceibo Estero`, /Ceibo Estero/.test(lab), lab.replace(/\s+/g, ' ').slice(0, 120));
  // manejar un poco
  if (size === 'pc') {
    await page.keyboard.down('KeyW'); await page.waitForTimeout(3500); await page.keyboard.up('KeyW');
  } else {
    await page.evaluate(async () => { const c = window.__gye.ownCar; const fx = Math.cos(c.heading), fz = Math.sin(c.heading); for (let i = 0; i < 30; i++) { c.vel.x = fx * 8; c.vel.z = fz * 8; await window.__H.sleep(100); } });
  }
  await shot(page, `${tag}-manejando.png`);
  const m = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, r = g.renderer.info;
    const fps = await H.fps(4000);
    return { triangles: r.render.triangles, calls: r.render.calls, carTris: H.tris(g.ownCar), level: H.level(g.ownCar), fps };
  });
  check(`${tag}: manejando sigue detallado`, m.level === 0, JSON.stringify(m));
  // frenar y bajar: la puerta se abre otra vez
  await page.evaluate(() => { const c = window.__gye.ownCar; c.vel.x = 0; c.vel.z = 0; });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const c = window.__gye.ownCar; c.vel.x = 0; c.vel.z = 0; window.__gye.player.toggleCar(); });
  let maxOut = 0;
  for (let i = 0; i < 30; i++) {
    const a = await page.evaluate(() => window.__H.doorAngle(window.__gye.ownCar));
    maxOut = Math.max(maxOut, Math.abs(a || 0));
    if (i === 6) await shot(page, `${tag}-bajando.png`);
    await page.waitForTimeout(150);
  }
  const outside = await page.evaluate(() => !window.__gye.player.vehicle);
  check(`${tag}: baja y la puerta se abre`, outside && maxOut > 0.5, `ángulo máximo ${maxOut.toFixed(2)}`);
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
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
    out.credits = (g.options.credits ? g.options.credits() : []).filter((c) => /ceibo/i.test(c.id)).map((c) => c.title);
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
