// Música de las misiones, compuesta y tocada aquí mismo con osciladores y ruido (como la de discoteca.js y radio.js):
//  · combate: 148 pulsos por minuto, en la menor; bombo y redoblante cruzados, bajo distorsionado y golpes de metal.
//  · persecucion: 172 pulsos por minuto, en re menor; bajo corriendo en semicorcheas, platillos y una sirena de tensión.
// Mientras suena, baja la radio del carro y la discoteca de la calle.
import { clubVol } from './discoteca.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const TEMAS = {
  combate: { bpm: 148, root: 33, prog: [0, 0, 3, 5, 0, 0, 8, 7], bajo: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0], kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1], riff: [[0, 12], [3, 15], [6, 12], [8, 19], [11, 18], [14, 15]] },
  persecucion: { bpm: 172, root: 38, prog: [0, 0, 8, 8, 5, 5, 7, 7], bajo: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], kick: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], riff: [[0, 24], [2, 27], [4, 24], [6, 31], [8, 30], [10, 27], [12, 24], [14, 22]] },
};

export class Musica {
  constructor(sound, radio = null) { this.sound = sound; this.radio = radio; this.s = null; this.tema = null; }

  // qué tema tiene que sonar (null: ninguno). Se puede llamar en cada cuadro
  pon(tema) {
    if (tema === this.tema) return;
    this.para();
    this.tema = tema;
    clubVol.k = tema ? 0.12 : 1;
    if (this.radio) this.radio.callar(!!tema);
  }
  para() {
    const s = this.s;
    this.s = null; this.tema = null;
    if (!s) return;
    const t = s.ctx.currentTime;
    s.out.gain.cancelScheduledValues(t);
    s.out.gain.setTargetAtTime(0, t, 0.25);
    setTimeout(() => { try { s.out.disconnect(); } catch { /* ya no está */ } }, 1800);
  }

  empieza() {
    const a = this.sound, ctx = a.ctx, T = TEMAS[this.tema];
    const out = ctx.createGain(), comp = ctx.createDynamicsCompressor();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.setTargetAtTime(0.5, ctx.currentTime, 0.12);
    comp.threshold.value = -16; comp.ratio.value = 5;
    // el bajo pasa por una saturación suave
    const sat = ctx.createWaveShaper(), curva = new Float32Array(257);
    for (let i = 0; i < 257; i++) curva[i] = Math.tanh(((i - 128) / 128) * 3.2);
    sat.curve = curva;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 3;
    const gb = ctx.createGain(); gb.gain.value = 0.42;
    sat.connect(lp).connect(gb).connect(comp);
    comp.connect(out); out.connect(a.radioBus || a.master || ctx.destination);
    this.s = { ctx, T, out, bus: comp, bajo: sat, lp, next: ctx.currentTime + 0.05, st: 0, bar: 0, tema: this.tema };
  }

  // en cada cuadro: programa por delante lo que cabe en el próximo rato
  update(dt) {
    if (!this.tema) return;
    const a = this.sound, ctx = a && a.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.s) this.empieza();
    const s = this.s, t = ctx.currentTime;
    if (s.next < t) s.next = t + 0.04; // el juego estuvo en pausa
    const hasta = t + Math.min(1.2, 0.3 + dt * 3);
    while (s.next < hasta) this.paso(s);
  }

  paso(s) {
    const { T } = s, st = s.st, t = s.next, sd = 60 / T.bpm / 4, root = T.root + T.prog[s.bar % T.prog.length];
    const chase = s.tema === 'persecucion', fill = s.bar % 8 === 7;
    if (T.kick[st]) this.bombo(s, t);
    if (T.snare[st] || (fill && st >= 12)) this.redoblante(s, t, fill && st >= 12 ? 0.3 : 0.5);
    this.platillo(s, t, st % 4 === 2 ? 0.16 : 0.07, st % 4 === 2 && chase ? 0.09 : 0.03);
    if (st === 0 && s.bar % 4 === 0) this.platillo(s, t, 0.3, 0.9);
    if (T.bajo[st]) this.nota(s, 'sawtooth', root + (chase && st % 4 === 3 ? 12 : 0), t, sd * 0.9, 0.55, s.bajo);
    // la melodía entra después de los primeros compases y descansa a ratos
    if (s.bar >= 2 && s.bar % 8 < 6) for (const [at, n] of T.riff) if (at === st) this.nota(s, 'square', root + n, t, sd * 1.6, 0.075, s.bus);
    // golpes de metal en el combate; la sirena que sube y baja en la persecución
    if (!chase && st === 0 && s.bar % 2 === 0) for (const n of [12, 19, 24]) this.nota(s, 'sawtooth', root + n, t, sd * 3, 0.07, s.bus);
    if (chase && st === 0 && s.bar % 4 === 2) this.barrido(s, t, sd * 30);
    s.lp.frequency.setTargetAtTime(700 + 900 * (0.5 + 0.5 * Math.sin((s.bar + st / 16) * 0.8)), t, 0.1);
    s.next += sd;
    if (++s.st >= 16) { s.st = 0; s.bar++; }
  }

  env(s, t, dur, vol, dest, a = 0.004) {
    const g = s.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(dest);
    return g;
  }
  nota(s, tipo, midi, t, dur, vol, dest) {
    const o = s.ctx.createOscillator();
    o.type = tipo; o.frequency.setValueAtTime(hz(midi), t);
    o.connect(this.env(s, t, dur, vol, dest)); o.start(t); o.stop(t + dur + 0.03);
  }
  bombo(s, t) {
    const o = s.ctx.createOscillator();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    o.connect(this.env(s, t, 0.2, 0.95, s.bus, 0.002)); o.start(t); o.stop(t + 0.24);
  }
  ruido(s, t, dur, vol, tipo, f, q = 0.8) {
    const b = s.ctx.createBufferSource(), fl = s.ctx.createBiquadFilter();
    b.buffer = this.blanco(s.ctx); fl.type = tipo; fl.frequency.value = f; fl.Q.value = q;
    b.connect(fl).connect(this.env(s, t, dur, vol, s.bus, 0.002)); b.start(t, Math.random() * 0.4); b.stop(t + dur + 0.02);
  }
  blanco(ctx) {
    if (this.nb) return this.nb;
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (this.nb = b);
  }
  redoblante(s, t, vol) { this.ruido(s, t, 0.16, vol, 'bandpass', 1900, 0.7); this.nota(s, 'triangle', 55, t, 0.09, vol * 0.7, s.bus); }
  platillo(s, t, vol, dur) { this.ruido(s, t, dur, vol, 'highpass', 7600); }
  barrido(s, t, dur) {
    const o = s.ctx.createOscillator(), n = 6;
    o.type = 'triangle'; o.frequency.setValueAtTime(620, t);
    for (let i = 1; i <= n; i++) o.frequency.linearRampToValueAtTime(i % 2 ? 880 : 620, t + (dur * i) / n);
    o.connect(this.env(s, t, dur, 0.06, s.bus, 0.3)); o.start(t); o.stop(t + dur + 0.05);
  }
}
