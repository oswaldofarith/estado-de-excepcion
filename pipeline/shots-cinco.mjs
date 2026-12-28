// Los cinco cambios juntos (carros con textura, brazos y salto del protagonista, subir a los vehículos, los siete peatones
// nuevos y todos apoyados en el piso), en un Chromium sin pantalla, en computadora y en teléfono:
// - gente: los siete parados, caminando, noqueados y atropellados en la vereda y sobre el bordillo, con el protagonista al lado
// - carro: la calle con el Deepal, la Tahoe y la gente; sube con el botón, maneja y se baja
// - salto: corre y salta con el botón de cada aparato, cuadro por cuadro
// - fluidez: lo que tarda cada cuadro en el mismo lugar, contra la versión publicada, por turnos
// Uso: BASE=http://localhost:4173/ ANTES=http://localhost:4174/ node pipeline/shots-cinco.mjs capturas <pc|tel>
import { chromium } from 'playwright';
import fs from 'node:fs';
import { inPage } from './piso-pagina.mjs';

const out = process.argv[2] || 'capturas', size = process.argv[3] || 'pc', tel = size === 'tel';
fs.mkdirSync(out, { recursive: true });
const NUEVO = process.env.BASE || 'http://localhost:4173/', ANTES = process.env.ANTES;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0; const report = [];
const check = (name, ok, extra = '') => { if (!ok) fails++; const s = `${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`; console.log(s); report.push(s); return ok; };
const guarda = (name, u) => fs.writeFileSync(`${out}/${size}-${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
const espera = (page, fn, ms = 60000, arg = null) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const errors = [];
async function abre(base, q, chico = false) { // chico: ventana pequeña, para que entren muchos cuadros al medir
  const ctx = await browser.newContext(chico ? { viewport: tel ? { width: 390, height: 844 } : { width: 640, height: 400 }, deviceScaleFactor: 1, ...(tel ? { isMobile: true, hasTouch: true } : {}) } : tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  if (base === NUEVO) { page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); }
  await page.goto(base + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(2500);
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: `${out}/${size}-${name}.png`, timeout: 90000 }).catch((e) => console.log('sin captura', name, String(e).split('\n')[0]));

// ---------- los siete peatones nuevos y el protagonista, en la vereda ----------
{
  const { ctx, page } = await abre(NUEVO, '?hora=16');
  await page.evaluate(inPage);
  await espera(page, () => window.__gye.world.pending === 0 && window.__gye.traffic.peds.length > 12);
  const IDS = ['hincha-barcelona', 'hincha-emelec', 'senora-vestido', 'hombre-afroecuatoriano', 'hombre-mayor-guayabera', 'mujer-curvilinea', 'nino-7-anos'];
  check('se bajan los siete peatones', await espera(page, (ids) => ids.map((i) => window.__gye.traffic.p3d.baja(i)).every(Boolean), 90000, IDS));
  await page.evaluate(() => window.__rapido(true));
  await page.waitForTimeout(4000);
  const B = await page.evaluate(() => window.__bordillo());
  if (check('hay un bordillo despejado', !!B)) {
    await page.evaluate((B) => { const P = window.__gye.player; P.pos.x = B.x - Math.cos(B.a) * 6; P.pos.z = B.z - Math.sin(B.a) * 6; P.heading = B.a; }, B);
    await page.waitForTimeout(2500);
    const n = await page.evaluate(([B, ids]) => {
      const T = window.__gye.traffic, S = T.p3d, ux = Math.cos(B.a), uz = Math.sin(B.a);
      const lib = T.peds.filter((p) => !p.down && !p.dog && !p.nino && !p.story && p.h && p.h.i >= 0).slice(0, 7);
      for (const p of T.peds) if (p.h.m3 && p.h.m3.quita && !p.nino) { p.h.m3.quita(); p.h.m3 = null; p.h.id3 = null; }
      window.__siete = lib.map((p, i) => { p.h.act = null; const v = S.viste(p.h, ids[i]); return [p, v]; });
      window.__pone = (modo, s, sep, giro = 0) => window.__siete.forEach(([p], i) => {
        const t = (i - 3) * sep, k = modo === 'mezcla' ? ['parado', 'camina'][i % 2] : modo;
        p.h.fx = null; p.fi = null; p.__fijo = { x: B.x + ux * s - uz * t, z: B.z + uz * s + ux * t, hd: B.a + Math.PI + giro + (i % 3 - 1) * 0.25, modo: k };
      });
      return window.__siete.filter((q) => q[1]).length;
    }, [B, IDS]);
    check('los siete puestos en la vereda', n === 7, `${n}`);
    const v = B.a + Math.PI, foto = async (name, s, dist, alto, mira, fov) => { try { guarda(name, await page.evaluate((a) => window.__foto(...a), [B.x + Math.cos(B.a) * s, B.z + Math.sin(B.a) * s, v, dist, alto, mira, fov, 1500, 750])); } catch (e) { check(`foto ${name}`, false, String(e).split('\n')[0]); } };
    // el protagonista, al final de la fila
    await page.evaluate((B) => { const P = window.__gye.player, t = 4.6; P.pos.x = B.x + Math.cos(B.a) * 0.9 - Math.sin(B.a) * t; P.pos.z = B.z + Math.sin(B.a) * 0.9 + Math.cos(B.a) * t; P.heading = B.a + Math.PI; }, B);
    for (const [modo, name, s, sep, giro, d, al, mi] of [['mezcla', 'siete-en-la-vereda', 0.8, 1.15, 0, 8.5, 1.9, 0.9], ['noqueado', 'siete-noqueados', 0.9, 2.1, Math.PI / 2, 12, 4.2, 0.2], ['atropellado', 'siete-atropellados', 0.9, 2.1, Math.PI / 2, 12, 4.2, 0.2], ['atropellado', 'siete-en-el-bordillo', -0.1, 1.5, 0, 10, 3.2, 0.2]]) {
      await page.evaluate((a) => window.__pone(...a), [modo, s, sep, giro]);
      await page.waitForTimeout(5000);
      await foto(name, s, d, al, mi, 40);
      if (modo === 'atropellado') await foto(name + '-bajo', s, 6, 0.7, 0.25, 44);
    }
  }
  await page.evaluate(() => { for (const [p] of window.__siete || []) p.__fijo = null; window.__rapido(false); });
  await ctx.close();
}
// ---------- el Deepal, la Tahoe y el botón de subir; y el salto corriendo ----------
{
  const { ctx, page } = await abre(NUEVO, '?en=seminario&hora=11&vista=baja');
  await page.evaluate(() => { window.__gye.setView(true); });
  await page.waitForTimeout(8000);
  await page.evaluate(async () => {
    const g = window.__gye, c = g.ownCar, T = g.traffic, P = g.player, fx = Math.cos(c.heading), fz = Math.sin(c.heading);
    for (const v of [...T.vehicles]) if (v !== c && Math.hypot(v.pos.x - c.pos.x, v.pos.z - c.pos.z) < 30) T.removeVehicle(v);
    const t = new c.constructor(T.world, 'mis_tahoe', c.pos.x - fx * 8, c.pos.z - fz * 8, c.heading); t.driver = null; T.addVehicle(t);
    P.pos.x = c.pos.x - fx * 1.5 - fz * -2.6; P.pos.z = c.pos.z - fz * 1.5 + fx * -2.6; P.heading = c.heading; P.sync();
  });
  await page.waitForTimeout(6000);
  await shot(page, 'calle');
  const st = await page.evaluate(() => { const g = window.__gye, c = g.ownCar; return { n: c.t.model.name, cerca: !!g.player.near, b: (document.getElementById('btn-enter') || {}).textContent }; });
  check('al lado está el Deepal', st.n === 'Deepal S05' && st.cerca && (!tel || st.b === 'Subir'), JSON.stringify(st));
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  await espera(page, () => window.__gye.player.entering && window.__gye.player.entering.phase === 'board' && window.__gye.player.entering.bt > 0.5, 60000);
  await shot(page, 'sube');
  check('sube al Deepal con el botón', await espera(page, () => window.__gye.player.vehicle === window.__gye.ownCar, 60000));
  await page.waitForTimeout(1500); await shot(page, 'maneja');
  await page.waitForTimeout(1000);
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  check('se baja', await espera(page, () => !window.__gye.player.vehicle && window.__gye.player.mesh.visible && !window.__gye.player.mesh.userData.act, 90000));
  await shot(page, 'baja');
  // lejos del carro, corre y salta
  await page.evaluate(() => { const g = window.__gye, P = g.player, c = g.ownCar, fx = Math.cos(c.heading), fz = Math.sin(c.heading); for (const v of [...g.traffic.vehicles]) if (v !== c && Math.hypot(v.pos.x - c.pos.x, v.pos.z - c.pos.z) < 60) g.traffic.removeVehicle(v); P.pos.x = c.pos.x + fx * 7 + fz * 2.4; P.pos.z = c.pos.z + fz * 7 - fx * 2.4; P.heading = c.heading; P.sync(); });
  await page.waitForTimeout(1200);
  if (tel) {
    await page.evaluate(() => { const z = document.getElementById('stick-zone'), r = z.getBoundingClientRect(), x = r.left + 90, y = r.bottom - 110; z.setPointerCapture = () => {}; window.__palo = (t, dy) => z.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 21, pointerType: 'touch', clientX: x, clientY: y + dy })); window.__palo('pointerdown', 0); window.__palo('pointermove', -70); });
  } else { await page.keyboard.down('KeyW'); await page.keyboard.press('ShiftLeft'); }
  check('corre', await espera(page, () => window.__gye.player.speed > 5 && window.__gye.player.mesh.userData.run > 0.85 /* en la vista baja va a escala: 5,5 m/s */, 40000), await page.evaluate(() => `${window.__gye.player.speed.toFixed(1)} m/s`));
  // el botón de verdad salta; el juego se detiene apenas arranca el salto y se avanza a mano
  await page.evaluate(() => { const g = window.__gye, P = g.player, j = P.jump.bind(P); P.jump = () => { const r = j(), u = P.mesh.userData; if (u.act === 'jump') { window.__salto = { act: u.act, carrera: !!u.jr, v: P.speed }; g.options.isOpen = true; } return r; }; });
  // (con un carro de la calle al lado, ese mismo botón lo sube: se quitan los que hayan llegado y se prueba otra vez)
  for (let k = 0; k < 3 && !(await page.evaluate(() => window.__salto)); k++) {
    const al = await page.evaluate(() => { const g = window.__gye, P = g.player, n = P.near; for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar && Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) < 60) g.traffic.removeVehicle(v); return `${n ? 'carro al lado' : 'sin carro al lado'}, a ${Math.hypot(P.pos.x - g.ownCar.pos.x, P.pos.z - g.ownCar.pos.z).toFixed(0)} m del Deepal, ${P.speed.toFixed(1)} m/s, ${P.entering ? 'subiendo' : P.vehicle ? 'manejando' : 'a pie'}`; });
    if (k) { console.log(`     [${size}] otra vez el salto: ${al}`); await espera(page, () => window.__gye.player.speed > 5, 15000); }
    if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('Space');
    await espera(page, () => window.__salto, 12000);
  }
  const sj = await page.evaluate(() => window.__salto || null);
  check('salta corriendo con el botón', !!sj && sj.carrera, JSON.stringify(sj));
  if (sj) {
    const hoja = await page.evaluate(() => {
      const g = window.__gye, P = g.player, c = g.renderer.domElement, o = document.createElement('canvas'), x = o.getContext('2d'), w = 300, h = 340; o.width = w * 6; o.height = h * 2;
      for (let i = 0; i < 12; i++) {
        const cam = g.camera.clone(), a = P.heading + Math.PI / 2, y = P.mesh.position.y; cam.clearViewOffset(); cam.near = 0.2; cam.aspect = c.width / c.height;
        cam.fov = (2 * Math.atan(Math.tan((34 * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
        cam.position.set(P.pos.x + Math.cos(a) * 5, y + 1.2, P.pos.z + Math.sin(a) * 5); cam.up.set(0, 1, 0); cam.lookAt(P.pos.x, y + 0.85, P.pos.z); cam.updateMatrixWorld(true);
        g.renderer.render(g.scene, cam);
        const H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; x.drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, (i % 6) * w, Math.floor(i / 6) * h, w, h);
        for (let k = 0; k < 2; k++) P.update(1 / 30);
      }
      return o.toDataURL('image/jpeg', 0.9);
    });
    guarda('salta-corriendo', hoja);
    const s = await page.evaluate(() => { const p = window.__gye.player; window.__gye.options.isOpen = false; return { v: +p.speed.toFixed(1), run: +p.mesh.userData.run.toFixed(2) }; });
    check('sigue corriendo al caer', s.v > 5 && s.run > 0.8, JSON.stringify(s));
  }
  if (tel) await page.evaluate(() => window.__palo('pointerup', 0)); else await page.keyboard.up('KeyW');
  await ctx.close();
}
// ---------- la fluidez, contra la versión publicada ----------
if (ANTES) {
  const mide = async (base) => {
    const { ctx, page } = await abre(base, '?en=-300,900&hora=12&vista=baja', true);
    await espera(page, () => window.__gye.world.pending === 0 && window.__gye.traffic.peds.length > 10);
    await page.waitForTimeout(12000);
    const r = await page.evaluate(() => new Promise((res) => {
      const g = window.__gye, T = g.traffic, up = T.update, cu = [], a = []; let t = performance.now(), n0 = performance.now();
      T.update = function (...q) { const t0 = performance.now(), r = up.apply(this, q); cu.push(performance.now() - t0); return r; };
      const f = (now) => { a.push(now - t); t = now; if (now - n0 < 20000) requestAnimationFrame(f); else { T.update = up; const m = (l, q) => +l.sort((x, y) => x - y)[Math.floor(l.length * q)].toFixed(1); res({ cuadros: a.length, medio: m(a.slice(3), 0.5), peor: m(a.slice(3), 0.95), gente: m(cu, 0.5), personas: T.peds.length, carros: T.vehicles.length }); } };
      requestAnimationFrame(f);
    }));
    await ctx.close(); return r;
  };
  const A = [], N = [];
  for (const q of ['a', 'n', 'n', 'a', 'a', 'n']) { const r = await mide(q === 'a' ? ANTES : NUEVO); (q === 'a' ? A : N).push(r); console.log(q === 'a' ? 'antes ' : 'juntos', JSON.stringify(r)); }
  const med = (l, k) => l.map((r) => r[k]).sort((x, y) => x - y)[l.length >> 1];
  check('la fluidez es la de siempre', med(N, 'medio') / med(A, 'medio') < 1.15, `cuadro ${med(A, 'medio')} → ${med(N, 'medio')} ms, el peor 5 % ${med(A, 'peor')} → ${med(N, 'peor')} ms, mover gente y carros ${med(A, 'gente')} → ${med(N, 'gente')} ms`);
}
check('sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
fs.writeFileSync(`${out}/${size}-resumen.txt`, report.join('\n') + '\n');
await browser.close();
process.exit(fails ? 1 : 0);
