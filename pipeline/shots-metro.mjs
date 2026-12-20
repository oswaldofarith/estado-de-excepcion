// Prueba en Chromium sin pantalla de las troncales de la Metrovía y del viaje entre estaciones
// (computadora 1440×900 y teléfono 390×844):
// 1) se empieza junto a la parada El Árbol de la Troncal 4 (?en=metro-el-arbol): el juego avisa que se puede viajar
//    y el botón 🚇 se enciende;
// 2) se abre el menú (tecla B o botón 🚇), se escoge Las Peñas en la Troncal 4 y el personaje aparece allá, con el
//    pasaje cobrado;
// 3) desde Las Peñas se va con transbordo a una parada de la Troncal 3;
// 4) lejos de toda estación, B o 🚇 marca la estación más cercana;
// 5) vistas de las cuatro terminales y de paradas de la Troncal 4, con los triángulos en pantalla.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-metro.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const note = (size, name, extra) => { results.push({ size, name, ok: true, extra }); console.log(`info [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, arg = null, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const settle = async (page, ms = 3000) => { await waitFor(page, () => window.__gye.world.pending === 0, null, 90000); await page.waitForTimeout(ms); };

const state = (page) => page.evaluate(() => {
  const g = window.__gye, R = g.metroRide, p = g.player;
  const at = R.at != null ? R.stations[R.at] : null;
  return {
    p: { x: p.pos.x, z: p.pos.z }, onFoot: !p.vehicle, money: g.wallet.money,
    at: at && (at.b || at.n), btnOn: document.getElementById('btn-metro').classList.contains('on'),
    open: !document.getElementById('metro').classList.contains('hidden'),
    traveling: !document.getElementById('travel').classList.contains('hidden'),
    toast: (document.getElementById('toast') || document.body).textContent.slice(0, 240),
    hint: (document.getElementById('hint') || document.getElementById('flash') || { textContent: '' }).textContent.slice(0, 160),
    tri: g.renderer.info.render.triangles,
  };
});
// vista desde arriba, de lado, de una estación (sin el jugador en medio)
async function view(page, i, ang = 0.8, tilt = 0.5, d = 38) {
  const data = await page.evaluate(([i, ang, tilt, d]) => {
    const g = window.__gye, s = g.metroRide.stations[i];
    const T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 6000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const D = d * (innerWidth < innerHeight ? 1.5 : 1), y = g.player.mesh.position.y;
    const a = s.a + ang;
    cam.position.set(s.x + Math.cos(a) * D * Math.cos(tilt), y + 2 + D * Math.sin(tilt), s.z + Math.sin(a) * D * Math.cos(tilt));
    cam.lookAt(s.x, y + 1.5, s.z);
    g.renderer.render(g.scene, cam);
    return { png: g.renderer.domElement.toDataURL('image/png'), tri: g.renderer.info.render.triangles };
  }, [i, ang, tilt, d]);
  return { png: Buffer.from(data.png.split(',')[1], 'base64'), tri: data.tri };
}
const stationIndex = (page, name) => page.evaluate((n) => window.__gye.metroRide.stations.findIndex((s) => (s.b || s.n) === n), name);
// pose: 'parado' o 'sentado' para escoger la escena del próximo viaje (se sortea al abrir el menú)
async function openMenu(page, tel, pose) {
  if (pose) await page.evaluate((p) => { window.__rnd = Math.random; Math.random = () => (p === 'parado' ? 0.1 : 0.9); }, pose);
  if (tel) await page.tap('#btn-metro'); else await page.keyboard.press('KeyB');
  const ok = await waitFor(page, () => !document.getElementById('metro').classList.contains('hidden'), null, 5000);
  if (pose) await page.evaluate(() => { if (window.__rnd) Math.random = window.__rnd; });
  return ok;
}
async function pick(page, tel, line, name) {
  const k = await page.evaluate((ref) => window.__gye.metroRide.lines.findIndex((L) => L.ref === ref), line);
  if (tel) await page.tap(`#metro .mtab[data-tab="${k}"]`); else await page.keyboard.press(`Digit${k + 1}`);
  await page.waitForTimeout(400);
  const row = page.locator(`#metro .mrow[data-line="${line}"][data-go="${name}"]`);
  if (!(await row.count())) return false;
  if (tel) { await row.scrollIntoViewIfNeeded(); await row.tap(); }
  else {
    // con el teclado: flechas hasta la fila y Enter
    for (let n = 0; n < 60; n++) {
      const sel = await page.evaluate(() => { const b = document.querySelector('#metro .mrow.sel'); return b && b.dataset.go; });
      if (sel === name) break;
      const want = await page.evaluate(([L, n]) => { const R = window.__gye.metroRide, X = R.lines.find((q) => q.ref === L); return X.order.indexOf(n) - R.sel; }, [line, name]);
      await page.keyboard.press(want > 0 ? 'ArrowDown' : 'ArrowUp');
    }
    await page.keyboard.press('Enter');
  }
  return true;
}
// la escena del viaje: de pie o sentado, con la versión que va con la pantalla
async function rideShot(page, size, path) {
  const ok = await waitFor(page, () => { const im = document.querySelector('#travel.ride .ride-img'); return im && im.complete && im.naturalWidth > 0; }, null, 15000);
  const r = await page.evaluate(() => { const im = document.querySelector('#travel .ride-img'); return im ? { pos: getComputedStyle(im).objectPosition, origin: getComputedStyle(im).transformOrigin, vw: innerWidth, vh: innerHeight, src: im.currentSrc || im.src, w: im.naturalWidth, h: im.naturalHeight, text: document.querySelector('#travel .ride-text').textContent } : null; });
  if (ok) await shot(page, path);
  const tel = size === 'tel';
  if (ok) { await page.waitForTimeout(1200); await shot(page, path.replace('.png', '-2.png')); }
  check(size, 'se ve la escena dentro del bus durante el viaje', ok && r && (tel ? r.h > r.w : r.w > r.h), r ? `${r.src.split('/').pop()} ${r.w}×${r.h}; «${r.text}»` : 'sin imagen');
  // el logo está abajo a la izquierda de la imagen: esa esquina no se recorta ni se aleja con el acercamiento
  check(size, 'la escena no corta el logo (anclada abajo a la izquierda)', r && r.pos === '0% 100%' && /^0px /.test(r.origin) && r.origin.endsWith(`${r.vh}px`), r ? `object-position ${r.pos}, origen ${r.origin}, pantalla ${r.vw}×${r.vh}` : '');
  return r ? (/parado/.test(r.src) ? 'parado' : 'sentado') : null;
}
async function waitArrive(page, i) {
  const t0 = Date.now();
  const ok = await waitFor(page, (i) => {
    const g = window.__gye, s = g.metroRide.stations[i], p = g.player.pos;
    return document.getElementById('travel').classList.contains('hidden') && Math.hypot(p.x - s.x, p.z - s.z) < 60;
  }, i, 180000);
  return { ok, secs: (Date.now() - t0) / 1000 };
}

const VIEWS = { pc: { viewport: { width: 1440, height: 900 } }, tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(VIEWS[size]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=metro-el-arbol&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), null, 8000);
  await settle(page, 4000);

  // ---------- 1) en la parada El Árbol ----------
  let st = await state(page);
  check(size, 'aparece junto a la parada El Árbol de la Troncal 4', st.at === 'El Árbol', `estación: ${st.at}, en (${st.p.x.toFixed(0)}, ${st.p.z.toFixed(0)})`);
  check(size, 'el botón 🚇 se enciende en la estación', st.btnOn);
  note(size, 'triángulos en El Árbol', String(st.tri));
  await page.evaluate(() => window.__gye.wallet.add(3));
  await shot(page, `${out}/${size}-1-el-arbol.png`);
  const iArbol = await stationIndex(page, 'El Árbol');
  if (iArbol >= 0) { const v = await view(page, iArbol); fs.writeFileSync(`${out}/${size}-1-el-arbol-cerca.png`, v.png); }

  // ---------- 2) menú y viaje a Las Peñas ----------
  check(size, 'se abre el menú de la Metrovía', await openMenu(page, tel, 'parado'));
  const menu = await page.evaluate(() => ({ tabs: document.querySelectorAll('#metro .mtab').length, rows: document.querySelectorAll('#metro .mrow').length, here: (document.querySelector('#metro .mrow.here') || { textContent: '' }).textContent, text: document.getElementById('metro').textContent.slice(0, 200) }));
  check(size, 'el menú muestra las cuatro troncales y la Expreso Playita', menu.tabs === 5, `${menu.tabs} pestañas, ${menu.rows} paradas; ${menu.text}`);
  await shot(page, `${out}/${size}-2-menu.png`);
  let money0 = (await state(page)).money;
  const iPenas = await stationIndex(page, 'Las Peñas');
  check(size, 'Las Peñas está en la Troncal 4', await pick(page, tel, 'T4', 'Las Peñas'));
  const poses = [await rideShot(page, size, `${out}/${size}-2b-viaje.png`)];
  let arr = await waitArrive(page, iPenas);
  await page.waitForTimeout(600);
  st = await state(page);
  check(size, 'aparece en Las Peñas', arr.ok, `en ${arr.secs.toFixed(0)} s; aviso: ${st.toast}`);
  check(size, 'cobra el pasaje de $0,30', Math.abs(money0 - st.money - 0.3) < 1e-6, `de ${money0} a ${st.money}`);
  check(size, 'llega a pie', st.onFoot);
  await settle(page, 2500);
  st = await state(page);
  check(size, 'en Las Peñas se puede volver a viajar', st.at === 'Las Peñas', `estación: ${st.at}`);
  await shot(page, `${out}/${size}-3-las-penas.png`);
  if (iPenas >= 0) { const v = await view(page, iPenas); fs.writeFileSync(`${out}/${size}-3-las-penas-cerca.png`, v.png); }

  // ---------- 3) con transbordo a la Troncal 3 ----------
  const t3 = await page.evaluate(() => { const L = window.__gye.metroRide.lines.find((q) => q.ref === 'T3'); return L.order[Math.floor(L.order.length * 0.4)]; });
  check(size, 'se abre el menú en Las Peñas', await openMenu(page, tel, 'sentado'));
  await page.waitForTimeout(300);
  const via = await page.evaluate(() => (document.querySelector('#metro .mrow small') || { textContent: '' }).textContent);
  await shot(page, `${out}/${size}-4-menu-t3.png`);
  money0 = (await state(page)).money;
  const iT3 = await stationIndex(page, t3);
  check(size, `${t3} está en la Troncal 3`, await pick(page, tel, 'T3', t3), via);
  poses.push(await rideShot(page, size, `${out}/${size}-4b-viaje.png`));
  arr = await waitArrive(page, iT3);
  await page.waitForTimeout(600);
  st = await state(page);
  check(size, `aparece en ${t3} (Troncal 3)`, arr.ok, `en ${arr.secs.toFixed(0)} s; aviso: ${st.toast}`);
  check(size, 'el transbordo no cobra otro pasaje', Math.abs(money0 - st.money - 0.3) < 1e-6, `de ${money0} a ${st.money}`);
  await settle(page, 2500);
  await shot(page, `${out}/${size}-5-troncal-3.png`);
  if (iT3 >= 0) { const v = await view(page, iT3, 0.8, 0.55, 60); fs.writeFileSync(`${out}/${size}-5-troncal-3-cerca.png`, v.png); }

  note(size, 'escenas que salieron al azar', poses.join(', '));

  // ---------- 4) lejos de toda estación ----------
  await page.evaluate(() => { const p = window.__gye.player; p.pos.x += 220; p.pos.z += 160; });
  await settle(page, 1200);
  await waitFor(page, () => window.__gye.metroRide.at == null, null, 20000);
  if (tel) await page.tap('#btn-metro'); else await page.keyboard.press('KeyB');
  await page.waitForTimeout(700);
  st = await state(page);
  const dest = await page.evaluate(() => { const h = window.__gye.metroRide.hud; return h && h.dest && h.dest.name; });
  check(size, 'lejos, marca la estación más cercana', !st.open && /Metrovía/.test(dest || ''), `${dest}; aviso: ${st.toast}`);

  if (st.open) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }

  // ---------- 5) terminales y paradas de la Troncal 4 ----------
  const spots = tel ? ['t4', 'metro-hospital-del-nino', 'metro-aeropuerto'] : ['t1', 't2', 't3', 't4', 'riodaule', 'metro-mercado-santa-teresita', 'metro-hospital-del-nino', 'metro-la-merced', 'metro-aeropuerto', 'metro-la-playita', 'metro-plaza-del-centenario', 'metro-u-agraria'];
  for (const k of spots) {
    const ok = await page.evaluate((k) => { const g = window.__gye, q = g.landmarks.pos[k]; if (!q) return false; g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; return true; }, k);
    check(size, `?en=${k} existe`, ok);
    if (!ok) continue;
    await settle(page, 4000);
    st = await state(page);
    check(size, `en ${k} se puede viajar`, st.at != null, `estación: ${st.at}, triángulos ${st.tri}`);
    await shot(page, `${out}/${size}-6-${k}.png`);
    const i = await page.evaluate(() => window.__gye.metroRide.at);
    if (i != null) {
      const v = await view(page, i, 0.9, 0.45, k.startsWith('metro-') ? 30 : 55); fs.writeFileSync(`${out}/${size}-6-${k}-cerca.png`, v.png);
      // a la altura de la calle, por el lado de los buses (se ve el «BUS SOLO» pintado y el cartel con el nombre)
      const sd = await page.evaluate((i) => { const s = window.__gye.metroRide.stations[i]; return s.k === 'p' ? -1 : s.d & 1 ? 1 : -1; }, i);
      const w = await view(page, i, sd * 1.05, 0.12, 26); fs.writeFileSync(`${out}/${size}-6-${k}-calle.png`, w.png);
    }
  }
  // ---------- 6) la Troncal 2 Expreso Playita: de La Playita al Mall del Sur ----------
  if (!tel) {
    const ok = await page.evaluate(() => { const g = window.__gye, q = g.landmarks.pos['metro-la-playita']; if (!q) return false; g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25; g.wallet.add(5); return true; });
    await settle(page, 3000);
    const open = ok && (await openMenu(page, tel));
    const tabs = await page.evaluate(() => [...document.querySelectorAll('#metro .mtab')].map((b) => b.textContent.trim()));
    check(size, 'el menú tiene la pestaña de la Expreso Playita', tabs.some((t) => /T2 Exp/.test(t)), tabs.join(' | '));
    const pk = open && (await pick(page, tel, 'EX', 'Mall del Sur'));
    if (pk) await page.waitForTimeout(500);
    await shot(page, `${out}/${size}-7-expreso-playita.png`);
    const i = await stationIndex(page, 'Mall del Sur');
    const r = pk ? await waitArrive(page, i) : { ok: false, secs: 0 };
    check(size, 'viaje en la Expreso Playita de La Playita al Mall del Sur', r.ok, `${r.secs.toFixed(0)} s`);
    await shot(page, `${out}/${size}-7-mall-del-sur.png`);
  }
  if (!tel) {
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    note(size, 'cuadros por segundo (swiftshader)', fps.toFixed(1));
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
// otras formas de pantalla: solo la escena del viaje (computadora muy ancha, celular de lado y celular muy alto)
for (const [size, opts] of [['ancha', { viewport: { width: 1920, height: 820 } }], ['tel-lado', { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }], ['tel-alto', { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true }]]) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  for (const pose of ['parado', 'sentado']) {
    const v = opts.viewport.height > opts.viewport.width;
    await page.evaluate(([pose, v]) => {
      const el = document.getElementById('travel');
      el.className = 'ride';
      el.innerHTML = `<img class="ride-img" alt="" src="./metrovia/viaje-${pose}-${v ? 'vertical' : 'horizontal'}.webp" /><div class="ride-text">🚇 Viajando a Las Peñas…<small>Llegando al andén</small></div>`;
    }, [pose, v]);
    const ok = await waitFor(page, () => { const im = document.querySelector('#travel .ride-img'); return im && im.complete && im.naturalWidth > 0; }, null, 15000);
    await page.waitForTimeout(400);
    await shot(page, `${out}/${size}-viaje-${pose}.png`);
    check(size, `escena ${pose} en ${opts.viewport.width}×${opts.viewport.height}`, ok);
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
