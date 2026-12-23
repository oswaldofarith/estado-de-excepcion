// Las estaciones de la Aerovía (el teleférico Guayaquil–Durán) y lo que comparten el modelo y el viaje.
// Cada estación es como las reales: la sala de embarque elevada sobre columnas, con paredes de vidrio y la
// cubierta blanca con la franja azul y el letrero AEROVÍA; adentro la rueda del cable y cabinas azules
// esperando; al lado, la torre de la escalera y el ascensor, y abajo la boletería.
// El tamaño y la orientación salen del edificio de la estación en OSM (aerovia.json, stations[i].hall).
// El edificio genérico que OSM pone ahí se quita (world.exclusions).
import * as THREE from 'three';
import { PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';

export const AERO_BLUE = '#1f6fb2';
export const DECK = 9; // altura del piso de embarque sobre el suelo (m)
export const CABLE_H = 14; // altura del cable al entrar a la estación (landmarks.js usa la misma)

// las tres estaciones a donde se puede viajar (las del cable, en orden del centro a Durán)
export const AERO_STOPS = [
  { key: 'centro', re: /Parque Centenario/i, name: 'Av. Quito y 9 de Octubre', sub: 'Centro, junto al Parque Centenario' },
  { key: 'mosqueteros', re: /Cuatro Mosqueteros/i, name: 'Los 4 Mosqueteros', sub: 'Malecón, junto a la ESPOL de Las Peñas' },
  { key: 'duran', re: /^Dur[aá]n$/i, name: 'Durán', sub: 'Malecón Dr. Roberto Gilbert' },
];

const lineOf = (data) => {
  const p = data && data.lines && data.lines[0] ? data.lines[0].p : [];
  const pts = [];
  for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
  return pts;
};

const segDist = (px, pz, x1, z1, x2, z2) => {
  const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1;
  const k = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / l2));
  return Math.hypot(x1 + dx * k - px, z1 + dz * k - pz);
};
const ringDist = (px, pz, q) => { let d = Infinity; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) d = Math.min(d, segDist(px, pz, q[j], q[j + 1], q[i], q[i + 1])); return d; };
const ringInside = (px, pz, q) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) { const xi = q[i], zi = q[i + 1], xj = q[j], zj = q[j + 1]; if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) c = !c; } return c; };

// el marco de cada estación con edificio en OSM: centro, eje (a lo largo del cable), tamaño, de qué lados
// entra el cable, la torre de la escalera y el punto donde se llega a pie (la puerta de la torre)
export function aeroFrames(data, world) {
  const pts = lineOf(data);
  if (pts.length < 2) return [];
  // distancia a lo largo del cable de cada vértice
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const out = [];
  for (const s of data.stations || []) {
    const h = s.hall;
    if (!h) continue;
    let k = 0, kd = Infinity;
    for (let i = 0; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - s.x, pts[i][1] - s.z); if (d < kd) { kd = d; k = i; } }
    if (kd > 40) continue;
    let ux = Math.cos(h.a), uz = Math.sin(h.a);
    const a0 = pts[Math.max(0, k - 1)], a1 = pts[Math.min(pts.length - 1, k + 1)];
    if ((a1[0] - a0[0]) * ux + (a1[1] - a0[1]) * uz < 0) { ux = -ux; uz = -uz; } // u apunta hacia Durán
    const vx = -uz, vz = ux;
    // el cable pasa por el nodo de la estación: el centro se corre de lado hasta el cable
    const ov = (s.x - h.x) * vx + (s.z - h.z) * vz;
    const x = h.x + vx * ov, z = h.z + vz * ov;
    const L = Math.max(30, Math.min(46, h.L)), W = Math.max(16, Math.min(24, h.W));
    const back = k > 0, fwd = k < pts.length - 1; // el cable entra por -u (desde el centro) y por +u (hacia Durán)
    const F = (u, v) => [x + ux * u + vx * v, z + uz * u + vz * v];
    // torre de la escalera: en la punta libre si es terminal; si no, al costado que no da al río
    // (de los lugares posibles, el que queda más lejos de las calles con carros y de los edificios: aerovia.json
    // trae las calles y edificios de alrededor de cada estación)
    const wet = (px, pz) => (world && world.inWater ? world.inWater(px, pz) : false);
    const cands = [];
    for (const su of [-1, 1]) {
      if ((su < 0 && back) || (su > 0 && fwd)) continue; // por ahí entra el cable
      for (const cv of [0, -W / 2 + 3.2, W / 2 - 3.2]) cands.push([su * (L / 2 + 4.2), cv, su, 0, 0.6]);
    }
    for (const sv of [-1, 1]) for (const cu of [-L / 2 + 6, 0, L / 2 - 6]) for (const ex of [0, 5, 10]) cands.push([cu, sv * (W / 2 + 4.6 + ex), 0, sv, -ex * 0.12]); // más lejos, con una pasarela más larga
    const clear = (px, pz, r) => {
      let c = 30;
      const R = s.roads || [];
      for (let i = 0; i + 4 < R.length; i += 5) c = Math.min(c, segDist(px, pz, R[i], R[i + 1], R[i + 2], R[i + 3]) - R[i + 4] / 2 - r);
      for (const q of s.blds || []) c = Math.min(c, ringInside(px, pz, q.p) ? -r - 2 : ringDist(px, pz, q.p) - r);
      return c;
    };
    // la cámara mira desde el sur (z+), alta: un edificio (o la misma sala) al sur del punto de llegada lo tapa si es
    // más alto que unas 2,4 veces la distancia
    const hidden = (px, pz, cu, cv, du0) => {
      for (let dz = 0.5; dz < 45; dz += 0.5) {
        const y = dz * 2.2, qz = pz + dz;
        const ou = (px - x) * ux + (qz - z) * uz, ov2 = (px - x) * vx + (qz - z) * vz;
        if (y < 22 && Math.abs(ou) < L / 2 + 3 && Math.abs(ov2) < W / 2 + 3) return true; // la sala con su techo
        if (y < 15 && Math.abs(ou - cu) < (du0 ? 4.6 : 3.9) && Math.abs(ov2 - cv) < (du0 ? 3.9 : 4.6)) return true; // la torre
        for (const q of s.blds || []) if (q.h > y && ringInside(px, qz, q.p)) return true;
      }
      return false;
    };
    let best = null;
    for (const [cu, cv, du0, dv0, bonus] of cands) {
      const [px, pz] = F(cu, cv), [qx, qz] = F(cu + du0 * 5.2, cv + dv0 * 5.6);
      if (wet(px, pz) || wet(qx, qz)) continue;
      const sc = Math.min(clear(px, pz, 3.4), clear(qx, qz, 0.6) + 1.5) + bonus - (hidden(qx, qz, cu, cv, du0) ? 12 : 0);
      if (!best || sc > best.sc) best = { sc, cu, cv, du0, dv0 };
    }
    if (!best) best = { cu: back ? -L / 2 + 6 : -L / 2 - 4.2, cv: back ? W / 2 + 4.6 : 0, du0: back ? 0 : -1, dv0: back ? 1 : 0 };
    const tu = best.cu, tv = best.cv, du = best.du0, dv = best.dv0; // centro de la torre y hacia dónde mira su puerta
    const st = AERO_STOPS.find((q) => q.re.test(s.n));
    const [tx, tz] = F(tu, tv);
    const [fx, fz] = F(tu + du * 5.2, tv + dv * 5.6);
    out.push({
      n: s.n, stop: st || null, node: { x: s.x, z: s.z }, x, z, ux, uz, vx, vz, a: Math.atan2(uz, ux), L, W, back, fwd,
      tower: { u: tu, v: tv, du, dv, x: tx, z: tz }, foot: { x: fx, z: fz, h: Math.atan2(uz * du + vz * dv, ux * du + vx * dv) },
      sa: acc[k], hide: { x: h.bx, z: h.bz }, F,
    });
  }
  return out;
}

// cartel con texto en un canvas: el logo (una cabina colgando del cable) y AEROVÍA, con el nombre debajo
function aeroSign(text, sub, w, h) {
  const H = 128, W = Math.min(2048, Math.round((H * w) / h));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = AERO_BLUE; g.fillRect(0, 0, W, H);
  // logo: cabina blanca bajo el cable
  const lx = H * 0.55;
  g.strokeStyle = '#ffffff'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(lx - H * 0.36, H * 0.2); g.lineTo(lx + H * 0.36, H * 0.12); g.stroke();
  g.beginPath(); g.moveTo(lx, H * 0.16); g.lineTo(lx, H * 0.34); g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  if (g.roundRect) g.roundRect(lx - H * 0.24, H * 0.34, H * 0.48, H * 0.46, H * 0.1); else g.rect(lx - H * 0.24, H * 0.34, H * 0.48, H * 0.46);
  g.fill();
  g.fillStyle = AERO_BLUE; g.fillRect(lx - H * 0.17, H * 0.42, H * 0.34, H * 0.16);
  const x0 = H * 1.1, maxW = W - x0 - H * 0.2;
  g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle';
  let fs = sub ? 66 : 84;
  const font = (n, wgt) => `${wgt} ${n}px system-ui, -apple-system, Helvetica, Arial, sans-serif`;
  g.font = font(fs, 900);
  while (g.measureText(text).width > maxW && fs > 18) { fs -= 4; g.font = font(fs, 900); }
  g.fillText(text, x0, sub ? H * 0.37 : H * 0.53);
  if (sub) {
    let f2 = 34; g.font = font(f2, 600);
    while (g.measureText(sub).width > maxW && f2 > 12) { f2 -= 2; g.font = font(f2, 600); }
    g.fillText(sub, x0, H * 0.78);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, fog: true }));
}

// arma la estación f: b = cajas opacas, gl = vidrio; devuelve los carteles (mallas sueltas)
// opts.booth: dibujar la boletería abajo (Durán ya tiene la suya en duran.js)
export function buildAeroStation(b, gl, f, opts = {}) {
  const y0 = heightAt(f.x, f.z), a = -f.a, { L, W, F } = f;
  const at = (u, v, y, sx, sy, sz, col, g = b) => { const [x, z] = F(u, v); g.addGeometry(PRIM.box, M(x, y0 + y, z, sx, sy, sz, a), col); };
  const concrete = '#cdcac3', white = '#f3f5f6', steel = '#9aa4ad', dark = '#3d4650';
  // columnas y vigas
  const nu = Math.max(3, Math.round(L / 9));
  for (let i = 0; i <= nu; i++) {
    const u = -L / 2 + 2 + ((L - 4) * i) / nu;
    for (const s of [-1, 1]) at(u, s * (W / 2 - 1.6), (DECK - 1.1) / 2, 1.1, DECK - 1.1, 1.1, concrete);
    at(u, 0, DECK - 1.6, 0.9, 1, W - 2, concrete);
  }
  // losa del piso de embarque, con borde azul
  at(0, 0, DECK - 0.55, L, 1.1, W, '#d8d5ce');
  for (const s of [-1, 1]) at(0, s * (W / 2 + 0.05), DECK - 0.55, L + 0.1, 0.5, 0.12, AERO_BLUE);
  at(0, 0, DECK + 0.03, L - 0.6, 0.06, W - 0.6, '#8f969c');
  // andén: dos franjas amarillas a lo largo de los rieles de las cabinas
  for (const s of [-1, 1]) at(0, s * 3.5 - s * 1.7, DECK + 0.07, L - 6, 0.04, 0.35, '#f2c230');
  // paredes de vidrio en los costados (marcos blancos cada 3 m) y en la punta libre
  const wallH = 4.2;
  for (const s of [-1, 1]) {
    at(0, s * (W / 2 - 0.25), DECK + 0.6 + wallH / 2, L - 0.4, wallH, 0.12, '#8ec3e6', gl);
    at(0, s * (W / 2 - 0.25), DECK + 0.3, L, 0.6, 0.35, white);
    for (let u = -L / 2 + 0.2; u <= L / 2; u += 3) at(u, s * (W / 2 - 0.25), DECK + 0.6 + wallH / 2, 0.16, wallH, 0.3, white);
  }
  for (const s of [-1, 1]) {
    const open = s < 0 ? f.back : f.fwd; // por donde entra el cable queda abierto arriba
    if (!open) {
      at(s * (L / 2 - 0.25), 0, DECK + 0.6 + wallH / 2, 0.12, wallH, W - 0.4, '#8ec3e6', gl);
      for (let v = -W / 2 + 0.2; v <= W / 2; v += 3) at(s * (L / 2 - 0.25), v, DECK + 0.6 + wallH / 2, 0.3, wallH, 0.16, white);
    } else {
      // vigas del portal por donde entran y salen las cabinas
      at(s * (L / 2 - 0.3), 0, DECK + 6.3, 0.6, 0.9, W - 1, steel);
      for (const v of [-1, 1]) at(s * (L / 2 - 0.3), v * (W / 2 - 0.6), DECK + 3.2, 0.5, 6.2, 0.5, steel);
    }
  }
  // la cubierta: losa blanca volada, franja azul alrededor con el letrero, y el lomo curvo encima
  const roofY = DECK + 7.4;
  at(0, 0, roofY, L + 3, 0.5, W + 3, white);
  at(0, 0, roofY - 0.75, L + 3.2, 1.1, W + 3.2, AERO_BLUE);
  const arcs = 6;
  for (let k = 0; k < arcs; k++) {
    const t0 = k / arcs, t1 = (k + 1) / arcs, vm = ((t0 + t1) / 2 - 0.5) * (W + 1);
    const hh = Math.sin(Math.PI * ((t0 + t1) / 2)) * 1.8;
    at(0, vm, roofY + 0.3 + hh / 2, L + 1, hh + 0.2, (W + 1) / arcs + 0.05, k % 2 ? '#eef1f3' : white);
  }
  // la rueda del cable y su caseta de máquinas, en cada punta por donde entra el cable
  for (const s of [-1, 1]) {
    const open = s < 0 ? f.back : f.fwd;
    const u = s * (L / 2 - 6);
    if (!open) {
      const [x, z] = F(u, 0);
      b.addGeometry(PRIM.cyl16, M(x, y0 + CABLE_H - 0.3, z, 7.4, 0.5, 7.4, a), dark);
      b.addGeometry(PRIM.cyl12, M(x, y0 + CABLE_H + 0.4, z, 1.6, 1.4, 1.6, a), '#c8ced3');
      at(u + s * 1.5, 0, roofY - 2.6, 6, 2.4, 6, '#dfe3e6');
    } else {
      // rieles guía de las cabinas, a cada lado del eje
      for (const v of [-1, 1]) at(s * (L / 4), v * 3.5, CABLE_H - 0.8, L / 2, 0.3, 0.3, steel);
    }
  }
  if (!(f.back && f.fwd)) {
    // en las terminales, el riel da la vuelta alrededor de la rueda: tramo recto a cada lado
    for (const v of [-1, 1]) at(0, v * 3.5, CABLE_H - 0.8, L - 10, 0.3, 0.3, steel);
  }
  // (las cabinas ya no esperan quietas en el andén: pasan despacio por la sala, una tras otra; ver aeroloop.js)
  // la torre de la escalera y el ascensor, con su puerta abajo
  const T = f.tower, tw = 7, td = 8.4, th = DECK + 4;
  const tsx = T.du ? td : tw, tsz = T.du ? tw : td;
  at(T.u, T.v, th / 2, tsx, th, tsz, '#e9ecee');
  at(T.u, T.v, th + 0.25, tsx + 0.6, 0.5, tsz + 0.6, AERO_BLUE);
  // franja de vidrio de la escalera (diagonal escalonada) y puerta
  const fu = T.u + T.du * (tsx / 2 + 0.03), fv = T.v + T.dv * (tsz / 2 + 0.03);
  const side = T.du ? [0, 1] : [1, 0]; // dirección a lo largo de la cara
  for (let k = 0; k < 6; k++) {
    const o = -2.2 + k * 0.9, y = 1.4 + k * (DECK - 1) / 6;
    at(fu + side[0] * o, fv + side[1] * o, y + 0.8, T.du ? 0.08 : 1, 1.6, T.du ? 1 : 0.08, '#8ec3e6', gl);
  }
  at(fu + side[0] * 2.3, fv + side[1] * 2.3, 1.2, T.du ? 0.1 : 1.6, 2.4, T.du ? 1.6 : 0.1, '#2b3a46');
  at(fu + side[0] * 2.3, fv + side[1] * 2.3, 2.55, T.du ? 0.2 : 2.2, 0.25, T.du ? 2.2 : 0.2, AERO_BLUE);
  // pasarela de la torre a la sala
  if (!T.du) at(T.u, (T.v + Math.sign(T.v) * (W / 2)) / 2, DECK + 1.8, 3.2, 3.6, Math.abs(T.v) - W / 2 + 0.4, '#e9ecee');
  // boletería bajo la sala
  if (opts.booth !== false) {
    const bu = T.du ? T.u * 0.55 : T.u > 0 ? T.u - 6 : T.u + 6, bv = T.du ? -W / 4 : T.v - Math.sign(T.v) * 5.5;
    at(bu, bv, 1.5, 5.4, 3, 3.6, white);
    at(bu, bv, 3.15, 6, 0.3, 4.2, AERO_BLUE);
    at(bu, bv - (T.du ? 0 : Math.sign(T.v) * 0), 1.4, 5.5, 1.1, 3.7, '#5f8aa6', gl);
  }
  // los carteles: AEROVÍA en la franja azul de los dos costados, y el nombre en la torre
  const signs = [];
  const name = f.stop ? f.stop.name : f.n;
  for (const s of [-1, 1]) {
    const m = aeroSign('AEROVÍA', 'Estación ' + name, Math.min(L * 0.55, 18), 1.6);
    const [x, z] = F(0, s * (W / 2 + 1.7));
    m.position.set(x, y0 + roofY - 0.75, z);
    m.rotation.y = Math.atan2(f.vx * s, f.vz * s);
    signs.push(m);
  }
  {
    const m = aeroSign('AEROVÍA', name, 5.6, 1.1);
    const [x, z] = F(T.u + T.du * (tsx / 2 + 0.06), T.v + T.dv * (tsz / 2 + 0.06));
    m.position.set(x, y0 + th - 1.4, z);
    const nx = f.ux * T.du + f.vx * T.dv, nz = f.uz * T.du + f.vz * T.dv;
    m.rotation.y = Math.atan2(nx, nz);
    signs.push(m);
  }
  return { signs, tower: { x: T.x, z: T.z, sx: tsx, sz: tsz } };
}

// La cabina que cuelga del cable (el origen queda en el cable, el frente hacia +x): b = lo opaco, w = las ventanas,
// que van aparte porque de noche se encienden (glowMat). Azul abajo, la franja de ventanas alrededor, techo claro
// con las puntas azules (lo que más se ve desde la cámara alta), y el brazo con la mordaza que la agarra al cable.
export const CABIN_FLOOR = -4.26; // de qué altura bajo el cable queda el piso de la cabina
export function buildCabin(b, w) {
  const at = (g, x, y, z, sx, sy, sz, col) => g.addGeometry(PRIM.box, M(x, y, z, sx, sy, sz), col);
  const white = '#f3f5f6', grip = '#5a6168';
  // mordaza y brazo
  at(b, 0, 0.05, 0, 0.9, 0.26, 0.3, grip);
  at(b, 0, -0.86, 0, 0.16, 1.56, 0.16, grip);
  at(b, 0, -1.66, 0, 1.1, 0.12, 0.5, grip);
  // techo
  at(b, 0, -1.75, 0, 1.7, 0.16, 1.5, '#e9eef2');
  at(b, 0, -1.93, 0, 2.4, 0.26, 2.2, white);
  for (const s of [-1, 1]) at(b, s * 1.07, -1.93, 0, 0.3, 0.28, 2.22, AERO_BLUE);
  // ventanas todo alrededor, con los parantes de las esquinas y el de la puerta a cada lado
  at(w, 0, -2.61, 0, 2.5, 1.1, 2.3, '#21384f');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(b, sx * 1.19, -2.61, sz * 1.09, 0.16, 1.1, 0.16, AERO_BLUE);
  for (const sz of [-1, 1]) at(b, 0, -2.61, sz * 1.12, 0.1, 1.1, 0.1, '#c9d3da');
  // cuerpo
  at(b, 0, -3.2, 0, 2.54, 0.14, 2.34, white);
  at(b, 0, -3.68, 0, 2.5, 0.96, 2.3, AERO_BLUE);
  at(b, 0, -4.2, 0, 2.2, 0.12, 1.9, '#2b3a46');
}

// esquinas de un rectángulo del marco (para los sólidos)
export function rectCorners(f, u, v, su, sv) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => f.F(u + (a * su) / 2, v + (c * sv) / 2));
}
