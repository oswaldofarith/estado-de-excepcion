// Página aparte para probar el juego completo antes de publicarlo (no es la del juego): guarda su propia partida, sin
// tocar la de verdad, y lleva otro título. Después se pasa pack-claude.mjs a la misma carpeta.
// Uso: node pipeline/pagina-prueba.mjs <carpeta copiada de dist> <nombre de la partida> <título> <descripción> [vista con la que empieza: baja]
import fs from 'node:fs';
import path from 'node:path';

const [dir, partida, titulo, desc, vista] = process.argv.slice(2);
if (!desc) { console.error('faltan datos'); process.exit(1); }
const h = path.join(dir, 'index.html');
let t = fs.readFileSync(h, 'utf8');
const cambia = (a, b) => { if (!a.test(t)) throw new Error('no encuentro ' + a); t = t.replace(a, b); };
cambia(/<html lang="es">/, `<html lang="es" data-partida="${partida}"${vista ? ` data-vista="${vista}"` : ''}>`);
cambia(/<title>[^<]*<\/title>/, `<title>${titulo}</title>`);
cambia(/(<meta name="claude:search" content=")[^"]*"/, `$1${desc}"`);
fs.writeFileSync(h, t);
