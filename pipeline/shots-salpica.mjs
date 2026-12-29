// El agua de los charcos en un Chromium sin pantalla (WebGL por software), con el juego de verdad: se comprueba que el
// shader del piso y el juego ven el charco en el mismo punto, que tu carro y los del tráfico tiran agua a los lados, y se
// guardan varios momentos de la salpicada, de día y de noche, en computadora o en celular.
// El juego se detiene y avanza cuadro por cuadro (1/60 s), para que las capturas muestren cada momento.
// Uso: BASE=http://localhost:4173/ PANTALLA=pc|tel MOMENTO=dia|noche COSA=mio|trafico|calle node pipeline/shots-salpica.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';
import { CHARCO_HASH_GLSL, charcoEn } from '../src/charcos.js';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const size = process.env.PANTALLA || 'pc', noche = process.env.MOMENTO === 'noche', cosa = process.env.COSA || 'todo', mom = noche ? 'noche' : 'dia', tel = size === 'tel';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size} ${mom}] ${n} ${x}`); };
const VIEWS = { pc: { viewport: { width: 1440, height: 900 } }, tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const toca = (c) => cosa === 'todo' || cosa === c;
const ctx = await browser.newContext(VIEWS[size]);
const page = await ctx.newPage();
// una computadora de verdad tiene más núcleos que esta: con pocos, el juego la trata como un teléfono
if (!tel) await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
// si se queda trabada, dice en qué paso iba y qué estaba corriendo el juego, en vez de colgarse
const t0 = Date.now(); let paso = 'abrir';
const va = (p) => { paso = p; console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s) ${p}`); };
const cdp = await ctx.newCDPSession(page); await cdp.send('Debugger.enable');
const fuentes = new Map(); cdp.on('Debugger.scriptParsed', (e) => fuentes.set(e.scriptId, e.url));
const pila = () => new Promise((si) => {
  const fin = setTimeout(() => si(['(el navegador no contesta)']), 15000);
  cdp.once('Debugger.paused', async (e) => { clearTimeout(fin); await cdp.send('Debugger.resume').catch(() => {}); si(e.callFrames.slice(0, 14).map((f) => `${f.functionName || '?'} ${(fuentes.get(f.location.scriptId) || '').split('/').pop()}:${f.location.lineNumber + 1}:${f.location.columnNumber + 1}`)); });
  cdp.send('Debugger.pause').catch(() => {});
});
setTimeout(async () => {
  console.log(`FALLA [${size} ${mom}] se trabó en: ${paso}`);
  for (let i = 0; i < 4; i++) { console.log(`pila ${i}: ` + (await pila()).join(' < ')); await new Promise((q) => setTimeout(q, 3000)); }
  process.exit(1);
}, 9 * 60000).unref();
const waitFor = async (fn, arg = null, ms = 60000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// ---------- una recta de la calle Boyacá, en el Centro, y su charco más grande ----------
const A = { x: -59.5, z: -79.4 }, H = 1.80941, F = [Math.cos(H), Math.sin(H)];
const WET = noche ? 1 : 0.85;
const sitio = (d, o) => [A.x + F[0] * d - F[1] * o, A.z + F[1] * d + F[0] * o];
let mejor = null;
for (let o = -2.5; o <= 2.5; o += 0.5) for (let d = 170; d < 205; d++) {
  let s = 0; for (let a = 0; a < 10; a++) for (const w of [-0.8, 0.8]) s += charcoEn(...sitio(d + a, o + w), WET);
  if (!mejor || s > mejor.s + 0.01) mejor = { s, d, o };
}
console.log('charco elegido', JSON.stringify(mejor));

await page.goto(`${base}?en=${sitio(mejor.d - 14, mejor.o).map((v) => v.toFixed(1)).join(',')}&hora=${noche ? 21 : 13}&lluvia=${noche ? 'si' : 'mojado'}&cielo=nublado&calidad=${tel ? 'media' : 'alta'}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
va('entrar'); if (tel) await page.tap('#play'); else await page.click('#play');
await waitFor(() => document.getElementById('start').classList.contains('hidden'), null, 8000);
va('cargar la ciudad'); await waitFor(() => window.__gye.world.pending === 0, null, 120000);
va('asentar'); await page.waitForTimeout(6000);

// ---------- el charco del shader y el del juego ----------
if (toca('calle')) {
  const N = 64, pts = [];
  let k = 4711; const r = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N * N; i++) pts.push((r() - 0.5) * 3e4, (r() - 0.5) * 3e4);
  const px = await page.evaluate(({ glsl, pts, N, wet }) => {
    const { THREE: T, renderer: R } = window.__gye;
    const d = new Float32Array(N * N * 4); for (let i = 0; i < N * N; i++) { d[i * 4] = pts[i * 2]; d[i * 4 + 1] = pts[i * 2 + 1]; }
    const tx = new T.DataTexture(d, N, N, T.RGBAFormat, T.FloatType); tx.needsUpdate = true;
    const m = new T.ShaderMaterial({ uniforms: { t: { value: tx }, w: { value: wet } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D t; uniform float w;\n${glsl}\nvoid main(){ vec2 p = texelFetch(t, ivec2(gl_FragCoord.xy), 0).xy; gl_FragColor = vec4(gyeCharco(p, w), 0.0, 0.0, 1.0); }` });
    const rt = new T.WebGLRenderTarget(N, N), s = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q);
    R.setRenderTarget(rt); R.render(s, new T.Camera()); const o = new Uint8Array(N * N * 4); R.readRenderTargetPixels(rt, 0, 0, N, N, o); R.setRenderTarget(null);
    return Array.from(o).filter((_, i) => i % 4 === 0);
  }, { glsl: CHARCO_HASH_GLSL, pts, N, wet: WET });
  let peor = 0, malos = 0, con = 0;
  for (let i = 0; i < N * N; i++) { const js = charcoEn(pts[i * 2], pts[i * 2 + 1], WET), e = Math.abs(js - px[i] / 255); peor = Math.max(peor, e); if (e > 0.12) malos++; if (js > 0.5) con++; }
  check('el piso y el juego ven los charcos en los mismos puntos', malos <= 4 && con > 500, `${N * N} puntos, ${con} con charco, ${malos} distintos, peor ${peor.toFixed(3)}`);
}

// ---------- detener el juego: de aquí en adelante avanza cuando se le pide ----------
va('detener el juego'); await page.evaluate(({ tel }) => {
  const g = window.__gye;
  g.daynight.update = () => g.daynight.apply();
  window.__real = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => { window.__cuadro = f; return 0; };
  window.__ahora = performance.now();
  window.__ver = null;
  const dib = g.look.render.bind(g.look);
  g.look.render = (x) => { if (window.__dibuja) dib(x); };
  // n cuadros de 1/60 s; solo se dibuja el último (o ninguno: dibujar es lo que más tarda aquí)
  window.__pasa = (n, ver = true) => { for (let i = 0; i < n; i++) { window.__dibuja = ver && i === n - 1; const f = window.__cuadro; window.__ahora += 1000 / 60; f(window.__ahora); } };
  // una cámara libre sobre lo que se ve: relativa a un vehículo (adelante, costado, alto)
  window.__camara = (v, [a, b, h], [ta, tb, th], fov) => {
    const T = g.THREE, c = Math.cos(v.heading), s = Math.sin(v.heading), P = (u, w) => [v.pos.x + c * u - s * w, v.pos.z + s * u + c * w];
    const cam = new T.PerspectiveCamera(fov, innerWidth / innerHeight, 0.1, 3000), [x, z] = P(a, b), [tx, tz] = P(ta, tb);
    cam.position.set(x, v.y + h, z); cam.lookAt(tx, v.y + th, tz);
    const u = g.salpica.mat.uniforms.uPx, u0 = u.value; u.value = g.renderer.domElement.height / (2 * Math.tan((fov * Math.PI) / 360));
    g.renderer.render(g.scene, cam); u.value = u0;
    return g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  };
  window.__limpia = () => { const p = g.player; for (const o of g.traffic.vehicles.slice()) if (o !== p.vehicle && o !== g.ownCar && !o.__prueba) g.traffic.removeVehicle(o); for (const o of g.traffic.vehicles.slice()) if (o.__prueba) g.traffic.removeVehicle(o); };
  void tel;
}, { tel });
await waitFor(() => !!window.__cuadro);
const pasa = (n) => page.evaluate((n) => window.__pasa(n), n).catch((e) => { throw e; });
const foto = async (name) => { await page.screenshot({ path: `${out}/${size}-${mom}-${name}.jpg`, type: 'jpeg', quality: 90, timeout: 120000 }).catch((e) => console.log('sin captura', name, String(e).split('\n')[0])); };
const cerca = async (name, cual, cam, mira, fov = 42) => {
  const d = await page.evaluate(([cual, cam, mira, fov]) => window.__camara(cual === 'mio' ? window.__gye.player.vehicle : window.__v, cam, mira, fov), [cual, cam, mira, fov]);
  fs.writeFileSync(`${out}/${size}-${mom}-${name}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
};

// ---------- con su carro ----------
if (toca('mio')) {
  va('subir a su carro');
  await page.evaluate(() => { const g = window.__gye, c = g.ownCar, p = g.player; window.__limpia(); if (c) { p.pos.x = c.pos.x - Math.sin(c.heading) * -1.8; p.pos.z = c.pos.z + Math.cos(c.heading) * -1.8; } });
  await pasa(3);
  await page.evaluate(() => { const p = window.__gye.player; if (!p.vehicle) p.toggleCar(); });
  for (let k = 0; k < 40 && !(await page.evaluate(() => !!window.__gye.player.vehicle && !window.__gye.player.vehicle.boarding)); k++) await pasa(15);
  const r = await page.evaluate(() => { const g = window.__gye; return { mio: g.player.vehicle === g.ownCar, tipo: g.player.vehicle && g.player.vehicle.type }; });
  check('va en su carro', r.mio, r.tipo);
  const lleva = (d, sp) => page.evaluate(([x, z, h, sp]) => {
    const g = window.__gye, p = g.player, v = p.vehicle; window.__limpia();
    v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = Math.cos(h) * sp; v.vel.z = Math.sin(h) * sp; p.pos.x = x; p.pos.z = z;
    g.salpica.cuenta.total = 0;
  }, [...sitio(d, mejor.o), H, sp]);
  va('acomodar la cámara');
  await lleva(mejor.d - 16, 0); await pasa(150);
  const agua = {};
  for (const [nom, sp, atras] of [['lento', 2.2, 4], ['rapido', 17, 12]]) {
    await lleva(mejor.d - atras, sp); await pasa(1);
    await page.keyboard.down('KeyW').catch(() => {});
    const llega = await page.evaluate(([x, z, fx, fz, sp]) => {
      const g = window.__gye, v = g.player.vehicle; let n = 0;
      // hasta que la llanta de adelante entra al charco, sin pasarse de velocidad
      for (; n < 400; n++) {
        if (v.absSpeed > sp * 1.1) { const k = sp / v.absSpeed; v.vel.x *= k; v.vel.z *= k; }
        window.__pasa(1, false); if ((v.pos.x - x) * fx + (v.pos.z - z) * fz > -1.6) break;
      }
      return { n, v: v.absSpeed, total: g.salpica.cuenta.total };
    }, [...sitio(mejor.d, mejor.o), ...F, sp]);
    console.log(nom, JSON.stringify(llega));
    const momentos = nom === 'lento' ? [40] : [3, 9, 12, 18, 24];
    let i = 0;
    for (const m of momentos) {
      await page.evaluate(([m, sp]) => { const v = window.__gye.player.vehicle; for (let k = 0; k < m; k++) { if (v.absSpeed > sp * 1.1) { const q = sp / v.absSpeed; v.vel.x *= q; v.vel.z *= q; } window.__pasa(1, k === m - 1); } }, [m, sp]);
      i++;
      await foto(`mio-${nom}-${i}-juego`);
      if (nom === 'lento' || i < 5) await cerca(`mio-${nom}-${i}-lado`, 'mio', tel ? [7, 7.5, 3.2] : [6.5, 6, 2.1], [0, 0, 0.6], tel ? 60 : 45);
      if (i === 2) await cerca(`mio-${nom}-${i}-arriba`, 'mio', [-3, 0.01, tel ? 26 : 16], [0, 0, 0], 45);
      if (i === 3) await cerca(`mio-${nom}-${i}-frente`, 'mio', [tel ? 14 : 11, 1.2, 1.5], [0, 0, 0.8], tel ? 52 : 40);
    }
    await page.keyboard.up('KeyW').catch(() => {});
    agua[nom] = await page.evaluate(() => window.__gye.salpica.cuenta.total);
  }
  check('su carro salpica al pisar el charco a 60 km/h, y despacio casi nada', agua.rapido > 120 && agua.lento < agua.rapido * 0.35, JSON.stringify(agua));
  // se detiene: el agua se va
  // (el tráfico que va llegando también salpica: se quita en cada cuadro, para ver solo el agua de su carro)
  const queda = await page.evaluate(() => { const g = window.__gye, v = g.player.vehicle; v.vel.x = v.vel.z = 0; let n = 0; for (; n < 130 && g.salpica.mesh.visible; n++) { window.__limpia(); window.__pasa(1, false); } window.__pasa(1); return n; });
  check('al parar, el agua desaparece', queda < 110, `en ${(queda / 60).toFixed(2)} s`);
}

// ---------- los del tráfico ----------
const tipos = await page.evaluate(() => { const K = Object.keys(window.__gye.CAR_TYPES); return { carro: 'm_kia_soluto', bus: K.includes('bus_urbano') ? 'bus_urbano' : 'metro', mototaxi: 'mototaxi', moto: K.find((k) => k.startsWith('moto_')) }; });
for (const [nom, type] of toca('trafico') ? Object.entries(tipos) : []) {
  // el jugador mira desde la vereda; el vehículo lo maneja el tráfico, por la misma recta
  const r = await page.evaluate(async ([type, x, z, h, px, pz]) => {
    const g = window.__gye, p = g.player, own = g.ownCar, V = own.constructor;
    window.__limpia();
    if (p.vehicle) { const v = p.vehicle; v.vel.x = v.vel.z = 0; v.pos.x = px; v.pos.z = pz; v.sync(); }
    p.pos.x = px; p.pos.z = pz;
    let v = null;
    for (let k = 0; k < 60 && !v; k++) { try { v = new V(g.world, type, x, z, h); } catch (e) { window.__err = String(e); await new Promise((q) => window.__real(q)); await new Promise((q) => setTimeout(q, 500)); } }
    if (!v) return window.__err;
    v.__prueba = true; v.keep = true; v.driver = 'ai'; v.ai = { speed: 13, stuck: 0 };
    v.pilot = (o, dt) => { const s = 13; o.vel.x = Math.cos(h) * s; o.vel.z = Math.sin(h) * s; o.pos.x += o.vel.x * dt; o.pos.z += o.vel.z * dt; o.sync(); return true; };
    g.traffic.addVehicle(v); window.__v = v; g.salpica.cuenta.total = 0;
    return 'ok';
  }, [type, ...sitio(mejor.d - 24, mejor.o), H, ...sitio(mejor.d + 19, mejor.o - 3)]);
  if (r !== 'ok') { check(`${nom} del tráfico`, false, r); continue; }
  for (let k = 0; k < 6; k++) await pasa(12); // (que alcance a cargar su modelo de cerca)
  const lar = await page.evaluate(() => window.__v.t.L);
  await page.evaluate(([x, z, fx, fz, a]) => { const v = window.__v; for (let n = 0; n < 200 && (v.pos.x - x) * fx + (v.pos.z - z) * fz < a; n++) window.__pasa(1, false); window.__pasa(1); }, [...sitio(mejor.d, mejor.o), ...F, 6 - lar * 0.31]);
  const k = Math.max(1, lar / 5);
  await foto(`trafico-${nom}-juego`);
  await cerca(`trafico-${nom}-lado`, 'v', [6 * k, -6.5 * k, 2.2 * k], [lar * 0.1, 0, 0.7 * k], tel ? 66 : 45);
  await pasa(10);
  await cerca(`trafico-${nom}-despues`, 'v', [-7 * k, -5.5 * k, 2.4 * k], [0, 0, 0.6 * k], tel ? 66 : 45);
  const n = await page.evaluate(() => window.__gye.salpica.cuenta.total);
  check(`${nom} del tráfico (${type}) salpica`, n > 25, `${n} chorritos`);
}

// ---------- la calle de siempre, sin preparar nada: el tráfico salpica solo, y cuánto cuesta ----------
if (toca('calle')) {
  await page.evaluate(() => { window.__limpia(); window.__gye.salpica.cuenta.total = 0; const S = window.__gye.salpica, u = S.update.bind(S); window.__ms = []; S.update = (...a) => { const t = performance.now(); u(...a); window.__ms.push(performance.now() - t); }; });
  // cuántas veces hubo un vehículo andando sobre un charco cerca (contado aparte): el tráfico vuelve a salir de lejos y a
  // veces lo para un semáforo, así que se espera a que pase alguno, hasta un minuto y medio de juego
  const paso = { cerca: 0, sobre: 0, seg: 0 };
  for (let k = 0; k < 180 && (k < 30 || paso.sobre < 3); k++) {
    await pasa(30); paso.seg += 0.5;
    const vs = await page.evaluate(() => { const g = window.__gye, p = g.player.pos; return { wet: g.lluvia.wet, l: g.traffic.vehicles.filter((v) => v.absSpeed > 4 && Math.abs(v.lift || 0) < 0.3 && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 70).map((v) => [v.pos.x, v.pos.z]) }; });
    paso.cerca += vs.l.length; paso.sobre += vs.l.filter(([x, z]) => charcoEn(x, z, vs.wet) > 0.5).length;
  }
  console.log('tráfico cerca', JSON.stringify(paso));
  const r = await page.evaluate(() => { const g = window.__gye, m = window.__ms.sort((a, b) => a - b); return { total: g.salpica.cuenta.total, carros: g.traffic.vehicles.length, media: m.reduce((a, b) => a + b, 0) / m.length, p95: m[Math.floor(m.length * 0.95)], cuadros: m.length }; });
  check('en la calle, sin preparar nada, el tráfico salpica solo', paso.sobre > 0 && r.total > 20, JSON.stringify(r));
  check('calcularlo cuesta menos de medio milisegundo por cuadro', r.media < 0.5, `${r.media.toFixed(3)} ms`);
  await foto('calle-juego');
  // lo que cuesta dibujarla: el mismo cuadro con y sin el agua (aquí, sin tarjeta de video)
  const c = await page.evaluate(() => {
    const g = window.__gye, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4), S = g.salpica;
    const una = (con) => { S.mesh.visible = con; const t = performance.now(); R.render(g.scene, g.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    const med = (con) => { const a = []; for (let i = 0; i < 9; i++) a.push(una(con)); return a.sort((x, y) => x - y)[4]; };
    una(false); const calls = () => R.info.render.calls;
    const sin = med(false), c0 = calls(), con = med(true), c1 = calls();
    return { sin: +sin.toFixed(1), con: +con.toFixed(1), dibujos: c1 - c0, vivos: S.mesh.geometry.instanceCount };
  });
  console.log('dibujar', JSON.stringify(c));
  check('el agua es una sola llamada de dibujo', c.dibujos <= 1, `${c.dibujos}`);
}
check('sin errores en la consola', errors.length === 0, errors.slice(0, 4).join(' | '));
await browser.close();
process.exit(fails ? 1 : 0);
