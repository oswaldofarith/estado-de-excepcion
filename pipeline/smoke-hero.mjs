// Prueba en Node del protagonista (src/hero.js): el modelo con esqueleto se arma, y al pasar de quieto a
// caminar, a correr y de vuelta a quieto (con el mismo suavizado de velocidad que player.js) no hay NaN,
// ningún hueso salta de un cuadro a otro, los pies no se hunden ni flotan de más, y las manos no se meten en la barriga.
// También salta, se sienta (para entrar al carro) y se para (al bajar) sin hundirse ni dar saltos raros.
// Uso: node pipeline/smoke-hero.mjs
// (actors.js trae fx.js, que dibuja texturas en un lienzo: aquí se simula el lienzo)
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = await import('three');
const { makeHero, animateHero, heroAction, heroActionLeft } = await import('../src/hero.js');

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };

const g = makeHero();
g.scale.setScalar(1); // en unidades del modelo (mide ~1,95)
// en el juego (vista de arriba) el protagonista se dibuja 1,05 × 1,45 veces más grande, y la animación
// mide la velocidad respecto a su cuerpo: aquí se le pasa la velocidad del juego dividida por eso
const SC = 1.05 * 1.45;
const { mesh, bones } = g.userData;
const geo = mesh.geometry;
check('es una sola malla con esqueleto', mesh.isSkinnedMesh && bones.length === 14, `${bones.length} huesos`);
check('geometría liviana', geo.index.count / 3 < 4000, `${geo.index.count / 3} triángulos, ${geo.attributes.position.count} vértices`);
const sk = geo.attributes.skinIndex;
let badIdx = 0;
for (let i = 0; i < sk.count; i++) if (sk.getX(i) >= bones.length) badIdx++;
check('cada vértice va a un hueso válido', badIdx === 0);

// puntos de los pies (talón y punta) y de las manos, en la pose de armado
const ID = Object.fromEntries(bones.map((b, i) => [b.name, i]));
const pts = {
  footL: [[-0.09, 0.0, -0.12], [0.21, 0.0, -0.12]], footR: [[-0.09, 0.0, 0.12], [0.21, 0.0, 0.12]],
  foreL: [[0.01, 0.86, -0.25]], foreR: [[0.01, 0.86, 0.25]],
};
const inv = mesh.skeleton.boneInverses;
const v = new THREE.Vector3(), m = new THREE.Matrix4();
const world = (bone, p) => { m.multiplyMatrices(bones[ID[bone]].matrixWorld, inv[ID[bone]]); return v.set(...p).applyMatrix4(m).clone(); };
// ¿la mano cae dentro del tronco? Se lleva la mano a la pose de armado de la columna (barriga) y del pecho,
// y se compara con los anillos del tronco de hero.js (altura, radio adelante, atrás, al costado) más media mano
const TORSO = [[0.9, 0.188, 0.166, 0.232], [0.96, 0.195, 0.16, 0.226], [1.03, 0.214, 0.155, 0.216], [1.11, 0.232, 0.15, 0.212],
  [1.19, 0.233, 0.15, 0.211], [1.27, 0.212, 0.152, 0.214], [1.35, 0.19, 0.157, 0.221], [1.42, 0.17, 0.152, 0.222], [1.47, 0.145, 0.135, 0.21]];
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
const plan = [[0, 1], [4.6, 3], [8.5, 3], [4.6, 2], [0, 2], [8.5, 2], [0, 2]];
// el primer cuadro pasa de la pose de armado a la de parado (antes de dibujarse por primera vez)
animateHero(g, 0, 1 / 60, 0);
for (const dt of [1 / 60, 1 / 20]) {
  let speed = 0, t = 0, nan = 0, maxJump = 0, hipJump = 0, lastHip = null, jumpAt = '', minFoot = 9, maxLow = -9, handIn = 0;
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
        if (inTorso(world(bn, pts[bn][0]))) handIn++; // mano dentro de la barriga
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
  check(`las manos no atraviesan la barriga ${tag}`, handIn === 0, `${handIn} cuadros`);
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
  if (name === 'sit') check('sentarse: la cadera baja', bones[0].position.y < 0.88, `cadera a ${bones[0].position.y.toFixed(2)}`);
  if (name === 'sit') { g.userData.act = null; g.userData.aw = 0; }
}

// costo: 10.000 cuadros
const t0 = performance.now();
for (let k = 0; k < 10000; k++) animateHero(g, (6 + Math.sin(k * 0.01) * 2.5) / SC, 1 / 60, 0.3);
const per = (performance.now() - t0) / 10000;
check('animar cuesta poco', per < 0.05, `${(per * 1000).toFixed(1)} µs por cuadro`);

if (fails) { console.error(fails, 'fallas'); process.exit(1); }
console.log('todo bien');
