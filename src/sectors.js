// Sector por donde va el jugador (Centro, Urdesa Central, Sauces 9, Alborada 3era etapa…), desde
// data/sectors.json (contornos de OpenStreetMap, ver pipeline/build-sectors.mjs).
// Gana el contorno más pequeño que contiene al jugador. Dentro de un contorno grande que OSM reparte
// en etapas marcadas solo con un punto (Guayacanes), manda el punto más cercano.
// Es barato: una rejilla de 400 m guarda qué contornos tocan cada celda, y si el jugador
// se movió menos de 12 m se repite la respuesta anterior.

const CELL = 400;
const PT_R_IN = 650; // alcance de un punto que reparte un contorno
const PT_R_FREE = 1100; // alcance de un punto sin contorno (Samborondón)

function pip(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export class Sectors {
  constructor(data) {
    this.polys = data ? [...data.polys].sort((a, b) => a.a - b.a) : [];
    this.pts = data ? data.pts : [];
    this.grid = new Map();
    this.polys.forEach((q, i) => {
      const [x0, z0, x1, z1] = q.b;
      for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
        for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
          const k = cx * 100000 + cz;
          let l = this.grid.get(k);
          if (!l) this.grid.set(k, (l = []));
          l.push(i); // ya quedan de menor a mayor área
        }
    });
    this.lx = Infinity; this.lz = Infinity; this.last = null;
  }

  // nombres de todos los contornos que contienen el punto, del más pequeño al más grande (barrio, ciudadela, parroquia)
  contornos(x, z) {
    const l = this.grid.get(Math.floor(x / CELL) * 100000 + Math.floor(z / CELL)) || [];
    return l.map((i) => this.polys[i]).filter((q) => pip(q.p, x, z) && !(q.h && q.h.some((h) => pip(h, x, z)))).map((q) => q.n);
  }

  // nombre del sector, o null si no hay datos aquí
  at(x, z) {
    if (Math.abs(x - this.lx) < 12 && Math.abs(z - this.lz) < 12) return this.last;
    this.lx = x; this.lz = z;
    let hit = null;
    const l = this.grid.get(Math.floor(x / CELL) * 100000 + Math.floor(z / CELL));
    if (l) for (const i of l) {
      const q = this.polys[i], b = q.b;
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3] || !pip(q.p, x, z)) continue;
      if (q.h && q.h.some((h) => pip(h, x, z))) continue;
      hit = q; break;
    }
    // puntos: dentro del contorno que reparten, o sueltos donde no hay contorno
    let best = null, bd = Infinity;
    for (const p of this.pts) {
      if (hit ? p.in !== hit.n : p.in) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < (p.r || (p.in ? PT_R_IN : PT_R_FREE)) && d < bd) { bd = d; best = p; }
    }
    this.last = best ? best.n : hit ? hit.n : null;
    return this.last;
  }
}
