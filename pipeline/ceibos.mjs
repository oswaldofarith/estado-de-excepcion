// Los Ceibos y la ESPOL: contornos de OpenStreetMap para los lugares hechos a mano en src/ceibos.js
// (la ESPOL en el campus Gustavo Galindo con el Rectorado, la Biblioteca Central, sus facultades y el lago;
// el Colegio Alemán Humboldt, el Balandra Cruz del Sur y Blue Hill; Riocentro Ceibos y su expansión, La Piazza,
// el Hospital del IESS, el Edificio Grace, el Centro Comercial Vista San Eduardo, el Teatro Centro de Arte,
// el kartódromo y los moteles de la Av. Madre Teresa de Calcuta).
// Lo llama build-chunks.mjs y devuelve places.ceibos.
export function ceibos({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { hide: [], front: {}, notes: [], aprox: [] };
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const named = (re, extra = () => true) => { const w = all.find((w) => re.test(w.tags.name || '') && extra(w.tags)); return w ? wayRing(w) : null; };
  const R2 = (v) => Math.round(v * 100) / 100;
  const line = (w) => (w && w.nodes ? w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => proj(n.lat, n.lon)) : []);

  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n, b });
  }
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const nearRoad = (cx, cz, re) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive) continue;
      if (re && !re.test(s.name)) continue;
      if (Math.abs(s.a[0] - cx) > 500 || Math.abs(s.a[1] - cz) > 500) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      const score = re ? d : d - Math.min(s.w, 20) * 1.5;
      if (!best || score < best.score) best = { score, d, px, pz, s };
    }
    return best;
  };
  const front = (key, r, re) => {
    const [cx, cz] = centroid(r);
    const best = nearRoad(cx, cz, re) || nearRoad(cx, cz);
    if (best) { const fx = best.px - cx, fz = best.pz - cz, l = Math.hypot(fx, fz) || 1; S.front[key] = [R2(fx / l), R2(fz / l)]; }
  };
  const put = (key, r, opts = {}) => {
    if (!r) { S.notes.push('sin contorno: ' + key); return null; }
    S[key] = flat(r);
    if (opts.front !== false) front(key, r, opts.road);
    if (opts.hide !== false) hideIn(r);
    return r;
  };
  const pt = (lat, lon) => { const [x, z] = proj(lat, lon); return { x: r1(x), z: r1(z) }; };
  const nodeById = (id) => { const n = nodes.get(id); return n ? pt(n.lat, n.lon) : null; };
  // rectángulo de lado L (a lo largo de la calle) por D, con el frente a "gap" metros del borde de la calle más cercana
  const rectAt = (lat, lon, L, D, gap = 8, re) => {
    const [x, z] = proj(lat, lon);
    const best = nearRoad(x, z, re);
    if (!best) return null;
    const s = best.s, dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz) || 1;
    const tx = dx / l, tz = dz / l;
    let nx = x - best.px, nz = z - best.pz; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    // el centro del predio: atrás del borde de la calle
    const off = Math.min(s.w, 30) / 2 + gap + D / 2;
    const cx = best.px + nx * off, cz = best.pz + nz * off;
    const r = [];
    for (const [u, v] of [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]]) r.push([cx + u * tx + v * nx, cz + u * tz + v * nz]);
    return r;
  };

  // ---------- ESPOL: campus Gustavo Galindo ----------
  {
    const E = (S.espol = { facs: [] });
    // la entrada: el extremo este de la Av. Principal de la ESPOL, junto a la Perimetral
    let gate = null;
    for (const w of ways.values()) {
      if (!w.tags || !w.tags.highway || !/Avenida Principal de la ESPOL/i.test(w.tags.name || '')) continue;
      const p = line(w);
      for (let i = 0; i < p.length; i++) {
        const q = p[i], nb = p[i ? i - 1 : 1];
        if (!nb) continue;
        if (!gate || q[0] > gate.x) gate = { x: q[0], z: q[1], ox: q[0] - nb[0], oz: q[1] - nb[1], w: (parseInt(w.tags.lanes, 10) || 2) * 3.5 };
      }
    }
    if (gate) {
      // la portada queda un poco adentro, mirando hacia afuera
      const l = Math.hypot(gate.ox, gate.oz) || 1, ox = gate.ox / l, oz = gate.oz / l;
      E.gate = { x: r1(gate.x - ox * 60), z: r1(gate.z - oz * 60), ox: R2(ox), oz: R2(oz), w: r1(Math.max(gate.w, 14)) };
    } else S.notes.push('sin entrada de la ESPOL');
    const rect = put('rectorado', byId(126162867) || named(/^Rectorado$/i, (t) => t.building));
    const bib = put('biblioteca', byId(46485330) || named(/^Biblioteca Central$/i));
    if (rect) E.rectorado = S.rectorado;
    if (bib) E.biblioteca = S.biblioteca;
    delete S.rectorado; delete S.biblioteca;
    const lake = byId(288843697) || named(/^Lago ESPOL$/i, (t) => t.natural === 'water');
    if (lake) E.lake = flat(lake.map(([x, z]) => [r1(x), r1(z)]));
    else S.notes.push('sin lago de la ESPOL');
    // un edificio por facultad: el letrero va en su fachada
    const FACS = [
      ['FIEC', 'Facultad de Ingeniería en Electricidad y Computación', 317804756, /^11A - FIEC/i],
      ['FIMCP', 'Facultad de Ingeniería en Mecánica y Ciencias de la Producción', 126174070, /^FIMCP Aulas/i],
      ['FCNM', 'Facultad de Ciencias Naturales y Matemáticas', 126173850, /^Decanato FCNM/i],
      ['FCSH', 'Facultad de Ciencias Sociales y Humanísticas', 415137750, /^Decanato FCSH/i],
      ['FICT', 'Facultad de Ingeniería en Ciencias de la Tierra', 352361451, /^Edificio Administrativo FICT/i],
      ['FIMCM', 'Facultad de Ingeniería Marítima y Ciencias del Mar', 414881054, /^Decanato FIMCM/i],
      ['FADCOM', 'Facultad de Arte, Diseño y Comunicación Audiovisual', 585058853, /^FADCOM$/i],
    ];
    for (const [k, n, id, re] of FACS) {
      const r = byId(id) || named(re);
      if (!r) { S.notes.push('sin facultad: ' + k); continue; }
      const [cx, cz] = centroid(r);
      const best = nearRoad(cx, cz);
      const f = best ? (() => { const fx = best.px - cx, fz = best.pz - cz, l = Math.hypot(fx, fz) || 1; return [R2(fx / l), R2(fz / l)]; })() : null;
      E.facs.push({ k, n, ring: flat(r), front: f });
    }
    E.obelisco = nodeById(5579159121) || pt(-2.14817, -79.96496);
    E.busto = nodeById(14339924729) || pt(-2.14836, -79.96466);
    E.galapago = nodeById(14339924730) || pt(-2.14787, -79.96500);
  }

  // ---------- colegios ----------
  put('humboldt', byId(35415390) || named(/Colegio Alem[aá]n Humboldt/i), { hide: false });
  put('balandra', byId(35415392) || named(/Colegio Balandra/i), { hide: false });
  {
    // Blue Hill: en OSM solo hay un punto (el instituto); el predio es aproximado
    const n = [...nodes.values()].find((q) => q.tags && /Blue Hill/i.test(q.tags.name || ''));
    const r = n ? rectAt(n.lat, n.lon, 70, 45, 6) : rectAt(-2.13847, -79.92975, 70, 45, 6);
    put('bluehill', r);
    if (r) S.aprox.push('bluehill');
  }

  // ---------- Riocentro Ceibos, su expansión y La Piazza ----------
  put('riocentro', byId(1370759463) || named(/Riocentro Ceibos/i, (t) => t.shop === 'mall'), { road: /Bombero/i });
  S.riocentroLot = (() => { const r = byId(35404138); return r ? flat(r) : null; })();
  put('riocentro2', byId(1370759462) || named(/Riocentro Los Ceibos 2/i), { road: /Bombero/i });
  put('piazza', byId(1370759465) || named(/La Piazza - Ceibos/i), { road: /Bombero/i });

  // ---------- Hospital General del Norte de Guayaquil IESS Los Ceibos ----------
  put('iess', byId(485957457) || named(/IESS Los Ceibos/i, (t) => t.amenity === 'hospital'));

  // ---------- Edificio Grace y C.C. Vista San Eduardo (sin contorno en OSM: aproximados) ----------
  {
    const g = rectAt(-2.17240, -79.94190, 34, 26, 10, /Bombero/i);
    put('grace', g, { road: /Bombero/i });
    if (g) S.aprox.push('grace');
    const v = rectAt(-2.17960, -79.94500, 60, 28, 8);
    put('vista', v);
    if (v) S.aprox.push('vista');
  }

  // ---------- Teatro Centro de Arte ----------
  put('teatro', byId(35415474) || named(/Teatro Centro de Arte/i));

  // ---------- Kartódromo Internacional de Guayaquil ----------
  {
    const w = ways.get(47811259) || [...ways.values()].find((q) => q.tags && q.tags.highway === 'raceway' && /Kart/i.test(q.tags.name || ''));
    const p = line(w);
    if (p.length > 3) S.kart = flat(p.map(([x, z]) => [r1(x), r1(z)]));
    else S.notes.push('sin kartódromo');
  }

  // ---------- los moteles ----------
  {
    const list = [
      [1526809041, 'ROYALTON'], [1526809042, 'MIAMI'], [1526809043, 'MADAME DIAMANTE'], [1526809044, 'ÉXTASIS'],
      [1548733707, 'GARZONIER'], [206464325, 'ÉXTASIS'],
    ];
    S.motels = [];
    for (const [id, n] of list) {
      const r = byId(id);
      if (!r) continue;
      const [cx, cz] = centroid(r);
      const best = nearRoad(cx, cz);
      const fr = best ? (() => { const fx = best.px - cx, fz = best.pz - cz, l = Math.hypot(fx, fz) || 1; return [R2(fx / l), R2(fz / l)]; })() : null;
      hideIn(r);
      S.motels.push({ n, ring: flat(r), front: fr });
    }
    if (!S.motels.length) S.notes.push('sin moteles');
  }

  // ---------- puntos de los barrios para ?en= ----------
  S.spots = {
    santacecilia: pt(-2.16120, -79.94080), ceibosnorte: pt(-2.15160, -79.94320), losolivos: pt(-2.16870, -79.94240),
    losceibos: pt(-2.16604, -79.93828), bimbambum: pt(-2.16268, -79.92927), espol: pt(-2.14760, -79.96300),
    moteles: pt(-2.15720, -79.92390),
  };

  S.hide = [...new Set(S.hide.map((p) => p.join(',')))].map((s) => s.split(',').map(Number));
  return S;
}
