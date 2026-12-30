// Lo que hace el protagonista solo cuando se queda parado un rato: mira la hora, revisa el celular, mira al cielo, se peina la barba o se acomoda la chaqueta; y si lleva más
// tiempo quieto y no hay nadie cerca, suelta un combo o una patada al aire. En cuanto camina, pelea o sube a un carro, lo deja.
import { SERIE } from './hero.js';

const CALMAS = [['reloj', 3.4], ['barba', 4.6], ['chaqueta', 3.6], ['celular', 6], ['cielo', 4]];
export const CERCA = 5; // m: con alguien a menos de esto, no

// primero: segundos parado hasta el primer gesto; pausa: entre uno y otro; largo: segundos parado antes de tirar golpes al aire
export const nuevoRato = (primero = 7, pausa = [9, 17], largo = 25) => ({ quieto: 0, falta: primero, primero, pausa, largo, id: null, t: 0, orden: [], golpe: 0 });
const baraja = (a, ult) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (a[0][0] === ult) a.push(a.shift()); return a; };

// u: g.userData del protagonista; quieto: parado y sin hacer otra cosa; solo: () => ¿no hay nadie cerca? Devuelve el gesto que toca (o null)
export function rato(st, u, quieto, solo, dt) {
  if (!quieto) { st.quieto = 0; st.falta = st.primero; st.id = null; return null; }
  st.quieto += dt;
  if (st.id) {
    st.t += dt;
    const golpes = st.id in SERIE, m = u.mu;
    // los golpes acaban cuando la serie vuelve a la pausa; si alguien se acerca, los deja ahí mismo
    const fin = golpes ? (m && m.id === st.id && m.i >= 0 && !SERIE[st.id][m.i][0]) || st.t > 9 || !solo() : st.t > st.dura;
    if (fin) { st.id = null; st.falta = st.pausa[0] + Math.random() * (st.pausa[1] - st.pausa[0]); }
    return st.id;
  }
  if ((st.falta -= dt) > 0) return null;
  st.t = 0;
  if (st.quieto > st.largo && st.golpe >= 2 && solo()) { st.golpe = 0; st.pega = st.pega === 'combo' ? 'patada' : 'combo'; return (st.id = st.pega); }
  if (!st.orden.length) st.orden = baraja(u.ropa && u.ropa !== 'terno' ? CALMAS.filter((c) => c[0] !== 'chaqueta') : CALMAS, st.ult); // sin chaqueta ni terno no hay qué acomodarse
  const [id, dura] = st.orden.shift(); st.ult = id; st.dura = dura; st.golpe++;
  return (st.id = id);
}
