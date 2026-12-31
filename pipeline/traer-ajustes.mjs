// Trae la última copia de los ajustes de Admin que valen para todos (rama «ajustes», src/globales.js) y la pone donde el
// juego la lleva consigo: public/admin.json y public/radio/ (radio.json y los audios). Corre antes de «npm run build» en
// pages.yml y build-dist.yml; lo que escribe no se sube a main. Así, la página de Claude y quien no alcance a leer los
// ajustes en vivo tienen los del momento en que se publicó. Si no se puede traer, el juego se publica con lo que había.
// Uso: node pipeline/traer-ajustes.mjs [rama]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const rama = process.argv[2] || 'ajustes', git = (...a) => execFileSync('git', a, { maxBuffer: 1 << 28 });
let doc;
try {
  git('fetch', '-q', '--depth', '1', 'origin', `+refs/heads/${rama}:refs/remotes/origin/${rama}`);
  doc = JSON.parse(git('show', `origin/${rama}:ajustes.json`).toString());
} catch (e) { console.log('::warning::no se pudieron traer los ajustes de Admin: ' + String(e.message).split('\n')[0]); process.exit(0); }
if (!(doc.rev > 0)) { console.log('nadie ha guardado ajustes todavía: quedan los de siempre'); process.exit(0); }
const { clean } = await import('../src/adminprefs.js'), { clean: radio } = await import('../src/radioprefs.js');
const r = radio(doc.radio), pub = new URL('../public/', import.meta.url);
writeFileSync(new URL('admin.json', pub), JSON.stringify({ rev: doc.rev, ...clean(doc.admin) }, null, 1) + '\n');
mkdirSync(new URL('radio/', pub), { recursive: true });
for (const s of r.songs) if (s.file) try { writeFileSync(new URL('radio/' + s.file, pub), git('show', `origin/${rama}:radio/${s.file}`)); } catch { console.log('::warning::falta el audio ' + s.file); }
writeFileSync(new URL('radio/radio.json', pub), JSON.stringify(r, null, 1) + '\n');
console.log(`ajustes de Admin del ${new Date(doc.rev).toISOString()}: ${r.songs.length} canciones`);
