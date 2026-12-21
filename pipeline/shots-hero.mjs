// Prueba en Chromium sin pantalla del protagonista: aparece el modelo de la portada, camina con W,
// Shift lo pone a correr, al soltar se detiene y Espacio (o «Saltar» en el teléfono) lo hace saltar.
// Al paso normal (W) el cuerpo ya va a trote suave: el juego avanza 4,6 m/s, más rápido que caminar. Guarda primeros planos (de lado y de frente, quieto,
// caminando y corriendo) y la vista normal del juego, en computadora 1440×900 y teléfono 390×844.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-hero.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => {
  results.push({ size, name, ok, extra });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };

// primer plano: dibuja la escena con una cámara cerca del personaje y guarda el lienzo
async function close(page, path, angle, dist = 6.5) {
  const url = await page.evaluate(([angle, dist]) => {
    const g = window.__gye, p = g.player, cam = g.camera.clone();
    const y = p.mesh.position.y, a = p.heading + angle;
    cam.fov = 38; cam.near = 0.3;
    const c = g.renderer.domElement;
    cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    cam.position.set(p.pos.x + Math.cos(a) * dist, y + 2.4, p.pos.z + Math.sin(a) * dist);
    cam.up.set(0, 1, 0);
    cam.lookAt(p.pos.x, y + 1.45, p.pos.z);
    g.renderer.render(g.scene, cam);
    return c.toDataURL('image/png');
  }, [angle, dist]);
  fs.writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
}
// espera a que se cumpla (sin tarjeta de video el juego va a pocos cuadros por segundo)
const until = async (page, fn, ms = 20000) => { try { await page.waitForFunction(fn, null, { timeout: ms }); } catch {} };
const state = (page) => page.evaluate(() => {
  const p = window.__gye.player, u = p.mesh.userData;
  return { hero: !!u.hero, skinned: !!(u.mesh && u.mesh.isSkinnedMesh), speed: p.speed, move: u.move, run: u.run, vis: p.mesh.visible, inCar: !!p.vehicle, act: u.act, near: !!p.near, btn: (document.getElementById('btn-enter') || {}).textContent };
});

async function play(size, viewport, phone) {
  const ctx = await browser.newContext(phone ? { viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=10&calidad=media', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  await page.waitForTimeout(2500);
  let st = await state(page);
  check(size, 'el personaje es el modelo nuevo (malla con esqueleto)', st.hero && st.skinned && st.vis && !st.inCar);
  await shot(page, `${out}/${size}-juego-quieto.png`);
  await close(page, `${out}/${size}-quieto-frente.png`, 0.5);
  await close(page, `${out}/${size}-quieto-lado.png`, Math.PI / 2);
  if (phone) {
    check(size, 'quieto', st.speed < 0.2 && st.move < 0.1, `v=${st.speed.toFixed(2)}`);
    await shot(page, `${out}/${size}-juego.png`);
  } else {
    // dar la vuelta para caminar por la calle (D o A), luego caminar con W
    await page.keyboard.down('KeyW');
    await until(page, () => window.__gye.player.mesh.userData.move > 0.9);
    st = await state(page);
    check(size, 'camina con W (a trote suave)', st.speed > 4 && st.speed < 5 && st.move > 0.8 && st.run < 0.95, `v=${st.speed.toFixed(2)} mezcla=${st.move.toFixed(2)}/${st.run.toFixed(2)}`);
    for (let i = 0; i < 4; i++) { await close(page, `${out}/${size}-camina-lado-${i}.png`, Math.PI / 2); await page.waitForTimeout(120); }
    await close(page, `${out}/${size}-camina-frente.png`, 0.6);
    await shot(page, `${out}/${size}-juego-camina.png`);
    await page.keyboard.press('ShiftLeft');
    await until(page, () => window.__gye.player.speed > 8 && window.__gye.player.mesh.userData.run > 0.9);
    st = await state(page);
    check(size, 'Shift: corre', st.speed > 8 && st.run > 0.8, `v=${st.speed.toFixed(2)} mezcla=${st.move.toFixed(2)}/${st.run.toFixed(2)}`);
    for (let i = 0; i < 4; i++) { await close(page, `${out}/${size}-corre-lado-${i}.png`, Math.PI / 2); await page.waitForTimeout(120); }
    await close(page, `${out}/${size}-corre-frente.png`, 0.6);
    await page.keyboard.press('ShiftLeft');
    await until(page, () => window.__gye.player.speed < 5 && window.__gye.player.mesh.userData.run < 0.95);
    st = await state(page);
    check(size, 'Shift otra vez: vuelve al paso normal', st.speed > 4 && st.speed < 5 && st.run < 0.95, `v=${st.speed.toFixed(2)}`);
    await page.keyboard.up('KeyW');
    await until(page, () => window.__gye.player.mesh.userData.move < 0.1);
    st = await state(page);
    check(size, 'al soltar se detiene', st.speed < 0.3 && st.move < 0.15, `v=${st.speed.toFixed(2)} mezcla=${st.move.toFixed(2)}`);
    await close(page, `${out}/${size}-se-detiene.png`, 0.5);
  }
  // saltar: Espacio en la computadora; en el teléfono, el botón grande dice «Saltar» si no hay carro cerca
  await page.waitForTimeout(800);
  st = await state(page);
  if (!st.near) {
    if (phone) {
      check(size, 'el botón grande dice «Saltar» a pie sin carro cerca', st.btn === 'Saltar', `«${st.btn}»`);
      await page.tap('#btn-enter');
    } else await page.keyboard.press('Space');
    await until(page, () => window.__gye.player.mesh.userData.act === 'jump', 5000);
    st = await state(page);
    check(size, 'salta', st.act === 'jump');
    for (let i = 0; i < 4; i++) { await close(page, `${out}/${size}-salta-lado-${i}.png`, Math.PI / 2); await page.waitForTimeout(90); }
    await until(page, () => !window.__gye.player.mesh.userData.act, 45000);
    st = await state(page);
    check(size, 'vuelve a quedar parado después del salto', !st.act && st.vis, `${st.act}`);
  } else {
    // con un carro al lado: subir (se sienta y entra) y bajar (se para de espaldas al carro)
    check(size, 'con un carro al lado el botón grande dice «Subir»', phone ? st.btn === 'Subir' : true, `«${st.btn}»`);
    if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
    await until(page, () => window.__gye.player.mesh.userData.act === 'sit', 5000);
    for (let i = 0; i < 3; i++) { await close(page, `${out}/${size}-entra-${i}.png`, Math.PI / 2 + 0.6); await page.waitForTimeout(150); }
    await until(page, () => !!window.__gye.player.vehicle, 15000);
    st = await state(page);
    check(size, 'se sienta y queda manejando el carro', st.inCar && !st.vis);
    await page.waitForTimeout(1200);
    if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
    await until(page, () => !window.__gye.player.vehicle, 8000);
    st = await state(page);
    check(size, 'se baja y se para', !st.inCar && st.vis, `animación: ${st.act}`);
    await close(page, `${out}/${size}-baja.png`, Math.PI / 2 + 0.6);
    await until(page, () => !window.__gye.player.mesh.userData.act, 45000);
  }
  // rendimiento: cuadros por segundo con el personaje en pantalla (SwiftShader, sin GPU)
  const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / 3); }; requestAnimationFrame(f); }));
  check(size, 'cuadros por segundo (informativo, sin GPU)', true, fps.toFixed(1));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await play('computadora', { width: 1440, height: 900 }, false);
await play('telefono', { width: 390, height: 844 }, true);
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
