// Pasos cebra de los cruces con semáforo, sin encimarse (los pinta streets.js).
// Cada brazo de un cruce con semáforo lleva su cebra a 2,6 m del borde de la calle que cruza. Así salían cebras unas
// sobre otras en dos casos:
//  - en el mismo cruce, cuando dos brazos salen casi paralelos (una avenida que se abre en dos calzadas, un ramal que
//    sale en ángulo cerrado): las dos cebras caen en el mismo sitio. Se queda la de la calle más ancha.
//  - entre dos cruces muy cercanos (las dos calzadas de una avenida con parterre, dos bocacalles seguidas): la cebra
//    de cada cruce cae en el tramito que los une y se pisan. Ese tramito se queda sin cebra: las de los otros lados
//    de los dos cruces siguen ahí.
// Sin dependencias, para que el conteo de fuera del juego use esta misma regla.

export const ZEBRA_LARGO = 3; // metros a lo largo de la calle
export const ZEBRA_DIST = 2.6; // del borde de la calle cruzada al centro de la cebra

// las cebras que tocarían: una por cada brazo de cada cruce con semáforo (misma cuenta que streets.js)
export function zebraCandidates(crossings, roads, isDrive) {
  const out = [];
  let ei = 0;
  for (const e of crossings.values()) {
    if (!e.sig) continue;
    ei++;
    for (const a of e.arms) {
      const r = roads[a.ri];
      if (!isDrive(r.t) || r.t === 'service') continue;
      for (const dir of [-1, 1]) {
        const j = a.i + dir;
        if (j < 0 || j >= a.n) continue;
        const px = r.p[j * 2] - e.x, pz = r.p[j * 2 + 1] - e.z, len = Math.hypot(px, pz);
        if (len < 4) continue;
        const dx = px / len, dz = pz / len, zc = e.wOther(a.ri) / 2 + ZEBRA_DIST;
        if (zc + ZEBRA_LARGO >= len) continue;
        out.push({ key: zebraKey(e, a, dir), e: ei, x: e.x + dx * zc, z: e.z + dz * zc, dx, dz, h: r.w / 2 - 0.35, w: r.w });
      }
    }
  }
  return out;
}
export const zebraKey = (e, a, dir) => e.x + ',' + e.z + '|' + a.ri + '|' + a.i + '|' + dir;

// ¿se pisan dos cebras? Rectángulos girados, por ejes separadores; un roce de menos de 25 cm no cuenta
export function zebrasOverlap(a, b, tol = 0.25) {
  const L = ZEBRA_LARGO / 2;
  const ejes = [[a.dx, a.dz], [-a.dz, a.dx], [b.dx, b.dz], [-b.dz, b.dx]];
  const ox = b.x - a.x, oz = b.z - a.z;
  for (const [ux, uz] of ejes) {
    const ra = Math.abs(a.dx * ux + a.dz * uz) * L + Math.abs(-a.dz * ux + a.dx * uz) * a.h;
    const rb = Math.abs(b.dx * ux + b.dz * uz) * L + Math.abs(-b.dz * ux + b.dx * uz) * b.h;
    if (Math.abs(ox * ux + oz * uz) > ra + rb - tol) return false;
  }
  return true;
}

// claves de las cebras que no se pintan
export function zebraSkips(crossings, roads, isDrive) {
  const c = zebraCandidates(crossings, roads, isDrive), skip = new Set();
  if (c.length < 2) return skip;
  // 1. entre dos cruces: fuera las dos
  for (let i = 0; i < c.length; i++) for (let j = 0; j < i; j++) {
    if (c[i].e === c[j].e || Math.abs(c[i].x - c[j].x) > 40 || Math.abs(c[i].z - c[j].z) > 40) continue;
    if (zebrasOverlap(c[i], c[j])) { skip.add(c[i].key); skip.add(c[j].key); }
  }
  // 2. en el mismo cruce: de la calle más ancha a la más angosta, se queda la que no pisa a otra que ya se quedó
  const orden = c.map((q, i) => i).filter((i) => !skip.has(c[i].key)).sort((p, q) => c[q].w - c[p].w || p - q), queda = [];
  for (const i of orden) {
    if (queda.some((j) => c[j].e === c[i].e && zebrasOverlap(c[i], c[j]))) skip.add(c[i].key); else queda.push(i);
  }
  return skip;
}
