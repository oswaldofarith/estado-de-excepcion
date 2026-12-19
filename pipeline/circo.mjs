// La explanada de la Av. Joaquín Orrantia y la Av. de las Américas (en OpenStreetMap, un terreno baldío de la Junta
// de Beneficencia), donde src/circo.js pone un circo con su carpa y una feria de juegos mecánicos. Devuelve
// places.circo: el contorno del terreno, la esquina de las dos avenidas (hacia donde mira la entrada) y los edificios
// de relleno que caen dentro, para quitarlos. Lo llama build-chunks.mjs.
export function circo({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, chunks, r1 }) {
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  let w = ways.get(1136913107);
  if (!closed(w)) w = [...ways.values()].find((q) => closed(q) && q.tags && q.tags.landuse === 'brownfield' && /Junta de Benefic/i.test(q.tags.name || ''));
  if (!w) return { notes: ['sin la explanada de Joaquín Orrantia y Las Américas'] };
  const ring = wayRing(w);
  const C = { lot: flat(ring.map(([x, z]) => [r1(x), r1(z)])), hide: [], notes: [] };
  // la esquina: el nudo que comparten la Joaquín Orrantia y la Av. de las Américas más cercano al terreno
  const named = (re) => [...ways.values()].filter((q) => q.tags && q.tags.highway && re.test(q.tags.name || ''));
  const jo = new Set(named(/Joaqu[ií]n Orrantia Gonz/i).flatMap((q) => q.nodes));
  const [cx, cz] = centroid(ring);
  let best = null, bd = Infinity;
  for (const q of named(/Avenida de las Am[eé]ricas/i)) for (const id of q.nodes) {
    if (!jo.has(id)) continue;
    const n = nodes.get(id); if (!n) continue;
    const p = proj(n.lat, n.lon), d = Math.hypot(p[0] - cx, p[1] - cz);
    if (d < bd) { bd = d; best = p; }
  }
  if (best) C.corner = [r1(best[0]), r1(best[1])]; else C.notes.push('sin la esquina');
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (pointInRing(x / n, z / n, ring)) C.hide.push([r1(x / n), r1(z / n)]);
  }
  return C;
}
