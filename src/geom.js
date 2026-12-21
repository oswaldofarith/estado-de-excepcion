// Ayudas para construir geometría fusionada con colores por vértice (pocas llamadas de dibujo).
import * as THREE from 'three';

const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m3 = new THREE.Matrix3();

export const SOLID_UV = 0.03; // zona lisa de la textura de fachadas

export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  get empty() { return this.idx.length === 0; }
  vert(x, y, z, nx, ny, nz, c, u = SOLID_UV, v = SOLID_UV) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.col.push(c.r, c.g, c.b); this.uv.push(u, v);
    return this.count - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  // Incrusta una geometría de Three.js transformada por una matriz, pintada de un color
  addGeometry(geo, matrix, color, keepUV = false) {
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
    _m3.getNormalMatrix(matrix);
    const c = color.isColor ? color : _c.set(color);
    const base = this.count;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      _n.fromBufferAttribute(n, i).applyMatrix3(_m3).normalize();
      this.vert(_v.x, _v.y, _v.z, _n.x, _n.y, _n.z, c, keepUV && uv ? uv.getX(i) : SOLID_UV, keepUV && uv ? uv.getY(i) : SOLID_UV);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }
  // Incrusta una geometría que ya trae sus colores por vértice (p. ej. otra hecha con un Builder)
  addColored(geo, matrix) {
    const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color;
    _m3.getNormalMatrix(matrix);
    const base = this.count;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      _n.fromBufferAttribute(n, i).applyMatrix3(_m3).normalize();
      _c.setRGB(c.getX(i), c.getY(i), c.getZ(i));
      this.vert(_v.x, _v.y, _v.z, _n.x, _n.y, _n.z, _c);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    if (this._onBuild) this._onBuild(g); // carros parqueados de este decorado (parked.js)
    return g;
  }
}

// primitivas reutilizables
export const PRIM = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  cyl12: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cyl16: new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
  cone8: new THREE.ConeGeometry(0.5, 1, 8),
  cone4: new THREE.ConeGeometry(0.5, 1, 4),
  sphere: new THREE.IcosahedronGeometry(0.5, 1),
  ico: new THREE.IcosahedronGeometry(0.5, 0),
  hemi: new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
};
const _mat = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
export function M(x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  return _mat.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
// caja apoyada en el piso (y = base)
export function box(b, x, y, z, sx, sy, sz, color, ry = 0) {
  b.addGeometry(PRIM.box, M(x, y + sy / 2, z, sx, sy, sz, ry), color);
}
export function cyl(b, x, y, z, r, h, color, seg = 8, rTop) {
  const g = seg <= 6 ? PRIM.cyl6 : seg <= 8 ? PRIM.cyl8 : seg <= 12 ? PRIM.cyl12 : PRIM.cyl16;
  if (rTop !== undefined) {
    const cg = new THREE.CylinderGeometry(rTop, r, h, seg);
    b.addGeometry(cg, M(x, y + h / 2, z), color);
    cg.dispose();
  } else b.addGeometry(g, M(x, y + h / 2, z, r * 2, h, r * 2), color);
}

// Triangula un anillo (array plano x,z) y devuelve índices con orientación "hacia arriba"
export function triangulateFlat(flat) {
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push(new THREE.Vector2(flat[i], flat[i + 1]));
  let tris;
  try { tris = THREE.ShapeUtils.triangulateShape(pts, []); } catch { return { pts, tris: [] }; }
  // orientación: normal +y requiere área negativa en el plano (x,z)
  for (const t of tris) {
    const [a, b, c] = t.map((i) => pts[i]);
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (cross > 0) { const tmp = t[1]; t[1] = t[2]; t[2] = tmp; }
  }
  return { pts, tris };
}

// polígono plano a una altura (o drapeado con una función de altura)
export function addFlatPolygon(b, flat, y, color, hfn) {
  const { pts, tris } = triangulateFlat(flat);
  const c = color.isColor ? color : new THREE.Color(color);
  const base = b.count;
  for (const p of pts) b.vert(p.x, (hfn ? hfn(p.x, p.y) : 0) + y, p.y, 0, 1, 0, c);
  for (const t of tris) b.tri(base + t[0], base + t[1], base + t[2]);
}

// Cinta (calle) a lo largo de una polilínea plana [x,z,...]
export function addRibbon(b, flat, width, y, color, opts = {}) {
  const { hfn, vScale = 0, caps = true, step = 0 } = opts;
  let pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
  if (step > 0) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
      for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    pts = out;
  }
  if (pts.length < 2) return;
  const c = color.isColor ? color : new THREE.Color(color);
  const hw = width / 2;
  const base = b.count;
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    let d1x = p[0] - prev[0], d1z = p[1] - prev[1];
    let d2x = next[0] - p[0], d2z = next[1] - p[1];
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    if (i === 0) { d1x = d2x; d1z = d2z; }
    if (i === pts.length - 1) { d2x = d1x; d2z = d1z; }
    let tx = d1x + d2x, tz = d1z + d2z;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    // normal izquierda (en x,z): (-tz, tx)
    let nx = -tz, nz = tx;
    const dot = nx * -d1z + nz * d1x;
    const miter = Math.min(2.2, 1 / Math.max(0.3, dot));
    nx *= hw * miter; nz *= hw * miter;
    if (i > 0) dist += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    const yl = (hfn ? hfn(p[0] + nx, p[1] + nz) : 0) + y;
    const yr = (hfn ? hfn(p[0] - nx, p[1] - nz) : 0) + y;
    const v = vScale ? dist / vScale : SOLID_UV;
    b.vert(p[0] + nx, yl, p[1] + nz, 0, 1, 0, c, vScale ? 0 : SOLID_UV, v);
    b.vert(p[0] - nx, yr, p[1] - nz, 0, 1, 0, c, vScale ? 1 : SOLID_UV, v);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = base + i * 2;
    // a: izq, a+1: der; orden para normal +y
    b.idx.push(a, a + 3, a + 1, a, a + 2, a + 3);
  }
  if (caps) {
    for (const p of [pts[0], pts[pts.length - 1]]) addDisc(b, p[0], p[1], hw, y, c, hfn);
  }
}
export function addDisc(b, x, z, r, y, c, hfn, seg = 10) {
  const center = b.vert(x, (hfn ? hfn(x, z) : 0) + y, z, 0, 1, 0, c);
  const first = b.count;
  for (let k = 0; k < seg; k++) {
    const a = (k / seg) * Math.PI * 2;
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    b.vert(px, (hfn ? hfn(px, pz) : 0) + y, pz, 0, 1, 0, c);
  }
  for (let k = 0; k < seg; k++) b.tri(center, first + ((k + 1) % seg), first + k);
}

// Edificio extruido: paredes con UV de ventanas y techo plano
const _wc = new THREE.Color();
const _rc = new THREE.Color();
export function addPrism(b, flat, y0, y1, wallColor, roofColor, opts = {}) {
  const { windows = true, shade = true } = opts;
  const n = flat.length / 2;
  _wc.set(wallColor); _rc.set(roofColor);
  const dark = _wc.clone().multiplyScalar(shade ? 0.78 : 1);
  let u = 0;
  const h = y1 - y0;
  for (let i = 0; i < n; i++) {
    const ax = flat[i * 2], az = flat[i * 2 + 1];
    const j = (i + 1) % n;
    const bx = flat[j * 2], bz = flat[j * 2 + 1];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const nx = dz / len, nz = -dx / len; // exterior para anillos de área positiva
    const u0 = windows ? u / 14.4 : SOLID_UV, u1 = windows ? (u + len) / 14.4 : SOLID_UV;
    const v0 = windows ? 0 : SOLID_UV, v1 = windows ? h / 12.8 : SOLID_UV;
    // sombreado suave por orientación (sol desde el noreste)
    const lit = shade ? 0.86 + 0.14 * (nx * 0.5 - nz * 0.7) : 1;
    const top = _wc.clone().multiplyScalar(lit);
    const bot = dark.clone().multiplyScalar(lit);
    const a0 = b.vert(ax, y0, az, nx, 0, nz, bot, u0, v0);
    const b0 = b.vert(bx, y0, bz, nx, 0, nz, bot, u1, v0);
    const b1 = b.vert(bx, y1, bz, nx, 0, nz, top, u1, v1);
    const a1 = b.vert(ax, y1, az, nx, 0, nz, top, u0, v1);
    b.idx.push(a0, a1, b1, a0, b1, b0);
    u += len;
  }
  addFlatPolygon(b, flat, y1, _rc);
}

// caja orientada mínima de un polígono plano [x,z,...] (por los ángulos de sus lados)
export function orientedBox(p) {
  const n = p.length / 2;
  let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = Math.atan2(p[j * 2 + 1] - p[i * 2 + 1], p[j * 2] - p[i * 2]);
    const ux = Math.cos(a), uz = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < n; k++) {
      const x = p[k * 2], z = p[k * 2 + 1];
      const u = x * ux + z * uz, v = -x * uz + z * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) {
      let L = u1 - u0, Wd = v1 - v0, ang = a, uxx = ux, uzz = uz;
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
      const cx = cu * ux - cv * uz, cz = cu * uz + cv * ux;
      if (Wd > L) { [L, Wd] = [Wd, L]; ang = a + Math.PI / 2; uxx = Math.cos(ang); uzz = Math.sin(ang); }
      best = { area, L, Wd, angle: ang, ux: uxx, uz: uzz, cx, cz };
    }
  }
  return best;
}
