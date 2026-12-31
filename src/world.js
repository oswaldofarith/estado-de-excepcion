// Mundo: carga por chunks, mallas fusionadas, colisiones y agua.
import * as THREE from 'three';
import { Builder, addRibbon, addFlatPolygon, addFlatPolygonIn, addPrism, PRIM, M, SOLID_UV, orientedBox } from './geom.js';
export { offsetLine };
import { heightAt, hillsNear, loadTerrain, eachTile, cellMax, coarseDrops, terrainMeta } from './terrain.js';
import { addStairs } from './escalones.js';
import { addRoads, removeRoads, nearestEdge, distToEdge, edgesNear } from './graph.js';
import { glowMat, poolMat, NIGHT } from './fx.js';
import { addChurch, addInstitution, addCampus } from './civic.js';
import { anotaEscuela, puestosDeExpreso, enPuesto } from './expreso.js';
import { patchWalls, makeRoofMaterial, lookFor, zoneOf, tierOf, addFacadeBuilding } from './facades.js';
import { tallAllowed, lowRiseHeight } from './skyline.js';
import { Forest } from './trees.js';
import { Bosque, FLOOR as BOSQUE_FLOOR, FAR_GREEN as BOSQUE_FAR } from './bosque.js';
import { Franjas } from './franjas.js';
import { enEstacion, huella } from './metrovia.js';
import { HOLGURA } from './anden.js';
import { planoDeCalles, dibujarCalzadas, vecinasDeRegion, calzadaY, callesEncima, hundirSuelo } from './veredas.js';
import { addStreetDetail, addStreetLamps, markMaterial, semMesh } from './streets.js';
import { pavedTest, addPaving, addPavingRemates, pavingMaterial } from './adoquin.js';
import { makeWaterMaterial, makePoolMaterial, makeMangroveGeos, mangroveAlong, MANGROVE_STRIDE, ShoreBuilder, WaterFX } from './water.js';
import { asfaltoOn, tonoCalle, bajaCalle, mallaAsfalto, pinturaGastada } from './asfaltomat.js';
import { patchSurface, setSurfaceOrigin } from './superficies.js';
import { Baldios, sueloBaldio, monte } from './baldios.js';
import { esTierra, mallaTierra } from './tierramat.js';

const DATA = './data/';
const COL = {
  ground: '#cdc6b4', groundHill: '#bdb49c', groundHigh: '#a7a27c', asphalt: '#4b4e54', major: '#45484e', sidewalk: '#bdb6a8',
  foot: '#d8cdb6', cycle: '#b8664f', steps: '#cdbb9c',
  park: '#86b56d', wood: '#4f8b4c', pitch: '#6eab52', parking: '#9b9b98', plaza: '#e0d7c4', pier: '#a2825e',
  campus: '#c4c79c',
  water: '#4f86b0', apron: '#a3a49f', airfield: '#9cc47a', runway: '#3d4045', taxiway: '#55585c',
};
const CALZADA = { base: new THREE.Color(COL.sidewalk), major: new THREE.Color(COL.major), asphalt: new THREE.Color(COL.asphalt) };
if (asfaltoOn) { CALZADA.tono = tonoCalle; CALZADA.baja = bajaCalle; } // cada calle con el gris de su edad (asfalto.js)
const GROUND = new THREE.Color(COL.ground), GROUND_HILL = new THREE.Color(COL.groundHill), GROUND_HIGH = new THREE.Color(COL.groundHigh);
const AREA_Y = { campus: 0.025, airfield: 0.02, wood: 0.03, park: 0.035, pitch: 0.04, parking: 0.045, apron: 0.048, plaza: 0.05, pier: 0.35 };
// ríos grandes con malecón (baranda, faroles, barcos y olas); el Estero Salado lleva manglar en la orilla.
// En los tramos del Guayas y el Daule sin calles ni casas (shore.json) va manglar en vez de malecón.
const RIVER_RE = /^R[ií]o (Guayas|Daule)\b/i;
// ríos de llanura, turbios y con lechuguines que bajan con la corriente (el Babahoyo no tiene malecón aquí: va como estero)
const MUDDY_RE = /^R[ií]o (Guayas|Daule|Babahoyo)\b/i;
const LAKE_RE = /Lago|Laguna|Piscina/i; // lagos con nombre: agua quieta, sin manglar
const POOL_RE = /piscina|pool|nataci[oó]n|fuente/i; // piscinas y fuentes: agua clara sobre baldosa (water.js makePoolMaterial)
const POOL_RIM = new THREE.Color('#d8d2c2');
// color del agua: los ríos turbios (café con leche), los esteros verde oliva turbio; en lagunas y piscinas es tinte sobre el azul
const TINT = { river: new THREE.Color('#957d55'), estero: new THREE.Color('#6b7149'), pond: new THREE.Color('#e6eeee') };
// el bosque de manglar de un chunk: 16×16 celdas de 12,5 m (máscara en base64); en cada celda marcada un mangle
// con un desvío al azar: alto (1), con raíces en arco (0) o mata baja (2). Según la calidad (tier 0 baja, 1 media,
// 2 alta): en alta todos los tipos y una mata extra en la mitad de las celdas; en media sin los de raíces; en baja,
// además, solo la mitad de las celdas. Debajo, el suelo de lodo verde oscuro (mangroveGround) cierra el bosque.
const MG_CELL = 12.5, MG_N = 16;
function mgBits(b64) {
  const bin = atob(b64), on = new Uint8Array(MG_N * MG_N);
  for (let bit = 0; bit < MG_N * MG_N; bit++) on[bit] = (bin.charCodeAt(bit >> 3) >> (bit & 7)) & 1;
  return on;
}
function mangroveForest(b64, x0, z0, tier) {
  const on = mgBits(b64), out = [];
  for (let bit = 0; bit < MG_N * MG_N; bit++) {
    if (!on[bit]) continue;
    const r = Math.floor(bit / MG_N), c = bit % MG_N;
    const cx = x0 + (c + 0.5) * MG_CELL, cz = z0 + (r + 0.5) * MG_CELL;
    const h = hash2(cx, cz), h2 = hash2(cz, cx);
    if (tier < 1 && h2 > 0.55) continue;
    const t = tier >= 2 ? (h < 0.45 ? 1 : h < 0.7 ? 0 : 2) : h < (tier >= 1 ? 0.5 : 0.35) ? 1 : 2;
    out.push(cx + (h2 - 0.5) * 6, cz + (hash2(cx + 3.1, cz) - 0.5) * 6, t, h);
    if (tier >= 2 && h2 < 0.5) out.push(cx + (h - 0.5) * 9, cz + (h2 - 0.25) * 12, 2, h2);
  }
  return out;
}
// el suelo del manglar: una franja por cada tramo de celdas seguidas en una fila, a ras del terreno
const MG_MUD = [new THREE.Color('#46542f'), new THREE.Color('#4f5c34'), new THREE.Color('#3f4d2b')];
function mangroveGround(b, b64, x0, z0, skip, hfn) {
  const on = mgBits(b64);
  for (let r = 0; r < MG_N; r++) {
    for (let c = 0; c < MG_N; ) {
      if (!on[r * MG_N + c] || skip(x0 + (c + 0.5) * MG_CELL, z0 + (r + 0.5) * MG_CELL)) { c++; continue; }
      let e = c + 1;
      while (e < MG_N && on[r * MG_N + e] && !skip(x0 + (e + 0.5) * MG_CELL, z0 + (r + 0.5) * MG_CELL)) e++;
      const xa = x0 + c * MG_CELL, xb = x0 + e * MG_CELL, za = z0 + r * MG_CELL, zb = z0 + (r + 1) * MG_CELL;
      const base = b.count, n = Math.max(1, Math.round((xb - xa) / MG_CELL));
      // a lo largo de la franja, un vértice por celda arriba y abajo, para seguir el terreno
      for (let k = 0; k <= n; k++) {
        const x = xa + ((xb - xa) * k) / n;
        b.vert(x, hfn(x, za) + 0.05, za, 0, 1, 0, MG_MUD[Math.floor(hash2(x, za) * 3)]);
        b.vert(x, hfn(x, zb) + 0.05, zb, 0, 1, 0, MG_MUD[Math.floor(hash2(x, zb) * 3)]);
      }
      for (let k = 0; k < n; k++) { const i = base + k * 2; b.tri(i, i + 1, i + 3); b.tri(i, i + 3, i + 2); }
      c = e;
    }
  }
}
const MANGLE_TINT = [new THREE.Color('#ffffff'), new THREE.Color('#e4ecd8'), new THREE.Color('#f4f8e6'), new THREE.Color('#d6e0cc'), new THREE.Color('#fff8e8')];
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const FOOT = new Set(['pedestrian', 'footway', 'path', 'track', 'corridor']);
// Las Peñas: casas coloniales con techo de teja y balcones de madera
const PENAS = { x: 860, z: -1010, r: 230 };
const TEJA = ['#b5523b', '#a94a35', '#c0643f', '#9a4b37', '#b8603f'];
const BALCON = ['#6b4a2f', '#f4f1e8', '#4b6b3a', '#2f4f6f', '#7a3b2e'];
const hash2 = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
// techo a cuatro aguas: pirámide de base cuadrada de lado 1
const HIP = (() => { const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4); g.rotateY(Math.PI / 4); return g; })();

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export class World {
  constructor(scene, opts) {
    this.scene = scene;
    this.radius = opts.radius || 380;
    this.chunks = new Map();
    this.queue = [];
    this.loading = 0;
    this.exclusions = []; // {x,z,r} o {p: anillo}: donde van modelos hechos a mano
    this.treeClear = []; // {x,z,r}: sin árboles de OSM (plazas y redondeles modelados)
    this.nameHooks = []; // {re, fn(building, group)} → puede devolver {noSolid} o {keep}
    this.areaHooks = []; // {re, fn(area, group)}
    this.enPuesto = enPuesto; // donde espera un expreso escolar no se siembra (trees.js)
    this.noCampus = []; // [re]: campus de OSM cuyo cerco y portada ya los modela un módulo hecho a mano
    this.chunkHooks = []; // fn(datos, group, {x0,z0,x1,z1}): decorado que depende de las calles del chunk
    this.extraTiles = []; // fn(i, j) → true: cuadro sin calles que se arma igual, solo con el suelo (arrozal.js)
    this.waterSegs = new Map();
    this.carSegs = new Map(); // solo para vehículos: lo que cierra la boca de los andenes de la Metrovía (anden.js)
    this.footSegs = new Map(); // solo a pie: sus barandas, casetas, torniquetes y bancas
    this.waterPolys = [];
    this.frameBudget = 1;
    this.onChunkData = null;
    this.regions = new Map(); // región (4x4 chunks) -> promesa con sus datos; se olvida cuando no se usa
    this.mangrove = new Map(); // chunk -> [x, z, tipo, enElAgua, azar, ...] del manglar (water.js)

    // fachadas: 4x4 ventanas por tile para que de noche no se enciendan todas igual
    const drawWin = (g, ox, oy) => {
      g.fillStyle = '#4d5d70'; g.fillRect(ox + 14, oy + 12, 36, 32);
      g.fillStyle = '#6f8196'; g.fillRect(ox + 14, oy + 12, 36, 10);
      g.fillStyle = '#e6e6e6'; g.fillRect(ox + 12, oy + 44, 40, 4);
    };
    const windowTex = canvasTex(256, 256, (g) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) drawWin(g, i * 64, j * 64);
    });
    const LITC = ['#ffd890', '#ffe7b0', '#ffc878', '#f7f0d8', '#ffdca0'];
    const windowLit = canvasTex(256, 256, (g) => {
      g.fillStyle = '#000000'; g.fillRect(0, 0, 256, 256);
      let k = 7;
      const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        if (rnd() > 0.48) continue;
        g.fillStyle = LITC[Math.floor(rnd() * LITC.length)];
        g.globalAlpha = 0.55 + rnd() * 0.45;
        g.fillRect(i * 64 + 15, j * 64 + 13, 34, 30);
      }
      g.globalAlpha = 1;
    });
    const roadTex = canvasTex(32, 64, (g) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 32, 64);
      g.fillStyle = '#f2f2f2'; g.fillRect(15, 0, 2, 34);
      // bordes de la pista; las calles toman el color liso de la esquina de abajo (SOLID_UV), que antes caía
      // sobre este borde gris y oscurecía todo el asfalto un 25 % (los carros negros se perdían en él)
      g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, 1, 56); g.fillRect(31, 0, 1, 64);
    });
    roadTex.magFilter = THREE.LinearFilter;
    const stepsTex = canvasTex(8, 32, (g) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 8, 32);
      g.fillStyle = '#9d907c'; g.fillRect(0, 26, 8, 6);
    });
    // los edificios más altos que la cámara se recortan en el shader (estilo vista cenital)
    this.roofCap = { value: 1e4 };
    const build = new THREE.MeshLambertMaterial({ vertexColors: true, map: windowTex, emissive: '#ffffff', emissiveMap: windowLit, emissiveIntensity: 0 });
    this.buildMat = build;
    // paredes con el atlas de fachadas (los modelos hechos a mano siguen con sus ventanas de siempre)
    patchWalls(build, this.roofCap);
    this.roofMat = makeRoofMaterial(this.roofCap);
    this.facadeQ = 1; // calidad de las azoteas: la fija look.js según el equipo
    this.sectors = null; // barrio de cada edificio (colores y estilos); lo pone main.js
    this.mat = {
      build,
      roof: this.roofMat,
      flat: new THREE.MeshLambertMaterial({ vertexColors: true }),
      road: new THREE.MeshLambertMaterial({ vertexColors: true, map: roadTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
      steps: new THREE.MeshLambertMaterial({ vertexColors: true, map: stepsTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
      water: makeWaterMaterial(this), // oleaje y reflejos (water.js)
      tree: new THREE.MeshLambertMaterial({ vertexColors: true }),
    };
    // textura del suelo: grano, manchas y grietas del asfalto; losas, concreto, tierra y césped (superficies.js)
    patchSurface(this.mat.road, 'road');
    patchSurface(this.mat.flat, 'flat');
    this.mangroveGeos = makeMangroveGeos();
    // árboles de la ciudad: 13 especies con instancias y viento (trees.js)
    this.forest = new Forest(scene, { lowSpec: opts.lowSpec });
    // bosque tropical de los cerros protegidos (bosque.js): un árbol por celda de 10 m de la máscara
    this.bosque = new Bosque(scene, { lowSpec: opts.lowSpec, shared: this.forest });
    // terrenos baldíos: tierra y maleza en el suelo y matas alrededor del jugador (baldios.js)
    this.baldios = new Baldios(scene, { shared: this.forest, noche: NIGHT });
    // césped y árboles entre la vereda y el muro de las urbanizaciones cerradas de Samborondón (franjas.js)
    this.franjas = new Franjas();
  }

  async init() {
    const [manifest, water, shore] = await Promise.all([
      fetch(DATA + 'manifest.json').then((r) => r.json()),
      fetch(DATA + 'water.json').then((r) => r.json()),
      fetch(DATA + 'shore.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      loadTerrain(DATA),
      this.forest.init(DATA),
      this.bosque.init(DATA),
      this.baldios.init(DATA),
      this.franjas.init(DATA),
    ]);
    this.manifest = manifest;
    this.C = manifest.chunk;
    this.extraTiles.push(this.baldios.campo(manifest));
    this.bounds = manifest.bounds;
    this.buildWater(water, shore);
    this.buildBackdrop();
    // suelo infinito de fondo
    const B = this.bounds;
    const far = new THREE.Mesh(new THREE.PlaneGeometry(B.maxX - B.minX + 6000, B.maxZ - B.minZ + 6000, 96, 96), patchSurface(new THREE.MeshLambertMaterial({ color: COL.ground, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 8 })));
    // el suelo de fondo va en cuadros (dos triángulos de 40 km pierden precisión con la cámara a ras del piso)
    // y empujado hacia atrás, para que no le gane a lo que está encima
    far.rotation.x = -Math.PI / 2;
    far.position.set((B.minX + B.maxX) / 2, -0.08, (B.minZ + B.maxZ) / 2);
    this.scene.add(far);
  }

  // Cerros a lo lejos: una malla gruesa (cada 20 m) por región de 800 m, para que se vean antes de que
  // se armen sus cuadros y más allá del borde del mapa. Dentro del mapa va 2,5 m más abajo, escondida bajo
  // el suelo de los cuadros armados; se apaga cuando todos sus cuadros están armados o cuando queda lejos.
  buildBackdrop() {
    this.backdrop = [];
    const C = this.C, B = this.bounds, S = 20, n = C / S, G = 4;
    const groups = new Map();
    eachTile((i, j) => {
      const k = `${Math.floor(i / G)}_${Math.floor(j / G)}`;
      let g = groups.get(k);
      if (!g) groups.set(k, (g = { tiles: [], i0: Math.floor(i / G) * G, j0: Math.floor(j / G) * G }));
      g.tiles.push([i, j]);
    });
    const mat = patchSurface(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }));
    const c = new THREE.Color();
    // dentro del mapa, al pie de los cerros, la malla de 20 m quedaría encima del suelo de los cuadros: se baja
    // lo justo (terrain.js). Las claves son del vértice en toda la ciudad, para que los mosaicos vecinos coincidan.
    const isInTile = (i, j) => i * C + C > B.minX && i * C < B.maxX && j * C + C > B.minZ && j * C < B.maxZ;
    const cells = [];
    eachTile((i, j) => { if (isInTile(i, j)) for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) cells.push([i * n + u, j * n + v]); });
    const drops = coarseDrops(S, 0, 0, cells, (gi, gj) => Math.max(-0.2, heightAt(gi * S, gj * S) - 2.5), 1.5);
    for (const g of groups.values()) {
      const b = new Builder();
      const inside = [];
      for (const [i, j] of g.tiles) {
        const x0 = i * C, z0 = j * C;
        const isIn = x0 + C > B.minX && x0 < B.maxX && z0 + C > B.minZ && z0 < B.maxZ;
        if (isIn && (`${i}_${j}` in this.manifest.chunks || this.bareHill(i, j))) inside.push(`${i}_${j}`);
        const sink = isIn ? 2.5 : 0;
        const base = b.count;
        for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) {
          const x = x0 + u * S, z = z0 + v * S, y = heightAt(x, z);
          const e = 2;
          const nx = heightAt(x - e, z) - heightAt(x + e, z), nz = heightAt(x, z - e) - heightAt(x, z + e), nl = Math.hypot(nx, 2 * e, nz);
          c.copy(GROUND).lerp(GROUND_HILL, Math.min(1, Math.max(0, (y - 1) / 10))).lerp(GROUND_HIGH, Math.min(1, Math.max(0, (y - 25) / 60)));
          if (this.bosque.has(x, z)) c.copy(BOSQUE_FAR).multiplyScalar(0.9 + hash2(x, z) * 0.2); // el cerro cerrado de bosque
          const dr = isIn ? drops.get((i * n + u) * 1048576 + j * n + v) || 0 : 0;
          b.vert(x, Math.max(-0.2, y - sink) - dr, z, nx / nl, (2 * e) / nl, nz / nl, c);
        }
        for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
          const a = base + v * (n + 1) + u;
          b.idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
        }
      }
      const mesh = new THREE.Mesh(b.build(), mat);
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.backdrop.push({ mesh, inside, all: inside.length === g.tiles.length,
        x0: g.i0 * C, z0: g.j0 * C, x1: (g.i0 + G) * C, z1: (g.j0 + G) * C });
    }
  }

  updateBackdrop(px, pz) {
    if (!this.backdrop) return;
    for (const r of this.backdrop) {
      const dx = Math.max(r.x0 - px, 0, px - r.x1), dz = Math.max(r.z0 - pz, 0, pz - r.z1);
      let vis = Math.hypot(dx, dz) < 800;
      if (vis && r.all) vis = !r.inside.every((k) => { const ch = this.chunks.get(k); return ch && ch.state === 'built'; });
      r.mesh.visible = vis;
    }
  }

  buildWater(water, shore) {
    const b = new Builder();
    const B = this.bounds;
    const onBorder = (x1, z1, x2, z2) =>
      (Math.abs(x1 - x2) < 0.5 && (Math.abs(x1 - B.minX) < 1 || Math.abs(x1 - B.maxX) < 1)) ||
      (Math.abs(z1 - z2) < 0.5 && (Math.abs(z1 - B.minZ) < 1 || Math.abs(z1 - B.maxZ) < 1));
    const rail = new Builder();
    const railC = new THREE.Color('#ece9e2');
    const foam = new ShoreBuilder();
    const rough = [], turb = [], driftPolys = [];
    const pools = new Builder();
    this.riverEdge = [];
    this.riverSegs = new Map();
    this.waterBoxes = [];
    // tramos naturales y bordes entre aguas de cada polígono (pipeline/build-shore.mjs)
    const shoreOf = new Map();
    if (shore && shore.polys) for (const sp of shore.polys) {
      const w = water[sp.i];
      if (!w || w.p.length / 2 !== sp.c || (w.n || undefined) !== (sp.n || undefined)) continue; // datos de otra versión
      const nat = new Map(), seam = new Map();
      for (let k = 0; k < sp.s.length; k += 3) { let l = nat.get(sp.s[k]); if (!l) nat.set(sp.s[k], (l = [])); l.push([sp.s[k + 1], sp.s[k + 2]]); }
      for (let k = 0; k < (sp.w || []).length; k += 3) { let l = seam.get(sp.w[k]); if (!l) seam.set(sp.w[k], (l = [])); l.push([sp.w[k + 1], sp.w[k + 2]]); }
      shoreOf.set(sp.i, { nat, seam });
    }
    // lagos metidos en un cerro (el Parcon y el de la ESPOL): el agua va a su altura, no a la del río (build-terrain.mjs)
    const altos = new Map((terrainMeta() || {}).lagos || []);
    water.forEach((w, wi) => {
      // laguna vieja del mapa que hoy es una lotización con sus calles encima (pipeline/despejar-calles.mjs): es tierra
      if (w.x) return;
      // lagunas y piscinas pequeñas van por encima de los parques y canchas que las rodean
      let ar = 0;
      for (let i = 0; i < w.p.length; i += 2) { const j = (i + 2) % w.p.length; ar += w.p[i] * w.p[j + 1] - w.p[j] * w.p[i + 1]; }
      const pond = Math.abs(ar / 2) < 250000 && !(w.n && RIVER_RE.test(w.n));
      // piscinas y lagunitas en las laderas: el agua va a nivel 0 y quedaría enterrada (y sería una pared invisible)
      if (pond && Math.abs(ar / 2) < 30000) {
        let up = false;
        for (let i = 0; i < w.p.length && !up; i += 2) up = heightAt(w.p[i], w.p[i + 1]) > 0.8;
        if (up) return;
      }
      const n = w.p.length / 2, Y = altos.get(wi) || 0;
      const big = !!w.n && RIVER_RE.test(w.n);
      const lake = !!w.n && LAKE_RE.test(w.n);
      const estero = !big && n > 40 && !lake;
      const v0 = b.count;
      const muddy = !!w.n && MUDDY_RE.test(w.n);
      if (muddy) driftPolys.push({ p: w.p });
      // piscinas (con nombre de piscina, o agua chica sin nombre): van aparte, con fondo de baldosa y borde de concreto
      const pool = pond && !muddy && !estero && (w.n ? POOL_RE.test(w.n) : Math.abs(ar / 2) < 700);
      if (pool) {
        // las baldosas siguen el lado más largo de la piscina
        let bl = 0, ux = 1, uz = 0;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, dx = w.p[j * 2] - w.p[i * 2], dz = w.p[j * 2 + 1] - w.p[i * 2 + 1], l = Math.hypot(dx, dz);
          if (l > bl) { bl = l; ux = dx / l; uz = dz / l; }
        }
        const p0 = pools.count;
        addFlatPolygon(pools, w.p, 0.07, TINT.pond); // un poco más arriba que las lagunas: hay piscinas dibujadas dentro de otra agua
        for (let k = p0; k < pools.count; k++) {
          const dx = pools.pos[k * 3] - w.p[0], dz = pools.pos[k * 3 + 2] - w.p[1];
          pools.uv[k * 2] = dx * ux + dz * uz; pools.uv[k * 2 + 1] = dz * ux - dx * uz;
        }
      } else addFlatPolygon(b, w.p, Y + (pond ? 0.055 : 0.02), muddy ? TINT.river : estero ? TINT.estero : TINT.pond);
      // oleaje: el río picado, el estero manso, las lagunas casi quietas
      const r = big ? 1 : muddy ? 0.8 : estero ? (pond ? 0.45 : 0.6) : 0.3;
      // turbio: ríos y esteros; lagos con nombre y piscinas quedan azules
      const tb = muddy || (estero && !pond) ? 1 : estero ? 0.7 : 0;
      for (let k = v0; k < b.count; k++) { rough.push(r); turb.push(tb); }
      this.waterPolys.push(w.p);
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < w.p.length; i += 2) { x0 = Math.min(x0, w.p[i]); x1 = Math.max(x1, w.p[i]); z0 = Math.min(z0, w.p[i + 1]); z1 = Math.max(z1, w.p[i + 1]); }
      this.waterBoxes.push({ p: w.p, x0, x1, z0, z1, y: Y });
      // hacia adentro del agua: a la izquierda del borde si el polígono va en sentido antihorario
      const sg = ar >= 0 ? 1 : -1;
      const en = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const dx = w.p[j * 2] - w.p[i * 2], dz = w.p[j * 2 + 1] - w.p[i * 2 + 1], l = Math.hypot(dx, dz) || 1;
        en.push([(-dz / l) * sg, (dx / l) * sg]);
      }
      // normal de cada vértice (promedio de sus dos bordes) para que la franja de orilla no se abra en las esquinas
      const vn = [];
      for (let i = 0; i < n; i++) {
        const a = en[(i + n - 1) % n], c = en[i];
        let nx = a[0] + c[0], nz = a[1] + c[1];
        const l = Math.hypot(nx, nz);
        if (l < 0.3) { nx = c[0]; nz = c[1]; } else { nx /= l; nz /= l; }
        const k = Math.min(1.8, 1 / Math.max(0.55, nx * c[0] + nz * c[1]));
        vn.push([nx * k, nz * k]);
      }
      const info = shoreOf.get(wi);
      // aberturas donde un puente cruza la orilla (lado, t0, t1): ahí no hay pared, baranda ni manglar
      const gaps = new Map();
      if (w.g) for (let k = 0; k < w.g.length; k += 3) { let l = gaps.get(w.g[k]); if (!l) gaps.set(w.g[k], (l = [])); l.push([w.g[k + 1], w.g[k + 2]]); }
      // el corte de ancho cero que une la orilla con una isla (la Isla Mocolí en el Babahoyo): no es orilla
      const slit = w.k ? new Set(w.k) : null;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ex1 = w.p[i * 2], ez1 = w.p[i * 2 + 1], ex2 = w.p[j * 2], ez2 = w.p[j * 2 + 1];
        if (onBorder(ex1, ez1, ex2, ez2) || (slit && slit.has(i))) continue;
        const [inx, inz] = en[i];
        for (const [t0, t1] of edgePieces(gaps.get(i))) {
          // dentro de cada pedazo: tramos de malecón, naturales y entre dos aguas
          for (const [u0, u1, kind] of shorePieces(t0, t1, info && info.nat.get(i), info && info.seam.get(i))) {
            const x1 = ex1 + (ex2 - ex1) * u0, z1 = ez1 + (ez2 - ez1) * u0, x2 = ex1 + (ex2 - ex1) * u1, z2 = ez1 + (ez2 - ez1) * u1;
            this.addSeg(this.waterSegs, x1, z1, x2, z2);
            if (kind === 'seam') continue; // el Daule se junta con el Guayas: agua a los dos lados
            const nA = lerpN(vn[i], vn[j], u0), nB = lerpN(vn[i], vn[j], u1);
            const natural = kind === 'nat';
            if (big) {
              this.addSeg(this.riverSegs, x1, z1, x2, z2, 60);
              if (natural) {
                mangroveAlong(this.mangroveList(), x1, z1, x2, z2, inx, inz, true);
                foam.add(x1, z1, x2, z2, nA, nB, 9, 1, 0.55);
              } else {
                this.riverEdge.push([x1, z1, x2, z2, inx, inz]);
                foam.add(x1, z1, x2, z2, nA, nB, 3.5, 0, 0.8);
                // baranda del malecón
                const len = Math.hypot(x2 - x1, z2 - z1);
                const ry = Math.atan2(-(z2 - z1), x2 - x1);
                rail.addGeometry(PRIM.box, M((x1 + x2) / 2, 0.55, (z1 + z2) / 2, len + 0.2, 1.1, 0.35, ry), railC);
              }
            } else if (estero) {
              mangroveAlong(this.mangroveList(), x1, z1, x2, z2, inx, inz, natural);
              if (!pond || natural) foam.add(x1, z1, x2, z2, nA, nB, natural ? 5 : 3.5, natural ? 1 : 0.6, 0.25);
            } else if (pool) {
              // borde de concreto alrededor de la piscina
              const i0 = rail.vert(x1, 0.085, z1, 0, 1, 0, POOL_RIM), i1 = rail.vert(x2, 0.085, z2, 0, 1, 0, POOL_RIM);
              const i2 = rail.vert(x2 - nB[0] * 0.45, 0.085, z2 - nB[1] * 0.45, 0, 1, 0, POOL_RIM), i3 = rail.vert(x1 - nA[0] * 0.45, 0.085, z1 - nA[1] * 0.45, 0, 1, 0, POOL_RIM);
              rail.quad(i0, i1, i2, i3); rail.quad(i3, i2, i1, i0);
            } else {
              // lagos y lagunas: agua baja y algo turbia pegada a la orilla, para que no corte en seco contra la tierra
              foam.add(x1, z1, x2, z2, nA, nB, 2.6, 0.5, 0.12, Y);
            }
          }
        }
      }
    });
    const geo = b.build();
    geo.setAttribute('aRough', new THREE.Float32BufferAttribute(rough, 1));
    geo.setAttribute('aTurb', new THREE.Float32BufferAttribute(turb, 1));
    const mesh = new THREE.Mesh(geo, this.mat.water);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    if (!pools.empty) {
      const pm = new THREE.Mesh(pools.build(), (this.mat.pool = makePoolMaterial()));
      pm.receiveShadow = true;
      pm.matrixAutoUpdate = false;
      this.scene.add(pm);
      this.poolMesh = pm;
    }
    if (!rail.empty) this.scene.add(new THREE.Mesh(rail.build(), this.mat.flat));
    this.waterMesh = mesh;
    const foamMesh = foam.build();
    if (foamMesh) this.scene.add(foamMesh);
    this.shoreMesh = foamMesh;
    // reflejo de los faroles del malecón y el tiempo de las olas (main.js llama a waterFx.update)
    this.waterFx = new WaterFX(this, this.scene);
    this.waterFx.addLampReflections(this.riverEdge);
    this.waterFx.addDrift(driftPolys);
    // reparte el manglar por chunk
    this.placeMangrove();
  }

  mangroveList() { return this._mg || (this._mg = []); }

  setRoofCap(y) { this.roofCap.value = y; }

  inWater(x, z) {
    for (const w of this.waterBoxes) if (x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && pointInFlat(x, z, w.p)) return true;
    return false;
  }

  // altura del agua en un punto: 0 en el río, el estero y lo seco; la suya en los lagos de los cerros
  waterY(x, z) {
    for (const w of this.waterBoxes) if (w.y && x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && pointInFlat(x, z, w.p)) return w.y;
    return 0;
  }

  // manglar por chunk: en el agua (raíces mojadas) y en tierra detrás (water.js mangroveAlong)
  placeMangrove() {
    const l = this._mg || [];
    this._mg = null;
    const S = MANGROVE_STRIDE;
    for (let k = 0; k < l.length; k += S) {
      const x = l[k], z = l[k + 1];
      const key = `${Math.floor(x / this.C)}_${Math.floor(z / this.C)}`;
      let c = this.mangrove.get(key);
      if (!c) this.mangrove.set(key, (c = []));
      for (let q = 0; q < S; q++) c.push(l[k + q]);
    }
  }

  // distancia al río más cercano (para el sonido de olas); busca solo en las celdas vecinas
  riverDist(x, z) {
    const S = 60;
    let best = Infinity;
    const i0 = Math.floor(x / S) - 2, j0 = Math.floor(z / S) - 2;
    for (let i = i0; i <= i0 + 4; i++) for (let j = j0; j <= j0 + 4; j++) {
      const l = this.riverSegs.get(i * 100003 + j);
      if (!l) continue;
      for (let k = 0; k < l.length; k += 4) {
        const x1 = l[k], z1 = l[k + 1], dx = l[k + 2] - x1, dz = l[k + 3] - z1, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2));
        best = Math.min(best, Math.hypot(x - x1 - dx * t, z - z1 - dz * t));
      }
    }
    return best;
  }

  addSeg(map, x1, z1, x2, z2, S = 8) {
    const i0 = Math.floor((Math.min(x1, x2) - 2) / S), i1 = Math.floor((Math.max(x1, x2) + 2) / S);
    const j0 = Math.floor((Math.min(z1, z2) - 2) / S), j1 = Math.floor((Math.max(z1, z2) + 2) / S);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i * 100003 + j;
      let l = map.get(k);
      if (!l) map.set(k, (l = []));
      l.push(x1, z1, x2, z2);
    }
  }

  // empuja un círculo fuera de edificios y agua; devuelve el vector de empuje total
  // aPie: quien se mueve es una persona; 'casa': el protagonista, que sí entra a las casas con interiores (interior.js)
  collide(pos, r, out = { x: 0, z: 0, hit: false }, aPie = false) {
    out.x = 0; out.z = 0; out.hit = false;
    const S = 8;
    const ci = Math.floor(pos.x / this.C), cj = Math.floor(pos.z / this.C);
    const maps = [this.waterSegs, aPie ? this.footSegs : this.carSegs], R = r, rf = r - HOLGURA;
    if (this.casaSegs && aPie !== 'casa') maps.push(this.casaSegs);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const c = this.chunks.get(`${ci + di}_${cj + dj}`);
      if (c && c.segs) maps.push(c.segs);
    }
    for (let iter = 0; iter < 2; iter++) {
      const i0 = Math.floor((pos.x - r) / S), i1 = Math.floor((pos.x + r) / S);
      const j0 = Math.floor((pos.z - r) / S), j1 = Math.floor((pos.z + r) / S);
      let moved = false;
      for (const map of maps) {
        r = map === this.footSegs ? rf : R; // a una baranda o un torniquete se arrima más que a una pared
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const l = map.get(i * 100003 + j);
          if (!l) continue;
          for (let k = 0; k < l.length; k += 4) {
            const ax = l[k], az = l[k + 1], bx = l[k + 2], bz = l[k + 3];
            const dx = bx - ax, dz = bz - az;
            const L2 = dx * dx + dz * dz || 1;
            let t = ((pos.x - ax) * dx + (pos.z - az) * dz) / L2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const px = ax + dx * t, pz = az + dz * t;
            let ex = pos.x - px, ez = pos.z - pz;
            const d2 = ex * ex + ez * ez;
            if (d2 < r * r) {
              let d = Math.sqrt(d2);
              if (d < 1e-4) { ex = dz; ez = -dx; d = Math.hypot(ex, ez) || 1; }
              const push = r - d;
              pos.x += (ex / d) * push; pos.z += (ez / d) * push;
              out.x += (ex / d) * push; out.z += (ez / d) * push;
              out.hit = true; moved = true;
            }
          }
        }
      }
      if (!moved) break;
    }
    r = R;
    // límites del mundo
    const B = this.bounds;
    if (pos.x < B.minX + r) { out.x += B.minX + r - pos.x; pos.x = B.minX + r; out.hit = true; }
    if (pos.x > B.maxX - r) { out.x += B.maxX - r - pos.x; pos.x = B.maxX - r; out.hit = true; }
    if (pos.z < B.minZ + r) { out.z += B.minZ + r - pos.z; pos.z = B.minZ + r; out.hit = true; }
    if (pos.z > B.maxZ - r) { out.z += B.maxZ - r - pos.z; pos.z = B.maxZ - r; out.hit = true; }
    return out;
  }

  // ¿el punto está dentro de algún edificio cargado?
  blocked(x, z, margin = 0) {
    const ci = Math.floor(x / this.C), cj = Math.floor(z / this.C);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const c = this.chunks.get(`${ci + di}_${cj + dj}`);
      if (!c || !c.solid) continue;
      for (const b of c.solid) {
        if (x < b.x0 - margin || x > b.x1 + margin || z < b.z0 - margin || z > b.z1 + margin) continue;
        if (pointInFlat(x, z, b.p)) return true;
      }
    }
    return this.inWater(x, z);
  }

  // ax, az: cuánto se corre el centro de lo que se arma (la cámara detrás del carro ve más hacia adelante)
  update(px, pz, ax = 0, az = 0) {
    const jx = px, jz = pz;
    px += ax; pz += az;
    setSurfaceOrigin(px, pz, this.facadeQ | 0);
    const C = this.C;
    const R = this.radius;
    const want = new Set();
    const i0 = Math.floor((px - R) / C), i1 = Math.floor((px + R) / C);
    const j0 = Math.floor((pz - R) / C), j1 = Math.floor((pz + R) / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = `${i}_${j}`;
      if (!(k in this.manifest.chunks) && !this.bareHill(i, j) && !this.extraTiles.some((f) => f(i, j))) continue;
      const cx = (i + 0.5) * C, cz = (j + 0.5) * C;
      if (Math.hypot(cx - px, cz - pz) < R + C * 0.71) want.add(k);
    }
    for (const k of want) {
      if (!this.chunks.has(k)) {
        const [i, j] = k.split('_').map(Number);
        const ch = { key: k, i, j, state: 'loading', dist: Math.hypot((i + 0.5) * C - px, (j + 0.5) * C - pz) };
        this.chunks.set(k, ch);
        this.load(ch);
      }
    }
    this.updateBackdrop(px, pz);
    // construye las mallas pendientes, las más cercanas primero
    const ready = [...this.chunks.values()].filter((c) => c.state === 'data');
    ready.sort((a, b) => Math.hypot((a.i + 0.5) * C - px, (a.j + 0.5) * C - pz) - Math.hypot((b.i + 0.5) * C - px, (b.j + 0.5) * C - pz));
    for (let n = 0; n < Math.min(this.frameBudget, ready.length); n++) this.build(ready[n]);
    // descarga lo que quedó lejos
    for (const [k, c] of this.chunks) {
      const d = Math.hypot((c.i + 0.5) * C - px, (c.j + 0.5) * C - pz);
      if (d > R + C * 1.6 && c.state === 'built') { this.unload(c); this.pruneNeeded = true; }
    }
    if (this.pruneNeeded) { this.pruneNeeded = false; this.pruneRegions(); }
    this.forest.update(jx, jz);
    this.bosque.update(jx, jz);
    this.baldios.update(this, jx, jz);
  }

  get pending() { let n = 0; for (const c of this.chunks.values()) if (c.state !== 'built') n++; return n; }

  // baja (una sola vez) la región que contiene al chunk
  region(i, j) {
    const R = this.manifest.region || 4;
    const k = `${Math.floor(i / R)}_${Math.floor(j / R)}`;
    let r = this.regions.get(k);
    if (!r) {
      // donde no caben tantos archivos (la página de Claude), las regiones van juntas de a 2×2 en packs/
      const P = this.manifest.regionPack;
      const promise = P ? this.pack(Math.floor(Math.floor(i / R) / P) + '_' + Math.floor(Math.floor(j / R) / P)).then((p) => { if (!p[k]) throw new Error('falta ' + k); return p[k]; })
        : fetch(`${DATA}regions/${k}.json`).then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); });
      r = { promise, used: 0 };
      r.promise.catch(() => this.regions.delete(k));
      this.regions.set(k, r);
    }
    return r;
  }

  // los paquetes livianos (campo, agua) van varios en un mismo archivo: packIn dice en cuál (pipeline/pack-claude.mjs)
  packFile(g) { const m = this.manifest.packIn; return (m && m[g]) || g; }

  pack(g) {
    g = this.packFile(g);
    if (!this.packs) this.packs = new Map();
    let p = this.packs.get(g);
    if (!p) {
      p = fetch(`${DATA}packs/${g}.json`).then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); });
      p.catch(() => this.packs.delete(g));
      this.packs.set(g, p);
    }
    return p;
  }

  // olvida las regiones que no tienen ningún chunk cargado (para que la memoria no crezca al recorrer la ciudad)
  pruneRegions() {
    const R = this.manifest.region || 4;
    const live = new Set();
    for (const c of this.chunks.values()) live.add(`${Math.floor(c.i / R)}_${Math.floor(c.j / R)}`);
    for (const k of this.regions.keys()) if (!live.has(k)) this.regions.delete(k);
    const P = this.manifest.regionPack;
    if (P && this.packs) {
      const g = new Set([...live].map((k) => this.packFile(k.split('_').map((v) => Math.floor(+v / P)).join('_'))));
      for (const k of this.packs.keys()) if (!g.has(k)) this.packs.delete(k);
    }
  }

  // ladera sin calles ni casas en el mapa (dentro del recuadro): se arma solo el terreno, con árboles
  bareHill(i, j) {
    const C = this.C, B = this.bounds;
    if (cellMax(i, j) < 1.5) return false;
    return (i + 1) * C > B.minX && i * C < B.maxX && (j + 1) * C > B.minZ && j * C < B.maxZ;
  }

  // matorral seco de los cerros: unos 70 árboles por cuadro, más en las partes altas
  matorral(ch) {
    const C = this.C, trees = [];
    for (let n = 0; n < 140; n++) {
      const x = ch.i * C + hash2(ch.i * 7.1 + n, ch.j * 3.3) * C, z = ch.j * C + hash2(ch.j * 5.7 + n * 1.3, ch.i * 2.9 + n) * C;
      const y = heightAt(x, z);
      if (y < 2 || hash2(x, z) > 0.35 + y / 120) continue;
      trees.push(Math.round(x * 10) / 10, Math.round(z * 10) / 10);
    }
    return trees;
  }

  async load(ch) {
    if (!(ch.key in this.manifest.chunks)) {
      const trees = this.matorral(ch);
      ch.data = { roads: [], buildings: [], areas: [], trees, bare: 1 };
      ch.state = 'data';
      return;
    }
    try {
      const reg = await this.region(ch.i, ch.j).promise;
      const data = reg[ch.key];
      if (!data) throw new Error('sin datos');
      if (ch.state !== 'loading') return;
      // cuadro de monte que solo tiene un pedazo de calle larga (pipeline/partir-largos.mjs): conserva su matorral
      data.areas = this.baldios.areas(data.areas); // monte y terrenos por construir que venían como parque
      if (data.monte && !data.trees.length) data.trees = this.matorral(ch);
      ch.data = data;
      ch.vecinas = vecinasDeRegion(reg, ch.i, ch.j); // calles de los cuadros de al lado, para cortar las veredas en la esquina
      const C = this.C;
      if (hillsNear(ch.i * C, ch.j * C, (ch.i + 1) * C, (ch.j + 1) * C)) ch.encima = callesEncima(reg, ch.i, ch.j, C);
      ch.state = 'data';
      addRoads(ch.key, data.roads);
      if (this.onChunkData) this.onChunkData(ch);
    } catch (e) {
      console.warn('chunk', ch.key, e);
      this.chunks.delete(ch.key);
    }
  }

  unload(ch) {
    removeRoads(ch.key);
    if (ch.group) {
      this.scene.remove(ch.group);
      ch.group.traverse((o) => { if (o.geometry && !this.mangroveGeos.includes(o.geometry)) o.geometry.dispose(); });
    }
    this.forest.removeChunk(ch.key);
    this.bosque.removeChunk(ch.key);
    this.baldios.olvida(ch);
    this.chunks.delete(ch.key);
  }

  // tablero de un puente: donde el borde queda sobre el agua va una viga, baranda con colisión,
  // una pila cada ~36 m y un farol cada ~32 m (alternando lados). Los puentes peatonales de la Isla Santay (r.pb) no
  // tienen vereda: la baranda va al borde del tablero y los faroles son más bajos
  addBridgeDeck(r, ch, flat, bulbs, pools, calles = []) {
    const off = r.pb ? r.w / 2 + 0.45 : r.w / 2 + 1.75; // por fuera de la vereda
    let acc = hash2(r.p[0], r.p[1]) * 20, lamp = 0;
    const noRail = r.br || 0;
    for (let i = 0; i < r.p.length - 2; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
      const ry = Math.atan2(-uz, ux);
      // bocacalles que entran al puente de costado: ahí la baranda se abre (y se parte más fino para abrir solo eso)
      const bocas = [];
      for (const o of calles) {
        if (o === r || o.b || o.u || !DRIVE.has(o.t)) continue;
        for (let j = 0; j < o.p.length - 2; j += 2) {
          const cx = o.p[j], cz = o.p[j + 1], dx = o.p[j + 2] - cx, dz = o.p[j + 3] - cz, l = Math.hypot(dx, dz);
          if (l < 0.5 || Math.abs(dx * ux + dz * uz) / l > 0.8) continue;
          const m = off + o.w, side = (x, z) => (x - ax) * nx + (z - az) * nz, along = (x, z) => (x - ax) * ux + (z - az) * uz;
          const d0 = side(cx, cz), d1 = side(cx + dx, cz + dz), a0 = along(cx, cz), a1 = along(cx + dx, cz + dz);
          if (Math.min(Math.abs(d0), Math.abs(d1)) < m && Math.max(a0, a1) > -m && Math.min(a0, a1) < len + m) bocas.push([cx, cz, dx / l, dz / l, l, o.w / 2 + 0.6]);
        }
      }
      const enBoca = (x, z) => bocas.some(([cx, cz, dx, dz, l, w]) => { const t = Math.max(-1, Math.min(l + 1, (x - cx) * dx + (z - cz) * dz)); return Math.hypot(x - cx - dx * t, z - cz - dz * t) < w; });
      const k = Math.max(1, Math.ceil(len / (bocas.length ? 2.5 : 10)));
      for (let q = 0; q < k; q++) {
        const s0 = (q / k) * len, s1 = ((q + 1) / k) * len, sm = (s0 + s1) / 2, pl = s1 - s0;
        for (const sd of [-1, 1]) {
          const px0 = ax + ux * s0 + nx * sd * off, pz0 = az + uz * s0 + nz * sd * off;
          const px1 = ax + ux * s1 + nx * sd * off, pz1 = az + uz * s1 + nz * sd * off;
          if (!this.inWater(px0, pz0) && !this.inWater(px1, pz1)) continue;
          const mx = (px0 + px1) / 2, mz = (pz0 + pz1) / 2, Y = this.waterY(px0, pz0) || this.waterY(px1, pz1);
          // de ese lado va pegada la otra calzada del puente (r.br, pipeline/despejar-calles.mjs): ahí no hay baranda
          if (!(noRail & (sd < 0 ? 1 : 2)) && !enBoca(mx, mz)) {
            flat.addGeometry(PRIM.box, M(mx - nx * sd * 0.6, Y - 0.25, mz - nz * sd * 0.6, pl + 0.05, 0.7, 1.4, ry), '#8d8a83');
            flat.addGeometry(PRIM.box, M(mx, Y + 0.55, mz, pl + 0.05, 1.0, 0.4, ry), '#dcd9d1');
            flat.addGeometry(PRIM.box, M(mx, Y + 1.08, mz, pl + 0.05, 0.08, 0.5, ry), '#a9b4bd');
            this.addSeg(ch.segs, px0 - nx * sd * 0.2, pz0 - nz * sd * 0.2, px1 - nx * sd * 0.2, pz1 - nz * sd * 0.2);
          }
          if (sd === 1) {
            // pila bajo el tablero (se ve el fuste saliendo del agua)
            const before = acc;
            acc += pl;
            if (Math.floor(before / 36) !== Math.floor(acc / 36)) {
              const cx = ax + ux * sm, cz = az + uz * sm;
              flat.addGeometry(PRIM.box, M(cx, Y - 0.9, cz, 2.2, 1.6, r.w + 3.6, ry), '#9a968e');
              for (const e of [-1, 1]) flat.addGeometry(PRIM.cyl8, M(cx + nx * e * (r.w / 2), Y - 1.5, cz + nz * e * (r.w / 2), 1.8, 2.2, 1.8), '#8a867e');
            }
          }
        }
        // faroles altos sobre la baranda, alternando lados
        lamp += pl;
        if (lamp >= 32) {
          lamp = 0;
          let sd = Math.floor(acc / 32) % 2 ? 1 : -1;
          if (noRail === 3) continue; // calzada del medio: los faroles van en las de afuera
          if (noRail & (sd < 0 ? 1 : 2)) sd = -sd;
          const px = ax + ux * sm + nx * sd * (off - 0.1), pz = az + uz * sm + nz * sd * (off - 0.1);
          if (!this.inWater(px, pz)) continue;
          const H = r.pb ? 5 : 9, arm = r.pb ? 1 : 1.8, Y = this.waterY(px, pz);
          flat.addGeometry(PRIM.cyl6, M(px, Y + H / 2, pz, 0.26, H, 0.26), '#5e6670');
          const lx = px - nx * sd * arm, lz = pz - nz * sd * arm;
          flat.addGeometry(PRIM.box, M((px + lx) / 2, Y + H, (pz + lz) / 2, 0.12, 0.12, arm + 0.1, ry + Math.PI / 2), '#5e6670');
          bulbs.addGeometry(PRIM.box, M(lx, Y + H - 0.15, lz, 0.7, 0.22, 0.7), '#fff2c8');
          pools.addGeometry(_poolQuad, M(lx, Y + 0.3, lz, r.pb ? 9 : 15, 1, r.pb ? 9 : 15), '#ffffff', true);
        }
      }
    }
  }

  // ¿el polígono pisa el andén de alguna estación de la Metrovía? (puntos repartidos sobre el andén y la rampa)
  // techo: solo cuenta si es el techo de la propia estación (OSM dibuja el de algunas); el de las terminales se queda
  onMetro(p, x0, z0, x1, z1, techo = false) {
    if (!this.metroStops) return false;
    if (!this._metroPts) {
      this._metroPts = [];
      for (const s of this.metroStops) {
        if (s.nm) continue;
        this._metroPts.push({ x: s.x, z: s.z, r: s.l / 2 + 8, pts: huella(s).flat(), term: /^Terminal /.test(s.n || '') });
      }
    }
    for (const m of this._metroPts) {
      if (m.x < x0 - m.r || m.x > x1 + m.r || m.z < z0 - m.r || m.z > z1 + m.r) continue;
      if (techo) { if (!m.term && pointInFlat(m.x, m.z, p)) return true; continue; }
      for (let i = 0; i < m.pts.length; i += 2) if (pointInFlat(m.pts[i], m.pts[i + 1], p)) return true;
    }
    return false;
  }

  // ¿(x,z) queda bajo un puente que va a ras del agua? (los pasos altos no cuentan)
  bajoPuente(x, z, m) {
    if (!nearRoad(x, z, m)) return false;
    const h = this.elev ? this.elev.losa(x, z, m) : null;
    return h === null || h < 1.5;
  }

  // ¿una losa pasa sobre (x,z) a menos de h metros del piso? un poste ahí la atravesaría
  tapa(x, z, h) {
    const l = this.elev ? this.elev.losa(x, z, 0.9) : null;
    return l !== null && l < h;
  }

  isExcluded(cx, cz) {
    for (const e of this.exclusions) if (Math.hypot(cx - e.x, cz - e.z) < e.r && (!e.p || pointInFlat(cx, cz, e.p))) return true;
    return false;
  }

  // un plantel con su cerco y su portada (civic.js), que no modela otro módulo
  conCerco(a) { return a.k === 'campus' && !a.i && !(a.n && this.noCampus.some((re) => re.test(a.n))); }
  // ¿ya bajaron todos los cuadros a menos de r de (x, z)?
  conDatos(x, z, r) {
    const C = this.C;
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
      const c = this.chunks.get(`${i}_${j}`);
      if (!c ? `${i}_${j}` in this.manifest.chunks : !c.data) return false;
    }
    return true;
  }
  // los contornos de los edificios y de los cercos de los planteles que pasan a menos de r de (x, z)
  contornos(x, z, r) {
    const out = [], n = Math.ceil(r / this.C), ci = Math.floor(x / this.C), cj = Math.floor(z / this.C);
    const cerca = (p) => { for (let i = 0; i < p.length; i += 2) if (Math.abs(p[i] - x) < r * 2 && Math.abs(p[i + 1] - z) < r * 2) return true; return false; };
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const c = this.chunks.get(`${ci + i}_${cj + j}`), d = c && c.data;
      if (!d) continue;
      for (const b of d.buildings || []) if (b.p && cerca(b.p)) out.push(b.p);
      for (const a of d.areas || []) if (a.k === 'campus' && !out.includes(a.p)) out.push(a.p);
    }
    return out;
  }

  build(ch) {
    const d = ch.data;
    const C = this.C;
    const x0 = ch.i * C, z0 = ch.j * C, x1 = x0 + C, z1 = z0 + C;
    // los puestos de los expresos escolares se escogen antes de poner postes, basureros y árboles
    for (const a of d.areas) if (a.gt && this.conCerco(a) && this.conDatos(a.gt[0], a.gt[1], 45)) anotaEscuela(a, (x, z) => this.contornos(x, z, 45));
    const group = new THREE.Group();
    const hilly = hillsNear(x0, z0, x1, z1);
    const hfn = hilly ? heightAt : null;
    const flat = new Builder();
    const roads = new Builder();
    const steps = new Builder();
    const builds = new Builder();
    const roofs = new Builder();
    // los túneles (u) y los pasos elevados (e) los dibuja elevated.js a su altura
    const ground = d.roads.filter((r) => !r.u && !r.e);
    const plano = planoDeCalles(ground, ch.vecinas, hfn);

    // --- suelo ---
    const drapedAreas = d.areas.filter((a) => a.k !== 'pier' && areaTouchesHill(a.p));
    const baldio = this.baldios.puntos(ch.i, ch.j, (x, z) => this.isExcluded(x, z)); // tierra con maleza (baldios.js)
    if (hilly || drapedAreas.length) {
      const N = 40, S = C / N;
      const hunde = hilly ? hundirSuelo([plano.calles, ch.encima], x0, z0, S, N, heightAt) : null; // debajo de las calzadas
      const base = flat.count;
      const gc = new THREE.Color();
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const x = x0 + i * S, z = z0 + j * S;
        const y = heightAt(x, z);
        let kind = null;
        for (const a of drapedAreas) if (pointInFlat(x, z, a.p)) kind = a.k;
        const wild = (!kind || kind === 'wood') && this.bosque.has(x, z);
        if (wild) gc.copy(BOSQUE_FLOOR[Math.floor(hash2(x, z) * 4)]);
        else if (kind) gc.set(COL[kind]);
        else gc.copy(GROUND).lerp(GROUND_HILL, Math.min(1, Math.max(0, (y - 1) / 10))).lerp(GROUND_HIGH, Math.min(1, Math.max(0, (y - 25) / 60)));
        // normal aproximada
        const e = 1.5;
        const nx = heightAt(x - e, z) - heightAt(x + e, z), nz = heightAt(x, z - e) - heightAt(x, z + e);
        const nl = Math.hypot(nx, 2 * e, nz);
        flat.vert(x, hunde ? y - hunde[j * (N + 1) + i] : y, z, nx / nl, (2 * e) / nl, nz / nl, gc, baldio ? -baldio[j * (N + 1) + i] / 16 : undefined, baldio ? monte(x, z) : undefined);
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = base + j * (N + 1) + i;
        flat.idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
      }
    } else if (baldio) sueloBaldio(flat, x0, z0, baldio, new THREE.Color(COL.ground));
    else {
      const g = new THREE.Color(COL.ground);
      const a = flat.vert(x0, 0, z0, 0, 1, 0, g), b = flat.vert(x1, 0, z0, 0, 1, 0, g);
      const c = flat.vert(x1, 0, z1, 0, 1, 0, g), e = flat.vert(x0, 0, z1, 0, 1, 0, g);
      flat.idx.push(a, e, c, a, c, b);
    }
    // --- áreas planas (parques, plazas) ---
    for (const a of d.areas) {
      const hill = a.k !== 'pier' && areaTouchesHill(a.p);
      // El área entera la dibuja un solo cuadro (el que lleva a.m). Si es más ancha que lo que se carga alrededor del
      // jugador (el Parque Samanes mide más de 2 km), lejos de ese cuadro se quedaba sin césped: de esas, cada cuadro
      // dibuja el pedazo que le cae dentro.
      const big = !hill && a.k !== 'pier' && areaIsWide(a.p);
      if (big) addFlatPolygonIn(flat, a.p, AREA_Y[a.k] ?? 0.03, COL[a.k] || COL.plaza, hfn, x0, z0, x1, z1);
      // en las lomas el plantel no lleva cerco, pero sus expresos esperan igual
      if (hill && a.m && a.gt && this.conCerco(a)) puestosDeExpreso(flat, a, (x, z) => this.contornos(x, z, 45));
      if (!a.m || hill) continue;
      if (!big) addFlatPolygon(flat, a.p, AREA_Y[a.k] ?? 0.03, COL[a.k] || COL.plaza, a.k === 'pier' ? null : hfn);
      if (a.k === 'pier') addPierSides(flat, a.p);
      if (this.conCerco(a)) {
        addCampus(flat, group, a, hfn);
        puestosDeExpreso(flat, a, (x, z) => this.contornos(x, z, 45)); // los expresos que esperan a un lado de la puerta de la escuela
      }
      if (a.n) for (const h of this.areaHooks) if (h.re.test(a.n)) h.fn(a, group);
    }
    // --- franjas verdes de afuera de las urbanizaciones cerradas (franjas.js): fuera del piso de los lugares hechos a mano ---
    this.franjas.ground(flat, ch.key, hfn, (x, z) => this.exclusions.some((e) => e.p && Math.hypot(x - e.x, z - e.z) < e.r && pointInFlat(x, z, e.p)));

    // --- calles ---
    // en los cerros la cinta lleva también puntos a lo ancho (cada 2,5 m): con solo los dos bordes, el terreno asomaba
    // por el medio de la calzada
    const step = hilly ? 5 : 0, cols = hilly ? 2.5 : 0;
    const paving = new Builder();
    // calzadas de los carros y la franja base de sus aceras (veredas.js); las aceras con bordillo y las líneas
    // pintadas (carriles, centro, bordes, cebras) las pone streets.js
    dibujarCalzadas(plano, flat, roads, CALZADA);
    addPavingRemates(paving, plano, (r) => calzadaY(r) + 0.006, hfn, pavedTest);
    const tierra = ground.filter(esTierra); // caminos de tierra con huellas de llanta (tierra.js)
    for (const r of ground) {
      if (tierra.includes(r)) continue;
      if (DRIVE.has(r.t)) {
        // regeneración urbana: adoquines encima del asfalto (adoquin.js)
        const pv = pavedTest(r);
        if (pv) addPaving(paving, r, calzadaY(r) + 0.006, hfn, pv);
      } else if (r.t === 'steps') {
        // en el cerro, escalones de verdad (escalones.js); en lo plano no hay desnivel que dibujar
        if (hfn) addStairs(steps, r.p, r.w, COL.steps, hfn);
        else addRibbon(steps, r.p, r.w, 0.14, COL.steps, { hfn, step: 0, vScale: 0.55, caps: false });
      } else if (r.t === 'cycleway') {
        addRibbon(flat, r.p, r.w, 0.085, COL.cycle, { hfn, step, cols });
      } else if (FOOT.has(r.t)) {
        addRibbon(flat, r.p, r.w, 0.08, COL.foot, { hfn, step, cols });
      } else if (r.t === 'runway') {
        // pista: asfalto oscuro, línea central discontinua y bordes blancos
        addRibbon(roads, r.p, r.w, 0.07, COL.runway, { vScale: 30, caps: false });
        for (const sd of [-1, 1]) addRibbon(flat, offsetLine(r.p, sd * (r.w / 2 - 1.2)), 0.9, 0.11, '#f1f1ee', { caps: false });
      } else if (r.t === 'taxiway') {
        addRibbon(flat, r.p, r.w, 0.065, COL.taxiway, {});
        addRibbon(flat, r.p, 0.45, 0.1, '#e8c33a', { caps: false });
      }
    }

    // --- edificios ---
    ch.segs = new Map();
    ch.solid = [];
    const gen = []; // casas y locales con fachada genérica (barrio.js les pone rótulos, grafitis y acometidas)
    for (const b of d.buildings) {
      let cx = 0, cz = 0, bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
      const n = b.p.length / 2;
      for (let i = 0; i < b.p.length; i += 2) {
        cx += b.p[i]; cz += b.p[i + 1];
        bx0 = Math.min(bx0, b.p[i]); bx1 = Math.max(bx1, b.p[i]); bz0 = Math.min(bz0, b.p[i + 1]); bz1 = Math.max(bz1, b.p[i + 1]);
      }
      cx /= n; cz /= n;
      if (this.isExcluded(cx, cz) || this.franjas.hides(ch.key, cx, cz)) continue;
      // lo que OSM pone donde va una estación de la Metrovía no se levanta: algunas estaciones están dibujadas ahí como un
      // edificio (el de la Plaza del Centenario salía de 26 m entre los dos carriles) o como un techo, y hay casas que
      // le pisan el filo; los demás techos sueltos y las iglesias se quedan
      if (b.k !== 'ch' && this.onMetro(b.p, bx0, bz0, bx1, bz1, !!b.r)) continue;
      let hooked = false, noSolid = false;
      if (b.n) for (const h of this.nameHooks) if (h.re.test(b.n)) {
        const r = h.fn(b, group, { cx, cz }) || {};
        hooked = !r.keep; noSolid = !!r.noSolid;
        break;
      }
      // fuera de las zonas de torres, casas, locales y escuelas quedan de 1 a 3 pisos (iglesias y universidades aparte)
      if (!hooked && !b.r && b.k !== 'ch' && b.k !== 'un' && b.h > 10.6 && !b.lowDone) {
        b.lowDone = 1;
        if (!tallAllowed(cx, cz, this.sectors ? this.sectors.at(cx, cz) : null)) {
          let ar = 0;
          for (let i = 0; i < n; i++) { const j = (i + 1) % n; ar += b.p[i * 2] * b.p[j * 2 + 1] - b.p[j * 2] * b.p[i * 2 + 1]; }
          b.h = lowRiseHeight(b.h, cx, cz, Math.abs(ar) / 2);
        }
      }
      let base = 0, top = b.h;
      if (hilly) {
        let mn = Infinity;
        for (let i = 0; i < b.p.length; i += 2) mn = Math.min(mn, heightAt(b.p[i], b.p[i + 1]));
        base = mn - 0.4;
        top = heightAt(cx, cz) + b.h;
      }
      if (!hooked) {
        if (b.r) addPrism(builds, b.p, base + b.h - 0.7, base + b.h, '#d8d8d2', b.rc, { windows: false });
        else if (b.k === 'ch' && addChurch(builds, b, base, cx, cz)) { /* iglesia */ }
        else if (b.k === 'un' || b.k === 'sc') {
          addPrism(builds, b.p, base, top, b.c, b.rc, { windows: true });
          addInstitution(builds, b, base, top);
        } else if (b.h < 16 && Math.hypot(cx - PENAS.x, cz - PENAS.z) < PENAS.r) {
          addPrism(builds, b.p, base, top, b.c, b.rc, { windows: true });
          addColonial(builds, b, base, top, cx, cz);
        } else {
          // fachada con estilo según el barrio y la altura: ventanas, balcones, locales y azotea
          const sec = this.sectors ? this.sectors.at(cx, cz) : null;
          // las casas de las laderas (pipeline/build-laderas.mjs) son de barrio popular aunque el sector sea del
          // centro (Santa Ana, el Carmen): bloque pintado de colores o sin enlucir y techo de zinc
          const zone = b.lad ? 'popular' : zoneOf(sec);
          const look = lookFor(b, top - base, cx, cz, zone, !!b.s, b.lad ? 'popular' : tierOf(sec, cx, cz, zone));
          const road = () => { const e = nearestEdge(cx, cz, 60, (e) => e.drive); if (!e) return null; const q = distToEdge(e, cx, cz); return { x: q.px, z: q.pz }; };
          addFacadeBuilding(builds, roofs, b, base, top, cx, cz, look, this.facadeQ, road);
          if (b.s) addStorefront(builds, b, base, cx, cz);
          gen.push({ b, base, top, cx, cz });
        }
      }
      if (!b.r && !noSolid) {
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          this.addSeg(ch.segs, b.p[i * 2], b.p[i * 2 + 1], b.p[j * 2], b.p[j * 2 + 1]);
        }
        ch.solid.push({ p: b.p, x0: bx0, x1: bx1, z0: bz0, z1: bz1 });
      }
    }

    const add = (b, mat, shadow, walk) => {
      if (b.empty) return;
      const m = new THREE.Mesh(b.build(), mat);
      m.receiveShadow = true;
      if (shadow) m.castShadow = true;
      m.matrixAutoUpdate = false;
      if (walk) m.userData.walk = true; // se pisa: suelo.js lee su altura para los pies del protagonista
      group.add(m);
    };
    // estaciones de la Metrovía que tocan este pedazo: ahí no van postes, basureros ni palmeras del parterre
    const metroAqui = (this.metroStops || []).filter((s) => !s.nm && s.x > x0 - 45 && s.x < x1 + 45 && s.z > z0 - 45 && s.z < z1 + 45);
    // --- faroles de las calles: postes en el piso, focos que brillan y charcos de luz ---
    const bulbs = new Builder(), pools = new Builder();
    for (const h of this.chunkHooks) h(d, group, { x0, z0, x1, z1, flat, bulbs, hfn, gen, key: ch.key, tapa: (x, z, h) => this.tapa(x, z, h), enEstacion: (x, z, m) => enEstacion(metroAqui, x, z, m), isFree: (x, z) => !this.isExcluded(x, z) && !enEstacion(metroAqui, x, z, 1.3) && !enPuesto(x, z) });
    addStreetLamps(ground, flat, bulbs, pools, hfn, x0, z0, x1, z1, (x, z) => enEstacion(metroAqui, x, z, 0.4) || this.tapa(x, z, 9.5) || enPuesto(x, z), plano);
    // --- aceras con bordillo, líneas pintadas, semáforos, paradas de bus y basureros (streets.js) ---
    const marks = new Builder(), sem = new Builder();
    const detalle = addStreetDetail(ground, {
      plano, flat, marks, sem, bulbs, pools, hfn, box: { x0, z0, x1, z1 }, tier: this.facadeQ,
      metro: this.metroStops, isFree: (x, z) => !this.isExcluded(x, z) && !enEstacion(metroAqui, x, z, 0.4) && !enPuesto(x, z),
    });
    // parches, tapas, grietas, baches y frenazos pintados sobre el asfalto (asfalto.js)
    if (asfaltoOn) {
      const m = mallaAsfalto({
        plano, cruces: detalle.cruces, paradas: detalle.paradas, hfn, calidad: this.facadeQ,
        nivel: (x, z) => { const s = this.sectors ? this.sectors.at(x, z) : null, zona = zoneOf(s); return { zona, tier: tierOf(s, x, z, zona) }; },
        libre: (x, z) => !this.isExcluded(x, z) && !enEstacion(metroAqui, x, z, 1.3),
      });
      if (m) group.add(m);
    }
    if (!marks.empty) { const m = new THREE.Mesh(marks.build(), asfaltoOn ? pinturaGastada(markMaterial()) : markMaterial()); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
    if (!sem.empty) { const m = semMesh(sem); m.castShadow = true; group.add(m); }
    // --- parterres de las avenidas divididas: bordillo, césped y postes dobles al centro ---
    const medPalms = [], medTrees = [];
    if (d.medians) for (const m of d.medians) addMedian(flat, bulbs, pools, m, hfn, x0, z0, x1, z1, medPalms, medTrees, metroAqui, (x, z, h) => this.tapa(x, z, h));
    // --- puentes sobre el agua: vigas de borde, baranda (sólida), pilas y faroles ---
    for (const r of ground) if (r.b && (DRIVE.has(r.t) || r.pb)) this.addBridgeDeck(r, ch, flat, bulbs, pools, ground);
    if (!bulbs.empty) { const m = new THREE.Mesh(bulbs.build(), glowMat); m.matrixAutoUpdate = false; group.add(m); }
    if (!pools.empty) { const m = new THREE.Mesh(pools.build(), poolMat); m.matrixAutoUpdate = false; m.renderOrder = 2; group.add(m); }

    if (tierra.length) { const m = mallaTierra(tierra, { plano, hfn, flat, calidad: this.facadeQ, libre: (x, z) => !this.isExcluded(x, z) }); if (m) group.add(m); }
    if (d.mg) mangroveGround(flat, d.mg, x0, z0, (x, z) => this.isExcluded(x, z), hfn || (() => 0));
    // hojarasca del bosque de los cerros donde el cuadro es plano (en los cerros ya va en el color del suelo)
    if (!hilly && !drapedAreas.length) this.bosque.ground(flat, ch.key, x0, z0, (x, z) => this.isExcluded(x, z));
    add(flat, this.mat.flat, false, true);
    add(roads, this.mat.road, false, true);
    add(paving, pavingMaterial(), false, true);
    add(steps, this.mat.steps, false, true);
    add(builds, this.mat.build, true);
    add(roofs, this.roofMat);

    // --- árboles: cada especie en su calle, parque o barrio (trees.js) ---
    this.forest.plant(this, ch, d, { x0, z0, x1, z1 }, medPalms, medTrees);
    this.bosque.plant(this, ch);
    // manglar de las orillas: mangle con raíces en el agua y, en la orilla natural, árboles altos detrás
    const mg = this.mangrove.get(ch.key);
    const forest = d.mg ? mangroveForest(d.mg, x0, z0, this.facadeQ ?? 2) : null;
    if ((mg && mg.length) || forest) {
      const S = MANGROVE_STRIDE, low = this.facadeQ < 1;
      const lists = [[], [], []];
      // el bosque de manglar (máscara del chunk, pipeline/trinitaria.mjs): fuera de calles y de los lugares hechos a mano
      const ex = forest ? this.exclusions.filter((e) => e.x + e.r > x0 - 6 && e.x - e.r < x1 + 6 && e.z + e.r > z0 - 6 && e.z - e.r < z1 + 6) : null;
      if (forest) for (let k = 0; k < forest.length; k += 4) {
        const x = forest[k], z = forest[k + 1], t = forest[k + 2], h = forest[k + 3];
        if (ex.some((e) => Math.hypot(x - e.x, z - e.z) < e.r) || nearRoad(x, z, 5)) continue;
        lists[t].push(x, heightAt(x, z), z, h + 1); // h ≥ 1: del bosque, más grande
      }
      if (mg) for (let k = 0; k < mg.length; k += S) {
        const x = mg[k], z = mg[k + 1], t = mg[k + 2], wet = mg[k + 3], h = mg[k + 4];
        if (!wet) {
          // en tierra: nada en calidad baja, ni encima de calles ni de los lugares hechos a mano
          if (low || this.isExcluded(x, z) || nearRoad(x, z, 4)) continue;
        } else if ((low && h > 0.6) || nearRoad(x, z, 2)) continue; // tampoco en la calle que va pegada a la orilla
        lists[t].push(x, wet ? 0 : heightAt(x, z), z, h);
      }
      const tint = new THREE.Color();
      lists.forEach((l, t) => {
        const n = l.length / 4;
        if (!n) return;
        const im = new THREE.InstancedMesh(this.mangroveGeos[t], this.mat.tree, n);
        for (let i = 0; i < n; i++) {
          const x = l[i * 4], y = l[i * 4 + 1], z = l[i * 4 + 2], big = l[i * 4 + 3] >= 1, h = l[i * 4 + 3] % 1;
          const sc = ((t === 1 ? 0.85 : 0.75) + h * 0.5) * (big ? 1.55 : 1);
          im.setMatrixAt(i, M(x, y, z, sc, sc * (0.85 + ((h * 7.1) % 1) * 0.35), sc, h * 37));
          im.setColorAt(i, tint.copy(MANGLE_TINT[Math.floor(h * 97) % MANGLE_TINT.length]));
        }
        im.castShadow = this.facadeQ >= 1;
        im.computeBoundingSphere();
        group.add(im);
      });
    }

    this.scene.add(group);
    ch.group = group;
    ch.state = 'built';
    ch.hilly = hilly;
  }
}

// partes de un lado [0,1] que quedan fuera de las aberturas
// parte [t0,t1] de un borde en tramos 'urb' (malecón), 'nat' (orilla natural) y 'seam' (entre dos aguas)
function shorePieces(t0, t1, nat, seam) {
  if (!nat && !seam) return [[t0, t1, 'urb']];
  const cuts = new Set([t0, t1]);
  for (const l of [nat, seam]) if (l) for (const [a, b] of l) { if (a > t0 && a < t1) cuts.add(a); if (b > t0 && b < t1) cuts.add(b); }
  const ts = [...cuts].sort((a, b) => a - b);
  const out = [];
  const inside = (l, t) => l && l.some(([a, b]) => t >= a && t <= b);
  for (let k = 0; k + 1 < ts.length; k++) {
    const a = ts[k], b = ts[k + 1];
    if (b - a < 1e-5) continue;
    const m = (a + b) / 2;
    const kind = inside(seam, m) ? 'seam' : inside(nat, m) ? 'nat' : 'urb';
    const last = out[out.length - 1];
    if (last && last[2] === kind && Math.abs(last[1] - a) < 1e-6) last[1] = b; else out.push([a, b, kind]);
  }
  return out;
}
// ¿hay una calle o vereda a menos de m metros de su borde?
function nearRoad(x, z, m) {
  for (const e of edgesNear(x, z, m + 12)) if (distToEdge(e, x, z).d < m + (e.w || 6) / 2) return true;
  return false;
}
function lerpN(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }

function edgePieces(gaps) {
  if (!gaps) return [[0, 1]];
  const out = [];
  let t = 0;
  for (const [a, b] of gaps.slice().sort((p, q) => p[0] - q[0])) {
    if (a > t + 1e-4) out.push([t, a]);
    t = Math.max(t, b);
  }
  if (t < 1 - 1e-4) out.push([t, 1]);
  return out;
}

export function pointInFlat(x, z, p) {
  let inside = false;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
// ¿más ancha que 300 m? (con el radio de carga, de ahí en adelante el cuadro principal puede no estar cargado)
function areaIsWide(p) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  return x1 - x0 > 300 || z1 - z0 > 300;
}
function areaTouchesHill(p) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  return hillsNear(x0, z0, x1, z1);
}
function addPierSides(b, p) {
  const n = p.length / 2;
  const c = new THREE.Color('#7d6448');
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.1) continue;
    b.addGeometry(PRIM.box, M((ax + bx) / 2, 0.15, (az + bz) / 2, len, 0.4, 0.2, Math.atan2(-(bz - az), bx - ax)), c);
  }
}

// casas de Las Peñas: techo de teja a cuatro aguas, cornisa y balcón de madera hacia la calle
function addColonial(b, bld, base, top, cx, cz) {
  const obb = orientedBox(bld.p);
  const n = bld.p.length / 2;
  // solo footprints casi rectangulares (los generados lo son)
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += bld.p[i * 2] * bld.p[j * 2 + 1] - bld.p[j * 2] * bld.p[i * 2 + 1]; }
  if (Math.abs(area / 2) < obb.L * obb.Wd * 0.8 || obb.L > 30) return;
  const hs = hash2(cx, cz);
  const ry = -obb.angle;
  const roofH = 1.6 + hs * 1.2;
  b.addGeometry(PRIM.box, M(obb.cx, top - 0.25, obb.cz, obb.L + 0.6, 0.35, obb.Wd + 0.6, ry), '#f2ede2');
  b.addGeometry(HIP, M(obb.cx, top + roofH / 2, obb.cz, obb.L + 0.9, roofH, obb.Wd + 0.9, ry), TEJA[Math.floor(hs * TEJA.length)]);
  // el balcón va en el lado largo más cercano a una calle
  const e = nearestEdge(cx, cz, 40, () => true);
  const vx = -obb.uz, vz = obb.ux; // normal del lado largo
  let side = 1;
  if (e) {
    const mx = (e.a.x + e.b.x) / 2 - cx, mz = (e.a.z + e.b.z) / 2 - cz;
    side = mx * vx + mz * vz >= 0 ? 1 : -1;
  }
  if (top - base < 6.5) return; // casas de un piso: sin balcón
  const off = obb.Wd / 2 + 0.5;
  const bx = obb.cx + vx * side * off, bz = obb.cz + vz * side * off;
  const y = base + 3.6;
  const col = BALCON[Math.floor(hash2(cz, cx) * BALCON.length)];
  const len = obb.L * 0.82;
  b.addGeometry(PRIM.box, M(bx, y, bz, len, 0.18, 1.0, ry), '#8a6a4a');
  b.addGeometry(PRIM.box, M(bx + vx * side * 0.48, y + 0.5, bz + vz * side * 0.48, len, 0.08, 0.06, ry), col);
  b.addGeometry(PRIM.box, M(bx + vx * side * 0.48, y + 0.25, bz + vz * side * 0.48, len, 0.5, 0.03, ry), col);
  // tejadillo sobre el balcón
  b.addGeometry(PRIM.box, M(bx + vx * side * 0.1, y + 2.5, bz + vz * side * 0.1, len + 0.3, 0.12, 1.3, ry, side * 0.18), TEJA[Math.floor(hs * 7) % TEJA.length]);
}

// parterre: p = [x, z, ancho, ...] por puntos (el ancho cambia a lo largo de la avenida)
// s / e: el tramo empieza / termina en una punta (el corte de un cruce o el final del parterre)
const MED_H = 0.24;
const MED_COL = { grass: new THREE.Color('#78a85a'), grassDark: new THREE.Color('#6a9a4f'), conc: new THREE.Color('#cfc8b8'), curb: new THREE.Color('#e4e0d6'), yellow: new THREE.Color('#e7bd2c'), black: new THREE.Color('#2e2f31') };
const MED_STEP = 34;
function addMedian(flat, bulbs, pools, m, hfn, x0, z0, x1, z1, palms, trees, metro, tapa) {
  const p = m.p, n = p.length / 3;
  if (n < 2) return;
  // normales de cada punto (promedio de los tramos vecinos)
  const L = [0];
  for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2]));
  const total = L[n - 1];
  const nrm = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = p[b * 3] - p[a * 3], tz = p[b * 3 + 1] - p[a * 3 + 1];
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    nrm.push([-tz, tx]);
  }
  const Y = (x, z) => (hfn ? hfn(x, z) : 0);
  // tapa: el borde de concreto (0,35 m) y el centro con césped si hay espacio
  const edge = (i, side, inset) => {
    const w = Math.max(0.2, p[i * 3 + 2] / 2 - inset);
    return [p[i * 3] + nrm[i][0] * w * side, p[i * 3 + 1] + nrm[i][1] * w * side];
  };
  const strip = (inA, inB, colFn) => {
    const base = flat.count;
    for (let i = 0; i < n; i++) {
      const c = colFn(i);
      const [lx, lz] = edge(i, 1, inA), [rx, rz] = edge(i, -1, inA);
      const [lx2, lz2] = edge(i, 1, inB), [rx2, rz2] = edge(i, -1, inB);
      flat.vert(lx, Y(lx, lz) + MED_H, lz, 0, 1, 0, c); flat.vert(lx2, Y(lx2, lz2) + MED_H + 0.005, lz2, 0, 1, 0, c);
      flat.vert(rx2, Y(rx2, rz2) + MED_H + 0.005, rz2, 0, 1, 0, c); flat.vert(rx, Y(rx, rz) + MED_H, rz, 0, 1, 0, c);
    }
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 4, b = a + 4;
      // franja izquierda (lx→lx2) y derecha (rx2→rx), normal hacia arriba
      flat.idx.push(a, b, a + 1, a + 1, b, b + 1);
      flat.idx.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3);
      flat.idx.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
  };
  const ws = Array.from({ length: n }, (_, i) => p[i * 3 + 2]).sort((a, b) => a - b);
  const wMin = ws[n >> 1]; // ancho típico del tramo (las puntas pueden ser más finas)
  const grassy = wMin >= 1.8;
  strip(0, grassy ? 0.35 : 0, (i) => (grassy ? (hash2(p[i * 3], p[i * 3 + 1]) < 0.5 ? MED_COL.grass : MED_COL.grassDark) : MED_COL.conc));
  if (grassy) {
    // el borde de concreto se dibuja aparte (sin el césped encima)
    const base = flat.count;
    for (let i = 0; i < n; i++) for (const side of [1, -1]) {
      const [ax, az] = edge(i, side, 0), [bx, bz] = edge(i, side, 0.35);
      flat.vert(ax, Y(ax, az) + MED_H + 0.008, az, 0, 1, 0, MED_COL.curb);
      flat.vert(bx, Y(bx, bz) + MED_H + 0.008, bz, 0, 1, 0, MED_COL.curb);
    }
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 4, b = a + 4;
      flat.idx.push(a, b, a + 1, a + 1, b, b + 1); // izquierda
      flat.idx.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3); // derecha
    }
  }
  // costados del bordillo: pintados de amarillo y negro cerca de las puntas
  const nose = 7;
  for (const side of [1, -1]) {
    for (let i = 0; i < n - 1; i++) {
      const segL = L[i + 1] - L[i];
      const k = Math.max(1, Math.ceil(segL / 1.2));
      for (let q = 0; q < k; q++) {
        const f0 = q / k, f1 = (q + 1) / k;
        const u = L[i] + segL * (f0 + f1) / 2;
        const nearNose = (m.s && u < nose) || (m.e && total - u < nose);
        const c = nearNose ? (Math.floor(u / 1.2) % 2 ? MED_COL.black : MED_COL.yellow) : MED_COL.curb;
        const A = edge(i, side, 0), B = edge(i + 1, side, 0);
        const ax = A[0] + (B[0] - A[0]) * f0, az = A[1] + (B[1] - A[1]) * f0, bx = A[0] + (B[0] - A[0]) * f1, bz = A[1] + (B[1] - A[1]) * f1;
        const nx = nrm[i][0] * side, nz = nrm[i][1] * side;
        const ya = Y(ax, az), yb = Y(bx, bz);
        const i0 = flat.vert(ax, ya, az, nx, 0, nz, c), i1 = flat.vert(bx, yb, bz, nx, 0, nz, c);
        const i2 = flat.vert(bx, yb + MED_H, bz, nx, 0, nz, c), i3 = flat.vert(ax, ya + MED_H, az, nx, 0, nz, c);
        if (side > 0) flat.idx.push(i0, i1, i2, i0, i2, i3); else flat.idx.push(i0, i3, i2, i0, i2, i1);
      }
    }
  }
  // puntas: cara de cierre pintada
  for (const [flag, i, dir] of [[m.s, 0, -1], [m.e, n - 1, 1]]) {
    if (!flag) continue;
    const [lx, lz] = edge(i, 1, 0), [rx, rz] = edge(i, -1, 0);
    const tx = nrm[i][1] * dir, tz = -nrm[i][0] * dir; // tangente hacia afuera
    const yl = Y(lx, lz), yr = Y(rx, rz);
    const i0 = flat.vert(lx, yl, lz, tx, 0, tz, MED_COL.yellow), i1 = flat.vert(rx, yr, rz, tx, 0, tz, MED_COL.yellow);
    const i2 = flat.vert(rx, yr + MED_H, rz, tx, 0, tz, MED_COL.yellow), i3 = flat.vert(lx, yl + MED_H, lz, tx, 0, tz, MED_COL.yellow);
    flat.idx.push(i0, i1, i2, i0, i2, i3, i0, i2, i1, i0, i3, i2);
  }
  // punto, ancho y normal a una distancia u del inicio
  const at = (u) => {
    let i = 1;
    while (i < n - 1 && L[i] < u) i++;
    const f = (u - L[i - 1]) / ((L[i] - L[i - 1]) || 1);
    return [p[i * 3 - 3] + (p[i * 3] - p[i * 3 - 3]) * f, p[i * 3 - 2] + (p[i * 3 + 1] - p[i * 3 - 2]) * f, p[i * 3 - 1] + (p[i * 3 + 2] - p[i * 3 - 1]) * f, nrm[i]];
  };
  const inside = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
  // palmeras entre poste y poste; en los parterres anchos, además dos filas de árboles
  const lamp0 = MED_STEP * 0.5 + hash2(p[0], p[1]) * 8;
  if (wMin >= 2.2) {
    for (let u = 4; u < total - 4; u += MED_STEP / 3) {
      const ph = (((u - lamp0) % MED_STEP) + MED_STEP) % MED_STEP;
      if (ph < 3.5 || ph > MED_STEP - 3.5) continue;
      const [x, z, w, [nx, nz]] = at(u);
      if (!inside(x, z) || w < 2.2 || enEstacion(metro, x, z, 1.6) || tapa(x, z, 12)) continue;
      palms.push(x, z);
      if (w >= 7) for (const sd of [1, -1]) {
        const v = w / 4 + 0.5, tx = x + nx * v * sd, tz = z + nz * v * sd;
        if (hash2(tx, tz) < 0.75 && !enEstacion(metro, tx, tz, 1.8) && !tapa(tx, tz, 12)) trees.push(tx, tz);
      }
    }
  }
  // postes de doble brazo al centro del parterre: poste delgado de ~8 m y dos brazos cortos con una leve subida,
  // cada uno con su lámpara pequeña sobre su calzada (antes una barra cruzada que en las calles en diagonal se
  // volvía una losa cuadrada enorme)
  if (wMin < 1.2) return;
  for (let u = lamp0; u < total - 3; u += MED_STEP) {
    const [px, pz, w, [nx, nz]] = at(u);
    if (!inside(px, pz) || enEstacion(metro, px, pz, 0.5) || tapa(px, pz, 9.5)) continue;
    const gy = Y(px, pz) + MED_H, H = 8.2, A = Math.min(2.8, Math.max(1.6, w / 2 + 1.3));
    flat.addGeometry(PRIM.box, M(px, gy + 0.3, pz, 0.34, 0.6, 0.34), '#4a4f55');
    flat.addGeometry(MED_POLE, M(px, gy + H / 2, pz, 1, H, 1), '#6f757b');
    for (const sd of [1, -1]) {
      const dx = nx * sd, dz = nz * sd, ry = Math.atan2(dx, dz);
      flat.addGeometry(PRIM.box, M(px + dx * A / 2, gy + H + 0.12, pz + dz * A / 2, 0.08, 0.08, A, ry, -0.12), '#6f757b');
      const lx = px + dx * (A + 0.2), lz = pz + dz * (A + 0.2);
      flat.addGeometry(PRIM.box, M(lx, gy + H + 0.26, lz, 0.38, 0.12, 0.72, ry), '#5f656b');
      bulbs.addGeometry(PRIM.box, M(lx, gy + H + 0.19, lz, 0.3, 0.03, 0.56, ry), '#fff2c8');
      pools.addGeometry(_poolQuad, M(lx, gy - MED_H + 0.24, lz, 13, 1, 13), '#ffffff', true);
      pools.addGeometry(_poolQuad, M(lx, gy + H + 0.34, lz, 1.3, 1, 1.3), '#ffffff', true);
    }
  }
}
const MED_POLE = new THREE.CylinderGeometry(0.08, 0.13, 1, 6);
const _poolQuad = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();

// línea paralela a una polilínea, a una distancia d (positiva hacia la izquierda)
function offsetLine(p, d) {
  const out = [];
  const n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const dx = p[b * 2] - p[a * 2], dz = p[b * 2 + 1] - p[a * 2 + 1];
    const l = Math.hypot(dx, dz) || 1;
    out.push(p[i * 2] - (dz / l) * d, p[i * 2 + 1] + (dx / l) * d);
  }
  return out;
}

// locales de la Víctor Emilio Estrada: toldo de color y letrero hacia la calle
const TOLDO = ['#d1495b', '#00798c', '#edae49', '#30638e', '#3bb273', '#7768ae', '#f78154', '#2b2d42'];
function addStorefront(b, bld, base, cx, cz) {
  const obb = orientedBox(bld.p);
  if (obb.L > 40) return;
  const e = nearestEdge(cx, cz, 40, (e) => e.drive);
  // el frente es el lado (de los cuatro) que mira a la calle
  let ux = obb.ux, uz = obb.uz, half = obb.Wd / 2, span = obb.L;
  const vx = -obb.uz, vz = obb.ux;
  let fx = vx, fz = vz;
  if (e) {
    const mx = (e.a.x + e.b.x) / 2 - cx, mz = (e.a.z + e.b.z) / 2 - cz;
    const along = mx * obb.ux + mz * obb.uz, across = mx * vx + mz * vz;
    if (Math.abs(along) / obb.L > Math.abs(across) / obb.Wd) { fx = obb.ux * Math.sign(along); fz = obb.uz * Math.sign(along); half = obb.L / 2; span = obb.Wd; ux = vx; uz = vz; }
    else { fx = vx * Math.sign(across || 1); fz = vz * Math.sign(across || 1); }
  }
  const h = hash2(cx, cz);
  const ry = -Math.atan2(uz, ux);
  const col = TOLDO[Math.floor(h * TOLDO.length)];
  const ax = obb.cx + fx * (half + 0.8), az = obb.cz + fz * (half + 0.8);
  b.addGeometry(PRIM.box, M(ax, base + 3.1, az, span * 0.86, 0.14, 1.7, ry), col);
  b.addGeometry(PRIM.box, M(ax + fx * 0.8, base + 2.85, az + fz * 0.8, span * 0.86, 0.5, 0.08, ry), col);
  // letrero sobre el toldo
  b.addGeometry(PRIM.box, M(obb.cx + fx * (half + 0.12), base + 3.9, obb.cz + fz * (half + 0.12), span * 0.6, 0.9, 0.12, ry), h > 0.5 ? '#fdf6e3' : '#222831');
}

export { COL };
