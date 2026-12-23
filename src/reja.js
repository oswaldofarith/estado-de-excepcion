// La línea de una reja con entradas, sin dibujo: la corta en tramos (lo que queda fuera de las entradas), dice si un
// paso la atraviesa (para que los peatones no la crucen) y suma ese corte a world.walkCut. La usan la reja del
// Malecón 2000 (malecon2000.js, que también la dibuja: rejaTramo) y la del Parque Centenario (centenarioreja.js).
// Una línea es [[x, z, s], …] con s = metros a lo largo; una entrada es { s, w } (centro y ancho, en metros).

// tramos: [ax, az, bx, bz, s0, s1, ox, oz] — pedazos con reja; (ox, oz) apunta hacia afuera (a la calle), que es la
// izquierda del sentido de la línea
export function tramos(line, gates) {
  const out = [];
  const inGate = (s) => gates.find((g) => Math.abs(s - g.s) < g.w / 2);
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az, sa] = line[i], [bx, bz, sb] = line[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    const dx = (bx - ax) / L, dz = (bz - az) / L;
    // cortes del tramo en los bordes de las entradas
    const cuts = [sa, sb];
    for (const g of gates) for (const e of [g.s - g.w / 2, g.s + g.w / 2]) if (e > sa && e < sb) cuts.push(e);
    cuts.sort((a, b) => a - b);
    for (let k = 0; k < cuts.length - 1; k++) {
      const s0 = cuts[k], s1 = cuts[k + 1];
      if (s1 - s0 < 0.2 || inGate((s0 + s1) / 2)) continue;
      const t0 = ((s0 - sa) / (sb - sa)) * L, t1 = ((s1 - sa) / (sb - sa)) * L;
      out.push([ax + dx * t0, az + dz * t0, ax + dx * t1, az + dz * t1, s0, s1, dz, -dx]);
    }
  }
  return out;
}

// un punto de la línea por su s: [x, z, dx, dz] (dx, dz: el sentido del tramo, sin normalizar)
export function puntoEn(line, s) {
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az, sa] = line[i], [bx, bz, sb] = line[i + 1];
    if (s <= sb || i === line.length - 2) { const t = Math.max(0, Math.min(1, (s - sa) / (sb - sa))); return [ax + (bx - ax) * t, az + (bz - az) * t, bx - ax, bz - az]; }
  }
  return null;
}

function cross(ax, az, bx, bz, cx, cz, dx, dz) {
  const r = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (!r) return false;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / r, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / r;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
// ¿el paso (x0, z0)–(x1, z1) atraviesa alguno de los tramos?
export function cortaPaso(pieces) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of pieces) { x0 = Math.min(x0, p[0], p[2]); x1 = Math.max(x1, p[0], p[2]); z0 = Math.min(z0, p[1], p[3]); z1 = Math.max(z1, p[1], p[3]); }
  return (ax, az, bx, bz) => {
    if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(az, bz) < z0 || Math.min(az, bz) > z1) return false;
    for (const p of pieces) {
      if (Math.max(ax, bx) < Math.min(p[0], p[2]) || Math.min(ax, bx) > Math.max(p[0], p[2])) continue;
      if (Math.max(az, bz) < Math.min(p[1], p[3]) || Math.min(az, bz) > Math.max(p[1], p[3])) continue;
      if (cross(ax, az, bx, bz, p[0], p[1], p[2], p[3])) return true;
    }
    return false;
  };
}

// suma un corte a world.walkCut sin quitar los que ya había (cada reja pone el suyo)
export function sumaCorte(world, fn) {
  const prev = world.walkCut;
  world.walkCut = prev ? (ax, az, bx, bz) => prev(ax, az, bx, bz) || fn(ax, az, bx, bz) : fn;
}
