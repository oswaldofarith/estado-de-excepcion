// Fachadas y techos con detalle, sin costo extra de llamadas de dibujo.
//
// Todo sale de un atlas de 1024×1024 dibujado al arrancar (canvas): 8 estilos de fachada, 4 plantas
// bajas (locales con lanfor, vitrinas, casas con rejas y soportales del centro), 4 techos (losa, zinc,
// baldosa, impermeabilizante) y 4 vallas publicitarias inventadas. Cada pared lleva en su coordenada u
// qué estilo y qué planta baja usa, así que una sola malla por chunk dibuja todos los edificios.
//
// Mapa del atlas (pixeles, origen arriba a la izquierda):
//   y 0–511   fachadas: 8 cuadros de 256×256 (4×4 vanos de 3,6 m × 3,2 m)
//   y 512–639 plantas bajas: 4 cuadros de 256×128 (4 vanos de 3,6 m × 3,6 m)
//   y 640–895 techos: 4 cuadros de 256×256 (16 m × 16 m)
//   y 896–1023 vallas: 4 cuadros de 256×128
// Segunda textura con lo que brilla de noche (rgb) y lo que refleja el cielo (alfa).
// El alfa de la primera dice cuánto se tiñe cada pixel con el color del edificio (pared sí, vidrio y
// letreros no), para que el mismo atlas sirva para un edificio crema del centro o uno turquesa del Guasmo.
import * as THREE from 'three';
import { PRIM, M, SOLID_UV, triangulateFlat } from './geom.js';

const A = 1024;
export const FLOOR = 3.2, BAY = 3.6, GROUND_H = 3.6, TILE_W = 14.4, TILE_H = 12.8;
const STRIDE = 200; // u = (k+1)·200 + posición en cuadros; k = estilo + 8·planta baja

// ---------- colores por barrio ----------
const PIPE_PALETTE = new Set(['#e9e4d8', '#f1ede4', '#d9d4c7', '#c9c6bd', '#efe3c2', '#dfe7ec', '#e8d3c3', '#cfd8d2', '#f3efe9', '#bfc4c9', '#e6dccb', '#d4cbbb']);
const GLASS = new Set(['#7fa6bf', '#5f8aa6', '#9cb8c9', '#6d93a8', '#a9c3cf', '#4f7790', '#8fb1b8']);
const PAL = {
  // centro: crema, ocre, salmón y arena, como los edificios viejos de la 9 de Octubre y la Rocafuerte
  centro: ['#e8d9b5', '#f0e2c4', '#e5c9a8', '#dcbf9f', '#efe6d2', '#d8d2c4', '#cfd9d6', '#f2d6b3', '#e7cfc4', '#d9c79f', '#f3e9d6', '#c9d3cf'],
  // ciudadelas del norte y urbanizaciones: blancos y pasteles claros
  norte: ['#f4f1ea', '#ece6da', '#f1ead8', '#e4e9ec', '#efe2d4', '#e8ece3', '#f5efe2', '#dcdcd6', '#f2e4d0', '#e2e6dc'],
  // barrios populares: casas pintadas de colores vivos y bloque sin enlucir
  popular: ['#5fb8c9', '#f2a65a', '#e86f8c', '#8cc66a', '#f4d35e', '#6c9bd2', '#e45d4f', '#b58ad6', '#57c4a3', '#f7b2bd', '#c9c5bd', '#bdb7ae', '#7fd1c7', '#ffb870'],
  torres: ['#eef0f0', '#e3e6e8', '#d9dde0', '#f2efe8', '#cfd6db', '#e8e4dc'],
};
const RE_CENTRO = /^Centro$|^Centro Sur$|Las Peñas|Cerro Santa Ana|Cerro del Carmen|Del Astillero|Orellana|Barrio Garay|Barrio Centenario|Barrio del Maestro|Barrio las Vegas|Barrio Cuba|^Cuba$|Puerto Lisa|Bellavista$/;
const RE_POP = /Guasmo|Suburbio|Floresta|Trinitaria|Batall[oó]n|Cristo del Consuelo|Basti[oó]n|Fort[ií]n|Prosperina|Mapasingue|Cooperativa|Precoop|Pre Cooperativa|Socio Vivienda|Pascuales|Fertisa|Pradera|Los Esteros|Febres Cordero|Monte Sina|Mucho Lote|Valerio Estacio|Roldós|Paquisha|Malvinas|Bananeros|Cisne|La Chala|Letamendi|García Moreno|Abel Gilbert|Pedregal|Cueva del Lobo|Mogoll[oó]n|Jacobito|Juan Montalvo|Esmeraldas Libre|Isla|Nueva Frontera|Paracaidistas|Voluntad de Dios|Unidos por la Paz|Juan Pendola|Jaime Nebot|Francisco Jacome|Patria y Libertad|Pie de Lucha|Fortaleza|Caracol|Cóndor|El Salitral|San Eduardo|Mi casa/i;
const RE_NORTE = /Urdesa|Kennedy|Garzota|Alborada|Sauces|Samanes|Ceibos|Miraflores|Atarazana|Bolivariana|Vergeles|Orquídeas|Guayacanes|Puerto Azul|Ciudad del Río|Puerto Santa Ana|Colinas|Simón Bolívar|Santa Leonor|Ciudadela|Villa Club|Metrópolis|La Joya|Romareda|Entre Ríos|Puntilla|Castellana|FAE|IETEL|Huancavilca|Acacias|Saiba|Vernaza|Adace|Ferroviaria|Paraíso|Los Rosales|Mirador|Las Américas|Brisas|Acuarela|Bosques|Lomas de Urdesa|Rioja|Villa Italia|Mocolí|Parque|Jardines|Plaza|Condado|Laguna|Lago|Río/i;
const zoneCache = new Map();
export function zoneOf(name) {
  if (!name) return 'mixto';
  let z = zoneCache.get(name);
  if (z) return z;
  z = RE_CENTRO.test(name) ? 'centro' : RE_POP.test(name) ? 'popular' : RE_NORTE.test(name) ? 'norte' : 'mixto';
  zoneCache.set(name, z);
  return z;
}

// ---------- nivel del barrio para los techos de las casas ----------
// alto: Samborondón, Los Ceibos y la Vía a la Costa (teja y steel panel); medio: Sauces, Samanes, Guayacanes,
// Alborada y las demás ciudadelas (fibrocemento y terrazas); popular: zinc.
const RE_ALTO = /Samborond|Puntilla|Entre R[ií]os|Ceibos|Santa Cecilia|Los Olivos|Olimpus|Las Cumbres|Lomas de Urdesa|Puerto Azul|Belohorizonte|Bosques de la Costa|Portofino|TerraNostra|Tarragona|Vilanova|Pedrables|Bonanova|Laguna Dorada|Castelago|Biblos|Matices|Casole|Volare|Mocol[ií]|Porto Vita|Porto Acqua|River Park|Plaza Madeira|Isla Sol|Lago Sol|Riona/i;
// Samborondón: la orilla este del Daule, de La Puntilla hasta Ciudad Celeste (Durán queda al sur, La Aurora al norte)
const inSamborondon = (x, z) => x > 900 && z > -14200 && z < -3300;
// Vía a la Costa: Puerto Azul, Belohorizonte, Portofino, Bosques de la Costa y TerraNostra
const inViaCosta = (x, z) => x < -9000 && z > -2600 && z < 300;
// La Aurora (Daule): Villa Italia y La Rioja, urbanizaciones cerradas de clase media (calles con nombres de ciudades)
const inLaAurora = (x, z) => x > -6300 && x < -4500 && z > -16200 && z < -14000;
// La Joya, Villa del Rey y sus vecinas de la Av. León Febres Cordero (Bali, El Condado, Vicrieel): clase media,
// salvo las de nombre en RE_ALTO (Plaza Madeira, Volare)
const inLaJoya = (x, z) => x > -5180 && x < -1050 && z > -19990 && z < -15000;
// Villa Club, Casa Laguna, Vistana y sus vecinas, de Natura a Casole (pipeline/villaclub.mjs): también clase media,
// salvo Matices y Casole
const inVillaClub = (x, z) => x > -2950 && x < 1500 && z > -18990 && z < -13900;
const tierCache = new Map();
export function tierOf(name, x, z, zone = zoneOf(name)) {
  if (zone === 'centro') return 'centro';
  if (zone === 'popular') return 'popular';
  if (inSamborondon(x, z) || inViaCosta(x, z)) return 'alto';
  if (inLaAurora(x, z)) return 'medio';
  if (inLaJoya(x, z)) return name && RE_ALTO.test(name) ? 'alto' : 'medio';
  if (inVillaClub(x, z)) return name && RE_ALTO.test(name) ? 'alto' : 'medio';
  if (!name) return 'mixto';
  let t = tierCache.get(name);
  if (!t) { t = RE_ALTO.test(name) ? 'alto' : zone === 'norte' ? 'medio' : 'mixto'; tierCache.set(name, t); }
  return t;
}

// techos (índice en el atlas): 0 losa, 1 zinc, 2 terraza con baldosa, 3 impermeabilizante, 4 steel panel,
// 5 teja, 6 fibrocemento, 7 steel panel tipo teja. De 4 en adelante van en la segunda textura (8 m por cuadro).
export const ROOF = { LOSA: 0, ZINC: 1, TERRAZA: 2, IMPERM: 3, STEEL: 4, TEJA: 5, FIBRO: 6, STEELTEJA: 7 };
const TEJA_COL = ['#48484d', '#4a4644', '#9e3a28', '#b0452e', '#8f3324', '#c9652f', '#d2763a', '#bf5a2a'];
const STEEL_COL = ['#9a3b2c', '#a8442f', '#4b5157', '#5d646b', '#8f979c', '#2f5a46', '#50555b'];
const STEELTEJA_COL = ['#8e3426', '#a13f2b', '#4a4644', '#6a2a22'];
const FIBRO_COL = ['#c9c8c1', '#bdbcb5', '#d2d0c8', '#b3b2ab', '#c4bfb4'];
const ZINC_COL = ['#b7bec2', '#a9b0b5', '#c3c7c8'];

const hash = (x, z, k = 0) => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453) % 1;
const pick = (arr, h) => arr[Math.min(arr.length - 1, Math.floor(h * arr.length))];
function ringArea(p) {
  let a = 0;
  for (let i = 0, n = p.length / 2; i < n; i++) { const j = (i + 1) % n; a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
  return a / 2;
}

// Elige estilo, planta baja, color y techo de un edificio genérico de OSM (o de los repartos generados)
export function lookFor(b, h, cx, cz, zone, isShop, tier) {
  if (!tier) tier = tierOf(null, cx, cz, zone);
  if (zone === 'mixto' && (tier === 'alto' || tier === 'medio')) zone = 'norte';
  const r = (k) => hash(cx, cz, k);
  let style, ground, roof, wall = b.c, roofCol = b.rc;
  const gen = PIPE_PALETTE.has(String(b.c).toLowerCase());
  const tall = h >= 30, glassy = GLASS.has(String(b.c).toLowerCase());
  if (tall) {
    style = glassy ? pick([3, 3, 2, 6], r(1)) : pick([1, 1, 2, 6, 0, 3], r(1));
    ground = h > 40 ? 1 : pick([1, 0, 3], r(2));
    roof = pick([3, 0, 0], r(3));
    if (gen) wall = pick(zone === 'centro' ? PAL.centro : PAL.torres, r(4));
  } else if (zone === 'centro') {
    style = pick([0, 5, 6, 2, 0, 5], r(1));
    ground = h < 5 ? 4 : pick([3, 3, 3, 0, 0, 1], r(2));
    roof = pick([0, 0, 2, 3], r(3));
    if (gen) wall = pick(PAL.centro, r(4));
  } else if (zone === 'popular') {
    style = h < 8 ? pick([4, 4, 4, 7, 0], r(1)) : pick([4, 7, 0, 1], r(1));
    ground = isShop || r(2) < 0.35 ? 0 : 2;
    roof = h < 10 && r(3) < 0.7 ? 1 : 0;
    if (gen) wall = pick(PAL.popular, r(4));
    if (style === 7) wall = pick(['#c9c5bd', '#bdb7ae', '#d3cec4'], r(5)); // bloque sin pintar
  } else if (zone === 'norte') {
    style = h < 8 ? pick([4, 0, 0, 1], r(1)) : pick([1, 0, 2, 1, 6], r(1));
    ground = isShop ? pick([1, 0], r(2)) : h < 5 ? 4 : pick([2, 2, 4], r(2));
    roof = pick([0, 2, 0, 3], r(3));
    if (gen) wall = pick(PAL.norte, r(4));
  } else {
    style = h < 8 ? pick([0, 4, 0, 1], r(1)) : pick([0, 1, 2, 6, 5], r(1));
    ground = isShop ? pick([0, 1], r(2)) : h < 5 ? 4 : pick([0, 2, 4, 3], r(2));
    roof = pick([0, 0, 2, 3, 1], r(3));
  }
  // casas unifamiliares (uno o dos pisos en un lote de casa): el techo sale del nivel del barrio
  let pitch = 0, house = false;
  if (!tall && !isShop && h <= 8.6 && b.p && b.p.length >= 6) {
    const A = Math.abs(ringArea(b.p));
    house = A >= 25 && A <= 420;
  }
  if (house && tier !== 'centro') {
    const t = r(13);
    if (tier === 'alto') {
      // teja (negra, roja o naranja) y steel panel, a cuatro aguas
      if (t < 0.45) { roof = ROOF.TEJA; roofCol = pick(TEJA_COL, r(14)); pitch = 0.42 + r(15) * 0.12; }
      else if (t < 0.86) { roof = ROOF.STEEL; roofCol = pick(STEEL_COL, r(14)); pitch = 0.24 + r(15) * 0.1; }
      else { roof = ROOF.STEELTEJA; roofCol = pick(STEELTEJA_COL, r(14)); pitch = 0.3 + r(15) * 0.1; }
    } else if (tier === 'medio') {
      // fibrocemento gris con poca caída, o terraza de losa con pretil
      if (t < 0.5) { roof = ROOF.FIBRO; roofCol = pick(FIBRO_COL, r(14)); pitch = 0.1 + r(15) * 0.05; }
      else if (t < 0.95) roof = pick([ROOF.LOSA, ROOF.TERRAZA, ROOF.LOSA, ROOF.TERRAZA, ROOF.IMPERM], r(14));
      else { roof = ROOF.STEEL; roofCol = pick(STEEL_COL, r(14)); pitch = 0.22; }
    } else if (tier === 'popular') {
      // zinc casi siempre; alguna casa de dos pisos con la losa a la vista
      roof = t < (h < 6 ? 0.92 : 0.78) ? ROOF.ZINC : ROOF.LOSA;
    } else {
      // barrios sin nivel claro: mezcla de medio y popular
      if (t < 0.3) { roof = ROOF.FIBRO; roofCol = pick(FIBRO_COL, r(14)); pitch = 0.1; }
      else if (t < 0.55) roof = ROOF.ZINC;
      else roof = pick([ROOF.LOSA, ROOF.TERRAZA, ROOF.LOSA], r(14));
    }
  }
  if (isShop && ground === 4) ground = 0;
  if (roof === 1) roofCol = r(6) < 0.3 ? '#a77a5c' : pick(ZINC_COL, r(7)); // zinc (algunos oxidados)
  return { style, ground, roof, wall, roofCol, pitch, house };
}

// ---------- atlas ----------
function rng(seed) { let k = seed; return () => ((k = (k * 16807) % 2147483647) / 2147483647); }

function makeAtlas() {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = A; return c.getContext('2d'); };
  const C = mk(), T = mk(), L = mk(), G = mk();
  C.fillStyle = '#ffffff'; C.fillRect(0, 0, A, A);
  T.fillStyle = '#ffffff'; T.fillRect(0, 0, A, A); // todo teñible salvo lo que se marque
  L.fillStyle = '#000000'; L.fillRect(0, 0, A, A);
  G.fillStyle = '#000000'; G.fillRect(0, 0, A, A);
  const R = rng(20261216);
  const LITC = ['#ffd890', '#ffe7b0', '#ffc878', '#f7f0d8', '#ffdca0', '#cfe3ff', '#ffe0b8'];
  const fill = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  // tinte: 1 = toma el color del edificio, 0 = conserva su color
  const tint = (v, x, y, w, h) => { const c = Math.round(v * 255); fill(T, `rgb(${c},${c},${c})`, x, y, w, h); };
  const shade = (a, x, y, w, h) => fill(C, `rgba(0,0,0,${a})`, x, y, w, h); // sombra sobre la pared (sigue teñible)
  const light = (a, x, y, w, h) => fill(C, `rgba(255,255,255,${a})`, x, y, w, h);
  const refl = (v, x, y, w, h) => { const c = Math.round(v * 255); fill(G, `rgb(${c},${c},${c})`, x, y, w, h); };
  // vidrio: oscuro abajo, más claro arriba (reflejo del cielo); se enciende al azar de noche
  const glass = (x, y, w, h, o = {}) => {
    const grd = C.createLinearGradient(0, y, 0, y + h);
    const base = o.col || '#41525f';
    grd.addColorStop(0, o.top || '#7b93a6'); grd.addColorStop(0.45, base); grd.addColorStop(1, o.bot || '#2a3640');
    C.fillStyle = grd; C.fillRect(x, y, w, h);
    tint(o.tint ?? 0, x, y, w, h);
    refl(o.refl ?? 0.6, x, y, w, h);
    const lit = o.lit ?? 0.42;
    if (R() < lit) {
      const col = LITC[Math.floor(R() * LITC.length)];
      L.globalAlpha = 0.55 + R() * 0.45;
      fill(L, col, x, y, w, h);
      L.globalAlpha = 1;
      // cortina o persiana a medio cerrar: parte de la ventana apagada
      if (R() < 0.35) fill(L, '#000', x, y, w, Math.floor(h * (0.25 + R() * 0.4)));
    }
    // cortinas visibles de día
    const cur = R();
    if (o.curtain !== false && cur < 0.3) {
      const cc = pick(['#d9cdb0', '#c9b79a', '#a8b8c8', '#e8e0d0', '#b98f7a'], R());
      fill(C, cc, x + 1, y + 1, Math.floor(w * (0.25 + R() * 0.2)), h - 2);
      fill(C, cc, x + w - 1 - Math.floor(w * (0.2 + R() * 0.2)), y + 1, Math.floor(w * 0.25), h - 2);
      refl(0.15, x, y, w, h);
    }
  };
  const frame = (x, y, w, h, col = '#ecebe6', t = 2) => {
    fill(C, col, x - t, y - t, w + 2 * t, t); fill(C, col, x - t, y + h, w + 2 * t, t);
    fill(C, col, x - t, y, t, h); fill(C, col, x + w, y, t, h);
    tint(0.35, x - t, y - t, w + 2 * t, h + 2 * t);
  };
  const acUnit = (x, y) => { // aire acondicionado de ventana o split, tan de Guayaquil
    fill(C, '#d6d8d6', x, y, 15, 10); tint(0, x, y, 15, 10);
    fill(C, '#9aa0a3', x + 2, y + 2, 11, 1); fill(C, '#9aa0a3', x + 2, y + 5, 11, 1); fill(C, '#9aa0a3', x + 2, y + 8, 11, 1);
    shade(0.25, x + 1, y + 10, 14, 3);
  };
  const noise = (x, y, w, h, n, a) => { for (let i = 0; i < n; i++) shade(a * R(), x + R() * w, y + R() * h, 1 + R() * 3, 1 + R() * 3); };

  const TILES = [];
  // 0 · clásico: ventana con marco, alféizar, cortinas y aires acondicionados
  TILES[0] = (ox, oy) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = ox + i * 64, y = oy + j * 64;
      glass(x + 14, y + 13, 36, 30);
      fill(C, '#3b474f', x + 31, y + 13, 2, 30); tint(0, x + 31, y + 13, 2, 30);
      frame(x + 14, y + 13, 36, 30);
      fill(C, '#e9e7e0', x + 11, y + 45, 42, 3); tint(0.4, x + 11, y + 45, 42, 3); shade(0.18, x + 12, y + 48, 40, 3);
      if (R() < 0.28) acUnit(x + 38, y + 50);
    }
    shade(0.08, ox, oy + 60, 256, 4); // línea de losa
    for (let j = 0; j < 4; j++) shade(0.1, ox, oy + j * 64 + 62, 256, 2);
  };
  // 1 · balcones: puertas de vidrio, losa del balcón, baranda y alguna planta
  TILES[1] = (ox, oy) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = ox + i * 64, y = oy + j * 64;
      glass(x + 8, y + 10, 48, 42, { top: '#8aa3b5' });
      for (const mx of [24, 40]) { fill(C, '#ddd', x + mx, y + 10, 2, 42); tint(0, x + mx, y + 10, 2, 42); }
      frame(x + 8, y + 10, 48, 42, '#e6e4de', 1);
      shade(0.22, x, y + 55, 64, 6); // sombra bajo la losa
      fill(C, '#eceae4', x, y + 50, 64, 5); tint(0.3, x, y + 50, 64, 5);
      // baranda
      const rc = R() < 0.5 ? '#2f3438' : '#e8e8e4';
      fill(C, rc, x, y + 36, 64, 2); tint(0, x, y + 36, 64, 2);
      for (let k = 2; k < 64; k += 5) { fill(C, rc, x + k, y + 38, 1, 12); tint(0, x + k, y + 38, 1, 12); }
      if (R() < 0.3) { fill(C, pick(['#4f8f3f', '#6aa84f', '#3d7a3a'], R()), x + 4 + R() * 40, y + 40, 10, 10); tint(0, x, y + 38, 64, 12); }
      shade(0.12, x + 62, y, 2, 64); // muro entre balcones
    }
  };
  // 2 · franjas: ventanas corridas (oficinas de los 70)
  TILES[2] = (ox, oy) => {
    for (let j = 0; j < 4; j++) {
      const y = oy + j * 64;
      for (let i = 0; i < 16; i++) glass(ox + i * 16 + 1, y + 14, 15, 28, { curtain: R() < 0.5, lit: 0.45, top: '#88a2b8', col: '#3d5262' });
      for (let i = 0; i <= 16; i++) { fill(C, '#cfd3d6', ox + i * 16 - 1, y + 14, 2, 28); tint(0.2, ox + i * 16 - 1, y + 14, 2, 28); }
      shade(0.25, ox, y + 42, 256, 3);
      light(0.25, ox, y + 10, 256, 3);
    }
  };
  // 3 · muro cortina de vidrio (torres): toma un poco el color del edificio y refleja el cielo
  TILES[3] = (ox, oy) => {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) {
      const x = ox + i * 32, y = oy + j * 64;
      const v = 0.85 + R() * 0.3;
      glass(x, y, 32, 58, { tint: 0.55, refl: 0.85, curtain: false, lit: 0.4, top: `rgb(${150 * v | 0},${180 * v | 0},${200 * v | 0})`, col: `rgb(${70 * v | 0},${95 * v | 0},${115 * v | 0})`, bot: '#26333d' });
      fill(C, '#2b3640', x, y + 58, 32, 6); tint(0.5, x, y + 58, 32, 6); refl(0.4, x, y + 58, 32, 6);
      fill(C, '#c8ced3', x, y, 1, 64); tint(0.2, x, y, 1, 64);
    }
  };
  // 4 · casa con rejas: ventana pequeña con rejas, alguna pared ciega y pintura gastada
  TILES[4] = (ox, oy) => {
    noise(ox, oy, 256, 256, 260, 0.12);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = ox + i * 64, y = oy + j * 64;
      if (R() < 0.22) continue;
      const w = 28 + Math.floor(R() * 8), h = 22;
      glass(x + 18, y + 16, w, h, { col: '#36414a', lit: 0.5 });
      const rc = pick(['#2b2b2b', '#3a3a3a', '#f0f0f0', '#244a7a'], R());
      for (let k = 0; k <= w; k += 5) { fill(C, rc, x + 18 + k, y + 14, 1, h + 4); tint(0, x + 18 + k, y + 14, 1, h + 4); }
      fill(C, rc, x + 16, y + 14, w + 4, 1); fill(C, rc, x + 16, y + 26, w + 4, 1); fill(C, rc, x + 16, y + 39, w + 4, 1);
      tint(0, x + 16, y + 14, w + 4, 1); tint(0, x + 16, y + 26, w + 4, 1); tint(0, x + 16, y + 39, w + 4, 1);
      shade(0.15, x + 16, y + 41, w + 4, 3);
      if (R() < 0.18) acUnit(x + 40, y + 44);
    }
    for (let j = 0; j < 4; j++) shade(0.08, ox, oy + j * 64 + 60, 256, 4);
  };
  // 5 · persianas de madera (casas viejas del centro)
  TILES[5] = (ox, oy) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = ox + i * 64, y = oy + j * 64;
      glass(x + 20, y + 8, 24, 44, { col: '#3a3530', top: '#6b6258', curtain: false });
      const sc = pick(['#3f6b4a', '#6b4a2f', '#2f5a7a', '#7a3b2e', '#e6e1d3', '#4a5a3a'], R());
      const open = R();
      const wl = open < 0.4 ? 12 : 4; // persianas abiertas o entornadas
      for (const sx of [x + 20 - wl + 2, x + 44 - 2]) {
        fill(C, sc, sx, y + 8, wl, 44); tint(0, sx, y + 8, wl, 44);
        for (let k = 0; k < 44; k += 3) shade(0.25, sx, y + 8 + k, wl, 1);
      }
      if (open >= 0.4) { fill(C, sc, x + 22, y + 8, 20, 44); tint(0, x + 22, y + 8, 20, 44); for (let k = 0; k < 44; k += 3) shade(0.25, x + 22, y + 8 + k, 20, 1); fill(L, '#000', x + 20, y + 8, 24, 44); }
      frame(x + 20, y + 8, 24, 44, '#f3efe6', 2);
      light(0.35, x + 14, y + 2, 36, 4); shade(0.15, x + 14, y + 6, 36, 2); // dintel
    }
    for (let j = 0; j < 4; j++) { light(0.3, ox, oy + j * 64 + 58, 256, 3); shade(0.12, ox, oy + j * 64 + 61, 256, 3); }
  };
  // 6 · parasoles verticales (modernismo de los 60 y 70)
  TILES[6] = (ox, oy) => {
    for (let j = 0; j < 4; j++) {
      const y = oy + j * 64;
      for (let i = 0; i < 16; i++) glass(ox + i * 16, y + 4, 16, 50, { curtain: R() < 0.4, col: '#384650' });
      for (let i = 0; i < 16; i++) {
        const x = ox + i * 16;
        fill(C, '#efeee9', x, y, 5, 56); tint(0.6, x, y, 5, 56); refl(0, x, y, 5, 56);
        shade(0.3, x + 5, y + 4, 3, 50);
      }
      fill(C, '#e9e7e1', ox, y + 54, 256, 10); tint(0.6, ox, y + 54, 256, 10); refl(0, ox, y + 54, 256, 10);
      shade(0.18, ox, y + 62, 256, 2);
    }
  };
  // 7 · bloque sin enlucir: ladrillos de cemento, columnas y huecos de ventana
  TILES[7] = (ox, oy) => {
    fill(C, '#c4c0b8', ox, oy, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      const off = (y / 8) % 2 ? 8 : 0;
      fill(C, '#a9a59d', ox, oy + y, 256, 1);
      for (let x = -off; x < 256; x += 16) fill(C, '#aaa69e', ox + x, oy + y, 1, 8);
      for (let x = -off; x < 256; x += 16) if (R() < 0.25) shade(0.06, ox + x + 1, oy + y + 1, 15, 7);
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = ox + i * 64, y = oy + j * 64;
      fill(C, '#d5d2cb', x, y, 6, 64); // columna
      fill(C, '#d0ccc4', x, y + 56, 64, 8); // viga
      if (R() < 0.75) {
        if (R() < 0.6) glass(x + 18, y + 16, 30, 24, { col: '#2e3438', curtain: false });
        else { fill(C, '#1d1f22', x + 18, y + 16, 30, 24); tint(0, x + 18, y + 16, 30, 24); if (R() < 0.4) { fill(C, '#3d6fb0', x + 18, y + 16, 30, 14); } }
      }
    }
    tint(0.25, ox, oy, 256, 256); // casi no toma color
  };

  // plantas bajas
  const SIGNS = ['#d1495b', '#00798c', '#edae49', '#30638e', '#3bb273', '#7768ae', '#f78154', '#e84a8a', '#ffd166', '#2b2d42', '#1a7f5a'];
  const signText = (x, y, w, h, bg) => {
    fill(C, bg, x, y, w, h); tint(0, x, y, w, h);
    const fg = ['#ffd166', '#2b2d42'].includes(bg) ? '#1d1d1d' : '#fdf6e3';
    for (let k = x + 4; k < x + w - 6; k += 6 + Math.floor(R() * 4)) fill(C, fg, k, y + Math.floor(h / 2) - 2, 3 + Math.floor(R() * 3), 4);
    fill(L, bg, x, y, w, h); L.globalAlpha = 0.6; fill(L, '#ffffff', x, y, w, h); L.globalAlpha = 1;
  };
  const GT = [];
  // G0 · locales con lanfor (persiana metálica), algunos abiertos
  GT[0] = (ox, oy) => {
    for (let i = 0; i < 4; i++) {
      const x = ox + i * 64, y = oy;
      fill(C, '#e8e5de', x, y, 64, 128);
      signText(x + 5, y + 6, 54, 18, pick(SIGNS, R()));
      if (R() < 0.45) {
        fill(C, '#9ea3a7', x + 6, y + 30, 52, 98); tint(0, x + 6, y + 30, 52, 98);
        for (let k = 30; k < 128; k += 4) shade(0.18, x + 6, y + k, 52, 1);
        if (R() < 0.3) { fill(C, pick(['#2f2f2f', '#1f4f8f', '#8f1f1f'], R()), x + 14, y + 60, 30, 14); } // grafiti
      } else {
        fill(C, '#2c2825', x + 6, y + 30, 52, 98); tint(0, x + 6, y + 30, 52, 98);
        for (let k = 0; k < 7; k++) fill(C, pick(SIGNS, R()), x + 10 + R() * 40, y + 44 + R() * 60, 6, 8);
        fill(L, '#ffdca0', x + 6, y + 30, 52, 98);
        fill(C, '#9ea3a7', x + 6, y + 30, 52, 8); tint(0, x + 6, y + 30, 52, 8);
      }
      fill(C, '#dedad2', x, y, 6, 128); shade(0.12, x + 6, y + 30, 2, 98);
    }
    shade(0.2, ox, oy + 124, 256, 4);
  };
  // G1 · vitrinas con toldo y letrero
  GT[1] = (ox, oy) => {
    for (let i = 0; i < 4; i++) {
      const x = ox + i * 64, y = oy;
      const col = pick(SIGNS, R());
      signText(x + 2, y + 4, 60, 16, col);
      for (let k = 0; k < 64; k += 8) { fill(C, col, x + k, y + 22, 4, 12); fill(C, '#f4efe6', x + k + 4, y + 22, 4, 12); }
      tint(0, x, y + 22, 64, 12); shade(0.3, x, y + 34, 64, 5);
      glass(x + 4, y + 38, 56, 88, { col: '#2f3c45', top: '#6f8799', lit: 0.9, curtain: false, refl: 0.7 });
      fill(C, '#cfd2d4', x + 30, y + 38, 2, 88); tint(0, x + 30, y + 38, 2, 88);
    }
  };
  // G2 · casas: puerta de madera, ventanas con rejas y garaje
  GT[2] = (ox, oy) => {
    noise(ox, oy, 256, 128, 120, 0.1);
    for (let i = 0; i < 4; i++) {
      const x = ox + i * 64, y = oy;
      const kind = [0, 1, 2, 1][i];
      if (kind === 0) { fill(C, pick(['#6b4a2f', '#5a3b25', '#2f4f6f'], R()), x + 20, y + 40, 24, 88); tint(0, x + 20, y + 40, 24, 88); frame(x + 20, y + 40, 24, 88, '#e0ddd5', 2); fill(L, '#000', x, y, 64, 128); }
      if (kind === 1) {
        glass(x + 12, y + 44, 40, 40, { col: '#353f47', lit: 0.5 });
        for (let k = 0; k <= 40; k += 5) { fill(C, '#2b2b2b', x + 12 + k, y + 42, 1, 44); tint(0, x + 12 + k, y + 42, 1, 44); }
      }
      if (kind === 2) {
        fill(C, pick(['#b9bdc0', '#8b9196', '#e2e2dd'], R()), x + 4, y + 30, 56, 98); tint(0, x + 4, y + 30, 56, 98);
        for (let k = 30; k < 128; k += 6) shade(0.15, x + 4, y + k, 56, 1);
      }
    }
    fill(C, '#cfc9bd', ox, oy + 118, 256, 10); tint(0.5, ox, oy + 118, 256, 10); // zócalo
  };
  // G3 · soportal del centro: columnas y el portal en sombra con los locales al fondo
  GT[3] = (ox, oy) => {
    for (let i = 0; i < 4; i++) {
      const x = ox + i * 64, y = oy;
      fill(C, '#3d3731', x + 12, y + 18, 52, 110); tint(0, x + 12, y + 18, 52, 110);
      // fondo del portal: vitrinas y letreros pequeños
      const col = pick(SIGNS, R());
      fill(C, col, x + 18, y + 26, 40, 8); fill(L, col, x + 18, y + 26, 40, 8);
      glass(x + 18, y + 40, 40, 70, { col: '#2a2622', top: '#5a5048', lit: 0.85, curtain: false, refl: 0.2 });
      shade(0.35, x + 12, y + 18, 52, 30);
      fill(C, '#efe9dc', x, y, 12, 128); light(0.2, x, y, 3, 128); shade(0.2, x + 9, y, 3, 128); // columna
      fill(C, '#efe9dc', x, y, 64, 18); shade(0.25, x, y + 16, 64, 3); // viga del portal
      fill(C, '#d9d2c3', x, y + 120, 64, 8);
    }
  };

  // techos (16 m × 16 m)
  const RT = [];
  RT[0] = (ox, oy) => { // losa de hormigón con juntas y manchas de humedad
    noise(ox, oy, 256, 256, 900, 0.08);
    for (let k = 0; k < 256; k += 64) { shade(0.12, ox + k, oy, 1, 256); shade(0.12, ox, oy + k, 256, 1); }
    for (let k = 0; k < 9; k++) { C.fillStyle = 'rgba(40,40,30,0.07)'; C.beginPath(); C.arc(ox + R() * 256, oy + R() * 256, 8 + R() * 30, 0, 7); C.fill(); }
  };
  RT[1] = (ox, oy) => { // planchas de zinc onduladas
    for (let x = 0; x < 256; x++) { const a = (Math.sin((x / 6) * Math.PI * 2) + 1) / 2; shade(0.05 + a * 0.18, ox + x, oy, 1, 256); }
    for (let y = 0; y < 256; y += 96) { shade(0.25, ox, oy + y, 256, 2); light(0.25, ox, oy + y + 2, 256, 1); }
    for (let k = 0; k < 6; k++) { fill(C, `rgba(140,80,40,${0.15 + R() * 0.2})`, ox + R() * 230, oy + R() * 230, 10 + R() * 30, 8 + R() * 30); }
  };
  RT[2] = (ox, oy) => { // terraza con baldosa
    fill(C, '#c28566', ox, oy, 256, 256); tint(0.15, ox, oy, 256, 256);
    for (let y = 0; y < 256; y += 16) for (let x = 0; x < 256; x += 16) fill(C, `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${R() * 0.08})`, ox + x, oy + y, 15, 15);
    for (let k = 0; k < 256; k += 16) { fill(C, '#b8aa98', ox + k, oy, 1, 256); fill(C, '#b8aa98', ox, oy + k, 256, 1); }
  };
  RT[3] = (ox, oy) => { // impermeabilizante oscuro con parches
    fill(C, '#9a9a92', ox, oy, 256, 256); tint(0.45, ox, oy, 256, 256);
    noise(ox, oy, 256, 256, 700, 0.12);
    for (let k = 0; k < 256; k += 32) light(0.07, ox, oy + k, 256, 2);
    for (let k = 0; k < 5; k++) fill(C, 'rgba(30,30,30,0.18)', ox + R() * 220, oy + R() * 220, 20 + R() * 30, 14 + R() * 20);
  };

  // vallas publicitarias (marcas inventadas)
  const ADS = [
    ['#e84a2f', '#fff3d6', 'ENCEBOLLADO', 'EL GUAYACO', '🐟'],
    ['#1d4e89', '#ffd166', 'RADIO ESTERO', '98.7 FM', '📻'],
    ['#2a9d5c', '#ffffff', 'COLA GUAYACA', 'BIEN HELADA', '🥤'],
    ['#f2b134', '#2b2d42', 'SEGUROS', 'LA PERLA', '★'],
  ];
  const AD = (ox, oy, [bg, fg, t1, t2, ic]) => {
    fill(C, bg, ox, oy, 256, 128); tint(0, ox, oy, 256, 128);
    C.fillStyle = 'rgba(255,255,255,0.12)'; C.beginPath(); C.arc(ox + 210, oy + 64, 70, 0, 7); C.fill();
    C.fillStyle = fg; C.textBaseline = 'middle';
    C.font = 'bold 30px sans-serif'; C.fillText(t1, ox + 14, oy + 44, 190);
    C.font = 'bold 24px sans-serif'; C.fillText(t2, ox + 14, oy + 86, 170);
    C.font = '48px sans-serif'; C.fillText(ic, ox + 186, oy + 66, 60);
    fill(C, '#f4f4f0', ox, oy, 256, 4); fill(C, '#f4f4f0', ox, oy + 124, 256, 4);
    L.drawImage(C.canvas, ox, oy, 256, 128, ox, oy, 256, 128); L.globalAlpha = 0.35; fill(L, '#fff', ox, oy, 256, 128); L.globalAlpha = 1;
  };

  TILES.forEach((f, s) => f((s % 4) * 256, Math.floor(s / 4) * 256));
  GT.forEach((f, g) => f(g * 256, 512));
  RT.forEach((f, r) => f(r * 256, 640));
  ADS.forEach((a, k) => AD(k * 256, 896, a));

  const c = C.getImageData(0, 0, A, A).data, t = T.getImageData(0, 0, A, A).data;
  const l = L.getImageData(0, 0, A, A).data, gl = G.getImageData(0, 0, A, A).data;
  const d0 = new Uint8Array(A * A * 4), d1 = new Uint8Array(A * A * 4);
  for (let i = 0; i < A * A * 4; i += 4) {
    d0[i] = c[i]; d0[i + 1] = c[i + 1]; d0[i + 2] = c[i + 2]; d0[i + 3] = t[i];
    d1[i] = l[i]; d1[i + 1] = l[i + 1]; d1[i + 2] = l[i + 2]; d1[i + 3] = gl[i];
  }
  const tex = (data, srgb) => {
    const x = new THREE.DataTexture(data, A, A, THREE.RGBAFormat, THREE.UnsignedByteType);
    x.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    x.generateMipmaps = true;
    x.minFilter = THREE.LinearMipmapLinearFilter;
    x.magFilter = THREE.LinearFilter;
    x.anisotropy = 4;
    x.needsUpdate = true;
    return x;
  };
  return { color: tex(d0, true), lit: tex(d1, true) };
}

let ATLAS = null;
export function atlas() { return ATLAS || (ATLAS = makeAtlas()); }

// ---------- segunda textura de techos (1024×256): steel panel, teja, fibrocemento y steel panel tipo teja ----------
// Cada cuadro mide 256×256 y cubre 8 m × 8 m (32 px por metro). Las ondas y las filas van a lo largo de "y",
// que el material gira para que bajen por la caída de cada agua del techo.
function makeRoofAtlas() {
  const W = 1024, H = 256;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d'); };
  const C = mk(), T = mk();
  C.fillStyle = '#ffffff'; C.fillRect(0, 0, W, H);
  T.fillStyle = '#ffffff'; T.fillRect(0, 0, W, H);
  const R = rng(20261219);
  const fill = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const shade = (a, x, y, w, h) => fill(C, `rgba(0,0,0,${a})`, x, y, w, h);
  const light = (a, x, y, w, h) => fill(C, `rgba(255,255,255,${a})`, x, y, w, h);
  const tint = (v, x, y, w, h) => { const c = Math.round(v * 255); fill(T, `rgb(${c},${c},${c})`, x, y, w, h); };
  const blot = (ox, col, n, r0, r1) => {
    for (let k = 0; k < n; k++) {
      C.fillStyle = col; C.beginPath();
      C.ellipse(ox + 8 + R() * 240, 8 + R() * 240, r0 + R() * (r1 - r0), (r0 + R() * (r1 - r0)) * 0.7, R() * 3, 0, 7); C.fill();
    }
  };
  // 4 · steel panel trapezoidal: crestas cada 0,33 m, caras con luz y sombra
  {
    const ox = 0, P = 256 / 24;
    fill(C, '#e6e6e6', ox, 0, 256, 256);
    for (let i = 0; i < 24; i++) {
      const x = ox + i * P;
      light(0.55, x, 0, 2.2, 256);           // cresta
      light(0.25, x + 2.2, 0, 1.2, 256);     // cara con sol
      shade(0.28, x - 1.4, 0, 1.4, 256);     // cara en sombra
      shade(0.06, x + 4, 0, P - 5.4, 256);   // valle
      light(0.08, x + 6.2, 0, 0.8, 256);     // nervio chico del valle
    }
    for (let k = 0; k < 10; k++) shade(0.04 + R() * 0.05, ox + R() * 250, R() * 200, 2 + R() * 4, 30 + R() * 60); // chorreado
    shade(0.18, ox, 127, 256, 1.5); light(0.2, ox, 128.5, 256, 1); // traslape de planchas
  }
  // 5 · teja de barro o de concreto: canales en columnas de 0,25 m y filas de 0,33 m
  {
    const ox = 256, cw = 8, rh = 256 / 24;
    fill(C, '#f2f2f2', ox, 0, 256, 256);
    for (let row = 0; row < 24; row++) {
      const y = row * rh, off = (row % 2) * cw * 0.5;
      for (let col = -1; col < 33; col++) {
        const x = ox + col * cw + off;
        const v = R();
        const a = v < 0.5 ? 0.12 * v : 0, l = v >= 0.5 ? 0.14 * (v - 0.5) : 0; // cada teja un poco distinta
        const x0 = Math.max(ox, x), x1 = Math.min(ox + 256, x + cw);
        if (x1 <= x0) continue;
        const g = C.createLinearGradient(x, 0, x + cw, 0);
        g.addColorStop(0, 'rgba(0,0,0,0.38)'); g.addColorStop(0.3, 'rgba(255,255,255,0.18)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.32)');
        C.fillStyle = g; C.fillRect(x0, y, x1 - x0, rh);
        if (a) shade(a, x0, y, x1 - x0, rh);
        if (l) light(l, x0, y, x1 - x0, rh);
      }
      shade(0.42, ox, y + rh - 2, 256, 2); // borde de la fila de arriba que monta sobre la de abajo
      light(0.12, ox, y, 256, 1);
    }
    blot(ox, 'rgba(60,70,40,0.10)', 10, 4, 14); // musgo y polvo
  }
  // 6 · fibrocemento ondulado gris: ondas de 0,18 m, planchas de 2,44 m traslapadas, líquenes y manchas
  {
    const ox = 512, P = 256 / 44;
    fill(C, '#c4c3bc', ox, 0, 256, 256); tint(0.35, ox, 0, 256, 256);
    for (let x = 0; x < 256; x++) { const a = (Math.sin((x / P) * Math.PI * 2) + 1) / 2; shade(0.03 + a * 0.16, ox + x, 0, 1, 256); }
    for (let k = 0; k < 4; k++) {
      const y = Math.round(k * 78 + 10), sx = (k % 2) * 17;
      shade(0.28, ox, y, 256, 2); light(0.18, ox, y + 2, 256, 1);
      for (let x = sx; x < 256; x += 34) shade(0.12, ox + x, y - 78 < 0 ? 0 : y - 78, 1, 78); // traslape lateral
    }
    blot(ox, 'rgba(35,40,30,0.07)', 10, 6, 22);
    blot(ox, 'rgba(70,80,50,0.06)', 6, 10, 26);
    blot(ox, 'rgba(255,255,255,0.06)', 4, 10, 26);
  }
  // 7 · steel panel tipo teja: escalones cada 0,35 m y ondas de 0,20 m
  {
    const ox = 768, rh = 256 / 23, P = 256 / 40;
    fill(C, '#e8e8e8', ox, 0, 256, 256);
    for (let x = 0; x < 256; x++) { const a = (Math.sin((x / P) * Math.PI * 2) + 1) / 2; shade(0.04 + a * 0.2, ox + x, 0, 1, 256); }
    for (let row = 0; row < 23; row++) {
      const y = row * rh;
      light(0.35, ox, y, 256, 1.5);
      const g = C.createLinearGradient(0, y, 0, y + rh);
      g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.75, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.4)');
      C.fillStyle = g; C.fillRect(ox, y, 256, rh);
    }
    shade(0.15, ox + 127, 0, 1.5, 256);
  }
  const c = C.getImageData(0, 0, W, H).data, t = T.getImageData(0, 0, W, H).data;
  const d = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H * 4; i += 4) { d[i] = c[i]; d[i + 1] = c[i + 1]; d[i + 2] = c[i + 2]; d[i + 3] = t[i]; }
  const x = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  x.colorSpace = THREE.SRGBColorSpace;
  x.generateMipmaps = true;
  x.minFilter = THREE.LinearMipmapLinearFilter;
  x.magFilter = THREE.LinearFilter;
  x.anisotropy = 4;
  x.needsUpdate = true;
  return x;
}
let ROOF2 = null;
export function roofAtlas() { return ROOF2 || (ROOF2 = makeRoofAtlas()); }

// cielo que reflejan los vidrios (lo actualiza look.js según la hora)
export const SKY_REFL = { color: { value: new THREE.Color('#9cc8e6') }, amount: { value: 1 } };

// GLSL común: de las coordenadas del vértice a pixeles del atlas
const ATLAS_GLSL = /* glsl */ `
uniform sampler2D uGyeAtlas;
uniform sampler2D uGyeLit;
uniform vec3 uGyeSky;
uniform float uGyeSkyAmt;
varying vec2 vGyeUv;
vec4 gyeSample(sampler2D t, vec2 px, vec2 cont) {
  return textureGrad(t, px / 1024.0, dFdx(cont) / 1024.0, dFdy(cont) / 1024.0);
}
`;

// Material de paredes: los modelos hechos a mano siguen usando la textura de ventanas de siempre
// (u < 150); las paredes nuevas usan el atlas.
export function patchWalls(mat, roofCap) {
  const A0 = atlas();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRoofCap = roofCap;
    sh.uniforms.uGyeAtlas = { value: A0.color };
    sh.uniforms.uGyeLit = { value: A0.lit };
    sh.uniforms.uGyeSky = SKY_REFL.color;
    sh.uniforms.uGyeSkyAmt = SKY_REFL.amount;
    sh.vertexShader = 'uniform float uRoofCap;\nvarying vec2 vGyeUv;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y = min(transformed.y, uRoofCap);\n vGyeUv = uv;');
    sh.fragmentShader = ATLAS_GLSL + sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
  float gyeTint = 1.0, gyeGlass = 0.0;
  vec3 gyeLitC = vec3(0.0);
  if (vGyeUv.x < 150.0) {
    vec4 sampledDiffuseColor = texture2D(map, vMapUv);
    diffuseColor *= sampledDiffuseColor;
    gyeLitC = texture2D(emissiveMap, vEmissiveMapUv).rgb;
  } else {
    float k = floor(vGyeUv.x / ${STRIDE}.0) - 1.0;
    float s = mod(k, 8.0), g = floor(k / 8.0 + 0.001);
    float tu = vGyeUv.x - (k + 1.0) * ${STRIDE}.0;
    float m = vGyeUv.y;
    float gh = g < 3.5 ? ${GROUND_H.toFixed(1)} : 0.0;
    vec2 px, cont;
    if (m < gh) {
      cont = vec2(tu * 256.0, m / gh * 128.0);
      px = vec2(g * 256.0 + fract(tu) * 256.0, 512.0 + (1.0 - m / gh) * 127.0);
    } else {
      float fv = (m - gh) / ${TILE_H.toFixed(1)};
      cont = vec2(tu * 256.0, fv * 256.0);
      px = vec2(mod(s, 4.0) * 256.0 + fract(tu) * 256.0, floor(s / 4.0 + 0.001) * 256.0 + (1.0 - fract(fv)) * 255.0);
    }
    vec4 c = gyeSample(uGyeAtlas, px, cont);
    vec4 l = gyeSample(uGyeLit, px, cont);
    diffuseColor.rgb *= c.rgb;
    gyeTint = c.a;
    gyeLitC = l.rgb;
    gyeGlass = l.a;
  }`)
      .replace('#include <color_fragment>', `#if defined( USE_COLOR )
  diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, gyeTint);
#endif`)
      .replace('#include <emissivemap_fragment>', '// de noche la pared recibe algo del resplandor de la ciudad\n  totalEmissiveRadiance = totalEmissiveRadiance * gyeLitC + totalEmissiveRadiance * diffuseColor.rgb * 0.16;')
      .replace('#include <opaque_fragment>', /* glsl */ `
  if (gyeGlass > 0.01) {
    float fr = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.0);
    outgoingLight = mix(outgoingLight, uGyeSky * uGyeSkyAmt + totalEmissiveRadiance, gyeGlass * (0.18 + 0.6 * fr));
  }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'gye-walls-3';
}

// Material de techos y vallas: textura según la posición en el mundo (no necesita coordenadas)
export function makeRoofMaterial(roofCap) {
  const A0 = atlas();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRoofCap = roofCap;
    sh.uniforms.uGyeAtlas = { value: A0.color };
    sh.uniforms.uGyeLit = { value: A0.lit };
    sh.uniforms.uGyeSky = SKY_REFL.color;
    sh.uniforms.uGyeSkyAmt = SKY_REFL.amount;
    sh.uniforms.uGyeRoof2 = { value: roofAtlas() };
    // en los techos (u < 10) la v trae el giro de la textura: las ondas y las filas bajan por la caída del agua
    sh.vertexShader = 'uniform float uRoofCap;\nvarying vec2 vGyeUv;\nvarying vec2 vGyeW;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 transformed.y = min(transformed.y, uRoofCap);
 vGyeUv = uv;
 vec2 gyeW = (modelMatrix * vec4(transformed, 1.0)).xz;
 float gyeA = uv.x < 10.0 ? uv.y : 0.0;
 float gyeC = cos(gyeA), gyeS = sin(gyeA);
 vGyeW = vec2(gyeC * gyeW.x + gyeS * gyeW.y, -gyeS * gyeW.x + gyeC * gyeW.y);`);
    sh.fragmentShader = ATLAS_GLSL + 'varying vec2 vGyeW;\nuniform sampler2D uGyeRoof2;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
  vec2 px, cont;
  float gyeAd = 0.0, gyeR2 = 0.0;
  if (vGyeUv.x >= 10.0) {
    float a = floor(vGyeUv.x - 10.0);
    vec2 lc = vec2(fract(vGyeUv.x), vGyeUv.y);
    cont = lc * vec2(256.0, 128.0);
    px = vec2(a * 256.0 + lc.x * 255.0, 896.0 + (1.0 - lc.y) * 127.0);
    gyeAd = 1.0;
  } else {
    float r = floor(vGyeUv.x + 0.001);
    if (r > 3.5) {
      vec2 w = vGyeW / 8.0;
      cont = w * 256.0;
      px = vec2((r - 4.0) * 256.0 + fract(w.x) * 255.0, fract(w.y) * 255.0);
      gyeR2 = 1.0;
    } else {
      vec2 w = vGyeW / 16.0;
      cont = w * 256.0;
      px = vec2(r * 256.0 + fract(w.x) * 255.0, 640.0 + fract(w.y) * 255.0);
    }
  }
  const vec2 gyeR2S = vec2(1024.0, 256.0);
  vec2 gyeDx = dFdx(cont), gyeDy = dFdy(cont);
  vec4 c = gyeR2 > 0.5 ? textureGrad(uGyeRoof2, px / gyeR2S, gyeDx / gyeR2S, gyeDy / gyeR2S) : textureGrad(uGyeAtlas, px / 1024.0, gyeDx / 1024.0, gyeDy / 1024.0);
  vec3 gyeLitC = gyeAd * gyeSample(uGyeLit, px, cont).rgb;
  diffuseColor.rgb *= c.rgb;
  float gyeTint = c.a;`)
      .replace('#include <color_fragment>', `#if defined( USE_COLOR )
  diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, gyeTint);
#endif`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= gyeLitC;');
  };
  mat.customProgramCacheKey = () => 'gye-roofs-3';
  return mat;
}

// ---------- geometría ----------
const _c = new THREE.Color(), _d = new THREE.Color(), _t = new THREE.Color();
function inside(x, z, p) {
  let ins = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}

// techos con caída (sin pretil ni cosas encima): zinc, steel panel, teja, fibrocemento, steel panel tipo teja
const SLOPED = new Set([ROOF.ZINC, ROOF.STEEL, ROOF.TEJA, ROOF.FIBRO, ROOF.STEELTEJA]);

// Rectángulo de área mínima que encierra el contorno (lado largo L sobre u, corto W sobre v) y cuánto lo llena
function obbOf(p, absArea) {
  const n = p.length / 2;
  let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    let ux = p[j * 2] - p[i * 2], uz = p[j * 2 + 1] - p[i * 2 + 1];
    const l = Math.hypot(ux, uz);
    if (l < 0.3) continue;
    ux /= l; uz /= l;
    const vx = -uz, vz = ux;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < n; k++) {
      const x = p[k * 2], z = p[k * 2 + 1];
      const su = x * ux + z * uz, sv = x * vx + z * vz;
      if (su < u0) u0 = su; if (su > u1) u1 = su; if (sv < v0) v0 = sv; if (sv > v1) v1 = sv;
    }
    const ar = (u1 - u0) * (v1 - v0);
    if (!best || ar < best.ar) best = { ar, ux, uz, vx, vz, u0, u1, v0, v1 };
  }
  if (!best) return null;
  let { ux, uz, vx, vz, u0, u1, v0, v1 } = best;
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const cx = ux * cu + vx * cv, cz = uz * cu + vz * cv;
  let L = u1 - u0, W = v1 - v0;
  if (W > L) { [L, W] = [W, L]; [ux, uz, vx, vz] = [vx, vz, -ux, -uz]; }
  return { cx, cz, ux, uz, vx, vz, L, W, fill: best.ar > 0 ? absArea / best.ar : 0 };
}

// Techo a cuatro aguas sobre el rectángulo de la casa, con alero de 0,45 m: 4 caras, 6 triángulos.
// Cada cara lleva en v el giro para que la textura (ondas, filas de teja) baje por su caída.
function hipRoof(roofs, ob, top, pitch, type, col) {
  const oh = 0.45, tn = Math.tan(pitch), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const a = ob.L / 2 + oh, b = ob.W / 2 + oh, r = Math.max(0, a - b);
  const y0 = top + 0.1 - oh * tn, yr = y0 + b * tn;
  const P = (s, t, y) => [ob.cx + ob.ux * s + ob.vx * t, y, ob.cz + ob.uz * s + ob.vz * t];
  const face = (pts, dx, dz) => {
    const nx = dx * sp, ny = cp, nz = dz * sp, ang = Math.atan2(-dx, dz);
    const v = roofs.count;
    for (const q of pts) roofs.vert(q[0], q[1], q[2], nx, ny, nz, col, type + 0.5, ang);
    // orden de los vértices: la cara mira hacia arriba
    const A = pts[0], B = pts[1], C = pts[2];
    const cy = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
    const up = cy > 0;
    for (let k = 1; k + 1 < pts.length; k++) up ? roofs.tri(v, v + k, v + k + 1) : roofs.tri(v, v + k + 1, v + k);
  };
  face([P(-a, b, y0), P(a, b, y0), P(r, 0, yr), P(-r, 0, yr)], ob.vx, ob.vz);
  face([P(a, -b, y0), P(-a, -b, y0), P(-r, 0, yr), P(r, 0, yr)], -ob.vx, -ob.vz);
  face([P(a, b, y0), P(a, -b, y0), P(r, 0, yr)], ob.ux, ob.uz);
  face([P(-a, -b, y0), P(-a, b, y0), P(-r, 0, yr)], -ob.ux, -ob.uz);
}

// Edificio genérico: paredes con atlas, techo con textura, pretil, y cosas en la azotea
// (tanques de agua, aires acondicionados, caseta de escalera, antenas y alguna valla).
// q: 0 = calidad baja (sin cosas en la azotea), 1 = media, 2 = alta
export function addFacadeBuilding(walls, roofs, b, base, top, cx, cz, look, q, sideRoad) {
  const p = b.p, n = p.length / 2;
  const h = top - base;
  const k = look.style + 8 * look.ground;
  const U = (k + 1) * STRIDE + 0.5 + hash(cx, cz, 9) * 4; // desplazamiento propio: ventanas encendidas distintas
  _c.set(look.wall);
  // área con signo: la normal exterior depende del sentido del anillo
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
  const sgn = area >= 0 ? 1 : -1;
  // casas: rectángulo que las encierra; si la casa lo llena, techo a cuatro aguas encima
  const ob = look.house ? obbOf(p, Math.abs(area) / 2) : null;
  const pitched = !!(ob && look.pitch > 0 && ob.fill > 0.78 && ob.W > 3.5 && ob.L < 36);
  const parapet = !pitched && !SLOPED.has(look.roof) && h >= 5 ? 0.9 : 0;
  let u = 0, nAC = 0, road;
  for (let i = 0; i < n; i++) {
    const ax = p[i * 2], az = p[i * 2 + 1];
    const j = (i + 1) % n;
    const bx = p[j * 2], bz = p[j * 2 + 1];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const nx = (sgn * dz) / len, nz = (-sgn * dx) / len;
    const lit = 0.88 + 0.12 * (nx * 0.5 - nz * 0.7);
    _t.copy(_c).multiplyScalar(lit);
    _d.copy(_c).multiplyScalar(lit * 0.82);
    const u0 = U + (u % TILE_W) / TILE_W, u1 = u0 + len / TILE_W;
    const vi = walls.count;
    walls.vert(ax, base, az, nx, 0, nz, _d, u0, 0);
    walls.vert(bx, base, bz, nx, 0, nz, _d, u1, 0);
    walls.vert(bx, top, bz, nx, 0, nz, _t, u1, h);
    walls.vert(ax, top, az, nx, 0, nz, _t, u0, h);
    if (sgn > 0) walls.idx.push(vi, vi + 3, vi + 2, vi, vi + 2, vi + 1);
    else walls.idx.push(vi, vi + 2, vi + 3, vi, vi + 1, vi + 2);
    if (parapet) {
      // pretil: cara exterior (más clara, como enlucido nuevo) y cara interior (en sombra)
      _t.copy(_c).multiplyScalar(lit * 1.04);
      let w = walls.count;
      walls.vert(ax, top, az, nx, 0, nz, _t); walls.vert(bx, top, bz, nx, 0, nz, _t);
      walls.vert(bx, top + parapet, bz, nx, 0, nz, _t); walls.vert(ax, top + parapet, az, nx, 0, nz, _t);
      if (sgn > 0) walls.idx.push(w, w + 3, w + 2, w, w + 2, w + 1); else walls.idx.push(w, w + 2, w + 3, w, w + 1, w + 2);
      _t.copy(_c).multiplyScalar(0.72);
      w = walls.count;
      walls.vert(ax, top, az, -nx, 0, -nz, _t); walls.vert(bx, top, bz, -nx, 0, -nz, _t);
      walls.vert(bx, top + parapet, bz, -nx, 0, -nz, _t); walls.vert(ax, top + parapet, az, -nx, 0, -nz, _t);
      if (sgn > 0) walls.idx.push(w, w + 2, w + 3, w, w + 1, w + 2); else walls.idx.push(w, w + 3, w + 2, w, w + 2, w + 1);
    }
    // unidades externas de aire acondicionado split, sobre todo en los costados (no en la fachada a la calle)
    if (q >= 1 && len > 3.5 && nAC < 6) {
      if (road === undefined) road = sideRoad ? sideRoad() : null;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const front = road && ((road.x - mx) * nx + (road.z - mz) * nz) > 0.6 * Math.hypot(road.x - mx, road.z - mz);
      const floors = Math.min(4, Math.max(1, Math.floor(h / FLOOR)));
      for (let f = 0; f < floors && nAC < 6; f++) {
        if (hash(cx + i, cz + f, 90) > (front ? 0.12 : 0.45)) continue;
        const t = 0.15 + 0.7 * hash(cx + f, cz + i, 91);
        const y = base + f * FLOOR + (f === 0 ? 2.3 : 1.1);
        const px = ax + dx * t + nx * 0.2, pz = az + dz * t + nz * 0.2;
        const ry = Math.atan2(nx, nz);
        walls.addGeometry(PRIM.box, M(px, y, pz, 0.85, 0.58, 0.32, ry), '#e3e5e3');
        walls.addGeometry(PRIM.box, M(px + nx * 0.165, y, pz + nz * 0.165, 0.44, 0.44, 0.02, ry), '#4a4f52');
        nAC++;
      }
    }
    u += len;
  }
  // techo
  _c.set(look.roofCol);
  if (pitched) hipRoof(roofs, ob, top, look.pitch, look.roof, _c);
  else {
    const { pts, tris } = triangulateFlat(p);
    // en las casas las ondas de zinc, fibrocemento y steel panel bajan por el lado corto
    const ang = ob ? Math.atan2(-ob.vx, ob.vz) : 0;
    const rb = roofs.count;
    for (const t of pts) roofs.vert(t.x, top + 0.02, t.y, 0, 1, 0, _c, look.roof + 0.5, ang);
    for (const t of tris) roofs.tri(rb + t[0], rb + t[1], rb + t[2]);
  }

  if (q < 1 || pitched || SLOPED.has(look.roof) || Math.abs(area) < 40) return;
  // cosas en la azotea, solo donde caben
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, p[i * 2]); x1 = Math.max(x1, p[i * 2]); z0 = Math.min(z0, p[i * 2 + 1]); z1 = Math.max(z1, p[i * 2 + 1]); }
  const free = (x, z, r) => inside(x, z, p) && inside(x + r, z, p) && inside(x - r, z, p) && inside(x, z + r, p) && inside(x, z - r, p);
  const spot = (kk, r) => {
    for (let t = 0; t < 6; t++) {
      const x = x0 + (x1 - x0) * hash(cx, cz, kk * 7 + t), z = z0 + (z1 - z0) * hash(cz, cx, kk * 11 + t);
      if (free(x, z, r)) return [x, z];
    }
    return null;
  };
  const A2 = Math.abs(area) / 2;
  if (h > 11 && A2 > 150) {
    const s = spot(60, 2);
    if (s) walls.addGeometry(PRIM.box, M(s[0], top + 1.3, s[1], 3.2, 2.6, 2.8, hash(cx, cz, 61) * 0.3), _c.set(look.wall).multiplyScalar(0.95));
  }
  if (q >= 2 && hash(cx, cz, 70) < 0.25) {
    const s = spot(71, 0.5);
    if (s) {
      walls.addGeometry(PRIM.cyl6, M(s[0], top + 2.5, s[1], 0.08, 5, 0.08), '#8a8f92');
      walls.addGeometry(PRIM.box, M(s[0], top + 4.2, s[1], 1.2, 0.05, 0.05, hash(cx, cz, 72) * 3), '#8a8f92');
    }
  }
  // valla publicitaria sobre la azotea, mirando a la calle más cercana
  if (h >= 9 && h <= 45 && A2 > 160 && hash(cx, cz, 80) < 0.06 && sideRoad) {
    const s = spot(81, 1.5);
    const road = s && sideRoad();
    if (road) {
      const ry = Math.atan2(road.x - s[0], road.z - s[1]); // de frente a la calle
      const fx = Math.sin(ry), fz = Math.cos(ry), ux = Math.cos(ry), uz = -Math.sin(ry);
      const W = 8, H = 3.6, y0 = top + 2.6;
      walls.addGeometry(PRIM.box, M(s[0] - fx * 0.2, y0 + H / 2, s[1] - fz * 0.2, W + 0.3, H + 0.3, 0.25, ry), '#3d4246');
      for (const o of [-W / 3, W / 3]) walls.addGeometry(PRIM.box, M(s[0] + ux * o - fx * 0.4, top + (y0 - top) / 2, s[1] + uz * o - fz * 0.4, 0.18, y0 - top, 0.18, ry), '#55595c');
      const ad = 10 + Math.floor(hash(cx, cz, 82) * 4) + 0.001;
      _c.set('#ffffff');
      const v = roofs.count;
      const ox = s[0] + fx * 0.02, oz = s[1] + fz * 0.02;
      roofs.vert(ox - ux * W / 2, y0, oz - uz * W / 2, fx, 0, fz, _c, ad, 0);
      roofs.vert(ox + ux * W / 2, y0, oz + uz * W / 2, fx, 0, fz, _c, ad + 0.998, 0);
      roofs.vert(ox + ux * W / 2, y0 + H, oz + uz * W / 2, fx, 0, fz, _c, ad + 0.998, 1);
      roofs.vert(ox - ux * W / 2, y0 + H, oz - uz * W / 2, fx, 0, fz, _c, ad, 1);
      roofs.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
  }
}
export { SOLID_UV };
