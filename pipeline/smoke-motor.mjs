// Prueba en Node del motor y el pito en el panel de administración (src/motor.js): cada vehículo del catálogo suena parado,
// acelera al pisar y vuelve al ralentí al soltar, con los mismos valores que le da el juego; el anterior se corta al cambiar;
// los eléctricos callan parados y zumban al acelerar; y nada de calle, lluvia ni llantas. Uso: node pipeline/smoke-motor.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const lienzo = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => lienzo, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null, addEventListener() {} };
globalThis.addEventListener ||= () => {};
globalThis.window ||= globalThis;
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
globalThis.fetch = async (u) => { const t = fs.readFileSync(new URL('../public/' + String(u).replace(/^\.\//, ''), import.meta.url), 'utf8'); return { ok: true, json: async () => JSON.parse(t) }; };

// un contexto de audio de mentira que guarda el último valor pedido a cada control
let malos = 0, vivos = 0;
const param = (v = 0) => ({ value: v, pon(x) { if (!Number.isFinite(x)) malos++; this.value = x; return this; }, setValueAtTime(x) { return this.pon(x); }, linearRampToValueAtTime(x) { return this.pon(x); }, exponentialRampToValueAtTime(x) { return this.pon(x); }, setTargetAtTime(x) { return this.pon(x); }, cancelScheduledValues() { return this; } });
globalThis.AudioContext = class {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.destination = {}; vivos++; }
  resume() { this.state = 'running'; } suspend() { this.state = 'suspended'; } close() { this.state = 'closed'; vivos--; }
  nodo() { return { gain: param(1), frequency: param(), Q: param(), detune: param(), pan: param(), delayTime: param(), playbackRate: param(1), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(), connect: (n) => n, disconnect() {}, start() {}, stop() {}, setPeriodicWave() {} }; }
  createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
  createPeriodicWave() { return {}; }
};
for (const k of ['Gain', 'BiquadFilter', 'Oscillator', 'BufferSource', 'DynamicsCompressor', 'StereoPanner', 'Delay', 'Convolver', 'WaveShaper']) AudioContext.prototype['create' + k] = function () { return this.nodo(); };

const { CAR_TYPES } = await import('../src/actors.js');
const { Admin } = await import('../src/admin.js');
const { CityAudio } = await import('../src/audio.js');
const { Motor } = await import('../src/motor.js');
await import('../src/motoxy150.js'); // (las motos las trae el tráfico)
const ad = Object.create(Admin.prototype);
ad.getLandmarks = () => null; ad.catalog();
const autos = ad.items.filter((i) => i.tab === 'car');

// el motor grabado que le toca a cada uno (motormuestras.js)
const { MOTORES, motorDe } = await import('../src/motormuestras.js');
const porMotor = {};
for (const i of autos) { const k = motorDe(CAR_TYPES[i.type]); (porMotor[k] ||= []).push(i.type); }
for (const k in porMotor) console.log(`     ${k === 'null' ? 'sin grabar' : k}: ${porMotor[k].join(', ')}`);
check('todos los motores grabados tienen quién los lleve', Object.keys(MOTORES).every((k) => porMotor[k]));
check('ningún eléctrico lleva motor grabado', autos.every((i) => !(CAR_TYPES[i.type].snd || {}).ev || motorDe(CAR_TYPES[i.type]) === null));
check('la Metrovía suena a diésel de bus', Object.keys(CAR_TYPES).filter((k) => /^metro/.test(k) && !(CAR_TYPES[k].snd || {}).ev).every((k) => motorDe(CAR_TYPES[k]) === 'bus'));

const juego = new CityAudio(); juego.start();
const m = new Motor(() => juego);
check('antes del primer toque no hay sonido', !m.suena && !m.a);
m.tick(0.02, autos[0].type);
check('la partida queda en pausa', juego.ctx.state === 'suspended');
m.despierta();
check('con el primer toque suena', m.suena);
// el navegador puede no soltar el sonido todavía: el panel sigue andando, callado
m.a.ctx.state = 'suspended'; for (let i = 0; i < 60; i++) { m.pisa = i > 40; m.tick(0.02, autos.find((q) => /hilux/i.test(q.id)).type); } m.pisa = false;
check('sin permiso para sonar, nada se rompe', !malos && !m.suena, malos); m.a.ctx.state = 'running';

const dt = 1 / 60, corre = (s, tipo) => { for (let i = 0; i < s / dt; i++) { m.a.ctx.currentTime += dt; m.tick(dt, tipo); } };
const mide = (a) => ({ motor: a.eng.gain.value, boxer: a.boxer.gain.value, zumba: a.whine.gain.value, hz: a.o1.frequency.value, calle: a.road.g.gain.value + a.wind.g.gain.value + a.skid.g.gain.value + a.pass.gain.value, dentro: a.eng.gain.value + a.boxer.gain.value });
const mal = { ral: [], ace: [], vuelve: [], calle: [], igual: [], corta: [] };
let electricos = 0;
for (const it of autos) {
  const t = CAR_TYPES[it.type], s = t.snd || {};
  m.tick(dt, it.type);
  const c = mide(m.a); if (c.dentro || c.zumba) mal.corta.push(it.name); // el anterior se corta ya
  corre(0.6, it.type);
  const r = mide(m.a), callado = s.ev || s.hybrid;
  if (callado ? r.dentro > 0 || r.zumba > 0.001 : !(r.dentro > 0.005)) mal.ral.push(it.name);
  // parado y sin pisar, los mismos valores que en el juego
  const g = new CityAudio(); g.start(); g.lastVeh = null; g.update(dt, { vehicle: { t, type: it.type, absSpeed: 0, throttle: 0, damage: 0 }, night: 0 });
  const q = mide(g); if (Math.abs(q.motor - r.motor) > 1e-6 || Math.abs(q.boxer - r.boxer) > 1e-6 || Math.abs(q.hz - r.hz) > 0.01) mal.igual.push(`${it.name} ${q.hz}/${r.hz}`);
  m.pisa = true; let top = 0, zum = 0, hz = 0;
  for (let k = 0; k < 40; k++) { corre(0.1, it.type); const x = mide(m.a); top = Math.max(top, x.dentro); zum = Math.max(zum, x.zumba); hz = Math.max(hz, x.hz); if (x.calle) mal.calle.push(it.name); }
  if (s.ev ? !(zum > 0.012) || top > 0 : !(top > r.dentro * 1.4 && hz > r.hz * 1.5)) mal.ace.push(`${it.name} ${r.dentro.toFixed(3)}→${top.toFixed(3)} ${r.hz.toFixed(0)}→${hz.toFixed(0)} Hz`);
  m.pisa = false; corre(3.5, it.type);
  const f = mide(m.a); if (Math.abs(f.dentro - r.dentro) > 0.002 || Math.abs(f.zumba - r.zumba) > 0.001 || (!callado && Math.abs(f.hz - r.hz) > 2)) mal.vuelve.push(it.name);
  if (s.ev) electricos++;
}
check('al cambiar de vehículo se corta el anterior', !mal.corta.length, mal.corta.slice(0, 5).join(', '));
check(`los ${autos.length} suenan parados (los ${electricos} eléctricos y los híbridos, callados)`, !mal.ral.length, mal.ral.slice(0, 5).join(', '));
check('parados suenan igual que en el juego', !mal.igual.length, mal.igual.slice(0, 5).join(', '));
check('al pisar aceleran', !mal.ace.length, mal.ace.slice(0, 5).join(', '));
check('al soltar vuelven al ralentí', !mal.vuelve.length, mal.vuelve.slice(0, 5).join(', '));
check('sin ruido de calle, viento ni llantas', !mal.calle.length, mal.calle.slice(0, 5).join(', '));

m.pito = true; corre(0.1, autos[0].type); check('el pito suena', m.a.horn.gain.value > 0.1);
m.pito = false; corre(0.1, autos[0].type); check('y se calla al soltar', m.a.horn.gain.value === 0);
m.pisa = m.pito = true; corre(0.5, null);
check('en otra pestaña o con otra ventana encima, silencio', mide(m.a).dentro === 0 && m.a.horn.gain.value === 0 && !m.pisa);
m.calla(true); check('el silencio no toca el sonido del juego', !m.suena && m.a.master.gain.value === 0 && !juego.muted);
m.calla(false); check('y se vuelve a oír', m.suena && m.a.master.gain.value > 0);
const antes = vivos; m.apaga(); check('al cerrar el panel se apaga', !m.a && vivos === antes - 1);
m.despierta(); corre(0.5, autos.find((i) => !(CAR_TYPES[i.type].snd || {}).ev && !(CAR_TYPES[i.type].snd || {}).hybrid).type); check('al abrirlo otra vez suena', mide(m.a).dentro > 0);
check('ningún valor roto', !malos, malos);
console.log(bad ? `${bad} FALLAS` : 'todo bien'); process.exit(bad ? 1 : 0);
