// El tren de un vehículo que jala varios vagones, uno detrás de otro (el gusanito: gusanito.js). Sin three.js: se prueba solo en Node.
// Cada vagón tiene un solo eje y una lanza que va al gancho del de adelante, así que no repite el camino de la cabeza: corta un
// poco la curva, y el último más que el primero. Además de seguir el gancho, cada uno:
//   · se abre hacia afuera cuando la curva le pide más agarre del que tiene, y vuelve solo a su fila (el coletazo);
//   · en reversa no se cruza: se va acomodando a la misma curva de la cabeza, como sobre rieles, para que se pueda retroceder
//     sin saber de remolques;
//   · no dobla más de lo que dejan las carrocerías, ni se mete en las paredes;
//   · va a la altura y con la inclinación de la calle que pisa él, no la de la cabeza.
// Lo que jalan o empujan de lado en el gancho de atrás de la cabeza sale de tiron() y entra a la física del que maneja el jugador.
import { calzada } from './haz.js';
import { groundY, pisoListo } from './suelo.js';

const G = 9.81;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const angD = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// ---------- el reloj ----------
// onSync puede llamarse más de una vez en un cuadro (un choque vuelve a acomodar el carro): el tiempo se cuenta una sola
const reloj = { dt: 0, n: 0, mojado: 0 };
export function tickVagones(dt, mojado = 0) { reloj.dt = Math.min(0.05, Math.max(0, dt)); reloj.n++; reloj.mojado = mojado; }

// ---------- el arrastre ----------
// T (v.t.tren): { n: cuántos, gancho: del centro de la cabeza a su gancho, ojo: de la punta de la lanza al eje, atras: del eje a su
// gancho, medio: del eje al medio de la caja, tope: cuánto dobla (rad), agarre: con cuántos g se empieza a abrir, kg: lo que pesa uno lleno, r: la rueda }
const _p = { x: 0, z: 0 }, _o = { x: 0, z: 0, hit: false };
const nuevo = (ex, ez, h, T) => { const c = Math.cos(h), s = Math.sin(h); return { ex, ez, h, x: ex + c * T.medio, z: ez + s * T.medio, vs: 0, w: 0, y: undefined, alza: 0, pitch: 0, roll: 0, rv: 0, giro: 0, toca: 0, paso: 0 }; };
function recto(v, T) {
  const c = Math.cos(v.heading), s = Math.sin(v.heading), out = [];
  for (let i = 0, d = T.gancho + T.ojo; i < T.n; i++, d += T.atras + T.ojo) out.push(nuevo(v.pos.x - c * d, v.pos.z - s * d, v.heading, T));
  return out;
}
export function arrastra(v) {
  const T = v.t.tren, fx = Math.cos(v.heading), fz = Math.sin(v.heading), dt = v._vagT === reloj.n ? 0 : reloj.dt;
  v._vagT = reloj.n;
  let hx = v.pos.x - fx * T.gancho, hz = v.pos.z - fz * T.gancho, ha = v.heading;
  // recién puesto, o lo movieron de golpe a otra parte: el tren sale recto detrás
  const a = v.vagones && v.vagones[0];
  if (!a || v.vagones.length !== T.n || Math.hypot(a.ex - hx, a.ez - hz) > T.ojo * 2.2) { v.vagones = recto(v, T); v.rear = v.vagones[0]; }
  // qué curva lleva la cabeza (rad por metro)
  let va = 0; // lo que avanzó la cabeza (m)
  const u = v._antes || (v._antes = { x: v.pos.x, z: v.pos.z, h: v.heading });
  if (dt > 0) {
    const m = va = (v.pos.x - u.x) * fx + (v.pos.z - u.z) * fz, k = Math.abs(m) > 0.004 ? clamp(angD(u.h, v.heading) / m, -0.24, 0.24) : v._curva || 0;
    v._curva = (v._curva || 0) + (k - (v._curva || 0)) * Math.min(1, dt * 5);
    u.x = v.pos.x; u.z = v.pos.z; u.h = v.heading;
  }
  const mu = (T.agarre - 0.18 * reloj.mojado) * G, choca = v.world && v.world.collide && !v.el;
  for (const r of v.vagones) {
    const h0 = r.h, c0 = Math.cos(h0), s0 = Math.sin(h0), ex0 = r.ex, ez0 = r.ez;
    // el coletazo: lo que la curva pide de más lo saca hacia afuera
    if (dt > 0) {
      const q = r.paso / dt; // a lo largo, m/s (del cuadro anterior)
      r.vs -= q * r.w * dt;
      r.vs = Math.sign(r.vs) * clamp(Math.abs(r.vs) - mu * dt, 0, 4) * Math.exp(-1.5 * dt);
      r.ex += -s0 * r.vs * dt; r.ez += c0 * r.vs * dt;
    }
    // la punta de la lanza va en el gancho; el eje la sigue
    const largo = T.ojo + (r === v.vagones[0] ? T.gancho : T.atras);
    let dx = hx - r.ex, dz = hz - r.ez, rel = angD(ha, Math.atan2(dz, dx));
    // en reversa el que empuja lo cruzaría: según lo que retrocede, se va poniendo en la curva que lleva la cabeza
    if (va < 0) { const q = clamp(-v._curva * largo, -0.8, 0.8); rel = q + (rel - q) * Math.exp(0.95 * Math.max(-1, va)); }
    if (Math.abs(rel) > T.tope) { rel = Math.sign(rel) * T.tope; r.vs *= 0.5; }
    let h = ha + rel;
    r.ex = hx - Math.cos(h) * T.ojo; r.ez = hz - Math.sin(h) * T.ojo;
    r.toca = 0;
    if (choca && dt > 0) { // las paredes y los postes lo corren de lado
      _p.x = r.ex + Math.cos(h) * T.medio; _p.z = r.ez + Math.sin(h) * T.medio;
      v.world.collide(_p, v.t.W / 2, _o);
      if (_o.hit) {
        const e = Math.hypot(_o.x, _o.z) || 1;
        r.toca = Math.min(6, e / dt); r.nx = _o.x / e; r.nz = _o.z / e;
        dx = hx - (r.ex + _o.x * 1.25); dz = hz - (r.ez + _o.z * 1.25);
        rel = clamp(angD(ha, Math.atan2(dz, dx)), -T.tope, T.tope); h = ha + rel; r.vs = 0;
        r.ex = hx - Math.cos(h) * T.ojo; r.ez = hz - Math.sin(h) * T.ojo;
      }
    }
    r.h = Math.atan2(Math.sin(h), Math.cos(h)); r.rel = rel;
    const c = Math.cos(h), s = Math.sin(h);
    if (dt > 0) {
      r.w += (angD(h0, h) / dt - r.w) * Math.min(1, dt * 20);
      r.paso = (r.ex - ex0) * c + (r.ez - ez0) * s;
      if (Math.abs(r.paso) > 3) r.paso = 0;
      r.giro = (r.giro - r.paso / T.r) % (Math.PI * 2);
      // se ladea hacia afuera de la curva, como sobre un resorte
      const quiere = clamp((r.paso / dt) * r.w * 0.011 - r.vs * 0.02, -0.13, 0.13);
      r.rv += ((quiere - r.roll) * 60 - r.rv * 7) * dt; r.roll += r.rv * dt;
    }
    r.x = r.ex + c * T.medio; r.z = r.ez + s * T.medio;
    hx = r.ex - c * T.atras; hz = r.ez - s * T.atras; ha = h;
  }
  alturas(v, T, dt);
}
// la calle que pisa cada eje y lo que se inclina la lanza para llegar al gancho de adelante
function alturas(v, T, dt) {
  const m = v.mesh, body = m && m.userData.body;
  let yh = m ? m.position.y - Math.sin(body ? body.rotation.z : 0) * T.gancho : v.y;
  const fino = v.fis || v.driver === 'player' || (v.apoyo && v.apoyo.k > 0.5);
  for (const r of v.vagones) {
    const y0 = r.y ?? v.y, y = calzada(v, r.ex, r.ez, y0);
    let sube = 0.1; // la calle se dibuja unos centímetros encima del terreno
    if (fino && !v.el && pisoListo(r.ex, r.ez)) sube = clamp(groundY(r.ex, r.ez, y + r.alza) - y, 0, 0.4);
    r.alza = r.y === undefined ? sube : r.alza + (sube - r.alza) * (dt > 0 ? Math.min(1, dt * 14) : 0);
    r.y = y;
    const top = y + r.alza;
    r.alto = top;
    const p = clamp(Math.atan2(yh - top, T.ojo), -0.35, 0.35);
    r.pitch = dt > 0 ? r.pitch + (p - r.pitch) * Math.min(1, dt * 18) : r.ya ? r.pitch : p;
    r.ya = true;
    yh = top - Math.sin(r.pitch) * T.atras;
  }
}

// Lo que los vagones le hacen a la cabeza, de lado y en el gancho (N): al acelerar la enderezan; al frenar en plena curva la empujan,
// y la cola se le quiere ir. Lo que pesan a lo largo ya va en la masa del vehículo (fichas.js). Hacia la derecha es +
export function tiron(v) {
  const T = v.t.tren, r = v.vagones && v.vagones[0];
  if (!r || r.rel === undefined) return 0;
  const k = v.vagones.length * T.kg, a = (v._acelV = (v._acelV || 0) + ((v.accel || 0) - (v._acelV || 0)) * 0.15);
  // (al frenar, con menos fuerza que la de verdad: si no, cada frenada en curva acabaría en trompo) y casi parado, nada
  const t = k * ((a < 0 ? Math.max(a, -7) * 0.4 : Math.min(a, 5)) + 0.12 * Math.sign(v.speed || 0)) + (r.vs ? k * 0.5 * Math.abs(r.vs) : 0);
  return clamp(-t * Math.sin(r.rel) * Math.min(1, v.absSpeed / 5), -k * 4, k * 4);
}
