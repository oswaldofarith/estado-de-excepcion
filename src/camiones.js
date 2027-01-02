// Los camiones viejos de la calle, la Ford F-600, la chiva fiestera, las tres Chevrolet Kodiak y las tres Hino Dutro, en su versión de cajas: es la que se ve
// mientras baja su modelo de verdad (car3d.js; los arman pipeline/f600-chiva, pipeline/kodiak y pipeline/hino-dutro) y de la que salen los trozos que saltan en un choque. Adelante es +X.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';

// (vidrio, negro, llanta y cromo, los mismos tonos de carbody.js: de ellos sale cuánto brilla cada uno)
const VIDRIO = '#1c2833', NEGRO = '#17181a', LLANTA = '#131313', CROMO = '#b4b9be', MADERA = '#8a5a35', CREMA = '#e9dcc0', PLACA = '#e7e6df';
// medidas: las mismas del modelo
const F600 = { xf: 2.427, xt: -1.701, r: 0.516, z: 0.93, faro: [3.36, 1.13, 0.78], cola: [-3.38, 0.78, 0.86] };
const CHIVA = { xf: 2.918, xt: -1.638, r: 0.473, z: 0.9, faro: [3.78, 1.135, 0.76], cola: [-3.86, 0.8, 0.9] };
// las Kodiak: zf y zt, dónde van las ruedas de adelante y las de atrás (la 4x4 las lleva simples)
const KODIAK = { xf: 1.999, xt: -1.513, r: 0.5, zf: 1.075, zt: 0.93, faro: [2.73, 1.42, 0.72] };
const K4X4 = { ...KODIAK, zt: 1.075, simple: true, cola: [-2.76, 1.235, 1.07] }, VOLQUETA = { ...KODIAK, cola: [-2.69, 1.63, 1.158] }, TANQUERO = { ...KODIAK, cola: [-2.24, 0.8, 0.67] };
// las Hino Dutro: la cabina encima del motor, sin trompa
const DUTRO = { xf: 1.696, xt: -1.202, r: 0.384, zf: 0.865, zt: 0.765, faro: [2.69, 0.86, 0.74], cola: [-2.72, 0.62, 0.82] };
const DE = { 'dutro-furgon': DUTRO, 'dutro-gas': DUTRO, 'dutro-cerdos': DUTRO, f600: F600, chiva: CHIVA, kodiak4x4: K4X4, volqueta: VOLQUETA, tanquero: TANQUERO };
const dos = (fn) => { fn(1); fn(-1); };

// cual: una de DE; lejos: sin los detalles chicos
export function camion(cual, color, lejos = false) {
  const b = new Builder(), T = DE[cual], caja = (x, y, z, sx, sy, sz, c, rz = 0) => b.addGeometry(PRIM.box, M(x, y, z, sx, sy, sz, 0, 0, rz), c);
  const aro = new THREE.CylinderGeometry(0.5, 0.5, 1, lejos ? 8 : 14);
  for (const [x, ancho, z] of [[T.xf, 0.24, T.zf ?? T.z + 0.05], [T.xt, T.simple ? 0.3 : 0.5, T.zt ?? T.z - 0.06]]) dos((s) => {
    b.addGeometry(aro, M(x, T.r, s * z, T.r * 2, ancho, T.r * 2, 0, Math.PI / 2), LLANTA);
    if (!lejos) b.addGeometry(aro, M(x, T.r, s * (z + ancho / 2), T.r * 1.1, 0.03, T.r * 1.1, 0, Math.PI / 2), '#b9bdc1');
  });
  aro.dispose();
  // el morro y la cabina, corridos a donde los tiene cada uno
  const morro = (x0, x1, cab0, techo) => { // x0..x1 el capó, cab0..x0 la cabina
    const xm = (x0 + x1) / 2, L = x1 - x0, cm = (cab0 + x0) / 2, C = x0 - cab0;
    caja(xm, 1.12, 0, L, 0.56, 1.72, color); caja(xm - 0.04, 1.44, 0, L - 0.1, 0.12, 1.4, color);
    dos((s) => { caja(T.xf, 1.06, s * 0.98, 1.15, 0.12, 0.36, color); caja(T.xf - 0.62, 0.86, s * 0.98, 0.12, 0.36, 0.34, color); });
    caja(x1 + 0.01, 1.14, 0, 0.05, 0.4, 1.3, CROMO); caja(x1 + 0.09, 0.72, 0, 0.14, 0.2, 2.1, CROMO); caja(x1 + 0.17, 0.72, 0, 0.01, 0.13, 0.36, PLACA);
    caja(cm, 1.2, 0, C, 0.8, 2.04, color); caja(cm, techo - 0.06, 0, C - 0.12, 0.14, 1.78, color);
    caja(cm, (1.6 + techo - 0.12) / 2, 0, C - 0.18, techo - 0.12 - 1.6, 1.84, VIDRIO);
    if (!lejos) dos((s) => { for (const x of [cab0 + 0.07, x0 - 0.1]) caja(x, (1.6 + techo - 0.1) / 2, s * 0.9, 0.1, techo - 1.66, 0.07, color); });
  };
  // las Kodiak: capó alto y corto, parrilla cromada y la misma cabina para las tres
  const kodiak = () => {
    caja(0.1, 0.66, 0, 5.1, 0.2, 0.86, NEGRO);
    caja(2.1, 1.3, 0, 1.3, 0.76, 1.84, color); caja(2.05, 1.7, 0, 1.3, 0.1, 1.5, color);
    dos((s) => { caja(T.xf, 1.14, s * 1.08, 1.3, 0.14, 0.26, color); caja(T.xf - 0.66, 0.92, s * 1.06, 0.12, 0.36, 0.28, color); caja(0.6, 0.66, s * 0.95, 1.1, 0.36, 0.34, T.simple ? CROMO : NEGRO); });
    caja(2.71, 1.42, 0, 0.04, 0.42, 1.72, T.simple ? CROMO : '#8b8f92'); caja(2.76, 0.74, 0, 0.15, 0.24, 2.2, T.simple ? CROMO : '#3a3b3d'); caja(2.84, 0.74, 0, 0.01, 0.13, 0.36, PLACA);
    caja(0.82, 1.3, 0, 1.24, 0.82, 2.02, color); caja(0.74, 2.38, 0, 1.0, 0.14, 1.72, color); caja(0.78, 2.01, 0, 1.02, 0.6, 1.8, VIDRIO);
    if (!lejos) { dos((s) => { for (const x of [0.27, 1.27]) caja(x, 2.0, s * 0.88, 0.1, 0.64, 0.07, color); caja(0.99, 2.08, s * 1.26, 0.06, 0.44, 0.18, '#9a9ea2'); }); for (const z of [-0.6, -0.15, 0, 0.15, 0.6]) caja(1.0, 2.46, z, 0.1, 0.04, 0.09, '#e08a1a'); }
  };
  if (T.zf === undefined) caja((T.xf + T.xt) / 2 - 0.4, 0.66, 0, T.xf - T.xt + 1.7, 0.18, 0.86, NEGRO); // el chasis
  if (cual === 'kodiak4x4') {
    kodiak(); // el balde, con el forro negro
    caja(-1.25, 1.06, 0, 2.9, 0.12, 2.0, '#1b1b1c'); dos((s) => { caja(-1.25, 1.36, s * 1.06, 2.9, 0.74, 0.14, color); caja(T.xt, 1.12, s * 1.14, 1.3, 0.14, 0.16, color); });
    caja(-2.67, 1.36, 0, 0.1, 0.74, 2.12, color); caja(-2.76, 0.74, 0, 0.14, 0.2, 2.2, CROMO);
  } else if (cual === 'volqueta') {
    const OCRE = '#a8823a';
    kodiak(); // la tolva, con su visera sobre la cabina
    caja(-1.2, 1.1, 0, 2.86, 0.12, 2.2, '#6f5a3c'); dos((s) => { caja(-1.2, 1.5, s * 1.11, 2.86, 0.82, 0.08, OCRE); if (!lejos) for (const x of [-2.1, -1.5, -0.9, -0.3]) caja(x, 1.48, s * 1.16, 0.09, 0.78, 0.04, OCRE); caja(-2.64, 1.66, s * 1.14, 0.1, 1.0, 0.14, OCRE); });
    caja(-2.62, 1.5, 0, 0.08, 0.82, 2.2, OCRE); caja(0.15, 1.9, 0, 0.08, 1.5, 2.2, OCRE); caja(0.34, 2.64, 0, 0.5, 0.08, 2.14, OCRE); dos((s) => caja(-2.3, 0.6, s * 0.95, 0.03, 0.5, 0.5, NEGRO));
  } else if (cual === 'tanquero') {
    const CELESTE = '#7ba3b4', tq = new THREE.CylinderGeometry(0.5, 0.5, 1, lejos ? 10 : 16);
    kodiak(); // el tanque ovalado, sus cinchos y la tapa
    b.addGeometry(tq, M(-1.17, 1.72, 0, 1.44, 2.5, 2.04, 0, 0, Math.PI / 2), CELESTE);
    if (!lejos) for (const x of [-2.36, -1.57, -0.77, 0.0]) b.addGeometry(tq, M(x, 1.72, 0, 1.48, 0.06, 2.08, 0, 0, Math.PI / 2), '#62899a');
    b.addGeometry(tq, M(-1.3, 2.49, 0, 0.5, 0.14, 0.5), '#4a5f68'); tq.dispose();
    dos((s) => { caja(-1.17, 1.08, s * 1.14, 2.7, 0.1, 0.16, '#7a5240'); caja(-2.3, 0.72, s * 0.95, 0.03, 0.7, 0.5, CELESTE); });
    if (!lejos) { dos((s) => caja(-2.62, 1.6, s * 0.2, 0.04, 1.5, 0.04, '#8d9599')); for (const y of [1.1, 1.4, 1.7, 2.0]) caja(-2.62, y, 0, 0.04, 0.04, 0.4, '#8d9599'); }
    caja(-2.66, 0.86, 0, 0.36, 0.16, 0.16, '#8d9599');
  } else if (T === DUTRO) {
    const ALU = '#b9bec2', TUBO = cual === 'dutro-gas' ? '#e4e7ea' : '#b2b6ba', x0 = -2.76, x1 = 1.1, xm = (x0 + x1) / 2, L = x1 - x0;
    caja(-0.1, 0.6, 0, 5.2, 0.18, 0.8, NEGRO); caja(-2.62, 0.5, 0, 0.1, 0.12, 2.0, NEGRO);
    caja(1.98, 1.0, 0, 1.4, 0.76, 1.94, color); caja(1.94, 2.13, 0, 1.2, 0.14, 1.76, color); caja(1.94, 1.72, 0, 1.28, 0.7, 1.84, VIDRIO); // la cabina
    caja(2.7, 0.96, 0, 0.04, 0.2, 1.3, '#3a3d40'); caja(2.72, 0.6, 0, 0.16, 0.26, 1.96, color);
    if (!lejos) dos((s) => { for (const x of [1.34, 2.5]) caja(x, 1.72, s * 0.91, 0.1, 0.7, 0.06, color); caja(2.62, 1.55, s * 1.15, 0.08, 0.36, 0.17, NEGRO); });
    caja(xm, 0.86, 0, L, 0.1, 2.12, cual === 'dutro-gas' ? '#4b4e52' : ALU);
    if (cual === 'dutro-furgon') { caja(xm, 1.88, 0, L, 1.96, 2.12, '#dfe2e4'); if (!lejos) for (const y of [0.94, 2.83]) caja(xm, y, 0, L + 0.03, 0.08, 2.14, ALU); }
    else { // la jaula y lo que lleva adentro
      dos((s) => { for (const y of [1.3, 1.75, 2.2, 2.82]) caja(xm, y, s * 1.04, L, 0.05, 0.05, TUBO); for (let i = 0; i < (lejos ? 2 : 7); i++) caja(x0 + 0.04 + (i * (L - 0.08)) / (lejos ? 1 : 6), 1.88, s * 1.04, 0.06, 1.96, 0.06, TUBO); });
      for (const x of [x0 + 0.03, x1 - 0.03]) for (const y of [1.3, 1.75, 2.2, 2.82]) caja(x, y, 0, 0.05, 0.05, 2.1, TUBO);
      if (cual === 'dutro-gas') caja(xm, 1.67, 0, L - 0.28, 1.5, 1.88, '#c98420');
      else { caja(xm, 1.88, 0, L, 0.08, 2.08, TUBO); for (const y of [1.28, 2.24]) for (const x of lejos ? [-0.83] : [-2.1, -1.3, -0.5, 0.4]) caja(x, y, 0, lejos ? 3.2 : 0.52, 0.4, 1.7, '#d8a89a'); }
    }
  } else if (cual === 'f600') {
    morro(1.62, 3.3, 0.3, 2.44);
    caja(-1.62, 1.06, 0, 3.5, 0.12, 2.36, MADERA); // el cajón de madera, vacío
    dos((s) => { caja(-1.62, 1.44, s * 1.2, 3.56, 0.62, 0.08, MADERA); for (const x of lejos ? [] : [-3.1, -2.1, -1.1, -0.1]) caja(x, 1.42, s * 1.25, 0.09, 0.8, 0.04, '#5d3a20'); });
    caja(-3.36, 1.44, 0, 0.08, 0.62, 2.36, MADERA); caja(0.12, 1.6, 0, 0.08, 0.95, 2.36, MADERA);
  } else {
    morro(2.2, 3.72, 1.24, 2.16);
    caja(-1.32, 1.0, 0, 5.0, 0.16, 2.5, color); // la carrocería abierta: piso, media pared, parantes y techo
    dos((s) => {
      caja(-1.32, 1.3, s * 1.24, 5.0, 0.62, 0.06, CREMA); if (!lejos) caja(-1.32, 1.12, s * 1.275, 5.0, 0.12, 0.02, '#b8262c'); caja(-1.32, 1.48, s * 1.275, 5.0, 0.12, 0.02, '#e3b421');
      for (const x of [-3.76, -2.5, -1.3, -0.1, 1.12]) caja(x, 2.2, s * 1.22, 0.09, 1.3, 0.09, color);
      if (!lejos) for (const x of [-2.9, -1.7, -0.5, 0.6]) b.addGeometry(PRIM.cyl8, M(x, 2.0, s * 0.45, 0.05, 1.85, 0.05), CROMO); // los tubos de la pista
    });
    caja(-1.0, 2.94, 0, 5.75, 0.14, 2.6, color); caja(-1.0, 3.04, 0, 5.4, 0.08, 2.3, CREMA); caja(1.9, 3.12, 0, 0.08, 0.34, 1.9, '#b8262c'); caja(1.18, 1.7, 0, 0.08, 1.2, 2.4, MADERA);
  }
  return b;
}

// faros y luces de atrás (mallas aparte, para que brillen de noche)
export function lucesCamion(cual) {
  const T = DE[cual], f = new Builder(), t = new Builder();
  dos((s) => {
    if (T.zf) f.addGeometry(PRIM.box, M(T.faro[0], T.faro[1], s * T.faro[2], 0.03, 0.32, 0.2), '#ffffff'); // los cuatro rectangulares de la Kodiak
    else f.addGeometry(PRIM.cyl12, M(T.faro[0], T.faro[1], s * T.faro[2], 0.2, 0.04, 0.2, 0, 0, Math.PI / 2), '#ffffff');
    t.addGeometry(PRIM.box, M(T.cola[0], T.cola[1], s * T.cola[2], 0.04, 0.12, 0.16), '#ffffff');
  });
  return { f: f.build(), b: t.build() };
}
