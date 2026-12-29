// Prueba en Node de la mototaxi (src/mototaxi.js): el modelo se abre, mide lo que dice y pesa poco, con tres ruedas; siempre
// es amarilla (ni sorteo ni pintura que cambiar); el chofer va sentado, con las palmas en el manubrio, las suelas en el
// piso y la cabeza bajo el techo; el jugador igual, también con el manubrio girado, y al subir y bajar no atraviesa el
// techo; y el tráfico la saca solo en las calles de sus sectores, sin pasarse del máximo. Uso: node pipeline/smoke-mototaxi.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), addEventListener() {}, querySelector: () => null, body: { classList: { contains: () => false, add() {}, remove() {}, toggle() {} } }, getElementById: () => null };
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url), f2 = (n) => +n.toFixed(3);

const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { decode } = await import('../src/car3d.js');
const { CAR_TYPES, Vehicle } = await import('../src/actors.js');
const { Traffic } = await import('../src/traffic.js');
const MT = await import('../src/mototaxi.js');
const { PEATONES3D, decodePeaton, ponPeaton } = await import('../src/peatones3d.js');
const { solvePose, planBoard, planExit, seatScale } = await import('../src/subir.js');
const { HERO_BODY } = await import('../src/herobody-data.js');
const { randomModelType, repaintCar } = await import('../src/carmodels.js');

// ---------- el modelo ----------
const j = JSON.parse(fs.readFileSync(pub('carros3d/mototaxi.json'), 'utf8')), d = decode(j), T = CAR_TYPES.mototaxi, S = MT.SPEC;
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.pos.length; i++) { a[i % 3] = Math.min(a[i % 3], p.pos[i]); b[i % 3] = Math.max(b[i % 3], p.pos[i]); } return [a, b]; };
const [a, b] = caja(d.parts.body), tri = (k) => d.parts[k].idx.length / 3;
check('mide lo que dice su tipo', Math.abs(b[2] - a[2] - T.W) < 0.12 && Math.abs(b[1] - T.H) < 0.05 && Math.max(b[0], 1.376) - a[0] < T.L + 0.1, JSON.stringify([a, b].map((q) => q.map(f2))));
const cerca = tri('body') + tri('fork') + tri('bar') + tri('glass') + (d.parts.wheel ? 3 * tri('wheel') : 0);
check('liviana', tri('body') < 13000 && tri('far') < 2400, `cuerpo ${tri('body')}, horquilla ${tri('fork')}, manubrio ${tri('bar')}, vidrios ${tri('glass')}, en total de cerca ${cerca}, de lejos ${tri('far')}`);
check('una rueda adelante y dos atrás', j.wheel.pos[0][2] === 0 && j.wheel.pos[2][2] > 0.4 && j.wheel.pos[3][2] < -0.4 && j.wheel.pos[2][0] < 0);
for (const [f, kb] of [['mototaxi.webp', 420], ['mototaxi-m.webp', 130], ['mototaxi.json', 360]]) check(`${f} está y pesa poco`, fs.statSync(pub('carros3d/' + f)).size / 1024 < kb && fs.statSync(pub('carros3d/' + f)).size > 5000, `${Math.round(fs.statSync(pub('carros3d/' + f)).size / 1024)} KB`);

// ---------- siempre amarilla ----------
check('no tiene modelo que pintar: ni sorteo de colores, ni taller, ni panel', !T.model && T.paint === MT.AMARILLO && /^#d/.test(T.paint));
{
  let sale = 0; for (let i = 0; i < 4000; i++) if (randomModelType(0.3, Math.random, -2813, -72) === 'mototaxi') sale++;
  check('no entra al sorteo de los demás carros', sale === 0);
  const world = { blocked: () => false, collide() {}, elev: null }, v = new Vehicle(world, 'mototaxi', 0, 0, 0), g0 = v.mesh.userData.body.geometry, m0 = v.mesh.userData.body.material;
  let r; try { r = repaintCar(v, '#ff0000'); } catch (e) { r = String(e); }
  check('aunque se pida otra pintura, no cambia', v.mesh.userData.body.geometry === g0 && v.mesh.userData.body.material === m0, String(r));
}

// ---------- con el modelo puesto: ruedas, manubrio, vidrio ----------
MT.preparaModelo(j, new THREE.Texture(), new THREE.Texture());
{
  const world = { blocked: () => false, collide() {}, elev: null }, v = new Vehicle(world, 'mototaxi', 0, 0, 0);
  v.driver = 'ai';
  for (const id of ['hombre-afroecuatoriano', 'hombre-mayor-guayabera', 'hincha-barcelona']) { const m = decodePeaton(JSON.parse(fs.readFileSync(pub('personajes3d/' + id + '.json'), 'utf8')), PEATONES3D[id].est, id); ponPeaton(id, m); }
  const ve = [v]; MT.updateMototaxis(ve, 3, 0, 40, null); v.sync();
  const ud = v.mesh.userData.body.userData;
  check('de cerca: tres ruedas a la vista, horquilla, manubrio, vidrio y chofer', ud.nivel === 0 && ud.wheels.filter((w) => w.visible).length === 3 && ud.fork && ud.bar && ud.glass.visible && ud.glass.material.transparent && ud.chofer && ud.chofer.visible);
  MT.updateMototaxis(ve, 90, 0, 40, null); v.sync();
  check('de lejos: malla liviana y el chofer sigue ahí', ud.nivel === 1 && !ud.fork.visible && ud.chofer.visible && !ud.wheels);
  MT.updateMototaxis(ve, 3, 0, 40, null);
  { const propio = v.apoyo ? 0 : 0.1; // cuando el juego ya apoya a todos los carros en la calle (Vehicle.asienta), la mototaxi no suma nada
    const y = [], mide = () => +(v.mesh.position.y - v.y).toFixed(3); v.sync(); y.push(mide()); v.t.onSync(v); v.t.onSync(v); y.push(mide()); // sobre la calle dibujada, una sola vez
    v.fis = {}; v.mesh.position.y = v.y + 0.1; v.t.onSync(v); y.push(mide()); v.fis = null; v.apoyo = { k: 1, y: 0 }; v.mesh.position.y = v.y; v.t.onSync(v); y.push(mide()); v.apoyo = null;
    check('las ruedas asientan en la calle: ni hundida ni en el aire', y.join() === `${propio},${propio},0.1,0`, y.join()); }
  v.driver = null; v.sync(); check('parada y sin nadie: sin chofer', !ud.chofer.visible);
}

// ---------- el chofer ----------
const { palma } = await import('../src/peatonpose.js');
for (const id of ['hombre-afroecuatoriano', 'hombre-mayor-guayabera', 'hincha-barcelona']) {
  const m = decodePeaton(JSON.parse(fs.readFileSync(pub('personajes3d/' + id + '.json'), 'utf8')), PEATONES3D[id].est, id);
  const E = MT.posaChofer(m.d), g = MT.horneaChofer(m)[0], P = g.attributes.position, q = [Infinity, -Infinity, -Infinity, Infinity, -Infinity];
  let err = 0;
  for (const s of [-1, 1]) { const p = palma(E, m.d, s); err = Math.max(err, Math.hypot(p[0] - S.agarre.x, p[1] - S.agarre.y, p[2] - s * S.agarre.d)); }
  let asiento = 9, x0 = 9, ancho = 0;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (!Number.isFinite(x + y + z)) q[4] = NaN;
    q[0] = Math.min(q[0], y); q[1] = Math.max(q[1], y); q[2] = Math.max(q[2], x); x0 = Math.min(x0, x); ancho = Math.max(ancho, Math.abs(z));
    if (x < 0.25 && Math.abs(z) < 0.2) asiento = Math.min(asiento, y);
  }
  check(`${id}: palmas en el manubrio, suelas en el piso, cabeza bajo el techo`, err < 0.035 && q[0] > 0.28 && q[0] < 0.36 && q[1] < 1.62 && x0 > -0.12 && ancho < 0.6 && !Number.isNaN(q[4]), JSON.stringify({ palma: f2(err), piso: f2(q[0]), cabeza: f2(q[1]), asiento: f2(asiento), espalda: f2(x0), adelante: f2(q[2]), ancho: f2(ancho) }));
}

// ---------- el jugador: sentado, subiendo y bajando ----------
{
  const B = HERO_BODY, i16 = (s) => { const u = Buffer.from(s, 'base64'); return new Int16Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); };
  const pos = i16(B.pos), n = pos.length / 3, si = Buffer.from(B.si, 'base64'), sw = Buffer.from(B.sw, 'base64'), k = si.length / n, P0 = B.bones.map((q) => [q[2], q[3], q[4]]);
  const dom = Array.from({ length: n }, (_, i) => { let m = 0; for (let q = 1; q < k; q++) if (sw[i * k + q] > sw[i * k + m]) m = q; let h = si[i * k + m]; while (h >= 14) h = B.bones[h][1]; return h; });
  const Q = (o, h) => new THREE.Quaternion(o.q[h * 4], o.q[h * 4 + 1], o.q[h * 4 + 2], o.q[h * 4 + 3]), v = new THREE.Vector3();
  const cuerpo = (o, root) => {
    const G = [], C = [], out = [];
    for (let h = 0; h < 14; h++) { const p = B.bones[h][1]; if (p < 0) { G[h] = Q(o, h); C[h] = new THREE.Vector3(...P0[0]).add(new THREE.Vector3(...o.h)); } else { G[h] = G[p].clone().multiply(Q(o, h)); C[h] = new THREE.Vector3(...P0[h]).sub(new THREE.Vector3(...P0[p])).applyQuaternion(G[p]).add(C[p]); } }
    for (let i = 0; i < n; i++) { const h = dom[i]; v.set(pos[i * 3] / B.pq - P0[h][0], pos[i * 3 + 1] / B.pq - P0[h][1], pos[i * 3 + 2] / B.pq - P0[h][2]).applyQuaternion(G[h]).add(C[h]).multiplyScalar(root.s); out.push([root.x + v.x, v.y, root.z + v.z, h]); }
    return out;
  };
  for (const giro of [0, 0.5, -0.5]) {
    const s = seatScale(S, 1), o = MT.poseManejo(giro, s, { q: new Float32Array(56), h: new Float32Array(3) }), V = cuerpo(o, { x: S.seat.x, z: 0, s });
    const top = Math.max(...V.map((q) => q[1])), pies = Math.min(...V.map((q) => q[1])), atras = Math.min(...V.map((q) => q[0]));
    // la palma: el centro de la mano (los puntos del antebrazo más lejos del codo)
    const mano = (h, z) => { const L = V.filter((q) => q[3] === h).sort((p, q) => q[0] - p[0]).slice(0, 220); return L.reduce((m, q) => [m[0] + q[0] / L.length, m[1] + q[1] / L.length, m[2] + q[2] / L.length], [0, 0, 0]); };
    const g = (lado) => new THREE.Vector3(S.agarre.x, S.agarre.y, lado * S.agarre.d).sub(new THREE.Vector3(0.66, 0.6, 0)).applyAxisAngle(new THREE.Vector3(-0.2796, 0.9601, 0), giro).add(new THREE.Vector3(0.66, 0.6, 0));
    const e = [[5, -1], [7, 1]].map(([h, l]) => { const m = mano(h), t = g(l); return Math.hypot(m[0] - t.x, m[1] - t.y, m[2] - t.z); });
    check(`jugador sentado, manubrio a ${giro}`, top < 1.62 && pies > 0.28 && atras > -0.1 && Math.max(...e) < 0.125, JSON.stringify({ cabeza: f2(top), pies: f2(pies), espalda: f2(atras), manos: e.map(f2) }));
  }
  const s0 = 0.974;
  for (const [nombre, plan] of [['subir', planBoard(S, s0)], ['bajar', planExit(S, s0)]]) {
    let techo = 0;
    for (let t = 0; t <= plan.T; t += plan.T / 40) {
      const P = plan.pose(t), f = nombre === 'subir' ? Math.min(1, Math.max(0, (t - plan.T * 0.28) * 1.25 / (s0 - plan.s1))) : 1 - Math.min(1, Math.max(0, (t - plan.T * 0.3) * 1.25 / (s0 - plan.s1)));
      const root = { x: P.hip.x, z: -P.hip.d, yaw: 0, y: 0, s: s0 + (plan.s1 - s0) * f }, o = solvePose(P, root, S.seat.y, () => 0, { q: new Float32Array(56), h: new Float32Array(3) });
      for (const q of cuerpo(o, root)) if (Math.abs(q[2]) < 0.66 && q[0] > -1.3 && q[0] < 0.6) techo = Math.max(techo, q[1]);
    }
    check(`al ${nombre} no atraviesa el techo`, techo < 1.64, `lo más alto bajo el techo: ${f2(techo)} m`);
  }
}

// ---------- en las calles: en sus sectores sí, y en los demás barrios y en las avenidas no ----------
{
  const { addRoads } = await import('../src/graph.js');
  const { Sectors } = await import('../src/sectors.js');
  const sectors = new Sectors(JSON.parse(fs.readFileSync(pub('data/sectors.json'), 'utf8')));
  const { SECTORES_MOTOTAXI, sectorDeMototaxi } = await import('../src/mototaxi.js');
  // los sectores de Oswaldo (con su clave en mototaxi.js) y barrios donde no debe salir ninguna
  const sitios = [['El Guasmo', -1357, 6807, 'guasmo'], ['Pascuales', -5588, -12671, 'pascuales'], ['Durán', 4973, -1207, 'duran'], ['Flor de Bastión', -9090, -9386, 'bastion'],
    ['Socio Vivienda', -9700, -6860, 'socio'], ['Jaime Toral', -10185, -9036, 'toral'], ['Monte Sinaí', -14650, -7209, 'sinai'], ['Prosperina', -6626, -6095, 'prosperina'],
    ['La Florida', -6001, -7476, 'florida'], ['Pancho Jácome', -6674, -6950, 'jacome'], ['Mapasingue', -4182, -3750, 'mapasingue'], ['Suburbio', -2813, -72, 'suburbio'], ['Suburbio (Batallón)', -5700, 3700, 'suburbio'],
    ['Isla Trinitaria', -4440, 5164, 'trinitaria'], ['Bastión Popular', -4730, -10600, 'popular'], ['El Fortín', -7718, -8569, 'fortin'], ['San Francisco', -7750, -15800, 'sanfrancisco'],
    ['Juan Montalvo', -4941, -7411, 'montalvo'], ['Mucho Lote', -4321, -11392, 'mucholote'], ['Los Ranchos', -5509, -10700, 'ranchos'], ['Paraíso de la Flor', -7695, -9638, 'paraiso'],
    ['San Nicolás', -4400, -13620, 'nicolas'], ['Quinto Guayas Oeste', -5250, -8790, 'quinto'], ['Monte Bello', -6438, -8127, 'aledanas'], ['Valerio Estacio', -9011, -8299, 'aledanas'],
    ['Nueva Prosperina', -9163, -7646, 'aledanas'], ['Sergio Toral', -11362, -9137, 'aledanas'], ['31 de Octubre', -10547, -8239, 'aledanas'], ['Reynaldo Quiñónez', -10650, -7126, 'aledanas'],
    ['Los Vergeles', -2300, -11300, null], ['Villa España', -4075, -12228, null], ['La Alborada', -2600, -6200, null], ['Urdesa Central', -1865, -2130, null], ['Samborondón', 2600, -5200, null]];
  check('cada sector tiene su sitio de prueba', SECTORES_MOTOTAXI.every((q) => sitios.some((t) => t[3] === q.id)), SECTORES_MOTOTAXI.map((q) => q.nombre).join(', '));
  const R = 600, CH = 200, keys = new Set();
  for (const [, cx, cz] of sitios) for (let x = Math.floor((cx - R) / CH); x <= (cx + R) / CH; x++) for (let z = Math.floor((cz - R) / CH); z <= (cz + R) / CH; z++) keys.add(x + '_' + z);
  for (const f of fs.readdirSync(pub('data/regions/'))) for (const [k, ch] of Object.entries(JSON.parse(fs.readFileSync(pub('data/regions/' + f), 'utf8')))) if (keys.has(k)) addRoads(k, ch.roads || []);
  for (const [n, cx, cz, si] of sitios) {
    const world = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null, sectors };
    const tr = new Traffic(new THREE.Scene(), world, { cars: 26, peds: 0, park: 0, metroBuses: 0, daynight: { hour: 10 } }), player = { pos: { x: cx, z: cz }, vehicle: null };
    check(`${n}: es ${si ? 'uno de los sectores' : 'un barrio sin mototaxis'}`, sectorDeMototaxi(sectors, cx, cz) === si, `${sectorDeMototaxi(sectors, cx, cz)}`);
    const vistas = new Set(); let fuera = 0, max = 0, total = new Set(), d = 0, nn = 0, avenida = 0, quieto = 0, ult = new Map();
    for (let k = 0; k < 30 * 150; k++) {
      player.pos.x = cx + Math.cos(k / 1500) * 90; player.pos.z = cz + Math.sin(k / 1500) * 90;
      tr.update(1 / 30, player);
      let c = 0;
      for (const v of tr.vehicles) {
        if (v.driver === 'ai') total.add(v);
        if (v.type !== 'mototaxi') continue;
        c++; vistas.add(v); nn++;
        const u = ult.get(v); if (u) d += Math.hypot(v.pos.x - u[0], v.pos.z - u[1]); ult.set(v, [v.pos.x, v.pos.z]);
        if (v.absSpeed < 0.3) quieto++;
        if (v.ai && v.ai.edge.major) avenida++;
        if (v.ai && !tr.popular(v.ai.edge)) fuera++;
      }
      max = Math.max(max, c);
    }
    const dato = JSON.stringify({ sector: sectors.at(cx, cz), mototaxis: vistas.size, de: total.size, alaVez: max, vel: f2(d / (nn / 30 || 1)), quieta: f2(quieto / (nn || 1)), enAvenida: f2(avenida / (nn || 1)), fuera: f2(fuera / (nn || 1)) });
    if (si) check(`${n}: pasan mototaxis, sin pasarse del cupo ni salirse`, vistas.size > 3 && max <= MT.cupoMototaxis(26, 1e9) && d / (nn / 30) > 1.5 && avenida === 0 && fuera / nn < 0.02, dato);
    else check(`${n}: no aparece ninguna`, vistas.size === 0, dato);
  }
}
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
