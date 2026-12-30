// Cómo se cubren Pelado Sambo, su amigo y el protagonista dentro del juego, en un Chromium sin pantalla: en la pelea de «Las Cafivas»,
// de frente, a tres cuartos y de lado, quietos, cuando paran un golpe y caminando; y la vista de quien juega con el botón de cubrirse.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-cubrirse.mjs capturas <pc|tel>
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', size = 'pc'] = process.argv.slice(2), tel = size === 'tel';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const guarda = (name, u) => fs.writeFileSync(`${out}/${size}-${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));

const inPage = () => {
  const g = window.__gye, look = g.look, real = look.render.bind(look), P = g.player;
  window.__rapido = (on) => { look.render = on ? () => {} : real; };
  const rival = () => g.fight.duel.p.h;
  // quién: su grupo, hacia dónde mira y su capa de golpes
  const de = (q) => (q === 'yo' ? { g: P.mesh, a: P.heading, L: P.fightLayer() } : { g: rival().m3.g, a: rival().lp[3], L: rival().fx });
  window.__foto = (q, a0, dist, alto, mira, fov, w, h, solo = true) => {
    const o = de(q), G = o.g.position, K = o.g.scale.x, cam = g.camera.clone(), R = g.renderer, c = R.domElement, a = o.a + a0;
    cam.clearViewOffset(); cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / (c.width / c.height))) * 180) / Math.PI; cam.near = 0.1; cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    cam.position.set(G.x + Math.cos(a) * dist * K, G.y + alto * K, G.z + Math.sin(a) * dist * K); cam.up.set(0, 1, 0);
    cam.lookAt(G.x + 0.15 * K * Math.cos(o.a) * (solo ? 1 : 6), G.y + mira * K, G.z + 0.15 * K * Math.sin(o.a) * (solo ? 1 : 6)); cam.updateMatrixWorld(true);
    const quita = [...g.scene.children.filter((x) => (x.isInstancedMesh && (x === g.traffic.crowd.body || x.material === g.traffic.crowd.accMat)) || (x.userData && (x.userData.baby || (x.userData.pelado && x !== rival().m3.g) || (x.userData.amigo && x !== rival().m3.g)))), solo && (q === 'yo' ? rival().m3.g : P.mesh)].filter((x) => x && x.visible);
    quita.forEach((x) => { x.visible = false; }); R.render(g.scene, cam); quita.forEach((x) => { x.visible = true; });
    const l = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; l.width = w; l.height = h; l.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h); return l;
  };
  // deja a los dos quietos en un momento de un golpe
  const suelto = new Map();
  window.__congela = (clip, t, dt = 1 / 60) => {
    for (const q of ['yo', 'rival']) { const L = de(q).L; if (!suelto.has(L)) { suelto.set(L, { play: L.play, update: L.update, stop: L.stop }); L.play = () => 1; L.stop = () => {}; L.update = () => L.w; }
      const f = suelto.get(L); f.play.call(L, 'ready', { fade: 0 }); for (let i = 0; i < 30; i++) f.update.call(L, dt); f.play.call(L, clip, { fade: 0 }); for (let i = 0; i < Math.round(t / dt); i++) f.update.call(L, dt); }
    g.fight.pl.hp = 13;
  };
  window.__suelta = () => { for (const [L, f] of suelto) { L.play = f.play; L.update = f.update; L.stop = f.stop; } suelto.clear(); };
  window.__gana = (ms) => new Promise((res) => {
    const i0 = g.missions.active.i, t0 = performance.now(); let esp = 0, last = t0; const vidas = [];
    const tap = () => { if (g.missions.touch()) { const b = document.getElementById('btn-punch'); b.setPointerCapture = () => {}; for (const e of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(e, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch' })); } else for (const e of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(e, { code: 'KeyU', bubbles: true })); };
    const f = (now) => { const D = g.fight.duel, a = g.missions.active, dt = Math.min(0.1, (now - last) / 1000); last = now; if (!a || a.i !== i0 || now - t0 > ms) { res({ ok: !!a && a.i > i0, vidas: vidas.join() }); return; }
      if (D) { g.fight.pl.hp = Math.max(g.fight.pl.hp, 5); if (vidas[vidas.length - 1] !== D.hp) vidas.push(D.hp); if (!D.over && (esp -= dt) <= 0) { esp = 0.34; const q = D.p.pos, dx = q.x - P.pos.x, dz = q.z - P.pos.z, l = Math.hypot(dx, dz); if (l > 1.9) { P.pos.x += (dx / l) * (l - 1.7); P.pos.z += (dz / l) * (l - 1.7); } tap(); } }
      requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
};

const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(150000);
page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.goto(base + '?hora=13&mision=cafivas', { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
if (tel) await page.tap('#play'); else await page.click('#play');
await page.waitForTimeout(2500); await page.evaluate(inPage);
if (process.env.ROPA) check('con ' + process.env.ROPA, await page.evaluate((id) => window.__gye.vestuario.pon(id), process.env.ROPA)); // con otra ropa (vestuario.js)
check('llega el mensaje', await waitFor(page, () => window.__gye.phone.threads.some((t) => t.who === 'baby' && t.offer), 60000));
if (tel) await page.tap('#btn-phone'); else await page.keyboard.press('KeyP');
await waitFor(page, () => window.__gye.phone.isOpen, 5000); await page.waitForTimeout(1200);
if (tel) await page.tap('#phone [data-chat="baby"]'); else await page.keyboard.press('Enter');
await waitFor(page, () => document.querySelectorAll('#phone .ph-reply').length > 0, 8000); await page.waitForTimeout(800);
if (tel) await page.tap('#phone [data-reply="0"]'); else await page.keyboard.press('Enter');
check('empieza la misión', await waitFor(page, () => { const a = window.__gye.missions.active; return a && a.m.id === 'cafivas'; }, 120000));
const salta = async () => { for (let k = 0; k < 12 && await page.evaluate(() => window.__gye.missions.vin.isOpen); k++) { if (tel) await page.tap('#vin .vin-salta').catch(() => {}); else await page.keyboard.press('Escape'); await page.waitForTimeout(500); } };
await page.evaluate(() => { const g = window.__gye, p = g.missions.places.sa, P = g.player; P.pos.x = p.x + 6; P.pos.z = p.z - 48; P.heading = Math.PI / 2; });
await waitFor(page, () => { const o = window.__gye.missions.caf.g.get('amigo'); return !!(o && o.h && o.h.m3); }, 60000);
await waitFor(page, () => window.__gye.world.pending === 0, 60000);
await page.evaluate(() => { window.__rapido(true); const g = window.__gye, M = g.missions; M.marks.hide(); M.caf.antes({ n: [1] }); M.active.i = 1; M.nextStep(); });
await page.waitForTimeout(400); await salta();

// la lámina de uno: quieto, parando un golpe y caminando cubierto, desde cuatro lados
const MOMENTOS = [['guard', 0.1], ['blockHit', 0.06], ['cubreB', 0.3]];
const lamina = async (quien, nombre) => {
  for (const [i, [clip, t]] of MOMENTOS.entries()) {
    await page.evaluate(([c, t]) => window.__congela(c, t), [clip, t]); await page.waitForTimeout(1300);
    const u = await page.evaluate(([q, i]) => { const L = [0, Math.PI / 4, Math.PI / 2, -Math.PI / 4], S = 420, l = document.createElement('canvas'); l.width = S * 4; l.height = S; const x = l.getContext('2d'); L.forEach((a, k) => x.drawImage(window.__foto(q, a, 3.4, 1.55, 1.38, 20, S, S), k * S, 0)); return l.toDataURL('image/jpeg', 0.92); }, [quien, i]).catch((e) => String(e));
    if (check(`${nombre}: ${clip}`, u.startsWith('data:'), u.startsWith('data:') ? '' : u.slice(0, 300))) guarda(`${nombre}-${i}-${clip}`, u);
  }
};
for (const [quien, max] of [['pelado', 6], ['amigo', 8]]) {
  check(`empieza la pelea con ${quien}`, await waitFor(page, ([q, m]) => { const D = window.__gye.fight.duel; return D && D.max === m && D.p.h.m3 && D.p.h.lp && D.p.h.m3.g.userData[q]; }, 25000, [quien, max]));
  await page.evaluate(() => { const g = window.__gye; g.missions.marks.hide(); g.fight.pl.hp = 13; g.daynight.hour = 13; g.daynight.apply && g.daynight.apply(); }); await page.waitForTimeout(1500);
  await lamina('rival', quien); if (quien === 'pelado') await lamina('yo', 'protagonista');
  await page.evaluate(() => window.__congela('guard', 0.1)); await page.waitForTimeout(1200);
  guarda(`${quien}-los-dos`, await page.evaluate(() => window.__foto('yo', Math.PI / 2, 6, 1.6, 1.05, 32, 1200, 800, false).toDataURL('image/jpeg', 0.92)));
  await page.evaluate(() => { window.__suelta(); window.__rapido(false); });
  // la vista de quien juega, con el botón de cubrirse apretado
  if (tel) await page.evaluate(() => { const b = document.getElementById('btn-guard'); b.setPointerCapture = () => {}; b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch' })); }); else await page.keyboard.down('KeyY');
  check(`${quien}: te cubres con ${tel ? 'el botón' : 'la tecla'}`, await waitFor(page, () => { window.__gye.fight.pl.hp = 13; return /^(guard|cubre|blockHit)/.test(window.__gye.player.fightLayer().name || ''); }, 20000));
  check(`${quien}: te para un golpe la guardia`, await waitFor(page, () => { window.__gye.fight.pl.hp = 13; return window.__gye.player.fightLayer().name === 'blockHit'; }, 90000));
  await page.screenshot({ path: `${out}/${size}-${quien}-juego.png`, timeout: 90000 }).catch((e) => console.log(String(e).split('\n')[0]));
  if (tel) await page.evaluate(() => document.getElementById('btn-guard').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch' }))); else await page.keyboard.up('KeyY');
  await page.evaluate(() => window.__rapido(true));
  const r = await page.evaluate(() => window.__gana(180000)); check(`le ganas a ${quien} con ${max} golpes, como siempre`, r.ok && r.vidas.split(',').length === max + 1, JSON.stringify(r));
  await salta();
}
check('sin errores en la consola', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close(); console.log(fails ? `\n${fails} fallas` : '\nTodo bien'); process.exit(fails ? 1 : 0);
