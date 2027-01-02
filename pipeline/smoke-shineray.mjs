// Prueba en Node de la Shineray XY150-15 (src/motoxy150.js, src/motocivil.js, pipeline/shineray-xy150): mide lo que debe, sale en
// rojo y en negro, quien la lleva va bien sentado, el faro gira con el manubrio, se maneja como una 150 y es la moto que más se ve
// en el tráfico. Uso: node pipeline/smoke-shineray.mjs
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
const { decode, detailedBody } = await import('../src/car3d.js');
const { CAR_TYPES, Vehicle } = await import('../src/actors.js');
const { DETAILED, randomModelType, parkedTypes } = await import('../src/carmodels.js');
const { decodePeaton, ponPeaton, PEATONES3D } = await import('../src/peatones3d.js');
const MC = await import('../src/motocivil.js'), MP = await import('../src/motopolicia.js'), XY = await import('../src/motoxy150.js');
const { palma } = await import('../src/peatonpose.js');
const { Traffic } = await import('../src/traffic.js');
const nt = (d, k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0);
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
const kb = (id) => ['.json', '.webp', '-m.webp'].reduce((s, f) => s + fs.statSync(pub(`carros3d/${id}${f}`)).size / 1024, 0);

// ---------- el modelo de la moto ----------
const T = CAR_TYPES[XY.ID], O = CAR_TYPES.moto_policia, j = lee(`carros3d/${XY.ID}.json`), d = decode(j);
{
  const [a, b] = caja(d.parts.far.pos), cerca = nt(d, 'body') + nt(d, 'dir') + 2 * nt(d, 'wheel');
  check('la moto mide lo que dice su tipo y pisa la calle', Math.abs(b[0] - a[0] - T.L) < 0.1 && Math.abs(b[2] - a[2] - T.W) < 0.08 && Math.abs(a[1]) < 0.03 && Math.abs(b[1] - T.H) < 0.1, [a, b]);
  check('la moto: liviana', cerca < 21000 && nt(d, 'far') < 3500 && kb(XY.ID) < 1350, `${cerca} triángulos de cerca, ${nt(d, 'far')} de lejos, ${kb(XY.ID).toFixed(0)} KB`);
  check('la moto: sin luces de emergencia', !d.parts.luzR && !d.parts.luzB, Object.keys(d.parts).join());
  check('la moto: el manubrio y las ruedas donde los espera el juego', JSON.stringify(j.dir) === JSON.stringify(XY.DIR) && Math.abs(j.wheel.pos[0][0] - 0.697) < 1e-6 && Math.abs(j.wheel.r - 0.296) < 1e-6, j.dir);
  check('la moto: su propio grupo, sin letrero de policía', T.group === XY.ID && !T.tag && T.max < O.max && T.moto !== O.moto && T.max < CAR_TYPES.moto_civil.max);
}

// ---------- quien la lleva ----------
check('todos los que la llevan son peatones del juego', MC.MOTORIZADOS.every(([id]) => PEATONES3D[id]));
const personas = new Map();
for (const [id, color] of MC.MOTORIZADOS) {
  const m = decodePeaton(lee(`personajes3d/${id}.json`), PEATONES3D[id].est, id);
  ponPeaton(id, m); personas.set(id, m);
  const poses = MC.horneaMotorizado(m, color, XY.SPEC, XY.PUNO), P = XY.PUNO, S = XY.SPEC;
  const err = [false, true].map((det) => { const E = MP.posaPolicia(m.d, det, false, S, P); return Math.max(...[-1, 1].map((l) => { const p = palma(E, m.d, l); return Math.hypot(p[0] - P[0], p[1] - P[1], p[2] - l * P[2]); })); });
  const pisa = (g, l) => { const p = g.attributes.position; let y = 9; for (let i = 0; i < p.count; i++) if (p.getZ(i) * l > 0.12) y = Math.min(y, p.getY(i)); return y; };
  const pies = poses.map((q) => [-1, 1].map((l) => pisa(q.geos[0], l))), piso = Math.max(Math.abs(pies[0][0] - S.estribo.y), Math.abs(pies[0][1] - S.estribo.y), Math.abs(pies[1][0]), Math.abs(pies[1][1] - S.estribo.y));
  check(`${id}: manos en los puños, pies en los estribos y uno al piso cuando para`, Math.max(...err) < 0.03 && piso < 0.06, { err, pies });
  // el casco: cubre todo lo que sobresale de la coronilla y no tapa la cara
  let sale = 0; for (const q of poses) { q.casco.computeBoundingBox(); const top = q.casco.boundingBox.max.y, p = q.geos[0].attributes.position; for (let i = 0; i < p.count; i++) sale = Math.max(sale, p.getY(i) - top); }
  check(`${id}: con casco, y nada le sale por arriba`, poses.every((q) => q.casco && [...q.casco.attributes.position.array, ...q.geos[0].attributes.position.array].every(Number.isFinite)) && sale < 0.002, `${sale.toFixed(3)} m, casco de ${poses[0].casco.index.count / 3} triángulos`);
  check(`${id}: liviano`, poses[0].geos[1].index.count / 3 < 2500 && poses[0].geos[0].index.count / 3 < 9000, poses[0].geos.map((g) => g.index.count / 3).join(' y '));
}

// ---------- su ficha ----------
{
  const { realDe, deFabrica, tieneFicha } = await import('../src/fichas.js'), { MOTORES, motorDe } = await import('../src/motormuestras.js'), F = deFabrica(XY.ID, T), C = deFabrica('moto_civil', CAR_TYPES.moto_civil), r = realDe(XY.ID);
  check('su ficha es la de las tiendas: 13 hp, 10,8 Nm, 115 kg y 85 km/h', tieneFicha(XY.ID, T) && r.d[2] === 85 && r.d[4] === 13 && r.d[5] === 10.8 && r.d[6] === 115 && !!lee('../pipeline/fichas-fuentes.json')[XY.ID], F);
  check('corre un poco menos que la de 200 cc y pesa menos', F.vmax < C.vmax && F.hp < C.hp && F.kg < C.kg, { vmax: [F.vmax, C.vmax] });
  check('suena a un cilindro, con sus vueltas', motorDe(T) === 'mono150' && MOTORES.mono150.de === 'mono' && MOTORES.mono150.max > MOTORES.mono.max);
}

// ---------- andando ----------
const world = { blocked: () => false, collide: () => false, elev: null, heightAt: () => 0, chunks: new Map() };
const nueva = (x) => { const v = new Vehicle(world, XY.ID, x, 0, 0); v.driver = 'ai'; return v; };
const v = nueva(0), body = v.mesh.userData.body, ud = body.userData, pon = (L, x = 0, max = 3) => { MC.updateMotosCiviles(L, x, 0, 40, null, max); for (const q of L) q.sync(); };
check('no es de la policía ni prende luces', !v.police && !v.glowR && !v.lights && v.type === XY.ID);
check('sin el modelo no falla y va alguien', (() => { pon([v]); return !!ud.piloto && ud.piloto.visible; })());
const s = XY.preparaModelo(j, null, null);
pon([v]);
check('de cerca: carrocería, manubrio y dos ruedas', ud.nivel === 0 && ud.dir.visible && !ud.glass && ud.wheels.filter((w) => w.visible).length === 2);
check('parada: una persona con casco y el pie en el piso', ud.piloto.visible && ud.partes.length === 2 && ud.partes[0].geometry === ud.poses[1].geos[0]);
v.vel.x = 6; v.speed = 6; v.sync();
check('andando: los dos pies arriba', ud.partes[0].geometry === ud.poses[v.absSpeed < 0.9 ? 1 : 0].geos[0] && v.absSpeed > 0.9, `${v.absSpeed}`);
pon([v], 100);
check('de lejos: una sola malla, con su conductor', ud.nivel === 1 && !ud.dir.visible && ud.faro.quaternion.w === 1 && ud.piloto.visible && ud.partes[0].geometry === ud.poses[0].geos[1]);
const otras = [3, 6, 9, 12].map(nueva); pon([v, ...otras], 0, 3);
check('no más de tres enteras a la vez', [v, ...otras].filter((q) => q.mesh.userData.body.userData.nivel === 0).length === 3);
{
  const vistos = new Set(); for (let i = 0; i < 80; i++) vistos.add(nueva(500 + i).mesh.userData.body.userData.color);
  check('salen de varios colores', vistos.size === XY.COLORES.length, [...vistos].join(' '));
  const g = XY.COLORES.map((c) => { const q = nueva(900); q.mesh.userData.body.userData.color = c; MC.updateMotosCiviles([q], 900, 0, 40, null, 3); return q.mesh.userData.body.geometry; }), c = g.map((q) => [...q.attributes.color.array.slice(0, 3)]);
  check('cada color tiene su pintura', new Set(c.map(String)).size === 2, c);
}
v.steerVis = 1; pon([v]); v.vel.x = 5; v.sync();
const R = new THREE.Vector3(...XY.PUNO).sub(new THREE.Vector3(...XY.DIR.piv)).applyQuaternion(ud.dir.quaternion).add(ud.dir.position);
check('el manubrio gira poco: las manos no lo sueltan', R.distanceTo(new THREE.Vector3(...XY.PUNO)) < 0.075 && ud.vuelta < -0.02, { corre: R.distanceTo(new THREE.Vector3(...XY.PUNO)) });
{ // el faro encendido se queda delante del faro de la horquilla
  const c = d.parts.head.pos, n = c.length / 3, m = [0, 1, 2].map((k) => { let q = 0; for (let i = k; i < c.length; i += 3) q += c[i]; return q / n; }), enBody = new THREE.Vector3(...m).applyQuaternion(ud.faro.quaternion).add(ud.faro.position), enDir = new THREE.Vector3(m[0] - XY.DIR.piv[0], m[1] - XY.DIR.piv[1], m[2]).applyQuaternion(ud.dir.quaternion).add(ud.dir.position);
  check('el faro gira con el manubrio', enBody.distanceTo(enDir) < 1e-4 && Math.abs(enBody.z - m[2]) > 0.002, { z: enBody.z });
}
v.driver = 'player'; v.sync();
check('si el jugador se la lleva, ya no va nadie más', !ud.piloto.visible);
v.driver = null; v.sync(); check('sola y parada: vacía', !ud.piloto.visible);
{
  const { Damage } = await import('../src/damage.js'), D = new Damage({ add() {}, remove() {} }), q = nueva(0); pon([q]);
  const u = q.mesh.userData.body.userData, x0 = u.dir.position.x;
  for (let i = 0; i < 3; i++) D.dent(q, { x: 1, z: 0.1, nx: -1, nz: 0 }, 1, true);
  q.sync(); check('abollada: el manubrio se corre con la carrocería', u.dentGeo && u.dir.position.x < x0 - 0.005, { dir: u.dir.position.x - x0 });
  q.burnt = true; pon([q]); check('quemada: negra y sin nadie', u.dir.material !== s.piezas.mat && !u.piloto.visible);
}

// ---------- en el tráfico ----------
{
  const { addRoads } = await import('../src/graph.js');
  const R0 = 700, CH = 200, keys = new Set(); for (let x = Math.floor(-R0 / CH); x <= R0 / CH; x++) for (let z = Math.floor(-R0 / CH); z <= R0 / CH; z++) keys.add(x + '_' + z);
  for (const f of fs.readdirSync(pub('data/regions/'))) for (const [k, ch] of Object.entries(lee('data/regions/' + f))) if (keys.has(k)) addRoads(k, ch.roads || []);
  for (const lowSpec of [false, true]) {
    const w = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null }, tr = new Traffic(new THREE.Scene(), w, { cars: 26, peds: 0, park: 0, metroBuses: 0, daynight: { hour: 10 }, lowSpec });
    const tot = {}; let max = 0, n = 0, police = 0;
    for (let k = 0; k < 40; k++) {
      for (const q of [...tr.vehicles]) tr.removeVehicle(q);
      for (let i = 0; i < 120 && tr.vehicles.length < 26; i++) tr.spawnCar(0, 0);
      let m = 0; for (const q of tr.vehicles) { n++; tot[q.type] = (tot[q.type] || 0) + 1; if (q.type === XY.ID || q.type === MC.ID) m++; if (q.police) police++; }
      max = Math.max(max, m);
    }
    const p = (t) => ((tot[t] || 0) / n) * 100;
    check(`tráfico${lowSpec ? ' del teléfono' : ''}: es la moto que más se ve, sin pasarse de motos`, p(XY.ID) > 3 && p(XY.ID) > 1.5 * p(MC.ID) && p(MC.ID) > 0.5 && p(XY.ID) + p(MC.ID) < 15 && max <= tr.motoCerca && !police, { xy150: p(XY.ID), otra: p(MC.ID), max, tope: tr.motoCerca, n });
  }
}
console.log(bad ? `${bad} FALLAS` : 'todo bien');
process.exit(bad ? 1 : 0);
