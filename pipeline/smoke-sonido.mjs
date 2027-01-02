// Prueba del sonido del juego sin navegador (audio.js y ambiente.js): un contexto de audio simulado que revisa
// cada valor programado (igual que Web Audio: nada de NaN, tiempos negativos ni rampas exponenciales a cero) y
// varios minutos de juego en cada zona, de día, de noche, con toque de queda y con aguacero.
// Revisa además: volumen por canal y que se guarde, que la lluvia suene solo cuando llueve, pasos, puertas,
// arranque, plumas, choques, que cada barrio suene a lo suyo y que nunca se amontonen demasiados sonidos.
// Y los motores grabados (motormuestras.js): que cada archivo esté, cuándo suenan y cuándo queda el sintetizado.
// Y los sonidos y músicas grabados (sonidos.js, musica.js, algarabia.js, discoteca.js): choques según la fuerza, frenadas,
// explosiones, golpes, quién manda en la música, la de fondo, la gente que mira la pelea y las luces de la discoteca.
// Uso: node pipeline/smoke-sonido.mjs
let errors = 0, nodes = 0;
const fail = (msg) => { if (errors++ < 30) console.log('FALLA', msg); };
const okNum = (v) => typeof v === 'number' && Number.isFinite(v);

class Param {
  constructor(name, v = 0) { this.name = name; this._v = v; this.last = v; }
  get value() { return this._v; }
  set value(v) { if (!okNum(v)) fail(`${this.name}.value = ${v}`); this._v = v; this.last = v; }
  chk(fn, v, t) { if (!okNum(v)) fail(`${this.name}.${fn} valor ${v}`); if (!okNum(t) || t < 0) fail(`${this.name}.${fn} tiempo ${t}`); this.last = v; return this; }
  setValueAtTime(v, t) { return this.chk('setValueAtTime', v, t); }
  linearRampToValueAtTime(v, t) { return this.chk('linearRamp', v, t); }
  exponentialRampToValueAtTime(v, t) { if (!(v > 0)) fail(`${this.name}.exponentialRamp a ${v}`); return this.chk('exponentialRamp', v, t); }
  setTargetAtTime(v, t, k) { if (!okNum(k) || k <= 0) fail(`${this.name}.setTarget constante ${k}`); return this.chk('setTarget', v, t); }
  cancelScheduledValues(t) { if (!okNum(t)) fail('cancel'); return this; }
}
class Node {
  constructor(kind) { this.kind = kind; nodes++; }
  connect(n) { if (!n) fail(`${this.kind}.connect(nada)`); return n; }
  disconnect() {}
}
let pending = [];
class Src extends Node {
  start(t = 0, off = 0) { if (!okNum(t) || t < 0) fail(`${this.kind}.start ${t}`); if (!okNum(off) || off < 0) fail(`${this.kind}.start desde ${off}`); if (this.started) fail(`${this.kind}.start dos veces`); this.started = true; }
  stop(t) { if (!okNum(t) || t < 0) fail(`${this.kind}.stop ${t}`); if (!this.started) fail(`${this.kind}.stop sin start`); this.stopT = t; pending.push(this); }
}
class Ctx {
  constructor() { this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.destination = new Node('dest'); }
  resume() { this.state = 'running'; } suspend() { this.state = 'suspended'; }
  createGain() { const n = new Node('gain'); n.gain = new Param('gain', 1); return n; }
  createBiquadFilter() { const n = new Node('biquad'); n.frequency = new Param('freq', 350); n.Q = new Param('Q', 1); n.gain = new Param('fgain', 0); n.type = 'lowpass'; return n; }
  createOscillator() { const n = new Src('osc'); n.frequency = new Param('osc.freq', 440); n.detune = new Param('detune', 0); n.setPeriodicWave = () => {}; return n; }
  createBufferSource() { const n = new Src('buf'); n.playbackRate = new Param('rate', 1); return n; }
  createDynamicsCompressor() { const n = new Node('comp'); for (const k of ['threshold', 'ratio', 'knee', 'attack', 'release']) n[k] = new Param(k, 0); return n; }
  createDelay() { const n = new Node('delay'); n.delayTime = new Param('delayTime', 0); return n; }
  createWaveShaper() { return new Node('shaper'); }
  createStereoPanner() { const n = new Node('pan'); n.pan = new Param('pan', 0); return n; }
  createPeriodicWave() { return {}; }
  createBuffer(ch, len, sr) {
    if (!(len > 0) || !(sr >= 3000)) fail(`createBuffer ${len} ${sr}`);
    const data = Array.from({ length: ch }, () => new Float32Array(len));
    return { length: len, sampleRate: sr, duration: len / sr, getChannelData: (c) => data[c] };
  }
}
// el reloj avanza y los sonidos cortos terminan (así baja la cuenta de los que suenan)
function advance(ctx, dt) {
  ctx.currentTime += dt;
  if (!pending.length) return;
  const keep = [];
  for (const s of pending) { if (s.stopT <= ctx.currentTime) { if (s.onended) s.onended(); } else keep.push(s); }
  pending = keep;
}

// un navegador de mentira: almacenamiento, documento y contexto de audio
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
globalThis.window = globalThis;
globalThis.AudioContext = Ctx;
globalThis.document = { hidden: false, addEventListener() {} };

const { CityAudio, VOLUMES } = await import('../src/audio.js');
const { PERFILES, perfilDe } = await import('../src/ambiente.js');

const car = (o = {}) => ({ absSpeed: 0, throttle: 0, slip: 0, braking: false, impact: 0, damage: 0, type: 'car', t: { max: 40, snd: null, ...(o.t || {}) }, ...o });
const mk = () => { pending = []; const a = new CityAudio(); a.start(); return a; };
const ear = { x: 0, z: 0, rx: 1, rz: 0 };
const base = { vehicle: null, night: 0, hour: 12, rain: 0, wet: 0, nearRiver: 900, near: null, burn: null, foot: 0, zone: 'mixto', tier: 'mixto', wild: 0, airport: 3000, scene: { cars: 8, jam: 0, honk: null, peds: 4, dog: null }, ear };
const DT = 1 / 30;
function run(a, secs, env, each) {
  let maxLive = 0;
  const n0 = nodes;
  for (let t = 0; t < secs; t += DT) {
    const e = typeof env === 'function' ? env(t) : env;
    a.update(DT, e);
    if (each) each(t);
    advance(a.ctx, DT);
    if (a.live > maxLive) maxLive = a.live;
  }
  return { maxLive, perSec: (nodes - n0) / secs };
}

// ---- 1. cada zona, a cuatro horas del día, seis minutos de juego cada una ----
const ZONAS = [
  ['centro', { zone: 'centro', tier: 'centro' }],
  ['popular', { zone: 'popular', tier: 'popular' }],
  ['medio', { zone: 'norte', tier: 'medio' }],
  ['alto', { zone: 'norte', tier: 'alto' }],
  ['mixto', { zone: 'mixto', tier: 'mixto' }],
  ['monte', { zone: 'mixto', tier: 'mixto', wild: 1, scene: { cars: 0, jam: 0, honk: null, peds: 0, dog: null } }],
];
const HORAS = [['amanecer', 6, 0.3], ['mediodía', 12.5, 0], ['tarde', 17, 0], ['noche', 21, 1], ['toque de queda', 2, 1]];
const tot = {};
let worstLive = 0, worstNodes = 0;
for (const [name, z] of ZONAS) {
  if (perfilDe(z.zone, z.tier, z.wild || 0) !== name) fail(`perfilDe(${z.zone}, ${z.tier}) no da ${name}`);
  tot[name] = {};
  for (const [hn, hour, night] of HORAS) {
    const a = mk();
    const r = run(a, 360, (t) => ({ ...base, ...z, hour: hour + t / 3600, night, foot: 3.6 }));
    worstLive = Math.max(worstLive, r.maxLive); worstNodes = Math.max(worstNodes, r.perSec);
    if (a.ambiente.perfil !== name) fail(`${name}: el ambiente quedó en ${a.ambiente.perfil}`);
    tot[name][hn] = { ...a.ambiente.count };
    for (const k in a.ambiente.count) tot[name][k] = (tot[name][k] || 0) + a.ambiente.count[k];
    if (r.maxLive > a.maxLive + 14) fail(`${name} ${hn}: ${r.maxLive} sonidos a la vez`);
    if (r.perSec > 120) fail(`${name} ${hn}: ${r.perSec.toFixed(0)} nodos por segundo`);
    for (let i = 0; i < 300; i++) advance(a.ctx, 0.1); // medio minuto más sin programar nada: todo lo corto debe haber terminado
    if (a.live !== 0) fail(`${name} ${hn}: quedaron ${a.live} sonidos sin terminar`);
  }
  const c = tot[name];
  console.log(`${name.padEnd(8)} en 30 min: pitos ${c.pito || 0} · perros ${c.perro || 0} · pájaros ${c.pajaro || 0} · grillos ${c.grillo || 0} · gallos ${c.gallo || 0} · motos ${c.moto || 0} · silbatos ${c.silbato || 0} · parlante ${c.parlante || 0} · heladero ${c.heladero || 0} · aspersor ${c.aspersor || 0} · chicharras ${c.chicharra || 0} · ranas ${c.rana || 0} · helicóptero ${c.helicoptero || 0} · sirena lejana ${c.sirena || 0} · avión ${c.avion || 0}`);
}
const T = (z, k) => tot[z][k] || 0;
if (!(T('centro', 'pito') > T('alto', 'pito') * 2)) fail('el centro debería pitar mucho más que una urbanización cerrada');
if (T('monte', 'pito') !== 0) fail('en el monte no debería pitar nadie');
if (!(T('popular', 'perro') > T('centro', 'perro'))) fail('en el barrio popular deberían ladrar más perros que en el centro');
if (!(T('centro', 'silbato') > 0) || T('popular', 'silbato') > 0 || T('alto', 'silbato') > 0) fail('el silbato del vigilante es del centro');
if (!(T('popular', 'parlante') > 0) || T('alto', 'parlante') > 0 || T('monte', 'parlante') > 0) fail('el parlante del vecino es del barrio popular, no de las urbanizaciones');
if (!(T('popular', 'gallo') > 0) || T('centro', 'gallo') > 0) fail('el gallo canta en el barrio popular, no en el centro');
if (!(T('alto', 'aspersor') > 0) || T('centro', 'aspersor') > 0) fail('los aspersores son de las urbanizaciones');
if (!(T('monte', 'pajaro') > T('centro', 'pajaro'))) fail('en el monte deberían cantar más pájaros que en el centro');
for (const [name] of ZONAS) {
  const q = tot[name]['toque de queda'], d = tot[name]['mediodía'];
  if ((q.pajaro || 0) > 0) fail(`${name}: pájaros cantando de madrugada`);
  if ((d.grillo || 0) > 0) fail(`${name}: grillos al mediodía`);
  if (name !== 'monte' && !((q.pito || 0) < (d.pito || 0) || (d.pito || 0) === 0)) fail(`${name}: con toque de queda pitan tanto como de día (${q.pito} y ${d.pito})`);
}
console.log(`lo más cargado: ${worstLive} sonidos cortos a la vez · ${worstNodes.toFixed(0)} nodos por segundo`);

// ---- 2. la lluvia suena solo cuando llueve, y dentro del carro se oye el techo y las plumas ----
{
  const a = mk();
  run(a, 20, { ...base, rain: 0, wet: 0 });
  if (a.rainHiss.g.gain.last !== 0 || a.rainLow.g.gain.last !== 0 || a.rainDrops.g.gain.last !== 0) fail('suena lluvia sin llover');
  run(a, 20, { ...base, rain: 1, wet: 1 });
  if (!(a.rainHiss.g.gain.last > 0.1 && a.rainLow.g.gain.last > 0.1 && a.rainDrops.g.gain.last > 0.1)) fail('con aguacero no suena la lluvia');
  if (a.roof.g.gain.last !== 0) fail('a pie no debería sonar la lluvia en el techo');
  const garua = { ...base, rain: 0.25, wet: 0.5 };
  run(a, 5, garua);
  if (!(a.rainHiss.g.gain.last > 0 && a.rainHiss.g.gain.last < 0.1) || a.rainLow.g.gain.last !== 0) fail('la garúa debería sonar suave y sin el fondo grave');
  const v = car({ absSpeed: 14, throttle: 0.5 });
  let wipers = 0; const w0 = a.wiper.bind(a); a.wiper = () => { wipers++; w0(); };
  run(a, 30, { ...base, rain: 1, wet: 1, vehicle: v });
  if (!(a.roof.g.gain.last > 0.08)) fail('en el carro no suena la lluvia en el techo');
  if (!(a.spray.g.gain.last > 0.02)) fail('en calle mojada no suenan las llantas en el agua');
  if (!(wipers > 20 && wipers < 40)) fail(`plumas: ${wipers} pasadas en 30 s de aguacero`);
  if (!(a.cabin.frequency.last < 3000 && a.amb.gain.last < 0.8)) fail('dentro del carro la calle debería oírse apagada');
  wipers = 0;
  run(a, 20, { ...base, rain: 0, wet: 0.2, vehicle: v });
  if (wipers) fail('las plumas siguen sin lluvia');
  if (a.roof.g.gain.last !== 0 || a.rainHiss.g.gain.last !== 0) fail('la lluvia sigue sonando cuando escampa');
  console.log('lluvia: sigue a la lluvia del juego (seco, garúa, aguacero, techo, plumas, llantas en el agua)');
}

// ---- 3. a pie y en carro: pasos, puerta, arranque, choque, freno de aire del bus ----
{
  const a = mk();
  let steps = 0, runs = 0, doors = 0, igns = 0, air = 0, thuds = 0;
  const wrap = (k, fn) => { const o = a[k].bind(a); a[k] = (...p) => { fn(...p); return o(...p); }; };
  wrap('step', (r) => { steps++; if (r) runs++; }); wrap('door', () => doors++); wrap('ignition', () => igns++); wrap('airBrake', () => air++); wrap('thud', () => thuds++);
  run(a, 10, { ...base, foot: 0 });
  if (steps || doors || igns) fail(`quieto y recién empezado: pasos ${steps}, puertas ${doors}, arranques ${igns}`);
  run(a, 10, { ...base, foot: 3.6 });
  if (!(steps >= 14 && steps <= 20) || runs) fail(`caminando 10 s: ${steps} pasos (${runs} de carrera)`);
  steps = 0;
  run(a, 10, { ...base, foot: 8.5, wet: 0.8 });
  if (!(steps >= 24 && steps <= 31) || runs !== steps) fail(`corriendo 10 s: ${steps} pasos (${runs} de carrera)`);
  const v = car({ absSpeed: 0 });
  run(a, 2, { ...base, vehicle: v });
  if (doors !== 1 || igns !== 1) fail(`al subirse: puertas ${doors}, arranques ${igns}`);
  v.absSpeed = 20; v.impact = 15;
  run(a, 1, { ...base, vehicle: v });
  if (!(thuds >= 1 && thuds <= 4)) fail(`choque fuerte: ${thuds} golpes en un segundo`);
  v.impact = 0;
  const dead = car({ dead: true });
  run(a, 2, { ...base, vehicle: null });
  run(a, 2, { ...base, vehicle: dead });
  if (doors !== 3 || igns !== 1) fail(`carro destrozado: no debería arrancar (puertas ${doors}, arranques ${igns})`);
  const bus = car({ type: 'bus_urbano', absSpeed: 12, t: { max: 24, big: true, snd: { p: 0.7, rough: 0.6 } } });
  run(a, 2, { ...base, vehicle: bus });
  bus.absSpeed = 0;
  run(a, 2, { ...base, vehicle: bus });
  if (air !== 1) fail(`el bus al detenerse soltó el aire ${air} veces`);
  // todos los modelos de sonido de motor, a fondo y frenando
  for (const snd of [null, { ev: true }, { hybrid: true }, { v8: true, p: 0.8 }, { rough: 0.8, p: 0.7 }, { boxer: 1, rough: 0.12, p: 0.86, marchas: 4 }, { cruce: 1, p: 0.92, marchas: 6, petardeo: 0.35 }, { cruce: 1, p: 0.74, brillo: 0.78, marchas: 2 }, { cruce: 1, p: 0.7, rough: 0.2, vol: 1.14, brillo: 0.84, petardeo: 0.12, marchas: 4, barro: 1 }, { p: 0.98, rough: 0.55, vol: 1.15, brillo: 0.9, aire: 0.8, petardeo: 0.45, marchas: 4 }, { p: 0.8, rough: 0.5, vol: 1.25, aire: 1.3, petardeo: 0.35, barro: 1 }]) {
    const c = car({ t: { max: 45, snd } });
    run(a, 8, (t) => { c.absSpeed = Math.min(45, t * 8); c.throttle = 1; c.slip = t > 6 ? 9 : 0; c.braking = t > 7; c.damage = t > 4 ? 0.8 : 0; c.mis = t > 5; return { ...base, vehicle: c, near: { d: 12, sp: 14, x: 8, z: 3, snd, big: !snd } }; });
  }
  console.log('a pie y en carro: pasos, puerta, arranque, choque, freno de aire y los once tipos de motor');
}

// ---- 4. te pitan cuando estorbas, el trancón, el perro de cerca y la música del vecino ----
{
  const a = mk();
  run(a, 60, { ...base, zone: 'centro', tier: 'centro', scene: { cars: 14, jam: 4, peds: 12, dog: { x: 5, z: 2, d: 6 }, honk: { x: -4, z: -3, d: 6, big: false } } });
  const c = a.ambiente.count;
  if (!(c.tepitan >= 8 && c.tepitan <= 28)) fail(`estorbando un minuto te pitaron ${c.tepitan} veces`);
  if (!(c.trancon >= 5)) fail(`trancón: ${c.trancon} pitos en un minuto`);
  if (!(c.perroCerca >= 2)) fail(`el perro de al lado ladró ${c.perroCerca} veces en un minuto`);
  if (!a.ambiente.babble || !(a.ambiente.babble.g.gain.last > 0.02)) fail('con gente cerca no se oye el murmullo');
  const b = mk();
  run(b, 600, (t) => ({ ...base, zone: 'popular', tier: 'popular', hour: 19 + t / 3600, night: 1 }));
  if (!(b.ambiente.count.parlante >= 1)) fail('diez minutos de noche en el barrio y ningún vecino puso música');
  console.log(`cuando estorbas: te pitan ${c.tepitan} veces por minuto · trancón ${c.trancon} · perro cerca ${c.perroCerca} · parlante del vecino en 10 min: ${b.ambiente.count.parlante}`);
}

// ---- 5. volumen por canal, apagar todo y que se guarde ----
{
  const a = mk();
  if (VOLUMES.map((v) => v.key).join() !== 'general,carro,ambiente,radio,musica') fail('deberían ser cinco volúmenes');
  for (const v of VOLUMES) if (a.vol[v.key] !== v.def) fail(`volumen de fábrica de ${v.key}: ${a.vol[v.key]}`);
  if (a.fx.gain.value !== 1 || a.ambOut.gain.value !== 1 || a.radioBus.gain.value !== 1 || a.musBus.gain.value !== 1 || a.master.gain.value !== 0.8) fail('las ganancias de fábrica no son las esperadas');
  a.setVolume('carro', 40); a.setVolume('ambiente', 0); a.setVolume('radio', 100); a.setVolume('general', 50);
  if (a.fx.gain.last !== 0.5 || a.ambOut.gain.last !== 0 || a.radioBus.gain.last !== 1.25 || a.master.gain.last !== 0.5) fail(`ganancias tras mover: ${a.fx.gain.last} ${a.ambOut.gain.last} ${a.radioBus.gain.last} ${a.master.gain.last}`);
  a.setVolume('general', 250); a.setVolume('carro', -5); a.setVolume('nada', 50);
  if (a.vol.general !== 100 || a.vol.carro !== 0) fail('el volumen se sale de 0 a 100');
  a.setVolume('musica', 40); if (a.musBus.gain.last !== 0.5) fail('el volumen de la música del juego no cambia su canal');
  for (const { key } of VOLUMES) a.sample(key);
  a.setMuted(true);
  if (a.master.gain.last !== 0 || a.voiceVol !== 0) fail('apagado y sigue sonando');
  a.setVolume('general', 70);
  if (a.master.gain.last !== 0) fail('mover el volumen general lo enciende estando apagado');
  a.setMuted(false);
  if (a.master.gain.last !== 0.7) fail('al encender no vuelve al volumen elegido');
  const b = mk();
  if (b.vol.general !== 70 || b.vol.carro !== 0 || b.vol.ambiente !== 0 || b.vol.radio !== 100) fail(`no se guardó el volumen: ${JSON.stringify(b.vol)}`);
  if (b.master.gain.value !== 0.7 || b.fx.gain.value !== 0 || b.radioBus.gain.value !== 1.25) fail('al volver a abrir no arranca con el volumen guardado');
  store.set('gye-volumen', '{"general":"x","carro":null,"radio":1e9}');
  const c = mk();
  if (c.vol.general !== 80 || c.vol.carro !== 80 || c.vol.radio !== 100) fail(`dato roto mal leído: ${JSON.stringify(c.vol)}`);
  store.set('gye-volumen', 'no es json');
  const d = mk();
  if (d.vol.general !== 80) fail('con un dato roto guardado no quedan los valores de fábrica');
  store.delete('gye-volumen');
  // sin almacenamiento (navegación privada): sigue andando y avisa
  globalThis.localStorage = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  const e = mk();
  if (e.setVolume('radio', 30) !== false || e.vol.radio !== 30) fail('sin almacenamiento debería cambiar y avisar que no guardó');
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  console.log('volumen: cinco canales, de 0 a 100, se guarda y se recupera; apagar con N no se pisa');
}

// ---- 6. con el contexto en pausa (menú abierto) no programa nada, y todos los perfiles tienen las mismas claves ----
{
  const a = mk();
  a.ctx.suspend();
  const n0 = nodes;
  for (let i = 0; i < 300; i++) a.update(DT, { ...base, rain: 1 });
  if (nodes !== n0) fail('con el juego en pausa se crean sonidos');
  const keys = Object.keys(PERFILES.centro).join();
  for (const k in PERFILES) if (Object.keys(PERFILES[k]).join() !== keys) fail(`perfil ${k} con claves distintas`);
}

// ---- 7. probando un vehículo desde el panel: solo el vehículo, sin radio, calle, lluvia ni los carros que pasan ----
{
  const env = (sp, snd, x = {}) => ({ ...base, rain: 1, wet: 0, near: { sp: 15, d: 4 }, burn: { d: 5, i: 1 }, vehicle: car({ t: { max: 40, snd }, absSpeed: sp, throttle: 0.5 }), ...x });
  const nafta = { p: 1, rough: 0 }, ev = { ev: true, p: 1 };
  for (const antes of [true, false]) { // con el sonido ya andando, o al entrar directo al panel
    const a = antes ? mk() : new CityAudio();
    if (antes) { run(a, 3, () => env(15, nafta)); if (!(a.pass.gain.last > 0)) fail('en el juego normal no se oye el carro que pasa'); }
    a.soloCarro(); if (!antes) a.start();
    a.soloCarro(); // dos veces no hace nada más
    run(a, 20, () => env(16.7, nafta));
    if (a.ambOut.gain.value !== 0 || a.radioBus.gain.value !== 0 || a.musBus.gain.value !== 0) fail('en la prueba se oye la calle, la radio o la música');
    if (a.pass.gain.last || a.passTire.g.gain.last || a.passWhine.gain.last) fail('en la prueba se oyen los carros que pasan');
    if (!(a.eng.gain.last > 0.03) || !(a.road.g.gain.last > 0.1)) fail(`en la prueba no se oyen motor y llantas: ${a.eng.gain.last} ${a.road.g.gain.last}`);
    run(a, 5, () => env(16.7, ev));
    if (a.eng.gain.last !== 0 || !(a.road.g.gain.last > 0.1) || !(a.whine.gain.last > 0.01)) fail('un eléctrico en la prueba: llantas y zumbido, sin motor');
    a.setVolume('ambiente', 60); a.setVolume('radio', 60); a.setVolume('musica', 60);
    if (a.ambOut.gain.last || a.radioBus.gain.last || a.musBus.gain.last) fail('mover un volumen en la prueba prende la calle o la radio');
    if (a.fx.gain.value !== 1 || a.master.gain.value !== 0.8) fail('la prueba cambia el volumen del carro o el general');
  }
  store.delete('gye-volumen');
  console.log('probando un vehículo: motor y llantas, sin radio ni calle');
}

// ---- 8. los motores grabados: archivos, capas, arranque, cuesta, motor callado donde toca y el sintetizado de respaldo ----
{
  const fs = await import('node:fs');
  const { MOTORES, motorDe, vueltas, mezcla } = await import('../src/motormuestras.js');
  for (const k in MOTORES) {
    const m = MOTORES[k], f = new URL(`../public/motores/${m.de || k}.mp3`, import.meta.url);
    if (!fs.existsSync(f)) { fail(`falta public/motores/${m.de || k}.mp3`); continue; }
    const seg = (fs.statSync(f).size * 8) / 80000; // van a 80 kbps
    for (const [ini, dur] of [...m.capas.map((c) => c.slice(2)), m.sube.slice(1), m.arr]) if (!(ini >= 0.05 && dur > 0.9 && ini + dur < seg + 0.1)) fail(`${k}: un pedazo se sale del archivo (${ini} + ${dur} de ${seg.toFixed(1)} s)`);
    for (let r = 0.14; r <= 1; r += 0.02) {
      const g = mezcla(m, vueltas(m, r)), e = g.reduce((q, x) => q + x * x, 0);
      if (Math.abs(e - 1) > 0.01) fail(`${k}: a la aguja ${r.toFixed(2)} las capas suman ${e.toFixed(2)}`);
      g.forEach((x, i) => { const q = vueltas(m, r) / m.capas[i][1]; if (x > 0.3 && !(q > 0.33 && q < 3)) fail(`${k}: la capa ${i} se estira ${q.toFixed(2)} veces a la aguja ${r.toFixed(2)}`); });
    }
  }
  const es = (t, k) => { if (motorDe(t) !== k) fail(`motorDe(${JSON.stringify(t)}) da ${motorDe(t)}, no ${k}`); };
  es({}, 'c4'); es({ snd: { ev: true } }, null); es({ snd: { v8: true } }, 'v8'); es({ big: true }, 'bus'); es({ snd: { motor: null } }, null); es({ big: true, snd: { motor: 'v8d' } }, 'v8d'); es({ snd: { motor: 'psd' } }, 'psd');
  // sin nada que bajar (así corrió todo lo de arriba) queda el sintetizado
  const s = mk(); run(s, 2, { ...base, vehicle: car({ throttle: 0.5, absSpeed: 9 }) });
  if (s.mm || !(s.eng.gain.last > 0)) fail('sin grabación debería sonar el motor sintetizado');
  // con los archivos a la mano
  const pedidos = [];
  Ctx.prototype.decodeAudioData = async () => ({ duration: 15 });
  globalThis.fetch = async (u) => { if (/motores/.test(u)) pedidos.push(u); return { ok: !/tuk|sonidos/.test(u), arrayBuffer: async () => new ArrayBuffer(8) }; };
  const ya = () => new Promise((r) => setTimeout(r, 5));
  const a = mk(); let sint = 0; const ig = a.ignition.bind(a); a.ignition = (...p) => { sint++; ig(...p); };
  const v = car({ t: { max: 40, snd: { p: 1, rough: 0.5, motor: 'i6' } } });
  run(a, 1, { ...base, cerca: v }); await ya();
  if (pedidos.join() !== './motores/i6.mp3') fail(`al acercarse debía bajar el i6: ${pedidos}`);
  run(a, 0.3, { ...base, vehicle: v });
  if (!a.mm || !a.mm.arr || a.mm.sal.gain.last !== 0) fail('al subirse debía girar el arranque grabado antes de que prenda');
  run(a, 2, { ...base, vehicle: v });
  if (!(a.mm.sal.gain.last > 0) || sint) fail(`debía prender con la grabación (arranques sintetizados ${sint})`);
  if (a.eng.gain.last !== 0 || a.intake.g.gain.last !== 0 || a.rough.g.gain.last !== 0) fail('el sintetizado suena encima del grabado');
  const sube = () => a.mm.capas[a.mm.capas.length - 1].g.gain.last;
  v.absSpeed = 8; v.throttle = 1; run(a, 2, { ...base, vehicle: v });
  const llano = a.rpm; if (sube() > 0.01) fail('en lo llano no debería oírse forzado');
  v.fis = { cuesta: 0.25 }; run(a, 2, { ...base, vehicle: v });
  if (!(sube() > 0.5 && a.rpm > llano + 0.1)) fail(`en la cuesta debería oírse forzado y más arriba de vueltas (${sube().toFixed(2)}, ${llano.toFixed(2)} a ${a.rpm.toFixed(2)})`);
  v.fis.cuesta = -0.25; run(a, 2, { ...base, vehicle: v });
  if (sube() > 0.01) fail('de bajada no debería oírse forzado');
  const mm = a.mm; run(a, 1, { ...base });
  if (a.mm || mm.sal.gain.last !== 0) fail('al bajarse el motor grabado debía callarse');
  const e = car({ t: { max: 40, snd: { ev: true } } }); run(a, 2, { ...base, vehicle: e });
  if (a.mm || pedidos.length !== 1) fail('un eléctrico no lleva motor grabado');
  const h = car({ t: { max: 40, snd: { hybrid: true } } }); run(a, 1, { ...base, vehicle: h }); await ya(); run(a, 1, { ...base, vehicle: h });
  if (!a.mm || a.mm.sal.gain.last !== 0) fail('el híbrido despacio va callado');
  h.absSpeed = 20; h.throttle = 1; run(a, 1, { ...base, vehicle: h });
  if (!(a.mm.sal.gain.last > 0)) fail('el híbrido pisado debía prender el motor');
  sint = 0; const k = car({ t: { max: 20, snd: { motor: 'tuk' } } }); run(a, 2, { ...base, vehicle: k }); await ya(); run(a, 1, { ...base, vehicle: k });
  if (a.mm || sint !== 1 || !(a.eng.gain.last > 0)) fail('si la grabación no baja, debía quedar el sintetizado');
  console.log(`motores grabados: ${Object.keys(MOTORES).length}, con arranque, cuesta, híbridos, eléctricos y respaldo`);
}

// ---- 9. los sonidos y músicas grabados ----
{
  const fs = await import('node:fs');
  const S = await import('../src/sonidos.js');
  const { Musica } = await import('../src/musica.js');
  const { Algarabia } = await import('../src/algarabia.js');
  const { clubVol, CLUBS, addClub } = await import('../src/discoteca.js');
  const real = (k) => { const f = new URL(`../public/sonidos/${k}.mp3`, import.meta.url); return fs.existsSync(f) ? fs.statSync(f).size : 0; };
  let peso = 0;
  for (const b in S.BANCOS) {
    const n = real(b); peso += n; if (!n) { fail(`falta public/sonidos/${b}.mp3`); continue; }
    const l = Object.values(S.BANCOS[b]).flat();
    l.forEach(([ini, dur], i) => { if (!(ini >= 0.05 && dur > 0.05) || (i && ini < l[i - 1][0] + l[i - 1][1])) fail(`${b}: el pedazo ${i} se monta en el anterior`); });
  }
  for (const k in S.PISTAS) {
    const P = S.PISTAS[k], n = real('m-' + k); peso += n; if (!n) fail(`falta public/sonidos/m-${k}.mp3`);
    if (P.vuelta) { const c = ((P.vuelta[1] - P.vuelta[0]) * P.bpm) / 240; if (Math.abs(c - Math.round(c)) > 0.005) fail(`${k}: la vuelta dura ${c.toFixed(3)} compases`); }
  }
  if (peso > 8e6) fail(`los sonidos pesan ${(peso / 1e6).toFixed(1)} MB`);
  // lo que va sonando: qué pedazo de qué archivo
  const son = []; let pedidos = [], falla = null;
  const duras = { carro: 25.3, explosion: 17.7, golpes: 9.7, gente: 43.9 };
  for (const k in S.PISTAS) duras['m-' + k] = (S.PISTAS[k].vuelta ? S.PISTAS[k].vuelta[1] : S.PISTAS[k].dura) + 0.3;
  globalThis.fetch = async (u) => { const k = /sonidos\/(.+)\.mp3/.exec(u); if (k) pedidos.push(k[1]); return { ok: !(falla && falla.test(u)), arrayBuffer: async () => { const b = { k: k ? k[1] : 'motor', slice: () => b }; return b; } }; };
  const ahora = Date.now; let salto = 60000; Date.now = () => ahora() + salto; // (lo que falló arriba ya se puede volver a pedir)
  Ctx.prototype.decodeAudioData = async (b) => ({ k: b.k, duration: duras[b.k] || 15 });
  const start0 = Src.prototype.start;
  Src.prototype.start = function (t = 0, off = 0) { start0.call(this, t, off); if (this.buffer && this.buffer.k && this.buffer.k !== 'motor') son.push(this), (this.off = off), (this.t0 = t); };
  const clave = (s) => { const B = S.BANCOS[s.buffer.k]; if (!B) return s.buffer.k; for (const c in B) if (B[c].some(([i, d]) => s.off >= i - 1e-6 && s.off < i + d)) return c; return '?'; };
  const van = () => { const r = son.splice(0).map(clave); return r; };
  const ya = () => new Promise((r) => setTimeout(r, 5));

  // el carro
  const a = mk(), v = car({ absSpeed: 12 }), env = { ...base, vehicle: v };
  run(a, 6, env); await ya();
  if (!pedidos.includes('carro')) fail('manejando debían bajar las frenadas y los choques');
  if (pedidos.some((k) => k !== 'carro')) fail(`manejando tranquilo bajó de más: ${pedidos}`);
  van();
  const choca = (f) => { v.impact = f; run(a, 0.1, env); v.impact = 0; run(a, 2, env); return van().join(); };
  const ch = [5, 10, 20].map(choca);
  if (ch.join('|') !== 'choque1|choque2|choque3') fail(`choques según la fuerza: ${ch}`);
  v.impact = 20; run(a, 0.1, env); v.impact = 0; run(a, 0.5, env); v.impact = 20; run(a, 0.1, env); v.impact = 0; run(a, 2, env);
  const dos = van().join(); if (dos !== 'choque3,choque2') fail(`rebotando: ${dos}`);
  v.slip = 1; v.braking = true; run(a, 3, env);
  const fr = son.slice(); if (van().join() !== 'frenazo' || !fr[0].loop || !(a.chirrido && a.chirrido.g.gain.last > 0.05)) fail('patinando tres segundos debía sonar una frenada que se repite');
  if (a.skid && a.skid.g.gain.last > 0) fail('la frenada fabricada suena encima de la grabada');
  v.slip = 0; v.braking = false; run(a, 2, env); if (a.chirrido || !(fr[0].stopT > 0)) fail('la frenada no se apaga');
  // explosiones
  a.boom(10); await ya(); van(); pedidos = [];
  a.boom(10); a.boom(200); const ex = son.slice(), bo = van().join();
  if (bo !== 'cerca,lejos' || !(ex[1].t0 > a.ctx.currentTime + 0.4)) fail(`explosiones: ${bo}`);

  // la música: quién manda
  const radio = { callada: false, callar(x) { this.callada = x; } };
  const M = new Musica(a, radio), T = (s, e, f) => { for (let t = 0; t < s; t += DT) { if (f) f(); M.update(DT, { hour: 12, ...e }); advance(a.ctx, DT); } };
  pedidos = []; van();
  T(1, { pelea: true, ocupado: true }); await ya(); T(1, { pelea: true, ocupado: true });
  if (M.tema !== 'combate' || van().join() !== 'm-pelea' || !radio.callada || clubVol.k > 0.2) fail('peleando en la calle debía sonar la de pelea y bajar la radio');
  const sp = M.s.src; if (!sp.loop || sp.loopStart !== S.PISTAS.pelea.vuelta[0]) fail('la música de pelea no da la vuelta');
  T(2, { ocupado: true }); if (M.tema !== 'combate') fail('la música se corta en un respiro de la pelea');
  T(4, { ocupado: true }); if (M.tema || radio.callada || clubVol.k !== 1 || !sp.stopT) fail('terminada la pelea debía callarse y devolver la radio');
  T(1, { nivel: 2, pelea: true }); await ya(); T(1, { nivel: 2, pelea: true });
  if (M.tema !== 'persecucion' || van().join() !== 'm-persecucion') fail('con la policía atrás manda la de persecución');
  T(1, { nivel: 2, perdido: 6 }); if (!(M.s.out.gain.last < 0.5)) fail('escondido, la persecución debía bajar');
  T(1, { nivel: 2, perdido: 0 }, () => M.pon('combate')); if (M.tema !== 'combate') fail('la misión manda sobre la policía');
  M.pon(null); T(6, { ocupado: true }); van();
  T(1, { alcanza: true }); if (M.tema !== 'persecucion') fail('persiguiendo a alguien en una misión debía sonar la de persecución');
  T(6, { ocupado: true }); van();
  // en cero: ni suena, ni baja, ni calla la radio
  a.setVolume('musica', 0); pedidos = []; T(3, { nivel: 3 }); if (M.tema || radio.callada || son.length || pedidos.length) fail('con la música en cero igual se mete');
  a.setVolume('musica', 80); M.fondoT = 15;
  // la de fondo: según la hora, entera, con descanso, y se aparta
  const fondo = async (hour) => { M.fondoT = 14; M.f = null; T(4, { hour }); await ya(); T(14, { hour }); return van().join(); };
  const fo = []; for (const h of [10, 18, 23, 2]) fo.push(await fondo(h));
  if (fo.join() !== 'm-dia,m-tarde,m-noche,m-noche') fail(`la de fondo según la hora: ${fo}`);
  M.f = null; await fondo(10); T(3, { ocupado: true }); if (!M.f || M.f.out.gain.last !== 0) fail('con la radio prendida, la de fondo debía apartarse');
  T(2, {}); if (!(M.f && M.f.out.gain.last > 0)) fail('si fue un momento, la de fondo vuelve');
  T(10, { pelea: true }); if (M.f) fail('con la pelea, la de fondo no se va');
  T(5, {}); van(); await fondo(10); van(); T(88, {}); let calla = 0; while (!son.length && calla < 300) { T(1, {}); await ya(); calla++; }
  if (!(calla >= 55 && calla <= 130)) fail(`entre una pieza de fondo y la otra descansa ${calla} s`);
  // si el archivo no llega, la fabricada
  const M2 = new Musica(a, radio); falla = /m-/; for (const k in S.PISTAS) S.cargaPista(a.ctx, k); await ya();
  for (let i = 0; i < 9; i++) { M2.update(DT, { pelea: true }); } // (baja de nuevo: todas salieron de la lista)
  await ya(); son.length = 0; const n0 = nodes;
  for (let t = 0; t < 7; t += DT) { M2.update(DT, { pelea: true }); advance(a.ctx, DT); }
  if (!M2.s || M2.s.src || nodes - n0 < 50) fail('sin la grabación debía tocarse la música fabricada');
  M2.update(DT, {}); M2.para(); falla = null; salto += 60000;

  // la gente
  const st = { hits: 0, kos: 0, combos: 0, hurt: 0, down: 0 }, F = { stats: st, duel: null, threat: null }, G = new Algarabia(a, F);
  const P0 = { x: 0, z: 0 }, peds = (n) => Array.from({ length: n }, (_, i) => ({ pos: { x: 3 + (i % 5), z: 3 }, down: 0 }));
  const U = (s, e) => { for (let t = 0; t < s; t += DT) { G.update(DT, { pos: P0, peds: [], ...e }); advance(a.ctx, DT); } };
  van(); U(3, { peds: peds(8) }); if (son.length) fail('sin pelea la gente grita');
  F.duel = { over: false }; U(1, { ruedo: 14, viene: true }); await ya(); U(2, { ruedo: 14, viene: true });
  if (van().join() !== 'fondo' || !(G.f.g.gain.last > 0.3)) fail('en el duelo debía oírse la gente alrededor');
  const gt = []; for (let i = 0; i < 20; i++) { st.hits++; if (i % 4 === 0) st.combos++; U(1, { ruedo: 14 }); gt.push(...van()); }
  if (!(gt.filter((x) => x === 'uuh').length >= 3) || gt.length > 14) fail(`veinte golpes: ${gt}`);
  st.kos++; U(0.5, { ruedo: 14 }); if (van().join() !== 'grito') fail('al caer uno debía gritar la gente');
  const g0 = G.f; F.duel = null; U(10, { ruedo: 14 }); if (G.f || !g0.src.stopT) fail('terminada la pelea la gente sigue gritando');
  st.hits++; U(0.2, { peds: peds(8) }); if (!van().includes('panico')) fail('un golpe en plena vereda debía asustar a la gente');
  U(10, {}); van(); G.sustoT = 0; st.hits++; U(1, { peds: [] }); if (son.length) fail('sin nadie cerca no debe haber gritos');

  // la discoteca: la grabada, sus luces y el cambio de ritmo
  for (const k of Object.keys(S.PISTAS)) await S.cargaPista(a.ctx, k);
  CLUBS.length = 0; const club = { key: 'x', x: 30, z: 0, h: 0, r: 200, area: [], groups: [], line: [], walk: 0 }; addClub(club);
  const noche = { ...base, hour: 1, night: 1, ear }; van();
  await S.cargaPista(a.ctx, 'house'); await S.cargaPista(a.ctx, 'perreo');
  run(a, 2, noche); await ya(); run(a, 7, noche);
  const cs = () => a.ambiente.club.s, mus = son.splice(0).filter((s) => /m-(house|perreo)/.test(s.buffer.k));
  if (mus.length !== 1 || !cs() || !cs().rec) fail(`en la discoteca debía sonar una grabada: ${mus.map(clave)}`);
  else {
    const pulsos = (secs) => { let n = 0, antes = 0; run(a, secs, noche, () => { const p = club.pulse(); if (p > antes + 0.3) n++; antes = p; }); return n; };
    const bpm = S.PISTAS[cs().rec.cual].bpm, n = pulsos(30);
    if (Math.abs(n - bpm / 2) > 2) fail(`las luces pulsan ${n} veces en 30 s, no ${bpm / 2}`);
    const e0 = cs().style; run(a, 90, noche); await ya(); run(a, 20, noche);
    const otra = son.splice(0).filter((s) => /m-(house|perreo)/.test(s.buffer.k));
    if (cs().style === e0 || otra.length !== 1) fail(`tras una pasada debía cambiar de ritmo (${e0} a ${cs().style}, ${otra.length})`);
    const b2 = S.PISTAS[cs().rec.cual].bpm, n2 = pulsos(30); if (Math.abs(n2 - b2 / 2) > 2) fail(`tras el cambio las luces pulsan ${n2} veces en 30 s, no ${b2 / 2}`);
  }
  CLUBS.length = 0; Src.prototype.start = start0; Date.now = ahora;
  console.log(`grabados: ${Object.keys(S.BANCOS).length} archivos de efectos y ${Object.keys(S.PISTAS).length} músicas, ${(peso / 1e6).toFixed(1)} MB; choques, frenadas, explosiones, música, gente y discoteca`);
}

console.log(errors ? `\n${errors} FALLAS` : '\nSonido: todo en orden');
process.exit(errors ? 1 : 0);
