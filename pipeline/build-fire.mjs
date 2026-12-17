// Estaciones de bomberos de Guayaquil (compañías y cuarteles del Benemérito Cuerpo de Bomberos) para el juego.
// Lee pipeline/raw/fire.json (OSM, ODbL, de fetch-fire.mjs) y las regiones ya armadas (public/data/regions)
// para las calles y los edificios. Cada estación es un diseño propio: un galpón de dos portones con
// oficina, frente a la calle más cercana al punto de OSM, con una explanada donde quedan los camiones
// cisterna. Se busca un sitio junto al punto que no pise avenidas, agua ni lugares hechos a mano; los
// edificios genéricos que quedan debajo se ocultan (lista hide, como en north3/south).
// Salida: public/data/fire.json
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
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
const inKeep = (x, z) => x > minX + 30 && x < maxX - 30 && z > minZ + 30 && z < maxZ - 30 &&
  keepZones.some((k) => (k.r ? Math.hypot(x - k.x, z - k.z) < k.r - 40 : x > k.x0 + 15 && x < k.x1 - 15 && z > k.z0 + 15 && z < k.z1 - 15));

// ---------- estaciones de OSM ----------
const raw = JSON.parse(readFileSync(new URL('./raw/fire.json', import.meta.url), 'utf8')).elements;
// de otros cantones (Daule, Samborondón, Durán): fuera de Guayaquil
const OTHER = /Daule|Samborond|Dur[aá]n|BCBS|ferrara/i;
const fixCase = (s) => s.replace(/[A-ZÁÉÍÓÚÑÈÀÒ]{2,}\.?/g, (w) => {
  const low = w.toLowerCase().normalize('NFD').replace(/[\u0300]/g, '').normalize('NFC');
  if (/^(crnel|crnl|tnte|gral)\.?$/.test(low)) return low[0].toUpperCase() + low.slice(1);
  if (/^(y|de|del|la|el)$/.test(low)) return low;
  return low[0].toUpperCase() + low.slice(1);
}).replace(/\bCrnl\.?/g, 'Crnel.').replace(/\bCrnel\b(?!\.)/g, 'Crnel.');
// tildes que faltan en OSM
const ACCENTS = [[/\bAviles\b/, 'Avilés'], [/\bCucalon\b/g, 'Cucalón'], [/\bJimenez\b/, 'Jiménez'], [/\bVillacis\b/, 'Villacís'],
  [/\bPaez\b/, 'Páez'], [/\bGonzalez\b/, 'González'], [/\bJose\b/, 'José'], [/\bAdum\b/, 'Adúm'], [/^Bcbg$/, '']];
const found = [];
for (const e of raw) {
  const t = e.tags || {};
  if (t.amenity !== 'fire_station') continue;
  const name = (t.name || '').trim();
  if (OTHER.test(name) || OTHER.test(t.operator || '')) continue;
  const c = e.center || e;
  if (!Number.isFinite(c.lat)) continue;
  // número y tipo: el BCBG numera aparte sus compañías y sus cuarteles (en OSM algunas compañías dicen «Cuartel»)
  const m = name.match(/(Compa[ñn][ií]a|Cuartel)[^0-9]{0,12}(\d{1,2})/i) || name.match(/(Compa[ñn][ií]a)[^#]*No\.\s*(\d{1,2})/i);
  const num = m ? +m[2] : null;
  let k = m && /cuartel/i.test(m[1]) ? 'cuartel' : m ? 'cia' : null;
  // «Cuartel 34/49» de las cargas viejas son las compañías 34 y 49
  if (k === 'cuartel' && num > 20) k = 'cia';
  // nombre propio (lo que viene después del número)
  let n = '';
  if (m) {
    n = name.slice(name.indexOf(m[0]) + m[0].length).replace(/^[\s"“”·.,:-]+|[\s"“”)-]+$/g, '').replace(/\s*-\s*BCBG$/i, '').replace(/^\(|\)$/g, '');
  }
  n = fixCase(n).replace(/"/g, '').trim();
  for (const [a, b] of ACCENTS) n = n.replace(a, b);
  const [x, z] = proj(c.lat, c.lon);
  found.push({ k, num, n, x, z, raw: name, street: t['addr:street'] || '', way: e.type === 'way', src: `osm:${e.type}/${e.id}` });
}
// el mismo lugar puede estar como punto y como edificio; el mismo número a veces en dos sitios
const byKey = new Map(), loose = [];
for (const f of found) {
  if (f.num == null) { loose.push(f); continue; }
  const key = `${f.k}${f.num}`;
  const l = byKey.get(key) || [];
  l.push(f); byKey.set(key, l);
}
const stations = [];
for (const [key, l] of byKey) {
  // gana la carga con dirección (la del levantamiento de compañías del BCBG); entre punto y edificio, el edificio
  l.sort((a, b) => (!!b.street - !!a.street) || (b.way - a.way) || (b.n.length - a.n.length));
  const best = l[0];
  const far = l.filter((q) => Math.hypot(q.x - best.x, q.z - best.z) > 150);
  const name = l.map((q) => q.n).sort((a, b) => b.length - a.length)[0] || '';
  stations.push({ ...best, n: name, alt: far.map((q) => q.src) });
}
// sin número: «Benemérito Cuerpo de Bomberos de Guayaquil» (la comandancia), «Estación de bomberos», o sin nombre
for (const f of loose) {
  const near = stations.find((s) => Math.hypot(s.x - f.x, s.z - f.z) < 160);
  if (near) { near.also = (near.also || []).concat(f.src); if (/Bomberos de Guayaquil/i.test(f.raw) && f.way) near.hq = true; continue; }
  if (!/Bomberos de Guayaquil/i.test(f.raw)) continue; // sin nombre o de otra institución: no se sabe cuál es
  stations.push({ ...f, k: 'cia', num: null, n: 'Cuerpo de Bomberos de Guayaquil' });
}
// dos compañías en el mismo edificio (las fluviales 38 y 39 en Panamá y Tomás Martínez)
for (let i = 0; i < stations.length; i++) for (let j = stations.length - 1; j > i; j--) {
  const a = stations[i], b = stations[j];
  if (Math.hypot(a.x - b.x, a.z - b.z) > 40) continue;
  a.pair = { num: b.num, n: b.n, src: b.src };
  stations.splice(j, 1);
}

// ---------- calles y edificios de las regiones ya armadas ----------
const DRIVE = /^(trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)$/;
const RANK = { trunk: 1.6, primary: 1.15, secondary: 1, tertiary: 1, residential: 1, unclassified: 1.05, living_street: 1.2, service: 2.6 };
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
const seenB = new Set();
for (const f of readdirSync(RDIR)) {
  const reg = JSON.parse(readFileSync(new URL(f, RDIR), 'utf8'));
  for (const ch of Object.values(reg)) {
    for (const r of ch.roads) {
      const any = !!r.t && r.t !== 'footway' && r.t !== 'path' && r.t !== 'steps' && r.t !== 'cycleway' && r.t !== 'pedestrian' && !r.b; // un puente pasa por encima: no estorba
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        const s = { ax, az, bx, bz, len, w: r.w || 7, o: !!r.o, t: r.t, n: r.n || '', b: !!r.b, drive: DRIVE.test(r.t) && !r.b && !r.u, any };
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
      const o = { p: b.p, cx: cx / n, cz: cz / n, x0, z0, x1, z1, area: Math.abs(a / 2), h: b.h, n: b.n || '' };
      blds.push(o);
      put(bldGrid, x0, z0, x1, z1, o);
    }
  }
}
// agua (río, estero, lagunas) y lugares hechos a mano por otros módulos
const water = JSON.parse(readFileSync(new URL('../public/data/water.json', import.meta.url), 'utf8'));
const places = JSON.parse(readFileSync(new URL('../public/data/places.json', import.meta.url), 'utf8'));
const pip = (x, z, p) => {
  let ins = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
};
const waterBoxes = water.map((w) => {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < w.p.length; i += 2) { x0 = Math.min(x0, w.p[i]); x1 = Math.max(x1, w.p[i]); z0 = Math.min(z0, w.p[i + 1]); z1 = Math.max(z1, w.p[i + 1]); }
  return { p: w.p, x0, z0, x1, z1 };
});
const inWater = (x, z) => waterBoxes.some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && pip(x, z, w.p));
const avoidPts = [];
for (const v of Object.values(places)) if (v && Array.isArray(v.hide)) for (const [x, z] of v.hide) avoidPts.push([x, z]);
const avoidPolys = [];
for (const m of places.malls || []) if (m.b) avoidPolys.push(m.b);
for (const k of ['terminal', 'stadium', 'coliseo']) if (Array.isArray(places[k])) avoidPolys.push(places[k]);
const pol = JSON.parse(readFileSync(new URL('../public/data/police.json', import.meta.url), 'utf8')).posts;

// ---------- sitio de cada estación ----------
// medidas del diseño (metros): frente FW a lo largo de la calle; desde el borde de la calle,
// vereda SW, explanada AP y galpón BD de fondo
const FW = 18, SW = 1.6, AP = 9, BD = 12.5;
function evaluate(st, s, t, side) {
  const ux = (s.bx - s.ax) / s.len, uz = (s.bz - s.az) / s.len;
  const nx = -uz * side, nz = ux * side;
  const px = s.ax + ux * s.len * t, pz = s.az + uz * s.len * t;
  const v0 = s.w / 2 + 0.6, v1 = s.w / 2 + SW + AP + BD + 0.6;
  // marco del sitio: u a lo largo de la calle, v hacia adentro
  const toUV = (x, z) => [(x - px) * ux + (z - pz) * uz, (x - px) * nx + (z - pz) * nz];
  const inRect = (x, z, m = 0) => { const [u, v] = toUV(x, z); return Math.abs(u) < FW / 2 + m && v > v0 - m && v < v1 + m; };
  const at = (u, v) => [px + ux * u + nx * v, pz + uz * u + nz * v];
  const cx = px + nx * (v0 + v1) / 2, cz = pz + nz * (v0 + v1) / 2;
  let pen = 0;
  const hide = [];
  // edificios que pisa
  for (const b of near(bldGrid, cx - 25, cz - 25, cx + 25, cz + 25)) {
    let hit = inRect(b.cx, b.cz);
    for (let i = 0; !hit && i < b.p.length; i += 2) {
      const j = (i + 2) % b.p.length, x1 = b.p[i], z1 = b.p[i + 1], x2 = b.p[j], z2 = b.p[j + 1];
      const L = Math.hypot(x2 - x1, z2 - z1), k = Math.max(1, Math.ceil(L));
      for (let q = 0; q <= k && !hit; q++) hit = inRect(x1 + ((x2 - x1) * q) / k, z1 + ((z2 - z1) * q) / k, -0.3);
    }
    for (const [u, v] of [[-FW / 2, v0], [FW / 2, v0], [-FW / 2, v1], [FW / 2, v1], [0, (v0 + v1) / 2]]) if (!hit) { const [x, z] = at(u, v); hit = pip(x, z, b.p); }
    if (!hit) continue;
    if (b.area > 2600 || b.h > 40) pen += 900; // un bloque enorme o una torre no se borra
    else if (b.h > 25) pen += 300; // un edificio alto, solo si no queda otra
    if (b.n) pen += 200; // un edificio con nombre propio, mejor dejarlo
    pen += 3 + b.area * 0.012;
    hide.push(b);
  }
  // otras calles, agua y lugares hechos a mano dentro del sitio
  let roadHits = 0, wet = 0;
  const hitNames = new Set();
  for (let u = -FW / 2; u <= FW / 2; u += 2) for (let v = v0 + 0.5; v <= v1; v += 2) {
    const [x, z] = at(u, v);
    if (inWater(x, z)) wet++;
    for (const o of near(segGrid, x - 1, z - 1, x + 1, z + 1)) {
      if (o === s || !o.any) continue;
      const dx = o.bx - o.ax, dz = o.bz - o.az, L2 = dx * dx + dz * dz;
      const tt = Math.max(0, Math.min(1, ((x - o.ax) * dx + (z - o.az) * dz) / L2));
      if (Math.hypot(x - o.ax - dx * tt, z - o.az - dz * tt) < o.w / 2 + 0.3) { roadHits++; hitNames.add(o.t + ' ' + o.n); break; }
    }
  }
  pen += roadHits * 14 + wet * 60;
  for (const [x, z] of avoidPts) if (inRect(x, z, 4)) pen += 400;
  for (const p of avoidPolys) for (const [u, v] of [[0, (v0 + v1) / 2], [-FW / 2, v1], [FW / 2, v1], [-FW / 2, v0], [FW / 2, v0]]) { const [x, z] = at(u, v); if (pip(x, z, p)) pen += 400; }
  for (const p of pol) if (inRect(p.b.x, p.b.z, 6)) pen += 300; // la garita de un puesto policial
  const d = Math.hypot(cx - st.x, cz - st.z);
  // de qué lado de la calle estaba el punto de OSM
  const [, vp] = toUV(st.x, st.z);
  const wrongSide = vp < 0 ? 25 : 0;
  return { score: d * 0.9 + pen + wrongSide + (RANK[s.t] || 1.2) * 6, d, s, t, side, px, pz, ux, uz, nx, nz, v0, v1, hide, roadHits, wet, cx, cz, hitNames };
}
const out = [];
const outside = [];
for (const st of stations) {
  const label = st.num == null ? st.n : `${st.k === 'cuartel' ? 'Cuartel' : 'Compañía'} ${st.num}${st.n ? ' ' + st.n : ''}`;
  if (!inKeep(st.x, st.z)) { outside.push(label); continue; }
  let best = null;
  for (const s of near(segGrid, st.x - 90, st.z - 90, st.x + 90, st.z + 90)) {
    if (!s.drive || s.len < FW + 2) continue;
    const dx = s.bx - s.ax, dz = s.bz - s.az;
    const t0 = ((st.x - s.ax) * dx + (st.z - s.az) * dz) / (s.len * s.len);
    const m = (FW / 2 + 3) / s.len;
    if (Math.hypot(st.x - (s.ax + dx * Math.max(0, Math.min(1, t0))), st.z - (s.az + dz * Math.max(0, Math.min(1, t0)))) > 90) continue;
    for (const off of [0, -6, 6, -12, 12, -20, 20, -30, 30]) {
      const t = t0 + off / s.len;
      if (t < m || t > 1 - m) continue;
      for (const side of [1, -1]) {
        const e = evaluate(st, s, t, side);
        if (!best || e.score < best.score) best = e;
      }
    }
  }
  if (process.env.DBG && label.includes(process.env.DBG)) console.log('DBG', best && { score: best.score, d: best.d, roadHits: best.roadHits, hitNames: [...best.hitNames], wet: best.wet, hide: best.hide.map((h) => [h.area, h.h, h.n]), t: best.s.t, n: best.s.n, o: best.s.o });
  if (!best || best.score > 700) { outside.push(label + ' (sin sitio libre junto a una calle)'); continue; }
  const b = best;
  const a = Math.atan2(b.uz, b.ux);
  const o = {
    k: st.k, num: st.num, n: st.n, x: r1(st.x), z: r1(st.z),
    // centro del galpón, dirección de la calle y hacia dónde mira el frente (de la calle hacia adentro: nx, nz)
    c: { x: r1(b.px + b.nx * (b.v1 - BD / 2 - 0.3)), z: r1(b.pz + b.nz * (b.v1 - BD / 2 - 0.3)) },
    ap: { x: r1(b.px + b.nx * (b.v0 + SW + AP / 2)), z: r1(b.pz + b.nz * (b.v0 + SW + AP / 2)) },
    r: { x: r1(b.px), z: r1(b.pz), a: Math.round(a * 1000) / 1000, w: r1(b.s.w), s: b.side, st: b.s.n },
    hide: b.hide.map((h) => [r1(h.cx), r1(h.cz)]),
    moved: Math.round(b.d), src: st.src,
    // aproximada: el galpón quedó a más de 30 m del punto de OSM (no había sitio libre más cerca)
    aprox: b.d > 30 ? 1 : 0,
  };
  if (st.pair) o.pair = { num: st.pair.num, n: st.pair.n };
  if (st.hq) o.hq = 1;
  if (st.alt && st.alt.length) o.alt = st.alt;
  out.push(o);
  console.log(`${label.padEnd(52)} ${String(o.moved).padStart(3)} m del punto · calle ${b.s.t} «${b.s.n}» · oculta ${b.hide.length} · calles ${b.roadHits} · ${st.src}${o.alt ? ' · otro punto con el mismo número: ' + o.alt.join(', ') : ''}`);
}
out.sort((a, b) => (a.k === b.k ? (a.num ?? 99) - (b.num ?? 99) : a.k === 'cuartel' ? -1 : 1));
writeFileSync(new URL('../public/data/fire.json', import.meta.url), JSON.stringify({ stations: out }));
console.log('\nEstaciones en el mapa:', out.length, '· fuera del mapa:', outside.length);
for (const l of outside) console.log('  fuera:', l);
