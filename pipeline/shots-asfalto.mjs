// Capturas del antes y el después de las calles de asfalto (asfalto.js, asfaltomat.js, skid.js) desde el mismo sitio, en
// un Chromium sin pantalla (WebGL por software), y cuánto cuesta en cuadros por segundo.
// Uso: BASE=http://localhost:4173/ [MAIN=http://localhost:4174/] node pipeline/shots-asfalto.mjs carpeta pc|tel|baja
// SOLO=quito,suburbio limita los lugares; con AB=1 solo mide la fluidez contra main (MAIN).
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
const QUITO = [{ n: 'altura', cam: [-736.8, 2.4, 97], look: [-744, 0, 119] }, { n: 'cruce', cam: [-744.5, 2.6, 123], look: [-737, 0, 100] }, { n: 'arriba', cam: [-742, 34, 116], look: [-742, 0, 111] }];
const SUB = [{ n: 'altura', cam: [-5971.5, 2.4, 3130.5], look: [-5954, 0, 3114] }, { n: 'cerca', cam: [-5963, 1.9, 3125], look: [-5957.5, 0, 3118] }, { n: 'arriba', cam: [-5959, 30, 3123], look: [-5959, 0, 3118] }];
const spots = [
  { key: 'quito', q: `en=-734,92&hora=11&${DIA}`, vistas: ['juego', ...QUITO], par: true, tel: true, baja: true },
  { key: 'suburbio', q: `en=-5964,3122&hora=11&${DIA}`, vistas: ['juego', ...SUB], par: true, tel: true, baja: true },
  { key: 'quito-lluvia', q: 'en=-734,92&hora=16&lluvia=si', vistas: QUITO.slice(0, 2) },
  { key: 'suburbio-mojado', q: 'en=-5964,3122&hora=16&lluvia=mojado', vistas: SUB.slice(0, 2), tel: true },
  { key: 'quito-noche', q: 'en=-734,92&hora=21&cielo=despejado&lluvia=no', vistas: QUITO.slice(0, 2) },
  { key: 'loma', q: `en=mapasingue&hora=10&${DIA}`, vistas: ['juego', 'gente', 'arriba'] },
  { key: 'centro-todo', q: `en=-287,-314&hora=11&${DIA}`, vistas: ['juego', 'gente', 'arriba'] },
  { key: 'puente', q: `en=-1700,-600&hora=11&${DIA}`, vistas: [{ n: 'altura', cam: [-1706, 2.6, -602], look: [-1666, 0, -589] }, { n: 'arriba', cam: [-1676, 40, -590], look: [-1676, 0, -596] }] },
  { key: 'paso', q: `en=-2640,-6064&hora=11&${DIA}`, vistas: [{ n: 'altura', cam: [-2655, 3.4, -6102], look: [-2622, 1.5, -6031] }, { n: 'arriba', cam: [-2628, 48, -6036], look: [-2628, 0, -6044] }] },
  { key: 'tunel', q: `en=530,-1462&hora=11&${DIA}`, vistas: [{ n: 'altura', cam: [545, 5, -1481], look: [506, -2, -1426] }, { n: 'arriba', cam: [520, 48, -1440], look: [520, 0, -1446] }] },
  { key: 'adoquin', q: `en=-1100,-414&hora=11&${DIA}`, vistas: [{ n: 'altura', cam: [-1122, 2.6, -420], look: [-1085, 0, -408] }, { n: 'arriba', cam: [-1088, 40, -404], look: [-1088, 0, -411] }] },
  { key: 'carga', q: `en=-1455,2374&hora=11&${DIA}`, vistas: [{ n: 'altura', cam: [-1452, 2.6, 2374], look: [-1440, 0, 2336] }, { n: 'arriba', cam: [-1444, 40, 2352], look: [-1444, 0, 2346] }] },
  { key: 'tierra', q: `en=-12815,-10447&hora=11&${DIA}`, vistas: ['juego', { n: 'altura', cam: [-12812, 3, -10460], look: [-12821, 0, -10439] }, { n: 'arriba', cam: [-12818, 30, -10438], look: [-12818, 0, -10444] }] },
  { key: 'metrovia', q: `en=-3199.7,-1720.2&hora=11&${DIA}`, vistas: ['gente', 'arriba'] },
  { key: 'urbanizacion', q: `en=lajoya&hora=15&${DIA}`, vistas: ['gente', 'arriba'] },
];
const setCam = (page, v) => page.evaluate((v) => {
  const g = window.__gye, p0 = g.player.pos, p = { x: p0.x, y: g.suelo.heightAt(p0.x, p0.z), z: p0.z };
  const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
  if (v === 'juego') { r.render = orig; return; }
  const fx = Math.cos(g.player.heading), fz = Math.sin(g.player.heading);
  let c, l;
  if (v === 'gente') { c = [p.x - fx * 7, p.y + 2.6, p.z - fz * 7]; l = [p.x + fx * 14, p.y, p.z + fz * 14]; }
  else if (v === 'arriba') { c = [p.x, p.y + 38, p.z + 6]; l = [p.x, p.y, p.z]; }
  else { const h = Math.min(g.suelo.heightAt(v.cam[0], v.cam[2]), 60); c = [v.cam[0], v.cam[1] + h, v.cam[2]]; l = [v.look[0], v.look[1] + h, v.look[2]]; }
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
const dato = (page) => page.evaluate(() => { const g = window.__gye, r = g.renderer.info; let mallas = 0, tri = 0; g.scene.traverse((o) => { if (o.name === 'asfalto') { mallas++; tri += o.geometry.index.count / 3; } }); return { calls: r.render.calls, triangles: r.render.triangles, texturas: r.memory.textures, mallas, tri, gomas: g.skids ? g.skids.usados : null, calidad: g.look ? g.look.name : '-' }; });

if (!process.env.AB) for (const size of sizes) {
  for (const spot of spots) {
    if (solo.length && !solo.includes(spot.key)) continue;
    if (size.name !== 'pc' && !spot[size.name]) continue;
    for (const cual of spot.par ? ['antes', 'despues'] : ['despues']) {
      const file = `${size.name}-${spot.key}`, errors = [];
      try {
        const { ctx, page } = await abre(size, `${base}?${spot.q}&${size.q}${cual === 'antes' ? '&asfalto=no' : ''}`, errors);
        // sin gente ni carros tapando el piso en las fotos quietas
        const d = await dato(page);
        for (const v of spot.vistas) {
          const n = typeof v === 'string' ? v : v.n;
          if (n !== 'juego') await sinHud(page);
          await setCam(page, v);
          await page.waitForTimeout(n === 'juego' ? 500 : 1500);
          await page.screenshot({ path: `${out}/${file}-${n}-${cual}.jpg`, type: 'jpeg', quality: 90, timeout: 120000 });
        }
        // ¿parpadea? dos cuadros con la cámara movida unos centímetros
        report.push({ file, cual, ...d, errors });
        await ctx.close();
      } catch (e) { report.push({ file, cual, failed: String(e), errors }); }
      console.log(JSON.stringify(report.at(-1)));
    }
  }
  // frenazo y derrape del jugador en la avenida, y cuántas marcas deja solo el tráfico
  if ((!solo.length || solo.includes('frenazo')) && size.name === 'pc') {
    const errors = [];
    try {
      const { ctx, page } = await abre(size, `${base}?en=-722,55&hora=11&${DIA}&${size.q}`, errors);
      const n0 = await page.evaluate(() => { const g = window.__gye; window.__t = 0; const u = g.skids.update.bind(g.skids); g.skids.update = (dt, ...a) => { window.__t += dt; u(dt, ...a); }; return g.skids.usados; });
      await page.waitForFunction(() => window.__t > 12, null, { timeout: 600000 });
      const solas = await page.evaluate(() => ({ tramos: window.__gye.skids.usados, seg: window.__t }));
      const puesto = await page.evaluate(() => {
        const g = window.__gye, p = g.player, v = g.ownCar; if (!v) return false;
        v.driver = 'player'; p.vehicle = v; p.mesh.visible = false; v.vel.x = v.vel.z = 0;
        for (const o of g.traffic.vehicles.slice()) if (o !== v && Math.hypot(o.pos.x + 722, o.pos.z - 70) < 90 && !o.metro) g.traffic.removeVehicle(o);
        v.pos.x = -716; v.pos.z = 38; v.heading = Math.atan2(95.3, -30.2); p.pos.x = v.pos.x; p.pos.z = v.pos.z; v.sync(); return true;
      });
      const i0 = await page.evaluate(() => window.__gye.skids.i);
      await page.keyboard.down('KeyW');
      await page.waitForFunction(() => window.__gye.player.vehicle && window.__gye.player.vehicle.absSpeed > 13, null, { timeout: 180000 }).catch(() => {});
      await page.keyboard.up('KeyW'); await page.keyboard.down('KeyS');
      await page.waitForFunction(() => window.__gye.player.vehicle && window.__gye.player.vehicle.absSpeed < 1, null, { timeout: 120000 }).catch(() => {});
      await page.keyboard.up('KeyS');
      const fin = await page.evaluate(() => { const g = window.__gye, v = g.player.vehicle; return v ? { x: v.pos.x, z: v.pos.z, h: v.heading, i: g.skids.i } : null; });
      if (fin) {
        const fx = Math.cos(fin.h), fz = Math.sin(fin.h);
        await sinHud(page);
        await setCam(page, { cam: [fin.x - fx * 15 + fz * 1.5, 2.4, fin.z - fz * 15 - fx * 1.5], look: [fin.x, 0, fin.z] }); await page.waitForTimeout(1500);
        await page.screenshot({ path: `${out}/pc-frenazo-altura-despues.jpg`, type: 'jpeg', quality: 90, timeout: 120000 });
        await setCam(page, { cam: [fin.x - fx * 6, 26, fin.z - fz * 6 + 4], look: [fin.x - fx * 6, 0, fin.z - fz * 6] }); await page.waitForTimeout(1500);
        await page.screenshot({ path: `${out}/pc-frenazo-arriba-despues.jpg`, type: 'jpeg', quality: 90, timeout: 120000 });
      }
      report.push({ file: 'pc-frenazo', puesto, n0, solas, i0, fin, errors });
      await ctx.close();
    } catch (e) { report.push({ file: 'pc-frenazo', failed: String(e), errors }); }
    console.log(JSON.stringify(report.at(-1)));
  }
}
// Cuánto cuesta dibujar: en la misma página y con la misma cámara se dibuja el cuadro con los detalles y sin ellos,
// alternando, y se espera a que termine cada uno (readPixels). Así la diferencia no depende de la suerte de la máquina.
// Además, contra main (MAIN), el cuadro completo del juego en páginas distintas.
const costo = (page, veces) => page.evaluate((veces) => {
  const g = window.__gye, r = g.renderer, gl = r.getContext(), px = new Uint8Array(4), det = [], pinta = () => { const t = performance.now(); r.render(g.scene, g.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
  g.scene.traverse((o) => { if (o.name === 'asfalto' || o.name === 'gomas' || o.name === 'tierra') det.push(o); });
  const con = [], sin = [], med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  for (let k = 0; k < veces; k++) for (const v of k % 2 ? [true, false] : [false, true]) { for (const o of det) o.visible = v; const t = pinta(); if (k > 1) (v ? con : sin).push(t); }
  for (const o of det) o.visible = true;
  const info = r.info.render;
  return { con: Math.round(med(con)), sin: Math.round(med(sin)), mallas: det.length, llamadas: info.calls, triangulos: info.triangles };
}, veces);
if (process.env.AB) for (const size of sizes) for (const [key, q] of [['quito', `en=-734,92&hora=11&${DIA}`], ['suburbio', `en=-5964,3122&hora=11&${DIA}`], ['tierra', `en=-12815,-10447&hora=11&${DIA}`]]) {
  const row = { ab: size.name, key }, s2 = size.name === 'pc' ? { ...size, viewport: { width: 960, height: 540 } } : { ...size, deviceScaleFactor: 1 };
  const vs = { main: main && `${main}?${q}`, nuevo: `${base}?${q}` };
  for (let k = 0; k < 2; k++) for (const [n, u] of Object.entries(vs)) {
    if (!u) continue;
    try {
      const { ctx, page } = await abre(s2, `${u}&${size.q}`);
      await setCam(page, key === 'tierra' ? { cam: [-12812, 3, -10460], look: [-12821, 0, -10439] } : (key === 'quito' ? QUITO : SUB)[0]);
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
