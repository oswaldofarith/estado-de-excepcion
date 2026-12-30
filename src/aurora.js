// La Aurora (Daule): Villa Italia y La Rioja con todas sus etapas (arte original, formas simplificadas).
// Cada etapa lleva su muro perimetral con las aberturas donde pasan sus calles y, en cada entrada desde la
// calle pública, la portada con el nombre de la etapa, la pluma y la garita del guardia. Las casas las pone el
// relleno de fachadas de build-chunks.mjs; los muros, entradas y puntos de partida vienen de
// pipeline/aurora.mjs (data/places.json → aurora). Como en north.js, cada etapa se arma al acercarse y se
// libera al alejarse; los muros son sólidos desde el inicio.
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { obx, palm, lamp, twoSided } from './oeste.js';
import { colocada, sitios, solidosGarita } from './garitas.js';
import { riojaFachadas, riojaJardines, boloniaParque, boloniaSolidos, riojaGarita } from './riojafach.js';

// muro, remate, letrero y piedra de la portada de cada urbanización
const STYLE = {
  vi: { wall: '#ece3cf', cap: '#b5653d', band: '#8a3b23', stone: '#e7dcc4', fg: '#fff6e8', urb: 'VILLA ITALIA' },
  lr: { wall: '#f1eee6', cap: '#6f7d8c', band: '#2f4a6b', stone: '#e8e4da', fg: '#ffffff', urb: 'LA RIOJA' },
};
const DESC = {
  vi: 'Urbanización de La Aurora (Daule), junto a la Av. León Febres Cordero: etapas cerradas con muro y garita, de nombres italianos.',
  lr: 'Urbanización de La Aurora (Daule), a lo largo de la Av. La Rioja hasta su redondel: etapas cerradas con muro y garita, de nombres españoles.',
};

// las plumas de una portada: la isla entre los carriles con la de entrada y la de salida; en una calzada de un solo
// sentido la isla va a un lado, con una sola pluma, y en las que no tienen dónde ponerla no va (G, ya acomodada)
export function plumas(b, G, S, y, largo = 8) {
  if (S.i == null) return;
  const tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), hw = G.w / 2, i = S.i;
  const X = (u, v) => G.x + tx * u + G.ox * v, Z = (u, v) => G.z + tz * u + G.oz * v;
  obx(b, X(i, -4), y, Z(i, -4), 0.9, 0.25, largo, a + Math.PI / 2, '#c9c4b8');
  for (const s of Math.abs(i) < hw - 2.6 ? [-1, 1] : [i > 0 ? -1 : 1]) {
    const v = -s * 2.5;
    obx(b, X(i + s * 0.6 * (Math.abs(i) < 0.01 ? 1 : 0.2), v), y, Z(i + s * 0.6 * (Math.abs(i) < 0.01 ? 1 : 0.2), v), 0.5, 1.1, 0.5, a, '#f2c230');
    // hasta cuatro tramos, sin pasarse del pilar
    const n = Math.min(4, Math.max(2, Math.floor((s > 0 ? hw + 1.1 - i : hw + 1.1 + i) / 0.9 - 0.6)));
    for (let k = 0; k < n; k++) { const u = i + s * (0.6 + k * 0.9 + 0.45); obx(b, X(u, v), y + 1.0, Z(u, v), 0.9, 0.12, 0.12, a, k % 2 ? '#ffffff' : '#d0342c'); }
  }
}

export class Aurora {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.aurora) || {};
    this.S = S; this.w = w;
    if (!S.etapas) return;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    // ?en= suma 25 m en x y z; se resta para caer justo en el punto
    const pos = (keys, p) => { for (const k of keys) if (!lm.pos[k]) lm.pos[k] = [p[0] - 25, p[1] - 25]; };
    const gatesOf = new Map();
    for (const G of S.gates || []) {
      if (!gatesOf.has(G.key)) gatesOf.set(G.key, []);
      gatesOf.get(G.key).push(G);
    }
    for (const e of S.etapas) {
      const st = STYLE[e.u] || STYLE.vi, urb = e.u === 'lr' ? 'La Rioja' : 'Villa Italia';
      // el muro es sólido desde el inicio (aunque todavía no se vea), para que nadie lo atraviese de lejos
      for (let i = 0; i + 3 < e.w.length; i += 4) w.addSeg(w.waterSegs, e.w[i], e.w[i + 1], e.w[i + 2], e.w[i + 3]);
      const gs = gatesOf.get(e.key) || [];
      for (const G of gs) {
        // los pilares y la garita, fuera de los carriles (src/garitas.js); la de La Rioja lleva la torre y la oficina a la
        // izquierda, entrando (src/riojafach.js)
        for (const q of solidosGarita(G, e.u === 'lr' && !G.via ? 'rioja' : 'comun')) north.solid(h.ccw(q.p));
        if (e.u === 'lr' && !G.via) {
          // va en su propio sitio (malla chica, con radio amplio para que se arme antes que las casas al acercarse)
          north.site('au-garita-' + e.key + '-' + gs.indexOf(G), G.x, G.z, 150, () => {
            const g = new THREE.Group(), b = new Builder(), gl = new Builder();
            this.gate(g, b, gl, G, e, st);
            return this.pack(g, b, gl);
          });
        }
      }
      const vacia = e.calles < 40;
      const desc = `Etapa ${e.n} de la urbanización ${urb}. ` + (e.plano
        ? 'Hecha a detalle con su croquis: las filas de casas de dos pisos con su jardín al frente, la franja verde, el lago, el parque con la casa club, la piscina y la canchita, y la garita con los carriles de visitante y residente. (El croquis va encajado sobre las calles de OpenStreetMap; las posiciones son aproximadas, a pocos metros.)'
        : (vacia
          ? 'En OpenStreetMap todavía no tiene calles ni casas: aquí es un lote cercado con su muro.'
          : 'Calles cerradas con casas de dos pisos, su muro perimetral y la garita en la entrada.') + ' (El muro sigue el contorno de OSM y es aproximado.)');
      info(e.key, `${e.n} (${urb})`, desc, e.c[0], e.c[1], Math.min(e.r, 260), { short: e.n });
      if (S.spots && S.spots[e.key]) pos([e.key, e.key + (e.u === 'lr' ? 'larioja' : 'villaitalia')], S.spots[e.key]);
      north.site('au-' + e.key, e.c[0], e.c[1], e.r, () => this.etapa(e, gs, st));
    }
    // las casas de La Rioja: sus fachadas (y en Bolonia el jardín del frente), en grupos de 200 m
    const R = S.rioja || {}, cells = new Map();
    const cell = (x, z) => { const k = Math.floor(x / 200) + '_' + Math.floor(z / 200); if (!cells.has(k)) cells.set(k, { f: [], j: [] }); return cells.get(k); };
    for (let i = 0; i + 7 < (R.fach || []).length; i += 8) cell(R.fach[i], R.fach[i + 1]).f.push(...R.fach.slice(i, i + 8));
    const BL = (R.bolonia && R.bolonia.lots) || [];
    for (let i = 0; i + 5 < BL.length; i += 6) cell(BL[i], BL[i + 1]).j.push(...BL.slice(i, i + 6));
    for (const [k, C] of cells) {
      const [i, j] = k.split('_').map(Number);
      north.site('au-fach-' + k, i * 200 + 100, j * 200 + 100, 140 + 150, () => {
        const g = new THREE.Group(), b = new Builder();
        // las casas dentro de un solar de Bolonia ya traen su jardín con plantas
        const J = C.j, enSolar = (x, z) => { for (let q = 0; q + 5 < J.length; q += 6) { const L = Math.hypot(J[q + 2] - J[q], J[q + 3] - J[q + 1]), ux = (J[q + 2] - J[q]) / L, uz = (J[q + 3] - J[q + 1]) / L, sg = J[q + 4] < 0 ? -1 : 1, u = (x - J[q]) * ux + (z - J[q + 1]) * uz, v = ((x - J[q]) * -uz + (z - J[q + 1]) * ux) * sg; if (u > -0.5 && u < L + 0.5 && v > -0.5 && v < Math.abs(J[q + 4]) + 0.5) return true; } return false; };
        riojaFachadas(b, C.f, north.lowSpec, J.length ? (ax, az, bx, bz, nx, nz) => !enSolar((ax + bx) / 2 - nx * 1.2, (az + bz) / 2 - nz * 1.2) : null);
        riojaJardines(b, C.j, north.lowSpec);
        return this.pack(g, b, null);
      });
    }
    // la casa de la foto (su solar trae el retiro negativo): sin tiendita, rótulos, postes ni vendedores encima
    for (let i = 0; i + 5 < BL.length; i += 6) if (BL[i + 5] < 0) {
      const [ax, az, bx, bz, Ds] = BL.slice(i, i + 5), L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      const sg = Ds < 0 ? -1 : 1, nx = -uz * sg, nz = ux * sg, D = Math.abs(Ds), skip0 = w.barrioSkip;
      w.barrioSkip = (x, z) => {
        const u = (x - ax) * ux + (z - az) * uz, v = (x - ax) * nx + (z - az) * nz;
        return (u > -1 && u < L + 1 && v > -2 && v < D + 1) || (skip0 ? skip0(x, z) : false);
      };
    }
    // la casa de la foto frente al club (modelo 4): ?en=casabolonia cae en la calle, delante de ella
    for (let i = 0; i + 7 < (R.fach || []).length; i += 8) if (R.fach[i + 6] === 4) {
      const F = R.fach, W = Math.hypot(F[i + 2] - F[i], F[i + 3] - F[i + 1]), sg = F[i + 4] < 0 ? -1 : 1;
      const nx = (-(F[i + 3] - F[i + 1]) / W) * sg, nz = ((F[i + 2] - F[i]) / W) * sg;
      pos(['casabolonia'], [(F[i] + F[i + 2]) / 2 - nx * 11, (F[i + 1] + F[i + 3]) / 2 - nz * 11]);
    }
    // Bolonia: el parque con la casa club, la piscina y la canchita, y la franja verde
    if (R.bolonia) {
      const B = R.bolonia, cen = (p) => p.reduce((a, [x, z]) => [a[0] + x / p.length, a[1] + z / p.length], [0, 0]);
      const [px, pz] = cen(B.park), [cx, cz] = cen(B.club), [kx, kz] = cen(B.court);
      // la reja del club y las dos alas de la casa club no se atraviesan (se entra por el pasillo del medio)
      if (B.reja) for (const [x0, z0, x1, z1] of boloniaSolidos(B)) w.addSeg(w.waterSegs, x0, z0, x1, z1);
      else this.north.solid(this.h.ccw(B.club.flat()));
      north.site('au-bolonia-parque', px, pz, 160, () => {
        const g = new THREE.Group(), b = new Builder(), gl = new Builder();
        boloniaParque(b, gl, B, north.lowSpec);
        return this.pack(g, b, gl);
      });
      // la entrada al club: la calle delante del pasillo de la casa club
      const [A, Bc, , Dq] = B.club, mx = (A[0] + Bc[0]) / 2, mz = (A[1] + Bc[1]) / 2, cl = Math.hypot(Bc[0] - A[0], Bc[1] - A[1]);
      let fnx = -(Bc[1] - A[1]) / cl, fnz = (Bc[0] - A[0]) / cl;
      if ((Dq[0] - A[0]) * fnx + (Dq[1] - A[1]) * fnz > 0) { fnx = -fnx; fnz = -fnz; } // hacia la calle
      info('clubbolonia', 'Club social de Bolonia', 'El club social de la Etapa Bolonia (La Rioja), como en la foto satelital: todo cerrado con reja y la entrada por la casa club de teja; adentro la piscina de grandes con sus carriles, la de niños, las sombrillas, la cancha múltiple y la de fútbol sintética. Abajo, afuera de la reja, el parquecito de olivos negros y suches. (Posiciones aproximadas, a pocos metros.)', cx, cz, 50, { short: 'Club Bolonia', ox: fnx, oz: fnz, d: 15 });
      pos(['clubbolonia', 'clubsocialbolonia'], [mx + fnx * 9, mz + fnz * 9]);
      const [qx, qz] = cen(B.pool2 || B.pool), [ox, oz] = cen(B.pool);
      pos(['piscinabolonia'], [ox + (qx - ox) * 0.5 + 6, oz + (qz - oz) * 0.5]);
      pos(['canchabolonia'], [kx, kz + 10]);
      if (B.futbol) { const [fx, fz] = cen(B.futbol); pos(['futbolbolonia', 'canchafutbolbolonia'], [fx + 9, fz]); }
      if (B.parquecito) { const [qx2, qz2] = cen(B.parquecito); pos(['parquebolonia', 'parquecitobolonia'], [qx2, qz2]); }
      else pos(['parquebolonia'], [px, pz]);
      const G = (S.gates || []).filter((q) => q.key === 'bolonia' && !q.via).sort((a, b) => b.w - a.w)[0];
      if (G) {
        pos(['garitabolonia', 'entradabolonia'], [G.x + G.ox * 16, G.z + G.oz * 16]);
        info('garitabolonia', 'Garita de Bolonia', 'La entrada de la Etapa Bolonia, como en la foto: la torre con su frontón curvo y las persianas, la oficina, y el pórtico de teja con los carriles de visitante y residente y sus plumas. (Arte original, formas simplificadas.)', G.x, G.z, 25, { short: 'Garita Bolonia', ox: G.ox, oz: G.oz });
      }
    }
    for (const u of ['vi', 'lr']) {
      if (!S[u]) continue;
      const name = u === 'lr' ? 'La Rioja' : 'Villa Italia', key = u === 'lr' ? 'larioja' : 'villaitalia';
      info(key, `Urbanización ${name}`, DESC[u], S[u].c[0], S[u].c[1], 600, { short: name, big: true });
      // la entrada principal más ancha de sus etapas con calles
      const G = (S.gates || []).filter((g) => g.main && !g.via && g.lane == null && S.etapas.find((e) => e.key === g.key && e.u === u)).sort((a, b) => b.w - a.w)[0];
      if (G) pos([key, u === 'lr' ? 'rioja' : 'italia'], [G.x + G.ox * 14, G.z + G.oz * 14]);
    }
    if (S.redondel) {
      const [x, z] = S.redondel.c, r = S.redondel.r;
      info('redondellarioja', 'Redondel La Rioja', 'El redondel de la Av. La Rioja con la Av. León Febres Cordero, en La Aurora: de aquí salen las etapas de La Rioja.', x, z, 120, { short: 'Redondel La Rioja' });
      pos(['redondellarioja', 'redondel'], [x + r + 10, z]);
      pos(['aurora', 'laaurora'], [x + r + 10, z]);
      this.post(x, z, 5);
      north.site('au-redondel', x, z, r + 10, () => this.redondel(x, z, r));
    }
  }

  post(x, z, d) {
    const r = d / 2;
    this.north.solid(this.h.ccw([x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]));
  }
  mesh(b) { return this.north.mesh(b); }
  pack(g, b, gl) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }

  // ---------- una etapa: su muro y sus portadas ----------
  etapa(e, gs, st) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const W = e.w;
    for (let i = 0; i + 3 < W.length; i += 4) {
      const x1 = W[i], z1 = W[i + 1], x2 = W[i + 2], z2 = W[i + 3];
      const L = Math.hypot(x2 - x1, z2 - z1);
      if (L < 0.3) continue;
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, a = Math.atan2(z2 - z1, x2 - x1);
      const y = Math.min(heightAt(x1, z1), heightAt(x2, z2), heightAt(mx, mz)) - 0.3;
      obx(b, mx, y, mz, L + 0.25, 2.9, 0.25, a, st.wall);
      obx(b, mx, y + 2.9, mz, L + 0.3, 0.14, 0.36, a, st.cap);
    }
    for (const G of gs) if (!(e.u === 'lr' && !G.via)) this.gate(g, b, gl, G, e, st);
    return this.pack(g, b, gl);
  }

  // portada: pilares, viga con el nombre de la etapa, isla con las plumas y garita del guardia
  gate(g, b, gl, G0, e, st) {
    const est = e.u === 'lr' && !G0.via && !this.S.urbs ? 'rioja' : 'comun', G = colocada(G0), S = sitios(est, G), sin = G.sin;
    const y = heightAt(G.x, G.z), tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), half = G.w / 2 + 2;
    // La Rioja: la garita de las fotos (src/riojafach.js), con sus palmeras afuera
    if (est === 'rioja') {
      riojaGarita(g, this.h, b, gl, G, e, this.north.lowSpec);
      const x = G.x - tx * (half + 2.5) + G.ox * 3, z = G.z - tz * (half + 2.5) + G.oz * 3;
      if (!sin.has('palma-')) palm(b, x, heightAt(x, z), z, 0.85);
      return;
    }
    for (const s of [-1, 1]) {
      const x = G.x + tx * s * half, z = G.z + tz * s * half;
      obx(b, x, y, z, 1.8, 5.4, 1.8, a, st.stone);
      obx(b, x, y + 5.4, z, 2.2, 0.45, 2.2, a, st.band);
      gl.addGeometry(PRIM.sphere, M(x, y + 6.1, z, 0.55, 0.55, 0.55), '#fff1c8');
    }
    // un pasaje entre dos etapas o hacia un lote sin calles no lleva portada de entrada, solo los pilares
    if (G.via) return;
    obx(b, G.x, y + 4.5, G.z, half * 2 + 1.8, 1.2, 1.1, a, st.band);
    twoSided(g, this.h, e.n.toUpperCase(), Math.min(half * 2 - 1, 11), 1.0, { bg: st.band, fg: st.fg, sub: st.urb }, G.x, y + 5.1, G.z, G.ox, G.oz, 0.6);
    plumas(b, G, S, y);
    // garita, a un lado y adentro (o en medio de las dos calzadas), con su ventana hacia la calle y la luz encendida
    const [gu, gv, gL = 3.2] = S.g, gx = G.x + tx * gu + G.ox * gv, gz = G.z + tz * gu + G.oz * gv, gy = heightAt(gx, gz);
    obx(b, gx, gy, gz, gL, 2.8, 3.2, a, st.stone);
    obx(b, gx, gy + 2.8, gz, gL + 0.8, 0.35, 4, a, st.band);
    obx(b, gx + G.ox * 1.62, gy + 1.1, gz + G.oz * 1.62, gL - 1, 1, 0.06, a, '#9cc0d8');
    gl.addGeometry(PRIM.box, M(gx, gy + 2.6, gz, 1, 0.12, 1), '#fff1c8');
    // palmeras y faroles a los lados, del lado de afuera
    for (const s of [-1, 1]) {
      const x = G.x + tx * s * (half + 2.5) + G.ox * 3, z = G.z + tz * s * (half + 2.5) + G.oz * 3;
      if (sin.has(s < 0 ? 'palma-' : 'palma+')) continue;
      if (s < 0 || !G.main) palm(b, x, heightAt(x, z), z, 0.85);
      else lamp(b, gl, x, heightAt(x, z), z, 4.5);
    }
  }

  // ---------- Redondel La Rioja: el césped con palmeras y faroles ----------
  redondel(x, z, r) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), y = heightAt(x, z);
    const n = Math.max(6, Math.round((r * 2 * Math.PI) / 14));
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2, px = x + Math.cos(t) * (r - 3), pz = z + Math.sin(t) * (r - 3);
      if (i % 2) palm(b, px, heightAt(px, pz), pz, 0.9);
      else lamp(b, gl, px, heightAt(px, pz), pz, 5);
    }
    // monumento sencillo al centro: base y un letrero de dos caras
    obx(b, x, y, z, 5, 0.8, 5, 0, '#d9d3c6');
    obx(b, x, y + 0.8, z, 1.4, 4, 1.4, Math.PI / 4, '#2f4a6b');
    twoSided(g, this.h, 'LA RIOJA', 5, 1.1, { bg: '#2f4a6b', fg: '#ffffff', sub: 'LA AURORA' }, x, y + 1.6, z, 1, 0, 1.05);
    return this.pack(g, b, gl);
  }
}
