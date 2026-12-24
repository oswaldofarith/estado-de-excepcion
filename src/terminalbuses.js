// Los buses urbanos del Terminal Terrestre: de día entran por la Av. Benjamín Rosales, se arriman a los andenes en
// semicírculo, paran a dejar y recoger pasajeros y salen otra vez a la avenida (al este o al oeste). Son vehículos del
// tráfico como los demás (frenan por los peatones y los otros carros, se pueden chocar y tomar): lo único propio es que,
// mientras están en el terminal, los guía un piloto (v.pilot, traffic.js) por el recorrido de abajo y no el mapa de calles.
// Al terminar el recorrido siguen por la calle como un bus cualquiera. De noche casi no hay.
import { Builder, PRIM, M } from './geom.js';
import { CAR_TYPES, makeCarMesh } from './actors.js';
import { nearestEdge, distToEdge } from './graph.js';

const CC = [447.5, -5536.5], D = Math.PI / 180;
// ---------- los recorridos, sobre las vías de OpenStreetMap [x, z, …] ----------
const IN = [297.5, -5594, 314.8, -5588.1, 342.2, -5565.9, 349.1, -5561.4, 367.9, -5554.8];
const MID = [378.2, -5545.4, 380.4, -5542.5, 382.4, -5538.5, 383.2, -5535.5, 383.9, -5529, 385.7, -5521.2, 389.6, -5511.2, 395.5, -5499.5, 403.6, -5490, 413.3, -5483,
  424.7, -5477.2, 437.4, -5473.9, 452.3, -5473.5, 466.7, -5475.9, 476.4, -5479.7, 485.5, -5485.3, 494.2, -5492.4, 498.3, -5497, 501.1, -5501.3, 503.3, -5505.5, 505.1, -5509.8, 506.1, -5514, 506, -5519.1];
const INN = [391.5, -5545.5, 394.4, -5543.6, 396.6, -5541.3, 398.1, -5538, 401.5, -5527.2, 404.9, -5519.2, 408.4, -5511.8, 413, -5505.8, 420.2, -5499.3, 427.9, -5494.6, 435.9, -5492.4,
  444.4, -5490.9, 453.6, -5491.3, 460.8, -5492.8, 467.7, -5495.2, 474, -5498.9, 479.3, -5504.1, 483.4, -5508.8, 485.7, -5512.6, 486.9, -5515.4, 487.9, -5518.7, 489.4, -5525];
const EAST = [514.9, -5515.1, 526.2, -5507.9, 535.4, -5500.8, 544.7, -5492.4, 552.6, -5484.2, 563.9, -5470.7, 573.7, -5456.8, 581.6, -5441.7, 596.9, -5406.7, 609.2, -5378.6];
const WEST = [473.5, -5551, 455.9, -5557.5, 419.5, -5575.7, 406.9, -5580.3, 404.8, -5581.1, 386.1, -5587.9];
const W1 = [505.6, -5522.6, 503.9, -5526.4, 501.3, -5530.9, 497.1, -5536.1, 491.9, -5540.5, 482.5, -5546.1], W2 = [489.4, -5530.5, 489.1, -5533.7, 488.4, -5536.3, 484.8, -5543, 482.5, -5546.1];
// paradas: ángulo en el arco (del mapa: 0 este, 90° sur) y cuánto se arrima el bus a la derecha del carril
const LANES = [
  { pts: MID, r: 63.5, off: 4.9, stops: [150, 125, 100, 75, 50], out: [[...EAST], [...W1, ...WEST]] },
  { pts: INN, r: 46.2, off: 2.2, stops: [140, 105, 70], out: [[506, -5519.1, ...EAST], [...W2, ...WEST]] },
];
// el cruce donde se juntan las dos salidas: pasa uno a la vez
const GATE = { x: 496, z: -5530, r: 23 };

function path(flat) {
  const p = [], c = [0];
  for (let i = 0; i < flat.length; i += 2) { p.push([flat[i], flat[i + 1]]); if (i) { const k = i / 2; c.push(c[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])); } }
  return { p, c, len: c[c.length - 1] };
}
// punto y dirección a «q» metros del inicio
function at(R, q) {
  const n = R.p.length; let i = 0;
  q = Math.max(0, Math.min(R.len, q));
  while (i < n - 2 && R.c[i + 1] < q) i++;
  const a = R.p[i], b = R.p[i + 1], l = R.c[i + 1] - R.c[i] || 1, f = (q - R.c[i]) / l;
  return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l };
}
// avance del punto (x, z) sobre el recorrido, buscando solo cerca de donde iba
function along(R, x, z, q0, q1) {
  let best = q0, bd = Infinity;
  for (let i = 0; i < R.p.length - 1; i++) {
    if (R.c[i + 1] < q0 || R.c[i] > q1) continue;
    const a = R.p[i], b = R.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
    if (d < bd) { bd = d; best = R.c[i] + t * Math.sqrt(l2); }
  }
  return Math.max(q0, Math.min(q1, best));
}
const ROUTES = []; // [carril][salida]
for (const L of LANES) {
  ROUTES.push(L.out.map((o) => {
    const R = path([...IN, ...L.pts, ...o]);
    R.stops = L.stops.map((a) => along(R, CC[0] + Math.cos(a * D) * L.r, CC[1] + Math.sin(a * D) * L.r, 0, R.len));
    R.lane = path([...IN, ...L.pts]).len; // hasta aquí es el andén: despacio
    return R;
  }));
}
export const URBANOS = { LANES, ROUTES, at, along };

// ---------- los buses urbanos: blancos, con la franja de su línea y las puertas a la derecha ----------
const LINEAS = [['#2f8fd8', '#1b57b4'], ['#3fb1ea', '#dfe7ec'], ['#2f9e6e', '#1d6b4a'], ['#d8453a', '#8f231c']];
const geos = [];
function busGeo(i) {
  if (geos[i]) return geos[i];
  const { L, W, H } = CAR_TYPES.bus, [c1, c2] = LINEAS[i], b = new Builder(), glass = '#22313f', white = '#f1f4f5';
  const bx = (x0, x1, y0, y1, z0, z1, c) => b.addGeometry(PRIM.box, M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0), c);
  bx(-L / 2, L / 2, 0.42, H - 0.12, -W / 2, W / 2, white);
  bx(-L / 2 + 0.15, L / 2 - 0.2, H - 0.12, H, -W / 2 + 0.12, W / 2 - 0.12, '#dfe5e8');
  bx(-2.6, 0.2, H, H + 0.22, -0.75, 0.75, '#c9d0d4'); // el aire acondicionado
  bx(-L / 2 - 0.01, L / 2 + 0.01, 0.42, 0.78, -W / 2 - 0.01, W / 2 + 0.01, c2);
  bx(-L / 2 - 0.01, L / 2 + 0.01, 1.12, 1.4, -W / 2 - 0.01, W / 2 + 0.01, c1);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) { const x = -L / 2 + 0.55 + k * 1.72; bx(x, x + 1.56, 1.55, 2.5, s * (W / 2) - 0.02, s * (W / 2) + 0.02, glass); }
    bx(L / 2 - 0.35, L / 2 - 0.1, 1.9, 2.4, s * (W / 2 + 0.06) - 0.09, s * (W / 2 + 0.06) + 0.09, '#1c2226'); // retrovisor
  }
  for (const x of [L / 2 - 1.25, -0.7]) { bx(x, x + 1.05, 0.5, 2.55, W / 2 - 0.02, W / 2 + 0.035, '#30414e'); bx(x + 0.49, x + 0.56, 0.5, 2.55, W / 2, W / 2 + 0.05, white); }
  bx(L / 2 - 0.06, L / 2 + 0.03, 1.35, 2.5, -W / 2 + 0.14, W / 2 - 0.14, glass);
  bx(L / 2 - 0.06, L / 2 + 0.04, 2.58, 2.9, -W / 2 + 0.3, W / 2 - 0.3, '#1a1d20');
  bx(L / 2 + 0.03, L / 2 + 0.05, 2.65, 2.83, -0.75, 0.75, '#f0a838'); // el rótulo de la línea
  bx(-L / 2 - 0.03, -L / 2 + 0.06, 1.6, 2.5, -W / 2 + 0.3, W / 2 - 0.3, glass);
  for (const x of [L / 2 - 1.9, -L / 2 + 2.3]) for (const s of [-1, 1]) b.addGeometry(PRIM.cyl8, M(x, 0.44, s * (W / 2 - 0.08), 0.88, 0.3, 0.88, 0, Math.PI / 2), '#1a1a1a');
  return (geos[i] = b.build());
}
for (let i = 0; i < LINEAS.length; i++) {
  CAR_TYPES['bus_urb' + i] = {
    ...CAR_TYPES.bus, circles: [-3.8, -1.3, 1.3, 3.8], big: true, snd: { p: 0.7, rough: 0.6 },
    make: () => { const g = makeCarMesh('bus', () => 0.5); g.userData.body.geometry = busGeo(i); return g; },
  };
}

// ---------- el despacho ----------
let T = null; // { traffic, Vehicle, low }
let list = [], wait = 0, filled = false, gate = null;
export function terminalBuses(traffic, Vehicle, { lowSpec = false } = {}) { T = { traffic, Vehicle, low: lowSpec }; list = []; filled = false; gate = null; }
export const terminalBusList = () => list;
// cuántos buses hay a cada hora
function cuantos(low) {
  const dn = T.traffic.daynight, hr = dn ? dn.hour : 12;
  if (hr >= 5.5 && hr < 20) return low ? 4 : 7;
  return hr >= 20 && hr < 23 ? (low ? 1 : 2) : 0;
}
const busy = (l, k) => list.some((v) => v.anden.l === l && v.anden.k === k && v.anden.st !== 'sale');
// la parada libre más adelantada del carril (así ninguno queda encerrado)
function libre(l) { const S = LANES[l].stops; for (let k = S.length - 1; k >= 0; k--) if (!busy(l, k)) return k; return -1; }

function crea(l, k, e, q, st) {
  const R = ROUTES[l][e], a = at(R, q), off = st === 'para' ? LANES[l].off : 0;
  const x = a.x - a.dz * off, z = a.z + a.dx * off;
  for (const v of T.traffic.vehicles) if (Math.hypot(v.pos.x - x, v.pos.z - z) < 13) return null;
  const v = new T.Vehicle(T.traffic.world, 'bus_urb' + Math.floor(Math.random() * LINEAS.length), x, z, Math.atan2(a.dz, a.dx));
  v.driver = 'ai';
  v.ai = { speed: st === 'para' ? 0 : 7, stuck: 0, lane: 0, major: false };
  v.anden = { l, k, e, q, st, t: st === 'para' ? 3 + Math.random() * 14 : 0, held: 0, paradas: 0 };
  v.pilot = pilot;
  T.traffic.addVehicle(v);
  list.push(v);
  return v;
}

// lo llama el sitio del terminal en cada cuadro (terminalterrestre.js)
export function tickTerminalBuses(dt) {
  if (!T) return;
  const tr = T.traffic, me = tr.lastPlayer;
  if (list.length) list = list.filter((v) => v.pilot && v.driver === 'ai' && tr.vehicles.includes(v));
  if (gate && !list.includes(gate)) gate = null;
  if (!me || Math.hypot(me.x - CC[0], me.z - CC[1]) > 280) { if (!list.length) filled = false; return; }
  const max = cuantos(T.low), far = (R, q, r) => { const a = at(R, q); return Math.hypot(a.x - me.x, a.z - me.z) > r; };
  // al llegar, el terminal ya está trabajando: algunos buses están parados en sus andenes
  if (!filled) {
    filled = true;
    for (const [l, k] of [[0, 4], [1, 2], [0, 3], [0, 1], [1, 1]].slice(0, Math.max(0, max - 2))) { const e = Math.random() < 0.5 ? 0 : 1, R = ROUTES[l][e]; if (far(R, R.stops[k], 9)) crea(l, k, e, R.stops[k], 'para'); }
    wait = 1.5;
  }
  wait -= dt;
  if (wait > 0 || list.length >= max) return;
  wait = 1;
  let l = Math.random() < 0.6 ? 0 : 1, k = libre(l);
  if (k < 0) { l = 1 - l; k = libre(l); }
  if (k < 0) return;
  const e = Math.random() < 0.5 ? 0 : 1;
  if (far(ROUTES[l][e], 0, 45) && crea(l, k, e, 0, 'entra')) wait = 4 + Math.random() * 6;
}

function pilot(v, dt, player, tr) {
  const A = v.anden, R = ROUTES[A.l][A.e], off = LANES[A.l].off, ps = R.stops[A.k];
  A.q = along(R, v.pos.x, v.pos.z, Math.max(0, A.q - 2), A.q + 10);
  if (A.q > R.len - 3) return release(v, tr);
  if (A.st === 'para') {
    A.t -= dt;
    tr.moveAI(v, dt, player, v.pos.x + Math.cos(v.heading) * 6, v.pos.z + Math.sin(v.heading) * 6, 0);
    v.ai.stuck = 0;
    // antes de abrirse deja pasar al que viene por el carril (en el arco de adentro se para en el carril mismo: sale y ya)
    if (A.t <= 0 && !(A.l === 0 && list.some((o) => o !== v && o.anden.l === 0 && (o.ai.speed > 0.8 || o.anden.ida < 5) && o.anden.st !== 'para' && o.anden.q > A.q - 30 && o.anden.q < A.q + 15))) { A.st = 'sale'; A.ida = 0; A.paradas++; }
    return true;
  }
  // se arrima antes de la parada y se abre después
  const lat = (q) => { const f = q < ps ? (q - (ps - 24)) / 15 : 1 - (q - ps - 1) / 16; const k = Math.max(0, Math.min(1, f)); return off * k * k * (3 - 2 * k); };
  const la = 5.5 + v.ai.speed * 0.45, g = at(R, A.q + la), o = A.q + la > R.len ? 0 : lat(A.q + la);
  let target = A.q < 24 ? 9 : A.q < R.lane ? 6 : 8;
  // en fila: detrás del que va delante por el mismo carril, aunque recién se esté abriendo de su parada
  let lead = 99;
  for (const o of list) {
    if (o === v || o.anden.l !== A.l || o.anden.st === 'para') continue;
    const d = o.anden.q - A.q;
    if ((d > 0 || (d === 0 && list.indexOf(o) < list.indexOf(v))) && d < lead && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 17) lead = d;
  }
  if (A.st === 'entra') {
    const rem = ps - A.q;
    target = Math.min(target, Math.sqrt(Math.max(0, 2.2 * rem)) + 0.25);
    if (rem < 0.5) { A.st = 'para'; A.t = 9 + Math.random() * 13; target = 0; }
  } else {
    A.ida += dt;
    // en el cruce de las salidas pasa uno a la vez
    const d = Math.hypot(v.pos.x - GATE.x, v.pos.z - GATE.z), next = at(R, A.q + 14), into = Math.hypot(next.x - GATE.x, next.z - GATE.z) < GATE.r;
    if (gate === v && d > GATE.r + 6 && !into) gate = null;
    if (into || d < GATE.r) { if (!gate && lead > 17) gate = v; else if (gate !== v && d > GATE.r - 2 && (A.held += dt) < 40) target = 0; }
  }
  if (lead < 15) target = Math.min(target, Math.max(0, lead - 13) * 1.5);
  const before = v.ai.stuck;
  tr.moveAI(v, dt, player, g.x - g.dz * o, g.z + g.dx * o, target);
  // esperar turno detrás de otro bus no es quedarse trabado; trabado de verdad es mucho rato
  if (v.ai.stuck > before) { A.idle = (A.idle || 0) + dt; if (A.idle < 70) v.ai.stuck = 0; } else A.idle = 0;
  return true;
}

// terminó el recorrido: sigue por la calle como un bus del tráfico
function release(v, tr) {
  if (gate === v) gate = null;
  const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
  const dir = (e) => { const l = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z) || 1; return ((e.b.x - e.a.x) * fx + (e.b.z - e.a.z) * fz) / l; };
  const e = nearestEdge(v.pos.x, v.pos.z, 45, (q) => q.drive && !q.steps && q.t !== 'service' && (q.oneway ? dir(q) > 0.4 : Math.abs(dir(q)) > 0.4));
  v.pilot = null;
  if (!e || distToEdge(e, v.pos.x, v.pos.z).d > 30) return false;
  const fwd = dir(e) > 0;
  v.ai = { from: fwd ? e.a : e.b, to: fwd ? e.b : e.a, edge: e, lane: e.oneway ? 0 : Math.max(1.6, e.w * 0.25), speed: v.ai.speed, stuck: 0 };
  tr.pickNext(v);
  return true;
}
