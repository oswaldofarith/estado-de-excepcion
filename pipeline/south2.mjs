// Más al sur de Guayaquil: contornos de OpenStreetMap para los lugares hechos a mano en src/sur2.js
// (Mercado Municipal Caraguay, la Terminal de Integración 25 de Julio de la Metrovía, Riocentro Sur,
// el Complejo Judicial Sur, el Registro Civil del Sur y De Prati Sur, junto al Mall del Sur).
// Lo llama build-chunks.mjs y devuelve places.south2.
export function south2({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { hide: [], front: {}, notes: [] };
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const named = (re, extra = () => true) => { const w = all.find((w) => re.test(w.tags.name || '') && extra(w.tags)); return w ? wayRing(w) : null; };
  const R2 = (v) => Math.round(v * 100) / 100;

  // edificios del mapa (de OSM o de relleno) que caen dentro de un contorno: los reemplaza el modelo
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n });
  }
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  // la avenida más cercana: hacia ella mira la fachada (las anchas pesan más)
  const front = (key, r) => {
    const [cx, cz] = centroid(r);
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive) continue;
      if (Math.abs(s.a[0] - cx) > 400 || Math.abs(s.a[1] - cz) > 400) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      const score = d - Math.min(s.w, 20) * 1.5;
      if (!best || score < best.score) best = { score, fx: px - cx, fz: pz - cz };
    }
    if (best) { const l = Math.hypot(best.fx, best.fz) || 1; S.front[key] = [R2(best.fx / l), R2(best.fz / l)]; }
  };
  const put = (key, r, opts = {}) => {
    if (!r) { S.notes.push('sin contorno: ' + key); return null; }
    S[key] = flat(r);
    if (opts.front !== false) front(key, r);
    if (opts.hide !== false) hideIn(r);
    return r;
  };

  // Mercado Municipal Caraguay (el predio del mercado, junto al muelle)
  put('caraguay', byId(35577011) || named(/Mercado Municipal - Caraguay/i));
  // Terminal de Integración 25 de Julio de la Metrovía (la estación del sur)
  put('terminal25', byId(244947990) || named(/Terminal Metrov[ií]a - 25 De Julio/i, (t) => t.amenity === 'bus_station'));
  // Riocentro Sur (el predio comercial; el edificio y el parqueo se arman dentro)
  put('riocentro', byId(47129533) || named(/^Riocentro Sur$/i));
  // Complejo Judicial Sur (OSM lo escribe «Complejo Judical Guayaquil Sur»)
  put('judicial', byId(431242841) || named(/Complejo Judi[cs]?al Guayaquil Sur/i));
  // Registro Civil del Sur
  put('registro', byId(47129537) || named(/^Registro Civil del Sur$/i));
  // De Prati Sur, el almacén frente al Mall del Sur
  put('deprati', byId(432472052) || named(/^De Prati$/i, (t) => t.shop === 'department_store'));

  S.hide = [...new Set(S.hide.map((p) => p.join(',')))].map((s) => s.split(',').map(Number));
  return S;
}
