// Capturas de los monumentos (Guacamayo, Mono Machín, Iguana, Orquídea, Guayas y Quil, Eloy Alfaro, las Manos
// Entrelazadas y el Terminal Terrestre) en un Chromium sin pantalla, en computadora y teléfono: empieza en el
// ?en= del primero (MON=guayasquil,alfaro… elige cuáles), comprueba el punto de partida, y va a cada uno: espera
// que se arme, toma la vista del juego y tres vistas de cerca con una cámara aparte (y una de noche).
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-monumentos.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => {
  results.push({ size, name, ok, extra });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const ALL = ['guacamayo', 'mono', 'iguana', 'orquidea', 'guayasquil', 'alfaro', 'manos', 'terminal'];
const KEYS = process.env.MON ? process.env.MON.split(',').filter((k) => ALL.includes(k)) : ALL;
const K0 = KEYS[0];
// vistas: distancia (en altos del monumento), ángulo desde el frente y altura de la cámara (fracción del alto)
const VIEWS = { frente: [1.25, 0, 0.45], lado: [1.25, 1.2, 0.5], atras: [1.3, 2.6, 0.55] };
const HT = { guacamayo: 17, mono: 11.5, iguana: 9, orquidea: 8, guayasquil: 31, alfaro: 15.2, manos: 21, terminal: 28 };
// el terminal es más largo que alto: la cámara se aleja más
const FAR = { terminal: 3.4, guayasquil: 1.3 };
// qué tan lejos puede quedar el jugador al empezar (el terminal es enorme y su ?en= está en la calle de enfrente)
const NEAR = { terminal: 130, guayasquil: 60 };

async function shot(page, key, ang, dist, hy) {
  const data = await page.evaluate(([k, ang, dist, hy, H, F]) => {
    const g = window.__gye, m = g.landmarks.north.monumentos.at[k], s = g.landmarks.north.sites.find((q) => q.key === k);
    const y0 = s && s.obj ? s.obj.position.y : 0, L = Math.hypot(...m.face), fx = m.face[0] / L, fz = m.face[1] / L;
    const c = Math.cos(ang), sn = Math.sin(ang), dx = fx * c - fz * sn, dz = fz * c + fx * sn;
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.5, 3000);
    cam.position.set(m.x + dx * H * dist * F, y0 + H * hy + 1.5, m.z + dz * H * dist * F);
    cam.lookAt(m.x, y0 + H * 0.45, m.z);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [key, ang, dist, hy, HT[key], FAR[key] || 1]);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + `?en=${K0}&hora=10`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  const start = await page.evaluate((k) => { const g = window.__gye, m = g.landmarks.north.monumentos.at[k]; return Math.hypot(g.player.pos.x - m.x, g.player.pos.z - m.z); }, K0);
  // ?en= deja al jugador en la vereda de la calle más cercana, junto a su carro: a la vista del monumento
  check(size, `?en=${K0} empieza a la vista`, start < (NEAR[K0] || 50), `a ${start.toFixed(0)} m`);
  for (const key of KEYS) {
    const ok = await page.evaluate((k) => {
      const g = window.__gye, q = g.landmarks.pos[k], m = g.landmarks.north.monumentos.at[k];
      if (!q || !m) return false;
      g.player.pos.x = q[0] + 25; g.player.pos.z = q[1] + 25;
      g.player.heading = Math.atan2(m.z - g.player.pos.z, m.x - g.player.pos.x);
      return true;
    }, key);
    check(size, `?en=${key} existe`, ok);
    if (!ok) continue;
    check(size, `se arma ${key}`, await waitFor(page, (k) => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === k); return s && s.obj; }, 40000, key));
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.waitForTimeout(2500);
    const near = await page.evaluate((k) => {
      const g = window.__gye, i = g.landmarks.info.find((x) => x.key === k), p = g.player.pos;
      return { label: i ? i.name : '', d: i ? Math.hypot(i.x - p.x, i.z - p.z) : -1, place: (document.getElementById('place') || {}).innerText || '' };
    }, key);
    check(size, `lugar cercano: ${key}`, near.d >= 0 && near.d < (NEAR[key] || 40), `${near.label} a ${near.d.toFixed(0)} m · «${near.place.replace(/\s+/g, ' ').slice(0, 60)}»`);
    await page.screenshot({ path: `${out}/${size}-${key}.png` });
    for (const [name, [dist, ang, hy]] of Object.entries(VIEWS)) {
      if (tel && name !== 'frente') continue;
      fs.writeFileSync(`${out}/${size}-${key}-${name}.png`, await shot(page, key, ang, dist, hy));
    }
    if (!tel && (key === 'guacamayo' || key === 'guayasquil' || key === 'alfaro' || key === 'terminal')) {
      await page.evaluate(() => window.__gye.daynight.skip(10));
      await page.waitForTimeout(1500);
      fs.writeFileSync(`${out}/${size}-${key}-noche.png`, await shot(page, key, 0.5, 1.3, 0.4));
      await page.evaluate(() => window.__gye.daynight.skip(-10));
    }
    // caminar hacia el monumento: se pone al jugador al este, camina al oeste (A) y choca con la base
    if (!tel && key !== 'terminal') {
      const p0 = await page.evaluate((k) => {
        const g = window.__gye, m = g.landmarks.north.monumentos.at[k];
        g.player.pos.x = m.x + 14; g.player.pos.z = m.z; g.player.speed = 0;
        return g.player.pos.x;
      }, key);
      await page.keyboard.down('KeyA'); await page.waitForTimeout(4500); await page.keyboard.up('KeyA');
      const r = await page.evaluate((k) => { const g = window.__gye, m = g.landmarks.north.monumentos.at[k]; return { x: g.player.pos.x, d: Math.hypot(g.player.pos.x - m.x, g.player.pos.z - m.z) }; }, key);
      results.push({ size, name: `camina hacia ${key}`, ok: true, extra: `avanzó ${(p0 - r.x).toFixed(1)} m a ${r.d.toFixed(1)} m del centro` });
      // con swiftshader el juego va a 2 cuadros por segundo y apenas avanza: el choque se prueba paso a paso
      const c = await page.evaluate((k) => {
        const g = window.__gye, m = g.landmarks.north.monumentos.at[k], p = { x: m.x + 14, z: m.z + 0.01 }, push = { x: 0, z: 0 };
        for (let i = 0; i < 200; i++) { p.x -= 0.25; g.world.collide(p, 0.45, push); }
        return Math.hypot(p.x - m.x, p.z - m.z);
      }, key);
      check(size, `no se atraviesa ${key}`, c > 2, `queda a ${c.toFixed(1)} m del centro`);
    }
  }
  // en la computadora, cada atajo ?en= deja a la vista de su monumento
  if (!tel) {
    for (const key of KEYS.filter((k) => k !== K0)) {
      await page.goto(base + `?en=${key}&hora=10`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(4000);
      const d = await page.evaluate((k) => { const g = window.__gye, m = g.landmarks.north.monumentos.at[k]; return Math.hypot(g.player.pos.x - m.x, g.player.pos.z - m.z); }, key);
      check(size, `?en=${key} empieza a la vista`, d < (NEAR[key] || 50), `a ${d.toFixed(0)} m`);
      await waitFor(page, () => window.__gye.world.pending === 0, 60000);
      await page.waitForTimeout(2000);
      await page.screenshot({ path: `${out}/${size}-inicio-${key}.png` });
    }
  }
  if (!tel) {
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo (swiftshader)', ok: true, extra: fps.toFixed(1) });
    console.log(`info [${size}] cuadros por segundo ${fps.toFixed(1)}`);
    // mapa M: los cuatro en la lista de lugares
    await page.keyboard.press('KeyM');
    await waitFor(page, () => window.__gye.cityMap.isOpen && window.__gye.cityMap.data, 20000);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/${size}-mapa.png` });
    await page.keyboard.press('KeyM');
  }
  check(size, 'sin errores en la consola', errors.length === 0, [...new Set(errors)].slice(0, 6).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
