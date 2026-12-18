// Gasolineras reales de Guayaquil y puntos de la calle para los trabajos con vehículos.
// Lee pipeline/raw/osm.json.gz (OpenStreetMap, ODbL: amenity=fuel y amenity=charging_station) y las regiones
// ya armadas (public/data/regions) para las calles y los edificios.
//
// Gasolineras: el centro del predio de OSM (casi siempre la marquesina, building=roof), la calle más cercana y
// el sitio de las islas de surtidores: dentro del predio, fuera de los edificios de verdad y de la calzada.
// Los edificios generados (g) que caen encima se ocultan. Salida: public/data/fuel.json
//
// Puntos de trabajo: cada ~170 m de calle (sin autopistas, puentes ni túneles), un punto en la vereda con la
// dirección de la calle y su nombre, y si hay un edificio pegado a la vereda, el punto de su fachada (donde se
// prende un incendio). Los usan los incendios, los pacientes de la ambulancia y los pasajeros del taxi.
// Salida: public/data/jobspots.json
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BBOX, ORIGIN, KEEP } from './config.mjs';

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const r1 = (v) => Math.round(v * 10) / 10;
const [minX, minZ] = proj(BBOX.north, BBOX.west);
const [maxX, maxZ] = proj(BBOX.south, BBOX.east);
const keepZones = KEEP.map((k) => {
  if (k.r) { const [x, z] = proj(k.lat, k.lon); return { x, z, r: k.r }; }
  const [x0, z0] = proj(k.north, k.west), [x1, z1] = proj(k.south, k.east);
  return { x0, z0, x1, z1 };
});
const inKeep = (x, z, m = 15) => x > minX + 30 && x < maxX - 30 && z > minZ + 30 && z < maxZ - 30 &&
  keepZones.some((k) => (k.r ? Math.hypot(x - k.x, z - k.z) < k.r - 40 : x > k.x0 + m && x < k.x1 - m && z > k.z0 + m && z < k.z1 - m));
const pip = (x, z, p) => {
  let ins = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
};
const segDist = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
  const px = ax + dx * t, pz = az + dz * t;
  return { d: Math.hypot(x - px, z - pz), px, pz, t };
};

// ---------- calles y edificios de las regiones ----------
const DRIVE = /^(trunk|primary|secondary|tertiary|residential|unclassified|living_street|service|primary_link|secondary_link|tertiary_link|trunk_link)$/;
const S = 40;
const segs = [], segGrid = new Map(), blds = [], bldGrid = new Map();
const put = (grid, x0, z0, x1, z1, item) => {
  for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++)
    for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) {
      const k = i * 100003 + j; let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(item);
    }
};
const near = (grid, x0, z0, x1, z1) => {
  const out = new Set();
  for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++)
    for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) for (const it of grid.get(i * 100003 + j) || []) out.add(it);
  return out;
};
const RDIR = new URL('../public/data/regions/', import.meta.url);
const seenB = new Set(), seenR = new Set();
const roads = [];
for (const f of readdirSync(RDIR)) {
  const reg = JSON.parse(readFileSync(new URL(f, RDIR), 'utf8'));
  for (const ch of Object.values(reg)) {
    for (const r of ch.roads) {
      const key = r.p.slice(0, 4).join(',') + r.t;
      if (seenR.has(key)) continue; seenR.add(key);
      const any = !!r.t && !/^(footway|path|steps|cycleway|pedestrian|track|taxiway|runway)$/.test(r.t) && !r.b;
      const drive = DRIVE.test(r.t) && !r.b && !r.u;
      if (drive) roads.push(r);
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        const s = { ax, az, bx, bz, len, w: r.w || 7, t: r.t, n: r.n || '', drive, any };
        segs.push(s);
        put(segGrid, Math.min(ax, bx) - s.w, Math.min(az, bz) - s.w, Math.max(ax, bx) + s.w, Math.max(az, bz) + s.w, s);
      }
    }
    for (const b of ch.buildings) {
      const key = b.p.slice(0, 4).join(',');
      if (seenB.has(key)) continue; seenB.add(key);
      let cx = 0, cz = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, a = 0;
      const n = b.p.length / 2;
      for (let i = 0; i < b.p.length; i += 2) {
        cx += b.p[i]; cz += b.p[i + 1];
        x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]);
        const j = (i + 2) % b.p.length; a += b.p[i] * b.p[j + 1] - b.p[j] * b.p[i + 1];
      }
      const o = { p: b.p, cx: cx / n, cz: cz / n, x0, z0, x1, z1, area: Math.abs(a / 2), h: b.h, n: b.n || '', g: !!b.g, roof: !!b.r };
      blds.push(o);
      put(bldGrid, x0, z0, x1, z1, o);
    }
  }
}
const water = JSON.parse(readFileSync(new URL('../public/data/water.json', import.meta.url), 'utf8'));
const waterBoxes = water.map((w) => {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < w.p.length; i += 2) { x0 = Math.min(x0, w.p[i]); x1 = Math.max(x1, w.p[i]); z0 = Math.min(z0, w.p[i + 1]); z1 = Math.max(z1, w.p[i + 1]); }
  return { p: w.p, x0, z0, x1, z1 };
});
const inWater = (x, z) => waterBoxes.some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && pip(x, z, w.p));
const places = JSON.parse(readFileSync(new URL('../public/data/places.json', import.meta.url), 'utf8'));
const avoidPts = [];
for (const v of Object.values(places)) if (v && Array.isArray(v.hide)) for (const [x, z] of v.hide) avoidPts.push([x, z]);
const fire = JSON.parse(readFileSync(new URL('../public/data/fire.json', import.meta.url), 'utf8')).stations;
const pol = JSON.parse(readFileSync(new URL('../public/data/police.json', import.meta.url), 'utf8')).posts;

// un edificio sólido (no marquesina) que contiene el punto
const solidAt = (x, z, m = 0) => {
  for (const b of near(bldGrid, x - m - 1, z - m - 1, x + m + 1, z + m + 1)) {
    if (b.roof || x < b.x0 - m || x > b.x1 + m || z < b.z0 - m || z > b.z1 + m) continue;
    if (pip(x, z, b.p)) return b;
    if (m > 0) for (let i = 0; i < b.p.length; i += 2) { const j = (i + 2) % b.p.length; if (segDist(x, z, b.p[i], b.p[i + 1], b.p[j], b.p[j + 1]).d < m) return b; }
  }
  return null;
};
// distancia al borde de la calzada más cercana (negativa si está sobre ella)
const roadGap = (x, z, noService = false) => {
  let g = Infinity;
  for (const s of near(segGrid, x - 2, z - 2, x + 2, z + 2)) {
    if (!s.any || (noService && s.t === 'service')) continue;
    g = Math.min(g, segDist(x, z, s.ax, s.az, s.bx, s.bz).d - s.w / 2);
  }
  return g;
};

// ---------- gasolineras de OSM ----------
const osm = JSON.parse(gunzipSync(readFileSync(new URL('./raw/osm.json.gz', import.meta.url)))).elements;
const want = osm.filter((e) => e.tags && (e.tags.amenity === 'fuel' || e.tags.amenity === 'charging_station'));
const needNodes = new Set(), needWays = new Set();
for (const e of want) {
  if (e.type === 'way') for (const n of e.nodes) needNodes.add(n);
  if (e.type === 'relation') for (const m of e.members) if (m.type === 'way') needWays.add(m.ref);
}
const ways = new Map();
for (const e of osm) if (e.type === 'way' && needWays.has(e.id)) { ways.set(e.id, e); for (const n of e.nodes) needNodes.add(n); }
const nodes = new Map();
for (const e of osm) if (e.type === 'node' && needNodes.has(e.id)) nodes.set(e.id, proj(e.lat, e.lon));
const ringOf = (ids) => { const p = []; for (const id of ids) { const q = nodes.get(id); if (q) p.push(q[0], q[1]); } return p; };

const BRANDS = ['Primax', 'Terpel', 'Shell', 'Mobil', 'Petroecuador', 'Petrorios', 'Masgas', 'Mas Gas', 'PyS', 'P&S', 'PDV', 'PVD', 'Copedesa'];
function cleanName(t) {
  let n = (t.name || '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
  if (t.amenity === 'charging_station') return n || t.operator || 'Electrolinera';
  if (!n) n = t.brand ? `Gasolinera ${t.brand}` : 'Gasolinera';
  if (!/gasolinera/i.test(n)) n = 'Gasolinera ' + n;
  return n.replace(/Gasolinera\s*-\s*/i, 'Gasolinera ').replace(/\s+-\s*/g, ' · ').replace(/\s+/g, ' ');
}
function brandOf(t, name) {
  const s = `${t.brand || ''} ${name} ${t.operator || ''}`;
  for (const b of BRANDS) if (new RegExp(b.replace(/[&]/g, '\\&'), 'i').test(s)) return b === 'Mas Gas' ? 'Masgas' : b === 'P&S' ? 'PyS' : b === 'PVD' ? 'PDV' : b;
  return '';
}

const found = [];
for (const e of want) {
  let p = null;
  if (e.type === 'way') p = ringOf(e.nodes);
  else if (e.type === 'relation') {
    // la parte exterior más grande
    let best = null, ba = 0;
    for (const m of e.members) {
      if (m.type !== 'way' || m.role === 'inner') continue;
      const w = ways.get(m.ref); if (!w) continue;
      const q = ringOf(w.nodes); let a = 0;
      for (let i = 0; i < q.length; i += 2) { const j = (i + 2) % q.length; a += q[i] * q[j + 1] - q[j] * q[i + 1]; }
      if (Math.abs(a) > ba) { ba = Math.abs(a); best = q; }
    }
    p = best;
  } else if (Number.isFinite(e.lat)) { const [x, z] = proj(e.lat, e.lon); p = [x - 4, z - 4, x + 4, z - 4, x + 4, z + 4, x - 4, z + 4]; }
  if (!p || p.length < 6) continue;
  let cx = 0, cz = 0, a = 0;
  for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, cr = p[i] * p[j + 1] - p[j] * p[i + 1]; a += cr; cx += (p[i] + p[j]) * cr; cz += (p[i + 1] + p[j + 1]) * cr; }
  if (Math.abs(a) < 1e-6) { cx = 0; cz = 0; for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; } cx /= p.length / 2; cz /= p.length / 2; }
  else { cx /= 3 * a; cz /= 3 * a; }
  const t = e.tags;
  const name = cleanName(t);
  found.push({ p, cx, cz, area: Math.abs(a / 2), name, brand: brandOf(t, name), ev: t.amenity === 'charging_station', roof: t.building === 'roof', st: t['addr:street'] || '', src: `osm:${e.type}/${e.id}` });
}
// el mismo lugar cargado dos veces (marquesina y predio): queda uno
found.sort((a, b) => b.area - a.area);
const stations = [];
for (const f of found) {
  const dup = stations.find((s) => s.ev === f.ev && Math.hypot(s.cx - f.cx, s.cz - f.cz) < 30);
  if (dup) { if (dup.name === 'Gasolinera' && f.name !== 'Gasolinera') { dup.name = f.name; dup.brand = f.brand; } dup.roofs = (dup.roofs || []).concat([f.p]); continue; }
  stations.push(f);
}

// ---------- sitio de las islas de surtidores ----------
// La isla va a lo largo de la calle; el carro se para a cualquiera de los dos lados (carril de 3,2 m).
const IL = 7, IW = 1.4, LANE = 3.3;
const out = [], outside = [];
for (const st of stations) {
  if (!inKeep(st.cx, st.cz)) { outside.push(st.name); continue; }
  // la calle de la gasolinera: la de manejo más cercana al centro del predio
  let road = null;
  for (const s of near(segGrid, st.cx - 80, st.cz - 80, st.cx + 80, st.cz + 80)) {
    if (!s.drive || s.t === 'service') continue;
    const q = segDist(st.cx, st.cz, s.ax, s.az, s.bx, s.bz);
    const score = q.d - s.w / 2 + (s.n ? 0 : 6) + (/^(trunk|primary|secondary|tertiary)/.test(s.t) ? -12 : 0);
    if (!road || score < road.score) road = { s, q, score };
  }
  if (!road || road.q.d > 85) { outside.push(st.name + ' (sin calle cerca)'); continue; }
  const s = road.s, ux = (s.bx - s.ax) / s.len, uz = (s.bz - s.az) / s.len;
  const a = Math.atan2(uz, ux);
  // candidatos: dentro del predio (o de su marquesina), con la isla y los dos carriles libres
  const polys = [st.p, ...(st.roofs || [])];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of polys) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  x0 -= 8; z0 -= 8; x1 += 8; z1 += 8;
  const roofPolys = polys.filter((p, i) => (i === 0 ? st.roof : true));
  for (const b of near(bldGrid, x0, z0, x1, z1)) if (b.roof && pip(b.cx, b.cz, st.p)) roofPolys.push(b.p);
  let best = null;
  for (let x = x0; x <= x1; x += 1.5) for (let z = z0; z <= z1; z += 1.5) {
    const inLot = polys.some((p) => pip(x, z, p));
    const dc = Math.hypot(x - st.cx, z - st.cz);
    if (!inLot && dc > 14) continue;
    // la isla y los dos lados donde paran los carros
    const nx = -uz, nz = ux;
    let free = true, gap = Infinity;
    for (const du of [-IL / 2 - 1, 0, IL / 2 + 1]) for (const dv of [-LANE, 0, LANE]) {
      const qx = x + ux * du + nx * dv, qz = z + uz * du + nz * dv;
      if (solidAt(qx, qz)) { const b = solidAt(qx, qz); if (!b.g) { free = false; break; } }
      if (inWater(qx, qz)) { free = false; break; }
      gap = Math.min(gap, roadGap(qx, qz, true)); // los caminos de servicio del predio no cuentan
    }
    if (!free) continue;
    if (gap < 0.3) continue; // la isla no pisa la calzada
    const underRoof = roofPolys.some((p) => pip(x, z, p));
    let pen = dc * (inLot ? 1 : 2.5) + (underRoof ? 0 : 6) + (inLot ? 0 : 10);
    for (const [ax, az] of avoidPts) if (Math.hypot(ax - x, az - z) < 12) pen += 200;
    for (const f of fire) if (Math.hypot(f.c.x - x, f.c.z - z) < 25) pen += 200;
    for (const p of pol) if (Math.hypot(p.b.x - x, p.b.z - z) < 10) pen += 200;
    if (!best || pen < best.pen) best = { x, z, pen, underRoof, inLot };
  }
  if (!best || best.pen > 150) { outside.push(st.name + ' (sin sitio libre para los surtidores)'); continue; }
  // edificios generados que pisan la isla, los carriles o el predio: se ocultan
  const hide = [];
  for (const b of near(bldGrid, x0, z0, x1, z1)) {
    if (!b.g || b.roof) continue;
    let hit = polys.some((p) => pip(b.cx, b.cz, p));
    for (const du of [-IL / 2 - 2, 0, IL / 2 + 2]) for (const dv of [-LANE - 1.5, 0, LANE + 1.5]) {
      const qx = best.x + ux * du - uz * dv, qz = best.z + uz * du + ux * dv;
      if (!hit && pip(qx, qz, b.p)) hit = true;
    }
    if (hit) hide.push([r1(b.cx), r1(b.cz)]);
  }
  const q = road.q;
  const o = {
    n: st.name, b: st.brand || undefined, ev: st.ev ? 1 : undefined,
    x: r1(best.x), z: r1(best.z), a: Math.round(a * 1000) / 1000,
    roof: best.underRoof ? 1 : 0,
    r: { x: r1(q.px), z: r1(q.pz), w: r1(s.w), st: s.n || st.st || '' },
    hide: hide.length ? hide : undefined,
    src: st.src,
  };
  out.push(o);
  console.log(`${st.name.padEnd(46)} ${st.ev ? 'eléctrica ' : ''}${best.underRoof ? 'bajo techo' : 'techo propio'} · ${Math.round(Math.hypot(best.x - st.cx, best.z - st.cz))} m del centro · calle «${s.n}» · oculta ${hide.length} · ${st.src}`);
}
writeFileSync(new URL('../public/data/fuel.json', import.meta.url), JSON.stringify({ stations: out }));
console.log('\nGasolineras en el mapa:', out.filter((o) => !o.ev).length, '· electrolineras:', out.filter((o) => o.ev).length, '· fuera:', outside.length);
for (const l of outside) console.log('  fuera:', l);

// ---------- puntos de trabajo en las veredas ----------
const JOB = /^(primary|secondary|tertiary|residential|unclassified|living_street)$/;
const names = [], nameIx = new Map();
const nameId = (n) => { if (!n) return -1; let i = nameIx.get(n); if (i == null) { i = names.length; names.push(n); nameIx.set(n, i); } return i; };
const spots = [];
const grid = new Set();
const STEP = 170;
let side = 1;
for (const r of roads) {
  if (!JOB.test(r.t)) continue;
  let acc = STEP * 0.5;
  for (let i = 0; i + 3 < r.p.length; i += 2) {
    const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1) continue;
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    let d = acc;
    for (; d < len; d += STEP) {
      // lejos de las esquinas, para que el carro pueda pararse
      if (d < 12 || d > len - 12) continue;
      side = -side;
      const nx = -uz * side, nz = ux * side, w = r.w || 7;
      const px = ax + ux * d, pz = az + uz * d;
      const sx = px + nx * (w / 2 + 1.6), sz = pz + nz * (w / 2 + 1.6);
      if (!inKeep(sx, sz, 40)) continue;
      const gk = Math.floor(sx / 60) * 100003 + Math.floor(sz / 60);
      if (grid.has(gk)) continue;
      if (solidAt(sx, sz, 0.6) || inWater(sx, sz) || roadGap(sx, sz) < 0.4) continue;
      if (avoidPts.some(([x, z]) => Math.hypot(x - sx, z - sz) < 25)) continue;
      grid.add(gk);
      // fachada pegada a la vereda: el primer edificio hacia adentro, entre 1 y 14 m (para los incendios)
      let fx = null, fz = null;
      for (let k = 1; k <= 14; k += 0.5) {
        const qx = sx + nx * k, qz = sz + nz * k;
        if (roadGap(qx, qz) < 0) break;
        const b = solidAt(qx, qz);
        if (b) { if (b.h < 30 && b.area < 3000 && !b.n) { fx = r1(sx + nx * (k - 0.6)); fz = r1(sz + nz * (k - 0.6)); } break; }
      }
      const h = Math.atan2(uz, ux);
      spots.push(fx == null ? [r1(sx), r1(sz), Math.round(h * 100), nameId(r.n)] : [r1(sx), r1(sz), Math.round(h * 100), nameId(r.n), fx, fz]);
    }
    acc = d - len;
  }
}
writeFileSync(new URL('../public/data/jobspots.json', import.meta.url), JSON.stringify({ names, spots }));
console.log('Puntos de trabajo:', spots.length, '· con fachada para incendios:', spots.filter((s) => s.length > 4).length, '· calles:', names.length);
