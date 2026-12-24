// Vistas de control de un carro detallado (public/carros3d/<id>.json) sin navegador: lo lee igual que el juego
// (src/car3d.js), lo dibuja por software con sombreado suave, el brillo de la pintura parecido al de carpaint.js,
// las cuatro ruedas, las luces y las puertas (cerradas o abiertas) y guarda una hoja PNG con varias vistas.
//
//   TOOLS=/tmp/tools/node_modules node pipeline/ceibo-vista.mjs <carro.json> <salida.png> [opciones]
//   PAINT=#c5cacf  color de la pintura · DOOR=0..1 puertas abiertas · NIGHT=1 de noche (luces encendidas)
//   VIEWS=f34,r34,side,front,rear,top,game,door  · W=640 H=400 tamaño de cada vista · COLS=3
//   OPEN=todo (o rr,rl,hood,gate): las demás piezas que se abren, si el carro las tiene (panels), también con DOOR
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TOOLS = process.env.TOOLS || path.resolve('node_modules');
const imp = (p) => import(pathToFileURL(path.join(TOOLS, p)).href);
const { MeshoptDecoder } = await imp('meshoptimizer/index.js');
const sharp = (await imp('sharp/dist/index.mjs')).default;
await MeshoptDecoder.ready;

const GLOSS = [0.35, 1, 1, 0.7, 0.15, 0.03, 0.55, 0.2, 0.5, 0.5];
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const l2s = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const hex = (h) => [1, 3, 5].map((i) => s2l(parseInt(h.slice(i, i + 2), 16) / 255));

function decodePart(p) {
  const n = p.nv, b64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
  const q = new Uint16Array(n * 4), nr = new Int8Array(n * 4), col = new Uint8Array(n * 4), idx = new Uint16Array(p.ni);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), n, 8, b64(p.pos));
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(nr.buffer), n, 4, b64(p.nrm));
  MeshoptDecoder.decodeVertexBuffer(col, n, 4, b64(p.col));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.ni, 2, b64(p.idx));
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    pos[i * 3 + a] = p.min[a] + (q[i * 4 + a] / 65535) * (p.max[a] - p.min[a]);
    nrm[i * 3 + a] = nr[i * 4 + a] / 127;
  }
  return { n, pos, nrm, col, idx };
}

// ---------- escena: lista de triángulos con posición, normal, color lineal, brillo y luz propia ----------
function scene(j, { paint, door, night }) {
  const tris = []; // {p:[9], n:[9], c:[9], g:[3], e: emisivo, two: se ve por los dos lados}
  const pc = hex(paint);
  const add = (part, xf, opt = {}) => {
    const { pos, nrm, col, idx } = part;
    for (let t = 0; t < idx.length; t += 3) {
      const p = [], n = [], c = [], g = [];
      const order = opt.flip ? [0, 2, 1] : [0, 1, 2];
      for (const k of order) {
        const i = idx[t + k];
        const P = xf([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], false), N = xf([nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]], true);
        p.push(...P); n.push(...N);
        const code = col[i * 4 + 3];
        if (opt.lamp) { c.push(...opt.lamp); g.push(0.5); }
        else if (code === 1) { c.push(...pc); g.push(1); }
        else { c.push(s2l(col[i * 4] / 255), s2l(col[i * 4 + 1] / 255), s2l(col[i * 4 + 2] / 255)); g.push(GLOSS[code] ?? 0.35); }
      }
      tris.push({ p, n, c, g, e: opt.e || 0, two: !!opt.two });
    }
  };
  const id = (v) => v;
  const P = {};
  for (const [k, p] of Object.entries(j.parts)) P[k] = decodePart(p);
  if (P.body) add(P.body, id);
  if (P.head) add(P.head, id, { lamp: hex('#fffbe0'), e: night ? 2.2 : 0.25 });
  if (P.tail) add(P.tail, id, { lamp: hex('#a32020'), e: night ? 1.6 : 0.1 });
  if (P.wheel && j.wheel) j.wheel.pos.forEach((w, q) => {
    const m = q === 1 || q === 3 ? -1 : 1;
    add(P.wheel, (v, dir) => (dir ? [v[0], v[1], v[2] * m] : [v[0] + w[0], v[1] + w[1], v[2] * m + w[2]]), { flip: m < 0 });
  });
  for (const h of j.doors || []) {
    const part = P[h.side > 0 ? 'doorR' : 'doorL'];
    if (!part) continue;
    const a = h.side * 1.15 * door, ca = Math.cos(a), sa = Math.sin(a);
    add(part, (v, dir) => {
      const x = dir ? v[0] : v[0] - h.hinge[0], z = dir ? v[2] : v[2] - h.hinge[2];
      const X = x * ca + z * sa, Z = -x * sa + z * ca;
      return dir ? [X, v[1], Z] : [X + h.hinge[0], v[1], Z + h.hinge[2]];
    }, { two: true });
  }
  // las demás piezas que se abren (puertas de atrás, capó, compuerta): OPEN=todo o una lista (rr,rl,hood,gate)
  const want = (process.env.OPEN || '').split(',');
  for (const h of j.panels || []) {
    const part = P[h.part];
    if (!part) continue;
    const a = want.includes('todo') || want.includes(h.id) ? h.open * door : 0, ca = Math.cos(a), sa = Math.sin(a);
    add(part, (v, dir) => {
      const d = dir ? v : [v[0] - h.hinge[0], v[1] - h.hinge[1], v[2] - h.hinge[2]];
      const r = h.axis === 'z' ? [d[0] * ca - d[1] * sa, d[0] * sa + d[1] * ca, d[2]] : [d[0] * ca + d[2] * sa, d[1], -d[0] * sa + d[2] * ca];
      return dir ? r : [r[0] + h.hinge[0], r[1] + h.hinge[1], r[2] + h.hinge[2]];
    }, { two: true });
  }
  return tris;
}

// ---------- cámara en perspectiva ----------
function lookAt(eye, target, fov, W, H) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const nrm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const f = nrm(sub(target, eye)), r = nrm(cross(f, [0, 1, 0])), u = cross(r, f);
  const k = (H / 2) / Math.tan((fov * Math.PI) / 360);
  return {
    eye, f, r, u,
    proj(p) {
      const d = sub(p, eye), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
      return [W / 2 + ((d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / z) * k, H / 2 - ((d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / z) * k, z];
    },
  };
}

const SUN = (() => { const v = [0.45, 0.8, 0.35], l = Math.hypot(...v); return v.map((x) => x / l); })();
function render(tris, cam, W, H, night) {
  const zb = new Float32Array(W * H).fill(Infinity), img = new Float32Array(W * H * 3);
  // fondo: cielo arriba y piso abajo, con la sombra del carro
  const sky = night ? [0.012, 0.016, 0.035] : [0.36, 0.56, 0.78], gnd = night ? [0.02, 0.02, 0.024] : [0.19, 0.19, 0.2];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // rayo al piso
    const k = (H / 2) / Math.tan((cam.fov * Math.PI) / 360);
    const dx = (x + 0.5 - W / 2) / k, dy = -(y + 0.5 - H / 2) / k;
    const d = [cam.f[0] + cam.r[0] * dx + cam.u[0] * dy, cam.f[1] + cam.r[1] * dx + cam.u[1] * dy, cam.f[2] + cam.r[2] * dx + cam.u[2] * dy];
    let c = sky;
    if (d[1] < -1e-4) {
      const t = -cam.eye[1] / d[1], gx = cam.eye[0] + d[0] * t, gz = cam.eye[2] + d[2] * t;
      const sh = Math.exp(-(Math.pow(gx / 2.35, 4) + Math.pow(gz / 1.0, 4)));
      const fade = Math.min(1, t / 60);
      c = gnd.map((v, a) => (v * (1 - 0.6 * sh)) * (1 - fade) + sky[a] * 0.6 * fade);
    }
    img.set(c, (y * W + x) * 3);
  }
  const amb = night ? 0.16 : 0.5, sunI = night ? 0.12 : 0.95;
  const zen = night ? hex('#2b3350') : hex('#5a9bd4'), hor = night ? hex('#3a3a4a') : hex('#a3cbe6'), gr = night ? [0.01, 0.01, 0.012] : hex('#3a3c40');
  for (const T of tris) {
    const a = cam.proj(T.p.slice(0, 3)), b = cam.proj(T.p.slice(3, 6)), c = cam.proj(T.p.slice(6, 9));
    if (a[2] < 0.2 || b[2] < 0.2 || c[2] < 0.2) continue;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue;
    const back = area > 0; // en pantalla (y hacia abajo) las caras de frente quedan con área negativa
    if (back && !T.two) continue;
    const minx = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), maxx = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const miny = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), maxy = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let py = miny; py <= maxy; py++) for (let px = minx; px <= maxx; px++) {
      const sx = px + 0.5, sy = py + 0.5;
      let w0 = ((b[0] - sx) * (c[1] - sy) - (c[0] - sx) * (b[1] - sy)) / area;
      let w1 = ((c[0] - sx) * (a[1] - sy) - (a[0] - sx) * (c[1] - sy)) / area;
      let w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      // corrección de perspectiva
      const iz = w0 / a[2] + w1 / b[2] + w2 / c[2], z = 1 / iz, k = py * W + px;
      if (z >= zb[k]) continue;
      zb[k] = z;
      w0 = (w0 / a[2]) * z; w1 = (w1 / b[2]) * z; w2 = (w2 / c[2]) * z;
      const mix = (arr, o, s) => arr[o] * w0 + arr[o + s] * w1 + arr[o + 2 * s] * w2;
      let nx = mix(T.n, 0, 3), ny = mix(T.n, 1, 3), nz = mix(T.n, 2, 3);
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      let col = [mix(T.c, 0, 3), mix(T.c, 1, 3), mix(T.c, 2, 3)], g = T.g[0] * w0 + T.g[1] * w1 + T.g[2] * w2;
      if (back) { nx = -nx; ny = -ny; nz = -nz; col = [0.035, 0.036, 0.04]; g = 0.15; }
      const wx = mix(T.p, 0, 3), wy = mix(T.p, 1, 3), wz = mix(T.p, 2, 3);
      let vx = cam.eye[0] - wx, vy = cam.eye[1] - wy, vz = cam.eye[2] - wz;
      const vl = Math.hypot(vx, vy, vz); vx /= vl; vy /= vl; vz /= vl;
      const ndl = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
      const hemi = 0.65 + 0.35 * ny;
      const nv = Math.max(0, nx * vx + ny * vy + nz * vz);
      const ry = 2 * nv * ny - vy;
      let env;
      if (ry >= 0) { const t = Math.min(1, ry / 0.75), s = t * t * (3 - 2 * t); env = hor.map((h, i) => h + (zen[i] - h) * s); }
      else { const t = Math.min(1, -ry / 0.3), s = t * t * (3 - 2 * t); env = hor.map((h, i) => h * 0.6 + (gr[i] - h * 0.6) * s); }
      const lum = env[0] * 0.3 + env[1] * 0.59 + env[2] * 0.11;
      env = env.map((e) => e + (lum - e) * 0.35);
      const edge = 1 - nv, fr = 0.055 + 0.6 * edge * edge * edge;
      const dark = 1 - Math.min(1, (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) * 2.2);
      // brillo del sol
      const hx = SUN[0] + vx, hy = SUN[1] + vy, hz = SUN[2] + vz, hl = Math.hypot(hx, hy, hz) || 1;
      const spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), 24) * g * 0.05 * sunI * 3;
      for (let i = 0; i < 3; i++) {
        img[k * 3 + i] = col[i] * (amb * hemi + sunI * ndl) + spec + g * env[i] * fr * (night ? 1.5 : 1) * (0.4 + 0.6 * dark) + col[i] * T.e;
      }
    }
  }
  return img;
}

const VIEWS = {
  f34: { eye: [5.2, 1.7, 3.6], at: [0, 0.75, 0], fov: 32 },
  r34: { eye: [-5.2, 1.8, 3.6], at: [0, 0.75, 0], fov: 32 },
  f34l: { eye: [5.0, 1.5, -3.8], at: [0, 0.75, 0], fov: 32 },
  r34l: { eye: [-5.0, 1.6, -3.8], at: [0, 0.75, 0], fov: 32 },
  side: { eye: [0, 1.0, 9], at: [0, 0.8, 0], fov: 24 },
  front: { eye: [8, 1.0, 0], at: [0, 0.8, 0], fov: 18 },
  rear: { eye: [-8, 1.0, 0], at: [0, 0.8, 0], fov: 18 },
  top: { eye: [0.01, 9, 0], at: [0, 0, 0], fov: 30, up: 1 },
  game: { eye: [-7.5, 3.4, 0], at: [1.5, 0.6, 0], fov: 38 },
  walk: { eye: [-3.6, 2.6, 4.2], at: [0, 0.8, 0], fov: 40 },
  door: { eye: [2.6, 1.6, 4.2], at: [0.2, 0.8, 0.4], fov: 32 },
  doorl: { eye: [1.5, 1.7, -4.6], at: [0.1, 0.8, -0.4], fov: 32 },
  peek: { eye: [-1.0, 1.5, -3.4], at: [0, 0.9, 0], fov: 50 },
  peekr: { eye: [-1.0, 1.5, 3.4], at: [0, 0.9, 0], fov: 50 },
  nose: { eye: [3.6, 1.0, 1.5], at: [1.8, 0.65, 0.2], fov: 30 },
  tailc: { eye: [-3.6, 1.1, 1.5], at: [-1.8, 0.8, 0.2], fov: 30 },
  wheel: { eye: [2.2, 0.6, 2.6], at: [1.37, 0.4, 0.8], fov: 30 },
  low: { eye: [4.5, 0.5, 2.2], at: [0, 0.6, 0], fov: 32 },
  pilar: { eye: [-0.6, 1.4, 5], at: [-0.6, 1.3, 0], fov: 26 },
  cola: { eye: [-6.5, 1.5, 2.2], at: [-2.2, 1.0, 0.3], fov: 24 },
  f34b: { eye: [6.2, 2.0, 4.3], at: [0, 0.9, 0], fov: 32 },
  r34b: { eye: [-6.2, 2.1, 4.3], at: [0, 0.9, 0], fov: 32 },
  sideb: { eye: [0, 1.1, 10.5], at: [0, 0.95, 0], fov: 24 },
  frontb: { eye: [9, 1.1, 0], at: [0, 0.95, 0], fov: 18 },
  rearb: { eye: [-9, 1.1, 0], at: [0, 0.95, 0], fov: 18 },
  topb: { eye: [0.01, 11, 0], at: [0, 0, 0], fov: 30 },
  motor: { eye: [4.6, 2.6, 1.6], at: [1.7, 1.0, 0], fov: 34 },
  baul: { eye: [-5.4, 2.0, 1.4], at: [-2.0, 1.0, 0], fov: 34 },
  filas: { eye: [-0.6, 1.9, 4.4], at: [-0.6, 0.9, 0], fov: 40 },
};

const [, , src, out] = process.argv;
if (!src || !out) { console.error('uso: ceibo-vista.mjs <carro.json> <salida.png>'); process.exit(1); }
const j = JSON.parse(fs.readFileSync(src, 'utf8'));
const paint = process.env.PAINT || '#c5cacf', door = +(process.env.DOOR || 0), night = !!+(process.env.NIGHT || 0);
const names = (process.env.VIEWS || 'f34,side,r34,front,game,rear').split(',');
const W = +(process.env.W || 640), H = +(process.env.H || 400), cols = +(process.env.COLS || 3), SS = 2;
const tris = scene(j, { paint, door, night });
const rows = Math.ceil(names.length / cols);
const sheet = Buffer.alloc(W * cols * H * rows * 3);
names.forEach((nm, vi) => {
  const v = VIEWS[nm];
  const cam = lookAt(v.eye, v.at, v.fov, W * SS, H * SS);
  cam.fov = v.fov;
  const img = render(tris, cam, W * SS, H * SS, night);
  const ox = (vi % cols) * W, oy = Math.floor(vi / cols) * H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let a = 0; a < 3; a++) {
    let s = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) s += Math.min(1, img[((y * SS + dy) * W * SS + x * SS + dx) * 3 + a]);
    sheet[((oy + y) * W * cols + ox + x) * 3 + a] = Math.round(255 * l2s(s / (SS * SS)));
  }
});
await sharp(sheet, { raw: { width: W * cols, height: H * rows, channels: 3 } }).png().toFile(out);
console.log(out, tris.length, 'triángulos');
