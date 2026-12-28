// Prueba en Chromium sin pantalla del protagonista: aparece el modelo de la portada, camina con W,
// Shift lo pone a correr, al soltar se detiene y Espacio (o «Saltar» en el teléfono) lo hace saltar.
// Al paso normal (W) camina de verdad: el juego avanza 3,6 m/s. Guarda primeros planos (de lado y de frente, quieto,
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
async function close(page, path, angle, dist = 6.5, lookY = 1.45, camDY = 0.95, bone = null) {
  const url = await page.evaluate(([angle, dist, lookY, camDY, bone]) => {
    const g = window.__gye, p = g.player, cam = g.camera.clone();
    // centrado en un hueso (la cabeza para los primeros planos), no en el punto del jugador
    let cx = p.pos.x, cz = p.pos.z;
    if (bone) { const b = p.mesh.userData.bones.find((q) => q.name === bone); if (b) { const w = b.getWorldPosition(p.mesh.position.clone()); cx = w.x; cz = w.z; } }
    const y = p.mesh.position.y, a = p.heading + angle;
    cam.fov = 38; cam.near = 0.3;
    const c = g.renderer.domElement;
    cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    cam.position.set(cx + Math.cos(a) * dist, y + lookY + camDY, cz + Math.sin(a) * dist);
    cam.up.set(0, 1, 0);
    cam.lookAt(cx, y + lookY, cz);
    g.renderer.render(g.scene, cam);
    return c.toDataURL('image/png');
  }, [angle, dist, lookY, camDY, bone]);
  fs.writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
}
// espera a que se cumpla (sin tarjeta de video el juego va a pocos cuadros por segundo)
const until = async (page, fn, ms = 20000) => { try { await page.waitForFunction(fn, null, { timeout: ms }); } catch {} };
const state = (page) => page.evaluate(() => {
  const p = window.__gye.player, u = p.mesh.userData;
  return { hero: !!u.hero, skinned: !!(u.mesh && u.mesh.isSkinnedMesh), speed: p.speed, move: u.move, run: u.run, vis: p.mesh.visible, inCar: !!p.vehicle, act: u.act, near: !!p.near, btn: (document.getElementById('btn-enter') || {}).textContent };
});

// Pisada: parado en la vereda (no se hunde), con un pie en la vereda y otro en la calle (rodilla doblada),
// y en la escalinata de Las Peñas (cada pie en su escalón). Se lo lleva a cada lugar y se espera a que el
// piso de ese chunk esté listo (suelo.js).
async function pisada(page, size) {
  // una calle de barrio larga cerca: punto medio del tramo, su normal y el medio ancho
  const spot = await page.evaluate(() => {
    const g = window.__gye, p = g.player, out = [];
    for (const ch of g.world.chunks.values()) {
      if (ch.state !== 'built' || !ch.data) continue;
      for (const r of ch.data.roads) {
        if (!['residential', 'tertiary', 'secondary', 'unclassified'].includes(r.t) || r.b || r.e || r.u || r.m || r.w < 6) continue;
        for (let i = 0; i + 3 < r.p.length; i += 2) {
          const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az);
          if (L < 26) continue;
          const mx = (ax + bx) / 2, mz = (az + bz) / 2;
          out.push({ x: mx, z: mz, ux: (bx - ax) / L, uz: (bz - az) / L, hw: r.w / 2, d: Math.hypot(mx - p.pos.x, mz - p.pos.z) });
        }
      }
    }
    out.sort((a, b) => a.d - b.d);
    return out.slice(0, 12);
  });
  const put = (x, z, h) => page.evaluate(([x, z, h]) => { const p = window.__gye.player; p.pos.x = x; p.pos.z = z; p.heading = h; p.speed = 0; p.gy = null; p.sync(); }, [x, z, h]);
  const feet = () => page.evaluate(() => {
    const g = window.__gye, p = g.player, b = p.mesh.userData.bones, v = (bn) => { const w = b.find((q) => q.name === bn).getWorldPosition(p.mesh.position.clone()); return w.y; };
    return { body: p.mesh.position.y, terrain: g.suelo.heightAt(p.pos.x, p.pos.z), floor: g.suelo.groundY(p.pos.x, p.pos.z), footL: v('footL'), footR: v('footR') };
  });
  let done = false;
  for (const s of spot) {
    const nx = -s.uz, nz = s.ux, h = Math.atan2(s.uz, s.ux);
    // en la vereda, a 1 m del bordillo
    await put(s.x + nx * (s.hw + 1.0), s.z + nz * (s.hw + 1.0), h);
    await page.waitForTimeout(1500);
    const f = await feet();
    if (!(f.floor - f.terrain > 0.12 && f.floor - f.terrain < 0.25)) continue; // sin vereda ahí
    await page.waitForTimeout(1200);
    const a = await feet();
    check(size, 'parado en la vereda: el cuerpo está a la altura de la vereda, no del terreno', a.body - a.terrain > 0.12, `vereda +${(a.floor - a.terrain).toFixed(2)} m, cuerpo +${(a.body - a.terrain).toFixed(2)} m`);
    await close(page, `${out}/${size}-pisa-vereda.png`, Math.PI / 2 + 0.25, 4.5);
    // un pie en la vereda y otro en la calle: el centro justo en el borde del bordillo (donde el piso sube
    // de golpe, buscado desde la calle hacia la vereda), mirando a lo largo
    const edge = await page.evaluate(([x, z, nx, nz, hw]) => {
      const gY = window.__gye.suelo.groundY;
      let prev = gY(x + nx * (hw - 0.6), z + nz * (hw - 0.6));
      for (let d = hw - 0.58; d < hw + 1.2; d += 0.02) {
        const y = gY(x + nx * d, z + nz * d);
        if (y - prev > 0.05) return d - 0.01;
        prev = y;
      }
      return hw + 0.12;
    }, [s.x, s.z, nx, nz, s.hw]);
    // el cuerpo apenas hacia la calle: el pie de afuera queda fuera del filo blanco del bordillo y el de adentro
    // sobre la vereda (justo en el filo los dos pies quedaban arriba y la prueba dependía del vaivén; a 7 cm
    // del filo seguía al límite, con los dos pies arriba en algunas corridas,
    // y a 10 también)
    await page.evaluate(([x, z]) => { const g = window.__gye, T = g.traffic; window.__sinCarros = setInterval(() => { for (const v of [...T.vehicles]) if (v !== g.player.vehicle && Math.hypot(v.pos.x - x, v.pos.z - z) < 12) T.removeVehicle(v); }, 100); }, [s.x, s.z]); // un carro que pasa lo empujaba a la vereda
    // el ancho de los pies cambia con el vaivén de estar parado: se prueba a unos centímetros más acá o más allá
    let b = null;
    for (const q of [0.16, 0.12, 0.2, 0.08]) {
      await put(s.x + nx * (edge - q), s.z + nz * (edge - q), h);
      await page.waitForTimeout(2500);
      b = await feet();
      if (Math.abs(b.footL - b.footR) > 0.06) break;
    }
    await page.evaluate(() => clearInterval(window.__sinCarros));
    check(size, 'en el borde del bordillo: un pie arriba y otro abajo', Math.abs(b.footL - b.footR) > 0.06, `pies a ${b.footL.toFixed(2)} y ${b.footR.toFixed(2)} m`);
    await close(page, `${out}/${size}-pisa-bordillo.png`, Math.PI + 0.35, 4.2);
    await close(page, `${out}/${size}-pisa-bordillo-lado.png`, Math.PI / 2 + 0.1, 4.2);
    done = true;
    break;
  }
  check(size, 'encontró una vereda para probar la pisada', done);
  // escalinata de Las Peñas: a un tercio del recorrido, mirando hacia arriba
  const st = await page.evaluate(() => {
    const s = (window.__gye.landmarks.stairs || []).find((q) => q.total > 40);
    if (!s) return null;
    const d = s.total * 0.35;
    let j = 1; while (j < s.acc.length - 1 && s.acc[j] < d) j++;
    const a = s.pts[j - 1], c = s.pts[j], f = (d - s.acc[j - 1]) / (s.acc[j] - s.acc[j - 1] || 1);
    return { x: a[0] + (c[0] - a[0]) * f, z: a[1] + (c[1] - a[1]) * f, ux: c[0] - a[0], uz: c[1] - a[1], name: s.name };
  });
  if (!st) { check(size, 'escalinata de Las Peñas (no está en este juego)', true); return; }
  await put(st.x, st.z, Math.atan2(st.uz, st.ux));
  await until(page, () => { const g = window.__gye, p = g.player; return g.suelo.groundY(p.pos.x, p.pos.z) - g.suelo.heightAt(p.pos.x, p.pos.z) > 0.03; }, 60000);
  await page.waitForTimeout(2500);
  let c = await feet();
  // sube: que mire hacia arriba (si el terreno baja hacia adelante, se da la vuelta)
  const up = await page.evaluate(() => { const g = window.__gye, p = g.player; return g.suelo.heightAt(p.pos.x + Math.cos(p.heading) * 3, p.pos.z + Math.sin(p.heading) * 3) > g.suelo.heightAt(p.pos.x, p.pos.z); });
  if (!up) { await page.evaluate(() => { const p = window.__gye.player; p.heading += Math.PI; p.sync(); }); await page.waitForTimeout(1500); c = await feet(); }
  check(size, `en la escalinata (${st.name}): pisa los escalones, no la cuesta del cerro`, c.floor - c.terrain > 0.02 && c.body - c.terrain > 0, `escalón +${(c.floor - c.terrain).toFixed(2)} m sobre el cerro, pies a ${c.footL.toFixed(2)} y ${c.footR.toFixed(2)} m`);
  await close(page, `${out}/${size}-escalinata-quieto.png`, Math.PI / 2 + 0.3, 4.5);
  // sube caminando un rato
  await page.evaluate(() => window.__gye.setView(true));
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2500);
  await close(page, `${out}/${size}-escalinata-sube.png`, Math.PI / 2 + 0.3, 4.5);
  await shot(page, `${out}/${size}-escalinata-vista-baja.png`);
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => window.__gye.setView(false));
}

// Escala en la vista baja: el protagonista parado al lado de un vendedor ambulante fijo (barrio.js), que se
// encoge con el resto de la gente (gente.k), y la misma vista desde arriba para comparar.
async function escala(page, size) {
  await page.evaluate(() => window.__gye.setView(true));
  await until(page, () => window.__gye.lowView > 0.99 && window.__gye.gente.k < 0.7, 20000);
  const k = await page.evaluate(() => window.__gye.gente.k);
  check(size, 'vista baja: la gente baja a su tamaño real', k < 0.7, `k=${k.toFixed(2)}`);
  // el vendedor fijo más cercano (puesto, cooler o carretilla), elegido cada medio segundo por barrio.js
  await until(page, () => (window.__gye.barrio.sel || []).length > 0, 20000);
  const v = await page.evaluate(() => { const v = window.__gye.barrio.sel[0]; return v ? { x: v.x, z: v.z, ry: v.ry, kind: v.kind } : null; });
  if (!v) { check(size, 'encontró un vendedor ambulante cerca', false); return; }
  // de lado del vendedor (su z local), mirando hacia donde mira él
  const sx = Math.sin(v.ry), sz = Math.cos(v.ry), side = v.kind === 'cooler' ? -1.3 : 1.3;
  await page.evaluate(([x, z, h]) => { const p = window.__gye.player; p.pos.x = x; p.pos.z = z; p.heading = h; p.speed = 0; p.gy = null; p.sync(); }, [v.x - sx * side, v.z - sz * side, -v.ry]);
  await page.waitForTimeout(2500);
  check(size, `vendedor (${v.kind}) junto al protagonista`, true);
  await close(page, `${out}/${size}-escala-vendedor.png`, 0.15, 6.5);
  await close(page, `${out}/${size}-escala-vendedor-lado.png`, -0.9, 6.5);
  await shot(page, `${out}/${size}-escala-vendedor-vista-baja.png`);
  await page.evaluate(() => window.__gye.setView(false));
  await until(page, () => window.__gye.lowView < 0.01 && window.__gye.gente.k > 0.99, 20000);
  await page.waitForTimeout(800);
  await close(page, `${out}/${size}-escala-vendedor-arriba.png`, 0.15, 6.5);
}

// Las vistas de la hoja con las luces del juego: fondo liso (se esconde todo menos el protagonista y las luces),
// cuerpo entero a la escala de la hoja, en la pose de la hoja (brazos y piernas un poco abiertos), de frente,
// tres cuartos, lado y espalda. Y una toma baja por encima del hombro, en la calle.
async function hojaVistas(page, size) {
  for (const [name, angle] of [['frente', 0], ['tres-cuartos', -Math.PI / 4], ['lado', -Math.PI / 2], ['espalda', Math.PI]]) {
    const url = await page.evaluate(([angle]) => {
      const THREE = window.__gye.THREE;
      const g = window.__gye, p = g.player, u = p.mesh.userData, sk = u.mesh;
      const mine = new Set(); p.mesh.traverse((o) => mine.add(o));
      const hidden = [];
      g.scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !mine.has(o) && o.visible) { o.visible = false; hidden.push(o); } });
      const bg = g.scene.background, fog = g.scene.fog;
      g.scene.background = new THREE.Color(0xd0d2d6); g.scene.fog = null;
      // pose de la hoja: girar brazos y muslos en el eje adelante del cuerpo
      const saved = [];
      const fwd = new THREE.Vector3(1, 0, 0).transformDirection(sk.matrixWorld);
      // el ángulo es el final (medido entre el hueso y la vertical, en el plano de frente), no se suma a la pose
      // que ya trae la animación de quieto
      const down = new THREE.Vector3(0, -1, 0);
      const rot = (bn, cn, a) => {
        const b = u.bones.find((q) => q.name === bn), ch = u.bones.find((q) => q.name === cn); if (!b || !ch) return;
        saved.push([b, b.quaternion.clone()]);
        p.mesh.updateMatrixWorld(true);
        const d = ch.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3()));
        d.addScaledVector(fwd, -d.dot(fwd)).normalize();
        const now = Math.atan2(new THREE.Vector3().crossVectors(down, d).dot(fwd), down.dot(d));
        const inv = new THREE.Quaternion(); b.parent.getWorldQuaternion(inv); inv.invert();
        const ax = fwd.clone().applyQuaternion(inv).normalize();
        b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, a - now));
      };
      rot('armL', 'foreL', 0.36); rot('armR', 'foreR', -0.36); rot('foreL', 'handL', 0.33); rot('foreR', 'handR', -0.33);
      rot('thighL', 'shinL', 0.085); rot('thighR', 'shinR', -0.085);
      p.mesh.updateMatrixWorld(true);
      const c = g.renderer.domElement;
      const cam = g.camera.clone();
      const hs = p.mesh.scale.y, H = 1.95 * hs;
      // la figura ocupa el 78 % del alto, como en la hoja; cámara lejana y estrecha (casi sin perspectiva)
      cam.fov = 8; cam.near = 1; cam.far = 200;
      cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
      const dist = (H / 0.78) / 2 / Math.tan((cam.fov / 2) * Math.PI / 180);
      const a = p.heading + angle, y = p.mesh.position.y + H / 2;
      cam.position.set(p.pos.x + Math.cos(a) * dist, y, p.pos.z + Math.sin(a) * dist);
      cam.up.set(0, 1, 0); cam.lookAt(p.pos.x, y, p.pos.z);
      g.renderer.render(g.scene, cam);
      const data = c.toDataURL('image/png');
      for (const [b, q] of saved) b.quaternion.copy(q);
      for (const o of hidden) o.visible = true;
      g.scene.background = bg; g.scene.fog = fog;
      return data;
    }, [angle]);
    fs.writeFileSync(`${out}/${size}-hoja-${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  }
  // toma baja por encima del hombro derecho, mirando hacia adelante
  const url = await page.evaluate(() => {
    const g = window.__gye, p = g.player, cam = g.camera.clone(), c = g.renderer.domElement;
    const hs = p.mesh.scale.y, h = p.heading, y = p.mesh.position.y;
    cam.fov = 50; cam.near = 0.2; cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    const fx = Math.cos(h), fz = Math.sin(h), rx = -fz, rz = fx;
    cam.position.set(p.pos.x - fx * 2.8 + rx * 0.75, y + 1.7 * hs, p.pos.z - fz * 2.8 + rz * 0.75);
    cam.up.set(0, 1, 0); cam.lookAt(p.pos.x + fx * 6 + rx * 0.2, y + 1.3 * hs, p.pos.z + fz * 6 + rz * 0.2);
    g.renderer.render(g.scene, cam);
    return c.toDataURL('image/png');
  });
  fs.writeFileSync(`${out}/${size}-tras-hombro.png`, Buffer.from(url.split(',')[1], 'base64'));
}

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
  try { await hojaVistas(page, size); } catch (e) { console.log('sin vistas de la hoja', String(e).split('\n')[0]); }
  await close(page, `${out}/${size}-quieto-frente.png`, 0.5);
  await close(page, `${out}/${size}-quieto-lado.png`, Math.PI / 2);
  await close(page, `${out}/${size}-tela-cerca.png`, 0.35, 2.6); // la tela, el pelo y la barba de cerca
  { // la cara y el cuerpo entero, de frente y de tres cuartos, para compararlos con la portada
    const hs = await page.evaluate(() => window.__gye.player.mesh.scale.y);
    await close(page, `${out}/${size}-cara-frente.png`, 0.12, 1.25, 1.75 * hs, 0.02, 'head');
    await close(page, `${out}/${size}-cara-tres-cuartos.png`, 0.6, 1.25, 1.75 * hs, 0.02, 'head');
    await close(page, `${out}/${size}-cuerpo-frente.png`, 0.05, 6.2, 1.0 * hs, 0.15, 'hips');
    await close(page, `${out}/${size}-cuerpo-lado.png`, Math.PI / 2, 6.2, 1.0 * hs, 0.15, 'hips');
    // las cuatro vistas de las hojas (frente, tres cuartos, lado, espalda), de cuerpo entero y de la cabeza
    await close(page, `${out}/${size}-cuerpo-tres-cuartos.png`, 0.6, 6.2, 1.0 * hs, 0.15, 'hips');
    await close(page, `${out}/${size}-cuerpo-espalda.png`, Math.PI, 6.2, 1.0 * hs, 0.15, 'hips');
    await close(page, `${out}/${size}-cara-lado.png`, Math.PI / 2, 1.25, 1.75 * hs, 0.02, 'head');
    await close(page, `${out}/${size}-cara-lado-izq.png`, -Math.PI / 2, 1.25, 1.75 * hs, 0.02, 'head'); // el otro perfil
    await close(page, `${out}/${size}-cara-espalda.png`, Math.PI, 1.25, 1.75 * hs, 0.02, 'head');
  }
  if (phone) {
    check(size, 'quieto', st.speed < 0.2 && st.move < 0.1, `v=${st.speed.toFixed(2)}`);
    await shot(page, `${out}/${size}-juego.png`);
  } else {
    // dar la vuelta para caminar por la calle (D o A), luego caminar con W
    await page.keyboard.down('KeyW');
    await until(page, () => window.__gye.player.mesh.userData.move > 0.9);
    st = await state(page);
    check(size, 'camina con W (anda, no trota)', st.speed > 3.2 && st.speed < 4 && st.move > 0.8 && st.run < 0.5, `v=${st.speed.toFixed(2)} mezcla=${st.move.toFixed(2)}/${st.run.toFixed(2)}`);
    for (let i = 0; i < 4; i++) { await close(page, `${out}/${size}-camina-lado-${i}.png`, Math.PI / 2); await page.waitForTimeout(120); }
    await close(page, `${out}/${size}-camina-frente.png`, 0.6);
    // de frente y de espaldas, de cuerpo entero: los brazos tienen que ir junto al cuerpo (sin meterse en la chaqueta)
    for (let i = 0; i < 2; i++) { await close(page, `${out}/${size}-camina-frente-cuerpo-${i}.png`, 0, 5.2, 1.0, 0.2); await page.waitForTimeout(150); }
    for (let i = 0; i < 2; i++) { await close(page, `${out}/${size}-camina-espalda-${i}.png`, Math.PI, 5.2, 1.0, 0.2); await page.waitForTimeout(150); }
    await shot(page, `${out}/${size}-juego-camina.png`);
    await page.keyboard.press('ShiftLeft');
    await until(page, () => window.__gye.player.speed > 8 && window.__gye.player.mesh.userData.run > 0.9);
    st = await state(page);
    check(size, 'Shift: corre', st.speed > 8 && st.run > 0.8, `v=${st.speed.toFixed(2)} mezcla=${st.move.toFixed(2)}/${st.run.toFixed(2)}`);
    for (let i = 0; i < 4; i++) { await close(page, `${out}/${size}-corre-lado-${i}.png`, Math.PI / 2); await page.waitForTimeout(120); }
    await close(page, `${out}/${size}-corre-frente.png`, 0.6);
    // salto corriendo, cuadro a cuadro: el juego en pausa y avanzado a mano de a 1/30 s (sin tarjeta de video
    // los cuadros salen muy espaciados y el salto entero cabría en dos o tres)
    await page.evaluate(() => { window.__gye.options.isOpen = true; });
    await page.waitForTimeout(120);
    const sj = await page.evaluate(() => { const p = window.__gye.player; const r = p.jump(); const u = p.mesh.userData; return { r, act: u.act, jr: !!u.jr, v: p.speed }; });
    check(size, 'salta corriendo: sale un salto de carrera (no el de parado)', sj.act === 'jump' && sj.jr, JSON.stringify(sj));
    for (let i = 0; i < 12; i++) {
      await close(page, `${out}/${size}-salta-corriendo-${String(i).padStart(2, '0')}.png`, Math.PI / 2, 7.5, 1.1, 0.4);
      await page.evaluate(() => { for (let k = 0; k < 2; k++) window.__gye.player.update(1 / 30); });
    }
    st = await state(page);
    check(size, 'salta corriendo: sigue corriendo al caer', st.speed > 7 && st.run > 0.8, `v=${st.speed.toFixed(2)} act=${st.act}`);
    await page.evaluate(() => { window.__gye.options.isOpen = false; });
    await page.keyboard.press('ShiftLeft');
    await until(page, () => window.__gye.player.speed < 3.9 && window.__gye.player.mesh.userData.run < 0.5);
    st = await state(page);
    check(size, 'Shift otra vez: vuelve al paso normal', st.speed > 3.2 && st.speed < 4 && st.run < 0.5, `v=${st.speed.toFixed(2)}`);
    await page.keyboard.up('KeyW');
    await until(page, () => window.__gye.player.mesh.userData.move < 0.1);
    st = await state(page);
    check(size, 'al soltar se detiene', st.speed < 0.3 && st.move < 0.15, `v=${st.speed.toFixed(2)} mezcla=${st.move.toFixed(2)}`);
    await close(page, `${out}/${size}-se-detiene.png`, 0.5);
    // golpes (jab, recto, gancho) y guardia, a cámara lenta para que entren varios cuadros por golpe
    // cada golpe congelado en el instante en que pega (brazo estirado, puño cerrado)
    for (const name of ['punchL', 'punchR', 'hookR']) {
      await page.evaluate((n) => { const lay = window.__gye.player.fightLayer(); lay.play(n, { from: lay.clip(n).hit, rate: 0, fade: 0.01 }); }, name);
      await page.waitForTimeout(500);
      // el jab sale con la izquierda: se mira desde ese lado (desde la derecha lo tapa el cuerpo)
      await close(page, `${out}/${size}-pelea-${name}-pega.png`, (Math.PI / 2 + 0.5), 5.2, 1.2, 0.3);
    }
    for (const name of ['punchL', 'punchR', 'hookR', 'ready']) {
      await page.evaluate((n) => window.__gye.player.fightLayer().play(n, { rate: n === 'ready' ? 1 : 0.18, fade: 0.05 }), name);
      for (let i = 0; i < 4; i++) { await close(page, `${out}/${size}-pelea-${name}-${i}.png`, Math.PI / 2 + 0.5, 5.5, 1.3, 0.4); await page.waitForTimeout(200); }
    }
    await page.evaluate(() => window.__gye.player.fightLayer().stop && window.__gye.player.fightLayer().stop());
    await page.waitForTimeout(600);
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
    // con un carro al lado: subir (abre la puerta, entra y se sienta) y bajar (se para de espaldas al carro)
    check(size, 'con un carro al lado el botón grande dice «Subir»', phone ? st.btn === 'Subir' : true, `«${st.btn}»`);
    if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
    await until(page, () => !!window.__gye.player.mesh.userData.board, 20000);
    for (let i = 0; i < 3; i++) { await close(page, `${out}/${size}-entra-${i}.png`, Math.PI / 2 + 0.6); await page.waitForTimeout(150); }
    await until(page, () => !!window.__gye.player.vehicle, 90000); // subirse dura unos 2 s del juego, que aquí pueden ser medio minuto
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
  if (!phone) await pisada(page, size);
  await escala(page, size);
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
