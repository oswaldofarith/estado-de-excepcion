// Prueba de los trabajos y las gasolineras en un Chromium sin pantalla (computadora y teléfono):
// empieza en ?en=gasolinera con $5, sube al Deepal, lo para junto a los surtidores, abre el menú con G
// (o ⛽) y carga con lo que alcanza; luego, en ?en=bomberos, sube a un camión, empieza el turno con J (o
// el botón Trabajo), llega al incendio y lo apaga hasta cobrar; por último prueba una carrera de taxi.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-jobs.mjs capturas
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
const money = (page) => page.evaluate(() => window.__gye.wallet.money);
const start = async (page, tel, q) => {
  await page.goto(base + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(3000);
};
// sube al vehículo dado: el jugador se para al lado y presiona E (o toca Subir)
const board = async (page, tel, pick) => {
  const ok = await page.evaluate((pick) => {
    const g = window.__gye, P = g.player;
    const v = pick === 'own' ? g.ownCar : pick === 'taxi' ? g.traffic.vehicles.filter((q) => q.t.taxi && !q.dead).sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z))[0]
      : (g.fire.stations.find((s) => s.key === 'cia2') || {}).slots?.[0];
    if (!v) return false;
    window.__pick = v;
    v.vel.x = v.vel.z = 0;
    if (v.ai) v.ai.stopT = 99;
    P.pos.x = v.pos.x - Math.sin(v.heading) * (v.t.W / 2 + 1); P.pos.z = v.pos.z + Math.cos(v.heading) * (v.t.W / 2 + 1);
    return true;
  }, pick);
  if (!ok) return false;
  await waitFor(page, () => window.__gye.player.near === window.__pick, 4000);
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  return waitFor(page, () => window.__gye.player.vehicle === window.__pick, 6000);
};

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // ---------- gasolinera ----------
  await start(page, tel, '?en=gasolinera&hora=16');
  check(size, 'empieza con $5', (await money(page)) === 5, await page.textContent('#money'));
  const st = await page.evaluate(() => { const f = window.__gye.fuel, s = f.stations.find((q) => q.obj && !q.ev); return s ? { x: s.x, z: s.z, n: s.label, built: !!s.obj } : null; });
  check(size, 'la gasolinera se arma cerca', !!st, st ? st.n : '');
  await page.screenshot({ path: `${out}/${size}-0-llegada.png` });
  check(size, 'subir al Deepal', await board(page, tel, 'own'));
  check(size, 'aparece el indicador de batería', await page.evaluate(() => !document.getElementById('fuel').classList.contains('hidden') && /⚡/.test(document.getElementById('fuel-txt').textContent)), await page.textContent('#fuel-txt'));
  // lo estaciona junto a la isla
  await page.evaluate(() => {
    const g = window.__gye, f = g.fuel, v = g.player.vehicle;
    const s = f.stations.filter((q) => !q.ev).sort((a, b) => Math.hypot(a.x - v.pos.x, a.z - v.pos.z) - Math.hypot(b.x - v.pos.x, b.z - v.pos.z))[0];
    const [x, z] = s.f.P(0, 0.7 + 3.3 / 2);
    v.pos.x = x; v.pos.z = z; v.heading = s.f.a; v.vel.x = v.vel.z = 0; v.sync();
  });
  check(size, 'detecta que está en la gasolinera', await waitFor(page, () => window.__gye.fuel.at && document.getElementById('btn-fuel').classList.contains('on'), 5000));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${size}-1-surtidores.png` });
  if (tel) await page.tap('#btn-fuel'); else await page.keyboard.press('KeyG');
  check(size, 'se abre el menú de la gasolinera', await waitFor(page, () => !document.getElementById('shop').classList.contains('hidden'), 3000));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${size}-2-menu.png` });
  const f0 = await page.evaluate(() => window.__gye.player.vehicle.fuel);
  if (tel) await page.tap('#shop .shop-row[data-n="1"]'); else await page.keyboard.press('Digit1');
  await page.waitForTimeout(500);
  const f1 = await page.evaluate(() => window.__gye.player.vehicle.fuel);
  const m1 = await money(page);
  check(size, 'carga la batería con lo que alcanza', f1 > f0 && m1 < 5, `${Math.round(f0 * 100)}% → ${Math.round(f1 * 100)}% · quedan $${m1}`);
  await page.screenshot({ path: `${out}/${size}-3-cargado.png` });
  if (tel) await page.tap('#shop .close'); else await page.keyboard.press('Escape');
  check(size, 'se cierra el menú', await waitFor(page, () => document.getElementById('shop').classList.contains('hidden'), 3000));

  // ---------- bombero ----------
  await start(page, tel, '?en=bomberos&hora=16');
  await waitFor(page, () => { const q = window.__gye.fire.stations.find((x) => x.key === 'cia2'); return q && q.obj && q.slots.filter(Boolean).length === 2; }, 30000);
  check(size, 'subir al camión de bomberos', await board(page, tel, 'truck'));
  check(size, 'aparece el botón Trabajo', await page.evaluate(() => !document.getElementById('btn-job').classList.contains('hidden')));
  if (!tel) check(size, 'la ayuda de teclas muestra J y G', await waitFor(page, () => /trabajar/.test(document.getElementById('keys').innerText) && /gasolinera/.test(document.getElementById('keys').innerText), 5000),
    await page.evaluate(() => document.getElementById('keys').innerText.replace(/\s+/g, ' ').slice(0, 300)));
  if (tel) await page.tap('#btn-job'); else await page.keyboard.press('KeyJ');
  check(size, 'empieza el turno de bombero', await waitFor(page, () => window.__gye.jobs.job && window.__gye.jobs.job.kind === 'fire' && !document.getElementById('job').classList.contains('hidden'), 4000));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${size}-4-llamada.png` });
  const m2 = await money(page);
  // llega al incendio
  await page.evaluate(() => {
    const g = window.__gye, j = g.jobs.job, v = g.player.vehicle;
    const dx = j.sp.x - j.tx, dz = j.sp.z - j.tz, l = Math.hypot(dx, dz) || 1;
    v.pos.x = j.tx + (dx / l) * 14; v.pos.z = j.tz + (dz / l) * 14; v.heading = Math.atan2(-dz, -dx); v.vel.x = v.vel.z = 0; v.sync();
  });
  await waitFor(page, () => window.__gye.world.pending === 0, 30000);
  check(size, 'el chorro de agua empieza', await waitFor(page, () => window.__gye.jobs.job && window.__gye.jobs.job.stage === 'spray', 6000));
  await page.waitForTimeout(7000); // la cámara llega volando después del salto
  console.log(`info [${size}] escena del incendio`, JSON.stringify(await page.evaluate(() => {
    const g = window.__gye, j = g.jobs.job, v = g.player.vehicle, D = g.damage, r = (n) => Math.round(n * 10) / 10;
    const live = (P) => { let n = 0; for (let i = 0; i < P.n; i++) if (P.life[i] > 0) n++; return n; };
    return { camion: [r(v.pos.x), r(v.y), r(v.pos.z), r(v.heading)], fuego: [r(j.tx), r(j.fy ?? -1), r(j.tz)], put: r(j.put), llamas: live(D.flames), humo: live(D.smoke), agua: live(D.water), fps: g.fps ?? null, visible: v.mesh ? v.mesh.visible : null };
  })));
  await page.screenshot({ path: `${out}/${size}-5-apagando.png` });
  // el navegador de prueba dibuja pocos cuadros por segundo: adelanta el chorro para no esperar minutos
  await page.evaluate(() => { const j = window.__gye.jobs.job; if (j && j.put < 0.9) j.put = 0.9; });
  check(size, 'apaga el fuego y cobra', await waitFor(page, (m) => window.__gye.wallet.money > m, 15000, m2), `$${m2} → $${await money(page)}`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${size}-6-cobrado.png` });
  if (tel) await page.tap('#btn-job'); else await page.keyboard.press('KeyJ');
  check(size, 'deja el turno', await waitFor(page, () => !window.__gye.jobs.shift, 3000));

  // ---------- taxi (si hay uno cerca) ----------
  await page.evaluate(() => { const g = window.__gye; if (g.player.vehicle) { g.player.vehicle.vel.x = g.player.vehicle.vel.z = 0; } });
  await page.waitForTimeout(1200);
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  await waitFor(page, () => !window.__gye.player.vehicle, 4000);
  // si no pasa un taxi cerca, se pone uno en la calle junto al jugador
  const hasTaxi = await page.evaluate(() => {
    const g = window.__gye, T = g.traffic;
    if (T.vehicles.some((q) => q.t.taxi && !q.dead && Math.hypot(q.pos.x - g.player.pos.x, q.pos.z - g.player.pos.z) < 400)) return true;
    const V = (T.vehicles[0] || g.ownCar).constructor, P = g.player.pos;
    const v = new V(T.world, 'm_kia_soluto_tx', P.x + 6, P.z, 0);
    T.addVehicle(v);
    return true;
  });
  if (hasTaxi && await board(page, tel, 'taxi')) {
    if (tel) await page.tap('#btn-job'); else await page.keyboard.press('KeyJ');
    const ok = await waitFor(page, () => window.__gye.jobs.job && window.__gye.jobs.job.kind === 'taxi', 4000);
    check(size, 'empieza el turno de taxista', ok);
    if (ok) {
      const m3 = await money(page);
      const toTarget = () => page.evaluate(() => {
        const g = window.__gye, j = g.jobs.job, v = g.player.vehicle;
        if (!j) return;
        v.pos.x = j.tx + Math.cos(j.sp.h + Math.PI / 2) * 3; v.pos.z = j.tz + Math.sin(j.sp.h + Math.PI / 2) * 3; v.vel.x = v.vel.z = 0; v.sync();
      });
      // el taxi a D metros del punto, a lo largo de la calle
      const away = (D) => page.evaluate((D) => {
        const g = window.__gye, j = g.jobs.job, v = g.player.vehicle;
        if (!j) return;
        const a = (j.sp.h || 0) + Math.PI / 2;
        v.pos.x = j.tx + Math.cos(a) * D; v.pos.z = j.tz + Math.sin(a) * D; v.heading = a + Math.PI; v.vel.x = v.vel.z = 0; v.sync();
      }, D);
      const look = () => page.evaluate(() => { const g = window.__gye; return { mark: g.jobs.marks.kind, vis: g.jobs.marks.group.visible, mm: g.jobs.hud && g.jobs.hud.dest && g.jobs.hud.dest.look, arrow: !document.getElementById('job-arrow').classList.contains('hidden') }; });
      let L = await look();
      check(size, 'el cliente lleva su flecha y su marca amarilla en el minimapa', L.mark === 'pick' && L.vis && L.mm === 'pick', JSON.stringify(L));
      // lejos y fuera de la pantalla: la flecha del borde señala hacia el cliente
      await away(260);
      await waitFor(page, () => window.__gye.world.pending === 0, 30000);
      await page.waitForTimeout(5000);
      check(size, 'de lejos, una flecha en el borde señala al cliente', await waitFor(page, () => !document.getElementById('job-arrow').classList.contains('hidden'), 8000));
      await page.screenshot({ path: `${out}/${size}-7a-flecha-borde.png` });
      // cerca, fuera del radio de subida, para que la cámara llegue y se vea al cliente esperando
      await away(22);
      await waitFor(page, () => window.__gye.world.pending === 0, 30000);
      await page.waitForTimeout(6000);
      check(size, 'el cliente aparece haciendo señas', await page.evaluate(() => window.__gye.jobs.people.some((p) => p.g && p.g.userData.arm)));
      await page.screenshot({ path: `${out}/${size}-7-pasajero.png` });
      await toTarget();
      // nada del bloque de arriba se tapa: dinero, alerta policial, panel del trabajo y aviso
      const lay = await page.evaluate(() => {
        const al = document.getElementById('alert'); al.classList.add('on');
        const hint = document.getElementById('hint'); hint.classList.add('show'); window.__gye.jobs.pt = 7; window.__gye.jobs.paintPanel();
        const R = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
        const o = { dash: R('dash'), alert: R('alert'), job: R('job'), hint: R('hint') };
        al.classList.remove('on');
        return o;
      });
      const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
      const ks = Object.keys(lay), bad = [];
      for (let a = 0; a < ks.length; a++) for (let b = a + 1; b < ks.length; b++) if (hit(lay[ks[a]], lay[ks[b]])) bad.push(ks[a] + '/' + ks[b]);
      check(size, 'el dinero, la alerta, el trabajo y el aviso no se tapan', bad.length === 0, bad.join(' ') || JSON.stringify(lay));
      check(size, 'el pasajero se sube', await waitFor(page, () => window.__gye.jobs.job && window.__gye.jobs.job.stage === 'ride', 40000));
      L = await look();
      check(size, 'el destino queda marcado en verde', L.mark === 'drop' && L.vis && L.mm === 'drop', JSON.stringify(L));
      // la marca de llegada, puesta un momento delante del taxi para verla de cerca en la captura
      await page.evaluate(() => {
        const g = window.__gye, v = g.player.vehicle;
        g.jobs.marks.show('drop', v.pos.x + Math.cos(v.heading) * 16, v.pos.z + Math.sin(v.heading) * 16, 12, '🏁');
      });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${out}/${size}-8a-destino.png` });
      await page.evaluate(() => window.__gye.jobs.mark());
      await toTarget();
      check(size, 'cobra la carrera', await waitFor(page, (m) => window.__gye.wallet.money > m, 30000, m3), `$${m3} → $${await money(page)}`);
      await page.screenshot({ path: `${out}/${size}-8-carrera.png` });
      L = await look();
      check(size, 'al cobrar se quitan las marcas', !L.vis && !L.arrow && !L.mm, JSON.stringify(L));
    }
  } else console.log(`info [${size}] no había un taxi cerca para probar`);
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
