// Los pasos de baile de las Cafivas: salsa, cumbia, merengue, reguetón… Sin three ni DOM, para poder probarlos en Node.
// Aquí va solo la coreografía: en qué pulso pisa cada pie y dónde, en qué pierna está el peso, y por dónde van las manos, el tronco y la
// cabeza. poses.js lo pone en el cuerpo como un gesto más (los pies clavados en el piso, la cadera tan alta como den las piernas).
// Todo se cuenta en pulsos de la misma música, así las cuatro van a compás aunque cada una haga otro paso.
export const BPM = 94;
const PI = Math.PI, TAU = PI * 2;
const lim = (v, a, b) => (v < a ? a : v > b ? b : v), mez = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const onda = (p, n = 1, d = 0) => Math.sin(((p - d) / n) * TAU); // una vuelta cada n pulsos
const golpe = (p, n = 1) => Math.pow(Math.abs(Math.cos((p / n) * PI)), 3); // 1 en cada n pulsos, y entre uno y otro afloja

// pisadas: [en qué pulso llega, pie (−1 izquierdo, 1 derecho), adelante, afuera, cuánto abre la punta, cuánto tarda, cuánto levanta]
// Todas las rondas empiezan y terminan con los dos pies en su sitio, el peso en la izquierda y la derecha libre: ahí se puede pasar de un
// paso a otro sin que resbalen.
// peso: [en qué pulso ya está, −1 todo en la izquierda … 1 todo en la derecha, cuánto tarda en pasar]
// mano(p, s): s es su lado (−1, 1). P: la muñeca desde el hombro [adelante, arriba, afuera] · f: hacia dónde van los dedos · n: hacia
// dónde mira la palma · codo: por dónde sale · forma: la de los dedos. cintura: esa mano va en la cintura
const HOLGADA = (x, y, z, f = [0.8, 0.34, -0.34], n = [-0.1, 0.12, -1], codo = [-1, -1, 0.42]) => ({ P: [x, y, z], f, n, codo, forma: 'suelta' });
const CINTURA = { cintura: true };

const PASOS = {
  // atrás con la derecha, junta; adelante con la izquierda, junta (dos tiempos de salsa por pulso)
  salsa: {
    nombre: 'Salsa', n: 4,
    pisa: [[0.5, 1, -0.17, 0, 0.16], [1.02, -1, 0, 0, 0.12, 0.3, 0.018], [1.55, 1, 0, 0], [2.5, -1, 0.17, 0], [3.02, 1, 0, 0, 0.12, 0.3, 0.018], [3.55, -1, 0, 0]],
    peso: [[0.6, 1], [1.1, -1], [1.7, 1], [2.6, -1], [3.1, 1], [3.7, -1]],
    cuerpo: (p, w) => ({ cad: 1, giro: 0.16 * onda(p, 4, -0.1), pecho: [0.02, -0.16 * onda(p, 4, -0.1), 0], cab: [0.01, 0.16 * onda(p, 4, 0.9), 0.07 * w], bota: 0.006 * golpe(p, 0.5) }),
    mano: (p, s) => { const k = onda(p, 2, 0.1) * s; return HOLGADA(0.19 + 0.07 * k, -0.235 + 0.035 * k, 0.045 - 0.02 * k); },
  },
  // un paso a cada lado y los brazos se abren con él
  abierta: {
    nombre: 'Salsa de lado', n: 4,
    pisa: [[0.52, 1, 0, 0.16, 0.16], [1.02, -1, 0, 0, 0.12, 0.3, 0.018], [1.58, 1, 0, 0], [2.52, -1, 0, 0.16, 0.16], [3.02, 1, 0, 0, 0.12, 0.3, 0.018], [3.58, -1, 0, 0]],
    peso: [[0.62, 1], [1.1, -1], [1.7, 1], [2.62, -1], [3.1, 1], [3.7, -1]],
    cuerpo: (p, w) => ({ cad: 1, giro: 0, pecho: [0, 0.16 * onda(p, 4, 0.1), 0], cab: [0, 0.32 * onda(p, 4, 0.15), 0.05 * w], bota: 0.006 * golpe(p, 0.5) }),
    mano: (p, s) => {
      const q = (p + (s > 0 ? 0 : 2)) % 4, a = ss(0.05, 0.65, q) * (1 - ss(0.95, 1.75, q)); // la de ese lado se abre
      return { P: [mez(0.2, 0.15, a), mez(-0.225, -0.13, a), mez(0.045, 0.27, a)], f: [mez(0.8, 0.45, a), mez(0.34, 0.3, a), mez(-0.34, 0.75, a)], n: [mez(-0.1, 0.55, a), mez(0.12, 0.55, a), mez(-1, -0.5, a)], codo: [-1, -1, 0.5], forma: 'suelta' };
    },
  },
  // cada pie va atrás y vuelve; una mano en la cintura y la otra arriba, como con el pañuelo
  cumbia: {
    nombre: 'Cumbia', n: 8,
    pisa: [[0.65, 1, -0.17, -0.01, 0.3], [1.95, 1, 0, 0, 0.12, 0.55], [2.65, -1, -0.17, -0.01, 0.3], [3.95, -1, 0, 0, 0.12, 0.55], [4.65, 1, -0.17, -0.01, 0.3], [5.95, 1, 0, 0, 0.12, 0.55], [6.65, -1, -0.17, -0.01, 0.3], [7.95, -1, 0, 0, 0.12, 0.55]],
    peso: [[0.75, 0.75], [1.35, -1], [2.15, 1], [2.75, -0.75], [3.35, 1], [4.15, -1], [4.75, 0.75], [5.35, -1], [6.15, 1], [6.75, -0.75], [7.35, 1], [8, -1]],
    cuerpo: (p, w) => ({ cad: 1.1, giro: -0.2 * onda(p, 4, 0.05), pecho: [0.02, 0.12 * onda(p, 4, 0.05), 0.03], cab: [-0.02, 0.2 * onda(p, 8, 1), 0.08 * w], bota: 0.008 * golpe(p, 1) }),
    mano: (p, s) => {
      if (s < 0) return CINTURA;
      const a = (p / 2) * TAU, c = Math.cos(a), d = Math.sin(a); return { P: [0.18 + 0.05 * c, 0.22 + 0.03 * d, 0.165 + 0.06 * d], f: [0.12 + 0.25 * c, 1, 0.05 + 0.5 * d], n: [0.6, 0, -0.8], codo: [0.1, -0.9, 0.9], forma: 'suelta' };
    },
  },
  // marcha en el puesto, un pie por pulso, y los antebrazos lo marcan
  merengue: {
    nombre: 'Merengue', n: 8,
    pisa: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k + 0.5, k % 2 ? -1 : 1, [0.03, 0.03, 0, 0, -0.03, -0.03, 0, 0][k], [0, 0, 0.04, 0.04, 0.04, 0.04, 0, 0][k], 0.12, 0.44, 0.045]),
    peso: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k + 0.72, k % 2 ? -1 : 1]),
    cuerpo: (p, w) => ({ cad: 1.25, giro: 0.08 * w, pecho: [0.01, 0.1 * onda(p, 8), 0], cab: [0.02, 0.2 * onda(p, 8), 0.07 * w], bota: 0.006 * golpe(p, 1) }),
    mano: (p, s) => { // los codos abiertos y los antebrazos marcando el paso: uno sube al frente mientras el otro baja y se abre
      const k = Math.cos((p - 0.72) * PI) * s, u = 0.5 + 0.5 * k; return { P: [0.2 + 0.07 * k, -0.18 + 0.065 * k, 0.12 - 0.05 * k], f: [0.85, mez(0.12, 0.62, u), mez(0.4, -0.12, u)], n: [mez(0.3, 0.1, u), 0.2, -1], codo: [-0.9, -1, 0.55], forma: 'suelta' };
    },
  },
  // de lado a lado: abre, junta la otra en punta, y rebota
  regueton: {
    nombre: 'Reguetón de lado a lado', n: 4,
    pisa: [[0.6, 1, 0, 0.16, 0.16], [1.5, -1, 0.02, -0.1, 0.05, 0.5, 0.03], [2.5, -1, 0, 0, 0.12, 0.55], [3.5, 1, 0, 0, 0.12, 0.5, 0.03]],
    peso: [[0.75, 1], [2.75, -1]],
    cuerpo: (p, w) => ({ cad: 0.9, giro: -0.06 * w, pecho: [0.04 + 0.035 * golpe(p, 1), 0.12 * w, 0.03 * onda(p, 2)], cab: [0.01 + 0.08 * golpe(p, 1), 0.16 * w, 0.06 * w], bota: 0.02 * golpe(p, 1) }),
    mano: (p, s) => { // los antebrazos al frente, uno sube mientras el otro baja
      const k = Math.cos(p * PI) * s, u = 0.5 + 0.5 * k; return { P: [0.21 + 0.03 * k, mez(-0.17, -0.01, u), 0.045], f: [mez(0.8, 0.35, u), mez(0.5, 1, u), -0.22], n: [-0.15, 0.1, -1], codo: [-0.1, -1, 0.65], forma: 'curva' };
    },
  },
  // pasito a cada lado y una palmada cuando los pies se juntan
  palmas: {
    nombre: 'Con palmas', n: 4,
    pisa: [[0.6, 1, 0, 0.16, 0.16], [1.6, -1, 0.02, -0.1, 0.05, 0.55, 0.03], [2.6, -1, 0, 0, 0.12, 0.55], [3.6, 1, 0, 0, 0.12, 0.55, 0.03]],
    peso: [[0.75, 1], [2.75, -1]],
    cuerpo: (p, w) => ({ cad: 0.9, giro: 0.05 * w, pecho: [0.01, 0.12 * w, 0], cab: [0.02, 0.1 * w, 0.07 * w], bota: 0.012 * golpe(p, 1) }),
    mano: (p, s) => { // juntas en los pulsos pares
      const u = Math.abs(Math.sin((p / 2) * PI)), sep = 0.135 * Math.pow(u, 0.75); return { P: [0.245 - 0.02 * u, -0.055 - 0.03 * u, 0], centro: 0.03 + sep, f: [0.5, 0.95, -0.1 + 0.5 * sep], n: [-0.05, 0.05, -1], codo: [-0.15, -0.8, 1], forma: 'plana' };
    },
  },
  // los dos brazos arriba, de un lado al otro
  arriba: {
    nombre: 'Manos arriba', n: 4,
    pisa: [[0.8, 1, 0, 0.09, 0.16, 0.5, 0.03], [2.6, -1, 0, 0, 0.12, 0.5, 0.03], [3.95, 1, 0, 0, 0.12, 0.5, 0.03]],
    peso: [[1.15, 1, 0.7], [3.15, -1, 0.7]],
    cuerpo: (p, w) => ({ cad: 1.1, giro: 0, pecho: [-0.02, 0.05 * w, 0.045 * w], cab: [-0.04, 0.12 * w, 0.06 * w], bota: 0.01 * golpe(p, 1) }),
    mano: (p, s) => { const k = Math.sin(((p - 0.55) / 4) * TAU) * s; return { P: [0.14, 0.375 + 0.012 * k, 0.055 + 0.075 * k], f: [0.08, 1, 0.1 + 0.3 * k], n: [0.75, 0, -0.65], codo: [0.35, -0.3, 1], forma: 'abierta' }; },
  },
  // una vuelta entera en ocho pasitos, con una mano arriba, y dos pasos a los lados para rematar
  vuelta: {
    nombre: 'Vueltita', n: 8,
    gira: (p) => { const u = lim((p - 0.2) / 4, 0, 1), e = 0.12, k = ss(0, 1, e); return TAU * (0.4 * ss(0, 1, u) + (0.6 * (ss(0, 1, e + (1 - 2 * e) * u) - k)) / (1 - 2 * k)); },
    pisa: [[4.65, 1, 0, 0.16, 0.16], [5.55, -1, 0.02, -0.1, 0.05, 0.5, 0.03], [6.5, -1, 0, 0, 0.12, 0.55], [7.5, 1, 0, 0, 0.12, 0.5, 0.03]], // (los de la vuelta, abajo)
    peso: [[0.55, 1], [1.05, -1], [1.55, 1], [2.05, -1], [2.55, 1], [3.05, -1], [3.55, 1], [4.1, -1], [4.8, 1], [6.75, -1]],
    cuerpo: (p, w) => { const v = ss(0, 0.5, p) * (1 - ss(3.7, 4.5, p)); return { cad: mez(1, 0.35, v), giro: 0, pecho: [0, 0.12 * v + 0.08 * (1 - v) * w, 0], cab: [-0.02, 0.25 * v, 0.04 * w * (1 - v)], bota: 0.008 * golpe(p, 1) }; },
    mano: (p, s) => {
      const v = ss(0, 1, p) * (1 - ss(3.8, 4.8, p)), k = onda(p, 2, 0.1) * s, r = HOLGADA(0.19 + 0.06 * k, -0.235 + 0.03 * k, 0.045);
      const a = s > 0 ? { P: [0.11, 0.4, -0.02], f: [0.1, 1, -0.3], n: [0.5, 0, -0.85], codo: [0.5, -0.2, 1] } : { P: [0.17, -0.21, 0.2], f: [0.75, 0.15, 0.5], n: [0.5, 0.3, -0.8], codo: [-1, -1, 0.5] };
      const m = (x, y) => x.map((q, i) => mez(q, y[i], v)), P = m(r.P, a.P); if (s > 0) { P[2] += 0.1 * Math.sin(PI * v); P[0] += 0.05 * Math.sin(PI * v); } return { P, f: m(r.f, a.f), n: m(r.n, a.n), codo: m(r.codo, a.codo), forma: 'suelta' };
    },
  },
};
// los pasitos de la vuelta: cada pie cae girado hacia donde va a estar el cuerpo mientras lo sostiene
{ const v = PASOS.vuelta; for (let k = 0; k < 8; k++) { const t = 0.5 * (k + 1), g = k > 5 ? TAU : v.gira(t + 0.3); v.pisa.push([t, k % 2 ? -1 : 1, 0, 0, 0.12, 0.38, 0.03, g]); } }

export const BAILES = Object.entries(PASOS).map(([id, b]) => ({ id: 'baile-' + id, nombre: b.nombre }));
const POR = {};
for (const [id, b] of Object.entries(PASOS)) { b.pisa.sort((x, y) => x[0] - y[0]); POR['baile-' + id] = b; }
export const esBaile = (id) => !!id && id in POR;
// ¿se puede arrancar ese paso en ese pulso? A media vuelta no: se espera a que dé la cara
export const entra = (id, pulso) => { const b = POR[id]; if (!b || !b.gira) return true; const p = ((pulso % b.n) + b.n) % b.n; return p < 0.2 || p > 4.6; };
export const ronda = (id) => (POR[id] ? POR[id].n : 8);

// un pie en el pulso p: { x, z (afuera), abre, sube (0…1 del paso), alto, g: hacia dónde quedó girado por la vuelta }
const SITIO = [0, 0, 0, 0, 0.12, 0, 0, 0];
function unPie(b, s, p) {
  const L = b.pisa.filter((e) => e[1] === s); if (!L.length) return { x: 0, z: 0, abre: 0.12, sube: 0, alto: 0, g: 0 };
  let i = 0; while (i < L.length && L[i][0] <= p) i++; // la próxima pisada
  const sig = L[i] || SITIO, ant = i ? L[i - 1] : SITIO, dur = sig[5] || 0.42, u = i < L.length ? lim((p - (sig[0] - dur)) / dur, 0, 1) : 0, v = u * u * (3 - 2 * u);
  const ga = (ant[7] || 0) >= TAU ? 0 : ant[7] || 0; // la vuelta entera ya es de frente: el paso siguiente no la desanda
  return { x: mez(ant[2], sig[2], v), z: mez(ant[3], sig[3], v), abre: mez(ant[4] ?? 0.12, sig[4] ?? 0.12, v), sube: Math.sin(PI * u), alto: sig[6] ?? 0.028, g: mez(ga, sig[7] || 0, v) };
}
// en qué pierna está el peso
function peso(b, p) {
  const L = b.peso; let w = -1; for (const [t, k, d = 0.4] of L) { if (p < t - d) break; w = mez(w, k, ss(t - d, t, p)); } return w;
}
// el cuerpo entero en el pulso p de ese paso
export function cuadro(id, pulso) {
  const b = POR[id], p = ((pulso % b.n) + b.n) % b.n, w = peso(b, p), giro = b.gira ? b.gira(p) : 0;
  return { w, ...b.cuerpo(p, w), pies: [unPie(b, -1, p), unPie(b, 1, p)], vuelta: giro >= TAU - 1e-6 ? 0 : giro, manos: [b.mano(p, -1), b.mano(p, 1)] };
}
