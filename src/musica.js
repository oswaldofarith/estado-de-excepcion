// La música del juego: la de las peleas, la de las persecuciones y la de fondo mientras se pasea. Son grabaciones hechas con
// Higgsfield (sonidos.js); si una no llega, las de pelea y persecución se tocan aquí mismo con osciladores y ruido (como la de
// radio.js) y la de fondo no suena:
//  · combate: 148 pulsos por minuto, en la menor; bombo y redoblante cruzados, bajo distorsionado y golpes de metal.
//  · persecucion: 172 pulsos por minuto, en re menor; bajo corriendo en semicorcheas, platillos y una sirena de tensión.
// Quién manda: lo que pida la misión (pon), después la policía que te persigue (o la misión en que tú persigues), después la pelea en la calle, y si no hay nada de
// eso, la de fondo. Mientras suena la de pelea o persecución, baja la radio del carro y la discoteca de la calle.
// La de fondo es distinta de día, de tarde y de noche. Suena bajito, una pieza entera, y descansa un buen rato antes de la
// siguiente; se aparta si hay radio, discoteca o cumbia cerca. Todo sale por su canal («Música del juego» en Opciones).
import { clubVol } from './discoteca.js';
import { PISTAS, cargaPista, pistaLista, pistaCaida, tocaPista } from './sonidos.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const PISTA = { combate: 'pelea', persecucion: 'persecucion' }; // la grabación de cada tema
// cuánto suenan (medido con pipeline/shots-grabados.mjs): la persecución, casi como la radio del carro; la de pelea, algo menos,
// para que se oigan los golpes; la de fondo, igual que la calle de día
const NIVEL = { combate: 0.7, persecucion: 0.95 }, FABRICADA = 0.5, FONDO = 0.17;
const ESPERA = 5; // segundos que se espera una grabación antes de tocar la fabricada
const pieza = (h) => (h >= 6 && h < 16.5 ? 'dia' : h >= 16.5 && h < 19.5 ? 'tarde' : 'noche');
const TEMAS = {
  combate: { bpm: 148, root: 33, prog: [0, 0, 3, 5, 0, 0, 8, 7], bajo: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0], kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1], riff: [[0, 12], [3, 15], [6, 12], [8, 19], [11, 18], [14, 15]] },
  persecucion: { bpm: 172, root: 38, prog: [0, 0, 8, 8, 5, 5, 7, 7], bajo: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], kick: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], riff: [[0, 24], [2, 27], [4, 24], [6, 31], [8, 30], [10, 27], [12, 24], [14, 22]] },
};

export class Musica {
  constructor(sound, radio = null) {
    this.sound = sound; this.radio = radio; this.s = null; this.tema = null;
    this.mision = null; this.sigue = 0; this.f = null; this.fondoT = 25; // la primera de fondo, a los 25 s de empezar
  }

  // qué tema pide la misión (null: ninguno). Se puede llamar en cada cuadro
  pon(tema) { this.mision = tema; }

  // la baja antes, cuando ya se sabe que viene
  prepara(tema) { const a = this.sound; if (a.ctx && (!a.vol || a.vol.musica > 0) && !pistaLista(PISTA[tema])) cargaPista(a.ctx, PISTA[tema]); }

  cambia(tema) {
    if (tema === this.tema) return;
    this.para();
    this.tema = tema;
    this.hasta = this.sound.ctx ? this.sound.ctx.currentTime + ESPERA : 0;
    clubVol.k = tema ? 0.12 : 1;
    if (this.radio) this.radio.callar(!!tema);
  }
  para() {
    const s = this.s;
    this.s = null; this.tema = null;
    if (s) this.suelta(s, 0.25);
  }
  // baja de a poco y se desconecta
  suelta(s, k) {
    const t = s.ctx.currentTime;
    s.out.gain.cancelScheduledValues(t);
    s.out.gain.setTargetAtTime(0, t, k);
    if (s.src) s.src.stop(t + k * 7);
    setTimeout(() => { try { s.out.disconnect(); } catch { /* ya no está */ } }, k * 7200);
  }
  salida() { const a = this.sound; return a.musBus || a.radioBus || a.master || a.ctx.destination; }

  // en cada cuadro. env: { nivel (0 a 5: cuánto te busca la policía), perdido (segundos sin verte), alcanza (una
  // misión donde vas detrás de alguien), pelea (alguien pelea contigo),
  // hour, ocupado (ya hay otra música: radio, discoteca, cumbia) }
  update(dt, env = {}) {
    const a = this.sound, ctx = a && a.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const apagada = !!a.vol && !(a.vol.musica > 0); // en cero no suena, no se baja y no calla la radio
    let tema = apagada ? null : this.mision || (env.nivel > 0 || env.alcanza ? 'persecucion' : env.pelea ? 'combate' : null);
    // en la calle la pelea va y viene: no se corta la música en cada respiro
    if (tema) this.sigue = this.mision ? 0 : 4;
    else if (!apagada && this.tema && (this.sigue -= dt) > 0) tema = this.tema;
    this.cambia(tema);
    if (tema) {
      this.accion(dt, ctx);
      // te perdieron de vista: sigue la tensión, más bajo
      if (this.s) this.s.out.gain.setTargetAtTime((this.s.src ? NIVEL[tema] : FABRICADA) * (!this.mision && env.nivel > 0 && env.perdido > 3 ? 0.5 : 1), ctx.currentTime, 0.5);
    }
    this.deFondo(dt, ctx, !tema && !apagada && !env.ocupado, env.hour ?? 12);
  }

  accion(dt, ctx) {
    const pista = PISTA[this.tema];
    if (!this.s) {
      const buf = pistaLista(pista);
      if (!buf) {
        cargaPista(ctx, pista);
        if (ctx.currentTime < this.hasta && !pistaCaida(ctx, pista)) return; // ya viene
        this.empieza();
      } else {
        cargaPista(ctx, pista); // (la deja como la última usada)
        const out = ctx.createGain(), P = PISTAS[pista], t = ctx.currentTime;
        out.gain.setValueAtTime(0.0001, t); out.gain.setTargetAtTime(NIVEL[this.tema], t, 0.08);
        out.connect(this.salida());
        // las de la calle son cortas: no empiezan siempre por lo mismo, pero sí al comienzo de un tramo de ocho compases
        const tramo = (32 * 60) / P.bpm, n = Math.floor((P.vuelta[1] - P.golpe) / tramo), desde = this.mision ? 0 : Math.floor(Math.random() * n) * tramo;
        this.s = { ctx, out, tema: this.tema, ...tocaPista(ctx, pista, buf, out, desde) };
      }
    }
    if (this.s.src) return;
    const s = this.s, t = ctx.currentTime;
    if (s.next < t) s.next = t + 0.04; // el juego estuvo en pausa
    const hasta = t + Math.min(1.2, 0.3 + dt * 3);
    while (s.next < hasta) this.paso(s);
  }

  // la de fondo: una pieza entera y un descanso de uno a dos minutos
  deFondo(dt, ctx, libre, hour) {
    const f = this.f, t = ctx.currentTime;
    if (f) {
      if (t > f.fin) { f.out.disconnect(); this.f = null; this.fondoT = 60 + Math.random() * 60; return; }
      if (libre) { if (f.baja) { f.baja = 0; f.out.gain.setTargetAtTime(FONDO, t, 1.2); } return; }
      if (!f.baja) { f.baja = t; f.out.gain.setTargetAtTime(0, t, 0.5); } // se aparta; si es un momento, vuelve donde iba
      else if (t - f.baja > 8) { this.suelta(f, 0.1); this.f = null; this.fondoT = 30 + Math.random() * 30; }
      return;
    }
    if (!libre) { this.fondoT = Math.max(this.fondoT, 6); return; }
    this.fondoT -= dt;
    if (this.fondoT > 12) return;
    const cual = pieza(hour), buf = pistaLista(cual);
    if (!buf) { cargaPista(ctx, cual); return; } // si no llega, sigue la calle sola
    if (this.fondoT > 0) return;
    const out = ctx.createGain();
    out.gain.value = FONDO; out.connect(this.salida());
    this.f = { ctx, out, cual, baja: 0, fin: t + PISTAS[cual].dura, ...tocaPista(ctx, cual, buf, out) };
  }

  empieza() {
    const ctx = this.sound.ctx, T = TEMAS[this.tema];
    const out = ctx.createGain(), comp = ctx.createDynamicsCompressor();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.setTargetAtTime(FABRICADA, ctx.currentTime, 0.12);
    comp.threshold.value = -16; comp.ratio.value = 5;
    // el bajo pasa por una saturación suave
    const sat = ctx.createWaveShaper(), curva = new Float32Array(257);
    for (let i = 0; i < 257; i++) curva[i] = Math.tanh(((i - 128) / 128) * 3.2);
    sat.curve = curva;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 3;
    const gb = ctx.createGain(); gb.gain.value = 0.42;
    sat.connect(lp).connect(gb).connect(comp);
    comp.connect(out); out.connect(this.salida());
    this.s = { ctx, T, out, bus: comp, bajo: sat, lp, next: ctx.currentTime + 0.05, st: 0, bar: 0, tema: this.tema };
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
