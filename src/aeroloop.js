// El recorrido de las cabinas de la Aerovía: un circuito cerrado, como el de verdad. Las cabinas van por un cable
// hasta la terminal, dan la vuelta alrededor de la rueda y regresan por el otro, así que por cada lado pasan una
// tras otra y cada lado va en un sentido. Dentro de las estaciones van despacio (ahí se sube y se baja la gente) y
// afuera aceleran, por eso en la sala se ven más juntas.
// Este archivo no usa three: solo arma una tabla con la posición de una cabina cada cierto tiempo, y con ella
// se llenan de una vez las matrices de todas (landmarks.js las dibuja con el modelo de aerovia.js).

export const CABIN_GAUGE = 3.5; // de cada cable al eje de la línea (m): landmarks.js tiende los cables con la misma medida
export const CABIN_LINE_SPEED = 6; // m/s entre estaciones
export const CABIN_HALL_SPEED = 1.5; // m/s dentro de la sala de una estación
const RAMP = 32; // metros antes y después de la sala en los que frena o acelera
const WHEEL_BACK = 6; // la rueda de una terminal queda a esta distancia de la pared del fondo (como en buildAeroStation)

// cables: [ida, vuelta], cada uno una lista de [x, y, z] en el mismo orden (del centro a Durán); la ida es el cable
// del lado +v de las estaciones. frames: los marcos de aeroFrames (pueden faltar).
// Devuelve la polilínea cerrada del circuito (el último punto se une con el primero).
export function cabinLoop(cables, frames = []) {
  const [A, B] = cables;
  const n = A.length;
  if (n < 2 || B.length !== n) return [];
  const mid = (i) => [(A[i][0] + B[i][0]) / 2, (A[i][2] + B[i][2]) / 2];
  // la vuelta en una punta: e = +1 la del final (Durán), -1 la del inicio (centro)
  const turn = (e) => {
    const i = e > 0 ? n - 1 : 0, j = e > 0 ? n - 2 : 1;
    const [mx, mz] = mid(i), [px, pz] = mid(j);
    const y = (A[i][1] + B[i][1]) / 2;
    // hacia afuera de la línea
    let ox = mx - px, oz = mz - pz;
    const ol = Math.hypot(ox, oz) || 1;
    ox /= ol; oz /= ol;
    // centro de la rueda: el de la estación terminal si la hay; si no, un poco más allá de la punta del cable
    let cx = mx + ox * WHEEL_BACK, cz = mz + oz * WHEEL_BACK, ux = ox, uz = oz;
    const f = frames.find((q) => (e > 0 ? !q.fwd : !q.back) && Math.hypot(q.node.x - mx, q.node.z - mz) < 60);
    if (f) {
      const s = f.ux * ox + f.uz * oz >= 0 ? 1 : -1; // el eje de la sala, apuntando hacia afuera
      ux = f.ux * s; uz = f.uz * s;
      const nodeU = (mx - f.x) * ux + (mz - f.z) * uz;
      const wu = Math.max(f.L / 2 - WHEEL_BACK, nodeU + CABIN_GAUGE); // nunca detrás de donde termina el cable
      cx = f.x + ux * wu; cz = f.z + uz * wu;
    }
    // de qué lado llega la ida: el lado de A respecto al eje
    const vx = -uz, vz = ux;
    const sideA = (A[i][0] - mx) * vx + (A[i][2] - mz) * vz >= 0 ? 1 : -1;
    // en la punta del final se entra por A y se sale por B; en la del inicio, al revés
    const s0 = e > 0 ? sideA : -sideA;
    const out = [];
    const K = 14;
    for (let k = 0; k <= K; k++) {
      const a = (Math.PI * k) / K; // de un lado al otro pasando por afuera
      const c = Math.cos(a) * s0 * CABIN_GAUGE, d = Math.sin(a) * CABIN_GAUGE;
      out.push([cx + vx * c + ux * d, y, cz + vz * c + uz * d]);
    }
    return out;
  };
  const loop = [];
  for (let i = 0; i < n; i++) loop.push([A[i][0], A[i][1], A[i][2]]);
  for (const p of turn(1)) loop.push(p);
  for (let i = n - 1; i >= 0; i--) loop.push([B[i][0], B[i][1], B[i][2]]);
  for (const p of turn(-1)) loop.push(p);
  // sin puntos repetidos (darían un tramo de largo cero)
  const clean = [];
  for (const p of loop) { const q = clean[clean.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.05) clean.push(p); }
  const a = clean[0], z = clean[clean.length - 1];
  if (clean.length > 2 && Math.hypot(a[0] - z[0], a[1] - z[1], a[2] - z[2]) <= 0.05) clean.pop();
  return clean;
}

// distancia de un punto a la sala de la estación más cercana (0 = adentro)
export function hallDistance(x, z, frames) {
  let best = Infinity;
  for (const f of frames) {
    const ox = x - f.x, oz = z - f.z;
    const u = Math.abs(ox * f.ux + oz * f.uz) - f.L / 2, v = Math.abs(ox * f.vx + oz * f.vz) - (f.W / 2 + 1);
    const d = Math.hypot(Math.max(0, u), Math.max(0, v));
    if (d < best) best = d;
  }
  return best;
}
// velocidad de una cabina en ese punto
export function cabinSpeed(x, z, frames, vLine = CABIN_LINE_SPEED, vHall = CABIN_HALL_SPEED) {
  const d = hallDistance(x, z, frames);
  if (!(d < RAMP)) return vLine;
  const k = d / RAMP, s = k * k * (3 - 2 * k);
  return vHall + (vLine - vHall) * s;
}

// Tabla del circuito: una muestra cada h segundos con [x, y, z, rumbo]. El rumbo es el giro en Y que pone el
// frente de la cabina (su +x) mirando hacia donde avanza.
export function cabinTable(loop, speedAt, h = 0.25) {
  const n = loop.length;
  if (n < 3) return null;
  const seg = [];
  let length = 0;
  for (let i = 0; i < n; i++) {
    const a = loop[i], b = loop[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    seg.push({ a, b, l, ry: Math.atan2(-(b[2] - a[2]), b[0] - a[0]) });
    length += l;
  }
  // se avanza de a medio metro sumando el tiempo que toma cada paso...
  const ds = 0.5, steps = [];
  let time = 0;
  for (const s of seg) {
    const n = Math.max(1, Math.ceil(s.l / ds)), dl = s.l / n;
    for (let k = 0; k < n; k++) {
      const fm = (k + 0.5) / n;
      const v = Math.max(0.2, speedAt(s.a[0] + (s.b[0] - s.a[0]) * fm, s.a[2] + (s.b[2] - s.a[2]) * fm));
      steps.push(s, k / n, 1 / n, time, dl / v);
      time += dl / v;
    }
  }
  // ...y se anota una muestra cada h segundos, con h ajustado para que la vuelta dure un número entero de muestras
  // (así la última empata con la primera sin tirón)
  const S = Math.max(3, Math.round(time / h)), hh = time / S;
  const tab = new Float32Array(S * 4);
  let j = 0;
  for (let i = 0; i < S; i++) {
    const t = i * hh;
    while (j + 5 < steps.length && steps[j + 3] + steps[j + 4] <= t) j += 5;
    const s = steps[j], f = steps[j + 1] + steps[j + 2] * Math.min(1, Math.max(0, (t - steps[j + 3]) / steps[j + 4]));
    tab[i * 4] = s.a[0] + (s.b[0] - s.a[0]) * f;
    tab[i * 4 + 1] = s.a[1] + (s.b[1] - s.a[1]) * f;
    tab[i * 4 + 2] = s.a[2] + (s.b[2] - s.a[2]) * f;
    tab[i * 4 + 3] = s.ry;
  }
  return { tab, S, h: hh, T: time, length };
}

// Llena out (16 números por cabina, como instanceMatrix.array de three) con N cabinas repartidas por igual en el
// tiempo de la vuelta, en el instante t. Devuelve cuántas llenó.
export function placeCabins(table, t, N, out) {
  const { tab, S } = table;
  const pos = ((t / table.h) % S + S) % S, gap = S / N;
  for (let i = 0; i < N; i++) {
    let a = pos + i * gap;
    if (a >= S) a -= S;
    const i0 = Math.floor(a) % S, f = a - Math.floor(a), i1 = (i0 + 1) % S;
    const p = i0 * 4, q = i1 * 4;
    let dr = tab[q + 3] - tab[p + 3];
    if (dr > Math.PI) dr -= Math.PI * 2; else if (dr < -Math.PI) dr += Math.PI * 2;
    const ry = tab[p + 3] + dr * f, c = Math.cos(ry), s = Math.sin(ry);
    const o = i * 16;
    out[o] = c; out[o + 1] = 0; out[o + 2] = -s; out[o + 3] = 0;
    out[o + 4] = 0; out[o + 5] = 1; out[o + 6] = 0; out[o + 7] = 0;
    out[o + 8] = s; out[o + 9] = 0; out[o + 10] = c; out[o + 11] = 0;
    out[o + 12] = tab[p] + (tab[q] - tab[p]) * f;
    out[o + 13] = tab[p + 1] + (tab[q + 1] - tab[p + 1]) * f;
    out[o + 14] = tab[p + 2] + (tab[q + 2] - tab[p + 2]) * f;
    out[o + 15] = 1;
  }
  return N;
}

// todo junto: del par de cables y los marcos de las estaciones a la tabla lista para animar
export function cabinRoute(cables, frames = [], opts = {}) {
  const loop = cabinLoop(cables, frames);
  const table = cabinTable(loop, (x, z) => cabinSpeed(x, z, frames, opts.vLine, opts.vHall), opts.h);
  if (!table) return null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of loop) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  table.loop = loop;
  // esfera que encierra todo el circuito (con margen para el tamaño de la cabina, que cuelga bajo el cable)
  table.center = [(x0 + x1) / 2, (y0 + y1) / 2 - 2, (z0 + z1) / 2];
  table.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 8;
  return table;
}
