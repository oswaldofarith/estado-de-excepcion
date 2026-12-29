// Cojear después de un choque, en el juego de verdad: maneja, choca contra un bus, se baja, cojea, intenta correr, y a los
// 30 segundos vuelve a caminar y a correr. Deja las medidas, unas capturas con todo lo de la pantalla y los cuadros de un video.
// El juego se avanza cuadro por cuadro (como en shots-bajar.mjs), con teclas de verdad (pc) o el joystick y los botones (tel).
// Uso (con el juego en BASE): node pipeline/shots-cojera.mjs <carpeta> <pc|tel> [juego|lado|casos]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', tam = process.argv[3] || 'pc', parte = process.argv[4] || 'juego', tel = tam === 'tel';
fs.mkdirSync(`${out}/cuadros`, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1000, height: 625 } });
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const errores = [], res = [];
let fallas = 0;
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text() + ' ' + (m.location().url || '')); });
const check = (n, ok, extra = '') => { if (!ok) fallas++; const s = `${ok ? 'ok   ' : 'FALLA'} [${tam}] ${n} ${extra}`; res.push(s); console.log(s); };

await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window), reloj = performance.now.bind(performance);
  let cola = [];
  window.__virt = false; window.__t = 0;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  performance.now = () => (window.__virt && window.__t ? window.__t : reloj()); // las puertas van con este reloj
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = reloj(); };
});
await page.goto(base + '?en=53,-565&hora=10', { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
if (tel) await page.tap('#play'); else await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo && window.__gye.manejo.R, null, { timeout: 90000 }).catch(() => console.log('Rapier no cargó'));
await page.waitForTimeout(3000);
await page.evaluate(() => window.__quieto());
await page.evaluate((tel) => {
  const g = window.__gye, P = g.player, T = g.traffic, V = g.ownCar.constructor, el = g.renderer.domElement;
  const R = g.look.render.bind(g.look);
  window.__ver = false; g.look.render = (x) => { if (window.__ver) R(x); };
  T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {};
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const H = (window.__H = { t: 0, film: [] });
  // teclas (pc) o dedo en el joystick (tel): dir en la pantalla, y hacia arriba
  const zona = document.getElementById('stick-zone'), dedo = (tipo, x, y, id = 7, e = zona) => { e.setPointerCapture = () => {}; e.dispatchEvent(new PointerEvent(tipo, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch' })); };
  const TEC = { KeyW: 0, KeyS: 0, KeyA: 0, KeyD: 0 };
  let tocando = false;
  H.mueve = (x, y) => {
    if (!tel) { for (const [k, q] of [['KeyW', y > 0.3], ['KeyS', y < -0.3], ['KeyA', x < -0.3], ['KeyD', x > 0.3]]) if (!!TEC[k] !== q) { TEC[k] = q; dispatchEvent(new KeyboardEvent(q ? 'keydown' : 'keyup', { code: k, bubbles: true })); } return; }
    const r = zona.getBoundingClientRect(), cx = r.left + 95, cy = r.bottom - 110;
    if (!x && !y) { if (tocando) dedo('pointerup', cx, cy); tocando = false; return; }
    if (!tocando) dedo('pointerdown', cx, cy); tocando = true; dedo('pointermove', cx + x * 48, cy - y * 48); // (sin llegar al borde: 0,87)
  };
  H.correr = () => { if (tel) { const b = document.getElementById('btn-b'); dedo('pointerdown', 0, 0, 9, b); dedo('pointerup', 0, 0, 9, b); } else { dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft', bubbles: true })); } };
  H.accion = () => { if (tel) dedo('pointerdown', 0, 0, 9, document.getElementById('btn-enter')); else { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true })); } };
  const W = tel ? 390 : 800, HH = tel ? 844 : 500, lienzo = document.createElement('canvas'); lienzo.width = W; lienzo.height = HH; const x2 = lienzo.getContext('2d');
  // un cuadro del video: lo que se ve en el juego (cada 3 de los de 1/60) o, con lado, una cámara que lo acompaña de costado
  H.graba = (cam) => {
    if (cam) {
      const k = g.camera.clone(), s = P.mesh.scale.x, a = (cam.rumbo ?? P.heading) + cam.a, y = P.mesh.position.y; k.near = 0.2; k.far = 600; k.fov = 32; k.aspect = el.width / el.height; k.updateProjectionMatrix();
      k.position.set(P.pos.x + Math.cos(a) * cam.d * s, y + cam.y * s, P.pos.z + Math.sin(a) * cam.d * s); k.lookAt(P.pos.x, y + 0.92 * s, P.pos.z); g.renderer.render(g.scene, k);
    }
    x2.drawImage(el, 0, 0, W, HH); H.film.push(lienzo.toDataURL('image/jpeg', 0.8));
  };
  // avanza seg segundos; cada: graba uno de cada tantos cuadros (0 = no)
  H.corre = async (seg, { cada = 0, cam = null, f = null } = {}) => {
    const n = Math.round(seg * 60);
    for (let i = 0; i < n; i++) {
      const ve = cada && i % cada === cada - 1; window.__ver = !!ve && !cam; window.__tick(); window.__ver = false; H.t += 1 / 60;
      if (ve) { H.graba(cam); await espera(1); } else if (i % 40 === 39) await espera(3);
      if (f && f(i / 60)) break;
    }
    return H.film.length;
  };
  H.saca = () => H.film.splice(0, 30);
  H.pinta = () => { window.__ver = true; window.__tick(); window.__ver = false; };
  H.est = () => ({ t: +H.t.toFixed(2), cojo: +(P.mesh.userData.cojo || 0).toFixed(2), falta: +P.cojera.falta.toFixed(1), v: +P.speed.toFixed(2), k: g.gente.k, pie: !P.vehicle, aviso: g.hud.flashT > 0 ? g.hud.flashText : '', boton: document.getElementById('btn-b').textContent });
  H.escena = async (baja, vel = 17, lejos = 24) => {
    g.setView(baja);
    const h = Math.atan2(115, -29), c = Math.cos(h), s = Math.sin(h), v = g.ownCar, b = new V(g.world, 'bus_urbano', 53 + c * lejos, -565 + s * lejos, h + Math.PI / 2);
    for (const q of [...T.vehicles]) if (q !== v) T.removeVehicle(q);
    if (!T.vehicles.includes(v)) T.addVehicle(v); T.addVehicle(b);
    P.cojera.cura(); P.entering = P.leaving = null; b.driver = null; b.keep = v.keep = true; b.sync();
    v.pos.x = 53; v.pos.z = -565; v.heading = h; v.vel.x = c * vel; v.vel.z = s * vel; v.el = v.elQ = null; v.lift = 0; v.driver = 'player'; v.hit = null; v.sync();
    P.vehicle = v; P.mesh.visible = false; P.pos.x = v.pos.x; P.pos.z = v.pos.z; H.v = v; H.t = 0; H.d0 = v.damage || 0; H.imp = 0;
    const og = g.damage.onGolpe; g.damage.onGolpe = (a, imp, d) => { H.imp = Math.max(H.imp, +imp.toFixed(1)); og(a, imp, d); };
    H.gas = () => (tel ? H.mueve(c, -s) : H.mueve(0, 1)); H.gas();
    return { h };
  };
}, tel);
const E = (f, a) => page.evaluate(f, a);
let nf = 0;
const baja = async () => { for (;;) { const l = await E(() => window.__H.saca()); if (!l.length) return; for (const d of l) fs.writeFileSync(`${out}/cuadros/${parte}-${String(nf++).padStart(4, '0')}.jpg`, Buffer.from(d.split(',')[1], 'base64')); } };
const corre = async (seg, o = {}) => { for (let q = seg; q > 1e-6; q -= 1.5) { await E(([s, a]) => window.__H.corre(s, a), [Math.min(1.5, q), o]); await baja(); } };
const foto = async (n) => { await E(() => window.__H.pinta()); await page.screenshot({ path: `${out}/${tam}-${n}.jpg`, type: 'jpeg', quality: 88 }); };
const est = () => E(() => window.__H.est());
const log = (n, v) => { const s = `medida [${tam}] ${n}: ${JSON.stringify(v)}`; res.push(s); console.log(s); };

if (parte === 'juego') {
  // la vida del juego, con la vista baja: chocar, bajarse, cojear, intentar correr, curarse, correr
  await E(() => window.__H.escena(true)); await corre(0.2);
  await corre(2.2, { cada: 3 }); await E(() => window.__H.mueve(0, 0));
  const d = await E(() => ({ antes: window.__H.d0, ahora: window.__H.v.damage, vel: window.__H.v.absSpeed, golpe: !!window.__gye.player.cojera.golpe, imp: window.__H.imp })); log('choque', d);
  check('el choque a unos 60 km/h daña el carro y cuenta', d.ahora > d.antes && d.golpe, JSON.stringify(d));
  await E(() => { const v = window.__H.v; v.vel.x = v.vel.z = 0; }); await corre(0.5, { cada: 3 });
  await E(() => window.__H.accion()); await corre(1.6, { cada: 3 });
  const a = await est(); log('se bajó', a); check('se baja cojeando y se lo dice', a.pie && a.cojo > 0.95 && /golpeaste/.test(a.aviso), JSON.stringify(a)); await foto('1-se-baja');
  await E(() => window.__H.mueve(0, -1)); await corre(1.2, { cada: 3 }); // se aleja del bus
  if (!tel) { await E(() => window.__H.mueve(0, 1)); }
  await corre(5, { cada: 3 }); await foto('2-cojea');
  await E(() => window.__H.correr()); await corre(0.4, { cada: 3 }); const b = await est(); log('pide correr', b); await foto('3-no-puede-correr');
  check('pide correr y no corre; se lo dice', /no puedes correr/.test(b.aviso) && b.boton === 'Correr' && b.v < 3.65 * b.k, JSON.stringify(b));
  await corre(1.5, { cada: 3 });
  const c0 = await est(); check('sigue cojeando, más lento que caminando', c0.cojo > 0.99 && c0.v < 3.6 * c0.k * 0.7, JSON.stringify(c0));
  await E(() => window.__H.mueve(0, 0)); await corre(1.5, { cada: 3 }); await foto('4-parado');
  const q = await est(); await corre(Math.max(0, q.falta - 4)); await E(() => window.__H.mueve(0, 1));
  await corre(5.5, { cada: 3 }); const e = await est(); log('a los 30 s', e); await foto('5-curado');
  check('a los 30 segundos camina normal', e.falta === 0 && e.cojo === 0 && Math.abs(e.v - 3.6 * e.k) < 0.4, JSON.stringify(e));
  await E(() => window.__H.correr()); await corre(3, { cada: 3 }); const r = await est(); log('corre', r); await foto('6-corre');
  check('y ya puede correr', r.v > 7 * r.k, JSON.stringify(r));
}
if (parte === 'lado') {
  // la cojera de cerca, de costado y de frente, y para comparar caminando normal
  await E(() => window.__H.escena(false)); await corre(2); await E(() => { window.__H.mueve(0, 0); const v = window.__H.v; v.vel.x = v.vel.z = 0; }); await corre(0.4); await E(() => window.__H.accion()); await corre(1.6); log('choque', await E(() => ({ imp: window.__H.imp, ...window.__H.est() })));
  await E(() => { const T = window.__gye.traffic; for (const q of [...T.vehicles]) T.removeVehicle(q); const P = window.__gye.player; P.pos.x = 53; P.pos.z = -565; P.gy = null; P.cojera.falta = 30; });
  await E(() => window.__H.mueve(0.35, 1)); await corre(1.5);
  for (const [cam, seg] of [[{ a: Math.PI / 2, d: 5.4, y: 0.95 }, 3], [{ a: 0.35, d: 5.4, y: 1 }, 3], [{ a: Math.PI - 0.5, d: 5.6, y: 1.3 }, 3]]) await corre(seg, { cada: 2, cam });
  await E(() => window.__H.mueve(0, 0)); await corre(0.6); await corre(1.5, { cada: 2, cam: { a: 0.6, d: 5.2, y: 1 } });
  await E(() => { window.__gye.player.cojera.cura(); }); await corre(1); await E(() => window.__H.mueve(0.35, -1)); await corre(1.5); await corre(3, { cada: 2, cam: { a: Math.PI / 2, d: 5.4, y: 0.95 } });
}
if (parte === 'casos') {
  // desde arriba, saltar, pelear, cubrirse, subirse a otro carro y que lo detengan
  await E(() => window.__H.escena(false)); await corre(2); await E(() => { window.__H.mueve(0, 0); const v = window.__H.v; v.vel.x = v.vel.z = 0; }); await corre(0.4); await E(() => window.__H.accion()); await corre(1.6); log('choque', await E(() => ({ imp: window.__H.imp, ...window.__H.est() })));
  await E(() => window.__H.mueve(0, -1)); await corre(1.5); await foto('7-arriba'); await E(() => window.__H.mueve(0, 0)); await corre(0.5);
  await E(() => window.__gye.player.jump()); await corre(0.35); await foto('8-salta'); await corre(1.5);
  await E(() => { window.__gye.setView(true); }); await corre(1.5);
  await E(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY', bubbles: true }))); await corre(0.6); await foto('9-se-cubre');
  await E(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyY', bubbles: true }))); await corre(0.4);
  await E(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU', bubbles: true }))); await corre(0.25); await foto('10-pega'); await corre(1.5);
  await E(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyU', bubbles: true })));
  let a = await est(); check('después de saltar, cubrirse y pegar, sigue cojeando', a.cojo > 0.99 && a.falta > 5, JSON.stringify(a));
  await E(() => { const P = window.__gye.player, v = window.__H.v, c = Math.cos(v.heading), s = Math.sin(v.heading), z = v.t.W / 2 + 1.6; P.pos.x = v.pos.x - s * z; P.pos.z = v.pos.z + c * z; P.gy = null; P.sync(); }); await corre(0.3);
  await E(() => window.__gye.player.toggleCar(true)); await corre(0.9); await foto('11-se-sube'); await corre(6);
  a = await E(() => ({ dentro: !!window.__gye.player.vehicle, falta: window.__gye.player.cojera.falta })); check('se sube al carro cojeando', a.dentro, JSON.stringify(a));
  await E(() => window.__gye.player.toggleCar()); await corre(1.6); a = await est(); check('al volver a bajar le queda el resto', a.pie && a.falta > 0 && a.falta < 20 && a.cojo > 0.9, JSON.stringify(a));
  await E(() => window.__gye.police.bust(window.__gye.player)); await corre(1); a = await est(); check('detenido: queda sano', a.falta === 0 && a.cojo === 0, JSON.stringify(a));
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | ').slice(0, 900));
fs.writeFileSync(`${out}/${tam}-${parte}-resumen.txt`, res.join('\n') + '\n');
await browser.close();
process.exit(fallas ? 1 : 0);
