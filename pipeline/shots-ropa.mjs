// La ropa del protagonista (src/vestuario.js) dentro del juego, en un Chromium sin pantalla.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-ropa.mjs capturas <parte>
//  futbol | casual | terno | workout | chaqueta: el conjunto parado, caminando, corriendo, saltando, sentándose, peleando y con sus gestos
//  pc | tel | bajo: el ropero de verdad (teclas o toques) en 1440×900, 390×844 y 780×360; subir y bajar del carro, y la partida al recargar
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', parte = 'pc'] = process.argv.slice(2), ropero = ['pc', 'tel', 'bajo'].includes(parte), tel = parte === 'tel' || parte === 'bajo';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${parte}] ${name} ${extra}`); return ok; };
const guarda = (name, u) => u && fs.writeFileSync(`${out}/${parte}-${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
const ctx = await browser.newContext(parte === 'tel' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : parte === 'bajo' ? { viewport: { width: 780, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: ropero ? { width: 1440, height: 900 } : { width: 1200, height: 800 } });
const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(200000);
page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errors.push(m.text().slice(0, 300)); });
const waitFor = async (fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = (n) => page.screenshot({ path: `${out}/${parte}-${n}.png`, timeout: 90000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0]));
const entra = async (q) => {
  await page.goto(base + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(3000);
};
// foto del protagonista: a = desde dónde (0 de frente), dist y alto en cuerpos, mira = a qué altura
const inPage = () => {
  const g = window.__gye, P = g.player;
  window.__foto = (a, dist, el, w, h, mira = 0.95, fov = 34) => {
    const K = P.mesh.scale.x, c = g.renderer.domElement, cam = g.camera.clone(), M = P.mesh.position; cam.clearViewOffset(); cam.aspect = c.width / c.height; cam.near = 0.1; cam.far = 1500;
    cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
    const b = P.heading + a; cam.position.set(M.x + Math.cos(b) * dist * K, M.y + (mira + el) * K, M.z + Math.sin(b) * dist * K); cam.up.set(0, 1, 0); cam.lookAt(M.x, M.y + mira * K, M.z); cam.updateMatrixWorld(true); g.renderer.render(g.scene, cam);
    const l = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; l.width = w; l.height = h; l.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h); return l;
  };
  window.__lamina = (n, m, w, h, f) => { const q = document.createElement('canvas'); q.width = w * n; q.height = h * m; const x = q.getContext('2d'); f((c, i, j) => x.drawImage(c, i * w, j * h)); return q.toDataURL('image/jpeg', 0.92); };
};

if (!ropero) {
  await entra('?en=-300,900&hora=11&lluvia=no&calidad=alta'); await page.evaluate(inPage);
  const calle = await page.evaluate(async (id) => {
    const g = window.__gye, P = g.player, T = g.traffic, E = new Set(); if (id !== 'chaqueta' && !(await g.vestuario.pon(id))) return null;
    for (const v of T.vehicles) if (v.ai && v.ai.edge) { E.add(v.ai.edge); for (const n of [v.ai.edge.a, v.ai.edge.b]) for (const e of n.edges) if (e.drive) E.add(e); }
    let mejor = null, nota = -1; for (const e of E) { const d = Math.hypot((e.a.x + e.b.x) / 2 - P.pos.x, (e.a.z + e.b.z) / 2 - P.pos.z), t = Math.min(e.len, 90) + Math.min(e.w, 14) * 3 - Math.max(0, d - 150) * 0.5; if (e.len > 35 && !/link|motorway|trunk/.test(e.t) && t > nota) { nota = t; mejor = e; } }
    if (!mejor) return null; const e = mejor, dx = (e.b.x - e.a.x) / e.len, dz = (e.b.z - e.a.z) / e.len; T.update = () => {};
    window.__pon = (a) => { P.pos.x = e.a.x + dx * e.len * a - dz * 0.12 * e.w; P.pos.z = e.a.z + dz * e.len * a + dx * 0.12 * e.w; P.heading = Math.atan2(dz, dx); P.speed = 0; P.gy = null; };
    window.__pon(0.12); for (const v of [...T.vehicles]) if (v !== g.ownCar && Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) < 120) T.removeVehicle(v);
    return { nombre: e.name, largo: e.len, ropa: P.mesh.userData.ropa || 'chaqueta' };
  }, parte);
  if (check('puesta, en una calle despejada', calle && calle.ropa === parte, JSON.stringify(calle))) {
    await page.waitForTimeout(3500);
    const hoja = async (n, f, a) => { const u = await page.evaluate(f, a).catch((e) => String(e).slice(0, 400)); if (check(n, String(u).startsWith('data:'), String(u).startsWith('data:') ? '' : u)) guarda(n, u); };
    await hoja('parado', () => { const P = window.__gye.player; for (let k = 0; k < 90; k++) P.update(1 / 60); return window.__lamina(5, 1, 380, 720, (p) => [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 4].forEach((a, i) => p(window.__foto(a, 4.6, 0.25, 380, 720), i, 0))); });
    await hoja('cerca', () => window.__lamina(4, 2, 420, 420, (p) => { [0.05, 0.8, Math.PI / 2, 2.6].forEach((a, i) => { p(window.__foto(a, 2.6, 0.1, 420, 420, 1.62, 20), i, 0); p(window.__foto(a, 3.4, 0.1, 420, 420, 1.0, 20), i, 1); }); }));
    for (const [n, corre] of [['camina', false], ['corre', true]]) {
      await page.evaluate(() => window.__pon(0.12)); await page.keyboard.down('KeyW');
      if (corre !== (await page.evaluate(() => !!window.__gye.player.running))) await page.keyboard.press('ShiftLeft');
      await waitFor((c) => !!window.__gye.player.running === c && window.__gye.player.speed > 0.05, 60000, corre);
      await hoja(n, () => { const P = window.__gye.player, u = P.mesh.userData; for (let k = 0; k < 60; k++) P.update(1 / 60);
        return window.__lamina(5, 3, 330, 480, (p) => { for (let f = 0; f < 5; f++) { for (let k = 0; k < 400; k++) { const a = u.phase; P.update(1 / 120); const b = u.phase, t = (f + 0.5) / 5; if (a <= b && a < t && b >= t) break; } [0.12, Math.PI / 2, Math.PI - 0.12].forEach((a, j) => p(window.__foto(a, 5, 0.3, 330, 480, 0.92), f, j)); } }); });
      if (corre) await shot('juego-corre');
      await page.keyboard.up('KeyW'); await page.waitForTimeout(400);
    }
    for (const [act, T] of [['jump', [0.12, 0.3, 0.5, 0.7, 0.95]], ['sit', [0.2, 0.5, 0.8, 1.1, 1.6]]]) await hoja(act === 'jump' ? 'salta' : 'se-sienta', ([act, T]) => {
      const P = window.__gye.player, u = P.mesh.userData; P.speed = 0; for (let k = 0; k < 60; k++) P.update(1 / 60); Object.assign(u, { act, at: 0, arate: 1, ahold: act === 'sit', jr: 0 }); let t = 0;
      const r = window.__lamina(5, 2, 330, 480, (p) => T.forEach((T1, i) => { for (; t < T1; t += 1 / 60) P.update(1 / 60); [0.6, Math.PI / 2].forEach((a, j) => p(window.__foto(a, 5, 0.3, 330, 480, 0.92), i, j)); })); u.ahold = false; u.act = null; for (let k = 0; k < 90; k++) P.update(1 / 60); return r; }, [act, T]);
    await hoja('pelea', () => { const P = window.__gye.player, L = P.fightLayer(), C = [['guard', 0.3], ['punchR', 0.22], ['punchL', 0.2], ['hookR', 0.25], ['kickHigh', 0.45], ['blockHit', 0.08], ['guard', 0.6]];
      const r = window.__lamina(7, 3, 330, 480, (p) => C.forEach(([c, t], i) => { L.play('ready', { fade: 0 }); for (let k = 0; k < 20; k++) P.update(1 / 60); L.play(c, { fade: 0 }); for (let k = 0; k < t * 60; k++) P.update(1 / 60); [0.12, 0.9, Math.PI / 2].forEach((a, j) => p(window.__foto(a, 5, 0.2, 330, 480, 0.98), i, j)); })); L.stop(); for (let k = 0; k < 60; k++) P.update(1 / 60); return r; });
    await hoja('gestos', () => { const g = window.__gye, P = g.player, u = P.mesh.userData, G = ['reloj', 'barba', 'celular', 'cielo', 'brazos', 'saluda']; let id = null;
      Object.defineProperty(u, 'gesto', { configurable: true, get: () => id, set() {} });
      const r = window.__lamina(6, 2, 360, 480, (p) => G.forEach((q, i) => { id = null; for (let k = 0; k < 60; k++) P.update(1 / 60); id = q; for (let k = 0; k < 95; k++) P.update(1 / 60); [0.35, -0.7].forEach((a, j) => p(window.__foto(a, 3.4, 0.25, 360, 480, 1.25, 30), i, j)); })); delete u.gesto; u.gesto = null; return r; });
  }
} else {
  const PARTIDA = { v: 1, savedAt: Date.now() - 864e5, money: 250, hour: 15, player: { x: 0, z: 0, heading: 0, inOwn: false }, progress: { jobs: 0, earned: 0, since: 1 }, extra: {} };
  const st = () => page.evaluate(() => { const g = window.__gye, V = g.vestuario, P = g.player, u = P.mesh.userData; return { id: V.id, u: u.ropa, abierto: V.isOpen, cerca: P.nearRopa, visible: P.mesh.visible, pie: !P.vehicle, btn: document.getElementById('btn-enter').textContent.trim(), hint: (document.getElementById('hint') || {}).textContent }; });
  const alRopero = () => page.evaluate(() => { const g = window.__gye, i = g.landmarks ? g.landmarks.info.find((q) => q.key === 'ropero') : null, P = g.player, r = i || { x: g.vestuario.marca.x, z: g.vestuario.marca.z }; P.pos.x = r.x + 1; P.pos.z = r.z + 1; P.speed = 0; P.gy = null; });
  // con ?en= primero, para saber dónde queda; la partida de la prueba empieza ahí mismo
  await entra('?en=ropero&hora=15&lluvia=no');
  const lugar = await page.evaluate(() => { const g = window.__gye, P = g.player; return { x: P.pos.x, z: P.pos.z, id: g.vestuario.id }; });
  check('empieza con la chaqueta de siempre', lugar.id === 'chaqueta'); await shot('0-marca');
  PARTIDA.player.x = lugar.x; PARTIDA.player.z = lugar.z;
  await page.evaluate((d) => localStorage.setItem('estado-de-excepcion.partida', JSON.stringify(d)), PARTIDA);
  const bajadas = []; page.on('request', (r) => { const m = /ropa\/(\w+)\.json/.exec(r.url()); if (m) bajadas.push(m[1]); });
  await entra('?lluvia=no');
  await page.evaluate(() => { const g = window.__gye; g.daynight.hour = 15; g.missions.sideOffered.add('jj'); g.missions.sideOffered.add('cafivas'); });
  check('con la chaqueta no se baja ninguna otra ropa', bajadas.length === 0, bajadas.join());
  await alRopero(); check('al acercarse a pie avisa', await waitFor(() => window.__gye.player.nearRopa, 15000)); await page.waitForTimeout(700); await shot('1-pista');
  let s = await st(); check('dice cómo', tel ? /Ropa/.test(s.btn) : /ropa/i.test(s.hint || ''), `${s.btn} · ${s.hint}`);
  // el dedo se queda un momento en el botón, como el de una persona: al levantarlo, el ropero recién abierto no escoge ni se cierra
  const cdp = tel ? await ctx.newCDPSession(page) : null;
  const dedo = async () => {
    const q = await page.evaluate(() => { const r = document.querySelector('#btn-enter').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }), antes = (await st()).id;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [q] }); await waitFor(() => window.__gye.vestuario.isOpen, 10000);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(500);
    if (!(await page.evaluate((a) => { const v = window.__gye.vestuario; return v.isOpen && !v.espera && v.id === a; }, antes))) check('el toque que abre no escoge ni cierra', false);
  };
  const abre = async () => { if (tel) await dedo(); else await page.keyboard.press('KeyE'); return waitFor(() => window.__gye.vestuario.isOpen, 10000); };
  const elige = async (id, k) => { if (tel) { await page.evaluate((q) => document.querySelector(`#ropa [data-id="${q}"]`).scrollIntoView({ block: 'center' }), id); await page.tap(`#ropa [data-id="${id}"]`); } else await page.keyboard.press(k); return waitFor((q) => window.__gye.vestuario.id === q && !window.__gye.vestuario.isOpen, 30000, id); };
  check('se abre el ropero', await abre()); await page.waitForTimeout(700); await shot('2-ropero');
  const c = await page.evaluate(() => { const s = document.querySelector('#ropa .sheet').getBoundingClientRect(), b = [...document.querySelectorAll('#ropa .r-fila')], q = document.querySelector('#ropa .sheet'); return { ancho: s.left >= 0 && s.right <= innerWidth + 0.5, alto: s.top >= -0.5 && s.bottom <= innerHeight + 0.5, dedo: Math.min(...b.map((x) => x.getBoundingClientRect().height)), n: b.length, corta: q.scrollWidth - q.clientWidth, fotos: document.querySelectorAll('#ropa .r-fila i').length === 5 && performance.getEntriesByType('resource').some((r) => /mini\.webp/.test(r.name) && (r.responseStatus || 200) === 200) }; });
  check('cabe en la pantalla, con sus cinco fotos y botones para el dedo', c.ancho && c.alto && c.dedo >= 44 && c.n === 5 && c.corta <= 0 && c.fotos, JSON.stringify(c));
  const t0 = await page.evaluate(() => window.__gye.daynight.hour); await page.waitForTimeout(1500); check('el juego se pausa', Math.abs((await page.evaluate(() => window.__gye.daynight.hour)) - t0) < 1e-6);
  if (!tel) { await page.keyboard.press('Escape'); check('Esc lo cierra', await waitFor(() => !window.__gye.vestuario.isOpen, 5000)); await abre(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); check('con las flechas se escoge', await page.evaluate(() => document.querySelector('#ropa .sel').dataset.id === 'casual')); await page.keyboard.press('Enter'); check('Enter se la pone', await waitFor(() => window.__gye.vestuario.id === 'casual' && !window.__gye.vestuario.isOpen, 30000)); await abre(); }
  else { await page.tap('#ropa [data-close]'); check('la ✕ lo cierra', await waitFor(() => !window.__gye.vestuario.isOpen, 5000)); await alRopero(); await waitFor(() => window.__gye.player.nearRopa, 8000); await page.waitForTimeout(400); await abre(); }
  let i = 0;
  for (const [id, k] of [['futbol', 'Digit2'], ['casual', 'Digit3'], ['workout', 'Digit5'], ['terno', 'Digit4']]) {
    check(`se pone ${id}`, await elige(id, k)); await page.waitForTimeout(900); await shot(`3-${++i}-${id}`);
    if (id !== 'terno') { await alRopero(); await page.waitForTimeout(500); check('se vuelve a abrir', await abre()); }
  }
  check('una sola bajada por cambio', bajadas.length <= 5, bajadas.join());
  // sin conexión: avisa y se queda con el terno
  await alRopero(); await page.waitForTimeout(500); await abre(); await page.evaluate(() => { const f = window.fetch; window.__fetch = f; window.fetch = (u, o) => (/ropa\/futbol/.test(String(u.url || u)) ? Promise.reject(new TypeError('sin conexión')) : f(u, o)); }); // con page.route el navegador puede sacarla de su memoria y no falla
  if (tel) await page.tap('#ropa [data-id="futbol"]'); else await page.keyboard.press('Digit2');
  check('sin conexión avisa y sigue con la que llevaba', (await waitFor(() => !!document.querySelector('#ropa .r-aviso'), 15000)) && (await st()).id === 'terno'); await shot('4-sin-conexion');
  if (tel) await page.tap('#ropa [data-close]'); else await page.keyboard.press('Escape'); await page.waitForTimeout(500); await page.evaluate(() => { window.fetch = window.__fetch; });
  // subir y bajar del carro con el terno
  await page.evaluate(() => { const g = window.__gye, P = g.player, c = g.ownCar; c.vel.x = c.vel.z = 0; P.pos.x = c.pos.x - Math.sin(c.heading) * -2.2; P.pos.z = c.pos.z + Math.cos(c.heading) * -2.2; P.gy = null; }); await page.waitForTimeout(800);
  const h0 = await page.evaluate(() => { window.__gye.player.toggleCar(); return window.__gye.daynight.hour; }); // con el dibujo por software camina hasta la puerta en cámara lenta: 25 a 45 s de reloj
  check('sube al carro', await waitFor(() => !!window.__gye.player.vehicle, 120000), `${((await page.evaluate((h) => window.__gye.daynight.hour - h, h0)) * 30).toFixed(1)} s del juego`); await page.waitForTimeout(800); await shot('5-carro');
  s = await st(); check('adentro no se ve parado', !s.visible && s.u === 'terno');
  await page.evaluate(() => window.__gye.player.toggleCar()); check('baja con la misma ropa', (await waitFor(() => !window.__gye.player.vehicle && window.__gye.player.mesh.visible, 120000)) && (await st()).u === 'terno'); await page.waitForTimeout(2500); await shot('6-baja');
  // la partida
  const g1 = await page.evaluate(() => { window.__gye.saveGame.write(); return JSON.parse(localStorage.getItem('estado-de-excepcion.partida')).extra.ropa; }); check('queda en la partida', g1 && g1.id === 'terno', JSON.stringify(g1));
  await entra('?lluvia=no'); s = await st(); check('al volver a entrar sigue con el terno', s.id === 'terno' && s.u === 'terno', JSON.stringify(s)); await shot('7-recargado');
}
check('sin errores en la consola', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
