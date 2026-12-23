// La reja del Parque Centenario: la misma del Malecón 2000 (platinas azul marino con la corona inclinada hacia la calle,
// postes grises con base roja y pilares con remate en las entradas; malecon2000.js la dibuja) alrededor de todo el
// parque, con una entrada al centro de cada lado, donde llegan los paseos: al este la de Lorenzo de Garaycoa y al oeste
// la de Pedro Moncayo (las dos en el eje de la 9 de Octubre, de 12 m, el ancho del paseo), al norte la de Víctor Manuel
// Rendón y al sur la de José Vélez (las dos en el eje de la 6 de Marzo, de 10 m, para que la gente que viene por las
// dos veredas de esa calle entre sin rozar los pilares). Es sólida para el personaje y los carros (world.addSeg),
// los peatones solo pasan por las entradas (world.walkCut: traffic.js y citylife.js) y no le crecen árboles encima.
// El contorno es el del parque en OpenStreetMap, medio metro hacia afuera. Cronos queda por fuera, junto a la entrada
// de Pedro Moncayo (como en el mapa); las demás estatuas quedan adentro.
// Aproximado: por dónde va la reja de verdad y el ancho de sus puertas.
import { Builder, addRibbon } from './geom.js';
import { tramos, puntoEn, cortaPaso, sumaCorte } from './reja.js';
import { rejaTramo } from './malecon2000.js';
import { P, PATHS } from './centenario.js';

// el contorno del parque (área de OSM «Parque Centenario») en el marco del parque (u al este por la 9 de Octubre, v al
// norte), en el sentido de las agujas del reloj visto desde arriba: así la calle queda a la izquierda, como pide reja.js
const CONTORNO = [
  [-53.6, -110.3], [-55.4, -4.2], [-55.6, 10.4], [-56.7, 76.2], // lado oeste (Pedro Moncayo), de sur a norte
  [-16.2, 79.3], [-13.9, 79.5], [-0.9, 80.5], [70.7, 86.0], // lado norte (Víctor Manuel Rendón), de oeste a este
  [82.3, 6.6], [84.0, -4.7], [97.5, -97.9], // lado este (Lorenzo de Garaycoa), de norte a sur
  [29.7, -103.4], [14.0, -104.8], // lado sur (José Vélez), de este a oeste
];
const AFUERA = 0.5; // metros que la reja sale del contorno
const ESQUINAS = [0, 3, 7, 10]; // dónde empieza cada lado (suroeste, noroeste, noreste, sureste)
export const LADOS = ['oeste', 'norte', 'este', 'sur'];

// el anillo de la reja en u, v: cada vértice corrido hacia afuera (a inglete)
export const ANILLO = CONTORNO.map((p, i) => {
  const a = CONTORNO[(i + CONTORNO.length - 1) % CONTORNO.length], c = CONTORNO[(i + 1) % CONTORNO.length];
  const n = (p0, p1) => { const du = p1[0] - p0[0], dv = p1[1] - p0[1], l = Math.hypot(du, dv); return [-dv / l, du / l]; };
  const n0 = n(a, p), n1 = n(p, c);
  let mu = n0[0] + n1[0], mv = n0[1] + n1[1];
  const k = AFUERA / Math.max(0.5, (mu * n0[0] + mv * n0[1]) / 2) / 2;
  mu *= k; mv *= k;
  return [p[0] + mu, p[1] + mv];
});
// la línea cerrada en el mundo: [x, z, s]
export const LINE = [];
{
  let s = 0;
  for (let i = 0; i <= ANILLO.length; i++) {
    const [x, z] = P(...ANILLO[i % ANILLO.length]);
    if (i) s += Math.hypot(x - LINE[i - 1][0], z - LINE[i - 1][1]);
    LINE.push([x, z, Math.round(s * 100) / 100]);
  }
}
export const TOTAL = LINE[LINE.length - 1][2];
// dónde empieza y termina cada lado, en s
export const TRAMO = Object.fromEntries(LADOS.map((k, i) => [k, [LINE[ESQUINAS[i]][2], i + 1 < LADOS.length ? LINE[ESQUINAS[i + 1]][2] : TOTAL]]));

// el punto de la línea más cercano a (u, v): su s
function sDe(u, v) {
  const [x, z] = P(u, v);
  let best = 0, bd = Infinity;
  for (let i = 0; i < LINE.length - 1; i++) {
    const [ax, az, sa] = LINE[i], [bx, bz, sb] = LINE[i + 1];
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < bd) { bd = d; best = sa + (sb - sa) * t; }
  }
  return best;
}
// las entradas: donde cada paseo de centenario.js (PATHS) cruza la reja; (u, v) es ese cruce
export const GATES = [
  { key: 'este', name: 'Lorenzo de Garaycoa', calle: 'la 9 de Octubre y Lorenzo de Garaycoa', u: 83.1, v: 4.4, w: 12 },
  { key: 'oeste', name: 'Pedro Moncayo', calle: 'la 9 de Octubre y Pedro Moncayo', u: -56.1, v: 4.2, w: 12 },
  { key: 'norte', name: 'Víctor Manuel Rendón', calle: 'Víctor Manuel Rendón y la 6 de Marzo', u: -9.5, v: 79.9, w: 10 },
  { key: 'sur', name: 'José Vélez', calle: 'José Vélez y la 6 de Marzo', u: 23.2, v: -104.6, w: 10 },
].map((g) => ({ ...g, s: Math.round(sDe(g.u, g.v) * 100) / 100 }));

// tramos con reja (fuera de las entradas) y el corte para los peatones
export const PIECES = tramos(LINE, GATES);
export const walkCut = cortaPaso(PIECES);

// el camino del sur de centenario.js termina 3 m antes de la reja: este pedazo lo lleva hasta la vereda
const UMBRAL_SUR = [[22.2, -101.2], [23.4, -107.6]];

export class CentenarioReja {
  constructor(north) {
    this.north = north;
    this.line = LINE; this.gates = GATES; this.pieces = PIECES; // para las pruebas en el navegador (shots-centenarioreja.mjs)
    const w = north.world, lm = north.lm;
    for (const p of PIECES) w.addSeg(w.waterSegs, p[0], p[1], p[2], p[3]);
    sumaCorte(w, walkCut);
    // sin árboles de OSM sobre la reja ni en las entradas
    for (const p of PIECES) {
      const L = Math.hypot(p[2] - p[0], p[3] - p[1]), n = Math.max(1, Math.ceil(L / 2.4));
      for (let k = 0; k <= n; k++) w.treeClear.push({ x: p[0] + ((p[2] - p[0]) * k) / n, z: p[1] + ((p[3] - p[1]) * k) / n, r: 1.5 });
    }
    for (const g of GATES) { const [x, z] = puntoEn(LINE, g.s); w.treeClear.push({ x, z, r: g.w / 2 + 1.5 }); }
    // un sitio por lado (se arma al acercarse)
    for (const k of LADOS) {
      const [s0, s1] = TRAMO[k], [ax, az] = puntoEn(LINE, s0), [bx, bz] = puntoEn(LINE, s1);
      north.site('centenario-reja-' + k, (ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) / 2 + 10, () => this.lado(k));
    }
    // ?en=: cada entrada, desde la vereda y mirando hacia la columna
    lm.exact = lm.exact || {};
    for (const g of GATES) {
      const [x, z, dx, dz] = puntoEn(LINE, g.s), l = Math.hypot(dx, dz), ox = dz / l, oz = -dx / l; // hacia la calle
      const at = { x: x + ox * 3.2, z: z + oz * 3.2, face: { x: x - ox * 30, z: z - oz * 30 } };
      for (const kk of ['centenario' + g.key, 'entradacentenario' + g.key]) { lm.exact[kk] = at; lm.pos[kk] = [at.x - 25, at.z - 25]; }
      if (g.key === 'este') for (const kk of ['rejacentenario', 'centenarioreja']) { lm.exact[kk] = at; lm.pos[kk] = [at.x - 25, at.z - 25]; }
    }
  }

  lado(k) {
    const [s0, s1] = TRAMO[k];
    const g = rejaTramo(this.north, PIECES, GATES, s0, s1);
    if (k === 'sur') {
      const b = new Builder(), flat = UMBRAL_SUR.flatMap(([u, v]) => P(u, v)), w = PATHS.sur.w;
      addRibbon(b, flat, w + 0.8, 0.095, '#a99a80', { caps: false });
      addRibbon(b, flat, w, 0.1, '#d8ceb9', { caps: false });
      g.add(this.north.mesh(b));
    }
    return g;
  }
}
