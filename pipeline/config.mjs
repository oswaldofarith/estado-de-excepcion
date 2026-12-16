// Zona del juego: del centro de Guayaquil (Malecón 2000, Las Peñas, 9 de Octubre) hacia el norte:
// Atarazana, FAE, aeropuerto, terminal terrestre, Kennedy, Urdesa con el Estero Salado,
// Policentro, San Marino y Mall del Sol; más al norte La Garzota, Alborada, Sauces, Brisas y Acuarela del Río,
// y al este los puentes hacia Samborondón y Durán (lo que queda fuera de KEEP se descarta en build-chunks).
// Para crecer la ciudad, amplía BBOX y vuelve a correr el pipeline.
export const BBOX = { south: -2.2075, west: -79.9200, north: -2.0950, east: -79.8350 };
// Origen del sistema de coordenadas local (metros). x = este, z = sur, y = arriba.
export const ORIGIN = { lat: -2.1917, lon: -79.8835 };
export const CHUNK = 200; // tamaño de cada chunk en metros
export const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
