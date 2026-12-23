// Prueba en Chromium sin pantalla de «Ir ahí» en el mapa (computadora 1440×900 y teléfono 390×844):
// 1) se marca un destino lejano (La Rotonda del Malecón, desde Sauces 9) y se viaja: con el teclado
//    (Enter y T) en la computadora y con toques en el teléfono;
// 2) el personaje queda a pie en el punto marcado (o el lugar libre más cercano al que se llega caminando),
//    con su Deepal estacionado en la calle más cercana, y la partida guarda el nuevo lugar;
//    también al centro del Estadio Modelo (pc) y a un punto en el río (teléfono): llega a tierra firme;
// 3) con la policía buscándote no se puede: el mapa sigue abierto y lo explica;
// 4) manejando el Deepal, llegas adentro de él (en la computadora, con el ratón);
// 5) al recargar, «Continuar» te deja en el nuevo lugar con el carro al lado;
// 6) cada traslado muestra una de las cuatro imágenes de carga, entera, y nunca la misma dos veces seguidas.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-viaje.mjs capturas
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
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, arg, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
// la imagen de carga que se ve durante el traslado (espera a que esté bajada, hasta 4 s)
async function carga(page) {
  await waitFor(page, () => { const i = document.querySelector('#travel.carga .ride-img'); return !!i && i.complete && i.naturalWidth > 0; }, null, 4000);
  return page.evaluate(() => {
    const el = document.getElementById('travel'), i = el.querySelector('.ride-img');
    if (!el.classList.contains('carga') || !i) return { on: false };
    const r = { width: i.offsetWidth, height: i.offsetHeight }, nw = i.naturalWidth, nh = i.naturalHeight; // sin el acercamiento animado
    // tamaño de la imagen dibujada con object-fit: contain
    const k = nw ? Math.min(r.width / nw, r.height / nh) : 0;
    return { on: !el.classList.contains('hidden'), src: (i.getAttribute('src') || '').replace(/^.*\//, ''), loaded: i.complete && nw > 0,
      shown: { w: Math.round(nw * k), h: Math.round(nh * k) }, vw: innerWidth, vh: innerHeight };
  });
}
const seen = [];
function checkCarga(size, c) {
  const n = (c.src || '').match(/^carga-([1-4])\.(webp|jpg)$/);
  check(size, 'la pantalla de carga muestra una de las cuatro imágenes, bajada y entera', c.on && !!n && c.loaded && c.shown.w <= c.vw + 1 && c.shown.h <= c.vh + 1 && (c.shown.w >= c.vw - 2 || c.shown.h >= c.vh - 2),
    c.on ? `${c.src} ${c.shown.w}×${c.shown.h} en ${c.vw}×${c.vh}` : 'no se ve');
  if (seen.length) check(size, 'no repite la imagen del traslado anterior', c.src && c.src.replace(/\..*$/, '') !== seen[seen.length - 1], `${seen[seen.length - 1]} → ${c.src}`);
  seen.push((c.src || '').replace(/\..*$/, ''));
}
const mapOpen = (page) => page.evaluate(() => !document.getElementById('map').classList.contains('hidden'));

async function openMap(page, phone) {
  if (phone) await page.tap('#btn-map'); else await page.keyboard.press('KeyM');
  await waitFor(page, () => !document.getElementById('map').classList.contains('hidden'), null, 5000);
  await waitFor(page, () => !!(window.__gye.cityMap && window.__gye.cityMap.data), null, 60000);
  // guarda los avisos que salen (un mensaje del teléfono puede tapar el de la llegada antes de leerlo)
  await page.evaluate(() => {
    const h = window.__gye.cityMap.hud;
    if (!h.__toasts) { h.__toasts = []; const t = h.toast.bind(h); h.toast = (m, ...r) => { h.__toasts.push(String(m).replace(/<[^>]+>/g, ' ')); return t(m, ...r); }; }
  });
}
// centra el mapa en (x, z) con un acercamiento de barrio
async function centerOn(page, x, z) {
  await page.evaluate(([x, z]) => { const m = window.__gye.cityMap; m.cx = x; m.cz = z; m.s = 0.4; m.redraw(); }, [x, z]);
  await page.waitForTimeout(400);
}
async function waitTrip(page, from, ms = 180000) {
  const t0 = Date.now();
  await page.waitForTimeout(300);
  const ok = await waitFor(page, (f) => {
    const g = window.__gye, p = g.player;
    return document.getElementById('travel').classList.contains('hidden') && document.getElementById('map').classList.contains('hidden') && Math.hypot(p.pos.x - f.x, p.pos.z - f.z) > 50;
  }, from, ms);
  return { ok, secs: (Date.now() - t0) / 1000 };
}
const state = (page) => page.evaluate(() => {
  const g = window.__gye, p = g.player, c = g.ownCar;
  const raw = JSON.parse(localStorage.getItem('estado-de-excepcion.partida') || 'null');
  return {
    p: { x: p.pos.x, z: p.pos.z }, inOwn: p.vehicle === c, onFoot: !p.vehicle,
    car: c && { x: c.pos.x, z: c.pos.z, lift: c.lift || 0, blocked: g.world.blocked(c.pos.x, c.pos.z) },
    pBlocked: g.world.blocked(p.pos.x, p.pos.z),
    d: c ? Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) : -1,
    toast: (document.querySelector('#toast') || document.body).textContent.slice(0, 200) + ' ' + ((g.cityMap && g.cityMap.hud && g.cityMap.hud.__toasts) || []).slice(-3).join(' '),
    street: (document.getElementById('street') || {}).textContent || '',
    saved: raw && raw.player && { x: raw.player.x, z: raw.player.z, car: raw.car && { x: raw.car.x, z: raw.car.z } },
  };
});

async function run(size, viewport, phone) {
  seen.length = 0; // cada contexto empieza sin partida guardada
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
  check(size, 'empieza en Sauces 9 con el Deepal al lado', st.d >= 0 && st.d < 9, `a ${(Math.hypot(goal.x - from.x, goal.z - from.z) / 1000).toFixed(1)} km de La Rotonda`);

  // ---------- 1) marcar La Rotonda y viajar ----------
  await openMap(page, phone);
  await centerOn(page, goal.x, goal.z);
  if (phone) await page.touchscreen.tap(W / 2, H / 2);
  else await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const bar = await page.evaluate(() => ({ text: document.getElementById('map-dest-text').textContent, go: !document.getElementById('map-go').classList.contains('hidden') }));
  check(size, 'el destino aparece con el botón «Ir ahí»', bar.go && /Destino/.test(bar.text), `«${bar.text}»`);
  await shot(page, `${out}/${size}-1-destino-marcado.png`);
  if (phone) await page.tap('#map-go'); else await page.keyboard.press('KeyT');
  await page.waitForTimeout(150);
  checkCarga(size, await carga(page)); // antes de la captura: con WebGL por software la captura tarda más que el viaje
  await shot(page, `${out}/${size}-2-viajando.png`);
  const hour0 = await page.evaluate(() => window.__gye.daynight.hour);
  const t1 = await waitTrip(page, from);
  check(size, 'el viaje terminó', t1.ok, `${t1.secs.toFixed(0)} s`);
  if (!phone) { const h = await page.evaluate(() => window.__gye.daynight.hour); check(size, 'la T del mapa no adelantó la hora', h - hour0 < 0.5, `${hour0.toFixed(2)} → ${h.toFixed(2)}`); }
  await page.waitForTimeout(3000);
  st = await state(page);
  const dGoal = Math.hypot(st.p.x - goal.x, st.p.z - goal.z);
  check(size, 'llegó al punto marcado, en La Rotonda', dGoal < 60, `a ${dGoal.toFixed(0)} m`);
  check(size, 'a pie, en un lugar libre', st.onFoot && !st.pBlocked);
  check(size, 'el Deepal quedó estacionado en una calle cercana, a nivel de la calle', st.d > 1 && st.d < 400 && !st.car.blocked && Math.abs(st.car.lift) < 0.5, `a ${st.d.toFixed(1)} m`);
  check(size, 'el aviso dice dónde quedó el Deepal', /Deepal (está estacionado al lado|está al lado|quedó estacionado en la calle más cercana)/.test(st.toast), st.toast.slice(0, 160));
  check(size, 'la partida guardó el nuevo lugar y el carro', !!st.saved && Math.hypot(st.saved.x - st.p.x, st.saved.z - st.p.z) < 8 && !!st.saved.car && Math.hypot(st.saved.car.x - st.car.x, st.saved.car.z - st.car.z) < 1,
    st.saved ? `guardado a ${Math.hypot(st.saved.x - st.p.x, st.saved.z - st.p.z).toFixed(1)} m` : 'nada');
  await shot(page, `${out}/${size}-3-llegada.png`);

  // ---------- 1b) cualquier punto: el centro del Estadio Modelo (pc) o un punto en el río (teléfono) ----------
  const target = phone
    ? await page.evaluate(() => {
      const g = window.__gye, r = g.landmarks.pos.morisca; // la Torre Morisca, en el Malecón, junto al río Guayas
      if (!r) return null;
      for (let d = 60; d <= 800; d += 20) for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, x = r[0] + Math.cos(a) * d, z = r[1] + Math.sin(a) * d;
        if (g.world.inWater(x, z) && g.world.inWater(x + 15, z) && g.world.inWater(x - 15, z)) return { x, z, what: 'un punto en el río' };
      }
      return null;
    })
    : await page.evaluate(() => { const r = window.__gye.landmarks.pos.estadio; return r && { x: r[0], z: r[1], what: 'el centro del Estadio Modelo' }; });
  check(size, 'hay un punto difícil para probar', !!target, target ? target.what : '');
  if (target) {
    const from2 = (await state(page)).p;
    await openMap(page, phone);
    await centerOn(page, target.x, target.z);
    if (phone) { await page.touchscreen.tap(W / 2, H / 2); await page.waitForTimeout(300); await page.tap('#map-go'); }
    else { await page.keyboard.press('Enter'); await page.waitForTimeout(300); await page.keyboard.press('KeyT'); }
    checkCarga(size, await carga(page));
    const tb = await waitTrip(page, from2);
    await page.waitForTimeout(2500);
    const sb = await state(page);
    const dT = Math.hypot(sb.p.x - target.x, sb.p.z - target.z);
    const wet = await page.evaluate(() => { const p = window.__gye.player; return window.__gye.world.inWater(p.pos.x, p.pos.z); });
    check(size, `a ${target.what}: llega a pie, en tierra firme y libre`, tb.ok && sb.onFoot && !sb.pBlocked && !wet && dT < 260, `a ${dT.toFixed(0)} m del punto, ${tb.secs.toFixed(0)} s`);
    check(size, `a ${target.what}: el aviso dice dónde quedó el Deepal`, /Deepal/.test(sb.toast), sb.toast.slice(0, 160));
    await shot(page, `${out}/${size}-3b-punto-dificil.png`);
    st = sb;
  }

  // ---------- 2) con la policía buscándote ----------
  await page.evaluate(() => { const po = window.__gye.police; po.level = 2; po.seen = true; });
  await openMap(page, phone);
  const far = await page.evaluate(() => { const r = window.__gye.landmarks.pos.seminario; return { x: r[0], z: r[1] }; });
  await centerOn(page, far.x, far.z);
  if (phone) { await page.touchscreen.tap(W / 2, H / 2); await page.waitForTimeout(300); await page.tap('#map-go'); }
  else { await page.keyboard.press('Enter'); await page.waitForTimeout(300); await page.keyboard.press('KeyT'); }
  await page.waitForTimeout(500);
  const blocked = await page.evaluate(() => ({ open: !document.getElementById('map').classList.contains('hidden'), msg: document.getElementById('map-msg').classList.contains('hidden') ? '' : document.getElementById('map-msg').textContent }));
  const still = await state(page);
  check(size, 'con alerta policial no se traslada y lo explica', blocked.open && /policía/.test(blocked.msg) && Math.hypot(still.p.x - st.p.x, still.p.z - st.p.z) < 5, `«${blocked.msg}»`);
  await shot(page, `${out}/${size}-4-con-policia.png`);
  // de turno de trabajo tampoco
  await page.evaluate(() => { const po = window.__gye.police; po.level = 0; po.seen = false; window.__gye.jobs.shift = 'taxi'; });
  if (phone) await page.tap('#map-go'); else await page.keyboard.press('KeyT');
  await page.waitForTimeout(500);
  const busy = await page.evaluate(() => ({ open: !document.getElementById('map').classList.contains('hidden'), msg: document.getElementById('map-msg').textContent }));
  check(size, 'de turno de trabajo no se traslada y lo explica', busy.open && /turno/.test(busy.msg), `«${busy.msg}»`);
  await page.evaluate(() => { window.__gye.jobs.shift = null; });
  if (phone) await page.tap('#map-close'); else await page.keyboard.press('Escape');
  await page.evaluate(() => { const po = window.__gye.police; po.level = 0; po.seen = false; po.hidden = 0; });
  await page.waitForTimeout(500);

  // ---------- 3) manejando el Deepal ----------
  const enter = await page.evaluate(async () => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    const fx = Math.cos(c.heading), fz = Math.sin(c.heading);
    p.pos.x = c.pos.x + fz * 2.2; p.pos.z = c.pos.z - fx * 2.2;
    const r = p.toggleCar();
    // subir tiene animación; con WebGL por software (1-4 FPS) tarda hasta ~30 s reales
    for (let i = 0; i < 120 && p.vehicle !== c; i++) await new Promise((res) => setTimeout(res, 500));
    return { r, inOwn: p.vehicle === c };
  });
  st = await state(page);
  await openMap(page, phone);
  await centerOn(page, far.x, far.z);
  if (phone) { await page.touchscreen.tap(W / 2, H / 2); await page.waitForTimeout(300); await page.tap('#map-go'); }
  else { await page.mouse.click(W / 2, H / 2); await page.waitForTimeout(300); await page.click('#map-go'); }
  checkCarga(size, await carga(page));
  await shot(page, `${out}/${size}-4b-imagen-de-carga.png`);
  const t2 = await waitTrip(page, st.p);
  await page.waitForTimeout(3000);
  const st2 = await state(page);
  const dFar = Math.hypot(st2.p.x - far.x, st2.p.z - far.z);
  check(size, 'manejando el Deepal: llega adentro de él', enter.inOwn && t2.ok && st2.inOwn && dFar < 400 && Math.abs(st2.car.lift) < 0.5, `a ${dFar.toFixed(0)} m del Parque Seminario, ${t2.secs.toFixed(0)} s`);
  await shot(page, `${out}/${size}-5-llegada-en-el-carro.png`);

  // ---------- 4) bajarse y recargar: la partida sigue ahí ----------
  await page.evaluate(() => { const p = window.__gye.player; p.toggleCar(); window.__gye.saveGame.write(); });
  const here = (await state(page)).p;
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (phone) await page.tap('#play'); else await page.click('#play');
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), null, 8000);
  await page.waitForTimeout(2500);
  const st3 = await state(page);
  const dHere = Math.hypot(st3.p.x - here.x, st3.p.z - here.z);
  check(size, 'al volver: en el nuevo lugar con el Deepal al lado', dHere < 8 && st3.d >= 0 && st3.d < 12, `personaje a ${dHere.toFixed(1)} m, carro a ${st3.d.toFixed(1)} m`);
  await shot(page, `${out}/${size}-6-continuar.png`);
  const lm = await page.evaluate(() => { const g = window.__gye.landmarks; return { t: !!g.pos.terminal, e: !!g.pos.estadio }; });
  check(size, 'el Terminal Terrestre y el Estadio Modelo siguen en el juego', lm.t && lm.e);
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await run('pc', { width: 1440, height: 900 }, false);
await run('tel', { width: 390, height: 844 }, true);
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
