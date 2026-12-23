// El Guayaquil Country Club de Nuevo Samborondón calcado de la imagen satelital del club (countryclub-datos.js):
// el campo de golf con el rough, los fairways, las salidas, los greens con su bandera, las trampas de arena y los
// lagos; la tierra de las urbanizaciones nuevas alrededor; y el club junto al Babahoyo: la casa club de pabellones
// bajos con paredes de vidrio, techos planos oscuros en voladizo y zócalo de piedra (como en las fotos), las piscinas,
// las canchas de tenis de arcilla y de cemento, las de pádel, la cancha de fútbol con su laguna, el parqueadero, y al
// sur de la vía el salón, el coliseo, los galpones de techo solar y el picadero. Arte original, formas simplificadas.
// Los greens, las salidas y los fairways son aproximados.
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, addFlatPolygon, cyl } from './geom.js';
import { heightAt } from './terrain.js';
import { CC } from './countryclub-datos.js';
import { rng, cen, pointIn, obx, frame, line, palm, tree, lamp } from './oeste.js';

export { CC };
const TAU = Math.PI * 2;
const STONE = '#b8a991', STONE2 = '#a39580', GLASS = '#7ea6bf', ROOF = '#4b4642', ROOF2 = '#3a3633', MULL = '#2b2d2f';
const _c = new THREE.Color();

// un polígono {o, h} pegado al suelo, con sus huecos
function shape(b, s, dy, color) {
  const V = (f) => { const p = []; for (let i = 0; i < f.length; i += 2) p.push(new THREE.Vector2(f[i], f[i + 1])); return p; };
  const o = V(s.o), hs = (s.h || []).map(V);
  let tris;
  try { tris = THREE.ShapeUtils.triangulateShape(o, hs); } catch { return; }
  const all = o.concat(...hs), base = b.count;
  _c.set(color);
  for (const p of all) b.vert(p.x, heightAt(p.x, p.y) + dy, p.y, 0, 1, 0, _c);
  for (const t of tris) {
    const [a, c, d] = t.map((i) => all[i]);
    const cross = (c.x - a.x) * (d.y - a.y) - (c.y - a.y) * (d.x - a.x);
    if (cross > 0) b.tri(base + t[0], base + t[2], base + t[1]); else b.tri(base + t[0], base + t[1], base + t[2]);
  }
}
function inShape(x, z, s) { if (!pointIn(x, z, s.o)) return false; for (const h of s.h || []) if (pointIn(x, z, h)) return false; return true; }
function bbox(list) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const s of list) { const f = s.o || s; for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); } }
  return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 };
}
const lowY = (p) => { let y = Infinity; for (let i = 0; i < p.length; i += 2) y = Math.min(y, heightAt(p[i], p[i + 1])); return Number.isFinite(y) ? y : 0; };

// los edificios del club: los pabellones y los galpones (sólidos desde el inicio)
export const CC_EDIFICIOS = ['casa', 'casa2', 'tenisbar', 'gimnasio', 'kiosko', 'vestidor', 'salon', 'coliseo', 'bodega', 'solar1', 'solar2', 'ala1', 'ala2', 'casitas'];
export function ccSitios() {
  const golf = bbox([...CC.rough, ...CC.water]);
  const C = CC.club, bs = CC_EDIFICIOS.map((k) => C[k]).concat([C.arcilla, C.dura, C.padel, C.futbol, C.piscina1, C.piscina2, C.deck, C.cesped, C.arena, C.parqueo]);
  const club = bbox(bs.filter(Boolean));
  const [cx, cz] = cen(C.casa);
  return { golf, club, casa: [cx, cz] };
}

// ---------- el campo de golf ----------
export function ccGolf(ns) {
  const g = new THREE.Group(), b = new Builder(), r = rng(9191), low = ns.north.lowSpec, h = ns.h;
  for (const s of CC.tierra) shape(b, s, 0.05, '#bca57c');
  for (const s of CC.rough) shape(b, s, 0.07, '#5f9a45');
  for (const s of CC.fairway) shape(b, s, 0.1, '#7dbb57');
  for (const s of CC.tee) shape(b, s, 0.13, '#86c45e');
  for (const s of CC.green) shape(b, s, 0.13, '#93d06a');
  for (const s of CC.bunker) shape(b, s, 0.12, '#e6d7aa');
  for (const s of CC.water) shape(b, s, 0.15, '#4a86a0');
  for (const s of CC.hondo) shape(b, s, 0.17, '#3b7390');
  // la orilla de los lagos, un poco más oscura
  for (const s of CC.water) for (const f of [s.o, ...(s.h || [])]) {
    for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
      const x1 = f[j], z1 = f[j + 1], x2 = f[i], z2 = f[i + 1], l = Math.hypot(x2 - x1, z2 - z1);
      if (l > 0.5) obx(b, (x1 + x2) / 2, heightAt(x1, z1) + 0.06, (z1 + z2) / 2, l + 0.6, 0.1, 1.4, Math.atan2(z2 - z1, x2 - x1), '#4f7f3a');
    }
  }
  // las banderas de los greens y las marcas de las salidas
  CC.flags.forEach(([x, z], k) => {
    const y = heightAt(x, z);
    b.addGeometry(PRIM.cyl6, M(x, y + 1.4, z, 0.06, 2.8, 0.06), '#f4f4f0');
    obx(b, x + 0.45, y + 2.4, z, 0.9, 0.55, 0.04, 0, k % 2 ? '#d0342c' : '#f0b429');
    g.add(h.put(h.sign(String(k + 1), 0.7, 0.5, { bg: '#ffffff', fg: '#1d3b2a' }), x, y + 1.2, z + 0.1, 0, 1));
  });
  for (const [x, z, a] of CC.tees) {
    const y = heightAt(x, z), tx = -Math.sin(a), tz = Math.cos(a);
    for (const s of [-1, 1]) b.addGeometry(PRIM.sphere, M(x + tx * s * 1.6, y + 0.3, z + tz * s * 1.6, 0.32, 0.32, 0.32), s > 0 ? '#f4f4f0' : '#2b4c7e');
    obx(b, x - Math.cos(a) * 3, y + 0.13, z - Math.sin(a) * 3, 0.5, 0.8, 0.5, a, '#6b5641');
  }
  // árboles y palmeras en el rough, lejos de los greens, las salidas, las trampas y el agua
  const box = bbox(CC.rough), nt = low ? 110 : 320;
  const lejos = (x, z, d) => CC.flags.some(([fx, fz]) => Math.hypot(fx - x, fz - z) < d) || CC.tees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < d * 0.5);
  for (let k = 0, tries = 0; k < nt && tries < nt * 6; tries++) {
    const x = box.x0 + r() * (box.x1 - box.x0), z = box.z0 + r() * (box.z1 - box.z0);
    if (!CC.rough.some((s) => inShape(x, z, s))) continue;
    if (lejos(x, z, 26)) continue;
    if (CC.fairway.some((s) => pointIn(x, z, s.o))) continue;
    if (CC.water.some((s) => pointIn(x + 5, z, s.o) || pointIn(x - 5, z, s.o) || pointIn(x, z + 5, s.o) || pointIn(x, z - 5, s.o))) continue;
    const y = heightAt(x, z);
    if (r() < 0.45) palm(b, x, y, z, 0.8 + r() * 0.35); else tree(b, x, y, z, 0.8 + r() * 0.6, r() < 0.5 ? '#3f7a34' : '#4f8a3f');
    k++;
  }
  // carros de golf por el campo
  for (let k = 0; k < (low ? 3 : 8); k++) {
    const [x, z, a] = CC.tees[(k * 5) % CC.tees.length], d = 9 + (k % 3) * 2, cx = x - Math.cos(a) * d + Math.sin(a) * 4, cz = z - Math.sin(a) * d - Math.cos(a) * 4;
    golfCart(b, cx, heightAt(cx, cz), cz, a + 0.3);
  }
  return ns.pack(g, b, null);
}
function golfCart(b, x, y, z, a) {
  obx(b, x, y + 0.3, z, 2.3, 0.7, 1.2, a, '#f4f4f0');
  obx(b, x, y + 1.7, z, 2.4, 0.08, 1.3, a, '#1f4a30');
  for (const u of [-0.9, 0.9]) for (const v of [-0.55, 0.55]) b.addGeometry(PRIM.cyl6, M(x + Math.cos(a) * u - Math.sin(a) * v, y + 1.0, z + Math.sin(a) * u + Math.cos(a) * v, 0.06, 1.4, 0.06), '#2a2a2a');
  for (const u of [-0.75, 0.75]) for (const v of [-0.62, 0.62]) b.addGeometry(PRIM.cyl8, M(x + Math.cos(a) * u - Math.sin(a) * v, y + 0.22, z + Math.sin(a) * u + Math.cos(a) * v, 0.44, 0.18, 0.44, -a, Math.PI / 2), '#1d1d1d');
}

// ---------- un pabellón moderno: zócalo de piedra, paredes de vidrio con montantes, techo plano oscuro en voladizo ----------
function pabellon(b, gl, ring, y, H, o = {}) {
  const f = frame(ring), ccw = o.ccw || ((p) => p);
  const zb = o.zocalo ?? 1.1;
  addPrism(b, ccw(ring), y - 0.4, y + zb, STONE, STONE2, { windows: false });
  const ins = 0.5, R = f.rect(-f.L / 2 + ins, f.L / 2 - ins, -f.D / 2 + ins, f.D / 2 - ins);
  addPrism(b, ccw(R), y + zb, y + H, o.vidrio || GLASS, '#3a3633', { windows: false });
  // muros de piedra en los extremos
  // pilares de piedra en las esquinas (las caras largas y cortas quedan de vidrio)
  if (o.muros !== false) for (const su of [-1, 1]) for (const sv of [-1, 1]) f.box(b, su * (f.L / 2 - 1.1), sv * (f.D / 2 - 1.1), y + zb, 2.2, H - zb, 2.2, STONE);
  // el travesaño del vidrio a media altura
  for (const sv of [-1, 1]) f.box(b, 0, sv * (f.D / 2 - ins + 0.05), y + zb + (H - zb) * 0.62, f.L - 2 * ins, 0.12, 0.14, MULL);
  for (const su of [-1, 1]) f.box(b, su * (f.L / 2 - ins + 0.05), 0, y + zb + (H - zb) * 0.62, 0.14, 0.12, f.D - 2 * ins, MULL);
  // los montantes del vidrio
  const step = o.step || 2.8;
  for (const sv of [-1, 1]) for (let u = -f.L / 2 + 2.4 + step; u < f.L / 2 - 2.4; u += step) f.box(b, u, sv * (f.D / 2 - ins + 0.05), y + zb, 0.14, H - zb, 0.16, MULL);
  for (const su of [-1, 1]) for (let v = -f.D / 2 + step; v < f.D / 2; v += step) f.box(b, su * (f.L / 2 - ins + 0.05), v, y + zb, 0.16, H - zb, 0.14, MULL);
  // el techo en voladizo, un poco inclinado
  const ov = o.ov ?? 4, t = 0.7, tilt = o.tilt || 0, yr = y + H + t / 2;
  const lift = Math.abs(tilt) * (f.D / 2 + ov) * 0.5;
  b.addGeometry(PRIM.box, M(f.cx, yr + lift, f.cz, f.L + 2 * ov, t, f.D + 2 * ov, -f.a, tilt), o.techo || ROOF);
  // el canto del techo, más claro, y una banda de claraboyas a lo largo
  b.addGeometry(PRIM.box, M(f.cx, yr + lift - 0.05, f.cz, f.L + 2 * ov + 0.3, t * 0.55, f.D + 2 * ov + 0.3, -f.a, tilt), '#77706a');
  if (f.L > 14) b.addGeometry(PRIM.box, M(f.cx, yr + lift + t / 2 + 0.02, f.cz, f.L - 4, 0.12, Math.min(3, f.D * 0.15), -f.a, tilt), '#8fb3c4');
  // la cara de abajo del alero, de madera clara, con luces
  b.addGeometry(PRIM.box, M(f.cx, yr - t / 2 - 0.05 + Math.abs(tilt) * (f.D / 2 + ov) * 0.5, f.cz, f.L + 2 * ov - 0.4, 0.1, f.D + 2 * ov - 0.4, -f.a, tilt), '#d9bd92');
  const nl = Math.max(2, Math.round(f.L / 6));
  for (const sv of [-1, 1]) for (let k = 0; k < nl; k++) {
    const u = -f.L / 2 + ((k + 0.5) * f.L) / nl, v = sv * (f.D / 2 + ov * 0.6), [x, z] = f.F(u, v);
    gl.addGeometry(PRIM.sphere, M(x, y + H - 0.25 + Math.abs(tilt) * (f.D / 2 + ov) * 0.5 + Math.sin(tilt) * v * 0.5, z, 0.28, 0.14, 0.28), '#ffe2a8');
  }
  // columnas delgadas bajo las esquinas del alero
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    const [x, z] = f.F(su * (f.L / 2 + ov - 0.6), sv * (f.D / 2 + ov - 0.6));
    b.addGeometry(PRIM.cyl6, M(x, y + (H + 0.3) / 2, z, 0.25, H + 0.3, 0.25), MULL);
  }
  return f;
}
// un galpón sencillo de techo gris (o de paneles solares)
function galpon(b, ring, y, H, wall, roof, solar, ccw) {
  const f = frame(ring);
  addPrism(b, ccw(ring), y - 0.3, y + H, wall, roof, { windows: false });
  b.addGeometry(PRIM.box, M(f.cx, y + H + 0.25, f.cz, f.L + 1.2, 0.5, f.D + 1.2, -f.a), roof);
  if (solar) {
    const nu = Math.max(1, Math.floor((f.L - 2) / 6)), nv = Math.max(1, Math.floor((f.D - 2) / 3.2));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const u = -f.L / 2 + 1 + (i + 0.5) * ((f.L - 2) / nu), v = -f.D / 2 + 1 + (j + 0.5) * ((f.D - 2) / nv);
      f.box(b, u, v, y + H + 0.5, (f.L - 2) / nu - 0.4, 0.12, (f.D - 2) / nv - 0.35, '#26344a');
    }
  }
  return f;
}
// canchas de un tamaño (cw × cl) en un rectángulo, con sus líneas, redes y malla
function canchas(b, p, col, lineCol, kind, ccw) {
  const f = frame(p), y = heightAt(f.cx, f.cz);
  addFlatPolygon(b, ccw(p), y + 0.1, '#8c8f86');
  const cw = kind === 'padel' ? 11 : 18, cl = kind === 'padel' ? 22 : 36;
  // el largo de las canchas a lo largo de f.L o de f.D, lo que dé más canchas
  const nA1 = Math.floor(f.L / cl), nB1 = Math.floor(f.D / cw), nA2 = Math.floor(f.D / cl), nB2 = Math.floor(f.L / cw);
  const alongL = nA1 * nB1 >= nA2 * nB2, nl = alongL ? nA1 : nA2, nw = alongL ? nB1 : nB2;
  const Ls = alongL ? f.L : f.D, Ws = alongL ? f.D : f.L;
  const U = (a, c) => (alongL ? [a, c] : [c, a]);
  for (let i = 0; i < nl; i++) for (let j = 0; j < nw; j++) {
    const ca = -Ls / 2 + (i + 0.5) * (Ls / nl), cc = -Ws / 2 + (j + 0.5) * (Ws / nw);
    const sa = Ls / nl - 0.6, sc = Ws / nw - 0.6;
    const [u, v] = U(ca, cc), R = alongL ? f.rect(u - sa / 2, u + sa / 2, v - sc / 2, v + sc / 2) : f.rect(u - sc / 2, u + sc / 2, v - sa / 2, v + sa / 2);
    addFlatPolygon(b, ccw(R), y + 0.13, col);
    const hl = kind === 'padel' ? 10 : 11.9, hw = kind === 'padel' ? 5 : 5.5;
    const L2 = (a0, c0, a1, c1) => { const [u0, v0] = U(ca + a0, cc + c0), [u1, v1] = U(ca + a1, cc + c1); line(f, b, u0, v0, u1, v1, y + 0.16, lineCol, 0.1); };
    for (const [a0, c0, a1, c1] of [[-hl, -hw, hl, -hw], [-hl, hw, hl, hw], [-hl, -hw, -hl, hw], [hl, -hw, hl, hw], [-6.4, 0, 6.4, 0], [-6.4, -hw, -6.4, hw], [6.4, -hw, 6.4, hw]]) L2(a0, c0, a1, c1);
    if (kind !== 'padel') for (const [a0, c0, a1, c1] of [[-hl, -4.1, hl, -4.1], [-hl, 4.1, hl, 4.1]]) L2(a0, c0, a1, c1);
    // la red
    const [nu0, nv0] = U(ca, cc - hw - 0.6), [nu1, nv1] = U(ca, cc + hw + 0.6);
    const [nx0, nz0] = f.F(nu0, nv0), [nx1, nz1] = f.F(nu1, nv1);
    obx(b, (nx0 + nx1) / 2, y + 0.14, (nz0 + nz1) / 2, Math.hypot(nx1 - nx0, nz1 - nz0), 0.95, 0.05, Math.atan2(nz1 - nz0, nx1 - nx0), '#2a2a2a');
    if (kind === 'padel') {
      // las paredes de vidrio del fondo
      for (const s of [-1, 1]) { const [gu0, gv0] = U(ca + s * hl, cc - hw), [gu1, gv1] = U(ca + s * hl, cc + hw); const [x0, z0] = f.F(gu0, gv0), [x1, z1] = f.F(gu1, gv1); obx(b, (x0 + x1) / 2, y + 0.1, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), 3, 0.1, Math.atan2(z1 - z0, x1 - x0), '#a9c3cf'); }
    }
  }
  // la malla alrededor: postes, el pasamanos de arriba y el zócalo (se ve a través)
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const x1 = p[j], z1 = p[j + 1], x2 = p[i], z2 = p[i + 1], l = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1);
    if (l < 1) continue;
    for (let s = 0; s < l; s += 3.5) b.addGeometry(PRIM.cyl6, M(x1 + ((x2 - x1) * s) / l, y + 1.8, z1 + ((z2 - z1) * s) / l, 0.09, 3.6, 0.09), '#2f4a3a');
    obx(b, (x1 + x2) / 2, y + 3.5, (z1 + z2) / 2, l, 0.08, 0.08, a, '#2f4a3a');
    obx(b, (x1 + x2) / 2, y + 0.1, (z1 + z2) / 2, l, 0.35, 0.06, a, '#2f4a3a');
  }
  return f;
}
function piscina(b, p, low, r, ccw) {
  const f = frame(p), y = heightAt(f.cx, f.cz);
  addFlatPolygon(b, ccw(f.rect(-f.L / 2 - 3, f.L / 2 + 3, -f.D / 2 - 3, f.D / 2 + 3)), y + 0.16, '#e9e2d3');
  addFlatPolygon(b, ccw(p), y + 0.2, '#47b4dc');
  for (let u = -f.L / 2 + 2.5; u < f.L / 2 - 1; u += 2.5) line(f, b, u, -f.D / 2 + 1.5, u, f.D / 2 - 1.5, y + 0.21, '#2f86b0', 0.18);
  const n = Math.max(2, Math.min(low ? 4 : 12, Math.round(f.L / 2.5)));
  for (let k = 0; k < n; k++) {
    const u = -f.L / 2 + ((k + 0.5) * f.L) / n;
    for (const sv of [-1, 1]) {
      if (r() < 0.35) continue;
      const [x, z] = f.F(u, sv * (f.D / 2 + 1.8));
      obx(b, x, y + 0.2, z, 0.7, 0.3, 1.8, f.a + Math.PI / 2, '#f6f6f2');
      if (k % 3 === 0) { b.addGeometry(PRIM.cyl6, M(x, y + 1.3, z, 0.08, 2.4, 0.08), '#dcdcdc'); cyl(b, x, y + 2.3, z, 1.5, 0.45, '#efe9dc', 8, 0.1); }
    }
  }
}

// ---------- los edificios, las canchas, las piscinas y el parqueadero del club ----------
export function ccClub(ns, muelle) {
  const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(4243), low = ns.north.lowSpec, h = ns.h, C = CC.club;
  const ccw = (p) => h.ccw(p);
  // el césped del club, los pisos de la terraza, el parqueadero
  addFlatPolygon(b, ccw(C.cesped), 0.06, '#68a64b', heightAt);
  addFlatPolygon(b, ccw(C.deck), 0.12, '#d6ccb8', heightAt);
  addFlatPolygon(b, ccw(C.parqueo), 0.1, '#5d6166', heightAt);
  // (los puestos con carros de verdad los pone el parqueadero del club)
  {
    const f = frame(C.parqueo);
    for (let k = 0; k < 3; k++) { const [x, z] = f.F(-f.L / 2 + (k + 0.5) * f.L / 3, f.D / 2 - 1); lamp(b, gl, x, heightAt(x, z), z, 7); }
  }
  // la casa club: tres pabellones, el del medio más alto con su techo levantado hacia el campo
  {
    const f = frame(C.casa), y = lowY(C.casa) + 0.15;
    const parts = [[-0.5, -0.17, 5.2, 0.05], [-0.17, 0.2, 8.6, -0.09], [0.2, 0.5, 5.6, 0.06]];
    for (const [a0, a1, H, tilt] of parts) {
      const d0 = a1 - a0 > 0.36 ? 0 : 3, R = f.rect(f.L * a0 + 0.5, f.L * a1 - 0.5, -f.D / 2 + d0, f.D / 2 - d0);
      pabellon(b, gl, R, y, H, { tilt, ov: 4.5, ccw });
    }
    const [sx, sz] = f.F(0, f.D / 2 + 5.5);
    g.add(h.put(h.sign('GUAYAQUIL COUNTRY CLUB', Math.min(f.L * 0.45, 18), 1.4, { bg: '#2f2b28', fg: '#f3ead8' }), sx, y + 1.0, sz, f.nx, f.nz));
    // la escalinata de piedra hacia el campo
    for (let k = 0; k < 4; k++) f.box(b, 0, -f.D / 2 - 1.5 - k * 0.9, y - 0.4, 14, 1.1 - k * 0.27, 0.9, STONE2);
    // carritos de golf junto a la casa
    for (let k = 0; k < (low ? 3 : 7); k++) { const [x, z] = f.F(-f.L / 2 - 8, -f.D / 2 + 4 + k * 2.4); golfCart(b, x, heightAt(x, z), z, f.a); }
  }
  pabellon(b, gl, C.casa2, lowY(C.casa2) + 0.15, 5, { tilt: -0.06, ccw });
  pabellon(b, gl, C.tenisbar, lowY(C.tenisbar) + 0.15, 4.5, { tilt: 0.07, ov: 3.5, ccw });
  pabellon(b, gl, C.gimnasio, lowY(C.gimnasio) + 0.15, 7, { tilt: -0.05, ccw });
  pabellon(b, gl, C.kiosko, lowY(C.kiosko) + 0.15, 3.8, { ov: 3, muros: false, ccw });
  pabellon(b, gl, C.vestidor, lowY(C.vestidor) + 0.15, 4.2, { ov: 2.5, techo: '#7d8388', ccw });
  // las piscinas
  piscina(b, C.piscina1, low, r, ccw);
  piscina(b, C.piscina2, low, r, ccw);
  { const [x, z, rr] = C.chapoteo, y = heightAt(x, z); cyl(b, x, y + 0.1, z, rr + 1.5, 0.08, '#e9e2d3', 16); cyl(b, x, y + 0.12, z, rr, 0.1, '#6cc6e6', 16); }
  // las canchas
  canchas(b, C.arcilla, '#c4663a', '#f4efe6', 'tenis', ccw);
  canchas(b, C.dura, '#4a5f8f', '#f4f4f0', 'tenis', ccw);
  canchas(b, C.padel, '#3f6f8f', '#f4f4f0', 'padel', ccw);
  // la cancha de fútbol, con sus arcos y las torres de luz
  {
    const p = C.futbol, f = frame(p), y = heightAt(f.cx, f.cz), ccwp = ccw(p);
    addFlatPolygon(b, ccwp, y + 0.12, '#5aa543');
    const Lr = Math.min(f.L, f.D) === f.L ? f.D : f.L, alongL = f.L >= f.D;
    const PL = Math.min(105, Math.max(f.L, f.D) - 8) / 2, PW = Math.min(68, Math.min(f.L, f.D) - 6) / 2;
    const U = (a, c) => (alongL ? [a, c] : [c, a]);
    for (let k = -5; k < 5; k++) { const [u0, v0] = U(k * PL / 5, -PW), [u1, v1] = U((k + 1) * PL / 5, PW); if (k % 2) addFlatPolygon(b, ccw(f.rect(Math.min(u0, u1), Math.max(u0, u1), Math.min(v0, v1), Math.max(v0, v1))), y + 0.13, '#64b04b'); }
    const L2 = (a0, c0, a1, c1) => { const [u0, v0] = U(a0, c0), [u1, v1] = U(a1, c1); line(f, b, u0, v0, u1, v1, y + 0.15, '#f4f4f0', 0.14); };
    for (const [a0, c0, a1, c1] of [[-PL, -PW, PL, -PW], [-PL, PW, PL, PW], [-PL, -PW, -PL, PW], [PL, -PW, PL, PW], [0, -PW, 0, PW]]) L2(a0, c0, a1, c1);
    for (const s of [-1, 1]) {
      for (const [a0, c0, a1, c1] of [[s * PL, -20.2, s * (PL - 16.5), -20.2], [s * PL, 20.2, s * (PL - 16.5), 20.2], [s * (PL - 16.5), -20.2, s * (PL - 16.5), 20.2], [s * PL, -9.2, s * (PL - 5.5), -9.2], [s * PL, 9.2, s * (PL - 5.5), 9.2], [s * (PL - 5.5), -9.2, s * (PL - 5.5), 9.2]]) L2(a0, c0, a1, c1);
      // el arco
      for (const c of [-3.66, 3.66]) { const [u, v] = U(s * PL, c), [x, z] = f.F(u, v); b.addGeometry(PRIM.box, M(x, y + 1.22, z, 0.14, 2.44, 0.14), '#f4f4f0'); }
      const [u, v] = U(s * PL, 0), [x, z] = f.F(u, v); obx(b, x, y + 2.37, z, alongL ? 0.14 : 7.4, 0.14, alongL ? 7.4 : 0.14, f.a, '#f4f4f0');
    }
    { const segs = 20; for (let k = 0; k < segs; k++) { const t0 = (k / segs) * TAU, t1 = ((k + 1) / segs) * TAU; L2(Math.cos(t0) * 9.15, Math.sin(t0) * 9.15, Math.cos(t1) * 9.15, Math.sin(t1) * 9.15); } }
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const [x, z] = f.F(su * (f.L / 2 - 1), sv * (f.D / 2 - 1));
      b.addGeometry(PRIM.cyl6, M(x, y + 8, z, 0.4, 16, 0.4), '#c8ccd0');
      obx(b, x, y + 15.6, z, 2.4, 1.2, 0.5, Math.atan2(-(z - f.cz), -(x - f.cx)) + Math.PI / 2, '#d8dcdf');
      gl.addGeometry(PRIM.sphere, M(x, y + 16.2, z, 0.9, 0.5, 0.9), '#ffffff');
    }
    void Lr;
  }
  // al sur de la vía: el salón, el coliseo, la bodega, los galpones de techo solar, el edificio en V y las casitas
  galpon(b, C.salon, lowY(C.salon), 10, '#e8e6e0', '#a7adb2', false, ccw);
  galpon(b, C.coliseo, lowY(C.coliseo), 12, '#dcdedd', '#8f979d', false, ccw);
  galpon(b, C.bodega, lowY(C.bodega), 6, '#d9d6cf', '#9aa1a6', false, ccw);
  galpon(b, C.solar1, lowY(C.solar1), 6, '#d7d3ca', '#4d5560', true, ccw);
  galpon(b, C.solar2, lowY(C.solar2), 7, '#d7d3ca', '#4d5560', true, ccw);
  galpon(b, C.ala1, lowY(C.ala1), 7, '#e6e2d8', '#a3aaae', false, ccw);
  galpon(b, C.ala2, lowY(C.ala2), 7, '#e6e2d8', '#5a636d', true, ccw);
  galpon(b, C.casitas, lowY(C.casitas), 4.5, '#efe9dc', '#4a4f55', true, ccw);
  for (const k of ['salon', 'coliseo']) {
    const f = frame(C[k]), y = lowY(C[k]);
    for (const sv of [-1, 1]) for (let u = -f.L / 2 + 4; u < f.L / 2 - 3; u += 5) f.box(b, u, sv * (f.D / 2 + 0.05), y + 1, 3, 3.2, 0.12, GLASS);
  }
  // la plaza redonda con su pileta
  { const [x, z, rr] = C.plaza, y = heightAt(x, z); cyl(b, x, y + 0.1, z, rr, 0.1, '#cfc6b4', 16); cyl(b, x, y + 0.2, z, rr * 0.5, 0.5, '#b8b0a2', 16); cyl(b, x, y + 0.22, z, rr * 0.42, 0.5, '#5fb6d8', 16); cyl(b, x, y + 0.7, z, 0.5, 1.6, '#e9e4da', 8); }
  // el picadero de arena con su cerca blanca, los saltos y dos caballos
  {
    const p = C.arena, y = lowY(p), [ax, az] = cen(p);
    addFlatPolygon(b, ccw(p), y + 0.1, '#d9c49a');
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const x1 = p[j], z1 = p[j + 1], x2 = p[i], z2 = p[i + 1], l = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1);
      for (let s = 0; s < l; s += 3) b.addGeometry(PRIM.box, M(x1 + ((x2 - x1) * s) / l, y + 0.65, z1 + ((z2 - z1) * s) / l, 0.16, 1.3, 0.16), '#f2efe8');
      for (const hh of [0.6, 1.15]) obx(b, (x1 + x2) / 2, y + hh, (z1 + z2) / 2, l, 0.12, 0.08, a, '#f2efe8');
    }
    for (let k = 0; k < 3; k++) {
      const ox = ax + (k - 1) * 14, oz = az + (k % 2 ? 6 : -6);
      for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(ox, y + 0.7, oz + s * 1.6, 0.15, 1.4, 0.15), '#f2efe8');
      obx(b, ox, y + 0.9, oz, 0.12, 0.12, 3.2, Math.PI / 2, k % 2 ? '#d0342c' : '#2b4c7e');
    }
    for (const [du, dv, a, col] of [[-8, 9, 0.4, '#5a3b24'], [10, -4, 2.2, '#e8e2d6']]) ns.horse(b, ax + du, y, az + dv, a, col);
  }
  // palmeras en el césped del club
  for (let k = 0, t = 0; k < (low ? 14 : 40) && t < 600; t++) {
    const bb = bbox([C.cesped]), x = bb.x0 + r() * (bb.x1 - bb.x0), z = bb.z0 + r() * (bb.z1 - bb.z0);
    if (!pointIn(x, z, C.cesped)) continue;
    if ([...CC_EDIFICIOS.map((q) => C[q]), C.arcilla, C.dura, C.padel, C.futbol, C.parqueo, C.deck, C.arena, C.piscina1, C.piscina2].some((q) => q && (pointIn(x, z, q) || pointIn(x + 6, z, q) || pointIn(x - 6, z, q) || pointIn(x, z + 6, q) || pointIn(x, z - 6, q)))) continue;
    if (CC.water.some((s) => pointIn(x, z, s.o))) continue;
    palm(b, x, heightAt(x, z), z, 0.85 + r() * 0.3); k++;
  }
  // el muelle sobre el río, con su baranda y una lancha
  if (muelle) {
    const [x1, z1, x2, z2] = muelle, L = Math.hypot(x2 - x1, z2 - z1) || 1, ox = (x2 - x1) / L, oz = (z2 - z1) / L, tx = -oz, tz = ox, a = Math.atan2(oz, ox);
    const y0 = Math.max(0.6, heightAt(x1, z1) + 0.2);
    obx(b, (x1 + x2) / 2, y0, (z1 + z2) / 2, L, 0.25, 3.2, a, '#8c6a4a');
    for (let s = 0; s <= L; s += 5) for (const e of [-1.5, 1.5]) b.addGeometry(PRIM.cyl6, M(x1 + ox * s + tx * e, y0 - 1, z1 + oz * s + tz * e, 0.3, 2.4, 0.3), '#5c4a36');
    for (const e of [-1.55, 1.55]) obx(b, (x1 + x2) / 2 + tx * e, y0 + 0.9, (z1 + z2) / 2 + tz * e, L, 0.08, 0.08, a, '#5c4a36');
    const bx = x2 - ox * 6 + tx * 4.2, bz = z2 - oz * 6 + tz * 4.2;
    obx(b, bx, -0.1, bz, 8.5, 0.9, 2.2, a, '#f2f2ee');
    obx(b, bx, 0.75, bz, 8.6, 0.12, 2.3, a, '#1f4a30');
    obx(b, bx - ox, 0.8, bz - oz, 3.2, 1.3, 1.8, a, '#d8d4c8');
  }
  return ns.pack(g, b, gl);
}
