// Sirve una carpeta comprimiendo lo que es texto, como un sitio de verdad (para probar y medir descargas).
// Uso: node pipeline/sirve.mjs <carpeta> <puerto>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const [dir, puerto] = process.argv.slice(2), raiz = path.resolve(dir), hechos = new Map();
const TIPO = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', ico: 'image/x-icon' };
http.createServer((q, r) => {
  let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]));
  if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(raiz) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  const ext = f.split('.').pop(), texto = /^(html|js|css|json|webmanifest)$/.test(ext);
  if (!hechos.has(f)) hechos.set(f, texto ? zlib.gzipSync(fs.readFileSync(f), { level: 6 }) : fs.readFileSync(f));
  const b = hechos.get(f);
  r.writeHead(200, { 'content-type': (TIPO[ext] || 'application/octet-stream') + (texto ? '; charset=utf-8' : ''), 'content-length': b.length, 'cache-control': 'no-cache', ...(texto && { 'content-encoding': 'gzip' }) });
  r.end(q.method === 'HEAD' ? undefined : b);
}).listen(+puerto, () => {
  for (const d of ['carros3d', 'personajes3d', 'casas3d']) for (const f of fs.existsSync(path.join(raiz, d)) ? fs.readdirSync(path.join(raiz, d)) : []) if (f.endsWith('.json')) hechos.set(path.join(raiz, d, f), zlib.gzipSync(fs.readFileSync(path.join(raiz, d, f)), { level: 6 })); // ya comprimidos, para no medir eso
  console.log('listo', raiz, puerto);
});
