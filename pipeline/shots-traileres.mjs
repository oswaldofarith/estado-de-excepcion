// Capturas de los tráileres en cada una de sus vías (src/traileres.js), en un Chromium sin pantalla (WebGL por
// software), en computadora y teléfono: espera a que pase uno de verdad, lo sigue desde la vereda y revisa que ninguno
// ande fuera. También mira la Francisco de Orellana y la vía a Daule pasada la
// Perimetral, donde no tiene que salir ninguno. SOLO=orellana,daule hace solo las que tengan esas palabras en el nombre.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ PARTE=1/3 node pipeline/shots-traileres.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const [parte, partes] = (process.env.PARTE || '1/1').split('/').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
const sizes = {
  pc: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, q: 'calidad=media' },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
};
const T = JSON.parse(fs.readFileSync(new URL('../public/data/trailers.json', import.meta.url), 'utf8'));
const key = (x, z) => `${x},${z}`;
const red = {};
for (let i = 0; i < T.edges.length; i += 3) { const [a, b, v] = T.edges.slice(i, i + 3); red[key(T.nodes[2 * a], T.nodes[2 * a + 1]) + '>' + key(T.nodes[2 * b], T.nodes[2 * b + 1])] = v; }
// [archivo, x, z, vía (0: ninguno), hora]
const spots = [
  ['perimetral', -8064, 1389, 1, 10], ['25-de-julio', -1165, 7208, 2, 11], ['la-aurora', -1580, -15459, 3, 15],
  ['via-a-salitre', 1700, -17900, 4, 9], ['via-samborondon', 4075, -16820, 5, 16],
  ['francisco-de-orellana', -4300, -13280, 6, 10], ['puente-vicente-rocafuerte', -4680, -14250, 6, 16],
  ['via-a-la-costa', -14482, -565, 7, 10], ['via-a-daule', -7230, -17100, 8, 9], ['pantanal', -9166, -20895, 8, 15],
  ['sin-orellana', -2850, -9400, 0, 11], ['sin-via-a-daule', -5572.4, -6543.1, 0, 11],
].filter(([n]) => !process.env.SOLO || process.env.SOLO.split(',').some((q) => n.includes(q)));
let k = 0, fails = 0;
for (const size of ['pc', 'tel']) for (const [name, x, z, via, hora] of spots) {
  if (size === 'tel' && !via) continue;
  if (k++ % partes !== parte - 1) continue;
  const ctx = await browser.newContext(sizes[size]), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const line = { file: `${size}-${name}` };
  try {
    await page.goto(`${base}?en=mallelfortin&hora=${hora}&${sizes[size].q}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled);
    await page.click('#play');
    await page.waitForTimeout(3000);
    await page.evaluate(([x, z, red, via]) => {
      const g = window.__gye, p = g.player, S = window.__t = { fuera: [], vistos: new Set(), v: null };
      g.daynight.update = () => g.daynight.apply();
      p.pos.x = x + 14; p.pos.z = z + 14;
      const key = (n) => `${n.x},${n.z}`;
      const r = g.renderer, orig = r.render.bind(r);
      r.render = (sc, cam) => {
        if (cam === g.camera) {
          // sin tarjeta gráfica pasa menos de un cuadro por segundo: mientras espera, adelanta el tráfico
          if (via && !window.__sigue) for (let i = 0; i < 12 && !(S.v && S.d < 120); i++) { g.traffic.update(1 / 20, p); if (S.v) S.d = Math.hypot(S.v.pos.x - p.pos.x, S.v.pos.z - p.pos.z); }
          const tr = [...g.traffic.vehicles].filter((v) => v.t.trailer && v.driver === 'ai' && v.ai && v.ai.to);
          for (const v of tr) { S.vistos.add(v); const e = red[key(v.ai.from) + '>' + key(v.ai.to)]; if (e === undefined) S.fuera.push(v.ai.edge && (v.ai.edge.name || v.ai.edge.t)); }
          const en = tr.filter((v) => red[key(v.ai.from) + '>' + key(v.ai.to)] === via).map((v) => [Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z), v]).sort((a, b) => a[0] - b[0])[0];
          if (!window.__sigue || !tr.includes(S.v)) S.v = en ? en[1] : null; // el más cercano, hasta que se lo empieza a seguir
          S.d = S.v ? Math.hypot(S.v.pos.x - p.pos.x, S.v.pos.z - p.pos.z) : null;
          if (S.v && window.__sigue) {
            const h = S.v.heading, fx = Math.cos(h), fz = Math.sin(h), t = innerWidth < innerHeight ? 1.5 : 1;
            const X = S.v.pos.x - fx * 5, Z = S.v.pos.z - fz * 5, y = g.suelo.heightAt(X, Z);
            cam.position.set(X + (fx * 17 - fz * 11) * t, y + 5.5 * t, Z + (fz * 17 + fx * 11) * t); cam.lookAt(X, y + 1.8, Z);
          } else if (!via) { const y = g.suelo.heightAt(x, z); cam.position.set(x + 30, y + 38, z + 70); cam.lookAt(x, y, z - 20); }
        }
        orig(sc, cam);
      };
    }, [x, z, red, via]);
    const { viewport } = sizes[size];
    if (size === 'pc') await page.setViewportSize({ width: 480, height: 300 }); // mientras espera, chica: sin tarjeta gráfica va muy despacio
    if (via) {
      await page.waitForFunction(() => window.__t.v && window.__t.d < 140, null, { timeout: 660000, polling: 200 });
      await page.evaluate(() => { window.__sigue = true; });
      await page.setViewportSize(viewport);
      await page.waitForTimeout(5000);
    } else { await page.waitForTimeout(90000); await page.setViewportSize(viewport); await page.waitForTimeout(5000); }
    await page.screenshot({ path: `${out}/${size}-${name}.png`, timeout: 90000 });
    Object.assign(line, await page.evaluate(() => { const S = window.__t, v = S.v; return { traileres: S.vistos.size, fuera: [...new Set(S.fuera)], d: S.d && Math.round(S.d), calle: v && v.ai.edge && v.ai.edge.name, tipo: v && v.type }; }));
    if (line.fuera.length || (via ? !line.traileres : line.traileres)) line.failed = 'tráileres donde no van, o ninguno donde sí';
  } catch (e) {
    line.failed = String(e).split('\n')[0];
    line.t = await page.evaluate(() => window.__t && { d: window.__t.d, vistos: window.__t.vistos.size, fuera: window.__t.fuera.slice(0, 5), pos: window.__gye.player.pos }).catch(() => null);
    await page.screenshot({ path: `${out}/${size}-${name}-falla.png`, timeout: 90000 }).catch(() => {});
  }
  if (errors.length) line.errors = errors.slice(0, 5);
  if (line.failed || errors.length) fails++;
  report.push(line); console.log(JSON.stringify(line));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen-${parte}.json`, JSON.stringify(report, null, 2));
process.exit(fails ? 1 : 0);
