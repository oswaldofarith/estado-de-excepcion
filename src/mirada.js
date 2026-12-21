// A qué mira el protagonista a pie: un carro que pasa, la gente que tiene cerca, y si no hay nada y
// está parado, de vez en cuando echa un vistazo a los lados. Devuelve un punto del mundo (o null) que
// hero.js usa para girar la cabeza y un poco el pecho. Se elige unas tres veces por segundo, con un
// premio para lo que ya está mirando (no salta de una cosa a otra) y un rato máximo por cosa (se aburre).
import { heightAt } from './terrain.js';
import { gente } from './gente.js';

const CAR_R = 15, PED_R = 8;
const pt = { x: 0, y: 0, z: 0 };

export function newGaze() {
  return { t: 0, ref: null, dwell: 0, bored: null, boredT: 0, idle: 0, glance: 0, gx: 0, gz: 0 };
}

// st: estado (newGaze); x, z: dónde está; heading: hacia dónde mira el cuerpo; speed: lo que avanza
export function pickGaze(st, x, z, heading, speed, traffic, dt) {
  st.t -= dt; st.dwell += dt; st.boredT -= dt;
  st.idle = speed < 0.3 ? st.idle + dt : 0;
  if (st.boredT <= 0) st.bored = null;
  if (st.t <= 0) {
    st.t = 0.3;
    const fx = Math.cos(heading), fz = Math.sin(heading);
    let best = null, bs = 0;
    const score = (ref, ox, oz, r, base) => {
      if (ref === st.bored) return;
      const dx = ox - x, dz = oz - z, d = Math.hypot(dx, dz);
      if (d > r || d < 0.8) return;
      const c = (dx * fx + dz * fz) / d; // de frente 1, al lado 0, atrás -1
      if (c < -0.3) return;
      let s = base * (1 - d / r) * (0.45 + 0.55 * c);
      if (ref === st.ref) s *= 1.6;
      if (s > bs) { bs = s; best = ref; }
    };
    for (const v of traffic.vehicles) {
      if (v.driver === 'player' || v.dead) continue;
      const sp = Math.abs(v.speed || 0);
      score(v, v.pos.x, v.pos.z, CAR_R, sp > 1.5 ? 1.6 + Math.min(1, sp / 12) : 0.5);
    }
    const cr = traffic.crowd;
    if (cr) for (let i = 0; i < cr.n; i++) {
      const h = cr.owners[i];
      if (h && h.posed) score(h, h.lp[0], h.lp[2], PED_R, h.lp[6] > 0.5 ? 2.2 : 1.2);
    }
    if (best !== st.ref) { st.ref = best; st.dwell = 0; }
  }
  // mucho rato en lo mismo: mira otra cosa
  if (st.ref && st.dwell > 3.5 + (st.ref.lp ? 0 : 2)) { st.bored = st.ref; st.boredT = 6; st.ref = null; st.t = 0; }
  const r = st.ref;
  if (r) {
    if (r.lp) { pt.x = r.lp[0]; pt.z = r.lp[2]; pt.y = r.lp[1] + (r.lp[6] > 0.5 ? 0.4 : 2.3) * gente.k; }
    else { pt.x = r.pos.x; pt.z = r.pos.z; pt.y = heightAt(pt.x, pt.z) + 1.1; }
    return pt;
  }
  // nada que mirar y parado un rato: vistazos a un lado y al otro
  if (st.idle > 2.5) {
    st.glance -= dt;
    if (st.glance <= -1.6) {
      st.glance = 2.5 + Math.random() * 3.5;
      const a = heading + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6);
      st.gx = x + Math.cos(a) * 6; st.gz = z + Math.sin(a) * 6;
    }
    if (st.glance < 0) { pt.x = st.gx; pt.z = st.gz; pt.y = heightAt(x, z) + 1.4 * gente.k; return pt; }
  }
  return null;
}
