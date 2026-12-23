// Herramientas de malla para modelar a mano los carros propios del juego (pipeline/ceibo-estero.mjs):
// superficies por secciones, cortes exactos por regiones (ventanas, luces, juntas, puertas, guardafangos),
// piezas sueltas (cajas, tubos, discos), normales suaves con aristas vivas y el empaquetado al formato del juego.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// cuarto de superelipse: 1 en t=0, 0 en t=1; n grande = más cuadrado
export const se = (t, n) => (t <= 0 ? 1 : t >= 1 ? 0 : Math.pow(1 - Math.pow(t, n), 1 / n));
// intersección redondeada de dos regiones (f<0 adentro)
export const rInt = (a, b, r) => Math.min(-r, Math.max(a, b)) + Math.hypot(Math.max(a + r, 0), Math.max(b + r, 0));
export const rUni = (a, b, r) => -rInt(-a, -b, r);
// mínimo suave
export const smin = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };

export class Mesh {
  constructor() { this.P = []; this.T = []; }
  v(x, y, z) { this.P.push(x, y, z); return this.P.length / 3 - 1; }
  p(i) { return [this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]]; }
  tri(a, b, c, attr) { if (a !== b && b !== c && a !== c) this.T.push({ a, b, c, ...attr }); }
  quad(a, b, c, d, attr) { this.tri(a, b, c, attr); this.tri(a, c, d, attr); }
  centroid(t) {
    const P = this.P;
    return [(P[t.a * 3] + P[t.b * 3] + P[t.c * 3]) / 3, (P[t.a * 3 + 1] + P[t.b * 3 + 1] + P[t.c * 3 + 1]) / 3, (P[t.a * 3 + 2] + P[t.b * 3 + 2] + P[t.c * 3 + 2]) / 3];
  }
  // normal de cara sin normalizar (su largo es el doble del área)
  rawN(t) {
    const P = this.P, a = t.a * 3, b = t.b * 3, c = t.c * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  }
  normal(t) { const n = this.rawN(t), l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l]; }
  // otra malla adentro de esta (con una transformación opcional de puntos)
  add(m, xf, attr) {
    const o = this.P.length / 3;
    for (let i = 0; i < m.P.length; i += 3) {
      const q = xf ? xf([m.P[i], m.P[i + 1], m.P[i + 2]]) : [m.P[i], m.P[i + 1], m.P[i + 2]];
      this.P.push(q[0], q[1], q[2]);
    }
    for (const t of m.T) this.T.push({ ...t, ...attr, a: t.a + o, b: t.b + o, c: t.c + o });
  }
}

// ---------- superficie por secciones ----------
// xs: estaciones en X; section(x) → puntos [z, y] de media sección (z ≥ 0) desde el centro de abajo hasta el centro
// de arriba, siempre la misma cantidad; tags[j] = nombre del tramo entre el punto j y el j+1. Se arma el espejo.
export function loft(mesh, xs, section, tags, attr) {
  const R = [], Lf = [];
  for (const x of xs) {
    const s = section(x), r = [], l = [];
    for (const [z, y] of s) {
      const i = mesh.v(x, y, z);
      r.push(i);
      l.push(Math.abs(z) < 1e-7 ? i : mesh.v(x, y, -z));
    }
    R.push(r); Lf.push(l);
  }
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < R[i].length; j++) {
    const at = { ...attr, tag: tags[j] };
    const A = R[i][j], B = R[i + 1][j], C = R[i + 1][j + 1], D = R[i][j + 1];
    quadBest(mesh, A, B, C, D, at);
    const a = Lf[i][j], b = Lf[i + 1][j], c = Lf[i + 1][j + 1], d = Lf[i][j + 1];
    quadBest(mesh, a, d, c, b, at);
  }
}
const d2 = (P, i, j) => (P[i * 3] - P[j * 3]) ** 2 + (P[i * 3 + 1] - P[j * 3 + 1]) ** 2 + (P[i * 3 + 2] - P[j * 3 + 2]) ** 2;
// cuadrilátero por la diagonal más corta (sin triángulos de área cero)
export function quadBest(mesh, a, b, c, d, attr) {
  const P = mesh.P;
  if (d2(P, a, c) <= d2(P, b, d)) { triOK(mesh, a, b, c, attr); triOK(mesh, a, c, d, attr); }
  else { triOK(mesh, a, b, d, attr); triOK(mesh, b, c, d, attr); }
}
function triOK(mesh, a, b, c, attr) {
  if (a === b || b === c || a === c) return;
  const P = mesh.P;
  if (d2(P, a, b) < 1e-12 || d2(P, b, c) < 1e-12 || d2(P, a, c) < 1e-12) return;
  mesh.T.push({ a, b, c, ...attr });
}

// ---------- partir aristas ----------
// marks: 'i_j' (i<j) → { t (de i a j), vi }
function splitEdges(mesh, marks) {
  const P = mesh.P;
  const get = (i, j) => {
    const a = Math.min(i, j), b = Math.max(i, j), m = marks.get(a + '_' + b);
    if (!m) return -1;
    if (m.vi < 0) m.vi = mesh.v(lerp(P[a * 3], P[b * 3], m.t), lerp(P[a * 3 + 1], P[b * 3 + 1], m.t), lerp(P[a * 3 + 2], P[b * 3 + 2], m.t));
    return m.vi;
  };
  const out = [];
  for (const t of mesh.T) {
    const pab = get(t.a, t.b), pbc = get(t.b, t.c), pca = get(t.c, t.a);
    const n = (pab >= 0) + (pbc >= 0) + (pca >= 0);
    if (!n) { out.push(t); continue; }
    const mk = (a, b, c) => { if (a !== b && b !== c && a !== c) out.push({ ...t, a, b, c }); };
    if (n === 3) { mk(t.a, pab, pca); mk(pab, t.b, pbc); mk(pca, pbc, t.c); mk(pab, pbc, pca); }
    else if (n === 1) {
      if (pab >= 0) { mk(t.a, pab, t.c); mk(pab, t.b, t.c); }
      else if (pbc >= 0) { mk(t.a, t.b, pbc); mk(t.a, pbc, t.c); }
      else { mk(t.a, t.b, pca); mk(pca, t.b, t.c); }
    } else {
      const [a, b, c, p, q] = pbc < 0 ? [t.a, t.b, t.c, pab, pca] : pca < 0 ? [t.b, t.c, t.a, pbc, pab] : [t.c, t.a, t.b, pca, pbc];
      mk(a, p, q);
      if (d2(P, p, c) < d2(P, b, q)) { mk(p, b, c); mk(p, c, q); } else { mk(p, b, q); mk(b, c, q); }
    }
  }
  mesh.T = out;
}

function fcache(mesh, f) {
  const m = new Map();
  return (i) => { let v = m.get(i); if (v === undefined) m.set(i, (v = f(mesh.P[i * 3], mesh.P[i * 3 + 1], mesh.P[i * 3 + 2]))); return v; };
}
// afina los triángulos elegidos que quedan cerca del borde f=0 hasta que sus aristas midan maxEdge o menos
export function refine(mesh, sel, f, maxEdge, tol = 0.005, minEdge = 0.028, maxPass = 9) {
  // maxEdge: tamaño del detalle (cerca del borde no quedan triángulos más grandes, para no saltarse una pieza chica).
  // Por debajo de eso solo se parte donde el borde es curvo: si la cuerda se aleja del borde más de tol.
  const m2 = maxEdge * maxEdge, n2 = minEdge * minEdge;
  for (let pass = 0; pass < maxPass; pass++) {
    const F = fcache(mesh, f), marks = new Map(), P = mesh.P;
    for (const t of mesh.T) {
      if (!sel(t)) continue;
      const lab = d2(P, t.a, t.b), lbc = d2(P, t.b, t.c), lca = d2(P, t.c, t.a), L2 = Math.max(lab, lbc, lca);
      if (L2 <= n2) continue;
      const fa = F(t.a), fb = F(t.b), fc = F(t.c);
      const same = (fa < 0) === (fb < 0) && (fb < 0) === (fc < 0);
      let split = false;
      if (L2 > m2) split = !(same && Math.min(Math.abs(fa), Math.abs(fb), Math.abs(fc)) > Math.sqrt(L2));
      else if (!same) {
        // los dos cruces del borde con el triángulo y el punto medio de la cuerda
        const X = [];
        for (const [i, j, fi, fj] of [[t.a, t.b, fa, fb], [t.b, t.c, fb, fc], [t.c, t.a, fc, fa]]) {
          if ((fi < 0) === (fj < 0)) continue;
          const k = fi / (fi - fj);
          X.push([lerp(P[i * 3], P[j * 3], k), lerp(P[i * 3 + 1], P[j * 3 + 1], k), lerp(P[i * 3 + 2], P[j * 3 + 2], k)]);
        }
        if (X.length === 2) split = Math.abs(f((X[0][0] + X[1][0]) / 2, (X[0][1] + X[1][1]) / 2, (X[0][2] + X[1][2]) / 2)) > tol;
      }
      if (!split) continue;
      const [i, j] = L2 === lab ? [t.a, t.b] : L2 === lbc ? [t.b, t.c] : [t.c, t.a];
      marks.set(Math.min(i, j) + '_' + Math.max(i, j), { t: 0.5, vi: -1 });
    }
    if (!marks.size) break;
    splitEdges(mesh, marks);
  }
}
// corta los triángulos elegidos por la línea f=0 (busca el cruce exacto en cada arista)
export function cut(mesh, sel, f) {
  const F = fcache(mesh, f), marks = new Map(), P = mesh.P;
  const edge = (i, j) => {
    const a = Math.min(i, j), b = Math.max(i, j), fa = F(a), fb = F(b);
    if ((fa < 0) === (fb < 0)) return;
    const key = a + '_' + b;
    if (marks.has(key)) return;
    let lo = 0, hi = 1;
    for (let k = 0; k < 26; k++) {
      const m = (lo + hi) / 2, v = f(lerp(P[a * 3], P[b * 3], m), lerp(P[a * 3 + 1], P[b * 3 + 1], m), lerp(P[a * 3 + 2], P[b * 3 + 2], m));
      if ((v < 0) === (fa < 0)) lo = m; else hi = m;
    }
    marks.set(key, { t: clamp((lo + hi) / 2, 1e-4, 1 - 1e-4), vi: -1 });
  };
  for (const t of mesh.T) { if (!sel(t)) continue; edge(t.a, t.b); edge(t.b, t.c); edge(t.c, t.a); }
  if (marks.size) splitEdges(mesh, marks);
}
// región f<0 dentro de los triángulos elegidos: afina cerca del borde, corta y devuelve los de adentro
const STATS = process.env.STATS;
const stat = (mesh, n0, what) => { if (STATS) console.log(String(mesh.T.length - n0).padStart(6), what, (new Error().stack.split('\n')[3] || '').replace(/^.*:(\d+):\d+\)?$/, 'línea $1')); };
export function region(mesh, sel, f, edge = 0) {
  const n0 = mesh.T.length;
  if (edge) refine(mesh, sel, f, edge);
  cut(mesh, sel, f);
  stat(mesh, n0, 'region');
  return mesh.T.filter((t) => sel(t) && f(...mesh.centroid(t)) < 0);
}
// franja |f|<w (una junta o un filo): dos cortes
export function band(mesh, sel, f, w, edge = 0) {
  const n0 = mesh.T.length;
  if (edge) refine(mesh, sel, f, edge);
  cut(mesh, sel, (x, y, z) => f(x, y, z) + w);
  cut(mesh, sel, (x, y, z) => f(x, y, z) - w);
  stat(mesh, n0, 'band');
  return mesh.T.filter((t) => sel(t) && Math.abs(f(...mesh.centroid(t))) < w);
}
// aristas del borde entre los triángulos de adentro (isIn) y sus vecinos de afuera: [i, j] en el orden del de adentro
export function border(mesh, isIn, isOut) {
  const out = new Set();
  for (const t of mesh.T) if (isOut(t)) { out.add(t.a + '_' + t.b); out.add(t.b + '_' + t.c); out.add(t.c + '_' + t.a); }
  const res = [];
  for (const t of mesh.T) if (isIn(t)) for (const [i, j] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) if (out.has(j + '_' + i)) res.push([i, j]);
  return res;
}

// ---------- piezas sueltas ----------
// caja con las 8 esquinas dadas por una función (u, v, w ∈ {0,1}) → punto; caras hacia afuera
export function hexa(mesh, corner, attr, faces = 'xXyYzZ') {
  const c = {};
  for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) for (let w = 0; w < 2; w++) c['' + u + v + w] = mesh.v(...corner(u, v, w));
  const F = { x: ['000', '001', '011', '010'], X: ['100', '110', '111', '101'], y: ['000', '100', '101', '001'], Y: ['010', '011', '111', '110'], z: ['000', '010', '110', '100'], Z: ['001', '101', '111', '011'] };
  for (const k of faces) { const q = F[k]; mesh.quad(c[q[0]], c[q[1]], c[q[2]], c[q[3]], attr); }
}
export function box(mesh, x0, x1, y0, y1, z0, z1, attr, faces) {
  hexa(mesh, (u, v, w) => [u ? x1 : x0, v ? y1 : y0, w ? z1 : z0], attr, faces);
}
// tubo de sección dada (lista de [a, b] en el plano normal) a lo largo de una curva de puntos; tapas en las puntas
export function tube(mesh, path, ring, attr, caps = true) {
  const n = ring.length, rows = [];
  for (let i = 0; i < path.length; i++) {
    const p = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const tl = Math.hypot(...t) || 1; t = t.map((v) => v / tl);
    // base: lado (hacia Z) y arriba
    let s = [-t[2], 0, t[0]]; const sl = Math.hypot(...s);
    if (sl < 1e-6) s = [0, 0, 1]; else s = s.map((v) => v / sl);
    const u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    rows.push(ring.map(([ra, rb]) => mesh.v(p[0] + s[0] * ra + u[0] * rb, p[1] + s[1] * ra + u[1] * rb, p[2] + s[2] * ra + u[2] * rb)));
  }
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    mesh.quad(rows[i][k], rows[i][k2], rows[i + 1][k2], rows[i + 1][k], attr);
  }
  if (caps) {
    for (let k = 1; k + 1 < n; k++) { mesh.tri(rows[0][0], rows[0][k + 1], rows[0][k], attr); const e = rows[rows.length - 1]; mesh.tri(e[0], e[k], e[k + 1], attr); }
  }
}
// sólido de revolución alrededor del eje Z: perfil [r, z] (se recorre de modo que la cara mire hacia afuera)
export function lathe(mesh, profile, seg, attr) {
  const rows = profile.map(([r, z]) => {
    if (r < 1e-7) { const i = mesh.v(0, 0, z); return Array(seg).fill(i); }
    return Array.from({ length: seg }, (_, k) => { const a = (k / seg) * Math.PI * 2; return mesh.v(r * Math.cos(a), r * Math.sin(a), z); });
  });
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < seg; k++) {
    const k2 = (k + 1) % seg, at = typeof attr === 'function' ? attr(i) : attr;
    triOK(mesh, rows[i][k], rows[i][k2], rows[i + 1][k2], at);
    triOK(mesh, rows[i][k], rows[i + 1][k2], rows[i + 1][k], at);
  }
}

// ---------- normales suaves con aristas vivas ----------
// Devuelve por triángulo las tres normales. Se sueldan los puntos iguales y en cada esquina se promedian las caras
// vecinas cuyo ángulo con la propia es menor que crease (pesadas por el ángulo de la esquina).
export function smoothNormals(mesh, creaseDeg = 38) {
  const P = mesh.P, cosC = Math.cos((creaseDeg * Math.PI) / 180);
  const key = (i) => Math.round(P[i * 3] * 20000) + ',' + Math.round(P[i * 3 + 1] * 20000) + ',' + Math.round(P[i * 3 + 2] * 20000);
  const fn = mesh.T.map((t) => mesh.normal(t));
  const at = new Map();
  const ang = (t, i, j, k) => {
    const ux = P[j * 3] - P[i * 3], uy = P[j * 3 + 1] - P[i * 3 + 1], uz = P[j * 3 + 2] - P[i * 3 + 2];
    const vx = P[k * 3] - P[i * 3], vy = P[k * 3 + 1] - P[i * 3 + 1], vz = P[k * 3 + 2] - P[i * 3 + 2];
    const d = (ux * vx + uy * vy + uz * vz) / ((Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz)) || 1);
    return Math.acos(clamp(d, -1, 1));
  };
  mesh.T.forEach((t, ti) => {
    const A = mesh.rawN(t);
    if (Math.hypot(A[0], A[1], A[2]) < 1e-12) return;
    for (const [i, j, k] of [[t.a, t.b, t.c], [t.b, t.c, t.a], [t.c, t.a, t.b]]) {
      const kk = key(i); let l = at.get(kk); if (!l) at.set(kk, (l = []));
      l.push([ti, ang(t, i, j, k), t.sg || 0]);
    }
  });
  return mesh.T.map((t, ti) => [t.a, t.b, t.c].map((i) => {
    const n = fn[ti], l = at.get(key(i)) || [];
    let x = 0, y = 0, z = 0;
    for (const [tj, w, sg] of l) {
      const m = fn[tj];
      if (sg !== (t.sg || 0)) continue;
      if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] >= cosC) { x += m[0] * w; y += m[1] * w; z += m[2] * w; }
    }
    const len = Math.hypot(x, y, z);
    return len > 1e-9 ? [x / len, y / len, z / len] : n;
  }));
}

// ---------- empaquetado al formato del juego ----------
// tris: lista de { p: [[x,y,z]×3], n: [[x,y,z]×3], rgb: [r,g,b] 0..255, code }
export function encodePart(tris, MeshoptEncoder) {
  const map = new Map(), Pv = [], Nv = [], Cv = [], I = [];
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const p = t.p[k], n = t.n[k];
    const nq = [Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127)];
    const key = Math.round(p[0] * 20000) + ',' + Math.round(p[1] * 20000) + ',' + Math.round(p[2] * 20000) + '|' + nq.join(',') + '|' + t.rgb.join(',') + ',' + t.code;
    let i = map.get(key);
    if (i === undefined) { i = Pv.length / 3; map.set(key, i); Pv.push(p[0], p[1], p[2]); Nv.push(nq[0], nq[1], nq[2], 0); Cv.push(t.rgb[0], t.rgb[1], t.rgb[2], t.code); }
    I.push(i);
  }
  const nv = Pv.length / 3, ni = I.length;
  if (nv > 65535) throw new Error('demasiados vértices en una parte: ' + nv);
  const I32 = new Uint32Array(I);
  const [remap, unique] = MeshoptEncoder.reorderMesh(I32, true, true);
  const P2 = new Float32Array(unique * 3), N2 = new Int8Array(unique * 4), C2 = new Uint8Array(unique * 4);
  for (let i = 0; i < nv; i++) {
    const j = remap[i];
    if (j === 0xffffffff) continue;
    for (let a = 0; a < 3; a++) P2[j * 3 + a] = Pv[i * 3 + a];
    for (let a = 0; a < 4; a++) { N2[j * 4 + a] = Nv[i * 4 + a]; C2[j * 4 + a] = Cv[i * 4 + a]; }
  }
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < unique; i++) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], P2[i * 3 + a]); max[a] = Math.max(max[a], P2[i * 3 + a]); }
  const mn = min.map((v) => +(v - 0.0001).toFixed(4)), mx = max.map((v) => +(v + 0.0001).toFixed(4));
  const Q = new Uint16Array(unique * 4);
  for (let i = 0; i < unique; i++) for (let a = 0; a < 3; a++) Q[i * 4 + a] = Math.round(((P2[i * 3 + a] - mn[a]) / (mx[a] - mn[a] || 1)) * 65535);
  const I16 = new Uint16Array(I32);
  const b64 = (u8) => Buffer.from(u8).toString('base64');
  return {
    nv: unique, ni, min: mn, max: mx,
    pos: b64(MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(Q.buffer), unique, 8, 2, 0)),
    nrm: b64(MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(N2.buffer), unique, 4, 2, 0)),
    col: b64(MeshoptEncoder.encodeVertexBufferLevel(C2, unique, 4, 2, 0)),
    idx: b64(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(I16.buffer), ni, 2)),
  };
}
