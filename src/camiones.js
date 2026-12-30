// Los dos camiones viejos de la calle, la Ford F-600 y la chiva fiestera, en su versión de cajas: es la que se ve mientras baja su
// modelo de verdad (car3d.js; lo arma pipeline/f600-chiva) y de la que salen los trozos que saltan en un choque. Adelante es +X.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';

// (vidrio, negro, llanta y cromo, los mismos tonos de carbody.js: de ellos sale cuánto brilla cada uno)
const VIDRIO = '#1c2833', NEGRO = '#17181a', LLANTA = '#131313', CROMO = '#b4b9be', MADERA = '#8a5a35', CREMA = '#e9dcc0', PLACA = '#e7e6df';
// medidas: las mismas del modelo
const F600 = { xf: 2.427, xt: -1.701, r: 0.516, z: 0.93, faro: [3.36, 1.13, 0.78], cola: [-3.38, 0.78, 0.86] };
const CHIVA = { xf: 2.918, xt: -1.638, r: 0.473, z: 0.9, faro: [3.78, 1.135, 0.76], cola: [-3.86, 0.8, 0.9] };
const DE = { f600: F600, chiva: CHIVA };
const dos = (fn) => { fn(1); fn(-1); };

// cual: 'f600' o 'chiva'; lejos: sin los detalles chicos
export function camion(cual, color, lejos = false) {
  const b = new Builder(), T = DE[cual], caja = (x, y, z, sx, sy, sz, c, rz = 0) => b.addGeometry(PRIM.box, M(x, y, z, sx, sy, sz, 0, 0, rz), c);
  const aro = new THREE.CylinderGeometry(0.5, 0.5, 1, lejos ? 8 : 14);
  for (const [x, ancho, z] of [[T.xf, 0.24, T.z + 0.05], [T.xt, 0.5, T.z - 0.06]]) dos((s) => {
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
  caja((T.xf + T.xt) / 2 - 0.4, 0.66, 0, T.xf - T.xt + 1.7, 0.18, 0.86, NEGRO); // el chasis
  if (cual === 'f600') {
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
    f.addGeometry(PRIM.cyl12, M(T.faro[0], T.faro[1], s * T.faro[2], 0.2, 0.04, 0.2, 0, 0, Math.PI / 2), '#ffffff');
    t.addGeometry(PRIM.box, M(T.cola[0], T.cola[1], s * T.cola[2], 0.04, 0.12, 0.16), '#ffffff');
  });
  return { f: f.build(), b: t.build() };
}
