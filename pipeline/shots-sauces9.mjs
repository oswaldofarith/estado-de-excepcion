// Capturas de Sauces 9 con más detalle (src/sauces9.js) en un Chromium sin pantalla, en computadora y teléfono: entra
// por ?en=parquesauces9 y ?en=mercadosauces9, revisa que el parque, la explanada y la antena se armen, y toma vistas desde
// arriba de las peatonales junto a la UPC, del Sector 2 con sus bloques en U y parqueaderos, de la explanada con el
// parque y el mercado, y de la antena; de noche, las peatonales con sus postes.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-sauces9.mjs capturas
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

// el marco del croquis (pipeline/sauces9.mjs): u por la Isidro Ayora hacia Sauces 6, v hacia Sauces 3
const A = [-1127, -6176], U = [-0.62019, -0.78445], V = [0.78445, -0.62019];
const G = (u, v) => [A[0] + u * U[0] + v * V[0], A[1] + u * U[1] + v * V[1]];
// vistas: punto mirado (x, z), altura y distancia de la cámara
const views = (S) => [
  { name: 'upc', at: S.upc, h: 55, d: 40 },
  { name: 'peatonales', at: G(600, 360), h: 45, d: 30 },
  { name: 'peatonales-cerca', at: G(600, 360), h: 14, d: 18 },
  { name: 'sector2', at: [-1215, -6545], h: 110, d: 60 },
  { name: 'parqueadero', at: [-1197, -6566], h: 40, d: 35 },
  { name: 'explanada', at: S.explC, h: 70, d: 55 },
  { name: 'parque', at: S.parkC, h: 30, d: 30 },
  { name: 'antena', at: S.ant, h: 28, d: 45, y: 18 },
  { name: 'sector1', at: G(60, 400), h: 90, d: 50 },
];

// en computadora puede abrirse el diálogo de una misión al empezar: con él abierto el juego queda en pausa
async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function goTo(page, x, z) {
  await closeTalk(page);
  await page.evaluate(([x, z]) => {
    const g = window.__gye, v = g.player.vehicle;
    // si va en carro, el juego pone al jugador donde está el carro: se mueve el carro también
    if (v && v.pos) { v.pos.x = x; v.pos.z = z; if (v.vel) { v.vel.x = 0; v.vel.z = 0; } }
    g.player.pos.x = x; g.player.pos.z = z; g.world.update(x, z);
  }, [x, z]);
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(1500);
}
async function shot(page, V) {
  const data = await page.evaluate((V) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const [x, z] = V.at;
    const y0 = g.player.pos.y || 0;
    cam.position.set(x - V.d * 0.6, y0 + V.h, z + V.d * 0.8);
    cam.lookAt(x, y0 + (V.y || 0), z);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, V);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=parquesauces9&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  if (await closeTalk(page)) await page.waitForTimeout(1000);
  const st = await page.evaluate(() => {
    const g = window.__gye, n = g.landmarks.north, S = n.places.sauces9, p = g.player.pos;
    const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
    if (S && S.parkC) g.player.heading = Math.atan2(S.parkC[1] - p.z, S.parkC[0] - p.x);
    return { S, pos: [p.x, p.z], inExpl: S && S.expl ? inside(p.x, p.z, S.expl) : false, zone: document.getElementById('zone').textContent };
  });
  check(size, 'hay datos de Sauces 9', !!st.S, st.S ? JSON.stringify(st.S.stats) : '');
  if (!st.S) { await ctx.close(); continue; }
  check(size, '?en=parquesauces9 empieza en la explanada', st.inExpl, `en ${st.pos.map((v) => v.toFixed(1))} · «${st.zone}»`);
  check(size, 'se arman el parque, la explanada y la antena', await waitFor(page, () => ['parque-sauces9', 'explanada-sauces9'].every((k) => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === k); return s && s.obj; }), 40000));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${size}-juego-parque.png` });
  for (const V of views(st.S)) {
    if (tel && !['peatonales', 'sector2', 'explanada'].includes(V.name)) continue;
    await goTo(page, V.at[0] + 30, V.at[1] + 30);
    if (V.name === 'antena') {
      const ok = await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'antena-sauces9'); return s && s.obj; }, 45000);
      const t0 = await page.evaluate(() => window.__gye.landmarks.north.time);
      await page.waitForTimeout(1000);
      const diag = await page.evaluate((t0) => {
        const g = window.__gye, n = g.landmarks.north, p = g.player.pos, s = n.sites.find((y) => y.key === 'antena-sauces9');
        const dd = (q) => Math.hypot(q.x - p.x, q.z - p.z) - q.r;
        let made = '';
        if (s && !s.obj) { try { const o = s.make(s); let k = 0; o.traverse(() => k++); made = ` · armada a mano: ${k} piezas`; s.obj = o; n.scene.add(o); } catch (e) { made = ` · al armarla falla: ${e && e.message}`; } }
        return `jugador ${p.x.toFixed(0)},${p.z.toFixed(0)}${g.player.vehicle ? ' (en carro)' : ''} · antena a ${s ? dd(s).toFixed(0) : '?'} m · sitios por armar más cerca ${n.sites.filter((q) => !q.obj && s && dd(q) < dd(s)).length} · reloj del norte avanzó ${(n.time - t0).toFixed(2)} s · diálogo ${g.missions && g.missions.talk.isOpen ? 'abierto' : 'cerrado'} · mapa ${g.cityMap && g.cityMap.isOpen ? 'abierto' : 'cerrado'} · metro ${g.metroRide && g.metroRide.isOpen ? 'abierto' : 'cerrado'}${made}`;
      }, t0);
      check(size, 'se arma la antena', ok, diag);
    }
    fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V));
  }
  if (!tel) {
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    const V = views(st.S).find((v) => v.name === 'peatonales');
    await goTo(page, V.at[0] + 30, V.at[1] + 30);
    fs.writeFileSync(`${out}/${size}-noche-peatonales.png`, await shot(page, V));
    await page.evaluate(() => window.__gye.daynight.skip(-10));
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo en Sauces 9 (swiftshader)', ok: true, extra: fps.toFixed(1) });
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  // el otro punto de partida: el mercado
  await page.goto(base + sep + 'en=mercadosauces9&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  await page.evaluate(() => { const g = window.__gye, S = g.landmarks.north.places.sauces9; if (S && S.marketC) g.player.heading = Math.atan2(S.marketC[1] - g.player.pos.z, S.marketC[0] - g.player.pos.x); });
  check(size, 'se arma el mercado', await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'mercado'); return s && s.obj && window.__gye.world.pending === 0; }, 60000));
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/${size}-juego-mercado.png` });
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
