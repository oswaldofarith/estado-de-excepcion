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
    const cond = new Function('g', 'M', `return (${hasta});`), t0 = performance.now(), log = []; let ax = null, az = 0, at0 = 0, rev = 0, revs = 0, sx = 0, sz = 0, saltos = 0, reversas = 0;
    const atascos = []; let lt = 0, vmax = 0, metros = 0, px = null, pz = null;
    const f = (now) => {
      const M = g.missions, v = g.player.vehicle, R = g.hud.ruta && g.hud.ruta.r;
      const fin = cond(g, M);
      if (fin || now - t0 > ms) { window.__suelta(); res({ ok: !!fin, seg: +((now - t0) / 1000).toFixed(1), saltos, reversas, atascos, vmax: +vmax.toFixed(1), metros: Math.round(metros), log }); return; }
      if (v && px !== null) { const d = Math.hypot(v.pos.x - px, v.pos.z - pz); if (d < 8) metros += d; }
      if (v) { px = v.pos.x; pz = v.pos.z; }
      if (v && R && !M.talk.isOpen) {
        const at = (s) => { const c = R.cum, p = R.pts; let i = 0; while (i < c.length - 2 && c[i + 1] < s) i++; const l = c[i + 1] - c[i] || 1, k = Math.min(1, Math.max(0, (s - c[i]) / l)); return [p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * k, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * k]; };
        const s = g.hud.ruta.s, sp = v.absSpeed, [x, z] = at(s + 9 + sp * 0.55), [x2, z2] = at(s + 20 + sp * 1.6);
        const d = ang(v.heading, Math.atan2(z - v.pos.z, x - v.pos.x)), d2 = Math.abs(ang(v.heading, Math.atan2(z2 - v.pos.z, x2 - v.pos.x)));
        const want = Math.max(6, tope * (1 - Math.min(0.68, d2 * 0.9)));
        vmax = Math.max(vmax, sp);
        // si en 3 s no avanzó ni 6 m está atascado: hace lo que haría una persona, dar reversa girando el volante. Solo
        // si con tres reversas no sale, se lo pasa de un salto un poco más adelante en la ruta
        if (ax === null || Math.hypot(v.pos.x - ax, v.pos.z - az) > 6) { ax = v.pos.x; az = v.pos.z; at0 = now; }
        if (revs && Math.hypot(v.pos.x - sx, v.pos.z - sz) > 30) revs = 0;
        if (rev > now) { key('KeyW', false); key('KeyS', true); key('KeyD', d < 0 === revs % 2 > 0); key('KeyA', d > 0 === revs % 2 > 0); }
        else {
          key('KeyD', d > 0.05); key('KeyA', d < -0.05); key('KeyW', sp < want); key('KeyS', sp > want + 3);
          if (now - at0 > 3000) {
            let o = null, od = 99; for (const q of g.traffic.vehicles) { if (q === v) continue; const l = Math.hypot(q.pos.x - v.pos.x, q.pos.z - v.pos.z); if (l < od) { od = l; o = q; } }
            const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
            atascos.push(`${((now - t0) / 1000).toFixed(0)}s (${v.pos.x.toFixed(0)},${v.pos.z.toFixed(0)}) daño ${(v.damage || 0).toFixed(2)} pared adelante ${!!g.world.blocked(v.pos.x + fx * 3, v.pos.z + fz * 3, 0.6)} carro ${o ? `${o.type}/${o.driver} a ${od.toFixed(1)}` : '-'} ${revs >= 3 ? 'SALTO' : 'reversa'}`);
            if (revs >= 3) { revs = 0; saltos++; const [a, b] = at(s + 14), [a2, b2] = at(s + 18); v.pos.x = a; v.pos.z = b; v.heading = Math.atan2(b2 - b, a2 - a); v.vel.x = Math.cos(v.heading) * 6; v.vel.z = Math.sin(v.heading) * 6; v.sync(); }
            else { if (!revs++) { sx = v.pos.x; sz = v.pos.z; } reversas++; rev = now + 1700; }
            at0 = now + (rev > now ? 1700 : 0);
          }
        }
      }
      if (now - lt > 5000) { lt = now; const a = M.active, T = M.caf.tahoe; if (a) log.push(`${((now - t0) / 1000).toFixed(0)}s ${v ? v.absSpeed.toFixed(0) : '-'}m/s${T ? ` gap ${Math.round(a.st.gap || 0)} vT ${T.vs.toFixed(0)} daño ${(T.damage || 0).toFixed(2)}${T.dead ? ' MUERTA' : ''}` : ''}`); }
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

  // ---------- junto a Village Plaza ----------
  check(size, 'empieza la misión', await waitFor(page, () => window.__st().step === 'goto', 120000), JSON.stringify(await st(page)));
  const lle = await page.evaluate(() => { const g = window.__gye, P = g.player.pos, c = g.ownCar; return { vp: Math.round(Math.hypot(P.x - 2085, P.z + 5623)), carro: Math.round(Math.hypot(P.x - c.pos.x, P.z - c.pos.z)), hora: g.daynight.hour, x: P.x, z: P.z, sa: Math.round(Math.hypot(P.x - g.missions.places.sa.x, P.z - g.missions.places.sa.z)) }; });
  check(size, 'apareces al lado de Village Plaza, con tu carro cerca', lle.vp < 45 && lle.carro < 45, JSON.stringify(lle));
  check(size, 'es la 01:30', lle.hora > 1.4 && lle.hora < 1.6, lle.hora.toFixed(2));
  await page.waitForTimeout(3000);
  await shot(page, `${size}-03-village-plaza`);
  await rapido(page, true);

  // ---------- a SA ----------
  await page.evaluate(() => { const g = window.__gye, v = g.ownCar, P = g.player; P.pos.x = v.pos.x - Math.sin(v.heading) * (v.t.W / 2 + 1); P.pos.z = v.pos.z + Math.cos(v.heading) * (v.t.W / 2 + 1); });
  await waitFor(page, () => window.__gye.player.near === window.__gye.ownCar, 5000);
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  check(size, 'subes a tu carro', await waitFor(page, () => window.__gye.player.vehicle === window.__gye.ownCar, 30000));
  const ida = await page.evaluate(() => window.__maneja("(()=>{const p=M.places.sa,P=g.player.pos;return Math.hypot(P.x-p.x,P.z-p.z)<34})()", 90000, 13));
  check(size, 'se llega a SA manejando', ida.ok, JSON.stringify(ida));
  await page.evaluate(() => { const v = window.__gye.player.vehicle; if (v) v.vel.x = v.vel.z = 0; });
  const gente = await page.evaluate(() => { const g = window.__gye, C = g.missions.caf, p = g.missions.places.sa; return { g: [...C.g.keys()], pos: [...C.g.values()].map((o) => [o.id, +(o.x - p.x).toFixed(1), +(o.z - p.z).toFixed(1)]), cerca: g.traffic.peds.filter((q) => Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 60).length }; });
  check(size, 'afuera de SA esperan las cuatro Cafivas y están los tres manes', gente.g.length === 7, JSON.stringify(gente));
  await captura(page, `${size}-04-llegando-a-sa`, 4000);
  await foto(page, `${size}-05-afuera-de-sa`, [2030.5, -5770], 9, 5, 9);
  await foto(page, `${size}-05b-chicas`, [2030.6, -5768.4], 5.5, 2.2, 2.5, 38);
  await page.evaluate(() => { const g = window.__gye, v = g.player.vehicle, p = g.missions.places.sa; v.pos.x = 2036; v.pos.z = p.z - 2; v.heading = Math.PI / 2; v.vel.x = v.vel.z = 0; v.sync(); });
  if (!(await vinetas(page, tel, size, [1, 2, 3]))) { await shot(page, `${size}-atascado`); }

  // ---------- pelea con Pelado: primero se pierde ----------
  check(size, 'empieza la pelea con Pelado Sambo', await waitFor(page, () => window.__gye.fight.duel && window.__st().step === 'pelea', 15000), JSON.stringify(await st(page)));
  await page.evaluate(() => { window.__mision = window.__gye.missions.active.m; });
  await captura(page, `${size}-06-pelea-pelado`, 7000);
  await foto(page, `${size}-06b-pelea-cerca`, [2035.2, -5756.5], 7, 5, 9);
  const HP = await page.evaluate(() => window.__gye.fight.duel.max);
  const barras = await page.evaluate(() => { const e = document.getElementById('duelo'); if (!e) return null; const r = e.getBoundingClientRect(); return { t: e.innerText.replace(/\n/g, ' '), yo: e.querySelectorAll('.yo .du-b i').length, el: e.querySelectorAll('.el .du-b i').length, l: r.left, t0: r.top, r: r.right, b: r.bottom, vis: r.width > 100 && r.left >= 0 && r.right <= innerWidth }; });
  check(size, 'barras de energía: 13 tuyas y 6 de Pelado', !!barras && barras.vis && barras.yo === 13 && /13\/13/.test(barras.t) && barras.el === 6 && HP === 6, JSON.stringify(barras));
  const amb = await page.evaluate(() => { const g = window.__gye, C = g.missions.caf; return { publico: C.ring.length, tema: g.missions.musica.tema || (g.missions.musica.s && g.missions.musica.s.tema) || null, sinCarro: g.player.noCar }; });
  check(size, 'gente en círculo alrededor', amb.publico >= 8, JSON.stringify(amb));
  check(size, 'suena la música de combate', /combate/.test(JSON.stringify(amb)), JSON.stringify(amb));
  check(size, 'sin defenderte, terminan noqueándote', await page.evaluate(() => window.__espera('g.fight.pl.hp<=0||(M.active.st.perdio>0)', 240000)), JSON.stringify(await st(page)));
  await captura(page, `${size}-07-te-noquearon`, 2500);
  check(size, 'la misma pelea vuelve a empezar, los dos enteros', await page.evaluate(() => window.__espera('g.fight.duel&&!(M.active.st.perdio>0)&&g.fight.pl.hp===13&&g.fight.duel.hp===6&&!M.vin.isOpen', 30000)), JSON.stringify(await st(page)));
  let p = await page.evaluate(() => window.__pelea(240000));
  check(size, 'le ganas a Pelado Sambo con 6 golpes, cubriéndote', p.ok && p.hp0 === 6, JSON.stringify(p)); console.log('     pelado', JSON.stringify(p));
  // para que se note que el daño no se recupera, a Pelado se lo termina con 9 (si le quedaba más)
  const queda = await page.evaluate(() => { const g = window.__gye, a = g.missions.active; g.fight.pl.hp = a.vida = Math.min(9, a.vida); return a.vida; });
  await vinetas(page, tel, size, [4]);
  check(size, 'empieza la pelea con el amigo', await waitFor(page, () => window.__gye.fight.duel && !window.__gye.fight.duel.over && window.__st().step === 'pelea', 15000), JSON.stringify(await st(page)));
  // (el primer golpe del amigo puede haber caído ya: nunca con más de lo que quedó, y su barra lo dice)
  const llega = await page.evaluate(() => { const g = window.__gye, e = document.getElementById('duelo'); return { vida: g.missions.active.vida, hp: g.fight.pl.hp, max: g.fight.duel.max, t: e.innerText.replace(/\n/g, ' '), on: e.querySelectorAll('.yo .du-b i.on').length, yo: e.querySelectorAll('.yo .du-b i').length }; });
  check(size, 'al amigo llegas con lo que te quedó, sin recuperarte', queda <= 9 && llega.vida === queda && llega.hp <= queda && llega.hp >= queda - 2 && llega.on <= queda && llega.yo === 13 && llega.max === 8, JSON.stringify({ queda, ...llega }));
  await captura(page, `${size}-08-pelea-amigo`, 6000);
  // te noquea el amigo: se vuelve a empezar desde Pelado, entero y sin repetir imágenes
  await page.evaluate(() => { window.__gye.fight.pl.hp = 1; });
  check(size, 'el amigo te puede noquear', await page.evaluate(() => window.__espera('M.active.st.perdio>0', 120000)), JSON.stringify(await st(page)));
  await captura(page, `${size}-08b-te-noqueo-el-amigo`, 2500);
  check(size, 'vuelves a empezar desde Pelado, con toda tu resistencia', await page.evaluate(() => window.__espera('g.fight.duel&&!g.fight.duel.over&&M.active.i===2&&g.fight.pl.hp===13&&g.fight.duel.hp===6&&!M.vin.isOpen', 30000)), JSON.stringify(await st(page)));
  await captura(page, `${size}-08c-otra-vez-pelado`, 2500);
  // las dos seguidas hasta ganarlas
  let vueltas = 0, van = [];
  for (; vueltas < 6; vueltas++) {
    p = await page.evaluate(() => window.__pelea(240000)); van.push(['pelado', p.hp, p.perdidas]);
    if (!p.ok) break;
    const e = await page.evaluate(() => { const g = window.__gye; return { i: g.missions.active.i, vin: g.missions.vin.isOpen, vida: g.missions.active.vida, hp: g.fight.pl.hp, max: g.fight.duel && g.fight.duel.max }; });
    if (vueltas === 0) check(size, 'otra vez el amigo, sin repetir la imagen 4 y con lo que te quedó', e.i === 4 && !e.vin && e.max === 8 && e.hp <= e.vida && e.vida <= 13, JSON.stringify(e));
    p = await page.evaluate(() => window.__pelea(240000)); van.push(['amigo', p.hp, p.perdidas]);
    if (!p.desde0) break;
  }
  check(size, 'le ganas al amigo con 8', p.ok && p.hp0 === 8, JSON.stringify(p)); console.log('     las dos seguidas', JSON.stringify(van), JSON.stringify(p));
  await vinetas(page, tel, size, [5]);

  // ---------- la salida y la persecución ----------
  let s = await st(page);
  check(size, 'sales manejando con ellas a bordo', s.step === 'maneja' && s.veh, JSON.stringify(s));
  await captura(page, `${size}-09-sales`, 3500);
  await foto(page, `${size}-09b-sales-cerca`, [2035.2, -5760], 9, 6, 13);
  await page.evaluate(() => window.__casa());
  let m = await page.evaluate(() => window.__maneja('M.vin.isOpen', 90000));
  check(size, 'a los pocos segundos sale la imagen 6', m.ok, JSON.stringify(m));
  await vinetas(page, tel, size, [6]);
  s = await page.evaluate(() => { const g = window.__gye, C = g.missions.caf, T = C.tahoe, v = g.player.vehicle; return { st: window.__st(), T: T && { d: Math.round(Math.hypot(T.pos.x - v.pos.x, T.pos.z - v.pos.z)), tag: T.t.tag, paint: T.paint || T.t.paint }, tema: JSON.stringify(g.missions.musica.tema || null) }; });
  { const q = await page.evaluate(() => { const v = window.__gye.player.vehicle; v.drive(0, 1, 0, false); return [v.accel, v.pitchVis, v.pos.x, v.vel.x].every(Number.isFinite); }); check(size, 'un cuadro sin tiempo no daña el carro ni la cámara', q); }
  check(size, 'aparece la camioneta negra atrás', s.st.step === 'huida' && !!s.T && s.T.d > 15 && s.T.d < 60, JSON.stringify(s));
  s = await page.evaluate(() => { const P = window.__gye.missions.police, p = window.__gye.player.pos; P.cool = 0; P.crime(1, 'prueba', p.x, p.z, true); return { mute: P.mute, level: P.level }; });
  check(size, 'la Policía no se mete en la persecución', s.mute === true && s.level === 0, JSON.stringify(s));
  await page.evaluate(() => window.__casa());
  m = await page.evaluate(() => window.__maneja('M.active.st.t>9', 60000, 13));
  await captura(page, `${size}-10-persecucion`, 2500);
  { const q = await page.evaluate(() => { const T = window.__gye.missions.caf.tahoe; return T && [T.pos.x, T.pos.z]; }); if (q) await foto(page, `${size}-10b-tahoe`, q, 7, 5, 9); }
  const zig = await page.evaluate(() => new Promise((res) => { const T = window.__gye.missions.caf.tahoe, a = []; const f = () => { a.push(T.lado); if (a.length > 400) { let c = 0, l = 0; for (const q of a) { const k = q > 0.35 ? 1 : q < -0.35 ? -1 : 0; if (k && k !== l) { if (l) c++; l = k; } } res({ ancho: +(Math.max(...a) - Math.min(...a)).toFixed(2), cambios: c }); } else requestAnimationFrame(f); }; window.__maneja('false', 12000, 13); f(); }));
  // (se abre solo para pasar a otro carro: por eso se cuenta cuántas veces cambia de lado, no cuánto)
  check(size, 'va derecha, sin zigzag', zig.cambios <= 2, JSON.stringify(zig));
  check(size, 'la Tahoe está entera y persiguiendo', await page.evaluate(() => { const T = window.__gye.missions.caf.tahoe; return !!T && !T.dead && T.driver === 'ai'; }));
  if (tel) { // el carro queda destrozado: se arregla y va de nuevo
    await page.evaluate(() => { window.__gye.missions.active.veh.dead = true; });
    check(size, 'con el carro destrozado, la persecución vuelve a empezar', await page.evaluate(() => window.__espera('M.active&&M.active.st.t<3&&!M.active.veh.dead&&g.player.vehicle===M.active.veh', 20000)), JSON.stringify(await st(page)));
  } else { // te quedas parado: te alcanzan
    await page.evaluate(() => { const v = window.__gye.player.vehicle; window.__suelta(); const id = setInterval(() => { v.vel.x = v.vel.z = 0; }, 30); window.__frena = id; });
    check(size, 'si te quedas parado te alcanzan y va de nuevo', await page.evaluate(() => window.__espera("/Te alcanzaron/.test(document.getElementById('toast').textContent)", 60000)), JSON.stringify(await st(page)));
    await page.evaluate(() => clearInterval(window.__frena));
    await captura(page, `${size}-11-te-alcanzaron`, 1500);
  }
  await page.evaluate(() => window.__casa());
  // en celular se maneja más despacio
  m = await page.evaluate((v) => window.__maneja('M.vin.isOpen', 600000, v), tel ? 19 : 24);
  check(size, 'los pierdes manejando', m.ok, JSON.stringify(m)); console.log('     persecución', JSON.stringify(m));
  check(size, 'y no en un ratito', m.seg > 90, m.seg + ' s');
  if (!m.ok) { await page.evaluate(() => { const M = window.__gye.missions; if (M.caf.tahoe) M.caf.tahoe.rs = -1e4; }); await page.evaluate(() => window.__maneja('M.vin.isOpen', 60000, 20)); }
  await vinetas(page, tel, size, [7]);

  // ---------- la entrega ----------
  s = await page.evaluate(() => { const g = window.__gye; return { ...window.__st(), dest: g.hud.dest && g.hud.dest.name, tahoe: !!g.missions.caf.tahoe, falta: Math.round(g.hud.ruta.left) }; });
  check(size, 'toca llevarlas a La Rioja, etapa Bolonia', s.step === 'deliver' && /Bolonia/.test(s.dest || '') && !s.tahoe, JSON.stringify(s));
  await captura(page, `${size}-12-a-su-casa`, 2500);
  const plata = s.money;
  for (const d of [45, 3]) {
    await page.evaluate((d) => { const g = window.__gye, p = g.missions.places.cafivas_casa, v = g.player.vehicle, a = p.h + Math.PI; v.pos.x = p.x + Math.cos(a) * d; v.pos.z = p.z + Math.sin(a) * d; v.heading = p.h + Math.PI / 2; v.vel.x = v.vel.z = 0; v.el = null; v.sync(); g.player.pos.x = v.pos.x; g.player.pos.z = v.pos.z; }, d);
    if (d === 45) { await waitFor(page, () => window.__gye.world.pending === 0, 60000); await captura(page, `${size}-13-bolonia`, 3500); }
  }
  await vinetas(page, tel, size, [8, 9]);
  s = await st(page);
  check(size, 'te transfieren $30 y sigues en el carro', Math.abs(s.money - plata - 30) < 0.01 && s.veh && s.step === 'espera', JSON.stringify(s));
  await captura(page, `${size}-14-se-bajan`, 1500);
  { const q = await page.evaluate(() => [window.__gye.player.pos.x, window.__gye.player.pos.z]); await foto(page, `${size}-14b-se-bajan-cerca`, q, 7, 5, 9); }
  await vinetas(page, tel, size, [10]);
  check(size, 'fin de la misión: cumplida', await waitFor(page, () => window.__st().done.includes('cafivas') && !window.__st().mis, 8000), JSON.stringify(await st(page)));
  await captura(page, `${size}-15-fin`, 1500);
  s = await page.evaluate(() => { const g = window.__gye; return { noCar: !!g.player.noCar, camK: g.missions.camK, duelo: !!g.fight.duel, tema: g.missions.musica.tema || null, veh: !!g.player.vehicle, money: g.wallet.money }; });
  check(size, 'todo queda como antes de la misión', !s.noCar && s.camK === 1 && !s.duelo && !s.tema && s.veh && Math.abs(s.money - plata - 30) < 0.01, JSON.stringify(s));

  // ---------- repetirla desde el historial (solo donde ya está): las peleas valen lo mismo que la primera vez ----------
  if (await page.evaluate(() => typeof window.__gye.missions.repetir === 'function')) {
    const no = await page.evaluate(() => { const M = window.__gye.missions; return M.repetir(window.__mision); });
    check(size, 'historial: se puede repetir', no === '', no);
    check(size, 'historial: empieza de nuevo', await waitFor(page, () => window.__st().step === 'goto', 120000), JSON.stringify(await st(page)));
    await rapido(page, true);
    // directo a la bronca, sin manejar otra vez
    await page.evaluate(() => { const M = window.__gye.missions, a = M.active; M.caf.antes({ n: [1] }); a.i = 1; M.nextStep(); });
    s = await page.evaluate(() => { const g = window.__gye; return { hp: g.fight.pl.hp, el: g.fight.duel && g.fight.duel.max, i: g.missions.active.i }; });
    check(size, 'historial: contra Pelado empiezas con 13', s.hp === 13 && s.el === 6 && s.i === 2, JSON.stringify(s));
    await page.evaluate(() => { const F = window.__gye.fight; F.pl.hp = 7; F.duel.hp = 1; });
    p = await page.evaluate(() => window.__pelea(120000));
    const v7 = await page.evaluate(() => window.__gye.missions.active.vida);
    await vinetas(page, tel, size, [4], { saltar: true });
    await waitFor(page, () => window.__gye.fight.duel && !window.__gye.fight.duel.over && window.__st().i === 4, 15000);
    s = await page.evaluate(() => { const g = window.__gye; return { hp: g.fight.pl.hp, vida: g.missions.active.vida, el: g.fight.duel.max }; });
    check(size, 'historial: al amigo llegas con lo que te quedó', p.ok && v7 <= 7 && s.vida === v7 && s.hp <= v7 && s.el === 8, JSON.stringify({ v7, ...s }));
    await page.evaluate(() => { window.__gye.fight.pl.hp = 1; });
    check(size, 'historial: si te noquea el amigo, otra vez desde Pelado con 13', await page.evaluate(() => window.__espera('g.fight.duel&&!g.fight.duel.over&&M.active.i===2&&g.fight.pl.hp===13', 120000)), JSON.stringify(await st(page)));
    for (const i of [2, 4]) { await page.evaluate(() => { window.__gye.fight.duel.hp = 1; }); p = await page.evaluate(() => window.__pelea(120000)); check(size, `historial: ganas la pelea ${i / 2}`, p.ok, JSON.stringify(p)); }
    check(size, 'historial: sigue la imagen 5', await waitFor(page, () => window.__gye.missions.vin.actual === 5, 15000), JSON.stringify(await st(page)));
    check(size, 'historial: no se cobra otra vez', await page.evaluate((m) => Math.abs(window.__gye.wallet.money - m) < 0.01, plata + 30));
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
