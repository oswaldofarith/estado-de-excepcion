// Acomoda los pasos a desnivel con lo que tienen debajo y alrededor (elevated.json y las regiones ya armadas):
//  1. quita los pasos que en el mapa llevan a un sitio que en el juego no existe (las rampas a la azotea de un
//     parqueadero) y deja a ras de agua el arranque del Primer Puente Perimetral, como su calzada gemela;
//  2. une arriba las rampas que nacen o mueren en otra vía elevada (antes bajaban al suelo justo debajo de ella);
//  3. recorta las casas que atraviesan una losa;
//  4. corta las calles que se meten en el agua sin ser puente, en los sitios vistos en el recorrido;
//  5. escoge dónde va cada columna para que ninguna caiga en el carril de la calle de abajo.
// Va después de build-terrain.mjs y partir-largos.mjs, y antes de veredas.mjs. Se puede correr otra vez: da lo mismo.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { loadTerrain } from './terrain-node.mjs';
import { perfilPaso } from '../src/pasoperfil.js';

const OUT = new URL('../public/data/', import.meta.url);
const EL = new URL('elevated.json', OUT);
const { heightAt } = loadTerrain(OUT);
const data = JSON.parse(readFileSync(EL));
const water = JSON.parse(readFileSync(new URL('water.json', OUT)));
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const C = 200, r1 = (v) => Math.round(v * 10) / 10, st = { quitados: 0, unidas: 0, casas: 0, cortadas: 0 };

// --- regiones, a pedido ---
const regs = new Map();
const region = (i, j) => {
  const k = `${Math.floor(i / 4)}_${Math.floor(j / 4)}`;
  if (!regs.has(k)) { const f = new URL(`regions/${k}.json`, OUT); regs.set(k, { f, d: existsSync(f) ? JSON.parse(readFileSync(f)) : null, tocada: false }); }
  return regs.get(k);
};
function* cuadros(x, z, r) {
  for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
    const R = region(i, j), c = R.d && R.d[`${i}_${j}`];
    if (c) yield { c, R };
  }
}
const cerca = (ax, az, bx, bz, d) => Math.hypot(ax - bx, az - bz) < d;

// --- geometría de una vía ---
const via = (d) => {
  const pts = [], s = [0];
  for (let i = 0; i < d.p.length; i += 2) pts.push([d.p[i], d.p[i + 1]]);
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = s[s.length - 1];
  return { d, pts, s, L, hw: d.w / 2 + 0.8, ...perfilPaso(d, L) };
};
const en = (p, q) => {
  let i = 0;
  while (i < p.s.length - 2 && p.s[i + 1] < q) i++;
  const l = p.s[i + 1] - p.s[i] || 1, t = (q - p.s[i]) / l, [x1, z1] = p.pts[i], [x2, z2] = p.pts[i + 1];
  return { x: x1 + (x2 - x1) * t, z: z1 + (z2 - z1) * t, tx: (x2 - x1) / l, tz: (z2 - z1) / l };
};
const proy = (p, x, z) => {
  let B = { d: Infinity, s: 0 };
  for (let i = 0; i < p.pts.length - 1; i++) {
    const [x1, z1] = p.pts[i], [x2, z2] = p.pts[i + 1], dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t);
    if (d < B.d) B = { d, s: p.s[i] + t * Math.sqrt(l2) };
  }
  return B;
};

// ---------- 1. pasos que sobran ----------
const O = data.overpasses;
const busca = (x, z) => O.findIndex((o) => cerca(o.p[0], o.p[1], x, z, 2));
for (const [x, z] of [[-4616.2, -2951.8], null, [-3047.5, 5216.4]].filter(Boolean)) {
  const k = busca(x, z);
  if (k >= 0) { O.splice(k, 1); st.quitados++; }
}
{ // la segunda rampa al mismo parqueadero (av. del Bombero)
  const k = O.findIndex((o) => cerca(o.p[o.p.length - 2], o.p[o.p.length - 1], -4563.8, -2967, 3));
  if (k >= 0) { O.splice(k, 1); st.quitados++; }
}
const dentroDe = (r, x, z, d) => { for (let i = 0; i < r.p.length; i += 2) if (!cerca(r.p[i], r.p[i + 1], x, z, d)) return false; return true; };
for (const { c, R } of cuadros(-4580, -2965, 60)) {
  const n = c.roads.length;
  c.roads = c.roads.filter((r) => !(r.e && dentroDe(r, -4580, -2965, 75)));
  if (c.roads.length !== n) R.tocada = true;
}
for (const { c, R } of cuadros(-3100, 5225, 60)) for (const r of c.roads) {
  if (r.t !== 'trunk') continue;
  if (r.e && cerca(r.p[0], r.p[1], -3107.1, 5222.2, 2)) { delete r.e; r.b = 1; r.br = 1; R.tocada = true; }
  // el tramo que llega: angostado a carriles laterales de la rampa, vuelve a su ancho
  if (!r.e && r.w < 11 && cerca(r.p[r.p.length - 2], r.p[r.p.length - 1], -3107.1, 5222.2, 2)) { r.w = 11.6; R.tocada = true; }
}

// ---------- 2. rampas que se unen arriba ----------
// La Puntilla: el lazo vuelve sobre sí mismo, así que se queda arriba todo el recorrido
{ const o = O[busca(2057.4, -4428.8)]; if (o) o.j = [null, o.H]; }
// y donde sale del lazo la esquina es de casi 90 grados en una vía angosta: la baranda de adentro se metía en la calzada y
// los carros se trababan. Va en curva, y la punta del lazo sigue derecho hasta donde termina la curva
{
  const o = O[busca(2057.4, -4428.8)], k = o ? o.p.findIndex((v, i) => i > 1 && i % 2 === 0 && i < o.p.length - 4 && cerca(v, o.p[i + 1], 2152.8, -4496.3, 0.2)) : -1;
  if (k > 0) {
    const [x, z] = [o.p[k], o.p[k + 1]], t = 6, uni = (i) => { const dx = o.p[i] - x, dz = o.p[i + 1] - z, l = Math.hypot(dx, dz); return [dx / l, dz / l]; };
    const a = uni(k - 2), b = uni(k + 2), m = Math.acos(a[0] * b[0] + a[1] * b[1]) / 2, R = t * Math.tan(m), lb = Math.hypot(a[0] + b[0], a[1] + b[1]);
    const cx = x + ((a[0] + b[0]) / lb) * (R / Math.sin(m)), cz = z + ((a[1] + b[1]) / lb) * (R / Math.sin(m)), arco = [];
    const h0 = Math.atan2(z + a[1] * t - cz, x + a[0] * t - cx), h1 = Math.atan2(z + b[1] * t - cz, x + b[0] * t - cx), g = Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0));
    for (let i = 0; i <= 6; i++) arco.push(r1(cx + R * Math.cos(h0 + (g * i) / 6)), r1(cz + R * Math.sin(h0 + (g * i) / 6)));
    const L0 = via(o).L; o.p.splice(k, 2, ...arco); o.p.push(r1(x + b[0] * t), r1(z + b[1] * t));
    const d = via(o).L - L0; o.s1 = r1(o.s1 + d); if (o.r) o.r = [o.r[0], o.r[1], r1(o.r[2] + d), r1(o.r[3] + d)];
  }
}
// Raúl Gómez Lince: dos puentes seguidos en la misma curva; uno termina de bajar donde el otro empieza a subir
{
  const a = O[busca(-3183.8, -4764.4)], b = O[busca(-3260.2, -4711.2)];
  if (a) a.r = [5, 60, 76, 119];
  if (b) b.r = [18, 61, 87.9, 142.9];
}
// la salida del puente Guasamda a la autopista Narcisa de Jesús subía encima del carril derecho: ahora empieza a subir
// donde ya se separó de la calzada
{ const o = O[busca(431.5, -7218.7)]; if (o) { o.s0 = 100; o.r = [130, 215, 311.3, 401.3]; } }
{
  const P = O.map(via), pares = [];
  P.forEach((p, k) => {
    for (const fin of [0, 1]) {
      const [x, z] = p.pts[fin ? p.pts.length - 1 : 0];
      P.forEach((o, m) => {
        if (m === k) return;
        const q = proy(o, x, z);
        // punta con punta queda a nivel de la calle: ahí llega otra vía por el suelo
        const punta = q.s < 1 || q.s > o.L - 1;
        if (q.d < 0.5 && !punta && (o.prof(q.s) > 5 || (o.d.j && o.d.j[0] != null && q.s < 60 && o.H > 5))) pares.push([k, fin, m, q.s]);
      });
    }
  });
  // Juan Tanca Marengo y Flavio Alfaro: el terraplén entre los dos viaductos también va arriba
  const jt = P.findIndex((p) => cerca(...p.pts[p.pts.length - 1], -5706.4, -5736.4, 2)), fa = P.findIndex((p) => cerca(...p.pts[0], -5662.3, -5727.6, 2));
  if (jt >= 0 && fa >= 0) {
    if (!pares.some((q) => q[0] === jt && q[1] === 1)) pares.push([jt, 1, fa, proy(P[fa], ...P[jt].pts[P[jt].pts.length - 1]).s]);
    if (!pares.some((q) => q[0] === fa && q[1] === 0)) pares.push([fa, 0, jt, proy(P[jt], ...P[fa].pts[0]).s]);
    for (const { c, R } of cuadros(-5684, -5732, 30)) for (const r of c.roads) if (!r.e && r.n === 'Viaducto Flavio Alfaro' && dentroDe(r, -5684, -5732, 30)) { r.e = 1; R.tocada = true; }
  }
  for (const [k, fin] of pares) { const o = O[k]; o.j = o.j || [null, null]; o.j[fin] = o.H; }
  for (let v = 0; v < 2; v++) for (const [k, fin, m, s] of pares) O[k].j[fin] = Math.round(via(O[m]).prof(s) * 100) / 100;
  st.unidas = pares.length;
}
{ // José Julián Coronel y Loja son un solo puente: se tocan en la mitad, sobre la salida del túnel del Carmen
  const a = O.find((o) => cerca(o.p[0], o.p[1], 111.6, -892.2, 1)), b = O.find((o) => cerca(o.p[o.p.length - 2], o.p[o.p.length - 1], 111.6, -892.2, 1));
  if (a && b) { a.j = [a.H, null]; b.j = [null, b.H]; }
  // Boyacá llegaba al puente por una rampa que aquí no existe: ahora se une a la avenida de abajo
  for (const { c, R } of cuadros(120, -895, 30)) {
    const n = c.roads.length;
    c.roads = c.roads.filter((r) => !(r.t === 'residential' && r.b && cerca(r.p[r.p.length - 2], r.p[r.p.length - 1], 111.6, -892.2, 1)));
    if (c.roads.length === n) continue;
    R.tocada = true;
    for (const r of c.roads) if (r.t === 'residential' && r.b && cerca(r.p[0], r.p[1], 126.3, -907.2, 1)) { delete r.b; r.p = [126.3, -907.2, 132.4, -895]; }
    for (const r of c.roads) if (r.t === 'primary' && !r.u && r.p.length === 4 && cerca(r.p[0], r.p[1], 133.9, -906.7, 1)) r.p.splice(2, 0, 132.4, -895);
  }
}
const V = O.map(via);

// ---------- 3. casas que atraviesan una losa ----------
const area = (p) => { let a = 0; for (let i = 0, n = p.length / 2; i < n; i++) { const j = (i + 1) % n; a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; } return Math.abs(a / 2); };
// el pedazo del polígono que queda del lado (nx, nz)·p > c
const corta = (p, nx, nz, c) => {
  const o = [], n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1], da = ax * nx + az * nz - c, db = bx * nx + bz * nz - c;
    if (da >= 0) o.push(ax, az);
    if (da >= 0 !== db >= 0) { const t = da / (da - db); o.push(r1(ax + (bx - ax) * t), r1(az + (bz - az) * t)); }
  }
  return o;
};
const vistos = [];
for (const p of V) for (let s = p.sA; s <= p.sB; s += 4) {
  const q = en(p, s), lift = p.prof(s), M = p.hw + 0.4;
  if (lift < 1) continue;
  for (const { c, R } of cuadros(q.x, q.z, 60)) {
    for (const b of c.buildings || []) {
      const h = b.h ?? (b.l ? b.l * 3.2 : 6);
      if (b.b || h < lift - 1) continue;
      // de qué lado queda el centro de la casa
      let cx = 0, cz = 0, x0 = 1e9, x1 = -1e9, a0 = 1e9, a1 = -1e9; const n = b.p.length / 2;
      for (let i = 0; i < n; i++) {
        const dx = b.p[i * 2] - q.x, dz = b.p[i * 2 + 1] - q.z, l = -dx * q.tz + dz * q.tx, a = dx * q.tx + dz * q.tz;
        cx += b.p[i * 2] / n; cz += b.p[i * 2 + 1] / n; x0 = Math.min(x0, l); x1 = Math.max(x1, l); a0 = Math.min(a0, a); a1 = Math.max(a1, a);
      }
      if (a0 > 2 || a1 < -2 || x0 > M || x1 < -M) continue;
      // de verdad pisa la losa: el pedazo de la casa que cae en este tramo de vía
      const l0 = q.x * -q.tz + q.z * q.tx, s0 = q.x * q.tx + q.z * q.tz;
      const trozo = corta(corta(corta(corta(b.p, -q.tz, q.tx, l0 - M), q.tz, -q.tx, -l0 - M), q.tx, q.tz, s0 - 2), -q.tx, -q.tz, -s0 - 2);
      if (trozo.length < 6 || area(trozo) < 1) continue;
      const sd = (cx - q.x) * -q.tz + (cz - q.z) * q.tx >= 0 ? 1 : -1, nx = -q.tz * sd, nz = q.tx * sd;
      const antes = area(b.p), np = corta(b.p, nx, nz, q.x * nx + q.z * nz + M);
      if (np.length < 6 || area(np) < 12) { c.buildings = c.buildings.filter((o) => o !== b); vistos.push(`${b.n || 'casa'} (${cx | 0},${cz | 0}) fuera`); } else {
        if (antes - area(np) < 2) continue;
        b.p = np; vistos.push(`${b.n || 'casa'} (${cx | 0},${cz | 0}) ${antes | 0}->${area(np) | 0} m2`);
      }
      st.casas++; R.tocada = true;
    }
  }
}

// ---------- 4. calles que se meten en el agua ----------
const dentro = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const moja = (x, z) => water.some((w) => dentro(x, z, w.p));
for (const [x, z] of [[-5866, 730], [-1592, 10262], [-1543, 10296], [-290, 3385], [-290, 3572], [-2830, 7492]]) for (const { c, R } of cuadros(x, z, 70)) {
  const nuevas = [];
  for (const r of c.roads) {
    let cerquita = false;
    for (let i = 0; i < r.p.length; i += 2) if (cerca(r.p[i], r.p[i + 1], x, z, 70)) cerquita = true;
    if (!cerquita || r.b || r.e || r.u || !DRIVE.has(r.t)) { nuevas.push(r); continue; }
    // se queda con los pedazos secos (la calle termina 3 m antes de la orilla)
    let tramo = [], mojada = false; const out = [];
    const cierra = () => { if (tramo.length >= 4) out.push(tramo); tramo = []; };
    for (let i = 0; i < r.p.length - 2; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L));
      for (let k = 0; k <= n; k++) {
        const px = ax + ((bx - ax) * k) / n, pz = az + ((bz - az) * k) / n;
        const agua = moja(px, pz) || [0, 1, 2, 3].some((a) => moja(px + 3 * Math.cos((a * Math.PI) / 2), pz + 3 * Math.sin((a * Math.PI) / 2)));
        if (agua) { mojada = true; if (tramo.length) { tramo.push(r1(ax + ((bx - ax) * Math.max(0, k - 1)) / n), r1(az + ((bz - az) * Math.max(0, k - 1)) / n)); cierra(); } } else if (!tramo.length || k === n) tramo.push(r1(px), r1(pz));
      }
    }
    cierra();
    if (!mojada) { nuevas.push(r); continue; }
    st.cortadas++; R.tocada = true;
    for (const p of out) {
      const q = p.filter((v, i) => i < 2 || i % 2 || true); let l = 0;
      for (let i = 0; i < q.length - 2; i += 2) l += Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]);
      if (l > 8) { const { f, ...resto } = r; nuevas.push({ ...resto, p: q }); }
    }
  }
  c.roads = nuevas;
}

// ---------- 5. columnas ----------
const T = (data.tunnels || []).map((d) => ({ ...via({ ...d, s0: 0, s1: 0, H: 0 }), hw: d.w / 2 + 1.5 }));
const segs = (p) => { // calzadas cerca de esta vía
  const v = new Map();
  for (let s = 0; s <= p.L; s += 40) { const q = en(p, s); for (const { c } of cuadros(q.x, q.z, 40)) for (const r of c.roads) if (DRIVE.has(r.t) && !r.e && !r.u) v.set(r, r); }
  return [...v.values()];
};
// ¿una caja de medio largo 0.8 y medio ancho m, centrada en (x,z), pisa una calzada o una losa más baja?
const pisa = (p, x, z, tx, tz, m, y, calles, l = 0.8) => {
  for (let a = -1; a <= 1; a++) for (let k = Math.max(1, Math.ceil(m / 0.8)), b = -k; b <= k; b++) {
    const px = x + tx * a * l - tz * ((b / k) * m), pz = z + tz * a * l + tx * ((b / k) * m);
    for (const r of calles) {
      const h = r.w / 2 + 0.35;
      for (let i = 0; i < r.p.length - 2; i += 2) {
        const ax = r.p[i], az = r.p[i + 1], dx = r.p[i + 2] - ax, dz = r.p[i + 3] - az;
        if (px < Math.min(ax, ax + dx) - h || px > Math.max(ax, ax + dx) + h || pz < Math.min(az, az + dz) - h || pz > Math.max(az, az + dz) + h) continue;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(px - ax - dx * t, pz - az - dz * t) < h) return true;
      }
    }
    for (const o of V) {
      if (o === p || px < o.x0 || px > o.x1 || pz < o.z0 || pz > o.z1) continue;
      const q = proy(o, px, pz);
      if (q.d < o.hw + 0.4 && q.s >= o.sA && q.s <= o.sB && heightAt(px, pz) + o.prof(q.s) < y - 1.5) return true;
    }
    for (const o of T) { if (px < o.x0 || px > o.x1 || pz < o.z0 || pz > o.z1) continue; const q = proy(o, px, pz); if (q.d < o.hw && (q.s < 45 || q.s > o.L - 45)) return true; }
  }
  return false;
};
for (const o of [...V, ...T]) { o.x0 = Math.min(...o.pts.map((q) => q[0])) - 10; o.x1 = Math.max(...o.pts.map((q) => q[0])) + 10; o.z0 = Math.min(...o.pts.map((q) => q[1])) - 10; o.z1 = Math.max(...o.pts.map((q) => q[1])) + 10; }
let total = 0, apretadas = 0, luz = 0; const largas = [];
for (const p of V) {
  const calles = segs(p), w = p.d.w, col = [];
  const opciones = (s) => { // las formas que caben en ese punto, de la mejor a la peor: [costo, tipo, a, b]
    const q = en(p, s), y = heightAt(q.x, q.z) + p.prof(s);
    const libre = (o, m, l) => !pisa(p, q.x - q.tz * o, q.z + q.tx * o, q.tx, q.tz, m, y, calles, l);
    if (libre(0, w * 0.275)) return [0, 0, 0, r1(w * 0.55)];
    if (libre(0, 0.8)) return [2, 0, 0, 1.6];
    for (const o of [0.12, 0.22, 0.32, 0.42, 0.5]) for (const sd of [1, -1]) if (libre(sd * o * w, 0.8)) return [4, 0, r1(sd * o * w), 1.6];
    for (let o = 0; o <= w * 0.5; o += 0.5) for (const sd of [1, -1]) if (libre(sd * o, 0.55, 0.55)) return [6, 0, r1(sd * o), 1.1];
    const lado = (sd) => { for (let o = w / 2 - 0.6; o <= w / 2 + 14; o += 0.8) if (libre(sd * o, 0.65)) return sd * o; return null; };
    const a = lado(-1), b = a === null ? null : lado(1);
    if (b === null) return null;
    return [5 + (Math.abs(a) + Math.abs(b) - w) * 0.8, 1, r1(a), r1(b)];
  };
  const alto = [];
  for (let s = Math.ceil(p.sA); s <= p.sB; s++) if (p.prof(s) > 3) alto.push(s);
  if (alto.length) {
    // con programación hacia atrás sale el reparto más parejo: luces de unos 18 m, nunca más de 42 si se puede
    const ini = alto[0], fin = alto[alto.length - 1], op = new Map();
    for (let s = ini; s <= fin; s++) { const o = opciones(s); if (o) op.set(s, o); }
    const luzC = (l) => (l < 10 ? 1e3 : Math.abs(l - 18) * 0.35 + (l > 30 ? (l - 30) * 1.5 : 0) + (l > 42 ? 40 : 0));
    const K = [...op.keys()], mejor = new Map(); let cierre = [Infinity, null];
    for (const s of K) {
      let m = [(s - ini) * 0.6, null];
      for (const t of K) { if (t >= s) break; const k = mejor.get(t)[0] + luzC(s - t); if (k < m[0]) m = [k, t]; }
      mejor.set(s, [m[0] + op.get(s)[0], m[1]]);
      const c = mejor.get(s)[0] + (fin - s) * 0.6;
      if (c < cierre[0]) cierre = [c, s];
    }
    for (let s = cierre[1]; s !== null; s = mejor.get(s)[1]) col.unshift([s, ...op.get(s).slice(1)]);
    let ant = ini;
    for (const c of [...col.map((v) => v[0]), fin]) { const l = c - ant; if (l > luz) luz = l; if (l > 45) largas.push(`${p.d.n || 'rampa'} (${en(p, ant).x | 0},${en(p, ant).z | 0}) ${l} m`); ant = c; }
    apretadas += col.filter((v) => v[1] === 1).length;
  }
  p.d.c = col; total += col.length;
}

for (const R of regs.values()) if (R.tocada) writeFileSync(R.f, JSON.stringify(R.d));
writeFileSync(EL, JSON.stringify(data));
console.log(`pasos: ${st.quitados} quitados, ${st.unidas} puntas unidas arriba, ${st.casas} casas recortadas (${vistos.join('; ')}), ${st.cortadas} calles cortadas en la orilla`);
console.log(`columnas: ${total}, ${apretadas} con viga entre dos pilares; la luz más larga ${luz} m; ${largas.length} de más de 45 m: ${largas.join('; ')}`);
