// La gente apoyada en el piso dibujado (Node, sin navegador): nadie hundido ni flotando, de pie, caminando, cayendo,
// tendido, sentado y levantándose, en la calle, la vereda, atravesado en el bordillo y en una cuesta. Se mide cada
// vértice del cuerpo contra el piso que tiene debajo, con la multitud de siempre y con los cuerpos 3D de Pelado y su amigo.
// Uso: node pipeline/smoke-piso.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodeBaby } from '../src/cafivababy.js';
import { prepara, cuerpoPelado } from '../src/pelado.js';
import { AMIGO } from '../src/amigo.js';
import { Crowd, randomLook, stepWalk } from '../src/crowd.js';
import { pedGeometry, PB } from '../src/pedbody.js';
import { FightLayer, FIGHT } from '../src/fightanim.js';
import { gente } from '../src/gente.js';
import { Peatones3D, PEATONES3D, ANCHO, decodePeaton, ponPeaton } from '../src/peatones3d.js';
import { initSuelo, tickSueloGente, pisoGente, pisoEn } from '../src/suelo.js';
import { acostar, inclinar } from '../src/apoyo.js';
import { qrot } from '../src/pisada.js';

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const cm = (v) => (v * 100).toFixed(1);
const R = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();

// ------------------------------------------------------------------ los pisos: la vereda empieza en x = 0
const VER = 0.17, CAL = 0.1;
const PISOS = {
  'la calle': () => CAL,
  'la vereda': () => VER,
  'el bordillo': (x) => (x < 0 ? CAL : VER),
  'una cuesta con bordillo': (x, z) => 0.18 * z + (x < 0 ? CAL : VER),
};
const RAMPA = (n) => (n === 'una cuesta con bordillo' ? (x, z) => 0.18 * z : () => 0);

// ------------------------------------------------------------------ medir cada vértice
const G = pedGeometry(), P = G.attributes.position, B = G.attributes.aBone, W = G.attributes.aBW;
const a = new THREE.Vector3(), b = new THREE.Vector3();
const mano = (j) => j === PB.foreL || j === PB.foreR || j === PB.armL || j === PB.armR || j === 14 || j === 15; // 14 y 15: las manos de los que traen malla propia
// { hunde: lo más que se mete en el piso, flota: lo que le falta a lo más bajo para tocarlo }
const multitud = (cr, h, piso) => {
  const M = []; for (let j = 0; j < 14; j++) M.push(cr.boneMatrix(h.i, j));
  let hunde = 0, brazo = 0, flota = Infinity;
  for (let i = 0; i < P.count; i++) {
    a.fromBufferAttribute(P, i); b.copy(a).applyMatrix4(M[B.getY(i)]); a.applyMatrix4(M[B.getX(i)]).lerp(b, W.getX(i));
    const d = a.y - piso(a.x, a.z), j = W.getX(i) > 0.5 ? B.getY(i) : B.getX(i);
    if (mano(j)) brazo = Math.max(brazo, -d); else hunde = Math.max(hunde, -d);
    flota = Math.min(flota, d);
  }
  return { hunde, brazo, flota };
};
const cuerpo3d = (d) => {
  const A = d.geo.attributes, ji = A.skinIndex.array, jw = A.skinWeight.array;
  return (C, piso) => {
    C.g.updateMatrixWorld(true); C.mesh.skeleton.update();
    const S = C.mesh.skeleton.boneMatrices;
    let hunde = 0, brazo = 0, flota = Infinity;
    for (let i = 0; i < A.position.count; i++) {
      const x = A.position.getX(i), y = A.position.getY(i), z = A.position.getZ(i);
      a.set(0, 0, 0); let m = 0, mj = 0;
      for (let k = 0; k < 4; k++) { const w = jw[i * 4 + k] / 255, e = ji[i * 4 + k] * 16; if (w > m) { m = w; mj = ji[i * 4 + k]; } a.x += w * (S[e] * x + S[e + 4] * y + S[e + 8] * z + S[e + 12]); a.y += w * (S[e + 1] * x + S[e + 5] * y + S[e + 9] * z + S[e + 13]); a.z += w * (S[e + 2] * x + S[e + 6] * y + S[e + 10] * z + S[e + 14]); }
      const q = a.y - piso(a.x, a.z);
      if (mano(mj)) brazo = Math.max(brazo, -q); else hunde = Math.max(hunde, -q);
      flota = Math.min(flota, q);
    }
    return { hunde, brazo, flota };
  };
};
const nuevo = () => ({ hunde: 0, brazo: 0, flota: 0 });
const anota = (r, m) => { r.hunde = Math.max(r.hunde, m.hunde); r.brazo = Math.max(r.brazo, m.brazo); r.flota = Math.max(r.flota, m.flota); return r; };
const ver = (r) => `se hunde ${cm(r.hunde)} cm (brazos ${cm(r.brazo)}), flota ${cm(r.flota)} cm`;

// ------------------------------------------------------------------ una persona en un piso, haciendo de todo
const DT = 1 / 30;
function recorre(quien, medidor, pon, tope) {
  for (const k of [1, 0.64]) for (const [n, piso] of Object.entries(PISOS)) {
    gente.k = k;
    const terreno = RAMPA(n), T = {};
    const res = (q) => T[q] || (T[q] = nuevo());
    // rumbos: a lo largo de la vereda, atravesado en el bordillo y en diagonal; cerca y lejos del filo
    for (const hd of [Math.PI / 2, 0, Math.PI, 0.8, -2.3]) for (const x0 of [-0.35, -0.08, 0.2]) {
      const esc = new THREE.Scene(), cr = new Crowd(esc, 4, false), h = pon(cr, esc);
      cr.piso = (x, z) => piso(x, z); cr.ojo = { x: 0, z: 0 };
      const st = { phase: 0, swing: 0, bob: 0 };
      let x = x0, z = 0.3;
      const cuadros = (q, m, f, desde = 0, cada = 3) => { for (let i = 0; i < m; i++) { cr.flush(DT); f(i); if (i >= desde && i % cada === 0) anota(res(q), medidor(cr, h, piso)); } };
      const pose = (fall = 0, sit = 0) => cr.pose(h, x, terreno(x, z), z, hd, st.swing, st.bob, fall, sit);
      cuadros('parado', 60, () => pose(), 10, 9);
      const v = 1.3 * k;
      cuadros('caminando', 50, () => { stepWalk(st, 1.3, DT); x += Math.cos(hd) * v * DT; z += Math.sin(hd) * v * DT; pose(); }, 6, 2);
      st.swing = st.bob = 0; x = x0; z = 0.3;
      // la pelea: lo noquean, queda tendido y se levanta
      const L = (h.fx = new FightLayer());
      L.play('ready'); cuadros('en guardia', 30, () => { L.update(DT); pose(); }, 20, 5);
      L.play('fall'); cuadros('cayendo', Math.ceil(FIGHT.fall.dur / DT), () => { L.update(DT); pose(); }, 0, 2);
      cuadros('noqueado', 45, () => { L.update(DT); pose(); }, 25, 10);
      L.play('getUp'); cuadros('levantándose', Math.ceil(FIGHT.getUp.dur / DT), () => { L.update(DT); pose(); }, 0, 2);
      h.fx = null;
      if (!h.m3 || h.atropella) {
        cuadros('atropellado', 45, () => pose(1), 25, 10);
        if (!h.m3) cuadros('sentado', 45, () => pose(0, 1), 25, 10);
      }
    }
    for (const [q, r] of Object.entries(T)) {
      const [hu, br, fl] = (tope[q] || tope.todo).map((v) => v + (/bordillo/.test(n) ? 0.025 : 0) + (/cuesta/.test(n) && q === 'caminando' ? 0.02 : 0));
      check(`${quien}, ${q} en ${n} (${k === 1 ? 'desde arriba' : 'de cerca'})`, r.hunde < hu && r.brazo < br && r.flota < fl, ver(r));
    }
  }
}
// cuánto se le permite a cada postura: hundirse, los brazos, flotar (m)
const TOPE = { sentado: [0.05, 0.07, 0.075], todo: [0.05, 0.07, 0.03], caminando: [0.06, 0.07, 0.1], cayendo: [0.13, 0.2, 0.16], levantándose: [0.13, 0.2, 0.16] };
for (const kind of ['man', 'woman', 'kid', 'old']) {
  recorre({ man: 'un hombre', woman: 'una mujer', kid: 'un niño', old: 'un mayor' }[kind], multitud, (cr) => { const L = randomLook(R, { kind }); L.dressed = true; return cr.add(L); }, TOPE);
}
await MeshoptDecoder.ready;
for (const [f, nombre, o] of [['pelado-sambo', 'Pelado', undefined], ['amigo-pelado', 'su amigo', AMIGO]]) {
  const d = decodeBaby(JSON.parse(fs.readFileSync(`public/personajes3d/${f}.json`, 'utf8'))); d.mat = new THREE.MeshBasicMaterial(); prepara(d, o);
  const mide = cuerpo3d(d);
  recorre(nombre, (cr, h, piso) => mide(h.m3, piso), (cr, esc) => { const h = cr.add(Object.assign(randomLook(R, { kind: 'man' }), { scale: 1.03 * 1.45, wide: 1, acc: null, stoop: 0, dressed: true, fixed: {} })); h.m3 = cuerpoPelado(d, esc); return h; }, TOPE);
}
// (atravesados en un bordillo, estos cuerpos más arqueados dejan ver un poco más de luz debajo)
const TOPE3 = { ...TOPE, noqueado: [0.05, 0.07, 0.05], 'en guardia': [0.05, 0.07, 0.035] };
// los siete peatones con modelo 3D (peatones3d.js); a la mujer y al niño nadie los golpea, pero también pisan bien
for (const id of Object.keys(PEATONES3D)) {
  const f = 'public/personajes3d/' + id, m = decodePeaton(JSON.parse(fs.readFileSync(f + '.json', 'utf8')), PEATONES3D[id].est, id); ponPeaton(id, m);
  const A = m.attrs, p0 = A.position.array, hu = A.aHu.array, pe = A.aPe.array, NBF = ANCHO * 4;
  let P3 = null;
  const mide = (cr, h, piso) => {
    P3.emite(); const c = h.m3.cuerpo, D = P3.data, o = c.fila * NBF; let hunde = 0, brazo = 0, flota = Infinity;
    for (let i = 0; i < p0.length / 3; i++) {
      a.set(0, 0, 0); let mw = 0, mj = 0;
      for (let k = 0; k < 4; k++) { const w = pe[i * 4 + k] / 255, j = hu[i * 4 + k], e = o + j * 12; if (!w) continue; if (w > mw) { mw = w; mj = j; } const X = p0[i * 3], Y = p0[i * 3 + 1], Z = p0[i * 3 + 2]; a.x += w * (D[e] * X + D[e + 1] * Y + D[e + 2] * Z + D[e + 3]); a.y += w * (D[e + 4] * X + D[e + 5] * Y + D[e + 6] * Z + D[e + 7]); a.z += w * (D[e + 8] * X + D[e + 9] * Y + D[e + 10] * Z + D[e + 11]); }
      const q = a.y - piso(a.x, a.z); if (!Number.isFinite(q)) return { hunde: 99, brazo: 99, flota: 99 };
      if (mano(mj)) brazo = Math.max(brazo, -q); else hunde = Math.max(hunde, -q);
      flota = Math.min(flota, q);
    }
    return { hunde, brazo, flota };
  };
  recorre(id, mide, (cr, esc) => { P3 = new Peatones3D(esc, { cap: 2 }); const h = cr.add(Object.assign(randomLook(R, { kind: PEATONES3D[id].kind }), { dressed: true, seed: 0.5 })); P3.viste(h, id); h.atropella = true; return h; }, TOPE3);
}
gente.k = 1;

// ------------------------------------------------------------------ que no se note el cambio de piso, ni cambie lo que no debe
{
  const cr = new Crowd(new THREE.Scene(), 8, false), L = () => { const l = randomLook(R, { kind: 'man' }); l.dressed = true; return l; };
  const h = cr.add(L()), y0 = (q) => cr.boneMatrix(q.i, PB.hips).elements[13];
  const cadera = (q) => new THREE.Vector3(0, 0.95, 0).applyMatrix4(cr.boneMatrix(q.i, PB.hips)).y;
  cr.pose(h, 0, 5, 0, 0); const libre = cadera(h);
  check('sin piso (el visor del panel), la altura es la que le dan', Math.abs(libre - 5 - cadera((cr.pose(h, 0, 0, 0, 0), h))) < 1e-3 && Number.isFinite(y0(h)));
  // cruza el bordillo caminando: la cadera sube sin saltos
  cr.piso = (x) => (x < 0 ? CAL : VER); cr.ojo = { x: 0, z: 0 };
  const st = {}; let peor = 0, ant = null;
  for (let i = 0; i < 90; i++) { cr.flush(DT); stepWalk(st, 1.4, DT); const x = -2 + i * 1.4 * DT; cr.pose(h, x, 0, 0, 0, st.swing, st.bob); const c = cadera(h); if (i > 10) peor = Math.max(peor, Math.abs(c - ant)); ant = c; }
  check('sube el bordillo sin saltos', peor < 0.07, `lo más brusco ${cm(peor)} cm por cuadro`);
  // salta donde se paró
  const s1 = cr.add(L()); s1.act = 'look';
  for (let i = 0; i < 20; i++) { cr.flush(DT); cr.pose(s1, 1, 0, 0, 0); }
  const abajo = cadera(s1); s1.up = 0.16; cr.pose(s1, 1, 0, 0, 0);
  check('quien salta, salta entero sobre la vereda', Math.abs(cadera(s1) - abajo - 0.16) < 0.02, `${cm(cadera(s1) - abajo)} cm`);
  // en una banca no cambia
  const s2 = cr.add(L()); s2.seatY = 0.62; cr.pose(s2, 1, 0.17, 0, 0, 0, 0, 0, 1); const c1 = cadera(s2); cr.piso = () => 0.9; cr.pose(s2, 1, 0.17, 0, 0, 0, 0, 0, 1);
  check('sentado en una banca, el asiento manda', Math.abs(cadera(s2) - c1) < 1e-3);
  // y al levantarse de ella, también lejos, no queda una altura sin calcular
  cr.piso = () => VER; cr.ojo = { x: 50, z: 0 }; const s5 = cr.add(L()); s5.seatY = 0.62; cr.pose(s5, 1, 0.17, 0, 0, 0, 0, 0, 1); s5.seatY = null; cr.flush(DT); cr.pose(s5, 1, 0.17, 0, 0, 0, 0, 0, 0);
  check('se levanta de la banca lejos de ti', Number.isFinite(cadera(s5)));
  // sin datos (NaN), donde siempre
  cr.piso = () => NaN; const s3 = cr.add(L()); cr.pose(s3, 1, 0.4, 0, 0); const c3 = cadera(s3); cr.piso = null; const s4 = cr.add(s3.look); cr.pose(s4, 1, 0.4, 0, 0);
  check('mientras la cuadra no está lista, como antes', Math.abs(c3 - cadera(s4)) < 0.02, `${cm(c3 - cadera(s4))} cm`);
}

// ------------------------------------------------------------------ caminar pegado al bordillo, con medio pie en cada lado
{
  gente.k = 0.64; const piso = (x) => (x < 0 ? 0 : VER), cr = new Crowd(new THREE.Scene(), 4, false); cr.piso = piso;
  let peor = 0, malos = 0, n = 0;
  for (let q = 0; q < 60; q++) {
    const l = randomLook(R); l.dressed = true; if (l.scale < 1.3) l.scale = 1.45;
    const h = cr.add(l), st = { phase: 0, swing: 0, bob: 0 }; let x = (R() - 0.5) * 0.3, z = 0; const hd = Math.PI / 2 + (R() - 0.5) * 0.1;
    for (let f = 0; f < 60; f++) {
      cr.flush(1 / 60); stepWalk(st, 1.1, 1 / 60); x += (Math.cos(hd) * 1.1) / 60; z += 1.1 / 60; cr.pose(h, x, 0, z, hd, st.swing, st.bob, 0, 0);
      if (f < 6) continue;
      // el costado del zapato puede rozar la cara del bordillo: cuenta lo que entra más de 3 cm
      const M = []; for (let j = 0; j < 14; j++) M.push(cr.boneMatrix(h.i, j));
      let hu = 0;
      for (let i = 0; i < P.count; i++) { const j = W.getX(i) > 0.5 ? B.getY(i) : B.getX(i); if (mano(j)) continue; a.fromBufferAttribute(P, i); b.copy(a).applyMatrix4(M[B.getY(i)]); a.applyMatrix4(M[B.getX(i)]).lerp(b, W.getX(i)); hu = Math.max(hu, Math.min(piso(a.x), Math.min(piso(a.x - 0.03), piso(a.x + 0.03)) + 0.05) - a.y); }
      n++; peor = Math.max(peor, hu); if (hu > 0.07) malos++;
    }
    cr.remove(h);
  }
  gente.k = 1;
  check('caminando pegado al bordillo, ningún pie se mete en la vereda', malos === 0, `${n} posturas, lo más hundido ${cm(peor)} cm`);
}

// ------------------------------------------------------------------ el plano sobre el que descansa quien está tendido
{
  let peor = 0, alto = 0;
  for (let t = 0; t < 400; t++) {
    const an = R() * 6.28, c = R() - 0.5, f = (x, z) => (x + c < 0 ? 0 : 0.17) + 0.1 * z, ux = Math.cos(an), uz = Math.sin(an), [y, gx, gz] = acostar(f, 0, 0, ux, uz, -0.8, 0.8, 0.2);
    for (let i = 0; i < 9; i++) for (const m of [-0.2, 0, 0.2]) { const s = -0.8 + i * 0.2, x = ux * s - uz * m, z = uz * s + ux * m; peor = Math.max(peor, f(x, z) - (y + gx * x + gz * z)); }
    alto = Math.max(alto, acostar((x) => (x + c < 0 ? 0 : 0.17), 0, 0, ux, uz, -0.8, 0.8, 0.2)[0] - 0.17);
  }
  check('tendido, el plano no queda por debajo de lo que toca', peor < 1e-6, `${cm(peor)} cm`);
  check('ni más arriba que la vereda', alto < 0.03, `${cm(alto)} cm`);
  const q = inclinar(0.3, -0.2), n = qrot(q, [0, 1, 0]); check('se inclina con el piso', Math.abs(n[0] / n[1] + 0.3) < 1e-6 && Math.abs(n[2] / n[1] - 0.2) < 1e-6);
}

// ------------------------------------------------------------------ el piso de verdad (suelo.js), en dos cuadras de prueba
{
  const cuadra = (i, j) => {
    const g = new THREE.Group(), p = (x0, x1, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 200).rotateX(-Math.PI / 2).translate(i * 200 + (x0 + x1) / 2, y, j * 200 + 100)); m.userData.walk = true; g.add(m); };
    p(0, 100, CAL); p(100, 200, VER); p(150, 152, 0.42); // calle, vereda y un muro bajo
    return [`${i}_${j}`, { key: `${i}_${j}`, i, j, state: 'built', group: g }];
  };
  initSuelo({ C: 200, chunks: new Map([cuadra(0, 0), cuadra(1, 0)]) });
  check('antes de preparar la cuadra no inventa una altura', Number.isNaN(pisoGente(50, 50, 0)) && pisoEn(50, 50, 0.3) === 0.3);
  for (let k = 0; k < 6; k++) tickSueloGente(120, 90);
  check('calle y vereda dibujadas', Math.abs(pisoGente(50, 50, 0) - CAL) < 1e-6 && Math.abs(pisoGente(120, 50, 0) - VER) < 1e-6);
  check('la gente no se sube a un muro', Math.abs(pisoGente(151, 50, 0) - VER) < 1e-6);
  check('un andén más alto que la vereda se respeta', pisoGente(120, 50, 0.95) === 0.95 && Math.abs(pisoGente(120, 50, 0.05) - VER) < 1e-6);
  check('también la cuadra vecina', Math.abs(pisoGente(320, 50, 0) - VER) < 1e-6);
}

// ------------------------------------------------------------------ cuánto cuesta
{
  const cr = new Crowd(new THREE.Scene(), 110, false), hs = [];
  for (let i = 0; i < 100; i++) { const l = randomLook(R); l.dressed = true; hs.push([cr.add(l), { x: 1 + (i % 10) * 12, z: (i % 7) * 9, st: {} }]); }
  const corre = (n) => { const t = performance.now(); for (let f = 0; f < n; f++) { cr.flush(DT); for (const [h, o] of hs) { stepWalk(o.st, 1.4, DT); o.z += 1.4 * DT; if (o.z > 190) o.z = 1; cr.pose(h, o.x, 0, o.z, Math.PI / 2, o.st.swing, o.st.bob); } } return (performance.now() - t) / n; };
  corre(200); let sin = Infinity, con = Infinity;
  for (let k = 0; k < 5; k++) { cr.piso = null; sin = Math.min(sin, corre(120)); cr.piso = pisoGente; cr.ojo = { x: 60, z: 60 }; con = Math.min(con, corre(120)); }
  check('cien personas: menos de medio milisegundo más por cuadro', con - sin < 0.5, `${sin.toFixed(2)} → ${con.toFixed(2)} ms`);
}
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
