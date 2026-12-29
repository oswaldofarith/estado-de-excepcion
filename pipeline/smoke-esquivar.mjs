// Prueba de los carros que rodean a uno parado (src/esquiva.js), con las calles de verdad de la ciudad.
// En cada sitio (avenida, calle angosta, curva, puente, junto a un cruce) se deja un obstáculo en el carril (un carro
// accidentado, el tuyo, el de otra persona, alguien a pie), llegan seis carros por detrás y, si la calle es de doble vía,
// otros vienen de frente. Se cuenta cuántos siguieron su camino antes (esquiva apagada) y ahora, cuántas veces se
// tocaron, si alguno se salió de la calzada y cuánto trabaja el tráfico por cuadro.
// node pipeline/smoke-esquivar.mjs [sitios por caso]
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = globalThis.document || { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const { Traffic } = await import('../src/traffic.js');
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
const { Esquiva, carril, caja, cajasDe, tocan } = await import('../src/esquiva.js');
const { graph, addRoads } = await import('../src/graph.js');
const { Elevated } = await import('../src/elevated.js');
await import('../src/trailer.js'); await import('../src/busurbano.js');

const N = +(process.argv[2] || 6), SOLO = process.argv[3] || '', GRANDES = process.argv[4] === 'grandes';
let semilla = 1;
Math.random = () => { semilla = (semilla * 1103515245 + 12345) & 0x7fffffff; return semilla / 0x7fffffff; };
const DATA = new URL('../public/data/', import.meta.url);
for (const f of fs.readdirSync(new URL('regions/', DATA))) for (const [k, c] of Object.entries(JSON.parse(fs.readFileSync(new URL('regions/' + f, DATA))))) if (c.roads) addRoads(k, c.roads);
const nada = () => {}, hueco = () => new Proxy(nada, { get: (t, k) => (k === Symbol.iterator ? function* () {} : k === Symbol.toPrimitive ? () => 0 : hueco()), apply: () => hueco(), set: () => true });
const world = { blocked: () => false, collide: (p, r, o) => { o.x = o.z = 0; o.hit = false; return o; }, elev: null, closures: [] };
const elev = new Elevated({ add: nada }, world);
{ const d = JSON.parse(fs.readFileSync(new URL('elevated.json', DATA))); for (const t of d.tunnels || []) elev.add('t', t); for (const o of d.overpasses || []) elev.add('o', o); world.elev = elev; }

// el carro sin su modelo: aquí solo importa por dónde va
const malla = () => ({ position: { x: 0, y: 0, z: 0, set: nada }, rotation: { x: 0, y: 0, z: 0, set: nada }, userData: { body: { rotation: {}, position: {}, children: [] }, rear: { children: [], position: { set: nada }, rotation: {}, userData: { body: { rotation: {}, userData: {} } } } }, children: [], traverse: nada, add: nada, visible: true });
for (const t of Object.values(CAR_TYPES)) { t.make = malla; if (!t.trailer) t.onSync = null; }
Vehicle.prototype.sync = function () { this.y = world.elev.surface(this); if (this.t.onSync) this.t.onSync(this); };
function trafico(apagada) {
  const tr = Object.create(Traffic.prototype);
  Object.assign(tr, {
    scene: { add: nada, remove: nada }, world, vehicles: [], peds: [], iguanas: [], timer: 1e9, scaleTimer: 1e9, started: true, scale: 1, dtAvg: 1 / 60, maxCars: 0, maxPeds: 0,
    crowd: { flush: nada, remove: nada, pose: nada, add: () => null }, p3d: { emite: nada }, perros: { begin: nada, end: nada }, multitudes: [], life: { update: nada, stats: () => ({}) }, poses: { cuadro: nada, corta: nada }, daynight: null, _hand: [0, 0, 0],
  });
  tr.updatePed = nada; tr.removeVehicle = (v) => { tr.vehicles.splice(tr.vehicles.indexOf(v), 1); v.fuera = true; };
  tr.esquiva = new Esquiva(tr); tr.esquiva.apagada = apagada;
  return tr;
}

// ---------- los sitios ----------
const sale = (n, e) => n.edges.filter((o) => o !== e && o.drive && !o.steps && (!o.oneway || o.a === n));
const ang = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
function cadena(e, fwd, largo, max = 0.75) {
  const E = [e], M = [fwd ? e.a : e.b, fwd ? e.b : e.a]; let tot = e.len;
  while (tot < largo) {
    const t = M[M.length - 1], f = M[M.length - 2], din = Math.atan2(t.z - f.z, t.x - f.x);
    let b = null, bd = max;
    for (const o of sale(t, E[E.length - 1])) { const n = o.a === t ? o.b : o.a, d = Math.abs(ang(din, Math.atan2(n.z - t.z, n.x - t.x))); if (d < bd && !E.includes(o) && o.t !== 'service' && elev.empalman(E[E.length - 1], o, t)) { bd = d; b = o; } }
    if (!b) return null;
    E.push(b); M.push(b.a === t ? b.b : b.a); tot += b.len;
  }
  const s = [0]; for (let i = 0; i < E.length; i++) s.push(s[i] + Math.hypot(M[i + 1].x - M[i].x, M[i + 1].z - M[i].z));
  return { E, M, s, L: s[s.length - 1] };
}
const en = (c, s, lat) => {
  let i = 0; while (i < c.E.length - 1 && s > c.s[i + 1]) i++;
  const a = c.M[i], b = c.M[i + 1], l = c.s[i + 1] - c.s[i], tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, u = s - c.s[i];
  const k = lat ?? carril(c.E[i]);
  return { x: a.x + tx * u - tz * k, z: a.z + tz * u + tx * k, h: Math.atan2(tz, tx), i, w: c.E[i].w, u, l };
};
const giro = (c, s0, s1) => Math.abs(ang(en(c, s0).h, en(c, s1).h));
const cruceEn = (c, s0, s1) => c.s.some((s, i) => i > 0 && i < c.M.length - 1 && s > s0 && s < s1 && c.M[i].edges.filter((e) => e.drive).length > 2);
const OBS = 150;
// a qué altura va la calle ahí (solo cuenta la vía elevada de esa calle, no la que le pasa por encima)
const elevado = (c, s) => { const p = en(c, s), l = elev.near(p.x, p.z), suyas = elev.viasDe(c.E[p.i]); if (!l) return 0; for (const [q] of l) { if (!suyas.has(q)) continue; const r = elev.project(q, p.x, p.z); if (r && q.kind === 'o' && Math.abs(r.lat) < 1.5 && r.s > q.sA && r.s < q.sB) return Math.max(0, q.prof(r.s)); } return 0; };
const CASOS = {
  'avenida ancha': (e, c) => e.major && e.oneway && en(c, OBS).w >= 9 && giro(c, 110, 190) < 0.2 && !cruceEn(c, 115, 185),
  'avenida angosta': (e, c) => e.major && e.oneway && en(c, OBS).w < 7.2 && en(c, OBS).w >= 6 && giro(c, 110, 190) < 0.2 && !cruceEn(c, 115, 185),
  'avenida doble vía': (e, c) => e.major && !c.E.some((q) => q.oneway) && en(c, OBS).w >= 9.5 && giro(c, 110, 190) < 0.3 && !cruceEn(c, 12, 185),
  'calle de barrio': (e, c) => e.t === 'residential' && !c.E.some((q) => q.oneway) && en(c, OBS).w <= 8 && giro(c, 110, 190) < 0.2 && !cruceEn(c, 115, 185),
  'calle de una vía': (e, c) => e.t === 'residential' && e.oneway && en(c, OBS).w <= 8 && giro(c, 110, 190) < 0.3,
  curva: (e, c) => !elevado(c, OBS) && giro(c, OBS - 22, OBS + 22) > 0.6 && giro(c, OBS - 22, OBS + 22) < 1.8 && !cruceEn(c, 115, 185) && en(c, OBS).w >= 6,
  puente: (e, c) => elevado(c, OBS) > 3 && elevado(c, 5) < 0.2,
  'antes del cruce': (e, c) => cruceEn(c, OBS + 8, OBS + 15) && giro(c, 110, 190) < 0.4 && en(c, OBS).w >= 6.5,
  'después del cruce': (e, c) => cruceEn(c, OBS - 15, OBS - 8) && giro(c, 110, 190) < 0.4 && en(c, OBS).w >= 6.5,
};
const todas = [...new Set([...graph.nodes.values()].flatMap((n) => n.edges))].filter((e) => e.drive && !e.steps && e.t !== 'service' && e.len > 4);
function sitios(caso, n) {
  const out = [];
  semilla = 77;
  for (let k = 0; k < 60000 && out.length < n; k++) {
    const e = todas[Math.floor(Math.random() * todas.length)], fwd = e.oneway || Math.random() < 0.5, c = cadena(e, fwd, 300);
    if (c && CASOS[caso](e, c) && !out.some((o) => Math.hypot(o.M[0].x - c.M[0].x, o.M[0].z - c.M[0].z) < 200)) out.push(c);
  }
  return out;
}
const reves = (c) => { const E = [...c.E].reverse(), M = [...c.M].reverse(), L = c.L, s = c.s.map((x) => L - x).reverse(); return { E, M, s, L }; };
function ponAI(tr, c, s, tipo) {
  const p = en(c, s);
  if (tr.vehicles.some((o) => Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 7 + (o.rear ? 13 : o.t.L / 2) + CAR_TYPES[tipo].L / 2)) return null;
  const v = new Vehicle(world, tipo, p.x, p.z, p.h);
  v.driver = 'ai'; v.y = v.y || 0; v.keep = true;
  const e = c.E[p.i];
  v.ai = { from: c.M[p.i], to: c.M[p.i + 1], edge: e, lane: carril(e), speed: 6, stuck: 0, cola: c.E.slice(p.i + 1) };
  tr.pickNext(v); tr.addVehicle(v);
  return v;
}
const TIPOS = Object.keys(CAR_TYPES).filter((k) => { const t = CAR_TYPES[k]; return t.L > 3.4 && t.L < 5.6 && !t.group && !/moto|metro|rig|_p\d/.test(k); }).slice(0, 12);

const PESADOS = ['trailer40', 'camion', 'bus_urbano', 'sedan', 'basura', 'trailer20'];
// una simulación: devuelve cuántos de los que llegaron por detrás siguieron su camino
export function corre(c, ob, apagada, { n = 6, seg = 75, tipos = TIPOS, dt = 1 / 30, frente = true, hace = null, cada = 7, inicio = null } = {}) {
  const tr = trafico(apagada), q = en(c, OBS);
  semilla = 4242;
  const player = { pos: { x: q.x + 9 * Math.sin(q.h), z: q.z - 9 * Math.cos(q.h) }, vehicle: null };
  let o = null;
  if (ob === 'a pie') { player.pos = { x: q.x, z: q.z }; player.lift = 0; }
  else if (ob) {
    o = new Vehicle(world, tipos[3], q.x, q.z, q.h + (ob === 'accidentado' ? 0.35 : 0));
    o.driver = ob === 'el tuyo' ? 'player' : null; if (o.driver) { player.vehicle = o; player.pos = o.pos; }
    o.own = true; o.dead = ob === 'accidentado';
    if (elevado(c, OBS)) { const l = elev.near(q.x, q.z); for (const [p] of l) { const r = elev.project(p, q.x, q.z); if (r && p.kind === 'o' && Math.abs(r.lat) < 3) { o.el = p; o.sync(); } } }
    tr.addVehicle(o);
  }
  if (inicio) inicio(tr, c, o, player);
  const suyos = [], doble = !c.E.some((e) => e.oneway), R = reves(c), F = [];
  let toques = 0, peor = 0, ms = 0, nm = 0, sig = 0, maxms = 0, mal = 0, encima = 0;
  const montados = new Set();
  const base = Vehicle.prototype.bump;
  Vehicle.prototype.bump = function (imp, ...a) { if (imp > 0.3) { toques++; if (hace) hace('golpe', this, imp); } return base.call(this, imp, ...a); };
  const hist = [];
  for (let k = 0; k < seg / dt; k++) {
    const t = k * dt;
    if (suyos.length < n && t >= sig) { const v = ponAI(tr, c, 12, tipos[suyos.length % tipos.length]); if (v) { suyos.push(v); sig = t + 3.2; } }
    if (doble && frente && k % Math.round(cada / dt) === 0 && t < 50) { const v = ponAI(tr, R, 12, tipos[(k * 7) % tipos.length]); if (v) F.push(v); }
    const t0 = performance.now(); tr.update(dt, player); const d = performance.now() - t0; ms += d; nm++; maxms = Math.max(maxms, d);
    for (const v of tr.vehicles) if (v.ai && v.ai.to && !v.listo) {
      const e = v.ai.edge, L = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z), ox = v.pos.x - e.a.x, oz = v.pos.z - e.a.z;
      const u = (ox * (e.b.x - e.a.x) + oz * (e.b.z - e.a.z)) / L, lat = Math.abs(-ox * (e.b.z - e.a.z) + oz * (e.b.x - e.a.x)) / L;
      if (u > 5 && u < L - 5) { peor = Math.max(peor, lat + v.t.W / 2 - e.w / 2); }
      if (!Number.isFinite(v.pos.x + v.heading)) mal++;
    }
    // ¿alguno quedó metido en otro? (caja contra caja, con 4 cm de tolerancia)
    if (k % 3 === 0) for (const v of tr.vehicles) if (v.ai) for (const w of tr.vehicles) if (w !== v && Math.abs(w.y - v.y) < 2 && Math.hypot(w.pos.x - v.pos.x, w.pos.z - v.pos.z) < 26) {
      if (cajasDe(v, -0.04).some((a) => cajasDe(w, -0.04).some((b) => tocan(a, b)))) { encima++; if (hace && !montados.has(v)) hace('encima', v, w, t); montados.add(v); }
    }
    for (const v of suyos) if (!v.listo && !v.fuera) { const g = Math.hypot(v.pos.x - q.x, v.pos.z - q.z), fx = Math.cos(q.h), fz = Math.sin(q.h); if ((v.pos.x - q.x) * fx + (v.pos.z - q.z) * fz > 14 && g < 60) v.listo = t; }
    for (const L of [suyos, F]) for (const v of L) if (!v.fuera && Math.hypot(v.pos.x - q.x, v.pos.z - q.z) > (L === suyos && !v.listo ? 1e9 : 125)) tr.removeVehicle(v);
    if (hace) hace('cuadro', tr, t, suyos, F, o);
  }
  Vehicle.prototype.bump = base;
  return { n: suyos.length, pasaron: suyos.filter((v) => v.listo).length, toques, peor, montados: montados.size, ms: ms / nm, maxms, mal, cuenta: tr.esquiva.cuenta, frente: F.length, frenteLibre: F.filter((v) => v.fuera).length, tr, suyos, F };
}
export { sitios, CASOS, en, cadena, trafico, ponAI, OBS, Vehicle, world, carril, cajasDe, caja, tocan };

if (process.argv[1] && process.argv[1].endsWith('smoke-esquivar.mjs')) {
  let mal = 0;
  const fallas = [];
  const T = { antes: [0, 0], ahora: [0, 0] }, tiempos = { antes: [], ahora: [] };
  for (const caso of Object.keys(CASOS)) {
    if (SOLO && !caso.includes(SOLO)) continue;
    const S = sitios(caso, N);
    for (const ob of ['accidentado', 'el tuyo', 'de otra persona', 'a pie']) {
      const r = { antes: [0, 0, 0, 0, 0, 0, 0], ahora: [0, 0, 0, 0, 0, 0, 0] };
      for (const c of S) {
        if (ob === 'a pie' && caso === 'puente') continue;
        for (const [k, off] of [['antes', true], ['ahora', false]]) {
          const x = corre(c, ob, off, GRANDES ? { tipos: PESADOS, seg: 90 } : {});
          r[k][0] += x.pasaron; r[k][1] += x.n; r[k][2] += x.toques; r[k][3] = Math.max(r[k][3], x.peor); r[k][4] += x.frenteLibre; r[k][5] += x.frente; r[k][6] += x.montados;
          T[k][0] += x.pasaron; T[k][1] += x.n; tiempos[k].push(x.ms); if (x.mal) mal++;
        }
      }
      const f = (a) => `pasan ${a[0]}/${a[1]}, toques ${a[2]}, encima ${a[6]}, fuera ${a[3].toFixed(1)} m, de frente ${a[4]}/${a[5]}`;
      // se exige: que pasen casi todos donde hay sitio, que nadie choque más que antes y que los de frente sigan circulando
      // (en un puente de 7 m el accidentado queda atravesado: a veces no deja sitio)
      const piso = GRANDES ? 0 : caso === 'avenida angosta' && ob === 'accidentado' ? 0 : caso === 'curva' || caso === 'calle de una vía' || (caso === 'puente' && ob === 'accidentado') ? 0.8 : 0.95;
      if (S.length && r.ahora[1] && (r.ahora[0] < r.ahora[1] * piso || r.ahora[0] < r.antes[0])) fallas.push(`${caso} · ${ob}: solo pasaron ${r.ahora[0]} de ${r.ahora[1]}`);
      if (r.ahora[2] > r.antes[2] + (GRANDES ? 6 : 0) || (!GRANDES && r.ahora[6] > r.antes[6])) fallas.push(`${caso} · ${ob}: choques ${r.ahora[2]} (antes ${r.antes[2]}), encimados ${r.ahora[6]} (antes ${r.antes[6]})`);
      if (r.ahora[4] < r.antes[4] - 2) fallas.push(`${caso} · ${ob}: los de frente se trabaron ${r.ahora[4]}/${r.ahora[5]}`);
      if (S.length) console.log(`${caso} · ${ob} (${S.length} sitios): antes ${f(r.antes)} | ahora ${f(r.ahora)}`);
    }
  }
  const med = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`TOTAL antes ${T.antes.join('/')} ahora ${T.ahora.join('/')}; ms por cuadro antes ${med(tiempos.antes).toFixed(3)} ahora ${med(tiempos.ahora).toFixed(3)}`);
  if (mal) fallas.push('posiciones inválidas');
  if (!T.ahora[1]) fallas.push('no se probó ningún carro');
  if (fallas.length) { console.error('MAL:\n' + fallas.join('\n')); process.exit(1); }
  console.log('bien');
}
