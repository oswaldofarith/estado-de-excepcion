// La algarabía de la gente que mira una pelea (voces grabadas, sonidos.js): un fondo de gritos que crece con cuántos miran, y
// las reacciones: «uuh» con un golpe fuerte o un combo, gritería cuando alguien cae, y susto si los golpes empiezan en plena
// vereda. Mira los contadores de la pelea (fight.stats), así que fight.js no sabe nada de esto. Sale por el canal de la calle.
// Si las voces no han llegado, no suena nada: no hay voces fabricadas que las reemplacen.
import { cargaBanco, bancoListo, BANCOS } from './sonidos.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LEJOS = 20; // metros: más allá, la gente de la calle no se entera

export class Algarabia {
  constructor(sound, fight) {
    this.a = sound; this.fight = fight;
    this.f = null; // el fondo que está sonando { src, g, fin }
    this.visto = null; this.caliente = 0; this.callada = 0; this.sustoT = 0;
  }

  // ruedo: la gente que rodea un duelo (la misión «Las Cafivas»), o 0. peds: la de la calle. pos: el jugador. viene: hay una
  // pelea a la vista en la misión, para ir bajando las voces
  update(dt, { ruedo = 0, peds = [], pos, viene = false }) {
    const a = this.a, ctx = a && a.ctx, F = this.fight, st = F.stats;
    if (!ctx || ctx.state !== 'running') return;
    const v = this.visto || (this.visto = { ...st });
    const di = (k) => st[k] - v[k];
    const golpe = di('hits') + di('hurt'), cae = di('kos') + di('down'), combo = di('combos');
    Object.assign(v, st);
    const duelo = !!F.duel && !F.duel.over;
    const empieza = golpe > 0 && this.caliente <= 0 && !duelo;
    this.caliente = duelo || F.threat ? 3.5 : golpe ? 3.5 : Math.max(0, this.caliente - dt);
    this.callada -= dt; this.sustoT -= dt;
    if (viene || this.caliente > 0) cargaBanco(ctx, 'gente');
    if (!this.caliente && !this.f) return;
    // cuántos miran, y de qué lado
    let n = ruedo;
    if (!n && this.caliente) for (const p of peds) if (!(p.down > 0) && !(p.fi && p.fi.st) && Math.abs(p.pos.x - pos.x) < LEJOS && Math.abs(p.pos.z - pos.z) < LEJOS) n++;
    this.cuantos = n;
    const k = ruedo ? 1 : n < 2 ? 0 : clamp(n / 12, 0.2, 0.8);
    this.fondo(this.caliente && (ruedo || n > 2) ? k * 0.42 : 0);
    if (!k) return;
    const di1 = (clave, vol) => { if (a.grabada('gente', clave, { vol: vol * (0.35 + 0.65 * k), tono: 0.95 + Math.random() * 0.1, pan: Math.random() * 0.8 - 0.4, bus: a.amb })) this.callada = clave === 'uuh' ? 1.6 : 2.6; };
    if (cae) di1('grito', 0.95); // siempre: es el final
    else if (empieza && !ruedo && this.sustoT <= 0) { this.sustoT = 14; di1('panico', 0.6); }
    else if (this.callada <= 0 && (combo || (golpe && Math.random() < (ruedo ? 0.45 : 0.25)))) di1(combo || Math.random() < 0.8 ? 'uuh' : 'grito', 0.75);
  }

  fondo(vol) {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime, buf = bancoListo('gente'), f = this.f;
    if (f) {
      if (vol > 0) f.fin = 0; else if (!f.fin) f.fin = t + 4;
      f.g.gain.setTargetAtTime(vol, t, vol ? 0.5 : 0.9);
      if (f.fin && t > f.fin) { f.src.stop(t); this.f = null; }
      return;
    }
    if (!(vol > 0) || !buf) return;
    const [ini, dur] = BANCOS.gente.fondo[0], src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.loop = true; src.loopStart = ini; src.loopEnd = ini + dur;
    g.gain.value = 0; g.gain.setTargetAtTime(vol, t, 0.5);
    src.connect(g).connect(a.amb); src.start(t, ini + Math.random() * dur * 0.9);
    this.f = { src, g, fin: 0 };
  }
}
