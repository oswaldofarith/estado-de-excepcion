// El Guasmo Sur y el Puerto Marítimo: contornos de OpenStreetMap para los lugares hechos a mano en
// src/sur3.js (ANDEC, El Pedregal, la Maternidad del Guasmo, el Monasterio de Santa Clara, el
// Planetario de la Armada, la Base Naval Sur, el Puerto Marítimo con sus muelles y patios de
// contenedores, Fertisa, el Hospital General Guasmo Sur, La Cartonera, La Plazita, el mercado y
// el balneario de La Playita). Lo llama build-chunks.mjs y devuelve places.south3.
//
// Los patios de contenedores se calculan aquí: bloques de contenedores apilados dentro de cada
// predio, alineados con el muelle o con el lado largo, sin pisar calles ni edificios de OSM.
export function south3({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water }) {
  const S = { hide: [], front: {}, notes: [], yards: {}, quay: {} };
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const named = (re, extra = () => true) => { const w = all.find((w) => re.test(w.tags.name || '') && extra(w.tags)); return w ? wayRing(w) : null; };
  const R2 = (v) => Math.round(v * 100) / 100;
  const nodeXY = (id) => { const n = nodes.get(id); return n ? proj(n.lat, n.lon) : null; };

  // edificios del mapa (de OSM o de relleno): centro y radio
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    x /= n; z /= n;
    let r = 0;
    for (let i = 0; i < b.p.length; i += 2) r = Math.max(r, Math.hypot(b.p[i] - x, b.p[i + 1] - z));
    blds.push({ x, z, r });
  }
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const drive = roadSegs.filter((s) => s.drive);
  const roadNear = (x, z, R) => drive.filter((s) => Math.min(s.a[0], s.b[0]) < x + R && Math.max(s.a[0], s.b[0]) > x - R && Math.min(s.a[1], s.b[1]) < z + R && Math.max(s.a[1], s.b[1]) > z - R);
  // distancia libre desde (x, z) hasta el borde de la calzada más cercana
  const clearance = (x, z, R = 60, segs = roadNear(x, z, R)) => { let m = Infinity; for (const s of segs) m = Math.min(m, segDist(x, z, s)[0] - s.w / 2); return m; };
  // la avenida más cercana: hacia ella mira la fachada (las anchas pesan más)
  const front = (key, r) => {
    const [cx, cz] = centroid(r);
    let best = null;
    for (const s of drive) {
      if (Math.abs(s.a[0] - cx) > 500 || Math.abs(s.a[1] - cz) > 500) continue;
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
  const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  const wbox = water.map((w) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < w.p.length; i += 2) { x0 = Math.min(x0, w.p[i]); x1 = Math.max(x1, w.p[i]); z0 = Math.min(z0, w.p[i + 1]); z1 = Math.max(z1, w.p[i + 1]); } return { p: w.p, x0, x1, z0, z1 }; });
  const inWater = (x, z) => wbox.some((w) => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && pip(x, z, w.p));
  const ringArea = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length]; a += x1 * z2 - x2 * z1; } return a / 2; };

  // lados de un predio que dan al agua (el muelle): [x0, z0, x1, z1, nx, nz] con la normal hacia el agua
  const quayOf = (key, r, minLen = 40) => {
    const sgn = ringArea(r) > 0 ? 1 : -1; // con z hacia el sur, área > 0 = sentido horario en el mapa
    const out = [];
    for (let i = 0; i < r.length; i++) {
      const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < minLen) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      let nx = -uz * sgn, nz = ux * sgn; // hacia afuera del predio
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (pointInRing(mx + nx * 3, mz + nz * 3, r)) { nx = -nx; nz = -nz; }
      let wet = 0;
      for (const t of [0.2, 0.5, 0.8]) if (inWater(ax + (bx - ax) * t + nx * 25, az + (bz - az) * t + nz * 25)) wet++;
      if (wet >= 2) out.push([r1(ax), r1(az), r1(bx), r1(bz), R2(nx), R2(nz)]);
    }
    if (out.length) S.quay[key] = out;
    else S.notes.push('sin muelle: ' + key);
    return out;
  };

  // patio de contenedores dentro de un predio: bloques de c × f contenedores (c a lo largo, f filas)
  // [x, z, a, c, f, largo del contenedor] — a: ángulo del lado largo del bloque
  const yard = (key, r, opts = {}) => {
    const { ang, teu = 6.1, cols = 6, rows = 5, aisleU = 6, aisleV = 9, margin = 8, hide = true, max = 400 } = opts;
    const [cx, cz] = centroid(r);
    let a = ang;
    if (a === undefined) {
      // el lado más largo del predio
      let bl = 0;
      for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], L = Math.hypot(bx - ax, bz - az); if (L > bl) { bl = L; a = Math.atan2(bz - az, bx - ax); } }
    }
    const ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux;
    const BL = cols * teu + (cols - 1) * 0.4, BW = rows * 2.5 + (rows - 1) * 0.3;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of r) { const u = (x - cx) * ux + (z - cz) * uz, v = (x - cx) * vx + (z - cz) * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const segs = roadNear(cx, cz, Math.max(u1 - u0, v1 - v0));
    const bl = blds.filter((o) => Math.abs(o.x - cx) < (u1 - u0) && Math.abs(o.z - cz) < (u1 - u0));
    const out = [];
    for (let u = u0 + margin + BL / 2; u <= u1 - margin - BL / 2; u += BL + aisleU) {
      for (let v = v0 + margin + BW / 2; v <= v1 - margin - BW / 2; v += BW + aisleV) {
        const x = cx + u * ux + v * vx, z = cz + u * uz + v * vz;
        // las esquinas (con margen) dentro del predio
        let ok = true;
        for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [-1, 0], [1, 0]]) {
          const px = x + ux * su * (BL / 2 + margin * 0.6) + vx * sv * (BW / 2 + margin * 0.6), pz = z + uz * su * (BL / 2 + margin * 0.6) + vz * sv * (BW / 2 + margin * 0.6);
          if (!pointInRing(px, pz, r) || inWater(px, pz)) { ok = false; break; }
        }
        if (!ok) continue;
        // sin calles: a lo largo del eje del bloque, la calzada más cercana queda afuera
        for (let k = -3; k <= 3 && ok; k++) {
          const px = x + ux * (BL / 2) * (k / 3), pz = z + uz * (BL / 2) * (k / 3);
          if (clearance(px, pz, 60, segs) < BW / 2 + 2) ok = false;
        }
        if (!ok) continue;
        // sin edificios de OSM encima (los de relleno se ocultan)
        if (bl.some((o) => Math.abs((o.x - x) * ux + (o.z - z) * uz) < BL / 2 + o.r * 0.6 && Math.abs((o.x - x) * vx + (o.z - z) * vz) < BW / 2 + o.r * 0.6)) {
          if (!hide) continue;
          for (const o of bl) if (Math.abs((o.x - x) * ux + (o.z - z) * uz) < BL / 2 + 2 && Math.abs((o.x - x) * vx + (o.z - z) * vz) < BW / 2 + 2) S.hide.push([r1(o.x), r1(o.z)]);
        }
        out.push([r1(x), r1(z), Math.round(a * 1000) / 1000, cols, rows, teu]);
        if (out.length >= max) break;
      }
      if (out.length >= max) break;
    }
    if (out.length) S.yards[key] = out;
    else S.notes.push('patio vacío: ' + key);
    return out;
  };

  // un claro dentro de la manzana más cercana a un punto (para plazas sin contorno en OSM)
  const clearing = (key, x0, z0, R = 90, rMax = 22) => {
    const segs = roadNear(x0, z0, R + 60);
    let best = null;
    for (let dx = -R; dx <= R; dx += 4) for (let dz = -R; dz <= R; dz += 4) {
      const x = x0 + dx, z = z0 + dz;
      if (inWater(x, z)) continue;
      const c = clearance(x, z, 80, segs);
      if (c < 8) continue;
      const score = Math.min(c, rMax + 4) * 3 - Math.hypot(dx, dz) * 0.35;
      if (!best || score > best.score) best = { score, x, z, c };
    }
    if (!best) { S.notes.push('sin claro: ' + key); return null; }
    // de frente a la calle más cercana
    let near = null;
    for (const s of segs) { const [d, px, pz] = segDist(best.x, best.z, s); if (!near || d - s.w / 2 < near.e) near = { e: d - s.w / 2, px, pz }; }
    const r = Math.max(8, Math.min(rMax, best.c - 2));
    const fx = near.px - best.x, fz = near.pz - best.z, fl = Math.hypot(fx, fz) || 1;
    S[key] = { x: r1(best.x), z: r1(best.z), r: r1(r), fx: R2(fx / fl), fz: R2(fz / fl), e: r1(near.e) };
    for (const o of blds) if (Math.hypot(o.x - best.x, o.z - best.z) < r + o.r * 0.5) S.hide.push([r1(o.x), r1(o.z)]);
    return S[key];
  };

  // ---------- lugares ----------
  // ANDEC, la acería junto al Guayas
  put('andec', byId(831191498) || named(/^ANDEC/i, (t) => t.landuse === 'industrial'));
  // El Pedregal: el barrio (place=quarter); en el juego, su placa y un parquecito de piedras
  const ped = byId(633081837) || named(/^El Pedregal$/i);
  if (ped) { S.pedregalRing = flat(ped); const [px, pz] = centroid(ped); clearing('pedregal', px, pz, 110, 16); } else S.notes.push('sin contorno: pedregal');
  // Maternidad del Guasmo (Matilde Hidalgo de Procel)
  put('maternidad', byId(1514832018) || named(/Maternidad del Guasmo/i));
  // Monasterio de Santa Clara, en la Av. Raúl Clemente Huerta
  put('monasterio', byId(433341452) || named(/Santa Clara/i, (t) => t.amenity === 'place_of_worship'));
  // Planetario de la Armada (Av. 25 de Julio)
  put('planetario', byId(632251055) || named(/^Planetario/i));
  // Base Naval Sur: en OSM es solo un punto; el predio es el del Club Naval, junto al estero
  const bn = put('basenaval', byId(1569517694) || named(/^Club Naval/i));
  if (bn) quayOf('basenaval', bn, 25);
  // Hospital General Guasmo Sur
  put('hospital', byId(631133467) || named(/^Hospital General Guasmo Sur/i));
  // Industria Cartonera Ecuatoriana, «La Cartonera» (dos predios juntos)
  put('cartonera', byId(831191496) || named(/Cartonera/i));
  put('cartonera2', byId(631133466), { front: false });
  // mercado del Guasmo Sur, a una cuadra de La Playita
  put('mercado', byId(433078140) || named(/Mercado Municipal del Guasmo Sur/i));
  // balneario La Playita del Guasmo
  put('playita', byId(1514828580) || named(/La Playita del Guasmo/i));
  // La Plazita: en OSM es la parada de la Metrovía; la placita se arma en el claro de la manzana
  const plz = nodeXY(5894238702);
  if (plz) clearing('plazita', plz[0], plz[1], 70, 18); else S.notes.push('sin parada: plazita');

  // ---------- Puerto Marítimo ----------
  const port = put('puerto', byId(1054844869), { front: false, hide: false });
  put('contecon', byId(728836792) || named(/^Contecon/i), { front: false });
  put('capitania', byId(461597909) || named(/Capitan[ií]a del Puerto/i), { front: false, hide: false });
  if (port) {
    const q = quayOf('puerto', port, 60);
    // los patios van paralelos al muelle más largo
    let ang;
    if (q.length) { const m = q.slice().sort((a, b) => Math.hypot(b[2] - b[0], b[3] - b[1]) - Math.hypot(a[2] - a[0], a[3] - a[1]))[0]; ang = Math.atan2(m[3] - m[1], m[2] - m[0]); }
    yard('puerto', port, { ang, max: 170 });
  }
  // Terminal Portuario Fertisa (la otra terminal, al norte, sobre el estero)
  const fer = put('fertisa', byId(1006814725) || named(/^Terminal Portuario Fertisa/i), { front: false, hide: false });
  if (fer) { quayOf('fertisa', fer, 30); yard('fertisa', fer, { max: 80 }); }
  // patios y bodegas de contenedores junto a la 25 de Julio
  for (const [key, id, re] of [['fertisa1', 1013278464, /^Fertisa - Terminal Portuario P-1/i], ['contsud', 432689189, /^Container Sudam/i], ['investmega', 434058084, /^Investmega/i]]) {
    const r = put(key, byId(id) || named(re), { front: false, hide: false });
    if (r) yard(key, r, { cols: 3, rows: 3, margin: 5, aisleU: 4, aisleV: 7, max: 40 });
  }

  // ---------- Terminal Portuario de Guayaquil (TPG, el antiguo Trinipuerto) en la Isla Trinitaria ----------
  // los muelles son los dos espigones de OSM sobre el Estero Salado; los patios, los predios TPG INARPI 1 a 5 y NAPORTEC
  for (const id of [1150830615, 1150830614]) {
    const r = byId(id);
    if (!r) { S.notes.push('sin espigón TPG ' + id); continue; }
    const q = quayOf('tpg' + id, r, 150);
    if (q.length) { S.quay.tpg = (S.quay.tpg || []).concat(q); delete S.quay['tpg' + id]; }
  }
  for (const [key, id, re, o] of [
    ['tpg1', 1006788251, /^TPG INARPI 1$/, { max: 90 }],
    ['tpg2', 1006774974, /^TPG INARPI 2$/, { max: 60 }],
    ['tpg3', 1006773727, /^TPG INARPI 3$/, { cols: 4, rows: 4, margin: 5, aisleU: 5, aisleV: 7, max: 30 }],
    ['tpg4', 1006773728, /^TPG INARPI 4$/, { cols: 4, rows: 4, margin: 5, aisleU: 5, aisleV: 7, max: 30 }],
    ['tpg5', 1006773726, /^TPG INARPI 5$/, { cols: 4, rows: 4, margin: 5, aisleU: 5, aisleV: 7, max: 30 }],
    ['naportec', 1006774975, /^NAPORTEC/, { max: 60 }],
  ]) {
    const r = put(key, byId(id) || named(re), { front: false, hide: false });
    if (r) yard(key, r, o);
  }

  S.hide = [...new Set(S.hide.map((p) => p.join(',')))].map((s) => s.split(',').map(Number));
  return S;
}
