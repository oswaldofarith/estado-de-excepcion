// Recorrido general en busca de fallos (Chromium sin pantalla, WebGL por software), en computadora y teléfono:
// subir y bajar del Deepal midiendo cuánto tarda (y los cuadros por segundo), manejar, teléfono, mapa, opciones,
// controles, créditos, administración, noche con lluvia y un paseo por los lugares del juego (teletransporte),
// anotando los errores de la consola de cada paso. Escribe revision.json y capturas en la carpeta dada.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-revision.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const PLACES = +(process.env.PLACES || 45);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = { checks: [], errors: [], places: [], timings: {} };
let fails = 0;
const check = (size, name, ok, extra = '') => {
  report.checks.push({ size, name, ok, extra });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = async (page, path) => { try { await page.screenshot({ path, type: 'jpeg', quality: 70, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const fps = (page, ms = 2000) => page.evaluate((ms) => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(+(n / (ms / 1000)).toFixed(1)); }; requestAnimationFrame(f); }), ms);
const vis = (page, id) => page.evaluate((i) => { const e = document.getElementById(i); return !!e && !e.classList.contains('hidden'); }, id);

async function open(ctx, q, tag, size) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => { const s = String(e); errs.push(s); report.errors.push({ size, tag: page.__tag || tag, kind: 'pageerror', msg: s.slice(0, 400), stack: (e.stack || '').split('\n').slice(0, 6).join(' | ') }); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { const s = m.text(); if (m.type() === 'error') errs.push(s); report.errors.push({ size, tag: page.__tag || tag, kind: m.type(), msg: s.slice(0, 400) }); } });
  page.__tag = tag;
  const t0 = Date.now();
  await page.goto(base + q, { waitUntil: 'load' });
  const ok = await waitFor(page, () => !document.getElementById('play').disabled, 300000);
  report.timings[`${size}:${tag}:carga`] = Date.now() - t0;
  if (!ok) check(size, `${tag}: la ciudad termina de cargar`, false, await page.evaluate(() => document.getElementById('loading') && document.getElementById('loading').textContent));
  return { page, errs };
}
async function play(page, phone) {
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  const ok = await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), 10000);
  await page.waitForTimeout(2500);
  return ok;
}
const pstate = (page) => page.evaluate(() => {
  const g = window.__gye, p = g.player, e = p.entering;
  return { inCar: !!p.vehicle, own: p.vehicle === g.ownCar, entering: e ? { t: +e.t.toFixed(2), dur: +(e.dur || 0).toFixed(2), own: e.v === g.ownCar } : null,
    near: p.near ? (p.near === g.ownCar ? 'propio' : (p.near.type || p.near.t?.name || '?')) : null, speed: +(p.vehicle ? p.vehicle.absSpeed : p.speed).toFixed(2),
    act: p.mesh.userData.act || null, busy: +(p.busyT || 0).toFixed(2), x: Math.round(p.pos.x), z: Math.round(p.pos.z) };
});

// ---------- 1) subir, manejar y bajar; menús ----------
async function basics(size, ctxOpts, phone) {
  const ctx = await browser.newContext(ctxOpts);
  const { page, errs } = await open(ctx, '?hora=10&lluvia=no', 'inicio', size);
  await shot(page, `${out}/${size}-01-portada.jpg`);
  check(size, 'portada: Jugar empieza', await play(page, phone));
  const f0 = await fps(page);
  report.timings[`${size}:fps-a-pie`] = f0;
  let s = await pstate(page);
  console.log(`[${size}] a pie al empezar`, JSON.stringify(s), 'fps', f0);
  const ownInfo = await page.evaluate(() => { const g = window.__gye, c = g.ownCar, p = g.player; return c ? { d: +Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z).toFixed(1), lift: c.lift || 0, inTraffic: g.traffic.vehicles.includes(c), dead: !!c.dead } : null; });
  check(size, 'el Deepal está al lado al empezar', !!ownInfo && ownInfo.d < 12 && ownInfo.inTraffic, JSON.stringify(ownInfo));
  check(size, 'al empezar el carro cercano es el Deepal', s.near === 'propio', String(s.near));
  await shot(page, `${out}/${size}-02-a-pie.jpg`);
  // subir: se mide el tiempo hasta quedar adentro, y el tiempo del juego que pasa (dt máximo por cuadro)
  const t0 = Date.now();
  if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  const samples = [];
  let inside = false;
  for (let i = 0; i < 40 && !inside; i++) {
    await page.waitForTimeout(750);
    s = await pstate(page);
    samples.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s.entering ? `entrando t=${s.entering.t}/${s.entering.dur}` : s.inCar ? 'adentro' : 'a pie'} act=${s.act}`);
    inside = s.inCar;
  }
  report.timings[`${size}:subir-ms`] = Date.now() - t0;
  console.log(`[${size}] subir:`, samples.join(' · '));
  check(size, 'sube al Deepal (con tiempo de sobra)', inside && s.own, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (inside && !phone) {
    await page.keyboard.down('KeyW');
    await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.absSpeed > 2, 30000);
    s = await pstate(page);
    await page.keyboard.up('KeyW');
    check(size, 'W acelera', s.speed > 2, `${s.speed} m/s`);
    report.timings[`${size}:fps-manejando`] = await fps(page);
    await shot(page, `${out}/${size}-03-manejando.jpg`);
    await page.keyboard.down('Space');
    await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.absSpeed < 0.3, 30000);
    await page.keyboard.up('Space');
    await waitFor(page, () => (window.__gye.player.stoppedT || 0) > 0.5, 30000);
  }
  if (inside) {
    if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
    check(size, 'se baja del carro', await waitFor(page, () => !window.__gye.player.vehicle, 15000));
    await waitFor(page, () => !window.__gye.player.mesh.userData.act, 30000);
  }
  // caminar
  if (!phone) {
    const p0 = await page.evaluate(() => ({ ...window.__gye.player.pos }));
    await page.keyboard.down('KeyW');
    await waitFor(page, (a) => Math.hypot(window.__gye.player.pos.x - a.x, window.__gye.player.pos.z - a.z) > 1, 30000, p0);
    await page.keyboard.up('KeyW');
    const p1 = await page.evaluate(() => ({ ...window.__gye.player.pos }));
    check(size, 'camina con W', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1, `${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)} m`);
  }
  // la policía te atrapa en el carro: te bajan y el personaje queda de pie, no sentado en el aire
  await page.evaluate(() => { const g = window.__gye, c = g.ownCar, p = g.player; p.pos.x = c.pos.x - Math.sin(c.heading) * 2.2; p.pos.z = c.pos.z + Math.cos(c.heading) * 2.2; });
  await waitFor(page, () => window.__gye.player.near === window.__gye.ownCar, 20000);
  if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  if (await waitFor(page, () => window.__gye.player.vehicle === window.__gye.ownCar, 45000)) {
    const b0 = await page.evaluate(() => { const g = window.__gye; g.police.bust(g.player); const u = g.player.mesh.userData; return { veh: !!g.player.vehicle, vis: g.player.mesh.visible, act: u.act || null }; });
    check(size, 'atrapado en el carro: lo bajan y empieza a pararse', !b0.veh && b0.vis && b0.act !== 'sit', JSON.stringify(b0));
    // de pie: terminó de pararse (con pocos cuadros por segundo el final se desvanece despacio)
    const up = await waitFor(page, () => { const u = window.__gye.player.mesh.userData; return !u.act || (u.act === 'stand' && u.aw < 0.2); }, 40000);
    const b1 = await page.evaluate(() => { const u = window.__gye.player.mesh.userData; return { act: u.act || null, aw: +(u.aw || 0).toFixed(2) }; });
    check(size, 'atrapado en el carro: queda de pie', up, JSON.stringify(b1));
    await shot(page, `${out}/${size}-04-atrapado.jpg`);
    await page.evaluate(() => { const g = window.__gye; if (g.police.bustedEl) g.police.bustedEl.classList.remove('show'); });
  } else check(size, 'atrapado en el carro: vuelve a subir', false);
  // teléfono
  page.__tag = 'telefono';
  if (phone) await page.tap('#btn-phone'); else await page.keyboard.press('KeyP');
  const ph = await waitFor(page, () => window.__gye.phone.isOpen, 6000);
  check(size, 'el teléfono abre', ph);
  await page.waitForTimeout(1500);
  await shot(page, `${out}/${size}-04-telefono.jpg`);
  if (ph) {
    if (phone) await page.evaluate(() => window.__gye.phone.close()); else await page.keyboard.press('KeyP');
    check(size, 'el teléfono cierra', await waitFor(page, () => !window.__gye.phone.isOpen, 6000));
  }
  // mapa
  page.__tag = 'mapa';
  if (phone) await page.tap('#btn-map'); else await page.keyboard.press('KeyM');
  const mp = await waitFor(page, () => window.__gye.cityMap.isOpen, 8000);
  check(size, 'el mapa abre', mp);
  await page.waitForTimeout(2500);
  await shot(page, `${out}/${size}-05-mapa.jpg`);
  if (mp) {
    if (phone) await page.evaluate(() => window.__gye.cityMap.close()); else await page.keyboard.press('KeyM');
    check(size, 'el mapa cierra', await waitFor(page, () => !window.__gye.cityMap.isOpen, 6000));
  }
  // opciones → controles → créditos
  page.__tag = 'opciones';
  if (phone) await page.tap('#btn-opts'); else await page.keyboard.press('KeyO');
  check(size, 'opciones abre', await waitFor(page, () => window.__gye.options.isOpen, 5000));
  await shot(page, `${out}/${size}-06-opciones.jpg`);
  await page.evaluate(() => document.querySelector('#opts [data-go="controles"]').click());
  check(size, 'desde opciones: controles', await waitFor(page, () => !document.getElementById('ctrls').classList.contains('hidden'), 5000));
  await shot(page, `${out}/${size}-07-controles.jpg`);
  if (phone) await page.evaluate(() => { const b = document.querySelector('#ctrls [data-close], #ctrls .close'); if (b) b.click(); }); else await page.keyboard.press('Escape');
  check(size, 'controles cierran', await waitFor(page, () => document.getElementById('ctrls').classList.contains('hidden'), 5000));
  await page.evaluate(() => window.__gye.options.open());
  await page.evaluate(() => document.querySelector('#opts [data-go="creditos"]').click());
  check(size, 'desde opciones: créditos', await waitFor(page, () => !document.getElementById('info').classList.contains('hidden'), 5000));
  await shot(page, `${out}/${size}-08-creditos.jpg`);
  if (phone) await page.evaluate(() => { const b = document.querySelector('#info [data-close], #info .close'); if (b) b.click(); }); else await page.keyboard.press('Escape');
  check(size, 'créditos cierran', await waitFor(page, () => document.getElementById('info').classList.contains('hidden'), 5000));
  const h0 = await page.evaluate(() => window.__gye.daynight.hour);
  await page.waitForTimeout(3000);
  const h1 = await page.evaluate(() => window.__gye.daynight.hour);
  check(size, 'después de los menús el juego sigue', h1 !== h0, `${h0} → ${h1}`);
  if (!phone) {
    page.__tag = 'F1';
    await page.keyboard.press('F1');
    check(size, 'F1 abre los controles en el juego', await waitFor(page, () => !document.getElementById('ctrls').classList.contains('hidden'), 5000));
    await page.keyboard.press('F1');
    check(size, 'F1 los cierra', await waitFor(page, () => document.getElementById('ctrls').classList.contains('hidden'), 5000));
  }
  check(size, 'inicio: sin errores en la consola', errs.length === 0, [...new Set(errs)].slice(0, 5).join(' | '));
  await ctx.close();
}

// ---------- 2) noche con lluvia; administración; saltos ?en= ----------
async function variants(size, ctxOpts, phone) {
  for (const [tag, q, act] of [
    ['noche-lluvia', '?hora=21&lluvia=si', null],
    ['admin', '?admin&hora=10', 'admin'],
    ['en-malecon', '?en=malecon9deoctubre&hora=10&lluvia=no', null],
    ['en-sauces9', '?en=sauces9&hora=17&lluvia=mojado', null],
    ['en-aeropuerto', '?en=aeropuerto&hora=6&lluvia=no', null],
    ['en-bolonia', '?en=bolonia&hora=12&lluvia=no', null],
  ]) {
    if (phone && !['noche-lluvia', 'admin', 'en-malecon'].includes(tag)) continue;
    const ctx = await browser.newContext(ctxOpts);
    try {
      const { page, errs } = await open(ctx, q, tag, size);
      if (act === 'admin') {
        check(size, 'admin: el panel abre solo con ?admin', await waitFor(page, () => window.__gye.admin && window.__gye.admin.isOpen, 20000));
        await page.waitForTimeout(3000);
        await shot(page, `${out}/${size}-admin.jpg`);
      } else {
        check(size, `${tag}: Jugar empieza`, await play(page, phone));
        await page.waitForTimeout(4000);
        const st = await page.evaluate(() => { const g = window.__gye, p = g.player; return { blocked: g.world.blocked(p.pos.x, p.pos.z), lluvia: g.lluvia.label, hora: g.daynight.label, car: g.ownCar ? +Math.hypot(g.ownCar.pos.x - p.pos.x, g.ownCar.pos.z - p.pos.z).toFixed(1) : null }; });
        report.timings[`${size}:fps-${tag}`] = await fps(page);
        check(size, `${tag}: el personaje no queda dentro de algo`, !st.blocked, JSON.stringify(st));
        await shot(page, `${out}/${size}-${tag}.jpg`);
      }
      check(size, `${tag}: sin errores en la consola`, errs.length === 0, [...new Set(errs)].slice(0, 5).join(' | '));
    } catch (e) { check(size, `${tag}: se pudo probar`, false, String(e).split('\n')[0]); }
    await ctx.close();
  }
}

// ---------- 3) paseo por los lugares (teletransporte), solo en computadora ----------
async function tour() {
  const size = 'pc';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const { page, errs } = await open(ctx, '?hora=11&lluvia=no&calidad=media', 'paseo', size);
  await play(page, false);
  const keys = await page.evaluate(() => {
    const pos = window.__gye.landmarks.pos, seen = new Set(), out = [];
    for (const [k, v] of Object.entries(pos)) { const id = Math.round(v[0] / 150) + ',' + Math.round(v[1] / 150); if (seen.has(id)) continue; seen.add(id); out.push([k, v[0], v[1]]); }
    return out;
  });
  console.log(`lugares distintos: ${keys.length}`);
  const step = Math.max(1, keys.length / PLACES);
  for (let i = 0; i < keys.length && report.places.length < PLACES; i += step) {
    const [k, x, z] = keys[Math.floor(i)];
    page.__tag = 'lugar:' + k;
    const e0 = errs.length;
    const t0 = Date.now();
    const r = await page.evaluate(async ([x, z]) => {
      const g = window.__gye, p = g.player;
      if (p.vehicle) p.toggleCar();
      p.entering = null;
      // al lado, en un punto libre
      let px = x, pz = z;
      search: for (let rr = 0; rr < 120; rr += 6) for (let a = 0; a < 12; a++) {
        const xx = x + Math.cos(a / 12 * Math.PI * 2) * rr, zz = z + Math.sin(a / 12 * Math.PI * 2) * rr;
        if (!g.world.blocked(xx, zz, 1)) { px = xx; pz = zz; break search; }
      }
      p.pos.x = px; p.pos.z = pz; p.sync();
      const t0 = performance.now();
      while (performance.now() - t0 < 25000) { await new Promise((r) => setTimeout(r, 250)); if (!g.world.pending) break; }
      return { pending: g.world.pending, ms: Math.round(performance.now() - t0) };
    }, [x, z]);
    await page.waitForTimeout(2500);
    const st = await page.evaluate(() => { const g = window.__gye, p = g.player; return { blocked: g.world.blocked(p.pos.x, p.pos.z), y: +(g.suelo.groundY(p.pos.x, p.pos.z) || 0).toFixed(1), tri: g.renderer.info.render.triangles, calls: g.renderer.info.render.calls, veh: g.traffic.vehicles.length }; });
    const newErr = errs.slice(e0);
    report.places.push({ k, x: Math.round(x), z: Math.round(z), ...r, ...st, ms: Date.now() - t0, errors: [...new Set(newErr)].slice(0, 3) });
    console.log(`${newErr.length ? 'FALLA' : 'ok  '} lugar ${k} (${Math.round(x)}, ${Math.round(z)}) ${JSON.stringify(st)} ${newErr.length ? newErr[0].slice(0, 200) : ''}`);
    if (newErr.length) fails++;
    if (report.places.length % 3 === 1) await shot(page, `${out}/lugar-${String(report.places.length).padStart(2, '0')}-${k}.jpg`);
  }
  check(size, 'paseo: sin errores en la consola', errs.length === 0, [...new Set(errs)].slice(0, 5).join(' | '));
  await ctx.close();
}

const PC = { viewport: { width: 1440, height: 900 } };
const TEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const only = (process.env.SOLO || '').split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(k);
for (const [name, fn] of [
  ['basico-pc', () => basics('pc', PC, false)], ['basico-tel', () => basics('tel', TEL, true)],
  ['variantes-pc', () => variants('pc', PC, false)], ['variantes-tel', () => variants('tel', TEL, true)],
  ['paseo', () => tour()],
]) {
  if (!want(name)) continue;
  try { await fn(); } catch (e) { check(name, 'se pudo correr', false, String(e).split('\n')[0]); }
  fs.writeFileSync(`${out}/revision.json`, JSON.stringify(report, null, 1));
}
await browser.close();
const warn = report.errors.filter((e) => e.kind === 'warning');
console.log(`avisos (warning) distintos: ${new Set(warn.map((w) => w.msg)).size}`);
for (const m of [...new Set(warn.map((w) => w.msg))].slice(0, 25)) console.log('  aviso:', m.slice(0, 220));
console.log(fails ? `${fails} FALLAS` : 'todo bien');
process.exit(0);
