// Zona y nivel de cada barrio, a partir del nombre del sector (data/sectors.json) y de la posición.
// Sin three.js: lo usan facades.js en el juego y pipeline/build-laderas.mjs.
export const RE_CENTRO = /^Centro$|^Centro Sur$|Las Peñas|Cerro Santa Ana|Cerro del Carmen|Del Astillero|Orellana|Barrio Garay|Barrio Centenario|Barrio del Maestro|Barrio las Vegas|Barrio Cuba|^Cuba$|Puerto Lisa|Bellavista$/;
export const RE_POP = /Guasmo|Suburbio|Floresta|Trinitaria|Batall[oó]n|Cristo del Consuelo|Basti[oó]n|Fort[ií]n|Prosperina|Mapasingue|Cooperativa|Precoop|Pre Cooperativa|Socio Vivienda|Pascuales|Fertisa|Pradera|Los Esteros|Febres Cordero|Monte Sina|Mucho Lote|Valerio Estacio|Roldós|Paquisha|Malvinas|Bananeros|Cisne|La Chala|Letamendi|García Moreno|Abel Gilbert|Pedregal|Cueva del Lobo|Mogoll[oó]n|Jacobito|Juan Montalvo|Esmeraldas Libre|Isla|Nueva Frontera|Paracaidistas|Voluntad de Dios|Unidos por la Paz|Juan Pendola|Jaime Nebot|Francisco Jacome|Patria y Libertad|Pie de Lucha|Fortaleza|Caracol|Cóndor|El Salitral|San Eduardo|Mi casa|Para[ií]so de la Flor|Toral|Hogar de Cristo|Valle Esperanza|Sueño Guayaquile|Las Piscinas|Sinah/i;
export const RE_NORTE = /Urdesa|Kennedy|Garzota|Alborada|Sauces|Samanes|Ceibos|Miraflores|Atarazana|Bolivariana|Vergeles|Orquídeas|Guayacanes|Puerto Azul|Ciudad del Río|Puerto Santa Ana|Colinas|Simón Bolívar|Santa Leonor|Ciudadela|Villa Club|Metrópolis|La Joya|Romareda|Entre Ríos|Puntilla|Castellana|FAE|IETEL|Huancavilca|Acacias|Saiba|Vernaza|Adace|Ferroviaria|Paraíso|Los Rosales|Mirador|Las Américas|Brisas|Acuarela|Bosques|Lomas de Urdesa|Rioja|Villa Italia|Mocolí|Parque|Jardines|Plaza|Condado|Laguna|Lago|Río/i;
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
export const RE_ALTO = /Samborond|Puntilla|Entre R[ií]os|Ceibos|Santa Cecilia|Los Olivos|Olimpus|Las Cumbres|Lomas de Urdesa|Puerto Azul|Belohorizonte|Bosques de la Costa|Portofino|TerraNostra|Tarragona|Vilanova|Pedrables|Bonanova|Laguna Dorada|Castelago|Biblos|Matices|Casole|Volare|Mocol[ií]|Porto Vita|Porto Acqua|River Park|Plaza Madeira|Isla Sol|Lago Sol|Riona/i;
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
// la vía a Salitre y el norte de Samborondón hasta el peaje y el PAN (pipeline/sambonorte.mjs): clase media, salvo
// las de nombre en RE_ALTO
const inSamboNorte = (x, z) => x > 1500 && x < 10500 && z > -19300 && z < -14100;
const tierCache = new Map();
export function tierOf(name, x, z, zone = zoneOf(name)) {
  if (zone === 'centro') return 'centro';
  if (zone === 'popular') return 'popular';
  if (inSamborondon(x, z) || inViaCosta(x, z)) return 'alto';
  if (inLaAurora(x, z)) return 'medio';
  if (inLaJoya(x, z)) return name && RE_ALTO.test(name) ? 'alto' : 'medio';
  if (inVillaClub(x, z)) return name && RE_ALTO.test(name) ? 'alto' : 'medio';
  if (inSamboNorte(x, z)) return name && RE_ALTO.test(name) ? 'alto' : 'medio';
  if (!name) return 'mixto';
  let t = tierCache.get(name);
  if (!t) { t = RE_ALTO.test(name) ? 'alto' : zone === 'norte' ? 'medio' : 'mixto'; tierCache.set(name, t); }
  return t;
}
