// Los seis sectores grandes del panel de administración (admin.js), para la frecuencia de cada carro en el
// tráfico: Aurora, Daule, Durán Sur, Oeste, Norte y Centro de Guayaquil. Son cajas aproximadas en metros del
// juego (x al este, z al sur; el centro de Guayaquil está cerca de 0,0), no los límites oficiales:
// - Durán Sur: la orilla este del Babahoyo al sur de Samborondón (Durán, El Recreo, la vía a Yaguachi y la Isla Santay);
// - Aurora: lo de más al norte, de La Aurora y La Joya a Villa Club y el norte de Samborondón;
// - Daule: la vía a Daule, de Bastión Popular y Pascuales hacia el norte, y el extremo noroeste;
// - Oeste: Los Ceibos, la vía a la Costa, Prosperina, Mapasingue, el Suburbio y la Isla Trinitaria;
// - Centro: el centro y el sur (Centro Sur, Guasmo, La Floresta, el puerto);
// - Norte: lo demás (Urdesa, Kennedy, Alborada, Sauces, Samanes, Garzota y Samborondón).
export const SECTORES = [
  ['aurora', 'Aurora'],
  ['daule', 'Daule'],
  ['duran', 'Durán Sur'],
  ['oeste', 'Oeste'],
  ['norte', 'Norte'],
  ['centro', 'Centro de Guayaquil'],
];
export function sectorOf(x, z) {
  if (x > 1600 && z > -3400) return 'duran';
  if (z < -14300) return x < -6500 ? 'daule' : 'aurora';
  if (z < -9000 && x < -2700) return 'daule';
  if (x < -4100) return 'oeste';
  if (z > -1000) return 'centro';
  return 'norte';
}
