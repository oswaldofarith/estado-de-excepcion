// La gente apoyada en el piso, en un Chromium sin pantalla (computadora y teléfono), antes y después: Pelado Sambo y su amigo
// noqueados al borde de la calle (la captura de Oswaldo), y en la vereda del centro gente parada, caminando, atravesada en el
// bordillo, noqueada, atropellada y sentada. Se mide cada punto de cada cuerpo contra el piso dibujado, y cuánto tarda.
// Uso: BASE=http://localhost:4173/ ANTES=http://localhost:4174/ node pipeline/shots-piso.mjs capturas [pc|tel]
import { chromium } from 'playwright';
import fs from 'node:fs';
import { inPage } from './piso-pagina.mjs';

const out = process.argv[2] || 'capturas', solo = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const BASES = [['antes', process.env.ANTES], ['despues', process.env.BASE || 'http://localhost:4173/']].filter((b) => b[1]);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const shot = async (page, name) => { try { await page.screenshot({ path: `${out}/${name}.png`, timeout: 90000 }); } catch (e) { console.log('sin captura', name, String(e).split('\n')[0]); } };
const guarda = (name, u) => fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));

for (const size of ['pc', 'tel']) {
  if (solo && solo !== size) continue;
  const tel = size === 'tel', R = {};
  for (const [cual, base] of BASES) {
    const T = `${size} ${cual}`, nuevo = cual === 'despues';
    const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
    const errors = [], res = (R[cual] = {});
    const abre = async (q) => {
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(base + q, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      if (tel) await page.tap('#play'); else await page.click('#play');
      await page.waitForTimeout(2500);
      await page.evaluate(inPage);
      return page;
    };
    const foto = async (page, name, ...a) => { try { guarda(`${size}-${name}-${cual}`, await page.evaluate((a) => window.__foto(...a), a)); } catch (e) { check(T, `foto ${name}`, false, String(e).split('\n')[0]); } };

    // ---------- en la vereda, de día ----------
    let page = await abre('?hora=16');
    await waitFor(page, () => window.__gye.world.pending === 0 && window.__gye.traffic.peds.length > 8, 60000);
    await page.evaluate(() => window.__rapido(true));
    await page.waitForTimeout(6000);
    const B = await page.evaluate(() => window.__bordillo());
    if (check(T, 'hay un bordillo despejado cerca', !!B, JSON.stringify(B) + (await page.evaluate(() => window.__por)))) {
      await page.evaluate((B) => { const P = window.__gye.player; P.pos.x = B.x - Math.cos(B.a) * 6; P.pos.z = B.z - Math.sin(B.a) * 6; P.heading = B.a; }, B);
      await page.waitForTimeout(1500);
      check(T, 'seis personas en sus puestos', await page.evaluate((B) => window.__reparte(B), B) === 6);
      await page.waitForTimeout(5000);
      res.fijos = await page.evaluate(() => window.__fijos.map(([n, p]) => [n, ...window.__mideFigura(p.h)]));
      for (const [n, hu, br, fl] of res.fijos) { const t = `se hunde ${hu} cm (brazos ${br}), flota ${fl} cm`; if (nuevo) check(T, n, hu < 7.6 && br < 9.6 && fl < 8, t); else console.log(`     [${T}] ${n}: ${t}`); }
      const v = B.a + Math.PI, ux = -Math.sin(B.a), uz = Math.cos(B.a), en = (t, s = 0.4) => [B.x + ux * t + Math.cos(B.a) * s, B.z + uz * t + Math.sin(B.a) * s];
      await foto(page, 'vereda', ...en(0.3), v, 8.5, 3.2, 0.6, 44, 1400, 700);
      await foto(page, 'vereda-pies', ...en(-2.4), v + 0.25, 3.4, 0.75, 0.35, 42, 1200, 700);
      await foto(page, 'vereda-caidos', ...en(1.7), v - 0.2, 4.6, 2.1, 0.2, 44, 1200, 700);
      await foto(page, 'vereda-sentado', ...en(4.2, 1), v, 3.4, 1.2, 0.5, 44, 900, 700);
      await page.evaluate(() => { window.__rapido(false); }); await page.waitForTimeout(3500); await shot(page, `${size}-juego-vereda-${cual}`); await page.evaluate(() => window.__rapido(true));
      await page.evaluate(() => { for (const [, p] of window.__fijos) { p.h.fx = null; p.h.act = null; p.__fijo = null; } });
      await page.evaluate((B) => { const g = window.__gye, cr = g.traffic.crowd, S = g.suelo, out = (window.__reg = []); let n = 0, last = performance.now(); window.__n = 0;
        const f = (t) => { n++; window.__n = n; const dt = t - last; last = t;
          for (const h of cr.owners) { if (!h || h.m3 || !h.lp || h.seatY != null || Math.hypot(h.lp[0] - B.x, h.lp[2] - B.z) > 9) continue; const m = window.__mideFigura(h); if (m[0] > 5) { const A = h.an || {}, y = h.lp[1], p = g.traffic.peds.find((q) => q.h === h) || {}; if (out.length < 400) out.push(['f' + n, Math.round(dt), 'i' + h.i, m.join('/'), 'lp', [...h.lp].map((v) => v.toFixed(3)).join(','), 'piso', window.__piso(h.lp[0], h.lp[2]).toFixed(3), 'suelo', S.heightAt(h.lp[0], h.lp[2]).toFixed(3), h.look.kind, 'esc', h.look.scale.toFixed(2), 'wide', h.look.wide, 'st', p.state, 'fi', p.fi ? p.fi.st : '-', 'modo', A.modo, 'py', (A.py ?? 9).toFixed(3), 'pf', (A.pf || []).map((q) => q.toFixed(3)).join(','), 'pd', (A.pd || []).map((q) => q.toFixed(2)).join(','), 'V', (A.pv || []).map((q) => [q[5].toFixed(3), q[7] ? 'a' : 's', (cr.t - q[6]).toFixed(2), q[0].toFixed(2), q[1].toFixed(2), q[2].toFixed(2), q[3].toFixed(2)].join(';')).join(' '), 'mv', (A.mv ?? 0).toFixed(2), 'ct', cr.t.toFixed(2)].join(' ')); } }
          if (n < 3000) requestAnimationFrame(f); }; requestAnimationFrame(f); }, B);
      // la gente de verdad que pasa, un rato
      const all = { n: 0, hunde: 0, flota: 0, malos: new Set(), modelos: [] };
      for (let k = 0; k < 14; k++) { await page.waitForTimeout(700); const o = await page.evaluate((B) => window.__todos(B.x, B.z), B); all.n += o.n; all.hunde = Math.max(all.hunde, o.hunde); all.flota = Math.max(all.flota, o.flota); o.malos.forEach((m) => all.malos.add(m)); all.modelos = o.modelos; }
      const t = `${all.n} medidas, se hunde ${all.hunde} cm, flota ${all.flota} cm · ${all.modelos.join(' · ')} ${[...all.malos].slice(0, 6).join(' | ')}`;
      const rg = await page.evaluate(() => [window.__n, window.__reg]); console.log('REG', T, 'cuadros', rg[0], 'malos', rg[1].length); for (const l of rg[1].slice(0, 60)) console.log('REG  ', l); console.log(t); process.exit(0);
      if (nuevo) check(T, 'la gente que pasa pisa la vereda y la calle', all.n > 20 && all.hunde < 9.5 && all.flota < 16, t); else console.log(`     [${T}] la gente que pasa: ${t}`);
      res.costo = await page.evaluate(() => window.__costo(9000));
      console.log(`     [${T}] cuánto tarda la gente: ${JSON.stringify(res.costo)}`);
    }
    await page.close();

    // ---------- de noche, Pelado Sambo y su amigo ----------
    page = await abre('?hora=16&mision=cafivas');
    check(T, 'llega el mensaje de Cafiva Baby', await waitFor(page, () => window.__gye.phone.threads.some((t) => t.who === 'baby' && t.offer), 60000));
    if (tel) await page.tap('#btn-phone'); else await page.keyboard.press('KeyP');
    await waitFor(page, () => window.__gye.phone.isOpen, 5000);
    await page.waitForTimeout(1200);
    if (tel) await page.tap('#phone [data-chat="baby"]'); else await page.keyboard.press('Enter');
    await waitFor(page, () => document.querySelectorAll('#phone .ph-reply').length > 0, 8000);
    await page.waitForTimeout(800);
    if (tel) await page.tap('#phone [data-reply="0"]'); else await page.keyboard.press('Enter');
    check(T, 'empieza la misión', await waitFor(page, () => { const a = window.__gye.missions.active; return a && a.m.id === 'cafivas'; }, 120000));
    const salta = async () => { for (let k = 0; k < 12 && await page.evaluate(() => window.__gye.missions.vin.isOpen); k++) { if (tel) await page.tap('#vin .vin-salta').catch(() => {}); else await page.keyboard.press('Escape'); await page.waitForTimeout(500); } };
    await page.evaluate(() => { const g = window.__gye, p = g.missions.places.sa, P = g.player; P.pos.x = p.x + 6; P.pos.z = p.z - 48; P.heading = Math.PI / 2; });
    await waitFor(page, () => window.__gye.world.pending === 0, 60000);
    await waitFor(page, () => { const C = window.__gye.missions.caf, o = C.g.get('amigo'), q = C.g.get('pelado'); return !!(o && o.h && o.h.m3 && q && q.h && q.h.m3); }, 60000);
    await page.evaluate(() => { window.__rapido(true); window.__gye.missions.marks.hide(); });
    await page.waitForTimeout(3000);
    const ver = (n, o, tope = 9.5, flota = 14) => { const t = `${o.n} personas, se hunde ${o.hunde} cm, flota ${o.flota} cm · ${o.modelos.join(' · ')} ${o.malos.slice(0, 14).join(' | ')}`; if (nuevo) check(T, n, o.hunde < tope && o.flota < flota && o.modelos.every((m) => parseFloat(m.split(': ')[1]) < 9.5), t); else console.log(`     [${T}] ${n}: ${t}`); };
    await page.evaluate(() => { const g = window.__gye, p = g.missions.places.sa, P = g.player; P.pos.x = p.x + 4; P.pos.z = p.z - 15; }); await page.waitForTimeout(2500); // cerca, como quien llega a pie
    ver('afuera de SA, todos en el piso', await page.evaluate(() => { const C = window.__gye.missions.caf, o = C.g.get('pelado').h.lp; return window.__todos(o[0], o[2]); }));
    { const o = await page.evaluate(() => { const o = window.__gye.missions.caf.g.get('pelado').h.lp; return [o[0], o[2], o[3]]; }); await foto(page, 'afuera', o[0], o[1], o[2] + 0.5, 7, 1.9, 0.9, 44, 1200, 800); }
    { const j = await page.evaluate(() => { const C = window.__gye.missions.caf, D = [2007, -5783.6], a = (3.5 * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return ['pelado', 'amigo', 'amigo2'].filter((k) => { const o = C.g.get(k).h.lp, x = o[0] - D[0], z = o[2] - D[1], S = x * c + z * s, T = -x * s + z * c; return S > 13.6 && S < 23.8 && T > 2 && T < 9.6; }); }); // la jardinera de Del Portal
      if (nuevo) check(T, 'nadie espera metido en la jardinera', j.length === 0, j.join(', ')); else console.log(`     [${T}] metidos en la jardinera: ${j.join(', ') || 'nadie'}`); }
    await page.evaluate(() => window.__bronca()); await page.waitForTimeout(400); await salta();
    check(T, 'empieza el duelo', await waitFor(page, () => window.__gye.fight.duel, 20000));
    await page.waitForTimeout(1500);
    ver('el ruedo, saltando', await page.evaluate(() => { const D = window.__gye.fight.duel.p.pos; return window.__todos(D.x, D.z); }), 9.5, 40);
    let r = await page.evaluate(() => window.__gana(150000)); await salta();
    if (nuevo) check(T, 'Pelado pelea y cae sobre el piso', r.ok && r.hunde < 13 && r.flota < 20, JSON.stringify(r)); else console.log(`     [${T}] Pelado en la pelea: ${JSON.stringify(r)}`);
    await waitFor(page, () => { const D = window.__gye.fight.duel; return D && D.max === 8; }, 20000);
    r = await page.evaluate(() => window.__gana(180000)); await salta();
    if (nuevo) check(T, 'su amigo pelea y cae sobre el piso', r.ok && r.hunde < 13 && r.flota < 20, JSON.stringify(r)); else console.log(`     [${T}] su amigo en la pelea: ${JSON.stringify(r)}`);
    check(T, 'los dos noqueados quedan al borde', await waitFor(page, () => { const g = window.__gye; return g.player.vehicle && g.missions.caf.men.amigo && g.missions.caf.men.pelado; }, 20000));
    await page.waitForTimeout(2500);
    res.ko = await page.evaluate(() => ['pelado', 'amigo'].map((k) => [k, ...window.__mideFigura(window.__gye.missions.caf.men[k].h)]));
    for (const [n, hu, , fl] of res.ko) { const t = `se hunde ${hu} cm, flota ${fl} cm`; if (nuevo) check(T, n + ' noqueado, sobre el piso', hu < 7.6 && fl < 3, t); else console.log(`     [${T}] ${n} noqueado: ${t}`); }
    const L = await page.evaluate(() => { const m = window.__gye.missions.caf.men, a = m.pelado.pos, b = m.amigo.pos; return { a: [a.x, a.z], b: [b.x, b.z], c: [(a.x + b.x) / 2, (a.z + b.z) / 2] }; });
    { const b = await page.evaluate(() => { const D = window.__gye.missions.caf.men.pelado.pos; return window.__barrido(D.x + 5, D.z, 10, 0.77); }), t = `${b.malos.length} de ${b.n} puntos mal: ${b.malos.slice(0, 8).join(' | ')}`; // (alguno suelto queda en la punta de un parterre)
      if (nuevo) check(T, 'la esquina, punto por punto', b.n > 400 && b.malos.length <= b.n * 0.005, t); else console.log(`     [${T}] la esquina, punto por punto: ${t}`); }
    ver('los demás alrededor', await page.evaluate((L) => window.__todos(L.c[0], L.c[1]), L));
    // la escena de la captura de Oswaldo, desde los cuatro lados
    for (const [k, a] of [0.5, 2.1, 3.7, 5.2].entries()) await foto(page, 'noqueados-' + (k + 1), ...L.c, a, 7.5, 3.4, 0.3, 46, 1200, 750);
    // de mañana, para verlos bien
    await page.evaluate(() => { const d = window.__gye.daynight; d.hour = 9; d.apply(); }); await page.waitForTimeout(900);
    for (const [n, p] of [['pelado', L.a], ['amigo', L.b]]) for (const a of [0.4, 3.5]) await foto(page, `${n}-dia-${a < 1 ? 1 : 2}`, ...p, a, 4.6, 1.8, 0.15, 44, 1100, 700, true);
    await foto(page, 'noqueados-dia', ...L.c, 0.4, 7, 2.6, 0.2, 44, 1200, 750, true);
    check(T, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  if (R.antes && R.despues && R.antes.costo && R.despues.costo) {
    const a = R.antes.costo, d = R.despues.costo;
    check(size, 'posar a la gente cuesta casi lo mismo', d.porCuadro - a.porCuadro < 0.15, `por persona ${a.porPersona} → ${d.porPersona} µs, por cuadro ${a.porCuadro} → ${d.porCuadro} ms`);
  }
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
