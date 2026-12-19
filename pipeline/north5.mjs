// Lugares hechos a mano en src/miraflores.js, con sus contornos de OpenStreetMap: el centro comercial
// Albán Borja, el complejo deportivo de la Federación Deportiva del Guayas en Miraflores (el diamante de
// la Liga de Béisbol Miraflores, la cancha Ramón Unamuno, las canchas y el edificio de Fedenador y la pista
// de patinaje Carlos Merino), la Unidad Educativa Fiscal 28 de Mayo, la Unidad Educativa Fiscal Dolores
// Sucre y el Club Nacional. Lo llama build-chunks.mjs y devuelve places.north5.
export function north5({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const N = { hide: [], notes: [] };
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const byId = (id) => { const w = ways.get(id); return closed(w) ? wayRing(w) : null; };
  const named = (re, extra = () => true) => { const w = all.find((w) => re.test(w.tags.name || '') && extra(w.tags)); return w ? wayRing(w) : null; };
  const R = (v) => Math.round(v * 100) / 100;
  const F = (r) => flat(r.map(([x, z]) => [r1(x), r1(z)]));

  // edificios del mapa (de OSM o de relleno): los que caen dentro de un contorno los reemplaza el modelo
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n });
  }
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) N.hide.push([r1(o.x), r1(o.z)]); };
  // lo que OSM tiene dentro de un contorno (por su centro)
  const inside = (r, test) => all.filter((w) => test(w.tags) && w.nodes.length < 400).map((w) => wayRing(w)).filter((q) => q.length > 2 && (() => { const [x, z] = centroid(q); return pointInRing(x, z, r); })());

  // ---------- Centro Comercial Albán Borja (Av. Carlos Julio Arosemena) ----------
  const alban = byId(35426279) || named(/Alb[aá]n Borja/i, (t) => t.landuse === 'retail');
  if (alban) { N.alban = F(alban); hideIn(alban); } else N.notes.push('sin Albán Borja');

  // ---------- Complejo de la Federación Deportiva del Guayas en Miraflores ----------
  const cx = byId(654268997) || named(/Complejo de la Federaci[oó]n Deportiva del Guayas/i);
  if (cx) N.complejo = F(cx);
  const beis = byId(556042466) || named(/Liga de Beisbol Miraflores/i);
  if (beis) { N.beisbol = F(beis); hideIn(beis); } else N.notes.push('sin diamante de béisbol');
  const una = byId(170227010) || named(/Ram[oó]n Unamuno/i, (t) => t.leisure === 'pitch');
  if (una) N.unamuno = F(una); else N.notes.push('sin Ramón Unamuno');
  const fedF = byId(170227003) || named(/Cancha de Futbol FEDENADOR/i);
  const fedS = byId(172986669) || named(/Cancha Sint[eé]tica FEDENADOR/i);
  const fedB = byId(434173224) || named(/Federaci[oó]n Deportiva Naci[oó]nal/i);
  const fedT = byId(172986664) || named(/Teatro FEDENADOR/i);
  N.fedenador = { futbol: fedF && F(fedF), sintetica: fedS && F(fedS), edificio: fedB && F(fedB), teatro: fedT && F(fedT) };
  if (fedB) hideIn(fedB);
  if (fedT) hideIn(fedT);
  const pat = byId(1089897424) || named(/Pista de Patinaje - Carlos Merino/i);
  if (pat) { N.patin = F(pat); hideIn(pat); } else N.notes.push('sin patinódromo');

  // ---------- colegios: el terreno, sus edificios (de OSM) y sus canchas ----------
  const school = (ring) => {
    hideIn(ring);
    const b = inside(ring, (t) => t.building && !t['building:part']).map(F);
    const p = inside(ring, (t) => t.leisure === 'pitch').map(F);
    return { ring: F(ring), blds: b, pitches: p };
  };
  const c28 = byId(35426280) || named(/Veintiocho de Mayo|28 de Mayo/i, (t) => t.amenity === 'school');
  if (c28) N.c28 = school(c28); else N.notes.push('sin colegio 28 de Mayo');
  const ds = byId(524272776) || named(/Dolores Sucre/i, (t) => t.amenity === 'school');
  if (ds) N.dolores = school(ds); else N.notes.push('sin colegio Dolores Sucre');

  // ---------- Club Nacional (Vía a Daule) ----------
  const cn = byId(605413728) || named(/^Club Nacional$/i, (t) => t.leisure === 'sports_centre');
  if (cn) {
    hideIn(cn);
    N.club = {
      ring: F(cn),
      pools: inside(cn, (t) => t.leisure === 'swimming_pool').map(F),
      pitches: all.filter((w) => w.tags.leisure === 'pitch').map((w) => ({ s: (w.tags.sport || '').split(';')[0], r: wayRing(w) }))
        .filter((o) => { const [x, z] = centroid(o.r); return pointInRing(x, z, cn); }).map((o) => ({ s: o.s, p: F(o.r) })),
    };
  } else N.notes.push('sin Club Nacional');

  // hacia qué lado queda la calle más cercana (la fachada o la entrada)
  N.front = {};
  const frontOf = (v) => {
    const r = []; for (let i = 0; i < v.length; i += 2) r.push([v[i], v[i + 1]]);
    const [cx, cz] = centroid(r);
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive) continue;
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((cx - s.a[0]) * dx + (cz - s.a[1]) * dz) / L2));
      const px = s.a[0] + dx * t, pz = s.a[1] + dz * t, d = Math.hypot(px - cx, pz - cz) - (s.type === 'service' ? -15 : 0) - (s.w > 12 ? 10 : 0);
      if (!best || d < best.d) best = { d, fx: px - cx, fz: pz - cz };
    }
    if (!best) return [0, 1];
    const L = Math.hypot(best.fx, best.fz) || 1;
    return [R(best.fx / L), R(best.fz / L)];
  };
  if (N.alban) N.front.alban = frontOf(N.alban);
  if (N.c28) N.front.c28 = frontOf(N.c28.ring);
  if (N.dolores) N.front.dolores = frontOf(N.dolores.ring);
  if (N.club) N.front.club = frontOf(N.club.ring);
  if (N.fedenador.edificio) N.front.fedenador = frontOf(N.fedenador.edificio);

  // calles que pasan por dentro de un terreno (para dejar la entrada del muro donde cruzan)
  N.gates = {};
  const gatesOf = (v) => {
    const r = []; for (let i = 0; i < v.length; i += 2) r.push([v[i], v[i + 1]]);
    const out = [];
    for (const s of roadSegs) {
      if (s.type === 'footway' || s.type === 'path' || s.type === 'steps' || s.type === 'cycleway') continue;
      for (let i = 0; i < r.length; i++) {
        const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
        const rx = bx - ax, rz = bz - az, sx = s.b[0] - s.a[0], sz = s.b[1] - s.a[1], den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s.a[0] - ax) * sz - (s.a[1] - az) * sx) / den, u = ((s.a[0] - ax) * rz - (s.a[1] - az) * rx) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push({ x: r1(ax + rx * t), z: r1(az + rz * t), w: r1(Math.max(4, s.w + 2)) });
      }
    }
    return out;
  };
  for (const k of ['c28', 'dolores', 'club']) if (N[k]) N.gates[k] = gatesOf(N[k].ring);

  const seen = new Set();
  N.hide = N.hide.filter(([x, z]) => { const k = x + ',' + z; if (seen.has(k)) return false; seen.add(k); return true; });
  return N;
}
