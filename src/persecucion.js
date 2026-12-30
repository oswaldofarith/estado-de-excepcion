// Cómo te persiguen las patrullas (police.js): por calles que de verdad llegan hasta donde estás. Desde tu calle se calcula
// hacia atrás, por las calles cargadas, cuánto falta desde cada una (una sola cuenta para todas las patrullas, repartida en
// varios cuadros); cada patrulla sigue la que menos demora, frena antes de las esquinas, rodea los carros y, si algo no la
// deja pasar, retrocede y toma otra calle. De cerca, y solo si no hay una pared en medio, va directo hacia ti.
import { edgesNear, distToEdge } from './graph.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const giroA = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const VEL = { motorway: 26, trunk: 24, primary: 20, secondary: 18, tertiary: 16, motorway_link: 18, trunk_link: 17, primary_link: 15, secondary_link: 14, tertiary_link: 13, service: 7, living_street: 9 }; // m/s; las demás, 13
const CERCA = 30; // segundos: lo que alcanza a cubrir una patrulla que recién sale
const VUELTA = 6; // lo que cuesta dar la vuelta en U, en segundos
const anda = (e) => e.drive && !e.steps;
const otro = (e, n) => (e.a === n ? e.b : e.a);
const demora = (e) => (e.dem ??= e.len / (VEL[e.t] || 13));

// ¿los segmentos ab y cd se cortan?
function corta(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, k = rx * sz - rz * sx;
  if (Math.abs(k) < 1e-9) return false;
  const t = ((cx - ax) * sz - (cz - az) * sx) / k, u = ((cx - ax) * rz - (cz - az) * rx) / k;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
const conCasas = (w) => w.waterSegs instanceof Map && w.chunks instanceof Map; // (algunas pruebas usan un mundo vacío)
// ¿hay una pared, una reja o la orilla entre los dos puntos? (null: esa cuadra todavía no está armada)
export function pared(world, ax, az, bx, bz) {
  const C = world.C, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5)); let celda = NaN, falta = false;
  for (let k = 0; k <= n; k++) {
    const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n, q = Math.floor(x / 8) * 100003 + Math.floor(z / 8);
    if (q === celda) continue;
    celda = q;
    const toca = (m) => { const l = m && m.get(q); if (l) for (let i = 0; i < l.length; i += 4) if (corta(ax, az, bx, bz, l[i], l[i + 1], l[i + 2], l[i + 3])) return true; return false; };
    if (toca(world.waterSegs) || toca(world.carSegs) || (world.casaSegs && toca(world.casaSegs))) return true;
    const ci = Math.floor(x / C), cj = Math.floor(z / C);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = world.chunks.get(`${ci + i}_${cj + j}`);
      if (c && c.segs) { if (toca(c.segs)) return true; } else if (c && !i && !j) falta = true;
    }
  }
  return falta ? null : false;
}

export class Persecucion {
  constructor(police) {
    this.pol = police; this.world = police.world;
    this.k = 0; this.id = 0; this.vale = 0; // la cuenta que sirve ahora, y el lado de cada calle donde está anotada
    this.fines = new Map(); this.va = null; this.edad = 1e9; this.x = this.z = 1e9; this.t = 0; this.prisa = false;
    this.hg = []; this.he = []; this.hd = []; // el montículo: segundos, calle y sentido
  }

  // ---------- la cuenta: desde tu calle hacia atrás ----------
  // cada calle guarda, por sentido (0: de a hacia b), los segundos que faltan hasta ti entrando por su principio
  falta(e, d) { const p = e.pf; return p && p[this.k * 4 + 2 + d] === this.vale ? p[this.k * 4 + d] : Infinity; }
  // un muro que atraviesa la calle: por ahí no pasa un carro
  tapada(e) {
    if (e.tapa !== undefined) return e.tapa;
    const el = this.world.elev;
    if (el && el.viasDe && el.viasDe(e).size) return (e.tapa = false); // por el puente o el túnel no estorban las paredes de abajo
    this.gasto += e.len / 25;
    const p = conCasas(this.world) ? pared(this.world, e.a.x, e.a.z, e.b.x, e.b.z) : false;
    if (p !== null) e.tapa = p;
    return !!p;
  }
  aNivel(e, f, n) {
    const el = this.world.elev;
    if (!el || !el.empalman) return true;
    if (!(n.via ??= el.near(n.x, n.z) ? 1 : 2) || n.via === 2) return true;
    return el.empalman(e, f, n);
  }
  // doblar cuesta: de e a f por el nudo n
  dobla(e, f, n) {
    const p = otro(e, n), q = otro(f, n), c = ((n.x - p.x) * (q.x - n.x) + (n.z - p.z) * (q.z - n.z)) / (e.len * f.len || 1);
    return c > 0.94 ? 0 : c > 0.5 ? 0.6 : c > -0.4 ? 1.5 : 4;
  }
  cuesta(e, d) {
    const c = demora(e);
    return (e.oneway && d ? c * 1.8 + 1 : c) + (e.malo > this.t ? 25 : 0);
  }
  mete(g, e, d) {
    const p = e.pf || (e.pf = new Float64Array(8)), k = this.va.k * 4;
    if (p[k + 2 + d] === this.va.id && p[k + d] <= g) return;
    p[k + 2 + d] = this.va.id; p[k + d] = g;
    const { hg, he, hd } = this; let i = hg.length;
    while (i > 0) { const q = (i - 1) >> 1; if (hg[q] <= g) break; hg[i] = hg[q]; he[i] = he[q]; hd[i] = hd[q]; i = q; }
    hg[i] = g; he[i] = e; hd[i] = d;
  }
  saca() {
    const { hg, he, hd } = this, g = hg[0], e = he[0], d = hd[0], G = hg.pop(), E = he.pop(), D = hd.pop(), n = hg.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hg[c + 1] < hg[c]) c++; if (hg[c] >= G) break; hg[i] = hg[c]; he[i] = he[c]; hd[i] = hd[c]; i = c; }
      hg[i] = G; he[i] = E; hd[i] = D;
    }
    this.sale = e; this.sentido = d;
    return g;
  }
  // las calles donde estás (o donde te vieron): la tuya y las que quedan al lado sin una pared en medio
  empieza(x, z, via) {
    this.hg.length = this.he.length = this.hd.length = 0;
    this.va = { id: ++this.id, k: 1 - this.k, fines: new Map(), x, z, tope: Infinity };
    const el = this.world.elev;
    for (const r of [30, 70, 140]) {
      for (const e of edgesNear(x, z, r)) {
        if (!anda(e)) continue;
        const q = distToEdge(e, x, z);
        if (q.d > r || this.tapada(e)) continue;
        let g = Math.max(0, q.d - e.w / 2) * 0.35 + (e.t === 'service' ? 1 : 0);
        if (el && el.viasDe) { const V = el.viasDe(e); if (via ? !V.has(via) : V.size && Math.min(...el.alturas(e, e.a)) > 1.5 && Math.min(...el.alturas(e, e.b)) > 1.5) g += 25; }
        if (q.d > e.w / 2 + 1 && conCasas(this.world) && pared(this.world, q.px, q.pz, x, z)) g += 8;
        this.va.fines.set(e, { t: q.t, g });
        const c = demora(e); this.mete(g + c * q.t, e, 0); this.mete(g + c * (1 - q.t) + (e.oneway ? c * 0.8 * (1 - q.t) : 0), e, 1);
      }
      if (this.va.fines.size) break;
    }
  }
  // sigue la cuenta un poco más; termina cuando ya se sabe desde dónde está cada patrulla
  avanza(n) {
    const V = this.va, k = V.k * 4; this.gasto = 0;
    while (this.gasto < n) {
      if (!this.hg.length && !V.resto && !this.todas(V)) this.apartadas(V);
      if (!this.hg.length || this.hg[0] > V.tope) { this.k = V.k; this.vale = V.id; this.fines = V.fines; this.x = V.x; this.z = V.z; this.va = null; this.edad = 0; this.prisa = false; this.vez = (this.vez || 0) + 1; return; }
      const g = this.saca(), e = this.sale, d = this.sentido; this.gasto++;
      if (g > e.pf[k + d]) continue;
      if (V.tope === Infinity && (V.pasos = (V.pasos || 0) + 1) % 48 === 0 && this.todas(V)) V.tope = Math.max(g + 8, CERCA);
      const u = d ? e.b : e.a; // el nudo por donde se entra
      for (const f of u.edges) {
        if (f === e || !anda(f) || this.tapada(f) || !this.aNivel(f, e, u)) continue;
        const df = f.b === u ? 0 : 1;
        this.mete(g + this.cuesta(f, df) + this.dobla(f, e, u), f, df);
      }
      this.mete(g + this.cuesta(e, 1 - d) + VUELTA, e, 1 - d);
    }
  }
  // a donde está esa patrulla no llega ninguna calle desde la tuya: que se acerque por las suyas hasta donde se pueda
  apartadas(V) {
    V.resto = true;
    for (const e of edgesNear(V.x, V.z, 260)) {
      if (!anda(e) || this.tapada(e) || (e.pf && (e.pf[V.k * 4 + 2] === V.id || e.pf[V.k * 4 + 3] === V.id))) continue;
      const q = distToEdge(e, V.x, V.z), g = 40 + q.d * 0.5, c = demora(e);
      V.fines.set(e, { t: q.t, g, aparte: true }); this.mete(g + c * q.t, e, 0); this.mete(g + c * (1 - q.t), e, 1);
    }
  }
  // ¿se llega rápido desde esta calle? (para que las patrullas nuevas no salgan del otro lado de un cerramiento)
  cerca(e) { return !this.vale || Math.min(this.falta(e, 0), this.falta(e, 1)) < CERCA; }
  todas(V) {
    for (const c of this.pol.cars) {
      if (c.driver !== 'police' || c.mode !== 'chase') continue;
      if (c.nav && !c.nav.edge) this.ancla(c);
      const e = c.nav && c.nav.edge, p = e && e.pf;
      if (e && !(p && p[V.k * 4 + 2] === V.id && p[V.k * 4 + 3] === V.id)) return false;
    }
    return true;
  }
  // una vez por cuadro mientras hay persecución
  update(dt, player) {
    const P = this.pol; this.t += dt; this.edad += dt;
    const x = P.seen ? player.pos.x : P.lastSeen.x, z = P.seen ? player.pos.z : P.lastSeen.z;
    if (!this.va && (this.prisa || this.edad > 4 || (this.edad > 0.6 && Math.hypot(x - this.x, z - this.z) > 18))) this.empieza(x, z, P.seen && player.vehicle ? player.vehicle.el : null);
    // la primera vez, más de una sola vez, para que nadie arranque sin saber por dónde
    if (this.va) this.avanza((P.lowSpec ? 160 : 400) * (this.edad > 6 ? 4 : 1));
  }

  // ---------- el camino de cada patrulla ----------
  // la calle por donde va: la más cercana que quede a su altura y sin una pared en medio
  ancla(c) {
    const n = c.nav, x = c.pos.x, z = c.pos.z, el = this.world.elev; let best = null, bs = Infinity;
    for (const r of [25, 60]) {
      for (const e of edgesNear(x, z, r)) {
        if (!anda(e)) continue;
        const q = distToEdge(e, x, z), cs = ((e.b.x - e.a.x) * Math.cos(c.heading) + (e.b.z - e.a.z) * Math.sin(c.heading)) / (e.len || 1);
        let s = q.d - e.w * 0.3 + (1 - Math.abs(cs)) * 5 + (e.malo > this.t ? 15 : 0);
        if (s >= bs) continue;
        if (this.tapada(e)) s += 30;
        if (el && el.viasDe && (c.el ? !el.viasDe(e).has(c.el) : el.viasDe(e).size && Math.min(...el.alturas(e, e.a), ...el.alturas(e, e.b)) > 1.5)) s += 30;
        if (s < bs && q.d > 3 && conCasas(this.world) && pared(this.world, x, z, q.px, q.pz)) s += 18;
        if (s < bs) { bs = s; best = [e, cs >= 0]; }
      }
      if (best) break;
    }
    if (!best) { n.edge = n.from = n.to = null; n.cam = null; return false; }
    const [e, ab] = best; n.edge = e; n.from = ab ? e.a : e.b; n.to = ab ? e.b : e.a; n.cam = null;
    return true;
  }
  // al llegar al nudo «to» por e: la calle que menos demora hasta ti (cada patrulla con su propio gusto entre las parecidas)
  elige(c, e, to, tx, tz) {
    const n = c.nav; let best = null, bs = Infinity; n.gusto ??= Math.random() * 1000;
    const busca = n.busca, din = Math.atan2(to.z - otro(e, to).z, to.x - otro(e, to).x);
    for (const f of to.edges) {
      if (f === e || !anda(f) || this.tapada(f) || !this.aNivel(e, f, to)) continue;
      const o = otro(f, to), d = f.a === to ? 0 : 1; let s;
      if (busca) { // ya llegó a donde te vio por última vez: da vueltas por ahí
        const a = Math.abs(giroA(din, Math.atan2(o.z - to.z, o.x - to.x))), h = Math.hypot(o.x - tx, o.z - tz);
        s = (a < 0.5 ? 0 : a < 1.9 ? 1 : 5) + Math.random() * 3 + (f.t === 'service' ? 3 : 0) + (f.malo > this.t ? 8 : 0) + Math.max(0, h - 110) * 0.08;
      } else {
        s = this.falta(f, d);
        if (s === Infinity) s = 1e4 + Math.hypot(o.x - tx, o.z - tz) + (f.t === 'service' ? 40 : 0) + (f.malo > this.t ? 300 : 0); // la cuenta no llega hasta aquí: hacia ti
        else { const h = Math.sin(o.x * 12.9898 + o.z * 78.233 + n.gusto) * 43758.5453; s += this.dobla(e, f, to) + (h - Math.floor(h)) * 1.4; }
      }
      if (s < bs) { bs = s; best = f; }
    }
    const d = e.a === to ? 0 : 1, u = busca ? (best ? Infinity : 0) : this.falta(e, d) + VUELTA; // o la vuelta en U
    if (!best || u < bs) return { e, from: to, to: otro(e, to), g: u };
    return { e: best, from: to, to: otro(best, to), g: bs };
  }
  // arma el camino por delante: tramos de calle hasta unos 80 m, o hasta el punto donde estás
  traza(c, tx, tz) {
    const n = c.nav; let cam = n.cam;
    if (!cam || cam[0].e !== n.edge || cam[0].to !== n.to) cam = [{ e: n.edge, from: n.from, to: n.to }];
    if (!n.busca) cam.length = 1; // (la ronda de búsqueda sigue la que ya había sorteado)
    let T = cam[0]; const e = T.e, q = distToEdge(e, c.pos.x, c.pos.z), t = T.from === e.a ? q.t : 1 - q.t, dem = demora(e);
    let resta = 1 - t; n.fin = null;
    if (!n.busca) {
      // ¿sigue, se queda en esta calle o se devuelve?
      const sig = this.elige(c, e, T.to, tx, tz), atr = this.elige(c, e, T.from, tx, tz), fi = this.fines.get(e);
      const k0 = e.oneway && T.from === e.b ? 1.8 : 1, k1 = e.oneway && T.from === e.a ? 1.8 : 1, frena = 2.5 + c.absSpeed * 0.12;
      let gs = (1 - t) * dem * k0 + sig.g, ga = t * dem * k1 + atr.g + frena, aqui = false, alla = false;
      if (e.malo > this.t) gs += 25; // por delante no pudo pasar
      if (fi) {
        const f = T.from === e.a ? fi.t : 1 - fi.t;
        if (f >= t - 2 / e.len) { const g = fi.g + (f - t) * dem; if (g <= gs) { gs = g; aqui = true; } } else { const g = fi.g + (t - f) * dem + frena; if (g <= ga) { ga = g; alla = true; } }
      }
      if (ga < gs - 1 && !(n.giro > this.t)) { cam[0] = T = { e, from: T.to, to: T.from }; n.giro = this.t + 3; aqui = alla; resta = t; n.edge = e; n.from = T.from; n.to = T.to; }
      if (aqui) n.fin = fi;
    }
    let l = resta * e.len;
    for (let i = 1; i < cam.length; i++) l += cam[i].e.len;
    while (!n.fin && l < 80 && cam.length < 40) {
      T = cam[cam.length - 1];
      const s = this.elige(c, T.e, T.to, tx, tz); if (!s) break;
      cam.push(s); l += s.e.len;
      const fi = !n.busca && this.fines.get(s.e);
      if (fi) { const d = s.from === s.e.a ? 0 : 1, f = d ? 1 - fi.t : fi.t; if (fi.g + f * demora(s.e) <= this.falta(s.e, d) + 0.05) n.fin = fi; }
    }
    n.cam = cam; n.vez = this.vez;
  }
  // ¿se va derecho de aquí a allá sin toparse con nada?, con el ancho de la patrulla
  libre(c, x, z) {
    const w = this.world; if (!conCasas(w)) return true;
    const dx = x - c.pos.x, dz = z - c.pos.z, l = Math.hypot(dx, dz) || 1, m = c.t.W / 2 + 0.15, nx = (-dz / l) * m, nz = (dx / l) * m, k = Math.max(0, l - 2.5) / l; // (hasta un poco antes: contra una pared también te alcanza)
    if (c.lift > 1.2 || c.lift < -1.2) return true;
    for (const s of [0, 1, -1]) if (pared(w, c.pos.x + nx * s, c.pos.z + nz * s, c.pos.x + nx * s + dx * k, c.pos.z + nz * s + dz * k)) return false;
    return true;
  }

  // ---------- al volante ----------
  maneja(c, dt, player) {
    const P = this.pol, n = c.nav, px = player.pos.x, pz = player.pos.z, pv = player.vehicle, seen = P.seen;
    const tx = seen ? px : P.lastSeen.x, tz = seen ? pz : P.lastSeen.z, dP = Math.hypot(px - c.pos.x, pz - c.pos.z), sp = c.speed;
    const max = Math.min(c.t.max - 1, P.level >= 3 ? 33 : 28);
    n.rel = (n.rel || 0) - dt;
    // de cerca y sin nada en medio: directo al jugador, un poco adelante de hacia donde va
    if (seen && dP < 45 && Math.abs((c.lift || 0) - ((pv && pv.lift) || 0)) < 2) {
      n.mira = (n.mira || 0) - dt;
      if (n.mira <= 0) { n.mira = 0.15; n.recto = this.libre(c, px, pz); }
    } else { n.recto = false; n.mira = 0; }
    if (seen) n.busca = n.seva > this.t;
    let want, target = max, para = false, off = 0;
    if (n.recto) {
      want = Math.atan2(pz + (pv ? pv.vel.z * 0.5 : 0) - c.pos.z, px + (pv ? pv.vel.x * 0.5 : 0) - c.pos.x);
      n.cam = null; n.suelto = true;
      // te alcanzó: se cuadra al lado y para
      if (dP < 16 && (!pv || pv.absSpeed < 3)) target = dP < 9 ? 0 : 3;
    } else {
      // el nudo pudo desaparecer al descargarse su cuadra, o venía por fuera de la calle
      if (!n.edge || !n.to || !n.from || !n.to.edges.includes(n.edge) || n.suelto) { n.suelto = false; if (!this.ancla(c)) n.edge = null; }
      if (n.edge) {
        if (this.vale && this.edad > 0.5 && this.falta(n.edge, 0) === Infinity && this.falta(n.edge, 1) === Infinity) this.prisa = true;
        if (!n.cam || n.vez !== this.vez || n.rel <= 0) { n.rel = 0.5; this.traza(c, tx, tz); }
        const w = this.sigue(c, dt, n.busca ? 15 : max, tx, tz);
        want = w.a; target = w.v; para = w.para; off = w.off;
        // esperó un rato en lo más cerca que se puede y por ahí no hay cómo llegar: se va, y viene otra por una calle que sí llegue
        if (para && seen && n.fin && n.fin.aparte && dP > 45) { if ((n.espera = (n.espera || 0) + dt) > 6) { n.espera = 0; n.seva = this.t + 20; n.cam = null; } } else if (!para) n.espera = 0;
      } else want = Math.atan2(tz - c.pos.z, tx - c.pos.x);
    }
    const diff = giroA(c.heading, want), ad = Math.abs(diff);
    // despacio se da la vuelta en lo que mide una calle
    if (ad > 0.45) target = Math.min(target, ad > 1.5 ? 5 : ad > 0.8 ? 8 : 13);
    let steer = clamp(diff * 2.6, -1, 1), throttle = sp < target - 0.5 ? 1 : sp > target + (ad > 0.8 ? 0.8 : 2) ? -0.7 : 0.05, brake = false;
    if (target === 0) { throttle = 0; brake = true; }
    // atascada contra algo: retrocede girando al revés; si vuelve a pasar en el mismo sitio, esa calle no sirve por un rato
    if (n.back > 0) {
      n.back -= dt; throttle = -1; steer = (n.rev || 1) * -Math.sign(diff || 1); brake = false;
      n.topa = sp > -0.4 && n.back < 0.8 ? (n.topa || 0) + dt : 0; if (n.topa > 0.35) { n.back = 0; n.rev = -(n.rev || 1); } // tampoco puede por atrás
    } else if (target > 2 && c.absSpeed < 1) {
      n.stuck += dt;
      if (n.stuck > 1.1) this.trabada(c);
    } else { n.stuck = 0; if (c.absSpeed > 6) { n.rev = 1; if (Math.hypot(c.pos.x - (n.tx || 0), c.pos.z - (n.tz || 0)) > 15) n.stucks = 0; } }
    // da vueltas en el mismo sitio sin llegar: también cuenta como trabada
    if (Math.hypot(c.pos.x - (n.ax ?? 1e9), c.pos.z - (n.az ?? 1e9)) > 12 || para || (n.recto && dP < 20)) { n.ax = c.pos.x; n.az = c.pos.z; n.a = 0; } else if ((n.a += dt) > 6) { n.a = 0; this.trabada(c, true); }
    // casi de espaldas y despacio: da la vuelta en reversa
    if (ad > 2.1 && sp < 4 && !(n.back > 0)) { throttle = -0.8; steer = -Math.sign(diff); brake = false; }
    c.drive(dt, throttle, steer, brake);
  }
  trabada(c, vueltas = false) {
    const n = c.nav, mismo = Math.hypot(c.pos.x - (n.tx ?? 1e9), c.pos.z - (n.tz ?? 1e9)) < 15;
    n.stucks = mismo ? (n.stucks || 0) + 1 : 1; if (!mismo) { n.tx = c.pos.x; n.tz = c.pos.z; }
    n.stuck = 0; n.topa = 0; n.back = vueltas ? 0.8 : 1 + Math.min(1, n.stucks * 0.25); n.lado = -(n.lado || 1); n.hasta = this.t + 3;
    if (n.stucks >= 2 || vueltas) {
      const m = n.cam && n.cam.length > 1 && n.edge && distToEdge(n.edge, c.pos.x, c.pos.z).d < 6 && Math.hypot(n.to.x - c.pos.x, n.to.z - c.pos.z) < 9 ? n.cam[1].e : n.edge;
      if (m) { m.malo = this.t + 45; this.prisa = true; n.giro = 0; n.rel = 0; }
    }
  }
  // sigue su camino: hacia dónde apuntar y a qué velocidad
  sigue(c, dt, max, tx, tz) {
    const n = c.nav, x = c.pos.x, z = c.pos.z, cam = n.cam; let T = cam[0], q = distToEdge(T.e, x, z);
    const largo = (T, q) => (T.from === T.e.a ? q.t : 1 - q.t) * T.e.len;
    // pasó al tramo que sigue
    for (let g = 0; g < 6 && cam.length > 1; g++) {
      const r = distToEdge(cam[1].e, x, z), l = T.e.len - largo(T, q);
      if (!(cam[1].e === T.e ? l < 7 : l < 0.8 || (l < 9 && r.d < q.d - 0.1))) break;
      cam.shift(); T = cam[0]; q = r; n.edge = T.e; n.from = T.from; n.to = T.to;
    }
    if (cam.length < 2 && !n.fin) { this.traza(c, tx, tz); T = n.cam[0]; q = distToEdge(T.e, x, z); }
    if (q.d > T.e.w / 2 + 9) n.suelto = true; // se salió de la calle: se engancha a la más cercana
    const S = n.cam, s0 = largo(T, q), sp = Math.max(0, c.speed);
    // el punto de adelante al que apunta, y la velocidad con que llega a cada esquina
    const L = 4.5 + sp * 0.42; let v = max, d = -s0, ax = 0, az = 0, dir = 0, ok = false, fin = Infinity, ux = 0, uz = 0;
    if (n.fin) { const U = S[S.length - 1], f = U.from === U.e.a ? n.fin.t : 1 - n.fin.t; fin = -s0 + f * U.e.len; for (let i = 0; i < S.length - 1; i++) fin += S[i].e.len; }
    for (let i = 0; i < S.length; i++) {
      const A = S[i], l = A.e.len || 1, dx = (A.to.x - A.from.x) / l, dz = (A.to.z - A.from.z) / l;
      if (i === 0) { ux = dx; uz = dz; }
      if (!ok && (d + l >= Math.min(L, fin) || i === S.length - 1)) { const r = Math.min(L, Math.max(0.5, fin)) - d; ax = A.from.x + dx * r; az = A.from.z + dz * r; dir = i; ok = true; }
      d += l;
      if (d > 60) break;
      if (i < S.length - 1) { // cuánto dobla desde aquí hasta unos metros después de la esquina
        let j = i + 1, r = S[j].e.len; while (r < 9 && j < S.length - 1) { j++; r += S[j].e.len; }
        const B = S[j], g = Math.abs(giroA(Math.atan2(dz, dx), Math.atan2(B.to.z - B.from.z, B.to.x - B.from.x)));
        const w = Math.min(A.e.w, S[i + 1].e.w), vc = g < 0.12 ? max : g < 0.3 ? 24 : g < 0.6 ? 16 : g < 1 ? 12 : g < 1.9 ? (w > 9 ? 10.5 : 8.5) : 6;
        v = Math.min(v, Math.sqrt(vc * vc + 2 * 11 * Math.max(0, d - 3)));
      }
    }
    let para = false;
    if (fin < 1e6) {
      v = Math.min(v, Math.sqrt(2 * 9 * Math.max(0, fin - 3)));
      if (fin < 4.5) { v = 0; para = true; }
    }
    // hasta donde te vio por última vez y ya no estás: busca por los alrededores
    if (!this.pol.seen && !n.busca && (para || Math.hypot(tx - x, tz - z) < 18)) { n.busca = true; n.cam = [T]; n.fin = null; n.rel = 0; para = false; v = 8; }
    // por qué parte de la calzada: a la derecha, y se abre para pasar a los que van delante
    const A = S[dir] || T, nx = -(A.to.z - A.from.z) / (A.e.len || 1), nz = (A.to.x - A.from.x) / (A.e.len || 1), hw = Math.max(0, A.e.w / 2 - c.t.W / 2 - 0.3);
    n.ve = (n.ve || 0) - dt;
    if (n.ve <= 0) { n.ve = 0.12; this.carril(c, T, hw, A.e.oneway, ux, uz, q); }
    n.off = clamp((n.off || 0) + clamp((n.quiere || 0) - (n.off || 0), -5 * dt, 5 * dt), -hw - 1.6, hw + 1.6);
    if (n.sigue < v) v = Math.max(3, n.sigue);
    return { a: Math.atan2(az + nz * n.off - z, ax + nx * n.off - x), v, para, off: n.off };
  }
  carril(c, T, hw, una, ux, uz, q) {
    const n = c.nav, base = una ? 0 : Math.min(hw, T.e.w * 0.2), yo = (c.pos.x - q.px) * -uz + (c.pos.z - q.pz) * ux, alc = 9 + Math.max(0, c.speed) * 1.1, cerca = [];
    for (const o of this.pol.traffic.vehicles) {
      if (o === c || o.driver === 'player') continue;
      const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z, a = dx * ux + dz * uz;
      if (a < 1 || a - o.t.L / 2 > alc || Math.abs((o.y || 0) - (c.y || 0)) > 2.5) continue;
      const lat = (o.pos.x - q.px) * -uz + (o.pos.z - q.pz) * ux; if (Math.abs(lat) > hw + 5) continue;
      const cs = Math.abs(Math.cos(o.heading) * ux + Math.sin(o.heading) * uz), va = o.vel.x * ux + o.vel.z * uz;
      if (va > c.speed + 2) continue; // se aleja solo
      cerca.push([a - (o.t.L / 2) * cs, lat, (o.t.W / 2) * cs + (o.t.L / 2) * (1 - cs) + c.t.W / 2 + 0.35, va]);
    }
    let best = base, bs = Infinity, freno = Infinity; const lado = n.hasta > this.t ? n.lado : 0;
    const ops = cerca.length || lado ? [base, 0, -base, hw, -hw, hw + 1.5, -hw - 1.5] : [base];
    for (const o of ops) {
      let s = Math.abs(o - base) * 0.5 + Math.abs(o - (n.quiere ?? yo)) * 0.35 + (Math.abs(o) > hw + 0.1 ? 4 : 0) - lado * o * 0.8, f = Infinity;
      for (const [a, lat, m, va] of cerca) if (Math.abs(lat - o) < m) { s += 8 + (1 - Math.min(1, a / alc)) * 10; f = Math.min(f, Math.max(0, va) + Math.max(0, a - 4) * 1.1); }
      if (s < bs) { bs = s; best = o; freno = f; }
    }
    n.quiere = best; n.sigue = freno;
  }
}
