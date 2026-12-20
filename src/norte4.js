// Más lugares del norte (arte original, formas simplificadas): la Academia Naval Guayaquil, el Liceo
// Naval, el colegio Teniente Hugo Ortiz, los gimnasios Taurus y Corporal, City Mall, City Office, el
// centro comercial La Rotonda, el Cementerio General con sus mausoleos blancos y su portada, el
// cementerio parque Jardines de Esperanza y la entrada de La Joya al bajar el puente Guayaquil–Daule.
// Como en north.js, cada lugar se arma al acercarse y se libera al alejarse. Los cementerios se arman
// por partes (cuadras de unos 180 m) para que el iPhone no tenga que cargar todo a la vez.
// Los contornos vienen de OpenStreetMap (data/places.json → north4).
import * as THREE from 'three';
import { Builder, PRIM, M, addPrism, orientedBox } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { HIP, P3, rng, ringCentroid, pointIn, shrink, obx, frame, figure, tree, palm, bench, parkedCar, flag, twoSided } from './kennedy.js';
import { parkSlot } from './parked.js';

const TAU = Math.PI * 2;
// prisma triangular de base 1 × 1 y alto 1, con la cumbrera a lo largo de x (frontones y techos a dos aguas)
const GABLE = (() => {
  const A = [-0.5, 0, -0.5], B = [0.5, 0, -0.5], C = [0.5, 0, 0.5], D = [-0.5, 0, 0.5], E = [-0.5, 1, 0], F = [0.5, 1, 0];
  const t = [A, E, F, A, F, B, D, C, F, D, F, E, A, D, E, B, F, C, A, B, C, A, C, D].flat();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3));
  g.computeVertexNormals();
  // que todas las caras miren hacia afuera
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 - 0.35, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    if (cx * n.getX(i) + cy * n.getY(i) + cz * n.getZ(i) < 0) {
      for (const k of ['X', 'Y', 'Z']) { const s = p['get' + k](i + 1); p['set' + k](i + 1, p['get' + k](i + 2)); p['set' + k](i + 2, s); }
    }
  }
  g.computeVertexNormals();
  return g;
})();
// caja apoyada en el punto p = [x, z] con base en y
const obx3 = (b, p, y, ...r) => obx(b, p[0], y, p[1], ...r);
const WHITE = ['#f6f3ec', '#efe9dd', '#f8f6f1', '#e6e0d3', '#f2eee4'];
const NAVY = '#1d3a6b';

// texturas que se hacen una sola vez y se comparten (no se liberan con cada lugar)
let lawnMat = null, nicheMat = null;
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// césped con hileras de lápidas planas de bronce y unos floreros
function getLawnMat() {
  if (lawnMat) return lawnMat;
  const map = canvas(256, 256, (x, w, h) => {
    x.fillStyle = '#5f9a45'; x.fillRect(0, 0, w, h);
    const R = rng(7);
    for (let k = 0; k < 900; k++) { x.fillStyle = R() < 0.5 ? '#6aa64f' : '#548b3c'; x.fillRect(R() * w, R() * h, 2, 2); }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
      const px = 8 + c * 41, py = 18 + r * 62;
      x.fillStyle = '#3e3527'; x.fillRect(px - 1, py - 1, 30, 18);
      x.fillStyle = '#9a7b45'; x.fillRect(px, py, 28, 16);
      x.fillStyle = '#c9a866'; x.fillRect(px + 4, py + 4, 20, 2); x.fillRect(px + 7, py + 9, 14, 2);
      if (R() < 0.45) { x.fillStyle = ['#e94b5b', '#f6d04d', '#ffffff', '#c46ad9'][Math.floor(R() * 4)]; x.beginPath(); x.arc(px + 33, py + 8, 4, 0, TAU); x.fill(); }
    }
  });
  lawnMat = new THREE.MeshLambertMaterial({ map });
  return lawnMat;
}
// muro de bóvedas: nichos con lápida, algunos con flores
function getNicheMat() {
  if (nicheMat) return nicheMat;
  const map = canvas(256, 256, (x, w, h) => {
    x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, w, h);
    const R = rng(11);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const px = c * 64 + 5, py = r * 64 + 5;
      x.fillStyle = '#cfc9bd'; x.fillRect(px, py, 54, 54);
      const v = R();
      x.fillStyle = v < 0.6 ? '#e9e5dc' : v < 0.85 ? '#b9b4aa' : '#7d776c'; x.fillRect(px + 4, py + 4, 46, 46);
      x.fillStyle = '#6f6a60'; x.fillRect(px + 12, py + 16, 30, 3); x.fillRect(px + 16, py + 24, 22, 3);
      if (R() < 0.4) { x.fillStyle = ['#e94b5b', '#f6d04d', '#ffffff', '#ff8f3a'][Math.floor(R() * 4)]; x.fillRect(px + 20, py + 38, 14, 8); }
    }
  });
  nicheMat = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  return nicheMat;
}
// cara rectangular texturizada (u a lo largo, v hacia arriba), mirando hacia (nx, nz)
function face(b, ax, az, bx, bz, y0, y1, nx, nz, tile = 2.8) {
  const L = Math.hypot(bx - ax, bz - az), c = new THREE.Color('#ffffff');
  const u1 = L / tile, v1 = (y1 - y0) / tile;
  const a0 = b.vert(ax, y0, az, nx, 0, nz, c, 0, 0), b0 = b.vert(bx, y0, bz, nx, 0, nz, c, u1, 0);
  const b1 = b.vert(bx, y1, bz, nx, 0, nz, c, u1, v1), a1 = b.vert(ax, y1, az, nx, 0, nz, c, 0, v1);
  // el orden de los vértices según hacia dónde mira
  const ex = bx - ax, ez = bz - az;
  if (ez * nx - ex * nz >= 0) b.idx.push(a0, a1, b1, a0, b1, b0); else b.idx.push(a0, b1, a1, a0, b0, b1);
}
// rectángulo más grande (proporción fija) que cabe en el anillo, centrado en el marco
function fit(f, p, L, D, dv = 0) {
  for (let k = 1; k > 0.3; k -= 0.05) {
    const l = L * k, d = D * k;
    if ([[-l / 2, -d / 2], [l / 2, -d / 2], [l / 2, d / 2], [-l / 2, d / 2], [0, d / 2]].every(([u, v]) => pointIn(...f.F(u, v + dv * k), p))) return { L: l, D: d, dv: dv * k };
  }
  return { L: L * 0.3, D: D * 0.3, dv: 0 };
}

export class Norte4 {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, N = (north.places && north.places.north4) || {};
    this.N = N; this.w = w; this.low = !!north.lowSpec;
    const FR = N.front || {};
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    for (const [x, z] of N.hide || []) w.exclusions.push({ x, z, r: 3 });
    const at = (fr, d) => fr.F(0, fr.D / 2 + d);
    this.fr = {};
    const F = (k) => (N[k] ? (this.fr[k] = frame(N[k], FR[k])) : null);

    // ---------- Academia Naval Guayaquil ----------
    if (F('academia')) {
      const f = this.fr.academia, A = this.acadLayout();
      for (const [k, r] of A.solids.entries()) this.solidOnce('acad' + k, r);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.45 });
      info('academianaval', 'Academia Naval Guayaquil', 'El colegio naval de La Garzota: pabellones blancos con su torre del reloj, el mástil de señales y el ancla en la plaza de formación.', f.cx, f.cz, 80, { short: 'Academia Naval' });
      north.site('academia', f.cx, f.cz, 80, () => this.academia());
      lm.pos.academianaval = lm.pos.academia = at(f, 20);
    }
    // ---------- Liceo Naval ----------
    if (F('liceo')) {
      const f = this.fr.liceo, L = this.liceoLayout();
      for (const [k, r] of L.solids.entries()) this.solidOnce('liceo' + k, r);
      for (const s of L.fence) w.addSeg(w.waterSegs, s[0], s[1], s[2], s[3]);
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.6 });
      info('liceonaval', 'Liceo Naval', 'El Liceo Naval Comandante Rafael Morán Valverde, frente al aeropuerto, junto a la parada «Liceo Naval» de la Metrovía (ubicación aproximada).', f.cx, f.cz, 60, { short: 'Liceo Naval' });
      north.site('liceo', f.cx, f.cz, 60, () => this.liceo());
      lm.pos.liceonaval = lm.pos.liceo = at(f, 16);
    }
    // ---------- Colegio Teniente Hugo Ortiz ----------
    if (F('hugo')) {
      const f = this.fr.hugo;
      for (const [k, r] of (N.hugoBlds || []).entries()) this.solidOnce('hugo' + k, r);
      info('hugoortiz', 'Colegio Teniente Hugo Ortiz', 'La Unidad Educativa Fiscal Teniente Hugo Ortiz, en la Av. Francisco de Orellana: pabellones, canchas, piscina y el busto del héroe.', f.cx, f.cz, 160, { short: 'Hugo Ortiz', big: true });
      north.site('hugo', f.cx, f.cz, Math.max(f.L, f.D) / 2, () => this.hugo());
      lm.pos.hugoortiz = lm.pos.hugo = at(f, 18);
    }
    // ---------- gimnasios ----------
    (N.taurus || []).forEach((t, i) => {
      const f = frame(t.p, t.f);
      this.fr['taurus' + i] = f;
      this.solidOnce('taurus' + i, f.rect(-f.L / 2, f.L / 2, -f.D / 2, f.D / 2));
      info('taurus' + i, 'Taurus Gym', 'Una de las sedes del gimnasio Taurus: fachada de vidrio, máquinas, pesas y el toro rojo en el letrero.', f.cx, f.cz, 35, { short: 'Taurus' });
      north.site('taurus' + i, f.cx, f.cz, 30, () => this.taurus(i));
      lm.pos['taurus' + (i + 1)] = at(f, 14);
      if (i === 0) lm.pos.taurus = lm.pos.taurusgym = at(f, 14);
    });
    if (F('corporal')) {
      const f = this.fr.corporal;
      this.solidOnce('corporal', f.rect(-f.L / 2, f.L / 2, -f.D / 2, f.D / 2));
      info('corporal', 'Corporal Gym', 'El gimnasio de la Av. Francisco de Orellana, en el piso de arriba, sobre la sala de exhibición de autos.', f.cx, f.cz, 40, { short: 'Corporal' });
      north.site('corporal', f.cx, f.cz, 35, () => this.corporal());
      lm.pos.corporal = lm.pos.corporalgym = at(f, 14);
    }
    // ---------- Bloques de Apanor ----------
    if (N.apanor && (N.apanorBlocks || []).length) {
      const [x, z] = ringCentroid(N.apanor);
      N.apanorBlocks.forEach((r, i) => this.solidOnce('apanor' + i, r));
      info('apanor', 'Bloques de Apanor', 'Los bloques de departamentos de cuatro pisos en la Av. Isidro Ayora y José María Egas, del lado de la Alborada, frente a Sauces.', x, z, 110, { short: 'Bloques Apanor' });
      north.site('apanor', x, z, 140, () => this.apanor());
      lm.pos.apanor = lm.pos.aparnor = lm.pos.bloquesapanor = [x, z];
    }
    // ---------- City Mall, City Office, La Rotonda ----------
    if (F('cityMall')) {
      const f = this.fr.cityMall;
      this.mallBox = fit(f, N.cityMall, f.L * 0.82, f.D * 0.62, -f.D * 0.08);
      const m = this.mallBox;
      this.solidOnce('citymall', f.rect(-m.L / 2, m.L / 2, m.dv - m.D / 2, m.dv + m.D / 2));
      info('citymall', 'City Mall', 'El centro comercial de la Av. Benjamín Carrión: tiendas, patio de comidas, cines y parqueo.', f.cx, f.cz, 130, { short: 'City Mall', big: true });
      north.site('citymall', f.cx, f.cz, 130, () => this.cityMall());
      lm.pos.citymall = at(f, 16);
    }
    this.offices = (N.cityOffice || []).map((o, i) => {
      const f = frame(o.p, o.f);
      this.solidOnce('cityoffice' + i, f.rect(-f.L / 2 + 1, f.L / 2 - 1, -f.D / 2 + 1, f.D / 2 - 1));
      return f;
    });
    if (this.offices.length) {
      const x = this.offices.reduce((s, f) => s + f.cx, 0) / this.offices.length, z = this.offices.reduce((s, f) => s + f.cz, 0) / this.offices.length;
      info('cityoffice', 'City Office', 'Las torres de oficinas City Office Business, de vidrio azul, junto a City Mall.', x, z, 70, { short: 'City Office', big: true });
      north.site('cityoffice', x, z, 70, () => this.cityOffice());
      lm.pos.cityoffice = at(this.offices[0], 16);
    }
    if (F('rotonda')) {
      const f = this.fr.rotonda;
      this.rotR = Math.min(f.L, f.D) * 0.3;
      const ring = []; for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; ring.push(f.cx + Math.cos(a) * this.rotR, f.cz + Math.sin(a) * this.rotR); }
      this.solidOnce('rotonda', ring);
      info('larotonda', 'Centro comercial La Rotonda', 'El centro comercial redondo, con su cúpula de vidrio en el medio y el parqueo alrededor.', f.cx, f.cz, 70, { short: 'La Rotonda' });
      north.site('rotonda', f.cx, f.cz, 70, () => this.rotonda());
      lm.pos.larotonda = lm.pos.ccrotonda = at(f, 14);
    }

    // ---------- Cementerio General ----------
    if (N.cemGeneral) {
      const p = N.cemGeneral, [cx, cz] = ringCentroid(p);
      for (const s of N.cemWalls || []) w.addSeg(w.waterSegs, s[0], s[1], s[2], s[3]);
      const G = N.cemGate;
      if (G) for (const s of [-1, 1]) this.post('cemgate' + s, G.x + G.ux * 6.2 * s, G.z + G.uz * 6.2 * s, 3.4);
      // los mausoleos se arman por cuadras
      const tiles = new Map(), T = 180, key = (x, z) => Math.floor(x / T) + ',' + Math.floor(z / T);
      const add = (x, z) => { const k = key(x, z); if (!tiles.has(k)) tiles.set(k, { tombs: [], walls: [] }); return tiles.get(k); };
      const tb = N.cemTombs || [];
      for (let i = 0; i < tb.length; i += 3) add(tb[i], tb[i + 1]).tombs.push(tb[i], tb[i + 1], tb[i + 2]);
      for (const s of N.cemWalls || []) add((s[0] + s[2]) / 2, (s[1] + s[3]) / 2).walls.push(s);
      let n = 0;
      for (const [k, t] of tiles) {
        const [i, j] = k.split(',').map(Number), x = (i + 0.5) * T, z = (j + 0.5) * T;
        north.site('cementerio-' + n++, x, z, T * 0.72, () => this.cemTile(t));
      }
      if (G) north.site('cementerio-puerta', G.x, G.z, 25, () => this.cemGate(G));
      info('cementerio', 'Cementerio General', 'El cementerio patrimonial de la Junta de Beneficencia, en las faldas del Cerro del Carmen: mausoleos blancos, ángeles, bóvedas y su gran portada.', cx, cz, 420, { short: 'Cementerio General', big: true });
      lm.pos.cementerio = lm.pos.cementeriogeneral = G ? [G.x - G.nx * 26, G.z - G.nz * 26] : [cx, cz];
    }
    // ---------- Jardines de Esperanza ----------
    if (N.jardines) {
      const p = N.jardines, [cx, cz] = ringCentroid(p), J = N.jeGate;
      const tiles = new Map(), T = 200, key = (x, z) => Math.floor(x / T) + ',' + Math.floor(z / T);
      const add = (x, z) => { const k = key(x, z); if (!tiles.has(k)) tiles.set(k, { cells: [], trees: [] }); return tiles.get(k); };
      const cl = N.jeCells || [], tr = N.jeTrees || [];
      for (let i = 0; i < cl.length; i += 2) add(cl[i], cl[i + 1]).cells.push(cl[i], cl[i + 1]);
      for (let i = 0; i < tr.length; i += 2) add(tr[i], tr[i + 1]).trees.push(tr[i], tr[i + 1]);
      // árboles a lo largo del borde, por dentro
      const ring = shrink(p, 0.985);
      for (let i = 0; i < ring.length; i += 2) {
        const j = (i + 2) % ring.length, L = Math.hypot(ring[j] - ring[i], ring[j + 1] - ring[i + 1]);
        for (let d = 6; d < L - 4; d += 22) { const x = ring[i] + ((ring[j] - ring[i]) * d) / L, z = ring[i + 1] + ((ring[j + 1] - ring[i + 1]) * d) / L; if (!J || Math.hypot(x - J.x, z - J.z) > 18) add(x, z).trees.push(x, z); }
      }
      let n = 0;
      for (const [k, t] of tiles) {
        const [i, j] = k.split(',').map(Number);
        north.site('jardines-' + n++, (i + 0.5) * T, (j + 0.5) * T, T * 0.72, () => this.jeTile(t));
      }
      // la cruz grande en la sección más cercana al centro
      let best = null;
      for (let i = 0; i < cl.length; i += 2) { const d = Math.hypot(cl[i] - cx, cl[i + 1] - cz); if (!best || d < best.d) best = { d, x: cl[i], z: cl[i + 1] }; }
      if (best) { this.jeCross = best; this.post('je-cruz', best.x, best.z, 2.4); north.site('jardines-cruz', best.x, best.z, 10, () => this.jeCrossM(best)); }
      if (J) {
        const px = -J.uz, pz = J.ux, d = J.w / 2 + 1.6;
        for (const s of [-1, 1]) this.post('je-pilar' + s, J.x + px * d * s, J.z + pz * d * s, 2);
        // capilla a un lado de la entrada
        const s0 = pointIn(J.x + J.ux * 32 + px * (d + 14), J.z + J.uz * 32 + pz * (d + 14), p) ? 1 : -1;
        this.jeChapel = { x: J.x + J.ux * 32 + px * (d + 14) * s0, z: J.z + J.uz * 32 + pz * (d + 14) * s0, a: Math.atan2(pz, px) };
        const C = this.jeChapel, ca = Math.cos(C.a), sa = Math.sin(C.a);
        const r = []; for (const [u, v] of [[-5, -8], [5, -8], [5, 8], [-5, 8]]) r.push(C.x + u * ca - v * sa, C.z + u * sa + v * ca);
        this.solidOnce('je-capilla', r);
        north.site('jardines-puerta', J.x, J.z, 40, () => this.jeGateM(J));
      }
      info('jardines', 'Jardines de Esperanza', 'El cementerio parque del norte: césped con lápidas planas en hileras, árboles, la capilla y la gran cruz blanca.', cx, cz, 320, { short: 'Jardines de Esperanza', big: true });
      lm.pos.jardines = lm.pos.jardinesdeesperanza = J ? [J.x - J.ux * 26, J.z - J.uz * 26] : [cx, cz];
    }
    // ---------- La Joya ----------
    if (N.joya) {
      const P = N.joya, px = -P.uz, pz = P.ux, d = P.w / 2 + 1.8;
      for (const s of [-1, 1]) this.post('joya' + s, P.x + px * d * s, P.z + pz * d * s, 2.6);
      info('lajoya', 'La Joya', 'La urbanización de La Aurora (Daule), al bajar el puente Guayaquil–Daule: el arco de su entrada por el Vial 8.', P.x, P.z, 60, { short: 'La Joya' });
      north.site('lajoya', P.x, P.z, 20, () => this.joya(P));
    }
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || this.w.mat.build : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  post(key, x, z, d) { const r = d / 2; this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]); }
  pack(g, b, bw, gl) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (bw && bw.idx.length) g.add(this.mesh(bw, true));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  block(bw, f, u0, u1, v0, v1, y0, y1, wall, roof, windows = true) {
    const r = this.h.ccw(f.rect(u0, u1, v0, v1));
    addPrism(bw, r, y0, y1, wall, roof, { windows });
    return r;
  }
  group(x, z) { const g = new THREE.Group(); g.position.y = heightAt(x, z); return g; }

  // mástil naval con verga y banderas de señales; la bandera del Ecuador al tope
  mast(b, x, z, H, a) {
    b.addGeometry(PRIM.cyl8, M(x, H / 2, z, 0.45, H, 0.45), '#f4f4f0');
    b.addGeometry(PRIM.box, M(x, H * 0.72, z, 9, 0.3, 0.3, -a), '#f4f4f0');
    b.addGeometry(PRIM.box, M(x, H * 0.86, z, 5, 0.25, 0.25, -a), '#f4f4f0');
    const ca = Math.cos(a), sa = Math.sin(a), SIG = ['#d0342c', '#f7d117', '#1f4fa0', '#ffffff', '#2f8a3c', '#f08a24'];
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
      const t = 4.2 - k * 0.85, x0 = x + ca * t * s, z0 = z + sa * t * s;
      obx(b, x0, H * 0.72 - 1.2 - k * 1.25, z0, 0.9, 0.9, 0.05, a + Math.PI / 2, SIG[(k + (s > 0 ? 3 : 0)) % SIG.length]);
    }
    b.addGeometry(PRIM.box, M(x, H + 0.3, z, 0.7, 0.3, 0.7), '#d6a531');
    // bandera del Ecuador al tope, hacia un lado
    const bands = [['#f7d117', 1.0], ['#1f4fa0', 0.5], ['#d0342c', 0.5]];
    let y = H - 0.3;
    for (const [c, t] of bands) { obx(b, x + ca * 1.7, y - t, z + sa * 1.7, 3, t, 0.06, a, c); y -= t; }
  }
  // ancla (monumento): mira hacia (nx, nz)
  anchor(b, x, z, s, a, col = '#2a2f36') {
    const ca = Math.cos(a), sa = Math.sin(a);
    b.addGeometry(PRIM.box, M(x, 0.3, z, 2.6 * s, 0.6, 2.6 * s, -a), '#b8b2a6');
    b.addGeometry(PRIM.box, M(x, 0.6 + 2.6 * s, z, 0.5 * s, 5.2 * s, 0.4 * s, -a), col);
    b.addGeometry(PRIM.box, M(x, 0.6 + 4.4 * s, z, 2.8 * s, 0.4 * s, 0.4 * s, -a), col);
    b.addGeometry(PRIM.cyl8, M(x, 0.6 + 5.6 * s, z, 1 * s, 0.25 * s, 1 * s, -a, Math.PI / 2), col);
    for (const k of [-1, 1]) {
      b.addGeometry(PRIM.box, M(x + ca * 1.1 * s * k, 0.6 + 0.9 * s, z + sa * 1.1 * s * k, 2.4 * s, 0.4 * s, 0.4 * s, -a, 0, -0.7 * k), col);
      b.addGeometry(PRIM.cone4, M(x + ca * 2.1 * s * k, 0.6 + 1.7 * s, z + sa * 2.1 * s * k, 0.7 * s, 1 * s, 0.4 * s, -a, 0, -0.5 * k), col);
    }
  }

  // ---------- Academia Naval Guayaquil ----------
  acadLayout() {
    const f = this.fr.academia, L = f.L, D = f.D;
    const back = [-L * 0.38, L * 0.38, -D / 2 + 8, -D / 2 + 21];
    const wing = [L * 0.22, L * 0.4, -D / 2 + 21, D * 0.12];
    const tower = [-4.5, 4.5, -D / 2 + 9, -D / 2 + 18];
    this.acad = { back, wing, tower };
    return { solids: [f.rect(...back), f.rect(...wing)] };
  }
  academia() {
    const f = this.fr.academia, h = this.h, g = this.group(f.cx, f.cz), b = new Builder(), bw = new Builder(), gl = new Builder();
    const { back, wing, tower } = this.acad, D = f.D, L = f.L;
    // pabellón principal blanco con franja azul marino
    this.block(bw, f, ...back, 0, 11, '#f4f6f8', '#8c949b');
    this.block(b, f, back[0] - 0.3, back[1] + 0.3, back[2] - 0.3, back[3] + 0.3, 11, 12.2, NAVY, '#8c949b', false);
    this.block(bw, f, ...wing, 0, 7.8, '#eef1f4', '#8c949b');
    this.block(b, f, wing[0] - 0.3, wing[1] + 0.3, wing[2] - 0.3, wing[3] + 0.3, 7.8, 8.8, NAVY, '#8c949b', false);
    // torre del reloj en el centro, con remate de faro
    this.block(b, f, ...tower, 12.2, 22, '#f8f9fa', '#8c949b', false);
    this.block(b, f, tower[0] - 0.4, tower[1] + 0.4, tower[2] - 0.4, tower[3] + 0.4, 22, 23, NAVY, NAVY, false);
    const [tx, tz] = f.F(0, (tower[2] + tower[3]) / 2);
    b.addGeometry(PRIM.cyl8, M(tx, 24.5, tz, 3.4, 3, 3.4), '#f8f9fa');
    gl.addGeometry(PRIM.cyl8, M(tx, 24.6, tz, 3.5, 1.4, 3.5), '#fff3c4');
    b.addGeometry(PRIM.cone8, M(tx, 27, tz, 4.4, 2.4, 4.4), '#c0281c');
    const [kx, kz] = f.F(0, tower[3] + 0.08);
    b.addGeometry(PRIM.cyl16, M(kx, 18.5, kz, 4, 0.2, 4, -f.a, Math.PI / 2), '#20262e');
    gl.addGeometry(PRIM.cyl16, M(kx + f.nx * 0.08, 18.5, kz + f.nz * 0.08, 3.4, 0.2, 3.4, -f.a, Math.PI / 2), '#fdf6e0');
    for (const [len, rot] of [[1.4, 0], [1, 1.9]]) b.addGeometry(PRIM.box, M(kx + f.nx * 0.25, 18.5, kz + f.nz * 0.25, 0.16, len, 0.08, -f.a, 0, rot), '#20262e');
    // portal de entrada techado con columnas
    const [ex, ez] = f.F(0, back[3] + 2.5);
    obx(b, ex, 4.2, ez, 12, 0.6, 5, f.a, '#f4f6f8');
    for (const s of [-1, 1]) { const [cx, cz] = f.F(s * 5.4, back[3] + 4.6); b.addGeometry(PRIM.cyl8, M(cx, 2.1, cz, 0.6, 4.2, 0.6), '#f8f9fa'); }
    g.add(h.put(h.sign('ACADEMIA NAVAL GUAYAQUIL', 18, 1.6, { bg: NAVY, fg: '#f2d36b' }), ...P3(f.F(0, back[3] + 0.12), 9.3), f.nx, f.nz));
    // plaza de formación con el mástil de señales y el ancla
    const pv0 = back[3] + 7, pv1 = Math.min(D / 2 - 10, pv0 + 34);
    this.block(b, f, -L * 0.18, L * 0.18, pv0, pv1, 0, 0.08, '#c9ccd0', '#c9ccd0', false);
    const [mx, mz] = f.F(0, (pv0 + pv1) / 2);
    this.mast(b, mx, mz, 17, f.a);
    const [ax, az] = f.F(0, pv1 + 4);
    this.anchor(b, ax, az, 0.9, f.a);
    for (const s of [-1, 1]) flag(b, ...f.F(s * L * 0.14, pv1 + 2), 9, f.nx, f.nz, s < 0 ? 'ec' : 'gye');
    // cancha y palmeras
    const cu = -L * 0.3, cv = (pv0 + pv1) / 2;
    if (cv + 9 < D / 2 && cu - 8 > -L / 2) {
      this.block(b, f, cu - 7, cu + 7, cv - 12, cv + 12, 0, 0.1, '#2f7a9a', '#2f7a9a', false);
      for (const v of [-11.6, 0, 11.6]) obx(b, ...P3(f.F(cu, cv + v), 0.11), 14, 0.02, 0.18, f.a, '#ffffff');
    }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) palm(b, ...f.F(s * L * 0.24, pv0 + k * 10), 0.9);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Liceo Naval ----------
  liceoLayout() {
    const f = this.fr.liceo, L = f.L, D = f.D;
    const back = [-L / 2 + 6, L / 2 - 6, -D / 2 + 5, -D / 2 + 17];
    const wing = [L / 2 - 18, L / 2 - 6, -D / 2 + 17, D / 2 - 15];
    this.lic = { back, wing };
    // cerca perimetral con la puerta al centro del frente
    const fence = [], c = [f.F(-L / 2, -D / 2), f.F(L / 2, -D / 2), f.F(L / 2, D / 2), f.F(-L / 2, D / 2)];
    fence.push([...c[0], ...c[1]], [...c[1], ...c[2]], [...c[3], ...c[0]]);
    const [gx0, gz0] = f.F(-6, D / 2), [gx1, gz1] = f.F(6, D / 2);
    fence.push([...c[2], gx1, gz1], [gx0, gz0, ...c[3]]);
    this.lic.fence = fence;
    return { solids: [f.rect(...back), f.rect(...wing)], fence };
  }
  liceo() {
    const f = this.fr.liceo, h = this.h, g = this.group(f.cx, f.cz), b = new Builder(), bw = new Builder(), gl = new Builder();
    const { back, wing, fence } = this.lic, L = f.L, D = f.D;
    // patio y canchas
    this.block(b, f, -L / 2 + 1, L / 2 - 1, -D / 2 + 1, D / 2 - 1, 0, 0.05, '#c3c6c9', '#c3c6c9', false);
    this.block(bw, f, ...back, 0, 10.5, '#f2efe6', '#8c949b');
    this.block(b, f, back[0] - 0.3, back[1] + 0.3, back[2] - 0.3, back[3] + 0.3, 10.5, 11.6, NAVY, '#8c949b', false);
    this.block(bw, f, ...wing, 0, 7.5, '#f2efe6', '#8c949b');
    this.block(b, f, wing[0] - 0.3, wing[1] + 0.3, wing[2] - 0.3, wing[3] + 0.3, 7.5, 8.5, NAVY, '#8c949b', false);
    g.add(h.put(h.sign('LICEO NAVAL', 12, 1.6, { bg: NAVY, fg: '#f2d36b', sub: 'CMDTE. RAFAEL MORÁN VALVERDE' }), ...P3(f.F(-6, back[3] + 0.12), 8.2), f.nx, f.nz));
    const cu = -L / 2 + 20, cv = 6;
    this.block(b, f, cu - 12, cu + 12, cv - 7, cv + 7, 0.05, 0.12, '#3d7f4a', '#3d7f4a', false);
    obx(b, ...P3(f.F(cu, cv), 0.13), 0.18, 0.02, 14, f.a, '#ffffff');
    for (const s of [-1, 1]) obx(b, ...P3(f.F(cu + s * 11.5, cv), 0.12), 0.3, 2.4, 3.6, f.a, '#ffffff');
    const [mx, mz] = f.F(10, 4);
    this.mast(b, mx, mz, 15, f.a);
    this.anchor(b, ...f.F(10, D / 2 - 9), 0.6, f.a);
    // cerca: muro bajo blanco con rejas azules
    for (const s of fence) {
      const len = Math.hypot(s[2] - s[0], s[3] - s[1]), a = Math.atan2(s[3] - s[1], s[2] - s[0]), x = (s[0] + s[2]) / 2, z = (s[1] + s[3]) / 2;
      obx(b, x, 0, z, len, 0.9, 0.35, a, '#f2efe6');
      obx(b, x, 0.9, z, len, 1.4, 0.06, a, NAVY);
      obx(b, x, 2.3, z, len, 0.12, 0.14, a, NAVY);
    }
    // portada con el ancla
    const [px, pz] = f.F(0, D / 2);
    for (const s of [-1, 1]) { const [qx, qz] = f.F(s * 6.8, D / 2); obx(b, qx, 0, qz, 1.6, 5.2, 1.6, f.a, '#f2efe6'); gl.addGeometry(PRIM.sphere, M(qx, 5.6, qz, 0.6, 0.7, 0.6), '#fff2c8'); }
    obx(b, px, 4.4, pz, 15.2, 1.4, 1, f.a, NAVY);
    twoSided(g, h, 'LICEO NAVAL', 11, 1.1, { bg: NAVY, fg: '#f2d36b' }, px, 5.1, pz, f.nx, f.nz, 0.55);
    for (const s of [-1, 1]) palm(b, ...f.F(s * 10, D / 2 - 4), 0.85);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Colegio Teniente Hugo Ortiz ----------
  hugo() {
    const f = this.fr.hugo, h = this.h, N = this.N, g = this.group(f.cx, f.cz), b = new Builder(), bw = new Builder(), gl = new Builder();
    const COLS = ['#f3ead2', '#e9eef3', '#f1e3c4', '#eef0e6'];
    let big = null;
    (N.hugoBlds || []).forEach((r0, i) => {
      const r = this.h.ccw(r0.slice()), ob = orientedBox(r), A = ob.L * ob.Wd;
      const H = A < 150 ? 4 : A < 600 ? 7.4 : 10.6;
      addPrism(bw, r, 0, H, COLS[i % COLS.length], '#9aa1a8');
      addPrism(b, shrink(r, 1.01), H, H + 0.8, i % 3 ? '#2a5ea8' : '#c0392b', '#9aa1a8', { windows: false });
      if (!big || A > big.A) big = { A, ob, H };
    });
    if (N.hugoPool) addPrism(b, this.h.ccw(N.hugoPool.slice()), 0, 0.08, '#2a9bd1', '#3ab3e6', { windows: false });
    if (N.hugoPitch) addPrism(b, this.h.ccw(N.hugoPitch.slice()), 0, 0.06, '#3f8a46', '#3f8a46', { windows: false });
    // letrero en el pabellón más grande, del lado de la calle
    if (big) {
      const ob = big.ob; let nx = -ob.uz, nz = ob.ux;
      if (nx * f.nx + nz * f.nz < 0) { nx = -nx; nz = -nz; }
      g.add(h.put(h.sign('UNIDAD EDUCATIVA TENIENTE HUGO ORTIZ', Math.min(ob.L * 0.8, 24), 1.4, { bg: '#2a5ea8', fg: '#ffffff' }), ob.cx + nx * (ob.Wd / 2 + 0.15), big.H - 1.4, ob.cz + nz * (ob.Wd / 2 + 0.15), nx, nz));
    }
    // busto del Teniente Hugo Ortiz y la bandera, cerca de la entrada
    for (let d = 14; d < f.D / 2; d += 4) {
      const [x, z] = f.F(0, f.D / 2 - d);
      if (!pointIn(x, z, N.hugo) || this.w.blocked(x, z, 4)) continue;
      b.addGeometry(PRIM.box, M(x, 1, z, 1.6, 2, 1.6, -f.a), '#d8d2c4');
      b.addGeometry(PRIM.box, M(x, 2.5, z, 1.1, 1, 0.7, -f.a), '#6e5a3a');
      b.addGeometry(PRIM.sphere, M(x, 3.4, z, 0.75, 0.9, 0.75), '#6e5a3a');
      b.addGeometry(PRIM.cyl8, M(x, 3.9, z, 0.8, 0.3, 0.8), '#4a5a3a');
      g.add(h.put(h.sign('TNTE. HUGO ORTIZ', 1.5, 0.35, { bg: '#2a2a2a', fg: '#e8d29a' }), ...P3(f.F(0, f.D / 2 - d + 0.82), 1.3), f.nx, f.nz));
      flag(b, ...f.F(4, f.D / 2 - d), 10, f.nx, f.nz, 'ec');
      break;
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Taurus Gym ----------
  taurus(i) {
    const f = this.fr['taurus' + i], h = this.h, g = this.group(f.cx, f.cz), b = new Builder(), bw = new Builder(), gl = new Builder();
    const L = f.L, D = f.D, H = 8.5;
    this.block(b, f, -L / 2, L / 2, -D / 2, D / 2 - 1.5, 0, H, '#1d1f22', '#55595e', false);
    // fachada de vidrio con el interior encendido
    this.block(bw, f, -L / 2 + 1, L / 2 - 1, D / 2 - 1.6, D / 2 - 0.2, 0.3, H - 1.6, '#3b4a55', '#55595e');
    obx(gl, ...P3(f.F(0, D / 2 - 1.7), 0.6), L - 3, H - 2.8, 0.05, f.a, '#fff0d8');
    // franja roja y letrero con el toro
    obx(b, ...P3(f.F(0, D / 2 - 0.1), H - 1.6), L, 0.45, 0.3, f.a, '#d0221c');
    const sw = Math.min(L * 0.55, 14), [sx, sz] = f.F(-L * 0.12, D / 2 + 0.1);
    g.add(h.put(h.sign('TAURUS', sw, 2, { bg: '#111111', fg: '#e3261d', sub: 'GYM' }), sx, H + 0.4, sz, f.nx, f.nz));
    // el toro: cabeza roja con dos cuernos (logo original)
    const [lx, lz] = f.F(sw / 2 + 0.4 - L * 0.12 + 1.6, D / 2 + 0.2), tx = f.tx, tz = f.tz;
    b.addGeometry(PRIM.cyl12, M(lx, H + 0.4, lz, 2.6, 0.2, 2.6, -f.a, Math.PI / 2), '#111111');
    b.addGeometry(PRIM.box, M(lx + f.nx * 0.15, H + 0.2, lz + f.nz * 0.15, 1, 1.2, 0.2, -f.a), '#e3261d');
    for (const s of [-1, 1]) b.addGeometry(PRIM.cone8, M(lx + f.nx * 0.15 + tx * 0.75 * s, H + 1, lz + f.nz * 0.15 + tz * 0.75 * s, 0.35, 1.2, 0.2, -f.a, 0, -0.9 * s), '#f4f4f0');
    gl.addGeometry(PRIM.box, M(lx + f.nx * 0.2, H + 0.25, lz + f.nz * 0.2, 0.8, 0.12, 0.05, -f.a), '#ffefe0');
    // máquinas y pesas tras el vidrio
    for (let u = -L / 2 + 3; u < L / 2 - 2; u += 3.2) {
      const [mx, mz] = f.F(u, D / 2 - 4);
      obx(b, mx, 0.3, mz, 1.4, 1.4, 2, f.a, '#2b2e33');
      obx(b, mx, 1.7, mz, 1.6, 0.18, 0.3, f.a, '#d0221c');
    }
    for (const s of [-1, 1]) { const [px, pz] = f.F(s * (L / 2 - 1.5), D / 2 + 3); b.addGeometry(PRIM.cyl8, M(px, 0.45, pz, 0.6, 0.9, 0.6), '#e3261d'); }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Corporal Gym ----------
  corporal() {
    const f = this.fr.corporal, h = this.h, g = this.group(f.cx, f.cz), b = new Builder(), bw = new Builder(), gl = new Builder();
    const L = f.L, D = f.D;
    // planta baja: sala de exhibición de autos con vidrio
    this.block(b, f, -L / 2, L / 2, -D / 2, D / 2 - 2, 0, 5.5, '#d9dde1', '#8c949b', false);
    this.block(bw, f, -L / 2 + 0.6, L / 2 - 0.6, D / 2 - 2.4, D / 2 - 0.4, 0.2, 5.2, '#7fa6bf', '#8c949b');
    obx(gl, ...P3(f.F(0, D / 2 - 2.5), 0.4), L - 2, 4.2, 0.05, f.a, '#f4f8ff');
    for (let u = -L / 2 + 4; u < L / 2 - 3; u += 6.5) parkSlot(...f.F(u, D / 2 - 6), f.a + 0.4, { show: true, owner: b }); // en la vitrina: se ven, no se sacan
    // piso de arriba: el gimnasio, fachada oscura con vidrio y luces
    this.block(b, f, -L / 2, L / 2, -D / 2, D / 2 - 1, 5.5, 11.5, '#24272b', '#55595e', false);
    this.block(bw, f, -L / 2 + 0.8, L / 2 - 0.8, D / 2 - 1.3, D / 2 - 0.5, 6.2, 10.6, '#30404a', '#55595e');
    obx(gl, ...P3(f.F(0, D / 2 - 1.4), 6.4), L - 2, 4, 0.05, f.a, '#ffd9a8');
    obx(b, ...P3(f.F(0, D / 2 - 0.2), 5.5), L + 0.4, 0.5, 1.2, f.a, '#f2b705');
    g.add(h.put(h.sign('CORPORAL GYM', Math.min(L * 0.7, 18), 2, { bg: '#111111', fg: '#f2b705' }), ...P3(f.F(0, D / 2 + 0.05), 12.8), f.nx, f.nz));
    return this.pack(g, b, bw, gl);
  }

  // ---------- Bloques de Apanor: departamentos de cuatro pisos ----------
  apanor() {
    const N = this.N, h = this.h, [x0, z0] = ringCentroid(N.apanor), g = this.group(x0, z0), b = new Builder(), bw = new Builder(), gl = new Builder();
    const COLS = ['#e9dcc0', '#d9e3dc', '#efe1cf', '#e3d6e0', '#dfe6ee'], CLOTH = ['#d0342c', '#2f6db5', '#f6d04d', '#ffffff', '#3bb273'];
    const R = rng(77);
    N.apanorBlocks.forEach((r0, i) => {
      const r = this.h.ccw(r0.slice()), ob = orientedBox(r), a = ob.angle, H = 11.6;
      addPrism(bw, r, 0, H, COLS[i % COLS.length], '#a8a49a');
      addPrism(b, shrink(r, 1.02), H, H + 0.6, '#cfc8b8', '#a8a49a', { windows: false });
      const nx = -ob.uz, nz = ob.ux, P = (u, v) => [ob.cx + u * ob.ux + v * nx, ob.cz + u * ob.uz + v * nz];
      // caja de escaleras al centro, tanques de agua en el techo y ropa tendida en los balcones
      obx3(b, P(0, ob.Wd / 2 + 1.2), 0, 3.4, H + 1.6, 2.4, a, '#cfc8b8');
      for (let y = 2.9; y < H; y += 2.9) obx3(gl, P(0, ob.Wd / 2 + 2.45), y - 1.6, 1.2, 1.1, 0.05, a, '#fff1c8');
      for (const s of [-1, 1]) { const [tx, tz] = P(s * ob.L * 0.3, 0); b.addGeometry(PRIM.cyl8, M(tx, H + 1.4, tz, 1.6, 1.6, 1.6), '#3a3f44'); }
      for (const side of [-1, 1]) for (let fl = 1; fl < 4; fl++) for (const s of [-1, 1]) {
        if (R() < 0.45) continue;
        const [cx, cz] = P(s * ob.L * 0.28, side * (ob.Wd / 2 + 0.6));
        obx(b, cx, fl * 2.9 - 0.2, cz, 4.2, 0.15, 1.2, a, '#bdb6a6');
        obx(b, cx, fl * 2.9 + 0.2, cz, 4.2, 0.9, 0.05, a, '#8a8f94');
        for (let k = 0; k < 3; k++) obx(b, cx + ob.ux * (k - 1) * 1.2 + nx * side * 0.35, fl * 2.9 + 0.9, cz + ob.uz * (k - 1) * 1.2 + nz * side * 0.35, 0.8, 0.7, 0.04, a, CLOTH[Math.floor(R() * CLOTH.length)]);
      }
      if (i === 0) twoSided(g, h, 'BLOQUES APANOR', Math.min(ob.L * 0.6, 12), 1.2, { bg: '#7a5a3a', fg: '#f6ecd6' }, ...P3(P(0, 0), H + 1.8), nx, nz, ob.Wd / 2 + 0.2);
    });
    // carros estacionados entre los bloques
    const [ux, uz] = N.apanorAxis || [1, 0], a = Math.atan2(uz, ux), p = N.apanor;
    for (let k = 0, t = 0; k < 10 && t < 200; t++) {
      const x = x0 + (R() - 0.5) * 220, z = z0 + (R() - 0.5) * 220;
      if (!pointIn(x, z, p) || this.w.blocked(x, z, 3)) continue;
      parkedCar(b, x, z, a + (R() < 0.5 ? 0 : Math.PI), ['#c0392b', '#f4f4f0', '#2c3e50', '#7f8c8d', '#1f5fa8'][k % 5]);
      k++;
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- City Mall ----------
  cityMall() {
    const f = this.fr.cityMall, h = this.h, g = this.group(f.cx, f.cz), b = new Builder(), bw = new Builder(), gl = new Builder();
    const m = this.mallBox, u0 = -m.L / 2, u1 = m.L / 2, v0 = m.dv - m.D / 2, v1 = m.dv + m.D / 2;
    this.block(b, f, u0, u1, v0, v1, 0, 15, '#ece6da', '#b9b6ae', false);
    this.block(b, f, u0 - 0.4, u1 + 0.4, v0 - 0.4, v1 + 0.4, 15, 16.2, '#c0392b', '#b9b6ae', false);
    // franja de vitrinas abajo y el atrio de vidrio en la entrada
    this.block(bw, f, u0 + 1, u1 - 1, v1 - 0.2, v1 + 0.3, 0.4, 5.6, '#5f8ea8', '#b9b6ae');
    obx(gl, ...P3(f.F(0, v1 + 0.35), 0.6), m.L - 4, 4.6, 0.05, f.a, '#fff1d6');
    const [ax, az] = f.F(0, v1);
    b.addGeometry(PRIM.cyl16, M(ax, 9.5, az, 22, 19, 22), '#e3ddd0');
    const atr = new Builder();
    atr.addGeometry(PRIM.cyl16, M(ax, 9.8, az, 22.4, 18.6, 22.4), '#6fa3bf');
    g.add(this.mesh(atr, true));
    b.addGeometry(PRIM.hemi, M(ax, 19, az, 22, 7, 22), '#8fc1d8');
    gl.addGeometry(PRIM.cyl16, M(ax, 19.2, az, 22.6, 0.6, 22.6), '#ffe9b0');
    g.add(h.put(h.sign('CITY MALL', 20, 3.4, { bg: '#c0392b', fg: '#ffffff' }), ...P3(f.F(0, v1 + 11.5), 14.5), f.nx, f.nz));
    // rampa al parqueo del techo en un costado
    const [rx, rz] = f.F(u1 + 3.5, (v0 + v1) / 2);
    if (pointIn(rx, rz, this.N.cityMall)) b.addGeometry(PRIM.box, M(rx, 7.6, rz, 6, 0.6, m.D * 0.7, -f.a, 0.36), '#a9a59c');
    for (let k = 0; k < 14; k++) parkedCar(b, ...f.F(u0 + 6 + ((m.L - 12) * k) / 13, v0 + m.D * 0.35), f.a + Math.PI / 2, ['#c0392b', '#f4f4f0', '#2c3e50', '#7f8c8d', '#1f5fa8'][k % 5]);
    // parqueo de adelante
    const R = rng(33), p = this.N.cityMall;
    for (let k = 0, t = 0; k < 26 && t < 300; t++) {
      const x = f.cx + (R() - 0.5) * f.L, z = f.cz + (R() - 0.5) * f.D;
      const u = (x - f.cx) * f.tx + (z - f.cz) * f.tz, v = (x - f.cx) * f.nx + (z - f.cz) * f.nz;
      if (!pointIn(x, z, p) || (u > u0 - 3 && u < u1 + 3 && v > v0 - 3 && v < v1 + 14) || this.w.blocked(x, z, 3)) continue;
      parkedCar(b, x, z, f.a + (R() < 0.5 ? 0 : Math.PI / 2), ['#c0392b', '#f4f4f0', '#2c3e50', '#7f8c8d', '#1f5fa8', '#d4ac0d'][k % 6]);
      k++;
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- City Office ----------
  cityOffice() {
    const f0 = this.offices[0], h = this.h, g = this.group(f0.cx, f0.cz), b = new Builder(), bw = new Builder(), gl = new Builder();
    this.offices.forEach((f, i) => {
      const L = f.L, D = f.D, Ht = i === 0 ? 62 : 48;
      this.block(bw, f, -L / 2 + 1, L / 2 - 1, -D / 2 + 1, D / 2 - 1, 0, 9, '#9fb8c6', '#c9ced2');
      const tl = Math.min(L - 8, 36), td = Math.min(D - 8, 26);
      this.block(bw, f, -tl / 2, tl / 2, -td / 2, td / 2, 9, Ht, '#2f6f9a', '#9aa4ab');
      for (let y = 9 + 3.6; y < Ht; y += 3.6) this.block(b, f, -tl / 2 - 0.15, tl / 2 + 0.15, -td / 2 - 0.15, td / 2 + 0.15, y, y + 0.22, '#dfe6ea', '#c2c8cc', false);
      this.block(b, f, -tl / 2 + 2, tl / 2 - 2, -td / 2 + 2, td / 2 - 2, Ht, Ht + 4, '#eef2f4', '#c2c8cc', false);
      obx(gl, f.cx, Ht + 4, f.cz, tl - 4.4, 0.5, td - 4.4, f.a, '#7fe0ff');
      twoSided(g, h, 'CITY OFFICE', tl * 0.7, 2.4, { bg: '#16324f' }, ...P3(f.F(0, 0), Ht + 2), f.nx, f.nz, td / 2 - 1.9);
      const [ex, ez] = f.F(0, D / 2 + 1.5);
      obx(b, ex, 4, ez, 12, 0.4, 5, f.a, '#eef2f4');
      g.position.y = 0;
    });
    g.position.y = heightAt(f0.cx, f0.cz);
    return this.pack(g, b, bw, gl);
  }

  // ---------- Centro comercial La Rotonda ----------
  rotonda() {
    const f = this.fr.rotonda, h = this.h, g = this.group(f.cx, f.cz), b = new Builder(), bw = new Builder(), gl = new Builder();
    const R0 = this.rotR, cx = f.cx, cz = f.cz;
    const ring = (r, n = 24) => { const o = []; for (let k = 0; k < n; k++) { const a = (k / n) * TAU; o.push(cx + Math.cos(a) * r, cz + Math.sin(a) * r); } return o; };
    addPrism(bw, this.h.ccw(ring(R0)), 0, 5.6, '#e6eef2', '#b9b6ae');
    addPrism(b, this.h.ccw(ring(R0 + 0.6)), 5.6, 6.6, '#f08a24', '#b9b6ae', { windows: false });
    addPrism(bw, this.h.ccw(ring(R0 - 1)), 6.6, 11.5, '#d8e3e8', '#b9b6ae');
    addPrism(b, this.h.ccw(ring(R0 - 0.6)), 11.5, 12.4, '#f4f4f0', '#b9b6ae', { windows: false });
    // la cúpula de vidrio en el centro
    const dr = R0 * 0.42;
    b.addGeometry(PRIM.cyl16, M(cx, 13.4, cz, dr * 2, 2, dr * 2), '#f4f4f0');
    const glass = new Builder();
    glass.addGeometry(PRIM.hemi, M(cx, 14.4, cz, dr * 2, dr * 1.3, dr * 2), '#7fb6d1');
    g.add(this.mesh(glass, true));
    gl.addGeometry(PRIM.cyl16, M(cx, 14.5, cz, dr * 2.05, 0.4, dr * 2.05), '#ffe9b0');
    b.addGeometry(PRIM.cyl8, M(cx, 14.4 + dr * 1.3 + 1, cz, 0.3, 2, 0.3), '#d9dcdf');
    // la entrada hacia la calle
    const [ex, ez] = f.F(0, R0 + 2);
    obx(b, ex, 0, ez, 10, 7.5, 4, f.a, '#f4f4f0');
    obx(gl, ...P3(f.F(0, R0 + 4.05), 0.3), 6, 4, 0.05, f.a, '#fff1d6');
    g.add(h.put(h.sign('LA ROTONDA', 9, 1.6, { bg: '#f08a24', fg: '#ffffff', sub: 'CENTRO COMERCIAL' }), ...P3(f.F(0, R0 + 4.1), 6.2), f.nx, f.nz));
    // parqueo alrededor
    const p = this.N.rotonda;
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * TAU, r = R0 + 9;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!pointIn(x, z, p) || Math.hypot(x - ex, z - ez) < 9 || this.w.blocked(x, z, 2.5)) continue;
      parkedCar(b, x, z, a, ['#c0392b', '#f4f4f0', '#2c3e50', '#7f8c8d', '#1f5fa8', '#d4ac0d'][k % 6]);
    }
    return this.pack(g, b, bw, gl);
  }

  // ---------- Cementerio General: una cuadra de mausoleos y muros ----------
  cemTile(t) {
    const g = new THREE.Group(), b = new Builder(), bn = new Builder(), N = this.N, h = this.h;
    const [ux, uz] = N.cemAxis || [1, 0], a = Math.atan2(uz, ux), ca = Math.cos(a), sa = Math.sin(a);
    const R = rng(Math.round(t.tombs[0] || 1) * 31 + Math.round(t.tombs[1] || 1));
    const tb = t.tombs;
    for (let i = 0; i < tb.length; i += 3) {
      if (this.low && (i / 3) % 2) continue;
      const x = tb[i], z = tb[i + 1], type = tb[i + 2], y = heightAt(x, z) - 0.6;
      const col = WHITE[Math.floor(R() * WHITE.length)], ry = -a + (R() < 0.5 ? 0 : Math.PI);
      const W = 2.6 + R() * 1.2;
      if (type === 6) {
        // bóveda de nichos: bloque largo con nichos a ambos lados
        const L = 7.6, H = 4.4, D = 2.4;
        b.addGeometry(PRIM.box, M(x, y + H / 2, z, L, H, D, -a), '#efebe2');
        b.addGeometry(PRIM.box, M(x, y + H + 0.15, z, L + 0.4, 0.3, D + 0.5, -a), '#e2ddd2');
        for (const s of [-1, 1]) {
          const nx = -sa * s, nz = ca * s, ox = x + nx * (D / 2 + 0.02), oz = z + nz * (D / 2 + 0.02);
          face(bn, ox - ca * L / 2, oz - sa * L / 2, ox + ca * L / 2, oz + sa * L / 2, y + 0.8, y + H - 0.2, nx, nz);
        }
        continue;
      }
      if (type === 0 || type === 4) {
        // mausoleo con frontón (el 4, más grande y con columnas)
        const big = type === 4, Wd = big ? 4.6 : W, Hh = big ? 5.4 : 3.8;
        b.addGeometry(PRIM.box, M(x, y + 0.35, z, Wd + 0.8, 0.7, Wd + 1.2, ry), '#d8d2c4');
        b.addGeometry(PRIM.box, M(x, y + 0.7 + Hh / 2, z, Wd, Hh, Wd + 0.4, ry), col);
        b.addGeometry(GABLE, M(x, y + 0.7 + Hh, z, Wd + 0.4, 1.3, Wd + 0.8, ry + Math.PI / 2), col);
        // puerta oscura hacia el frente del mausoleo
        const nx = Math.sin(ry), nz = Math.cos(ry);
        b.addGeometry(PRIM.box, M(x + nx * ((Wd + 0.4) / 2 + 0.02), y + 0.7 + 1.2, z + nz * ((Wd + 0.4) / 2 + 0.02), Wd * 0.4, 2.4, 0.06, ry), '#4a4740');
        if (big) for (const s of [-1, 1]) b.addGeometry(PRIM.cyl8, M(x + nx * ((Wd + 0.4) / 2 + 0.6) + nz * s * Wd * 0.38, y + 0.7 + Hh / 2, z + nz * ((Wd + 0.4) / 2 + 0.6) - nx * s * Wd * 0.38, 0.5, Hh, 0.5), '#f8f6f1');
        const ty = y + 0.7 + Hh + 1.3;
        b.addGeometry(PRIM.box, M(x, ty + 0.7, z, 0.18, 1.4, 0.18), '#e8e4da');
        b.addGeometry(PRIM.box, M(x, ty + 0.95, z, 0.8, 0.16, 0.18, ry), '#e8e4da');
      } else if (type === 1) {
        // mausoleo de cúpula
        b.addGeometry(PRIM.box, M(x, y + 0.35, z, W + 1, 0.7, W + 1, ry), '#d8d2c4');
        b.addGeometry(PRIM.box, M(x, y + 0.7 + 1.8, z, W, 3.6, W, ry), col);
        b.addGeometry(PRIM.cyl8, M(x, y + 4.6, z, W * 0.86, 1, W * 0.86), col);
        b.addGeometry(PRIM.hemi, M(x, y + 5.1, z, W * 0.82, W * 0.6, W * 0.82), R() < 0.3 ? '#9fb3b0' : col);
        b.addGeometry(PRIM.box, M(x, y + 5.3 + W * 0.3 + 0.6, z, 0.16, 1.2, 0.16), '#e8e4da');
      } else if (type === 2) {
        // tumba alta escalonada con cruz
        b.addGeometry(PRIM.box, M(x, y + 0.5, z, 2.8, 1, 3.4, ry), '#d8d2c4');
        b.addGeometry(PRIM.box, M(x, y + 1.8, z, 2, 1.6, 2.6, ry), col);
        b.addGeometry(PRIM.box, M(x, y + 3.1, z, 1.2, 1, 1.6, ry), col);
        b.addGeometry(PRIM.box, M(x, y + 4.6, z, 0.25, 2, 0.25), col);
        b.addGeometry(PRIM.box, M(x, y + 5, z, 1.2, 0.25, 0.25, ry), col);
      } else if (type === 3) {
        // ángel sobre pedestal
        b.addGeometry(PRIM.box, M(x, y + 0.4, z, 2.6, 0.8, 3, ry), '#d8d2c4');
        b.addGeometry(PRIM.box, M(x, y + 1.9, z, 1.5, 2.2, 1.5, ry), col);
        figure(b, x, y + 3, z, -ry, 1.05, '#f8f6f1');
        for (const s of [-1, 1]) b.addGeometry(PRIM.box, M(x, y + 4.6, z, 0.12, 1.6, 0.9, ry + s * 0.5, 0, s * 0.3), '#f8f6f1');
      } else {
        // obelisco
        b.addGeometry(PRIM.box, M(x, y + 0.5, z, 2.2, 1, 2.2, ry), '#d8d2c4');
        b.addGeometry(PRIM.box, M(x, y + 1.6, z, 1.4, 1.2, 1.4, ry), col);
        b.addGeometry(PRIM.cone4, M(x, y + 5.2, z, 1.3, 6, 1.3, ry + Math.PI / 4), col);
      }
      // ciprés de vez en cuando
      if (R() < 0.12) { const s = 3.4; b.addGeometry(PRIM.cone8, M(x + ca * s, y + 0.6 + 3.5, z + sa * s, 1.6, 7, 1.6), '#2f5a32'); b.addGeometry(PRIM.cyl6, M(x + ca * s, y + 0.8, z + sa * s, 0.3, 1.6, 0.3), '#5a4632'); }
    }
    // muros perimetrales de bóvedas: blancos por fuera, con nichos hacia adentro
    const p = N.cemGeneral;
    for (const s of t.walls) {
      const L = Math.hypot(s[2] - s[0], s[3] - s[1]), ex = (s[2] - s[0]) / L, ez = (s[3] - s[1]) / L;
      let nx = -ez, nz = ex;
      const mx = (s[0] + s[2]) / 2, mz = (s[1] + s[3]) / 2;
      if (!pointIn(mx + nx * 3, mz + nz * 3, p)) { nx = -nx; nz = -nz; }
      const n = Math.max(1, Math.ceil(L / 10));
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * L, t1 = ((k + 1) / n) * L, cx = s[0] + ex * (t0 + t1) / 2, cz = s[1] + ez * (t0 + t1) / 2;
        const y = heightAt(cx, cz) - 0.5, H = 4.8;
        obx(b, cx, y, cz, t1 - t0 + 0.05, H, 1.2, Math.atan2(ez, ex), '#f3efe6');
        obx(b, cx, y + H, cz, t1 - t0 + 0.05, 0.3, 1.6, Math.atan2(ez, ex), '#e2ddd2');
        const ox = nx * 0.62, oz = nz * 0.62;
        face(bn, s[0] + ex * t0 + ox, s[1] + ez * t0 + oz, s[0] + ex * t1 + ox, s[1] + ez * t1 + oz, y + 0.9, y + H - 0.2, nx, nz);
      }
    }
    if (b.idx.length) g.add(this.mesh(b));
    if (bn.idx.length) g.add(this.north.mesh(bn, getNicheMat()));
    void h;
    return g;
  }
  // la portada principal: arco neoclásico con columnas, frontón y el nombre
  cemGate(G) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), h = this.h;
    const y = heightAt(G.x, G.z), a = Math.atan2(G.uz, G.ux), ox = -G.nx, oz = -G.nz; // (ox, oz): hacia la calle
    const P = (u, v) => [G.x + G.ux * u + ox * v, G.z + G.uz * u + oz * v];
    const W = '#f4f1ea', S = '#e3ddd0';
    g.position.y = y;
    // pilares, columnas pareadas y alas laterales
    for (const s of [-1, 1]) {
      obx3(b, P(s * 6.2, 0), 0, 3.4, 11, 3.4, a, W);
      for (const k of [4.6, 7.8]) b.addGeometry(PRIM.cyl12, M(...P3(P(s * k, 2.4), 5.2), 1.1, 10.4, 1.1), '#f8f6f1');
      for (const k of [4.6, 7.8]) { obx3(b, P(s * k, 2.4), 0, 1.6, 0.6, 1.6, a, S); obx3(b, P(s * k, 2.4), 10.2, 1.5, 0.5, 1.5, a, S); }
      obx3(b, P(s * 13, 0), 0, 10, 7, 2.6, a, W);
      obx3(b, P(s * 13, 0), 7, 10.6, 0.6, 3, a, S);
      for (const k of [10, 16]) obx3(b, P(s * k, 1.4), 0.6, 1, 5.6, 0.3, a, S);
      // ángel sobre cada ala
      { const [qx, qz] = P(s * 13, 0); figure(b, qx, 7.6, qz, a + Math.PI / 2, 1.2, '#f8f6f1'); }
    }
    // arco y entablamento
    obx3(b, P(0, 0), 8.4, 9.2, 2.6, 3, a, W);
    obx3(b, P(0, 1.2), 10.6, 19, 1.4, 5.6, a, S);
    obx3(b, P(0, 1.2), 12, 17.6, 1.6, 5, a, W);
    b.addGeometry(GABLE, M(...P3(P(0, 1.2), 13.6), 18.4, 3.6, 5.2, -a), W);
    b.addGeometry(PRIM.box, M(...P3(P(0, 1.2), 18.1), 0.35, 2.4, 0.35), S);
    b.addGeometry(PRIM.box, M(...P3(P(0, 1.2), 18.6), 1.4, 0.35, 0.35, -a), S);
    // reja de hierro abierta a medias
    for (const s of [-1, 1]) for (let k = 0; k < 8; k++) b.addGeometry(PRIM.box, M(...P3(P(s * (0.6 + k * 0.55), -0.2 - k * 0.35), 3.6), 0.08, 7.2, 0.08), '#2a2c2f');
    g.add(h.put(h.sign('CEMENTERIO GENERAL', 15, 1.4, { bg: '#f4f1ea', fg: '#3a3530', sub: 'JUNTA DE BENEFICENCIA DE GUAYAQUIL' }), ...P3(P(0, 3.75), 11.3), ox, oz));
    for (const s of [-1, 1]) gl.addGeometry(PRIM.sphere, M(...P3(P(s * 6.2, 1.9), 9), 0.6, 0.8, 0.6), '#fff2c8');
    // floristas en la vereda
    for (const s of [-1, 1]) {
      const [fx, fz] = P(s * 20, 6);
      obx(b, fx, 0, fz, 3, 0.9, 1.6, a, '#7a5a3a');
      for (let k = 0; k < 6; k++) b.addGeometry(PRIM.sphere, M(fx - G.ux * 1.2 + G.ux * k * 0.5, 1.1, fz - G.uz * 1.2 + G.uz * k * 0.5, 0.5, 0.5, 0.5), ['#e94b5b', '#f6d04d', '#ffffff', '#c46ad9'][k % 4]);
      obx(b, fx, 2.4, fz, 3.4, 0.12, 2, a, ['#e94b5b', '#2f6db5'][(s + 1) / 2]);
      for (const q of [-1, 1]) b.addGeometry(PRIM.box, M(fx + G.ux * 1.6 * q, 1.2, fz + G.uz * 1.6 * q, 0.08, 2.4, 0.08), '#5a5a5a');
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- Jardines de Esperanza: una parte del césped ----------
  jeTile(t) {
    const g = new THREE.Group(), b = new Builder(), N = this.N;
    const [ux, uz] = N.jeAxis || [1, 0], vx = -uz, vz = ux, CW = 20, CD = 14;
    const pos = [], nor = [], uv = [], idx = [];
    const c = t.cells;
    for (let i = 0; i < c.length; i += 2) {
      const x = c[i], z = c[i + 1], y = heightAt(x, z) + 0.06, base = pos.length / 3;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(x + ux * su * CW / 2 + vx * sv * CD / 2, y, z + uz * su * CW / 2 + vz * sv * CD / 2);
        nor.push(0, 1, 0);
        uv.push((su + 1) / 2 * (CW / 10), (sv + 1) / 2 * (CD / 10));
      }
      // la cara debe mirar hacia arriba
      const ax = ux * CW, az = uz * CW, bx = vx * CD, bz = vz * CD;
      if (az * bx - ax * bz >= 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
      // borde de concreto y una banca
      if (!this.low && (i / 2) % 3 === 0) bench(b, x + vx * (CD / 2 + 1.2), z + vz * (CD / 2 + 1.2), Math.atan2(uz, ux));
    }
    if (idx.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, getLawnMat());
      m.receiveShadow = !this.low;
      g.add(m);
    }
    const tr = t.trees;
    for (let i = 0; i < tr.length; i += 2) {
      if (this.low && (i / 2) % 2) continue;
      const x = tr[i], z = tr[i + 1], y = heightAt(x, z);
      if ((i / 2) % 3 === 2) palm(b, x, z, 0.9); else tree(b, x, z, 1 + ((i * 7) % 5) * 0.08, (i / 2) % 2 ? '#3f7d36' : '#4f8a3f');
      void y;
    }
    if (b.idx.length) g.add(this.mesh(b));
    return g;
  }
  jeCrossM(C) {
    const g = this.group(C.x, C.z), b = new Builder(), gl = new Builder(), a = Math.atan2((this.N.jeAxis || [1, 0])[1], (this.N.jeAxis || [1, 0])[0]);
    b.addGeometry(PRIM.cyl12, M(C.x, 0.3, C.z, 7, 0.6, 7), '#d8d2c4');
    b.addGeometry(PRIM.box, M(C.x, 1.2, C.z, 2.2, 1.2, 2.2, -a), '#e8e4da');
    b.addGeometry(PRIM.box, M(C.x, 7.8, C.z, 0.9, 12, 0.9, -a), '#f8f6f1');
    b.addGeometry(PRIM.box, M(C.x, 10.6, C.z, 5.4, 0.9, 0.9, -a), '#f8f6f1');
    gl.addGeometry(PRIM.cyl8, M(C.x, 0.65, C.z, 6.4, 0.1, 6.4), '#fff2c8');
    for (let k = 0; k < 8; k++) { const q = (k / 8) * TAU; b.addGeometry(PRIM.sphere, M(C.x + Math.cos(q) * 2.8, 0.85, C.z + Math.sin(q) * 2.8, 0.7, 0.6, 0.7), ['#e94b5b', '#f6d04d', '#ffffff', '#c46ad9'][k % 4]); }
    return this.pack(g, b, null, gl);
  }
  jeGateM(J) {
    const g = this.group(J.x, J.z), b = new Builder(), gl = new Builder(), h = this.h;
    const px = -J.uz, pz = J.ux, d = J.w / 2 + 1.6, a = Math.atan2(pz, px);
    for (const s of [-1, 1]) {
      const x = J.x + px * d * s, z = J.z + pz * d * s;
      b.addGeometry(PRIM.box, M(x, 3, z, 2, 6, 2, -a), '#e8e1d1');
      b.addGeometry(PRIM.box, M(x, 6.2, z, 2.4, 0.4, 2.4, -a), '#8a6a4a');
      gl.addGeometry(PRIM.sphere, M(x, 6.8, z, 0.5, 0.6, 0.5), '#fff2c8');
      obx(b, x + px * s * 6, 0, z + pz * s * 6, 10, 1.6, 0.5, a, '#e8e1d1');
      for (let k = 0; k < 4; k++) { const [hx, hz] = [x + px * s * (2.5 + k * 2.4) - J.ux * 1.2, z + pz * s * (2.5 + k * 2.4) - J.uz * 1.2]; b.addGeometry(PRIM.sphere, M(hx, 0.6, hz, 1.6, 1.2, 1.6), '#3f7d36'); }
    }
    obx(b, J.x, 6, J.z, d * 2 + 2.4, 1.1, 1, a, '#8a6a4a');
    twoSided(g, h, 'JARDINES DE ESPERANZA', d * 1.7, 0.95, { bg: '#3b5d3a', fg: '#f6ecd6' }, J.x, 6.55, J.z, -J.ux, -J.uz, 0.52);
    // capilla blanca con techo a dos aguas y cruz
    const C = this.jeChapel;
    if (C) {
      const lx = C.x - J.x, lz = C.z - J.z;
      const ca = Math.cos(C.a), sa = Math.sin(C.a);
      const P = (u, v) => [J.x + lx + u * ca - v * sa, J.z + lz + u * sa + v * ca];
      b.addGeometry(PRIM.box, M(...P3(P(0, 0), 3.4), 10, 6.8, 16, -C.a), '#f6f3ec');
      b.addGeometry(GABLE, M(...P3(P(0, 0), 6.8), 16.8, 4.6, 11, -C.a + Math.PI / 2), '#8a4a32');
      b.addGeometry(PRIM.box, M(...P3(P(0, -8.4), 6), 2.6, 12, 2.6, -C.a), '#f6f3ec');
      b.addGeometry(PRIM.cone4, M(...P3(P(0, -8.4), 13.4), 3.4, 2.8, 3.4, -C.a + Math.PI / 4), '#8a4a32');
      b.addGeometry(PRIM.box, M(...P3(P(0, -8.4), 16), 0.25, 2.2, 0.25), '#f8f6f1');
      b.addGeometry(PRIM.box, M(...P3(P(0, -8.4), 16.4), 1.2, 0.25, 0.25, -C.a), '#f8f6f1');
      for (const s of [-1, 1]) gl.addGeometry(PRIM.box, M(...P3(P(s * 5.05, 0), 3.6), 0.06, 3.4, 1.2, -C.a), ['#ffcf6b', '#7fb7ff'][(s + 1) / 2]);
    }
    return this.pack(g, b, null, gl);
  }

  // ---------- La Joya: el arco de entrada ----------
  joya(P) {
    const g = this.group(P.x, P.z), b = new Builder(), gl = new Builder(), h = this.h;
    const px = -P.uz, pz = P.ux, d = P.w / 2 + 1.8, a = Math.atan2(pz, px);
    for (const s of [-1, 1]) {
      const x = P.x + px * d * s, z = P.z + pz * d * s;
      b.addGeometry(PRIM.box, M(x, 3.6, z, 2.6, 7.2, 2.6, -a), '#e9e1cf');
      b.addGeometry(PRIM.box, M(x, 7.4, z, 3, 0.5, 3, -a), '#b08a4a');
      gl.addGeometry(PRIM.sphere, M(x, 8, z, 0.6, 0.7, 0.6), '#fff2c8');
      for (let k = 0; k < 3; k++) palm(b, x + px * s * (5 + k * 5), z + pz * s * (5 + k * 5), 0.9);
    }
    obx(b, P.x, 7.2, P.z, d * 2 + 3, 1.3, 1.2, a, '#e9e1cf');
    // el diamante del letrero (sin logo real: una gema estilizada)
    b.addGeometry(PRIM.cone4, M(P.x, 9.3, P.z, 1.6, 1.4, 1.6, -a + Math.PI / 4, Math.PI), '#4fb3c9');
    b.addGeometry(PRIM.cone4, M(P.x, 10.2, P.z, 1.6, 0.5, 1.6, -a + Math.PI / 4), '#7fd3e6');
    twoSided(g, h, 'LA JOYA', d * 1.4, 1.1, { bg: '#1f4f6b', fg: '#f6ecd6', sub: 'LA AURORA · DAULE' }, P.x, 7.85, P.z, P.ux, P.uz, 0.62);
    return this.pack(g, b, null, gl);
  }
}
