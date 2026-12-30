// El piso que se pisa: la altura de lo que está dibujado bajo un punto (acera con su bordillo, calzada,
// parterre, escalón, muelle, terreno), no solo la del terreno. Así los pies del protagonista se apoyan en
// la vereda, suben un escalón o bajan a la calle en vez de hundirse o flotar.
//
// Cada chunk marca sus mallas pisables (world.js: suelo, calles, adoquines y escalinatas). La primera vez
// que el jugador anda cerca, se arma un índice de sus triángulos que miran hacia arriba en celdas de 2 m,
// repartido en varios cuadros para no trabar el juego. Mientras no esté listo, vale el terreno, como antes.
import { heightAt } from './terrain.js';
import { pisoAnden } from './anden.js';
import { casas, casaEn, pisoCarro } from './interior.js';

const CS = 2; // celda del índice (m)
const MAX_UP = 0.42; // lo más alto que se sube de un paso (bordillo 0,18; parterre 0,24; muelle 0,35)
const BUDGET = 8000; // triángulos por cuadro al armar un índice
const BIG = 400; // triángulos que tocan más celdas que esto van a una lista aparte (el suelo de un chunk plano)

let world = null;
const idx = new Map(); // chunk -> { group, ready, cells: Array(nCell), big: [], tri: number[], job }

let ult = null; // la última cuadra encontrada (casi todas las preguntas de un cuadro caen en la misma); se olvida en cada cuadro
export function initSuelo(w) { world = w; ult = null; }

function chunkOf(x, z) {
  if (!world || !world.C) return null;
  const C = world.C, i = Math.floor(x / C), j = Math.floor(z / C);
  if (ult && ult.i === i && ult.j === j && ult.state === 'built' && ult.group) return ult;
  const ch = world.chunks.get(`${i}_${j}`);
  return ch && ch.state === 'built' && ch.group ? (ult = ch) : null;
}

// empieza (o sigue) a armar el índice de un chunk; devuelve el índice si ya está listo
function indexFor(ch, work, budget = BUDGET) {
  let e = idx.get(ch.key);
  if (e && e.group !== ch.group) { idx.delete(ch.key); e = null; } // el chunk se volvió a armar
  if (!e) {
    if (!work) return null;
    const meshes = [];
    ch.group.traverse((o) => { if (o.isMesh && o.userData.walk && o.geometry) meshes.push(o); });
    const n = Math.ceil(world.C / CS);
    e = { group: ch.group, ready: false, n, x0: ch.i * world.C, z0: ch.j * world.C, cells: new Array(n * n), big: [], tri: [], agua: [], job: { meshes, m: 0, t: 0 } };
    idx.set(ch.key, e);
  }
  if (e.ready) return e;
  if (!work) return null;
  build(e, budget);
  return e.ready ? e : null;
}

function build(e, budget) {
  const j = e.job, tri = e.tri, n = e.n;
  while (budget > 0 && j.m < j.meshes.length) {
    const mesh = j.meshes[j.m], geo = mesh.geometry, pos = geo.attributes.position.array, index = geo.index ? geo.index.array : null;
    const count = index ? index.length / 3 : pos.length / 9;
    const agua = !!(mesh.material && mesh.material.__gyeCharcos); // calles, veredas y adoquín: ahí se dibujan los charcos
    const me = mesh.matrixWorld.elements, moved = me[12] !== 0 || me[13] !== 0 || me[14] !== 0;
    for (; j.t < count && budget > 0; j.t++, budget--) {
      const ia = index ? index[j.t * 3] : j.t * 3, ib = index ? index[j.t * 3 + 1] : j.t * 3 + 1, ic = index ? index[j.t * 3 + 2] : j.t * 3 + 2;
      let ax = pos[ia * 3], ay = pos[ia * 3 + 1], az = pos[ia * 3 + 2];
      let bx = pos[ib * 3], by = pos[ib * 3 + 1], bz = pos[ib * 3 + 2];
      let cx = pos[ic * 3], cy = pos[ic * 3 + 1], cz = pos[ic * 3 + 2];
      if (moved) { ax += me[12]; ay += me[13]; az += me[14]; bx += me[12]; by += me[13]; bz += me[14]; cx += me[12]; cy += me[13]; cz += me[14]; }
      // solo lo que mira hacia arriba (pisos y rampas, no paredes ni caras de bordillo)
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-9 || Math.abs(ny) / nl < 0.6) continue;
      const k = tri.length / 9;
      tri.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      e.agua.push(agua ? Math.abs(ny) / nl : 0);
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - e.x0) / CS)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx, cx) - e.x0) / CS));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - e.z0) / CS)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz, cz) - e.z0) / CS));
      if (i1 < i0 || j1 < j0) continue;
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > BIG) { e.big.push(k); continue; }
      for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) {
        const c = jj * n + ii;
        (e.cells[c] || (e.cells[c] = [])).push(k);
      }
    }
    if (j.t >= count) { j.m++; j.t = 0; }
  }
  if (j.m >= j.meshes.length) { e.ready = true; e.job = null; }
}

// altura del triángulo k en (x, z), o NaN si el punto cae afuera
function triY(t, k, x, z) {
  const o = k * 9;
  const ax = t[o], az = t[o + 2], bx = t[o + 3], bz = t[o + 5], cx = t[o + 6], cz = t[o + 8];
  const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < 1e-12) return NaN;
  const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
  if (l1 < -1e-6) return NaN;
  const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
  const l3 = 1 - l1 - l2;
  const E = -1e-6;
  if (l1 < E || l2 < E || l3 < E) return NaN;
  return l1 * t[o + 1] + l2 * t[o + 4] + l3 * t[o + 7];
}

// Altura del piso en (x, z). ref: altura a la que está parado ahora (no se sube a lo que quede más de
// MAX_UP por encima: un basurero, una banca, el techo de una parada). Sin ref, se toma el terreno.
export function groundY(x, z, ref) {
  const base = heightAt(x, z);
  const ch = chunkOf(x, z);
  const e = ch && indexFor(ch, false);
  // la rampa y el garaje de una casa a la que se entra (interior.js) van por encima del terreno
  const casa = casas.length ? pisoCarro(x, z) : -Infinity;
  if (!e) return Math.max(base, casa);
  const g = pisoDe(e, x, z, (ref ?? base) + MAX_UP);
  return Math.max(g === -Infinity ? base : g, casa);
}
// Lo mismo, para quien anda a pie: además, los andenes, rampas y escaleras de la Metrovía (anden.js), que se arman aparte de
// las cuadras. Los carros usan groundY: a un andén no suben. cuerpo: es el punto donde está parado, no un pie que tantea; si
// ahí hay un andén, está encima aunque venga de más abajo (apareció ahí al cargar la partida o lo bajaron de un carro).
export function pisoPie(x, z, ref, cuerpo = false) {
  const c = casas.length ? casaEn(x, z) : null; // adentro de una casa manda su propio piso (hay dos, uno sobre otro)
  if (c) { const h = c.piso(x, z, ref, cuerpo); if (h === h) return h; }
  const g = groundY(x, z, ref), a = pisoAnden(x, z);
  return a > g && (cuerpo || ref === undefined || a <= ref + MAX_UP) ? a : g;
}
// Para el agua que salpica (salpica.js): qué tan plano es lo que se pisa en (x, z), si es un piso donde se dibujan
// charcos (0 si es otra cosa: gradas, el tablero de un puente, o una cuadra que todavía no está lista). Deja la altura en pisoAgua.y
export const pisoAgua = { y: 0 };
export function planoConCharcos(x, z, ref) {
  const ch = chunkOf(x, z), e = ch && indexFor(ch, false);
  if (!e) return 0;
  const g = pisoDe(e, x, z, (ref ?? heightAt(x, z)) + MAX_UP);
  if (g === -Infinity) return 0;
  pisoAgua.y = g;
  return e.agua[cual];
}
// ¿ya se sabe qué hay dibujado en esa cuadra? (mientras no, groundY da el terreno)
export function pisoListo(x, z) { const ch = chunkOf(x, z); return !!(ch && indexFor(ch, false)); }
// lo más alto dibujado en (x, z) que no pase de top; −Infinity si ahí no hay nada
let cual = -1; // el triángulo que ganó en la última pregunta
function pisoDe(e, x, z, top) {
  let best = -Infinity;
  cual = -1;
  const t = e.tri;
  const ii = Math.floor((x - e.x0) / CS), jj = Math.floor((z - e.z0) / CS);
  const cell = ii >= 0 && jj >= 0 && ii < e.n && jj < e.n ? e.cells[jj * e.n + ii] : null;
  if (cell) for (const k of cell) { const y = triY(t, k, x, z); if (y <= top && y > best) { best = y; cual = k; } }
  for (const k of e.big) { const y = triY(t, k, x, z); if (y <= top && y > best) { best = y; cual = k; } }
  return best;
}

// Dónde se apoya la gente (crowd.js y las demás personas): lo que está dibujado en (x, z), cuando quien la mueve la pone
// a la altura y. Si y es la del terreno, manda el dibujo (vereda, calle, rampa); si es otra a propósito (un andén, una
// grada, el césped de un parque), solo si el dibujo queda más arriba. NaN si esa cuadra todavía no está lista.
// alto: si ya se sabe que a quien se apoya lo pusieron más arriba que el terreno (cada pie de una persona pregunta aparte).
const SUBE = 0.3; // la gente sube bordillos y parterres, no basureros ni muros
export function pisoGente(x, z, y, alto = y - heightAt(x, z) > 0.02) {
  const ch = chunkOf(x, z);
  const e = ch && indexFor(ch, false);
  // en un andén de la Metrovía o en su rampa manda lo dibujado: ni metido en el escalón ni flotando encima
  const an = pisoAnden(x, z);
  if (an > -Infinity) return e ? Math.max(an, pisoDe(e, x, z, an + SUBE)) : an;
  if (!e) return NaN;
  const g = pisoDe(e, x, z, y + SUBE);
  return alto ? Math.max(g, y) : g === -Infinity ? heightAt(x, z) : g;
}
// lo mismo, para quien solo quiere una altura: mientras no se sepa, la que ya tenía
export function pisoEn(x, z, y = heightAt(x, z)) { const g = pisoGente(x, z, y); return g === g ? g : y; }

// cada cuadro, para la gente: también las cuadras a media distancia, de a poco (el jugador ya prepara las suyas)
export function tickSueloGente(x, z) {
  ult = null;
  const ch = chunkOf(x, z);
  if (!ch) return;
  const C = world.C, di = x / C - ch.i < 0.5 ? -1 : 1, dj = z / C - ch.j < 0.5 ? -1 : 1;
  for (const [a, b] of [[0, 0], [di, 0], [0, dj], [di, dj]]) {
    const c = a || b ? world.chunks.get(`${ch.i + a}_${ch.j + b}`) : ch;
    if (c && c.state === 'built' && c.group && !indexFor(c, true, BUDGET / 4)) return; // uno por cuadro
  }
  olvida();
}

// cada cuadro, con el jugador a pie: prepara el chunk donde está y los vecinos hacia donde va
export function tickSuelo(x, z) {
  ult = null;
  const ch = chunkOf(x, z);
  if (!ch) return;
  if (!indexFor(ch, true)) return; // primero el de abajo
  const C = world.C, fx = x / C - ch.i, fz = z / C - ch.j;
  const di = fx < 0.25 ? -1 : fx > 0.75 ? 1 : 0, dj = fz < 0.25 ? -1 : fz > 0.75 ? 1 : 0;
  for (const [a, b] of [[di, 0], [0, dj], [di, dj]]) {
    if (!a && !b) continue;
    const c = world.chunks.get(`${ch.i + a}_${ch.j + b}`);
    if (c && c.state === 'built' && c.group && !indexFor(c, true)) return; // uno por cuadro
  }
  olvida();
}
// se olvidan los índices de chunks que ya no están
function olvida() {
  if (idx.size > 12) for (const [k, e] of idx) { const c = world.chunks.get(k); if (!c || c.group !== e.group) idx.delete(k); }
}
