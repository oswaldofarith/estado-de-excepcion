// Prueba en Chromium sin pantalla de «Probar» en cada vehículo del panel de administración (prueba.js), en computadora
// 1440×900 y teléfono 390×844 (y acostado 844×390):
// 1) con una partida guardada se entra al panel; el botón «Probar» está en los vehículos, también en los fijos, y no en
//    lo demás; pregunta dónde y si con gente o sin nada;
// 2) en cada lugar (cuatro calles y cuatro cerros sin calle) se sale al volante de ese vehículo, en su calle, sin nada encima y de ahí se avanza;
// 3) sin nada: ni peatones, ni carros, ni estacionados, y sigue así; con gente: hay de todo;
// 4) reiniciar, cambiar de lugar y volver al panel, con teclas y con los dedos;
// 5) la partida guardada, la plata y la búsqueda no cambian; al cerrar el panel el juego vuelve a la partida.
// Con TIPO=m_lada_niva y PARTE=cerros, ese vehículo en los cinco lugares de lomas.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-probar.mjs capturas [pc|tel|todos]
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas', cual = process.argv[3] || 'ambos';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (s, n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${s}] ${n} ${x}`); };
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, arg, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const ready = (page) => page.waitForFunction(() => window.__gye && window.__gye.admin && window.__gye.player && !document.getElementById('play').disabled, null, { timeout: 240000 });
const guardada = (page) => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/partida|save/i.test(k)) o[k] = localStorage.getItem(k); } return JSON.stringify(o); });
const estado = (page) => page.evaluate(() => {
  const g = window.__gye, p = g.player, v = p.vehicle, t = g.traffic, W = g.world, ve = (id) => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; };
  const cerca = (r) => t.vehicles.filter((o) => o !== v && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < r).length;
  return { v: v && { tipo: v.type, L: v.t.L, x: v.pos.x, z: v.pos.z, h: v.heading, y: v.y, sp: v.absSpeed, fuel: v.fuel, dmg: v.damage, up: v.fis ? v.fis.up : null, piso: g.suelo.heightAt(v.pos.x, v.pos.z), agua: !!(W.inWater && W.inWater(v.pos.x, v.pos.z)), tapado: W.blocked(v.pos.x, v.pos.z, 1.2) }, calle: document.getElementById('street').textContent, zona: document.getElementById('zone').textContent,
    carros: t.vehicles.length - 1, junto: v ? cerca(12) : -1, peds: t.peds.length, vacio: !!t.vacio, plata: g.wallet.money, nivel: g.police.level, admin: g.admin.isOpen, pide: g.prueba.isOpen, activa: g.prueba.activa,
    barra: ve('prueba-bar'), partida: ['wallet', 'fuel', 'btn-job', 'btn-phone', 'job', 'mis', 'alert'].filter(ve), gente3d: [t.crowd, g.barrio && g.barrio.crowd].reduce((a, c) => a + (c && c.list ? c.list.filter((m) => m.visible && m.count > 0).length : 0), 0) + [...(g.militares.mallas || []), ...(g.umos.mallas || [])].filter((m) => m.mesh.visible && m.mesh.count > 0).length + g.police.posts.reduce((a, p) => a + (p.officers ? p.officers.length : 0), 0) };
});
const LUG = { lomas: { calle: /Huerta Rend/i, zona: /Urdesa/i }, narcisa: { calle: /Narcisa/i }, samborondon: { calle: /Samborond/i }, mapasingue: { calle: /17B/i } };

const LUGAR_MAPA = { x: -3696, z: -5180 }; // la avenida Juan Tanca Marengo, lejos de todo lo demás
const TECLA = { mapasingue: 'Digit4', costa: 'Digit8' };
async function run(size, o) {
  const tel = !!o.isMobile;
  const ctx = await browser.newContext(o);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|404/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  const P = (n) => `${out}/${size}-${n}.png`;
  const toca = async (sel) => { if (tel) await page.tap(sel); else await page.click(sel); };
  const sale = async (nombre, lugar, gente) => { // después de «Empezar»: espera y revisa
    const t0 = Date.now();
    const ok = await waitFor(page, () => { const g = window.__gye; return document.getElementById('travel').classList.contains('hidden') && !g.admin.isOpen && g.player.vehicle && g.prueba.v === g.player.vehicle; }, null, 60000);
    const seg = ((Date.now() - t0) / 1000).toFixed(1);
    const L = LUG[lugar], cerro = !L;
    if (L) await waitFor(page, (r) => new RegExp(r, 'i').test(document.getElementById('street').textContent), L.calle.source, 30000); // (sin pantalla el juego va muy lento)
    await page.waitForTimeout(2500);
    const s = await estado(page);
    check(size, `${nombre}: sale al volante`, ok && !!s.v && s.barra, `${seg} s, ${s.v && s.v.tipo}`);
    if (cerro) {
      const lejos = await page.evaluate(() => { const v = window.__gye.player.vehicle, L = window.__gye.prueba.en.L; return [L.id, Math.hypot(v.pos.x - L.p[0], v.pos.z - L.p[1])]; });
      check(size, `${nombre}: es ese cerro, apoyado y derecho`, lejos[0] === lugar && lejos[1] < 1.5 && Math.abs(s.v.y - s.v.piso) < 0.5 && s.v.up > 0.985 && !s.v.agua, `a ${lejos[1].toFixed(1)} m del punto, altura ${s.v.y.toFixed(1)} en piso de ${s.v.piso.toFixed(1)}, derecho ${s.v.up}`);
    } else check(size, `${nombre}: es ese lugar`, L.calle.test(s.calle) && (!L.zona || L.zona.test(s.zona + s.calle)), `${s.calle} · ${s.zona}`);
    check(size, `${nombre}: punto despejado, sano y con el tanque lleno`, !!s.v && !s.v.tapado && s.junto === 0 && s.v.dmg === 0 && s.v.fuel > 0.98, `a menos de 12 m: ${s.junto}, daño ${s.v && s.v.dmg}, tanque ${s.v && s.v.fuel}`);
    if (gente) { check(size, `${nombre}: con ${gente === 1 ? 'gente y ' : ''}tráfico`, !s.vacio && (s.carros > 0 || cerro), `${s.carros} vehículos, ${s.peds} personas`); if (gente === 2) check(size, `${nombre}: y sin personas`, s.peds === 0 && s.gente3d === 0, `${s.peds} personas, ${s.gente3d} grupos a la vista`); }
    else check(size, `${nombre}: sin nada en la calle`, s.vacio && s.carros === 0 && s.peds === 0 && s.gente3d === 0, `${s.carros} vehículos, ${s.peds} personas, ${s.gente3d} grupos a la vista`);
    check(size, `${nombre}: nada de la partida en pantalla`, s.partida.length === 0, s.partida.join(' '));
    return s;
  };
  const lejos = async (s0, ms) => { await page.waitForTimeout(ms); await waitFor(page, ([x, z]) => { const v = window.__gye.player.vehicle; return v && Math.hypot(v.pos.x - x, v.pos.z - z) > 6; }, [s0.v.x, s0.v.z], 30000); };
  const anda = async (nombre, s0, ms = 9000) => { // acelera hacia adelante, con las teclas o el joystick
    if (tel) {
      const cdp = await ctx.newCDPSession(page), b = await page.evaluate(() => { const r = (document.getElementById('stick-base') || document.getElementById('stick')).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      const baja = await page.evaluate(() => window.__gye.player.vistaCarro), dx = baja ? 0 : Math.cos(s0.v.h) * 60, dy = baja ? -60 : Math.sin(s0.v.h) * 60;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x, y: b.y }] });
      for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b.x + dx * i / 6, y: b.y + dy * i / 6 }] }); await page.waitForTimeout(30); }
      await lejos(s0, ms);
      await shot(page, P(`${nombre}-andando`));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.keyboard.down('KeyW');
      await lejos(s0, ms);
      await shot(page, P(`${nombre}-andando`));
      await page.keyboard.up('KeyW');
    }
    const s = await estado(page), d = s.v ? Math.hypot(s.v.x - s0.v.x, s.v.z - s0.v.z) : 0;
    const ade = s.v ? (s.v.x - s0.v.x) * Math.cos(s0.v.h) + (s.v.z - s0.v.z) * Math.sin(s0.v.h) : 0;
    check(size, `${nombre}: arranca y avanza`, ade > 3, `${d.toFixed(1)} m, sube ${s.v ? (s.v.y - s0.v.y).toFixed(1) : '?'} m`);
    return s;
  };
  const escoge = async (lugar, gente, boton = true) => {
    if (!tel && TECLA[lugar]) { await page.keyboard.press(TECLA[lugar]); for (let i = 0; i < 3 && await page.evaluate(() => window.__gye.prueba.gente) !== gente; i++) await page.keyboard.press('ArrowRight'); check(size, `con el número se escoge ${lugar}`, await page.evaluate((l) => window.__gye.prueba.lugar === l, lugar)); }
    if (tel || lugar !== 'narcisa') { await toca(`#probar [data-lugar="${lugar}"]`); await toca(`#probar [data-gente="${gente}"]`); }
    else { await page.keyboard.press('Digit2'); for (let i = 0; i < 3 && await page.evaluate(() => window.__gye.prueba.gente) !== gente; i++) await page.keyboard.press('ArrowRight'); }
    const q = await page.evaluate(() => [window.__gye.prueba.lugar, window.__gye.prueba.gente]);
    check(size, `se escoge ${lugar}, ${['sin nada', 'con gente', 'sin personas'][gente]}`, q[0] === lugar && q[1] === gente, q.join(' '));
    if (boton) { if (tel || lugar !== 'narcisa') await toca('#probar [data-si]'); else await page.keyboard.press('Enter'); }
  };
  const pick = async (id) => {
    if (tel && await page.evaluate(() => document.getElementById('admin').classList.contains('ver-opts') && getComputedStyle(document.querySelector('#admin [data-ver="lista"]') || document.body).display !== 'none')) { try { await page.tap('#admin [data-ver="lista"]', { timeout: 4000 }); } catch { /* no hace falta */ } await page.waitForTimeout(200); }
    const sel = `#admin [data-id="${id}"]`;
    await page.evaluate((s) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel);
    await toca(sel + ' .txt');
    await page.waitForTimeout(500);
    return page.evaluate((i) => window.__gye.admin.cur && window.__gye.admin.cur.id === i, id);
  };
  const cabe = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 0 && r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; }, sel);

  // ---------- una partida guardada ----------
  await page.goto(base + '?hora=11', { waitUntil: 'domcontentloaded' });
  await ready(page);
  await toca('#play');
  await page.waitForTimeout(3000);
  await page.evaluate(() => { window.__gye.wallet.money = 123.45; });
  await page.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await ready(page);
  await waitFor(page, () => window.__gye.admin.isOpen, null, 10000);
  const antes = await guardada(page);
  check(size, 'hay una partida guardada con $123,45', /123\.45/.test(antes), antes.length + ' letras');

  // ---------- el botón en cada vehículo ----------
  const faltan = await page.evaluate(() => {
    const a = window.__gye.admin, sin = [];
    for (const it of a.items) { const h = a.cabHtml(it), hay = h.includes('data-probar'); if (hay !== (it.tab === 'car')) sin.push(it.id); if (it.tab === 'car' && !window.__gye.CAR_TYPES[a.paraProbar(it).tipo]) sin.push(it.id + '?'); }
    return { n: a.items.filter((i) => i.tab === 'car').length, sin };
  });
  check(size, 'todos los vehículos tienen «Probar», y solo ellos', faltan.n > 80 && !faltan.sin.length, `${faltan.n} vehículos ${faltan.sin.join(' ')}`);
  const id1 = await page.evaluate(() => (window.__gye.admin.items.find((i) => i.tab === 'car' && i.m && /hilux/i.test(i.id) && i.toggle) || window.__gye.admin.items.find((i) => i.tab === 'car' && i.toggle)).id);
  check(size, 'se escoge un carro', await pick(id1), id1);
  await page.waitForTimeout(3500);
  // otro color, para ver que sale con ese
  const color = await page.evaluate(() => { const b = [...document.querySelectorAll('#admin .adm-opts [data-paint]')].filter((e) => /^#/.test(e.dataset.paint) && e.getClientRects().length); const e = b[b.length - 1]; if (e) e.click(); return window.__gye.admin.view.paint; });
  await page.waitForTimeout(800);
  check(size, 'el botón «Probar» se ve entero', await cabe('#admin [data-probar]'));
  await shot(page, P('01-boton'));
  await toca('#admin [data-probar]');
  await page.waitForTimeout(500);
  check(size, 'pregunta dónde y con quién', (await estado(page)).pide && await cabe('#probar .caja') && await cabe('#probar [data-si]'));
  check(size, 'viene marcado: otros vehículos, sin personas', await page.evaluate(() => { const b = document.querySelector('#probar [data-gente][aria-checked="true"]'); return !!b && b.dataset.gente === '2' && /Sin personas/.test(b.textContent); }));
  const nombres = await page.evaluate(() => [...document.querySelectorAll('#probar [role="radio"] b')].map((b) => b.textContent).join(' | '));
  check(size, 'los ocho lugares y los tres modos', /Lomas de Urdesa \| Narcisa de Jesús \| Vía a Samborondón \| Mapasingue \| Peñón del Río \| Cerro de La Joya \| Cerro Grande \| Vía a la Costa \| Otros vehículos \| Vehículos y gente \| Sin nada$/.test(nombres), nombres);
  check(size, 'cabe todo sin deslizar', await page.evaluate(() => { const c = document.querySelector('#probar .caja'); return c.scrollHeight <= c.clientHeight + 1; }), await page.evaluate(() => { const c = document.querySelector('#probar .caja'); return `${c.scrollHeight} de ${c.clientHeight}`; }));
  const corta = await page.evaluate(() => [...document.querySelectorAll('#probar button b, #probar button small')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getClientRects().length > 1 || e.offsetHeight > 48).map((e) => e.textContent));
  check(size, 'los nombres se leen enteros', !corta.length, corta.join(' / '));
  await shot(page, P('02-pregunta'));
  if (size === 'tel') { // un teléfono corto: se puede deslizar y «Empezar» no se pierde
    await page.setViewportSize({ width: 360, height: 600 }); await page.waitForTimeout(400);
    check(size, 'en un teléfono corto «Empezar» se ve', await cabe('#probar [data-si]') && await cabe('#probar .caja'));
    await shot(page, P('02-pregunta-corto'));
    await page.setViewportSize(o.viewport); await page.waitForTimeout(400);
  }
  await toca('#probar [data-no]');
  check(size, 'cancelar deja en el panel', await page.evaluate(() => window.__gye.admin.isOpen && !window.__gye.prueba.isOpen));

  if (process.env.PARTE === 'cerros') { await cerros(); await final(); return; }

  // ---------- Samborondón, sin nada ----------
  await toca('#admin [data-probar]');
  await escoge('samborondon', 0);
  let s = await sale('samborondón sin nada', 'samborondon', 0);
  const pint = await page.evaluate(() => window.__gye.player.vehicle.paint || null);
  check(size, 'sale con el color escogido', !color || !pint || String(pint).toLowerCase() === String(color).toLowerCase(), `${color} ${pint}`);
  await shot(page, P('03-samborondon-sin-nada'));
  check(size, 'los botones de la prueba caben', await cabe('#prueba-bar'));
  const choca = await page.evaluate(() => { // que no tapen nada de lo demás
    const r = document.getElementById('prueba-bar').getBoundingClientRect(), m = [];
    for (const e of document.querySelectorAll('#hud button, #minimap, #place, #dash > *, #clock, #touch button, #stick-base')) { if (e.closest('#prueba-bar') || getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden' || +getComputedStyle(e).opacity === 0) continue; const q = e.getBoundingClientRect(); if (q.width && q.height && q.left < r.right - 1 && q.right > r.left + 1 && q.top < r.bottom - 1 && q.bottom > r.top + 1) m.push(e.id || e.className); }
    return m;
  });
  check(size, 'y no tapan nada', !choca.length, choca.join(' '));
  s = await anda('04-samborondon', s, 12000);
  check(size, 'después de andar sigue vacía', s.carros === 0 && s.peds === 0, `${s.carros} ${s.peds}`);
  if (!tel) { for (const k of ['KeyP', 'KeyJ']) await page.keyboard.press(k); await page.waitForTimeout(400); check(size, 'el teléfono no se abre en la prueba', await page.evaluate(() => !window.__gye.phone.isOpen)); }

  // ---------- reiniciar ----------
  const v1 = s.v;
  if (tel) await page.tap('#prueba-bar [data-n="1"]'); else await page.keyboard.press('Digit1');
  await page.waitForTimeout(500);
  s = await sale('reiniciar', 'samborondon', 0);
  check(size, 'reiniciar lo devuelve a la salida', !!s.v && s.v.sp < 1 && Math.abs(s.v.x - 1075) < 3 && Math.abs(s.v.z + 10366) < 4, `${v1.x.toFixed(0)},${v1.z.toFixed(0)} → ${s.v.x.toFixed(0)},${s.v.z.toFixed(0)}`);

  // ---------- cambiar de lugar: Lomas de Urdesa, con gente ----------
  if (tel) await page.tap('#prueba-bar [data-n="2"]'); else await page.keyboard.press('Digit2');
  await page.waitForTimeout(400);
  check(size, 'cambiar de lugar vuelve a preguntar', (await estado(page)).pide);
  await shot(page, P('05-cambiar-lugar'));
  await escoge('lomas', 1);
  s = await sale('lomas con gente', 'lomas', 1);
  await page.waitForTimeout(5000);
  s = await estado(page);
  check(size, 'hay peatones y otros vehículos', s.carros > 2 && s.peds > 0, `${s.carros} vehículos, ${s.peds} personas`);
  await shot(page, P('06-lomas-con-gente'));
  await anda('07-lomas', s);

  // ---------- Narcisa de Jesús ----------
  if (tel) await page.tap('#prueba-bar [data-n="2"]'); else await page.keyboard.press('Digit2');
  await page.waitForTimeout(400);
  await escoge('narcisa', 1);
  s = await sale('narcisa con gente', 'narcisa', 1);
  await shot(page, P('08-narcisa-con-gente'));
  await anda('09-narcisa', s);

  await mapa(s);

  // ---------- volver al panel, y un vehículo de los fijos ----------
  if (tel) await page.tap('#prueba-bar [data-n="3"]'); else await page.keyboard.press('Digit3');
  await page.waitForTimeout(1500);
  check(size, 'vuelve al panel en el mismo vehículo', await page.evaluate((i) => window.__gye.admin.isOpen && window.__gye.admin.cur.id === i && !document.body.classList.contains('probando'), id1));
  await page.waitForTimeout(1500);
  check(size, 'y con el color que tenía', await page.evaluate((c) => window.__gye.admin.view.paint === c, color));
  await shot(page, P('10-vuelve-al-panel'));
  const fijo = await page.evaluate(() => (window.__gye.admin.items.find((i) => i.tab === 'car' && i.type === 'pol_tasman') || window.__gye.admin.items.find((i) => i.tab === 'car' && i.lock && !i.own)).id);
  check(size, 'se escoge uno de los fijos', await pick(fijo), fijo);
  await page.waitForTimeout(600);
  await toca('#admin [data-probar]');
  await escoge('lomas', 0);
  s = await sale('patrullero en lomas sin nada', 'lomas', 0);
  await shot(page, P('11-patrullero-lomas'));
  await anda('12-patrullero', s);
  check(size, 'nadie lo busca', (await estado(page)).nivel === 0);
  // y los grandes: la chiva, con gente en Narcisa de Jesús
  if (tel) await page.tap('#prueba-bar [data-n="3"]'); else await page.keyboard.press('Digit3');
  await page.waitForTimeout(1200);
  const chiva = await page.evaluate(() => (window.__gye.admin.items.find((i) => i.tab === 'car' && /chiva/i.test(i.name)) || {}).id);
  check(size, 'se escoge la chiva', !!chiva && await pick(chiva), chiva);
  await page.waitForTimeout(2500);
  await toca('#admin [data-probar]');
  await escoge('narcisa', 2);
  s = await sale('chiva en narcisa sin personas', 'narcisa', 2);
  await anda('13-chiva', s);
  await vaMapa('la chiva a otra avenida', { x: LUGAR_MAPA.x, z: LUGAR_MAPA.z, name: 'un punto de prueba' }, "14-chiva-mapa", 150);

  await final();
  // ---------- el mapa durante la prueba ----------
  async function abreMapa() { if (tel) await page.tap('#btn-map'); else await page.keyboard.press('KeyM'); return waitFor(page, () => window.__gye.cityMap.isOpen && window.__gye.cityMap.data, null, 40000); }
  async function vaMapa(nombre, d, foto, max, toque = false) { // marca el punto, «Ir ahí» y revisa dónde quedó
    const v0 = await page.evaluate(() => { const v = window.__gye.player.vehicle; window.__v0 = v; return { tipo: v.type, paint: v.paint || null, gente: window.__gye.prueba.en.gente }; });
    check(size, `${nombre}: el mapa se abre`, await abreMapa());
    if (toque) { await page.waitForTimeout(600); await toca('#map-zout'); await page.waitForTimeout(300); const c = { x: o.viewport.width * 0.62, y: o.viewport.height * 0.36 }; if (tel) await page.touchscreen.tap(c.x, c.y); else await page.mouse.click(c.x, c.y); await page.waitForTimeout(500); d = await page.evaluate(() => window.__gye.hud.dest); check(size, `${nombre}: el toque marca el punto`, !!d, d && d.name); }
    else await page.evaluate((q) => { const m = window.__gye.cityMap; m.setDest(q); m.cx = q.x; m.cz = q.z; m.redraw(); }, d);
    await page.waitForTimeout(500);
    await shot(page, P(`${foto}-marcado`));
    await toca('#map-go');
    await page.waitForTimeout(300);
    const ok = await waitFor(page, () => { const g = window.__gye; return document.getElementById('travel').classList.contains('hidden') && !g.cityMap.isOpen && g.player.vehicle && g.player.vehicle !== window.__v0 && g.prueba.v === g.player.vehicle; }, null, 90000);
    await page.waitForTimeout(3500);
    const s = await estado(page), m = s.v ? Math.hypot(s.v.x - d.x, s.v.z - d.z) : 1e9, q = await page.evaluate(() => { const g = window.__gye; return { paint: g.player.vehicle && g.player.vehicle.paint || null, gente: g.prueba.en && g.prueba.en.gente, radio: g.radio.idx, solo: g.radio.nombre || '' }; });
    check(size, `${nombre}: llega con el mismo vehículo, sano y al volante`, ok && !!s.v && s.v.tipo === v0.tipo && q.paint === v0.paint && s.v.dmg === 0 && s.barra && s.activa, `${s.v && s.v.tipo} ${q.paint}, daño ${s.v && s.v.dmg}`);
    check(size, `${nombre}: queda junto al punto, apoyado y fuera de casas y agua`, m < max && !s.v.agua && !s.v.tapado && Math.abs(s.v.y - s.v.piso) < 0.6 && s.v.up > 0.96, `a ${m.toFixed(0)} m, derecho ${s.v && s.v.up}, ${s.calle} · ${s.zona}`);
    check(size, `${nombre}: con la misma gente de antes`, q.gente === v0.gente, `${q.gente}`);
    check(size, `${nombre}: la radio no aparece`, !(await page.evaluate(() => ['radio', 'btn-radio'].some((i) => { const e = document.getElementById(i); return e && getComputedStyle(e).display !== 'none' && e.getClientRects().length; }))));
    await shot(page, P(foto));
    return s;
  }
  async function mapa() {
    if (tel) await page.tap('#prueba-bar [data-n="2"]'); else await page.keyboard.press('Digit2');
    await page.waitForTimeout(400);
    await escoge('lomas', 2);
    s = await sale('lomas sin personas', 'lomas', 2);
    await page.waitForTimeout(6000);
    s = await estado(page);
    check(size, 'salen otros vehículos y nadie a pie', s.carros > 2 && s.peds === 0 && s.gente3d === 0, `${s.carros} vehículos, ${s.peds} personas, ${s.gente3d} grupos`);
    await shot(page, P('09b-sin-personas'));
    check(size, 'el minimapa y el botón del mapa están', await page.evaluate(() => ['minimap', 'btn-map'].every((i) => { const e = document.getElementById(i); return getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; })));
    check(size, 'ningún otro botón tapa el del mapa', await page.evaluate(() => { const b = document.getElementById('btn-map'), r = b.getBoundingClientRect(); return [[0.1, 0.5], [0.5, 0.2], [0.5, 0.5], [0.5, 0.8], [0.9, 0.5]].every(([x, y]) => { const e = document.elementFromPoint(r.x + r.width * x, r.y + r.height * y); return e && (e === b || b.contains(e)); }); }));
    check(size, 'el mapa se abre en la prueba y dice dónde estás', await abreMapa() && await page.evaluate(() => { const g = window.__gye, m = g.cityMap, p = g.player.pos, q = m.toScreen(p.x, p.z); return q[0] > 0 && q[0] < innerWidth && q[1] > 0 && q[1] < innerHeight; }));
    await page.waitForTimeout(800);
    await shot(page, P('09c-mapa'));
    const p0 = (await estado(page)).v; await page.waitForTimeout(1200); const p1 = (await estado(page)).v;
    check(size, 'con el mapa abierto el vehículo se queda quieto', Math.hypot(p0.x - p1.x, p0.z - p1.z) < 0.2);
    if (tel) await page.tap('#map-close'); else await page.keyboard.press('KeyM');
    await page.waitForTimeout(400);
    check(size, 'y se cierra sin moverlo', !await page.evaluate(() => window.__gye.cityMap.isOpen));
    await vaMapa('un punto tocado en el mapa', null, '09d-mapa-toque', 400, true);
    s = await vaMapa('un sitio lejos', { x: LUGAR_MAPA.x, z: LUGAR_MAPA.z, name: "un punto de prueba" }, "09e-mapa-lejos", 150);
    await page.waitForTimeout(3000); s = await estado(page);
    check(size, 'allá también hay vehículos y nadie a pie', s.carros > 0 && s.peds === 0 && s.gente3d === 0, `${s.carros} vehículos, ${s.peds} personas, ${s.gente3d} grupos`);
    const a0 = s.v;
    if (tel) await page.tap('#prueba-bar [data-n="1"]'); else await page.keyboard.press('Digit1');
    await page.waitForTimeout(800);
    await waitFor(page, () => document.getElementById('travel').classList.contains('hidden') && window.__gye.prueba.v === window.__gye.player.vehicle, null, 40000);
    await page.waitForTimeout(1500); s = await estado(page);
    check(size, 'reiniciar lo deja en ese mismo punto', Math.hypot(s.v.x - a0.x, s.v.z - a0.z) < 8, `a ${Math.hypot(s.v.x - a0.x, s.v.z - a0.z).toFixed(1)} m`);
    if (tel) await page.tap('#prueba-bar [data-n="2"]'); else await page.keyboard.press('Digit2');
    await page.waitForTimeout(500);
    check(size, '«Cambiar lugar» también ofrece el punto del mapa', await page.evaluate(() => { const b = document.querySelector('#probar [data-lugar="mapa"]'); return !!b && b.getAttribute('aria-checked') === 'true'; }) && await cabe('#probar .caja') && await cabe('#probar [data-si]'));
    await shot(page, P('09f-cambiar'));
    await toca('#probar [data-no]'); await page.waitForTimeout(400);
    // en medio del monte, sin calle al lado
    await vaMapa('un sitio sin calle', { ...await page.evaluate(() => { const L = window.__gye.LUGARES.find((l) => l.id === 'costa'); return { x: L.p[0], z: L.p[1] }; }), name: 'el cerro' }, '09g-mapa-monte', 45);
    // y en el agua no va a ningún lado
    await abreMapa();
    const antesAgua = (await estado(page)).v;
    const agua = await page.evaluate(() => { const g = window.__gye, W = g.world, m = g.cityMap, B = W.bounds; for (let x = B.minX + 200; x < B.maxX; x += 250) for (let z = B.minZ + 200; z < B.maxZ; z += 250) if (W.inWater(x, z) && !m.nearestDrive(x, z, 400)) { m.setDest({ x, z, name: 'un punto en el agua' }); return [x, z]; } return null; });
    await toca('#map-go'); await page.waitForTimeout(600);
    const d = await page.evaluate(() => ({ abierto: window.__gye.cityMap.isOpen, dice: window.__gye.cityMap.msgEl.textContent }));
    check(size, 'a un punto en el agua no va, y dice por qué', !!agua && d.abierto && /agua/.test(d.dice) && Math.hypot((await estado(page)).v.x - antesAgua.x, (await estado(page)).v.z - antesAgua.z) < 1, `${agua} ${d.dice}`);
    await shot(page, P('09h-agua'));
    if (tel) await page.tap('#map-close'); else await page.keyboard.press('KeyM');
    await page.waitForTimeout(400);
    check(size, 'la partida guardada sigue igual después del mapa', await guardada(page) === antes);
  }
  // ---------- la partida, intacta ----------
  async function final() {
  if (!await page.evaluate(() => window.__gye.admin.isOpen)) { if (tel) await page.tap('#prueba-bar [data-n="3"]'); else await page.keyboard.press('Digit3'); }
  await page.waitForTimeout(1200);
  check(size, 'la partida guardada no cambió', await guardada(page) === antes);
  check(size, 'ningún error en la página', !errors.length, errors.slice(0, 5).join(' / '));
  await page.evaluate(() => { window.__antes = true; window.__gye.admin.close(); });
  await waitFor(page, () => !window.__antes, null, 20000);
  await ready(page);
  await page.waitForTimeout(800);
  const f = await page.evaluate(() => ({ url: location.search, admin: window.__gye.admin.isOpen, plata: window.__gye.wallet.money, inicio: !document.getElementById('start').classList.contains('hidden') }));
  check(size, 'al cerrar el panel vuelve al inicio, con la partida como estaba', !/admin/.test(f.url) && !f.admin && f.inicio && f.plata === 123.45 && await guardada(page) === antes, JSON.stringify(f));
  await ctx.close();
  }

  // ---------- los cinco lugares de lomas: cada uno con un vehículo distinto ----------
  async function cerros() {
    const LISTA = process.env.TIPO ? ['mapasingue', 'penon', 'joya', 'grande', 'costa'].map((l, i) => [process.env.TIPO, l, i === 0 ? 1 : 2]) : [['m_chevrolet_vitara_4x4', 'costa', 0], ['m_chevrolet_aveo', 'penon', 2], ['bus_urbano', 'mapasingue', 1], ['rig', 'grande', 2], ['moto', 'joya', 2], ['m_chiva_fiestera', 'costa', 1]];
    let k = 20;
    for (const [tipo, lugar, gente] of LISTA) {
      const id = await page.evaluate((t) => { const I = window.__gye.admin.items.filter((i) => i.tab === 'car'), q = (f) => (I.find(f) || {}).id; return q((i) => i.id === t || i.type === t || (i.m && i.m.id === t)) || q((i) => String(i.type || i.id).startsWith(t)) || q((i) => i.id.includes(t)); }, tipo);
      check(size, `se escoge ${tipo}`, !!id && await pick(id), id);
      await page.waitForTimeout(1500);
      await toca('#admin [data-probar]');
      await page.waitForTimeout(300);
      await escoge(lugar, gente);
      let s = await sale(`${tipo} en ${lugar}`, lugar, gente);
      if (gente) { await page.waitForTimeout(6000); s = await estado(page); console.log(`     [${size}] ${lugar}: ${s.carros} vehículos y ${s.peds} personas alrededor`); }
      await shot(page, P(`${k}-${lugar}`));
      const f = await anda(`${k + 1}-${lugar}`, s, 12000);
      check(size, `${tipo} en ${lugar}: sube sin volcarse`, !!f.v && f.v.up > 0.6, `derecho ${f.v && f.v.up}, daño ${f.v && f.v.dmg}`);
      // y la subida entera, a paso rápido y con las paredes del mapa: doce segundos a fondo
      const sube = await page.evaluate(() => { const v = window.__gye.player.vehicle, y0 = v.y, x0 = v.pos.x, z0 = v.pos.z; let up = 1, y1 = y0; for (let i = 0; i < 720; i++) { v.drive(1 / 60, 1, 0, false); up = Math.min(up, v.fis ? v.fis.up : 1); y1 = Math.max(y1, v.y); } return { alto: y1 - y0, up, fin: v.fis ? v.fis.up : 1, m: Math.hypot(v.pos.x - x0, v.pos.z - z0), dmg: v.damage }; });
      check(size, `${tipo} en ${lugar}: sube la loma y queda sobre sus llantas`, sube.alto > 6 && sube.fin > 0.6 && sube.up > 0.3, `${sube.alto.toFixed(0)} m más arriba en ${sube.m.toFixed(0)} m, lo más ladeado ${sube.up.toFixed(2)}, daño ${sube.dmg.toFixed(2)}`);
      await page.waitForTimeout(1500);
      await shot(page, P(`${k + 1}-${lugar}-arriba`));
      if (!tel) { // de cerca, desde atrás y parado: que las llantas queden sobre el suelo que se ve
        await page.keyboard.down('Space');
        await waitFor(page, () => window.__gye.player.vehicle.absSpeed < 0.5, null, 40000);
        await page.keyboard.press('KeyV');
        const cerca = await waitFor(page, () => { const g = window.__gye, v = g.player.vehicle, c = g.camera.position; return g.lowView > 0.97 && Math.hypot(c.x - v.pos.x, c.y - v.y, c.z - v.pos.z) < 30; }, null, 150000);
        check(size, `${tipo} en ${lugar}: la vista detrás del vehículo`, !!cerca);
        await shot(page, P(`${k + 1}-${lugar}-detras`));
        await page.keyboard.press('KeyV');
        await waitFor(page, () => window.__gye.lowView < 0.03, null, 40000);
        await page.keyboard.up('Space');
      }
      k += 2;
      if (tel) await page.tap('#prueba-bar [data-n="3"]'); else await page.keyboard.press('Digit3');
      await page.waitForTimeout(1500);
      check(size, 'vuelve al panel', await page.evaluate(() => window.__gye.admin.isOpen));
    }
  }
}
const T = { pc: ['pc', { viewport: { width: 1440, height: 900 } }], tel: ['tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], acostado: ['acostado', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }] };
for (const k of cual === 'ambos' ? ['pc', 'tel'] : cual.split(',')) { try { await run(...T[k]); } catch (e) { check(k, 'la prueba terminó', false, String(e).slice(0, 400)); } }
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
