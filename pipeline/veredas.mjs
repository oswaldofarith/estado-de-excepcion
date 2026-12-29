// Calles de otros archivos de región que pasan junto a las calles de cada cuadro (d.rv), para que las veredas se
// corten en la esquina aunque el cruce caiga en el borde entre dos archivos. Las del mismo archivo no hacen falta:
// el juego las junta solo (src/veredas.js, vecinasDeRegion).
//   node pipeline/veredas.mjs            (corrige public/data/regions; después de build-chunks y de despejar-calles)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { DRIVE, cajasDe, trozosCerca, anotarVecina, ladosDe } from '../src/veredas.js';

const R = 4; // cuadros por lado de cada archivo de región

// chunkAt(i, j) → datos del cuadro; keys: ['i_j', …]. Pone d.rv donde hace falta y lo quita donde no.
export function marcarVecinas(keys, chunkAt) {
  let cuadros = 0, tramos = 0;
  for (const k of keys) {
    const [i, j] = k.split('_').map(Number), d = chunkAt(i, j);
    delete d.rv;
    if (!d.roads || !d.roads.length) continue;
    const ri = Math.floor(i / R), rj = Math.floor(j / R);
    const cajas = cajasDe(d.roads), rv = [];
    if (!cajas.length) continue;
    const B = [Math.min(...cajas.map((c) => c[0])), Math.min(...cajas.map((c) => c[1])), Math.max(...cajas.map((c) => c[2])), Math.max(...cajas.map((c) => c[3]))];
    // un tramo largo está en el cuadro de su punto medio, así que su punta puede quedar a varios cuadros
    for (let a = i - 3; a <= i + 3; a++) for (let b = j - 3; b <= j + 3; b++) {
      if (Math.floor(a / R) === ri && Math.floor(b / R) === rj) continue;
      const v = chunkAt(a, b);
      if (!v || !v.roads) continue;
      const antes = a < i || (a === i && b < j);
      for (const r of v.roads) {
        if (!DRIVE.has(r.t) || r.u || r.e || !trozosCerca(r.p, r.w, [B]).length) continue;
        for (const q of trozosCerca(r.p, r.w, cajas)) rv.push(anotarVecina(q, r.w, ladosDe(r), antes));
      }
    }
    if (rv.length) { d.rv = rv; cuadros++; tramos += rv.length; }
  }
  return { cuadros, tramos };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const dir = new URL('../public/data/regions/', import.meta.url), regs = new Map();
  for (const f of readdirSync(dir)) { const txt = readFileSync(new URL(f, dir), 'utf8'); regs.set(f.slice(0, -5), { txt, reg: JSON.parse(txt) }); }
  const at = (i, j) => regs.get(`${Math.floor(i / R)}_${Math.floor(j / R)}`)?.reg[`${i}_${j}`];
  const keys = [...regs.values()].flatMap((r) => Object.keys(r.reg));
  const n = marcarVecinas(keys, at);
  let kb0 = 0, kb1 = 0, archivos = 0;
  for (const [k, { txt, reg }] of regs) { const s = JSON.stringify(reg); kb0 += txt.length; kb1 += s.length; if (s !== txt) { archivos++; writeFileSync(new URL(k + '.json', dir), s); } }
  console.log('veredas: calles vecinas de otra región', JSON.stringify({ ...n, archivos, kbAntes: Math.round(kb0 / 1024), kbDespues: Math.round(kb1 / 1024) }));
}
