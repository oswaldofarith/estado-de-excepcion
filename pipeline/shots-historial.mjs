// Prueba del historial de misiones en un Chromium sin pantalla (computadora y teléfono), con una partida guardada de las
// de antes: Tab o 📋 lo abre y pausa el juego, se ven completadas y no completadas, se repite una de principio a fin sin
// cobrar ni cambiar el avance, se deja otra a medias («Las Cafivas») y se recarga la página en plena repetición.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-historial.mjs capturas [pc|tel|inicios]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', solo = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const PARTIDA = { v: 1, savedAt: Date.now() - 864e5, money: 250, hour: 16, player: { x: -1338.6, z: -6872, heading: 0, inOwn: false }, progress: { jobs: 2, earned: 40, since: 1 }, extra: { misiones: { v: 1, done: ['viveres', 'motorizado', 'camioneta', 'cafivas'] } } };
const TODAS = { ...PARTIDA, extra: { misiones: { v: 1, done: ['viveres', 'motorizado', 'camioneta', 'denuncia', 'toque', 'jj', 'cafivas'], acc: [] } } };
const AVANCE = 'viveres,motorizado,camioneta,cafivas';

for (const size of ['pc', 'bajo', 'tel', 'inicios']) {
  if (solo && !(solo === size || (solo === 'pc' && size === 'bajo'))) continue;
  const tel = size === 'tel' || size === 'bajo';
  const ctx = await browser.newContext(size === 'tel' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : size === 'bajo' ? { viewport: { width: 780, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((d) => { if (!localStorage.getItem('estado-de-excepcion.partida')) localStorage.setItem('estado-de-excepcion.partida', JSON.stringify(d)); }, size === 'inicios' ? TODAS : PARTIDA);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = async (n) => { try { await page.screenshot({ path: `${out}/${size}-${n}.png`, timeout: 90000 }); } catch (e) { console.log('sin captura', n, String(e).split('\n')[0]); } };
  const entrar = async () => {
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    if (tel) await page.tap('#play'); else await page.click('#play');
    await page.waitForTimeout(2500);
    // los encargos sueltos no escriben, para que no se crucen
    await page.evaluate(() => { const s = window.__gye.missions.sideOffered; s.add('jj'); s.add('cafivas'); });
  };
  const abre = async () => { if (tel) await page.tap('#btn-hist'); else await page.keyboard.press('Tab'); return waitFor(page, () => window.__gye.historial.isOpen, 8000); };
  const st = () => page.evaluate(() => { const g = window.__gye, M = g.missions, a = M.active, s = a && a.m.steps[a.i]; return { mis: a ? a.m.id : null, step: s ? s.type : null, rep: M.replay ? M.replay.id : null, done: [...M.done].join(), plata: g.wallet.money, talk: M.talk.isOpen, x: Math.round(g.player.pos.x), z: Math.round(g.player.pos.z), toast: document.getElementById('toast').textContent }; });
  const guardada = () => page.evaluate(() => { window.__gye.saveGame.write(); return JSON.parse(localStorage.getItem('estado-de-excepcion.partida')); });
  const repite = async (id) => { if (tel) await page.tap(`#hist [data-rep="${id}"]`); else await page.click(`#hist [data-rep="${id}"]`); };

  await entrar();
  if (size === 'inicios') { // cada misión empieza de verdad donde te deja el traslado, llegando a pie y en tu carro
    await page.evaluate(() => { window.__gye.look.render = () => {}; });
    const antes = JSON.stringify((await guardada()).extra.misiones);
    for (const id of TODAS.extra.misiones.done.filter((x) => x !== 'cafivas')) for (const enCarro of [false, true]) {
      const como = enCarro ? 'en carro' : 'a pie', r = await page.evaluate(([i, c]) => {
        const g = window.__gye, M = g.missions, P = g.player;
        if (c) { P.vehicle = g.ownCar; g.ownCar.driver = 'player'; P.mesh.visible = false; P.pos.x = g.ownCar.pos.x; P.pos.z = g.ownCar.pos.z; }
        else if (P.vehicle) { P.vehicle.driver = null; P.vehicle = null; P.mesh.visible = true; }
        return M.repetir(g.historial.lista().find((f) => f.m.id === i).m);
      }, [id, enCarro]);
      const conCarro = await page.evaluate((i) => !!window.__gye.historial.lista().find((f) => f.m.id === i).m.car, id);
      await waitFor(page, () => { const M = window.__gye.missions; return M.talk.isOpen || (document.getElementById('travel').classList.contains('hidden') && M.replay && /Repites/.test(document.getElementById('toast').textContent)); }, 90000);
      const abre2 = await waitFor(page, () => window.__gye.missions.talk.isOpen, conCarro && !enCarro ? 1500 : 15000);
      const d = await page.evaluate((i) => { const g = window.__gye, M = g.missions, m = g.historial.lista().find((f) => f.m.id === i).m, p = M.places[m.start], P = g.player.pos, c = g.ownCar.pos; return { persona: p ? +Math.hypot(P.x - p.x, P.z - p.z).toFixed(1) : null, carro: +Math.hypot(P.x - c.x, P.z - c.z).toFixed(1), va: g.player.vehicle === g.ownCar }; }, id);
      if (conCarro && !enCarro) check(size, `${id} ${como}: pide carro y el tuyo quedó cerca`, !r && !abre2 && d.persona < 12 && d.carro < 100, `${r} ${JSON.stringify(d)}`);
      else check(size, `${id} ${como}: empieza donde te deja`, !r && abre2, `${r} ${JSON.stringify(d)}`);
      if (conCarro && !enCarro) { // y con solo subirse ahí, empieza
        await page.evaluate(() => { const g = window.__gye, P = g.player; P.vehicle = g.ownCar; g.ownCar.driver = 'player'; P.mesh.visible = false; P.pos.x = g.ownCar.pos.x; P.pos.z = g.ownCar.pos.z; });
        check(size, `${id}: al subirte a tu carro, empieza`, await waitFor(page, () => window.__gye.missions.talk.isOpen, 15000));
      }
      await page.evaluate(() => { const M = window.__gye.missions; if (M.talk.isOpen) M.talk.finish ? M.talk.finish() : M.talk.close(); M.dejarRepeticion(false); });
      await waitFor(page, () => { const M = window.__gye.missions; if (M.replay && !M.talk.isOpen) M.dejarRepeticion(false); return !M.replay && !M.active && !M.talk.isOpen; }, 8000);
    }
    check(size, 'después de todo, el avance y la plata siguen iguales', JSON.stringify((await guardada()).extra.misiones) === antes && (await st()).plata === 250);
    check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close(); continue;
  }
  let s = await st();
  check(size, 'la partida de antes conserva sus misiones y su plata', s.done === AVANCE && s.plata === 250, JSON.stringify(s));
  // el botón de la esquina: se ve entero y no se monta sobre otros
  const esq = await page.evaluate(() => {
    const r = (e) => e.getBoundingClientRect(), b = r(document.getElementById('btn-hist'));
    const otros = [...document.querySelectorAll('#corner button, #minimap, .tbtn')].filter((e) => e.id !== 'btn-hist' && r(e).width > 0 && getComputedStyle(e).visibility !== 'hidden');
    const choca = otros.filter((e) => { const o = r(e); return o.left < b.right - 1 && o.right > b.left + 1 && o.top < b.bottom - 1 && o.bottom > b.top + 1; }).map((e) => e.id);
    return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), dentro: b.right <= innerWidth && b.bottom <= innerHeight, choca };
  });
  // con el teléfono acostado los botones del juego ya se montaban unos sobre otros: ahí basta con que se pueda tocar (sigue abajo)
  check(size, 'el botón 📋 se ve entero y no choca con otros', esq.dentro && esq.w > 20 && (size === 'bajo' || !esq.choca.length), JSON.stringify(esq));
  await shot('1-juego');

  // ---------- la pantalla ----------
  check(size, tel ? '📋 abre el historial' : 'Tab abre el historial', await abre());
  await page.waitForTimeout(600);
  await shot('2-historial');
  const v = await page.evaluate(async () => {
    const h = document.getElementById('hist'), sh = h.querySelector('.sheet'), r = sh.getBoundingClientRect(), hora = window.__gye.daynight.hour;
    await new Promise((f) => setTimeout(f, 700));
    return { si: h.querySelectorAll('.h-fila.hecha').length, total: h.querySelectorAll('.h-fila').length, rep: h.querySelectorAll('[data-rep]').length, cabe: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, ancho: sh.scrollWidth <= sh.clientWidth + 1, pausa: window.__gye.daynight.hour === hora, fotos: [...h.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0), boton: Math.min(...[...h.querySelectorAll('[data-rep]')].map((b) => b.getBoundingClientRect().height)), avance: h.querySelector('.h-avance').textContent.trim() };
  });
  check(size, 'cuatro completadas, tres por hacer y un «Repetir» en cada completada', v.si === 4 && v.total === 7 && v.rep === 4, JSON.stringify(v));
  check(size, 'cabe en la pantalla, con el juego en pausa y los retratos cargados', v.cabe && v.ancho && v.pausa && v.fotos && v.boton >= 39);
  await page.evaluate(() => { const e = document.querySelector('#hist .sheet'); e.scrollTop = 1e6; });
  await page.waitForTimeout(300);
  await shot('3-historial-abajo');
  if (!tel) {
    for (const [k, id] of [['KeyM', 'map'], ['KeyP', 'phone'], ['KeyO', 'opts'], ['F1', 'ctrls']]) {
      await page.keyboard.press(k);
      check(size, `con el historial abierto, ${k} no abre otra cosa encima`, await page.evaluate((i) => document.getElementById(i).classList.contains('hidden'), id));
    }
    await page.keyboard.press('Digit7');
    check(size, 'una no completada no se repite y lo dice', await page.evaluate(() => window.__gye.historial.isOpen && /solo se repiten las completadas/.test(document.querySelector('#hist .h-aviso').textContent)));
    await page.keyboard.press('Tab');
    check(size, 'Tab lo cierra', await waitFor(page, () => !window.__gye.historial.isOpen, 3000));
    for (const [k, id] of [['KeyM', 'map'], ['KeyO', 'opts'], ['KeyP', 'phone'], ['F1', 'ctrls']]) {
      await page.keyboard.press(k); await waitFor(page, (i) => !document.getElementById(i).classList.contains('hidden'), 6000, id);
      await page.keyboard.press('Tab');
      check(size, `con otra pantalla abierta (${id}), Tab no lo abre encima`, await page.evaluate(() => !window.__gye.historial.isOpen));
      if (id === 'ctrls') { await page.evaluate(() => [...document.querySelectorAll('#ctrls .cr')].find((e) => /historial de misiones/.test(e.textContent) && e.offsetParent)?.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); await shot('4-controles'); }
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      if (id === 'phone' && await page.evaluate(() => window.__gye.phone.isOpen)) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
    }
  } else {
    await page.tap('#hist .close');
    check(size, '✕ lo cierra', await waitFor(page, () => !window.__gye.historial.isOpen, 3000));
    await page.tap('#btn-opts'); await waitFor(page, () => !document.getElementById('opts').classList.contains('hidden'), 4000);
    await page.tap('#opts [data-go="controles"]'); await page.waitForTimeout(500);
    check(size, 'la lista de controles lo nombra', await page.evaluate(() => { const e = [...document.querySelectorAll('#ctrls .cr')].find((x) => /historial de misiones/.test(x.textContent) && x.offsetParent); if (e) e.scrollIntoView({ block: 'center' }); return !!e; }));
    await page.waitForTimeout(300); await shot('4-controles');
    await page.tap('#ctrls [data-close]'); await page.waitForTimeout(400);
  }
  if (size === 'bajo') { check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | ')); await ctx.close(); continue; } // teléfono acostado: solo la pantalla

  // ---------- repetir una de principio a fin ----------
  await abre();
  if (tel) await repite('viveres'); else await page.keyboard.press('Enter'); // la primera de la lista ya está elegida
  check(size, 'Víveres: se cierra, te lleva y se abre la escena', await waitFor(page, () => window.__gye.missions.talk.isOpen && window.__gye.missions.replay, 120000), JSON.stringify(await st()));
  s = await page.evaluate(() => { const g = window.__gye, p = g.missions.places.aracely; return Math.hypot(g.player.pos.x - p.x, g.player.pos.z - p.z); });
  check(size, 'Víveres: quedaste junto a la Señora Chelita', s < 6, s.toFixed(1) + ' m');
  await page.waitForTimeout(1200); await shot('5-repite-escena');
  if (tel) await page.tap('#talk .tk-skip'); else await page.keyboard.press('Escape');
  await waitFor(page, () => !window.__gye.missions.talk.isOpen, 5000); await page.waitForTimeout(1500);
  s = await st(); check(size, 'Víveres: se juega otra vez', s.mis === 'viveres' && s.rep === 'viveres', JSON.stringify(s));
  await abre(); await page.waitForTimeout(400); await shot('6-repitiendo');
  await repite('motorizado');
  check(size, 'a media repetición no deja empezar otra', await page.evaluate(() => window.__gye.historial.isOpen && /Ya estás repitiendo/.test(document.querySelector('#hist .h-aviso').textContent)));
  if (tel) await page.tap('#hist .close'); else await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.evaluate(() => { const g = window.__gye, w = g.ownCar, P = g.player; const s = w.t.W / 2 + 1, h = w.heading; P.pos.x = w.pos.x - Math.sin(h) * s + Math.cos(h) * 0.6; P.pos.z = w.pos.z + Math.cos(h) * s + Math.sin(h) * 0.6; }); // junto a la puerta de adelante: más atrás, E abre la de atrás
  await waitFor(page, () => window.__gye.player.near === window.__gye.ownCar, 6000);
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  check(size, 'Víveres: subes al carro', await waitFor(page, () => window.__gye.player.vehicle === window.__gye.ownCar, 150000), JSON.stringify(await page.evaluate(() => { const g = window.__gye, P = g.player, c = g.ownCar, dx = P.pos.x - c.pos.x, dz = P.pos.z - c.pos.z, h = c.heading; return { adelante: +(dx * Math.cos(h) + dz * Math.sin(h)).toFixed(2), lado: +(dz * Math.cos(h) - dx * Math.sin(h)).toFixed(2), panel: P.panelNear(c), abierta: P.nearPanelOpen, subiendo: !!P.entering, cerca: P.near === c }; })));
  await waitFor(page, () => { const a = window.__gye.missions.active; return a && a.m.steps[a.i].type === 'goto'; }, 8000);
  await page.waitForTimeout(800); await shot('7-panel');
  for (const d of [45, 4]) {
    await page.evaluate((dd) => { const g = window.__gye, p = g.missions.places.charo, w = g.player.vehicle, a = p.h + Math.PI; w.pos.x = p.x + Math.cos(a) * dd; w.pos.z = p.z + Math.sin(a) * dd; w.vel.x = w.vel.z = 0; w.heading = p.h + Math.PI / 2; w.sync(); g.player.pos.x = w.pos.x; g.player.pos.z = w.pos.z; }, d);
    if (d === 45) await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await page.waitForTimeout(500);
  }
  check(size, 'Víveres: la escena final', await waitFor(page, () => window.__gye.missions.talk.isOpen, 30000), JSON.stringify(await st()));
  if (tel) await page.tap('#talk .tk-skip'); else await page.keyboard.press('Escape');
  check(size, 'Víveres: termina la repetición y lo avisa', await waitFor(page, () => !window.__gye.missions.replay && /Misión repetida/.test(document.getElementById('toast').textContent), 8000));
  await shot('8-termino');
  s = await st(); let g = await guardada();
  check(size, 'no se cobró otra vez y el avance es el mismo', s.plata === 250 && g.money === 250 && s.done === AVANCE && g.extra.misiones.done.join() === AVANCE, JSON.stringify(g.extra.misiones));

  // ---------- una que pide carro, y recargar a la mitad ----------
  await abre(); await repite('motorizado');
  check(size, 'El motorizado: empieza', await waitFor(page, () => window.__gye.missions.talk.isOpen && window.__gye.missions.replay, 120000), JSON.stringify(await st()));
  if (tel) await page.tap('#talk .tk-skip'); else await page.keyboard.press('Escape');
  await page.waitForTimeout(1500); s = await st();
  check(size, 'El motorizado: en marcha', s.mis === 'motorizado' && s.step === 'deliver', JSON.stringify(s));
  await guardada(); await entrar(); s = await st();
  check(size, 'recargar en plena repetición: solo se acaba la repetición', s.done === AVANCE && !s.rep && !s.mis && s.plata === 250, JSON.stringify(s));

  // ---------- «Las Cafivas»: el salto, la hora y dejarla a medias ----------
  await abre(); await repite('cafivas');
  check(size, 'Las Cafivas: te lleva y empieza', await waitFor(page, () => { const a = window.__gye.missions.active; return a && a.m.id === 'cafivas' && a.i === 0; }, 120000), JSON.stringify(await st()));
  s = await page.evaluate(() => { const q = window.__gye, P = q.player.pos; return { hora: +q.daynight.hour.toFixed(2), d: Math.round(Math.hypot(P.x - 2085, P.z + 5623)) }; });
  check(size, 'Las Cafivas: junto a Village Plaza a la 01:30', s.d < 60 && Math.abs(s.hora - 1.5) < 0.2, JSON.stringify(s));
  await page.evaluate(() => { const q = window.__gye, p = q.missions.places.sa; q.player.pos.x = p.x + 16; q.player.pos.z = p.z; });
  check(size, 'Las Cafivas: te esperan afuera de SA', await waitFor(page, () => window.__gye.missions.caf.g.size >= 4, 60000));
  await page.waitForTimeout(2500); await shot('9-cafivas');
  await abre(); await page.waitForTimeout(400);
  if (tel) await page.tap('#hist [data-dejar]'); else await page.keyboard.press('Delete');
  check(size, 'dejar de repetir: lo avisa y todo queda libre', await waitFor(page, () => { const M = window.__gye.missions; return !M.active && !M.replay && !M.salto && M.caf.g.size === 0 && /Dejaste la repetición/.test(document.getElementById('toast').textContent); }, 20000), JSON.stringify(await st()));
  await page.waitForTimeout(500); await shot('10-dejaste');
  s = await st(); g = await guardada();
  check(size, 'al final, la misma plata y el mismo avance', s.plata === 250 && g.extra.misiones.done.join() === AVANCE, JSON.stringify(g.extra.misiones));
  // la siguiente del capítulo sigue su curso
  check(size, 'el capítulo sigue: llega el mensaje de Don Lalo', await waitFor(page, () => window.__gye.phone.threads.some((t) => t.who === 'lalo' && t.offer), 60000));
  await abre(); await page.waitForTimeout(400);
  check(size, 'y en el historial ya sale con su nombre', await page.evaluate(() => /La denuncia/.test(document.querySelector('#hist .mensaje').textContent)));
  await page.evaluate(() => { const e = document.querySelector('#hist .mensaje'); if (e) e.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(300); await shot('11-mensaje');
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
