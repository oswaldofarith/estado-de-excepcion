// La Universidad de las Artes en la antigua Gobernación y Correos, en el Malecón Simón Bolívar y Francisco Aguirre Abad:
// la manzana entera entre el Malecón, la Aguirre, la Pichincha y la Plaza de la Administración. Neoclásica, crema con
// molduras blancas: portales de arcos de medio punto sobre pilares almohadillados en la planta baja, dos pisos de
// ventanas (las de abajo con frontones), cornisa y balaustrada. Hacia el Malecón, el pabellón central con el gran arco
// de entrada entre columnas pareadas, el ático alzado y la cúpula plateada detrás; en la esquina del Malecón y la
// Aguirre, la esquina ochavada con su frontón y la cartela en lo alto. Arriba, el techo en cruz de planchas gris oscuro a
// dos aguas y cuatro tragaluces en los patios, como en la foto aérea.
// Arte original y simplificado a partir de fotos: la huella es la de OpenStreetMap; el número de vanos y las medidas
// de cada pieza son aproximados.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { floodlight } from './noche.js';

const WALL = '#ece2c6', TRIM = '#f7f3e8', PIER = '#e2d6b6', SHADE = '#6d6656', DARK = '#2c3034', ROOF = '#4f555b', FLAT = '#c9c5bb';
const G = 6.5, F1 = 11, TOPW = 15.6, PAR = 17; // planta baja, primer piso, cornisa, pretil
const PORCH = 3; // fondo de los portales

const cache = {};
// bloque con un arco de medio punto recortado abajo (el tímpano entre dos pilares del portal)
function archGeo(P, r, spring, H, depth) {
  const k = `a${P.toFixed(2)}_${r}_${spring}_${H}_${depth}`;
  if (cache[k]) return cache[k];
  const s = new THREE.Shape();
  s.moveTo(-P / 2, spring); s.lineTo(-r, spring);
  for (let i = 1; i < 12; i++) { const a = Math.PI - (i / 12) * Math.PI; s.lineTo(Math.cos(a) * r, spring + Math.sin(a) * r); }
  s.lineTo(r, spring); s.lineTo(P / 2, spring); s.lineTo(P / 2, H); s.lineTo(-P / 2, H); s.lineTo(-P / 2, spring);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return (cache[k] = g);
}
// prisma triangular (frontón o techo a dos aguas): base w, alto h, largo L a lo largo de z
function gableGeo(w, h, L) {
  const k = `g${w}_${h}_${L}`;
  if (cache[k]) return cache[k];
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false });
  g.translate(0, 0, -L / 2);
  return (cache[k] = g);
}
// la planta ochavada (x hacia el Malecón, z hacia la plaza; la esquina del Malecón y la Aguirre es (+X, -Z)), de alto h.
// El Shape va en (x, y) con y = -z, y se acuesta para que la extrusión suba.
function massGeo(X, Z, ch, h, inset) {
  const s = new THREE.Shape(), x = X - inset, z = Z - inset, c = ch;
  s.moveTo(-x, -z); s.lineTo(x, -z); s.lineTo(x, z - c); s.lineTo(x - c, z); s.lineTo(-x, z); s.lineTo(-x, -z);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

export function buildUArtes(lm, bd) {
  const p = bd.p, n = p.length / 2;
  // el lado del Malecón: el que mira más al este
  let best = -1, bi = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; const mx = (p[i * 2] + p[j * 2]) / 2; if (mx > best) { best = mx; bi = i; } }
  const j = (bi + 1) % n;
  let tx = p[j * 2] - p[bi * 2], tz = p[j * 2 + 1] - p[bi * 2 + 1];
  if (tz < 0) { tx = -tx; tz = -tz; } // de norte (Aguirre) a sur (plaza)
  const tl = Math.hypot(tx, tz); tx /= tl; tz /= tl;
  const nx = tz, nz = -tx; // hacia el Malecón
  let cx = 0, cz = 0;
  for (let i = 0; i < n; i++) { cx += p[i * 2] / n; cz += p[i * 2 + 1] / n; }
  let X = 0, Z = 0;
  for (let i = 0; i < n; i++) {
    const dx = p[i * 2] - cx, dz = p[i * 2 + 1] - cz;
    X = Math.max(X, Math.abs(dx * nx + dz * nz)); Z = Math.max(Z, Math.abs(dx * tx + dz * tz));
  }
  X -= 0.4; Z -= 0.4;
  const CH = 7; // la esquina ochavada
  const g = new THREE.Group(), b = new Builder();
  const add = (geo, m, c) => b.addGeometry(geo, m, c);
  // ---------- la masa: la planta baja metida detrás de los portales, los pisos de arriba al filo ----------
  const mass = (h, inset, y, c) => { const geo = massGeo(X, Z, CH, h, inset); add(geo, M(0, y, 0), c); geo.dispose(); };
  mass(G, PORCH, 0, '#d9cfb4');
  mass(TOPW - G, 0, G, WALL);
  mass(0.4, -0.15, G - 0.4, TRIM); // el cielo raso de los portales con su borde
  mass(0.3, 0.5, TOPW, FLAT); // la azotea
  // ---------- las fachadas: cada lado como un tramo recto (a0 → a1) con su normal hacia afuera ----------
  const sides = [
    { a: [X, -Z + CH], b: [X, Z], n: [1, 0], main: true }, // Malecón
    { a: [X, Z], b: [-X, Z], n: [0, 1] }, // plaza
    { a: [-X, Z], b: [-X, -Z], n: [-1, 0] }, // Pichincha
    { a: [-X, -Z], b: [X - CH, -Z], n: [0, -1] }, // Aguirre
  ];
  const PAV = 17; // ancho del pabellón central del Malecón
  for (const sd of sides) {
    const [ax, az] = sd.a, [bx, bz] = sd.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const [fx, fz] = sd.n, ry = Math.atan2(-uz, ux);
    const P = (s, d) => [ax + ux * s + fx * d, az + uz * s + fz * d];
    // vanos de ~4,6 m; en el Malecón se salta el pabellón del medio
    const gap = sd.main ? [L / 2 - PAV / 2, L / 2 + PAV / 2] : null;
    const runs = gap ? [[0, gap[0]], [gap[1], L]] : [[0, L]];
    for (const [r0, r1] of runs) {
      const nb = Math.max(1, Math.round((r1 - r0) / 4.6)), bw = (r1 - r0) / nb;
      for (let k = 0; k < nb; k++) {
        const sc = r0 + (k + 0.5) * bw, [x, z] = P(sc, 0);
        // portal: el tímpano con el arco y el pilar almohadillado de la izquierda
        add(archGeo(bw, bw * 0.33, 3.9, G - 0.4, 0.8), M(x - fx * 0.4, 0, z - fz * 0.4, 1, 1, 1, ry), WALL);
        const [px, pz] = P(r0 + k * bw, -0.4);
        add(PRIM.box, M(px, G / 2 - 0.2, pz, 1.25, G - 0.4, 0.95, ry), PIER);
        for (let y = 0.9; y < G - 0.6; y += 0.75) add(PRIM.box, M(px + fx * 0.06, y, pz + fz * 0.06, 1.3, 0.07, 0.95, ry), '#cfc2a0');
        // las puertas al fondo del portal
        const [dx, dz] = P(sc, -PORCH + 0.05);
        add(PRIM.box, M(dx, 1.6, dz, 1.6, 3.2, 0.1, ry), '#4a3b2c');
        // primer piso: ventana con marco y frontón (triangular y curvo, alternados)
        const [wx, wz] = P(sc, 0.06);
        add(PRIM.box, M(wx, 8.6, wz, 1.5, 2.7, 0.1, ry), DARK);
        add(PRIM.box, M(wx, 8.6, wz, 1.9, 3.1, 0.06, ry), TRIM);
        add(PRIM.box, M(wx + fx * 0.15, 7.15, wz + fz * 0.15, 2.1, 0.22, 0.35, ry), TRIM);
        if (k % 2 === 0) add(gableGeo(2.4, 0.7, 0.3), M(wx + fx * 0.15, 10.25, wz + fz * 0.15, 1, 1, 1, ry), TRIM);
        else add(PRIM.cyl16, M(wx + fx * 0.15, 10.2, wz + fz * 0.15, 2.3, 0.3, 0.9, ry, Math.PI / 2), TRIM);
        // segundo piso: ventana más chica
        add(PRIM.box, M(wx, 12.9, wz, 1.3, 1.9, 0.1, ry), DARK);
        add(PRIM.box, M(wx, 12.9, wz, 1.65, 2.25, 0.06, ry), TRIM);
        // pilastras pareadas entre los vanos de arriba
        if (k > 0) for (const o of [-0.45, 0.45]) {
          const [qx, qz] = P(r0 + k * bw + o, 0.12);
          add(PRIM.box, M(qx, (G + TOPW) / 2, qz, 0.42, TOPW - G, 0.25, ry), TRIM);
        }
      }
    }
    // impostas, cornisa y balaustrada a lo largo del lado
    const [mx, mz] = P(L / 2, 0);
    add(PRIM.box, M(mx + fx * 0.15, G + 0.1, mz + fz * 0.15, L, 0.45, 0.5, ry), TRIM);
    add(PRIM.box, M(mx + fx * 0.1, F1 - 0.05, mz + fz * 0.1, L, 0.3, 0.35, ry), TRIM);
    add(PRIM.box, M(mx + fx * 0.25, TOPW - 0.25, mz + fz * 0.25, L, 0.7, 0.8, ry), TRIM);
    add(PRIM.box, M(mx + fx * 0.05, TOPW + 0.15, mz + fz * 0.05, L, 0.3, 0.5, ry), '#e9e1cd');
    const nbal = lm.lowSpec ? 0 : Math.round(L / 0.55);
    if (lm.lowSpec) add(PRIM.box, M(mx, TOPW + 0.75, mz, L, 0.9, 0.3, ry), '#e6dcc4');
    for (let k = 0; k < nbal; k++) {
      const [qx, qz] = P((k + 0.5) * (L / nbal), -0.05);
      add(PRIM.cyl6, M(qx, TOPW + 0.75, qz, 0.2, 0.9, 0.2), TRIM);
    }
    add(PRIM.box, M(mx - fx * 0.05, TOPW + 1.3, mz - fz * 0.05, L, 0.2, 0.35, ry), TRIM);
    // zócalo
    add(PRIM.box, M(mx + fx * 0.05, 0.2, mz + fz * 0.05, L, 0.4, 0.95, ry), '#cdbf9d');
  }
  // ---------- el pabellón central del Malecón: gran arco entre columnas pareadas, ático y cúpula ----------
  {
    const fx = 1, ry = Math.atan2(-1, 0); // a lo largo de z, mirando al Malecón (+x)
    const zc = (-Z + CH + Z) / 2, x0 = X + 0.9, HP = 21;
    // los dos machones a los lados del arco y el tímpano con el arco de medio punto
    const sw = PAV / 2 - 3.6;
    for (const sz of [-1, 1]) add(PRIM.box, M(X + 0.8, (HP - 4) / 2, zc + sz * (3.6 + sw / 2), 1.6, HP - 4, sw), WALL);
    add(archGeo(PAV, 3.6, 9.4, HP - 4, 1.2), M(X + 1.0, 0, zc, 1, 1, 1, ry), WALL);
    add(PRIM.box, M(X + 0.3, HP - 2, zc, 2.6, 4, PAV - 1), WALL);
    // el hueco del arco: oscuro al fondo, con el vitral de colores en el medio punto
    add(PRIM.box, M(X + 0.36, 4.7, zc, 0.1, 9.4, 7.2), '#2a2826');
    add(PRIM.cyl16, M(X + 0.3, 9.4, zc, 7.2, 0.1, 7.2, 0, 0, Math.PI / 2), '#8a6f4a');
    // columnas pareadas a cada lado, con capitel y basa
    for (const sz of [-1, 1]) for (const o of [4.6, 6.2]) {
      const z = zc + sz * o;
      add(PRIM.cyl12, M(x0 + 0.7, 6.8, z, 0.95, 11.6, 0.95), TRIM);
      add(PRIM.box, M(x0 + 0.7, 0.5, z, 1.3, 1, 1.3), PIER);
      add(PRIM.box, M(x0 + 0.7, 12.8, z, 1.3, 0.6, 1.3), TRIM);
    }
    // entablamento, cartela y ático con los dos remates de las puntas
    add(PRIM.box, M(x0 + 0.8, 13.9, zc, 1.7, 1.6, PAV + 0.6), TRIM);
    add(PRIM.box, M(x0 + 0.95, 15.6, zc, 0.3, 1.2, 4.2), '#d8cba8');
    add(PRIM.box, M(X + 0.4, HP + 0.2, zc, 2.8, 0.5, PAV - 0.4), TRIM);
    for (const sz of [-1, 1]) {
      add(PRIM.box, M(X - 0.5, HP + 1.6, zc + sz * (PAV / 2 - 2.2), 4, 2.6, 4), WALL);
      add(PRIM.box, M(X - 0.5, HP + 3.05, zc + sz * (PAV / 2 - 2.2), 4.4, 0.35, 4.4), TRIM);
      add(PRIM.sphere, M(X - 0.5, HP + 3.7, zc + sz * (PAV / 2 - 2.2), 0.9, 0.9, 0.9), TRIM);
    }
    // ventanitas del ático
    for (let k = -3; k <= 3; k++) add(PRIM.box, M(X + 1.25, HP - 1.4, zc + k * 1.6, 0.1, 1.2, 0.8), DARK);
    // la cúpula plateada detrás del ático
    add(PRIM.cyl16, M(X - 6, HP + 1.6, zc, 6.4, 3.2, 6.4), WALL);
    add(PRIM.hemi, M(X - 6, HP + 3.2, zc, 6.6, 5.2, 6.6), '#c9cfd3');
    add(PRIM.cyl8, M(X - 6, HP + 6.4, zc, 0.9, 1.6, 0.9), '#bfc5c9');
    add(PRIM.cone8, M(X - 6, HP + 7.6, zc, 1.1, 1.0, 1.1), '#bfc5c9');
  }
  // ---------- la esquina ochavada (Malecón y Aguirre): arco, ventana con frontón, ático con frontón y cartela ----------
  {
    const ax = X, az = -Z + CH, bx = X - CH, bz = -Z;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(ax - bx, az - bz);
    const ux = (bx - ax) / L, uz = (bz - az) / L, ry = Math.atan2(-uz, ux);
    const fx = -uz, fz = ux; // hacia afuera (noreste)
    add(archGeo(L, 1.7, 3.9, G - 0.4, 0.8), M(mx - fx * 0.4, 0, mz - fz * 0.4, 1, 1, 1, ry), WALL);
    for (const sgn of [-1, 1]) add(PRIM.box, M(mx + ux * sgn * (L / 2 - 0.6) - fx * 0.4, G / 2 - 0.2, mz + uz * sgn * (L / 2 - 0.6) - fz * 0.4, 1.25, G - 0.4, 0.95, ry), PIER);
    add(PRIM.box, M(mx + fx * 0.05, 9.3, mz + fz * 0.05, 2.2, 3.6, 0.1, ry), DARK);
    add(PRIM.box, M(mx + fx * 0.02, 9.3, mz + fz * 0.02, 2.7, 4.1, 0.08, ry), TRIM);
    add(gableGeo(3.2, 0.9, 0.35), M(mx + fx * 0.2, 11.4, mz + fz * 0.2, 1, 1, 1, ry), TRIM);
    for (const sgn of [-1, 1]) add(PRIM.box, M(mx + ux * sgn * (L / 2 - 0.4) + fx * 0.2, (G + TOPW) / 2, mz + uz * sgn * (L / 2 - 0.4) + fz * 0.2, 0.7, TOPW - G, 0.45, ry), TRIM);
    // el ático de la esquina, más alto, con frontón y la cartela redonda
    add(PRIM.box, M(mx - fx * 0.6, TOPW + 1.6, mz - fz * 0.6, L + 0.4, 3.2, 1.6, ry), WALL);
    add(PRIM.box, M(mx + fx * 0.25, TOPW + 3.25, mz + fz * 0.25, L + 0.8, 0.35, 0.5, ry), TRIM);
    add(gableGeo(L + 0.6, 1.6, 0.6), M(mx - fx * 0.2, TOPW + 3.4, mz - fz * 0.2, 1, 1, 1, ry), WALL);
    add(PRIM.cyl16, M(mx + fx * 0.15, TOPW + 2.0, mz + fz * 0.15, 1.8, 0.2, 1.8, ry, Math.PI / 2), '#d7c9a3');
    add(PRIM.cyl16, M(mx + fx * 0.22, TOPW + 2.0, mz + fz * 0.22, 1.3, 0.1, 1.3, ry, Math.PI / 2), '#f4efe2');
  }
  // ---------- el techo en cruz a dos aguas y los tragaluces de los cuatro patios ----------
  const RW = 13, RH = 4.2;
  add(gableGeo(RW, RH, 2 * Z - 6), M(-1, TOPW + 0.3, 0), ROOF);
  add(gableGeo(RW, RH, 2 * X - 10), M(-2, TOPW + 0.3, 0, 1, 1, 1, Math.PI / 2), ROOF);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const qx = sx * (X / 2 + 2), qz = sz * (Z / 2 + 2);
    add(PRIM.box, M(qx, TOPW + 0.6, qz, 11, 0.6, 11), '#b9b4a8');
    add(PRIM.cone4, M(qx, TOPW + 2.2, qz, 12.5, 2.6, 12.5, Math.PI / 4), '#8fa2a8');
  }
  // los cuartos de máquinas sobre los techos planos
  add(PRIM.box, M(-X + 6, TOPW + 1.2, -Z + 6, 5, 2.4, 3), '#d6d0c2');
  add(PRIM.box, M(X - 9, TOPW + 1.0, Z - 6, 4, 2, 6), '#d6d0c2');
  g.add(lm.mesh(b));
  g.position.set(cx, heightAt(cx, cz), cz);
  g.rotation.y = Math.atan2(-nz, nx);
  // de noche, los focos la bañan de luz cálida
  floodlight(g);
  return g;
}
