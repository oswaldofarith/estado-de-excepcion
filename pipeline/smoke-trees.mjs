// Prueba de los árboles (corre en GitHub Actions, con three instalado):
// - arma los modelos de las 13 especies (con detalle y simples) y revisa que no haya NaN ni modelos vacíos;
// - planta todos los cuadros del mapa con las reglas de trees.js y cuenta qué especie quedó en cada
//   calle del listado, para ver que cada avenida tenga la suya.
// Uso: node pipeline/smoke-trees.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';

const THREE = await import('three');
const { Forest, MODELS, STREETS } = await import('../src/trees.js');
const { Sectors } = await import('../src/sectors.js');

let bad = 0;
const scene = new THREE.Scene();
const forest = new Forest(scene, { lowSpec: false });
forest.sectors = new Sectors(JSON.parse(fs.readFileSync('public/data/sectors.json')));

// 1. modelos
const st = forest.stats();
for (const [i, g] of forest.geo.entries()) {
  for (const which of ['hi', 'lo']) {
    const geo = g[which], p = geo.attributes.position.array, s = geo.attributes.aSway.array;
    let nan = 0, top = 0;
    for (let k = 0; k < p.length; k++) if (!Number.isFinite(p[k])) nan++;
    for (let k = 1; k < p.length; k += 3) top = Math.max(top, p[k]);
    if (nan || !p.length || s.length * 3 !== p.length) { console.error('modelo roto', MODELS[i].key, which, nan); bad++; }
    if (which === 'hi') console.log(`${MODELS[i].key.padEnd(11)} alto ${top.toFixed(1)} m · triángulos ${st.tris[i].hi} / ${st.tris[i].lo}`);
  }
}

// 2. plantar toda la ciudad
const world = { treeClear: [], isExcluded: () => false, inWater: () => false };
const dir = 'public/data/regions/';
const byStreet = new Map(), bySpecies = {};
let total = 0, chunks = 0;
const t0 = performance.now();
for (const f of fs.readdirSync(dir)) {
  let raw = fs.readFileSync(dir + f);
  if (raw[0] === 0x1f) raw = zlib.gunzipSync(raw);
  const R = JSON.parse(raw);
  for (const [key, d] of Object.entries(R.chunks || R)) {
    if (!d || !d.roads) continue;
    const [i, j] = key.split('_').map(Number), C = 200;
    const b = { x0: i * C, z0: j * C, x1: (i + 1) * C, z1: (j + 1) * C };
    // puntos de los parterres, como en world.js (addMedian), aproximados
    const medPalms = [], medTrees = [];
    for (const m of d.medians || []) {
      const p = m.p;
      for (let k = 0; k + 5 < p.length; k += 3) {
        const L = Math.hypot(p[k + 3] - p[k], p[k + 4] - p[k + 1]);
        for (let t = 0; t < L; t += 11.3) {
          const x = p[k] + ((p[k + 3] - p[k]) * t) / L, z = p[k + 1] + ((p[k + 4] - p[k + 1]) * t) / L;
          if (x < b.x0 || x >= b.x1 || z < b.z0 || z >= b.z1) continue;
          if (p[k + 2] >= 2.2) medPalms.push(x, z);
          if (p[k + 2] >= 7) medTrees.push(x + 2, z);
        }
      }
    }
    forest.plant(world, { key }, d, b, medPalms, medTrees);
    chunks++;
    const e = forest.chunks.get(key);
    if (!e) continue;
    // a qué calle del listado pertenece cada árbol (la más cercana a menos de 12 m)
    const segs = [];
    for (const r of d.roads) {
      const rule = r.n && STREETS.find((s) => s.re.test(r.n));
      if (rule) for (let k = 0; k + 3 < r.p.length; k += 2) segs.push([r.p[k], r.p[k + 1], r.p[k + 2], r.p[k + 3], r.w, rule.re.source]);
    }
    for (let n = 0; n < e.n; n++) {
      const x = e.xz[n * 2], z = e.xz[n * 2 + 1], sp = MODELS[e.sp[n]].key;
      for (let k = 0; k < 16; k++) if (!Number.isFinite(e.m[n * 16 + k])) { bad++; break; }
      bySpecies[sp] = (bySpecies[sp] || 0) + 1;
      total++;
      let best = null, bd = 12;
      for (const [ax, az, bx, bz, w, name] of segs) {
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const dd = Math.hypot(x - ax - dx * t, z - az - dz * t) - w / 2;
        if (dd < bd) { bd = dd; best = name; }
      }
      if (best) {
        let m = byStreet.get(best);
        if (!m) byStreet.set(best, (m = {}));
        m[sp] = (m[sp] || 0) + 1;
      }
    }
    forest.removeChunk(key);
  }
}
console.log(`\n${chunks} cuadros, ${total} árboles en ${((performance.now() - t0) / 1000).toFixed(1)} s`);
console.log('por especie:', JSON.stringify(bySpecies));
console.log('\npor calle del listado:');
for (const s of STREETS) {
  const m = byStreet.get(s.re.source) || {};
  const n = Object.values(m).reduce((a, b) => a + b, 0);
  const top = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${Math.round((v / (n || 1)) * 100)}%`).join(', ');
  console.log(`  ${s.re.source.padEnd(48)} ${String(n).padStart(5)}  ${top}`);
  if (!n) console.log('    (sin árboles: la calle no está en el mapa o no tiene dónde plantar)');
}
for (const m of MODELS) if (!bySpecies[m.key]) { console.error('ninguna instancia de', m.key); bad++; }

// 3. reparto cercano / lejano
forest.showroom(0, 0);
forest.rebuild(0, 0);
const s2 = forest.stats();
if (s2.near + s2.far !== MODELS.length) { console.error('el reparto no cuadra', s2.near, s2.far); bad++; }

if (bad) { console.error(bad, 'problemas'); process.exit(1); }
console.log('\nárboles OK');
