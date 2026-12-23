// Capturas de la casa esquinera de Sauces 9, manzana R7 villa 1 (src/casar7.js), en un Chromium sin pantalla, en
// computadora y teléfono: entra por ?en=casasauces9 (empieza en la calle de la UPC, a unos 40 m), revisa que la casa se arme y que la casa genérica del solar ya
// no esté, y toma la vista de la foto (desde la esquina de enfrente, a la altura de los ojos), la del lado del portón,
// una desde arriba y una de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-casar7.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// el marco del solar (src/casar7.js): A la esquina de la casa, s por la Peatonal 3A, t por la peatonal del garaje
const A = [-1301.3, -6907.6], E1 = [0.63857, 0.76956], E2 = [-E1[1], E1[0]];
const W = (s, t) => [A[0] + E1[0] * s + E2[0] * t, A[1] + E1[1] * s + E2[1] * t];
// vistas: desde (s, t, alto) hacia (s, t, alto)
const views = [
  { name: 'foto', from: [-7, -7.2, 1.9], to: [1.2, 3.2, 2.6] },
  { name: 'porton', from: [-3.6, 15, 1.7], to: [0, 3.5, 2.4] },
  { name: 'peatonal', from: [8, -3.6, 1.7], to: [0, 0, 2.4] },
  { name: 'arriba', from: [-14, -12, 16], to: [2.5, 4.5, 2] },
];

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function shot(page, V) {
  const data = await page.evaluate(([f, t]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.3, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y0 = g.player.pos.y || 0, hy = () => y0;
    cam.position.set(f[0], hy(f[0], f[1]) + f[2], f[1]);
    cam.lookAt(t[0], hy(t[0], t[1]) + t[2], t[1]);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [[...W(V.from[0], V.from[1]), V.from[2]], [...W(V.to[0], V.to[1]), V.to[2]]]);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=casasauces9&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  if (await closeTalk(page)) await page.waitForTimeout(1000);
  const [cx, cz] = W(-4.2, -6.4), [hx, hz] = W(3.05, 5.8);
  const st = await page.evaluate(([cx, cz, hx, hz]) => {
    const g = window.__gye, p = g.player.pos;
    g.player.heading = Math.atan2(hz - p.z, hx - p.x);
    return { pos: [p.x, p.z], d: Math.hypot(p.x - cx, p.z - cz), gone: g.world.isExcluded(hx, hz) };
  }, [cx, cz, hx, hz]);
  check(size, '?en=casasauces9 empieza cerca de la casa (en la calle de la UPC, junto a su carro)', st.d < 45, `en ${st.pos.map((v) => v.toFixed(1))} · a ${st.d.toFixed(1)} m`);
  check(size, 'la casa genérica del solar se quita', st.gone);
  check(size, 'se arma la casa', await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'casa-r7-sauces9'); return s && s.obj; }, 45000));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  for (const V of views) {
    if (tel && !['foto', 'porton'].includes(V.name)) continue;
    fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V));
  }
  if (!tel) {
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    fs.writeFileSync(`${out}/${size}-noche.png`, await shot(page, views[0]));
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
