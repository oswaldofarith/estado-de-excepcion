// Prueba rápida de Goyo en 3D (Node, sin navegador): que el modelo pese lo que aguanta un celular, que el esqueleto calce con las
// capturas del juego, que en ninguna postura se rompa, se hunda ni flote, y que los brazos no se le metan en la barriga. Y que en lo que se
// lee o se oye en el juego ya no quede su nombre anterior.
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodeGoyo, makeGoyo } from '../src/goyo.js';
import { CHARACTERS, PLACES, MISSIONS, ENCARGOS } from '../src/story.js';
import { decV, decI } from './jj/codec.mjs';
import { HERO_ANIMS } from '../src/heroanim-data.js';

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const F = 'public/personajes3d/goyo';
const kb = (f) => fs.statSync(f).size / 1024;
await MeshoptDecoder.ready;
const j = JSON.parse(fs.readFileSync(F + '.json', 'utf8'));
check('pesa menos de 290 KB con su textura', kb(F + '.json') + kb(F + '.webp') < 290, Math.round(kb(F + '.json') + kb(F + '.webp')) + ' KB');
check('hasta 12.500 triángulos', j.ni / 3 <= 12500 && j.nv < 65536, `${j.ni / 3} triángulos, ${j.nv} vértices`);
const d = decodeGoyo(j); d.mat = new THREE.MeshBasicMaterial();
const A = d.geo.attributes, n = A.position.count, ji = A.skinIndex.array, jw = A.skinWeight.array, idx = d.geo.index.array;
let mal = 0;
for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) { s += jw[i * 4 + k]; if (ji[i * 4 + k] > 15) mal++; } if (s !== 255) mal++; }
check('cada punto repartido entre los 14 huesos y las dos manos', mal === 0, mal + ' malos');
check('las capturas traen al menos esos 14 huesos', ['walk', 'idle'].every((k) => HERO_ANIMS[k].q.length / HERO_ANIMS[k].n / 4 >= 14));

const g = makeGoyo(d), u = g.userData;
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
const largos = new Map(), punto = (i) => `(${[0, 1, 2].map((c) => P0[i * 3 + c].toFixed(3))}) huesos ${[0, 1, 2, 3].filter((k) => jw[i * 4 + k]).map((k) => ji[i * 4 + k] + ':' + jw[i * 4 + k])}`;
let ULT = null;
const mide = () => {
  g.updateMatrixWorld(true); u.mesh.skeleton.update();
  const B = u.mesh.skeleton.boneMatrices, p = new Float32Array(n * 3);
  let lo = Infinity, hi = -Infinity, nan = 0, largo = 0, donde = null;
  for (let i = 0; i < n; i++) {
    a.fromBufferAttribute(A.position, i);
    for (let k = 0; k < 4; k++) { const w = jw[i * 4 + k] / 255, e = ji[i * 4 + k] * 16; if (w) for (let c = 0; c < 3; c++) p[i * 3 + c] += w * (B[e + c] * a.x + B[e + 4 + c] * a.y + B[e + 8 + c] * a.z + B[e + 12 + c]); }
    const y = p[i * 3 + 1]; if (!Number.isFinite(y)) nan++; lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  ULT = p;
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const i = idx[t + e], k = idx[t + (e + 1) % 3], l = arista(p, i, k) - arista(P0, i, k); if (l > 0.08) largos.set(i * 65536 + k, Math.max(l, largos.get(i * 65536 + k) || 0)); if (l > largo) { largo = l; donde = [i, k]; } }
  return { lo, hi, nan, largo, donde };
};
let peor = { hunde: 0, flota: 0, largo: 0, nan: 0, alto: 0 };
const porPose = {};
const anota = (m, n) => { if (!(porPose[n]?.largo > m.largo)) porPose[n] = m; peor = { hunde: Math.min(peor.hunde, m.lo), flota: Math.max(peor.flota, m.lo), largo: Math.max(peor.largo, m.largo), nan: peor.nan + m.nan, alto: Math.max(peor.alto, m.hi) }; };
for (const act of [null, 'brazo', 'reloj', 'habla', 'llama', 'espera']) for (let i = 0; i < 60; i++) { u.posa(1 / 20, { act, mira: i > 30 ? { x: 3, z: 2 } : null, v: 0 }); if (i % 6 === 0) anota(mide(), act || 'quieta'); }
const quieta = { ...peor };
for (let i = 0; i < 90; i++) { u.posa(1 / 30, { v: 1.35, act: null }); if (i > 15 && i % 3 === 0) anota(mide(), 'camina'); }
check('ningún valor roto', peor.nan === 0);
check('de pie, los zapatos en el piso', quieta.hunde > -0.02 && quieta.flota < 0.02, JSON.stringify(quieta));
check('caminando no se hunde ni flota', peor.hunde > -0.035 && peor.flota < 0.03, JSON.stringify(peor));
check('la malla no se estira en ninguna postura', peor.largo < 0.14, `${(peor.largo * 100).toFixed(1)} cm lo más`);
if (peor.largo >= 0.14) { for (const [k, m] of Object.entries(porPose)) console.log('   ', k, (m.largo * 100).toFixed(1), 'cm', m.donde ? m.donde.map(punto).join(' — ') : ''); console.log('    aristas de más de 8 cm:', largos.size); for (const [k, l] of [...largos].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log('     ', (l * 100).toFixed(1), punto(Math.floor(k / 65536)), '—', punto(k % 65536)); }
// avanza solo: camina según lo que se movió, y se queda quieto al parar
g.position.set(0, 0, 0); u.S.lx = null;
let fase = u.S.ph;
for (let i = 0; i < 40; i++) { g.position.z += 0.95 / 30; u.posa(1 / 30, {}); }
check('camina cuando avanza', u.S.mv > 0.9 && u.S.ph !== fase);
for (let i = 0; i < 40; i++) u.posa(1 / 30, {});
fase = u.S.ph; u.posa(1 / 30, {});
check('se queda de pie cuando para', u.S.mv < 0.1);
u.posa(0, {}); check('un cuadro sin tiempo no lo daña', mide().nan === 0);
// los gestos con dedos (poses.js) llegan a donde deben: saluda con la mano a la altura de la cara y se mira el reloj, que va en la izquierda
const gesto = (act, t) => { u.S.t = t; for (let i = 0; i < 60; i++) { u.S.t = t; u.posa(1 / 30, { act, v: 0 }); } g.updateMatrixWorld(true); const W = d.manos.puntas; return [5, 7].map((h, i) => { const v = new THREE.Vector3(...W[i]).applyMatrix4(d.inv[h]); u.bones[h].localToWorld(v); return v.sub(g.position); }); };
const [, ms] = gesto('brazo', 1), [mr] = gesto('reloj', 1), [, mc] = gesto('espera', 12), quieto = gesto(null, 1);
check('saluda con la mano a la altura de la cara', ms.y > 1.4 && ms.x > 0.05, ms.toArray().map((v) => v.toFixed(2)).join(', '));
check('el reloj queda delante del pecho', mr.y > 1.0 && mr.y < 1.6 && mr.x > 0.1, mr.toArray().map((v) => v.toFixed(2)).join(', '));
check('descansa la mano en la cintura', mc.y > 0.85 && mc.y < 1.2, mc.toArray().map((v) => v.toFixed(2)).join(', '));
check('de pie, los brazos cuelgan a los lados', quieto.every((v) => v.y < 1.0 && Math.abs(v.z) < 0.42), quieto.map((q) => q.toArray().map((v) => v.toFixed(2)).join(',')).join(' · '));
// es ancho: ni el antebrazo ni la mano se le meten en la barriga. El torso se mide en la misma postura, por casillas de 3 cm (del frente a la espalda)
const fuerte = Array.from({ length: n }, (_, i) => { let b = 0; for (let k = 1; k < 4; k++) if (jw[i * 4 + k] > jw[i * 4 + b]) b = k; return ji[i * 4 + b]; });
const mete = () => {
  mide(); const T = new Map(), inv = new THREE.Matrix4().copy(u.bones[1].matrixWorld).invert(), v = new THREE.Vector3(), en = (i) => v.fromArray(ULT, i * 3).applyMatrix4(inv), c = (y, z) => Math.round(y / 0.03) * 1000 + Math.round(z / 0.03);
  for (let i = 0; i < n; i++) if (fuerte[i] < 3) { en(i); const k = c(v.y, v.z), q = T.get(k) || [Infinity, -Infinity]; q[0] = Math.min(q[0], v.x); q[1] = Math.max(q[1], v.x); T.set(k, q); }
  let hondo = 0; const vec = [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]];
  for (let i = 0; i < n; i++) if ([5, 7, 14, 15].includes(fuerte[i])) { en(i); let m = Infinity; for (const [dy, dz] of vec) { const q = T.get(c(v.y + dy, v.z + dz)); m = Math.min(m, q ? Math.min(v.x - q[0], q[1] - v.x) : 0); } hondo = Math.max(hondo, m); }
  return hondo;
};
const hondos = {};
for (const [act, t] of [[null, 0], ['habla', 1], ['habla', 2.3], ['habla', 3.7], ['brazo', 1], ['reloj', 1], ['espera', 12]]) { gesto(act, t); hondos[(act || 'quieto') + ' ' + t] = +(mete() * 100).toFixed(1); }
{ let k = 0; for (let i = 0; i < 90; i++) { u.posa(1 / 30, { v: 1.35, act: null }); if (i > 15 && i % 3 === 0) k = Math.max(k, mete()); } hondos.camina = +(k * 100).toFixed(1); }
check('los brazos no se le meten en la barriga', Object.values(hondos).every((h) => h < 3), 'cm: ' + JSON.stringify(hondos));
// el nombre: por dentro sigue la clave «kleber» (partidas guardadas); lo que se ve dice Goyo
const c = CHARACTERS.kleber, visto = JSON.stringify([Object.values(CHARACTERS), Object.values(PLACES).map((p) => p.label), MISSIONS, ENCARGOS]);
check('se llama Goyo', c.name === 'Goyo' && PLACES.kleber.label === 'Goyo' && !/Kl[eé]ber/.test(visto));
check('sus fotos existen', [c.img, c.foto].every((f) => fs.existsSync('public/' + f)));
check('ni la radio ni los avisos lo llaman como antes', ['radio-talk', 'main', 'admin', 'phone', 'historial'].every((f) => !/Kl[eé]ber/.test(fs.readFileSync(`src/${f}.js`, 'utf8'))));
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
