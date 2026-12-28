// Prueba rápida de JJ en 3D (Node, sin navegador): que el modelo pese lo que aguanta un celular, que el
// esqueleto calce con las capturas del juego y que en ninguna postura se rompa, se hunda ni flote.
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodeJJ, makeJJ } from '../src/jj.js';
import { decV, decI } from './jj/codec.mjs';
import { HERO_ANIMS } from '../src/heroanim-data.js';

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const F = 'public/personajes3d/jj';
const kb = (f) => fs.statSync(f).size / 1024;
await MeshoptDecoder.ready;
const j = JSON.parse(fs.readFileSync(F + '.json', 'utf8'));
check('pesa menos de 280 KB con su textura', kb(F + '.json') + kb(F + '.webp') < 280, Math.round(kb(F + '.json') + kb(F + '.webp')) + ' KB');
check('hasta 12.500 triángulos', j.ni / 3 <= 12500 && j.nv < 65536, `${j.ni / 3} triángulos, ${j.nv} vértices`);
const d = decodeJJ(j); d.mat = new THREE.MeshBasicMaterial();
const A = d.geo.attributes, n = A.position.count, ji = A.skinIndex.array, jw = A.skinWeight.array, idx = d.geo.index.array;
let mal = 0;
for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) { s += jw[i * 4 + k]; if (ji[i * 4 + k] > 15) mal++; } if (s !== 255) mal++; }
check('cada punto repartido entre los 14 huesos y las dos manos', mal === 0, mal + ' malos');
check('las capturas traen al menos esos 14 huesos', ['walk', 'idle'].every((k) => HERO_ANIMS[k].q.length / HERO_ANIMS[k].n / 4 >= 14));

const g = makeJJ(d), u = g.userData;
g.scale.setScalar(1);
u.S.t = 3; // siempre las mismas posturas
// el archivo lo escribe un codificador propio: lo que lee el juego tiene que ser, byte a byte, lo que se guardó
{
  const B = (k) => new Uint8Array(Buffer.from(j[k], 'base64')), igual = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]), v8 = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  check('el decodificador del juego lee bien los puntos', igual(v8(A.normal.array), decV(B('nrm'), n, 4)) && igual(v8(A.uv.array), decV(B('uv'), n, 4)) && decV(B('ji'), n, 4).every((v, i) => (ji[i] === 14 ? 5 : ji[i] === 15 ? 7 : ji[i]) === v) && igual(jw, decV(B('jw'), n, 4)));
  const I = decI(B('idx'), j.ni); check('y los triángulos', igual(Array.from(idx), Array.from(I)) && Math.max(...I) < n);
}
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
for (const act of [null, 'brazo', 'reloj', 'habla', 'llama', 'espera']) for (let i = 0; i < 60; i++) { u.posa(1 / 20, { act, mira: i > 30 ? { x: 3, z: 2 } : null, v: 0 }); if (i % 6 === 0) anota(mide()); }
const quieta = { ...peor };
for (let i = 0; i < 90; i++) { u.posa(1 / 30, { v: 1.35, act: null }); if (i > 15 && i % 3 === 0) anota(mide()); }
check('ningún valor roto', peor.nan === 0);
check('de pie, los zapatos en el piso', quieta.hunde > -0.02 && quieta.flota < 0.02, JSON.stringify(quieta));
check('caminando no se hunde ni flota', peor.hunde > -0.035 && peor.flota < 0.03, JSON.stringify(peor));
check('la malla no se estira en ninguna postura', peor.largo < 0.14, `${(peor.largo * 100).toFixed(1)} cm lo más`);
// avanza solo: camina según lo que se movió, y se queda quieto al parar
g.position.set(0, 0, 0); u.S.lx = null;
let fase = u.S.ph;
for (let i = 0; i < 40; i++) { g.position.z += 0.95 / 30; u.posa(1 / 30, {}); }
check('camina cuando avanza', u.S.mv > 0.9 && u.S.ph !== fase);
for (let i = 0; i < 40; i++) u.posa(1 / 30, {});
fase = u.S.ph; u.posa(1 / 30, {});
check('se queda de pie cuando para', u.S.mv < 0.1);
u.posa(0, {}); check('un cuadro sin tiempo no lo daña', mide().nan === 0);
// los gestos llegan a donde deben: el brazo pasa la cabeza y el reloj queda delante del pecho
const mano = (s, act, t) => { u.S.t = t; for (let i = 0; i < 60; i++) u.posa(1 / 30, { act, v: 0 }); g.updateMatrixWorld(true); const v = new THREE.Vector3(...d.geo.userData['mano' + s]); u.bones[s === 'R' ? 7 : 5].localToWorld(v); return v.sub(g.position); };
const mb = mano('R', 'brazo', 0), mr = mano('L', 'reloj', 0);
check('levanta el brazo por encima del hombro', mb.y > 1.6, mb.y.toFixed(2) + ' m');
check('el reloj queda delante del pecho', mr.y > 1.15 && mr.y < 1.55 && mr.x > 0.15 && mr.z > -0.3, mr.toArray().map((v) => v.toFixed(2)).join(', '));
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
