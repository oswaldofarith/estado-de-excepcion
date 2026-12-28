// Qué tan difícil es «Las Cafivas»: los números de las dos peleas y de la persecución, juntos y sin three, para que
// pipeline/smoke-cafivas.mjs mida con ellos cuánto cuesta ganar.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- las peleas (fight.js, duelo) ----------
// Los golpes que aguantas tú en toda la misión. Entre una pelea y la otra no te recuperas: al amigo de Pelado lo enfrentas
// con lo que te quedó. (En las peleas de la calle sigues en PLAYER_HP, fight.js)
export const VIDA = 13;
// Cada rival:
//  hp      golpes que aguanta
//  pausa   [de, más] segundos entre un ataque y otro
//  contra  [de, más] segundos que tarda en responder después de recibir un golpe
//  seguido probabilidad de encadenar otro golpe, y otro más, en el mismo ataque
//  firme   probabilidad de que tu golpe no le corte el suyo
//  amaga   qué tan lento arma el primer golpe (menos = se ve venir más, para alcanzar a cubrirse)
//  abre    segundos de más que se queda con los puños abajo si le paras el golpe: ahí es cuando hay que pegarle
//  ritmo   velocidad de sus golpes; cubre: segundos que se cubre tras cada golpe que recibe
export const RIVAL = {
  pelado: { hp: 6, pausa: [0.4, 0.5], contra: [0.3, 0.4], seguido: [0.6, 0.3], firme: 0.6, amaga: 0.42, abre: 0.45, ritmo: 0.8, cubre: 0.7 },
  amigo: { hp: 8, pausa: [0.35, 0.45], contra: [0.25, 0.35], seguido: [0.7, 0.35], firme: 0.65, amaga: 0.38, abre: 0.45, ritmo: 0.8, cubre: 0.7 },
};

// ---------- la persecución ----------
// v: la Tahoe (vs velocidad, tt segundos persiguiendo). gap: metros de ventaja que le llevas; ps: tu velocidad.
// Devuelve la velocidad nueva (m/s). Mientras está entera corre lo que tú corras, aunque vayas a fondo: la ventaja se la
// sacas aguantando sin chocarte ni frenar de más, y recién cuando se cansa se la puede perder.
//  media, lejos: lo mínimo a lo que va cuando ya le sacaste ventaja; tope: lo más que corre
//  cansa: segundos hasta que empieza a cansarse; afloja: cuánto tarda en cansarse del todo; queda: con qué parte de su
//  velocidad termina; atras: a cuántos metros sale; sigue: cuánto le queda del cansancio cuando te alcanza y va de nuevo
export const TAHOE = { media: 24, lejos: 22, tope: 38, cansa: 110, afloja: 130, queda: 0.38, atras: 36, sigue: 0.75 };
export function velTahoe(v, gap, ps, dt) {
  const T = TAHOE;
  let want = gap < 60 ? ps + 4 : gap < 200 ? Math.max(T.media, ps) : Math.max(T.lejos, ps * 0.96);
  want = Math.min(want, T.tope) * (1 - (1 - T.queda) * clamp((v.tt - T.cansa) / T.afloja, 0, 1));
  if (gap < 12) want = Math.min(want, Math.max(0, ps * 0.9 + (gap - 8) * 1.2));
  want = Math.max(gap < 12 ? 0 : 5, want);
  return v.vs + clamp(want - v.vs, -14 * dt, 10 * dt);
}
