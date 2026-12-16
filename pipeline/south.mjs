// El sur de Guayaquil: contornos de OpenStreetMap para los lugares hechos a mano en src/sur.js
// (Estadio George Capwell, Parque Forestal con el Centro Cívico, Sagrados Corazones, Mall del Sur,
// Universidad Politécnica Salesiana, Hospital Alcívar, SERLI, los Bloques del IESS y los de La Saiba,
// el parque de la Armada con el BAE Calderón, Industrial Molinera, la planta de CNEL, el colegio
// 9 de Octubre y los parques Chile y España). Lo llama build-chunks.mjs y devuelve places.south.
export function south({ ways, nodes, rels, relRing, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { hide: [], front: {}, notes: [] };
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const named = (re, extra = () => true) => { const w = all.find((w) => re.test(w.tags.name || '') && extra(w.tags)); return w ? wayRing(w) : null; };
  const node = (re) => [...nodes.values()].find((n) => n.tags && re.test(n.tags.name || ''));
  const unflat = (p) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length]; a += x1 * z2 - x2 * z1; } return Math.abs(a / 2); };
  const R2 = (v) => Math.round(v * 100) / 100;

  // edificios del mapa (de OSM o de relleno): los que caen dentro de un contorno los reemplaza el modelo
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
  // la calle más cercana al centro del contorno: hacia ella mira la fachada
  const front = (key, r) => {
    const [cx, cz] = centroid(r);
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive) continue;
      if (Math.abs(s.a[0] - cx) > 400 || Math.abs(s.a[1] - cz) > 400) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      const score = d - Math.min(s.w, 20) * 1.5; // las avenidas anchas pesan más
      if (!best || score < best.score) best = { score, fx: px - cx, fz: pz - cz };
    }
    if (best) { const l = Math.hypot(best.fx, best.fz) || 1; S.front[key] = [R2(best.fx / l), R2(best.fz / l)]; }
  };
  const roadGap = (x, z) => {
    let best = Infinity;
    for (const s of roadSegs) {
      if (s.type === 'footway' || s.type === 'path' || s.type === 'cycleway' || s.type === 'steps') continue;
      if (Math.abs(s.a[0] - x) > 300 || Math.abs(s.a[1] - z) > 300) continue;
      best = Math.min(best, segDist(x, z, s)[0] - s.w / 2);
    }
    return best;
  };
  const put = (key, r, opts = {}) => {
    if (!r) { S.notes.push('sin contorno: ' + key); return null; }
    S[key] = flat(r);
    if (opts.front !== false) front(key, r);
    if (opts.hide !== false) hideIn(r);
    return r;
  };

  // ---------- Estadio George Capwell ----------
  put('capwell', named(/^Estadio George Capwell$/i, (t) => t.leisure === 'stadium') || named(/Capwell/i, (t) => t.leisure === 'stadium'));

  // ---------- Parque Forestal y el Centro Cívico ----------
  {
    const rel = rels.find((r) => r.tags && /^Parque Forestal/i.test(r.tags.name || ''));
    const ring = rel ? relRing(rel) : null;
    if (ring) S.forestal = ring;
    const teatros = all.filter((w) => /Teatro Centro C[ií]vico/i.test(w.tags.name || '')).map(wayRing).sort((a, b) => b.length - a.length);
    if (teatros.length) {
      // el contorno detallado (el de 35 puntos) es el edificio; el otro es el predio
      put('teatro', teatros[0]);
      for (const t of teatros) hideIn(t);
    }
    const agora = named(/^Agora Centro C[ií]vico$/i);
    if (agora) { const [x, z] = centroid(agora); const rr = Math.sqrt(area(agora) / Math.PI); S.agora = { x: r1(x), z: r1(z), r: r1(rr) }; }
    const pj = node(/Patria Joven/i);
    if (pj) { const [x, z] = proj(pj.lat, pj.lon); S.patria = { x: r1(x), z: r1(z) }; }
    put('artes', named(/^Plaza de Artes y Oficios$/i));
    const pool = named(/Piscina Ol[ií]mpica Parque Forestal/i);
    if (pool) S.piscina = flat(pool);
  }

  // ---------- colegios ----------
  put('sagrados', named(/Sagrados Corazones/i, (t) => t.amenity === 'school'));
  // el colegio 9 de Octubre de la calle Chile (junto al Parque España)
  put('nueve', all.find((w) => w.id === 685345404) ? wayRing(ways.get(685345404)) : named(/^9 de Octubre$/i, (t) => t.amenity === 'school'));

  // ---------- Mall del Sur ----------
  put('mallsur', named(/Mall Del Sur/i, (t) => t.building));

  // ---------- Universidad Politécnica Salesiana ----------
  {
    const u = named(/^Universidad Polit[eé]cnica Salesiana$/i, (t) => t.amenity === 'university');
    put('salesiana', u);
    put('salesianaOf', named(/^Universidad Polit[eé]cnica Salesiana - Oficinas$/i), { front: true });
    const campus = named(/^Universidad Polit[eé]cnica Salesiana$/i, (t) => t.amenity === 'school');
    if (campus) { S.salesianaCampus = flat(campus); hideIn(campus); front('salesianaCampus', campus); }
  }

  // ---------- Hospital Alcívar: no tiene contorno; va en la esquina de Coronel y Cañar ----------
  {
    const isN = (s, re) => re.test(s.name || '');
    const co = roadSegs.filter((s) => s.drive && isN(s, /^(Idelfonso |Ildefonso )?Coronel$/i));
    const ca = roadSegs.filter((s) => s.drive && isN(s, /Ca[ñn]ar/i));
    let corner = null;
    for (const a of co) for (const b of ca) {
      for (const p of [a.a, a.b]) for (const q of [b.a, b.b]) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 2) corner = p;
    }
    // punto de OpenStreetMap del hospital (relación sin contorno en la descarga)
    const [hx, hz] = proj(-2.21490, -79.88970);
    let cx = hx, cz = hz;
    if (corner && Math.hypot(corner[0] - hx, corner[1] - hz) < 150) { cx = (corner[0] + hx) / 2; cz = (corner[1] + hz) / 2; S.notes.push('Alcívar: esquina Coronel y Cañar'); }
    else S.notes.push('Alcívar: punto aproximado de OSM');
    // dirección de la calle más cercana
    let best = null;
    for (const s of roadSegs) { if (!s.drive) continue; const [d] = segDist(cx, cz, s); if (!best || d < best.d) best = { d, s }; }
    const ang = best ? Math.atan2(best.s.b[1] - best.s.a[1], best.s.b[0] - best.s.a[0]) : 0;
    const ux = Math.cos(ang), uz = Math.sin(ang);
    // el rectángulo más grande (hasta 60 × 45 m) que no pisa calles, cerca del punto
    let fp = null;
    for (let L = 60; L >= 24 && !fp; L -= 4) {
      const W = Math.min(45, L * 0.75);
      for (let r = 0; r <= 40 && !fp; r += 4) for (let k = 0; k < (r ? 12 : 1) && !fp; k++) {
        const a = (k / 12) * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        let ok = true;
        for (let iu = -2; iu <= 2 && ok; iu++) for (let iv = -2; iv <= 2 && ok; iv++) {
          const u = (iu / 2) * L / 2, v = (iv / 2) * W / 2;
          if (roadGap(x + u * ux - v * uz, z + u * uz + v * ux) < 2) ok = false;
        }
        if (ok) fp = { x: r1(x), z: r1(z), L, W, a: Math.round(ang * 1000) / 1000 };
      }
    }
    if (fp) {
      S.alcivar = fp;
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => [fp.x + su * fp.L / 2 * ux - sv * fp.W / 2 * uz, fp.z + su * fp.L / 2 * uz + sv * fp.W / 2 * ux]);
      S.alcivarRing = flat(ring);
      hideIn(ring);
      front('alcivarRing', ring);
    } else S.notes.push('Alcívar: sin lugar libre');
  }

  // ---------- SERLI ----------
  put('serli', named(/^Centro M[eé]dico Serli$/i));

  // ---------- Bloques del IESS (los bloques del Seguro) y los de La Saiba ----------
  {
    const iess = named(/Bloques Multifamiliares del IESS/i);
    if (iess) {
      S.iess = flat(iess); front('iess', iess); hideIn(iess);
      // bloques de cuatro pisos en hileras, donde no hay calle
      const out = [];
      const ob = (() => {
        // eje del predio: el lado más largo
        let best = null;
        for (let i = 0; i < iess.length; i++) { const [ax, az] = iess[i], [bx, bz] = iess[(i + 1) % iess.length]; const L = Math.hypot(bx - ax, bz - az); if (!best || L > best.L) best = { L, ang: Math.atan2(bz - az, bx - ax) }; }
        return best;
      })();
      const ux = Math.cos(ob.ang), uz = Math.sin(ob.ang);
      const [cx, cz] = centroid(iess);
      const BL = 34, BW = 11, GU = 12, GV = 16;
      for (let u = -200; u <= 200; u += BL + GU) for (let v = -200; v <= 200; v += BW + GV) {
        const x = cx + u * ux - v * uz, z = cz + u * uz + v * ux;
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * BL / 2 * ux - b * BW / 2 * uz, z + a * BL / 2 * uz + b * BW / 2 * ux]);
        if (!corners.every(([px, pz]) => pointInRing(px, pz, iess))) continue;
        if (corners.some(([px, pz]) => roadGap(px, pz) < 2.5) || roadGap(x, z) < 6) continue;
        out.push([r1(x), r1(z)]);
      }
      S.iessBlocks = { a: Math.round(ob.ang * 1000) / 1000, L: BL, W: BW, p: out };
    }
    const saiba = all.filter((w) => /^Bloques de La Saiba/i.test(w.tags.name || '')).map(wayRing);
    S.saiba = saiba.map((r) => { hideIn(r); return flat(r); });
    const sp = named(/^Parques Bloques de la Saiba$/i);
    if (sp) S.saibaPark = flat(sp);
  }

  // ---------- Parque de la Armada (Complejo Naval Jambelí) con el BAE Calderón ----------
  {
    const park = named(/Complejo Naval Jamb/i);
    if (park) { S.armada = flat(park); front('armada', park); }
    const boat = named(/^Museo Memorial BAE/i);
    if (boat) { S.calderon = flat(boat); hideIn(boat); front('calderon', boat); }
    const museo = all.find((w) => /^Museo Memorial .Abd[oó]n Calder[oó]n/i.test(w.tags.name || ''));
    if (museo) put('museoNaval', wayRing(museo));
    const zn = named(/Primera Zona Naval/i);
    if (zn) S.zonaNaval = flat(zn);
  }

  // ---------- Industrial Molinera ----------
  put('molinera', named(/^Industrial Molinera/i));

  // ---------- CNEL: la planta del sur, junto a la subestación Astillero ----------
  put('cnel', all.find((w) => w.id === 685344697) ? wayRing(ways.get(685344697)) : named(/^CNEL$/, (t) => t.building));

  // ---------- parques ----------
  put('chile', named(/^Parque Chile$/i, (t) => t.leisure === 'park'), { hide: false });
  put('espana', named(/^Parque Espa[ñn]a$/i, (t) => t.leisure === 'park'), { hide: false });
  put('saibaParque', named(/^Parque de la Saiba$/i, (t) => t.leisure === 'park'), { hide: false });

  S.hide = [...new Set(S.hide.map((p) => p.join(',')))].map((s) => s.split(',').map(Number));
  return S;
}
