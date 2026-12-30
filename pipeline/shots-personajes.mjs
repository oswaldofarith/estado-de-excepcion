// Capturas y medidas de la gente con personajes 3D (conductores, clientes, heridos, comensales, relleno) y de las bancas, en Chromium
// sin pantalla. El juego avanza cuadro por cuadro con su propio bucle, como en shots-bajar.mjs.
// Uso (con el juego en BASE): node pipeline/shots-personajes.mjs <carpeta> <pc|tel> <parques|gente|autos|medir>
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas', tam = process.argv[3] || 'pc', parte = process.argv[4] || 'parques', tel = tam === 'tel';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/', marca = process.env.MARCA || '';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = []; let fallas = 0;
const check = (n, ok, extra = '') => { if (!ok) fallas++; const s = `${ok ? 'ok   ' : 'FALLA'} [${tam}] ${n} ${extra}`; res.push(s); console.log(s); };
const nota = (n, v) => { const s = `medida [${tam}] ${marca} ${n}: ${typeof v === 'string' ? v : JSON.stringify(v)}`; res.push(s); console.log(s); };

async function abre(q) {
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(300000); page.errores = [];
  page.on('pageerror', (e) => page.errores.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) page.errores.push(m.text() + ' ' + (m.location().url || '')); });
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), reloj = performance.now.bind(performance); let cola = [];
    window.__virt = false; window.__t = 0; window.__reloj = reloj;
    window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
    performance.now = () => (window.__virt && window.__t ? window.__t : reloj());
    window.__tick = (ms = 1000 / 30) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
    window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = reloj(); };
  });
  // la máquina de pruebas tiene 4 núcleos y el juego la tomaría por un equipo modesto
  if (!tel) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 8 }));
  await page.goto(`${base}?${q}${tel ? '&calidad=media' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null);
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(6000);
  await page.evaluate(() => window.__quieto());
  await page.evaluate(() => {
    const g = window.__gye, R = g.look.render.bind(g.look), el = g.renderer.domElement, H = (window.__H = {});
    window.__ver = false; g.look.render = (x) => { if (window.__ver) R(x); };
    g.damage.off = true; const d = g.daynight; d.update = () => d.apply();
    H.corre = async (seg, f) => { const n = Math.round(seg * 30); g.traffic.p3d.t0 = 0; for (let i = 0; i < n; i++) { window.__tick(); if (i % 20 === 19) await new Promise((r) => setTimeout(r, 5)); if (f && f(i / 30)) return i / 30; } return seg; };
    // foto con cámara propia: desde (x, y, z) hacia (a, b, c)
    H.foto = (p, l, fov = 42) => { const k = g.camera.clone(); k.near = 0.2; k.far = 900; k.fov = fov; k.aspect = el.width / el.height; k.up.set(0, 1, 0); k.position.set(...p); k.lookAt(...l); k.updateProjectionMatrix(); k.updateMatrixWorld(); g.traffic.p3d.emite(k); g.renderer.render(g.scene, k); return el.toDataURL('image/jpeg', 0.9); };
    // desde dónde se ve libre un punto: hacia el ángulo a, o lo más cerca de él
    H.desde = (x, z, a, r) => { let m = null; for (let i = 0; i < 12; i++) { const t = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35; let ok = true; for (let d = 0.8; d <= r; d += 0.5) if (g.world.blocked(x + Math.cos(t) * d, z + Math.sin(t) * d)) { ok = false; break; } if (ok) return t; } return m ?? a; };
  });
  return page;
}
const guarda = (n, url) => { if (url) fs.writeFileSync(`${out}/${tam}-${n}.jpg`, Buffer.from(url.split(',')[1], 'base64')); };
const pantalla = async (page, n) => { await page.evaluate(async () => { window.__ver = true; window.__tick(); window.__ver = false; }); guarda(n, await page.evaluate(() => { window.__ver = true; window.__tick(); const u = window.__gye.renderer.domElement.toDataURL('image/jpeg', 0.9); window.__ver = false; return u; })); };

if (parte === 'parques') for (const [n, q] of [['barrio', '-2190,-6368'], ['seminario', '39,336'], ['montalvo', '89,709'], ['rocafuerte', '212,58'], ['centenario', 'centenario'], ['malecon', 'malecon2000']]) {
  const page = await abre(`en=${q}&hora=11`);
  const r = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, T = g.traffic, B = T.bancas, P = g.player, out = { fotos: {} };
    if (!P.vehicle) { g.setView(true); } await H.corre(14);
    out.antes = B.stats();
    const lleno = () => B.cerca.filter((b) => b.quien.some((p) => p && (!p.ba || p.ba.st === 'en')));
    const mejor = (l) => l.map((b) => [b.quien.filter(Boolean).length * 12 - Math.hypot(b.x - P.pos.x, b.z - P.pos.z) * 0.3 + (b.nueva ? 4 : 0), b]).sort((a, b) => b[0] - a[0]).map((q) => q[1]);
    const L = mejor(lleno()); out.ocupadas = L.length;
    // se acerca para que salgan con su cuerpo 3D
    for (const [i, b] of L.slice(0, 3).entries()) {
      const m = B.frente(b), a = H.desde(b.x, b.z, m + 0.5, 6), y = B.piso(b);
      P.vehicle || (P.pos.x = b.x + Math.cos(a) * 7.5, P.pos.z = b.z + Math.sin(a) * 7.5); await H.corre(1.5);
      out.fotos['cerca' + i] = H.foto([b.x + Math.cos(a) * 4.6, y + 1.7, b.z + Math.sin(a) * 4.6], [b.x, y + 0.6, b.z]);
      if (!i) out.fotos.plaza = H.foto([b.x + Math.cos(a) * 15, y + 6, b.z + Math.sin(a) * 15], [b.x, y, b.z], 50);
      out['c3d' + i] = b.quien.filter(Boolean).map((p) => [p.h.m3 && p.h.m3.cuerpo.id, +(p.h.seatY - y).toFixed(2), b.nueva]);
    }
    // alguien que pasa y se sienta
    let quien = null; out.pasan = 0; const ya = new Set();
    await H.corre(70, () => { for (const p of B.van) if (p.ba && !ya.has(p)) { ya.add(p); out.pasan++; if (!quien) quien = p; } return quien && quien.ba && quien.ba.st === 'sienta'; });
    if (quien && quien.ba) { const b = quien.ba.b, a = H.desde(b.x, b.z, B.frente(b) + 0.9, 6), y = B.piso(b), f = () => H.foto([b.x + Math.cos(a) * 5, y + 1.8, b.z + Math.sin(a) * 5], [b.x, y + 0.6, b.z]); out.fotos.sienta1 = f(); await H.corre(0.75); out.fotos.sienta2 = f(); await H.corre(1.2); out.fotos.sienta3 = f(); }
    out.despues = B.stats();
    // banca por banca: que nada la atraviese un carro ni quede en la calzada
    return out;
  });
  for (const k in r.fotos) guarda(`${n}-${k}`, r.fotos[k]); delete r.fotos;
  await pantalla(page, `${n}-juego`);
  await page.evaluate(async () => { window.__gye.setView(false); await window.__H.corre(3); }); await pantalla(page, `${n}-arriba`);
  nota(n, r); check(`${n}: hay bancas y gente sentada`, r.antes.bancas > 0 && r.ocupadas > 0); check(`${n}: sin errores`, !page.errores.length, page.errores.slice(0, 2).join(' | '));
  await page.context().close();
}
if (parte === 'gente') for (const [n, q] of [['cangrejal', 'cangrejales&hora=21'], ['circo', 'circo&hora=17'], ['consulado', '-6225,-140&hora=10'], ['registro', 'registrocivil&hora=10'], ['terminal', 'terminal&hora=11']]) {
  const page = await abre(`en=${q}`);
  const r = await page.evaluate(async (n) => {
    const g = window.__gye, H = window.__H, T = g.traffic, P = g.player, C = g.cangrejales, out = { fotos: {} };
    g.setView(true); await H.corre(8);
    const l = () => (n === 'cangrejal' ? [...C.vivos.values()].map((v) => v.h || v).filter((h) => h.lp && h.seatY != null).map((h) => ({ x: h.lp[0], y: h.lp[1], z: h.lp[2], h })) : T.fija.on.filter((s) => s.h).map((s) => ({ x: s.x, y: s.y, z: s.z, h: s.h })));
    let L = l(); out.hay = L.length; out.yo = [Math.round(P.pos.x), Math.round(P.pos.z)]; out.sitios = g.landmarks.north.sites.filter((q) => q.obj && Math.hypot(q.x - P.pos.x, q.z - P.pos.z) < q.r + 60).map((q) => q.key); if (n === 'consulado' && !P.vehicle) { P.pos.x = -6212; P.pos.z = -140; } for (let i = 0; i < 6 && !L.length; i++) { await H.corre(2); L = l(); } out.espera = L.length; if (!L.length) { out.fija = T.fija.stats(P.pos.x, P.pos.z); return out; }
    // el grupo más nutrido de cerca
    const v = (a) => L.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 6).length, c = L.map((a) => [v(a) - Math.hypot(a.x - P.pos.x, a.z - P.pos.z) * 0.05, a]).sort((a, b) => b[0] - a[0])[0][1];
    for (let i = 0; i < 12; i++) { const t = i * 0.52; if (!g.world.blocked(c.x + Math.cos(t) * 9, c.z + Math.sin(t) * 9)) { if (!P.vehicle) { P.pos.x = c.x + Math.cos(t) * 9; P.pos.z = c.z + Math.sin(t) * 9; } break; } }
    await H.corre(3); L = l(); out.cuerpos3d = L.filter((q) => q.h.m3).length; out.multitud = T.crowd.n;
    for (let i = 0; i < 4; i++) { const a = H.desde(c.x, c.z, i * 1.57, 7); out.fotos['v' + i] = H.foto([c.x + Math.cos(a) * 6.5, c.y + 2.3, c.z + Math.sin(a) * 6.5], [c.x, c.y + 0.8, c.z], 50); }
    return out;
  }, n);
  for (const k in r.fotos) guarda(`${n}-${k}`, r.fotos[k]); delete r.fotos;
  await pantalla(page, `${n}-juego`); nota(n, r); check(`${n}: sale gente con cuerpo 3D`, (r.hay || r.espera) > 0 && r.cuerpos3d > 0); check(`${n}: sin errores`, !page.errores.length, page.errores.slice(0, 2).join(' | '));
  await page.context().close();
}
if (parte === 'autos') {
  const page = await abre('en=53,-565&hora=10');
  const r = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, T = g.traffic, P = g.player, V = g.ownCar.constructor, out = { fotos: {}, ids: {} };
    T.maxCars = 0; T.life.spawnAny = () => {}; g.setView(true); await H.corre(2);
    const tipos = Object.keys(g.CAR_TYPES), taxi = tipos.find((k) => /taxi/.test(k)), h = Math.atan2(115, -29);
    const toma = async (tipo, k) => {
      for (const q of [...g.carjack.list]) g.carjack.remove(q);
      for (const v of [...T.vehicles]) if (v !== g.ownCar) T.removeVehicle(v); P.vehicle = null; P.entering = null; P.mesh.visible = true;
      const v = new V(g.world, tipo, 53, -565, h); T.addVehicle(v); v.driver = 'ai'; v.keep = true; v.pilot = () => true; v.ai = { edge: {}, stuck: 0 }; v.sync();
      const c = Math.cos(h), s = Math.sin(h), at = (a, b) => [v.pos.x + a * c - b * s, v.pos.z + a * s + b * c]; const [x, z] = at(0.3, -v.t.W / 2 - 1.2);
      P.pos.x = x; P.pos.z = z; P.heading = Math.atan2(v.pos.z - z, v.pos.x - x); P.speed = 0; await H.corre(0.2); P.near = v; P.toggleCar(true);
      let q = null; const f = (n) => { const o = q ? q.pos : { x, z }; const [px, pz] = at(2.6, -5.6); out.fotos[`${k}-${n}`] = H.foto([px, v.y + 2.1, pz], [o.x * 0.7 + v.pos.x * 0.3, v.y + 0.75, o.z * 0.7 + v.pos.z * 0.3]); };
      for (let i = 0; i < 8; i++) { await H.corre(0.45); q = q || g.carjack.list[0]; if (i > 0) f(i); if (q) out.ids[k] = q.h && q.h.m3 && q.h.m3.cuerpo.id; }
    };
    if (taxi) await toma(taxi, 'taxi'); out.taxi = taxi;
    for (const [k, re] of [['auto', /^m_kia_rio/], ['moto', /moto|mototaxi/]]) { const t = tipos.find((q) => re.test(q)); if (t && k !== 'moto') await toma(t, k); }
    for (const q of [...g.carjack.list]) g.carjack.remove(q); for (const v of [...T.vehicles]) if (v !== g.ownCar) T.removeVehicle(v); P.vehicle = null; P.mesh.visible = true;
    // pasajeros y heridos, en la vereda
    const J = g.jobs, e = J.people.length, a0 = h + Math.PI / 2, sx = 53 + Math.cos(a0) * 7, sz = -565 + Math.sin(a0) * 7; P.pos.x = sx - Math.cos(a0) * 9; P.pos.z = sz - Math.sin(a0) * 9;
    for (const [k, lying, hail] of [['pasajero', false, true], ['herido', true, false]]) {
      const l = [0, 1, 2].map((i) => J.addPerson(sx + Math.cos(h) * (i - 1) * 2.2, sz + Math.sin(h) * (i - 1) * 2.2, a0 + Math.PI, lying, hail));
      for (let i = 0; i < 60; i++) { for (const p of l) J.posaPersona(p, 1 / 30); window.__tick(); }
      out.ids[k] = l.map((p) => p.h && p.h.m3 && p.h.m3.cuerpo.id); const p = l[1], y = p.h && p.h.lp ? p.h.lp[1] : 0;
      out.fotos[k] = H.foto([p.x - Math.cos(a0) * 5.5, y + (lying ? 2.6 : 1.6), p.z - Math.sin(a0) * 5.5], [p.x, y + (lying ? 0.2 : 0.8), p.z]); for (const q of l) J.removePerson(q);
    }
    return out;
  });
  for (const k in r.fotos) guarda(k, r.fotos[k]); delete r.fotos;
  nota('autos', r); check('el taxista, de guayabera', !r.taxi || /guayabera/.test(r.ids.taxi || ''), r.ids.taxi); check('el otro conductor, no', !!r.ids.auto && !/guayabera/.test(r.ids.auto), r.ids.auto);
  check('sin errores', !page.errores.length, page.errores.slice(0, 2).join(' | ')); await page.context().close();
}
// quien maneja cada carro con modelo propio, bajándose: por su puerta, a su altura y sin atravesar la carrocería
if (parte === 'carros') {
  const page = await abre('en=53,-565&hora=10');
  const tipos = await page.evaluate(() => { const g = window.__gye, T = g.traffic; T.maxCars = 0; T.life.spawnAny = () => {}; g.setView(true); return Object.keys(g.CAR_TYPES).filter((k) => /yuan|tiggo_2|aveo|spark|vitara|duster|logan|forsa|hilux|escarabajo/.test(k)); });
  check('hay carros que probar', tipos.length > 0, tipos.join());
  for (const k of tipos) {
    const r = await page.evaluate(async (k) => {
      const g = window.__gye, H = window.__H, T = g.traffic, P = g.player, V = g.ownCar.constructor, h = Math.atan2(115, -29), out = { fotos: {} };
      for (const q of [...g.carjack.list]) g.carjack.remove(q);
      for (const v of [...T.vehicles]) if (v !== g.ownCar) T.removeVehicle(v); P.vehicle = null; P.entering = null; P.mesh.visible = false; P.pos.x = 53 + 9; P.pos.z = -565 - 9;
      const v = new V(g.world, k, 53, -565, h); T.addVehicle(v); v.driver = 'ai'; v.keep = true; v.pilot = () => true; v.ai = { edge: {}, stuck: 0 }; v.sync();
      for (let i = 0; i < 25; i++) { await H.corre(0.2); await new Promise((r) => setTimeout(r, 60)); }
      const c = Math.cos(h), s = Math.sin(h), at = (a, b) => [v.pos.x + a * c - b * s, v.pos.z + a * s + b * c], [px, pz] = at(2.4, -5.2);
      const f = (n) => (out.fotos[k + '-' + n] = H.foto([px, v.y + 1.9, pz], [v.pos.x + s * 0.8, v.y + 0.8, v.pos.z - c * 0.8], 46));
      f('antes'); const q = g.carjack.eject(v, P); let antes = 0;
      for (const [n, t] of [['sale1', 0.12], ['sale2', 0.35], ['sale3', 0.62], ['sale4', 1.1]]) { await H.corre(t - antes); antes = t; if (n === 'sale3') { const dx = q.pos.x - v.pos.x, dz = q.pos.z - v.pos.z; out.lado = +(Math.abs(-dx * s + dz * c) - v.t.W / 2).toFixed(2); out.largo = +(dx * c + dz * s).toFixed(2); } f(n); }
      out.id = q.h && q.h.m3 && q.h.m3.cuerpo.id; out.L = v.t.L; out.taxi = !!v.t.taxi; return out;
    }, k);
    for (const n in r.fotos) guarda(n, r.fotos[n]); delete r.fotos;
    nota(k, r); check(`${k}: se baja al lado de su puerta`, r.lado > 0.15 && r.lado < 3 && Math.abs(r.largo) < r.L / 2 + 0.6, `${r.lado} ${r.largo}`); check(`${k}: ${r.taxi ? 'taxista de guayabera' : 'no es de guayabera'}`, !!r.id && /guayabera/.test(r.id) === r.taxi, r.id);
  }
  check('sin errores', !page.errores.length, page.errores.slice(0, 2).join(' | ')); await page.context().close();
}
if (parte === 'medir') for (const [n, q] of [['cangrejales', 'cangrejales&hora=21'], ['seminario', '39,336&hora=11'], ['barrio', '-2190,-6368&hora=11'], ['circo', 'circo&hora=17']]) {
  const page = await abre(`en=${q}`);
  const r = await page.evaluate(async () => {
    const g = window.__gye, H = window.__H, T = g.traffic, C = g.cangrejales, now = window.__reloj; g.setView(true); await H.corre(12);
    let tt = 0, tc = 0, tot = 0, peor = 0; const U = T.update.bind(T), K = C.update.bind(C);
    T.update = (...a) => { const t = now(); U(...a); tt += now() - t; }; C.update = (...a) => { const t = now(); K(...a); tc += now() - t; };
    const n = 240, ms = []; for (let i = 0; i < n; i++) { const t = now(); window.__tick(); ms.push(now() - t); if (i % 20 === 19) await new Promise((r) => setTimeout(r, 5)); }
    ms.sort((a, b) => a - b); for (const m of ms) tot += m;
    window.__ver = true; g.renderer.info.autoReset = false; for (let i = 0; i < 4; i++) window.__tick(); g.renderer.info.reset(); const t = now(); for (let i = 0; i < 3; i++) window.__tick(); const di = (now() - t) / 3; // los primeros cuadros suben texturas: no cuentan
     const I = g.renderer.info; window.__ver = false;
    return { trafico: +(tt / n).toFixed(2), cangrejales: +(tc / n).toFixed(2), juego: +(tot / n).toFixed(2), p95: +ms[Math.floor(n * 0.95)].toFixed(1), dibujo: Math.round(di), llamadas: Math.round(I.render.calls / 3), triangulos: Math.round(I.render.triangles / 3), multitud: T.crowd.n, cuerpos: T.p3d.gente.length };
  });
  nota(n, r); if (page.errores.length) nota(n + ' errores', page.errores.slice(0, 2)); await page.context().close();
}
await browser.close();
fs.writeFileSync(`${out}/${tam}-${parte}${marca}.txt`, res.join('\n') + '\n'); if (fallas) process.exit(1);
