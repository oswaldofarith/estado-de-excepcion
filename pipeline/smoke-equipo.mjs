// Prueba de src/equipo.js: qué equipos cuentan como celular o tableta y cuáles empiezan con los botones en la pantalla.
import { clasifica } from '../src/equipo.js';
const W = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const LIN = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const CROS = LIN.replace('Linux x86_64', 'CrOS x86_64 14541.0.0');
const AND = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const dedo = { toques: 5, ontouch: true, grueso: true, fino: false, algunFino: false }, raton = { toques: 0, ontouch: false, grueso: false, fino: true, algunFino: true };
const ambos = { toques: 10, ontouch: true, grueso: false, fino: true, algunFino: true };
const T = [ // nombre, datos, ¿celular o tableta?, ¿empieza con botones?
  ['PC con Windows sin pantalla táctil', { ua: W, ...raton }, false, false],
  ['PC con Windows y pantalla táctil', { ua: W, ...ambos }, false, false],
  ['PC con Windows que da el dedo como principal, con ratón', { ua: W, ...ambos, grueso: true, fino: false }, false, false],
  ['tableta con Windows, sin teclado ni ratón', { ua: W, ...dedo }, false, true],
  ['Mac', { ua: MAC, ...raton }, false, false],
  ['Linux con pantalla táctil', { ua: LIN, ...ambos }, false, false],
  ['Chromebook con pantalla táctil', { ua: CROS, ...ambos }, false, false],
  ['celular Android', { ua: AND, ...dedo }, true, true],
  ['celular Android con lápiz', { ua: AND, ...dedo, algunFino: true }, true, true],
  ['celular Android con ratón', { ua: AND, ...ambos }, true, true],
  ['celular Android con «sitio de escritorio»', { ua: LIN, ...dedo }, true, true],
  ['celular Android con lápiz y «sitio de escritorio»', { ua: LIN, ...dedo, algunFino: true }, true, true],
  ['tableta Android', { ua: AND.replace(' Mobile', ''), ...dedo }, true, true],
  ['iPhone', { ua: IPH, ...dedo }, true, true],
  ['iPhone con «sitio de escritorio»', { ua: MAC, ...dedo }, true, true],
  ['iPad (se presenta como Mac)', { ua: MAC, ...dedo }, true, true],
  ['iPad con teclado y panel táctil', { ua: MAC, ...dedo, algunFino: true }, true, true],
  ['sin datos (Node)', {}, false, false],
];
let mal = 0;
for (const [n, e, movil, tactil] of T) {
  const r = clasifica(e), ok = r.movil === movil && r.tactil === tactil;
  if (!ok) mal++;
  console.log(`${ok ? 'ok   ' : 'FALLA'} ${n}: ${r.movil ? 'celular o tableta' : 'computadora'}, ${r.tactil ? 'botones' : 'teclado y ratón'}`);
}
if (mal) { console.error(`${mal} fallas`); process.exit(1); }
