// Por dónde pasan los carros en cada entrada (para shots-garitas.mjs): cada calle con su sentido cerca de una portada, con
// unos 35 m antes y 35 m después, sacada de las calles de verdad. Son siempre las mismas: así se comparan dos versiones.
import fs from 'node:fs';
import { edgesNear } from '../src/graph.js';
import { cargaCalles, carriles } from './garitas.mjs';
import { ZONAS } from '../src/garitas.js';

const anda = (e) => e.drive && !e.steps, giro = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
const rumbo = (p, q) => Math.atan2(q.z - p.z, q.x - p.x);
function sigue(e, n, atras) { // la calle que sigue (o de la que viene), lo más derecho posible
  const o = e.a === n ? e.b : e.a, h = rumbo(o, n); let b = null, bd = 1.9;
  for (const f of n.edges) if (f !== e && anda(f) && (!f.oneway || (atras ? f.b : f.a) === n)) { const d = giro(h, rumbo(n, f.a === n ? f.b : f.a)); if (d < bd) { bd = d; b = f; } }
  return b;
}
export function rutas(G, medio = 35) {
  const tx = -G.oz, tz = G.ox, out = [], ya = new Set(), id = new Map(), k = (e, d) => { if (!id.has(e)) id.set(e, id.size); return id.get(e) + (d ? 'b' : 'a'); };
  const L = [];
  for (const e of edgesNear(G.x, G.z, 34)) if (anda(e)) for (const d of e.oneway ? [0] : [0, 1]) {
    const [f, t] = d ? [e.b, e.a] : [e.a, e.b], ux = (t.x - f.x) / e.len, uz = (t.z - f.z) / e.len, o = e.oneway ? 0 : Math.max(1.6, e.w * 0.25); let b = 1e9, bt = 0;
    for (let s = 0; s <= e.len; s += 0.5) { const x = f.x + ux * s - uz * o - G.x, z = f.z + uz * s + ux * o - G.z, u = x * tx + z * tz, v = x * G.ox + z * G.oz; if (Math.abs(u) < G.w / 2 + 16 && Math.abs(v) < 11) { const q = Math.abs(v) + Math.abs(u) * 0.01; if (q < b) { b = q; bt = s; } } }
    if (b < 1e9) L.push({ e, d, f, t, s: bt, b });
  }
  L.sort((p, q) => p.b - q.b || p.e.a.x - q.e.a.x || p.e.a.z - q.e.a.z || p.d - q.d);
  for (const q of L) {
    if (ya.has(k(q.e, q.d))) continue;
    const C = [[q.e, q.f, q.t]]; let l = q.s;
    while (l < medio && C.length < 40) { const [e, f] = C[0], p = sigue(e, f, true); if (!p || C.some((c) => c[0] === p)) break; C.unshift([p, p.a === f ? p.b : p.a, f]); l += p.len; }
    const ini = Math.max(1, l - medio); l = q.e.len - q.s;
    while (l < medio && C.length < 60) { const [e, , t] = C[C.length - 1], p = sigue(e, t); if (!p || C.some((c) => c[0] === p)) break; C.push([p, t, p.a === t ? p.b : p.a]); l += p.len; }
    for (const [e, f] of C) ya.add(k(e, f === e.b));
    out.push({ ini: +ini.toFixed(1), N: C.map((c) => [c[1].x, c[1].z]).concat([[C[C.length - 1][2].x, C[C.length - 1][2].z]]) });
  }
  return out;
}
export function entradas() {
  cargaCalles(); const P = JSON.parse(fs.readFileSync(new URL('../public/data/places.json', import.meta.url), 'utf8')), out = [];
  for (const [z, { g, est }] of Object.entries(ZONAS)) { const E = new Map((P[z].etapas || []).map((e) => [e.key, e])), n = {}; for (const G of P[z][g]) { const e = E.get(G.key) || {}; n[G.key] = (n[G.key] || 0) + 1; out.push({ id: `${z}:${G.key}:${n[G.key]}`, z, nom: e.n || G.key, est: est(e, G), G, R: rutas(G) }); } }
  return out;
}
export { carriles };
