// Prueba en Chromium sin pantalla del manejo con peso, el daño visible, la cámara, el conductor que se baja
// y el recolector de basura
// (computadora 1440×900 y teléfono 390×844). Guarda capturas y un resumen en la carpeta dada.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-drive.mjs capturas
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
// con WebGL por software una captura puede tardar mucho mientras el juego corre: se espera más y, si
// aun así no sale, se anota y la prueba sigue
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const waitFor = async (page, fn, ms = 120000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// Aquí el juego se dibuja a 1-3 cuadros por segundo y cada cuadro avanza como mucho 0,05 s: un segundo del juego puede ser
// diez del reloj. Lo que en el juego dura un tiempo (subirse, protestar, que la cámara se aleje) se espera en segundos del juego.
const juego = async (page, seg) => {
  await page.evaluate(() => { if (window.__seg !== undefined) return; window.__seg = 0; let a = performance.now(); const f = (t) => { window.__seg += Math.min(0.05, Math.max(0, (t - a) / 1000)); a = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const t0 = await page.evaluate(() => window.__seg);
  return waitFor(page, (t) => window.__seg >= t, seg * 60000, t0 + seg);
};

// pone al jugador a pie junto a un carro de la IA (no bus) y devuelve si lo encontró
const nextToAiCar = (page) => page.evaluate(() => {
  const g = window.__gye, p = g.player;
  if (p.vehicle) return false;
  let best = null, bd = 1e9;
  for (const v of g.traffic.vehicles) {
    if (v.driver !== 'ai' || v.metro || v.route || Math.abs(v.lift || 0) > 0.5) continue;
    const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z);
    if (d < bd) { bd = d; best = v; }
  }
  if (!best) return false;
  const fx = Math.cos(best.heading), fz = Math.sin(best.heading);
  p.pos.x = best.pos.x - fz * (best.t.W / 2 + 1.2); p.pos.z = best.pos.z + fx * (best.t.W / 2 + 1.2);
  best.ai.speed = 0; best.vel.x = best.vel.z = 0; // que espere al jugador
  window.__testCar = best;
  return true;
});
const snapState = (page) => page.evaluate(() => {
  const g = window.__gye, v = g.player.vehicle;
  return { inCar: !!v, speed: v ? v.absSpeed : 0, fov: g.camera.fov, camY: g.camera.position.y - (v ? v.y : 0), sliding: v ? v.sliding : false,
    damage: v ? v.damage : 0, victims: g.carjack ? g.carjack.list.map((q) => q.st + '/' + q.mood) : [], dented: g.damage.stats().dented };
});

async function play(size, viewport, phone) {
  const ctx = await browser.newContext(phone ? { viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), 8000);
  // la ciudad se llena de carros
  await waitFor(page, () => window.__gye.traffic.vehicles.filter((v) => v.driver === 'ai' && !v.metro).length >= 4, 60000);
  await page.waitForTimeout(2500);

  // ---- el carro propio: Deepal S05 Mercury Silver estacionado al lado del personaje ----
  const own = await page.evaluate(() => {
    const g = window.__gye, c = g.ownCar, p = g.player;
    if (!c) return null;
    return { name: c.t.model.name, paint: c.t.paint, ev: !!c.t.ev, d: Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z), alive: g.traffic.vehicles.includes(c) };
  });
  check(size, 'el Deepal S05 plateado está al lado del personaje', !!own && own.name === 'Deepal S05' && own.ev && own.alive && own.d < 9,
    own ? `${own.paint} · a ${own.d.toFixed(1)} m` : 'no hay carro propio');
  if (own) {
    // sin cambiar el zoom: la prueba de la cámara mide después desde la altura normal
    await shot(page, `${out}/${size}-carro-propio.png`);
  }

  // ---- tomar un carro con conductor ----
  const found = await nextToAiCar(page);
  check(size, 'hay un carro del tráfico cerca para tomar', found);
  if (found) {
    await page.waitForTimeout(600);
    await juego(page, 0.05);
    const seg0 = await page.evaluate(() => window.__seg);
    if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
    const took = await waitFor(page, () => window.__gye.player.vehicle === window.__testCar, 360000);
    const tardo = (await page.evaluate(() => window.__seg)) - seg0; // lo que tardó en el juego, no en el reloj
    const s = await snapState(page);
    check(size, 'al tomar el carro el conductor se baja', took && tardo < 8 && s.victims.length === 1, `${s.victims.join(',')} · ${tardo.toFixed(1)} s del juego`);
    await waitFor(page, () => window.__gye.carjack.list.some((q) => q.st !== 'exit'), 60000);
    await shot(page, `${out}/${size}-conductor.png`);
    const s2 = await snapState(page);
    check(size, 'el conductor protesta, huye o va a la policía', s2.victims.length === 1 && !/exit/.test(s2.victims[0]), s2.victims.join(','));
  }

  // ---- manejo: acelerar (cámara se aleja y abre el ángulo) ----
  // El carro que toca y la calle en que está cambian en cada corrida (a veces de frente a una pared, o con la policía encima):
  // se acelera siempre en la misma avenida recta y después se vuelve a la calle de barrio.
  const aqui = phone ? null : await page.evaluate(() => {
    const g = window.__gye, p = g.player, v = p.vehicle;
    if (!v) return null;
    const a = { x: v.pos.x, z: v.pos.z, h: v.heading };
    window.__lleva = (x, z, h) => { g.police.forgive(); v.vel.x = v.vel.z = 0; v.pos.x = x; v.pos.z = z; v.heading = h; p.pos.x = x; p.pos.z = z; v.sync(); };
    window.__lista = () => { const C = g.world.C, c = g.world.chunks.get(`${Math.floor(v.pos.x / C)}_${Math.floor(v.pos.z / C)}`); return !!(c && c.state === 'built' && c.group); };
    window.__lleva(53, -565, Math.atan2(115, -29));
    return a;
  });
  if (aqui) await waitFor(page, () => window.__lista(), 60000);
  if (!phone) await juego(page, 2.5); // que la cámara termine de subir desde la altura de ir a pie
  const rest = await snapState(page);
  if (!phone) {
    // con más tráfico, se despeja el camino para medir la cámara a buena velocidad
    await page.evaluate(() => {
      const g = window.__gye, tr = g.traffic, p = g.player;
      for (const o of tr.vehicles.slice()) if (o !== p.vehicle && o.driver === 'ai' && !o.metro && !o.route && !o.police && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 150) tr.removeVehicle(o);
    });
    await page.keyboard.down('KeyW');
    const fast = await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.absSpeed > 16, 180000);
    await juego(page, 1.5);
    const run = await snapState(page);
    await shot(page, `${out}/${size}-rapido.png`);
    check(size, 'la cámara se aleja y abre el ángulo con la velocidad', fast && run.fov > rest.fov + 1.5 && run.camY > rest.camY + 5,
      `fov ${rest.fov.toFixed(1)}→${run.fov.toFixed(1)} · altura ${rest.camY.toFixed(0)}→${run.camY.toFixed(0)} · ${run.speed.toFixed(1)} m/s`);
    // curva con freno de mano: derrapa
    await page.evaluate(() => { window.__slid = false; const f = () => { const v = window.__gye.player.vehicle; if (v && v.sliding) window.__slid = true; if (!window.__slidStop) requestAnimationFrame(f); }; f(); });
    await page.keyboard.down('KeyD'); await page.keyboard.down('Space');
    const slid = await waitFor(page, () => window.__slid, 120000);
    await shot(page, `${out}/${size}-derrape.png`);
    await page.keyboard.up('Space'); await page.keyboard.up('KeyD'); await page.keyboard.up('KeyW');
    await page.evaluate(() => { window.__slidStop = true; });
    check(size, 'freno de mano en curva hace derrapar', slid);
    if (aqui) { await page.evaluate((a) => window.__lleva(a.x, a.z, a.h), aqui); await waitFor(page, () => window.__lista(), 60000); await juego(page, 1.5); }
  }

  // ---- daño: tres golpes fuertes en la trompa ----
  const hasCar = await page.evaluate(() => !!window.__gye.player.vehicle);
  if (hasCar) {
    // cada golpe espera a que el anterior se cuente (con WebGL por software los cuadros son lentos)
    for (const [imp, side] of [[22, 0.6], [23, -0.6], [22, 0], [23, 0.3], [22, -0.3], [22, 0]]) {
      await page.evaluate(([imp, side]) => {
        const v = window.__gye.player.vehicle, fx = Math.cos(v.heading), fz = Math.sin(v.heading);
        v.vel.x = v.vel.z = 0; // andando, hasta el cuadro siguiente avanza casi un metro y el golpe ya no caía en la trompa
        v.bump(imp, v.pos.x + fx * v.t.L / 2 - fz * side, v.pos.z + fz * v.t.L / 2 + fx * side, -fx, -fz);
      }, [imp, side]);
      await waitFor(page, () => !window.__gye.player.vehicle || !window.__gye.player.vehicle.hit, 120000);
    }
    const dmg = await waitFor(page, () => window.__gye.player.vehicle && window.__gye.player.vehicle.damage > 0.6, 120000);
    await page.waitForTimeout(2500);
    // acercar la cámara para que se vean las abolladuras y el humo
    if (!phone) { await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC'); await page.waitForTimeout(2500); }
    const s = await snapState(page);
    await shot(page, `${out}/${size}-danio.png`);
    const smoke = await page.evaluate(() => window.__gye.damage.smoke.life.some((l) => l > 0));
    const lights = await page.evaluate(() => { const b = window.__gye.player.vehicle.mesh.userData.body.userData.broken; return b ? b.f.filter(Boolean).length : 0; });
    check(size, 'los choques abollan, rompen faros y sacan humo', dmg && s.dented >= 1 && smoke && lights >= 1, `daño ${s.damage.toFixed(2)} · faros rotos ${lights} · humo ${smoke}`);
    if (!phone) { await page.keyboard.press('KeyC'); }
  }
  // ---- el recolector de basura: recorre la calle de barrio, para a recoger con la baliza y sigue ----
  // si todos los carros que hay van por avenidas, se piden más hasta que uno salga en una calle de barrio
  await page.evaluate(() => {
    const g = window.__gye, tr = g.traffic, p = g.player;
    const sirve = (v) => v.driver === 'ai' && v.ai && !v.metro && !v.route && !v.t.big && !v.t.trailer && !v.ai.edge.major && Math.abs(v.lift || 0) <= 0.5;
    for (let i = 0; i < 400 && !tr.vehicles.some(sirve); i++) {
      const n = tr.vehicles.length; tr.spawnCar(p.pos.x, p.pos.z);
      for (const v of tr.vehicles.slice(n)) if (!sirve(v)) tr.removeVehicle(v);
    }
  });
  const truck = await page.evaluate(() => {
    const g = window.__gye, tr = g.traffic, p = g.player;
    let c = null, bd = 1e9;
    for (const v of tr.vehicles) {
      if (v.driver !== 'ai' || !v.ai || v.metro || v.route || v.t.big || v.t.trailer || v.ai.edge.major || Math.abs(v.lift || 0) > 0.5) continue;
      const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z);
      if (d < bd) { bd = d; c = v; }
    }
    if (!c) return null;
    const T = new g.ownCar.constructor(g.world, 'basura', c.pos.x, c.pos.z, c.heading);
    T.driver = 'ai';
    T.ai = { from: c.ai.from, to: c.ai.to, edge: c.ai.edge, lane: c.ai.lane, speed: 4, stuck: 0, gNext: 4 };
    tr.pickNext(T);
    // con más tráfico, se despeja la cuadra para que nadie empuje al camión durante la parada
    for (const o of tr.vehicles.slice()) if (o !== c && o.driver === 'ai' && !o.metro && !o.route && !o.police && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 40) tr.removeVehicle(o);
    tr.removeVehicle(c);
    tr.addVehicle(T);
    window.__truck = T;
    window.__truck0 = { x: T.pos.x, z: T.pos.z };
    // el jugador, unos metros detrás, mirando hacia el camión
    const fx = Math.cos(T.heading), fz = Math.sin(T.heading), v = p.vehicle;
    if (v) {
      v.pos.x = T.pos.x - fx * 15; v.pos.z = T.pos.z - fz * 15; v.heading = T.heading; v.vel.x = v.vel.z = 0; v.sync();
    } else { p.pos.x = T.pos.x - fx * 12 - fz * 3; p.pos.z = T.pos.z - fz * 12 + fx * 3; }
    return { label: T.t.model.name + ' · ' + T.t.tag };
  });
  check(size, 'hay un recolector de basura en la calle', !!truck, truck ? truck.label : 'no se pudo poner');
  if (truck) {
    // con WebGL por software el juego corre más lento que el reloj: se vigila cada cuadro y se espera más
    await page.evaluate(() => {
      const w = window; w.__tk = { picked: false, lit: 0, at: null, after: 0 };
      const f = () => {
        const T = w.__truck, k = w.__tk;
        if (T.ai && T.ai.pick > 0) { if (!k.picked) k.at = { x: T.pos.x, z: T.pos.z }; k.picked = true; if (T.mesh.userData.beacon.visible) k.lit++; }
        else if (k.at) k.after = Math.max(k.after, Math.hypot(T.pos.x - k.at.x, T.pos.z - k.at.z));
        if (!w.__tkStop) requestAnimationFrame(f);
      };
      f();
    });
    // si la cuadra que le tocó es corta o de avenida y todavía no paró, se le pide la parada (la frecuencia
    // de las paradas solas ya la mide smoke-cars)
    let picking = await waitFor(page, () => window.__tk.picked && window.__truck.absSpeed < 0.6, 25000);
    if (!picking) {
      await page.evaluate(() => { const T = window.__truck; if (T.ai) { T.ai.pick = 5; T.ai.gNext = 99; } });
      picking = await waitFor(page, () => window.__tk.picked && window.__truck.absSpeed < 0.6, 120000);
    }
    if (picking) await page.waitForTimeout(1500);
    await shot(page, `${out}/${size}-recolector.png`);
    const lit = await page.evaluate(() => window.__tk.lit);
    check(size, 'el recolector se para a recoger con la baliza encendida', picking && lit > 0, `baliza encendida en ${lit} cuadros`);
    // la parada dura de 5 a 9 s del juego, que aquí corre más lento que el reloj: se acorta para la prueba
    await page.evaluate(() => { const T = window.__truck; if (T.ai && T.ai.pick > 0.4) T.ai.pick = 0.4; });
    const goes = await waitFor(page, () => window.__gye.traffic.vehicles.includes(window.__truck) && window.__tk.after > 6, 240000); // 50 s del reloj eran a veces solo 4 o 5 del juego: un semáforo ya no alcanzaba
    const st = await page.evaluate(() => { window.__tkStop = true; const T = window.__truck; return { d: Math.hypot(T.pos.x - window.__truck0.x, T.pos.z - window.__truck0.z), after: window.__tk.after, alive: window.__gye.traffic.vehicles.includes(T) }; });
    check(size, 'el recolector sigue su recorrido después de recoger', goes, `recorrió ${st.d.toFixed(0)} m, ${st.after.toFixed(0)} m después de la parada${st.alive ? '' : ' (ya no está)'}`);
  }
  // ---- un carro hecho pedazos arde cada vez más y explota ----
  const burnOk = await page.evaluate(() => {
    const g = window.__gye, p = g.player, ref = p.vehicle || p;
    const h = p.vehicle ? p.vehicle.heading : p.heading, fx = Math.cos(h), fz = Math.sin(h);
    // a un costado, en un sitio libre de otros carros
    let bx = ref.pos.x + fx * 16, bz = ref.pos.z + fz * 16;
    for (const [a, b] of [[6, 9], [6, -9], [14, 0], [-10, 8], [-10, -8], [20, 6]]) {
      const x = ref.pos.x + fx * a - fz * b, z = ref.pos.z + fz * a + fx * b;
      if (!g.traffic.vehicles.some((o) => Math.hypot(o.pos.x - x, o.pos.z - z) < 8)) { bx = x; bz = z; break; }
    }
    const B = new g.ownCar.constructor(g.world, 'm_kia_rio', bx, bz, h + 0.6);
    B.driver = null;
    g.traffic.addVehicle(B);
    B.willBurn = true; // este es de los que se incendian
    g.damage.hurt(B, 1);
    if (!B.fire) return null;
    B.fire.t = 14; B.fire.boomAt = 60; // ya ardiendo fuerte, para no esperar medio minuto
    window.__burn = B;
    window.__booms = 0;
    const prev = g.damage.onEvent;
    g.damage.onEvent = (t, v, d) => { if (t === 'boom') window.__booms++; prev && prev(t, v, d); };
    return { dead: B.dead };
  });
  check(size, 'un carro hecho pedazos queda sin motor y se incendia', !!burnOk && burnOk.dead);
  if (burnOk) {
    await waitFor(page, () => window.__burn.fire.t > 15.5, 120000);
    await shot(page, `${out}/${size}-incendio.png`);
    await page.evaluate(() => { const f = window.__burn.fire; f.boomAt = Math.min(f.boomAt, f.t + 1.5); });
    const boomed = await waitFor(page, () => window.__burn.fire.boomed, 120000);
    await page.waitForTimeout(700);
    await shot(page, `${out}/${size}-explosion.png`);
    const st = await page.evaluate(() => ({ booms: window.__booms, burnt: !!window.__burn.burnt }));
    check(size, 'el fuego termina en explosión y queda la carcasa quemada', boomed && st.booms >= 1 && st.burnt, `explosiones ${st.booms}`);
  }
  // ---- de noche: luces rotas ----
  if (!phone && hasCar) {
    await page.evaluate(() => { const d = window.__gye.daynight; for (let i = 0; i < 9; i++) d.skip(1); });
    await page.waitForTimeout(3000);
    await shot(page, `${out}/${size}-noche-danio.png`);
    // de noche, un choque que rompe un solo faro: la luz sigue saliendo del frente del carro
    await page.evaluate(() => {
      const g = window.__gye, v = g.player.vehicle;
      g.damage.repair(v);
      v.vel.x = v.vel.z = 0;
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading), side = v.t.W * 0.38;
      v.bump(12, v.pos.x + fx * v.t.L / 2 - fz * side, v.pos.z + fz * v.t.L / 2 + fx * side, -fx, -fz);
    });
    const one = await waitFor(page, () => { const b = window.__gye.player.vehicle.mesh.userData.body.userData.broken; return b && (b.f[0] !== b.f[1]); }, 120000);
    await page.waitForTimeout(1500);
    const lb = await page.evaluate(() => {
      const v = window.__gye.player.vehicle, bm = v.mesh.userData.beam, body = v.mesh.userData.body;
      // cuánto sale el faro de la punta de la carrocería abollada (a la altura y al costado del faro)
      const lamp = body.children.find((c) => c.isMesh && c.userData.shared);
      let stick = 0;
      if (lamp) {
        lamp.geometry.computeBoundingBox();
        const b = lamp.geometry.boundingBox, P = body.geometry.attributes.position.array;
        let front = -1e9, back = 1e9;
        for (let i = 0; i < P.length; i += 3) if (P[i + 2] > b.min.z - 0.1 && P[i + 2] < b.max.z + 0.1 && P[i + 1] > b.min.y - 0.4 && P[i + 1] < b.max.y + 0.4) { front = Math.max(front, P[i]); back = Math.min(back, P[i]); }
        stick = b.max.x > 0 ? b.max.x - front : back - b.min.x;
      }
      return { vis: bm.visible, z: bm.position.z, x: bm.position.x, W: v.t.W, out: v.lightsOut, stick };
    });
    await shot(page, `${out}/${size}-noche-un-faro.png`);
    check(size, 'de noche, con un faro roto la luz sigue pegada al frente del carro', one && lb.vis && !lb.out && Math.abs(lb.z) <= lb.W / 2 && lb.x <= 0 && lb.x > -0.7 && lb.stick < 0.12,
      `luz ${lb.vis ? 'prendida' : 'apagada'} · corrida ${lb.z.toFixed(2)} m · atrás ${(-lb.x).toFixed(2)} m · un solo faro roto: ${one} · ancho ${lb.W.toFixed(2)} m · faro sale ${lb.stick.toFixed(2)} m de la carrocería`);
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await play('pc', { width: 1440, height: 900 }, false);
await play('tel', { width: 390, height: 844 }, true);
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
