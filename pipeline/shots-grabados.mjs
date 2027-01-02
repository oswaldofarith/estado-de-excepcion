// Los sonidos y músicas grabados (src/sonidos.js) en un Chromium sin pantalla: que el navegador los decodifique, que suenen
// donde toca y que su volumen vaya parejo con el sonido fabricado que reemplazan, la radio y la calle.
// El nivel se mide con un medidor dentro del hilo del audio, así que no importa lo lento que dibuje el juego.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-grabados.mjs capturas [pc|tel]
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const results = []; let fails = 0;
const check = (size, name, ok, extra = '') => { results.push(`${ok ? 'ok   ' : 'FALLA'} [${size}] ${name} ${extra}`); if (!ok) fails++; console.log(results[results.length - 1]); };
const note = (size, name, extra) => { results.push(`nota  [${size}] ${name} ${extra}`); console.log(results[results.length - 1]); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// window.__mide(nodo, segundos, al empezar): { rms, pico, max (el cuarto de segundo más fuerte), dB }
const medidor = (page) => page.evaluate(async () => {
  const ctx = window.__gye.sound.ctx;
  const code = `registerProcessor('medidor', class extends AudioWorkletProcessor { constructor() { super(); this.q = 0; this.n = 0; this.p = 0; }
    process(i) { const a = i[0]; for (const c of a) for (let k = 0; k < c.length; k++) { this.q += c[k] * c[k] / a.length; const x = Math.abs(c[k]); if (x > this.p) this.p = x; }
      this.n += 128; if (this.n >= sampleRate / 20) { this.port.postMessage([this.q / this.n, this.p]); this.q = this.n = this.p = 0; } return true; } })`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  window.__mide = async (nodo, secs, fn) => {
    const w = new AudioWorkletNode(ctx, 'medidor', { numberOfOutputs: 1 }), l = [], mudo = ctx.createGain(); mudo.gain.value = 0;
    w.port.onmessage = (e) => l.push(e.data); nodo.connect(w); w.connect(mudo).connect(ctx.destination);
    await new Promise((r) => setTimeout(r, 60)); l.length = 0; if (fn) fn();
    const t0 = performance.now(); while (l.length < secs * 20 && performance.now() - t0 < secs * 4000 + 4000) await new Promise((r) => setTimeout(r, 30));
    nodo.disconnect(w); w.disconnect();
    const v = l.slice(0, Math.round(secs * 20)), db = (x) => +(10 * Math.log10(x + 1e-9)).toFixed(1);
    let max = 0; for (let i = 0; i + 5 <= v.length; i++) max = Math.max(max, v.slice(i, i + 5).reduce((q, x) => q + x[0], 0) / 5);
    return { rms: db(v.reduce((q, x) => q + x[0], 0) / Math.max(1, v.length)), max: db(max), pico: +Math.max(0, ...v.map((x) => x[1])).toFixed(2) };
  };
});

async function run(size, phone) {
  const c = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 960, height: 600 } });
  const page = await c.newPage(), errors = [], bajados = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (q) => { const k = /sonidos\/(.+)\.mp3/.exec(q.url()); if (k) bajados.push(k[1]); });
  await page.goto(base + '?hora=1&lluvia=no', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  check(size, 'antes de empezar a jugar no se baja ningún sonido', bajados.length === 0, bajados.join());
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), 8000);
  await waitFor(page, () => window.__gye.sound.ctx && window.__gye.sound.ctx.state === 'running', 20000);
  await medidor(page);

  // la calle sola, como referencia
  const calle = await page.evaluate(() => window.__mide(window.__gye.sound.out, 8));
  note(size, 'la calle sola, a la 1 de la mañana', JSON.stringify(calle));

  // ---------- efectos: cada uno grabado y fabricado, con lo demás callado ----------
  const ef = await page.evaluate(async () => {
    const g = window.__gye, s = g.sound, F = g.fight, res = {}, espera = (ms) => new Promise((r) => setTimeout(r, ms));
    const real = s.grabada, upd = s.update, amb = s.ambOut.gain.value;
    s.update = () => {}; s.ambOut.disconnect(); // que solo se oiga lo que se mide
    for (const n of [s.road, s.wind, s.spray, s.roof, s.skid]) if (n && n.g) { n.g.gain.cancelScheduledValues(0); n.g.gain.value = 0; }
    for (const [b, k] of [['carro', 'choque1'], ['explosion', 'cerca'], ['golpes', 'puno'], ['gente', 'uuh']]) { const t0 = performance.now(); while (!s.grabada(b, k, { vol: 0 }) && performance.now() - t0 < 30000) await espera(150); }
    await espera(4800);
    const dos = async (k, secs, fn, veces = 3) => {
      const m = async () => { const l = []; for (let i = 0; i < veces; i++) { l.push(await window.__mide(s.fx, secs, fn)); await espera(200); } return { max: +(l.reduce((q, x) => q + x.max, 0) / veces).toFixed(1), pico: Math.max(...l.map((x) => x.pico)) }; };
      s.choqueT = -9; const a = await m(); s.grabada = () => null; const b = await m(); s.grabada = real; res[k] = { grabado: a, fabricado: b };
    };
    for (const f of [5, 10, 20]) await dos('choque ' + f, f > 13 ? 3.6 : 1.8, () => { s.choqueT = -9; if (!s.choque(f)) s.thud(f); });
    await dos('explosión a 10 m', 4.8, () => s.boom(10), 2);
    await dos('explosión a 250 m', 5.2, () => s.boom(250), 2);
    const suave = { dmg: 1, hit: 0.2 }, duro = { dmg: 2, hit: 0.3 };
    await dos('puñete', 0.5, () => F.sfx('hit', suave), 6);
    await dos('puñete fuerte', 0.5, () => F.sfx('hit', duro), 6);
    await dos('bloqueo', 0.5, () => F.sfx('block', suave), 4);
    await dos('golpe al aire', 0.5, () => F.sfx('swing', suave), 4);
    await dos('caída', 1.4, () => F.sfx('caida'), 3);
    // la frenada: la grabada contra la fabricada a la misma fuerza
    s.frenazo(0.8, 8, 0, false); await espera(500); const fr = await window.__mide(s.fx, 2);
    const fin = s.chirrido; fin.src.stop(); s.chirrido = null;
    s.skid.g.gain.value = 0.8 * 0.22; await espera(200); const sk = await window.__mide(s.fx, 2); s.skid.g.gain.value = 0;
    res.frenada = { grabado: fr, fabricado: sk };
    s.ambOut.connect(s.master); s.ambOut.gain.value = amb; s.update = upd;
    return res;
  });
  for (const k in ef) { const a = ef[k].grabado, b = ef[k].fabricado; check(size, `${k}: grabado`, a.max > -50 && a.pico < 1.6 && a.max - b.max > -4 && a.max < (k.startsWith('explosión a 10') ? -4 : -11), `${a.max} dB (pico ${a.pico}) · fabricado ${b.max} dB (pico ${b.pico})`); }

  // ---------- músicas: niveles de la de pelea, persecución y fondo, y de la gente ----------
  const mu = await page.evaluate(async () => {
    const g = window.__gye, s = g.sound, M = g.missions.musica, res = {}, espera = (ms) => new Promise((r) => setTimeout(r, ms));
    const hasta = async (f, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (f()) return true; await espera(60); } return false; };
    const upd = M.update; let env = {}, ant = performance.now();
    M.update = () => {}; // manda la prueba, con su propio reloj: con WebGL por software el juego va en cámara lenta
    const iv = setInterval(() => { const t = performance.now(); upd.call(M, (t - ant) / 1000, { hour: 12, ocupado: true, ...env }); ant = t; }, 60);
    for (const [k, e, tema] of [['pelea', { pelea: true }, 'combate'], ['persecución', { nivel: 2, perdido: 0 }, 'persecucion']]) {
      env = e; const ok = await hasta(() => M.tema === tema && M.s && M.s.src, 30000); await espera(1500);
      res[k] = { ok, ...(await window.__mide(s.musBus, 12)) }; env = {}; await hasta(() => !M.tema, 60000); await espera(1000);
    }
    for (const [k, hour] of [['fondo de día', 12], ['fondo de tarde', 18], ['fondo de noche', 23]]) {
      M.fondoT = 1; M.f = null; env = { ocupado: false, hour }; const ok = await hasta(() => M.f, 60000); await espera(500);
      res[k] = { ok, cual: M.f && M.f.cual, ...(await window.__mide(s.musBus, 20)) };
      if (M.f) { M.suelta(M.f, 0.1); M.f = null; } env = {}; await espera(1200);
    }
    // la radio del carro, para comparar
    const r = g.radio, ru = r.update, v = { t: { max: 40 }, pos: g.player.pos, absSpeed: 0 }; r.update = () => {};
    let a2 = performance.now(); const ir = setInterval(() => { const t = performance.now(); ru.call(r, (t - a2) / 1000, { vehicle: v, muted: false }); a2 = t; }, 60);
    await espera(1000); if (r.idx < 0) r.next ? r.next() : r.cycle && r.cycle(); await espera(6000);
    res.radio = { ok: true, idx: r.idx, ...(await window.__mide(s.radioBus, 20)) }; // (con locutor: la música va por ratos)
    env = { pelea: true }; await espera(3000); res['radio durante la pelea'] = { ok: true, callada: r.callada, ...(await window.__mide(s.radioBus, 3)) }; env = {};
    clearInterval(ir); r.update = ru; await hasta(() => !M.tema, 20000);
    clearInterval(iv); M.update = upd;
    const A = g.algarabia, au = A.update; A.update = () => {}; s.ambOut.disconnect(); const am = s.ctx.createGain(); const real = s.amb; s.amb = am;
    A.fondo(0.42); await espera(2500); res['gente alrededor'] = { ok: !!A.f, ...(await window.__mide(am, 6)) };
    for (const c of ['uuh', 'grito', 'panico']) res['gente: ' + c] = { ok: true, ...(await window.__mide(am, 3, () => s.grabada('gente', c, { vol: c === 'grito' ? 0.95 : c === 'uuh' ? 0.75 : 0.6, bus: am }))) };
    A.f.src.stop(); A.f = null; s.amb = real; s.ambOut.connect(s.master); A.update = au;
    return res;
  });
  for (const k in mu) { if (/radio/.test(k)) note(size, k, JSON.stringify(mu[k])); else check(size, k, mu[k].ok && mu[k].rms > -60 && mu[k].pico < 1.3, JSON.stringify(mu[k])); }

  // ---------- la discoteca: la grabada contra la fabricada, en la calle de afuera, con sus luces ----------
  const di = await page.evaluate(async () => {
    const g = window.__gye, s = g.sound, C = s.ambiente.club, p = g.player, res = {}, espera = (ms) => new Promise((r) => setTimeout(r, ms));
    const hasta = async (f, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (f()) return true; await espera(60); } return false; };
    const va = (x, z) => { if (p.vehicle) { p.vehicle.pos.x = x; p.vehicle.pos.z = z; } p.pos.x = x; p.pos.z = z; };
    va(2031.2, -5768.6);
    const cu = C.update; let en = null, t1 = performance.now(); C.update = (dt, e) => { en = e; };
    const ic = setInterval(() => { const t = performance.now(); if (en) cu.call(C, (t - t1) / 1000, en); t1 = t; }, 60);
    for (const st of ['electro', 'dembow']) {
      await hasta(() => C.s, 60000); C.stop(); await hasta(() => C.s, 30000);
      // el estilo lo sortea al empezar: se vuelve a empezar hasta que salga el que toca
      for (let i = 0; i < 20 && C.s && C.s.style !== st; i++) { C.stop(); await hasta(() => C.s, 20000); }
      const S = C.s, ok = await hasta(() => S.rec, 30000); await espera(2500);
      const club = S.club; let luz = 0; const iv = setInterval(() => { luz = Math.max(luz, club.pulse ? club.pulse() : 0); }, 15);
      res[st] = { ok, estilo: S.style, grabado: await window.__mide(S.inp, 20), luz: 0, cerca: +(S.near || 0).toFixed(2), ganancia: +S.g.gain.value.toFixed(3) };
      clearInterval(iv); res[st].luz = +luz.toFixed(2);
      const gr = C.graba; C.graba = () => false; C.stop(); await hasta(() => C.s, 20000);
      for (let i = 0; i < 20 && C.s && C.s.style !== st; i++) { C.stop(); await hasta(() => C.s, 20000); }
      await espera(1500); res[st].fabricado = await window.__mide(C.s.inp, 15); delete C.graba; if (C.graba !== gr) C.graba = gr;
    }
    clearInterval(ic); C.update = cu; return res;
  });
  for (const k in di) check(size, `discoteca ${k}: suena la grabada, con luces`, di[k].ok && di[k].luz > 0.3 && Math.abs(di[k].grabado.rms - di[k].fabricado.rms) < 5, JSON.stringify(di[k]));
  note(size, 'lo que bajó', bajados.join(' '));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await c.close();
}
const cual = process.argv[3];
if (cual !== 'tel') await run('pc', false);
if (cual === 'tel' || cual === 'todo') await run('tel', true);
fs.writeFileSync(`${out}/grabados-${cual || 'pc'}.txt`, results.join('\n') + `\n\n${fails ? fails + ' fallas' : 'todo bien'}\n`);
await browser.close();
process.exit(fails ? 1 : 0);
