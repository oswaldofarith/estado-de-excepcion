// Prueba de los carros parqueados de verdad (src/parked.js), en Node con three instalado (GitHub Actions):
// que los puestos se anoten y no se repitan, que cerca sean vehículos que se pueden tomar, que el teléfono tenga
// menos, que un carro tomado deje su puesto vacío y que el puesto vuelva a llenarse al alejarse, que sin decorado
// no haya carro y que las carrocerías de lejos no pesen demasiado.
// node pipeline/smoke-parked.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = await import('three');
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
const { Builder } = await import('../src/geom.js');
const { parkSlot, parkStall, Parked } = await import('../src/parked.js');
const { parkedTypes, parkedBodyGeo } = await import('../src/carmodels.js');

let bad = 0;
const fail = (m) => { console.error('MAL:', m); bad++; };
const ok = (c, m) => { if (!c) fail(m); else console.log('ok:', m); };
const world = { blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null };
const scene = new THREE.Scene();
const traffic = {
  vehicles: [], scene,
  addVehicle(v) { this.vehicles.push(v); scene.add(v.mesh); return v; },
  removeVehicle(v) { scene.remove(v.mesh); const i = this.vehicles.indexOf(v); if (i >= 0) this.vehicles.splice(i, 1); },
};

// un parqueadero de 4 filas por 30 puestos alrededor de (0, 0), anotado por un decorado (Builder)
const b = new Builder();
const slots = [];
for (let r = 0; r < 4; r++) for (let k = 0; k < 30; k++) slots.push(parkStall(b, -40 + k * 2.7, 0, -12 + r * 8, Math.PI / 2 + (r % 2 ? Math.PI : 0)));
ok(new Set(slots).size === 120, 'se anotan 120 puestos distintos');
ok(parkStall(b, -40.4, 0, -12.3, Math.PI / 2) === slots[0], 'el mismo puesto anotado otra vez no se repite');
ok(!b.empty, 'el decorado lleva los topes de concreto');
parkSlot(20000, 0, 0);
ok(parkSlot(20002, 1.2, Math.PI / 2) === null, 'un carro atravesado encima de otro no se anota');
ok(parkSlot(20000, 2.6, 0) !== null, 'el de al lado, sin cruzarse, sí');
const p0 = new Parked(scene, world, traffic, { lowSpec: false, Vehicle });
const player = { pos: { x: 300, z: 300 } };
const step = (n = 1, dt = 0.35) => { for (let i = 0; i < n; i++) p0.update(dt, player); };
step(2);
ok(traffic.vehicles.length === 0, 'antes de armar el decorado no hay carros');
const geo = b.build(); // el lugar se arma
player.pos.x = 120; player.pos.z = 0; step(2);
ok(p0.stats.real === 0 && p0.stats.box + p0.stats.mid > 0, `a 120 m se dibujan sin ser vehículos (cajas ${p0.stats.box}, carrocerías ${p0.stats.mid})`);
player.pos.x = 0; player.pos.z = 0; step(3);
const real = traffic.vehicles.filter((v) => v.parkSlot).length;
ok(real > 0 && real <= p0.R.cap + 30, `junto al parqueadero hay carros de verdad: ${real} (tope ${p0.R.cap} más los de menos de ${p0.R.touch} m)`);
const near = slots.filter((s) => Math.hypot(s.x, s.z) < p0.R.touch);
ok(near.every((s) => s.v && traffic.vehicles.includes(s.v)), `todos los puestos a menos de ${p0.R.touch} m son de verdad (${near.length})`);
ok(traffic.vehicles.every((v) => v.driver === null && CAR_TYPES[v.type] && v.type.startsWith('park_')), 'son carros sin chofer de las combinaciones de parqueo');
for (const v of traffic.vehicles) if (!Number.isFinite(v.pos.x + v.pos.z + v.heading + v.y)) fail('carro con NaN');
// te subes a uno y te lo llevas
const v = near[0].v;
v.driver = 'player';
v.pos.x += 8;
step(2);
ok(near[0].st === 2 && near[0].v === null && !v.parkSlot, 'el carro que te llevas deja su puesto vacío y ya no es del parqueo');
ok(traffic.vehicles.includes(v), 'tu carro sigue en el tráfico');
ok(!traffic.vehicles.some((w) => w !== v && Math.hypot(w.pos.x - near[0].x, w.pos.z - near[0].z) < 1), 'el puesto vacío no se vuelve a llenar mientras estás cerca');
// lo dejas en otro puesto: ese puesto no se dibuja ni se llena encima
v.driver = null;
// te alejas: los de verdad vuelven a ser dibujo
player.pos.x = 1000; player.pos.z = 1000;
v.pos.x = 1000; v.pos.z = 1000; // vas en él
step(3);
ok(traffic.vehicles.filter((w) => w.parkSlot).length === 0, 'lejos no queda ningún carro de verdad del parqueo');
ok(near[0].st === 0, 'lejos, el puesto vacío vuelve a llenarse');
// el teléfono: otro parqueadero igual, lejos, con su propio tráfico
const b2 = new Builder();
for (let r = 0; r < 4; r++) for (let k = 0; k < 30; k++) parkStall(b2, 10000 - 40 + k * 2.7, 0, -12 + r * 8, Math.PI / 2 + (r % 2 ? Math.PI : 0));
b2.build();
const traffic2 = { vehicles: [], addVehicle: traffic.addVehicle, removeVehicle: traffic.removeVehicle };
const p1 = new Parked(scene, world, traffic2, { lowSpec: true, Vehicle });
const pl2 = { pos: { x: 10000, z: 0 } };
for (let i = 0; i < 3; i++) p1.update(0.35, pl2);
const realT = traffic2.vehicles.length;
ok(realT > 0 && realT < real, `en el teléfono hay menos carros de verdad: ${realT} contra ${real}`);
ok(p1.stats.mid <= p1.R.midCap, `en el teléfono, a media distancia no pasan de ${p1.R.midCap}`);
// el lugar se desarma: sin decorado, no hay carros ni dibujo (los que no son de verdad)
player.pos.x = 200; player.pos.z = 0;
for (let i = 0; i < 3; i++) p0.update(0.35, player);
geo.dispose();
for (let i = 0; i < 3; i++) p0.update(0.35, player);
ok(p0.stats.box + p0.stats.mid === 0, 'con el lugar desarmado no se dibuja ningún carro');
player.pos.x = 0; player.pos.z = 0;
for (let i = 0; i < 3; i++) p0.update(0.35, player);
ok(!traffic.vehicles.some((w) => w.parkSlot), 'con el lugar desarmado no aparecen carros de verdad');
// el lugar se vuelve a armar (otro Builder con los mismos puestos): vuelven los carros
const b3 = new Builder();
for (let r = 0; r < 4; r++) for (let k = 0; k < 30; k++) parkStall(b3, -40 + k * 2.7, 0, -12 + r * 8, Math.PI / 2 + (r % 2 ? Math.PI : 0));
b3.build();
for (let i = 0; i < 3; i++) p0.update(0.35, player);
ok(traffic.vehicles.some((w) => w.parkSlot), `con el lugar armado otra vez vuelven los carros de verdad (${JSON.stringify(p0.stats)})`);
// te vas lejos de un salto y el tráfico quita los parqueados antes que el parqueo: no cuentan como tomados
const takenBefore = p0.stats.taken;
for (const w of traffic.vehicles.filter((w) => w.parkSlot)) traffic.removeVehicle(w);
player.pos.x = 3000; player.pos.z = 0;
for (let i = 0; i < 3; i++) p0.update(0.35, player);
ok(p0.stats.taken === takenBefore && p0.reals.size === 0, 'si el tráfico quita los parqueados, el puesto queda libre y no tomado');
// sin dueño (parkSlot directo): siempre está
parkSlot(5000, 5000, 0);
player.pos.x = 5000; player.pos.z = 5003;
for (let i = 0; i < 3; i++) p0.update(0.35, player);
ok(traffic.vehicles.some((w) => w.parkSlot && w.pos.x === 5000), 'un puesto sin decorado (como el de pruebas) sí tiene carro');
// los de vitrina se ven pero no se vuelven vehículos
parkSlot(6000, 6000, 0, { show: true });
player.pos.x = 6000; player.pos.z = 6003;
for (let i = 0; i < 3; i++) p0.update(0.35, player);
ok(!traffic.vehicles.some((w) => w.parkSlot && w.pos.x === 6000) && p0.stats.mid + p0.stats.box === 1, 'el carro de vitrina se dibuja y no se vuelve vehículo');
// los que no son carros de la calle: patrulleros del cuartel, camionetas militares de las cárceles y camiones con cajón
await import('../src/trailer.js');
const bT = new Builder();
const sp = parkSlot(7000, 7000, 0, { owner: bT, type: 'pol' }), sm = parkSlot(7000, 7004, 0, { owner: bT, type: 'mil_poer' });
const sc = parkSlot(7000, 7010, 0, { owner: bT, type: 'camion' });
ok(sp && sm && sc, 'se anotan un patrullero, una camioneta militar y un camión');
ok(parkSlot(7004, 7010, 0, { type: 'camion' }) === null, 'dos camiones encimados no caben');
ok(parkSlot(7006.5, 7010, 0) === null && parkSlot(7008, 7010, 0) !== null, 'un carro pegado a la punta del camión no cabe; un poco más allá sí');
bT.build();
player.pos.x = 7120; player.pos.z = 7005;
for (let i = 0; i < 3; i++) p0.update(0.35, player);
const tpC = p0.typeOf(sc), poolC = p0.models.get(tpC);
ok(tpC.startsWith('camion_p') && poolC && poolC.n === 1, `a 120 m el camión se dibuja con su propia carrocería (${tpC})`);
ok(p0.models.get(p0.typeOf(sp)) && p0.models.get('mil_poer'), 'el patrullero y la camioneta militar también, con sus franjas');
player.pos.x = 7003; player.pos.z = 7006;
for (let i = 0; i < 3; i++) p0.update(0.35, player);
ok(sp.v && sp.v.type.startsWith('pol_') && sp.v.t.livery === 'policia', `el patrullero es de verdad (${sp.v && sp.v.type})`);
ok(sm.v && sm.v.type === 'mil_poer', 'la camioneta militar es de verdad');
ok(sc.v && sc.v.type.startsWith('camion_p') && sc.v.t.cargo, `el camión es de verdad (${sc.v && sc.v.type})`);
{
  const bB = new Builder(), sb = parkSlot(7100, 7000, 0, { owner: bB, type: 'bus' });
  bB.build();
  player.pos.x = 7103; player.pos.z = 7004;
  for (let i = 0; i < 3; i++) p0.update(0.35, player);
  ok(sb && sb.v && sb.v.type === 'bus_urbano' && sb.v.t.L > 12, `el bus del andén es el urbano (${sb && sb.v && sb.v.type})`);
  player.pos.x = 7003; player.pos.z = 7006;
  for (let i = 0; i < 3; i++) p0.update(0.35, player);
}
ok([sp, sm, sc].every((s) => s.v && s.v.driver === null && traffic.vehicles.includes(s.v)), 'los tres están sin chofer en el tráfico');
// los que eran adorno: tráileres del puerto, articulados de la Metrovía, circo, chocones, motos, mixers y volquetas
{
  const KIND = [['rig_box', 'rig_p'], ['rig_box20', 'rig_p'], ['rig_van', 'rig_p'], ['rig_flat', 'rig_p'], ['metro', 'metro'],
    ['circo_semi', 'circo_semi_'], ['circo_casa', 'circo_casa_'], ['chocon', 'chocon_'], ['moto', 'moto_'], ['mixer', 'mixer_'], ['volqueta', 'volqueta_']];
  const bX = new Builder(), got = [];
  KIND.forEach(([type], i) => got.push(parkSlot(9000 + i * 40, 9000, 0, { owner: bX, type })));
  ok(got.every(Boolean), 'se anotan tráileres, articulados, camiones del circo, chocones, motos, mixers y volquetas');
  { const c2 = parkSlot(9000 + 7 * 40, 9001.8, 0, { type: 'chocon' }); ok(c2 && c2 !== got[7], 'dos chocones lado a lado caben'); }
  { const m2 = parkSlot(9000 + 8 * 40, 9001.2, 0, { type: 'moto' }); ok(m2 && m2 !== got[8], 'dos motos a 1,2 m caben'); }
  ok(parkSlot(9000 - 5, 9000, 0) === null, 'un carro sobre el remolque del tráiler no cabe');
  bX.build();
  for (const [type, pre] of KIND) {
    if (type === 'metro') continue; // el articulado de siempre: su modelo se baja (bus3d.js)
    const groupTypes = Object.keys(CAR_TYPES).filter((k) => CAR_TYPES[k].group === type);
    ok(groupTypes.length > 0 && groupTypes.every((k) => k.startsWith(pre)), `${type}: ${groupTypes.length} variantes`);
    for (const k of groupTypes) {
      const [g] = CAR_TYPES[k].parkGeo();
      const tri = (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (!(tri > 0 && tri < 4000)) fail(`${k}: la carrocería de lejos tiene ${tri} triángulos`);
    }
  }
  KIND.forEach(([type, pre], i) => {
    const s = got[i];
    player.pos.x = s.x + 3; player.pos.z = s.z + 4;
    for (let j = 0; j < 3; j++) p0.update(0.35, player);
    const v = s.v;
    ok(v && v.type.startsWith(pre) && v.driver === null && traffic.vehicles.includes(v), `${type} es de verdad (${v && v.type})`);
    if (!v) return;
    if (!Number.isFinite(v.pos.x + v.pos.z + v.y + v.heading)) fail(`${type} con NaN`);
    if (v.t.trailer || v.t.art) {
      v.sync();
      ok(v.mesh.userData.rear && v.rear && Math.hypot(v.rear.x - v.pos.x, v.rear.z - v.pos.z) > 3, `${type}: el remolque va detrás (${v.rear && Math.hypot(v.rear.x - v.pos.x, v.rear.z - v.pos.z).toFixed(1)} m)`);
    }
    if (type === 'moto') {
      const r = v.mesh.userData.rider;
      v.driver = 'ai'; v.sync();
      const on = r ? r.visible : true;
      v.driver = 'player'; v.sync();
      const el = !r || !r.visible; // el jugador va él mismo a la vista (enmoto.js)
      v.driver = null; v.sync();
      ok(on && el && (!r || !r.visible), 'la moto lleva a alguien solo cuando la manejan');
    }
  });
  player.pos.x = 300; player.pos.z = 300;
  for (let j = 0; j < 3; j++) p0.update(0.35, player);
}
{ const [g] = CAR_TYPES[tpC].parkGeo(); console.log(`camión de media distancia: ${(g.index ? g.index.count : g.attributes.position.count) / 3} triángulos`); }
let maxT = 0, sum = 0;
for (const t of parkedTypes(18)) { const g = parkedBodyGeo(t); const tri = (g.index ? g.index.count : g.attributes.position.count) / 3; maxT = Math.max(maxT, tri); sum += tri; }
console.log(`carrocerías de media distancia: hasta ${maxT} triángulos, ${Math.round(sum / 18)} en promedio`);
console.log(`en el teléfono, ${p1.R.midCap} carros a media distancia serían hasta ${Math.round((p1.R.midCap * sum) / 18 / 1000)} mil triángulos`);
if (maxT > 2500) fail('una carrocería de lejos pasa de 2500 triángulos');
ok(!Object.keys(CAR_TYPES).some((k) => k === 'bus' || /^(bus_p|bus_urb\d|metro_p)/.test(k)), 'ya no quedan buses de modelo simple');
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
