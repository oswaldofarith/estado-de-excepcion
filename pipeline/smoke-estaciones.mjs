// Prueba del lugar de cada estación de la Metrovía (no necesita three): una por una revisa que
//  1) si OpenStreetMap tiene dibujado su andén, la del juego esté ahí mismo (ANDEN metros de lado, a lo largo sobre él);
//  2) ninguna calle que cruza pase por encima del andén, ni los carriles de los lados le entren;
//  3) los carros y buses, por donde de verdad ruedan, no rocen el andén ni la rampa;
//  4) tenga puertas del lado por donde pasa un recorrido y que algún recorrido pare en ella;
//  5) no pise casas con nombre (las que pisa por el filo world.js no las dibuja: se avisan).
// node pipeline/smoke-estaciones.mjs [archivo metroroutes.json] [--tabla]
import fs from 'node:fs';
import zlib from 'node:zlib';

const root = new URL('../', import.meta.url);
const arg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const tabla = process.argv.includes('--tabla');
const M = JSON.parse(fs.readFileSync(arg || new URL('public/data/metroroutes.json', root), 'utf8'));
const S = M.stations;
// (en Juan Pendola la calzada del juego es más ancha y el andén va en el parterre de al lado, a 4,8 m)
const ANDEN = 5;

// ---------- andenes reales ----------
const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('pipeline/raw/osm.json.gz', root))));
const LAT = -2.1917, LON = -79.8835, KX = 111320 * Math.cos((LAT * Math.PI) / 180), KZ = 110574;
const nodes = new Map();
for (const e of raw.elements) if (e.type === 'node') nodes.set(e.id, [(e.lon - LON) * KX, (LAT - e.lat) * KZ]);
function caja(p) { // rectángulo de menor área que encierra el contorno
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.5) continue;
    const c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l;
    const U = p.map((q) => q[0] * c + q[1] * s), V = p.map((q) => -q[0] * s + q[1] * c);
    const u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), A = (u1 - u0) * (v1 - v0);
    if (best && A >= best.A) continue;
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, largo = u1 - u0 >= v1 - v0;
    best = { A, x: cu * c - cv * s, z: cu * s + cv * c, a: largo ? Math.atan2(s, c) : Math.atan2(c, -s), L: Math.max(u1 - u0, v1 - v0), W: Math.min(u1 - u0, v1 - v0) };
  }
  return best;
}
const reales = [], vistos = new Set();
for (const w of raw.elements) {
  if (w.type !== 'way' || !w.tags || vistos.has(w.id)) continue;
  const t = w.tags;
  if (!(t.public_transport === 'platform' || t.public_transport === 'station' || t.building === 'train_station' || t.highway === 'platform')) continue;
  vistos.add(w.id);
  let p = (w.nodes || []).map((i) => nodes.get(i)).filter(Boolean);
  if (p.length < 4) continue;
  if (p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p = p.slice(0, -1);
  const c = caja(p);
  if (c && c.L > 18 && c.L < 150 && c.W < 14) reales.push({ ...c, n: t.name || '', id: w.id });
}

// ---------- calles y casas alrededor de las estaciones ----------
const cerca = new Set();
for (const s of S) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) cerca.add(`${Math.floor(s.x / 200) + i}_${Math.floor(s.z / 200) + j}`);
const roads = [], casas = [], dir = new URL('public/data/regions/', root);
for (const f of fs.readdirSync(dir)) {
  const b = fs.readFileSync(new URL(f, dir)), reg = JSON.parse(b[0] === 0x1f ? zlib.gunzipSync(b) : b);
  for (const [k, ch] of Object.entries(reg)) {
    if (!cerca.has(k)) continue;
    for (const r of ch.roads || []) {
      if (/^(footway|path|pedestrian|steps|cycleway|track)$/.test(r.t) || r.b) continue;
      for (let i = 0; i < r.p.length - 2; i += 2) roads.push({ ax: r.p[i], az: r.p[i + 1], bx: r.p[i + 2], bz: r.p[i + 3], w: r.w, o: r.o, t: r.t, n: r.n || r.t });
    }
    for (const b2 of ch.buildings || []) if (!b2.roof && b2.p && b2.p.length >= 6) casas.push(b2);
  }
}
const rutas = [];
M.routes.forEach((r, k) => { if (r.ref !== 'S8') for (let i = 0; i < r.p.length - 2; i += 2) rutas.push({ ax: r.p[i], az: r.p[i + 1], bx: r.p[i + 2], bz: r.p[i + 3], ref: r.ref, k }); });
const distSeg = (x, z, s) => { const dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L2)); return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t); };
const dentro = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };

let bad = 0;
const cuenta = { conAnden: 0, sinAnden: 0, filo: 0 }, malas = new Set(), filas = [];
S.forEach((s, i) => {
  const mal = (m) => { console.error(`MAL ${i} ${s.n}: ${m}`); bad++; malas.add(i); };
  const c = Math.cos(s.a), n = Math.sin(s.a), W = s.w / 2, baja = s.k === 'p' || s.k === 't';
  const P = (u, v) => [s.x + u * c - v * n, s.z + u * n + v * c], uv = (x, z) => [(x - s.x) * c + (z - s.z) * n, -(x - s.x) * n + (z - s.z) * c];
  const u0 = -s.l / 2 - (baja ? 0 : 7), u1 = s.l / 2;
  const fila = { i, n: s.n, lado: '', roce: 99, carros: 99, cruce: 0, casas: 0 };
  filas.push(fila);
  if (!M.routes.some((r) => r.st.includes(i)) && s.k !== 't') mal('ningún recorrido para en ella');
  if (s.nm) return; // el andén de la 25 de Julio es el patio de buses de sur2.js
  // 1) el andén de verdad
  if (!s.k) {
    let q = null, d = 90;
    for (const r of reales) { const e = Math.hypot(r.x - s.x, r.z - s.z); if (e < d) { d = e; q = r; } }
    // si ese andén es el de otra parada (la del otro sentido), esta no tiene el suyo dibujado
    if (q && S.some((o) => o !== s && Math.hypot(q.x - o.x, q.z - o.z) < d)) q = null;
    if (q) {
      cuenta.conAnden++;
      const [u, v] = uv(q.x, q.z);
      fila.lado = Math.abs(v).toFixed(1);
      if (Math.abs(v) > ANDEN + Math.max(0, (q.W - s.w) / 2)) mal(`está a ${Math.abs(v).toFixed(1)} m de lado de su andén real`);
      if (Math.abs(u) > Math.max(12, q.L / 2)) mal(`está corrida ${Math.abs(u).toFixed(0)} m a lo largo de su andén real`);
    } else cuenta.sinAnden++;
  }
  // 2) y 3) calles
  const cercanas = roads.filter((r) => distSeg(s.x, s.z, r) < s.l / 2 + 22);
  for (const r of cercanas) {
    const l = Math.hypot(r.bx - r.ax, r.bz - r.az);
    if (l < 0.05) continue;
    const par = Math.abs((r.bx - r.ax) * c + (r.bz - r.az) * n) / l > 0.9;
    for (let u = -s.l / 2; u <= s.l / 2 + 0.01; u += s.l / 24) for (const v of [-W, 0, W]) {
      const [x, z] = P(u, v), e = r.w / 2 - distSeg(x, z, r);
      if (e > fila.cruce) { fila.cruce = e; fila.calle = r.n + (par ? '' : ' (cruza)'); }
    }
    // por donde ruedan: el eje si es de una vía, un carril a cada lado si es de dos
    const nx = -(r.bz - r.az) / l, nz = (r.bx - r.ax) / l;
    for (const o of r.o ? [0] : [Math.max(1.6, r.w / 4), -Math.max(1.6, r.w / 4)]) for (let k = 0, m = Math.ceil(l); k <= m; k++) {
      const [u, v] = uv(r.ax + ((r.bx - r.ax) * k) / m + nx * o, r.az + ((r.bz - r.az) * k) / m + nz * o);
      const du = Math.max(u0 - u, 0, u - u1), dv = Math.max(0, Math.abs(v) - W), d = du || dv ? Math.hypot(du, dv) : Math.abs(v) - W;
      if (d < fila.roce) { fila.roce = d; fila.via = r.n; }
      if (r.t !== 'service' && d < fila.carros) { fila.carros = d; fila.via = r.n; }
    }
  }
  // (en avenidas dibujadas más anchas que las de verdad el andén queda sobre el filo del asfalto: importa por dónde ruedan)
  if (fila.cruce > (/cruza/.test(fila.calle) || baja ? 0.6 : 5.5)) mal(`${fila.calle} le entra ${fila.cruce.toFixed(1)} m al andén`);
  // por los carriles solo de buses casi no hay carros sueltos, y el bus se arrima solo a su puesto
  if (fila.carros < 0.95) mal(`los carros de ${fila.via} pasan a ${fila.carros.toFixed(1)} m`);
  if (fila.roce < 0.35) mal(`el carril de los buses pasa a ${fila.roce.toFixed(1)} m`);
  // 4) puertas: como citylife.js, el bus la toma si viene a lo largo del andén, a menos de 13 m del borde, 80 a 14 m antes
  if (!baja) {
    let lados = 0;
    for (const r of M.routes) {
      if (!r.st.includes(i)) continue;
      for (let q = 0; q < r.p.length - 2; q += 2) {
        const [ua, va] = uv(r.p[q], r.p[q + 1]), [ub, vb] = uv(r.p[q + 2], r.p[q + 3]), l = Math.hypot(ub - ua, vb - va);
        if (l < 0.1 || Math.abs(ub - ua) / l < 0.92) continue;
        const dir = Math.sign(ub - ua);
        for (let d = 0; d <= l; d += 1) {
          const u = (ua + ((ub - ua) * d) / l) * dir, v = va + ((vb - va) * d) / l;
          if (u >= -80 && u <= -14 && Math.abs(v) <= W + (s.lej || 13)) lados |= v > 0 ? 1 : 2;
        }
      }
    }
    if (!(lados & s.d)) mal(`tiene las puertas del lado ${s.d} y los buses pasan por el ${lados || 'ninguno'}`);
    fila.puertas = `${s.d}/${lados}`;
  }
  // 5) casas
  const pisa = new Set();
  for (const b of casas) {
    if (Math.abs(b.p[0] - s.x) > 90 || Math.abs(b.p[1] - s.z) > 90) continue;
    let k = 0, tot = 0;
    for (let u = -s.l / 2; u <= s.l / 2 + 0.01; u += s.l / 16) for (const v of [-W * 0.95, 0, W * 0.95]) { tot++; if (dentro(...P(u, v), b.p)) k++; }
    // alargada como el andén y en su mismo eje: es la propia estación
    let v0 = 99, v1 = -99;
    for (let q = 0; q < b.p.length; q += 2) { const v = uv(b.p[q], b.p[q + 1])[1]; v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    if (k) pisa.add({ n: b.n, k: k / tot, propia: v1 - v0 < 14 && Math.abs(v0 + v1) < 6 && k / tot > 0.25 });
  }
  // el edificio que OSM dibuja para la propia estación no cuenta
  const ajenas = [...pisa].filter((b) => b.k < 0.75 && b.n !== s.n && !b.propia && !/metrov|estaci|parada|terminal/i.test(b.n || ''));
  fila.casas = ajenas.length;
  if (ajenas.length) cuenta.filo++;
  for (const b of ajenas) if (b.n && b.k > 0.05) mal(`pisa «${b.n}»`);
});
if (tabla) for (const f of filas) console.log(`${String(f.i).padStart(3)} ${f.n.slice(0, 30).padEnd(30)} lado ${f.lado || '  -'}  roce ${f.roce.toFixed(1)}  calzada ${f.cruce.toFixed(1)} ${f.cruce > 0.1 ? f.calle : ''}  casas ${f.casas} puertas ${f.puertas || ''}`);
console.log(`estaciones y paradas: ${S.length}; con andén en OpenStreetMap ${cuenta.conAnden}, sin andén ${cuenta.sinAnden}; pisan el filo de alguna casa sin nombre ${cuenta.filo}`);
if (bad) { console.error(`${malas.size} estaciones con problemas`); process.exit(1); }
console.log('todas las estaciones están en su sitio');
