// Cuándo hace cada gesto (poses.js) la gente de la calle. No al azar porque sí: para un taxi quien está en el filo de la vereda, mirando hacia donde
// vienen los carros; saluda a alguien que tiene cerca (y a veces le responden) o a ti si vas a pie; se amarra los zapatos arrimado a un lado; se
// cubre la cara del susto; corre quien va tarde; y quien espera el bus, la Metrovía o descansa en un parque cruza los brazos, se pone la mano en
// la cintura, se peina, se rasca la cabeza, se mira los zapatos, revisa el celular, ve la hora o mira al cielo. Pocos a la vez y solo cerca de ti. Nunca en una pelea, huyendo, conversando,
// en una misión, con el perro o cruzando la calle; y si viene un carro, lo suelta y se aparta.
import { stepWalk } from './crowd.js';

const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return d; };
const rand = (a, b) => a + Math.random() * (b - a);
const DURA = { taxi: [3.5, 6], saluda: [2.6, 3.4], cintura: [4, 8], brazos: [5, 10], cubre: [1.1, 1.6], peina: [2.6, 3.6], zapatos: [2.4, 3.6], pasadores: [5, 7], beso: [2, 2.4], cabeza: [2.4, 3.8], celular: [5, 10], reloj: [2.4, 3.4], cielo: [3, 5] };
const CAMINA = { taxi: 3, saluda: 3, pasadores: 1.7, cabeza: 1.4, peina: 1.4, zapatos: 1.2, cintura: 1.3, brazos: 1.3, beso: 0.9, corre: 2, celular: 2, reloj: 1.4, cielo: 1.1 };
const PARADA = { taxi: 2.2, brazos: 2.2, cintura: 2, cabeza: 1.2, peina: 1.2, zapatos: 1.2, saluda: 0.9, pasadores: 0.5, celular: 2.4, reloj: 1.8, cielo: 0.7 };
const ANDEN = { brazos: 2.2, cintura: 2, cabeza: 1.2, peina: 1.2, zapatos: 1.2, saluda: 0.6, celular: 2.4, reloj: 1.8, cielo: 0.6 };
const PARQUE = { brazos: 1.5, cintura: 1.8, cabeza: 1, peina: 1, zapatos: 1, saluda: 1.2, pasadores: 1.2, beso: 0.5, celular: 1.8, reloj: 0.7, cielo: 1.4 };
const NINO = new Set(['saluda', 'cabeza', 'zapatos', 'pasadores', 'corre', 'cielo']), LEJOS = 48; // más lejos que esto casi no se nota
const adulto = (h) => h.look.kind !== 'kid' && h.look.kind !== 'teen';

export class PosesCalle {
  constructor(T) { this.T = T; this.n = 0; this.max = 3; this.ult = []; this.paz = true; this.px = this.pz = 0; this.aPie = null; this.reloj = 0; this.cuenta = {}; this.sal = 6; this.sinBeso = 0; this.ritmo = 1; }

  // una vez por cuadro, antes de mover a nadie
  cuadro(dt, player) {
    this.px = player.pos.x; this.pz = player.pos.z; this.aPie = player.vehicle ? null : player.pos;
    if ((this.reloj -= dt) > 0) return;
    this.reloj = 0.5;
    let cerca = 0, susto = 0, n = 0;
    const mira = (p) => { if (p.ge) n++; if (this.lejos(p) < LEJOS) cerca++; };
    for (const p of this.T.peds) { mira(p); if ((p.scare > 0 || (p.fi && p.fi.st)) && this.lejos(p) < 30) susto++; }
    const L = this.T.life; for (const p of L.park) mira(p); for (const s of L.stopsOn) for (const p of s.people) mira(p); for (const s of L.stations) for (const p of s.waiting) mira(p);
    this.n = n; this.paz = !susto; this.max = Math.max(2, Math.round(cerca * 0.24));
    this.ritmo = Math.min(1, Math.max(0.28, cerca / 14)); // con poca gente cerca (en el celular), a cada quien le toca más seguido
    if ((this.sal -= 0.5) <= 0 && this.paz && n < this.max + 1) this.seCruzan();
  }
  lejos(p) { return Math.hypot(p.pos.x - this.px, p.pos.z - this.pz); }

  // dos que se ven venir: uno saluda (o, entre adultos, lanza un beso) y casi siempre le responden. Se busca cada medio segundo hasta que alguien se cruza
  seCruzan() {
    const P = this.T.peds, i0 = Math.floor(Math.random() * P.length), tu = Math.random() < 0.12, // a ti, de vez en cuando: primero se busca a dos de la calle
      hasta = 14 + Math.min(10, -this.sal * 0.6); // si hace rato no se cruza nadie (en el celular hay poca gente), también de una vereda a la otra
    for (let k = 0; k < P.length; k++) {
      const p = P[(i0 + k) % P.length]; if (p.nino || !this.libre(p)) continue;
      const q = this.alguien(p, P, hasta > 20 ? 1.5 : 1.1, hasta, tu); if (!q) continue;
      const beso = !q.tu && adulto(p.h) && adulto(q.h) && !q.nino && (Math.random() < 0.35 || this.sinBeso > 2);
      this.sinBeso = beso ? 0 : this.sinBeso + 1;
      this.saluda(p, beso ? 'beso' : 'saluda', q, P); this.sal = rand(9, 20); return;
    }
  }
  // va caminando sin nada que hacer, cerca de ti y por la vereda
  libre(p) { return !p.ge && !p.dog && !p.story && !p.keep && !(p.down > 0) && !(p.scare > 0) && !(p.flee > 0) && !(p.prisa > 0) && !(p.fi && p.fi.st) && p.h.look.acc !== 'umbrella' && this.lejos(p) < LEJOS && this.enVereda(p); }

  // ¿le toca hacer algo? (cada quien tiene su propio reloj, para que no sea todos a la vez)
  toca(p, dt, de = 7, a = 30) {
    if (p.gs === undefined) p.gs = rand(1, a);
    if ((p.gs -= dt) > 0) return false;
    const si = this.paz && this.n < this.max && !p.story && !p.keep && p.h.look.acc !== 'umbrella' && this.lejos(p) < LEJOS;
    p.gs = si ? rand(de, a) * this.ritmo : rand(3, 8);
    return si;
  }
  escoge(lista, vale) {
    let t = 0; const L = [];
    for (const id in lista) { const w = vale(id) * lista[id] * (this.ult.includes(id) ? 0.15 : 1); if (w > 0) { L.push([id, w]); t += w; } }
    let r = Math.random() * t; for (const [id, w] of L) if ((r -= w) <= 0) return id;
    return null;
  }
  empieza(p, id, { cara = p.heading, a = null, espera = 0, dura = 0 } = {}) {
    const d = DURA[id]; p.ge = { id, cara, a, espera, t: dura || rand(d[0], d[1]), va: 0 }; this.n++;
    this.cuenta[id] = (this.cuenta[id] || 0) + 1; this.ult.push(id); if (this.ult.length > 6) this.ult.shift();
    return true;
  }
  corta(p) { if (p.ge) { p.ge = null; this.n--; } p.prisa = 0; if (p.h.gesto) { p.h.gesto = null; p.h.gestoLado = 0; } }

  // a quién saludar: alguien de pie cerca y más o menos al frente, o el jugador a pie
  alguien(p, lista, ang = 1.5, hasta = 12, tu = true) {
    let q = null, m = hasta;
    const ve = (x, z) => { const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); return d > 2 && d < m && Math.abs(angDiff(p.heading, Math.atan2(dz, dx))) < ang ? d : 0; };
    for (const o of lista) if (o !== p && !(o.down > 0) && !(o.scare > 0) && !(o.fi && o.fi.st) && !o.ge && !o.story) { const d = ve(o.pos.x, o.pos.z); if (d) { m = d; q = o; } }
    if (this.aPie && tu) { const d = ve(this.aPie.x, this.aPie.z); if (d && (!q || Math.random() < 0.3)) q = { pos: this.aPie, tu: true }; }
    return q;
  }
  saluda(p, id, q, lista) {
    const cara = Math.atan2(q.pos.z - p.pos.z, q.pos.x - p.pos.x);
    if (!q.tu && lista === this.T.peds && Math.random() < 0.85 && !q.nino && !q.dog && !(q.prisa > 0) && this.enVereda(q) && q.h.look.acc !== 'umbrella') this.empieza(q, 'saluda', { cara: cara + Math.PI, espera: rand(0.5, 1) }), (this.cuenta.responde = (this.cuenta.responde || 0) + 1); // le responden
    return this.empieza(p, id, { cara });
  }

  // cuánto está a un lado del eje de la calle, y si va por la vereda y lejos de la esquina
  lateral(p) { const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, l = Math.hypot(dx, dz) || 1, x = p.pos.x - p.from.x, z = p.pos.z - p.from.z; return { ux: dx / l, uz: dz / l, l, al: (x * dx + z * dz) / l, la: (-x * dz + z * dx) / l }; }
  enVereda(p) { const e = p.edge; if (!e || e.steps || p.via) return false; const q = this.lateral(p); return q.al > 5 && q.al < q.l - 5 && (!e.drive || Math.abs(q.la) > e.w / 2 + 0.5); }

  // ---------- quien camina por la calle (traffic.js) ----------
  // Devuelve true si este cuadro se queda parado (o arrimándose) por su gesto: ya quedó su nuevo sitio, su rumbo y su paso
  pasea(p, dt) {
    if (p.dog) return false;
    p.asus = false;
    const g = p.ge;
    if (g) return this.sigue(p, g, dt);
    if (p.susto) { // pasó el peligro, o lo ve desde cierta distancia: se cubre la cara un momento
      const c = p.susto; p.susto = null; if (!p.nino && this.n < this.max + 2 && this.lejos(p) < LEJOS && this.enVereda(p)) return this.empieza(p, 'cubre', { cara: c === true ? p.heading : c });
    }
    if (p.prisa > 0) { p.prisa -= dt; return false; }
    if (!this.toca(p, dt)) return false;
    if (!this.enVereda(p)) { p.gs = rand(1, 3); return false; } // en la esquina o cruzando: en cuanto llegue a la vereda
    const L = p.h.look, nino = L.kind === 'kid', q = this.alguien(p, this.T.peds), W = this.T.world, e = p.edge, S = this.lateral(p), lado = S.la < 0 ? -1 : 1;
    // hacia afuera de la calle (nx, nz)
    const nx = -S.uz * lado, nz = S.ux * lado, filo = Math.abs(S.la) - (e.w / 2 + 0.7), cabe = (d) => { const x = p.pos.x + nx * d, z = p.pos.z + nz * d; return W.blocked && W.blocked(x, z, 0.45) ? null : { x, z }; };
    const id = this.escoge(CAMINA, (k) => {
      if (nino && !NINO.has(k)) return 0;
      if (p.nino) return k === 'cabeza' || k === 'peina' || (k === 'saluda' && q && Math.abs(angDiff(p.heading, Math.atan2(q.pos.z - p.pos.z, q.pos.x - p.pos.x))) < 0.5) ? 1 : 0; // con su hijo de la mano, sin voltearse
      if (k === 'saluda') return q ? 1 : 0;
      if (k === 'beso') return q && !q.tu && adulto(p.h) && adulto(q.h) && !q.nino ? 1 : 0;
      if (k === 'taxi') return e.drive && filo < 2.4 && (filo < 0.2 || cabe(-filo)) ? 1 : 0; // si alcanza a llegar al filo
      if (k === 'corre') return L.kind === 'old' ? 0 : 1;
      return 1;
    });
    if (!id) return false;
    if (id === 'corre') { p.prisa = rand(5, 10); this.cuenta.corre = (this.cuenta.corre || 0) + 1; return false; }
    if (id === 'saluda' || id === 'beso') return this.saluda(p, id, q, this.T.peds);
    if (id === 'taxi') { // en el filo, de cara a la calle y volteado hacia los carros que vienen (por su izquierda)
      return this.empieza(p, id, { cara: Math.atan2(-nz, -nx) - 0.6, a: filo > 0.15 ? cabe(-filo) : null });
    }
    if (id === 'pasadores') { const a = e.drive ? cabe(0.45) : null; return this.empieza(p, id, { a, cara: p.heading }); }
    return this.empieza(p, id, { cara: id === 'brazos' || id === 'cintura' ? Math.atan2(-nz, -nx) + rand(-0.6, 0.6) : p.heading + (p.nino ? 0 : rand(-0.4, 0.4)) });
  }
  // asustado por una pelea: algunos, si no están encima, primero se cubren la cara de cara al lío y luego salen corriendo
  aterra(p, dt) {
    if (p.ge) return this.sigue(p, p.ge, dt);
    if (p.asus) return false;
    p.asus = true;
    if (p.nino || p.dog || p.story || this.n > this.max + 1 || Math.random() > 0.35 || !this.enVereda(p)) return false;
    const d = this.lejos(p); if (d < 3.5 || d > LEJOS) return false;
    return this.empieza(p, 'cubre', { cara: Math.atan2(this.pz - p.pos.z, this.px - p.pos.x), dura: rand(0.9, 1.3) }) && ((p.ge.susto = true), this.sigue(p, p.ge, dt));
  }
  sigue(p, g, dt) {
    if (g.a) { // primero se arrima
      const dx = g.a.x - p.pos.x, dz = g.a.z - p.pos.z, d = Math.hypot(dx, dz), v = 1.1; g.va += dt;
      if (d < 0.08) g.a = null;
      else if (g.va > 3) { if (d > 0.3 && g.id === 'taxi') { this.corta(p); p.gs = rand(3, 8); return false; } g.a = null; } // algo no lo dejó llegar
      else { const m = Math.min(d, v * dt); p.pos.x += (dx / d) * m; p.pos.z += (dz / d) * m; p.heading += angDiff(p.heading, Math.atan2(dz, dx)) * Math.min(1, dt * 7); stepWalk(p, v, dt); return true; }
    }
    this.voltea(p, g, dt);
    p.swing = 0; p.bob = 0;
    if (this.gesto(p, g, dt)) return true;
    this.corta(p); p.gs = rand(16, 45) * this.ritmo;
    return false;
  }
  voltea(p, g, dt) { const k = angDiff(p.heading, g.cara), m = (p.nino ? 1.5 : 4.5) * dt; p.heading += Math.abs(k) < m ? k : Math.sign(k) * m; g.falta = Math.abs(k); }
  // el gesto en sí: espera a estar de frente, lo hace, baja las manos, y recién ahí se acaba (false)
  gesto(p, g, dt) {
    if ((g.espera -= dt) > 0 || (g.falta > 0.5 && g.t > 0)) return true;
    if ((g.t -= dt) > 0) { p.h.gesto = g.id; if (g.id === 'taxi') p.h.gestoLado = g.lado || 0; return true; }
    p.h.gesto = null; p.h.gestoLado = 0; return !!(p.h.po && p.h.po.w > 0) && g.t > -2;
  }
  // un carro que pasa rápido junto a quien está parado en el filo: solo se aparta si de verdad le viene encima
  leViene(p, v) { const vs = v.absSpeed || 1, ox = p.pos.x - v.pos.x, oz = p.pos.z - v.pos.z; return Math.abs(oz * v.vel.x - ox * v.vel.z) / vs < v.t.W / 2 + 0.75; }

  // ---------- quien ya está parado: en la parada del bus, en el andén o en un parque (citylife.js) ----------
  // donde: 'parada' | 'anden' | 'parque' · calle: hacia dónde queda la calle. Devuelve true mientras hace un gesto
  espera(p, dt, donde, gente, calle = 0) {
    const h = p.h;
    if (p.ge) { this.voltea(p, p.ge, dt); p.swing = 0; p.bob = 0; if (this.gesto(p, p.ge, dt)) return true; this.corta(p); p.gs = rand(10, 28); return false; }
    if (h.act === 'talk' || !this.toca(p, dt, 5, 20)) return false;
    const q = this.alguien(p, gente), nino = h.look.kind === 'kid';
    const id = this.escoge(donde === 'parada' ? PARADA : donde === 'anden' ? ANDEN : PARQUE, (k) => (nino && !NINO.has(k) ? 0 : k === 'saluda' ? (q ? 1 : 0) : k === 'beso' ? (q && !q.tu && adulto(h) && q.h && adulto(q.h) ? 1 : 0) : 1));
    if (!id) return false;
    if (id === 'saluda' || id === 'beso') return this.saluda(p, id, q, gente);
    return this.empieza(p, id, { cara: id === 'taxi' ? calle - 0.6 : p.heading });
  }
}
