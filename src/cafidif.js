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
// v: la Tahoe (vs velocidad, tt segundos persiguiendo, tropieza cuánto falta para que se le vaya el carro).
// gap: metros de ventaja que le llevas; ps: tu velocidad. Devuelve la velocidad nueva (m/s).
export const TAHOE = { cerca: 27, media: 20.5, lejos: 18, cansa: 90, atras: 36 };
export function velTahoe(v, gap, ps, dt, R = Math.random) {
  const T = TAHOE;
  // pegada a ti va un poco más rápido que tú; si le sacas ventaja, sigue apurada
  let want = gap < 45 ? Math.min(ps + 3, T.cerca) : gap < 200 ? T.media : T.lejos;
  // se cansan: recién después de un buen rato van aflojando
  want -= clamp((v.tt - T.cansa) / 9, 0, 10);
  // de vez en cuando se les va el carro
  if ((v.tropieza -= dt) <= 0) { if (v.tropieza < -1) v.tropieza = 16 + R() * 10; want *= 0.6; }
  if (gap < 12) want = Math.min(want, Math.max(0, ps * 0.9 + (gap - 8) * 1.2));
  want = Math.max(gap < 12 ? 0 : 4, want);
  return v.vs + clamp(want - v.vs, -14 * dt, 9 * dt);
}
