// Página aparte para manejar la prueba de Rapier (no es la del juego): recorta la ciudad a la zona de la prueba,
// deja la prueba siempre encendida y cambia título y descripción. Después se pasa pack-claude.mjs a la misma carpeta.
// Uso: node pipeline/pagina-rapier.mjs <carpeta copiada de dist>
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('falta la carpeta'); process.exit(1); }
const Z = { x0: -4000, x1: 4000, z0: -4800, z1: 3200 };
const data = path.join(dir, 'data'), mf = path.join(data, 'manifest.json'), m = JSON.parse(fs.readFileSync(mf, 'utf8'));
const S = m.chunk * m.region, fuera = (i, j, s) => i * s >= Z.x1 || (i + 1) * s <= Z.x0 || j * s >= Z.z1 || (j + 1) * s <= Z.z0;
let n = 0;
for (const f of fs.readdirSync(path.join(data, 'regions'))) {
  const [i, j] = f.replace('.json', '').split('_').map(Number);
  if (fuera(i, j, S)) fs.rmSync(path.join(data, 'regions', f)); else n++;
}
for (const k of Object.keys(m.chunks)) { const [i, j] = k.split('_').map(Number); if (fuera(i, j, m.chunk)) delete m.chunks[k]; }
fs.writeFileSync(mf, JSON.stringify(m));
const h = path.join(dir, 'index.html');
let t = fs.readFileSync(h, 'utf8');
const cambia = (a, b) => { if (!a.test(t)) throw new Error('no encuentro ' + a); t = t.replace(a, b); };
cambia(/<html lang="es">/, '<html lang="es" data-fisica="rapier">');
cambia(/<title>[^<]*<\/title>/, '<title>Prueba de manejo con Rapier</title>');
cambia(/(<meta name="claude:search" content=")[^"]*"/, '$1Prueba privada de manejo para comparar, con un solo carro y en calles de Guayaquil, el manejo de hoy del juego y uno nuevo con el motor de física Rapier. Un botón cambia de uno a otro, con calle plana, subida a un cerro, paso a desnivel y túnel."');
fs.writeFileSync(h, t);
console.log('regiones que quedan', n);
