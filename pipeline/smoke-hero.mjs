// Prueba en Node del protagonista (src/hero.js): el modelo con esqueleto se arma, y al pasar de quieto a
// caminar, a correr y de vuelta a quieto (con el mismo suavizado de velocidad que player.js) no hay NaN,
// ningún hueso salta de un cuadro a otro, los pies no se hunden ni flotan de más, y las manos no se meten en la barriga.
// También salta, se sienta (para entrar al carro) y se para (al bajar) sin hundirse ni dar saltos raros.
// Y la pisada: cada pie se apoya en su piso (bordillo, escalones, rampa) sin meterse en él ni patinar.
// Uso: node pipeline/smoke-hero.mjs
// (actors.js trae fx.js, que dibuja texturas en un lienzo: aquí se simula el lienzo)
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = await import('three');
const { makeHero, animateHero, heroAction, heroActionLeft, heroFight } = await import('../src/hero.js');

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };

const g = makeHero();
g.scale.setScalar(1); // en unidades del modelo (mide 1,95)
// en el juego (vista de arriba) el protagonista se dibuja 1,05 × 1,45 veces más grande, y la animación
// mide la velocidad respecto a su cuerpo: aquí se le pasa la velocidad del juego dividida por eso
const SC = 1.05 * 1.45;
const { mesh, bones } = g.userData;
const geo = mesh.geometry;
check('es una sola malla con esqueleto', mesh.isSkinnedMesh && bones.length === 27, `${bones.length} huesos`);
// cuerpo humano modelado (cara, manos con dedos, ropa con cuello, puños y bolsillos): una llamada de dibujo
check('geometría razonable para el celular', geo.index.count / 3 < 32000, `${geo.index.count / 3} triángulos, ${geo.attributes.position.count} vértices`);
const sk = geo.attributes.skinIndex;
let badIdx = 0;
for (let i = 0; i < sk.count; i++) if (sk.getX(i) >= bones.length) badIdx++;
check('cada vértice va a un hueso válido', badIdx === 0);

// puntos de los pies (talón y punta) y de las manos, en la pose de armado
const ID = Object.fromEntries(bones.map((b, i) => [b.name, i]));
const pts = {
  footL: [[-0.1, 0.0, -0.131], [0.19, 0.0, -0.131]], footR: [[-0.1, 0.0, 0.131], [0.19, 0.0, 0.131]], // talón y punta de la bota
  foreL: [[-0.01, 0.88, -0.31]], foreR: [[-0.01, 0.88, 0.31]],
};
const inv = mesh.skeleton.boneInverses;
const v = new THREE.Vector3(), m = new THREE.Matrix4();
const world = (bone, p) => { m.multiplyMatrices(bones[ID[bone]].matrixWorld, inv[ID[bone]]); return v.set(...p).applyMatrix4(m).clone(); };
// ¿la mano cae dentro del tronco? Se lleva la mano a la pose de armado de la columna (barriga) y del pecho,
// y se compara con anillos del tronco (altura, radio adelante, atrás, al costado) más media mano
const TORSO = [[0.95, 0.185, 0.153, 0.209], [1.01, 0.179, 0.175, 0.231], [1.07, 0.178, 0.178, 0.235], [1.13, 0.181, 0.171, 0.23],
  [1.19, 0.176, 0.175, 0.223], [1.25, 0.175, 0.179, 0.228], [1.31, 0.172, 0.188, 0.215], [1.37, 0.166, 0.191, 0.207], [1.43, 0.151, 0.189, 0.202]]; // cadera y chaqueta (medidas en la malla)
  [1.19, 0.157, 0.116, 0.169], [1.25, 0.164, 0.112, 0.165], [1.31, 0.167, 0.097, 0.165], [1.37, 0.182, 0.091, 0.165], [1.43, 0.185, 0.093, 0.16]]; // cadera y chaqueta (medidas en la malla)
const mi = new THREE.Matrix4();
function inTorso(hw) {
  for (const b of ['spine', 'chest']) {
    mi.multiplyMatrices(bones[ID[b]].matrixWorld, inv[ID[b]]).invert();
    const p = hw.clone().applyMatrix4(mi);
    if (p.y < TORSO[0][0] || p.y > TORSO[TORSO.length - 1][0]) continue;
    let i = 0; while (TORSO[i + 1][0] < p.y) i++;
    const a = TORSO[i], c = TORSO[i + 1], t = (p.y - a[0]) / (c[0] - a[0]);
    const r = (k) => a[k] + (c[k] - a[k]) * t + 0.035;
    if ((p.x / (p.x > 0 ? r(1) : r(2))) ** 2 + (p.z / r(3)) ** 2 < 1) return true;
  }
  return false;
}

// plan de velocidades como en player.js (caminar 4,6 m/s, correr 8,5 m/s; Shift alterna)
const plan = [[0, 1], [3.6, 3], [8.5, 3], [3.6, 2], [0, 2], [8.5, 2], [0, 2]];
// el primer cuadro pasa de la pose de armado a la de parado (antes de dibujarse por primera vez)
animateHero(g, 0, 1 / 60, 0);
for (const dt of [1 / 60, 1 / 20]) {
  let speed = 0, t = 0, nan = 0, maxJump = 0, hipJump = 0, lastHip = null, jumpAt = '', minFoot = 9, maxLow = -9, handIn = 0, handAt = [];
  const prev = bones.map((b) => b.rotation.toArray().slice(0, 3));
  const stats = { quieto: [], caminar: [], correr: [] };
  for (const [target, dur] of plan) {
    for (let k = 0; k < dur / dt; k++) {
      const rate = target > speed ? (speed < 4.6 ? 9 : 5) : 8;
      speed += (target - speed) * Math.min(1, dt * rate);
      const turn = Math.sin(t * 0.7) * 1.2; // va doblando de a poco
      animateHero(g, speed / SC, dt, turn);
      g.updateMatrixWorld(true);
      t += dt;
      bones.forEach((b, i) => {
        const r = b.rotation.toArray();
        for (let a = 0; a < 3; a++) {
          if (!Number.isFinite(r[a])) nan++;
          const d = Math.abs(r[a] - prev[i][a]);
          if (dt < 0.02 && d > maxJump) { maxJump = d; jumpAt = `${b.name} t=${t.toFixed(2)} v=${speed.toFixed(1)}`; }
          prev[i][a] = r[a];
        }
      });
      const hy = bones[0].position.y;
      if (lastHip !== null && dt < 0.02) hipJump = Math.max(hipJump, Math.abs(hy - lastHip));
      lastHip = hy;
      const feet = [...pts.footL, ...pts.footR].map((p, j) => world(j < 2 ? 'footL' : 'footR', p).y);
      const low = Math.min(...feet);
      if (t > 0.5) { minFoot = Math.min(minFoot, low); maxLow = Math.max(maxLow, low); }
      for (const [bn, s] of [['foreL', -1], ['foreR', 1]]) {
        if (inTorso(world(bn, pts[bn][0]))) { handIn++; if (handAt.length < 6) handAt.push(`${bn} t=${t.toFixed(2)} v=${speed.toFixed(1)}`); } // mano dentro de la barriga
      }
      const r = g.userData.run, kind = speed < 0.3 ? 'quieto' : r < 0.1 ? 'caminar' : r > 0.9 ? 'correr' : null;
      if (kind) stats[kind].push(low);
    }
  }
  const tag = `(dt ${dt.toFixed(3)})`;
  check(`sin NaN ${tag}`, nan === 0);
  // corriendo a fondo, la canilla de una persona real gira unos 20 rad/s (0,33 por cuadro): un salto raro es más
  if (dt < 0.02) check('ningún hueso salta entre cuadros (< 0,4 rad a 60 cps)', maxJump < 0.4, `${maxJump.toFixed(3)} rad en ${jumpAt}`);
  if (dt < 0.02) check('la cadera no da saltos entre cuadros', hipJump < 0.03, `${hipJump.toFixed(4)} por cuadro`);
  check(`los pies no se hunden ${tag}`, minFoot > -0.02, `punto más bajo ${minFoot.toFixed(3)}`);
  check(`siempre hay un pie cerca del suelo al caminar ${tag}`, Math.max(...stats.caminar) < 0.05, `máx ${Math.max(...stats.caminar).toFixed(3)}`);
  check(`las manos no atraviesan la barriga ${tag}`, handIn === 0, `${handIn} cuadros ${handAt.join(', ')}`);
  console.log(`  pie más bajo: quieto ${Math.min(...stats.quieto).toFixed(3)}, caminar ${Math.min(...stats.caminar).toFixed(3)}..${Math.max(...stats.caminar).toFixed(3)}, correr ${Math.min(...stats.correr).toFixed(3)}..${Math.max(...stats.correr).toFixed(3)}`);
}

// al detenerse vuelve a la pose de quieto
for (let k = 0; k < 120; k++) animateHero(g, 0, 1 / 60, 0);
check('al detenerse queda de pie, quieto', Math.abs(bones[ID.thighL].rotation.z - bones[ID.thighR].rotation.z) < 0.08 && g.userData.move < 0.05, `piernas ${bones[ID.thighL].rotation.z.toFixed(2)} / ${bones[ID.thighR].rotation.z.toFixed(2)}`);

// saltar (quieto y corriendo), sentarse para entrar al carro y pararse al bajar
const pose = () => bones.map((b) => b.quaternion.clone());
for (const [name, speed, opts] of [['jump', 0, { rate: 1.35 }], ['jump', 8.5, { rate: 1.35 }], ['sit', 0, { rate: 2.1, hold: true }], ['stand', 0, { rate: 1.7, now: true }]]) {
  for (let k = 0; k < 90; k++) animateHero(g, speed / SC, 1 / 60, 0);
  g.updateMatrixWorld(true);
  let nan = 0, maxD = 0, hipD = 0, minFoot = 9, maxFoot = -9, lastHip = bones[0].position.y, prev = pose();
  const dur = heroAction(g, name, opts);
  const frames = Math.round((dur + 0.6) * 60);
  for (let k = 0; k < frames; k++) {
    animateHero(g, speed / SC, 1 / 60, 0);
    g.updateMatrixWorld(true);
    const now = pose();
    now.forEach((q, i) => { if (![q.x, q.y, q.z, q.w].every(Number.isFinite)) nan++; if (k > 0 || !opts.now) maxD = Math.max(maxD, q.angleTo(prev[i])); });
    prev = now;
    // con now, el primer cuadro aparece ya sentado (al bajar del carro): no cuenta como salto
    const hy = bones[0].position.y; if (k > 0 || !opts.now) hipD = Math.max(hipD, Math.abs(hy - lastHip)); lastHip = hy;
    const low = Math.min(...[...pts.footL, ...pts.footR].map((p, j) => world(j < 2 ? 'footL' : 'footR', p).y));
    minFoot = Math.min(minFoot, low); maxFoot = Math.max(maxFoot, low);
  }
  const tag = `${name}${speed ? ' corriendo' : ''}`;
  check(`${tag}: sin NaN ni saltos de pose`, nan === 0 && maxD < 0.4, `giro máx. ${maxD.toFixed(3)} rad por cuadro`);
  check(`${tag}: la cadera se mueve suave`, hipD < 0.06, `${hipD.toFixed(4)} por cuadro`);
  check(`${tag}: los pies no se hunden`, minFoot > -0.02, `punto más bajo ${minFoot.toFixed(3)}, más alto ${maxFoot.toFixed(3)}`);
  if (name === 'jump') check(`${tag}: despega del suelo y vuelve`, maxFoot > 0.12 && heroActionLeft(g) === 0, `pies hasta ${maxFoot.toFixed(2)}`);
  if (name === 'sit') check('sentarse: la cadera baja', bones[0].position.y < -inv[0].elements[13] - 0.09, `cadera a ${bones[0].position.y.toFixed(2)}`);
  if (name === 'sit') { g.userData.act = null; g.userData.aw = 0; }
}

// ---------- pisada: pies sobre el piso que tienen debajo ----------
// El protagonista anda por un piso de prueba (en unidades del modelo); el cuerpo va a la altura del piso
// bajo su centro, suavizada como en player.js, y cada pie se apoya en el suyo (bordillo, escalones, rampa).
function walkOn(groundFn, { plan, turn = () => 0, x0 = -2, ik = true }) {
  const u = g.userData;
  u.act = null; u.aw = 0; u.ik = null;
  u.phase = 0; // cada recorrido empieza en la misma fase del paso: así con y sin pisada se comparan iguales
  g.position.set(x0, groundFn(x0, 0), 0); g.rotation.set(0, 0, 0);
  let heading = 0, speed = 0, t = 0, gy = g.position.y;
  let nan = 0, maxJump = 0, jumpAt = '', sink = 9, sinkAt = '', hipJump = 0, lastHip = null;
  const slide = { cur: [null, null], max: 0, sum: 0, n: 0 };
  const prev = bones.map((b) => b.quaternion.clone());
  const dt = 1 / 60;
  for (const [target, dur] of plan) for (let k = 0; k < dur / dt; k++) {
    const rate = target > speed ? (speed < 4.6 ? 9 : 5) : 8;
    speed += (target - speed) * Math.min(1, dt * rate);
    const w = turn(t);
    heading += w * dt;
    const v = speed / SC; // en unidades del modelo por segundo
    g.position.x += Math.cos(heading) * v * dt; g.position.z += Math.sin(heading) * v * dt;
    const tg = groundFn(g.position.x, g.position.z, gy);
    gy += (tg - gy) * Math.min(1, dt * 12);
    g.position.y = gy; g.rotation.y = -heading;
    animateHero(g, v, dt, w, ik ? groundFn : null);
    g.updateMatrixWorld(true);
    t += dt;
    bones.forEach((b, i) => {
      const q = b.quaternion;
      if (![q.x, q.y, q.z, q.w].every(Number.isFinite)) nan++;
      const d = q.angleTo(prev[i]);
      if (t > 0.1 && d > maxJump) { maxJump = d; jumpAt = `${b.name} t=${t.toFixed(2)}`; }
      prev[i].copy(q);
    });
    const hy = bones[0].getWorldPosition(v3).y;
    if (lastHip !== null) hipJump = Math.max(hipJump, Math.abs(hy - lastHip));
    lastHip = hy;
    ['footL', 'footR'].forEach((f, j) => {
      const ps = pts[f].map((p) => world(f, p));
      const gaps = ps.map((p) => p.y - groundFn(p.x, p.z, p.y + 0.3));
      gaps.forEach((gap, q) => { if (t > 0.3 && gap < sink) { sink = gap; sinkAt = `${f} t=${t.toFixed(2)} x=${ps[q].x.toFixed(2)}`; } });
      // patinar: cuánto se corre en el piso el punto del zapato que está apoyado (talón o punta, a menos de 1,5 cm)
      const q = gaps[0] < gaps[1] ? 0 : 1, on = gaps[q] < 0.015 && speed > 1 && t > 0.6;
      const cur = slide.cur[j];
      if (on && cur && cur.q === q) slide.max = Math.max(slide.max, Math.hypot(ps[q].x - cur.x, ps[q].z - cur.z));
      else slide.cur[j] = on ? { q, x: ps[q].x, z: ps[q].z } : null;
    });
  }
  return { nan, maxJump, jumpAt, sink, sinkAt, hipJump, slide: slide.max };
}
const v3 = new THREE.Vector3();
const flat0 = () => 0;
const curb = (x) => (x > 1.5 ? 0.12 : 0) + (x > 4.5 ? -0.12 : 0); // sube a la vereda y baja del otro lado (0,17 m reales)
const stairs = (x) => (x > 0.5 ? Math.min(14, Math.ceil((x - 0.5) / 0.3)) * 0.11 : 0); // escalones de 0,3 × 0,11 (17 cm reales)
const ramp = (x) => Math.max(0, x) * 0.15; // rampa del 15 %
const walkPlan = [[0, 0.5], [3.6, 3.2], [0, 1.2]];
for (const [name, fn, plan, maxSink] of [['piso plano', flat0, walkPlan, 0.02], ['subir y bajar un bordillo', curb, walkPlan, 0.03],
  ['subir escalones', stairs, [[0, 0.5], [3, 4], [0, 1.2]], 0.04], ['subir una rampa', ramp, walkPlan, 0.03], ['correr por la vereda', curb, [[0, 0.3], [8.5, 1.6], [0, 1.2]], 0.04]]) {
  const r = walkOn(fn, { plan }), base = walkOn(flat0, { plan, ik: false });
  // la captura sola ya gira la canilla rápido corriendo: la pisada no debe sumar saltos de pose
  check(`pisada, ${name}: sin NaN ni saltos de pose`, r.nan === 0 && r.maxJump < Math.max(0.45, base.maxJump + 0.12), `giro máx. ${r.maxJump.toFixed(3)} rad (${r.jumpAt}); sin pisada en lo plano ${base.maxJump.toFixed(3)}`);
  check(`pisada, ${name}: los pies no se meten en el piso`, r.sink > -maxSink, `lo más hundido ${r.sink.toFixed(3)} (${r.sinkAt})`);
  check(`pisada, ${name}: la cadera se mueve suave`, r.hipJump < 0.06, `${r.hipJump.toFixed(4)} por cuadro`);
}
// parado en un escalón: los dos pies apoyan cada uno en su piso
{
  walkOn(stairs, { plan: [[0, 0.5], [3, 1.2], [0, 2]] });
  const gaps = ['footL', 'footR'].map((f) => Math.min(...pts[f].map((p) => { const q = world(f, p); return q.y - stairs(q.x); })));
  check('pisada: quieto en la escalera, cada pie sobre su escalón', gaps.every((d) => d > -0.025 && d < 0.04), gaps.map((d) => d.toFixed(3)).join(' / '));
}
// sin patinar: caminando en curva, el pie apoyado no se corre más que con la captura sola
{
  const plan = [[0, 0.3], [3.6, 4], [0, 1]], turn = (t) => Math.sin(t * 1.3) * 1.6;
  const off = walkOn(flat0, { plan, turn, ik: false }), on = walkOn(flat0, { plan, turn });
  check('pisada: el pie apoyado no patina más que la captura sola al doblar', on.slide <= off.slide + 0.005, `sin pisada ${off.slide.toFixed(3)}, con pisada ${on.slide.toFixed(3)}`);
}
g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.userData.ik = null; g.updateMatrixWorld(true);

// en lo plano la pisada no cambia la pose al caminar: rodillas y tobillos como en la captura
{
  const a = makeHero(), b = makeHero();
  for (const h of [a, b]) { h.scale.setScalar(1); h.updateMatrixWorld(true); }
  const bA = a.userData.bones, bB = b.userData.bones, pA = new THREE.Vector3(), pB = new THREE.Vector3();
  let worst = 0, at = '';
  for (let k = 0; k < 360; k++) {
    const sp = k < 120 ? 0 : 3.6 / SC;
    animateHero(a, sp, 1 / 60, 0); animateHero(b, sp, 1 / 60, 0, flat0);
    a.updateMatrixWorld(true); b.updateMatrixWorld(true);
    if (k < 160) continue; // parado, el pie que la captura deja en el aire se apoya a propósito
    for (const n of ['shinL', 'footL', 'shinR', 'footR']) {
      const j = ID[n]; bA[j].getWorldPosition(pA); bB[j].getWorldPosition(pB);
      const d = pA.distanceTo(pB); if (d > worst) { worst = d; at = `${n} t=${(k / 60).toFixed(2)}`; }
    }
  }
  check('pisada: caminando en lo plano la pose queda como la captura', worst < 0.03, `${worst.toFixed(3)} (${at})`);
}

// mirar: parado, gira la cabeza hacia lo que mira (a la izquierda, a la derecha) sin torcerse de más,
// y respira (el pecho se mueve) sin NaN
{
  // dos protagonistas iguales, uno mira y el otro no: cuánto giró la cabeza del que mira
  const a = makeHero(), b = makeHero(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), fwd = new THREE.Vector3();
  for (const h of [a, b]) { h.scale.setScalar(1); h.updateMatrixWorld(true); }
  const look = (tgt, secs) => {
    for (let k = 0; k < secs * 60; k++) { animateHero(a, 0, 1 / 60, 0, null, tgt); animateHero(b, 0, 1 / 60, 0); }
    a.updateMatrixWorld(true); b.updateMatrixWorld(true);
    a.userData.bones[ID.head].getWorldQuaternion(qa); b.userData.bones[ID.head].getWorldQuaternion(qb);
    fwd.set(1, 0, 0).applyQuaternion(qa.multiply(qb.invert()));
    return Math.atan2(-fwd.z, fwd.x);
  };
  const aL = look({ x: 2, y: 1.7, z: -4 }, 2), aR = look({ x: 2, y: 1.7, z: 4 }, 2), aB = look({ x: -4, y: 1.7, z: 0.2 }, 2), aU = look({ x: 3, y: 3.5, z: 0 }, 2);
  check('mirar: la cabeza gira hacia lo que mira', aL > 0.5 && aL < 1.3 && aR < -0.5 && aR > -1.3, `izquierda ${aL.toFixed(2)}, derecha ${aR.toFixed(2)} rad`);
  check('mirar: algo que queda atrás no lo tuerce', Math.abs(aB) < 0.35, `${aB.toFixed(2)}`);
  check('mirar: algo arriba al frente no lo gira de lado', Math.abs(aU) < 0.1, `${aU.toFixed(2)}`);
  // parado sin nada que mirar: la cabeza al frente (la captura sola gira hasta ~60°)
  {
    const q = new THREE.Quaternion(), qc = new THREE.Quaternion(), f = new THREE.Vector3(), fc = new THREE.Vector3();
    let worst = 0;
    for (let k = 0; k < 600; k++) {
      animateHero(b, 0, 1 / 60, 0); b.updateMatrixWorld(true);
      b.userData.bones[ID.head].getWorldQuaternion(q); f.set(1, 0, 0).applyQuaternion(q);
      b.userData.bones[ID.chest].getWorldQuaternion(qc); fc.set(1, 0, 0).applyQuaternion(qc);
      let d = Math.atan2(-f.z, f.x) - Math.atan2(-fc.z, fc.x); d = Math.atan2(Math.sin(d), Math.cos(d));
      if (k > 60) worst = Math.max(worst, Math.abs(d));
    }
    check('parado: la cabeza mira hacia donde va el pecho si no hay nada que mirar', worst < 0.3, `${worst.toFixed(2)} rad`);
  }
  const chest = bones[ID.chest], ys = [];
  for (let k = 0; k < 360; k++) { animateHero(g, 0, 1 / 60, 0); g.updateMatrixWorld(true); ys.push(world('chest', [0.15, 1.45, 0]).x); }
  const amp = Math.max(...ys) - Math.min(...ys);
  check('respira: el pecho se mueve, poco', amp > 0.002 && amp < 0.15 && ys.every(Number.isFinite), `${amp.toFixed(4)}`);
  // una sola textura: el cuerpo arriba del atlas y la cara (de frente, con más detalle) abajo a la izquierda
  const uv = geo.attributes.uv;
  let nuv = 0, fuera = 0;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); if (u < 0 || u > 1 || v < 0 || v > 1) fuera++; else if (v > 1024 / 1536 && u < 0.5) nuv++; }
  check('toda la malla tiene su lugar en la textura', fuera === 0, `${fuera} fuera`);
  check('la cara lleva su parte de la textura', nuv > 300 && nuv < uv.count / 4, `${nuv} vértices`);
}

// Escala de la gente fija en la vista baja (gente.js): los vendedores ambulantes de barrio.js se dibujan
// 1,45 veces más grandes para la vista de arriba; con aFoot el shader los encoge por k (y el que empuja la
// carretilla, alrededor de sus manos, que quedan en el manubrio). Aquí se hace la misma cuenta que el shader.
{
  const { Builder } = await import('../src/geom.js');
  const { person } = await import('../src/barrio.js');
  const { LOW, UP } = await import('../src/gente.js');
  const k = LOW;
  for (const push of [0, 1]) {
    const b = new Builder().trackFeet(), tint = [];
    person(b, tint, { push, hat: 'gorra' });
    b.foot = null;
    b.addGeometry((await import('../src/geom.js')).PRIM.box, new THREE.Matrix4().makeTranslation(1.5, 1, 0), '#888888'); // la carretilla
    const gg = b.build(), P = gg.attributes.position, F = gg.attributes.aFoot;
    let top = 0, top0 = 0, hand = 0, fixedMoved = 0, n0 = 0;
    for (let i = 0; i < P.count; i++) {
      const w = F.getW(i), fx = F.getX(i), fy = F.getY(i), x = P.getX(i), y = P.getY(i);
      const sx = w ? x : fx + (x - fx) * k, sy = w ? y : fy + (y - fy) * k;
      if (w) { if (sx !== x || sy !== y) fixedMoved++; continue; }
      n0++;
      top0 = Math.max(top0, y); top = Math.max(top, sy);
      if (y > 1.4 && y < 1.75) hand = Math.max(hand, sx);
    }
    check(`vendedor ${push ? 'con carretilla' : 'parado'}: cada vértice sabe si se encoge`, F.count === P.count && n0 > 0 && fixedMoved === 0, `${n0} de ${P.count}`);
    check(`vendedor ${push ? 'con carretilla' : 'parado'}: de ${top0.toFixed(2)} m arriba a ${top.toFixed(2)} m en la vista baja`, top0 > 2.6 && top > 1.6 && top < 1.9);
    if (push) check('el de la carretilla: las manos siguen en el manubrio (x 0,70 a 0,95)', hand > 0.7 && hand < 0.95, `${hand.toFixed(2)} m`);
  }
  // sin trackFeet el Builder no cambia (el resto de la ciudad)
  const b2 = new Builder();
  person(b2, []);
  check('sin trackFeet no hay aFoot', !b2.build().attributes.aFoot);
  check('la gente suelta a la misma escala: UP × LOW', Math.abs(UP * LOW - 0.928) < 0.01, `${(UP * LOW).toFixed(3)}`);
}

// costo: 10.000 cuadros
const t0 = performance.now();
for (let k = 0; k < 10000; k++) animateHero(g, (6 + Math.sin(k * 0.01) * 2.5) / SC, 1 / 60, 0.3);
const per = (performance.now() - t0) / 10000;
check('animar cuesta poco', per < 0.05, `${(per * 1000).toFixed(1)} µs por cuadro`);
const t1 = performance.now();
for (let k = 0; k < 10000; k++) { g.position.x += 0.05; animateHero(g, (6 + Math.sin(k * 0.01) * 2.5) / SC, 1 / 60, 0.3, curb); }
const perIK = (performance.now() - t1) / 10000;
check('animar con la pisada cuesta poco', perIK < 0.08, `${(perIK * 1000).toFixed(1)} µs por cuadro`);

// pelea: los golpes de captura de movimiento reemplazan los de poses clave solo en el protagonista
{
  const g = makeHero(), fl = heroFight(g);
  const mine = ['punchL', 'punchR', 'hookR', 'ready'].filter((k) => fl.over && fl.over[k]);
  check('el protagonista trae jab, recto, gancho y guardia de boxeadores reales', mine.length === 4, mine.join(' '));
  const okT = ['punchL', 'punchR', 'hookR'].every((k) => { const c = fl.clip(k); return c.hit > 0 && c.hit < c.cancel && c.cancel <= c.dur && c.q.length === c.n * 56; });
  check('cada golpe pega antes de poder encadenar el siguiente', okT);
  fl.play('punchR'); let bad = 0;
  for (let i = 0; i < 80; i++) { animateHero(g, 0, 1 / 60, 0); g.traverse((o) => { if (o.isBone && !Number.isFinite(o.quaternion.w)) bad++; }); }
  check('pegar con la animación nueva no rompe el esqueleto', bad === 0);
}

if (fails) { console.error(fails, 'fallas'); process.exit(1); }
console.log('todo bien');
