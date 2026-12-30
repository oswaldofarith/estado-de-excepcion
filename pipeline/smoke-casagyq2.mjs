// Prueba en Node de la casa de Guayas y Quil 2 (src/casagyq2.js): el punto que se pidió cae dentro del lote, el lote no
// pisa la calle, la vereda ni a los vecinos del mapa, la fachada mira a la Rumiñahui, las paredes chocan por los cuatro
// lados, los modelos miden lo que deben y pesan poco, y el teléfono baja solo el ligero.
// Uso: node pipeline/smoke-casagyq2.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url), f2 = (n) => +n.toFixed(2);

const THREE = await import('three');
const pedidos = [];
globalThis.fetch = async (u) => { pedidos.push(String(u)); const t = fs.readFileSync(pub(String(u).replace(/^\.\//, '')), 'utf8'); return { ok: true, json: async () => JSON.parse(t) }; };
THREE.TextureLoader.prototype.loadAsync = async (u) => { pedidos.push(String(u)); const t = new THREE.Texture(); t.image = { width: 2048, height: 2048 }; return t; };
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { casaGyq2, decodeCasa, CASA_GYQ2: C } = await import('../src/casagyq2.js');
const { ORIGIN } = await import('../src/geom.js').then((m) => (m.ORIGIN ? m : { ORIGIN: { lat: -2.1917, lon: -79.8835 } }));
const { heightAt } = await import('../src/terrain.js');

const area = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; };
const ccw = (p) => { if (area(p) >= 0) return p; const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
const dentro = (x, z, p) => { let r = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) r = !r; return r; };
const arma = (lowSpec) => {
  const solids = [], north = { lm: { pos: {}, info: [] }, world: { exclusions: [] }, lowSpec, sites: [], solid: (r) => solids.push(r), site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make }); }, mesh: (b) => new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial({ vertexColors: true })) };
  casaGyq2(north, { ccw });
  return { north, solids };
};

// ---------- el lugar ----------
const { north, solids } = arma(false), lote = solids[0];
const px = (-79.88142830066005 - ORIGIN.lon) * 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), pz = (ORIGIN.lat - -2.2782959396116005) * 110574;
check('el punto pedido cae dentro de la casa', dentro(px, pz, lote), `(${f2(px)}, ${f2(pz)})`);
const reg = JSON.parse(fs.readFileSync(pub('data/regions/0_11.json'), 'utf8')), chs = Object.values(reg.chunks || reg).filter((c) => c && c.roads);
// puntos del lote cada medio metro
const P = []; for (let s = -C.ANCHO / 2; s <= C.ANCHO / 2 + 1e-6; s += C.ANCHO / 16) for (let t = 0; t <= C.FONDO + 1e-6; t += C.FONDO / 40) P.push([C.X(C.S0 + s, C.T0 + t), C.Z(C.S0 + s, C.T0 + t)]);
let calle = 9e9, nombre = '', mejor = 9e9;
for (const c of chs) for (const r of c.roads) for (let i = 0; i + 3 < r.p.length; i += 2) {
  const [ax, az, bx, bz] = r.p.slice(i, i + 4), l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
  for (const [x, z] of P) { const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2)), d = Math.hypot(x - ax - k * (bx - ax), z - az - k * (bz - az)); calle = Math.min(calle, d - r.w / 2 - (r.t === 'service' ? 0 : 1.7)); if (d < mejor) { mejor = d; nombre = r.n || ''; } }
}
check('no pisa la calzada ni la vereda', calle > 0, `a ${f2(calle)} m de la vereda más cercana (${nombre})`);
let choca = 0;
for (const c of chs) for (const b of c.buildings || c.b || []) { const p = b.p || b; if (!Array.isArray(p) || typeof p[0] !== 'number') continue; choca += P.filter(([x, z]) => dentro(x, z, p)).length; for (let i = 0; i < p.length; i += 2) if (dentro(p[i], p[i + 1], lote)) choca++; }
check('no se encima con ninguna construcción del mapa', choca === 0, `${choca}`);
check('hay construcciones que comparar', chs.some((c) => (c.buildings || c.b || []).length > 10));
const ys = P.map(([x, z]) => heightAt(x, z));
check('el terreno del lote es plano', Math.max(...ys) - Math.min(...ys) < 0.05, `${f2(Math.min(...ys))} a ${f2(Math.max(...ys))}`);

// ---------- las paredes ----------
check('una pared cerrada alrededor del lote', solids.length === 1 && lote.length === 8 && Math.abs(Math.abs(area(lote)) - C.ANCHO * C.FONDO) < 0.5, `${f2(Math.abs(area(lote)))} m²`);
const ex = north.world.exclusions, libre = (x, z) => ex.some((e) => Math.hypot(x - e.x, z - e.z) < e.r && (!e.p || dentro(x, z, e.p)));
check('el lote queda libre de árboles y postes', P.every(([x, z]) => libre(x, z)));
check('el vecino de la derecha y el de atrás no se tocan', !libre(C.X(48, 25), C.Z(48, 25)) && !libre(C.X(35, 33), C.Z(35, 33)) && !libre(C.X(22, 25), C.Z(22, 25)));
const en = north.lm.pos.casagyq2, d0 = Math.hypot(en[0] + 25 - C.X(C.S0, 0), en[1] + 25 - C.Z(C.S0, 0));
check('?en=casagyq2 empieza enfrente, fuera de las paredes', d0 < 12 && !dentro(en[0] + 25, en[1] + 25, lote), f2(d0) + ' m');

// ---------- los modelos ----------
for (const [f, tr, kj, kw] of [['casa_gyq2', 22000, 560, 760], ['casa_gyq2-l', 11000, 280, 260]]) {
  const g = decodeCasa(JSON.parse(fs.readFileSync(pub(`casas3d/${f}.json`), 'utf8'))); g.computeBoundingBox();
  const { min: a, max: b } = g.boundingBox, n = g.index.count / 3, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  check(`${f}: mide 8 × 19,6 × 12,5 m`, b.x - a.x > 7.9 && b.x - a.x < 8.4 && Math.abs(b.z - a.z - C.FONDO) < 0.1 && Math.abs(b.y - C.ALTO) < 0.1 && Math.abs(a.y) < 0.05 && b.z < 0.05, `${f2(b.x - a.x)} × ${f2(b.z - a.z)} × ${f2(b.y)}`);
  check(`${f}: liviano`, n < tr && n > 5000, `${n} triángulos`);
  check(`${f}: sin números raros`, [pos, nor, uv].every((q) => q.array.every(Number.isFinite)) && uv.array.every((v) => v >= 0 && v <= 1));
  check(`${f}: ninguna parte se oscurece`, g.attributes.color.array.every((v) => v >= 180));
  // abajo, las paredes no se salen del lote (los aleros de arriba sí, 10 cm)
  let fuera = 0, frente = 0, atras = 0;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 3) { fuera = Math.max(fuera, Math.abs(pos.getX(i)) - C.ANCHO / 2); if (pos.getZ(i) > -0.6) frente++; if (pos.getZ(i) < -19) atras++; }
  check(`${f}: abajo cabe en su lote`, fuera < 0.06, `${f2(fuera)} m`);
  check(`${f}: el frente trabajado mira a la calle`, frente > atras * 3, `${frente} puntos adelante, ${atras} atrás`);
  const sj = fs.statSync(pub(`casas3d/${f}.json`)).size / 1024, sw = fs.statSync(pub(`casas3d/${f}.webp`)).size / 1024;
  check(`${f}: archivos livianos`, sj < kj && sw < kw && sw > 40, `${Math.round(sj)} + ${Math.round(sw)} KB`);
}

// ---------- armada en el juego ----------
for (const low of [true, false]) {
  const { north: n2 } = arma(low); pedidos.length = 0;
  const g = n2.sites[0].make(n2.sites[0]); await new Promise((r) => setTimeout(r, 300));
  g.updateMatrixWorld(true);
  const lod = g.children.find((o) => o.isLOD), q = pedidos.filter((u) => u.includes('casas3d'));
  check(low ? 'el teléfono baja y usa solo el ligero' : 'la computadora usa el de cerca y, de lejos, el ligero', low ? lod.levels.length === 1 && q.every((u) => u.includes('-l.')) : lod.levels.length === 2 && lod.levels[0].distance === 0 && lod.levels[1].distance > 30 && lod.levels[0].object.geometry.index.count > lod.levels[1].object.geometry.index.count, q.map((u) => u.split('/').pop()).join(' '));
  // la fachada: el punto de adelante del modelo queda del lado de la calle, y la derecha del modelo hacia +s
  const o = lod.levels[0].object, v = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(o.matrixWorld), sT = (p) => { const dx = p.x - C.A[0], dz = p.z - C.A[1]; return [dx * C.U[0] + dz * C.U[1], dx * C.N[0] + dz * C.N[1]]; };
  const [s0, t0] = sT(v(0, 0, 0)), [, t1] = sT(v(0, 0, -C.FONDO)), [s2] = sT(v(4, 0, 0));
  check('  la fachada da a la Rumiñahui y el fondo al otro lado', Math.abs(t0 - C.T0) < 0.02 && Math.abs(t1 - C.T0 - C.FONDO) < 0.05 && Math.abs(s0 - C.S0) < 0.02 && Math.abs(s2 - C.S0 - 4) < 0.02, [s0, t0, t1, s2].map(f2).join(' '));
  const y = v(0, 0, 0).y; check('  se asienta en el piso', y > -0.02 && y < 0.17, f2(y) + ' m');
}
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
