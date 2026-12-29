// Prueba rápida del protagonista (Node, sin navegador): cómo se para, que al caminar, trotar y correr los dos pies apunten igual sin que se
// muevan de donde pisaban, sus cinco movimientos, y cuándo los hace solo.
import * as THREE from 'three';
import { HERO_ANIMS as CRUDAS } from '../src/heroanim-data.js';
import { HERO_ANIMS, pasosHeroe } from '../src/parado.js';
import { qmul, qrot, qconj } from '../src/pisada.js';
import { makeHero, animateHero, heroFight, heroAction, SERIE } from '../src/hero.js';
import { HERO_BODY } from '../src/herobody-data.js';
import { POSES, POSES_HEROE } from '../src/poses.js';
import { nuevoRato, rato } from '../src/ratos.js';

let fails = 0;
const check = (n, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${extra}`); };
const DT = 1 / 60, med = (a) => a.reduce((x, y) => x + y, 0) / a.length;

// ---------- los andares ----------
const J = [[0, 0, 0], [0, -0.02, 0.12], [0, -0.41, 0], [0, -0.42, 0]];
const pie = (c, f, i, bota = 0) => {
  const g = (j) => { const v = c.q.slice((f * 14 + j) * 4, (f * 14 + j) * 4 + 4), l = Math.hypot(...v); return Array.from(v, (x) => x / l); }, m = i ? 11 : 8, s = i ? 1 : -1;
  const W1 = qmul(g(0), g(m)), W2 = qmul(W1, g(m + 1)), F = qmul(W2, g(m + 2)), a = qrot(g(0), [0, J[1][1], s * J[1][2]]), b = qrot(W1, J[2]), d = qrot(W2, J[3]), z = qrot(F, [-s * Math.sin(bota), 0, Math.cos(bota)]); // (bota: cuánto viene abierta en el modelo)
  return { x: a[0] + b[0] + d[0], y: a[1] + b[1] + d[1], punta: -s * Math.atan2(z[0], z[2]) * 57.3 };
};
// las manos, vistas desde el tronco: hacia dónde mira la palma (en reposo miran al cuerpo), cuánto se dobla el codo y cuánto va y viene el brazo
const mano = (c, f, i) => {
  const g = (j) => { const v = c.q.slice((f * 14 + j) * 4, (f * 14 + j) * 4 + 4), l = Math.hypot(...v); return Array.from(v, (x) => x / l); }, j = i ? 6 : 4, s = i ? 1 : -1;
  const T = qmul(qmul(g(0), g(1)), g(2)), A = qmul(T, g(j)), F = qmul(A, g(j + 1)), a = qrot(A, [0, -1, 0]), b = qrot(F, [0, -1, 0]), p = qrot(F, [0, 0, -s]), h = qrot(g(j), [0, -0.28, 0]), m = qrot(qmul(g(j), g(j + 1)), [0, -0.3, 0]);
  return { adentro: -s * p[2], abajo: -p[1], codo: Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 57.3, va: Math.atan2(a[0], -a[1]) * 57.3, lado: s * (h[2] + m[2]) + 0.17 };
};
const HB = HERO_BODY, H = pasosHeroe(HB.bones.slice(0, 14).map((b) => b.slice(2)), HB.legk);
// trotar y correr están armados de nuevo: se miden el paso, los pies en el aire y la planta sobre el piso, con las piernas de cada quien
const HUESOS = { todos: [[0, 0.95, 0], [0, 0.93, -0.12], [0, 0.52, -0.12], [0, 0.1, -0.12]], el: [0, 8, 9, 10].map((j) => HB.bones[j].slice(2)) };
const pierna = (c, f, i, U, bota, k) => {
  const g = (j) => { const v = c.q.slice((f * 14 + j) * 4, (f * 14 + j) * 4 + 4), l = Math.hypot(...v); return Array.from(v, (x) => x / l); }, m = i ? 11 : 8, s = i ? 1 : -1, d = (a, b) => [U[a][0] - U[b][0], U[a][1] - U[b][1], -s * (U[a][2] - U[b][2])];
  const W1 = qmul(g(0), g(m)), W2 = qmul(W1, g(m + 1)), F = qmul(W2, g(m + 2)), p = [0, 1, 2].map((e) => U[0][e] + c.h[f * 3 + e] / 1000 * k), mas = (q, v) => { const r = qrot(q, v); for (let e = 0; e < 3; e++) p[e] += r[e]; };
  mas(g(0), d(1, 0)); mas(W1, d(2, 1)); mas(W2, d(3, 2)); const B = [Math.cos(bota), 0, s * Math.sin(bota)], pun = qrot(F, B), ab = qrot(F, [0, -1, 0]), at = (x) => [p[0] + pun[0] * x + ab[0] * U[3][1], p[1] + pun[1] * x + ab[1] * U[3][1]];
  const a = qrot(W1, [0, -1, 0]), b = qrot(W2, [0, -1, 0]);
  // lado: cuánto se va hacia afuera la punta respecto al talón (en la suela, visto de atrás o de arriba, da igual cómo esté inclinado el pie)
  return { lado: s * Math.asin(pun[2]) * 57.3, planta: at(0.11), talon: at(-0.07), punta: at(0.185), rod: Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 57.3, muslo: Math.atan2(a[0], -a[1]) * 57.3 };
};
for (const [k, nom] of [['jog', 'trotar'], ['run', 'correr']]) for (const [quien, c, U, bota, e] of [['todos', HERO_ANIMS[k], HUESOS.todos, 0, 1], ['el protagonista', H[k], HUESOS.el, 0.236, HB.legk]]) {
  const n = c.n, L = [0, 1].map((i) => Array.from({ length: n }, (_, f) => pierna(c, f, i, U, bota, e))), vez = c.stride * e / n;
  const antes = [0, 1].map((i) => Array.from({ length: CRUDAS[k].n }, (_, f) => pierna(CRUDAS[k], f, i, U, bota, e).lado)), mx = (q) => Math.max(...L.flat().map((p) => p[q])), mn = (q) => Math.min(...L.flat().map((p) => p[q]));
  check(`${nom}, ${quien}: ningún pie se abre, ni pisando ni en el aire`, mx('lado') < 9 && mn('lado') > -3, `de ${mn('lado').toFixed(0)}° a ${mx('lado').toFixed(0)}° (en la captura, izquierdo hasta ${Math.max(...antes[0]).toFixed(0)}° y derecho hasta ${Math.max(...antes[1]).toFixed(0)}°)`);
  let di = 0; for (let f = 0; f < n; f++) for (const q of ['lado', 'rod', 'muslo']) di = Math.max(di, Math.abs(L[0][f][q] - L[1][(f + n / 2) % n][q])); check(`${nom}, ${quien}: las dos piernas hacen lo mismo`, di < 0.5, `${di.toFixed(2)}°`);
  // pisando: la planta quieta sobre el piso mientras el cuerpo avanza
  let res = 0, toca = 0, hunde = 0; for (const i of [0, 1]) for (let f = 0; f < n; f++) { const a = L[i][f], b = L[i][(f + 1) % n]; hunde = Math.min(hunde, a.planta[1], a.talon[1]); if (a.planta[1] < 0.012 && b.planta[1] < 0.012) { toca++; res = Math.max(res, Math.abs(b.planta[0] - a.planta[0] + vez)); } }
  check(`${nom}, ${quien}: el pie que pisa no resbala`, toca >= 8 && res < 0.02 && hunde > -0.02, `${(res * 100).toFixed(1)} cm por cuadro en ${toca} cuadros, lo más hondo ${(hunde * 100).toFixed(1)} cm`);
  check(`${nom}, ${quien}: rodillas y muslos de quien corre`, mx('rod') > (k === 'run' ? 95 : 80) && mx('rod') < 118 && mn('rod') > 8 && mx('muslo') > (k === 'run' ? 45 : 32), `rodilla de ${mn('rod').toFixed(0)}° a ${mx('rod').toFixed(0)}°, muslo hasta ${mx('muslo').toFixed(0)}°`);
}
for (const [k, nom] of [['walk', 'caminar'], ['jog', 'trotar'], ['run', 'correr']]) {
  const todo = (c, bota) => [0, 1].map((i) => Array.from({ length: c.n }, (_, f) => pie(c, f, i, bota)));
  const de = todo(CRUDAS[k]), di = (T) => { const n = T[0].length; let m = 0; for (let f = 0; f < n; f++) m = Math.max(m, Math.abs(T[0][f].punta - T[1][(f + n / 2) % n].punta)); return m; };
  const [antes, todos, el] = [de, todo(HERO_ANIMS[k]), todo(H[k], 0.236)];
  check(`${nom}: los dos pies apuntan igual`, di(todos) < 1 && di(el) < 1, `la diferencia más grande era ${di(antes).toFixed(0)}°, ahora ${di(el).toFixed(1)}°`);
  if (k === 'walk') {
  const n = CRUDAS[k].n, abre = (T) => Math.max(...T.flat().map((p) => Math.abs(p.punta))); check(`${nom}: las puntas van hacia adelante`, abre(todos) < 14, `hasta ${abre(todos).toFixed(0)}°`);
  let mueve = 0; for (const i of [0, 1]) for (let f = 0; f < n; f++) mueve = Math.max(mueve, Math.hypot(el[i][f].x - de[i][f].x, el[i][f].y - de[i][f].y)); check(`${nom}: cada pie pisa donde pisaba`, mueve < 0.004, `${(mueve * 100).toFixed(2)} cm`);
  }
  for (const [quien, c] of [['todos', HERO_ANIMS[k]], ['el protagonista', H[k]]]) {
    const M = [0, 1].flatMap((i) => Array.from({ length: c.n }, (_, f) => mano(c, f, i))), D = [0, 1].flatMap((i) => Array.from({ length: CRUDAS[k].n }, (_, f) => mano(CRUDAS[k], f, i))), mx = (T, q) => Math.max(...T.map((m) => m[q])), mn = (T, q) => Math.min(...T.map((m) => m[q]));
    check(`${nom}, ${quien}: las palmas miran al cuerpo y no al piso`, mn(M, 'adentro') > 0.6 && mx(M, 'abajo') < 0.3, `adentro desde ${mn(M, 'adentro').toFixed(2)} (antes ${mn(D, 'adentro').toFixed(2)}), al piso hasta ${mx(M, 'abajo').toFixed(2)} (antes ${mx(D, 'abajo').toFixed(2)})`);
    check(`${nom}, ${quien}: los brazos van y vienen`, mx(M, 'va') > (k === 'walk' ? 12 : 10) && mn(M, 'va') < -15, `de ${mn(M, 'va').toFixed(0)}° a ${mx(M, 'va').toFixed(0)}° (antes de ${mn(D, 'va').toFixed(0)}° a ${mx(D, 'va').toFixed(0)}°)`);
    check(`${nom}, ${quien}: codos y manos en su sitio`, mx(M, 'codo') < 112 && mn(M, 'lado') > 0.02, `codo de ${mn(M, 'codo').toFixed(0)}° a ${mx(M, 'codo').toFixed(0)}°, la mano a ${(mn(M, 'lado') * 100).toFixed(0)} cm o más del centro`);
  }
}

// ---------- parado y sus movimientos ----------
const g = makeHero(), u = g.userData, mesh = u.mesh, v = new THREE.Vector3(), S = g.scale.x, P = mesh.geometry.attributes.position.count;
const anda = (n, sp = 0, cada) => { for (let k = 0; k < n; k++) { animateHero(g, sp * S, DT); if (cada) { g.updateMatrixWorld(true); mesh.skeleton.update(); cada(k); } } };
const bajo = () => { g.updateMatrixWorld(true); mesh.skeleton.update(); let y = Infinity; for (let i = 0; i < P; i += 3) { v.fromBufferAttribute(mesh.geometry.attributes.position, i); mesh.applyBoneTransform(i, v); y = Math.min(y, v.applyMatrix4(mesh.matrixWorld).y); } return y / S; };
const lugar = (b) => mesh.skeleton.bones[b].getWorldPosition(new THREE.Vector3());
anda(90); g.updateMatrixWorld(true); mesh.skeleton.update();
{ const a = lugar(10), b = lugar(13), ancho = Math.abs(a.z - b.z) / S; check('parado: piernas separadas', ancho > 0.36 && ancho < 0.55, `${ancho.toFixed(2)} m entre los tobillos`); }
check('sus cuatro movimientos, solo suyos', POSES_HEROE.length === 4 && POSES_HEROE.every((p) => p.nombre && !POSES.some((q) => q.id === p.id)), POSES_HEROE.map((p) => p.nombre).join(', '));
for (const id in SERIE) {
  u.gesto = id; let y0 = Infinity, y1 = -Infinity, sube = 0, nan = 0, ant = null, salto = 0; const manos = [];
  anda(260, 0, (k) => { if (k % 4 === 0) { const y = bajo(); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const l = [6, 7, 9, 10, 12, 13].map(lugar); l.forEach((p, i) => { if (!Number.isFinite(p.x + p.y + p.z)) nan++; if (ant) salto = Math.max(salto, p.distanceTo(ant[i]) / S); }); ant = l; sube = Math.max(sube, lugar(13).y / S, lugar(10).y / S); manos.push(u.mu && u.mu.i); });
  check(`${id}: entero, con el pie en el piso`, !nan && y0 > -0.045 && y1 < 0.05 && salto < 0.45, `piso ${y0.toFixed(3)}…${y1.toFixed(3)}, salto ${salto.toFixed(2)}`);
  check(`${id}: hace toda la serie`, SERIE[id].every((_, i) => manos.includes(i)));
  if (id === 'patada') check('patada: llega alto', sube > 1.45, `${sube.toFixed(2)} m`);
  u.gesto = null; anda(60); check(`${id}: al soltarla queda parado`, !u.mu && Math.abs(bajo()) < 0.03, bajo().toFixed(3));
}
// pelear, caminar y saltar mandan
u.gesto = 'combo'; anda(40); heroFight(g).play('punchL'); anda(3); check('si pelea de verdad, deja la muestra', u.fl.c && u.fl.c.name === 'punchL'); u.fl.stop(); anda(90);
u.gesto = 'patada'; anda(40); anda(40, 1.6); check('si camina, la deja', !u.mu || !u.mu.id); u.gesto = null; anda(60);
u.gesto = 'combo'; anda(20); heroAction(g, 'jump'); anda(20); check('si salta, la deja', !u.mu || !u.mu.id); u.gesto = null; anda(120);

// ---------- cuándo los hace solo ----------
{
  const st = nuevoRato(), vio = {}; let solo = false, t1 = null, ant = null;
  const pasa = (seg, quieto = true) => { for (let k = 0; k < seg * 60; k++) { const r = rato(st, u, quieto, () => solo, DT); u.gesto = r; animateHero(g, quieto ? 0 : 1.5 * S, DT); if (r && !t1) t1 = st.quieto; if (r && r !== ant) vio[r] = (vio[r] || 0) + 1; ant = r; } };
  pasa(5); check('recién parado no hace nada', !t1); pasa(115); check('con gente cerca: solo los tranquilos, los cinco', ['reloj', 'barba', 'chaqueta', 'celular', 'cielo'].every((k) => vio[k]) && !vio.combo && !vio.patada, JSON.stringify(vio));
  solo = true; pasa(200); check('sin nadie cerca: también los golpes', vio.combo > 0 && vio.patada > 0, JSON.stringify(vio));
  pasa(1, false); check('al caminar deja todo', !u.gesto && st.quieto === 0); for (let k = 0; k < 60; k++) animateHero(g, 0, DT);
}
console.log(fails ? `\n${fails} fallas` : '\nTodo bien'); process.exit(fails ? 1 : 0);
