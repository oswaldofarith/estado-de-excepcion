// Prueba en Chromium sin pantalla del modo de pruebas DEEPAL_SIEMPRE (main.js): cada vez que el personaje
// aparece o se traslada, su Deepal S05 está al lado, sin daño y con la batería al 100%.
// 1) al empezar en Sauces 9; 2) «Ir ahí» con el Deepal golpeado y casi sin batería; 3) «Ir ahí» con el Deepal
// quemado (aparece uno nuevo); 4) Metrovía; 5) Aerovía; 6) arresto; 7) ?en=malecon9deoctubre;
// 8) al retomar la partida guardada con el carro lejos y golpeado.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-deepal.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, arg, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

const state = (page) => page.evaluate(() => {
  const g = window.__gye, p = g.player, c = g.ownCar;
  return {
    p: { x: p.pos.x, z: p.pos.z }, inOwn: !!c && p.vehicle === c,
    car: c && { x: c.pos.x, z: c.pos.z, damage: c.damage || 0, dead: !!c.dead, burnt: !!c.burnt, fire: !!c.fire, fuel: c.fuel, inScene: g.traffic.vehicles.includes(c), blocked: g.world.blocked(c.pos.x, c.pos.z), dents: (c.mesh.userData.body && c.mesh.userData.body.userData.dents || []).length, id: c.__id || (c.__id = Math.random()) },
    owns: g.traffic.vehicles.filter((v) => v.own).length,
    d: c ? Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) : -1,
    toast: (document.querySelector('#toast') || document.body).textContent.slice(0, 200),
  };
});
const fresh = (name, st, maxD = 40) => {
  const c = st.car;
  check(`${name}: Deepal al lado, sin daño y al 100%`, !!c && c.inScene && (st.inOwn || (st.d < maxD && !c.blocked)) && c.damage === 0 && !c.dead && !c.burnt && !c.fire && c.dents === 0 && c.fuel === 1 && st.owns === 1,
    c ? `a ${st.d.toFixed(1)} m, daño ${c.damage}, golpes ${c.dents}, batería ${c.fuel}, propios ${st.owns}` : 'sin carro');
};
// golpea el Deepal y le baja la batería
const wreck = (page) => page.evaluate(() => {
  const g = window.__gye, c = g.ownCar;
  const hit = { x: c.pos.x + Math.cos(c.heading) * 2.2, z: c.pos.z + Math.sin(c.heading) * 2.2, nx: -Math.cos(c.heading), nz: -Math.sin(c.heading) };
  g.damage.dent(c, hit, 0.9, true);
  g.damage.hurt(c, 0.95);
  c.fuel = 0.07;
  return { damage: c.damage, dead: !!c.dead, fuel: c.fuel };
});
async function waitTrip(page, from, ms = 240000) {
  const t0 = Date.now();
  await page.waitForTimeout(300);
  const ok = await waitFor(page, (f) => {
    const p = window.__gye.player;
    return document.getElementById('travel').classList.contains('hidden') && document.getElementById('map').classList.contains('hidden') && Math.hypot(p.pos.x - f.x, p.pos.z - f.z) > 50;
  }, from, ms);
  return { ok, secs: (Date.now() - t0) / 1000 };
}
async function goTo(page, key) {
  await page.keyboard.press('KeyM');
  await waitFor(page, () => !!(window.__gye.cityMap && window.__gye.cityMap.data), null, 90000);
  const from = (await state(page)).p;
  const why = await page.evaluate((k) => {
    const g = window.__gye, r = g.landmarks.pos[k];
    g.cityMap.hud.setDest({ x: r[0], z: r[1], name: k });
    g.cityMap.travel();
    return document.getElementById('map-msg').classList.contains('hidden') ? '' : document.getElementById('map-msg').textContent;
  }, key);
  const t = await waitTrip(page, from);
  await page.waitForTimeout(2500);
  return { ...t, why };
}

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const start = async (url) => {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 300000 });
  await page.click('#play');
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), null, 8000);
  await page.waitForTimeout(2500);
};

// 1) inicio
await start(base + '?hora=10');
let st = await state(page);
fresh('al empezar', st, 12);
await shot(page, `${out}/1-inicio.png`);

// 2) «Ir ahí» con el Deepal golpeado y casi sin batería
let w = await wreck(page);
check('el Deepal quedó golpeado antes del viaje', w.damage > 0.5 && w.fuel < 0.1, JSON.stringify(w));
let t = await goTo(page, 'rotonda');
st = await state(page);
check('viaje a La Rotonda', t.ok, `${t.secs.toFixed(0)} s ${t.why}`);
fresh('Ir ahí (golpeado)', st);
check('el aviso lo dice', /reparado y al 100%/.test(st.toast), st.toast.slice(0, 160));
await shot(page, `${out}/2-ir-ahi.png`);

// 3) «Ir ahí» con el Deepal quemado
const oldId = st.car.id;
await page.evaluate(() => { const g = window.__gye, c = g.ownCar; c.damage = 1; c.dead = true; g.damage.char(c); });
t = await goTo(page, 'seminario');
st = await state(page);
check('viaje al Parque Seminario', t.ok, `${t.secs.toFixed(0)} s ${t.why}`);
fresh('Ir ahí (quemado)', st);
check('es un Deepal nuevo (el quemado ya no es el propio)', st.car && st.car.id !== oldId);
await shot(page, `${out}/3-quemado.png`);

// 4) Metrovía
await wreck(page);
const mFrom = (await state(page)).p;
const mInfo = await page.evaluate((f) => {
  const g = window.__gye, R = g.metroRide;
  let best = -1, bd = 0;
  R.stations.forEach((s, i) => { const d = Math.hypot(s.x - f.x, s.z - f.z); if (d > 1500 && d < 6000 && (best < 0 || d < bd)) { best = i; bd = d; } });
  if (best < 0) return null;
  R.onRide(R.stations[best], { name: 'prueba', min: 10, text: 'Prueba.' });
  return { i: best, d: bd };
}, mFrom);
check('hay una estación de la Metrovía para probar', !!mInfo);
if (mInfo) {
  t = await waitTrip(page, mFrom);
  st = await state(page);
  check('viaje en Metrovía', t.ok, `${t.secs.toFixed(0)} s`);
  fresh('Metrovía', st);
  await shot(page, `${out}/4-metrovia.png`);
}

// 5) Aerovía
await wreck(page);
const aFrom = (await state(page)).p;
const aInfo = await page.evaluate((f) => {
  const g = window.__gye, A = g.aeroRide;
  const s = A.stops.slice().sort((a, b) => Math.hypot(b.foot.x - f.x, b.foot.z - f.z) - Math.hypot(a.foot.x - f.x, a.foot.z - f.z))[0];
  if (!s) return null;
  A.onRide(s, { name: s.stop.name, min: 8, text: 'Prueba.' });
  return { name: s.stop.name };
}, aFrom);
check('hay una estación de la Aerovía para probar', !!aInfo);
if (aInfo) {
  t = await waitTrip(page, aFrom);
  st = await state(page);
  check(`viaje en Aerovía a ${aInfo.name}`, t.ok, `${t.secs.toFixed(0)} s`);
  fresh('Aerovía', st);
  await shot(page, `${out}/5-aerovia.png`);
}

// 6) arresto (a pie, con el carro golpeado)
await wreck(page);
await page.evaluate(() => { const g = window.__gye; g.police.level = 2; g.police.bust(g.player); });
await page.waitForTimeout(1500);
st = await state(page);
fresh('arresto', st);
await shot(page, `${out}/6-arresto.png`);

// 7) recargar con la partida guardada: el carro lejos y golpeado
await page.evaluate(() => {
  const g = window.__gye, c = g.ownCar, p = g.player;
  c.pos.x = p.pos.x + 900; c.pos.z = p.pos.z + 300; c.sync();
});
await wreck(page);
await page.evaluate(() => window.__gye.saveGame.write());
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('estado-de-excepcion.partida') || 'null'));
check('la partida guardó el carro golpeado y lejos', !!(saved && saved.car && saved.car.fuel < 0.1));
await start(base);
st = await state(page);
fresh('al retomar la partida', st);
await shot(page, `${out}/7-continuar.png`);

// 8) ?en= (lugar de prueba)
await start(base + '?en=malecon9deoctubre&hora=10');
st = await state(page);
fresh('?en=malecon9deoctubre', st);
await shot(page, `${out}/8-en.png`);

check('sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
await ctx.close();
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
