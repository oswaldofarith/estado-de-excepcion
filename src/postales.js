// Postales de Guayaquil para el fondo de las escenas de diálogo de las misiones (talk.js).
// Cada postal tiene dos recortes en public/postales/: <id>.webp (1920x1080, compu y celular acostado)
// y <id>-tel.webp (900x1600, celular en vertical). Se hacen con pipeline/postales.py.
//
// PARA AGREGAR UNA POSTAL:
//   1. python3 pipeline/postales.py <imagen> <id> <foco_x> <foco_y>   (foco: dónde está lo importante, de 0 a 1)
//   2. agrega una línea aquí abajo con el mismo id.
//   3. si quieres que salga en una misión, pon postal: '<id>' en esa misión (src/story.js). Las misiones
//      sin postal van rotando entre todas las de esta lista.
// focus: object-position del recorte de compu (el del celular ya viene centrado en el foco).
export const POSTALES = [
  { id: 'guacamayo', name: 'El Guacamayo', where: 'Av. Benjamín Carrión', focus: '48% 45%' },
  { id: 'iguana', name: 'La Iguana', where: 'Urdesa', focus: '50% 45%' },
  { id: 'mono', name: 'El Mono Machín', where: 'túneles del cerro Santa Ana', focus: '53% 45%' },
];

const byId = Object.fromEntries(POSTALES.map((p) => [p.id, p]));

// la postal de una misión: la que dice la misión, o una de la lista según su número
export function postalFor(mission, index = 0) {
  if (mission && mission.postal && byId[mission.postal]) return byId[mission.postal];
  if (!POSTALES.length) return null;
  return POSTALES[((index % POSTALES.length) + POSTALES.length) % POSTALES.length];
}

export const postalURL = (p, tel = false) => `postales/${p.id}${tel ? '-tel' : ''}.webp`;
