// Prueba rápida de cnel.js (corre en GitHub Actions, con three instalado): arma el edificio de CNEL EP en La Garzota
// y revisa que no salgan NaN, que llene su manzana de OpenStreetMap, que tenga el alto de las fotos (unos 12,6 m),
// que el patio quede adentro, que tenga su ?en=, su letrero y su lugar en el mapa, que ningún carro, poste,
// palmera ni el punto de partida queden sobre las calles del juego (public/data/regions) y que el De Bronce ya no
// esté en esa manzana.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild() {}, addEventListener() {} });
globalThis.document = { createElement: el, getElementById: () => null, body: el() };

const THREE = await import('three');
const { CnelGarzota, CN } = await import('../src/cnel.js');
const { addRoads } = await import('../src/graph.js');
const manifest = JSON.parse(fs.readFileSync('public/data/manifest.json', 'utf8'));
const places = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8'));
const ring = places.north3 && places.north3.electrica;

let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
if (!ring) { console.log('AVISO: los datos no traen el edificio de la Empresa Eléctrica; no se revisa'); process.exit(0); }

// calles del juego alrededor
const C = manifest.chunk || 200, RG = manifest.region || 4;
const [cx0, cz0] = [ring.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b) / 4, ring.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b) / 4];
const roads = [];
for (let i = Math.floor((cx0 - 150) / C); i <= Math.floor((cx0 + 150) / C); i++) for (let j = Math.floor((cz0 - 150) / C); j <= Math.floor((cz0 + 150) / C); j++) {
  const k = `${Math.floor(i / RG)}_${Math.floor(j / RG)}`, f = `public/data/regions/${k}.json`;
  if (!fs.existsSync(f)) continue;
  const ch = JSON.parse(fs.readFileSync(f, 'utf8'))[`${i}_${j}`];
  if (ch && ch.roads) { addRoads(`${i}_${j}`, ch.roads); for (const r of ch.roads) if (!r.u && !r.e && !['footway', 'path', 'steps', 'pedestrian', 'cycleway'].includes(r.t)) roads.push(r); }
}
const segd = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9; const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L)); return Math.hypot(ax + dx * t - px, az + dz * t - pz); };
const roadClear = (x, z) => { let m = Infinity; for (const r of roads) for (let i = 0; i + 3 < r.p.length; i += 2) m = Math.min(m, segd(x, z, r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]) - r.w / 2); return m; };
console.log('calles cerca:', roads.length);

const solids = [];
const world = { manifest, exclusions: [], treeClear: [] };
const lm = { pos: {}, info: [] };
const north = {
  lm, world, places, sites: [], lowSpec: false,
  site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make, anim: null }); },
  solid(r) { solids.push(r); },
  mesh(b, m) { return new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })); },
};
const signs = [];
const h = {
  sign: (text, w, ht, o = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; m.userData.sub = o.sub; signs.push(m); return m; },
  put: (o, x, y, z, nx, nz) => { o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; },
  ccw: (p) => p,
};
const cn = new CnelGarzota(north, h, ring);
const s = north.sites.find((q) => q.key === 'cnelgarzota');
if (!s) fail('no se arma el sitio cnelgarzota');
const g = s.make(s);
if (typeof s.anim !== 'function') fail('sin animación de noche');
else s.anim(0.016, 0);

// NaN, alto y tamaño
let n = 0, ymax = -Infinity, nan = 0;
const box = new THREE.Box3();
g.updateMatrixWorld(true);
g.traverse((o) => {
  if (!o.isMesh) return;
  const p = o.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (!isFinite(x + y + z)) nan++; }
  o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); box.union(bb);
  n += p.count;
});
if (nan) fail(nan, 'vértices NaN');
console.log('vértices', n, 'caja', box.min.toArray().map((v) => v.toFixed(1)).join(','), '→', box.max.toArray().map((v) => v.toFixed(1)).join(','));
if (n < 5000 || n > 400000) fail('cantidad de vértices rara', n);

// el edificio en sí (sin las palmeras, que pasan del techo): el muro cortina y el techo
const glass = []; g.traverse((o) => { if (o.isMesh && o.material && o.material.map) glass.push(o); });
if (glass.length !== 1) fail('se esperaba una malla de muro cortina con textura, hay', glass.length);
else {
  const bb = glass[0].geometry.boundingBox;
  const top = bb.max.y - g.position.y;
  if (Math.abs(top - CN.glass) > 0.5) fail('el vidrio llega a', top.toFixed(2), 'y no a', CN.glass);
}
// el alto total del cuerpo: la banda de arriba (12,6 m) sin contar palmeras ni astas
if (CN.top < 12 || CN.top > 13.5) fail('alto del edificio fuera de lo que dan las fotos:', CN.top);

// llena la manzana: el sólido grande cubre el contorno de OSM
const big = solids[0];
const inside = (px, pz, r) => { let c = false; for (let i = 0, j = r.length / 2 - 1; i < r.length / 2; j = i++) { const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1]; if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) c = !c; } return c; };
const ctr = [cn.f.cx, cn.f.cz];
for (let i = 0; i < 4; i++) { const x = ring[i * 2] * 0.98 + ctr[0] * 0.02, z = ring[i * 2 + 1] * 0.98 + ctr[1] * 0.02; if (!inside(x, z, big)) fail('la esquina', i, 'de OSM queda fuera del sólido'); }
const side = Math.hypot(ring[2] - ring[0], ring[3] - ring[1]);
if (side < 45 || side > 60) fail('lado del contorno raro', side.toFixed(1));
// la fachada mira a la René Idrovo (al sur-sureste en el juego: z crece hacia el sur)
if (!(cn.f.nz > 0.7)) fail('la fachada no mira a la René Idrovo', cn.f.nx.toFixed(2), cn.f.nz.toFixed(2));

// mapa, ?en= y letreros
if (!lm.info.some((i) => i.key === 'cnel')) fail('falta en el mapa');
if (lm.info.some((i) => i.key === 'bronce')) fail('el De Bronce sigue en esta manzana');
for (const k of ['cnel', 'cnelgarzota', 'agenciagarzota', 'empresaelectrica']) if (!lm.pos[k]) fail('falta ?en=' + k);
const [sx, sz] = [lm.pos.cnel[0] + 25, lm.pos.cnel[1] + 25];
const sc = roadClear(sx, sz);
console.log('?en=cnel cae a', sc.toFixed(1), 'm del borde de la calle más cercana (negativo = sobre la calzada)');
if (sc > 6) fail('?en=cnel queda lejos de la calle');
const texts = signs.map((m) => m.userData.text);
if (!texts.includes('CNEL EP')) fail('falta el letrero CNEL EP');
if (!texts.includes('AGENCIA GARZOTA')) fail('falta el letrero de la agencia');
if (texts.filter((t) => t === 'CNEL').length < 4) fail('faltan los letreros amarillos de la vereda');
// los letreros altos son solo texto, sin fondo (sin logo)
// exclusión de la manzana para los edificios de relleno
const ex = world.exclusions.find((e) => e.p);
if (!ex) fail('sin exclusión de manzana');
else for (const [x, z] of [[-1047, -5050], [-1055, -5047], [-1076, -5035], [-1099, -5095], [-1082, -5103]]) if (!inside(x, z, ex.p)) fail('el relleno', x, z, 'no queda excluido');

// nada sobre la calzada: carros, postes, palmeras y la carpa (piezas fuera del cuadrado)
let onRoad = 0;
g.traverse((o) => {
  if (!o.isMesh || o.material.map) return;
  const p = o.geometry.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i) + o.position.x, y = p.getY(i), z = p.getZ(i) + o.position.z;
    if (y < 0.3 - 1e-3 || y > 3) continue; // lo que está en el piso (asfalto del parqueo, veredas) puede tocar la orilla
    if (roadClear(x, z) < -0.2) onRoad++;
  }
});
if (onRoad) fail(onRoad, 'vértices de piezas sobre la calzada');

// parqueo: a los costados (atrás y al este), camionetas blancas; ningún carro con una esquina sobre la calzada
const { slotsAround, Parked } = await import('../src/parked.js');
const { CAR_TYPES } = await import('../src/actors.js');
const pk = Object.create(Parked.prototype);
pk.types = ['m_chevrolet_spark'];
const slots = slotsAround(cn.f.cx, cn.f.cz, 70);
const white = slots.filter((s) => s.type === 'blanca' || s.type === 'cnel'), propias = white.filter((s) => s.type === 'cnel');
console.log('puestos', slots.length, '· camionetas blancas', white.length, '· de las unidades operativas', propias.length);
if (propias.length < 3 || propias.length > white.length / 2) fail('no sale bien repartida la de las unidades operativas', propias.length);
if (white.length < 10) fail('pocas camionetas blancas en los parqueos de los costados', white.length);
for (const s of white) {
  const t = CAR_TYPES[pk.typeOf(s)];
  if (!t || t.paint !== '#f4f4f1' || t.model.sil !== 'p') { fail('el puesto', s.x.toFixed(1), s.z.toFixed(1), 'no es una camioneta blanca:', pk.typeOf(s)); break; }
}
let carsOnRoad = 0;
for (const s of slots) {
  const c = Math.cos(s.a), sn = Math.sin(s.a);
  for (const [l, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = s.x + c * s.hl * l - sn * s.hw * w, z = s.z + sn * s.hl * l + c * s.hw * w;
    if (roadClear(x, z) < -0.2) { carsOnRoad++; break; }
  }
}
if (carsOnRoad) fail(carsOnRoad, 'carros parqueados con una esquina sobre la calzada');

console.log(bad ? `${bad} fallas` : 'CNEL Garzota OK');
process.exit(bad ? 1 : 0);
