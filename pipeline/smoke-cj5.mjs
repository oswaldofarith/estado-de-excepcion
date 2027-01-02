// Prueba en Node del Jeep CJ-5 V8 (src/carmodels.js, src/abierto.js, pipeline/jeep-cj5): mide lo que debe, trae cuatro ruedas, volante y
// parabrisas sueltos y ninguna puerta, es liviano, sale en el tráfico con sus colores, trepa, y quien lo maneja va bien sentado: palmas en el
// volante, suelas en el piso, sin atravesar el parabrisas ni la barra. Uso: node pipeline/smoke-cj5.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url), lee = (f) => JSON.parse(fs.readFileSync(pub(f), 'utf8'));
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { decode, detailedBody } = await import('../src/car3d.js');
const { CAR_TYPES } = await import('../src/actors.js');
const { DETAILED, MODELS, randomModelType, parkedTypes, pickPaint } = await import('../src/carmodels.js');
const { COLORES } = await import('../src/colores.js');
const { fichaDe, valoresDe } = await import('../src/fichas.js');
const ID = 'm_jeep_cj_5_v8', T = CAR_TYPES[ID], V = CAR_TYPES.m_toyota_land_cruiser_fj40, d = decode(lee(`carros3d/${ID}.json`));
const nt = (k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0);
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
const [a, b] = caja(d.parts.body.pos), [c, e] = caja(d.parts.far.pos), w = caja(d.parts.wheel.pos), radio = (w[1][1] - w[0][1]) / 2;
const ancho = b[2] - a[2];
check('mide lo de la lámina (3,68 con la de repuesto × 1,69 × 1,81 m con la barra)', T.L === 3.682 && T.W === 1.694 && T.H === 1.805 && Math.abs(b[0] - a[0] - T.L) < 0.05 && ancho > T.W - 0.06 && ancho < T.W + 0.35 && Math.abs(b[1] - T.H) < 0.03, { a, b, ancho });
const [ade, , atr] = d.wheel.pos;
check('la distancia entre ejes es la real, 2,12 m', Math.abs(ade[0] - atr[0] - 2.121) < 0.02 && Math.abs(2 * Math.abs(ade[2]) - 1.406) < 0.03, [ade, atr]);
check('cuatro ruedas, el volante y el parabrisas sueltos, y ninguna puerta', d.wheel.pos.length === 4 && nt('wheel') > 500 && nt('wheelR') > 500 && nt('volante') > 100 && nt('glass') > 1 && !nt('doorR') && !nt('doorL') && !d.doors);
check('las ruedas son redondas, van centradas en su eje y pisan la calle', Math.abs(radio - (w[1][0] - w[0][0]) / 2) < 0.012 && Math.abs(w[1][1] + w[0][1]) < 0.012 && Math.abs(w[1][0] + w[0][0]) < 0.012 && d.wheel.pos.every((p) => Math.abs(p[1] - radio) < 0.015), { radio, w });
check('liviano de cerca y de lejos', nt('body') + 4 * nt('wheel') < 26500 && nt('far') < 5000, { cerca: nt('body') + 4 * nt('wheel'), lejos: nt('far') });
check('de lejos mide lo mismo y pisa la calle', Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03, [c, e]);
const kb = ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);
check('no pesa más que un modelo completo', kb < 1550, `${kb.toFixed(0)} KB`);
check('faros adelante y luces atrás', nt('head') > 20 && nt('tail') > 4 && caja(d.parts.head.pos)[0][0] > 1.2 && caja(d.parts.tail.pos)[1][0] < -1.2, [caja(d.parts.head.pos), caja(d.parts.tail.pos)]);
const col = (q) => detailedBody(d, q).attributes.color.array, r = col('#b3201c'), z = col('#1f58a6');
check('se pinta del color que toque', r[0] > r[2] && z[2] > z[0]);
const s = new Set(Array.from({ length: 1500 }, () => pickPaint(Math.random, ID)));
check('sale solo en sus diez colores de fábrica', COLORES[ID].length === 10 && s.size === 10 && COLORES[ID].every((q) => s.has(q[1])), [...s]);
check('tiene sus créditos', DETAILED.includes(ID) && MODELS.some((m) => m.id === ID) && lee('carros3d/index.json').some((q) => q.id === ID));
const Z = MODELS.find((m) => m.id === ID).o.zonas;
check('se ve más por la playa y el campo que por el centro', Z.costa > 1.5 && Z.daule > 1.5 && Z.centro < 1, Z);
let n = 0; for (let i = 0; i < 20000; i++) if (randomModelType(0.25) === ID) n++;
check('sale en el tráfico, sin llenar las calles', n > 40 && n < 800, `${(n / 200).toFixed(2)} %`);
const f = valoresDe(ID, T), v = valoresDe('m_toyota_land_cruiser_fj40', V);
check('es 4x4, pesa menos y corre más que el FJ40, y dobla más cerrado', f.trac === '4' && f.kg < v.kg && f.vmax > v.vmax && f.giro < v.giro && f.pend > 80 && fichaDe(ID, T).max > fichaDe('m_toyota_land_cruiser_fj40', V).max, { cj5: f, fj40: v });
const pq = parkedTypes(18), pint = new Set(pq.map((t) => CAR_TYPES[t].paint)); // los 18 estacionados salen siempre del mismo sorteo
check('cabe en un puesto de parqueo, y los estacionados siguen con sus colores', T.L < 5 && pq.length === 18 && pint.size >= 5, `${pint.size} colores`);

// ---------- quien lo maneja ----------
const THREE = await import('three');
const { Vehicle } = await import('../src/actors.js');
const { PEATONES3D, decodePeaton, ponPeaton } = await import('../src/peatones3d.js');
const { palma } = await import('../src/peatonpose.js');
const { posaAbierto, suelaY } = await import('../src/abiertopose.js');
const { horneaChofer } = await import('../src/mototaxi.js');
const { updateAbiertos, poseAbierto } = await import('../src/abierto.js');
const { boardSpec, planBoard, planExit, solvePose, seatScale, puntoVolante } = await import('../src/subir.js');
const { attachSueltas, detachSueltas, detailedShared } = await import('../src/car3d.js');
const { HERO_BODY: B } = await import('../src/herobody-data.js');
const S = boardSpec(T), FEO = (p) => p.some((x) => !Number.isFinite(x));
// el parabrisas: su plano, tomado del vidrio de la lámina dibujada
const g3 = d.parts.glass.pos, pl = new THREE.Plane().setFromCoplanarPoints(...[0, 1, 2].map((i) => new THREE.Vector3().fromArray(g3, d.parts.glass.idx[i] * 3))); if (pl.normal.x < 0) pl.negate();
const gy = caja(g3), _v = new THREE.Vector3(), delVidrio = (p) => pl.distanceToPoint(_v.set(...p)); // negativo: del lado de quien maneja
const BARRA = -0.9; // la barra antivuelco y los respaldos quedan detrás de aquí a la altura de la cabeza
const GENTE = ['hombre-afroecuatoriano', 'hombre-mayor-guayabera', 'hincha-barcelona'];
for (const id of GENTE) {
  const m = decodePeaton(lee(`personajes3d/${id}.json`), PEATONES3D[id].est, id); ponPeaton(id, m);
  const E = posaAbierto(m.d, S), P = horneaChofer(m, E)[0].attributes.position, q = { mano: 0, suela: 0, vidrio: -9, cabeza: -9, piso: 9, atras: 9 };
  for (const l of [-1, 1]) { const p = palma(E, m.d, l), t = puntoVolante(S, l, 0, S.toma.palma); q.mano = Math.max(q.mano, Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2])); }
  for (const [l, j] of [[-1, 10], [1, 13]]) q.suela = Math.max(q.suela, Math.abs(suelaY(E, m.d, j, l) - S.floor));
  for (let i = 0; i < P.count; i++) { const p = [P.getX(i), P.getY(i), P.getZ(i)]; if (FEO(p)) q.mano = NaN; q.cabeza = Math.max(q.cabeza, p[1]); q.piso = Math.min(q.piso, p[1]); if (p[1] > gy[0][1]) { q.vidrio = Math.max(q.vidrio, delVidrio(p)); q.atras = Math.min(q.atras, p[0]); } }
  check(`${id}: palmas en el volante, suelas en el piso, detrás del parabrisas y delante de la barra`, q.mano < 0.03 && q.suela < 0.02 && q.piso > S.floor - 0.03 && q.vidrio < -0.02 && q.atras > BARRA && q.cabeza > 1.7 && q.cabeza < 2.02, q);
}
{ // el tráfico: aparece, no estorba al jugador, se va con el carro vacío
  const world = { blocked: () => false, collide() {}, elev: null }, car = new Vehicle(world, ID, 0, 0, 0), body = car.mesh.userData.body, sh = detailedShared(d);
  car.driver = 'ai'; updateAbiertos([car], 3, 0, null); car.sync(); check('con el cuerpo de cajas, mientras baja su modelo, no se dibuja a nadie adentro', !(body.userData.chofer && body.userData.chofer.visible));
  body.geometry = detailedBody(d, '#f57c14'); attachSueltas(body, sh); updateAbiertos([car], 3, 0, null); car.sync();
  const u = body.userData; check('con su modelo, el chofer va a la vista, con parabrisas transparente y volante', !!u.chofer && u.chofer.visible && u.sueltas.glass.visible && u.sueltas.glass.material.transparent && !!u.volante);
  const n0 = u.chofer.geometry; updateAbiertos([car], 90, 0, null); check('de lejos su chofer es más liviano', u.chofer.geometry !== n0 && u.chofer.geometry.attributes.position.count <= n0.attributes.position.count);
  car.driver = 'player'; car.steerVis = 1; car.sync(); check('contigo al volante se va el chofer y el volante gira a la derecha', !u.chofer.visible && u.volante.rotation.z > 0.5);
  car.driver = null; car.steerVis = 0; car.sync(); check('parqueado, sin nadie', !u.chofer.visible && u.volante.rotation.z === 0);
  const hijos = body.children.length; detachSueltas(body); check('al alejarse se quitan el volante y el vidrio', body.children.length === hijos - 2 && !u.volante);
}
{ // tú: sentado con el volante girado, subiendo y bajando
  const i16 = (x) => { const u = Buffer.from(x, 'base64'); return new Int16Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); };
  const pos = i16(B.pos), N = pos.length / 3, si = Buffer.from(B.si, 'base64'), sw = Buffer.from(B.sw, 'base64'), k = si.length / N, P0 = B.bones.map((q) => [q[2], q[3], q[4]]);
  const dom = Array.from({ length: N }, (_, i) => { let m = 0; for (let q = 1; q < k; q++) if (sw[i * k + q] > sw[i * k + m]) m = q; let h = si[i * k + m]; while (h >= 14) h = B.bones[h][1]; return h; });
  const Q = (o, h) => new THREE.Quaternion(o.q[h * 4], o.q[h * 4 + 1], o.q[h * 4 + 2], o.q[h * 4 + 3]), v3 = new THREE.Vector3();
  const cuerpo = (o, root) => { const G = [], C = [], out = []; for (let h = 0; h < 14; h++) { const p = B.bones[h][1]; if (p < 0) { G[h] = Q(o, h); C[h] = new THREE.Vector3(...P0[0]).add(new THREE.Vector3(...o.h)); } else { G[h] = G[p].clone().multiply(Q(o, h)); C[h] = new THREE.Vector3(...P0[h]).sub(new THREE.Vector3(...P0[p])).applyQuaternion(G[p]).add(C[p]); } } for (let i = 0; i < N; i++) { const h = dom[i]; v3.set(pos[i * 3] / B.pq - P0[h][0], pos[i * 3 + 1] / B.pq - P0[h][1], pos[i * 3 + 2] / B.pq - P0[h][2]).applyQuaternion(G[h]).add(C[h]).multiplyScalar(root.s); out.push([root.x + v3.x, v3.y, root.z + v3.z, h]); } return out; };
  const nuevo = () => ({ q: new Float32Array(56), h: new Float32Array(3) }), s1 = seatScale(S, 0.974);
  for (const giro of [0, 0.9, -0.9]) {
    const o = nuevo(); poseAbierto(T, giro, s1, o); const V3 = cuerpo(o, { x: S.seat.x, z: -S.seat.d, s: s1 }), arriba = V3.filter((q) => q[1] > gy[0][1]);
    const mano = (h) => { const L = V3.filter((q) => q[3] === h).sort((p, q) => q[0] - p[0]).slice(0, 220); return [0, 1, 2].map((a) => L.reduce((m, q) => m + q[a] / L.length, 0)); };
    const e = [[5, -1], [7, 1]].map(([h, l]) => { const m = mano(h), t = puntoVolante(S, l, giro); return Math.hypot(m[0] - t[0], m[1] - t[1], m[2] - t[2]); });
    const q = { manos: e, pies: Math.min(...V3.map((p) => p[1])), vidrio: Math.max(...arriba.map(delVidrio)), atras: Math.min(...arriba.map((p) => p[0])), cabeza: Math.max(...V3.map((p) => p[1])) };
    check(`tú, con el volante a ${giro}: manos en el aro, pies en el piso, sin tocar parabrisas ni barra`, Math.max(...e) < 0.125 && q.pies > S.floor - 0.03 && q.pies < S.floor + 0.05 && q.vidrio < -0.02 && q.atras > BARRA && q.cabeza < 2.02, q);
  }
  const s0 = 0.974;
  for (const [n, plan] of [['subir', planBoard(S, s0)], ['bajar', planExit(S, s0)]]) {
    let salto = 0, piso = 9, feo = false, ant = null;
    for (let i = 0; i <= 60; i++) { const P = plan.pose((i / 60) * plan.T), o = nuevo(); solvePose(P, { x: P.hip.x, z: -P.hip.d, yaw: 0, y: 0, s: s0 }, S.seat.y, () => 0, o); if (FEO([...o.q, ...o.h])) { feo = true; break; } const V3 = cuerpo(o, { x: P.hip.x, z: -P.hip.d, s: s0 }); piso = Math.min(piso, ...V3.map((p) => p[1])); const c = [0, 0, 0]; for (const p of V3) for (let a = 0; a < 3; a++) c[a] += p[a] / V3.length; if (ant) salto = Math.max(salto, Math.hypot(...c.map((x, a) => x - ant[a]))); ant = c; }
    check(`${n}: seguido, sin saltos ni hundirse en la calle`, !feo && salto < 0.09 && piso > -0.06, { salto, piso, dura: plan.T });
  }
}
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
