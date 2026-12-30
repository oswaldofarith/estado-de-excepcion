// El Parque Seminario (el de las Iguanas) en el centro, entre Chimborazo, Chile, Clemente Ballén y 10 de Agosto, con la
// estatua ecuestre de Simón Bolívar en el medio; enfrente, sobre Chimborazo, la Catedral Metropolitana, y a un lado,
// sobre Clemente Ballén, el Unipark Hotel encima del Unicentro (diseño propio y simplificado a partir de fotos y datos
// públicos).
// - La catedral es neogótica y blanca (1924-1937): dos torres de tres cuerpos con contrafuertes, pináculos, campanario
//   con ventanas apuntadas y agujas octogonales con lucarnas; entre ellas la portada mayor con arquivoltas y gablete, el
//   rosetón de unos 11 m y el frontón con la cruz. Atrás, la nave con arbotantes y ventanales, el crucero de brazos
//   ochavados y el presbiterio con el ábside poligonal. La planta en cruz sale de OpenStreetMap; los anexos a los lados de
//   la nave (sobre Ballén y sobre 10 de Agosto, con la capilla de El Sagrario) se arman bajos y por aproximación.
// - El parque tiene su verja de hierro con pilares y cuatro puertas, los caminos de adoquín hasta la plazoleta central,
//   el monumento a Bolívar (1889) en un pedestal de mármol con gradas, relieves y placas de bronce, la pileta con las
//   tortugas, las bancas, los faroles y la escultura de los jabalíes. Las iguanas ya las pone traffic.js.
// - El Unipark: el zócalo de dos pisos del Unicentro con sus locales y la marquesina del hotel, y la torre de once pisos
//   con franjas de ventanas que mira al parque, con el letrero en la azotea. La planta es la de OSM; las alturas y la
//   fachada salen de las fotos (la segunda torre del hotel no está en el mapa y no se arma).
// Como en north.js, todo se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { asiento } from './bancas.js';
import { glowMat, poolMat, poolGeo } from './fx.js';

// ---------- marcos de referencia (x al este, z al sur); N = (E.z, -E.x) ----------
const fr = (O, E) => ({ O, E, N: [E[1], -E[0]], ry: Math.atan2(-E[1], E[0]) });
export function wpt(F, u, v) { return [F.O[0] + u * F.E[0] + v * F.N[0], F.O[1] + u * F.E[1] + v * F.N[1]]; }
// FC: la catedral, con el eje de su planta en OSM; u va al norte por Chimborazo, v = 0 es la fachada y crece hacia el ábside
export const FC = fr([-20.05, 323.9], [0.2235, -0.9747]);
// FP: el parque, alineado con Clemente Ballén; u al este (hacia Chile), v al norte (hacia Ballén), centro en el monumento
export const FP = fr([32, 331], [0.9793, 0.2024]);
// FU: el Unipark; u al este por Ballén desde su esquina suroeste en OSM, v al norte (v = 0 es la fachada sobre Ballén)
export const FU = fr([35.9, 281.0], [0.9783, 0.2074]);
const rect = (F, u0, u1, v0, v1) => [wpt(F, u0, v0), wpt(F, u1, v0), wpt(F, u1, v1), wpt(F, u0, v1)].flat();
const ring = (F, pts) => pts.map(([u, v]) => wpt(F, u, v)).flat();

// la planta de la catedral (en FC), igual a la de OSM: nave con las torres, crucero ochavado, presbiterio y ábside
const TRANSEPT = [[-28.3, 42.5], [27.8, 42.5], [35, 50.5], [34.9, 61.5], [27.7, 69.2], [-28.3, 69.3], [-35.9, 61.6], [-35.9, 50.5]];
const CHOIR = [[-13.9, 69], [13.5, 69], [13.4, 82], [5, 91.7], [-5.1, 91.7], [-13.9, 82]];
// la verja va por dentro de la vereda (el área de OSM llega hasta la calle)
export const PARK = { u0: -35.8, u1: 40.6, v0: -37.7, v1: 36.5 };
const MON = [2.5, 0.5];
const POND = [-19, -18];
const JAB = [30.1, -21.7];
// caminos del parque (en FP), sobre los senderos de OSM: de la puerta oeste (frente a la catedral) y de la este hasta la
// plazoleta, y de la puerta sur; el de la puerta norte (sobre Ballén) no está en el mapa y se pone derecho
const PLAZA_R = 11.5;
const PATHS = [
  [[-37.4, 1.3], [-20.6, 0.85], [-8.6, -2.8]],
  [[1.6, -2.7], [21.0, -2.8], [41.6, 1.9]],
  [[1.6, -2.7], [4.75, -37.7]],
  [[3.5, 12], [3.5, 36.5]],
];
// dónde queda la puerta de cada lado (v en los lados oeste y este, u en el sur y el norte); cada una tiene 4,6 m entre
// los ejes de sus pilares (3,8 m libres). parquesreja.js hace sólida la verja y deja pasar por estas puertas.
export const GATE = { w: 1.3, e: 2.0, s: 4.7, n: 3.5 };
export const GATE_HALF = 2.3;
// puntos a lo largo de un camino, cada "step" metros: [u, v, du, dv] (du, dv = dirección del camino)
function along(path, step, from = 0, to = Infinity) {
  const out = []; let acc = 0, next = from;
  for (let i = 0; i + 1 < path.length; i++) {
    const [u0, v0] = path[i], [u1, v1] = path[i + 1], L = Math.hypot(u1 - u0, v1 - v0), du = (u1 - u0) / L, dv = (v1 - v0) / L;
    while (next <= acc + L && next <= to) { const t = next - acc; out.push([u0 + du * t, v0 + dv * t, du, dv]); next += step; }
    acc += L;
  }
  return out;
}
const pondRing = () => { const p = []; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; p.push([POND[0] + Math.cos(a) * 6.6, POND[1] + Math.sin(a) * 5.1]); } return ring(FP, p); };

export const SEM = {
  center: [-12, 318],
  annexN: rect(FC, 14.4, 34.4, 0.6, 41.4),
  annexS: rect(FC, -34.4, -14.4, 0.6, 41.4),
  pedestal: rect(FP, MON[0] - 3.1, MON[0] + 3.1, MON[1] - 2.1, MON[1] + 2.1),
  pond: pondRing(),
  // los edificios de OSM a los lados de la nave dejan el lugar a los anexos (en el mapa, el del norte tiene 33 m)
  exN: rect(FC, 13.7, 36.2, -0.6, 50),
  exS: rect(FC, -37, -13.7, -0.6, 50),
};

const C = {
  blanco: '#f3f1ea', moldura: '#e2dccf', sombra: '#c9c1b2', techo: '#8b8f95', oscuro: '#252a31', madera: '#5a3b28',
  oro: '#c9a74a', azul: '#3a64a8', ambar: '#e4b25c', rojo: '#a9473a', anexo: '#efebe1', vidrio: '#3b4a57',
  adoquin: '#cbbd9f', borde: '#a99b7d', marmol: '#e6e2d8', granito: '#8f8c86', bronce: '#4d4a35', bronce2: '#5f5a3f',
  hierro: '#1f2326', piedra: '#d3ccbd', agua: '#3f7fa8', seto: '#3f6b35', madera2: '#7a5332',
  torre: '#ece5d6', franja: '#2f3d4a', zocalo: '#d8d0c0', aleta: '#d6cebd', marquesina: '#2c3e50',
};

const _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _m = new THREE.Matrix4();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export class Seminario {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world;
    const [gx, gz] = SEM.center;
    for (const p of [SEM.exN, SEM.exS]) { let x = 0, z = 0; for (let i = 0; i < 8; i += 2) { x += p[i] / 4; z += p[i + 1] / 4; } w.exclusions.push({ x, z, r: 40, p }); }
    // el Unipark de OSM: sin edificio genérico, pero con su planta como sólido (la catedral la oculta landmarks.js)
    w.nameHooks.push({ re: /^Unipark$/i, fn: () => ({}) });
    for (const k of ['annexN', 'annexS', 'pedestal', 'pond']) north.solid(h.ccw(SEM[k]));
    // sin árboles de OSM en la plazoleta, la pileta, los jabalíes y sobre los caminos
    const tc = (u, v, r) => { const [x, z] = wpt(FP, u, v); w.treeClear.push({ x, z, r }); };
    tc(MON[0], MON[1], PLAZA_R + 2); tc(POND[0], POND[1], 8.5); tc(JAB[0], JAB[1], 3.2);
    for (const pa of PATHS) for (const [u, v] of along(pa, 4)) tc(u, v, 2.6);

    const at = (F, u, v) => wpt(F, u, v);
    const info = (key, name, desc, r, F, u, v, extra = {}) => {
      const [x, z] = at(F, u, v);
      const old = lm.info.find((i) => i.key === key);
      if (old) Object.assign(old, { name, desc, r, x, z, ...extra });
      else lm.info.push({ key, name, desc, r, x, z, ...extra });
    };
    info('catedral', 'Catedral Metropolitana', 'La catedral de Guayaquil, neogótica y blanca, sobre Chimborazo frente al Parque Seminario: dos torres con agujas, la portada mayor con su gablete y un rosetón de unos 11 m.', 38, FC, 0, 40, { short: 'Catedral', big: true });
    info('seminario', 'Parque Seminario', 'El Parque de las Iguanas, entre Chimborazo, Chile, Clemente Ballén y 10 de Agosto: verja de hierro, la pileta con tortugas y la estatua ecuestre de Bolívar en el medio.', 55, FP, 3, 0.6);
    info('bolivar', 'Monumento a Bolívar', 'La estatua ecuestre de Simón Bolívar (1889) en el centro del Parque Seminario, sobre su pedestal de mármol con relieves de bronce.', 14, FP, MON[0], MON[1], { short: 'Bolívar' });
    info('unipark', 'Unipark Hotel', 'El hotel sobre el Unicentro, en Clemente Ballén y Chile, con su torre de once pisos que mira al Parque Seminario y a la Catedral.', 26, FU, 14.5, 7, { short: 'Unipark' });
    // ?en=: el punto de partida es lm.pos + 25 (luego se acomoda a la calle más cercana)
    const spawn = (keys, F, u, v) => { const [x, z] = at(F, u, v); for (const k of keys) lm.pos[k] = [x - 25, z - 25]; };
    spawn(['catedral', 'catedralmetropolitana'], FP, -33, -6);
    // (seminario y bolivar ya tienen su punto en landmarks.js, y las iguanas salen de lm.pos.seminario)
    spawn(['parqueseminario', 'parquedelasiguanas', 'iguanas'], FP, -12, -6);
    spawn(['estatuabolivar', 'monumentobolivar'], FP, 15, 6);
    spawn(['unipark', 'uniparkhotel', 'unicentro'], FP, 22, 33);
    north.site('seminario', gx, gz, 110, () => this.build());
  }

  build() {
    const low = this.north.lowSpec;
    const [gx, gz] = SEM.center;
    const g = new THREE.Group();
    g.position.set(gx, heightAt(gx, gz), gz);
    const b = new Builder(), gl = new Builder();
    const P = (F, u, v) => { const [x, z] = wpt(F, u, v); return [x - gx, z - gz]; };
    const W3 = (F, u, y, v) => { const [x, z] = P(F, u, v); return [x, y, z]; };
    // caja con centro (u, v) y base y; lu a lo largo de u, lv a lo largo de v
    const bx = (B, F, u, v, y, lu, hh, lv, col, rx = 0, rz = 0, ry = 0) => {
      const [x, z] = P(F, u, v);
      B.addGeometry(PRIM.box, M(x, y + hh / 2, z, lu, hh, lv, F.ry + ry, rx, rz), col);
    };
    const cy = (B, F, u, v, y, r, hh, col, prim = PRIM.cyl8, ry = 0, rv = r) => {
      const [x, z] = P(F, u, v);
      B.addGeometry(prim, M(x, y + hh / 2, z, r * 2, hh, rv * 2, F.ry + ry), col);
    };
    const beam = (B, a, c, t, col, t2 = t) => {
      _d.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      const L = _d.length(); _d.normalize();
      _q.setFromUnitVectors(_y, _d);
      _m.compose(_p.set((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2), _q, _s.set(t, L, t2));
      B.addGeometry(PRIM.box, _m, col);
    };
    // polígono (convexo) con la cara hacia "hint" (en el marco: [du, dy, dv])
    const quad = (B, F, pts, hint, col) => {
      const q = pts.map(([u, y, v]) => W3(F, u, y, v));
      const hn = [hint[0] * F.E[0] + hint[2] * F.N[0], hint[1], hint[0] * F.E[1] + hint[2] * F.N[1]];
      const a = q[0], ux = q[1][0] - a[0], uy = q[1][1] - a[1], uz = q[1][2] - a[2];
      const vx = q[q.length - 1][0] - a[0], vy = q[q.length - 1][1] - a[1], vz = q[q.length - 1][2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const flip = nx * hn[0] + ny * hn[1] + nz * hn[2] < 0;
      if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      _c.set(col);
      const id = q.map((p) => B.vert(p[0], p[1], p[2], nx, ny, nz, _c));
      for (let i = 1; i < id.length - 1; i++) { if (flip) B.idx.push(id[0], id[i + 1], id[i]); else B.idx.push(id[0], id[i], id[i + 1]); }
    };
    // prisma de perfil convexo [s, y] entre a0 y a1: ax 'v' (s = u, se extruye en v) o 'u' (s = v, se extruye en u)
    const extrude = (B, F, prof, e0, e1, col, ax = 'v') => {
      const a0 = Math.min(e0, e1), a1 = Math.max(e0, e1);
      const pt = (s, y, a) => (ax === 'v' ? [s, y, a] : [a, y, s]);
      const cap = (a, sg) => quad(B, F, prof.map(([s, y]) => pt(s, y, a)), ax === 'v' ? [0, 0, sg] : [sg, 0, 0], col);
      cap(a0, -1); cap(a1, 1);
      let cs = 0, cyy = 0; for (const [s, y] of prof) { cs += s; cyy += y; } cs /= prof.length; cyy /= prof.length;
      for (let i = 0; i < prof.length; i++) {
        const [s0, y0] = prof[i], [s1, y1] = prof[(i + 1) % prof.length];
        if (Math.hypot(s1 - s0, y1 - y0) < 1e-4) continue;
        let ns = y1 - y0, ny = -(s1 - s0);
        if (ns * ((s0 + s1) / 2 - cs) + ny * ((y0 + y1) / 2 - cyy) < 0) { ns = -ns; ny = -ny; }
        quad(B, F, [pt(s0, y0, a0), pt(s1, y1, a0), pt(s1, y1, a1), pt(s0, y0, a1)], ax === 'v' ? [ns, ny, 0] : [0, ny, ns], col);
      }
    };
    // prisma vertical de planta convexa [[u, v], ...] con techo plano
    const prism = (B, F, pts, y0, y1, col, top = col) => {
      let cu = 0, cv = 0; for (const [u, v] of pts) { cu += u / pts.length; cv += v / pts.length; }
      for (let i = 0; i < pts.length; i++) {
        const [u0, v0] = pts[i], [u1, v1] = pts[(i + 1) % pts.length];
        quad(B, F, [[u0, y0, v0], [u1, y0, v1], [u1, y1, v1], [u0, y1, v0]], [(u0 + u1) / 2 - cu, 0, (v0 + v1) / 2 - cv], col);
      }
      quad(B, F, pts.map(([u, v]) => [u, y1, v]), [0, 1, 0], top);
    };
    // ---- en una cara: f = { F, ax: 'v'|'u', at, out: ±1 }; s es la posición a lo largo de la cara, o la distancia afuera ----
    const span = (f, o, t) => { const a = f.at + f.out * o; return [a, a + f.out * t]; };
    // arco apuntado (lanceta) de ancho w, arranque en y0 y alto total h
    const lancetProf = (s, y0, w, h, n = low ? 2 : 3) => {
      const rise = Math.min(h * 0.7, w * 0.87), ys = y0 + h - rise, R = (w * w / 4 + rise * rise) / w, c = w / 2 - R, phi = Math.asin(Math.min(1, rise / R));
      const right = [];
      for (let k = 0; k <= n; k++) { const a = (k / n) * phi; right.push([c + R * Math.cos(a), ys + R * Math.sin(a)]); }
      right[n][0] = 0;
      const pts = [[s - w / 2, y0], [s + w / 2, y0]];
      for (let k = 0; k <= n; k++) pts.push([s + right[k][0], right[k][1]]);
      for (let k = n - 1; k >= 0; k--) pts.push([s - right[k][0], right[k][1]]);
      return pts;
    };
    const lancet = (B, f, s, y0, w, h, t, col, o = 0) => { const [a, c] = span(f, o, t); extrude(B, f.F, lancetProf(s, y0, w, h), a, c, col, f.ax); };
    const gablet = (B, f, s, y0, w, h, t, col, o = 0) => { const [a, c] = span(f, o, t); extrude(B, f.F, [[s - w / 2, y0], [s + w / 2, y0], [s, y0 + h]], a, c, col, f.ax); };
    const win = (B, f, s, y0, w, h, t, col, o = 0) => {
      const [a, c] = span(f, o, t), m = (a + c) / 2;
      if (f.ax === 'v') bx(B, f.F, s, m, y0, w, h, t, col); else bx(B, f.F, m, s, y0, t, h, w, col);
    };
    const disc = (B, f, s, y, r, t, col, o = 0, prim = PRIM.cyl16) => {
      const [a, c] = span(f, o, t), m = (a + c) / 2;
      if (f.ax === 'v') { const [x, z] = P(f.F, s, m); B.addGeometry(prim, M(x, y, z, r * 2, t, r * 2, f.F.ry, Math.PI / 2), col); }
      else { const [x, z] = P(f.F, m, s); B.addGeometry(prim, M(x, y, z, r * 2, t, r * 2, f.F.ry, 0, Math.PI / 2), col); }
    };
    // barra en el plano de la cara, girada un ángulo th
    const spoke = (B, f, s, y, L, wd, t, th, col, o = 0) => {
      const [a, c] = span(f, o, t), m = (a + c) / 2;
      if (f.ax === 'v') { const [x, z] = P(f.F, s, m); B.addGeometry(PRIM.box, M(x, y, z, wd, L, t, f.F.ry, 0, th), col); }
      else { const [x, z] = P(f.F, m, s); B.addGeometry(PRIM.box, M(x, y, z, t, L, wd, f.F.ry, th, 0), col); }
    };
    // ventana gótica con marco: moldura clara y vidrio (que brilla de noche)
    const gwin = (f, s, y0, w, h, glass = C.ambar, frame = C.moldura, lit = true) => {
      lancet(b, f, s, y0 - 0.2, w + 0.5, h + 0.4, 0.12, frame);
      lancet(lit ? gl : b, f, s, y0, w, h, 0.2, glass);
      win(b, f, s, y0 - 0.45, w + 0.7, 0.25, 0.3, frame);
    };
    // pináculo: un fuste y una aguja de cuatro caras
    const pinnacle = (F, u, v, y, wd, hh, col = C.moldura) => {
      bx(b, F, u, v, y, wd, hh * 0.35, wd, col);
      const [x, z] = P(F, u, v);
      b.addGeometry(PRIM.cone4, M(x, y + hh * 0.35 + hh * 0.325, z, wd * 1.25, hh * 0.65, wd * 1.25, F.ry + Math.PI / 4), col);
    };
    // marco local de un lado de una planta (para ventanas en caras oblicuas)
    const sideFace = (F, a, c, inside) => {
      const [ax, az] = wpt(F, a[0], a[1]), [cx, cz] = wpt(F, c[0], c[1]), [ix, iz] = wpt(F, inside[0], inside[1]);
      const L = Math.hypot(cx - ax, cz - az), E = [(cx - ax) / L, (cz - az) / L], S = fr([ax, az], E);
      const out = (ix - ax) * S.N[0] + (iz - az) * S.N[1] > 0 ? -1 : 1;
      return { f: { F: S, ax: 'v', at: 0, out }, L };
    };
    const pools = [];
    const kit = { bx, cy, beam, quad, extrude, prism, lancet, gablet, win, disc, spoke, gwin, pinnacle, sideFace, W3, P, low, pools, g };

    this.cathedral(b, gl, kit);
    this.annexes(b, gl, kit);
    this.park(b, gl, kit);
    this.bolivar(b, gl, kit);
    this.unipark(b, gl, kit);

    g.add(this.north.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    // charcos de luz (de noche) bajo los faroles, la portada y la marquesina del hotel
    if (pools.length) {
      const im = new THREE.InstancedMesh(poolGeo, poolMat, pools.length);
      pools.forEach(([x, z, sz, y = 0.25], i) => im.setMatrixAt(i, M(x, y, z, sz, 1, sz)));
      im.computeBoundingSphere();
      im.renderOrder = 2;
      g.add(im);
    }
    return g;
  }

  // ---------- la Catedral Metropolitana ----------
  cathedral(b, gl, t) {
    const { bx, cy, beam, quad, extrude, prism, lancet, gablet, win, disc, spoke, gwin, pinnacle, sideFace, W3, P, low, pools } = t;
    const F = FC;
    // atrio con gradas hasta la portada mayor (sobre la vereda de Chimborazo)
    bx(b, F, 0, -1.3, 0, 27.6, 0.08, 2.6, '#d9d3c6');
    bx(b, F, 0, -1.2, 0, 13.4, 0.3, 2.4, '#e2ddd2');
    bx(b, F, 0, -0.6, 0.3, 13.4, 0.3, 1.2, '#e8e3d9');
    { const [x, z] = P(F, 0, -5); pools.push([x, z, 24, 0.35]); }

    // --- cuerpos: nave central, naves laterales, torres, crucero, presbiterio y ábside ---
    bx(b, F, 0, 21.3, 0, 13.2, 22, 42.6, C.blanco);
    for (const s of [-1, 1]) bx(b, F, s * 10.1, 24.7, 0, 7, 12, 35.8, C.blanco);
    prism(b, F, TRANSEPT, 0, 22, C.blanco);
    prism(b, F, CHOIR, 0, 20, C.blanco);
    bx(b, F, 0, 24.6, 21.4, 13.8, 0.6, 36.4, C.moldura);
    const grow = (pts, d) => { let cu = 0, cv = 0; for (const [u, v] of pts) { cu += u / pts.length; cv += v / pts.length; } return pts.map(([u, v]) => { const l = Math.hypot(u - cu, v - cv) || 1; return [u + (u - cu) / l * d, v + (v - cv) / l * d]; }); };
    prism(b, F, grow(TRANSEPT, 0.3), 21.3, 22, C.moldura);
    prism(b, F, grow(CHOIR, 0.3), 19.3, 20, C.moldura);
    for (const s of [-1, 1]) bx(b, F, s * 10.3, 24.7, 11.5, 7.4, 0.5, 36, C.moldura);

    // --- techos de metal: dos aguas en la nave, el crucero y el presbiterio; faldones en los brazos y el ábside ---
    extrude(b, F, [[-6.9, 22], [6.9, 22], [0, 28]], 0.6, 42.6, C.techo, 'v');
    for (const s of [-1, 1]) quad(b, F, [[s * 13.9, 12.2, 6.4], [s * 13.9, 12.2, 42.6], [s * 6.6, 15.6, 42.6], [s * 6.6, 15.6, 6.4]], [s * 0.4, 1, 0], C.techo);
    extrude(b, F, [[42.3, 22], [69.5, 22], [55.9, 28]], -28.3, 27.8, C.techo, 'u');
    const hip = (R, pts) => { for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], c = pts[i + 1]; quad(b, F, [R, [a[0], a[1], a[2]], [c[0], c[1], c[2]]], [(a[0] + c[0]) / 2 - R[0], 1.5, (a[2] + c[2]) / 2 - R[2]], C.techo); } };
    hip([27.8, 28, 55.9], [[27.8, 22, 42.3], [35.2, 22, 50.5], [35.1, 22, 61.5], [27.7, 22, 69.5]]);
    hip([-28.3, 28, 55.9], [[-28.3, 22, 42.3], [-36.1, 22, 50.5], [-36.1, 22, 61.6], [-28.3, 22, 69.5]]);
    extrude(b, F, [[-13.9, 20], [13.5, 20], [-0.2, 25]], 69, 82, C.techo, 'v');
    hip([-0.2, 25, 82], [[13.4, 20, 82], [5, 20, 91.7], [-5.1, 20, 91.7], [-13.9, 20, 82]]);

    // --- arbotantes y pináculos sobre las naves laterales, ventanales del claristorio ---
    for (const v of [10.5, 16.5, 22.5, 28.5, 34.5, 40.4]) for (const s of [-1, 1]) {
      bx(b, F, s * 14.0, v, 0, 0.8, 13.6, 1.1, C.moldura);
      pinnacle(F, s * 14.0, v, 13.6, 0.7, 3.4);
      beam(b, W3(F, s * 13.7, 12.6, v), W3(F, s * 6.9, 18.6, v), 0.42, C.moldura, 0.55);
      if (v < 40) gwin({ F, ax: 'u', at: s * 6.6, out: s }, v + 3, 14.0, 1.6, 5.8, v % 12 < 6 ? C.ambar : C.azul);
    }
    // --- crucero: ventanales y rosetas en los testeros, ventanas en los lados, pináculos en las esquinas ---
    for (const s of [-1, 1]) {
      const end = { F, ax: 'u', at: s > 0 ? 34.95 : -35.9, out: s };
      gwin(end, 56, 4.2, 3.4, 11, C.rojo);
      disc(b, end, 56, 18.2, 2.2, 0.14, C.moldura); disc(gl, end, 56, 18.2, 1.8, 0.24, C.azul);
      for (let k = 0; k < 3; k++) spoke(b, end, 56, 18.2, 3.6, 0.14, 0.3, (k * Math.PI) / 3, C.moldura);
      for (const [a, c] of [[[s * 27.8, 42.5], [s * 35, 50.5]], [[s * 34.9, 61.5], [s * 27.7, 69.2]]]) {
        const sf = sideFace(F, a, c, [0, 56]);
        gwin(sf.f, sf.L / 2, 6, 1.8, 7.5, C.ambar);
      }
      for (const u of [18, 24]) {
        gwin({ F, ax: 'v', at: 42.5, out: -1 }, s * u, 12.4, 1.8, 6.5, C.azul);
        gwin({ F, ax: 'v', at: 69.3, out: 1 }, s * u, 12.4, 1.8, 6.5, C.ambar);
        gwin({ F, ax: 'v', at: 69.3, out: 1 }, s * u, 3.6, 1.6, 5.2, C.ambar, C.moldura, false);
      }
      for (const [u, v] of [[27.8, 42.5], [35, 50.5], [35, 61.5], [27.7, 69.3]]) pinnacle(F, s * u, v, 22, 0.8, 4);
    }
    // --- presbiterio y ábside: ventanales altos ---
    for (const s of [-1, 1]) for (const v of [72.5, 78.5]) gwin({ F, ax: 'u', at: s > 0 ? 13.45 : -13.9, out: s }, v, 6.5, 1.8, 9, C.azul);
    for (let i = 2; i < 5; i++) {
      const sf = sideFace(F, CHOIR[i], CHOIR[i + 1], [0, 78]);
      gwin(sf.f, sf.L / 2, 6.5, 2, 9.5, i === 3 ? C.rojo : C.azul);
    }

    // --- la fachada entre las torres ---
    const f0 = { F, ax: 'v', at: 0, out: -1 };
    // portada mayor: arquivoltas, puerta de madera, tímpano con la figura de Cristo y gablete con pináculos
    lancet(b, f0, 0, 0.6, 7.0, 10.6, 0.35, C.moldura);
    lancet(b, f0, 0, 0.6, 6.0, 9.8, 0.5, C.sombra);
    lancet(b, f0, 0, 0.6, 5.0, 9.0, 0.62, C.moldura);
    lancet(b, f0, 0, 0.6, 3.8, 8.0, 0.72, '#ece6d8');
    win(b, f0, 0, 0.6, 3.8, 5.0, 0.8, C.madera);
    win(b, f0, 0, 0.6, 0.1, 5.0, 0.86, '#2e1e14');
    win(b, f0, 0, 5.6, 4.2, 0.35, 0.9, C.moldura);
    win(b, f0, 0, 6.3, 0.7, 1.7, 0.85, C.sombra); disc(b, f0, 0, 8.3, 0.32, 0.86, C.sombra, 0, PRIM.cyl8);
    gablet(b, f0, 0, 9.4, 7.8, 4.6, 0.45, C.moldura, 0.3);
    disc(b, f0, 0, 11.4, 0.8, 0.82, C.sombra, 0, PRIM.cyl12);
    for (const s of [-1, 1]) { const [x, z] = P(F, s * 4.1, -0.55); b.addGeometry(PRIM.box, M(x, 6, z, 0.6, 12, 0.6, F.ry), C.moldura); b.addGeometry(PRIM.cone4, M(x, 13.2, z, 0.8, 2.4, 0.8, F.ry + Math.PI / 4), C.moldura); }
    // el rosetón (unos 11 m): nicho apuntado, marco, vidrio azul, tracería de doce rayos con lóbulos y el ojo central
    lancet(b, f0, 0, 10.3, 12.2, 12.6, 0.12, '#e9e4d8');
    disc(b, f0, 0, 16.6, 5.6, 0.3, C.moldura);
    disc(gl, f0, 0, 16.6, 5.0, 0.38, C.azul);
    for (let k = 0; k < 6; k++) spoke(b, f0, 0, 16.6, 10, 0.2, 0.46, (k * Math.PI) / 6, C.moldura);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2 + Math.PI / 12; disc(b, f0, Math.cos(a) * 3.9, 16.6 + Math.sin(a) * 3.9, 0.42, 0.44, C.moldura, 0, PRIM.cyl8); }
    disc(b, f0, 0, 16.6, 1.5, 0.48, C.moldura); disc(gl, f0, 0, 16.6, 1.0, 0.54, C.ambar);
    { const [x, z] = P(F, 0, -6); pools.push([x, z, 14, 0.3]); }
    // galería con arquería ciega bajo el frontón, frontón con óculo y la cruz
    bx(b, F, 0, -0.3, 22, 13.2, 0.9, 0.7, C.moldura);
    if (!low) for (let k = 0; k < 7; k++) lancet(b, f0, -5.1 + k * 1.7, 23.0, 1.0, 1.9, 0.62, C.sombra);
    gablet(b, f0, 0, 22.9, 13.2, 8, 0.6, C.blanco);
    for (const s of [-1, 1]) beam(b, W3(F, s * 6.7, 22.9, -0.35), W3(F, 0, 31.1, -0.35), 0.45, C.moldura, 0.5);
    disc(b, f0, 0, 26.2, 1.4, 0.66, C.moldura); disc(gl, f0, 0, 26.2, 1.05, 0.72, C.ambar);
    bx(b, F, 0, 0.3, 30.8, 0.3, 2.8, 0.3, C.oro); bx(b, F, 0, 0.3, 32.4, 1.5, 0.3, 0.3, C.oro);

    // --- las dos torres: tres cuerpos con contrafuertes escalonados, campanario, pináculos y aguja con lucarnas ---
    for (const s of [-1, 1]) {
      const tu = s * 10.1, tv = 2.7, hu = 3.5, hv = 3.7;
      bx(b, F, tu, tv, 0, 7, 30, 7.4, C.blanco);
      for (const y of [11, 21]) bx(b, F, tu, tv, y, 7.6, 0.5, 8.0, C.moldura);
      bx(b, F, tu, tv, 29.4, 7.8, 0.6, 8.2, C.moldura);
      for (const cu of [-1, 1]) for (const cv of [-1, 1]) {
        const u = tu + cu * hu, v = tv + cv * hv;
        bx(b, F, u, v, 0, 1.3, 11, 1.3, C.moldura); bx(b, F, u, v, 11, 1.05, 10, 1.05, C.moldura); bx(b, F, u, v, 21, 0.85, 8.4, 0.85, C.moldura);
        pinnacle(F, u, v, 30, 0.9, 4.6);
      }
      const front = { F, ax: 'v', at: tv - hv, out: -1 }, side = { F, ax: 'u', at: tu + s * hu, out: s };
      const inner = { F, ax: 'u', at: tu - s * hu, out: -s }, back = { F, ax: 'v', at: tv + hv, out: 1 };
      // primer cuerpo: portada lateral con su puerta y una ventanita
      lancet(b, front, tu, 0.3, 3.3, 6.6, 0.35, C.moldura);
      lancet(b, front, tu, 0.3, 2.3, 5.8, 0.45, C.madera);
      win(b, front, tu, 0.3, 0.08, 4.2, 0.5, '#2e1e14');
      gablet(b, front, tu, 6.6, 3.8, 2.2, 0.3, C.moldura, 0.15);
      gwin(front, tu, 8.4, 0.9, 2.0, C.ambar);
      // segundo cuerpo: ventanal alto y óculo
      for (const f of [front, side]) {
        gwin(f, f.ax === 'v' ? tu : tv, 12.6, 1.9, 6, C.ambar);
        disc(b, f, f.ax === 'v' ? tu : tv, 19.6, 0.75, 0.12, C.moldura, 0, PRIM.cyl12); disc(gl, f, f.ax === 'v' ? tu : tv, 19.6, 0.55, 0.2, C.rojo, 0, PRIM.cyl12);
      }
      // campanario: dos vanos apuntados por cara, con gablete encima
      for (const f of [front, side, inner, back]) {
        const c = f.ax === 'v' ? tu : tv;
        lancet(b, f, c, 21.8, 3.8, 6.6, 0.12, C.moldura);
        for (const d of [-0.95, 0.95]) lancet(b, f, c + d, 22.3, 1.35, 5.6, 0.22, C.oscuro);
        if (!low) win(b, f, c, 22.3, 0.22, 4.2, 0.26, C.moldura);
        gablet(b, f, c, 27.6, 4.0, 2.8, 0.3, C.moldura, 0.05);
      }
      // aguja octogonal con lucarnas, anillo, remate y cruz dorada
      cy(b, F, tu, tv, 30, 3.35, 1.6, C.moldura, PRIM.cyl8, Math.PI / 8);
      { const [x, z] = P(F, tu, tv); b.addGeometry(PRIM.cone8, M(x, 31.6 + 8.7, z, 6.5, 17.4, 6.5, F.ry + Math.PI / 8), '#ece8de'); }
      cy(b, F, tu, tv, 39.8, 1.75, 0.4, C.moldura, PRIM.cyl8, Math.PI / 8);
      cy(b, F, tu, tv, 45.2, 0.75, 0.3, C.moldura, PRIM.cyl8, Math.PI / 8);
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (du) {
          bx(b, F, tu + du * 2.6, tv, 31.6, 1.5, 2.2, 1.3, C.blanco);
          extrude(b, F, [[tv - 0.75, 33.8], [tv + 0.75, 33.8], [tv, 35.2]], tu + du * 1.85, tu + du * 3.35, C.blanco, 'u');
          win(b, { F, ax: 'u', at: tu + du * 3.35, out: du }, tv, 32.0, 0.4, 1.4, 0.06, C.oscuro);
        } else {
          bx(b, F, tu, tv + dv * 2.6, 31.6, 1.3, 2.2, 1.5, C.blanco);
          extrude(b, F, [[tu - 0.75, 33.8], [tu + 0.75, 33.8], [tu, 35.2]], tv + dv * 1.85, tv + dv * 3.35, C.blanco, 'v');
          win(b, { F, ax: 'v', at: tv + dv * 3.35, out: dv }, tu, 32.0, 0.4, 1.4, 0.06, C.oscuro);
        }
      }
      const [x, z] = P(F, tu, tv);
      b.addGeometry(PRIM.sphere, M(x, 49.1, z, 0.6, 0.6, 0.6), C.oro);
      b.addGeometry(PRIM.box, M(x, 50.6, z, 0.22, 2.6, 0.22, F.ry), C.oro);
      b.addGeometry(PRIM.box, M(x, 51.1, z, 0.22, 0.22, 1.3, F.ry), C.oro);
    }
  }

  // ---------- los anexos a los lados de la nave (aproximados): al norte sobre Ballén, al sur la capilla de El Sagrario ----------
  annexes(b, gl, t) {
    const { bx, lancet, gablet, win, disc, gwin, low } = t;
    const F = FC;
    for (const s of [-1, 1]) {
      const cu = s * 24.4, H = s > 0 ? 10.5 : 11;
      bx(b, F, cu, 21, 0, 20, H, 40.8, C.anexo);
      bx(b, F, cu, 21, H - 0.2, 20.5, 0.5, 41.3, C.moldura);
      bx(b, F, cu, 21, 0, 20.3, 0.6, 41.1, C.sombra);
      bx(b, F, cu, 21, 4.9, 20.2, 0.3, 41.0, C.moldura);
      const front = { F, ax: 'v', at: 0.6, out: -1 }, street = { F, ax: 'u', at: s * 34.4, out: s };
      const us = s > 0 ? [17, 20, 28.8, 31.8] : [-17, -20, -28.8, -31.8];
      for (const u of us) for (const y of [1.6, 6.3]) gwin(front, u, y, 1.1, 2.6, C.vidrio, C.moldura, y > 5 && hash(u, y) > 0.4);
      for (let v = 4; v < 40; v += low ? 5.2 : 3.4) for (const y of [1.6, 6.3]) gwin(street, v, y, 1.1, 2.6, C.vidrio, C.moldura, y > 5 && hash(v, s) > 0.5);
      if (s > 0) {
        // la puerta de la curia y su gablete
        lancet(b, front, cu, 0, 2.6, 3.9, 0.25, C.moldura);
        lancet(b, front, cu, 0, 1.9, 3.5, 0.32, C.madera);
        gablet(b, front, cu, 3.9, 3.2, 1.2, 0.2, C.moldura, 0.1);
      } else {
        // la capilla de El Sagrario: portada, rosetita, frontón con espadaña y cruz
        lancet(b, front, cu, 0, 4.2, 6.6, 0.3, C.moldura);
        lancet(b, front, cu, 0, 3.2, 6.0, 0.4, C.sombra);
        win(b, front, cu, 0, 2.6, 3.8, 0.48, C.madera);
        disc(b, front, cu, 8.4, 1.3, 0.2, C.moldura); disc(gl, front, cu, 8.4, 1.0, 0.28, C.azul);
        gablet(b, front, cu, H + 0.3, 8.4, 3.8, 0.7, C.anexo);
        gablet(b, front, cu, H + 0.3, 8.9, 4.1, 0.4, C.moldura, 0.5);
        bx(b, F, cu, 0.95, H + 3.9, 1.7, 2.6, 0.7, C.anexo);
        lancet(b, front, cu, H + 4.3, 0.9, 1.7, 0.75, C.oscuro, 0.02);
        gablet(b, front, cu, H + 6.5, 2.1, 1.0, 0.7, C.moldura);
        bx(b, F, cu, 0.95, H + 7.5, 0.18, 1.5, 0.18, C.oro); bx(b, F, cu, 0.95, H + 8.2, 0.8, 0.18, 0.18, C.oro);
      }
    }
  }

  // ---------- el Parque Seminario ----------
  park(b, gl, t) {
    const { bx, cy, beam, disc, P, W3, low, pools } = t;
    const F = FP, K = PARK;
    // caminos de adoquín con su borde, la vereda interior junto a la verja y la plazoleta del monumento
    const strip = (a, c, wd, y = 0.05) => {
      const du = c[0] - a[0], dv = c[1] - a[1], L = Math.hypot(du, dv), ry = Math.atan2(dv, du);
      bx(b, F, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, y - 0.02, L + 0.4, 0.05, wd + 0.4, C.borde, 0, 0, ry);
      bx(b, F, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, y, L + 0.2, 0.06, wd, C.adoquin, 0, 0, ry);
    };
    for (const pa of PATHS) for (let i = 0; i + 1 < pa.length; i++) strip(pa[i], pa[i + 1], 3.2);
    // la vereda interior junto a la verja
    strip([K.u0 + 1.6, K.v0 + 1.6], [K.u1 - 1.6, K.v0 + 1.6], 2); strip([K.u0 + 1.6, K.v1 - 1.6], [K.u1 - 1.6, K.v1 - 1.6], 2);
    strip([K.u0 + 1.6, K.v0 + 2.6], [K.u0 + 1.6, K.v1 - 2.6], 2); strip([K.u1 - 1.6, K.v0 + 2.6], [K.u1 - 1.6, K.v1 - 2.6], 2);
    cy(b, F, MON[0], MON[1], 0.03, PLAZA_R + 0.35, 0.06, C.borde, PRIM.cyl16);
    cy(b, F, MON[0], MON[1], 0.05, PLAZA_R, 0.07, C.adoquin, PRIM.cyl16);
    if (!low) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; bx(b, F, MON[0] + Math.cos(a) * 7.2, MON[1] + Math.sin(a) * 7.2, 0.08, 0.6, 0.03, 2.6, '#b9aa8c', 0, 0, -a); }
    // jardineras redondas con flores entre los caminos, alrededor de la plazoleta
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2, r = PLAZA_R + 4.2, u = MON[0] + Math.cos(a) * r, v = MON[1] + Math.sin(a) * r;
      cy(b, F, u, v, 0, 2.5, 0.35, C.piedra, PRIM.cyl12); cy(b, F, u, v, 0.1, 2.3, 0.6, C.seto, PRIM.cyl12);
      if (!low) for (let j = 0; j < 7; j++) { const q = (j / 7) * Math.PI * 2; cy(b, F, u + Math.cos(q) * 1.4, v + Math.sin(q) * 1.4, 0.65, 0.28, 0.25, j % 2 ? '#d1495b' : '#f2c14e', PRIM.cyl6); }
    }

    // --- la verja: zócalo de piedra, barrotes de hierro con puntas doradas, pilares con farol en las puertas y esquinas ---
    const step = low ? 1.6 : 1.0, gate = GATE_HALF;
    const lamps = [];
    const sides = [
      { a: [K.u0 + 0.3, K.v0 + 0.3], c: [K.u0 + 0.3, K.v1 - 0.3], gate: GATE.w, ax: 'v' },
      { a: [K.u1 - 0.3, K.v0 + 0.3], c: [K.u1 - 0.3, K.v1 - 0.3], gate: GATE.e, ax: 'v' },
      { a: [K.u0 + 0.3, K.v0 + 0.3], c: [K.u1 - 0.3, K.v0 + 0.3], gate: GATE.s, ax: 'u' },
      { a: [K.u0 + 0.3, K.v1 - 0.3], c: [K.u1 - 0.3, K.v1 - 0.3], gate: GATE.n, ax: 'u' },
    ];
    const pillar = (u, v, lamp = true) => {
      bx(b, F, u, v, 0, 0.8, 2.3, 0.8, '#e7e0d0'); bx(b, F, u, v, 2.3, 1.0, 0.25, 1.0, C.moldura);
      if (lamp) { cy(b, F, u, v, 2.55, 0.08, 0.5, C.hierro, PRIM.cyl6); const [x, z] = P(F, u, v); gl.addGeometry(PRIM.sphere, M(x, 3.35, z, 0.55, 0.6, 0.55), '#fff3c4'); lamps.push([u, v]); }
      else { const [x, z] = P(F, u, v); b.addGeometry(PRIM.sphere, M(x, 2.85, z, 0.5, 0.5, 0.5), '#e7e0d0'); }
    };
    for (const sd of sides) {
      const along = sd.ax === 'v' ? 1 : 0;
      const s0 = sd.a[along], s1 = sd.c[along], fixed = sd.a[1 - along];
      const pt = (s) => (along ? [fixed, s] : [s, fixed]);
      const run = (r0, r1) => {
        if (r1 - r0 < 0.5) return;
        const [mu, mv] = pt((r0 + r1) / 2), L = r1 - r0;
        bx(b, F, mu, mv, 0, along ? 0.4 : L, 0.5, along ? L : 0.4, '#d6cdbb');
        for (const y of [0.75, 1.85]) bx(b, F, mu, mv, y, along ? 0.06 : L, 0.07, along ? L : 0.06, C.hierro);
        for (let s = r0 + step / 2; s < r1; s += step) {
          const [u, v] = pt(s), [x, z] = P(F, u, v);
          b.addGeometry(PRIM.box, M(x, 1.22, z, 0.05, 1.45, 0.05, F.ry), C.hierro);
          if (!low) b.addGeometry(PRIM.cone4, M(x, 2.06, z, 0.12, 0.24, 0.12, F.ry), C.oro);
        }
        // poste de hierro más grueso cada 8 m
        for (let s = r0 + 8; s < r1 - 2; s += 8) { const [u, v] = pt(s); bx(b, F, u, v, 0.5, 0.16, 1.8, 0.16, C.hierro); }
      };
      run(s0 + 0.5, sd.gate - gate - 0.45); run(sd.gate + gate + 0.45, s1 - 0.5);
      for (const s of [sd.gate - gate, sd.gate + gate]) { const [u, v] = pt(s); pillar(u, v); }
      // las dos hojas de la reja, abiertas hacia adentro
      if (!low) for (const d of [-1, 1]) {
        const [u, v] = pt(sd.gate + d * (gate - 0.5)), inward = fixed < 0 ? 1 : -1;
        const du = along ? inward : 0, dv = along ? 0 : inward;
        for (const y of [0.2, 1.0, 1.85]) bx(b, F, u + du * 0.75, v + dv * 0.75, y, along ? 1.5 : 0.06, 0.07, along ? 0.06 : 1.5, C.hierro);
        for (let k = 0; k <= 5; k++) bx(b, F, u + du * (0.05 + k * 0.28), v + dv * (0.05 + k * 0.28), 0.15, 0.05, 1.85, 0.05, C.hierro);
      }
    }
    for (const u of [K.u0 + 0.3, K.u1 - 0.3]) for (const v of [K.v0 + 0.3, K.v1 - 0.3]) pillar(u, v, false);

    // --- la pileta de las tortugas: borde de piedra, agua, una fuentecita y tortugas sobre las piedras ---
    { const [x, z] = P(F, POND[0], POND[1]);
      b.addGeometry(PRIM.cyl16, M(x, 0.28, z, 13.2, 0.56, 10.2, F.ry), C.piedra);
      b.addGeometry(PRIM.cyl16, M(x, 0.56, z, 12.0, 0.08, 9.0, F.ry), C.agua);
      cy(b, F, POND[0], POND[1], 0.4, 1.3, 0.35, C.piedra, PRIM.cyl12);
      cy(b, F, POND[0], POND[1], 0.75, 0.25, 1.1, C.piedra, PRIM.cyl8);
      cy(b, F, POND[0], POND[1], 1.85, 0.75, 0.2, C.piedra, PRIM.cyl12);
      b.addGeometry(PRIM.cone8, M(x, 2.55, z, 0.25, 1.2, 0.25), '#dbeaf3');
      for (let k = 0; k < 6; k++) {
        const a = k * 1.13 + 0.3, r = 2.6 + (k % 3) * 0.9, u = POND[0] + Math.cos(a) * r * 1.2, v = POND[1] + Math.sin(a) * r * 0.85;
        const [tx, tz] = P(F, u, v);
        if (k % 2 === 0) b.addGeometry(PRIM.ico, M(tx, 0.55, tz, 1.1, 0.5, 0.9, a), '#8a8578');
        b.addGeometry(PRIM.hemi, M(tx, k % 2 === 0 ? 0.75 : 0.58, tz, 0.62, 0.32, 0.48, a), '#4f5d34');
        b.addGeometry(PRIM.sphere, M(tx + Math.cos(a) * 0.36, (k % 2 === 0 ? 0.8 : 0.63), tz + Math.sin(a) * 0.36, 0.16, 0.13, 0.14), '#5e6b3c');
      }
    }

    // --- la escultura de los jabalíes: dos jabalíes de bronce sobre un zócalo ---
    bx(b, F, JAB[0], JAB[1], 0, 3.4, 0.6, 2.0, C.piedra);
    for (const d of [-1, 1]) {
      const u = JAB[0] + d * 0.75, y0 = 0.6, dir = -d, [x, z] = P(F, u, JAB[1]);
      b.addGeometry(PRIM.sphere, M(x, y0 + 0.62, z, 1.25, 0.72, 0.62, F.ry), C.bronce);
      const hx = W3(F, u + dir * 0.75, y0 + 0.58, JAB[1]), sn = W3(F, u + dir * 1.15, y0 + 0.42, JAB[1]);
      beam(b, hx, sn, 0.36, C.bronce2, 0.32);
      for (const sz of [-0.14, 0.14]) beam(b, W3(F, u + dir * 1.05, y0 + 0.4, JAB[1] + sz), W3(F, u + dir * 1.22, y0 + 0.58, JAB[1] + sz * 1.3), 0.05, '#efe9d8');
      for (const lu of [-0.38, 0.38]) for (const lv of [-0.18, 0.18]) beam(b, W3(F, u + lu, y0 + 0.5, JAB[1] + lv), W3(F, u + lu * 1.05, y0, JAB[1] + lv), 0.13, C.bronce);
      beam(b, W3(F, u + dir * 0.35, y0 + 0.98, JAB[1]), W3(F, u - dir * 0.4, y0 + 0.92, JAB[1]), 0.1, C.bronce2, 0.08);
    }

    // --- bancas de madera y hierro a lo largo de los caminos (mirando al camino) y alrededor de la plazoleta ---
    const bench = (u, v, au, av) => {
      // (au, av): dirección del largo de la banca; el respaldo queda del lado opuesto al camino
      const ry = Math.atan2(av, au);
      bx(b, F, u, v, 0.42, 1.9, 0.08, 0.5, C.madera2, 0, 0, ry);
      return ry;
    };
    const benchBack = (u, v, au, av, bu, bv) => {
      bench(u, v, au, av);
      const ry = Math.atan2(av, au), [x, z] = P(F, u, v), [x1, z1] = P(F, u - bu, v - bv);
      asiento(b, x + SEM.center[0], heightAt(...SEM.center), z + SEM.center[1], -(F.ry + ry), { alto: 0.5, mira: Math.atan2(z1 - z, x1 - x) });
      bx(b, F, u + bu * 0.26, v + bv * 0.26, 0.55, 1.9, 0.42, 0.06, C.madera2, 0, 0, ry);
      for (const e of [-0.8, 0.8]) bx(b, F, u + au * e, v + av * e, 0, 0.08, 0.46, 0.5, C.hierro, 0, 0, ry);
    };
    const free = (u, v) => Math.hypot(u - POND[0], v - POND[1]) > 8.5 && Math.hypot(u - JAB[0], v - JAB[1]) > 3.5 && Math.hypot(u - MON[0], v - MON[1]) > PLAZA_R + 1.5;
    for (const pa of PATHS) for (const [u, v, du, dv] of along(pa, low ? 12 : 8, 4)) for (const d of [-1, 1]) {
      const bu = u - dv * d * 2.5, bv = v + du * d * 2.5;
      if (free(bu, bv) && bu > K.u0 + 3 && bu < K.u1 - 3 && bv > K.v0 + 3 && bv < K.v1 - 3) benchBack(bu, bv, du, dv, -dv * d, du * d);
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8, r = PLAZA_R - 1.0, u = MON[0] + Math.cos(a) * r, v = MON[1] + Math.sin(a) * r;
      benchBack(u, v, -Math.sin(a), Math.cos(a), Math.cos(a), Math.sin(a));
    }

    // --- faroles de hierro con linterna a lo largo de los caminos y alrededor de la plazoleta ---
    PATHS.forEach((pa, j) => { for (const [u, v, du, dv] of along(pa, 9, 8)) { const d = j % 2 ? 1 : -1, lu = u - dv * d * 2.1, lv = v + du * d * 2.1; if (Math.hypot(lu - MON[0], lv - MON[1]) > PLAZA_R + 1 && Math.hypot(lu - POND[0], lv - POND[1]) > 7.5) lamps.push([lu, lv]); } });
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4, r = PLAZA_R - 0.4; lamps.push([MON[0] + Math.cos(a) * r, MON[1] + Math.sin(a) * r]); }
    for (const [u, v] of lamps) {
      const [x, z] = P(F, u, v);
      pools.push([x, z, 10, 0.3]);
      if (Math.abs(u - (K.u0 + 0.3)) < 0.1 || Math.abs(u - (K.u1 - 0.3)) < 0.1 || Math.abs(v - (K.v0 + 0.3)) < 0.1 || Math.abs(v - (K.v1 - 0.3)) < 0.1) continue;
      b.addGeometry(PRIM.box, M(x, 0.25, z, 0.42, 0.5, 0.42, F.ry), C.hierro);
      b.addGeometry(PRIM.cyl6, M(x, 2.2, z, 0.16, 3.9, 0.16), C.hierro);
      b.addGeometry(PRIM.box, M(x, 4.2, z, 0.22, 0.12, 0.22, F.ry), C.hierro);
      gl.addGeometry(PRIM.box, M(x, 4.55, z, 0.42, 0.6, 0.42, F.ry), '#fff3c4');
      b.addGeometry(PRIM.cone4, M(x, 5.02, z, 0.62, 0.36, 0.62, F.ry + Math.PI / 4), C.hierro);
    }
  }

  // ---------- el monumento a Bolívar: gradas, pedestal de mármol con relieves y placas, y la estatua ecuestre ----------
  bolivar(b, gl, t) {
    const { bx, beam, win, disc, W3, P, low } = t;
    const F = FP, [mu, mv] = MON;
    // gradas, zócalo de granito, dado de mármol con pilastras, cornisa y plinto
    bx(b, F, mu, mv, 0.08, 9.2, 0.3, 8.2, '#d6d0c3');
    bx(b, F, mu, mv, 0.38, 8.0, 0.3, 7.0, '#ddd7ca');
    bx(b, F, mu, mv, 0.68, 6.8, 0.3, 5.8, '#e3ddd1');
    bx(b, F, mu, mv, 0.98, 6.1, 1.0, 4.1, C.granito);
    bx(b, F, mu, mv, 1.98, 4.9, 0.35, 2.9, '#d9d4c8');
    bx(b, F, mu, mv, 2.33, 4.6, 3.6, 2.6, C.marmol);
    for (const su of [-1, 1]) for (const sv of [-1, 1]) bx(b, F, mu + su * 2.25, mv + sv * 1.25, 2.33, 0.45, 3.6, 0.45, '#efebe2');
    bx(b, F, mu, mv, 5.93, 5.3, 0.25, 3.3, '#d9d4c8');
    bx(b, F, mu, mv, 6.18, 5.6, 0.45, 3.6, C.marmol);
    bx(b, F, mu, mv, 6.63, 4.9, 0.45, 2.9, '#e9e5dc');
    // relieves de bronce en los costados, placas con la dedicatoria al frente y atrás, una corona de laurel al frente
    for (const sv of [-1, 1]) {
      const f = { F, ax: 'v', at: mv + sv * 1.3, out: sv };
      win(b, f, mu, 2.9, 3.0, 2.2, 0.1, C.bronce);
      win(b, f, mu, 3.05, 2.7, 1.9, 0.14, C.bronce2);
      if (!low) for (let k = 0; k < 5; k++) win(b, f, mu - 1.05 + k * 0.52, 3.2, 0.26, 1.1 + (k % 2) * 0.35, 0.2, C.bronce);
    }
    for (const su of [-1, 1]) {
      const f = { F, ax: 'u', at: mu + su * 2.3, out: su };
      win(b, f, mv, 3.0, 1.7, 1.2, 0.1, C.bronce);
      win(b, f, mv, 3.15, 1.45, 0.08, 0.14, '#c9b98a'); win(b, f, mv, 3.55, 1.25, 0.08, 0.14, '#c9b98a'); win(b, f, mv, 3.95, 1.45, 0.08, 0.14, '#c9b98a');
      disc(b, f, mv, 5.05, 0.5, 0.12, C.bronce, 0, PRIM.cyl12); disc(b, f, mv, 5.05, 0.34, 0.16, C.marmol, 0, PRIM.cyl12);
    }
    // cadenas bajas entre postes de bronce alrededor de las gradas
    for (const su of [-1, 1]) for (const sv of [-1, 1]) bx(b, F, mu + su * 4.4, mv + sv * 3.9, 0.08, 0.22, 0.9, 0.22, C.bronce);
    if (!low) {
      for (const sv of [-1, 1]) beam(b, W3(F, mu - 4.4, 0.85, mv + sv * 3.9), W3(F, mu + 4.4, 0.85, mv + sv * 3.9), 0.05, C.bronce);
      for (const su of [-1, 1]) beam(b, W3(F, mu + su * 4.4, 0.85, mv - 3.9), W3(F, mu + su * 4.4, 0.85, mv + 3.9), 0.05, C.bronce);
    }

    // --- la estatua: el caballo al paso con la mano derecha levantada y Bolívar de uniforme con el bicornio en alto ---
    // x hacia adelante (al este, hacia Chile), z al lado (al norte), y desde el plinto
    const Y0 = 7.08, BZ = C.bronce, BZ2 = C.bronce2;
    const L = (x, y, z) => W3(F, mu + x, Y0 + y, mv + z);
    const ell = (x, y, z, sx, sy, sz, col = BZ) => { const [px, py, pz] = L(x, y, z); b.addGeometry(PRIM.sphere, M(px, py, pz, sx, sy, sz, F.ry), col); };
    const limb = (pts, t0, t1, col = BZ) => { for (let i = 0; i + 1 < pts.length; i++) { const k = i / Math.max(1, pts.length - 2); beam(b, L(...pts[i]), L(...pts[i + 1]), t0 + (t1 - t0) * k, col); } };
    // el caballo
    ell(0, 2.05, 0, 2.5, 1.12, 0.92);
    ell(0.95, 2.08, 0, 1.05, 1.08, 0.86);
    ell(-0.95, 2.12, 0, 1.1, 1.12, 0.94);
    limb([[1.1, 2.35, 0], [1.6, 3.3, 0]], 0.62, 0.48);
    limb([[1.55, 3.45, 0], [2.2, 2.95, 0]], 0.36, 0.3, BZ2);
    ell(2.22, 2.93, 0, 0.36, 0.3, 0.28, BZ2);
    for (const sz of [-0.1, 0.1]) beam(b, L(1.55, 3.55, sz), L(1.5, 3.85, sz * 1.6), 0.07, BZ2);
    limb([[1.05, 2.55, 0], [1.5, 3.55, 0]], 0.12, 0.08, '#3d3a2a');
    limb([[-1.45, 2.4, 0], [-1.7, 1.9, 0], [-1.75, 1.15, 0]], 0.22, 0.12, '#3d3a2a');
    const legs = [
      [[0.95, 1.7, 0.27], [1.0, 0.92, 0.27], [1.0, 0.12, 0.27]],
      [[0.95, 1.7, -0.27], [1.38, 1.18, -0.27], [1.22, 0.72, -0.27]],
      [[-0.95, 1.78, 0.29], [-1.18, 0.9, 0.29], [-1.06, 0.12, 0.29]],
      [[-0.95, 1.78, -0.29], [-1.0, 0.86, -0.29], [-0.84, 0.12, -0.29]],
    ];
    for (const l of legs) { limb(l, 0.3, 0.17); const e = l[l.length - 1]; ell(e[0], e[1] - 0.04, e[2], 0.24, 0.16, 0.24, '#3d3a2a'); }
    // la montura y la manta
    bx(b, F, mu, mv, Y0 + 2.55, 0.9, 0.22, 1.02, BZ2);
    bx(b, F, mu - 0.1, mv, Y0 + 2.15, 1.25, 0.55, 1.0, '#45422f');
    // el jinete
    for (const sz of [-1, 1]) limb([[0.05, 2.75, sz * 0.36], [0.45, 2.3, sz * 0.52], [0.35, 1.62, sz * 0.54]], 0.24, 0.18);
    for (const sz of [-1, 1]) ell(0.42, 1.55, sz * 0.54, 0.34, 0.18, 0.18, '#3d3a2a');
    limb([[0, 2.72, 0], [0.08, 3.72, 0]], 0.56, 0.5);
    // la capa, caída sobre la grupa
    ell(-0.32, 3.05, 0, 0.42, 1.15, 0.78, BZ2);
    for (const sz of [-0.3, 0.3]) ell(0.08, 3.68, sz, 0.26, 0.12, 0.24, BZ2);
    ell(0.12, 4.02, 0, 0.36, 0.4, 0.34);
    limb([[0.12, 3.62, 0.3], [0.38, 3.18, 0.36], [0.72, 3.02, 0.14]], 0.16, 0.13);
    limb([[0.12, 3.62, -0.3], [0.32, 4.02, -0.46], [0.42, 4.55, -0.42]], 0.16, 0.13);
    // el bicornio en la mano derecha y la espada al cinto
    { const [x, y, z] = L(0.44, 4.72, -0.42); b.addGeometry(PRIM.box, M(x, y, z, 0.72, 0.22, 0.26, F.ry, 0.2), BZ2); }
    limb([[-0.05, 2.62, 0.5], [-0.5, 1.88, 0.56]], 0.06, 0.05, '#3d3a2a');
    // las riendas
    beam(b, L(0.72, 3.02, 0.14), L(2.05, 3.0, 0.1), 0.03, '#3d3a2a');
  }

  // ---------- el Unipark Hotel sobre el Unicentro ----------
  unipark(b, gl, t) {
    const { bx, cy, win, P, low, pools, g } = t;
    const F = FU;
    // zócalo de dos pisos del Unicentro sobre la planta de OSM (con su entrante al fondo)
    bx(b, F, 14.45, 5.85, 0, 28.9, 8, 11.7, C.zocalo);
    bx(b, F, 9.95, 12.9, 0, 19.9, 8, 2.4, C.zocalo);
    bx(b, F, 23.05, 14.15, 0, 6.3, 8, 4.9, C.zocalo);
    bx(b, F, 14.45, 7.1, 7.7, 29.3, 0.5, 14.6, C.moldura);
    const fS = { F, ax: 'v', at: 0, out: -1 }, fW = { F, ax: 'u', at: 0, out: -1 };
    // planta baja: locales con vitrina entre pilares, y la entrada del hotel con su marquesina
    for (let k = 0; k < 8; k++) {
      const u = 1.8 + k * 3.6;
      win(b, fS, u - 1.8, 0, 0.6, 4.2, 0.5, '#cfc8b8');
      if (k === 1 || k === 2) continue;
      win(hash(k, 7) > 0.3 ? gl : b, fS, u, 0.4, 3.0, 2.9, 0.12, '#42566a');
      win(b, fS, u, 3.4, 3.2, 0.55, 0.2, ['#8a1c24', '#1f4e79', '#2e6b3c', '#b5651d'][k % 4]);
    }
    win(b, fS, 28.6, 0, 0.6, 4.2, 0.5, '#cfc8b8');
    win(gl, fS, 7.2, 0.1, 6.4, 3.3, 0.12, '#5b6f80');
    bx(b, F, 7.2, -1.3, 3.5, 7.2, 0.35, 2.6, C.marquesina);
    for (const u of [4.0, 10.4]) bx(b, F, u, -2.4, 0, 0.14, 3.5, 0.14, '#9aa3ab');
    { const [x, z] = P(F, 7.2, -1.6); pools.push([x, z, 9, 0.3]); }
    // primer piso: franja de ventanas corrida y el letrero del Unicentro
    win(b, fS, 14.45, 4.8, 28.4, 2.2, 0.08, C.vidrio);
    for (let k = 0; k < 14; k++) win(hash(k, 3) > 0.5 ? gl : b, fS, 1.3 + k * 2.03, 4.95, 1.7, 1.9, 0.12, C.franja);
    for (let v = 1.5; v < 14; v += 2.4) win(b, fW, v, 4.95, 1.8, 1.9, 0.12, C.franja);
    // la torre de once pisos: franjas de vidrio entre antepechos claros, parteluces, aletas en las esquinas
    const T0 = 8.2, FH = 3.2, NF = 11, TOP = T0 + NF * FH;
    bx(b, F, 14.45, 7.1, T0, 28.1, NF * FH, 13.4, C.torre);
    const faces = [{ f: { F, ax: 'v', at: 0.4, out: -1 }, len: 28.1, c: 14.45 }, { f: { F, ax: 'v', at: 13.8, out: 1 }, len: 28.1, c: 14.45 }];
    for (const { f, len, c } of faces) for (let k = 0; k < NF; k++) {
      const y = T0 + k * FH + 0.8;
      win(b, f, c, y, len - 2.4, 1.95, 0.06, C.franja);
      const n = 8, wd = (len - 2.4) / n;
      for (let i = 0; i < n; i++) {
        const s = c - (len - 2.4) / 2 + wd * (i + 0.5);
        if (hash(i + k * 11, f.out) > 0.55) win(gl, f, s, y + 0.1, wd - 0.35, 1.75, 0.1, '#3a4b5a');
        if (i) win(b, f, s - wd / 2, y, 0.14, 1.95, 0.2, '#d9d1c1');
      }
      if (!low) win(b, f, c, y - 0.25, len - 2.2, 0.16, 0.22, C.moldura);
    }
    for (const { at, out } of [{ at: 0.4, out: -1 }, { at: 28.5, out: 1 }]) {
      const f = { F, ax: 'u', at, out };
      for (let k = 0; k < NF; k++) { const y = T0 + k * FH + 0.8; win(hash(k, at) > 0.5 ? gl : b, f, 7.1, y, 1.6, 1.95, 0.1, C.franja); if (!low) { win(b, f, 3.2, y, 1.1, 1.95, 0.1, C.franja); win(b, f, 11.0, y, 1.1, 1.95, 0.1, C.franja); } }
    }
    for (const u of [0.4, 28.5]) for (const v of [0.4, 13.8]) bx(b, F, u, v, T0 - 0.2, 0.6, NF * FH + 1.4, 0.6, C.aleta);
    // azotea: pretil, cuarto de máquinas, antena y el letrero que mira al parque
    bx(b, F, 14.45, 7.1, TOP, 28.5, 0.9, 13.8, C.aleta);
    bx(b, F, 14.45, 7.1, TOP + 0.9, 27.3, 0.05, 12.6, '#9b9890');
    bx(b, F, 16, 8.4, TOP, 8, 3.4, 5.6, '#d8d2c4');
    cy(b, F, 19, 9.5, TOP + 3.4, 0.06, 5, '#8f959c', PRIM.cyl6);
    for (const u of [9.5, 19.4]) bx(b, F, u, 1.0, TOP + 0.9, 0.18, 2.6, 0.18, '#5d636a');
    bx(b, F, 14.45, 1.0, TOP + 3.3, 11.4, 0.18, 0.18, '#5d636a');
    {
      const n = [-F.N[0], -F.N[1]];
      const s1 = this.h.sign('UNIPARK', 11, 2.4, { bg: '#1f3b63', fg: '#ffffff' });
      const [x1, z1] = wpt(F, 14.45, 0.85); g.add(this.h.put(s1, x1 - g.position.x, TOP + 2.2, z1 - g.position.z, n[0], n[1]));
      const s2 = this.h.sign('UNICENTRO', 9, 1.3, { bg: '#f4efe4', fg: '#8a1c24' });
      const [x2, z2] = wpt(F, 19.5, -0.12); g.add(this.h.put(s2, x2 - g.position.x, 7.0, z2 - g.position.z, n[0], n[1]));
      const s3 = this.h.sign('UNIPARK HOTEL', 5.4, 0.55, { bg: '#2c3e50', fg: '#f4e3b2' });
      const [x3, z3] = wpt(F, 7.2, -2.62); g.add(this.h.put(s3, x3 - g.position.x, 3.67, z3 - g.position.z, n[0], n[1]));
    }
  }
}
