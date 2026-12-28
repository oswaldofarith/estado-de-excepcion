// Prueba en Chromium sin pantalla del foco en el oponente (fight.js): caminar de lado sin dejar de mirarlo, las evasiones
// con dos toques (a los lados, atrás y adelante), los ganchos laterales y los golpes voladores. Con teclado, con el botón
// derecho del ratón y con el joystick del teléfono; en la calle, desde arriba y en la vista baja, y en «Las Cafivas».
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-peleafoco.mjs capturas pc|raton|tel|cafivas|video
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', [parte, solo] = (process.argv[3] || 'pc').split('-'); // «pc-arriba»: solo esa vista
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok: !!ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const shot = async (page, path) => { try { await page.screenshot({ path: `${out}/${path}`, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const until = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

const inPage = () => {
  const g = window.__gye, F = g.fight, P = g.player;
  const ang = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  // primer plano de los dos, desde un costado (ang) de la línea que los une
  window.__cap = (angle = Math.PI / 2, dist = 9, lookY = 1.4, dy = 0.9) => {
    const f = window.__foe, cam = g.camera.clone(), k = g.gente.k, c = g.renderer.domElement;
    const cx = (P.pos.x + f.pos.x) / 2, cz = (P.pos.z + f.pos.z) / 2, y = g.suelo.groundY ? g.suelo.groundY(cx, cz) : 0, a = Math.atan2(f.pos.z - P.pos.z, f.pos.x - P.pos.x) + angle;
    cam.fov = 38; cam.near = 0.3; cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    if (cam.aspect < 1) dist *= 1.7;
    cam.position.set(cx + Math.cos(a) * dist * k, y + (lookY + dy) * k, cz + Math.sin(a) * dist * k); cam.up.set(0, 1, 0); cam.lookAt(cx, y + lookY * k, cz);
    g.renderer.render(g.scene, cam);
    return c.toDataURL('image/jpeg', 0.88);
  };
  const ray = (x, z, a, len) => { for (let r = 0.5; r <= len; r += 0.5) if (g.world.blocked(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; return true; };
  window.__spot = () => {
    const x0 = P.pos.x, z0 = P.pos.z, cars = [...g.traffic.vehicles];
    for (let R = 0; R <= 160; R += 5) for (let i = 0; i < (R ? 16 : 1); i++) {
      const b = (i * Math.PI) / 8, x = x0 + Math.cos(b) * R, z = z0 + Math.sin(b) * R;
      if (g.world.blocked(x, z, 1) || cars.some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 13)) continue;
      let libre = true; for (let j = 0; j < 16 && libre; j++) libre = ray(x, z, (j * Math.PI) / 8, 9);
      if (libre) { window.__c = { x, z }; return { x, z, R }; }
    }
    return null;
  };
  // pone al oponente delante, ya peleando. quieto: no lanza golpes. h0: hacia dónde queda (0 = a la derecha de la pantalla)
  window.__rival = (dist, h0 = 0, quieto = true) => {
    const C = window.__c, S = P.mesh.scale.x, T = g.traffic; window.__suelta();
    if (window.__foe && window.__foe.fi) F.dropFi(window.__foe);
    F.resetPlayer(); P.fightLayer().cut(); F.pl.hp = 5; F.threat = null;
    if (g.police.forgive) g.police.forgive();
    P.pos.x = C.x; P.pos.z = C.z; P.heading = h0; P.speed = 0; P.gy = null; P.sync();
    const ok = (q) => !q.down && !q.dog && !q.story && q.h && q.h.look && q.h.look.kind === 'man';
    let q = window.__foe && T.peds.includes(window.__foe) && ok(window.__foe) ? window.__foe : null;
    if (!q) q = T.peds.filter(ok).sort((a, b) => Math.hypot(a.pos.x - C.x, a.pos.z - C.z) - Math.hypot(b.pos.x - C.x, b.pos.z - C.z))[0];
    if (!q) return null;
    for (const o of T.peds) if (o !== q && Math.hypot(o.pos.x - C.x, o.pos.z - C.z) < 9) { o.pos.x += 25; }
    q.pos.x = C.x + Math.cos(h0) * dist * S; q.pos.z = C.z + Math.sin(h0) * dist * S; q.heading = h0 + Math.PI; q.down = 0; q.scare = 0; q.flee = 0;
    F.hold(q, 1, h0 + Math.PI);
    Object.assign(q.fi, { st: 'fight', brave: true, age: 0, hp: 3, calm: 0, move: null, atkT: quieto ? 9 : 0.6 });
    q.fi.lay.play('ready', { fade: 0.1 });
    window.__foe = q; window.__quieto = quieto;
    return { S, k: g.gente.k };
  };
  window.__suelta = () => { for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyY']) dispatchEvent(new KeyboardEvent('keyup', { code: c })); };
  // qué tecla va hacia R, L, B o F del oponente, con la cámara de ahora
  window.__tecla = (q) => {
    const f = window.__foe, a = Math.atan2(f.pos.z - P.pos.z, f.pos.x - P.pos.x), rel = { F: 0, R: Math.PI / 2, B: Math.PI, L: -Math.PI / 2 }[q];
    if (P.camYaw != null) return { F: 'KeyW', R: 'KeyD', B: 'KeyS', L: 'KeyA' }[q];
    const x = Math.cos(a + rel), y = -Math.sin(a + rel);
    return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'KeyD' : 'KeyA') : y > 0 ? 'KeyW' : 'KeyS';
  };
  // mira cuadro a cuadro hasta que se cumpla «fin»; saca las fotos cuando toca
  window.__mira = (fin, ms, fotos = [], vivo = false) => new Promise((res) => {
    const f = window.__foe, t0 = performance.now(), r = { clips: [], golpes: [], fotos: {}, foco: 0, n: 0, desvio: 0, dmin: 99, dmax: 0, lado: 0, d0: 0, d1: 0, corre: 0 }, st = { ...F.stats }, x0 = P.pos.x, z0 = P.pos.z;
    const a0 = Math.atan2(f.pos.z - z0, f.pos.x - x0), D = () => Math.hypot(f.pos.x - P.pos.x, f.pos.z - P.pos.z);
    r.d0 = D(); let pend = [...fotos], g0 = 0, ult = null;
    const test = (src) => new Function('g', 'F', 'pl', 'C', 'fi', 'P', 'st0', 't', 'r', `return (${src});`)(g, F, F.pl, F.clips, f.fi || {}, P, st, g0, r);
    const paso = (now) => {
      if (ult !== null) g0 += Math.min(0.05, (now - ult) / 1000); ult = now; r.n++;
      if (!vivo && f.fi) { f.fi.age = 0; if (f.fi.st === 'fight' && !f.fi.move) f.fi.atkT = Math.max(f.fi.atkT, 2); F.pl.hp = Math.max(F.pl.hp, 5); }
      const lay = P.fightLayer(), nm = lay.on ? lay.name : '-';
      if (r.clips[r.clips.length - 1] !== nm) r.clips.push(nm);
      if (F.pl.move && r.golpes[r.golpes.length - 1] !== F.pl.move) r.golpes.push(F.pl.move);
      if (F.foe) { r.foco++; if (g0 > 0.25) r.desvio = Math.max(r.desvio, Math.abs(ang(P.heading, F.foeAngle()))); }
      const d = D(); r.dmin = Math.min(r.dmin, d); r.dmax = Math.max(r.dmax, d);
      const dx = P.pos.x - x0, dz = P.pos.z - z0; const l = -Math.sin(a0) * dx + Math.cos(a0) * dz; if (Math.abs(l) > Math.abs(r.lado)) r.lado = l;
      while (pend.length && test(pend[0].cuando)) { const q = pend.shift(); r.fotos[q.n] = window.__cap(q.a, q.d); }
      if (test(fin) || now - t0 > ms) { r.d1 = d; r.t = g0; r.st = Object.fromEntries(Object.keys(F.stats).map((k) => [k, F.stats[k] - (st[k] || 0)])); r.fi = f.fi ? f.fi.st : null; r.sinfoto = pend.map((q) => q.n); r.ms = now - t0; res(r); return; }
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  });
};

const abre = async (size, { tel = false, q = '?hora=10&calidad=media', w = 1280, h = 800 } = {}) => {
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e.stack || e).slice(0, 500)));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.goto(base + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  page.cdp = await ctx.newCDPSession(page);
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(2500);
  await page.evaluate(inPage);
  return page;
};
// ---- las tres maneras de mandar. Todo se envía de corrido, sin esperar a que la página dibuje, como lo haría una mano
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyU: 85, KeyI: 73, KeyY: 89 };
const DIR = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] };
let hora = 0; // hora de cada evento: 40 ms entre uno y otro, como una mano, aunque esta máquina lenta los entregue más separados
const ya = () => (hora = Math.max(hora + 0.04, Date.now() / 1000));
const tecla = (page, code, type) => page.cdp.send('Input.dispatchKeyEvent', { timestamp: ya(), type, code, key: code[3].toLowerCase(), windowsVirtualKeyCode: VK[code] });
const raton = (page, type, x, y, bot = 'right') => page.cdp.send('Input.dispatchMouseEvent', { timestamp: ya(), type, x, y, button: bot, buttons: type === 'mouseReleased' ? 0 : 2, clickCount: 1 });
const dedo = (page, type, pts) => page.cdp.send('Input.dispatchTouchEvent', { timestamp: ya(), type, touchPoints: pts });
const MANDO = {
  teclado: {
    doble: (page, c) => Promise.all(['keyDown', 'keyUp', 'keyDown', 'keyUp'].map((t) => tecla(page, c, t))),
    aprieta: (page, c) => tecla(page, c, 'keyDown'), suelta: (page, c) => tecla(page, c, 'keyUp'),
    golpe: (page, k) => Promise.all([tecla(page, k, 'keyDown'), tecla(page, k, 'keyUp')]),
  },
  raton: {
    doble: (page, c) => { const [x, y] = DIR[c]; return Promise.all([raton(page, 'mousePressed', 700, 420), raton(page, 'mouseMoved', 700 + x * 30, 420 + y * 30), raton(page, 'mouseMoved', 700 + x * 60, 420 + y * 60), raton(page, 'mouseReleased', 700 + x * 60, 420 + y * 60)]); },
    aprieta: async (page, c) => { const [x, y] = DIR[c]; await raton(page, 'mousePressed', 700, 420); await raton(page, 'mouseMoved', 700 + x * 80, 420 + y * 80); }, suelta: async (page, c) => { await page.waitForTimeout(300); await raton(page, 'mouseReleased', 700 + DIR[c][0] * 80, 420 + DIR[c][1] * 80); },
    golpe: (page, k) => MANDO.teclado.golpe(page, k),
  },
  joystick: {
    doble: (page, c) => { const [x, y] = DIR[c], a = [{ x: 95, y: 690 }], b = [{ x: 95 + x * 50, y: 690 + y * 50 }]; return Promise.all([dedo(page, 'touchStart', a), dedo(page, 'touchMove', b), dedo(page, 'touchEnd', []), dedo(page, 'touchStart', a), dedo(page, 'touchMove', b), dedo(page, 'touchEnd', [])]); },
    aprieta: async (page, c) => { const [x, y] = DIR[c]; await dedo(page, 'touchStart', [{ x: 95, y: 690 }]); await dedo(page, 'touchMove', [{ x: 95 + x * 45, y: 690 + y * 45 }]); }, suelta: (page) => dedo(page, 'touchEnd', []),
    golpe: async (page, k) => { const r = await page.locator(k === 'KeyU' ? '#btn-punch' : '#btn-kick').boundingBox(); const p = [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }]; return Promise.all([dedo(page, 'touchStart', p), dedo(page, 'touchEnd', [])]); },
  },
};
const guarda = (pre, r) => { for (const [k, u] of Object.entries(r.fotos)) fs.writeFileSync(`${out}/${pre}-${k}.jpg`, Buffer.from(u.split(',')[1], 'base64')); delete r.fotos; };
const G = (r) => (r * 57.3).toFixed(0) + '°';
const mira = (page, fin, ms, fotos, vivo) => page.evaluate(([a, b, c, d]) => window.__mira(a, b, c, d), [fin, ms, fotos, vivo]);

// (a esta máquina le toma varios cuadros lentos enfocarlo)
const enfocado = (page) => until(page, () => !!window.__gye.fight.foe, 30000);
// todos los movimientos, con un mando y una cámara
async function movimientos(page, size, pre, mando, pon, reach = 1.08) {
  const M = MANDO[mando];
  const pos = async (d) => { const i = await pon(d); await enfocado(page); await page.waitForTimeout(300); return i; };
  for (const [q, n] of [['R', 'lado-derecha'], ['L', 'lado-izquierda']]) {
    if (!check(size, `${pre}: hay un oponente`, await pos(1.25))) return;
    const c = await page.evaluate((q) => window.__tecla(q), q);
    const p = mira(page, 't>1.1', 90000, [{ n: '1', cuando: 't>0.45' }, { n: '2', cuando: 't>0.8', a: Math.PI * 0.8 }]);
    await M.aprieta(page, c); const r = await p;
    if (q === 'R') await shot(page, `${pre}-${n}-pantalla.png`);
    await M.suelta(page, c); guarda(`${pre}-${n}`, r);
    check(size, `${pre}: ${n} (${mando}): se mueve de lado mirándolo`, r.lado * (q === 'R' ? 1 : -1) > 0.8 && r.desvio < 0.35 && r.foco >= r.n - 2 && r.clips.some((c) => /^paso/.test(c)), `${r.lado.toFixed(1)} m, desvío ${G(r.desvio)}, entre ${r.dmin.toFixed(1)} y ${r.dmax.toFixed(1)} m, ${r.clips.join(' ')}`);
  }
  for (const [q, n, clip] of [['R', 'evasion-derecha', 'dodgeR'], ['L', 'evasion-izquierda', 'dodgeL'], ['B', 'evasion-atras', 'dodgeB'], ['F', 'acercarse', 'dashF']]) {
    const i = await pos(q === 'F' ? 2.7 : 1.2), c = await page.evaluate((q) => window.__tecla(q), q);
    const p = mira(page, 'st0.evasiones<F.stats.evasiones&&!pl.dash', 60000, [{ n: '1', cuando: 'pl.dash&&pl.dash.t>0.08' }, { n: '2', cuando: 'pl.dash&&pl.dash.t>0.2' }]);
    await M.doble(page, c); const r = await p; guarda(`${pre}-${n}`, r);
    const bien = q === 'R' ? r.lado > 0.6 * i.k : q === 'L' ? r.lado < -0.6 * i.k : q === 'B' ? r.d1 > reach * 1.45 * i.k + 0.35 * i.S : r.d0 - r.d1 > 0.6 * i.k;
    check(size, `${pre}: ${n} (${mando})`, r.st.evasiones === 1 && r.clips.includes(clip) && bien && r.desvio < 0.5, `lado ${r.lado.toFixed(1)} m, de ${r.d0.toFixed(1)} a ${r.d1.toFixed(1)} m, desvío ${G(r.desvio)}, ${r.clips.join(' ')}`);
  }
  for (const [q, k, n, clip] of [['R', 'KeyU', 'gancho-derecha', 'hookSideR'], ['L', 'KeyU', 'gancho-izquierda', 'hookSideL'], ['F', 'KeyU', 'punete-volador', 'jumpPunch'], ['F', 'KeyI', 'patada-voladora', 'jumpKick']]) {
    await pos(q === 'F' ? 2.7 : 1.2); const c = await page.evaluate((q) => window.__tecla(q), q);
    const p = mira(page, 'F.stats.swings>st0.swings&&!pl.move', 60000, [{ n: '1', cuando: `pl.move==='${clip}'&&pl.t>C.${clip}.hit-0.12` }, { n: '2', cuando: `pl.move==='${clip}'&&pl.t>C.${clip}.hit-0.03` }]);
    await Promise.all([M.doble(page, c), M.golpe(page, k)]); const r = await p; guarda(`${pre}-${n}`, r);
    check(size, `${pre}: ${n} (${mando}): sale y pega`, r.golpes[0] === clip && (r.st.hits >= 1 || size.startsWith('caf')), `${r.golpes.join(' ')}, golpes ${r.st.hits}, él queda ${r.fi}`);
  }
}
const vista = async (page, baja) => { await page.evaluate((b) => window.__gye.setView(b), baja); await until(page, baja ? () => window.__gye.lowView > 0.99 : () => window.__gye.lowView < 0.01, 180000); await page.waitForTimeout(800); };
const calle = async (page, size) => { await until(page, () => window.__gye.traffic.peds.some((q) => q.h && q.h.look.kind === 'man' && !q.dog), 90000); const s = await page.evaluate(() => window.__spot()); return check(size, 'hay un sitio despejado', !!s, s ? `a ${s.R} m` : ''); };
const pon = (page) => (d) => page.evaluate((d) => window.__rival(d, 0), d);
const listo = (page, size) => check(size, 'sin errores en la consola', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));

// a la misión: directo a la pelea (sin manejar hasta allá)
async function cafivas(size, tel) {
  const page = await abre(size, { tel, q: '?hora=16&mision=cafivas&calidad=media', w: 1440, h: 900 });
  await until(page, () => window.__gye.phone.threads.some((t) => t.who === 'baby' && t.offer), 60000);
  if (tel) await page.tap('#btn-phone'); else await page.keyboard.press('KeyP');
  await page.waitForTimeout(1500);
  if (tel) await page.tap('#phone [data-chat="baby"]'); else await page.keyboard.press('Enter');
  await until(page, () => document.querySelectorAll('#phone .ph-reply').length > 0, 8000); await page.waitForTimeout(800);
  if (tel) await page.tap('#phone [data-reply="0"]'); else await page.keyboard.press('Enter');
  check(size, 'empieza la misión', await until(page, () => { const a = window.__gye.missions.active; return a && a.m.steps[a.i] && a.m.steps[a.i].type === 'goto'; }, 120000));
  await page.waitForTimeout(3000);
  await page.evaluate(() => { const g = window.__gye, M = g.missions, p = M.places.sa, v = g.ownCar; v.pos.x = 2036; v.pos.z = p.z - 2; v.heading = Math.PI / 2; v.vel.x = v.vel.z = 0; v.sync(); g.player.pos.x = 2038; g.player.pos.z = p.z; });
  await page.waitForTimeout(6000);
  const pelea = async (i) => { await page.evaluate((i) => { const g = window.__gye, M = g.missions; M.active.veh = g.ownCar; if (i > 2) { g.fight.pl.hp = M.active.vida = 13; } M.active.i = i - 1; M.nextStep(); }, i); const ok = await until(page, () => window.__gye.fight.duel && !window.__gye.fight.duel.over, 30000); await page.waitForTimeout(1500); return ok; };
  for (const [i, cual] of [[2, 'pelado'], [4, 'amigo']]) {
    if (!check(size, `empieza la pelea con ${cual}`, await pelea(i))) { await shot(page, `${size}-${cual}-atascado.png`); continue; }
    await shot(page, `${size}-${cual}-pantalla.png`);
    // a cada movimiento, los dos vuelven a su sitio y enteros
    const pone = (d) => page.evaluate((d) => {
      const g = window.__gye, F = g.fight, D = F.duel, P = g.player, S = P.mesh.scale.x; if (!D || D.over) return null; window.__suelta();
      const p = window.__foe = D.p; window.__c = window.__c0 || (window.__c0 = { x: (P.pos.x + p.pos.x) / 2, z: (P.pos.z + p.pos.z) / 2 });
      F.pl.move = null; F.pl.st = null; F.pl.dash = null; F.pl.reposo = 0; F.pl.buf = ''; F.pl.hp = 13; D.hp = D.max; P.fightLayer().cut();
      P.pos.x = p.pos.x = window.__c.x; P.pos.z = window.__c.z - (d * S) / 2; p.pos.z = window.__c.z + (d * S) / 2; P.heading = Math.PI / 2; P.sync();
      Object.assign(p.fi, { st: 'fight', move: null, atkT: 9, age: 0, vx: 0, vz: 0, cubre: 0 });
      return { S, k: g.gente.k };
    }, d);
    // (en el duelo él puede cubrirse: aquí solo se mira que salga el movimiento, no si le entra)
    await movimientos(page, size, `${size}-${cual}`, tel ? 'joystick' : 'teclado', pone);
    const q = await page.evaluate(() => { const g = window.__gye, D = g.fight.duel; return { D: !!D, mis: g.missions.active && g.missions.active.i }; });
    check(size, `${cual}: la misión sigue en su paso`, q.mis === i, JSON.stringify(q));
    if (cual === 'pelado') { await vista(page, true); await pone(1.25); await page.waitForTimeout(1500); await shot(page, `${size}-${cual}-vista-baja-pantalla.png`); await vista(page, false); }
  }
  listo(page, size); await page.context().close();
}

if (parte === 'pc' || parte === 'raton') {
  const page = await abre(parte);
  if (parte === 'pc') { await page.keyboard.press('F1'); await page.waitForTimeout(600); await page.locator('text=Pelea, a pie').first().scrollIntoViewIfNeeded().catch(() => {}); await shot(page, 'pc-controles.png'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
  if (await calle(page, parte)) {
    // sin oponente, dos toques no hacen nada nuevo
    const m = MANDO[parte === 'pc' ? 'teclado' : 'raton'];
    const e0 = await page.evaluate(() => { const F = window.__gye.fight; return [F.stats.evasiones, window.__gye.player.pos.x]; });
    await m.doble(page, 'KeyD'); await page.waitForTimeout(1500);
    const e1 = await page.evaluate(() => { const F = window.__gye.fight; return [F.stats.evasiones, window.__gye.player.pos.x, !!F.foe]; });
    check(parte, 'sin pelea, dos toques no hacen nada nuevo', e1[0] === e0[0] && !e1[2] && Math.abs(e1[1] - e0[1]) < 1.5, JSON.stringify([e0, e1]));
    if (solo !== 'baja') await movimientos(page, parte, `${parte}-arriba`, parte === 'pc' ? 'teclado' : 'raton', pon(page));
    if (solo !== 'arriba') { await vista(page, true); await movimientos(page, parte, `${parte}-baja`, parte === 'pc' ? 'teclado' : 'raton', pon(page)); }
    if (parte === 'pc' && solo !== 'baja') {
      // el foco se suelta: al irse caminando y cuando él cae; después camina normal
      await vista(page, false); await page.evaluate(() => window.__rival(1.25, 0)); await enfocado(page);
      const c = await page.evaluate(() => window.__tecla('B')); const p = mira(page, '!F.foe', 90000, []); await tecla(page, c, 'keyDown'); const r = await p;
      check(parte, 'al irse caminando, lo suelta', r.t > 0.8 && r.t < 3, `a los ${r.t.toFixed(1)} s, a ${r.d1.toFixed(1)} m`);
      await until(page, () => window.__gye.player.speed > 3 && Math.abs(Math.abs(window.__gye.player.heading) - Math.PI) < 0.3, 30000);
      const s = await page.evaluate(() => { const P = window.__gye.player; return { v: P.speed, h: P.heading, fm: !!P.fMove }; }); await tecla(page, c, 'keyUp');
      check(parte, 'y camina como siempre', s.v > 3 && !s.fm && Math.abs(Math.abs(s.h) - Math.PI) < 0.4, JSON.stringify(s));
      // paredes: esquivando contra una pared no la atraviesa
      const w = await page.evaluate(async () => { const g = window.__gye, P = g.player; let malo = 0, n = 0; const f = window.__foe;
        for (let R = 5; R < 90 && n < 6; R += 3) for (let i = 0; i < 24 && n < 6; i++) { const a = (i * Math.PI) / 12, x = window.__c.x + Math.cos(a) * R, z = window.__c.z + Math.sin(a) * R; if (g.world.blocked(x, z, 0.6) || !g.world.blocked(x + Math.cos(a) * 1.4, z + Math.sin(a) * 1.4, 0.2)) continue;
          n++; window.__c = { ...window.__c, x, z }; const c0 = { ...window.__c }; window.__rival(1.1, a + Math.PI); g.fight.input.dash = null; const y = P.camYaw; const F = g.fight; F.threat = window.__foe; F.enfoca(0.016); F.pl.pide = { x: Math.cos(a), y: -Math.sin(a) }; F.pl.pideT = 1;
          await new Promise((r) => { let k = 0; const q = () => (++k > 14 ? r() : requestAnimationFrame(q)); requestAnimationFrame(q); }); if (g.world.blocked(P.pos.x, P.pos.z, 0.1)) malo++; void c0; void y; }
        return { n, malo, ev: g.fight.stats.evasiones }; });
      check(parte, 'esquivando contra una pared no la atraviesa', w.n > 0 && w.malo === 0, JSON.stringify(w));
    }
  }
  listo(page, parte);
}
if (parte === 'tel') {
  const page = await abre('tel', { tel: true });
  try { await page.evaluate(() => {}); if (await calle(page, 'tel')) { if (solo !== 'baja') await movimientos(page, 'tel', 'tel-arriba', 'joystick', pon(page)); if (solo !== 'arriba') { await vista(page, true); await movimientos(page, 'tel', 'tel-baja', 'joystick', pon(page)); } } } catch (e) { check('tel', 'termina', false, String(e)); }
  listo(page, 'tel');
}
if (parte === 'cafivas') { if (solo !== 'tel') await cafivas('cafpc', false); if (solo !== 'pc') await cafivas('caftel', true); }
if (parte === 'video') {
  // graba lo que dibuja el juego cuadro a cuadro (cada uno, 1/20 de segundo de juego) con el rótulo de lo que se aprieta
  const page = await abre('video', { w: 1280, h: 800 });
  if (await calle(page, 'video')) {
    await page.evaluate(() => {
      const g = window.__gye, look = g.look, real = look.render.bind(look), c2 = document.createElement('canvas'), x = c2.getContext('2d');
      window.__rec = null;
      look.render = (...a) => { const r = real(...a); if (window.__rec) { const c = g.renderer.domElement; c2.width = 960; c2.height = Math.round((960 * c.height) / c.width / 2) * 2; { const m = window.__corte; x.drawImage(c, (c.width * m) / 2, (c.height * m) * 0.62, c.width * (1 - m), c.height * (1 - m), 0, 0, c2.width, c2.height); } const t = window.__rotulo; if (t) { x.font = '700 30px system-ui, sans-serif'; const w = x.measureText(t).width; x.fillStyle = '#0b2233d9'; x.fillRect(24, c2.height - 78, w + 36, 54); x.fillStyle = '#fff'; x.fillText(t, 42, c2.height - 41); } window.__rec.push(c2.toDataURL('image/jpeg', 0.85)); } return r; };
      // guion: [cuadro, teclas que se aprietan, teclas que se sueltan, rótulo]. «R R» = dos toques hacia su derecha
      window.__corto = (pasos) => new Promise((res) => {
        window.__rec = []; let n = 0; const k = (code, up) => dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code, bubbles: true }));
        const cod = (q) => (q.length === 1 ? window.__tecla(q) : q), abajo = {};
        const f = () => {
          for (const p of pasos) if (p[0] === n) { if (p[3] !== undefined) window.__rotulo = p[3]; for (const q of p[2] || []) { k(abajo[q] || cod(q), true); delete abajo[q]; } for (const q of p[1] || []) { if (q[1] === '2') { const c = cod(q[0]); k(c); k(c, true); k(c); k(c, true); } else { const c = cod(q); abajo[q] = c; k(c); if (q.startsWith('Key')) k(c, true); } } }
          const q = window.__foe.fi; if (q) { q.age = 0; if (q.st === 'fight' && !q.move && !window.__pega) q.atkT = Math.max(q.atkT, 2); if (q.st !== 'ko' && n < pasos[pasos.length - 1][0] - 40) q.hp = 3; } g.fight.pl.hp = 5;
          if (n++ >= pasos[pasos.length - 1][0]) { const r = window.__rec; window.__rec = null; res(r); } else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      });
    });
    let n = 0; fs.mkdirSync(`${out}/cuadros`, { recursive: true });
    for (const baja of [true, false]) {
      await vista(page, baja); await page.evaluate(() => window.__rival(1.3, 0)); await page.waitForTimeout(2500);
      await page.evaluate((b) => { window.__corte = b ? 0.32 : 0; if (!b) Object.defineProperty(window.__gye.missions, 'camK', { get: () => 0.36, set() {}, configurable: true }); }, baja); await page.waitForTimeout(2500); // (desde arriba, con el acercamiento de Las Cafivas)
      const v = baja ? 'Vista baja' : 'Desde arriba';
      const guion = [[0, [], [], `${v} · siempre de frente`], [14, ['R'], [], 'De lado'], [50, [], ['R']], [54, ['L'], [], 'De lado'], [90, [], ['L'], ''], [100, ['R2'], [], 'Lado ×2 · evasión'], [122, ['L2'], [], 'Lado ×2 · evasión'], [144, ['R2', 'KeyU'], [], 'Lado ×2 + puñete · gancho lateral'], [176, ['L2', 'KeyU'], [], 'Lado ×2 + puñete · gancho lateral'], [212, ['B2'], [], 'Atrás ×2 · fuera de su alcance'], [240, ['F2'], [], 'Adelante ×2 · se acerca'], [262, ['B2'], [], ''], [276, ['F2', 'KeyU'], [], 'Adelante ×2 + puñete · puñete volador'], [310, ['B2'], [], ''], [326, ['F2', 'KeyI'], [], 'Adelante ×2 + patada · patada voladora'], [375]];
      const fr = await page.evaluate((s) => window.__corto(s), guion);
      for (const u of fr) fs.writeFileSync(`${out}/cuadros/${String(n++).padStart(5, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
    }
    check('video', 'cuadros grabados', n > 600, n);
    // cuánto cuesta la pelea por cuadro (ms de cálculo)
    const ms = await page.evaluate(() => new Promise((res) => { const F = window.__gye.fight, u = F.update.bind(F); let t = 0, n = 0; F.update = (dt) => { const a = performance.now(); u(dt); t += performance.now() - a; if (++n > 120) { F.update = u; res(t / n); } }; window.__rival(1.3, 0); }));
    check('video', 'la pelea pesa menos de 0.5 ms por cuadro', ms < 0.5, ms.toFixed(3) + ' ms');
  }
  listo(page, 'video');
}
fs.writeFileSync(`${out}/resultados-${parte}.json`, JSON.stringify(results, null, 1));
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
