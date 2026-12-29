// La pose de los peatones en 3D (peatones3d.js), sin three ni DOM para poder probarla en Node. La multitud (crowd.js) calcula
// la pose de siempre; aquí pasa al esqueleto de cada modelo, con sus propios largos, y la cadera a la altura en que las
// suelas (o la espalda, si cayó) tocan el piso. Es la misma idea de peladopose.js, pero para muchos a la vez: no crea objetos
// en cada cuadro y termina en 14 matrices de 3×4 por persona, que el sombreador lee de una textura.
// También une de la mano a dos personas: tomados().
import { contorno } from './peladopose.js';
import { qfromTo } from './pisada.js';
import { medir, tronco, brazos } from './poses.js';
import { acomoda, cuerpoCubre, narizDe } from './cubrirse.js';

export const NB = 14;
const HU = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12];
const B = Object.fromEntries(HU.map((k, i) => [k, i]));
export const esBrazo = (j) => j >= B.armL && j <= B.foreR; // brazo o antebrazo, de cualquier lado
const ss = (a, b, v) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t); };
const lim = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- cuentas sobre arreglos planos (a, desde ao) ----------
const mul = (a, ao, b, bo, o, oo) => {
  const ax = a[ao], ay = a[ao + 1], az = a[ao + 2], aw = a[ao + 3], bx = b[bo], by = b[bo + 1], bz = b[bo + 2], bw = b[bo + 3];
  o[oo] = aw * bx + ax * bw + ay * bz - az * by; o[oo + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oo + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oo + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
const rot = (q, qo, x, y, z, o, oo) => { // o = q · (x, y, z)
  const qx = q[qo], qy = q[qo + 1], qz = q[qo + 2], qw = q[qo + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[oo] = x + qw * tx + qy * tz - qz * ty; o[oo + 1] = y + qw * ty + qz * tx - qx * tz; o[oo + 2] = z + qw * tz + qx * ty - qy * tx;
};
const eje = (o, x, y, z, a) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
const nrm = (q, o = 0) => { const l = Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]) || 1; q[o] /= l; q[o + 1] /= l; q[o + 2] /= l; q[o + 3] /= l; };
const _a = new Float64Array(4), _b = new Float64Array(4), _c = new Float64Array(4), _v = new Float64Array(3), _w = new Float64Array(3), q = new Float64Array(NB * 4);
// giro más corto de la dirección a hacia la b (no hace falta que sean unitarias)
const entre = (o, ax, ay, az, bx, by, bz) => {
  const la = Math.hypot(ax, ay, az) || 1, lb = Math.hypot(bx, by, bz) || 1, d = (ax * bx + ay * by + az * bz) / (la * lb);
  if (d < -0.9999) return eje(o, 0, 0, 1, Math.PI);
  o[0] = (ay * bz - az * by) / (la * lb); o[1] = (az * bx - ax * bz) / (la * lb); o[2] = (ax * by - ay * bx) / (la * lb); o[3] = 1 + d; nrm(o); return o;
};

// ---------- el esqueleto de un modelo ----------
// una articulación con su lado (armR…) manda sobre la que vale para los dos
// j: el archivo del modelo · pos: sus vértices · ji, jw: sus huesos y pesos
// est (peatones3d.js): { brazos: cuánto se abren, paso: cuánto de la zancada (la falda no deja más) }
export function esqueleto(j, pos, ji, jw, est = {}) {
  const J = j.juntas, joint = HU.map((k) => { const p = J[k] || J[k.replace(/[LR]$/, '')]; return [p[0], p[1], k.endsWith('L') ? -p[2] : p[2]]; });
  const menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const bind = joint.map(() => [0, 0, 0, 1]), off = joint.map((p, i) => (PARENT[i] < 0 ? p : menos(p, joint[PARENT[i]])));
  for (const s of ['L', 'R']) {
    for (const [a, b, c] of [['arm', 'fore', 'mano'], ['thigh', 'shin', 'foot']]) {
      const e = J[c + s] || J[c], E = [e[0], e[1], s === 'L' ? -e[2] : e[2]], d1 = menos(joint[B[b + s]], joint[B[a + s]]), d2 = menos(E, joint[B[b + s]]), l1 = Math.hypot(...d1), l2 = Math.hypot(...d2);
      bind[B[a + s]] = qfromTo([0, -1, 0], d1.map((v) => v / l1)); bind[B[b + s]] = qfromTo([0, -1, 0], d2.map((v) => v / l2));
      off[B[b + s]] = [0, -l1, 0]; if (c === 'foot') off[B[c + s]] = [0, -l2, 0];
    }
    bind[B['foot' + s]] = [...eje([], 0, 1, 0, (s === 'L' ? 1 : -1) * (j.abre || 0) * 0.6)]; // los pies, menos abiertos
  }
  // piel: girar de vuelta desde el reposo. Un punto p del modelo queda en T + R · conj(reposo) · (p − articulación)
  // quien lleva la mano a la correa del bolso no mece ese brazo: se queda como en su modelo
  let fija = null; if (J.armR) { fija = new Float64Array(8); fija.set(bind[B.armR], 0); const b = bind[B.armR]; mul([-b[0], -b[1], -b[2], b[3]], 0, bind[B.foreR], 0, fija, 4); }
  const bc = new Float64Array(NB * 4), O = new Float64Array(NB * 3), Jn = new Float64Array(NB * 3);
  for (let i = 0; i < NB; i++) { const b = bind[i]; bc.set([-b[0], -b[1], -b[2], b[3]], i * 4); O.set(off[i], i * 3); Jn.set(joint[i], i * 3); }
  const aHueso = (i, p) => { rot(bc, i * 4, p[0] - joint[i][0], p[1] - joint[i][1], p[2] - joint[i][2], _v, 0); return [_v[0], _v[1], _v[2]]; };
  const n = pos.length / 3, due = new Uint8Array(n);
  // un punto de la piel con todos sus huesos: [hueso, x, y, z visto desde él, peso, …]
  const piel = (i) => { const c = []; for (let t = 0; t < 4; t++) if (jw[i * 4 + t] > 0) c.push(ji[i * 4 + t], ...aHueso(ji[i * 4 + t], [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]), jw[i * 4 + t] / suma(i)); return c; };
  const suma = (i) => jw[i * 4] + jw[i * 4 + 1] + jw[i * 4 + 2] + jw[i * 4 + 3];
  for (let i = 0; i < n; i++) { let k = 0; for (let t = 1; t < 4; t++) if (jw[i * 4 + t] > jw[i * 4 + k]) k = t; due[i] = ji[i * 4 + k]; }
  // el centro de la palma derecha, visto desde el antebrazo
  const pal = [0, 0, 0]; let np = 0; const mano = J.manoR || J.mano;
  for (let i = 0; i < n; i++) if (due[i] === B.foreR && (J.manoR ? Math.hypot(pos[i * 3] - mano[0], pos[i * 3 + 1] - mano[1], pos[i * 3 + 2] - mano[2]) < 0.05 * j.alto && pos[i * 3 + 1] > mano[1] : pos[i * 3 + 1] < mano[1] - 0.012 * j.alto && pos[i * 3 + 1] > mano[1] - 0.056 * j.alto)) { np++; for (let k = 0; k < 3; k++) pal[k] += pos[i * 3 + k]; }
 
  const borde = contorno(pos, due, (j, p) => p).map(([j, x, y, z]) => { let i = 0; while (due[i] !== j || pos[i * 3] !== x || pos[i * 3 + 1] !== y || pos[i * 3 + 2] !== z) i++; return { pierna: j >= B.thighL, c: piel(i) }; });
  const conj = [bc[B.footR * 4], bc[B.footR * 4 + 1], bc[B.footR * 4 + 2], bc[B.footR * 4 + 3]];
  const suela = j.suela.map((s) => { rot(conj, 0, s[0], s[1], s[2], _v, 0); return [_v[0], _v[1], _v[2]]; });
  const muneca = J.manoR ? [...J.mano] : J.mano, largo = J.manoR ? { ...joint, 6: J.arm, 7: J.fore } : joint; // la mano que va en la correa está doblada: se mide la otra
  const gesto = medir(pos, due, Object.assign([...joint], largo), muneca, est.gesto);
  const centro = np ? aHueso(B.foreR, pal.map((v) => v / np)) : [0, -0.4, 0], cubre = cuerpoCubre(off, centro, narizDe(pos, due, joint[B.head]));
  return { gesto, cubre, off: O, bc, J: Jn, suela, palma: centro, cuerpo: borde, pierna: (J.thigh[1] - J.foot[1]) / 0.83, brazos: est.brazos ?? 0.13, paso: est.paso ?? 1, codo: est.codo ?? 0.1, fija, recto: est.recto || 0 };
}

// lo que se guarda de cada persona en cada cuadro: giros y lugar de sus huesos (en su cuerpo) y dónde está parada
export const cuerpoVacio = () => ({ R: new Float64Array(NB * 4), T: new Float64Array(NB * 3), q0: new Float64Array(4), p: new Float64Array(3), s: 1, quieta: 0, g: null }); // quieta: cuánto está parada (0 andando, 1 quieta) · g: su gesto (poses.js)

// parada, la captura dobla las rodillas: aquí la cadera sube lo que den las piernas, y cada pie se queda donde estaba, apoyado igual
// (así, con un pie en la vereda y otro en la calle, la rodilla del que está más arriba sigue doblada)
const _pier = [new Float64Array(6), new Float64Array(6)];
function enderezar(r, O) {
  let sube = Infinity;
  for (let i = 0; i < 2; i++) {
    const [m, c, f] = PIERNAS[i], P = _pier[i], l1 = -O[c * 3 + 1], l2 = -O[f * 3 + 1];
    mul(q, 0, q, m * 4, _a, 0); mul(_a, 0, q, c * 4, _b, 0); rot(_a, 0, 0, -l1, 0, _v, 0); rot(_b, 0, 0, -l2, 0, _w, 0);
    P[0] = _v[0] + _w[0]; P[1] = _v[1] + _w[1]; P[2] = _v[2] + _w[2]; P[3] = l1; P[4] = l2;
    const h2 = P[0] * P[0] + P[2] * P[2], L = (l1 + l2) * 0.997; if (h2 > L * L * 0.4 || P[1] > -0.6 * L) return; // sentada o a media caída: no
    sube = Math.min(sube, Math.sqrt(L * L - h2) + P[1]);
  }
  sube *= r; if (!(sube > 0.002)) return;
  for (let i = 0; i < 2; i++) {
    const [m, c, f] = PIERNAS[i], [x, y, z, l1, l2] = _pier[i], y1 = y - sube, D2 = x * x + y1 * y1 + z * z;
    mul(q, 0, q, m * 4, _a, 0); mul(_a, 0, q, c * 4, _b, 0); mul(_b, 0, q, f * 4, _c, 0); // _c: cómo está girado el pie
    // la rodilla: el mismo eje, con el ángulo que pide el largo nuevo
    const o = c * 4, n = Math.hypot(q[o], q[o + 1], q[o + 2]), g = q[o + 3] < 0 ? -1 : 1, t = Math.acos(lim((D2 - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1)) / 2;
    if (n < 1e-4) continue;
    const k = (Math.sin(t) / n) * g; q[o] *= k; q[o + 1] *= k; q[o + 2] *= k; q[o + 3] = Math.cos(t);
    // el muslo: gira lo justo para que el tobillo caiga en su sitio
    mul(_a, 0, q, o, _b, 0); rot(_a, 0, 0, -l1, 0, _v, 0); rot(_b, 0, 0, -l2, 0, _w, 0);
    entre(_b, _v[0] + _w[0], _v[1] + _w[1], _v[2] + _w[2], x, y1, z);
    mul(_b, 0, _a, 0, _a, 0); _b[0] = -q[0]; _b[1] = -q[1]; _b[2] = -q[2]; _b[3] = q[3]; mul(_b, 0, _a, 0, q, m * 4);
    mul(_a, 0, q, o, _b, 0); _b[0] = -_b[0]; _b[1] = -_b[1]; _b[2] = -_b[2]; mul(_b, 0, _c, 0, q, f * 4);
  }
}
const PIERNAS = [[B.thighL, B.shinL, B.footL], [B.thighR, B.shinR, B.footR]];
const MANO = 0.09; // m sobre el plano en que descansa: con manga gruesa y un brazo encima de la vereda, menos se hunde
const MIRA = 0.3; // rad: lo más que voltea la cabeza sin pelear
// E: cuerpoVacio() · d: esqueleto() · Q, hx, hy, hz, pelea, q0, x, y, z, s: lo que entrega crowd.js a h.m3
// alza: lo que y ya trae de más por estar tendida (q0 la acuesta): aquí se cambia por lo que necesita este cuerpo
// gx, gz: cuánto sube el piso por metro, si está tendida en una rampa o un bordillo
export function posar(E, d, Q, hx, hy, hz, pelea, q0, x, y, z, s, alza = 0, gx = 0, gz = 0) {
  const { R, T } = E, O = d.off;
  for (let k = 0; k < NB * 4; k++) q[k] = Q[k];
  for (let j = 0; j < NB; j++) nrm(q, j * 4);
  const suelto = 1 - pelea;
  const falda = Math.max(suelto, 0.65); // al caer la falda tampoco deja abrir del todo
  if (d.paso < 1) for (let j = B.thighL; j < NB; j++) if (j !== B.footL && j !== B.footR) { const o = j * 4, k = 1 - (1 - d.paso) * falda, g = q[o + 3] < 0 ? -1 : 1; q[o] *= k; q[o + 1] *= k; q[o + 2] *= k; q[o + 3] = q[o + 3] * k + (1 - k) * g; nrm(q, o); }
  if (suelto > 0.01) for (const lado of LADOS) { // los brazos, algo más abiertos que en la figura de la multitud
    eje(_a, 1, 0, 0, -lado.s * d.brazos * suelto); mul(_a, 0, q, lado.a * 4, q, lado.a * 4);
    eje(_a, 0, 0, 1, d.codo * suelto); mul(q, lado.f * 4, _a, 0, q, lado.f * 4);
  }
  const agarra = Math.max(suelto, 0.85); // al caer no suelta la correa
  if (d.fija) for (let t = 0; t < 2; t++) {
    const o = (B.armR + t) * 4, f = t * 4, sg = q[o] * d.fija[f] + q[o + 1] * d.fija[f + 1] + q[o + 2] * d.fija[f + 2] + q[o + 3] * d.fija[f + 3] < 0 ? -1 : 1;
    for (let k = 0; k < 4; k++) q[o + k] = q[o + k] * (1 - agarra) + d.fija[f + k] * sg * agarra;
    nrm(q, o);
  }
  if (pelea > 0 && d.cubre) acomoda(q, d.cubre, pelea, d.fija ? 0 : -1); // los puños, delante de su cara (a quien lleva bolso, solo el izquierdo)
  // tronco, y la cabeza: tendido descansa hacia atrás; de pie mira casi al frente, con un vaivén corto
  mul(q, 0, q, 4, _c, 0); mul(_c, 0, q, 8, _c, 0);
  rot(_c, 0, 0, 1, 0, _v, 0);
  const echado = 1 - ss(0.1, 0.55, _v[1]);
  if (echado > 0) { eje(_a, 0, 0, 1, 0.34 * echado); mul(q, 12, _a, 0, q, 12); }
  let quieto = suelto * (1 - echado);
  if (d.recto * E.quieta * quieto > 0.01) enderezar(d.recto * E.quieta * quieto, O);
  const ge = E.g && E.g.w > 0 && quieto > 0.5 ? E.g : null; if (ge) { tronco(q, ge, d.gesto, E.quieta); quieto *= 1 - ge.cab; mul(q, 0, q, 4, _c, 0); mul(_c, 0, q, 8, _c, 0); }
  if (quieto > 0.01) {
    mul(_c, 0, q, 12, _b, 0); rot(_b, 0, 1, 0, 0, _v, 0);
    if (Math.hypot(_v[0], _v[2]) > 0.2) {
      const giro = Math.atan2(_v[2], _v[0]), g = MIRA * Math.tanh(giro / MIRA);
      eje(_a, 0, 1, 0, giro - g); mul(_a, 0, _b, 0, _a, 0); // la misma cabeza, volteada solo g
      const gy = Math.sin(-g / 2), gw = Math.cos(g / 2), sg = _a[1] * gy + _a[3] * gw < 0 ? -1 : 1;
      _a[0] *= 0.5; _a[1] = _a[1] * 0.5 + gy * sg * 0.5; _a[2] *= 0.5; _a[3] = _a[3] * 0.5 + gw * sg * 0.5; nrm(_a);
      const s0 = _a[0] * _b[0] + _a[1] * _b[1] + _a[2] * _b[2] + _a[3] * _b[3] < 0 ? -1 : 1;
      for (let k = 0; k < 4; k++) _b[k] = _b[k] * (1 - quieto) + _a[k] * s0 * quieto;
      nrm(_b); _c[0] = -_c[0]; _c[1] = -_c[1]; _c[2] = -_c[2]; mul(_c, 0, _b, 0, q, 12);
    }
  }
  // dónde queda cada hueso, con la cadera en el origen
  for (let j = 0; j < NB; j++) {
    const p = PARENT[j];
    if (p < 0) { for (let k = 0; k < 4; k++) R[k] = q[k]; T[0] = T[1] = T[2] = 0; continue; }
    mul(R, p * 4, q, j * 4, R, j * 4); rot(R, p * 4, O[j * 3], O[j * 3 + 1], O[j * 3 + 2], _v, 0);
    T[j * 3] = T[p * 3] + _v[0]; T[j * 3 + 1] = T[p * 3 + 1] + _v[1]; T[j * 3 + 2] = T[p * 3 + 2] + _v[2];
  }
  if (ge) brazos(R, T, ge, d.gesto); else if (E.g) E.g.manos[0].on = E.g.manos[1].on = false;
  let bajo = Infinity;
  for (const lado of LADOS) for (const v of d.suela) { rot(R, lado.pie * 4, v[0], v[1], v[2] * lado.s, _v, 0); bajo = Math.min(bajo, T[lado.pie * 3 + 1] + _v[1]); }
  if (echado > 0 || pelea > 0 || (!ge && T[B.head * 3 + 1] < 0.5)) {
    for (const p of d.cuerpo) { enPiel(E, p.c); bajo = Math.min(bajo, _p[1]); }
    for (const lado of LADOS) { // un puño que quedaría bajo el piso: el brazo se abre desde el hombro
      const a = lado.a, f = lado.f; rot(R, f * 4, d.palma[0], d.palma[1], d.palma[2] * lado.s, _v, 0);
      const vx = T[f * 3] + _v[0] - T[a * 3], vy = T[f * 3 + 1] + _v[1] - T[a * 3 + 1], vz = T[f * 3 + 2] + _v[2] - T[a * 3 + 2], m = Math.hypot(vx, vz), falta = bajo + 0.055 + 0.035 * echado - T[a * 3 + 1];
      if (vy >= falta || m < 1e-3) continue;
      const l = Math.hypot(m, vy); eje(_a, -vz / m, 0, vx / m, Math.min(1.5, Math.asin(lim(falta / l, -1, 1)) - Math.asin(vy / l)));
      gira(E, a, f, _a, O);
    }
  }
  const cx = hx * d.pierna + O[0] + (ge ? ge.dx : 0), cz = hz * d.pierna;
  for (let j = 0; j < NB; j++) { T[j * 3] += cx; T[j * 3 + 1] -= bajo; T[j * 3 + 2] += cz; }
  if (ge) for (const m of ge.manos) if (m.on) { m.P[0] += cx; m.P[1] -= bajo; m.P[2] += cz; }
  for (let k = 0; k < 4; k++) E.q0[k] = q0[k];
  E.p[0] = x; E.p[1] = y; E.p[2] = z; E.s = s;
  if (alza !== 0) { // tendida: lo más bajo de su cuerpo toca el piso
    // acostada se apoya en los talones y en la espalda (o la cadera), no solo en los talones: se nivela a lo largo
    rot(q0, 0, 0, 1, 0, _w, 0);
    const l = Math.hypot(_w[0], _w[2]), ux = _w[0] / (l || 1), uz = _w[2] / (l || 1), cuanto = ss(0.75, 0.97, l);
    for (let vez = 0; vez < 3 && cuanto > 0; vez++) {
      let hp = Infinity, ap = 0, hc = Infinity, ac = 0;
      const ve = (pierna) => { rot(E.q0, 0, _p[0], _p[1], _p[2], _w, 0); const h = _w[1] - gx * _w[0] - gz * _w[2], a = _w[0] * ux + _w[2] * uz; if (pierna) { if (h < hp) { hp = h; ap = a; } } else if (h < hc) { hc = h; ac = a; } };
      for (const p of d.cuerpo) { enPiel(E, p.c); ve(p.pierna); }
      for (const lado of LADOS) for (const v of d.suela) { enHueso(E, lado.pie, v[0], v[1], v[2] * lado.s); ve(true); }
      if (ac - ap < 0.25) break;
      eje(_a, -uz, 0, ux, lim((hp - hc) / (ac - ap), -0.3, 0.3) * cuanto); mul(_a, 0, E.q0, 0, E.q0, 0);
    }
    if (d.recto && cuanto > 0) { // los brazos que quedarían bajo la vereda se abren desde el hombro
      let suelo = Infinity; const n = Math.hypot(gx, 1, gz); _c[0] = -E.q0[0]; _c[1] = -E.q0[1]; _c[2] = -E.q0[2]; _c[3] = E.q0[3]; rot(_c, 0, -gx / n, 1 / n, -gz / n, _n, 0); // _n: hacia arriba, vista desde el cuerpo
      for (const p of d.cuerpo) { enPiel(E, p.c); suelo = Math.min(suelo, _p[0] * _n[0] + _p[1] * _n[1] + _p[2] * _n[2]); }
      for (const lado of LADOS) for (const mano of [false, true]) {
        const { a, f } = lado; if (mano) enHueso(E, f, d.palma[0], d.palma[1], d.palma[2] * lado.s); else for (let k = 0; k < 3; k++) _p[k] = T[f * 3 + k];
        const vx = _p[0] - T[a * 3], vy = _p[1] - T[a * 3 + 1], vz = _p[2] - T[a * 3 + 2], l = Math.hypot(vx, vy, vz), h = vx * _n[0] + vy * _n[1] + vz * _n[2], falta = suelo + MANO - (T[a * 3] * _n[0] + T[a * 3 + 1] * _n[1] + T[a * 3 + 2] * _n[2]);
        if (h >= falta || l < 1e-3) continue;
        const ex = vy * _n[2] - vz * _n[1], ey = vz * _n[0] - vx * _n[2], ez = vx * _n[1] - vy * _n[0], m = Math.hypot(ex, ey, ez); if (m < 1e-3) continue;
        eje(_a, ex / m, ey / m, ez / m, Math.min(0.9, Math.asin(lim(falta / l, -1, 1)) - Math.asin(lim(h / l, -1, 1))) * cuanto); gira(E, a, f, _a, O);
      }
    }
    let min = Infinity; const ve = () => { rot(E.q0, 0, _p[0], _p[1], _p[2], _w, 0); min = Math.min(min, _w[1] - gx * _w[0] - gz * _w[2]); };
    for (const p of d.cuerpo) { enPiel(E, p.c); ve(); }
    for (const lado of LADOS) { enHueso(E, lado.f, d.palma[0], d.palma[1], d.palma[2] * lado.s); ve(); for (const v of d.suela) { enHueso(E, lado.pie, v[0], v[1], v[2] * lado.s); ve(); } }
    E.p[1] = y - alza - (min - 0.005) * s;
  }
}
// un punto del cuerpo, visto desde un hueso o de la piel (con todos los suyos), en _p
const _p = new Float64Array(3), _n = new Float64Array(3);
const enHueso = (E, j, x, y, z) => { rot(E.R, j * 4, x, y, z, _p, 0); for (let k = 0; k < 3; k++) _p[k] += E.T[j * 3 + k]; };
const enPiel = (E, c) => { let x = 0, y = 0, z = 0; for (let i = 0; i < c.length; i += 5) { const j = c[i], w = c[i + 4]; rot(E.R, j * 4, c[i + 1], c[i + 2], c[i + 3], _v, 0); x += w * (E.T[j * 3] + _v[0]); y += w * (E.T[j * 3 + 1] + _v[1]); z += w * (E.T[j * 3 + 2] + _v[2]); } _p[0] = x; _p[1] = y; _p[2] = z; };
const LADOS = [{ s: -1, a: B.armL, f: B.foreL, pie: B.footL }, { s: 1, a: B.armR, f: B.foreR, pie: B.footR }];
// gira el brazo entero (hombro a y antebrazo f) por g, en el espacio del cuerpo
function gira({ R, T }, a, f, g, O) {
  mul(g, 0, R, a * 4, R, a * 4); mul(g, 0, R, f * 4, R, f * 4); rot(R, a * 4, O[f * 3], O[f * 3 + 1], O[f * 3 + 2], _v, 0);
  for (let k = 0; k < 3; k++) T[f * 3 + k] = T[a * 3 + k] + _v[k];
}

// dónde le queda el tobillo f (i: 0 izquierdo, 1 derecho) con sus propios largos; M: los huesos de la multitud (crowd.js)
export function tobillo(d, M, f, hx, hz) {
  const o = [hx * d.pierna + d.off[0], 0, hz * d.pierna];
  for (const [m, j] of [[0, f - 2], [f - 2, f - 1], [f - 1, f]]) for (let a = 0; a < 3; a++) o[a] += M[m * 12 + a * 4] * d.off[j * 3] + M[m * 12 + a * 4 + 1] * d.off[j * 3 + 1] + M[m * 12 + a * 4 + 2] * d.off[j * 3 + 2];
  return o;
}

// las 14 matrices de la persona (3 filas de 4 números cada una) en out, desde o
export function matrices(E, d, out, o) {
  const { R, T, q0, p, s } = E;
  for (let j = 0; j < NB; j++) {
    mul(R, j * 4, d.bc, j * 4, _a, 0); rot(_a, 0, d.J[j * 3], d.J[j * 3 + 1], d.J[j * 3 + 2], _v, 0);
    rot(q0, 0, T[j * 3] - _v[0], T[j * 3 + 1] - _v[1], T[j * 3 + 2] - _v[2], _w, 0); mul(q0, 0, _a, 0, _b, 0);
    const X = _b[0], Y = _b[1], Z = _b[2], W = _b[3], i = o + j * 12;
    out[i] = (1 - 2 * (Y * Y + Z * Z)) * s; out[i + 1] = 2 * (X * Y - W * Z) * s; out[i + 2] = 2 * (X * Z + W * Y) * s; out[i + 3] = p[0] + _w[0] * s;
    out[i + 4] = 2 * (X * Y + W * Z) * s; out[i + 5] = (1 - 2 * (X * X + Z * Z)) * s; out[i + 6] = 2 * (Y * Z - W * X) * s; out[i + 7] = p[1] + _w[1] * s;
    out[i + 8] = 2 * (X * Z - W * Y) * s; out[i + 9] = 2 * (Y * Z + W * X) * s; out[i + 10] = (1 - 2 * (X * X + Y * Y)) * s; out[i + 11] = p[2] + _w[2] * s;
  }
}

// ---------- de la mano ----------
const _S = new Float64Array(3), _S2 = new Float64Array(3), H = new Float64Array(3);
const alMundo = (E, j, dx, dy, dz, o) => { rot(E.R, j * 4, dx, dy, dz, _v, 0); rot(E.q0, 0, E.T[j * 3] + _v[0], E.T[j * 3 + 1] + _v[1], E.T[j * 3 + 2] + _v[2], o, 0); for (let k = 0; k < 3; k++) o[k] = o[k] * E.s + E.p[k]; return o; };
export const palma = (E, d, lado, o = [0, 0, 0]) => alMundo(E, lado < 0 ? B.foreL : B.foreR, d.palma[0], d.palma[1], d.palma[2] * lado, o);
// lleva la palma de ese lado al punto P del mundo, doblando el codo hacia atrás (atras) y un poco hacia afuera
function alcanza(E, d, lado, P, afuera) {
  const { R, T } = E, a = lado < 0 ? B.armL : B.armR, f = a + 1, O = d.off;
  // P en el cuerpo
  _w[0] = (P[0] - E.p[0]) / E.s; _w[1] = (P[1] - E.p[1]) / E.s; _w[2] = (P[2] - E.p[2]) / E.s;
  _c[0] = -E.q0[0]; _c[1] = -E.q0[1]; _c[2] = -E.q0[2]; _c[3] = E.q0[3]; rot(_c, 0, _w[0], _w[1], _w[2], _w, 0);
  const px = _w[0], py = _w[1], pz = _w[2], sx = T[a * 3], sy = T[a * 3 + 1], sz = T[a * 3 + 2];
  const l1 = Math.hypot(O[f * 3], O[f * 3 + 1], O[f * 3 + 2]), l2 = Math.hypot(d.palma[0], d.palma[1], d.palma[2]);
  let ux = px - sx, uy = py - sy, uz = pz - sz; const D0 = Math.hypot(ux, uy, uz) || 1, D = lim(D0, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.999);
  ux /= D0; uy /= D0; uz /= D0;
  const c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), al = l1 * c, h = l1 * Math.sqrt(Math.max(0, 1 - c * c));
  let bx = -1, by = -0.25, bz = lado * afuera; const k = bx * ux + by * uy + bz * uz; bx -= k * ux; by -= k * uy; bz -= k * uz; const lb = Math.hypot(bx, by, bz) || 1;
  const ex = ux * al + bx / lb * h, ey = uy * al + by / lb * h, ez = uz * al + bz / lb * h;
  // el hombro
  rot(R, a * 4, O[f * 3], O[f * 3 + 1], O[f * 3 + 2], _v, 0); entre(_a, _v[0], _v[1], _v[2], ex, ey, ez); gira(E, a, f, _a, O);
  // el antebrazo
  rot(R, f * 4, d.palma[0], d.palma[1], d.palma[2] * lado, _v, 0);
  entre(_a, _v[0], _v[1], _v[2], ux * D - ex, uy * D - ey, uz * D - ez); mul(_a, 0, R, f * 4, R, f * 4);
}
export const alcance = (E, d) => (Math.hypot(d.off[B.foreR * 3], d.off[B.foreR * 3 + 1], d.off[B.foreR * 3 + 2]) + Math.hypot(...d.palma)) * E.s;
// une la mano del lado la de A (grande) con la del lado lb de C (chico). mece: cuánto adelanta la mano con el paso (m)
export function tomados(A, dA, la, C, dC, lb, mece = 0) {
  alMundo(A, la < 0 ? B.armL : B.armR, 0, 0, 0, _S); alMundo(C, lb < 0 ? B.armL : B.armR, 0, 0, 0, _S2);
  const rA = alcance(A, dA), rC = alcance(C, dC), piso = Math.min(A.p[1], C.p[1]);
  rot(A.q0, 0, 1, 0, 0, _w, 0); const fx = _w[0], fz = _w[2]; // hacia adelante
  // la mano, a un tercio del camino entre los dos hombros y algo por debajo del hombro del niño
  const u = 0.36; for (let k = 0; k < 3; k += 2) H[k] = _S[k] + (_S2[k] - _S[k]) * u + (k ? fz : fx) * (0.035 * A.s + mece);
  H[1] = _S2[1] - rC * 0.36 + (A.p[1] - piso) * 0.5;
  for (let it = 0; it < 4; it++) { cerca(_S2, rC * 0.94); cerca(_S, rA * 0.975); }
  const dx = _S2[0] - _S[0], dz = _S2[2] - _S[2], l = Math.hypot(dx, dz) || 1, g = 0.011 * A.s; // las palmas, una contra otra
  _Pa[0] = H[0] - dx / l * g; _Pa[1] = H[1] + g; _Pa[2] = H[2] - dz / l * g; _Pc[0] = H[0] + dx / l * g; _Pc[1] = H[1] - g; _Pc[2] = H[2] + dz / l * g;
  alcanza(A, dA, la, _Pa, 0.35); alcanza(C, dC, lb, _Pc, 0.2);
}
const _Pa = new Float64Array(3), _Pc = new Float64Array(3);
const cerca = (S, r) => { const x = H[0] - S[0], y = H[1] - S[1], z = H[2] - S[2], l = Math.hypot(x, y, z); if (l > r) { const k = r / l; H[0] = S[0] + x * k; H[1] = S[1] + y * k; H[2] = S[2] + z * k; } };
