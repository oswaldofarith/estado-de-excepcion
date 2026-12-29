// Cojear después de un choque: si el personaje se baja de un vehículo que se dañó en un choque fuerte con él adentro,
// durante 30 segundos cojea de la pierna derecha y no puede correr; al final se le va quitando y camina como siempre.
//  · Cojera (player.js): qué golpes cuentan, cuánto falta y qué tan rápido anda.
//  · cojea (hero.js): la pose. Se pone encima del paso que ya trae el cuerpo, sea cual sea, así que cambiar cómo camina no la toca.
// Sin three.js (como pisada.js), para poder probarla sola.
import { qmul, qconj, qrot, qaxis, twoBone } from './pisada.js';

export const COJERA = {
  dura: 30, // segundos de juego (con el mapa, el teléfono o un diálogo abiertos no corren)
  quita: 1.8, // en los últimos, vuelve de a poco a caminar normal
  choque: 10, // m/s que tiene que perder el vehículo en un golpe (36 km/h): los rozones y los toques no cuentan
  reciente: 120, // segundos: un choque de hace más de dos minutos ya no
  anda: 0.62, // qué tan rápido va, contra caminar normal
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

export class Cojera {
  constructor() { this.t = 0; this.falta = 0; this.peso = 0; this.golpe = null; this.nueva = false; } // nueva: acaba de empezar (keyboard.js avisa)
  // un choque con el personaje adentro (damage.js). Cuenta si fue fuerte, o si con ese el motor no dio más
  choca(v, imp, destrozado = false) { if (imp >= COJERA.choque || destrozado) this.golpe = { v, t: this.t }; }
  // se bajó de v: ¿sale cojeando? Un mismo choque cuenta una sola vez: volver a subir y bajar no lo hace cojear de nuevo
  baja(v) {
    const g = this.golpe; this.golpe = null;
    if (!g || g.v !== v || this.t - g.t > COJERA.reciente) return false;
    this.falta = COJERA.dura; this.nueva = true;
    return true;
  }
  // pasó algo que lo deja como nuevo: un viaje, una detención, una escena de misión
  cura() { this.falta = 0; this.golpe = null; this.nueva = false; }
  get activa() { return this.falta > 0; }
  avanza(dt) {
    this.t += dt;
    if (this.falta > 0) this.falta = Math.max(0, this.falta - dt);
    const w = smooth(this.falta / COJERA.quita);
    this.peso += Math.max(-dt * 2.5, Math.min(dt * 4, w - this.peso)); // (también al empezar y si lo curan: sin saltos)
    if (this.peso < 1e-4) this.peso = 0;
  }
  // cuánto de su velocidad de caminar
  get anda() { return 1 - (1 - COJERA.anda) * this.peso; }
  // el cuerpo no avanza parejo: se apura cuando pisa la pierna mala y se demora sobre la buena
  ritmo(fase) { return vaiven(this.peso, fase); }
}

// ---------- la pose ----------
// fase: la del paso. El pie izquierdo pisa en 0,25 y el derecho en 0,8. La pierna mala es la derecha: el cuerpo carga solo en ella
// mientras la izquierda va por el aire (de 0,83 a 0,25), y la derecha va por el aire de 0,3 a 0,8.
export const vaiven = (w, fase) => 1 + 0.3 * w * Math.cos(2 * Math.PI * (fase - 0.04)); // el avance del cuerpo, y con él el de los pies
const PASO = 0.8; // el paso es más corto…
export const pasoCorto = (w) => 1 - (1 - PASO) * w; // …y para que los pies no patinen, hero.js lo descuenta de la zancada
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const suma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mezcla = (a, b, k) => a + (b - a) * k;
// una loma suave alrededor de c, de ancho a (en vueltas de paso), que da la vuelta
const loma = (f, c, a) => { const d = Math.abs(((f - c + 1.5) % 1) - 0.5); return d >= a ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * d) / a); };
const de = (b) => [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w];
const pon = (b, q) => { const l = Math.hypot(...q) || 1; b.quaternion.set(q[0] / l, q[1] / l, q[2] / l, q[3] / l); };

// hueso: [cadera, columna, pecho, cabeza, brazo i, antebrazo i, brazo d, antebrazo d, muslo i, canilla i, pie i, muslo d, canilla d, pie d]
// (objetos con position y quaternion, cada uno respecto a su padre); suela: el talón y la punta respecto al tobillo;
// w: cuánto cojea; mv: cuánto camina (0 parado, 1 andando)
export function cojea(hueso, suela, w, mv, fase) {
  if (w < 1e-3) return;
  const [cad, col, pec, cab, bi, ai, bd, ad] = hueso;
  const m = w * mv, q = w * (1 - mv);
  const Q0 = de(cad), P0 = [cad.position.x, cad.position.y, cad.position.z];
  // dónde está cada tobillo y cómo pisa, antes de tocar nada
  const piernas = [8, 11].map((k, i) => {
    const [mu, ca, pi] = [hueso[k], hueso[k + 1], hueso[k + 2]], v = (b) => [b.position.x, b.position.y, b.position.z];
    const Gm = qmul(Q0, de(mu)), Gc = qmul(Gm, de(ca)), Gp = qmul(Gc, de(pi));
    const H = suma(P0, qrot(Q0, v(mu))), T = suma(suma(H, qrot(Gm, v(ca))), qrot(Gc, v(pi)));
    return { mu, ca, pi, i, vm: v(mu), vc: v(ca), vp: v(pi), Gp, H, T, bajo: Math.min(...suela.map((s) => T[1] + qrot(Gp, s)[1])) };
  });
  const piso = Math.min(piernas[0].bajo, piernas[1].bajo);
  // la carga en la pierna mala, el envión a la buena y el momento en que la mala va por el aire
  const carga = loma(fase, 0.98, 0.34), buena = loma(fase, 0.52, 0.3), aire = loma(fase, 0.55, 0.27);
  // cadera: se hunde al cargar en la mala, y se ladea hacia ese lado; sube, con la pierna estirada, sobre la buena; parado, el peso va en la buena (−z)
  const P1 = [P0[0] - 0.012 * m, P0[1] + m * (0.05 * buena - 0.022 * carga) - 0.024 * q, P0[2] + m * (0.026 * carga - 0.02 * buena) - 0.065 * q];
  const ladeo = m * (0.075 * carga - 0.085 * aire) - 0.045 * q;
  const Qc = qmul(qmul(qaxis(X, ladeo), qaxis(Z, -0.035 * m)), Q0);
  // tobillos: el paso más corto; la mala casi no se levanta, va tiesa y un poco abierta, y pisa plana
  for (const p of piernas) {
    const mala = p.i === 1;
    let G = p.Gp, T = p.T.slice();
    T[0] = P0[0] + (T[0] - P0[0]) * mezcla(1, PASO, m) + (mala ? 0.04 : -0.08) * m; // el pie bueno no pasa mucho del malo: llega casi hasta él
    if (mala) {
      const f = qrot(G, X), cab = Math.asin(Math.max(-1, Math.min(1, f[1]))), lado = [-f[2], 0, f[0]], l = Math.hypot(lado[0], lado[2]) || 1;
      G = qmul(qaxis([lado[0] / l, 0, lado[2] / l], -cab * 0.62 * m), G); // el pie más plano: ni talonea ni empuja con la punta
      const alto = p.bajo - piso; // cuánto levanta la suela
      const nuevo = Math.min(...suela.map((s) => T[1] + qrot(G, s)[1]));
      T[1] += piso + mezcla(alto, Math.min(alto, 0.035), 0.75 * m) - nuevo;
      T[2] += 0.035 * m * aire;
      T[0] += 0.1 * q;
      G = qmul(qaxis(Y, -0.12 * w), G); // la punta algo hacia afuera
    }
    p.G = G; p.T1 = T;
  }
  pon(cad, Qc); cad.position.set(P1[0], P1[1], P1[2]);
  const Qi = qconj(Qc);
  for (const p of piernas) {
    const Gm = qmul(Qc, de(p.mu)), Gc = qmul(Gm, de(p.ca)), H = suma(P1, qrot(Qc, p.vm)), K = suma(H, qrot(Gm, p.vc)), A = suma(K, qrot(Gc, p.vp));
    const r = twoBone(H, K, A, p.T1, qrot(Gm, Z)), Gm1 = qmul(r.t, Gm), Gc1 = qmul(r.s, Gc);
    pon(p.mu, qmul(Qi, Gm1)); pon(p.ca, qmul(qconj(Gm1), Gc1)); pon(p.pi, qmul(qconj(Gc1), p.G));
  }
  // el tronco: se echa adelante y hacia la pierna mala al cargarla; con el envión vuelve sobre la buena. La cabeza queda más derecha
  const gira = (b, padre, eje, a) => { const G = padre, qb = de(b); pon(b, qmul(qconj(G), qmul(qaxis(eje, a), qmul(G, qb)))); };
  const tx = m * (0.17 * carga - 0.05 * buena) + 0.075 * q, tz = -m * (0.05 + 0.09 * carga) - 0.03 * q;
  gira(col, de(cad), X, (tx - ladeo) * 0.5); gira(col, de(cad), Z, tz * 0.5);
  const Gcol = qmul(de(cad), de(col));
  gira(pec, Gcol, X, (tx - ladeo) * 0.5); gira(pec, Gcol, Z, tz * 0.5);
  const Gpec = qmul(Gcol, de(pec));
  gira(cab, Gpec, X, -tx * 0.6); gira(cab, Gpec, Z, -tz * 0.55 - 0.04 * m);
  // los brazos: el de la pierna mala casi no bracea y va recogido; el otro se abre para no perder el equilibrio
  gira(bd, Gpec, X, -0.05 * m); gira(bd, Gpec, Z, m * (0.06 - 0.16 * (loma(fase, 0.2, 0.5) - 0.5)));
  gira(ad, qmul(Gpec, de(bd)), Z, 0.3 * m);
  gira(bi, Gpec, X, -m * (0.1 + 0.16 * carga)); gira(ai, qmul(Gpec, de(bi)), Z, m * (0.12 + 0.2 * carga));
}
