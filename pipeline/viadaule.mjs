// La vía a Daule de Pascuales al Zoológico El Pantanal (km 17 a 24): contornos y puntos de OpenStreetMap para lo que
// arma src/viadaule.js. La Penitenciaría del Litoral y la Regional (Centro de Privación de la Libertad Zona 8) con
// sus muros, sus pabellones (los edificios de OSM) y su portón hacia la vía, donde va el puesto militar; La Roca, que
// OSM no tiene: un recuadro libre junto a la Regional (la prensa la ubica «a pocos metros» de ella, en el km 17); las
// etapas amuralladas de Ciudad Santiago (VIII, XI, XII, XIII y la del este) con el mismo cálculo de muros y portadas
// de La Aurora (pipeline/aurora.mjs); los dos lotes del Parque Empresarial California (km 11,5) con sus bloques de
// bodegas; el Zoológico El Pantanal, el Lago de Capeira, el Guayaquil Country Club y Los Lojas. Las industrias del
// camino (El Rosado, RANSA, Unilever y Pingüino, Protisa...) las trata pipeline/perimetral.mjs con su zona extra.
// Todo se busca por nombre, etiqueta o id al construir: lo que OSM no trae no se inventa, queda en notes (salvo La
// Roca, que va aproximada y así lo dice aprox).
// Lo llama build-chunks.mjs: viadauleRings para los muros de Ciudad Santiago (antes del relleno de casas),
// viadauleNoFill para que el relleno no ponga casas en las cárceles, las bodegas ni el zoológico, y viadaule al
// final (places.viadaule).
import { ORIGIN } from './config.mjs';

// la zona: de la Penitenciaría (sur) al Zoológico El Pantanal (norte), del Lago de Capeira (oeste) al Daule (este);
// más al sur, en la Perimetral, el Parque California
export const VD_ZONE = { south: -2.0560, west: -79.9760, north: -2.0000, east: -79.9300 };
export const CAL_ZONE = { south: -2.1040, west: -79.9420, north: -2.0940, east: -79.9340 };
// el tramo nuevo de la vía (del km 17 al norte): sin fachadas de relleno a lo largo de la troncal
export const VD_NEW = { south: -2.0440, west: -79.9760, north: -2.0000, east: -79.9300 };
// Ciudad Santiago: casas de urbanización en el relleno
export const CS_BOX = { south: -2.0290, west: -79.9500, north: -2.0190, east: -79.9370 };

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const box = (Z) => { const [x0, z0] = P(Z.north, Z.west), [x1, z1] = P(Z.south, Z.east); return (x, z) => x > x0 && x < x1 && z > z0 && z < z1; };
const inVD = box(VD_ZONE), inCal = box(CAL_ZONE), inNew = box(VD_NEW);
const inZ = (x, z) => inVD(x, z) || inCal(x, z);
export const vdNewArea = (x, z) => inNew(x, z);
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };

// las cárceles (OSM: amenity=prison) y el Parque California, por id y, si cambia, por nombre
const PRISONS = [
  ['peni', 46012320, /Penitenciar[ií]a del Litoral/i, 'Penitenciaría del Litoral'],
  ['regional', 832326725, /Privaci[oó]n de la Libertad.*Zona 8|C[aá]rcel Regional|Regional/i, 'Cárcel Regional (CPL Zona 8)'],
];
const CAL = [
  ['cal1', 45818501, /^Parque California 1$/i, 'Parque California 1'],
  ['cal2', 45819141, /^Parque California 2$/i, 'Parque California 2'],
];
const CS = (n) => /^Ciudad Santiago\b/i.test(n || '');

// los contornos con muro de Ciudad Santiago (para aurora()): las etapas con nombre y la del este, sin nombre en OSM
// pero amurallada junto a los clubes de Las Peñas y Ría
export function viadauleRings({ ways, wayRing }) {
  const out = [];
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !closed(w) || t.landuse !== 'residential') continue;
    const named = CS(t.name), east = !t.name && t.barrier === 'wall';
    if (!named && !east) continue;
    // la del contorno general («Ciudad Santiago», sin muro) no: las etapas ya llevan el suyo
    if (named && t.barrier !== 'wall') continue;
    const ring = wayRing(w);
    if (!ring || ring.length < 3) continue;
    const [cx, cz] = cen(ring);
    if (!box(CS_BOX)(cx, cz)) continue;
    const a = area(ring);
    if (a < 2000) continue;
    const name = named ? t.name.replace(/\s+/g, ' ').trim() : 'Ciudad Santiago';
    const m = name.match(/\b([IVXL]+)$/);
    out.push({ key: 'vd-cs-' + (m ? m[1].toLowerCase() : 'este'), name, urb: 'cs', id: w.id, wall: true, ring, a });
  }
  return out.sort((p, q) => (p.key < q.key ? -1 : 1));
}

// sin casas de relleno: las cárceles (y sus pabellones, que OSM marca como residenciales), La Roca, el Parque
// California, el zoológico, el Country Club y el reservorio
export function viadauleNoFill({ ways, wayRing, pointInRing, roca }) {
  const lots = [];
  const add = (r) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
    lots.push({ r, a, b, c, d });
  };
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !closed(w)) continue;
    if (!(t.amenity === 'prison' || /^Pabell[oó]n \d/i.test(t.name || '') || CAL.some(([, id]) => id === w.id) || t.tourism === 'zoo' || /Country Club/i.test(t.name || '') || t.landuse === 'quarry')) continue;
    const r = wayRing(w);
    if (!r || r.length < 3 || !inZ(...cen(r))) continue;
    add(r);
  }
  if (roca) add(roca);
  return (x, z) => inZ(x, z) && lots.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
}

// La Roca: OSM no la tiene. La prensa la ubica en el km 17, «a pocos metros» de la Regional, con tres muros, torres de
// vigilancia y celdas individuales para unos 150 presos. Va en el primer recuadro libre (sin calles ni edificios de
// OSM) al este o al norte de la Regional; se calcula antes del relleno para que no lo pise ninguna casa.
export function laRoca({ ways, wayRing, roadSegs, pointInRing, centroid }) {
  const w = ways.get(832326725);
  let reg = w && closed(w) ? wayRing(w) : null;
  if (!reg) for (const v of ways.values()) if (v.tags && v.tags.amenity === 'prison' && /Zona 8|Regional/i.test(v.tags.name || '') && closed(v)) { reg = wayRing(v); break; }
  if (!reg) return null;
  const [cx, cz] = centroid(reg);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of reg) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  // edificios y cárceles de OSM cerca
  const obst = [];
  for (const v of ways.values()) {
    if (!v.tags || !closed(v) || !(v.tags.building || v.tags.amenity === 'prison' || v.tags.landuse)) continue;
    const r = wayRing(v);
    if (!r || r.length < 3) continue;
    const [ox, oz] = cen(r);
    if (Math.abs(ox - cx) < 600 && Math.abs(oz - cz) < 600) obst.push(r);
  }
  const segs = roadSegs.filter((s) => Math.abs(s.a[0] - cx) < 700 && Math.abs(s.a[1] - cz) < 700);
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t);
  };
  const L = 110, D = 84;
  const rectAt = (x, z) => [[x - L / 2, z - D / 2], [x + L / 2, z - D / 2], [x + L / 2, z + D / 2], [x - L / 2, z + D / 2]];
  const free = (r) => {
    const pts = [...r, ...r.map((p, i) => { const q = r[(i + 1) % 4]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }), cen(r)];
    for (let u = 0.25; u < 1; u += 0.25) for (let v = 0.25; v < 1; v += 0.25) pts.push([r[0][0] + L * u, r[0][1] + D * v]);
    if (segs.some((s) => pts.some(([x, z]) => segDist(x, z, s) < s.w / 2 + 6) || pointInRing(s.a[0], s.a[1], r))) return false;
    return !obst.some((o) => o.some(([x, z]) => pointInRing(x, z, r)) || pts.some(([x, z]) => pointInRing(x, z, o)));
  };
  // primero al este de la Regional (detrás, lejos de la vía), luego al norte
  const cand = [];
  for (let d = 15; d <= 220; d += 10) for (const s of [0, 20, -20, 40, -40, 60, -60]) {
    cand.push([x1 + d + L / 2, cz + s, d]);
    cand.push([cx + s, z0 - d - D / 2, d + 5]);
  }
  cand.sort((a, b) => a[2] - b[2]);
  for (const [x, z] of cand) { const r = rectAt(x, z); if (free(r)) return r; }
  return null;
}

export function viadaule({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas, roca }) {
  const S = { hide: [], notes: [], aprox: [], spots: {}, carceles: [], cal: [], urbs: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const byId = (id, test = () => true) => { const w = ways.get(id); if (!w || !closed(w) || !w.tags || !test(w.tags)) return null; const r = wayRing(w); return r && r.length > 2 && inZ(...centroid(r)) ? r : null; };
  const named = (re, test = () => true) => {
    let out = null, ba = 0;
    for (const w of all) if (re.test(w.tags.name || '') && test(w.tags)) { const r = wayRing(w); if (r && r.length > 2 && inZ(...centroid(r)) && area(r) > ba) { out = r; ba = area(r); } }
    return out;
  };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const near = roadSegs.filter((s) => inZ((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2));
  const drive = near.filter((s) => s.drive && !s.bridge);
  const nearRoad = (x, z, re, maxD = 400, test = () => true) => {
    let best = null;
    for (const s of drive) {
      if (re && !re.test(s.name)) continue;
      if (!test(s)) continue;
      if (Math.abs(s.a[0] - x) > maxD + 300 || Math.abs(s.a[1] - z) > maxD + 300) continue;
      const [d, px, pz] = segDist(x, z, s);
      if (d <= maxD && (!best || d < best.d)) best = { d, px, pz, s };
    }
    return best;
  };
  const roadAt = (x, z, pad = 2.5) => drive.some((s) => Math.abs(s.a[0] - x) < 200 && Math.abs(s.a[1] - z) < 200 && segDist(x, z, s)[0] < s.w / 2 + pad);

  // ---------- edificios de los chunks (para taparlos donde va un modelo) ----------
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (inZ(x / n, z / n)) blds.push({ x: x / n, z: z / n, g: !!b.g, p: b.p });
  }
  const hidden = new Set();
  const hideIn = (r, onlyFill = false) => {
    for (const o of blds) {
      if ((onlyFill && !o.g) || !pointInRing(o.x, o.z, r)) continue;
      const k = r1(o.x) + ',' + r1(o.z);
      if (hidden.has(k)) continue;
      hidden.add(k); S.hide.push([r1(o.x), r1(o.z)]);
    }
  };
  const osmB = all.filter((w) => w.tags.building).map((w) => { const r = wayRing(w); return r && r.length > 2 && inZ(...centroid(r)) ? { r, lv: +w.tags['building:levels'] || 0, name: (w.tags.name || '').trim(), id: w.id } : null; }).filter(Boolean);
  const inLot = (lot, min = 20) => osmB.filter((o) => pointInRing(...centroid(o.r), lot) && area(o.r) >= min);

  // el portón de un contorno: donde una calle (no la troncal) cruza el borde, el más cercano a la vía a Daule; si no
  // hay, el punto del borde más cercano a la vía. Devuelve el punto, la normal hacia afuera y la calle.
  const VIA = /V[ií]a a Daule|Daule|Modesto Luque|Perimetral/i;
  const gateOf = (ring, re = VIA) => {
    const n = ring.length, [cx, cz] = centroid(ring);
    const outward = (p, q) => {
      let nx = q[1] - p[1], nz = -(q[0] - p[0]);
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      if (pointInRing(mx + nx * 2, mz + nz * 2, ring)) { nx = -nx; nz = -nz; }
      return [nx, nz];
    };
    const via = drive.filter((s) => re.test(s.name));
    const dVia = (x, z) => { let d = Infinity; for (const s of via) if (Math.abs(s.a[0] - x) < 900 && Math.abs(s.a[1] - z) < 900) d = Math.min(d, segDist(x, z, s)[0]); return d; };
    let best = null;
    for (let i = 0; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n];
      for (const s of drive) {
        if (/^trunk/.test(s.type) || re.test(s.name)) continue;
        if (Math.abs(s.a[0] - cx) > 900 || Math.abs(s.a[1] - cz) > 900) continue;
        const rx = q[0] - p[0], rz = q[1] - p[1], sx = s.b[0] - s.a[0], sz = s.b[1] - s.a[1], den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s.a[0] - p[0]) * sz - (s.a[1] - p[1]) * sx) / den, u = ((s.a[0] - p[0]) * rz - (s.a[1] - p[1]) * rx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = p[0] + rx * t, z = p[1] + rz * t, d = dVia(x, z), o = outward(p, q);
        // una calle entre dos lotes vecinos (los dos del Parque California) no es la entrada
        if (rings.some((r) => r !== ring && pointInRing(x + o[0] * 6, z + o[1] * 6, r))) continue;
        if (d < 260 && (!best || d < best.d)) best = { x, z, d, o, w: s.w };
      }
    }
    if (!best) {
      for (let i = 0; i < n; i++) {
        const p = ring[i], q = ring[(i + 1) % n];
        for (let k = 0; k <= 8; k++) {
          const x = p[0] + ((q[0] - p[0]) * k) / 8, z = p[1] + ((q[1] - p[1]) * k) / 8, d = dVia(x, z), o = outward(p, q);
          if (rings.some((r) => r !== ring && pointInRing(x + o[0] * 6, z + o[1] * 6, r))) continue;
          if (!best || d < best.d) best = { x, z, d, o, w: 8 };
        }
      }
      if (best) best.aprox = true;
    }
    if (!best) return null;
    return { x: r1(best.x), z: r1(best.z), ox: R2(best.o[0]), oz: R2(best.o[1]), w: r1(Math.max(6, Math.min(best.w || 8, 12))) };
  };
  // un punto libre afuera del portón (ni en una calle ni dentro de un contorno): el puesto militar, sus camionetas
  const rings = [];
  const freeOut = (x, z) => !roadAt(x, z, 3) && !rings.some((r) => pointInRing(x, z, r));
  const postOf = (G) => {
    const tx = -G.oz, tz = G.ox;
    for (const d of [9, 13, 17, 22, 28, 35]) for (const s of [G.w / 2 + 8, -(G.w / 2 + 8), G.w / 2 + 16, -(G.w / 2 + 16), 0]) {
      const x = G.x + G.ox * d + tx * s, z = G.z + G.oz * d + tz * s;
      // la camioneta (5,4 m) y los soldados alrededor: libre en un radio de 4 m
      if ([[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => freeOut(x + a, z + b))) {
        // mirando hacia el portón
        return { x: r1(x), z: r1(z), a: R2(Math.atan2(G.z - z, G.x - x)) };
      }
    }
    return null;
  };
  // guardias afuera del muro: en las esquinas, un poco hacia afuera, donde no pasa una calle
  const guardsOf = (ring, n0 = 4) => {
    const out = [], [cx, cz] = centroid(ring);
    const corners = ring.map((p, i) => {
      const a = ring[(i - 1 + ring.length) % ring.length], b = ring[(i + 1) % ring.length];
      const t = Math.abs(Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]));
      return { p, t: Math.min(t, 2 * Math.PI - t) };
    }).filter((c) => c.t > 0.5).sort((a, b) => b.t - a.t);
    for (const { p } of corners) {
      if (out.length >= n0) break;
      const dx = p[0] - cx, dz = p[1] - cz, l = Math.hypot(dx, dz) || 1;
      for (const d of [6, 9, 12]) {
        const x = p[0] + (dx / l) * d, z = p[1] + (dz / l) * d;
        if (freeOut(x, z) && !out.some((o) => Math.hypot(o[0] - x, o[1] - z) < 60)) { out.push([r1(x), r1(z), R2(Math.atan2(dz, dx))]); break; }
      }
    }
    return out;
  };

  // ---------- las cárceles ----------
  const found = [];
  for (const [k, id, re, name] of PRISONS) {
    const r = byId(id, (t) => t.amenity === 'prison') || named(re, (t) => t.amenity === 'prison');
    if (!r) { S.notes.push(`${name}: no está en los datos de OSM`); continue; }
    found.push({ k, name, r });
    rings.push(r);
  }
  if (roca) { found.push({ k: 'roca', name: 'La Roca', r: roca, aprox: true }); rings.push(roca); S.aprox.push('roca'); }
  else S.notes.push('La Roca: no hubo un recuadro libre junto a la Regional');
  for (const C of found) {
    const G = gateOf(C.r);
    if (G && G.aprox) S.aprox.push('portón ' + C.k);
    // los pabellones: los edificios de OSM dentro del muro, con su forma (se tapan los genéricos de la ciudad)
    const bl = inLot(C.r, 25);
    hideIn(C.r);
    const post = G && postOf(G);
    if (G && !post) S.notes.push('sin lugar libre para el puesto militar de ' + C.name);
    S.carceles.push({
      k: C.k, n: C.name, p: flat(C.r), c: centroid(C.r).map(r1), gate: G, post, guards: guardsOf(C.r, C.k === 'roca' ? 2 : 4),
      bl: bl.map((o) => ({ p: flat(o.r), a: Math.round(area(o.r)), lv: o.lv })), aprox: !!C.aprox,
    });
  }
  // los pabellones de la Penitenciaría (OSM los marca como polígonos «Pabellón 01» a «Pabellón 12»): sus números
  const pabs = all.filter((w) => /^Pabell[oó]n \d+/i.test(w.tags.name || '')).map((w) => { const r = wayRing(w); return r && r.length > 2 && inZ(...centroid(r)) ? { n: w.tags.name.match(/\d+/)[0].padStart(2, '0'), c: centroid(r).map(r1) } : null; }).filter(Boolean);
  const peni = S.carceles.find((c) => c.k === 'peni');
  if (peni) peni.pab = pabs.filter((q) => pointInRing(q.c[0], q.c[1], (() => { const o = []; for (let i = 0; i < peni.p.length; i += 2) o.push([peni.p[i], peni.p[i + 1]]); return o; })()));

  // ---------- el Parque Empresarial California (km 11,5): dos lotes de bodegas con sus bloques ----------
  const calLots = CAL.map(([k, id, re, name]) => { const lot = byId(id) || named(re); if (!lot) S.notes.push(`${name}: no está en los datos de OSM`); else rings.push(lot); return lot; });
  for (const [i, [k, , , name]] of CAL.entries()) {
    const lot = calLots[i];
    if (!lot) continue;
    const bl = inLot(lot, 150);
    hideIn(lot);
    const G = gateOf(lot);
    S.cal.push({ k, n: name, lot: flat(lot), c: centroid(lot).map(r1), gate: G, bl: bl.map((o) => ({ p: flat(o.r), n: o.name, a: Math.round(area(o.r)) })) });
  }

  // ---------- el Zoológico El Pantanal ----------
  {
    let r = null, ap = false;
    for (const w of all) if (w.tags.tourism === 'zoo' && /Pantanal/i.test(w.tags.name || '')) { const q = wayRing(w); if (q && q.length > 2 && inZ(...centroid(q))) { r = q; break; } }
    if (!r) {
      // los datos de esta descarga no traen su contorno: el recuadro de OSM (way 46032949), aproximado
      const [x0, z0] = P(-2.001627, -79.9653463), [x1, z1] = P(-2.0040782, -79.9631144);
      r = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; ap = true; S.aprox.push('zoo');
    }
    hideIn(r, true);
    const G = gateOf(r);
    S.zoo = { p: flat(r), c: centroid(r).map(r1), gate: G, aprox: ap };
  }
  // ---------- el Lago de Capeira, el Country Club, Los Lojas: su centro y un punto en la calle ----------
  const spotNear = (k, x, z, re, maxD = 600) => {
    const q = (re && nearRoad(x, z, re, maxD)) || nearRoad(x, z, null, maxD, (s) => !/^trunk/.test(s.type)) || nearRoad(x, z, null, maxD);
    if (q) S.spots[k] = [r1(q.px), r1(q.pz)];
    else S.notes.push('sin calle para ?en=' + k);
  };
  {
    const r = byId(46032959, (t) => t.natural === 'water') || named(/Lago de Capeira/i, (t) => t.natural === 'water');
    if (r) { S.capeira = { c: centroid(r).map(r1), r: r1(Math.sqrt(area(r) / Math.PI)) }; spotNear('capeira', ...centroid(r), null, 500); }
    else S.notes.push('Lago de Capeira: no está en los datos de OSM');
  }
  {
    const r = byId(46027858) || named(/Guayaquil Country Club/i);
    if (r) { S.country = { c: centroid(r).map(r1), r: r1(Math.sqrt(area(r) / Math.PI)) }; spotNear('country', ...centroid(r), /Daule/i, 900); }
    else S.notes.push('Guayaquil Country Club: no está en los datos de OSM');
  }
  {
    const w = [...ways.values()].find((v) => v.tags && /^Las Lojas$/i.test(v.tags.name || '') && v.tags.highway);
    const c = w ? P(-2.0136, -79.9414) : null;
    if (c) spotNear('lojas', c[0], c[1], null, 200);
    else S.notes.push('Los Lojas: sin su calle en OSM');
  }
  {
    const r = byId(46027866, (t) => t.natural === 'water');
    if (r) S.reservorio = { c: centroid(r).map(r1) };
  }
  // la vía a Daule: el km 17 (la entrada a las cárceles) y el redondel del km 24 (El Pantanal)
  spotNear('via17', ...P(-2.0440, -79.9484), /Daule/i, 200);
  spotNear('via22', ...P(-2.0125, -79.9599), /Daule/i, 200);

  // ---------- Ciudad Santiago: su centro y su entrada principal ----------
  const es = (etapas && etapas.etapas) || [];
  if (es.length) {
    const big = es.slice().sort((a, b) => b.r - a.r)[0];
    const G = (etapas.gates || []).filter((g) => g.main && !g.via && g.lane == null && es.some((e) => e.key === g.key)).sort((a, b) => b.w - a.w)[0]
      || (etapas.gates || []).find((g) => es.some((e) => e.key === g.key));
    S.urbs.cs = { c: big.c, n: es.length, g: G ? [r1(G.x + G.ox * 14), r1(G.z + G.oz * 14)] : null };
  } else S.notes.push('Ciudad Santiago: sin etapas amuralladas en OSM');
  return S;
}
