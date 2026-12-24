// Los ocho sectores grandes del panel de administración (admin.js), para la frecuencia de cada carro en el tráfico
// y de la gente que camina: Norte, Samborondón, Daule, Durán, Oeste, Vía a la Costa, Centro y Sur. Los límites
// son aproximados, en metros del juego (x al este, z al sur; el centro de Guayaquil está cerca de 0,0), y siguen
// los ríos del mapa donde los hay; no son los límites oficiales:
// - Samborondón: la tierra entre el Daule y el Babahoyo, de La Puntilla a la vía a Salitre, el PAN y Nuevo
//   Samborondón, con la Isla Mocolí;
// - Daule: La Aurora, al norte del Daule (Villa Italia, La Rioja, La Joya, Villa del Rey y Villa Club, hasta Casole);
// - Durán: todo lo que queda al otro lado del Babahoyo y del Guayas, del Peñón del Río y El Recreo a la vía a
//   Yaguachi y el sur, con la Isla Santay;
// - Vía a la Costa: de Puerto Azul y Belohorizonte hacia el oeste;
// - Oeste: Los Ceibos, Bellavista, San Eduardo, Mapasingue, Prosperina, Socio Vivienda y el noroeste al oeste de la
//   vía a Daule (El Fortín, Flor de Bastión, Sergio Toral, Monte Sinaí);
// - Centro: del Cerro Santa Ana, Las Peñas y Puerto Santa Ana al sur hasta el Centro Sur, con Orellana y Garay;
// - Sur: del Centro Sur y el Barrio Centenario al Guasmo y el puerto, el Suburbio y la Isla Trinitaria;
// - Norte: lo demás de Guayaquil (Urdesa, Kennedy, Alborada, Sauces, Samanes, Mucho Lote, Metrópolis, Bastión
//   Popular, Pascuales y la vía a Daule hasta El Pantanal).
// Hasta diciembre de 2026 eran seis (aurora, daule, duran, oeste, norte, centro): adminprefs.js pasa los ajustes
// guardados con esos a estos (oldSectors).
export const SECTORES = [
  ['norte', 'Norte'],
  ['samborondon', 'Samborondón'],
  ['daule', 'Daule'],
  ['duran', 'Durán'],
  ['oeste', 'Oeste'],
  ['costa', 'Vía a la Costa'],
  ['centro', 'Centro'],
  ['sur', 'Sur'],
];

// la tierra entre el Daule y el Babahoyo (Samborondón y La Aurora): baja por el Daule desde la confluencia, sigue
// su meandro al sur de La Aurora, sube por el Daule (Los Lojas queda de este lado) hasta el borde del mapa y vuelve por el Babahoyo
const ENTRE_RIOS = [
  1700, -3300, 1250, -4000, 1150, -4500, 1050, -5000, 1000, -5500, 850, -6000, 700, -6500, 700, -7000, 800, -7500,
  800, -8000, 850, -8500, 600, -9000, 250, -9500, 50, -10000, -200, -10500, -500, -11000, -850, -11500, -1000, -12000,
  -1100, -12500, -1150, -13000, -1050, -13500, -450, -14000, 0, -14500, 100, -14900, -1000, -15150, -2100, -15150,
  -2850, -15350, -4500, -14350, -4600, -14150, -6150, -14200, -6170, -15650, -5890, -16030, -5390, -16140, -5220, -16500,
  -5220, -16760, -5390, -16980, -5720, -17370, -5970, -17640, -6080, -17760, -6080, -18420, -6000, -18700, -6000, -19090,
  -6280, -19370, -6610, -19310, -7060, -18980, -7390, -19030, -7780, -19310, -8110, -19650, -8200, -19810, -8200, -20920,
  -8700, -21500,
  13000, -21500, 13000, -17800, 9600, -17650, 9000, -17000, 8700, -16000, 8450, -15000, 8650, -14000, 9100, -13000,
  9850, -12500, 10200, -12000, 10300, -11250, 9700, -10600, 7000, -10750, 5000, -10900, 3750, -10700, 3750, -10000,
  3750, -9500, 3800, -9000, 3850, -8500, 3600, -8000, 3550, -7500, 3750, -7000, 3900, -6500, 4000, -6000, 4000, -5500,
  3900, -5000, 3700, -4500, 3400, -4000, 2500, -3500,
];
// el Guayas, al sur de la confluencia: lo que queda al este es Durán (con la Isla Santay)
const GUAYAS = [[-3300, 1500], [-2000, 1850], [-1000, 1800], [0, 1000], [1000, 1000], [2000, 450], [3000, 250],
  [4000, 600], [5000, 1100], [6000, 1800], [7000, 1600], [8000, 1650], [9000, 1500], [12000, 1450]];
// la vía a Daule: lo que queda al oeste es el noroeste (Oeste); la vía y lo de su lado este, el Norte
const VIA_DAULE = [[-9000, -6400], [-11500, -7200], [-16500, -8000], [-19800, -9200], [-21500, -10200]];

const along = (l, z) => {
  if (z <= l[0][0]) return l[0][1];
  for (let i = 1; i < l.length; i++) if (z <= l[i][0]) { const [z0, x0] = l[i - 1], [z1, x1] = l[i]; return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0); }
  return l[l.length - 1][1];
};
const alongDown = (l, z) => along(l.map(([a, b]) => [-a, b]), -z); // para listas con z que baja
function inside(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const zi = p[i + 1], zj = p[j + 1];
    if (zi > z !== zj > z && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c;
  }
  return c;
}

export function sectorOf(x, z) {
  if (z < -3300) {
    if (inside(x, z, ENTRE_RIOS)) return z < -13900 && x < 1500 ? 'daule' : 'samborondon';
    if (x > 2000) return 'duran';
  } else if (x > along(GUAYAS, z)) return 'duran';
  if (x < -9000 && z > -4300 && (x < -12000 || z < 2500)) return 'costa';
  if (z < -9000) return x < alongDown(VIA_DAULE, z) ? 'oeste' : 'norte';
  if (z < -1700) return x < -4100 ? 'oeste' : 'norte';
  if (x < -2500) return z > 200 ? 'sur' : 'oeste';
  return z > 1500 ? 'sur' : 'centro';
}

// los sectores de antes y a cuáles de ahora pasa cada uno (el Norte de antes tenía Samborondón; el Oeste, la vía
// a la Costa; el Centro, el sur; la Aurora es el Daule de ahora; el Daule de antes era la vía a Daule)
export const OLD_SECTORS = { aurora: ['daule'], daule: [], duran: ['duran'], oeste: ['oeste', 'costa'], norte: ['norte', 'samborondon'], centro: ['centro', 'sur'] };
