// Capturas y recorrido de la casa esquinera de Sauces 9 (src/casar7.js, src/casasauces.js) y su peatonal, en un Chromium
// sin pantalla, en computadora y teléfono: entra por ?en=casasauces9, revisa que se arme, la mira por fuera y por dentro
// de día y de noche, y la camina de verdad (teclas en computadora, joystick en el teléfono): por el portón gris a la
// sala, por la escalera al dormitorio, y de vuelta a la Peatonal 3A por la puertecita.
// Uso (con el juego en http://localhost:4173/): SIZES=pc,tel PARTE=fotos|recorrido|antes node pipeline/shots-casar7.mjs capturas
// «antes»: solo las vistas de afuera, para compararlas con las de otra versión del juego.
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/', sep = base.includes('?') ? '&' : '?', PARTE = process.env.PARTE || '';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// afuera, en el marco del solar (src/casar7.js): s por la Peatonal 3A, t por la peatonal del portón, y el alto
const A = [-1301.3, -6907.6], E1 = [0.63857, 0.76956], E2 = [-E1[1], E1[0]];
const W = (s, t) => [A[0] + E1[0] * s + E2[0] * t, A[1] + E1[1] * s + E2[1] * t];
const FUERA = [
  ['foto', [-5.1, 18.6, 1.6], [-1.3, 8, 2.1]], ['peatonal', [-3.7, 21, 1.65], [-2.6, 0, 2.5]], ['porton', [-5.4, 8.5, 1.7], [-0.6, 1.6, 1.9]], ['peatonal3a', [10.5, -4.2, 1.7], [0, -1.6, 2.2]],
  ['esquina', [-5.2, -4.4, 1.8], [2.4, 4, 2.3]], ['muro', [-5.6, 11.5, 1.7], [-1, 15.6, 2.4]], ['hacia-upc', [-3.6, -1.4, 1.7], [-3, 25, 1.6]], ['arriba', [-14, -12, 16], [2.5, 6, 2]], ['arriba-atras', [-5.5, 27, 15], [2.5, 6, 2]],
];
// adentro, en el marco del modelo: x hacia la UPC, z hacia la peatonal del portón, y desde el piso de la sala
const DENTRO = [
  ['patio-garaje', [-3.9, 1.75, 4.2], [-7.4, 0.9, -2.4]], ['fachada-patio', [-7.9, 1.75, 1.4], [-3.3, 1.8, -0.8]], ['sala', [-0.7, 1.75, -0.95], [-3, 0.9, -2.2]], ['escalera', [-1.7, 1.75, -0.8], [-1.2, 1.6, -3.6]],
  ['comedor', [3, 1.75, 0.1], [-1, 0.8, 0.6]], ['estar', [-0.4, 1.75, 2.2], [1.2, 0.9, 0.4]], ['cocina', [1.75, 1.75, -0.65], [0.6, 0.9, -3]], ['patio-atras', [3.6, 1.75, -1.1], [7.2, 0.9, -3.6]],
  ['ala', [4.8, 1.75, -0.1], [6.4, 0.9, 2.8]], ['escalera-patio', [-2.6, 1.75, 4.2], [2.6, 1.9, 3]], ['corredor-alto', [-0.3, 4.35, -0.9], [-3, 3.6, -1.3]], ['dormitorio1', [-1.5, 4.35, -0.4], [-3.1, 3.3, 1.6]],
  ['tele', [0.4, 4.35, -1.2], [2.2, 3.5, -3.5]], ['dormitorio2', [0.4, 4.35, -0.5], [2, 3.4, 2]], ['ala-alta', [4, 4.35, -1.4], [5.2, 3.4, 2]], ['ala-alta-frente', [4.2, 4.35, 3], [7, 3.5, 4.3]],
];

// las rutas de adentro (las mismas que revisa smoke-casasauces9.mjs)
const { COMEDOR, SUBE } = JSON.parse(fs.readFileSync(new URL('./casa-sauces9/rutas.json', import.meta.url), 'utf8'));

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}

async function shot(page, [, f, t], fov = 62, adentro = true) {
  if (!adentro) [f, t] = [f, t].map(([s, u, y]) => { const [x, z] = W(s, u); return [x, y, z]; });
  const data = await page.evaluate(([f, t, fov, adentro]) => {
    const g = window.__gye, c = adentro && g.interior.casas.find((k) => k.K.f === 'casa_sauces9'), T = g.camera.constructor, cam = new T(fov, innerWidth / innerHeight, 0.08, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const P = (p) => { if (!adentro) return p; const [x, z] = c.W(p[0], p[2]); return [x, c.y + p[1], z]; };
    cam.position.set(...P(f)); cam.lookAt(...P(t));
    g.renderer.render(g.scene, cam); g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  }, [f, t, fov, adentro]);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of (process.env.SIZES || 'pc,tel').split(',')) {
  const tel = size === 'tel';
  // para caminarla, una ventana chica: sin tarjeta de video, a tamaño completo salen muy pocos cuadros
  const camina = PARTE === 'recorrido';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: camina ? 0.75 : 2, isMobile: true, hasTouch: true } : { viewport: camina ? { width: 800, height: 500 } : { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  if (!tel) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 8 }));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=casasauces9&hora=10' + (camina && !tel ? '&calidad=baja' : ''), // caminando, sin sombras: en la máquina de pruebas no hay tarjeta gráfica
    { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(3000);
  if (await closeTalk(page)) await page.waitForTimeout(800);
  if (PARTE === 'antes') {
    await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'casa-r7-sauces9'); return s && s.obj; }, 60000);
    await waitFor(page, () => window.__gye.world.pending === 0, 60000); await page.waitForTimeout(3000);
    for (const v of FUERA) if (!tel || ['foto', 'esquina'].includes(v[0])) fs.writeFileSync(`${out}/${size}-${v[0]}.jpg`, await shot(page, v, tel ? 78 : 62, false));
    await ctx.close(); continue;
  }
  const t0 = Date.now();
  const casaOk = await waitFor(page, () => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_sauces9'); return c && c.lista && c.lejos; }, 90000);
  check(size, 'se arma la casa', casaOk, `en ${Math.round((Date.now() - t0) / 1000)} s`);
  if (!casaOk) { check(size, 'sin errores en la consola', false, errors.slice(0, 6).join(' | ')); await ctx.close(); continue; }
  const ini = await page.evaluate(() => { const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_sauces9'), p = g.player.pos; return [c.X(p.x, p.z), c.Z(p.x, p.z)].map((v) => +v.toFixed(1)); });
  check(size, '?en=casasauces9 empieza cerca, afuera de la casa', Math.hypot(ini[0], ini[1]) < 60 && !(ini[0] > -8.5 && ini[0] < 7.8 && ini[1] < 4.7 && ini[1] > -4.3), String(ini));
  // de pie en la peatonal, delante del portón
  const pon = (x, z, h = 0) => page.evaluate(([x, z, h]) => {
    const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_sauces9'), p = g.player, [wx, wz] = c.W(x, z);
    p.pos.x = wx; p.pos.z = wz; c.capa = h; c.piso_ = c.alto(x, z, h); p.speed = 0;
  }, [x, z, h]);
  await pon(-4.8, 5.8);
  const cerca = await waitFor(page, () => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_sauces9'); return c.cerca && c.cerca.visible && c.puertas.length === 16 && !c.lejos.visible; }, 90000);
  const que = await page.evaluate(() => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_sauces9'); return { tri: c.geos && Object.values(c.geos).reduce((a, g) => a + g.index.count / 3, 0), lejos: c.lejos && c.lejos.children.reduce((a, m) => a + m.geometry.index.count / 3, 0), puertas: c.puertas.length }; });
  check(size, 'de cerca entra el modelo con interiores', cerca && (tel ? que.tri < 65000 : que.tri > 100000), JSON.stringify(que));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);

  if (PARTE !== 'recorrido') {
    const tomar = async (V, suf, cuales, dentro) => { for (const v of V) if (!cuales || cuales.includes(v[0])) fs.writeFileSync(`${out}/${size}-${v[0]}${suf}.jpg`, await shot(page, v, tel ? 78 : dentro ? 72 : 62, dentro)); };
    await page.screenshot({ path: `${out}/${size}-juego-peatonal.png` });
    await tomar(FUERA, '', tel ? ['foto', 'peatonal', 'porton', 'esquina', 'arriba'] : null, false);
    await tomar(DENTRO, '', tel ? ['sala', 'comedor', 'cocina', 'patio-garaje', 'dormitorio1'] : null, true);
    // de lejos: la versión liviana
    await page.evaluate(() => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_sauces9'); c.cerca.visible = false; c.lejos.visible = true; });
    await tomar([['lejos-esquina', ...FUERA[4].slice(1)], ['lejos-porton', ...FUERA[2].slice(1)], ['lejos-arriba', ...FUERA[7].slice(1)]], '', tel ? ['lejos-esquina'] : null, false);
    await page.evaluate(() => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_sauces9'); c.cerca.visible = true; c.lejos.visible = false; });
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    await tomar(FUERA, '-noche', tel ? ['esquina'] : ['foto', 'esquina', 'porton'], false);
    await tomar(DENTRO, '-noche', tel ? ['sala'] : ['patio-garaje', 'sala', 'comedor', 'dormitorio1'], true);
    await page.evaluate(() => window.__gye.daynight.skip(-10));
    // cuánto se dibuja: lejos, en la vereda y adentro
    const pinta = async (n, x, z) => {
      const r = await page.evaluate(([x, z]) => {
        const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_sauces9'), T = g.camera.constructor, cam = new T(60, innerWidth / innerHeight, 0.3, 1500), [wx, wz] = c.W(x, z), [hx, hz] = c.W(0, 0);
        cam.position.set(wx, c.y + 2, wz); cam.lookAt(hx, c.y + 2.5, hz);
        const s = g.landmarks.north.sites.find((q) => q.key === 'casa-r7-sauces9'), i = g.renderer.info, ve = [c.cerca.visible, c.lejos.visible];
        const lejos = Math.hypot(x, z) > 90; c.cerca.visible = !lejos; c.lejos.visible = lejos;
        const cuenta = () => { i.autoReset = false; i.reset(); g.renderer.render(g.scene, cam); const q = [i.render.calls, i.render.triangles]; i.autoReset = true; return q; };
        const con = cuenta(); s.obj.visible = false; const sin = cuenta(); s.obj.visible = true; [c.cerca.visible, c.lejos.visible] = ve;
        return { llamadas: con[0] - sin[0], triangulos: con[1] - sin[1], escena: con };
      }, [x, z]);
      results.push({ size, name: 'dibujo ' + n, ok: true, extra: JSON.stringify(r) }); console.log(`     [${size}] ${n}: ${JSON.stringify(r)}`);
      return r;
    };
    const l = await pinta('a 110 m', -100, 45); await pinta('en la peatonal', -11, 6);
    check(size, 'de lejos la casa pesa poco', l.triangulos < 20000 && l.llamadas < 12, `${l.triangulos} triángulos, ${l.llamadas} llamadas`);
  }

  if (PARTE !== 'fotos') {
    // el piloto: cada 30 ms pone rumbo al siguiente punto; camina el juego, con sus teclas o su joystick
    await page.evaluate((tel) => {
      const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_sauces9'), P = (window.__piloto = { ruta: [], fijo: false, anda: false, traza: [] });
      const stick = document.getElementById('stick-zone'), v = g.camera.position.clone();
      let abajo = false;
      const dedo = (tipo, mx, my) => { const r = stick.getBoundingClientRect(), k = 48; stick.dispatchEvent(new PointerEvent(tipo, { pointerId: 77, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: r.left + r.width / 2 + mx * k, clientY: r.top + r.height / 2 - my * k })); };
      stick && (stick.setPointerCapture = () => {});
      const tecla = (t) => dispatchEvent(new KeyboardEvent(t, { code: 'KeyW', key: 'w', bubbles: true }));
      P.para = () => { P.anda = false; if (tel) { if (abajo) dedo('pointerup', 0, 0); } else tecla('keyup'); abajo = false; };
      setInterval(() => {
        if (!P.anda) return;
        const p = g.player, a = c.X(p.pos.x, p.pos.z), b = c.Z(p.pos.x, p.pos.z);
        P.traza.push([+a.toFixed(2), +b.toFixed(2), +(g.interior.yo.piso - c.y).toFixed(2)]);
        if (!P.fijo) {
          while (P.ruta.length && Math.hypot(P.ruta[0][0] - a, P.ruta[0][1] - b) < 0.28) P.ruta.shift();
          if (!P.ruta.length) { if (P.sigue) P.fijo = true; else P.para(); return; } // sigue: el dedo se queda donde está
          const [wx, wz] = c.W(P.ruta[0][0], P.ruta[0][1]), w = Math.atan2(wz - p.pos.z, wx - p.pos.x);
          if (tel) { g.camera.getWorldDirection(v); const cy = Math.atan2(v.z, v.x); if (!abajo) { dedo('pointerdown', 0, 0); abajo = true; } dedo('pointermove', Math.sin(w - cy), Math.cos(w - cy)); }
          else p.heading = w;
        }
        if (!tel && !abajo) { tecla('keydown'); abajo = true; }
      }, 30);
    }, tel);
    const donde = () => page.evaluate(() => { const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_sauces9'), y = g.interior.yo, p = g.player.pos; return { x: +c.X(p.x, p.z).toFixed(2), z: +c.Z(p.x, p.z).toFixed(2), h: +(y.piso - c.y).toFixed(2), adentro: y.adentro, techo: y.techo, k: g.gente.k, y: +(g.player.mesh.position.y - c.y).toFixed(2), libre: c.libre(c.X(p.x, p.z), c.Z(p.x, p.z)), cam: [+c.X(g.camera.position.x, g.camera.position.z).toFixed(2), +(g.camera.position.y - c.y).toFixed(2), +c.Z(g.camera.position.x, g.camera.position.z).toFixed(2)], tapada: c.voz(c.X(g.camera.position.x, g.camera.position.z), g.camera.position.y - c.y, c.Z(g.camera.position.x, g.camera.position.z)), visto: g.player.mesh.visible }; });
    const ir = async (nombre, ruta, ms = 200000) => {
      const t = Date.now(), [fx, fz] = ruta[ruta.length - 1];
      await page.evaluate((r) => { const P = window.__piloto; P.ruta = r; P.fijo = false; P.traza = []; P.anda = true; }, ruta);
      const ok = await waitFor(page, () => !window.__piloto.anda, ms), d = await donde();
      await page.evaluate(() => window.__piloto.para());
      check(size, nombre, ok && Math.hypot(d.x - fx, d.z - fz) < 0.6 && d.libre, `${JSON.stringify(d)} en ${Math.round((Date.now() - t) / 1000)} s`);
      return d;
    };
    const foto = (n) => page.screenshot({ path: `${out}/${size}-juego-${n}.png` });
    await page.evaluate(() => window.__gye.setView(true)); // la cámara baja
    await waitFor(page, () => window.__gye.lowView > 0.99, 90000);
    await foto('porton');
    await ir('entra caminando por el portón gris', [[-4.8, 4.9], [-4.8, 3.4], [-4.4, -0.6]]);
    let ai = null; for (let i = 0; i < 20 && !(ai && ai.visto); i++) { await page.waitForTimeout(800); ai = await donde(); }
    check(size, 'recién entrado, la cámara lo encuadra', ai.visto && !ai.tapada, JSON.stringify(ai.cam)); await page.waitForTimeout(1500); await foto('patio');
    const sala = await ir('por la puerta roja pasa a la sala', [[-4.2, -1.43], [-2.7, -1.43], [-1.9, -1.3]]);
    check(size, 'en la sala: bajo techo, en su piso y a tamaño real', sala.adentro && sala.techo && Math.abs(sala.h) < 0.1 && Math.abs(sala.y - sala.h) < 0.15 && sala.k < 0.7);
    await page.waitForTimeout(2500); await foto('sala');
    const c1 = await donde();
    check(size, 'la cámara queda adentro, sin meterse en una pared, y se ve al protagonista', !c1.tapada && c1.visto && c1.cam[1] < 2.7 && c1.cam[1] > 0.3, JSON.stringify(c1.cam));
    await ir('llega al comedor', COMEDOR);
    await page.waitForTimeout(2500); await foto('comedor');
    await ir('vuelve al pie de la escalera', [...COMEDOR].reverse().concat([[-0.7, -1.35]]));
    const sube = await ir('sube por la escalera de adentro', SUBE);
    let co = sube; for (let i = 0; i < 25 && !co.visto; i++) { await page.waitForTimeout(800); co = await donde(); } // parado contra una pared, la cámara gira sola hasta encuadrarlo
    check(size, 'arriba, en el corredor, y la cámara lo encuadra', Math.abs(co.h - 2.65) < 0.1 && co.visto, JSON.stringify(co));
    await page.waitForTimeout(1500); await foto('corredor-alto');
    await ir('entra al dormitorio', [[-0.8, -1.2], [-0.75, -0.29], [-2.2, -0.25]]);
    await page.waitForTimeout(2500); await foto('dormitorio');
    // la vista de arriba, adentro: la casa se abre
    await page.evaluate(() => window.__gye.setView(false));
    await waitFor(page, () => window.__gye.lowView === 0, 90000); await page.waitForTimeout(tel ? 5000 : 9000);
    const corte = () => page.evaluate(() => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_sauces9'); return +(c.corte - c.y).toFixed(2); });
    const v2 = await corte(); check(size, 'desde arriba se ve el dormitorio (se corta el techo)', v2 > 4.4 && v2 < 5.1, String(v2)); await foto('arriba-dormitorio');
    await pon(-2, -1.3, 0); await page.waitForTimeout(tel ? 6000 : 9000);
    const v3 = await corte(); check(size, 'desde arriba se ve la sala', v3 > 1.9 && v3 < 2.5, String(v3)); await foto('arriba-sala');
    await page.evaluate(() => window.__gye.setView(true)); await waitFor(page, () => window.__gye.lowView > 0.99, 90000);
    const f = await ir('sale a la Peatonal 3A por la puertecita', [[-2.7, -1.43], [-4.2, -1.43], [-7.6, -1.43], [-9.3, -1.43], [-10.6, -1.6]]);
    await page.waitForTimeout(6000);
    const z1 = await page.evaluate(() => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_sauces9'), y = window.__gye.interior.yo; return { adentro: y.adentro, corte: c.corte, abiertas: c.puertas.filter((p) => p.k > 0.05).length }; });
    check(size, 'afuera, todo vuelve a su sitio y las puertas se cierran', !f.adentro && !z1.adentro && z1.corte > 1e4 && z1.abiertas === 0, JSON.stringify(z1)); await foto('de-vuelta');
    // el muro de la peatonal detiene
    await pon(4, 5.6); await page.waitForTimeout(500);
    await ir('camina por la peatonal hacia la UPC', [[7, 6], [14, 6.6], [20, 6.6]], 400000); // 25 m: sin tarjeta gráfica, en computadora va a uno o dos cuadros por segundo
    await page.waitForTimeout(1500); await foto('peatonal-upc');
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 6).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
