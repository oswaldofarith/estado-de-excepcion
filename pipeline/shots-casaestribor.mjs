// Capturas y recorrido de la casa de Estribor con interiores (src/casaestribor.js) en un Chromium sin pantalla, en
// computadora y teléfono: entra por ?en=casaoasis, revisa que se arme, la mira por fuera y por dentro de día y de noche,
// y la camina de verdad (teclas en computadora, joystick en el teléfono): de la calle a la sala, por el caracol a los
// dormitorios y al balcón, y del patio de vuelta a la calle.
// Uso (con el juego en http://localhost:4173/): SIZES=pc,tel PARTE=fotos|recorrido node pipeline/shots-casaestribor.mjs capturas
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

// en el marco del modelo (metros): x hacia el parque, z hacia la calle, y desde el patio. Vistas: desde → hacia
const FUERA = [
  ['frente', [3, 1.9, 17], [4.6, 3.4, -4]], ['esquina-parque', [20, 3.2, 10], [6, 3, -8]], ['ingreso', [9.2, 1.8, 3.6], [6.4, 2.2, -6]],
  ['lado-parque', [21, 3.4, -15], [6, 3, -15]], ['atras', [5.5, 3.4, -31.6], [4.6, 3, -18]], ['patio', [9.6, 2.4, -31], [3.4, 0.2, -27]],
  ['arriba', [21, 21, 11], [4.5, 1, -14]], ['garaje', [3, 1.7, 5], [3, 1.2, -3]],
];
const DENTRO = [
  ['sala', [8.6, 2.3, -22], [4.2, 1.2, -16]], ['cocina', [6, 2.2, -18.2], [2.4, 1.2, -15.4]], ['comedor', [5.6, 2.2, -19], [1.8, 1.1, -22.4]],
  ['escalera', [4.9, 2.3, -17.6], [7.3, 2.2, -14.8]], ['huespedes', [4.2, 2.2, -10.6], [1.6, 1.1, -13.4]], ['ingreso-adentro', [6.6, 2.2, -6.6], [6.6, 1.4, -14]],
  ['tv', [4.6, 5.5, -15.6], [1.6, 4.5, -12.6]], ['principal', [8.6, 5.5, -21.6], [3.4, 4.4, -18.6]], ['dormitorio-frente', [4.9, 5.5, -7.2], [5.7, 4.3, -3.2]],
];

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}

async function shot(page, [, f, t], fov = 62) {
  const data = await page.evaluate(([f, t, fov]) => {
    const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_estribor'), T = g.camera.constructor, cam = new T(fov, innerWidth / innerHeight, 0.08, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const P = (p) => { const [x, z] = c.W(p[0], p[2]); return [x, c.y + p[1], z]; };
    cam.position.set(...P(f)); cam.lookAt(...P(t));
    g.renderer.render(g.scene, cam); g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  }, [f, t, fov]);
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
  await page.goto(base + sep + 'en=casaoasis&hora=10' + (camina && !tel ? '&calidad=baja' : ''), // caminando, sin sombras: en la máquina de pruebas no hay tarjeta gráfica
    { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(3000);
  if (await closeTalk(page)) await page.waitForTimeout(800);
  const t0 = Date.now();
  const casaOk = await waitFor(page, () => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_estribor'); return c && c.lista && c.lejos; }, 90000);
  check(size, 'se arma la casa', casaOk, `en ${Math.round((Date.now() - t0) / 1000)} s`);
  if (!casaOk) { check(size, 'sin errores en la consola', false, errors.slice(0, 6).join(' | ')); await ctx.close(); continue; }
  const ini = await page.evaluate(() => { const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_estribor'), p = g.player.pos; return [c.X(p.x, p.z), c.Z(p.x, p.z)].map((v) => +v.toFixed(1)); });
  check(size, '?en=casaoasis empieza cerca, afuera de la casa', Math.hypot(ini[0] - 5, ini[1]) < 45 && !(ini[0] > -1.2 && ini[0] < 10.6 && ini[1] < 0 && ini[1] > -32), String(ini));
  // de pie en la vereda, delante del ingreso
  const pon = (x, z, h = 0) => page.evaluate(([x, z, h]) => {
    const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_estribor'), p = g.player, [wx, wz] = c.W(x, z);
    p.pos.x = wx; p.pos.z = wz; c.capa = h; c.piso_ = c.alto(x, z, h); p.speed = 0;
  }, [x, z, h]);
  await pon(8.4, 3.2);
  const cerca = await waitFor(page, () => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_estribor'); return c.cerca && c.cerca.visible && c.puertas.length === 13 && !c.lejos.visible; }, 90000);
  const que = await page.evaluate(() => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_estribor'); return { tri: c.geos && Object.values(c.geos).reduce((a, g) => a + g.index.count / 3, 0), lejos: c.lejos && c.lejos.children.reduce((a, m) => a + m.geometry.index.count / 3, 0), puertas: c.puertas.length }; });
  check(size, 'de cerca entra el modelo con interiores', cerca && (tel ? que.tri < 115000 : que.tri > 150000), JSON.stringify(que));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);

  if (PARTE !== 'recorrido') {
    const tomar = async (V, suf, cuales) => { for (const v of V) if (!cuales || cuales.includes(v[0])) fs.writeFileSync(`${out}/${size}-${v[0]}${suf}.jpg`, await shot(page, v, tel ? 78 : 62)); };
    await page.screenshot({ path: `${out}/${size}-juego-vereda.png` });
    await tomar(FUERA, '', tel ? ['frente', 'esquina-parque', 'arriba', 'atras'] : null);
    await tomar(DENTRO, '', tel ? ['sala', 'escalera', 'principal'] : null);
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(1500);
    await tomar(FUERA, '-noche', tel ? ['frente'] : ['frente', 'esquina-parque', 'atras', 'patio']);
    await tomar(DENTRO, '-noche', tel ? ['sala', 'principal'] : ['sala', 'comedor', 'escalera', 'principal']);
    await page.evaluate(() => window.__gye.daynight.skip(-10));
    // cuánto se dibuja: lejos, en la vereda y adentro
    const pinta = async (n, x, z) => {
      const r = await page.evaluate(([x, z]) => {
        const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_estribor'), T = g.camera.constructor, cam = new T(60, innerWidth / innerHeight, 0.3, 1500), [wx, wz] = c.W(x, z), [hx, hz] = c.W(5, -12);
        cam.position.set(wx, c.y + 2, wz); cam.lookAt(hx, c.y + 3, hz);
        const s = g.landmarks.north.sites.find((q) => q.key === 'ce-casaoasis'), i = g.renderer.info, ve = [c.cerca.visible, c.lejos.visible];
        const lejos = Math.hypot(x - 5, z + 12) > 90; c.cerca.visible = !lejos; c.lejos.visible = lejos;
        const cuenta = () => { i.autoReset = false; i.reset(); g.renderer.render(g.scene, cam); const q = [i.render.calls, i.render.triangles]; i.autoReset = true; return q; };
        const con = cuenta(); s.obj.visible = false; const sin = cuenta(); s.obj.visible = true; [c.cerca.visible, c.lejos.visible] = ve;
        return { llamadas: con[0] - sin[0], triangulos: con[1] - sin[1], escena: con };
      }, [x, z]);
      results.push({ size, name: 'dibujo ' + n, ok: true, extra: JSON.stringify(r) }); console.log(`     [${size}] ${n}: ${JSON.stringify(r)}`);
      return r;
    };
    const l = await pinta('a 110 m', 5, 98); await pinta('en la vereda', 5, 8);
    check(size, 'de lejos la casa pesa poco', l.triangulos < 45000 && l.llamadas < 12, `${l.triangulos} triángulos, ${l.llamadas} llamadas`);
  }

  if (PARTE !== 'fotos') {
    // el piloto: cada 30 ms pone rumbo al siguiente punto; camina el juego, con sus teclas o su joystick
    await page.evaluate((tel) => {
      const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_estribor'), P = (window.__piloto = { ruta: [], fijo: false, anda: false, traza: [] });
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
    const donde = () => page.evaluate(() => { const g = window.__gye, c = g.interior.casas.find((k) => k.K.f === 'casa_estribor'), y = g.interior.yo, p = g.player.pos; return { x: +c.X(p.x, p.z).toFixed(2), z: +c.Z(p.x, p.z).toFixed(2), h: +(y.piso - c.y).toFixed(2), adentro: y.adentro, techo: y.techo, k: g.gente.k, y: +(g.player.mesh.position.y - c.y).toFixed(2), libre: c.libre(c.X(p.x, p.z), c.Z(p.x, p.z)), cam: [+c.X(g.camera.position.x, g.camera.position.z).toFixed(2), +(g.camera.position.y - c.y).toFixed(2), +c.Z(g.camera.position.x, g.camera.position.z).toFixed(2)], tapada: c.voz(c.X(g.camera.position.x, g.camera.position.z), g.camera.position.y - c.y, c.Z(g.camera.position.x, g.camera.position.z)), visto: g.player.mesh.visible }; });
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
    await ir('entra caminando por la puerta principal', [[6.86, 0.26], [6.86, -4.14], [6.75, -7]]);
    let ai = null; for (let i = 0; i < 20 && !(ai && ai.visto); i++) { await page.waitForTimeout(800); ai = await donde(); }
    check(size, 'recién entrado, la cámara lo encuadra', ai.visto && !ai.tapada, JSON.stringify(ai.cam)); await foto('ingreso');
    const sala = await ir('sigue hasta la sala', [[6.67, -8.34], [5.33, -11.5], [5.53, -15.5], [5.9, -18.15]]);
    check(size, 'en la sala: bajo techo, en su piso y a tamaño real', sala.adentro && sala.techo && Math.abs(sala.h - 0.62) < 0.1 && Math.abs(sala.y - sala.h) < 0.15 && sala.k < 0.7);
    await page.waitForTimeout(2500); await foto('sala');
    const c1 = await donde();
    check(size, 'la cámara queda adentro, sin meterse en una pared, y se ve al protagonista', !c1.tapada && c1.visto && c1.cam[1] < 3.6 && c1.cam[1] > 0.7, JSON.stringify(c1.cam));
    // contra la pared del parque, sin soltar
    await page.evaluate(() => { const P = window.__piloto; P.ruta = [[14, -18.2]]; P.fijo = false; P.anda = true; });
    await page.waitForTimeout(7000);
    await page.evaluate(() => window.__piloto.para());
    const w1 = await donde(); check(size, 'la pared o los muebles lo detienen', w1.libre && w1.x < 9.9, JSON.stringify([w1.x, w1.z]));
    await pon(5.7, -17.88); await page.waitForTimeout(800);
    await ir('llega al pie de la escalera', [[5.78, -17.26], [5.85, -15.6], [6.22, -15.45]]);
    // la escalera: solo adelante, sin girar
    await page.evaluate(() => { const g = window.__gye, P = window.__piloto; P.ruta = [[6.25, -14.95], [6.3, -14.55]]; P.sigue = true; P.fijo = false; P.anda = true; });
    const medio = await waitFor(page, () => { const y = window.__gye.interior.yo, c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_estribor'); return y.piso - c.y > 1.9; }, 150000);
    const ae = await donde(); check(size, 'en el caracol se lo ve subir', ae.visto && !ae.tapada, JSON.stringify(ae));
    await foto('escalera');
    const arriba = medio && await waitFor(page, () => { const y = window.__gye.interior.yo, c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_estribor'); return y.piso - c.y > 3.8; }, 150000);
    await page.evaluate(() => { window.__piloto.sigue = false; window.__piloto.para(); });
    const a1 = await donde(); check(size, 'sube por el caracol solo con «adelante»', arriba && a1.libre, JSON.stringify(a1));
    await page.waitForTimeout(1200); await foto('corredor-alto');
    await pon(5.6, -16, 1); await page.waitForTimeout(500);
    await ir('llega al dormitorio principal', [[5.6, -17.4], [5.91, -18.6]]);
    await page.waitForTimeout(2500); await foto('principal');
    await ir('sale al balcón de atrás', [[6, -19], [6.74, -22.9]]);
    await page.waitForTimeout(2000); await foto('balcon');
    // la vista de arriba, adentro: la casa se abre
    await pon(5.91, -18.5, 1); await page.evaluate(() => window.__gye.setView(false));
    await waitFor(page, () => window.__gye.lowView === 0, 90000); await page.waitForTimeout(tel ? 5000 : 9000);
    const v2 = await page.evaluate(() => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_estribor'); return { corte: +(c.corte - c.y).toFixed(2), alto: +(window.__gye.camera.position.y - c.y).toFixed(1) }; });
    check(size, 'desde arriba se ve el dormitorio (se corta el techo)', v2.corte > 5.5 && v2.corte < 6.8 && v2.alto < 45, JSON.stringify(v2)); await foto('arriba-principal');
    await pon(5.9, -18.15, 0); await waitFor(page, () => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_estribor'); return c.corte - c.y < 3.3; }, 90000); await page.waitForTimeout(3000);
    const v3 = await page.evaluate(() => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_estribor'); return +(c.corte - c.y).toFixed(2); });
    check(size, 'desde arriba se ve la sala', v3 > 2.4 && v3 < 3.4, String(v3)); await foto('arriba-sala');
    await page.evaluate(() => window.__gye.daynight.skip(10)); await page.waitForTimeout(1500); await foto('arriba-sala-noche');
    await page.evaluate(() => window.__gye.setView(true)); await waitFor(page, () => window.__gye.lowView > 0.99, 90000); await page.waitForTimeout(2500); await foto('sala-noche');
    await page.evaluate(() => window.__gye.daynight.skip(-10));
    await ir('sale al patio', [[4.42, -18.36], [4.42, -22.76], [4.42, -26.6]]);
    await page.waitForTimeout(1500); await foto('patio');
    await pon(8.92, -10.67); await page.waitForTimeout(600);
    const f = await ir('vuelve a la calle', [[7.69, -8.25], [7.4, -6], [7.91, -4.09], [7.91, 0.31], [7.91, 3]]);
    await page.waitForTimeout(6000);
    const z1 = await page.evaluate(() => { const c = window.__gye.interior.casas.find((k) => k.K.f === 'casa_estribor'), y = window.__gye.interior.yo; return { adentro: y.adentro, corte: c.corte, abiertas: c.puertas.filter((p) => p.k > 0.05).length }; });
    check(size, 'afuera, todo vuelve a su sitio y las puertas se cierran', !f.adentro && !z1.adentro && z1.corte > 1e4 && z1.abiertas === 0, JSON.stringify(z1)); await foto('de-vuelta');
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 6).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
