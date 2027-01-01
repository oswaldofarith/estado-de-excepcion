import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// La versión de este armado: una huella de todo lo que entra en él. Va en index.html y en version.json, para que el juego
// sepa si el navegador tiene guardada una de antes (src/version.js)
function huella() {
  const h = createHash('sha256');
  const mete = (p) => {
    if (fs.statSync(p).isDirectory()) for (const f of fs.readdirSync(p).sort()) mete(path.join(p, f));
    else h.update(p.split(path.sep).join('/')).update(fs.readFileSync(p));
  };
  for (const p of ['index.html', 'src', 'public', 'package-lock.json', 'vite.config.js']) if (fs.existsSync(p)) mete(p);
  return h.digest('hex').slice(0, 12);
}
const version = () => {
  let v = '';
  return {
    name: 'version', apply: 'build',
    buildStart() { v = huella(); },
    transformIndexHtml: (html) => html.replace('</title>', `</title>\n    <meta name="version" content="${v}" />`),
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v }) }); },
  };
};
// base relativa para que funcione en GitHub Pages (subcarpeta) y en cualquier hosting estático
export default defineConfig({ base: './', build: { target: 'es2020', chunkSizeWarningLimit: 1500 }, plugins: [version()] });
