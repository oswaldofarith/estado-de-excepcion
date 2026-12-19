// Prueba rápida de miraflores.js (corre en GitHub Actions, con three instalado): arma el Albán Borja, el complejo de
// Fedeguayas en Miraflores (béisbol, Ramón Unamuno, Fedenador, patinódromo), los colegios 28 de Mayo y Dolores Sucre
// y el Club Nacional; revisa que no salgan NaN, que cada uno tenga su ?en=, su lugar en el mapa, que esté sobre su
// contorno de OpenStreetMap y que el punto de partida no quede dentro de un edificio.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild() {}, addEventListener() {} });
globalThis.document = { createElement: el, getElementById: () => null, body: el() };

// el relieve (los colegios y el club están en la falda del cerro): terrain.js lo lee con fetch
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');
const T = await import('../src/terrain.js');
if (!(await T.loadTerrain('public/data/'))) console.log('sin relieve: se prueba en plano');
const THREE = await import('three');
const { Miraflores } = await import('../src/miraflores.js');
const manifest = JSON.parse(fs.readFileSync('public/data/manifest.json', 'utf8'));
const places = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8'));

let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
if (!places.north5) { fail('places.json no tiene north5'); process.exit(1); }
const solids = [], segs = [];
const world = { manifest, exclusions: [], treeClear: [], waterSegs: new Map(), addSeg: (m, ...a) => segs.push(a), buildMat: new THREE.MeshLambertMaterial(), mat: {} };
const north = {
  lm: { pos: {}, info: [] }, world, places, sites: [],
  site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make }); },
  solid(ring) { if (ring.some((v) => !Number.isFinite(v))) fail('sólido con NaN'); solids.push(ring); },
  mesh(b, m) { return new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })); },
};
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } if (a >= 0) return p; const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
const h = {
  sign: (text, w, ht) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; return m; },
  put: (o, x, y, z, nx, nz) => { for (const v of [x, y, z, nx, nz]) if (!Number.isFinite(v)) fail('letrero con NaN'); o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; },
  ccw,
};
new Miraflores(north, h);
const N = places.north5;
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
// cada lugar: su contorno de OSM y el tope de vértices (para el celular)
const EXPECT = {
  albanborja: [N.alban, 30000], beisbol: [N.beisbol, 12000], unamuno: [N.unamuno, 8000], fedenador: [N.fedenador && N.fedenador.edificio, 12000],
  patinodromo: [N.patin, 10000], colegio28: [N.c28 && N.c28.ring, 20000], doloressucre: [N.dolores && N.dolores.ring, 20000], clubnacional: [N.club && N.club.ring, 30000],
};
const ALIAS = ['alban', 'fedeguayas', 'complejomiraflores', 'ramonunamuno', 'patinaje', '28demayo', 'dolores', 'club'];
console.log('lugares', north.sites.length, 'sólidos', solids.length, 'muros', segs.length, 'ocultos', world.exclusions.length);
for (const [k, [ring, maxV]] of Object.entries(EXPECT)) {
  const s = north.sites.find((q) => q.key === k);
  if (!s) { fail('no se arma:', k); continue; }
  if (!ring) { fail('sin contorno de OSM:', k); continue; }
  if (!inside(s.x, s.z, ring) && k !== 'fedenador') fail(k, 'el centro queda fuera de su contorno de OSM');
  if (!north.lm.info.some((i) => i.key === k)) fail('falta en el mapa:', k);
  const p = north.lm.pos[k];
  if (!p || !p.every(Number.isFinite)) { fail('falta ?en=' + k); continue; }
  const sx = p[0] + 25, sz = p[1] + 25;
  if (Math.hypot(sx - s.x, sz - s.z) > 260) fail(k, 'el punto de partida queda lejos');
  if (solids.some((r) => inside(sx, sz, r))) fail(k, 'el punto de partida cae dentro de un edificio');
  const g = s.make(s);
  let verts = 0, nan = 0;
  g.traverse((m) => { if (!m.geometry) return; const a = m.geometry.attributes.position; verts += a.count; for (const v of a.array) if (!Number.isFinite(v)) nan++; });
  if (nan) fail(k, 'tiene', nan, 'coordenadas NaN');
  if (verts > maxV) fail(k, 'demasiados vértices para el celular:', verts);
  console.log(`${k.padEnd(14)} vértices ${verts}`);
}
for (const a of ALIAS) if (!north.lm.pos[a]) fail('falta el atajo ?en=' + a);
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('miraflores ok');
