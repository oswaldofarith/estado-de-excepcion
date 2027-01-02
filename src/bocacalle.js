// Cómo toma un carro del tráfico una bocacalle, para que el que entra y el que sale quepan a la vez. traffic.js lo llama
// desde pickNext y updateAI. Antes cada uno apuntaba de esquina a esquina: el que entraba desde una avenida de una vía
// cruzaba por el medio de la calle, quedaba de trompa con el que salía y los dos se esperaban para siempre.
import { caja, cajasDe, largoAtras, tocan } from './esquiva.js';
import { traseros, alcance } from './remolques.js';

const RADIO = 3.5; // el radio con que gira moveAI

// los tráileres necesitan abrirse, y los buses de la Metrovía van por su carril: siguen como siempre
export const porSuCarril = (v) => !v.metro && !v.t.trailer && !v.route && !v.pilot;

export const carrilDe = (e) => (e.oneway ? 0 : Math.max(1.6, e.w * 0.25));

// la esquina: donde se cruzan el carril por el que llega y el carril por el que sale, y desde cuántos metros antes (o
// después) del cruce hay que empezar a girar para quedar en ese carril. null si sigue casi derecho o da la vuelta en U.
export function esquina(ai, next) {
  const n = ai.to, o = next.a === n ? next.b : next.a, f = ai.from;
  const li = Math.hypot(n.x - f.x, n.z - f.z) || 1, lo = Math.hypot(o.x - n.x, o.z - n.z) || 1;
  const ix = (n.x - f.x) / li, iz = (n.z - f.z) / li, ox = (o.x - n.x) / lo, oz = (o.z - n.z) / lo;
  const sin = ix * oz - iz * ox, cos = ix * ox + iz * oz;
  if (Math.abs(sin) < 0.35 && cos > 0) return null;
  if (cos < -0.87) return null;
  const Li = ai.lane, Lo = carrilDe(next);
  const s = Math.max(-9, Math.min(9, (Li * cos - Lo) / sin));
  const giro = Math.min(RADIO * Math.tan(Math.acos(Math.max(-1, Math.min(1, cos))) / 2), 8, li * 0.45);
  return { x: n.x - iz * Li + ix * s, z: n.z + ix * Li + iz * s, corta: s - giro };
}

// hacia dónde mira: un punto de su propio carril unos metros más adelante, y no la próxima esquina
export function mira(v, ai) {
  const f = ai.from, dx = ai.to.x - f.x, dz = ai.to.z - f.z, l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l;
  const s = (v.pos.x - f.x) * tx + (v.pos.z - f.z) * tz + Math.max(5, ai.speed * 0.8);
  if (s > (ai.wp.x - f.x) * tx + (ai.wp.z - f.z) * tz) return ai.wp;
  return { x: f.x + tx * s - tz * ai.lane, z: f.z + tz * s + tx * ai.lane };
}

// a cuántos metros de costado lo frena otro carro (moveAI usa 2,3 con todos). El que va derecho y bien centrado en su carril
// sabe que cabe junto a un estacionado que apenas lo invade: cuenta el ancho de los dos y un palmo de aire
export function costado(v, o) {
  if (o.driver !== null || !o.parkSlot || o.absSpeed > 0.3) return 2.3;
  const f = v.ai.from, t = v.ai.to, d = Math.atan2(t.z - f.z, t.x - f.x);
  if (Math.abs(Math.sin(v.heading - d)) > 0.06 || Math.cos(v.heading - d) < 0) return 2.3;
  const a = o.heading - v.heading;
  return Math.min(2.3, v.t.W / 2 + (Math.abs(Math.cos(a)) * o.t.W + Math.abs(Math.sin(a)) * o.t.L) / 2 + 0.22);
}

// ---------- el ceda el paso ----------
// el que sale de una calle a una avenida mira antes de meterse: si por la avenida viene alguien rápido y ya cerca, espera
// en el borde (si la avenida va lenta, se mete uno y uno). Devuelve { o, d }: a quién espera y a cuántos metros está el borde.
export function cede(v, carros, dt) {
  const ai = v.ai, n = ai.to, sale = ai.next;
  if (!sale || !sale.major || ai.edge.major) return null;
  const dx = n.x - ai.from.x, dz = n.z - ai.from.z, l = Math.hypot(dx, dz) || 1;
  const d = ((n.x - v.pos.x) * dx + (n.z - v.pos.z) * dz) / l - (sale.w / 2 + v.t.L / 2 + 0.6);
  if (d < -0.8 || d > 14) { ai.cedeT = 0; return null; }
  if (ai.cedeT > 7) return null; // ya esperó bastante: se mete
  for (const o of carros) {
    const a = o.ai;
    if (!a || o === v || a.to !== n || a.edge === ai.edge || !a.edge.major || a.speed < 3 || o.driver !== 'ai') continue;
    const m = Math.hypot(o.pos.x - n.x, o.pos.z - n.z) - o.t.L / 2;
    if (m / a.speed < 2.2) { if (d < 1) ai.cedeT = (ai.cedeT || 0) + dt; return { o, d: Math.max(0, d) }; }
  }
  return null;
}

// ---------- los costados ----------
// moveAI solo mira el centro de cada carro: el costado de un bus o de un tráiler que cruza por delante no lo veía, y se le
// metía de lado. Aquí se miran también puntos a lo largo de su cuerpo (y del remolque).
export function atravesado(v, o, check) {
  if (o.t.L < 6 && !o.vagones) return;
  const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, R = 14 + (v.t.L + o.t.L) / 2 + alcance(o, 12);
  if (dx * dx + dz * dz > R * R) return;
  const cuerpo = (x, z, h, medio) => {
    if (Math.abs(Math.sin(h - v.heading)) < 0.5) return; // (si van casi para el mismo lado, lo resuelve pegado)
    const c = Math.cos(h), s = Math.sin(h), n = Math.ceil(medio / 2);
    for (let k = -n; k <= n; k++) if (k) check(x + (c * medio * k) / n, z + (s * medio * k) / n, v.t.W / 2 + 0.6, o.t.W / 2, o);
  };
  cuerpo(o.pos.x, o.pos.z, o.heading, o.t.L / 2);
  for (const r of traseros(o)) cuerpo(r.x, r.z, r.h ?? r.heading ?? o.heading, largoAtras(o.t));
}

// dos que van para el mismo lado y quedaron rozándose (uno se metió al costado del otro): el que va más atrás frena hasta
// que el otro pase. Antes los dos seguían empujándose y avanzaban a paso de hombre con toda la fila detrás.
export function pegado(v, carros, otroPiso) {
  for (const o of carros) {
    const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, R = (v.t.L + o.t.L) / 2 + 0.5 + alcance(o, 12.5);
    if (dx * dx + dz * dz > R * R || o === v || !o.ai || o.driver !== 'ai' || o.parked || o.ai.stuck > 2 || Math.cos(o.heading - v.heading) < 0.5 || otroPiso(v, o)) continue;
    const mx = Math.cos(v.heading) + Math.cos(o.heading), mz = Math.sin(v.heading) + Math.sin(o.heading), m = Math.hypot(mx, mz);
    const delante = (dx * mx + dz * mz) / m + (o.t.L - v.t.L) / 2; // cuánto más adelante va su trompa
    if (delante < 0) continue;
    const mia = caja(v.pos.x, v.pos.z, v.heading, v.t.L / 2, v.t.W / 2 + 0.2);
    if (cajasDe(o).some((q) => tocan(mia, q))) return o;
  }
  return null;
}

// ---------- cuando dos se esperan el uno al otro ----------
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// los que están esperándose en ronda (dos o más): v frena por o, o por otro… y ese por v. null si no hay ronda
export function seEsperan(v) {
  const r = [];
  let o = v.ai.blk;
  for (let k = 0; k < 10 && o && o.ai; k++) { r.push(o); if (o === v) return r; o = o.ai.blk; }
  return null;
}

// los próximos metros del carro a paso lento, tal como los va a manejar moveAI: por su carril y, en la esquina, a la otra calle
function* recorrido(v, metros) {
  const a = v.ai, ai = { from: a.from, to: a.to, lane: a.lane, wp: a.wp, corta: a.corta ?? -1, speed: 2 }, p = { pos: { x: v.pos.x, z: v.pos.z } };
  let h = v.heading, sigue = a.next;
  for (let d = 0; d < metros; d += 0.4) {
    if (sigue) {
      const l = Math.hypot(ai.to.x - ai.from.x, ai.to.z - ai.from.z) || 1;
      if (((p.pos.x - ai.to.x) * (ai.to.x - ai.from.x) + (p.pos.z - ai.to.z) * (ai.to.z - ai.from.z)) / l > ai.corta) {
        const o = sigue.a === ai.to ? sigue.b : sigue.a;
        ai.from = ai.to; ai.to = o; ai.lane = carrilDe(sigue); ai.wp = { x: o.x, z: o.z }; sigue = null;
      }
    }
    const m = mira(p, ai), k = 0.4 / (2 / 1.2); // a 2 m/s gira 1,2 radianes por segundo
    h += Math.max(-k, Math.min(k, angDiff(h, Math.atan2(m.z - p.pos.z, m.x - p.pos.x))));
    p.pos.x += Math.cos(h) * 0.4; p.pos.z += Math.sin(h) * 0.4;
    yield { x: p.pos.x, z: p.pos.z, h };
  }
}

// ¿puede seguir despacio sin tocar a nadie? cerca: las cajas de lo que tiene alrededor; aire: cuánto espacio deja al costado
// (negativo: cuánto se acepta que roce)
export function cabe(v, cerca, metros, aire = 0.12) {
  const hl = v.t.L / 2 + Math.min(0, aire), hw = v.t.W / 2 + aire;
  for (const q of recorrido(v, metros)) { const c = caja(q.x, q.z, q.h, hl, hw); if (cerca.some((b) => tocan(c, b))) return false; }
  return true;
}
