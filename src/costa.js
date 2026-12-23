// La Vía a la Costa (arte original, formas simplificadas): Puerto Azul con el Guayaquil Yacht Club, sus
// muelles, los yates amarrados y los que navegan por el Estero Mongón; las portadas de Puerto Azul, Bosques
// de la Costa, Belo Horizonte, Portofino y Laguna Club; el Panteón Metropolitano con sus bóvedas; el
// Terminal Terrestre Municipal Costa con sus andenes; y las antenas de Cerro Azul. El manglar de los ramales
// del estero lo pone la orilla natural (build-shore.mjs y water.js). Como en north.js, cada lugar se arma
// al acercarse y se libera al alejarse. Los contornos y puntos vienen de OpenStreetMap (data/places.json → costa).
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { glowMat } from './fx.js';
import { heightAt } from './terrain.js';
import { parkSlot } from './parked.js';
import { rng, cen, pointIn, obx, frame, palm, tree, bench, lamp, parkedCar, flag, twoSided } from './oeste.js';

const TAU = Math.PI * 2;
const HULLS = ['#f7f7f4', '#f2f2ee', '#eef1f4', '#1f2a36', '#f4f4f0', '#2b4c7e', '#f6f5f0'];

// un yate (o velero) con la proa hacia ang; casco en el agua a la altura y
function addYacht(b, x, y, z, ang, len, kind, col) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const at = (u) => [x + c * u, z + s * u];
  const ry = -ang;
  if (kind === 'sail') {
    const w = len * 0.28;
    b.addGeometry(PRIM.sphere, M(x, y + 0.25, z, len, 1.3, w, ry), col);
    b.addGeometry(PRIM.box, M(x, y + 0.75, z, len * 0.78, 0.18, w * 0.8, ry), '#c8a77a');
    const [cx, cz] = at(-len * 0.08);
    b.addGeometry(PRIM.box, M(cx, y + 1.1, cz, len * 0.32, 0.7, w * 0.55, ry), '#f6f6f2');
    b.addGeometry(PRIM.box, M(cx, y + 1.3, cz, len * 0.3, 0.18, w * 0.57, ry), '#24313d');
    const [mx, mz] = at(len * 0.08);
    b.addGeometry(PRIM.cyl6, M(mx, y + 0.8 + len * 0.62, mz, 0.12, len * 1.25, 0.12), '#d9dcdf');
    const [bx, bz] = at(-len * 0.12);
    b.addGeometry(PRIM.box, M(bx, y + 2.2, bz, len * 0.42, 0.32, 0.32, ry), '#1f4f86');
    return;
  }
  const w = len * 0.31;
  b.addGeometry(PRIM.sphere, M(x, y + 0.3, z, len, 1.6, w, ry), col);
  b.addGeometry(PRIM.box, M(x, y + 0.35, z, len * 0.86, 0.22, w * 0.93, ry), '#2a3a4a');
  b.addGeometry(PRIM.box, M(x, y + 0.95, z, len * 0.8, 0.22, w * 0.86, ry), '#f6f6f2');
  const [cx, cz] = at(-len * 0.06);
  b.addGeometry(PRIM.box, M(cx, y + 1.05, cz, len * 0.48, 1.25, w * 0.72, ry), '#fbfbf8');
  b.addGeometry(PRIM.box, M(cx, y + 1.55, cz, len * 0.5, 0.42, w * 0.74, ry), '#1c2833');
  if (len >= 13) {
    const [fx, fz] = at(-len * 0.12);
    b.addGeometry(PRIM.box, M(fx, y + 2.3, fz, len * 0.26, 0.6, w * 0.6, ry), '#fbfbf8');
    b.addGeometry(PRIM.box, M(fx, y + 3.4, fz, len * 0.28, 0.08, w * 0.66, ry), '#e9e6dc');
    for (const v of [-1, 1]) {
      const px = fx - s * v * w * 0.28, pz = fz + c * v * w * 0.28;
      b.addGeometry(PRIM.box, M(px, y + 2.95, pz, 0.08, 0.9, 0.08, ry), '#c9ccd0');
    }
  }
  // popa con la plataforma de baño
  const [px, pz] = at(-len * 0.47);
  b.addGeometry(PRIM.box, M(px, y + 0.5, pz, len * 0.08, 0.12, w * 0.8, ry), '#c8a77a');
}

export class Costa {
  constructor(north, h) {
    this.north = north; this.h = h;
    const lm = north.lm, w = north.world, S = (north.places && north.places.costa) || {};
    this.S = S; this.w = w;
    const info = (key, name, desc, x, z, r, extra = {}) => lm.info.push({ key, name, desc, r, x, z, ...extra });
    const pos = (keys, p) => { for (const k of keys) if (!lm.pos[k]) lm.pos[k] = p; };
    for (const [x, z] of S.hide || []) w.exclusions.push({ x, z, r: 3 });
    const FR = S.front || {};

    // ---------- Guayaquil Yacht Club ----------
    if (S.marina) {
      const [mx, mz] = cen(S.marina);
      let cx = mx, cz = mz;
      if (S.club) {
        const f = (this.clubF = frame(S.club, FR.club));
        cx = f.cx; cz = f.cz;
        this.solidOnce('club', S.club);
        w.treeClear.push({ x: f.cx, z: f.cz, r: Math.max(f.L, f.D) * 0.7 });
        // la entrada del club: por detrás, del lado de tierra
        pos(['yachtclub', 'guayaquilyachtclub', 'clubdeyates'], f.F(0, -f.D / 2 - 10));
      }
      info('yachtclub', 'Guayaquil Yacht Club', 'El club de yates de Puerto Azul, a la orilla del Estero Mongón: los muelles con los yates y veleros amarrados, la casa club con su terraza y los yates que salen a navegar por el estero.' + (S.club ? ' (La casa club es de forma aproximada.)' : ''), cx, cz, 200, { short: 'Yacht Club', big: true });
      north.site('co-yacht', mx, mz, 260, () => this.marina());
      if (!lm.pos.yachtclub) pos(['yachtclub', 'guayaquilyachtclub', 'clubdeyates'], [mx, mz]);
    }
    // ---------- los yates que navegan por el estero ----------
    if (S.route && S.route.length >= 4) {
      const R = S.route, n = R.length / 2, cum = [0];
      for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(R[i * 2] - R[i * 2 - 2], R[i * 2 + 1] - R[i * 2 - 1]));
      const L = cum[n - 1];
      this.route = { R, n, cum, L };
      const [rx, rz] = this.along(L / 2);
      info('esteromongon', 'Estero Mongón', 'El ramal del Estero Salado frente a Puerto Azul: agua mansa y turbia entre el manglar, por donde salen los yates del club.', rx, rz, 300, { short: 'Estero Mongón' });
      north.site('co-yates', rx, rz, L / 2 + 60, (site) => this.cruisers(site));
      pos(['estero', 'esteromongon'], [S.route[0], S.route[1]]);
    }

    // ---------- portadas de las urbanizaciones ----------
    const URB = {
      puertoazul: ['Puerto Azul', 'La urbanización junto al estero en el km 10 de la Vía a la Costa, con sus tres puertas, sus calles privadas, el Yacht Club y los muelles.', ['puertoazul'], S.puertoazul],
      bosques: ['Bosques de la Costa', 'Urbanización al norte de la Vía a la Costa, frente a Puerto Azul, al pie de los cerros, con su garita a la entrada.', ['bosquesdelacosta', 'bosques'], S.bosques],
      belo: ['Belo Horizonte', 'Urbanización de la Vía a la Costa entre Torres del Salado y Portofino, con su portada y su garita.', ['belohorizonte', 'belo'], S.belo],
      portofino: ['Portofino', 'Urbanización a orillas del estero en la Vía a la Costa, con su fuente iluminada y el muelle al fondo.', ['portofino'], S.portofino],
      laguna: ['Laguna Club', 'Urbanización de la Vía a la Costa organizada alrededor de su laguna, con la portada sobre la entrada.', ['lagunaclub', 'laguna'], S.laguna],
    };
    const seen = new Set();
    for (const G of S.gates || []) {
      const base = G.key.split('-')[0], U = URB[base];
      const tx = -G.oz, tz = G.ox, half = G.w / 2 + 2;
      for (const s of [-1, 1]) this.post(`gate-${G.key}-${s}`, G.x + tx * s * half, G.z + tz * s * half, 1.8);
      north.site('co-gate-' + G.key, G.x, G.z, 40, () => this.gate(G));
      if (!U || seen.has(base)) continue;
      seen.add(base);
      const [cx, cz] = U[3] ? cen(U[3]) : [G.x, G.z];
      info('urb-' + base, U[0], U[1], cx, cz, 300, { short: U[0] });
      pos(U[2], [G.x + G.ox * 22, G.z + G.oz * 22]);
    }

    // ---------- Panteón Metropolitano ----------
    if (S.panteon) {
      const f = (this.panF = frame(S.panteon, FR.panteon));
      info('panteon', 'Panteón Metropolitano', 'El cementerio de la Vía a la Costa: muro blanco, la portada con la cruz, la capilla y las filas de bóvedas entre el césped y los árboles.', f.cx, f.cz, 160, { short: 'Panteón Metropolitano', big: true });
      north.site('co-panteon', f.cx, f.cz, 180, () => this.panteon(f));
      this.panBlocks = this.panteonBlocks(f);
      for (const [i, r] of this.panBlocks.entries()) this.solidOnce('pan-' + i, r);
      pos(['panteon', 'panteonmetropolitano', 'cementeriocosta'], f.F(0, f.D / 2 + 14));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.min(f.L, f.D) * 0.45 });
    }

    // ---------- Terminal Terrestre Municipal Costa ----------
    if (S.terminal) {
      const f = (this.terF = frame(S.terminal, FR.terminal));
      const W = Math.min(f.L * 0.6, 96);
      this.terB = { W, v0: f.D / 2 - 34, v1: f.D / 2 - 12 };
      this.solidOnce('terminal', f.rect(-W / 2, W / 2, this.terB.v0, this.terB.v1));
      info('terminalcosta', 'Terminal Terrestre Municipal Costa', 'El terminal de buses de la Vía a la Costa junto a la Perimetral: el edificio de boletería, los andenes techados y los buses que salen hacia la Costa y Chongón.', f.cx, f.cz, 160, { short: 'Terminal Costa', big: true });
      north.site('co-terminal', f.cx, f.cz, 170, () => this.terminal(f));
      pos(['terminalcosta', 'terminaldelacosta', 'terminalterrestrecosta'], f.F(0, f.D / 2 + 4));
      w.treeClear.push({ x: f.cx, z: f.cz, r: Math.min(f.L, f.D) * 0.5 });
    }

    // ---------- Cerro Azul y sus antenas ----------
    const CA = S.cerroazul;
    if (CA && CA.ant && CA.ant.length) {
      const A = CA.ant;
      let ax = 0, az = 0;
      for (let i = 0; i < A.length; i += 2) { ax += A[i]; az += A[i + 1]; }
      ax /= A.length / 2; az /= A.length / 2;
      let spread = 0;
      for (let i = 0; i < A.length; i += 2) spread = Math.max(spread, Math.hypot(A[i] - ax, A[i + 1] - az));
      for (let i = 0; i < A.length; i += 2) this.post('ant-' + i, A[i], A[i + 1], 3);
      const [px, pz] = CA.peak || [ax, az];
      info('cerroazul', 'Cerro Azul', 'El cerro sobre la Vía a la Costa, entre la ESPOL y Bosques de la Costa: en su lomo, la fila de antenas de radio, televisión y telefonía que se ve desde toda la ciudad.', px, pz, 400, { short: 'Cerro Azul', big: true });
      // las torres se ven de lejos: el sitio se arma desde más lejos que los demás
      north.site('co-antenas', ax, az, spread + 700, () => this.antennas(A));
      // el punto de partida: junto a la torre más cercana a la cima
      let bi = 0, bd = Infinity;
      for (let i = 0; i < A.length; i += 2) { const d = Math.hypot(A[i] - px, A[i + 1] - pz); if (d < bd) { bd = d; bi = i; } }
      pos(['cerroazul', 'antenas'], [A[bi] + 12, A[bi + 1] + 12]);
    }

    for (const [k, p] of Object.entries(S.spots || {})) pos([k], [p.x, p.z]);
  }

  mesh(b, glass = false) { return this.north.mesh(b, glass ? this.w.buildMat || (this.w.mat && this.w.mat.build) : undefined); }
  solidOnce(key, ring) {
    this._solid = this._solid || new Set();
    if (this._solid.has(key)) return;
    this._solid.add(key);
    this.north.solid(this.h.ccw(ring));
  }
  post(key, x, z, d) { const r = d / 2; this.solidOnce(key, [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r]); }
  pack(g, b, gl) {
    if (b && b.idx.length) g.add(this.mesh(b));
    if (gl && gl.idx.length) g.add(new THREE.Mesh(gl.build(), glowMat));
    return g;
  }
  // punto y rumbo a la distancia s por la ruta de los yates
  along(s) {
    const { R, n, cum } = this.route;
    let i = 1;
    while (i < n - 1 && cum[i] < s) i++;
    const t = Math.max(0, Math.min(1, (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
    const x0 = R[i * 2 - 2], z0 = R[i * 2 - 1], x1 = R[i * 2], z1 = R[i * 2 + 1];
    return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, Math.atan2(z1 - z0, x1 - x0)];
  }

  // ---------- marina: muelles, yates amarrados y la casa club ----------
  marina() {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), S = this.S, r = rng(77);
    const DY = 0.6;
    for (const pr of S.piers || []) {
      const p = pr.p, wd = pr.w;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const x1 = p[i], z1 = p[i + 1], x2 = p[i + 2], z2 = p[i + 3], L = Math.hypot(x2 - x1, z2 - z1);
        if (L < 0.5) continue;
        const a = Math.atan2(z2 - z1, x2 - x1), mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
        obx(b, mx, DY, mz, L + wd * 0.5, 0.25, wd, a, '#a2825e');
        // pilotes cada ~6 m
        const k = Math.max(1, Math.round(L / 6)), nx = -Math.sin(a), nz = Math.cos(a);
        for (let q = 0; q <= k; q++) for (const sd of [-1, 1]) {
          const px = x1 + ((x2 - x1) * q) / k + nx * sd * (wd / 2), pz = z1 + ((z2 - z1) * q) / k + nz * sd * (wd / 2);
          b.addGeometry(PRIM.cyl6, M(px, DY - 0.4, pz, 0.24, 2.2, 0.24), '#5e4530');
        }
        if (wd > 2 && L > 10) for (let q = 1; q < k; q += 2) lamp(b, gl, mx + ((x2 - x1) / L) * (q - k / 2) * 6 + nx * (wd / 2 - 0.2), DY + 0.25, mz + ((z2 - z1) / L) * (q - k / 2) * 6 + nz * (wd / 2 - 0.2), 3);
      }
    }
    for (const [x, z, a, len] of S.moor || []) {
      const kind = r() < 0.3 ? 'sail' : 'motor';
      addYacht(b, x, -0.15, z, a + (r() < 0.5 ? Math.PI : 0), kind === 'sail' ? Math.min(len, 12) : len, kind, HULLS[Math.floor(r() * HULLS.length)]);
    }
    if (this.clubF) this.club(b, gl, this.clubF);
    this.flushSigns(g);
    return this.pack(g, b, gl);
  }
  club(b, gl, f) {
    const y = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => heightAt(...f.F((u * f.L) / 2, (v * f.D) / 2))));
    const L = f.L, D = f.D, NAVY = '#123a6b';
    // planta baja, terraza y planta alta retirada
    f.box(b, 0, 0, y, L, 4, D, '#f6f4ee');
    f.box(b, 0, 0, y + 4, L + 0.6, 0.4, D + 0.6, NAVY);
    f.box(b, 0, -D * 0.15, y + 4.4, L * 0.7, 3.4, D * 0.6, '#f6f4ee');
    f.box(b, 0, -D * 0.15, y + 7.8, L * 0.74, 0.5, D * 0.66, NAVY);
    // ventanales hacia el agua
    f.box(b, 0, D / 2 + 0.05, y + 0.8, L - 3, 2.4, 0.1, '#7fa9c6');
    f.box(b, 0, D * 0.15 + 0.05, y + 5, L * 0.66, 2.2, 0.1, '#7fa9c6');
    // baranda de la terraza
    f.box(b, 0, D / 2 - 0.2, y + 4.4, L, 0.9, 0.12, '#ffffff');
    for (const s of [-1, 1]) f.box(b, (s * L) / 2 - s * 0.2, D * 0.17, y + 4.4, 0.12, 0.9, D * 0.66, '#ffffff');
    // sombrillas en la terraza
    for (let k = -2; k <= 2; k += 2) {
      const [x, z] = f.F((k * L) / 6, D / 2 - 2.6);
      b.addGeometry(PRIM.cyl6, M(x, y + 5.4, z, 0.1, 2, 0.1), '#e9e6dc');
      b.addGeometry(PRIM.cone8, M(x, y + 6.5, z, 3.2, 0.7, 3.2), k ? '#1f4f86' : '#f2f2ee');
    }
    this.sign2(f, 'GUAYAQUIL YACHT CLUB', 16, 1.6, { bg: NAVY, fg: '#ffffff', sub: 'PUERTO AZUL' }, 0, D / 2 + 0.3, y + 2.8);
    this.sign2(f, 'GUAYAQUIL YACHT CLUB', 16, 1.6, { bg: NAVY, fg: '#ffffff', sub: 'PUERTO AZUL' }, 0, -D / 2 - 0.3, y + 2.8, true);
    // mástil de señales con los gallardetes
    const [mx, mz] = f.F(L / 2 + 6, D / 2 + 3);
    b.addGeometry(PRIM.cyl6, M(mx, y + 7, mz, 0.22, 14, 0.22), '#f4f4f0');
    obx(b, mx, y + 11.5, mz, 5, 0.18, 0.18, f.a, '#f4f4f0');
    const COLS = ['#d0342c', '#f2c230', '#1f4fa0', '#ffffff', '#2f8a57'];
    for (let k = 0; k < 5; k++) {
      const u = -2.2 + k * 1.1, x = mx + f.tx * u, z = mz + f.tz * u;
      b.addGeometry(PRIM.box, M(x, y + 10.8 - k * 0.15, z, 0.7, 0.9, 0.05, -f.a), COLS[k]);
    }
    flag(b, ...(() => { const [x, z] = f.F(-L / 2 - 6, D / 2 + 3); return [x, y, z]; })(), 12, f.nx, f.nz, 'ec');
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const [x, z] = f.F(s * (L / 2 + 3 + k * 5), -D / 2 - 4);
      palm(b, x, heightAt(x, z), z, 0.9);
    }
    for (let k = -1; k <= 1; k += 2) { const [x, z] = f.F((k * L) / 3, -D / 2 - 1.2); gl.addGeometry(PRIM.box, M(x, y + 3.2, z, 1.2, 0.4, 0.3, -f.a), '#ffe9c2'); }
  }
  sign2(f, text, wd, ht, opts, u, v, y, back = false) {
    const [x, z] = f.F(u, v), s = back ? -1 : 1;
    return this._signs.push([text, wd, ht, opts, x, y, z, f.nx * s, f.nz * s]);
  }
  get _signs() { return (this.__signs = this.__signs || []); }
  flushSigns(g) {
    for (const [text, wd, ht, opts, x, y, z, nx, nz] of this._signs) g.add(this.h.put(this.h.sign(text, wd, ht, opts), x, y, z, nx, nz));
    this.__signs = [];
  }

  // ---------- yates navegando: van y vuelven por el canal del estero ----------
  cruisers(site) {
    const g = new THREE.Group(), list = [], L = this.route.L;
    const SPEC = [['motor', 16, '#f7f7f4', 6.5, 0], ['sail', 11, '#f4f4f0', 3.8, 0.35], ['motor', 12, '#1f2a36', 5.5, 0.62], ['motor', 9, '#f2f2ee', 7.5, 0.85]];
    const n = this.north.lowSpec ? 2 : SPEC.length;
    for (let k = 0; k < n; k++) {
      const [kind, len, col, sp, ph] = SPEC[k];
      const b = new Builder();
      addYacht(b, 0, 0, 0, 0, len, kind, col);
      // estela: espuma blanca detrás de la popa
      if (kind === 'motor') b.addGeometry(PRIM.box, M(-len * 0.75, 0.05, 0, len * 0.6, 0.04, len * 0.22), '#eef3f4');
      const m = this.mesh(b);
      m.userData.moves = true;
      g.add(m);
      list.push({ m, len, sp, s: ph * 2 * L, side: k % 2 ? 1 : -1 });
    }
    site.anim = (dt, t) => {
      for (const o of list) {
        o.s = (o.s + o.sp * dt) % (2 * L);
        const back = o.s > L, d = back ? 2 * L - o.s : o.s;
        const [x, z, a] = this.along(d);
        // cada uno por su lado del canal (a la derecha según el rumbo)
        const head = back ? a + Math.PI : a, off = 9 * o.side * (back ? -1 : 1);
        o.m.position.set(x - Math.sin(a) * off, Math.sin(t * 1.4 + o.len) * 0.08, z + Math.cos(a) * off);
        o.m.rotation.set(Math.sin(t * 0.9 + o.len) * 0.02, -head, Math.sin(t * 1.1) * 0.015);
        o.m.updateMatrix();
      }
    };
    site.anim(0, 0);
    return g;
  }

  // ---------- portada de urbanización: pilares, viga con el nombre, garita y pluma ----------
  gate(G) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const y = heightAt(G.x, G.z), tx = -G.oz, tz = G.ox, a = Math.atan2(tz, tx), half = G.w / 2 + 2;
    const STYLE = {
      puertoazul: ['#f1ece0', '#1f4f86', '#ffffff'],
      bosques: ['#cbbfa8', '#2f5d3a', '#ffffff'],
      belo: ['#ede4d3', '#7a4a2a', '#ffffff'],
      portofino: ['#f0d9b5', '#b0502e', '#ffffff'],
      laguna: ['#e9eef0', '#1b6f8a', '#ffffff'],
    }[G.key.split('-')[0]] || ['#eeeae2', '#33475b', '#ffffff'];
    const [stone, band, fg] = STYLE;
    for (const s of [-1, 1]) {
      const x = G.x + tx * s * half, z = G.z + tz * s * half;
      obx(b, x, y, z, 1.8, 6, 1.8, a, stone);
      obx(b, x, y + 6, z, 2.3, 0.5, 2.3, a, band);
      gl.addGeometry(PRIM.sphere, M(x, y + 6.8, z, 0.6, 0.6, 0.6), '#fff1c8');
    }
    obx(b, G.x, y + 5, G.z, half * 2 + 1.8, 1.3, 1.2, a, band);
    const sub = G.key.startsWith('puertoazul-') ? 'PUERTA ' + G.key.split('-')[1] : 'URBANIZACIÓN';
    twoSided(g, this.h, G.name, Math.min(half * 2 - 1, 12), 1.1, { bg: band, fg, sub }, G.x, y + 5.65, G.z, G.ox, G.oz, 0.65);
    // isla central con la pluma de entrada y la de salida
    obx(b, G.x - G.ox * 4, y, G.z - G.oz * 4, 0.9, 0.25, 9, a + Math.PI / 2, '#c9c4b8');
    for (const s of [-1, 1]) {
      const bx = G.x + tx * s * 0.6 - G.ox * s * 2.5, bz = G.z + tz * s * 0.6 - G.oz * s * 2.5;
      obx(b, bx, y, bz, 0.5, 1.1, 0.5, a, '#f2c230');
      for (let k = 0; k < 4; k++) {
        const u = s * (0.6 + k * 0.9 + 0.45);
        obx(b, G.x + tx * u - G.ox * s * 2.5, y + 1.0, G.z + tz * u - G.oz * s * 2.5, 0.9, 0.12, 0.12, a, k % 2 ? '#ffffff' : '#d0342c');
      }
    }
    // garita del guardia, a un lado y adentro
    const gx = G.x + tx * (half + 3.2) - G.ox * 4, gz = G.z + tz * (half + 3.2) - G.oz * 4, gy = heightAt(gx, gz);
    obx(b, gx, gy, gz, 3.2, 2.8, 3.2, a, stone);
    obx(b, gx, gy + 2.8, gz, 4, 0.35, 4, a, band);
    obx(b, gx + G.ox * 1.62, gy + 1.1, gz + G.oz * 1.62, 2.2, 1, 0.06, a, '#9cc0d8');
    gl.addGeometry(PRIM.box, M(gx, gy + 2.6, gz, 1, 0.12, 1), '#fff1c8');
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const x = G.x + tx * s * (half + 2.5 + k * 5) + G.ox * 3, z = G.z + tz * s * (half + 2.5 + k * 5) + G.oz * 3;
      if (k || s < 0) palm(b, x, heightAt(x, z), z, 0.9);
    }
    return this.pack(g, b, gl);
  }

  // ---------- Panteón Metropolitano ----------
  // las calles internas del cementerio en el mapa (vías de servicio de los cuadros, al metro): ninguna bóveda va encima
  static PANTEON_VIAS = [[-7874,-608,-7890,-610,-7917,-618,-7967,-640,-8011,-655],[-7817,-701,-7816,-688,-7816,-665,-7822,-646],[-7800,-670,-7816,-665],[-7822,-646,-7823,-641,-7822,-636,-7817,-633,-7811,-633],[-7884,-730,-7832,-736,-7830,-717,-7880,-710],[-7886,-742,-7884,-730,-7880,-710],[-7828,-752,-7886,-742,-7983,-726,-7993,-724,-8002,-723],[-7807,-744,-7802,-748,-7800,-754,-7800,-760,-7803,-766,-7808,-770,-7813,-771,-7817,-771,-7821,-769,-7825,-766,-7828,-761,-7829,-756,-7828,-752,-7826,-748,-7823,-745,-7820,-743],[-7807,-702,-7807,-744],[-7820,-743,-7813,-742,-7807,-744],[-7820,-743,-7817,-701],[-7800,-670,-7803,-673,-7806,-679,-7807,-689,-7807,-702],[-7874,-608,-7853,-609,-7836,-616,-7819,-624,-7811,-633,-7795,-648],[-7723,-639,-7737,-641,-7745,-642,-7769,-652,-7780,-657],[-7795,-648,-7790,-662],[-7795,-648,-7785,-651,-7778,-650,-7773,-645,-7771,-640,-7771,-633,-7776,-621],[-7771,-804,-7707,-756],[-7800,-754,-7793,-753,-7788,-751,-7740,-710],[-7780,-657,-7790,-662],[-7790,-662,-7800,-670],[-7808,-770,-7811,-841],[-7825,-843,-7822,-841,-7818,-840,-7814,-840,-7811,-841,-7806,-845,-7804,-849,-7803,-855,-7804,-860,-7807,-864,-7811,-867,-7817,-868,-7823,-867,-7827,-864,-7830,-860,-7831,-856,-7831,-851,-7830,-848,-7828,-845,-7825,-843],[-7822,-841,-7821,-769]];
  panteonVia(x, z, m) {
    for (const p of Costa.PANTEON_VIAS) for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t) < m) return true;
    }
    return false;
  }
  panteonBlocks(f) {
    const ring = this.S.panteon, out = [];
    const inside = (u, v) => pointIn(...f.F(u, v), ring);
    const BL = 26, BW = 3.2;
    for (let v = f.D / 2 - 40; v > -f.D / 2 + 8; v -= 11) {
      for (let u = -f.L / 2 + 10; u + BL < f.L / 2 - 8; u += BL + 8) {
        if (Math.abs(u + BL / 2) < 8) continue; // la calle central
        if (!inside(u, v) || !inside(u + BL, v) || !inside(u, v - BW) || !inside(u + BL, v - BW)) continue;
        let via = false;
        for (let q = 0; q <= 8 && !via; q++) via = this.panteonVia(...f.F(u + (BL * q) / 8, v - BW / 2), 2.5 + BW / 2 + 1);
        if (via) continue;
        out.push(f.rect(u, u + BL, v - BW, v));
      }
    }
    return out.slice(0, 60);
  }
  panteon(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), ring = this.S.panteon;
    const y0 = (u, v) => heightAt(...f.F(u, v));
    // el muro alrededor, con la entrada al frente
    const [ex, ez] = f.F(0, f.D / 2);
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x1 = ring[i * 2], z1 = ring[i * 2 + 1], x2 = ring[j * 2], z2 = ring[j * 2 + 1], L = Math.hypot(x2 - x1, z2 - z1);
      if (L < 1) continue;
      const a = Math.atan2(z2 - z1, x2 - x1), k = Math.ceil(L / 25);
      for (let q = 0; q < k; q++) {
        const xa = x1 + ((x2 - x1) * q) / k, za = z1 + ((z2 - z1) * q) / k, xb = x1 + ((x2 - x1) * (q + 1)) / k, zb = z1 + ((z2 - z1) * (q + 1)) / k;
        const mx = (xa + xb) / 2, mz = (za + zb) / 2;
        if (Math.hypot(mx - ex, mz - ez) < 12) continue;
        obx(b, mx, heightAt(mx, mz) - 0.3, mz, L / k + 0.3, 2.7, 0.35, a, '#f1efe9');
      }
    }
    // portada con la cruz
    const v = f.D / 2, yE = y0(0, v);
    for (const s of [-1, 1]) f.box(b, s * 6, v, yE, 1.6, 6.5, 1.6, '#efece4');
    f.box(b, 0, v, yE + 6.5, 14, 1.4, 1.8, '#e2ddd2');
    f.box(b, 0, v, yE + 7.9, 0.5, 3.2, 0.5, '#d9d4c8');
    f.box(b, 0, v, yE + 9.6, 2, 0.45, 0.5, '#d9d4c8');
    this.sign2(f, 'PANTEÓN METROPOLITANO', 11, 1.1, { bg: '#2e3b4e', fg: '#ffffff', sub: 'VÍA A LA COSTA' }, 0, v + 0.95, yE + 7.15);
    // la calle central con árboles y bancas
    for (let vv = v - 8; vv > -f.D / 2 + 6; vv -= 14) for (const s of [-1, 1]) {
      const [x, z] = f.F(s * 6, vv);
      if (pointIn(x, z, ring)) (s > 0 ? palm(b, x, heightAt(x, z), z, 0.8) : tree(b, x, heightAt(x, z), z, 0.9, '#3f7a3a'));
    }
    // capilla junto a la entrada
    {
      const u = -18, vv = v - 22, yy = y0(u, vv);
      f.box(b, u, vv, yy, 10, 6, 14, '#f4f1ea');
      f.box(b, u, vv, yy + 6, 10.6, 0.5, 14.6, '#9a5a3a');
      f.box(b, u, vv + 6.2, yy, 3.4, 11, 3.4, '#f4f1ea');
      f.box(b, u, vv + 6.2, yy + 11, 0.4, 2.4, 0.4, '#d9d4c8');
      f.box(b, u, vv + 6.2, yy + 12.2, 1.6, 0.35, 0.4, '#d9d4c8');
      f.box(gl, u, vv + 7.95, yy + 1.2, 1.6, 2.6, 0.1, '#ffe2a8');
    }
    // bóvedas: bloques de nichos con su alero y las filas de lápidas
    for (const r of this.panBlocks || []) {
      const [cx, cz] = cen(r), L = Math.hypot(r[2] - r[0], r[3] - r[1]), W = Math.hypot(r[4] - r[2], r[5] - r[3]);
      const a = Math.atan2(r[3] - r[1], r[2] - r[0]), yy = heightAt(cx, cz) - 0.2;
      obx(b, cx, yy, cz, L, 4.2, W, a, '#ecebe6');
      obx(b, cx, yy + 4.2, cz, L + 0.6, 0.35, W + 1.2, a, '#b9b5ac');
      const nx = -Math.sin(a), nz = Math.cos(a);
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) obx(b, cx + nx * s * (W / 2 + 0.02), yy + 0.4 + k * 0.95, cz + nz * s * (W / 2 + 0.02), L - 0.6, 0.05, 0.04, a, '#a8a59d');
      // flores al pie
      for (let k = -2; k <= 2; k++) obx(b, cx + Math.cos(a) * k * 5 + nx * (W / 2 + 0.3), yy + 0.2, cz + Math.sin(a) * k * 5 + nz * (W / 2 + 0.3), 0.5, 0.35, 0.3, a, k % 2 ? '#d64f6a' : '#f2c230');
    }
    // cruces sobre el césped entre las bóvedas
    const r = rng(9);
    for (let k = 0; k < 40; k++) {
      const u = (r() - 0.5) * (f.L - 20), vv = (r() - 0.5) * (f.D - 20);
      const [x, z] = f.F(u, vv);
      if (!pointIn(x, z, ring) || Math.abs(u) < 9) continue;
      if ((this.panBlocks || []).some((q) => pointIn(x, z, q))) continue;
      const yy = heightAt(x, z);
      obx(b, x, yy, z, 0.18, 1.3, 0.18, f.a, '#f4f4f0');
      obx(b, x, yy + 0.85, z, 0.7, 0.16, 0.18, f.a, '#f4f4f0');
    }
    this.flushSigns(g);
    return this.pack(g, b, gl);
  }

  // ---------- Terminal Terrestre Municipal Costa ----------
  terminal(f) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), B = this.terB, W = B.W;
    const y = Math.min(heightAt(...f.F(-W / 2, B.v1)), heightAt(...f.F(W / 2, B.v1)), heightAt(...f.F(0, B.v0)));
    // edificio de boletería: vidrio al frente y alero largo
    f.box(b, 0, (B.v0 + B.v1) / 2, y, W, 8, B.v1 - B.v0, '#ece8df');
    f.box(b, 0, (B.v0 + B.v1) / 2, y + 8, W + 1, 0.6, B.v1 - B.v0 + 1, '#5d6b78');
    f.box(b, 0, B.v1 + 0.05, y + 0.6, W - 6, 5.6, 0.1, '#86a9c2');
    for (let k = -5; k <= 5; k++) f.box(b, (k * (W - 6)) / 10, B.v1 + 0.15, y + 0.6, 0.3, 5.6, 0.25, '#f4f4f0');
    f.box(b, 0, B.v1 + 4, y + 6.4, W * 0.7, 0.4, 8, '#f4f4f0');
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) f.box(b, s * (W * 0.12 + k * W * 0.11), B.v1 + 7.5, y, 0.4, 6.4, 0.4, '#9aa3ab');
    for (let k = -3; k <= 3; k++) f.box(gl, (k * W) / 8, B.v1 + 4, y + 6.35, 2.4, 0.1, 0.8, '#fff1c8');
    this.sign2(f, 'TERMINAL TERRESTRE COSTA', 16, 1.5, { bg: '#0f4c81', fg: '#ffffff', sub: 'MUNICIPIO DE GUAYAQUIL' }, 0, B.v1 + 0.3, y + 6.9);
    // andenes techados detrás, con los buses en sus puestos
    const a0 = B.v0 - 4, a1 = Math.max(-f.D / 2 + 8, B.v0 - 34), AW = W * 1.15, mid = (a0 + a1) / 2;
    f.box(b, 0, mid, y + 6.5, AW, 0.5, a0 - a1, '#dfe3e6');
    for (let u = -AW / 2 + 2; u <= AW / 2 - 2; u += 12) for (const vv of [a0 - 2, a1 + 2]) f.box(b, u, vv, y, 0.5, 6.5, 0.5, '#7b8792');
    f.box(b, 0, a0 - 2, y, AW, 0.3, 3, '#c9c4b8');
    const r = rng(31), n = Math.floor(AW / 7);
    for (let k = 0; k < n; k++) {
      if (r() < 0.25) continue;
      const u = -AW / 2 + 4 + k * 7, vv = a0 - 3.5 - 6.5;
      const [x, z] = f.F(u, vv), a = f.a + Math.PI / 2;
      parkSlot(x, z, a, { owner: b, type: 'bus' }); // un bus de verdad (parked.js), que se puede tomar y manejar
    }
    // taxis y carros al frente
    for (let k = -3; k <= 3; k++) {
      if (r() < 0.3) continue;
      const [x, z] = f.F(k * 9, B.v1 + 14);
      parkedCar(b, x, heightAt(x, z), z, f.a + Math.PI / 2, r() < 0.5 ? '#f2c230' : ['#e8e8e8', '#1f2a36', '#8a929a', '#3a5f8a'][k & 3]);
    }
    for (let k = -2; k <= 2; k++) { const [x, z] = f.F(k * 14, B.v1 + 8); bench(b, x, heightAt(x, z), z, f.a); }
    this.flushSigns(g);
    return this.pack(g, b, gl);
  }

  // ---------- las antenas de Cerro Azul ----------
  antennas(A) {
    const g = new THREE.Group(), b = new Builder(), gl = new Builder(), r = rng(5);
    const low = this.north.lowSpec, secs = low ? 4 : 6;
    for (let i = 0; i < A.length; i += 2) {
      const x = A[i], z = A[i + 1], y = heightAt(x, z), H = 26 + r() * 30, hb = 1.9 + H * 0.025, ht = 0.45;
      const rot = r() * TAU, c = Math.cos(rot), s = Math.sin(rot);
      const P = (u, v) => [x + u * c - v * s, z + u * s + v * c];
      for (let k = 0; k < secs; k++) {
        const t0 = k / secs, t1 = (k + 1) / secs, h0 = y + H * t0, h1 = y + H * t1;
        const w0 = hb + (ht - hb) * t0, w1 = hb + (ht - hb) * t1, wm = (w0 + w1) / 2;
        const col = k >= secs - 2 ? (k % 2 ? '#f2f2f2' : '#d63a2f') : '#9aa3ab';
        for (const [su, sv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const [lx, lz] = P(su * wm, sv * wm);
          b.addGeometry(PRIM.box, M(lx, (h0 + h1) / 2, lz, 0.22, h1 - h0 + 0.1, 0.22, -rot), col);
        }
        if (!low) for (const [su, sv, ax] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) {
          const [lx, lz] = P(su * w1, sv * w1);
          b.addGeometry(PRIM.box, M(lx, h1, lz, ax ? 0.12 : w1 * 2, 0.12, ax ? w1 * 2 : 0.12, -rot), col);
        }
      }
      // antenas de panel y una parábola a media altura
      for (let k = 0; k < 3; k++) {
        const t = (k / 3) * TAU + rot, [px, pz] = [x + Math.cos(t) * (ht + 0.4), z + Math.sin(t) * (ht + 0.4)];
        b.addGeometry(PRIM.box, M(px, y + H - 1.6, pz, 0.35, 2.2, 0.7, -t), '#e6e8ea');
      }
      if (r() < 0.6) {
        const t = r() * TAU, rr = hb * 0.5 + 0.6, hh = y + H * (0.45 + r() * 0.2);
        b.addGeometry(PRIM.cyl12, M(x + Math.cos(t) * rr, hh, z + Math.sin(t) * rr, 2.2, 0.35, 2.2, -t, 0, Math.PI / 2), '#f0f0ee');
      }
      gl.addGeometry(PRIM.sphere, M(x, y + H + 0.4, z, 0.7, 0.7, 0.7), '#ff3b2f');
      // caseta de equipos al pie
      const [ex, ez] = P(hb + 3, 0);
      obx(b, ex, heightAt(ex, ez), ez, 3.4, 2.6, 2.6, rot, '#d8d4c8');
    }
    return this.pack(g, b, gl);
  }
}
