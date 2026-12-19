// Prueba de la radio sin navegador: un contexto de audio simulado que revisa cada valor programado
// (igual que Web Audio: nada de NaN, tiempos negativos ni rampas exponenciales a cero) y diez minutos
// de cada emisora, con canciones, cortinas y locutores. Uso: node pipeline/smoke-radio.mjs
import { Radio, STATIONS } from '../src/radio.js';

let errors = 0, nodes = 0;
const fail = (msg) => { if (errors++ < 20) console.log('FALLA', msg); };
const okNum = (v) => typeof v === 'number' && Number.isFinite(v);

class Param {
  constructor(name, v = 0) { this.name = name; this._v = v; }
  get value() { return this._v; }
  set value(v) { if (!okNum(v)) fail(`${this.name}.value = ${v}`); this._v = v; }
  chk(fn, v, t) { if (!okNum(v)) fail(`${this.name}.${fn} valor ${v}`); if (!okNum(t) || t < 0) fail(`${this.name}.${fn} tiempo ${t}`); return this; }
  setValueAtTime(v, t) { return this.chk('setValueAtTime', v, t); }
  linearRampToValueAtTime(v, t) { return this.chk('linearRamp', v, t); }
  exponentialRampToValueAtTime(v, t) { if (v === 0 || this._v === 0 && false) fail(`${this.name}.exponentialRamp a cero`); return this.chk('exponentialRamp', v, t); }
  setTargetAtTime(v, t, k) { if (!okNum(k) || k <= 0) fail(`${this.name}.setTarget constante ${k}`); return this.chk('setTarget', v, t); }
  cancelScheduledValues(t) { if (!okNum(t)) fail('cancel'); return this; }
}
class Node {
  constructor(kind) { this.kind = kind; nodes++; }
  connect(n) { if (!n) fail(`${this.kind}.connect(nada)`); return n; }
  disconnect() {}
}
class Src extends Node {
  start(t = 0) { if (!okNum(t) || t < 0) fail(`${this.kind}.start ${t}`); this.started = true; }
  stop(t) { if (!okNum(t) || t < 0) fail(`${this.kind}.stop ${t}`); }
}
class Ctx {
  constructor() { this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.destination = new Node('dest'); }
  createGain() { const n = new Node('gain'); n.gain = new Param('gain', 1); return n; }
  createBiquadFilter() { const n = new Node('biquad'); n.frequency = new Param('freq', 350); n.Q = new Param('Q', 1); n.type = 'lowpass'; return n; }
  createOscillator() { const n = new Src('osc'); n.frequency = new Param('osc.freq', 440); n.detune = new Param('detune', 0); n.setPeriodicWave = () => {}; return n; }
  createBufferSource() { const n = new Src('buf'); n.playbackRate = new Param('rate', 1); return n; }
  createConvolver() { return new Node('conv'); }
  createDelay() { const n = new Node('delay'); n.delayTime = new Param('delayTime', 0); return n; }
  createWaveShaper() { return new Node('shaper'); }
  createStereoPanner() { const n = new Node('pan'); n.pan = new Param('pan', 0); return n; }
  createPeriodicWave() { return {}; }
  createBuffer(ch, len, sr) {
    if (!(len > 0) || !(sr >= 3000)) fail(`createBuffer ${len} ${sr}`);
    const data = Array.from({ length: ch }, () => new Float32Array(len));
    return { length: len, sampleRate: sr, getChannelData: (c) => data[c] };
  }
}

const MIN = 10;
for (let i = 0; i < STATIONS.length; i++) {
  const ctx = new Ctx();
  const r = new Radio(null);
  r.offline = true;
  r.attach(ctx, ctx.destination);
  r.on = true;
  r.tune(i);
  const n0 = nodes;
  let talks = 0, songs = 0, lastMode = '', lastSong = null;
  const dt = 1 / 30;
  for (let t = 0; t < MIN * 60; t += dt) {
    ctx.currentTime = t;
    r.schedule(t + 0.3);
    r.talkTick(t);
    const s = r.ses;
    if (s.mode !== lastMode) { if (s.mode === 'talk') talks++; lastMode = s.mode; }
    if (s.song !== lastSong) { songs++; lastSong = s.song; }
  }
  // el bucle de pasos no debe quedarse atrás ni adelantarse
  const lag = r.ses.next - ctx.currentTime;
  if (lag < 0 || lag > 0.6) fail(`${STATIONS[i].id}: la música va desfasada ${lag.toFixed(2)} s`);
  if (talks < 2) fail(`${STATIONS[i].id}: el locutor habló ${talks} veces en ${MIN} minutos`);
  const perSec = (nodes - n0) / (MIN * 60);
  console.log(`${STATIONS[i].name.padEnd(18)} canciones/segmentos ${String(songs).padStart(3)} · locutor ${String(talks).padStart(3)} · ${perSec.toFixed(0)} nodos por segundo · guitarras guardadas ${r.ksCache.size}`);
  if (perSec > 400) fail(`${STATIONS[i].id}: demasiados nodos por segundo (${perSec.toFixed(0)})`);
}

// cambio de emisora en vivo, apagar y volver
{
  const ctx = new Ctx(), r = new Radio(null);
  r.offline = true; r.attach(ctx, ctx.destination); r.on = true;
  for (let k = 0; k < 13; k++) { r.next(1); for (let j = 0; j < 20; j++) { ctx.currentTime += 0.05; r.schedule(ctx.currentTime + 0.3); r.talkTick(ctx.currentTime); } }
  if (r.idx !== 0 && r.idx !== -1 && !(r.idx >= 0)) fail('índice de emisora inválido');
  r.next(-1);
  console.log('cambio de emisora (13 veces y una hacia atrás): emisora', r.idx);
}

// variedad de los locutores: muchas pausas a distintas horas, sin huecos sin llenar ni líneas repetidas seguidas
{
  const hours = ['07:15', '13:40', '21:30', '23:45', '03:10'];
  for (const st of STATIONS) {
    const r = new Radio(null);
    let clock = '10:00'; r.clock = () => clock;
    const seen = new Map(); let last = '', total = 0, curfewNight = 0, curfewDay = 0;
    for (let k = 0; k < 400; k++) {
      clock = hours[k % hours.length];
      const prev = {}, next = { seg: k };
      const lines = st.am ? r.talker.am(k, clock) : (k % 10 === 0 ? r.talker.ident(st, clock) : r.talkLines(st, prev, next));
      for (const l of lines) {
        if (!l.text || /[{}]/.test(l.text) || /undefined/.test(l.text)) fail(`${st.id}: línea mal armada «${l.text}»`);
        if (l.text === last) fail(`${st.id}: la misma línea dos veces seguidas «${l.text}»`);
        last = l.text; total++;
        seen.set(l.text, (seen.get(l.text) || 0) + 1);
        if (/toque de queda/.test(l.text)) { if (clock === '23:45' || clock === '03:10') curfewNight++; if (clock === '07:15' || clock === '13:40') curfewDay++; }
      }
    }
    const top = Math.max(...seen.values());
    if (seen.size < 120) fail(`${st.id}: solo ${seen.size} frases distintas`);
    if (curfewNight < 10) fail(`${st.id}: casi no se habla del toque de queda de noche (${curfewNight})`);
    console.log(`${st.name.padEnd(18)} locutor: ${total} líneas, ${seen.size} distintas, la más repetida ${top} veces · toque de queda de noche ${curfewNight}, de día ${curfewDay}`);
  }
}

if (errors) { console.log(`${errors} problemas`); process.exit(1); }
console.log('radio bien');
