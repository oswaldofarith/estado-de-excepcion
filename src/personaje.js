// Personas sueltas que no son peatones de la calle: el conductor que se baja, quien pide un taxi, el herido… Son gente de la multitud
// (crowd.js) con un cuerpo 3D (peatones3d.js), como la que camina por la vereda, y no muñecos aparte. Al volante de un taxi va siempre
// uno de los dos señores de guayabera; en los demás carros, cualquier otra persona del juego que no sea un niño.
import { randomLook, kindWeights } from './crowd.js';
import { elige, PEATONES3D, interruptor } from './peatones3d.js';
import { adminPrefs } from './adminprefs.js';
import { PAT, MANGA, BASTA } from './ropa.js';

export const TAXISTAS = ['hombre-mayor-guayabera', 'calvo-guayabera'];
const CLARAS = ['#f4f1e8', '#e9eef2', '#f3e7c9', '#dfe9e2', '#cfdfee'], pick = (a, r) => a[Math.floor(r() * a.length)];
const lejos2 = (h, x, z) => (h.lp ? Math.hypot(h.lp[0] - x, h.lp[2] - z) : 1e9);

// lugar para uno más en la multitud: si ya no cabe nadie, el peatón más lejano se va
export function haySitio(T, x, z) {
  const cr = T && T.crowd;
  if (!cr) return false;
  if (!cr.full) return true;
  let peor = -1, d0 = 45;
  (T.peds || []).forEach((p, i) => {
    if (p.dog || p.nino || p.story || p.fi || p.down > 0) return;
    const d = Math.hypot(p.pos.x - x, p.pos.z - z);
    if (d > d0) { d0 = d; peor = i; }
  });
  if (peor < 0) return false;
  const p = T.peds[peor];
  if (T.poses && T.poses.corta) T.poses.corta(p);
  T.peds.splice(peor, 1); cr.remove(p.h);
  return true;
}

// los que ya andan con su modelo tal como es (no una variante), para no poner dos iguales juntos
const iguales = (p3d) => p3d.gente.filter((c) => !c.variante && c.h.lp).map((c) => ({ h: { id3: c.id }, pos: { x: c.h.lp[0], z: c.h.lp[2] } }));

// el taxista: uno de los dos señores de guayabera, el que no se repita cerca. Mientras se baja su modelo (o si no hay lugar), un señor
// de la multitud con su guayabera; viste3d lo sigue intentando
export function taxista(T, x, z, rnd = Math.random) {
  if (!haySitio(T, x, z)) return null;
  const cr = T.crowd, p3 = T.p3d;
  let id = TAXISTAS[rnd() < 0.5 ? 0 : 1];
  if (p3) {
    const ya = iguales(p3), cerca = (q) => Math.min(...ya.filter((o) => o.h.id3 === q).map((o) => Math.hypot(o.pos.x - x, o.pos.z - z)), 60), otro = TAXISTAS[TAXISTAS[0] === id ? 1 : 0];
    if (cerca(otro) > cerca(id)) id = otro;
    const a = p3.baja(id), b = p3.baja(otro); // (los dos quedan bajándose)
    if (!a && b && id !== otro) id = otro;
  }
  const L = randomLook(rnd, { kind: id === TAXISTAS[0] ? 'old' : 'man' });
  for (let k = 0; k < 6 && L.fem; k++) Object.assign(L, randomLook(rnd, { kind: L.kind }));
  if (L.fem) { L.fem = false; L.hairStyle = 'short'; }
  const h = cr.add(L);
  cr.dress(h, x, z);
  Object.assign(L, { pat: PAT.GUAYABERA, shirt: pick(CLARAS, rnd), pants: pick(['#2b2d42', '#3d405b', '#4a4038', '#22223b'], rnd), sleeve: MANGA.CORTA, hem: BASTA.LARGO, crop: 0, slim: false, stripe: false, skirt: null, longSkirt: false, shawl: null, poncho: null, necklace: null, team: null, hat: null, glasses: false, acc: null, holdStrap: false, walkText: false, oficio: null });
  if (id === TAXISTAS[1]) L.hairStyle = 'none';
  cr.paint(h.i, L);
  h.id3 = id;
  viste3d(T, h, x, z);
  return h;
}

// cualquier otra persona del juego. guayabera false: los de guayabera quedan para los taxis
export function cualquiera(T, x, z, { nino = false, guayabera = true, look = null, rnd = Math.random } = {}) {
  if (!haySitio(T, x, z)) return null;
  const cr = T.crowd, p3 = T.p3d;
  let L = look;
  if (!L) {
    // los tipos apagados en el panel de administración no salen; los niños, solo si se piden
    const w = kindWeights().filter(([k, v]) => v > 0 && (nino ? k === 'kid' : k !== 'kid'));
    let r = rnd() * w.reduce((a, k) => a + k[1], 0), kind = nino ? 'kid' : rnd() < 0.5 ? 'man' : 'woman';
    for (const [k, v] of w) if ((r -= v) < 0) { kind = k; break; }
    L = randomLook(rnd, { kind });
  }
  if (!guayabera && L.acc === 'umbrella') L.acc = null; // quien se baja de un carro no sale con el paraguas abierto
  const h = cr.add(L);
  h.sinGua = !guayabera; // tampoco le toca después el cuerpo de un taxista (peatones3d.js varia)
  cr.dress(h, x, z);
  if (!guayabera && L.pat === PAT.GUAYABERA) { L.pat = PAT.POLO; cr.paint(h.i, L); }
  if (p3 && !L.fixed && !L.propio) {
    const id = elige(L, rnd);
    if (id && (guayabera || !TAXISTAS.includes(id)) && !adminPrefs.isOff(interruptor(id)) && p3.hayLugar(id, x, z, iguales(p3)) && p3.viste(h, id)) { h.id3 = id; h.paso3 = PEATONES3D[id].paso; }
  }
  return h;
}

// su cuerpo 3D, si todavía no lo tiene y ya se puede: a los que están en el suelo no se lo pone p3d.reparte (ahí no toca a los caídos),
// y a quien se baja de un carro hay que ponérselo ya, porque aparece delante del jugador. Después de posarlo por primera vez
export function viste3d(T, h, x, z) {
  const p3 = T && T.p3d, cr = T && T.crowd;
  if (!p3 || !h || h.i < 0 || h.m3) return !!(h && h.m3);
  if (!p3.libres.length) { // se lo cede el más lejano, si está bastante lejos
    let peor = null, d0 = 25;
    for (const c of p3.gente) { if (c.nino || c.de || !c.h.lp || c.h.lp[6] > 0.01) continue; const d = lejos2(c.h, x, z); if (d > d0) { d0 = d; peor = c; } }
    const suya = peor && (T.multitudes || [cr]).find((m) => m.owners[peor.h.i] === peor.h);
    if (!suya) return false;
    p3.suelta(suya, peor.h);
  }
  if (h.id3) { if (!p3.viste(h, h.id3)) return false; const p = h.lp; if (p) cr.pose(h, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]); return true; }
  if (!h.lp) return false;
  return p3.varia(cr, h, p3.gente.filter((c) => c.h.lp).map((c) => [c.h.lp[0], c.h.lp[2], c.id, c.variante ? c.h.look.shirt : null]));
}
