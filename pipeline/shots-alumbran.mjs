// A quién alumbran los faros (src/faros.js), en Chromium sin pantalla: de noche, el carro detrás del tanquero Kodiak (en una
// calle empinada y en lo plano), frente a personas y motos, con un solo faro y con los faros del tráfico. Fotos desde arriba
// (como se juega) y con la cámara abajo, y medidas: cuánto más claro se ve cada cosa con los faros que sin ellos.
// El mismo script corre con la versión de antes para comparar.
// Uso: BASE=http://localhost:4173/ node pipeline/shots-alumbran.mjs <carpeta> <pc|tel> <antes|despues> <seco|mojado>
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', size = 'pc', fase = 'despues', piso = 'seco'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/', tel = size === 'tel', bien = fase === 'despues';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errores = [], res = { size, fase, piso, pruebas: [], medidas: {} };
let fallas = 0;
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text()); });
const num = (o) => JSON.stringify(o, (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x));
const check = (n, ok, extra = '') => { res.pruebas.push({ n, ok, extra }); if (!ok) fallas++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${extra}`); };
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  let cola = [];
  window.__virt = false; window.__t = 0;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = performance.now(); };
});
await page.goto(`${base}?en=53,-565&hora=21&calidad=media&cielo=nublado&lluvia=${piso === 'mojado' ? 'mojado' : 'no'}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo && window.__gye.manejo.R, null, { timeout: 60000 });
await page.waitForTimeout(2000);
const E = (f, a) => page.evaluate(f, a);
await E(async () => {
  const g = window.__gye, P = g.player;
  await window.__quieto();
  g.damage.off = true; g.police.crime = () => {};
  window.__p = { t: 0, s: 0, b: false };
  const R = g.look.render.bind(g.look);
  window.__ver = true; window.__baja = false;
  g.look.render = (x) => {
    const v = g.ownCar;
    if (window.__baja && v) {
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading), c = g.camera;
      c.position.set(v.pos.x - fx * 9, v.y + 3.6, v.pos.z - fz * 9); c.lookAt(v.pos.x + fx * 13, v.y + 0.4, v.pos.z + fz * 13); c.updateMatrixWorld();
    }
    if (window.__ver) R(x);
  };
  const up = P.update.bind(P);
  P.update = (dt) => {
    const v = P.vehicle; if (!v) return up(dt);
    const tenia = Object.hasOwn(v, 'drive'), d = v.drive, p = window.__p;
    v.drive = (h) => d.call(v, h, p.t, p.s, p.b);
    const mio = v.drive;
    try { up(dt); } finally { if (v.drive === mio) { if (tenia) v.drive = d; else delete v.drive; } }
  };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  window.__corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; window.__ver = false; for (; i < n; i++) { window.__tick(); if (i % 40 === 39) await espera(4); if (f && f(P.vehicle, i / 60)) break; } window.__ver = true; return i / 60; };
  window.__sube = (v) => { if (P.vehicle) { P.vehicle.driver = null; P.vehicle.vel.x = P.vehicle.vel.z = 0; } v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; };
  window.__nuevo = (tipo, x, z, h) => { const V = g.ownCar.constructor, v = new V(g.world, tipo, x, z, h); g.traffic.addVehicle(v); return v; };
  window.__tipo = (k) => { const T = Object.keys(g.CAR_TYPES); return T.includes(k) ? k : T.find((q) => q.startsWith(k)); };
  window.__pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.y = undefined; v.sync(); };
  window.__max = [g.traffic.maxCars, g.traffic.maxPeds];
  window.__solo = () => { const T = g.traffic, v0 = P.vehicle; T.maxCars = 0; T.maxPeds = 0; for (const v of [...T.vehicles]) if (v !== v0 && v !== g.ownCar) T.removeVehicle(v); };
}, null);
await E(() => {
  const g = window.__gye, T = g.traffic, V3 = g.THREE.Vector3;
  // lo que se queda puesto: vehículos [v, x, z, h] y personas [asa, x, z, h], en cada cuadro
  window.__fijos = []; window.__gente = [];
  const up = T.update.bind(T), y = g.suelo.groundY || g.suelo.heightAt;
  T.update = (dt, p) => { up(dt, p); for (const [v, x, z, h] of window.__fijos) window.__pon(v, x, z, h); for (const [a, x, z, h] of window.__gente) T.crowd.pose(a, x, g.suelo.heightAt(x, z) + 0.1, z, h); };
  window.__limpia = () => { for (const [v] of window.__fijos) T.removeVehicle(v); for (const [a] of window.__gente) T.crowd.remove(a); window.__fijos = []; window.__gente = []; };
  // un sitio frente al carro: f metros adelante, l al costado (derecha +)
  window.__frente = (f, l) => { const v = g.ownCar, c = Math.cos(v.heading), s = Math.sin(v.heading); return [v.pos.x + c * f - s * l, v.pos.z + s * f + c * l]; };
  window.__carro = (k, f, l, dh = 0) => { const [x, z] = window.__frente(f, l), h = g.ownCar.heading + dh, v = window.__nuevo(window.__tipo(k), x, z, h); window.__fijos.push([v, x, z, h]); return v; };
  let n = 0;
  window.__persona = (f, l, dh = Math.PI, kind = 'man') => { const [x, z] = window.__frente(f, l), a = T.crowd.add(g.gente3d.randomLook(Math.random, { kind })); if (a) window.__gente.push([a, x, z, g.ownCar.heading + dh]); n++; };
  const P = g.player, gl = g.renderer.getContext();
  // qué tan claro se ve un punto del mundo en la pantalla (promedio de un cuadrito), recién dibujado
  const claro = (q) => {
    const a = new V3(...q).project(g.camera), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, r = 5, x = Math.round((a.x * 0.5 + 0.5) * W), y = Math.round((a.y * 0.5 + 0.5) * H);
    if (a.z > 1 || x < r || y < r || x > W - r || y > H - r) return null;
    const px = new Uint8Array((2 * r + 1) ** 2 * 4); gl.readPixels(x - r, y - r, 2 * r + 1, 2 * r + 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; return s / (px.length / 4);
  };
  // con los faros prendidos y apagados: [prendidos, apagados] de cada punto
  window.__mide = (puntos) => {
    const o = {}, v = g.ownCar;
    for (const on of [true, false]) { v.lightsOut = !on; v.sync(); window.__tick(0.01); window.__tick(0.01); for (const k in puntos) (o[k] = o[k] || []).push(claro(puntos[k])); }
    v.lightsOut = false; v.sync(); return o;
  };
  window.__punto = (f, l, alto) => { const [x, z] = window.__frente(f, l); return [x, g.suelo.heightAt(x, z) + alto, z]; };
});
const foto = async (n, vistas = [false, true]) => {
  for (const baja of vistas) {
    try {
      await E((b) => { window.__baja = b; window.__ver = true; window.__tick(0.01); window.__tick(0.01); }, baja);
      await page.waitForTimeout(100);
      await page.screenshot({ path: `${out}/${size}-${n}-${baja ? 'baja' : 'arriba'}${piso === 'mojado' ? '-mojado' : ''}-${fase}.jpg`, timeout: 90000, type: 'jpeg', quality: 90 });
    } catch (e) { console.log('sin captura', n, String(e).split('\n')[0]); }
  }
  await E(() => { window.__baja = false; });
};
const veces = (m, k) => (m[k] && m[k][0] !== null && m[k][1] !== null ? m[k][0] / Math.max(1, m[k][1]) : NaN);
const mide = (pts, baja) => E(([pts, baja]) => { window.__baja = baja; const P = {}; for (const k in pts) P[k] = window.__punto(...pts[k]); const r = window.__mide(P); window.__baja = false; return r; }, [pts, baja]);
const espera = () => E(async () => { for (let i = 0; i < 10; i++) { await window.__corre(0.35); await new Promise((r) => setTimeout(r, 300)); } }); // que bajen los modelos 3D y se repartan
const sitio = (x, z, h) => E(async ([x, z, h]) => { const g = window.__gye; window.__limpia(); window.__solo(); Object.assign(window.__p, { t: 0, s: 0, b: true }); window.__pon(g.ownCar, x, z, h); await window.__corre(1.5); await new Promise((r) => setTimeout(r, 1200)); window.__pon(g.ownCar, x, z, h); await window.__corre(0.5); }, [x, z, h]);

const H0 = Math.atan2(-450 + 565, 24 - 53);
await E(() => window.__sube(window.__gye.ownCar));
// la calle más empinada de la ciudad
const cerro = await E(async () => {
  const g = window.__gye, H = g.suelo.heightAt; await g.hud.ruta.load(); const N = g.hud.ruta.net; let c = null;
  for (let e = 0; e < N.E; e++) for (let k = N.off[e]; k < N.off[e + 1] - 1; k++) {
    const x = N.pts[k * 2], z = N.pts[k * 2 + 1], x2 = N.pts[k * 2 + 2], z2 = N.pts[k * 2 + 3], L = Math.hypot(x2 - x, z2 - z); if (L < 45) continue;
    const p = (H(x + ((x2 - x) * 40) / L, z + ((z2 - z) * 40) / L) - H(x, z)) / 40; if (p < 0.12 && (!c || p > c[0])) c = [p, x, z, Math.atan2(z2 - z, x2 - x)];
  }
  return c;
});
console.log('subida', num(cerro));
const sitios = piso === 'seco' ? [['plano', 53, -565, H0], ['subida', cerro[1] + Math.cos(cerro[3]) * 4, cerro[2] + Math.sin(cerro[3]) * 4, cerro[3]]] : [['plano', 53, -565, H0]];
for (const [n, x, z, h] of sitios) {
  // el tanquero de la captura de Oswaldo
  await sitio(x, z, h);
  const L = await E(() => { const v = window.__carro('m_chevrolet_kodiak_tanquero', 9.5, 0.4); return [v.t.L, v.t.W, v.t.H, v.type]; });
  await espera();
  await foto(`tanquero-${n}`);
  const a = 9.5 - L[0] / 2, b = 9.5 + L[0] / 2;
  const m = await mide({ atras: [a + 0.1, 0.4, 1.5], piso_antes: [a - 1.2, 0, 0.1], piso_despues: [b + 2.5, 0.2, 0.1] }, true), arr = await mide({ piso_antes: [a - 1.2, 0, 0.1], piso_despues: [b + 2, 0.2, 0.1], costado: [9.5, L[1] / 2 + 0.9, 0.1] }, false);
  res.medidas[`tanquero ${n}`] = { L, abajo: m, arriba: arr }; console.log(`tanquero ${n}`, num({ L, m, arr }));
  if (bien) {
    check(`tanquero ${n}: la parte de atrás recibe la luz`, veces(m, 'atras') > 1.3, num(m));
    check(`tanquero ${n}: la luz del piso no sigue adelante del tanquero`, !(veces(arr, 'piso_despues') > 1.08), num(arr));
    check(`tanquero ${n}: la calle antes del tanquero sigue alumbrada`, veces(arr, 'piso_antes') > 1.2 || veces(m, 'piso_antes') > 1.2, num(arr));
  }
  // un carro claro, uno oscuro y una moto en vez del tanquero
  await sitio(x, z, h);
  await E(() => { window.__carro('taxi', 9, -1.6, 0.5); window.__carro('moto_', 7, 1.7); window.__carro('pol_', 17, 0.8, Math.PI); });
  await espera(); await foto(`carros-${n}`);
  // personas: de frente, de espaldas y de lado, y una detrás de otra
  await sitio(x, z, h);
  await E(() => { const q = Math.PI; window.__persona(6, -1.3, q, 'man'); window.__persona(7.5, 0.9, 0, 'woman'); window.__persona(10, -0.3, q * 0.5, 'man'); window.__persona(13, 2, q, 'woman'); window.__persona(12, -2.6, q, 'kid'); window.__persona(17, 0.4, q, 'man'); });
  await espera(); await foto(`personas-${n}`);
  const g = await mide({ cerca: [6, -1.3, 1.15], fuera: [7, 7, 0.1] }, true);
  res.medidas[`personas ${n}`] = g; console.log(`personas ${n}`, num(g));
  if (bien) check(`personas ${n}: reciben la luz`, veces(g, 'cerca') > 1.25, num(g));
}
// un solo faro, y roto del todo
await sitio(53, -565, H0);
await E(() => { const g = window.__gye, v = g.ownCar; window.__carro('m_chevrolet_kodiak_tanquero', 9.5, 0.4); g.damage.breakLights(v, v.mesh.userData.body, 'f', 1, 0); });
await espera(); await foto('un-faro');
await E(() => { const g = window.__gye, v = g.ownCar; g.damage.breakLights(v, v.mesh.userData.body, 'f', -1, 0); window.__tick(0.01); });
check('sin faros: no alumbra nada', await E(() => !window.__gye.ownCar.mesh.userData.beam.visible)); await foto('sin-faros', [true]);
// el tráfico de verdad, y cuánto cuesta dibujar
const tr = await E(async (h) => {
  const g = window.__gye, T = g.traffic, R = g.renderer.info, gl = g.renderer.getContext(), v0 = g.ownCar, px = new Uint8Array(4);
  window.__limpia(); [T.maxCars, T.maxPeds] = window.__max; window.__pon(v0, 53, -565, h); v0.lightsOut = false; v0.sync(); await window.__corre(12);
  window.__ver = true; for (let i = 0; i < 4; i++) { window.__tick(0.01); await new Promise((r) => setTimeout(r, 400)); }
  const med = (f, n) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); f(); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[n >> 1]; };
  const cuadro = med(() => { g.renderer.render(g.scene, g.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, 7);
  const con = med(() => { if (g.alumbra) g.alumbra(T, g.player, 1); g.renderer.render(g.scene, g.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, 7);
  const cpu = g.alumbra ? med(() => { for (let i = 0; i < 50; i++) g.alumbra(T, g.player, 1); }, 9) / 50 : 0;
  R.autoReset = false; R.reset(); window.__tick(0.01); const o = { autos: T.vehicles.filter((v) => v.driver !== null).length, gente: T.crowd.n, ms_dibujo: cuadro, ms_dibujo_con_faros: con, ms_cuenta: cpu, calls: R.render.calls, tri: R.render.triangles, texturas: R.memory.textures, programas: R.programs.length }; R.autoReset = true; return o;
}, H0);
res.medidas.trafico = tr; console.log('tráfico', num(tr)); if (bien) check('la cuenta de los faros es barata', tr.ms_cuenta < 1.5, num(tr));
await foto('trafico');
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
fs.writeFileSync(`${out}/${size}-${piso}-${fase}.json`, JSON.stringify(res, null, 1));
console.log(`${res.pruebas.length - fallas} de ${res.pruebas.length} pruebas bien`);
await browser.close();
process.exit(fallas ? 1 : 0);
