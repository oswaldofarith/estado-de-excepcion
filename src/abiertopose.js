// La pose de quien maneja un carro sin techo ni puertas (abierto.js), sin three.js: se prueba sola en Node.
// Una sola pose por persona: sentada en su asiento, las palmas en el volante y las suelas en el piso. Como sus brazos y piernas no miden lo
// mismo que los del protagonista, se corrige en unas vueltas lo que le falta a cada mano y a cada pie (igual que en mototaxi.js).
import { planBoard, solvePose, puntoVolante, manosVolante } from './subir.js';
import { cuerpoVacio, posar, palma } from './peatonpose.js';
import { qrot } from './pisada.js';

// lo más bajo de la suela de un pie (j: su hueso), en el carro
export function suelaY(E, d, j, lado) {
  const q = [E.R[j * 4], E.R[j * 4 + 1], E.R[j * 4 + 2], E.R[j * 4 + 3]];
  let y = Infinity;
  for (const v of d.suela) y = Math.min(y, qrot(q, [v[0], v[1], v[2] * lado])[1]);
  return E.p[1] + (E.T[j * 3 + 1] + y) * E.s;
}
// d: su esqueleto (peatones3d.js) · S: las medidas del carro (boardSpec)
export function posaAbierto(d, S, s = S.talla) {
  const E = cuerpoVacio(), plan = planBoard(S, s), o = { q: new Float32Array(56), h: new Float32Array(3) }, P = plan.pose(plan.T);
  const pie = { L: S.floor, R: S.floor }, [L, R] = manosVolante(S, 0), mano = { L, R }, quiero = { L: puntoVolante(S, -1, 0, S.toma.palma), R: puntoVolante(S, 1, 0, S.toma.palma) };
  for (let vez = 0; vez < 10; vez++) {
    P.L = { ...P.L, y: pie.L }; P.R = { ...P.R, y: pie.R };
    P.handL = [[mano.L, 1]]; P.handR = [[mano.R, 1]];
    solvePose(P, { x: S.seat.x, z: -S.seat.d, yaw: 0, y: 0, s }, S.seat.y, () => 0, o);
    posar(E, d, o.q, 0, 0, 0, 1, [0, 0, 0, 1], S.seat.x, 0, -S.seat.d, s);
    E.p[1] = S.seat.y - E.T[1] * s; // la cadera, en el asiento
    for (const [k, lado, j] of [['L', -1, 10], ['R', 1, 13]]) {
      const p = palma(E, d, lado), Q = quiero[k];
      mano[k].x += (Q[0] - p[0]) * 0.8; mano[k].y += (Q[1] - p[1]) * 0.8; mano[k].d -= (Q[2] - p[2]) * 0.8;
      pie[k] += (S.floor - suelaY(E, d, j, lado)) * 0.8;
    }
  }
  return E;
}
