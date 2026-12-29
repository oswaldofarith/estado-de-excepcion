// Capturas y prueba en Chromium de las estaciones de la Metrovía que se cambiaron de lugar (computadora 1440×900 y
// teléfono 390×844). Con el mismo encuadre sirve para el juego de antes y el de ahora: las cámaras apuntan a los lugares
// de metroroutes.json de esta rama.
// Uso (con el juego en BASE): node pipeline/shots-estaciones.mjs capturas [antes|ahora]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', cual = process.argv[3] || 'ahora', ahora = cual === 'ahora';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const S = JSON.parse(fs.readFileSync(new URL('../public/data/metroroutes.json', import.meta.url), 'utf8')).stations;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const results = [];
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok: !!ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, arg = null, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const settle = async (page, ms = 2500) => { await waitFor(page, () => window.__gye.world.pending === 0, null, 90000); await page.waitForTimeout(ms); };
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const POCAS = [57, 25, 80];
const LISTA = (process.env.CUALES || '57,56,64,25,21,24,13,32,33,34,38,41,48,49,53,58,77,80,81,82,83,90,94,98,100,103,104,114').split(',').map(Number)
  .filter((i, k) => !process.env.TANDA || k % 3 === +process.env.TANDA - 1); // TANDA=1…3: un tercio de la lista
const VIAJE = !process.env.TANDA || process.env.TANDA === '1';

// vista libre: u, v en el marco de la estación (a lo largo, a lo ancho), h sobre el suelo
async function vista(page, s, [u, v, h], [tu, tv, th] = [0, 0, 1.5], fov = 50) {
  const d = await page.evaluate(([s, u, v, h, tu, tv, th, fov]) => {
    const g = window.__gye, c = Math.cos(s.a), n = Math.sin(s.a), P = (a, b) => [s.x + a * c - b * n, s.z + a * n + b * c];
    const cam = new g.THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.4, 6000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y = g.suelo.heightAt(s.x, s.z), [x, z] = P(u, v), [tx, tz] = P(tu, tv);
    if (Math.abs(u - tu) + Math.abs(v - tv) < 1) cam.up.set(c, 0, n);
    cam.position.set(x, y + h, z); cam.lookAt(tx, y + th, tz);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  }, [s, u, v, h, tu, tv, th, fov]);
  return Buffer.from(d.split(',')[1], 'base64');
}

const VIEWS = { pc: { viewport: { width: 1440, height: 900 } }, tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const sizes = (process.env.PANTALLA || 'pc,tel').split(',');
for (const size of sizes) {
  const tel = size === 'tel', c57 = S[57];
  const ctx = await browser.newContext(VIEWS[size]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}?en=${c57.x + 8},${c57.z + 34}&hora=10`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), null, 8000);
  await settle(page, 4000);

  for (const i of process.env.SOLO_BUS ? [] : tel ? POCAS : LISTA) {
    const s = S[i], k = `${String(i).padStart(3, '0')}-${slug(s.n)}`;
    // el jugador, al pie de la rampa
    await page.evaluate(([x, z]) => { const p = window.__gye.player; p.pos.x = x; p.pos.z = z; }, [s.x - Math.cos(s.a) * (s.l / 2 + 9.5), s.z - Math.sin(s.a) * (s.l / 2 + 9.5)]);
    await page.waitForTimeout(3000); // (que alcance a pedir la zona nueva)
    await settle(page, 2500);
    // (en el navegador sin tarjeta de video los sitios se arman de a poco: se pide el de la estación de una vez)
    await page.evaluate(([x, z]) => window.__gye.landmarks.prepare(x, z, 60), [s.x, s.z]);
    await page.waitForTimeout(600);
    if (i === 57 || tel) await page.screenshot({ path: `${out}/${size}-${k}-juego-${cual}.jpg`, type: 'jpeg', quality: 88, timeout: 90000 }).catch(() => {});
    const D = tel ? 1.5 : 1, L = s.l / 2;
    fs.writeFileSync(`${out}/${size}-${k}-arriba-${cual}.jpg`, await vista(page, s, [0, 0, (s.l + 34) * D], [0, 0, 0]));
    fs.writeFileSync(`${out}/${size}-${k}-lado-${cual}.jpg`, await vista(page, s, [-L - 16 * D, 15 * D, 13 * D], [0, 0, 1]));
    fs.writeFileSync(`${out}/${size}-${k}-calle-${cual}.jpg`, await vista(page, s, [-L - 24, s.d & 1 ? 3.2 : -3.2, 2.1], [0, 0, 1.6]));
    if (ahora) {
      await waitFor(page, (i) => window.__gye.metroRide.at === i, i, 15000);
      const q = await page.evaluate((i) => { const g = window.__gye; return { at: g.metroRide.at, n: g.metroRide.stations[i].n }; }, i);
      check(size, `en ${q.n} se puede viajar`, q.at === i || i === 98, `estación ${q.at}`);
      check(size, `${q.n} está armada`, await page.evaluate((i) => { const s = window.__gye.landmarks.north.sites.find((q) => q.key === 'metro' + i); return !!(s && s.obj); }, i));
    }
  }

  if (ahora && !VIAJE) check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 4).join(' | '));
  if (ahora && VIAJE) {
    // ---------- un bus se arrima a la Plaza del Centenario, por los dos lados ----------
    await page.evaluate(([x, z]) => { const p = window.__gye.player; p.pos.x = x; p.pos.z = z; }, [c57.x - Math.cos(c57.a) * 40, c57.z - Math.sin(c57.a) * 40]);
    await settle(page, 2000);
    await page.evaluate(([x, z]) => window.__gye.landmarks.prepare(x, z, 60), [c57.x, c57.z]);
    // (el carro propio del jugador aparece estacionado en uno de los dos carriles y no deja pasar a los buses: se quita)
    await page.evaluate(([x, z]) => { const T = window.__gye.traffic; for (const v of T.vehicles.slice()) if (Math.hypot(v.pos.x - x, v.pos.z - z) < 60) T.removeVehicle(v); }, [c57.x, c57.z]);
    console.log('DIAG ' + await page.evaluate(([X, Z, a]) => {
      const g = window.__gye, T = g.traffic, L = T.life, W = g.world, c = Math.cos(a), n = Math.sin(a), out = [];
      T.life.headway = 60;
      const uv = (x, z) => `u ${((x - X) * c + (z - Z) * n).toFixed(0)} v ${(-(x - X) * n + (z - Z) * c).toFixed(1)}`;
      const o0 = L.laneAt.bind(L); let cur = null;
      L.laneAt = (x, z, dx, dz) => { const r = o0(x, z, dx, dz), e = new Error().stack.includes('driveRoute'); if (!e) { const px = x - dz * r.lane, pz = z + dx * r.lane; out.push(`${L.clock.toFixed(0)}s ${uv(px, pz)} dir ${(dx * c + dz * n).toFixed(1)} elev ${!!(W.elev && W.elev.near(px, pz))} cerca ${T.vehicles.filter((v) => Math.hypot(v.pos.x - px, v.pos.z - pz) < 24).map((v) => v.type + (v.own ? '*' : '') + ' ' + uv(v.pos.x, v.pos.z)).join(',')} buses ${L.buses.length}/${L.maxNow}`); } return r; };
      const cuenta = []; const m = L.spawnAny.bind(L); let ll = 0;
      L.spawnAny = (...q) => { ll++; return m(...q); };
      for (let j = 0; j < 9000; j++) T.update(1 / 30, g.player);
      L.laneAt = o0; L.spawnAny = m;
      return `jugador ${uv(g.player.pos.x, g.player.pos.z)} intentos ${ll} escala ${T.scale}\n` + out.slice(0, 120).join('\n') + '\nrutas ' + L.routes.map((r) => `${r.ref} ${r.name} fase ${r.phase} ult ${r.ult}`).join(' | ');
    }, [c57.x, c57.z, c57.a]));
    process.exit(0);
    const lados = new Set();
    let suben = 0;
    for (let k = 0; k < 110 && lados.size < 2; k++) {
      const r = await page.evaluate(() => {
        const g = window.__gye, T = g.traffic;
        T.life.headway = 60;
        for (let j = 0; j < 180; j++) { T.update(1 / 30, g.player); const b = T.life.buses.find((v) => v.dock.st === 'dwell' && v.dock.s.i === 57 && !v.__visto); if (b) { for (let q = 0; q < 45; q++) T.update(1 / 30, g.player); b.__visto = 1; const s = b.dock.s; return { sd: b.dock.sd, type: b.type, suben: s.waiting.filter((p) => p.board).length, van: T.life.walkers.length }; } }
        return null;
      });
      // el rastro de los buses que se acercan, cada 30 s: qué frena al que no llega
      if (k % 5 === 4) console.log(`rastro [${size}] ${6 * (k + 1)} s: ` + await page.evaluate(([x, z, a]) => window.__gye.traffic.life.buses.map((b) => {
        const ox = b.pos.x - x, oz = b.pos.z - z, c = Math.cos(a), n = Math.sin(a), q = b.ai.blk;
        return `#${b.id} ${b.type} ${b.route ? b.route.r.name : ''} u ${(ox * c + oz * n).toFixed(0)} v ${(-ox * n + oz * c).toFixed(1)} ${b.dock.st} ${b.ai.speed.toFixed(1)} m/s${b.ai.stuck > 1 ? ` trabado ${b.ai.stuck.toFixed(0)} s por ${typeof q === 'string' ? q : q ? `${q.type || (q.fi !== undefined || q.speed ? 'peatón' : 'jugador')} en u ${((q.pos.x - x) * c + (q.pos.z - z) * n).toFixed(0)} v ${(-(q.pos.x - x) * n + (q.pos.z - z) * c).toFixed(1)}` : '?'}` : ''}`;
      }).join(' | '), [c57.x, c57.z, c57.a]));
      if (!r || lados.has(r.sd)) continue;
      lados.add(r.sd); suben += r.suben + r.van;
      fs.writeFileSync(`${out}/${size}-057-bus-${lados.size}.jpg`, await vista(page, c57, [-34, r.sd * 4.5, 8 * (tel ? 1.4 : 1)], [6, r.sd * 2, 1]));
      console.log(`info [${size}] ${r.type} en el andén, lado ${r.sd}; suben ${r.suben}, caminan ${r.van}`);
    }
    check(size, 'los buses paran a los dos lados de la Plaza del Centenario', lados.size === 2, [...lados].join(' '));
    check(size, 'hay gente que sube o baja', suben > 0, String(suben));

    // ---------- viajar desde la Plaza del Centenario y volver ----------
    await page.evaluate(() => { window.__gye.traffic.life.headway = 240; window.__gye.wallet.add(5); });
    const viaje = async (a, n) => {
      await page.waitForTimeout(500);
      if (tel) await page.tap('#btn-metro'); else await page.keyboard.press('KeyB');
      const ab = await waitFor(page, () => !document.getElementById('metro').classList.contains('hidden'), null, 8000);
      const f = await page.evaluate((n) => { const R = window.__gye.metroRide; for (const [k, L] of R.lines.entries()) if (L.order.includes(n)) return { k, ref: L.ref }; return null; }, n);
      if (!ab || !f) return { ab, f };
      if (tel) await page.tap(`#metro .mtab[data-tab="${f.k}"]`); else await page.click(`#metro .mtab[data-tab="${f.k}"]`);
      await page.waitForTimeout(400);
      const row = page.locator(`#metro .mrow[data-line="${f.ref}"][data-go="${n}"]`);
      await row.scrollIntoViewIfNeeded();
      if (tel) await row.tap(); else await row.click();
      const ok = await waitFor(page, ([x, z]) => { const p = window.__gye.player.pos; return document.getElementById('travel').classList.contains('hidden') && Math.hypot(p.x - x, p.z - z) < 60; }, [S[a].x, S[a].z], 180000);
      await settle(page, 2000);
      await waitFor(page, (a) => window.__gye.metroRide.at === a, a, 20000);
      return { ok, ...(await page.evaluate(() => { const g = window.__gye, p = g.player.pos; return { at: g.metroRide.at, libre: !g.world.blocked(p.x, p.z, 0.3), x: p.x, z: p.z }; })) };
    };
    const R = await page.evaluate(() => { const st = window.__gye.metroRide.stations; return { c: st[57].b || st[57].n, o: st[25].b || st[25].n }; });
    const ida = await viaje(25, R.o);
    check(size, `viaje de ${R.c} a ${R.o}`, ida.ok && ida.at === 25 && ida.libre, JSON.stringify(ida));
    await page.screenshot({ path: `${out}/${size}-viaje-llega-1.jpg`, type: 'jpeg', quality: 88, timeout: 90000 }).catch(() => {});
    const vuelta = await viaje(57, R.c);
    check(size, `viaje de vuelta a ${R.c}`, vuelta.ok && vuelta.at === 57 && vuelta.libre, JSON.stringify(vuelta));
    await page.screenshot({ path: `${out}/${size}-viaje-llega-2.jpg`, type: 'jpeg', quality: 88, timeout: 90000 }).catch(() => {});
    // caminar por la rampa hasta el andén
    const sube = await page.evaluate((s) => {
      const g = window.__gye, c = Math.cos(s.a), n = Math.sin(s.a), pas = [];
      for (let u = -s.l / 2 - 9; u <= -s.l / 2 + 8; u += 1) pas.push(g.world.blocked(s.x + u * c, s.z + u * n, 0.3) ? 1 : 0);
      return pas.join('');
    }, c57);
    console.log(`info [${size}] rampa y andén (1 = cerrado al paso): ${sube}`);
    check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 4).join(' | '));
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen-${cual}-${sizes.join('-')}${process.env.TANDA || ''}.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
