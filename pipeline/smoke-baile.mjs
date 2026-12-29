// Prueba rápida de los pasos de baile de las Cafivas (Node, sin navegador): que cada paso empiece y termine en su sitio, que ninguna
// resbale, se hunda, doble de más las rodillas ni ponga las palmas hacia el piso, que pasen de un paso a otro sin saltos, y que en la
// misión no hagan el mismo a la vez ni bailen mientras saludan, caminan o miran la pelea.
//   node pipeline/smoke-baile.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BAILES, BPM, cuadro, esBaile, ronda, entra } from '../src/baile.js';
import { POSES, esPose } from '../src/poses.js';
import { decodeBaby, makeBaby } from '../src/cafivababy.js';
import { ESTILO_QUEEN } from '../src/cafivaqueen.js';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (t[k] = (...a) => (k === 'measureText' ? { width: 10 } : k.startsWith('create') || k === 'getImageData' ? { addColorStop() {}, data: new Uint8ClampedArray(4 * (a[2] || 1) * (a[3] || 1)) } : undefined))), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
const { Cafivas, TURNOS, TANDA, leToca } = await import('../src/cafivas.js');

let fails = 0;
const check = (n, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${extra}`); };
await MeshoptDecoder.ready;
const IDS = ['baby', 'diva', 'sweet', 'queen'], DT = 1 / 60;

// ---------- la coreografía ----------
check('ocho pasos con su nombre, y son gestos', BAILES.length === 8 && new Set(BAILES.map((b) => b.nombre)).size === 8 && BAILES.every((b) => b.nombre && esBaile(b.id) && esPose(b.id)), BAILES.map((b) => b.nombre).join(', '));
check('las poses de los demás siguen siendo las de antes', !POSES.some((p) => esBaile(p.id)));
for (const { id, nombre } of BAILES) {
  const n = ronda(id), mal = []; let ant = null;
  for (const p of [0, n - 1e-6]) { const c = cuadro(id, p); if (c.w > -0.99 || c.vuelta > 1e-3 || c.pies.some((f) => Math.abs(f.x) > 1e-3 || Math.abs(f.z) > 1e-3 || f.sube > 1e-3)) mal.push(`en ${p.toFixed(1)} no está en su sitio`); }
  for (let p = 0; p <= n * 2; p += 1 / 32) {
    const c = cuadro(id, p), v = [c.w, c.cad, c.giro, ...c.pecho, ...c.cab, c.bota, ...c.pies.flatMap((f) => [f.x, f.z, f.abre, f.sube]), ...c.manos.flatMap((m) => (m.cintura ? [] : [...m.P, ...m.f, ...m.n]))];
    if (v.some((x) => !Number.isFinite(x))) { mal.push('valores rotos en ' + p); break; }
    if (c.pies[0].sube > 0.05 && c.pies[1].sube > 0.05) mal.push(`los dos pies en el aire en ${p}`);
    if (c.pies[0].sube > 0.5 && c.w < -0.6 || c.pies[1].sube > 0.5 && c.w > 0.6) mal.push(`levanta el pie en que está parada en ${p}`);
    if (ant) { const d = Math.max(...v.map((x, i) => Math.abs(x - ant[i]))); if (d > 0.45) mal.push(`salta ${d.toFixed(2)} en ${p}`); } ant = v;
  }
  check(`${nombre}: la ronda cierra y no salta`, !mal.length && 16 % n === 0, mal.slice(0, 3).join(' · '));
}

// ---------- en el cuerpo de cada una ----------
const PADRE = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12, 5, 7];
const qv = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const qq = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const dis = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const arma = (id) => {
  const d = decodeBaby(JSON.parse(fs.readFileSync(`public/personajes3d/cafiva-${id}.json`, 'utf8'))); d.id = 'cafiva-' + id; if (id === 'queen') d.estilo = ESTILO_QUEEN; d.mat = new THREE.MeshBasicMaterial();
  const g = makeBaby(d, { mirada: true }); return { g, u: g.userData, d };
};
const mide = ({ u, d }) => { // dónde quedó cada hueso, las suelas y las rodillas
  const P = [], Q = []; for (let i = 0; i < 14; i++) { const b = u.bones[i], p = b.position, q = [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], k = PADRE[i]; if (k < 0) { P.push([p.x, p.y, p.z]); Q.push(q); } else { const r = qv(Q[k], [p.x, p.y, p.z]); P.push(r.map((v, j) => v + P[k][j])); Q.push(qq(Q[k], q)); } }
  const suela = [10, 13].map((f) => d.suela.map((s) => qv(Q[f], [s[0], s[1], s[2]]).map((v, j) => v + P[f][j])));
  const rod = [[8, 9, 10], [11, 12, 13]].map(([a, k, f]) => { const x = P[a].map((v, i) => v - P[k][i]), y = P[f].map((v, i) => v - P[k][i]); return 180 - Math.acos(Math.max(-1, Math.min(1, (x[0] * y[0] + x[1] * y[1] + x[2] * y[2]) / Math.hypot(...x) / Math.hypot(...y)))) * 57.2958; });
  const D = u.S.ge.dedos, palma = [], mano = []; if (D) for (let h = 0; h < D.n; h++) { const q = [...D.at.iQ.array.slice(h * 4, h * 4 + 4)], L = D.at.iF.array[h * 4 + 3]; palma.push(qv(q, [0, 0, -L])[1]); mano.push([...D.at.iP.array.slice(h * 4, h * 4 + 3)]); }
  return { P, suela, rod, palma, mano };
};
const BODY = {};
for (const id of IDS) {
  const o = BODY[id] = arma(id), { u } = o, mal = [], R = { salto: 0, resb: 0, piso: 0, apoyo: 0, alta: 0, palma: 0 }; let t = 0, solo = false, tarda = 0;
  const anda = (gesto, seg, quien, estricto = true) => {
    let a = null, listo = false; for (let i = 0; i < seg * 60; i++) {
      t += DT; u.gesto = gesto; u.compas = solo ? null : (t * BPM) / 60; u.posa(DT, { act: 'talk' }); const m = mide(o); if (solo && u.S.ge.po.id === gesto && u.S.ge.po.w >= 1 && !listo) { listo = true; if (solo !== 'baile-vuelta') tarda = Math.max(tarda, i / 60); }
      if (m.P.flat().some((x) => !Number.isFinite(x))) { mal.push(quien + ': valores rotos'); return; }
      const po = u.S.ge.po || { w: 0 }, piso = Math.min(...m.suela.flat().map((s) => s[1])); R.piso = Math.max(R.piso, Math.abs(piso)); if (Math.abs(piso) > 0.004) mal.push(`${quien}: suela a ${(piso * 1000).toFixed(0)} mm`);
      if (a) { const s = Math.max(...m.P.map((p, j) => dis(p, a.P[j]))); R.salto = Math.max(R.salto, s); if (s > 0.075) mal.push(`${quien}: salta ${(s * 100).toFixed(1)} cm`); }
      if (estricto && a && po.w >= 1 && a.w >= 1 && po.mz >= 1 && esBaile(po.id)) {
        const c = cuadro(po.id, po.pulso), c0 = cuadro(po.id, po.pulso - (DT * BPM) / 60);
        for (let k = 0; k < 2; k++) if (c.pies[k].sube < 0.01 && c0.pies[k].sube < 0.01) { const p = m.suela[k][1], q = a.suela[k][1], r = Math.hypot(p[0] - q[0], p[2] - q[2]); R.resb = Math.max(R.resb, r); if (r > 0.004) mal.push(`${quien}: resbala ${(r * 1000).toFixed(1)} mm`); }
        if (Math.abs(c.w) > 0.8) { const r = m.rod[c.w > 0 ? 1 : 0]; R.apoyo = Math.max(R.apoyo, r); if (r > 32) mal.push(`${quien}: rodilla de apoyo a ${r.toFixed(0)}°`); }
        const r = Math.max(...m.rod); R.alta = Math.max(R.alta, r); if (r > 62) mal.push(`${quien}: rodilla a ${r.toFixed(0)}°`);
        if (m.mano.length !== 2) mal.push(`${quien}: ${m.mano.length} manos`);
        // ni palmas al piso ni brazos pegados al cuerpo
        for (let h = 0; h < m.palma.length; h++) { R.palma = Math.min(R.palma, m.palma[h]); if (m.palma[h] < -0.62) mal.push(`${quien}: la palma mira al piso (${m.palma[h].toFixed(2)})`); }
        for (const [h, e, w] of [[4, 5, 0], [6, 7, 1]]) { const H = m.P[h], E = m.P[e], M = m.mano[w]; if (!M) continue; const f = Math.hypot(M[0] - H[0], M[2] - H[2]); if (f < 0.12 && M[1] < H[1] && dis(H, M) > 0.9 * (dis(H, E) + dis(E, M))) mal.push(`${quien}: el brazo cuelga pegado al cuerpo`); if (dis(E, H) < 0.1) mal.push('codo'); }
        if (dis(m.mano[0], m.mano[1]) < 0.045) mal.push(`${quien}: una mano dentro de la otra`);
      }
      a = m; a.w = po.w;
    }
  };
  anda(null, 1.5, 'quieta', false);
  for (const b of BAILES) { anda(b.id, 12, b.nombre); if (u.S.ge.po.id !== b.id) mal.push(`${b.nombre}: no llegó a bailarlo`); }
  anda(null, 6, 'al terminar', false); if (u.S.ge.w !== 0) mal.push('no termina de bailar');
  // a cualquier rato: que entre y salga en medio de una ronda sin saltos (la vuelta espera a dar la cara y la termina)
  for (let k = 0; k < 16; k++) { anda(BAILES[(k * 3 + 7) % 8].id, 3.7 + (k % 5) * 0.41, 'entra y sale'); anda(null, 0.9 + (k % 3) * 0.6, 'entra y sale', false); }
  // en Admin, sin música de fondo: tocar otro baile lo cambia enseguida (desde la vuelta, al dar la cara)
  anda(null, 5, 'antes de Admin', false); solo = 'baile-salsa'; anda(solo, 1.7, 'Admin', false);
  for (let k = 0; k < 14; k++) { const b = BAILES[(k * 5 + 1) % 8].id; anda(b, solo === 'baile-vuelta' ? 5.6 : 1.9 + (k % 4) * 0.37, 'Admin'); if (u.S.ge.po.id !== b) mal.push('Admin: no cambia a ' + b); solo = b; }
  if (tarda > 1.5) mal.push(`Admin: tarda ${tarda.toFixed(1)} s en cambiar`); solo = false;
  anda(null, 5, 'al final', false); anda('baile-salsa', 3, 'antes de caminar', false); for (let k = 0; k < 40; k++) u.posa(DT, { v: 1.6 }); if (u.S.ge.w > 0) mal.push('camina bailando'); u.gesto = null;
  check(`${id}: los ocho pasos`, !mal.length, `${[...new Set(mal)].slice(0, 5).join(' · ')} | salto ${(R.salto * 100).toFixed(1)} cm, resbala ${(R.resb * 1000).toFixed(1)} mm, rodilla de apoyo ${R.apoyo.toFixed(0)}°, la otra ${R.alta.toFixed(0)}°, palma ${R.palma.toFixed(2)}, en Admin cambia en ${tarda.toFixed(1)} s`);
}

// ---------- los turnos ----------
{
  const L = TURNOS.baby.length; let igual = 0, todas = 0, nadie = 0;
  for (let k = 0; k < L; k++) { const q = IDS.map((id) => leToca(id, k * TANDA + 0.5)), b = q.filter(Boolean); if (new Set(b).size !== b.length) igual++; if (b.length === 4) todas++; if (!b.length) nadie++; }
  check('nunca dos el mismo paso a la vez, siempre alguna baila y alguna conversa', !igual && !todas && !nadie, [igual, todas, nadie].join());
  check('cada una hace al menos cinco pasos distintos, y conversa entre medio', IDS.every((id) => TURNOS[id].length === L && TURNOS[id].includes(null) && new Set(TURNOS[id].filter(Boolean)).size >= 5 && TURNOS[id].every((b) => !b || esBaile('baile-' + b))));
  check('ninguna empieza el paso que otra está terminando', IDS.every((a) => IDS.every((b) => a === b || TURNOS[a].every((p, k) => !p || TURNOS[b][(k + 1) % L] !== p))));
  check('entre las cuatro salen los ocho', new Set(IDS.flatMap((id) => TURNOS[id]).filter(Boolean)).size === 8);
}

// ---------- en la misión: afuera de SA y junto al carro ----------
{
  const P = { pos: { x: 500, z: 0 } }, C = new Cafivas({ traffic: { scene: { add() {} }, crowd: { body: {} }, peds: [] }, world: {}, player: P, places: {} }); C.y = () => 0;
  const pone = () => { C.g.clear(); [['baby', 0.15, 0, 'phone'], ['queen', -1.75, 1.5, 'talk'], ['diva', -2.2, 0.2, 'talk'], ['sweet', -1.4, -1.2, 'talk']].forEach(([id, x, z, act]) => C.g.set(id, { id, m: BODY[id].g, x, z, act, heading: id === 'baby' ? 0 : Math.atan2(0.1 - z, -1.3 - x), va: null })); };
  const corre = (seg, cada) => { for (let i = 0; i < seg * 30; i++) { C.posa(1 / 30); cada && cada(i / 30); } };
  const ge = (id) => BODY[id].u.S.ge, baila = (id) => ge(id).w > 0.05 && esBaile(ge(id).po.id);
  pone(); C.cerca = 'espera'; corre(3); const vistos = {}, rato = {}; let iguales = 0, camina = 0, n = 0; const z0 = {};
  corre(170, () => { n++; const q = IDS.filter(baila); for (const id of q) { (vistos[id] ||= new Set()).add(ge(id).po.id); rato[id] = (rato[id] || 0) + 1; } const w = q.filter((id) => ge(id).w >= 1 && ge(id).po.mz >= 1).map((id) => ge(id).po.id); if (new Set(w).size !== w.length) iguales++; const b = C.g.get('baby'); if (baila('baby') && z0.z != null && Math.abs(b.z - z0.z) > 1e-6) camina++; if (Math.abs(b.z) > 0.3) z0.anda = 1; z0.z = b.z; });
  check('de lejos: cada una baila varios pasos y también hace lo de siempre', IDS.every((id) => vistos[id] && vistos[id].size >= 5 && rato[id] / n > 0.3 && rato[id] / n < 0.85) && z0.anda === 1, IDS.map((id) => `${id} ${vistos[id] && vistos[id].size} pasos, ${Math.round((100 * rato[id]) / n)}%`).join(' · '));
  check('no coinciden en el paso, y Baby no camina bailando', !iguales && !camina, `${iguales} ${camina}`);
  // llegas: dejan de bailar, te saludan y recién después siguen
  let malos = 0; for (let r = 0; r < 8; r++) { P.pos.x = 500; corre(11 + r * 3.3); P.pos.x = 9; const sal = {}; let t1 = 0; corre(9, (t) => { t1 = t; for (const id of IDS) { const V = C.g.get(id).va, s0 = id === 'baby' ? 4 : 3.2; if (V.saludo < s0 && V.saludo > 0) { sal[id] ??= t; if (ge(id).w > 0) malos++; } } }); if (IDS.some((id) => sal[id] == null || sal[id] > 4.8)) { malos++; console.log('     ', r, JSON.stringify(sal)); } }
  check('al llegar, primero saludan: ninguna saluda bailando', !malos, malos);
  // ya saludaron: siguen bailando y dan la cara
  { const b = {}; let ang = 0; corre(60, () => { for (const id of IDS) if (baila(id)) { b[id] = 1; const o = C.g.get(id), q = Math.atan2(P.pos.z - o.z, P.pos.x - o.x); ang = Math.max(ang, Math.abs(q - o.heading)); } }); check('ya saludadas, siguen la fiesta de frente a ti', IDS.every((id) => b[id]) && ang < 0.45, ang.toFixed(2)); }
  C.cerca = 'pelea'; corre(4); let enPelea = 0; corre(20, () => { enPelea += IDS.filter(baila).length; }); check('en la pelea no baila nadie', !enPelea, enPelea);
  pone(); C.cerca = 'casa'; const h = {}; corre(80, () => { IDS.filter(baila).forEach((id) => { h[id] = 1; }); }); check('al llegar a la casa también bailan', IDS.every((id) => h[id]));
}
check('de una vuelta empezada no se entra', entra('baile-vuelta', 0) && !entra('baile-vuelta', 2) && entra('baile-salsa', 2));
console.log(fails ? `${fails} FALLAS` : 'todo bien'); process.exit(fails ? 1 : 0);
