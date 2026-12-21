// El norte de Samborondón hasta los límites del mapa: la vía a Salitre hasta Málaga, la vía Samborondón con la ECOTEC
// hasta el redondel y el peaje de Samborondón, y la vía al PAN con el Puente Alterno Norte y su peaje. Las
// urbanizaciones de esa zona (con muro, portadas y garita) las arma pipeline/mocoli.mjs (MOCOLI_ZONES); aquí va lo
// demás, todo buscado en OpenStreetMap por id o por etiqueta: los dos peajes (carriles, cubierta y casetas), el
// redondel con su letrero, el puente, la ECOTEC, el CC Plaza Málaga, los parqueaderos con sus carros y los lugares
// conocidos para el aviso y ?en=. Lo que OSM no trae no se inventa: queda en notes; lo dibujado a mano va en aprox.
// Lo llama build-chunks.mjs al final (places.sambonorte); src/sambonorte.js lo dibuja.

// la zona (lat/lon), la misma que las cajas nuevas de KEEP en config.mjs
export const SN_ZONES = [
  { south: -2.0630, west: -79.8690, north: -2.0175, east: -79.8520 },
  { south: -2.0200, west: -79.8780, north: -2.0175, east: -79.8690 },
  { south: -2.0630, west: -79.8520, north: -2.0300, east: -79.8240 },
  { south: -2.0500, west: -79.8240, north: -2.0380, east: -79.7930 },
  // el lado oeste de la vía a Salitre (La Aurora), que ya estaba en el mapa sin sus lugares
  { south: -2.0630, west: -79.8800, north: -2.0200, east: -79.8690 },
];
// la cubierta del peaje de Samborondón es un edificio en OSM (layer 1) sobre los carriles: no se levanta como edificio
// (build-chunks), la dibuja src/sambonorte.js
export const SN_SKIP_BUILDINGS = new Set([1456994351]);

// lugares conocidos: id de OSM → clave (sin el punto de llegada no se pone el aviso)
const LUGARES = {
  466551150: 'ecotec', 1524714770: 'plazamalaga', 1580744944: 'mcdonalds', 1524505998: 'primaxecotec',
  1524506000: 'primaxsalitre', 1379525106: 'primaxsannicolas', 1456991222: 'primaxaurora', 1524577503: 'tuti',
  1565055094: 'tutiaurora', 1524577505: 'disensa', 1524506010: 'atvs', 1524711213: 'klinic', 47586060: 'montetabor',
  1456994352: 'thomasmore', 1565053301: 'innova', 1565053305: 'navalnorte', 1524711204: 'santotomas',
  1524506012: 'alianza', 1524635292: 'crazypark', 1524714768: 'carvis', 1524711216: 'minicomisariato',
  1560652304: 'calcuta', 728210712: 'clubarmada', 47574724: 'delta', 1379456899: 'jacaranda', 1524635297: 'dinatek',
  1067804816: 'equus', 431098022: 'bomberossamborondon', 431218721: 'municipiosamborondon',
};
const LUGAR_NODES = { 13896475935: 'campamentopan', 13897142488: 'cristorey', 5862649787: 'santamartha' };

export function sambonorte({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { notes: [], aprox: [], hide: [], peajes: [], parking: [], lugares: {}, spots: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const ZB = SN_ZONES.map((b) => { const [x0, z0] = proj(b.north, b.west), [x1, z1] = proj(b.south, b.east); return { x0, z0, x1, z1 }; });
  const inZ = (x, z) => ZB.some((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const ringOf = (id) => { const w = ways.get(id); if (!w || !closed(w)) return null; const r = wayRing(w); return r && r.length > 2 ? r : null; };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const near = roadSegs.filter((s) => s.drive && inZ((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2));
  const MAJOR = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
  const nearRoad = (cx, cz, maxD = 300, test = () => true) => {
    let best = null;
    for (const s of near) {
      if (s.bridge || !test(s)) continue;
      if (Math.abs(s.a[0] - cx) > maxD + 300 || Math.abs(s.a[1] - cz) > maxD + 300) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (d <= maxD && (!best || d < best.d)) best = { d, px, pz, s };
    }
    return best;
  };
  // los edificios de OSM de la zona (para no poner carros ni letreros encima)
  const osmB = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    if (b.g) continue;
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (!inZ(x / n, z / n)) continue;
    const ring = []; for (let i = 0; i < b.p.length; i += 2) ring.push([b.p[i], b.p[i + 1]]);
    osmB.push({ x: x / n, z: z / n, r: ring });
  }
  const fillB = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    if (!b.g) continue;
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (inZ(x / n, z / n)) fillB.push({ x: x / n, z: z / n });
  }
  const hidden = new Set();
  const hideIn = (r, pad = 0) => {
    for (const o of fillB) {
      if (!pointInRing(o.x, o.z, r) && !(pad && r.some(([x, z]) => Math.hypot(x - o.x, z - o.z) < pad))) continue;
      const k = r1(o.x) + ',' + r1(o.z);
      if (hidden.has(k)) continue;
      hidden.add(k); S.hide.push([r1(o.x), r1(o.z)]);
    }
  };
  const inOsmB = (x, z, pad = 1.5) => osmB.some((o) => Math.abs(o.x - x) < 80 && Math.abs(o.z - z) < 80 && (pointInRing(x, z, o.r) || o.r.some(([a, b]) => Math.hypot(a - x, b - z) < pad)));
  const onRoad = (x, z, pad = 1.2) => near.some((s) => Math.abs(s.a[0] - x) < 200 && Math.abs(s.a[1] - z) < 200 && segDist(x, z, s)[0] < s.w / 2 + pad);

  // ---------- los peajes: los carriles que cruzan la línea de las casetas ----------
  const PEAJES = [
    { key: 'peajesamborondon', at: [-2.0362, -79.8276], ids: [1456994351], label: 'PEAJE SAMBORONDÓN' },
    { key: 'peajepan', at: [-2.0463, -79.7972], ids: [], label: 'PEAJE P.A.N.' },
  ];
  for (const D of PEAJES) {
    const [ax, az] = proj(...D.at);
    const toll = [
      ...[...nodes.values()].filter((q) => q.tags && q.tags.barrier === 'toll_booth').map((q) => proj(q.lat, q.lon)),
      ...D.ids.map(ringOf).filter(Boolean).map((r) => centroid(r)),
    ].filter(([x, z]) => Math.hypot(x - ax, z - az) < 150);
    let tx = ax, tz = az;
    if (toll.length) { tx = toll.reduce((s, p) => s + p[0], 0) / toll.length; tz = toll.reduce((s, p) => s + p[1], 0) / toll.length; }
    else S.aprox.push(D.key + ': sin casetas en OSM');
    const lanes = near.filter((s) => MAJOR.has(s.type) && !s.bridge && segDist(tx, tz, s)[0] < 60);
    if (!lanes.length) { S.notes.push(D.key + ': sin carriles cerca de las casetas'); continue; }
    let ux = 0, uz = 0;
    for (const s of lanes) { let dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1]; if (dx * ux + dz * uz < 0) { dx = -dx; dz = -dz; } ux += dx; uz += dz; }
    const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
    const nx = -uz, nz = ux;
    const cut = [];
    for (const s of lanes) {
      const ua = (s.a[0] - tx) * ux + (s.a[1] - tz) * uz, ub = (s.b[0] - tx) * ux + (s.b[1] - tz) * uz;
      if ((ua > 0) === (ub > 0) && Math.min(Math.abs(ua), Math.abs(ub)) > 1) continue;
      const t = Math.abs(ub - ua) < 1e-6 ? 0.5 : -ua / (ub - ua);
      const px = s.a[0] + (s.b[0] - s.a[0]) * t, pz = s.a[1] + (s.b[1] - s.a[1]) * t;
      cut.push({ v: (px - tx) * nx + (pz - tz) * nz, w: s.w });
    }
    cut.sort((a, b) => a.v - b.v);
    const lv = [];
    for (const c of cut) if (!lv.length || c.v - lv[lv.length - 1].v > 2.4) lv.push(c);
    if (!lv.length) { S.notes.push(D.key + ': ningún carril cruza la línea de las casetas'); continue; }
    // con una sola calzada en OSM, la plaza de cobro tiene al menos dos carriles por sentido (aproximado)
    let v0 = lv[0].v - lv[0].w / 2 - 2, v1 = lv[lv.length - 1].v + lv[lv.length - 1].w / 2 + 2;
    const L = lv.map((c) => c.v);
    if (lv.length === 1) { L.splice(0, 1, lv[0].v - lv[0].w / 4, lv[0].v + lv[0].w / 4); S.aprox.push(D.key + ': carriles de cobro'); }
    // la cubierta centrada sobre el punto de las casetas, a lo largo de la vía
    S.peajes.push({ key: D.key, label: D.label, x: r1(tx), z: r1(tz), ux: +ux.toFixed(4), uz: +uz.toFixed(4), v0: r1(v0), v1: r1(v1), lanes: L.map(r1) });
    // el punto de partida: 70 m antes de la cubierta, a la orilla de la calzada
    S.spots[D.key] = [r1(tx - ux * 70 + nx * (v0 - 6)), r1(tz - uz * 70 + nz * (v0 - 6))];
    hideIn([[tx - ux * 20 + nx * (v0 - 8), tz - uz * 20 + nz * (v0 - 8)], [tx + ux * 20 + nx * (v0 - 8), tz + uz * 20 + nz * (v0 - 8)], [tx + ux * 20 + nx * (v1 + 8), tz + uz * 20 + nz * (v1 + 8)], [tx - ux * 20 + nx * (v1 + 8), tz - uz * 20 + nz * (v1 + 8)]]);
  }

  // ---------- el Redondel de Samborondón: la isla central con el letrero ----------
  {
    const w = ways.get(45754919) || all.find((q) => q.tags.junction === 'roundabout' && /Redondel Samborond/i.test(q.tags.name || ''));
    const r = w && closed(w) ? wayRing(w) : null;
    if (r) {
      const [x, z] = centroid(r);
      let rr = Infinity; for (const [px, pz] of r) rr = Math.min(rr, Math.hypot(px - x, pz - z));
      S.redondel = { c: [r1(x), r1(z)], r: r1(Math.max(5, rr - 6)) };
      const b = nearRoad(x, z, 400, (s) => s.name && !/Redondel/i.test(s.name) && MAJOR.has(s.type) && Math.hypot((s.a[0] + s.b[0]) / 2 - x, (s.a[1] + s.b[1]) / 2 - z) > rr + 20);
      S.spots.redondelsamborondon = b ? [r1(b.px), r1(b.pz)] : [r1(x + rr + 15), r1(z)];
    } else S.notes.push('Redondel de Samborondón: no está en OSM');
  }

  // ---------- el Puente Alterno Norte sobre el Babahoyo ----------
  {
    const deck = [...ways.values()].filter((w) => w.tags && w.tags.bridge && w.tags.bridge !== 'no' && w.tags.highway && /Puente Alterno Norte/i.test(w.tags['bridge:name'] || w.tags.name || ''));
    const pts = [];
    for (const w of deck) for (const id of w.nodes) { const n = nodes.get(id); if (n) pts.push(proj(n.lat, n.lon)); }
    if (pts.length >= 2) {
      // de oeste (Samborondón) a este (Yaguachi)
      pts.sort((p, q) => p[0] - q[0]);
      const [wx, wz] = pts[0], [ex, ez] = pts[pts.length - 1], L = Math.hypot(ex - wx, ez - wz) || 1;
      const out = ways.get(853020212);
      S.pan = { a: [r1(wx), r1(wz)], b: [r1(ex), r1(ez)], d: [R2((ex - wx) / L), R2((ez - wz) / L)], L: Math.round(L), arch: out && out.tags && out.tags['bridge:structure'] === 'arch' ? 1 : 0 };
      S.spots.puentealternonorte = [r1(wx - ((ex - wx) / L) * 40), r1(wz - ((ez - wz) / L) * 40)];
    } else S.notes.push('Puente Alterno Norte: no está en OSM');
  }

  // ---------- la ECOTEC: el campus con su portada y su parqueadero ----------
  {
    const r = ringOf(466551150);
    if (r) {
      const [cx, cz] = centroid(r);
      const b = nearRoad(cx, cz, 400, (s) => MAJOR.has(s.type) || /ECOTEC/i.test(s.name));
      // la portada: donde la vía principal del campus sale a la calle (o el punto del borde más cercano a la vía)
      let gate = null;
      for (const s of near) {
        if (!/ECOTEC/i.test(s.name)) continue;
        for (const p of [s.a, s.b]) {
          const inside = pointInRing(p[0], p[1], r);
          const nb = nearRoad(p[0], p[1], 30, (q) => q !== s && !/ECOTEC/i.test(q.name) && MAJOR.has(q.type));
          if (nb && (!gate || nb.d < gate.d)) gate = { d: nb.d, x: p[0], z: p[1], inside };
        }
      }
      const gx = gate ? gate.x : b ? b.px : cx, gz = gate ? gate.z : b ? b.pz : cz;
      const ox = cx - gx, oz = cz - gz, ol = Math.hypot(ox, oz) || 1;
      S.ecotec = { p: flat(r), c: [r1(cx), r1(cz)], g: [r1(gx), r1(gz)], o: [R2(ox / ol), R2(oz / ol)] };
      S.spots.ecotec = [r1(gx - (ox / ol) * 18), r1(gz - (oz / ol) * 18)];
      if (!gate) S.aprox.push('ecotec: portada');
    } else S.notes.push('ECOTEC Samborondón: no está en OSM');
  }

  // ---------- el CC Plaza Málaga: el edificio de locales (si OSM no lo trae) y el parqueadero al frente ----------
  {
    const r = ringOf(1524714770);
    if (r) {
      const [cx, cz] = centroid(r);
      const inside = osmB.filter((o) => pointInRing(o.x, o.z, r) && area(o.r) > 80);
      const b = nearRoad(cx, cz, 300, (s) => MAJOR.has(s.type));
      const fx = b ? b.px - cx : 0, fz = b ? b.pz - cz : 1, fl = Math.hypot(fx, fz) || 1;
      S.malaga = { p: flat(r), c: [r1(cx), r1(cz)], f: [R2(fx / fl), R2(fz / fl)], osm: inside.length };
      hideIn(r);
      S.spots.plazamalaga = b ? [r1(cx + (fx / fl) * Math.max(10, b.d - 12)), r1(cz + (fz / fl) * Math.max(10, b.d - 12))] : [r1(cx), r1(cz)];
      if (!inside.length) S.aprox.push('Plaza Málaga: el edificio de locales');
    } else S.notes.push('CC Plaza Málaga: no está en OSM');
  }

  // ---------- los parqueaderos de OSM: filas de carros (de verdad, se pueden tomar) ----------
  for (const w of all) {
    if (w.tags.amenity !== 'parking' || (w.tags.parking && !/surface/.test(w.tags.parking))) continue;
    const r = wayRing(w);
    if (!r || r.length < 3) continue;
    const [cx, cz] = centroid(r);
    if (!inZ(cx, cz)) continue;
    const a = area(r);
    if (a < 250) continue;
    // a lo largo del lado más largo
    let best = 0, ux = 1, uz = 0;
    for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; ux = (q[0] - p[0]) / L; uz = (q[1] - p[1]) / L; } }
    const vx = -uz, vz = ux;
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (const [x, z] of r) { const u = (x - cx) * ux + (z - cz) * uz, v = (x - cx) * vx + (z - cz) * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, v); w1 = Math.max(w1, v); }
    const slots = [];
    // filas de puestos de 2,6 m de ancho y 5,2 de fondo, con 6 m de pasillo cada dos filas
    for (let v = w0 + 3, row = 0; v < w1 - 2.6; v += row % 2 ? 11.2 : 5.2, row++) {
      for (let u = u0 + 2; u < u1 - 1.3; u += 2.6) {
        const x = cx + ux * u + vx * v, z = cz + uz * u + vz * v;
        const corners = [[-1.1, -2.2], [1.1, -2.2], [1.1, 2.2], [-1.1, 2.2]].map(([du, dv]) => [x + ux * du + vx * dv, z + uz * du + vz * dv]);
        if (!corners.every(([a1, b1]) => pointInRing(a1, b1, r))) continue;
        if (inOsmB(x, z, 2) || onRoad(x, z, 1.5)) continue;
        slots.push([r1(x), r1(z)]);
      }
    }
    if (!slots.length) continue;
    hideIn(r);
    S.parking.push({ id: w.id, a: R2(Math.atan2(vz, vx)), s: slots });
  }

  // ---------- lugares conocidos: centro y punto de llegada sobre la calle ----------
  const place = (key, cx, cz, n) => {
    const b = nearRoad(cx, cz, 250);
    const d = b ? Math.max(0, b.d - (b.s.w / 2 + 3)) : 0, l = b ? b.d || 1 : 1;
    S.lugares[key] = { c: [r1(cx), r1(cz)], n, at: b ? [r1(cx + ((b.px - cx) / l) * d), r1(cz + ((b.pz - cz) / l) * d)] : [r1(cx), r1(cz)] };
  };
  for (const [id, key] of Object.entries(LUGARES)) {
    const w = ways.get(+id);
    const r = w && closed(w) ? wayRing(w) : null;
    if (!r) { S.notes.push(`${key}: no está en OSM`); continue; }
    const [cx, cz] = centroid(r);
    place(key, cx, cz, w.tags.name || '');
  }
  for (const [id, key] of Object.entries(LUGAR_NODES)) {
    const n = nodes.get(+id);
    if (!n) { S.notes.push(`${key}: no está en OSM`); continue; }
    const [x, z] = proj(n.lat, n.lon);
    place(key, x, z, (n.tags && n.tags.name) || '');
  }
  // la vía a Salitre y Barranca: un punto sobre cada una, a la altura de Málaga y del pueblo
  for (const [key, re, at] of [['viaasalitre', /V[ií]a a Salitre/i, [-2.0330, -79.8670]], ['barranca', /V[ií]a Barranca/i, [-2.0540, -79.8370]], ['viaalpan', /V[ií]a al PAN/i, [-2.0410, -79.8200]]]) {
    const [x, z] = proj(...at);
    const b = nearRoad(x, z, 500, (s) => re.test(s.name));
    if (b) S.spots[key] = [r1(b.px), r1(b.pz)]; else S.notes.push(`${key}: sin calle con ese nombre`);
  }
  return S;
}
