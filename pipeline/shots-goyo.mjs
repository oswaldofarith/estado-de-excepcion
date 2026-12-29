// Goyo en 3D dentro del juego, en un Chromium sin pantalla (computadora y teléfono): te escribe al teléfono con su foto, te espera en
// Kennedy Norte, saluda, mira la hora, voltea a verte, se abre su escena y sale en el visor del panel.
// Mide lo que cuesta. La misión completa la prueba shots-missions.mjs.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-goyo.mjs capturas [pc|tel]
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
  window.__go = () => g.missions.people.get('kleber');
  // cámara a un lado de él, medida desde hacia dónde mira (ang 0 = de frente) y a su tamaño
  window.__retrato = (ang, dist, alto, mira, fov, w, h) => {
    const m = window.__go().g, P = m.position, K = m.scale.x, cam = g.camera.clone(), R = g.renderer, c = R.domElement, a = -m.rotation.y + ang;
    cam.clearViewOffset(); cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / (c.width / c.height))) * 180) / Math.PI; cam.near = Math.max(0.1, dist * K - 1.1); cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    cam.position.set(P.x + Math.cos(a) * dist * K, P.y + alto * K, P.z + Math.sin(a) * dist * K); cam.up.set(0, 1, 0); cam.lookAt(P.x, P.y + mira * K, P.z); cam.updateMatrixWorld(true);
    R.render(g.scene, cam);
    const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; q.width = w; q.height = h;
    q.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h);
    return { u: q.toDataURL('image/jpeg', 0.92), calls: R.info.render.calls, tris: R.info.render.triangles };
  };
  // (near: lo que quede entre la cámara y ella, como la reja del jardín, no sale)
  // la deja en un gesto (en el segundo t de su reloj propio), sin esperar los pocos cuadros por segundo de esta prueba
  window.__gesto = (act, t, mira) => { const m = window.__go().g, u = m.userData; u.S.t = t; for (let i = 0; i < 60; i++) { u.S.t = t; u.posa(1 / 30, { act, v: 0, mira }); } };
};
const guarda = (name, r) => fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(r.u.split(',')[1], 'base64'));

for (const size of ['pc', 'tel']) {
  if (solo && solo !== size) continue;
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [], pide = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => { if (/personajes3d\/goyo\./.test(r.url())) pide.push(r.url().split('/').pop()); });
  await page.goto(base + '?hora=16', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(2500);
  await page.evaluate(inPage);
  const retrato = async (name, ...a) => { try { const r = await page.evaluate((a) => window.__retrato(...a), a); guarda(`${size}-${name}`, r); return r; } catch (e) { check(size, `retrato ${name}`, false, String(e).split('\n')[0]); return null; } };

  // ---------- te escribe: su foto en la lista y en el chat ----------
  await page.evaluate(() => { const s = window.__gye.missions.sideOffered; s.add('jj'); s.add('cafivas'); window.__gye.missions.accepted.add('viveres'); window.__gye.missions.done.add('viveres'); });
  check(size, 'llega su mensaje', await waitFor(page, () => window.__gye.phone.threads.some((t) => t.who === 'kleber' && t.offer), 40000));
  const fotoTel = async (nombre, sel) => check(size, nombre, await waitFor(page, (s) => { const e = document.querySelector(s), i = e && (e.querySelector('img') || e), u = i && (i.currentSrc || i.src || getComputedStyle(i).backgroundImage); return !!u && u.includes('foto-goyo') && (i.naturalWidth === undefined || i.naturalWidth > 0); }, 8000, sel));
  await page.evaluate(() => { const p = window.__gye.phone; p.view = 'list'; p.chat = null; p.open(); if (p.view !== 'list') { p.view = 'list'; p.chat = null; } p.paint(); });
  await fotoTel('su foto en la lista del teléfono', '#phone [data-chat="kleber"] .ph-av');
  await page.waitForTimeout(800); await shot(page, `${size}-tel-lista`);
  if (tel) await page.tap('#phone [data-chat="kleber"]'); else await page.click('#phone [data-chat="kleber"]');
  await waitFor(page, () => window.__gye.phone.view === 'chat' && document.querySelectorAll('#phone .ph-reply').length > 0, 8000);
  await fotoTel('su foto en el chat', '#phone .ph-chat-head .ph-av');
  check(size, 'el chat dice Goyo', await page.evaluate(() => { const t = document.getElementById('phone').textContent; return /Goyo/.test(t) && !/Kléber/.test(t); }));
  if (tel) await page.tap('#phone [data-reply="0"]'); else await page.keyboard.press('Enter');
  check(size, 'manda su ubicación', await waitFor(page, () => /Goyo/.test((document.querySelector('#phone .ph-loc') || {}).textContent || ''), 10000));
  await page.waitForTimeout(500); await shot(page, `${size}-tel-chat`);
  await page.evaluate(() => window.__gye.phone.close());

  // ---------- espera junto a su edificio ----------
  await waitFor(page, () => window.__gye.missions.places.kleber, 20000);
  await page.evaluate(() => { const l = window.__gye.lluvia; l.events.length = 0; l.cloudFix = 0; l.dayPlanned = 1e9; }); // despejado, para que las fotos se comparen
  const lejos = (d, l = 0) => page.evaluate(([d, l]) => { const g = window.__gye, p = g.missions.places.kleber, P = g.player, h = p.h + Math.PI; P.pos.x = p.x + Math.cos(h) * d - Math.sin(h) * l; P.pos.z = p.z + Math.sin(h) * d + Math.cos(h) * l; P.heading = Math.atan2(p.z - P.pos.z, p.x - P.pos.x); }, [d, l]);
  await lejos(50);
  check(size, 'aparece con su modelo 3D', await waitFor(page, () => { const p = window.__go(); return !!(p && p.m && p.g && p.g.userData.personaje === 'goyo'); }, 60000));
  check(size, 'el modelo se baja una sola vez', pide.length === 2, pide.join(', '));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.evaluate(() => window.__rapido(true));
  await page.evaluate(() => { window.__gye.missions.marks.hide(); });
  await lejos(16, 3);
  await page.waitForTimeout(2500);
  const mira = await page.evaluate(() => { const g = window.__gye, m = window.__go().g, P = g.player.pos, d = Math.atan2(P.z - m.position.z, P.x - m.position.x) + m.rotation.y; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); });
  check(size, 'voltea a verte', mira < 0.3, mira.toFixed(2) + ' rad');
  check(size, 'te saluda con la mano', await waitFor(page, () => { const e = window.__go().g.userData.S.ge; return !!e.po && e.po.id === 'saluda' && e.po.w > 0.9; }, 20000));
  // fotos: con el juego detenido para que cada gesto salga completo
  await page.evaluate(() => { const M = window.__gye.missions; window.__an = M.animate3d; M.animate3d = () => {}; });
  const g = (act, t, m = null) => page.evaluate(([a, t, m]) => window.__gesto(a, t, m), [act, t, m]);
  await g(null, 0);
  await retrato('frente', 0, 4.6, 1.2, 0.93, 25, 720, 960);
  await retrato('tres-cuartos', -0.7, 4.6, 1.2, 0.93, 25, 720, 960);
  await retrato('perfil', Math.PI / 2, 4.6, 1.2, 0.93, 25, 720, 960);
  await retrato('espalda', Math.PI, 4.6, 1.2, 0.93, 25, 720, 960);
  await retrato('cara', 0, 1.8, 1.68, 1.64, 20, 900, 900);
  await retrato('cara-lado', -0.7, 1.8, 1.68, 1.64, 20, 900, 900);
  await g('brazo', 1); await retrato('brazo', 0.35, 4.8, 1.3, 1.02, 27, 720, 960);
  await g('reloj', 1); await retrato('reloj', -0.55, 3.4, 1.45, 1.2, 25, 720, 960); await g('espera', 12); await retrato('cintura', 0.3, 4.6, 1.3, 0.93, 25, 720, 960); await retrato('cintura-lado', 1.3, 4.6, 1.3, 0.93, 25, 720, 960);
  await g('habla', 1); await retrato('habla', 0.3, 4.6, 1.3, 0.93, 25, 720, 960);
  // caminando: 8 cuadros de un paso y medio
  const anda = await page.evaluate(() => { const u = window.__go().g.userData, fs = []; for (let i = 0; i < 60; i++) u.posa(1 / 30, { v: 2.2 }); for (let i = 0; i < 32; i++) { u.posa(1 / 30, { v: 2.2 }); if (i % 4 === 0) fs.push(window.__retrato(-1.2, 4.8, 1.2, 0.93, 26, 420, 560).u); } return fs; });
  anda.forEach((u, i) => guarda(`${size}-anda-${i}`, { u }));
  // de noche
  await g(null, 0);
  await page.evaluate(() => { const d = window.__gye.daynight; window.__h = d.hour; d.hour = 21; d.apply(); });
  await page.waitForTimeout(1200);
  await retrato('noche-cara', -0.3, 2.4, 1.6, 1.5, 24, 900, 900);
  await page.evaluate(() => { const d = window.__gye.daynight; d.hour = window.__h; d.apply(); });
  // cuánto cuesta dibujarlo: el mismo cuadro con y sin él
  const costo = await page.evaluate(() => { const a = window.__retrato(0, 4.6, 1.2, 0.9, 25, 72, 96), m = window.__go().g; m.visible = false; const b = window.__retrato(0, 4.6, 1.2, 0.9, 25, 72, 96); m.visible = true; return { tris: a.tris - b.tris, calls: a.calls - b.calls }; });
  check(size, 'cuesta como una persona cercana', costo.tris > 5000 && costo.tris < 26000 && costo.calls <= 4, JSON.stringify(costo));
  const alt = await page.evaluate(() => { const m = window.__go().g, b = m.userData.mesh.geometry.boundingBox; return { alto: +((b.max.y - b.min.y) * m.scale.y).toFixed(2), piso: +(m.position.y - window.__gye.suelo.heightAt(m.position.x, m.position.z)).toFixed(3) }; });
  check(size, 'del tamaño de la gente y parado en la vereda', alt.alto > 1.5 && alt.alto < 2.85 && alt.piso > -0.01 && alt.piso < 0.4, JSON.stringify(alt));
  // como lo ve quien juega: a pie en la vista baja, y desde arriba
  await page.evaluate(() => { const M = window.__gye.missions; M.animate3d = window.__an; window.__rapido(false); });
  await lejos(7.5, 1);
  await page.evaluate(() => window.__gye.setView(true));
  await waitFor(page, () => window.__gye.lowView > 0.99, 90000); // la cámara baja de a poco, y aquí van pocos cuadros por segundo
  await page.evaluate(() => { const g = window.__gye, m = window.__go().g.position, P = g.player; P.heading = Math.atan2(m.z - P.pos.z, m.x - P.pos.x); });
  await page.waitForTimeout(3000);
  await waitFor(page, () => window.__go().g.userData.S.ge.w > 0.9, 5000);
  await shot(page, `${size}-jugando`);
  await page.evaluate(() => window.__gye.setView(false));
  await waitFor(page, () => window.__gye.lowView === 0, 90000);
  await page.waitForTimeout(1500);
  await shot(page, `${size}-jugando-arriba`);

  // ---------- al irse y al volver, sin dejar copias ----------
  const cuenta = () => page.evaluate(() => { let k = 0; window.__gye.scene.traverse((q) => { if (q.userData && q.userData.personaje === 'goyo') k++; }); return k; });
  check(size, 'uno solo en la escena', (await cuenta()) === 1);
  await page.evaluate(() => { const M = window.__gye.missions, p = M.people.get('kleber'); M.removePerson(p); M.people.delete('kleber'); });
  check(size, 'se va y vuelve sin dejar copias', (await waitFor(page, () => { const p = window.__go(); return !!(p && p.m); }, 15000)) && (await cuenta()) === 1);

  // ---------- a pie te pide que vengas en carro ----------
  await lejos(2.5);
  check(size, 'a pie te dice que vengas en carro', await waitFor(page, () => /Goyo necesita que vengas en un carro/.test(document.body.textContent), 20000));
  await lejos(14, 3);

  // ---------- llegas en tu carro: se abre la escena y se sube ----------
  await page.evaluate(() => { const g = window.__gye, w = g.ownCar, P = g.player; const s = w.t.W / 2 + 1, h = w.heading; P.pos.x = w.pos.x - Math.sin(h) * s + Math.cos(h) * 0.6; P.pos.z = w.pos.z + Math.cos(h) * s + Math.sin(h) * 0.6; }); // junto a la puerta de adelante: más atrás, E abre la de atrás
  await waitFor(page, () => window.__gye.player.near === window.__gye.ownCar, 4000);
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  check(size, 'subes al carro', await waitFor(page, () => window.__gye.player.vehicle === window.__gye.ownCar, 150000));
  await page.evaluate(() => { const g = window.__gye, p = g.missions.places.kleber, v = g.player.vehicle; const P = g.player, a = p.h + Math.PI; v.pos.x = P.pos.x = p.x + Math.cos(a) * 5; v.pos.z = P.pos.z = p.z + Math.sin(a) * 5; v.vel.x = v.vel.z = 0; v.heading = p.h + Math.PI / 2; v.sync(); });
  check(size, 'al llegar se abre su escena', await waitFor(page, () => window.__gye.missions.talk.isOpen, 20000));
  await waitFor(page, () => [...document.querySelectorAll('#talk .tk-fig:not(.hidden) img')].some((i) => (i.currentSrc || i.src).includes('/goyo') && i.naturalWidth > 0), 10000);
  check(size, 'la escena dice Goyo', await waitFor(page, () => /Goyo/.test((document.getElementById('talk') || {}).textContent || ''), 5000));
  await page.waitForTimeout(1500);
  await shot(page, `${size}-escena`);
  for (let i = 0; i < 12 && (await page.evaluate(() => window.__gye.missions.talk.isOpen)); i++) { if (tel) await page.tap('#talk'); else await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
  check(size, 'empieza la misión', await waitFor(page, () => { const a = window.__gye.missions.active; return a && a.m.id === 'motorizado'; }, 20000));
  check(size, 'se sube y ya no está en la vereda', (await waitFor(page, () => !window.__go(), 10000)) && (await cuenta()) === 0);
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));

  // ---------- en el visor del panel ----------
  const p2 = await ctx.newPage(), er2 = [];
  p2.on('pageerror', (e) => er2.push(String(e).split('\n')[0]));
  await page.close();
  await p2.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await waitFor(p2, () => !document.getElementById('admin').classList.contains('hidden'), 10000);
  const toca = async (s) => { await p2.evaluate((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: 'center' }); }, s); if (tel) await p2.tap(s); else await p2.click(s); await p2.waitForTimeout(400); };
  await toca('#admin [data-tab="ped"]'); await toca('#admin [data-id="pj:kleber"] .txt');
  check(size, 'panel: aparece entre los personajes', await waitFor(p2, () => { const A = window.__gye.admin; let k = 0; A.holder.traverse((o) => { if (o.isSkinnedMesh) k++; }); return A.cur && A.cur.id === 'pj:kleber' && k === 1; }, 20000));
  check(size, 'panel: dice Goyo', await p2.evaluate(() => /Goyo/.test(document.querySelector('#admin .adm-info').textContent) && !/Kléber/.test(document.getElementById('admin').textContent)));
  await p2.waitForTimeout(2500);
  await shot(p2, `${size}-panel`);
  check(size, 'panel: sin errores', er2.length === 0, er2.slice(0, 2).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
