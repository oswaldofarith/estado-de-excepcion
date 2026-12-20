// La Vía a la Costa: contornos y puntos de OpenStreetMap para los lugares hechos a mano en src/costa.js
// (Puerto Azul con el Guayaquil Yacht Club, sus muelles y la ruta de los yates por el Estero Mongón;
// las portadas de Puerto Azul, Bosques de la Costa, Belo Horizonte, Portofino y Laguna Club;
// el Panteón Metropolitano, el Terminal Terrestre Municipal Costa y las antenas de Cerro Azul).
// Lo llama build-chunks.mjs y devuelve places.costa.
export function costa({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water }) {
  const S = { hide: [], front: {}, notes: [], aprox: [], gates: [], piers: [], moor: [], spots: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const named = (re, extra = () => true) => { const w = all.find((w) => re.test(w.tags.name || '') && extra(w.tags)); return w ? wayRing(w) : null; };
  const line = (w) => (w && w.nodes ? w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => proj(n.lat, n.lon)) : []);
  const P = (lat, lon) => proj(lat, lon);

  // ---------- agua: rejilla de celdas mojadas alrededor de Puerto Azul ----------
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
  const nearRoad = (cx, cz, re, maxD = 500) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge) continue;
      if (re && !re.test(s.name)) continue;
      if (Math.abs(s.a[0] - cx) > maxD || Math.abs(s.a[1] - cz) > maxD) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (!best || d < best.d) best = { d, px, pz, s };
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
    if (opts.hide) hideIn(r);
    return r;
  };

  // ---------- portadas de las urbanizaciones ----------
  // gate: sobre la calle de entrada, con (ox, oz) hacia afuera (la Vía a la Costa) y el ancho de la calle
  const gateAt = (key, name, x, z, ring) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || /Costa|Perimetral/i.test(s.name) || /^(trunk|primary|motorway)/.test(s.type)) continue;
      if (Math.abs(s.a[0] - x) > 120 || Math.abs(s.a[1] - z) > 120) continue;
      const [d, px, pz] = segDist(x, z, s);
      if (!best || d < best.d) best = { d, px, pz, s };
    }
    if (!best || best.d > 40) { S.notes.push('sin calle en la portada: ' + key); return; }
    const s = best.s, dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz) || 1;
    let ox = dx / l, oz = dz / l;
    // hacia afuera: lejos del centro de la urbanización
    const [cx, cz] = ring ? centroid(ring) : [x, z];
    if ((best.px - cx) * ox + (best.pz - cz) * oz < 0) { ox = -ox; oz = -oz; }
    S.gates.push({ key, name, x: r1(best.px), z: r1(best.pz), ox: R2(ox), oz: R2(oz), w: r1(Math.max(7, Math.min(s.w, 14))) });
  };
  // la entrada de una urbanización sin nodo de portada: la calle que cruza su borde más cerca de la Vía a la Costa
  const gateCross = (key, name, ring) => {
    if (!ring) return;
    const n = ring.length;
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || /Costa|Perimetral/i.test(s.name)) continue;
      const ia = pointInRing(s.a[0], s.a[1], ring), ib = pointInRing(s.b[0], s.b[1], ring);
      if (ia === ib) continue;
      const [ix, iz] = ia ? s.b : s.a;
      const costa = nearRoad(ix, iz, /Costa/i, 600);
      const d = costa ? costa.d : 1e9;
      if (!best || d < best.d) best = { d, x: (s.a[0] + s.b[0]) / 2, z: (s.a[1] + s.b[1]) / 2 };
    }
    if (!best || best.d > 400) { S.notes.push('sin entrada: ' + key); return; }
    gateAt(key, name, best.x, best.z, ring);
  };
  const nodeNamed = (re) => [...nodes.values()].filter((q) => q.tags && re.test(q.tags.name || ''));

  const pa = put('puertoazul', byId(46596087) || named(/^Urb\. Puerto Azul$/i), { front: false });
  for (const n of nodeNamed(/^Ingreso Puerta [123] - Puerto Azul$/i).sort((a, b) => (a.tags.name < b.tags.name ? -1 : 1))) {
    const [x, z] = P(n.lat, n.lon);
    gateAt('puertoazul-' + n.tags.name.match(/Puerta (\d)/)[1], 'PUERTO AZUL', x, z, pa);
  }
  const bq = put('bosques', byId(973393286) || named(/Bosques de la Costa/i, (t) => t.landuse === 'residential'), { front: false });
  gateCross('bosques', 'BOSQUES DE LA COSTA', bq);
  const belo = put('belo', byId(171309425) || named(/Belo ?horizonte/i, (t) => t.landuse === 'residential'), { front: false });
  gateCross('belo', 'BELO HORIZONTE', belo);
  const pf = put('portofino', byId(440828935) || named(/Portofino/i, (t) => t.landuse === 'residential'), { front: false });
  {
    const n = nodeNamed(/^Entrada a Portofino$/i)[0];
    if (n) gateAt('portofino', 'PORTOFINO', ...P(n.lat, n.lon), pf); else gateCross('portofino', 'PORTOFINO', pf);
  }
  const lc = put('laguna', byId(440242542) || named(/^Laguna Club$/i), { front: false });
  {
    const n = nodeNamed(/^Entrada a Laguna Club$/i)[0];
    if (n) gateAt('laguna', 'LAGUNA CLUB', ...P(n.lat, n.lon), lc); else gateCross('laguna', 'LAGUNA CLUB', lc);
  }

  // ---------- Guayaquil Yacht Club: muelles, el club y los yates ----------
  const marina = put('marina', byId(46608490) || named(/Yacht Club/i, (t) => t.leisure === 'marina'), { front: false });
  const portoDock = nodeNamed(/^Muelle Portofino$/i)[0];
  if (marina) {
    const [mx, mz] = centroid(marina);
    const near = (p, x, z, r) => p.some(([a, b]) => Math.hypot(a - x, b - z) < r);
    const pd = portoDock ? P(portoDock.lat, portoDock.lon) : null;
    for (const w of ways.values()) {
      if (!w.tags || w.tags.man_made !== 'pier' || closed(w)) continue;
      const p = line(w);
      if (p.length < 2) continue;
      if (!near(p, mx, mz, 700) && !(pd && near(p, pd[0], pd[1], 250))) continue;
      let L = 0;
      for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      S.piers.push({ p: flat(p), w: L > 60 ? 3 : 1.6 });
    }
    // los yates amarrados: a cada lado de los muelles cortos, donde hay agua
    const ok = (x, z) => wetPt(x, z) && !roadSegs.some((s) => Math.abs(s.a[0] - x) < 40 && Math.abs(s.a[1] - z) < 40 && segDist(x, z, s)[0] < s.w / 2 + 3);
    for (const pr of S.piers) {
      if (pr.w > 2) continue;
      const p = pr.p, x1 = p[0], z1 = p[1], x2 = p[p.length - 2], z2 = p[p.length - 1];
      const L = Math.hypot(x2 - x1, z2 - z1);
      if (L < 6) continue;
      const ux = (x2 - x1) / L, uz = (z2 - z1) / L;
      const len = Math.min(16, Math.max(9, L * 0.9));
      for (const s of [-1, 1]) {
        const cx = (x1 + x2) / 2 + -uz * s * 3.4, cz = (z1 + z2) / 2 + ux * s * 3.4;
        if (!ok(cx, cz) || !ok(cx + ux * len * 0.45, cz + uz * len * 0.45) || !ok(cx - ux * len * 0.45, cz - uz * len * 0.45)) continue;
        if (S.moor.some((m) => Math.hypot(m[0] - cx, m[1] - cz) < 5.5)) continue;
        S.moor.push([r1(cx), r1(cz), R2(Math.atan2(uz, ux)), r1(len)]);
      }
    }
    // a lo largo del muelle largo, del lado del agua
    for (const pr of S.piers) {
      if (pr.w < 2) continue;
      const p = pr.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const x1 = p[i], z1 = p[i + 1], x2 = p[i + 2], z2 = p[i + 3], L = Math.hypot(x2 - x1, z2 - z1);
        if (L < 14) continue;
        const ux = (x2 - x1) / L, uz = (z2 - z1) / L;
        for (let t = 9; t < L - 8; t += 20) for (const s of [-1, 1]) {
          const cx = x1 + ux * t - uz * s * 5, cz = z1 + uz * t + ux * s * 5;
          if (!ok(cx, cz) || !ok(cx + ux * 7, cz + uz * 7) || !ok(cx - ux * 7, cz - uz * 7)) continue;
          if (S.moor.some((m) => Math.hypot(m[0] - cx, m[1] - cz) < 9)) continue;
          S.moor.push([r1(cx), r1(cz), R2(Math.atan2(uz, ux)), 15]);
        }
      }
    }
    // el club: en tierra junto a la raíz del muelle más largo, mirando al agua (forma aproximada)
    const main = S.piers.filter((pr) => pr.w > 2).sort((a, b) => b.p.length - a.p.length)[0] || S.piers[0];
    if (main) {
      const p = main.p, ends = [[p[0], p[1], p[2], p[3]], [p[p.length - 2], p[p.length - 1], p[p.length - 4], p[p.length - 3]]];
      // la raíz: el extremo en tierra (o el más cercano al centro del predio)
      ends.sort((a, b) => (wetPt(a[0], a[1]) - wetPt(b[0], b[1])) || (Math.hypot(a[0] - mx, a[1] - mz) - Math.hypot(b[0] - mx, b[1] - mz)));
      const [rx, rz, nx0, nz0] = ends[0];
      let dx = rx - nx0, dz = rz - nz0; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; // de la punta hacia tierra
      S.mouth = [r1(ends[1][0]), r1(ends[1][1])];
      let club = null, cf = null;
      for (let off = 16; off <= 130 && !club; off += 6) for (let a = 0; a < 16 && !club; a++) {
        const ang = Math.atan2(dz, dx) + ((a % 2 ? 1 : -1) * Math.ceil(a / 2) * Math.PI) / 8;
        const cx = rx + Math.cos(ang) * off, cz = rz + Math.sin(ang) * off;
        // el frente mira hacia la raíz del muelle (el agua)
        const fx = -Math.cos(ang), fz = -Math.sin(ang), tx = -fz, tz = fx, L = 34, D = 16;
        const r = [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]].map(([u, v]) => [cx + tx * u + fx * v, cz + tz * u + fz * v]);
        const samples = [...r, [cx, cz], [cx + fx * (D / 2 + 6), cz + fz * (D / 2 + 6)]];
        if (samples.some(([x, z]) => wetPt(x, z))) continue;
        if (roadSegs.some((s) => s.drive && Math.abs(s.a[0] - cx) < 90 && Math.abs(s.a[1] - cz) < 90 && samples.some(([x, z]) => segDist(x, z, s)[0] < s.w / 2 + 2))) continue;
        if (blds.some((o) => Math.abs(o.x - cx) < 30 && Math.abs(o.z - cz) < 30 && pointInRing(o.x, o.z, r))) continue;
        club = r; cf = [fx, fz];
      }
      if (club) { put('club', club, { front: false }); S.front.club = [R2(cf[0]), R2(cf[1])]; S.aprox.push('club'); }
      else S.notes.push('sin sitio para el club');
    }
    // ---------- ruta de los yates: de la boca de la marina al canal del estero ----------
    S.route = yachtRoute(S.mouth || [mx, mz]);
  }
  function yachtRoute([sx, sz]) {
    const C = 8, X0 = sx - 2200, Z0 = sz - 1400, NX = Math.ceil(4400 / C), NZ = Math.ceil(3600 / C);
    const wet = new Uint8Array(NX * NZ);
    // relleno por renglones (más rápido que probar cada celda)
    for (const w of rings) {
      if (w.x1 < X0 || w.x0 > X0 + NX * C || w.z1 < Z0 || w.z0 > Z0 + NZ * C) continue;
      const p = w.p, n = p.length / 2, rows = Array.from({ length: NZ }, () => []);
      // cada lado se anota en los renglones que cruza (así no se recorre el contorno entero por renglón)
      for (let i = 0, k = n - 1; i < n; k = i++) {
        const zi = p[i * 2 + 1], zk = p[k * 2 + 1];
        const ja = Math.max(0, Math.ceil((Math.min(zi, zk) - Z0) / C - 0.5)), jb = Math.min(NZ - 1, Math.floor((Math.max(zi, zk) - Z0) / C - 0.5));
        for (let j = ja; j <= jb; j++) {
          const z = Z0 + (j + 0.5) * C;
          if ((zi > z) !== (zk > z)) rows[j].push(p[i * 2] + ((p[k * 2] - p[i * 2]) * (z - zi)) / (zk - zi));
        }
      }
      for (let j = 0; j < NZ; j++) {
        const xs = rows[j];
        if (xs.length < 2) continue;
        xs.sort((a, b) => a - b);
        for (let q = 0; q + 1 < xs.length; q += 2) {
          const i0 = Math.max(0, Math.ceil((xs[q] - X0) / C - 0.5)), i1 = Math.min(NX - 1, Math.floor((xs[q + 1] - X0) / C - 0.5));
          for (let i = i0; i <= i1; i++) wet[j * NX + i] = 1;
        }
      }
    }
    // distancia a la orilla (en celdas)
    const NN = NX * NZ, ds = new Int16Array(NN).fill(-1), q = new Int32Array(NN);
    let qt = 0;
    for (let k = 0; k < NN; k++) if (!wet[k]) { ds[k] = 0; q[qt++] = k; }
    for (let h = 0; h < qt; h++) {
      const k = q[h], i = k % NX, j = (k - i) / NX, d1 = ds[k] + 1;
      if (i + 1 < NX && ds[k + 1] < 0) { ds[k + 1] = d1; q[qt++] = k + 1; }
      if (i > 0 && ds[k - 1] < 0) { ds[k - 1] = d1; q[qt++] = k - 1; }
      if (j + 1 < NZ && ds[k + NX] < 0) { ds[k + NX] = d1; q[qt++] = k + NX; }
      if (j > 0 && ds[k - NX] < 0) { ds[k - NX] = d1; q[qt++] = k - NX; }
    }
    // celda de partida: la más cercana a la boca con al menos 2 celdas de agua alrededor
    let start = -1, bd = Infinity;
    for (let k = 0; k < NN; k++) {
      if (ds[k] < 2) continue;
      const i = k % NX, j = (k - i) / NX, d = Math.hypot(X0 + (i + 0.5) * C - sx, Z0 + (j + 0.5) * C - sz);
      if (d < bd) { bd = d; start = k; }
    }
    if (start < 0 || bd > 150) { S.notes.push('sin agua para la ruta de los yates'); return null; }
    // Dijkstra con costo mayor cerca de la orilla (los yates van por el centro del canal); montículo en arreglos planos
    const dist = new Float64Array(NN).fill(Infinity), prev = new Int32Array(NN).fill(-1);
    let hk = new Int32Array(1 << 16), hd = new Float64Array(1 << 16), hn = 0;
    const push = (k, d) => {
      if (hn === hk.length) { const k2 = new Int32Array(hn * 2), d2 = new Float64Array(hn * 2); k2.set(hk); d2.set(hd); hk = k2; hd = d2; }
      let i = hn++;
      while (i) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hk[i] = hk[p]; hd[i] = hd[p]; i = p; }
      hk[i] = k; hd[i] = d;
    };
    let popK = 0, popD = 0;
    const pop = () => {
      popK = hk[0]; popD = hd[0];
      const lk = hk[--hn], ld = hd[hn];
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        if (l >= hn) break;
        const m = l + 1 < hn && hd[l + 1] < hd[l] ? l + 1 : l;
        if (hd[m] >= ld) break;
        hk[i] = hk[m]; hd[i] = hd[m]; i = m;
      }
      hk[i] = lk; hd[i] = ld;
    };
    const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
    dist[start] = 0; push(start, 0);
    const si = start % NX, sj = (start - si) / NX;
    while (hn) {
      pop();
      const k = popK, d = popD;
      if (d > dist[k]) continue;
      const i = k % NX, j = (k - i) / NX;
      for (let n = 0; n < 8; n++) {
        const ii = i + DI[n], jj = j + DJ[n];
        if (ii < 0 || jj < 0 || ii >= NX || jj >= NZ) continue;
        const kk = jj * NX + ii;
        if (ds[kk] < 2) continue;
        const nd = d + DC[n] * (1 + 6 / Math.min(ds[kk], 8));
        if (nd < dist[kk]) { dist[kk] = nd; prev[kk] = k; push(kk, nd); }
      }
    }
    // la meta: lo más lejos que se llega por el canal (a menos de 1.8 km de la boca, en agua ancha)
    let goal = -1, gd = 0;
    for (let k = 0; k < NN; k++) {
      if (!isFinite(dist[k]) || ds[k] < 4) continue;
      const i = k % NX, j = (k - i) / NX;
      if (Math.hypot(i - si, j - sj) * C > 1800) continue;
      if (dist[k] > gd) { gd = dist[k]; goal = k; }
    }
    if (goal < 0) { S.notes.push('sin canal para los yates'); return null; }
    const path = [];
    for (let k = goal; k >= 0; k = prev[k]) { const i = k % NX, j = (k - i) / NX; path.push([X0 + (i + 0.5) * C, Z0 + (j + 0.5) * C]); }
    path.reverse();
    // suavizado y un punto cada ~24 m
    let sm = path;
    for (let it = 0; it < 4; it++) sm = sm.map((p, i) => (i === 0 || i === sm.length - 1 ? p : [(sm[i - 1][0] + p[0] * 2 + sm[i + 1][0]) / 4, (sm[i - 1][1] + p[1] * 2 + sm[i + 1][1]) / 4]));
    const out = [sm[0]];
    let acc = 0;
    for (let i = 1; i < sm.length; i++) {
      acc += Math.hypot(sm[i][0] - sm[i - 1][0], sm[i][1] - sm[i - 1][1]);
      if (acc >= 24 || i === sm.length - 1) { out.push(sm[i]); acc = 0; }
    }
    let L = 0;
    for (let i = 1; i < out.length; i++) L += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
    S.routeLen = Math.round(L);
    return flat(out);
  }

  // ---------- Panteón Metropolitano ----------
  put('panteon', byId(431065000) || named(/Pante[oó]n Metropolitano/i, (t) => t.landuse === 'cemetery'), { road: /Perimetral/i, hide: true });
  // ---------- Terminal Terrestre Municipal Costa ----------
  put('terminal', byId(1447199132) || named(/Terminal Terrestre Municipal - Costa/i), { road: /Perimetral/i, hide: true });

  // ---------- Cerro Azul: la cima y sus antenas ----------
  {
    const [x0, z0] = P(-2.1600, -79.9650), [x1, z1] = P(-2.1780, -79.9440);
    const ant = [];
    for (const n of nodes.values()) {
      if (!n.tags || n.tags.man_made !== 'tower' && n.tags.man_made !== 'mast' && n.tags.man_made !== 'communications_tower') continue;
      const [x, z] = P(n.lat, n.lon);
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      if (ant.some(([a, b]) => Math.hypot(a - x, b - z) < 7)) continue;
      ant.push([r1(x), r1(z)]);
    }
    const peak = [...nodes.values()].find((n) => n.tags && n.tags.natural === 'peak' && /Cerro Azul/i.test(n.tags.name || ''));
    S.cerroazul = { peak: peak ? P(peak.lat, peak.lon).map(r1) : P(-2.1656, -79.9576).map(r1), ant: ant.flat() };
    if (!ant.length) S.notes.push('Cerro Azul sin antenas en OSM');
  }

  // ---------- explanada del terminal (build-terrain.mjs) ----------
  // el modelo de elevación es anterior al terminal: el cerro que se cortó para hacerlo sigue ahí.
  // Se aplana todo su contorno a la altura de su centro.
  S.pads = [];
  if (S.terminal) {
    const ring = S.terminal, n = ring.length / 2;
    let best = null;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = Math.atan2(ring[j * 2 + 1] - ring[i * 2 + 1], ring[j * 2] - ring[i * 2]);
      const ux = Math.cos(a), uz = Math.sin(a);
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (let k = 0; k < n; k++) { const u = ring[k * 2] * ux + ring[k * 2 + 1] * uz, v = -ring[k * 2] * uz + ring[k * 2 + 1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const ar = (u1 - u0) * (v1 - v0);
      if (!best || ar < best.ar) { const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; best = { ar, cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, ux, uz, hl: (u1 - u0) / 2 + 2, hw: (v1 - v0) / 2 + 2 }; }
    }
    S.pads.push({ cx: r1(best.cx), cz: r1(best.cz), ux: +best.ux.toFixed(4), uz: +best.uz.toFixed(4), hl: r1(best.hl), hw: r1(best.hw), low: true });
  }

  // ---------- puntos para ?en= ----------
  const spot = (k, lat, lon) => { const [x, z] = P(lat, lon); S.spots[k] = { x: r1(x), z: r1(z) }; };
  spot('viaalacosta', -2.1846, -79.9700);
  // Puerto Hondo (km 17) lo pone pipeline/costa2.mjs, en el pueblo
  return S;
}
