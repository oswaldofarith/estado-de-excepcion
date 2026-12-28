// Prueba en Chromium sin pantalla de los golpes del protagonista: puñete, patada, patada con salto,
// los combos de tres golpes, la caída de la gente al tercer golpe, cubrirse y que algunos devuelven el golpe.
// Pone a un peatón quieto delante del protagonista, da los golpes con las teclas (U, I, Y, Espacio) o con los
// botones del teléfono, y guarda primeros planos de cada momento. Computadora 1280×800 y teléfono 390×844.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-pelea.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', solo = process.argv[3] || ''; // pc o tel: solo esa parte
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
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };
const until = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const save = (path, url) => fs.writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));

// dentro de la página: primer plano de los dos (protagonista y rival) y un seguidor que, cuadro a cuadro,
// aprieta teclas y saca capturas cuando se cumple cada condición del plan
const inPage = () => {
  const g = window.__gye;
  window.__cap = (angle = Math.PI / 2, dist = 8.5, lookY = 1.5, camDY = 0.9) => {
    const p = g.player, f = window.__foe, cam = g.camera.clone();
    const cx = f ? (p.pos.x + f.pos.x) / 2 : p.pos.x, cz = f ? (p.pos.z + f.pos.z) / 2 : p.pos.z;
    const y = p.mesh.position.y, a = p.heading + angle;
    cam.fov = 38; cam.near = 0.3;
    const c = g.renderer.domElement;
    cam.aspect = c.width / c.height; cam.updateProjectionMatrix();
    cam.position.set(cx + Math.cos(a) * dist, y + lookY + camDY, cz + Math.sin(a) * dist);
    cam.up.set(0, 1, 0);
    cam.lookAt(cx, y + lookY, cz);
    g.renderer.render(g.scene, cam);
    return c.toDataURL('image/jpeg', 0.9);
  };
  window.__key = (code, up) => window.dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code, bubbles: true }));
  const ray = (x, z, a, len) => { for (let r = 0.5; r <= len; r += 0.5) if (g.world.blocked(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; return true; };
  const cars = () => { const l = [...(g.traffic.cars || [])]; if (g.ownCar) l.push(g.ownCar); return l; };
  // un sitio despejado para pelear: sin paredes por delante ni del lado de la cámara, y sin carros cerca
  // (con un carro al lado, Espacio sube al carro en vez de saltar, y el carro estorba el paso)
  window.__spot = () => {
    const p = g.player, S = p.mesh.scale.x, x0 = p.pos.x, z0 = p.pos.z;
    for (let R = 0; R <= 90; R += 6) for (let i = 0; i < (R ? 12 : 1); i++) {
      const b = (i * Math.PI) / 6, x = x0 + Math.cos(b) * R, z = z0 + Math.sin(b) * R;
      if (g.world.blocked(x, z)) continue;
      if (cars().some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 14)) continue;
      p.pos.x = x; p.pos.z = z;
      if (p.nearestCar()) continue;
      for (let j = 0; j < 16; j++) {
        const a = (j * Math.PI) / 8;
        if (!ray(x, z, a, 7 * S) || !ray(x, z, a + Math.PI, 2.5)) continue;
        if (!ray(x + Math.cos(a) * 1.5, z + Math.sin(a) * 1.5, a + Math.PI / 2, 10.5) || !ray(x + Math.cos(a) * 1.5, z + Math.sin(a) * 1.5, a - Math.PI / 2, 3)) continue;
        p.heading = a; p.speed = 0; p.gy = null; p.sync();
        window.__h0 = a;
        return { x, z, a, R };
      }
    }
    p.pos.x = x0; p.pos.z = z0;
    return null;
  };
  // rival: el hombre adulto más cercano (sin perro), parado a «dist» metros delante, de frente
  window.__rival = (dist, brave = false, keep = false) => {
    const p = g.player, T = g.traffic, F = g.fight, S = p.mesh.scale.x;
    const hp0 = keep && window.__foe && window.__foe.fi ? window.__foe.fi.hp : 3;
    if (window.__foe && window.__foe.fi) F.dropFi(window.__foe);
    F.resetPlayer(); p.fightLayer().cut(); F.pl.hp = 5; F.threat = null;
    const ok = (q) => !q.down && !q.dog && q.h && q.h.look && q.h.look.kind !== 'kid' && !(q.fi && q.fi.st && q !== window.__foe);
    const d2 = (q) => Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z);
    let c = T.peds.filter((q) => ok(q) && q.h.look.kind === 'man');
    if (!c.length) c = T.peds.filter(ok);
    if (!c.length) return null;
    c.sort((a, b) => d2(a) - d2(b));
    const q = window.__foe && T.peds.includes(window.__foe) && ok(window.__foe) ? window.__foe : c[0];
    // hacia dónde hay sitio libre: sin pared en 6 m por delante
    let h = window.__h0 ?? p.heading;
    for (let i = 0; i < 16; i++) {
      const a = (window.__h0 ?? p.heading) + (i * Math.PI) / 8;
      if (ray(p.pos.x, p.pos.z, a, 6.5 * S) && ray(p.pos.x + Math.cos(a) * 1.5, p.pos.z + Math.sin(a) * 1.5, a + Math.PI / 2, 10)) { h = a; break; }
    }
    p.heading = h; p.speed = 0; p.sync();
    q.pos.x = p.pos.x + Math.cos(h) * dist * S; q.pos.z = p.pos.z + Math.sin(h) * dist * S;
    q.heading = h + Math.PI; q.down = 0; q.scare = 0; q.flee = 0;
    F.hold(q, 600, h + Math.PI);
    q.fi.hp = hp0; q.fi.calm = 0; q.fi.brave = brave;
    window.__foe = q;
    return { kind: q.h.look.kind, scale: q.h.look.scale, S, k: g.gente.k, d: dist * S, car: !!p.nearestCar() };
  };
  // plan: [{ when: 'condición', late: 'condición de que ya pasó', key, up, shot, angle, dist }]
  window.__track = (plan, ms = 60000) => new Promise((res) => {
    const F = g.fight, shots = {}, log = [], missed = [];
    let i = 0, lastMove = null;
    const t0 = performance.now();
    const test = (src) => { const f = window.__foe; return new Function('g', 'F', 'pl', 'C', 'foe', 'fi', 'P', 'st', `return (${src});`)(g, F, F.pl, F.clips, f, (f && f.fi) || {}, g.player, F.stats); };
    const f = () => {
      const pl = F.pl;
      if (pl.move !== lastMove) { lastMove = pl.move; if (pl.move) log.push(pl.move); }
      while (i < plan.length) {
        const w = plan[i];
        const now = test(w.when), late = !now && w.late && test(w.late);
        if (!now && !late) break;
        if (late) missed.push(w.shot || w.key || w.when);
        if (w.shot) shots[w.shot] = window.__cap(w.angle, w.dist, w.lookY, w.camDY);
        if (w.key) window.__key(w.key, w.up);
        i++;
      }
      if (i >= plan.length || performance.now() - t0 > ms) res({ shots, log, missed, done: i, of: plan.length, stats: { ...F.stats }, hp: pl.hp, foe: window.__foe && window.__foe.fi ? { st: window.__foe.fi.st, hp: window.__foe.fi.hp } : null });
      else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
};
const track = async (page, size, name, plan, ms) => {
  const r = await page.evaluate(([plan, ms]) => window.__track(plan, ms), [plan, ms || 60000]);
  for (const [k, url] of Object.entries(r.shots)) save(`${out}/${size}-${name}-${k}.jpg`, url);
  delete r.shots;
  return r;
};
const rival = (page, dist, brave, keep) => page.evaluate(([d, b, k]) => window.__rival(d, b, k), [dist, !!brave, !!keep]);
const stats = (page) => page.evaluate(() => { const F = window.__gye.fight, f = window.__foe; return { ...F.stats, hp: F.pl.hp, move: F.pl.move, st: F.pl.st, guard: F.pl.guard, foe: f && f.fi ? f.fi.st : null, foeHp: f && f.fi ? f.fi.hp : null, level: window.__gye.police.level }; });
// un golpe de la cadena: aprieta la tecla, y la foto sale un instante antes del impacto
// (n: cuántos golpes llevaba lanzados antes de este; «tarde» = ya salió el siguiente, o este ya terminó)
const hitShot = (move, shot, key, n) => ({ when: `pl.move==='${move}'&&pl.t>=C.${move}.hit-0.03`, late: `st.swings>${n + 1}||(st.swings>${n}&&!pl.move)`, shot, key });
const fallShots = [
  { when: "fi.st==='ko'&&fi.lay.t>=0.3", late: "fi.st==='up'||(fi.st!=='ko'&&!pl.move&&pl.grace<=0)", shot: '4-cae' },
  { when: "fi.st==='ko'&&fi.lay.t>=1.3", late: "fi.st==='up'||(fi.st!=='ko'&&!pl.move&&pl.grace<=0)", shot: '5-en-el-piso', angle: Math.PI / 2 - 0.5 },
];

async function combo(page, size, name, keys, moves, label) {
  const info = await rival(page, 1.35);
  if (!info) { check(size, `${label}: hay un peatón cerca para probar`, false); return; }
  await page.waitForTimeout(700);
  const s0 = await stats(page);
  const plan = [{ when: 'true', key: keys[0] }];
  moves.forEach((m, i) => plan.push(hitShot(m, `${i + 1}-${m}`, keys[i + 1] || null, s0.swings + i)));
  plan.push(...fallShots);
  const r = await track(page, size, name, plan, 240000);
  const s1 = r.stats;
  check(size, `${label}: salen los tres golpes en orden`, moves.every((m, i) => r.log[i] === m), r.log.join(', '));
  check(size, `${label}: los tres conectan`, s1.hits - s0.hits === 3, `${s1.hits - s0.hits} de ${s1.swings - s0.swings}`);
  check(size, `${label}: cuenta como combo y lo tumba`, s1.combos - s0.combos === 1 && s1.kos - s0.kos === 1, `combos ${s1.combos - s0.combos}, tumbados ${s1.kos - s0.kos}, se pasaron ${r.missed.length}`);
  return r;
}

async function play(size, viewport, phone) {
  const ctx = await browser.newContext(phone ? { viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=10&calidad=media', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  // la pantalla de controles, con la sección de pelea
  try {
    if (phone) await page.locator('[data-open-controls]:visible').first().click({ timeout: 5000 }); else await page.keyboard.press('F1');
    await page.waitForTimeout(500);
    const txt = await page.evaluate(() => document.body.innerText);
    check(size, 'la pantalla de controles tiene la sección de pelea', /Pelea, a pie/i.test(txt) && /cubr/i.test(txt) && /combo/i.test(txt));
    const sec = page.locator('text=Pelea, a pie').first();
    await sec.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
    await shot(page, `${out}/${size}-controles.png`);
    await page.locator('[data-close]:visible').first().click({ timeout: 5000 });
    await page.waitForTimeout(300);
  } catch (e) { check(size, 'se abre la pantalla de controles', false, String(e).split('\n')[0]); }
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  await page.waitForTimeout(2500);
  await page.evaluate(inPage);
  check(size, 'el juego trae los golpes', await page.evaluate(() => !!window.__gye.fight && !!window.__gye.player.fightLayer()));
  await until(page, () => window.__gye.traffic.peds.filter((q) => q.h && q.h.look.kind !== 'kid' && !q.dog).length > 0, 60000);
  const spot = await page.evaluate(() => window.__spot());
  check(size, 'hay un sitio despejado cerca (sin paredes ni carros) para la pelea de prueba', !!spot, spot ? `a ${spot.R} m` : '');
  await page.waitForTimeout(1500);

  const vis = (id) => page.evaluate((id) => { const el = document.getElementById(id); if (!el) return false; const r = el.getBoundingClientRect(), s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 20 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.left >= 0; }, id);
  if (phone) {
    // ---- teléfono: los tres botones nuevos, y un combo con ellos
    const v = [await vis('btn-punch'), await vis('btn-kick'), await vis('btn-guard')];
    check(size, 'a pie se ven los botones «Puñete», «Patada» y «Cubrir», dentro de la pantalla', v.every(Boolean), v.join(' '));
    const over = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('.tbtn')].filter((e) => getComputedStyle(e).display !== 'none' && !e.classList.contains('hidden'));
      const hit = [];
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i].getBoundingClientRect(), b = ids[j].getBoundingClientRect();
        if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) hit.push(ids[i].id + '+' + ids[j].id);
      }
      return hit;
    });
    check(size, 'los botones no se pisan entre ellos', over.length === 0, over.join(' '));
    await shot(page, `${out}/${size}-botones.png`);
    const info = await rival(page, 1.35);
    check(size, 'hay un peatón cerca para probar', !!info, info ? `${info.kind}` : '');
    await page.waitForTimeout(600);
    const s0 = await stats(page);
    await page.tap('#btn-punch');
    await until(page, () => window.__gye.fight.pl.move === 'punchR', 60000);
    await save(`${out}/${size}-puñete.jpg`, await page.evaluate(() => window.__cap(Math.PI / 2, 13)));
    await page.tap('#btn-kick');
    await until(page, () => window.__gye.fight.pl.move === 'kickLow', 60000);
    await page.tap('#btn-kick');
    await until(page, () => window.__gye.fight.pl.move === 'kickHigh' && window.__gye.fight.pl.t > window.__gye.fight.clips.kickHigh.hit - 0.04, 60000);
    await save(`${out}/${size}-patada-alta.jpg`, await page.evaluate(() => window.__cap(Math.PI / 2, 13)));
    await until(page, () => window.__foe.fi && window.__foe.fi.st === 'ko' && window.__foe.fi.lay.t > 1.2, 120000);
    const s1 = await stats(page);
    check(size, 'con los botones: puñete, patada y patada tumban al rival', s1.kos - s0.kos === 1 && s1.combos - s0.combos === 1, `golpes ${s1.hits - s0.hits}, combos ${s1.combos - s0.combos}, tumbados ${s1.kos - s0.kos}`);
    await shot(page, `${out}/${size}-juego-tumbado.png`);
    // cubrirse: mientras se aprieta el botón
    const b = await page.locator('#btn-guard').boundingBox();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }] });
    await until(page, () => window.__gye.fight.pl.guard, 30000);
    let s = await stats(page);
    check(size, '«Cubrir»: mientras lo aprietas, sube la guardia', s.guard, b ? `botón en ${Math.round(b.x)},${Math.round(b.y)}` : '');
    await page.waitForTimeout(600);
    await save(`${out}/${size}-cubierto.jpg`, await page.evaluate(() => window.__cap(0.7, 9)));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until(page, () => !window.__gye.fight.pl.guard, 30000);
    s = await stats(page);
    check(size, 'al soltarlo, la baja', !s.guard);
  } else {
    // ---- computadora
    check(size, 'hay un peatón cerca para probar', !!(await rival(page, 1.35)));
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__cap()); // (primer dibujo de la cámara de cerca)
    save(`${out}/${size}-en-guardia-0.jpg`, await page.evaluate(() => window.__cap()));
    // un puñete suelto con la tecla de verdad
    let s0 = await stats(page);
    await page.keyboard.press('KeyU');
    await until(page, () => window.__gye.fight.stats.hits > 0 || (!window.__gye.fight.pl.move && window.__gye.fight.stats.swings > 0), 60000);
    let s1 = await stats(page);
    check(size, 'U: sale un puñete y le pega al que está delante', s1.swings - s0.swings === 1 && s1.hits - s0.hits === 1, `golpes ${s1.hits - s0.hits}, al rival le quedan ${s1.foeHp} de 3`);
    check(size, 'un puñete suelto no lo tumba', s1.foe !== 'ko' && s1.foeHp === 2, `${s1.foe}`);
    await until(page, () => !window.__gye.fight.pl.move, 60000);
    save(`${out}/${size}-en-guardia.jpg`, await page.evaluate(() => window.__cap(Math.PI / 2 - 0.4)));
    // tres golpes sueltos, uno por uno (dejando pasar la cadena), y al tercero cae
    await rival(page, 1.35);
    await page.waitForTimeout(500);
    s0 = await stats(page);
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => { window.__foe.fi.calm = 0; }); // (que no recupere mientras tanto)
      const n = (await stats(page)).swings;
      await page.keyboard.press('KeyZ');
      await until(page, (n) => window.__gye.fight.stats.swings > n, 15000, n);
      await until(page, () => !window.__gye.fight.pl.move && window.__gye.fight.pl.grace <= 0, 60000);
      if (i < 2) await rival(page, 1.35, false, true); // vuelve a ponerlo delante, con el aguante que le queda
    }
    s1 = await stats(page);
    check(size, 'Z también da puñetes; tres golpes sueltos (sin combo) y al tercero cae', s1.kos - s0.kos === 1 && s1.combos === s0.combos, `golpes ${s1.hits - s0.hits}, tumbados ${s1.kos - s0.kos}, combos ${s1.combos - s0.combos}`);
    await until(page, () => window.__foe.fi && window.__foe.fi.st === 'ko' && window.__foe.fi.lay.t > 1.2, 90000);
    await shot(page, `${out}/${size}-juego-tumbado.png`);
    // se levanta y se va
    const up = await track(page, size, 'levanta', [
      { when: "fi.st==='up'&&fi.lay.t>=0.5", late: "!fi.st", shot: '1' },
      { when: "fi.st==='up'&&fi.lay.t>=1.1", late: "!fi.st", shot: '2' },
      { when: "!fi.st", shot: '3' },
    ], 400000);
    check(size, 'a los pocos segundos se levanta', up.done === up.of, `${up.done} de ${up.of}`);
    const sc = await page.evaluate(() => window.__foe.scare > 0);
    check(size, 'y se va asustado', sc);

    // los combos
    const U = 'KeyU', I = 'KeyI';
    const c1 = await combo(page, size, 'combo-puñetes', [U, U, U], ['punchR', 'punchL', 'hookR'], 'U U U');
    const flash = await page.evaluate(() => (document.body.innerText.match(/Combo: [^\n]*/) || [''])[0]);
    check(size, 'avisa el combo en pantalla', /derecha, izquierda y gancho/.test(flash), `«${flash}»`);
    await shot(page, `${out}/${size}-juego-combo.png`);
    await combo(page, size, 'combo-puñete-patadas', [U, I, I], ['punchR', 'kickLow', 'kickHigh'], 'U I I');
    await combo(page, size, 'combo-patadas', [I, I, I], ['kickLow', 'kickFront', 'kickHigh'], 'I I I');
    void c1;

    // patada con salto: Espacio y, en el aire, patada
    const jr = await rival(page, 2.1);
    check(size, 'sin carro al lado, Espacio salta (con un carro al lado sube al carro)', !!jr && !jr.car);
    await page.waitForTimeout(600);
    s0 = await stats(page);
    const jk = await track(page, size, 'patada-con-salto', [
      { when: 'true', key: 'Space' },
      { when: "P.mesh.userData.act==='jump'&&P.mesh.userData.at>=0.12", late: "st.swings>" + s0.swings, key: 'KeyI' },
      { when: "pl.move==='jumpKick'&&pl.t>=C.jumpKick.hit-0.12", late: "!pl.move&&st.swings>" + s0.swings, shot: '1-sube' },
      { when: "pl.move==='jumpKick'&&pl.t>=C.jumpKick.hit-0.03", late: "!pl.move&&st.swings>" + s0.swings, shot: '2-pega' },
      { when: "pl.move==='jumpKick'&&pl.t>=C.jumpKick.hit+0.12", late: "!pl.move&&st.swings>" + s0.swings, shot: '3-pasa' },
      { when: "!pl.move", shot: '4-cae-parado' },
      { when: "fi.st==='ko'&&fi.lay.t>=1.0", late: "fi.st==='up'||fi.st!=='ko'", shot: '5-rival-en-el-piso', angle: Math.PI / 2 - 0.5 },
    ], 300000);
    check(size, 'Espacio y patada en el aire: sale la patada con salto', jk.log[0] === 'jumpKick', jk.log.join(', '));
    check(size, 'la patada con salto tumba de una', jk.stats.kos - s0.kos === 1, `golpes ${jk.stats.hits - s0.hits}, se pasaron ${jk.missed.length}`);
    await until(page, () => !window.__gye.player.mesh.userData.act && !window.__gye.fight.pl.move, 20000);

    // uno que devuelve el golpe, y cubrirse con Y
    await rival(page, 1.35, true);
    await page.waitForTimeout(500);
    await page.keyboard.press('KeyU');
    const fights = await until(page, () => window.__foe.fi && window.__foe.fi.st === 'fight', 90000);
    check(size, 'un valiente, tras el primer golpe, se cuadra a pelear', fights);
    await page.evaluate(() => { window.__foe.fi.hp = 3; }); // (que no caiga mientras se prueba la guardia)
    await page.keyboard.down('KeyY');
    s0 = await stats(page);
    const g1 = await track(page, size, 'cubrirse', [
      { when: 'pl.guard&&P.fightLayer().w>0.9', shot: '1-guardia', angle: Math.PI / 2 - 0.5 },
      { when: 'fi.move&&fi.mt>=C[fi.move].hit-0.04', shot: '2-le-tiran' },
      { when: 'st.blocked>' + s0.blocked, shot: '3-lo-para' },
      { when: 'st.blocked>' + (s0.blocked + 1), shot: '4-otra-vez', angle: Math.PI / 2 + 0.5 },
    ], 420000);
    s1 = await stats(page);
    check(size, 'Y: mientras la aprietas se cubre y para los golpes', g1.done === g1.of && s1.blocked - s0.blocked >= 2, `parados ${s1.blocked - s0.blocked}`);
    check(size, 'cubierto no le hacen daño', s1.hp >= s0.hp && s1.hurt === s0.hurt, `aguante ${s1.hp.toFixed(1)} de 5`);
    await shot(page, `${out}/${size}-juego-cubierto.png`);
    await page.keyboard.up('KeyY');
    // sin cubrirse: le pegan, y con poco aguante lo tumban y se levanta
    await page.evaluate(() => { window.__gye.fight.pl.hp = 2; window.__gye.fight.pl.calm = 0; });
    s0 = await stats(page);
    const g2 = await track(page, size, 'sin-cubrirse', [
      { when: 'st.hurt>' + s0.hurt, shot: '1-le-pegan' },
      { when: "pl.st==='ko'&&P.fightLayer().t>=0.35", late: "st.down>" + s0.down + "&&pl.st!=='ko'", shot: '2-cae' },
      { when: "pl.st==='ko'&&P.fightLayer().t>=1.3", late: "st.down>" + s0.down + "&&pl.st!=='ko'", shot: '3-en-el-piso', angle: Math.PI / 2 - 0.5 },
      { when: "pl.st==='up'&&P.fightLayer().t>=0.7", late: "st.down>" + s0.down + "&&!pl.st", shot: '4-se-levanta' },
      { when: "st.down>" + s0.down + "&&!pl.st", shot: '5-de-pie' },
    ], 600000);
    s1 = await stats(page);
    check(size, 'sin cubrirse, le pegan', s1.hurt > s0.hurt, `golpes recibidos ${s1.hurt - s0.hurt}`);
    check(size, 'con el aguante en cero lo tumban, y se levanta entero', s1.down - s0.down === 1 && g2.done === g2.of && s1.hp === 5, `caídas ${s1.down - s0.down}, aguante ${s1.hp} de 5, pasos ${g2.done} de ${g2.of}`);
    await shot(page, `${out}/${size}-juego-despues.png`);
    check(size, 'alerta de la policía tras los golpes (informativo: solo sube si hay policía cerca)', true, `nivel ${s1.level}`);

    // vista baja (a la altura de la calle): la gente y el protagonista cambian de tamaño; el combo igual conecta
    await page.evaluate(() => window.__gye.setView(true));
    await until(page, () => window.__gye.lowView > 0.99 && window.__gye.gente.k < 0.7, 180000);
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__spot()); // sin un bus parado encima: el tráfico pudo llegar mientras tanto
    const info = await rival(page, 1.35);
    check(size, 'vista baja: tamaños reales', !!info && info.k < 0.7, info ? `k=${info.k.toFixed(2)} S=${info.S.toFixed(2)}` : '');
    await page.waitForTimeout(700);
    await shot(page, `${out}/${size}-vista-baja-antes.png`);
    s0 = await stats(page);
    const lv = await track(page, size, 'vista-baja', [
      { when: 'true', key: U },
      hitShot('punchR', '1', I, s0.swings),
      hitShot('kickLow', '2', I, s0.swings + 1),
      hitShot('kickHigh', '3', null, s0.swings + 2),
      { when: "fi.st==='ko'&&fi.lay.t>=1.2", late: "fi.st==='up'||(fi.st!=='ko'&&!pl.move&&pl.grace<=0)", shot: '4' },
    ].map((w) => ({ ...w, dist: 5.5, lookY: 1.0, camDY: 0.6 })), 240000);
    check(size, 'vista baja: el combo U I I conecta y lo tumba', lv.stats.hits - s0.hits === 3 && lv.stats.kos - s0.kos === 1, `golpes ${lv.stats.hits - s0.hits}, tumbados ${lv.stats.kos - s0.kos}`);
    await shot(page, `${out}/${size}-vista-baja-tumbado.png`);
    await page.evaluate(() => window.__gye.setView(false));
    await until(page, () => window.__gye.lowView < 0.01, 120000);

    // con las teclas en pantalla (K las muestra u oculta): la fila de los golpes
    const help = await page.evaluate(() => document.body.innerText);
    check(size, 'la ayuda de teclas a pie nombra puñete, patada y cubrirse', /puñete/i.test(help) && /cubr/i.test(help));
    // manejando no hay golpes ni botones
    const car = await page.evaluate(() => { const g = window.__gye, p = g.player; let best = null, bd = 1e9; for (const c of g.traffic.cars || []) { const d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z); if (d < bd) { bd = d; best = c; } } return best ? bd : null; });
    check(size, 'carro más cercano (informativo)', true, car == null ? 'ninguno' : `${car.toFixed(0)} m`);
  }
  // caminar después de pelear: no queda trabado
  await page.evaluate(() => { const g = window.__gye; if (window.__foe && window.__foe.fi) g.fight.dropFi(window.__foe); g.fight.resetPlayer(); g.player.fightLayer().cut(); });
  if (!phone) {
    await page.keyboard.down('KeyW');
    const walks = await until(page, () => window.__gye.player.speed > 3, 60000);
    await page.keyboard.up('KeyW');
    check(size, 'después de pelear camina normal', walks);
  }
  const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / 3); }; requestAnimationFrame(f); }));
  check(size, 'cuadros por segundo (informativo, sin GPU)', true, fps.toFixed(1));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

let crashed = null;
try {
  if (solo !== 'tel') await play('computadora', { width: 1280, height: 800 }, false);
  if (solo !== 'pc') await play('telefono', { width: 390, height: 844 }, true);
} catch (e) { crashed = e; check('prueba', 'la prueba terminó', false, String(e).split('\n')[0]); }
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (crashed) console.error(crashed);
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
