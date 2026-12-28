// Los gestos de los personajes dentro del juego, en un Chromium sin pantalla: retratos de cada pose en cada cuerpo (de frente y de lado, con
// el visor del panel), y el panel como lo ve quien lo usa, escogiendo cada pose por su nombre, en computadora y teléfono.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-poses.mjs capturas retratos <n>/<de> | panel <pc|tel>
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', que = 'retratos', cual = '0/1'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); return ok; };
const guarda = (name, u) => u && fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
const abre = async (tel) => {
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1200, height: 760 } });
  const p = await ctx.newPage(), er = []; p.setDefaultTimeout(150000);
  p.on('pageerror', (e) => er.push(String(e.stack || e).slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) er.push(m.text().slice(0, 600)); });
  await p.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await p.waitForFunction(() => !document.getElementById('admin').classList.contains('hidden'), null, { timeout: 10000 }).catch(() => {});
  const toca = async (s) => { await p.evaluate((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: 'center', inline: 'center' }); }, s); if (tel) await p.tap(s); else await p.click(s); await p.waitForTimeout(300); };
  await toca('#admin [data-tab="ped"]');
  return { p, er, toca, ctx };
};

if (que === 'retratos') {
  const [n, de] = cual.split('/').map(Number), { p, er } = await abre(false);
  await p.evaluate(() => {
    const A = window.__gye.admin; cancelAnimationFrame(A.raf); A.tick0 = A.tick; // el visor queda quieto: los cuadros se dan a mano
    window.__gira = (k) => { for (let i = 0; i < k; i++) A.tick(1 / 30); };
    window.__cam = (a, W, H) => { const r = A.renderer, c = A.camera, b = A.personBox, alto = b ? b.max.y : 2.7, k = alto / 2.65; if (r.domElement.width !== W) { r.setPixelRatio(1); r.setSize(W, H, false); } c.clearViewOffset(); c.fov = 26; c.aspect = W / H; c.near = 0.1; c.far = 100; c.position.set(Math.cos(a) * 7.4 * k, 1.75 * k, Math.sin(a) * 7.4 * k); c.lookAt(0, 1.32 * k, 0); c.updateProjectionMatrix(); r.render(A.scene, c); return r.domElement; };
  });
  const ids = (await p.evaluate(() => window.__gye.admin.catalog().filter((i) => i.tab === 'ped' && !i.officer && !i.hail).map((i) => [i.id, i.name]))).filter((_, i) => i % de === n);
  for (const [id, name] of ids) {
    const listo = await p.evaluate(async (id) => {
      const A = window.__gye.admin, it = A.catalog().find((i) => i.id === id); A.view.pose = null; A.show(it); cancelAnimationFrame(A.raf);
      for (let k = 0; k < 120; k++) { window.__gira(1); let hay = !!it.kind || !!it.hero; if (A.p3d) hay = A.p3d.gente.length > 0; else A.holder.traverse((o) => { if (o.isSkinnedMesh) hay = true; }); if (hay && k > 2) return true; await new Promise((r) => setTimeout(r, 250)); }
      return false;
    }, id);
    if (!check(`${name}: llega`, listo)) continue;
    const u = await p.evaluate(() => {
      const A = window.__gye.admin, P = [...document.querySelectorAll('#admin [data-pose]')].map((b) => b.dataset.pose), W = 480, H = 800, w = 240, h = 400;
      const q = document.createElement('canvas'); q.width = w * (P.length + 1); q.height = h * 2; const x = q.getContext('2d'); const o = { n: P.length };
      [null, ...P].forEach((id, i) => { A.view.pose = id; window.__gira(id === 'corre' ? 37 : 72); [0, Math.PI / 2].forEach((a, f) => { x.drawImage(window.__cam(a + 0.12, W, H), i * w, f * h, w, h); }); A.view.pose = null; window.__gira(40); });
      o.u = q.toDataURL('image/jpeg', 0.9); return o;
    }).catch((e) => ({ err: String(e).slice(0, 300) }));
    if (check(`${name}: once poses`, u.n === 11, u.err || u.n)) guarda('retrato-' + id.replace(':', '-'), u.u);
    // grandes, para la lámina y para mirar las manos
    const g = await p.evaluate(() => { const A = window.__gye.admin, o = {}; for (const id of [...document.querySelectorAll('#admin [data-pose]')].map((b) => b.dataset.pose)) { A.view.pose = id; window.__gira(id === 'corre' ? 37 : 72); o[id] = window.__cam(0.55, 720, 1080).toDataURL('image/jpeg', 0.93); A.view.pose = null; window.__gira(40); } window.__cam(0, 480, 800); return o; }).catch(() => ({}));
    for (const k in g) guarda(`grande-${id.replace(':', '-')}-${k}`, g[k]);
  }
  check('sin errores en la consola', !er.length, er.slice(0, 3).join(' | '));
}
if (que === 'panel') {
  const tel = cual === 'tel', { p, er, toca } = await abre(tel), foto = (n) => p.screenshot({ path: `${out}/${cual}-panel-${n}.png`, timeout: 90000 }).catch((e) => check('foto ' + n, false, String(e).slice(0, 200)));
  for (const [id, poses] of [['p3d:hombre-afroecuatoriano', null], ['cafiva-baby', ['beso', 'peina']], ['pelado', ['brazos']], ['jj', ['zapatos']], ['hero', ['pasadores']], ['ped:man', ['taxi']]]) {
    await toca(`#admin [data-id="${id}"] .txt`);
    if (id !== 'ped:man') await p.waitForTimeout(3500);
    const L = poses || await p.evaluate(() => [...document.querySelectorAll('#admin [data-pose]')].map((b) => b.dataset.pose));
    if (!poses) { check('panel: once poses con su nombre', L.length === 11, await p.evaluate(() => [...document.querySelectorAll('#admin [data-pose]')].map((b) => b.textContent.trim()).join(', '))); await foto('sin-pose'); }
    for (const k of L) {
      if (await p.evaluate((k) => window.__gye.admin.view.pose !== k, k)) await toca(`#admin [data-pose="${k}"]`);
      check(`panel: ${id} hace ${k}`, await p.evaluate((k) => { const A = window.__gye.admin, b = document.querySelector(`#admin [data-pose="${k}"]`); for (let i = 0; i < 60; i++) A.tick(1 / 30); const r = b.getBoundingClientRect(); return A.view.pose === k && b.classList.contains('on') && r.left >= -1 && r.right <= innerWidth + 1; }, k));
      await p.waitForTimeout(500); if (poses || ['taxi', 'cubre', 'cabeza'].includes(k)) await foto(`${id.replace(':', '-')}-${k}`);
    }
  }
  check('panel: sin errores', !er.length, er.slice(0, 2).join(' | '));
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
