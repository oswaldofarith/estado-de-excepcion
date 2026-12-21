// Capturas de las casas de las laderas (pipeline/build-laderas.mjs) en un Chromium sin pantalla, en computadora y
// teléfono: entra por ?en=mapasingue, revisa que los chunks de ladera se armen con sus casas (sólidos para chocar) y
// toma vistas desde el aire de la parte más poblada de cada cerro, más dos vistas del monte que queda sin casas
// (Bosques de Bellavista en San Eduardo y el Cerro del Carmen hacia el oeste). Una vista a la altura de la calle.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-laderas.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// el chunk con más casas de ladera en cada cerro (desde los datos)
const terrain = JSON.parse(fs.readFileSync('public/data/terrain.json', 'utf8'));
const best = new Map();
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8'));
  for (const [k, c] of Object.entries(d)) {
    const n = c.buildings.filter((b) => b.lad).length;
    if (!n) continue;
    const [i, j] = k.split('_').map(Number), x = i * 200 + 100, z = j * 200 + 100;
    let hill = null, hd = Infinity;
    for (const h of terrain.hills) { const dd = Math.hypot(h.x - x, h.z - z); if (dd < hd) { hd = dd; hill = h.key; } }
    const b = best.get(hill);
    if (!b || n > b.n) best.set(hill, { k, n, at: [x, z] });
  }
}
const views = [];
for (const key of ['santaana', 'carmen', 'mapasingue', 'miradornorte', 'saneduardo', 'sanfelipe', 'cerroazul']) {
  const b = best.get(key);
  if (b) views.push({ name: key, at: b.at, h: 150, d: 160, n: b.n, k: b.k });
}
views.push({ name: 'monte-bellavista', at: [-4700, -2300], h: 260, d: 330 });
views.push({ name: 'monte-carmen', at: [-250, -1250], h: 170, d: 200 });
console.log('vistas:', views.map((v) => `${v.name} ${v.k || ''} ${v.n || ''}`).join(' · '));

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function goTo(page, x, z) {
  await closeTalk(page);
  await page.evaluate(([x, z]) => {
    const g = window.__gye, v = g.player.vehicle;
    if (v && v.pos) { v.pos.x = x; v.pos.z = z; if (v.vel) { v.vel.x = 0; v.vel.z = 0; } }
    g.player.pos.x = x; g.player.pos.z = z; g.world.update(x, z);
  }, [x, z]);
  await waitFor(page, () => window.__gye.world.pending === 0, 90000);
  await page.waitForTimeout(1500);
}
async function shot(page, V) {
  const data = await page.evaluate((V) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const [x, z] = V.at;
    const y0 = 0;
    cam.position.set(x - V.d * 0.6, y0 + V.h, z + V.d * 0.8);
    cam.lookAt(x, y0 + (V.y || 20), z);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, V);
  return Buffer.from(data.split(',')[1], 'base64');
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=mapasingue&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  if (await closeTalk(page)) await page.waitForTimeout(1000);
  for (const V of views) {
    if (tel && !['santaana', 'mapasingue', 'monte-bellavista'].includes(V.name)) continue;
    await goTo(page, V.at[0] + 20, V.at[1] + 20);
    if (V.k) {
      const st = await page.evaluate((k) => {
        const ch = window.__gye.world.chunks.get(k);
        if (!ch || !ch.data) return null;
        return { state: ch.state, lad: ch.data.buildings.filter((b) => b.lad).length, solid: ch.solid ? ch.solid.length : 0, all: ch.data.buildings.length };
      }, V.k);
      check(size, `se arma ${V.name} (${V.k}) con sus casas de ladera`, !!st && st.state === 'built' && st.lad === V.n && st.solid >= st.lad * 0.9, st ? `${st.lad} de ladera · ${st.all} edificios · ${st.solid} sólidos` : 'sin chunk');
    }
    fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V));
  }
  // a la altura de la calle, en Mapasingue
  const M = views.find((v) => v.name === 'mapasingue');
  if (M) {
    await goTo(page, M.at[0], M.at[1]);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${out}/${size}-juego-mapasingue.png` });
    if (!tel) fs.writeFileSync(`${out}/${size}-mapasingue-cerca.png`, await shot(page, { at: M.at, h: 35, d: 45 }));
  }
  if (!tel) {
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo en Mapasingue (swiftshader)', ok: true, extra: fps.toFixed(1) });
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
