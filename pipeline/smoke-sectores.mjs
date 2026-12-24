// Prueba de los sectores del panel de administración (src/sectores.js) sin navegador: cada barrio de
// data/sectors.json cae en el sector que le toca según su nombre, y los ajustes guardados con los seis sectores
// de antes pasan a los ocho de ahora (src/adminprefs.js). Uso: node pipeline/smoke-sectores.mjs
import fs from 'fs';
import { SECTORES, sectorOf } from '../src/sectores.js';
import { clean } from '../src/adminprefs.js';

let fails = 0;
const check = (what, ok, info = '') => { console.log(`${ok ? 'bien' : 'FALLA'}: ${what}${info ? ' · ' + info : ''}`); if (!ok) fails++; };

const keys = SECTORES.map(([k]) => k);
check('los ocho sectores', keys.join() === 'norte,samborondon,daule,duran,oeste,costa,centro,sur', keys.join());
check('los nombres', SECTORES.map(([, n]) => n).join() === 'Norte,Samborondón,Daule,Durán,Oeste,Vía a la Costa,Centro,Sur');

// qué sector toca a cada barrio, por su nombre (el primero que calce)
const EXP = [
  ['duran', /\(Durán\)|Durán|El Recreo|Santay|Peñón del Río|Héctor Cobos|Ciudad Doral|Panorama|Ferroviaria (I|II|III)$/],
  ['samborondon', /Samborond|Puntilla|Celeste|Mocol|Batán|Buijo|Salitre|Country Club|Castellana|Entre Lagos|Laguna Dorada|Isla Sol|Lago Sol|Terrasol|Entre Ríos|Barranca/],
  ['daule', /Villa Club|La Joya|La Rioja|Villa Italia|Villa del Rey|Villas del Rey|Casa Laguna|Vistana|Casole|Matices/i],
  ['costa', /Puerto Azul|Belohorizonte|Bosques de la Costa|Portofino|Costalmar|Valle Alto|Chongón|Ciudad Olimpo|Laguna Club|Porto Vita|Costa Real|Costasol/],
  ['oeste', /Ceibos|Prosperina|Mapasingue|Socio Vivienda|Fort[ií]n|Flor de Basti|Sergio Toral|Monte Sina|San Eduardo|Bellavista|ESPOL|^El Paraíso|Ciudadela El Paraíso/],
  ['norte', /Urdesa|Kennedy|Alborada|Sauces|Samanes|Garzota|Guayacanes|Vergeles|Orquídeas|Mucho Lote|Metrópolis|Bastión Popular|Pascuales|Atarazana|Terminal Terrestre|Ciudad Santiago|Pantanal|Miraflores/],
  ['centro', /^Centro$|Las Peñas|Cerro Santa Ana|Cerro del Carmen|Puerto Santa Ana|Barrio Orellana|Barrio Garay/],
  ['sur', /Guasmo|Floresta|Trinitaria|Centenario|Centro Sur|Cristo del Consuelo|Puerto Marítimo|Pradera|Malvinas|Puerto Lisa|Febres Cordero|Batallón del Suburbio|Bananeros|Fertisa/],
];
const data = JSON.parse(fs.readFileSync(new URL('../public/data/sectors.json', import.meta.url)));
const places = [
  ...data.polys.map((p) => [p.n, (p.b[0] + p.b[2]) / 2, (p.b[1] + p.b[3]) / 2]),
  ...data.pts.map((p) => [p.n, p.x, p.z]),
  // lugares sin contorno en OSM (los de hud.js), en metros del juego
  ['Los Lojas (Daule)', -6441, -19693, 'daule'], ['Isla Mocolí', 2620, -9500, 'samborondon'], ['Pechiche (Durán)', 4975, -9950, 'duran'],
  ['Guayaquil Country Club', 7900, -14100, 'samborondon'], ['Malecón 2000', 1050, -300, 'centro'], ['Aeropuerto', 300, -3900, 'norte'],
];
const miss = [], seen = {};
for (const [n, x, z, want0] of places) {
  const want = want0 || (EXP.find(([, re]) => re.test(n)) || [])[0];
  if (!want) continue;
  const got = sectorOf(x, z);
  seen[want] = (seen[want] || 0) + 1;
  if (got !== want) miss.push(`${n} (${Math.round(x)}, ${Math.round(z)}): ${got}, no ${want}`);
}
check('cada barrio cae en su sector', !miss.length, miss.length ? miss.join(' · ') : JSON.stringify(seen));
check('hay barrios de los ocho sectores', keys.every((k) => seen[k] > 2), JSON.stringify(seen));

// los ajustes de antes (sin la marca sec) pasan a los sectores de ahora
const viejo = clean({ freq: { m_x: { aurora: 3, daule: 0.5, duran: 0, oeste: 2, norte: 4, centro: 0.25 }, 'ped:*': { daule: 0 } } });
check('ajustes de antes: la Aurora pasa al Daule, el Norte también a Samborondón, el Oeste a la vía a la Costa y el Centro al Sur',
  JSON.stringify(viejo.freq.m_x) === JSON.stringify({ daule: 3, duran: 0, oeste: 2, costa: 2, norte: 4, samborondon: 4, centro: 0.25, sur: 0.25 }), JSON.stringify(viejo.freq));
check('el Daule de antes (la vía a Daule) no pasa a ningún sector de ahora', !viejo.freq['ped:*'], JSON.stringify(viejo.freq['ped:*']));
const nuevo = clean({ sec: 2, freq: { m_x: { daule: 2, sur: 0, samborondon: 3 } } });
check('los ajustes de ahora se quedan como están, también al leerlos otra vez',
  JSON.stringify(clean(clean(nuevo)).freq) === JSON.stringify({ m_x: { daule: 2, sur: 0, samborondon: 3 } }) && clean(viejo).freq.m_x.sur === 0.25, JSON.stringify(nuevo.freq));

console.log(fails ? `${fails} FALLA(S)` : 'todo bien');
process.exit(fails ? 1 : 0);
