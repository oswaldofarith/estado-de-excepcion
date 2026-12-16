// Edificios cívicos del centro (Palacio Municipal, antigua Gobernación, El Telégrafo),
// el Malecón del Salado y los puestos de La Bahía. Arte original, simplificado.
import * as THREE from 'three';
import { Builder, PRIM, M, orientedBox } from './geom.js';
import { heightAt } from './terrain.js';

const hash2 = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const glassMat = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.7, shininess: 90, specular: '#ffffff' });

// La Bahía: el mercado al aire libre entre el Malecón y la calle Chile, al sur de la 10 de Agosto.
// El mapa no la tiene como área; se arma con sus calles.
export const BAHIA = { x0: -60, x1: 320, z0: 540, z1: 980 };
export const inBahia = (x, z) => x > BAHIA.x0 && x < BAHIA.x1 && z > BAHIA.z0 && z < BAHIA.z1;

export const DOWNTOWN_INFO = [
  { key: 'municipio', name: 'Palacio Municipal', desc: 'Sede del Municipio de Guayaquil, con su pasaje central techado de vidrio.', r: 40, at: [296, 395] },
  { key: 'uartes', name: 'Universidad de las Artes', desc: 'La antigua Gobernación, frente al Malecón, hoy sede de la Universidad de las Artes.', r: 40, at: [313, 307] },
  { key: 'telegrafo', name: 'Edificio El Telégrafo', desc: 'El edificio del antiguo diario, con su torre del reloj; hoy es parte de la Universidad de las Artes.', r: 30, at: [-189, 358] },
  { key: 'bahia', name: 'La Bahía', desc: 'El mercado popular del centro: cuadras enteras de puestos con toldos de colores.', r: 190, at: [130, 760] },
  { key: 'salado', name: 'Malecón del Salado', desc: 'El paseo a orillas del Estero Salado, al final de la 9 de Octubre.', r: 230, at: [-1694, -483] },
  { key: 'ug', name: 'Universidad de Guayaquil', desc: 'La Ciudadela Universitaria Salvador Allende, junto al Estero Salado.', r: 220, at: [-1677, -1109] },
  { key: 'ulvr', name: 'Universidad Laica Vicente Rocafuerte', desc: 'La Universidad Laica, en la avenida de las Américas.', r: 70, at: [-809, -1760] },
  { key: 'aguirre', name: 'Colegio Aguirre Abad', desc: 'Colegio fiscal histórico, junto a la Universidad Laica.', r: 60, at: [-751, -1577] },
  { key: 'vrocafuerte', name: 'Colegio Vicente Rocafuerte', desc: 'El colegio fiscal más antiguo de la ciudad, en la avenida Vicente Rocafuerte.', r: 80, at: [-1735, -315] },
  { key: 'rita', name: 'Colegio Rita Lecumberri', desc: 'Colegio fiscal del centro, con nombre de la educadora guayaquileña.', r: 60, at: [-868, -205] },
  { key: 'ati', name: 'Colegio Ati II Pillahuazo', desc: 'Colegio fiscal del centro oeste.', r: 50, at: [-970, 140] },
  { key: 'cguayaquil', name: 'Colegio Guayaquil', desc: 'Colegio fiscal en Gómez Rendón y Machala.', r: 50, at: [-1193, 1243] },
  { key: 'simon', name: 'Colegio Técnico Simón Bolívar', desc: 'El técnico de la avenida de las Américas.', r: 60, at: [-1004, -2030] },
];

// el lado de la huella que mira hacia una dirección (para la fachada principal)
function frontAxis(ob, dx, dz) {
  const opts = [
    [ob.ux, ob.uz, ob.L, ob.Wd], [-ob.ux, -ob.uz, ob.L, ob.Wd],
    [-ob.uz, ob.ux, ob.Wd, ob.L], [ob.uz, -ob.ux, ob.Wd, ob.L],
  ];
  let best = opts[0], bd = -2;
  for (const o of opts) { const d = o[0] * dx + o[1] * dz; if (d > bd) { bd = d; best = o; } }
  // fx,fz: hacia afuera de la fachada; depth: medida en esa dirección; width: a lo largo de la fachada
  return { fx: best[0], fz: best[1], depth: best[2], width: best[3] };
}

// bloque neoclásico: zócalo, pilastras, cornisa y balaustrada
function neoBlock(b, cx, cz, ux, uz, L, W, H, wall, trim) {
  const ry = Math.atan2(-uz, ux);
  b.addGeometry(PRIM.box, M(cx, H / 2, cz, L, H, W, ry), wall);
  b.addGeometry(PRIM.box, M(cx, 0.9, cz, L + 0.4, 1.8, W + 0.4, ry), trim);
  b.addGeometry(PRIM.box, M(cx, H * 0.48, cz, L + 0.3, 0.45, W + 0.3, ry), trim);
  b.addGeometry(PRIM.box, M(cx, H + 0.3, cz, L + 0.7, 0.6, W + 0.7, ry), trim);
  b.addGeometry(PRIM.box, M(cx, H + 1.15, cz, L + 0.2, 1.1, W + 0.2, ry), trim);
  b.addGeometry(PRIM.box, M(cx, H + 1.0, cz, L - 1.2, 1.3, W - 1.2, ry), '#8f8a80');
  // pilastras en las cuatro caras
  for (const [side, len, off] of [[[0, 1], L, W / 2], [[0, -1], L, W / 2], [[1, 0], W, L / 2], [[-1, 0], W, L / 2]]) {
    const nx = ux * side[0] - uz * side[1], nz = uz * side[0] + ux * side[1];
    const tx = -nz, tz = nx;
    const n = Math.max(3, Math.round(len / 4.2));
    for (let i = 0; i <= n; i++) {
      const s = -len / 2 + (len / n) * i;
      b.addGeometry(PRIM.box, M(cx + nx * (off + 0.2) + tx * s, H / 2 + 0.9, cz + nz * (off + 0.2) + tz * s, 0.8, H - 1.8, 0.5, Math.atan2(-tz, tx)), trim);
    }
  }
}

export class Downtown {
  constructor(lm) {
    this.lm = lm;
    const w = lm.world;
    w.nameHooks.push({ re: /^Palacio Municipal de Guayaquil$/, fn: (b, g) => { g.add(this.palacio(b)); } });
    w.nameHooks.push({ re: /antigua Gobernaci[oó]n/, fn: (b, g) => { g.add(this.gobernacion(b)); } });
    w.nameHooks.push({ re: /^Edificio El Tel[eé]grafo$/, fn: (b, g) => { g.add(this.telegrafo(b)); } });
    w.areaHooks.push({ re: /^Malec[oó]n del Salado$/, fn: (a) => { if (!this.saladoBuilt) { this.saladoBuilt = true; lm.scene.add(this.salado(a)); } } });
    w.chunkHooks.push((d, group, box) => this.bahia(d, group, box));
  }

  // ---------- Palacio Municipal: gris claro, pasaje central con techo de vidrio y cúpulas en las esquinas ----------
  palacio(bd) {
    const ob = orientedBox(bd.p), g = new THREE.Group(), b = new Builder(), gl = new Builder();
    const L = ob.L - 0.6, W = ob.Wd - 0.6, H = 17;
    const wall = '#d9d4c8', trim = '#efebe2';
    // dos alas a los lados del pasaje central (a lo largo del eje largo)
    const pw = Math.min(8, W * 0.2);
    const wingW = (W - pw) / 2;
    for (const sd of [-1, 1]) {
      const off = sd * (pw / 2 + wingW / 2);
      neoBlock(b, -ob.uz * off, ob.ux * off, ob.ux, ob.uz, L, wingW, H, wall, trim);
    }
    // pasaje: bóveda de vidrio con arcos de hierro
    const ry = Math.atan2(-ob.uz, ob.ux);
    const vault = new THREE.CylinderGeometry(pw / 2, pw / 2, L, 12, 1, true, 0, Math.PI);
    gl.addGeometry(vault, M(0, H - 1, 0, 1, 1, 1, ry, 0, Math.PI / 2), '#bfe0ee');
    vault.dispose();
    for (let s = -L / 2; s <= L / 2 + 0.01; s += L / Math.max(6, Math.round(L / 5))) {
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI, v = Math.cos(a) * pw / 2;
        b.addGeometry(PRIM.box, M(ob.ux * s - ob.uz * v, H - 1 + Math.sin(a) * pw / 2, ob.uz * s + ob.ux * v, 0.25, 0.25, pw * 0.28, ry), '#4b5560');
      }
    }
    // pórticos de entrada del pasaje en los dos extremos
    for (const e of [-1, 1]) {
      const x = ob.ux * e * (L / 2 + 0.4), z = ob.uz * e * (L / 2 + 0.4);
      b.addGeometry(PRIM.box, M(x, H / 2 + 1, z, 1.2, H + 2, pw + 3, ry), trim);
      b.addGeometry(PRIM.box, M(x + ob.ux * e * 0.1, H * 0.35, z + ob.uz * e * 0.1, 1.3, H * 0.7, pw - 1, ry), '#4a3d30');
    }
    // cúpulas en las cuatro esquinas
    for (const a of [-1, 1]) for (const c of [-1, 1]) {
      const s = a * (L / 2 - 3), v = c * (W / 2 - 3);
      const x = ob.ux * s - ob.uz * v, z = ob.uz * s + ob.ux * v;
      b.addGeometry(PRIM.box, M(x, H + 2.2, z, 5.4, 2.4, 5.4, ry), trim);
      b.addGeometry(PRIM.hemi, M(x, H + 3.4, z, 5, 4.4, 5), '#6f8a96');
      b.addGeometry(PRIM.cyl6, M(x, H + 6.2, z, 0.3, 1.4, 0.3), '#c9b37a');
    }
    // asta con la bandera de la ciudad (celeste y blanco) sobre la entrada del Malecón
    const f = frontAxis(ob, 1, 0);
    const fx = f.fx * (f.depth / 2 - 2), fz = f.fz * (f.depth / 2 - 2);
    b.addGeometry(PRIM.cyl6, M(fx, H + 4, fz, 0.2, 8, 0.2), '#d0d0d0');
    for (let k = 0; k < 5; k++) b.addGeometry(PRIM.box, M(fx - f.fz * 1.6, H + 7.4 - k * 0.42, fz + f.fx * 1.6, 0.06, 0.42, 3, Math.atan2(-f.fz, f.fx)), k % 2 ? '#ffffff' : '#5fb3e6');
    g.add(this.lm.mesh(b));
    g.add(this.lm.mesh(gl, glassMat));
    g.position.set(ob.cx, heightAt(ob.cx, ob.cz), ob.cz);
    return g;
  }

  // ---------- antigua Gobernación (Universidad de las Artes): blanca, frontón central hacia el Malecón ----------
  gobernacion(bd) {
    const ob = orientedBox(bd.p), g = new THREE.Group(), b = new Builder();
    const H = 15, wall = '#f1ede4', trim = '#d8cfbd';
    neoBlock(b, 0, 0, ob.ux, ob.uz, ob.L - 0.6, ob.Wd - 0.6, H, wall, trim);
    const f = frontAxis(ob, 1, 0);
    const ry = Math.atan2(-f.fz, f.fx); // eje x local = hacia afuera de la fachada
    const px = f.fx * (f.depth / 2 + 1.2), pz = f.fz * (f.depth / 2 + 1.2);
    const pw = Math.min(f.width * 0.45, 20);
    // pórtico con columnas y frontón triangular
    for (let i = 0; i < 6; i++) {
      const s = -pw / 2 + (pw / 5) * i;
      b.addGeometry(PRIM.cyl12, M(px - f.fz * s, H / 2 + 0.9, pz + f.fx * s, 1.1, H - 1.8, 1.1), '#f6f3ec');
    }
    b.addGeometry(PRIM.box, M(px, H + 0.3, pz, 2.6, 0.8, pw + 2, ry), trim);
    const ped = new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1, false, Math.PI / 2);
    b.addGeometry(ped, M(px, H + 1.9, pz, 3.2, 2.4, (pw + 2) / 0.866, ry, 0, Math.PI / 2), wall);
    ped.dispose();
    // reloj en el frontón y escudo
    b.addGeometry(PRIM.cyl16, M(px + f.fx * 1.25, H + 2.1, pz + f.fz * 1.25, 1.6, 0.2, 1.6, ry, 0, Math.PI / 2), '#2d3a48');
    g.add(this.lm.mesh(b));
    g.position.set(ob.cx, heightAt(ob.cx, ob.cz), ob.cz);
    return g;
  }

  // ---------- El Telégrafo: edificio de esquina con torre del reloj y cúpula ----------
  telegrafo(bd) {
    const ob = orientedBox(bd.p), g = new THREE.Group(), b = new Builder();
    const H = 20, wall = '#ece2c9', trim = '#d3c39c';
    neoBlock(b, 0, 0, ob.ux, ob.uz, ob.L - 0.4, ob.Wd - 0.4, H, wall, trim);
    // la esquina de Boyacá y 10 de Agosto
    const corner = [-163, 347];
    let best = null, bdist = Infinity;
    for (const a of [-1, 1]) for (const c of [-1, 1]) {
      const s = a * (ob.L / 2 - 3.2), v = c * (ob.Wd / 2 - 3.2);
      const x = ob.cx + ob.ux * s - ob.uz * v, z = ob.cz + ob.uz * s + ob.ux * v;
      const d = Math.hypot(x - corner[0], z - corner[1]);
      if (d < bdist) { bdist = d; best = [x - ob.cx, z - ob.cz]; }
    }
    const [tx, tz] = best, ry = Math.atan2(-ob.uz, ob.ux);
    b.addGeometry(PRIM.box, M(tx, H + 4, tz, 6.4, 8, 6.4, ry), wall);
    b.addGeometry(PRIM.box, M(tx, H + 8.3, tz, 7, 0.6, 7, ry), trim);
    // relojes en las cuatro caras
    for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ob.ux * a - ob.uz * c, nz = ob.uz * a + ob.ux * c;
      b.addGeometry(PRIM.cyl16, M(tx + nx * 3.25, H + 5.4, tz + nz * 3.25, 2.6, 0.15, 2.6, Math.atan2(-nz, nx), 0, Math.PI / 2), '#f7f3e6');
      b.addGeometry(PRIM.box, M(tx + nx * 3.34, H + 5.8, tz + nz * 3.34, 0.12, 1.0, 0.12, Math.atan2(-nz, nx)), '#222222');
    }
    b.addGeometry(PRIM.cyl12, M(tx, H + 9.4, tz, 5.4, 1.6, 5.4), trim);
    b.addGeometry(PRIM.hemi, M(tx, H + 10.2, tz, 5.6, 5.4, 5.6), '#5d7f8e');
    b.addGeometry(PRIM.cyl6, M(tx, H + 13.6, tz, 0.5, 1.8, 0.5), '#c9b37a');
    b.addGeometry(PRIM.sphere, M(tx, H + 14.6, tz, 0.8, 0.8, 0.8), '#c9b37a');
    g.add(this.lm.mesh(b));
    g.position.set(ob.cx, heightAt(ob.cx, ob.cz), ob.cz);
    return g;
  }

  // ---------- Malecón del Salado: paseo a la orilla, baranda, faroles y velas blancas ----------
  salado(a) {
    const w = this.lm.world, b = new Builder(), sails = new Builder(), bulbs = new Builder();
    const p = a.p, n = p.length / 2;
    const lamps = [];
    let acc = 0, sailAcc = 60;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x1 = p[i * 2], z1 = p[i * 2 + 1], x2 = p[j * 2], z2 = p[j * 2 + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 2) continue;
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len, ry = Math.atan2(-uz, ux);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      // ¿qué lado es agua?
      let nx = -uz, nz = ux;
      const wetA = w.inWater(mx + nx * 6, mz + nz * 6), wetB = w.inWater(mx - nx * 6, mz - nz * 6);
      if (!wetA && !wetB) continue;
      if (!wetA) { nx = -nx; nz = -nz; }
      // vereda de madera de 5 m del lado de tierra y baranda sobre el agua
      b.addGeometry(PRIM.box, M(mx - nx * 2.5, 0.12, mz - nz * 2.5, len + 0.4, 0.2, 5, ry), '#b48a5e');
      b.addGeometry(PRIM.box, M(mx + nx * 0.1, 0.65, mz + nz * 0.1, len + 0.2, 0.12, 0.12, ry), '#f2f0ea');
      b.addGeometry(PRIM.box, M(mx + nx * 0.1, 0.35, mz + nz * 0.1, len + 0.2, 0.7, 0.06, ry), '#d7d3c8');
      for (let s = acc; s < len; s += 22) {
        const x = x1 + ux * s - nx * 4.6, z = z1 + uz * s - nz * 4.6;
        b.addGeometry(PRIM.cyl6, M(x, 2.3, z, 0.18, 4.6, 0.18), '#2e3338');
        bulbs.addGeometry(PRIM.sphere, M(x, 4.7, z, 0.55, 0.55, 0.55), '#fff1c8');
        lamps.push([x, z, 9]);
      }
      acc = (acc + 22 - (len % 22)) % 22;
      // toldos tensados en forma de vela, cada ~120 m
      for (let s = sailAcc; s < len; s += 120) {
        const x = x1 + ux * s - nx * 9, z = z1 + uz * s - nz * 9;
        for (const k of [0, 1]) {
          const geo = new THREE.BufferGeometry();
          const o = k ? 2.6 : -2.6;
          const v = [x + ux * o - nx * 3, 3.2, z + uz * o - nz * 3, x + ux * o + nx * 3, 3.8, z + uz * o + nz * 3, x + ux * (o + (k ? 3 : -3)), 6.4, z + uz * (o + (k ? 3 : -3))];
          geo.setAttribute('position', new THREE.Float32BufferAttribute(v.concat([v[0], v[1], v[2], v[6], v[7], v[8], v[3], v[4], v[5]]), 3));
          geo.computeVertexNormals();
          sails.addGeometry(geo, M(0, 0, 0), '#fbfaf6');
          geo.dispose();
          sails.addGeometry(PRIM.cyl6, M(x + ux * (o + (k ? 3 : -3)), 3.2, z + uz * (o + (k ? 3 : -3)), 0.16, 6.4, 0.16), '#c8c8c8');
        }
      }
      sailAcc = Math.max(0, sailAcc - len);
      if (sailAcc === 0) sailAcc = 120;
    }
    const g = new THREE.Group();
    if (!b.empty) g.add(this.lm.mesh(b));
    if (!sails.empty) g.add(this.lm.mesh(sails));
    if (!bulbs.empty) g.add(this.lm.glow(bulbs));
    const pl = this.lm.pools(lamps);
    if (pl) g.add(pl);
    return g;
  }

  // ---------- La Bahía: puestos con toldos de colores a los dos lados de las calles ----------
  bahia(d, group, box) {
    if (box.x1 < BAHIA.x0 || box.x0 > BAHIA.x1 || box.z1 < BAHIA.z0 || box.z0 > BAHIA.z1) return;
    const b = new Builder();
    const TOLDO = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#e9c46a', '#8ecae6', '#d62828', '#ff70a6', '#06d6a0'];
    const GOODS = ['#f1faee', '#264653', '#ffb703', '#8338ec', '#fb8500', '#3a86ff', '#e5e5e5'];
    for (const r of d.roads) {
      if (!['residential', 'tertiary', 'secondary', 'unclassified', 'pedestrian', 'living_street'].includes(r.t) || r.u || r.e) continue;
      for (let i = 0; i < r.p.length - 2; i += 2) {
        const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 6) continue;
        const ux = (bx - ax) / len, uz = (bz - az) / len, ry = Math.atan2(-uz, ux);
        for (const sd of [-1, 1]) {
          const off = r.t === 'pedestrian' ? r.w / 2 - 1 : r.w / 2 + 1.1;
          for (let s = 4; s < len - 4; s += 3.4) {
            const x = ax + ux * s - uz * sd * off, z = az + uz * s + ux * sd * off;
            if (x < box.x0 || x >= box.x1 || z < box.z0 || z >= box.z1 || !inBahia(x, z)) continue;
            const h = hash2(x, z);
            if (h < 0.22) continue;
            // mesa, mercadería y toldo inclinado hacia la calle
            b.addGeometry(PRIM.box, M(x, 0.45, z, 2.6, 0.9, 1.3, ry), '#8a6a48');
            for (let k = 0; k < 3; k++) {
              b.addGeometry(PRIM.box, M(x + ux * (k - 1) * 0.8, 1.05, z + uz * (k - 1) * 0.8, 0.6, 0.35 + hash2(z + k, x) * 0.3, 0.8, ry), GOODS[Math.floor(hash2(x + k, z) * GOODS.length)]);
            }
            for (const c of [-1, 1]) b.addGeometry(PRIM.cyl6, M(x + ux * c * 1.4, 1.2, z + uz * c * 1.4, 0.08, 2.4, 0.08), '#555555');
            b.addGeometry(PRIM.box, M(x - uz * sd * 0.3, 2.45, z + ux * sd * 0.3, 3.1, 0.08, 2.2, ry, sd * 0.22), TOLDO[Math.floor(h * 97) % TOLDO.length]);
          }
        }
      }
    }
    if (b.empty) return;
    const m = new THREE.Mesh(b.build(), mat);
    m.matrixAutoUpdate = false;
    m.castShadow = true;
    group.add(m);
  }
}
