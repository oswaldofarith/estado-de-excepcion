// El militar en 3D dentro del juego, en un Chromium sin pantalla (computadora y teléfono simulado): retratos, el Malecón, la Penitenciaría, una patrulla con
// su escuadra andando, el panel de administración, y cuánto cuesta dibujarlos.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-militar.mjs capturas pc|tel malecon|noche|carcel|panel
import { chromium } from 'playwright';
import fs from 'node:fs';
const [, , out = 'capturas', size = 'pc', parte = 'malecon'] = process.argv; fs.mkdirSync(out, { recursive: true });
const tel = size === 'tel', base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0; const report = {}; const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}-${parte}] ${n} ${x}`); };
const page = await (await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } })).newPage(); page.setDefaultTimeout(150000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e).split('\n')[0])); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
const guarda = (name, u) => u && fs.writeFileSync(`${out}/${size}-${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
const q = { malecon: 'en=bancodellitoral&hora=10', noche: 'en=bancodellitoral&hora=20.5', carcel: 'en=penitenciaria&hora=15', panel: 'admin&hora=11' }[parte];
await page.goto(`${base}?${q}&lluvia=no&calidad=${tel ? 'media' : 'alta'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 280000 });
const shot = (n) => page.screenshot({ path: `${out}/${size}-${n}.png`, timeout: 90000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0]));

if (parte === 'panel') {
  await page.waitForFunction(() => !document.getElementById('admin').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
  const toca = async (s) => { await page.evaluate((s) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, s); if (tel) await page.tap(s); else await page.click(s); await page.waitForTimeout(600); };
  await toca('#admin [data-tab="ped"]'); await toca('#admin [data-id="p3d:militar"] .txt');
  check('se ve en el panel', await page.waitForFunction(() => { const A = window.__gye.admin; return A.militares && A.militares.vistos === 1; }, null, { timeout: 40000 }).then(() => true, () => false));
  await page.waitForTimeout(1500); await shot('panel-guardia');
  await toca('#admin [data-tool="mil:sentado"]'); await page.waitForTimeout(1500); await shot('panel-sentado');
  check('se puede apagar', await page.evaluate(() => { const A = window.__gye.admin, it = A.items.find((i) => i.id === 'p3d:militar'); A.toggle(it); const o = !A.isOn(it); A.toggle(it); return o && A.isOn(it); }));
} else {
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(6000);
  check('bajan y se ven en 3D', await page.waitForFunction(() => window.__gye.militares.vistos > 0 && window.__gye.militares.mallas, null, { timeout: 90000 }).then(() => true, () => false), JSON.stringify(await page.evaluate(() => { const M = window.__gye.militares; return { vistos: M.vistos, cajas: M.enCajas, puestos: M.puestos.size }; })));
  await page.waitForTimeout(2500); await shot(parte + '-juego');
  await page.evaluate(() => {
    const g = window.__gye, S = g.militares, real = g.look.render.bind(g.look), d = g.daynight; d.update = () => d.apply(); window.__real = real; g.look.render = () => {};
    window.__toma = (x, y, z, lx, ly, lz, fov, w, h, solo = false) => { // una foto con cámara propia
      const cam = g.camera.clone(), R = g.renderer, c = R.domElement; cam.clearViewOffset(); cam.aspect = c.width / c.height; cam.near = 0.1; cam.far = 1500;
      cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
      cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(lx, ly, lz); cam.updateMatrixWorld(true);
      g.scene.updateMatrixWorld(); S.emite(1 / 30, cam); const pv = g.player.mesh.visible; if (solo) g.player.mesh.visible = false;
      const C = g.look.composer; if (!C) R.render(g.scene, cam); else { const ps = C.passes.filter((q) => q.camera === g.camera); ps.forEach((q) => { q.camera = cam; }); C.render(); ps.forEach((q) => { q.camera = g.camera; }); }
      g.player.mesh.visible = pv;
      const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; q.width = w; q.height = h; q.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h); return q.toDataURL('image/jpeg', 0.92);
    };
    // alrededor de un soldado: a0 desde dónde (0 de frente), a qué distancia
    window.__retrato = (s, a0, dist, alto, mira, fov, w, h) => { const e = s.matrixWorld.elements, a = Math.atan2(e[2], e[0]) + a0; return window.__toma(e[12] + Math.cos(a) * dist, e[13] + alto, e[14] + Math.sin(a) * dist, e[12], e[13] + mira, e[14], fov, w, h, true); };
    const P = g.player.pos; window.__sol = [...S.puestos.keys()].map((s) => [s, Math.hypot(s.matrixWorld.elements[12] - P.x, s.matrixWorld.elements[14] - P.z)]).sort((a, b) => a[1] - b[1]).map((q) => q[0]);
  });
  const n = await page.evaluate(() => window.__sol.filter((s) => s.pose === 'guardia').length); check('hay soldados de guardia', n >= (tel ? 2 : 4), n);
  const W = tel ? 780 : 1000, H = 1000;
  for (const [name, a, d, alto, mira, fov, w, h] of [['frente', 0.35, 3, 1.45, 0.92, 42, 640, H], ['lado', 1.45, 3, 1.4, 0.92, 42, 640, H], ['espalda', 2.75, 3, 1.5, 0.92, 42, 640, H], ['cerca', 0.3, 1.5, 1.45, 1.28, 38, W, H]])
    guarda(`${parte}-${name}`, await page.evaluate((o) => window.__retrato(window.__sol.find((s) => s.pose === 'guardia'), ...o), [a, d, alto, mira, fov, w, h]));
  if (parte !== 'carcel') for (const [name, u, v, y, u2, v2] of [['cierre', -4, 1.5, 1.9, 6, -5.5], ['vereda', 21, -1, 2.2, 28, -10], ['general', -12, 3, 3.4, 18, -6]])
    guarda(`${parte}-${name}`, await page.evaluate(([u, v, y, u2, v2]) => { const C = window.__gye.landmarks.north.custodia, [x, z] = C.P(u, v), [a, b] = C.P(u2, v2), g = window.__gye.suelo.groundY(x, z); return window.__toma(x, g + y, z, a, g + 1.1, b, 50, 1440, 810); }, [u, v, y, u2, v2]));
  else guarda('carcel-porton', await page.evaluate(() => { const s = window.__sol.find((q) => q.pose === 'guardia'); return window.__retrato(s, 0.7, 9, 2.4, 1.4, 50, 1440, 810); }));
  // la patrulla militar con su escuadra, andando
  if (parte === 'malecon' || parte === 'noche') {
    const v = await page.evaluate(async () => {
      const g = window.__gye, P = g.police; let c = null; for (let k = 0; k < 60 && !c; k++) c = P.spawnPatrol(g.player.pos.x, g.player.pos.z, 'cruise', 'mil'); if (!c) return null; window.__c = c;
      await new Promise((r) => setTimeout(r, 2500)); return { v: c.absSpeed, soldados: c.squad.children.length };
    });
    check('sale la patrulla con cuatro soldados', v && v.soldados === 4, JSON.stringify(v));
    if (v) for (const [name, a, d, y] of [['patrulla-lado', 1.15, 6.5, 2.6], ['patrulla-atras', 2.6, 6.5, 2.9], ['patrulla-cerca', 1.75, 3.6, 2.5]])
      guarda(`${parte}-${name}`, await page.evaluate(([a, d, y]) => { const c = window.__c, t = c.heading + a, p = c.mesh.position; return window.__toma(p.x + Math.cos(t) * d, p.y + y, p.z + Math.sin(t) * d, p.x - Math.cos(c.heading) * 1.2, p.y + 1.35, p.z - Math.sin(c.heading) * 1.2, 45, 1200, 800); }, [a, d, y]));
  }
  // lo que cuestan: el mismo cuadro con ellos y sin ellos
  report.costo = await page.evaluate(() => {
    const g = window.__gye, S = g.militares, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4), e = window.__sol[0].matrixWorld.elements, cam = g.camera.clone();
    cam.clearViewOffset(); cam.position.set(e[12] + 9, e[13] + 3, e[14] + 9); cam.lookAt(e[12], e[13] + 1, e[14]); cam.updateMatrixWorld(true);
    const mide = (on) => { const real = S.puestos; g.scene.updateMatrixWorld(); if (!on) S.puestos = new Map(); S.emite(0, cam); let t = 0, info; const n = 5; for (let k = 0; k < n + 1; k++) { const a = performance.now(); R.info.autoReset = false; R.info.reset(); R.render(g.scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (k) t += performance.now() - a; info = { llamadas: R.info.render.calls, tri: R.info.render.triangles }; } R.info.autoReset = true; S.puestos = real; return { ms: Math.round(t / n), ...info }; };
    const con = mide(true), vistos = S.vistos + S.enCajas, sin = mide(false); return { con, sin, vistos };
  });
  const c = report.costo; check('no pesan', c.vistos > 0 && c.con.llamadas - c.sin.llamadas <= 8 && c.con.ms < c.sin.ms * 1.3 + 25, JSON.stringify(c));
}
check('sin errores', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${out}/resumen-${size}-${parte}.json`, JSON.stringify(report, null, 1)); await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien'); process.exit(fails ? 1 : 0);
