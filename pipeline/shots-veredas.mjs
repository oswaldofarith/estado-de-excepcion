// Capturas de esquinas para revisar las veredas (src/veredas.js), con el juego de verdad en un Chromium sin pantalla:
// cada lugar desde arriba, a la altura de un segundo piso y como lo ve el jugador, en computadora y en teléfono, con
// los triángulos y llamadas de dibujo, y la altura del piso en una pasada de lado a lado del cruce.
// Uso (con el juego servido en BASE): TAM=pc node pipeline/shots-veredas.mjs carpeta prefijo-
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', pre = process.argv[3] || '';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const LUGARES = [
  ['centro-malecon', 494, -1416, 45], ['centro', 392, -896, 35], ['centro-quito', -822, -1007, 40], ['sur-guasmo', -784, 6092, 35], ['sur-25julio', -824, 4841, 40],
  ['alborada', -3376, -6280, 50], ['norte-juantanca', -5316, -7366, 60], ['norte-cerro', -3610, -7824, 40], ['norte', -6298, -7497, 40],
  ['duran', 10600, 380, 40], ['samborondon', 4603, -13797, 45], ['parterre', -1015, -6260, 45], ['metrovia', -1669, 2788, 45], ['metrovia-centro', 123, 537, 45], ['redondel', -20456, 2343, 70], ['noche', -822, -1007, 40, 21],
];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const rep = [];
for (const [size, opts, cal] of [['pc', { viewport: { width: 1280, height: 720 } }, 'alta'], ['tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'media']]) {
  if (process.env.TAM && process.env.TAM !== size) continue;
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await page.goto(`${base}?hora=11&lluvia=no&calidad=${cal}&en=malecon9deoctubre`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 300000 });
  if (opts.hasTouch) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(3000);
  await page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) t.close(); });
  for (const [n, x, z, h, hora = 11] of LUGARES) {
    if (process.env.SOLO && !process.env.SOLO.split(',').includes(n)) continue;
    const e0 = errs.length;
    await page.evaluate((h) => { const d = window.__gye.daynight; d.hour = h; d.apply(); }, hora);
    // lleva al personaje a la vereda más cercana (12 a 25 m del cruce) y carga lo de alrededor
    const st = await page.evaluate(async ([x, z]) => {
      const g = window.__gye, w = g.world, p = g.player;
      if (p.vehicle) p.toggleCar();
      p.pos.x = x; p.pos.z = z; if (p.sync) p.sync();
      const t0 = performance.now(); w.frameBudget = 12;
      for (;;) { w.update(x, z); if (!w.pending || performance.now() - t0 > 40000) break; await new Promise((r) => setTimeout(r, 0)); }
      w.frameBudget = 1;
      try { g.landmarks.north.prepare(x, z, 300); } catch { /* sin lugares hechos a mano */ }
      const near = [...w.chunks.values()].filter((c) => c.state === 'built' && c.data && Math.abs((c.i + 0.5) * w.C - x) < 300 && Math.abs((c.j + 0.5) * w.C - z) < 300);
      const borde = (a, b) => { let m = Infinity; for (const c of near) for (const r of c.data.roads) if (!r.u && !r.e) for (let i = 0; i + 3 < r.p.length; i += 2) { const dx = r.p[i + 2] - r.p[i], dz = r.p[i + 3] - r.p[i + 1], t = Math.max(0, Math.min(1, ((a - r.p[i]) * dx + (b - r.p[i + 1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(r.p[i] + dx * t - a, r.p[i + 1] + dz * t - b) - r.w / 2); } return m; };
      busca: for (let rr = 9; rr < 40; rr += 1.5) for (let a = 0; a < 24; a++) {
        const xx = x + Math.cos((a / 24) * Math.PI * 2) * rr, zz = z + Math.sin((a / 24) * Math.PI * 2) * rr, d = borde(xx, zz);
        if (d > 0.5 && d < 1.2 && !w.blocked(xx, zz, 0.5)) { p.pos.x = xx; p.pos.z = zz; break busca; }
      }
      p.heading = Math.atan2(x - p.pos.x, z - p.pos.z); if (p.sync) p.sync();
      return { x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), pend: w.pending };
    }, [x, z]);
    await page.waitForTimeout(3500);
    Object.assign(st, await page.evaluate(([x, z]) => {
      const g = window.__gye, p = g.player, i = g.renderer.info.render, S = g.suelo;
      // pasada del jugador al otro lado del cruce: escalones más altos que un bordillo serían un tropezón
      const dx = x - p.pos.x, dz = z - p.pos.z; let ref = S.groundY(p.pos.x, p.pos.z), max = 0; const pie = ref - S.heightAt(p.pos.x, p.pos.z), cuerpo = p.pos.y - ref;
      for (let k = 1; k <= 80; k++) { const y = S.groundY(p.pos.x + (dx * k) / 40, p.pos.z + (dz * k) / 40, ref); max = Math.max(max, Math.abs(y - ref)); ref = y; }
      return { tri: i.triangles, calls: i.calls, geo: g.renderer.info.memory.geometries, vereda: +pie.toFixed(2), cuerpo: +cuerpo.toFixed(2), escalon: +max.toFixed(2) };
    }, [x, z]));
    for (const [v, alto, lejos, ang] of [['arriba', h, h * 0.55, 0.8], ['cerca', 7, 19, 0.8]]) {
      const data = await page.evaluate(([x, z, h, d, ang]) => {
        const g = window.__gye, cam = new g.THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, 3000);
        if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
        const y = g.suelo.heightAt(x, z) || 0, r = g.renderer;
        cam.position.set(x + Math.cos(ang) * d, y + h, z + Math.sin(ang) * d); cam.lookAt(x, y, z);
        r.render(g.scene, cam);
        return r.domElement.toDataURL('image/jpeg', 0.8);
      }, [x, z, alto, lejos, ang]);
      fs.writeFileSync(`${out}/${pre}${size}-${n}-${v}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
    }
    try { await page.screenshot({ path: `${out}/${pre}${size}-${n}-juego.jpg`, type: 'jpeg', quality: 72, timeout: 90000 }); } catch { console.log('sin captura', n); }
    st.errs = [...new Set(errs.slice(e0))].slice(0, 3);
    rep.push({ size, n, ...st });
    console.log(`${st.errs.length ? 'FALLA' : 'ok   '} [${size}] ${n} ${JSON.stringify(st)}`);
  }
  await ctx.close();
}
fs.writeFileSync(`${out}/${pre}${process.env.TAM || 'todo'}-resumen.json`, JSON.stringify(rep, null, 1));
await browser.close();
