// Lo que se junta para la página de Claude (pack-claude.mjs y paquetes-pagina.js), sin navegador: cada archivo de public/ llega
// igual, byte por byte, por los caminos que usa el juego (fetch e <img>); un corte de red se reintenta y, si un paquete no
// llega, falta solo ese modelo. También que quepan los archivos, con sitio para más. Uso: node pipeline/smoke-paquetes.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const raiz = new URL('..', import.meta.url).pathname, pub = path.join(raiz, 'public'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pagina-'));
let mal = 0;
const check = (n, ok, x = '') => { if (!ok) mal++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${x}`); };
fs.cpSync(pub, dir, { recursive: true });
fs.copyFileSync(path.join(raiz, 'index.html'), path.join(dir, 'index.html'));
console.log(execFileSync(process.execPath, [path.join(raiz, 'pipeline/pack-claude.mjs'), dir], { encoding: 'utf8' }).trim());
const todos = (d, b = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? todos(path.join(d, e.name), b) : [path.relative(b, path.join(d, e.name))]));
const antes = todos(pub).filter((f) => !f.startsWith('data/regions/') && f !== 'data/terrain.bin'), hay = new Set(todos(dir));
check('caben, con sitio para más', hay.size + 10 <= 505, `${hay.size} archivos y unos 10 del programa, de 512`);

// ---------- una página de mentira: la red lee del disco y puede cortarse ----------
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), g = html.match(/<script>([\s\S]*?)<\/script>/);
check('el guion va antes del juego', g && html.indexOf(g[0]) < html.indexOf('type="module"'));
// como llega de la red: en pedazos de cualquier largo, que cortan nombres, dibujos y hasta letras con tilde
const porTrozos = (b) => { let i = 0, n = 0; return new ReadableStream({ pull(q) { if (i >= b.length) return q.close(); const l = [1, 7, 3, 1, 65536, 40001, 2][n++ % 7]; q.enqueue(b.subarray(i, i += l)); } }); };
const abre = (corta = () => 0) => {
  const pedidos = [], base = 'https://x.test/pagina/';
  class HTMLImageElement { get src() { return this._s; } set src(u) { this._s = u; const f = u.startsWith('data:') ? null : new URL(u, base).href.slice(base.length); setTimeout(() => (f === null || hay.has(f) ? this.onload : this.onerror)?.()); } removeAttribute() {} }
  const fetch = async (u, o) => { const f = new URL(u, base).href.slice(base.length); pedidos.push(f); const c = corta(f, pedidos.filter((x) => x === f).length); const todo = hay.has(f) && fs.readFileSync(path.join(dir, f)); if (c === 'mitad') { let k = 0; return new Response(new ReadableStream({ pull(q) { if (!k++) q.enqueue(todo.subarray(0, todo.length * 0.9)); else q.error(new TypeError('network error')); } })); } if (c === 'viejo' && o?.cache !== 'reload') return new Response(porTrozos(fs.readFileSync(path.join(pub, f)))); if (c === 'viejo') return new Response(porTrozos(todo)); if (c === 'red') throw new TypeError('Failed to fetch'); if (c) return new Response('', { status: c }); return hay.has(f) ? new Response(porTrozos(todo)) : new Response('', { status: 404 }); };
  const w = { fetch }, reloj = (fn, ms) => { const t = setTimeout(fn, ms > 5000 ? ms : ms / 50); if (ms > 5000) t.unref(); return t; };
  vm.runInNewContext(g[1], { window: w, document: { baseURI: base + '?hora=10#a' }, HTMLImageElement, URL, Response, TextDecoder, setTimeout: reloj });
  const img = (u) => new Promise((si, no) => { const i = new HTMLImageElement(); i.onload = () => si(i.src); i.onerror = () => no(new Error('sin dibujo')); i.src = u; });
  return { w, img, pedidos };
};

// ---------- todo lo que tenía public/, uno por uno ----------
const P = abre(), distintos = [];
for (const f of antes) {
  const o = fs.readFileSync(path.join(pub, f));
  let r = null;
  if (hay.has(f) && !f.endsWith('.json')) r = fs.readFileSync(path.join(dir, f));
  else if (f.endsWith('.json')) { const q = await P.w.fetch('./' + f); r = Buffer.from(await q.arrayBuffer()); if (f === 'data/manifest.json') { const { regionPack, packIn, ...m } = JSON.parse(r); r = Buffer.from(JSON.stringify(m)); if (r.equals(Buffer.from(JSON.stringify(JSON.parse(o))))) continue; } }
  else { const s = await P.img('./' + f).catch(() => ''); if (s.startsWith('data:image/webp;base64,')) r = Buffer.from(s.slice(23), 'base64'); }
  if (!r || !r.equals(o)) distintos.push(f);
}
check(`los ${antes.length} archivos llegan iguales`, !distintos.length, distintos.slice(0, 6).join(', '));
const metidos = antes.filter((f) => !hay.has(f));
check('cada modelo con sus dibujos es una sola bajada', metidos.length > 80 && metidos.every((f) => f.endsWith('.webp')) && P.pedidos.length === new Set(P.pedidos).size, `${metidos.length} dibujos adentro`);
check('los dibujos que se piden aparte siguen sueltos', ['m_kia_pregio-expreso', 'bus_urbano-t4', 'bus_urbano-calle'].every((f) => hay.has(`carros3d/${f}.webp`)));

// ---------- cortes de red ----------
const M = 'carros3d/m_haval_h6', pide = async (p, m) => (await Promise.allSettled([p.w.fetch(`./${m}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), p.img(`./${m}.webp`), p.img(`./${m}-m.webp`)])).map((x) => x.status === 'fulfilled');
let p = abre((f, n) => (f === M + '.json' && n < 3 ? (n === 1 ? 'red' : 503) : 0));
check('dos cortes seguidos y el modelo llega', (await pide(p, M)).every(Boolean) && p.pedidos.length === 3, p.pedidos.length + ' intentos');
p = abre((f, n) => (f === M + '.json' && n < 2 ? 'mitad' : 0));
check('un corte a media bajada y el modelo llega', (await pide(p, M)).every(Boolean) && p.pedidos.length === 2, p.pedidos.length + ' intentos');
p = abre((f) => (f === M + '.json' ? 'viejo' : 0));
check('si el navegador guardó el modelo de antes, baja el nuevo', (await pide(p, M)).every(Boolean) && p.pedidos.length === 2, p.pedidos.length + ' intentos');
p = abre((f, n) => (f === M + '.json' && n < 4 ? 'red' : 0));
const [a, b] = await Promise.all([pide(p, M), pide(p, 'carros3d/m_swm_g01')]);
check('si no llega, falta solo ese modelo', !a.some(Boolean) && b.every(Boolean), JSON.stringify([a, b]));
check('y se puede volver a pedir', (await pide(p, M)).every(Boolean));
p = abre((f) => (f === M + '.json' ? 404 : 0));
check('si no existe, avisa sin insistir', !(await pide(p, M)).some(Boolean) && p.pedidos.filter((f) => f === M + '.json').length === 1);
fs.rmSync(dir, { recursive: true });
console.log(mal ? `${mal} problemas` : 'todo bien');
process.exit(mal ? 1 : 0);
