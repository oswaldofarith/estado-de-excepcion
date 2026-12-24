// Prueba rápida del historial de misiones y de repetir una completada (historial.js, missions.js) en Node, sin navegador:
// las partidas guardadas de antes se reconocen; la lista separa completadas y no completadas sin adelantar la historia;
// cada misión se repite de principio a fin sin tocar el avance ni la plata; fallar o dejar la repetición tampoco lo toca;
// y no se puede empezar con otra misión, un turno o la Policía encima.
//   node pipeline/smoke-historial.mjs
import fs from 'node:fs';
const el = () => ({ classList: { add() {}, remove() {}, toggle() {}, contains: () => true }, style: {}, dataset: {}, querySelector: () => null, addEventListener() {}, appendChild() {} });
// un lienzo de mentira para las texturas
const ctx2d = new Proxy(() => ctx2d, { get: (_, k) => (k === 'data' ? new Uint8ClampedArray(4 << 18) : k === Symbol.toPrimitive ? () => 0 : ctx2d), set: () => true, apply: () => ctx2d });
globalThis.document = { getElementById: () => null, body: { ...el(), classList: { ...el().classList, contains: () => false } }, createElement: () => ({ ...el(), getContext: () => ctx2d }) };
globalThis.addEventListener = () => {};
globalThis.location = { search: '' };
globalThis.innerWidth = 1440; globalThis.innerHeight = 900;
globalThis.Image = class {};
const { MISSIONS, ENCARGOS } = await import('../src/story.js');
const { Missions } = await import('../src/missions.js');
const { listaMisiones } = await import('../src/historial.js');
const ALL = [...MISSIONS, ...ENCARGOS];

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const spots = JSON.parse(fs.readFileSync('public/data/jobspots.json', 'utf8'));
const posts = JSON.parse(fs.readFileSync('public/data/police.json', 'utf8')).posts;

// un juego de mentira: el traslado y las escenas terminan al instante, y las peleas y la persecución se dan por ganadas
function juego(save) {
  const j = { toasts: [], saves: 0, escenas: [], viajes: [], plata: 100 };
  const mis = new Missions({
    scene: { add() {}, remove() {} }, world: { blocked: () => false }, traffic: { vehicles: [], peds: [], crowd: null, removeVehicle() {} },
    police: { posts, level: 0 }, jobs: { data: spots, shift: null }, wallet: { get money() { return j.plata; }, add: (n) => { j.plata += n; } },
    hud: { toast: (t) => j.toasts.push(t), flash() {}, setDest(d) { this.dest = d; }, dest: null }, camera: null,
  });
  mis.marks = { kind: null, show(k, x) { this.kind = k; this.x = x; }, hide() { this.kind = null; }, track() {}, untrack() {}, update() {} };
  mis.syncPeople = () => {}; mis.paintPanel = () => {};
  mis.talk.open = (lines, o) => { j.escenas.push(o.title); o.done(); };
  mis.vin.open = (d, n, o) => { j.escenas.push('viñeta ' + n); o.done(); };
  mis.vin.precarga = () => {};
  for (const k of ['empieza', 'antes', 'despues', 'paso', 'termina', 'update']) mis.caf[k] = () => { if (k === 'termina') j.termina = (j.termina || 0) + 1; };
  mis.caf.step = (st) => { if (!['pelea', 'maneja', 'huida', 'espera'].includes(st.type)) return false; mis.nextStep(); return true; };
  mis.phone = { threads: [], offer: (m) => j.ofertas.push(m.id), info: (m) => (j.avisos = [...(j.avisos || []), m.id]) }; j.ofertas = [];
  mis.onProgress = () => j.saves++;
  const carro = { pos: { x: 0, z: 0 }, vel: { x: 0, z: 0 }, absSpeed: 0, dead: false };
  mis.traffic.vehicles.push(carro);
  const player = { pos: { x: 0, z: 0 }, vehicle: null, entering: null };
  const va = (x, z, done) => { j.viajes.push([Math.round(x), Math.round(z)]); player.pos.x = carro.pos.x = x; player.pos.z = carro.pos.z = z; done(!j.sinLlegar); return null; };
  mis.onSalto = (m, done) => va(m.salto.x, m.salto.z, done);
  mis.onIr = (p, m, done) => { player.vehicle = m.car ? carro : null; return va(p.x + Math.cos(p.h + Math.PI) * 3, p.z + Math.sin(p.h + Math.PI) * 3, done); };
  if (save) mis.load(save);
  mis.update(0.05, player);
  Object.assign(j, { mis, player, carro, mueve: (x, z) => { player.pos.x = x; player.pos.z = z; if (player.vehicle) { carro.pos.x = x; carro.pos.z = z; } } });
  // juega hasta que no haya misión en curso
  j.juega = (parar = () => false, max = 4000) => {
    for (let n = 0; n < max; n++) {
      if (parar()) return true;
      const a = mis.active, st = a && a.m.steps[a.i];
      if (!a && !mis.salto && !mis.pending && n > 5) return true;
      if (st && (st.type === 'car' || st.enCarro || st.type === 'deliver')) player.vehicle = carro;
      if (st && st.to) j.mueve(mis.places[st.to].x, mis.places[st.to].z);
      if (st && (st.type === 'follow' || st.type === 'chase')) {
        player.vehicle = carro;
        if (!a.target) { a.target = { pos: { x: 0, z: 0 }, vel: { x: 0, z: 0 } }; mis.traffic.vehicles.push(a.target); }
        a.target.pos.x = player.pos.x + (st.type === 'follow' ? 40 : 20); a.target.pos.z = player.pos.z;
      }
      mis.update(0.1, player);
    }
    return false;
  };
  return j;
}
const TODAS = { v: 1, done: ALL.map((m) => m.id), acc: [] };

console.log('Partidas guardadas');
{
  const vieja = juego({ v: 1, done: ['viveres', 'motorizado'] }); // las primeras partidas no traían acc
  const L = listaMisiones(vieja.mis);
  check('una partida de antes: sus dos misiones salen completadas', L.filter((f) => f.estado === 'hecha').map((f) => f.m.id).join() === 'viveres,motorizado');
  check('salen todas las misiones del juego', L.length === ALL.length, L.length + '');
  check('las que no le han ofrecido no dicen su nombre', L.filter((f) => f.estado === 'oculta').length === ALL.length - 2 && L.every((f) => f.estado !== 'oculta' || (f.titulo === 'Misión por descubrir' && !f.quien)));
  check('ninguna pista adelanta un título', L.filter((f) => f.estado === 'oculta').every((f) => !ALL.some((m) => f.detalle.includes(m.title))));
  vieja.mis.phone.threads.push({ who: 'karina', offer: MISSIONS[2] });
  check('con el mensaje en el teléfono ya se ve el nombre', listaMisiones(vieja.mis).find((f) => f.m.id === 'camioneta').estado === 'mensaje');
  vieja.mis.phone.threads.length = 0; vieja.mis.accept(MISSIONS[2]);
  check('aceptada: dice quién espera', /Karina te espera/.test(listaMisiones(vieja.mis).find((f) => f.m.id === 'camioneta').detalle));
  check('una partida nueva: ninguna completada', listaMisiones(juego().mis).every((f) => f.estado === 'oculta'));
  const otra = juego(); otra.mis.load({ v: 1, done: ['viveres', 'no-existe'], acc: ['nada'] });
  check('un id desconocido no estorba', otra.mis.save().done.join() === 'viveres');
}

console.log('Repetir cada misión de principio a fin');
for (const m of ALL) {
  const j = juego(TODAS), antes = JSON.stringify(j.mis.save());
  const why = j.mis.repetir(m);
  check(`${m.id}: se puede repetir`, why === '', why);
  check(`${m.id}: te lleva a donde empieza`, m.salto ? true : j.viajes.length === 1, JSON.stringify(j.viajes));
  let empezo = false;
  j.juega(() => { if (j.mis.active && j.mis.active.m === m) empezo = true; return empezo; });
  check(`${m.id}: empieza`, empezo && j.mis.replay === m);
  check(`${m.id}: en la lista sigue completada`, listaMisiones(j.mis).find((f) => f.m === m).estado === 'hecha');
  check(`${m.id}: a media repetición la partida se guarda igual`, JSON.stringify(j.mis.save()) === antes);
  const i0 = j.mis.active ? j.mis.active.i : 0;
  check(`${m.id}: termina`, j.juega() && !j.mis.active && !j.mis.replay, `desde el paso ${i0}`);
  check(`${m.id}: recorre sus escenas`, j.escenas.length >= (m.ctl ? 7 : 2), j.escenas.join(' | '));
  check(`${m.id}: no vuelve a pagar`, j.plata === 100, '$' + j.plata);
  check(`${m.id}: el avance queda igual`, JSON.stringify(j.mis.save()) === antes && j.saves === 0);
  check(`${m.id}: avisa que fue una repetición`, /Misión repetida/.test(j.toasts.at(-1)), j.toasts.at(-1));
  check(`${m.id}: no manda mensajes ni deja otra misión pendiente`, !j.avisos && !j.mis.pending && !j.mis.salto);
}

console.log('La primera vez sigue igual');
{
  const j = juego({ v: 1, done: ['viveres'], acc: ['motorizado'] }), m = MISSIONS[1], p = j.mis.places[m.start];
  j.player.vehicle = j.carro; j.mueve(p.x, p.z); j.juega(() => j.mis.active);
  check('empieza al llegar', j.mis.active && j.mis.active.m === m);
  j.juega();
  check('se completa, paga y se guarda', j.mis.done.has('motorizado') && j.plata === 100 + m.pay && j.saves === 1, '$' + j.plata);
  const d = juego({ v: 1, done: ['viveres', 'motorizado', 'camioneta'], acc: ['denuncia'] }), md = MISSIONS[3], q = d.mis.places[md.start];
  d.player.vehicle = d.carro; d.mueve(q.x, q.z); d.juega();
  check('la automática sigue sola después de «La denuncia»', d.mis.done.has('toque') && d.plata > 100 + md.pay, '$' + d.plata);
}

console.log('Con el capítulo a medias');
{
  const save = { v: 1, done: ['viveres', 'motorizado', 'jj'], acc: ['camioneta'] };
  const j = juego(save), m = MISSIONS[0], antes = JSON.stringify(j.mis.save());
  check('antes de repetir espera Karina', j.mis.markPoints().map((p) => p.who).join() === 'karina');
  j.mis.active = null; j.mis.repetir(MISSIONS[1]); j.player.vehicle = null;
  check('al repetir solo espera la persona de esa misión', j.mis.markPoints().map((p) => p.who).join() === 'kleber');
  j.mis.update(0.1, j.player);
  check('la que pide carro no empieza a pie', !j.mis.active && j.mis.replay === MISSIONS[1]);
  const o = j.ofertas.length; j.mis.offerAt = 1; j.mis.t0 = -1e9; j.mis.update(0.1, j.player);
  check('no llegan ofertas mientras repites', j.ofertas.length === o);
  j.mueve(j.player.pos.x + 900, j.player.pos.z); j.mis.update(0.1, j.player);
  check('si te vas lejos sin empezarla, se deja sola', !j.mis.replay && /Dejaste la repetición/.test(j.toasts.at(-1)));
  check('y Karina vuelve a esperar', j.mis.markPoints().map((p) => p.who).join() === 'karina');
  j.mis.repetir(m); j.juega();
  check('al terminar la repetición también', j.mis.markPoints().map((p) => p.who).join() === 'karina' && JSON.stringify(j.mis.save()) === antes);
  // aceptar una nueva mientras la repetición espera
  j.player.vehicle = null; j.mis.repetir(MISSIONS[1]); j.player.vehicle = null; j.mis.accept(ENCARGOS.find((e) => e.id === 'cafivas'));
  check('aceptar una misión nueva deja la repetición que no empezaste', !j.mis.replay);
}

console.log('Fallar o dejar una repetición');
{
  const m = MISSIONS[2], j = juego(TODAS), antes = JSON.stringify(j.mis.save());
  j.mis.repetir(m); j.juega(() => j.mis.active && j.mis.active.i === 0 && j.mis.active.target);
  j.mis.fail('La camioneta gris se perdió de vista.');
  check('fallar: sigue completada y nadie se queda esperando', JSON.stringify(j.mis.save()) === antes && !j.mis.replay && !j.mis.active && !j.mis.markPoints().length);
  check('fallar: lo dice', /Repetición fallida/.test(j.toasts.at(-1)) && /sigue completada/.test(j.toasts.at(-1)), j.toasts.at(-1));
  const t = MISSIONS.find((x) => x.auto); j.mis.repetir(t); j.juega(() => j.mis.active); j.mis.fail('prueba');
  check('fallar la automática no la vuelve a lanzar', !j.mis.pending && !j.mis.active);
  const c = ENCARGOS.find((x) => x.id === 'cafivas'); j.termina = 0; j.mis.repetir(c); j.juega(() => j.mis.active);
  j.mis.dejarRepeticion();
  check('dejar «Las Cafivas» a medias limpia la calle', j.termina === 1 && !j.mis.active && !j.mis.replay && JSON.stringify(j.mis.save()) === antes);
  check('después se puede repetir otra', j.mis.repetir(MISSIONS[0]) === '');
  j.mis.dejarRepeticion();
  j.sinLlegar = true;
  for (const x of [MISSIONS[1], c]) { j.mis.repetir(x); j.juega(); check(`si no se puede llegar (${x.id}), no queda nada a medias`, !j.mis.replay && !j.mis.active && !j.mis.salto); }
  check('y la plata no se movió', j.plata === 100);
}

console.log('Cuándo no se puede');
{
  const j = juego({ v: 1, done: ['viveres'], acc: ['motorizado'] }), M = j.mis;
  check('una no completada no se repite', !!M.repetir(MISSIONS[1]) && !M.replay);
  M.jobs.shift = {}; check('en un turno de trabajo', /turno/.test(M.repetir(MISSIONS[0]))); M.jobs.shift = null;
  M.police.level = 2; check('con la Policía buscándote', /Policía/.test(M.repetir(MISSIONS[0]))); M.police.level = 0;
  const p = M.places[MISSIONS[1].start]; j.player.vehicle = j.carro; j.mueve(p.x, p.z); j.juega(() => M.active);
  check('con otra misión en curso', /Termina primero/.test(M.repetir(MISSIONS[0])) && M.active.m === MISSIONS[1] && !M.replay);
  check('la misión en curso sale como tal', listaMisiones(M).find((f) => f.m === MISSIONS[1]).estado === 'curso');
  j.juega(); check('y esa sigue pagando normal', j.plata === 100 + MISSIONS[1].pay);
}

console.log('La automática después de recargar');
{
  const j = juego({ v: 1, done: ['viveres', 'motorizado', 'camioneta', 'denuncia'], acc: [] });
  for (let i = 0; i < 400; i++) j.mis.update(0.1, j.player);
  console.log('     al recargar entre «La denuncia» y la última, ¿arranca sola? ' + (j.mis.active || j.mis.done.has('toque') ? 'sí' : 'no'));
  j.mis.repetir(MISSIONS[3]); j.juega();
  check('repetir «La denuncia» la vuelve a lanzar y esa sí cuenta y paga', j.mis.done.has('toque') && j.plata > 100, '$' + j.plata);
}
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
