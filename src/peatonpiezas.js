// Lo que llevan encima los peatones en 3D: la gorra, las gafas, la cartera, la mochila… son las mismas piezas de la multitud
// (pedbody.js), que las dibuja con sus instancias de siempre. Aquí se mide cada modelo y sale, para cada pieza, cómo pasa del cuerpo de
// la multitud a ese cuerpo: matrices de 3 filas × 4 números. Todo en reposo, de pie y mirando a +x.
import { PB, HEAD_Y } from './pedbody.js';
import { esBrazo } from './peatonpose.js';

const PECHO = 1.283, CADERA = 1.004, HOMBRO = 1.51; // las alturas del pecho y la cadera de los modelos adultos, y del hombro de la multitud
const MANO = [0.01, 0.86, 0.252]; // la mano derecha de la multitud (crowd.js)

// las medidas de un modelo · j: su archivo · T: lo suyo en peatonropa.js
export function medidas(j, pos, ji, jw, T) {
  const n = pos.length / 3, yc = T.ojos + 0.04, chico = j.juntas.head[1] < 1.5;
  const caja = (ok) => { let a = Infinity, b = -Infinity, c = 0; for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = Math.abs(pos[i * 3 + 2]); if (!ok(x, y, z, i)) continue; if (x < a) a = x; if (x > b) b = x; if (z > c) c = z; } return a > b ? [-0.15, 0.15, 0.2] : [a, b, c]; };
  const due = (i) => { let k = 0; for (let t = 1; t < 4; t++) if (jw[i * 4 + t] > jw[i * 4 + k]) k = t; return ji[i * 4 + k]; };
  const en = (y, y0, d) => Math.abs(y - y0) < d;
  const c = caja((x, y) => en(y, yc, 0.022)), cara = caja((x, y, z) => en(y, T.ojos, 0.02) && z > 0.02 && z < 0.062), sien = caja((x, y) => en(y, T.ojos, 0.02));
  const torso = caja((x, y, z, i) => en(y, 1.2, 0.07) && z < 0.19 && !esBrazo(due(i))), alto = caja((x, y, z) => en(y, 1.35, 0.04) && z < 0.12), hombro = caja((x, y) => en(y, 1.4, 0.03)), cad = caja((x, y, z, i) => en(y, 0.95, 0.06) && !esBrazo(due(i)));
  const x0 = Math.max(c[0], chico ? -0.17 : -0.128), x1 = c[1]; // el moño de la señora queda afuera de la gorra
  return { casco: { x: (x0 + x1) / 2, y: yc, rx: (x1 - x0) / 2 + 0.006, rz: c[2] + 0.006 }, cara: cara[1], sien: sien[2], torso, alto, hombro: hombro[2], cad, chico, ojos: T.ojos, dy: Math.min(0, j.juntas.chest[1] - PECHO), dc: Math.min(0, j.juntas.hips[1] - CADERA), dh: j.juntas.arm[1] - HOMBRO };
}

// de la multitud a este modelo, pieza por pieza · d: esqueleto() del modelo
export function piezas(M, d, T) {
  const A = {}, k = M.casco, top = 1.872 - k.y, pon = (id, sx, sy, sz, desde, hasta) => { A[id] = Float32Array.from([sx, 0, 0, hasta[0] - sx * desde[0], 0, sy, 0, hasta[1] - sy * desde[1], 0, 0, sz, (hasta[2] || 0) - sz * (desde[2] || 0)]); };
  // un tramo [a, b] de la multitud pasa al tramo [p, q] del modelo
  const tramo = (id, a, b, p, q, sy, y0, y1, sz) => { const s = (q - p) / (b - a); pon(id, s, sy, sz, [a, y0], [p, y1]); };
  pon('cap', k.rx / 0.129, top / 0.125, k.rz / 0.113, [-0.008, HEAD_Y + 0.045], [k.x, k.y]);
  pon('hat', (k.rx * 1.03) / 0.12, 1, (k.rz * 1.03) / 0.12, [0, HEAD_Y + 0.075], [k.x, k.y + 0.004]);
  pon('felt', (k.rx * 1.03) / 0.12, 1, (k.rz * 1.03) / 0.117, [0, HEAD_Y + 0.072], [k.x, k.y + 0.004]);
  const g = T.gafas || Math.min(1.14, M.sien / 0.098) * (M.chico ? 1.12 : 1); // con el pelo largo, las patas van por debajo
  pon('glasses', 1, 1.12 * (M.chico ? 1.25 : 1), g, [0.118, HEAD_Y + 0.006], [M.cara + 0.004, M.ojos]);
  if (M.chico) pon('hairL', k.rx / 0.118, 1.25, k.rz / 0.106, [0, HEAD_Y], [k.x, M.ojos + 0.03]); // la niña: pelo largo
  tramo('bolso', -0.17, 0.205, M.torso[0] - 0.014, M.torso[1] + 0.012, 1, 1.0, 1.0 + M.dy, (M.cad[2] + 0.04) / 0.255);
  { const s = M.chico ? 0.86 : 1; pon('mochila', s, s, s, [-0.165, 1.22], [M.alto[0] + 0.014, 1.22 + M.dy]); }
  if (!T.vestido) tramo('skirt', -0.163, 0.163, M.cad[0] - (M.chico ? 0.035 : 0.012), M.cad[1] + (M.chico ? 0.045 : 0.012), 1.1, 0.92, 0.94 + M.dc, (M.cad[2] + 0.014) / 0.19);
  if (!T.vestido) tramo('longskirt', -0.167, 0.167, M.cad[0] - 0.012, M.cad[1] + 0.012, 1.02, 0.92, 0.94 + M.dc, (M.cad[2] + 0.014) / 0.19);
  for (const id of ['shawl', 'poncho', 'necklace', 'braid']) tramo(id, -0.21, 0.27, Math.min(-0.21, M.alto[0] - 0.045), Math.max(0.25, M.torso[1] + 0.055), 1, 1.5, 1.5 + M.dh, Math.max(1, (M.hombro + 0.04) / 0.33));
  // en la mano derecha: gira con el antebrazo, que en el modelo está más abierto. Al revés de d.bc está el giro de reposo
  const f = PB.foreR, [x, y, z, w] = [-d.bc[f * 4], -d.bc[f * 4 + 1], -d.bc[f * 4 + 2], d.bc[f * 4 + 3]];
  const R = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], v = d.palma, a = new Float32Array(12);
  for (let r = 0; r < 3; r++) { let t = d.J[f * 3 + r]; for (let c = 0; c < 3; c++) { a[r * 4 + c] = R[r * 3 + c]; t += R[r * 3 + c] * (v[c] - MANO[c]); } a[r * 4 + 3] = t; }
  A.phone = a;
  return A;
}
