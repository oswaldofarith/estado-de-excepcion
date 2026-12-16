// Agua a partir de la línea de costa de OSM (natural=coastline).
// Al sur de la ciudad el estero y el Guayas no están como polígonos de agua sino como líneas de costa:
// líneas abiertas con la tierra a la izquierda y el agua a la derecha. Aquí se cortan contra un recuadro
// y se cierran por su borde para sacar polígonos de agua. Las islas que quedan enteras dentro del agua
// se unen al borde con un corte de ancho cero, así el polígono no tiene huecos (el juego no los usa).
//
// coastWater({ ways, nodes, proj, box }) → [{ p: [[x,z],...], b: [índices de lados sobre el recuadro] }]
// box = { south, west, north, east } en grados.

export function coastWater({ ways, P, proj, box }) {
  // coordenadas con y hacia arriba (y = -z) para que "izquierda" sea la de siempre
  const [bx0, bz1] = proj(box.south, box.west);
  const [bx1, bz0] = proj(box.north, box.east);
  const X0 = bx0, X1 = bx1, Y0 = -bz1, Y1 = -bz0;
  const L = 2 * (X1 - X0) + 2 * (Y1 - Y0);
  const inside = (x, y) => x > X0 && x < X1 && y > Y0 && y < Y1;
  // posición sobre el perímetro, en sentido antihorario desde la esquina de abajo a la izquierda
  const perim = (x, y) => {
    const e = 0.01;
    if (Math.abs(y - Y0) < e) return x - X0;
    if (Math.abs(x - X1) < e) return (X1 - X0) + (y - Y0);
    if (Math.abs(y - Y1) < e) return (X1 - X0) + (Y1 - Y0) + (X1 - x);
    return 2 * (X1 - X0) + (Y1 - Y0) + (Y1 - y);
  };
  const corners = [[X0, Y0, 0], [X1, Y0, X1 - X0], [X1, Y1, (X1 - X0) + (Y1 - Y0)], [X0, Y1, 2 * (X1 - X0) + (Y1 - Y0)]];

  // 1) las líneas de costa, unidas punta con punta (OSM las orienta todas igual)
  const segs = [];
  for (const w of ways.values()) if (w.tags && w.tags.natural === 'coastline' && w.nodes && w.nodes.length > 1) segs.push(w.nodes.slice());
  const byStart = new Map();
  for (const s of segs) byStart.set(s[0], s);
  const used = new Set();
  const chains = [];
  for (const s of segs) {
    if (used.has(s)) continue;
    // retroceder hasta el inicio de la cadena
    let first = s, guard = 0;
    const byEnd = (id) => segs.find((q) => !used.has(q) && q !== first && q[q.length - 1] === id);
    for (let prev = byEnd(first[0]); prev && prev !== s && guard++ < 500; prev = byEnd(first[0])) first = prev;
    let cur = first.slice();
    used.add(first);
    guard = 0;
    while (cur[0] !== cur[cur.length - 1] && guard++ < 500) {
      const nx = byStart.get(cur[cur.length - 1]);
      if (!nx || used.has(nx)) break;
      used.add(nx);
      cur = cur.concat(nx.slice(1));
    }
    chains.push(cur);
  }

  // 2) a coordenadas; donde falta un nodo (fuera de la descarga) la cadena se parte
  const lines = [];
  for (const c of chains) {
    const closed = c[0] === c[c.length - 1];
    let run = [];
    let broke = false;
    for (const id of c) {
      const p = P(id);
      if (!p) { if (run.length > 1) lines.push({ pts: run, closed: false }); run = []; broke = true; continue; }
      run.push([p[0], -p[1]]);
    }
    if (run.length > 1) lines.push({ pts: run, closed: closed && !broke });
  }

  // 3) recortar contra el recuadro: trozos que entran y salen por el borde, e islas enteras adentro
  const pieces = [];
  const islands = [];
  let dangling = 0;
  const cut = (a, b) => {
    // intersecciones de a→b con el borde, ordenadas por t
    const out = [];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const tryT = (t) => { if (t > 1e-9 && t < 1 - 1e-9) { const x = a[0] + dx * t, y = a[1] + dy * t; if (x >= X0 - 1e-6 && x <= X1 + 1e-6 && y >= Y0 - 1e-6 && y <= Y1 + 1e-6) out.push([t, Math.min(X1, Math.max(X0, x)), Math.min(Y1, Math.max(Y0, y))]); } };
    if (dx) { tryT((X0 - a[0]) / dx); tryT((X1 - a[0]) / dx); }
    if (dy) { tryT((Y0 - a[1]) / dy); tryT((Y1 - a[1]) / dy); }
    return out.sort((p, q) => p[0] - q[0]);
  };
  for (const ln of lines) {
    let pts = ln.pts;
    if (ln.closed && pts.every(([x, y]) => inside(x, y))) { islands.push(pts.slice(0, -1)); continue; }
    if (ln.closed) {
      // un anillo que cruza el borde: empezarlo en un vértice de afuera
      const k = pts.findIndex(([x, y]) => !inside(x, y));
      const r = pts.slice(0, -1);
      pts = [...r.slice(k), ...r.slice(0, k), r[k]];
    }
    let cur = inside(...pts[0]) ? [pts[0]] : null;
    if (cur) dangling++;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      let inA = inside(...a);
      for (const [, x, y] of cut(a, b)) {
        if (inA) { cur.push([x, y]); pieces.push(cur); cur = null; }
        else cur = [[x, y]];
        inA = !inA;
      }
      if (inside(...b)) cur.push(b);
    }
    if (cur && cur.length > 1) { pieces.push(cur); dangling++; }
  }
  if (dangling) console.warn('costa: trozos que no llegan al borde del recuadro:', dangling);

  // 4) cerrar: con el trozo al revés el agua queda a la izquierda; se sigue el borde en sentido
  //    antihorario hasta la próxima entrada
  const open = pieces.filter((p) => !inside(...p[0]) && !inside(...p[p.length - 1])).map((p) => {
    const r = p.slice().reverse();
    return { pts: r, ts: perim(...r[0]), te: perim(...r[r.length - 1]), done: false };
  });
  const rings = [];
  for (const start of open) {
    if (start.done) continue;
    const ring = [];
    let cur = start, guard = 0;
    while (guard++ < 1000) {
      cur.done = true;
      for (const q of cur.pts) ring.push(q);
      // la próxima entrada, avanzando desde la salida en sentido antihorario
      let best = null, bd = Infinity;
      for (const o of open) {
        if (o.done && o !== start) continue;
        let d = o.ts - cur.te;
        if (d <= 1e-6) d += L;
        if (d < bd) { bd = d; best = o; }
      }
      // las esquinas en el camino, en orden
      const cs = corners.map(([cx, cy, ct]) => { let d = ct - cur.te; if (d <= 1e-6) d += L; return [d, cx, cy]; }).filter((c) => c[0] < bd).sort((p, q) => p[0] - q[0]);
      for (const [, cx, cy] of cs) ring.push([cx, cy]);
      if (best === start) break;
      cur = best;
    }
    rings.push({ ring });
  }
  // sin trozos: o todo es agua o todo es tierra (aquí no pasa); se ignora
  // 5) las islas: dentro de qué anillo de agua están, y un corte hacia el vértice más cercano
  const pip = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  for (const isl of islands) {
    const host = rings.find((R) => pip(isl[0][0], isl[0][1], R.ring));
    if (!host) continue;
    let bi = 0, bj = 0, bd = Infinity;
    for (let i = 0; i < host.ring.length; i++) for (let j = 0; j < isl.length; j++) {
      const d = (host.ring[i][0] - isl[j][0]) ** 2 + (host.ring[i][1] - isl[j][1]) ** 2;
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    // la isla va al revés de su sentido (es un hueco del agua)
    const hole = [];
    for (let k = 0; k <= isl.length; k++) hole.push(isl[(bj - k + isl.length * 2) % isl.length]);
    const ins = [...hole, host.ring[bi]];
    host.ring.splice(bi + 1, 0, ...ins);
    // los índices de los lados del borde se corren
    host.cuts = (host.cuts || []).map((k) => (k > bi ? k + ins.length : k));
    host.cuts.push(bi, bi + ins.length - 1);
  }
  // de vuelta a x,z; marca de los lados sobre el borde (y los cortes): no llevan pared ni manglar
  return rings.map(({ ring, cuts }) => {
    const n = ring.length;
    const b = new Set();
    for (let i = 0; i < n; i++) {
      const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % n];
      const e = 0.05;
      const sameEdge = (Math.abs(x1 - x2) < e && (Math.abs(x1 - X0) < e || Math.abs(x1 - X1) < e)) || (Math.abs(y1 - y2) < e && (Math.abs(y1 - Y0) < e || Math.abs(y1 - Y1) < e));
      if (sameEdge) b.add(i);
    }
    for (const k of cuts || []) b.add(k);
    return { p: ring.map(([x, y]) => [x, -y]), b: [...b].sort((p, q) => p - q) };
  });
}
