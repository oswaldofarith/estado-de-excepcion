// Prueba rápida de los gestos (Node, sin navegador): que cada pose del panel se pueda hacer en todos los cuerpos, que entre y salga suave,
// que nada se rompa ni se hunda, que la mano con dedos quede en la muñeca de cada quien y que caminar, pelear o caer la suelte.
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { POSES, POSES_HEROE, esPose } from '../src/poses.js';
import { Crowd, randomLook, stepWalk } from '../src/crowd.js';
import { Peatones3D, PEATONES3D, decodePeaton, ponPeaton } from '../src/peatones3d.js';
import { decodeBaby, makeBaby } from '../src/cafivababy.js';
import { decodeJJ, makeJJ } from '../src/jj.js';
import { decodeChelita, makeChelita } from '../src/chelita.js';
import { decodeGoyo, makeGoyo } from '../src/goyo.js';
import { prepara, cuerpoPelado } from '../src/pelado.js';
import { AMIGO } from '../src/amigo.js';
import { makeHero, animateHero, heroAction } from '../src/hero.js';

let fails = 0;
const check = (n, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${extra}`); };
await MeshoptDecoder.ready;
const lee = (f) => JSON.parse(fs.readFileSync(`public/personajes3d/${f}.json`, 'utf8'));
const QUIETAS = POSES.filter((p) => esPose(p.id)).map((p) => p.id), DE_HEROE = POSES_HEROE.filter((p) => esPose(p.id)).map((p) => p.id), DT = 1 / 30;
check('catorce poses, con su nombre', POSES.length === 14 && POSES.every((p) => p.nombre) && !POSES.some((p) => /victoria|pulgar/i.test(p.nombre)), POSES.map((p) => p.nombre).join(', '));

// ---------- los que tienen su propia malla ----------
const v = new THREE.Vector3();
const punto = (mesh, i) => { v.fromBufferAttribute(mesh.geometry.attributes.position, i); mesh.applyBoneTransform(i, v); return v.applyMatrix4(mesh.matrixWorld); };
// hace la pose con «cuadro» y mide: lo más bajo, el salto más grande de un punto entre dos cuadros y las manos
function prueba(nombre, raiz, mesh, cuadro, pon, s, mas = []) {
  const n = mesh.geometry.attributes.position.count, paso = Math.max(1, Math.floor(n / 400)); let mal = [];
  // la mano de una pieza se cambia por la de dedos en la misma muñeca: sus puntos no se siguen, los del resto del cuerpo sí
  const J = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight, deMano = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (J.array[i * 4 + k] >= 14) w += W.array[i * 4 + k] / (W.array.constructor === Float32Array ? 1 : 255); return w > 0.05; };
  const toma = () => { raiz.updateMatrixWorld(true); mesh.skeleton.update(); const o = []; for (let i = 0; i < n; i += paso) { if (deMano(i)) continue; punto(mesh, i); o.push(v.x, v.y, v.z); } return o; };
  const piso = () => { let y = Infinity; for (let i = 0; i < n; i++) y = Math.min(y, punto(mesh, i).y); return y; };
  // parado, sin ninguna pose: las rodillas estiradas, los pies en el piso y los dos abiertos lo mismo
  { for (let k = 0; k < 60; k++) cuadro(DT, 0); raiz.updateMatrixWorld(true); const H = {}; mesh.skeleton.bones.forEach((b) => { H[b.name] = b; }); const W = (b) => b.getWorldPosition(new THREE.Vector3());
    const R = ['L', 'R'].map((l) => { const pie = mesh.skeleton.bones[l === 'L' ? 10 : 13], can = pie.parent, mus = can.parent, a = W(mus), k = W(can), p = W(pie), d = k.clone().sub(a).angleTo(p.clone().sub(k)) * 57.3; const f = new THREE.Vector3(1, 0, 0).applyQuaternion(pie.getWorldQuaternion(new THREE.Quaternion())); return [d, (l === 'L' ? -1 : 1) * Math.atan2(f.z, f.x) * 57.3]; });
    // (las Cafivas, con tacos, se paran con el peso en una pierna y la otra algo suelta)
    const tope = /^cafiva-/.test(nombre) ? 20 : 13, y = piso(); check(`${nombre}: parado derecho`, R.every(([d]) => d < tope) && Math.abs(R[0][1] - R[1][1]) < 4 && Math.abs(y) < 0.03 * s, `rodillas ${R.map((r) => r[0].toFixed(0)).join('° y ')}°, puntas ${R.map((r) => r[1].toFixed(0)).join('° y ')}°, piso ${(y / s).toFixed(3)}`); }
  for (const id of [...QUIETAS, ...mas]) {
    for (let k = 0; k < 20; k++) cuadro(DT, 0);
    let ant = toma(), salto = 0, cu = 0, donde = '', bajo = Infinity, alto = -Infinity, nan = 0;
    const mide = () => { const a = toma(); for (let i = 0; i < a.length; i += 3) { if (!Number.isFinite(a[i] + a[i + 1] + a[i + 2])) nan++; const d = Math.hypot(a[i] - ant[i], a[i + 1] - ant[i + 1], a[i + 2] - ant[i + 2]); if (d > salto) { salto = d; donde = `cuadro ${cu}, a ${(a[i + 1] / s).toFixed(2)} de alto`; } } ant = a; cu++; };
    pon(id); for (let k = 0; k < 75; k++) { cuadro(DT, 0); mide(); if (k % 12 === 5) { const y = piso(); bajo = Math.min(bajo, y); alto = Math.max(alto, y); } }
    const M = []; raiz.traverse((o) => { if (o.name === 'manos') M.push(o); }); const m = M[0], cuantas = m && m.visible ? m.geometry.instanceCount : 0;
    // cada mano, en su muñeca
    let lejos = 0; if (cuantas) { const P = m.geometry.attributes.iP.array, H = mesh.skeleton.bones.filter((b) => /^(mano|hand)[LR]$/.test(b.name)).map((b) => b.getWorldPosition(new THREE.Vector3())); for (let i = 0; i < cuantas; i++) { const p = new THREE.Vector3(P[i * 4], P[i * 4 + 1], P[i * 4 + 2]).applyMatrix4(m.matrixWorld); lejos = Math.max(lejos, Math.min(...H.map((h) => h.distanceTo(p))) / s); } }
    pon(null); for (let k = 0; k < 45; k++) { cuadro(DT, 0); mide(); }
    const limpia = !(m && m.visible) && mesh.skeleton.bones.filter((b) => /^(mano|hand)[LR]$/.test(b.name)).every((b) => b.scale.x === 1);
    const una = !['brazos', 'cubre', 'pasadores', 'zapatos', 'chaqueta'].includes(id), prob = [];
    if (nan) prob.push(`${nan} valores rotos`); if (bajo < -0.045 * s || alto > 0.04 * s) prob.push(`piso ${(bajo / s).toFixed(3)}…${(alto / s).toFixed(3)}`); if (salto > 0.225 * s) prob.push(`salto ${(salto / s).toFixed(3)} (${donde})`);
    if (cuantas !== (id === 'cielo' ? 0 : una ? 1 : 2)) prob.push(`${cuantas} manos`); if (lejos > 0.02) prob.push(`mano a ${lejos.toFixed(3)} de la muñeca`); if (!limpia) prob.push('no soltó la mano');
    if (prob.length) mal.push(`${id}: ${prob.join(', ')}`);
  }
  check(`${nombre}: las ${mas.length ? 'quince' : 'trece'} poses quietas`, !mal.length, mal.join(' · '));
  // al caminar la suelta
  pon('brazos'); for (let k = 0; k < 40; k++) cuadro(DT, 0); for (let k = 0; k < 14; k++) cuadro(DT, 1.6); let q = 0; raiz.traverse((o) => { if (o.name === 'manos' && o.visible) q++; }); check(`${nombre}: al caminar la suelta`, q === 0);
  pon('corre'); let nan = 0, b = Infinity; for (let k = 0; k < 40; k++) { cuadro(DT, 3.8); if (k % 5 === 0) { toma().forEach((x) => { if (!Number.isFinite(x)) nan++; }); b = Math.min(b, piso()); } } check(`${nombre}: corre`, !nan && b > -0.05 * s, `piso ${(b / s).toFixed(3)}`); pon(null);
}
for (const id of ['cafiva-baby', 'cafiva-diva', 'cafiva-sweet', 'cafiva-queen']) {
  const d = decodeBaby(lee(id)); d.id = id; d.mat = new THREE.MeshBasicMaterial(); const g = makeBaby(d);
  prueba(id, g, g.userData.mesh, (dt, sp) => g.userData.posa(dt, { v: sp }), (p) => { g.userData.gesto = p; }, 1);
}
for (const [id, dec, haz] of [['jj', decodeJJ, makeJJ], ['chelita', decodeChelita, makeChelita], ['goyo', decodeGoyo, makeGoyo]]) { const d = dec(lee(id)); d.mat = new THREE.MeshBasicMaterial(); const g = haz(d); prueba(id, g, g.userData.mesh, (dt, sp) => g.userData.posa(dt, { v: sp }), (p) => { g.userData.gesto = p; }, 1); }
for (const [id, o] of [['pelado-sambo'], ['amigo-pelado', AMIGO]]) {
  const d = decodeBaby(lee(id)); d.id = id; d.mat = new THREE.MeshBasicMaterial(); prepara(d, o); const esc = new THREE.Scene(), cr = new Crowd(esc, 1, false), h = cr.add(Object.assign(randomLook(() => 0.4, { kind: 'man' }), { scale: 1, wide: 1, acc: null, stoop: 0, dressed: true })), p = {}; h.look.idles = ['rest']; // (que no saque el celular a media prueba)
  h.m3 = cuerpoPelado(d, esc); let s = 1;
  const cuadro = (dt, sp) => { if (sp) stepWalk(p, sp, dt); else { p.swing = 0; p.bob = 0; } cr.pose(h, 0, 0, 0, 0, p.swing, p.bob); cr.flush(dt); s = h.m3.g.scale.x; };
  cuadro(DT, 0); prueba(id, h.m3.g, h.m3.mesh, cuadro, (q) => { h.gesto = q; h.trote = q === 'corre' ? 4.4 : 0; }, s);
}
{
  const g = makeHero(); prueba('protagonista', g, g.userData.mesh, (dt, sp) => animateHero(g, sp * g.scale.x, dt), (p) => { g.userData.gesto = p; }, g.scale.x, DE_HEROE);
  g.userData.gesto = 'cintura'; for (let k = 0; k < 40; k++) animateHero(g, 0, DT); heroAction(g, 'jump'); for (let k = 0; k < 20; k++) animateHero(g, 0, DT); check('protagonista: al saltar la suelta', g.userData.ge.w === 0);
}

// ---------- la gente de siempre y los peatones en 3D ----------
{
  const esc = new THREE.Scene(), cr = new Crowd(esc, 6, false), h = cr.add(Object.assign(randomLook(() => 0.3, { kind: 'man' }), { dressed: true, holdStrap: false, hat: null, acc: null })), p = {}; let mal = [];
  const cuadro = (n, sp = 0, fall = 0) => { for (let k = 0; k < n; k++) { if (sp) stepWalk(p, sp, DT); else { p.swing = 0; p.bob = 0; } cr.pose(h, 0, 0, 0, 0, p.swing, p.bob, fall); cr.flush(DT); } };
  for (const id of QUIETAS) { h.gesto = id; cuadro(60); const n = cr.manos ? cr.manos.n : 0; h.gesto = null; cuadro(45); if (n !== (['brazos', 'cubre', 'pasadores', 'zapatos'].includes(id) ? 2 : id === 'cielo' ? 0 : 1) || h.po.w !== 0 || cr.manos.n) mal.push(`${id}: ${n} manos, queda ${h.po.w}`); }
  check('gente de siempre: las trece poses', !mal.length, mal.join(' · '));
  h.gesto = 'brazos'; cuadro(40); cuadro(8, 0, 1); check('gente de siempre: al caer la suelta', h.po.w === 0, h.po.w); h.gesto = null;
}
{
  const esc = new THREE.Scene(), cr = new Crowd(esc, 40, false), S = new Peatones3D(esc, { cap: 40 }); let mal = [];
  for (const id of Object.keys(PEATONES3D)) {
    if (PEATONES3D[id].con || PEATONES3D[id].par) continue; ponPeaton(id, decodePeaton(lee(id), {}, id));
    const h = cr.add(Object.assign(randomLook(() => 0.3, { kind: PEATONES3D[id].kind }), { dressed: true })); if (!S.viste(h, id)) { mal.push(`${id}: no se viste`); continue; }
    for (const g of QUIETAS) { h.gesto = g; for (let k = 0; k < 50; k++) { cr.pose(h, 0, 0, 0, 0, 0, 0); cr.flush(DT); } S.emite(); const n = S.manos ? S.manos.n : 0, malo = S.data.some((x) => !Number.isFinite(x)); h.gesto = null; for (let k = 0; k < 45; k++) { cr.pose(h, 0, 0, 0, 0, 0, 0); cr.flush(DT); } S.emite(); if ((!n && g !== 'cielo' && !(g === 'pasadores' && h.m3.cuerpo.sinDer)) || malo || S.manos.n) mal.push(`${id} ${g}: ${n} manos${malo ? ', valores rotos' : ''}`); }
    cr.remove(h);
  }
  check('peatones en 3D: las trece poses', !mal.length, mal.join(' · '));
}
console.log(fails ? `\n${fails} fallas` : '\nTodo bien'); process.exit(fails ? 1 : 0);
