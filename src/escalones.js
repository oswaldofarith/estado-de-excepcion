// Escalinatas con escalones de verdad (huella y contrahuella) en vez de una cinta inclinada: siguen el
// cerro en peldaños de 17 cm, así el protagonista sube pisando cada escalón (suelo.js lee las huellas).
// Las huellas van claras y las contrahuellas toman la franja oscura de la textura de escalones.
import * as THREE from 'three';

const RISE = 0.17; // alto de cada escalón
const LIFT = 0.05; // la huella queda al menos esto sobre el terreno
const SAMPLE = 0.2; // cada cuánto se mira el terreno para encontrar los cambios de nivel
const U = 0.5, V_TREAD = 0.7, V_RISER = 0.06, V_SIDE = 0.5;
const _side = new THREE.Color();

// b: Builder; flat: [x, z, ...]; width: ancho; color: THREE.Color o texto; hfn: altura del terreno
export function addStairs(b, flat, width, color, hfn) {
  const c = color.isColor ? color : new THREE.Color(color);
  const sideC = _side.copy(c).multiplyScalar(0.82).clone();
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
  if (pts.length < 2) return;
  const hw = width / 2;
  // normal izquierda (con inglete) en cada vértice de la polilínea
  const nrm = pts.map((p, i) => {
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    let d1x = p[0] - prev[0], d1z = p[1] - prev[1], d2x = next[0] - p[0], d2z = next[1] - p[1];
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    if (i === 0) { d1x = d2x; d1z = d2z; }
    if (i === pts.length - 1) { d2x = d1x; d2z = d1z; }
    let tx = d1x + d2x, tz = d1z + d2z;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx, miter = Math.min(2.2, 1 / Math.max(0.3, nx * -d1z + nz * d1x));
    return [nx * hw * miter, nz * hw * miter];
  });
  // altura del piso en un punto del eje: lo más alto del terreno a lo ancho (la huella va horizontal)
  const ground = (x, z, nx, nz) => Math.max(hfn(x, z), hfn(x + nx, z + nz), hfn(x - nx, z - nz));
  const level = (h) => Math.ceil((h + LIFT) / RISE);

  // perfil: nodos {x, z, nx, nz, y} a lo largo del eje; en cada escalón, dos nodos en el mismo lugar
  const nodes = [];
  let tx = 1, tz = 0; // sentido del tramo actual
  const push = (x, z, nx, nz, y) => nodes.push({ x, z, nx, nz, y, tx, tz });
  let lv = null;
  for (let s = 0; s + 1 < pts.length; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-3) continue;
    const n = Math.max(1, Math.ceil(L / SAMPLE));
    tx = (bx - ax) / L; tz = (bz - az) / L;
    const na = nrm[s], nb = nrm[s + 1];
    const at = (f) => [ax + (bx - ax) * f, az + (bz - az) * f, na[0] + (nb[0] - na[0]) * f, na[1] + (nb[1] - na[1]) * f];
    let prevH = null, prevF = 0;
    for (let k = 0; k <= n; k++) {
      const f = k / n, [x, z, nx, nz] = at(f);
      const h = ground(x, z, nx, nz), l = level(h);
      if (lv === null) { lv = l; push(x, z, nx, nz, lv * RISE); prevH = h; prevF = f; continue; }
      if (prevH === null) { prevH = h; prevF = f; }
      if (l !== lv) {
        // cambio de nivel entre prevF y f: los escalones (uno o varios) donde el terreno cruza cada nivel
        const step = l > lv ? 1 : -1;
        while (lv !== l) {
          const target = (step > 0 ? lv : lv - 1) * RISE - LIFT; // altura del terreno donde se cambia de nivel
          let g = h === prevH ? 0.5 : (target - prevH) / (h - prevH);
          g = Math.max(0, Math.min(1, g));
          const ff = prevF + (f - prevF) * g, [qx, qz, qnx, qnz] = at(ff);
          push(qx, qz, qnx, qnz, lv * RISE);
          lv += step;
          push(qx, qz, qnx, qnz, lv * RISE);
        }
      }
      prevH = h; prevF = f;
      if (k === n) push(x, z, nx, nz, lv * RISE); // vértice de la polilínea (esquina o final)
    }
  }
  if (nodes.length < 2) return;

  const quad = (a, bq, cq, d, nx, ny, nz, col, v) => {
    // orden según la normal deseada (cara hacia afuera)
    const i0 = b.vert(a[0], a[1], a[2], nx, ny, nz, col, U, v), i1 = b.vert(bq[0], bq[1], bq[2], nx, ny, nz, col, U, v);
    const i2 = b.vert(cq[0], cq[1], cq[2], nx, ny, nz, col, U, v), i3 = b.vert(d[0], d[1], d[2], nx, ny, nz, col, U, v);
    const ux = bq[0] - a[0], uy = bq[1] - a[1], uz = bq[2] - a[2], wx = cq[0] - a[0], wy = cq[1] - a[1], wz = cq[2] - a[2];
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    if (cx * nx + cy * ny + cz * nz >= 0) b.idx.push(i0, i1, i2, i0, i2, i3);
    else b.idx.push(i0, i2, i1, i0, i3, i2);
  };
  for (let i = 0; i + 1 < nodes.length; i++) {
    const p = nodes[i], q = nodes[i + 1];
    const pl = [p.x + p.nx, p.y, p.z + p.nz], pr = [p.x - p.nx, p.y, p.z - p.nz];
    const ql = [q.x + q.nx, q.y, q.z + q.nz], qr = [q.x - q.nx, q.y, q.z - q.nz];
    const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz);
    if (len < 1e-4) {
      // contrahuella: mira hacia el lado bajo
      if (Math.abs(q.y - p.y) < 1e-4) continue;
      const fx = p.tx, fz = p.tz; // hacia adelante (sentido de la polilínea)
      const s = q.y > p.y ? -1 : 1; // sube: la cara mira hacia atrás
      quad(pl, pr, qr, ql, fx * s, 0, fz * s, c, V_RISER);
      continue;
    }
    if (Math.abs(q.y - p.y) > 1e-4) continue; // (no pasa: los cambios de nivel van en el mismo punto)
    quad(pl, ql, qr, pr, 0, 1, 0, c, V_TREAD);
    // costados: del borde de la huella hasta el terreno
    for (const sd of [1, -1]) {
      const ax = p.x + p.nx * sd, az = p.z + p.nz * sd, bx = q.x + q.nx * sd, bz = q.z + q.nz * sd;
      const ya = hfn(ax, az) - 0.05, yb = hfn(bx, bz) - 0.05;
      if (ya >= p.y && yb >= p.y) continue;
      let sx = -dz / len * sd, sz = dx / len * sd; // hacia afuera de ese lado
      quad([ax, p.y, az], [bx, q.y, bz], [bx, Math.min(yb, q.y), bz], [ax, Math.min(ya, p.y), az], sx, 0, sz, sideC, V_SIDE);
    }
  }
}
