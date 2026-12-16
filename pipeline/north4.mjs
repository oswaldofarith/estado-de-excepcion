// Lugares nuevos hechos a mano en src/norte4.js, con sus contornos de OpenStreetMap:
// la Academia Naval Guayaquil, el Liceo Naval, el colegio Teniente Hugo Ortiz, los gimnasios Taurus y
// Corporal, City Mall, City Office, el centro comercial La Rotonda, el Cementerio General, Jardines de
// Esperanza y la entrada de La Joya al bajar el puente Guayaquil–Daule.
// Lo llama build-chunks.mjs y devuelve places.north4.
export function north4({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const N = { hide: [], notes: [] };
  const closed = (w) => w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const named = (re, extra = () => true) => { const w = all.find((w) => re.test(w.tags.name || '') && extra(w.tags)); return w ? wayRing(w) : null; };
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length]; a += x1 * z2 - x2 * z1; } return Math.abs(a / 2); };
  const R = (v) => Math.round(v * 100) / 100;

  // edificios del mapa (de OSM o de relleno): los que caen dentro de un contorno los reemplaza el modelo
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n });
  }
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) N.hide.push([r1(o.x), r1(o.z)]); };

  // distancia de un punto a un tramo
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t);
  };
  // tramos cercanos a un recuadro (para no recorrer toda la ciudad en cada prueba)
  const segsNear = (r, m = 30, test = () => true) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return roadSegs.filter((s) => test(s) && Math.max(s.a[0], s.b[0]) > x0 - m && Math.min(s.a[0], s.b[0]) < x1 + m && Math.max(s.a[1], s.b[1]) > z0 - m && Math.min(s.a[1], s.b[1]) < z1 + m);
  };
  // cruce de dos tramos: [t, u] o null
  const cross = (ax, az, bx, bz, cx, cz, dx, dz) => {
    const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
  };
  // rectángulo (centro, eje u a lo largo, medidas) → anillo
  const rect = (cx, cz, ux, uz, L, W) => {
    const vx = -uz, vz = ux, out = [];
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push([cx + ux * su * L / 2 + vx * sv * W / 2, cz + uz * su * L / 2 + vz * sv * W / 2]);
    return out;
  };
  // ¿alguna calzada pisa el anillo?
  const roadHits = (r, segs) => {
    for (const s of segs) {
      if (pointInRing(s.a[0], s.a[1], r) || pointInRing(s.b[0], s.b[1], r)) return true;
      for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length]; if (cross(ax, az, bx, bz, s.a[0], s.a[1], s.b[0], s.b[1])) return true; }
      // la calzada tiene ancho: también cuenta si pasa muy cerca de una esquina
      if (r.some(([x, z]) => segDist(x, z, s) < s.w / 2 + 1)) return true;
    }
    return false;
  };

  // ---------- Academia Naval Guayaquil (La Garzota, calle Antonio Parra Velasco) ----------
  const acad = named(/^Academia Naval Guayaquil$/i, (t) => t.amenity === 'school');
  if (acad) { N.academia = flat(acad); hideIn(acad); }

  // ---------- Liceo Naval ----------
  // OpenStreetMap no tiene el colegio, solo la parada de la Metrovía «Liceo Naval» en la Av. Pedro
  // Menéndez Gilbert, frente al aeropuerto. El liceo va al otro lado de la avenida, hacia la Base Naval
  // Norte, en el primer terreno libre de calles junto a la parada (ubicación aproximada).
  {
    const plats = all.filter((w) => /^Liceo Naval/i.test(w.tags.name || '') && w.tags.public_transport === 'platform').map((w) => centroid(wayRing(w)));
    const base = named(/^Base Naval Norte/i, (t) => t.landuse === 'military');
    const air = [...ways.values()].find((w) => w.tags && w.tags.aeroway === 'aerodrome' && closed(w));
    const airR = air ? wayRing(air) : null;
    if (plats.length) {
      const [sx, sz] = centroid(plats);
      // la avenida: el tramo de Pedro Menéndez Gilbert más cercano
      let av = null;
      for (const s of roadSegs) if (s.drive && /Pedro Men[eé]ndez/i.test(s.name) && s.type === 'primary') { const d = segDist(sx, sz, s); if (!av || d < av.d) av = { d, s }; }
      if (av) {
        const s = av.s, L0 = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1;
        let ux = (s.b[0] - s.a[0]) / L0, uz = (s.b[1] - s.a[1]) / L0, nx = -uz, nz = ux;
        // del lado de la Base Naval (lejos de la pista)
        const toward = base ? centroid(base) : [sx + 100, sz];
        if ((toward[0] - sx) * nx + (toward[1] - sz) * nz < 0) { nx = -nx; nz = -nz; }
        const L = 96, W = 64;
        const segs = segsNear([[sx - 300, sz - 300], [sx + 300, sz + 300]], 20, (q) => q.drive);
        let best = null;
        for (let d = 16; d <= 140 && !best; d += 4) for (const sh of [0, 12, -12, 24, -24, 36, -36, 48, -48, 64, -64, 80, -80]) {
          const cx = sx + ux * sh + nx * (d + W / 2), cz = sz + uz * sh + nz * (d + W / 2);
          const r = rect(cx, cz, ux, uz, L, W);
          if (airR && r.some(([x, z]) => pointInRing(x, z, airR))) continue;
          if (roadHits(r, segs)) continue;
          best = r; break;
        }
        if (best) { N.liceo = flat(best); N.liceoFront = [R(-nx), R(-nz)]; hideIn(best); N.notes.push('liceo: ubicado junto a la parada'); }
      }
    }
  }

  // ---------- Colegio Teniente Hugo Ortiz (Av. Francisco de Orellana) ----------
  const hugo = named(/Teniente Hugo Ortiz/i, (t) => t.amenity === 'school');
  if (hugo) {
    N.hugo = flat(hugo);
    N.hugoBlds = all.filter((w) => w.tags.building && pointInRing(...centroid(wayRing(w)), hugo)).map((w) => wayRing(w)).filter((r) => r.length > 2 && area(r) > 40).map(flat);
    const pool = all.find((w) => w.tags.leisure === 'swimming_pool' && pointInRing(...centroid(wayRing(w)), hugo));
    if (pool) N.hugoPool = flat(wayRing(pool));
    const pitch = all.find((w) => w.tags.leisure === 'pitch' && pointInRing(...centroid(wayRing(w)), hugo));
    if (pitch) N.hugoPitch = flat(wayRing(pitch));
    hideIn(hugo);
  }

  // ---------- gimnasios ----------
  // Taurus tiene varias sedes en el mapa: se arman todas (el norte cerca de Metrópolis, Samanes y la
  // del Estadio Modelo). La del norte viene como predio con su parqueo: el local va en la mitad libre.
  N.taurus = [];
  for (const w of all) {
    const t = w.tags;
    if (t.leisure !== 'fitness_centre' || !/^Taurus/i.test(t.name || '')) continue;
    const r = wayRing(w);
    if (r.length < 3) continue;
    let b = r;
    if (!t.building) {
      const park = all.find((o) => o.tags.amenity === 'parking' && pointInRing(...centroid(wayRing(o)), r));
      const [cx, cz] = centroid(r);
      // eje largo del predio
      let best = null;
      for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length]; const L = Math.hypot(bx - ax, bz - az); if (!best || L > best.L) best = { L, ux: (bx - ax) / L, uz: (bz - az) / L }; }
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const [x, z] of r) { const u = (x - cx) * best.ux + (z - cz) * best.uz, v = -(x - cx) * best.uz + (z - cz) * best.ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const pc = park ? centroid(wayRing(park)) : [cx, cz];
      const pu = (pc[0] - cx) * best.ux + (pc[1] - cz) * best.uz;
      // la mitad del lado contrario al parqueo, encogida para que quede dentro del predio
      const um = pu > 0 ? (u0 + (u0 + u1) / 2) / 2 : ((u0 + u1) / 2 + u1) / 2;
      const Lh = (u1 - u0) / 2 - 6, Wh = (v1 - v0) * 0.6;
      const vm = (v0 + v1) / 2;
      const mx = cx + best.ux * um - best.uz * vm, mz = cz + best.uz * um + best.ux * vm;
      b = rect(mx, mz, best.ux, best.uz, Math.max(16, Lh), Math.max(14, Wh)).filter(Boolean);
      if (!b.every(([x, z]) => pointInRing(x, z, r))) b = rect(cx, cz, best.ux, best.uz, (u1 - u0) * 0.45, (v1 - v0) * 0.45);
    }
    const [bx, bz] = centroid(b);
    if (N.taurus.some((o) => Math.hypot(o.x - bx, o.z - bz) < 60)) continue; // el mismo local dibujado dos veces
    N.taurus.push({ n: t.name, p: flat(b), x: r1(bx), z: r1(bz) });
    hideIn(b);
  }
  const corp = named(/^Corporal GYM$/i);
  if (corp) { N.corporal = flat(corp); hideIn(corp); }

  // ---------- Bloques de Apanor (Av. Isidro Ayora y José María Egas, frente a Sauces) ----------
  // El predio es una franja larga junto a la avenida, sin edificios en OSM: se reparten bloques de
  // departamentos de cuatro pisos a lo largo, sin pisar las calles de servicio.
  const apa = named(/Apa[r]?nor/i);
  if (apa) {
    hideIn(apa);
    N.apanor = flat(apa);
    let best = null;
    for (let i = 0; i < apa.length; i++) { const [ax, az] = apa[i], [bx, bz] = apa[(i + 1) % apa.length], L = Math.hypot(bx - ax, bz - az); if (!best || L > best.L) best = { L, ux: (bx - ax) / L, uz: (bz - az) / L }; }
    const { ux, uz } = best, vx = -uz, vz = ux, [cx, cz] = centroid(apa);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of apa) { const u = (x - cx) * ux + (z - cz) * uz, v = (x - cx) * vx + (z - cz) * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const segs = segsNear(apa, 20), BL = 24, BW = 10, out = [];
    for (let v = v0 + BW / 2 + 3; v < v1 - BW / 2 - 2; v += BW + 9) for (let u = u0 + BL / 2 + 3; u < u1 - BL / 2 - 2; u += 3) {
      const x = cx + ux * u + vx * v, z = cz + uz * u + vz * v;
      const r = rect(x, z, ux, uz, BL, BW);
      if (!r.every(([px, pz]) => pointInRing(px, pz, apa)) || roadHits(r, segs)) continue;
      out.push(flat(r)); u += BL + 6;
    }
    N.apanorBlocks = out;
    N.apanorAxis = [R(ux), R(uz)];
  }

  // ---------- City Mall, City Office y La Rotonda (Av. Benjamín Carrión) ----------
  const cm = named(/^Centro Comercial City Mall$/i, (t) => t.landuse === 'retail');
  if (cm) { N.cityMall = flat(cm); hideIn(cm); }
  const co1 = named(/^City Office Business$/i), co2 = named(/^City Office Business 2$/i);
  N.cityOffice = [co1, co2].filter(Boolean).map(flat);
  hideIn(co1); hideIn(co2);
  const rot = named(/^CC\. La Rotonda$/i, (t) => t.landuse === 'retail');
  if (rot) { N.rotonda = flat(rot); hideIn(rot); }

  // ---------- Cementerio General ----------
  // El muro sigue el borde y se abre donde lo cruza una calle o un sendero. La puerta principal va en el
  // lado que da a la avenida más ancha. Los mausoleos y las bóvedas se reparten en una cuadrícula que
  // deja libres los senderos y las calles de adentro.
  const cg = all.find((w) => /Cementerio General/i.test((w.tags.alt_name || '') + ' ' + (w.tags.name || '')) && /Beneficencia|^Cementerio General$/i.test(w.tags.name || '') && !/Dur[aá]n|Pascuales/i.test(w.tags.name || ''));
  const cgR = cg ? wayRing(cg) : null;
  if (cgR) {
    N.cemGeneral = flat(cgR);
    hideIn(cgR);
    const segs = segsNear(cgR, 20);
    const drive = segs.filter((s) => s.drive);
    // aberturas del muro
    const walls = [];
    let gate = null;
    for (let i = 0; i < cgR.length; i++) {
      const [ax, az] = cgR[i], [bx, bz] = cgR[(i + 1) % cgR.length], L = Math.hypot(bx - ax, bz - az);
      if (L < 1) continue;
      const cuts = [];
      for (const s of segs) {
        const c = cross(ax, az, bx, bz, s.a[0], s.a[1], s.b[0], s.b[1]);
        if (c) cuts.push([c[0] - (s.w / 2 + 2.5) / L, c[0] + (s.w / 2 + 2.5) / L]);
      }
      cuts.sort((p, q) => p[0] - q[0]);
      let t = 0;
      for (const [c0, c1] of cuts) { if (c0 > t) walls.push([ax + (bx - ax) * t, az + (bz - az) * t, ax + (bx - ax) * c0, az + (bz - az) * c0]); t = Math.max(t, c1); }
      if (t < 1) walls.push([ax + (bx - ax) * t, az + (bz - az) * t, bx, bz]);
      // ¿qué tan ancha es la avenida que corre junto a este lado?
      if (L > 40) {
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        for (const s of drive) {
          if (s.w < 9 || s.type === 'service') continue;
          const d = segDist(mx, mz, s);
          const par = Math.abs(((s.b[0] - s.a[0]) * (bx - ax) + (s.b[1] - s.a[1]) * (bz - az)) / ((Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1) * L));
          if (d < s.w / 2 + 25 && par > 0.8) { const score = s.w * 10 + Math.min(L, 200) / 10 - d; if (!gate || score > gate.score) gate = { score, i, L, mx, mz, ux: (bx - ax) / L, uz: (bz - az) / L }; }
        }
      }
    }
    N.cemWalls = walls.filter((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) > 1.5).map((s) => s.map(r1));
    if (gate) {
      // la normal hacia adentro
      let nx = -gate.uz, nz = gate.ux;
      if (!pointInRing(gate.mx + nx * 5, gate.mz + nz * 5, cgR)) { nx = -nx; nz = -nz; }
      N.cemGate = { x: r1(gate.mx), z: r1(gate.mz), ux: R(gate.ux), uz: R(gate.uz), nx: R(nx), nz: R(nz) };
      // el muro se abre frente a la puerta
      N.cemWalls = N.cemWalls.filter((s) => { const mx = (s[0] + s[2]) / 2, mz = (s[1] + s[3]) / 2; return true && !(segDist(gate.mx, gate.mz, { a: [s[0], s[1]], b: [s[2], s[3]] }) < 9 && Math.hypot(mx - gate.mx, mz - gate.mz) < 80); })
        .flatMap((s) => {
          // corta el tramo que pasa por la puerta
          const L = Math.hypot(s[2] - s[0], s[3] - s[1]), ux = (s[2] - s[0]) / L, uz = (s[3] - s[1]) / L;
          const t = (gate.mx - s[0]) * ux + (gate.mz - s[1]) * uz, off = Math.abs(-(gate.mx - s[0]) * uz + (gate.mz - s[1]) * ux);
          if (off > 2 || t < -9 || t > L + 9) return [s];
          const out = [];
          if (t - 9 > 1.5) out.push([s[0], s[1], r1(s[0] + ux * (t - 9)), r1(s[1] + uz * (t - 9))]);
          if (L - (t + 9) > 1.5) out.push([r1(s[0] + ux * (t + 9)), r1(s[1] + uz * (t + 9)), s[2], s[3]]);
          return out;
        });
    }
    // cuadrícula de tumbas: cada 10 m, alineada con la puerta (o con el lado más largo)
    let ux = gate ? gate.ux : 1, uz = gate ? gate.uz : 0;
    if (!gate) { let best = 0; for (let i = 0; i < cgR.length; i++) { const [ax, az] = cgR[i], [bx, bz] = cgR[(i + 1) % cgR.length], L = Math.hypot(bx - ax, bz - az); if (L > best) { best = L; ux = (bx - ax) / L; uz = (bz - az) / L; } } }
    const [cx, cz] = centroid(cgR);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of cgR) { const u = (x - cx) * ux + (z - cz) * uz, v = -(x - cx) * uz + (z - cz) * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const STEP = 10, tombs = [];
    const edgeDist = (x, z) => { let m = Infinity; for (let i = 0; i < cgR.length; i++) m = Math.min(m, segDist(x, z, { a: cgR[i], b: cgR[(i + 1) % cgR.length] })); return m; };
    let k = 0;
    for (let u = u0 + STEP / 2; u < u1; u += STEP) for (let v = v0 + STEP / 2; v < v1; v += STEP) {
      const x = cx + ux * u - uz * v, z = cz + uz * u + ux * v;
      if (!pointInRing(x, z, cgR) || edgeDist(x, z) < 7) continue;
      if (segs.some((s) => segDist(x, z, s) < s.w / 2 + 4)) continue;
      if (gate && Math.hypot(x - gate.mx, z - gate.mz) < 34) continue; // explanada de la entrada
      // tipo: 0-5 mausoleos, 6 bóveda de nichos (cada tanto, en filas)
      const h = ((k * 2654435761) >>> 0) % 100; k++;
      const type = (Math.round(v / STEP) % 5 === 0) ? 6 : h < 30 ? 0 : h < 50 ? 1 : h < 64 ? 2 : h < 76 ? 3 : h < 88 ? 4 : 5;
      tombs.push(r1(x), r1(z), type);
    }
    N.cemTombs = tombs;
    N.cemAxis = [R(ux), R(uz)];
  }

  // ---------- Jardines de Esperanza ----------
  // Cementerio parque: césped con lápidas planas en hileras, árboles, capilla y portada en la entrada.
  const je = named(/^Jardines de Esperanza$/i, (t) => t.landuse === 'cemetery');
  if (je) {
    N.jardines = flat(je);
    hideIn(je);
    const segs = segsNear(je, 20);
    // entrada: la calle que cruza el borde más cerca de la avenida más ancha de afuera
    let best = null;
    for (const s of segs) {
      if (!s.drive) continue;
      for (let i = 0; i < je.length; i++) {
        const [ax, az] = je[i], [bx, bz] = je[(i + 1) % je.length];
        const c = cross(ax, az, bx, bz, s.a[0], s.a[1], s.b[0], s.b[1]);
        if (!c) continue;
        const x = ax + (bx - ax) * c[0], z = az + (bz - az) * c[0];
        // ancho de la avenida más cercana afuera
        let ext = 0;
        for (const q of segs) if (q.drive && q !== s && q.w > ext && segDist(x, z, q) < q.w / 2 + 30 && !pointInRing((q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, je)) ext = q.w;
        const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1;
        if (!best || ext > best.ext) best = { ext, x, z, ux: (s.b[0] - s.a[0]) / L, uz: (s.b[1] - s.a[1]) / L, w: s.w };
      }
    }
    if (best) {
      const inside = pointInRing(best.x + best.ux * 8, best.z + best.uz * 8, je) ? 1 : -1;
      N.jeGate = { x: r1(best.x), z: r1(best.z), ux: R(best.ux * inside), uz: R(best.uz * inside), w: r1(Math.max(7, best.w)) };
    }
    // secciones de césped con lápidas: celdas de 20 × 14 m libres de calles
    let ux = 1, uz = 0, bl = 0;
    for (let i = 0; i < je.length; i++) { const [ax, az] = je[i], [bx, bz] = je[(i + 1) % je.length], L = Math.hypot(bx - ax, bz - az); if (L > bl) { bl = L; ux = (bx - ax) / L; uz = (bz - az) / L; } }
    const [cx, cz] = centroid(je);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of je) { const u = (x - cx) * ux + (z - cz) * uz, v = -(x - cx) * uz + (z - cz) * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const CW = 20, CD = 14, cells = [], trees = [];
    for (let u = u0 + CW / 2; u < u1; u += CW + 3) for (let v = v0 + CD / 2; v < v1; v += CD + 3) {
      const x = cx + ux * u - uz * v, z = cz + uz * u + ux * v;
      const r = rect(x, z, ux, uz, CW, CD);
      if (!r.every(([px, pz]) => pointInRing(px, pz, je))) continue;
      if (N.jeGate && Math.hypot(x - N.jeGate.x, z - N.jeGate.z) < 45) continue;
      if (segs.some((s) => segDist(x, z, s) < s.w / 2 + 12)) { if (!segs.some((s) => segDist(x, z, s) < s.w / 2 + 3)) trees.push(r1(x), r1(z)); continue; }
      cells.push(r1(x), r1(z));
    }
    N.jeCells = cells;
    N.jeTrees = trees;
    N.jeAxis = [R(ux), R(uz)];
  }

  // ---------- La Joya: la entrada al bajar el puente Guayaquil–Daule ----------
  // (el punto «Entrada a La Joya» de OSM, nodo 6820739429, no viene en la descarga general: va su posición)
  const ej = [...nodes.values()].find((n) => n.tags && /^Entrada a La Joya$/i.test(n.tags.name || '')) || { lat: -2.05076, lon: -79.91404 };
  {
    const [x, z] = proj(ej.lat, ej.lon);
    let best = null;
    for (const s of roadSegs) { if (!s.drive || s.type === 'service') continue; const d = segDist(x, z, s); if (!best || d < best.d) best = { d, s }; }
    if (best && best.d < 60) {
      const s = best.s, L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1, ux = (s.b[0] - s.a[0]) / L, uz = (s.b[1] - s.a[1]) / L;
      const t = Math.max(0, Math.min(1, ((x - s.a[0]) * ux + (z - s.a[1]) * uz) / L));
      N.joya = { x: r1(s.a[0] + ux * L * t), z: r1(s.a[1] + uz * L * t), ux: R(ux), uz: R(uz), w: r1(s.w), name: s.name };
    }
  }

  // hacia qué lado queda la calle más cercana (la fachada de cada edificio)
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
  for (const k of ['academia', 'hugo', 'corporal', 'cityMall', 'rotonda']) if (N[k]) N.front[k] = frontOf(N[k]);
  if (N.liceo) N.front.liceo = N.liceoFront;
  N.taurus.forEach((t) => { t.f = frontOf(t.p); });
  N.cityOffice = N.cityOffice.map((p) => ({ p, f: frontOf(p) }));

  const seen = new Set();
  N.hide = N.hide.filter(([x, z]) => { const k = x + ',' + z; if (seen.has(k)) return false; seen.add(k); return true; });
  return N;
}
