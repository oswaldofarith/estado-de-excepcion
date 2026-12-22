// El Malecón 2000: la reja azul que lo cierra por el lado de la avenida Simón Bolívar y el piso de adoquines.
// La reja es de platinas verticales azul marino con pasamanos redondos y la corona inclinada hacia la calle, sobre
// postes grises con su base roja, como en las fotos; corre desde la Plaza Olmedo hasta la altura del MAAC y solo se
// abre en las entradas: Plaza Olmedo, Olmedo 1 y Olmedo 2 (cerca del Palacio de Cristal), C.C. Malecón, Aguirre,
// 9 de Octubre, Tomás Martínez y Loja. Es sólida para el personaje y los carros (world.addSeg) y los peatones no la
// cruzan (world.walkCut: traffic.js y citylife.js). El piso, de la reja a la orilla, es de adoquines con el naranja de
// siempre y franjas crema y rojas formando cuadros grandes, como se ve desde el aire; los jardines quedan con césped.
// La línea de la reja, las entradas y el contorno del piso los calcula pipeline/malecon2000.mjs (malecon2000-data.js).
// Arte original y aproximado: la ubicación exacta de cada entrada y el dibujo del piso son una recreación.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { LINE, GATES, FLOOR, HOLES } from './malecon2000-data.js';

const NAVY = '#24305a', POST = '#8e9398', RED = '#c43c32';
const H = 2.45, CROWN = 0.6, LEAN = 0.42; // alto del paño, largo de la corona y cuánto se inclina hacia la calle

// ---------- la línea de la reja ----------
// pieces: [ax, az, bx, bz, s0, s1, ox, oz] — tramos con reja (fuera de las entradas); (ox, oz) apunta a la calle
export const PIECES = [];
{
  const inGate = (s) => GATES.find((g) => Math.abs(s - g.s) < g.w / 2);
  for (let i = 0; i < LINE.length - 1; i++) {
    const [ax, az, sa] = LINE[i], [bx, bz, sb] = LINE[i + 1];
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
    // cortes del tramo en los bordes de las entradas
    const cuts = [sa, sb];
    for (const g of GATES) for (const e of [g.s - g.w / 2, g.s + g.w / 2]) if (e > sa && e < sb) cuts.push(e);
    cuts.sort((a, b) => a - b);
    for (let k = 0; k < cuts.length - 1; k++) {
      const s0 = cuts[k], s1 = cuts[k + 1];
      if (s1 - s0 < 0.2 || inGate((s0 + s1) / 2)) continue;
      const t0 = ((s0 - sa) / (sb - sa)) * L, t1 = ((s1 - sa) / (sb - sa)) * L;
      // la calle queda a la izquierda del sentido norte de la avenida
      PIECES.push([ax + dx * t0, az + dz * t0, ax + dx * t1, az + dz * t1, s0, s1, dz, -dx]);
    }
  }
}
// un punto de la línea por su s
function at(s) {
  for (let i = 0; i < LINE.length - 1; i++) {
    const [ax, az, sa] = LINE[i], [bx, bz, sb] = LINE[i + 1];
    if (s <= sb || i === LINE.length - 2) { const t = Math.max(0, Math.min(1, (s - sa) / (sb - sa))); return [ax + (bx - ax) * t, az + (bz - az) * t, bx - ax, bz - az]; }
  }
}
// ¿el segmento (x0, z0)–(x1, z1) atraviesa la reja? (para que los peatones no la crucen)
function cross(ax, az, bx, bz, cx, cz, dx, dz) {
  const r = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (!r) return false;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / r, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / r;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
let BOX = null;
export function walkCut(x0, z0, x1, z1) {
  if (!BOX) { BOX = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of LINE) { BOX[0] = Math.min(BOX[0], x); BOX[1] = Math.min(BOX[1], z); BOX[2] = Math.max(BOX[2], x); BOX[3] = Math.max(BOX[3], z); } }
  if (Math.max(x0, x1) < BOX[0] || Math.min(x0, x1) > BOX[2] || Math.max(z0, z1) < BOX[1] || Math.min(z0, z1) > BOX[3]) return false;
  for (const p of PIECES) {
    if (Math.max(x0, x1) < Math.min(p[0], p[2]) || Math.min(x0, x1) > Math.max(p[0], p[2])) continue;
    if (Math.max(z0, z1) < Math.min(p[1], p[3]) || Math.min(z0, z1) > Math.max(p[1], p[3])) continue;
    if (cross(x0, z0, x1, z1, p[0], p[1], p[2], p[3])) return true;
  }
  return false;
}

// ---------- texturas ----------
const PER = 0.6; // metros que cubre la textura de la reja a lo ancho (cuatro platinas)
let fenceMat = null, floorMat = null;
function makeFenceMat() {
  if (fenceMat) return fenceMat;
  const W = 64, Hh = 256, c = document.createElement('canvas');
  c.width = W; c.height = Hh;
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, Hh);
  const TOT = H + CROWN, py = (m) => Hh - (m / TOT) * Hh; // metros desde abajo → píxel
  g.fillStyle = NAVY;
  // platinas verticales (5 cm de cada 15 cm)
  for (let k = 0; k < 4; k++) g.fillRect(k * 16 + 5, 0, 6, Hh);
  // pasamanos: abajo, al medio, arriba del paño y al final de la corona
  for (const [y0, y1] of [[0.12, 0.2], [1.15, 1.21], [H - 0.1, H], [TOT - 0.08, TOT]]) g.fillRect(0, py(y1), W, py(y0) - py(y1));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  fenceMat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true });
  return fenceMat;
}
const FT = 8; // metros que cubre la textura del piso: un cuadro de adoquines naranja con su borde
function makeFloorMat() {
  if (floorMat) return floorMat;
  const S = 512, px = S / FT, c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#7a4a2c'; // junta
  g.fillRect(0, 0, S, S);
  let k = 11;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  const orange = ['#c96a35', '#d2763c', '#bf5f2f', '#d98146', '#c46632', '#cf6f38', '#b95b2d'];
  const cream = ['#e8dcc3', '#e1d3b8', '#ede3cd'], red = ['#9e3b2a', '#a8432f', '#943626'], grey = ['#a9a39a', '#b3ada3'];
  // piezas de 20 x 10 cm en hileras trabadas
  const bw = 0.2 * px, bh = 0.1 * px;
  const band = (m) => { // de qué franja es un punto (metros dentro del cuadro)
    const e = Math.min(m[0], m[1], FT - m[0], FT - m[1]);
    if (e < 0.3) return cream;
    if (e < 0.5) return red;
    // una franja gris en cruz por el medio del cuadro, más angosta
    if (Math.abs(m[0] - FT / 2) < 0.15 || Math.abs(m[1] - FT / 2) < 0.15) return grey;
    return orange;
  };
  for (let row = 0; row < S / bh; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let col = -1; col < S / bw + 1; col++) {
      const x = col * bw + off, y = row * bh;
      const tones = band([(x + bw / 2) / px, (y + bh / 2) / px]);
      g.fillStyle = tones[Math.floor(rnd() * tones.length)];
      g.fillRect(x + 0.8, y + 0.8, bw - 1.6, bh - 1.6);
    }
  }
  // un poco de desgaste
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.05})`; g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 5, 1 + rnd() * 3); }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  floorMat = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return floorMat;
}

// ---------- el piso: barrido en franjas de 1 m de norte a sur ----------
// devuelve trapecios [za, zb, xa0, xa1, xb0, xb1] (bordes izquierdo y derecho arriba y abajo de la franja)
// grass = true: al revés, solo lo que cae dentro de un jardín (ahí va césped propio, porque no todos los jardines de OSM
// salen dibujados: el de Jardines del Malecón, por ejemplo, quedaba con tierra pelada)
let RINGS = null, lawnMat = null;
const inPoly = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};
const PATHS = new Set(['pedestrian', 'footway', 'path', 'track', 'corridor', 'cycleway']);
export function floorRows(z0, z1, step = 1, grass = false) {
  RINGS ||= [FLOOR, ...HOLES.map((h) => h.p)];
  const out = [];
  for (let za = z0; za < z1 - 1e-6; za += step) {
    const zb = Math.min(z1, za + step), zc = (za + zb) / 2, xs = [];
    RINGS.forEach((p, ri) => {
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
        if ((zi > zc) === (zj > zc)) continue;
        const m = (xj - xi) / (zj - zi), x = xi + m * (zc - zi);
        // en la franja, el borde sigue su recta; si es casi horizontal, se queda vertical
        const flat = Math.abs(zj - zi) < step;
        xs.push({ x, ri, a: flat ? x : x + m * (za - zc), b: flat ? x : x + m * (zb - zc) });
      }
    });
    xs.sort((a, b) => a.x - b.x);
    const st = new Array(RINGS.length).fill(false);
    let open = null;
    for (const c of xs) {
      st[c.ri] = !st[c.ri];
      const hole = st.some((v, i) => i > 0 && v), ins = st[0] && (grass ? hole : !hole);
      if (ins && !open) open = c;
      else if (!ins && open) { if (c.x - open.x > 0.05) out.push([za, zb, open.a, c.a, open.b, c.b]); open = null; }
    }
  }
  return out;
}

export class Malecon2000 {
  constructor(north) {
    this.north = north;
    const w = north.world, lm = north.lm;
    for (const p of PIECES) w.addSeg(w.waterSegs, p[0], p[1], p[2], p[3]);
    w.walkCut = walkCut;
    // los caminos de OSM que cruzan los jardines también son de adoquín (si no, quedan como tierra clara)
    let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
    for (let i = 0; i < FLOOR.length; i += 2) { bx0 = Math.min(bx0, FLOOR[i]); bx1 = Math.max(bx1, FLOOR[i]); bz0 = Math.min(bz0, FLOOR[i + 1]); bz1 = Math.max(bz1, FLOOR[i + 1]); }
    w.chunkHooks.push((d, group, box) => {
      if (box.x1 < bx0 || box.x0 > bx1 || box.z1 < bz0 || box.z0 > bz1) return;
      const m = this.paths(d);
      if (m) group.add(m);
    });
    // la reja por tramos de unos 160 m (se arma al acercarse)
    const SEC = 160, total = LINE[LINE.length - 1][2];
    for (let s0 = 0; s0 < total; s0 += SEC) {
      const s1 = Math.min(total, s0 + SEC), [cx, cz] = at((s0 + s1) / 2);
      north.site('malecon-reja-' + s0, cx, cz, SEC / 2 + 20, () => this.fence(s0, s1));
    }
    // el piso por franjas de 90 m de norte a sur
    let z0 = Infinity, z1 = -Infinity;
    for (let i = 1; i < FLOOR.length; i += 2) { z0 = Math.min(z0, FLOOR[i]); z1 = Math.max(z1, FLOOR[i]); }
    z0 = Math.floor(z0); z1 = Math.ceil(z1);
    for (let za = z0; za < z1; za += 90) {
      const zb = Math.min(z1, za + 90), rows = floorRows(za, zb, 1), lawn = floorRows(za, zb, 1, true);
      if (!rows.length && !lawn.length) continue;
      let x0 = Infinity, x1 = -Infinity;
      for (const r of [...rows, ...lawn]) { x0 = Math.min(x0, r[2], r[4]); x1 = Math.max(x1, r[3], r[5]); }
      const cx = (x0 + x1) / 2, cz = (za + zb) / 2, rr = Math.hypot(x1 - x0, zb - za) / 2;
      north.site('malecon-piso-' + za, cx, cz, rr, () => this.floor(rows, lawn));
    }
    lm.info.push({
      key: 'malecon2000', name: 'Malecón 2000',
      desc: 'El paseo a orillas del Guayas, de la Plaza Olmedo al MAAC: cerrado hacia la avenida con su reja azul de corona inclinada y con entradas en Plaza Olmedo, Olmedo 1, Olmedo 2, el C.C. Malecón, Aguirre, la 9 de Octubre, Tomás Martínez y Loja. El piso es de adoquines, casi todos naranja, con franjas crema y rojas. (La reja y las entradas siguen fotos y mapas; su ubicación exacta y el dibujo del piso son aproximados.)',
      r: 60, x: 470, z: 60, short: 'Malecón 2000',
    });
    // ?en= en cada entrada: en la vereda de la avenida, frente a la abertura
    for (const g of GATES) {
      const [x, z, dx, dz] = at(g.s), l = Math.hypot(dx, dz);
      const ox = dz / l, oz = -dx / l; // hacia la calle
      const k = 'malecon' + g.key, P = [x + ox * 1.5 - 25, z + oz * 1.5 - 25];
      for (const kk of [k, 'entrada' + g.key]) if (!lm.pos[kk]) lm.pos[kk] = P;
      if (g.key === '9deoctubre') { for (const kk of ['malecon2000', 'reja', 'rejamalecon']) if (!lm.pos[kk]) lm.pos[kk] = P; }
    }
  }

  fence(s0, s1) {
    const g = new THREE.Group(), b = new Builder(), bp = new Builder();
    const white = new THREE.Color('#ffffff');
    const lowSpec = this.north.lowSpec;
    for (const p of PIECES) {
      const a = Math.max(s0, p[4]), c = Math.min(s1, p[5]);
      if (c - a < 0.1) continue;
      const L = Math.hypot(p[2] - p[0], p[3] - p[1]), f0 = (a - p[4]) / (p[5] - p[4]), f1 = (c - p[4]) / (p[5] - p[4]);
      const x0 = p[0] + (p[2] - p[0]) * f0, z0 = p[1] + (p[3] - p[1]) * f0, x1 = p[0] + (p[2] - p[0]) * f1, z1 = p[1] + (p[3] - p[1]) * f1;
      const ox = p[6], oz = p[7];
      // paño y corona en tramos de unos 3 m (siguen el terreno)
      const n = Math.max(1, Math.round((c - a) / 2.6));
      const yy = (x, z) => heightAt(x, z);
      const TOT = H + CROWN, vTop = H / TOT;
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const xa = x0 + (x1 - x0) * t0, za = z0 + (z1 - z0) * t0, xb = x0 + (x1 - x0) * t1, zb = z0 + (z1 - z0) * t1;
        const ua = (a + (c - a) * t0) / PER, ub = (a + (c - a) * t1) / PER;
        const ya = yy(xa, za), yb = yy(xb, zb);
        const base = b.count;
        b.vert(xa, ya + 0.05, za, ox, 0, oz, white, ua, 0.02);
        b.vert(xb, yb + 0.05, zb, ox, 0, oz, white, ub, 0.02);
        b.vert(xb, yb + H, zb, ox, 0, oz, white, ub, vTop);
        b.vert(xa, ya + H, za, ox, 0, oz, white, ua, vTop);
        b.vert(xb + ox * LEAN, yb + H + CROWN * 0.84, zb + oz * LEAN, ox, 0.5, oz, white, ub, 1);
        b.vert(xa + ox * LEAN, ya + H + CROWN * 0.84, za + oz * LEAN, ox, 0.5, oz, white, ua, 1);
        b.quad(base, base + 1, base + 2, base + 3);
        b.quad(base + 3, base + 2, base + 4, base + 5);
      }
      // postes grises con base roja, cada ~2.6 m, y uno al final de cada tramo
      const ry = Math.atan2(-(z1 - z0), x1 - x0);
      for (let k = 0; k <= n; k++) {
        if (lowSpec && k % 2 && k !== n) continue;
        const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = yy(x, z);
        const end = (k === 0 && Math.abs(a - p[4]) < 0.01) || (k === n && Math.abs(c - p[5]) < 0.01);
        const s = a + (c - a) * t, gate = GATES.some((q) => Math.abs(Math.abs(s - q.s) - q.w / 2) < 0.3);
        if (gate) {
          // pilar de la entrada: más grueso y alto, con remate
          bp.addGeometry(PRIM.box, M(x, y + 0.35, z, 0.75, 0.7, 0.75, ry), RED);
          bp.addGeometry(PRIM.box, M(x, y + 1.95, z, 0.5, 2.5, 0.5, ry), POST);
          bp.addGeometry(PRIM.box, M(x, y + 3.3, z, 0.62, 0.2, 0.62, ry), '#d8d9d6');
          bp.addGeometry(PRIM.sphere ? PRIM.sphere : PRIM.cyl8, M(x, y + 3.55, z, 0.32, 0.32, 0.32), '#e9e7e0');
          continue;
        }
        if (end && k !== 0 && k !== n) continue;
        bp.addGeometry(PRIM.cyl8, M(x, y + 0.22, z, 0.42, 0.44, 0.42), RED);
        bp.addGeometry(PRIM.box, M(x, y + H / 2 + 0.2, z, 0.12, H + 0.1, 0.12, ry), POST);
        // la punta del poste, inclinada con la corona
        bp.addGeometry(PRIM.box, M(x + ox * LEAN / 2, y + H + CROWN * 0.42, z + oz * LEAN / 2, 0.08, Math.hypot(LEAN, CROWN * 0.84) + 0.05, 0.08, ry, -Math.atan2(LEAN, CROWN * 0.84)), NAVY);
      }
    }
    if (b.count) { const m = this.north.mesh(b, makeFenceMat(), false); m.receiveShadow = !lowSpec; g.add(m); }
    if (bp.count) g.add(this.north.mesh(bp));
    return g;
  }

  paths(d) {
    const b = new Builder(), white = new THREE.Color('#ffffff'), Y = 0.085;
    const v = (x, z) => b.vert(x, heightAt(x, z) + Y, z, 0, 1, 0, white, x / FT, z / FT);
    for (const r of d.roads) {
      if (!PATHS.has(r.t) || r.u || r.e) continue;
      const p = r.p, hw = Math.max(1, (r.w || 2) / 2);
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
        const L = Math.hypot(bx - ax, bz - az);
        if (L < 0.05) continue;
        // se alarga medio ancho en cada punta para tapar las uniones; en pedazos de ~10 m y solo los que caen en un jardín
        const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz * hw, nz = ux * hw;
        const sx = ax - ux * hw, sz = az - uz * hw, ex = bx + ux * hw, ez = bz + uz * hw;
        const n = Math.max(1, Math.ceil((L + 2 * hw) / 10));
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n;
          const x0 = sx + (ex - sx) * t0, z0 = sz + (ez - sz) * t0, x1 = sx + (ex - sx) * t1, z1 = sz + (ez - sz) * t1;
          const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
          if (!inPoly(FLOOR, mx, mz) || !HOLES.some((h) => inPoly(h.p, mx, mz))) continue;
          const base = b.count;
          v(x0 + nx, z0 + nz); v(x1 + nx, z1 + nz); v(x1 - nx, z1 - nz); v(x0 - nx, z0 - nz);
          b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
    if (!b.count) return null;
    const m = this.north.mesh(b, makeFloorMat(), false);
    m.receiveShadow = !this.north.lowSpec;
    return m;
  }

  floor(rows, lawn = []) {
    // las franjas largas se cortan en pedazos de ~10 m para que sigan el terreno
    const strip = (b, rows, Y, col, uv) => {
      const v = (x, z) => b.vert(x, heightAt(x, z) + Y, z, 0, 1, 0, col(x, z), uv ? x / FT : 0, uv ? z / FT : 0);
      for (const [za, zb, a0, a1, b0, b1] of rows) {
        const n = Math.max(1, Math.ceil(Math.max(a1 - a0, b1 - b0) / 10));
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n, base = b.count;
          v(a0 + (a1 - a0) * t0, za); v(a0 + (a1 - a0) * t1, za); v(b0 + (b1 - b0) * t1, zb); v(b0 + (b1 - b0) * t0, zb);
          b.idx.push(base, base + 3, base + 2, base, base + 2, base + 1);
        }
      }
      return b;
    };
    const g = new THREE.Group(), shadow = !this.north.lowSpec;
    if (rows.length) {
      const white = new THREE.Color('#ffffff');
      const m = this.north.mesh(strip(new Builder(), rows, 0.09, () => white, true), makeFloorMat(), false);
      m.receiveShadow = shadow;
      g.add(m);
    }
    // el césped de los jardines: debajo de las veredas de OSM (a 0,08), que lo cruzan
    if (lawn.length) {
      const base = new THREE.Color('#86b56d'), c = new THREE.Color();
      const col = (x, z) => c.copy(base).multiplyScalar(0.9 + 0.1 * Math.sin(x * 0.37 + Math.cos(z * 0.29) * 2));
      // con su propio corrimiento de profundidad: a ras del suelo no le gana el suelo de la ciudad (a 0)
      lawnMat ||= new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      const m = this.north.mesh(strip(new Builder(), lawn, 0.066, col, false), lawnMat, false);
      m.receiveShadow = shadow;
      g.add(m);
    }
    return g;
  }
}
