// Los andenes de la Metrovía para quien anda a pie: a qué altura quedan el andén, cada escalón de la rampa y la escalera
// de atrás, y qué paredes, barandas, casetas y torniquetes no se atraviesan. metrovia.js y sur2.js dibujan con estas mismas
// medidas, y suelo.js pregunta aquí para apoyar los pies. No depende de three.
//
// Las estaciones no son parte de las mallas de cada cuadra (se arman aparte, al acercarse), así que el índice de suelo.js
// no las ve: antes el protagonista caminaba a la altura de la calle y se hundía en los escalones.
export const DECK_H = 0.95;
export const CURB_H = 0.18; // altura del andén de las paradas a nivel de calle (Troncal 4) y de las terminales
export const RAMPA = 7, RAMPA_W = 2.2, ESC_W = 1.8; // la rampa: largo y ancho; el ancho de la escalera de atrás
const BOCA = 1.2; // media boca del andén: las paredes de ese extremo empiezan a 1,2 m del centro
export const esBaja = (s) => s.k === 'p' || s.k === 't';
// altura del piso del andén sobre el terreno: elevado en las estaciones, casi a nivel en las paradas y terminales
export const deckH = (s) => (esBaja(s) ? CURB_H : DECK_H);
// cuántos escalones lleva la rampa: siete, y más si en una cuesta tiene que salvar más altura (ninguno pasa de unos 16 cm)
export const pasosRampa = (pie = 0) => Math.max(7, Math.ceil(Math.abs(DECK_H - pie) / 0.16) - 1);
// el escalón k de la rampa (0 el de abajo): de lo que hay al pie hasta el andén
export const altoRampa = (k, pie = 0) => pie + ((DECK_H - pie) * (k + 1)) / (pasosRampa(pie) + 1);
// la escalera de atrás: corta y empinada donde esa punta está cerrada con vidrio; por donde sí se entra (Aeropuerto, los
// andenes de la terminal 25 de Julio), tendida, con escalones como los de la rampa
export const escaleraDe = (s) => (s.liso || esAeropuerto(s) ? { l: 2.8, n: 7 } : { l: 1.4, n: 4 });
export const altoEscalera = (s, k, pie = 0) => DECK_H - ((DECK_H - pie) / escaleraDe(s).n) * k; // (0 el escalón de arriba)
// Las estaciones se dibujan a la altura del terreno en su centro. En una cuesta (la Federación Deportiva, la Florida, el
// Fuerte Huancavilca…) la calle queda más abajo o más arriba en las puntas: cuánto al pie de la rampa y de la escalera, y lo
// más hondo bajo el andén (para que no quede en el aire).
export function desnivel(s, alto) {
  const c = Math.cos(s.a), n = Math.sin(s.a), y = alto(s.x, s.z), L = s.l / 2, H = (u, v = 0) => alto(s.x + u * c - v * n, s.z + u * n + v * c) - y;
  let hondo = 0;
  for (let k = 0; k <= 8; k++) for (const v of [-s.w / 2, s.w / 2]) hondo = Math.min(hondo, H(-L + (s.l * k) / 8, v));
  return { y, pie: esBaja(s) || s.liso ? 0 : H(-L - RAMPA), atras: esBaja(s) || s.liso ? 0 : H(L + escaleraDe(s).l), hondo };
}
export const esAeropuerto = (s) => /^aeropuerto$/i.test(s.n || '');

// lo que se pisa, en rectángulos a lo largo (u) y a lo ancho (v) del andén: [u0, u1, v0, v1, altura]
export function pisos(s, d = { pie: 0, atras: 0 }) {
  const L = s.l / 2, W = s.w / 2, out = [];
  if (s.liso) return [[-L, L, -W, W, DECK_H], [-L, L, -W + 0.05, -W + 0.45, DECK_H + 0.04], [-L, L, W - 0.45, W - 0.05, DECK_H + 0.04], ...escalera(s, 1), ...escalera(s, -1)]; // los andenes de la terminal 25 de Julio (sur2.js)
  if (esBaja(s)) {
    out.push([-L, L, -W, W, CURB_H]);
    for (const sd of s.k === 't' ? [-1, 1] : [-1]) out.push([-L + 0.1, L - 0.1, sd * (W - 0.2) - 0.15, sd * (W - 0.2) + 0.15, CURB_H + 0.02]);
    return out;
  }
  out.push([-L, L, -W, W, DECK_H], [-L + 0.1, L - 0.1, -W + 0.1, W - 0.1, DECK_H + 0.04]);
  for (const sd of [1, -1]) if (s.d & (sd > 0 ? 1 : 2)) out.push([-L + 0.2, L - 0.2, sd * (W - 0.35) - 0.2, sd * (W - 0.35) + 0.2, DECK_H + 0.06]);
  const N = pasosRampa(d.pie), p = RAMPA / N;
  for (let k = 0; k < N; k++) out.push([-L - RAMPA + p * k - 0.01, -L - RAMPA + p * (k + 1) + 0.01, -RAMPA_W / 2, RAMPA_W / 2, altoRampa(k, d.pie)]);
  return out.concat(escalera(s, 1, d.atras));
}
const escalera = (s, lado, pie = 0) => { // lado: 1 la punta de atrás, -1 la de adelante
  const { l, n } = escaleraDe(s), p = (l / n) * lado;
  return Array.from({ length: n }, (_, k) => {
    const a = (s.l / 2) * lado + p * k, b = a + p;
    return [Math.min(a, b) - 0.005, Math.max(a, b) + 0.005, -ESC_W / 2, ESC_W / 2, altoEscalera(s, k, pie)];
  });
};

// las medidas de la caseta y de los torniquetes de una estación elevada (metrovia.js los dibuja con ellas)
export const caseta = (s) => { const w = Math.min(1.5, s.w - 2.2); return { u: -s.l / 2 + 1.5, v: -(s.w / 2 - 0.2 - w / 2), l: 2.4, w }; };
export const torniquetes = (s) => (s.w < 3.9 ? [0, 1] : [-1, 0, 1]).map((k) => k * 0.75 + (s.w < 3.9 ? s.w / 2 - 1.1 : 0.35));
export const bancas = (s) => [-1, 0, 1].filter((k) => esAeropuerto(s) || Math.abs(k * s.l * 0.25) <= s.l / 2 - 4).map((k) => k * s.l * 0.25 + 2);

// Lo que no se atraviesa, en tramos [u0, v0, u1, v1]:
//   todos: las paredes del andén, para carros y gente; carros: lo que cierra la boca de la rampa, que solo es para la gente;
//   pie: barandas, caseta, torniquetes y bancas, que solo se topan a pie (ahí un carro no llega o pasa como siempre).
export function muros(s) {
  const L = s.l / 2, W = s.w / 2, todos = [], carros = [], pie = [];
  const e = ESC_W / 2, alta = escaleraDe(s).l * 0.75; // los escalones de arriba de la escalera, que por el costado no se suben
  // al salir: del costado del andén hacia la boca, en diagonal, para que quien va pegado a la pared encuentre la salida y no se quede trabado en la esquina
  const guia = (u, b) => pie.push(...[-1, 1].map((sd) => [u - Math.sign(u) * 0.14, sd * (b - 0.14), u - Math.sign(u) * (W - b + 0.28), sd * W]));
  if (s.liso) { // abierto, con una escalera en cada punta
    pie.push([-L, -W, L, -W], [-L, W, L, W]);
    for (const q of [-1, 1]) for (const sd of [-1, 1]) pie.push([q * L, sd * W, q * L, sd * e], [q * L, sd * e, q * (L + alta), sd * e]);
    guia(L, e); guia(-L, e);
    return { todos, carros, pie };
  }
  if (!s.s || esBaja(s)) return { todos, carros, pie };
  const B = Math.min(BOCA, W), aero = esAeropuerto(s);
  todos.push([-L, -W, L, -W], [L, W, -L, W], [-L, -B, -L, -W], [-L, W, -L, B]);
  carros.push([-L, B, -L, -B]);
  // el otro extremo: cerrado con vidrio (en la del aeropuerto da a la escalera)
  if (aero) { todos.push([L, -W, L, -e], [L, e, L, W]); carros.push([L, -e, L, e]); } else todos.push([L, -W, L, W]);
  const r = RAMPA_W / 2;
  pie.push([-L - RAMPA, -r, -L, -r], [-L - RAMPA, r, -L, r], [L, -e, L + alta, -e], [L, e, L + alta, e]);
  if (W > B) guia(-L, B);
  if (aero) guia(L, e);
  else {
    // la caseta; si en un andén angosto asoma a la boca, una esquina en diagonal para que se la rodee sin quedarse pegado
    const c = caseta(s), v1 = c.v + c.w / 2, a = c.u - c.l / 2, b = c.u + c.l / 2;
    const asoma = v1 > -B;
    pie.push(asoma ? [-L, -B, a + 0.4, v1] : [a, -W, a, v1], [asoma ? a + 0.4 : a, v1, b, v1], [b, v1, b + (W + v1), -W]);
    // (el torniquete que queda detrás de la caseta no deja un paso: ahí el desvío lo da la caseta)
    for (const v of torniquetes(s)) if (Math.hypot(0.55, v - v1) > 0.68) pie.push([-L + 3.25, v, -L + 3.75, v]);
  }
  for (const u of bancas(s)) pie.push([u - 1.2, -0.3, u + 1.2, -0.3], [u - 1.2, 0.3, u + 1.2, 0.3], [u - 1.2, -0.3, u - 1.5, 0], [u - 1.5, 0, u - 1.2, 0.3], [u + 1.2, -0.3, u + 1.5, 0], [u + 1.5, 0, u + 1.2, 0.3]);
  return { todos, carros, pie };
}
export const HOLGURA = 0.15; // a barandas, torniquetes y bancas uno se arrima más que a una pared (world.js)

// ---------- dónde están ----------
const S = 32; // celda del índice (m)
const celdas = new Map(), kc = (i, j) => i * 100003 + j;
let alto = () => 0, apagada = () => false;
// alturaDe(x, z): el terreno; estaApagada(clave): quitada en el panel de administración (no se dibuja, no se pisa)
export function initAnden(alturaDe, estaApagada = () => false) { celdas.clear(); alto = alturaDe; apagada = estaApagada; }
export function agregaAnden(s, clave) {
  const c = Math.cos(s.a), n = Math.sin(s.a), P = pisos(s);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const q of P) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[1]); v0 = Math.min(v0, q[2]); v1 = Math.max(v1, q[3]); }
  const e = { s, clave, c, n, P: null, u0, u1, v0, v1, y: null, techo: s.liso || esBaja(s) ? null : esAeropuerto(s) ? 3.4 : 1.1 };
  const R = Math.max(-u0, u1) + s.w;
  for (let i = Math.floor((s.x - R) / S); i <= Math.floor((s.x + R) / S); i++) for (let j = Math.floor((s.z - R) / S); j <= Math.floor((s.z + R) / S); j++) {
    const k = kc(i, j), l = celdas.get(k);
    if (l) l.push(e); else celdas.set(k, [e]);
  }
  return e;
}
const base = (e) => { if (e.y === null) { const d = desnivel(e.s, alto); e.y = d.y; e.P = pisos(e.s, d); } return e.y; }; // (la primera vez que alguien se acerca: el terreno ya cargó)

// lo dibujado de un andén en (x, z): el piso, el escalón… −Infinity si ahí no hay ninguno
export function pisoAnden(x, z) {
  const l = celdas.get(kc(Math.floor(x / S), Math.floor(z / S)));
  if (!l) return -Infinity;
  let best = -Infinity;
  for (const e of l) {
    const dx = x - e.s.x, dz = z - e.s.z, u = dx * e.c + dz * e.n, v = -dx * e.n + dz * e.c;
    if (u < e.u0 || u > e.u1 || v < e.v0 || v > e.v1 || apagada(e.clave)) continue;
    const y = base(e);
    for (const q of e.P) if (u >= q[0] && u <= q[1] && v >= q[2] && v <= q[3] && y + q[4] > best) best = y + q[4];
  }
  return best;
}
// ¿ahí hay un andén elevado? (un chofer al que bajaron huye por la calle, no trepa al andén)
export const enAndenAlto = (x, z) => pisoAnden(x, z) > alto(x, z) + 0.5;
// la estación elevada bajo cuyo techo queda el punto (con m metros más), y la altura de su andén; o null
export function bajoTecho(x, z, m = 0) {
  const l = celdas.get(kc(Math.floor(x / S), Math.floor(z / S)));
  if (l) for (const e of l) {
    if (e.techo === null || apagada(e.clave)) continue;
    const dx = x - e.s.x, dz = z - e.s.z, u = dx * e.c + dz * e.n, v = -dx * e.n + dz * e.c;
    if (Math.abs(u) < e.s.l / 2 + e.techo + m && Math.abs(v) < e.s.w / 2 + 1.1 + m) return { clave: e.clave, y: base(e) + DECK_H };
  }
  return null;
}
// tramos de `muros` en metros del mapa
export function enMapa(s, segs) {
  const c = Math.cos(s.a), n = Math.sin(s.a), P = (u, v) => [s.x + u * c - v * n, s.z + u * n + v * c];
  return segs.map(([a, b, d, e]) => [...P(a, b), ...P(d, e)]);
}
