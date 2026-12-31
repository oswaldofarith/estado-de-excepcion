// La máscara de los terrenos baldíos (data/baldios.json): cada cuadro guarda sus 40×40 puntos en corridas, primero
// cuántos puntos seguidos no llevan maleza, luego cuántos sí, y así. Cada corrida va en base 64 con el bit alto de
// cada letra (32) como «sigue»: cinco bits por letra. Sin three.js: la usan el juego y pipeline/build-baldios.mjs.
const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const V = new Uint8Array(128);
for (let i = 0; i < 64; i++) V[L.charCodeAt(i)] = i;

export function codifica(m) {
  let s = '', v = 0, n = 0;
  const pon = (k) => { while (k > 31) { s += L[32 | (k & 31)]; k >>= 5; } s += L[k]; };
  for (let i = 0; i < m.length; i++) {
    if ((m[i] ? 1 : 0) !== v) { pon(n); n = 0; v ^= 1; }
    n++;
  }
  if (v) pon(n); // lo que falta al final es sin maleza
  return s;
}

export function decodifica(s, total) {
  const m = new Uint8Array(total);
  let i = 0, v = 0, k = 0, sh = 0;
  for (let q = 0; q < s.length; q++) {
    const d = V[s.charCodeAt(q)];
    k |= (d & 31) << sh; sh += 5;
    if (d & 32) continue;
    if (v) m.fill(1, i, Math.min(total, i + k));
    i += k; v ^= 1; k = 0; sh = 0;
  }
  return m;
}
