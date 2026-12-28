// Cafiva Sweet en 3D dentro del juego, en un Chromium sin pantalla (computadora y teléfono): afuera de SA conversa con
// sus amigas, al llegar voltea y saluda, y sale en el visor del panel. Mide lo que cuesta. Sale de shots-cafivababy.mjs.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-cafivasweet.mjs capturas [pc|tel]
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
  window.__quien = 'sweet';
  window.__ella = () => g.missions.caf.g.get(window.__quien);
  // hacia dónde apunta la cara, frente a dónde estás tú (grados)
  window.__cara = (id) => { const o = g.missions.caf.g.get(id), P = g.player.pos, e = o.m.userData.mesh.skeleton.bones.find((b) => b.name === 'head').matrixWorld.elements, a = Math.atan2(e[2], e[0]) - Math.atan2(P.z - o.z, P.x - o.x); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI; };
  // cámara a un lado de ella, medida desde hacia dónde mira (ang 0 = de frente) y a su tamaño; mide lo que se dibujó
  window.__retrato = (ang, dist, alto, mira, fov, w, h, px = 0) => {
    const o = window.__ella(), P = o.m.position, K = o.m.scale.x, cam = g.camera.clone(), R = g.renderer, c = R.domElement, a = o.heading + ang;
    cam.clearViewOffset(); cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / (c.width / c.height))) * 180) / Math.PI; cam.near = 0.1; cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    cam.position.set(P.x + Math.cos(a) * dist * K, P.y + alto * K, P.z + Math.sin(a) * dist * K); cam.up.set(0, 1, 0); cam.lookAt(P.x + px, P.y + mira * K, P.z); cam.updateMatrixWorld(true);
    R.render(g.scene, cam);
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
  check(size, 'aparece con su modelo 3D', await waitFor(page, () => { const o = window.__ella(); return !!(o && o.m && !o.h); }, 60000), JSON.stringify(await page.evaluate(() => { const o = window.__ella(); return o && { h: !!o.h, m: !!o.m }; })));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.evaluate(() => window.__rapido(true));
  await page.evaluate(() => window.__gye.missions.marks.hide()); // sin el aro verde del punto, que tiñe las fotos
  // en las fotos sale sola: las demás se esconden un momento
  await page.evaluate(() => { const g = window.__gye, C = g.missions.caf; window.__sola = (on) => { g.traffic.crowd.body.visible = !on; for (const o of C.g.values()) if (o.m && o.id !== 'sweet') o.m.visible = !on; }; });
  check(size, 'conversa con sus amigas mientras espera', await page.evaluate(() => window.__espera("M.caf.g.get('sweet').m.userData.S.gl>0.9", 8000)));
  await page.evaluate(() => window.__sola(true));
  // caminando, cuadro a cuadro: 24 cuadros de un paso y medio, con la cámara a un costado (el juego en pausa para que salgan parejos)
  const anda = await page.evaluate(async () => {
    const g = window.__gye, C = g.missions.caf, o = window.__ella(), fs = [], ps = C.posa, z0 = o.z, h0 = o.heading;
    C.posa = () => {};
    o.heading = Math.PI / 2; o.m.rotation.y = -o.heading; let z = z0 - 1.1;
    for (let i = 0; i < 45; i++) { z += 0.95 / 20; o.m.position.z = z; o.m.userData.posa(1 / 20, { act: null }); if (i >= 21) fs.push(window.__retrato(-1.05, 4.6, 1.3, 0.92, 28, 540, 720).u); }
    o.z = z0; o.heading = h0; C.posa = ps;
    return fs;
  });
  anda.forEach((u, i) => guarda(`${size}-anda-${String(i).padStart(2, '0')}`, { u }));

  // ---------- al llegar ----------
  await page.evaluate(() => window.__sola(false));
  await page.evaluate(() => { const g = window.__gye, o = window.__ella(), P = g.player; P.pos.x = o.x + 11; P.pos.z = o.z - 4; (o.va || (o.va = {})).saludo = 9; o.va.tarda = 0; });
  await page.evaluate(() => window.__espera("M.caf.g.get('sweet').m.userData.S.gr>0.95&&M.caf.g.get('sweet').m.userData.S.mv<0.1", 8000));
  await retrato('saluda', 0.25, 4.6, 1.35, 0.95, 26, 720, 960);
  await page.evaluate(() => window.__espera("(()=>{const o=M.caf.g.get('sweet'),P=g.player.pos,d=Math.atan2(P.z-o.z,P.x-o.x)-o.heading;return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))<0.1})()", 4000)); // termina de voltear
  const mira = await page.evaluate(() => { const g = window.__gye, o = window.__ella(), P = g.player.pos, d = Math.atan2(P.z - o.z, P.x - o.x) - o.heading; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); });
  check(size, 'voltea a verte', mira < 0.25, mira.toFixed(2) + ' rad');
  // la cara de las dos, medida durante 8 segundos (la captura «idle» la dejaba viendo hasta 30° a un lado)
  await page.evaluate(() => window.__espera("M.caf.g.get('baby').m&&M.caf.g.get('baby').m.userData.S.km>0.98&&M.caf.g.get('sweet').m.userData.S.km>0.98", 9000));
  const cara = await page.evaluate(async () => { const r = { baby: 0, sweet: 0 }, t0 = performance.now(); while (performance.now() - t0 < 8000) { for (const id in r) r[id] = Math.max(r[id], window.__cara(id)); await new Promise((f) => requestAnimationFrame(f)); } return { baby: +r.baby.toFixed(1), sweet: +r.sweet.toFixed(1) }; });
  check(size, 'Sweet y Baby te miran a la cara', cara.baby < 14 && cara.sweet < 14, JSON.stringify(cara) + ' grados lo más');
  await page.evaluate(() => { window.__quien = 'baby'; const C = window.__gye.missions.caf; for (const o of C.g.values()) if (o.m) o.m.visible = o.id === 'baby'; });
  await retrato('baby-te-mira', 0, 4.6, 1.35, 0.95, 26, 720, 960);
  await retrato('baby-cara', 0, 1.7, 1.62, 1.6, 20, 900, 900);
  await page.evaluate(() => { window.__quien = 'sweet'; const C = window.__gye.missions.caf; for (const o of C.g.values()) if (o.m) o.m.visible = true; });
  // quieta y con los brazos sueltos, como en la hoja
  await page.evaluate(() => { const C = window.__gye.missions.caf; window.__posa = C.posa3d; C.posa3d = (o, dt) => { if (o.id !== 'sweet') return window.__posa.call(C, o, dt); o.m.rotation.y = -o.heading; o.m.userData.posa(dt, { act: null }); }; window.__sola(true); });
  await page.waitForTimeout(3500);
  await retrato('frente', 0, 4.6, 1.2, 0.9, 25, 720, 960);
  await retrato('perfil', Math.PI / 2, 4.6, 1.2, 0.9, 25, 720, 960);
  await retrato('espalda', Math.PI, 4.6, 1.2, 0.9, 25, 720, 960);
  await retrato('cara', 0.2, 1.7, 1.55, 1.5, 24, 900, 900);
  await retrato('lentejuelas', 0.3, 2.2, 1.2, 0.95, 26, 900, 900);
  await retrato('sandalias', 0.6, 1.5, 0.55, 0.1, 26, 900, 700);
  await page.evaluate(() => { window.__sola(false); window.__gye.missions.caf.posa3d = window.__posa; });
  await page.waitForTimeout(2500);
  await retrato('con-sus-amigas', 0.15, 6.5, 1.7, 0.95, 40, 1200, 800, -0.6);
  // lo mismo con el sol de la mañana dándole de frente, en la vereda y con la postura de la hoja
  await page.evaluate(() => {
    const g = window.__gye, d = g.daynight, C = g.missions.caf, o = window.__ella(); window.__h = d.hour; d.hour = 9; d.apply(); window.__sola(true);
    C.posa3d = (o, dt) => { if (o.id !== 'sweet') return window.__posa.call(C, o, dt); const x = o.x + 2.1; o.heading = 0; o.m.rotation.y = 0; o.m.position.set(x, Math.max(C.y(x, o.z), g.suelo.groundY(x, o.z)), o.z); o.m.userData.posa(dt, { act: null, mira: { x: x + 20, z: o.z } }); };
  });
  await page.waitForTimeout(2500);
  await retrato('dia-frente', 0, 4.6, 1.1, 0.92, 25, 720, 960);
  await retrato('dia-34', 0.7, 4.6, 1.1, 0.92, 25, 720, 960);
  await retrato('dia-perfil', Math.PI / 2, 4.6, 1.1, 0.92, 25, 720, 960);
  await retrato('dia-espalda', Math.PI, 4.6, 1.1, 0.92, 25, 720, 960);
  await retrato('dia-cara', 0, 1.7, 1.62, 1.6, 20, 900, 900);
  await retrato('dia-cara-34', 0.6, 1.7, 1.62, 1.6, 20, 900, 900);
  await page.evaluate(() => { const d = window.__gye.daynight; d.hour = window.__h; d.apply(); window.__gye.missions.caf.posa3d = window.__posa; });
  await page.waitForTimeout(1500);
  // cuánto cuesta dibujarla: el mismo cuadro con y sin ella
  const costo = await page.evaluate(() => { const a = window.__retrato(0, 4.6, 1.2, 0.9, 25, 72, 96), o = window.__ella(); o.m.visible = false; const b = window.__retrato(0, 4.6, 1.2, 0.9, 25, 72, 96); o.m.visible = true; return { tris: a.tris - b.tris, calls: a.calls - b.calls }; });
  check(size, 'cuesta como una persona cercana', costo.tris > 5000 && costo.tris < 25000 && costo.calls <= 4, JSON.stringify(costo));
  const alt = await page.evaluate(() => { const o = window.__ella(), q = o.m.userData, b = q.mesh.geometry.boundingBox; return { alto: +((b.max.y - b.min.y) * o.m.scale.y).toFixed(2), piso: +(o.m.position.y - window.__gye.missions.caf.y(o.x, o.z)).toFixed(3) }; });
  check(size, 'del tamaño de la gente y parada en la vereda', alt.alto > 1.55 && alt.alto < 2.75 && alt.piso > -0.01 && alt.piso < 0.4, JSON.stringify(alt));
  // como la ve quien juega
  await page.evaluate(() => { const g = window.__gye, o = window.__ella(), P = g.player; P.pos.x = o.x + 6.6; P.pos.z = o.z - 1.5; P.heading = Math.atan2(o.z - P.pos.z, o.x - P.pos.x); g.setView(true); (o.va || (o.va = {})).saludo = 25; o.va.tarda = 0; window.__sola(false); window.__rapido(false); });
  await page.waitForTimeout(15000);
  await shot(page, `${size}-jugando`);

  // ---------- al irse y al volver ----------
  await page.evaluate(() => window.__rapido(true));
  const deja = await page.evaluate(async () => { const g = window.__gye, C = g.missions.caf, m = window.__ella().m; C.limpia(); const fuera = !m.parent && !C.g.has('sweet'); await window.__espera("M.caf.g.has('sweet')", 8000); const o = window.__ella(); return { fuera, vuelve: !!(o && o.m && o.m !== m) }; });
  check(size, 'se va y vuelve sin dejar copias', deja.fuera && deja.vuelve, JSON.stringify(deja));
  const n = await page.evaluate(() => { let k = 0; window.__gye.scene.traverse((q) => { if (q.isSkinnedMesh && q.geometry === window.__ella().m.userData.mesh.geometry) k++; }); return k; });
  check(size, 'una sola en la escena', n === 1, String(n));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));

  // ---------- en el visor del panel ----------
  const p2 = await ctx.newPage(), er2 = [];
  p2.on('pageerror', (e) => er2.push(String(e).split('\n')[0]));
  await page.close();
  await p2.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await waitFor(p2, () => !document.getElementById('admin').classList.contains('hidden'), 10000);
  const toca = async (s) => { await p2.evaluate((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: 'center' }); }, s); if (tel) await p2.tap(s); else await p2.click(s); await p2.waitForTimeout(400); };
  await toca('#admin [data-tab="ped"]'); await toca('#admin [data-id="sweet"] .txt');
  check(size, 'panel: aparece Cafiva Sweet', await waitFor(p2, () => { const A = window.__gye.admin; let k = 0; A.holder.traverse((o) => { if (o.isSkinnedMesh) k++; }); return A.cur && A.cur.id === 'sweet' && k === 1; }, 20000));
  await p2.waitForTimeout(2500);
  await shot(p2, `${size}-panel`);
  check(size, 'panel: sin errores', er2.length === 0, er2.slice(0, 2).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
