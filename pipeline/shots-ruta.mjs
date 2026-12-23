// Prueba en Chromium sin pantalla de la ruta al destino (computadora 1440×900 y teléfono 390×844):
// 1) se marca La Rotonda en el mapa (Enter en la computadora, un toque en el teléfono) desde Sauces 9: sale la
//    ruta por las calles en el mapa grande y la barra dice cuánto falta «por la calle»;
// 2) al cerrar el mapa, el minimapa la dibuja (morada) y dice lo que falta;
// 3) al avanzar por la ruta baja lo que falta sin calcularla otra vez; al desviarte se calcula de nuevo;
// 4) al subir al Deepal sale la ruta en carro;
// 5) un destino de trabajo se pinta de su color (verde donde se deja a la persona);
// 6) «Quitar» en el mapa la borra, y al llegar al destino se quita sola;
// 7) dibujar el minimapa con la ruta no cuesta casi nada más que sin ella.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-ruta.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const shot = async (page, path, opts = {}) => { try { await page.screenshot({ path, timeout: 90000, ...opts }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, arg, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const km = (m) => (m / 1000).toFixed(2) + ' km';

async function openMap(page, phone) {
  if (phone) await page.tap('#btn-map'); else await page.keyboard.press('KeyM');
  await waitFor(page, () => !document.getElementById('map').classList.contains('hidden'), null, 5000);
  await waitFor(page, () => !!(window.__gye.cityMap && window.__gye.cityMap.data), null, 60000);
}
async function closeMap(page, phone) {
  if (phone) await page.tap('#map-close'); else await page.keyboard.press('Escape');
  await waitFor(page, () => document.getElementById('map').classList.contains('hidden'), null, 5000);
}
async function centerOn(page, x, z, s = 0.4) {
  await page.evaluate(([x, z, s]) => { const m = window.__gye.cityMap; m.cx = x; m.cz = z; m.s = s; m.redraw(); }, [x, z, s]);
  await page.waitForTimeout(400);
}
// el estado de la ruta y lo que se ve en el minimapa
const state = (page) => page.evaluate(() => {
  const g = window.__gye, h = g.cityMap.hud, r = h.ruta, p = g.player;
  // pixeles del minimapa por color: morado (destino del mapa), verde (trabajo: dejar) y amarillo (trabajo: recoger)
  const mm = document.getElementById('minimap'), d = mm.getContext('2d').getImageData(0, 0, mm.width, mm.height).data;
  const near = (i, R, G, B) => Math.abs(d[i] - R) < 28 && Math.abs(d[i + 1] - G) < 28 && Math.abs(d[i + 2] - B) < 28;
  let purple = 0, green = 0, yellow = 0;
  for (let i = 0; i < d.length; i += 4) { if (near(i, 123, 44, 191)) purple++; else if (near(i, 31, 157, 85)) green++; else if (near(i, 224, 155, 0)) yellow++; }
  return {
    p: { x: p.pos.x, z: p.pos.z }, car: !!p.vehicle,
    dest: h.dest && { x: h.dest.x, z: h.dest.z, name: h.dest.name },
    net: !!r.net, failed: r.failed, has: !!r.r, mode: r.r && r.r.mode, len: r.r ? r.r.len : -1, left: r.left, off: r.off, calcs: r.calcs, ms: r.lastMs,
    pts: r.r ? r.r.pts.length / 2 : 0, gap: r.r ? r.r.endGap : -1,
    straight: h.dest ? Math.hypot(h.dest.x - p.pos.x, h.dest.z - p.pos.z) : -1,
    purple, green, yellow,
    bar: document.getElementById('map-dest').classList.contains('hidden') ? '' : document.getElementById('map-dest-text').textContent,
  };
});
// mueve al personaje (y su carro, si va en uno) a un punto, sin pasar por el viaje con pantalla de carga
const moveTo = (page, q) => page.evaluate((q) => {
  const p = window.__gye.player;
  if (p.vehicle) { p.vehicle.pos.x = q.x; p.vehicle.pos.z = q.z; if (p.vehicle.vel) { p.vehicle.vel.x = 0; p.vehicle.vel.z = 0; } p.vehicle.speed = 0; }
  p.pos.x = q.x; p.pos.z = q.z;
}, q);

async function run(size, viewport, phone) {
  const opts = phone ? { viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport };
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const W = viewport.width, H = viewport.height;

  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (phone) await page.tap('#play'); else await page.click('#play');
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), null, 8000);
  await page.waitForTimeout(2500);
  const goal = await page.evaluate(() => { const r = window.__gye.landmarks.pos.rotonda; return { x: r[0], z: r[1] }; });
  let st = await state(page);
  const from = st.p;
  check(size, 'al empezar no hay destino ni ruta, y la red de calles no se ha bajado', !st.dest && !st.has && !st.net);
  const base0 = st.purple;

  // ---------- 1) marcar La Rotonda en el mapa ----------
  await openMap(page, phone);
  await centerOn(page, goal.x, goal.z);
  if (phone) await page.touchscreen.tap(W / 2, H / 2); else await page.keyboard.press('Enter');
  const t0 = Date.now();
  const got = await waitFor(page, () => !!window.__gye.cityMap.hud.ruta.r, null, 90000);
  st = await state(page);
  check(size, 'al marcar el destino sale la ruta (con el juego en pausa por el mapa)', got && st.has, `${((Date.now() - t0) / 1000).toFixed(1)} s con la bajada de la red · cálculo ${st.ms.toFixed(1)} ms · ${st.pts} puntos`);
  check(size, 'la ruta va por las calles: más larga que la línea recta, sin vueltas absurdas, y llega al destino', st.len > st.straight * 1.02 && st.len < st.straight * 2.2 && st.gap < 120, `${km(st.len)} · recta ${km(st.straight)} · a ${st.gap.toFixed(0)} m del punto marcado`);
  check(size, 'a pie, la ruta es para caminar', st.mode === 'foot', st.mode);
  await page.waitForTimeout(500);
  st = await state(page);
  check(size, 'la barra del destino dice cuánto falta por la calle', /por la calle/.test(st.bar) && !/línea recta/.test(st.bar), `«${st.bar}»`);
  const fit = await page.evaluate(() => { const e = document.querySelector('#map-dest-text .md-dist'), r = e.getBoundingClientRect(), t = document.getElementById('map-dest-text').getBoundingClientRect(), b = document.getElementById('map-dest').getBoundingClientRect(); return { cut: e.scrollWidth > e.clientWidth + 1 || r.right > t.right + 1 || r.bottom > t.bottom + 1, in: b.left >= 0 && b.right <= innerWidth + 1, h: Math.round(b.height), w: Math.round(b.width) }; });
  check(size, 'cuánto falta se lee entero, con la barra dentro de la pantalla', !fit.cut && fit.in, `barra de ${fit.w}×${fit.h} px`);
  // toda la ruta en la pantalla
  const span = Math.max(Math.abs(goal.x - from.x) / (W * 0.7), Math.abs(goal.z - from.z) / (H * 0.6));
  await centerOn(page, (goal.x + from.x) / 2, (goal.z + from.z) / 2, 1 / span);
  await page.waitForTimeout(600);
  await shot(page, `${out}/${size}-1-mapa-ruta-entera.png`);
  await centerOn(page, goal.x, goal.z, 0.9);
  await page.waitForTimeout(600);
  await shot(page, `${out}/${size}-2-mapa-llegada.png`);
  await centerOn(page, from.x, from.z, 0.9);
  await page.waitForTimeout(600);
  await shot(page, `${out}/${size}-3-mapa-salida.png`);

  // ---------- 2) el minimapa ----------
  await closeMap(page, phone);
  await page.waitForTimeout(1500);
  // con la ruta y sin ella, el mismo cuadro del minimapa
  const mm = await page.evaluate(() => {
    const g = window.__gye, h = g.cityMap.hud, p = g.player, mmc = document.getElementById('minimap');
    const count = () => { const d = mmc.getContext('2d').getImageData(0, 0, mmc.width, mmc.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 123) < 28 && Math.abs(d[i + 1] - 44) < 28 && Math.abs(d[i + 2] - 191) < 28) n++; return n; };
    const time = (n) => { const a = performance.now(); for (let i = 0; i < n; i++) h.drawMinimap(p); return (performance.now() - a) / n; };
    h.drawMinimap(p); const withR = count(); const tWith = time(200);
    const keep = h.ruta.r; h.ruta.r = null;
    h.drawMinimap(p); const without = count(); const tWithout = time(200);
    h.ruta.r = keep; h.drawMinimap(p);
    return { withR, without, tWith, tWithout, css: mmc.getBoundingClientRect().width };
  });
  check(size, 'el minimapa dibuja la ruta (morada) además de la flecha del destino', mm.withR > mm.without + 60, `${mm.withR} pixeles morados con ruta · ${mm.without} sin ella · minimapa de ${mm.css.toFixed(0)} px`);
  check(size, 'dibujar el minimapa con la ruta casi no cuesta más', mm.tWith - mm.tWithout < 1.5, `${mm.tWith.toFixed(2)} ms con ruta · ${mm.tWithout.toFixed(2)} ms sin ella`);
  await shot(page, `${out}/${size}-4-juego-a-pie.png`);
  await shot(page, `${out}/${size}-4-minimapa-a-pie.png`, { clip: await page.evaluate(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });

  // ---------- 3) avanzar y desviarse ----------
  st = await state(page);
  const left0 = st.left, calcs0 = st.calcs;
  // de 60 en 60 m, esperando a que la ruta te alcance (con WebGL por software el juego va a pocos cuadros)
  const s0 = await page.evaluate(() => window.__gye.cityMap.hud.ruta.s);
  for (let k = 1; k <= 5; k++) {
    await moveTo(page, await page.evaluate((s) => {
      const r = window.__gye.cityMap.hud.ruta.r;
      let i = 1; while (i < r.cum.length - 1 && r.cum[i] < s) i++;
      const t = (s - r.cum[i - 1]) / Math.max(0.01, r.cum[i] - r.cum[i - 1]);
      return { x: r.pts[i * 2 - 2] + (r.pts[i * 2] - r.pts[i * 2 - 2]) * t, z: r.pts[i * 2 - 1] + (r.pts[i * 2 + 1] - r.pts[i * 2 - 1]) * t };
    }, s0 + 60 * k));
    await waitFor(page, (s) => window.__gye.cityMap.hud.ruta.s > s, s0 + 60 * k - 15, 60000);
  }
  st = await state(page);
  check(size, 'al avanzar 300 m por la ruta baja lo que falta, sin calcularla otra vez', st.calcs === calcs0 && Math.abs(left0 - st.left - 300) < 60, `${km(left0)} → ${km(st.left)} · ${st.calcs - calcs0} cálculos`);
  // 140 m fuera de la ruta
  const side = await page.evaluate(() => {
    const u = window.__gye.cityMap.hud.ruta, r = u.r, i = Math.min(u.i, r.cum.length - 2);
    const dx = r.pts[i * 2 + 2] - r.pts[i * 2], dz = r.pts[i * 2 + 3] - r.pts[i * 2 + 1], l = Math.hypot(dx, dz) || 1;
    return { x: u.ax - (dz / l) * 140, z: u.az + (dx / l) * 140 };
  });
  await moveTo(page, side);
  const re = await waitFor(page, (c) => window.__gye.cityMap.hud.ruta.calcs > c, calcs0, 180000);
  st = await state(page);
  check(size, 'al desviarte se calcula otra vez desde donde estás', re && st.has && st.off < 110, `${st.calcs - calcs0} cálculo · ${st.ms.toFixed(1)} ms · la ruta nueva empieza a ${st.off.toFixed(0)} m`);
  const calcs1 = st.calcs;
  await page.waitForTimeout(6000);
  st = await state(page);
  check(size, 'quieto, no se sigue calculando', st.calcs === calcs1, `${st.calcs - calcs1} cálculos en 6 s`);

  // ---------- 4) en el Deepal ----------
  const enter = await page.evaluate(async () => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    const fx = Math.cos(c.heading), fz = Math.sin(c.heading);
    p.pos.x = c.pos.x + fz * 2.2; p.pos.z = c.pos.z - fx * 2.2;
    p.toggleCar();
    // subir tiene animación; con WebGL por software (1-4 FPS) tarda hasta ~30 s reales
    for (let i = 0; i < 120 && p.vehicle !== c; i++) await new Promise((res) => setTimeout(res, 500));
    return p.vehicle === c;
  });
  const carRoute = await waitFor(page, () => { const r = window.__gye.cityMap.hud.ruta.r; return !!r && r.mode === 'car'; }, null, 120000);
  st = await state(page);
  check(size, 'al subir al Deepal sale la ruta en carro', enter && carRoute && st.car, `${km(st.len)} · cálculo ${st.ms.toFixed(1)} ms`);
  await page.waitForTimeout(1500);
  await shot(page, `${out}/${size}-5-juego-en-carro.png`);
  await shot(page, `${out}/${size}-5-minimapa-en-carro.png`, { clip: await page.evaluate(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });
  await openMap(page, phone);
  st = await state(page);
  const here = st.p;
  const span2 = Math.max(Math.abs(goal.x - here.x) / (W * 0.7), Math.abs(goal.z - here.z) / (H * 0.6));
  await centerOn(page, (goal.x + here.x) / 2, (goal.z + here.z) / 2, 1 / span2);
  await page.waitForTimeout(600);
  await shot(page, `${out}/${size}-6-mapa-ruta-en-carro.png`);

  // ---------- 6a) «Quitar» ----------
  if (phone) await page.tap('#map-dest-clear'); else await page.keyboard.press('Delete');
  await page.waitForTimeout(400);
  st = await state(page);
  check(size, '«Quitar» borra el destino y su ruta', !st.dest && !st.has && st.bar === '');
  await closeMap(page, phone);
  await page.waitForTimeout(1200);
  st = await state(page);
  check(size, 'sin destino, el minimapa queda sin línea', st.purple < base0 + 40, `${st.purple} pixeles morados`);

  // ---------- 5) destino de un trabajo: verde ----------
  const drop = await page.evaluate(() => {
    const g = window.__gye, h = g.cityMap.hud, p = g.player, r = g.landmarks.pos.rotonda;
    const k = 900 / Math.hypot(r[0] - p.pos.x, r[1] - p.pos.z);
    const d = { x: p.pos.x + (r[0] - p.pos.x) * k, z: p.pos.z + (r[1] - p.pos.z) * k, name: 'donde se baja la persona', job: true, look: 'drop' };
    h.setDest(d);
    return d;
  });
  // espera a que el minimapa se vuelva a pintar (se pinta con el juego andando)
  await waitFor(page, () => { const mm = document.getElementById('minimap'), d = mm.getContext('2d').getImageData(0, 0, mm.width, mm.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 31) < 28 && Math.abs(d[i + 1] - 157) < 28 && Math.abs(d[i + 2] - 85) < 28) n++; return n > 60; }, null, 60000);
  st = await state(page);
  check(size, 'un destino de trabajo tiene su ruta, pintada de verde', st.has && st.green > 60 && st.purple < base0 + 40, `${st.green} pixeles verdes · ${km(st.len)}`);
  await shot(page, `${out}/${size}-7-minimapa-trabajo.png`, { clip: await page.evaluate(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });
  await page.evaluate(() => window.__gye.cityMap.hud.setDest(null));

  // ---------- 6b) llegar ----------
  const close = await page.evaluate(() => {
    const g = window.__gye, h = g.cityMap.hud, u = h.ruta, p = g.player;
    // un punto de calle a unos 250 m: se saca de una ruta hacia La Rotonda
    const r = g.landmarks.pos.rotonda;
    h.setDest({ x: r[0], z: r[1], name: 'La Rotonda' });
    const R = u.r; let i = 1; while (i < R.cum.length - 1 && R.cum[i] < 250) i++;
    const d = { x: R.pts[i * 2], z: R.pts[i * 2 + 1], name: 'la esquina de prueba' };
    h.__toasts = []; const t = h.toast.bind(h); h.toast = (m, ...a) => { h.__toasts.push(String(m).replace(/<[^>]+>/g, ' ')); return t(m, ...a); };
    h.setDest(d);
    return { d, len: u.r ? u.r.len : -1 };
  });
  check(size, 'un destino cercano tiene una ruta corta', close.len > 150 && close.len < 450, `${close.len.toFixed(0)} m`);
  await moveTo(page, { x: close.d.x + 4, z: close.d.z + 4 });
  const arrived = await waitFor(page, () => !window.__gye.cityMap.hud.dest, null, 60000);
  await page.waitForTimeout(800);
  st = await state(page);
  const toasts = await page.evaluate(() => window.__gye.cityMap.hud.__toasts.join(' | '));
  check(size, 'al llegar avisa y quita el destino y la ruta', arrived && !st.has && /Llegaste a tu destino/.test(toasts), toasts.slice(0, 120));

  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 4).join(' | ').slice(0, 400));
  await ctx.close();
}

await run('pc', { width: 1440, height: 900 }, false);
await run('tel', { width: 390, height: 844 }, true);
await browser.close();
console.log(fails ? `\n${fails} FALLAS` : '\nTodo bien');
process.exit(fails ? 1 : 0);
