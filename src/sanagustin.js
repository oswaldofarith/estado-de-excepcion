// La Iglesia de San Agustín y la Unidad Educativa San Agustín, en Pedro Moncayo entre Luis Urdaneta y Padre Solano,
// en el centro (diseño propio y simplificado a partir de fotos). La iglesia tiene la fachada hacia Urdaneta: dos torres
// distintas (la del oeste con un templete de columnas y cúpula rosada, la del este con un campanario alto y una linterna),
// una portada de columnas pareadas rosadas con el rosetón y San Agustín en el frontón, y atrás el crucero con su cúpula
// sobre un tambor de ventanas redondas y el ábside. Al este, sobre Urdaneta, una casona de soportales con columnas
// rosadas; a lo largo de Pedro Moncayo, el edificio blanco del colegio con sus letras amarillas, y adentro el patio con la
// cancha. La planta de la iglesia sale de OpenStreetMap; el colegio y la casona se ubicaron a partir de las fotos y del
// área del colegio en el mapa. Como en north.js, se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { glowMat } from './fx.js';

// ---------- marcos de referencia (x al este, z al sur) ----------
// u va a lo largo de la fachada y v hacia adentro de la manzana; N = (E.z, -E.x)
const fr = (O, E) => ({ O, E, N: [E[1], -E[0]], ry: Math.atan2(-E[1], E[0]) });
export function wpt(F, u, v) { return [F.O[0] + u * F.E[0] + v * F.N[0], F.O[1] + u * F.E[1] + v * F.N[1]]; }
// F0: la iglesia, con el eje de OSM; v = 0 es la fachada sobre Urdaneta y v crece hacia el ábside (al norte)
export const F0 = fr([-437.78, -448.84], [0.9818, 0.1897]);
// F1: la casona y el patio, alineados con Urdaneta; u = 0 es el borde este de la torre del este
export const F1 = fr(wpt(F0, 12.5, 0), [0.9935, 0.1138]);
// F2: el edificio del colegio, alineado con Pedro Moncayo; u = 0 es su fachada y v crece hacia Padre Solano
export const F2 = fr([-449.56, -494.8], [0.9653, 0.261]);
const rect = (F, u0, u1, v0, v1) => [wpt(F, u0, v0), wpt(F, u1, v0), wpt(F, u1, v1), wpt(F, u0, v1)].flat();
// la planta de la iglesia: nave y torres, crucero, presbiterio y ábside
const churchRing = () => {
  const p = [[-18, 0], [12.5, 0], [12.5, 27], [18, 27], [18, 37.5], [7, 37.5], [7, 42]];
  for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; p.push([6.5 * Math.cos(a), 42 + 6.5 * Math.sin(a)]); }
  p.push([-7, 42], [-7, 37.5], [-18, 37.5], [-18, 27]);
  return p.map(([u, v]) => wpt(F0, u, v)).flat();
};
export const SA = {
  church: churchRing(),
  link: rect(F0, 12.5, 14.6, 0.4, 16),
  casona: rect(F1, 1.5, 40, 2.2, 18),
  rear: rect(F1, 10, 38, 20, 40),
  wing: rect(F2, 0, 12, 0, 50),
  wallE: rect(F1, 37.7, 38.3, 18, 89.8),
  wallN: rect(F1, -10, 38.3, 89.2, 89.8),
  // portón entre el crucero y el colegio, sobre Pedro Moncayo
  gate: (() => { const a = wpt(F0, -18, 37.2), b = wpt(F2, 0.2, 0.3), d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), n = [-d[1] / l * 0.3, d[0] / l * 0.3]; return [a[0] - n[0], a[1] - n[1], b[0] - n[0], b[1] - n[1], b[0] + n[0], b[1] + n[1], a[0] + n[0], a[1] + n[1]]; })(),
  // lo que el mapa tenía en la manzana deja el lugar: la iglesia de OSM y los edificios de relleno
  exclusion: [wpt(F0, -19.5, -1.2), wpt(F1, 41, -2.2), wpt(F1, 39, 93.5), wpt(F2, -0.6, 50.6), wpt(F2, -0.6, -0.5), wpt(F0, -19.5, 38)].flat(),
  center: wpt(F1, 4, 44),
  spawn: { iglesia: wpt(F0, -2, -13.6), colegio: wpt(F2, -1.2, 25) },
};

const COL = {
  muro: '#d8d6d0', blanco: '#f3f1eb', rosa: '#b8586d', granate: '#7a2c40', oscuro: '#17141a', puerta: '#4a2c1e',
  vitral: '#2f4a7c', vitral2: '#7a4a2a', techo: '#8a8782', cupula: '#c9798b', piedra: '#cfc6b8', habito: '#1b1a1d',
  crema: '#efe3c6', rosaC: '#c96f82', persiana: '#8b9196', vidrio: '#2e3a44', gris: '#9a9893', grisO: '#6f6d6a',
  patio: '#b8b5ad', cancha: '#5f7f6a', linea: '#f4f4f0', reja: '#2b2d30', amarillo: '#e7b116',
};

const _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _m = new THREE.Matrix4();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();

export class SanAgustin {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world;
    const ex = SA.exclusion;
    w.exclusions.push({ x: SA.center[0], z: SA.center[1], r: 95, p: ex });
    for (const [F, u, v, r] of [[F0, -3, 22, 24], [F1, 14, 66, 30], [F2, 6, 25, 14]]) { const [x, z] = wpt(F, u, v); w.treeClear.push({ x, z, r }); }
    // el cerco genérico del campus de OSM cruzaría el patio y su portada quedaría sobre la vereda de Pedro Moncayo
    if (w.noCampus) w.noCampus.push(/^Unidad Educativa\s*-?\s*San Agust[ií]n$/i);
    for (const k of ['church', 'link', 'casona', 'rear', 'wing', 'wallE', 'wallN', 'gate']) north.solid(h.ccw(SA[k]));
    const [ix, iz] = wpt(F0, 0, 24), [cx2, cz2] = wpt(F2, 6, 25);
    lm.info.push({
      key: 'sanagustin', name: 'Iglesia de San Agustín',
      desc: 'En Pedro Moncayo y Luis Urdaneta, en el centro. Dos torres distintas, una portada de columnas rosadas con el rosetón y San Agustín en el frontón, y una cúpula rosada sobre el crucero.',
      r: 32, x: ix, z: iz, short: 'San Agustín', big: true,
    });
    lm.info.push({
      key: 'colegiosanagustin', name: 'Unidad Educativa San Agustín',
      desc: 'El colegio junto a la iglesia, a lo largo de Pedro Moncayo hasta Padre Solano: un edificio blanco de cinco pisos con letras amarillas, una casona de soportales sobre Urdaneta y el patio con la cancha.',
      r: 28, x: cx2, z: cz2, short: 'Colegio San Agustín',
    });
    north.site('sanagustin', SA.center[0], SA.center[1], 70, (site) => this.build(site));
    // ?en=sanagustin: en la vereda sur de Urdaneta, frente a la fachada; ?en=colegiosanagustin: frente al colegio
    const [sx, sz] = SA.spawn.iglesia, [kx, kz] = SA.spawn.colegio;
    lm.pos.sanagustin = lm.pos.iglesiasanagustin = [sx - 25, sz - 25];
    lm.pos.colegiosanagustin = [kx - 25, kz - 25];
  }

  build() {
    const low = this.north.lowSpec;
    const [gx, gz] = SA.center;
    const g = new THREE.Group();
    g.position.set(gx, heightAt(gx, gz), gz);
    const b = new Builder(), gl = new Builder();
    const P = (F, u, v) => { const [x, z] = wpt(F, u, v); return [x - gx, z - gz]; };
    // caja con centro (u, v) y base y; lu a lo largo de u, lv a lo largo de v
    const bx = (B, F, u, v, y, lu, hh, lv, col, rx = 0, rz = 0, ry = 0) => {
      const [x, z] = P(F, u, v);
      B.addGeometry(PRIM.box, M(x, y + hh / 2, z, lu, hh, lv, F.ry + ry, rx, rz), col);
    };
    const cy = (B, F, u, v, y, r, hh, col, prim = PRIM.cyl8, rTop = 1) => {
      const [x, z] = P(F, u, v);
      B.addGeometry(prim, M(x, y + hh / 2, z, r * 2, hh, r * 2, F.ry), col);
    };
    // disco con el eje hacia afuera de una cara: ax 'v' (caras que miran a ±N) o 'u' (caras que miran a ±E)
    const dk = (B, F, u, v, y, r, t, col, ax = 'v', prim = PRIM.cyl12) => {
      const [x, z] = P(F, u, v);
      if (ax === 'v') B.addGeometry(prim, M(x, y, z, r * 2, t, r * 2, F.ry, Math.PI / 2), col);
      else B.addGeometry(prim, M(x, y, z, r * 2, t, r * 2, F.ry, 0, Math.PI / 2), col);
    };
    // vano en arco sobre una cara: s es la posición a lo largo de la cara, f la cara, o la distancia hacia afuera
    // f = { F, ax: 'v'|'u', at: coordenada de la cara, out: ±1 }
    const arch = (B, f, s, y0, wd, hh, t, col, o = 0) => {
      const rec = hh - wd / 2, off = f.at + f.out * (t / 2 + o);
      if (f.ax === 'v') {
        bx(B, f.F, s, off, y0, wd, rec, t, col);
        dk(B, f.F, s, off, y0 + rec, wd / 2, t, col, 'v');
      } else {
        bx(B, f.F, off, s, y0, t, rec, wd, col);
        dk(B, f.F, off, s, y0 + rec, wd / 2, t, col, 'u');
      }
    };
    const win = (B, f, s, y0, wd, hh, t, col, o = 0) => {
      const off = f.at + f.out * (t / 2 + o);
      if (f.ax === 'v') bx(B, f.F, s, off, y0, wd, hh, t, col); else bx(B, f.F, off, s, y0, t, hh, wd, col);
    };
    const roundW = (B, f, s, y, r, t, col, o = 0) => {
      const off = f.at + f.out * (t / 2 + o);
      if (f.ax === 'v') dk(B, f.F, s, off, y, r, t, col, 'v'); else dk(B, f.F, off, s, y, r, t, col, 'u');
    };
    // ventana en arco con marco: moldura blanca, vidrio (que brilla de noche) y alféizar
    const archWin = (f, s, y0, wd, hh, frame = COL.blanco, glass = COL.vitral, lit = true) => {
      arch(b, f, s, y0 - 0.15, wd + 0.4, hh + 0.35, 0.12, frame);
      arch(lit ? gl : b, f, s, y0, wd, hh, 0.2, glass);
      win(b, f, s, y0 - 0.35, wd + 0.6, 0.22, 0.3, frame);
    };
    // viga entre dos puntos (en coordenadas del grupo)
    const beam = (B, a, c, t, col, t2 = t) => {
      _d.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      const L = _d.length(); _d.normalize();
      _q.setFromUnitVectors(_y, _d);
      _m.compose(_p.set((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2), _q, _s.set(t, L, t2));
      B.addGeometry(PRIM.box, _m, col);
    };
    const W3 = (F, u, y, v) => { const [x, z] = P(F, u, v); return [x, y, z]; };
    // cuadrilátero con la cara hacia "hint" (en el marco: [du, dy, dv])
    const _c = new THREE.Color();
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
    // prisma de perfil convexo [s, y] extruido de a0 a a1: ax 'v' (s = u, se extruye en v) o 'u' (s = v, se extruye en u)
    const extrude = (B, F, prof, a0, a1, col, ax = 'v') => {
      const pt = (s, y, a) => (ax === 'v' ? [s, y, a] : [a, y, s]);
      const cap = (a, sg) => quad(B, F, prof.map(([s, y]) => pt(s, y, a)), ax === 'v' ? [0, 0, sg] : [sg, 0, 0], col);
      cap(a0, -1); cap(a1, 1);
      let cs = 0, cyy = 0; for (const [s, y] of prof) { cs += s; cyy += y; } cs /= prof.length; cyy /= prof.length;
      for (let i = 0; i < prof.length; i++) {
        const [s0, y0] = prof[i], [s1, y1] = prof[(i + 1) % prof.length];
        let ns = y1 - y0, ny = -(s1 - s0);
        if (ns * ((s0 + s1) / 2 - cs) + ny * ((y0 + y1) / 2 - cyy) < 0) { ns = -ns; ny = -ny; }
        quad(B, F, [pt(s0, y0, a0), pt(s1, y1, a0), pt(s1, y1, a1), pt(s0, y0, a1)], ax === 'v' ? [ns, ny, 0] : [0, ny, ns], col);
      }
    };
    // nervaduras sobre una cúpula (media esfera de radio R y alto Hd con la base en y0)
    const ribs = (F, u, v, y0, R, Hd, n, col, t = 0.18) => {
      const steps = low ? 3 : 4;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, du = Math.cos(a), dv = Math.sin(a);
        for (let i = 0; i < steps; i++) {
          const e0 = (i / steps) * (Math.PI / 2), e1 = ((i + 1) / steps) * (Math.PI / 2), o = 1.02;
          const p0 = W3(F, u + du * R * o * Math.cos(e0), y0 + Hd * o * Math.sin(e0), v + dv * R * o * Math.cos(e0));
          const p1 = W3(F, u + du * R * o * Math.cos(e1), y0 + Hd * o * Math.sin(e1), v + dv * R * o * Math.cos(e1));
          beam(b, p0, p1, t, col);
        }
      }
    };
    const cross = (F, u, v, y, hh = 2, col = COL.blanco) => {
      bx(b, F, u, v, y, 0.18, hh, 0.18, col);
      bx(b, F, u, v, y + hh * 0.62, hh * 0.5, 0.16, 0.16, col);
    };
    // cornisa: una banda blanca un poco más grande que la caja
    const cornice = (F, u, v, y, lu, lv, hh = 0.55, over = 0.35, col = COL.blanco) => bx(b, F, u, v, y, lu + over * 2, hh, lv + over * 2, col);

    this.church(b, gl, { bx, cy, dk, arch, win, roundW, archWin, beam, W3, quad, extrude, ribs, cross, cornice, low });
    this.casona(b, gl, { bx, cy, dk, arch, win, roundW, archWin, beam, W3, quad, extrude, cornice, low });
    this.school(b, gl, { bx, cy, dk, arch, win, roundW, archWin, beam, W3, quad, extrude, cornice, low, g });

    g.add(this.north.mesh(b));
    if (gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- la iglesia ----------
  church(b, gl, t) {
    const { bx, cy, dk, arch, win, roundW, archWin, beam, W3, quad, extrude, ribs, cross, cornice, low } = t;
    const F = F0, C = COL;
    const front = { F, ax: 'v', at: 0, out: -1 };
    // atrio: piso claro y dos gradas frente a la portada
    bx(b, F, -2.75, -1.3, 0, 31.5, 0.06, 2.6, '#c9c6bf');
    bx(b, F, 0, -0.9, 0, 13, 0.2, 1.8, '#d9d6cf');
    bx(b, F, 0, -0.45, 0, 13, 0.4, 0.9, '#dedbd4');
    // bolardos de media esfera a lo largo del atrio (menos frente a la puerta)
    if (!low) for (let u = -17.4; u <= 12.2; u += 1.75) if (Math.abs(u) > 3.4) { const [x, , z] = t.W3(F, u, 0, -2.35); b.addGeometry(PRIM.hemi, M(x, 0, z, 0.66, 0.7, 0.66), '#8e8c88'); }

    // --- cuerpo: nave, naves laterales, capilla del oeste, crucero, presbiterio y ábside ---
    bx(b, F, 0, 13.5, 0, 12, 19, 27, C.muro);
    bx(b, F, -9.25, 13.5, 0, 6.5, 13, 27, C.muro);
    bx(b, F, 9.25, 13.5, 0, 6.5, 13, 27, C.muro);
    bx(b, F, -15.25, 13.5, 0, 5.5, 11.5, 27, C.muro);
    bx(b, F, 0, 32.25, 0, 36, 19, 10.5, C.muro);
    bx(b, F, 0, 39.75, 0, 14, 16, 4.5, C.muro);
    cy(b, F, 0, 42, 0, 6.5, 15, C.muro, PRIM.cyl16);
    cornice(F, 0, 13.5, 18.6, 12, 27, 0.5, 0.25);
    cornice(F, -9.25, 15.75, 12.6, 6.5, 22.5, 0.45, 0.25);
    cornice(F, 9.25, 15.75, 12.6, 6.5, 22.5, 0.45, 0.25);
    cornice(F, -15.25, 13.5, 11.1, 5.5, 27, 0.45, 0.25);
    cornice(F, 0, 32.25, 18.6, 36, 10.5, 0.5, 0.25);
    cornice(F, 0, 39.75, 15.6, 14, 4.5, 0.45, 0.2);
    cy(b, F, 0, 42, 14.6, 6.8, 0.5, C.blanco, PRIM.cyl16);
    // techos: a dos aguas en la nave y el crucero, planos en las naves laterales, media cúpula en el ábside
    extrude(b, F, [[-6.3, 19], [6.3, 19], [0, 22.3]], 0.2, 27, C.techo, 'v');
    extrude(b, F, [[27, 19], [37.5, 19], [32.25, 22.3]], -18.2, 18.2, C.techo, 'u');
    for (const [u, lu] of [[-9.25, 6.3], [9.25, 6.3], [-15.25, 5.3]]) bx(b, F, u, 13.5, u === -15.25 ? 11.5 : 13, lu, 0.25, 26.6, C.techo);
    bx(b, F, 0, 39.75, 16, 13.8, 0.3, 4.3, C.techo);
    { const [x, , z] = W3(F, 0, 0, 42); b.addGeometry(PRIM.hemi, M(x, 15, z, 13, 7, 13), C.techo); }

    // ventanas laterales: capilla del oeste, nave lateral del este, claristorio de la nave y el crucero
    const west = { F, ax: 'u', at: -18, out: -1 }, east = { F, ax: 'u', at: 12.5, out: 1 };
    for (let v = 18; v <= 25; v += 3.5) archWin(east, v, 5.2, 1.3, 3.4);
    for (let v = 3.5; v <= 25; v += 4.4) { archWin(west, v, 4.6, 1.3, 3.6); if (v + 2.2 < 26.5) win(b, west, v + 2.2, 0.4, 0.5, 10.7, 0.12, C.rosa); }
    for (const [at, out] of [[-6, -1], [6, 1]]) for (let v = 9; v <= 25; v += 4) archWin({ F, ax: 'u', at, out }, v, 14.2, 1.2, 3.2);
    for (const [at, out] of [[-18, -1], [18, 1]]) {
      const f = { F, ax: 'u', at, out };
      roundW(b, f, 32.25, 13.2, 2.1, 0.12, C.blanco); roundW(gl, f, 32.25, 13.2, 1.7, 0.2, C.vitral);
      arch(b, f, 32.25, 0, 2.6, 4.6, 0.12, C.blanco); arch(b, f, 32.25, 0.05, 2.1, 4.3, 0.2, C.puerta);
      win(b, f, 27.4, 0, 0.7, 18.6, 0.14, C.rosa); win(b, f, 37.1, 0, 0.7, 18.6, 0.14, C.rosa);
    }
    for (const s of [-14, -9, 9, 14]) archWin({ F, ax: 'v', at: 37.5, out: 1 }, s, 6.5, 1.4, 4.2);
    // ventanas altas del ábside, en abanico
    for (let k = 1; k <= 3; k++) {
      const a = (k / 4) * Math.PI, du = Math.cos(a), dv = Math.sin(a);
      const ry = Math.atan2(du, -dv); // perpendicular a la normal (du, dv) en el marco
      for (const [r, wd, hh, col, B, y] of [[6.58, 1.7, 5.4, C.blanco, b, 6.6], [6.66, 1.3, 5.0, C.vitral, gl, 6.8]]) {
        const [x, z] = W3(F, du * r, 0, 42 + dv * r).filter((_, i) => i !== 1);
        B.addGeometry(PRIM.box, M(x, y + (hh - wd / 2) / 2, z, wd, hh - wd / 2, 0.14, F.ry + ry), col);
        B.addGeometry(PRIM.cyl12, M(x, y + hh - wd / 2, z, wd, 0.14, wd, F.ry + ry, Math.PI / 2), col);
      }
    }

    // --- cúpula del crucero: tambor con ventanas redondas, cúpula rosada con nervaduras blancas, linterna y cruz ---
    const dv0 = 32.25;
    cy(b, F, 0, dv0, 19, 5.2, 0.9, C.blanco, PRIM.cyl16);
    cy(b, F, 0, dv0, 19.9, 4.8, 4.2, C.muro, PRIM.cyl16);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8, du = Math.cos(a), dv = Math.sin(a);
      const [x, y, z] = W3(F, du * 4.86, 22, dv0 + dv * 4.86);
      b.addGeometry(PRIM.cyl12, M(x, y, z, 1.9, 0.12, 1.9, F.ry + Math.atan2(du, -dv), Math.PI / 2), C.blanco);
      const [x2, , z2] = W3(F, du * 4.93, 22, dv0 + dv * 4.93);
      gl.addGeometry(PRIM.cyl12, M(x2, 22, z2, 1.4, 0.14, 1.4, F.ry + Math.atan2(du, -dv), Math.PI / 2), C.vitral2);
      // pilastras rosadas entre ventanas
      const a2 = a + Math.PI / 8, [x3, , z3] = W3(F, Math.cos(a2) * 4.85, 0, dv0 + Math.sin(a2) * 4.85);
      b.addGeometry(PRIM.box, M(x3, 22, z3, 0.55, 4.2, 0.3, F.ry + Math.atan2(Math.cos(a2), -Math.sin(a2))), C.rosa);
    }
    cy(b, F, 0, dv0, 24.1, 5.3, 0.6, C.blanco, PRIM.cyl16);
    { const [x, , z] = W3(F, 0, 0, dv0); b.addGeometry(PRIM.hemi, M(x, 24.6, z, 10, 11, 10), C.cupula); }
    ribs(F, 0, dv0, 24.6, 5, 5.5, low ? 8 : 12, C.blanco, 0.22);
    cy(b, F, 0, dv0, 29.6, 1.1, 0.4, C.blanco);
    cy(b, F, 0, dv0, 30, 0.85, 1.7, C.muro);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; const [x, , z] = W3(F, Math.cos(a) * 0.88, 0, dv0 + Math.sin(a) * 0.88); b.addGeometry(PRIM.box, M(x, 30.65, z, 0.45, 0.9, 0.45, F.ry + a), C.oscuro); }
    { const [x, , z] = W3(F, 0, 0, dv0); b.addGeometry(PRIM.hemi, M(x, 31.7, z, 2, 1.3, 2), C.cupula); }
    cross(F, 0, dv0, 32.7, 2.2);

    // --- torres ---
    const tower = (cu, west) => {
      const S = 6.5, v = 3.25;
      bx(b, F, cu, v, 0, S, 19, S, C.muro);
      for (const du of [-1, 1]) bx(b, F, cu + du * (S / 2 - 0.3), -0.25, 0.4, 0.7, 18.4, 0.5, C.rosa);
      bx(b, F, cu, -0.4, 0, S + 0.4, 0.4, 0.8, C.blanco);
      cornice(F, cu, v, 8.8, S, S, 0.45, 0.25);
      cornice(F, cu, v, 18.9, S, S, 0.6, 0.4);
      archWin(front, cu, 3.4, 1.5, 3.6, C.blanco, C.vitral2);
      roundW(b, front, cu, 12, 1.05, 0.12, C.blanco); roundW(gl, front, cu, 12, 0.8, 0.2, C.vitral);
      archWin(front, cu, 14.4, 1.2, 3.0, C.blanco, C.vitral);
      const side = { F, ax: 'u', at: cu + (west ? -S / 2 : S / 2), out: west ? -1 : 1 };
      roundW(b, side, v, 16, 0.9, 0.12, C.blanco); roundW(b, side, v, 16, 0.68, 0.2, C.oscuro);
      // campanario: arcos abiertos (oscuros) en las cuatro caras y pilastras rosadas en las esquinas
      const S2 = 6.0, y2 = 19.5, h2 = west ? 6.2 : 7.4;
      bx(b, F, cu, v, y2, S2, h2, S2, C.muro);
      for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bx(b, F, cu + du * (S2 / 2 - 0.25), v + dv * (S2 / 2 - 0.25), y2, 0.65, h2, 0.65, C.rosa);
      const faces = [{ F, ax: 'v', at: v - S2 / 2, out: -1, s: cu }, { F, ax: 'v', at: v + S2 / 2, out: 1, s: cu }, { F, ax: 'u', at: cu - S2 / 2, out: -1, s: v }, { F, ax: 'u', at: cu + S2 / 2, out: 1, s: v }];
      for (const f of faces) {
        arch(b, f, f.s, y2 + 0.7, 2.7, h2 - 1.4, 0.12, C.blanco);
        arch(b, f, f.s, y2 + 0.85, 2.2, h2 - 1.7, 0.2, C.oscuro);
        win(b, f, f.s, y2 + 0.5, 2.6, 0.5, 0.25, C.blanco, 0.05);
      }
      // la campana, que se ve por los arcos
      { const [x, , z] = W3(F, cu, 0, v); b.addGeometry(PRIM.cone8, M(x, y2 + h2 - 2.8, z, 1.5, 1.6, 1.5), '#5a4a2e'); }
      cornice(F, cu, v, y2 + h2, S2, S2, 0.6, 0.35);
      // cuerpo de las ventanas redondas
      const S3 = 5.2, y3 = y2 + h2 + 0.6, h3 = west ? 3.0 : 3.4;
      bx(b, F, cu, v, y3, S3, h3, S3, C.muro);
      for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bx(b, F, cu + du * (S3 / 2 - 0.2), v + dv * (S3 / 2 - 0.2), y3, 0.5, h3, 0.5, C.rosa);
      const f3 = [{ F, ax: 'v', at: v - S3 / 2, out: -1, s: cu }, { F, ax: 'v', at: v + S3 / 2, out: 1, s: cu }, { F, ax: 'u', at: cu - S3 / 2, out: -1, s: v }, { F, ax: 'u', at: cu + S3 / 2, out: 1, s: v }];
      for (const f of f3) { roundW(b, f, f.s, y3 + h3 / 2, 0.95, 0.12, C.blanco); roundW(b, f, f.s, y3 + h3 / 2, 0.72, 0.2, C.oscuro); }
      cornice(F, cu, v, y3 + h3, S3, S3, 0.5, 0.3);
      const y4 = y3 + h3 + 0.5;
      if (west) {
        // templete: anillo de ocho columnas alrededor de un tambor, con cúpula rosada nervada
        cy(b, F, cu, v, y4, 2.55, 0.35, C.blanco, PRIM.cyl16);
        cy(b, F, cu, v, y4 + 0.35, 1.7, 3.0, C.muro, PRIM.cyl12);
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; cy(b, F, cu + Math.cos(a) * 2.2, v + Math.sin(a) * 2.2, y4 + 0.35, 0.17, 3.0, C.rosa, PRIM.cyl6); }
        cy(b, F, cu, v, y4 + 3.35, 2.6, 0.45, C.blanco, PRIM.cyl16);
        const [x, , z] = W3(F, cu, 0, v);
        b.addGeometry(PRIM.hemi, M(x, y4 + 3.8, z, 4.6, 5, 4.6), C.cupula);
        ribs(F, cu, v, y4 + 3.8, 2.3, 2.5, 8, C.blanco, 0.14);
        cy(b, F, cu, v, y4 + 6.2, 0.4, 0.8, C.muro);
        b.addGeometry(PRIM.sphere, M(x, y4 + 7.15, z, 0.5, 0.5, 0.5), C.blanco);
        cross(F, cu, v, y4 + 7.3, 1.6);
      } else {
        // linterna cuadrada con arcos, techo de cuatro aguas, remate y cruz
        bx(b, F, cu, v, y4, 2.5, 2.6, 2.5, C.muro);
        for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bx(b, F, cu + du * 1.1, v + dv * 1.1, y4, 0.35, 2.6, 0.35, C.rosa);
        for (const f of [{ F, ax: 'v', at: v - 1.25, out: -1, s: cu }, { F, ax: 'v', at: v + 1.25, out: 1, s: cu }, { F, ax: 'u', at: cu - 1.25, out: -1, s: v }, { F, ax: 'u', at: cu + 1.25, out: 1, s: v }]) arch(b, f, f.s, y4 + 0.4, 1.0, 1.8, 0.15, C.oscuro);
        cornice(F, cu, v, y4 + 2.6, 2.5, 2.5, 0.3, 0.2);
        const [x, , z] = W3(F, cu, 0, v);
        b.addGeometry(PRIM.cone4, M(x, y4 + 2.9 + 0.7, z, 3.9, 1.4, 3.9, F.ry + Math.PI / 4), C.cupula);
        b.addGeometry(PRIM.sphere, M(x, y4 + 4.6, z, 0.75, 0.9, 0.75), C.blanco);
        cross(F, cu, v, y4 + 5.0, 1.6);
      }
    };
    tower(-9.25, true);
    tower(9.25, false);

    // --- portada central: dos cuerpos con columnas pareadas rosadas, puerta en arco, rosetón y frontón ---
    bx(b, F, 0, -0.3, 0, 12, 17.2, 0.6, C.muro);
    bx(b, F, 0, -0.65, 0, 12.6, 0.4, 1.1, C.blanco);
    const cols = [-5.35, -4.45, -2.25, 2.25, 4.45, 5.35];
    for (const u of cols) {
      bx(b, F, u, -0.95, 0.4, 0.85, 0.6, 0.85, C.blanco);
      cy(b, F, u, -0.95, 1.0, 0.32, 8.3, C.rosa, PRIM.cyl8);
      bx(b, F, u, -0.95, 9.2, 0.85, 0.45, 0.85, C.blanco);
    }
    bx(b, F, 0, -0.85, 9.65, 12.8, 1.0, 1.1, C.blanco);
    // puerta principal abierta, con su moldura y un pequeño frontón encima
    arch(b, front, 0, 0.4, 3.9, 7.0, 0.12, C.blanco, 0.6);
    arch(b, front, 0, 0.4, 3.2, 6.6, 0.25, '#120f0c', 0.6);
    extrude(b, F, [[-2.0, 7.65], [2.0, 7.65], [0, 8.85]], -1.15, -0.6, C.blanco, 'v');
    bx(b, F, 0, -0.95, 7.45, 4.4, 0.25, 0.7, C.blanco);
    // nichos a los lados de la puerta, entre las columnas
    for (const s of [-3.35, 3.35]) { arch(b, front, s, 2.6, 1.0, 2.6, 0.1, C.blanco, 0.6); arch(b, front, s, 2.75, 0.75, 2.3, 0.15, C.granate, 0.6); }
    // segundo cuerpo: columnas, rosetón y dos ventanas en arco
    for (const u of [-5.35, -4.45, 4.45, 5.35]) {
      bx(b, F, u, -0.95, 10.65, 0.75, 0.45, 0.75, C.blanco);
      cy(b, F, u, -0.95, 11.1, 0.27, 5.0, C.rosa, PRIM.cyl8);
      bx(b, F, u, -0.95, 16.1, 0.75, 0.4, 0.75, C.blanco);
    }
    roundW(b, front, 0, 13.5, 2.15, 0.15, C.blanco, 0.6);
    roundW(gl, front, 0, 13.5, 1.75, 0.22, C.vitral, 0.6);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI; beam(gl, W3(F, Math.cos(a) * 1.7, 13.5 + Math.sin(a) * 1.7, -0.98), W3(F, -Math.cos(a) * 1.7, 13.5 - Math.sin(a) * 1.7, -0.98), 0.1, C.blanco); }
    for (const s of [-3.25, 3.25]) archWin({ F, ax: 'v', at: -0.6, out: -1 }, s, 11.6, 1.05, 3.3);
    bx(b, F, 0, -0.9, 16.5, 13.2, 0.7, 1.4, C.blanco);
    // frontón con molduras blancas y San Agustín encima
    extrude(b, F, [[-6.3, 17.2], [6.3, 17.2], [0, 21.2]], -1.0, 0, C.muro, 'v');
    {
      const yb = 17.2, ya = 21.2;
      beam(b, W3(F, -6.6, yb - 0.05, -1.1), W3(F, 0, ya + 0.3, -1.1), 0.42, C.blanco, 0.55);
      beam(b, W3(F, 6.6, yb - 0.05, -1.1), W3(F, 0, ya + 0.3, -1.1), 0.42, C.blanco, 0.55);
      roundW(b, front, 0, 18.7, 0.75, 0.12, C.blanco, 1.0);
      roundW(b, front, 0, 18.7, 0.55, 0.16, C.granate, 1.0);
      bx(b, F, 0, -0.4, 21.1, 1.2, 1.0, 1.2, C.blanco);
      // la estatua: hábito negro, capa, cabeza, mitra y el brazo derecho levantado
      const [x, , z] = W3(F, 0, 0, -0.4);
      b.addGeometry(PRIM.cyl8, M(x, 22.1 + 0.8, z, 0.8, 1.6, 0.75, F.ry), C.habito);
      b.addGeometry(PRIM.cone8, M(x, 22.1 + 0.35, z, 1.15, 0.7, 1.05, F.ry), C.habito);
      b.addGeometry(PRIM.sphere, M(x, 24.05, z, 0.42, 0.48, 0.42), C.piedra);
      b.addGeometry(PRIM.cone4, M(x, 24.55, z, 0.38, 0.5, 0.3, F.ry + Math.PI / 4), C.blanco);
      beam(b, W3(F, 0.3, 23.3, -0.4), W3(F, 0.75, 24.6, -0.55), 0.2, C.habito);
      beam(b, W3(F, -0.3, 23.3, -0.4), W3(F, -0.55, 22.6, -0.75), 0.2, C.habito);
      beam(b, W3(F, -0.55, 22.4, -0.75), W3(F, -0.6, 24.2, -0.8), 0.07, '#d9b44a');
    }

    // --- capilla del oeste, más baja, con su puerta, ojo de buey y balaustrada ---
    bx(b, F, -15.25, -0.25, 0, 5.5, 11.1, 0.5, C.muro);
    for (const u of [-17.75, -12.75]) bx(b, F, u, -0.45, 0.4, 0.6, 10.7, 0.5, C.rosa);
    bx(b, F, -15.25, -0.45, 0, 5.7, 0.4, 0.9, C.blanco);
    arch(b, front, -15.25, 0.4, 2.6, 4.9, 0.12, C.blanco, 0.5);
    arch(b, front, -15.25, 0.5, 2.1, 4.6, 0.2, C.puerta, 0.5);
    roundW(b, front, -15.25, 7.6, 1.1, 0.12, C.blanco, 0.5); roundW(gl, front, -15.25, 7.6, 0.85, 0.2, C.vitral, 0.5);
    bx(b, F, -15.25, -0.5, 10.6, 6.0, 0.55, 1.1, C.blanco);
    bx(b, F, -15.25, -0.3, 11.15, 5.6, 0.18, 0.4, C.blanco);
    bx(b, F, -15.25, -0.3, 12.0, 5.6, 0.18, 0.45, C.blanco);
    for (let u = -17.7; u <= -12.75; u += low ? 0.9 : 0.45) bx(b, F, u, -0.3, 11.33, 0.14, 0.67, 0.14, C.blanco);
    // el muro que une la torre del este con la casona
    bx(b, F, 13.55, 8.2, 0, 2.1, 10, 15.6, C.muro);
    bx(b, F, 13.55, 8.2, 10, 2.4, 0.4, 15.8, C.blanco);
  }

  // ---------- la casona de soportales sobre Urdaneta y el edificio de atrás ----------
  casona(b, gl, t) {
    const { bx, cy, arch, win, quad, cornice, low } = t;
    const F = F1, C = COL;
    const u0 = 1.5, u1 = 40, L = u1 - u0, nb = 7, bw = L / nb;
    // cuerpo: planta baja detrás de los soportales, y el piso de arriba que vuela sobre la vereda
    bx(b, F, (u0 + u1) / 2, 10.1, 0, L, 10.5, 15.8, C.crema);
    bx(b, F, (u0 + u1) / 2, 0.35, 5.8, L, 4.7, 3.7, C.crema);
    bx(b, F, (u0 + u1) / 2, 0.4, 0, L, 0.08, 3.7, '#bdb7ab');
    // puertas de los locales, al fondo del soportal
    const back = { F, ax: 'v', at: 2.2, out: -1 };
    for (let i = 0; i < nb; i++) {
      const s = u0 + bw * (i + 0.5);
      win(b, back, s, 0, 2.6, 3.4, 0.1, C.blanco);
      win(b, back, s, 0, 2.2, 3.1, 0.16, i % 3 === 1 ? '#3d5a4a' : C.puerta);
      win(b, back, s, 3.6, 2.2, 0.9, 0.12, C.vidrio);
    }
    // columnas rosadas y arcos del soportal
    for (let i = 0; i <= nb; i++) {
      const u = u0 + bw * i + (i === 0 ? 0.4 : i === nb ? -0.4 : 0);
      bx(b, F, u, -1.0, 0, 0.8, 0.45, 0.8, C.blanco);
      cy(b, F, u, -1.0, 0.45, 0.32, 2.6, C.rosaC);
      bx(b, F, u, -1.0, 3.05, 0.85, 0.3, 0.85, C.blanco);
    }
    const yS = 3.35, yT = 5.8, vf = -1.5, vb = -0.45, seg = low ? 6 : 10;
    for (let i = 0; i < nb; i++) {
      const a0 = u0 + bw * i + (i === 0 ? 0.8 : 0.42), a1 = u0 + bw * (i + 1) - (i === nb - 1 ? 0.8 : 0.42);
      const cu = (a0 + a1) / 2, r = (a1 - a0) / 2, rise = Math.min(r, yT - yS - 0.35);
      const pt = (k) => { const a = Math.PI - (k / seg) * Math.PI; return [cu + r * Math.cos(a), yS + rise * Math.sin(a)]; };
      for (let k = 0; k < seg; k++) {
        const [pa, ya] = pt(k), [pb, yb] = pt(k + 1);
        quad(b, F, [[pa, ya, vf], [pb, yb, vf], [pb, yT, vf], [pa, yT, vf]], [0, 0, -1], C.rosaC);
        quad(b, F, [[pa, ya, vb], [pb, yb, vb], [pb, yT, vb], [pa, yT, vb]], [0, 0, 1], C.rosaC);
        quad(b, F, [[pa, ya, vf], [pb, yb, vf], [pb, yb, vb], [pa, ya, vb]], [cu - (pa + pb) / 2, yS - (ya + yb) / 2, 0], C.blanco);
      }
      // los pedazos de pared sobre las columnas, entre arcos
      const prev = i === 0 ? u0 : u0 + bw * i - 0.42;
      bx(b, F, (prev + a0) / 2, (vf + vb) / 2, yS, a0 - prev, yT - yS, vb - vf, C.rosaC);
    }
    bx(b, F, u1 - 0.4, (vf + vb) / 2, yS, 0.8, yT - yS, vb - vf, C.rosaC);
    bx(b, F, (u0 + u1) / 2, -1.55, 5.55, L + 0.2, 0.35, 0.5, C.blanco);
    // piso alto: pilastras rosadas, ventanas en arco con marco granate y persianas grises abajo
    const fr = { F, ax: 'v', at: -1.5, out: -1 };
    for (let i = 0; i <= nb; i++) win(b, fr, u0 + bw * i + (i === 0 ? 0.3 : i === nb ? -0.3 : 0), 5.9, 0.6, 4.6, 0.18, C.rosaC);
    for (let i = 0; i < nb; i++) for (const d of [-1, 1]) {
      const s = u0 + bw * (i + 0.5) + d * bw * 0.22;
      win(b, fr, s, 6.05, 1.6, 0.5, 0.1, C.rosaC);
      arch(b, fr, s, 6.6, 1.65, 3.25, 0.1, C.granate);
      arch(gl, fr, s, 6.75, 1.3, 2.95, 0.16, C.vidrio);
      win(b, fr, s, 6.75, 1.3, 1.45, 0.2, C.persiana);
      win(b, fr, s, 6.55, 1.9, 0.18, 0.25, C.blanco);
    }
    // cornisa, balaustrada y el piso de arriba retirado, con pilares rosados
    bx(b, F, (u0 + u1) / 2, 8.1, 10.5, L + 0.6, 0.5, 20.4, C.blanco);
    bx(b, F, (u0 + u1) / 2, -1.6, 11.0, L, 0.16, 0.35, C.blanco);
    bx(b, F, (u0 + u1) / 2, -1.6, 11.8, L, 0.16, 0.4, C.blanco);
    for (let u = u0 + 0.2; u <= u1 - 0.2; u += low ? 1.0 : 0.5) bx(b, F, u, -1.6, 11.16, 0.13, 0.64, 0.13, C.blanco);
    for (let i = 0; i <= nb; i++) bx(b, F, u0 + bw * i + (i === 0 ? 0.25 : i === nb ? -0.25 : 0), -1.6, 11.0, 0.5, 0.96, 0.5, C.rosaC);
    bx(b, F, (u0 + u1) / 2 + 1, 11, 11.0, L - 4, 3.0, 13.6, C.crema);
    const top = { F, ax: 'v', at: 4.2, out: -1 };
    for (let i = 0; i < 9; i++) {
      const s = u0 + 3 + (L - 4) * (i / 8);
      bx(b, F, s, 3.8, 11.0, 0.5, 3.0, 0.5, C.rosaC);
      if (i < 8) win(gl, top, s + (L - 4) / 16, 11.6, 2.4, 1.8, 0.12, C.vidrio);
    }
    bx(b, F, (u0 + u1) / 2 + 1, 10.9, 14.0, L - 3, 0.35, 14.8, '#e5e2db');
    // costado este, que se ve desde Urdaneta
    const side = { F, ax: 'u', at: u1, out: 1 };
    for (const v of [5, 10, 15]) { arch(b, side, v, 6.6, 1.65, 3.25, 0.1, C.granate); arch(gl, side, v, 6.75, 1.3, 2.95, 0.16, C.vidrio); win(b, side, v, 1, 1.4, 2.4, 0.12, C.vidrio); }

    // edificio de atrás del colegio (aulas que dan al patio), blanco, de tres pisos
    bx(b, F, 24, 30, 0, 28, 11, 20, C.blanco);
    cornice(F, 24, 30, 11, 28, 20, 0.7, 0.15, '#dcdad4');
    const n = { F, ax: 'v', at: 40, out: 1 }, e = { F, ax: 'u', at: 38, out: 1 };
    for (let k = 0; k < 3; k++) {
      const y = 0.9 + k * 3.5;
      win(b, n, 24, y + 1.9, 28.2, 0.25, 0.4, '#d6d3cc');
      for (let s = 12; s <= 36; s += 3) win(k ? gl : b, n, s, y, 2.2, 1.6, 0.12, C.vidrio);
      for (let s = 22.5; s <= 37.5; s += 3) win(b, e, s, y, 2.2, 1.6, 0.12, C.vidrio);
    }
    // corredor techado frente a las aulas
    bx(b, F, 24, 41.3, 3.4, 28, 0.25, 2.6, '#cfccc4');
    for (let s = 10.5; s <= 37.6; s += 3.5) bx(b, F, s, 42.4, 0, 0.25, 3.4, 0.25, C.blanco);
  }

  // ---------- el colegio sobre Pedro Moncayo y el patio ----------
  school(b, gl, t) {
    const { bx, cy, arch, win, cornice, low, g } = t;
    const F = F2, C = COL, D = 12, L = 50;
    const H1 = 3.8, FH = 3.5, NF = 4, HR = H1 + (NF - 1) * FH; // azotea en 14.3
    bx(b, F, D / 2, L / 2, 0, D, H1, L, '#8f8e8b');
    bx(b, F, D / 2, L / 2, H1, D, HR - H1, L, C.blanco);
    // pretil y quinto piso retirado con baranda
    bx(b, F, 0.2, L / 2, HR, 0.4, 0.8, L, C.blanco);
    bx(b, F, D / 2, L - 0.2, HR, D, 0.8, 0.4, C.blanco);
    bx(b, F, D / 2, 0.2, HR, D, 0.8, 0.4, C.blanco);
    bx(b, F, D / 2 + 1.2, L / 2, HR, D - 2.4, 3.3, L - 4, '#ecebe6');
    bx(b, F, D / 2 + 1.2, L / 2, HR + 3.3, D - 1.8, 0.3, L - 3.4, '#d8d7d2');
    bx(b, F, 1.6, L / 2, HR + 1.05, 0.08, 0.08, L - 4, C.reja);
    for (let v = 2; v <= L - 2; v += low ? 3 : 1.5) bx(b, F, 1.6, v, HR, 0.06, 1.1, 0.06, C.reja);
    const front = { F, ax: 'u', at: 0, out: -1 }, top5 = { F, ax: 'u', at: 2.4, out: -1 };
    for (let v = 4; v <= L - 4; v += 3) win(gl, top5, v, HR + 0.9, 2.0, 1.6, 0.1, C.vidrio);
    // planta baja: ventanas con rejas de hierro
    const nb = 12, bw = L / nb, mid = 6; // la entrada está en la crujía del medio
    for (let i = 0; i < nb; i++) {
      const s = bw * (i + 0.5);
      if (i === mid || i === mid - 1) continue;
      win(b, front, s, 0.9, bw - 1.2, 2.2, 0.1, C.vidrio);
      for (let k = 0; k < 6; k++) win(b, front, s - (bw - 1.4) / 2 + (k * (bw - 1.4)) / 5, 0.85, 0.07, 2.3, 0.18, C.reja);
      win(b, front, s, 0.85, bw - 1.2, 0.07, 0.2, C.reja); win(b, front, s, 3.08, bw - 1.2, 0.07, 0.2, C.reja);
    }
    // entrada: portón de rejas y alero
    const ec = bw * mid;
    win(b, front, ec, 0, 2 * bw - 1.2, 3.3, 0.1, '#2d2a28');
    for (let k = 0; k < 14; k++) win(b, front, ec - bw + 0.7 + (k * (2 * bw - 1.4)) / 13, 0, 0.08, 3.3, 0.2, C.reja);
    win(b, front, ec, 3.4, 2 * bw + 0.6, 0.25, 1.4, C.blanco);
    // pisos de arriba: marcos blancos salientes con vidrio oscuro, y aletas verticales que suben sobre el techo
    for (let k = 0; k < NF - 1; k++) {
      const y = H1 + k * FH;
      for (let i = 0; i < nb; i++) {
        const s = bw * (i + 0.5);
        if (i === mid || i === mid - 1) continue;
        win(b, front, s, y + 0.6, bw - 0.7, 2.3, 0.45, '#fbfbf8');
        win(i % 3 ? gl : b, front, s, y + 0.75, bw - 1.1, 2.0, 0.55, C.vidrio);
      }
      // la crujía del medio: un paño corrido de vidrio
      win(gl, front, ec, y + 0.7, 2 * bw - 1.4, 2.1, 0.2, '#334452');
    }
    for (let i = 0; i <= nb; i++) if (i !== mid) win(b, front, bw * i, H1, 0.28, HR - H1 + 1.5, 0.9, '#fdfdfb');
    // letras amarillas (diseño propio, sin logo): "UNIDAD EDUCATIVA" arriba y "SAN AGUSTÍN" sobre la entrada
    {
      const n = [-F.E[0], -F.E[1]];
      const s1 = this.h.sign('UNIDAD EDUCATIVA', 8, 0.9, { bg: '#f6f6f2', fg: C.amarillo });
      const [x1, z1] = wpt(F, -0.7, ec); g.add(this.h.put(s1, x1 - g.position.x, HR - 0.3, z1 - g.position.z, n[0], n[1]));
      const s2 = this.h.sign('SAN AGUSTÍN', 6.6, 1.0, { bg: '#f6f6f2', fg: C.amarillo });
      const [x2, z2] = wpt(F, -0.45, ec); g.add(this.h.put(s2, x2 - g.position.x, 4.2, z2 - g.position.z, n[0], n[1]));
    }
    // costados y fachada del patio
    const s = { F, ax: 'v', at: 0, out: -1 }, nn = { F, ax: 'v', at: L, out: 1 }, bk = { F, ax: 'u', at: D, out: 1 };
    for (let k = 0; k < NF; k++) {
      const y = (k ? H1 + (k - 1) * FH : 0) + 0.9;
      for (const f of [s, nn]) for (const u of [3, 6, 9]) win(b, f, u, y, 1.8, 1.7, 0.12, C.vidrio);
      for (let v = 2.5; v < L - 1; v += 4.2) win(k ? gl : b, bk, v, y, 2.6, 1.7, 0.12, C.vidrio);
      if (k) win(b, bk, L / 2, y + 2.0, L, 0.22, 0.3, '#d9d8d3');
    }
    win(b, bk, L / 2, 3.3, L, 0.25, 1.6, '#c9c7c0');

    // --- el patio: piso de concreto, cancha, aros, astas y muros ---
    const P1 = F1;
    bx(b, P1, 10, 66, 0, 56, 0.05, 48, C.patio);
    bx(b, P1, 15.5, 71, 0.05, 15.6, 0.02, 28.6, C.cancha);
    const ln = (u, v, lu, lv) => bx(b, P1, u, v, 0.07, lu, 0.02, lv, C.linea);
    ln(15.5, 57, 15, 0.1); ln(15.5, 85, 15, 0.1); ln(8, 71, 0.1, 28); ln(23, 71, 0.1, 28); ln(15.5, 71, 15, 0.1);
    for (const v of [57.6, 84.4]) {
      const d = v < 70 ? 1 : -1;
      bx(b, P1, 15.5, v - d * 0.6, 0, 0.18, 3.6, 0.18, C.grisO);
      bx(b, P1, 15.5, v, 3.0, 1.8, 1.05, 0.06, C.blanco);
      cy(b, P1, 15.5, v + d * 0.45, 3.05, 0.23, 0.03, '#d2541f');
    }
    for (const u of [28, 30, 32]) { bx(b, P1, u, 46, 0, 0.08, 9, 0.08, '#d0d0d0'); }
    bx(b, P1, 30, 46, 0, 5.5, 0.4, 2, '#c1beb6');
    bx(b, P1, 28.1, 46, 7.6, 0.02, 1.0, 1.5, '#f2d21a'); bx(b, P1, 30.1, 46, 7.6, 0.02, 1.0, 1.5, '#ffffff'); bx(b, P1, 32.1, 46, 7.6, 0.02, 1.0, 1.5, '#2c5aa8');
    // muros del patio: blancos con zócalo gris y portón sobre Padre Solano
    bx(b, P1, 38, 53.9, 0, 0.6, 3.2, 71.8, C.blanco);
    bx(b, P1, 38, 53.9, 0, 0.66, 0.7, 71.8, C.gris);
    bx(b, P1, 14.15, 89.5, 0, 48.3, 3.2, 0.6, C.blanco);
    bx(b, P1, 14.15, 89.5, 0, 48.3, 0.7, 0.66, C.gris);
    win(b, { F: P1, ax: 'v', at: 89.8, out: 1 }, 15.5, 0, 5.5, 2.9, 0.12, '#2d3035');
    for (let k = 0; k < 12; k++) bx(b, P1, 13 + k * 0.46, 90.0, 0, 0.06, 2.9, 0.1, C.reja);
    // portón de hierro entre la iglesia y el colegio, sobre Pedro Moncayo
    {
      const a = wpt(F0, -18, 37.2), c = wpt(F2, 0.2, 0.3), gx = g.position.x, gz = g.position.z;
      const A = [a[0] - gx, 0, a[1] - gz], B = [c[0] - gx, 0, c[1] - gz], L2 = Math.hypot(B[0] - A[0], B[2] - A[2]);
      const ry = Math.atan2(-(B[2] - A[2]), B[0] - A[0]);
      b.addGeometry(PRIM.box, M((A[0] + B[0]) / 2, 0.35, (A[2] + B[2]) / 2, L2, 0.7, 0.5, ry), C.gris);
      for (let k = 0; k <= Math.round(L2 / 0.2); k++) { const f = k / Math.round(L2 / 0.2); b.addGeometry(PRIM.box, M(A[0] + (B[0] - A[0]) * f, 1.9, A[2] + (B[2] - A[2]) * f, 0.06, 2.4, 0.06), C.reja); }
      b.addGeometry(PRIM.box, M((A[0] + B[0]) / 2, 3.1, (A[2] + B[2]) / 2, L2, 0.1, 0.1, ry), C.reja);
    }
  }
}
