// Capturas del antes y el después de los terrenos baldíos (baldios.js) desde el mismo sitio, en un Chromium sin pantalla (WebGL por software), y cuánto cuesta en cuadros por segundo.
// Uso: BASE=http://localhost:4173/ [MAIN=http://localhost:4174/] node pipeline/shots-baldios.mjs carpeta pc|tel|baja
// SOLO=suburbio,flor limita los lugares; con AB=1 solo mide la fluidez contra main (MAIN).
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', which = (process.argv[3] || 'pc').split(',');
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/', main = process.env.MAIN || '';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
  { name: 'baja', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=baja' },
].filter((s) => which.includes(s.name));
const DIA = 'cielo=despejado&lluvia=no', solo = (process.env.SOLO || '').split(',').filter(Boolean);
// p: sitio en la calle; u: hacia dónde queda el lote (vector de 1 m)
const vistas = ([x, z], [ux, uz]) => [
  { n: 'calle', cam: [x - ux * 1, 1.75, z - uz * 1], look: [x + ux * 22, 0.4, z + uz * 22] },
  { n: 'dentro', cam: [x + ux * 14, 1.6, z + uz * 14], look: [x + ux * 22 - uz * 3, 0.1, z + uz * 22 + ux * 3] },
  { n: 'arriba', cam: [x - ux * 12, 26, z - uz * 12], look: [x + ux * 22, 0, z + uz * 22] },
  { n: 'lejos', cam: [x - ux * 90, 120, z - uz * 90], look: [x + ux * 50, 0, z + uz * 50] },
];
const lugar = (key, p, u, q, o = {}) => ({ key, q: `en=${p}&${q}`, vistas: [...(o.solo ? [] : ['juego']), ...vistas(p, u).filter((v) => !o.solo || o.solo.includes(v.n))], ...o });
const spots = [
  lugar('suburbio', [-6468, 3187], [0.65, -0.8], `hora=10&${DIA}`, { par: true, tel: true, baja: true }),
  lugar('flor', [-9623, -7889], [-0.25, -1], `hora=15.5&${DIA}`, { par: true, tel: true, baja: true }),
  lugar('duran', [9160, -1719], [0.7, 0.75], `hora=9&${DIA}`, { par: true }),
  lugar('norte', [-6312, -10620], [-0.6, -0.8], `hora=11&${DIA}`, { par: true }),
  lugar('mapasingue', [-2797, -8626], [1, 0], `hora=16&${DIA}`, { par: true }),
  lugar('guasmo', [853, 7971], [0.45, 0.9], `hora=10&${DIA}`, { par: true }),
  lugar('sauces', [1397, -8496], [0.85, 0.5], `hora=10&${DIA}`, { par: true }),
  lugar('daule', [2720, -14359], [0.35, 0.9], `hora=9&${DIA}`, { par: true }),
  lugar('flor-noche', [-9623, -7889], [-0.25, -1], 'hora=21&cielo=despejado&lluvia=no', { solo: ['calle', 'arriba'], par: true, tel: true }),
  lugar('suburbio-lluvia', [-6468, 3187], [0.65, -0.8], 'hora=16&lluvia=si', { solo: ['calle', 'dentro'], tel: true }),
];
const setCam = (page, v) => page.evaluate((v) => {
  const g = window.__gye, p0 = g.player.pos, p = { x: p0.x, y: g.suelo.heightAt(p0.x, p0.z), z: p0.z };
  const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
  if (v === 'juego') { r.render = orig; return; }
  const fx = Math.cos(g.player.heading), fz = Math.sin(g.player.heading);
  let c, l;
  if (v === 'gente') { c = [p.x - fx * 7, p.y + 2.6, p.z - fz * 7]; l = [p.x + fx * 14, p.y, p.z + fz * 14]; }
  else if (v === 'arriba') { c = [p.x, p.y + 38, p.z + 6]; l = [p.x, p.y, p.z]; }
  else { const h = g.suelo.heightAt(v.cam[0], v.cam[2]); c = [v.cam[0], v.cam[1] + h, v.cam[2]]; l = [v.look[0], v.look[1] + g.suelo.heightAt(v.look[0], v.look[2]), v.look[2]]; }
  window.__vista = { c, l };
  r.render = (sc, cam) => { if (cam === g.camera) { const { c, l } = window.__vista; cam.position.set(...c); cam.lookAt(...l); cam.updateMatrixWorld(); } orig(sc, cam); };
}, v);
const report = [];
async function abre(size, url, errors = []) {
  const ctx = await browser.newContext(size), page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(8000);
  await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
  return { ctx, page, errors };
}
const sinHud = (page) => page.addStyleTag({ content: '#toast { display: none !important; } #hud, #hud *, #touch, #touch * { visibility: hidden !important; } #attrib, #attrib * { visibility: visible !important; }' });
const dato = (page) => page.evaluate(() => { const g = window.__gye, r = g.renderer.info; let mallas = 0, tri = 0; g.scene.traverse((o) => { if (o.name === 'maleza') { mallas++; tri += o.geometry.index.count / 3; } }); return { calls: r.render.calls, triangles: r.render.triangles, texturas: r.memory.textures, mallas, tri, gomas: g.skids ? g.skids.usados : null, calidad: g.look ? g.look.name : '-' }; });

if (!process.env.AB) for (const size of sizes) {
  for (const spot of spots) {
    if (solo.length && !solo.includes(spot.key)) continue;
    if (size.name !== 'pc' && !spot[size.name]) continue;
    for (const cual of spot.par ? ['antes', 'despues'] : ['despues']) {
      const file = `${size.name}-${spot.key}`, errors = [];
      try {
        const { ctx, page } = await abre(size, `${base}?${spot.q}&${size.q}${cual === 'antes' ? '&baldios=no' : ''}`, errors);
        // sin gente ni carros tapando el piso en las fotos quietas
        const d = await dato(page);
        for (const v of spot.vistas) {
          const n = typeof v === 'string' ? v : v.n;
          if (n !== 'juego') await sinHud(page);
          await setCam(page, v);
          await page.waitForTimeout(n === 'juego' ? 500 : 1500);
          await page.screenshot({ path: `${out}/${file}-${n}-${cual}.jpg`, type: 'jpeg', quality: 90 });
        }
        // ¿parpadea? dos cuadros con la cámara movida unos centímetros
        report.push({ file, cual, ...d, errors });
        await ctx.close();
      } catch (e) { report.push({ file, cual, failed: String(e), errors }); }
      console.log(JSON.stringify(report.at(-1)));
    }
  }
}
// Cuánto cuesta dibujar: en la misma página y con la misma cámara se dibuja el cuadro con los detalles y sin ellos,
// alternando, y se espera a que termine cada uno (readPixels). Así la diferencia no depende de la suerte de la máquina.
// Además, contra main (MAIN), el cuadro completo del juego en páginas distintas.
const costo = (page, veces) => page.evaluate((veces) => {
  const g = window.__gye, r = g.renderer, gl = r.getContext(), px = new Uint8Array(4), det = [], pinta = () => { const t = performance.now(); r.render(g.scene, g.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
  g.scene.traverse((o) => { if (o.name === 'maleza') det.push(o); });
  const con = [], sin = [], med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  for (let k = 0; k < veces; k++) for (const v of k % 2 ? [true, false] : [false, true]) { for (const o of det) o.visible = v; const t = pinta(); if (k > 1) (v ? con : sin).push(t); }
  for (const o of det) o.visible = true;
  const info = r.info.render;
  return { con: Math.round(med(con)), sin: Math.round(med(sin)), mallas: det.length, llamadas: info.calls, triangulos: info.triangles };
}, veces);
if (process.env.AB) for (const size of sizes) for (const [key, q] of [['suburbio', `en=-6468,3187&hora=10&${DIA}`], ['flor', `en=-9623,-7889&hora=15.5&${DIA}`]]) {
  const row = { ab: size.name, key }, s2 = size.name === 'pc' ? { ...size, viewport: { width: 960, height: 540 } } : { ...size, deviceScaleFactor: 1 };
  const vs = { main: main && `${main}?${q}`, nuevo: `${base}?${q}` };
  for (let k = 0; k < 2; k++) for (const [n, u] of Object.entries(vs)) {
    if (!u) continue;
    try {
      const { ctx, page } = await abre(s2, `${u}&${size.q}`);
      await setCam(page, spots.find((s) => s.key === key).vistas[1]);
      await page.waitForTimeout(2500);
      (row[n] = row[n] || []).push(await costo(page, 14));
      await ctx.close();
    } catch (e) { row.error = String(e); }
  }
  console.log(JSON.stringify(row)); report.push(row);
}
await browser.close();
fs.writeFileSync(`${out}/resumen-${which.join('-')}.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || (r.errors && r.errors.length))) { console.error('hubo errores'); process.exit(1); }
