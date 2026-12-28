import { chromium } from 'playwright';
import { inPage } from './piso-pagina.mjs';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
page.on('pageerror', (e) => console.log('ERR', String(e)));
await page.goto('http://localhost:4173/?hora=16'); await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
await page.click('#play'); await page.waitForTimeout(2500); await page.evaluate(inPage);
await page.waitForFunction(() => window.__gye.world.pending === 0 && window.__gye.traffic.peds.length > 8, null, { timeout: 60000 });
await page.evaluate(() => window.__rapido(true)); await page.waitForTimeout(6000);
const B = await page.evaluate(() => window.__bordillo()); console.log(JSON.stringify(B));
await page.evaluate((B) => { const P = window.__gye.player; P.pos.x = B.x - Math.cos(B.a) * 6; P.pos.z = B.z - Math.sin(B.a) * 6; P.heading = B.a; }, B);
await page.waitForTimeout(1500);
for (let v = 0; v < 6; v++) {
  await page.evaluate((B) => window.__reparte(B), B); await page.waitForTimeout(2500);
  const o = await page.evaluate(() => new Promise((res) => {
    const g = window.__gye, F = window.__fijos, out = [], cr = g.traffic.crowd; let n = 0, last = performance.now();
    for (const [, p] of F) { p.h.fx = null; p.h.act = null; p.__fijo = null; }
    const pi = (x, z) => +(window.__piso(x, z) - g.suelo.heightAt(x, z)).toFixed(3);
    const f = (t) => { n++; const dt = t - last; last = t;
      for (const [nom, p] of F) { const m = window.__mideFigura(p.h); if (m[0] > 7) { const h = p.h, A = h.an || {}; out.push([v0, nom.slice(0, 22), 'f' + n, Math.round(dt), m.join('/'), 'xz', p.pos.x.toFixed(2), p.pos.z.toFixed(2), 'piso', pi(p.pos.x, p.pos.z), 'hd', p.heading.toFixed(2), h.look.kind, h.look.scale.toFixed(2), h.id3 || '-', 'fi', p.fi ? p.fi.st : '-', 'down', p.down, 'swing', (p.swing || 0).toFixed(2), 'fall', h.lp[6], 'sit', h.lp[7], 'y', h.lp[1].toFixed(3), 'modo', A.modo, 'py', (A.py ?? 9).toFixed(3), 'pf', (A.pf || []).map((q) => q.toFixed(3)).join(','), 'pd', (A.pd || []).map((q) => q.toFixed(2)).join(','), 'V', (A.pv || []).map((q) => q[5].toFixed(3) + (q[7] ? 'a' : '')).join(','), 'mv', (A.mv ?? 0).toFixed(2), 'g', A.gx, A.gz].join(' ')); } }
      if (n < 240) requestAnimationFrame(f); else res(out); };
    const v0 = window.__v = (window.__v || 0) + 1; requestAnimationFrame(f);
  }));
  console.log('vuelta', v, o.length); for (const l of o.slice(0, 25)) console.log('  ', l);
}
await browser.close();
