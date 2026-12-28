// Prueba rápida del Amigo de Pelado Sambo en 3D (Node, sin navegador): que el modelo pese lo que aguanta un celular y que, movido por
// la multitud de verdad (crowd.js) y sus golpes (fightanim.js), en ninguna postura se rompa, se hunda ni flote.
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodeBaby } from '../src/cafivababy.js';
import { prepara, cuerpoPelado } from '../src/pelado.js';
import { AMIGO } from '../src/amigo.js';
import { Crowd, randomLook, stepWalk } from '../src/crowd.js';
import { FightLayer, FIGHT } from '../src/fightanim.js';

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const F = 'public/personajes3d/amigo-pelado';
const kb = (f) => fs.statSync(f).size / 1024;
await MeshoptDecoder.ready;
const j = JSON.parse(fs.readFileSync(F + '.json', 'utf8'));
check('pesa menos de 280 KB con su textura', kb(F + '.json') + kb(F + '.webp') < 280, Math.round(kb(F + '.json') + kb(F + '.webp')) + ' KB');
check('hasta 12.500 triángulos', j.ni / 3 <= 12500 && j.nv < 65536, `${j.ni / 3} triángulos, ${j.nv} vértices`);
const d = decodeBaby(j); d.mat = new THREE.MeshBasicMaterial(); prepara(d, AMIGO);
const A = d.geo.attributes, n = A.position.count, ji = A.skinIndex.array, jw = A.skinWeight.array, idx = d.geo.index.array, dp = d.geo.morphAttributes.position[0].array;
let mal = 0;
for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) { s += jw[i * 4 + k]; if (ji[i * 4 + k] > 15) mal++; } if (s !== 255) mal++; }
check('cada punto repartido entre los 14 huesos y las dos manos', mal === 0, mal + ' malos');
let man = 0, otro = 0;
for (let i = 0; i < n; i++) if (Math.hypot(dp[i * 3], dp[i * 3 + 1], dp[i * 3 + 2]) > 1e-4) { if (A.position.getY(i) > 0.6 && Math.abs(A.position.getZ(i)) > 0.2) man++; else otro++; }
check('el puño solo mueve las manos', man > 200 && otro === 0, `${man} puntos de las manos, ${otro} de otra parte`);

// una persona de la multitud con su cuerpo, como en la misión
const esc = new THREE.Scene(), cr = new Crowd(esc, 4), s = 1.03 * 1.45;
const h = cr.add(Object.assign(randomLook(Math.random, { kind: 'man' }), { scale: s, wide: 1, acc: null, stoop: 0, phone: true, dressed: true, fixed: {} })), otra = cr.add(randomLook(Math.random, { kind: 'man' }));
h.m3 = cuerpoPelado(d, esc);
const C = h.m3, a = new THREE.Vector3();
const p = new Float32Array(n * 3), P0 = new Float32Array(n * 3);
const mide = () => {
  C.g.updateMatrixWorld(true); C.mesh.skeleton.update();
  const B = C.mesh.skeleton.boneMatrices, w1 = C.mesh.morphTargetInfluences[0], M = C.g.matrixWorld;
  p.fill(0);
  let lo = Infinity, hi = -Infinity, nan = 0, largo = 0;
  for (let i = 0; i < n * 3; i++) P0[i] = A.position.array[i] + dp[i] * w1;
  for (let i = 0; i < n; i++) {
    const x = P0[i * 3], y0 = P0[i * 3 + 1], z = P0[i * 3 + 2];
    a.set(0, 0, 0);
    for (let k = 0; k < 4; k++) { const w = jw[i * 4 + k] / 255, e = ji[i * 4 + k] * 16; if (w) { a.x += w * (B[e] * x + B[e + 4] * y0 + B[e + 8] * z + B[e + 12]); a.y += w * (B[e + 1] * x + B[e + 5] * y0 + B[e + 9] * z + B[e + 13]); a.z += w * (B[e + 2] * x + B[e + 6] * y0 + B[e + 10] * z + B[e + 14]); } }
    // boneMatrices trae ya el mundo; se le quita para medir en su tamaño propio
    p[i * 3] = a.x; p[i * 3 + 1] = a.y; p[i * 3 + 2] = a.z;
    if (!Number.isFinite(a.y)) nan++; lo = Math.min(lo, a.y); hi = Math.max(hi, a.y);
  }
  const ar = (q, i, k, e) => Math.hypot(q[i * 3] - q[k * 3], q[i * 3 + 1] - q[k * 3 + 1], q[i * 3 + 2] - q[k * 3 + 2]) / e;
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) largo = Math.max(largo, ar(p, idx[t + e], idx[t + (e + 1) % 3], s) - ar(P0, idx[t + e], idx[t + (e + 1) % 3], 1));
  return { lo, hi, nan, largo };
};
const nuevo = () => ({ lo: Infinity, flota: -Infinity, largo: 0, nan: 0, hi: -Infinity, bajo: Infinity });
const anota = (r, m) => { r.lo = Math.min(r.lo, m.lo); r.flota = Math.max(r.flota, m.lo); r.largo = Math.max(r.largo, m.largo); r.nan += m.nan; r.hi = Math.max(r.hi, m.hi); r.bajo = Math.min(r.bajo, m.hi); return r; };
const ver = (r) => `del piso ${(r.lo * 100).toFixed(1)} a ${(r.flota * 100).toFixed(1)} cm, estira ${(r.largo * 100).toFixed(1)} cm, alto ${r.bajo.toFixed(2)}–${r.hi.toFixed(2)} m`;
const DT = 1 / 30, paso = { phase: 0, swing: 0, bob: 0 };
const cuadro = (hd = 0) => { cr.flush(DT); cr.pose(h, 0, 0, 0, hd, paso.swing, paso.bob); };
const bien = (r, hunde = -0.05, flota = 0.05) => r.nan === 0 && r.lo > hunde && r.flota < flota && r.largo < 0.17;

let r = nuevo(); h.act = 'talk';
for (let i = 0; i < 240; i++) { cuadro(); if (i % 8 === 0) anota(r, mide()); }
check('conversando, parado en el piso', bien(r, -0.02, 0.02) && r.hi > 2.6 && r.hi < 2.95, ver(r));
check('la figura de la multitud no se dibuja debajo', (() => { const T = cr.data.length / 4 / 4; const f = h.i * T * 4; return Math.hypot(cr.data[f], cr.data[f + 1], cr.data[f + 2]) < 1e-6; })());
cr.pose(otra, 5, 0, 0, 0, 0, 0);
check('la de los demás sí', (() => { const T = cr.data.length / 4 / 4; const f = otra.i * T * 4; return Math.hypot(cr.data[f], cr.data[f + 1], cr.data[f + 2]) > 0.5; })());
// hacia dónde mira: la cabeza va con el cuerpo (de pie y en guardia), no se le va a un lado
const giroCabeza = () => { C.g.updateMatrixWorld(true); const f = new THREE.Vector3(1, 0, 0).applyQuaternion(C.bones[3].getWorldQuaternion(new THREE.Quaternion())); return Math.atan2(f.z, f.x); };
const dif = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y))) * 180 / Math.PI;
r = nuevo();
for (let i = 0; i < 120; i++) { stepWalk(paso, 1.4, DT); cuadro(); if (i > 20 && i % 3 === 0) anota(r, mide()); }
check('caminando no se hunde ni flota', bien(r), ver(r));
paso.swing = paso.bob = 0;
const lay = (h.fx = new FightLayer());
let peorG = 0;
lay.play('ready');
for (let i = 0; i < 60; i++) { lay.update(DT); cuadro(1.1); if (i > 25) peorG = Math.max(peorG, dif(giroCabeza(), 1.1)); }
check('en guardia, la cara apunta a donde mira el cuerpo', peorG < 20, peorG.toFixed(1) + '°');
check('en guardia cierra los puños', C.mesh.morphTargetInfluences[0] > 0.98);
for (const k of Object.keys(FIGHT)) {
  r = nuevo(); lay.play('ready'); for (let i = 0; i < 20; i++) { lay.update(DT); cuadro(); }
  const t = lay.play(k); for (let i = 0; i < Math.ceil(Math.min(t, 3) / DT) + 4; i++) { lay.update(DT); cuadro(); if (i % 2 === 0) anota(r, mide()); }
  check(`golpe «${k}»`, bien(r, -0.07, 0.07), ver(r));
}
lay.play('fall'); for (let i = 0; i < 90; i++) { lay.update(DT); cuadro(); }
r = anota(nuevo(), mide());
check('noqueado queda tendido en el piso', r.hi < 0.75 && bien(r, -0.05, 0.03), ver(r));
lay.stop(); for (let i = 0; i < 60; i++) { lay.update(DT); cuadro(); }
check('al terminar vuelve a pararse y abre las manos', anota(nuevo(), mide()).hi > 2.6 && C.mesh.morphTargetInfluences[0] < 0.02);
let gira = 0; h.act = 'talk';
for (let i = 0; i < 300; i++) { cr.flush(DT); cr.pose(h, 3, 0.2, -4, 2.2, 0, 0); if (i > 60) gira = Math.max(gira, dif(giroCabeza(), 2.2)); }
check('queda donde se lo pone', C.g.position.distanceTo(new THREE.Vector3(3, 0.2, -4)) < 1e-6);
check('conversando mira al frente, con el vaivén de siempre', gira < 18, gira.toFixed(1) + '°');
cr.remove(h);
check('al irse no deja nada', !C.g.parent && !h.m3);
check('en la misión, solo Pelado y su amigo tienen este cuerpo', /const CUERPO = \{ pelado: cargaPelado, amigo: cargaAmigo \}/.test(fs.readFileSync('src/cafivas.js', 'utf8')));
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
