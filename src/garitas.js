// Las portadas de las urbanizaciones y sus garitas: dónde va cada pieza, para lo que se dibuja y para lo que es sólido.
// Una entrada casi siempre tiene dos calzadas (la que entra y la que sale), a unos 10 o 15 m. La portada se armaba
// alrededor de una sola, y la garita, un pilar o el letrero le caían encima a la otra: los carros se chocaban ahí una y
// otra vez. pipeline/garitas.mjs busca, con las calles del mapa, dónde poner cada pieza para que todos los carriles
// queden libres, y lo deja en `aj` de cada entrada (places.json). Aquí se aplica. No usa three: también corre en Node.
//
// Marco de una portada: u a lo ancho de la calle (hacia tx = -oz, tz = ox) y v hacia afuera.
// aj: c, v (cuánto se corre el centro), w (ancho nuevo), al y ar (hasta dónde llega el ala de cada lado, desde el borde
// de la calle), g (la garita, en el marco ya corrido, y su ancho si va más angosta), s (el letrero; 0 si no cabe), i (la isla de las plumas; 0 si no
// cabe) y n (los adornos que no caben)

// la entrada ya acomodada: mismo x, z, ox, oz, w de siempre (los de la portada), con lo que cambió aparte
export function colocada(G) {
  const A = G.aj;
  if (!A) return { ...G, sin: NADA };
  const c = A.c || 0, v = A.v || 0;
  return {
    ...G, x: G.x - G.oz * c + G.ox * v, z: G.z + G.ox * c + G.oz * v, w: A.w || G.w,
    al: A.al, ar: A.ar, g: A.g, s: A.s, i: A.i, sin: A.n ? new Set(A.n) : NADA,
  };
}
const NADA = new Set();

// el alero de cada modelo de Ciudad Celeste: dónde va su pilar de la punta, desde el borde de la calle
export const ALA = { madera: 8.6, torre: 9.2 };
const ALAS = 3.4; // ancho de cada ala de las portadas de Mocolí y la vía a Samborondón

// lugares de siempre de la garita, el letrero y la isla de las plumas
export function sitios(est, Q) {
  const hw = Q.w / 2, half = hw + 2;
  const g = Q.g || { madera: [hw + 4.8, -0.2], torre: [hw + 4.4, 0], arcos: [hw + 3.4, -1.6], comun: [half + 3.2, -4], costa: [half + 3.2, -4], cal: [half + 3.5, -4] }[est] || null;
  const s = Q.s === 0 ? null : Q.s || (est === 'madera' || est === 'torre' || est === 'arcos' ? [-(hw + 6.5), 8] : est === 'alas' ? [-(half + 6.5), 5] : null);
  const i = Q.i === 0 ? null : Q.i != null ? Q.i : est === 'madera' || est === 'torre' || est === 'arcos' || est === 'cal' ? null : 0;
  return { g, s, i, al: Q.al || ALA[est] || 0, ar: Q.ar || ALA[est] || 0 };
}

// las piezas de una portada: { k, u, v, L (a lo ancho), W (a lo largo), s (1 = sólida) }
export function piezas(est, Q) {
  const hw = Q.w / 2, half = hw + 2, out = [], S = sitios(est, Q);
  const P = (k, u, v, L, W, s = 1) => { if (s || !Q.sin || !Q.sin.has(k)) out.push({ k, u, v, L, W, s }); };
  const dos = (k, u, v, L, W, s = 1) => { P(k + '-', -u, v, L, W, s); P(k + '+', u, v, L, W, s); };
  const celeste = est === 'madera' || est === 'torre' || est === 'arcos';
  if (Q.via) { if (celeste) dos('p', hw + 1.2, 0, 1.4, 1.4); else dos('p', half, 0, 1.8, 1.8); return out; }
  if (est === 'madera') {
    dos('p', hw + 1.8, 0, 1.2, 3);
    P('x-', -(hw + S.al), 0, 1.2, 2.6); P('x+', hw + S.ar, 0, 1.2, 2.6);
    P('g', S.g[0], S.g[1], S.g[2] || 3.4, 2.4);
    P('reja', -(hw + 5.5), 0.6, 4.6, 0.1, 0);
  } else if (est === 'torre') {
    dos('p', hw + 1.2, 0, 0.9, 4.1);
    P('x-', -(hw + S.al), 0, 0.9, 4.1); P('x+', hw + S.ar, 0, 0.9, 4.1);
    P('g', S.g[0], S.g[1], 3.6, 3.6);
    dos('reja', hw + 0.7, 4, 0.1, 3.7, 0);
  } else if (est === 'arcos') {
    dos('p', hw + 1.2, 0, 1.2, 1.6); dos('x', hw + 7.6, 0, 5.2, 1.6);
    P('g', S.g[0], S.g[1], 2.8, 2.2);
  } else if (est === 'alas') {
    dos('p', half + ALAS / 2, -0.6, ALAS, 4.6);
    P('reja', -(half + ALAS + 0.95), -0.6, 1.7, 0.1, 0);
    dos('palma', half + ALAS + 2.2, 2.5, 0.6, 0.6, 0);
    if (Q.main) P('farol', half + ALAS + 1.2, 4.5, 0.4, 0.4, 0);
  } else if (est === 'rioja') {
    dos('p', half, 0, 1.1, 1.1);
    P('g', half + 3.35, -2.95, 5.7, 4.7);
    P('col', 0, 0, 1.1, 1.1, 0);
    P('reja', -(half + 3.8), 0.4, 6.4, 1.6, 0);
    P('palma-', -(half + 2.5), 3, 0.6, 0.6, 0);
  } else if (est === 'cal') {
    dos('p', half + 0.5, 0, 1.4, 1.4);
    P('g', S.g[0], S.g[1], 3, 3);
    dos('farol', half + 2, 3, 0.4, 0.4, 0);
  } else {
    dos('p', half, 0, 1.8, 1.8);
    P('g', S.g[0], S.g[1], S.g[2] || 3.2, 3.2);
    dos('palma', half + 2.5, 3, 0.6, 0.6, 0);
    if (est === 'costa') dos('palma2', half + 7.5, 3, 0.6, 0.6, 0);
  }
  if (celeste) {
    if (S.s) { P('s', S.s[0], S.s[1], 6, 1.5); P('flores', S.s[0], S.s[1] + 1.4, 6, 1.4, 0); P('asta', S.s[0] - 3.6, S.s[1] - 1, 0.2, 0.2, 0); }
    P('b-', -(hw - 0.2), 2.5, 0.5, 0.5, 0); P('b+', hw - 0.2, -2.5, 0.5, 0.5, 0);
    P('conos', 0, 8, 0.5, 9, 0);
    P('palma1-', -(hw + 4), 4.5, 0.6, 0.6, 0); P('palma1+', hw + 4, 4.5, 0.6, 0.6, 0); P('palma2+', hw + 10, 4.5, 0.6, 0.6, 0);
    P('farol', hw + 3, 6, 0.4, 0.4, 0);
  }
  if (est === 'alas' && S.s) { P('s', S.s[0], S.s[1], 5.6, 1.2); P('flores', S.s[0], S.s[1] + 1.2, 5.4, 1, 0); }
  if (S.i != null) P('isla', S.i, est === 'rioja' ? -1.75 : -4, 0.9, est === 'rioja' ? 8.5 : 8, 0);
  return out;
}

// los contornos sólidos de una portada, en coordenadas del juego: [{ k, x, z, r, p: [x, z, …] }]
export function solidosGarita(G, est) {
  const Q = colocada(G), tx = -G.oz, tz = G.ox;
  return piezas(est, Q).filter((q) => q.s).map((q) => {
    const p = [], x = Q.x + tx * q.u + G.ox * q.v, z = Q.z + tz * q.u + G.oz * q.v;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(x + (tx * a * q.L + G.ox * b * q.W) / 2, z + (tz * a * q.L + G.oz * b * q.W) / 2);
    return { k: q.k, x, z, r: Math.max(q.L, q.W) / 2, p };
  });
}

// qué modelo de portada usa cada zona (la misma cuenta para el juego y para el cálculo)
export const ZONAS = {
  celeste: { g: 'egates', est: (e) => e.gm || 'torre' },
  aurora: { g: 'gates', est: (e, G) => (e.u === 'lr' && !G.via ? 'rioja' : 'comun') },
  lajoya: { g: 'gates', est: () => 'comun' },
  villaclub: { g: 'gates', est: () => 'comun' },
  costa2: { g: 'gates', est: () => 'comun' },
  viadaule: { g: 'gates', est: () => 'comun' },
  mocoli: { g: 'gates', est: (e, G) => (G.via ? 'comun' : 'alas') },
  costa: { g: 'gates', est: () => 'costa' },
};
