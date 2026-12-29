// Calles de un solo tramo muy largo (el Puente de la Unidad Nacional tiene uno de casi 2 km): cada tramo se guarda
// en el cuadro de su punto medio, así que al llegar por una punta ese cuadro todavía no estaba cargado y no se veía
// ni calzada ni baranda hasta estar a la mitad. Aquí se parten en pedazos cortos, cada uno en su cuadro. La línea, el
// ancho y el sentido quedan igual; los campos de los tráileres (r.f, carga.mjs) se reparten por distancia.
//   node pipeline/partir-largos.mjs      (después de build-chunks; al final hay que correr pipeline/veredas.mjs)
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';

const LARGO = 250, PEDAZO = 150, R = 4;
const SIN = new Set(['runway', 'taxiway']); // las pistas se dibujan enteras
const r1 = (v) => Math.round(v * 10) / 10;

// parte los tramos largos de una calle: lista de calles nuevas (la primera conserva los tramos de antes)
export function partir(r) {
  const p = r.p, nv = r.f ? r.f.length / (p.length / 2) : 0;
  let hay = false;
  for (let i = 0; i < p.length - 2 && !hay; i += 2) hay = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) > LARGO;
  if (!hay) return null;
  const { p: _p, f: _f, ...resto } = r, out = [];
  const F = (i) => (nv ? r.f.slice(i * nv, i * nv + nv) : []);
  const mete = (P, f) => { const { t, w, ...q } = resto; const o = { t, w, p: P, ...q }; if (f.some((v) => v >= 0)) o.f = f; out.push(o); };
  let cur = null, cf = null;
  for (let i = 0; i < p.length / 2 - 1; i++) {
    const ax = p[i * 2], az = p[i * 2 + 1], bx = p[i * 2 + 2], bz = p[i * 2 + 3], d = Math.hypot(bx - ax, bz - az), fa = F(i), fb = F(i + 1);
    if (d <= LARGO) {
      if (!cur) { cur = [ax, az]; cf = [...fa]; }
      cur.push(bx, bz); cf.push(...fb);
      continue;
    }
    if (cur) { mete(cur, cf); cur = null; }
    const n = Math.ceil(d / PEDAZO), ruta = nv && fa.some((v) => v >= 0) && fb.some((v) => v >= 0);
    const en = (k) => {
      if (k === 0) return [ax, az, fa];
      if (k === n) return [bx, bz, fb];
      const t = k / n, f = fa.map((a, c) => {
        const b = fb[c];
        if (!ruta || a < 0 || b < 0) return -1;
        return Math.round((r.o ? b + d * (1 - t) : a + (b - a) * t) * 10) / 10;
      });
      return [r1(ax + (bx - ax) * t), r1(az + (bz - az) * t), f];
    };
    for (let k = 0; k < n; k++) { const A = en(k), B = en(k + 1); mete([A[0], A[1], B[0], B[1]], [...A[2], ...B[2]]); }
  }
  if (cur) mete(cur, cf);
  return out;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const OUT = new URL('../public/data/', import.meta.url), dir = new URL('regions/', OUT);
  const man = JSON.parse(readFileSync(new URL('manifest.json', OUT), 'utf8')), C = man.chunk, regs = new Map(), toca = new Set();
  for (const f of readdirSync(dir)) regs.set(f.slice(0, -5), JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
  const cuadro = (i, j) => {
    const g = `${Math.floor(i / R)}_${Math.floor(j / R)}`, k = `${i}_${j}`;
    if (!regs.has(g)) regs.set(g, {});
    toca.add(g);
    const reg = regs.get(g);
    return (reg[k] ||= { roads: [], buildings: [], areas: [], trees: [], monte: 1 });
  };
  let calles = 0, pedazos = 0, nuevos = 0;
  for (const reg of [...regs.values()]) for (const k of Object.keys(reg)) {
    const [i, j] = k.split('_').map(Number), c = reg[k], quedan = [];
    for (const r of c.roads) {
      const l = r.u || r.e || SIN.has(r.t) ? null : partir(r);
      if (!l) { quedan.push(r); continue; }
      calles++; toca.add(`${Math.floor(i / R)}_${Math.floor(j / R)}`);
      for (const q of l) {
        // los pedazos con los tramos cortos de antes siguen en su cuadro; los nuevos van al de su punto medio
        const largo = q.p.length === 4, a = largo ? Math.floor((q.p[0] + q.p[2]) / 2 / C) : i, b = largo ? Math.floor((q.p[1] + q.p[3]) / 2 / C) : j;
        pedazos++;
        if (a === i && b === j) { quedan.push(q); continue; }
        if (!man.chunks[`${a}_${b}`]) nuevos++;
        const d = cuadro(a, b);
        (d.roads).push(q);
        man.chunks[`${a}_${b}`] = [d.buildings.length, d.roads.length];
      }
    }
    c.roads.length = 0; c.roads.push(...quedan);
    if (man.chunks[k]) man.chunks[k] = [c.buildings.length, c.roads.length];
  }
  for (const [g, reg] of regs) for (const k in reg) man.chunks[k] = [reg[k].buildings.length, reg[k].roads.length];
  for (const g of toca) writeFileSync(new URL(g + '.json', dir), JSON.stringify(regs.get(g)));
  writeFileSync(new URL('manifest.json', OUT), JSON.stringify(man));
  console.log('tramos largos:', JSON.stringify({ calles, pedazos, cuadrosNuevos: nuevos, archivos: toca.size }));
}
