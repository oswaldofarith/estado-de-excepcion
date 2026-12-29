// Los bailes de las cuatro Cafivas, en un Chromium sin pantalla: cada paso cuadro por cuadro con el visor del panel (de frente y de lado), el
// panel escogiéndolos por su nombre, y su escena de la misión (afuera de SA), en computadora y teléfono. Los cuadros seguidos son para el video.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-baile.mjs capturas pasos <baby|diva|sweet|queen> | panel <pc|tel> | escena <pc|tel> | video pc
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', que = 'pasos', cual = 'baby'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); return ok; };
const guarda = (name, u) => u && fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
const waitFor = async (p, fn, ms = 20000, arg = null) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const tel = cual === 'tel';
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
const p = await ctx.newPage(), er = []; p.setDefaultTimeout(200000);
p.on('pageerror', (e) => er.push(String(e.stack || e).slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) er.push(m.text().slice(0, 600)); });
const toca = async (s) => { await p.evaluate((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: 'center', inline: 'center' }); }, s); if (tel) await p.tap(s); else await p.click(s); await p.waitForTimeout(300); };
const foto = (n) => p.screenshot({ path: `${out}/${cual}-${n}.png`, timeout: 90000 }).catch((e) => check('foto ' + n, false, String(e).slice(0, 200)));
const panel = async () => {
  await p.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await waitFor(p, () => !document.getElementById('admin').classList.contains('hidden'), 10000);
  await toca('#admin [data-tab="ped"]');
};

if (que === 'pasos') {
  await panel();
  await p.evaluate(() => {
    const A = window.__gye.admin; cancelAnimationFrame(A.raf); // el visor queda quieto: los cuadros se dan a mano
    window.__gira = (k, dt = 1 / 30) => { for (let i = 0; i < k; i++) A.tick(dt); };
    window.__cam = (a, W, H) => { const r = A.renderer, c = A.camera, b = A.personBox, k = (b ? b.max.y : 2.7) / 2.65; if (r.domElement.width !== W || r.domElement.height !== H) { r.setPixelRatio(1); r.setSize(W, H, false); } c.clearViewOffset(); c.fov = 27; c.aspect = W / H; c.near = 0.1; c.far = 100; c.position.set(Math.cos(a) * 7.6 * k, 1.75 * k, Math.sin(a) * 7.6 * k); c.lookAt(0, 1.36 * k, 0); c.updateProjectionMatrix(); r.render(A.scene, c); return r.domElement; };
  });
  const listo = await p.evaluate(async (id) => {
    const A = window.__gye.admin; A.show(A.catalog().find((i) => i.id === id)); cancelAnimationFrame(A.raf);
    for (let k = 0; k < 160; k++) { window.__gira(1); let hay = false; A.holder.traverse((o) => { if (o.isSkinnedMesh) hay = true; }); if (hay && k > 2) return true; await new Promise((r) => setTimeout(r, 250)); }
    return false;
  }, cual);
  check(`${cual}: llega`, listo);
  const B = await p.evaluate(() => [...document.querySelectorAll('#admin [aria-label="Bailes"] [data-pose]')].map((b) => [b.dataset.pose, b.textContent]));
  check(`${cual}: ocho bailes`, B.length === 8, B.map((b) => b[1]).join(', '));
  for (const [id] of B) {
    const n = id.slice(6);
    // ocho momentos del paso, medio pulso o un pulso entre uno y otro: arriba de frente, al medio a tres cuartos, abajo de lado
    const u = await p.evaluate(([id, largo]) => {
      const A = window.__gye.admin, w = 270, h = 432, q = document.createElement('canvas'), x = q.getContext('2d'), P = 60 / 94; q.width = w * 8; q.height = h * 3;
      A.view.pose = null; window.__gira(60); A.view.pose = id; window.__gira(75);
      for (let i = 0; i < 8; i++) { window.__gira(6, ((largo ? 1 : 0.5) * P) / 6); [0.05, 0.8, Math.PI / 2].forEach((a, f) => x.drawImage(window.__cam(a, 540, 864), i * w, f * h, w, h)); }
      return q.toDataURL('image/jpeg', 0.9);
    }, [id, /cumbia|merengue|vuelta/.test(id)]).catch((e) => { check(id, false, String(e).slice(0, 300)); return null; });
    guarda(`tira-${cual}-${n}`, u);
    // y seguido, a 20 cuadros por segundo, para el video
    for (let k = 0; k < 5; k++) { const L = await p.evaluate(() => { const L = []; for (let i = 0; i < 20; i++) { window.__gira(1, 1 / 20); L.push(window.__cam(0.35, 360, 576).toDataURL('image/jpeg', 0.88)); } return L; }); L.forEach((u, i) => guarda(`v-${cual}-${n}-${String(k * 20 + i).padStart(3, '0')}`, u)); }
  }
}

if (que === 'panel') {
  await panel();
  for (const id of ['baby', 'diva', 'sweet', 'queen']) {
    await toca(`#admin [data-id="${id}"] .txt`);
    check(`${id}: carga`, await waitFor(p, (id) => { const A = window.__gye.admin; let k = 0; A.holder.traverse((o) => { if (o.isSkinnedMesh) k++; }); return A.cur && A.cur.id === id && k === 1; }, 40000, id));
    const L = await p.evaluate(() => [...document.querySelectorAll('#admin [aria-label="Bailes"] [data-pose]')].map((b) => [b.dataset.pose, b.textContent]));
    check(`${id}: ocho bailes en el panel`, L.length === 8);
    if (id === 'baby') await foto('panel-antes');
    for (const [k, nombre] of id === 'baby' ? L : L.slice(0, 2)) {
      await toca(`#admin [data-pose="${k}"]`);
      const r = await p.evaluate((k) => { const A = window.__gye.admin, b = document.querySelector(`#admin [data-pose="${k}"]`); for (let i = 0; i < 60; i++) A.tick(1 / 30); const r = b.getBoundingClientRect(), f = b.closest('.adm-poses').getBoundingClientRect(); return { pose: A.view.pose, on: b.classList.contains('on'), l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height), fila: [Math.round(f.top), Math.round(f.bottom)], W: innerWidth, H: innerHeight }; }, k);
      check(`${id}: «${nombre}» se escoge y se ve su botón`, r.pose === k && r.on && r.l >= -1 && r.r <= r.W + 1 && r.t >= 0 && r.b <= r.H, JSON.stringify(r));
      await p.waitForTimeout(400); if (id !== 'baby' || /cumbia|arriba|vuelta|abierta/.test(k)) await foto(`panel-${id}-${k.slice(6)}`);
    }
    // tocarlo otra vez lo quita, y las poses de siempre siguen ahí
    const ult = (id === 'baby' ? L[7] : L[1])[0]; await toca(`#admin [data-pose="${ult}"]`);
    check(`${id}: tocarlo otra vez lo quita`, await p.evaluate(() => window.__gye.admin.view.pose === null));
    await toca('#admin [data-pose="peina"]'); check(`${id}: las poses siguen`, await p.evaluate(() => window.__gye.admin.view.pose === 'peina')); await toca('#admin [data-pose="peina"]');
  }
}

if (que === 'escena' || que === 'video') {
  await p.goto(base + '?hora=16&mision=cafivas', { waitUntil: 'load' });
  await p.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await p.tap('#play'); else await p.click('#play');
  await p.waitForTimeout(2500);
  await p.evaluate(() => {
    const g = window.__gye, real = g.look.render.bind(g.look), C = g.missions.caf, posa = C.posa.bind(C);
    window.__rapido = (on) => { g.look.render = on ? () => {} : real; };
    window.__quietas = (on) => { C.posa = on ? () => {} : posa; };
    window.__anda = (n, dt = 1 / 30) => { for (let k = 0; k < n; k++) posa(dt); };
    window.__que = () => Object.fromEntries([...C.g.values()].filter((o) => o.m).map((o) => { const G = o.m.userData.S.ge, id = (G.po && G.po.id) || '', w = G.w || 0; return [o.id, { baila: /^baile-/.test(id) && w > 0.5 ? id.slice(6) : null, act: o.act, w: +w.toFixed(2), x: o.x, z: o.z }]; }));
    window.__foto = (x, z, dx, dy, dz, fov, w, h, mira = 1) => {
      const cam = g.camera.clone(), R = g.renderer, c = R.domElement, y = g.suelo.groundY ? g.suelo.groundY(x, z) : 0; cam.clearViewOffset();
      cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / (c.width / c.height))) * 180) / Math.PI; cam.near = 0.3; cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
      cam.position.set(x + dx, y + dy, z + dz); cam.up.set(0, 1, 0); cam.lookAt(x, y + mira, z); cam.updateMatrixWorld(true); R.render(g.scene, cam);
      const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; q.width = w; q.height = h; q.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h); return q.toDataURL('image/jpeg', 0.92);
    };
  });
  check('llega el mensaje', await waitFor(p, () => window.__gye.phone.threads.some((t) => t.who === 'baby' && t.offer), 60000));
  if (tel) await p.tap('#btn-phone'); else await p.keyboard.press('KeyP');
  await waitFor(p, () => window.__gye.phone.isOpen, 5000); await p.waitForTimeout(1200);
  if (tel) await p.tap('#phone [data-chat="baby"]'); else await p.keyboard.press('Enter');
  await waitFor(p, () => document.querySelectorAll('#phone .ph-reply').length > 0, 8000); await p.waitForTimeout(800);
  if (tel) await p.tap('#phone [data-reply="0"]'); else await p.keyboard.press('Enter');
  check('empieza la misión', await waitFor(p, () => { const a = window.__gye.missions.active; return a && a.m.id === 'cafivas'; }, 120000));
  await p.evaluate(() => { const g = window.__gye, s = g.missions.places.sa, P = g.player; P.pos.x = s.x + 6; P.pos.z = s.z - 40; P.heading = Math.PI / 2; });
  check('las cuatro en 3D', await waitFor(p, () => Object.keys(window.__que()).length === 4, 90000), JSON.stringify(await p.evaluate(() => window.__que())));
  await waitFor(p, () => window.__gye.world.pending === 0, 60000);
  await p.evaluate(() => { window.__rapido(true); window.__gye.missions.marks.hide(); window.__quietas(true); });
  // un rato entero de su música, cuadro a cuadro: quién baila qué
  const r = await p.evaluate(() => {
    const V = { iguales: 0, bailan: {}, max: 0, min: 9 }; let n = 0;
    for (let k = 0; k < 30 * 60 * 1.4; k++) { window.__anda(1); if (k < 60) continue; const q = window.__que(), b = Object.entries(q).filter(([, o]) => o.baila); n++; V.max = Math.max(V.max, b.length); V.min = Math.min(V.min, b.length); if (new Set(b.map(([, o]) => o.baila)).size < b.length) V.iguales++; for (const [id, o] of b) (V.bailan[id] ||= {})[o.baila] = 1; }
    for (const k in V.bailan) V.bailan[k] = Object.keys(V.bailan[k]).length; return V;
  });
  check('bailan las cuatro, varios pasos cada una y nunca dos el mismo', r.iguales === 0 && Object.keys(r.bailan).length === 4 && Object.values(r.bailan).every((n) => n >= 4) && r.max >= 2 && r.max < 5, JSON.stringify(r));
  const centro = await p.evaluate(() => { const L = Object.values(window.__que()); return [L.reduce((a, o) => a + o.x, 0) / 4, L.reduce((a, o) => a + o.z, 0) / 4]; });
  const [cx, cz] = centro;
  if (que === 'video') {
    // para el video: veinte segundos a 15 cuadros por segundo, la cámara dando despacio la vuelta por el lado de la calle
    for (let k = 0; k < 20; k++) { const L = await p.evaluate(([cx, cz, k]) => { const L = []; for (let i = 0; i < 15; i++) { window.__anda(2, 1 / 30); const a = -0.45 + (0.9 * (k * 15 + i)) / 300; L.push(window.__foto(cx, cz, Math.cos(a) * 8.4, 2.6, Math.sin(a) * 8.4, 36, 960, 600, 1.15)); } return L; }, [cx, cz, k]); L.forEach((u, i) => guarda(`e-${String(k * 15 + i).padStart(3, '0')}`, u)); }
  }
  if (que === 'escena') {
  // de cerca y desde arriba, en varios momentos; de noche como es la escena y con sol para mirar bien
  for (const [n, h] of [['noche', null], ['dia', 16.2]]) {
    if (h) await p.evaluate((h) => { const d = window.__gye.daynight; window.__h = d.hour; d.hour = h; d.apply(); }, h);
    for (let k = 0; k < 6; k++) { const L = await p.evaluate(([cx, cz]) => { window.__anda(230); return [window.__que(), window.__foto(cx, cz, 7.6, 2.3, 1.5, 36, 1200, 800, 1.1), window.__foto(cx, cz, 9, 13, 5, 30, 1000, 800, 0.6)]; }, [cx, cz]); console.log(n, k, Object.entries(L[0]).map(([a, o]) => `${a}:${o.baila || o.act}`).join(' ')); guarda(`${cual}-${n}-${k}-cerca`, L[1]); if (k < 3) guarda(`${cual}-${n}-${k}-arriba`, L[2]); }
  }
  await p.evaluate(() => { const d = window.__gye.daynight; d.hour = window.__h; d.apply(); window.__quietas(false); });
  // como se ve jugando, llegando a pie: de lejos bailan; al llegar te saludan, sin seguir bailando mientras saludan
  await p.evaluate(([cx, cz]) => { const g = window.__gye, P = g.player; P.pos.x = cx + 7.5; P.pos.z = cz - 12; P.heading = Math.atan2(cz - P.pos.z, cx - P.pos.x); g.setView(true); window.__rapido(false); }, centro);
  await waitFor(p, () => window.__gye.lowView > 0.98, 60000); await p.waitForTimeout(3000);
  for (let k = 0; k < 4; k++) { await p.evaluate(() => window.__rapido(true)); await p.waitForTimeout(6000); await p.evaluate(() => window.__rapido(false)); await p.waitForTimeout(1500); await foto(`jugando-baja-${k}`); }
  await p.evaluate(() => window.__gye.setView(false)); await waitFor(p, () => window.__gye.lowView < 0.02, 60000); await p.waitForTimeout(1500); await foto('jugando-arriba');
  await p.evaluate(([cx, cz]) => { const P = window.__gye.player; window.__rapido(true); P.pos.x = cx + 7; P.pos.z = cz - 40; }, centro); await p.waitForTimeout(3000); // se aleja y vuelve: saludan de nuevo
  await p.evaluate(([cx, cz]) => { const P = window.__gye.player; P.pos.x = cx + 7.5; P.pos.z = cz - 2; }, centro);
  const s = await p.evaluate(() => new Promise((res) => { const t0 = performance.now(), V = { saludan: {}, mal: 0 }; const f = () => { for (const [id, o] of Object.entries(window.__que())) { const u = window.__gye.missions.caf.g.get(id), sal = u.va && u.va.saludo; V.saludan[id] ??= sal; if (sal < V.saludan[id] - 0.0005 && V.saludan[id] > 0) { V['s_' + id] = (V['s_' + id] || 0) + V.saludan[id] - sal; if (o.w > 0.05) V.mal++; } V.saludan[id] = sal; } if (performance.now() - t0 > 14000) res(V); else requestAnimationFrame(f); }; f(); }));
  check('al llegar te saludan las cuatro, y sin estar bailando', ['baby', 'diva', 'sweet', 'queen'].every((i) => s['s_' + i] > 2) && s.mal === 0, JSON.stringify(s));
  await p.evaluate(() => window.__rapido(false)); await p.waitForTimeout(2500); await foto('jugando-llegaste');
  }
}
check('sin errores en la consola', !er.length, er.slice(0, 3).join(' | '));
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
