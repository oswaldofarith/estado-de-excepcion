// Capturas y prueba de los carros parqueados de verdad (src/parked.js) en un Chromium sin pantalla, en computadora y
// teléfono: en el parqueadero de Sauces 9, Riocentro Entre Ríos, City Mall y La Rotonda revisa que haya puestos y carros
// de verdad, se sube a uno de los parqueados, lo maneja unos metros y revisa que su puesto quede vacío; toma vistas de
// cerca y desde arriba (de día y de noche) y mide los cuadros por segundo.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-parked.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const note = (size, name, extra) => { results.push({ size, name, ok: true, extra }); console.log(`     [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function goTo(page, x, z) {
  await closeTalk(page);
  await page.evaluate(([x, z]) => {
    const g = window.__gye, v = g.player.vehicle;
    if (v && v.pos) { v.pos.x = x; v.pos.z = z; if (v.vel) { v.vel.x = 0; v.vel.z = 0; } }
    g.player.pos.x = x; g.player.pos.z = z; g.world.update(x, z);
  }, [x, z]);
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
}
// carros de verdad de los parqueos cerca del jugador
const realNear = (page, r = 80) => page.evaluate((r) => {
  const g = window.__gye, p = g.player.pos;
  return g.traffic.vehicles.filter((v) => v.parkSlot && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < r)
    .map((v) => ({ x: v.pos.x, z: v.pos.z, h: v.heading, d: Math.hypot(v.pos.x - p.x, v.pos.z - p.z), type: v.type }))
    .sort((a, b) => a.d - b.d);
}, r);
async function shot(page, at, h, d, y = 0) {
  const data = await page.evaluate(([at, h, d, y]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const [x, z] = at, y0 = g.player.pos.y || 0;
    cam.position.set(x - d * 0.6, y0 + h, z + d * 0.8);
    cam.lookAt(x, y0 + y, z);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [at, h, d, y]);
  return Buffer.from(data.split(',')[1], 'base64');
}
const fpsOf = (page) => page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=parquesauces9&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  await closeTalk(page);
  const st0 = await page.evaluate(() => { const g = window.__gye; return { has: !!g.parked, slots: g.parked ? g.parked.slotCount : 0, R: g.parked && g.parked.R }; });
  check(size, 'el juego tiene carros parqueados', st0.has && st0.slots > 0, `${st0.slots} puestos anotados · ${JSON.stringify(st0.R)}`);
  const places = await page.evaluate(() => {
    const P = window.__gye.landmarks.pos;
    return [['sauces9', [-1197, -6566]], ['riocentro', P.riocentro], ['citymall', P.citymall], ['rotonda', P.larotonda]].filter((e) => e[1]);
  });
  let first = true;
  for (const [name, at] of places) {
    await goTo(page, at[0], at[1]);
    await waitFor(page, () => window.__gye.parked.stats.real > 0, 30000);
    await page.waitForTimeout(1000);
    const stats = await page.evaluate(() => ({ ...window.__gye.parked.stats }));
    const cars = await realNear(page);
    check(size, `${name}: hay carros de verdad en el parqueo`, cars.length > 0, `${JSON.stringify(stats)} · el más cercano a ${cars[0] ? cars[0].d.toFixed(1) : '?'} m`);
    check(size, `${name}: no pasan del tope`, stats.real <= st0.R.cap + 30, `${stats.real} de verdad`);
    const c = cars[0] || { x: at[0], z: at[1] };
    if (!tel || name === 'sauces9') {
      fs.writeFileSync(`${out}/${size}-${name}-arriba.png`, await shot(page, [c.x, c.z], 70, 60));
      fs.writeFileSync(`${out}/${size}-${name}-cerca.png`, await shot(page, [c.x, c.z], 6, 12, 0.8));
    }
    if (!cars.length || !first) continue;
    first = false;
    // subirse al parqueado más cercano y manejarlo
    const r = await page.evaluate((c) => {
      const g = window.__gye, P = g.player;
      const v = g.traffic.vehicles.find((w) => w.parkSlot && Math.abs(w.pos.x - c.x) < 0.01 && Math.abs(w.pos.z - c.z) < 0.01);
      if (!v) return { err: 'no está' };
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      P.pos.x = v.pos.x + fz * (v.t.W / 2 + 1); P.pos.z = v.pos.z - fx * (v.t.W / 2 + 1);
      const res = P.toggleCar();
      const w = P.vehicle, slot = w && w.parkSlot;
      window.__slot = slot;
      return { res, inCar: !!slot, type: w && w.type, slot: slot ? [slot.x, slot.z] : null };
    }, c);
    check(size, `${name}: se sube a un carro parqueado`, r.inCar, JSON.stringify(r));
    if (!r.inCar) { await page.evaluate(() => { const g = window.__gye; if (g.player.vehicle) g.player.toggleCar(); }); continue; }
    await page.waitForTimeout(600);
    // en swiftshader el juego va a pocos cuadros por segundo: se acelera hasta que avance unos metros (o 40 s)
    await page.keyboard.down('KeyW');
    for (let t = 0; t < 40; t++) {
      await page.waitForTimeout(1000);
      if (await page.evaluate(() => { const v = window.__gye.player.vehicle, s = window.__slot; return v && Math.hypot(v.pos.x - s.x, v.pos.z - s.z) > 4; })) break;
    }
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => {
      const g = window.__gye, v = g.player.vehicle, s = window.__slot;
      return { moved: v ? Math.hypot(v.pos.x - s.x, v.pos.z - s.z) : 0, slotSt: s.st, slotV: !!s.v, stillParked: !!(v && v.parkSlot) };
    });
    check(size, `${name}: el carro parqueado se maneja`, m.moved > 3, `se movió ${m.moved.toFixed(1)} m`);
    check(size, `${name}: su puesto queda vacío`, m.slotSt === 2 && !m.slotV && !m.stillParked, JSON.stringify(m));
    fs.writeFileSync(`${out}/${size}-${name}-manejando.png`, await page.screenshot());
    await page.evaluate(() => { const g = window.__gye, v = g.player.vehicle; if (v) { v.vel.x = v.vel.z = 0; g.player.toggleCar(); } });
  }
  // los que no son carros de la calle: patrulleros del cuartel, camionetas militares de las cárceles, camiones de los mercados
  const typed = await page.evaluate(() => {
    const P = window.__gye.landmarks.pos;
    return [['cuartel', 'pol', P.cuartel], ['penitenciaria', 'mil', P.penitenciaria], ['regional', 'mil', P.regional], ['caraguay', 'camion', P.caraguay], ['cartonera', 'camion', P.cartonera], ['terminal', 'bus', P.terminal], ['terminalcosta', 'bus', P.terminalcosta]].filter((e) => e[2]);
  });
  note(size, 'lugares con patrulleros, camionetas militares y camiones', typed.map((e) => e[0]).join(', '));
  for (const [name, pre, at] of typed) {
    await goTo(page, at[0], at[1]);
    // el lugar se arma unos cuadros después de llegar (en swiftshader, varios segundos)
    await waitFor(page, ([pre, x, z]) => !!window.__gye.parked.findType(pre, x, z, 700), 45000, [pre, at[0], at[1]]);
    const s = await page.evaluate(([pre, x, z]) => window.__gye.parked.findType(pre, x, z, 700), [pre, at[0], at[1]]);
    if (!s) { check(size, `${name}: tiene puestos de ${pre}`, false, 'no se encontró ninguno a 700 m'); continue; }
    const ox = -Math.sin(s.a) * 4.5, oz = Math.cos(s.a) * 4.5;
    await goTo(page, s.x + ox, s.z + oz);
    await waitFor(page, ([x, z]) => window.__gye.traffic.vehicles.some((v) => v.parkSlot && Math.hypot(v.pos.x - x, v.pos.z - z) < 0.5), 20000, [s.x, s.z]).catch(() => {});
    const r = await page.evaluate(([x, z, pre]) => {
      const g = window.__gye, v = g.traffic.vehicles.find((w) => w.parkSlot && Math.hypot(w.pos.x - x, w.pos.z - z) < 0.5);
      return { real: !!v, type: v && v.type, slot: g.parked.findType(pre, x, z, 3) };
    }, [s.x, s.z, pre]);
    check(size, `${name}: el ${pre} parqueado es de verdad`, r.real && r.type && (pre === 'mil' ? r.type === 'mil_poer' : r.type.startsWith(pre)), JSON.stringify(r));
    if (!tel || name === 'cuartel') {
      fs.writeFileSync(`${out}/${size}-${name}-cerca.png`, await shot(page, [s.x, s.z], 7, 16, 1));
      fs.writeFileSync(`${out}/${size}-${name}-arriba.png`, await shot(page, [s.x, s.z], 45, 40));
    }
    if (!r.real) continue;
    // subirse y bajarse
    const e = await page.evaluate(([x, z]) => {
      const g = window.__gye, P = g.player, v = g.traffic.vehicles.find((w) => w.parkSlot && Math.hypot(w.pos.x - x, w.pos.z - z) < 0.5);
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      P.pos.x = v.pos.x + fz * (v.t.W / 2 + 1); P.pos.z = v.pos.z - fx * (v.t.W / 2 + 1);
      P.toggleCar();
      const inside = P.vehicle === v;
      if (P.vehicle) P.toggleCar();
      return { inside };
    }, [s.x, s.z]);
    check(size, `${name}: se sube al ${pre}`, e.inside, JSON.stringify(e));
  }
  // los que eran adorno: tráileres del puerto, articulados del 25 de Julio, circo, chocones, motos, mixers y volquetas.
  // En cada uno: se busca el puesto, se sube, lo maneja unos metros (adelante o en reversa), revisa el puesto vacío y se baja.
  const props = await page.evaluate((tel) => {
    const P = window.__gye.landmarks.pos, pick = (...k) => { for (const x of k) if (P[x]) return P[x]; return null; };
    const L = window.__gye.landmarks, cg = (L.info || []).filter((e) => e.key && e.key.startsWith('cg-')).map((e) => [e.x, e.z]);
    const all = [['puerto', 'rig_', cg[0] || pick('contecon', 'fertisa')], ['puerto2', 'rig_', cg[cg.length - 1] || null], ['terminal25', 'metro_p', pick('terminal25')],
      ['circo', 'circo_', pick('circo')], ['chocones', 'chocon', pick('circo')], ['cangrejales', 'moto', pick('cangrejales')],
      ['holcim', 'mixer', pick('holcim')], ['cantera', 'volqueta', pick('huayco', 'sanantonio', 'canteraholcim')]];
    return all.filter((e) => e[2] && (!tel || ['puerto', 'terminal25', 'cangrejales'].includes(e[0])));
  }, tel);
  note(size, 'lugares con vehículos que eran adorno', props.map((e) => e[0]).join(', '));
  for (const [name, pre, at] of props) {
    await goTo(page, at[0], at[1]);
    await waitFor(page, ([pre, x, z]) => !!window.__gye.parked.findType(pre, x, z, 900), 45000, [pre, at[0], at[1]]);
    const s = await page.evaluate(([pre, x, z]) => window.__gye.parked.findType(pre, x, z, 900), [pre, at[0], at[1]]);
    if (!s) { check(size, `${name}: tiene puestos de ${pre}`, false, 'no se encontró ninguno a 900 m'); continue; }
    await goTo(page, s.x - Math.sin(s.a) * 6, s.z + Math.cos(s.a) * 6);
    await waitFor(page, ([x, z]) => window.__gye.traffic.vehicles.some((v) => v.parkSlot && Math.hypot(v.pos.x - x, v.pos.z - z) < 0.5), 20000, [s.x, s.z]);
    const r = await page.evaluate(([x, z]) => {
      const g = window.__gye, P = g.player, v = g.traffic.vehicles.find((w) => w.parkSlot && Math.hypot(w.pos.x - x, w.pos.z - z) < 0.5);
      if (!v) return { real: false, slot: g.parked.findType('', x, z, 3) };
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      P.pos.x = v.pos.x + fz * (v.t.W / 2 + 1); P.pos.z = v.pos.z - fx * (v.t.W / 2 + 1);
      P.toggleCar();
      window.__slot = v.parkSlot || P.vehicle && P.vehicle.parkSlot;
      window.__start = [v.pos.x, v.pos.z];
      return { real: true, type: v.type, inside: P.vehicle === v, L: v.t.L, rear: !!v.mesh.userData.rear };
    }, [s.x, s.z]);
    check(size, `${name}: el ${pre} es de verdad y se sube`, r.real && r.inside && r.type.startsWith(pre === 'rig_' ? 'rig_p' : pre), JSON.stringify(r));
    if (!tel || name === 'puerto') fs.writeFileSync(`${out}/${size}-${name}-cerca.png`, await shot(page, [s.x, s.z], 16, (r.L || 5) + 14, 1));
    if (!r.inside) { await page.evaluate(() => { const g = window.__gye; if (g.player.vehicle) g.player.toggleCar(); }); continue; }
    const moved = () => page.evaluate(() => { const v = window.__gye.player.vehicle, s = window.__start; return v ? Math.hypot(v.pos.x - s[0], v.pos.z - s[1]) : 0; });
    for (const key of ['KeyW', 'KeyS']) {
      await page.keyboard.down(key);
      for (let t = 0; t < 25 && (await moved()) < 4; t++) await page.waitForTimeout(1000);
      await page.keyboard.up(key);
      if ((await moved()) >= 4) break;
    }
    await page.waitForTimeout(1200);
    const m = await page.evaluate(() => {
      const g = window.__gye, v = g.player.vehicle, s = window.__slot, a = window.__start;
      return { moved: v ? Math.hypot(v.pos.x - a[0], v.pos.z - a[1]) : 0, slotSt: s && s.st, stillParked: !!(v && v.parkSlot), nan: v ? !Number.isFinite(v.pos.x + v.pos.z + v.y) : false };
    });
    check(size, `${name}: el ${pre} se maneja`, m.moved > 3 && !m.nan, `se movió ${m.moved.toFixed(1)} m`);
    check(size, `${name}: su puesto queda vacío`, m.slotSt === 2 && !m.stillParked, JSON.stringify(m));
    fs.writeFileSync(`${out}/${size}-${name}-manejando.png`, await page.screenshot());
    await page.evaluate(() => { const g = window.__gye, v = g.player.vehicle; if (v) { v.vel.x = v.vel.z = 0; g.player.toggleCar(); } });
  }
  // de vuelta en el parqueo de Sauces 9: los puestos vuelven a llenarse
  await goTo(page, -1197, -6566);
  await page.waitForTimeout(1500);
  const back = await page.evaluate(() => ({ stats: { ...window.__gye.parked.stats }, dbg: window.__gye.parked.debug(40) }));
  check(size, 'al volver a Sauces 9 el parqueo vuelve a tener carros', back.stats.real > 0, JSON.stringify(back.stats) + ' · ' + JSON.stringify(back.dbg).slice(0, 900));
  await page.screenshot({ path: `${out}/${size}-juego-sauces9.png` });
  note(size, 'cuadros por segundo en el parqueo de Sauces 9 (swiftshader)', (await fpsOf(page)).toFixed(1));
  if (!tel) {
    await page.evaluate(() => window.__gye.daynight.skip(10));
    await page.waitForTimeout(2000);
    const cars = await realNear(page);
    const c = cars[0] || { x: -1197, z: -6566 };
    fs.writeFileSync(`${out}/${size}-noche-sauces9.png`, await shot(page, [c.x, c.z], 30, 30));
    await page.evaluate(() => window.__gye.daynight.skip(-10));
  }
  // en el teléfono: cuántos de verdad, cuántas carrocerías y cajas, y triángulos dibujados
  const ri = await page.evaluate(() => { const g = window.__gye; return { tri: g.renderer.info.render.triangles, calls: g.renderer.info.render.calls, stats: { ...g.parked.stats } }; });
  note(size, 'dibujo en el parqueo de Sauces 9', JSON.stringify(ri));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
