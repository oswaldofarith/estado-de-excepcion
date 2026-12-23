// Los arrozales del Nuevo Samborondón: casi todo el terreno sin urbanizar más allá de Ciudad Celeste, de La Gloria y
// Guachapelí al Country Club, a Santiago y a la orilla del Babahoyo, son piscinas de arroz separadas por bordos de
// tierra, con algunas inundadas como espejos de agua. Las parcelas son rectángulos en una retícula girada que cambia
// de rumbo cada 400 m, como en la foto satelital; se cortan en el borde de cada cuadro y no pisan las calles, las
// casas, los parques, el agua, el campo de golf ni Santiago (si una parcela toca algo, se parte en cuatro y se vuelve
// a probar). De cerca, el arroz es una textura de matas en hileras y, con calidad media o alta, una capa de puntas de
// hojas un palmo más arriba; de lejos, una malla gruesa de cuadros verdes bajo el suelo de los cuadros armados.
// Los cuadros del mapa donde no hay calles se arman igual en esta zona (World.extraTiles), solo con el suelo.
// Arte propio; el trazado de las parcelas es inventado (la foto solo da el aspecto).
import { edgesNear, distToEdge } from './graph.js';
import * as THREE from 'three';
import { Builder } from './geom.js';
import { pointInFlat } from './world.js';

const SB = 400; // la retícula de parcelas cambia de rumbo en cada bloque de 400 m (2×2 cuadros)
const REGION = { south: -2.1000, west: -79.8480, north: -2.0340, east: -79.7900 };
// Ciudad Celeste, El Batán y La Costa, al suroeste: urbanizado, sin arroz
const CELESTE = { south: -2.1000, west: -79.8480, north: -2.0615, east: -79.8296 };
const RICE = ['#6fb33c', '#5ea533', '#7cbf45', '#56972f', '#86c24c', '#4c8a2b'];
const YOUNG = ['#9fd45a', '#aedb66', '#93cc4f'];
const RIPE = ['#c2c35d', '#b5b552', '#cbc46a'];
const FALLOW = ['#a39a6c', '#8f8a5e', '#9c8d63'];
const WATER = ['#7e9aa3', '#6f8f99', '#88a4a6', '#74929a'];
const TEX_M = 3; // metros por repetición de la textura

function hash(a, b) { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }
function rng(a, b) { let k = Math.floor(hash(a, b) * 2147483646) + 1; return () => ((k = (k * 16807) % 2147483647) / 2147483647); }
const pick = (R, l) => l[Math.floor(R() * l.length) % l.length];

// la textura del arroz: hileras de matas claras sobre el barro mojado (gris, la tiñe el color de cada parcela)
function riceTextures() {
  const N = 256, rows = 8, rh = N / rows;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const base = mk(), g = base.getContext('2d');
  g.fillStyle = 'rgb(170,170,170)'; g.fillRect(0, 0, N, N);
  const R = rng(3, 7);
  const blades = (ctx, alpha, lo, hi, n, tipOnly) => {
    for (let r = 0; r < rows; r++) {
      const cy = r * rh + rh / 2;
      for (let k = 0; k < n; k++) {
        const x = R() * N, y = cy + (R() - 0.5) * rh * (tipOnly ? 0.55 : 0.8);
        const len = (tipOnly ? 5 : 8) + R() * (tipOnly ? 8 : 12), a = -Math.PI / 2 + (R() - 0.5) * 1.6;
        const v = Math.floor(lo + R() * (hi - lo));
        ctx.strokeStyle = `rgba(${v},${v},${v},${alpha})`;
        ctx.lineWidth = 1 + R() * 1.4;
        ctx.beginPath();
        for (const dx of [0, N, -N]) { ctx.moveTo(x + dx, y); ctx.lineTo(x + dx + Math.cos(a) * len, y + Math.sin(a) * len * 0.6); }
        ctx.stroke();
      }
    }
  };
  blades(g, 1, 200, 255, 560, false);
  blades(g, 1, 215, 255, 280, false);
  const tip = mk(), t = tip.getContext('2d');
  blades(t, 1, 200, 255, 300, true);
  const tex = (c) => {
    const x = new THREE.CanvasTexture(c);
    x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; x.colorSpace = THREE.SRGBColorSpace;
    return x;
  };
  return [tex(base), tex(tip)];
}

export class Arrozal {
  // S: places.nuevosamb; lug: lugares de places.sambonorte; zona: polígonos de más que no son arrozal (el Country Club)
  constructor(world, S, lug, zona = []) {
    this.w = world;
    // sin el mundo de verdad (la prueba de los lugares usa uno de mentira) no hay nada que pintar
    if (!world.manifest || !world.chunkHooks || !world.extraTiles) return;
    const o = world.manifest.origin, KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
    const P = (lat, lon) => [(lon - o.lon) * KX, (o.lat - lat) * KZ];
    const box = (b) => { const [x0, z0] = P(b.north, b.west), [x1, z1] = P(b.south, b.east); return { x0, z0, x1, z1 }; };
    this.R = box(REGION); this.CE = box(CELESTE);
    // lo que no es arrozal: el campo de golf y sus alrededores, Santiago, la isla Herminia, los parqueaderos y los
    // lugares de la vía al PAN
    this.polys = []; this.circles = []; this.boxes = [];
    const G = S.club;
    if (G && G.p) this.polys.push({ p: G.p, m: 14, ...bb(G.p, 14) });
    for (const p of zona) if (p && p.length >= 6) this.polys.push({ p, m: 8, ...bb(p, 8) });
    if (G && G.portada) this.circles.push([G.portada.x, G.portada.z, 45]);
    const SA = S.santiago;
    if (SA) {
      const pts = [];
      const add = (v) => { if (Array.isArray(v)) { if (v.length && typeof v[0] === 'number') pts.push(...v); else v.forEach(add); } else if (v && typeof v === 'object') { if (Number.isFinite(v.x)) pts.push(v.x, v.z); else Object.values(v).forEach(add); } };
      add(SA);
      if (pts.length) this.boxes.push(bb(pts, 45));
      if (SA.renacido) this.circles.push([SA.renacido.x, SA.renacido.z, SA.renacido.r + 14]);
      if (SA.redondel) this.circles.push([SA.redondel.x, SA.redondel.z, SA.redondel.r + 22]);
    }
    if (S.herminia) this.circles.push([S.herminia[0], S.herminia[1], 230]);
    for (const pk of S.parking || []) if (pk.s && pk.s.length) this.boxes.push(bb(pk.s.flat(), 12));
    for (const L of Object.values(lug || {})) if (L && L.c) this.circles.push([L.c[0], L.c[1], /Campamento/i.test(L.n || '') ? 170 : 90]);
    // el agua de la zona, para probar rápido por filas (el río Babahoyo es un polígono de miles de puntos)
    this.water = (world.waterBoxes || []).filter((b) => b.x1 > this.R.x0 - 50 && b.x0 < this.R.x1 + 50 && b.z1 > this.R.z0 - 50 && b.z0 < this.R.z1 + 50);
    this.tiles = new Map();
    this.sbCache = new Map();
    [this.tex, this.tipTex] = riceTextures();
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.tipMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tipTex, alphaTest: 0.45, side: THREE.DoubleSide });
    world.extraTiles.push((i, j) => this.tile(i, j));
    world.chunkHooks.push((d, group, b) => this.chunk(d, group, b));
    // la malla gruesa de lejos, en pedazos para no trabar el arranque
    setTimeout(() => this.buildFar(), 400);
  }

  inRegion(x, z) {
    const R = this.R, C = this.CE;
    return x >= R.x0 && x <= R.x1 && z >= R.z0 && z <= R.z1 && !(x >= C.x0 && x <= C.x1 && z >= C.z0 && z <= C.z1);
  }
  wet(x, z) {
    for (const w of this.water) if (x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && pointInFlat(x, z, w.p)) return true;
    return false;
  }
  // libre de lo que no es arrozal (sin mirar las calles ni las casas de los cuadros)
  open(x, z) {
    if (!this.inRegion(x, z)) return false;
    for (const [cx, cz, r] of this.circles) if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return false;
    for (const b of this.boxes) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return false;
    for (const q of this.polys) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && (pointInFlat(x, z, q.p) || edgeDist(x, z, q.p) < q.m)) return false;
    return true;
  }
  // un cuadro sin calles de la zona se arma igual (solo el suelo y el arroz)
  tile(i, j) {
    const k = i * 100003 + j;
    let v = this.tiles.get(k);
    if (v === undefined) {
      const C = this.w.C, B = this.w.bounds;
      v = false;
      if ((i + 1) * C > B.minX && i * C < B.maxX && (j + 1) * C > B.minZ && j * C < B.maxZ) {
        for (const [u, t] of [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) {
          const x = (i + u) * C, z = (j + t) * C;
          if (this.open(x, z) && !this.wet(x, z)) { v = true; break; }
        }
      }
      this.tiles.set(k, v);
    }
    return v;
  }

  // las parcelas de un bloque de 400 m: hileras de ancho al azar y piscinas de largo al azar, en una retícula girada
  plots(bi, bj) {
    const key = bi * 100003 + bj;
    let L = this.sbCache.get(key);
    if (L) return L;
    const R = rng(bi * 1.37 + 0.5, bj * 2.11 + 0.25);
    const th = (R() - 0.5) * 0.7 + (R() < 0.3 ? Math.PI / 2 : 0);
    const c = Math.cos(th), s = Math.sin(th);
    const cx = (bi + 0.5) * SB, cz = (bj + 0.5) * SB, H = SB * 0.75;
    const wetness = R() < 0.35 ? 0.12 + R() * 0.3 : R() * 0.06;
    L = [];
    for (let v = -H; v < H;) {
      const wd = 28 + R() * 30;
      for (let u = -H - R() * 60; u < H;) {
        const ln = 45 + R() * 70;
        const r = R();
        const kind = r < wetness ? 'w' : r < wetness + 0.05 ? 'f' : r < wetness + 0.17 ? 'r' : r < wetness + 0.35 ? 'y' : 'n';
        const col = new THREE.Color(pick(R, kind === 'w' ? WATER : kind === 'f' ? FALLOW : kind === 'r' ? RIPE : kind === 'y' ? YOUNG : RICE));
        col.offsetHSL((R() - 0.5) * 0.02, 0, (R() - 0.5) * 0.06);
        L.push({ u0: u, u1: u + ln, v0: v, v1: v + wd, kind, col });
        u += ln;
      }
      v += wd;
    }
    L = { th, c, s, cx, cz, list: L };
    this.sbCache.set(key, L);
    if (this.sbCache.size > 400) this.sbCache.delete(this.sbCache.keys().next().value);
    return L;
  }

  // el pedazo de la parcela (u0..u1, v0..v1 en la retícula del bloque, menos el bordo) dentro del cuadro
  piece(B, q, x0, z0, x1, z1, inset) {
    const toW = (u, v) => [B.cx + u * B.c - v * B.s, B.cz + u * B.s + v * B.c];
    let poly = [toW(q.u0 + inset, q.v0 + inset), toW(q.u1 - inset, q.v0 + inset), toW(q.u1 - inset, q.v1 - inset), toW(q.u0 + inset, q.v1 - inset)];
    for (const [ax, val, keepGreater] of [[0, x0, true], [0, x1, false], [1, z0, true], [1, z1, false]]) {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const ina = keepGreater ? a[ax] >= val : a[ax] <= val, inb = keepGreater ? b[ax] >= val : b[ax] <= val;
        if (ina) out.push(a);
        if (ina !== inb) { const t = (val - a[ax]) / (b[ax] - a[ax]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      poly = out;
      if (poly.length < 3) return null;
    }
    let ar = 0;
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; ar += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(ar) < 30 ? null : poly;
  }

  chunk(d, group, box) {
    if (!box.flat || box.hfn) return;
    const { x0, z0, x1, z1 } = box;
    if (x1 < this.R.x0 || x0 > this.R.x1 || z1 < this.R.z0 || z0 > this.R.z1) return;
    // lo del cuadro que no se pisa con arroz
    const bld = (d.buildings || []).map((b) => bb(b.p, 9));
    const segs = [];
    for (const r of d.roads || []) {
      if (r.u) continue;
      const p = r.p, half = (r.w || 4) / 2 + 2.5;
      for (let i = 0; i + 3 < p.length; i += 2) segs.push([p[i], p[i + 1], p[i + 2], p[i + 3], half]);
    }
    const areas = (d.areas || []).filter((a) => a.k !== 'pier').map((a) => ({ p: a.p, ...bb(a.p, 4) }));
    const watery = this.water.some((w) => w.x1 > x0 - 20 && w.x0 < x1 + 20 && w.z1 > z0 - 20 && w.z0 < z1 + 20);
    const ok = (x, z) => {
      if (!this.open(x, z)) return false;
      for (const b of bld) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return false;
      for (const [ax, az, bx, bz, h] of segs) {
        if (x < Math.min(ax, bx) - h || x > Math.max(ax, bx) + h || z < Math.min(az, bz) - h || z > Math.max(az, bz) + h) continue;
        if (segDist(x, z, ax, az, bx, bz) < h) return false;
      }
      for (const a of areas) if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return false;
      // las calles de los cuadros vecinos también (una vía ancha que pasa por el borde del cuadro)
      for (const e of edgesNear(x, z, 22)) if (distToEdge(e, x, z).d < (e.w || 6) / 2 + 2.5) return false;
      if (watery && (this.wet(x, z) || this.wet(x + 6, z) || this.wet(x - 6, z) || this.wet(x, z + 6) || this.wet(x, z - 6))) return false;
      return true;
    };
    const free = box.isFree || (() => true);
    const good = (poly) => {
      let px0 = Infinity, pz0 = Infinity, px1 = -Infinity, pz1 = -Infinity, sx = 0, sz = 0;
      for (const [x, z] of poly) { if (!ok(x, z) || !free(x, z)) return false; px0 = Math.min(px0, x); px1 = Math.max(px1, x); pz0 = Math.min(pz0, z); pz1 = Math.max(pz1, z); sx += x; sz += z; }
      if (!ok(sx / poly.length, sz / poly.length)) return false;
      const flatP = poly.flat();
      for (let x = px0 + 4; x < px1; x += 9) for (let z = pz0 + 4; z < pz1; z += 9) if (pointInFlat(x, z, flatP) && !ok(x, z)) return false;
      return true;
    };
    const base = new Builder(), tips = new Builder(), flat = box.flat;
    const q = this.w.facadeQ ?? 1;
    const emit = (B, poly, p) => {
      const y = 0.04, ut = (x, z) => (x * B.c + z * B.s) / TEX_M, vt = (x, z) => (-x * B.s + z * B.c) / TEX_M;
      if (p.kind === 'w') {
        const v = poly.map(([x, z]) => flat.vert(x, 0.05, z, 0, 1, 0, p.col));
        for (let i = 1; i + 1 < v.length; i++) flat.tri(v[0], v[i + 1], v[i]);
        return;
      }
      const v = poly.map(([x, z]) => base.vert(x, y, z, 0, 1, 0, p.col, ut(x, z), vt(x, z)));
      for (let i = 1; i + 1 < v.length; i++) base.tri(v[0], v[i + 1], v[i]);
      if (q >= 1 && p.kind !== 'f') {
        const h = p.kind === 'y' ? 0.18 : 0.38;
        const tc = p.col.clone().offsetHSL(0, 0, 0.05);
        const t = poly.map(([x, z]) => tips.vert(x, h, z, 0, 1, 0, tc, ut(x, z) + 0.37, vt(x, z) + 0.11));
        for (let i = 1; i + 1 < t.length; i++) tips.tri(t[0], t[i + 1], t[i]);
      }
    };
    // las parcelas de los bloques que tocan el cuadro
    for (let bi = Math.floor(x0 / SB); bi <= Math.floor((x1 - 0.01) / SB); bi++) for (let bj = Math.floor(z0 / SB); bj <= Math.floor((z1 - 0.01) / SB); bj++) {
      const B = this.plots(bi, bj);
      // cada bloque solo llena su propio cuadrado, para que las parcelas de dos bloques no se monten
      const cx0 = Math.max(x0, bi * SB), cx1 = Math.min(x1, (bi + 1) * SB), cz0 = Math.max(z0, bj * SB), cz1 = Math.min(z1, (bj + 1) * SB);
      if (cx0 >= cx1 || cz0 >= cz1) continue;
      for (const p of B.list) {
        const tryRect = (r, depth) => {
          const poly = this.piece(B, r, cx0, cz0, cx1, cz1, depth ? 0.8 : 1.1);
          if (!poly) return;
          if (good(poly)) { emit(B, poly, p); return; }
          if (depth >= 2 || (r.u1 - r.u0) < 14) return;
          const um = (r.u0 + r.u1) / 2, vm = (r.v0 + r.v1) / 2;
          for (const [a, b, c2, d2] of [[r.u0, um, r.v0, vm], [um, r.u1, r.v0, vm], [r.u0, um, vm, r.v1], [um, r.u1, vm, r.v1]]) tryRect({ u0: a, u1: b, v0: c2, v1: d2 }, depth + 1);
        };
        tryRect(p, 0);
      }
    }
    for (const [b, mat] of [[base, this.mat], [tips, this.tipMat]]) {
      if (b.empty) continue;
      const m = new THREE.Mesh(b.build(), mat);
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  }

  // de lejos: cuadros de 50 m con el color de la parcela del centro, 4 cm bajo el suelo de los cuadros armados
  buildFar() {
    const S = 50, R = this.R;
    const nx = Math.ceil((R.x1 - R.x0) / S), nz = Math.ceil((R.z1 - R.z0) / S);
    const b = new Builder();
    const dim = 0.66, c = new THREE.Color();
    let j = 0;
    const step = () => {
      const t0 = performance.now();
      for (; j < nz && performance.now() - t0 < 6; j++) {
        for (let i = 0; i < nx; i++) {
          const x0 = R.x0 + i * S, z0 = R.z0 + j * S, x1 = x0 + S, z1 = z0 + S, cx = x0 + S / 2, cz = z0 + S / 2;
          if (!this.open(cx, cz) || !this.open(x0, z0) || !this.open(x1, z1) || !this.open(x1, z0) || !this.open(x0, z1)) continue;
          if (this.wet(cx, cz) || this.wet(x0, z0) || this.wet(x1, z0) || this.wet(x0, z1) || this.wet(x1, z1)) continue;
          // la parcela que cae en el centro
          const B = this.plots(Math.floor(cx / SB), Math.floor(cz / SB));
          const du = cx - B.cx, dv = cz - B.cz, u = du * B.c + dv * B.s, v = -du * B.s + dv * B.c;
          const p = B.list.find((q) => u >= q.u0 && u < q.u1 && v >= q.v0 && v < q.v1);
          c.copy(p ? p.col : new THREE.Color(RICE[0]));
          if (!p || p.kind !== 'w') c.multiplyScalar(dim);
          const a = b.vert(x0, -0.04, z0, 0, 1, 0, c), e = b.vert(x1, -0.04, z0, 0, 1, 0, c), f = b.vert(x1, -0.04, z1, 0, 1, 0, c), g = b.vert(x0, -0.04, z1, 0, 1, 0, c);
          b.idx.push(a, g, f, a, f, e);
        }
      }
      if (j < nz) { setTimeout(step, 30); return; }
      if (b.empty) return;
      const m = new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 6 }));
      m.matrixAutoUpdate = false;
      m.receiveShadow = true;
      this.w.scene.add(m);
      this.far = m;
    };
    step();
  }
}

function bb(p, m = 0) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i + 1 < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  return { x0: x0 - m, z0: z0 - m, x1: x1 + m, z1: z1 + m };
}
function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
function edgeDist(x, z, p) {
  let d = Infinity;
  for (let i = 0, n = p.length / 2; i < n; i++) { const j = (i + 1) % n; d = Math.min(d, segDist(x, z, p[i * 2], p[i * 2 + 1], p[j * 2], p[j * 2 + 1])); }
  return d;
}
