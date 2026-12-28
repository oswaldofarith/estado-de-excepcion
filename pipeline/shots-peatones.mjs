// Los siete peatones con modelo 3D dentro del juego, en un Chromium sin pantalla (computadora y teléfono, de día y de noche):
// cada uno caminando de cerca, la mujer con el niño de frente, de lado, de espaldas, cruzando y quitándose de un carro; la calle como la ve
// quien juega; y cuánto cuesta dibujarlos frente a la gente de siempre (las mismas personas en el mismo lugar).
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-peatones.mjs capturas [pc|tel] [dia|noche|panel]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', solo = process.argv[3], parte = process.argv[4];
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0; const report = [];
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const IDS = ['hincha-barcelona', 'hincha-emelec', 'senora-vestido', 'hombre-afroecuatoriano', 'hombre-mayor-guayabera', 'mujer-curvilinea'];

const inPage = () => {
  const g = window.__gye, T = g.traffic, S = T.p3d, real = g.look.render.bind(g.look);
  T.__upd = T.update.bind(T);
  window.__quieto = (on) => { g.look.render = on ? () => {} : real; T.update = on ? () => {} : T.__upd; };
  // con lo mismo que usa el juego: en computadora, con el brillo de las luces
  window.__pinta = (cam) => {
    const C = g.look.composer; if (!C) return g.renderer.render(g.scene, cam);
    const ps = C.passes.filter((q) => q.camera === g.camera); ps.forEach((q) => { q.camera = cam; }); C.render(); ps.forEach((q) => { q.camera = g.camera; });
  };
  const anda = (n, dt = 1 / 30) => { for (let k = 0; k < n; k++) T.__upd(dt, g.player); };
  window.__anda = anda;
  // convierte al peatón más cercano que va por la vereda en uno de los modelos
  // el juego le quita el cuerpo 3D a quien queda lejos del jugador (reparte); a quien se está retratando, no
  let modelo = null; const suelta = S.suelta.bind(S); S.suelta = (cr, h) => { if (h !== modelo) suelta(cr, h); };
  window.__pon = (id, ult = []) => {
    const P = g.player.pos, l = T.peds.filter((p) => !p.dog && !p.nino && !p.via && p.edge.drive && !p.edge.steps && Math.abs(p.side) > 2 && !ult.includes(p)).sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z));
    // a media cuadra, para que alcance a caminar derecho
    const p = l.find((q) => Math.hypot(q.to.x - q.pos.x, q.to.z - q.pos.z) > 14 && Math.hypot(q.from.x - q.pos.x, q.from.z - q.pos.z) > 8) || l[0];
    if (!p) return null;
    { // en la vereda, a media cuadra (si justo estaba cruzando, se vería en la calzada)
      const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, L = Math.hypot(dx, dz) || 1, en = (t, s) => [p.from.x + dx * t - (dz / L) * s, p.from.z + dz * t + (dx / L) * s];
      const t = [0.4, 0.3, 0.5, 0.2, 0.6].find((u) => { const [x, z] = en(u, p.side), [x2, z2] = en(u + 5 / L, p.side); return !T.world.blocked(x, z, 0.8) && !T.world.blocked(x2, z2, 0.8); });
      if (L > 25 && t !== undefined) { const [x, z] = en(t, p.side); p.pos.x = x; p.pos.z = z; p.heading = Math.atan2(dz, dx); }
    }
    if (id === 'mujer-curvilinea') { const par = S.formaPareja(T.crowd, p.side > 0 ? 1 : -1); if (!par) return null; T.crowd.remove(p.h); p.h = par.h; p.nino = par.nino; p.speed = 1.1; S.carril(p, true); S.ponNino(p, T.crowd, T.world); }
    else { const h = p.h; if (h.m3) { h.m3.quita(); h.m3 = null; } h.id3 = id; if (!S.viste(h, id)) return null; p.speed = 1.3; }
    modelo = p.h; p.scare = 0; return p;
  };
  // una foto con cámara propia: a0 = desde dónde (0 de frente, a la derecha de quien camina +), medida a su tamaño
  // ¿hay una pared, un poste o un pilar entre la cámara y la persona?
  const ray = new g.THREE.Raycaster(), tapa = (cam, x, y, z, K) => {
    ray.near = 0.05; ray.camera = cam;
    for (const [h, lado] of [[1.45, 0], [0.9, 0.3], [0.9, -0.3], [0.3, 0]]) {
      const o = new g.THREE.Vector3(x, y + h * K, z), d = cam.position.clone().sub(o), l = Math.hypot(d.x, d.z); o.x += (-d.z / l) * lado * K; o.z += (d.x / l) * lado * K; d.copy(cam.position).sub(o); ray.far = d.length(); ray.set(o, d.normalize());
      for (const m of g.scene.children) if (!m.isLight && m !== g.player.mesh) { let hit = false; try { hit = ray.intersectObject(m, true).some((q) => q.object.visible && q.object.isMesh && !(q.object.material && q.object.material.transparent) && !(q.object.geometry && q.object.geometry.isInstancedBufferGeometry && q.distance < 0.6)); } catch { /* sin geometría común */ } if (hit) return true; }
    }
    return false;
  };
  window.__foto = (p, a0, dist, alto, mira, fov, w, h) => {
    const K = g.gente.k / 0.64, n = p.nino, cx = n ? (p.pos.x + n.x) / 2 : p.pos.x, cz = n ? (p.pos.z + n.z) / 2 : p.pos.z, y = p.h.lp[1], cam = g.camera.clone(), R = g.renderer, c = R.domElement, a = p.heading + a0;
    cam.clearViewOffset(); cam.aspect = c.width / c.height; cam.near = 0.1; cam.far = 1500; cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, w / h / cam.aspect)) * 180) / Math.PI; cam.updateProjectionMatrix();
    const va = (b) => { cam.position.set(cx + Math.cos(b) * dist * K, y + alto * K, cz + Math.sin(b) * dist * K); cam.up.set(0, 1, 0); cam.lookAt(cx, y + mira * K, cz); cam.updateMatrixWorld(true); };
    const otros = n ? [a, a + 0.25, a - 0.25, p.heading - a0] : [a, p.heading - a0, a + 0.3, a - 0.3];
    va(otros.find((b) => { va(b); return !(n ? tapa(cam, p.pos.x, y, p.pos.z, K) || tapa(cam, n.x, y, n.z, K * 0.72) : tapa(cam, cx, y, cz, K)); }) ?? a);
    S.emite(cam); g.player.mesh.visible = false; window.__pinta(cam); g.player.mesh.visible = true;
    const q = document.createElement('canvas'), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; q.width = w; q.height = h;
    q.getContext('2d').drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, 0, 0, w, h);
    return q.toDataURL('image/jpeg', 0.92);
  };
  window.__limpia = (p, r = 9) => { // nadie ni nada tapando la foto
    for (let i = T.peds.length - 1; i >= 0; i--) { const q = T.peds[i]; if (q !== p && Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < r) { T.crowd.remove(q.h); T.peds.splice(i, 1); } }
    for (const v of [...T.vehicles]) if (v !== g.player.vehicle && !v.own && Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < 16) T.removeVehicle(v);
  };
};
const guarda = (name, u) => u && fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));

for (const size of ['pc', 'tel']) {
  if (solo && solo !== size) continue;
  const tel = size === 'tel';
  for (const [hora, momento] of [[12, 'dia'], [20.5, 'noche']]) {
    if (parte && parte !== momento) continue;
    const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1000, height: 640 } });
    if (!tel) await ctx.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 })); // una computadora de verdad: calidad alta, con sombras
    const page = await ctx.newPage(); page.setDefaultTimeout(200000);
    const errors = [], et = `${size}-${momento}`;
    page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${base}?en=-300,900&hora=${hora}&vista=baja${tel ? '' : '&calidad=alta'}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    if (tel) await page.tap('#play'); else await page.click('#play');
    await page.waitForTimeout(4000);
    await page.evaluate(inPage);
    // ---------- salen solos, sin que nadie los llame ----------
    await page.evaluate(() => window.__anda(500));
    await page.waitForTimeout(4000);
    const solos = await page.evaluate(() => { window.__anda(1400); const T = window.__gye.traffic, c = {}; for (const q of T.p3d.gente) c[q.id] = (c[q.id] || 0) + 1; return { c, peds: T.peds.length, k: window.__gye.gente.k }; });
    check(et, 'salen solos en la calle', Object.keys(solos.c).length >= 2, JSON.stringify(solos));
    check(et, 'los siete se bajan', await page.waitForFunction((ids) => ids.map((i) => window.__gye.traffic.p3d.baja(i)).every(Boolean), [...IDS, 'nino-7-anos'], { timeout: 60000 }).then(() => true, () => false));
    await page.screenshot({ path: `${out}/${et}-calle.png`, timeout: 90000 }).catch(() => {});

    // ---------- retratos ----------
    for (const id of IDS) {
      const r = await page.evaluate(async (id) => {
        window.__quieto(true);
        const p = window.__pon(id); if (!p) return null;
        window.__anda(20); window.__limpia(p); const o = {};
        window.__anda(9); window.__limpia(p);
        const par = id === 'mujer-curvilinea';
        const toma = (n, a, d = 4.6, al = 1.35, mi = 0.88, f = 28, w = 800, h = 1100) => { o[n] = window.__foto(p, a, d, al, mi, f, w, h); };
        if (!par) { toma('tres', 0.55); window.__anda(8); toma('lado', 1.57); window.__anda(8); toma('atras', 2.7); }
        else {
          const L = p.nino.lado;
          toma('frente', 0); window.__anda(8); toma('tres', 0.55 * L); window.__anda(7); toma('lado', 1.57 * L); window.__anda(7); toma('atras', Math.PI - 0.35);
          toma('manos', 0.35 * L, 2.6, 1.0, 0.75, 22, 900, 900);
        }
        const c = p.h.m3.cuerpo; o.lod = c.lod; window.__p = p; window.__quieto(false);
        return o;
      }, id).catch((e) => { check(et, `retrato ${id}`, false, String(e).split('\n')[0]); return null; });
      if (check(et, `${id} camina de cerca`, !!r && r.lod === 0)) for (const n in r) if (n !== 'lod') guarda(`${et}-${id}-${n}`, r[n]);
    }
    // ---------- la mujer y el niño cruzan la calle, y se quitan de un carro ----------
    const cruce = await page.evaluate(() => {
      window.__quieto(true);
      const g = window.__gye, T = g.traffic, p = window.__p, o = {}, L = p.nino.lado; T.vehicles.filter((v) => v.driver === 'ai' && Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < 60).forEach((v) => T.removeVehicle(v));
      p.side = -p.side; // al otro lado de la calle
      const fuera = () => { const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, l = Math.hypot(dx, dz); return ((p.pos.x - p.from.x) * dz - (p.pos.z - p.from.z) * dx) / l; };
      // derecho hacia la otra vereda: el destino, justo enfrente
      const to = p.to, dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, l = Math.hypot(dx, dz), av = ((p.pos.x - p.from.x) * dx + (p.pos.z - p.from.z) * dz) / l;
      p.to = { x: p.from.x + (dx / l) * (av + 2.5), z: p.from.z + (dz / l) * (av + 2.5), edges: to.edges, id: to.id };
      let n = 0; while (Math.abs(fuera()) > p.edge.w * 0.22 && n < 400) { window.__anda(1); n++; }
      window.__limpia(p, 12); window.__anda(4);
      o.cruzando = window.__foto(p, 0.75 * L, 6.4, 1.6, 0.85, 30, 1100, 900); window.__anda(10); o['cruzando-lado'] = window.__foto(p, 1.45 * L, 6.4, 1.5, 0.85, 30, 1100, 900);
      const de = { x: p.pos.x, z: p.pos.z };
      // un carro a 60 km/h derecho hacia ellos
      const v = T.vehicles.find((q) => q.driver === 'ai' && !q.metro && q.t.L < 6); let min = null, toques = 0;
      if (v) {
        v.driver = 'prueba'; const u = Math.atan2(dz, dx), ux = Math.cos(u), uz = Math.sin(u), vs = 16; v.pos.x = p.pos.x - ux * 34; v.pos.z = p.pos.z - uz * 34; v.heading = u;
        for (let k = 0; k < 90; k++) {
          v.pos.x += ux * vs / 30; v.pos.z += uz * vs / 30; v.vel.x = ux * vs; v.vel.z = uz * vs; v.sync && v.sync(); window.__anda(1);
          for (const b of [p.pos, p.nino]) { const ox = b.x - v.pos.x, oz = b.z - v.pos.z, al = Math.abs(ox * ux + oz * uz), la = Math.abs(oz * ux - ox * uz); if (al < v.t.L / 2 + 0.3) { min = Math.min(min ?? 9, la - v.t.W / 2); if (la < v.t.W / 2 + 0.2) toques++; } }
          if (k === 56) o.esquiva = window.__foto(p, 0.6 * L, 7.5, 1.9, 0.8, 38, 1200, 900);
        }
        T.removeVehicle(v);
      }
      o.dato = { pasos: n, toques, min, caida: p.down, movio: +Math.hypot(p.pos.x - de.x, p.pos.z - de.z).toFixed(1) }; p.to = to; window.__quieto(false);
      return o;
    }).catch((e) => ({ err: String(e).split('\n')[0] }));
    check(et, 'cruzan de la mano y el carro no los toca', !cruce.err && cruce.dato.toques === 0 && !(cruce.dato.caida > 0), JSON.stringify(cruce.err || cruce.dato));
    for (const n in cruce) if (n !== 'dato' && n !== 'err') guarda(`${et}-pareja-${n}`, cruce[n]);

    // ---------- cuánto cuestan: las mismas personas con su modelo y como la gente de siempre ----------
    for (const vista of ['baja', 'arriba']) {
      await page.evaluate((b) => window.__gye.setView(b), vista === 'baja');
      await page.waitForFunction((b) => (b ? window.__gye.lowView > 0.98 : window.__gye.lowView === 0), vista === 'baja', { timeout: 150000 }).catch(() => {});
      const m = await page.evaluate((baja) => {
        window.__quieto(true);
        const g = window.__gye, T = g.traffic, S = T.p3d, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4), cam = g.camera.clone(), k = g.gente.k / 0.64;
        // los llena: todos los que admite este aparato
        for (const id of ['hincha-barcelona', 'hincha-emelec', 'senora-vestido', 'hombre-afroecuatoriano', 'hombre-mayor-guayabera']) while (S.gente.filter((c) => c.id === id).length < (S.low ? 2 : 3) && window.__pon(id, T.peds.filter((p) => p.h.m3)));
        if (!T.peds.some((p) => p.nino)) window.__pon('mujer-curvilinea', T.peds.filter((p) => p.h.m3));
        // en la vereda más cercana al jugador, en grupo, y la cámara mirando a lo largo de la cuadra
        const M3 = T.peds.filter((p) => p.h.m3), q = M3[0], e = q.edge, l = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z), ux = (e.b.x - e.a.x) / l, uz = (e.b.z - e.a.z) / l, at = Math.min(l * 0.25, 20), ox = e.a.x + ux * at, oz = e.a.z + uz * at, y0 = g.suelo.heightAt(ox, oz);
        for (const v of [...T.vehicles]) if (v !== g.player.vehicle && !v.own && Math.hypot(v.pos.x - ox, v.pos.z - oz) < 30) T.removeVehicle(v);
        M3.forEach((p, i) => { const a = (4.5 + Math.floor(i / 4) * 2.6) * k, b = ((i % 4) - 1.5) * 1.5 * k; p.pos.x = ox + ux * a - uz * b; p.pos.z = oz + uz * a + ux * b; p.heading = Math.atan2(-uz, -ux) + ((i * 7) % 5 - 2) * 0.35; });
        for (let n = 0; n < 6; n++) { for (const p of M3) { T.crowd.pose(p.h, p.pos.x, g.suelo.heightAt(p.pos.x, p.pos.z), p.pos.z, p.heading, 0.4, 0.02); if (p.nino) S.ponNino(p, T.crowd, T.world); } T.crowd.flush(1 / 30); }
        cam.clearViewOffset(); cam.fov = baja ? 50 : 42; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0);
        if (baja) { cam.position.set(ox, y0 + 1.9, oz); cam.lookAt(ox + ux * 9, y0 + 1, oz + uz * 9); } else { cam.position.set(ox - ux * 6, y0 + 24, oz - uz * 6); cam.lookAt(ox + ux * 12, y0, oz + uz * 12); }
        cam.updateMatrixWorld(true);
        const mide = () => {
          const cpu = [], gpu = []; let c = 0, t = 0;
          for (let k = 0; k < 5; k++) {
            const t0 = performance.now(); T.crowd.repose(); T.crowd.flush(0); S.emite(cam); cpu.push(performance.now() - t0);
            const t1 = performance.now(); R.info.autoReset = false; R.info.reset(); window.__pinta(cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gpu.push(performance.now() - t1); c = R.info.render.calls; t = R.info.render.triangles; R.info.autoReset = true;
          }
          const med = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2); return { cpu: med(cpu), cuadro: med(gpu), llamadas: c, triangulos: t };
        };
        const con = mide(), foto = R.domElement.toDataURL('image/jpeg', 0.9), cuantos = S.gente.length, dentro = [...S.grupos.values()].reduce((a, q) => a + q.mallas[0].n + q.mallas[1].n, 0);
        const guard = [];
        for (const c of [...S.gente]) { guard.push([c.h, c.h.m3]); c.h.m3 = null; }
        const g0 = S.gente; S.gente = []; const sin = mide(), con2 = (guard.forEach(([h, m]) => { h.m3 = m; }), (S.gente = g0), mide()), sin2 = (guard.forEach(([h]) => { h.m3 = null; }), (S.gente = []), mide());
        guard.forEach(([h, m]) => { h.m3 = m; }); S.gente = g0; window.__quieto(false);
        return { k: g.gente.k, cuantos, dentro, personas: T.crowd.n, con, sin, con2, sin2, foto };
      }, vista === 'baja').catch((e) => ({ err: String(e).split('\n')[0] }));
      if (m.foto) guarda(`${et}-${vista}-varios`, m.foto); delete m.foto;
      report.push({ et, vista, ...m }); console.log(JSON.stringify(report.at(-1)));
      check(et, `vista ${vista}: el juego no se pone más pesado`, !m.err && (m.con.cuadro + m.con2.cuadro) / (m.sin.cuadro + m.sin2.cuadro) < 1.25, m.err || `cuadro ${m.con.cuadro}/${m.con2.cuadro} ms con ellos, ${m.sin.cuadro}/${m.sin2.cuadro} ms sin`);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/${et}-${vista}.png`, timeout: 90000 }).catch(() => {});
    }
    check(et, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  if (parte && parte !== 'panel') continue;
  // ---------- en el visor del panel ----------
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1000, height: 640 } });
  const p2 = await ctx.newPage(), er2 = []; p2.setDefaultTimeout(120000);
  p2.on('pageerror', (e) => er2.push(String(e).split('\n')[0]));
  await p2.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await p2.waitForFunction(() => !document.getElementById('admin').classList.contains('hidden'), null, { timeout: 10000 }).catch(() => {});
  const toca = async (s) => { await p2.evaluate((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: 'center' }); }, s); if (tel) await p2.tap(s); else await p2.click(s); await p2.waitForTimeout(400); };
  await toca('#admin [data-tab="ped"]');
  for (const id of IDS) {
    await toca(`#admin [data-id="p3d:${id}"] .txt`);
    const ok = await p2.waitForFunction((n) => { const A = window.__gye.admin; return A.p3d && A.p3d.gente.length === n; }, id === 'mujer-curvilinea' ? 2 : 1, { timeout: 25000 }).then(() => true, () => false);
    check(size, `panel: se ve ${id}`, ok);
    await p2.waitForTimeout(900);
    if (id === 'mujer-curvilinea' || id === 'senora-vestido') await p2.screenshot({ path: `${out}/${size}-panel-${id}.png`, timeout: 90000 }).catch(() => {});
  }
  check(size, 'panel: sin errores', er2.length === 0, er2.slice(0, 2).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 1));
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
