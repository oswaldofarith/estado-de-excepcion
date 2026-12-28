// Las variantes de los peatones en 3D (peatones3d.js): cómo se ve cada persona de la multitud cuando le toca uno de los siete cuerpos.
// La ropa no se decide aquí: es la que ya le puso el barrio y la hora (ropa.js, discoteca.js, barrio.js). Aquí se escoge el cuerpo que
// mejor le va y se pasa esa ropa a colores y cortes que el sombreador pinta sobre la tela, la piel y el pelo del modelo.
// Sin three ni DOM, para poder probarlo en Node.
import { PAT, MANGA } from './ropa.js';

const BSC = 'hincha-barcelona', EME = 'hincha-emelec', SEN = 'senora-vestido', AFR = 'hombre-afroecuatoriano', MAY = 'hombre-mayor-guayabera', MUJ = 'mujer-curvilinea', NIN = 'nino-7-anos';

// lo que el sombreador necesita saber de cada modelo (sale de pipeline/peatones/2-zonas.py)
// L: cuánta luz tiene de por sí cada zona [arriba, abajo, pelo, detalles, zapatos] · S: su color de piel · pelo: desde qué altura lo que
// no es piel ni ropa es pelo · ojos: altura de los ojos · bra: desde qué distancia al centro es brazo
const Y = (v) => (v + 0.5) * 1.86;
export const TELA = {
  [BSC]: { L: [0.51, 0.057, 0.015, 0.022, 0.076], S: [0.445, 0.202, 0.112], pelo: Y(0.345), ojos: Y(0.421), bra: 0.2 },
  [EME]: { L: [0.071, 0.022, 0.016, 0.357, 0.02], S: [0.392, 0.191, 0.12], pelo: Y(0.345), ojos: Y(0.421), bra: 0.2 },
  [SEN]: { L: [0.435, 0.251, 0.032, 0.086, 0.038], S: [0.451, 0.212, 0.117], pelo: Y(0.345), ojos: Y(0.417), bra: 0.215, vestido: true, gafas: 0.94 },
  [AFR]: { L: [0.486, 0.034, 0.015, 0.026, 0.024], S: [0.212, 0.093, 0.06], pelo: Y(0.36), ojos: Y(0.428), bra: 0.2 },
  [MAY]: { L: [0.673, 0.217, 0.207, 0.058, 0.032], S: [0.418, 0.198, 0.117], pelo: Y(0.345), ojos: Y(0.414), bra: 0.205 },
  [MUJ]: { L: [0.196, 0.059, 0.015, 0.05, 0.078], S: [0.521, 0.25, 0.153], pelo: Y(0.1), ojos: Y(0.422), bra: 0.19, roja: true, gafas: 0.82 },
  [NIN]: { L: [0.349, 0.065, 0.014, 0.05, 0.12], S: [0.468, 0.212, 0.12], pelo: Y(0.3), ojos: Y(0.374), bra: 0.19 },
};

// ---------- los colores, en un solo número cada uno ----------
const cache = new Map();
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const rgb = (hex) => { let c = cache.get(hex); if (!c) { const n = parseInt(String(hex).replace('#', ''), 16) || 0; cache.set(hex, (c = [lin((n >> 16) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)])); } return c; };
const junta = (c) => { const b = c.map((v) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255)); return b[0] + b[1] * 256 + b[2] * 65536; };
export const empaca = (hex) => (hex ? junta(rgb(hex)) : -1); // −1: se queda como en el modelo
const suerte = (seed, k) => { const v = Math.sin((seed + 1) * (k * 12.9898 + 78.233)) * 43758.5453; return v - Math.floor(v); }; // siempre la misma para la misma persona
export const parecidos = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(...p.map((v, i) => Math.sqrt(v) - Math.sqrt(q[i]))) < 0.2; };

// ---------- qué cuerpos le quedan, del que mejor le va al que menos ----------
export function cuerpos(L) {
  const s = suerte(L.seed, 1), orden = (l) => l.map(([id, p]) => [id, p * (0.35 + suerte(L.seed, id.length))]).sort((a, b) => b[1] - a[1]).map((v) => v[0]);
  const corto = L.hem > 0.2 && L.hem < 1.2; // pantaloneta, bermuda, short o capri
  if (L.kind === 'kid') return [NIN];
  if (L.fem) {
    if (L.longSkirt) return [SEN, MUJ];
    if (L.skirt) { // vestido o falda: la señora es la del vestido; el corto también le queda a la mujer joven
      if (L.fiesta || (L.kind !== 'old' && s < 0.45)) return [MUJ, SEN];
      return [SEN, MUJ];
    }
    return [MUJ];
  }
  if (L.poncho) return orden([[MAY, 1], [AFR, 0.8], [BSC, 0.8]]);
  if (L.pat === PAT.BARCELONA) return corto ? [EME, BSC] : [BSC, AFR];
  if (L.pat === PAT.EMELEC) return corto ? [EME] : [EME, BSC];
  if (L.pat === PAT.GUAYABERA) return L.kind === 'old' ? [MAY, AFR] : orden([[MAY, 1], [AFR, 0.9]]);
  if (L.kind === 'old') return corto ? orden([[MAY, 1.4], [EME, 0.4]]) : orden([[MAY, 1.6], [AFR, 0.7]]);
  if (L.pat === PAT.TRAJE || L.pat === PAT.POLO || L.sleeve === MANGA.LARGA || L.sleeve === MANGA.TRES4) return orden([[AFR, 1], [MAY, 0.9], [BSC, 0.6]]);
  if (L.hairStyle === 'none') return orden([[AFR, 1.2], [EME, 0.7]]);
  return corto ? orden([[EME, 1.3], [AFR, 0.6], [BSC, 0.5]]) : orden([[BSC, 1.1], [AFR, 0.9], [EME, 0.5], [MAY, 0.5]]);
}

// los cortes que entiende el sombreador (los de ropa.js, más el estampado del pecho)
export const ESTAMPA = 12, ESTAMPA2 = 13;

// la ropa de esta persona sobre el cuerpo id: 16 números para la fila de la textura (4 texeles)
//  0-3 piel, arriba, abajo, pelo · 4-7 detalles, zapatos, adorno, corte · 8-11 dónde termina el pantalón, manga, cintura o correa, pierna larga
//  12-15 ancho, curvas de menos, barriga, qué lleva en la cabeza (0 nada, 1 gorra, 2 sombrero)
export function viste(L, id, out = new Float32Array(16)) {
  const s = (k) => suerte(L.seed, k), joven = L.kind === 'teen';
  let pat = L.pat || 0, arriba = L.shirt, abajo = L.pants, adorno = L.trim, detalle, hem = 0, manga = 0, cintura = 0, largo = 0, pelo = L.hair;
  if (L.hairStyle === 'none') pelo = L.skin;
  else if (pelo === '#e4e2dc') pelo = '#b9b7b1'; // muy blanco, el bigote brilla de noche
  // ---- mangas
  if (L.sleeve === MANGA.LARGA || L.sleeve === MANGA.TRES4) manga = L.sleeve === MANGA.LARGA ? 1 : 2;
  else if (L.sleeve === MANGA.SIN) manga = 3;
  // ---- de la cintura para abajo
  if (L.skirt || L.longSkirt) {
    abajo = L.skirt;
    if (id === SEN) { hem = 0; if (L.skirt !== L.shirt) cintura = 1; }
    else if (id === MUJ) hem = L.longSkirt ? 0.3 : 0.78;
    else hem = 0.72;
  } else if (L.hem > 0.2) hem = Math.min(0.72, L.hem + 0.02);
  if (hem < 0.2) { hem = 0; if (id === EME || id === NIN) largo = 1; }
  else if (id === EME || id === NIN) { hem = 0; if (L.hem < 0.42) largo = 2; } // ya vienen con pantalón corto
  if (id === NIN && L.skirt) { hem = 0.9; largo = 0; } // la niña con falda: el pantalón corto del modelo no asoma por debajo
  if (id === SEN && !L.skirt) cintura = 1;
  // ---- los que ya vienen con la camiseta del equipo la conservan tal cual
  detalle = null;
  if ((id === BSC && pat === PAT.BARCELONA) || (id === EME && pat === PAT.EMELEC)) { arriba = null; pat = 0; manga = 0; }
  else {
    if (id === BSC) detalle = pat === PAT.BARCELONA || pat === PAT.POLO || pat === PAT.RAGLAN ? adorno : L.shirt; // cuello y puños
    else if (id === EME) detalle = -2; // la banda cruzada de su camiseta sigue el diseño de la nueva
    else if (id === SEN) detalle = L.acc === 'bag' ? L.accCol : CARTERA[Math.floor(s(5) * CARTERA.length)];
    else detalle = CORREA[Math.floor(s(6) * CORREA.length)];
    // una camiseta lisa puede llevar un estampado en el pecho
    if (!pat && !L.skirt && !L.fiesta && !L.indig && L.kind !== 'old' && manga === 0 && (id === BSC || id === EME || id === MUJ || id === NIN)) {
      const e = s(7); if (e < 0.22) pat = ESTAMPA; else if (e < 0.36) pat = ESTAMPA2;
      if (pat && parecidos(adorno, arriba)) adorno = parecidos(arriba, '#ffffff') ? '#1d3557' : '#ffffff';
    }
    if (pat === PAT.RAYAS && parecidos(adorno, arriba)) adorno = parecidos(arriba, '#ffffff') ? '#1d3557' : '#ffffff';
    if (id === SEN) { // el vestido: con flores, o de un solo color
      const flor = !L.fiesta && !L.longSkirt && s(8) < 0.6;
      adorno = flor ? FLOR[Math.floor(s(9) * FLOR.length)] : null;
      if (flor && parecidos(adorno, L.skirt || L.shirt)) adorno = '#ffffff';
    }
  }
  if (L.fem && L.kind !== 'kid' && L.fiesta && id === MUJ && L.skirt === L.shirt) manga = 3;
  // en los demás la cintura no hace falta: ahí va el color de la correa de la cartera (o, en negativo, de los tirantes de la mochila)
  if (id !== SEN) cintura = L.acc === 'bag' ? empaca(L.accCol) + 1 : L.acc === 'backpack' ? -empaca(L.accCol) - 1 : 0;
  // ---- la forma
  let ancho = id === MUJ ? 0.84 + s(2) * 0.16 : id === SEN ? (L.kind === 'old' ? 0.9 + s(2) * 0.12 : 0.8 + s(2) * 0.12) : 0.93 + s(2) * 0.12;
  if (joven) ancho *= 0.9;
  const curva = id === MUJ ? (L.fiesta ? 0.35 : joven ? 1 : 0.25 + s(3) * 0.75) : 0;
  const gorra = L.hat === 'cap' ? 1 : L.hat ? 2 : 0;
  out.set([empaca(L.skin), empaca(arriba), empaca(abajo), empaca(pelo), detalle === -2 ? -2 : empaca(detalle), empaca(L.shoe), empaca(adorno), pat, hem, manga, cintura, largo, ancho, curva, (L.belly || 0) * (id === MUJ ? 0.5 : 1), gorra]);
  return out;
}
const CARTERA = ['#3a2a20', '#7a4b2a', '#111111', '#a0522d', '#c9a27c', '#8a1c2c', '#2b2d42'];
const CORREA = ['#1c1410', '#3b2a1e', '#111111', '#5c3a22'];
const FLOR = ['#ffffff', '#f2c14e', '#e84a8a', '#1d3557', '#f6e7d8', '#c9184a', '#2a9d8f'];
// tal como llegó el modelo (los siete de siempre)
export const ORIGINAL = Float32Array.from([-1, -1, -1, -1, -1, -1, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0]);

// otra camiseta para quien quedaría igual a la persona de al lado (nunca a un hincha, a un uniforme ni a un traje)
const OTRAS = ['#2d7dd2', '#e15554', '#3bb273', '#f2c14e', '#ffffff', '#1d3557', '#7768ae', '#ff9f1c', '#444b55', '#9fc3e6', '#8a3b3b', '#2a9d8f'];
export function cambiaCamiseta(L, cerca) {
  if (L.team || L.indig || L.fiesta || L.pat === PAT.TRAJE || L.pat === PAT.GUAYABERA || (L.fixed && L.fixed.shirt) || L.shirt === '#f4f4f0' || L.shirt === '#f7f7f2') return false;
  const n = Math.floor(suerte(L.seed, 11) * OTRAS.length);
  for (let k = 0; k < OTRAS.length; k++) {
    const c = OTRAS[(n + k) % OTRAS.length];
    if (cerca.some((o) => parecidos(o, c))) continue;
    if (L.skirt === L.shirt) L.skirt = L.pants = c;
    L.shirt = c; return true;
  }
  return false;
}
