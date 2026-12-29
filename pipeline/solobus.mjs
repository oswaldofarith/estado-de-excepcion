// Dónde va pintado el «SOLO BUS» de cada estación de la Metrovía: al centro del carril por donde se arrima el bus, entre
// los dos bordes que se ven (líneas pintadas, bordillo, parterre, rampa). Aquí se arma la calle alrededor de cada
// estación con el mismo código del juego (streets.js) y se mide sobre lo que queda pintado.
import fs from 'node:fs';
import zlib from 'node:zlib';

const nada2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => nada2d), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => nada2d, style: {} }) };
const { Builder } = await import('../src/geom.js');
const { addStreetDetail } = await import('../src/streets.js');
const { planoDeCalles, vecinasDeRegion, dibujarCalzadas } = await import('../src/veredas.js');
const { enEstacion } = await import('../src/metrovia.js');
const { RAMPA, escaleraDe } = await import('../src/anden.js');
const T = await import('../src/terrain.js');

const root = new URL('../', import.meta.url);
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const fetch0 = globalThis.fetch;
globalThis.fetch = async (f) => { const b = fs.readFileSync(new URL('public/data/' + f, root)); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
await T.loadTerrain('');
globalThis.fetch = fetch0;
const SENDA = new Set(['pedestrian', 'footway', 'path', 'track', 'corridor', 'cycleway']);
export const METRO = JSON.parse(fs.readFileSync(new URL('public/data/metroroutes.json', root), 'utf8'));
export const S = METRO.stations;
const C = 200, RG = 4, DOCK = 1.5; // DOCK: del borde del andén al centro del bus (citylife.js)

const regs = new Map();
function region(i, j) {
  const k = `${Math.floor(i / RG)}_${Math.floor(j / RG)}`;
  if (!regs.has(k)) {
    let d = {};
    try { const b = fs.readFileSync(new URL(`public/data/regions/${k}.json`, root)); d = JSON.parse(b[0] === 0x1f ? zlib.gunzipSync(b) : b); } catch { /* sin datos */ }
    regs.set(k, d);
  }
  return regs.get(k);
}
const chunk = (i, j) => region(i, j)[`${i}_${j}`];
// los pedazos de una senda, de metro en metro, que en la ladera quedan por encima del asfalto
function asoma(r) {
  const o = [];
  for (let q = 0; q + 3 < r.p.length; q += 2) {
    const [ax, az, bx, bz] = r.p.slice(q, q + 4), l = Math.hypot(bx - ax, bz - az) || 1, n = Math.ceil(l), nx = -(bz - az) / l, nz = (bx - ax) / l;
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * (k + 0.5)) / n, z = az + ((bz - az) * (k + 0.5)) / n;
      if (!S.some((s) => !s.nm && Math.hypot(s.x - x, s.z - z) < s.l / 2 + 45)) continue;
      const L = cerca(x, z);
      if (![-0.5, -0.25, 0, 0.25, 0.5].some((f) => { const X = x + nx * f * r.w, Z = z + nz * f * r.w, y = alto(L, X, Z); return y > -Infinity && T.heightAt(X, Z) + 0.08 > y - 0.02; })) continue;
      const e = 0.5 / n;
      o.push({ p: [x - (bx - ax) * e, z - (bz - az) * e, r.w, x + (bx - ax) * e, z + (bz - az) * e, r.w], gradas: true });
    }
  }
  return o;
}
// lo pintado, los parterres y las calzadas de un cuadro de la ciudad
const armados = new Map();
function cuadro(i, j) {
  const k = `${i}_${j}`;
  if (armados.has(k)) return armados.get(k);
  const d = chunk(i, j), out = { marcas: [], med: [], gradas: [], calles: [] };
  armados.set(k, out);
  if (!d) return out;
  const x0 = i * C, z0 = j * C, x1 = x0 + C, z1 = z0 + C, ground = (d.roads || []).filter((r) => !r.u && !r.e);
  const aqui = S.filter((s) => !s.nm && s.x > x0 - 45 && s.x < x1 + 45 && s.z > z0 - 45 && s.z < z1 + 45);
  const marks = new Builder(), nada = () => new Builder();
  addStreetDetail(ground, { plano: planoDeCalles(ground, vecinasDeRegion(region(i, j), i, j), null), flat: nada(), marks, sem: nada(), bulbs: nada(), pools: nada(), hfn: null, box: { x0, z0, x1, z1 }, tier: 0, metro: S, isFree: (x, z) => !enEstacion(aqui, x, z, 0.4) });
  for (let q = 0; q < marks.idx.length; q += 3) {
    const t = [0, 1, 2].flatMap((e) => { const v = marks.idx[q + e]; return [marks.pos[v * 3], marks.pos[v * 3 + 2]]; });
    out.marcas.push({ t, k: Math.floor(marks.uv[marks.idx[q] * 2] * 8) });
  }
  for (const r of ground) if (DRIVE.has(r.t)) for (let q = 0; q < r.p.length - 2; q += 2) out.calles.push({ ax: r.p[q], az: r.p[q + 1], bx: r.p[q + 2], bz: r.p[q + 3], w: r.w, o: r.o, m: r.m, t: r.t, n: r.n || r.t });
  // (y las gradas de los pasos peatonales, que tapan el piso pero no son borde del carril; en las laderas también asoman
  // las sendas, que en lo plano quedan debajo del asfalto)
  const ladera = T.hillsNear(x0, z0, x1, z1);
  const gradas = ground.filter((r) => r.t === 'steps').map((r) => ({ p: r.p.flatMap((v, q) => (q % 2 ? [v, r.w] : [v])), gradas: true }));
  if (ladera) for (const r of ground) if (SENDA.has(r.t)) gradas.push(...asoma(r));
  for (const m of [...(d.medians || []), ...gradas]) {
    const p = m.p, n = p.length / 3, E = [];
    for (let q = 0; q < n; q++) {
      const a = Math.max(0, q - 1), b = Math.min(n - 1, q + 1), tx = p[b * 3] - p[a * 3], tz = p[b * 3 + 1] - p[a * 3 + 1], l = Math.hypot(tx, tz) || 1, w = Math.max(0.2, p[q * 3 + 2] / 2);
      E.push([p[q * 3] - (tz / l) * w, p[q * 3 + 1] + (tx / l) * w, p[q * 3] + (tz / l) * w, p[q * 3 + 1] - (tx / l) * w]);
    }
    for (let q = 0; q < n - 1; q++) { const A = E[q], B = E[q + 1]; (m.gradas ? out.gradas : out.med).push({ t: [A[0], A[1], A[2], A[3], B[0], B[1]] }, { t: [A[2], A[3], B[0], B[1], B[2], B[3]] }); }
  }
  return out;
}
const distSeg = (x, z, s) => { const dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L2)); return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t); };

// los sitios donde se pinta: estación, lado y sentido de marcha a lo largo de su eje (metrovia.js)
const LADOS = (s) => (s.nm || s.k === 't' ? [] : s.k === 'p' ? [{ sd: -1, fwd: 1 }] : [1, -1].filter((q) => s.d & (q > 0 ? 1 : 2)).map((sd) => ({ sd, fwd: sd })));
// y el sentido en que de verdad pasan los buses por ahí (en tres sitios la calle va al revés de lo que supone el andén)
export const lados = (s) => LADOS(s).map((l) => {
  const m = marco(s, l), i = S.indexOf(s), hay = new Set();
  for (const r of METRO.routes) {
    if (!r.st.includes(i)) continue;
    let bd = 25, c = 0;
    for (let q = 0; q + 3 < r.p.length; q += 2) {
      const [au, av] = m.UV(r.p[q], r.p[q + 1]), [bu, bv] = m.UV(r.p[q + 2], r.p[q + 3]), du = bu - au, dv = bv - av, L2 = du * du + dv * dv || 1;
      const t = Math.max(0, Math.min(1, -(au * du + av * dv) / L2)), d = Math.hypot(au + du * t, av + dv * t);
      if (Math.abs(dv) < Math.abs(du) && d < bd) { bd = d; c = Math.sign(du); }
    }
    if (c) hay.add(c);
  }
  return hay.has(-1) && !hay.has(1) ? { sd: l.sd, fwd: -l.fwd, alreves: true } : l;
});

// la calle en el marco de una estación: u en el sentido de marcha desde el centro del andén, v hacia el lado de los buses
export function marco(s, { sd, fwd }) {
  const ux = Math.cos(s.a) * fwd, uz = Math.sin(s.a) * fwd, vx = -Math.sin(s.a) * sd, vz = Math.cos(s.a) * sd;
  const P = (u, v) => [s.x + u * ux + v * vx, s.z + u * uz + v * vz], UV = (x, z) => [(x - s.x) * ux + (z - s.z) * uz, (x - s.x) * vx + (z - s.z) * vz];
  const R = s.l / 2 + 60, tri = [], calles = [], ci = Math.floor(s.x / C), cj = Math.floor(s.z / C);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const q = cuadro(ci + i, cj + j);
    for (const [l, tipo] of [[q.marcas, 0], [q.med, 'parterre'], [q.gradas, 'gradas']]) for (const m of l) {
      if (Math.abs(m.t[0] - s.x) > R + 60 || Math.abs(m.t[1] - s.z) > R + 60) continue;
      const a = UV(m.t[0], m.t[1]), b = UV(m.t[2], m.t[3]), c = UV(m.t[4], m.t[5]);
      const u0 = Math.min(a[0], b[0], c[0]), u1 = Math.max(a[0], b[0], c[0]), v0 = Math.min(a[1], b[1], c[1]), v1 = Math.max(a[1], b[1], c[1]);
      if (u1 < -R || u0 > R || v1 < -25 || v0 > 25) continue;
      tri.push({ p: [a, b, c], u0, u1, v0, v1, k: tipo || ['blanca', 'blanca a trazos', 'doble amarilla', 'amarilla a trazos', 'cebra', 'amarilla'][m.k] });
    }
    for (const r of q.calles) if (distSeg(s.x, s.z, r) < R) calles.push(r);
  }
  // los andenes y rampas de las estaciones de al lado (y la propia)
  for (const o of S) {
    if (o.nm || Math.hypot(o.x - s.x, o.z - s.z) > R + 40) continue;
    const c = Math.cos(o.a), n = Math.sin(o.a), baja = o.k === 'p' || o.k === 't';
    const caja = (a, b, w, k) => { const e = [[a, -w], [b, -w], [b, w], [a, w]].map(([u, v]) => UV(o.x + u * c - v * n, o.z + u * n + v * c)); for (const p of [[e[0], e[1], e[2]], [e[0], e[2], e[3]]]) tri.push({ p, u0: Math.min(...p.map((q) => q[0])), u1: Math.max(...p.map((q) => q[0])), v0: Math.min(...p.map((q) => q[1])), v1: Math.max(...p.map((q) => q[1])), k }); };
    caja(-o.l / 2, o.l / 2, o.w / 2, 'andén');
    if (!baja) { caja(-o.l / 2 - RAMPA, -o.l / 2, 1.14, 'rampa'); caja(o.l / 2, o.l / 2 + escaleraDe(o).l, 1, 'escalera'); }
  }
  return { s, sd, fwd, P, UV, tri, calles, a: Math.atan2(uz, ux), v: s.w / 2 + DOCK };
}

// corte de la calle a lo ancho: lo que hay pintado o levantado sobre la recta que pasa por (u, v) con el giro g
function corta(p, u, v, tx, tv) { // intervalo del triángulo sobre la recta (u, v) + q·(tx, tv)
  let a = Infinity, b = -Infinity;
  for (let i = 0; i < 3; i++) {
    const A = p[i], B = p[(i + 1) % 3], da = (A[0] - u) * tv - (A[1] - v) * tx, db = (B[0] - u) * tv - (B[1] - v) * tx;
    if ((da > 0) === (db > 0)) continue;
    const f = da / (da - db), q = (A[0] + (B[0] - A[0]) * f - u) * tx + (A[1] + (B[1] - A[1]) * f - v) * tv;
    a = Math.min(a, q); b = Math.max(b, q);
  }
  return a < b ? [a, b] : null;
}
// el carril en (u, v): los bordes a la izquierda y a la derecha (metros desde v, hacia el andén negativo), y qué son
export function carril(m, u, v, g = 0, alcance = 7) {
  const tx = -Math.sin(g), tv = Math.cos(g), hay = [];
  for (const t of m.tri) {
    if (t.u1 < u - alcance || t.u0 > u + alcance || t.v1 < v - alcance || t.v0 > v + alcance || t.k === 'cebra' || t.k === 'gradas') continue;
    const q = corta(t.p, u, v, tx, tv);
    if (q) hay.push([q[0], q[1], t.k]);
  }
  const pista = (q) => { const [x, z] = m.P(u + q * tx, v + q * tv); return m.calles.some((r) => distSeg(x, z, r) < r.w / 2); };
  const tapa = hay.find((h) => h[0] <= 0 && h[1] >= 0);
  if (tapa) return { tapa: tapa[2] };
  if (!pista(0)) return { tapa: 'fuera de la calzada' };
  let a = -alcance, b = alcance, ka = '', kb = '';
  for (const h of hay) { if (h[1] < 0 && h[1] > a) { a = h[1]; ka = h[2]; } if (h[0] > 0 && h[0] < b) { b = h[0]; kb = h[2]; } }
  for (let q = 0; q > a; q -= 0.05) if (!pista(q)) { a = q; ka = 'bordillo'; break; }
  for (let q = 0; q < b; q += 0.05) if (!pista(q)) { b = q; kb = 'bordillo'; break; }
  return { a, b, ka, kb };
}
// ¿qué pisa el rectángulo de centro (u, v), giro g, medio largo hl y medio ancho hw?
export function pisa(m, u, v, g, hl, hw) {
  const cg = Math.cos(g), sg = Math.sin(g), out = new Set();
  const ejes = [[cg, sg], [-sg, cg]], R = Math.hypot(hl, hw);
  for (const t of m.tri) {
    if (t.u1 < u - R || t.u0 > u + R || t.v1 < v - R || t.v0 > v + R) continue;
    const e = [...ejes, ...[0, 1, 2].map((i) => { const A = t.p[i], B = t.p[(i + 1) % 3], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return [-(B[1] - A[1]) / l, (B[0] - A[0]) / l]; })];
    let sep = false;
    for (const [x, y] of e) {
      const c = u * x + v * y, r = Math.abs(cg * x + sg * y) * hl + Math.abs(-sg * x + cg * y) * hw, q = t.p.map((p) => p[0] * x + p[1] * y);
      if (Math.min(...q) > c + r - 0.01 || Math.max(...q) < c - r + 0.01) { sep = true; break; }
    }
    if (!sep) out.add(t.k);
  }
  for (const a of [-1, -0.5, 0, 0.5, 1]) for (const b of [-1, 1]) { const [x, z] = m.P(u + a * hl * cg - b * hw * sg, v + a * hl * sg + b * hw * cg); if (!m.calles.some((r) => distSeg(x, z, r) < r.w / 2)) out.add('fuera de la calzada'); }
  return [...out];
}

// ---------- el sitio de cada marca ----------
const LARGO = 3.25, TINTA = 1.0; // medio largo y medio ancho de lo pintado (metros)
export { LARGO, TINTA };
const giro = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// la calle por la que se rueda en (u, v): la más paralela a g de las que cubren el punto, con su giro y su lado
function via(m, u, v, g, holgura = 0) {
  const [x, z] = m.P(u, v);
  let best = null, bd = 0.45;
  for (const r of m.calles) {
    if (distSeg(x, z, r) > r.w / 2 + holgura) continue;
    const [au, av] = m.UV(r.ax, r.az), [bu, bv] = m.UV(r.bx, r.bz);
    let h = Math.atan2(bv - av, bu - au), contra = false;
    if (Math.abs(giro(h - g)) > Math.PI / 2) { h = giro(h + Math.PI); contra = true; }
    const d = Math.abs(giro(h - g)) + distSeg(x, z, r) / 100 + (r.t === 'service' ? 0.2 : 0);
    if (d < bd) { bd = d; const lado = -(u - au) * Math.sin(h) + (v - av) * Math.cos(h); best = { r, g: h, contra, lado }; }
  }
  return best;
}
// el carril de bus en (u, v), en el sentido del bus. Con `llano`, donde el asfalto de dos calles se junta y no hay línea
// que las separe, el borde que falta es el de la propia calle del bus
function carrilBus(m, u, v, g, llano = false) {
  const der = m.sd * m.fwd; // +1 si la derecha de quien maneja es v creciente
  const c = carril(m, u, v, via(m, u, v, g)?.g ?? g, 9);
  if (c.tapa) return null;
  if (!llano) {
    const q = via(m, u, v, g);
    if (!q || !c.ka || !c.kb || (q.r.o && q.contra)) return null;
    let { a, b } = c;
    if (b - a > q.r.w + 0.3) return null;
    if (b - a > 5.6) { // calle sin líneas: la mitad del andén, o la de la derecha si es de doble sentido
      if (c.ka !== 'bordillo' || c.kb !== 'bordillo') return null;
      const e = (a + b) / 2;
      if (q.r.o || der < 0) b = e; else a = e;
      if (a > -0.1 || b < 0.1) return null;
    }
    return b - a < 2.3 ? null : { c: (a + b) / 2, w: b - a, g: q.g, ka: c.ka, kb: c.kb };
  }
  let best = null;
  const [x, z] = m.P(u, v);
  for (const r of m.calles) {
    if (distSeg(x, z, r) > r.w / 2) continue;
    const [au, av] = m.UV(r.ax, r.az), [bu, bv] = m.UV(r.bx, r.bz);
    let h = Math.atan2(bv - av, bu - au);
    if (Math.abs(giro(h - g)) > Math.PI / 2) { if (r.o) continue; h = giro(h + Math.PI); }
    if (Math.abs(giro(h - g)) > 0.35) continue;
    const l = -(u - au) * Math.sin(h) + (v - av) * Math.cos(h), n = r.w > 5.6 ? Math.max(1, Math.round(r.w / 3.4)) : 1, W = r.w / n, i = Math.min(n - 1, Math.floor((l + r.w / 2) / W));
    let a = -r.w / 2 + i * W - l, b = a + W, ka = 'calle', kb = 'calle';
    if (c.a > a - 0.35) { a = c.a; ka = c.ka; } if (c.b < b + 0.35) { b = c.b; kb = c.kb; }
    if (b - a >= 2.3 && (!best || r.w < best.r.w)) best = { r, c: (a + b) / 2, w: b - a, g: h, ka, kb };
  }
  return best;
}
// una marca de centro (u, v): se acomoda al centro del carril y a su dirección; null si ahí no cabe limpia
function acomoda(m, u, v, g, llano) {
  let U = u, V = v, G = g, cortes = null;
  for (let it = 0; it < 4; it++) {
    const cg = Math.cos(G), sg = Math.sin(G); cortes = [];
    for (let q = -LARGO; q <= LARGO + 0.01; q += LARGO / 5) {
      const c = carrilBus(m, U + q * cg, V + q * sg, G, llano);
      if (!c) return null;
      // el centro, medido a lo ancho de la marca
      const du = -Math.sin(c.g) * c.c, dv = Math.cos(c.g) * c.c;
      cortes.push({ q, e: -du * sg + dv * cg, w: c.w, ka: c.ka, kb: c.kb });
    }
    const n = cortes.length, me = cortes.reduce((t, c) => t + c.e, 0) / n, p = cortes.reduce((t, c) => t + c.e * c.q, 0) / cortes.reduce((t, c) => t + c.q * c.q, 0);
    U += -me * sg; V += me * cg; G += Math.atan(p);
    if (Math.abs(me) < 0.005 && Math.abs(p) < 0.002) break;
  }
  const w = Math.min(...cortes.map((c) => c.w)), W = Math.max(...cortes.map((c) => c.w)), err = Math.max(...cortes.map((c) => Math.abs(c.e)));
  if (err > 0.14 || W - w > 0.8 || new Set(cortes.map((c) => c.ka + c.kb)).size > 2) return null;
  if (w / 2 < TINTA + 0.18 || pisa(m, U, V, G, LARGO + 0.3, TINTA + 0.1).length) return null;
  return { u: U, v: V, g: G, w, err, ka: cortes[5].ka, kb: cortes[5].kb };
}
// de todos los carriles antes del andén, el sitio limpio más cercano a DIST metros de la punta y al paso del bus: cuando
// se arrima va derecho, pegado al andén (m.v), y cada metro que el carril se aparta de ahí pesa como PESO metros de distancia
const DIST = 7.5, PESO = 20;
function busca(m, llano, lejos) {
  const L = m.s.l / 2, e = m.s.w / 2, cand = [];
  for (let d = 4; d < lejos; d += 0.5) {
    const u = -L - d, vistos = [];
    for (let v = e - 3; v < e + 14; v += 0.4) {
      if (vistos.some((q) => Math.abs(q.v + q.c - v) < q.w / 2 - 0.1)) continue;
      const c = carrilBus(m, u, v, 0, llano);
      if (!c || Math.abs(c.g) > 0.3) continue;
      const vc = v + c.c / Math.cos(c.g);
      if (vistos.some((q) => Math.abs(q.vc - vc) < 0.2)) continue;
      vistos.push({ v, c: c.c, w: c.w, vc });
      cand.push({ u, v: vc, g: c.g, f: Math.abs(d - DIST) + (d < DIST ? 1 : 0) + PESO * Math.max(0, Math.abs(vc - m.v) - 1.5) });
    }
  }
  cand.sort((a, b) => a.f - b.f);
  for (const c of cand) { const r = acomoda(m, c.u, c.v, c.g, llano); if (r && corrida(m, r.u, r.v, r.g) < 0.14) return { ...r, d: -r.u - L, f: c.f, llano }; }
  return null;
}
// (sin línea que lo separe solo cuando con sus dos bordes a la vista quedaría lejos del andén o del paso del bus)
function elige(m) {
  const a = busca(m, false, 40);
  if (a && a.f < 14) return a;
  const b = busca(m, true, 40);
  return !b || (a && a.f < b.f + 14) ? a : b;
}
export function sitio(s, l) {
  const m = marco(s, l);
  return { m, ...(elige(m) || { no: 'sin sitio limpio' }) };
}

// lo que mide una marca puesta en (x, z) con rumbo a: cuánto se aparta del centro del carril y qué pisa
export function mide(s, l, x, z, a) {
  const m = marco(s, l), [u, v] = m.UV(x, z), [p, q] = m.UV(x + Math.cos(a), z + Math.sin(a)), g = Math.atan2(q - v, p - u);
  return { e: corrida(m, u, v, g), u, v, g, d: -u - s.l / 2, pisa: pisa(m, u, v, g, LARGO, TINTA) };
}
function corrida(m, u, v, g) {
  let e = 0;
  for (let d = -LARGO; d <= LARGO + 0.01; d += LARGO / 2) {
    const uu = u + d * Math.cos(g), vv = v + d * Math.sin(g), c = [false, true].map((ll) => carrilBus(m, uu, vv, g, ll)).filter(Boolean).sort((A, B) => Math.abs(A.c) - Math.abs(B.c))[0];
    e = Math.max(e, c ? Math.abs(c.c) : 9);
  }
  return e;
}

// ---- en las laderas ----
// la calzada no es plana ahí: la hoja de la marca se dobla para quedar justo encima del asfalto que dibuja el juego
const pisos = new Map();
function piso(i, j) { // triángulos de asfalto de un cuadro, con el relieve
  const k = `${i}_${j}`;
  if (pisos.has(k)) return pisos.get(k);
  const d = chunk(i, j), out = [];
  pisos.set(k, out);
  if (!d) return out;
  const hfn = T.hillsNear(i * C, j * C, (i + 1) * C, (j + 1) * C) ? T.heightAt : null, b = new Builder(), col = { r: 0, g: 0, b: 0 };
  dibujarCalzadas(planoDeCalles((d.roads || []).filter((r) => !r.u && !r.e), vecinasDeRegion(region(i, j), i, j), hfn), new Builder(), b, { base: col, major: col, asphalt: col });
  for (let q = 0; q < b.idx.length; q += 3) out.push([0, 1, 2].flatMap((e) => b.pos.slice(b.idx[q + e] * 3, b.idx[q + e] * 3 + 3)));
  return out;
}
const cerca = (x, z) => { // asfalto alrededor de una marca (una calle puede venir del cuadro vecino)
  const o = [], i = Math.floor(x / C), j = Math.floor(z / C);
  for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) for (const t of piso(i + a, j + e)) if (Math.min(t[0], t[3], t[6]) < x + 5 && Math.max(t[0], t[3], t[6]) > x - 5 && Math.min(t[2], t[5], t[8]) < z + 5 && Math.max(t[2], t[5], t[8]) > z - 5) o.push(t);
  return o;
};
const alto = (L, x, z) => { // el asfalto más alto en ese punto
  let y = -Infinity;
  for (const t of L) {
    const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, v = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d, w = 1 - u - v;
    if (u > -1e-6 && v > -1e-6 && w > -1e-6) y = Math.max(y, u * t[1] + v * t[4] + w * t[7]);
  }
  return y;
};
const NX = 2, NY = 4, W = 2.6, H = 6.5; // la hoja de metrovia.js: PlaneGeometry(2.6, 6.5, 2, 4)
const punto = (x, z, a, lx, ly) => [x + Math.cos(a) * ly - Math.sin(a) * lx, z + Math.sin(a) * ly + Math.cos(a) * lx];
const alturaHoja = (q, s, t) => { // altura de la hoja sobre el suelo de su centro; s y t de 0 a 1, desde la esquina de la flecha
  if (!q) return 0.135;
  const i = Math.min(NX - 1, Math.floor(s * NX)), j = Math.min(NY - 1, Math.floor(t * NY)), u = s * NX - i, v = t * NY - j, k = (a, b) => q[(j + b) * (NX + 1) + i + a] / 1000;
  return u + v <= 1 ? k(0, 0) + u * (k(1, 0) - k(0, 0)) + v * (k(0, 1) - k(0, 0)) : k(1, 1) + (1 - u) * (k(0, 1) - k(1, 1)) + (1 - v) * (k(1, 0) - k(1, 1));
};
// cuánto queda la hoja por encima del asfalto: [lo menos, lo más] (negativo: el asfalto la tapa)
export function despegue(x, z, a, q) {
  const L = cerca(x, z), y0 = T.heightAt(x, z);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 26; j++) {
    const s = 0.1 + (0.8 * i) / 10, t = j / 26, y = alto(L, ...punto(x, z, a, (s - 0.5) * W, (0.5 - t) * H));
    if (y === -Infinity) continue;
    const g = y0 + alturaHoja(q, s, t) - y;
    lo = Math.min(lo, g); hi = Math.max(hi, g);
  }
  return [lo, hi];
}
// alturas de la hoja en milímetros sobre el suelo de su centro, o nada si la calle es plana
export function hoja(x, z, a) {
  const [lo, hi] = despegue(x, z, a, null);
  if (lo >= 0.01 && hi <= 0.04) return null;
  const L = cerca(x, z), y0 = T.heightAt(x, z), q = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    let y = -Infinity; // la esquina puede caer fuera de la calzada: se acerca al eje
    for (let f = 1; f > 0 && y === -Infinity; f -= 0.1) y = alto(L, ...punto(x, z, a, (i / NX - 0.5) * W * f, (0.5 - j / NY) * H));
    q.push(y === -Infinity ? 135 : Math.round((y - y0 + 0.02) * 1000));
  }
  const falta = 0.012 - despegue(x, z, a, q)[0];
  return falta > 0 ? q.map((h) => h + Math.ceil(falta * 1000)) : q;
}
