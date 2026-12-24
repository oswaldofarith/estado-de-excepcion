// Las franjas verdes de afuera de las urbanizaciones cerradas de Samborondón (La Puntilla, Entre Ríos, la vía,
// la Isla Mocolí, la vía a Salitre y Ciudad Celeste): entre la vereda de la calle pública y el muro va césped con
// árboles en fila, como en la realidad; solo se corta en las salidas de carros y peatonales y en las garitas.
// Antes esa franja quedaba del color del suelo base y se veía gris.
//
// Los datos salen de pipeline/franjas.mjs (data/franjas.json): por chunk, las cintas de césped (pares de puntos
// muro / vereda) y los árboles. El césped entra en la misma malla del suelo del chunk (no suma llamadas de dibujo)
// y los árboles en las instancias de trees.js, con la especie de su avenida o de su sector.
import * as THREE from 'three';

const GRASS = [new THREE.Color('#7fb062'), new THREE.Color('#76a85a'), new THREE.Color('#86b56d')];
const Y = 0.038; // sobre el suelo y bajo la vereda (0,06), los caminos (0,08) y las calzadas (0,1)
const hash2 = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

export class Franjas {
  constructor() { this.chunks = {}; this.n = null; }

  async init(DATA) {
    try {
      const r = await fetch(DATA + 'franjas.json');
      if (!r.ok) return;
      const d = await r.json();
      this.chunks = d.chunks || {};
      this.n = d.n || null;
    } catch { /* sin el archivo, el juego sigue como antes */ }
  }

  // el césped de las franjas de un chunk, dentro de la malla del suelo. skip(x, z): el piso de un lugar hecho a mano
  ground(b, key, hfn, skip) {
    const c = this.chunks[key];
    if (!c || !c.g) return 0;
    let n = 0;
    let y = Y; // las cintas que se montan en una esquina van a alturas apenas distintas, para que no parpadeen
    const v = (x, z) => b.vert(x, (hfn ? hfn(x, z) : 0) + y, z, 0, 1, 0, GRASS[Math.floor(hash2(x * 0.37, z * 0.53) * 3)]);
    const quad = (ax, az, aox, aoz, bx, bz, box, boz) => {
      if (skip && skip((ax + aox + bx + box) / 4, (az + aoz + bz + boz) / 4)) return;
      const i0 = v(ax, az), i1 = v(bx, bz), i2 = v(box, boz), i3 = v(aox, aoz);
      // la cara hacia arriba, vaya el muro para donde vaya
      const up = (box - ax) * (aoz - bz) - (boz - az) * (aox - bx) < 0;
      if (up) b.idx.push(i0, i1, i2, i0, i2, i3); else b.idx.push(i0, i2, i1, i0, i3, i2);
      n++;
    };
    c.g.forEach((g, q) => {
      y = Y + (q % 4) * 0.004;
      for (let i = 0; i + 7 < g.length; i += 4) {
        const ax = g[i], az = g[i + 1], aox = g[i + 2], aoz = g[i + 3], bx = g[i + 4], bz = g[i + 5], box = g[i + 6], boz = g[i + 7];
        // en la ladera la cinta se parte cada 5 m para que siga el terreno
        const k = hfn ? Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 5)) : 1;
        for (let s = 0; s < k; s++) {
          const t0 = s / k, t1 = (s + 1) / k, L = (p, q, t) => p + (q - p) * t;
          quad(L(ax, bx, t0), L(az, bz, t0), L(aox, box, t0), L(aoz, boz, t0), L(ax, bx, t1), L(az, bz, t1), L(aox, box, t1), L(aoz, boz, t1));
        }
      }
    });
    return n;
  }

  // ¿la casa con centro en (x, z) es de relleno y tapa la franja de una avenida? (no se levanta)
  hides(key, x, z) {
    const c = this.chunks[key], h = c && c.x;
    if (h) for (let i = 0; i < h.length; i += 2) if (Math.abs(h[i] - x) < 0.6 && Math.abs(h[i + 1] - z) < 0.6) return true;
    return false;
  }

  // los árboles de las franjas de un chunk: [x, z, …]
  trees(key) {
    const c = this.chunks[key];
    return (c && c.t) || [];
  }
}
