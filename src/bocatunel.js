// Las bocas de los túneles con la cámara detrás del vehículo (vistacarro.js).
//
// El terreno no tiene hueco donde entra un túnel. Desde arriba se arregla dibujando el túnel encima de la ciudad, como
// con rayos X; desde atrás del carro eso taparía el cerro, los edificios y los otros carros. Aquí el hueco se hace al
// dibujar. Con la cámara afuera, primero va el túnel y después la ciudad, y sobre la zanja de la rampa hay una tapa que no
// se ve pero que no deja pintar el suelo: así por la boca se ve la rampa que baja. Con la cámara ya bajo el suelo es al
// revés: primero la ciudad y encima el túnel, que la tapa toda menos lo que se ve por la salida.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { glowMat } from './fx.js';

const ALTO = 5.45; // del piso al techo
// Las portadas que cruzan la calle delante de una boca (oeste.js): la cámara pasa por debajo (vistacarro.js).
export const PORTADAS = [];
const CERCA = 130; // desde qué distancia de una boca se dibujan el túnel y la ciudad

export class BocasTunel {
  constructor(elevated, scene, capa) {
    this.elev = elevated; this.bocas = []; this.modo = 0; this.grupo = [];
    const pared = new THREE.Color('#d8d2c4'), concreto = new THREE.Color('#bdb8ae'), asfalto = new THREE.Color('#3c3f45'), techo = new THREE.Color('#4a4740');
    const b = new Builder(), bt = new Builder(), luz = new Builder(), tapa = new Builder(), pegada = new Builder(), piso = new Builder();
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
        this.bocas.push({ t, x: O.x, z: O.z, jx: J.x, jz: J.z });
        // el dintel: del techo hasta el suelo de encima
        if (J.hay) {
          const l = P(J, -off - 0.3), r = P(J, off + 0.3), y = J.y + ALTO;
          cara(b, [l[0], y, l[1]], [r[0], y, r[1]], [r[0], J.g[2] + 0.35, r[1]], [l[0], J.g[0] + 0.35, l[1]], -d * J.tx, 0, -d * J.tz, concreto);
        }
        // un poco de calzada antes de la boca, para que no quede una rendija en el borde
        const e = [O.x - d * O.tx * 4, O.z - d * O.tz * 4], ye = heightAt(e[0], e[1]) + 0.1, yo = O.y + 0.1;
const Q = [[e[0] - O.tz * off, ye, e[1] + O.tx * off], [e[0] + O.tz * off, ye, e[1] - O.tx * off], [O.x + O.tz * off, yo, O.z - O.tx * off], [O.x - O.tz * off, yo, O.z + O.tx * off]];
        if (d > 0) Q.reverse(); // la cara hacia arriba
        cara(piso, ...Q, 0, 1, 0, asfalto);
        // la tapa que no se ve: un poco por encima del suelo y de lo que hay pintado en él
        const base = heightAt(O.x, O.z) + 0.13, R = S.slice(Math.min(i, j), Math.max(i, j) + 1), c0 = tapa.count, c1 = pegada.count, i1 = pegada.idx.length;
        for (const q of R) for (const [m, o] of [[2, off], [1, 0], [0, -off]]) { const [x, zz] = P(q, o); tapa.vert(x, Math.max(q.g[m], base) + 0.3, zz, 0, 1, 0, pared); const [u, w] = P(q, o * (1 + 0.25 / off)); pegada.vert(u, q.g[m] - 0.2, w, 0, 1, 0, pared); }
        for (let k = 0; k < R.length - 1; k++) for (const m of [0, 1]) { const v = c0 + k * 3 + m; tapa.idx.push(v, v + 3, v + 1, v + 1, v + 3, v + 4); const w = c1 + k * 3 + m; pegada.idx.push(w, w + 3, w + 1, w + 1, w + 3, w + 4); }
        Object.assign(this.bocas[this.bocas.length - 1], { i: i1, ni: pegada.idx.length - i1 });
      }
    }
    const pon = (bb, mat, layer, orden = 0) => {
      if (bb.empty) return null;
      const m = new THREE.Mesh(bb.build(), mat);
      m.layers.set(layer); m.matrixAutoUpdate = false; m.visible = false; m.frustumCulled = false; m.renderOrder = orden;
      scene.add(m); this.grupo.push(m); return m;
    };
    pon(b, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), capa);
    pon(bt, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), capa);
    this.piso = pon(piso, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.FrontSide }), capa);
    pon(luz, glowMat, capa);
    this.tapa = pon(tapa, [new THREE.MeshBasicMaterial({ colorWrite: false })], 0, -1000);
    // la misma tapa, solo la de la rampa que toca, para cuando la cámara va encima de ella, casi al ras del suelo: a la altura del suelo, pero contando como
    // lo más cercano, para que tampoco se pinten la calle ni las veredas que van un poco más altas
    const mat = new THREE.MeshBasicMaterial({ colorWrite: false });
    mat.onBeforeCompile = (h) => { h.vertexShader = h.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  gl_Position.z = -0.9999 * gl_Position.w;'); };
    this.pegada = pon(pegada, mat, 0, -1000);
  }

  // Cada cuadro. on: la cámara va detrás de un vehículo. Deja en modo: 0, solo la ciudad; 1, el túnel y encima la ciudad (cerca
  // de una boca); 2, solo el túnel (muy adentro, donde no se ve la calle); 3, la ciudad y encima el túnel (la cámara ya va
  // bajo el suelo y se ve la salida).
  mira(on, cam, v) {
    let modo = 0, sobre = null;
    if (on) {
      let d = Infinity, b = null;
      for (const q of this.bocas) { const k = Math.min(Math.hypot(q.x - cam.x, q.z - cam.z), Math.hypot(q.jx - cam.x, q.jz - cam.z)); if (k < d) { d = k; b = q; } }
      const el = v.el && v.el.kind === 't' ? v.el : b && d < CERCA ? b.t : null, alto = cam.y - heightAt(cam.x, cam.z);
      const q = el && this.elev.project(el, cam.x, cam.z), encima = !!q && q.s > 0.01 && q.s < el.L - 0.01 && Math.abs(q.lat) < el.w / 2 + 1;
      const bajo = encima && alto < 0.3; // hasta ahí la tapan las paredes de la zanja
      modo = d < CERCA ? (bajo ? 3 : 1) : bajo && v.lift < -4 ? 2 : 0;
      // en pleno túnel aunque la boca de al lado, por encima, quede cerca
      if (modo === 3 && this.modo === 2 && d > CERCA - 15) modo = 2;
      if (modo === 1 && encima && alto < 3) sobre = q.s < el.techoA ? this.bocas.find((o) => o.t === el) : q.s > el.techoB ? this.bocas.filter((o) => o.t === el).pop() : null;
    }
    if (on !== this.on || modo !== this.modo) {
      this.on = on; this.modo = modo;
      const e = this.elev;
      e.desde = on ? -0.05 : -1;
      if (e.tPared) e.tPared.visible = !on;
      if (e.tLuz) e.tLuz.visible = !on;
      if (e.veil) e.veil.visible = !on;
      for (const m of this.grupo) m.visible = modo > 0;
      if (this.piso) this.piso.visible = modo === 1;
    }
    if (!this.tapa) return modo;
    this.tapa.visible = modo === 1; this.pegada.visible = !!sobre;
    if (sobre) this.pegada.geometry.setDrawRange(sobre.i, sobre.ni);
    if (sobre !== this.sobre) { // las tapas de las otras rampas siguen
      this.sobre = sobre;
      const g = this.tapa.geometry, n = g.index.count, i = sobre ? sobre.i : n, j = sobre ? sobre.i + sobre.ni : n;
      g.clearGroups(); g.addGroup(0, i, 0); if (j < n) g.addGroup(j, n - j, 0);
    }
    return modo;
  }
}
