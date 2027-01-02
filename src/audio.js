// Sonido del juego con Web Audio. Casi todo se sintetiza aquí mismo; lo grabado está hecho con Higgsfield para este juego, así que
// no hay licencias de terceros de por medio: el motor y el arranque del vehículo que se maneja (motormuestras.js) y los frenazos,
// choques, explosiones, golpes, la gente y las músicas (sonidos.js). Mientras algo grabado llega, o si no llega, suena el sintetizado.
// Motor sintetizado (el de los carros que pasan, y el propio mientras llega el grabado), ruido de llantas y viento, chirrido de llantas, golpes con
// latas y vidrios, puertas, arranque, pito, frenos de aire de los buses, pasos, lluvia (afuera, sobre el techo
// del carro, plumas y llantas en la calle mojada), olas del río y el ambiente de cada zona (ambiente.js).
// Arranca con el toque de "Jugar" (iOS lo exige).
//
// Canales: todo pasa por `master` (volumen general y silencio). Debajo hay cuatro con su propio volumen:
//   fx    → motor, llantas, golpes, pito, sirenas, pasos
//   amb   → calle, lluvia, río, gente, animales (dentro del carro suena más apagado: `cabin`)
//   radioBus → la radio del carro (radio.js)
//   musBus → la música del juego: peleas, persecuciones y la de fondo (musica.js)
// Los volúmenes (0 a 100) se guardan en este navegador ('gye-volumen') y se cambian en Opciones.
import { esMovil } from './equipo.js';
import { Ambiente } from './ambiente.js';
import { maxDe, fichaDe } from './fichas.js';
import { MotorMuestras, motorDe, cargaMotor, motorListo } from './motormuestras.js';
import { cargaBanco, bancoListo, escoge } from './sonidos.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = Math.random;

export const VOLUMES = [
  { key: 'general', icon: '🔊', label: 'Volumen general', def: 80 },
  { key: 'carro', icon: '🚗', label: 'Motor y carro', def: 80 },
  { key: 'ambiente', icon: '🌧️', label: 'Calle, lluvia y ambiente', def: 80 },
  { key: 'radio', icon: '📻', label: 'Radio', def: 80 },
  { key: 'musica', icon: '🎵', label: 'Música del juego', def: 80 },
];
const VOL_KEY = 'gye-volumen';

export class CityAudio {
  constructor() {
    this.ctx = null;
    try { this.muted = localStorage.getItem('gye-sound') === 'off'; } catch { this.muted = false; } // sin almacenamiento
    this.vol = Object.fromEntries(VOLUMES.map((v) => [v.key, v.def]));
    try {
      const saved = JSON.parse(localStorage.getItem(VOL_KEY) || '{}');
      for (const v of VOLUMES) if (saved && Number.isFinite(saved[v.key])) this.vol[v.key] = clamp(Math.round(saved[v.key]), 0, 100);
    } catch { /* sin almacenamiento o dato roto: quedan los de fábrica */ }
    this.hornOn = false;
    this.hitCool = 0;
    this.live = 0; // sonidos cortos que están sonando ahora
    this.maxLive = esMovil ? 16 : 26; // el ambiente no pasa de aquí
    this.ambiente = new Ambiente(this);
    this.lastVeh = undefined; this.stepAcc = 0; this.stepSide = 1; this.wiperT = 0; this.wasFast = false; this.nearWasFast = false;
  }

  // ganancia de cada canal según su volumen (80 = como salió de fábrica)
  busGain(key) { return this.solo && key !== 'general' && key !== 'carro' ? 0 : key === 'general' ? this.vol.general / 100 : this.vol[key] / 80; }
  // volumen de la voz de los locutores (speechSynthesis no pasa por Web Audio)
  get voiceVol() { return this.muted ? 0 : clamp((this.vol.general / 80) * (this.vol.radio / 80), 0, 1); }

  setVolume(key, v) {
    if (!(key in this.vol)) return false;
    this.vol[key] = clamp(Math.round(v), 0, 100);
    let ok = true;
    try { localStorage.setItem(VOL_KEY, JSON.stringify(this.vol)); } catch { ok = false; }
    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (key === 'general') { if (!this.muted) this.master.gain.setTargetAtTime(this.busGain('general'), t, 0.04); }
      else ({ carro: this.fx, ambiente: this.ambOut, radio: this.radioBus, musica: this.musBus })[key].gain.setTargetAtTime(this.busGain(key), t, 0.04);
    }
    return ok;
  }

  // probando un vehículo desde el panel (prueba.js): se oye solo ese vehículo (motor, llantas, golpes y pito), sin radio, calle,
  // lluvia ni los carros que pasan. No hay vuelta: al terminar la prueba se recarga la página, y los volúmenes guardados no cambian
  soloCarro() {
    if (this.solo) return;
    this.solo = true;
    if (!this.ctx) return; // lo que falta lo pone start()
    for (const b of [this.ambOut, this.radioBus, this.musBus]) { b.gain.cancelScheduledValues(this.ctx.currentTime); b.gain.value = 0; }
    this.aclara(1.8);
  }

  // un motor tranquilo es casi todo grave, y el parlante de un teléfono no da graves: se le suben los armónicos de encima, que
  // en el juego los ponen las llantas, el viento y la calle (también lo usa el panel, motor.js). k: cuánto más fuerte
  aclara(k = 1) {
    const f = (this.claro = this.ctx.createBiquadFilter()), g = this.ctx.createGain();
    f.type = 'highshelf'; f.frequency.value = 150; f.gain.value = 20; g.gain.value = k;
    f.connect(g).connect(this.fx);
    this.claroK = k; // el motor grabado ya trae sus armónicos: solo sube el volumen
    for (const n of [this.eng, this.boxer, this.rough.g]) { n.disconnect(); n.connect(f); }
  }

  // llamar dentro de un toque o clic
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.busGain('general');
    // un compresor suave evita picos cuando suenan varias cosas a la vez
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.out = comp; // la salida final (las pruebas miden aquí el nivel)
    // canales con volumen propio
    this.fx = ctx.createGain(); this.fx.gain.value = this.busGain('carro'); this.fx.connect(this.master);
    this.ambOut = ctx.createGain(); this.ambOut.gain.value = this.busGain('ambiente'); this.ambOut.connect(this.master);
    this.radioBus = ctx.createGain(); this.radioBus.gain.value = this.busGain('radio'); this.radioBus.connect(this.master);
    this.musBus = ctx.createGain(); this.musBus.gain.value = this.busGain('musica'); this.musBus.connect(this.master);
    // la calle oída desde dentro del carro: más baja y sin agudos (vidrios arriba)
    this.cabin = ctx.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 16000; this.cabin.Q.value = 0.5;
    this.amb = ctx.createGain(); this.amb.gain.value = 1;
    this.amb.connect(this.cabin).connect(this.ambOut);

    // ruidos base (un segundo y medio en bucle)
    this.white = this.noiseBuffer('white');
    this.brown = this.noiseBuffer('brown');
    this.patter = this.patterBuffer();

    // motor de un carro moderno: un ronroneo grave y redondo (pocos armónicos, que bajan rápido),
    // el pulso del cigüeñal media octava abajo y un pasabajos sin resonancia; la admisión suena
    // solo cuando se pisa a fondo. Así no suena a moto ni a cortadora de césped.
    const smooth = this.smoothWave();
    this.eng = ctx.createGain(); this.eng.gain.value = 0;
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.Q.value = 0.7;
    this.o1 = ctx.createOscillator(); this.o1.setPeriodicWave(smooth);
    this.o2 = ctx.createOscillator(); this.o2.type = 'sine';
    const g2 = ctx.createGain(); g2.gain.value = 0.45;
    this.o1.connect(this.engF); this.o2.connect(g2).connect(this.engF);
    this.engF.connect(this.eng).connect(this.fx);
    this.o1.start(); this.o2.start();
    this.intake = this.loop(this.brown, 'bandpass', 420, 1.4, 0);
    // ruido de las llantas en el asfalto y del viento: lo que más se oye adentro de un carro andando
    this.road = this.loop(this.brown, 'lowpass', 420, 0.6, 0);
    this.wind = this.loop(this.white, 'lowpass', 1100, 0.5, 0);

    // eléctricos: un zumbido agudo y suave que sube con la velocidad (casi no se oye)
    this.whine = ctx.createGain(); this.whine.gain.value = 0;
    const wf = (this.whineF = ctx.createBiquadFilter()); wf.type = 'bandpass'; wf.Q.value = 6; wf.frequency.value = 900;
    this.w1 = ctx.createOscillator(); this.w1.type = 'sine';
    this.w2 = ctx.createOscillator(); this.w2.type = 'triangle';
    const wg = ctx.createGain(); wg.gain.value = 0.35;
    this.w1.connect(wf); this.w2.connect(wg).connect(wf);
    wf.connect(this.whine).connect(this.fx);
    this.w1.start(); this.w2.start();
    // aspereza del diésel: ruido que late al ritmo del motor
    this.rough = this.loop(this.brown, 'lowpass', 260, 1.2, 0);
    // motor plano enfriado por aire (el Escarabajo): cuatro explosiones disparejas por vuelta del ciclo, que en ralentí se oyen
    // una por una («pop-pop-pop»), y el soplido del ventilador, que sube con las vueltas
    this.ondas = [smooth, this.boxerWave(), this.cruceWave()]; // 2: el V8 de cigüeñal cruzado, por el mismo camino
    this.boxer = ctx.createGain(); this.boxer.gain.value = 0;
    this.boxerF = ctx.createBiquadFilter(); this.boxerF.type = 'lowpass'; this.boxerF.Q.value = 1.1; this.boxerF.frequency.value = 600;
    this.o3 = ctx.createOscillator(); this.o3.setPeriodicWave(this.ondas[1]); this.o3.frequency.value = 10;
    this.o3.connect(this.boxerF).connect(this.boxer).connect(this.fx); this.o3.start();
    this.soplador = this.loop(this.white, 'bandpass', 1200, 1.6, 0);
    // los carros que pasan cerca: otro motor más bajito, y su zumbido si son eléctricos
    this.pass = ctx.createGain(); this.pass.gain.value = 0;
    this.passF = ctx.createBiquadFilter(); this.passF.type = 'lowpass'; this.passF.Q.value = 2; this.passF.frequency.value = 500;
    this.p1 = ctx.createOscillator(); this.p1.setPeriodicWave(smooth);
    this.passPan = this.route(this.pass, this.fx, 0.001);
    this.p1.connect(this.passF).connect(this.pass); this.p1.start();
    this.passTire = this.loop(this.brown, 'bandpass', 520, 0.8, 0, this.passPan || this.fx);
    this.passWhine = ctx.createGain(); this.passWhine.gain.value = 0;
    this.pw = ctx.createOscillator(); this.pw.type = 'sine';
    this.pw.connect(this.passWhine).connect(this.passPan || this.fx); this.pw.start();

    // llantas
    this.skid = this.loop(this.white, 'bandpass', 1900, 9, 0);
    // rumor de ciudad
    this.city = this.loop(this.brown, 'lowpass', 380, 0.7, 0, this.amb);
    // río: ruido que sube y baja como olas
    this.river = this.loop(this.white, 'lowpass', 700, 0.5, 0, this.amb);
    this.wavePhase = 0;
    // lluvia: el siseo de afuera, el fondo grave del aguacero, las gotas que caen cerca,
    // el golpeteo en el techo del carro (se oye solo adentro) y el agua que levantan las llantas
    this.rainHiss = this.loop(this.white, 'bandpass', 2300, 0.35, 0, this.amb);
    this.rainLow = this.loop(this.brown, 'lowpass', 480, 0.6, 0, this.amb);
    this.rainDrops = this.loop(this.patter, 'highpass', 2200, 0.6, 0, this.amb);
    this.roof = this.loop(this.patter, 'lowpass', 1500, 0.9, 0, this.ambOut);
    this.spray = this.loop(this.white, 'highpass', 1700, 0.5, 0, this.fx);

    // pito: dos cuadradas desafinadas
    this.horn = ctx.createGain(); this.horn.gain.value = 0;
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 1800;
    for (const f of [392, 494]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(hf); o.start(); }
    hf.connect(this.horn).connect(this.fx);
    if (this.solo) this.aclara(1.8);

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
    });
  }

  // onda con armónicos que caen rápido (casi senoidal, con algo de cuerpo)
  smoothWave() {
    const n = 9, re = new Float32Array(n), im = new Float32Array(n);
    const amp = [0, 1, 0.55, 0.22, 0.12, 0.05, 0.03, 0.015, 0.008];
    for (let i = 1; i < n; i++) im[i] = amp[i];
    return this.ctx.createPeriodicWave(re, im);
  }

  // un ciclo completo de un V8 de cigüeñal cruzado (el Mustang): ocho explosiones (la nota 8), que en cada escape salen disparejas
  // (las notas 2 a 6): de ahí el gorgoteo
  cruceWave() {
    const amp = [0, 0.1, 0.34, 0.2, 0.85, 0.36, 0.5, 0.16, 1, 0.14, 0.3, 0.16, 0.42, 0.1, 0.18, 0.07, 0.4, 0.05, 0.1, 0.05, 0.14, 0.03, 0.06, 0.03, 0.16], n = amp.length;
    const re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 1; i < n; i++) { const f = i * i * 1.9; re[i] = amp[i] * Math.cos(f); im[i] = amp[i] * Math.sin(f); }
    return this.ctx.createPeriodicWave(re, im);
  }

  // un ciclo completo del motor plano: la nota es la 4 (las cuatro explosiones) y las de al lado, que en un motor parejo no
  // existen, lo hacen cojear
  boxerWave() {
    const amp = [0, 0.16, 0.42, 0.3, 1, 0.26, 0.4, 0.2, 0.5, 0.14, 0.24, 0.1, 0.26, 0.06, 0.12, 0.05, 0.12], n = amp.length;
    const re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 1; i < n; i++) { re[i] = amp[i] * Math.cos(i * i * 0.7); im[i] = amp[i] * Math.sin(i * i * 0.7); }
    return this.ctx.createPeriodicWave(re, im);
  }

  noiseBuffer(kind) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
  }

  // gotas sueltas: dos segundos de golpecitos al azar, para el techo del carro y el piso
  patterBuffer() {
    const ctx = this.ctx, sr = ctx.sampleRate, n = Math.floor(sr * 2);
    const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    for (let k = 0; k < 150; k++) {
      const at = Math.floor(R() * (n - sr * 0.03)), len = Math.floor(sr * (0.003 + R() * 0.008)), amp = 0.25 + R() * R() * 0.75;
      const tone = 180 + R() * 500, body = Math.floor(sr * 0.022);
      for (let i = 0; i < len; i++) d[at + i] += (R() * 2 - 1) * amp * (1 - i / len) ** 2;
      for (let i = 0; i < body; i++) d[at + i] += Math.sin((i / sr) * tone * 6.283) * amp * 0.5 * (1 - i / body) ** 2;
    }
    return buf;
  }

  loop(buf, type, freq, q, vol, bus = this.fx) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(bus);
    src.start(0, Math.random() * 1.4);
    return { g, f };
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('gye-sound', m ? 'off' : 'on'); } catch { /* sin almacenamiento */ }
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.busGain('general'), this.ctx.currentTime, 0.05);
  }

  // conecta un sonido a su canal, con paneo si hace falta (devuelve el paneo, o null)
  // una muestra corta por el canal que se está ajustando en Opciones, para oír cuánto quedó
  sample(key) {
    if (!this.ctx || this.muted) return;
    if (key === 'carro') {
      this.blip({ type: 'sawtooth', f0: 392, f1: 392, dur: 0.22, vol: 0.09, filter: 2200, bus: this.fx });
      this.blip({ type: 'sawtooth', f0: 494, f1: 494, dur: 0.22, vol: 0.07, filter: 2200, bus: this.fx });
    } else if (key === 'ambiente') {
      for (let i = 0; i < 3; i++) this.blip({ f0: 2600 + i * 320, f1: 3500 + i * 260, dur: 0.09, vol: 0.07, at: i * 0.12, bus: this.ambOut });
    } else if (key === 'radio') {
      [330, 415, 494].forEach((f, i) => this.blip({ type: 'triangle', f0: f, f1: f, dur: 0.24, vol: 0.09, at: i * 0.11, bus: this.radioBus }));
    } else if (key === 'musica') {
      [220, 262, 330, 440].forEach((f, i) => this.blip({ type: 'triangle', f0: f, f1: f, dur: 0.3, vol: 0.09, at: i * 0.13, bus: this.musBus }));
    } else {
      this.blip({ f0: 660, f1: 660, dur: 0.16, vol: 0.1, bus: this.master });
      this.blip({ f0: 880, f1: 880, dur: 0.2, vol: 0.09, at: 0.13, bus: this.master });
    }
  }

  route(node, bus = this.fx, pan = 0) {
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
      node.connect(p).connect(bus);
      return p;
    }
    node.connect(bus);
    return null;
  }

  // una salida ya paneada para varios sonidos seguidos del mismo sitio (un solo nodo de paneo para todos)
  panOut(bus = this.fx, pan = 0) {
    if (!pan || !this.ctx.createStereoPanner) return bus;
    const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    p.connect(bus);
    return p;
  }

  // cuenta un sonido corto mientras suena (el ambiente no dispara más si ya hay muchos)
  track(src) { this.live++; src.onended = () => { this.live--; }; }

  // un sonido corto con envolvente
  petardos(k) {
    for (let i = 0, n = 2 + Math.floor(Math.random() * 3 * k), at = 0.03; i < n; i++, at += 0.05 + Math.random() * 0.09) {
      this.blip({ type: 'square', f0: 210 + Math.random() * 90, f1: 55, dur: 0.05, vol: 0.075 * k, at, filter: 1500 });
      this.blip({ type: 'sawtooth', f0: 1500 + Math.random() * 900, f1: 300, dur: 0.025, vol: 0.03 * k, at, filter: 3200 });
    }
  }
  blip({ type = 'sine', f0, f1, dur, vol, at = 0, filter, bus, pan, out }) {
    const ctx = this.ctx, t = ctx.currentTime + at;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o.connect(g);
    if (filter) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; node = g.connect(fl); }
    if (out) node.connect(out); else this.route(node, bus || this.fx, pan);
    o.start(t); o.stop(t + dur + 0.05);
    this.track(o);
  }

  // un golpe de ruido filtrado que se apaga (latas, vidrios, pasos, aire)
  burst({ buf, type = 'bandpass', f, f1, q = 1, dur, vol, at = 0, attack = 0.004, bus, pan, out }) {
    const ctx = this.ctx, t = ctx.currentTime + at;
    const src = ctx.createBufferSource(); src.buffer = buf || this.white;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (out) src.connect(fl).connect(g).connect(out); else this.route(src.connect(fl).connect(g), bus || this.fx, pan);
    src.start(t, R() * 1.2); src.stop(t + dur + 0.03);
    this.track(src);
  }

  // un sonido grabado corto (sonidos.js). Devuelve la fuente, o null si todavía no llega: entonces quien lo pide hace sonar el
  // sintetizado, y el grabado queda pedido para la próxima
  grabada(banco, clave, { vol = 1, tono = 1, at = 0, pan = 0, bus } = {}) {
    const buf = bancoListo(banco);
    if (!buf) { cargaBanco(this.ctx, banco); return null; }
    const ctx = this.ctx, t = ctx.currentTime + at, [ini, dur] = escoge(banco, clave);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.playbackRate.value = tono; g.gain.value = vol;
    this.route(src.connect(g), bus || this.fx, pan);
    src.start(t, ini); src.stop(t + dur / tono);
    this.track(src);
    return src;
  }

  // un choque, según lo fuerte que fue: toque, lata que se arruga, o vidrios y pedazos que caen
  choque(strength) {
    const t = this.ctx.currentTime, seguido = t - (this.choqueT ?? -9) < 1.2; // rebotando contra lo mismo no se repite el estruendo
    const clave = strength > 13 && !seguido ? 'choque3' : strength > 7.5 ? 'choque2' : 'choque1';
    if (!this.grabada('carro', clave, { vol: clamp(0.45 + strength / 26, 0.5, 1.15), tono: 0.94 + R() * 0.12 })) return false;
    if (clave === 'choque3') this.choqueT = t;
    return true;
  }

  // el chirrido de las llantas: una de las frenadas grabadas, que se repite mientras dure. k: 0 a 1. Devuelve false si no ha llegado
  frenazo(k, slip, wet, pesado) {
    const ctx = this.ctx, t = ctx.currentTime, c = this.chirrido, buf = bancoListo('carro');
    if (!buf) return false;
    if (k > 0.02) {
      if (c) c.fin = 0;
      else {
        const [ini, dur] = escoge('carro', 'frenazo'), src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        src.buffer = buf; src.loop = true; src.loopStart = ini; src.loopEnd = ini + dur;
        g.gain.value = 0; f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = 9000;
        src.connect(f).connect(g).connect(this.fx); src.start(t, ini + R() * dur * 0.8);
        this.chirrido = { src, g, f, fin: 0, base: 0.96 + R() * 0.08 };
      }
    } else if (!c) return true;
    else if (!c.fin) c.fin = t + 0.5; // se apaga; si vuelve a patinar antes, sigue la misma
    else if (t > c.fin) { c.src.stop(t); this.chirrido = null; return true; }
    const q = this.chirrido, S = (p, v, h) => p.setTargetAtTime(v, t, h);
    S(q.g.gain, k * 0.5 * (1 - wet * 0.55), k > 0.02 ? 0.05 : 0.09); // mojado, patina más callado y sin el agudo
    S(q.f.frequency, 9000 - wet * 6500, 0.1);
    S(q.src.playbackRate, q.base * (pesado ? 0.8 : 1) * (0.94 + clamp(slip, 0, 12) * 0.012), 0.08);
    return true;
  }

  thud(strength) {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.brown;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260 + strength * 30;
    const g = ctx.createGain();
    const v = clamp(strength / 14, 0.15, 1) * 1.4;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(f).connect(g).connect(this.fx);
    src.start(t, Math.random()); src.stop(t + 0.4);
    this.blip({ type: 'triangle', f0: 120, f1: 45, dur: 0.25, vol: v * 0.5 });
    // golpe fuerte: la lata que se arruga; más fuerte todavía: vidrios que caen
    if (strength > 8) this.burst({ f: 2400 + R() * 900, f1: 900, q: 0.9, dur: 0.16 + R() * 0.1, vol: clamp((strength - 6) / 14, 0.1, 0.6) * 0.4 });
    if (strength > 13) {
      const n = 4 + Math.floor(R() * 4);
      for (let i = 0; i < n; i++) {
        const fq = 3200 + R() * 3600;
        this.blip({ f0: fq, f1: fq * 0.97, dur: 0.08 + R() * 0.25, vol: 0.02 + R() * 0.03, at: 0.04 + R() * 0.45, pan: R() - 0.5 });
      }
      this.burst({ type: 'highpass', f: 5000, q: 0.7, dur: 0.5, vol: 0.06, at: 0.03 });
    }
  }

  // puerta del carro: el clic de la manija y el golpe al cerrar
  door(at = 0) {
    this.blip({ type: 'square', f0: 1900, f1: 1300, dur: 0.02, vol: 0.02, at, filter: 3000 });
    this.burst({ buf: this.brown, type: 'lowpass', f: 420, dur: 0.14, vol: 0.5, at: at + 0.22 });
    this.blip({ type: 'triangle', f0: 150, f1: 70, dur: 0.1, vol: 0.12, at: at + 0.22 });
  }

  // el arranque que sí prende (un eléctrico solo da su aviso de «listo»)
  ignition(ev, at = 0) {
    if (ev) {
      this.blip({ f0: 660, f1: 660, dur: 0.14, vol: 0.035, at });
      this.blip({ f0: 990, f1: 990, dur: 0.22, vol: 0.035, at: at + 0.15 });
      return;
    }
    for (let i = 0; i < 3; i++) this.blip({ type: 'sawtooth', f0: 78 + i * 6, f1: 58, dur: 0.09, vol: 0.07, at: at + i * 0.1, filter: 520 });
    this.blip({ type: 'sawtooth', f0: 60, f1: 130, dur: 0.28, vol: 0.06, at: at + 0.3, filter: 480 });
  }

  // frenos de aire de un bus o un tráiler al detenerse
  airBrake(vol = 0.06, pan = 0, bus) {
    this.burst({ type: 'highpass', f: 2600, q: 0.6, dur: 0.55, vol, attack: 0.02, pan, bus });
    this.burst({ type: 'bandpass', f: 900, q: 1.5, dur: 0.12, vol: vol * 0.8, pan, bus });
  }

  // una llanta que entra a un charco: el golpe del agua y las gotas que caen después (k: 0 a 1,2)
  charco(k, pan = 0) {
    if (!this.ctx || this.muted || this.live > 40) return;
    const out = this.panOut(this.fx, pan);
    this.burst({ buf: this.brown, type: 'lowpass', f: 420 + k * 160, dur: 0.16 + k * 0.08, vol: 0.16 * k, attack: 0.012, out });
    this.burst({ type: 'bandpass', f: 1900 + R() * 700, f1: 750, q: 0.5, dur: 0.26 + k * 0.26, vol: 0.075 * k, attack: 0.03, out });
    if (k > 0.35) this.burst({ type: 'highpass', f: 3600, q: 0.5, dur: 0.3, vol: 0.018 * k, at: 0.16, attack: 0.05, out });
  }

  // un paso: el golpe sordo del zapato, el roce, y el chapoteo si la calle está mojada
  step(run, wet) {
    this.stepSide = -this.stepSide;
    const pan = this.stepSide * 0.07, v = run ? 0.3 : 0.2;
    this.burst({ buf: this.brown, type: 'lowpass', f: 300 + R() * 140, dur: 0.08, vol: v, pan });
    this.burst({ f: 1500 + R() * 900, q: 1.2, dur: 0.035, vol: v * 0.07, pan });
    if (wet > 0.3) this.burst({ type: 'highpass', f: 2600, q: 0.6, dur: 0.11, vol: 0.02 * wet * (run ? 1.5 : 1), pan });
  }

  // plumas del parabrisas: ida y vuelta
  wiper() {
    this.burst({ type: 'bandpass', f: 500, f1: 900, q: 1.4, dur: 0.16, vol: 0.03, attack: 0.05, bus: this.ambOut, pan: -0.2 });
    this.burst({ buf: this.brown, type: 'lowpass', f: 300, dur: 0.05, vol: 0.12, at: 0.17, bus: this.ambOut, pan: 0.25 });
    this.burst({ type: 'bandpass', f: 900, f1: 500, q: 1.4, dur: 0.16, vol: 0.026, attack: 0.05, at: 0.42, bus: this.ambOut, pan: 0.2 });
    this.burst({ buf: this.brown, type: 'lowpass', f: 300, dur: 0.05, vol: 0.1, at: 0.59, bus: this.ambOut, pan: -0.25 });
  }

  // un carro que explota: estruendo grave y ruido que se apaga (más bajo de lejos)
  boom(dist) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx, t = ctx.currentTime;
    const k = clamp(1 - dist / 260, 0.05, 1), lejos = dist > 95;
    if (this.grabada('explosion', lejos ? 'lejos' : 'cerca', { vol: lejos ? 0.35 + k * 1.1 : 0.25 + k, tono: 0.95 + R() * 0.1, at: lejos ? dist / 340 : 0 })) return;
    const src = ctx.createBufferSource(); src.buffer = this.brown;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(1800 * k + 200, t); f.frequency.exponentialRampToValueAtTime(90, t + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(2.6 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    src.connect(f).connect(g).connect(this.fx);
    src.start(t, Math.random()); src.stop(t + 2.3);
    this.blip({ type: 'sine', f0: 95, f1: 28, dur: 1.1, vol: 0.9 * k });
    this.blip({ type: 'triangle', f0: 60, f1: 22, dur: 1.6, vol: 0.5 * k, at: 0.05 });
  }

  // motor que no arranca: el arranque gira, tose y se apaga; un eléctrico solo pita su aviso
  crank(ev) {
    if (ev) {
      this.blip({ type: 'sine', f0: 880, f1: 880, dur: 0.16, vol: 0.05 });
      this.blip({ type: 'sine', f0: 660, f1: 660, dur: 0.22, vol: 0.05, at: 0.22 });
      return;
    }
    for (let i = 0; i < 5; i++) this.blip({ type: 'sawtooth', f0: 72 + Math.random() * 8, f1: 48, dur: 0.12, vol: 0.09, at: i * 0.14, filter: 520 });
    this.blip({ type: 'square', f0: 110, f1: 40, dur: 0.18, vol: 0.06, at: 0.75, filter: 400 });
    this.blip({ type: 'triangle', f0: 900, f1: 700, dur: 0.05, vol: 0.03, at: 0.95 }); // tintineo de algo suelto
  }

  // qué tan fuerte va el motor grabado: en el juego, entre las llantas, la calle y la radio; solo, en una prueba o en el panel, entero
  nivelMotor() { return this.claro ? this.claroK / 1.8 : 0.45; }

  // el motor grabado del vehículo (motormuestras.js), o null mientras llega, si no hay o si está apagado del todo
  grabado(vehicle) {
    const tipo = vehicle && !vehicle.dead ? motorDe(vehicle.t) : null;
    if (this.mm && (this.mm.tipo !== tipo || this.mmDe !== vehicle)) { this.mm.quita(vehicle ? 0.03 : 0.08); this.mm = null; }
    if (!tipo) return null;
    if (!this.mm) {
      const buf = motorListo(tipo);
      if (buf) { this.mm = new MotorMuestras(this.ctx, this.fx, tipo, buf); this.mmDe = vehicle; this.aguja = 0.14; } else cargaMotor(this.ctx, tipo);
    }
    return this.mm || null;
  }

  // cuánto le pesa la cuesta (0 a 1), según lo que ese vehículo sube: a uno chico lo ahoga una loma que un 4x4 ni siente
  esfuerzo(v) {
    const s = (v.fis ? v.fis.cuesta : v.cuesta) || 0, sube = (v.throttle || 0) < 0 ? -s : s;
    if (sube < 0.03) return 0;
    const f = fichaDe(v.type, v.t);
    return clamp((sube - 0.03) / (0.38 * ((f && f.pend) || 0.35) - 0.03), 0, 1);
  }

  // env: { vehicle, cerca (a pie: el carro al que se puede subir, para ir bajando su motor), night (0 a 1), nearRiver (metros),
  // near (el carro que pasa), burn, y lo que usa el ambiente:
  // hour, rain y wet (0 a 1), foot (velocidad a pie), zone, tier, wild, airport, scene (traffic.soundScene), ear;
  // soloMotor: un vehículo parado en el panel, solo su motor y su pito (motor.js) }
  update(dt, env) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const { vehicle, night, nearRiver, burn } = env, near = this.solo ? null : env.near;
    const rain = env.rain || 0, wet = env.wet || 0;
    const t = this.ctx.currentTime, S = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k);

    // ---- subir y bajarse: puerta y arranque ----
    if (vehicle !== this.lastVeh) {
      if (this.lastVeh !== undefined) {
        if (!env.soloMotor) this.door();
        if (vehicle && !vehicle.dead) {
          const sn = vehicle.t.snd || {}, en = env.soloMotor ? 0.02 : 0.45;
          if (sn.ev || sn.hybrid) this.ignition(true, en); else this.porPrender = t + en;
        }
      }
      if (!vehicle || vehicle.dead) this.porPrender = 0;
      this.prendeEn = 0;
      this.lastVeh = vehicle || null; this.wasFast = false; this.stepAcc = 1.2;
    }
    // dentro del carro la calle se oye apagada
    S(this.cabin.frequency, vehicle ? 2400 : 16000, 0.25);
    S(this.amb.gain, vehicle ? 0.62 : 1, 0.25);
    const mm = this.grabado(vehicle);
    if (!vehicle && env.cerca && !env.cerca.dead) cargaMotor(this.ctx, motorDe(env.cerca.t));
    // el arranque: el grabado, si ya está o llega enseguida; si no, el de siempre
    if (this.porPrender) {
      const falta = this.porPrender - t;
      if (mm) { this.prendeEn = t + mm.arranca(Math.max(0, falta), this.nivelMotor()); this.pisando = Math.max(t, this.porPrender) + 0.4; this.porPrender = 0; }
      else if (falta < (vehicle && motorDe(vehicle.t) ? -0.5 : 0)) { this.ignition(false); this.porPrender = 0; }
    }

    // ---- motor ----
    if (vehicle) {
      const sp = vehicle.absSpeed, max = maxDe(vehicle);
      // seis cambios: con el pie suave pasa de cambio temprano (motor tranquilo, como un carro
      // moderno); pisando a fondo estira cada cambio
      const snd = vehicle.t.snd || { p: vehicle.type === 'pickup' ? 0.7 : 1, rough: 0 }, marchas = snd.marchas || 6; // (carmodels.js, sound)
      const r = clamp(sp / max, 0, 1) * marchas;
      const gear = Math.min(marchas - 1, Math.floor(r));
      const inGear = r - gear;
      const load = clamp(Math.abs(vehicle.throttle || 0), 0, 1);
      let rpm = vehicle.rpm ?? clamp(0.14 + (gear === 0 ? inGear * 0.3 : 0.1 + inGear * (0.3 + load * 0.45)) + load * 0.05, 0.14, 1);
      // en una cuesta, pisando, la caja se queda en un cambio bajo y el motor va arriba de vueltas
      const esf = vehicle.rpm === undefined && load > 0.3 ? this.esfuerzo(vehicle) : 0;
      if (esf) rpm += (Math.max(rpm, (0.83 + 0.25 * clamp(sp / max, 0, 0.5) + 0.008 * Math.sin(t * 4.1)) * clamp(0.5 + sp / 8, 0.5, 1)) - rpm) * esf * clamp((load - 0.3) / 0.3, 0, 1);
      this.rpm = rpm;
      const f = (26 + rpm * 150) * (snd.p || 1);
      if (this.claro) S(this.claro.gain, 20 - 10 * clamp((rpm - 0.14) / 0.3, 0, 1)); // subido de vueltas ya trae sus agudos
      // eléctrico: sin motor, solo el zumbido; híbrido: en silencio cuando va despacio y sin pisar fuerte
      const electric = snd.ev || (snd.hybrid && sp < 7 && load < 0.7);
      S(this.o1.frequency, f, 0.06);
      S(this.o2.frequency, f / 2, 0.06);
      S(this.engF.frequency, (170 + rpm * 520 + load * 380) * (snd.v8 ? 0.8 : 1) * (snd.brillo || 1), 0.1);
      // destrozado: el motor está apagado; al pisar, el arranque gira y no prende
      const dead = !!vehicle.dead, dmg = vehicle.damage || 0;
      const sput = !dead && dmg > 0.72 && vehicle.mis ? 0.25 : 1; // falla: el motor se corta a ratos
      this.crankT = (this.crankT || 0) - dt;
      if (dead && (vehicle.wantThrottle || 0) > 0.2 && this.crankT <= 0) { this.crank(snd.ev); this.crankT = snd.ev ? 1.6 : 1.4; }
      // el escape del tuneado truena al soltar el acelerador después de pisarlo, y al pasar de cambio
      if (snd.petardeo && !dead) {
        const antes = this.pisa || 0;
        if (rpm > 0.4 && ((load < 0.15 && antes > 0.5) || (load > 0.5 && gear > (this.cambio || 0)))) this.petardos(snd.petardeo * (load < 0.15 ? 1 : 0.6));
        this.pisa = load < 0.15 ? 0 : Math.max(load, antes - dt * 2); this.cambio = gear;
      }
      // golpeteo y ruido metálico de un motor muy golpeado
      this.knockT = (this.knockT || 0) - dt;
      if (!dead && !electric && dmg > 0.72 && this.knockT <= 0) {
        this.knockT = 0.08 + (1 - load) * 0.25 + Math.random() * 0.12;
        this.blip({ type: 'square', f0: 140 + rpm * 120, f1: 70, dur: 0.05, vol: 0.018 + load * 0.02, filter: 900 });
      }
      if (mm) { // el grabado: la aguja no salta de un cambio a otro, baja en un instante
        this.aguja += (rpm - this.aguja) * (1 - Math.exp(-dt / 0.07));
        const prendido = !electric && (t >= this.prendeEn || (load > 0.3 && t >= this.pisando));
        mm.pon(this.aguja, load, esf, prendido ? this.nivelMotor() * Math.sqrt(snd.vol || 1) * sput : 0, snd.brillo || 1);
      }
      S(this.eng.gain, mm || electric || dead ? 0 : (0.03 + load * 0.045 + rpm * 0.02) * (snd.cruce ? 0.7 : snd.v8 ? 1.35 : snd.boxer ? 0.45 : snd.rough ? 1.1 : 1) * (snd.vol || 1) * sput, electric ? 0.25 : 0.05);
      const onda = snd.cruce ? 2 : 1, plano = (snd.boxer || snd.cruce) && !dead && !mm ? sput : 0, aire = snd.boxer ? plano : 0; // el ventilador, solo el plano
      if (onda !== (this.cicloOnda || 1)) { this.cicloOnda = onda; this.o3.setPeriodicWave(this.ondas[onda]); }
      S(this.boxer.gain, plano * (0.035 + load * 0.05 + rpm * 0.02) * (snd.cruce ? 1.25 : 1), 0.05);
      S(this.o3.frequency, f / 4, 0.06);
      S(this.boxerF.frequency, 420 + rpm * 900 + load * 700, 0.1);
      S(this.soplador.g.gain, aire * (0.004 + rpm * 0.02 + load * 0.004), 0.12);
      S(this.soplador.f.frequency, 800 + rpm * 2100, 0.1);
      S(this.intake.g.gain, mm || electric || dead ? 0 : load * rpm * 0.03 * (snd.aire || 1) * sput, 0.12);
      S(this.intake.f.frequency, 260 + rpm * 700, 0.1);
      const v = env.soloMotor ? 0 : clamp(sp / 30, 0, 1.3);
      const lodo = !electric && snd.barro && !env.soloMotor ? 1 : 0; // llantas de lodo: rugen contra el asfalto y zumban según lo rápido que ruedan
      const k = this.solo ? (electric ? 6.5 : 5) : 1; // probando un vehículo no hay nada más que las tape: las llantas y el viento, al frente y con más agudos
      S(this.road.g.gain, v * (lodo ? 0.085 : 0.045) * k, 0.2);
      S(this.road.f.frequency, this.solo ? 420 + v * 620 : 260 + v * 260, 0.2);
      S(this.wind.g.gain, v * v * 0.018 * k, 0.2);
      const e = this.solo ? 2.5 : 1; // (y el zumbido del motor eléctrico, que se note al pisar)
      const wv = electric ? clamp(sp / 30, 0, 1) * 0.035 + (dead ? 0 : load * 0.012 * e) : lodo * clamp((sp - 4) / 18, 0, 1) * 0.03;
      S(this.whine.gain, wv, 0.12);
      S(this.whineF.frequency, lodo ? 380 : 900, 0.2);
      S(this.w1.frequency, lodo ? 60 + sp * 13 : (260 + sp * 34) * (snd.p || 1), 0.05);
      S(this.w2.frequency, lodo ? 122 + sp * 26.5 : (520 + sp * 68) * (snd.p || 1), 0.05);
      S(this.rough.g.gain, electric || dead ? 0 : ((mm ? 0 : snd.rough || 0) + clamp((dmg - 0.55) * 3, 0, 1) * 0.9) * (0.022 + load * 0.035), 0.1);
      S(this.rough.f.frequency, 120 + rpm * 260, 0.08);
      // llantas
      const slip = vehicle.slip || 0;
      const screech = sp > 4 ? clamp((slip - 2.2) / 6, 0, 1) + (vehicle.braking && sp > 9 ? 0.5 : 0) : 0;
      const big = !!vehicle.metro || !!vehicle.t.trailer || !!vehicle.t.big;
      const grabado = !env.soloMotor && this.frenazo(clamp(screech, 0, 1), slip, wet, big);
      S(this.skid.g.gain, grabado ? 0 : clamp(screech, 0, 1) * 0.22, 0.05);
      S(this.skid.f.frequency, 1600 + Math.sin(t * 13) * 180 + slip * 30 - wet * 500, 0.05);
      // calle mojada: el agua que levantan las llantas
      S(this.spray.g.gain, clamp(wet * 1.4, 0, 1) * clamp(sp / 16, 0, 1.2) * 0.06, 0.2);
      // bus o tráiler que se detiene: sueltan el aire de los frenos
      if (sp > 4) this.wasFast = !env.soloMotor;
      else if (sp < 0.6 && this.wasFast) { this.wasFast = false; if (big && !dead) this.airBrake(0.07); }
      // lluvia sobre el techo y las plumas
      S(this.roof.g.gain, rain * 0.14, 0.4);
      if (rain > 0.12 && !dead) {
        this.wiperT -= dt;
        if (this.wiperT <= 0) { this.wiperT = rain > 0.6 ? 0.95 : 1.5; this.wiper(); }
      }
      // golpes
      this.hitCool -= dt;
      const imp = Math.max(vehicle.impact, vehicle.choque || 0); // suena lo que fue el choque, aunque adentro casi no se sienta
      if (imp > 4 && this.hitCool <= 0) { if (!this.choque(imp)) this.thud(imp); this.hitCool = 0.3; }
    } else {
      S(this.spray.g.gain, 0, 0.2);
      S(this.roof.g.gain, 0, 0.25);
      // a pie: los pasos, al ritmo de lo que avanza
      const foot = env.foot || 0;
      if (foot > 0.6) {
        this.stepAcc += foot * dt;
        const stride = foot > 5 ? 3.05 : 2.1;
        if (this.stepAcc >= stride) { this.stepAcc = 0; this.step(foot > 5, wet); }
      } else this.stepAcc = 1.2;
      S(this.eng.gain, 0, 0.15);
      S(this.intake.g.gain, 0, 0.15);
      S(this.road.g.gain, 0, 0.2);
      S(this.wind.g.gain, 0, 0.2);
      S(this.whine.gain, 0, 0.15);
      S(this.rough.g.gain, 0, 0.15);
      S(this.boxer.gain, 0, 0.15);
      S(this.soplador.g.gain, 0, 0.15);
      S(this.skid.g.gain, 0, 0.05);
      if (this.chirrido) this.frenazo(0, 0, wet);
    }
    // lo grabado se baja cuando va a hacer falta: manejando, los frenazos y choques; con un carro que arde o muy golpeado, las
    // explosiones; a pie un rato, los golpes (los pide fight.js)
    if (!env.soloMotor) {
      this.pideT = (this.pideT ?? 4) - dt;
      if (this.pideT <= 0) {
        this.pideT = 1;
        if (vehicle) cargaBanco(this.ctx, 'carro');
        else if (!this.solo) cargaBanco(this.ctx, 'golpes');
        if (burn || (vehicle && (vehicle.damage || 0) > 0.45)) cargaBanco(this.ctx, 'explosion');
      }
    }
    // el carro de la calle más cercano: se oye pasar (los eléctricos, apenas las llantas)
    if (near && this.passPan && env.ear && near.x !== undefined) S(this.passPan.pan, clamp(((near.x - env.ear.x) * env.ear.rx + (near.z - env.ear.z) * env.ear.rz) / 22, -1, 1), 0.12);
    // un bus que frena cerca también suelta el aire
    if (near && near.big) {
      if (near.sp > 4) this.nearWasFast = true;
      else if (near.sp < 0.6 && this.nearWasFast) { this.nearWasFast = false; this.airBrake(0.05 * clamp(1 - near.d / 45, 0.1, 1) * (vehicle ? 0.5 : 1)); }
    } else this.nearWasFast = false;
    if (near && near.sp > 1) {
      const k = clamp(1 - near.d / 45, 0, 1) ** 2 * clamp(near.sp / 10, 0.3, 1) * (vehicle ? 0.5 : 1);
      const ns = near.snd || { p: near.big ? 0.6 : 1 };
      const ev = !!ns.ev || (ns.hybrid && near.sp < 7);
      S(this.pass.gain, ev ? 0 : k * 0.032 * (ns.v8 || near.big ? 1.5 : 1) * (ns.vol || 1), 0.15);
      const plano = ns.boxer ? 1 : ns.cruce ? 2 : 0; // el Escarabajo, el Mustang y el Impala se reconocen al pasar
      if (plano !== (this.passOnda || 0)) { this.passOnda = plano; this.p1.setPeriodicWave(this.ondas[plano]); }
      S(this.p1.frequency, ((38 + near.sp * 3) * (ns.p || 1)) / (plano ? 4 : 1), plano ? 0.02 : 0.1);
      S(this.passF.frequency, (220 + near.sp * 14) * (plano ? 2.6 : ns.brillo || 1), 0.1);
      S(this.passTire.g.gain, k * clamp(near.sp / 14, 0, 1) * (0.06 + wet * 0.05), 0.15);
      S(this.passTire.f.frequency, 520 + wet * 900, 0.3);
      S(this.passWhine.gain, ev ? k * 0.012 : 0, 0.15);
      S(this.pw.frequency, 300 + near.sp * 36, 0.1);
    } else {
      S(this.pass.gain, 0, 0.3); S(this.passTire.g.gain, 0, 0.3); S(this.passWhine.gain, 0, 0.3);
    }
    S(this.horn.gain, this.hornOn ? 0.12 : 0, 0.015);
    if (env.soloMotor || this.solo) return;

    // un carro ardiendo cerca: crepitar del fuego, más seguido cuanto más arde
    if (burn && burn.d < 70) {
      this.crackT = (this.crackT || 0) - dt;
      if (this.crackT <= 0) {
        const k = clamp(1 - burn.d / 70, 0, 1) * (0.3 + burn.i);
        this.crackT = 0.04 + Math.random() * (0.3 - burn.i * 0.22);
        this.blip({ type: 'square', f0: 1400 + Math.random() * 2400, f1: 500, dur: 0.02 + Math.random() * 0.03, vol: 0.03 * k, filter: 3500 });
        if (Math.random() < 0.15) this.blip({ type: 'triangle', f0: 120, f1: 60, dur: 0.25, vol: 0.05 * k });
      }
    }

    // ---- río ----
    this.wavePhase += dt;
    const w = 0.55 + 0.45 * Math.sin(this.wavePhase * 0.9) * Math.sin(this.wavePhase * 0.37 + 1);
    const riverVol = clamp(1 - ((nearRiver ?? 999) - 15) / 110, 0, 1);
    S(this.river.g.gain, riverVol * (0.05 + w * 0.09), 0.3);
    S(this.river.f.frequency, 500 + w * 500, 0.3);

    // ---- lluvia: siseo, fondo grave del aguacero y gotas que caen cerca ----
    S(this.rainHiss.g.gain, rain * 0.16, 0.4);
    S(this.rainHiss.f.frequency, 2000 + rain * 900, 0.5);
    S(this.rainLow.g.gain, clamp((rain - 0.35) / 0.65, 0, 1) * 0.13, 0.5);
    S(this.rainDrops.g.gain, rain * (vehicle ? 0.04 : 0.17), 0.4);

    // ---- la calle según la zona: rumor, pitos, gente, animales, el cielo (ambiente.js) ----
    this.ambiente.update(dt, env);
  }
}
