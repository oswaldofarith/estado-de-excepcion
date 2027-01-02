// La música del gusanito (gusanito.js): una tecnocumbia instrumental de hora loca hecha para el juego (sonidos.js). Sale del que esté
// más cerca: de lejos llega el bombo y el bajo, y a bordo suena llena, con el volumen de la radio (que ahí no prende). Mientras suena,
// las luces y la gente llevan su compás (gusanitoluces.js). Se para si el gusanito queda destrozado.
import { PISTAS, cargaPista, pistaLista, tocaPista } from './sonidos.js';
import { lejania, ID } from './gusanito.js';
import { alCompas } from './gusanitoluces.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const RADIO = 85, PISTA = 'gusanito'; // a cuántos metros se empieza a oír

// el que suena: en el que va el jugador, o el más cercano. Devuelve { v, d } o null
export function elQueSuena(vehicles, px, pz, mio = null) {
  if (mio && mio.t.group === ID) return mio.dead || mio.burnt ? null : { v: mio, d: 0 };
  let v = null, d = RADIO;
  for (const o of vehicles) {
    if (o.t.group !== ID || o.dead || o.burnt || Math.abs(o.pos.x - px) > RADIO + 20 || Math.abs(o.pos.z - pz) > RADIO + 20) continue;
    const q = lejania(o, px, pz);
    if (q < d) { d = q; v = o; }
  }
  return v && { v, d };
}

export class GusanitoSound {
  constructor(amb) { this.amb = amb; this.s = null; this.near = 0; this.abordo = false; }

  start(v, abordo, buf) {
    const a = this.amb.a, ctx = a.ctx, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = abordo ? 9000 : 200; lp.Q.value = 0.5;
    const pan = a.route(lp.connect(g), abordo ? a.radioBus : a.amb, 0.001);
    return { v, abordo, g, lp, pan, off: 0, rec: tocaPista(ctx, PISTA, buf, lp, this.va || 0, ctx.currentTime + 0.05) };
  }
  // en qué segundo del archivo va (contando la vuelta): al subirse o bajarse, la canción sigue donde iba
  sitio(s) {
    const t = this.amb.a.ctx.currentTime - s.rec.t0 + s.rec.desde, [d, h] = PISTAS[PISTA].vuelta;
    return t < h ? Math.max(0, t) : d + ((t - d) % (h - d));
  }
  stop(cola = 0.5) {
    const s = this.s;
    if (!s) return;
    this.va = this.sitio(s); this.s = null; this.near = 0;
    const ctx = this.amb.a.ctx;
    s.g.gain.setTargetAtTime(0, ctx.currentTime, cola / 4); s.rec.src.stop(ctx.currentTime + cola);
    setTimeout(() => { try { s.g.disconnect(); } catch { /* ya no está */ } }, cola * 1000 + 300);
  }

  // env: { ear, gusanito: { v, d } | null, vehicle }
  update(dt, env) {
    const a = this.amb.a, ctx = a.ctx, mio = env.vehicle && env.vehicle.t.group === ID ? env.vehicle : null;
    if (!ctx || !env.ear) return;
    // (la lista del tráfico llega un par de veces por segundo: la distancia se mide aquí, en cada cuadro)
    let q = mio ? elQueSuena([], 0, 0, mio) : env.gusanito || null;
    if (q && !mio) { const d = lejania(q.v, env.ear.x, env.ear.z); q = d < RADIO + 5 && !q.v.dead && !q.v.burnt && q.v.driver !== 'player' ? { v: q.v, d } : null; }
    const abordo = !!q && q.v === env.vehicle;
    if (this.s && (!q || this.s.abordo !== abordo)) this.stop(q ? 0.25 : 1.2);
    if (!q) return;
    if (!this.s) {
      const buf = pistaLista(PISTA);
      if (!buf) { cargaPista(ctx, PISTA); return; }
      cargaPista(ctx, PISTA); // (la deja como la última usada)
      this.s = this.start(q.v, abordo, buf);
    }
    const s = this.s, t = ctx.currentTime, near = abordo ? 1 : clamp(1 - q.d / RADIO, 0, 1);
    s.v = q.v; this.near = near;
    s.g.gain.setTargetAtTime(abordo ? 0.5 : 0.01 + near ** 2 * 0.42, t, 0.3);
    if (!abordo) {
      s.lp.frequency.setTargetAtTime(150 + near ** 2.4 * 9000, t, 0.3); // lejos, solo el bombo y el bajo
      if (s.pan) s.pan.pan.setTargetAtTime(this.amb.pan(env, q.v.pos.x, q.v.pos.z) * 0.6 * Math.min(1, q.d / 12), t, 0.2);
    }
    // el tramo que se repite dura un número entero de tiempos: la cuenta sigue derecho
    const P = PISTAS[PISTA];
    alCompas(Math.max(0, ((t - s.rec.t0 + s.rec.desde - P.golpe) * P.bpm) / 60));
  }
}
