// La Joya y Villa del Rey (Daule), del puente Guayaquil–Daule hacia el norte por la Av. León Febres Cordero: contornos
// y puntos de OpenStreetMap para lo que arma src/lajoya.js. Cada etapa de La Joya ("Diamante - La Joya", "Zafiro - La
// Joya"…) y de Villa del Rey, y las urbanizaciones vecinas (Bali, El Condado, Plaza Madeira y Vicrieel) llevan su muro,
// sus portadas con garita y su punto de partida con el mismo cálculo que La Aurora (pipeline/aurora.mjs); las que OSM
// deja sin calles reciben la cuadrícula inventada de auroraStreets. Además: el colegio Torremar y el camposanto Parque
// de la Paz (con su cerramiento y sus entradas), y las plazas comerciales Plaza Tía La Joya, el gimnasio Taurus,
// CC Plaza Design y el CC Vivantino, cada una con su edificio dentro del lote y la fachada hacia la calle.
// Todo se busca por nombre y etiqueta al construir: lo que OSM no trae no se inventa, queda en notes.
// Lo llama build-chunks.mjs: lajoyaRings para las calles inventadas y los muros (antes del relleno de casas),
// lajoyaNoFill para que el relleno no ponga casas en el cementerio, el colegio ni las plazas, y lajoya al final
// (places.lajoya).
import { ORIGIN } from './config.mjs';

// la zona: del puente Guayaquil–Daule y el Parque de la Paz (sur) a Villa del Rey (norte), del cerro que la separa de
// La Rioja (oeste) a Vicrieel y Torremar (este)
export const LAJOYA_ZONE = { south: -2.0600, west: -79.9310, north: -2.0100, east: -79.8920 };
// las urbanizaciones: casas de urbanización en el relleno, techos de clase media en las fachadas (src/facades.js)
export const LAJOYA_BOX = { south: -2.0560, west: -79.9300, north: -2.0110, east: -79.8930 };
export const URBS = {
  lj: 'La Joya', vr: 'Villa del Rey', bali: 'Urbanización Bali', condado: 'El Condado', madeira: 'Plaza Madeira',
  vicrieel: 'Vicrieel', paz: 'Parque de la Paz', torremar: 'Torremar',
};

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const [ZX0, ZZ0] = P(LAJOYA_ZONE.north, LAJOYA_ZONE.west), [ZX1, ZZ1] = P(LAJOYA_ZONE.south, LAJOYA_ZONE.east);
const inZ = (x, z) => x > ZX0 && x < ZX1 && z > ZZ0 && z < ZZ1;
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };
export const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// nombre de OSM → [urbanización, nombre de la etapa]
function pick(name) {
  let m;
  if ((m = name.match(/^(?:Urbanizaci[oó]n )?Villa del Rey(?:\s*[-,:]\s*|\s+)?(.*)$/i))) return ['vr', (m[1] || '').trim() || 'Villa del Rey'];
  if ((m = name.match(/^(.+?)\s*-\s*(?:Urb\.\s*)?Villa del Rey$/i))) return ['vr', m[1]];
  // los sectores con nombre de rey (Rey Arturo…) son de Villa del Rey aunque OSM les ponga "- La Joya"
  if ((m = name.match(/^(Rey\s.+?)(?:\s*-\s*La Joya)?$/i))) return ['vr', m[1]];
  if ((m = name.match(/^(.+?)\s*-\s*(?:Urb\.\s*)?La Joya$/i))) return ['lj', m[1]];
  if (/^Urbanizaci[oó]n Bali$/i.test(name)) return ['bali', 'Bali'];
  if (/Condado de Viconlinci|^(?:Urbanizaci[oó]n )?El Condado$/i.test(name)) return ['condado', 'El Condado'];
  if (/Plaza Madeira/i.test(name)) return ['madeira', 'Plaza Madeira'];
  // Vicrieel: en OSM el contorno se llama hoy "Urbanización Portón del Río"
  if (/Vicrieel|Port[oó]n del R[ií]o/i.test(name)) return ['vicrieel', 'Vicrieel'];
  return null;
}
const RESID = (t) => t.barrier === 'wall' || t.landuse === 'residential' || t.place === 'neighbourhood';

// los ids de OSM conocidos (descarga del 2026-12-19); si cambian, se busca por nombre
const SCHOOL = [47587199, /Torremar/i];
const CEMETERY = [431980235, /^(Camposanto )?Parques? de la Paz/i];

// los contornos con muro: etapas, urbanizaciones, el colegio y el camposanto (para aurora() y auroraStreets())
export function lajoyaRings({ ways, wayRing }) {
  const all = [...ways.values()].filter((w) => w.tags && closed(w) && w.tags.name);
  const best = new Map();
  for (const w of all) {
    if (!RESID(w.tags) || w.tags.landuse === 'retail' || w.tags.landuse === 'commercial') continue;
    const k = pick(w.tags.name);
    if (!k) continue;
    const ring = wayRing(w);
    if (!ring || ring.length < 3 || !inZ(...cen(ring))) continue;
    const key = (k[0] === 'lj' ? 'lj-' : k[0] === 'vr' ? 'vr-' : '') + slug(k[1]);
    const a = area(ring);
    if (a < 2000) continue;
    if (!best.has(key) || best.get(key).a < a) best.set(key, { key, name: k[1], urb: k[0], id: w.id, wall: w.tags.barrier === 'wall', ring, a });
  }
  // el colegio Torremar y el Parque de la Paz: también cerrados, con su portada
  for (const [urb, [id, re]] of [['torremar', SCHOOL], ['paz', CEMETERY]]) {
    let w = ways.get(id);
    if (!closed(w) || !re.test((w.tags && w.tags.name) || '')) w = all.find((q) => re.test(q.tags.name) && (urb === 'paz' ? q.tags.landuse === 'cemetery' || q.tags.amenity === 'grave_yard' : q.tags.amenity === 'school') && inZ(...cen(wayRing(q))));
    if (!w) continue;
    const ring = wayRing(w);
    if (!ring || ring.length < 3) continue;
    best.set(urb, { key: urb, name: urb === 'paz' ? 'Parque de la Paz' : 'Torremar', urb, id: w.id, wall: w.tags.barrier === 'wall', ring, a: area(ring) });
  }
  return [...best.values()].sort((p, q) => (p.key < q.key ? -1 : 1));
}

// el cementerio, el colegio y los lotes de las plazas no llevan casas de relleno
export function lajoyaNoFill({ ways, wayRing, pointInRing }) {
  const lots = [];
  for (const w of ways.values()) {
    if (!w.tags || !closed(w)) continue;
    const t = w.tags;
    if (!(t.landuse === 'cemetery' || t.amenity === 'grave_yard' || t.amenity === 'school' || t.landuse === 'retail' || t.leisure === 'fitness_centre' || t.shop)) continue;
    const r = wayRing(w);
    if (!r || r.length < 3 || !inZ(...cen(r))) continue;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
    lots.push({ r, a, b, c, d });
  }
  return (x, z) => inZ(x, z) && lots.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
}

// los lugares: las plazas comerciales y el gimnasio, los centros de cada urbanización y los puntos de ?en=
export function lajoya({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas }) {
  const S = { hide: [], front: {}, notes: [], pts: {}, lots: {}, urbs: {}, osm: [] };
  const R2 = (v) => Math.round(v * 100) / 100;
  const inZone = (r) => inZ(...centroid(r));
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const byId = (id, test = () => true) => { const w = ways.get(id); if (!w || !closed(w) || !test(w.tags)) return null; const r = wayRing(w); return r && r.length > 2 && inZone(r) ? { r, w } : null; };
  const named = (re, test = () => true) => {
    let out = null, ba = 0;
    for (const w of all) if (re.test(w.tags.name || '') && test(w.tags)) { const r = wayRing(w); if (r && r.length > 2 && inZone(r) && area(r) > ba) { out = { r, w }; ba = area(r); } }
    return out;
  };
  const nodeNamed = (re) => {
    for (const n of nodes.values()) if (n.tags && re.test(n.tags.name || '')) { const p = proj(n.lat, n.lon); if (inZ(...p)) return p; }
    return null;
  };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const near = roadSegs.filter((s) => s.drive && !s.bridge && inZ((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2));
  const nearRoad = (cx, cz, re, maxD = 300, minor = true) => {
    let best = null;
    for (const s of near) {
      if (re && !re.test(s.name)) continue;
      if (!minor && /^(service|residential|living_street)/.test(s.type)) continue;
      if (Math.abs(s.a[0] - cx) > maxD + 200 || Math.abs(s.a[1] - cz) > maxD + 200) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (d <= maxD && (!best || d < best.d)) best = { d, px, pz, s };
    }
    return best;
  };
  const frontTo = (key, cx, cz, re) => {
    const best = (re && nearRoad(cx, cz, re)) || nearRoad(cx, cz, null, 300, false) || nearRoad(cx, cz);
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
  const clearOf = (r, pad = 2) => {
    const [cx, cz] = centroid(r);
    const pts = [...r, [cx, cz], ...r.map((p, i) => { const q = r[(i + 1) % r.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; })];
    const cross = (s) => r.some((p, i) => segX(p, r[(i + 1) % r.length], s.a, s.b));
    return !near.some((s) => Math.abs(s.a[0] - cx) < 200 && Math.abs(s.a[1] - cz) < 200 && (pts.some(([x, z]) => segDist(x, z, s)[0] < s.w / 2 + pad) || pointInRing(s.a[0], s.a[1], r) || pointInRing(s.b[0], s.b[1], r) || cross(s)));
  };
  // ---------- edificios de los chunks (para taparlos donde va un modelo) ----------
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (inZ(x / n, z / n)) blds.push({ x: x / n, z: z / n, n: b.n || '', g: !!b.g, p: b.p });
  }
  const hidden = new Set();
  const hideIn = (r) => {
    for (const o of blds) {
      if (!pointInRing(o.x, o.z, r)) continue;
      const k = r1(o.x) + ',' + r1(o.z);
      if (hidden.has(k)) continue;
      hidden.add(k); S.hide.push([r1(o.x), r1(o.z)]);
    }
  };
  // lo ya puesto (para que dos modelos del mismo lote no se monten)
  const placed = [];
  // (también cuando se cruzan en forma de cruz sin que una esquina quede dentro de la otra)
  const cross = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  const edgesCross = (r, q) => r.some((a, i) => q.some((c, j) => cross(a, r[(i + 1) % r.length], c, q[(j + 1) % q.length])));
  const overlaps = (r) => placed.some((q) => r.some(([x, z]) => pointInRing(x, z, q)) || q.some(([x, z]) => pointInRing(x, z, r)) || pointInRing(...centroid(r), q) || pointInRing(...centroid(q), r) || edgesCross(r, q));
  const osmB = all.filter((w) => w.tags.building).map((w) => { const r = wayRing(w); return r && r.length > 2 && inZone(r) ? { r, lv: +w.tags['building:levels'] || 0, name: w.tags.name || '', id: w.id } : null; }).filter(Boolean);

  // «body»: el edificio del lugar dentro de su lote (la huella grande de OSM o un rectángulo libre, al fondo del lote)
  const body = (key, found, Lmax, Dmax, re) => {
    if (!found) return null;
    const lot = found.r;
    S.lots[key] = flat(lot);
    const [cx, cz] = centroid(lot);
    const best = frontTo(key, cx, cz, re);
    const [fx, fz] = S.front[key] || [0, 1];
    let out = null;
    // el lote es el propio edificio (OSM lo da como building): se usa tal cual
    if (found.w && found.w.tags.building) { out = lot; S.osm.push(key); }
    if (!out) {
      const big = osmB.filter((o) => pointInRing(...centroid(o.r), lot) && area(o.r) >= 300).sort((a, b) => area(b.r) - area(a.r))[0];
      if (big) { out = big.r; S.osm.push(key); }
    }
    if (!out) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of lot) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const cand = [];
      for (let x = x0; x <= x1; x += 4) for (let z = z0; z <= z1; z += 4) if (pointInRing(x, z, lot)) cand.push([x, z]);
      cand.sort((p, q) => ((p[0] - cx) * fx + (p[1] - cz) * fz) - ((q[0] - cx) * fx + (q[1] - cz) * fz) + 0.3 * (Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz)));
      for (let k = 1; k >= 0.4 && !out; k -= 0.06) for (const [x, z] of cand) {
        const r = rect(x, z, Lmax * k, Dmax * k, fx, fz);
        if (r.every(([a, b]) => pointInRing(a, b, lot)) && clearOf(r) && !overlaps(rect(x, z, Lmax * k + 8, Dmax * k + 8, fx, fz))) { out = r; break; }
      }
    }
    if (!out) { out = rect(cx, cz, Lmax * 0.4, Dmax * 0.4, fx, fz); S.notes.push('edificio en el centro del lote: ' + key); }
    S[key] = flat(out);
    placed.push(out);
    hideIn(lot);
    if (!best) S.notes.push('sin calle cerca: ' + key);
    return out;
  };
  const AV = /Febres Cordero|Vial|La Joya/i;

  // ---------- las plazas y el gimnasio ----------
  const retail = (t) => t.landuse === 'retail' || t.landuse === 'commercial' || t.shop || t.building || t.amenity === 'marketplace';
  const tia = byId(388244051, retail) || named(/Plaza T[ií]a|T[ií]a.*La Joya/i, retail);
  if (!body('plazatia', tia, 70, 34, AV)) S.notes.push('Plaza Tía La Joya: no está en los datos de OSM de la zona');
  // el gimnasio Taurus de La Joya (el de Metrópolis queda fuera de la zona)
  const gym = (t) => t.leisure === 'fitness_centre' || t.sport === 'fitness' || t.building || t.landuse === 'retail' || t.landuse === 'commercial';
  const tau = byId(1293742233, gym) || named(/Taurus/i, gym);
  // si OSM lo marca como gimnasio Taurus, lo arma north4.mjs con el modelo de Taurus que ya tiene el juego
  // (arma todas las sedes del mapa): aquí no se repite
  if (tau && tau.w.tags.leisure === 'fitness_centre' && /^Taurus/i.test(tau.w.tags.name || '')) S.notes.push('Taurus GYM: lo arma el modelo de Taurus de north4');
  else if (!body('taurus', tau, 36, 22, AV)) S.notes.push('Taurus GYM: no está en los datos de OSM de la zona');
  const des = byId(431983909, retail) || named(/Plaza Design/i, retail);
  if (!body('design', des, 60, 24, /Febres Cordero/i)) S.notes.push('CC Plaza Design: no está en los datos de OSM de la zona');
  // el CC Vivantino (en construcción, entre el Vial 8 y el Vial 1): solo si OSM ya lo tiene
  const viv = named(/Vivantino/i, (t) => !t.highway);
  if (!body('vivantino', viv, 110, 60, /Vial|Febres Cordero/i)) {
    const p = nodeNamed(/Vivantino/i);
    if (p) S.notes.push('CC Vivantino: OSM solo tiene un punto, sin lote; no se arma');
    else S.notes.push('CC Vivantino: no está en OpenStreetMap; no se inventa');
  }

  const es = etapas.etapas || [];
  const ringOf = (p) => { const r = []; for (let i = 0; i < p.length; i += 2) r.push([p[i], p[i + 1]]); return r; };
  // ---------- el colegio Torremar: el bloque de aulas y la cancha dentro de su cerramiento ----------
  const tor = es.find((e) => e.u === 'torremar');
  if (tor) {
    const lot = ringOf(tor.p);
    if (!osmB.some((o) => pointInRing(...centroid(o.r), lot) && area(o.r) > 150)) {
      body('colegio', { r: lot, w: null }, 78, 16, AV);
      body('cancha', { r: lot, w: null }, 64, 40, AV);
    } else S.notes.push('Torremar: se quedan los edificios de OSM');
  } else S.notes.push('Torremar: no está en los datos de OSM de la zona');
  // ---------- el Parque de la Paz: la capilla y las filas de lápidas en el césped, lejos de sus calles ----------
  const paz = es.find((e) => e.u === 'paz');
  if (paz) {
    const lot = ringOf(paz.p);
    const cap = body('capilla', { r: lot, w: null }, 24, 15, AV);
    // la dirección de las filas: el lado más largo del contorno
    let ang = 0, best = 0;
    for (let i = 0; i < lot.length; i++) { const a = lot[i], b = lot[(i + 1) % lot.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
    const ux = Math.cos(ang), uz = Math.sin(ang);
    const edgeD = (x, z) => { let d = Infinity; for (let i = 0; i < lot.length; i++) { const a = lot[i], b = lot[(i + 1) % lot.length]; d = Math.min(d, segDist(x, z, { a, b })[0]); } return d; };
    const inLotRoads = near.filter((q) => pointInRing(q.a[0], q.a[1], lot) || pointInRing(q.b[0], q.b[1], lot));
    const allNear = roadSegs.filter((q) => inLotRoads.includes(q) || (q.drive && Math.abs(q.a[0] - paz.c[0]) < paz.r + 50 && Math.abs(q.a[1] - paz.c[1]) < paz.r + 50));
    const [cx, cz] = centroid(lot);
    let pts = [];
    for (const SP of [12, 15, 19, 24]) {
      pts = [];
      for (let u = -paz.r; u <= paz.r; u += SP) for (let v = -paz.r; v <= paz.r; v += SP * 0.75) {
        const x = cx + ux * u - uz * v, z = cz + uz * u + ux * v;
        if (!pointInRing(x, z, lot) || edgeD(x, z) < 7) continue;
        if (cap && pointInRing(x, z, cap)) continue;
        if (cap && Math.hypot(x - centroid(cap)[0], z - centroid(cap)[1]) < 22) continue;
        if (allNear.some((q) => Math.abs(q.a[0] - x) < 220 && Math.abs(q.a[1] - z) < 220 && segDist(x, z, q)[0] < q.w / 2 + 5)) continue;
        pts.push(r1(x), r1(z));
      }
      if (pts.length <= 2400) break;
    }
    S.tumbas = { p: pts, a: Math.round(ang * 1000) / 1000 };
  }

  // ---------- urbanizaciones: su centro y su entrada principal ----------
  for (const u of Object.keys(URBS)) {
    const list = es.filter((e) => e.u === u);
    if (!list.length) { if (u !== 'paz' && u !== 'torremar') S.notes.push(`${URBS[u]}: sin contornos en OSM`); continue; }
    let x = 0, z = 0;
    for (const e of list) { x += e.c[0]; z += e.c[1]; }
    const c = [r1(x / list.length), r1(z / list.length)];
    // la entrada principal: la portada más ancha desde una calle pública
    const G = (etapas.gates || []).filter((g) => g.main && !g.via && g.lane == null && list.some((e) => e.key === g.key)).sort((a, b) => b.w - a.w)[0];
    S.urbs[u] = { c, n: list.length, g: G ? [r1(G.x + G.ox * 14), r1(G.z + G.oz * 14)] : null };
  }
  // La Joya: la entrada por el Vial 8 desde la Av. León Febres Cordero, si OSM la tiene
  {
    const v8 = near.filter((s) => /Vial 8/i.test(s.name));
    const av = near.filter((s) => /Febres Cordero/i.test(s.name));
    let best = null;
    for (const a of v8) for (const b of av) {
      for (const p of [a.a, a.b]) { const [d] = segDist(p[0], p[1], b); if (!best || d < best.d) best = { d, p }; }
    }
    if (best && best.d < 40) S.pts.vial8 = { x: r1(best.p[0]), z: r1(best.p[1]) };
    else S.notes.push('Vial 8: sin cruce con la Av. León Febres Cordero en OSM');
  }
  return S;
}
