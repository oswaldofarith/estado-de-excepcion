// Prueba rápida de Cafiva Sweet en 3D (Node, sin navegador): que el modelo pese lo que aguanta un celular, que el
// esqueleto calce con las capturas del juego y que en ninguna postura se rompa, se hunda ni flote.
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodeBaby, makeBaby } from '../src/cafivababy.js';
import { CAFIVAS3D } from '../src/cafivas3d.js';
import { HERO_ANIMS } from '../src/heroanim-data.js';

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const F = 'public/personajes3d/cafiva-sweet';
const kb = (f) => fs.statSync(f).size / 1024;
await MeshoptDecoder.ready;
const j = JSON.parse(fs.readFileSync(F + '.json', 'utf8'));
check('pesa menos de 280 KB con su textura', kb(F + '.json') + kb(F + '.webp') < 280, Math.round(kb(F + '.json') + kb(F + '.webp')) + ' KB');
check('hasta 12.000 triángulos', j.ni / 3 <= 12000 && j.nv < 65536, `${j.ni / 3} triángulos, ${j.nv} vértices`);
const d = decodeBaby(j); d.mat = new THREE.MeshBasicMaterial();
const A = d.geo.attributes, n = A.position.count, ji = A.skinIndex.array, jw = A.skinWeight.array, idx = d.geo.index.array;
let mal = 0;
for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) { s += jw[i * 4 + k]; if (ji[i * 4 + k] > 15) mal++; } if (s !== 255) mal++; }
check('cada punto repartido entre los 14 huesos y las dos manos', mal === 0, mal + ' malos');
check('las capturas traen al menos esos 14 huesos', ['walk', 'idle'].every((k) => HERO_ANIMS[k].q.length / HERO_ANIMS[k].n / 4 >= 14));

check('está en la lista de las Cafivas en 3D, y Baby y ella te miran a la cara', CAFIVAS3D.sweet && CAFIVAS3D.sweet.mirada && CAFIVAS3D.baby.mirada);
const g = makeBaby(d, { mirada: true }), u = g.userData;
g.scale.setScalar(1);
u.S.t = 3; // siempre las mismas posturas
const a = new THREE.Vector3(), P0 = A.position.array;
const arista = (p, i, k) => Math.hypot(p[i * 3] - p[k * 3], p[i * 3 + 1] - p[k * 3 + 1], p[i * 3 + 2] - p[k * 3 + 2]);
const mide = () => {
  g.updateMatrixWorld(true); u.mesh.skeleton.update();
  const B = u.mesh.skeleton.boneMatrices, p = new Float32Array(n * 3);
  let lo = Infinity, hi = -Infinity, nan = 0, largo = 0;
  for (let i = 0; i < n; i++) {
    a.fromBufferAttribute(A.position, i);
    for (let k = 0; k < 4; k++) { const w = jw[i * 4 + k] / 255, e = ji[i * 4 + k] * 16; if (w) for (let c = 0; c < 3; c++) p[i * 3 + c] += w * (B[e + c] * a.x + B[e + 4 + c] * a.y + B[e + 8 + c] * a.z + B[e + 12 + c]); }
    const y = p[i * 3 + 1]; if (!Number.isFinite(y)) nan++; lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) largo = Math.max(largo, arista(p, idx[t + e], idx[t + (e + 1) % 3]) - arista(P0, idx[t + e], idx[t + (e + 1) % 3]));
  return { lo, hi, nan, largo };
};
let peor = { hunde: 0, flota: 0, largo: 0, nan: 0, alto: 0 };
const anota = (m) => { peor = { hunde: Math.min(peor.hunde, m.lo), flota: Math.max(peor.flota, m.lo), largo: Math.max(peor.largo, m.largo), nan: peor.nan + m.nan, alto: Math.max(peor.alto, m.hi) }; };
for (const act of [null, 'phone', 'text', 'talk', 'look', 'saluda']) for (let i = 0; i < 60; i++) { u.posa(1 / 20, { act, mira: i > 30 ? { x: 3, z: 2 } : null, v: 0 }); if (i % 6 === 0) anota(mide()); }
const quieta = { ...peor };
for (let i = 0; i < 90; i++) { u.posa(1 / 30, { v: 1.35, act: i > 45 ? 'text' : null }); if (i > 15 && i % 3 === 0) anota(mide()); }
check('ningún valor roto', peor.nan === 0);
check('de pie, los tacos en el piso', quieta.hunde > -0.02 && quieta.flota < 0.02, JSON.stringify(quieta));
check('caminando no se hunde ni flota', peor.hunde > -0.035 && peor.flota < 0.03, JSON.stringify(peor));
check('la malla no se estira en ninguna postura', peor.largo < 0.1, `${(peor.largo * 100).toFixed(1)} cm lo más`);
// avanza sola: camina según lo que se movió, y se queda quieta al parar
g.position.set(0, 0, 0); u.S.lx = null;
let fase = u.S.ph;
for (let i = 0; i < 40; i++) { g.position.z += 0.95 / 30; u.posa(1 / 30, {}); }
check('camina cuando avanza', u.S.mv > 0.9 && u.S.ph !== fase);
for (let i = 0; i < 40; i++) u.posa(1 / 30, {});
fase = u.S.ph; u.posa(1 / 30, {});
check('se queda de pie cuando para', u.S.mv < 0.1);
u.posa(0, {}); check('un cuadro sin tiempo no la daña', mide().nan === 0);
// cuando te mira, la cara apunta hacia ti (la captura «idle» la dejaba viendo hasta 30° a un lado)
{
  const cab = u.mesh.skeleton.bones.find((b) => b.name === 'head'), q = new THREE.Quaternion(); let peorMira = 0;
  g.position.set(0, 0, 0); g.rotation.y = 0;
  for (const rumbo of [0, 0.6, -0.6]) for (let t = 0; t < 30; t += 1.5) {
    u.S.t = t; u.posa(0, { mira: { x: 20 * Math.cos(rumbo), z: 20 * Math.sin(rumbo) } }); g.updateMatrixWorld(true);
    a.set(1, 0, 0).applyQuaternion(cab.getWorldQuaternion(q)); peorMira = Math.max(peorMira, Math.abs(Math.atan2(a.z, a.x) - rumbo));
  }
  check('te mira a la cara', peorMira < 0.12, `${((peorMira * 180) / Math.PI).toFixed(1)}° lo más`);
}
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
