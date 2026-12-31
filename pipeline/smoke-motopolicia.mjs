// Prueba en Node de la moto de la Policía (src/motopolicia.js, pipeline/moto-policia): el modelo mide y pesa lo que debe, el
// policía y el protagonista van bien sentados, el manubrio gira con sus manos, las luces destellan y sale a patrullar.
// Uso: node pipeline/smoke-motopolicia.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url), lee = (f) => JSON.parse(fs.readFileSync(pub(f), 'utf8'));
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { decode } = await import('../src/car3d.js');
const { CAR_TYPES, Vehicle } = await import('../src/actors.js');
await import('../src/carmodels.js');
const { ponUmo, cargaUmo } = await import('../src/umo3d.js');
const { ID, SPEC, PUNO, DIR, posaPolicia, horneaPolicia, preparaModelo, updateMotosPolicia } = await import('../src/motopolicia.js');
const { palma } = await import('../src/peatonpose.js');
const { PatrolCar } = await import('../src/police.js');
const { specDe } = await import('../src/rapierfisica.js'), { fichaDe } = await import('../src/fichas.js');
const { quieto, poseEnMoto, sigueManubrio, sientaEnMoto, specDeMoto } = await import('../src/enmoto.js');
const T = CAR_TYPES[ID], j = lee(`carros3d/${ID}.json`), d = decode(j), nt = (k) => d.parts[k].idx.length / 3;
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };

// ---------- el modelo ----------
const [a, b] = caja(d.parts.far.pos), cerca = nt('body') + nt('dir') + 2 * nt('wheel');
check('mide lo que dice su tipo y pisa la calle', Math.abs(b[0] - a[0] - T.L) < 0.1 && Math.abs(b[2] - a[2] - T.W) < 0.08 && Math.abs(a[1]) < 0.03 && Math.abs(b[1] - T.H) < 0.1, [a, b]);
check('liviana', cerca < 20000 && nt('far') < 3000, `${cerca} triángulos de cerca, ${nt('far')} de lejos`);
const kb = ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${ID}${f}`)).size / 1024, 0);
check('pesa poco', kb < 1100, `${kb.toFixed(0)} KB`);
check('la luz roja a la derecha y la azul a la izquierda', caja(d.parts.luzR.pos)[0][2] > 0.2 && caja(d.parts.luzB.pos)[1][2] < -0.2);
check('el eje de la dirección es el del modelo', JSON.stringify(j.dir) === JSON.stringify(DIR), j.dir);

// ---------- el policía ----------
ponUmo(lee('personajes3d/umo.json'));
const umo = cargaUmo(), S = SPEC;
for (const det of [false, true]) {
  const E = posaPolicia(umo.d, det), n = det ? 'detenido' : 'andando';
  for (const [l, z] of [[-1, -PUNO[2]], [1, PUNO[2]]]) { const p = palma(E, umo.d, l); check(`${n}: la mano ${l < 0 ? 'izquierda' : 'derecha'} en su puño`, Math.hypot(p[0] - PUNO[0], p[1] - PUNO[1], p[2] - z) < 0.02, [...p]); }
}
const H = horneaPolicia(umo), pisa = (g, lado) => { const p = g.attributes.position; let y = 9; for (let i = 0; i < p.count; i++) if (p.getZ(i) * lado > 0.12) y = Math.min(y, p.getY(i)); return y; };
check('andando, los dos pies en los estribos', [-1, 1].every((l) => Math.abs(pisa(H[0].cuerpo[0], l) - S.estribo.y) < 0.03), [-1, 1].map((l) => pisa(H[0].cuerpo[0], l)));
check('detenido, el izquierdo en el piso y el derecho en su estribo', Math.abs(pisa(H[1].cuerpo[0], -1)) < 0.04 && Math.abs(pisa(H[1].cuerpo[0], 1) - S.estribo.y) < 0.03, [-1, 1].map((l) => pisa(H[1].cuerpo[0], l)));
check('sin escudo ni tolete, liviano', H[0].piezas[0].index.count / 3 < 800 && H[0].cuerpo[1].index.count / 3 < 2000 && H.every((h) => [...h.cuerpo, ...h.piezas, h.visor].every((g) => [...g.attributes.position.array].every(Number.isFinite))));

// ---------- la pareja ----------
{
  const t0 = performance.now(), HP = horneaPolicia(umo, true), ms = performance.now() - t0, E = posaPolicia(umo.d, false, true), p = [-1, 1].map((l) => palma(E, umo.d, l));
  const n = (g) => g.index.count / 3, dos = (a, b) => a.cuerpo.every((g, i) => n(g) === 2 * n(b.cuerpo[i])) && a.piezas.every((g, i) => n(g) === 2 * n(b.piezas[i])) && n(a.visor) === 2 * n(b.visor);
  check('van dos en las mismas tres mallas', HP.every((h, i) => dos(h, H[i])) && HP.every((h) => [...h.cuerpo, ...h.piezas, h.visor].every((g) => [...g.attributes.position.array].every(Number.isFinite) && Math.max(...g.index.array) < g.attributes.position.count)), `${ms.toFixed(0)} ms`);
  const V = HP[1].cuerpo[0].attributes.position, m = V.count / 2, A = { x: [9, -9], y: [9, -9] }; let pies = [9, 9];
  for (let i = m; i < m * 2; i++) { const x = V.getX(i), y = V.getY(i), z = V.getZ(i); A.x = [Math.min(A.x[0], x), Math.max(A.x[1], x)]; A.y = [Math.min(A.y[0], y), Math.max(A.y[1], y)]; if (Math.abs(z) > 0.12) pies[z < 0 ? 0 : 1] = Math.min(pies[z < 0 ? 0 : 1], y); }
  check('el de atrás: pies en sus estribos, aun detenida, y manos en los costados del que maneja', pies.every((y) => Math.abs(y - 0.53) < 0.03) && p.every((q) => Math.abs(q[0] + 0.4) < 0.02 && Math.abs(q[1] - 1.17) < 0.02), { pies, p });
  check('el de atrás no se sale de la moto', A.x[0] > -1.09 && A.y[1] < 2.1, A);
}
// ---------- los barrios peligrosos ----------
{
  const { Sectors } = await import('../src/sectors.js'), { zonaPeligrosa, NOMBRES_ZONAS } = await import('../src/zonaspeligrosas.js'), { sectorDeMototaxi } = await import('../src/mototaxi.js'), Q = new Sectors(lee('data/sectors.json'));
  const si = { 'Paraíso de la Flor': [-7675, -9587], 'Flor de Bastión': [-9845, -10305], 'Socio Vivienda': [-9622, -6159], 'Monte Sinaí': [-12754, -8509], 'Bastión Popular': [-5000, -10500], 'Los Vergeles y Las Orquídeas': [-2200, -11200], 'San Francisco': [-7700, -15900],
    Pascuales: [-5300, -13200], 'Isla Trinitaria': [-4600, 5200], 'Las Malvinas': [-2623, 4826], 'El Guasmo': [-2200, 8200], 'La Floresta': [-300, 6900], Suburbio: [-6000, 3300], 'Nueva Prosperina': [-9100, -7900] };
  for (const [n, [x, z]] of Object.entries(si)) check(`zona peligrosa: ${n}`, zonaPeligrosa(Q, x, z) === n, zonaPeligrosa(Q, x, z) || 'ninguna');
  check('están todas las de la lista', NOMBRES_ZONAS.every((n) => si[n]) && NOMBRES_ZONAS.length === Object.keys(si).length, NOMBRES_ZONAS);
  for (const [n, x, z] of [['el centro', 300, 300], ['Urdesa', -1850, -2130], ['Las Peñas', 900, -900], ['Samborondón', 2500, -5000], ['Vía a la Costa', -18280, -200], ['Durán', 5500, -2600], ['Los Ceibos', -6000, -2500]]) check(`${n} no`, zonaPeligrosa(Q, x, z) === null, zonaPeligrosa(Q, x, z) || '');
  check('las mototaxis siguen en sus sectores', sectorDeMototaxi(Q, -9845, -10305) === 'bastion' && sectorDeMototaxi(Q, 300, 300) === null);
}
// ---------- la patrulla, con el cuerpo sencillo y con el modelo ----------
const world = { blocked: () => false, collide: () => false, elev: null, heightAt: () => 0 };
const v = new PatrolCar(world, 0, 0, 0, 'moto'), body = v.mesh.userData.body, ud = body.userData;
check('es de la policía', v.type === ID && v.t === T && v.driver === 'police' && v.police);
v.lights = true;
const dest = () => [0.05, 0.22].map((t) => { v.flash(t); return [v.glowR.visible, v.glowB.visible]; });
check('destella roja y azul por turnos', dest().every(([q, w]) => q !== w) && dest()[0][0] !== dest()[1][0]);
check('sin el modelo no falla', (() => { updateMotosPolicia([v], 0, 0, 40, null, 2); v.sync(); return !!ud.piloto && ud.piloto.visible; })());
const s = preparaModelo(j, null, null);
updateMotosPolicia([v], 0, 0, 40, null, 2); v.sync();
check('de cerca: carrocería, manubrio, dos ruedas y vidrio', body.geometry === s.geo[0] && ud.dir.visible && ud.glass.visible && ud.wheels.filter((w) => w.visible).length === 2);
check('las luces pasan a ser las suyas y siguen destellando', v.red.geometry === s.luz.r && dest().every(([q, w]) => q !== w) && (v.lights = false, v.flash(0), !v.glowR.visible && v.red.material.visible === false));
updateMotosPolicia([v], 100, 0, 40, null, 2); v.sync();
check('de lejos: una sola malla', body.geometry === s.geo[1] && !ud.dir.visible && !ud.glass.visible && !(ud.wheels || []).some((w) => w.visible && w.parent));
updateMotosPolicia([v], 0, 0, 40, null, 2);
const otra = [0, 1, 2].map((i) => new PatrolCar(world, 3 + i * 3, 5, 0, 'moto'));
updateMotosPolicia([v, ...otra], 0, 0, 40, null, 2);
check('no más de dos enteras a la vez', [v, ...otra].filter((q) => q.mesh.userData.body.userData.nivel === 0).length === 2);

// el manubrio
v.steerVis = 1; v.vel.x = 5; v.sync();
const R = new THREE.Vector3(...PUNO).sub(new THREE.Vector3(...DIR.piv)).applyQuaternion(ud.dir.quaternion).add(ud.dir.position);
check('con el policía gira poco: sus manos no lo sueltan', R.distanceTo(new THREE.Vector3(...PUNO)) < 0.075 && ud.vuelta < -0.05, { corre: R.distanceTo(new THREE.Vector3(...PUNO)), vuelta: ud.vuelta });
const w0 = ud.wheels[0], eje = new THREE.Vector3(0, 0, 1).applyQuaternion(w0.quaternion), ejeD = new THREE.Vector3(0, 0, 1).applyQuaternion(ud.dir.quaternion);
check('la rueda de adelante gira con la horquilla', eje.distanceTo(ejeD) < 1e-6 && new THREE.Vector3(1, 0, 0).applyQuaternion(ud.dir.quaternion).z > 0.05, eje.toArray()); // el volante a la derecha: la punta va hacia +z

// ---------- el protagonista ----------
{
  v.driver = 'player'; v.steerVis = 1; v.vel.x = 0.5; v.sync();
  check('al llevársela, el policía ya no está y las luces se apagan', !ud.piloto.visible && !v.lights);
  const e = quieto(); for (let i = 0; i < 90; i++) sigueManubrio(e, ud, 1 / 60);
  check('sus manos giran con el manubrio', Math.abs(e.vuelta - ud.vuelta) < 1e-6 && Math.abs(e.vuelta) > 0.2, { vuelta: e.vuelta });
  const o = { q: new Float32Array(56), h: new Float32Array(3) }; poseEnMoto(e, 1, o, specDeMoto(T));
  check('su pose es válida', [...o.q, ...o.h].every(Number.isFinite));
}
// su cuerpo sentado en esta moto: manos en los puños, pies en los estribos y en el piso (como en smoke-moto.mjs)
{
  const { HERO_BODY: B } = await import('../src/herobody-data.js'), { seatScale } = await import('../src/subir.js');
  const i16 = (t) => { const u = Buffer.from(t, 'base64'); return new Int16Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); };
  const pos = i16(B.pos), n = pos.length / 3, si = Buffer.from(B.si, 'base64'), sw = Buffer.from(B.sw, 'base64'), k = si.length / n, P0 = B.bones.map((q) => [q[2], q[3], q[4]]), nom = B.bones.map((q) => q[0]);
  const dom = Array.from({ length: n }, (_, i) => { let m = 0; for (let q = 1; q < k; q++) if (sw[i * k + q] > sw[i * k + m]) m = q; let h = si[i * k + m]; while (h >= 14) h = B.bones[h][1]; return h; });
  const cuerpo = (o, s) => {
    const G = [], C = [], u = new THREE.Vector3(), Q = (h) => new THREE.Quaternion(...o.q.slice(h * 4, h * 4 + 4)), V3 = (q) => new THREE.Vector3(...q);
    for (let h = 0; h < 14; h++) { const p = B.bones[h][1]; if (p < 0) { G[h] = Q(h); C[h] = V3(P0[0]).add(V3(o.h)); } else { G[h] = G[p].clone().multiply(Q(h)); C[h] = V3(P0[h]).sub(V3(P0[p])).applyQuaternion(G[p]).add(C[p]); } }
    return dom.map((h, i) => { u.set(pos[i * 3] / B.pq - P0[h][0], pos[i * 3 + 1] / B.pq - P0[h][1], pos[i * 3 + 2] / B.pq - P0[h][2]).applyQuaternion(G[h]).add(C[h]).multiplyScalar(s); return [S.seat.x + u.x, u.y, u.z, h]; });
  };
  const de = (V, h) => V.filter((q) => q[3] === nom.indexOf(h)), media = (l) => [0, 1, 2].map((i) => l.reduce((m, q) => m + q[i] / l.length, 0));
  const mano = (V, h) => media(de(V, h).sort((p, q) => q[0] - p[0]).slice(0, 220));
  for (const [c, e] of Object.entries({ detenido: {}, andando: { pie: 0 }, 'a fondo': { pie: 0, vel: 1 }, 'curva a la derecha': { pie: 0, lat: 0.6, vel: 0.4 }, 'curva a la izquierda': { pie: 0, lat: -0.6, vel: 0.4 }, 'manubrio girado': { vuelta: -0.35 } })) for (const s of [1, 0.93]) {
    const V = cuerpo(poseEnMoto({ ...quieto(), ...e }, s, { q: new Float32Array(56), h: new Float32Array(3) }, S), s);
    if (process.env.VOLCAR && s === 1) fs.writeFileSync(`${process.env.VOLCAR}/${c.replaceAll(' ', '-')}.json`, JSON.stringify({ V, idx: B.idx }));
    const g = (z) => new THREE.Vector3(PUNO[0], PUNO[1], z).sub(new THREE.Vector3(...DIR.piv)).applyAxisAngle(new THREE.Vector3(...DIR.eje), e.vuelta || 0).add(new THREE.Vector3(...DIR.piv)).toArray();
    const m = [['foreL', -PUNO[2]], ['foreR', PUNO[2]]].map(([h, z]) => { const p = mano(V, h), q = g(z); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); });
    const y = ['footL', 'footR'].map((h) => Math.min(...de(V, h).map((q) => q[1])));
    check(`${c}, tamaño ${s}: manos en el manubrio y pies en su sitio`, Math.max(...m) < 0.13 && Math.abs(y[1] - S.estribo.y) < 0.05 && Math.abs(y[0] - (e.pie === 0 ? S.estribo.y : 0)) < 0.05, { m, y, puntas: ['footL', 'footR'].map((h) => Math.max(...de(V, h).map((q) => q[0]))), nalga: Math.min(...de(V, 'pelvis').concat(de(V, 'hips')).map((q) => q[1])) });
  }
}
// ---------- la patrulla con dos ----------
{
  const q = new PatrolCar(world, 80, 0, 0, 'moto'); q.par = true;
  const n = () => { updateMotosPolicia([q], 80, 0, 40, null, 2); q.sync(); return q.mesh.userData.body.userData.partes.map((m) => m.geometry.index.count / 3); };
  const a = n(); updateMotosPolicia([q], 300, 0, 40, null, 2); q.sync(); const l = q.mesh.userData.body.userData.partes[0].geometry.index.count / 3;
  check('la pareja: dos policías de cerca y de lejos', a[0] === 2 * H[0].cuerpo[0].index.count / 3 && l === 2 * H[0].cuerpo[1].index.count / 3, { a, l });
  q.driver = 'player'; q.sync(); check('si el jugador se la lleva no queda ninguno', !q.mesh.userData.body.userData.piloto.visible);
}
// ---------- choque, quemada y arreglada ----------
{
  const { Damage } = await import('../src/damage.js'), D = new Damage({ add() {}, remove() {} }), q = new PatrolCar(world, 40, 0, 0, 'moto');
  updateMotosPolicia([q], 40, 0, 40, null, 2); q.sync();
  const u = q.mesh.userData.body.userData, x0 = u.dir.position.x;
  for (let i = 0; i < 3; i++) D.dent(q, { x: 41, z: 0.1, nx: -1, nz: 0 }, 1, true);
  q.sync();
  check('abollada: el manubrio y el vidrio se corren con la carrocería', u.dentGeo && u.dir.position.x < x0 - 0.005 && u.glass.position.x < -0.005, { dir: u.dir.position.x - x0 });
  q.burnt = true; q.sync(); updateMotosPolicia([q], 40, 0, 40, null, 2);
  check('quemada: negra y sin policía', u.dir.material !== s.piezas.mat && !u.piloto.visible && !u.glass.visible);
}
// ---------- la física ----------
{
  const c = specDe(T, { yawK: 10, brakeK: 1, lat: 10 }, j.wheel.pos.map((p) => [p[0], p[2]]), fichaDe('moto_policia', T));
  check('Rapier la recibe con ancho entre ruedas', JSON.stringify(c).indexOf('null') < 0, Object.keys(c).join());
}
check('ni más rápida que un patrullero ni más lenta que una moto', T.max <= 35 && T.max > 31, `${T.max} m/s`);
console.log(bad ? `${bad} FALLAS` : 'todo bien');
process.exit(bad ? 1 : 0);
