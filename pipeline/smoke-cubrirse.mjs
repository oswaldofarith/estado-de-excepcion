// Al cubrirse en una pelea, las manos quedan delante de la cara y nunca dentro (Node, sin navegador). Mueve a Pelado Sambo, a su
// amigo, al protagonista y a cada peatón en 3D con el código del juego —quietos, caminando cubiertos, cuando les paran un golpe
// y al entrar y salir de la guardia— y mide, punto por punto, a cuánto queda cada mano de la cara.
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodeBaby } from '../src/cafivababy.js';
import { prepara, cuerpoPelado } from '../src/pelado.js';
import { AMIGO } from '../src/amigo.js';
import { Crowd, randomLook } from '../src/crowd.js';
import { makeHero, animateHero, heroFight } from '../src/hero.js';
import { FightLayer, FIGHT, sampleFight } from '../src/fightanim.js';
import { PEATONES3D, decodePeaton } from '../src/peatones3d.js';
import { posar, cuerpoVacio, matrices } from '../src/peatonpose.js';

let fails = 0;
const check = (n, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${extra}`); };
await MeshoptDecoder.ready;
const lee = (f) => JSON.parse(fs.readFileSync(`public/personajes3d/${f}.json`, 'utf8')), DT = 1 / 30;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- la medida: de cada mano a la cabeza ----------
const manda = (ji, jw, n) => Uint8Array.from({ length: n }, (_, i) => { let k = 0; for (let t = 1; t < 4; t++) if (jw[i * 4 + t] > jw[i * 4 + k]) k = t; return ji[i * 4 + k]; });
// lado(i): 1 si el punto es de la mano izquierda, 2 si es de la derecha · due: el hueso que manda en cada punto
const cuerpo = (due, idx, cabeza, lado) => {
  const cara = [], manos = [[], []];
  for (let t = 0; t < idx.length; t += 3) if (due[idx[t]] === cabeza && due[idx[t + 1]] === cabeza && due[idx[t + 2]] === cabeza) cara.push([idx[t], idx[t + 1], idx[t + 2]]);
  for (let i = 0; i < due.length; i++) { const l = lado(i); if (l) manos[l - 1].push(i); }
  return { cara, manos };
};
const aTri = (p, [a, b, c]) => { // de un punto a un triángulo
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap), L = (q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), en = (o, d, t) => L([o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]);
  if (d1 <= 0 && d2 <= 0) return L(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return L(b);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return en(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return L(c);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return en(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return en(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)));
  const n = cruz(ab, ac); return Math.abs(dot(ap, n)) / (Math.hypot(...n) || 1);
};
const RAYOS = [[0.31, 0.93, 0.17], [-0.83, 0.42, 0.35], [-0.2, 0.7, -0.68]];
const dentro = (p, tr) => { let v = 0; for (const D of RAYOS) { let n = 0; for (const [a, b, c] of tr) { const e1 = sub(b, a), e2 = sub(c, a), h = cruz(D, e2), A = dot(e1, h); if (Math.abs(A) < 1e-12) continue; const s = sub(p, a), u = dot(s, h) / A; if (u < 0 || u > 1) continue; const q = cruz(s, e1), w = dot(D, q) / A; if (w < 0 || u + w > 1) continue; if (dot(e2, q) / A > 1e-6) n++; } v += n & 1; } return v >= 2; };
// P(i): dónde está el punto i, en metros de su cuerpo · devuelve lo más cerca de cada mano (cm) y cuántos puntos están dentro
function mide(c, P, cada = 3) {
  const tr = c.cara.map((t) => t.map(P)), lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const t of tr) for (const p of t) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  return c.manos.map((M) => { let d = 0.12, n = 0; for (let j = 0; j < M.length; j += cada) { const p = P(M[j]); if (p.some((x, k) => x < lo[k] - d || x > hi[k] + d)) continue; for (const t of tr) d = Math.min(d, aTri(p, t)); if (p.every((x, k) => x >= lo[k] && x <= hi[k]) && dentro(p, tr)) n++; } return { cm: d * 100, n }; });
}
const junta = (r, m, cual) => m.forEach((x, l) => { r.n += x.n; if (x.cm < r.cm) { r.cm = x.cm; r.donde = `${l ? 'derecha' : 'izquierda'}, ${cual}`; } });
const nuevo = () => ({ cm: 99, n: 0, donde: '' }), dice = (r) => `a ${r.cm.toFixed(1)} cm (mano ${r.donde}), ${r.n} puntos dentro`;

// ---------- Pelado, su amigo y el protagonista, con la multitud y los pasos del juego ----------
const RUMBOS = Object.keys(FIGHT).filter((k) => /^cubre/.test(k));
check('la guardia camina en las ocho direcciones', RUMBOS.length === 8, RUMBOS.join(' '));
const v = new THREE.Vector3(), I = new THREE.Matrix4();
function prueba(nombre, raiz, mesh, lay, cuadro, lado, cabeza) {
  const G = mesh.geometry, si = G.attributes.skinIndex.array, sw = G.attributes.skinWeight.array, pos = G.attributes.position, c = cuerpo(manda(si, sw, pos.count), G.index.array, cabeza, lado(manda(si, sw, pos.count), pos.array));
  check(`${nombre}: tiene cara y dos manos que medir`, c.cara.length > 100 && c.manos.every((m) => m.length > 40), `${c.cara.length} triángulos, ${c.manos.map((m) => m.length).join(' y ')} puntos`);
  const dp = G.morphAttributes.position && G.morphAttributes.position[0].array;
  const mira = () => { raiz.updateMatrixWorld(true); mesh.skeleton.update(); I.copy(raiz.matrixWorld).invert(); const w = dp ? mesh.morphTargetInfluences[0] : 0; return mide(c, (i) => { v.fromBufferAttribute(pos, i); if (w) { v.x += dp[i * 3] * w; v.y += dp[i * 3 + 1] * w; v.z += dp[i * 3 + 2] * w; } mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld).applyMatrix4(I); return [v.x, v.y, v.z]; }); };
  const pasa = (clip, fade, seg, cada, r, cual, desde = 0) => { if (clip) lay.play(clip, { fade }); else lay.stop(); for (let k = 0, t = 0; t < seg - 1e-6; k++, t += DT) { cuadro(DT); if (r && t >= desde && k % cada === 0) junta(r, mira(), cual); } };
  const TOPE = 3; let r = nuevo(); pasa('ready', 0.1, 0.5, 9, null);
  pasa('guard', 0.12, 0.3, 2, r, 'al subir la guardia'); pasa('guard', 0.12, 1, 6, r, 'quieto'); check(`${nombre}: sube la guardia y se queda cubierto`, r.cm > TOPE && !r.n, dice(r));
  r = nuevo(); for (const k of RUMBOS) pasa(k, 0.14, 0.7, 4, r, k); check(`${nombre}: camina cubierto a todos lados`, r.cm > TOPE && !r.n, dice(r));
  r = nuevo(); for (const k of ['guard', 'cubreB', 'guard']) { pasa(k, 0.12, 0.2, 9, null); pasa('blockHit', 0.04, 0.34, 1, r, 'al parar un golpe'); } check(`${nombre}: para golpes con los brazos`, r.cm > TOPE && !r.n, dice(r));
  r = nuevo(); for (const k of ['ready', 'punchR', 'guard', 'hookL', 'guard', 'hitHigh', 'guard', null]) pasa(k, 0.12, 0.34, 3, r, `hacia ${k || 'los brazos sueltos'}`); check(`${nombre}: pasa de la guardia a pegar, a recibir y a soltar los brazos`, r.cm > 1.5 && !r.n, dice(r));
}
for (const [id, o] of [['pelado-sambo'], ['amigo-pelado', AMIGO]]) {
  const j = lee(id), d = decodeBaby(j); d.id = id; d.mat = new THREE.MeshBasicMaterial(); prepara(d, o);
  const esc = new THREE.Scene(), cr = new Crowd(esc, 1, false), h = cr.add(Object.assign(randomLook(() => 0.4, { kind: 'man' }), { scale: 1, wide: 1, acc: null, stoop: 0, dressed: true })); h.look.idles = ['rest'];
  h.m3 = cuerpoPelado(d, esc); h.fx = new FightLayer(); const m3 = h.m3, y = j.juntas.mano[1] + 0.01, L = m3.bones ? m3.bones : m3.mesh.skeleton.bones;
  const cuadro = (dt) => { h.fx.update(dt); cr.pose(h, 0, 0, 0, 0, 0, 0); cr.flush(dt); }; h.fx.play('ready'); cuadro(DT);
  prueba(id, m3.g, m3.mesh, h.fx, cuadro, (due, p) => (i) => { const u = due[i], b = L[u] && p[i * 3 + 1] < y && Math.abs(p[i * 3 + 2]) > 0.15 && (u === 5 || u === 7 || u === 14 || u === 15); return b ? (p[i * 3 + 2] > 0 ? 2 : 1) : 0; }, 3);
}
{
  const g = makeHero(), N = g.userData.bones.map ? g.userData.mesh.skeleton.bones.map((b) => b.name) : [], lay = heroFight(g), es = N.map((n) => (/^(hand|fing|fing2|thumb)[LR]$/.test(n) ? (n.endsWith('R') ? 2 : 1) : 0));
  prueba('protagonista', g, g.userData.mesh, lay, (dt) => { lay.update(dt); animateHero(g, 0, dt); }, (due) => (i) => es[due[i]], 3);
  lay.play('punchR', { fade: 0.06 }); for (let k = 0; k < 6; k++) { lay.update(DT); animateHero(g, 0, DT); } check('protagonista: al pegar, sus golpes de siempre', g.userData.cu.w < 0.03, g.userData.cu.w.toFixed(3));
}

// ---------- la gente de la calle que se defiende ----------
{
  const Q = new Float32Array(56), h = new Float32Array(3), M = new Float32Array(14 * 12), mal = []; let peor = nuevo(), cuantos = 0;
  for (const id of Object.keys(PEATONES3D)) {
    if (PEATONES3D[id].con || PEATONES3D[id].par) continue; const j = lee(id), d = decodePeaton(j, {}), p = d.attrs.position.array, ji = d.attrs.aHu.array, jw = d.attrs.aPe.array, n = p.length / 3, y = j.juntas.mano[1] + 0.01, due = manda(ji, jw, n), r = nuevo();
    const c = cuerpo(due, d.cerca.array, 3, (i) => (p[i * 3 + 1] < y ? (due[i] === 7 ? 2 : due[i] === 5 ? 1 : 0) : 0)); if (d.d.fija) c.manos[1] = []; // la derecha va en la correa del bolso
    for (const [k, t] of [['guard', 0], ['guard', 0.5], ['blockHit', 0.06], ['blockHit', 0.15], ['cubreB', 0.25], ['cubreL', 0.5], ['cubreFR', 0.75]]) {
      sampleFight(FIGHT[k], t, Q, h); const E = cuerpoVacio(); posar(E, d.d, Q, h[0], h[1], h[2], 1, [0, 0, 0, 1], 0, 0, 0, 1); matrices(E, d.d, M, 0);
      junta(r, mide(c, (i) => { const o = [0, 0, 0]; let s = 0; for (let q = 0; q < 4; q++) { const w = jw[i * 4 + q]; if (!w) continue; s += w; const e = ji[i * 4 + q] * 12; for (let a = 0; a < 3; a++) o[a] += w * (M[e + a * 4] * p[i * 3] + M[e + a * 4 + 1] * p[i * 3 + 1] + M[e + a * 4 + 2] * p[i * 3 + 2] + M[e + a * 4 + 3]); } return [o[0] / s, o[1] / s, o[2] / s]; }), k);
    }
    cuantos++; if (r.n || r.cm < 0.6) mal.push(`${id} ${dice(r)}`); if (r.cm < peor.cm) { peor = r; peor.donde = `${id}, ${r.donde}`; }
  }
  check(`los ${cuantos} peatones en 3D: las manos no tocan la cara ni la gorra`, cuantos > 15 && !mal.length, mal.join(' · ') || dice(peor));
}

// ---------- la pelea sigue igual: lo que duran y cuándo pegan ----------
check('cubrirse dura lo mismo', FIGHT.guard.dur === 1 && FIGHT.blockHit.dur === 0.32 && RUMBOS.every((k) => FIGHT[k].dur === 1), `${FIGHT.guard.dur}, ${FIGHT.blockHit.dur}`);
console.log(fails ? `\n${fails} fallas` : '\nTodo bien'); process.exit(fails ? 1 : 0);
