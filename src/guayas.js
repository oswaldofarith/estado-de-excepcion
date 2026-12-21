// El Yacht Club Naval del Malecón Simón Bolívar, frente al Palacio Municipal, y el buque escuela BAE Guayas atracado
// en su muelle: bricbarca de tres palos, casco blanco con una franja negra, obra viva roja, palos y vergas color madera,
// velas aferradas, el cóndor dorado del mascarón, la tabla dorada con «GUAYAS» en la popa y la bandera del Ecuador.
// De noche, el empavesado de luces va de la botavara del bauprés a la popa por los palos.
// Arte original y simplificado a partir de fotos; las medidas son aproximadas (unos 78 m de punta a punta con el bauprés).
import * as THREE from 'three';
import { Builder, PRIM, M, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { makeLechuguinSmallGeo } from './water.js';
import { heightAt } from './terrain.js';
import { floodlight } from './noche.js';

const WHITE = '#f3f2ec', BLACK = '#1c1c1e', RED = '#7a2d24', WOOD = '#ad8656', SPAR = '#cfae78', VARNISH = '#7a5a3a';
const SAIL = '#eee8d8', GOLD = '#d1a748', DARK = '#23272b', HOUSE = '#6d4a2f';

// el muelle del club en los datos (borde exterior, de sur a norte) y el barco atracado por fuera, con el bauprés al norte
const DOCK = [[417.1, 401.7], [425.3, 360.4]];
const L = 62, B = 10.2, D = 4.2; // eslora del casco, manga, calado
export function shipFrame() {
  const [[ax, az], [bx, bz]] = DOCK;
  const l = Math.hypot(bx - ax, bz - az), hx = (bx - ax) / l, hz = (bz - az) / l;
  const nx = -hz, nz = hx; // hacia el río (este)
  const off = B / 2 + 1.0;
  const cx = (ax + bx) / 2 + nx * off, cz = (az + bz) / 2 + nz * off;
  // x local hacia la proa, z local hacia estribor (el río); babor da al muelle
  const P = (x, z) => [cx + hx * x + nx * z, cz + hz * x + nz * z];
  return { cx, cz, ry: Math.atan2(-hz, hx), P, dockZ: -off, dockHalf: l / 2 };
}

// ---------- casco ----------
const yRail = (x) => { const t = x / (L / 2); return 3.4 + 1.0 * t * t + 0.6 * Math.max(0, t) ** 2; };
const yDeck = (x) => yRail(x) - 1.1;
const halfBeam = (x) => {
  const t = x / (L / 2);
  return t > 0 ? (B / 2) * Math.max(0, 1 - t ** 2.2) ** 0.6 : (B / 2) * (1 - 0.45 * (-t) ** 2.5);
};
const draft = (x) => {
  const t = x / (L / 2);
  if (t > 0.55) return D * (1 - 0.85 * ((t - 0.55) / 0.45) ** 1.6);
  if (t < -0.6) return D * (1 - 0.9 * ((-t - 0.6) / 0.4) ** 1.4);
  return D;
};
// proa clíper (la roda se inclina hacia adelante arriba) y popa de bovedilla (sobresale atrás, recta arriba)
const rake = (x, y) => {
  const t = x / (L / 2), dr = draft(x), f = Math.max(0, Math.min(1, (y + dr) / (yRail(x) + dr)));
  if (t > 0.75) return ((t - 0.75) / 0.25) ** 1.5 * 4.0 * f;
  if (t < -0.8) return -(((-t - 0.8) / 0.2) ** 1.5) * 2.5 * Math.min(1, f / 0.6);
  return 0;
};

function hullGeo() {
  const N = 34;
  const rows = (x) => {
    const yr = yRail(x), dr = draft(x);
    const R = [
      [yr, 1, WHITE], [yr - 1.15, 1, WHITE], [yr - 1.16, 1, BLACK], [yr - 1.42, 1, BLACK], [yr - 1.43, 1, WHITE],
      [0.7, 0.995, WHITE], [0.69, 0.995, BLACK], [-0.3, 0.985, BLACK], [-0.31, 0.985, RED],
      [-1.6, 0.93, RED], [-2.8, 0.74, RED], [-3.6, 0.44, RED], [-dr, 0.08, RED],
    ];
    return R.map(([y, f, c]) => [Math.max(y, -dr), f, c]);
  };
  const pos = [], col = [], idx = [], c = new THREE.Color();
  let nr = 0;
  const rings = [];
  for (let i = 0; i <= N; i++) {
    const x = -L / 2 + (i / N) * L, hb = halfBeam(x), R = rows(x), ring = [];
    nr = R.length * 2;
    for (const sd of [1, -1]) {
      const list = sd > 0 ? R : [...R].reverse();
      for (const [y, f, cc] of list) {
        ring.push(pos.length / 3);
        pos.push(x + rake(x, y), y, sd * hb * f);
        c.set(cc); col.push(c.r, c.g, c.b);
      }
    }
    rings.push(ring);
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < nr - 1; k++) {
    const a = rings[i][k], b = rings[i][k + 1], cc = rings[i + 1][k + 1], d = rings[i + 1][k];
    idx.push(a, b, cc, a, cc, d);
  }
  // espejo de popa
  const r0 = rings[0], ctr = pos.length / 3;
  let sx = 0, sy = 0;
  for (const k of r0) { sx += pos[k * 3]; sy += pos[k * 3 + 1]; }
  pos.push(sx / r0.length - 0.02, sy / r0.length, 0); c.set(WHITE); col.push(c.r, c.g, c.b);
  for (let k = 0; k < nr - 1; k++) idx.push(ctr, r0[k + 1], r0[k]);
  // cubierta y cara de adentro de la borda
  const deckRow = [];
  for (let i = 0; i <= N; i++) {
    const x = -L / 2 + (i / N) * L, hb = halfBeam(x), yr = yRail(x), yd = yDeck(x);
    const row = {};
    const add = (k, y, z, cc) => { row[k] = pos.length / 3; pos.push(x + rake(x, y), y, z); c.set(cc); col.push(c.r, c.g, c.b); };
    for (const sd of [1, -1]) {
      add('o' + sd, yr, sd * hb, VARNISH); add('i' + sd, yr, sd * hb * 0.96, VARNISH);
      add('t' + sd, yr - 0.02, sd * hb * 0.96, '#e9e5da'); add('b' + sd, yd, sd * hb * 0.96, '#e9e5da');
      add('d' + sd, yd, sd * hb * 0.96, WOOD);
    }
    deckRow.push(row);
  }
  for (let i = 0; i < N; i++) {
    const p = deckRow[i], q = deckRow[i + 1];
    // cubierta (normal hacia arriba)
    idx.push(p['d-1'], p.d1, q.d1, p['d-1'], q.d1, q['d-1']);
    // tapa de la regala y cara interior de la borda
    idx.push(p.o1, q.o1, q.i1, p.o1, q.i1, p.i1);
    idx.push(p['o-1'], p['i-1'], q['i-1'], p['o-1'], q['i-1'], q['o-1']);
    idx.push(p.t1, q.t1, q.b1, p.t1, q.b1, p.b1);
    idx.push(p['t-1'], q['b-1'], q['t-1'], p['t-1'], p['b-1'], q['b-1']);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const textMats = new Map(); // un material por letrero, para no rehacer la textura cada vez que vuelve el chunk
const wheelGeo = () => textMats.get('wheel') || (textMats.set('wheel', new THREE.TorusGeometry(0.7, 0.07, 4, 12)), textMats.get('wheel'));
function textPlane(text, w, h, bg, fg, font, frame) {
  const key = text + bg + fg;
  if (textMats.has(key)) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), textMats.get(key)); m.userData.text = true; return m; }
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 1024, 160);
  if (frame) { x.strokeStyle = frame; x.lineWidth = 10; x.strokeRect(12, 12, 1000, 136); }
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 512, 84);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  textMats.set(key, new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
  return textPlane(text, w, h, bg, fg, font, frame);
}

// ---------- el BAE Guayas ----------
export function buildGuayas(lm, lowSpec) {
  const S = shipFrame();
  const g = new THREE.Group(), b = new Builder(), lights = new Builder();
  const lines = [];
  const seg = (a, c) => lines.push(...a, ...c);
  const bx = (x, y, z, sx, sy, sz, c, ry = 0, rx = 0, rz = 0) => b.addGeometry(PRIM.box, M(x, y, z, sx, sy, sz, ry, rx, rz), c);
  const hg = hullGeo();
  b.addColored(hg, M(0, 0, 0));
  hg.dispose();
  const hbAt = halfBeam;

  // ojos de buey a los dos lados
  for (let x = -26; x <= 24; x += 2.6) for (const sd of [1, -1]) bx(x, 2.05, sd * (hbAt(x) + 0.01), 0.42, 0.42, 0.06, DARK);
  // espejo de popa: tabla con el nombre, volutas doradas y ventanas
  {
    const xs = -L / 2 - 2.5, yr = yRail(-L / 2), hbS = hbAt(-L / 2);
    const name = textPlane('GUAYAS', 4.2, 0.75, '#141414', '#e2bb55', 'bold 120px Georgia, serif', '#c9a04a');
    name.position.set(xs - 0.07, yr - 1.95, 0);
    name.rotation.y = -Math.PI / 2;
    g.add(name);
    bx(xs - 0.04, yr - 0.45, 0, 0.12, 0.3, hbS * 2 * 0.98, GOLD);
    bx(xs - 0.04, yr - 2.45, 0, 0.12, 0.16, hbS * 2 * 0.8, GOLD);
    for (const sd of [1, -1]) {
      bx(xs - 0.05, yr - 1.95, sd * 2.35, 0.12, 1.0, 0.18, GOLD);
      b.addGeometry(PRIM.ico, M(xs - 0.08, yr - 1.0, sd * 1.7, 0.12, 0.5, 1.1, 0, sd * 0.4), GOLD);
      b.addGeometry(PRIM.ico, M(xs - 0.08, yr - 2.9, sd * 1.3, 0.12, 0.4, 0.9, 0, -sd * 0.4), GOLD);
    }
    for (const z of [-1.6, -0.55, 0.55, 1.6]) bx(xs - 0.03, yr - 1.1, z, 0.08, 0.45, 0.6, DARK);
    // asta de popa con la bandera del Ecuador (amarillo, azul y rojo)
    const fx = xs + 0.3, fy = yr + 0.2;
    b.addGeometry(PRIM.cyl6, M(fx - 0.9, fy + 2.0, 0, 0.12, 4.4, 0.12, 0, 0, 0.42), '#e8e2d2');
    const px = fx - 1.75, py = fy + 3.9;
    bx(px - 1.3, py - 0.4, 0, 2.6, 0.8, 0.04, '#f2cd1c');
    bx(px - 1.3, py - 1.0, 0, 2.6, 0.4, 0.04, '#1d4fa8');
    bx(px - 1.3, py - 1.4, 0, 2.6, 0.4, 0.04, '#d0202b');
    b.addGeometry(PRIM.ico, M(px - 1.3, py - 0.8, 0.03, 0.45, 0.5, 0.05), '#6f5b2a');
  }
  // proa: tajamar dorado, el cóndor del mascarón y las anclas
  const xb = L / 2, ybow = yRail(xb);
  {
    const xh = xb + 4.0;
    b.addGeometry(PRIM.ico, M(xh - 0.1, ybow - 1.4, 0, 1.4, 0.9, 0.7, 0, 0, -0.5), GOLD);
    b.addGeometry(PRIM.ico, M(xh + 0.45, ybow - 0.9, 0, 0.55, 0.45, 0.42), GOLD);
    b.addGeometry(PRIM.cone4, M(xh + 0.9, ybow - 1.0, 0, 0.18, 0.5, 0.18, 0, 0, -Math.PI / 2), GOLD);
    for (const sd of [1, -1]) {
      b.addGeometry(PRIM.box, M(xh - 1.6, ybow - 1.0, sd * 0.55, 2.8, 0.12, 0.9, -sd * 0.35, 0, 0.2), GOLD);
      // volutas de los costados de la proa
      for (let k = 0; k < 3; k++) {
        const x = xb + 1.5 - k * 2.2, z = hbAt(Math.min(xb - 0.5, x)) + 0.03 + 0.1;
        b.addGeometry(PRIM.box, M(x + rake(x, ybow - 1.2), ybow - 1.25, sd * Math.max(0.25, z * 0.9), 2.0, 0.22, 0.06, sd * 0.25), GOLD);
      }
      const ax = xb - 3.2;
      bx(ax, ybow - 2.3, sd * (hbAt(ax) + 0.15), 0.25, 1.8, 0.15, BLACK);
      bx(ax, ybow - 3.1, sd * (hbAt(ax) + 0.2), 1.3, 0.22, 0.2, BLACK, 0, 0, 0.3);
    }
  }
  // bauprés y botalón (sube 14 grados hacia adelante)
  const bsA = Math.atan(0.25), bsL = 11;
  const bs0 = [xb + 2.6, ybow + 0.3, 0], bsEnd = [bs0[0] + Math.cos(bsA) * bsL, bs0[1] + Math.sin(bsA) * bsL, 0];
  b.addGeometry(PRIM.cyl8, M((bs0[0] + bsEnd[0]) / 2 - 1.5, (bs0[1] + bsEnd[1]) / 2 - 0.37, 0, 0.55, bsL + 3, 0.55, 0, 0, bsA - Math.PI / 2), SPAR);
  b.addGeometry(PRIM.cyl6, M(bs0[0] + 4.5, bs0[1] - 1.5, 0, 0.16, 3.0, 0.16), SPAR);

  // cubierta: caseta central, timonera, toldo de la toldilla, botes y escotillas
  const yd = (x) => yDeck(x);
  bx(-2, yd(-2) + 1.2, 0, 11, 2.4, 5.2, HOUSE);
  bx(-2, yd(-2) + 2.5, 0, 11.6, 0.2, 5.8, '#ece6d8');
  for (let x = -7; x <= 3; x += 1.6) for (const sd of [1, -1]) bx(x, yd(-2) + 1.4, sd * 2.62, 0.7, 0.7, 0.06, DARK);
  bx(-20, yd(-20) + 1.15, 0, 4.5, 2.3, 4.2, VARNISH);
  for (const z of [-1.2, 0, 1.2]) bx(-17.72, yd(-20) + 1.4, z, 0.06, 0.8, 0.8, DARK);
  bx(-26, yd(-26) + 0.35, 0, 0.3, 0.7, 0.3, VARNISH);
  b.addGeometry(wheelGeo(), M(-25.8, yd(-26) + 1.1, 0, 1, 1, 1, Math.PI / 2), VARNISH);
  {
    const x0 = -L / 2, x1 = -22, ya = yd(-27) + 2.9;
    bx((x0 + x1) / 2, ya, 0, x1 - x0, 0.08, hbAt(-28) * 1.9, '#e8e0c8');
    for (const x of [x0 + 0.6, (x0 + x1) / 2, x1 - 0.4]) for (const sd of [1, -1]) bx(x, (ya + yd(x)) / 2, sd * hbAt(x) * 0.9, 0.1, ya - yd(x), 0.1, '#d8d4c8');
  }
  for (const [x, w] of [[9, 3], [22, 2.5], [-11, 2.6]]) bx(x, yd(x) + 0.4, 0, w, 0.8, w, VARNISH);
  bx(25, yd(25) + 0.5, 0, 1.2, 1.0, 1.2, '#3b3b3b');
  for (const x of [-12, 6]) for (const sd of [1, -1]) {
    const z = sd * (hbAt(x) - 0.9), y = yd(x) + 2.2;
    b.addGeometry(PRIM.sphere, M(x, y, z, 6.0, 1.0, 1.7), WHITE);
    bx(x, y + 0.4, z, 5.4, 0.3, 1.4, '#e3dfd2');
    for (const e of [-2.4, 2.4]) { bx(x + e, y - 0.2, sd * (hbAt(x) - 0.25), 0.15, 2.6, 0.15, WHITE); bx(x + e, y + 1.0, sd * (hbAt(x) - 0.55), 0.15, 0.15, 0.8, WHITE); }
  }
  // barandas blancas de la toldilla y el castillo
  for (const [x0, x1] of [[-30.5, -23], [23, 30]]) for (const sd of [1, -1]) {
    for (let x = x0; x <= x1; x += 1.5) bx(x, yRail(x) + 0.45, sd * hbAt(x) * 0.97, 0.06, 0.9, 0.06, WHITE);
    const xm = (x0 + x1) / 2;
    bx(xm, yRail(xm) + 0.92, sd * hbAt(xm) * 0.97, x1 - x0, 0.07, 0.07, WHITE);
  }

  // ---------- arboladura ----------
  const masts = [
    { x: 15, top: 36, yards: true, sc: 0.95, dy: -1.4 },
    { x: 1, top: 38, yards: true, sc: 1.0, dy: 0 },
    { x: -13, top: 31, yards: false },
  ];
  const YARDS = [[14.5, 18], [19.8, 16], [23.8, 14.5], [28.4, 11.5], [32.2, 8.5]];
  for (const m of masts) {
    const y0 = yd(m.x), top = m.top;
    const low = Math.min(17.5, top * 0.48), mid = Math.min(27.5, top * 0.74);
    b.addGeometry(PRIM.cyl8, M(m.x, (y0 + low) / 2, 0, 0.75, low - y0, 0.75), SPAR);
    bx(m.x, low, 0, 3.0, 0.25, 3.8, SPAR);
    bx(m.x, low + 0.6, 0, 0.9, 1.2, 0.9, BLACK);
    b.addGeometry(PRIM.cyl8, M(m.x, (low + mid) / 2, 0, 0.5, mid - low, 0.5), SPAR);
    bx(m.x, mid, 0, 0.25, 0.2, 2.6, SPAR);
    b.addGeometry(PRIM.cyl6, M(m.x, (mid + top) / 2, 0, 0.3, top - mid, 0.3), SPAR);
    b.addGeometry(PRIM.cyl6, M(m.x, top + 0.15, 0, 0.5, 0.3, 0.5), BLACK);
    if (m.yards) {
      for (const [h, len] of YARDS) {
        const y = h + m.dy, l = len * m.sc;
        if (y > top - 0.8) continue;
        b.addGeometry(PRIM.cyl6, M(m.x + 0.4, y, 0, 0.32, l, 0.32, 0, Math.PI / 2), SPAR);
        bx(m.x + 0.4, y + 0.26, 0, 0.6, 0.45, l * 0.86, SAIL);
        seg([m.x + 0.4, y, -l / 2], [m.x + 0.4, y - 1.2, -l * 0.3]);
        seg([m.x + 0.4, y, l / 2], [m.x + 0.4, y - 1.2, l * 0.3]);
      }
    } else {
      // mesana: botavara y cangrejo, con la cangreja aferrada
      const gy = 20, gx2 = m.x - 9.5, gy2 = 25;
      b.addGeometry(PRIM.cyl6, M((m.x + gx2) / 2, (gy + gy2) / 2, 0, 0.35, Math.hypot(9.5, 5), 0.35, 0, 0, Math.PI / 2 + Math.atan2(5, -9.5) - Math.PI), SPAR);
      const by = y0 + 1.8;
      b.addGeometry(PRIM.cyl6, M(m.x - 6, by, 0, 0.38, 12, 0.38, 0, 0, Math.PI / 2), SPAR);
      bx(m.x - 6, by + 0.35, 0, 11, 0.55, 0.6, SAIL);
      seg([gx2, gy2, 0], [m.x - 12, by, 0]);
    }
    // obenques (con flechastes), masteleros y estayes
    const hb = hbAt(m.x);
    for (const sd of [1, -1]) {
      for (let k = 0; k < 4; k++) {
        const cx = m.x - 1.5 + k * 0.9, cy = yRail(cx), cz = sd * (hbAt(cx) + 0.1);
        seg([m.x, low - 0.3, sd * 0.4], [cx, cy, cz]);
      }
      const r0 = [m.x - 1.5, yRail(m.x - 1.5), sd * (hb + 0.1)];
      if (!lowSpec) for (let k = 1; k < 12; k++) {
        const f = k / 12, y = r0[1] + (low - 0.3 - r0[1]) * f, w = 1 - f;
        seg([m.x - 1.5 * w, y, sd * (0.4 + (hb + 0.1 - 0.4) * w)], [m.x + 1.2 * w, y, sd * (0.4 + (hb + 0.1 - 0.4) * w)]);
      }
      for (let k = 0; k < 3; k++) seg([m.x, mid - 0.3, sd * 0.25], [m.x - 0.8 + k * 0.6, low + 0.12, sd * 1.8]);
      for (let k = 0; k < 2; k++) seg([m.x, top - 1, sd * 0.15], [m.x - 0.3 + k * 0.5, mid, sd * 1.25]);
      // brandales hasta la borda, más atrás
      seg([m.x, top - 1.2, 0], [m.x - 7, yRail(m.x - 7), sd * hbAt(m.x - 7)]);
      seg([m.x, mid, 0], [m.x - 5, yRail(m.x - 5), sd * hbAt(m.x - 5)]);
    }
  }
  const [fore, main, miz] = masts;
  // estayes y el empavesado de luces (botalón → trinquete → mayor → mesana → popa)
  const stays = [
    [[fore.x, fore.top - 1, 0], bsEnd], [[fore.x, 27, 0], [bs0[0] + 9, bs0[1] + 2.2, 0]], [[fore.x, 17.3, 0], [bs0[0] + 1, bs0[1] + 0.2, 0]],
    [[main.x, main.top - 1, 0], [fore.x, 30, 0]], [[main.x, 27.5, 0], [fore.x, 18, 0]], [[main.x, 17.2, 0], [fore.x - 5, yDeck(fore.x - 5) + 0.3, 0]],
    [[miz.x, miz.top - 1, 0], [main.x, 27.5, 0]], [[miz.x, 17, 0], [main.x, 15.5, 0]],
  ];
  for (const [a, c] of stays) seg(a, c);
  const dressing = [bsEnd, [fore.x, fore.top + 0.3, 0], [main.x, main.top + 0.3, 0], [miz.x, miz.top + 0.3, 0], [-L / 2 - 2.0, yRail(-L / 2) + 4.6, 0]];
  for (let i = 0; i < dressing.length - 1; i++) {
    const a = dressing[i], c = dressing[i + 1];
    seg(a, c);
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(2, Math.round(len / (lowSpec ? 3 : 1.6)));
    for (let k = 1; k < n; k++) {
      const f = k / n, sag = Math.sin(f * Math.PI) * len * 0.02;
      lights.addGeometry(PRIM.ico, M(a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f - sag, 0, 0.32, 0.32, 0.32), '#ffffff');
    }
  }
  // faroles de cubierta
  for (const x of [-25, -10, 8, 22]) lights.addGeometry(PRIM.ico, M(x, yd(x) + 2.6, 0, 0.35, 0.35, 0.35), '#ffffff');

  // ---------- el muelle: pilotes, bitas, defensas, cabos y la pasarela con su cartel ----------
  const dz = S.dockZ, dh = S.dockHalf, yDock = 0.35;
  for (let x = -dh + 1; x <= dh - 1; x += 3.5) b.addGeometry(PRIM.cyl6, M(x, -0.3, dz - 0.25, 0.45, 2.2, 0.45), '#4a3b2c');
  const bitas = [];
  for (let x = -dh + 2; x <= dh - 2; x += 7) { b.addGeometry(PRIM.cyl8, M(x, yDock + 0.35, dz - 1.0, 0.6, 0.7, 0.6), BLACK); b.addGeometry(PRIM.cyl8, M(x, yDock + 0.75, dz - 1.0, 0.85, 0.12, 0.85), BLACK); bitas.push(x); }
  for (let x = -18; x <= 18; x += 6) b.addGeometry(PRIM.cyl8, M(x, 1.2, -hbAt(x) - 0.4, 0.75, 1.6, 0.75), '#202020');
  const bow = bitas[bitas.length - 1], stern = bitas[0];
  seg([26, yRail(26), -hbAt(26)], [bow, yDock + 0.8, dz - 1.0]);
  seg([22, yRail(22), -hbAt(22)], [bow - 7, yDock + 0.8, dz - 1.0]);
  seg([-26, yRail(-26), -hbAt(-26)], [stern, yDock + 0.8, dz - 1.0]);
  seg([-6, yRail(-6), -hbAt(-6)], [stern + 7, yDock + 0.8, dz - 1.0]);
  seg([6, yRail(6), -hbAt(6)], [bow - 14, yDock + 0.8, dz - 1.0]);
  {
    const zt = dz - 0.6, top = [1.0, yRail(1) - 0.2], bot = [-6.5, yDock + 0.1];
    const len = Math.hypot(top[0] - bot[0], top[1] - bot[1]), sl = Math.atan2(top[1] - bot[1], top[0] - bot[0]);
    const mx = (top[0] + bot[0]) / 2, my = (top[1] + bot[1]) / 2;
    bx(mx, my, zt, len, 0.14, 1.2, '#8b7a63', 0, 0, sl);
    for (const e of [-0.6, 0.6]) {
      bx(mx, my + 0.95, zt + e, len, 0.06, 0.06, WHITE, 0, 0, sl);
      for (let k = 0; k <= 4; k++) { const f = k / 4; bx(bot[0] + (top[0] - bot[0]) * f, bot[1] + (top[1] - bot[1]) * f + 0.48, zt + e, 0.06, 0.95, 0.06, WHITE); }
    }
    bx(top[0] + 0.4, top[1], (zt + -hbAt(1)) / 2, 1.4, 0.14, Math.abs(zt + hbAt(1)) + 0.4, '#8b7a63');
    const banner = textPlane('BUQUE ESCUELA "GUAYAS"', len * 0.82, 0.75, '#ffffff', '#1f3f8f', 'bold 86px Arial, sans-serif', '#1f3f8f');
    banner.position.set(mx, my + 0.5, zt - 0.66);
    banner.rotation.order = 'YXZ';
    banner.rotation.set(0, Math.PI, -sl);
    g.add(banner);
  }
  // lechuguines atrapados entre el casco y el muelle y contra la proa (como en la foto aérea)
  {
    const lg = makeLechuguinSmallGeo();
    const spots = [[-15, -5.6], [-3, -5.7], [11, -5.6], [19, -5.5], [30, 2.6], [31.5, -1.8], [-31.5, 3.2], [-28, -4.4], [25, 6.0], [-20, 6.1], [4, 5.8]];
    spots.forEach(([x, z], k) => b.addColored(lg, M(x, 0.05, z, 1 + (k % 3) * 0.3, 1, 1 + (k % 2) * 0.4, k * 1.3)));
    lg.dispose();
  }

  const hull = lm.mesh(b);
  g.add(hull);
  const lm2 = new THREE.Mesh(lights.build(), glowMat);
  g.add(lm2);
  const lg2 = new THREE.BufferGeometry();
  lg2.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  g.add(new THREE.LineSegments(lg2, rigMat));
  g.position.set(S.cx, 0, S.cz);
  g.rotation.y = S.ry;
  floodlight(g); // de noche, los reflectores del muelle lo bañan de luz cálida
  return g;
}
const rigMat = new THREE.LineBasicMaterial({ color: '#2b2620' });

// ---------- el Yacht Club Naval: dos casas blancas de dos pisos con techo gris a cuatro aguas, terraza hacia el río ----------
let hipGeo = null;
const hip = () => hipGeo || (hipGeo = (() => { const g = PRIM.cone4.clone(); g.rotateY(Math.PI / 4); g.scale(1 / Math.SQRT1_2, 1, 1 / Math.SQRT1_2); return g; })());
export function buildYachtClub(lm, bd) {
  const ob = orientedBox(bd.p), g = new THREE.Group(), b = new Builder();
  // eje largo y el lado que mira al río (este)
  let ux = ob.ux, uz = ob.uz, Lb = ob.L - 0.6, Wb = ob.Wd - 0.6;
  let nx = -uz, nz = ux;
  if (nx < 0) { nx = -nx; nz = -nz; }
  const ry = Math.atan2(-uz, ux);
  const P = (s, o) => [ux * s + nx * o, uz * s + nz * o];
  const W2 = '#f4f2ec', ROOF = '#8b9195', NAVY = '#1f3558';
  const half = Lb / 2 - 0.8;
  for (const e of [-1, 1]) {
    const s = e * (half / 2 + 0.8), H = 7.4;
    const [x, z] = P(s, 0);
    b.addGeometry(PRIM.box, M(x, H / 2, z, half, H, Wb, ry), W2);
    b.addGeometry(PRIM.box, M(x, 0.4, z, half + 0.2, 0.8, Wb + 0.2, ry), '#b9b6ae');
    b.addGeometry(PRIM.box, M(x, 3.75, z, half + 0.4, 0.25, Wb + 0.4, ry), NAVY);
    b.addGeometry(PRIM.box, M(x, H + 0.15, z, half + 1.4, 0.3, Wb + 1.4, ry), W2);
    b.addGeometry(hip(), M(x, H + 0.3 + 1.6, z, half + 1.4, 3.2, Wb + 1.4, ry), ROOF);
    // ventanas en las cuatro caras, dos pisos
    for (const [fs, fo, len, along] of [[0, 1, half, true], [0, -1, half, true], [1, 0, Wb, false], [-1, 0, Wb, false]]) {
      const n = Math.max(2, Math.round(len / 3));
      for (let i = 0; i < n; i++) {
        const t = -len / 2 + (i + 0.5) * (len / n);
        for (const y of [2.0, 5.6]) {
          const so = along ? s + t : s + fs * (half / 2 + 0.05), oo = along ? fo * (Wb / 2 + 0.05) : t;
          const [wx, wz] = P(so, oo);
          b.addGeometry(PRIM.box, M(wx, y, wz, along ? 1.4 : 0.1, 1.9, along ? 0.1 : 1.4, ry), '#2a3540');
          const [fx, fz] = P(along ? so : s + fs * (half / 2 + 0.09), along ? fo * (Wb / 2 + 0.09) : t);
          b.addGeometry(PRIM.box, M(fx, y - 1.05, fz, along ? 1.7 : 0.12, 0.15, along ? 0.12 : 1.7, ry), W2);
        }
      }
    }
  }
  // terraza con columnas y baranda hacia el río y el muelle
  {
    const o = Wb / 2 + 1.6;
    const [x, z] = P(0, o);
    b.addGeometry(PRIM.box, M(x, 3.9, z, Lb, 0.25, 3.2, ry), W2);
    b.addGeometry(PRIM.box, M(x, 0.15, z, Lb, 0.3, 3.2, ry), '#c8c2b5');
    for (let s = -Lb / 2 + 0.6; s <= Lb / 2 - 0.5; s += 3) {
      const [cx, cz] = P(s, o + 1.4);
      b.addGeometry(PRIM.cyl8, M(cx, 2.0, cz, 0.35, 3.8, 0.35), W2);
    }
    const [rx, rz] = P(0, o + 1.5);
    b.addGeometry(PRIM.box, M(rx, 4.9, rz, Lb, 0.08, 0.08, ry), W2);
    for (let s = -Lb / 2 + 0.3; s <= Lb / 2; s += 0.6) { const [px, pz] = P(s, o + 1.5); b.addGeometry(PRIM.box, M(px, 4.45, pz, 0.06, 0.9, 0.06, ry), W2); }
  }
  // letrero hacia el Malecón (el texto es una recreación)
  const sign = textPlane('YACHT CLUB NAVAL', 9, 1.0, '#f4f2ec', '#1f3558', 'bold 92px Georgia, serif');
  {
    const [x, z] = P(0, -(Wb / 2 + 0.12));
    sign.position.set(x, 4.5, z);
    sign.rotation.y = Math.atan2(-nx, -nz);
    g.add(sign);
    // ancla en su base, a la entrada
    const [ax, az] = P(0, -(Wb / 2 + 3.5));
    b.addGeometry(PRIM.box, M(ax, 0.4, az, 1.6, 0.8, 1.6, ry), '#b9b6ae');
    b.addGeometry(PRIM.box, M(ax, 1.8, az, 0.18, 2.0, 0.18, ry), BLACK);
    b.addGeometry(PRIM.box, M(ax, 2.6, az, 0.9, 0.14, 0.14, ry), BLACK);
    const an = new THREE.TorusGeometry(0.75, 0.09, 4, 10, Math.PI);
    b.addGeometry(an, M(ax, 1.4, az, 1, 1, 1, ry, 0, Math.PI), BLACK);
    an.dispose();
  }
  // mástil de señales con verga, la bandera del Ecuador y la línea de banderas
  const [mx, mz] = P(-Lb / 2 + 2, Wb / 2 + 6);
  b.addGeometry(PRIM.cyl8, M(mx, 7.5, mz, 0.35, 15, 0.35), W2);
  b.addGeometry(PRIM.cyl6, M(mx, 11.5, mz, 0.18, 5.5, 0.18, ry, Math.PI / 2), W2);
  for (const [y, c] of [[14.6, '#f2cd1c'], [14.0, '#1d4fa8'], [13.6, '#d0202b']]) {
    const [fx, fz] = P(-Lb / 2 + 2 - 1.3, Wb / 2 + 6);
    b.addGeometry(PRIM.box, M(fx, y, fz, 2.4, y === 14.6 ? 0.8 : 0.4, 0.04, ry), c);
  }
  const flagCols = ['#d0202b', '#f2cd1c', '#1d4fa8', '#ffffff', '#1f7a3a', '#f2cd1c', '#d0202b'];
  for (let k = 0; k < 7; k++) {
    const f = (k + 1) / 8, [fx, fz] = P(-Lb / 2 + 2, Wb / 2 + 6 + 2.6 * f);
    b.addGeometry(PRIM.box, M(fx, 11.3 - f * 9.5 * 0.55, fz, 0.04, 0.6, 0.7, ry), flagCols[k]);
  }
  g.add(lm.mesh(b));
  g.position.set(ob.cx, heightAt(ob.cx, ob.cz), ob.cz);
  floodlight(g);
  return g;
}

// sólido alrededor del casco: nadie camina dentro del buque desde el muelle
export function guayasSolid(world) {
  const S = shipFrame(), pts = [];
  for (let i = 0; i <= 10; i++) { const x = -L / 2 + (i / 10) * L; pts.push(S.P(x + rake(x, 3), halfBeam(x) + 0.1)); }
  for (let i = 10; i >= 0; i--) { const x = -L / 2 + (i / 10) * L; pts.push(S.P(x + rake(x, 3), -halfBeam(x) - 0.1)); }
  for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; world.addSeg(world.waterSegs, a[0], a[1], c[0], c[1]); }
}
