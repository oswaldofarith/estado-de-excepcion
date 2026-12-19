// Prueba de los hospitales y las ambulancias en un Chromium sin pantalla (computadora y teléfono): empieza en
// ?en=ambulancia, espera que se estacionen las ambulancias del Luis Vernaza, sube a una, prende la sirena
// (L o el botón Sirena), maneja un poco, y luego recorre los hospitales tomando una captura de cada uno.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-hospitals.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => {
  results.push({ size, name, ok, extra });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const info = (page) => page.evaluate(() => {
  const g = window.__gye, v = g.player.vehicle, a = g.ambulances;
  return { vans: a.vans.length, parked: a.vans.filter((x) => x.driver === 'amb').length, amb: !!(v && v.amb), siren: !!(v && v.siren), speed: v ? v.absSpeed : 0,
    keys: (document.getElementById('keys') || {}).innerText || '', toast: (document.getElementById('toast') || {}).innerText || '' };
});
// el jugador junto a la ambulancia estacionada más cercana, del lado de la acera
const besideVan = (page) => page.evaluate(() => {
  const g = window.__gye, p = g.player.pos;
  let best = null, bd = Infinity;
  for (const v of g.ambulances.vans) { const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); if (v.driver === 'amb' && d < bd) { bd = d; best = v; } }
  if (!best) return false;
  const fx = Math.cos(best.heading), fz = Math.sin(best.heading);
  p.x = best.pos.x + fz * 2.6; p.z = best.pos.z - fx * 2.6;
  return true;
});
// hospitales para la gira de capturas: [llave del lugar, sitio del modelo (o null si es de otro archivo)]
const TOUR = [
  ['vernaza', 'hosp-vernaza'], ['gilbert', 'hosp-gilbert'], ['paulson', 'hosp-paulson'], ['ponce', 'hosp-ponce'],
  ['guayaquil', 'hosp-guayaquil'], ['htmc', 'hosp-htmc'], ['panamericana', 'hosp-panamericana'], ['sanfrancisco', 'hosp-sanfrancisco'],
  ['kennedyalborada', null], ['clinicakennedy', null], ['omni', null], ['alcivar', null], ['iessceibos', null], ['hospitalguasmo', 'hospital'], ['icaza', 'hosp-icaza'],
];

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?en=ambulancia&hora=16', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  const start = await page.evaluate(() => { const g = window.__gye, q = g.landmarks.pos.vernaza; return q ? Math.hypot(g.player.pos.x - q[0], g.player.pos.z - q[1]) : -1; });
  check(size, '?en=ambulancia empieza junto al Luis Vernaza', start >= 0 && start < 200, `a ${start.toFixed(0)} m`);
  check(size, 'se arma el Luis Vernaza', await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((x) => x.key === 'hosp-vernaza'); return s && s.obj; }, 30000));
  check(size, 'se estacionan ambulancias cerca', await waitFor(page, () => window.__gye.ambulances.vans.some((v) => v.driver === 'amb'), 30000));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${size}-vernaza-llegada.png` });
  check(size, 'el jugador se para junto a una ambulancia', await besideVan(page));
  await page.waitForTimeout(1200);
  // guarda los avisos que salen al subir (el del lugar puede tapar al de la ambulancia)
  await page.evaluate(() => { const h = window.__gye.ambulances.hud, t = h.toast.bind(h); window.__toasts = []; h.toast = (m, ...r) => { window.__toasts.push(String(m)); return t(m, ...r); }; });
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  check(size, 'subir a la ambulancia', await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.amb, 6000));
  await page.waitForTimeout(800);
  let s = await info(page);
  const toasts = await page.evaluate(() => window.__toasts.join(' | '));
  check(size, 'aviso de la ambulancia', /Ambulancia/.test(toasts), toasts.replace(/<[^>]+>/g, ' ').slice(0, 100));
  if (tel) {
    check(size, 'aparece el botón Sirena', await page.evaluate(() => !document.getElementById('btn-amb').classList.contains('hidden')));
    await page.tap('#btn-amb');
  } else {
    check(size, 'la ayuda de teclas muestra L', /sirena/i.test(s.keys), s.keys.replace(/\s+/g, ' ').slice(0, 120));
    await page.keyboard.press('KeyL');
  }
  check(size, 'sirena y luces prendidas', await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.siren, 4000));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${size}-ambulancia-sirena.png` });
  if (!tel) {
    const x0 = await page.evaluate(() => { const v = window.__gye.player.vehicle; return [v.pos.x, v.pos.z]; });
    await page.keyboard.down('KeyW'); await page.waitForTimeout(5000);
    s = await info(page);
    await page.keyboard.up('KeyW');
    const moved = await page.evaluate((p) => { const v = window.__gye.player.vehicle; return Math.hypot(v.pos.x - p[0], v.pos.z - p[1]); }, x0);
    check(size, 'la ambulancia avanza', s.speed > 1 || moved > 4, `vel ${s.speed.toFixed(1)} m/s, ${moved.toFixed(1)} m`);
    await page.screenshot({ path: `${out}/${size}-ambulancia-saliendo.png` });
    await page.evaluate(() => window.__gye.daynight.skip(5));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${size}-ambulancia-noche.png` });
    await page.evaluate(() => window.__gye.daynight.skip(-5));
    await page.keyboard.press('KeyE');
    await waitFor(page, () => !window.__gye.player.vehicle, 5000);
    // gira por los hospitales y clínicas: cada uno se arma y tiene una ambulancia estacionada
    for (const [key, site] of TOUR) {
      const ok = await page.evaluate((k) => {
        const g = window.__gye, q = g.landmarks.pos[k];
        if (!q) return false;
        g.player.pos.x = q[0]; g.player.pos.z = q[1];
        return true;
      }, key);
      check(size, `?en=${key} existe`, ok);
      if (!ok) continue;
      if (site) check(size, `se arma ${key}`, await waitFor(page, (k) => { const x = window.__gye.landmarks.north.sites.find((y) => y.key === k); return x && x.obj; }, 30000, site));
      // una ambulancia estacionada cerca, o en un puesto del lugar (en los hospitales grandes la emergencia queda lejos de la entrada)
      const amb = await waitFor(page, () => {
        const g = window.__gye, p = g.player.pos;
        return g.ambulances.vans.some((v) => v.driver === 'amb' && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 80) ||
          (g.ambulances.spots || []).some((s) => s.van && s.van.driver === 'amb' && Math.hypot(s.x - p.x, s.z - p.z) < 220);
      }, 40000);
      // si quedó lejos, acércate a la ambulancia para la captura
      if (amb) await page.evaluate(() => {
        const g = window.__gye, p = g.player.pos;
        let van = null, bd = Infinity;
        for (const v of g.ambulances.vans) { const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); if (d < bd) { bd = d; van = v; } }
        if (van && bd > 60) { const k = 14 / bd; p.x = van.pos.x + (p.x - van.pos.x) * k; p.z = van.pos.z + (p.z - van.pos.z) * k; }
      });
      let why = '';
      if (!amb) why = await page.evaluate(async () => {
        const g = window.__gye, p = g.player.pos, a = g.ambulances;
        const spots = (a.spots || []).filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < 200);
        return spots.map((s) => `${s.name} d${Math.hypot(s.x - p.x, s.z - p.z).toFixed(0)} fit${s.fit ? 1 : 0} ok${s.ok ? 1 : 0} tries${s.tries || 0} wait${((s.wait || 0) - a.time).toFixed(1)} van${s.van ? s.van.driver : '-'} bl${g.world.blocked(s.x, s.z) ? 1 : 0}`).join('; ') + ` · vans ${a.vans.length} · ${JSON.stringify(a.dbg || {})} · carros ${g.traffic.vehicles.length}`;
      });
      check(size, `ambulancia estacionada en ${key}`, amb, why);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${out}/${size}-${key}.png` });
      // dónde quedó todo: el jugador, la ambulancia más cercana y el centro y alto del modelo
      const where = await page.evaluate((k) => {
        const g = window.__gye, p = g.player.pos;
        let van = null, bd = Infinity;
        for (const v of g.ambulances.vans) { const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); if (d < bd) { bd = d; van = v; } }
        const site = k && g.landmarks.north.sites.find((y) => y.key === k);
        let lo = Infinity, hi = -Infinity, sx = 0, sz = 0, n = 0;
        if (site && site.obj) site.obj.traverse((m) => {
          if (!m.isMesh || !m.geometry) return;
          m.geometry.computeBoundingSphere();
          const c = m.geometry.boundingSphere.center.clone().applyMatrix4(m.matrixWorld), r = m.geometry.boundingSphere.radius;
          if (r > 30) { lo = Math.min(lo, c.y - r); hi = Math.max(hi, c.y + r); sx += c.x; sz += c.z; n++; }
        });
        return `jugador ${p.x.toFixed(0)},${(p.y || 0).toFixed(1)},${p.z.toFixed(0)} · ambulancia a ${bd.toFixed(0)} m` + (n ? ` · modelo en ${(sx / n).toFixed(0)},${(sz / n).toFixed(0)} y ${lo.toFixed(0)}..${hi.toFixed(0)}` : '');
      }, site);
      console.log(`info [${size}] ${key}: ${where}`);
      // una vista más alta del lugar
      await page.keyboard.press('KeyC');
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/${size}-${key}-alto.png` });
      // el mural del Hospital del Niño: el jugador se para al otro lado de la Av. Quito, frente al mosaico
      if (key === 'icaza') {
        const m = await page.evaluate(() => {
          const g = window.__gye, site = g.landmarks.north.sites.find((y) => y.key === 'hosp-icaza');
          let mural = null;
          if (site && site.obj) site.obj.traverse((o) => { if (o.userData.mural) mural = o; });
          if (!mural) return '';
          const p = mural.getWorldPosition(mural.position.clone()), nx = Math.sin(mural.rotation.y), nz = Math.cos(mural.rotation.y);
          g.player.pos.x = p.x + nx * 34; g.player.pos.z = p.z + nz * 34;
          return `mural en ${p.x.toFixed(0)},${p.y.toFixed(0)},${p.z.toFixed(0)} mirando ${nx.toFixed(2)},${nz.toFixed(2)}`;
        });
        check(size, 'mural del Hospital del Niño', !!m, m);
        await page.waitForTimeout(5000);
        await page.screenshot({ path: `${out}/${size}-icaza-mural.png` });
      }
      await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC');
      await page.waitForTimeout(300);
    }
    // mapa M: los hospitales con su H
    await page.evaluate(() => { const g = window.__gye, q = g.landmarks.pos.vernaza; g.player.pos.x = q[0]; g.player.pos.z = q[1]; });
    await page.waitForTimeout(1500);
    await page.keyboard.press('KeyM');
    await waitFor(page, () => window.__gye.cityMap.isOpen && window.__gye.cityMap.data, 20000);
    for (let i = 0; i < 4; i++) { await page.keyboard.press('Equal'); await page.waitForTimeout(150); }
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${size}-mapa.png` });
    await page.keyboard.press('KeyM');
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push({ size, name: 'cuadros por segundo (swiftshader)', ok: true, extra: fps.toFixed(1) });
    console.log(`info [${size}] cuadros por segundo ${fps.toFixed(1)}`);
  }
  check(size, 'sin errores en la consola', errors.length === 0, [...new Set(errors)].slice(0, 6).join(' | '));
  await ctx.close();
}

fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
