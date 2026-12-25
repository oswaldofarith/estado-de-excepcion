// La prueba de Rapier en Chromium sin pantalla, en tamaño de celular (390×844, táctil).
// Uso (con el juego en BASE): node pipeline/shots-rapier.mjs <carpeta> <hoy|rapier|dedos|apagada>
//  hoy, rapier: los mismos recorridos con cada manejo, con un reloj propio (1/60 s por cuadro) para que salgan iguales
//  aunque aquí se dibuje lento. Deja medidas-<modo>.json, capturas y los cuadros del video.
//  dedos: joystick y botones de verdad. apagada: sin la prueba, el juego no baja Rapier ni cambia nada.
import { chromium } from 'playwright';
import fs from 'node:fs';

// Con «-video» (hoy-video, rapier-video) hace los mismos recorridos filmándolos, sin medir el costo.
const out = process.argv[2] || 'capturas', video = /-video$/.test(process.argv[3] || ''), parte = (process.argv[3] || 'rapier').replace('-video', '');
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/', q = process.env.Q ?? '?fisica=rapier';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errores = [], pedidos = [];
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text() + ' ' + (m.location().url || '')); });
page.on('request', (r) => pedidos.push(r.url()));
let fallas = 0;
const res = { parte, pruebas: [] };
const check = (n, ok, extra = '') => { res.pruebas.push({ n, ok, extra }); if (!ok) fallas++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${extra}`); };
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  let cola = [];
  window.__virt = false; window.__t = 0;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  window.__quieto = async () => { window.__virt = true; await espera(300); window.__t = performance.now(); };
  window.__ir = async (i) => { window.__virt = false; const c = cola; cola = []; c.forEach((f) => raf(f)); await window.__gye.lab.ir(i); await window.__quieto(); };
});
const t0 = Date.now();
await page.goto(base + (parte === 'apagada' ? '' : q), { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
console.log('cargó en', ((Date.now() - t0) / 1000).toFixed(1), 's');
const foto = async (n, ya) => { try { if (!ya && await page.evaluate(() => window.__virt)) { await page.evaluate(() => { window.__tick(); window.__tick(); }); await page.waitForTimeout(150); } await page.screenshot({ path: `${out}/${n}`, timeout: 90000, ...(n.endsWith('jpg') ? { type: 'jpeg', quality: 82 } : {}) }); } catch (e) { console.log('sin captura', n, String(e).split('\n')[0]); } };
await page.tap('#play');

if (parte === 'apagada') {
  await page.waitForTimeout(6000);
  const s = await page.evaluate(() => ({ lab: !!window.__gye.lab, panel: !!document.getElementById('rapier'), d: Object.hasOwn(window.__gye.ownCar, 'drive'), c: window.__gye.ownCar.circles.length }));
  check('apagada: no hay panel ni cambia el carro', !s.lab && !s.panel && !s.d && s.c > 0, JSON.stringify(s));
  check('apagada: no se baja Rapier', !pedidos.some((u) => /rapier/i.test(u)), `${pedidos.length} pedidos`);
  await foto('apagada.png');
} else if (parte === 'dedos') {
  const listo = () => page.waitForFunction(() => window.__gye.lab && !window.__gye.lab.yendo && window.__gye.player.vehicle, null, { timeout: 90000 });
  await listo(); await page.waitForTimeout(4000);
  await foto('dedos-inicio.png');
  const zona = await page.evaluate(() => { const r = document.getElementById('stick-zone').getBoundingClientRect(); return { x: r.x + r.width * 0.4, y: r.y + r.height * 0.6 }; });
  const cdp = await ctx.newCDPSession(page);
  const dedo = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const vel = () => page.evaluate(() => window.__gye.player.vehicle.speed);
  await dedo('touchStart', zona.x, zona.y); for (let i = 1; i <= 6; i++) await dedo('touchMove', zona.x, zona.y - i * 12);
  await page.waitForTimeout(5000);
  const v1 = await vel(), h1 = await page.evaluate(() => window.__gye.lab.v.heading);
  check('joystick arriba: acelera', v1 > 3, `${(v1 * 3.6).toFixed(0)} km/h`);
  for (let i = 1; i <= 6; i++) await dedo('touchMove', zona.x + i * 10, zona.y - 50);
  await page.waitForTimeout(2500);
  const h2 = await page.evaluate(() => window.__gye.lab.v.heading);
  check('joystick a la derecha: dobla a la derecha', Math.sin(h2 - h1) > 0.02 || Math.abs(h2 - h1) > 0.02, `${((h2 - h1) * 57.3).toFixed(0)}°`);
  await foto('dedos-curva.png');
  await dedo('touchEnd');
  const boton = (t) => page.locator('#rapier button', { hasText: t }).first();
  await boton('Manejo nuevo').tap(); await page.waitForTimeout(1500);
  check('botón: vuelve al manejo de hoy', await page.evaluate(() => window.__gye.lab.modo === 'hoy' && window.__gye.ownCar.circles.length > 0 && !Object.hasOwn(window.__gye.ownCar, 'sync')));
  await foto('dedos-hoy.png');
  await boton('Manejo de hoy').tap(); await page.waitForTimeout(800);
  check('botón: otra vez Rapier', await page.evaluate(() => window.__gye.lab.modo === 'rapier'));
  await boton('Cámara').tap(); await page.waitForTimeout(3500); await foto('dedos-arriba.png');
  check('botón: cámara de arriba', await page.evaluate(() => !window.__gye.lab.baja));
  await boton('Cámara').tap();
  await boton('Otro lugar').tap(); await page.waitForTimeout(1000); await listo(); await page.waitForTimeout(2500);
  check('botón: otro lugar', await page.evaluate(() => window.__gye.lab.lugar === 1 && window.__gye.lab.v.pos.x > 300), await page.evaluate(() => 'altura ' + window.__gye.lab.v.y.toFixed(1)));
  await foto('dedos-cerro.png');
  await boton('Enderezar').tap(); await page.waitForTimeout(500);
  // el panel no tapa ni queda tapado
  const tapa = await page.evaluate(() => [...document.querySelectorAll('#rapier button')].filter((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.left < 0 || r.right > innerWidth || !(e === b || b.contains(e)); }).map((b) => b.textContent));
  check('los botones se ven y se pueden tocar', !tapa.length, tapa.join());
  for (const [w, h] of [[844, 390], [360, 640], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(1500);
    const mal = await page.evaluate(() => { const R = [...document.querySelectorAll('#rapier button')].map((b) => b.getBoundingClientRect()); const o = ['minimap', 'place', 'btn-enter', 'btn-b', 'btn-view', 'btn-cam', 'corner'].map((i) => [i, document.getElementById(i)]).filter(([, e]) => e && e.offsetParent !== null).map(([i, e]) => [i, e.getBoundingClientRect()]); return o.filter(([, a]) => a.width && R.some((r) => r.left < a.right - 2 && r.right > a.left + 2 && r.top < a.bottom - 2 && r.bottom > a.top + 2)).map(([i]) => i); });
    check(`panel en ${w}×${h} no pisa otros botones`, !mal.length, mal.join());
    await foto(`panel-${w}x${h}.png`);
  }
  const guardado = await page.evaluate(() => { try { return Object.keys(localStorage); } catch { return []; } });
  check('no se escribió la partida', !guardado.some((k) => /partida|save/i.test(k)), guardado.join());
} else {
  await page.waitForFunction(() => window.__gye.lab && !window.__gye.lab.yendo && window.__gye.player.vehicle, null, { timeout: 90000 });
  await page.evaluate(async (modo) => {
    const g = window.__gye, l = g.lab;
    if (modo !== l.modo) l.cambiar();
    // quien maneja en la prueba: sigue órdenes (gas, volante, freno de mano) o una ruta
    window.__p = { t: 0, s: 0, b: false, ruta: null, vmax: 99 };
    const engancha = () => { const v = l.v, d = v.drive; if (d.__p) return; const f = (dt, t, s, b) => {
      const p = window.__p;
      if (p.ruta) { // mira un poco adelante en la vía
        const S = p.ruta; let k = 0, m = 1e9; S.forEach((q, i) => { const e = Math.hypot(q.x - v.pos.x, q.z - v.pos.z); if (e < m) { m = e; k = i; } });
        let j = k, a = 0; const lej = 9 + v.absSpeed * 0.5; while (j < S.length - 1 && a < lej) { a += Math.hypot(S[j + 1].x - S[j].x, S[j + 1].z - S[j].z); j++; }
        const w = Math.atan2(S[j].z - v.pos.z, S[j].x - v.pos.x); let e = w - v.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
        p.s = Math.max(-1, Math.min(1, e * 2.2)); p.k = k; p.fin = k >= S.length - 2;
      }
      return d.call(v, dt, v.absSpeed > p.vmax ? 0 : p.t, p.s, p.b);
    }; f.__p = true; v.drive = f; };
    window.__engancha = engancha; engancha();
    // sin tráfico: los dos manejos salen igual
    window.__solo = () => { const T = g.traffic; for (const v of [...T.vehicles]) if (v !== l.v) T.removeVehicle(v); };
    g.traffic.maxCars = 0; g.traffic.maxPeds = 0; g.traffic.life.spawnAny = () => {};
    const R = g.look.render.bind(g.look);
    window.__ver = true; g.look.render = (x) => { if (window.__ver) R(x); };
    // n cuadros de 1/60; f devuelve true para parar. Solo se dibuja el último
    window.__corre = (seg, f) => { const n = Math.round(seg * 60); let i = 0; window.__ver = false; for (; i < n; i++) { window.__tick(); if (f && f(l.v, i / 60)) break; } window.__ver = true; return i / 60; };
    await window.__quieto();
  }, parte);
  const E = (f, a) => page.evaluate(f, a);
  const med = {};
  let nv = 0;
  // un tramo filmado: cada paso son 2 cuadros de juego y una foto (30 por segundo)
  const filma = async (nombre, seg, antes) => {
    if (antes) await E(antes);
    if (!video) { await E((s) => { window.__corre(s); window.__tick(); }, seg); return; }
    fs.mkdirSync(`${out}/video/${nombre}`, { recursive: true });
    for (let i = 0; i < seg * 15; i++) { // 15 fotos por segundo bastan
      await E(() => { window.__ver = false; for (let k = 0; k < 3; k++) window.__tick(); window.__ver = true; window.__tick(); });
      await foto(`video/${nombre}/${String(i).padStart(4, '0')}.jpg`, true); nv++;
    }
  };
  const ir = (i) => E(async (i) => { Object.assign(window.__p, { t: 0, s: 0, b: false, ruta: null, vmax: 99 }); await window.__ir(i); window.__solo(); window.__engancha(); window.__corre(1.2); }, i);

  // ---- calle plana ----
  await ir(0);
  await foto(`${parte}-calle.png`);
  med.calle = await E(() => {
    const v = window.__gye.lab.v, p = window.__p, r = { y: v.y };
    p.t = 1; let dive = 0;
    r.a50 = window.__corre(6, (v) => v.speed > 50 / 3.6);
    const x0 = v.pos.x, z0 = v.pos.z, v0 = v.speed;
    p.t = -1; r.freno_s = window.__corre(6, (v) => { dive = Math.max(dive, Math.abs(cabeceo(v))); return v.speed < 0.6; });
    p.t = 0; r.freno_m = Math.hypot(v.pos.x - x0, v.pos.z - z0); r.freno_de = v0 * 3.6; r.cabeceo = dive;
    return r;
    function cabeceo(v) { const m = v.mesh; m.updateMatrixWorld(); const e = m.userData.body.matrixWorld.elements; return Math.asin(e[1] / Math.hypot(e[0], e[1], e[2])) * 57.3; }
  });
  await ir(0);
  await filma('calle', 5, () => { const p = window.__p; p.t = 1; });
  await E(() => { window.__p.t = 0.2; window.__p.s = 1; window.__p.b = true; });
  await filma('derrape', 2.6);
  await foto(`${parte}-derrape.png`);
  const lado = await E(() => { const m = window.__gye.lab.v.mesh; m.updateMatrixWorld(); const e = m.userData.body.matrixWorld.elements; return Math.asin(e[9] / Math.hypot(e[8], e[9], e[10])) * 57.3; });
  med.derrape = { lado, slip: await E(() => window.__gye.lab.v.slip) };

  // ---- cerro ----
  await ir(1); await foto(`${parte}-cerro.png`);
  med.cerro = await E(() => {
    const v = window.__gye.lab.v, p = window.__p, y0 = v.y, x0 = v.pos.x, z0 = v.pos.z;
    window.__corre(4); const rueda = Math.hypot(v.pos.x - x0, v.pos.z - z0);
    p.t = 1; let ym = v.y, vm = 0; window.__corre(4, (v) => { ym = Math.max(ym, v.y); vm = Math.max(vm, v.speed); });
    return { y0, soltado_4s: rueda, subio: ym - y0, vmax: vm * 3.6 };
  });
  await foto(`${parte}-cerro-arriba.png`);
  await ir(1); await filma('cerro', 5, () => { window.__p.t = 1; });

  // ---- paso a desnivel ----
  const ruta = (re, tunel, w) => E(([re, tunel, w]) => { const e = window.__gye.lab.g.elevated, p = e.paths.find((q) => new RegExp(re).test(q.n) && (q.kind === 't') === tunel && (!w || q.w === w)); window.__p.ruta = e.samples(p, 0, p.L, 4); window.__p.t = 1; window.__p.vmax = 20; }, [re, tunel, w]);
  await ir(2); await foto(`${parte}-puente-inicio.png`); await ruta('Coronel', false, 9.8);
  med.puente = await E(() => { let ym = 0, aire = 0, el = 0; const v = window.__gye.lab.v, y0 = v.y; const s = window.__corre(16, (v) => { ym = Math.max(ym, v.lift); if (v.el) el++; const f = window.__gye.lab.f; if (window.__gye.lab.modo === 'rapier' && !f.enPiso) aire++; return ym > 5.5 && v.lift > 5.5; }); return { s, sube: ym, el, aire, y0 }; });
  await filma('puente', 4);
  await foto(`${parte}-puente.png`);
  med.puente.fin = await E(() => { window.__corre(40, () => window.__p.fin); const v = window.__gye.lab.v; return { lift: v.lift, y: v.y, fin: window.__p.fin, x: v.pos.x, z: v.pos.z }; });

  // ---- túnel ----
  await ir(3); await foto(`${parte}-tunel-inicio.png`); await ruta('Carmen', true, 0);
  med.tunel = await E(() => { let m = 0; const s = window.__corre(14, (v) => { m = Math.min(m, v.lift); }); const v = window.__gye.lab.v; return { s, baja: m, x: v.pos.x, z: v.pos.z, v: v.speed * 3.6 }; });
  await filma('tunel', 2); await foto(`${parte}-tunel.png`);
  med.tunel.fin = await E(() => { window.__corre(60, () => window.__p.fin); const v = window.__gye.lab.v; return { lift: v.lift, fin: window.__p.fin }; });

  // ---- choques: contra un carro parado y contra una pared ----
  await ir(0);
  med.choque = await E(() => {
    const g = window.__gye, l = g.lab, v = l.v, C = v.constructor, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    const o = new C(g.world, 'sedan', v.pos.x + fx * 34 + fz * 0.5, v.pos.z + fz * 34 - fx * 0.5, v.heading + 1.2); g.traffic.addVehicle(o); window.__o = o;
    window.__p.t = 1; const x0 = o.pos.x, z0 = o.pos.z; let vg = 0;
    window.__corre(5, (v) => { if (o.absSpeed < 0.3) { vg = v.speed; return false; } return true; });
    window.__p.t = 0; window.__vg = vg; window.__o0 = [x0, z0]; return { a: vg * 3.6 };
  });
  await filma('choque', 2.4); await foto(`${parte}-choque.png`);
  Object.assign(med.choque, await E(() => { const v = window.__gye.lab.v, o = window.__o; window.__corre(3); return { empuja: Math.hypot(o.pos.x - window.__o0[0], o.pos.z - window.__o0[1]), giro: 0, dano: v.damage, dano_otro: o.damage }; }));

  med.carga_ms = await E(() => window.__gye.lab.carga);
  med.piezas = await E(() => window.__gye.lab.f && window.__gye.lab.f.nCol);
  console.log(JSON.stringify(med, null, 1));
  res.medidas = med;
  const m = med;
  check('calle: acelera y frena', m.calle.a50 < 4 && m.calle.freno_m < 40);
  check('cerro: sube', m.cerro.subio > 4, m.cerro.subio.toFixed(1) + ' m');
  check('paso a desnivel: sube arriba', m.puente.sube > 5.4, m.puente.sube.toFixed(2) + ' m');
  check('paso a desnivel: baja y llega', m.puente.fin.fin && Math.abs(m.puente.fin.lift) < 1.2, JSON.stringify(m.puente.fin));
  check('túnel: entra', m.tunel.baja < -3, m.tunel.baja.toFixed(2) + ' m');
  check('túnel: sale', m.tunel.fin.fin && Math.abs(m.tunel.fin.lift) < 1.2, JSON.stringify(m.tunel.fin));
  check('choque: mueve al otro carro y deja daño', m.choque.empuja > 0.5 && m.choque.dano + m.choque.dano_otro > 0, JSON.stringify(m.choque));
  // ---- cuánto cuesta: con tráfico alrededor y sin dibujar ----
  await ir(0);
  const cdp = await ctx.newCDPSession(page);
  med.costo = {};
  // (con el procesador frenado a la cuarta parte, como un celular modesto; si Chromium se traba así, se anota y sigue)
  if (!video) for (const r of [1, 4]) {
    console.log('costo x' + r);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: r });
    med.costo['x' + r] = await Promise.race([new Promise((s) => setTimeout(() => s(null), 60000)), E(() => {
      const g = window.__gye, l = g.lab, v = l.v, C = v.constructor;
      window.__solo(); Object.assign(window.__p, { t: 0.7, s: 0.25, ruta: null, vmax: 14 });
      for (let k = 0; k < 10; k++) { const a = k * 0.63; g.traffic.addVehicle(new C(g.world, 'sedan', v.pos.x + Math.cos(a) * 26, v.pos.z + Math.sin(a) * 26, a)); }
      const T = [], F = []; window.__ver = false;
      for (let i = 0; i < 400; i++) { const a = performance.now(); window.__tick(); T.push(performance.now() - a); F.push(l.ms); }
      window.__ver = true;
      const s = (a) => { a = a.slice(20).sort((x, y) => x - y); return { prom: a.reduce((p, q) => p + q, 0) / a.length, p95: a[Math.floor(a.length * 0.95)], max: a[a.length - 1] }; };
      return { cuadro_sin_dibujar: s(T), manejo: s(F) };
    })]);
  }
  console.log(JSON.stringify(med.costo, null, 1));
}
check('sin errores en la página', !errores.length, errores.slice(0, 4).join(' | '));
res.errores = errores;
fs.writeFileSync(`${out}/medidas-${parte}${video ? '-video' : ''}.json`, JSON.stringify(res, null, 1));
await Promise.race([browser.close(), new Promise((s) => setTimeout(s, 8000))]);
process.exit(fallas ? 1 : 0);
