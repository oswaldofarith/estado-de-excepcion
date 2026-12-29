// Prueba en Node del jugador manejando una moto (src/enmoto.js): las manos llegan al manubrio dibujado, los pies a los
// estribos y, detenido, el izquierdo al suelo; en las curvas se mete hacia adentro y al frenar hacia adelante; al subir
// y al bajar no salta de una pose a otra; se lo ve a él y no al muñeco, que queda para quien no es el jugador; y al
// cambiar de vehículo o bajarse vuelve a lo normal. Uso: node pipeline/smoke-moto.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), addEventListener() {}, getElementById: () => null, querySelector: () => null, body: { classList: { add() {}, remove() {}, toggle() {} } } };
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
await import('../src/carmodels.js'); await import('../src/propcars.js');
const { sientaJugador } = await import('../src/mototaxi.js');
const { Player } = await import('../src/player.js');
const { gente, setGenteK } = await import('../src/gente.js');
const { SPEC, quieto, avanza, poseEnMoto, sientaEnMoto, sigueManubrio } = await import('../src/enmoto.js');
const { planBoard, planExit, solvePose, seatScale } = await import('../src/subir.js');
const { HERO_BODY } = await import('../src/herobody-data.js');
const THREE = await import('three');
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}`); };

// ---------- el cuerpo con una pose: dónde quedan sus vértices ----------
const B = HERO_BODY, i16 = (s) => { const u = Buffer.from(s, 'base64'); return new Int16Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); };
const pos = i16(B.pos), n = pos.length / 3, si = Buffer.from(B.si, 'base64'), sw = Buffer.from(B.sw, 'base64'), k = si.length / n, P0 = B.bones.map((q) => [q[2], q[3], q[4]]);
const nom = B.bones.map((q) => q[0]), dom = Array.from({ length: n }, (_, i) => { let m = 0; for (let q = 1; q < k; q++) if (sw[i * k + q] > sw[i * k + m]) m = q; let h = si[i * k + m]; while (h >= 14) h = B.bones[h][1]; return h; });
const cuerpo = (o, root) => {
  const G = [], C = [], out = [], v = new THREE.Vector3(), Q = (h) => new THREE.Quaternion(o.q[h * 4], o.q[h * 4 + 1], o.q[h * 4 + 2], o.q[h * 4 + 3]);
  for (let h = 0; h < 14; h++) { const p = B.bones[h][1]; if (p < 0) { G[h] = Q(h); C[h] = new THREE.Vector3(...P0[0]).add(new THREE.Vector3(...o.h)); } else { G[h] = G[p].clone().multiply(Q(h)); C[h] = new THREE.Vector3(...P0[h]).sub(new THREE.Vector3(...P0[p])).applyQuaternion(G[p]).add(C[p]); } }
  for (let i = 0; i < n; i++) { const h = dom[i]; v.set(pos[i * 3] / B.pq - P0[h][0], pos[i * 3 + 1] / B.pq - P0[h][1], pos[i * 3 + 2] / B.pq - P0[h][2]).applyQuaternion(G[h]).add(C[h]).multiplyScalar(root.s); out.push([root.x + v.x, v.y, root.z + v.z, h]); }
  return out;
};
const nueva = () => ({ q: new Float32Array(56), h: new Float32Array(3) }), H = Object.fromEntries(nom.map((q, i) => [q, i]));
const de = (V, h) => V.filter((q) => q[3] === H[h]), media = (L) => L.reduce((m, q) => [m[0] + q[0] / L.length, m[1] + q[1] / L.length, m[2] + q[2] / L.length], [0, 0, 0]);
const mano = (V, h) => media(de(V, h).sort((p, q) => q[0] - p[0]).slice(0, 220));

// el manubrio y los estribos, sacados del dibujo de la moto
const tipo = Object.keys(CAR_TYPES).find((q) => q.startsWith('moto_')), world = { blocked: () => false, collide(p, r, out) { if (out) out.hit = false; return out; }, elev: null };
const P = CAR_TYPES[tipo].parkGeo()[0].attributes.position, zona = (f) => { const L = []; for (let i = 0; i < P.count; i++) { const q = [P.getX(i), P.getY(i), P.getZ(i)]; if (f(q)) L.push(q); } return L; };
const bar = media(zona((q) => Math.abs(q[2]) > 0.3 && q[1] > 0.9)), est = media(zona((q) => Math.abs(q[2]) > 0.2 && q[1] > 0.2 && q[1] < 0.35 && Math.abs(q[0]) < 0.3));
const casos = { detenido: {}, andando: { pie: 0 }, rápido: { pie: 0, vel: 1 }, 'curva a la derecha': { pie: 0, lat: 0.6, vel: 0.4 }, 'curva a la izquierda': { pie: 0, lat: -0.6, vel: 0.4 }, frenando: { pie: 0, acc: -12, vel: 0.6 }, acelerando: { pie: 0, acc: 9 }, chocando: { pie: 0, golpe: 0.3 }, 'en reversa': { pie: 0, atras: 1 } }, res = {};
for (const s of [1, 0.93]) for (const [c, e] of Object.entries(casos)) {
  const V = cuerpo(poseEnMoto({ ...quieto(), ...e }, s, nueva()), { x: SPEC.seat.x, z: 0, s }), r = (res[c + s] = {});
  r.manos = ['foreL', 'foreR'].map((h, i) => { const m = mano(V, h); return Math.hypot(m[0] - bar[0], m[1] - bar[1], Math.abs(m[2]) - SPEC.grip.d); });
  r.suelas = ['footL', 'footR'].map((h) => Math.min(...de(V, h).map((q) => q[1])));
  r.puntas = ['footL', 'footR'].map((h) => Math.max(...de(V, h).map((q) => q[0])));
  r.pecho = media(de(V, 'chest')); r.cabeza = media(de(V, 'head')); r.alto = Math.max(...V.map((q) => q[1])); r.nan = V.some((q) => !Number.isFinite(q[0] + q[1] + q[2]));
  check(`${c}, tamaño ${s}: manos en el manubrio y pies en su sitio`, !r.nan && Math.max(...r.manos) < 0.13 && Math.abs(r.suelas[1] - est[1] - 0.02) < 0.035 && (e.pie === 0 ? Math.abs(r.suelas[0] - est[1] - 0.02) < 0.035 : Math.abs(r.suelas[0]) < 0.03) && r.puntas[1] > est[0] && r.alto < 1.78, { manos: r.manos, suelas: r.suelas, alto: r.alto });
}
for (const s of [1, 0.93]) {
  const q = (c) => res[c + s], a = q('andando');
  check(`tamaño ${s}: a la derecha se mete a la derecha y a la izquierda, a la izquierda`, q('curva a la derecha').pecho[2] > 0.05 && q('curva a la izquierda').pecho[2] < -0.05, [q('curva a la derecha').pecho[2], q('curva a la izquierda').pecho[2]]);
  check(`tamaño ${s}: al frenar se va adelante y al acelerar atrás`, q('frenando').pecho[0] > a.pecho[0] + 0.03 && q('acelerando').pecho[0] < a.pecho[0] - 0.01 && q('chocando').pecho[0] > a.pecho[0] + 0.03, ['frenando', 'andando', 'acelerando', 'chocando'].map((c) => q(c).pecho[0]));
}
// ---------- subir termina, y bajar empieza, como va detenido ----------
{
  const s = seatScale(SPEC, 1.45), root = { x: SPEC.seat.x, z: 0, yaw: 0, y: 0, s }, V = cuerpo(poseEnMoto(quieto(), s, nueva()), root);
  for (const [c, p, t] of [['subir', planBoard(SPEC, 1.45), 'T'], ['bajar', planExit(SPEC, 1.45), 0]]) {
    const W = cuerpo(solvePose(p.pose(t === 'T' ? p.T : 0), root, SPEC.seat.y, () => 0, nueva()), root);
    const d = Math.max(...W.map((q, i) => Math.hypot(q[0] - V[i][0], q[1] - V[i][1], q[2] - V[i][2])));
    check(`${c}: sin salto con la pose de detenido`, d < 0.06, `${d.toFixed(3)} m`);
  }
  // y durante la bajada nada pega un brinco de un cuadro a otro
  const p = planExit(SPEC, 1.45); let ant = null, m = 0;
  for (let t = 0; t <= p.T; t += 1 / 60) { const W = cuerpo(solvePose(p.pose(t), { ...root, s: 1.2 }, SPEC.seat.y, () => 0, nueva()), { ...root, s: 1.2 }); if (ant) for (let i = 0; i < W.length; i += 7) m = Math.max(m, Math.hypot(W[i][0] - ant[i][0], W[i][1] - ant[i][1], W[i][2] - ant[i][2])); ant = W; }
  check('bajar: todo el cuerpo se mueve de corrido', m < 0.22, `${m.toFixed(3)} m por cuadro como mucho`);
}
// ---------- cómo cambia con el manejo ----------
{
  const e = quieto(), v = { speed: 0, yawRate: 0, accel: 0, throttle: 0, impact: 0 }, corre = (t, f = {}) => { Object.assign(v, f); for (let i = 0; i < t * 60; i++) avanza(e, v, 1 / 60); };
  corre(1); check('quieto: pie en el suelo', e.pie === 1);
  corre(0.4, { throttle: 1, speed: 2, accel: 8 }); check('arranca: sube el pie', e.pie === 0);
  corre(1, { speed: 28, accel: 0, yawRate: 0.4 }); check('curva: se inclina', e.lat > 0.4 && e.vel > 0.6, e);
  corre(1, { speed: 0.2, throttle: 0, yawRate: 0 }); check('para: baja el pie', e.pie === 1);
  corre(1 / 60, { impact: 14 }); corre(0.08, { impact: 0 }); const g = e.golpe; corre(1.5); check('choque: lo sacude y se le pasa', g > 0.1 && g < 0.5 && Math.abs(e.golpe) < 0.01, [g, e.golpe]);
  for (let i = 0; i < 300; i++) avanza(e, { speed: Math.random() * 60 - 20, yawRate: Math.random() * 8 - 4, accel: Math.random() * 400 - 200, impact: Math.random() * 40 }, Math.random() * 0.05);
  check('con números locos sigue entero', Object.values(e).flat().every(Number.isFinite) && Math.abs(e.golpe) < 0.6, e);
}
// ---------- un choque de frente dobla el manubrio: las manos van con él ----------
{
  const { Damage } = await import('../src/damage.js'), v = new Vehicle(world, tipo, 0, 0, 0), d = new Damage({ add() {}, remove() {} }), e = { ...quieto(), pie: 0 };
  for (let i = 0; i < 3; i++) d.dent(v, { x: 1, z: 0.1, nx: -1, nz: 0 }, 1, true);
  const ud = v.mesh.userData.body.userData; for (let i = 0; i < 60; i++) sigueManubrio(e, ud, 1 / 60);
  const Q = ud.dentGeo.attributes.position.array, lado = (z) => { const L = []; for (let i = 0; i < Q.length; i += 3) if (ud.orig[i + 1] > 0.95 && ud.orig[i + 2] * z > 0.3) L.push([Q[i], Q[i + 1], Q[i + 2]]); return media(L); };
  const V = cuerpo(poseEnMoto(e, 1, nueva()), { x: SPEC.seat.x, z: 0, s: 1 }), l = lado(-1), r = lado(1), f = (h, q) => { const m = mano(V, h); return Math.hypot(m[0] - q[0], m[1] - q[1]); };
  check('chocada: las manos siguen en el manubrio doblado', bar[0] - l[0] > 0.02 && f('foreL', l) < 0.13 && f('foreR', r) < 0.13, { corrió: bar[0] - l[0], manos: [f('foreL', l), f('foreR', r)] });
  ud.dentGeo = null; for (let i = 0; i < 60; i++) sigueManubrio(e, ud, 1 / 60); check('arreglada: vuelven a su sitio', Math.hypot(...e.mL, ...e.mR) < 1e-3);
}
// ---------- en el juego ----------
{
  const pl = new Player({ add() {}, remove() {} }, world, { vehicles: [] }, 0, 0), m = pl.mesh, suelo = () => 0, v = new Vehicle(world, tipo, 5, 5, 0.7), rider = v.mesh.userData.rider;
  const sube = (q) => { if (pl.vehicle) pl.vehicle.driver = null; q.driver = 'player'; pl.vehicle = q; m.visible = false; }, cuadro = () => { if (pl.vehicle) pl.vehicle.sync(); sientaJugador(pl, 1 / 60, suelo); sientaEnMoto(pl, 1 / 60, suelo); };
  for (const k of [1, 0.64]) {
    setGenteK(k); sube(v); cuadro();
    const L = v.mesh.userData.body.worldToLocal(m.position.clone());
    check(`k ${k}: se lo ve a él, sentado, y no al muñeco`, m.visible && !rider.visible && !!m.userData.board && Math.hypot(L.x - SPEC.seat.x, L.y, L.z) < 1e-3 && Math.abs(m.scale.x - Math.min(1, m.userData.baseScale * gente.k)) < 1e-6, { L: L.toArray(), s: m.scale.x });
  }
  setGenteK(1);
  const capas = () => { const s = new Set(); m.traverse((o) => s.add(o.layers.mask)); return [...s].join(); };
  v.mesh.traverse((o) => o.layers.set(1)); cuadro(); check('en un túnel va en la misma capa que la moto', capas() === '2', capas());
  v.mesh.traverse((o) => o.layers.set(0)); cuadro(); check('y al salir vuelve', capas() === '1', capas());
  v.mesh.userData.body.rotation.x = 0.4; sientaEnMoto(pl, 1 / 60, suelo); check('se acuesta con la moto', Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion).y - Math.cos(0.4)) < 1e-3);
  const auto = new Vehicle(world, 'sedan' in CAR_TYPES ? 'sedan' : Object.keys(CAR_TYPES)[0], 20, 5, 0); sube(auto); cuadro();
  check('si pasa directo a un carro, se esconde', !m.visible && !m.userData.board && m.rotation.x === 0 && m.rotation.z === 0);
  const mt = new Vehicle(world, 'mototaxi', 30, 5, 0); sube(v); cuadro(); sube(mt); cuadro(); check('de la moto a la mototaxi, a la vista', m.visible && !!m.userData.board);
  sube(v); cuadro(); check('y de la mototaxi a la moto, también', m.visible && Math.abs(v.mesh.userData.body.worldToLocal(m.position.clone()).x - SPEC.seat.x) < 1e-3);
  v.driver = null; pl.vehicle = null; m.visible = true; cuadro(); check('a pie queda derecho, de su tamaño y sin la pose', m.visible && !m.userData.board && m.rotation.x === 0 && m.rotation.z === 0 && Math.abs(m.scale.x - m.userData.baseScale) < 1e-6);
  v.driver = 'ai'; v.sync(); check('si la maneja otro, se ve el muñeco', rider.visible); v.driver = null; v.sync(); check('y sola, nadie', !rider.visible);
}
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
