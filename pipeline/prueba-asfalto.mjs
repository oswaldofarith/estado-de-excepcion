// Prueba de src/asfalto.js sin navegador: arma los detalles de un cuadro del mapa, revisa que ninguno se salga de la
// calzada, mire hacia abajo o flote, y (con un archivo de salida) guarda la malla para dibujarla desde arriba.
// Uso: node pipeline/prueba-asfalto.mjs i_j[,i_j…]|todo [calidad] [salida.json]
// «todo» recorre el mapa entero (PARTE=0/4 hace la primera cuarta parte) y solo escribe los cuadros malos y el resumen.
import fs from 'node:fs';
import { planoDeCalles, vecinasDeRegion, calzadaY, enCalzada } from '../src/veredas.js';
import { ponerAsfalto, Calcos } from '../src/asfalto.js';
import { zoneOf, tierOf } from '../src/zones.js';

// findCrossings vive en streets.js, que depende de three.js: se toma el texto de la función
const src = fs.readFileSync(new URL('../src/streets.js', import.meta.url), 'utf8');
const findCrossings = new Function('DRIVE', 'RANK', src.match(/function findCrossings[\s\S]*?\n}\n/)[0] + 'return findCrossings;')(
  (await import('../src/veredas.js')).DRIVE, eval('(' + src.match(/const RANK = ({[^}]*})/)[1] + ')'));
const man = JSON.parse(fs.readFileSync(new URL('../public/data/manifest.json', import.meta.url)));
const R = man.region || man.regionSize || 5, dir = new URL('../public/data/regions/', import.meta.url), reg = {};
for (const f of fs.readdirSync(dir)) Object.defineProperty(reg, f, { value: null });
const TODO = process.argv[2] === 'todo', [PA, PB] = (process.env.PARTE || '0/1').split('/').map(Number);
const claves = TODO ? [] : process.argv[2].split(','), q = +(process.argv[3] ?? 2), sal = [];
const buscar = (k) => { for (const f of fs.readdirSync(dir)) { const s = fs.readFileSync(new URL(f, dir), 'utf8'); if (s.includes(`"${k}":`)) { const j = JSON.parse(s); const o = j.chunks || j; if (o[k]) return o; } } return null; };
const H = process.env.LOMA ? (x, z) => 6 * Math.sin(x / 23) * Math.cos(z / 31) + 3 * Math.sin((x + z) / 11) : null; // loma inventada
// doblados: en las curvas muy cerradas la propia calzada se dobla sobre sí misma; unos pocos no se ven
let malos = 0, doblados = 0, triangulos = 0, cuadros = 0, puentes = 0;
const peor = [], total = {};
// en las curvas cerradas la calzada llega más allá de su ancho (la esquina en punta): vale si cae sobre su cinta
const enCinta = (pl, x, z) => pl.calles.some((c) => { const L = c.H || c.L, h = c.hw + 0.03; for (let i = 0; i < L.length - 1; i++) { const A = L[i], B = L[i + 1], q = [[A[0] + A[2] * h, A[1] + A[3] * h], [B[0] + B[2] * h, B[1] + B[3] * h], [B[0] - B[2] * h, B[1] - B[3] * h], [A[0] - A[2] * h, A[1] - A[3] * h]]; let d = false; for (let a = 0, b = 3; a < 4; b = a++) if (q[a][1] > z !== q[b][1] > z && x < ((q[b][0] - q[a][0]) * (z - q[a][1])) / (q[b][1] - q[a][1]) + q[a][0]) d = !d; if (d) return true; } return false; });
function prueba(k, regs) {
  const [i, j] = k.split('_').map(Number);
  if (!regs) { console.log(k, 'no está'); return; }
  const d = regs[k], ground = (d.roads || []).filter((r) => !r.u && !r.e); if (!ground.length) return;
  const pl = planoDeCalles(ground, vecinasDeRegion(regs, i, j), H);
  // lo que hace dibujarCalzadas
  const sub = (L) => { const o = [L[0]]; for (let n = 1; n < L.length; n++) { const A = L[n - 1], B = L[n], m = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 5)), l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; for (let t = 1; t < m; t++) o.push([A[0] + ((B[0] - A[0]) * t) / m, A[1] + ((B[1] - A[1]) * t) / m, -(B[1] - A[1]) / l, (B[0] - A[0]) / l]); o.push(B); } return o; };
  for (const c of pl.calles) if (c.prop) c.H = H ? sub(c.L) : c.L;
  const b = new Calcos(), t0 = performance.now();
  const cx = i * 200 + 100, cz = j * 200 + 100, nivel = () => { const t = process.env.TIER || (cx < -4800 && cz > 1800 ? 'popular' : 'centro'); return { tier: t, zona: t }; };
  const n = ponerAsfalto(b, { plano: pl, cruces: findCrossings(ground), hfn: H, calidad: q, nivel });
  const ms = performance.now() - t0;
  let fuera = 0, abajo = 0, nan = 0;
  for (let v = 0; v < b.count; v++) { const x = b.pos[v * 3], z = b.pos[v * 3 + 2]; if (!Number.isFinite(x + z + b.pos[v * 3 + 1] + b.uv[v * 2] + b.uv[v * 2 + 1] + b.col[v * 4 + 3])) nan++; else if (!enCalzada(pl, x, z, 0.06) && !enCinta(pl, x, z)) fuera++; }
  for (let t = 0; t < b.idx.length; t += 3) { const [A, B, C] = [b.idx[t] * 3, b.idx[t + 1] * 3, b.idx[t + 2] * 3], p = b.pos; const ny = (p[B + 2] - p[A + 2]) * (p[C] - p[A]) - (p[B] - p[A]) * (p[C + 2] - p[A + 2]); if (ny < -1e-5) abajo++; }
  malos += fuera + nan; doblados += abajo; triangulos += b.idx.length / 3; cuadros++; puentes += ground.filter((r) => r.b).length;
  for (const c in n) total[c] = (total[c] || 0) + n[c];
  peor.push([b.idx.length / 3, k, +ms.toFixed(1)]);
  if (TODO && !(fuera + nan)) return;
  console.log(k, 'calles', ground.length, 'triángulos', b.idx.length / 3, 'vértices', b.count, 'ms', ms.toFixed(1), 'fuera', fuera, 'abajo', abajo, 'nan', nan, JSON.stringify(n));
  if (!TODO) sal.push({ k, calcos: { pos: b.pos.map((v) => +v.toFixed(3)), col: b.col, uv: b.uv, idx: b.idx }, calles: pl.calles.filter((c) => c.prop).map((c) => ({ L: c.L.map((p) => p.slice(0, 4)), hw: c.hw, n: c.r.n, y: calzadaY(c.r) })) });
}
for (const k of claves) prueba(k, buscar(k));
if (TODO) {
  fs.readdirSync(dir).forEach((f, n) => { if (n % PB !== PA || !f.endsWith('.json')) return; const j = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')), o = j.chunks || j; for (const k in o) if (/^-?\d+_-?\d+$/.test(k)) prueba(k, o); });
  peor.sort((a, b) => b[0] - a[0]);
  console.log('cuadros', cuadros, 'puentes', puentes, 'malos', malos, 'doblados', doblados, 'de', triangulos, 'media', Math.round(peor.reduce((a, p) => a + p[0], 0) / peor.length), 'ms máx', Math.max(...peor.map((p) => p[2])), 'peores', JSON.stringify(peor.slice(0, 6)), JSON.stringify(total));
}
if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify(sal));
if (malos || doblados > triangulos * 0.001 + 3) process.exitCode = 1;
