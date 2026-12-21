// Rasterizador por software para las herramientas de los carros 3D (pipeline/car3d.mjs): sin navegador ni GPU.
// Sirve para dos cosas: saber qué triángulos se ven desde afuera (el interior y lo tapado se quitan) y dibujar
// vistas de control en PNG para revisar la conversión.
//
// T: Float32Array/Array con 9 números por triángulo (x,y,z de sus tres vértices), en metros, Y arriba.

// vista ortográfica: yaw alrededor de Y y pitch hacia abajo (grados); devuelve la base de la cámara
export function camera(yaw, pitch) {
  const a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180;
  // dirección hacia donde mira la cámara
  const d = [-Math.cos(b) * Math.cos(a), -Math.sin(b), -Math.cos(b) * Math.sin(a)];
  // derecha y arriba
  let r = [-d[2], 0, d[0]]; const lr = Math.hypot(r[0], r[2]) || 1; r = [r[0] / lr, 0, r[2] / lr];
  const u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]];
  return { d, r, u };
}

// pinta los triángulos en una grilla de size×size; devuelve el id del triángulo más cercano por píxel (-1 vacío),
// la profundidad y la función para pasar puntos a píxeles. skip(t) = true deja pasar la vista (no tapa).
export function rasterize(T, cam, size, box, skip) {
  const nt = T.length / 9;
  const { d, r, u } = cam;
  // proyectar la caja para encuadrar
  const cx = (box.min[0] + box.max[0]) / 2, cy = (box.min[1] + box.max[1]) / 2, cz = (box.min[2] + box.max[2]) / 2;
  const ext = Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]) / 2;
  const sc = (size / 2 - 2) / ext;
  const P = new Float32Array(nt * 9);
  for (let i = 0; i < nt * 3; i++) {
    const x = T[i * 3] - cx, y = T[i * 3 + 1] - cy, z = T[i * 3 + 2] - cz;
    P[i * 3] = size / 2 + (x * r[0] + y * r[1] + z * r[2]) * sc;
    P[i * 3 + 1] = size / 2 - (x * u[0] + y * u[1] + z * u[2]) * sc;
    P[i * 3 + 2] = x * d[0] + y * d[1] + z * d[2]; // más chico = más cerca
  }
  const zb = new Float32Array(size * size).fill(Infinity);
  const id = new Int32Array(size * size).fill(-1);
  for (let t = 0; t < nt; t++) {
    if (skip && skip(t)) continue;
    const o = t * 9;
    const x0 = P[o], y0 = P[o + 1], z0 = P[o + 2], x1 = P[o + 3], y1 = P[o + 4], z1 = P[o + 5], x2 = P[o + 6], y2 = P[o + 7], z2 = P[o + 8];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-9) continue;
    const minx = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxx = Math.min(size - 1, Math.ceil(Math.max(x0, x1, x2)));
    const miny = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxy = Math.min(size - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let py = miny; py <= maxy; py++) for (let px = minx; px <= maxx; px++) {
      const sx = px + 0.5, sy = py + 0.5;
      const w0 = ((x1 - sx) * (y2 - sy) - (x2 - sx) * (y1 - sy)) / area;
      const w1 = ((x2 - sx) * (y0 - sy) - (x0 - sx) * (y2 - sy)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w0 * z0 + w1 * z1 + w2 * z2, k = py * size + px;
      if (z < zb[k]) { zb[k] = z; id[k] = t; }
    }
  }
  return { zb, id, P, sc };
}

// normal de cara (sin normalizar el signo: sigue el orden de los vértices)
export function faceNormal(T, t) {
  const o = t * 9;
  const ax = T[o + 3] - T[o], ay = T[o + 4] - T[o + 1], az = T[o + 5] - T[o + 2];
  const bx = T[o + 6] - T[o], by = T[o + 7] - T[o + 1], bz = T[o + 8] - T[o + 2];
  const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

// las vistas desde las que se mira un carro en el juego: alrededor, un poco desde abajo hasta casi cenital
export const VIEWS = [];
for (const pitch of [0, 6, 18, 35, 60]) for (let yaw = 0; yaw < 360; yaw += pitch >= 60 ? 45 : 22.5) VIEWS.push([yaw + (pitch % 2 ? 11 : 0), pitch]);
VIEWS.push([0, 89]);

// qué triángulos se ven desde alguna vista; también cuenta desde qué lado se ve cada uno (para dar vuelta los
// que están al revés). opaque(t) = false: no tapa (por ejemplo vidrio que se deja ver a través; aquí no se usa).
export function visibility(T, box, size = 900, keep) {
  const nt = T.length / 9;
  const seen = new Uint8Array(nt), front = new Int32Array(nt), back = new Int32Array(nt);
  for (const [yaw, pitch] of VIEWS) {
    const cam = camera(yaw, pitch);
    const { zb, id, P } = rasterize(T, cam, size, box);
    const mark = (t) => {
      seen[t] = 1;
      const n = faceNormal(T, t);
      if (n[0] * cam.d[0] + n[1] * cam.d[1] + n[2] * cam.d[2] < 0) front[t]++; else back[t]++;
    };
    const got = new Uint8Array(nt);
    for (let k = 0; k < id.length; k++) { const t = id[k]; if (t >= 0 && !got[t]) { got[t] = 1; mark(t); } }
    // triángulos más chicos que un píxel: se ven si su centro está a la altura de lo que se pintó ahí
    const eps = 0.004 * Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]);
    for (let t = 0; t < nt; t++) {
      if (got[t]) continue;
      const o = t * 9;
      const px = Math.floor((P[o] + P[o + 3] + P[o + 6]) / 3), py = Math.floor((P[o + 1] + P[o + 4] + P[o + 7]) / 3);
      if (px < 0 || py < 0 || px >= size || py >= size) continue;
      const z = (P[o + 2] + P[o + 5] + P[o + 8]) / 3;
      if (z > zb[py * size + px] + eps) continue;
      // de espaldas y pegado a otra cara: es la capa de adentro de una lámina, no cuenta
      const n = faceNormal(T, t);
      if (n[0] * cam.d[0] + n[1] * cam.d[1] + n[2] * cam.d[2] >= 0) continue;
      got[t] = 1; mark(t);
    }
  }
  if (keep) for (let t = 0; t < nt; t++) if (keep(t)) seen[t] = 1;
  return { seen, front, back };
}

// dibujo de control: colores por triángulo (sRGB 0..1, 3 por triángulo), luz que viene de arriba a la izquierda
export function shade(T, colors, cam, size, box) {
  // como en el juego: las caras que dan la espalda a la cámara no se dibujan
  const { id } = rasterize(T, cam, size, box, (t) => { const n = faceNormal(T, t); return n[0] * cam.d[0] + n[1] * cam.d[1] + n[2] * cam.d[2] > 0; });
  const img = Buffer.alloc(size * size * 3, 235);
  const L = [0.4, 0.8, 0.45], ll = Math.hypot(...L);
  for (let k = 0; k < id.length; k++) {
    const t = id[k];
    if (t < 0) continue;
    const n = faceNormal(T, t);
    // de cara a la cámara
    const s = n[0] * cam.d[0] + n[1] * cam.d[1] + n[2] * cam.d[2] < 0 ? 1 : -1;
    const lit = 0.35 + 0.65 * Math.max(0, s * (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / ll);
    for (let a = 0; a < 3; a++) img[k * 3 + a] = Math.round(Math.min(1, colors[t * 3 + a] * lit) * 255);
  }
  return img;
}
