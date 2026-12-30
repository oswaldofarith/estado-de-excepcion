// Los carros en las garitas, en Chromium. Con BASE en otra versión del juego se comparan las dos con los mismos recorridos.
// Uso: node pipeline/shots-garitas.mjs <carpeta> <modo> [k/n | entrada,entrada…]
//  vuelca  guarda todos los sólidos que el juego pone al empezar (muros, pilares, garitas)
//  pasan   en cada entrada del mapa, por cada carril: una patrulla, una moto de policía, la camioneta militar, la de Segura EP
//          y un carro del tráfico, cada uno solo. ¿Pasa limpio, a golpes o se queda trabado? (el del tráfico no choca con
//          nada: se cuenta si atraviesa una pared)
//  vivo    el juego entero andando en unas cuantas entradas: tú detenido al lado del carril, tú detenido en el carril, te
//          persiguen y estás del otro lado, y el tráfico de verdad pasando un rato
//  fotos   cómo se ven
import { chromium } from 'playwright';
import fs from 'node:fs';
import { entradas } from './garitas-rutas.mjs';
import { edgesNear, distToEdge } from '../src/graph.js';

const [out = 'capturas', modo = 'pasan', parte = ''] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.setDefaultTimeout(900000);
const errores = []; page.on('pageerror', (e) => errores.push(String(e.stack || e)));
const E = (f, a) => page.evaluate(f, a);
await page.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 8 }); // la máquina de la prueba tiene pocos núcleos y contaría como teléfono
  const raf = window.requestAnimationFrame.bind(window), reloj = performance.now.bind(performance); let cola = [];
  window.__virt = false; window.__t = 0; window.__reloj = reloj;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  performance.now = () => (window.__virt && window.__t ? window.__t : reloj());
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = reloj(); };
});
let T = entradas();
const kn = /^(\d+)\/(\d+)$/.exec(parte);
if (kn) { T = T.sort((a, b) => a.G.x - b.G.x); const n = Math.ceil(T.length / +kn[2]); T = T.slice(+kn[1] * n, (+kn[1] + 1) * n).sort((a, b) => a.G.z - b.G.z); } // las de una misma zona, juntas
else if (parte) T = parte.split(',').map((k) => T.find((e) => e.id === k || e.id === k + ':1')).filter(Boolean);
await page.goto(`${base}?en=${T[0].G.x.toFixed(1)},${T[0].G.z.toFixed(1)}&hora=10&lluvia=no&calidad=${modo === 'fotos' ? 'media' : 'baja'}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
if (modo === 'vuelca') {
  const r = await E(() => {
    const W = window.__gye.world, saca = (m) => { const S = new Set(); if (m) for (const l of m.values()) for (let i = 0; i < l.length; i += 4) S.add([l[i], l[i + 1], l[i + 2], l[i + 3]].map((q) => +q.toFixed(2)).join(',')); return [...S]; };
    return { fijos: saca(W.waterSegs), carros: saca(W.carSegs), casas: saca(W.casaSegs) };
  });
  console.log('sólidos:', r.fijos.length, 'fijos,', r.carros.length, 'para los carros,', r.casas.length, 'de las casas');
  fs.writeFileSync(`${out}/solidos.json`, JSON.stringify(r)); await browser.close(); process.exit(errores.length ? 1 : 0);
}
await page.click('#play'); await page.waitForTimeout(3000); await E(() => window.__quieto());
await E((fotos) => {
  const g = window.__gye, P = g.player, T = g.traffic, Q = g.police, R = g.look.render.bind(g.look), rr = g.look.renderer, dib = rr.render.bind(rr);
  window.__ver = fotos; g.look.render = (x) => { if (window.__ver) R(x); }; rr.render = (...a) => { if (window.__ver) dib(...a); };
  g.daynight.update = () => g.daynight.apply(); Q.crime = () => {}; Q.bust = () => {}; g.damage.off = true;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms)), H = (window.__H = { espera });
  H.azar = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  H.corre = async (seg) => { const n = Math.max(1, Math.round(seg * 60)); for (let i = 0; i < n; i++) window.__tick(); await espera(0); };
  H.pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.sync(); };
  H.sube = (v) => { v.driver = 'player'; v.keep = true; v.fuel = 1; P.vehicle = v; P.mesh.visible = false; P.pos.x = v.pos.x; P.pos.z = v.pos.z; };
  // qué tiene alrededor un carro que se quedó: los otros carros y las paredes, en metros desde la portada (a lo ancho, hacia afuera)
  H.entorno = (c, G) => {
    const uv = (x, z) => [+((x - G.x) * -G.oz + (z - G.z) * G.ox).toFixed(1), +((x - G.x) * G.ox + (z - G.z) * G.oz).toFixed(1)], W = g.world, M = [['fijo', W.waterSegs], ['carro', W.carSegs], ['casa', W.casaSegs]], pared = new Set();
    for (const ch of W.chunks.values()) if (ch.segs) M.push(['cuadra', ch.segs]);
    for (const [k, m] of M) if (m) for (const l of m.values()) for (let i = 0; i < l.length; i += 4) { const dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], t = Math.max(0, Math.min(1, ((c.pos.x - l[i]) * dx + (c.pos.z - l[i + 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(l[i] + dx * t - c.pos.x, l[i + 1] + dz * t - c.pos.z); if (d < 5) pared.add(`${k} ${d.toFixed(1)}m ${uv(l[i], l[i + 1])}>${uv(l[i + 2], l[i + 3])}`); }
    return { es: uv(c.pos.x, c.pos.z), rumbo: +(((c.heading - Math.atan2(G.oz, G.ox)) * 180) / Math.PI).toFixed(0), carros: T.vehicles.filter((o) => o !== c && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 9).map((o) => `${o.driver} ${o.kind || o.t?.name || ''} ${uv(o.pos.x, o.pos.z)} ${(((o.heading - Math.atan2(G.oz, G.ox)) * 180) / Math.PI).toFixed(0)}° ${o.absSpeed.toFixed(1)}m/s`), pared: [...pared].slice(0, 12) };
  };
  H.baja = () => { if (P.vehicle) { P.vehicle.driver = null; P.vehicle = null; P.mesh.visible = true; } };
  H.listo = async () => { for (let k = 0; k < 80 && (k < 6 || g.world.pending); k++) { await H.corre(0.1); await espera(30); } };
  H.nace = Q.spawnPatrol.bind(Q); Q.spawnPatrol = () => null; Q.level = 0; H.max = T.maxCars; H.vida = T.life.spawnAny; H.mota = T.sitioMototaxis; H.faltan = T.faltanMototaxis;
  H.vacia = () => { T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; T.sitioMototaxis = () => {}; for (const c of [...Q.cars]) Q.dropCar(c); for (const v of [...T.vehicles]) if (v !== P.vehicle && v !== g.ownCar && !v.metro) T.removeVehicle(v); T.peds.splice(0).forEach((p) => T.crowd.remove(p.h)); };
  // las calles del juego: se llega a ellas desde la que una patrulla encuentra más cerca
  H.calles = (N) => {
    const [x, z] = N[0], c = H.nueva('pol', x, z, 0); if (!c) return null;
    let e0 = null; for (const [px, pz] of N) { c.pos.x = px; c.pos.z = pz; c.nav = { from: null, to: null, edge: null, stuck: 0, back: 0 }; Q.drivePatrol(c, 1e-6, { pos: { x: 1e6, z: 1e6 }, vehicle: null }); e0 = c.nav.edge; if (e0) break; }
    Q.dropCar(c); if (!e0) return null;
    const quiere = (n, i) => n.x === N[i][0] && n.z === N[i][1], ya = new Set([e0.a, e0.b]), cola = [e0.a, e0.b]; let n0 = null;
    for (let i = 0; i < cola.length && i < 6000 && !n0; i++) { const n = cola[i]; if (quiere(n, 0)) n0 = n; for (const e of n.edges) for (const o of [e.a, e.b]) if (!ya.has(o)) { ya.add(o); cola.push(o); } }
    if (!n0) return null; const C = []; let n = n0;
    for (let i = 1; i < N.length; i++) { const e = n.edges.find((q) => (q.a === n && quiere(q.b, i)) || (q.b === n && quiere(q.a, i))); if (!e) return null; const to = e.a === n ? e.b : e.a; C.push({ e, from: n, to }); n = to; }
    return C;
  };
  const Pat = () => H.clase || (H.clase = Q.cars.find((c) => c.driver === 'police')?.constructor);
  H.nueva = (kind, x, z, h) => { let c = null; const azar = Math.random; if (!Pat()) for (let n = 0; n < 400 && !Pat(); n++) { const q = H.nace(P.pos.x, P.pos.z, 'cruise', 'pol'); if (q) { Pat(); Q.dropCar(q); } } if (!H.clase) return null; c = new H.clase(g.world, x, z, h, kind); c.mode = 'cruise'; c.nav = { from: null, to: null, edge: null, stuck: 0, back: 0 }; T.addVehicle(c); Q.cars.push(c); Math.random = azar; return c; };
  H.punto = (C, ini) => { const { e, from, to } = C[0], ux = (to.x - from.x) / e.len, uz = (to.z - from.z) / e.len, o = e.oneway ? 0 : Math.max(1.6, e.w * 0.25), s = Math.min(ini, e.len * 0.9); return [from.x + ux * s - uz * o, from.z + uz * s + ux * o, Math.atan2(uz, ux)]; };
  H.golpes = (c) => { const q = { n: 0, t: -9, reloj: 0 }, b = c.bump.bind(c); c.bump = (i, ...a) => { if (i > 0.8 && q.reloj - q.t > 0.5) { q.n++; q.t = q.reloj; } b(i, ...a); }; return q; };
  // ¿el carro está metido en algo sólido? (0,2 m de tolerancia)
  H.dentro = (v) => { const fx = Math.cos(v.heading), fz = Math.sin(v.heading), o = { x: 0, z: 0, hit: false }; for (const s of [-0.28, 0, 0.28]) { g.world.collide({ x: v.pos.x + fx * s * v.t.L, z: v.pos.z + fz * s * v.t.L }, v.t.W / 2 - 0.2, o); if (o.hit) return true; } return false; };
  const sigueRuta = Q.nextEdge; H.ruta = null;
  Q.nextEdge = (c) => { if (!c.__C) return sigueRuta.call(Q, c); const q = c.__C[++c.__i]; if (!q) { c.__fin = true; return; } const n = c.nav; n.from = q.from; n.to = q.to; n.edge = q.e; };
  H.sale = (kind, C, ini) => { // un carro solo, al principio de su recorrido
    const [x, z, h] = H.punto(C, ini); let c;
    if (kind === 'carro') { for (let n = 0; n < 50 && !c; n++) c = T.nace(g.ownCar.type, C[0].e, C[0].from, C[0].to); if (!c) return null; c.keep = true; H.pon(c, x, z, h); c.ai = { from: C[0].from, to: C[0].to, edge: C[0].e, lane: C[0].e.oneway ? 0 : Math.max(1.6, C[0].e.w * 0.25), speed: 6, stuck: 0, cola: C.slice(1).map((q) => q.e) }; T.pickNext(c); } else { c = H.nueva(kind, x, z, h); if (!c) return null; H.pon(c, x, z, h); c.nav = { from: C[0].from, to: C[0].to, edge: C[0].e, stuck: 0, back: 0 }; c.__C = C; c.__i = 0; }
    return c;
  };
  H.fuera = (c) => { if (Q.cars.includes(c)) Q.dropCar(c); else if (T.vehicles.includes(c)) T.removeVehicle(c); };
  H.meta = (c, C) => c.__fin || (() => { const { from, to } = C[C.length - 1], l = Math.hypot(to.x - from.x, to.z - from.z) || 1; return Math.hypot(c.pos.x - to.x, c.pos.z - to.z) < 6 || (((c.pos.x - to.x) * (to.x - from.x) + (c.pos.z - to.z) * (to.z - from.z)) / l > 0 && Math.hypot(c.pos.x - to.x, c.pos.z - to.z) < 14); })();
  // el sitio de la entrada: ahí se arman las calles y las casas de alrededor
  H.ve = async (x, z) => { H.baja(); P.pos.x = x; P.pos.z = z; H.pon(g.ownCar, x + 700, z + 700, 0); await H.listo(); };
}, modo === 'fotos');
const todo = { modo, parte, entradas: [] }, suma = {}; let bien = 0;
if (modo === 'pasan') {
  for (const t of T) {
    await E(async ([x, z]) => { window.__H.vacia(); await window.__H.ve(x, z); }, [t.G.x, t.G.z]);
    const r = await E(async ([R, G]) => {
      const g = window.__gye, H = window.__H, T = g.traffic, Q = g.police, L = [], nadie = { pos: { x: 1e6, z: 1e6, y: 0 }, vehicle: null, speed: 0 }, dt = 1 / 60; H.vacia();
      for (const [i, q] of R.entries()) {
        const C = H.calles(q.N); if (!C) { L.push({ i, no: 1 }); continue; }
        for (const kind of ['pol', 'moto', 'mil', 'muni', 'carro']) {
          const suyo = Math.random; Math.random = H.azar(i * 97 + 11); const c = H.sale(kind, C, q.ini); if (!c) { Math.random = suyo; continue; }
          const tope = Math.max(30, C.reduce((s, k) => s + k.e.len, 0) / 3), G_ = H.golpes(c); let t = 0, pasa = false, atr = 0, en = null, quieto = 0, peor = 0;
          for (; t < tope && !pasa; t += dt) {
            G_.reloj = t; T.esquiva.cuadro(dt, nadie);
            if (kind === 'carro') { if (!T.updateAI(c, dt, nadie)) break; if (Math.hypot(c.pos.x - G.x, c.pos.z - G.z) < 34 && H.dentro(c)) { atr += dt; if (!en) en = [+c.pos.x.toFixed(1), +c.pos.z.toFixed(1)]; } } else Q.drivePatrol(c, dt, nadie);
            const n0 = G_.n; quieto = c.absSpeed < 1 ? quieto + dt : 0; peor = Math.max(peor, quieto); pasa = H.meta(c, C); if (!en && G_.n && n0 === G_.n) en = [+c.pos.x.toFixed(1), +c.pos.z.toFixed(1)];
          }
          Math.random = suyo; L.push({ i, kind, pasa, t: +t.toFixed(1), golpes: G_.n, atr: +atr.toFixed(2), en, fin: pasa ? 0 : [+c.pos.x.toFixed(1), +c.pos.z.toFixed(1)] }); H.fuera(c);
        }
        await H.espera(0);
      }
      return L;
    }, [t.R, { x: t.G.x, z: t.G.z }]);
    todo.entradas.push({ id: t.id, est: t.est, G: { x: t.G.x, z: t.G.z }, r });
    let malo = [];
    for (const q of r) { if (q.no) { (suma.no ??= [0])[0]++; continue; } const s = (suma[q.kind] ??= { n: 0, limpio: 0, golpes: 0, trabado: 0, atraviesa: 0 }); s.n++; if (!q.pasa) s.trabado++; else if (q.golpes) s.golpes++; else s.limpio++; if (q.atr > 0.05) s.atraviesa++; if (!q.pasa || q.golpes || q.atr > 0.05) malo.push(`${q.i}${q.kind}${q.pasa ? '' : ' TRABADO en ' + q.fin}${q.golpes ? ' ' + q.golpes + 'g en ' + q.en : ''}${q.atr > 0.05 ? ' atraviesa ' + q.atr + 's en ' + q.en : ''}`); }
    if (malo.length) console.log(t.id, malo.join(' | ')); else bien++;
  }
  console.log('entradas donde todos pasan limpio:', bien, 'de', T.length);
  for (const [k, s] of Object.entries(suma)) console.log('RESUMEN', k, JSON.stringify(s));
} else if (modo === 'vivo') {
  // desde dónde se mira pasar el tráfico: adentro, a unos 45 m, y fuera de la calzada (a uno parado en la calle los carros lo esperan)
  const mirador = (G) => { for (let r = 45; r > 15; r -= 3) for (const u of [3, -3, 8, -8, 14, -14, 20, -20]) { const x = G.x - G.oz * u - G.ox * r, z = G.z + G.ox * u - G.oz * r; if (![...edgesNear(x, z, 25)].some((e) => distToEdge(e, x, z).d < e.w / 2 + 3)) return { x, z }; } return { x: G.x - G.ox * 45, z: G.z - G.oz * 45 }; };
  for (const t of T) {
    await E(async ([x, z]) => { window.__H.vacia(); await window.__H.ve(x, z); }, [t.G.x, t.G.z]);
    const r = await E(async ([R, G, mira]) => {
      const g = window.__gye, H = window.__H, T = g.traffic, Q = g.police, P = g.player, L = []; const tx = -G.oz, tz = G.ox;
      const libre = (x, z) => { const o = { x: 0, z: 0, hit: false }; g.world.collide({ x, z }, 1.3, o); return !o.hit; };
      for (const [i, q] of R.entries()) {
        const C = H.calles(q.N); if (!C) { L.push({ i, no: 1 }); continue; }
        // el punto del carril frente a la portada
        let me = null; for (const { e, from, to } of C) { const ux = (to.x - from.x) / e.len, uz = (to.z - from.z) / e.len, o = e.oneway ? 0 : Math.max(1.6, e.w * 0.25); for (let s = 0; s <= e.len; s += 0.5) { const x = from.x + ux * s - uz * o, z = from.z + uz * s + ux * o, d = Math.hypot(x - G.x, z - G.z); if (!me || d < me.d) me = { d, x, z, h: Math.atan2(uz, ux), ux, uz, w: e.w }; } }
        const fin = C[C.length - 1].to, casos = {
          lado: [1, -1].map((s) => [me.x - me.uz * s * 3.6, me.z + me.ux * s * 3.6]).find(([x, z]) => libre(x, z)), carril: [me.x, me.z], caza: [fin.x, fin.z] };
        for (const [caso, donde] of Object.entries(casos)) for (const [kind, vez] of caso === 'caza' ? [['pol', 0], ['moto', 0], ['pol', 1], ['moto', 1], ['pol', 2], ['moto', 2]] : [['carro', 0], ['pol', 0]]) {
          if (!donde) continue; const suyo = Math.random; Math.random = H.azar(i * 97 + 11 + vez * 1009); H.vacia(); H.pon(g.ownCar, donde[0], donde[1], me.h); H.sube(g.ownCar); const fijo = () => { H.pon(g.ownCar, donde[0], donde[1], me.h); g.ownCar.fuel = 1; };
          await H.corre(0.2); const c = H.sale(kind, C, q.ini); if (!c) { Math.random = suyo; continue; }
          if (caso === 'caza') { c.mode = 'chase'; c.lights = true; c.__C = null; c.nav = { from: null, to: null, edge: null, stuck: 0, back: 0 }; if (Math.hypot(c.pos.x - donde[0], c.pos.z - donde[1]) < 25) { H.fuera(c); Math.random = suyo; continue; } }
          const G_ = H.golpes(c); let t = 0, pasa = false, atr = 0, quieto = 0, peor = 0, como = null;
          for (; t < 45 && !pasa; t += 0.1) {
            if (caso === 'caza') { Q.level = 3; Q.hidden = 0; Q.seen = true; Q.lastSeen.x = donde[0]; Q.lastSeen.z = donde[1]; } else Q.level = 0; fijo(); G_.reloj = t; await H.corre(0.1);
            if (caso === 'caza' && quieto > 6 && !como) { const n = c.nav, o = Q.cars.filter((k) => k !== c && Math.hypot(k.pos.x - c.pos.x, k.pos.z - c.pos.z) < 9).length; como = { modo: c.mode, conductor: c.driver, vuelta: +c.heading.toFixed(2), recto: !!n.recto, atras: n.back, trabado: n.stuck, veces: n.stucks, fin: n.fin && [n.fin.t, n.fin.aparte], calle: n.edge && [n.edge.a.x, n.edge.a.z, n.edge.b.x, n.edge.b.z], cerca: o, tu: [c.pos.x, c.pos.z, donde[0], donde[1]].map((q) => +q.toFixed(1)), agente: !!c.agente, ...H.entorno(c, G) }; }
            if (!T.vehicles.includes(c)) break; if (kind === 'carro' && Math.hypot(c.pos.x - G.x, c.pos.z - G.z) < 34 && H.dentro(c)) atr += 0.1;
            quieto = c.absSpeed < 0.6 ? quieto + 0.1 : 0; peor = Math.max(peor, quieto); pasa = caso === 'caza' ? Math.hypot(c.pos.x - donde[0], c.pos.z - donde[1]) < 13 : H.meta(c, C);
          }
          Q.level = 0; Math.random = suyo; L.push({ i, caso, kind, pasa, t: +t.toFixed(1), golpes: G_.n, atr: +atr.toFixed(1), peor: +peor.toFixed(1), como: pasa ? null : como, fin: pasa ? 0 : [+c.pos.x.toFixed(1), +c.pos.z.toFixed(1)] }); H.fuera(c);
        }
      }
      // el tráfico de verdad: un par de minutos parado cerca, contando los que cruzan la portada
      H.vacia(); H.baja(); Object.assign(P.pos, mira); H.pon(g.ownCar, G.x + 700, G.z + 700, 0); T.maxCars = 26; const suyo = Math.random; Math.random = H.azar(5); const S = new Map(), n = { cruzan: 0, atraviesan: 0, trabados: 0, golpes: 0 };
      const cuenta = (n0) => { for (const v of T.vehicles) { if (v.driver !== 'ai' && v.driver !== 'police') continue; const dx = v.pos.x - G.x, dz = v.pos.z - G.z, u = dx * tx + dz * tz, w = dx * G.ox + dz * G.oz; let s = S.get(v); if (Math.abs(u) > G.w / 2 + 16 || Math.abs(w) > 14) { if (s && !s.f) { s.f = 1; if (Math.sign(w) !== s.lado) n.cruzan++; } continue; } if (!s) { S.set(v, (s = { lado: Math.sign(w), q: 0, G: v.driver === 'police' ? H.golpes(v) : { n: 0 } })); } s.q = v.absSpeed < 0.5 ? s.q + n0 : 0; if (s.q > 8 && !s.tr) { s.tr = 1; n.trabados++; (n.donde ??= []).push({ quien: v.driver, ...H.entorno(v, G) }); } if (v.driver === 'ai' && !s.at && H.dentro(v)) { s.at = 1; n.atraviesan++; } if (s.G.n && !s.go) { s.go = 1; n.golpes++; } } };
      Q.spawnPatrol = H.nace; const px = P.pos.x, pz = P.pos.z; for (let t = 0; t < 120; t += 0.2) { P.pos.x = px; P.pos.z = pz; Q.level = 0; P.health = 100; await H.corre(0.2); cuenta(0.2); } Q.spawnPatrol = () => null; Math.random = suyo; n.vistos = S.size; L.push({ trafico: n });
      return L;
    }, [t.R, t.G, mirador(t.G)]);
    todo.entradas.push({ id: t.id, r });
    for (const q of r) { if (q.no) continue; if (q.trafico) { console.log(t.id, 'tráfico', JSON.stringify(q.trafico)); const s = (suma.trafico ??= {}); for (const k in q.trafico) if (k !== 'donde') s[k] = (s[k] || 0) + q.trafico[k]; continue; } const s = (suma[q.caso + ' ' + q.kind] ??= { n: 0, pasa: 0, golpes: 0, atraviesa: 0 }); s.n++; if (q.pasa) s.pasa++; if (q.golpes) s.golpes++; if (q.atr) s.atraviesa++; if (!q.pasa || q.golpes || q.atr) console.log(t.id, q.i, q.caso, q.kind, q.pasa ? `pasa en ${q.t} s` : `NO pasa, queda en ${q.fin}`, `golpes ${q.golpes}, atraviesa ${q.atr} s, quieto ${q.peor} s`, q.como ? JSON.stringify(q.como) : ''); }
  }
  for (const [k, s] of Object.entries(suma)) console.log('RESUMEN', k, JSON.stringify(s));
} else if (modo === 'fotos') {
  for (const t of T) {
    await E(async ([x, z]) => { window.__H.vacia(); await window.__H.ve(x, z); await window.__H.corre(3); }, [t.G.x - t.G.ox * 12, t.G.z - t.G.oz * 12]);
    for (const [k, u, v, y, u1, v1, y1] of [['frente', 7, 30, 6, 0, 0, 2.5], ['adentro', -9, -26, 7, 0, 0, 2], ['arriba', 0, 14, 44, 0, 0, 0]]) {
      const d = await E(([G, u, v, y, u1, v1, y1]) => {
        const g = window.__gye, T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.5, 4000), tx = -G.oz, tz = G.ox, y0 = window.__gye.suelo.heightAt(G.x, G.z); if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
        cam.position.set(G.x + tx * u + G.ox * v, y0 + y, G.z + tz * u + G.oz * v); cam.lookAt(G.x + tx * u1 + G.ox * v1, y0 + y1, G.z + tz * u1 + G.oz * v1); cam.updateMatrixWorld(); g.renderer.render(g.scene, cam); return g.renderer.domElement.toDataURL('image/jpeg', 0.85);
      }, [t.G, u, v, y, u1, v1, y1]);
      fs.writeFileSync(`${out}/${t.id.replace(/:/g, '-')}-${k}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
    }
    console.log('foto', t.id, t.est, t.nom);
  }
}
if (errores.length) console.log('ERRORES', errores.slice(0, 5)); todo.errores = errores; todo.suma = suma;
fs.writeFileSync(`${out}/${modo}${parte ? '-' + parte.replace(/[^\w]+/g, '_').slice(0, 40) : ''}.json`, JSON.stringify(todo)); await browser.close();
process.exit(errores.length ? 1 : 0);
