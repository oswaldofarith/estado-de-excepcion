// Prueba en Chromium sin pantalla del panel de administración (admin.js), en computadora 1440×900 y teléfono 390×844:
// 1) con ?admin se abre solo al cargar; en la portada, escribiendo «admin» o con cinco toques; Opciones ya no lo muestra;
// 2) cada pestaña muestra su modelo aparte; el visor se gira arrastrando y se acerca con la rueda;
// 3) un carro se ve detallado y cambia de color; una persona y edificios (un sitio del norte, un fijo, un gancho);
// 4) apagar un carro, los niños y un edificio: se guarda, sigue apagado al recargar y el juego lo respeta
//    (el tráfico no sortea el carro, la gente no sortea niños, el edificio no se arma);
// 5) los colores de un carro (agregar con el selector, quitar) y su frecuencia por sector: se guardan y el tráfico los usa;
// 6) las reglas del juego (persecución, daño, lluvia, día y noche) se apagan y el juego las respeta;
// 7) el nombre de un carro (se ve al subirse), el nombre y el color de tu carro, la descripción de un lugar (el aviso
//    al tocarlo) y la gente por sector
//    (cuánta camina y cuánto sale cada tipo de persona): se guardan y el juego los usa;
// 8) «Encender todo», «Copiar ajustes» y «Volver a los del juego»; ningún error en la página.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-admin.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, arg, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const ready = (page) => page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
const adminOpen = (page) => page.evaluate(() => !document.getElementById('admin').classList.contains('hidden'));
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('gye-admin') || '{}'));
const loaded = (page) => waitFor(page, () => { const l = document.querySelector('#admin .adm-loading'); return l && l.classList.contains('hidden'); }, null, 60000);
async function play(page, phone) {
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), null, 8000);
  await page.waitForTimeout(2500);
}
// en el celular de pie, en Vehículos, la lista y las opciones del escogido se turnan debajo del modelo
const aLista = async (page, phone) => { if (phone && await page.evaluate(() => { const a = document.getElementById('admin'); return a.classList.contains('en-autos') && a.classList.contains('ver-opts'); })) { await page.tap('#admin [data-ver="lista"]'); await page.waitForTimeout(150); } };
async function pick(page, id, phone) {
  await aLista(page, phone);
  const sel = `#admin [data-id="${id}"]`;
  await page.evaluate((s) => { const el = document.querySelector(s); if (el) el.scrollIntoView({ block: 'center' }); }, sel);
  if (phone) await page.tap(sel + ' .txt'); else await page.click(sel + ' .txt');
  await page.waitForTimeout(300);
  return page.evaluate((i) => window.__gye.admin.cur && window.__gye.admin.cur.id === i, id);
}
async function tab(page, t, phone) {
  const sel = `#admin [data-tab="${t}"]`;
  if (phone) await page.tap(sel); else await page.click(sel);
  await page.waitForTimeout(300);
  return page.evaluate((x) => window.__gye.admin.tab === x, t);
}
async function flip(page, id, phone) {
  await aLista(page, phone);
  const sel = `#admin [data-sw="${id}"]`;
  await page.evaluate((s) => { const el = document.querySelector(s); if (el) el.scrollIntoView({ block: 'center' }); }, sel);
  if (phone) await page.tap(sel); else await page.click(sel);
  await page.waitForTimeout(250);
}
async function run(size, phone) {
  const ctx = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|404/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  const P = (n) => `${out}/${size}-${n}.png`;

  // ---------- 1) ?admin abre el panel al cargar ----------
  await page.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await ready(page);
  await waitFor(page, () => !document.getElementById('admin').classList.contains('hidden'), null, 10000);
  check(size, '?admin abre el panel al cargar', await adminOpen(page));
  const counts = await page.evaluate(() => {
    const a = window.__gye.admin, c = (t) => a.items.filter((q) => q.tab === t).length, tg = (t) => a.items.filter((q) => q.tab === t && q.toggle).length;
    return { car: c('car'), carT: tg('car'), ped: c('ped'), pedT: tg('ped'), bld: c('bld'), bldT: tg('bld'), hooks: a.items.filter((q) => q.hook).length, placed: a.items.filter((q) => q.placed).length };
  });
  check(size, 'catálogo: vehículos, personas y edificios', counts.carT >= 50 && counts.car > counts.carT && counts.pedT === 22 && counts.bldT > 100 && counts.hooks >= 4 && counts.placed >= 5, JSON.stringify(counts));
  await page.waitForTimeout(1500);
  await shot(page, P('01-abre-con-admin'));

  // ---------- 2) un carro detallado, girar y acercar, cambiar el color ----------
  const carId = await page.evaluate(async () => {
    for (let i = 0; i < 80; i++) {
      const a = window.__gye.admin;
      // el índice de modelos detallados llega por la red
      const hasIdx = a.items && document.querySelector('#admin');
      // uno que tenga modelo detallado (la lista de créditos sale del índice de los detallados), mejor si también es taxi
      const det = new Set((window.__gye.options.credits() || []).map((c) => c.id));
      const it = det.size ? (a.items.find((q) => q.tab === 'car' && q.toggle && det.has(q.m.id) && q.m.o.tx) || a.items.find((q) => q.tab === 'car' && q.toggle && det.has(q.m.id))) : null;
      if (hasIdx && it) return it.id;
      await new Promise((r) => setTimeout(r, 200));
    }
    return null;
  });
  check(size, 'hay un carro de la calle con modelo detallado', !!carId, carId || '');
  check(size, 'escoger el carro en la lista', await pick(page, carId, phone));
  await loaded(page);
  await page.waitForTimeout(1200);
  const hasDetailBtn = await page.evaluate(() => !!document.querySelector('#admin [data-tool="detail"]'));
  check(size, 'el carro tiene modelo detallado', hasDetailBtn);
  await loaded(page);
  await page.waitForTimeout(800);
  await shot(page, P('02-carro'));
  const cam0 = await page.evaluate(() => { const c = window.__gye.admin.camera; return [c.position.x, c.position.y, c.position.z]; });
  const box = await page.evaluate(() => { const r = document.querySelector('#admin .adm-canvas').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (phone) {
    // un dedo arrastrando, como toque de verdad
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + i * 14, y: box.y + i * 2 }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + 30, { steps: 10 });
    await page.mouse.up();
    await page.mouse.wheel(0, -500);
  }
  await page.waitForTimeout(900);
  const cam1 = await page.evaluate(() => { const c = window.__gye.admin.camera; return [c.position.x, c.position.y, c.position.z]; });
  check(size, 'arrastrar gira la vista', Math.hypot(cam1[0] - cam0[0], cam1[2] - cam0[2]) > 0.3, JSON.stringify([cam0.map(Math.round), cam1.map(Math.round)]));
  const spinOff = await page.evaluate(() => window.__gye.admin.controls.autoRotate === false);
  check(size, 'al tocar el visor deja de girar solo', spinOff);
  // color: un tono de la lista y luego taxi
  const paint = await page.evaluate(() => { const b = [...document.querySelectorAll('#admin [data-paint]')].filter((x) => x.dataset.paint !== 'taxi' && x.getAttribute('aria-pressed') !== 'true'); return b.length > 4 ? b[4].dataset.paint : null; });
  if (phone) await page.tap(`#admin [data-paint="${paint}"]`); else await page.click(`#admin [data-paint="${paint}"]`);
  await loaded(page);
  await page.waitForTimeout(700);
  const st1 = await stored(page);
  const model = carId.slice(4);
  check(size, 'cambiar el color se ve y se recuerda', st1.paint && st1.paint[model] === paint && (await page.evaluate((c) => { const b = document.querySelector(`#admin [data-paint="${c}"]`); return b && b.getAttribute('aria-pressed') === 'true'; }, paint)), paint);
  await shot(page, P('03-carro-color'));

  // colores en la calle y frecuencia por sector, debajo del modelo
  const ed = `#admin .adm-edit[data-edit="${model}"]`;
  check(size, 'debajo del carro escogido están sus colores y la frecuencia', await page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.querySelectorAll('.chip').length >= 4 && [...e.querySelectorAll('.chip button')].every((b) => b.title && !/#/.test(b.title)) && e.querySelectorAll('[data-freq]').length === 8; }, ed));
  const nCol = await page.evaluate((s) => document.querySelectorAll(s + ' .chip').length, ed);
  await page.evaluate((s) => { const i = document.querySelector(s + ' input[data-coladd]'); i.value = '#00a86b'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, ed);
  await loaded(page);
  await page.waitForTimeout(500);
  let cs = (await stored(page)).colors || {};
  check(size, 'agregar un color con el selector', (cs[model] || []).includes('#00a86b') && (cs[model] || []).length === nCol + 1, JSON.stringify(cs[model]));
  // se toca el primero y se lo quita
  const first = await page.evaluate((s) => document.querySelector(s + ' .chip [data-paint]').dataset.paint, ed);
  for (const xs of [`${ed} [data-paint="${first}"]`, `${ed} [data-colrm="${first}"]`]) {
    await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), xs);
    if (phone) await page.tap(xs); else await page.click(xs);
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(400);
  cs = (await stored(page)).colors || {};
  check(size, 'quitar un color', !(cs[model] || []).includes(first) && (cs[model] || []).length === nCol, first);
  const streetCols = await page.evaluate((m) => window.__gye.admin.sampleColors(m, 600), model);
  check(size, 'los carros de la calle salen solo con sus colores', streetCols.includes('#00a86b') && !streetCols.includes(first) && streetCols.every((c) => cs[model].includes(c)), `${streetCols.length} colores`);
  // frecuencia: nunca en el Centro, cuatro veces en el Norte
  const setF = (k, v) => page.evaluate(([s, k2, v2]) => { const r = document.querySelector(`${s} [data-freq="${k2}"]`); r.value = v2; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }, [ed, k, v]);
  await setF('centro', 0);
  await setF('norte', 4);
  await page.waitForTimeout(300);
  const fq = ((await stored(page)).freq || {})[model] || {};
  check(size, 'la frecuencia por sector se guarda', fq.centro === 0 && fq.norte === 4 && (await page.evaluate((s) => document.querySelector(`${s} [data-freq="centro"]`).parentElement.querySelector('output').textContent, ed)) === 'Nunca', JSON.stringify(fq));
  const fc = await page.evaluate((m) => { const a = window.__gye.admin; return { centro: a.sample(3000, 0, 0).count[m] || 0, norte: a.sample(3000, -1000, -6000).count[m] || 0, oeste: a.sample(3000, -7000, -3000).count[m] || 0 }; }, model);
  check(size, 'el tráfico sigue la frecuencia del sector', fc.centro === 0 && fc.norte > fc.oeste * 1.8 && fc.oeste > 0, JSON.stringify(fc));
  await shot(page, P('04b-colores-frecuencia'));

  const canTaxi = await page.evaluate(() => !!document.querySelector('#admin [data-paint="taxi"]'));
  if (canTaxi) {
    if (phone) await page.tap('#admin [data-paint="taxi"]'); else await page.click('#admin [data-paint="taxi"]');
    await loaded(page);
    await page.waitForTimeout(700);
    check(size, 'pintarlo de taxi', (await stored(page)).paint[model] === 'taxi');
  } else {
    check(size, 'el visor quedó con el color agregado', (await stored(page)).paint[model] === '#00a86b');
  }
  await shot(page, P('04-carro-taxi'));
  // apagarlo
  await flip(page, carId, phone);
  const st2 = await stored(page);
  check(size, 'apagar el carro lo guarda', (st2.off || []).includes(carId), JSON.stringify(st2.off));
  // un vehículo de servicio
  const svc = await page.evaluate(() => (window.__gye.admin.items.find((q) => q.id === 'veh:ambulancia') || window.__gye.admin.items.find((q) => q.tab === 'car' && q.lock && !q.m) || {}).id);
  if (svc) {
    check(size, 'ver un vehículo de servicio', await pick(page, svc, phone));
    await page.waitForTimeout(900);
    await shot(page, P('05-servicio'));
  }

  // ---------- 3) personas ----------
  check(size, 'pestaña Personas', await tab(page, 'ped', phone));
  await page.waitForTimeout(900);
  await shot(page, P('06-persona'));
  check(size, 'escoger a la mujer', await pick(page, 'ped:woman', phone));
  if (phone) await page.tap('#admin [data-tool="walk"]'); else await page.click('#admin [data-tool="walk"]');
  await page.waitForTimeout(900);
  await shot(page, P('07-persona-caminando'));
  await flip(page, 'ped:kid', phone);
  check(size, 'apagar a los niños lo guarda', ((await stored(page)).off || []).includes('ped:kid'));
  check(size, 'ver al protagonista', await pick(page, 'hero', phone));
  await page.waitForTimeout(900);
  await shot(page, P('08-protagonista'));

  // ---------- 4) edificios ----------
  check(size, 'pestaña Edificios', await tab(page, 'bld', phone));
  check(size, 'ver el Palacio Municipal (bajado del mapa)', await pick(page, 'hook:palacio', phone));
  const palOk = await loaded(page);
  await page.waitForTimeout(1200);
  const palMeshes = await page.evaluate(() => { let n = 0; const m = window.__gye.admin.model; if (m) m.traverse((o) => { if (o.isMesh) n++; }); return n; });
  check(size, 'el Palacio Municipal se arma aparte', palOk && palMeshes > 0, 'mallas ' + palMeshes);
  const drawsHere = await page.evaluate(() => { const a = window.__gye.admin; return document.querySelector('#admin .adm-canvas') === a.renderer.domElement && a.renderer.info.render.triangles > 0; });
  check(size, 'después de cambiar de pestaña el visor sigue dibujando', drawsHere);
  await shot(page, P('09-palacio'));
  const lmId = await page.evaluate(() => (window.__gye.admin.items.find((q) => q.id === 'lm:morisca') || window.__gye.admin.items.find((q) => q.placed) || {}).id);
  check(size, 'ver un monumento fijo', await pick(page, lmId, phone), lmId);
  await page.waitForTimeout(900);
  await shot(page, P('10-monumento'));
  // un sitio del norte con nombre, lejos de donde se empieza
  const site = await page.evaluate(() => {
    const a = window.__gye.admin, p = window.__gye.player.pos;
    const s = a.items.filter((q) => q.site && q.group === 'Edificios con nombre' && Math.hypot(q.site.x - p.x, q.site.z - p.z) > 1500);
    const pref = s.find((q) => /estadio|terminal|aeropuerto|mall/i.test(q.name)) || s[0];
    return pref && { id: pref.id, key: pref.site.key, name: pref.name };
  });
  check(size, 'hay un lugar con nombre del norte', !!site, site ? site.name : '');
  if (site) {
    check(size, 'ver ' + site.name, await pick(page, site.id, phone));
    await page.waitForTimeout(1500);
    const n = await page.evaluate(() => { let n = 0; const m = window.__gye.admin.model; if (m) m.traverse((o) => { if (o.isMesh) n++; }); return n; });
    const built = await page.evaluate((k) => !!window.__gye.landmarks.north.sites.find((s) => s.key === k).obj, site.key);
    check(size, 'el lugar se arma solo en el visor', n > 0 && !built, `mallas ${n}, en la ciudad ${built}`);
    await shot(page, P('11-lugar'));
    await flip(page, site.id, phone);
    check(size, 'apagar el lugar lo guarda', ((await stored(page)).off || []).includes(site.id));
  }
  // buscar
  if (!phone) {
    await page.click('#admin .adm-search');
    await page.keyboard.type('telegrafo');
    await page.waitForTimeout(300);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#admin .adm-row b')].map((b) => b.textContent));
    check(size, 'buscar sin tildes encuentra El Telégrafo', rows.some((r) => /Tel[eé]grafo/.test(r)), JSON.stringify(rows.slice(0, 3)));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }

  // ---------- 5) cerrar: el juego respeta lo apagado ----------
  if (phone) await page.tap('#admin [data-close]'); else await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  check(size, 'cerrar el panel', !(await adminOpen(page)));
  const samp = await page.evaluate(() => window.__gye.admin.sample(3000));
  const carModel = carId.slice(4);
  check(size, 'el tráfico ya no sortea el carro apagado', !samp.cars.some((c) => c === carModel || c === carModel + '_tx'), `${samp.cars.length} modelos`);
  check(size, 'la gente ya no sortea niños', !samp.kinds.includes('kid') && samp.kinds.length === 4, JSON.stringify(samp.kinds));
  if (site) {
    const r = await page.evaluate((k) => {
      const lm = window.__gye.landmarks, s = lm.north.sites.find((q) => q.key === k);
      lm.prepare(s.x, s.z, 50);
      const others = lm.north.sites.filter((q) => q !== s && q.obj && Math.hypot(q.x - s.x, q.z - s.z) < 400).length;
      return { built: !!s.obj, others };
    }, site.key);
    check(size, 'el lugar apagado no se arma en la ciudad', !r.built, JSON.stringify(r));
  }

  // ---------- 6) recargar: sigue apagado ----------
  await page.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await ready(page);
  await waitFor(page, () => !document.getElementById('admin').classList.contains('hidden'), null, 10000);
  const sw = await page.evaluate((id) => { const b = document.querySelector(`#admin [data-sw="${id}"]`); return b && b.getAttribute('aria-checked'); }, carId);
  check(size, 'al recargar el carro sigue apagado', sw === 'false', String(sw));
  await pick(page, carId, phone);
  await loaded(page);
  await page.waitForTimeout(800);
  const taxiOn = await page.evaluate((t) => { const b = document.querySelector(t ? '#admin [data-paint="taxi"]' : '#admin [data-paint="#00a86b"]'); return !!b && b.getAttribute('aria-pressed') === 'true'; }, canTaxi);
  check(size, 'al recargar recuerda el color del visor', taxiOn);
  const st3 = await stored(page);
  check(size, 'al recargar siguen los colores y la frecuencia', (st3.colors[carModel] || []).includes('#00a86b') && st3.freq[carModel] && st3.freq[carModel].centro === 0);
  await shot(page, P('12-recargado'));
  await page.evaluate(() => window.__gye.admin.close());
  const samp2 = await page.evaluate(() => window.__gye.admin.sample(3000));
  check(size, 'al recargar el tráfico sigue sin el carro apagado', !samp2.cars.some((c) => c === carModel || c === carModel + '_tx'));

  // ---------- 7) la entrada está escondida ----------
  // en la pantalla de inicio: escribir «admin» (compu) o cinco toques seguidos en la portada (celular)
  const startUp = await page.evaluate(() => !document.getElementById('start').classList.contains('hidden'));
  if (phone) { for (let i = 0; i < 5; i++) { await page.tap('#start', { position: { x: 30, y: 200 } }); await page.waitForTimeout(120); } }
  else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.type('admin', { delay: 60 }); }
  await page.waitForTimeout(600);
  check(size, phone ? 'cinco toques en la portada abren el panel' : 'escribir «admin» en la portada abre el panel', startUp && (await adminOpen(page)));
  await page.evaluate(() => window.__gye.admin.close());
  await play(page, phone);
  if (phone) await page.tap('#btn-opts'); else await page.keyboard.press('KeyO');
  await waitFor(page, () => !document.getElementById('opts').classList.contains('hidden'), null, 5000);
  await page.waitForTimeout(400);
  check(size, 'Opciones ya no muestra Administración', await page.evaluate(() => !document.querySelector('#opts [data-admin]') && !/Administraci/.test(document.getElementById('opts').textContent)));
  await shot(page, P('13-opciones'));
  if (phone) await page.tap('#opts .close'); else await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  if (!phone) {
    // jugando, escribir «admin» no abre nada
    await page.keyboard.type('admin', { delay: 40 });
    await page.waitForTimeout(400);
    check(size, 'jugando, «admin» no abre el panel', !(await adminOpen(page)));
  }
  await page.evaluate(() => window.__gye.admin.open());
  await page.waitForTimeout(600);
  const t0 = await page.evaluate(() => window.__gye.daynight && window.__gye.daynight.hour);
  await page.waitForTimeout(1500);
  const t1 = await page.evaluate(() => window.__gye.daynight && window.__gye.daynight.hour);
  check(size, 'el juego queda en pausa', t0 === t1, `${t0} → ${t1}`);
  await shot(page, P('14-abierto-jugando'));
  // reglas del juego: persecución de policías y militares, y daño de los vehículos
  // (en Vehículos las reglas van plegadas arriba de la lista)
  await aLista(page, phone);
  if (phone) await page.tap('#admin details.adm-rules summary'); else await page.click('#admin details.adm-rules summary');
  await page.waitForTimeout(200);
  const ruleTap = async (k) => { const sel = `#admin [data-rule="${k}"]`; if (phone) await page.tap(sel); else await page.click(sel); await page.waitForTimeout(300); };
  const rules = await page.evaluate(() => [...document.querySelectorAll('#admin [data-rule]')].map((b) => b.dataset.rule + '=' + b.getAttribute('aria-checked')));
  check(size, 'las reglas (persecución, daño, lluvia, día y noche) están, encendidas', rules.join() === 'juego:persecucion=true,juego:dano=true,juego:lluvia=true,juego:diaynoche=true', rules.join());
  const crime = () => page.evaluate(() => { const p = window.__gye.police, q = window.__gye.player.pos; p.cool = 0; p.crime(2, 'Prueba', q.x, q.z, true); return p.level; });
  const lv0 = await crime();
  await ruleTap('juego:persecucion');
  const lv1 = await page.evaluate(() => window.__gye.police.level);
  const lv2 = await crime();
  check(size, 'apagar la persecución acaba la que había y no deja empezar otra', lv0 > 0 && lv1 === 0 && lv2 === 0 && ((await stored(page)).off || []).includes('juego:persecucion'), `${lv0} → ${lv1} → ${lv2}`);
  const bump = () => page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    if (!c) return null;
    const d0 = c.damage || 0;
    c.hit = { imp: 22, x: c.pos.x + 1, z: c.pos.z, nx: 1, nz: 0 };
    const was = { x: p.pos.x, z: p.pos.z };
    p.pos.x = c.pos.x + 3; p.pos.z = c.pos.z; // cerca, para que el golpe cuente
    g.damage.update(0.016, [c], p);
    p.pos.x = was.x; p.pos.z = was.z;
    return { d0, d1: c.damage || 0 };
  });
  await ruleTap('juego:dano');
  const nb = await bump();
  check(size, 'con el daño apagado un choque no daña el carro', !!nb && nb.d1 === nb.d0, JSON.stringify(nb));
  await shot(page, P('14b-reglas-apagadas'));
  await ruleTap('juego:dano');
  await ruleTap('juego:persecucion');
  const yb = await bump();
  const lv3 = await crime();
  check(size, 'encendidas otra vez, el choque daña y la policía persigue', !!yb && yb.d1 > yb.d0 && lv3 > 0, `${JSON.stringify(yb)} alerta ${lv3}`);
  await page.evaluate(() => { const g = window.__gye; g.police.forgive(); if (g.ownCar) g.damage.repair(g.ownCar); });
  // lluvia: con un aguacero encima, apagarla lo quita; encenderla otra vez lo trae
  const rainStep = () => page.evaluate(() => {
    const g = window.__gye, L = g.lluvia;
    if (!L || L.abs == null) return null;
    if (!L.events.some((e) => e.test)) L.events.push({ t0: L.abs - 0.3, t1: L.abs + 3, peak: 1, test: true });
    for (let i = 0; i < 8; i++) L.update(1, g.daynight, g.look);
    return +L.rain.toFixed(3);
  });
  const r0 = await rainStep();
  await ruleTap('juego:lluvia');
  const r1 = await rainStep();
  // día y noche: apagado, de noche pasa a las 11:00 y el reloj no avanza; la T no lleva a la noche
  const dn = () => page.evaluate(() => { const d = window.__gye.daynight; d.hour = 22; d.update(0.5); const h1 = d.hour, n1 = d.night; d.update(10); const h2 = d.hour; d.skip(8); return { h1, n1: +n1.toFixed(2), h2, h3: d.hour }; });
  await ruleTap('juego:diaynoche');
  const dOff = await dn();
  check(size, 'con la lluvia apagada deja de llover', r0 > 0.5 && r1 !== null && r1 < 0.02 && ((await stored(page)).off || []).includes('juego:lluvia'), `${r0} → ${r1}`);
  check(size, 'con el día y la noche apagado siempre es de día', dOff.h1 === 11 && dOff.n1 < 0.5 && dOff.h2 === 11 && dOff.h3 >= 7 && dOff.h3 <= 17, JSON.stringify(dOff));
  await shot(page, P('14c-lluvia-y-dia'));
  await ruleTap('juego:lluvia');
  await ruleTap('juego:diaynoche');
  const r2 = await rainStep();
  const dOn = await page.evaluate(() => { const d = window.__gye.daynight; d.hour = 22; d.update(3); return { h: +d.hour.toFixed(2), n: +d.night.toFixed(2) }; });
  check(size, 'encendidos otra vez, llueve y anochece', r2 > 0.5 && dOn.h > 22 && dOn.n > 0.5, `lluvia ${r2} ${JSON.stringify(dOn)}`);
  await page.evaluate(() => { const g = window.__gye, L = g.lluvia; L.events = L.events.filter((e) => !e.test); L.rain = 0; g.daynight.hour = 10; g.daynight.apply(); });
  // ---------- nombres, lugares y gente por sector ----------
  const tap = async (sel) => { await page.evaluate((q) => { const el = document.querySelector(q); if (el) el.scrollIntoView({ block: 'center' }); }, sel); if (phone) await page.tap(sel); else await page.click(sel); await page.waitForTimeout(300); };
  const typeIn = async (sel, txt) => { await page.fill(sel, txt); await page.evaluate((q) => { const el = document.querySelector(q); el.dispatchEvent(new Event('change', { bubbles: true })); el.blur(); }, sel); await page.waitForTimeout(300); };
  // el nombre de un carro
  await tab(page, 'car', phone);
  await pick(page, carId, phone);
  const nmSel = `#admin input[data-text="nombre:${carModel}"]`;
  check(size, 'debajo del carro está su nombre para cambiarlo', await page.evaluate((q) => !!document.querySelector(q), nmSel));
  await typeIn(nmSel, 'Carro de prueba');
  const nmOk = await page.evaluate(([id, m]) => {
    const g = window.__gye, it = g.admin.items.find((q) => q.id === id), row = document.querySelector(`#admin [data-id="${id}"] .txt b`);
    return { st: (JSON.parse(localStorage.getItem('gye-admin')).texts || {})['nombre:' + m], row: row && row.textContent, label: g.modelLabel({ t: { model: it.m } }).name };
  }, [carId, carModel]);
  check(size, 'el nombre nuevo se guarda, sale en la lista y al subirse', nmOk.st === 'Carro de prueba' && nmOk.row === 'Carro de prueba' && nmOk.label === 'Carro de prueba', JSON.stringify(nmOk));
  await shot(page, P('14d-nombre'));
  await tap(`#admin [data-textreset="nombre:${carModel}"]`);
  const nm0 = await page.evaluate(([id, m]) => { const g = window.__gye, it = g.admin.items.find((q) => q.id === id); return { st: (JSON.parse(localStorage.getItem('gye-admin')).texts || {})['nombre:' + m] || null, label: g.modelLabel({ t: { model: it.m } }).name, m0: it.m.name }; }, [carId, carModel]);
  check(size, '«Volver al nombre del juego»', !nm0.st && nm0.label === nm0.m0, JSON.stringify(nm0));
  // el carro del personaje: su nombre y su color, que se le pone en el juego
  check(size, 'escoger tu carro', await pick(page, 'veh:propio', phone));
  const own = '#admin .adm-edit[data-edit="m_deepal_propio"]';
  check(size, 'debajo de tu carro están su nombre y sus colores', await page.evaluate((s2) => { const e = document.querySelector(s2); return !!e && !!e.querySelector('input[data-text="nombre:m_deepal_propio"]') && e.querySelectorAll('.chip').length === 5 && !e.querySelector('[data-freq]'); }, own));
  await typeIn(`${own} input[data-text="nombre:m_deepal_propio"]`, 'Mi Nave');
  const col = await page.evaluate((s2) => document.querySelectorAll(s2 + ' [data-paint]')[3].dataset.paint, own);
  await tap(`${own} [data-paint="${col}"]`);
  const oc1 = await page.evaluate(() => { const g = window.__gye, c = g.ownCar, st = JSON.parse(localStorage.getItem('gye-admin')); return { pick: (st.pick || {}).m_deepal_propio, paint: c && c.paint, want: c && c.wantPaint, name: (st.texts || {})['nombre:m_deepal_propio'], label: c && g.modelLabel(c).name }; });
  check(size, 'tu carro toma el nombre y el color escogidos', oc1.pick === col && (oc1.paint === col || oc1.want === col) && oc1.name === 'Mi Nave' && oc1.label === 'Mi Nave · tu carro', JSON.stringify(oc1));
  // abollado (por la prueba del daño) se pinta al arreglarlo, como en la gasolinera
  const oc2 = await page.evaluate(() => { const g = window.__gye, c = g.ownCar; g.damage.repair(c); return c.paint; });
  check(size, 'arreglado, tu carro queda del color escogido', oc2 === col, oc2);
  await page.evaluate((s2) => { const i = document.querySelector(s2 + ' input[data-coladd]'); i.value = '#ff00aa'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, own);
  await page.waitForTimeout(500);
  const oc3 = await page.evaluate(() => ({ paint: window.__gye.ownCar.paint, cols: (JSON.parse(localStorage.getItem('gye-admin')).colors || {}).m_deepal_propio }));
  check(size, 'agregar un color a tu carro se lo pone', oc3.paint === '#ff00aa' && (oc3.cols || []).includes('#ff00aa'), JSON.stringify(oc3));
  await shot(page, P('14g-tu-carro'));
  await tap(`${own} [data-colreset]`);
  await tap(`#admin [data-textreset="nombre:m_deepal_propio"]`);
  const oc4 = await page.evaluate(() => { const g = window.__gye, st = JSON.parse(localStorage.getItem('gye-admin')); return { pick: (st.pick || {}).m_deepal_propio || null, paint: g.ownCar.paint, label: g.modelLabel(g.ownCar).name }; });
  check(size, 'tu carro vuelve al plateado y a su nombre', !oc4.pick && oc4.paint === '#c5cacf' && oc4.label === 'Deepal S05 · tu carro', JSON.stringify(oc4));
  // la descripción de un lugar
  await tab(page, 'lug', phone);
  const nLug = await page.evaluate(() => window.__gye.admin.items.filter((q) => q.tab === 'lug').length);
  check(size, 'la pestaña Lugares tiene los lugares con aviso', nLug > 40, String(nLug));
  check(size, 'escoger La Rotonda', await pick(page, 'lug:rotonda', phone));
  const dSel = '#admin textarea[data-text="desc:rotonda"]';
  const TXT = 'Descripción de prueba con <b>marcas</b> que no deben pasar.';
  await typeIn(dSel, TXT);
  const dOk = await page.evaluate((t) => {
    const g = window.__gye, i = g.landmarks.info.find((q) => q.key === 'rotonda');
    g.hud.placeToast(i);
    const d = document.querySelector('#toast .lugar-desc');
    return { st: (JSON.parse(localStorage.getItem('gye-admin')).texts || {})['desc:rotonda'], desc: d && d.textContent, tags: d ? d.querySelectorAll('b').length : -1, row: (document.querySelector('#admin [data-id="lug:rotonda"] small') || {}).textContent, ok: (d && d.textContent) === t };
  }, TXT);
  check(size, 'la descripción nueva se guarda y sale en el aviso del lugar (como texto)', dOk.st === TXT && dOk.ok && dOk.tags === 0 && dOk.row === TXT, JSON.stringify(dOk));
  await shot(page, P('14e-lugar'));
  await tap('#admin [data-textreset="desc:rotonda"]');
  const d0 = await page.evaluate(() => { const g = window.__gye, i = g.landmarks.info.find((q) => q.key === 'rotonda'); g.hud.placeToast(i); const d = document.querySelector('#toast .lugar-desc'); return { st: (JSON.parse(localStorage.getItem('gye-admin')).texts || {})['desc:rotonda'] || null, desc: d && d.textContent, orig: i.desc }; });
  check(size, '«Volver a la descripción del juego»', !d0.st && d0.desc === d0.orig, JSON.stringify(d0).slice(0, 160));
  // la gente: cuánto sale cada tipo en cada sector y cuánta camina
  await tab(page, 'ped', phone);
  check(size, 'arriba de Personas están los peatones por sector', await page.evaluate(() => document.querySelectorAll('#admin .adm-crowd [data-fid="ped:*"]').length === 8));
  check(size, 'escoger Mujer', await pick(page, 'ped:woman', phone));
  const setPF = (fid, k, v) => page.evaluate(([f, k2, v2]) => { const r = document.querySelector(`#admin [data-fid="${f}"][data-freq="${k2}"]`); r.value = v2; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }, [fid, k, v]);
  await setPF('ped:woman', 'norte', 0);
  await setPF('ped:woman', 'centro', 3);
  await page.waitForTimeout(300);
  const pf = ((await stored(page)).freq || {})['ped:woman'] || {};
  const pp = await page.evaluate(() => { const a = window.__gye.admin; return { norte: a.sample(3000, -1000, -6000).people, centro: a.sample(3000, 0, 0).people }; });
  check(size, 'la frecuencia de un tipo de persona por sector se guarda y se respeta', pf.norte === 0 && pf.centro === 3 && !pp.norte.woman && pp.centro.woman > (pp.centro.man || 0) * 1.5, JSON.stringify({ pf, pp }));
  await shot(page, P('14f-gente'));
  const SEC = ['norte', 'samborondon', 'daule', 'duran', 'oeste', 'costa', 'centro', 'sur'];
  for (const k of SEC) await setPF('ped:*', k, 0);
  await page.waitForTimeout(300);
  const pa = ((await stored(page)).freq || {})['ped:*'] || {};
  check(size, 'cuánta gente camina por sector se guarda', SEC.every((k) => pa[k] === 0), JSON.stringify(pa));
  await page.evaluate(() => window.__gye.admin.close());
  // la prueba de «admin» jugando (la M) deja abierto el mapa en la computadora: se cierra para que el juego corra
  await page.evaluate(() => { const m = window.__gye.cityMap; if (m && m.isOpen) m.close(); });
  const n0 = await page.evaluate(() => { const t = window.__gye.traffic, n = t.peds.length; for (const p of t.peds) t.crowd.remove(p.h); t.peds.length = 0; return n; });
  await page.waitForTimeout(3000);
  const nNone = await page.evaluate(() => window.__gye.traffic.peds.length);
  check(size, 'con «Nunca» no sale nadie a caminar', nNone === 0, String(nNone));
  await page.evaluate(() => window.__gye.admin.open());
  await page.waitForTimeout(500);
  await tap('#admin .adm-crowd [data-freqreset="ped:*"]');
  await page.evaluate(() => window.__gye.admin.close());
  // en la máquina de pruebas el juego anda lento y la gente sale de a poco
  const want = Math.max(1, Math.min(3, n0));
  await waitFor(page, (w) => window.__gye.traffic.peds.length >= w, want, 40000);
  const nBack = await page.evaluate(() => window.__gye.traffic.peds.length), pa2 = ((await stored(page)).freq || {})['ped:*'];
  const why = await page.evaluate(() => { const g = window.__gye, t = g.traffic, d = t.density(); return { h: +g.daynight.hour.toFixed(3), scale: +t.scale.toFixed(2), max: t.maxPeds, ped: d.ped, veh: !!g.player.vehicle, x: Math.round(g.player.pos.x), z: Math.round(g.player.pos.z), open: [...document.querySelectorAll('[role=dialog]:not(.hidden),[role=alertdialog]:not(.hidden)')].map((e) => e.id) }; });
  await page.waitForTimeout(1500);
  const h2 = await page.evaluate(() => +window.__gye.daynight.hour.toFixed(3));
  check(size, 'con «Todo normal» la gente vuelve a caminar', !pa2 && nBack >= want, `${nBack} (antes ${n0}) ${JSON.stringify(pa2)} ${JSON.stringify(why)} hora luego ${h2}`);
  await page.evaluate(() => window.__gye.admin.open());
  await page.waitForTimeout(500);

  // encender todo otra vez
  await aLista(page, phone);
  if (phone) await page.tap('#admin [data-reset]'); else await page.click('#admin [data-reset]');
  await page.waitForTimeout(300);
  check(size, '«Encender todo» deja todo encendido', ((await stored(page)).off || []).length === 0);
  // copiar los ajustes (para public/admin.json)
  if (phone) await page.tap('#admin [data-copy]'); else await page.click('#admin [data-copy]');
  await page.waitForTimeout(600);
  const copied = await page.evaluate((m) => { const t = document.querySelector('#admin .adm-json'); const msg = document.querySelector('#admin .adm-msg').textContent; return /copiados/i.test(msg) || (!!t && t.value.includes(m)); }, carModel);
  check(size, 'copiar los ajustes', copied);
  // volver a los ajustes del juego
  const hasBase = await page.evaluate(() => { const b = document.querySelector('#admin [data-base]'); return !!b && !b.classList.contains('hidden'); });
  if (phone) await page.tap('#admin [data-base]'); else await page.click('#admin [data-base]');
  await page.waitForTimeout(400);
  const st4 = await stored(page);
  const back = await page.evaluate((m) => ({ cols: window.__gye.admin.sampleColors(m, 300).length, n: window.__gye.admin.sample(2000, 0, 0).count[m] || 0 }), carModel);
  check(size, '«Volver a los del juego» borra lo de este navegador', hasBase && !st4.own && !st4.colors && back.cols > 3 && back.n > 0, JSON.stringify(back));
  if (phone) await page.tap('#admin [data-close]'); else await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  check(size, 'el juego sigue al cerrar', !(await adminOpen(page)) && (await page.evaluate(() => document.getElementById('start').classList.contains('hidden'))));
  await shot(page, P('15-de-vuelta'));
  check(size, 'sin errores en la página', errors.length === 0, errors.slice(0, 4).join(' | '));
  await ctx.close();
}

// el Palacio Municipal apagado: en su lugar, el edificio sencillo del mapa
async function palacioOff() {
  const size = 'pc';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('gye-admin', JSON.stringify({ off: ['hook:palacio'], paint: {} })); } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
  await page.goto(base + '?en=palaciomunicipal&hora=11', { waitUntil: 'domcontentloaded' });
  await ready(page);
  await play(page, false);
  await page.waitForTimeout(4000);
  await shot(page, `${out}/${size}-16-palacio-apagado.png`);
  check(size, 'con el Palacio apagado el juego carga sin errores', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

try { await run('pc', false); } catch (e) { fails++; console.log('FALLA [pc] se cortó la prueba:', String(e).split('\n')[0]); }
try { await run('tel', true); } catch (e) { fails++; console.log('FALLA [tel] se cortó la prueba:', String(e).split('\n')[0]); }
try { await palacioOff(); } catch (e) { fails++; console.log('FALLA [pc] palacio apagado:', String(e).split('\n')[0]); }
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
