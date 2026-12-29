// Vida de la ciudad alrededor del jugador, aparte del tráfico de las calles (traffic.js):
// buses de la Metrovía que recorren sus troncales reales (metroroutes.json, sacado de
// OpenStreetMap por pipeline/build-metro-routes.mjs) y paran en sus estaciones, gente esperando en los andenes
// que sube y baja de los buses, y gente que pasea, conversa o se sienta en parques y plazas.
// Todo aparece lejos de la cámara y se va cuando el jugador se aleja; las personas se dibujan
// con la multitud de instancias de crowd.js.
import { Vehicle, CAR_TYPES } from './actors.js';
import './metrobus.js'; // registra el tipo de vehículo «metro»
import { busBajando } from './busurbano.js'; // y el dibujo de los rígidos
import { DECK_H, deckH, andenDoors } from './metrovia.js';
import { heightAt } from './terrain.js';
import { edgesNear, distToEdge } from './graph.js';
import { randomLook, stepWalk } from './crowd.js';
import { BUS_STOPS } from './stops.js';
import { fiestaUpdate } from './discoteca.js';

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const rand = (a, b) => a + Math.random() * (b - a);
const PARK_Y = { park: 0.035, plaza: 0.05 };
const RAMP = 7; // largo de la rampa del andén (como en metrovia.js)
const DOCK = 2.6 / 2 + 0.2; // del borde del andén al centro del bus
const STOP_AT = 3.6; // el centro del cuerpo delantero se detiene un poco pasado el centro del andén
// El articulado para donde más puertas suyas quedan frente a las de vidrio del andén, lo más al centro que se pueda.
// Devuelve dónde se detiene (a lo largo, en su sentido) y qué puertas usa la gente. En las paradas abiertas, todas.
function acomoda(v, s, dir) {
  const P = v.t.puertas;
  if (!P) return { stop: STOP_AT, u: null };
  const k = dir > 0 ? 'par1' : 'par2';
  if (s[k]) return s[k];
  if (s.k === 'p' || s.k === 't') return (s[k] = { stop: 3.3, u: P.map((x) => 3.3 + x).filter((u) => Math.abs(u) < s.l / 2 - 0.3) });
  const A = andenDoors(s.l).map((u) => u * dir), da = (u) => A.some((q) => Math.abs(q - u) < 0.95);
  let best = null, bs = -1;
  for (let a = Math.max(-s.l / 2 + 6, -7); a <= Math.min(s.l / 2 - 2.5, 7); a += 0.05) {
    const u = P.map((x) => a + x).filter(da), q = u.length * 10 - Math.abs(a - 2.5) * 0.2 - u.reduce((m, x) => m + Math.min(...A.map((y) => (y - x) ** 2)), 0) * 4;
    if (q > bs) { bs = q; best = { stop: a, u }; }
  }
  return (s[k] = best || { stop: 3.3, u: [3.3] });
}
// qué parte de la flota de cada troncal ya son buses nuevos (la Troncal 1 cambió casi todos sus
// articulados en 2026; en las demás siguen mandando los articulados azules)
const NEW_SHARE = { T1: 0.8, T2: 0.25, T3: 0.25, T4: 1, EX: 0.4, S8: 1 };
// frecuencia: en hora normal pasa un bus de cada troncal y sentido cada 4 minutos. Cada recorrido
// lleva un horario (buses separados HEADWAY s a la velocidad comercial, con paradas incluidas) y
// solo aparece un bus donde el horario dice que debe ir uno.
const HEADWAY = 240;
const V_SCHED = 6.5; // m/s, unos 23 km/h contando las paradas

// ---------- recorridos de las troncales ----------
function prepRoute(r) {
  const p = r.p, n = p.length / 2, s = new Float32Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
  const R = { ref: r.ref, name: r.name, p, n, s, len: s[n - 1], st: new Set(r.st || []), samples: [] };
  for (let d = 30; d < R.len - 80; d += 25) { const q = routeAt(R, d); R.samples.push(d, q.x, q.z); }
  const b = bbox(p);
  R.x0 = b.x0; R.z0 = b.z0; R.x1 = b.x1; R.z1 = b.z1;
  // fase del horario fija por recorrido (la misma en cada partida)
  let h = 0;
  for (const c of r.ref + r.name + n) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  R.phase = (h % 1000) / 1000;
  return R;
}
// punto y dirección a d metros del inicio del recorrido
function routeAt(R, d) {
  const { p, s, n } = R;
  d = Math.max(0, Math.min(R.len - 0.01, d));
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= d) lo = m; else hi = m; }
  const sl = s[hi] - s[lo] || 1, t = (d - s[lo]) / sl;
  const x0 = p[2 * lo], z0 = p[2 * lo + 1], x1 = p[2 * hi], z1 = p[2 * hi + 1];
  return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, dx: (x1 - x0) / sl, dz: (z1 - z0) / sl, i: lo };
}
// el punto del recorrido más cercano a (x, z), buscando cerca del tramo anterior
function project(R, x, z, i0) {
  const { p, s, n } = R;
  let best = Infinity, bs = 0, bi = i0;
  for (let i = Math.max(0, i0 - 3); i < Math.min(n - 1, i0 + 14); i++) {
    const ax = p[2 * i], az = p[2 * i + 1], ex = p[2 * i + 2] - ax, ez = p[2 * i + 3] - az;
    const l2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
    const d = Math.hypot(ax + ex * t - x, az + ez * t - z);
    if (d < best) { best = d; bi = i; bs = s[i] + t * (s[i + 1] - s[i]); }
  }
  return { s: bs, i: bi, d: best };
}

// ---------- polígonos (arreglos planos x, z) ----------
function bbox(p) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  let A = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) A += (p[j] - p[i]) * (p[j + 1] + p[i + 1]);
  return { x0, z0, x1, z1, area: Math.abs(A) / 2 };
}
function inside(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi) c = !c;
  }
  return c;
}

export class CityLife {
  constructor(traffic, opts) {
    this.traffic = traffic;
    this.world = traffic.world;
    this.crowd = traffic.crowd;
    this.stations = (opts.metro || []).map((s, i) => ({ ...s, i, ux: Math.cos(s.a), uz: Math.sin(s.a), y: null, waiting: [], active: false, target: 0, next: 0 }));
    this.routes = (opts.metroRoutes || []).filter((r) => r.p && r.p.length >= 4).map(prepRoute);
    this.maxBuses = opts.metroBuses ?? (this.routes.length ? 6 : 3);
    this.headway = opts.metroHeadway ?? HEADWAY;
    this.maxNow = this.maxBuses;
    this.maxPark = opts.park ?? 20;
    this.buses = [];
    this.busId = 0;
    this.park = []; // gente en parques y plazas
    this.walkers = []; // gente que entra o sale de un andén (rampa) o sube a un bus
    this.stopsOn = []; // paradas de bus de las avenidas con gente esperando
    this.stopTimer = 0;
    this.areaInfo = new WeakMap();
    this.filled = new Map(); // área → hora en que se pobló (para no repoblarla al instante)
    this.areas = [];
    this.timer = 0;
    this.areaTimer = 0;
    this.clock = 0;
  }

  // ======================= Metrovía =======================
  doors(s) { return [s.d & 1 ? 1 : 0, s.d & 2 ? -1 : 0].filter(Boolean); }
  platformY(s) { if (s.y == null) s.y = heightAt(s.x, s.z) + deckH(s) + 0.04; return s.y; }
  low(s) { return s.k === 'p' || s.k === 't'; }
  // punto del andén en coordenadas (u a lo largo, v a lo ancho)
  P(s, u, v) { return { x: s.x + u * s.ux - v * s.uz, z: s.z + u * s.uz + v * s.ux }; }

  // aparece un bus de la Metrovía en la avenida, antes de una estación cercana (fuera de la vista)
  spawnBus(px, pz, force = false) {
    const cands = this.stations.filter((s) => { const d = Math.hypot(s.x - px, s.z - pz); return d > (force ? 0 : 40) && d < 330; });
    if (!cands.length) return null;
    const s = cands[Math.floor(Math.random() * cands.length)];
    const sides = this.doors(s);
    const sd = sides[Math.floor(Math.random() * sides.length)];
    // muchas avenidas de la Metrovía son de un solo sentido: probar los dos sentidos y varias distancias
    const first = Math.random() < 0.5 ? 1 : -1;
    let best = null;
    for (let k = 0; k < (force ? 8 : 4) && !best; k++) {
      const dir = k % 2 ? -first : first;
      const back = force ? rand(40, 75) : rand(60, 150);
      const gx = s.x - s.ux * dir * back + -s.uz * sd * (s.w / 2 + DOCK), gz = s.z - s.uz * dir * back + s.ux * sd * (s.w / 2 + DOCK);
      if (!force && Math.hypot(gx - px, gz - pz) < 95) continue;
      // la calle más parecida: cerca del punto y con la misma dirección que el andén (una vía de servicio solo si no hay otra)
      let bd = 16, bs = 16, srv = null;
      for (const e of edgesNear(gx, gz, 16)) {
        if (!e.drive || e.steps) continue;
        const ex = (e.b.x - e.a.x) / (e.len || 1), ez = (e.b.z - e.a.z) / (e.len || 1);
        const c = ex * s.ux * dir + ez * s.uz * dir;
        if (Math.abs(c) < 0.85) continue;
        if (e.oneway && c < 0) continue;
        const q = distToEdge(e, gx, gz);
        if (e.t === 'service') { if (q.d < bs) { bs = q.d; srv = { e, q, fwd: c > 0 }; } continue; }
        if (q.d < bd) { bd = q.d; best = { e, q, fwd: c > 0 }; }
      }
      if (!best) best = srv;
      if (best && this.world.elev && this.world.elev.near(best.q.px, best.q.pz)) best = null;
      if (best && this.traffic.vehicles.some((v) => Math.hypot(v.pos.x - best.q.px, v.pos.z - best.q.pz) < 20)) best = null;
    }
    if (!best) return null;
    const { e, q, fwd } = best;
    const from = fwd ? e.a : e.b, to = fwd ? e.b : e.a;
    const T = this.traffic;
    const heading = Math.atan2(to.z - from.z, to.x - from.x);
    const v = new Vehicle(this.world, 'metro', q.px, q.pz, heading);
    v.driver = 'ai';
    v.metro = true;
    v.id = ++this.busId;
    v.ai = { from, to, edge: e, lane: 0, speed: 8, stuck: 0 };
    v.dock = { st: 'cruise', s: null, last: null, scan: 0, t: 0 };
    T.pickNext(v);
    T.addVehicle(v);
    this.buses.push(v);
    return v;
  }

  // carril del bus en la calle por donde va el recorrido: al centro si es de un solo sentido,
  // a la derecha si es de doble sentido
  laneAt(x, z, dx, dz) {
    let bd = 12, out = { lane: 1.8, major: true };
    for (const e of edgesNear(x, z, 12)) {
      if (!e.drive || e.steps) continue;
      const ex = (e.b.x - e.a.x) / (e.len || 1), ez = (e.b.z - e.a.z) / (e.len || 1);
      if (Math.abs(ex * dx + ez * dz) < 0.8) continue;
      const q = distToEdge(e, x, z);
      // la Metrovía va por su carril exclusivo, pegado al parterre central
      if (q.d < bd) { bd = q.d; out = { lane: e.oneway ? 0 : 1.6, major: !!e.major }; }
    }
    return out;
  }

  // aparece un bus en una troncal donde su horario dice que va uno, lejos de la cámara, y la sigue hasta el final
  spawnRouteBus(px, pz, force = false) {
    const lo = force ? 35 : 115, hi = force ? 300 : 290, SP = V_SCHED * this.headway;
    const head = this.clock * V_SCHED;
    // se turnan: primero el recorrido que hace más que no saca un bus (en un equipo lento salen uno o dos a la vez, y
    // siempre ganaba el primero de la lista: por la estación solo pasaban buses de un sentido)
    for (const r of this.routes.slice().sort((a, b) => (a.ult || 0) - (b.ult || 0))) {
      if (this.buses.length >= this.maxNow) return null;
      if (px < r.x0 - hi || px > r.x1 + hi || pz < r.z0 - hi || pz > r.z1 + hi) continue;
      // tramos del recorrido cerca del jugador
      let sMin = Infinity, sMax = -Infinity;
      const S = r.samples;
      for (let k = 0; k < S.length; k += 3) {
        const ox = S[k + 1] - px, oz = S[k + 2] - pz;
        if (Math.abs(ox) > hi || Math.abs(oz) > hi || ox * ox + oz * oz > hi * hi) continue;
        sMin = Math.min(sMin, S[k]); sMax = Math.max(sMax, S[k]);
      }
      if (sMin > sMax) continue;
      // los buses del horario: el número k va en head + fase − k·SP
      const top = head + r.phase * SP;
      for (let k = Math.ceil((top - sMax - 25) / SP); k <= Math.floor((top - sMin + 25) / SP); k++) {
        const s = top - k * SP;
        if (s < 0 || s > r.len - 60) continue;
        if (this.buses.some((b) => b.route && b.route.r === r && b.route.k === k)) continue;
        const q = routeAt(r, s);
        const d = Math.hypot(q.x - px, q.z - pz);
        if (d < lo || d > hi) continue;
        const L = this.laneAt(q.x, q.z, q.dx, q.dz);
        const x = q.x - q.dz * L.lane, z = q.z + q.dx * L.lane;
        if (this.world.elev && this.world.elev.near(x, z)) continue;
        if (this.traffic.vehicles.some((v) => Math.hypot(v.pos.x - x, v.pos.z - z) < 24)) continue;
        const type = Math.random() < (NEW_SHARE[r.ref] ?? 0.3) ? 'metro2_' + r.ref : 'metro';
        if (CAR_TYPES[type].dibujo && busBajando(CAR_TYPES[type].dibujo)) continue; // su modelo se está bajando: sale en la próxima vuelta
        const v = new Vehicle(this.world, type, x, z, Math.atan2(q.dz, q.dx));
        v.driver = 'ai';
        v.metro = true;
        v.id = ++this.busId;
        v.ai = { speed: 8, stuck: 0, lane: L.lane, major: L.major };
        v.route = { r, s, k, i: q.i, lane: L.lane, want: L.lane, laneT: 1 };
        v.dock = { st: 'cruise', s: null, last: null, scan: 0, t: 0 };
        this.traffic.addVehicle(v);
        this.buses.push(v);
        r.ult = this.clock;
        if (!force) return v;
      }
    }
    return null;
  }

  spawnAny(px, pz, force = false) {
    return this.routes.length ? this.spawnRouteBus(px, pz, force) : this.spawnBus(px, pz, force);
  }

  // todos los buses estacionados en fila (para mirarlos desde la consola: __gye.traffic.life.showBuses())
  showBuses(x, z, h = 0) {
    const types = ['metro', ...Object.keys(CAR_TYPES).filter((t) => t.startsWith('metro2_'))];
    const fx = Math.cos(h), fz = Math.sin(h);
    types.forEach((type, k) => {
      const o = (k - (types.length - 1) / 2) * 5;
      const v = new Vehicle(this.world, type, x - fz * o, z + fx * o, h);
      this.traffic.addVehicle(v);
    });
    return types.length;
  }

  // un cuadro del bus que sigue su troncal; devuelve false cuando termina el recorrido lejos del jugador
  driveRoute(v, dt, player) {
    const R = v.route, r = R.r, ai = v.ai;
    const pr = project(r, v.pos.x, v.pos.z, R.i);
    R.i = pr.i; R.s = pr.s;
    if ((R.laneT -= dt) <= 0) {
      R.laneT = 1;
      const q = routeAt(r, R.s + 6), L = this.laneAt(q.x, q.z, q.dx, q.dz);
      R.want = L.lane; ai.major = L.major;
    }
    R.lane += (R.want - R.lane) * Math.min(1, dt * 0.7);
    const a = routeAt(r, R.s + 7 + ai.speed * 0.8);
    let tx = a.x - a.dz * R.lane, tz = a.z + a.dx * R.lane;
    // más despacio en las curvas y al final del recorrido
    const c0 = routeAt(r, R.s + 2), c1 = routeAt(r, R.s + 24);
    const turn = Math.abs(angDiff(Math.atan2(c0.dz, c0.dx), Math.atan2(c1.dz, c1.dx)));
    let target = ai.major ? 11 : 8;
    target = Math.min(target, Math.max(3.2, 11.5 - turn * 9));
    const rest = r.len - R.s;
    if (rest < 40) {
      target = Math.min(target, Math.max(0, rest - 5) * 0.5);
      const pd = player ? Math.hypot(v.pos.x - player.pos.x, v.pos.z - player.pos.z) : 999;
      if (rest < 8 && pd > 90) return false;
    }
    // se arrima al andén de sus estaciones y se detiene
    const o = this.steer(v, dt);
    if (o) { tx = o.x; tz = o.z; target = Math.min(target, o.v); }
    return this.traffic.moveAI(v, dt, player, tx, tz, target);
  }

  // preferencia de los buses en un cruce: seguir derecho por la avenida, hacia otra estación
  edgeWeight(node, dout) {
    const fx = Math.cos(dout), fz = Math.sin(dout);
    for (const s of this.stations) {
      const ox = s.x - node.x, oz = s.z - node.z;
      if (Math.abs(ox) > 320 || Math.abs(oz) > 320) continue;
      const along = ox * fx + oz * fz;
      if (along < 0 || along > 320) continue;
      if (Math.abs(ox * -fz + oz * fx) < 16 && Math.abs(fx * s.ux + fz * s.uz) > 0.85) return 5;
    }
    return 1;
  }

  // de qué lado del andén pasa el recorrido del bus (1 o -1; 0 si no se sabe)
  ladoRuta(v, s) {
    if (!v.route) return 0;
    const { r, i, s: s0, lane } = v.route, q = project(r, s.x, s.z, i);
    if (q.d > 40 || q.s < s0 || q.s > s0 + 130) return 0;
    const p = routeAt(r, q.s), lat = (p.x - p.dz * lane - s.x) * -s.uz + (p.z + p.dx * lane - s.z) * s.ux;
    return Math.abs(lat) > 0.5 ? Math.sign(lat) : 0;
  }

  // dirección y velocidad del bus cuando entra a una estación (o null para seguir la calle)
  steer(v, dt) {
    const D = v.dock, f = { x: Math.cos(v.heading), z: Math.sin(v.heading) };
    if (D.st === 'cruise' || D.st === 'leave') {
      if (D.st === 'leave' && (D.t -= dt) <= 0) D.st = 'cruise';
      if ((D.scan -= dt) > 0) return null;
      D.scan = 0.25;
      for (const s of this.stations) {
        if (s === D.last) continue;
        if (v.route && !v.route.r.st.has(s.i)) continue; // solo las estaciones de su troncal
        // en avenida de doble sentido el bus va junto al parterre: el andén le queda a la izquierda
        // (así los buses de los dos sentidos no se disputan el mismo lado del andén)
        // (las paradas de la Troncal 4 y las terminales están en la vereda de la derecha)
        if (v.route && v.route.lane > 0.5 && !this.low(s) && (s.x - v.pos.x) * -f.z + (s.z - v.pos.z) * f.x > 0.5) continue;
        const ox = v.pos.x - s.x, oz = v.pos.z - s.z;
        if (Math.abs(ox) > 90 || Math.abs(oz) > 90) continue;
        const c = f.x * s.ux + f.z * s.uz;
        if (Math.abs(c) < 0.92) continue;
        const dir = Math.sign(c);
        const along = (ox * s.ux + oz * s.uz) * dir;
        if (along > -14 || along < -80) continue;
        const lat = ox * -s.uz + oz * s.ux;
        // (el lado es el de su recorrido al pasar por la estación: antes de llegar puede venir por el otro)
        const sd = this.ladoRuta(v, s) || Math.sign(lat);
        if (!this.doors(s).includes(sd) || Math.abs(lat) > s.w / 2 + (s.lej || 13)) continue; // lej: la avenida es más ancha y el bus viene más lejos
        // el articulado solo tiene puertas a la izquierda: por la derecha sigue de largo y atienden los buses nuevos
        if (v.t.izq && sd * dir < 0) continue;
        D.st = 'approach'; D.s = s; D.dir = dir; D.sd = sd;
        break;
      }
      if (D.st !== 'approach') return null;
    }
    const s = D.s, dir = D.dir, sd = D.sd;
    const ox = v.pos.x - s.x, oz = v.pos.z - s.z;
    const along = (ox * s.ux + oz * s.uz) * dir;
    const lat = ox * -s.uz + oz * s.ux;
    const off = sd * (s.w / 2 + DOCK);
    const aim = (a) => this.P(s, a * dir, off), { stop } = acomoda(v, s, dir);
    if (D.st === 'approach') {
      // se fue de la estación (lo chocaron, o el jugador lo empujó): sigue de largo
      if (Math.abs(lat - off) > 18 || along > stop + 6) { D.st = 'leave'; D.last = s; D.t = 3; return null; }
      const rest = stop - along;
      const p = aim(Math.min(along + 10, stop + 7));
      const vmax = Math.sqrt(Math.max(0, 2 * 1.4 * rest)) + 0.3;
      // (si algo lo frena casi al llegar, el articulado espera un poco antes de abrir ahí: sus puertas quedarían sin andén)
      if (rest < 0.6 || (rest < 2.5 && v.ai.speed < 0.6 && (!v.t.puertas || v.ai.stuck > 4))) {
        D.st = 'dwell'; D.t = rand(6, 10);
        this.onDock(v, s, sd, dir);
      }
      return { x: p.x, z: p.z, v: vmax };
    }
    if (D.st === 'dwell') {
      const p = aim(along + 10);
      if ((D.t -= dt) <= 0) { D.st = 'leave'; D.last = s; D.t = 4; }
      return { x: p.x, z: p.z, v: 0 };
    }
    return null;
  }

  // el bus llegó: unos suben y otros se bajan
  onDock(v, s, sd, dir = 1) {
    const { u: suyas } = acomoda(v, s, dir); // las puertas del articulado que quedaron frente al andén
    const doors = suyas ? suyas.map((u) => u * dir) : s.l >= 28 ? [-s.l / 4, 0, s.l / 4] : [-s.l / 6, s.l / 6];
    const top = this.platformY(s);
    // suben: caminan a la puerta más cercana y desaparecen dentro del bus
    const board = s.waiting.filter((p) => !p.path).sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 3));
    for (const p of board) {
      const u = doors.reduce((a, b) => (Math.abs(b - p.u) < Math.abs(a - p.u) ? b : a));
      const q = this.P(s, u, sd * (s.w / 2 - 0.3));
      p.path = [{ x: q.x, z: q.z, y: top }];
      p.board = true;
      p.speed = 1.5;
    }
    // bajan: salen por las puertas y se van por la rampa
    if (this.crowd.full) return;
    const n = Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) {
      const u = doors[Math.floor(Math.random() * doors.length)] + rand(-0.5, 0.5);
      const q = this.P(s, u, sd * (s.w / 2 - 0.35));
      const look = randomLook();
      const h = this.crowd.add(look);
      if (!h) break;
      const w = { h, pos: { x: q.x, z: q.z }, y: top, heading: Math.atan2(-sd * s.ux, sd * s.uz), speed: rand(1.2, 1.6), path: this.exitPath(s, u), delay: 0.4 + k * 0.7 };
      this.walkers.push(w);
    }
  }

  // camino del andén a la calle: torniquetes, rampa y el pie de la rampa
  exitPath(s, u) {
    const top = this.platformY(s), g = heightAt(s.x, s.z);
    if (this.low(s)) { const a = this.P(s, u, rand(-0.3, 0.3)), c = this.P(s, -s.l / 2 - 1.4, rand(-0.5, 0.5)); return [{ x: a.x, z: a.z, y: top }, { x: c.x, z: c.z, y: g }]; }
    const a = this.P(s, Math.max(u, -s.l / 2 + 4.6), rand(-0.6, 0.6)), b = this.P(s, -s.l / 2 - 0.2, rand(-0.3, 0.3));
    const c = this.P(s, -s.l / 2 - RAMP - 1.2, rand(-0.4, 0.4));
    return [{ x: a.x, z: a.z, y: top }, { x: b.x, z: b.z, y: top }, { x: c.x, z: c.z, y: g }];
  }

  // gente esperando en el andén: aparece al acercarse el jugador, llega caminando por la rampa
  updateStations(dt, px, pz, dens) {
    for (const s of this.stations) {
      if (s.nm) continue; // la terminal 25 de Julio tiene su gente en sur2.js
      const d = Math.hypot(s.x - px, s.z - pz);
      if (!s.active && d < 150) {
        s.active = true;
        s.target = Math.round(rand(3, 8) * dens);
        // al llegar, el andén ya tiene gente (se arma cuando la estación todavía está fuera de la vista)
        for (let k = 0; k < s.target; k++) this.addWaiting(s, true);
        s.next = rand(6, 14);
      } else if (s.active && d > 210) {
        s.active = false;
        for (const p of s.waiting) this.crowd.remove(p.h);
        s.waiting.length = 0;
      }
      if (!s.active) continue;
      // de vez en cuando llega alguien más
      if ((s.next -= dt) <= 0) {
        s.next = rand(7, 16);
        if (s.waiting.length < s.target + 2) this.addWaiting(s, false);
      }
      const top = this.platformY(s);
      for (let i = s.waiting.length - 1; i >= 0; i--) {
        const p = s.waiting[i];
        if (p.path) {
          if (this.walk(p, dt)) {
            if (p.board) { this.crowd.remove(p.h); s.waiting.splice(i, 1); continue; }
            p.path = null;
            p.heading = p.face + rand(-0.4, 0.4);
          }
        } else if (!this.traffic.poses.espera(p, dt, 'anden', s.waiting)) {
          // parado: mira el celular, se voltea a ver si viene el bus
          p.idle -= dt;
          if (p.idle <= 0) { p.idle = rand(2, 7); p.turn = p.face + rand(-1.2, 1.2); }
          p.heading += angDiff(p.heading, p.turn ?? p.heading) * Math.min(1, dt * 2);
          p.swing = 0; p.bob = 0; p.y = top;
        }
        this.crowd.pose(p.h, p.pos.x, p.y, p.pos.z, p.heading, p.swing, p.bob);
      }
    }
  }

  addWaiting(s, now) {
    if (this.crowd.full) return;
    const sides = this.doors(s);
    const sd = sides[Math.floor(Math.random() * sides.length)];
    const u = this.low(s) ? rand(-s.l / 2 + 1, s.l / 2 - 1) : rand(-s.l / 2 + 5.5, s.l / 2 - 2.5), v = this.low(s) && s.k === 'p' ? rand(-0.4, 0.5) : sd * rand(0.7, Math.max(0.8, s.w / 2 - 0.7));
    const q = this.P(s, u, v);
    const h = this.crowd.add(randomLook());
    if (!h) return;
    const face = Math.atan2(sd * s.ux, -sd * s.uz); // de frente a las puertas
    const p = { h, u, pos: { x: q.x, z: q.z }, y: this.platformY(s), heading: face, face, idle: rand(1, 6), speed: rand(1.1, 1.5), swing: 0, bob: 0 };
    if (!now && this.low(s)) {
      const g = heightAt(s.x, s.z), foot = this.P(s, -s.l / 2 - 1.4, rand(-0.5, 0.5));
      p.pos = { x: foot.x, z: foot.z }; p.y = g;
      p.path = [{ x: q.x, z: q.z, y: this.platformY(s) }];
    } else if (!now) {
      // entra por la rampa
      const g = heightAt(s.x, s.z), foot = this.P(s, -s.l / 2 - RAMP - 1.2, 0), top = this.P(s, -s.l / 2 - 0.2, 0), gate = this.P(s, -s.l / 2 + 4.6, 0);
      p.pos = { x: foot.x, z: foot.z }; p.y = g;
      p.path = [{ x: top.x, z: top.z, y: p.y + DECK_H + 0.04 }, { x: gate.x, z: gate.z, y: this.platformY(s) }, { x: q.x, z: q.z, y: this.platformY(s) }];
    }
    s.waiting.push(p);
  }

  // avanza por su camino; devuelve true al llegar al final
  walk(p, dt) {
    if (p.ge || p.h.gesto) this.traffic.poses.corta(p);
    if (p.delay > 0) { p.delay -= dt; p.swing = 0; p.bob = 0; return false; }
    const t = p.path[0];
    const dx = t.x - p.pos.x, dz = t.z - p.pos.z, d = Math.hypot(dx, dz);
    const step = p.speed * dt;
    if (d <= step + 0.05) {
      p.pos.x = t.x; p.pos.z = t.z; p.y = t.y;
      p.path.shift();
      if (!p.path.length) return true;
      return false;
    }
    p.y += (t.y - p.y) * Math.min(1, step / d);
    p.pos.x += (dx / d) * step; p.pos.z += (dz / d) * step;
    p.heading += angDiff(p.heading, Math.atan2(dz, dx)) * Math.min(1, dt * 10);
    stepWalk(p, p.speed, dt);
    return false;
  }

  updateWalkers(dt) {
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i];
      if (this.walk(w, dt)) {
        // ya en la calle: sigue como un peatón más de la vereda
        this.walkers.splice(i, 1);
        if (!this.traffic.adoptPed(w)) this.crowd.remove(w.h);
        continue;
      }
      this.crowd.pose(w.h, w.pos.x, w.y, w.pos.z, w.heading, w.swing, w.bob);
    }
  }

  // ======================= paradas de bus de las avenidas =======================
  // Al acercarse el jugador, cada parada tiene de cero a cuatro personas: unas sentadas en la banca,
  // otras paradas junto al bordillo mirando si viene el bus, a veces dos conversando. De vez en
  // cuando alguien se va caminando por la vereda y llega otro.
  updateStops(dt, px, pz, dens) {
    if ((this.stopTimer -= dt) <= 0) {
      this.stopTimer = 0.6;
      for (const st of BUS_STOPS.values()) {
        const d = Math.hypot(st.x - px, st.z - pz);
        if (!st.on && d < 120) {
          st.on = true; st.people = []; st.next = rand(8, 20);
          const n = Math.floor(rand(0, 4.4) * dens);
          for (let k = 0; k < n; k++) this.addStopPerson(st, true);
          this.stopsOn.push(st);
        }
      }
    }
    for (let j = this.stopsOn.length - 1; j >= 0; j--) {
      const st = this.stopsOn[j];
      if (Math.hypot(st.x - px, st.z - pz) > 170) {
        for (const p of st.people) this.crowd.remove(p.h);
        st.people = []; st.on = false; this.stopsOn.splice(j, 1);
        continue;
      }
      if ((st.next -= dt) <= 0) {
        st.next = rand(10, 24);
        const free = st.people.filter((p) => !p.path && !p.leaving);
        if (free.length && (Math.random() < 0.45 || st.people.length >= 4)) this.leaveStop(st, free[Math.floor(Math.random() * free.length)]);
        else if (st.people.length < 1 + 3.5 * dens) this.addStopPerson(st, false);
      }
      const road = Math.atan2(-st.bz, -st.bx); // de frente a la calle
      const gone = [];
      for (const p of st.people) {
        if (p.path) {
          if (this.walk(p, dt)) { p.path = null; p.heading = p.face; if (p.leaving) { gone.push(p); continue; } }
        } else if (!p.seat && !this.traffic.poses.espera(p, dt, 'parada', st.people, road)) {
          // parado: de vez en cuando voltea hacia donde vienen los carros
          p.idle -= dt;
          if (p.idle <= 0) { p.idle = rand(3, 9); p.turn = p.h.act === 'talk' ? p.face : Math.random() < 0.5 ? p.face : road + p.lookSide * rand(0.6, 1.1); }
          p.heading += angDiff(p.heading, p.turn ?? p.face) * Math.min(1, dt * 2);
          p.swing = 0; p.bob = 0;
        }
        this.crowd.pose(p.h, p.pos.x, p.y, p.pos.z, p.heading, p.swing, p.bob, 0, p.seat ? 1 : 0);
      }
      for (const p of gone) { st.people.splice(st.people.indexOf(p), 1); this.crowd.remove(p.h); }
    }
  }

  // un punto de la parada: along a lo largo de la calle, lat hacia el panel de atrás (negativo: hacia la calle)
  stopP(st, along, lat) { return { x: st.x + st.ux * along + st.bx * lat, z: st.z + st.uz * along + st.bz * lat }; }

  addStopPerson(st, now) {
    if (this.crowd.full) return;
    const h = this.crowd.add(randomLook());
    if (!h) return;
    const road = Math.atan2(-st.bz, -st.bx);
    const used = new Set(st.people.filter((p) => p.seat).map((p) => p.seat));
    const seats = [-1.2, -0.35, 0.5].filter((a) => !used.has(a));
    const p = { h, y: st.y, speed: rand(1.1, 1.5) * h.look.pace, swing: 0, bob: 0, idle: rand(1, 6), lookSide: Math.random() < 0.5 ? 1 : -1, seat: null };
    const partner = st.people.find((q) => !q.seat && !q.path && !q.pair);
    let spot;
    if (seats.length && Math.random() < 0.45) {
      // sentado en la banca, de frente a la calle
      p.seat = seats[Math.floor(Math.random() * seats.length)];
      spot = this.stopP(st, p.seat, 0.4);
      p.face = road;
    } else if (partner && Math.random() < 0.4) {
      // conversa con quien ya estaba esperando
      const q = this.stopP(st, partner.along + (partner.along < 0 ? 0.95 : -0.95), partner.lat);
      spot = q; p.along = partner.along + (partner.along < 0 ? 0.95 : -0.95); p.lat = partner.lat;
      p.face = Math.atan2(partner.pos.z - q.z, partner.pos.x - q.x);
      partner.face = partner.turn = p.face + Math.PI; partner.h.act = 'talk'; h.act = 'talk';
      p.pair = partner; partner.pair = p;
    } else {
      p.along = rand(-2.2, 2.2); p.lat = rand(-0.85, -0.25);
      spot = this.stopP(st, p.along, p.lat);
      p.face = road + rand(-0.3, 0.3);
      if (Math.random() < 0.3) h.act = 'look';
    }
    p.heading = p.face;
    if (now) p.pos = { x: spot.x, z: spot.z };
    else {
      // llega caminando por la vereda
      const from = this.stopP(st, (Math.random() < 0.5 ? -1 : 1) * rand(12, 18), -0.4);
      p.pos = { x: from.x, z: from.z };
      p.path = [{ x: spot.x, z: spot.z, y: st.y }];
      p.heading = Math.atan2(spot.z - from.z, spot.x - from.x);
    }
    if (p.seat) h.seatY = st.y + 0.49;
    st.people.push(p);
  }

  leaveStop(st, p) {
    if (p.pair) { p.pair.pair = null; p.pair.h.act = null; p.pair = null; }
    p.h.act = null; p.h.seatY = null; p.seat = null;
    // se suma a los peatones de la vereda si caben; si no, se va caminando por la vereda y desaparece
    const T = this.traffic;
    if (T.peds.length < T.maxPeds && T.adoptPed(p)) { st.people.splice(st.people.indexOf(p), 1); return; }
    const to = this.stopP(st, (Math.random() < 0.5 ? -1 : 1) * rand(30, 40), -0.4);
    p.path = [{ x: to.x, z: to.z, y: st.y }]; p.leaving = true;
  }

  // ======================= parques y plazas =======================
  info(a) {
    let i = this.areaInfo.get(a);
    if (!i) this.areaInfo.set(a, (i = bbox(a.p)));
    return i;
  }

  refreshAreas(px, pz) {
    const R = 190, out = [];
    for (const ch of this.world.chunks.values()) {
      const d = ch.data;
      if (!d || !d.areas || ch.state !== 'built') continue;
      for (const a of d.areas) {
        if (!a.m || !(a.k in PARK_Y)) continue;
        const b = this.info(a);
        if (b.area < 150) continue;
        const cx = Math.max(b.x0, Math.min(px, b.x1)), cz = Math.max(b.z0, Math.min(pz, b.z1));
        if (Math.hypot(cx - px, cz - pz) < R) out.push(a);
      }
    }
    this.areas = out;
  }

  randomIn(a, tries = 12) {
    const b = this.info(a);
    for (let k = 0; k < tries; k++) {
      const x = rand(b.x0, b.x1), z = rand(b.z0, b.z1);
      if (inside(a.p, x, z) && !this.world.blocked(x, z, 0.6)) return { x, z };
    }
    return null;
  }

  // De un lado al otro de la reja de un parque (parquesreja.js deja sus entradas en world.rejaPuertas): el camino por
  // la entrada que menos rodeo dé, [afuera de la entrada, adentro, destino] o al revés; null si ninguna sirve.
  porPuerta(pos, q) {
    const cut = this.world.walkCut, G = this.world.rejaPuertas;
    if (!G || !cut) return null;
    let best = null, bd = 260;
    for (const g of G) {
      const d = Math.hypot(g.x - pos.x, g.z - pos.z) + Math.hypot(g.x - q.x, g.z - q.z);
      if (d >= bd) continue;
      const k = rand(-1, 1) * Math.max(0, g.w / 2 - 1.2), x = g.x - g.oz * k, z = g.z + g.ox * k;
      const a = { x: x + g.ox * 1.6, z: z + g.oz * 1.6 }, b = { x: x - g.ox * 1.6, z: z - g.oz * 1.6 };
      for (const [p1, p2] of [[a, b], [b, a]]) if (!cut(pos.x, pos.z, p1.x, p1.z) && !cut(p2.x, p2.z, q.x, q.z)) { best = [p1, p2, q]; bd = d; break; }
    }
    return best;
  }

  // puebla un parque o plaza cuando entra al radio (todavía lejos de la cámara)
  populate(a, dens) {
    const b = this.info(a);
    const want = Math.max(1, Math.min(a.k === 'plaza' ? 7 : 6, Math.round(Math.sqrt(b.area) / 22))) * dens;
    let n = Math.floor(want) + (Math.random() < want % 1 ? 1 : 0);
    while (n > 0 && this.park.length < (this.maxParkNow ?? this.maxPark) && !this.crowd.full) {
      const q = this.randomIn(a);
      if (!q) break;
      const r = Math.random();
      // grupos que conversan (2 o 3), gente sentada en el césped, niños jugando o paseantes
      if (r < 0.28 && n >= 2) {
        const k = Math.min(n, 2 + (Math.random() < 0.35 ? 1 : 0));
        for (let j = 0; j < k; j++) {
          const ang = (j / k) * Math.PI * 2 + rand(0, 1), x = q.x + Math.cos(ang) * 0.9, z = q.z + Math.sin(ang) * 0.9;
          this.addParkPed(a, x, z, 'stand', Math.atan2(q.z - z, q.x - x));
        }
        n -= k;
      } else if (r < 0.45 && a.k === 'park') { this.addParkPed(a, q.x, q.z, 'sit', rand(0, 6.28)); n--; }
      else if (r < 0.58) { this.addParkPed(a, q.x, q.z, 'kid', rand(0, 6.28)); n--; }
      else { this.addParkPed(a, q.x, q.z, 'walk', rand(0, 6.28)); n--; }
    }
  }

  addParkPed(a, x, z, mode, heading) {
    const h = this.crowd.add(randomLook(Math.random, { kid: mode === 'kid' }));
    if (!h) return;
    if (mode === 'stand') h.act = 'talk'; // los grupos conversan
    this.park.push({ h, a, mode, pos: { x, z }, heading, speed: (mode === 'kid' ? rand(1.8, 2.6) : rand(0.8, 1.25)) * h.look.pace, target: null, idle: rand(0, 4), sit: mode === 'sit' ? 1 : 0, swing: 0, bob: 0, down: 0, home: { x, z } });
  }

  updatePark(dt, px, pz, dens) {
    const T = this.traffic;
    for (let i = this.park.length - 1; i >= 0; i--) {
      const p = this.park[i];
      const b = this.info(p.a);
      const cx = Math.max(b.x0, Math.min(px, b.x1)), cz = Math.max(b.z0, Math.min(pz, b.z1));
      if (Math.hypot(cx - px, cz - pz) > 240) { this.crowd.remove(p.h); this.park.splice(i, 1); continue; }
      const y = heightAt(p.pos.x, p.pos.z) + Math.max(PARK_Y[p.a.k], this.world.pisoY ? this.world.pisoY(p.pos.x, p.pos.z) : 0); // (pisoY: plazas con gradas, cenepa.js)
      if (p.down > 0) {
        p.down -= dt; T.poses.corta(p);
        this.crowd.pose(p.h, p.pos.x, y, p.pos.z, p.heading, 0, 0, 1);
        continue;
      }
      if (T.hitBy(p)) continue;
      if (p.h.look.kind === 'kid' && T.p3d) { const q = T.p3d.esquiva(p, T.vehicles, this.world); if (q) { T.poses.corta(p); p.pos.x += q.x * q.v * dt; p.pos.z += q.z * q.v * dt; } }
      let moving = 0;
      if (p.mode === 'walk' || p.mode === 'kid') {
        if (!p.target) {
          if (!T.poses.espera(p, dt, 'parque', this.park) && (p.idle -= dt) <= 0) {
            // los niños corretean cerca de donde están; los demás pasean por todo el parque
            const q = p.mode === 'kid' ? { x: p.home.x + rand(-7, 7), z: p.home.z + rand(-7, 7) } : this.randomIn(p.a, 6);
            if (q && inside(p.a.p, q.x, q.z) && !this.world.blocked(q.x, q.z, 0.5)) {
              // si en medio hay una reja, los paseantes dan la vuelta por una de sus entradas (los niños se quedan de su lado)
              const r = !(this.world.walkCut && this.world.walkCut(p.pos.x, p.pos.z, q.x, q.z)) ? [q] : p.mode === 'kid' ? null : this.porPuerta(p.pos, q);
              if (r) { p.target = r.shift(); p.ruta = r; }
            }
            if (!p.target) p.idle = rand(0.5, 2);
          }
        } else {
          const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z, d = Math.hypot(dx, dz);
          if (d < 0.4 && p.ruta && p.ruta.length) p.target = p.ruta.shift();
          else if (d < 0.4) { p.target = null; p.idle = p.mode === 'kid' ? rand(0.2, 1.5) : rand(1.5, 6); }
          else {
            const nx = p.pos.x + (dx / d) * p.speed * dt, nz = p.pos.z + (dz / d) * p.speed * dt;
            if (this.world.blocked(nx, nz, 0.3)) { p.target = null; p.ruta = null; p.idle = 0.5; }
            else { p.pos.x = nx; p.pos.z = nz; moving = p.speed; }
            p.heading += angDiff(p.heading, Math.atan2(dz, dx)) * Math.min(1, dt * 7);
          }
        }
      }
      if (moving) stepWalk(p, moving, dt); else { p.swing *= 0.8; p.bob = 0; }
      this.crowd.pose(p.h, p.pos.x, y, p.pos.z, p.heading, p.swing, p.bob, 0, p.sit);
    }
    // parques nuevos que entraron al radio
    if (this.park.length < this.maxParkNow) for (const a of this.areas) {
      const t = this.filled.get(a);
      if (t != null && this.clock - t < 90) continue;
      const b = this.info(a);
      const cx = Math.max(b.x0, Math.min(px, b.x1)), cz = Math.max(b.z0, Math.min(pz, b.z1));
      if (Math.hypot(cx - px, cz - pz) < 75 && t == null && this.clock > 2) continue; // demasiado cerca: aparecerían a la vista
      this.filled.set(a, this.clock);
      this.populate(a, dens);
      if (this.park.length >= this.maxParkNow) break;
    }
  }

  // ======================= cuadro a cuadro =======================
  update(dt, player, dens, scale) {
    const px = player.pos.x, pz = player.pos.z;
    this.clock += dt;
    if ((this.areaTimer -= dt) <= 0) {
      this.areaTimer = 1.5;
      this.refreshAreas(px, pz);
      // olvida los parques que quedaron lejos, para poblarlos otra vez al volver
      for (const [a, t] of this.filled) if (!this.areas.includes(a) && this.clock - t > 20) this.filled.delete(a);
    }
    // buses de la Metrovía
    for (let i = this.buses.length - 1; i >= 0; i--) if (!this.traffic.vehicles.includes(this.buses[i]) || !this.buses[i].metro || this.buses[i].driver !== 'ai') this.buses.splice(i, 1);
    if ((this.timer -= dt) <= 0) {
      this.timer = 1.2;
      this.maxNow = Math.round(this.maxBuses * Math.min(1, scale + 0.2));
      if (this.buses.length < this.maxNow) this.spawnAny(px, pz);
    }
    this.updateStations(dt, px, pz, dens);
    this.updateWalkers(dt);
    this.updateStops(dt, px, pz, dens);
    this.maxParkNow = Math.round(this.maxPark * scale);
    this.updatePark(dt, px, pz, dens);
    fiestaUpdate(this, dt, px, pz, dens, randomLook); // los jóvenes de fiesta en la puerta de la discoteca
  }

  // la parada de bus de calle más cercana (para revisarla desde la consola o en las capturas)
  nearestStop(x, z) {
    let best = null, bd = Infinity;
    for (const st of BUS_STOPS.values()) {
      const d = Math.hypot(st.x - x, st.z - z);
      if (d < bd) { bd = d; best = st; }
    }
    return best;
  }

  // estado para depurar desde la consola (window.__gye.traffic.life.stats())
  stats() {
    return {
      buses: this.buses.length,
      routed: this.buses.filter((b) => b.route).map((b) => `${b.route.r.ref} ${b.type} ${Math.round(b.route.s)}/${Math.round(b.route.r.len)}`),
      headway: this.headway,
      docked: this.buses.filter((b) => b.dock && b.dock.st === 'dwell').length,
      waiting: this.stations.reduce((n, s) => n + s.waiting.length, 0),
      atStops: this.stopsOn.reduce((n, st) => n + st.people.length, 0), stops: BUS_STOPS.size,
      park: this.park.length, walkers: this.walkers.length, areas: this.areas.length,
    };
  }
}
