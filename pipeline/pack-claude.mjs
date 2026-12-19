// Prepara una copia de dist/ para la página de Claude, que no sirve .bin y admite como mucho 512 archivos:
// junta las regiones de a 2×2 en data/packs/, marca regionPack en el manifiesto y pasa terrain.bin a base64.
// Uso: node pipeline/pack-claude.mjs <carpeta copiada de dist>
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('falta la carpeta'); process.exit(1); }
const P = 2;
const data = path.join(dir, 'data');
const rdir = path.join(data, 'regions');
const packs = {};
for (const f of fs.readdirSync(rdir)) {
  const k = f.replace(/\.json$/, '');
  const [a, b] = k.split('_').map(Number);
  const g = Math.floor(a / P) + '_' + Math.floor(b / P);
  (packs[g] ||= {})[k] = JSON.parse(fs.readFileSync(path.join(rdir, f), 'utf8'));
}
fs.mkdirSync(path.join(data, 'packs'), { recursive: true });
for (const [g, v] of Object.entries(packs)) fs.writeFileSync(path.join(data, 'packs', g + '.json'), JSON.stringify(v));
fs.rmSync(rdir, { recursive: true });
const mf = path.join(data, 'manifest.json');
const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
m.regionPack = P;
fs.writeFileSync(mf, JSON.stringify(m));
const tb = path.join(data, 'terrain.bin');
if (fs.existsSync(tb)) { fs.writeFileSync(path.join(data, 'terrain.bin.json'), JSON.stringify({ b64: fs.readFileSync(tb).toString('base64') })); fs.rmSync(tb); }
let n = 0; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : n++; }; walk(dir);
console.log('packs', Object.keys(packs).length, 'archivos', n);
