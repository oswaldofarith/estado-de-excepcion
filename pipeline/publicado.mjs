// ¿Lo publicado en GitHub Pages es lo mismo que la rama dist? Compara cada archivo. Uso: node pipeline/publicado.mjs https://…/ carpeta-dist
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
const [base, dir] = process.argv.slice(2), h = (b) => createHash('sha256').update(b).digest('hex');
const L = fs.readdirSync(dir, { recursive: true }).filter((f) => fs.statSync(path.join(dir, f)).isFile() && !f.startsWith('.git') && f !== 'data/terrain.bin.json');
let ok = 0; const mal = [];
const uno = async (f) => { let r; for (let n = 0; n < 4; n++) { r = await fetch(base + f.split('/').map(encodeURIComponent).join('/') + '?v=' + Date.now()); if (r.status < 500) break; console.log('     el sitio respondió', r.status, f, '; reintento'); await new Promise((e) => setTimeout(e, 3000)); } if (r.ok && h(Buffer.from(await r.arrayBuffer())) === h(fs.readFileSync(path.join(dir, f)))) ok++; else mal.push(`${f} ${r.status}`); };
const cola = [...L]; await Promise.all(Array.from({ length: 12 }, async () => { while (cola.length) await uno(cola.pop()); }));
console.log(`${mal.length ? 'FALLA' : 'ok  '} publicado igual a dist: ${ok} de ${L.length}`); for (const m of mal.slice(0, 30)) console.log('     [x]', m);
process.exit(mal.length ? 1 : 0);
