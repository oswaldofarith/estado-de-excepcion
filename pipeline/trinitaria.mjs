// Las Malvinas, la Isla Trinitaria y la Perimetral sur: contornos y puntos de OpenStreetMap para los lugares
// hechos a mano en src/trinitaria.js (la piscina de la Coviem, el Complejo Náutico 4 Mosqueteros, el Mercado
// Huancavilca, Fertisa, el Parque Viernes Santo, el Parque Ecológico y el muelle de la Isla Trinitaria, el
// Terminal Tres Bocas de Petroecuador, el puente de la Perimetral sobre el estero y el intercambiador de la
// Vía a la Costa). Los patios y muelles del Terminal Portuario de Guayaquil (el Trinipuerto) van en south3.mjs.
// También arma el bosque de manglar alrededor de la Perimetral (mangroveMask).
// Lo llama build-chunks.mjs y devuelve places.trinitaria.
export function trinitaria({ ways, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { hide: [], front: {}, notes: [], aprox: [], spots: {}, pts: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const named = (re, extra = () => true) => { const w = all.find((w) => re.test(w.tags.name || '') && extra(w.tags)); return w ? wayRing(w) : null; };

  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n });
  }
  const hideIn = (r, pad = 0) => {
    if (!r) return;
    const [cx, cz] = centroid(r);
    for (const o of blds) {
      if (Math.abs(o.x - cx) > 400 || Math.abs(o.z - cz) > 400) continue;
      if (pointInRing(o.x, o.z, r) || (pad && r.some(([x, z]) => Math.hypot(x - o.x, z - o.z) < pad))) S.hide.push([r1(o.x), r1(o.z)]);
    }
  };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const nearRoad = (cx, cz, re, maxD = 400, ok = () => true) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || !ok(s)) continue;
      if (re && !re.test(s.name)) continue;
      if (Math.abs(s.a[0] - cx) > maxD || Math.abs(s.a[1] - cz) > maxD) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (!best || d < best.d) best = { d, px, pz, s };
    }
    return best;
  };
  const front = (key, r, re) => {
    const [cx, cz] = centroid(r);
    const best = (re && nearRoad(cx, cz, re)) || nearRoad(cx, cz);
    if (best) { const fx = best.px - cx, fz = best.pz - cz, l = Math.hypot(fx, fz) || 1; S.front[key] = [R2(fx / l), R2(fz / l)]; }
    return best;
  };
  const put = (key, r, opts = {}) => {
    if (!r) { S.notes.push('sin contorno: ' + key); return null; }
    S[key] = flat(r);
    if (opts.front !== false) front(key, r, opts.road);
    if (opts.hide) hideIn(r, opts.pad || 0);
    return r;
  };
  // punto de partida: sobre la calzada más cercana, a un lado del centro de la calle
  const spot = (keys, x, z, re, maxD = 300) => {
    const b = (re && nearRoad(x, z, re, maxD)) || nearRoad(x, z, null, maxD);
    if (!b) { S.notes.push('sin calle: ' + keys[0]); return null; }
    const s = b.s, dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz) || 1;
    // al lado derecho de la calzada, mirando hacia el lugar
    let nx = -dz / l, nz = dx / l;
    if ((x - b.px) * nx + (z - b.pz) * nz < 0) { nx = -nx; nz = -nz; }
    const off = Math.min(s.w / 2 - 1.5, 3);
    const p = { x: r1(b.px + nx * off), z: r1(b.pz + nz * off) };
    for (const k of keys) if (!S.spots[k]) S.spots[k] = p;
    return p;
  };
  // cartel a la orilla de la calle más cercana, mirando hacia la calzada: [x, z, nx, nz]
  S.signs = {};
  const roadSign = (key, x, z, re, maxD = 300) => {
    const b = (re && nearRoad(x, z, re, maxD)) || nearRoad(x, z, null, maxD);
    if (!b) { S.notes.push('sin calle para el cartel: ' + key); return null; }
    const s = b.s, dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz) || 1;
    let nx = -dz / l, nz = dx / l;
    if ((x - b.px) * nx + (z - b.pz) * nz < 0) { nx = -nx; nz = -nz; }
    const off = s.w / 2 + 3.5;
    S.signs[key] = [r1(b.px + nx * off), r1(b.pz + nz * off), R2(-nx), R2(-nz)];
    return S.signs[key];
  };
  const pt = (key, lat, lon) => { const [x, z] = proj(lat, lon); S.pts[key] = [r1(x), r1(z)]; return [x, z]; };

  // ---------- Las Malvinas (punto del barrio en OSM, nodo 13009403421) ----------
  {
    const [x, z] = pt('malvinas', -2.23530, -79.90710);
    spot(['malvinas', 'lasmalvinas'], x, z, /Malvinas/i);
    roadSign('malvinas', x, z, /Malvinas/i);
  }

  // ---------- la Coviem: la piscina (Parque Acuático Laguna del Sur) y la ciudadela ----------
  const coviem = put('coviem', byId(613152854) || named(/Laguna Del Sur/i, (t) => t.leisure === 'swimming_pool'), { road: /Jaramillo/i, hide: true, pad: 8 });
  put('ciudadelacoviem', byId(728194018) || named(/^Ciudadela Coviem$/i), { front: false });
  if (coviem) { const [x, z] = centroid(coviem); spot(['coviem', 'piscinacoviem', 'lagunadelsur'], x, z, /Jaramillo/i); }

  // ---------- Complejo Náutico 4 Mosqueteros del Guayas (la piscina olímpica techada) ----------
  const mosq = put('mosqueteros', byId(157026776) || named(/Mosqueteros/i, (t) => t.leisure === 'swimming_pool'), { road: /Jaramillo/i, hide: true, pad: 10 });
  if (mosq) { const [x, z] = centroid(mosq); spot(['mosqueteros', '4mosqueteros', 'cuatromosqueteros'], x, z, /Jaramillo/i); }

  // ---------- Mercado Municipal Huancavilca ----------
  const merc = put('mercado', byId(85848922) || named(/Huancavilca/i, (t) => t.landuse === 'commercial'), { hide: true });
  if (merc) { const [x, z] = centroid(merc); spot(['mercadohuancavilca', 'huancavilca'], x, z); }

  // ---------- Fertisa (el barrio; el terminal portuario de Fertisa está en sur3) ----------
  const fer = put('fertisa', byId(750929932) || named(/^Fertisa$/i, (t) => t.landuse === 'residential'), { front: false });
  if (fer) {
    const [x, z] = centroid(fer);
    spot(['barriofertisa', 'fertisabarrio'], x, z, null, 400);
    roadSign('fertisa', x, z, null, 400);
  }

  // ---------- Parque Viernes Santo: la piscina, las canchas y el muelle de canotaje ----------
  const vs = put('viernessanto', byId(85849898) || named(/Viernes Santo/i), { front: false });
  const vsPool = put('vsPool', byId(880321089), { front: false, hide: true, pad: 12 });
  if (vs) {
    const best = front('viernessanto', vs);
    pt('vsMuelle', -2.24500, -79.91150); // muelle y rampa de canotaje (OSM 1842981646, aprox.)
    const [cx, cz] = vsPool ? centroid(vsPool) : centroid(vs);
    spot(['viernessanto', 'parqueviernessanto', 'parqueacuatico'], cx, cz, null, 400);
    if (best) S.pts.vsGate = [r1(best.px), r1(best.pz)];
  }

  // ---------- Isla Trinitaria: el Parque Ecológico y el muelle ----------
  {
    const [x, z] = pt('ecotrini', -2.25430, -79.92030);
    spot(['trinitaria', 'islatrinitaria', 'parqueecologico'], x, z, null, 400);
    roadSign('ecotrini', x, z, null, 400);
    const [mx, mz] = pt('muelletrini', -2.25060, -79.91670);
    spot(['muelletrinitaria'], mx, mz, null, 300);
  }

  // ---------- Terminal Portuario de Guayaquil (TPG, el antiguo Trinipuerto) ----------
  const tpg = byId(1006788251) || named(/^TPG INARPI 1$/);
  if (tpg) {
    const b = front('tpg', tpg);
    S.tpg = flat(tpg);
    if (b) {
      S.pts.tpgGate = [r1(b.px), r1(b.pz)];
      const [cx, cz] = centroid(tpg);
      spot(['trinipuerto', 'tpg', 'terminalportuario'], b.px + (b.px - cx) * 0.1, b.pz + (b.pz - cz) * 0.1, null, 200);
    }
  } else S.notes.push('sin TPG');

  // ---------- Terminal Tres Bocas (Petroecuador): la estación de bombeo y el muelle ----------
  const tb = put('tresbocas', byId(1447184603) || named(/3 Bocas/i, (t) => t.landuse === 'industrial'), { hide: true, road: /Perimetral/i });
  if (tb) {
    const [x, z] = centroid(tb);
    spot(['tresbocas', '3bocas', 'terminaltresbocas'], x, z, null, 400);
    pt('tbMuelle', -2.23000, -79.95800); // Muelle 3 Bocas (nodos del ferry en OSM)
  }

  // ---------- la Perimetral: el puente sobre el estero y el intercambiador de la Vía a la Costa ----------
  {
    // el puente más largo de la Perimetral al oeste de la Trinitaria
    const [bx0] = proj(-2.24, -79.9650), [bx1] = proj(-2.24, -79.9400), [, bz0] = proj(-2.2165, -79.95), [, bz1] = proj(-2.2420, -79.95);
    const br = roadSegs.filter((s) => s.bridge && /Perimetral/i.test(s.name) && s.a[0] > bx0 && s.a[0] < bx1 && s.a[1] > bz0 && s.a[1] < bz1);
    if (br.length) {
      let best = br[0], bl = 0;
      for (const s of br) { const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); if (L > bl) { bl = L; best = s; } }
      S.pts.puente = [r1((best.a[0] + best.b[0]) / 2), r1((best.a[1] + best.b[1]) / 2)];
      // la entrada al puente, del lado de la Trinitaria
      const end = best.a[0] > best.b[0] ? best.a : best.b;
      const b = nearRoad(end[0] + 40, end[1], /Perimetral/i, 200);
      if (b) S.spots.puenteperimetral = { x: r1(b.px), z: r1(b.pz) };
    } else S.notes.push('sin puente de la Perimetral');
    // el manglar a la orilla de la Perimetral, entre el puente y Tres Bocas
    const [mx, mz] = proj(-2.23550, -79.95280);
    const m = nearRoad(mx, mz, /Perimetral/i, 500);
    if (m) roadSign('manglar', mx, mz, /Perimetral/i, 500);
    if (m) { S.pts.manglar = [r1(m.px), r1(m.pz)]; S.spots.manglar = { x: r1(m.px), z: r1(m.pz) }; S.spots.perimetralsur = S.spots.manglar; }
    // el intercambiador: la Perimetral cruza la Vía a la Costa (km 4,5)
    const [ix, iz] = proj(-2.18650, -79.95500);
    const ic = nearRoad(ix, iz, /Perimetral/i, 400);
    if (ic) { S.pts.intercambiador = [r1(ic.px), r1(ic.pz)]; S.spots.intercambiador = { x: r1(ic.px), z: r1(ic.pz) }; }
    else S.notes.push('sin intercambiador');
  }

  S.hide = [...new Set(S.hide.map((p) => p.join(',')))].map((s) => s.split(',').map(Number));
  return S;
}

// ---------- el bosque de manglar ----------
// Celdas de MG m dentro de los polígonos de manglar de OSM (natural=wetland, wetland=mangrove), en tierra libre
// (sin calles, edificios, áreas ni agua en la grilla de ocupación). Cada chunk guarda una máscara de 16×16 bits
// en base64; el juego pone en cada celda marcada un mangle con un desvío al azar (world.js).
export const MG = 12.5;
// fill: cajas donde OSM no trae el polígono del manglar pero la tierra libre lo es (la orilla de la Perimetral);
// ahí se salta lo que tenga uso propio (industrias, camaroneras, viviendas, comercios).
// island: { ring, band, inner } — una isla entera como fuente (la Isla Santay, que en OSM es un parque): ahí el área del
// parque no estorba, el manglar va cerrado en los primeros band m desde la orilla y salteado (fracción inner) adentro.
export function mangroveMask({ ways, rels, wayRing, assembleRings, proj, grid, gi, keep, CHUNK, boxes, fill = [], fadeWest, fadeNorth, island }) {
  // el borde oeste del mapa: el bosque se ralea en los últimos 250 m en vez de cortarse en línea recta
  const xWest = fadeWest !== undefined ? proj(-2.2, fadeWest)[0] : -Infinity;
  const zNorth = fadeNorth !== undefined ? proj(fadeNorth, -79.9)[1] : -Infinity;
  const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
  const N = Math.round(CHUNK / MG);
  const USED = new Set(['industrial', 'commercial', 'residential', 'retail', 'military', 'farmland', 'aquaculture', 'construction', 'railway', 'depot', 'landfill', 'quarry', 'brownfield', 'farmyard', 'cemetery']);
  const used = (t) => t && (USED.has(t.landuse) || t.industrial || t.power === 'plant' || t.power === 'substation' || t.man_made === 'works' || t.man_made === 'wastewater_plant' || t.amenity || t.leisure);
  const fillBox = fill.map((b) => { const [x0, z1] = proj(b.south, b.west), [x1, z0] = proj(b.north, b.east); return [x0, x1, z0, z1]; });
  const excl = [];
  const addEx = (ring) => {
    if (!ring || ring.length < 3) return;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    if (!fillBox.some((b) => x1 > b[0] && x0 < b[1] && z1 > b[2] && z0 < b[3])) return;
    excl.push({ ring, x0, z0, x1, z1 });
  };
  if (fillBox.length) {
    for (const w of ways.values()) if (w.nodes && w.nodes[0] === w.nodes[w.nodes.length - 1] && used(w.tags)) addEx(wayRing(w));
    for (const r of rels) if ((r.tags || {}).type === 'multipolygon' && used(r.tags)) for (const ring of assembleRings(r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => m.ref))) addEx(ring);
  }
  const pip = (x, z, ring) => { let c = false; for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) { const [xa, za] = ring[a], [xb, zb] = ring[b]; if ((za > z) !== (zb > z) && x < ((xb - xa) * (z - za)) / (zb - za) + xa) c = !c; } return c; };
  const inFill = (x, z) => fillBox.some((b) => x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3]) && !excl.some((e) => x >= e.x0 && x <= e.x1 && z >= e.z0 && z <= e.z1 && pip(x, z, e.ring));
  // fuentes: cada multipolígono (con sus huecos) y cada vía cerrada
  const sources = [];
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || t.wetland !== 'mangrove' || !w.nodes || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
    sources.push([wayRing(w)]);
  }
  for (const r of rels) {
    const t = r.tags || {};
    if (t.wetland !== 'mangrove' || t.type !== 'multipolygon') continue;
    const outer = r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => m.ref);
    const inner = r.members.filter((m) => m.type === 'way' && m.role === 'inner').map((m) => m.ref);
    sources.push([...assembleRings(outer), ...assembleRings(inner)]);
  }
  let isle = null;
  if (island && island.ring && island.ring.length > 2) {
    sources.push([island.ring]);
    const r = island.ring;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const shore = (x, z) => {
      let m = Infinity;
      for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
        const [xa, za] = r[a], [xb, zb] = r[b], dx = xb - xa, dz = zb - za, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - xa) * dx + (z - za) * dz) / l2));
        m = Math.min(m, Math.hypot(x - xa - dx * t, z - za - dz * t));
      }
      return m;
    };
    isle = { in: (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && pip(x, z, r), shore, band: island.band || 120, inner: island.inner || 0.12 };
  }
  const out = new Map();
  let cells = 0;
  for (const bx of boxes) {
    const [x0, z1] = proj(bx.south, bx.west), [x1, z0] = proj(bx.north, bx.east);
    const i0 = Math.floor(x0 / CHUNK), i1 = Math.floor(x1 / CHUNK), j0 = Math.floor(z0 / CHUNK), j1 = Math.floor(z1 / CHUNK);
    // aristas de cada fuente que tocan la franja de la caja
    const edges = sources.map((rings) => {
      const e = [];
      for (const ring of rings) for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
        const [xa, za] = ring[a], [xb, zb] = ring[b];
        if (Math.max(za, zb) < j0 * CHUNK || Math.min(za, zb) > (j1 + 1) * CHUNK) continue;
        e.push(xa, za, xb, zb);
      }
      return e;
    }).filter((e) => e.length);
    for (let j = j0; j <= j1; j++) for (let ci = 0; ci < N; ci++) {
      const zc = j * CHUNK + (ci + 0.5) * MG;
      // tramos de adentro en esta fila, por fuente (par/impar), unidos
      const spans = [];
      for (const e of edges) {
        const xs = [];
        for (let k = 0; k < e.length; k += 4) {
          const za = e[k + 1], zb = e[k + 3];
          if (za > zc !== zb > zc) xs.push(((e[k + 2] - e[k]) * (zc - za)) / (zb - za) + e[k]);
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) spans.push([xs[k], xs[k + 1]]);
      }
      if (!spans.length && !fillBox.length) continue;
      for (let i = i0; i <= i1; i++) for (let cj = 0; cj < N; cj++) {
        const xc = i * CHUNK + (cj + 0.5) * MG;
        if (xc < x0 || xc > x1 || zc < z0 || zc > z1) continue;
        if (!spans.some(([a, b]) => xc > a && xc < b) && !inFill(xc, zc)) continue;
        if (!keep(xc, zc)) continue;
        // en la isla: cerrado junto a la orilla, salteado adentro; el área del parque de la isla no cuenta
        const onIsle = isle && isle.in(xc, zc);
        if (!onIsle && xc - xWest < 250 && hash(xc, zc) > (xc - xWest) / 250) continue;
        if (!onIsle && zc - zNorth < 200 && hash(zc, xc) > (zc - zNorth) / 200) continue;
        if (onIsle && isle.shore(xc, zc) > isle.band && hash(xc * 0.7, zc * 1.3) > isle.inner) continue;
        // tierra libre alrededor (9 muestras a 4 m): nada de calles, edificios ni áreas; el centro, seco
        let ok = true;
        for (const du of [-4, 0, 4]) for (const dv of [-4, 0, 4]) {
          const g = gi(xc + du, zc + dv);
          const v = g < 0 ? 4 : grid[g];
          if (v === 1 || (v === 2 && !onIsle) || v === 3 || (du === 0 && dv === 0 && v === 4)) ok = false;
        }
        if (!ok) continue;
        const key = `${i}_${j}`;
        let m = out.get(key);
        if (!m) out.set(key, (m = new Uint8Array((N * N) / 8)));
        const bit = ci * N + cj;
        if (!(m[bit >> 3] & (1 << (bit & 7)))) { m[bit >> 3] |= 1 << (bit & 7); cells++; }
      }
    }
  }
  const res = new Map();
  for (const [k, m] of out) res.set(k, Buffer.from(m).toString('base64'));
  return { masks: res, cells, sources: sources.length };
}
