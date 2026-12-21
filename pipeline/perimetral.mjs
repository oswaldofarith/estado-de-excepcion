// La Perimetral norte y la vía a Daule, de la Prosperina a Pascuales: contornos y puntos de OpenStreetMap para lo que
// arma src/perimetral.js. El Mall El Fortín, el Hospital Universitario, la Entrada de la 8 (donde la Av. Casuarina sale
// de la Perimetral) y la zona industrial de la vía a Daule y de Pascuales: cada lote industrial de OSM con su portón,
// sus galpones (los edificios de OSM cuando el lote los tiene; si no, galpones que caben en el lote sin tapar calles)
// y, según lo que es, tanques, silos, chimeneas o piscinas de tratamiento. Todo se busca por nombre y etiqueta al
// construir: lo que OSM no trae no se inventa, queda en notes. Lo llama build-chunks.mjs y devuelve places.peri.
// También da perimetralNoFill: los lotes industriales de la zona no llevan fachadas de relleno.

// la zona: de la Prosperina (sur) a Pascuales y el puente Vicente Rocafuerte (norte), de la Casuarina al cruce
// con la Narcisa de Jesús
import { isDepot } from './carga.mjs';
import { duranLow } from './duran.mjs';

export const PERI_ZONE = { south: -2.1420, west: -79.9600, north: -2.0440, east: -79.9150 };
// y la vía a Daule del km 17 al 24 (pipeline/viadaule.mjs): El Rosado, Impromaf, RANSA, Unilever y Pingüino, la
// subestación Safando y Protisa; sus lotes llevan el mismo tratamiento (al este queda La Joya, que no entra)
export const PERI_EXTRA = [{ south: -2.0440, west: -79.9760, north: -2.0000, east: -79.9380 }];
// y la Vía a la Costa del km 10 al peaje de Chongón (pipeline/costa2.mjs): Cargill, Electroquil, Agripac, Pinturas
// Unidas, el terminal de Puerto Hondo y las demás (la planta de Holcim la arma src/costa2.js)
export const PERI_COSTA = { south: -2.2470, west: -80.0970, north: -2.1600, east: -79.9990 };
const COSTA_SKIP = new Set([831191494]);
// y el sur de Durán (pipeline/santay.mjs): las plantas y bodegas de la vía Durán–Tambo, Panorama y la vía a Virgen de
// Fátima (Agripac, Balanfarina, Electrolux, 3M, Sika, Novoparc, GrandPark…); el centro de Durán lo arma duran.mjs
export const PERI_DURAN = { south: -2.2150, west: -79.8620, north: -2.1700, east: -79.7880 };
const ZONES = [PERI_ZONE, ...PERI_EXTRA, PERI_COSTA, PERI_DURAN];
const IND = (t) => t && (t.landuse === 'industrial' || t.man_made === 'works' || t.industrial || t.power === 'plant' || t.power === 'substation' || t.man_made === 'wastewater_plant');

// los lotes industriales de la zona (para que el relleno de fachadas no los llene de casas)
export function perimetralNoFill({ ways, proj, wayRing, pointInRing }) {
  const boxes = ZONES.map((Z) => { const [x0, z0] = proj(Z.north, Z.west), [x1, z1] = proj(Z.south, Z.east); return [x0, z0, x1, z1]; });
  const inB = (x, z) => boxes.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  const lots = [];
  for (const w of ways.values()) {
    if (!IND(w.tags) || !w.nodes || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
    const r = wayRing(w);
    if (r.length < 3) continue;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
    if (!boxes.some(([x0, z0, x1, z1]) => !(c < x0 || a > x1 || d < z0 || b > z1))) continue;
    lots.push({ r, a, b, c, d });
  }
  return (x, z) => inB(x, z) && !duranLow(x, z) && lots.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
}

export function perimetral({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water }) {
  const S = { hide: [], front: {}, notes: [], aprox: [], spots: {}, lots: {}, bl: {}, osm: [], ind: [], amb: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const P = (lat, lon) => proj(lat, lon);
  const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
  const ZB = ZONES.map((Z) => [...P(Z.north, Z.west), ...P(Z.south, Z.east)]);
  const ZX0 = Math.min(...ZB.map((b) => b[0])), ZZ0 = Math.min(...ZB.map((b) => b[1])), ZX1 = Math.max(...ZB.map((b) => b[2])), ZZ1 = Math.max(...ZB.map((b) => b[3]));
  const inZ = (x, z) => ZB.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
  const [EX0, EZ0] = P(PERI_EXTRA[0].north, PERI_EXTRA[0].west), [EX1, EZ1] = P(PERI_EXTRA[0].south, PERI_EXTRA[0].east);
  const inExtra = (x, z) => x > EX0 && x < EX1 && z > EZ0 && z < EZ1;
  const [CX0, CZ0] = P(PERI_COSTA.north, PERI_COSTA.west), [CX1, CZ1] = P(PERI_COSTA.south, PERI_COSTA.east);
  const inCosta = (x, z) => x > CX0 && x < CX1 && z > CZ0 && z < CZ1;
  const [DX0, DZ0] = P(PERI_DURAN.north, PERI_DURAN.west), [DX1, DZ1] = P(PERI_DURAN.south, PERI_DURAN.east);
  const inDuran = (x, z) => x > DX0 && x < DX1 && z > DZ0 && z < DZ1 && !duranLow(x, z);
  const inZone = (r) => inZ(...centroid(r));
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const byId = (id) => { const w = ways.get(id); if (!w || !closed(w)) return null; const r = wayRing(w); return r && r.length > 2 && inZone(r) ? r : null; };
  const named = (re, extra = () => true) => {
    let best = null, ba = 0;
    for (const w of all) if (re.test(w.tags.name || '') && extra(w.tags)) { const r = wayRing(w); if (r && r.length > 2 && inZone(r) && area(r) > ba) { best = r; ba = area(r); } }
    return best;
  };
  const nodeNamed = (re, extra = () => true) => {
    for (const n of nodes.values()) if (n.tags && re.test(n.tags.name || '') && extra(n.tags)) { const p = P(n.lat, n.lon); if (inZ(...p)) return p; }
    return null;
  };
  const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };

  // ---------- agua ----------
  const rings = water.map((wa) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < wa.p.length; i += 2) { x0 = Math.min(x0, wa.p[i]); x1 = Math.max(x1, wa.p[i]); z0 = Math.min(z0, wa.p[i + 1]); z1 = Math.max(z1, wa.p[i + 1]); }
    return { p: wa.p, x0, z0, x1, z1 };
  }).filter((w) => w.x1 > ZX0 - 500 && w.x0 < ZX1 + 500 && w.z1 > ZZ0 - 500 && w.z0 < ZZ1 + 500);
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

  // ---------- edificios de los chunks de la zona (para taparlos donde va un modelo) ----------
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    x /= n; z /= n;
    if (inZ(x, z)) blds.push({ x, z, n: b.n || '', g: !!b.g, p: b.p });
  }
  const hidden = new Set();
  const hideAt = (o) => { const k = r1(o.x) + ',' + r1(o.z); if (!hidden.has(k)) { hidden.add(k); S.hide.push([r1(o.x), r1(o.z)]); } };
  const hideIn = (r, keep = null) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r) && !(keep && o.n && !keep.test(o.n))) hideAt(o); };
  // solo el relleno (las fachadas inventadas a lo largo de las calles), no los edificios de OSM
  const hideFill = (r) => { if (r) for (const o of blds) if (o.g && pointInRing(o.x, o.z, r)) hideAt(o); };

  // ---------- calles ----------
  const near = roadSegs.filter((s) => s.drive && inZ(s.a[0], s.a[1]));
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const nearRoad = (cx, cz, re, maxD = 400, minor = true) => {
    let best = null;
    for (const s of near) {
      if (s.bridge) continue;
      if (re && !re.test(s.name)) continue;
      if (!minor && /^(service|residential|living_street)/.test(s.type)) continue;
      if (Math.abs(s.a[0] - cx) > maxD || Math.abs(s.a[1] - cz) > maxD) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (d < maxD && (!best || d < best.d)) best = { d, px, pz, s };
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
    const cross = (s) => r.some((p, i) => { const q = r[(i + 1) % r.length]; return segX(p, q, s.a, s.b); });
    return !near.some((s) => Math.abs(s.a[0] - cx) < 250 && Math.abs(s.a[1] - cz) < 250 && (pts.some(([x, z]) => segDist(x, z, s)[0] < s.w / 2 + pad) || pointInRing(s.a[0], s.a[1], r) || pointInRing(s.b[0], s.b[1], r) || cross(s)));
  };
  // edificios de OSM de la zona (los de verdad, no los de relleno)
  const osmB = all.filter((w) => w.tags.building || w.tags['building:part']).map((w) => {
    const r = wayRing(w);
    return r && r.length > 2 && inZone(r) ? { r, lv: +w.tags['building:levels'] || 0, name: w.tags.name || '', id: w.id, t: w.tags } : null;
  }).filter(Boolean);
  const inLot = (lot, min = 40, ok = () => true) => osmB.filter((o) => pointInRing(...centroid(o.r), lot) && area(o.r) >= min && ok(o));

  // «body»: un edificio dentro del lote (la huella grande de OSM o un rectángulo libre con la fachada hacia la calle)
  const body = (key, lot, Lmax, Dmax, re) => {
    S.lots[key] = flat(lot);
    const [cx, cz] = centroid(lot);
    const best = frontTo(key, cx, cz, re);
    const ob = obb(lot);
    if (ob && ob.L > 1.8 * ob.W && best) {
      let nx = -ob.uz, nz = ob.ux;
      if ((best.px - cx) * nx + (best.pz - cz) * nz < 0) { nx = -nx; nz = -nz; }
      S.front[key] = [R2(nx), R2(nz)];
    }
    const [fx, fz] = S.front[key] || [0, 1];
    hideIn(lot);
    let out = null;
    const big = inLot(lot, 900).sort((a, b) => area(b.r) - area(a.r))[0];
    if (big) { S.osm.push(key); out = big.r; }
    if (!out) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of lot) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const cand = [];
      for (let x = x0; x <= x1; x += 5) for (let z = z0; z <= z1; z += 5) if (pointInRing(x, z, lot)) cand.push([x, z]);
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
  // un punto de OSM sin contorno: un lote aproximado alrededor (se avisa en aprox)
  const lotAround = (key, p, L, D) => {
    const q = nearRoad(p[0], p[1], null, 300, false) || nearRoad(p[0], p[1]);
    let fx = 0, fz = 1;
    if (q) { const l = Math.hypot(q.px - p[0], q.pz - p[1]) || 1; fx = (q.px - p[0]) / l; fz = (q.pz - p[1]) / l; }
    S.aprox.push(key);
    return rect(p[0], p[1], L, D, fx, fz);
  };

  // ---------- Mall El Fortín (OSM: «CC. Mall del Fortín», un lote comercial junto a la Perimetral) ----------
  {
    const retail = (t) => t.landuse === 'retail' || t.landuse === 'commercial' || t.shop === 'mall' || t.amenity === 'marketplace' || !!t.building;
    let lot = byId(431951771) || named(/Mall (del|el) Fort[ií]n|Fort[ií]n.*(Mall|C\.? ?C\.?)/i, retail);
    if (!lot) { const p = nodeNamed(/Mall (del|el) Fort[ií]n/i); if (p) lot = lotAround('mall', p, 150, 110); }
    if (lot) body('mall', lot, 110, 64, /Perimetral|Casuarina/i);
    else S.notes.push('OSM no trae el Mall El Fortín');
  }

  // ---------- Hospital Universitario de Guayaquil (Perimetral km 23) ----------
  {
    const isH = (t) => (t.amenity === 'hospital' || t.healthcare === 'hospital' || t.building === 'hospital' || !!t.building) && !/Semedic|UCSG|Cat[oó]lica/i.test(t.name || '');
    const re = /Hospital Universitario|Universitario de Guayaquil/i;
    let lot = named(re, isH);
    if (!lot) { const p = nodeNamed(re, isH); if (p) lot = lotAround('hosp', p, 140, 100); }
    if (lot) {
      const bs = inLot(lot, 300);
      body('hosp', lot, 96, 46, /Perimetral/i);
      if (bs.length > 1) S.bl.hosp = bs.map((o) => ({ p: flat(o.r), lv: o.lv, a: Math.round(area(o.r)) }));
      // la entrada de emergencia: al costado del edificio, hacia la calle, con la ambulancia
      const h = []; for (let i = 0; i < S.hosp.length; i += 2) h.push([S.hosp[i], S.hosp[i + 1]]);
      const [cx, cz] = centroid(h), [fx, fz] = S.front.hosp || [0, 1], ob = obb(h);
      const half = ob ? ob.W / 2 : 20, side = ob ? ob.L / 2 : 30;
      const ex = cx + fx * (half + 10) + -fz * side * 0.55, ez = cz + fz * (half + 10) + fx * side * 0.55;
      S.amb.hosp = { x: r1(ex), z: r1(ez), h: R2(Math.atan2(fz, fx)) };
    } else S.notes.push('OSM no trae el Hospital Universitario: no se modela');
  }

  // ---------- la zona industrial: los lotes de OSM con su portón, galpones y lo que los distingue ----------
  {
    const KIND = (t, n) => {
      if (/Petroecuador|Terminal|Combustible|Gasolin|\bGas\b|Petro|Lubric|Asfalt/i.test(n)) return 'tanks';
      if (t.power === 'plant' || /Central|Termo|Generaci[oó]n|El[eé]ctrica Pasc|Electroquil|EnergyQuil/i.test(n)) return 'power';
      if (t.power === 'substation' || /Sub ?estaci[oó]n/i.test(n)) return 'sub';
      if (t.man_made === 'wastewater_plant' || /Depuradora|Aguas Residuales|Tratamiento/i.test(n)) return 'water';
      if (/Pronaca|Agripac|Molin|Champion|Cacao|Harin|Alimento|Balancead|Grano|Arroz|Cereal|Silo|Az[uú]car|Cargill|Aquanutrition|Balnova/i.test(n)) return 'silos';
      if (/Cement|Hormig|Concret|Holcim|Intaco|Morter|Precreto|Ditelme/i.test(n)) return 'cement';
      return 'shed';
    };
    const cands = all.filter((w) => IND(w.tags)).map((w) => { const r = wayRing(w); return r && r.length > 2 && inZone(r) ? { r, a: area(r), t: w.tags, id: w.id } : null; })
      .filter((c) => c && c.a >= 2500 && c.a < 600000 && !COSTA_SKIP.has(c.id)).sort((a, b) => b.a - a.a);
    const taken = [];
    const pts = [];
    for (const nd of nodes.values()) {
      const t = nd.tags;
      if (!t || !t.name || !(t.man_made === 'works' || t.building === 'industrial' || t.industrial)) continue;
      const p = P(nd.lat, nd.lon);
      if (inExtra(...p) || inCosta(...p) || inDuran(...p)) pts.push([p[0], p[1], t.name.replace(/\s+/g, ' ').trim().replace(/^PINGUINO$/i, 'Pingüino').replace(/^UNILEVER$/i, 'Unilever')]);
    }
    // cada punto con nombre va al lote que lo contiene o, si cae entre lotes (Protisa), al más cercano a menos de 90 m
    const ptName = new Map();
    for (const [x, z, nm] of pts) {
      let best = cands.find((c) => pointInRing(x, z, c.r)), bd = 90;
      if (!best) for (const c of cands) for (const [a, b] of c.r) { const d = Math.hypot(a - x, b - z); if (d < bd) { bd = d; best = c; } }
      if (best) { if (!ptName.has(best.id)) ptName.set(best.id, []); if (!ptName.get(best.id).includes(nm)) ptName.get(best.id).push(nm); }
    }
    let n = 0, nc = 0, nd = 0;
    for (const c of cands) {
      // los patios de contenedores los arma carga.mjs (bloques de contenedores apilados, no galpones)
      if (isDepot(c.id, c.t)) continue;
      const [cx, cz] = centroid(c.r);
      // un lote dentro de otro (la planta dentro del predio): se queda el grande, con el nombre del chico si el grande no tiene
      const par = taken.find((o) => pointInRing(cx, cz, o.r));
      if (par) { if (!par.n && c.t.name) { par.n = c.t.name; par.kind = KIND(c.t, c.t.name); } continue; }
      if (wetPt(cx, cz)) continue;
      // en Durán, el centro (la estación, el malecón) lo arma duran.mjs
      const dur = inDuran(cx, cz);
      if (!dur && inZ(cx, cz) && !ZB.slice(0, -1).some(([x0, z0, x1, z1]) => cx > x0 && cx < x1 && cz > z0 && cz < z1)) continue;
      let name = (c.t.name || '').replace(/\s+/g, ' ').trim();
      // en la vía a Daule, un lote sin nombre toma el de las fábricas que OSM marca como punto dentro de él
      // (Unilever y Pingüino; Protisa, que OSM pone entre dos lotes)
      if (!name && (inExtra(cx, cz) || inCosta(cx, cz) || dur)) name = (ptName.get(c.id) || []).join(' - ');
      // la Vía a la Costa lleva su propia cuenta: no le quita lugar a la Perimetral y la vía a Daule
      const costa = !dur && inCosta(cx, cz);
      if (dur ? nd >= 140 : costa ? nc >= 120 : n >= 200) continue;
      if (dur) nd++; else if (costa) nc++; else n++;
      const o = { r: c.r, n: name, kind: KIND(c.t, name), id: c.id, costa, dur };
      taken.push(o);
    }
    const seed = (k) => { let a = k >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    for (const o of taken) {
      const lot = o.r, [cx, cz] = centroid(lot), key = 'i' + o.id;
      const best = frontTo(key, cx, cz, o.dur ? /Dur[aá]n|Tambo|Lapentti|F[aá]tima|Yaguachi|Panorama/i : o.costa ? /Costa|Chong[oó]n/i : /Perimetral|Daule|Casuarina|Pascuales/i);
      const [fx, fz] = S.front[key] || [0, 1];
      const R = seed(o.id);
      const ob = obb(lot);
      const ux = ob ? ob.ux : 1, uz = ob ? ob.uz : 0;
      // los edificios de OSM del lote se quedan como están (se dibujan con el resto de la ciudad)
      const ob2 = inLot(lot, 120);
      const sh = [], sp = [];
      const free = (r) => r.every(([a, b]) => pointInRing(a, b, lot)) && clearOf(r, 3) && !ob2.some((b) => b.r.some(([x, z]) => pointInRing(x, z, r)) || r.some(([x, z]) => pointInRing(x, z, b.r))) && !sh.some((s) => s.r.some(([x, z]) => pointInRing(x, z, r)) || r.some(([x, z]) => pointInRing(x, z, s.r)))
        && !sp.some(([a, b, c]) => r.some(([x, z]) => Math.hypot(x - a, z - b) < c + 2) || pointInRing(a, b, r));
      // lo que distingue a la planta: tanques, silos, chimeneas o piscinas, en lo que queda libre del lote
      const SPEC = { tanks: [6, 9, 13], silos: [5, 3.2, 4.2], power: [2, 2.2, 2.6], water: [3, 6, 10], sub: [0, 0, 0], cement: [2, 3.5, 4.5], shed: [o.n ? 1 : 0, 2.6, 3] }[o.kind];
      if (SPEC[0]) {
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const [x, z] of lot) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
        const rr = SPEC[1] + R() * (SPEC[2] - SPEC[1]);
        const gap = o.kind === 'silos' || o.kind === 'cement' ? rr * 2.3 : rr * 2.6;
        for (let x = x0 + rr; x <= x1 - rr && sp.length < SPEC[0]; x += gap) for (let z = z0 + rr; z <= z1 - rr && sp.length < SPEC[0]; z += gap) {
          const r = rect(x, z, rr * 2 + 2, rr * 2 + 2, 1, 0);
          if (!free(r) || sp.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + rr + 1.5)) continue;
          sp.push([r1(x), r1(z), R1(rr)]);
        }
      }
      if (!ob2.length) {
        // galpones: a lo largo del eje largo del lote, con calles internas entre uno y otro
        const big = (ob ? ob.W : 40) > 60;
        const L = Math.min(110, Math.max(24, (ob ? ob.L : 50) * (big ? 0.45 : 0.7))), W = Math.min(44, Math.max(16, (ob ? ob.W : 30) * (big ? 0.38 : 0.6)));
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const [x, z] of lot) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
        const want = o.kind === 'shed' || o.kind === 'cement' ? 5 : 2;
        for (let k = 1; k >= 0.45 && sh.length < want; k -= 0.11) {
          const step = Math.max(8, Math.min(W, L) * k * 0.5);
          for (let x = x0; x <= x1 && sh.length < want; x += step) for (let z = z0; z <= z1 && sh.length < want; z += step) {
            const r = rect(x, z, L * k, W * k, -uz, ux); // eje largo a lo largo del lote
            if (free(r)) sh.push({ r, h: R1(8 + R() * 5) });
          }
        }
      }
      hideFill(lot);
      for (const s of sh) hideIn(s.r);
      // el portón: el punto del borde del lote más cercano a la calle
      let gate = null;
      if (best && best.d < 400) {
        let bd = Infinity;
        for (let i = 0; i < lot.length; i++) {
          const p = lot[i], q = lot[(i + 1) % lot.length];
          const [d, gx, gz] = segDist(best.px, best.pz, { a: p, b: q });
          if (d < bd && !wetPt(gx, gz)) { bd = d; gate = [r1(gx), r1(gz)]; }
        }
        if (bd > 120) gate = null;
      }
      S.ind.push({ k: key, n: o.n, kind: o.kind, lot: flat(lot), sh: sh.map((s) => ({ p: flat(s.r), h: s.h })), sp, gate, f: [R2(fx), R2(fz)], ob: ob2.length, ...(o.dur ? { z: 'duran' } : o.costa ? { z: 'costa' } : {}) });
    }
    if (!S.ind.length) S.notes.push('OSM no trae lotes industriales en la zona');
  }
  function R1(v) { return Math.round(v * 10) / 10; }

  // ---------- lo que queda montado sobre un modelo (aunque su centro caiga afuera del lote) también se tapa ----------
  {
    const inF = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
    const over = (a, b) => { for (let i = 0; i < a.length; i += 2) if (inF(a[i], a[i + 1], b)) return true; for (let i = 0; i < b.length; i += 2) if (inF(b[i], b[i + 1], a)) return true; return false; };
    const solids = [];
    for (const k of ['mall', 'hosp']) if (S[k]) solids.push(S[k]);
    for (const o of S.ind) for (const s of o.sh) solids.push(s.p);
    for (const o of blds) {
      const k = r1(o.x) + ',' + r1(o.z);
      if (hidden.has(k)) continue;
      const sp = o.p.map((v, i) => (i % 2 ? o.z + (v - o.z) * 0.95 : o.x + (v - o.x) * 0.95));
      if (solids.some((r) => Math.abs(r[0] - o.x) < 300 && Math.abs(r[1] - o.z) < 300 && over(sp, r))) hideAt(o);
    }
  }

  // ---------- dónde aparece el jugador con ?en= de una planta: delante del portón, fuera de cualquier edificio ----------
  {
    const inF2 = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
    const freeAt = (x, z) => !blds.some((o) => Math.abs(o.x - x) < 80 && Math.abs(o.z - z) < 80 && !hidden.has(r1(o.x) + ',' + r1(o.z)) && inF2(x, z, o.p))
      && !S.ind.some((q) => q.sh.some((s) => inF2(x, z, s.p)) || q.sp.some(([sx, sz, sr]) => Math.hypot(x - sx, z - sz) < sr + 2));
    for (const o of S.ind) {
      if (!o.n || !o.gate) continue;
      const [gx, gz] = o.gate, [fx, fz] = o.f;
      search: for (const d of [22, 30, 14, 40, 55]) for (const s of [0, 8, -8, 16, -16]) {
        const x = gx + fx * d - fz * s, z = gz + fz * d + fx * s;
        if (!wetPt(x, z) && freeAt(x, z)) { o.st = [r1(x), r1(z)]; break search; }
      }
    }
  }

  // ---------- la Entrada de la 8: donde la Av. Casuarina sale de la Perimetral hacia Monte Sinaí ----------
  {
    const cas = near.filter((s) => /Casuarina/i.test(s.name)), per = near.filter((s) => /Perimetral/i.test(s.name));
    let best = null;
    for (const a of cas) for (const p of [a.a, a.b]) for (const s of per) { const [d, px, pz] = segDist(p[0], p[1], s); if (d < 80 && (!best || d < best.d)) best = { d, px, pz, a }; }
    if (best) {
      // hacia dónde sale la Casuarina (lejos de la Perimetral)
      const far = Math.hypot(best.a.a[0] - best.px, best.a.a[1] - best.pz) > Math.hypot(best.a.b[0] - best.px, best.a.b[1] - best.pz) ? best.a.a : best.a.b;
      const dx = far[0] - best.px, dz = far[1] - best.pz, l = Math.hypot(dx, dz) || 1;
      S.ocho = { x: r1(best.px), z: r1(best.pz), dx: R2(dx / l), dz: R2(dz / l), w: R1(best.a.w || 12) };
    } else {
      // OSM no une las dos calles con nombre: el lugar del caserío «Entrada de la 8»
      const [x, z] = P(-2.1198, -79.9497), q = nearRoad(x, z, /Perimetral|Casuarina/i, 400) || nearRoad(x, z, null, 300, false);
      if (q) { S.ocho = { x: r1(q.px), z: r1(q.pz), dx: 1, dz: 0, w: 12 }; S.aprox.push('ocho'); }
      else S.notes.push('sin la Av. Casuarina ni la Perimetral cerca de la Entrada de la 8');
    }
  }

  // ---------- puntos para ?en= ----------
  const spot = (k, lat, lon, re) => {
    const [x, z] = P(lat, lon);
    const q = (re && nearRoad(x, z, re, 700)) || nearRoad(x, z, null, 300, false) || nearRoad(x, z, null, 300);
    if (q) S.spots[k] = { x: r1(q.px), z: r1(q.pz) };
    else S.notes.push('sin calle para ?en=' + k);
  };
  spot('perimetral', -2.1040, -79.9470, /Perimetral/i);
  spot('perimetralnorte', -2.0880, -79.9420, /Perimetral/i);
  spot('viaadaule', -2.1050, -79.9370, /Daule/i);
  spot('pascuales', -2.0700, -79.9345, null);
  spot('prosperina', -2.1385, -79.9395, null);
  spot('laflorida', -2.1265, -79.9330, null);
  spot('panchojacome', -2.1309, -79.9455, null);
  spot('montebello', -2.0866, -79.9425, null);
  spot('bastionpopular', -2.0933, -79.9257, null);
  spot('elfortin', -2.1146, -79.9528, null);
  spot('zonaindustrial', -2.0640, -79.9440, /Daule|Perimetral/i);
  // donde la Perimetral se encuentra con la Narcisa de Jesús y la Francisco de Orellana, y el puente hacia La Aurora
  {
    const br = all.find((w) => /Vicente Rocafuerte/i.test(w.tags.name || '') && (w.tags.man_made === 'bridge' || w.tags.bridge));
    const brw = br ? null : [...ways.values()].find((w) => w.tags && /Vicente Rocafuerte/i.test(w.tags.name || '') && w.tags.bridge && w.nodes);
    const bp = br ? centroid(wayRing(br)) : brw ? centroid(wayRing(brw)) : P(-2.0626, -79.9255);
    if (!br && !brw) S.aprox.push('puente');
    const q = nearRoad(bp[0], bp[1], null, 400, false);
    if (q) S.spots.puentevicenterocafuerte = { x: r1(q.px), z: r1(q.pz) };
    S.puente = [r1(bp[0]), r1(bp[1])];
  }
  spot('narcisadejesus', -2.0745, -79.9195, /Narcisa/i);
  spot('franciscodeorellana', -2.0660, -79.9250, /Orellana/i);
  return S;
}
