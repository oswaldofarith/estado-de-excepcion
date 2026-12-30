// Las garitas en el navegador. «vuelca»: guarda todos los sólidos que el juego pone al empezar (muros, pilares, garitas),
// para revisar contra las calles de verdad si alguno queda dentro de un carril.
// Uso: node pipeline/shots-garitas.mjs <carpeta> vuelca
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out = 'capturas', modo = 'vuelca'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.setDefaultTimeout(300000);
const errores = []; page.on('pageerror', (e) => errores.push(String(e.stack || e)));
await page.goto(`${base}?en=estribor&hora=10&lluvia=no&calidad=baja`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
if (modo === 'vuelca') {
  const r = await page.evaluate(() => {
    const W = window.__gye.world, saca = (m) => { const S = new Set(); if (m) for (const l of m.values()) for (let i = 0; i < l.length; i += 4) S.add([l[i], l[i + 1], l[i + 2], l[i + 3]].map((q) => +q.toFixed(2)).join(',')); return [...S]; };
    return { fijos: saca(W.waterSegs), carros: saca(W.carSegs), casas: saca(W.casaSegs) };
  });
  console.log('sólidos:', r.fijos.length, 'fijos,', r.carros.length, 'para los carros,', r.casas.length, 'de las casas');
  fs.writeFileSync(`${out}/solidos.json`, JSON.stringify(r));
}
if (errores.length) console.log('ERRORES', errores.slice(0, 5));
await browser.close();
