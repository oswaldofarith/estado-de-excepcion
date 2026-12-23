// Capturas de las superficies del juego (asfalto, aceras, césped y áreas verdes, agua de ríos, esteros, lagos y
// piscinas) en un Chromium sin pantalla (WebGL por software): en el centro, un barrio del norte, una urbanización
// cerrada, el Malecón y el río, y Samborondón; de día, de noche y con lluvia; en computadora y teléfono.
// De cada lugar salen varias vistas (la del juego, a ras del piso, a la altura de la gente y desde arriba) y se
// mide cuánto dibuja y cuántos cuadros por segundo da, para comparar el antes y el después.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-texturas.mjs carpeta [pc|tel]
// SOLO=centro-dia,golf limita los lugares.
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
const which = process.argv[3] || '';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1, q: 'calidad=' + (process.env.PCQ || 'media') },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
  { name: 'baja', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=baja' },
].filter((s) => !which || which.split(',').includes(s.name));
const DIA = 'cielo=despejado&lluvia=no';
// vistas: juego (la cámara del juego), piso (a 1,6 m mirando el suelo cerca), gente (detrás del personaje a 3 m),
// arriba (desde 50 m), o { n, cam: [x, y, z], look: [x, y, z] } en coordenadas del mundo
const spots = [
  { key: 'centro-dia', q: `en=-287,-314&hora=10&${DIA}`, tel: true, baja: true },
  { key: 'centro-nublado', q: 'en=-287,-314&hora=13&cielo=nublado&lluvia=no' },
  { key: 'centro-noche', q: 'en=-287,-314&hora=21&cielo=despejado&lluvia=no', tel: true },
  { key: 'centro-lluvia', q: 'en=-287,-314&hora=16&lluvia=si', tel: true },
  { key: 'centro-mojado-noche', q: 'en=-287,-314&hora=21&lluvia=mojado' },
  { key: 'seminario', q: `en=seminario&hora=11&${DIA}` },
  { key: 'kennedy-dia', q: `en=-1823,-3641&hora=10&${DIA}`, tel: true },
  { key: 'kennedy-tarde', q: `en=-1823,-3641&hora=17.3&${DIA}` },
  { key: 'parterre', q: `en=-1854,-697&hora=15&${DIA}`, tel: true },
  { key: 'sauces', q: `en=-1221,-7741&hora=11&${DIA}`, tel: true },
  { key: 'forestal', q: `en=-1126,1945&hora=10&${DIA}` },
  { key: 'malecon-dia', q: `en=perla&hora=10.5&${DIA}`, tel: true, baja: true, vistas: ['juego', 'gente', { n: 'rio', cam: [905, 9, -560], look: [1300, 0, -300] }, { n: 'orilla', cam: [880, 14, -640], look: [930, 0, -520] }] },
  { key: 'malecon-tarde', q: `en=perla&hora=17.4&${DIA}`, vistas: ['juego', { n: 'rio', cam: [905, 9, -560], look: [1300, 0, -300] }] },
  { key: 'malecon-noche', q: 'en=perla&hora=20.5&cielo=despejado&lluvia=no', vistas: ['juego', { n: 'rio', cam: [905, 9, -560], look: [1300, 0, -300] }] },
  { key: 'malecon-lluvia', q: 'en=perla&hora=16&lluvia=si', vistas: ['juego', { n: 'rio', cam: [905, 9, -560], look: [1300, 0, -300] }] },
  { key: 'estero', q: `en=estero&hora=15&${DIA}`, tel: true, vistas: ['juego', 'gente', 'arriba'] },
  { key: 'daule', q: `en=-277,-9950&hora=11&${DIA}`, vistas: ['juego', 'arriba'] },
  { key: 'golf', q: `en=golfsamborondon&hora=16&${DIA}`, tel: true },
  { key: 'golf-lluvia', q: 'en=golfsamborondon&hora=16&lluvia=si', vistas: ['juego', 'gente'] },
  { key: 'arrozal', q: `en=7620,-12904&hora=10&${DIA}`, vistas: ['juego', 'gente', 'arriba'] },
  { key: 'laguna', q: `en=1721,-11460&hora=11&${DIA}`, tel: true, vistas: ['juego', 'gente', 'arriba', { n: 'agua', cam: [1721, 5, -11420], look: [1721, 0, -11480] }] },
  { key: 'celeste', q: `en=islaceleste&hora=10&${DIA}`, tel: true },
  { key: 'celeste-noche', q: 'en=islaceleste&hora=20&cielo=despejado&lluvia=no', vistas: ['juego', 'gente'] },
  { key: 'lajoya', q: `en=lajoya&hora=15&${DIA}` },
  { key: 'piscina', q: `en=-1033,-163&hora=11&${DIA}`, vistas: ['juego', 'arriba', { n: 'agua', cam: [-1033, 7, -135], look: [-1028, 0, -185] }] },
];
const solo = (process.env.SOLO || '').split(',').filter(Boolean);
const setCam = (page, v) => page.evaluate((v) => {
  const g = window.__gye, p0 = g.player.pos, p = { x: p0.x, y: Number.isFinite(p0.y) ? p0.y : 0, z: p0.z };
  const fx = Math.cos(g.player.heading), fz = Math.sin(g.player.heading);
  const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
  let c, l;
  if (v === 'juego') { r.render = orig; return; }
  if (v === 'piso') { c = [p.x - fx * 2.5 + fz * 1.2, p.y + 1.6, p.z - fz * 2.5 - fx * 1.2]; l = [p.x + fx * 5, p.y, p.z + fz * 5]; }
  else if (v === 'gente') { c = [p.x - fx * 8, p.y + 3, p.z - fz * 8]; l = [p.x + fx * 30, p.y + 1, p.z + fz * 30]; }
  else if (v === 'arriba') { c = [p.x, p.y + 50, p.z + 26]; l = [p.x, p.y, p.z]; }
  else { c = v.cam; l = v.look; }
  r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(c[0], c[1], c[2]); cam.lookAt(l[0], l[1], l[2]); cam.updateMatrixWorld(); } orig(sc, cam); };
}, v);

for (const size of sizes) {
  for (const spot of spots) {
    if (solo.length && !solo.includes(spot.key)) continue;
    if (size.name === 'tel' && !spot.tel) continue;
    if (size.name === 'baja' && !spot.baja) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    const file = `${size.name}-${spot.key}`;
    try {
      await page.goto(`${base}?${spot.q}&${size.q}`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(7000);
      // la hora no avanza mientras se toman las capturas
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(1500);
      // cuadros por segundo con la cámara del juego (por software: sirve para comparar antes y después, no como dato real)
      const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t > 4000) res(Math.round((n * 10000) / (performance.now() - t)) / 10); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info, p = g.player.pos;
        return { pos: [p.x, p.y, p.z].map(Math.round), calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, programs: (r.programs || []).length, calidad: g.look ? g.look.name : '-', lluvia: g.lluvia ? g.lluvia.label : '-' };
      });
      for (const v of spot.vistas || ['juego', 'piso', 'gente', 'arriba']) {
        const n = typeof v === 'string' ? v : v.n;
        if (size.name !== 'pc' && n === 'arriba') continue;
        await setCam(page, v);
        await page.waitForTimeout(n === 'juego' ? 500 : 2500);
        await page.screenshot({ path: `${out}/${file}-${n}.jpg`, type: 'jpeg', quality: 88 });
      }
      report.push({ file, load_s: Math.round((Date.now() - t0) / 1000), fps, ...info, errors });
    } catch (e) {
      report.push({ file, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
// AB=1: mide los cuadros por segundo con la textura nueva y sin ella (?superficies=no) en la misma máquina,
// alternando, para saber cuánto cuesta (por software cuesta mucho más que en una tarjeta de video de verdad)
if (process.env.AB) {
  const ab = [];
  for (const size of sizes) {
    for (const key of ['centro-dia', 'golf', 'kennedy-dia']) {
      const spot = spots.find((s) => s.key === key);
      const row = { size: size.name, key, con: [], sin: [] };
      for (const variant of ['sin', 'con', 'sin', 'con']) {
        const ctx = await browser.newContext(size);
        const page = await ctx.newPage();
        try {
          await page.goto(`${base}?${spot.q}&${size.q}${variant === 'sin' ? '&superficies=no' : ''}`, { waitUntil: 'load' });
          await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
          await page.click('#play');
          await page.waitForTimeout(9000);
          await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
          row[variant].push(await page.evaluate(() => new Promise((res) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t > 8000) res(Math.round((n * 100000) / (performance.now() - t)) / 100); else requestAnimationFrame(f); }; requestAnimationFrame(f); })));
        } catch (e) { row.error = String(e); }
        await ctx.close();
      }
      console.log(JSON.stringify(row));
      ab.push(row);
    }
  }
  fs.writeFileSync(`${out}/ab-${which || 'todo'}.json`, JSON.stringify(ab, null, 2));
}
await browser.close();
fs.writeFileSync(`${out}/resumen-${which || 'todo'}.json`, JSON.stringify(report, null, 2));
if (!process.env.ANTES && report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
