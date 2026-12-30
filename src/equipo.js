// En qué equipo se juega. Son dos preguntas distintas:
//   esMovil     · ¿es un celular o una tableta? De eso dependen la calidad gráfica, la cámara y los límites del sonido.
//   tactilAlAbrir · ¿el juego empieza con los botones en la pantalla?
// Una PC con pantalla táctil NO es un celular: tiene teclado y ratón, y empieza con ellos. Si alguien toca la pantalla,
// input.js le pone los botones, y se los quita cuando vuelve al teclado o al ratón.

// e: { ua, toques (maxTouchPoints), ontouch, grueso (pointer: coarse), fino (pointer: fine), algunFino (any-pointer: fine) }
export function clasifica(e) {
  const ua = e.ua || '';
  const tocable = !!(e.grueso || e.ontouch);
  const windows = /Windows NT/.test(ua);
  const deBolsillo = /Android|iPhone|iPad|iPod|Mobi/i.test(ua) || (/Macintosh/.test(ua) && e.toques > 1); // el iPad se presenta como Mac, y ninguna Mac tiene pantalla táctil
  // sin un sistema conocido (un Android con «sitio de escritorio» dice Linux) decide el puntero principal: dedo o ratón
  const movil = tocable && (deBolsillo || (!windows && !e.fino));
  // una tableta con Windows, sin teclado ni ratón puestos, sí empieza con los botones
  return { movil, tactil: movil || (tocable && !e.fino && !e.algunFino) };
}

const mm = (q) => typeof matchMedia === 'function' && !!matchMedia(q).matches;
const nav = typeof navigator === 'undefined' ? {} : navigator;
const equipo = clasifica({
  ua: nav.userAgent, toques: nav.maxTouchPoints || 0, ontouch: typeof window !== 'undefined' && 'ontouchstart' in window,
  grueso: mm('(pointer: coarse)'), fino: mm('(pointer: fine)'), algunFino: mm('(any-pointer: fine)'),
});
export const esMovil = equipo.movil;
export const tactilAlAbrir = equipo.tactil;
