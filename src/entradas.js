// Las puertas de la calle de las casas a las que se entra (interior.js): una marca con 🚪 y unas flechas en el piso que van
// hacia la puerta, y a unos pasos de ella el aviso de abajo. La puerta se abre sola al acercarse, o con E (en el teléfono,
// el botón grande, que ahí dice «Abrir»). Cada casa dice dónde están las suyas en K.entradas (casasauces.js).
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { casas, yo } from './interior.js';
import { JobMarks } from './jobmarks.js';

const LEJOS = 55, PASO = 0.62; // desde dónde se ve la marca, y cada cuánto va una flecha

export class Entradas {
  constructor({ player, scene, flash }) {
    this.player = player; this.flash = flash; this.t = 0; this.e = null; this.dentro = false; this.dicho = false;
    this.marca = scene && typeof document !== 'undefined' ? new JobMarks(scene) : null;
    if (!this.marca) return;
    this.marca.tam = 0.6;
    const s = new THREE.Shape([[-0.5, -0.22], [0, 0.2], [0.5, -0.22], [0.5, 0.02], [0, 0.44], [-0.5, 0.02]].map((p) => new THREE.Vector2(...p)));
    this.geo = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); // la punta hacia −z
    this.piso = new THREE.Group(); this.piso.visible = false;
    this.fl = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: '#ff8a1f', transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
      m.renderOrder = 4; this.piso.add(m); return m;
    });
    scene.add(this.piso);
  }
  update(dt, camera) {
    const p = this.player, x = p.pos.x, z = p.pos.z, pie = !p.vehicle && !p.entering && !p.leaving;
    let mejor = null, d = 0, c = null, m0 = LEJOS;
    for (const k of casas) for (const e of k.K.entradas || []) {
      const [wx, wz] = k.W(e.x, e.z), q = Math.hypot(wx - x, wz - z), n = q - (e === this.e ? 1.5 : 0); // la que ya marca se queda, aunque la otra esté casi igual
      if (n < m0) { m0 = n; d = q; mejor = e; c = k; }
    }
    // frente a ella: el aviso. Mientras la casa no haya bajado, lo dice
    p.nearPuerta = null;
    if (mejor && pie && !yo.adentro) {
      const a = c.X(x, z) - mejor.x, b = c.Z(x, z) - mejor.z, [nx, nz] = mejor.n, f = a * nx + b * nz, l = Math.abs(a * nz - b * nx);
      if (f > -0.3 && f < mejor.fondo && l < mejor.ancho) {
        const lista = c.lista && c.puertas.length > 0, e = mejor;
        p.nearPuerta = {
          casa: c, entrada: e, lista, tecla: e.tecla, aviso: lista ? e.aviso : c.falla ? 'La casa no termina de cargar: revisa tu conexión' : 'La casa está cargando: un momento',
          abre: () => c.abre(e),
        };
      }
    }
    // la primera vez que entra
    const dentro = yo.adentro && !!(yo.c && yo.c.K.entradas);
    if (dentro && !this.dentro && !this.dicho && this.flash) { this.dicho = true; this.flash('Adentro, las puertas también se abren solas: la roja lleva a la sala', 6); }
    this.dentro = dentro;
    const m = this.marca;
    if (!m) return;
    if (!mejor || yo.adentro || (p.vehicle && d > 30)) { if (m.kind) m.hide(); this.piso.visible = false; this.e = null; return; }
    if (this.e !== mejor) {
      this.e = mejor;
      m.show('puerta', ...c.W(mejor.x + mejor.n[0] * 0.5, mejor.z + mejor.n[1] * 0.5), 2, '🚪');
      const q = c.W(mejor.x, mejor.z), r = c.W(mejor.x + mejor.n[0], mejor.z + mejor.n[1]);
      this.piso.position.set(q[0], heightAt(...r) + 0.13, q[1]);
      this.piso.rotation.y = Math.atan2(r[0] - q[0], r[1] - q[1]); // +z del grupo: hacia la calle
    }
    m.update(dt, camera, p.pos);
    m.pin.visible = d > 2.6; // ya en la puerta, que no la tape
    m.ring.visible = false;
    this.t += dt;
    this.piso.visible = true;
    this.fl.forEach((o, i) => {
      const k = (i + 1 - ((this.t * 0.8) % 1)) / 3; // 0 en la puerta, 1 en la calle
      o.position.z = 0.45 + k * 3 * PASO;
      o.material.opacity = 0.95 * Math.min(1, k * 4, (1 - k) * 4);
    });
  }
}
