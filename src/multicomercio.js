// El Edificio Multicomercio, en Cuenca y Eloy Alfaro, junto a La Bahía (diseño propio y simplificado): cuatro torres
// naranja y durazno sobre un zócalo de locales y bodegas. Un incendio en las bodegas hizo colapsar en parte dos de las
// torres, las del lado de Eloy Alfaro. El edificio sigue en pie, vacío y sin una luz de noche, y la manzana está cercada
// con barreras, cinta y letreros de zona de desastre. La manzana sale de las calles de OpenStreetMap: Cuenca, Chile,
// Brasil y Eloy Alfaro. Como en north.js, se arma al acercarse y se libera al alejarse.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { heightAt } from './terrain.js';
import { NIGHT } from './fx.js';

// esquina de Cuenca y Chile (ejes de las calles); u va por Cuenca hacia Eloy Alfaro y v por Chile hacia Brasil
const O = [-150.5, 1269.2], U = [0.9667, 0.2559], V = [-0.2559, 0.9667];
const RY = Math.atan2(-U[1], U[0]);
// la cerca queda detrás de donde caminan los peatones de las cuatro veredas; el zócalo, dos metros más adentro
export const MC = { fence: [10, 70, 9, 73.5], lot: [12, 68, 11, 71.5], center: [40, 41.25] };
export const mcXZ = (u, v) => [O[0] + u * U[0] + v * V[0], O[1] + u * U[1] + v * V[1]];

const COL = {
  durazno: '#f3b48a', naranja: '#e2732b', franja: '#cf5f22', gris: '#8c8884', techo: '#77736f',
  vidrio: '#3f4d58', roto: '#121212', hollin: '#272321', quemado: '#5e3a28', carbon: '#2f2a27',
  losa: '#57524e', oxido: '#7a3e1f', persiana: '#7d8085', metal: '#9a9b9c',
};
const DEBRIS = ['#8a8580', '#66605b', '#45403c', '#2c2725', '#c96b2e', '#eaa77c', '#7a3e1f'];
const FIRE = { u: 61, v: 40, y: 3 };
// cuánto le llegó el fuego a un punto de la fachada (0 = nada, 1 = todo quemado)
const burn = (u, v, y) => Math.max(0, Math.min(1, 1.25 - Math.hypot(u - FIRE.u, (v - FIRE.v) * 0.8, (y - FIRE.y) * 0.5) / 32));
function rand(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// cinta amarilla y negra con letras (una sola textura para todos los tramos)
let tapeMat = null;
function getTapeMat() {
  if (tapeMat) return tapeMat;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#f5cf12'; g.fillRect(0, 0, 512, 32);
  g.fillStyle = '#151515';
  for (let x = -32; x < 512; x += 64) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 14, 32); g.lineTo(x + 30, 0); g.lineTo(x + 16, 0); g.fill(); }
  g.fillStyle = '#f5cf12'; g.fillRect(40, 5, 432, 22);
  g.fillStyle = '#151515'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 18px system-ui, -apple-system, Helvetica, Arial, sans-serif';
  g.fillText('PELIGRO · ZONA DE DESASTRE · NO PASAR', 256, 17);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  tapeMat = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
  return tapeMat;
}
// focos ámbar que parpadean sobre las barreras
const warnMat = new THREE.MeshLambertMaterial({ color: '#ffb31a', emissive: '#ffa000', emissiveIntensity: 0 });

export class Multicomercio {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world;
    const [f0, f1, g0, g1] = MC.fence;
    // los edificios de relleno de la manzana (y el C.C. Eloy Alfaro del mapa) dejan el lugar al Multicomercio
    for (let u = f0 + 4; u < f1; u += 9) for (let v = g0 + 4; v < g1; v += 9) {
      const [x, z] = mcXZ(u, v);
      w.exclusions.push({ x, z, r: 7.5 });
    }
    const [cx, cz] = mcXZ(...MC.center);
    w.treeClear.push({ x: cx, z: cz, r: 42 });
    // la cerca es sólida: no se entra ni a pie ni en carro
    this.ring = [mcXZ(f0, g0), mcXZ(f1, g0), mcXZ(f1, g1), mcXZ(f0, g1)].flat();
    north.solid(h.ccw(this.ring));
    lm.info.push({
      key: 'multicomercio', name: 'Edificio Multicomercio',
      desc: 'Cuatro torres naranja y durazno sobre locales y bodegas, en Cuenca y Eloy Alfaro, junto a La Bahía. Un incendio en sus bodegas hizo colapsar en parte dos de las torres: sigue en pie, vacío, y la manzana está cercada como zona de desastre.',
      r: 60, x: cx, z: cz, short: 'Multicomercio', big: true,
    });
    north.site('multicomercio', cx, cz, 60, (site) => this.build(site));
    // ?en=multicomercio: en la vereda de Cuenca, frente a las torres caídas
    const [sx, sz] = mcXZ(52, -2);
    lm.pos.multicomercio = [sx - 25, sz - 25];
    lm.pos.zonadedesastre = lm.pos.incendio = lm.pos.multicomercio;
  }

  build(site) {
    const [cu, cv] = MC.center, [cx, cz] = mcXZ(cu, cv);
    const g = new THREE.Group();
    g.position.set(cx, heightAt(cx, cz), cz);
    const b = new Builder(), lamps = new Builder(), tape = new Builder();
    // punto y caja en el marco de la manzana (relativo al centro del grupo)
    const P = (u, v) => [(u - cu) * U[0] + (v - cv) * V[0], (u - cu) * U[1] + (v - cv) * V[1]];
    const bx = (B, u, v, y, lu, hh, lv, col, rx = 0, rz = 0, ry = 0) => {
      const [x, z] = P(u, v);
      B.addGeometry(PRIM.box, M(x, y + hh / 2, z, lu, hh, lv, RY + ry, rx, rz), col);
    };
    const R = rand(1102);
    // un elemento pegado a una cara: s a lo largo, o hacia afuera, w de ancho y t de espesor
    const onFace = (B, f, s, o, y, wd, hh, t, col) => {
      const u = f.a[0] + f.d[0] * s + f.n[0] * o, v = f.a[1] + f.d[1] * s + f.n[1] * o;
      if (f.d[0]) bx(B, u, v, y, wd, hh, t, col); else bx(B, u, v, y, t, hh, wd, col);
    };
    const faces = (u0, u1, v0, v1) => [
      { a: [u0, v0], d: [1, 0], n: [0, -1], len: u1 - u0 },
      { a: [u1, v0], d: [0, 1], n: [1, 0], len: v1 - v0 },
      { a: [u1, v1], d: [-1, 0], n: [0, 1], len: u1 - u0 },
      { a: [u0, v1], d: [0, -1], n: [-1, 0], len: v1 - v0 },
    ];
    const at = (f, s) => [f.a[0] + f.d[0] * s, f.a[1] + f.d[1] * s];

    // ---------- el zócalo: locales en la planta baja y tres pisos de bodegas y oficinas ----------
    const [l0, l1, m0, m1] = MC.lot, H0 = 14.4, FH = 3.6;
    bx(b, cu, cv, 0, l1 - l0, H0, m1 - m0, COL.durazno);
    bx(b, cu, cv, H0, l1 - l0 - 0.6, 0.12, m1 - m0 - 0.6, COL.techo);
    for (let k = 1; k < 4; k++) bx(b, cu, cv, k * FH - 0.45, l1 - l0 + 0.5, 0.45, m1 - m0 + 0.5, COL.franja);
    // pretil naranja alrededor de la azotea, para que el techo gris se vea
    {
      const W = l1 - l0 + 0.5, D = m1 - m0 + 0.5, y = H0 - 0.45, h = 1.1, t = 0.5;
      bx(b, cu, m0 - 0.25 + t / 2, y, W, h, t, COL.naranja);
      bx(b, cu, m1 + 0.25 - t / 2, y, W, h, t, COL.naranja);
      bx(b, l0 - 0.25 + t / 2, cv, y, t, h, D, COL.naranja);
      bx(b, l1 + 0.25 - t / 2, cv, y, t, h, D, COL.naranja);
    }
    for (const f of faces(l0, l1, m0, m1)) {
      // planta baja: pilares naranja y persianas de los locales (quemadas, arrancadas o cerradas)
      const nb = Math.round(f.len / 4.2), bw = f.len / nb;
      for (let i = 0; i < nb; i++) {
        const s = bw * (i + 0.5), [u, v] = at(f, s), q = burn(u, v, 1.5);
        onFace(b, f, bw * i, 0.18, 0, 0.7, FH - 0.45, 0.5, COL.naranja);
        const r = R();
        const col = r < q * 0.55 ? COL.roto : r < q ? COL.carbon : COL.persiana;
        onFace(b, f, s, 0.08, 0.05, bw - 0.8, 2.9, 0.12, col);
        if (q > 0.4) onFace(b, f, s, 0.1, 2.6, bw - 0.2, 1.0 + q * 1.4, 0.1, COL.hollin);
      }
      // pisos de arriba: franjas de ventanas, rotas y con hollín donde llegó el fuego
      const np = Math.round(f.len / 3.5), pw = f.len / np;
      for (let k = 1; k < 4; k++) {
        const y = k * FH + 0.75;
        for (let i = 0; i < np; i++) {
          const s = pw * (i + 0.5), [u, v] = at(f, s), q = burn(u, v, y);
          const broken = R() < q * 1.1;
          onFace(b, f, s, 0.06, y, pw - 0.35, 1.8, 0.12, broken ? COL.roto : COL.vidrio);
          if (broken && q > 0.45 && k < 3) onFace(b, f, s, 0.11, y + 1.8, pw * (0.7 + R() * 0.5), 0.9 + R() * 1.6, 0.08, COL.hollin);
        }
      }
    }
    // el nombre sobre la esquina de Cuenca, ahumado
    {
      const sg = this.h.sign('MULTICOMERCIO', 11, 1.4, { bg: COL.naranja, fg: '#fff6ec' });
      sg.material.color.set('#8d7a6e');
      const [x, z] = P(26, m0 - 0.35);
      g.add(this.h.put(sg, x, H0 - 1.9, z, -V[0], -V[1]));
    }
    // una plancha de la fachada de Eloy Alfaro quedó colgando del borde del techo
    bx(b, l1 + 1.2, 38, H0 - 6.5, 0.25, 6, 5, COL.quemado, 0, 0.32);

    // ---------- las torres ----------
    const S = 16, FT = 3.4, NF = 9;
    const towers = [{ u: 26, v: 26.5 }, { u: 26, v: 56.5 }, { u: 54, v: 26.5, fall: 'A' }, { u: 54, v: 56.5, fall: 'B' }];
    const tower = (t) => {
      const u0 = t.u - S / 2, u1 = t.u + S / 2, v0 = t.v - S / 2, v1 = t.v + S / 2;
      bx(b, t.u, t.v, H0, S, NF * FT, S, COL.naranja);
      for (const [cu2, cv2] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) bx(b, cu2, cv2, H0, 1.3, NF * FT + 0.6, 1.3, COL.durazno);
      for (let k = 1; k <= NF; k++) bx(b, t.u, t.v, H0 + k * FT - 0.4, S + 0.4, 0.4, S + 0.4, COL.durazno);
      for (const f of faces(u0, u1, v0, v1)) {
        const np = 4, pw = (S - 2) / np;
        for (let k = 0; k < NF; k++) {
          const y = H0 + k * FT + 0.75;
          for (let i = 0; i < np; i++) {
            const s = 1 + pw * (i + 0.5), [u, v] = at(f, s), q = burn(u, v, y) + (f.n[0] > 0 ? 0.15 : 0);
            const broken = R() < q;
            onFace(b, f, s, 0.06, y, pw - 0.4, 1.9, 0.12, broken ? COL.roto : COL.vidrio);
            if (broken && q > 0.35) onFace(b, f, s, 0.11, y + 1.9, pw * 0.9, 0.8 + R() * 1.2, 0.08, COL.hollin);
          }
        }
      }
      // azotea: tanque de agua y cuarto de máquinas
      const top = H0 + NF * FT;
      bx(b, t.u, t.v, top, S - 1, 1.0, S - 1, COL.gris);
      bx(b, t.u - 3, t.v + 2, top + 1, 4, 2.6, 3.4, COL.durazno);
      const [x, z] = P(t.u + 3.5, t.v - 3);
      b.addGeometry(PRIM.cyl8, M(x, top + 2.3, z, 2.6, 2.6, 2.6), '#cfcac2');
    };
    for (const t of towers) if (!t.fall) tower(t);

    // torre A, en la esquina de Cuenca y Eloy Alfaro: se vino abajo por pedazos, más baja hacia la esquina
    {
      const t = towers[2], n = 3, cw = S / n;
      const left = [[6, 8, 9], [3, 5, 7], [1, 2, 4]]; // [columna desde Chile][fila desde Cuenca] = pisos que quedan
      for (let iu = 0; iu < n; iu++) for (let iv = 0; iv < n; iv++) {
        const fl = left[iu][iv], hh = fl * FT, u = t.u - S / 2 + cw * (iu + 0.5), v = t.v - S / 2 + cw * (iv + 0.5);
        bx(b, u, v, H0, cw, hh, cw, iu === 0 ? COL.quemado : COL.losa);
        for (let k = 1; k <= fl; k++) bx(b, u, v, H0 + k * FT - 0.4, cw + 0.3, 0.4, cw + 0.3, COL.carbon);
        // las caras de afuera: ventanas reventadas y hollín
        const out = [];
        if (iv === 0) out.push({ a: [u - cw / 2, v - cw / 2], d: [1, 0], n: [0, -1] });
        if (iu === n - 1) out.push({ a: [u + cw / 2, v - cw / 2], d: [0, 1], n: [1, 0] });
        if (iv === n - 1) out.push({ a: [u + cw / 2, v + cw / 2], d: [-1, 0], n: [0, 1] });
        if (iu === 0) out.push({ a: [u - cw / 2, v + cw / 2], d: [0, -1], n: [-1, 0] });
        for (const f of out) for (let k = 0; k < fl; k++) {
          onFace(b, f, cw / 2, 0.06, H0 + k * FT + 0.7, cw - 1, 2, 0.12, COL.roto);
          onFace(b, f, cw / 2, 0.1, H0 + k * FT + 2.6, cw - 0.4, 0.5, 0.08, COL.hollin);
        }
        // borde roto: una losa colgando hacia la columna más baja de al lado, y fierros retorcidos
        const top = H0 + hh;
        const lowU = iu < n - 1 && left[iu + 1][iv] < fl, lowV = iv > 0 && left[iu][iv - 1] < fl;
        if (lowU) bx(b, u + cw * 0.55, v, top - 2.2, 0.35, 3.6, cw * 0.9, COL.losa, 0, 0.35 + R() * 0.3);
        if (lowV) bx(b, u, v - cw * 0.55, top - 2.2, cw * 0.85, 3.4, 0.35, COL.losa, -0.3 - R() * 0.3, 0);
        const nr = 3 + Math.floor(R() * 3);
        for (let i = 0; i < nr; i++) bx(b, u + (R() - 0.5) * cw * 0.8, v + (R() - 0.5) * cw * 0.8, top - 0.3, 0.14, 1.4 + R() * 2.6, 0.14, COL.oxido, (R() - 0.5) * 0.9, (R() - 0.5) * 0.9);
      }
      // escombros sobre el techo del zócalo, al pie de la torre
      this.rubble(b, bx, R, t.u + 5, t.v - 4, H0, 7, 6, 4.5, 70);
    }

    // torre B, en Eloy Alfaro y Brasil: quedan cuatro pisos; los de arriba cayeron encima como losas apiladas
    {
      const t = towers[3], stub = 4, hh = stub * FT;
      bx(b, t.u, t.v, H0, S, hh, S, COL.quemado);
      for (let k = 1; k <= stub; k++) bx(b, t.u, t.v, H0 + k * FT - 0.4, S + 0.4, 0.4, S + 0.4, COL.carbon);
      for (const f of faces(t.u - S / 2, t.u + S / 2, t.v - S / 2, t.v + S / 2)) for (let k = 0; k < stub; k++) {
        for (let i = 0; i < 4; i++) onFace(b, f, 1 + 3.5 * (i + 0.5), 0.06, H0 + k * FT + 0.75, 3.1, 1.9, 0.12, COL.roto);
        onFace(b, f, f.len / 2 || S / 2, 0.1, H0 + k * FT + 2.65, S - 1, 0.6, 0.08, COL.hollin);
      }
      // losas de los pisos de arriba, una sobre otra y cada vez más inclinadas hacia Eloy Alfaro
      let y = H0 + hh;
      for (let k = 0; k < 6; k++) {
        const tilt = 0.06 + k * 0.05, slide = k * 0.9;
        bx(b, t.u + slide, t.v + (R() - 0.5) * 1.2, y, S * (0.95 - k * 0.04), 0.45, S * (0.92 - k * 0.03), k % 2 ? COL.losa : COL.carbon, (R() - 0.5) * 0.12, -tilt);
        y += 0.75 + R() * 0.35;
      }
      // un pedazo de la torre con sus ventanas, apoyado en el hueco entre las dos torres caídas
      bx(b, t.u - 1, t.v - S / 2 - 4.5, H0 - 1.5, S * 0.7, 3 * FT, 3, COL.naranja, -0.62, 0.08);
      bx(b, t.u - 1, t.v - S / 2 - 4.2, H0 - 1.2, S * 0.6, 3 * FT - 1, 3.2, COL.roto, -0.62, 0.08);
      // columnas de acero torcidas que salen de lo que quedó
      for (let i = 0; i < 7; i++) bx(b, t.u + (R() - 0.5) * (S - 2), t.v + (R() - 0.5) * (S - 2), y - 1.5, 0.25, 3 + R() * 4, 0.25, COL.oxido, (R() - 0.5) * 0.8, (R() - 0.5) * 0.8);
      this.rubble(b, bx, R, t.u + 2, t.v - S / 2 - 3, H0, 9, 6, 3.5, 80);
    }
    // lo que cayó a la calle: escombros contra la fachada de Eloy Alfaro, dentro de la cerca
    this.rubble(b, bx, R, l1 + 0.9, 30, 0, 1.0, 9, 1.8, 40);
    this.rubble(b, bx, R, l1 + 0.9, 52, 0, 1.0, 8, 1.6, 34);
    this.rubble(b, bx, R, 60, m0 - 0.9, 0, 7, 1.0, 1.4, 28);

    // ---------- la cerca: barreras plásticas naranja y blancas, cinta, focos ámbar y letreros ----------
    const [f0, f1, g0, g1] = MC.fence;
    const sides = faces(f0, f1, g0, g1);
    for (const f of sides) {
      const nb = Math.round(f.len / 1.9), bw = f.len / nb;
      for (let i = 0; i < nb; i++) {
        const s = bw * (i + 0.5);
        onFace(b, f, s, 0, 0, bw - 0.08, 0.95, 0.55, i % 2 ? '#f3f1ea' : '#ee6b18');
        onFace(b, f, s, 0, 0.95, bw * 0.55, 0.1, 0.3, i % 2 ? '#dcd8cf' : '#d45a12');
      }
      // postes con la cinta a dos alturas, justo detrás de las barreras
      const npo = Math.max(2, Math.round(f.len / 4.5)), sp = f.len / npo;
      for (let i = 0; i <= npo; i++) onFace(b, f, sp * i, -0.55, 0, 0.09, 1.75, 0.09, COL.metal);
      for (const ty of [1.28, 1.62]) {
        const [ua, va] = at(f, 0), [ub, vb] = at(f, f.len), o = -0.5;
        const [xa, za] = P(ua + f.n[0] * o, va + f.n[1] * o), [xb, zb] = P(ub + f.n[0] * o, vb + f.n[1] * o);
        const nx = f.n[0] * U[0] + f.n[1] * V[0], nz = f.n[0] * U[1] + f.n[1] * V[1], rep = f.len / 7;
        const c = new THREE.Color('#ffffff');
        const i0 = tape.vert(xa, ty - 0.06, za, nx, 0, nz, c, 0, 0), i1 = tape.vert(xb, ty - 0.06, zb, nx, 0, nz, c, rep, 0);
        const i2 = tape.vert(xb, ty + 0.06, zb, nx, 0, nz, c, rep, 1), i3 = tape.vert(xa, ty + 0.06, za, nx, 0, nz, c, 0, 1);
        tape.quad(i0, i1, i2, i3);
      }
      // focos ámbar cada 15 m sobre las barreras
      const nl = Math.max(2, Math.round(f.len / 15));
      for (let i = 0; i < nl; i++) {
        const s = (f.len / nl) * (i + 0.5);
        onFace(b, f, s, 0, 1.05, 0.16, 0.12, 0.16, '#333333');
        onFace(lamps, f, s, 0, 1.17, 0.26, 0.26, 0.26, '#ffffff');
      }
      // letrero en la mitad de cada lado, mirando a la calle
      const [mu, mv] = at(f, f.len / 2), o = 0.35;
      const [x, z] = P(mu + f.n[0] * o, mv + f.n[1] * o);
      const nx = f.n[0] * U[0] + f.n[1] * V[0], nz = f.n[0] * U[1] + f.n[1] * V[1];
      const sg = this.h.sign('ZONA DE DESASTRE', 3.4, 1.15, { bg: '#b3261e', fg: '#ffffff', sub: 'Peligro de colapso · No pasar' });
      g.add(this.h.put(sg, x, 1.95, z, nx, nz));
      for (const sd of [-1, 1]) onFace(b, f, f.len / 2 + sd * 1.55, 0.2, 0, 0.1, 2.6, 0.1, COL.metal);
    }
    // en las cuatro esquinas: caballete a rayas con su foco y conos pegados a las barreras (la vereda queda libre)
    for (const [u, v, du, dv] of [[f0, g0, -1, -1], [f1, g0, 1, -1], [f1, g1, 1, 1], [f0, g1, -1, 1]]) {
      const cu2 = u + du * 0.7, cv2 = v + dv * 0.7, eu = -dv / Math.SQRT2, ev = du / Math.SQRT2, ry = Math.atan2(-ev, eu);
      for (const sd of [-1, 1]) bx(b, cu2 + eu * sd * 0.6, cv2 + ev * sd * 0.6, 0, 0.08, 1.0, 0.45, COL.metal, 0, 0, ry);
      for (let k = 0; k < 4; k++) {
        const s = (k - 1.5) * 0.36;
        bx(b, cu2 + eu * s, cv2 + ev * s, 0.74, 0.36, 0.26, 0.06, k % 2 ? '#f5f5f0' : '#e0401b', 0, 0, ry);
      }
      bx(lamps, cu2, cv2, 1.0, 0.28, 0.28, 0.28, '#ffffff');
      for (const [a, c] of [[1.6, 0], [3.0, 0], [0, 1.6], [0, 3.0]]) {
        const [x, z] = P(u - du * a + du * (c ? 0.6 : 0), v - dv * c + dv * (a ? 0.6 : 0));
        b.addGeometry(PRIM.cone8, M(x, 0.38, z, 0.36, 0.72, 0.36), '#f06a1a');
        b.addGeometry(PRIM.cyl8, M(x, 0.45, z, 0.25, 0.1, 0.25), '#f4f4f0');
        b.addGeometry(PRIM.box, M(x, 0.02, z, 0.5, 0.04, 0.5), '#2a2a2a');
      }
    }

    g.add(this.north.mesh(b));
    const lm = new THREE.Mesh(lamps.build(), warnMat);
    g.add(lm);
    const tm = new THREE.Mesh(tape.build(), getTapeMat());
    g.add(tm);
    // los focos parpadean; de noche se ven más (el edificio queda a oscuras)
    site.anim = (dt, time) => {
      const on = Math.floor(time * 1.7) % 2 === 0;
      warnMat.emissiveIntensity = on ? 0.5 + NIGHT.value * 1.8 : 0.03;
    };
    return g;
  }

  // montón de escombros: pedazos de losa, ladrillo quemado y planchas naranja, más alto en el medio
  rubble(b, bx, R, u, v, y, ru, rv, hmax, n) {
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()), h = hmax * (1 - d) * (0.4 + R() * 0.6);
      const s = (0.35 + R() * 1.4) * Math.min(1, Math.min(ru, rv) / 2 + 0.3);
      bx(b, u + Math.cos(a) * d * ru, v + Math.sin(a) * d * rv, y + Math.max(0, h - s * 0.5), s, s * (0.3 + R() * 0.5), s * (0.5 + R() * 0.7),
        DEBRIS[Math.floor(R() * DEBRIS.length)], (R() - 0.5) * 1.2, (R() - 0.5) * 1.2, R() * 3);
    }
  }
}
