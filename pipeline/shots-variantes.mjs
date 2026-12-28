// La gente de la calle antes (la figura de siempre, con los siete modelos) y después (cada quien con una variante de esos siete), en un
// Chromium sin pantalla: las MISMAS personas, en el mismo lugar y con la misma ropa, en computadora y en teléfono; los vendedores, los
// mirones de Las Cafivas; de cerca, uno por uno; y cuánto cuesta dibujarlas.
// Uso (el juego en http://localhost:4173/ y, para comparar, el de main en ANTES): node pipeline/shots-variantes.mjs capturas pc|tel calle|noche|vendedores|mirones|medida
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', size = process.argv[3] || 'pc', [parte, solo] = (process.argv[4] || 'calle').split('_'); // calle_capwell: solo ese lugar
fs.mkdirSync(out, { recursive: true });
const tel = size === 'tel', bases = [['despues', process.env.BASE || 'http://localhost:4173/'], ...(process.env.ANTES ? [['antes', process.env.ANTES]] : [])];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0; const report = [];
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}-${parte}] ${name} ${extra}`); return ok; };
const guarda = (name, u) => u && fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));

const inPage = () => {
  const g = window.__gye, T = g.traffic, S = T.p3d, real = g.look.render.bind(g.look), upd = T.update.bind(T), bar = g.barrio.update.bind(g.barrio);
  window.__quieto = (on) => { g.look.render = on ? () => {} : real; T.update = on ? () => {} : upd; g.barrio.update = on ? () => {} : bar; };
  window.__semilla = (a) => { window.__suerte = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  window.__pinta = (cam) => { const C = g.look.composer; if (!C) return g.renderer.render(g.scene, cam); const ps = C.passes.filter((q) => q.camera === g.camera); ps.forEach((q) => { q.camera = cam; }); C.render(); ps.forEach((q) => { q.camera = g.camera; }); };
  // el cuerpo 3D de cada quien (en main no existe reparte: queda como estaba)
  window.__reparte = (x = g.player.pos.x, z = g.player.pos.z) => { S.t0 = 0; S.revisa(T.peds, x, z, 0); if (!S.reparte) return; for (let i = 0; i < 3; i++) { S.t0 = 0; S.reparte(T.multitudes, x, z, null); } };
  // la misma gente, en el mismo sitio, sin las variantes: como se veía antes (las siete originales se quedan)
  window.__suelta = () => { for (const cr of T.multitudes) for (const h of cr.owners.slice(0, cr.n)) if (h.m3 && h.m3.cuerpo && h.m3.cuerpo.variante) S.suelta(cr, h); };
  window.__como = (o, toma) => { toma(o); if (S.reparte) { window.__suelta(); toma(o.antes = {}); } };
  window.__foto = (cam) => { S.emite(cam); T.crowd.flush(0); if (g.barrio.crowd) g.barrio.crowd.flush(0); g.player.mesh.visible = false; window.__pinta(cam); g.player.mesh.visible = true; return g.renderer.domElement.toDataURL('image/jpeg', 0.92); };
  window.__cam = (x, y, z, lx, ly, lz, fov) => { const c = g.camera.clone(); c.clearViewOffset(); c.fov = fov; c.near = 0.1; c.far = 1500; c.updateProjectionMatrix(); c.up.set(0, 1, 0); c.position.set(x, y, z); c.lookAt(lx, ly, lz); c.updateMatrixWorld(true); return c; };
  // las mismas personas en las dos versiones: la suerte empieza igual, salen de cero y caminan lo mismo
  window.__gente = (sem, pasos = 240) => {
    for (const p of T.peds) T.crowd.remove(p.h); T.peds.length = 0; S.t0 = 0; window.__semilla(sem);
    for (let i = 0; i < pasos; i++) upd(1 / 30, g.player);
    window.__reparte();
  };
  // un grupo parado en la vereda más cercana, de frente a la cámara, como quien espera
  window.__grupo = (n, camina = 0.4) => {
    const k = g.gente.k / 0.64, P = g.player.pos, ya = new Set(), M = T.peds.filter((p) => !p.dog && !p.story && !(p.h.id3 && (ya.has(p.h.id3) || !ya.add(p.h.id3)))).slice(0, n), l0 = M.filter((p) => p.edge.drive && !p.edge.steps).sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z));
    if (!window.__e) { const e = l0[0].edge; window.__e = { a: { x: e.a.x, z: e.a.z }, b: { x: e.b.x, z: e.b.z } }; }
    const e = window.__e, l = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z), ux = (e.b.x - e.a.x) / l, uz = (e.b.z - e.a.z) / l, at = Math.min(l * 0.25, 20), ox = e.a.x + ux * at, oz = e.a.z + uz * at, y0 = g.suelo.heightAt(ox, oz);
    for (const v of [...T.vehicles]) if (v !== g.player.vehicle && !v.own && Math.hypot(v.pos.x - ox, v.pos.z - oz) < 40) T.removeVehicle(v);
    const pon = () => M.forEach((p, i) => { const f = Math.floor(i / 5), a = (4.4 + f * 1.9) * k, b = ((i % 5) - 2 + (f % 2) * 0.5) * 1.02 * k; p.pos.x = ox + ux * a - uz * b; p.pos.z = oz + uz * a + ux * b; p.heading = Math.atan2(-uz, -ux) + ((i * 7) % 5 - 2) * 0.22; T.crowd.pose(p.h, p.pos.x, g.suelo.heightAt(p.pos.x, p.pos.z), p.pos.z, p.heading, camina ? Math.sin(i * 1.3) * camina : 0, 0.02); if (p.nino) S.ponNino(p, T.crowd, T.world); });
    for (let i = 0; i < 10; i++) { pon(); if (i === 2) window.__reparte(ox, oz); T.crowd.flush(1 / 30); }
    return { ox, oz, ux, uz, y0, k, M };
  };
};

async function abre(base, q) {
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 760 } });
  if (!tel) await ctx.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 })); // una computadora de verdad: calidad alta, con sombras
  await ctx.addInitScript(() => { const real = Math.random; Math.random = () => (window.__suerte ? window.__suerte() : real()); }); // los módulos la guardan al cargar
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(200000);
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)); });
  await page.goto(`${base}?${q}&vista=baja${tel ? '' : '&calidad=alta'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  await page.evaluate(inPage);
  const seis = ['hincha-barcelona', 'hincha-emelec', 'senora-vestido', 'hombre-afroecuatoriano', 'hombre-mayor-guayabera', 'mujer-curvilinea', 'nino-7-anos'];
  check('los siete se bajan', await page.waitForFunction((ids) => ids.map((i) => window.__gye.traffic.p3d.baja(i)).every(Boolean), seis, { timeout: 90000 }).then(() => true, () => false));
  return { ctx, page, errors };
}
const saca = async (page, fn, ...a) => page.evaluate(fn, ...a).catch((e) => { check('en la página', false, String(e).split('\n').slice(0, 3).join(' ')); return null; });

for (const [cual, base] of ['calle', 'noche', 'mirones'].includes(parte) ? bases.slice(0, 1) : bases) {
  const et = `${size}-${parte}`;
  if (parte === 'calle' || parte === 'noche') {
    // tres lugares de la ciudad: el centro, cerca del Capwell y un barrio
    for (const [lugar, en] of [['centro', '-300,900'], ['capwell', '-1144,1790'], ['guasmo', 'hospitalguasmo']]) {
      if (parte === 'noche' && lugar !== 'centro' || solo && lugar !== solo) continue;
      const { ctx, page, errors } = await abre(base, `en=${en}&hora=${parte === 'noche' ? 20.5 : 12}`);
      const r = await saca(page, () => {
        window.__quieto(true); window.__gente(7); const g = window.__gye, o = {}, G = window.__grupo(15), { ox, oz, ux, uz, y0, k } = G;
        const tel = innerWidth < innerHeight;
        const dato = () => ({ k: g.gente.k, personas: G.M.length, con: G.M.filter((q) => q.h.m3).length, cuerpos: g.traffic.p3d.gente.length });
        window.__como(o, (o) => { o.dato = dato();
        o.grupo = window.__foto(window.__cam(ox - ux * (tel ? 1.6 : 0), y0 + 1.75 * k, oz - uz * (tel ? 1.6 : 0), ox + ux * 7 * k, y0 + 0.9 * k, oz + uz * 7 * k, tel ? 62 : 46));
        // de cerca, los de adelante de dos en dos
        for (let i = 0; i < 3; i++) { const p = G.M[i * 2], x = p.pos.x, z = p.pos.z; o['cerca' + (i + 1)] = window.__foto(window.__cam(x - ux * 3 * k, y0 + 1.5 * k, z - uz * 3 * k, x, y0 + 0.95 * k, z, tel ? 44 : 34)); }
        const p = G.M[7]; o.atras = window.__foto(window.__cam(ox + ux * 14 * k, y0 + 1.75 * k, oz + uz * 14 * k, ox + ux * 6 * k, y0 + 0.9 * k, oz + uz * 6 * k, tel ? 62 : 46)); void p; });
        return o;
      });
      if (r) { console.log(cual, lugar, JSON.stringify(r.dato)); if (cual === 'despues') check(`${lugar}: casi todos con su cuerpo`, r.dato.con >= r.dato.personas * 0.8, JSON.stringify(r.dato)); for (const n in r) if (n !== 'dato' && n !== 'antes') { guarda(`${et}-${lugar}-${n}-${cual}`, r[n]); if (r.antes) guarda(`${et}-${lugar}-${n}-antes`, r.antes[n]); } }
      // la calle como la ve quien juega
      await saca(page, () => { window.__gente(11, 400); window.__quieto(false); });
      await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/${et}-${lugar}-jugando-${cual}.png`, timeout: 90000 }).catch(() => {});
      check(`${cual} ${lugar}: sin errores en la consola`, errors.length === 0, errors.slice(0, 2).join(' | '));
      await ctx.close();
    }
  } else if (parte === 'vendedores') {
    const { ctx, page, errors } = await abre(base, 'en=seminario&hora=10.5');
    const r = await saca(page, () => {
      const g = window.__gye, P = g.player.pos, upd = g.barrio.update.bind(g.barrio), o = {}; window.__quieto(true); window.__semilla(5);
      for (const v of [...g.traffic.vehicles]) g.traffic.removeVehicle(v); for (const p of g.traffic.peds) g.traffic.crowd.remove(p.h); g.traffic.peds.length = 0;
      const x0 = P.x + 6, z0 = P.z + 3, y = P.y ?? 0; g.barrio.muestrario(x0, z0, y); for (let f = 0; f < 20; f++) { upd(1 / 30, P.x, P.z); if (f === 4) window.__reparte(); }
      const k = g.gente.k / 0.64;
      for (let i = 0; i < 6; i++) o['v' + (i + 1)] = window.__foto(window.__cam(x0 + i * 6 + 3 * k, y + 1.7 * k, z0 + 3.6 * k, x0 + i * 6, y + 0.95 * k, z0, 44));
      o.dato = { n: g.barrio.crowd.n, con: g.barrio.crowd.owners.filter((h) => h && h.m3).length }; return o;
    });
    if (r) { console.log(cual, JSON.stringify(r.dato)); for (const n in r) if (n !== 'dato') guarda(`${et}-${n}-${cual}`, r[n]); }
    check(`${cual}: sin errores en la consola`, errors.length === 0, errors.slice(0, 2).join(' | ')); await ctx.close();
  } else if (parte === 'mirones') {
    const { ctx, page, errors } = await abre(base, 'en=2030,-5745&hora=20');
    const r = await saca(page, () => {
      const g = window.__gye, C = g.missions.caf, T = g.traffic, o = {}; window.__quieto(true); window.__semilla(3);
      C.armaRuedo(); const k = g.gente.k / 0.64;
      for (let i = 0; i < 12; i++) { for (const p of C.ring) T.crowd.pose(p.h, p.x, g.suelo.heightAt(p.x, p.z), p.z, p.heading); if (i === 2) window.__reparte(2035.2, -5756.5); T.crowd.flush(1 / 30); }
      const x = 2035.2, z = -5756.5, y = g.suelo.heightAt(x, z);
      window.__como(o, (o) => { for (const [n, a] of [['a', 0.4], ['b', 2.2], ['c', 4.2]]) o[n] = window.__foto(window.__cam(x + Math.cos(a) * 0.8, y + 1.6 * k, z + Math.sin(a) * 0.8, x - Math.cos(a) * 6, y + 1.0 * k, z - Math.sin(a) * 6, innerWidth < innerHeight ? 72 : 60)); o.dato = { lejos: Math.round(Math.hypot(g.player.pos.x - x, g.player.pos.z - z)), ruedo: C.ring.length, con: C.ring.filter((p) => p.h.m3).length }; }); return o;
    });
    if (r) { console.log(cual, JSON.stringify(r.dato)); for (const n in r) if (n !== 'dato' && n !== 'antes') { guarda(`${et}-${n}-${cual}`, r[n]); if (r.antes) guarda(`${et}-${n}-antes`, r.antes[n]); } }
    check(`${cual}: sin errores en la consola`, errors.length === 0, errors.slice(0, 2).join(' | ')); await ctx.close();
  } else if (parte === 'medida') {
    const { ctx, page, errors } = await abre(base, 'en=-300,900&hora=12');
    for (const vista of ['baja', 'arriba']) {
      await page.evaluate((b) => window.__gye.setView(b), vista === 'baja');
      await page.waitForFunction((b) => (b ? window.__gye.lowView > 0.98 : window.__gye.lowView === 0), vista === 'baja', { timeout: 150000 }).catch(() => {});
      const m = await saca(page, (baja) => {
        const g = window.__gye, T = g.traffic, S = T.p3d, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4); window.__quieto(false); const upd = T.update.bind(T); window.__quieto(true);
        window.__gente(7); const med = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2), o = {};
        const pinta = (cam, n = 6) => { const cpu = [], gpu = []; let c = 0, t = 0; for (let i = 0; i < n; i++) { const t0 = performance.now(); T.crowd.repose(); S.emite(cam); T.crowd.flush(0); cpu.push(performance.now() - t0); R.info.autoReset = false; R.info.reset(); const t1 = performance.now(); window.__pinta(cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gpu.push(performance.now() - t1); c = R.info.render.calls; t = R.info.render.triangles; R.info.autoReset = true; } return { gente: med(cpu), cuadro: med(gpu), llamadas: c, triangulos: t }; };
        // el mismo cuadro con las variantes y sin ellas, dos veces cada uno: lo que cuestan, sin que cambie nada más
        const par = (n, cam, x, z) => { const mejor = (a) => a.sort((p, q) => p.cuadro - q.cuadro)[0], c = [], s = []; for (let v = 0; v < 2; v++) { window.__reparte(x, z); c.push(pinta(cam)); if (S.reparte) { window.__suelta(); s.push(pinta(cam)); } } window.__reparte(x, z); o[n] = mejor(c); if (s.length) o[n + 'Sin'] = mejor(s); };
        // la calle como está, con la cámara del juego
        T.camara = g.camera; par('calle', g.camera);
        // jugando, sin acomodar a nadie: de los que pasan a menos de 30 m, cuántos llevan cuerpo 3D
        { let vistos = 0, con = 0; const P = g.player.pos; for (let i = 0; i < 1800; i++) { upd(1 / 30, g.player); if (i % 30) continue; for (const p of T.peds) if (!p.dog && Math.hypot(p.pos.x - P.x, p.pos.z - P.z) < 30) { vistos++; if (p.h.m3) con++; } } o.jugando = { vistos, con }; }
        // lo que cuesta mover el tráfico y la gente
        const v = []; for (let i = 0; i < 240; i++) { const t0 = performance.now(); upd(1 / 30, g.player); v.push(performance.now() - t0); } o.mover = { mediana: med(v), peor: +v[Math.floor(v.length * 0.98)].toFixed(2) };
        // el peor caso: 15 personas juntas llenando el cuadro
        const { ox, oz, ux, uz, y0, k } = window.__grupo(15), tel = innerWidth < innerHeight;
        const cam = baja ? window.__cam(ox, y0 + 1.75 * k, oz, ox + ux * 7 * k, y0 + 0.9 * k, oz + uz * 7 * k, tel ? 62 : 46) : window.__cam(ox - ux * 6, y0 + 24, oz - uz * 6, ox + ux * 12, y0, oz + uz * 12, 42);
        par('grupo', cam, ox, oz); o.foto = window.__foto(cam); o.dato = { k: g.gente.k, personas: T.crowd.n, cuerpos: S.gente.length }; window.__quieto(false); return o;
      }, vista === 'baja');
      if (m) { guarda(`${et}-${vista}-${cual}`, m.foto); delete m.foto; report.push({ size, vista, cual, ...m }); console.log(JSON.stringify(report.at(-1))); }
    }
    check(`${cual}: sin errores en la consola`, errors.length === 0, errors.slice(0, 2).join(' | ')); await ctx.close();
  }
}
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 1));
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
