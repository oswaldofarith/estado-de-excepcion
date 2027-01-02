// Prueba del sonido del juego en un Chromium sin pantalla (computadora 1440×900 y teléfono 390×844):
// 1) al empezar el audio corre, sin lluvia no suena lluvia y el ambiente tiene un barrio válido;
// 2) caminando suenan pasos; el nivel de salida no se satura ni queda en silencio;
// 3) Opciones (O o ⚙️) muestra las cinco barras de volumen; al moverlas cambia el canal, se guarda y sigue tras recargar;
// 4) al subir al carro suenan puerta y arranque, la calle se apaga un poco y la radio sigue saliendo por su canal;
// 5) N apaga todo y lo devuelve al volumen elegido;
// 6) con ?lluvia=si suena la lluvia, y en el carro el techo y las plumas;
// 7) en el centro el ambiente es de centro y en un barrio popular, de barrio.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-sonido.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => {
  results.push({ size, name, ok: !!ok, extra: String(extra) });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const note = (size, name, extra) => { results.push({ size, name, info: true, extra: String(extra) }); console.log(`nota [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };

// contadores de los sonidos sueltos (pasos, puerta, arranque, plumas, golpes)
const hook = (page) => page.evaluate(() => {
  const s = window.__gye.sound, c = (window.__cnt = { step: 0, door: 0, ignition: 0, wiper: 0, thud: 0, airBrake: 0, sample: 0 });
  for (const k of Object.keys(c)) { const o = s[k].bind(s); s[k] = (...a) => { c[k]++; return o(...a); }; }
});
const cnt = (page) => page.evaluate(() => ({ ...window.__cnt }));
const snd = (page) => page.evaluate(() => {
  const s = window.__gye.sound, g = (n) => (n ? +n.gain.value.toFixed(3) : null);
  return { ctx: s.ctx && s.ctx.state, master: g(s.master), fx: g(s.fx), amb: g(s.ambOut), radio: g(s.radioBus), cabin: s.cabin ? Math.round(s.cabin.frequency.value) : null,
    hiss: g(s.rainHiss && s.rainHiss.g), low: g(s.rainLow && s.rainLow.g), roof: g(s.roof && s.roof.g), city: g(s.city && s.city.g), vol: { ...s.vol }, muted: s.muted, live: s.live,
    perfil: s.ambiente.perfil, count: { ...s.ambiente.count }, saved: localStorage.getItem('gye-volumen') };
});
// nivel de la salida final durante unos segundos (pico y promedio)
const level = (page, secs) => page.evaluate(async (secs) => {
  const s = window.__gye.sound, an = s.ctx.createAnalyser();
  an.fftSize = 2048; s.out.connect(an);
  const buf = new Float32Array(an.fftSize);
  let sum = 0, n = 0, peak = 0, bad = 0;
  const t0 = performance.now();
  while (performance.now() - t0 < secs * 1000) {
    an.getFloatTimeDomainData(buf);
    for (const v of buf) { if (!Number.isFinite(v)) { bad++; continue; } sum += v * v; n++; const a = Math.abs(v); if (a > peak) peak = a; }
    await new Promise((r) => setTimeout(r, 40));
  }
  s.out.disconnect(an);
  return { rms: +Math.sqrt(sum / Math.max(1, n)).toFixed(4), peak: +peak.toFixed(3), bad };
}, secs);
const levelOk = (l) => l.bad === 0 && l.peak < 0.99 && l.rms > 0.0003;
const lv = (l) => `promedio ${l.rms} · pico ${l.peak}`;

async function start(page, url, phone) {
  await page.goto(base + url, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), 8000);
  await page.waitForTimeout(3000);
  await hook(page);
}
async function openOpts(page, phone) {
  if (phone) await page.tap('#btn-opts'); else await page.keyboard.press('KeyO');
  return waitFor(page, () => !document.getElementById('opts').classList.contains('hidden'), 5000);
}
async function closeOpts(page, phone) {
  if (phone) await page.tap('#opts .close'); else await page.keyboard.press('Escape');
  await waitFor(page, () => document.getElementById('opts').classList.contains('hidden'), 5000);
  await page.waitForTimeout(400);
}
// sube al carro propio (se para al lado y despeja el tráfico de alrededor); si no hay, al que tenga cerca
async function enterCar(page, phone) {
  const own = await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    if (!c || p.vehicle) return false;
    p.pos.x = c.pos.x - Math.sin(c.heading) * 2.2; p.pos.z = c.pos.z + Math.cos(c.heading) * 2.2;
    for (const o of g.traffic.vehicles.slice()) if (o !== c && o.driver === 'ai' && !o.metro && !o.route && !o.police && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 60) g.traffic.removeVehicle(o);
    return true;
  });
  if (own) await waitFor(page, () => window.__gye.player.near === window.__gye.ownCar, 20000);
  if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  return waitFor(page, () => !!window.__gye.player.vehicle, 45000);
}
const vols = (page) => page.evaluate(() => [...document.querySelectorAll('#opts .opt-vol')].map((r) => {
  const i = r.querySelector('input'), b = i.getBoundingClientRect(), sh = document.querySelector('#opts .sheet').getBoundingClientRect();
  return { key: i.dataset.vol, value: +i.value, text: r.querySelector('output').textContent, w: Math.round(b.width), h: Math.round(b.height), inside: b.left >= sh.left && b.right <= sh.right && b.left >= 0 && b.right <= innerWidth, sel: r.classList.contains('sel') };
}));

async function run(size, phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // ---------- 1. empezar, seco y de día ----------
  await start(page, '?hora=12&lluvia=no', phone);
  let s = await snd(page);
  check(size, 'el audio corre al empezar a jugar', s.ctx === 'running', s.ctx);
  check(size, 'volúmenes de fábrica (80) y canales armados', s.vol.general === 80 && s.vol.carro === 80 && s.vol.ambiente === 80 && s.vol.radio === 80 && s.vol.musica === 80 && Math.abs(s.master - 0.8) < 0.02 && s.fx === 1 && s.amb === 1 && s.radio === 1, JSON.stringify(s.vol));
  check(size, 'sin lluvia no suena lluvia', s.hiss < 0.005 && s.low < 0.005 && s.roof < 0.005, `siseo ${s.hiss} · fondo ${s.low} · techo ${s.roof}`);
  check(size, 'el ambiente sabe en qué tipo de barrio estás', ['centro', 'popular', 'medio', 'alto', 'mixto', 'monte'].includes(s.perfil), s.perfil);
  check(size, 'el rumor de la ciudad suena', s.city > 0.01, `rumor ${s.city}`);
  let c = await cnt(page);
  check(size, 'al empezar no suena puerta ni arranque', c.door === 0 && c.ignition === 0, JSON.stringify(c));

  // ---------- 2. pasos y nivel a pie ----------
  if (!phone) {
    // con WebGL por software el juego avanza lento: se camina hasta haber avanzado 8 metros, tarde lo que tarde
    await page.evaluate(() => { const p = window.__gye.player; window.__p0 = { x: p.pos.x, z: p.pos.z }; });
    await page.keyboard.down('KeyW');
    await waitFor(page, () => { const p = window.__gye.player; return Math.hypot(p.pos.x - window.__p0.x, p.pos.z - window.__p0.z) > 8; }, 120000);
    await page.keyboard.up('KeyW');
    c = await cnt(page);
    const far = await page.evaluate(() => { const p = window.__gye.player; return +Math.hypot(p.pos.x - window.__p0.x, p.pos.z - window.__p0.z).toFixed(1); });
    check(size, 'caminando suenan los pasos', c.step >= 2 && c.step <= 8, `${c.step} pasos en ${far} m`);
  }
  let l = await level(page, 6);
  check(size, 'a pie: se oye y no se satura', levelOk(l), lv(l));

  // ---------- 3. barras de volumen en Opciones ----------
  check(size, 'se abren las opciones', await openOpts(page, phone));
  await page.waitForTimeout(500);
  let v = await vols(page);
  check(size, 'cinco barras de volumen: general, carro, calle, radio y música', v.map((x) => x.key).join() === 'general,carro,ambiente,radio,musica' && v.every((x) => x.value === 80 && x.text === '80 %'), v.map((x) => `${x.key}=${x.text}`).join(' '));
  check(size, 'las barras caben en la hoja y son cómodas de tocar', v.every((x) => x.inside && x.w >= 120 && x.h >= 24), v.map((x) => `${x.w}×${x.h}`).join(' '));
  check(size, 'con las opciones abiertas el juego calla', (await snd(page)).ctx === 'suspended');
  await shot(page, `${out}/${size}-opciones-volumen.png`);
  if (phone) await page.locator('#opts .opt-vol input[data-vol="radio"]').scrollIntoViewIfNeeded();
  await page.locator('#opts input[data-vol="radio"]').fill('40');
  await page.waitForTimeout(500);
  s = await snd(page); c = await cnt(page);
  v = await vols(page);
  check(size, 'bajar la radio a 40: cambia, se oye la muestra y se guarda', s.vol.radio === 40 && c.sample === 1 && /"radio":40/.test(s.saved || '') && v[3].text === '40 %', `${s.saved} · muestras ${c.sample}`);
  check(size, 'el canal de la radio baja a la mitad y los demás no se mueven', Math.abs(s.radio - 0.5) < 0.06 && s.fx === 1 && s.amb === 1, `radio ${s.radio} · carro ${s.fx} · calle ${s.amb}`);
  await page.locator('#opts input[data-vol="ambiente"]').fill('0');
  await page.waitForTimeout(300);
  v = await vols(page);
  check(size, 'calle en 0 dice «Sin sonido»', v[2].text === 'Sin sonido' && (await snd(page)).vol.ambiente === 0, v[2].text);
  if (!phone) {
    // con el teclado: bajar hasta «Volumen general» y dos toques a la izquierda
    for (let i = 0; i < 6; i++) { v = await vols(page); if (v[0].sel) break; await page.keyboard.press('ArrowDown'); }
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(300);
    s = await snd(page); v = await vols(page);
    check(size, 'con el teclado: flechas eligen la barra y la bajan', s.vol.general === 60 && v[0].text === '60 %' && v[0].sel, `general ${s.vol.general}`);
    await page.keyboard.press('ArrowRight');
    check(size, 'flecha derecha la sube', (await snd(page)).vol.general === 70);
  } else {
    await page.locator('#opts input[data-vol="general"]').fill('70');
  }
  await shot(page, `${out}/${size}-opciones-volumen-movido.png`);
  await page.waitForTimeout(1300);
  check(size, 'tras la muestra, el juego vuelve a callar con las opciones abiertas', (await snd(page)).ctx === 'suspended');
  await closeOpts(page, phone);
  check(size, 'al cerrar vuelve el sonido', await waitFor(page, () => window.__gye.sound.ctx.state === 'running', 5000));
  await page.waitForTimeout(600);
  s = await snd(page);
  check(size, 'el volumen general quedó en 70', Math.abs(s.master - 0.7) < 0.03, `salida ${s.master}`);

  // ---------- recargar: el volumen se conserva ----------
  await start(page, '?hora=12&lluvia=no', phone);
  s = await snd(page);
  check(size, 'tras recargar sigue el volumen elegido', s.vol.general === 70 && s.vol.radio === 40 && s.vol.ambiente === 0 && Math.abs(s.master - 0.7) < 0.03 && Math.abs(s.radio - 0.5) < 0.03 && s.amb === 0, JSON.stringify(s.vol));
  await page.evaluate(() => { const g = window.__gye.sound; for (const k of ['general', 'carro', 'ambiente', 'radio']) g.setVolume(k, 80); });

  // ---------- 4. subir al carro ----------
  check(size, 'sube al carro', await enterCar(page, phone));
  await page.waitForTimeout(2500);
  c = await cnt(page); s = await snd(page);
  check(size, 'al subir suenan la puerta y el arranque', c.door === 1 && c.ignition === 1, JSON.stringify(c));
  check(size, 'dentro del carro la calle se oye apagada', s.cabin < 6000, `filtro ${s.cabin} Hz`);
  const rad = await page.evaluate(() => { const r = window.__gye.radio; return { on: r.on, idx: r.idx, out: r.out ? +r.out.gain.value.toFixed(2) : null }; });
  check(size, 'la radio sigue prendiendo en el carro', rad.on && rad.idx >= 0, JSON.stringify(rad));
  l = await level(page, 6);
  check(size, 'en el carro con la radio: se oye y no se satura', levelOk(l), lv(l));

  // ---------- 5. apagar y encender ----------
  if (phone) await page.tap('#btn-sound'); else await page.keyboard.press('KeyN');
  await waitFor(page, () => window.__gye.sound.muted, 20000);
  await page.waitForTimeout(900);
  s = await snd(page);
  check(size, `${phone ? 'el botón 🔊' : 'N'} apaga todo`, s.muted && s.master < 0.01, `salida ${s.master}`);
  if (phone) await page.tap('#btn-sound'); else await page.keyboard.press('KeyN');
  await waitFor(page, () => !window.__gye.sound.muted, 20000);
  await page.waitForTimeout(900);
  s = await snd(page);
  check(size, 'y lo devuelve al volumen que estaba', !s.muted && Math.abs(s.master - 0.8) < 0.03, `salida ${s.master}`);

  // ---------- 7. cada barrio suena a lo suyo ----------
  const zonas = await page.evaluate(async () => {
    const g = window.__gye, p = g.player, v = p.vehicle, res = {};
    // el barrio se mira cada cuarto de segundo de juego; con WebGL por software eso puede tardar: se espera hasta 60 s
    const go = async (x, z, want) => {
      (v || p).pos.x = x; (v || p).pos.z = z; p.pos.x = x; p.pos.z = z;
      const t0 = performance.now();
      await new Promise((r) => setTimeout(r, 1500));
      while (g.sound.ambiente.perfil !== want && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 500));
      return { perfil: g.sound.ambiente.perfil, sector: g.world.sectors.at(x, z), espera: Math.round((performance.now() - t0) / 1000) };
    };
    const cen = g.landmarks.pos.seminario;
    res.centro = await go(cen[0] + 30, cen[1] + 30, 'centro');
    const q = g.world.sectors.polys.find((o) => /Guasmo|Suburbio|Trinitaria/.test(o.n || ''));
    if (q) { const xs = [], zs = []; for (let i = 0; i < q.p.length; i += 2) { xs.push(q.p[i]); zs.push(q.p[i + 1]); } res.popular = await go(xs.reduce((a, b) => a + b, 0) / xs.length, zs.reduce((a, b) => a + b, 0) / zs.length, 'popular'); res.popular.n = q.n; }
    return res;
  });
  check(size, 'junto al Parque Seminario el ambiente es de centro', zonas.centro.perfil === 'centro', JSON.stringify(zonas.centro));
  if (zonas.popular) check(size, 'en un barrio popular el ambiente es de barrio', zonas.popular.perfil === 'popular', JSON.stringify(zonas.popular));
  else note(size, 'no encontré un sector popular para probar', '');
  s = await snd(page);
  note(size, 'sonidos de ambiente que alcanzaron a sonar', JSON.stringify(s.count));
  check(size, 'los sonidos cortos no se amontonan', s.live < 40, `${s.live} sonando`);

  // ---------- 8. los motores grabados, decodificados por el navegador, y uno puesto en el carro que se maneja ----------
  const mot = await page.evaluate(async () => {
    const s = window.__gye.sound, v = window.__gye.player.vehicle, res = {}, espera = (ms) => new Promise((r) => setTimeout(r, ms));
    const hasta = async (f, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { const x = f(); if (x) return x; await espera(50); } return null; };
    const t0 = v && v.t, mide = async (n) => {
      const an = s.ctx.createAnalyser(), b = new Float32Array((an.fftSize = 2048)); n.connect(an); let q = 0, k = 0;
      for (let i = 0; i < 12; i++) { await espera(40); an.getFloatTimeDomainData(b); for (const x of b) { q += x * x; k++; } }
      n.disconnect(an); return +Math.sqrt(q / k).toFixed(4);
    };
    for (const tipo of ['c4', 'tri', 'c4v', 'c4r', 'box', 'i6', 'v8', 'v8v', 'dl', 'bus', 'v8d', 'psd', 'mono', 'mono150', 'tuk']) {
      // se pide como lo pide el juego y se saca a un lado, para que el juego no lo apague
      const otro = { t: { snd: { motor: tipo } } }, de = s.mm, deQuien = s.mmDe; s.mm = null;
      const mm = await hasta(() => { const x = s.grabado(otro); s.mm = null; return x; }, 15000);
      s.mm = de; s.mmDe = deQuien;
      if (!mm) { res[tipo] = null; continue; }
      mm.pon(0.14, 0, 0, 1); await espera(250); const ral = await mide(mm.sal);
      mm.pon(0.85, 1, 1, 1); await espera(350); const sube = await mide(mm.sal);
      mm.quita(); res[tipo] = { seg: +mm.buf.duration.toFixed(1), ral, sube };
    }
    if (v) {
      v.t = { ...t0, big: false, snd: { p: 1, rough: 0, motor: 'i6' } };
      const mm = await hasta(() => (s.mm && s.mm.tipo === 'i6' ? s.mm : null), 20000);
      await espera(3000);
      res.manejando = mm ? { nivel: await mide(mm.sal), sintetizado: +s.eng.gain.value.toFixed(4) } : null;
      v.t = t0;
    }
    return res;
  });
  for (const k in mot) if (k !== 'manejando') check(size, `motor grabado ${k}`, !!mot[k] && mot[k].ral > 0.003 && mot[k].sube > mot[k].ral * 1.3, JSON.stringify(mot[k]));
  if ('manejando' in mot) check(size, 'manejando suena el motor grabado y no el sintetizado', !!mot.manejando && mot.manejando.nivel > 0.001 && mot.manejando.sintetizado < 0.001, JSON.stringify(mot.manejando));

  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- 6. con lluvia (partida nueva, a pie) ----------
async function rainRun(size, phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  let s, c, l;
  await start(page, '?hora=17&lluvia=si', phone);
  await page.waitForTimeout(3000);
  check(size, 'con lluvia: empieza a pie', await page.evaluate(() => !window.__gye.player.vehicle));
  s = await snd(page);
  const rain = await page.evaluate(() => +window.__gye.lluvia.rain.toFixed(2));
  check(size, 'con aguacero suena la lluvia', rain > 0.5 && s.hiss > 0.08 && s.low > 0.03, `lluvia ${rain} · siseo ${s.hiss} · fondo ${s.low}`);
  check(size, 'a pie no suena el techo del carro', s.roof < 0.01, `techo ${s.roof}`);
  l = await level(page, 5);
  check(size, 'a pie con aguacero: se oye y no se satura', levelOk(l), lv(l));
  check(size, 'sube al carro con lluvia', await enterCar(page, phone));
  await waitFor(page, () => window.__cnt.wiper >= 1, 90000);
  await page.waitForTimeout(1500);
  s = await snd(page); c = await cnt(page);
  check(size, 'en el carro suena la lluvia en el techo y las plumas', s.roof > 0.08 && c.wiper >= 1, `techo ${s.roof} · plumas ${c.wiper}`);
  l = await level(page, 6);
  check(size, 'en el carro con aguacero y radio: no se satura', levelOk(l), lv(l));
  // con la radio en 0 queda solo la lluvia y el carro: no debe sonar más fuerte que una emisora con música
  await page.evaluate(() => window.__gye.sound.setVolume('radio', 0));
  await page.waitForTimeout(600);
  l = await level(page, 5);
  check(size, 'la lluvia dentro del carro no tapa la radio', levelOk(l) && l.rms < 0.09, lv(l));
  await page.evaluate(() => window.__gye.sound.setVolume('radio', 80));
  await shot(page, `${out}/${size}-lluvia-carro.png`);

  check(size, 'con lluvia: sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await run('pc', false);
await rainRun('pc', false);
await run('tel', true);
await rainRun('tel', true);
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
fs.writeFileSync(`${out}/resumen.txt`, results.map((r) => `${r.info ? 'nota ' : r.ok ? 'ok   ' : 'FALLA'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + `\n\n${fails ? fails + ' fallas' : 'todo bien'}\n`);
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
