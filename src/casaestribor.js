// La casa junto al Parque Oasis, en Estribor (-2.0802157, -79.8401091), con sus interiores: el modelo que mandó
// Oswaldo, aligerado con pipeline/casa-estribor. Se entra caminando por la puerta principal, por el garaje o por el
// jardín; las puertas se abren solas, y por la escalera de caracol se sube a los dormitorios. Lo común con las demás
// casas a las que se entra está en casamodelo.js.
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { CasaModelo } from './casamodelo.js';
export { decodeParte, decodeMapas } from './casamodelo.js';

// el modelo: x hacia el parque, z hacia la calle, en metros. En el marco del lote (celeste.js): u = 5,7 − x, v = −2,5 − z
export const MU = 5.7, MV = -2.5, ALZA = 0.08; // ALZA: el patio queda apenas por encima del terreno
const CARACOL = { x: 7.17, z: -15.1, r: 1.5 }; // el eje de la escalera
const FOSO = [0.12, 3.78, -30.08, -27.47]; // la fogata hundida del patio: x0, x1, z0, z1
// por dónde no pasan los carros ni la gente (y nadie, mientras no bajen los mapas): el garaje queda abierto a la calle
export const CERCO = [[-1.2, -1], [-1.2, -32.3], [1.5, -32.3], [10.6, -28], [10.6, -2.7], [6.35, -2.7], [6.35, 0], [5.8, 0], [5.8, -3.6], [0.25, -3.6], [0.25, 0], [-0.2, 0]];

export class CasaEstribor extends CasaModelo {
  constructor(north, C) {
    const nu = Math.hypot(...C.u), ux = C.u[0] / nu, uz = C.u[1] / nu;
    // esquina del modelo (0, 0) en el mundo, y sus ejes: x del modelo = −u, z del modelo = −v
    const o = [C.o[0] + ux * MU - uz * MV, C.o[1] + uz * MU + ux * MV];
    super(north, { f: 'casa_estribor', o, u: [ux, uz], y: heightAt(...o) + ALZA, cerco: CERCO, caja: [-1.3, 10.7, -32.4, 3.9], cuerpo: [-1.2, 10.6, -32.3, 0], sube: 2.1, baja: 1.7, alta: 2.6, losa: [3.05, 3.95] });
  }
  garaje(a, b) { return b > -4; }
  enEscala(a, b, h) { return Math.hypot(a - CARACOL.x, b - CARACOL.z) < CARACOL.r && h > 0.68 && h < 3.78; }
  porEscala(a, b) { return Math.hypot(a - CARACOL.x, b - CARACOL.z) < 4.5; }
  adentro(a, b) { return b < -2.7 || (a < 6.3 && b < -0.3); }
  // en el caracol, el paso va por la curva: mientras no se suelte la palanca, sigue subiendo (o bajando). Devuelve el rumbo
  enEscalera(x, z, h, pal) {
    const a = this.X(x, z) - CARACOL.x, b = this.Z(x, z) - CARACOL.z, r = Math.hypot(a, b) || 1;
    // la dirección pedida, en el modelo
    const c = Math.cos(h), s = Math.sin(h), da = -(c * this.ux + s * this.uz), db = c * this.uz - s * this.ux;
    const tg = (da * -b + db * a) / r; // > 0: gira de x hacia z
    const dif = Math.abs(Math.atan2(Math.sin(pal - this.pal), Math.cos(pal - this.pal)));
    if (!this.sentido || dif > 1.9) { if (Math.abs(tg) < 0.08) return null; this.sentido = Math.sign(tg); this.pal = pal; }
    const e = this.sentido, ra = 0.95 - r; // va por el medio de los escalones, a 95 cm del eje
    if (e < 0 && this.piso_ > 3.3) { const xa = 5.6 - a - CARACOL.x, xb = -16 - b - CARACOL.z; return Math.atan2(-this.uz * xa - this.ux * xb, -this.ux * xa + this.uz * xb); } // arriba: hacia el corredor
    const ma = (-b / r) * e + (a / r) * ra * 1.6, mb = (a / r) * e + (b / r) * ra * 1.6;
    return Math.atan2(-this.uz * ma - this.ux * mb, -this.ux * ma + this.uz * mb);
  }
  extras(c, m) {
    // la fogata hundida: primero la casa, encima un tapón que solo marca la profundidad, y después el terreno
    this.P.casa.renderOrder = -3;
    const [x0, x1, z0, z1] = FOSO, tp = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m.tapon);
    tp.rotation.x = -Math.PI / 2; tp.position.set((x0 + x1) / 2, -0.035, (z0 + z1) / 2); tp.renderOrder = -2;
    c.add(tp);
  }
}
