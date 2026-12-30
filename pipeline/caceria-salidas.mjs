// De dónde salen las patrullas y por dónde huyes en la prueba de las persecuciones (shots-caceria.mjs): se sacan de las
// calles de verdad, siempre las mismas para un lugar, para comparar el juego de antes y el de ahora con las mismas salidas.
import fs from 'node:fs';
import { graph, addRoads, edgesNear, distToEdge } from '../src/graph.js';

export const azar = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DATOS = new URL('../public/data/', import.meta.url), man = JSON.parse(fs.readFileSync(new URL('manifest.json', DATOS)));
const C = man.chunk || man.chunkSize || 128, R = man.region || 4, listas = new Map();
export function carga(x, z, radio) {
  for (let i = Math.floor((x - radio) / C); i <= Math.floor((x + radio) / C); i++) for (let j = Math.floor((z - radio) / C); j <= Math.floor((z + radio) / C); j++) {
    const k = `${i}_${j}`; if (!(k in man.chunks)) continue;
    const r = `${Math.floor(i / R)}_${Math.floor(j / R)}`;
    if (!listas.has(r)) listas.set(r, JSON.parse(fs.readFileSync(new URL(`regions/${r}.json`, DATOS))));
    const d = listas.get(r)[k]; if (d) addRoads(k, d.roads);
  }
}
const anda = (e) => e.drive && !e.steps, calle = (e) => anda(e) && e.t !== 'service';
const orden = (l) => l.sort((p, q) => p.a.x - q.a.x || p.a.z - q.a.z || p.b.x - q.b.x || p.b.z - q.b.z);
// el punto de calle más cercano, con el rumbo de la calle
export function enCalle(x, z) {
  let b = null; for (const e of orden([...edgesNear(x, z, 120)].filter(calle))) { const q = distToEdge(e, x, z); if (!b || q.d < b.d) b = { ...q, e }; }
  return b && { x: b.px, z: b.pz, h: Math.atan2(b.e.b.z - b.e.a.z, b.e.b.x - b.e.a.x), e: b.e };
}
// n salidas repartidas alrededor, a la distancia a la que el juego hace aparecer a los que te persiguen
export function salidas(x, z, n, semilla = 7) {
  const rnd = azar(semilla), l = orden([...edgesNear(x, z, 220)].filter((e) => calle(e) && e.len > 14)).map((e) => ({ x: (e.a.x + e.b.x) / 2, z: (e.a.z + e.b.z) / 2, e })).filter((p) => { const d = Math.hypot(p.x - x, p.z - z); return d >= 120 && d <= 220; });
  const out = []; let min = 60;
  while (out.length < n && min > 8) {
    for (let k = 0; k < 200 && out.length < n; k++) { const p = l[Math.floor(rnd() * l.length)]; if (p && out.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > min)) out.push(p); }
    min *= 0.7;
  }
  return out.map((p) => { const aB = Math.hypot(p.e.b.x - x, p.e.b.z - z) < Math.hypot(p.e.a.x - x, p.e.a.z - z), [f, t] = aB ? [p.e.a, p.e.b] : [p.e.b, p.e.a]; return { x: p.x, z: p.z, h: Math.atan2(t.z - f.z, t.x - f.x) }; });
}
// una huida: calles seguidas sin repetir, respetando el sentido, de unos «largo» metros
export function huida(x, z, largo, semilla) {
  const ini = enCalle(x, z); if (!ini) return null; let mejor = null;
  for (let v = 0; v < 60; v++) {
    const rnd = azar(semilla * 131 + v), e0 = ini.e, aB = e0.oneway || rnd() < 0.5; let n = aB ? e0.b : e0.a, e = e0, l = 0, din = Math.atan2(n.z - ini.z, n.x - ini.x), recto = 0;
    const P = [[ini.x, ini.z], [n.x, n.z]], ya = new Set([e0.a, e0.b]);
    while (l < largo) {
      const op = n.edges.filter((f) => f !== e && calle(f) && (!f.oneway || f.a === n) && !ya.has(f.a === n ? f.b : f.a)); if (!op.length) break;
      let b = null, bs = 1e9; for (const f of op) { const o = f.a === n ? f.b : f.a, d = Math.abs(Math.atan2(Math.sin(Math.atan2(o.z - n.z, o.x - n.x) - din), Math.cos(Math.atan2(o.z - n.z, o.x - n.x) - din))); if (d > 2.3) continue; const s = (recto > 160 ? -d : d) + rnd() * 1.6; if (s < bs) { bs = s; b = [f, o, d]; } }
      if (!b) break; recto = b[2] > 0.6 ? 0 : recto + b[0].len; e = b[0]; din = Math.atan2(b[1].z - n.z, b[1].x - n.x); n = b[1]; ya.add(n); l += e.len; P.push([n.x, n.z]);
    }
    if (!mejor || l > mejor.l) mejor = { P, l }; if (l >= largo) break;
  }
  return mejor;
}
export const LUGARES = {
  centro: [53, -565], suburbio: [-6000, 3300], malvinas: [-2623, 4826], sinai: [-12754, -8509], guasmo: [-2100, 7700], bastion: [-9845, -10305], urdesa: [-3560, -2650], alborada: [-3000, -5900],
};
export { graph };
