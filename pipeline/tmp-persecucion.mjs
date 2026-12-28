// Prueba de la misión «Las Cafivas» completa en un Chromium sin pantalla (computadora y teléfono): el mensaje, la salida
// junto a Village Plaza a la 01:30, la gente afuera de SA, las 10 imágenes, las dos peleas (perdiendo una vez), la
// persecución (te alcanzan una vez, y el carro queda destrozado una vez), la entrega y el mensaje final.
// Para que corra a velocidad normal, mientras se juega no se dibuja (rapido) y las capturas se sacan aparte.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-cafivas.mjs capturas [pc|tel]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', solo = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = async (page, name) => { try { await page.screenshot({ path: `${out}/${name}.png`, timeout: 90000 }); } catch (e) { console.log('sin captura', name, String(e).split('\n')[0]); } };

// dentro de la página: sin dibujar, y un piloto que aprieta las teclas de verdad
const inPage = () => {
  const g = window.__gye, look = g.look, real = look.render.bind(look);
  window.__rapido = (on) => { look.render = on ? () => {} : real; };
  const held = new Set();
  const key = (code, on) => { if (on === held.has(code)) return; if (on) held.add(code); else held.delete(code); dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true })); };
  window.__suelta = () => { for (const c of [...held]) key(c, false); };
  const tap = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
  const ang = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  window.__st = () => { const M = g.missions, a = M.active, st = a && a.m.steps[a.i]; return { mis: a ? a.m.id : null, i: a ? a.i : -1, step: st ? st.type : null, vin: M.vin.isOpen ? M.vin.actual : 0, done: [...M.done], money: g.wallet.money, hour: +g.daynight.hour.toFixed(2), hp: g.fight.pl.hp, rival: g.fight.duel ? g.fight.duel.hp : null, veh: !!g.player.vehicle }; };
  // pelea sola, como alguien que juega normal: se cubre un momento después de ver venir el golpe (a veces no lo ve) y
  // pega cuando el rival baja los puños. En celular usa los botones de la pantalla. Termina cuando cambia el paso
  const boton = (id, tipo) => { const b = document.getElementById(id); b.setPointerCapture = () => {}; /* (un dedo de mentira no se puede capturar) */ const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); };
  let cub = false;
  const cubre = (on) => { if (on === cub) return; cub = on; if (g.missions.touch()) boton('btn-guard', on ? 'pointerdown' : 'pointerup'); else key('KeyY', on); };
  const golpea = (pat) => { if (g.missions.touch()) { const id = pat ? 'btn-kick' : 'btn-punch'; boton(id, 'pointerdown'); boton(id, 'pointerup'); } else tap(pat ? 'KeyI' : 'KeyU'); };
  window.__pelea = (ms) => new Promise((res) => {
    const i0 = g.missions.active.i, t0 = performance.now(), hp0 = g.fight.duel && g.fight.duel.max; let n = 0, antes = null, ver = -1, guarda = 0, last = t0, perdidas = 0, abajo = false, espera = 0; const lanza0 = g.fight.stats.rival, par0 = g.fight.stats.blocked, vistos = new Set();
    const f = (now) => {
      const M = g.missions, D = g.fight.duel, a = M.active, dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      if (!a || a.i !== i0 || performance.now() - t0 > ms) { window.__suelta(); cubre(false); res({ ok: !!a && a.i > i0, desde0: !!a && a.i < i0, seg: +((performance.now() - t0) / 1000).toFixed(1), golpes: [...vistos].join(), hp0, hp: g.fight.pl.hp, perdidas, lanza: g.fight.stats.rival - lanza0, parados: g.fight.stats.blocked - par0 }); return; }
      if (D) {
        vistos.add(D.hp);
        const dx = D.p.pos.x - g.player.pos.x, dz = D.p.pos.z - g.player.pos.z, d = Math.hypot(dx, dz);
        const fi = D.p.fi || {};
        if (D.over && g.fight.pl.hp <= 0) { if (!abajo) perdidas++; abajo = true; } else abajo = false;
        if (fi.move && !antes && Math.random() < 0.85) ver = 0.18 + Math.random() * 0.2;
        antes = fi.move;
        if (ver >= 0 && (ver -= dt) < 0) guarda = 0.3;
        if (guarda > 0) guarda = fi.move ? 0.3 : guarda - dt;
        cubre(!D.over && guarda > 0);
        const ir = !D.over && d > 2.1 && !cub;
        key('KeyD', ir && dx > 0.5); key('KeyA', ir && dx < -0.5); key('KeyS', ir && dz > 0.5); key('KeyW', ir && dz < -0.5);
        if ((espera -= dt) <= 0 && !cub && !D.over && d < 2.6 && !(fi.cubre > 0 && Math.random() < 0.6)) { espera = 0.32; golpea(n++ % 3 === 2); }
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  // maneja por la ruta hasta que se cumpla «hasta»
  window.__maneja = (hasta, ms, tope = 17) => new Promise((res) => {
    const cond = new Function('g', 'M', `return (${hasta});`), t0 = performance.now(), log = []; let quieto = 0, saltos = 0, last = t0, lt = 0, vmax = 0, metros = 0, px = null, pz = null;
    const f = (now) => {
      const M = g.missions, v = g.player.vehicle, R = g.hud.ruta && g.hud.ruta.r, dt = (now - last) / 1000; last = now;
      const fin = cond(g, M);
      if (fin || now - t0 > ms) { window.__suelta(); res({ ok: !!fin, seg: +((now - t0) / 1000).toFixed(1), saltos, vmax: +vmax.toFixed(1), metros: Math.round(metros), log }); return; }
      if (v && px !== null) { const d = Math.hypot(v.pos.x - px, v.pos.z - pz); if (d < 8) metros += d; }
      if (v) { px = v.pos.x; pz = v.pos.z; }
      if (v && R && !M.talk.isOpen) {
        const at = (s) => { const c = R.cum, p = R.pts; let i = 0; while (i < c.length - 2 && c[i + 1] < s) i++; const l = c[i + 1] - c[i] || 1, k = Math.min(1, Math.max(0, (s - c[i]) / l)); return [p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * k, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * k]; };
        const s = g.hud.ruta.s, sp = v.absSpeed, [x, z] = at(s + 9 + sp * 0.55), [x2, z2] = at(s + 20 + sp * 1.6);
        const d = ang(v.heading, Math.atan2(z - v.pos.z, x - v.pos.x)), d2 = Math.abs(ang(v.heading, Math.atan2(z2 - v.pos.z, x2 - v.pos.x)));
        const want = Math.max(6, tope * (1 - Math.min(0.68, d2 * 0.9)));
        vmax = Math.max(vmax, sp);
        key('KeyD', d > 0.05); key('KeyA', d < -0.05); key('KeyW', sp < want); key('KeyS', sp > want + 3);
        quieto = sp < 1 ? quieto + dt : 0;
        if (quieto > 2.5) { quieto = 0; saltos++; const [a, b] = at(s + 14), [a2, b2] = at(s + 18); v.pos.x = a; v.pos.z = b; v.heading = Math.atan2(b2 - b, a2 - a); v.vel.x = Math.cos(v.heading) * 6; v.vel.z = Math.sin(v.heading) * 6; v.sync(); }
      }
      if (now - lt > 5000) { lt = now; const a = M.active, T = M.caf.tahoe; if (a) log.push(`${((now - t0) / 1000).toFixed(0)}s ${v ? v.absSpeed.toFixed(0) : '-'}m/s${T ? ` gap ${Math.round(a.st.gap || 0)} vT ${T.vs.toFixed(0)}` : ''}`); }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  window.__espera = (hasta, ms) => new Promise((res) => { const cond = new Function('g', 'M', `return (${hasta});`), t0 = performance.now(); const f = () => { const ok = cond(g, g.missions); if (ok || performance.now() - t0 > ms) res(!!ok); else requestAnimationFrame(f); }; f(); });
  window.__casa = () => { const p = g.missions.places.cafivas_casa; g.hud.setDest({ x: p.x, z: p.z, name: p.label }); };
  // primer plano desde un lado: [x, z] mirado desde (dx, dy, dz)
  window.__foto = (x, z, dx, dy, dz, fov = 42) => {
    const cam = g.camera.clone(), c = g.renderer.domElement, y = g.suelo.groundY ? g.suelo.groundY(x, z) : 0;
    cam.fov = fov; cam.near = 0.3; cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    cam.position.set(x + dx, y + dy, z + dz); cam.up.set(0, 1, 0); cam.lookAt(x, y + 1, z);
    g.renderer.render(g.scene, cam);
    return c.toDataURL('image/jpeg', 0.9);
  };
};
const rapido = (page, on) => page.evaluate((o) => window.__rapido(o), on);
const st = (page) => page.evaluate(() => window.__st());
const foto = async (page, name, at, ...cam) => { try { const u = await page.evaluate(([at, cam]) => { const g = window.__gye, p = at ? at : [g.player.pos.x, g.player.pos.z]; return window.__foto(p[0], p[1], ...cam); }, [at, cam]); fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64')); } catch (e) { console.log('sin foto', name, String(e).split('\n')[0]); } };
// deja que el juego dibuje unos cuadros y saca la captura
const captura = async (page, name, ms = 2500) => { await rapido(page, false); await page.waitForTimeout(ms); await shot(page, name); await rapido(page, true); };

// pasa las imágenes de una secuencia revisando que cada una cargue y entre en la pantalla
const vinetas = async (page, tel, size, ns, { saltar = false } = {}) => {
  if (!check(size, `imagen ${ns[0]}: se abre`, await waitFor(page, (n) => window.__gye.missions.vin.actual === n, 30000, ns[0]), JSON.stringify(await st(page)))) return false;
  await page.waitForTimeout(700);
  for (const n of ns) {
    let k = 0;
    for (; k < 5; k++) {
      const v = await page.evaluate(() => window.__gye.missions.vin.actual);
      if (v !== n) break;
      check(size, `imagen ${n}${tel ? ` cuadro ${k + 1}` : ''}: cargó`, await waitFor(page, () => { const e = document.querySelector('#vin'), i = e.querySelector('img'); return i.complete && i.naturalWidth === 1920 && !e.classList.contains('carga') && !e.classList.contains('falla'); }, 15000));
      await page.waitForTimeout(350);
      const r = await page.evaluate(() => { const i = document.querySelector('#vin img').getBoundingClientRect(), f = document.querySelector('#vin .vin-pie').getBoundingClientRect(); return { w: Math.round(i.width), h: Math.round(i.height), pie: f.bottom <= innerHeight + 1 && f.height > 30 }; });
      check(size, `imagen ${n}: se ve grande y con su pie`, r.pie && r.w >= (tel ? 380 : 1200), JSON.stringify(r));
      await shot(page, `${size}-vin-${n}${tel ? `-${k + 1}` : ''}`);
      if (saltar) { if (tel) await page.tap('#vin .vin-salta'); else await page.keyboard.press('Escape'); await page.waitForTimeout(500); return check(size, `«Saltar» termina la secuencia`, !(await page.evaluate(() => window.__gye.missions.vin.isOpen))); }
      if (tel) await page.touchscreen.tap(195, 400); else await page.keyboard.press(n % 2 ? 'Enter' : 'Space');
      await page.waitForTimeout(500);
    }
    if (tel && ![9].includes(n)) check(size, `imagen ${n}: cuadro por cuadro`, k >= 2, k + ' cuadros');
  }
  return check(size, `después de la imagen ${ns[ns.length - 1]} sigue el juego`, await waitFor(page, () => !window.__gye.missions.vin.isOpen, 5000));
};

for (const size of ['pc', 'tel']) {
  if (solo && solo !== size) continue;
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=16&mision=cafivas', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(2500);
  await page.evaluate(inPage);

  // ---------- el mensaje ----------
  check(size, 'llega el mensaje de Cafiva Baby', await waitFor(page, () => window.__gye.phone.threads.some((t) => t.who === 'baby' && t.offer), 40000));
  check(size, 'solo llega ese (las demás misiones esperan)', await page.evaluate(() => window.__gye.phone.threads.filter((t) => t.offer).length === 1));
  await page.waitForTimeout(500);
  if (tel) await page.tap('#btn-phone'); else await page.keyboard.press('KeyP');
  await waitFor(page, () => window.__gye.phone.isOpen, 5000);
  await page.waitForTimeout(1200);
  if (tel) await page.tap('#phone [data-chat="baby"]'); else await page.keyboard.press('Enter');
  check(size, 'se abre el chat', await waitFor(page, () => window.__gye.phone.view === 'chat' && document.querySelectorAll('#phone .ph-reply').length > 0, 5000));
  await page.waitForTimeout(800);
  await shot(page, `${size}-01-mensaje`);
  const rs = await page.evaluate(() => [...document.querySelectorAll('#phone .ph-reply')].map((b) => b.textContent.replace(/^\d/, '').trim()));
  check(size, 'la única respuesta es la del guion', rs.length === 1 && rs[0] === 'Voy. En 8 minutos estoy ahí.', JSON.stringify(rs));
  if (tel) await page.tap('#phone [data-reply="0"]'); else await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  await shot(page, `${size}-02-respuesta`);
  check(size, 'el teléfono se guarda solo', await waitFor(page, () => !window.__gye.phone.isOpen, 6000));


  await waitFor(page, () => window.__st().step === 'goto', 120000);
  await page.waitForTimeout(2000); await rapido(page, true);
  await page.evaluate(() => { const g = window.__gye, v = g.ownCar, P = g.player; P.pos.x = v.pos.x - Math.sin(v.heading) * (v.t.W / 2 + 1); P.pos.z = v.pos.z + Math.cos(v.heading) * (v.t.W / 2 + 1); });
  await waitFor(page, () => window.__gye.player.near === window.__gye.ownCar, 5000);
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  check(size, 'subes a tu carro', await waitFor(page, () => window.__gye.player.vehicle === window.__gye.ownCar, 30000));
  const ida = await page.evaluate(() => window.__maneja("(()=>{const p=M.places.sa,P=g.player.pos;return Math.hypot(P.x-p.x,P.z-p.z)<34})()", 90000, 13));
  check(size, 'se llega a SA manejando', ida.ok, JSON.stringify(ida));

  const cierra = async () => { for (let k = 0; k < 14 && await page.evaluate(() => window.__gye.missions.vin.isOpen); k++) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); } };
  let parada = 0, van = 0;
  for (let n = 0; n < +(process.env.N || 8); n++) {
    await page.evaluate(() => { const M = window.__gye.missions; if (M.active.veh) M.active.veh.dead = false; M.active.i = 0; M.nextStep(); });
    await page.waitForTimeout(600); await cierra(); await page.waitForTimeout(35000);
    await page.evaluate(() => { const M = window.__gye.missions; M.active.i = 4; M.nextStep(); });
    await page.waitForTimeout(600); await cierra();
    await page.evaluate(() => window.__casa());
    await page.evaluate(() => window.__maneja('M.vin.isOpen', 60000)); await page.waitForTimeout(600); await cierra();
    await page.evaluate(() => window.__casa());
    const r = await page.evaluate(() => new Promise((res) => {
      const g = window.__gye, M = g.missions, T = M.caf.tahoe, t0 = performance.now(), L = []; let dano = 0, mu = null;
      if (!T) return res({ paso: window.__st() });
      const f = () => {
        const t = +((performance.now() - t0) / 1000).toFixed(1);
        if ((T.damage || 0) > dano + 0.02) { dano = T.damage; const o = g.traffic.vehicles.filter((v) => v !== T).map((v) => [Math.hypot(v.pos.x - T.pos.x, v.pos.z - T.pos.z), v]).sort((a, b) => a[0] - b[0])[0]; L.push([t, +dano.toFixed(2), +o[0].toFixed(1), o[1].t.tag || o[1].type, o[1].driver, o[1] === M.active.veh, !!o[1].dead, +T.vs.toFixed(0)]); }
        if (T.dead && mu === null) mu = t;
        if (t > 14) { const v = M.active.veh; return res({ murio: mu, dano: +dano.toFixed(2), carro: +((v && v.damage) || 0).toFixed(2), gap: Math.round((M.active.st || {}).gap || 0), carros: g.traffic.vehicles.length, L: L.slice(0, 8) }); }
        requestAnimationFrame(f);
      };
      window.__maneja('false', 14500, 13); f();
    }));
    van++; if (r.murio !== null && r.murio !== undefined) parada++;
    console.log('PERSECUCION', n, JSON.stringify(r)); await page.waitForTimeout(800);
  }
  console.log(`RESUMEN la camioneta quedó destrozada en ${parada} de ${van}; errores: ${errors.length}`, errors.slice(0, 2).join(' / '));
  await ctx.close();
}
await browser.close();
