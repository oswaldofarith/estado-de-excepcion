// Los nueve personajes de diciembre (calvo de guayabera … ñengoso) dentro del juego, en un Chromium sin pantalla: cada uno tal como llegó
// (parado de los cuatro lados, caminando, corriendo y los pies de cerca), seis variantes de cada uno, y la calle de día y de noche en los
// sitios donde salen. Uso (el juego en http://localhost:4173/): node pipeline/shots-personajes2.mjs capturas pc|tel retratos|variantes|dia|noche
import { chromium } from 'playwright';
import fs from 'node:fs';
const [, , out = 'capturas', size = 'pc', parte = 'retratos'] = process.argv, tel = size === 'tel'; fs.mkdirSync(out, { recursive: true });
const IDS = ['calvo-guayabera', 'mujer-trenzas', 'indigena-anaco', 'vendedora-jugos', 'mujer-atletica', 'senora-cartera', 'trabajador-cnel', 'joven-terno', 'nengoso'];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0; const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}-${parte}] ${n} ${x}`); };
const guarda = (n, u) => u && fs.writeFileSync(`${out}/${size}-${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));

const inPage = () => {
  const g = window.__gye, T = g.traffic, S = T.p3d, C = T.crowd, { randomLook, cuerpos, vendedora } = g.gente3d, real = g.look.render.bind(g.look), upd = T.update.bind(T), bar = g.barrio.update.bind(g.barrio), DT = 1 / 30;
  window.__quieto = (on) => { g.look.render = on ? () => {} : real; T.update = on ? () => {} : upd; g.barrio.update = on ? () => {} : bar; };
  window.__semilla = (a) => { window.__suerte = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const pinta = (cam) => { const K = g.look.composer; if (!K) return g.renderer.render(g.scene, cam); const ps = K.passes.filter((q) => q.camera === g.camera); ps.forEach((q) => { q.camera = cam; }); K.render(); ps.forEach((q) => { q.camera = g.camera; }); };
  const camara = (x, y, z, lx, ly, lz, fov) => { const c = g.camera.clone(); c.clearViewOffset(); c.fov = fov; c.near = 0.1; c.far = 1500; c.updateProjectionMatrix(); c.up.set(0, 1, 0); c.position.set(x, y, z); c.lookAt(lx, ly, lz); c.updateMatrixWorld(true); return c; };
  const toma = (cam) => { S.emite(cam); C.flush(0); if (g.barrio.crowd) g.barrio.crowd.flush(0); g.player.mesh.visible = false; pinta(cam); g.player.mesh.visible = true; return g.renderer.domElement; };
  window.__foto = (cam) => toma(cam).toDataURL('image/jpeg', 0.92); window.__cam = camara;
  const recorta = (ctx, cam, dx, w, h) => { const c = toma(cam), H = Math.min(c.height, (c.width * h) / w), W = (H * w) / h; ctx.drawImage(c, (c.width - W) / 2, (c.height - H) / 2, W, H, dx, 0, w, h); };
  // la vereda más cercana, sin carros ni gente
  window.__sitio = () => {
    const P = g.player.pos, l = T.peds.filter((p) => p.edge.drive && !p.edge.steps && Math.hypot(p.edge.b.x - p.edge.a.x, p.edge.b.z - p.edge.a.z) > 40).sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z)), e = l[0].edge, L = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z), ux = (e.b.x - e.a.x) / L, uz = (e.b.z - e.a.z) / L;
    for (const p of T.peds) C.remove(p.h); T.peds.length = 0;
    const ox = e.a.x + ux * L * 0.4, oz = e.a.z + uz * L * 0.4; for (const v of [...T.vehicles]) if (v !== g.player.vehicle && !v.own && Math.hypot(v.pos.x - ox, v.pos.z - oz) < 45) T.removeVehicle(v);
    return { ox, oz, ux, uz, k: g.gente.k / 0.64 };
  };
  const DONDE = { 'indigena-anaco': [-462, 364], 'trabajador-cnel': [-1079, -5069], 'mujer-atletica': [-1242, -1578], 'joven-terno': [-300, 900], 'calvo-guayabera': [-300, 900], nengoso: [-6032, 3500] };
  const KIND = { 'calvo-guayabera': 'man', 'trabajador-cnel': 'man', 'joven-terno': 'man', nengoso: 'man', 'senora-cartera': 'old' };
  // una persona a la que el juego le pondría ese cuerpo, vestida como en el barrio donde sale
  window.__crea = (id, variante) => {
    for (let i = 0; i < 4000; i++) {
      const h = C.add(randomLook(Math.random, { kind: KIND[id] || 'woman' })), d = DONDE[id] || [-1214, 4098]; C.dress(h, d[0], d[1]); if (id === 'vendedora-jugos') vendedora(h.look);
      if (!variante || cuerpos(h.look)[0] === id) { C.paint(h.i, h.look); h.look.phone = false; h.look.idles = ['rest']; if (S.viste(h, id, variante)) return h; }
      C.remove(h);
    }
    return null;
  };
  const y = (x, z) => g.suelo.heightAt(x, z) + (T.world.pisoY ? T.world.pisoY(x, z) : 0);
  const paso = (p, v, n) => { for (let i = 0; i < n; i++) { p.x += Math.cos(p.a) * v * DT * p.k; p.z += Math.sin(p.a) * v * DT * p.k; if (v) { p.ph = (p.ph || 0) + DT * (2 + v * 2.4); p.sw = Math.sin(p.ph) * Math.min(0.8, v * 0.18); p.bo = Math.abs(Math.cos(p.ph)) * Math.min(0.06, v * 0.01); } else p.sw = p.bo = 0; C.flush(DT); C.pose(p.h, p.x, y(p.x, p.z), p.z, p.a, p.sw, p.bo); } };
  window.__retrato = (id, q) => {
    const h = window.__crea(id, false); if (!h) return null; const w = 330, H = 680, c = document.createElement('canvas'); c.width = w * 10; c.height = H; const ctx = c.getContext('2d'), { k } = q, p = { h, k, x: q.ox, z: q.oz, a: Math.atan2(q.uz, q.ux) }; let n = 0;
    const ve = (a0, d = 6, al = 1.15, mi = 0.86, fov = 20) => { const a = p.a + a0; recorta(ctx, camara(p.x + Math.cos(a) * d * k, y(p.x, p.z) + al * k, p.z + Math.sin(a) * d * k, p.x, y(p.x, p.z) + mi * k, p.z, fov), w * n++, w, H); };
    paso(p, 0, 40); ve(0); ve(1.57); ve(Math.PI); ve(-1.57); ve(0.7, 2.2, 0.55, 0.14, 24);
    paso(p, 1.25, 40); p.x = q.ox; p.z = q.oz; paso(p, 1.25, 1); ve(1.57); paso(p, 1.25, 8); ve(0.5); paso(p, 1.25, 7); ve(2.4); p.x = q.ox; p.z = q.oz; paso(p, 4.4, 34); p.x -= Math.cos(p.a) * 4 * k; p.z -= Math.sin(p.a) * 4 * k; paso(p, 4.4, 1); ve(1.57); paso(p, 4.4, 6); ve(0.5);
    C.remove(h); return c.toDataURL('image/jpeg', 0.9);
  };
  window.__variantes = (id, q, n = 6) => {
    const { k, ux, uz } = q, c = document.createElement('canvas'); c.width = 1500; c.height = 720; const l = [], a = Math.atan2(-uz, -ux), dat = [];
    for (let i = 0; i < n; i++) { const h = window.__crea(id, true); if (!h) return null; const b = (i - (n - 1) / 2) * 0.98 * k; l.push({ h, k, x: q.ox - uz * b, z: q.oz + ux * b, a: a + ((i * 7) % 3 - 1) * 0.25 }); dat.push([h.look.shirt, h.look.pants, h.look.skin, h.look.hair]); }
    for (let i = 0; i < 30; i++) for (const p of l) { p.sw = p.bo = 0; if (!i) C.flush(DT); C.pose(p.h, p.x, y(p.x, p.z), p.z, p.a, 0, 0); if (p === l[n - 1]) C.flush(DT); }
    recorta(c.getContext('2d'), camara(q.ox - ux * 8 * k, y(q.ox, q.oz) + 1.25 * k, q.oz - uz * 8 * k, q.ox, y(q.ox, q.oz) + 0.9 * k, q.oz, innerWidth < innerHeight ? 70 : 20.5), 0, 1500, 720);
    for (const p of l) C.remove(p.h); return { foto: c.toDataURL('image/jpeg', 0.92), dat };
  };
  window.__reparte = (x = g.player.pos.x, z = g.player.pos.z) => { S.t0 = 0; S.revisa(T.peds, x, z, 0); for (let i = 0; i < 3; i++) { S.t0 = 0; S.reparte(T.multitudes, x, z, null); } };
  window.__calle = (nuevos) => {
    window.__quieto(true); for (const p of T.peds) C.remove(p.h); T.peds.length = 0; S.t0 = 0; for (let i = 0; i < 700; i++) upd(DT, g.player); window.__reparte();
    const P = g.player.pos, con = {}; for (const c of S.gente) con[c.id] = (con[c.id] || 0) + 1;
    const l = T.peds.filter((p) => p.h.m3 && !p.nino && !p.dog).sort((a, b) => nuevos.includes(b.h.m3.cuerpo.id) - nuevos.includes(a.h.m3.cuerpo.id)), ya = {}, M = l.filter((p) => { const i = p.h.m3.cuerpo.id; ya[i] = (ya[i] || 0) + 1; return ya[i] < 4; }).slice(0, 12);
    if (!M.length) return { con };
    const e0 = T.peds.filter((p) => p.edge.drive && !p.edge.steps && Math.hypot(p.edge.b.x - p.edge.a.x, p.edge.b.z - p.edge.a.z) > 35).sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z))[0].edge, L = Math.hypot(e0.b.x - e0.a.x, e0.b.z - e0.a.z), ux = (e0.b.x - e0.a.x) / L, uz = (e0.b.z - e0.a.z) / L, k = g.gente.k / 0.64, s = e0.w / 2 + 1.6, ox = e0.a.x + ux * L * 0.3 - uz * s, oz = e0.a.z + uz * L * 0.3 + ux * s;
    for (const v of [...T.vehicles]) if (v !== g.player.vehicle && !v.own && Math.hypot(v.pos.x - ox, v.pos.z - oz) < 14) T.removeVehicle(v);
    for (const p of [...T.peds]) if (!M.includes(p) && Math.hypot(p.pos.x - ox, p.pos.z - oz) < 26) { C.remove(p.h); T.peds.splice(T.peds.indexOf(p), 1); }
    // caminando por la vereda, unos vienen y otros van
    M.forEach((p, i) => { const a = (3.6 + i * 1.15) * k, b = ((i * 3) % 4 - 2.1) * 0.68 * k; p.q = { h: p.h, k, x: ox + ux * a - uz * b, z: oz + uz * a + ux * b, a: Math.atan2(uz, ux) + (i % 3 === 2 ? 0 : Math.PI) + (i % 2 ? 0.2 : -0.15), ph: i }; p.pos.x = p.q.x; p.pos.z = p.q.z; });
    for (let i = 0; i < 12; i++) M.forEach((p) => { const q = p.q; q.x -= Math.cos(q.a) * 0; C.pose(p.h, (q.x += Math.cos(q.a) * 0.03), y(q.x, q.z), (q.z += Math.sin(q.a) * 0.03), q.a, 0.2, 0.01); if (p === M[M.length - 1]) C.flush(DT); });
    const t = innerWidth < innerHeight, f = window.__foto(camara(ox - ux * 1.2 * k, y(ox, oz) + 1.7 * k, oz - uz * 1.2 * k, ox + ux * 7 * k, y(ox, oz) + 0.85 * k, oz + uz * 7 * k, t ? 60 : 42));
    return { con, foto: f, ids: M.map((p) => p.h.m3.cuerpo.id) };
  };
};
async function abre(q, vp) {
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: vp });
  if (!tel) await ctx.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
  await ctx.addInitScript(() => { const real = Math.random; Math.random = () => (window.__suerte ? window.__suerte() : real()); });
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(200000);
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 900)); });
  await page.goto(`${process.env.BASE || 'http://localhost:4173/'}?${q}&vista=baja${tel ? '' : '&calidad=alta'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000); await page.evaluate(inPage);
  check('los nueve se bajan', await page.waitForFunction((ids) => ids.map((i) => window.__gye.traffic.p3d.baja(i)).every(Boolean), IDS, { timeout: 90000 }).then(() => true, () => false));
  return { ctx, page, errors };
}
const saca = (page, fn, a) => page.evaluate(fn, a).catch((e) => { check('en la página', false, String(e).split('\n').slice(0, 3).join(' ')); return null; });
if (parte === 'retratos' || parte === 'variantes') {
  const { ctx, page, errors } = await abre('en=-1214,4098&hora=13', parte === 'retratos' ? { width: 700, height: 1000 } : { width: 1500, height: 720 });
  await saca(page, () => { window.__quieto(true); window.__semilla(4); window.__q = window.__sitio(); });
  for (const id of IDS) {
    const r = await saca(page, ([id, v]) => (v ? window.__variantes(id, window.__q) : window.__retrato(id, window.__q)), [id, parte === 'variantes']); check(`${id}`, !!r, r && r.dat ? JSON.stringify(r.dat) : '');
    if (r) guarda(`${parte}-${id}`, r.foto || r);
  }
  check('sin errores en la consola', !errors.length, errors.slice(0, 2).join(' | ')); await ctx.close();
} else for (const [lugar, en] of [['centro', '-300,900'], ['mercado', '-462,350'], ['cnel', '-1079,-5130'], ['gimnasio', '-1242,-1578'], ['barrio', '-1214,4098']]) {
  if (parte === 'noche' && ['gimnasio', 'mercado'].includes(lugar)) continue;
  const { ctx, page, errors } = await abre(`en=${en}&hora=${parte === 'noche' ? 20.5 : 12}`, { width: 1280, height: 760 });
  const r = await saca(page, ([ids, quien]) => { let r; for (let i = 9; i < (innerWidth < innerHeight ? 25 : 15); i++) { window.__semilla(i); r = window.__calle(ids); if (r.ids && r.ids.some((k) => (quien ? k === quien : ids.includes(k)))) break; } window.__quieto(false); return r; }, [IDS, { mercado: 'indigena-anaco', cnel: 'trabajador-cnel' }[lugar] || null]);
  if (r) { guarda(`${parte}-${lugar}`, r.foto); check(`${lugar}: salen los nuevos`, !!r.ids && r.ids.some((i) => IDS.includes(i)), JSON.stringify(r.con)); }
  if (parte === 'dia' && lugar !== 'gimnasio' || lugar === 'centro') { await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/${size}-${parte}-${lugar}-jugando.png`, timeout: 90000 }).catch(() => {}); }
  check(`${lugar}: sin errores en la consola`, !errors.length, errors.slice(0, 2).join(' | ')); await ctx.close();
}
await browser.close(); console.log(fails ? `\n${fails} fallas` : '\nTodo bien'); process.exit(fails ? 1 : 0);
