// Cafiva Diva en 3D dentro del juego, en un Chromium sin pantalla (computadora y teléfono): afuera de SA conversa con las
// demás, al llegar voltea y saluda, y sale en el visor del panel. Mide lo que cuesta. Baby sigue siendo la que era.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-cafivadiva.mjs capturas [pc|tel]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', solo = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = async (page, name) => { try { await page.screenshot({ path: `${out}/${name}.png`, timeout: 90000 }); } catch (e) { console.log('sin captura', name, String(e).split('\n')[0]); } };

const inPage = () => {
  const g = window.__gye, look = g.look, real = look.render.bind(look);
  window.__rapido = (on) => { look.render = on ? () => {} : real; };
  window.__diva = () => g.missions.caf.g.get('diva');
  // cámara a un lado de ella, medida desde hacia dónde mira (ang 0 = de frente) y a su tamaño; mide lo que se dibujó
  window.__retrato = (ang, dist, alto, mira, fov, w, h, px = 0, sola = true) => {
    const o = window.__diva(), P = o.m.position, K = o.m.scale.x, cam = g.camera.clone(), R = g.renderer, c = R.domElement, a = o.heading + ang;
    cam.clearViewOffset(); cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / (c.width / c.height))) * 180) / Math.PI; cam.near = 0.1; cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    cam.position.set(P.x + Math.cos(a) * dist * K, P.y + alto * K, P.z + Math.sin(a) * dist * K); cam.up.set(0, 1, 0); cam.lookAt(P.x + px, P.y + mira * K, P.z); cam.updateMatrixWorld(true);
    // sola: sin la gente ni Baby por delante
    const b = g.missions.caf.g.get('baby'), quita = sola ? [...g.scene.children.filter((q) => q.isInstancedMesh && (q === g.traffic.crowd.body || q.material === g.traffic.crowd.accMat)), b && b.m].filter((q) => q && q.visible) : [];
    quita.forEach((q) => { q.visible = false; });
    R.render(g.scene, cam);
    quita.forEach((q) => { q.visible = true; });
    const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; q.width = w; q.height = h;
    q.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h);
    return { u: q.toDataURL('image/jpeg', 0.92), calls: R.info.render.calls, tris: R.info.render.triangles };
  };
  window.__espera = (hasta, ms) => new Promise((res) => { const cond = new Function('g', 'M', `return (${hasta});`), t0 = performance.now(); const f = () => { const ok = cond(g, g.missions); if (ok || performance.now() - t0 > ms) res(!!ok); else requestAnimationFrame(f); }; f(); });
};
const guarda = (name, r) => fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(r.u.split(',')[1], 'base64'));

for (const size of ['pc', 'tel']) {
  if (solo && solo !== size) continue;
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=16&mision=cafivas', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(2500);
  await page.evaluate(inPage);
  const retrato = async (name, ...a) => { try { const r = await page.evaluate((a) => window.__retrato(...a), a); guarda(`${size}-${name}`, r); return r; } catch (e) { check(size, `retrato ${name}`, false, String(e).split('\n')[0]); return null; } };

  // ---------- acepta el mensaje ----------
  check(size, 'llega el mensaje de Cafiva Baby', await waitFor(page, () => window.__gye.phone.threads.some((t) => t.who === 'baby' && t.offer), 60000));
  if (tel) await page.tap('#btn-phone'); else await page.keyboard.press('KeyP');
  await waitFor(page, () => window.__gye.phone.isOpen, 5000);
  await page.waitForTimeout(1200);
  if (tel) await page.tap('#phone [data-chat="baby"]'); else await page.keyboard.press('Enter');
  await waitFor(page, () => document.querySelectorAll('#phone .ph-reply').length > 0, 8000);
  await page.waitForTimeout(800);
  if (tel) await page.tap('#phone [data-reply="0"]'); else await page.keyboard.press('Enter');
  check(size, 'empieza la misión', await waitFor(page, () => { const a = window.__gye.missions.active; return a && a.m.id === 'cafivas'; }, 120000));

  // ---------- afuera de SA, a unos 45 m: camina con el celular ----------
  await page.evaluate(() => { const g = window.__gye, p = g.missions.places.sa, P = g.player; P.pos.x = p.x + 6; P.pos.z = p.z - 48; P.heading = Math.PI / 2; });
  check(size, 'aparece con su modelo 3D', await waitFor(page, () => { const o = window.__diva(); return !!(o && o.m && !o.h); }, 60000), JSON.stringify(await page.evaluate(() => { const o = window.__diva(); return o && { h: !!o.h, m: !!o.m }; })));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.evaluate(() => window.__rapido(true));
  await page.evaluate(() => window.__gye.missions.marks.hide()); // sin el aro verde del punto, que tiñe las fotos
  await page.waitForTimeout(3000);
  const quieta = await page.evaluate(() => { const g = window.__gye, o = window.__diva(), p = g.missions.places.sa, b = g.missions.caf.g.get('baby'); return { dx: +(o.x - p.x).toFixed(2), dz: +(o.z - p.z).toFixed(2), act: o.act, baby: !!(b && b.m) }; });
  check(size, 'espera en su lugar, conversando, y Baby sigue en 3D', Math.abs(quieta.dx + 2.2) < 0.6 && Math.abs(quieta.dz - 0.2) < 0.6 && quieta.act === 'talk' && quieta.baby, JSON.stringify(quieta));
  await retrato('conversa', 0.5, 4.6, 1.4, 0.95, 28, 720, 960);
  // caminando, cuadro a cuadro: 24 cuadros de un paso y medio, con la cámara a un costado (el juego en pausa para que salgan parejos)
  const anda = await page.evaluate(async () => {
    const g = window.__gye, C = g.missions.caf, o = window.__diva(), fs = [], ps = C.posa, z0 = o.z, h0 = o.heading;
    C.posa = () => {};
    o.heading = Math.PI / 2; o.m.rotation.y = -o.heading; let z = z0 - 1.1;
    for (let i = 0; i < 45; i++) { z += 0.95 / 20; o.m.position.z = z; o.m.userData.posa(1 / 20, {}); if (i >= 21) fs.push(window.__retrato(-1.05, 4.6, 1.3, 0.92, 28, 540, 720).u); }
    o.z = z0; o.heading = h0; C.posa = ps;
    return fs;
  });
  anda.forEach((u, i) => guarda(`${size}-anda-${String(i).padStart(2, '0')}`, { u }));

  // ---------- al llegar ----------
  await page.evaluate(() => { const g = window.__gye, o = window.__diva(), P = g.player; P.pos.x = o.x + 9; P.pos.z = o.z - 3; });
  await page.evaluate(() => window.__espera("M.caf.g.get('diva').m.userData.S.gr>0.95&&M.caf.g.get('diva').m.userData.S.mv<0.1", 15000));
  await retrato('saluda', 0.25, 4.6, 1.35, 0.95, 26, 720, 960);
  const mira = await page.evaluate(() => { const g = window.__gye, o = window.__diva(), P = g.player.pos, d = Math.atan2(P.z - o.z, P.x - o.x) - o.heading; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); });
  check(size, 'voltea a verte', mira < 0.25, mira.toFixed(2) + ' rad');
  // la cara de Diva, medida durante 8 segundos (la captura «idle» la dejaba viendo hasta 30° a un lado)
  await page.waitForTimeout(1500);
  const cara = await page.evaluate(async () => { const g = window.__gye, o = window.__diva(), P = g.player.pos, h = o.m.userData.mesh.skeleton.bones.find((b) => b.name === 'head').matrixWorld.elements, t0 = performance.now(); let r = 0; while (performance.now() - t0 < 8000) { const a = Math.atan2(h[2], h[0]) - Math.atan2(P.z - o.z, P.x - o.x); r = Math.max(r, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI); await new Promise((f) => requestAnimationFrame(f)); } return r; });
  check(size, 'te mira a la cara', cara < 14, cara.toFixed(1) + ' grados lo más');
  await retrato('frente', 0, 4.6, 1.2, 0.9, 25, 720, 960);
  await retrato('perfil', Math.PI / 2, 4.6, 1.2, 0.9, 25, 720, 960);
  await retrato('espalda', Math.PI, 4.6, 1.2, 0.9, 25, 720, 960);
  await retrato('cara', 0.2, 1.7, 1.55, 1.5, 24, 900, 900);
  await retrato('con-sus-amigas', 0.15, 6.5, 1.7, 0.95, 40, 1200, 800, -0.6, false);
  for (const [i, a] of [0.8, 1.3, -0.7, -1.2, 2.4].entries()) await retrato('grupo-' + i, a, 5.2, 1.7, 0.95, 46, 1200, 800, 0.8, false);
  // lo mismo de día, para verla con el sol
  await page.evaluate(() => { const d = window.__gye.daynight; window.__h = d.hour; d.hour = 16.2; d.apply(); });
  await page.waitForTimeout(1200);
  await retrato('dia-frente', 0.35, 4.6, 1.2, 0.9, 25, 720, 960);
  await page.evaluate(() => { window.__gye.traffic.crowd.body.visible = false; });
  await retrato('dia-perfil', -Math.PI / 2, 4.6, 1.2, 0.9, 25, 720, 960);
  await page.evaluate(() => { window.__gye.traffic.crowd.body.visible = true; });
  await retrato('dia-cara', 0.25, 1.7, 1.55, 1.5, 24, 900, 900);
  await page.evaluate(() => { const d = window.__gye.daynight; d.hour = window.__h; d.apply(); });
  // cuánto cuesta dibujarla: el mismo cuadro con y sin ella
  const costo = await page.evaluate(() => { const a = window.__retrato(0, 4.6, 1.2, 0.9, 25, 72, 96), o = window.__diva(); o.m.visible = false; const b = window.__retrato(0, 4.6, 1.2, 0.9, 25, 72, 96); o.m.visible = true; return { tris: a.tris - b.tris, calls: a.calls - b.calls }; });
  check(size, 'cuesta como una persona cercana', costo.tris > 5000 && costo.tris < 25000 && costo.calls <= 4, JSON.stringify(costo));
  const alt = await page.evaluate(() => { const o = window.__diva(), q = o.m.userData, b = q.mesh.geometry.boundingBox; return { alto: +((b.max.y - b.min.y) * o.m.scale.y).toFixed(2), piso: +(o.m.position.y - window.__gye.missions.caf.y(o.x, o.z)).toFixed(3) }; });
  check(size, 'del tamaño de la gente y parada en la vereda', alt.alto > 1.55 && alt.alto < 2.75 && alt.piso > -0.01 && alt.piso < 0.4, JSON.stringify(alt));
  // como la ve quien juega
  const mano = (dx, dz, giro) => page.evaluate(([dx, dz, giro]) => { const g = window.__gye, o = window.__diva(), P = g.player; P.pos.x = o.x + dx; P.pos.z = o.z + dz; P.heading = Math.atan2(o.z - P.pos.z, o.x - P.pos.x) + giro; g.setView(true); if (o.va) { o.va.saludo = 60; o.va.tarda = 0; } }, [dx, dz, giro]);
  await mano(4.6, 1.2, 0.32);
  check(size, 'baja la cámara detrás del hombro', await waitFor(page, () => window.__gye.lowView > 0.99, 90000));
  await page.evaluate(() => window.__rapido(false));
  await page.waitForTimeout(4000);
  await shot(page, `${size}-jugando`);

  // ---------- al irse y al volver ----------
  await page.evaluate(() => window.__rapido(true));
  const deja = await page.evaluate(async () => { const g = window.__gye, C = g.missions.caf, m = window.__diva().m; C.limpia(); const fuera = !m.parent && !C.g.has('diva'); await window.__espera("M.caf.g.has('diva')", 8000); const o = window.__diva(); return { fuera, vuelve: !!(o && o.m && o.m !== m) }; });
  check(size, 'se va y vuelve sin dejar copias', deja.fuera && deja.vuelve, JSON.stringify(deja));
  const n = await page.evaluate(() => { const L = []; window.__gye.scene.traverse((q) => { if (q.userData && q.userData.baby) L.push(q.userData.mesh.geometry.id); }); return { hay: L.length, distintas: new Set(L).size }; });
  check(size, 'las Cafivas en 3D, una de cada una', n.hay >= 1 && n.hay === n.distintas, JSON.stringify(n));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));

  // ---------- en el visor del panel ----------
  const p2 = await ctx.newPage(), er2 = [];
  p2.on('pageerror', (e) => er2.push(String(e).split('\n')[0]));
  await page.close();
  await p2.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await waitFor(p2, () => !document.getElementById('admin').classList.contains('hidden'), 10000);
  const toca = async (s) => { await p2.evaluate((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: 'center' }); }, s); if (tel) await p2.tap(s); else await p2.click(s); await p2.waitForTimeout(400); };
  await toca('#admin [data-tab="ped"]'); await toca('#admin [data-id="diva"] .txt');
  check(size, 'panel: aparece Cafiva Diva', await waitFor(p2, () => { const A = window.__gye.admin; let k = 0; A.holder.traverse((o) => { if (o.isSkinnedMesh) k++; }); return A.cur && A.cur.id === 'diva' && k === 1; }, 20000));
  await p2.waitForTimeout(2500);
  await shot(p2, `${size}-panel`);
  // de pie, en las mismas vistas de la hoja (con la luz del visor), y la cara
  const hoja = await p2.evaluate(() => {
    const A = window.__gye.admin, R = A.renderer, c = R.domElement; let m = null; A.holder.traverse((o) => { if (o.isSkinnedMesh) m = o; });
    let g = m; while (!g.userData.posa) g = g.parent;
    A.anim = () => {}; A.holder.rotation.y = 0; for (let i = 0; i < 60; i++) g.userData.posa(1 / 30, { act: null, v: 0 });
    const K = g.scale.x, out = {};
    for (const [n, a, d, y, at, f, w, h] of [['frente', 0, 9, 1.0, 0.94, 13.2, 700, 1250], ['tres', -0.6, 9, 1.0, 0.94, 13.2, 700, 1250], ['lado', Math.PI / 2, 9, 1.0, 0.94, 13.2, 700, 1250], ['atras', Math.PI, 9, 1.0, 0.94, 13.2, 700, 1250], ['cara', 0, 4, 1.62, 1.6, 7.6, 1000, 1000], ['cara-tres', -0.6, 4, 1.62, 1.6, 7.6, 1000, 1000]]) {
      const cam = A.camera.clone(); cam.clearViewOffset(); cam.aspect = c.width / c.height; cam.fov = (2 * Math.atan(Math.tan((f * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
      cam.position.set(Math.cos(a) * d * K, y * K, Math.sin(a) * d * K); cam.lookAt(0, at * K, 0); cam.updateMatrixWorld(true);
      R.render(A.scene, cam);
      const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; q.width = w; q.height = h;
      q.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h); out[n] = { u: q.toDataURL('image/jpeg', 0.94) };
    }
    return out;
  }).catch((e) => { check(size, 'panel: vistas de la hoja', false, String(e).split('\n')[0]); return {}; });
  for (const n in hoja) guarda(`${size}-hoja-${n}`, hoja[n]);
  check(size, 'panel: sin errores', er2.length === 0, er2.slice(0, 2).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
