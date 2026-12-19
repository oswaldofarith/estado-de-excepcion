// Hospitales de Guayaquil: contornos de OpenStreetMap para los hospitales hechos a mano en src/hospitals.js
// (Luis Vernaza, el Roberto Gilbert Elizalde, el Alfredo Paulson, el Instituto de Neurociencias Lorenzo Ponce,
// el Hospital Guayaquil Dr. Abel Gilbert Pontón, el Teodoro Maldonado Carbo, la Clínica Panamericana y la
// Clínica San Francisco, y el Hospital del Niño Francisco de Icaza Bustamante). Para cada uno devuelve el predio, los edificios (los de OSM cuando existen; si no,
// los rectángulos libres de calles más grandes del predio) y dónde estacionar las ambulancias.
// Lo llama build-chunks.mjs y devuelve places.hospitals.
export function hospitals({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { hide: [], notes: [], aprox: [] };
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const R2 = (v) => Math.round(v * 100) / 100;
  const R3 = (v) => Math.round(v * 1000) / 1000;

  // edificios genéricos de los chunks (para ocultar los que caen dentro de un hospital)
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n, p: b.p });
  }
  const inFlat = (x, z, p) => {
    let c = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };

  // calles cercanas (solo las que se manejan)
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const roadsNear = (x, z, r) => roadSegs.filter((s) => s.drive && Math.min(segDist(x, z, s)[0]) < r);
  // distancia al borde de la calle más cercana (negativa: sobre la calle)
  const gapAt = (x, z, near) => { let g = Infinity; for (const s of near) g = Math.min(g, segDist(x, z, s)[0] - s.w / 2); return g; };
  const nearRoad = (cx, cz) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || Math.abs(s.a[0] - cx) > 400 || Math.abs(s.a[1] - cz) > 400) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      const score = d - Math.min(s.w, 20) * 1.5 + (s.type === 'service' ? 25 : 0);
      if (!best || score < best.score) best = { score, d, px, pz, s };
    }
    return best;
  };
  const frontOf = (r) => {
    const [cx, cz] = centroid(r), best = nearRoad(cx, cz);
    if (!best) return null;
    const fx = best.px - cx, fz = best.pz - cz, l = Math.hypot(fx, fz) || 1;
    return [R2(fx / l), R2(fz / l)];
  };

  // rectángulo orientado de área mínima (ejes a lo largo de algún lado del contorno)
  const obox = (r) => {
    let best = null;
    for (let i = 0; i < r.length; i++) {
      const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length];
      const l = Math.hypot(x2 - x1, z2 - z1); if (l < 1) continue;
      const ux = (x2 - x1) / l, uz = (z2 - z1) / l;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const [x, z] of r) { const u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const a = (u1 - u0) * (v1 - v0);
      if (!best || a < best.a) best = { a, ux, uz, u0, u1, v0, v1 };
    }
    return best;
  };
  const rectRing = (o, u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [u * o.ux - v * o.uz, u * o.uz + v * o.ux]);
  const areaOf = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length]; a += x1 * z2 - x2 * z1; } return Math.abs(a / 2); };

  // los rectángulos libres más grandes del predio: sin calles (con margen) y sin otros edificios ya puestos.
  // Cuadrícula de 3 m en el marco del predio y, en cada vuelta, el rectángulo máximo de celdas libres.
  const freeRects = (site, n, { margin = 3, roadGap = 3, minSide = 14, avoid = [] } = {}) => {
    const o = obox(site), step = 3;
    const nu = Math.floor((o.u1 - o.u0) / step), nv = Math.floor((o.v1 - o.v0) / step);
    const [cx, cz] = centroid(site), near = roadsNear(cx, cz, Math.max(o.u1 - o.u0, o.v1 - o.v0) + 40);
    const edgeD = (x, z) => { let d = Infinity; for (let i = 0; i < site.length; i++) { const [x1, z1] = site[i], [x2, z2] = site[(i + 1) % site.length]; d = Math.min(d, segDist(x, z, { a: [x1, z1], b: [x2, z2] })[0]); } return d; };
    const free = [];
    for (let i = 0; i < nu; i++) {
      free.push(new Uint8Array(nv));
      for (let j = 0; j < nv; j++) {
        const u = o.u0 + (i + 0.5) * step, v = o.v0 + (j + 0.5) * step;
        const x = u * o.ux - v * o.uz, z = u * o.uz + v * o.ux;
        if (!pointInRing(x, z, site) || edgeD(x, z) < margin) continue;
        if (gapAt(x, z, near) < roadGap) continue;
        if (avoid.some((r) => pointInRing(x, z, r))) continue;
        free[i][j] = 1;
      }
    }
    const out = [];
    for (let k = 0; k < n; k++) {
      // rectángulo máximo con histogramas
      let best = null;
      const hgt = new Int32Array(nv);
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) hgt[j] = free[i][j] ? hgt[j] + 1 : 0;
        for (let j = 0; j < nv; j++) {
          let h = hgt[j];
          for (let j2 = j; j2 < nv && hgt[j2] > 0; j2++) {
            h = Math.min(h, hgt[j2]);
            const a = h * (j2 - j + 1);
            if (h * step >= minSide && (j2 - j + 1) * step >= minSide && (!best || a > best.a)) best = { a, i0: i - h + 1, i1: i, j0: j, j1: j2 };
          }
        }
      }
      if (!best) break;
      const u0 = o.u0 + best.i0 * step, u1 = o.u0 + (best.i1 + 1) * step, v0 = o.v0 + best.j0 * step, v1 = o.v0 + (best.j1 + 1) * step;
      out.push(rectRing(o, u0, u1, v0, v1));
      // las celdas usadas y una franja de 2 celdas alrededor quedan ocupadas
      for (let i = Math.max(0, best.i0 - 2); i <= Math.min(nu - 1, best.i1 + 2); i++) for (let j = Math.max(0, best.j0 - 2); j <= Math.min(nv - 1, best.j1 + 2); j++) free[i][j] = 0;
    }
    return out;
  };

  // puestos de ambulancias: frente al edificio principal, del lado de la calle, fuera de la calzada y de los
  // edificios; el carro queda paralelo a la fachada. Devuelve [x, z, rumbo] (rumbo: adelante = (cos, sin)).
  const ambSpots = (main, others, want = 2, site = main) => {
    const fr = frontOf(main);
    if (!fr) return [];
    const [cx, cz] = centroid(main), near = roadsNear(cx, cz, 220);
    const o = obox(main);
    // lado del rectángulo que mira a la calle
    const sides = [[o.ux, o.uz, (o.u1 - o.u0) / 2, (o.v1 - o.v0) / 2], [-o.uz, o.ux, (o.v1 - o.v0) / 2, (o.u1 - o.u0) / 2]];
    const cands = [];
    for (const [ax, az, half, other] of sides) for (const s of [-1, 1]) {
      const nx = ax * s, nz = az * s, dot = nx * fr[0] + nz * fr[1];
      cands.push({ nx, nz, half, len: other * 2, dot });
    }
    cands.sort((a, b) => b.dot - a.dot);
    const spots = [];
    // los edificios genéricos de alrededor que se quedan (los de dentro del predio se ocultan)
    const gen = blds.filter((o) => Math.hypot(o.x - cx, o.z - cz) < 160 && !pointInRing(o.x, o.z, site)).map((o) => o.p);
    const inBld = (x, z) => [main, ...others].some((r) => pointInRing(x, z, r)) || gen.some((p) => inFlat(x, z, p));
    for (const c of cands.slice(0, 3)) {
      const tx = -c.nz, tz = c.nx;
      const [mx, mz] = centroid(main);
      for (const d of [4.5, 6.5, 8.5, 3.5, 11]) {
        for (let t = -c.len / 2 + 5; t <= c.len / 2 - 5 && spots.length < want; t += 2) {
          const x = mx + c.nx * (c.half + d) + tx * t, z = mz + c.nz * (c.half + d) + tz * t;
          const ok = [-3.4, 0, 3.4].every((e) => {
            const px = x + tx * e, pz = z + tz * e;
            return gapAt(px, pz, near) > 1.6 && !inBld(px, pz) && !inBld(px + c.nx * 1.4, pz + c.nz * 1.4) && !inBld(px - c.nx * 1.4, pz - c.nz * 1.4);
          });
          if (!ok || spots.some((p) => Math.hypot(p[0] - x, p[1] - z) < 7.5)) continue;
          spots.push([r1(x), r1(z), R3(Math.atan2(tz, tx))]);
        }
        if (spots.length >= want) break;
      }
      if (spots.length >= want) break;
    }
    return spots;
  };

  const put = (key, site, { blds: given = null, rects = 1, opts = {}, want = 2, extra = [] } = {}) => {
    if (!site) { S.notes.push('sin contorno: ' + key); return null; }
    hideIn(site);
    const bl = given || freeRects(site, rects, opts);
    if (!bl.length) { S.notes.push('sin lugar para edificios: ' + key); return null; }
    // el edificio principal es el más grande
    let mi = 0; bl.forEach((r, i) => { if (areaOf(r) > areaOf(bl[mi])) mi = i; });
    const main = bl[mi];
    const H = {
      site: flat(site), front: frontOf(site),
      blds: bl.map((r) => ({ p: flat(r), front: frontOf(r) })),
      main: mi,
      amb: ambSpots(main, [...bl.filter((r) => r !== main), ...extra], want, site),
    };
    if (!H.amb.length) S.notes.push('sin puesto de ambulancia: ' + key);
    S[key] = H;
    return H;
  };

  // ---------- Hospital Luis Vernaza (Junta de Beneficencia): sus edificios de OSM ----------
  {
    const site = byId(685343679);
    const ids = [1055711102, 1055711092, 1055711093, 1055711095, 1055711096, 1055711097, 1055711099, 1055711100, 1055711101, 1055711103, 1055711104, 1055711105];
    const bl = ids.map(byId).filter(Boolean);
    const H = put('vernaza', site, { blds: bl.length ? bl : null, rects: 4 });
    if (H) H.big = bl.length ? 0 : H.main;
  }

  // ---------- Hospital de Niños Dr. Roberto Gilbert Elizalde y Hospital de la Mujer Alfredo G. Paulson ----------
  put('gilbert', byId(35477967), { rects: 3, opts: { minSide: 12 } });
  put('paulson', byId(632283908), { rects: 2, opts: { minSide: 12 }, want: 1 });

  // ---------- Instituto de Neurociencias Dr. Lorenzo Ponce: pabellones entre jardines ----------
  put('ponce', byId(35478008), { rects: 6, opts: { minSide: 12, roadGap: 4 } });

  // ---------- Hospital de Especialidades Guayaquil Dr. Abel Gilbert Pontón ----------
  put('guayaquil', byId(35557152), { rects: 3, opts: { minSide: 12 } });

  // ---------- Hospital de Especialidades Teodoro Maldonado Carbo (IESS) ----------
  {
    const site = byId(1461881227);
    const ce = byId(1461881226), h3 = byId(1461881225), dial = byId(433846698), dir = byId(239350434), heli = byId(430344701);
    const avoid = [heli, dial].filter(Boolean);
    const H = put('htmc', site, { rects: 4, opts: { minSide: 14, avoid }, extra: avoid });
    if (H) {
      const sub = (key, r, n) => {
        if (!r) return null;
        hideIn(r);
        const b = freeRects(r, n, { minSide: 12, margin: 2 });
        return b.length ? { site: flat(r), blds: b.map((q) => ({ p: flat(q), front: frontOf(q) })) } : null;
      };
      H.ce = sub('ce', ce, 1);
      H.h3 = sub('h3', h3, 2);
      if (dial) { hideIn(dial); H.dial = { p: flat(dial), front: frontOf(dial) }; }
      if (dir) { hideIn(dir); H.dir = { p: flat(dir), front: frontOf(dir) }; }
      if (heli) { const [x, z] = centroid(heli); H.heli = [r1(x), r1(z)]; }
    }
  }

  // ---------- Hospital Clínica Panamericana (calle Panamá) ----------
  put('panamericana', byId(430872952), { blds: [byId(430872952)].filter(Boolean), want: 1 });

  // ---------- Clínica San Francisco (Kennedy): sus dos torres de OSM ----------
  {
    const a = byId(432403269), b = byId(432403268);
    if (a) {
      // el predio: las dos torres y su contorno
      const pts = [...a, ...(b || [])];
      const o = obox(pts);
      const site = rectRing(o, o.u0 - 2, o.u1 + 2, o.v0 - 2, o.v1 + 2);
      put('sanfrancisco', site, { blds: [a, b].filter(Boolean), want: 1 });
    }
  }

  // ---------- Hospital del Niño Dr. Francisco de Icaza Bustamante (Av. Quito): el mural mira a la Av. Quito ----------
  {
    const site = byId(52826587);
    const H = put('icaza', site, { rects: 2, opts: { minSide: 12, roadGap: 2.5 } });
    if (H) {
      // la fachada principal da a la Av. Quito (no a la calle más cercana)
      const [cx, cz] = centroid(site);
      let best = null;
      for (const s of roadSegs) {
        if (!/quito/i.test(s.name || '') || Math.abs(s.a[0] - cx) > 300 || Math.abs(s.a[1] - cz) > 300) continue;
        const [d, px, pz] = segDist(cx, cz, s);
        if (!best || d < best.d) best = { d, px, pz };
      }
      if (best) {
        const fx = best.px - cx, fz = best.pz - cz, l = Math.hypot(fx, fz) || 1;
        H.quito = [R2(fx / l), R2(fz / l)];
      }
    }
  }

  S.hide = [...new Set(S.hide.map((p) => p.join(',')))].map((s) => s.split(',').map(Number));
  return S;
}
