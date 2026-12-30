// Árboles de Guayaquil: las 13 especies de las calles y parques de la ciudad, cada una con su silueta,
// su follaje y su flor, puestas donde crecen (avenidas, parterres, barrios y parques) y moviéndose con
// la brisa del golfo.
//
//   ficus / laurel de la India · olivo negro · samán · flamboyán (acacia roja) · acacia amarilla · nim
//   almendro tropical · guachapelí · guayacán amarillo · palma real y palmeras ornamentales · ceibo
//   Fernán Sánchez · árbol de las salchichas
//
// Rendimiento (pensado para el iPhone):
// - Todas las especies se dibujan con instancias: un InstancedMesh por especie para los árboles cercanos
//   (modelo con detalle) y otro para los lejanos (modelo simple). Son ~28 llamadas de dibujo en total,
//   sin importar cuántos árboles haya cargados.
// - El viento se calcula en el sombreador de vértices (ondas y ráfagas que recorren la ciudad), así que
//   mover miles de árboles no cuesta nada en la CPU. Las sombras también se mueven (material de
//   profundidad con el mismo viento).
// - Las copas sobre el jugador se vuelven transparentes (tramado) para que el carro no se pierda bajo
//   un samán o un flamboyán.
//
// De dónde va cada especie: primero la calle (el nombre de la avenida más cercana), luego los parques y
// lugares conocidos, luego el barrio (contornos de OpenStreetMap, data/sectors.json) y por último una
// mezcla general. Las reglas están más abajo, en STREETS, AREAS y SECTORS.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { esMovil } from './equipo.js';
import { heightAt } from './terrain.js';
import { Sectors } from './sectors.js';
import { NIGHT } from './fx.js';
import { groundY } from './suelo.js';

const hash2 = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

// ---------------------------------------------------------------- piezas de los modelos
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _D = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const cylCache = new Map();
function cylGeo(rTop, rBot, seg) {
  const k = `${rTop.toFixed(3)}|${rBot.toFixed(3)}|${seg}`;
  let g = cylCache.get(k);
  if (!g) cylCache.set(k, (g = new THREE.CylinderGeometry(rTop, rBot, 1, seg, 1, rTop < 0.05)));
  return g;
}
// tronco o rama: cilindro de A a B (radio r0 abajo, r1 arriba)
function limb(b, a, c, r0, r1, col, seg = 6) {
  _A.set(a[0], a[1], a[2]); _B.set(c[0], c[1], c[2]);
  _D.subVectors(_B, _A);
  const L = _D.length();
  _q.setFromUnitVectors(_Y, _D.normalize());
  _m.compose(_A.add(_B).multiplyScalar(0.5), _q, _s.set(1, L, 1));
  b.addGeometry(cylGeo(r1, r0, seg), _m, col);
}
// copa o mata: esfera achatada (con detalle) o icosaedro (simple)
function blob(b, x, y, z, sx, sy, sz, col, hi, ry = 0) {
  b.addGeometry(hi ? PRIM.sphere : PRIM.ico, M(x, y, z, sx, sy, sz, ry), col);
}
// flores caídas bajo el árbol (guayacán, flamboyán): sueltas y dispersas, con el piso a la vista entre ellas
// (antes era un disco liso del color de la copa, que de lejos parecía una sombra de color)
function petals(b, r, col) {
  const c = new THREE.Color(col), shade = '#' + c.clone().multiplyScalar(0.82).getHexString();
  for (let k = 0; k < 34; k++) {
    const u = hash2(k * 3.1 + r, k * 1.7), v = hash2(k * 0.7, k * 5.3 + r), w = hash2(k * 9.1, r - k);
    const d = Math.sqrt(u) * r * 0.95, a = v * Math.PI * 2;
    b.addGeometry(PRIM.box, M(Math.cos(a) * d, 0.07, Math.sin(a) * d, 0.3 + w * 0.3, 0.02, 0.22 + u * 0.16, w * 6.28), k % 3 ? shade : col);
  }
}
// hoja de palma: tramo que sube y tramo que cuelga, hacia el ángulo a
function frond(b, y, a, r1, l1, r2, l2, col, hi) {
  const c = Math.cos(a), s = Math.sin(a);
  if (hi) {
    // la hoja sube, se arquea y cuelga
    b.addGeometry(PRIM.box, M(c * r1, y + 0.3, s * r1, l1, 0.08, 0.95, -a, 0, 0.42), col);
    b.addGeometry(PRIM.box, M(c * r2, y - 0.15, s * r2, l2, 0.08, 0.85, -a, 0, -0.55), col);
    b.addGeometry(PRIM.box, M(c * (r2 + l2 * 0.62), y - 1.05, s * (r2 + l2 * 0.62), l2 * 0.5, 0.07, 0.6, -a, 0, -1.15), col);
  } else {
    b.addGeometry(PRIM.box, M(c * (r1 + r2) / 2, y, s * (r1 + r2) / 2, l1 + l2 * 0.8, 0.1, 0.95, -a, 0, -0.18), col);
  }
}
const ring = (n, r, y, off = 0) => Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2 + off; return [Math.cos(a) * r, y, Math.sin(a) * r, a]; });

// ---------------------------------------------------------------- las especies
// h0: altura donde empieza a moverse (el tronco bajo queda quieto); top: altura de la copa;
// amp: cuánto se mece la punta con viento normal (metros).
export const MODELS = [
  {
    key: 'ficus', name: 'Ficus / laurel de la India', sci: 'Ficus benjamina · Ficus microcarpa', h0: 2.2, top: 8, amp: 0.22,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 2.8, 0], 0.48, 0.38, '#7a6f62', H ? 8 : 6);
      if (H) {
        for (const [x, , z] of ring(3, 1.4, 0, 0.5)) limb(b, [0, 2.4, 0], [x, 4.2, z], 0.3, 0.18, '#7a6f62');
        // raíces aéreas que bajan de las ramas
        for (const [x, , z] of ring(4, 1.25, 0, 0.2)) limb(b, [x, 3.6, z], [x * 1.15, 0, z * 1.15], 0.05, 0.05, '#6e6356', 4);
        blob(b, 0, 5.3, 0, 6.6, 4.6, 6.6, '#2f6b2f', H);
        blob(b, 1.6, 6.2, 0.8, 4, 3.4, 4, '#3b7d36', H, 0.7);
        blob(b, -1.5, 6, -0.9, 3.8, 3.2, 3.8, '#33722f', H, 1.3);
        blob(b, 0.2, 6.9, -1.3, 3.4, 2.6, 3.4, '#407f38', H, 2.1);
        blob(b, -0.6, 4.5, 1.8, 3.2, 2.4, 3.2, '#2c6530', H, 0.4);
      } else blob(b, 0, 5.5, 0, 7, 5, 7, '#326f30', H);
    },
  },
  {
    key: 'olivo', name: 'Olivo negro', sci: 'Bucida buceras', h0: 2.2, top: 9.5, amp: 0.2,
    build(b, H) {
      limb(b, [0, 0, 0], [0, H ? 8.6 : 4, 0], 0.3, 0.12, '#4b4038');
      // pisos de ramas horizontales en zigzag, el follaje oscuro y apretado
      const n = H ? 4 : 2;
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1 || 1), y = 3.4 + t * 4.8, w = 6.4 - t * 2.4, zz = (k % 2 ? 0.7 : -0.7) * (H ? 1 : 0);
        if (H && k < 3) for (const [x, , z] of ring(3, w * 0.38, 0, k)) limb(b, [0, y - 0.3, 0], [x, y, z], 0.14, 0.07, '#4b4038', 4);
        blob(b, zz, y, -zz, w, 1.5, w * 0.92, k % 2 ? '#3a5d31' : '#2f4f2a', H, k * 0.9);
      }
      if (H) blob(b, 0.3, 9, -0.2, 3, 1.3, 3, '#3f6634', H);
    },
  },
  {
    key: 'saman', name: 'Samán', sci: 'Samanea saman', h0: 2.6, top: 10, amp: 0.28,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 3, 0], 0.78, 0.62, '#5a4a3a', H ? 8 : 6);
      // tres brazos gruesos que abren la copa en sombrilla
      for (const [x, , z] of ring(H ? 4 : 3, 3.6, 0, 0.3)) limb(b, [0, 2.8, 0], [x, 6.6, z], 0.46, 0.24, '#5a4a3a');
      if (H) {
        blob(b, 0, 7.7, 0, 15.5, 3.4, 15.5, '#4a8a3a', H);
        for (const [x, , z, a] of ring(6, 5.2, 0, 0.2)) blob(b, x, 8.4, z, 5.2, 2.2, 5.2, a > 3 ? '#559641' : '#4f8f3c', H, a);
        blob(b, 0, 8.9, 0, 7, 2.2, 7, '#5a9a44', H);
        // flores rosadas, como borlas, sobre la copa
        for (const [x, , z, a] of ring(7, 4.2, 0, 0.9)) blob(b, x, 9.4, z, 1.1, 0.45, 1.1, '#e8a3bf', false, a);
      } else blob(b, 0, 7.9, 0, 15.5, 4, 15.5, '#4c8b3b', H);
    },
  },
  {
    key: 'flamboyan', name: 'Acacia roja / flamboyán', sci: 'Delonix regia', h0: 2.4, top: 7.5, amp: 0.28,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 2.6, 0], 0.42, 0.32, '#6d5a48');
      for (const [x, , z] of ring(H ? 4 : 3, 3.2, 0, 0.6)) limb(b, [0, 2.4, 0], [x, 4.9, z], 0.26, 0.14, '#6d5a48');
      if (H) {
        blob(b, 0, 5.3, 0, 12, 2.2, 12, '#4f8a3f', H);
        blob(b, 0, 6.1, 0, 11, 2.6, 11, '#d8392b', H, 0.3);
        for (const [x, , z, a] of ring(5, 3.6, 0, 0.1)) blob(b, x, 6.6, z, 3.4, 1.6, 3.4, a > 3 ? '#e0502e' : '#c7301f', H, a);
        petals(b, 5, '#c8402e');
      } else blob(b, 0, 5.9, 0, 12, 3, 12, '#d4402c', H);
    },
  },
  {
    key: 'acacia', name: 'Acacia amarilla', sci: 'Senna siamea', h0: 2.4, top: 9, amp: 0.24,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 3.2, 0], 0.32, 0.24, '#5c4c3e');
      if (H) {
        blob(b, 0, 5.9, 0, 6.4, 5.4, 6.4, '#4a8a3a', H);
        blob(b, 1.3, 6.8, 0.6, 4, 3.4, 4, '#549440', H, 1);
        blob(b, -1.2, 6.5, -0.8, 3.8, 3.2, 3.8, '#438036', H, 2);
        // racimos de flores amarillas en la parte de arriba
        for (let k = 0; k < 10; k++) {
          const a = k * 2.39, e = 0.25 + (k % 4) * 0.18;
          blob(b, Math.cos(a) * 3.1 * Math.cos(e), 6.1 + Math.sin(e) * 2.6, Math.sin(a) * 3.1 * Math.cos(e), 1.6, 1.1, 1.6, k % 3 ? '#f0c419' : '#f6d64a', false, a);
        }
      } else {
        blob(b, 0, 6, 0, 6.6, 5.6, 6.6, '#558f39', H);
        blob(b, 0, 7.8, 0, 4.4, 1.6, 4.4, '#e7c22a', H);
      }
    },
  },
  {
    key: 'nim', name: 'Nim / neem', sci: 'Azadirachta indica', h0: 2.6, top: 9, amp: 0.22,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 3.3, 0], 0.3, 0.24, '#5b4b3d');
      if (H) {
        for (const [x, , z] of ring(3, 1.1, 0, 1)) limb(b, [0, 3, 0], [x, 4.6, z], 0.18, 0.1, '#5b4b3d', 4);
        blob(b, 0, 6.1, 0, 6.2, 5.6, 6.2, '#2e6a2c', H);
        blob(b, 1.4, 6.7, 1, 3.6, 3.4, 3.6, '#367532', H, 1);
        blob(b, -1.3, 7, -0.6, 3.6, 3.2, 3.6, '#2b6229', H, 2);
        blob(b, 0.3, 7.7, -1.2, 3, 2.6, 3, '#3a7a34', H, 3);
      } else blob(b, 0, 6.3, 0, 6.4, 5.8, 6.4, '#2f6b2d', H);
    },
  },
  {
    key: 'almendro', name: 'Almendro tropical', sci: 'Terminalia catappa', h0: 2.5, top: 11, amp: 0.3,
    build(b, H) {
      limb(b, [0, 0, 0], [0, H ? 10.2 : 7, 0], 0.36, 0.16, '#5a4c40');
      // copa en pisos horizontales, como pagoda; algunas hojas viejas rojas
      const n = H ? 4 : 2;
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1 || 1), y = 3.8 + t * 5.8, w = 9 - t * 5;
        if (H && k < 3) for (const [x, , z] of ring(4, w * 0.4, 0, k * 0.6)) limb(b, [0, y - 0.1, 0], [x, y + 0.1, z], 0.13, 0.07, '#5a4c40', 4);
        blob(b, 0, y + 0.35, 0, w, 1.2, w, k % 2 ? '#5a9a3f' : '#4e8f3a', H, k * 0.7);
      }
      if (H) for (const [x, , z, a] of ring(4, 3.4, 0, 0.4)) blob(b, x, 5.9, z, 1.8, 0.7, 1.8, a > 2 ? '#c0502e' : '#d9822f', false, a);
    },
  },
  {
    key: 'guachapeli', name: 'Guachapelí', sci: 'Pseudosamanea guachapele', h0: 4, top: 12, amp: 0.3,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 6.6, 0], 0.46, 0.3, '#6b5d4e', H ? 8 : 6);
      for (const [x, , z] of ring(3, 3.6, 0, 0.9)) limb(b, [0, 6.2, 0], [x, 8.8, z], 0.28, 0.14, '#6b5d4e');
      if (H) {
        blob(b, 0, 9.5, 0, 13, 2.4, 13, '#79a64a', H);
        for (const [x, , z, a] of ring(4, 3.9, 0, 0.5)) blob(b, x, 10.1, z, 5, 1.7, 5, '#86b056', H, a);
      } else blob(b, 0, 9.6, 0, 13, 3, 13, '#7aa74b', H);
    },
  },
  {
    key: 'guayacan', name: 'Guayacán amarillo', sci: 'Handroanthus chrysanthus', h0: 2.6, top: 8.5, amp: 0.26,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 3.2, 0], 0.32, 0.24, '#5f5040');
      for (const [x, , z] of ring(3, 1.8, 0, 0.2)) limb(b, [0, 3, 0], [x, 5.2, z], 0.2, 0.1, '#5f5040', 5);
      if (H) {
        blob(b, 0, 6.1, 0, 7, 4.6, 7, '#f2c21a', H);
        blob(b, 1.5, 7, 0.7, 4, 3, 4, '#f7d33e', H, 1);
        blob(b, -1.4, 6.7, -0.8, 4, 3, 4, '#e8b514', H, 2);
        blob(b, 0.2, 7.5, -1.4, 3.2, 2.4, 3.2, '#f5cd2d', H, 3);
        blob(b, -0.4, 5.1, 1.6, 2, 1.4, 2, '#6e8f3a', false);
        petals(b, 4.2, '#f0c832');
      } else blob(b, 0, 6.3, 0, 7.2, 5, 7.2, '#f0c21e', H);
    },
  },
  {
    key: 'palma', name: 'Palma real', sci: 'Roystonea regia', h0: 3, top: 17, amp: 0.55,
    build(b, H) {
      // tronco gris liso, un poco abultado, y el capitel verde arriba
      limb(b, [0, 0, 0], [0, 7, 0], 0.44, 0.4, '#b9b2a6', H ? 8 : 6);
      limb(b, [0, 7, 0], [0, 13.6, 0], 0.4, 0.3, '#b3ac9f', H ? 8 : 6);
      limb(b, [0, 13.6, 0], [0, 15.3, 0], 0.33, 0.3, '#5d8f3e', 6);
      const n = H ? 10 : 5;
      for (let k = 0; k < n; k++) frond(b, 15.3, (k / n) * Math.PI * 2 + 0.3, 1.4, 2.9, 3.8, 2.7, k % 2 ? '#3f8a36' : '#4c9a3d', H);
    },
  },
  {
    key: 'adonidia', name: 'Palmera ornamental', sci: 'Adonidia merrillii', h0: 1.2, top: 6, amp: 0.4,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 4.2, 0], 0.17, 0.13, '#9c9282');
      limb(b, [0, 4.2, 0], [0, 4.9, 0], 0.17, 0.15, '#6b9a45');
      const n = H ? 8 : 4;
      for (let k = 0; k < n; k++) frond(b, 5.1, (k / n) * Math.PI * 2, 0.9, 1.9, 2.4, 1.8, k % 2 ? '#3d8a3a' : '#4c9c3f', H);
      if (H) { blob(b, 0.25, 4.3, 0.1, 0.55, 0.5, 0.55, '#c8321f', false); blob(b, -0.2, 4.35, -0.15, 0.5, 0.45, 0.5, '#d9452b', false); }
    },
  },
  {
    key: 'ceibo', name: 'Ceibo', sci: 'Ceiba trichistandra', h0: 4, top: 12, amp: 0.22,
    build(b, H) {
      // tronco de botella, verde grisáceo
      limb(b, [0, 0, 0], [0, 2, 0], 0.82, 1.05, '#8c9b74', H ? 10 : 6);
      limb(b, [0, 2, 0], [0, 4.6, 0], 1.05, 0.74, '#8c9b74', H ? 10 : 6);
      limb(b, [0, 4.6, 0], [0, 7.2, 0], 0.74, 0.42, '#8a9772', H ? 8 : 6);
      if (H) {
        for (const [x, y, z, a] of ring(5, 4.6, 8.3, 0.4)) {
          limb(b, [0, 7, 0], [x, y, z], 0.3, 0.12, '#8a9772');
          blob(b, x, y + 0.6, z, 2.8, 1.5, 2.8, '#8fb35a', H, a);
          blob(b, x * 0.7, y + 1.1, z * 0.7, 0.7, 0.55, 0.7, '#f4f1e6', false, a); // lana del ceibo
        }
        blob(b, 0, 9, 0, 4.2, 1.8, 4.2, '#86ab52', H);
      } else blob(b, 0, 8.8, 0, 11, 2.6, 11, '#8fae5a', H);
    },
  },
  {
    key: 'fernan', name: 'Fernán Sánchez', sci: 'Triplaris cumingiana', h0: 4, top: 14, amp: 0.34,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 9.4, 0], 0.28, 0.18, '#7a6a58');
      if (H) {
        blob(b, 0, 8, 0, 3.6, 3.6, 3.6, '#4f8a3c', H);
        blob(b, 0, 10.3, 0, 3.4, 3.4, 3.4, '#c4553a', H, 1);
        blob(b, 0.4, 12.2, 0.2, 2.8, 2.8, 2.8, '#d0663f', H, 2);
        blob(b, -0.5, 9.3, 0.6, 2.4, 2, 2.4, '#b84a32', H, 3);
        blob(b, 0, 13.4, 0, 1.8, 1.6, 1.8, '#5a9142', H, 4);
      } else blob(b, 0, 10.5, 0, 3.8, 7.5, 3.8, '#c0583c', H);
    },
  },
  {
    key: 'kigelia', name: 'Árbol de las salchichas', sci: 'Kigelia africana', h0: 2.6, top: 9, amp: 0.25,
    build(b, H) {
      limb(b, [0, 0, 0], [0, 3, 0], 0.42, 0.32, '#6a5d50');
      for (const [x, , z] of ring(3, 2.4, 0, 0.4)) limb(b, [0, 2.8, 0], [x, 5, z], 0.24, 0.12, '#6a5d50', 5);
      if (H) {
        blob(b, 0, 6.3, 0, 9, 4.4, 9, '#3f7d34', H);
        for (const [x, , z, a] of ring(4, 3.4, 0, 0.8)) blob(b, x, 7, z, 3.6, 2.2, 3.6, '#4a8a3b', H, a);
        for (const [x, , z] of ring(3, 2.4, 0, 0.2)) blob(b, x, 4.3, z, 0.5, 0.4, 0.5, '#8a1f2a', false);
      } else blob(b, 0, 6.4, 0, 9, 4.6, 9, '#3f7d34', H);
      // los frutos: salchichas que cuelgan de cordones largos bajo la copa
      for (const [x, , z, a] of ring(H ? 9 : 4, 3, 0, 0.1)) {
        const r = 1 + 0.25 * Math.sin(a * 3), fx = x * r, fz = z * r, top = 4.4, low = 3.2 - 0.4 * Math.cos(a * 2);
        if (H) limb(b, [fx, top, fz], [fx, low + 0.45, fz], 0.025, 0.025, '#5a4a2e', 3);
        limb(b, [fx, low + 0.45, fz], [fx, low - 0.4, fz], 0.15, 0.17, '#8a6a3e', H ? 6 : 4);
      }
    },
  },
  {
    // la mata de los jardines: va en las áreas verdes que el mapa traía peladas (pipeline/reverdecer.mjs), también
    // en el parquecito donde no cabe un árbol
    key: 'ixora', name: 'Ixora / coralillo', sci: 'Ixora coccinea', h0: 0.3, top: 1.5, amp: 0.05,
    build(b, H) {
      if (H) {
        blob(b, 0, 0.62, 0, 1.7, 1.25, 1.7, '#2f6e2c', H);
        blob(b, 0.55, 0.5, 0.3, 1.1, 0.95, 1.1, '#3a7d33', H, 0.4);
        blob(b, -0.5, 0.48, -0.35, 1.0, 0.9, 1.0, '#34752f', H, 1.1);
        // los ramilletes de flor roja encima
        for (const [x, , z, a] of ring(6, 0.62, 0, 0.3)) blob(b, x, 1.0 + 0.12 * Math.sin(a * 2), z, 0.34, 0.2, 0.34, a > 3 ? '#d93a2b' : '#e8552f', false, a);
        blob(b, 0.1, 1.24, 0, 0.36, 0.2, 0.36, '#d93a2b', false);
      } else blob(b, 0, 0.6, 0, 1.9, 1.3, 1.9, '#34752f', H);
    },
  },
];
const IDX = Object.fromEntries(MODELS.map((m, i) => [m.key, i]));

// peso de viento por vértice: 0 en el tronco bajo, sube hasta la copa (metros de vaivén en la punta)
function buildGeo(m, hi) {
  const b = new Builder();
  m.build(b, hi);
  const g = b.build();
  g.deleteAttribute('uv');
  const p = g.attributes.position, n = p.count, sw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const y = p.getY(i);
    const w = Math.min(1, Math.max(0, (y - m.h0) / (m.top - m.h0)));
    sw[i] = y < 0.3 ? 0 : m.amp * Math.pow(w, 1.4);
  }
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
  return g;
}

// ---------------------------------------------------------------- viento en el sombreador
// uTreeWind: xy = hacia dónde sopla (la brisa viene del golfo, del suroeste), z = fuerza.
// Ráfagas que avanzan por la ciudad + vaivén de cada árbol + temblor de las hojas.
const WIND_PARS = /* glsl */ `
attribute float aSway;
uniform float uTreeT;
uniform vec3 uTreeWind;
`;
const WIND_VERT = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
vec2 tP = vec2( 0.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  tP = instanceMatrix[ 3 ].xz;
#endif
{
  float ph = dot( tP, vec2( 0.071, 0.053 ) );
  float g = 0.55 + 0.45 * sin( uTreeT * 0.42 - dot( tP, uTreeWind.xy ) * 0.012 );
  float s = ( sin( uTreeT * 1.25 + ph ) * 0.6 + sin( uTreeT * 2.7 + ph * 1.7 ) * 0.22 ) * g + 0.45 * g;
  float f = sin( uTreeT * 7.5 + transformed.x * 2.3 + transformed.z * 1.9 + ph ) * 0.14;
  float w = aSway * uTreeWind.z;
  mvPosition.xz += uTreeWind.xy * ( s + f ) * w;
  mvPosition.y -= abs( s ) * w * 0.12;
}
#ifdef GYE_TREE_SEE
  vTreeW = mvPosition.xyz;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;
// copas transparentes (tramadas) entre la cámara y el jugador
const SEE_FRAG_PARS = /* glsl */ `
uniform vec3 uTreeP;
varying vec3 vTreeW;
`;
const SEE_FRAG = /* glsl */ `
{
  float hy = vTreeW.y - uTreeP.y;
  if ( hy > 2.4 ) {
    float t = hy / max( 1.0, cameraPosition.y - uTreeP.y );
    vec2 c = mix( uTreeP.xz, cameraPosition.xz, t );
    float d = distance( vTreeW.xz, c );
    float k = mod( floor( gl_FragCoord.x ) + floor( gl_FragCoord.y ), 2.0 );
    if ( d < 6.0 || ( d < 9.5 && k < 1.0 ) ) discard;
  }
}
`;

function makeMaterials(uni) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n#define GYE_TREE_SEE\n' + WIND_PARS + 'varying vec3 vTreeW;')
      .replace('#include <project_vertex>', WIND_VERT);
    sh.uniforms.uTreeNight = NIGHT;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + SEE_FRAG_PARS + 'uniform float uTreeNight;\n')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + SEE_FRAG)
      // de noche la luz de la ciudad rebota en copas y troncos: un relleno parejo para que no queden negros
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3( 0.24, 0.29, 0.33 ) * uTreeNight;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'gye-trees-2';
  // sombras: el mismo viento, sin las copas transparentes (la sombra del árbol sigue entera)
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + WIND_PARS)
      .replace('#include <project_vertex>', WIND_VERT);
  };
  depth.customProgramCacheKey = () => 'gye-trees-depth-1';
  return { mat, depth };
}

// ---------------------------------------------------------------- dónde va cada especie
// mezcla: { especie: peso }
const mix = (o) => { const keys = Object.keys(o), tot = keys.reduce((s, k) => s + o[k], 0); let acc = 0; return keys.map((k) => [IDX[k], (acc += o[k] / tot)]); };
const choose = (m, h) => { for (const [i, c] of m) if (h <= c) return i; return m[m.length - 1][0]; };

// Calles del listado. `rows`: la calle no tenía árboles de antes, así que se plantan en las veredas.
// `med`: mezcla para el parterre central, si es distinta. `where`: tramo con otra mezcla.
const STREETS = [
  { re: /Francisco de Orellana/i, m: mix({ olivo: 45, saman: 30, palma: 25 }) },
  { re: /Benjam[ií]n Carri[oó]n/i, m: mix({ olivo: 85, adonidia: 15 }), rows: 1 },
  { re: /Men[eé]ndez Gilbert/i, m: mix({ olivo: 85, adonidia: 15 }) },
  // Av. de las Américas: samanes; en el tramo del aeropuerto, también árboles de las salchichas
  { re: /de las Am[eé]ricas/i, m: mix({ saman: 80, adonidia: 20 }), where: (x, z) => z > -4400 && z < -2400, m2: mix({ kigelia: 45, saman: 40, adonidia: 15 }) },
  { re: /Baquerizo Nazur/i, m: mix({ saman: 85, adonidia: 15 }), rows: 1 },
  { re: /^(Avenida )?(Diez|10) de Agosto/i, m: mix({ saman: 85, ficus: 15 }), rows: 1 },
  { re: /^Boyac/i, m: mix({ saman: 80, ficus: 20 }), rows: 1 },
  { re: /Tanca Marengo/i, m: mix({ flamboyan: 75, adonidia: 25 }) },
  { re: /Carlos Julio Arosemena/i, m: mix({ flamboyan: 50, guayacan: 40, adonidia: 10 }) },
  { re: /Isidro Ayora/i, m: mix({ acacia: 80, adonidia: 20 }), rows: 1 },
  { re: /Guillermo Pareja/i, m: mix({ acacia: 85, ficus: 15 }), rows: 1 },
  { re: /^Avenida Kennedy$/i, m: mix({ almendro: 85, ficus: 15 }) },
  { re: /^Avenida Barcelona$/i, m: mix({ almendro: 85, ficus: 15 }), rows: 1 },
  { re: /Malec[oó]n del Salado|Parque Lineal del Salado/i, m: mix({ almendro: 85, ficus: 15 }) },
  { re: /del Bombero/i, m: mix({ guachapeli: 55, ceibo: 35, adonidia: 10 }), rows: 1 },
  { re: /V[ií]a a la Costa/i, m: mix({ guachapeli: 40, ceibo: 30, fernan: 30 }), rows: 1 },
  { re: /V[ií]ctor Emilio Estrada/i, m: mix({ guayacan: 80, ficus: 20 }) },
  { re: /^(Boulevard|Avenida) 9 de Octubre/i, m: mix({ palma: 90, saman: 10 }), rows: 1 },
  { re: /Febres Cordero Ri[bv]adeneyra/i, m: mix({ palma: 70, adonidia: 30 }), rows: 1 },
  { re: /Sim[oó]n Bol[ií]var Promenade|Malec[oó]n Sim[oó]n Bol[ií]var|Malec[oó]n 2000/i, m: mix({ palma: 50, guayacan: 40, almendro: 10 }) },
  { re: /^Avenida (Quito|Machala)$/i, m: mix({ ceibo: 70, ficus: 30 }), rows: 1 },
  { re: /Plaza Da[ñn]/i, m: mix({ kigelia: 75, almendro: 25 }), rows: 1 },
  { re: /V[ií]a a Daule/i, m: mix({ flamboyan: 70, nim: 30 }) },
];

// Parques y lugares (círculos en metros del mapa; de data/pois.json y los recorridos de OpenStreetMap)
const MALECON = mix({ palma: 45, guayacan: 35, almendro: 10, ficus: 10 });
const SALADO = mix({ almendro: 65, ficus: 15, saman: 10, guayacan: 10 });
const SAMANES = mix({ guachapeli: 30, ceibo: 25, fernan: 25, saman: 10, acacia: 10 });
const PARAISO = mix({ guayacan: 35, fernan: 35, ceibo: 15, guachapeli: 15 });
const AREAS = [
  { x: 39, z: 336, r: 80, m: mix({ saman: 70, palma: 15, ficus: 15 }) }, // Parque Seminario
  { x: -464, z: -195, r: 130, m: mix({ saman: 60, palma: 20, ficus: 20 }) }, // Parque Centenario
  { x: 1600, z: -5250, r: 300, m: mix({ guayacan: 45, saman: 20, almendro: 15, ceibo: 10, fernan: 10 }) }, // Parque Histórico
  // Malecón 2000, a lo largo del paseo junto al río
  ...[[815, -672], [783, -544], [696, -416], [614, -266], [524, -137], [468, 47], [474, 170], [396, 321], [340, 552], [274, 771], [213, 961]].map(([x, z]) => ({ x, z, r: 60, m: MALECON })),
  // Malecón del Salado, parques lineales del estero y la Ferroviaria
  { x: -1900, z: -820, r: 250, m: SALADO }, { x: -1495, z: -775, r: 150, m: SALADO }, { x: -1933, z: -459, r: 190, m: SALADO },
  { x: -3804, z: -2950, r: 200, m: SALADO }, { x: -3402, z: -3381, r: 150, m: SALADO },
  // Parque Kennedy (concha acústica y parque lineal)
  { x: -1712, z: -1864, r: 160, m: mix({ kigelia: 35, almendro: 30, ficus: 20, saman: 15 }) },
  // Parque Samanes
  { x: -1700, z: -9800, r: 600, m: SAMANES }, { x: -2400, z: -8700, r: 450, m: SAMANES }, { x: -3700, z: -9400, r: 350, m: SAMANES }, { x: -464, z: -9891, r: 380, m: SAMANES },
  // Cerro Paraíso y el mirador de Bellavista
  { x: -4750, z: -2250, r: 450, m: PARAISO }, { x: -3340, z: -1540, r: 200, m: PARAISO },
  // Parque Los Ceibos
  { x: -5989, z: -2961, r: 200, m: mix({ ceibo: 70, guachapeli: 30 }) },
];

const NIM = mix({ nim: 65, almendro: 15, acacia: 10, ficus: 10 });
const NORTE = mix({ ficus: 35, guachapeli: 20, fernan: 15, acacia: 15, nim: 15 });
const SECTORS = [
  { re: /^Cerro Santa Ana|^Las Peñas/i, m: mix({ guayacan: 60, almendro: 20, ficus: 20 }) },
  { re: /^Ciudadela Miraflores/i, m: mix({ flamboyan: 45, ficus: 25, guayacan: 15, almendro: 15 }) },
  { re: /Urdesa|Urdenor/i, m: mix({ ficus: 45, flamboyan: 25, guayacan: 15, almendro: 15 }) },
  { re: /Garzota/i, m: mix({ ficus: 45, acacia: 35, guayacan: 10, saman: 10 }) },
  { re: /^Kennedy/i, m: mix({ ficus: 50, kigelia: 15, almendro: 15, saman: 10, guayacan: 10 }) },
  { re: /^Alborada|^Colinas de Alborada/i, m: mix({ ficus: 60, acacia: 10, almendro: 10, nim: 10, guayacan: 10 }) },
  { re: /^Sauces/i, m: mix({ ficus: 55, ceibo: 15, guayacan: 10, almendro: 10, acacia: 10 }) },
  { re: /^Samanes/i, m: mix({ acacia: 40, guachapeli: 20, ficus: 20, fernan: 10, ceibo: 10 }) },
  { re: /Ceibos/i, m: mix({ ceibo: 50, guachapeli: 20, ficus: 15, fernan: 15 }) },
  { re: /Bellavista|Ferroviaria/i, m: mix({ almendro: 50, ficus: 25, nim: 25 }) },
  { re: /Para[ií]so/i, m: PARAISO },
  // barrios tradicionales del centro y del sur: calles interiores con acacias amarillas
  { re: /^Barrio |^Centro Sur|^Del Astillero|^Orellana$|^Cuba$|^Atarazana|^Ciudadela 9 de Octubre|^Ciudadela la Saiba|^La Saiba|^Ciudadela Villamil|^Ciudadela La FAE/i, m: mix({ acacia: 35, ficus: 30, almendro: 15, nim: 10, saman: 10 }) },
  { re: /^Centro$|^Puerto Santa Ana|^Ciudad del Río/i, m: mix({ ficus: 60, saman: 20, guayacan: 10, almendro: 10 }) },
  // Suburbio, Guasmo, Isla Trinitaria, Bastión Popular, Mucho Lote y sectores populares del sur y noroeste
  { re: /Febres Cordero|Batall[oó]n del Suburbio|Cristo del Consuelo|Letamendi|Ximena|Guasmo|Trinitaria|Basti[oó]n|Mucho Lote|Pascuales|Prosperina|Fort[ií]n|Mapasingue|Martha|La Olla|Cooperativa|Precoop|Pre Coop|Valdivia|Floresta|Guangala|Socio Vivienda|Paquisha|Unión de Bananeros|San Eduardo/i, m: NIM },
  // ciudadelas del norte: áreas verdes con guachapelí y Fernán Sánchez
  { re: /Guayacanes|Vergeles|Orqu[ií]deas|Metr[oó]polis|Veranda|La Perla|Romareda|Urbanor|Vernaza|Huancavilca|Adace|Albonor|Sanabria|Brisas del R[ií]o|Acuarelas|Simón Bolívar|Ciudadela Parque Norte|Polaris|Montebello|Mirador del Norte|Florida/i, m: NORTE },
];
const DEFAULT = mix({ ficus: 25, nim: 15, almendro: 12, acacia: 10, saman: 8, guayacan: 10, flamboyan: 8, olivo: 6, kigelia: 3, guachapeli: 3 });
// laderas de los cerros: bosque seco
const HILL = mix({ guayacan: 25, ceibo: 25, fernan: 15, guachapeli: 15, nim: 20 });
// palmeras de los parterres y veredas de calles que no están en el listado
const PALMS = mix({ adonidia: 70, palma: 30 });
// parterres anchos del norte: dos filas de guachapelíes
const NORTE_WIDE = mix({ guachapeli: 60, fernan: 20, acacia: 20 });

const ROWS_TYPES = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential']);
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);

function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
function pip(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// sombra suave redonda: más oscura cerca del tronco, se desvanece hacia el borde de la copa
function aoTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.88)');
  gr.addColorStop(0.8, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- el bosque de la ciudad
const MED_H = 0.24;
const _mat4 = new THREE.Matrix4(), _pos = new THREE.Vector3(), _quat = new THREE.Quaternion(), _scl = new THREE.Vector3(), _eul = new THREE.Euler();

export class Forest {
  constructor(scene, { lowSpec } = {}) {
    this.scene = scene;
    if (lowSpec === undefined) lowSpec = esMovil || navigator.hardwareConcurrency <= 4;
    this.lowSpec = lowSpec;
    this.near = lowSpec ? 100 : 140; // hasta aquí, modelo con detalle (y sombra)
    this.uni = {
      uTreeT: { value: 0 },
      uTreeWind: { value: new THREE.Vector3(0.8, -0.6, 1) }, // del suroeste hacia el noreste (x = este, z = sur)
      uTreeP: { value: new THREE.Vector3(0, -1e4, 0) },
    };
    const { mat, depth } = makeMaterials(this.uni);
    this.mat = mat; this.depth = depth;
    this.geo = MODELS.map((m) => ({ hi: buildGeo(m, true), lo: buildGeo(m, false) }));
    this.sets = this.geo.map((g) => ({ near: this.makeIM(g.hi, 64, true), far: this.makeIM(g.lo, 128, false) }));
    // sombra suave bajo cada copa cercana: lo que la copa le quita de cielo al piso. Se ve aunque el sol
    // esté bajo, el cielo nublado o las sombras apagadas en el celular (look.js ajusta su fuerza)
    this.aoR = MODELS.map((m, k) => {
      const p = this.geo[k].hi.attributes.position; let r = 0;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > m.h0) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i)));
      return r * (/palma|adonidia/.test(m.key) ? 0.55 : 1);
    });
    this.aoMat = new THREE.MeshBasicMaterial({ color: 0x0b140d, map: aoTexture(), transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.aoGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.ao = this.makeAO(256);
    this.chunks = new Map(); // chunk -> { sp: Uint8Array, m: Float32Array(n*16), c: Float32Array(n*3) }
    this.dirty = false;
    this.cx = 1e9; this.cz = 1e9;
    this.sectors = null;
    this.t0 = performance.now();
  }

  async init(dataBase) {
    try {
      const r = await fetch(dataBase + 'sectors.json');
      if (r.ok) this.sectors = new Sectors(await r.json());
    } catch (e) { /* sin barrios: se usa la mezcla general */ }
  }

  makeIM(geo, cap, near) {
    const im = new THREE.InstancedMesh(geo, this.mat, cap);
    im.count = 0;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false; // cubre toda la zona cargada
    im.castShadow = near;
    im.customDepthMaterial = this.depth;
    im.matrixAutoUpdate = false;
    im.userData.cap = cap;
    this.scene.add(im);
    return im;
  }

  makeAO(cap) {
    const im = new THREE.InstancedMesh(this.aoGeo, this.aoMat, cap);
    im.count = 0; im.frustumCulled = false; im.matrixAutoUpdate = false; im.renderOrder = 1;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.userData.cap = cap;
    this.scene.add(im);
    return im;
  }

  grow(set, which, need) {
    const old = set[which];
    if (need <= old.userData.cap) return old;
    let cap = old.userData.cap;
    while (cap < need) cap *= 2;
    this.scene.remove(old);
    old.dispose();
    return (set[which] = this.makeIM(old.geometry, cap, which === 'near'));
  }

  // ------------------------------------------------ especie para un árbol
  sectorAt(x, z, cache) {
    if (!this.sectors) return null;
    const k = Math.round(x / 25) * 100000 + Math.round(z / 25);
    if (cache.has(k)) return cache.get(k);
    const s = this.sectors.at(x, z);
    cache.set(k, s);
    return s;
  }

  pick(x, z, kind, street, cache) {
    const h = hash2(x * 1.7 + 3.1, z * 0.9 - 7.3);
    if (street) {
      const m = street.where && street.where(x, z) ? street.m2 : street.m;
      return choose(m, h);
    }
    // parques y lugares conocidos
    for (const a of AREAS) if (Math.abs(x - a.x) < a.r && Math.abs(z - a.z) < a.r && Math.hypot(x - a.x, z - a.z) < a.r) return choose(a.m, h);
    if (kind === 'hill') return choose(HILL, h);
    if (kind === 'palm') return choose(PALMS, h);
    if (kind === 'median' && h < 0.45) return choose(PALMS, h / 0.45);
    if (kind === 'medianWide' && z < -5000) return choose(NORTE_WIDE, h);
    const sec = this.sectorAt(x, z, cache);
    if (sec) for (const s of SECTORS) if (s.re.test(sec)) return choose(s.m, h);
    if (heightAt(x, z) > 10) return choose(HILL, h);
    return choose(DEFAULT, h);
  }

  // ------------------------------------------------ árboles de un chunk
  // d: datos del chunk; medPalms / medTrees: puntos de los parterres (world.js, addMedian)
  plant(world, ch, d, bounds, medPalms, medTrees) {
    const { x0, z0, x1, z1 } = bounds;
    // calles con nombre del chunk (para saber en qué avenida está cada árbol)
    const segs = [];
    for (const r of d.roads) {
      if (!DRIVE.has(r.t) || r.u || r.e) continue;
      const rule = r.n ? STREETS.find((s) => s.re.test(r.n)) : null;
      for (let i = 0; i + 3 < r.p.length; i += 2) segs.push({ ax: r.p[i], az: r.p[i + 1], bx: r.p[i + 2], bz: r.p[i + 3], w: r.w, rule, r });
    }
    const streetAt = (x, z, maxD) => {
      let best = null, bd = Infinity;
      for (const s of segs) {
        if (!s.rule) continue;
        const d = segDist(x, z, s.ax, s.az, s.bx, s.bz) - s.w / 2;
        if (d < maxD && d < bd) { bd = d; best = s.rule; }
      }
      return best;
    };
    const cache = new Map();
    const out = []; // [especie, x, y, z, escala]
    const taken = new Set();
    const mark = (x, z) => taken.add(Math.round(x / 4) * 100000 + Math.round(z / 4));
    const free = (x, z) => {
      const i = Math.round(x / 4), j = Math.round(z / 4);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (taken.has((i + a) * 100000 + j + b)) return false;
      return true;
    };
    const clear = (x, z) => !world.treeClear.some((e) => Math.hypot(x - e.x, z - e.z) < e.r) && !(world.enPuesto && world.enPuesto(x, z));
    // dentro del bosque de los cerros protegidos (bosque.js) ya hay un árbol por celda: no van los sueltos
    const wild = (kind) => kind === 'hill' || kind === 'osm';
    const add = (x, z, kind, maxD, rule) => {
      if (!clear(x, z)) return;
      // ni atravesando la losa de un paso elevado ni en la boca de un túnel (elevated.js)
      if (world.elev && world.elev.estorba(x, z, kind === 'mata' ? 0.5 : 3)) return;
      if (wild(kind) && world.bosque && world.bosque.has(x, z)) return;
      const st = rule || (maxD ? streetAt(x, z, maxD) : null);
      const sp = kind === 'mata' ? IDX.ixora : this.pick(x, z, kind, st, cache);
      const h = hash2(x, z);
      // en parterres angostos van árboles más jóvenes, para no tapar toda la calzada
      let s = 0.8 + h * 0.35;
      if (kind === 'median') s = (MODELS[sp].key === 'saman' || MODELS[sp].key === 'guachapeli' ? 0.58 : 0.72) + h * 0.22;
      else if (kind === 'row' || kind === 'palm') s = 0.78 + h * 0.25;
      else if (kind === 'mata') s = 0.7 + h * 0.55;
      out.push(sp, x, heightAt(x, z) + (kind === 'median' || kind === 'medianWide' ? MED_H : 0), z, s);
      mark(x, z);
    };
    for (let i = 0; i < medPalms.length; i += 2) add(medPalms[i], medPalms[i + 1], 'median', 9);
    for (let i = 0; i < medTrees.length; i += 2) add(medTrees[i], medTrees[i + 1], 'medianWide', 12);
    const pal = d.palms || [];
    for (let i = 0; i < pal.length; i += 2) add(pal[i], pal[i + 1], 'palm', 10);
    const tr = d.trees || [];
    for (let i = 0; i < tr.length; i += 2) add(tr[i], tr[i + 1], d.bare || d.monte ? 'hill' : 'osm', 9);
    // árboles y matas de las áreas verdes que el mapa traía peladas (pipeline/reverdecer.mjs): fuera de los lugares
    // hechos a mano, que traen su propia jardinería, y del agua
    for (const [l, kind] of [[d.verdes, 'osm'], [d.matas, 'mata']]) {
      if (!l) continue;
      for (let i = 0; i < l.length; i += 2) if (!world.isExcluded(l[i], l[i + 1]) && !world.inWater(l[i], l[i + 1])) add(l[i], l[i + 1], kind, kind === 'osm' ? 9 : 0);
    }
    // la fila de árboles de las franjas verdes de afuera de las urbanizaciones cerradas (franjas.js)
    const fr = (world.franjas && world.franjas.trees(ch.key)) || [];
    for (let i = 0; i < fr.length; i += 2) if (free(fr[i], fr[i + 1]) && !world.isExcluded(fr[i], fr[i + 1])) add(fr[i], fr[i + 1], 'row', 9);

    // veredas de las calles del listado que no tenían árboles
    const rowSegs = segs.filter((s) => s.rule && s.rule.rows && ROWS_TYPES.has(s.r.t) && !s.r.b);
    if (rowSegs.length) {
      const blds = (d.buildings || []).map((b) => {
        let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
        for (let i = 0; i < b.p.length; i += 2) { bx0 = Math.min(bx0, b.p[i]); bx1 = Math.max(bx1, b.p[i]); bz0 = Math.min(bz0, b.p[i + 1]); bz1 = Math.max(bz1, b.p[i + 1]); }
        return { p: b.p, bx0, bz0, bx1, bz1 };
      });
      const onBuilding = (x, z) => {
        for (const b of blds) {
          if (x < b.bx0 - 1.6 || x > b.bx1 + 1.6 || z < b.bz0 - 1.6 || z > b.bz1 + 1.6) continue;
          if (pip(b.p, x, z)) return true;
          for (let i = 0, j = b.p.length - 2; i < b.p.length; j = i, i += 2) if (segDist(x, z, b.p[j], b.p[j + 1], b.p[i], b.p[i + 1]) < 1.6) return true;
        }
        return false;
      };
      const onRoad = (x, z, own) => {
        for (const s of segs) if (s !== own && segDist(x, z, s.ax, s.az, s.bx, s.bz) < s.w / 2 + 1.1) return true;
        return false;
      };
      for (const s of rowSegs) {
        const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz);
        if (L < 6) continue;
        const ux = dx / L, uz = dz / L, off = s.w / 2 + 1.3;
        for (const side of [-1, 1]) {
          for (let t = 3 + hash2(s.ax + side, s.az) * 10; t < L - 2; t += 14) {
            const x = s.ax + ux * t - uz * side * off, z = s.az + uz * t + ux * side * off;
            if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
            if (hash2(x * 0.3, z * 0.7) < 0.15 || !free(x, z)) continue;
            if (onRoad(x, z, s) || onBuilding(x, z) || world.isExcluded(x, z) || world.inWater(x, z)) continue;
            add(x, z, 'row', 0, s.rule);
          }
        }
      }
    }
    this.setChunk(ch.key, out);
  }

  // guarda las matrices ya armadas del chunk
  setChunk(key, out) {
    const n = out.length / 5;
    if (!n) { this.removeChunk(key); return; }
    const sp = new Uint8Array(n), m = new Float32Array(n * 16), c = new Float32Array(n * 3), xz = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const k = out[i * 5], x = out[i * 5 + 1], y = out[i * 5 + 2], z = out[i * 5 + 3], s = out[i * 5 + 4];
      const h = hash2(x * 0.37, z * 1.13);
      _eul.set(0, h * Math.PI * 2, 0);
      _quat.setFromEuler(_eul);
      _mat4.compose(_pos.set(x, y, z), _quat, _scl.set(s, s * (0.92 + h * 0.16), s));
      _mat4.toArray(m, i * 16);
      sp[i] = k;
      // cada árbol con un tono un poco distinto
      const t = 0.88 + hash2(z, x) * 0.22;
      c[i * 3] = t * (0.97 + h * 0.06); c[i * 3 + 1] = t; c[i * 3 + 2] = t * (0.96 + (1 - h) * 0.06);
      xz[i * 2] = x; xz[i * 2 + 1] = z;
    }
    this.chunks.set(key, { sp, m, c, xz, n });
    this.dirty = true;
  }

  removeChunk(key) {
    if (this.chunks.delete(key)) this.dirty = true;
  }

  // ------------------------------------------------ cada cuadro
  update(px, pz) {
    const t = (performance.now() - this.t0) / 1000;
    this.uni.uTreeT.value = t;
    // la brisa sube y baja despacio
    this.uni.uTreeWind.value.z = 0.85 + 0.3 * Math.sin(t * 0.05) + 0.15 * Math.sin(t * 0.13 + 1);
    this.uni.uTreeP.value.set(px, heightAt(px, pz), pz);
    if (this.dirty || Math.abs(px - this.cx) > 18 || Math.abs(pz - this.cz) > 18) this.rebuild(px, pz);
    else if (performance.now() - (this.aoT || 0) > 1500) this.liftAO();
  }

  // reparte los árboles cargados entre cercanos (con detalle) y lejanos (simples)
  rebuild(px, pz) {
    this.dirty = false;
    this.cx = px; this.cz = pz;
    const N = MODELS.length, nearC = new Array(N).fill(0), farC = new Array(N).fill(0);
    const R2 = this.near * this.near;
    const isNear = [];
    for (const e of this.chunks.values()) {
      const flags = new Uint8Array(e.n);
      for (let i = 0; i < e.n; i++) {
        const dx = e.xz[i * 2] - px, dz = e.xz[i * 2 + 1] - pz;
        if (dx * dx + dz * dz < R2) { flags[i] = 1; nearC[e.sp[i]]++; } else farC[e.sp[i]]++;
      }
      isNear.push(flags);
    }
    const ims = this.sets.map((set, k) => ({ near: this.grow(set, 'near', nearC[k]), far: this.grow(set, 'far', farC[k]) }));
    const ni = new Array(N).fill(0), fi = new Array(N).fill(0);
    const nAll = nearC.reduce((a, b) => a + b, 0);
    if (nAll > this.ao.userData.cap) {
      let cap = this.ao.userData.cap; while (cap < nAll) cap *= 2;
      this.scene.remove(this.ao); this.ao.dispose(); this.ao = this.makeAO(cap);
    }
    const aoA = this.ao.instanceMatrix.array;
    let ai = 0;
    let q = 0;
    for (const e of this.chunks.values()) {
      const flags = isNear[q++];
      for (let i = 0; i < e.n; i++) {
        const k = e.sp[i];
        const im = flags[i] ? ims[k].near : ims[k].far;
        const j = flags[i] ? ni[k]++ : fi[k]++;
        im.instanceMatrix.array.set(e.m.subarray(i * 16, i * 16 + 16), j * 16);
        im.instanceColor.array.set(e.c.subarray(i * 3, i * 3 + 3), j * 3);
        if (flags[i]) {
          const o = i * 16, sc = Math.hypot(e.m[o], e.m[o + 1], e.m[o + 2]) * this.aoR[k], t = ai++ * 16;
          aoA.fill(0, t, t + 16);
          aoA[t] = sc; aoA[t + 5] = 1; aoA[t + 10] = sc; aoA[t + 15] = 1;
          aoA[t + 12] = e.m[o + 12]; aoA[t + 13] = e.m[o + 13]; aoA[t + 14] = e.m[o + 14];
        }
      }
    }
    for (let k = 0; k < N; k++) for (const [im, n] of [[ims[k].near, ni[k]], [ims[k].far, fi[k]]]) {
      im.count = n;
      im.visible = n > 0;
      im.instanceMatrix.needsUpdate = true;
      im.instanceColor.needsUpdate = true;
    }
    this.ao.count = ai; this.ao.visible = ai > 0;
    // altura del árbol (terreno) para volver a medir el piso dibujado encima (plaza, muelle, adoquines)
    this.aoBase = new Float32Array(ai);
    for (let i = 0; i < ai; i++) this.aoBase[i] = aoA[i * 16 + 13];
    this.liftAO();
  }

  // la sombra va sobre lo que se pisa, no bajo una plaza o un muelle; se vuelve a medir cada poco porque el
  // piso de un chunk se indexa cuando el jugador se acerca (suelo.js)
  liftAO() {
    const a = this.ao.instanceMatrix.array, b = this.aoBase;
    if (!b) return;
    for (let i = 0; i < b.length; i++) a[i * 16 + 13] = Math.max(groundY(a[i * 16 + 12], a[i * 16 + 14], b[i]) + 0.03, b[i] + 0.12); // sobre plazas y césped de los lugares (a 0,07-0,09), que el índice del piso no conoce
    this.ao.instanceMatrix.needsUpdate = true;
    this.aoT = performance.now();
  }

  // ------------------------------------------------ para probar
  // todas las especies en fila (desde la consola: __gye.world.forest.showroom())
  showroom(x, z, gap = 18, cols = 7) {
    const out = [];
    MODELS.forEach((m, i) => {
      const tx = x + ((i % cols) - (cols - 1) / 2) * gap, tz = z + Math.floor(i / cols) * gap * 1.3;
      out.push(i, tx, heightAt(tx, tz), tz, 1);
    });
    this.setChunk('__showroom', out);
    return MODELS.map((m) => m.name);
  }

  stats() {
    const by = {};
    let total = 0;
    for (const e of this.chunks.values()) for (let i = 0; i < e.n; i++) { const k = MODELS[e.sp[i]].key; by[k] = (by[k] || 0) + 1; total++; }
    const tris = this.geo.map((g, i) => ({ key: MODELS[i].key, hi: g.hi.index.count / 3, lo: g.lo.index.count / 3 }));
    return { total, by, tris, near: this.sets.reduce((s, x) => s + x.near.count, 0), far: this.sets.reduce((s, x) => s + x.far.count, 0) };
  }
}

export { STREETS, AREAS, SECTORS };
