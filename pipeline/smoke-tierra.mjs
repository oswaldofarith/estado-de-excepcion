// Pruebas de la forma de los caminos de tierra (src/tierra.js) con todo el mapa. node pipeline/smoke-tierra.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { Tierra, ponerTierra, esTierra, sueloDibujado, redondear } from '../src/tierra.js';
import { planoDeCalles } from '../src/veredas.js';

let mal = 0;
const ok = (c, t) => { if (!c) { mal++; console.error('MAL', t); } };
const loma = (x, z) => 14 * Math.sin(x * 0.02) * Math.cos(z * 0.017) + 1.5 * Math.sin(x * 0.11 + z * 0.07);
let km = 0, cuadros = 0, verts = 0, tris = 0, matas = 0, maxV = 0, tMax = 0, tT = 0, junto = 0;
const dir = new URL('../public/data/regions/', import.meta.url);
for (const f of readdirSync(dir)) for (const d of Object.values(JSON.parse(readFileSync(new URL(f, dir))))) {
  const ground = (d.roads || []).filter((r) => !r.u && !r.e), cam = ground.filter(esTierra);
  if (!cam.length) continue;
  cuadros++;
  for (const r of cam) for (let i = 2; i < r.p.length; i += 2) km += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]) / 1000;
  for (const H of [null, loma]) {
    const plano = planoDeCalles(ground, [], H), t0 = performance.now(), t = ponerTierra(new Tierra(), cam, plano, H), dt = performance.now() - t0;
    tMax = Math.max(tMax, dt); tT += dt;
    ok(t.pos.every(Number.isFinite) && t.nor.every(Number.isFinite) && t.dat.every(Number.isFinite) && t.uv.every(Number.isFinite), 'números ' + f);
    ok(t.idx.every((i) => i < t.count), 'índices ' + f);
    // todos los triángulos miran hacia arriba (salvo pliegues chicos por dentro de una curva cerrada)
    let abajo = 0, area = 0;
    for (let i = 0; i < t.idx.length; i += 3) {
      const [a, b, c] = [t.idx[i] * 3, t.idx[i + 1] * 3, t.idx[i + 2] * 3], P = t.pos;
      const ny = (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]);
      if (ny < 0) abajo -= ny; area += Math.abs(ny);
    }
    ok(abajo <= area * 0.03 + 0.5, `pliegues ${f} ${abajo.toFixed(1)} de ${area.toFixed(1)}`);
    if (!H) { verts += t.count; tris += t.idx.length / 3; matas += t.matas.length; maxV = Math.max(maxV, t.count + t.matas.length * 18); }
    if (t.pos.some((y, i) => i % 3 === 1 && !H && y > 0.15)) junto++;
  }
}
// en una loma la cinta nunca queda debajo del suelo que se dibuja
{
  const p = []; for (let i = 0; i < 12; i++) p.push(i * 17, 30 * Math.sin(i * 0.9));
  const t = ponerTierra(new Tierra(), [{ t: 'track', w: 4, p }], { calles: [] }, loma), g = sueloDibujado(loma);
  let peor = 9;
  for (let i = 0; i < t.idx.length; i += 3) for (const [a, b, c] of [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.7, 0.2, 0.1]]) {
    const q = [0, 1, 2].map((k) => a * t.pos[t.idx[i] * 3 + k] + b * t.pos[t.idx[i + 1] * 3 + k] + c * t.pos[t.idx[i + 2] * 3 + k]);
    peor = Math.min(peor, q[1] - g(q[0], q[2]));
  }
  console.log('separación mínima con el suelo de la loma:', peor.toFixed(3), 'm');
  ok(peor > 0.0, 'el suelo asoma');
}
ok(redondear([0, 0, 20, 0, 20, 20]).length > 6, 'esquina redonda');
console.log(`${km.toFixed(1)} km en ${cuadros} cuadros; vértices ${verts}, triángulos ${tris}, matas ${matas}; el cuadro más cargado ${maxV} vértices; ${junto} suben a una vereda; ${(tT / cuadros / 2).toFixed(1)} ms por cuadro, el peor ${tMax.toFixed(0)}`);
process.exit(mal ? 1 : 0);
