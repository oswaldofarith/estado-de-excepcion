// Lo que los faros alumbran. El haz (haz.js) es una lámina de luz echada en la calle: sola, la luz seguía por debajo de los
// carros y de la gente como si no estuvieran, los rodeaba y los dejaba oscuros. Aquí cada haz sabe qué tiene delante:
//  - la luz del piso llega hasta el primer obstáculo y no sigue ni por debajo ni por detrás (queda su sombra);
//  - la carrocería, las motos y las personas que están dentro del haz reciben la luz por el lado que mira a los faros.
// Sigue siendo luz falsa (ninguna luz real): en cada cuadro, por cada haz cercano, se anota en una fila de una textura
// chiquita a qué distancia choca cada uno de sus RAYOS contra lo que tiene adelante, y los materiales la leen.
import { NIGHT } from './fx.js';
import { largoAtras } from './esquiva.js';
import { traseros } from './remolques.js';
import { heightAt } from './terrain.js';
import { RAYOS, ABRE, MAX, FAROS, filas, sube } from './farosluz.js';
import { gente, cadaPersona } from './gente.js';

const LEJOS = 85; // hasta dónde del jugador
const CUANTOS = [5, 9, MAX]; // según la calidad: baja, media (celular) y alta
// ---------- cada cuadro ----------
const OB = []; let nOb = 0; // obstáculos: centro, rumbo, medio largo, medio ancho, altura y de quién es
function obst(x, z, c, s, hl, hw, y, de, flaco = 0) {
  const o = OB[nOb] || (OB[nOb] = {}); nOb++;
  o.x = x; o.z = z; o.c = c; o.s = s; o.hl = hl; o.hw = hw; o.y = y; o.de = de; o.flaco = flaco; o.R = Math.hypot(hl, hw);
}
const persona = (x, y, z) => { const r = 0.3 * gente.k; obst(x, z, 1, 0, r, r, y, null, 1); };
const ESQ = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

// anota en la fila f dónde choca cada rayo del haz B contra el obstáculo o
function choca(f, B, o) {
  const dx = o.x - B.x, dz = o.z - B.z, x = dx * B.fx + dz * B.fz, l = -dx * B.fz + dz * B.fx; // en el marco del haz
  if (x + o.R < 0 || x - o.R > B.fin || Math.abs(l) - o.R > (B.a + B.b * Math.min(B.fin, x + o.R)) * ABRE) return;
  if (Math.abs(o.y - (B.y + B.sube * x)) > 2.6) return; // va por otro nivel (un paso a desnivel)
  const c = o.c * B.fx + o.s * B.fz, s = -o.c * B.fz + o.s * B.fx; // rumbo del obstáculo visto desde el haz
  let s0 = 9, s1 = -9;
  for (const [i, j] of ESQ) {
    const px = x + c * o.hl * i - s * o.hw * j, pl = l + s * o.hl * i + c * o.hw * j;
    if (px < 0.02) { s0 = -9; s1 = 9; break; }
    const q = pl / (B.a + B.b * px); if (q < s0) s0 = q; if (q > s1) s1 = q;
  }
  const i0 = Math.max(0, Math.ceil((s0 / ABRE * 0.5 + 0.5) * RAYOS - 0.5)), i1 = Math.min(RAYOS - 1, Math.floor((s1 / ABRE * 0.5 + 0.5) * RAYOS - 0.5));
  for (let i = i0; i <= i1; i++) {
    const q = ((i + 0.5) / RAYOS * 2 - 1) * ABRE;
    // el rayo nace en (0, q·a) y avanza (1, q·b): entre qué avances está dentro de la caja
    const ox = -x, ol = q * B.a - l, ux = ox * c + ol * s, ul = -ox * s + ol * c, vx = c + q * B.b * s, vl = -s + q * B.b * c;
    let t0 = -1e9, t1 = 1e9;
    for (const [u, v, h] of [[ux, vx, o.hl], [ul, vl, o.hw]]) {
      if (Math.abs(v) < 1e-6) { if (Math.abs(u) > h) { t0 = 1e9; break; } continue; }
      const a = (-h - u) / v, b = (h - u) / v; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 > t1 || t1 < 0) continue;
    const k = (f * RAYOS + i) * 2 + o.flaco; t0 = Math.max(0, t0); if (t0 < filas[k]) filas[k] = t0;
  }
}

const cand = [];
// Se llama justo antes de dibujar, con los vehículos y la gente ya en su sitio. tier: la calidad (0, 1 o 2)
export function alumbra(traffic, player, tier = 1) {
  const noche = NIGHT.value;
  FAROS.uFarN.value = 0;
  if (noche <= 0.02) return;
  const px = player.pos.x, pz = player.pos.z, mio = player.vehicle;
  cand.length = 0;
  for (const v of traffic.vehicles) {
    const b = v.mesh && v.mesh.visible && v.mesh.userData.beam;
    if (!b || !b.visible) continue;
    const d = v === mio ? 0 : Math.hypot(v.pos.x - px, v.pos.z - pz);
    if (d < LEJOS) cand.push({ v, b, d });
  }
  if (mio && !traffic.vehicles.includes(mio)) { const b = mio.mesh.userData.beam; if (b && b.visible) cand.push({ v: mio, b, d: 0 }); }
  if (!cand.length) return;
  cand.sort((a, b) => a.d - b.d);
  const N = Math.min(CUANTOS[tier] ?? 9, cand.length), tope = cand.length > N ? cand[N].d : LEJOS; // los últimos entran y salen de a poco
  nOb = 0;
  const R = LEJOS + 34;
  for (const v of traffic.vehicles) {
    if (!v.mesh || !v.mesh.visible || Math.abs(v.pos.x - px) > R || Math.abs(v.pos.z - pz) > R) continue;
    const moto = v.t.W < 1.15;
    obst(v.pos.x, v.pos.z, Math.cos(v.heading), Math.sin(v.heading), v.t.L / 2 - 0.1, moto ? 0.24 : v.t.W / 2 - 0.08, v.y, v, moto ? 1 : 0);
    for (const r of traseros(v)) { const h = r.h ?? v.heading; obst(r.x, r.z, Math.cos(h), Math.sin(h), largoAtras(v.t) - 0.1, v.t.W / 2 - 0.08, v.y + heightAt(r.x, r.z) - heightAt(v.pos.x, v.pos.z), v); }
  }
  for (const c of traffic.multitudes || []) for (let i = 0; i < c.n; i++) {
    const h = c.owners[i], q = h && h.lp;
    if (q && Math.abs(q[0] - px) < R && Math.abs(q[2] - pz) < R) persona(q[0], q[1], q[2]);
  }
  cadaPersona((g) => { // el jugador a pie, los policías, los de las misiones
    const p = g.position;
    if (g.visible && g.parent && g.parent.isScene && Math.abs(p.x - px) < R && Math.abs(p.z - pz) < R) persona(p.x, p.y, p.z);
  });
  filas.fill(1e3, 0, N * RAYOS * 2);
  for (let f = 0; f < N; f++) {
    const { v, b, d } = cand[f], m = v.mesh, { x0, largo, hw } = b.geometry.userData, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    const bx = b.position.x, bz = b.position.z, w = hw * b.scale.z, ang = Math.tan(b.rotation.z);
    const ax = x0 + bx, piso = m.position.y + b.position.y + ang * x0; // la calle donde nace el haz
    const B = { x: m.position.x + fx * ax - fz * bz, z: m.position.z + fz * ax + fx * bz, fx, fz, a: 0.24 * w, b: 0.76 * w / largo, fin: largo * 1.35, y: piso, sube: ang + b.scale.y * 0.5 / largo };
    for (let i = 0; i < nOb; i++) if (OB[i].de !== v) choca(f, B, OB[i]);
    const peso = Math.min(1, Math.max(0, (tope - d) / 8));
    FAROS.uFarP.value[f].set(B.x, piso + (v.t.H > 2.3 ? 0.9 : 0.55), B.z, B.sube);
    FAROS.uFarD.value[f].set(fx, fz, B.a, B.b);
    FAROS.uFarK.value[f].set(largo, noche * peso, m.position.x + fx * bx - fz * bz, m.position.z + fz * bx + fx * bz);
  }
  sube();
  FAROS.uFarN.value = N;
}
export const apagaFaros = () => { FAROS.uFarN.value = 0; }; // ya dibujado: lo que se dibuje aparte (el panel) no los ve
