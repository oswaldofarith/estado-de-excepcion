// Las persecuciones de la Policía (src/police.js, src/persecucion.js), en Chromium con el reloj del juego y sin dibujar: ¿llegan
// las patrullas hasta donde estás?, ¿cuánto se traban?, ¿cuánto cuesta perderlas? Las salidas y las huidas salen de las calles
// de verdad y son siempre las mismas (caceria-salidas.mjs), así que con BASE en otra versión del juego se comparan las dos.
// Uso: node pipeline/shots-caceria.mjs <carpeta> <escenario> <lugar> [tel] [trafico]
//  carro   sales con el carro detenido en la calle y te busca una patrulla por vez · pie  lo mismo, a pie y fuera de la calle
//  huye    con alerta 3 huyes manejando y salen todas las que el juego quiera · costo  lo que tarda la Policía en cada cuadro
import { chromium } from 'playwright';
import fs from 'node:fs';
import { carga, enCalle, salidas, huida, LUGARES } from './caceria-salidas.mjs';

const [out = 'capturas', esc = 'carro', lugar = 'centro', ...op] = process.argv.slice(2);
const tel = op.includes('tel'), trafico = op.includes('trafico'), N = +(op.find((x) => /^n\d+$/.test(x)) || 'n10').slice(1);
fs.mkdirSync(out, { recursive: true });
const [X0, Z0] = LUGARES[lugar]; carga(X0, Z0, 1300);
const yo = enCalle(X0, Z0), S = salidas(yo.x, yo.z, N), F = [0, 1, 2, 3].map((k) => huida(yo.x, yo.z, k < 2 ? 1300 : 2000, k + 1).P);
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
const errores = []; page.on('pageerror', (e) => errores.push(String(e.stack || e)));
const E = (f, a) => page.evaluate(f, a);
await page.addInitScript((tel) => {
  if (!tel) Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 8 }); // la máquina de la prueba tiene pocos núcleos y contaría como teléfono
  const raf = window.requestAnimationFrame.bind(window), reloj = performance.now.bind(performance); let cola = [];
  window.__virt = false; window.__t = 0; window.__reloj = reloj;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  performance.now = () => (window.__virt && window.__t ? window.__t : reloj());
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = reloj(); };
}, tel);
await page.goto(`${base}?en=${yo.x.toFixed(1)},${yo.z.toFixed(1)}&hora=10&lluvia=no&calidad=baja`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
if (tel) await page.tap('#play'); else await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo ? window.__gye.manejo.R : true, null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(3000); await E(() => window.__quieto());
await E(({ trafico }) => {
  const g = window.__gye, P = g.player, T = g.traffic, Q = g.police, R = g.look.render.bind(g.look), rr = g.look.renderer, dib = rr.render.bind(rr);
  window.__ver = false; g.look.render = (x) => { if (window.__ver) R(x); }; rr.render = (...a) => { if (window.__ver) dib(...a); };
  g.daynight.update = () => g.daynight.apply(); Q.crime = () => {}; g.damage.off = true;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms)), ang = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const H = (window.__H = { p: { t: 0, s: 0, b: true }, espera });
  H.azar = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const up = P.update.bind(P);
  P.update = (dt) => {
    const v = P.vehicle; if (!v || !H.p) return up(dt);
    const tenia = Object.hasOwn(v, 'drive'), d = v.drive;
    v.drive = (h) => { const q = H.p.piloto ? H.p.piloto(v, h) : H.p; d.call(v, h, q.t, q.s, q.b); }; const mio = v.drive;
    try { up(dt); } finally { if (v.drive === mio) { if (tenia) v.drive = d; else delete v.drive; } }
  };
  H.corre = async (seg) => { const n = Math.round(seg * 60); for (let i = 0; i < n; i++) window.__tick(); await espera(0); };
  H.pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.sync(); };
  H.sube = (v) => { if (P.vehicle && P.vehicle !== v) P.vehicle.driver = null; v.driver = 'player'; v.keep = true; v.fuel = 1; P.vehicle = v; P.mesh.visible = false; P.pos.x = v.pos.x; P.pos.z = v.pos.z; };
  H.listo = async () => { for (let k = 0; k < 80 && (k < 12 || g.world.pending); k++) { await H.corre(0.25); await espera(40); } };
  H.trazo = (pts) => { const q = []; for (let k = 0; k < pts.length - 1; k++) { const [a, b] = pts[k], [c, d] = pts[k + 1], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 3)); for (let i = 0; i < n; i++) q.push([a + ((c - a) * i) / n, b + ((d - b) * i) / n]); } q.push(pts[pts.length - 1]); return { P: q, i: 0, d: 1e9 }; };
  // maneja solo por la huida: apunta a un punto más adelante, frena antes de las curvas y si se traba retrocede
  H.piloto = (r, vmax) => {
    let last = P.vehicle.heading, quieto = 0, atras = 0;
    return (v, dt) => {
      const sp = v.speed; let i = r.i, d = 1e9; for (let j = r.i; j < Math.min(r.P.length, r.i + 40); j++) { const e = Math.hypot(r.P[j][0] - v.pos.x, r.P[j][1] - v.pos.z); if (e < d) { d = e; i = j; } }
      r.i = i; let j = i, a = 0; const lej = 7 + v.absSpeed * 0.75; while (j < r.P.length - 1 && a < lej) { a += 3; j++; }
      let k = j; a = 0; while (k < r.P.length - 1 && a < 14 + sp * (vmax > 20 ? 1.8 : 0.9)) { a += 3; k++; }
      const an = (x) => Math.atan2(r.P[x][1] - v.pos.z, r.P[x][0] - v.pos.x), diff = ang(v.heading, an(j)), curva = Math.abs(ang(an(j), an(k))), yaw = ang(last, v.heading) / Math.max(dt, 1e-3); last = v.heading;
      r.d = Math.hypot(r.P[r.P.length - 1][0] - v.pos.x, r.P[r.P.length - 1][1] - v.pos.z);
      if (r.d < 12) return { t: 0, s: 0, b: true };
      if (atras > 0) { atras -= dt; return { t: -0.9, s: -Math.sign(diff) * 0.8, b: false }; }
      quieto = Math.abs(sp) < 0.5 ? quieto + dt : 0; if (quieto > 2) { quieto = 0; atras = 1.5; }
      const m = Math.min(v.t.max * 0.92, curva > 0.7 || Math.abs(diff) > 0.7 ? 6 : curva > 0.35 ? 9 : curva > 0.15 ? Math.min(vmax, 18) : vmax); let s = Math.max(-1, Math.min(1, diff * 2.4 - yaw * 0.22)); if (sp < 0) s = -s;
      return { t: sp > m + 2 ? -0.5 : sp > m ? 0.1 : 1, s, b: false };
    };
  };
  H.nace = Q.spawnPatrol.bind(Q);
  if (!trafico) { T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; for (const v of [...T.vehicles]) if (v !== P.vehicle && v !== g.ownCar) T.removeVehicle(v); }
  // cuánto lleva una patrulla dando vueltas en el mismo sitio: la vez más larga sin salir de un círculo de 12 m
  H.sigue = (c) => ({ c, min: 1e9, t: null, ax: c.pos.x, az: c.pos.z, a: 0, trab: 0, dist: 0, x: c.pos.x, z: c.pos.z, vmax: 0, en: null, traza: [] });
  H.mide = (s, t, dt, tope = 16) => {
    const c = s.c, d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z); s.dist += Math.hypot(c.pos.x - s.x, c.pos.z - s.z); s.x = c.pos.x; s.z = c.pos.z; s.vmax = Math.max(s.vmax, c.absSpeed); if (d < s.min) s.min = d; if (d < 14 && s.t === null) s.t = t;
    if (Math.hypot(c.pos.x - s.ax, c.pos.z - s.az) > 12 || d < tope) { s.ax = c.pos.x; s.az = c.pos.z; s.a = 0; } else { s.a += dt; if (s.a > s.trab) { s.trab = s.a; s.en = [Math.round(s.ax), Math.round(s.az)]; } }
    return d;
  };
}, { trafico });
const nom = [esc, lugar, tel ? 'tel' : 'pc', trafico && 'trafico'].filter(Boolean).join('-'), todo = { esc, lugar, tel, trafico, yo: [yo.x, yo.z], corridas: [] };
const f1 = (x) => (x === null || x === undefined ? '-' : (+x).toFixed(1));
if (esc === 'carro' || esc === 'pie') {
  await E(async ([x, z, h, pie, tel]) => {
    const g = window.__gye, H = window.__H, P = g.player, Q = g.police; Q.lowSpec = tel; Q.spawnPatrol = () => null; for (const c of [...Q.cars]) Q.dropCar(c); Q.bust = () => {};
    H.pon(g.ownCar, x, z, h); H.sube(g.ownCar); await H.listo();
    if (pie) { // a pie, fuera de la calle: el primer sitio libre a unos metros de ella
      g.ownCar.driver = null; P.vehicle = null; P.mesh.visible = true; let b = [x, z]; busca: for (let r = 9; r < 40; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const u = x + Math.cos(a) * r, w = z + Math.sin(a) * r, lat = Math.abs(-(u - x) * Math.sin(h) + (w - z) * Math.cos(h)); if (lat > 7 && !g.world.blocked(u, w, 1)) { b = [u, w]; break busca; } }
      P.pos.x = b[0]; P.pos.z = b[1]; H.pon(g.ownCar, x + 600, z + 600, h); H.p = null;
    }
    window.__yo = [P.pos.x, P.pos.z, h];
  }, [yo.x, yo.z, yo.h, esc === 'pie', tel]);
  for (const [k, s] of S.entries()) for (const kind of ['pol', 'moto']) {
    const r = await E(async ([k, s, kind, trafico]) => {
      const g = window.__gye, H = window.__H, P = g.player, Q = g.police, W = g.world; for (const c of [...Q.cars]) Q.dropCar(c);
      if (W.blocked(s.x, s.z, 1) || (g.elevated && g.elevated.near(s.x, s.z))) return null;
      const [x, z, h] = window.__yo, suyo = Math.random; const quieto = () => { if (P.vehicle) H.pon(P.vehicle, x, z, h); else { P.pos.x = x; P.pos.z = z; P.health = 100; } }; quieto(); Q.level = 3; Q.seen = true; Q.lastSeen.x = x; Q.lastSeen.z = z;
      let c = null; for (let n = 0; n < 400 && !c; n++) { c = H.nace(P.pos.x, P.pos.z, 'chase', kind); if (!c && n % 20 === 19) await H.corre(0.1); } if (!c) return null;
      if (trafico) for (const v of [...g.traffic.vehicles]) if (v !== c && v !== P.vehicle && Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < 9) g.traffic.removeVehicle(v);
      H.pon(c, s.x, s.z, s.h); c.nav = { from: null, to: null, edge: null, stuck: 0, back: 0 }; Math.random = H.azar(k * 977 + 5); const m = H.sigue(c); let t = 0;
      for (let n = 0; n < 60 * 6 && Q.cars.includes(c); n++) { Q.level = 3; Q.hidden = 0; Q.seen = true; Q.lastSeen.x = P.pos.x; Q.lastSeen.z = P.pos.z; quieto(); await H.corre(1 / 6); t += 1 / 6; H.mide(m, t, 1 / 6); if (n % 3 === 0) m.traza.push([+c.pos.x.toFixed(1), +c.pos.z.toFixed(1), +c.speed.toFixed(1), c.nav && c.nav.to ? Math.round(c.nav.to.x) : 0, c.nav && c.nav.to ? Math.round(c.nav.to.z) : 0, +(c.nav && c.nav.back > 0)]); if (m.t !== null) break; }
      const sigue = Q.cars.includes(c); Math.random = suyo; delete m.c; return { ...m, sigue };
    }, [k, s, kind, trafico]);
    if (!r) { console.log(k, kind, 'no puede salir ahí'); continue; }
    todo.corridas.push({ k, kind, s, ...r }); console.log(k, kind.padEnd(4), r.t !== null ? `llega en ${f1(r.t)} s` : `NO llega (a ${f1(r.min)} m${r.sigue ? '' : ', la quitaron'})`, `anduvo ${Math.round(r.dist)} m, trabada ${f1(r.trab)} s${r.trab > 5 ? ' en ' + r.en : ''}`);
  }
  const L = todo.corridas; for (const kind of ['pol', 'moto']) { const q = L.filter((r) => r.kind === kind), ll = q.filter((r) => r.t !== null), t = ll.map((r) => r.t).sort((a, b) => a - b), tb = q.map((r) => r.trab).sort((a, b) => b - a); console.log(`RESUMEN ${nom} ${kind}: llegan ${ll.length}/${q.length}, en ${f1(t[t.length >> 1])} s (la mitad), trabada ≥5 s ${tb.filter((x) => x >= 5).length}, ≥15 s ${tb.filter((x) => x >= 15).length}, peor ${f1(tb[0])} s`); }
} else if (esc === 'huye') {
  for (const [k, ruta] of F.entries()) {
    const vmax = k < 2 ? 16 : 28;
    const r = await E(async ([k, ruta, vmax, tel]) => {
      const g = window.__gye, H = window.__H, P = g.player, Q = g.police, suyo = Math.random, V = g.ownCar; Q.lowSpec = tel; Q.level = 0; Q.spawnPatrol = () => null; for (const c of [...Q.cars]) Q.dropCar(c);
      H.pon(V, ruta[0][0], ruta[0][1], Math.atan2(ruta[1][1] - ruta[0][1], ruta[1][0] - ruta[0][0])); H.sube(V); H.p = { t: 0, s: 0, b: true }; await H.listo(); for (const c of [...Q.cars]) Q.dropCar(c); Math.random = H.azar(k * 7919 + 3);
      Q.spawnPatrol = H.nace; let preso = null; Q.bust = () => { preso = 1; Q.arrest = 0; }; const S = new Map(), R = { t: 0, perdida: null, preso: null, visto: 0, encima: 0, trab: 0, trabs: [], n: 0, cerca: 0, manejo: 0 }; Q.level = 3; Q.seen = true; Q.hidden = 0; Q.lastSeen.x = P.pos.x; Q.lastSeen.z = P.pos.z;
      const tr = H.trazo(ruta); H.p = { piloto: H.piloto(tr, vmax) }; let x = P.pos.x, z = P.pos.z;
      for (let n = 0; n < 120 * 6; n++) {
        await H.corre(1 / 6); R.t += 1 / 6; R.manejo += Math.hypot(P.pos.x - x, P.pos.z - z); x = P.pos.x; z = P.pos.z; if (V.fire && typeof V.fire === 'object') g.damage.burning.delete(V); V.fire = null; V.burnt = false; V.fuel = 1; if (V.damage > 0.4) g.damage.repair(V);
        let cd = 1e9; for (const c of Q.cars) if (c.driver === 'police' && c.mode === 'chase') { let s = S.get(c); if (!s) { S.set(c, (s = H.sigue(c))); R.n++; } const d = H.mide(s, R.t, 1 / 6, 22); cd = Math.min(cd, d); }
        if (Q.seen) R.visto += 1 / 6; if (cd < 20) R.encima += 1 / 6; if (preso) { R.preso = R.t; break; } if (Q.level === 0) { R.perdida = R.t; break; }
      }
      const q = [...S.values()]; R.trabs = q.map((s) => +s.trab.toFixed(1)).sort((a, b) => b - a); R.trab = R.trabs[0] || 0; R.cerca = q.filter((s) => s.t !== null).length; R.falta = Math.round(tr.d); Math.random = suyo; return R;
    }, [k, ruta, vmax, tel]);
    todo.corridas.push({ k, vmax, ...r }); console.log(`huida ${k} (a ${vmax} m/s):`, r.perdida ? `los pierdes en ${f1(r.perdida)} s` : r.preso ? `te detienen a los ${f1(r.preso)} s` : `siguen detrás a los ${f1(r.t)} s`, `| te ven ${f1(r.visto)} s, pegados ${f1(r.encima)} s, ${r.cerca} de ${r.n} te alcanzan, manejaste ${Math.round(r.manejo)} m (faltó ${r.falta}), trabadas ${r.trabs.slice(0, 5)}`);
  }
  const L = todo.corridas; console.log(`RESUMEN ${nom}: te detienen ${L.filter((r) => r.preso).length}/${L.length}, los pierdes ${L.filter((r) => r.perdida).length}, te ven ${f1(L.reduce((s, r) => s + r.visto, 0))} de ${f1(L.reduce((s, r) => s + r.t, 0))} s, pegados ${f1(L.reduce((s, r) => s + r.encima, 0))} s, te alcanzan ${L.reduce((s, r) => s + r.cerca, 0)} de ${L.reduce((s, r) => s + r.n, 0)}, trabadas ≥5 s ${L.reduce((s, r) => s + r.trabs.filter((x) => x >= 5).length, 0)}, ≥15 s ${L.reduce((s, r) => s + r.trabs.filter((x) => x >= 15).length, 0)}`);
} else if (esc === 'costo') { // lo que tarda police.update en cada cuadro, con todos los que te persiguen, mientras huyes
  const r = await E(async ([ruta, tel]) => {
    const g = window.__gye, H = window.__H, P = g.player, Q = g.police, V = g.ownCar; Q.lowSpec = tel; Q.bust = () => {}; H.pon(V, ruta[0][0], ruta[0][1], Math.atan2(ruta[1][1] - ruta[0][1], ruta[1][0] - ruta[0][0])); H.sube(V); await H.listo(); const T = [], up = Q.update.bind(Q); Q.update = (...a) => { const t = window.__reloj(); up(...a); T.push(window.__reloj() - t); };
    const tr = H.trazo(ruta); H.p = { piloto: H.piloto(tr, 16) }; let n = 0; for (let k = 0; k < 60 * 6; k++) { Q.level = 5; Q.hidden = 0; Q.seen = true; Q.lastSeen.x = P.pos.x; Q.lastSeen.z = P.pos.z; await H.corre(1 / 6); n = Math.max(n, Q.cars.filter((c) => c.mode === 'chase').length); }
    T.splice(0, 300); T.sort((a, b) => a - b); return { patrullas: n, media: T.reduce((a, b) => a + b, 0) / T.length, p50: T[T.length >> 1], p99: T[Math.floor(T.length * 0.99)], max: T[T.length - 1] };
  }, [F[0], tel]); todo.costo = r; console.log(`RESUMEN ${nom}:`, JSON.stringify(r, (q, x) => (typeof x === 'number' ? +x.toFixed(3) : x)), 'ms por cuadro');
}
if (errores.length) console.log('ERRORES', errores.slice(0, 5)); todo.errores = errores;
fs.writeFileSync(`${out}/${nom}.json`, JSON.stringify(todo)); await browser.close();
process.exit(errores.length ? 1 : 0);
