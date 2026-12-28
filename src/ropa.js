// La ropa de la gente de la calle según dónde está y la hora.
// - Cerca del Estadio Capwell abundan las camisetas de Emelec; en toda la ciudad se ven las de Barcelona y
//   de la Selección.
// - De día, más hombres con gorra y mujeres con gafas de sol.
// - Junto a los gimnasios (Gold's Gym del World Trade Center, Taurus, Corporal y los demás del mapa), mujeres
//   con licras y tops deportivos y hombres con pantaloneta.
// - En los barrios (Sauces, Suburbio, La Floresta, La Florida, Guasmos, Prosperina, Mapasingue, Socio Vivienda
//   y todo el oeste) más pantaloneta y zapatillas; en el centro, traje, ropa casual y guayaberas.
// - Cerca de los mercados, gente indígena de la Sierra que vende o compra: el pelo largo en trenza, y su
//   vestimenta (ellas con falda larga negra, blusa blanca, chal rojo o morado, collares y sombrero de paño;
//   ellos con pantalón y camisa blancos, poncho rojo y sombrero).
// Las camisetas llevan los colores y el diseño general de cada equipo, simplificados, sin escudos.
// Sin three.js: devuelve colores en hexadecimal (crowd.js los convierte).
import { zoneOf, tierOf, RE_POP } from './zones.js';

// diseños de la parte de arriba (crowd.js los dibuja en el sombreador)
export const PAT = { LISA: 0, EMELEC: 1, BARCELONA: 2, ECUADOR: 3, GUAYABERA: 4, TRAJE: 5, TOP: 6, RAYAS: 7, BIVIDI: 8, RAGLAN: 9, POLO: 10, CUADROS: 11 };
// alturas en el cuerpo (en reposo, metros del modelo): dónde termina la manga y la basta del pantalón
export const MANGA = { SIN: 1.53, CORTA: 1.31, TRES4: 1.12, LARGA: 0.96 };
export const BASTA = { LARGO: 0.1, CAPRI: 0.36, BERMUDA: 0.46, PANTALONETA: 0.58, CORTO: 0.74, NADA: 1.3 };

const EMELEC = { shirt: '#1d5bd8', trim: '#c3c9d1', cap: '#1d5bd8' };
const BSC = { shirt: '#ffd000', trim: '#111111', cap: '#ffd000' };
const TRI = { shirt: '#ffd400', trim: '#1c3d8f', cap: '#ffd400' };

const MAN_TOP = ['#f4f1e8', '#ffffff', '#efe6cf', '#9fc3e6', '#2d7dd2', '#1d3557', '#e15554', '#3bb273', '#f2c14e', '#444b55', '#7a8b99', '#c5d6e8', '#8a3b3b', '#111111', '#5c7d4a'];
const WOMAN_TOP = ['#e84a8a', '#f4a6c0', '#ffffff', '#f2c14e', '#5bc0eb', '#7768ae', '#ff9f1c', '#3bb273', '#e15554', '#f6e7d8', '#2a9d8f', '#c9184a', '#b5e48c', '#ffd6a5', '#111111'];
const DRESS = ['#e84a8a', '#5bc0eb', '#f2c14e', '#ff6b6b', '#7768ae', '#2a9d8f', '#ffffff', '#f4a261', '#9bc53d', '#e9c46a', '#c9184a', '#111111'];
const SKIRT = ['#1d3557', '#2b2d42', '#6c757d', '#e9e4d8', '#3d405b', '#8a3b3b', '#264653', '#111111'];
const JEANS = ['#2b3a55', '#38506b', '#1f4e79', '#3d4f66', '#22223b', '#4a5d78'];
const PANTS = ['#2b2d42', '#3d405b', '#5c4b3a', '#6c757d', '#c8b99a', '#e9e4d8', '#22223b', '#1f2a36'];
const SHORTS = ['#1f4e79', '#38506b', '#c8b99a', '#6c757d', '#2b2d42', '#5c7d4a', '#9c6b3e', '#111111', '#3a3a3a'];
const SPORT = ['#111111', '#222831', '#3a3a3a', '#1d3557', '#2b2d42', '#6c757d', '#0b4f6c', '#5a189a'];
const LICRA = ['#111111', '#16161d', '#2b2d42', '#3d405b', '#5a189a', '#7a2048', '#0b4f6c', '#6c757d', '#c9184a'];
const TOPDEP = ['#111111', '#ff4d8d', '#e84a8a', '#5bc0eb', '#ffffff', '#7768ae', '#2a9d8f', '#f72585', '#c3f73a', '#ff9f1c', '#6c757d'];
const TEE_GYM = ['#111111', '#3a3a3a', '#ffffff', '#1d3557', '#e15554', '#6c757d', '#3bb273', '#0b4f6c'];
const GUAYA = ['#f7f4ea', '#ffffff', '#efe6cf', '#e8dcc0', '#cfe0f0', '#f0d9d9'];
const SUIT = ['#1f2430', '#2b2d42', '#3a3d46', '#1c2a44', '#4a4e57', '#111317'];
const TIE = ['#8a1c2c', '#1d3557', '#5a189a', '#2a6f97', '#7a5c2e', '#9b2226', '#33415c'];
const TEEN_TOP = ['#e15554', '#111111', '#ffffff', '#3bb273', '#ff9f1c', '#5bc0eb', '#e84a8a', '#7768ae', '#6c757d'];
const OLD_TOP = ['#f4f1e8', '#efe6cf', '#ffffff', '#c5d6e8', '#d8cfc0', '#a3b18a', '#b08968'];
const KID = ['#ff9f1c', '#e84a8a', '#5bc0eb', '#9bc53d', '#e15554', '#ffffff', '#7768ae'];
const TRIM = ['#ffffff', '#111111', '#1d3557', '#e15554', '#f2c14e', '#6c757d'];
const CAP = ['#111111', '#ffffff', '#e15554', '#2b2d42', '#3bb273', '#1d3557', '#6c757d'];
const STRAW = ['#d9c48f', '#e2cf9e', '#cdb67c'];
const SNEAKER = ['#f2f2f2', '#ffffff', '#111111', '#2b2d42', '#6c757d', '#e15554', '#1d3557', '#d8d8d8'];
const FORMAL = ['#1c1410', '#2b1c14', '#111111', '#3b2a1e'];
const SANDAL = ['#c9a27c', '#111111', '#d4a373', '#8a5a3b', '#e9e4d8'];
const CASUAL_SHOE = ['#3b2a1e', '#5c4b3a', '#111111', '#6c757d', '#2b2d42'];

const pick = (a, rnd) => a[Math.floor(rnd() * a.length) % a.length];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- dónde está ----------
const CAPWELL = [-1144, 1650];
// gimnasios del mapa (OpenStreetMap: fitness y centros deportivos con gimnasio), más el Gold's Gym del World
// Trade Center. Nova Gym no aparece en el mapa.
const GYMS = [
  -1597, -3118, // Gold's Gym, World Trade Center
  -1242, -1578, // Taurus Peso Libre
  -1157, -517, 522, -247, 3015, -544, -2352, -6009, -769, -15632, 4347, -1518, -1694, 3019, -1215, 1791, -10711, -953, -1060, 7980,
  -3563, 1105, 43, 10009, -6515, 4050, -6125, -2340, -4641, -3543, -9397, -5308, -8440, -4262, -1268, -6294, -840, -5263, -2431, -7614,
  -1214, -4098, -1017, -1195, -440, -1840, -1852, -8183, 5424, -2978, -6224, -5329, -1247, -2187, -2612, -2696, -3965, 5038, 5153, -3186,
  -3051, -2228, -1175, 7, -2502, -2246, -6415, 3390, -2452, -4690, -3458, -17213, -3803, -11988, -1602, -1470, -1790, -1272, -1841, -1272,
  -1371, 4730, -10775, -937, -3973, -11818, -2621, -14113, -2628, -14165, -1642, -8869, -2605, -3892, -4606, -3503, -2479, 7010,
  -1189, 6518, 307, 6608, 1630, -18418, -6097, -3587, -1156, -7152, 2150, -6755, -9384, -5296,
];
export const GYM_POS = GYMS;
// mercados municipales y populares del mapa (OpenStreetMap y los que el juego arma a mano)
const MERCADOS = [
  -462, 364, // Mercado Central
  -852, 762, // 4 Manzanas
  -1227, 425, // José Mascote
  130, 760, // La Bahía
  468, -727, // Mercado Artesanal
  315, -631, // Mercado del Norte
  -410, 3870, // Caraguay
  350, 9900, // La Playita (Guasmo Sur)
  -2270, 5056, // mercado del Suburbio sur
  -6032, 3105, // Batallón del Suburbio
  -5066, 1545, // Santa Teresita (Mapasingue)
  -994, -6902, // Sauces 9
  -164, -7460, // Sauces 4
  -4431, -5172, // Marta de Roldós
  -8162, -8151, // Casuarina
  4645, -3723, // Cdla. Maldonado (Durán)
  8532, 2291, // Mayorista de Durán
];
export const MERCADO_POS = MERCADOS;
// donde trabaja la gente de la empresa eléctrica: el edificio de CNEL en La Garzota (cnel.js) y la Planta Sur (sur.js)
const CNEL = [-1079, -5069, -200, 1945];
export const CNEL_POS = CNEL;
// barrios que nombró Oswaldo (además de los populares de zones.js)
const RE_BARRIO = /Sauces|Suburbio|Floresta|Florida|Guasmo|Prosperina|Mapasingue|Socio Vivienda|Bast[ií]on|Fort[ií]n|Sina[ií]|Trinitaria|Chala|Cristo del Consuelo/i;
const RE_OESTE_ALTO = /Ceibos|Puerto Azul|Bosques|Belohorizonte|Portofino|Terra ?Nostra|Costa|Urdesa|Miraflores|Colinas de los Ceibos|Santa Cecilia|Olivos|Cumbres/i;

// zona de ropa en (x, z); name: el sector (sectors.js), si se sabe
export function zonaRopa(x, z, name = null) {
  const cap = sstep(1300, 450, Math.hypot(x - CAPWELL[0], z - CAPWELL[1]));
  let gym = 0;
  for (let i = 0; i < GYMS.length; i += 2) {
    const dx = x - GYMS[i], dz = z - GYMS[i + 1];
    if (dx > 220 || dx < -220 || dz > 220 || dz < -220) continue;
    gym = Math.max(gym, sstep(190, 60, Math.hypot(dx, dz)));
  }
  let mkt = 0;
  for (let i = 0; i < MERCADOS.length; i += 2) {
    const dx = x - MERCADOS[i], dz = z - MERCADOS[i + 1];
    if (dx > 400 || dx < -400 || dz > 400 || dz < -400) continue;
    mkt = Math.max(mkt, sstep(380, 120, Math.hypot(dx, dz)));
  }
  let luz = 0;
  for (let i = 0; i < CNEL.length; i += 2) luz = Math.max(luz, sstep(190, 80, Math.hypot(x - CNEL[i], z - CNEL[i + 1])));
  const zone = zoneOf(name);
  const centro = zone === 'centro';
  const oeste = x < -4300 && z > -16500 && !(name && RE_OESTE_ALTO.test(name)) && tierOf(name, x, z, zone) !== 'alto';
  const barrio = !centro && ((name && (RE_BARRIO.test(name) || RE_POP.test(name))) || oeste);
  return { cap, gym, centro, barrio, mkt, luz };
}

// ---------- vestir ----------
// L: la persona de randomLook (crowd.js); ctx: { cap, gym, centro, barrio, day }. Escribe en L la ropa:
// shirt, trim, pat, sleeve, crop, pants, hem, slim, stripe, shoe, sole, skirt, hat, hatCol, glasses
// (y para la vestimenta indígena: longSkirt, shawl, poncho, necklace, hairStyle 'braid')
export function vestir(L, rnd, ctx = {}) {
  const ch = (p) => rnd() < p;
  const { kind, fem } = L;
  const cap = ctx.cap || 0, gym = ctx.gym || 0, mkt = ctx.mkt || 0, day = ctx.day !== false;
  const adult = kind === 'man' || kind === 'woman' || kind === 'teen';
  // lo que randomLook decidió del pelo (la vestimenta indígena lo cambia; así se puede volver a vestir)
  if (!L.hair0) { L.hair0 = L.hair; L.hairStyle0 = L.hairStyle; L.beard0 = L.beard; }
  L.hair = L.hair0; L.hairStyle = L.hairStyle0; L.beard = L.beard0;
  // de partida: camiseta lisa de manga corta, pantalón largo, zapatos
  Object.assign(L, { pat: 0, trim: pick(TRIM, rnd), sleeve: MANGA.CORTA, crop: 0, hem: BASTA.LARGO, slim: false, stripe: false,
    shoe: pick(CASUAL_SHOE, rnd), sole: false, skirt: null, hat: null, hatCol: '#111111', glasses: false, team: null,
    longSkirt: false, shawl: null, poncho: null, necklace: null, indig: false, oficio: null });

  // ---- los de la empresa eléctrica, con su uniforme, cerca de su edificio
  if (ctx.luz > 0 && kind === 'man' && ch(0.5 * ctx.luz)) return electrico(L);
  // ---- gente indígena cerca de los mercados
  if (mkt > 0 && ch(0.34 * mkt)) return indigena(L, rnd);
  const sneakers = () => { L.shoe = pick(SNEAKER, rnd); L.sole = true; };
  const team = (t, name) => { L.shirt = t.shirt; L.trim = t.trim; L.pat = name; L.team = t; };
  const lower = (pShorts, pSkirt, pDress) => {
    const r = rnd();
    if (r < pDress) { L.skirt = L.shirt = L.pants = pick(DRESS, rnd); L.hem = BASTA.NADA; L.sleeve = ch(0.5) ? MANGA.SIN : MANGA.CORTA; L.pat = 0; }
    else if (r < pDress + pSkirt) { L.skirt = L.pants = pick(SKIRT, rnd); L.hem = BASTA.NADA; }
    else if (r < pDress + pSkirt + pShorts) { L.pants = pick(SHORTS, rnd); L.hem = fem ? BASTA.CORTO : BASTA.BERMUDA; }
    else L.pants = ch(0.55) ? pick(JEANS, rnd) : pick(PANTS, rnd);
  };

  // ---- ropa de gimnasio
  const gymNow = adult && gym > 0 && ch(gym * 0.8);
  if (gymNow) {
    if (fem) {
      L.pants = pick(LICRA, rnd); L.slim = true; L.hem = ch(0.75) ? BASTA.LARGO + 0.03 : BASTA.CAPRI; L.stripe = ch(0.35); L.trim = pick(TOPDEP, rnd);
      L.shirt = pick(TOPDEP, rnd);
      if (ch(0.7)) { L.pat = PAT.TOP; L.crop = 1.235; L.sleeve = MANGA.SIN; } else { L.sleeve = ch(0.5) ? MANGA.SIN : MANGA.CORTA; L.pat = L.sleeve === MANGA.SIN ? PAT.BIVIDI : 0; }
      if (L.acc === 'umbrella' || L.acc === 'bag') L.acc = ch(0.4) ? 'backpack' : null;
    } else {
      L.pants = pick(SPORT, rnd); L.hem = BASTA.PANTALONETA; L.stripe = ch(0.5); L.trim = pick(['#ffffff', '#e15554', '#f2c14e', '#5bc0eb'], rnd);
      L.shirt = pick(TEE_GYM, rnd);
      if (ch(0.45)) { L.pat = PAT.BIVIDI; L.sleeve = MANGA.SIN; } else if (ch(0.3)) { L.pat = PAT.RAGLAN; }
      if (ch(0.3)) { L.hat = 'cap'; L.hatCol = pick(CAP, rnd); }
      if (L.acc === 'umbrella' || L.acc === 'bag') L.acc = ch(0.4) ? 'backpack' : null;
    }
    sneakers();
    if (day && ch(fem ? 0.25 : 0.1)) L.glasses = true;
    return L;
  }

  // ---- camisetas de fútbol: Emelec cerca del Capwell; Barcelona y la Selección en toda la ciudad
  const pEme = (adult || kind === 'kid' ? 0.04 : 0.02) + 0.62 * cap;
  const pBsc = (cap > 0.3 ? 0.05 : 0.16) * (kind === 'old' ? 0.5 : 1);
  const pTri = 0.09 * (kind === 'old' ? 0.5 : 1);
  const fanMul = (fem && kind === 'woman' ? 0.65 : 1) * (ctx.centro ? 0.6 : 1); // en el centro manda la ropa de oficina
  const r = rnd();
  let fan = false;
  if (r < pEme * fanMul) { team(EMELEC, PAT.EMELEC); fan = true; }
  else if (r < (pEme + pBsc) * fanMul) { team(BSC, PAT.BARCELONA); fan = true; }
  else if (r < (pEme + pBsc + pTri) * fanMul) { team(TRI, PAT.ECUADOR); fan = true; }

  if (kind === 'man') {
    if (ctx.centro && !fan) {
      const k = rnd();
      if (k < 0.24) { // traje
        L.pat = PAT.TRAJE; L.shirt = L.pants = pick(SUIT, rnd); L.trim = pick(TIE, rnd); L.sleeve = MANGA.LARGA; L.shoe = pick(FORMAL, rnd);
        if (L.acc === 'backpack') L.acc = 'bag';
      } else if (k < 0.5) { // guayabera
        L.pat = PAT.GUAYABERA; L.shirt = pick(GUAYA, rnd); L.pants = pick(['#2b2d42', '#22223b', '#5c4b3a', '#c8b99a', '#e9e4d8', '#3d405b'], rnd); L.shoe = pick(FORMAL, rnd);
        if (ch(0.25)) L.sleeve = MANGA.LARGA;
      } else { // casual: polo, camisa o camiseta con jean o pantalón de tela
        const c = rnd();
        if (c < 0.4) { L.pat = PAT.POLO; L.shirt = pick(MAN_TOP, rnd); }
        else if (c < 0.65) { L.pat = ch(0.4) ? PAT.CUADROS : 0; L.shirt = pick(['#ffffff', '#cfe0f0', '#9fc3e6', '#f4f1e8', '#d8cfc0'], rnd); L.sleeve = ch(0.5) ? MANGA.TRES4 : MANGA.LARGA; }
        else L.shirt = pick(MAN_TOP, rnd);
        L.pants = ch(0.6) ? pick(JEANS, rnd) : pick(PANTS, rnd);
        if (ch(0.3)) sneakers();
      }
    } else {
      if (!fan) {
        L.shirt = pick(MAN_TOP, rnd);
        const c = rnd();
        if (c < 0.12) L.pat = PAT.POLO; else if (c < 0.2) L.pat = PAT.RAYAS; else if (c < 0.26) L.pat = PAT.RAGLAN;
        else if (c < 0.3 && !ctx.centro) L.pat = PAT.CUADROS;
        if (ctx.barrio && ch(0.22)) { L.pat = PAT.BIVIDI; L.sleeve = MANGA.SIN; }
      }
      if (ctx.barrio) {
        if (ch(0.62)) { L.pants = pick(SPORT.concat(SHORTS), rnd); L.hem = ch(0.7) ? BASTA.PANTALONETA : BASTA.BERMUDA; L.stripe = ch(0.35); }
        else L.pants = pick(JEANS, rnd);
        if (ch(0.72)) sneakers(); else L.shoe = pick(SANDAL, rnd);
      } else {
        lower(0.28, 0, 0);
        if (ch(0.5)) sneakers();
      }
    }
    // gorra: de día bastante más; con la camiseta del equipo, a veces del mismo color
    if (ch(day ? (ctx.barrio ? 0.5 : 0.4) : 0.1) && L.pat !== PAT.TRAJE) { L.hat = 'cap'; L.hatCol = fan && ch(0.6) ? L.team.cap : pick(CAP, rnd); }
    if (day && ch(0.12)) L.glasses = true;
  } else if (kind === 'woman') {
    if (ctx.centro && !fan) {
      const k = rnd();
      if (k < 0.12) { L.pat = PAT.TRAJE; L.shirt = pick(SUIT.concat(['#8a1c2c', '#6c757d']), rnd); L.trim = '#f4f1e8'; L.sleeve = MANGA.LARGA;
        if (ch(0.5)) { L.skirt = L.pants = L.shirt; L.hem = BASTA.NADA; } else L.pants = L.shirt;
        L.shoe = pick(FORMAL, rnd); }
      else { L.shirt = pick(WOMAN_TOP, rnd); lower(0.04, 0.32, 0.18); L.shoe = pick(SANDAL.concat(FORMAL), rnd); if (ch(0.15)) L.pat = PAT.RAYAS; }
    } else {
      if (!fan) { L.shirt = pick(WOMAN_TOP, rnd); if (ch(0.12)) L.pat = PAT.RAYAS; if (ch(0.18)) L.sleeve = MANGA.SIN; }
      if (ctx.barrio) {
        const c = rnd();
        if (c < 0.3) { L.pants = pick(SHORTS.concat(JEANS), rnd); L.hem = BASTA.CORTO; }
        else if (c < 0.5) { L.pants = pick(LICRA, rnd); L.slim = true; L.hem = ch(0.5) ? BASTA.CAPRI : BASTA.LARGO + 0.03; }
        else if (c < 0.62 && !fan) { L.skirt = L.shirt = L.pants = pick(DRESS, rnd); L.hem = BASTA.NADA; }
        else L.pants = pick(JEANS, rnd);
        if (ch(0.6)) sneakers(); else L.shoe = pick(SANDAL, rnd);
      } else {
        if (fan) { L.pants = ch(0.6) ? pick(JEANS, rnd) : pick(LICRA, rnd); L.slim = L.pants !== undefined && LICRA.includes(L.pants); }
        else lower(0.1, 0.2, 0.22);
        if (ch(0.45)) sneakers(); else L.shoe = pick(SANDAL, rnd);
      }
    }
    if (day && ch(0.45)) L.glasses = true;
    if (!day && ch(0.04)) L.glasses = false;
  } else if (kind === 'teen') {
    if (!fan) { L.shirt = pick(TEEN_TOP, rnd); if (ch(0.15)) L.pat = PAT.RAGLAN; }
    if (fem) {
      if (ctx.barrio && ch(0.35)) { L.pants = pick(LICRA, rnd); L.slim = true; L.hem = BASTA.CAPRI; }
      else lower(0.3, 0.12, 0.08);
      if (day && ch(0.3)) L.glasses = true;
    } else {
      if (ctx.barrio || ch(0.4)) { L.pants = pick(SPORT.concat(SHORTS), rnd); L.hem = BASTA.PANTALONETA; L.stripe = ch(0.4); }
      else L.pants = pick(JEANS, rnd);
      if (ch(day ? 0.55 : 0.25)) { L.hat = 'cap'; L.hatCol = fan && ch(0.6) ? L.team.cap : pick(CAP, rnd); }
    }
    if (ch(0.85)) sneakers();
  } else if (kind === 'old') {
    if (fem) {
      if (!fan) L.shirt = pick(WOMAN_TOP.concat(OLD_TOP), rnd);
      lower(0, 0.3, 0.38);
      L.shoe = pick(SANDAL, rnd);
      if (day && ch(0.25)) L.glasses = true;
    } else {
      if (!fan) {
        L.shirt = pick(OLD_TOP, rnd);
        if (ch(ctx.centro ? 0.5 : 0.3)) { L.pat = PAT.GUAYABERA; L.shirt = pick(GUAYA, rnd); }
      }
      lower(ctx.barrio ? 0.4 : 0.12, 0, 0);
      L.shoe = pick(ctx.barrio ? SANDAL.concat(CASUAL_SHOE) : FORMAL.concat(CASUAL_SHOE), rnd);
      if (ch(day ? 0.5 : 0.25)) { L.hat = 'straw'; L.hatCol = pick(STRAW, rnd); }
      else if (day && ch(0.25)) { L.hat = 'cap'; L.hatCol = pick(CAP, rnd); }
    }
  } else {
    // niños: muchos con uniforme de escuela (camisa blanca, pantalón o falda azul marino) y mochila
    if (!fan && ch(day ? 0.4 : 0.1)) {
      L.shirt = '#f7f7f2'; L.pat = PAT.POLO; L.trim = '#f7f7f2'; L.shoe = '#111111';
      if (fem) { L.skirt = L.pants = '#1d3557'; L.hem = BASTA.NADA; } else L.pants = '#1d3557';
    } else {
      if (!fan) L.shirt = pick(KID, rnd);
      if (fem) lower(0.3, 0.2, 0.2); else { L.pants = pick(SHORTS, rnd); L.hem = ch(0.7) ? BASTA.PANTALONETA : BASTA.LARGO; }
      sneakers();
    }
    if (!fem && day && ch(0.25)) { L.hat = 'cap'; L.hatCol = fan ? L.team.cap : pick(CAP, rnd); }
  }
  return L;
}

// ---------- los que trabajan con uniforme (su cuerpo 3D, en peatonropa.js)
function electrico(L) { // CNEL: camisa celeste de manga larga, jean, casco blanco y botas
  Object.assign(L, { oficio: 'cnel', shirt: '#86abdb', trim: '#d8e84a', sleeve: MANGA.LARGA, pants: '#2b4a70', hat: 'cap', hatCol: '#f4f4f0', glasses: true, shoe: '#5a3826', acc: null });
  return L;
}
const JUGOS = ['#1fb8c4', '#e84a8a', '#ff9f1c', '#3bb273', '#7768ae', '#e15554', '#f2c14e', '#2d7dd2'], LICRA_V = ['#5b5e64', '#26282e', '#33415c', '#4a4e57', '#5a3a4a'];
export function vendedora(L) { // la que atiende un puesto: visera blanca, mandil y licras
  Object.assign(L, { oficio: 'jugos', shirt: JUGOS[Math.floor(L.seed * 997) % JUGOS.length], pat: 0, team: null, sleeve: MANGA.LARGA, skirt: null, pants: LICRA_V[Math.floor(L.seed * 331) % LICRA_V.length], slim: true, hem: BASTA.LARGO, stripe: false, hat: 'cap', hatCol: '#f4f4f0', glasses: false, shoe: '#f2f2f2', sole: true });
  return L;
}

// ---------- vestimenta indígena de la Sierra (Otavalo, Chibuleo, Salasaca, Saraguro, Cañar…), simplificada
const SHAWL = ['#c8102e', '#b3122a', '#d62839', '#6b2d8c', '#5a2378', '#8e2c8a', '#1b1b2a', '#2a1d3a', '#e0457b'];
const PONCHO = ['#c41e24', '#b51b22', '#d32f2f', '#a3161c', '#c41e24', '#1f2a5a'];
const NECK = ['#d4a52a', '#e0b23a', '#c8321e', '#d8452a', '#d4a52a'];
const BLOUSE = ['#fbfaf5', '#ffffff', '#f6f3ea'];
const INDIG_HAIR = ['#0f0c0a', '#16110d', '#1b1b1b'];
function indigena(L, rnd) {
  const ch = (p) => rnd() < p;
  const { kind, fem } = L;
  L.indig = true;
  L.hair = L.kind === 'old' && ch(0.5) ? L.hair : pick(INDIG_HAIR, rnd);
  L.beard = false;
  L.glasses = false;
  if (L.acc === 'backpack' || L.acc === 'umbrella') L.acc = fem && ch(0.4) ? 'bag' : null;
  L.sleeve = MANGA.LARGA; L.pat = 0;
  if (fem) {
    L.hairStyle = 'braid';
    L.shirt = pick(BLOUSE, rnd);
    L.skirt = L.pants = ch(0.85) ? '#141414' : pick(['#1d2340', '#2a1d3a'], rnd);
    L.longSkirt = true; L.hem = BASTA.NADA;
    L.shawl = pick(SHAWL, rnd);
    L.necklace = kind === 'kid' && ch(0.5) ? null : pick(NECK, rnd);
    L.shoe = '#151515'; L.sole = false;
  } else {
    L.hairStyle = kind === 'kid' || ch(0.75) ? 'braid' : 'short';
    L.shirt = L.pants = pick(BLOUSE, rnd);
    L.hem = BASTA.LARGO; // el pantalón blanco hasta el tobillo
    L.poncho = pick(PONCHO, rnd);
    L.shoe = '#efece4'; L.sole = false; // alpargatas blancas
  }
  // sombrero de paño negro o blanco (en algunos pueblos también gris o café)
  if (ch(kind === 'kid' ? 0.6 : 0.9)) { L.hat = 'felt'; L.hatCol = ch(0.6) ? '#151515' : ch(0.75) ? '#f1efe8' : pick(['#5a5a5a', '#4a3424'], rnd); }
  return L;
}
