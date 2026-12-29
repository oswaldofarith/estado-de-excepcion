// Las bocas de los túneles con la cámara detrás del vehículo (vistacarro.js).
//
// El terreno no tiene hueco donde entra un túnel. Desde arriba se arregla dibujando el túnel encima de la ciudad, como
// con rayos X; desde atrás del carro eso taparía el cerro, los edificios y los otros carros. Aquí el hueco se hace al
// dibujar: primero va el túnel y después la ciudad, y sobre la zanja de la rampa hay una tapa que no se ve pero que no
// deja pintar el suelo. Así por la boca se ve la rampa que baja, y desde adentro se ve la calle al final.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { glowMat } from './fx.js';

const ALTO = 5.45; // del piso al techo
const CERCA = 130; // desde qué distancia de una boca se dibujan el túnel y la ciudad

export class BocasTunel {
  constructor(elevated, scene, capa, horizon) {
    this.elev = elevated; this.horizon = horizon; this.bocas = []; this.modo = 0; this.grupo = [];
    const pared = new THREE.Color('#d8d2c4'), concreto = new THREE.Color('#bdb8ae'), asfalto = new THREE.Color('#3c3f45'), techo = new THREE.Color('#4a4740');
    const b = new Builder(), bt = new Builder(), luz = new Builder(), tapa = new Builder(), piso = new Builder();
    for (const t of elevated.paths) {
      if (t.kind !== 't') continue;
      const S = elevated.samples(t, 0, t.L, 3), n = S.length, off = t.w / 2 + 0.8;
      const P = (q, o) => [q.x - q.tz * o, q.z + q.tx * o]; // o: hacia el lado izquierdo o el derecho
      for (const q of S) {
        q.y = elevated.yAt(t, q.s, q.x, q.z);
        q.g = [-off, 0, off].map((o) => heightAt(...P(q, o)));
        q.hay = Math.min(...q.g) - q.y > ALTO + 0.5; // el terreno ya da para el techo
      }
      let a = S.findIndex((q) => q.hay), z = n - 1;
      while (z >= 0 && !S[z].hay) z--;
      if (a < 0) { a = n; z = -1; }
      t.techoA = a < n ? S[a].s : Infinity; t.techoB = z >= 0 ? S[z].s : -Infinity;
      const cara = (bb, p, q, r, s, nx, ny, nz, c) => { const i = bb.count; for (const v of [p, q, r, s]) bb.vert(v[0], v[1], v[2], nx, ny, nz, c); bb.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
      for (let k = 0; k < n - 1; k++) {
        const A = S[k], B = S[k + 1], dentro = k >= a && k + 1 <= z;
        [-1, 1].forEach((sd, m) => { // paredes: adentro hasta el techo, en la zanja hasta el borde del suelo
          const [ax, az] = P(A, sd * off), [bx, bz] = P(B, sd * off), top = (q) => (dentro ? q.y + ALTO + 0.05 : Math.max(q.y + 0.1, q.g[m * 2] + 0.35));
          cara(b, [ax, A.y - 0.4, az], [bx, B.y - 0.4, bz], [bx, top(B), bz], [ax, top(A), az], sd * A.tz, 0, -sd * A.tx, pared);
        });
        const [a1, a2] = P(A, -off - 0.3), [a3, a4] = P(A, off + 0.3), [b1, b2] = P(B, -off - 0.3), [b3, b4] = P(B, off + 0.3);
        if (dentro) cara(bt, [a1, A.y + ALTO, a2], [b1, B.y + ALTO, b2], [b3, B.y + ALTO, b4], [a3, A.y + ALTO, a4], 0, -1, 0, techo);
        if (dentro && k % 4 === 0) for (const sd of [-1, 1]) { const [x, zz] = P(A, sd * (off - 0.15)); luz.addGeometry(PRIM.box, M(x, A.y + 4.6, zz, 1.6, 0.25, 0.3, Math.atan2(-A.tz, A.tx)), '#ffe9a8'); }
      }
      for (const [i, j, d] of [[0, Math.min(a, n - 1), 1], [n - 1, Math.max(z, 0), -1]]) {
        const O = S[i], J = S[j];
        this.bocas.push({ x: O.x, z: O.z, jx: J.x, jz: J.z });
        // el dintel: del techo hasta el suelo de encima
        if (J.hay) {
          const l = P(J, -off - 0.3), r = P(J, off + 0.3), y = J.y + ALTO;
          cara(b, [l[0], y, l[1]], [r[0], y, r[1]], [r[0], J.g[2] + 0.35, r[1]], [l[0], J.g[0] + 0.35, l[1]], -d * J.tx, 0, -d * J.tz, concreto);
        }
        // un poco de calzada antes de la boca, para que no quede una rendija en el borde
        const e = [O.x - d * O.tx * 4, O.z - d * O.tz * 4], ye = heightAt(e[0], e[1]) + 0.1, yo = O.y + 0.1;
        cara(piso, [e[0] - O.tz * off, ye, e[1] + O.tx * off], [e[0] + O.tz * off, ye, e[1] - O.tx * off], [O.x + O.tz * off, yo, O.z - O.tx * off], [O.x - O.tz * off, yo, O.z + O.tx * off], 0, 1, 0, asfalto);
        // la tapa que no se ve: un poco por encima del suelo y de lo que hay pintado en él
        const base = heightAt(O.x, O.z) + 0.13, R = S.slice(Math.min(i, j), Math.max(i, j) + 1), c0 = tapa.count;
        for (const q of R) for (const [m, o] of [[2, off], [1, 0], [0, -off]]) { const [x, zz] = P(q, o); tapa.vert(x, Math.max(q.g[m], base) + 0.3, zz, 0, 1, 0, pared); }
        for (let k = 0; k < R.length - 1; k++) for (const m of [0, 1]) { const v = c0 + k * 3 + m; tapa.idx.push(v, v + 3, v + 1, v + 1, v + 3, v + 4); }
      }
    }
    const pon = (bb, mat, layer, orden = 0) => {
      if (bb.empty) return;
      const m = new THREE.Mesh(bb.build(), mat);
      m.layers.set(layer); m.matrixAutoUpdate = false; m.visible = false; m.frustumCulled = false; m.renderOrder = orden;
      scene.add(m); this.grupo.push(m);
    };
    pon(b, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), capa);
    pon(bt, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), capa);
    pon(piso, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), capa);
    pon(luz, glowMat, capa);
    pon(tapa, new THREE.MeshBasicMaterial({ colorWrite: false }), 0, -1000);
  }

  // Cada cuadro. on: la cámara va detrás de un vehículo. Deja en modo: 0, solo la ciudad; 1, el túnel y la ciudad (cerca
  // de una boca); 2, solo el túnel (muy adentro, donde no se ve la calle).
  mira(on, cam, v) {
    let modo = 0;
    if (on) {
      let d = Infinity;
      for (const q of this.bocas) d = Math.min(d, Math.hypot(q.x - cam.x, q.z - cam.z), Math.hypot(q.jx - cam.x, q.jz - cam.z));
      const el = v.el && v.el.kind === 't' ? v.el : null, abajo = el && cam.y < heightAt(cam.x, cam.z) + 0.35;
      modo = d < CERCA ? 1 : abajo && v.lift < -4 ? 2 : 0;
      // en pleno túnel aunque la boca de al lado, por encima, quede cerca
      if (modo === 1 && abajo && this.modo === 2 && d > CERCA - 15) modo = 2;
    }
    // con la cámara bajo el suelo no se dibujan los cerros gruesos de lo lejos, que van un poco más abajo que el terreno y
    // atravesarían la rampa
    const h = this.horizon, W = this.elev.world, bajo = modo === 1 && cam.y < heightAt(cam.x, cam.z) + 0.35;
    if (h.hills) h.hills.layers.set(bajo ? 2 : 0);
    if (W.backdrop && (bajo || this.bajo)) for (const r of W.backdrop) r.mesh.layers.set(bajo && cam.x > r.x0 - 200 && cam.x < r.x1 + 200 && cam.z > r.z0 - 200 && cam.z < r.z1 + 200 ? 2 : 0);
    this.bajo = bajo;
    if (on !== this.on || modo !== this.modo) {
      this.on = on; this.modo = modo;
      const e = this.elev;
      e.desde = on ? -0.05 : -1;
      if (e.tPared) e.tPared.visible = !on;
      if (e.tLuz) e.tLuz.visible = !on;
      if (e.veil) e.veil.visible = !on;
      for (const m of this.grupo) m.visible = modo > 0;
    }
    return modo;
  }
}
