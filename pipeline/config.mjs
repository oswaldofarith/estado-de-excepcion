// Zona del prototipo: centro de Guayaquil (Malecón 2000, Las Peñas, Cerro Santa Ana, 9 de Octubre).
// Para crecer la ciudad, amplía BBOX y vuelve a correr el pipeline.
export const BBOX = { south: -2.2075, west: -79.8960, north: -2.1760, east: -79.8710 };
// Origen del sistema de coordenadas local (metros). x = este, z = sur, y = arriba.
export const ORIGIN = { lat: -2.1917, lon: -79.8835 };
export const CHUNK = 200; // tamaño de cada chunk en metros
export const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
