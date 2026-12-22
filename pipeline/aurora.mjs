// La Aurora (Daule): las urbanizaciones Villa Italia y La Rioja con todas sus etapas, en la península que
// rodea el Río Daule junto a la Av. León Febres Cordero. De OpenStreetMap salen el contorno de cada etapa
// (muro o landuse=residential con nombre), sus calles y sus entradas; aquí se calculan los muros con sus
// aberturas, las portadas con garita donde una calle pública entra a una etapa y el punto de partida de
// cada una. Lo llama build-chunks.mjs (auroraRings antes del relleno de casas, aurora al final) y devuelve
// places.aurora, que usa src/aurora.js.

import { readFileSync } from 'node:fs';
const BOLONIA = JSON.parse(readFileSync(new URL('./bolonia-plano.json', import.meta.url), 'utf8'));

// [clave, nombre, urbanización, id del contorno en OSM, nombre en OSM]
export const ETAPAS = [
  ['florencia', 'Florencia', 'vi', 1289471719, /^Florencia - Urb\. Villa Italia$/i],
  ['bari', 'Bari', 'vi', 1289471720, /^Bari - Urb\. Villa Italia$/i],
  ['genova', 'Génova', 'vi', 1293742261, /^G[ée]nova - Urb\. Villa Italia$/i],
  ['toscana', 'Toscana', 'vi', 1448470249, /^Toscana - Urb\. Villa Italia$/i],
  ['verona', 'Verona', 'vi', 1526603304, /^Verona - Urb\. Villa Italia$/i],
  ['napoles', 'Nápoles', 'vi', 1526603305, /^N[áa]poles - Urb\. Villa Italia$/i],
  ['padova', 'Padova', 'vi', 1526603306, /^Padova - Urb\. Villa Italia$/i],
  ['palermo', 'Palermo', 'vi', 1526603307, /^Palermo - Urb\. Villa Italia$/i],
  ['perugia', 'Perugia', 'vi', 1526603308, /^Perugia - Villa Italia$/i],
  ['baypark', 'Bay Park', 'vi', 1526603303, /^Bay Park - Urb\. Villa Italia$/i],
  ['asturias', 'Asturias', 'lr', 1212930218, /^Asturias - La Rioja$/i],
  ['bolonia', 'Bolonia', 'lr', 1526820053, /^Bolonia - La Rioja$/i],
  ['almeria', 'Almería', 'lr', 1526820054, /^Almer[ií]a - La Rioja$/i],
  ['toreno', 'Toreno', 'lr', 1526820057, /^Toreno - La Rioja$/i],
  ['canaria', 'Canaria', 'lr', 1289471718, /^Canaria - La Rioja$/i],
  ['lamancha', 'La Mancha', 'lr', 1289471717, /^La Mancha - La Rioja$/i],
  ['lapalma', 'La Palma', 'lr', 1526820052, /^La Palma - La Rioja$/i],
  ['marbella', 'Marbella', 'lr', 1526820050, /^Marbella - La Rioja$/i],
  ['portil', 'Portil', 'lr', 1526820049, /^Portil - La Rioja$/i],
  ['salamanca', 'Salamanca', 'lr', 1526820051, /^Salamanca - La Rioja$/i],
];
export const URBS = { vi: 'Villa Italia', lr: 'La Rioja' };
// recuadro de la zona (lat/lon) para el perfil de casas de urbanización en el relleno
export const AURORA_BOX = { south: -2.0650, west: -79.9395, north: -2.0463, east: -79.9250 };

const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];

// los contornos de las etapas, en coordenadas del juego (para que el relleno de casas no cruce los muros)
export function auroraRings({ ways, wayRing }) {
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const out = [];
  for (const [key, name, urb, id, re] of ETAPAS) {
    let w = ways.get(id);
    if (!closed(w) || !re.test((w.tags && w.tags.name) || '')) w = all.find((q) => re.test(q.tags.name || '')) || (closed(w) ? w : null);
    if (!w) continue;
    out.push({ key, name, urb, id: w.id, wall: w.tags.barrier === 'wall', ring: wayRing(w) });
  }
  // Bolonia: el muro sigue el croquis de la etapa (pipeline/bolonia-plano.json); el de OSM deja afuera la última
  // calle del lado este y su fila de casas. Su muro va completo aunque monte sobre el contorno de Asturias.
  const B = out.find((E) => E.key === 'bolonia');
  if (B) { B.ring = BOLONIA.ring.map(([x, z]) => [x, z]); B.force = true; B.plano = true; }
  return out;
}

export function aurora({ rings, ways, wayRing, proj, flat, centroid, pointInRing, roadSegs, r1, extras = true }) {
  const S = { etapas: [], gates: [], notes: [], spots: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  // calles cerca de la zona (todas: también veredas y pasajes, que abren el muro)
  let X0 = Infinity, Z0 = Infinity, X1 = -Infinity, Z1 = -Infinity;
  for (const E of rings) for (const [x, z] of E.ring) { X0 = Math.min(X0, x); X1 = Math.max(X1, x); Z0 = Math.min(Z0, z); Z1 = Math.max(Z1, z); }
  const near = roadSegs.filter((s) => Math.max(s.a[0], s.b[0]) > X0 - 60 && Math.min(s.a[0], s.b[0]) < X1 + 60 && Math.max(s.a[1], s.b[1]) > Z0 - 60 && Math.min(s.a[1], s.b[1]) < Z1 + 60);
  const inEtapa = (x, z, except) => rings.find((E) => E !== except && pointInRing(x, z, E.ring));
  // cruce de dos tramos (a-b con c-d): punto y fracción sobre a-b
  const cross = (a, b, c, d) => {
    const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1];
    const den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return [a[0] + rx * t, a[1] + rz * t];
  };

  const built = []; // tramos de muro ya puestos (para no repetir el muro compartido de dos etapas)
  const dup = (mx, mz) => built.some(([x, z]) => Math.abs(x - mx) < 2.5 && Math.abs(z - mz) < 2.5);
  let wallLen = 0;
  for (const E of rings) {
    const ring = E.ring, n = ring.length;
    const [cx, cz] = centroid(ring);
    // calles adentro: ¿la etapa tiene calles en OSM?
    const inside = near.filter((s) => s.drive && pointInRing((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, ring));
    let roadLen = 0;
    for (const s of inside) roadLen += Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    // muro: tramos de hasta 8 m, con aberturas donde pasa una calle o una vereda
    const wall = [];
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.5) continue;
      const k = Math.ceil(L / 8);
      for (let q = 0; q < k; q++) {
        const xa = a[0] + ((b[0] - a[0]) * q) / k, za = a[1] + ((b[1] - a[1]) * q) / k;
        const xb = a[0] + ((b[0] - a[0]) * (q + 1)) / k, zb = a[1] + ((b[1] - a[1]) * (q + 1)) / k;
        const mx = (xa + xb) / 2, mz = (za + zb) / 2, hl = L / k / 2;
        // una calle a menos de su medio ancho (más el medio tramo) abre el muro
        if (near.some((s) => Math.abs(s.a[0] - mx) < 200 && Math.abs(s.a[1] - mz) < 200 && segDist(mx, mz, s)[0] < s.w / 2 + 1.2 + hl * 0.5 && (cross([xa, za], [xb, zb], s.a, s.b) || segDist(mx, mz, s)[0] < s.w / 2 + 0.8))) continue;
        if (dup(mx, mz)) continue;
        // dentro de otra etapa (contornos que se montan): sin muro
        const other = inEtapa(mx, mz, E);
        if (other && !E.force && !other.ring.some(([x, z]) => Math.hypot(x - mx, z - mz) < hl + 3)) continue;
        built.push([mx, mz]);
        wall.push(r1(xa), r1(za), r1(xb), r1(zb));
        wallLen += hl * 2;
      }
    }
    // entradas: una calle de carros que cruza el contorno; si llega desde afuera de toda etapa, lleva portada y garita
    const gates = [];
    for (const s of near) {
      if (!s.drive || s.bridge || /^(trunk|motorway|primary)/.test(s.type)) continue;
      for (let i = 0; i < n; i++) {
        const p = cross(s.a, s.b, ring[i], ring[(i + 1) % n]);
        if (!p) continue;
        const ia = pointInRing(s.a[0], s.a[1], ring);
        const out = ia ? s.b : s.a;
        // el lado de afuera: un poco más allá del cruce
        let dx = out[0] - p[0], dz = out[1] - p[1], l = Math.hypot(dx, dz);
        // la calle termina justo en el muro: el lado de afuera es el contrario al de adentro (si no, la portada queda sin dirección)
        if (l < 0.5) { const inn = ia ? s.a : s.b; dx = p[0] - inn[0]; dz = p[1] - inn[1]; l = Math.hypot(dx, dz); }
        l = l || 1;
        const ox = dx / l, oz = dz / l;
        const px = p[0] + ox * 6, pz = p[1] + oz * 6;
        if (inEtapa(px, pz, E) || pointInRing(px, pz, ring)) continue;
        if (gates.some((g) => Math.hypot(g.x - p[0], g.z - p[1]) < 30)) continue;
        gates.push({ key: E.key, x: r1(p[0]), z: r1(p[1]), ox: R2(ox), oz: R2(oz), w: r1(Math.max(6, Math.min(s.w, 12))), st: s.name });
      }
    }
    // sin calles en OSM: la portada va en el punto del contorno más cercano a una calle de carros de afuera,
    // y el muro se abre ahí, para que la etapa tenga por dónde entrar
    if (!gates.length) {
      let best = null;
      for (let i = 0; i < n; i++) {
        const a = ring[i], b = ring[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let t = 0; t <= L; t += 4) {
          const x = a[0] + ((b[0] - a[0]) * t) / (L || 1), z = a[1] + ((b[1] - a[1]) * t) / (L || 1);
          for (const s of near) {
            if (!s.drive || s.bridge) continue;
            const [d, px, pz] = segDist(x, z, s);
            if (d > 700 || (best && d >= best.d)) continue;
            if (pointInRing(px, pz, ring) || inEtapa(px, pz, E)) continue;
            best = { d, x, z, px, pz, s, ex: b[0] - a[0], ez: b[1] - a[1] };
          }
        }
      }
      if (best) {
        let l = Math.hypot(best.px - best.x, best.pz - best.z), gx = best.px - best.x, gz = best.pz - best.z;
        // el muro toca la calle: la portada mira hacia afuera del contorno (sin esto quedaba sin dirección y los postes en medio)
        if (l < 0.5) {
          let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= n; cz /= n;
          gx = best.ez; gz = -best.ex; l = Math.hypot(gx, gz) || 1;
          if (gx * (best.x - cx) + gz * (best.z - cz) < 0) { gx = -gx; gz = -gz; }
        }
        gates.push({ key: E.key, x: r1(best.x), z: r1(best.z), ox: R2(gx / l), oz: R2(gz / l), w: 8, st: best.s.name, lane: r1(best.d) });
        for (let q = wall.length - 4; q >= 0; q -= 4) {
          const mx = (wall[q] + wall[q + 2]) / 2, mz = (wall[q + 1] + wall[q + 3]) / 2;
          if (Math.hypot(mx - best.x, mz - best.z) < 7) wall.splice(q, 4);
        }
      }
    }
    // la portada principal: la que da a la calle más ancha o con nombre (Av. La Rioja, Av. León Febres Cordero)
    gates.sort((g1, g2) => (g2.w - g1.w) || ((g2.st ? 1 : 0) - (g1.st ? 1 : 0)));
    gates.forEach((g, i) => { g.main = i === 0 ? 1 : 0; });
    S.gates.push(...gates);
    // punto de partida: una calle adentro, cerca del centro; si no hay, la entrada o el centro
    let spot = null;
    for (const s of inside) {
      const [d, px, pz] = segDist(cx, cz, s);
      if (!spot || d < spot.d) spot = { d, x: px, z: pz };
    }
    if (!spot && gates[0]) spot = { x: gates[0].x + gates[0].ox * 10, z: gates[0].z + gates[0].oz * 10 };
    if (!spot) spot = { x: cx, z: cz };
    S.spots[E.key] = [r1(spot.x), r1(spot.z)];
    let rad = 0;
    for (const [x, z] of ring) rad = Math.max(rad, Math.hypot(x - cx, z - cz));
    S.etapas.push({ key: E.key, n: E.name, u: E.urb, osm: E.id, osmWall: E.wall ? 1 : 0, p: flat(ring), c: [r1(cx), r1(cz)], r: r1(rad), calles: Math.round(roadLen), w: wall, ...(E.plano ? { plano: 1 } : {}) });
    if (roadLen < 40) S.notes.push(`${E.name}: sin calles en OSM`);
  }
  // etapas encerradas entre otras etapas y el río: un paso en el muro que comparten con la vecina más cercana
  // que sí tiene entrada, para poder llegar a pie o en carro
  for (let round = 0; round < 3; round++) for (const e of S.etapas) {
    if (S.gates.some((g) => g.key === e.key)) continue;
    const E = rings.find((q) => q.key === e.key), ring = E.ring, n = ring.length;
    let best = null;
    for (const o of S.etapas) {
      if (o === e || !S.gates.some((g) => g.key === o.key)) continue;
      const [ox, oz] = S.spots[o.key];
      for (let i = 0; i < n; i++) {
        const a = ring[i], b = ring[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let t = 2; t < L - 2; t += 4) {
          const x = a[0] + ((b[0] - a[0]) * t) / L, z = a[1] + ((b[1] - a[1]) * t) / L;
          // el punto tiene que estar en el borde con esa vecina
          const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
          const side = pointInRing(x + nx * 4, z + nz * 4, ring) ? -1 : 1;
          const px = x + nx * 4 * side, pz = z + nz * 4 * side;
          if (!pointInRing(px, pz, o.ring || rings.find((q) => q.key === o.key).ring)) continue;
          const d = Math.hypot(x - ox, z - oz);
          if (!best || d < best.d) best = { d, x, z, ox: nx * side, oz: nz * side, o };
        }
      }
    }
    if (!best) continue;
    S.gates.push({ key: e.key, x: r1(best.x), z: r1(best.z), ox: R2(best.ox), oz: R2(best.oz), w: 8, main: 1, via: best.o.key });
    for (const q of S.etapas) for (let k = q.w.length - 4; k >= 0; k -= 4) {
      const mx = (q.w[k] + q.w[k + 2]) / 2, mz = (q.w[k + 1] + q.w[k + 3]) / 2;
      if (Math.hypot(mx - best.x, mz - best.z) < 7) q.w.splice(k, 4);
    }
    S.spots[e.key] = [r1(best.x - best.ox * 12), r1(best.z - best.oz * 12)];
    S.notes.push(`${e.n}: paso por ${best.o.n}`);
  }
  // las urbanizaciones: el centro de sus etapas y su entrada principal
  for (const u of ['vi', 'lr']) {
    const es = S.etapas.filter((e) => e.u === u);
    if (!es.length) continue;
    let x = 0, z = 0;
    for (const e of es) { x += e.c[0]; z += e.c[1]; }
    S[u] = { c: [r1(x / es.length), r1(z / es.length)] };
  }
  // el Redondel La Rioja (círculo de césped en OSM) y el parque junto al puente, donde se encuentran las dos urbanizaciones
  // extras: el redondel y el parque de La Aurora (La Joya usa este mismo cálculo de muros y portadas sin ellos)
  const find = (id, re) => { let w = ways.get(id); if (!closed(w) || (re && !re.test((w.tags && w.tags.name) || ''))) w = re ? [...ways.values()].find((q) => q.tags && closed(q) && re.test(q.tags.name || '')) : null; return w; };
  const rd = extras && find(1591399893, /^Redondel La Rioja$/i);
  if (rd) {
    const ring = wayRing(rd), [x, z] = centroid(ring);
    let r = 0;
    for (const [px, pz] of ring) r = Math.max(r, Math.hypot(px - x, pz - z));
    S.redondel = { c: [r1(x), r1(z)], r: r1(r) };
  }
  const pk = extras && find(1293742297, null);
  if (pk && pk.tags && pk.tags.leisure === 'park') { const [x, z] = centroid(wayRing(pk)); S.park = { c: [r1(x), r1(z)], p: flat(wayRing(pk)) }; }
  for (const e of S.etapas) if (!S.gates.some((g) => g.key === e.key)) S.notes.push(`${e.n}: sin entrada`);
  S.wallLen = Math.round(wallLen);
  return S;
}

// Etapas que OSM deja sin calles (Verona, Nápoles, Padova, Palermo, Perugia, Bay Park, Marbella, Portil):
// se les traza una cuadrícula de calles inventada dentro del muro, a lo largo del eje largo de la etapa,
// y una vía de acceso desde la calle de carros más cercana (de afuera o de la etapa vecina). Las calles se
// agregan a `ways`/`nodes` como si vinieran de OSM (ids negativos, highway=residential, aurora=inventada),
// así el resto del pipeline las dibuja, las mete al grafo del tráfico y les pone casas al frente.
// Se llama justo después de indexar OSM, antes de procesar calles y edificios.
// ringsOf: otra lista de contornos (La Joya y Villa del Rey usan esta misma cuadrícula); idBase: dónde empiezan los
// ids negativos, para que dos llamadas no se pisen
export function auroraStreets({ ways, nodes, P, unproj, pointInRing, centroid, ringsOf = auroraRings, idBase = -9.1e14 }) {
  const DRV = new Set(['residential', 'unclassified', 'living_street', 'tertiary', 'secondary', 'tertiary_link', 'secondary_link', 'service']);
  const SP = 40, CROSS = 130, INSET = 8; // separación de calles, de calles transversales y distancia al muro
  const rings = ringsOf({ ways, wayRing: (w) => w.nodes.map(P).filter(Boolean).slice(0, w.nodes[0] === w.nodes[w.nodes.length - 1] ? -1 : undefined) });
  const inRing = (x, z, r) => pointInRing(x, z, r);
  const isDrive = (w) => w.tags && DRV.has(w.tags.highway) && !(w.tags.bridge && w.tags.bridge !== 'no') && !(w.tags.tunnel && w.tags.tunnel !== 'no') && w.tags.area !== 'yes';
  let X0 = Infinity, Z0 = Infinity, X1 = -Infinity, Z1 = -Infinity;
  for (const E of rings) for (const [x, z] of E.ring) { X0 = Math.min(X0, x); X1 = Math.max(X1, x); Z0 = Math.min(Z0, z); Z1 = Math.max(Z1, z); }
  const M = 900;
  // nodos de calles de carros cerca de la zona: candidatos para el acceso
  const cand = [];
  const driveLen = new Map(rings.map((E) => [E.key, 0]));
  for (const w of ways.values()) {
    if (!isDrive(w) || !w.nodes) continue;
    let prev = null;
    for (const id of w.nodes) {
      const p = P(id);
      if (!p) { prev = null; continue; }
      if (p[0] < X0 - M || p[0] > X1 + M || p[1] < Z0 - M || p[1] > Z1 + M) { prev = null; continue; }
      cand.push({ id, x: p[0], z: p[1] });
      if (prev) {
        const mx = (prev[0] + p[0]) / 2, mz = (prev[1] + p[1]) / 2;
        for (const E of rings) if (inRing(mx, mz, E.ring)) driveLen.set(E.key, driveLen.get(E.key) + Math.hypot(p[0] - prev[0], p[1] - prev[1]));
      }
      prev = p;
    }
  }
  const etapaOf = (x, z) => rings.filter((E) => inRing(x, z, E.ring));
  const nearestOnRing = (x, z, ring) => {
    let best = null;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
      const px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) best = { d, x: px, z: pz, nx: -dz, nz: dx };
    }
    const l = Math.hypot(best.nx, best.nz) || 1;
    best.nx /= l; best.nz /= l;
    if (!inRing(best.x + best.nx * 2, best.z + best.nz * 2, ring)) { best.nx = -best.nx; best.nz = -best.nz; } // normal hacia adentro
    return best;
  };
  const segCross = (a, b, c, d) => {
    const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return false;
    const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
    return t > 0 && t < 1 && u > 0 && u < 1;
  };
  const crossesRing = (a, b, ring) => ring.some((p, i) => segCross(a, b, p, ring[(i + 1) % ring.length]));

  let nid = idBase, wid = idBase;
  const out = [];
  const empty = rings.filter((E) => driveLen.get(E.key) < 40);
  // primero las que tienen una calle más cerca (las de adentro se conectan después a las ya trazadas)
  const dist0 = (E) => Math.min(...cand.filter((c) => !inRing(c.x, c.z, E.ring)).map((c) => nearestOnRing(c.x, c.z, E.ring).d));
  const order = empty.map((E) => ({ E, d: dist0(E) })).sort((a, b) => a.d - b.d).map((o) => o.E);
  for (const E of order) {
    const ring = E.ring, [cx, cz] = centroid(ring);
    // eje largo (componentes principales)
    let sxx = 0, szz = 0, sxz = 0;
    for (const [x, z] of ring) { sxx += (x - cx) ** 2; szz += (z - cz) ** 2; sxz += (x - cx) * (z - cz); }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
    const ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of ring) {
      const u = (x - cx) * ux + (z - cz) * uz, v = (x - cx) * vx + (z - cz) * vz;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    // recorta la recta o + t·d contra el contorno: tramos de adentro, alejados del muro
    const clip = (ox, oz, dx, dz) => {
      const ts = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], ex = b[0] - a[0], ez = b[1] - a[1];
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((a[0] - ox) * ez - (a[1] - oz) * ex) / den, s = ((a[0] - ox) * dz - (a[1] - oz) * dx) / den;
        if (s >= 0 && s < 1) ts.push(t);
      }
      ts.sort((p, q) => p - q);
      const iv = [];
      for (let i = 0; i + 1 < ts.length; i++) {
        const tm = (ts[i] + ts[i + 1]) / 2;
        if (!inRing(ox + dx * tm, oz + dz * tm, ring)) continue;
        // que no quede pegada al muro: recorta hasta que esté a INSET del contorno
        let a = ts[i] + INSET, b = ts[i + 1] - INSET;
        while (a < b && nearestOnRing(ox + dx * a, oz + dz * a, ring).d < INSET) a += 2;
        while (b > a && nearestOnRing(ox + dx * b, oz + dz * b, ring).d < INSET) b -= 2;
        if (b - a >= 25) iv.push([a, b]);
      }
      return iv;
    };
    const lines = []; // {ox, oz, dx, dz, a, b, kind, pts:[{t,id}]}
    const nL = Math.max(1, Math.floor((v1 - v0 - 2 * INSET) / SP) + 1);
    const vs = Array.from({ length: nL }, (_, i) => (v0 + v1) / 2 + (i - (nL - 1) / 2) * SP);
    for (const v of vs) { const ox = cx + vx * v, oz = cz + vz * v; for (const [a, b] of clip(ox, oz, ux, uz)) lines.push({ ox, oz, dx: ux, dz: uz, a, b, k: 'l', pts: [] }); }
    const nC = Math.max(1, Math.round((u1 - u0 - 2 * INSET) / CROSS));
    const ua = u0 + INSET + 20, ub = u1 - INSET - 20;
    const us = nC === 1 ? [(u0 + u1) / 2] : Array.from({ length: nC }, (_, i) => ua + ((ub - ua) * i) / (nC - 1));
    for (const u of us) { const ox = cx + ux * u, oz = cz + uz * u; for (const [a, b] of clip(ox, oz, vx, vz)) lines.push({ ox, oz, dx: vx, dz: vz, a, b, k: 'c', pts: [] }); }
    const mk = (x, z) => { const id = nid--; const [lat, lon] = unproj(x, z); nodes.set(id, { type: 'node', id, lat, lon }); return id; };
    // cruces entre calles y transversales: nodo compartido
    const L = lines.filter((q) => q.k === 'l'), C = lines.filter((q) => q.k === 'c');
    for (const l of L) for (const c of C) {
      // l: o + t·u, c: o' + s·v
      const dx = c.ox - l.ox, dz = c.oz - l.oz;
      const t = dx * ux + dz * uz, s = -(dx * vx + dz * vz);
      if (t < l.a - 0.5 || t > l.b + 0.5 || s < c.a - 0.5 || s > c.b + 0.5) continue;
      const id = mk(l.ox + ux * t, l.oz + uz * t);
      l.pts.push({ t: Math.max(l.a, Math.min(l.b, t)), id }); c.pts.push({ t: Math.max(c.a, Math.min(c.b, s)), id });
    }
    // solo lo que queda unido a alguna transversal (o la única calle, si es angosta)
    const keepL = lines.filter((q) => q.pts.length || lines.length === 1);
    for (const q of keepL) {
      for (const t of [q.a, q.b]) if (!q.pts.some((p) => Math.abs(p.t - t) < 3)) q.pts.push({ t, id: mk(q.ox + q.dx * t, q.oz + q.dz * t) });
      q.pts.sort((p, r) => p.t - r.t);
    }
    if (!keepL.length) continue;
    // acceso: el nodo de calle de carros más cercano fuera de esta etapa (mejor si está fuera de toda etapa)
    let best = null;
    for (const c of cand) {
      if (inRing(c.x, c.z, ring)) continue;
      const r = nearestOnRing(c.x, c.z, ring);
      const host = etapaOf(c.x, c.z);
      const score = r.d + (host.length ? 40 : 0);
      if (best && score >= best.score) continue;
      // que el camino no atraviese otras etapas (salvo la que contiene al nodo)
      if (rings.some((O) => O !== E && !host.includes(O) && crossesRing([c.x, c.z], [r.x, r.z], O.ring))) continue;
      best = { score, c, r, host };
    }
    if (!best || best.r.d > 700) continue;
    const { c, r } = best;
    // la vía de acceso entra por el muro y sigue hasta la calle trazada más cercana
    const inX = r.x + r.nx * (INSET + 2), inZ = r.z + r.nz * (INSET + 2);
    let tgt = null;
    for (const q of keepL) {
      const t = Math.max(q.a, Math.min(q.b, (inX - q.ox) * q.dx + (inZ - q.oz) * q.dz));
      const x = q.ox + q.dx * t, z = q.oz + q.dz * t, d = Math.hypot(x - inX, z - inZ);
      if (!tgt || d < tgt.d) tgt = { d, q, t, x, z };
    }
    let tid;
    const snap = tgt.q.pts.find((p) => Math.abs(p.t - tgt.t) < 6);
    if (snap) tid = snap.id;
    else { tid = mk(tgt.x, tgt.z); tgt.q.pts.push({ t: tgt.t, id: tid }); tgt.q.pts.sort((p, q2) => p.t - q2.t); }
    const acc = [c.id, mk(inX, inZ)];
    if (tgt.d > 3) acc.push(tid); else acc[1] = tid;
    let n = 0;
    const addWay = (nd, name) => { const id = wid--; ways.set(id, { type: 'way', id, nodes: nd, tags: { highway: 'residential', name, aurora: 'inventada' } }); return id; };
    addWay(acc, `Acceso ${E.name}`);
    for (const q of keepL) addWay(q.pts.map((p) => p.id), `${q.k === 'c' ? 'Transversal' : 'Calle'} ${++n} · ${E.name}`);
    let len = Math.hypot(c.x - r.x, c.z - r.z);
    for (const q of keepL) len += q.b - q.a;
    out.push({ key: E.key, name: E.name, calles: keepL.length, len: Math.round(len), via: best.host.map((h) => h.name).join(', ') || null, accLen: Math.round(r.d) });
    // los nodos nuevos sirven de acceso a las etapas encerradas que vienen después
    for (const q of keepL) for (const p of q.pts) { const nn = nodes.get(p.id); const [x, z] = P(p.id) || [0, 0]; if (nn) cand.push({ id: p.id, x, z }); }
  }
  return out;
}
