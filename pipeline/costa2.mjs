// La Vía a la Costa del km 10 (Terra Nostra) al peaje de Chongón (km 26): contornos y puntos de OpenStreetMap para
// lo que arma src/costa2.js. Las urbanizaciones cerradas del camino (Terra Nostra, Puerto Seymour, Vía al Sol,
// Costasol, Alba de la Costa, Costamar, Valle Alto, Villas del Bosque, Ciudad Olimpo, Faro del Porto, Villa Blanca,
// Vía di Vento, Paseo del Sol, Boquetto...) con el mismo cálculo de muros y portadas de La Aurora (pipeline/aurora.mjs);
// la planta de cemento de Holcim, las canteras (Caliza Huayco, Minas San Antonio y la de Holcim al pie de la
// cordillera de Chongón), Puerto Hondo con su parque acuático y su mirador, el peaje de Chongón (los carriles
// cubiertos de OSM) y el pueblo de Chongón. Las industrias del camino (Cargill, Electroquil, Agripac, Pinturas
// Unidas...) las trata pipeline/perimetral.mjs con su zona de la Costa. Todo se busca por nombre, etiqueta o id al
// construir: lo que OSM no trae no se inventa, queda en notes; lo aproximado queda en aprox.
// Lo llama build-chunks.mjs: costa2Rings para los muros (antes del relleno de casas), costa2NoFill y costa2Kind para
// el relleno (casas solo dentro de las urbanizaciones, las cooperativas y los dos pueblos) y costa2 al final
// (places.costa2).
import { ORIGIN } from './config.mjs';

// la zona: al oeste de donde terminaba el mapa (Laguna Club, km 10) hasta el peaje y el pueblo de Chongón
export const C2_ZONE = { south: -2.2470, west: -80.0970, north: -2.1600, east: -79.9990 };
// los dos pueblos: casas de barrio en el relleno
const VILLAGES = [
  { key: 'puertohondo', lat: -2.1908, lon: -80.0248, r: 420 },
  { key: 'chongon', lat: -2.2362, lon: -80.0772, r: 650 },
];

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const [ZX0, ZZ0] = P(C2_ZONE.north, C2_ZONE.west), [ZX1, ZZ1] = P(C2_ZONE.south, C2_ZONE.east);
const inZ = (x, z) => x > ZX0 && x < ZX1 && z > ZZ0 && z < ZZ1;
const VIL = VILLAGES.map((v) => { const [x, z] = P(v.lat, v.lon); return { ...v, x, z }; });
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const URB_RE = /^(Urbanizaci[oó]n|Urb\.?|Cdla\.?|Ciudadela|Conjunto Residencial)\s*/i;
// el nombre como se dice: sin «Urb.», con tildes y espacios arreglados
export const c2Name = (n) => (n || '').replace(URB_RE, '').replace(/\s+-\s+/g, ' ').replace(/Etapa(?=[A-Z])/g, 'Etapa ').replace(/^TerraNostra$/i, 'Terra Nostra')
  .replace(/^Via al Sol$/i, 'Vía al Sol').replace(/^Via Di Vento/i, 'Vía di Vento').replace(/^Los [ÁA]ngeles$/i, 'Los Ángeles').replace(/\s+/g, ' ').trim();
// la urbanización a la que pertenece una etapa (Valle Alto, Villas del Bosque, Ciudad Olimpo, Vía di Vento...)
const urbOf = (n) => slug(n.replace(/\s*(Etapa|Fase)\b.*$/i, '').replace(/\s+\d+$/, ''));

// los contornos de las urbanizaciones para aurora(): las residenciales con nombre de urbanización, o sin nombre pero
// con muro; no las cooperativas (barrios sin muro de urbanización), ni el lote «a futuro desarrollo», ni los contornos
// generales sin muro que encierran a otros (Costanera)
export function costa2Rings({ ways, wayRing }) {
  const found = [];
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !closed(w) || t.landuse !== 'residential') continue;
    const nm = (t.name || '').trim();
    if (/^Coop\b|Futuro Desarrollo/i.test(nm)) continue;
    const named = URB_RE.test(nm);
    if (!named && !(t.barrier === 'wall' && !nm)) continue;
    const ring = wayRing(w);
    if (!ring || ring.length < 3) continue;
    const [cx, cz] = cen(ring);
    if (!inZ(cx, cz)) continue;
    const a = area(ring);
    if (a < 2000 || a > 800000) continue;
    const name = named ? c2Name(nm) : 'Urbanización';
    found.push({ key: 'c2-' + (named ? slug(name) : 'w' + w.id), name, urb: named ? urbOf(name) : 'c2', id: w.id, wall: t.barrier === 'wall', ring, a });
  }
  found.sort((p, q) => q.a - p.a);
  const seen = new Map(), out = [];
  for (const E of found) {
    const n = (seen.get(E.key) || 0) + 1;
    seen.set(E.key, n);
    out.push(n === 1 ? E : { ...E, key: E.key + n });
  }
  return out.sort((p, q) => (p.key < q.key ? -1 : 1));
}

// el relleno de casas: en la zona solo va dentro de los contornos residenciales (urbanizaciones y cooperativas) y en
// los pueblos de Puerto Hondo y Chongón; el resto es cerro, canteras, industrias y monte seco
export function costa2Fill({ ways, wayRing, pointInRing }) {
  const urb = [], res = [];
  const boxOf = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } return { r, a, b, c, d }; };
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !closed(w) || t.landuse !== 'residential' || /Futuro Desarrollo/i.test(t.name || '')) continue;
    const r = wayRing(w);
    if (!r || r.length < 3 || !inZ(...cen(r))) continue;
    (URB_RE.test(t.name || '') || (t.barrier === 'wall' && !/^Coop\b/i.test(t.name || '')) ? urb : res).push(boxOf(r));
  }
  const inL = (L, x, z) => L.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
  // 'urb': casas de urbanización; 'barrio': casas de pueblo; null: fuera de la zona
  const kind = (x, z) => {
    if (!inZ(x, z)) return null;
    if (inL(urb, x, z)) return 'urb';
    return 'barrio';
  };
  const noFill = (x, z) => inZ(x, z) && !inL(urb, x, z) && !inL(res, x, z) && !VIL.some((v) => Math.hypot(x - v.x, z - v.z) < v.r);
  return { kind, noFill };
}

export function costa2({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas }) {
  const S = { hide: [], notes: [], aprox: [], spots: {}, pads: [], quarries: [], urbs: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const named = (re, extra = () => true) => { const w = all.find((q) => re.test(q.tags.name || '') && extra(q.tags) && inZ(...cen(wayRing(q)))); return w ? wayRing(w) : null; };
  const nodeNamed = (re, extra = () => true) => [...nodes.values()].filter((q) => q.tags && re.test(q.tags.name || '') && extra(q.tags));
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const nearRoad = (cx, cz, test, maxD = 600) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || !test(s)) continue;
      if (Math.abs(s.a[0] - cx) > maxD || Math.abs(s.a[1] - cz) > maxD) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (!best || d < best.d) best = { d, px, pz, s };
    }
    return best;
  };
  const costaRd = (s) => /Costa/i.test(s.name) && /^trunk/.test(s.type);
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n });
  }
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };
  const bbox = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } return [a, b, c, d]; };
  const spot = (k, x, z) => { if (Number.isFinite(x) && Number.isFinite(z)) S.spots[k] = [r1(x), r1(z)]; };
  const spotLL = (k, lat, lon) => spot(k, ...P(lat, lon));
  // un punto a la orilla de la Vía a la Costa frente a (x, z), corrido hacia (x, z)
  const offRoad = (x, z, d = 14) => {
    const b = nearRoad(x, z, costaRd, 1500);
    if (!b) return [x, z];
    const ux = x - b.px, uz = z - b.pz, l = Math.hypot(ux, uz) || 1;
    return [b.px + (ux / l) * Math.min(d, l), b.pz + (uz / l) * Math.min(d, l)];
  };

  // ---------- las urbanizaciones: lo que aurora() calculó (muros, portadas) más el nombre de cada urbanización ----------
  if (etapas) {
    const groups = new Map();
    for (const e of etapas.etapas) { if (!groups.has(e.u)) groups.set(e.u, []); groups.get(e.u).push(e); }
    for (const [u, es] of groups) {
      if (u === 'c2') continue;
      const n = es.length > 1 ? c2Name(es[0].n.replace(/\s*(Etapa|Fase)\b.*$/i, '').replace(/\s+\d+$/, '')) : es[0].n;
      let x = 0, z = 0, A = 0;
      for (const e of es) { const a = e.r * e.r; x += e.c[0] * a; z += e.c[1] * a; A += a; }
      const g = etapas.gates.filter((G) => es.some((e) => e.key === G.key) && G.main).sort((a, b) => b.w - a.w)[0];
      S.urbs[u] = { n, c: [r1(x / A), r1(z / A)], k: es.map((e) => e.key), g: g ? [r1(g.x + g.ox * 12), r1(g.z + g.oz * 12)] : null };
    }
  }

  // ---------- Holcim: la planta de cemento al pie de Cerro Blanco ----------
  {
    const lot = byId(831191494) || named(/Holcim.*Planta|Planta.*Holcim/i, (t) => t.landuse === 'industrial');
    if (lot) {
      const [x0, z0, x1, z1] = bbox(lot);
      // el lote sube por la ladera: la planta va en la parte baja, junto al redondel de la entrada
      const info = nodeNamed(/^Holcim Planta Guayaquil$/i)[0];
      let ax, az;
      if (info) [ax, az] = P(info.lat, info.lon); else { ax = (x0 + x1) / 2; az = z0 + (z1 - z0) * 0.68; S.aprox.push('holcim'); }
      // a unos 60 m al norte del punto de información (que está en la calle de la entrada), dentro del lote
      let cx = ax, cz = az - 60;
      if (!pointInRing(cx, cz, lot)) { cx = ax; cz = az; }
      // la entrada: el redondel (OSM: service con junction=roundabout dentro del lote)
      let gate = null;
      for (const w of ways.values()) {
        if (!w.tags || w.tags.junction !== 'roundabout' || !w.nodes) continue;
        const pts = w.nodes.map((id) => nodes.get(id)).filter(Boolean).map((q) => P(q.lat, q.lon));
        if (!pts.length) continue;
        const [rx, rz] = cen(pts);
        if (pointInRing(rx, rz, lot)) { gate = [r1(rx), r1(rz)]; break; }
      }
      const toRoad = nearRoad(cx, cz, costaRd, 2500);
      const fx = toRoad ? toRoad.px - cx : 0, fz = toRoad ? toRoad.pz - cz : 1, fl = Math.hypot(fx, fz) || 1;
      S.holcim = { lot: flat(lot), c: [r1(cx), r1(cz)], f: [R2(fx / fl), R2(fz / fl)], gate };
      // explanada de la planta (el modelo de elevación pone la ladera encima de los hornos)
      // un rectángulo alineado con la planta (u: a lo largo, v: hacia la vía) a la altura del llano que da a la vía
      // (220 m hacia ella), que se mezcla con la ladera en 70 m: la planta queda en su corte y el cerro sube detrás
      {
        const ux = -fz / fl, uz = fx / fl, vx = fx / fl, vz = fz / fl;
        const at = [r1(cx + vx * 220), r1(cz + vz * 220)];
        S.pads.push({ cx: r1(cx - ux * 36 + vx * 13), cz: r1(cz - uz * 36 + vz * 13), ux: +ux.toFixed(4), uz: +uz.toFixed(4), hl: 165, hw: 105, at, f: 70 });
      }
      hideIn(lot);
      spot('holcim', ...(gate ? [gate[0] + 25, gate[1] + 30] : offRoad(cx, cz)));
    } else S.notes.push('OSM no trae la planta de Holcim');
  }

  // ---------- las canteras ----------
  {
    const Q = [
      ['huayco', 1447224063, /Caliza Huayco/i, 'Cantera Caliza Huayco'],
      ['sanantonio', 1447224068, /San Antonio|Misansa/i, 'Cantera Minas San Antonio'],
      ['canteraholcim', 1447476581, /Cantera.*Holcim|Holcim.*Cantera/i, 'Cantera de Holcim'],
    ];
    for (const [k, id, re, nm] of Q) {
      const r = byId(id) || named(re, (t) => t.landuse === 'quarry');
      if (!r) { S.notes.push('sin cantera: ' + nm); continue; }
      const [cx, cz] = centroid(r);
      const b = nearRoad(cx, cz, (s) => /^(trunk|primary|secondary|tertiary|unclassified|service|track)/.test(s.type), 1500);
      // la boca de la cantera: el punto del borde más cercano a una calle
      let mouth = null;
      if (b) { let bd = Infinity; for (let i = 0; i < r.length; i++) { const [d, px, pz] = segDist(b.px, b.pz, { a: r[i], b: r[(i + 1) % r.length] }); if (d < bd) { bd = d; mouth = [r1(px), r1(pz)]; } } }
      S.quarries.push({ k, n: nm, p: flat(r), c: [r1(cx), r1(cz)], mouth });
      hideIn(r);
      spot(k, ...(mouth ? [mouth[0], mouth[1]] : [cx, cz]));
    }
  }

  // ---------- Puerto Hondo: el parque acuático, las piletas y el mirador ----------
  {
    const park = named(/Parque Acu[aá]ti?vo|Parque Acu[aá]tico/i) || byId(1536687879);
    const pools = [];
    for (const w of all) {
      if (w.tags.leisure !== 'swimming_pool') continue;
      const r = wayRing(w);
      const [x, z] = cen(r);
      if (Math.hypot(x - VIL[0].x, z - VIL[0].z) < 500) pools.push(flat(r));
    }
    const fountains = nodeNamed(/^Pileta$/i).map((q) => P(q.lat, q.lon)).filter(([x, z]) => Math.hypot(x - VIL[0].x, z - VIL[0].z) < 500).map(([x, z]) => [r1(x), r1(z)]);
    const mir = nodeNamed(/^Mirador$/i, (t) => t.man_made === 'tower').map((q) => P(q.lat, q.lon)).find(([x, z]) => Math.hypot(x - VIL[0].x, z - VIL[0].z) < 600);
    S.ph = { c: [r1(VIL[0].x), r1(VIL[0].z)], park: park ? flat(park) : null, pools, fountains, mirador: mir ? mir.map(r1) : null };
    // la entrada del pueblo desde la Vía a la Costa: la calle que sale de la vía más cerca del pueblo
    const b = nearRoad(VIL[0].x, VIL[0].z, costaRd, 1200);
    if (b) {
      const dx = VIL[0].x - b.px, dz = VIL[0].z - b.pz, l = Math.hypot(dx, dz) || 1;
      S.ph.sign = [r1(b.px + (dx / l) * 22), r1(b.pz + (dz / l) * 22), R2(dx / l), R2(dz / l)];
    }
    if (park) { const [x, z] = centroid(park); spot('puertohondo', x, z + 30); spot('parqueacuatico', x, z); } else spot('puertohondo', VIL[0].x, VIL[0].z);
    if (!park) S.notes.push('Puerto Hondo sin parque acuático en OSM');
  }

  // ---------- el peaje de Chongón: los carriles cubiertos de la troncal ----------
  {
    // las casetas: nodos o techos (way) con barrier=toll_booth dentro de la zona
    const toll = [
      ...[...nodes.values()].filter((q) => q.tags && q.tags.barrier === 'toll_booth').map((q) => P(q.lat, q.lon)),
      ...all.filter((w) => w.tags.barrier === 'toll_booth').map((w) => cen(wayRing(w))),
    ].filter(([x, z]) => inZ(x, z));
    const [tx, tz] = toll.length ? cen(toll) : P(-2.2223, -80.0897);
    if (!toll.length) S.aprox.push('peaje');
    const lanes = roadSegs.filter((s) => /^trunk/.test(s.type) && Math.hypot((s.a[0] + s.b[0]) / 2 - tx, (s.a[1] + s.b[1]) / 2 - tz) < 120);
    if (lanes.length) {
      // dirección de la vía: la suma de los tramos (con el mismo sentido)
      let ux = 0, uz = 0;
      for (const s of lanes) { let dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1]; if (dx * ux + dz * uz < 0) { dx = -dx; dz = -dz; } ux += dx; uz += dz; }
      const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      const nx = -uz, nz = ux;
      // los carriles que cruzan la línea del peaje: su posición a lo ancho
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
      if (lv.length) {
        const v0 = lv[0].v - lv[0].w / 2 - 2, v1 = lv[lv.length - 1].v + lv[lv.length - 1].w / 2 + 2;
        S.peaje = { x: r1(tx), z: r1(tz), ux: +ux.toFixed(4), uz: +uz.toFixed(4), v0: r1(v0), v1: r1(v1), lanes: lv.map((c) => r1(c.v)) };
        spot('peajechongon', tx + ux * 70 + nx * (v0 - 8), tz + uz * 70 + nz * (v0 - 8));
      }
    }
    if (!S.peaje) S.notes.push('sin carriles en el peaje de Chongón');
  }

  // ---------- Chongón: el pueblo y su parque ----------
  {
    const V = VIL[1];
    const parque = all.filter((w) => w.tags.leisure === 'park' && /Chong|Central/i.test(w.tags.name || '')).map((w) => wayRing(w)).find((r) => Math.hypot(cen(r)[0] - V.x, cen(r)[1] - V.z) < 800);
    const iglesia = all.filter((w) => w.tags.amenity === 'place_of_worship').map((w) => ({ r: wayRing(w), n: w.tags.name || '' })).filter((o) => Math.hypot(cen(o.r)[0] - V.x, cen(o.r)[1] - V.z) < 600).sort((a, b) => (/Jer[oó]nimo/i.test(b.n) ? 1 : 0) - (/Jer[oó]nimo/i.test(a.n) ? 1 : 0))[0];
    const c = parque ? centroid(parque) : [V.x, V.z];
    S.chongon = { c: [r1(c[0]), r1(c[1])], parque: parque ? flat(parque) : null, iglesia: iglesia ? { p: flat(iglesia.r), n: iglesia.n } : null };
    if (!parque) S.aprox.push('chongon');
    spot('chongon', c[0] + 18, c[1] + 18);
  }

  // ---------- otros puntos para ?en= ----------
  {
    const at = (re, extra) => { const r = named(re, extra); return r ? centroid(r) : null; };
    const put = (k, p, side = true) => { if (p) spot(k, ...(side ? offRoad(p[0], p[1], 18) : p)); };
    put('electroquil', at(/Electroquil|EnergyQuil|Energy ?Quil/i));
    put('salesiana', at(/Polit[eé]cnica Salesiana/i));
    put('colegiosek', at(/\bSEK\b/));
    put('ecotec', at(/ECOTEC/i));
    const cb = nodeNamed(/Bosque protector Cerro Blanco/i, (t) => t.tourism)[0];
    if (cb) spotLL('cerroblanco', cb.lat, cb.lon); else S.notes.push('sin la entrada de Cerro Blanco');
    // la vía misma frente a Costasol (km 20)
    const cs = at(/^Urb\. Costasol$/i);
    if (cs) { const b = nearRoad(cs[0], cs[1], costaRd, 1500); if (b) spot('viaalacostakm20', b.px, b.pz); }
  }
  return S;
}
