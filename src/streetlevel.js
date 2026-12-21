// Plantas bajas en relieve para la vista baja a pie: en las casas y edificios de fachada genérica
// (facades.js), del lado que mira a la calle, se agregan un zócalo, la losa o cornisa sobre la planta
// baja y, según el tipo de planta baja, pilastras (locales con lanfor), toldos (vitrinas), rejas sobre
// puertas y ventanas (casas) o columnas (soportal). Desde arriba no se notan, así que solo se arman cerca
// del jugador mientras se usa la vista baja, un cuadro de la ciudad por cuadro y de a poco.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { lookFor, zoneOf, tierOf, GROUND_H } from './facades.js';
import { nearestEdge, distToEdge } from './graph.js';

const TOLDO = ['#c0392b', '#1f6fb2', '#2e8b57', '#d68910', '#7d3c98', '#e5e1d8', '#b03a2e', '#117a65'];
const hash = (x, z, k) => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453) % 1;

// rejas: barrotes verticales con una platina arriba, abajo y al medio (textura con transparencia)
function rejaTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 128);
  g.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) g.fillRect(i * 16 + 6, 0, 4, 128);
  g.fillRect(0, 0, 64, 6); g.fillRect(0, 122, 64, 6); g.fillRect(0, 60, 64, 4);
  for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(i * 16 + 8, 34, 5, 0, Math.PI * 2); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class StreetLevel {
  constructor(scene, world, { lowSpec }) {
    this.world = world; this.lowSpec = lowSpec;
    this.recs = new Map();
    this.on = false;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.rejaMat = null;
    world.chunkHooks.push((d, group, box) => {
      if (box.gen && box.gen.length) this.recs.set(box.key, { group, gen: box.gen.slice(), built: null, x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2 });
    });
    this.tris = 0;
  }

  // amount: cuánto de vista baja hay (0 = de arriba)
  update(px, pz, amount) {
    const on = amount > 0.5;
    const R = this.lowSpec ? 230 : 330; // centro de un cuadro de 200 m: unos 90 o 190 m de fachadas armadas alrededor
    let budget = 1;
    this.tris = 0;
    for (const [key, r] of this.recs) {
      const ch = this.world.chunks.get(key);
      if (!ch || ch.group !== r.group) { this.recs.delete(key); continue; } // el cuadro se descargó
      const near = Math.hypot(r.x - px, r.z - pz) < R;
      if (on && near && !r.built && budget > 0) { budget--; this.build(r); }
      if (r.built) {
        const vis = on && near;
        for (const m of r.built) m.visible = vis;
        if (vis) this.tris += r.tris;
        // lejos y sin usarse: se suelta
        if (!near && Math.hypot(r.x - px, r.z - pz) > R + 200) this.drop(r);
      }
    }
  }

  drop(r) {
    for (const m of r.built) { r.group.remove(m); m.geometry.dispose(); }
    r.built = null;
  }

  build(r) {
    const w = this.world, b = new Builder(), rj = new Builder();
    const low = this.lowSpec;
    const c = new THREE.Color(), cd = new THREE.Color();
    for (const { b: bl, base, top, cx, cz } of r.gen) {
      const h = top - base;
      if (h < 2.8) continue;
      const sec = w.sectors ? w.sectors.at(cx, cz) : null;
      const zone = bl.lad ? 'popular' : zoneOf(sec);
      const look = lookFor(bl, h, cx, cz, zone, !!bl.s, bl.lad ? 'popular' : tierOf(sec, cx, cz, zone));
      const e = nearestEdge(cx, cz, 45, (e) => e.drive);
      if (!e) continue;
      const q = distToEdge(e, cx, cz), rx = q.px, rz = q.pz;
      const p = bl.p, n = p.length / 2;
      let area = 0;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
      const sgn = area >= 0 ? 1 : -1;
      const g = look.ground;
      const gh = Math.min(GROUND_H, h - 0.4);
      c.set(look.wall); cd.copy(c).multiplyScalar(0.62);
      const band = c.clone().multiplyScalar(0.86);
      let fronts = 0;
      for (let i = 0; i < n && fronts < 3; i++) {
        const ax = p[i * 2], az = p[i * 2 + 1], j = (i + 1) % n, bx = p[j * 2], bz = p[j * 2 + 1];
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 2.6) continue;
        const nx = (sgn * dz) / len, nz = (-sgn * dx) / len;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        const tx = rx - mx, tz = rz - mz, tl = Math.hypot(tx, tz) || 1;
        if ((tx * nx + tz * nz) / tl < 0.55) continue; // solo los lados que miran a la calle
        fronts++;
        const ry = Math.atan2(nx, nz), ux = dx / len, uz = dz / len;
        const at = (t, out) => [ax + ux * t + nx * out, az + uz * t + nz * out];
        // zócalo oscuro y la losa sobre la planta baja
        let [x, z] = at(len / 2, 0.06);
        b.addGeometry(PRIM.box, M(x, base + 0.22, z, len + 0.1, 0.44, 0.14, ry), cd);
        if (g < 4 && h > gh + 0.8) {
          [x, z] = at(len / 2, 0.16);
          b.addGeometry(PRIM.box, M(x, base + gh + 0.1, z, len + 0.3, 0.24, 0.34, ry), band);
        }
        if (g === 0 || (g === 3 && low)) {
          // pilastras entre locales
          const k = Math.max(1, Math.round(len / 3.6));
          for (let s = 0; s <= k; s++) { [x, z] = at((s / k) * len, 0.12); b.addGeometry(PRIM.box, M(x, base + gh / 2, z, 0.38, gh, 0.26, ry), band); }
        } else if (g === 3) {
          // soportal: columnas por delante, como en el centro
          const k = Math.max(1, Math.round(len / 3.6));
          for (let s = 0; s <= k; s++) {
            [x, z] = at(Math.min(len - 0.25, Math.max(0.25, (s / k) * len)), 0.32);
            b.addGeometry(PRIM.box, M(x, base + gh / 2, z, 0.42, gh, 0.42, ry), c);
            b.addGeometry(PRIM.box, M(x, base + gh - 0.2, z, 0.62, 0.22, 0.62, ry), band);
          }
        } else if (g === 1 && !bl.s && len < 40) {
          // toldo de lona sobre las vitrinas
          const col = TOLDO[Math.floor(hash(cx, cz, i) * TOLDO.length)];
          [x, z] = at(len / 2, 0.75);
          b.addGeometry(PRIM.box, M(x, base + gh - 0.55, z, len * 0.9, 0.1, 1.4, ry, 0.32), col);
          [x, z] = at(len / 2, 1.42);
          b.addGeometry(PRIM.box, M(x, base + gh - 0.95, z, len * 0.9, 0.32, 0.05, ry), col);
        } else if (g === 2) {
          // rejas sobre puertas y ventanas de la planta baja, a unos centímetros de la pared
          const y0 = base + 0.44, y1 = base + Math.min(gh - 0.5, 2.6), off = 0.2, m = Math.min(0.4, len * 0.1);
          const [x0, z0] = at(m, off), [x1, z1] = at(len - m, off);
          const tint = hash(cx, cz, 5) < 0.5 ? '#2b2f33' : hash(cx, cz, 6) < 0.5 ? '#f2f2ee' : '#5a6b52';
          c.set(tint);
          const v = rj.count, uL = (len - 2 * m) / 0.9;
          rj.vert(x0, y0, z0, nx, 0, nz, c, 0, 0); rj.vert(x1, y0, z1, nx, 0, nz, c, uL, 0);
          rj.vert(x1, y1, z1, nx, 0, nz, c, uL, 1); rj.vert(x0, y1, z0, nx, 0, nz, c, 0, 1);
          rj.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
          c.set(look.wall);
        }
      }
    }
    r.built = [];
    r.tris = 0;
    if (!b.empty) { const m = new THREE.Mesh(b.build(), this.mat); m.receiveShadow = !this.lowSpec; r.built.push(m); r.tris += b.idx.length / 3; }
    if (!rj.empty) {
      if (!this.rejaMat) this.rejaMat = new THREE.MeshLambertMaterial({ map: rejaTexture(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
      const m = new THREE.Mesh(rj.build(), this.rejaMat); r.built.push(m); r.tris += rj.idx.length / 3;
    }
    for (const m of r.built) { m.matrixAutoUpdate = false; m.visible = false; r.group.add(m); }
  }
}
