// La luz de los faros sobre la calle (src/haz.js), en Chromium sin pantalla: acelera, suelta, frena y dobla de noche, en lo
// plano, en un paso a desnivel y en una calle empinada, y mira que el haz no se hunda bajo la calle. Fotos desde arriba
// (como se juega) y con la cámara abajo, detrás del carro. El mismo script corre con la versión de antes para comparar.
// Uso: BASE=http://localhost:4173/ node pipeline/shots-faros.mjs <carpeta> <pc|tel> <antes|despues> <seco|mojado>
// El reloj es propio (1/60 s por cuadro), como en shots-manejo.mjs: sale igual aunque aquí se dibuje lento.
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
    const v = P.vehicle;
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
  // cuánto se hunde el haz: lo más que queda bajo la calle, y qué parte de él queda tapada (contando lo que el dibujo perdona)
  const el = g.manejo.g.elevated, q = new g.THREE.Vector3();
  const calle = (v, x, z) => {
    let y = g.suelo.heightAt(x, z);
    if (v.el) { const p = v.el, r = el.project(p, x, z); if (r && r.s > p.sA && r.s < p.sB && Math.abs(r.lat) < p.hw) return el.yAt(p, r.s, x, z) + 0.1; }
    return y + 0.1;
  };
  window.__hunde = (v) => {
    const b = v.mesh.userData.beam; if (!b || !b.visible) return null;
    v.mesh.updateWorldMatrix(true, true);
    const p = b.geometry.attributes.position, u = b.geometry.attributes.uv, ix = b.geometry.index, V = [0, 1, 2].map(() => new g.THREE.Vector3());
    let peor = -9, n = 0, malo = 0, alto = -9;
    for (let i = 0; i < ix.count; i += 3) {
      if (u.getX(ix.getX(i)) > 1.5) continue;
      for (let k = 0; k < 3; k++) V[k].fromBufferAttribute(p, ix.getX(i + k));
      const N = p.count > 10 ? 3 : 10;
      for (let a = 0; a <= N; a++) for (let c = 0; c <= N - a; c++) {
        q.set(0, 0, 0).addScaledVector(V[0], a / N).addScaledVector(V[1], c / N).addScaledVector(V[2], (N - a - c) / N);
        b.localToWorld(q);
        const d = calle(v, q.x, q.z) - q.y; n++; peor = Math.max(peor, d); alto = Math.max(alto, -d); if (d > window.__perdona) malo++;
      }
    }
    return { peor, alto, tapado: (100 * malo) / n };
  };
}, null);
await E((x) => { window.__perdona = x; }, bien ? 0.25 : 0); // en la versión de ahora el haz se dibuja aunque quede hasta 0,3 m por debajo
const foto = async (n) => {
  for (const baja of [false, true]) {
    try {
      await E((b) => { window.__baja = b; window.__ver = true; window.__tick(0.01); window.__tick(0.01); }, baja);
      await page.waitForTimeout(120);
      await page.screenshot({ path: `${out}/${size}-${n}-${baja ? 'baja' : 'arriba'}${piso === 'mojado' ? '-mojado' : ''}-${fase}.jpg`, timeout: 90000, type: 'jpeg', quality: 88 });
    } catch (e) { console.log('sin captura', n, String(e).split('\n')[0]); }
  }
  await E(() => { window.__baja = false; });
};
// órdenes durante un rato, midiendo el haz en cada cuadro
const tramo = (t, s, b, seg, vel = null) => E(async ([t, s, b, seg, vel]) => {
  Object.assign(window.__p, { t, s, b });
  const m = { peor: -9, alto: -9, tapado: 0, v: 0, n: 0 };
  await window.__corre(seg, (v) => { const h = window.__hunde(v); if (h) { m.peor = Math.max(m.peor, h.peor); m.alto = Math.max(m.alto, h.alto); m.tapado = Math.max(m.tapado, h.tapado); m.n++; } m.v = v.speed * 3.6; return vel !== null && v.speed > vel; });
  return m;
}, [t, s, b, seg, vel]);
const anota = (n, m, lim = 8) => { res.medidas[n] = m; if (bien) check(n, m.n > 0 && m.tapado <= lim, num(m)); else console.log('antes', n, num(m)); };

const H0 = Math.atan2(-450 + 565, 24 - 53);
await E(async (h) => { const g = window.__gye; window.__sube(g.ownCar); window.__solo(); window.__pon(g.ownCar, 53, -565, h); await window.__corre(1.2); }, H0);
anota('plano: acelerando', await tramo(1, 0, false, 6, 13)); await foto('plano-1-acelerando');
anota('plano: al soltar', await tramo(0, 0, false, 0.35)); await foto('plano-2-soltando');
anota('plano: frenando', await tramo(-1, 0, false, 0.35)); await foto('plano-3-frenando');
await tramo(1, 0, false, 2, 8); anota('plano: doblando', await tramo(0.6, 0.8, false, 0.5)); if (piso === 'seco') await foto('plano-4-doblando');

if (piso === 'seco') {
  // el paso a desnivel: subiendo, en lo alto y bajando
  for (const [n, f] of [['subida', 0.02], ['cima', 0.36], ['bajada', 0.62]]) {
    const r = await E(async (f) => {
      const g = window.__gye, el = g.manejo.g.elevated, v = g.ownCar;
      const paths = el.paths.map((p) => { let m = 0; for (let s = p.sA; s <= p.sB; s += 3) m = Math.max(m, p.prof(s)); return [p, m]; }).filter((a) => a[1] > 4 && a[0].sB - a[0].sA < 400).sort((a, b) => b[1] / (b[0].sB - b[0].sA) - a[1] / (a[0].sB - a[0].sA));
      const p = paths[0][0], S = el.samples(p, p.sA, p.sB, 3), i = Math.max(1, Math.floor(S.length * f)), h = Math.atan2(S[1].z - S[0].z, S[1].x - S[0].x);
      window.__p.t = 0; window.__p.s = 0; window.__p.b = true; window.__pon(v, S[0].x, S[0].z, h); await window.__corre(1.5);
      window.__p.b = false; window.__pon(v, S[i].x, S[i].z, Math.atan2(S[i + 1].z - S[i].z, S[i + 1].x - S[i].x)); v.el = p; v.elQ = el.project(p, v.pos.x, v.pos.z); v.y = el.yAt(p, S[i].s, v.pos.x, v.pos.z); v.sync(); await window.__corre(0.6);
      return { n: p.n, alto: paths[0][1], largo: p.sB - p.sA, el: !!v.el, y: v.y - g.suelo.heightAt(v.pos.x, v.pos.z) };
    }, f);
    console.log(n, num(r));
    const a = await tramo(0.8, 0, false, 1.6), b = await tramo(0, 0, false, 0.35);
    anota(`paso a desnivel, ${n}: acelerando`, a, 15); anota(`paso a desnivel, ${n}: al soltar`, b, 15);
    await foto(`paso-${n}`);
  }
  // la calle más empinada y la que más cambia de pendiente
  const cerro = await E(async () => {
    const g = window.__gye, H = g.suelo.heightAt; await g.hud.ruta.load(); const N = g.hud.ruta.net, c = [];
    for (let e = 0; e < N.E; e++) for (let k = N.off[e]; k < N.off[e + 1] - 1; k++) {
      const x = N.pts[k * 2], z = N.pts[k * 2 + 1], x2 = N.pts[k * 2 + 2], z2 = N.pts[k * 2 + 3], L = Math.hypot(x2 - x, z2 - z); if (L < 45) continue;
      const at = (d) => H(x + ((x2 - x) * d) / L, z + ((z2 - z) * d) / L), p = (at(40) - at(0)) / 40, k2 = Math.abs(at(40) + at(6) - 2 * at(23)); if (Math.abs(p) < 0.22) c.push([p, k2, x, z, Math.atan2(z2 - z, x2 - x)]);
    }
    const por = (f) => c.reduce((a, b) => (f(b) > f(a) ? b : a)); return [['empinada', por((a) => a[0])], ['quiebre', por((a) => a[1])]];
  });
  for (const [n, [p, k2, x, z, h]] of cerro) for (const s of [1, -1]) {
    if (n === 'quiebre' && s < 0) continue;
    const nom = `calle ${n}${s < 0 ? ', bajando' : ''} (${(p * 100).toFixed(0)} %, quiebre ${k2.toFixed(1)} m)`;
    await E(async ([x, z, h, s]) => { const v = window.__gye.ownCar; const d = s < 0 ? 40 : 3; window.__p.t = 0; window.__p.s = 0; window.__p.b = true; window.__pon(v, x + Math.cos(h) * d, z + Math.sin(h) * d, s < 0 ? h + Math.PI : h); await window.__corre(2.5); await new Promise((r) => setTimeout(r, 1500)); await window.__corre(0.5); window.__p.b = false; }, [x, z, h, s]);
    anota(nom + ': acelerando', await tramo(0.8, 0, false, 0.8), 20); anota(nom + ': al soltar', await tramo(0, 0, false, 0.35), 20);
    await foto(`cerro-${n}${s < 0 ? '-bajando' : ''}`);
  }
  // cada clase de vehículo con faros: acelera, suelta y frena
  const tipos = ['sedan', 'taxi', 'moto_', 'bus_urbano', 'metro', 'rig_p0', 'camion_p0', 'cisterna', 'ambulancia', 'basura', 'mixer_0', 'pol_', 'mototaxi', 'bombero', 'motobomba', 'umo', 'cnel'];
  const vistos = new Set(), suma = {};
  for (const k of tipos) {
    const id = await E((k) => window.__tipo(k) || null, k); if (!id || vistos.has(id)) { console.log('no hay', k); continue; } vistos.add(id);
    await E(async ([id, h]) => { const v = window.__nuevo(id, 53, -565, h); window.__p.t = 0; window.__p.s = 0; window.__p.b = false; window.__sube(v); window.__solo(); window.__pon(v, 53, -565, h); await window.__corre(0.8); }, [id, H0]);
    const a = await tramo(1, 0, false, 5, 9), b = await tramo(0, 0, false, 0.4), c = await tramo(-1, 0, false, 0.4);
    if (a.n) anota(`${id}: acelera, suelta y frena`, { peor: Math.max(a.peor, b.peor, c.peor), alto: Math.max(a.alto, b.alto, c.alto), tapado: Math.max(a.tapado, b.tapado, c.tapado), n: a.n + b.n + c.n, v: b.v });
    else console.log(id, 'no tiene haz o va apagado');
    if (['bus_urbano', 'moto_', 'rig_p0', 'pol_', 'mototaxi'].includes(k) && !tel) await foto(`tipo-${k.replace(/_$/, '')}`);
    suma[id] = [a.peor, b.peor, c.peor];
    await E(() => { const g = window.__gye, v = g.player.vehicle; window.__sube(g.ownCar); g.traffic.removeVehicle(v); });
  }
}
// el tráfico de verdad: 20 s, y cuánto cuesta acomodar los vehículos
const tr = await E(async (h) => {
  const g = window.__gye, T = g.traffic, R = g.renderer.info, v0 = g.ownCar;
  [T.maxCars, T.maxPeds] = window.__max; window.__sube(v0); window.__pon(v0, 53, -565, h); Object.assign(window.__p, { t: 0, s: 0, b: true });
  await window.__corre(10);
  let peor = -9, n = 0, malos = 0, tapado = 0; const quien = {};
  await window.__corre(10, () => { for (const v of T.vehicles) { if (v === v0) continue; const r = window.__hunde(v); if (!r) continue; n++; if (r.peor > peor) peor = r.peor; if (r.tapado > 8) { malos++; quien[v.type] = Math.max(quien[v.type] || 0, +r.tapado.toFixed(0)); } tapado = Math.max(tapado, r.tapado); } return false; });
  const L = T.vehicles.filter((v) => v.driver !== null), una = () => { const t = performance.now(); for (let k = 0; k < 300; k++) for (const v of L) { v.pos.x += k & 1 ? 0.3 : -0.3; v.sync(); } return ((performance.now() - t) / 300 / L.length) * 1000; };
  una(); const us = [una(), una(), una(), una(), una()].sort((a, b) => a - b)[2];
  R.autoReset = false; R.reset(); window.__ver = true; window.__tick(0.01); const o = { peor, n, malos, tapado, quien, autos: L.length, us_por_vehiculo: us, calls: R.render.calls, tri: R.render.triangles, geos: R.memory.geometries, programas: R.programs.length }; R.autoReset = true; return o;
}, H0);
res.medidas.trafico = tr; console.log('tráfico', num(tr)); if (bien) check('tráfico: el haz no se mete bajo la calle', tr.n > 100 && tr.malos / tr.n < 0.05, num(tr));
await foto('trafico');
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
fs.writeFileSync(`${out}/${size}-${piso}-${fase}.json`, JSON.stringify(res, null, 1));
console.log(`${res.pruebas.length - fallas} de ${res.pruebas.length} pruebas bien`);
await browser.close();
process.exit(fallas ? 1 : 0);
