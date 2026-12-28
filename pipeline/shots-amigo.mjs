// El Amigo de Pelado Sambo en 3D dentro del juego, en un Chromium sin pantalla (computadora y teléfono): conversa afuera de
// SA, mira la pelea de Pelado desde el borde, pelea contigo de frente y con los puños cerrados, cae, se queda al borde, vuelve
// al repetir la misión desde el historial, y sale en el visor del panel. La misión entera la prueba shots-cafivas.mjs.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-amigo.mjs capturas [pc|tel]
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
  const g = window.__gye, look = g.look, real = look.render.bind(look), C = g.missions.caf;
  window.__rapido = (on) => { look.render = on ? () => {} : real; };
  // el que esté: esperando afuera (g) o ya como rival (men)
  window.__pel = () => (C.men.amigo || C.g.get('amigo') || {}).h;
  const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // cuántos cuerpos de él hay, y si la figura de la multitud de debajo quedó escondida
  window.__cuerpos = () => { let k = 0; g.scene.traverse((q) => { if (q.userData && q.userData.amigo) k++; }); return k; };
  window.__datos = () => {
    const h = window.__pel(), P = g.player.pos; if (!h || !h.m3) return null;
    const c = g.traffic.crowd, o = (h.i * c.data.length) / c.cap, m = h.m3, e = m.bones[3].matrixWorld.elements;
    m.g.updateMatrixWorld(true);
    // la cara apunta a +x del hueso de la cabeza
    const cara = Math.atan2(e[2], e[0]), aTi = Math.atan2(P.z - m.g.position.z, P.x - m.g.position.x), cuerpo = h.lp[3];
    return { figura: +Math.hypot(c.data[o], c.data[o + 1], c.data[o + 2]).toFixed(4), visible: m.g.visible, puno: +m.mesh.morphTargetInfluences[0].toFixed(2), caraATi: +((ang(cara - aTi) * 180) / Math.PI).toFixed(1), cuerpoATi: +((ang(cuerpo - aTi) * 180) / Math.PI).toFixed(1), caraCuerpo: +((ang(cara - cuerpo) * 180) / Math.PI).toFixed(1), golpe: h.fx && h.fx.name, piso: +(m.g.position.y - C.y(m.g.position.x, m.g.position.z)).toFixed(3) };
  };
  // cámara a un lado de él, medida desde hacia dónde mira (ang 0 = de frente) y a su tamaño; mide lo que se dibujó
  window.__retrato = (a0, dist, alto, mira, fov, w, h, { px = 0, tapa = true, yo = false } = {}) => {
    const o = window.__pel(), P = o.m3.g.position, K = o.m3.g.scale.x, cam = g.camera.clone(), R = g.renderer, c = R.domElement, a = o.lp[3] + a0;
    cam.clearViewOffset(); cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / (c.width / c.height))) * 180) / Math.PI; cam.near = 0.1; cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    cam.position.set(P.x + Math.cos(a) * dist * K, P.y + alto * K, P.z + Math.sin(a) * dist * K); cam.up.set(0, 1, 0); cam.lookAt(P.x + px * Math.cos(o.lp[3]), P.y + mira * K, P.z + px * Math.sin(o.lp[3])); cam.updateMatrixWorld(true);
    // tapa: sin la gente (ni, si no se pide, el protagonista) por delante
    const quita = tapa ? [...g.scene.children.filter((q) => (q.isInstancedMesh && (q === g.traffic.crowd.body || q.material === g.traffic.crowd.accMat)) || (q.userData && q.userData.baby)), !yo && g.player.mesh].filter((q) => q && q.visible) : [];
    quita.forEach((q) => { q.visible = false; });
    R.render(g.scene, cam);
    quita.forEach((q) => { q.visible = true; });
    const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; q.width = w; q.height = h;
    q.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h);
    return { u: q.toDataURL('image/jpeg', 0.92), calls: R.info.render.calls, tris: R.info.render.triangles };
  };
  window.__espera = (hasta, ms) => new Promise((res) => { const cond = new Function('g', 'M', `return (${hasta});`), t0 = performance.now(); const f = () => { const ok = cond(g, g.missions); if (ok || performance.now() - t0 > ms) res(!!ok); else requestAnimationFrame(f); }; f(); });
  const tap = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
  const boton = (id, tipo) => { const b = document.getElementById(id); b.setPointerCapture = () => {}; const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); };
  window.__pega = () => { if (g.missions.touch()) { boton('btn-punch', 'pointerdown'); boton('btn-punch', 'pointerup'); } else tap('KeyU'); };
  // pega con las teclas (o los botones) hasta que cambie el paso; anota la vida del rival y sus posturas
  window.__gana = (ms) => new Promise((res) => {
    const i0 = g.missions.active.i, t0 = performance.now(), vidas = [], posturas = new Set(); let peor = 0, n = 0, esp = 0, last = t0, x0 = null;
    const f = (now) => {
      const D = g.fight.duel, a = g.missions.active, dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!a || a.i !== i0 || now - t0 > ms) { res({ ok: !!a && a.i > i0, vidas: vidas.join(), posturas: [...posturas].join(), peor: +peor.toFixed(1), n }); return; }
      if (D) {
        g.fight.pl.hp = Math.max(g.fight.pl.hp, 5); // (aquí no se prueba perder)
        if (vidas[vidas.length - 1] !== D.hp) vidas.push(D.hp);
        const d = window.__datos();
        if (d && D.p.h === window.__pel()) { posturas.add(d.golpe); if (d.golpe === 'ready' && D.p.h.fx.b === 0) { peor = Math.max(peor, Math.abs(d.caraCuerpo)); n++; } }
        if (!D.over && (esp -= dt) <= 0) { esp = 0.34; const P = g.player.pos, q = D.p.pos, dx = q.x - P.x, dz = q.z - P.z, l = Math.hypot(dx, dz); if (l > 1.9) { P.x += (dx / l) * (l - 1.7); P.z += (dz / l) * (l - 1.7); } window.__pega(); }
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  // directo a la bronca, sin manejar hasta allá
  window.__bronca = () => { const M = g.missions, a = M.active; M.caf.antes({ n: [1] }); a.i = 1; M.nextStep(); };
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

  const datos = () => page.evaluate(() => window.__datos());
  const salta = async () => { for (let k = 0; k < 12 && await page.evaluate(() => window.__gye.missions.vin.isOpen); k++) { if (tel) await page.tap('#vin .vin-salta').catch(() => {}); else await page.keyboard.press('Escape'); await page.waitForTimeout(500); } };

  // ---------- afuera de SA: conversa con sus amigos ----------
  await page.evaluate(() => { const g = window.__gye, p = g.missions.places.sa, P = g.player; P.pos.x = p.x + 6; P.pos.z = p.z - 48; P.heading = Math.PI / 2; });
  check(size, 'aparece con su modelo 3D', await waitFor(page, () => { const h = window.__pel(); return !!(h && h.m3 && h.m3.g.visible); }, 60000));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.evaluate(() => { window.__rapido(true); window.__gye.missions.marks.hide(); });
  await page.waitForTimeout(2500);
  let q = await datos();
  check(size, 'su figura de antes no se ve debajo, y está parado en el piso', !!q && q.figura < 1e-4 && q.visible && Math.abs(q.piso) < 0.02 && q.puno < 0.02, JSON.stringify(q));
  const vai = await page.evaluate(async () => { let m = 0; const t0 = performance.now(); while (performance.now() - t0 < 9000) { await new Promise((r) => requestAnimationFrame(r)); m = Math.max(m, Math.abs(window.__datos().caraCuerpo)); } return m; });
  check(size, 'conversando mira al frente, sin voltear la cabeza', vai < 20, vai + '°');
  const otros = await page.evaluate(() => { const C = window.__gye.missions.caf; return ['pelado', 'amigo2'].map((k) => { const o = C.g.get(k); return !!(o && o.h && o.h.m3); }); });
  check(size, 'Pelado con su modelo, y el otro amigo como estaba', otros[0] && !otros[1], JSON.stringify(otros));
  check(size, 'hay uno solo', await page.evaluate(() => window.__cuerpos()) === 1);
  await retrato('conversa', 0.45, 4.8, 1.35, 0.95, 27, 720, 960);
  await retrato('con-sus-amigos', 0.9, 6, 1.7, 0.95, 40, 1200, 800, { tapa: false });
  const dia = async (on) => { await page.evaluate((on) => { const d = window.__gye.daynight; if (on) { window.__h = d.hour; d.hour = 16.2; } else d.hour = window.__h; d.apply(); }, on); await page.waitForTimeout(900); };
  await dia(true);
  await retrato('dia-frente', 0, 4.8, 1.2, 0.93, 25, 720, 960); await retrato('dia-perfil', Math.PI / 2, 4.8, 1.2, 0.93, 25, 720, 960); await retrato('dia-espalda', Math.PI, 4.8, 1.2, 0.93, 25, 720, 960);
  await retrato('dia-cara', 0.15, 1.7, 1.66, 1.62, 21, 900, 900);
  await dia(false);
  await retrato('cara', 0.15, 1.7, 1.66, 1.62, 21, 900, 900);
  const costo = await page.evaluate(() => { const v = () => window.__retrato(0, 4.6, 1.2, 0.9, 25, 72, 96), g = window.__pel().m3.g, a = v(); g.visible = false; const b = v(); g.visible = true; return { tris: a.tris - b.tris, calls: a.calls - b.calls }; });
  check(size, 'cuesta como una persona cercana', costo.tris > 5000 && costo.tris < 27000 && costo.calls <= 4, JSON.stringify(costo));

  // ---------- la pelea ----------
  const pelea = async (rep) => {
    const R = rep ? 'historial: ' : '', N = rep ? 'historial-' : '';
    await page.evaluate(() => window.__bronca());
    await page.waitForTimeout(400); await salta();
    check(size, R + 'empieza el duelo con Pelado, con 6 de resistencia', await waitFor(page, () => { const D = window.__gye.fight.duel; return D && D.max === 6 && D.p.h.m3 && D.p.h.m3.g.userData.pelado; }, 20000));
    await page.waitForTimeout(800);
    q = await datos();
    check(size, R + 'mientras tanto él mira desde el borde, con su modelo', !!q && q.visible && q.figura < 1e-4 && q.puno < 0.02, JSON.stringify(q));
    if (!rep) await retrato('mira-la-pelea', 0.5, 5.5, 1.5, 0.95, 32, 1200, 800, { tapa: false });
    let r = await page.evaluate(() => window.__gana(150000));
    check(size, R + 'le ganas a Pelado con 6 golpes', r.ok && r.vidas.split(',').slice(-7).join() === '6,5,4,3,2,1,0', JSON.stringify(r));
    await salta();
    check(size, R + 'entra él, con 8 de resistencia', await waitFor(page, () => { const D = window.__gye.fight.duel, h = window.__pel(); return D && D.max === 8 && h && D.p.h === h && h.m3 && h.m3.g.userData.amigo; }, 20000));
    await page.evaluate(() => { const g = window.__gye; g.missions.marks.hide(); g.fight.pl.hp = 13; });
    await page.waitForTimeout(1500);
    q = await datos();
    check(size, R + 'en guardia, con los puños cerrados', q.puno > 0.95 && q.figura < 1e-4, JSON.stringify(q));
    // la cara y el cuerpo hacia ti mientras te le mueves alrededor (el error de cabeza volteada de Baby y Diva)
    const gira = await page.evaluate(async () => { const g = window.__gye, f = g.fight, out = []; for (const a of [0, 1.2, 2.4, 3.6, 5]) { const D = f.duel, q = D.p.pos; g.player.pos.x = q.x + Math.cos(a) * 2.6; g.player.pos.z = q.z + Math.sin(a) * 2.6; const t0 = performance.now(); let mejor = null; while (performance.now() - t0 < 5000) { await new Promise((r) => requestAnimationFrame(r)); f.pl.hp = 13; const d = window.__datos(); if (d && d.golpe === 'ready' && D.p.h.fx.b === 0 && Math.abs(d.cuerpoATi) < 12) { mejor = d; if (performance.now() - t0 > 700) break; } } out.push(mejor && [mejor.cuerpoATi, mejor.caraATi]); } return out; });
    check(size, R + 'te sigue con el cuerpo y la cara, sin voltear la cabeza a otro lado', gira.every((v) => v && Math.abs(v[1]) < 24), JSON.stringify(gira));
    if (!rep) {
      for (const [n, a, d, px] of [['guardia', 0.5, 4.8, 0], ['guardia-lado', Math.PI / 2, 5.4, 0.8]]) await retrato('pelea-' + n, a, d, 1.3, 0.93, 27, 900, 900, { px, yo: n !== 'guardia' });
      await retrato('pelea-puno', 0.35, 1.9, 1.45, 1.32, 24, 900, 900);
      // un golpe suyo y uno tuyo, cuadro a cuadro
      const tira = async (n, clip) => { const fs2 = await page.evaluate(async (clip) => { const g = window.__gye, D = g.fight.duel, h = D.p.h, L = h.fx, up = L.update, out = []; L.update = () => L.w; const real = up.bind(L); const T = [0.2, 0.35, 0.5, 0.65, 0.85]; L.play('ready', { fade: 0 }); for (let i = 0; i < 20; i++) real(1 / 30); const dur = L.play(clip, { fade: 0.05 }); let t = 0; for (const k of T) { while (t < k * dur) { real(1 / 60); t += 1 / 60; } const p = h.lp; g.traffic.crowd.pose(h, p[0], p[1], p[2], p[3], 0, 0); out.push(window.__retrato(Math.PI / 2, 5.6, 1.2, 0.9, 27, 540, 720)); } L.update = up; L.play('ready', { fade: 0.1 }); return out; }, clip); fs2.forEach((u, i) => guarda(`${size}-golpe-${n}-${i}`, u)); };
      for (const [n, c] of [['derechazo', 'punchR'], ['izquierda', 'punchL'], ['patada', 'kickLow'], ['le-dan', 'hitHigh'], ['se-levanta', 'getUp']]) await tira(n, c).catch((e) => check(size, 'golpe ' + n, false, String(e).split('\n')[0]));
      await page.evaluate(() => window.__rapido(false));
      await page.waitForTimeout(5000);
      await shot(page, `${size}-peleando`);
      await page.evaluate(() => window.__rapido(true));
    }
    r = await page.evaluate(() => window.__gana(180000));
    check(size, R + 'le ganas con 8 golpes', r.ok && r.vidas.split(',').slice(-9).join() === '8,7,6,5,4,3,2,1,0', JSON.stringify(r));
    check(size, R + 'pega, recibe y cae con su modelo, sin girar la cabeza', /hit/.test(r.posturas) && /fall/.test(r.posturas) && r.peor < 24, r.peor + '°');
    await salta();
  };
  await pelea(false);
  check(size, 'al terminar, los dos noqueados quedan al borde y tú en el carro', await waitFor(page, () => { const g = window.__gye; return g.player.vehicle && g.missions.caf.men.amigo; }, 20000));
  await page.waitForTimeout(800);
  q = await datos();
  check(size, 'al borde, tendido, sigue siendo él', !!q && q.visible && q.golpe === 'fall' && q.figura < 1e-4, JSON.stringify(q));
  await retrato('tendido', Math.PI / 2, 4.4, 1.7, 0.25, 30, 1000, 700, { px: -0.8 }); await retrato('tendido-arriba', 0.9, 3.6, 3.0, 0.2, 32, 1000, 700, { px: -0.8 });
  await retrato('al-borde', 0.9, 5.5, 2.2, 0.4, 34, 1200, 800, { tapa: false });

  // ---------- la vuelve a jugar desde el historial ----------
  await page.evaluate(() => { const M = window.__gye.missions; window.__mision = M.active.m; M.complete(); });
  check(size, 'la misión queda cumplida', await waitFor(page, () => { const M = window.__gye.missions; return !M.active && M.done.has('cafivas'); }, 10000));
  await page.evaluate(() => window.__gye.missions.caf.limpia());
  check(size, 'al irse no queda ninguna copia', await page.evaluate(() => window.__cuerpos()) === 0);
  const no = await page.evaluate(() => window.__gye.missions.repetir(window.__mision));
  check(size, 'historial: se puede repetir', no === '', String(no));
  check(size, 'historial: empieza de nuevo', await waitFor(page, () => { const a = window.__gye.missions.active; return a && a.m.id === 'cafivas'; }, 120000));
  await page.waitForTimeout(1500);
  await pelea(true);
  check(size, 'historial: hay uno solo', await page.evaluate(() => window.__cuerpos()) === 1);
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));

  // ---------- en el visor del panel ----------
  const p2 = await ctx.newPage(), er2 = [];
  p2.on('pageerror', (e) => er2.push(String(e).split('\n')[0]));
  await page.close();
  await p2.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await waitFor(p2, () => !document.getElementById('admin').classList.contains('hidden'), 10000);
  const toca = async (s) => { await p2.evaluate((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: 'center' }); }, s); if (tel) await p2.tap(s); else await p2.click(s); await p2.waitForTimeout(400); };
  await toca('#admin [data-tab="ped"]'); await toca('#admin [data-id="amigo-pelado"] .txt');
  check(size, 'panel: aparece el Amigo de Pelado Sambo', await waitFor(p2, () => { const A = window.__gye.admin; let k = 0; A.holder.traverse((o) => { if (o.isSkinnedMesh) k++; }); return A.cur && A.cur.id === 'amigo-pelado' && k === 1; }, 20000));
  await p2.waitForTimeout(2500);
  await shot(p2, `${size}-panel`);
  // de pie, en las mismas vistas de la hoja (con la luz del visor), y la cara
  const hoja = await p2.evaluate(() => {
    const A = window.__gye.admin, R = A.renderer, c = R.domElement; let m = null; A.holder.traverse((o) => { if (o.isSkinnedMesh) m = o; });
    const g = m.parent, h = A.crowd.owners[0]; // de pie, sin conversar ni pelear
    A.anim = () => {}; A.holder.rotation.y = 0; if (h.fx) h.fx.cut(); h.act = null; for (let i = 0; i < 60; i++) { A.crowd.pose(h, 0, 0, 0, 0, 0, 0); A.crowd.flush(1 / 30); }
    const K = g.scale.x, out = {};
    for (const [n, a, d, y, at, f, w, h] of [['frente', 0, 9, 1.0, 0.95, 13.6, 700, 1250], ['tres', -0.6, 9, 1.0, 0.95, 13.6, 700, 1250], ['lado', Math.PI / 2, 9, 1.0, 0.95, 13.6, 700, 1250], ['atras', Math.PI, 9, 1.0, 0.95, 13.6, 700, 1250], ['cara', 0, 4, 1.68, 1.66, 7.4, 1000, 1000], ['cara-tres', -0.6, 4, 1.68, 1.66, 7.4, 1000, 1000]]) {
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
