// La Garzota, la avenida de las Américas, Kennedy y Urdesa: contornos de OpenStreetMap para los
// lugares hechos a mano en src/kennedy.js (templo budista, edificios de la Eléctrica, Roldós,
// las manos, El Terminal, Sky Building, Centro de Convenciones, Cuartel Modelo, hospitales,
// Parque Japonés, Hilton Colón, WTC, Gobierno Zonal, Guayarte, Plaza Triángulo, La Redonda
// y el portón de Las Lomas). Lo llama build-chunks.mjs y devuelve places.north3.
export function north3({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const N = { hide: [] };
  const closed = (w) => w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const ring = (test) => { const w = all.find((w) => test(w.tags, w)); return w ? wayRing(w) : null; };
  const named = (re, extra = () => true) => ring((t) => re.test(t.name || '') && extra(t));
  const node = (re) => [...nodes.values()].find((n) => n.tags && re.test(n.tags.name || ''));
  const toFlat = (r) => (r ? flat(r) : null);
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length]; a += x1 * z2 - x2 * z1; } return Math.abs(a / 2); };

  // edificios del mapa (de OSM o de relleno) que caen dentro de un contorno: los reemplaza el modelo
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n, b });
  }
  const hideIn = (r, keep = []) => {
    if (!r) return;
    for (const o of blds) if (pointInRing(o.x, o.z, r) && !keep.some((k) => Math.hypot(k[0] - o.x, k[1] - o.z) < 1)) N.hide.push([r1(o.x), r1(o.z)]);
  };
  const hideAt = (x, z) => { for (const o of blds) if (Math.hypot(o.x - x, o.z - z) < 1.5) N.hide.push([r1(o.x), r1(o.z)]); };
  // distancia de un punto al borde de la calzada más cercana
  const roadGap = (x, z) => {
    let best = Infinity;
    for (const s of roadSegs) {
      if (s.type === 'footway' || s.type === 'path' || s.type === 'cycleway') continue;
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
      best = Math.min(best, Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) - s.w / 2);
    }
    return best;
  };
  // el punto libre más cercano (sin calzada a menos de need metros)
  const clearSpot = (x, z, need, maxShift) => {
    if (roadGap(x, z) >= need) return [x, z];
    for (let r = 2; r <= maxShift; r += 2) for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (roadGap(px, pz) >= need) return [px, pz];
    }
    return [x, z];
  };

  // ---------- La Garzota ----------
  const templo = named(/Templo Budista/i);
  if (templo) { N.templo = toFlat(templo); hideIn(templo); }
  const plata = named(/^Edificio La Plata$/i), elec = named(/Empresa El[eé]ctrica de Guayaquil/i);
  if (plata) { N.plata = toFlat(plata); hideIn(plata); }
  if (elec) { N.electrica = toFlat(elec); hideIn(elec); }
  {
    const pts = [...ways.values()].filter((w) => w.tags && w.tags.highway && /^Redondel Jaime Rold[oó]s/i.test(w.tags.name || '')).flatMap((w) => w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => proj(n.lat, n.lon)));
    if (pts.length) {
      const [cx, cz] = centroid(pts);
      const r = pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cz), 0) / pts.length;
      N.roldos = { x: r1(cx), z: r1(cz), r: r1(r) };
    }
  }

  // ---------- avenida de las Américas ----------
  const manos = node(/Fraternidad Guayaquile/i);
  if (manos) {
    const [x, z] = proj(manos.lat, manos.lon);
    const [sx, sz] = clearSpot(x, z, 6.5, 30);
    // el monumento mira a la avenida
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.w < 10) continue;
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((sx - s.a[0]) * dx + (sz - s.a[1]) * dz) / L2));
      const px = s.a[0] + dx * t, pz = s.a[1] + dz * t, d = Math.hypot(sx - px, sz - pz);
      if (!best || d < best.d) best = { d, fx: px - sx, fz: pz - sz };
    }
    const fl = best ? Math.hypot(best.fx, best.fz) || 1 : 1;
    N.manos = { x: r1(sx), z: r1(sz), f: best ? [Math.round(best.fx / fl * 100) / 100, Math.round(best.fz / fl * 100) / 100] : [1, 0] };
  }
  const term = named(/^Centro de Negocios El Terminal$/i, (t) => !t.building);
  if (term) {
    N.terminal = toFlat(term);
    const inner = all.filter((w) => w.tags.building && pointInRing(...centroid(wayRing(w)), term)).map((w) => wayRing(w)).filter((r) => r.length > 2);
    N.terminalBlds = inner.map(flat);
    hideIn(term);
  }
  const sky = named(/^Sky Building$/i);
  if (sky) { N.sky = toFlat(sky); hideIn(sky); }
  const conv = named(/^Centro de Convenciones de Guayaquil/i);
  if (conv) { N.convenciones = toFlat(conv); hideIn(conv); }
  const cuartel = named(/^Cuartel Modelo/i);
  if (cuartel) {
    N.cuartel = toFlat(cuartel);
    // el contorno del cuartel viene como "edificio": se esconde ese bloque y quedan los de adentro
    const [cx, cz] = centroid(cuartel);
    hideAt(cx, cz);
    const keep = all.filter((w) => w.tags.building && !/^Cuartel Modelo/i.test(w.tags.name || '')).map((w) => wayRing(w)).filter((r) => r.length > 2 && pointInRing(...centroid(r), cuartel));
    N.cuartelBlds = keep.map(flat);
    // calles que entran al cuartel: ahí el muro tiene portones
    N.cuartelGates = [];
    for (const s of roadSegs) {
      if (!s.drive) continue;
      for (let i = 0; i < cuartel.length; i++) {
        const [ax, az] = cuartel[i], [bx, bz] = cuartel[(i + 1) % cuartel.length];
        const rx = s.b[0] - s.a[0], rz = s.b[1] - s.a[1], qx = bx - ax, qz = bz - az, den = rx * qz - rz * qx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - s.a[0]) * qz - (az - s.a[1]) * qx) / den, u = ((ax - s.a[0]) * rz - (az - s.a[1]) * rx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = s.a[0] + rx * t, z = s.a[1] + rz * t;
        if (N.cuartelGates.some((g) => Math.hypot(g.x - x, g.z - z) < 15)) continue;
        N.cuartelGates.push({ x: r1(x), z: r1(z), e: i, w: r1(Math.max(7, s.w + 3)) });
      }
    }
    hideIn(cuartel, keep.map(centroid));
  }

  // ---------- hospitales ----------
  const omni = named(/Omni ?hospital/i, (t) => t.amenity === 'hospital');
  if (omni) { N.omni = toFlat(omni); hideIn(omni); }
  // la Clínica Kennedy Alborada (calle Crotos y Av. Rodolfo Baquerizo Nazur): OSM la marca con otro nombre
  const hcka = named(/Hospital de Especialidades de La Ciudad/i);
  if (hcka) { N.kennedyAlborada = toFlat(hcka); hideIn(hcka); }
  const hck = named(/Hospitalizaci[oó]n y Emergencia.*Kennedy/i);
  if (hck) {
    N.kennedy = toFlat(hck);
    const ce = named(/^Consulta Externa.*Kennedy/i);
    if (ce) N.kennedyCE = toFlat(ce);
    hideIn(hck);
    if (ce) hideIn(ce);
  }

  // ---------- Kennedy ----------
  const jap = named(/^Parque Japon/i, (t) => t.leisure === 'park');
  if (jap) { N.japones = toFlat(jap); hideIn(jap); }
  const hilton = named(/^Hilton Colon$/i);
  if (hilton) { N.hilton = toFlat(hilton); hideIn(hilton); }
  const wtc = named(/^World Trade Center Guayaquil$/i);
  if (wtc) { N.wtc = toFlat(wtc); hideIn(wtc); }
  const zonal = named(/^Gobierno Zonal de Guayaquil$/i);
  if (zonal) { N.zonal = toFlat(zonal); hideIn(zonal); }

  // ---------- Urdesa ----------
  const guay = named(/^Plaza Guayarte/i);
  if (guay) { N.guayarte = toFlat(guay); hideIn(guay); }
  const tri = named(/Plaza Tri[aá]ngulo/i);
  if (tri) {
    N.triangulo = toFlat(tri);
    hideIn(tri);
    // el parque triangular: la placita sin nombre junto al centro comercial
    const [tx, tz] = centroid(tri);
    let best = null;
    for (const w of all) {
      if (w.tags.leisure !== 'park' || w.tags.name) continue;
      const r = wayRing(w); if (r.length < 3) continue;
      const [cx, cz] = centroid(r), d = Math.hypot(cx - tx, cz - tz), a = area(r);
      if (d < 220 && a < 2500 && (!best || d < best.d)) best = { d, r };
    }
    if (best) { N.parqueTriangular = toFlat(best.r); hideIn(best.r); }
  }
  const red = named(/La Redonda de Urdesa/i);
  if (red) { N.redonda = toFlat(red); hideIn(red); }
  const urb = named(/El Port[oó]n de las Lomas/i, (t) => t.landuse === 'residential');
  const let_ = node(/Letrero - El Port[oó]n/i);
  if (urb) {
    // la entrada: donde una calle cruza el muro de la urbanización, la más cercana al letrero
    const [lx, lz] = let_ ? proj(let_.lat, let_.lon) : centroid(urb);
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive) continue;
      for (let i = 0; i < urb.length; i++) {
        const [ax, az] = urb[i], [bx, bz] = urb[(i + 1) % urb.length];
        const rx = s.b[0] - s.a[0], rz = s.b[1] - s.a[1], qx = bx - ax, qz = bz - az, den = rx * qz - rz * qx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - s.a[0]) * qz - (az - s.a[1]) * qx) / den, u = ((ax - s.a[0]) * rz - (az - s.a[1]) * rx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = s.a[0] + rx * t, z = s.a[1] + rz * t, d = Math.hypot(x - lx, z - lz);
        if (!best || d < best.d) { const L = Math.hypot(rx, rz) || 1; best = { d, x, z, ux: rx / L, uz: rz / L, w: s.w }; }
      }
    }
    if (best) {
      // sentido hacia adentro de la urbanización
      const inside = pointInRing(best.x + best.ux * 6, best.z + best.uz * 6, urb) ? 1 : -1;
      N.porton = { x: r1(best.x), z: r1(best.z), ux: r1(best.ux * inside * 1000) / 1000, uz: r1(best.uz * inside * 1000) / 1000, w: r1(Math.max(6, best.w)) };
    }
  }

  // hacia qué lado queda la calle más cercana (la fachada de cada edificio)
  N.front = {};
  for (const [k, v] of Object.entries(N)) {
    if (!Array.isArray(v) || typeof v[0] !== 'number' || k === 'hide') continue;
    const r = []; for (let i = 0; i < v.length; i += 2) r.push([v[i], v[i + 1]]);
    const [cx, cz] = centroid(r);
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive) continue;
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((cx - s.a[0]) * dx + (cz - s.a[1]) * dz) / L2));
      const px = s.a[0] + dx * t, pz = s.a[1] + dz * t, d = Math.hypot(px - cx, pz - cz) - (s.type === 'service' ? -15 : 0);
      if (!best || d < best.d) best = { d, fx: px - cx, fz: pz - cz };
    }
    if (best) { const L = Math.hypot(best.fx, best.fz) || 1; N.front[k] = [Math.round(best.fx / L * 100) / 100, Math.round(best.fz / L * 100) / 100]; }
  }

  // sin repetidos
  const seen = new Set();
  N.hide = N.hide.filter(([x, z]) => { const k = x + ',' + z; if (seen.has(k)) return false; seen.add(k); return true; });
  return N;
}
