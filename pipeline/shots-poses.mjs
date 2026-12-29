// Los gestos de los personajes dentro del juego, en un Chromium sin pantalla: retratos de cada pose en cada cuerpo (de frente y de lado, con
// el visor del panel), y el panel como lo ve quien lo usa, escogiendo cada pose por su nombre, en computadora y teléfono.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-poses.mjs capturas retratos <n>/<de> | panel <pc|tel> | calle <pc|tel>
// SOLO=brazos,…: nada más esas poses (para retratar el antes, con el juego de antes)
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', que = 'retratos', cual = '0/1'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/', SOLO = process.env.SOLO ? process.env.SOLO.split(',') : null;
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
  const ids = (await p.evaluate(() => window.__gye.admin.catalog().filter((i) => i.tab === 'ped' && !i.officer && !i.hail && !i.mil && !i.umo).map((i) => [i.id, i.name]))).filter((_, i) => i % de === n);
  for (const [id, name] of ids) {
    const listo = await p.evaluate(async (id) => {
      const A = window.__gye.admin, it = A.catalog().find((i) => i.id === id); A.view.pose = null; A.show(it); cancelAnimationFrame(A.raf);
      for (let k = 0; k < 120; k++) { window.__gira(1); let hay = !!it.kind || !!it.hero; if (A.p3d) hay = A.p3d.gente.length > 0; else A.holder.traverse((o) => { if (o.isSkinnedMesh) hay = true; }); if (hay && k > 2) return true; await new Promise((r) => setTimeout(r, 250)); }
      return false;
    }, id);
    if (!check(`${name}: llega`, listo)) continue;
    const u = await p.evaluate((SOLO) => {
      const A = window.__gye.admin, P = SOLO || [...document.querySelectorAll('#admin [data-pose]')].map((b) => b.dataset.pose), W = 480, H = 800, w = 240, h = 400;
      const q = document.createElement('canvas'); q.width = w * (P.length + 1); q.height = h * 2; const x = q.getContext('2d'); const o = { n: P.length };
      [null, ...P].forEach((id, i) => { A.view.pose = id; window.__gira(id === 'corre' ? 37 : 72); [0, Math.PI / 2].forEach((a, f) => { x.drawImage(window.__cam(a + 0.12, W, H), i * w, f * h, w, h); }); A.view.pose = null; window.__gira(40); });
      o.u = q.toDataURL('image/jpeg', 0.9); return o;
    }, SOLO).catch((e) => ({ err: String(e).slice(0, 300) }));
    if (check(`${name}: sus poses`, u.n === (SOLO ? SOLO.length : id === 'hero' ? 18 : /^(baby|diva|sweet|queen)$/.test(id) ? 22 : 14), u.err || u.n)) guarda('retrato-' + id.replace(':', '-'), u.u);
    // grandes, para la lámina y para mirar las manos
    const g = await p.evaluate((SOLO) => { const A = window.__gye.admin, o = {}; for (const id of SOLO || [...document.querySelectorAll('#admin [data-pose]')].map((b) => b.dataset.pose)) { A.view.pose = id; window.__gira(id === 'corre' ? 37 : 72); o[id] = window.__cam(0.55, 720, 1080).toDataURL('image/jpeg', 0.93); A.view.pose = null; window.__gira(40); } window.__cam(0, 480, 800); return o; }, SOLO).catch(() => ({}));
    for (const k in g) guarda(`grande-${id.replace(':', '-')}-${k}`, g[k]);
  }
  check('sin errores en la consola', !er.length, er.slice(0, 3).join(' | '));
}
if (que === 'panel') {
  const tel = cual === 'tel', { p, er, toca } = await abre(tel), foto = (n) => p.screenshot({ path: `${out}/${cual}-panel-${n}.png`, timeout: 90000 }).catch((e) => check('foto ' + n, false, String(e).slice(0, 200)));
  for (const [id, poses] of [['p3d:hombre-afroecuatoriano', null], ['baby', ['beso', 'peina']], ['pelado', ['brazos']], ['jj', ['zapatos']], ['hero', ['pasadores', 'brazos', 'celular']], ['ped:man', ['taxi']]]) {
    await toca(`#admin [data-id="${id}"] .txt`);
    if (id !== 'ped:man') await p.waitForTimeout(3500);
    const L = poses || await p.evaluate(() => [...document.querySelectorAll('#admin [data-pose]')].map((b) => b.dataset.pose));
    if (!poses) { check('panel: catorce poses con su nombre', L.length === 14, await p.evaluate(() => [...document.querySelectorAll('#admin [data-pose]')].map((b) => b.textContent.trim()).join(', '))); await foto('sin-pose'); }
    for (const k of L) {
      if (await p.evaluate((k) => window.__gye.admin.view.pose !== k, k)) await toca(`#admin [data-pose="${k}"]`);
      check(`panel: ${id} hace ${k}`, await p.evaluate((k) => { const A = window.__gye.admin, b = document.querySelector(`#admin [data-pose="${k}"]`); for (let i = 0; i < 60; i++) A.tick(1 / 30); const r = b.getBoundingClientRect(); return A.view.pose === k && b.classList.contains('on') && r.left >= -1 && r.right <= innerWidth + 1; }, k));
      await p.waitForTimeout(500); if (poses || ['taxi', 'cubre', 'cabeza', 'brazos', 'celular', 'reloj', 'cielo'].includes(k)) await foto(`${id.replace(':', '-')}-${k}`);
    }
  }
  check('panel: sin errores', !er.length, er.slice(0, 2).join(' | '));
}
if (que === 'calle') {
  // la calle de verdad: se deja pasar el tiempo y se retrata a quien, por su cuenta, hace cada cosa; después, la vista de quien juega y lo que cuesta
  const tel = cual === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 700 } });
  if (!tel) await ctx.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
  const p = await ctx.newPage(), er = []; p.setDefaultTimeout(200000);
  p.on('pageerror', (e) => er.push(String(e.stack || e).slice(0, 400))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) er.push(m.text().slice(0, 600)); });
  await p.goto(`${base}?en=-300,900&hora=11&vista=baja${tel ? '' : '&calidad=alta'}`, { waitUntil: 'load' });
  await p.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await p.tap('#play'); else await p.click('#play');
  await p.waitForTimeout(4000);
  await p.evaluate(() => {
    const g = window.__gye, T = g.traffic, real = g.look.render.bind(g.look), upd = T.update.bind(T), S = T.p3d;
    window.__quieto = (on) => { g.look.render = on ? () => {} : real; T.update = on ? () => {} : upd; };
    window.__anda = (n) => { for (let k = 0; k < n; k++) upd(1 / 30, g.player); };
    window.__pinta = (cam) => { const C = g.look.composer; if (!C) return g.renderer.render(g.scene, cam); const ps = C.passes.filter((q) => q.camera === g.camera); ps.forEach((q) => { q.camera = cam; }); C.render(); ps.forEach((q) => { q.camera = g.camera; }); };
    window.__foto = (q, a, dist, w = 1000, h = 750, fov = 36) => {
      const K = g.gente.k / 0.64, R = g.renderer, c = R.domElement, cam = g.camera.clone(), y = q.h.lp[1]; cam.clearViewOffset(); cam.aspect = c.width / c.height; cam.near = 0.1; cam.far = 1500; cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
      cam.position.set(q.pos.x + Math.cos(q.heading + a) * dist * K, y + 1.5 * K, q.pos.z + Math.sin(q.heading + a) * dist * K); cam.up.set(0, 1, 0); cam.lookAt(q.pos.x, y + 0.95 * K, q.pos.z); cam.updateMatrixWorld(true);
      S.emite(cam); T.crowd.flush(0); g.player.mesh.visible = false; window.__pinta(cam); g.player.mesh.visible = true;
      const l = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; l.width = w; l.height = h; l.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h); return l.toDataURL('image/jpeg', 0.92);
    };
  });
  await p.evaluate(() => window.__anda(300)); await p.waitForTimeout(8000); // se bajan los modelos
  const faltan = new Set(SOLO || ['taxi', 'saluda', 'cintura', 'brazos', 'peina', 'zapatos', 'pasadores', 'beso', 'cabeza', 'corre', 'cubre', 'celular', 'reloj', 'cielo']);
  const t0 = Date.now(); let v = 0;
  while (faltan.size && Date.now() - t0 < (tel ? 420000 : 900000)) {
    const r = await p.evaluate((F) => {
      window.__quieto(true); const g = window.__gye, T = g.traffic; let q = null, id = null;
      for (let k = 0; k < 900 && !q; k++) { window.__anda(1); if (k === 450 && F.includes('cubre')) for (const p of T.peds) if (Math.hypot(p.pos.x - g.player.pos.x, p.pos.z - g.player.pos.z) < 30) { p.scare = 3; p.asus = false; }
        for (const p of T.peds) if (Math.hypot(p.pos.x - g.player.pos.x, p.pos.z - g.player.pos.z) < 45 && (p.ge ? F.includes(p.ge.id) && p.h.po && p.h.po.w > 0.98 : p.prisa > 0 && p.prisa < 4 && F.includes('corre') && !(p.scare > 0))) { q = p; id = p.ge ? p.ge.id : 'corre'; break; } }
      if (!q) { window.__quieto(false); return { id: null, cuenta: T.poses.cuenta }; }
      const a = id === 'corre' ? 1.1 : 0.5; const o = { id, u: window.__foto(q, a, 5.2), u2: window.__foto(q, -0.7, 5.2), quien: q.h.id3 || q.h.look.kind, n: T.poses.n }; window.__quieto(false); return o;
    }, [...faltan]).catch((e) => ({ err: String(e).slice(0, 300) }));
    if (r.err) { check('calle', false, r.err); break; }
    if (r.id) { faltan.delete(r.id); check(`calle: ${r.id}`, true, `${r.quien}, ${r.n} a la vez`); guarda(`${cual}-calle-${r.id}-a`, r.u); guarda(`${cual}-calle-${r.id}-b`, r.u2); }
    if (++v % 4 === 0) await p.screenshot({ path: `${out}/${cual}-calle-vista-${v}.png`, timeout: 90000 }).catch(() => {});
  }
  if (SOLO) { await browser.close(); process.exit(0); }
  // dos que se saludan, vistos de lado
  const par = await p.evaluate(() => {
    window.__quieto(true); const g = window.__gye, T = g.traffic, hace = (p, ids) => p.ge && ids.includes(p.ge.id) && p.h.po && p.h.po.id === p.ge.id && p.h.po.w > 0.95; let o = null;
    for (let k = 0; k < 9000 && !o; k++) { window.__anda(1); for (const a of T.peds) if (hace(a, ['saluda', 'beso']) && T.poses.lejos(a) < 45) for (const b of T.peds) { const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z); if (a !== b && hace(b, ['saluda']) && d < (k < 6000 ? 9 : 14.5)) { o = { a, b, d }; break; } } }
    if (!o) { window.__quieto(false); return { err: JSON.stringify(T.poses.cuenta), hubo: T.poses.cuenta.responde > 0 }; }
    const q = { h: o.a.h, heading: Math.atan2(o.b.pos.z - o.a.pos.z, o.b.pos.x - o.a.pos.x), pos: { x: (o.a.pos.x + o.b.pos.x) / 2, z: (o.a.pos.z + o.b.pos.z) / 2 } }, dist = 4 + o.d;
    const r = { a: o.a.ge.id + ' ' + JSON.stringify(T.poses.cuenta), d: o.d, u: window.__foto(q, Math.PI / 2 - 0.25, dist), u2: window.__foto(q, -Math.PI / 2 + 0.25, dist) }; window.__quieto(false); return r;
  }).catch((e) => ({ err: String(e).slice(0, 300) }));
  check('calle: uno saluda y el otro responde', !!par.u || par.hubo /* basta con que haya pasado: coincidir los dos en la foto depende de la suerte; cuántas veces pasa lo mide smoke-poses-calle */, par.err || `${par.a}, a ${(par.d || 0).toFixed(1)} m`); if (!par.u && par.hubo) console.log('     [i] pasó, pero sin foto de los dos a la vez'); guarda(`${cual}-calle-par-a`, par.u); guarda(`${cual}-calle-par-b`, par.u2);
  check('calle: salieron todas', !faltan.size, [...faltan].join(', '));
  // lo que cuesta: el mismo cuadro con ocho personas haciendo gestos y sin ellos
  const m = await p.evaluate(() => {
    window.__quieto(true); const g = window.__gye, T = g.traffic, S = T.p3d, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4), l = [...T.peds].sort((a, b) => T.poses.lejos(a) - T.poses.lejos(b)).slice(0, 8);
    const mide = () => { const c = [], d = []; let n = 0, t = 0; for (let k = 0; k < 7; k++) { const t0 = performance.now(); T.crowd.repose(); T.crowd.flush(1 / 60); S.emite(g.camera); c.push(performance.now() - t0); const t1 = performance.now(); R.info.autoReset = false; R.info.reset(); window.__pinta(g.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); d.push(performance.now() - t1); n = R.info.render.calls; t = R.info.render.triangles; R.info.autoReset = true; } const med = (a) => +a.sort((x, y) => x - y)[3].toFixed(2); return { cpu: med(c), cuadro: med(d), llamadas: n, triangulos: t }; };
    const pon = (id) => { for (const q of l) q.h.gesto = id; for (let k = 0; k < 60; k++) { T.crowd.flush(1 / 30); for (const q of l) T.crowd.pose(q.h, q.pos.x, q.h.lp[1], q.pos.z, q.heading, 0, 0); } S.emite(g.camera); };
    pon(null); const sin = mide(); pon('brazos'); const con = mide(); pon(null); const sin2 = mide(); window.__quieto(false); return { sin, con, sin2 };
  }).catch((e) => ({ err: String(e).slice(0, 300) }));
  console.log(JSON.stringify(m)); check('calle: no se pone más pesado', !m.err && m.con.cuadro < Math.max(m.sin.cuadro, m.sin2.cuadro) * 1.15 + 4 && m.con.llamadas - m.sin.llamadas <= 4, m.err || '');
  check('calle: sin errores', !er.length, er.slice(0, 3).join(' | '));
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
