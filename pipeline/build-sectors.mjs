// Sectores para la pantalla: el barrio, la ciudadela o la etapa por donde va el jugador
// (Centro, Urdesa Central, Sauces 9, Alborada 3era etapa…).
// Uso: node pipeline/build-sectors.mjs   (lee pipeline/raw/sectors.json o sectors.json.gz)
// Salida: public/data/sectors.json
//
// Fuentes, de OpenStreetMap (ODbL):
//  - contornos de nivel 10 (barrios y ciudadelas) y place=quarter/neighbourhood/suburb dibujados como áreas;
//  - áreas residenciales con nombre (urbanizaciones de Samborondón, ciudadelas que no tienen contorno);
//  - puntos place=suburb/quarter/neighbourhood (etapas sin contorno: Guayacanes, Mucho Lote).
// No se usan las manzanas (place=city_block): son demasiado finas para la pantalla.
// En el juego gana el contorno más pequeño que contiene al jugador; dentro de un contorno grande,
// las etapas que solo tienen punto se reparten el área por cercanía (son aproximadas).

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BBOX, ORIGIN } from './config.mjs';

const RAW = new URL('./raw/sectors.json', import.meta.url);
const RAWGZ = new URL('./raw/sectors.json.gz', import.meta.url);
const OUT = new URL('../public/data/sectors.json', import.meta.url);
const raw = JSON.parse(existsSync(RAW) ? readFileSync(RAW, 'utf8') : gunzipSync(readFileSync(RAWGZ)).toString('utf8'));

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const [minX, minZ] = proj(BBOX.north, BBOX.west);
const [maxX, maxZ] = proj(BBOX.south, BBOX.east);

// ---------- nombres ----------
// nombres que no son sectores (zonificación, comercios, edificios, pruebas)
const JUNK = /^(z[mr]|muelle|terminal portuari|balneario|zona tipo|ejemplo|area por determinar|patio|residencia|edificio|\d+$)|centro comercial|hipermercado|restaurant|facultad|universidad|uide|tecnol[oó]gico|fasco|estaci[oó]n|terminal terrestre|parque seminario|mercado municipal|parque empresarial|mirador|lotizaci[oó]n|industrial|casas colectivas|torre|condominio|\bmanzana\b|\bs\.a\.?(\s|$)/i;
// parroquias urbanas del casco central: para la gente es «el Centro»
const CENTRO = new Set(['Rocafuerte', 'Olmedo-San Alejo', 'Bolívar-Sagrario', 'Nueve de Octubre Oeste', 'Nueve de Octubre Este', 'Roca', 'Carbo-Concepción', 'Pedro Carbo', 'Bolívar', 'Bolivar', 'Centro']);
// la parroquia Ayacucho (el Capwell, el Parque Forestal, el Sagrados Corazones) es el «Centro Sur»
const CENTRO_SUR = new Set(['Ayacucho']);
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15 };
// como se escribe en Guayaquil: 1era, 2da, 3era, 4ta…
const ORD = ['', '1era', '2da', '3era', '4ta', '5ta', '6ta', '7ma', '8va', '9na', '10ma', '11va', '12va', '13va', '14va', '15va'];
const FIX = [
  [/\bRio\b/g, 'Río'], [/\bColon\b/g, 'Colón'], [/\bOrquideas\b/g, 'Orquídeas'], [/\bCondor\b/g, 'Cóndor'],
  [/\bIetel\b|\bIETEL\b/g, 'IETEL'], [/\bAlamos\b/g, 'Álamos'], [/\bOnix\b/g, 'Ónix'], [/\bFerrroviaria\b/g, 'Ferroviaria'],
  [/\bMaria\b/g, 'María'], [/\bMetropolis\b/g, 'Metrópolis'], [/\bRomadera\b/g, 'Romareda'], [/\bDuran\b/g, 'Durán'], [/^Urbano /, ''], [/^Cdla\.?\s*/, 'Ciudadela '], [/^Coop[.-]\s*/, 'Cooperativa '],
  [/^Urb\.\s*/, ''], [/^Urbanización (?:[-–]\s*)?/, ''], [/^Conjunto Residencial /, ''], [/\s+-\s+/g, ' – '], [/\s{2,}/g, ' '],
];
function titleCase(s) {
  if (s !== s.toUpperCase()) return s;
  const low = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y']);
  return s.toLowerCase().split(' ').map((w, i) => (i && low.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
}
function clean(name) {
  if (!name) return null;
  let n = titleCase(name.trim());
  n = n.replace(/^Ciudadela Bellavista, (\w+) Etapa, Manzana \d+$/i, 'Bellavista $1 etapa');
  for (const [re, to] of FIX) n = n.replace(re, to);
  // «Alborada IX Etapa», «Alborada VII», «Guayacanes 1ª Etapa», «Mucho Lote I – Etapa 6»
  let m = n.match(/^(Alborada) ([IVX]+)(?: etapa)?$/i);
  if (m && ROMAN[m[2].toUpperCase()]) return `Alborada ${ORD[ROMAN[m[2].toUpperCase()]]} etapa`;
  m = n.match(/^(.+?) (\d+)ª etapa$/i);
  if (m) return `${m[1]} ${ORD[+m[2]] || m[2]} etapa`;
  m = n.match(/^Mucho Lote (?:I|1) – Etapa (\d+)$/i);
  if (m) return `Mucho Lote 1, ${ORD[+m[1]]} etapa`;
  m = n.match(/^(Garzota|Sauces|Samanes|Rosales|Urdenor|Mucho Lote) ([IVX]+)$/i);
  if (m && ROMAN[m[2].toUpperCase()]) return `${m[1]} ${ROMAN[m[2].toUpperCase()]}`;
  // «Cdla. Metrópolis II – Etapa E», «Metropolis 2» → «Metrópolis 2»
  m = n.match(/^(?:Ciudadela )?Metrópolis (I{1,2}|1|2)\b/i);
  if (m) return `Metrópolis ${ROMAN[m[1].toUpperCase()] || m[1]}`;
  // las urbanizaciones de La Joya: «Brillante – La Joya» → «La Joya, Brillante»
  m = n.match(/^(.+?) – La Joya$/);
  if (m) return `La Joya, ${m[1]}`;
  n = n.replace(/^Parroquia /, '');
  if (/^Barrio (del Sagrario|de la Merced|de la Victoria|del Puente|de la Sabana)$/.test(n)) return 'Centro';
  if (CENTRO.has(n)) return 'Centro';
  if (CENTRO_SUR.has(n)) return 'Centro Sur';
  // «Acacia» es un punto suelto junto a la base naval que tapaba al Astillero (las Acacias tienen su contorno)
  if (n === 'Acacia') return null;
  // La Floresta y sus cooperativas: «Coop. Floresta 2», «FLORESTA 1» → «La Floresta 2»
  m = n.match(/^(?:Cooperativa )?Floresta(?: (\d|I{1,3}))?$/i);
  if (m) return m[1] ? `La Floresta ${ROMAN[m[1].toUpperCase()] || m[1]}` : 'La Floresta';
  return n;
}
// clave para reconocer el mismo sector escrito de dos formas («Ciudadela Garzota» = «Garzota»)
const key = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^(ciudadela|urbanizacion|cooperativa|barrio|cdla) /, '').replace(/[^a-z0-9]/g, '');

// ---------- geometría ----------
function ringArea(p) {
  let a = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += (p[j] - p[i]) * (p[j + 1] + p[i + 1]);
  return a / 2;
}
// Douglas-Peucker sobre un anillo plano [x,z,x,z…]
function simplify(p, tol) {
  const n = p.length / 2;
  if (n < 5) return p;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  // anillo cerrado: se parte en el punto más lejano del primero para que el método tenga una cuerda
  let far = 0, fd = -1;
  for (let i = 1; i < n - 1; i++) { const d = Math.hypot(p[i * 2] - p[0], p[i * 2 + 1] - p[1]); if (d > fd) { fd = d; far = i; } }
  keep[far] = 1;
  const stack = [[0, far], [far, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = p[a * 2], az = p[a * 2 + 1], bx = p[b * 2], bz = p[b * 2 + 1];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
    let md = 0, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i * 2] - ax) * dz - (p[i * 2 + 1] - az) * dx) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol && mi > 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
  return out;
}
const geomRing = (g) => g.flatMap((q) => proj(q.lat, q.lon));
// une los tramos de una relación en anillos cerrados
function joinRings(ways) {
  const segs = ways.filter((w) => w && w.length > 1).map((w) => w.map((q) => [q.lat, q.lon]));
  const rings = [];
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
  while (segs.length) {
    let cur = segs.shift();
    let guard = 0;
    while (!same(cur[0], cur[cur.length - 1]) && guard++ < 5000) {
      const end = cur[cur.length - 1];
      const i = segs.findIndex((s) => same(s[0], end) || same(s[s.length - 1], end));
      if (i < 0) break;
      const s = segs.splice(i, 1)[0];
      cur = cur.concat(same(s[0], end) ? s.slice(1) : s.reverse().slice(1));
    }
    if (cur.length >= 4 && same(cur[0], cur[cur.length - 1])) rings.push(cur.flatMap(([lat, lon]) => proj(lat, lon)));
  }
  return rings;
}

// Sectores que OpenStreetMap no dibuja: un punto aproximado con su alcance en metros, que vale donde
// no hay contorno. La Joya queda al otro lado del puente Guayaquil–Daule, en el borde del mapa: sus
// etapas (Rubí, Ónix…) tienen contorno, pero entre ellas y en la llegada del puente no hay nada.
// (La Romareda está en OSM como «La Romadera»: se corrige arriba, en FIX.)
const EXTRA = [
  { n: 'La Joya', lat: -2.0490, lon: -79.9142, r: 520 },
  // el sur: entre las parroquias del centro y el río quedan franjas sin contorno
  { n: 'Centro Sur', lat: -2.2055, lon: -79.8845, r: 750 },
  { n: 'Del Astillero', lat: -2.2165, lon: -79.8805, r: 650 },
  // la Terminal 25 de Julio y el Registro Civil del Sur, del lado oeste de la Av. 25 de Julio (junto a la parada Valdivia)
  { n: 'Ciudadela Valdivia', lat: -2.2410, lon: -79.8975, r: 450 },
  // el oeste: la central térmica y la Vía a la Costa no tienen contorno de sector
  { n: 'El Salitral', lat: -2.1966, lon: -79.9541, r: 600 },
  // Los Ceibos y la Vía a la Costa: barrios y el campus que OSM solo marca como punto o no marca
  { n: 'Los Olivos', lat: -2.1687, lon: -79.9424, r: 250 },
  { n: 'Bim Bam Bum', lat: -2.1627, lon: -79.9293, r: 300 },
  { n: 'ESPOL', lat: -2.1476, lon: -79.9630, r: 900 },
  // el noroeste (pipeline/noroeste.mjs): entre las cooperativas con contorno quedan calles sin sector en OSM
  { n: 'Flor de Bastión', lat: -2.0985, lon: -79.9720, r: 1250 },
  { n: 'Paraíso de la Flor', lat: -2.1050, lon: -79.9525, r: 380 },
  { n: 'Sergio Toral', lat: -2.1100, lon: -79.9870, r: 900 },
  { n: 'Sergio Toral', lat: -2.0970, lon: -79.9890, r: 650 },
  { n: 'Monte Sinaí', lat: -2.1215, lon: -80.0150, r: 900 },
  { n: 'Socio Vivienda', lat: -2.1360, lon: -79.9700, r: 700 },
];

// ---------- recolectar ----------
const polys = [];
const points = [];
const LEVEL = { admin: 3, place: 2, res: 1 };
for (const e of raw.elements) {
  const t = e.tags || {};
  if (t.place === 'city_block') continue;
  const name = clean(t.name);
  if (!name || JUNK.test(t.name) || JUNK.test(name)) continue;
  if (e.type === 'node') {
    if (!t.place || t.place === 'village' || t.place === 'town') continue;
    const [x, z] = proj(e.lat, e.lon);
    if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
    points.push({ n: name, x: Math.round(x), z: Math.round(z) });
    continue;
  }
  let src;
  if (t.boundary && t.admin_level === '10') src = 'admin';
  else if (t.place && /^(suburb|neighbourhood|quarter|locality)$/.test(t.place)) src = 'place';
  else if (t.landuse === 'residential') src = 'res';
  else continue;
  let outers = [], inners = [];
  if (e.type === 'way') { if (e.geometry) outers = [geomRing(e.geometry)]; }
  else if (e.members) {
    outers = joinRings(e.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => m.geometry));
    inners = joinRings(e.members.filter((m) => m.type === 'way' && m.role === 'inner').map((m) => m.geometry));
  }
  for (const ring of outers) {
    const p = simplify(ring, 4).map((v) => Math.round(v));
    if (p.length < 8) continue;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    if (x1 < minX || x0 > maxX || z1 < minZ || z0 > maxZ) continue;
    let area = Math.abs(ringArea(p));
    const holes = inners.map((r) => simplify(r, 4).map((v) => Math.round(v))).filter((h) => h.length >= 8 && h[0] >= x0 && h[0] <= x1 && h[1] >= z0 && h[1] <= z1);
    for (const h of holes) area -= Math.abs(ringArea(h));
    // el contorno «Río Guayas» del sur (las cooperativas entre La Floresta y el río) es el Guasmo Norte
    const nm = name === 'Río Guayas' && src === 'admin' && z0 > proj(-2.23, ORIGIN.lon)[1] ? 'Guasmo Norte' : name;
    polys.push({ n: nm, src, area, b: [x0, z0, x1, z1], p, holes });
  }
}

const pip = (p, x, z) => {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};
const contains = (q, x, z) => x >= q.b[0] && x <= q.b[2] && z >= q.b[1] && z <= q.b[3] && pip(q.p, x, z) && !q.holes.some((h) => pip(h, x, z));
const centroid = (q) => { let sx = 0, sz = 0; const n = q.p.length / 2; for (let i = 0; i < q.p.length; i += 2) { sx += q.p[i]; sz += q.p[i + 1]; } return [sx / n, sz / n]; };

// áreas residenciales: solo las grandes (ciudadelas) o las que no caen dentro de un barrio con contorno
// (así un condominio pequeño no tapa a Sauces o a la Alborada, pero sí salen las urbanizaciones de Samborondón)
const named = polys.filter((q) => q.src !== 'res');
const res = polys.filter((q) => {
  if (q.src !== 'res') return false;
  if (q.area < 6000) return false;
  const [cx, cz] = centroid(q);
  // los barrios históricos del casco (del Sagrario, de la Merced…) quedan como «Centro», que es lo que se dice hoy
  if (q.n !== 'Puerto Santa Ana' && named.some((o) => o.n === 'Centro' && contains(o, cx, cz))) return false;
  if (q.area > 150000) return true;
  return !named.some((o) => o.area > q.area && contains(o, cx, cz));
});
let all = [...named, ...res];
// el mismo sector dibujado dos veces (contorno + área): se queda el más fino de cada nombre en el mismo sitio
all.sort((a, b) => a.area - b.area);
const final = [];
for (const q of all) {
  const [cx, cz] = centroid(q);
  if (final.some((o) => key(o.n) === key(q.n) && Math.abs(o.area - q.area) < q.area * 0.25 && contains(o, cx, cz))) continue;
  final.push(q);
}

// puntos: solo los que no repiten un contorno con el mismo nombre (esos se reparten el área por cercanía)
const keys = new Set(final.map((q) => key(q.n)));
const pts = [];
for (const e of EXTRA) { const [x, z] = proj(e.lat, e.lon); pts.push({ n: e.n, x: Math.round(x), z: Math.round(z), r: e.r, force: true }); }
for (const p of points) {
  if (keys.has(key(p.n))) continue;
  if (pts.some((o) => o.n === p.n && Math.hypot(o.x - p.x, o.z - p.z) < 300)) continue;
  pts.push(p);
}

// sector al que pertenece cada punto (el contorno más pequeño que lo contiene), para no cruzar límites
for (const p of pts) {
  if (p.force) continue;
  let best = null;
  for (const q of final) if (contains(q, p.x, p.z) && (!best || q.area < best.area)) best = q;
  p.in = best ? best.n : null;
}

// un punto solo sirve para repartir un contorno grande entre varias etapas (Guayacanes 1era a 5ta etapa)
// o donde no hay contorno (Samborondón); si es el único dentro de su contorno, es solo su etiqueta
const parentCount = {};
for (const p of pts) if (p.in) parentCount[p.in] = (parentCount[p.in] || 0) + 1;
const areaOf = Object.fromEntries(final.map((q) => [q.n, Math.max(q.area, areaOfMax(q.n))]));
function areaOfMax(n) { return Math.max(...final.filter((q) => q.n === n).map((q) => q.area)); }
pts.splice(0, pts.length, ...pts.filter((p) => p.force || !p.in || (parentCount[p.in] >= 2 && areaOf[p.in] > 250000)));

const out = {
  attribution: 'Datos © colaboradores de OpenStreetMap (ODbL)',
  polys: final.map((q) => ({ n: q.n, a: Math.round(q.area), b: q.b, p: q.p, ...(q.holes.length ? { h: q.holes } : {}) })),
  pts: pts.map((p) => ({ n: p.n, x: p.x, z: p.z, ...(p.in ? { in: p.in } : {}), ...(p.r ? { r: p.r } : {}) })),
};
writeFileSync(OUT, JSON.stringify(out));
console.log('sectores:', out.polys.length, 'contornos,', out.pts.length, 'puntos,', Math.round(JSON.stringify(out).length / 1024), 'KB');
const byName = {};
for (const q of out.polys) byName[q.n] = (byName[q.n] || 0) + 1;
console.log(Object.keys(byName).sort().join(' | '));
console.log('puntos:', out.pts.map((p) => `${p.n}${p.in ? ` (en ${p.in})` : ''}`).join(' | '));
