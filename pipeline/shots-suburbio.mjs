// Capturas del Suburbio (suburbio.js: el Batallón del Suburbio con su terminal de la Troncal 4, la piscina de olas, el
// mercado y el cementerio; Puerto Lisa con su parque; el Cisne 2 con su complejo deportivo y la plazoleta del Cristo del
// Consuelo; el estadio Yeyo Úraga; la 18) y de la Troncal 4 de la Metrovía, en un Chromium sin pantalla (WebGL por
// software), en tamaño de computadora y de teléfono: revisa que cada lugar cargue sin errores, cuánto dibuja (lo que pesa
// en el teléfono) y cómo se ve desde el personaje y desde lo alto.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-suburbio.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
// key: lugar de lm.info para la vista de lo alto (si no está, desde el personaje); tel: también en teléfono
const spots = [
  { key: 'sb-cristo', xz: '-3577,3600', q: 'en=cristodelconsuelo&hora=11', tel: true, suelo: 16 },
  { key: 'sb-cristo', name: 'cristo-noche', xz: '-3577,3600', q: 'en=cristodelconsuelo&hora=20', suelo: 16 },
  { key: 'sb-olas', xz: '-6387,2990', q: 'en=piscinadeolas&hora=12', tel: true, suelo: 1 },
  { key: 'sb-batallon', xz: '-6250,3150', q: 'en=batallondelsuburbio&hora=10', tel: true },
  { key: 'sb-mercado', xz: '-6040,3100', q: 'en=mercadobatallon&hora=9', suelo: 3 },
  { key: 'sb-cementerio', xz: '-6145,2700', q: 'en=cementeriodelsuburbio&hora=15', tel: true, suelo: 3 },
  { key: 'sb-puertolisa', xz: '-3080,1520', q: 'en=parquepuertolisa&hora=17', tel: true, suelo: 2 },
  { key: 'sb-cisne2', xz: '-3711,3440', q: 'en=cisne2&hora=16', tel: true, suelo: 2 },
  { key: 'sb-yeyo', xz: '-1744,840', q: 'en=yeyouraga&hora=16', tel: true, suelo: 4 },
  { key: 'sb-la18', xz: '-3520,520', q: 'en=la18&hora=21', tel: true, suelo: 3, mira: 'frente' },
  { key: 'sb-la18', name: 'la18-dia', xz: '-3520,520', q: 'en=la18&hora=13', suelo: 3, mira: 'frente' },
  { key: 'h-guayaquil', name: 'hospital', xz: '-5150,2300', q: 'en=hospitalguayaquil&hora=10' },
  { key: 'sb-barrio-puertolisa', name: 'barrio-puertolisa', xz: '-3293,1460', q: 'en=puertolisa&hora=11', tel: true },
  { key: 'sb-barrio-febrescordero', name: 'barrio-febrescordero', xz: '-4338,376', q: 'en=febrescordero&hora=14' },
  // la Troncal 4 en el Suburbio: la terminal y una parada a nivel
  { key: null, name: 't4-terminal', q: 'en=-6288,3200&hora=11', tel: true },
  { key: null, name: 't4-hospital', q: 'en=-5180,2240&hora=8' },
];
// sin src/suburbio.js (la ciudad de antes) se va a las coordenadas
const useXZ = !!process.env.XZ || !fs.existsSync('src/suburbio.js');
const solo = (process.env.SOLO || '').split(',').filter(Boolean);
for (const size of sizes) {
  for (const spot of spots) {
    const name = spot.name || spot.key.replace(/^sb-/, '');
    if (solo.length && !solo.includes(name)) continue;
    if (size.name === 'tel' && !spot.tel) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    try {
      const q = useXZ && spot.xz ? spot.q.replace(/en=[^&]+/, 'en=' + spot.xz) : spot.q;
      await page.goto(`${base}?${q}&${size.q}`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(7000);
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(1500);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info, p = g.player.pos;
        return { pos: [p.x, p.y, p.z].map(Math.round), calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, hud: (document.querySelector('#hud-street, #street, .street') || {}).textContent || '' };
      });
      const file = `${size.name}-${name}.png`;
      await page.screenshot({ path: `${out}/${file}` });
      // vista a la altura de la gente, desde atrás del personaje y mirando el lugar (o hacia donde mira el personaje)
      if (spot.suelo != null) {
        await page.evaluate(([key, ly, mira]) => {
          const g = window.__gye, p0 = g.player.pos, p = { x: p0.x, y: Number.isFinite(p0.y) ? p0.y : 0, z: p0.z }, it = (g.landmarks.info || []).find((i) => i.key === key);
          let fx, fz;
          if (it && mira !== 'frente') { const d = Math.hypot(it.x - p.x, it.z - p.z) || 1; fx = (it.x - p.x) / d; fz = (it.z - p.z) / d; }
          else { fx = Math.cos(g.player.heading); fz = Math.sin(g.player.heading); }
          const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
          const lx = it && mira !== 'frente' ? it.x : p.x + fx * 40, lz = it && mira !== 'frente' ? it.z : p.z + fz * 40;
          r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(p.x - fx * 9, p.y + 3.2, p.z - fz * 9); cam.lookAt(lx, p.y + ly, lz); } orig(sc, cam); };
        }, [spot.key, spot.suelo, spot.mira || '']);
        await page.waitForTimeout(3000);
        await page.screenshot({ path: `${out}/${size.name}-${name}-suelo.png` });
      }
      // vista desde lo alto sobre el lugar (la cámara del juego se reemplaza solo para esta captura)
      const seen = await page.evaluate((key) => {
        const g = window.__gye, it = (g.landmarks.info || []).find((i) => i.key === key) || { x: g.player.pos.x, z: g.player.pos.z, r: 120, none: true };
        const h = Math.max(70, Math.min(150, it.r * 0.9));
        const r = g.renderer; window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
        r.render = (sc, cam) => { if (cam === g.camera) { cam.position.set(it.x, h, it.z + h * 0.75); cam.lookAt(it.x, 0, it.z); } orig(sc, cam); };
        return { x: Math.round(it.x), z: Math.round(it.z), h: Math.round(h), none: !!it.none };
      }, spot.key);
      await page.waitForTimeout(4000);
      const tri2 = await page.evaluate(() => window.__gye.renderer.info.render.triangles);
      await page.screenshot({ path: `${out}/${size.name}-${name}-alto.png` });
      const sites = await page.evaluate(() => {
        const g = window.__gye, n = g.landmarks.north, p = g.player.pos, list = [];
        for (const s of n.sites) {
          const d = Math.hypot(s.x - p.x, s.z - p.z) - s.r;
          if (d > n.near) continue;
          let meshes = 0; if (s.obj) s.obj.traverse((m) => { if (m.isMesh) meshes++; });
          list.push({ k: s.key, d: Math.round(d), built: !!s.obj, meshes });
        }
        return list.sort((a, b) => a.d - b.d).slice(0, 12);
      });
      if (!useXZ && spot.key && spot.key.startsWith('sb-') && seen && seen.none) errors.push('falta el lugar ' + spot.key);
      report.push({ file, seen, tri_alto: tri2, sites, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
    } catch (e) {
      report.push({ file: `${size.name}-${name}`, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
