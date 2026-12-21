// Villa Club y sus vecinas de La Aurora (Daule), a lo largo de la Av. León Febres Cordero, al este de La Joya: contornos
// y puntos de OpenStreetMap para lo que arma src/villaclub.js. Villa Club (y su etapa Natura), Santa María de Casa
// Grande, las etapas de Casa Laguna (Paradisa, Brisana, Floreana), Sambo City con sus etapas, Vistana 1000 y 2000,
// Bosquira, el Village de Plaza Parque, Matices y Casole llevan su muro, sus portadas con garita y su punto de partida
// con el mismo cálculo que La Aurora (pipeline/aurora.mjs); las que OSM deja sin calles reciben la cuadrícula
// inventada de auroraStreets. Además, cada una con su edificio dentro del lote y la fachada hacia la calle: la Piazza
// Villa Club, Plaza Laguna (I y II), la Plaza Comercial Casa Laguna, Plaza Parque Shops, Plazole y el CC El Dorado;
// la torre doble de Ciudad Millenium (el Edificio Platinum), el Parque Municipal de La Aurora y el redondel de Natura
// (donde va el monumento del colibrí).
// Todo se busca por nombre y etiqueta al construir: lo que OSM no trae no se inventa, queda en notes.
// Lo llama build-chunks.mjs: villaclubRings para las calles inventadas y los muros (antes del relleno de casas),
// villaclubNoFill para que el relleno no ponga casas en las plazas, el parque ni el colegio, y villaclub al final
// (places.villaclub).
import { ORIGIN } from './config.mjs';

// la zona: del redondel de Natura (oeste) a Casole y la vía a Samborondón (este), de El Dorado (sur) a Vistana (norte)
export const VILLACLUB_ZONE = { south: -2.0670, west: -79.9100, north: -2.0200, east: -79.8690 };
// las urbanizaciones: casas de urbanización en el relleno, techos de clase media en las fachadas (src/facades.js)
export const VILLACLUB_BOX = { south: -2.0660, west: -79.9090, north: -2.0230, east: -79.8700 };
export const URBS = {
  vc: 'Villa Club', smcg: 'Santa María de Casa Grande', cl: 'Casa Laguna', sambo: 'Sambo City', vistana: 'Vistana',
  bosquira: 'Bosquira', pp: 'Plaza Parque', matices: 'Matices', casole: 'Casole',
};

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const [ZX0, ZZ0] = P(VILLACLUB_ZONE.north, VILLACLUB_ZONE.west), [ZX1, ZZ1] = P(VILLACLUB_ZONE.south, VILLACLUB_ZONE.east);
const inZ = (x, z) => x > ZX0 && x < ZX1 && z > ZZ0 && z < ZZ1;
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };
export const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// nombre de OSM → [urbanización, nombre de la etapa] (pipeline/mocoli.mjs lo usa para no repetir sus muros)
export function pick(name) {
  let m;
  if (/^(?:Urbanizaci[oó]n )?Villa Club$/i.test(name)) return ['vc', 'Villa Club'];
  if ((m = name.match(/^(.+?)\s*-\s*(?:Urb\.\s*)?Villa Club$/i))) return ['vc', m[1]];
  if (/Santa Mar[ií]a de Casa Grande/i.test(name)) return ['smcg', 'Santa María de Casa Grande'];
  // las etapas de Casa Laguna (Pontiana no está hoy en OSM)
  if ((m = name.match(/^(?:Etapa\s+)?(Paradisa|Brisana|Floreana|Pontiana|Soleana)(?:\s*-\s*Casa Laguna)?$/i))) return ['cl', m[1]];
  if (/^(?:Urbanizaci[oó]n )?Casa Laguna$/i.test(name)) return ['cl', 'Casa Laguna'];
  if (/^(?:Urbanizaci[oó]n )?Sambo City$/i.test(name)) return ['sambo', 'Sambo City'];
  if ((m = name.match(/^(?:Etapa\s+)?((?:Hollywood|Manhattan|Madison) Park)$/i))) return ['sambo', m[1]];
  if ((m = name.match(/Vistana\s*(\d+)/i))) return ['vistana', 'Vistana ' + m[1]];
  if (/Bosquira/i.test(name)) return ['bosquira', 'Bosquira'];
  if (/^Village\b/i.test(name)) return ['pp', 'Village'];
  if (/^(?:Urbanizaci[oó]n |Urb\.\s*)?Matices$/i.test(name)) return ['matices', 'Matices'];
  if (/Casole/i.test(name)) return ['casole', 'Casole'];
  return null;
}
const RESID = (t) => t.barrier === 'wall' || t.landuse === 'residential' || t.place === 'neighbourhood';

// los contornos con muro: etapas y urbanizaciones (para aurora() y auroraStreets())
export function villaclubRings({ ways, wayRing }) {
  const all = [...ways.values()].filter((w) => w.tags && closed(w) && w.tags.name);
  const found = [];
  for (const w of all) {
    if (!RESID(w.tags) || w.tags.landuse === 'retail' || w.tags.landuse === 'commercial') continue;
    const k = pick(w.tags.name);
    if (!k) continue;
    const ring = wayRing(w);
    if (!ring || ring.length < 3 || !inZ(...cen(ring))) continue;
    const a = area(ring);
    if (a < 2000) continue;
    found.push({ key: 'vc-' + (k[0] === 'vc' ? '' : k[0] + '-') + slug(k[1]), name: k[1], urb: k[0], id: w.id, wall: w.tags.barrier === 'wall', ring, a });
  }
  // dos contornos con el mismo nombre (los dos lotes del Village II): cada uno con su clave
  found.sort((p, q) => q.a - p.a);
  const seen = new Map(), out = [];
  for (const E of found) {
    const n = (seen.get(E.key) || 0) + 1;
    seen.set(E.key, n);
    out.push(n === 1 ? E : { ...E, key: E.key + n });
  }
  return out.sort((p, q) => (p.key < q.key ? -1 : 1));
}

// las plazas, los colegios y el parque de La Aurora no llevan casas de relleno
export function villaclubNoFill({ ways, wayRing, pointInRing }) {
  const lots = [];
  for (const w of ways.values()) {
    if (!w.tags || !closed(w)) continue;
    const t = w.tags;
    if (!(t.amenity === 'school' || t.landuse === 'retail' || t.landuse === 'commercial' || t.leisure === 'park' || t.leisure === 'pitch' || t.amenity === 'marketplace' || t.shop || t.amenity === 'fuel')) continue;
    // los lotes de Plaza Parque (Shops II, Condos, Business Center) aunque OSM los marque como residenciales
    const r = wayRing(w);
    if (!r || r.length < 3 || !inZ(...cen(r))) continue;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
    lots.push({ r, a, b, c, d });
  }
  for (const w of ways.values()) {
    if (!w.tags || !closed(w) || !/^(CC\.? Shops II|Condos|Business Center)$/i.test(w.tags.name || '')) continue;
    const r = wayRing(w);
    if (!r || r.length < 3 || !inZ(...cen(r))) continue;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
    lots.push({ r, a, b, c, d });
  }
  return (x, z) => inZ(x, z) && lots.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
}

// los lugares: las plazas comerciales, El Dorado, Ciudad Millenium, el parque de La Aurora, el colibrí, los centros de
// cada urbanización y los puntos de ?en=
export function villaclub({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas }) {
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
    const best = (re && nearRoad(cx, cz, re, 500)) || nearRoad(cx, cz, null, 300, false) || nearRoad(cx, cz);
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
  // libre de calles (skipService: los pasillos de parqueo no cuentan, el edificio va donde no pasa ninguno)
  const clearOf = (r, pad = 2, skipService = false) => {
    const [cx, cz] = centroid(r);
    const pts = [...r, [cx, cz], ...r.map((p, i) => { const q = r[(i + 1) % r.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; })];
    const cross = (s) => r.some((p, i) => segX(p, r[(i + 1) % r.length], s.a, s.b));
    return !near.some((s) => (!skipService || s.type !== 'service') && Math.abs(s.a[0] - cx) < 260 && Math.abs(s.a[1] - cz) < 260 && (pts.some(([x, z]) => segDist(x, z, s)[0] < s.w / 2 + pad) || pointInRing(s.a[0], s.a[1], r) || pointInRing(s.b[0], s.b[1], r) || cross(s)));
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
  const placed = [];
  const cross = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  const edgesCross = (r, q) => r.some((a, i) => q.some((c, j) => cross(a, r[(i + 1) % r.length], c, q[(j + 1) % q.length])));
  const overlaps = (r) => placed.some((q) => r.some(([x, z]) => pointInRing(x, z, q)) || q.some(([x, z]) => pointInRing(x, z, r)) || pointInRing(...centroid(r), q) || pointInRing(...centroid(q), r) || edgesCross(r, q));
  const osmB = all.filter((w) => w.tags.building).map((w) => { const r = wayRing(w); return r && r.length > 2 && inZone(r) ? { r, lv: +w.tags['building:levels'] || 0, name: w.tags.name || '', id: w.id } : null; }).filter(Boolean);

  // «body»: el edificio del lugar dentro de su lote (la huella grande de OSM o un rectángulo libre, al fondo del lote)
  const body = (key, found, Lmax, Dmax, re, opt = {}) => {
    if (!found) return null;
    const lot = found.r;
    S.lots[key] = flat(lot);
    const [cx, cz] = centroid(lot);
    const best = frontTo(key, cx, cz, re);
    const [fx, fz] = S.front[key] || [0, 1];
    let out = null;
    // el lote es el propio edificio (OSM lo da como building): se usa tal cual
    if (found.w && found.w.tags.building) { out = lot; S.osm.push(key); }
    if (!out && !opt.noOsm) {
      const big = osmB.filter((o) => pointInRing(...centroid(o.r), lot) && area(o.r) >= 300).sort((a, b) => area(b.r) - area(a.r))[0];
      if (big) { out = big.r; S.osm.push(key); }
    }
    if (!out) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of lot) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const cand = [], st = Math.max(4, Math.round(Math.sqrt((x1 - x0) * (z1 - z0)) / 60));
      for (let x = x0; x <= x1; x += st) for (let z = z0; z <= z1; z += st) if (pointInRing(x, z, lot)) cand.push([x, z]);
      cand.sort((p, q) => ((p[0] - cx) * fx + (p[1] - cz) * fz) - ((q[0] - cx) * fx + (q[1] - cz) * fz) + 0.3 * (Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz)));
      for (let k = 1; k >= 0.4 && !out; k -= 0.06) for (const [x, z] of cand) {
        const r = rect(x, z, Lmax * k, Dmax * k, fx, fz);
        if (r.every(([a, b]) => pointInRing(a, b, lot)) && clearOf(r, 2, opt.skipService) && !overlaps(rect(x, z, Lmax * k + 8, Dmax * k + 8, fx, fz))) { out = r; break; }
      }
    }
    if (!out) { out = rect(cx, cz, Lmax * 0.4, Dmax * 0.4, fx, fz); S.notes.push('edificio en el centro del lote: ' + key); }
    S[key] = flat(out);
    placed.push(out);
    hideIn(lot);
    if (!best) S.notes.push('sin calle cerca: ' + key);
    return out;
  };
  const AV = /Febres Cordero|Vial|Villa Club|Elías Dau/i;
  const retail = (t) => t.landuse === 'retail' || t.landuse === 'commercial' || t.shop || t.amenity === 'marketplace';

  // ---------- las plazas comerciales ----------
  const plazas = [
    ['piazza', 855545954, /Piazza Villa Club/i, 90, 34, AV, 'La Piazza Villa Club'],
    ['plazalaguna', 1381835471, /Plaza Laguna"?\s*$/i, 64, 26, AV, 'Plaza Laguna'],
    ['plazalaguna2', 1381835472, /Plaza Laguna II/i, 50, 22, AV, 'Plaza Laguna II'],
    ['plazacl', 1379456383, /Plaza Comercial\s*-\s*Casa Laguna/i, 54, 22, /Febres Cordero/i, 'Plaza Comercial Casa Laguna'],
    ['ppshops', 1456991224, /Shops I\b.*Plaza Parque|Plaza Parque Shops/i, 110, 40, /Febres Cordero|Vial/i, 'Plaza Parque Shops'],
    ['plazole', 1456366560, /Plazole/i, 70, 30, /Febres Cordero|Samborond/i, 'Plazole'],
  ];
  for (const [key, id, re, L, D, fre, name] of plazas) {
    const f = byId(id, retail) || named(re, retail);
    if (!body(key, f, L, D, fre, { noOsm: true })) S.notes.push(`${name}: no está en los datos de OSM de la zona`);
  }
  // ---------- el CC El Dorado: el edificio grande del centro comercial, donde no pasa ningún pasillo de parqueo ----------
  const dor = byId(469290115, retail) || named(/^Centro Comercial El Dorado$|Riocentro El Dorado/i, retail);
  if (!body('eldorado', dor, 230, 150, /Febres Cordero/i, { noOsm: true, skipService: true })) S.notes.push('CC El Dorado: no está en los datos de OSM de la zona');
  // ---------- Ciudad Millenium: las dos torres (el Edificio Platinum) sobre la huella de OSM ----------
  const mil = byId(728210711, (t) => t.building) || named(/Millen+ium Towers|Platinum/i, (t) => t.building);
  if (mil) {
    S.lots.platinum = flat(mil.r);
    S.platinum = flat(mil.r);
    const [cx, cz] = centroid(mil.r);
    frontTo('platinum', cx, cz, /Febres Cordero/i);
    hideIn(mil.r);
    placed.push(mil.r);
  } else S.notes.push('Ciudad Millenium (Edificio Platinum): no está en los datos de OSM de la zona');
  // ---------- el Parque Municipal de La Aurora: el centro del pueblo ----------
  const pk = byId(431239211, (t) => t.leisure === 'park') || named(/Parque Municipal.*Aurora|Parque Central.*Aurora/i, (t) => t.leisure === 'park');
  if (pk) {
    S.parque = { p: flat(pk.r), c: centroid(pk.r).map(r1) };
    hideIn(pk.r);
    const mun = nodeNamed(/Municipio.*Aurora|Sede Alterna/i);
    if (mun) S.pts.municipio = { x: r1(mun[0]), z: r1(mun[1]) };
  } else S.notes.push('Parque Municipal de La Aurora: no está en los datos de OSM de la zona');
  // ---------- el redondel de Natura: la isla de césped donde va el monumento del colibrí ----------
  // (no hay fuente pública con el sitio del monumento: va en el redondel de Natura, en la Av. Villa Club)
  const isl = byId(1435963379) || named(/Redondel de Natura/i, (t) => t.landuse === 'grass' || t.leisure === 'park');
  const rnd = byId(419262055) || named(/Redondel de Natura/i, (t) => t.junction === 'roundabout');
  const ringC = isl || rnd;
  if (ringC) {
    const [cx, cz] = centroid(ringC.r);
    let rr = Infinity;
    for (const [x, z] of ringC.r) rr = Math.min(rr, Math.hypot(x - cx, z - cz));
    if (!isl) rr -= 6;
    S.colibri = { x: r1(cx), z: r1(cz), r: r1(Math.max(4, rr)), osm: isl ? isl.w.id : rnd.w.id };
  } else S.notes.push('Redondel de Natura: no está en los datos de OSM de la zona (sin colibrí)');
  const mar = nodeNamed(/Monumento a las Mariposas/i);
  if (mar) S.pts.mariposas = { x: r1(mar[0]), z: r1(mar[1]) };

  // ---------- urbanizaciones: su centro y su entrada principal ----------
  const es = etapas.etapas || [];
  for (const u of Object.keys(URBS)) {
    const list = es.filter((e) => e.u === u);
    if (!list.length) { S.notes.push(`${URBS[u]}: sin contornos en OSM`); continue; }
    // el centro: el de la etapa más grande (las etapas de una misma urbanización pueden quedar separadas)
    const big = list.slice().sort((a, b) => b.r - a.r)[0];
    const G = (etapas.gates || []).filter((g) => g.main && !g.via && g.lane == null && list.some((e) => e.key === g.key)).sort((a, b) => b.w - a.w)[0];
    S.urbs[u] = { c: big.c, n: list.length, g: G ? [r1(G.x + G.ox * 14), r1(G.z + G.oz * 14)] : null };
  }
  if (!es.some((e) => e.u === 'cl' && /Pontiana/i.test(e.n))) S.notes.push('Casa Laguna: la etapa Pontiana no está hoy en OSM');
  return S;
}
