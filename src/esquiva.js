// Los carros del tráfico que se topan con algo parado en su carril (un carro accidentado, el tuyo, el de otra persona,
// alguien de pie en la calle) lo rodean y siguen: miran si al lado hay calle libre y nadie viene, se abren, pasan y
// vuelven a su carril. Si no hay por dónde, esperan. traffic.js lo llama desde updateAI y moveAI.
//
// La maniobra es una huella: se simula el carro (con su radio de giro y, si lleva, su remolque) siguiendo la calle a un
// lado del obstáculo y se comprueba que en ningún punto toca un carro parado, a una persona, un edificio ni la vereda;
// si sirve, se recorre tal cual, frenando si algo se cruza. Se arma como mucho una por cuadro.
import { graph } from './graph.js';
import { noEstorba } from './vuelo.js';
import { traseros, alcance } from './remolques.js';

const PASO = 0.5; // metros entre puntos de la huella
const LARGO = 95; // hasta dónde se mira la calle por delante (Camino)
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const suave = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

const nada = () => {};

export const carril = (e) => (e.oneway ? 0 : Math.max(1.6, e.w * 0.25));

// el puente y la calle de abajo son pisos distintos; en una rampa empinada el de adelante va más alto y es el mismo piso
// (y una moto que va por el aire o que ya quedó aplastada tampoco le estorba a nadie)
export const otroPiso = (a, b) => {
  if (b.vuelo && noEstorba(a, b)) return true;
  const d = Math.abs(a.y - b.y);
  return d >= 2 && d >= 2 + 0.1 * Math.min(20, Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z));
};

// ---------- cajas ----------
export const caja = (x, z, h, hl, hw) => ({ x, z, c: Math.cos(h), s: Math.sin(h), hl, hw, R: Math.hypot(hl, hw) });
export const largoAtras = (t) => (t.rearCircles ? Math.max(...t.rearCircles) + t.W / 2 : 3.8);
export function cajasDe(o, m = 0, out = []) {
  out.push(caja(o.pos.x, o.pos.z, o.heading, o.t.L / 2 + m, o.t.W / 2 + m));
  for (const r of traseros(o)) out.push(caja(r.x, r.z, r.h ?? o.heading, largoAtras(o.t) + m, o.t.W / 2 + m));
  return out;
}
export function tocan(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, R = a.R + b.R;
  if (dx * dx + dz * dz > R * R) return false;
  const cc = Math.abs(a.c * b.c + a.s * b.s), cs = Math.abs(a.c * b.s - a.s * b.c);
  if (Math.abs(dx * a.c + dz * a.s) > a.hl + b.hl * cc + b.hw * cs) return false;
  if (Math.abs(-dx * a.s + dz * a.c) > a.hw + b.hl * cs + b.hw * cc) return false;
  if (Math.abs(dx * b.c + dz * b.s) > b.hl + a.hl * cc + a.hw * cs) return false;
  return Math.abs(-dx * b.s + dz * b.c) <= b.hw + a.hl * cs + a.hw * cc;
}
// distancia de un punto a una caja (0 adentro)
function lejos(b, x, z) {
  const dx = x - b.x, dz = z - b.z;
  return Math.hypot(Math.max(0, Math.abs(dx * b.c + dz * b.s) - b.hl), Math.max(0, Math.abs(-dx * b.s + dz * b.c) - b.hw));
}

// ---------- la calle por delante: la calle actual, la que sigue y las que vienen, con su ancho y su carril ----------
class Camino {
  constructor(tr, v, LARGO = 95) {
    const ai = v.ai, E = [ai.edge], N = [ai.from, ai.to];
    let f = ai.from, t = ai.to, e = ai.next, tot = 0;
    const L0 = Math.hypot(t.x - f.x, t.z - f.z) || 1;
    tot = -((v.pos.x - f.x) * (t.x - f.x) + (v.pos.z - f.z) * (t.z - f.z)) / L0 + L0;
    const cola = !v.cargo && ai.cola ? ai.cola : null;
    for (let k = 0; e && tot < LARGO && E.length < 24; k++) {
      const o = e.a === t ? e.b : e.a;
      if (o === f) break; // vuelta en U: hasta aquí
      E.push(e); N.push(o);
      tot += Math.hypot(o.x - t.x, o.z - t.z);
      f = t; t = o;
      e = (cola && cola[k]) || sigue(tr, v, f, t, e);
    }
    this.E = E; this.N = N;
    const s = (this.s = [0]);
    this.tx = []; this.tz = [];
    for (let i = 0; i < E.length; i++) {
      const dx = N[i + 1].x - N[i].x, dz = N[i + 1].z - N[i].z, l = Math.hypot(dx, dz) || 1;
      s.push(s[i] + l); this.tx.push(dx / l); this.tz.push(dz / l);
    }
    this.fin = s[E.length];
    this.p = { x: 0, z: 0, tx: 1, tz: 0, w: 8, lane: 0, i: 0 };
  }
  tramo(s) { let i = 0; const S = this.s; while (i < this.E.length - 1 && s > S[i + 1]) i++; return i; }
  // punto a s metros, corrido lat hacia la derecha
  en(s, lat = 0) {
    const i = this.tramo(s), S = this.s, E = this.E, p = this.p, u = s - S[i], q = S[i + 1] - s;
    let nx = -this.tz[i], nz = this.tx[i], w = E[i].w, lane = carril(E[i]);
    p.tx = this.tx[i]; p.tz = this.tz[i]; p.i = i;
    // cerca de un vértice, la normal y el ancho cambian de a poco
    const r = Math.min(4, (S[i + 1] - S[i]) / 2);
    const j = q < r && i + 1 < E.length ? i + 1 : u < r && i > 0 ? i - 1 : -1;
    if (j >= 0) {
      const k = 0.5 * (1 - Math.max(0, j > i ? q : u) / r);
      nx = nx * (1 - k) - this.tz[j] * k; nz = nz * (1 - k) + this.tx[j] * k;
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      w = Math.max(w, E[j].w); lane += (carril(E[j]) - lane) * k;
    }
    p.x = this.N[i].x + this.tx[i] * u + nx * lat; p.z = this.N[i].z + this.tz[i] * u + nz * lat;
    p.w = w; p.lane = lane; p.nx = nx; p.nz = nz;
    return p;
  }
  // a qué altura de la calle está un punto (s) y qué tan corrido a la derecha (lat)
  ubica(x, z, i0 = 0, i1 = this.E.length - 1) {
    let best = null;
    for (let i = i0; i <= i1; i++) {
      const L = this.s[i + 1] - this.s[i], ox = x - this.N[i].x, oz = z - this.N[i].z;
      let u = ox * this.tx[i] + oz * this.tz[i];
      const lat = -ox * this.tz[i] + oz * this.tx[i];
      const c = clamp(u, i === 0 ? -40 : 0, L), d = Math.hypot(lat, u - c);
      if (!best || d < best.d - 0.01) best = { s: this.s[i] + c, lat: Math.sign(lat || 1) * d, d, i };
    }
    return best;
  }
}
// por dónde sigue la calle: la única que hay, o la que va derecho
function sigue(tr, v, f, t, e) {
  const l = t.edges.filter((o) => o !== e && o.drive && !o.steps && (!o.oneway || o.a === t));
  if (l.length === 1) return l[0];
  if (!l.length || v.cargo || v.flee || v.t.group === 'mototaxi') return null;
  const din = Math.atan2(t.z - f.z, t.x - f.x);
  let best = null, bd = 0.6;
  for (const o of l) {
    if (o.t === 'service' && e.t !== 'service') continue;
    const n = o.a === t ? o.b : o.a, d = Math.abs(angDiff(din, Math.atan2(n.z - t.z, n.x - t.x)));
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

export class Esquiva {
  constructor(tr) {
    this.tr = tr;
    this.reloj = 0;
    this.cupo = 1;
    this.apagada = false; // para comparar con el tráfico de antes (pipeline/smoke-esquivar.mjs)
    this.jug = { x: 0, z: 0, t: 0 }; // cuánto lleva quieto el jugador a pie
    this.cuenta = { planes: 0, hechas: 0, canceladas: 0 };
  }

  // una vez por cuadro: cuánto lleva quieto cada quien
  cuadro(dt, player) {
    this.reloj += dt; this.cupo = 1;
    for (const v of this.tr.vehicles) {
      v.quieto = v.absSpeed < 0.3 ? (v.quieto || 0) + dt : 0;
      if (v.rodea && (v.driver !== 'police' || v.mode !== 'cruise' || v.dead)) this.sueltaPatrulla(v); // te la llevaste, o salió a perseguir
    }
    const j = this.jug, p = player.pos;
    if (Math.hypot(p.x - j.x, p.z - j.z) > 0.6) { j.x = p.x; j.z = p.z; j.t = 0; } else j.t += dt;
  }

  // ¿está parado de verdad (accidentado, estacionado, dejado en la calle) o solo espera su turno?
  parado(o, prof = 0) {
    if (!o || !o.pos) return false;
    if (!o.t || !o.t.L) {
      if (o === this.tr.lastPlayerObj) return this.jug.t > 2.5;
      // una persona de pie en la calzada: se mira cuánto lleva en el mismo sitio
      if (o._ex === undefined || Math.hypot(o.pos.x - o._ex, o.pos.z - o._ez) > 0.8) { o._ex = o.pos.x; o._ez = o.pos.z; o._et = this.reloj; }
      return this.reloj - o._et > 4;
    }
    const q = o.quieto || 0;
    if (o.driver === null) return q > 0.6 || !!o.parkSlot;
    if (o.metro || o.route || o.pilot) return q > 25; // en la estación o el andén
    if (o.driver === 'player') {
      if (q < 2) return false;
      const d = prof < 3 ? this.delante(o) : null; // tú también puedes estar haciendo fila
      return !d || this.parado(d, prof + 1);
    }
    if (o.driver !== 'ai' || !o.ai) return q > 3; // policía, ambulancia, bomberos
    if (o.parked) return q > 1;
    if (o.ai.pick > 0) return q > 2; // el recolector, recogiendo
    if (o.cargo && o.cargo.dwell > 0) return q > 3;
    return q > (o.ai.esq ? 14 : 9); // uno que espera detrás de otro: solo si lleva rato sin poder salir
  }
  delante(o) {
    const fx = Math.cos(o.heading), fz = Math.sin(o.heading);
    let best = null, bd = 6 + o.t.L / 2;
    for (const c of this.tr.vehicles) {
      if (c === o || otroPiso(o, c)) continue;
      const ox = c.pos.x - o.pos.x, oz = c.pos.z - o.pos.z, a = ox * fx + oz * fz;
      if (a > 0 && a - c.t.L / 2 < bd && Math.abs(-ox * fz + oz * fx) < 1.6) { bd = a - c.t.L / 2; best = c; }
    }
    return best;
  }

  // las patrullas de ronda manejan por su cuenta (police.js) y solo saben frenar: mientras rodean, las lleva la huella, y
  // al terminar siguen su ronda desde ahí
  patrulla(v, dt, player) {
    if (!v.rodea) {
      const n = v.nav, q = v.pat || (v.pat = {});
      if (this.apagada || v.mode !== 'cruise' || v.dead || !n || !n.to || !n.from || !n.edge || n.back > 0 || (q.eV || 0) > this.reloj || Object.hasOwn(v, 'drive')) return;
      q.eV = this.reloj + 0.2;
      const blk = this.estorbo(v, player);
      if (!blk || !graph.nodes.has(n.to.x + ',' + n.to.z)) return;
      v.ai = Object.assign(q, { from: n.from, to: n.to, edge: n.edge, lane: carril(n.edge), speed: Math.max(0, v.speed), stuck: 0, esq: null, cola: null, blk });
      this.tr.pickNext(v);
      if (!this.busca(v, player)) { v.ai = null; return; }
      v.rodea = true; v.drive = nada;
    }
    if (!this.sigue(v, dt, player) || !v.ai.esq) this.sueltaPatrulla(v);
  }
  sueltaPatrulla(v) {
    const ai = v.ai || v.pat, n = v.nav;
    if (n) Object.assign(n, { from: ai.from, to: ai.to, edge: ai.edge, stuck: 0, back: 0 });
    if (v.drive === nada) delete v.drive;
    ai.esq = null; v.ai = null; v.rodea = false;
  }
  // lo que está parado delante de la patrulla, en su carril
  estorbo(v, player) {
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    let best = null, bd = v.t.L / 2 + 16;
    const mira = (x, z, l, o) => {
      const ox = x - v.pos.x, oz = z - v.pos.z, a = ox * fx + oz * fz;
      if (a > 0 && a - l < bd && Math.abs(-ox * fz + oz * fx) < 2.3) { bd = a - l; best = o; }
    };
    for (const o of this.tr.vehicles) {
      if (o === v || otroPiso(v, o)) continue;
      mira(o.pos.x, o.pos.z, o.t.L / 2, o);
      for (const r of traseros(o)) mira(r.x, r.z, largoAtras(o.t), o);
    }
    if (player && !player.vehicle && Math.abs(v.lift || 0) < 1.5) mira(player.pos.x, player.pos.z, 0.5, player);
    return best && this.parado(best) ? best : null;
  }

  // ¿este vehículo puede rodear? La Metrovía no sale de su carril y los buses de los terminales siguen sus andenes
  puede(v) {
    const ai = v.ai;
    return !!(!this.apagada && ai && ai.to && ai.edge && !v.metro && !v.route && !v.pilot && !v.parked && !(ai.pick > 0) && !(v.cargo && v.cargo.dwell > 0));
  }
  // con cuánto espacio se detiene detrás de algo parado: lo que necesita para salir girando
  hueco(v) { return v.t.trailer ? 9 : v.t.tren || v.t.L > 7 ? 7.5 : 5.8; }

  // a la vuelta de una curva lo parado no queda delante del capó: se busca siguiendo la calle (tres veces por segundo, y
  // solo si hay algo parado o casi parado cerca). Devuelve lo que hay en su carril y a cuántos metros de la trompa.
  curva(v) {
    const ai = v.ai, c = ai.eC;
    if (c && this.reloj < c.t && (c.o.absSpeed < 3 || (c.o.ai && c.o.ai.esq))) return c;
    if ((ai.eV || 0) > this.reloj) return null;
    ai.eV = this.reloj + 0.33; ai.eC = null;
    const hl = v.t.L / 2, hw = v.t.W / 2;
    let C = null, yo = 0, best = null, bd = 18;
    for (const o of this.tr.vehicles) {
      if (o === v || o === ai.blk || o.parkSlot || otroPiso(v, o)) continue;
      const esq = !!(o.ai && o.ai.esq); // o alguien que viene rodeando por este carril
      if ((!esq && !(o.absSpeed < 2.5)) || Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) > 24 + hl) continue;
      const cs = Math.cos(o.heading), sn = Math.sin(o.heading), firme = !esq && this.parado(o);
      if (esq && cs * Math.cos(v.heading) + sn * Math.sin(v.heading) > 0) continue;
      if (!C) { C = new Camino(this.tr, v, 40); yo = C.ubica(v.pos.x, v.pos.z, 0, 0).s; }
      const u = C.ubica(o.pos.x, o.pos.z), d = u.s - yo - hl - o.t.L / 2;
      if (!esq && !firme && cs * C.tx[u.i] + sn * C.tz[u.i] < 0.3) continue; // quien cruza o viene de frente ya se apartará
      if (d > 0 && d < bd && Math.abs(u.lat - carril(C.E[u.i])) < hw + o.t.W / 2 + 0.1) { bd = d; best = o; }
    }
    if (best) ai.eC = { o: best, d: bd, g: (best.ai && best.ai.esq) || this.parado(best) ? this.hueco(v) : 1.4, x: v.pos.x, z: v.pos.z, t: this.reloj + 0.33 };
    return ai.eC;
  }

  // moveAI encontró algo delante (ai.blk): si está parado de verdad, busca por dónde pasarlo
  busca(v, player) {
    const ai = v.ai;
    if (this.cupo <= 0 || (ai.eT || 0) > this.reloj || !this.puede(v) || !this.parado(ai.blk)) return false;
    this.cupo--; this.cuenta.planes++;
    const r = this.plan(v, player, ai.blk);
    if (r === 'espera') ai.eT = this.reloj + 0.35; // alguien viene: se vuelve a mirar enseguida
    else if (!r) { ai.eN = (ai.eN || 0) + 1; ai.eT = this.reloj + (ai.eN > 12 ? 1.5 : 0.3); }
    else { ai.esq = r; ai.eN = 0; ai.cola = r.C.E.slice(2); return true; }
    return false;
  }

  plan(v, player, blk) {
    const ai = v.ai, C = new Camino(this.tr, v), hw = v.t.W / 2, hl = v.t.L / 2;
    const yo = C.ubica(v.pos.x, v.pos.z, 0, 0), cola = v.t.trailer && v.rear ? largoAtras(v.t) * 2 + 1 : v.t.tren ? 2 : 0;
    // lo que está quieto cerca de la calle, con el sitio que ocupa en ella
    const quietos = [], mueven = [], pts = [];
    for (const o of this.tr.vehicles) {
      if (o === v || otroPiso(v, o)) continue;
      const d = Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z);
      if (d > 170) continue;
      if ((o.quieto || 0) < 0.4 && o.absSpeed >= 0.3) { mueven.push(o); continue; }
      if (d > LARGO + 10) continue;
      const cj = cajasDe(o);
      let s0 = 1e9, s1 = -1e9, l0 = 1e9, l1 = -1e9;
      for (const b of cj) for (const [a, c] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const u = C.ubica(b.x + b.c * b.hl * a - b.s * b.hw * c, b.z + b.s * b.hl * a + b.c * b.hw * c);
        s0 = Math.min(s0, u.s); s1 = Math.max(s1, u.s); l0 = Math.min(l0, u.lat); l1 = Math.max(l1, u.lat);
      }
      if (l0 > 12 || l1 < -12) continue;
      quietos.push({ o, cj, s0, s1, l0, l1 });
    }
    for (const p of this.tr.peds) {
      if (Math.abs(p.pos.x - v.pos.x) > 60 || Math.abs(p.pos.z - v.pos.z) > 60) continue;
      pts.push([p.pos.x, p.pos.z, 0.75, p]);
      if (p.nino) pts.push([p.nino.x, p.nino.z, 0.75, p]);
    }
    if (player && !player.vehicle) pts.push([player.pos.x, player.pos.z, 1, player]);
    if (Math.abs(v.lift || 0) >= 1.5) pts.length = 0; // en el puente o en el túnel no hay peatones
    for (const c of this.tr.world.closures || []) {
      const n = Math.max(1, Math.ceil(c.half * 2));
      for (let k = 0; k <= n; k++) pts.push([c.ax + ((c.bx - c.ax) * k) / n, c.az + ((c.bz - c.az) * k) / n, c.r + 0.3, null]);
    }
    // el obstáculo: un carro o una persona
    let ob = quietos.find((q) => q.o === blk);
    if (!ob) {
      if (blk.t && blk.t.L) return null;
      const u = C.ubica(blk.pos.x, blk.pos.z);
      ob = { o: blk, s0: u.s - 0.6, s1: u.s + 0.6, l0: u.lat - 0.6, l1: u.lat + 0.6, cj: [] };
    }
    if (ob.s1 < yo.s) return null;
    // lo que está parado pegado a él (el dueño junto a su carro, dos que chocaron) se rodea todo junto
    { const la = C.en((ob.s0 + ob.s1) / 2).lane;
      for (const q of quietos) if (q.o !== blk && q.s0 < ob.s1 + 3 && q.s1 > ob.s0 - 3 && q.s0 > yo.s + hl && q.l0 < la + hw && q.l1 > la - hw && this.parado(q.o)) ob = { o: blk, cj: ob.cj, s0: Math.min(ob.s0, q.s0), s1: Math.max(ob.s1, q.s1), l0: Math.min(ob.l0, q.l0), l1: Math.max(ob.l1, q.l1) }; }
    const gente = (l0, l1, a, b) => pts.some((p) => { const u = C.ubica(p[0], p[1]); return u.s > a && u.s < b && u.lat > l0 - p[2] && u.lat < l1 + p[2]; });

    // a qué lado y cuánto: los sitios junto al obstáculo que caben en la calzada, primero el que menos se aparta
    const P = C.en((ob.s0 + ob.s1) / 2), lane = P.lane, tope = P.w / 2 - hw + (Math.abs(v.lift || 0) > 1.5 ? 0.45 : 0.08); // (el puente tiene berma; en la calle, la vereda no se pisa)
    const lento = ai.speed < 0.6, n = lento ? (ai.eN || 0) % 4 : 0, justo = n > 0; // tras un intento fallido, más ajustado y despacio
    const cand = [];
    for (const d of justo ? [0.24, 0.45, 0.9, 1.5] : [0.45, 0.9, 1.5]) for (const L of [ob.l0 - hw - d, ob.l1 + hw + d]) {
      if (Math.abs(L) > tope) continue;
      cand.push([L, Math.abs(L - lane) + (L > lane && lane > 0 ? 0.6 : 0)]);
    }
    if (!cand.length) return null;
    cand.sort((a, b) => a[1] - b[1]);
    // los modos: girando con holgura; retrocediendo un poco primero; y, si no hay más remedio, bien cerrado
    const atras = lento && !v.t.trailer && !v.t.tren ? [0, 3, 7, 0][n] : 0;
    if (atras && !this.libreAtras(v, atras, quietos, mueven, pts)) return null;
    const R = v.t.trailer ? 8 : v.t.tren ? 5.2 : v.t.L > 7 ? 9 : v.t.L < 3.6 ? 3.2 : n === 3 ? 1.6 : 4.6;
    let espera = false;
    const hechos = [];
    for (const [L] of cand) {
      if (hechos.some((h) => Math.abs(h - L) < 0.3)) continue;
      hechos.push(L);
      // dónde se vuelve al carril: después del obstáculo y de lo que haya parado enseguida
      let sC = ob.s1 + hl + 0.9 + cola, sD, sirve = true;
      const vuelta = clamp(Math.abs(L - lane) * 3.2, 5, 14) + (v.t.L > 7 ? 5 : 0);
      for (let k = 0; k < 8; k++) {
        sD = sC + vuelta;
        const est = quietos.find((q) => q.s1 > yo.s + hl && q.s0 < sD + hl + 1 && q.s1 > sC - hl - cola && q.l0 < lane + hw + 0.3 && q.l1 > lane - hw - 0.3 && q.s1 + hl + 0.9 + cola > sC + 0.01);
        if (!est) break;
        // una fila que espera su turno no se rebasa
        if (est.o !== blk && !this.parado(est.o)) { sirve = false; espera = true; break; }
        sC = est.s1 + hl + 0.9 + cola;
      }
      if (!sirve || sD > C.fin - 1) { if (sirve && ob.s1 + hl + 2 > C.fin) continue; if (!sirve) continue; }
      const y0 = yo.s - atras, sB = clamp(ob.s0 - hl - 0.2, y0 + 1.5, y0 + (v.t.L > 7 ? 22 : 15));
      if (quietos.some((q) => q.s1 > sB - hl && q.s0 < Math.min(sC, C.fin) + hl - 1 && q.l0 < L + hw + 0.1 && q.l1 > L - hw - 0.1)) continue;
      if (gente(L - hw, L + hw, sB, sC)) { espera = true; continue; }
      const T = this.simula(C, v, { atras, y0, lat0: yo.lat, L, sB, sC, sD, R, justo }, quietos, pts);
      if (!T) continue;
      if (!this.sinTrafico(C, v, T, mueven, quietos, ob, yo)) { espera = true; continue; }
      if (!this.sinPared(v, T)) continue;
      return { C, T, L, blk, i: 0, k: 0, dir: 1, t: 0, izq: L < lane };
    }
    return espera ? 'espera' : null;
  }

  // el carro sigue una línea corrida: de su sitio a L, a lo largo de L, y de vuelta al carril
  simula(C, v, q, quietos, pts) {
    const { L, sB, sC, sD, R, justo } = q, m = justo ? 0.1 : 0.2, hl = v.t.L / 2, hw = v.t.W / 2, T = [];
    let x = v.pos.x, z = v.pos.z, h = v.heading;
    const push = (dir, s, k) => T.push({ x, z, h, s, dir, vm: dir < 0 ? 1.8 : Math.min(justo ? 4 : 8.5, Math.max(2.2, Math.sqrt(2.6 / Math.max(0.02, Math.abs(k))))) });
    let s = q.y0 + q.atras;
    push(q.atras ? -1 : 1, s, 0);
    for (let b = PASO; b <= q.atras + 1e-6; b += PASO) { x -= Math.cos(h) * PASO; z -= Math.sin(h) * PASO; s -= PASO; push(-1, s, 0); }
    if (q.atras) { s = Math.max(0, s); push(1, s, 0); }
    const cerca = [];
    for (const o of quietos) for (const b of o.cj) cerca.push(b);
    let rx = 0, rz = 0, rh = 0, H = 0, TR = 0, rl = 0;
    if (v.t.trailer && v.rear) { rx = v.rear.x; rz = v.rear.z; H = v.t.hitch || hl - 1.4; rl = largoAtras(v.t); TR = Math.hypot(x - Math.cos(h) * H - rx, z - Math.sin(h) * H - rz) || 1; }
    const V = v.t.tren && v.vagones ? v.vagones.map((r) => ({ x: r.ex, z: r.ez })) : null; // los vagones del gusanito, uno detrás de otro
    const mira = clamp(R * 0.8, 1.8, 5), n = Math.ceil((C.fin - s) / PASO) + 30;
    const borde = Math.abs(v.lift || 0) > 1.5 ? 0.6 : 0.2, s0 = s, y = C.ubica(x, z, 0, 1).lat;
    const quiere = (u) => {
      const p = C.en(u), a = y + (L - y) * suave((u - s0) / Math.max(1, sB - s0));
      return u < sC ? a : a + (p.lane - a) * suave((u - sC) / (sD - sC));
    };
    const c = { x: 0, z: 0, c: 1, s: 0, hl: hl + m, hw: hw + m, R: Math.hypot(hl + m, hw + m) };
    const cr = { x: 0, z: 0, c: 1, s: 0, hl: rl + m, hw: hw + m, R: Math.hypot(rl + m, hw + m) };
    for (let i = 0; i < n; i++) {
      const u = Math.min(C.fin, s + mira), p = C.en(u, quiere(u));
      const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz) || 1;
      let a = angDiff(h, Math.atan2(dz, dx));
      const mr = angDiff(Math.atan2(p.tz, p.tx), Math.atan2(dz, dx)), mx = justo ? 0.75 : 0.6; // cuánto se atraviesa, como mucho
      if (Math.abs(mr) > mx) a = angDiff(h, Math.atan2(p.tz, p.tx) + Math.sign(mr) * mx);
      const k = clamp((2 * Math.sin(clamp(a, -1.5, 1.5))) / Math.max(l, 0.8), -1 / R, 1 / R);
      h += k * PASO; x += Math.cos(h) * PASO; z += Math.sin(h) * PASO;
      const g = C.en(s);
      const rel = angDiff(Math.atan2(g.tz, g.tx), h);
      if (Math.abs(rel) > 1.9) return null;
      s += clamp((x - g.x) * g.tx + (z - g.z) * g.tz, 0.02, 1.2);
      push(1, s, k);
      const e = C.en(s), lat = (x - e.x) * e.nx + (z - e.z) * e.nz;
      // las cuatro llantas dentro de la calzada (en las esquinas de las calles hay más sitio)
      const ang = angDiff(Math.atan2(e.tz, e.tx), h), cerco = Math.min(s - C.s[e.i], C.s[e.i + 1] - s), esquina = cerco < e.w * 0.6 && C.E.length > 1;
      if (!esquina && Math.abs(lat) + hw * Math.abs(Math.cos(ang)) + (hl - 0.9) * Math.abs(Math.sin(ang)) > Math.max(e.w / 2 + borde, Math.abs(y) + hw + 0.25)) return null;
      c.x = x; c.z = z; c.c = Math.cos(h); c.s = Math.sin(h);
      for (const b of cerca) if (tocan(c, b)) return null;
      for (const q of pts) if (Math.abs(q[0] - x) < 12 && Math.abs(q[1] - z) < 12 && lejos(c, q[0], q[1]) < q[2] - 0.2) return null;
      if (rl) {
        const hx = x - c.c * H, hz = z - c.s * H, ex = rx - hx, ez = rz - hz, d = Math.hypot(ex, ez) || 1;
        rx = hx + (ex / d) * TR; rz = hz + (ez / d) * TR; rh = Math.atan2(hz - rz, hx - rx);
        if (Math.abs(angDiff(h, rh)) > 1.1) return null;
        cr.x = rx; cr.z = rz; cr.c = Math.cos(rh); cr.s = Math.sin(rh);
        for (const b of cerca) if (tocan(cr, b)) return null;
        for (const q of pts) if (Math.abs(q[0] - rx) < 14 && Math.abs(q[1] - rz) < 14 && lejos(cr, q[0], q[1]) < q[2] - 0.2) return null;
      }
      if (V) {
        const t = v.t.tren;
        let hx = x - c.c * t.gancho, hz = z - c.s * t.gancho, ha = h;
        cr.hl = largoAtras(v.t) + m; cr.R = Math.hypot(cr.hl, cr.hw);
        for (const r of V) {
          const a = Math.atan2(hz - r.z, hx - r.x), ca = Math.cos(a), sa = Math.sin(a);
          if (Math.abs(angDiff(ha, a)) > t.tope - 0.1) return null;
          r.x = hx - ca * t.ojo; r.z = hz - sa * t.ojo;
          cr.x = r.x + ca * t.medio; cr.z = r.z + sa * t.medio; cr.c = ca; cr.s = sa;
          for (const b of cerca) if (tocan(cr, b)) return null;
          for (const q of pts) if (Math.abs(q[0] - cr.x) < 12 && Math.abs(q[1] - cr.z) < 12 && lejos(cr, q[0], q[1]) < q[2] - 0.2) return null;
          hx = r.x - ca * t.atras; hz = r.z - sa * t.atras; ha = a;
        }
      }
      if (s > sD && Math.abs(lat - e.lane) < 0.4 && Math.abs(ang) < 0.15) return this.frenadas(T);
      // se acabó la calle conocida: vale si ya pasó el obstáculo y no va en contravía
      if (s > C.fin - 1.2) return s > sC + 1 && (C.E[e.i].oneway || lat > -0.2) ? this.frenadas(T) : null;
    }
    return null;
  }
  // llega a cada curva a la velocidad que esa curva permite; y en qué momento pasa por cada punto
  frenadas(T) {
    for (let i = T.length - 2; i >= 0; i--) T[i].vm = T[i].dir !== T[i + 1].dir ? 0.8 : Math.min(T[i].vm, Math.sqrt(T[i + 1].vm ** 2 + 2 * 4 * PASO));
    return T;
  }

  libreAtras(v, d, quietos, mueven, pts) {
    const h = v.heading, m = v.t.L / 2 + d / 2 + 0.5, b = caja(v.pos.x - Math.cos(h) * m, v.pos.z - Math.sin(h) * m, h, d / 2 + 0.5, v.t.W / 2 + 0.2);
    if (quietos.some((q) => q.cj.some((c) => tocan(b, c)))) return false;
    if (mueven.some((o) => { const e = cajasDe(o, 0.6 + o.absSpeed * 0.8); return e.some((c) => tocan(b, c)); })) return false;
    return !pts.some((p) => lejos(b, p[0], p[1]) < p[2]);
  }

  // ¿alguien viene por donde se va a pasar? Se compara, instante por instante, dónde irá cada uno
  sinTrafico(C, v, T, mueven, quietos, ob, yo) {
    const hl = v.t.L / 2, hw = v.t.W / 2, otros = [];
    // los que esperan de frente (también ellos pueden arrancar) no cuentan: están en quietos y la huella no los toca
    for (const o of mueven) {
      const u = C.ubica(o.pos.x, o.pos.z), E = C.E[u.i];
      const fx = Math.cos(o.heading), fz = Math.sin(o.heading), dir = fx * C.tx[u.i] + fz * C.tz[u.i];
      if (Math.abs(u.lat) > E.w / 2 + 3 || Math.abs(dir) < 0.35) continue;
      const sg = Math.sign(dir), esq = o.ai && o.ai.esq;
      let lat = esq ? (sg > 0 ? o.ai.esq.L : -o.ai.esq.L) : u.lat;
      // el que viene detrás en el mismo carril se queda detrás
      if (sg > 0 && u.s < yo.s && !esq && Math.abs(u.lat - yo.lat) < 1.3) continue;
      const vo = sg < 0 ? Math.max(o.absSpeed, o.driver === 'ai' ? (E.major ? 11 : 8.5) : 0) : o.absSpeed;
      otros.push({ s: u.s, lat, vo: vo * sg, l: hl + o.t.L / 2 + alcance(o, 9) + (sg < 0 ? 4 : 2.5), a: hw + o.t.W / 2 + 0.35 });
    }
    if (!otros.length) return true;
    let t = 0, vel = v.ai.speed;
    for (let i = 1; i < T.length; i++) {
      vel = Math.min(T[i].vm, Math.sqrt(vel * vel + 2 * 4.5 * PASO));
      t += PASO / Math.max(0.8, vel);
      if (i % 2) continue;
      const e = C.en(T[i].s), lat = (T[i].x - e.x) * e.nx + (T[i].z - e.z) * e.nz;
      for (const o of otros) {
        const so = o.s + o.vo * t;
        if (Math.abs(lat - o.lat) < o.a && Math.abs(so - T[i].s) < o.l) return false;
      }
    }
    return true;
  }

  // edificios y agua: las esquinas de la huella, cada metro y medio (en el puente no hacen falta)
  sinPared(v, T) {
    if (Math.abs(v.lift || 0) >= 1.5) return true;
    const w = this.tr.world, hl = v.t.L / 2, hw = v.t.W / 2;
    for (let i = 2; i < T.length; i += 3) {
      const p = T[i], c = Math.cos(p.h), s = Math.sin(p.h);
      for (const k of [1, -1]) if (w.blocked(p.x + c * hl - s * hw * k, p.z + s * hl + c * hw * k, 0)) return false;
    }
    return true;
  }

  // recorre la huella; devuelve false si ya no va (y el carro sigue como siempre)
  sigue(v, dt, player) {
    const ai = v.ai, e = ai.esq, T = e.T, C = e.C;
    const deja = (t = 0.5) => { ai.esq = null; ai.cola = null; ai.eT = this.reloj + t; this.cuenta.canceladas++; return false; };
    if (C.E[e.k] !== ai.edge || !graph.nodes.has(ai.to.x + ',' + ai.to.z)) return deja();
    e.t += dt;
    const i = Math.floor(e.i), f = e.i - i, a = T[i], b = T[Math.min(T.length - 1, i + 1)];
    const px = a.x + (b.x - a.x) * f, pz = a.z + (b.z - a.z) * f;
    let ox = v.pos.x - px, oz = v.pos.z - pz;
    if (Math.hypot(ox, oz) > 1.3) return deja(); // lo corrieron de un golpe
    // el que estaba parado arrancó y todavía no se salía del carril
    if (e.dir > 0 && i < 5 && e.blk.absSpeed > 1.2) return deja(1);
    const alante = e.dir > 0;
    let target = alante ? Math.min(b.vm, ai.edge.t === 'service' ? 5 : 8.5) : 1.8;
    // arrancó cuando ya lo estaban pasando: si va delante, que se vaya primero
    if (alante && e.blk.t && e.blk.absSpeed > 0.8 && (e.blk.pos.x - v.pos.x) * Math.cos(v.heading) + (e.blk.pos.z - v.pos.z) * Math.sin(v.heading) > -v.t.L * 0.4) target = Math.min(target, Math.max(0, e.blk.absSpeed - 3));
    // lo que se cruza
    ai.blk = null;
    const hl = v.t.L / 2, hw = v.t.W / 2, lejosD = 2.5 + (ai.speed * ai.speed) / 12 + ai.speed * 0.35, N = Math.ceil(lejosD / PASO);
    const cd = Math.cos(v.heading), sd = Math.sin(v.heading), sg = alante ? b.dir : -b.dir;
    const yo = caja(v.pos.x, v.pos.z, v.heading, hl + 0.05, hw + 0.05);
    const est = [];
    for (const o of this.tr.vehicles) {
      if (o === v || otroPiso(v, o)) continue;
      const rx = o.pos.x - v.pos.x, rz = o.pos.z - v.pos.z;
      if (rx * rx + rz * rz > (lejosD + hl + o.t.L / 2 + alcance(o, 14) + 8) ** 2) continue;
      if ((rx * cd + rz * sd) * sg < -hl - 1 && !o.rear) continue; // quedó atrás
      for (const c of cajasDe(o)) {
        if (tocan(yo, c)) continue;
        est.push([c, o]);
        if (o.absSpeed > 1) { const d = { ...c }; d.x += o.vel.x * 0.6; d.z += o.vel.z * 0.6; if (!tocan(yo, d)) est.push([d, o]); }
      }
    }
    const pts = [];
    if (Math.abs(v.lift || 0) < 1.5) {
      for (const p of this.tr.peds) if (Math.abs(p.pos.x - v.pos.x) < 16 && Math.abs(p.pos.z - v.pos.z) < 16) { pts.push([p.pos.x, p.pos.z, p]); if (p.nino) pts.push([p.nino.x, p.nino.z, p]); }
      if (player && !player.vehicle && Math.hypot(player.pos.x - v.pos.x, player.pos.z - v.pos.z) < 20) pts.push([player.pos.x, player.pos.z, player]);
    }
    if (est.length || pts.length) {
      const c = caja(0, 0, 0, hl + 0.05, hw + 0.05);
      for (let j = 1; j <= N; j += 1) {
        const k = alante ? i + j : i + 1 - j;
        if (k < 0 || k >= T.length) break;
        const q = T[k];
        if (alante && q.dir !== b.dir) break;
        c.x = q.x; c.z = q.z; c.c = Math.cos(q.h); c.s = Math.sin(q.h);
        let da = null;
        for (const [d, o] of est) if (tocan(c, d)) { da = o; break; }
        if (!da) for (const p of pts) if (lejos(c, p[0], p[1]) < 0.55 && lejos(yo, p[0], p[1]) > 0.1) { da = p[2]; break; }
        if (da) { ai.blk = da; target = Math.min(target, Math.max(0, (j * PASO - 1.1) * 1.3)); break; }
      }
    }
    ai.speed += Math.max(-14 * dt, Math.min((v.t.L > 7 ? 3.2 : 5) * dt, target - ai.speed));
    if (ai.speed < 0) ai.speed = 0;
    e.i += ((alante ? 1 : -1) * ai.speed * dt) / PASO;
    ai.stuck = ai.speed < 0.3 ? ai.stuck + dt : 0;
    if (alante && b.dir < 0 && ai.stuck > 1.5) return deja(1); // retrocedía para tener espacio y ya hay alguien atrás
    if (ai.stuck > 5) {
      // trabado a medio paso: si apenas salía, regresa por donde vino y vuelve a intentar; si no, sigue como siempre
      if (alante && b.dir > 0 && b.s < T[0].s + 10 && !v.t.trailer && !v.t.tren) { e.dir = -1; ai.stuck = 0; }
      else return deja(2);
    }
    if (!alante && e.i <= 0) return deja(2);
    if (e.i >= T.length - 1) { ai.esq = null; this.cuenta.hechas++; e.i = T.length - 1.001; }
    const j = Math.max(0, Math.floor(e.i)), g = e.i - j, A = T[j], B = T[Math.min(T.length - 1, j + 1)];
    // el punto de la huella más lo que estaba corrido, que se va borrando
    const m = Math.max(0, 1 - 3 * dt), h0 = v.heading, h1 = A.h + angDiff(A.h, B.h) * g;
    ox *= m; oz *= m;
    v.pos.x = A.x + (B.x - A.x) * g + ox; v.pos.z = A.z + (B.z - A.z) * g + oz;
    v.heading = h1 + angDiff(h1, h0) * Math.max(0, 1 - 6 * dt);
    const s = ai.speed * (alante ? B.dir : -B.dir);
    v.vel.x = Math.cos(v.heading) * s; v.vel.z = Math.sin(v.heading) * s;
    v.steerVis = clamp((angDiff(A.h, B.h) / PASO) * 3, -0.6, 0.6);
    // va pasando de una calle a la siguiente, como siempre
    while (alante && B.dir > 0 && e.k < C.E.length - 1 && B.s > C.s[e.k + 1]) {
      e.k++;
      if (!this.tr.advance(v) || ai.edge !== C.E[e.k]) { ai.esq = null; ai.cola = null; break; }
    }
    v.sync();
    return true;
  }
}
