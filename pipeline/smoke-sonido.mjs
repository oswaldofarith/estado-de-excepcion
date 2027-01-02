// Prueba del sonido del juego sin navegador (audio.js y ambiente.js): un contexto de audio simulado que revisa
// cada valor programado (igual que Web Audio: nada de NaN, tiempos negativos ni rampas exponenciales a cero) y
// varios minutos de juego en cada zona, de día, de noche, con toque de queda y con aguacero.
// Revisa además: volumen por canal y que se guarde, que la lluvia suene solo cuando llueve, pasos, puertas,
// arranque, plumas, choques, que cada barrio suene a lo suyo y que nunca se amontonen demasiados sonidos.
// Y los motores grabados (motormuestras.js): que cada archivo esté, cuándo suenan y cuándo queda el sintetizado.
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
  if (VOLUMES.length !== 4) fail('deberían ser cuatro volúmenes');
  for (const v of VOLUMES) if (a.vol[v.key] !== v.def) fail(`volumen de fábrica de ${v.key}: ${a.vol[v.key]}`);
  if (a.fx.gain.value !== 1 || a.ambOut.gain.value !== 1 || a.radioBus.gain.value !== 1 || a.master.gain.value !== 0.8) fail('las ganancias de fábrica no son las esperadas');
  a.setVolume('carro', 40); a.setVolume('ambiente', 0); a.setVolume('radio', 100); a.setVolume('general', 50);
  if (a.fx.gain.last !== 0.5 || a.ambOut.gain.last !== 0 || a.radioBus.gain.last !== 1.25 || a.master.gain.last !== 0.5) fail(`ganancias tras mover: ${a.fx.gain.last} ${a.ambOut.gain.last} ${a.radioBus.gain.last} ${a.master.gain.last}`);
  a.setVolume('general', 250); a.setVolume('carro', -5); a.setVolume('nada', 50);
  if (a.vol.general !== 100 || a.vol.carro !== 0) fail('el volumen se sale de 0 a 100');
  for (const k of ['general', 'carro', 'ambiente', 'radio']) a.sample(k);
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
  console.log('volumen: cuatro canales, de 0 a 100, se guarda y se recupera; apagar con N no se pisa');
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
    if (a.ambOut.gain.value !== 0 || a.radioBus.gain.value !== 0) fail('en la prueba se oye la calle o la radio');
    if (a.pass.gain.last || a.passTire.g.gain.last || a.passWhine.gain.last) fail('en la prueba se oyen los carros que pasan');
    if (!(a.eng.gain.last > 0.03) || !(a.road.g.gain.last > 0.1)) fail(`en la prueba no se oyen motor y llantas: ${a.eng.gain.last} ${a.road.g.gain.last}`);
    run(a, 5, () => env(16.7, ev));
    if (a.eng.gain.last !== 0 || !(a.road.g.gain.last > 0.1) || !(a.whine.gain.last > 0.01)) fail('un eléctrico en la prueba: llantas y zumbido, sin motor');
    a.setVolume('ambiente', 60); a.setVolume('radio', 60);
    if (a.ambOut.gain.last || a.radioBus.gain.last) fail('mover un volumen en la prueba prende la calle o la radio');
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
    const m = MOTORES[k], f = new URL(`../public/motores/${k}.mp3`, import.meta.url);
    if (!fs.existsSync(f)) { fail(`falta public/motores/${k}.mp3`); continue; }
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
  globalThis.fetch = async (u) => { pedidos.push(u); return { ok: !/tuk/.test(u), arrayBuffer: async () => new ArrayBuffer(8) }; };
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

console.log(errors ? `\n${errors} FALLAS` : '\nSonido: todo en orden');
process.exit(errors ? 1 : 0);
