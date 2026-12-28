// Lo propio de Cafiva Queen en 3D (cafivas3d.js), según la hoja de personaje de Oswaldo: su manera de pararse y de hablar.
// El modelo es el de Tripo H3.1 (Higgsfield) aligerado, con los lentes, los aretes de perla y la cadena rehechos
// (pipeline/cafiva-queen/). El esqueleto y los movimientos son los de todas (cafivababy.js).
const CADERA = [-0.31, 0.88, 0.32, 1.4, 0.45]; // la mano apoyada en la cadera

export const ESTILO_QUEEN = {
  // con pantalón da el paso casi completo, apoya el peso en la otra pierna y, cuando te mira, la cara apunta hacia ti
  paso: 0.88, abre: 0.1, izquierda: true, deFrente: true,
  // brazos: [adelante, afuera, codo, giro del antebrazo hacia adentro, giro de la palma]
  gesto(act, t) {
    const p = Math.max(0, Math.sin(t * 2.3));
    // conversa con la izquierda y deja la derecha en la cintura
    if (act === 'talk') return { L: [0.26 + 0.1 * Math.sin(t * 1.9), 0.16, 1.2 + 0.35 * p, 0.06, 0.9], R: CADERA, cab: [0.1 * Math.sin(t * 0.6), 0.04 * Math.sin(t * 2.6)] };
    if (act === 'saluda') return { L: [0.3, 1.0, 0, -1.6 - 0.25 * Math.sin(t * 7), 1.45], R: CADERA, cab: [0, 0.04] };
    return null;
  },
};
