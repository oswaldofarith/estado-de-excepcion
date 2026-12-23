// Las rejas de los parques Seminario, La Victoria, Chile y España: cada parque cercado, con una entrada al centro de
// cada uno de sus cuatro lados (como la del Parque Centenario, centenarioreja.js); en La Victoria, el lado de Pedro
// Moncayo lleva dos, una a cada lado de la estación de la Metrovía, que tapa el centro.
// - La Victoria, Chile y España llevan la misma reja del Malecón 2000 (malecon2000.js la dibuja: platinas azul marino
//   con la corona inclinada hacia la calle, postes grises con base roja y pilares con remate en las entradas).
// - El Seminario ya tenía su verja de hierro con cuatro puertas (seminario.js la dibuja); aquí solo se vuelve sólida.
// Todas son sólidas para el personaje y los carros (world.addSeg), los peatones y la gente del parque solo pasan por
// las entradas (world.walkCut: traffic.js y citylife.js) y no les crecen árboles encima.
// El contorno de cada parque en OpenStreetMap llega hasta la calle (en La Victoria, hasta pasa por encima de la 10 de
// Agosto), así que la reja va metida: cada lado es paralelo al del mapa y queda detrás de la vereda de su calle (a más
// de 2,6 m del borde de la calzada). En La Victoria, el lado de Pedro Moncayo pasa por detrás de la estación de la
// Metrovía «Iglesia de La Victoria», que queda fuera de la reja, sobre la calle.
// Aproximado: por dónde va la reja de verdad y el ancho de sus puertas.
import { Builder, addRibbon } from './geom.js';
import { heightAt } from './terrain.js';
import { tramos, puntoEn, cortaPaso, sumaCorte } from './reja.js';
import { rejaTramo } from './malecon2000.js';
import { FP, wpt, PARK as SEM, GATE as SEM_GATE, GATE_HALF as SEM_HALF } from './seminario.js';

// un parque desde su contorno de OSM (mundo: x al este, z al sur): `lados` dice, en orden, entre qué vértices va cada
// lado, cuánto se mete la reja (m) y el ancho de su entrada (al centro del lado, o las `puertas` que se digan)
function deOsm(def) {
  const { osm, lados } = def;
  let cx = 0, cz = 0;
  for (const [x, z] of osm) { cx += x / osm.length; cz += z / osm.length; }
  // la recta de cada lado, corrida hacia adentro
  const rectas = lados.map((l) => {
    const [ax, az] = osm[l.a], [bx, bz] = osm[l.b], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
    let nx = -dz, nz = dx;
    if ((cx - ax) * nx + (cz - az) * nz < 0) { nx = -nx; nz = -nz; }
    return { x: ax + nx * l.in, z: az + nz * l.in, dx, dz };
  });
  const corta = (p, q) => { const d = p.dx * q.dz - p.dz * q.dx, t = ((q.x - p.x) * q.dz - (q.z - p.z) * q.dx) / d; return [p.x + p.dx * t, p.z + p.dz * t]; };
  // la esquina i es donde empieza el lado i
  const n = lados.length, esquinas = rectas.map((r, i) => corta(rectas[(i + n - 1) % n], r));
  const gates = lados.flatMap((l, i) => (l.puertas || [{ key: l.key, t: 0.5 }]).map((g) => ({ key: g.key, lado: i, de: l.key, name: l.calle, w: g.w || l.w, t: g.t })));
  return { ...def, esquinas, gates };
}
// el Seminario: el rectángulo de su verja en el marco del parque (seminario.js) y sus cuatro puertas
function deSeminario() {
  const u0 = SEM.u0 + 0.3, u1 = SEM.u1 - 0.3, v0 = SEM.v0 + 0.3, v1 = SEM.v1 - 0.3, w = SEM_HALF * 2 - 0.8; // entre las caras de los pilares
  const esquinas = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]].map(([u, v]) => wpt(FP, u, v)); // suroeste, noroeste, noreste, sureste
  return {
    key: 'seminario', name: 'Parque Seminario', dibuja: false, esquinas,
    gates: [
      { key: 'oeste', lado: 0, de: 'oeste', name: 'Chimborazo', w, t: (SEM_GATE.w - v0) / (v1 - v0) },
      { key: 'norte', lado: 1, de: 'norte', name: 'Clemente Ballén', w, t: (SEM_GATE.n - u0) / (u1 - u0) },
      { key: 'este', lado: 2, de: 'este', name: 'Chile', w, t: (v1 - SEM_GATE.e) / (v1 - v0) },
      { key: 'sur', lado: 3, de: 'sur', name: '10 de Agosto', w, t: (u1 - SEM_GATE.s) / (u1 - u0) },
    ],
  };
}

const DEFS = [
  deSeminario(),
  deOsm({
    key: 'victoria', name: 'Parque La Victoria', dibuja: true,
    osm: [[-739.2, 132.8], [-774.5, 243.5], [-705.6, 255.6], [-670.8, 145.7]],
    lados: [
      { key: 'oeste', calle: 'la Av. Quito', a: 0, b: 1, in: 1.8, w: 8 },
      { key: 'sur', calle: '10 de Agosto', a: 1, b: 2, in: 13.7, w: 8 },
      // por detrás de la estación de la Metrovía (40 m, con su rampa al sur), que tapa el centro: una entrada a cada
      // lado de ella, a la misma distancia del centro (t va de la esquina de la 10 de Agosto a la de Clemente Ballén)
      { key: 'este', calle: 'Pedro Moncayo', a: 2, b: 3, in: 8.4, w: 6, puertas: [{ key: 'sureste', t: 0.13 }, { key: 'noreste', t: 0.87 }] },
      { key: 'norte', calle: 'Clemente Ballén', a: 3, b: 0, in: 4.8, w: 8 },
    ],
  }),
  deOsm({
    key: 'chile', name: 'Parque Chile', dibuja: true,
    osm: [[-400.1, 1081.2], [-402.8, 1083.5], [-411.6, 1124.1], [-409.1, 1127.1], [-379.5, 1133.8], [-376.5, 1132.3], [-365.8, 1092.5], [-367.4, 1089.5]],
    lados: [
      { key: 'oeste', calle: 'Hideyo Noguchi', a: 1, b: 2, in: 2.4, w: 5 },
      { key: 'sur', calle: 'León de Febres Cordero', a: 3, b: 4, in: 1.0, w: 5 },
      { key: 'este', calle: 'Cacique Álvarez', a: 5, b: 6, in: 2.1, w: 5 },
      { key: 'norte', calle: 'Capitán Nájera', a: 7, b: 0, in: 0.9, w: 5 },
    ],
  }),
  deOsm({
    key: 'espana', name: 'Parque España', dibuja: true,
    osm: [[-437, 1996.9], [-375.9, 2012.9], [-355.3, 1950.9], [-418.2, 1934]],
    lados: [
      { key: 'sur', calle: 'la Av. Portete', a: 0, b: 1, in: 2.8, w: 7 },
      { key: 'este', calle: 'Chile', a: 1, b: 2, in: 7.7, w: 7 },
      { key: 'norte', calle: 'General Gómez', a: 2, b: 3, in: 3.6, w: 7 },
      { key: 'oeste', calle: 'Chimborazo', a: 3, b: 0, in: 2.4, w: 7 },
    ],
  }),
];

// de las esquinas a la línea cerrada [x, z, s] con la calle a la izquierda del sentido (como pide reja.js), los
// tramos con reja y el corte para los peatones
function arma(def) {
  let esq = def.esquinas, gates = def.gates;
  const n = esq.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const [ax, az] = esq[i], [bx, bz] = esq[(i + 1) % n]; area += ax * bz - bx * az; }
  // con z al sur, área positiva = sentido de las agujas del reloj visto desde arriba: la calle queda a la izquierda
  if (area < 0) { esq = [esq[0], ...esq.slice(1).reverse()]; gates = gates.map((g) => ({ ...g, lado: n - 1 - g.lado, t: 1 - g.t })); }
  const line = [];
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const [x, z] = esq[i % n];
    if (i) s += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
    line.push([x, z, Math.round(s * 100) / 100]);
  }
  const total = line[n][2], tramo = {};
  // cada entrada: `key` la nombra (?en=<parque><key>), `lado` dice de qué lado del parque es
  const G = gates.map((g) => {
    const s0 = line[g.lado][2], s1 = line[g.lado + 1][2];
    tramo[g.de] = [s0, s1];
    return { key: g.key, lado: g.de, name: g.name, w: g.w, s: Math.round((s0 + (s1 - s0) * g.t) * 100) / 100 };
  }).sort((a, b) => a.s - b.s);
  const pieces = tramos(line, G);
  let cx = 0, cz = 0, r = 0;
  for (const [x, z] of esq) { cx += x / n; cz += z / n; }
  for (const [x, z] of esq) r = Math.max(r, Math.hypot(x - cx, z - cz));
  return { key: def.key, name: def.name, dibuja: def.dibuja, line, total, tramo, gates: G, pieces, walkCut: cortaPaso(pieces), cx, cz, r };
}
export const PARQUES = DEFS.map(arma);
export const walkCut = (ax, az, bx, bz) => { for (const p of PARQUES) if (p.walkCut(ax, az, bx, bz)) return true; return false; };

// el umbral de cada entrada: una franja de adoquín de la vereda hacia adentro
const AFUERA = 0.9, ADENTRO = 3.5;

export class ParquesReja {
  constructor(north) {
    this.north = north;
    this.parques = PARQUES; // para las pruebas en el navegador (shots-parquesreja.mjs)
    const w = north.world, lm = north.lm;
    lm.exact = lm.exact || {};
    for (const p of PARQUES) {
      for (const q of p.pieces) w.addSeg(w.waterSegs, q[0], q[1], q[2], q[3]);
      // sin árboles de OSM sobre la reja ni en las entradas
      for (const q of p.pieces) {
        const L = Math.hypot(q[2] - q[0], q[3] - q[1]), n = Math.max(1, Math.ceil(L / 2.4));
        for (let k = 0; k <= n; k++) w.treeClear.push({ x: q[0] + ((q[2] - q[0]) * k) / n, z: q[1] + ((q[3] - q[1]) * k) / n, r: 1.5 });
      }
      for (const g of p.gates) { const [x, z] = puntoEn(p.line, g.s); w.treeClear.push({ x, z, r: g.w / 2 + 1.5 }); }
      if (p.dibuja) north.site('reja-' + p.key, p.cx, p.cz, p.r + 12, () => this.dibuja(p));
      // ?en=<parque><lado> y ?en=entrada<parque><lado>: cada entrada, desde la vereda y mirando hacia adentro
      for (const g of p.gates) {
        const [x, z, dx, dz] = puntoEn(p.line, g.s), l = Math.hypot(dx, dz), ox = dz / l, oz = -dx / l; // hacia la calle
        const at = { x: x + ox * 2, z: z + oz * 2, face: { x: x - ox * 30, z: z - oz * 30 } };
        // la gente de los parques (citylife.js) entra y sale por aquí: el centro de la entrada y hacia dónde queda la calle
        (w.rejaPuertas = w.rejaPuertas || []).push({ x, z, ox, oz, w: g.w, parque: p.key, lado: g.lado });
        for (const kk of [p.key + g.key, 'entrada' + p.key + g.key]) { lm.exact[kk] = at; lm.pos[kk] = [at.x - 25, at.z - 25]; }
        if (g.key !== g.lado && !lm.exact[p.key + g.lado]) { lm.exact[p.key + g.lado] = at; lm.pos[p.key + g.lado] = [at.x - 25, at.z - 25]; }
        if (g === p.gates[0]) for (const kk of ['reja' + p.key, p.key + 'reja']) { lm.exact[kk] = at; lm.pos[kk] = [at.x - 25, at.z - 25]; }
      }
    }
    sumaCorte(w, walkCut);
    // La Victoria no tenía ficha de lugar (los otros tres ya la tienen: seminario.js y sur.js)
    const v = PARQUES.find((p) => p.key === 'victoria');
    if (v && !lm.info.some((i) => i.key === 'parquevictoria')) {
      lm.info.push({ key: 'parquevictoria', name: 'Parque La Victoria', short: 'Parque La Victoria', r: 60, x: v.cx, z: v.cz, desc: 'El parque de la Plaza de la Victoria, entre la Av. Quito, Clemente Ballén, Pedro Moncayo y 10 de Agosto, cercado con su reja y con entradas en sus cuatro lados.' });
      for (const kk of ['parquevictoria', 'lavictoria']) if (!lm.pos[kk]) { lm.exact[kk] = lm.exact.victorianorte; lm.pos[kk] = lm.pos.victorianorte; }
    }
  }

  dibuja(p) {
    const g = rejaTramo(this.north, p.pieces, p.gates, 0, p.total);
    const b = new Builder();
    for (const q of p.gates) {
      const [x, z, dx, dz] = puntoEn(p.line, q.s), l = Math.hypot(dx, dz), ox = dz / l, oz = -dx / l;
      const flat = [x + ox * AFUERA, z + oz * AFUERA, x - ox * ADENTRO, z - oz * ADENTRO];
      addRibbon(b, flat, q.w - 0.2, 0.095, '#a99a80', { caps: false, hfn: heightAt, step: 1.5 });
      addRibbon(b, flat, q.w - 1, 0.1, '#d8ceb9', { caps: false, hfn: heightAt, step: 1.5 });
    }
    g.add(this.north.mesh(b));
    return g;
  }
}
