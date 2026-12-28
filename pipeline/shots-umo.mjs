// El policía de la UMO en 3D dentro del juego, en un Chromium sin pantalla (computadora y teléfono simulado): retratos como los de la lámina en su cuartel
// de Durán, el cordón de la alerta 4 de día y de noche, el panel de administración, y cuánto cuesta dibujarlos.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-umo.mjs capturas pc|tel cuartel|cordon|noche|panel
import { chromium } from 'playwright';
import fs from 'node:fs';
const [, , out = 'capturas', size = 'pc', parte = 'cuartel'] = process.argv; fs.mkdirSync(out, { recursive: true });
const tel = size === 'tel', base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0; const report = {}; const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}-${parte}] ${n} ${x}`); };
const page = await (await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } })).newPage(); page.setDefaultTimeout(150000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e).split('\n')[0])); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
const guarda = (name, u) => u && fs.writeFileSync(`${out}/${size}-${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
const q = { cuartel: 'en=umo&hora=10', cordon: 'en=bancodellitoral&hora=16', noche: 'en=bancodellitoral&hora=20.5', panel: 'admin&hora=11' }[parte];
await page.goto(`${base}?${q}&lluvia=no&calidad=${tel ? 'media' : 'alta'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 280000 });
const shot = (n) => page.screenshot({ path: `${out}/${size}-${n}.png`, timeout: 90000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0]));

if (parte === 'panel') {
  await page.waitForFunction(() => !document.getElementById('admin').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
  const toca = async (s) => { await page.evaluate((s) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, s); if (tel) await page.tap(s); else await page.click(s); await page.waitForTimeout(600); };
  await toca('#admin [data-tab="ped"]'); await toca('#admin [data-id="p3d:umo"] .txt');
  check('se ve en el panel', await page.waitForFunction(() => { const A = window.__gye.admin; return A.umos && A.umos.vistos === 1; }, null, { timeout: 40000 }).then(() => true, () => false));
  for (const p of ['guardia', 'descanso', 'firme', 'alerta', 'anda']) { await toca(`#admin [data-tool="umo:${p}"]`); await page.waitForTimeout(1200); await shot('panel-' + p); }
  check('se puede apagar', await page.evaluate(() => { const A = window.__gye.admin, it = A.items.find((i) => i.id === 'p3d:umo'); A.toggle(it); const o = !A.isOn(it); A.toggle(it); return o && A.isOn(it); }));
} else {
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(6000);
  if (parte !== 'cuartel') {
    // la policía ya te busca con alerta 4: el cordón cierra una calle más adelante
    const c = await page.evaluate(async () => {
      const g = window.__gye, P = g.police, K = P.cordon, p = g.player; P.bust = () => {}; P.crime(4, 'Prueba', p.pos.x, p.pos.z, true); P.level = 4;
      for (let k = 0; k < 240 && !K.sitio; k++) { K.espera = Math.min(K.espera, 0.1); P.level = 4; P.hidden = 0; await new Promise((r) => setTimeout(r, 250)); if (k % 20 === 19) p.heading += 1.1; }
      if (!K.sitio) return null; const s = K.sitio, d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
      window.__vivo = setInterval(() => { P.level = 4; P.hidden = 0; P.lastSeen.x = p.pos.x; }, 200); return { calle: s.calle, d: Math.round(d), n: K.officers.length };
    });
    check('sale el cordón', c && c.n >= 4, JSON.stringify(c)); report.cordon = c;
    if (c) {
      await page.evaluate(() => { const g = window.__gye, s = g.police.cordon.sitio, p = g.player; p.pos.x = s.x + s.ux * 13; p.pos.z = s.z + s.uz * 13; p.heading = Math.atan2(-s.uz, -s.ux); if (p.sync) p.sync(); });
      await page.waitForTimeout(6000);
    }
  }
  check('bajan y se ven en 3D', await page.waitForFunction(() => window.__gye.umos.vistos > 0 && window.__gye.umos.mallas, null, { timeout: 90000 }).then(() => true, () => false), JSON.stringify(await page.evaluate(() => { const M = window.__gye.umos; return { vistos: M.vistos, cajas: M.enCajas, puestos: M.puestos.size }; })));
  await page.waitForTimeout(2500); await shot(parte + '-juego');
  await page.keyboard.press('v'); await page.waitForTimeout(5000); await shot(parte + '-juego-baja'); // detrás del hombro
  await page.evaluate(() => {
    const g = window.__gye, S = g.umos, real = g.look.render.bind(g.look), d = g.daynight; d.update = () => d.apply(); window.__real = real; g.look.render = () => {};
    window.__toma = (x, y, z, lx, ly, lz, fov, w, h, solo = false) => { // una foto con cámara propia
      const cam = g.camera.clone(), R = g.renderer, c = R.domElement; cam.clearViewOffset(); cam.aspect = c.width / c.height; cam.near = 0.1; cam.far = 1500;
      cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
      cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(lx, ly, lz); cam.updateMatrixWorld(true);
      g.scene.updateMatrixWorld(); S.emite(1 / 30, cam); const pv = g.player.mesh.visible; if (solo) g.player.mesh.visible = false;
      const C = g.look.composer; if (!C) R.render(g.scene, cam); else { const ps = C.passes.filter((q) => q.camera === g.camera); ps.forEach((q) => { q.camera = cam; }); C.render(); ps.forEach((q) => { q.camera = g.camera; }); }
      g.player.mesh.visible = pv;
      const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; q.width = w; q.height = h; q.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h); return q.toDataURL('image/jpeg', 0.92);
    };
    // alrededor de un agente: a0 desde dónde (0 de frente), a qué distancia
    window.__retrato = (s, a0, dist, alto, mira, fov, w, h) => { const e = s.matrixWorld.elements, a = Math.atan2(e[2], e[0]) + a0; return window.__toma(e[12] + Math.cos(a) * dist, e[13] + alto, e[14] + Math.sin(a) * dist, e[12], e[13] + mira, e[14], fov, w, h, true); };
    const P = g.player.pos; window.__sol = [...S.puestos.keys()].map((s) => [s, Math.hypot(s.matrixWorld.elements[12] - P.x, s.matrixWorld.elements[14] - P.z)]).sort((a, b) => a[1] - b[1]).map((q) => q[0]);
  });
  const n = await page.evaluate(() => window.__sol.length); check('hay agentes', n >= 4, n);
  const W = tel ? 780 : 1000, H = 1000, foto = async (name, pose, o) => guarda(`${parte}-${name}`, await page.evaluate(([pose, o]) => { // uno de la formación, solo en el patio
    const s = (window.__uno ||= window.__sol.find((q) => q.pose === 'firme' && q.position.y > 0.01)), antes = s.pose; for (const q of window.__sol) q.visible = q === s; s.pose = pose; const u = window.__retrato(s, ...o); s.pose = antes; for (const q of window.__sol) q.visible = true; return u;
  }, [pose, o]));
  if (parte === 'cuartel') {
    // las mismas vistas de la lámina: los cuatro lados sin escudo y con él, y de cerca
    for (const [name, a] of [['frente', 0], ['izquierda', -Math.PI / 2], ['atras', Math.PI], ['derecha', Math.PI / 2]]) { await foto(name, 'firme', [a, 3, 1.2, 0.95, 40, 640, H]); await foto('escudo-' + name, 'guardia', [a + 0.12, 3.1, 1.25, 0.95, 42, 720, H]); }
    await foto('cerca', 'firme', [0.35, 1.35, 1.6, 1.42, 40, W, H]); await foto('cerca-atras', 'firme', [2.8, 1.5, 1.6, 1.35, 40, W, H]); await foto('cerca-escudo', 'guardia', [0.4, 1.9, 1.5, 1.2, 42, W, H]); await foto('descanso', 'descanso', [0.5, 3, 1.4, 0.95, 42, 720, H]);
    guarda('cuartel-formacion', await page.evaluate(() => window.__retrato(window.__sol.filter((s) => s.pose === 'descanso').sort((a, b) => a.id - b.id)[3], 0.55, 9, 2.6, 1, 50, 1440, 810)));
    guarda('cuartel-porton', await page.evaluate(() => { const s = window.__sol.find((q) => q.pose === 'guardia'); return window.__retrato(s, 0.5, 12, 2.6, 1.8, 55, 1440, 810); }));
  } else {
    const K = (u, v, y, u2, v2, y2, fov) => page.evaluate(([u, v, y, u2, v2, y2, fov]) => { const C = window.__gye.police.cordon, s = C.sitio, X = (u, v) => [s.x + s.ux * (u + C.avance) - s.uz * v, s.z + s.uz * (u + C.avance) + s.ux * v], [x, z] = X(u, v), [a, b] = X(u2, v2), g = window.__gye.suelo.groundY(x, z); return window.__toma(x, g + y, z, a, window.__gye.suelo.groundY(a, b) + y2, b, fov, 1440, 810, false); }, [u, v, y, u2, v2, y2, fov]);
    guarda(`${parte}-frente`, await K(9, 1, 1.9, 0, 0, 1.3, 50)); guarda(`${parte}-lado`, await K(3.4, -6.5, 2, 0, 1, 1.2, 55)); guarda(`${parte}-atras`, await K(-7, 2.5, 2.4, 2, -1, 1.2, 50)); guarda(`${parte}-lejos`, await K(26, 2, 4.5, 0, 0, 1.5, 45));
    // uno en el piso
    await page.evaluate(() => { const o = window.__gye.police.cordon.officers[1]; o.down = 60; }); await page.waitForTimeout(700); guarda(`${parte}-caido`, await page.evaluate(() => { const s = window.__gye.police.cordon.officers[1].mesh, e = s.matrixWorld.elements; return window.__toma(e[12] + 3, e[13] + 2.4, e[14] + 2.6, e[12], e[13] + 0.3, e[14], 48, 1200, 800, true); }));
  }
  // lo que cuestan: el mismo cuadro con ellos y sin ellos
  report.costo = await page.evaluate(() => {
    const g = window.__gye, S = g.umos, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4), e = window.__sol.find((s) => s.parent).matrixWorld.elements, cam = g.camera.clone();
    cam.clearViewOffset(); cam.position.set(e[12] + 9, e[13] + 3, e[14] + 9); cam.lookAt(e[12], e[13] + 1, e[14]); cam.updateMatrixWorld(true);
    const mide = (on) => { const real = S.puestos; g.scene.updateMatrixWorld(); if (!on) S.puestos = new Map(); S.emite(0, cam); let t = 0, info; const n = 5; for (let k = 0; k < n + 1; k++) { const a = performance.now(); R.info.autoReset = false; R.info.reset(); R.render(g.scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (k) t += performance.now() - a; info = { llamadas: R.info.render.calls, tri: R.info.render.triangles }; } R.info.autoReset = true; S.puestos = real; return { ms: Math.round(t / n), ...info }; };
    const con = mide(true), vistos = S.vistos + S.enCajas, sin = mide(false); return { con, sin, vistos };
  });
  const c = report.costo; check('no pesan', c.vistos > 0 && c.con.llamadas - c.sin.llamadas <= 12 && c.con.ms < c.sin.ms * 1.3 + 25, JSON.stringify(c));
}
check('sin errores', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${out}/resumen-${size}-${parte}.json`, JSON.stringify(report, null, 1)); await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien'); process.exit(fails ? 1 : 0);
