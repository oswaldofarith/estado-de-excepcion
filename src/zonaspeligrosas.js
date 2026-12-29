// Los barrios más peligrosos de Guayaquil: ahí la Policía patrulla además en parejas, dos en la misma moto (police.js).
// Es una lista del juego, no una clasificación oficial. Sale de los distritos y barrios que nombra la prensa con cifras del
// Ministerio del Interior: Primicias, 3 de diciembre de 2025 (distritos Nueva Prosperina, Pascuales, Portete, Esteros y Sur,
// enero a octubre de 2025), Expreso, 28 de febrero de 2026 (los mismos cinco distritos) y El Comercio (Monte Sinaí y los Guasmos).
// Durán, que es otra ciudad, no está. Para quitar o agregar uno basta con su línea: contornos de data/sectors.json (c), nombres
// de barrio (n), un recuadro (r: x0, z0, x1, z1) o un contorno propio (p), como en mototaxi.js; "de" usa el de ese sector.
import { SECTORES_MOTOTAXI, buscaSector } from './mototaxi.js';

const de = (...ids) => ids.map((id) => SECTORES_MOTOTAXI.find((s) => s.id === id));
const zona = (nombre, ...partes) => partes.map((s) => ({ ...s, id: nombre }));
export const ZONAS_PELIGROSAS = [
  ...zona('Paraíso de la Flor', ...de('paraiso')),
  ...zona('Flor de Bastión', ...de('bastion')),
  ...zona('Socio Vivienda', ...de('socio')),
  ...zona('Monte Sinaí', ...de('sinai')),
  ...zona('Bastión Popular', ...de('popular')),
  ...zona('Los Vergeles y Las Orquídeas', { c: ['Los Vergeles', 'Ciudadela Las Orquídeas'] }),
  ...zona('San Francisco', ...de('sanfrancisco')), // junto a la Penitenciaría
  ...zona('Pascuales', ...de('pascuales', 'nicolas')),
  ...zona('Isla Trinitaria', ...de('trinitaria')),
  ...zona('Las Malvinas', { c: ['Luz del Guayas'] }), // con Esmeraldas Libre y Jacobito Bucaram
  ...zona('El Guasmo', ...de('guasmo')), // con la Unión de Bananeros
  ...zona('La Floresta', { c: ['La Floresta', 'La Floresta 1', 'La Floresta 2', 'La Floresta 3'] }),
  ...zona('Suburbio', { c: ['Batallón del Suburbio', 'Puerto Lisa', 'Estero Salado', 'Abel Gilbert'], n: /^Cristo del Consuelo$/ }), // con El Cisne
  ...zona('Nueva Prosperina', ...de('toral', 'fortin', 'aledanas')), // las cooperativas del noroeste: lo que queda del distrito
];
export const NOMBRES_ZONAS = [...new Set(ZONAS_PELIGROSAS.map((s) => s.id))];
// el nombre de la zona peligrosa donde queda este punto, o null
export const zonaPeligrosa = (sectors, x, z) => (sectors ? buscaSector(ZONAS_PELIGROSAS, sectors, x, z) : null);
