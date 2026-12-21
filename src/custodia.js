// El contingente militar del Malecón: frente al edificio del Banco del Litoral (Malecón Simón Bolívar, entre Imbabura y
// Tomás Martínez), los militares ocupan el carril de la acera con sus camionetas, una fila de barreras de concreto, la
// valla de la vereda y los conos al inicio del cierre. Las camionetas son Great Wall Poer militares de verdad (parked.js):
// se pueden tomar y manejar, y salen por el lado norte del cierre, que solo tiene conos. Los soldados están de guardia,
// quietos, con casco, pasamontañas y fusil (los de las cárceles de la vía a Daule, viadaule.js). El carril cerrado se
// anota en world.closures para que los carros de la IA (traffic.js) se corran al carril libre y frenen antes de la barrera.
// Arte original y aproximado: la posición de cada pieza es una recreación, no un plano. No lleva letreros.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { parkSlot } from './parked.js';
import { glowMat } from './fx.js';
import { obx, lamp } from './oeste.js';
import { soldier, sandbags } from './viadaule.js';

// el tramo del Malecón frente al edificio (la vía de OSM 529403300, un solo sentido hacia el norte, 14 m de ancho):
// A es el cruce con Imbabura y B el puente peatonal antes de Tomás Martínez
const A = [600, -386], B = [623, -436], HALF = 7, LANE = 3.5;
// (el edificio es el de OSM way 430650074, en el lado oeste de la avenida, con su fachada entre s ≈ 16 y 40)

export class Custodia {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world;
    this.w = w;
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    // s: metros a lo largo del tramo (hacia el norte, con el tráfico); v: a la derecha del sentido (negativo = lado del edificio)
    this.dx = (B[0] - A[0]) / L; this.dz = (B[1] - A[1]) / L;
    this.nx = -this.dz; this.nz = this.dx;
    const P = (s, v) => this.P(s, v);
    const vIn = -HALF + LANE; // la línea entre el carril de la acera y el siguiente
    // el carril cerrado para el tráfico: una cápsula sobre el eje del carril, del cono del inicio a la salida
    const [c0x, c0z] = P(-4, -HALF + LANE / 2), [c1x, c1z] = P(54, -HALF + LANE / 2);
    if (!w.closures) w.closures = [];
    w.closures.push({ ax: c0x, az: c0z, bx: c1x, bz: c1z, r: LANE / 2 + 0.3, half: Math.hypot(c1x - c0x, c1z - c0z) / 2 });
    // sólido: la barrera atravesada del inicio y la fila de barreras a lo largo del carril (el lado norte queda abierto)
    const seg = (a, b) => w.addSeg(w.waterSegs, a[0], a[1], b[0], b[1]);
    seg(P(7, -HALF - 0.2), P(7, vIn));
    seg(P(7, vIn), P(41, vIn));
    this.vIn = vIn;

    const [cx, cz] = P(26, -5);
    lm.info.push({
      key: 'custodiamalecon', name: 'Edificio del Banco del Litoral',
      desc: 'La torre del Banco del Litoral en el Malecón Simón Bolívar, frente al Malecón 2000. Afuera, un contingente de militares fuertemente armados ocupa el carril de la acera con sus camionetas, una fila de barreras de concreto y conos: el tráfico pasa por los otros carriles. (El edificio sigue el contorno de OpenStreetMap; el puesto militar es una recreación aproximada.)',
      r: 45, x: cx, z: cz, short: 'Banco del Litoral',
    });
    // ?en= suma 25 m en x y z: se llega a la avenida, unos metros antes del cierre, mirando el puesto
    const [ex, ez] = P(-14, 1.5);
    for (const k of ['bancodellitoral', 'bancolitoral', 'edificiobancodellitoral', 'custodiamalecon', 'militaresmalecon']) if (!lm.pos[k]) lm.pos[k] = [ex - 25, ez - 25];
    north.site('custodia-malecon', cx, cz, 60, () => this.build());
  }

  P(s, v) { return [A[0] + this.dx * s + this.nx * v, A[1] + this.dz * s + this.nz * v]; }

  build() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const low = this.north.lowSpec, vIn = this.vIn;
    const head = Math.atan2(this.dz, this.dx), side = Math.atan2(this.nz, this.nx);
    const Y = (x, z) => heightAt(x, z);
    // ---------- conos: en diagonal al inicio (cierran el carril poco a poco) y a lo largo de la salida ----------
    const cone = (s, v) => {
      const [x, z] = this.P(s, v), y = Y(x, z);
      b.addGeometry(PRIM.box, M(x, y + 0.03, z, 0.5, 0.06, 0.5, -head), '#1d1d1d');
      b.addGeometry(PRIM.cone8, M(x, y + 0.42, z, 0.36, 0.76, 0.36), '#f26a1b');
      b.addGeometry(PRIM.cyl8, M(x, y + 0.5, z, 0.25, 0.13, 0.25), '#f4f4f0');
    };
    for (let k = 0; k <= 6; k++) cone(-5 + k * 2, -HALF + 0.4 + (k / 6) * (LANE - 0.6));
    for (let s = 43; s <= 54; s += 3) cone(s, vIn + 0.1);
    // ---------- barreras de concreto (new jersey) con la franja roja y blanca ----------
    const jersey = (s, v, a, k) => {
      const [x, z] = this.P(s, v), y = Y(x, z);
      obx(b, x, y, z, 1.95, 0.25, 0.62, a, '#cfccc4');
      obx(b, x, y + 0.25, z, 1.95, 0.55, 0.36, a, '#d8d5cd');
      obx(b, x, y + 0.6, z, 1.96, 0.2, 0.37, a, k % 2 ? '#c0392b' : '#f2f2ee');
    };
    // la atravesada del inicio
    for (let k = 0; k < 2; k++) jersey(7, -HALF + 0.9 + k * 1.95, side, k);
    // la fila a lo largo del carril, del inicio hasta las camionetas de adelante
    for (let s = 8, k = 0; s < 41; s += 2.05, k++) jersey(s, vIn, head, k);
    // ---------- la valla metálica de la vereda, al borde del carril cerrado ----------
    const valla = (s0, s1, v) => {
      for (let s = s0; s < s1 - 0.5; s += 2.4) {
        const [x, z] = this.P(s + 1.2, v), y = Y(x, z);
        obx(b, x, y + 1.05, z, 2.3, 0.06, 0.05, head, '#9ea4a8');
        obx(b, x, y + 0.2, z, 2.3, 0.05, 0.05, head, '#9ea4a8');
        for (let u = -1; u <= 1; u += 0.25) { const [px, pz] = this.P(s + 1.2 + u, v); obx(b, px, y + 0.2, pz, 0.03, 0.85, 0.03, head, '#b3b8bb'); }
        for (const u of [-1.1, 1.1]) { const [px, pz] = this.P(s + 1.2 + u, v); obx(b, px, y, pz, 0.08, 0.05, 0.7, head, '#6e7377'); }
      }
    };
    valla(10, 22, -HALF - 0.5);
    valla(33, 46, -HALF - 0.5);
    // ---------- las camionetas militares (de verdad: se pueden tomar y manejar) ----------
    for (const s of low ? [15, 27] : [14, 23, 32]) {
      const [x, z] = this.P(s, -HALF + LANE / 2);
      parkSlot(x, z, head, { owner: b, type: 'mil_poer' });
    }
    // ---------- los soldados de guardia ----------
    const guard = [
      // en la barrera del inicio, mirando hacia el tráfico que llega
      [3.5, -5.9, head + Math.PI - 0.2, 0], [4.5, -4.2, head + Math.PI + 0.25, 1],
      // a lo largo del carril, entre las camionetas, mirando a la avenida
      [19, vIn - 0.8, side + 0.3, 2], [28, vIn - 0.8, side - 0.3, 0],
      // en la vereda, a los lados de la entrada del edificio, mirando a la calle
      [24.5, -10.2, side, 1], [31.5, -10.2, side, 2],
      // en la salida del cierre y en la esquina de Imbabura
      [44, -5.4, head, 0], [-1, -7.6, side + 0.6, 1],
    ];
    const n = low ? 5 : guard.length;
    for (let i = 0; i < n; i++) {
      const [s, v, a, k] = guard[i], [x, z] = this.P(s, v);
      soldier(b, x, Y(x, z), z, a, k);
    }
    // ---------- el puesto de sacos de arena en la vereda, con un soldado adentro ----------
    {
      const [x, z] = this.P(38.5, -9.6);
      sandbags(b, x, z, 1.5, side - 1.5, side + 1.5);
      soldier(b, x - this.nx * 0.4, Y(x, z), z - this.nz * 0.4, side, 1);
    }
    // ---------- la torre de luz portátil del puesto (encendida de noche, como los faroles) ----------
    {
      const [x, z] = this.P(9.5, -HALF - 1.6), y = Y(x, z);
      obx(b, x, y, z, 1.6, 0.7, 1.0, head, '#4f5a3a');
      lamp(b, gl, x, y + 0.7, z, 5.2);
    }
    if (b.idx.length) g.add(this.north.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
}
