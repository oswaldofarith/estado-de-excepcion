// La gente apoyada en el piso, en un Chromium sin pantalla (computadora y teléfono), antes y después: Pelado Sambo y su amigo
// noqueados al borde de la calle (la captura de Oswaldo), y en la vereda del centro gente parada, caminando, atravesada en el
// bordillo, noqueada, atropellada y sentada. Se mide cada punto de cada cuerpo contra el piso dibujado, y cuánto tarda.
// Uso: BASE=http://localhost:4173/ ANTES=http://localhost:4174/ node pipeline/shots-piso.mjs capturas [pc|tel]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', solo = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const BASES = [['antes', process.env.ANTES], ['despues', process.env.BASE || 'http://localhost:4173/']].filter((b) => b[1]);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = async (page, name) => { try { await page.screenshot({ path: `${out}/${name}.png`, timeout: 90000 }); } catch (e) { console.log('sin captura', name, String(e).split('\n')[0]); } };
const guarda = (name, u) => fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));

const inPage = () => {
  const g = window.__gye, look = g.look, real = look.render.bind(look), S = g.suelo, cr = g.traffic.crowd;
  window.__rapido = (on) => { look.render = on ? () => {} : real; };
  const piso = (x, z) => S.groundY(x, z, S.heightAt(x, z) - 0.12); // hasta 30 cm sobre el terreno
  window.__piso = piso;
  // ---- cada punto de cada cuerpo cerca de ti contra el piso que tiene debajo
  const G = cr.body.geometry.attributes, P = G.position, B = G.aBone, W = G.aBW, BRAZO = new Set([4, 5, 6, 7]);
  const mideFigura = (h) => {
    const M = []; for (let j = 0; j < 14; j++) M.push(cr.boneMatrix(h.i, j).elements);
    let hunde = 0, brazo = 0, flota = 9;
    const en = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), w = W.getX(i), a = en(M[B.getX(i)], x, y, z), b = en(M[B.getY(i)], x, y, z);
      const X = a[0] + (b[0] - a[0]) * w, Y = a[1] + (b[1] - a[1]) * w, Z = a[2] + (b[2] - a[2]) * w, d = Y - piso(X, Z);
      if (BRAZO.has(w > 0.5 ? B.getY(i) : B.getX(i))) brazo = Math.max(brazo, -d); else hunde = Math.max(hunde, -d);
      flota = Math.min(flota, d);
    }
    return [hunde, brazo, Math.max(0, flota)];
  };
  const mide3d = (m) => {
    let q = m; while (q.parent && q.parent !== g.scene) q = q.parent; q.updateMatrixWorld(true); if (m.skeleton) m.skeleton.update();
    const v = m.position.clone(), n = m.geometry.attributes.position.count; let hunde = 0, flota = 9;
    for (let i = 0; i < n; i += n > 9000 ? 2 : 1) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const d = v.y - piso(v.x, v.z); hunde = Math.max(hunde, -d); flota = Math.min(flota, d); }
    return [hunde, 0, Math.max(0, flota)];
  };
  const r3 = (a) => a.map((v) => +(v * 100).toFixed(1));
  window.__mideFigura = (h) => r3(h.m3 ? mide3d(h.m3.mesh) : mideFigura(h));
  // todos los que hay cerca: la multitud y los modelos 3D
  window.__todos = (cx, cz, R = 22) => {
    const o = { n: 0, hunde: 0, flota: 0, malos: [], modelos: [] };
    for (const h of cr.owners) {
      if (!h || h.m3 || !h.lp || h.seatY != null) continue;
      const m = cr.boneMatrix(h.i, 0).elements; if (Math.hypot(m[0], m[1], m[2]) < 0.5) continue;
      if (Math.hypot(m[12] - cx, m[14] - cz) > R || Math.abs(h.lp[1] - S.heightAt(h.lp[0], h.lp[2])) > 0.3) continue;
      const q = r3(mideFigura(h)); o.n++; o.hunde = Math.max(o.hunde, q[0]); o.flota = Math.max(o.flota, q[2]);
      if (q[0] > 9 || q[2] > 14) o.malos.push([...q, h.act, h.up || 0, +h.lp[1].toFixed(2), +h.lp[0].toFixed(1), +h.lp[2].toFixed(1)].join(' '));
    }
    g.scene.traverse((m) => { if (!m.isSkinnedMesh) return; for (let q = m; q; q = q.parent) if (!q.visible) return; const e = m.matrixWorld.elements; if (Math.hypot(e[12] - cx, e[14] - cz) > R) return; let u = ''; for (let q = m; q && !u; q = q.parent) u = Object.keys(q.userData).filter((k) => q.userData[k] === true).join('/') || q.name; o.modelos.push(`${u || 'protagonista'}: ${r3(mide3d(m)).join(' ')}`); });
    return o;
  };
  // ---- la esquina entera, metro a metro: la misma persona parada en cada punto
  window.__barrido = (cx, cz, R, paso) => {
    const o = { n: 0, hunde: 0, flota: 0, malos: [] }, h = cr.owners.find((k) => k && !k.m3 && k.lp && k.seatY == null && Math.hypot(k.lp[0] - cx, k.lp[2] - cz) < 25);
    if (!h) return o;
    const lp = [...h.lp], up = h.up, act = h.act; h.up = 0; h.act = 'talk';
    for (let x = cx - R; x <= cx + R; x += paso) for (let z = cz - R; z <= cz + R; z += paso) {
      if (g.world.blocked(x, z, 0.35)) continue;
      const y = S.heightAt(x, z), hd = (o.n * 2.4) % 6.283;
      h.an = null; for (let k = 0; k < 3; k++) cr.pose(h, x, y, z, hd, 0, 0, 0, 0);
      const q = r3(mideFigura(h)); o.n++; o.hunde = Math.max(o.hunde, q[0]); o.flota = Math.max(o.flota, q[2]);
      if (q[0] > 9 || q[2] > 9) { const A = h.an || {}; o.malos.push([...q, x.toFixed(2), z.toFixed(2), hd.toFixed(1), 'py', ...[A.py, ...(A.pf || []), ...(A.pd || [])].map((v) => (v - (v > 1.01 ? y : 0)).toFixed(2)), 'modo', A.modo].join(' ')); }
    }
    h.an = null; h.up = up; h.act = act; cr.pose(h, ...lp);
    return o;
  };
  // ---- una foto mirando a (x, z) desde el rumbo a, a esa distancia y altura
  window.__foto = (x, z, a, dist, alto, mira, fov, w, h, solos = false) => {
    const cam = g.camera.clone(), R = g.renderer, c = R.domElement, y = piso(x, z);
    cam.clearViewOffset(); cam.near = 0.1; cam.aspect = c.width / c.height; cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
    cam.position.set(x + Math.cos(a) * dist, y + alto, z + Math.sin(a) * dist); cam.up.set(0, 1, 0); cam.lookAt(x, y + mira, z); cam.updateMatrixWorld(true);
    const quita = solos ? g.scene.children.filter((q) => q.visible && q.isInstancedMesh && (q === cr.body || q.material === cr.accMat)) : []; quita.forEach((q) => { q.visible = false; }); // solo los modelos 3D
    R.render(g.scene, cam);
    quita.forEach((q) => { q.visible = true; });
    const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W2 = (H * w) / h; q.width = w; q.height = h;
    q.getContext('2d').drawImage(c, (c.width - W2) / 2, (c.height - H) / 2, W2, H, 0, 0, w, h);
    return q.toDataURL('image/jpeg', 0.92);
  };
  // ---- cuánto tarda posar a toda la gente, por cuadro
  window.__costo = (ms) => new Promise((res) => {
    const pose = cr.pose, flush = cr.flush; let t = 0, n = 0, q = 0, peor = 0, este = 0;
    cr.pose = function (...a) { const t0 = performance.now(); pose.apply(this, a); const d = performance.now() - t0; t += d; este += d; q++; };
    cr.flush = function (...a) { peor = Math.max(peor, este); este = 0; n++; return flush.apply(this, a); };
    setTimeout(() => { delete cr.pose; delete cr.flush; res({ cuadros: n, porCuadro: +(t / n).toFixed(3), porPersona: +((t / q) * 1000).toFixed(1), peor: +peor.toFixed(2), gente: Math.round(q / n) }); }, ms);
  });
  // ---- la pelea de «Las Cafivas» sin esperar (como en shots-amigo.mjs)
  const tap = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
  const boton = (id, tipo) => { const b = document.getElementById(id); b.setPointerCapture = () => {}; const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); };
  window.__pega = () => { if (g.missions.touch()) { boton('btn-punch', 'pointerdown'); boton('btn-punch', 'pointerup'); } else tap('KeyU'); };
  window.__bronca = () => { const M = g.missions, a = M.active; M.caf.antes({ n: [1] }); a.i = 1; M.nextStep(); };
  window.__gana = (ms) => new Promise((res) => {
    const i0 = g.missions.active.i, t0 = performance.now(); let esp = 0, last = t0; const o = { ok: false, hunde: 0, flota: 0, n: 0 };
    const f = (now) => {
      const D = g.fight.duel, a = g.missions.active, dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!a || a.i !== i0 || now - t0 > ms) { o.ok = !!a && a.i > i0; res(o); return; }
      if (D) {
        g.fight.pl.hp = Math.max(g.fight.pl.hp, 5);
        if (D.p.h.m3 && ++o.n % 6 === 0) { const m = window.__mideFigura(D.p.h); o.hunde = Math.max(o.hunde, m[0]); o.flota = Math.max(o.flota, m[2]); }
        if (!D.over && (esp -= dt) <= 0) { esp = 0.34; const P = g.player.pos, q = D.p.pos, dx = q.x - P.x, dz = q.z - P.z, l = Math.hypot(dx, dz); if (l > 1.9) { P.x += (dx / l) * (l - 1.7); P.z += (dz / l) * (l - 1.7); } window.__pega(); }
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  // ---- gente quieta en posturas elegidas: p.__fijo = { x, z, hd, modo }
  const upd = g.traffic.updatePed;
  g.traffic.updatePed = function (p, dt, pl) {
    const F = p.__fijo; if (!F) return upd.call(this, p, dt, pl);
    p.pos.x = F.x; p.pos.z = F.z; p.heading = F.hd; F.t = (F.t || 0) + dt;
    const camina = F.modo === 'camina', y = S.heightAt(F.x, F.z);
    if (F.modo === 'noqueado') { const fi = g.fight.fiOf(p); if (!F.va) { F.va = true; fi.lay.play('fall'); } fi.lay.update(dt); p.h.fx = fi.lay; }
    cr.pose(p.h, F.x, y, F.z, F.hd, camina ? Math.sin(F.t * 6) * 0.5 : 0, camina ? 0.03 : 0, F.modo === 'atropellado' ? 1 : 0, F.modo === 'sentado' ? 1 : 0);
  };
  // un bordillo cerca, con vereda y calle libres; siempre el mismo
  window.__bordillo = () => {
    const P = g.player.pos, por = { vereda: 0, calle: 0, libre: 0 }; let mejor = null;
    for (let r = 4; r < 70 && !mejor; r += 1) for (let k = 0; k < 72 && !mejor; k++) {
      const x = P.x + Math.cos((k * Math.PI) / 36) * r, z = P.z + Math.sin((k * Math.PI) / 36) * r;
      for (let q = 0; q < 8 && !mejor; q++) {
        const a = (q * Math.PI) / 4, ux = Math.cos(a), uz = Math.sin(a); // u: de la calle a la vereda
        const h = (s, t) => piso(x + ux * s - uz * t, z + uz * s + ux * t) - S.heightAt(x + ux * s - uz * t, z + uz * s + ux * t);
        let ok = true, c = 'vereda';
        for (let t = -4; t <= 4.5 && ok; t += 0.5) for (const s of [0.3, 0.8, 1.3]) if (!(h(s, t) > 0.15 && h(s, t) < 0.2)) { ok = false; break; }
        if (ok) { c = 'calle'; for (let t = -4; t <= 4.5 && ok; t += 0.5) for (const s of [-0.35, -1.5]) if (!(h(s, t) < 0.135)) { ok = false; break; } }
        if (ok) { c = 'libre'; for (const t of [-3.6, -2.5, -1.4, 0, 1.2, 2.6, 4.2]) if (g.world.blocked && g.world.blocked(x + ux * 0.8 - uz * t, z + uz * 0.8 + ux * t, 0.25)) ok = false; }
        if (ok) mejor = { x, z, a }; else por[c]++;
      }
    }
    window.__por = JSON.stringify([por, [P.x, P.z], piso(P.x, P.z) - S.heightAt(P.x, P.z)]);
    return mejor;
  };
  window.__reparte = (B) => {
    const ux = Math.cos(B.a), uz = Math.sin(B.a), en = (s, t) => ({ x: B.x + ux * s - uz * t, z: B.z + uz * s + ux * t });
    const L = [['parado en la vereda', 0.75, -3.6, B.a + Math.PI, 'parado'], ['parado en el bordillo', 0.02, -2.5, B.a + Math.PI / 2, 'parado'], ['caminando en la vereda', 0.9, -1.4, B.a + Math.PI / 2, 'camina'], ['noqueado en la vereda', 0.75, 0.6, B.a + Math.PI / 2, 'noqueado'], ['atropellado, atravesado en el bordillo', -0.1, 2.6, B.a, 'atropellado'], ['sentado en la vereda', 1.0, 4.2, B.a + Math.PI / 2, 'sentado']];
    const lib = g.traffic.peds.filter((p) => !p.down && p.h && p.h.i >= 0).slice(0, L.length); if (lib.length < L.length) return null;
    window.__fijos = L.map(([n, s, t, hd, modo], i) => { const p = lib[i]; p.__fijo = { ...en(s, t), hd, modo }; if (p.h.look.scale < 1.3) p.h.look.scale = 1.45; p.h.act = modo === 'parado' ? 'look' : null; return [n, p]; });
    return L.length;
  };
};

for (const size of ['pc', 'tel']) {
  if (solo && solo !== size) continue;
  const tel = size === 'tel', R = {};
  for (const [cual, base] of BASES) {
    const T = `${size} ${cual}`, nuevo = cual === 'despues';
    const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
    const errors = [], res = (R[cual] = {});
    const abre = async (q) => {
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(base + q, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      if (tel) await page.tap('#play'); else await page.click('#play');
      await page.waitForTimeout(2500);
      await page.evaluate(inPage);
      return page;
    };
    const foto = async (page, name, ...a) => { try { guarda(`${size}-${name}-${cual}`, await page.evaluate((a) => window.__foto(...a), a)); } catch (e) { check(T, `foto ${name}`, false, String(e).split('\n')[0]); } };

    // ---------- en la vereda, de día ----------
    let page = await abre('?hora=16');
    await waitFor(page, () => window.__gye.world.pending === 0 && window.__gye.traffic.peds.length > 8, 60000);
    await page.evaluate(() => window.__rapido(true));
    await page.waitForTimeout(6000);
    const B = await page.evaluate(() => window.__bordillo());
    if (check(T, 'hay un bordillo despejado cerca', !!B, JSON.stringify(B) + (await page.evaluate(() => window.__por)))) {
      await page.evaluate((B) => { const P = window.__gye.player; P.pos.x = B.x - Math.cos(B.a) * 6; P.pos.z = B.z - Math.sin(B.a) * 6; P.heading = B.a; }, B);
      await page.waitForTimeout(1500);
      check(T, 'seis personas en sus puestos', await page.evaluate((B) => window.__reparte(B), B) === 6);
      await page.waitForTimeout(5000);
      res.fijos = await page.evaluate(() => window.__fijos.map(([n, p]) => [n, ...window.__mideFigura(p.h)]));
      for (const [n, hu, br, fl] of res.fijos) { const t = `se hunde ${hu} cm (brazos ${br}), flota ${fl} cm`; if (nuevo) check(T, n, hu < 7.6 && br < 9.6 && fl < 8, t); else console.log(`     [${T}] ${n}: ${t}`); }
      const v = B.a + Math.PI, ux = -Math.sin(B.a), uz = Math.cos(B.a), en = (t, s = 0.4) => [B.x + ux * t + Math.cos(B.a) * s, B.z + uz * t + Math.sin(B.a) * s];
      await foto(page, 'vereda', ...en(0.3), v, 8.5, 3.2, 0.6, 44, 1400, 700);
      await foto(page, 'vereda-pies', ...en(-2.4), v + 0.25, 3.4, 0.75, 0.35, 42, 1200, 700);
      await foto(page, 'vereda-caidos', ...en(1.7), v - 0.2, 4.6, 2.1, 0.2, 44, 1200, 700);
      await foto(page, 'vereda-sentado', ...en(4.2, 1), v, 3.4, 1.2, 0.5, 44, 900, 700);
      await page.evaluate(() => { window.__rapido(false); }); await page.waitForTimeout(3500); await shot(page, `${size}-juego-vereda-${cual}`); await page.evaluate(() => window.__rapido(true));
      await page.evaluate(() => { for (const [, p] of window.__fijos) { p.h.fx = null; p.h.act = null; p.__fijo = null; } });
      // la gente de verdad que pasa, un rato
      const all = { n: 0, hunde: 0, flota: 0, malos: new Set(), modelos: [] };
      for (let k = 0; k < 14; k++) { await page.waitForTimeout(700); const o = await page.evaluate((B) => window.__todos(B.x, B.z), B); all.n += o.n; all.hunde = Math.max(all.hunde, o.hunde); all.flota = Math.max(all.flota, o.flota); o.malos.forEach((m) => all.malos.add(m)); all.modelos = o.modelos; }
      const t = `${all.n} medidas, se hunde ${all.hunde} cm, flota ${all.flota} cm · ${all.modelos.join(' · ')} ${[...all.malos].slice(0, 6).join(' | ')}`;
      if (nuevo) check(T, 'la gente que pasa pisa la vereda y la calle', all.n > 20 && all.hunde < 9.5 && all.flota < 16, t); else console.log(`     [${T}] la gente que pasa: ${t}`);
      res.costo = await page.evaluate(() => window.__costo(9000));
      console.log(`     [${T}] cuánto tarda la gente: ${JSON.stringify(res.costo)}`);
    }
    await page.close();

    // ---------- de noche, Pelado Sambo y su amigo ----------
    page = await abre('?hora=16&mision=cafivas');
    check(T, 'llega el mensaje de Cafiva Baby', await waitFor(page, () => window.__gye.phone.threads.some((t) => t.who === 'baby' && t.offer), 60000));
    if (tel) await page.tap('#btn-phone'); else await page.keyboard.press('KeyP');
    await waitFor(page, () => window.__gye.phone.isOpen, 5000);
    await page.waitForTimeout(1200);
    if (tel) await page.tap('#phone [data-chat="baby"]'); else await page.keyboard.press('Enter');
    await waitFor(page, () => document.querySelectorAll('#phone .ph-reply').length > 0, 8000);
    await page.waitForTimeout(800);
    if (tel) await page.tap('#phone [data-reply="0"]'); else await page.keyboard.press('Enter');
    check(T, 'empieza la misión', await waitFor(page, () => { const a = window.__gye.missions.active; return a && a.m.id === 'cafivas'; }, 120000));
    const salta = async () => { for (let k = 0; k < 12 && await page.evaluate(() => window.__gye.missions.vin.isOpen); k++) { if (tel) await page.tap('#vin .vin-salta').catch(() => {}); else await page.keyboard.press('Escape'); await page.waitForTimeout(500); } };
    await page.evaluate(() => { const g = window.__gye, p = g.missions.places.sa, P = g.player; P.pos.x = p.x + 6; P.pos.z = p.z - 48; P.heading = Math.PI / 2; });
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await waitFor(page, () => { const C = window.__gye.missions.caf, o = C.g.get('amigo'), q = C.g.get('pelado'); return !!(o && o.h && o.h.m3 && q && q.h && q.h.m3); }, 60000);
    await page.evaluate(() => { window.__rapido(true); window.__gye.missions.marks.hide(); });
    await page.waitForTimeout(3000);
    const ver = (n, o, tope = 9.5, flota = 14) => { const t = `${o.n} personas, se hunde ${o.hunde} cm, flota ${o.flota} cm · ${o.modelos.join(' · ')} ${o.malos.slice(0, 14).join(' | ')}`; if (nuevo) check(T, n, o.hunde < tope && o.flota < flota && o.modelos.every((m) => parseFloat(m.split(': ')[1]) < 9.5), t); else console.log(`     [${T}] ${n}: ${t}`); };
    await page.evaluate(() => { const g = window.__gye, p = g.missions.places.sa, P = g.player; P.pos.x = p.x + 4; P.pos.z = p.z - 15; }); await page.waitForTimeout(2500); // cerca, como quien llega a pie
    ver('afuera de SA, todos en el piso', await page.evaluate(() => { const C = window.__gye.missions.caf, o = C.g.get('pelado').h.lp; return window.__todos(o[0], o[2]); }));
    { const o = await page.evaluate(() => { const o = window.__gye.missions.caf.g.get('pelado').h.lp; return [o[0], o[2], o[3]]; }); await foto(page, 'afuera', o[0], o[1], o[2] + 0.5, 7, 1.9, 0.9, 44, 1200, 800); }
    { const j = await page.evaluate(() => { const C = window.__gye.missions.caf, D = [2007, -5783.6], a = (3.5 * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return ['pelado', 'amigo', 'amigo2'].filter((k) => { const o = C.g.get(k).h.lp, x = o[0] - D[0], z = o[2] - D[1], S = x * c + z * s, T = -x * s + z * c; return S > 13.6 && S < 23.8 && T > 2 && T < 9.6; }); }); // la jardinera de Del Portal
      if (nuevo) check(T, 'nadie espera metido en la jardinera', j.length === 0, j.join(', ')); else console.log(`     [${T}] metidos en la jardinera: ${j.join(', ') || 'nadie'}`); }
    await page.evaluate(() => window.__bronca()); await page.waitForTimeout(400); await salta();
    check(T, 'empieza el duelo', await waitFor(page, () => window.__gye.fight.duel, 20000));
    await page.waitForTimeout(1500);
    ver('el ruedo, saltando', await page.evaluate(() => { const D = window.__gye.fight.duel.p.pos; return window.__todos(D.x, D.z); }), 9.5, 40);
    let r = await page.evaluate(() => window.__gana(150000)); await salta();
    if (nuevo) check(T, 'Pelado pelea y cae sobre el piso', r.ok && r.hunde < 13 && r.flota < 20, JSON.stringify(r)); else console.log(`     [${T}] Pelado en la pelea: ${JSON.stringify(r)}`);
    await waitFor(page, () => { const D = window.__gye.fight.duel; return D && D.max === 8; }, 20000);
    r = await page.evaluate(() => window.__gana(180000)); await salta();
    if (nuevo) check(T, 'su amigo pelea y cae sobre el piso', r.ok && r.hunde < 13 && r.flota < 20, JSON.stringify(r)); else console.log(`     [${T}] su amigo en la pelea: ${JSON.stringify(r)}`);
    check(T, 'los dos noqueados quedan al borde', await waitFor(page, () => { const g = window.__gye; return g.player.vehicle && g.missions.caf.men.amigo && g.missions.caf.men.pelado; }, 20000));
    await page.waitForTimeout(2500);
    res.ko = await page.evaluate(() => ['pelado', 'amigo'].map((k) => [k, ...window.__mideFigura(window.__gye.missions.caf.men[k].h)]));
    for (const [n, hu, , fl] of res.ko) { const t = `se hunde ${hu} cm, flota ${fl} cm`; if (nuevo) check(T, n + ' noqueado, sobre el piso', hu < 7.6 && fl < 3, t); else console.log(`     [${T}] ${n} noqueado: ${t}`); }
    const L = await page.evaluate(() => { const m = window.__gye.missions.caf.men, a = m.pelado.pos, b = m.amigo.pos; return { a: [a.x, a.z], b: [b.x, b.z], c: [(a.x + b.x) / 2, (a.z + b.z) / 2] }; });
    { const b = await page.evaluate(() => { const D = window.__gye.missions.caf.men.pelado.pos; return window.__barrido(D.x + 5, D.z, 10, 0.77); }), t = `${b.malos.length} de ${b.n} puntos mal: ${b.malos.slice(0, 8).join(' | ')}`; // (alguno suelto queda en la punta de un parterre)
      if (nuevo) check(T, 'la esquina, punto por punto', b.n > 400 && b.malos.length <= b.n * 0.005, t); else console.log(`     [${T}] la esquina, punto por punto: ${t}`); }
    ver('los demás alrededor', await page.evaluate((L) => window.__todos(L.c[0], L.c[1]), L));
    // la escena de la captura de Oswaldo, desde los cuatro lados
    for (const [k, a] of [0.5, 2.1, 3.7, 5.2].entries()) await foto(page, 'noqueados-' + (k + 1), ...L.c, a, 7.5, 3.4, 0.3, 46, 1200, 750);
    // de mañana, para verlos bien
    await page.evaluate(() => { const d = window.__gye.daynight; d.hour = 9; d.apply(); }); await page.waitForTimeout(900);
    for (const [n, p] of [['pelado', L.a], ['amigo', L.b]]) for (const a of [0.4, 3.5]) await foto(page, `${n}-dia-${a < 1 ? 1 : 2}`, ...p, a, 4.6, 1.8, 0.15, 44, 1100, 700, true);
    await foto(page, 'noqueados-dia', ...L.c, 0.4, 7, 2.6, 0.2, 44, 1200, 750, true);
    check(T, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  if (R.antes && R.despues && R.antes.costo && R.despues.costo) {
    const a = R.antes.costo, d = R.despues.costo;
    check(size, 'posar a la gente cuesta casi lo mismo', d.porCuadro - a.porCuadro < 0.15, `por persona ${a.porPersona} → ${d.porPersona} µs, por cuadro ${a.porCuadro} → ${d.porCuadro} ms`);
  }
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
