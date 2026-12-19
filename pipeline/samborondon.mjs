// Los primeros kilómetros de la vía a Samborondón (La Puntilla y Entre Ríos hasta Plaza Lagos): contornos y puntos de
// OpenStreetMap para los lugares hechos a mano en src/samborondon.js. Centros comerciales (Riocentro Entre Ríos,
// Las Terrazas, Village Plaza, Alhambra, Marbol, La Piazza, La Torre, Bocca, Plaza Navona, Plaza Lagos, Arcos Plaza y el
// Samborondón Business Center), la UEES, los colegios CENU, IPAC, La Moderna y Liceo Panamericano, el Teatro Sánchez
// Aguilar y la Clínica Kennedy Samborondón. Lo llama build-chunks.mjs y devuelve places.sambo.
// Dos maneras de armar cada lugar: «body» busca dentro del lote un edificio (la huella grande de OSM o un rectángulo
// libre con la fachada hacia la calle); «osm» usa todas las huellas de edificio que OSM tiene en el lote.
export function samborondon({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water }) {
  const S = { hide: [], front: {}, notes: [], aprox: [], spots: {}, lots: {}, bl: {}, osm: [], pitch: {}, pool: {}, green: {}, amb: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const P = (lat, lon) => proj(lat, lon);
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  // solo dentro de la zona (de La Puntilla a Plaza Lagos), para no confundir con lugares del mismo nombre en Guayaquil
  const [ZX0, ZZ0] = P(-2.0950, -79.8800), [ZX1, ZZ1] = P(-2.1500, -79.8550);
  const inZone = (r) => { const [x, z] = centroid(r); return x > ZX0 && x < ZX1 && z > ZZ0 && z < ZZ1; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const byId = (id) => { const w = ways.get(id); if (!w || !closed(w)) return null; const r = wayRing(w); return r && inZone(r) ? r : null; };
  const named = (re, extra = () => true) => {
    for (const w of all) if (re.test(w.tags.name || '') && extra(w.tags)) { const r = wayRing(w); if (r && inZone(r)) return r; }
    return null;
  };
  const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };

  // ---------- agua ----------
  const rings = water.map((wa) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < wa.p.length; i += 2) { x0 = Math.min(x0, wa.p[i]); x1 = Math.max(x1, wa.p[i]); z0 = Math.min(z0, wa.p[i + 1]); z1 = Math.max(z1, wa.p[i + 1]); }
    return { p: wa.p, x0, z0, x1, z1 };
  });
  const wetPt = (x, z) => rings.some((w) => {
    if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1) return false;
    let inside = false;
    const p = w.p, n = p.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  });

  // ---------- edificios de los chunks (para taparlos donde va un modelo) ----------
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n, n: b.n || '', g: !!b.g, p: b.p });
  }
  const hidden = new Set();
  // keep: los edificios con nombre que no son del lugar (una ferretería dentro del lote de un colegio) se quedan
  const hideIn = (r, keep = null) => {
    if (!r) return;
    for (const o of blds) {
      if (!pointInRing(o.x, o.z, r)) continue;
      if (keep && o.n && !keep.test(o.n)) continue;
      const k = r1(o.x) + ',' + r1(o.z);
      if (hidden.has(k)) continue;
      hidden.add(k); S.hide.push([r1(o.x), r1(o.z)]);
    }
  };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const nearRoad = (cx, cz, re, maxD = 400, minor = true) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge) continue;
      if (re && !re.test(s.name)) continue;
      if (!minor && /^(service|residential|living_street)/.test(s.type)) continue;
      if (Math.abs(s.a[0] - cx) > maxD || Math.abs(s.a[1] - cz) > maxD) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (!best || d < best.d) best = { d, px, pz, s };
    }
    return best;
  };
  const frontTo = (key, cx, cz, re) => {
    const best = (re && nearRoad(cx, cz, re, 300)) || nearRoad(cx, cz, null, 300, false) || nearRoad(cx, cz);
    if (!best) return null;
    const fx = best.px - cx, fz = best.pz - cz, l = Math.hypot(fx, fz) || 1;
    S.front[key] = [R2(fx / l), R2(fz / l)];
    return best;
  };
  const rect = (cx, cz, L, D, fx, fz) => {
    const tx = -fz, tz = fx;
    return [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]].map(([u, v]) => [cx + tx * u + fx * v, cz + tz * u + fz * v]);
  };
  const segX = (p, q, a, b) => {
    const d = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
    return d(p, q, a) * d(p, q, b) < 0 && d(a, b, p) * d(a, b, q) < 0;
  };
  // la caja orientada más chica del lote (eje largo ux, uz)
  const obb = (r) => {
    let best = null;
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length], a = Math.atan2(q[1] - p[1], q[0] - p[0]), ux = Math.cos(a), uz = Math.sin(a);
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const [x, z] of r) { const u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const A = (u1 - u0) * (v1 - v0);
      if (!best || A < best.A) best = u1 - u0 >= v1 - v0 ? { A, L: u1 - u0, W: v1 - v0, ux, uz } : { A, L: v1 - v0, W: u1 - u0, ux: -uz, uz: ux };
    }
    return best;
  };
  const clearOf = (r, pad = 2) => {
    const [cx, cz] = centroid(r);
    const pts = [...r, [cx, cz], ...r.map((p, i) => { const q = r[(i + 1) % r.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; })];
    if (pts.some(([x, z]) => wetPt(x, z))) return false;
    // una calle que cruza el rectángulo entre los puntos de prueba también lo tapa
    const cross = (s) => r.some((p, i) => { const q = r[(i + 1) % r.length]; return segX(p, q, s.a, s.b); });
    return !roadSegs.some((s) => s.drive && Math.abs(s.a[0] - cx) < 200 && Math.abs(s.a[1] - cz) < 200 && (pts.some(([x, z]) => segDist(x, z, s)[0] < s.w / 2 + pad) || pointInRing(s.a[0], s.a[1], r) || pointInRing(s.b[0], s.b[1], r) || cross(s)));
  };
  // los edificios de OSM (los de verdad, no los de relleno), con sus pisos si los tiene
  const osmB = all.filter((w) => w.tags.building || w.tags['building:part']).map((w) => {
    const r = wayRing(w);
    return r && r.length > 2 && inZone(r) ? { r, lv: +w.tags['building:levels'] || 0, name: w.tags.name || '', shop: !!(w.tags.shop || w.tags.amenity), id: w.id } : null;
  }).filter(Boolean);
  const inLot = (lot, min = 40, ok = () => true) => osmB.filter((o) => pointInRing(...centroid(o.r), lot) && area(o.r) >= min && ok(o));

  // «body»: un edificio dentro del lote
  const body = (key, lot, Lmax, Dmax, re, keep = null) => {
    if (!lot) { S.notes.push('sin contorno: ' + key); return null; }
    S.lots[key] = flat(lot);
    const [cx, cz] = centroid(lot);
    const best = frontTo(key, cx, cz, re);
    // un lote largo y angosto (una franja junto a la vía): el edificio va a lo largo, con la fachada hacia la calle
    const ob = obb(lot);
    if (ob && ob.L > 1.8 * ob.W && best) {
      let nx = -ob.uz, nz = ob.ux;
      if ((best.px - cx) * nx + (best.pz - cz) * nz < 0) { nx = -nx; nz = -nz; }
      S.front[key] = [R2(nx), R2(nz)];
    }
    const [fx, fz] = S.front[key] || [0, 1];
    hideIn(lot, keep);
    let out = null;
    const big = inLot(lot, 700, (o) => !(keep && o.name && !keep.test(o.name))).sort((a, b) => area(b.r) - area(a.r))[0];
    if (big) { S.osm.push(key); out = big.r; }
    if (!out) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of lot) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const cand = [];
      for (let x = x0; x <= x1; x += 5) for (let z = z0; z <= z1; z += 5) if (pointInRing(x, z, lot)) cand.push([x, z]);
      // primero lo más atrás del lote (el parqueadero queda al frente, como en las plazas de la vía)
      cand.sort((p, q) => ((p[0] - cx) * fx + (p[1] - cz) * fz) - ((q[0] - cx) * fx + (q[1] - cz) * fz) + 0.3 * (Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz)));
      for (let k = 1; k >= 0.4 && !out; k -= 0.06) for (const [x, z] of cand) {
        const r = rect(x, z, Lmax * k, Dmax * k, fx, fz);
        if (r.every(([a, b]) => pointInRing(a, b, lot)) && clearOf(r)) { out = r; break; }
      }
    }
    if (!out) { out = rect(cx, cz, Lmax * 0.4, Dmax * 0.4, fx, fz); S.notes.push('edificio en el centro del lote: ' + key); }
    S[key] = flat(out);
    hideIn(out);
    if (!best) S.notes.push('sin calle cerca: ' + key);
    return out;
  };
  // «osm»: todas las huellas del lote (o la huella que se da), con sus pisos
  const cluster = (key, lot, re, list = null, min = 60) => {
    if (!lot) { S.notes.push('sin contorno: ' + key); return null; }
    S.lots[key] = flat(lot);
    const bs = list || inLot(lot, min);
    if (!bs.length) { S.notes.push('sin edificios de OSM: ' + key); return null; }
    // el marco del lugar: el lote, con la fachada hacia la calle
    const [cx, cz] = centroid(lot);
    frontTo(key, cx, cz, re);
    hideIn(lot);
    for (const o of bs) hideIn(o.r);
    S.bl[key] = bs.map((o) => ({ p: flat(o.r), lv: o.lv, a: Math.round(area(o.r)) }));
    S[key] = flat(lot);
    S.osm.push(key);
    return bs;
  };
  // un lote o área de OSM como forma suelta (canchas, piscinas, parques)
  const shapes = (lot, test) => all.filter((w) => test(w.tags)).map((w) => wayRing(w)).filter((r) => r && r.length > 2 && pointInRing(...centroid(r), lot)).map(flat);

  const AV = /Samborond|Esmeraldas|Arcos|Blasio/i;

  // ---------- La Puntilla y Entre Ríos (km 1 a 2) ----------
  body('riocentro', byId(35610379) || named(/Riocentro Entre ?R[ií]os/i), 126, 78, /Samborond/i);
  body('terrazas', byId(47311001) || named(/Las Terrazas/i, (t) => t.landuse === 'retail'), 62, 30, /Esmeraldas|Samborond/i);
  body('village', byId(35629882) || named(/Village Plaza/i), 82, 38, /Samborond/i);
  body('business', byId(47311015) || named(/Samborond[oó]n Business/i), 74, 34, /Esmeraldas|Samborond/i);
  {
    // La Piazza de La Puntilla: su edificio grande (los talleres de autos del mismo lote se quedan como están)
    const lot = byId(47140689) || named(/La Piazza.*Puntilla/i);
    if (lot) {
      const bs = inLot(lot, 1500, (o) => !o.name);
      if (bs.length) cluster('piazza', lot, /Samborond/i, bs);
      else body('piazza', lot, 100, 40, /Samborond/i, /Piazza/i);
    } else S.notes.push('sin contorno: piazza');
  }
  {
    const lot = byId(1525952351) || named(/^CC\.? La Torre$/i);
    if (lot && inLot(lot, 300).length) cluster('torre', lot, /Samborond/i, null, 300);
    else body('torre', lot, 60, 26, /Samborond/i);
  }
  body('bocca', byId(1525952352) || named(/Bocca/i), 56, 24, /Samborond/i);
  // Teatro Sánchez Aguilar: la huella del teatro (OSM la da como edificio)
  {
    const r = byId(301188805) || named(/S[aá]nchez Aguilar/i);
    if (r) { S.teatro = flat(r); S.osm.push('teatro'); frontTo('teatro', ...centroid(r), /Esmeraldas/i); hideIn(r); S.lots.teatro = flat(r); }
    else S.notes.push('sin contorno: teatro');
  }
  // Arcos Plaza (Los Arcos Plaza, con el hotel): la huella del hotel en la Av. Los Arcos y la Av. Samborondón
  {
    const r = byId(189897271) || named(/Arcos Plaza|Marriott/i);
    if (r) { S.arcos = flat(r); S.osm.push('arcos'); frontTo('arcos', ...centroid(r), /Arcos|Samborond/i); hideIn(r); S.lots.arcos = flat(r); S.notes.push('Arcos Plaza: huella del hotel de OSM');
      // el edificio de locales de Arcos Plaza, pegado al hotel (OSM lo trae sin nombre)
      const [hx, hz] = centroid(r);
      const m = osmB.filter((o) => !o.name && area(o.r) > 3000 && Math.hypot(centroid(o.r)[0] - hx, centroid(o.r)[1] - hz) < 90).sort((a, b) => area(b.r) - area(a.r))[0];
      if (m) { S.arcosmall = flat(m.r); hideIn(m.r); frontTo('arcosmall', ...centroid(m.r), /Arcos|Samborond/i); S.notes.push('Arcos Plaza: el edificio de locales sin nombre junto al hotel'); }
    } else S.notes.push('sin contorno: arcos');
  }
  // Clínica Kennedy Samborondón: las torres Alfa, Beta y Gamma de OSM sobre su lote
  {
    const lot = byId(35629883) || named(/Kennedy Samborond/i, (t) => t.amenity === 'hospital');
    const bs = lot ? inLot(lot, 200) : [];
    if (bs.length) {
      cluster('kennedy', lot, /Goez|Samborond/i, bs);
      // la entrada de emergencia: delante de la torre más cercana a la calle, con la ambulancia
      const [cx, cz] = centroid(lot), q = nearRoad(cx, cz, null, 200);
      if (q) {
        const t = bs.map((o) => centroid(o.r)).sort((a, b) => Math.hypot(a[0] - q.px, a[1] - q.pz) - Math.hypot(b[0] - q.px, b[1] - q.pz))[0];
        const dx = q.px - t[0], dz = q.pz - t[1], l = Math.hypot(dx, dz) || 1;
        S.amb.kennedy = { x: r1(t[0] + (dx / l) * Math.min(l - 4, 18)), z: r1(t[1] + (dz / l) * Math.min(l - 4, 18)), h: R2(Math.atan2(dz, dx)) };
      }
    } else body('kennedy', lot, 60, 30, /Samborond/i);
  }
  // ---------- los colegios de La Puntilla ----------
  body('cenu', byId(47140688) || named(/Naciones Unidas/i, (t) => t.amenity === 'school'), 96, 22, /Samborond/i);
  body('ipac', byId(35627569) || named(/IPAC|Abd[oó]n Calder[oó]n/i, (t) => t.amenity === 'school'), 110, 22, /Samborond/i, /IPAC|Abd[oó]n/i);
  // ---------- UEES y el km 2,5 ----------
  {
    const lot = byId(35668431) || named(/Esp[ií]ritu Santo.*UEES|UEES/i, (t) => t.amenity === 'university');
    const bs = lot ? inLot(lot, 60) : [];
    if (bs.length) cluster('uees', lot, /Blasio|Samborond/i, bs);
    else body('uees', lot, 120, 30, /Blasio|Samborond/i);
    const dep = byId(73281776) || named(/Complejo Deportivo UEES/i);
    if (dep) {
      S.lots.ueesdep = flat(dep);
      hideIn(dep);
      S.pitch.uees = shapes(dep, (t) => t.leisure === 'pitch');
      S.pool.uees = shapes(dep, (t) => t.leisure === 'swimming_pool');
      S.bl.ueesdep = inLot(dep, 100).map((o) => ({ p: flat(o.r), lv: o.lv, a: Math.round(area(o.r)) }));
    }
  }
  body('alhambra', byId(768444950) || named(/Alhambra/i, (t) => t.landuse === 'retail'), 70, 42, /Blasio|Samborond/i);
  body('moderna', byId(767991913) || named(/La Moderna/i, (t) => t.amenity === 'school'), 100, 22);
  body('marbol', byId(1455561604) || named(/Marbol/i), 66, 30, /Samborond/i);
  body('liceo', byId(431059741) || named(/Liceo Panamericano/i, (t) => t.amenity === 'school'), 110, 24, /Samborond/i);
  // ---------- Plaza Navona (km 4,5) y Plaza Lagos (km 6,5) ----------
  {
    const lot = byId(466727909) || named(/Plaza Navona/i);
    if (lot && cluster('navona', lot, /Samborond/i, null, 200)) S.green.navona = shapes(lot, (t) => t.leisure === 'park' || t.place === 'square');
  }
  {
    const lot = byId(466726446) || named(/Plaza Lagos/i, (t) => t.landuse === 'commercial');
    if (lot && cluster('lagos', lot, /Samborond/i, null, 50)) S.green.lagos = shapes(lot, (t) => t.leisure === 'park');
  }

  // ---------- el teatro y el hotel: OSM da solo la huella; su plaza de entrada y el parqueadero (al frente) quedan libres ----------
  for (const k of ['teatro', 'arcos']) {
    if (!S[k]) continue;
    const r = []; for (let i = 0; i < S[k].length; i += 2) r.push([S[k][i], S[k][i + 1]]);
    const ob = obb(r), [cx, cz] = centroid(r), [fx, fz] = S.front[k] || [0, 1];
    // los ejes de la caja: el que mira más hacia el frente es el de la fachada
    let ax = [ob.ux, ob.uz], bx = [-ob.uz, ob.ux], hw = [ob.L / 2, ob.W / 2];
    if (Math.abs(fx * ax[0] + fz * ax[1]) > Math.abs(fx * bx[0] + fz * bx[1])) { [ax, bx] = [bx, ax]; hw = [hw[1], hw[0]]; }
    if (fx * bx[0] + fz * bx[1] < 0) bx = [-bx[0], -bx[1]];
    const pts = [[-hw[0] - 6, -hw[1] - 6], [hw[0] + 6, -hw[1] - 6], [hw[0] + 6, hw[1] + 32], [-hw[0] - 6, hw[1] + 32]];
    // el centro de la caja (no el del contorno)
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of r) { const u = (x - cx) * ax[0] + (z - cz) * ax[1], v = (x - cx) * bx[0] + (z - cz) * bx[1]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const ocx = cx + ((u0 + u1) / 2) * ax[0] + ((v0 + v1) / 2) * bx[0], ocz = cz + ((u0 + u1) / 2) * ax[1] + ((v0 + v1) / 2) * bx[1];
    const lot = pts.map(([u, v]) => [ocx + u * ax[0] + v * bx[0], ocz + u * ax[1] + v * bx[1]]);
    S.lots[k] = flat(lot);
    for (const o of blds) {
      if (!o.g || !pointInRing(o.x, o.z, lot)) continue;
      const key = r1(o.x) + ',' + r1(o.z);
      if (!hidden.has(key)) { hidden.add(key); S.hide.push([r1(o.x), r1(o.z)]); }
    }
  }

  // ---------- lo que queda montado sobre un modelo (aunque su centro caiga afuera del lote) también se tapa ----------
  {
    const inF = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
    const over = (a, b) => { for (let i = 0; i < a.length; i += 2) if (inF(a[i], a[i + 1], b)) return true; for (let i = 0; i < b.length; i += 2) if (inF(b[i], b[i + 1], a)) return true; return false; };
    const solids = [];
    for (const k of ['riocentro', 'terrazas', 'village', 'business', 'piazza', 'torre', 'bocca', 'teatro', 'arcos', 'kennedy', 'cenu', 'ipac', 'uees', 'alhambra', 'moderna', 'marbol', 'liceo', 'navona', 'lagos']) {
      if (S.bl[k] && S.bl[k].length) for (const o of S.bl[k]) solids.push(o.p);
      else if (S[k]) solids.push(S[k]);
    }
    for (const o of S.bl.ueesdep || []) solids.push(o.p);
    if (S.arcosmall) solids.push(S.arcosmall);
    for (const o of blds) {
      const k = r1(o.x) + ',' + r1(o.z);
      if (hidden.has(k)) continue;
      const sp = o.p.map((v, i) => (i % 2 ? o.z + (v - o.z) * 0.95 : o.x + (v - o.x) * 0.95));
      if (solids.some((r) => Math.abs(r[0] - o.x) < 400 && Math.abs(r[1] - o.z) < 400 && over(sp, r))) { hidden.add(k); S.hide.push([r1(o.x), r1(o.z)]); }
    }
  }

  // ---------- puntos para ?en= de la vía ----------
  const spot = (k, lat, lon) => { const [x, z] = P(lat, lon); const q = nearRoad(x, z, null, 300, false) || nearRoad(x, z, null, 300);
    S.spots[k] = q ? { x: r1(q.px), z: r1(q.pz) } : { x: r1(x), z: r1(z) }; };
  spot('entrerios', -2.14150, -79.86520);
  spot('kilometro25', -2.13300, -79.86400);
  return S;
}
