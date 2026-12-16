// El oeste de Guayaquil: contornos de OpenStreetMap para los lugares hechos a mano en src/oeste.js
// (Estadio Monumental con el Paseo de Glorias, Ciudad Deportiva Carlos Pérez Perasso, el consulado de
// Estados Unidos que en Guayaquil llaman «la embajada», la Universidad Católica, las iglesias de San Pedro
// y de El Paraíso, el mirador del Cerro Paraíso en Bellavista, la central térmica de El Salitral, las bocas
// de los túneles de San Eduardo y las cabeceras de los puentes de la 17 y El Velero).
// Lo llama build-chunks.mjs y devuelve places.west.
export function west({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { hide: [], front: {}, notes: [] };
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const named = (re, extra = () => true) => { const w = all.find((w) => re.test(w.tags.name || '') && extra(w.tags)); return w ? wayRing(w) : null; };
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length]; a += x1 * z2 - x2 * z1; } return Math.abs(a / 2); };
  const R2 = (v) => Math.round(v * 100) / 100;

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
  const pt = (lat, lon) => { const [x, z] = proj(lat, lon); return { x: r1(x), z: r1(z) }; };
  const nodeNamed = (re) => [...nodes.values()].find((n) => n.tags && re.test(n.tags.name || ''));

  // ---------- Estadio Monumental (Isidro Romero Carbo) ----------
  put('monumental', byId(35402805) || named(/Estadio Monumental/i, (t) => t.leisure === 'stadium'));
  {
    const g = nodeNamed(/Paseo de Glorias/i);
    S.glorias = g ? pt(g.lat, g.lon) : pt(-2.18587, -79.92327);
  }

  // ---------- Ciudad Deportiva Carlos Pérez Perasso ----------
  {
    const r = put('deportiva', byId(75368397) || named(/Ciudad Deportiva Carlos P/i));
    if (r) {
      // canchas de OSM dentro del predio
      S.deportivaPitches = all.filter((w) => w.tags.leisure === 'pitch').map(wayRing)
        .filter((p) => { const [x, z] = centroid(p); return pointInRing(x, z, r) && area(p) > 1500; }).map(flat);
    }
  }

  // ---------- la «embajada»: Consulado General de Estados Unidos ----------
  {
    let r = byId(284531465) || named(/Embajada de los Estados Unidos|Consulado General de (los )?Estados Unidos/i);
    if (!r) {
      // sin el contorno del predio: rectángulo junto a su parqueadero, sobre la Av. Rodríguez Bonín (aproximado)
      const c = proj(-2.19149, -79.93906);
      const s = 45;
      r = [[c[0] - s, c[1] - s], [c[0] + s, c[1] - s], [c[0] + s, c[1] + s], [c[0] - s, c[1] + s]];
      S.notes.push('embajada: predio aproximado');
      S.embajadaAprox = 1;
    }
    put('embajada', r);
  }

  // ---------- Universidad Católica de Santiago de Guayaquil ----------
  {
    const r = byId(47030987) || named(/Universidad Cat[oó]lica de Santiago/i, (t) => t.amenity === 'university');
    if (r) { S.ucsg = flat(r); front('ucsg', r); }
    else S.notes.push('sin contorno: ucsg');
  }

  // ---------- iglesias de San Pedro y de El Paraíso ----------
  put('sanpedro', byId(603449069) || named(/^San Pedro$/, (t) => t.building === 'church'));
  put('paraiso', byId(434492071) || named(/Santa Mar[ií]a del Para[ií]so/i));

  // ---------- mirador del Cerro Paraíso, en Bellavista ----------
  put('mirador', byId(579318874) || named(/Mirador .?Cerro Para[ií]so/i), { hide: false });

  // ---------- El Salitral: central térmica Gonzalo Cevallos y la planta vecina ----------
  {
    const r = byId(232634477) || named(/Central Termoel[eé]ctrica/i);
    if (r) { S.salitral = flat(r); front('salitral', r); }
    else S.notes.push('sin contorno: salitral');
    const gen = byId(232634478);
    if (gen) { S.salitralGen = flat(gen); hideIn(gen); }
    const plants = [1447184599, 1447184600, 1447184601].map(byId).filter(Boolean);
    S.salitralPlants = plants.map((p) => { hideIn(p); return flat(p); });
    const sub = byId(232634483);
    if (sub) S.salitralSub = flat(sub);
  }

  // ---------- túneles de San Eduardo: bocas ----------
  {
    const tw = [...ways.values()].filter((w) => w.tags && w.tags.tunnel && w.tags.tunnel !== 'no' && /T[uú]nel San Eduardo/i.test(w.tags.name || '') && w.nodes);
    const mouths = [];
    for (const w of tw) {
      const p = w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => proj(n.lat, n.lon));
      if (p.length < 2) continue;
      const lanes = parseInt(w.tags.lanes, 10) || 3;
      for (const [a, b] of [[p[0], p[1]], [p[p.length - 1], p[p.length - 2]]]) {
        const dx = a[0] - b[0], dz = a[1] - b[1], L = Math.hypot(dx, dz) || 1;
        mouths.push({ x: r1(a[0]), z: r1(a[1]), ox: R2(dx / L), oz: R2(dz / L), w: lanes * 3.5 + 1 });
      }
    }
    // las bocas de las dos galerías van juntas: una portada por lado
    const groups = [];
    for (const m of mouths) {
      const g = groups.find((q) => Math.hypot(q.x - m.x, q.z - m.z) < 45 && q.ox * m.ox + q.oz * m.oz > 0.5);
      if (g) g.list.push(m); else groups.push({ x: m.x, z: m.z, ox: m.ox, oz: m.oz, list: [m] });
    }
    S.tunnelMouths = groups.map((g) => {
      const n = g.list.length;
      const x = g.list.reduce((s, m) => s + m.x, 0) / n, z = g.list.reduce((s, m) => s + m.z, 0) / n;
      const ox = g.list.reduce((s, m) => s + m.ox, 0), oz = g.list.reduce((s, m) => s + m.oz, 0), L = Math.hypot(ox, oz) || 1;
      // ancho: de borde a borde de las galerías, medido de lado
      const tx = -oz / L, tz = ox / L;
      let lo = Infinity, hi = -Infinity;
      for (const m of g.list) { const u = (m.x - x) * tx + (m.z - z) * tz; lo = Math.min(lo, u - m.w / 2); hi = Math.max(hi, u + m.w / 2); }
      const mid = (lo + hi) / 2;
      // galerías: desplazamiento de lado (desde el centro de la portada) y ancho
      const gal = g.list.map((m) => [r1((m.x - x) * tx + (m.z - z) * tz - mid), r1(m.w)]).sort((a, b) => a[0] - b[0]);
      return { x: r1(x + tx * mid), z: r1(z + tz * mid), ox: R2(ox / L), oz: R2(oz / L), w: r1(hi - lo), g: gal };
    });
    if (!S.tunnelMouths.length) S.notes.push('sin túneles de San Eduardo');
  }

  // ---------- puentes de la 17 y El Velero: cabeceras ----------
  {
    S.bridges = [];
    for (const [key, re] of [['p17', /^Puente de la 17$/i], ['velero', /^Puente del Velero$/i]]) {
      for (const w of [...ways.values()].filter((w) => w.tags && w.tags.highway && w.tags.bridge && w.tags.bridge !== 'no' && re.test(w.tags.name || '') && w.nodes)) {
        const p = w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => proj(n.lat, n.lon));
        if (p.length < 2) continue;
        const lanes = parseInt(w.tags.lanes, 10) || 2;
        S.bridges.push({ k: key, w: lanes * 3.5, p: flat(p.map((q) => [r1(q[0]), r1(q[1])])) });
      }
    }
  }

  // ---------- puntos de los barrios para ?en= ----------
  S.spots = {
    barriosaneduardo: pt(-2.18650, -79.92979), bellavista: pt(-2.18325, -79.91199), sanpedro: pt(-2.18569, -79.90526),
    elparaiso: pt(-2.16940, -79.92252), barcelona: pt(-2.18870, -79.91700), ferroviaria: pt(-2.18730, -79.90242),
  };

  S.hide = [...new Set(S.hide.map((p) => p.join(',')))].map((s) => s.split(',').map(Number));
  // explanadas para el relieve (build-terrain.mjs): el Monumental y las canchas de la Ciudad Deportiva
  // quedan planos aunque el cerro San Eduardo los alcance
  const pad = (ring, m = 2, low = false) => {
    if (!ring) return;
    const n = ring.length / 2;
    let best = null;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = Math.atan2(ring[j * 2 + 1] - ring[i * 2 + 1], ring[j * 2] - ring[i * 2]);
      const ux = Math.cos(a), uz = Math.sin(a);
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (let k = 0; k < n; k++) { const u = ring[k * 2] * ux + ring[k * 2 + 1] * uz, v = -ring[k * 2] * uz + ring[k * 2 + 1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const ar = (u1 - u0) * (v1 - v0);
      if (!best || ar < best.ar) { const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; best = { ar, cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, ux, uz, hl: (u1 - u0) / 2 + m, hw: (v1 - v0) / 2 + m }; }
    }
    S.pads.push({ cx: r1(best.cx), cz: r1(best.cz), ux: +best.ux.toFixed(4), uz: +best.uz.toFixed(4), hl: r1(best.hl), hw: r1(best.hw), ...(low ? { low: true } : {}) });
  };
  S.pads = [];
  pad(S.monumental, 4, true); // a la altura de la cancha (Av. Barcelona), no a la media
  for (const p of S.deportivaPitches || []) pad(p, 3);
  return S;
}
