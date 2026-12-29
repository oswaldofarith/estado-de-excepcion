// Prueba de la radio del carro en un Chromium sin pantalla (computadora y teléfono):
// sube al carro, revisa que la radio aparezca y suene, cambia de emisora con R, Q y el botón 📻,
// la apaga, abre el mapa (la radio se calla), silencia con N y se baja (la radio se va).
// Además toca cada emisora sin pantalla (OfflineAudioContext), mide el volumen y guarda 20 s en WAV.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-radio.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => {
  results.push({ size, name, ok, extra });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`);
};
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const radio = (page) => page.evaluate(() => {
  const r = window.__gye.radio, box = document.getElementById('radio');
  return { on: r.on, idx: r.idx, st: document.getElementById('radio-st').textContent, now: document.getElementById('radio-now').textContent,
    shown: !box.classList.contains('hidden'), btn: !document.getElementById('btn-radio').classList.contains('hidden'),
    ctx: window.__gye.sound.ctx && window.__gye.sound.ctx.state, ahead: r.ses && r.ctx ? +(r.ses.next - r.ctx.currentTime).toFixed(2) : null,
    talk: !!(r.talk && !r.talk.done), voices: r.voices.length, out: r.out ? +r.out.gain.value.toFixed(2) : null };
});
// la caja de la radio no debe tapar el minimapa ni salirse de la pantalla
const layout = (page) => page.evaluate(() => {
  const a = document.getElementById('radio').getBoundingClientRect(), m = document.getElementById('minimap').getBoundingClientRect();
  const overlap = !(a.right <= m.left || a.left >= m.right || a.bottom <= m.top || a.top >= m.bottom);
  return { overlap, inside: a.left >= 0 && a.right <= innerWidth && a.bottom <= innerHeight, box: [a.left, a.top, a.right, a.bottom].map(Math.round) };
});

// ---------- computadora ----------
{
  const size = 'pc';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=17', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Enter');
  await waitFor(page, () => document.getElementById('start').classList.contains('hidden'), 5000);
  await page.waitForTimeout(3000);
  let r = await radio(page);
  check(size, 'a pie no hay radio', !r.shown && !r.btn && !r.on);
  await page.keyboard.press('KeyR');
  check(size, 'R a pie avisa que la radio es del carro', await waitFor(page, () => /radio suena dentro/.test(document.getElementById('hint').textContent), 8000));
  await page.keyboard.press('Space');
  const inCar = await waitFor(page, () => !!window.__gye.player.vehicle, 200000);
  check(size, 'sube al carro', inCar);
  await waitFor(page, () => window.__gye.radio.on && !document.getElementById('radio').classList.contains('hidden'), 8000);
  await page.waitForTimeout(1500);
  r = await radio(page);
  check(size, 'en el carro aparece la radio y el botón 📻', r.shown && r.btn, `${r.st} · ${r.now}`);
  check(size, 'el audio está corriendo', r.ctx === 'running', r.ctx);
  if (r.idx >= 0) {
    // con WebGL por software un cuadro puede tardar segundos; se mide varias veces y se anota el cuadro más lento
    let best = r.ahead, gap = 0;
    for (let k = 0; k < 8 && !(best > 0); k++) {
      await page.waitForTimeout(500);
      const m = await page.evaluate(() => { const R = window.__gye.radio; return { a: R.ses && R.ctx ? R.ses.next - R.ctx.currentTime : null, g: R.gap || 0 }; });
      if (m.a !== null && (best === null || m.a > best)) best = +m.a.toFixed(2);
      gap = Math.max(gap, m.g);
    }
    check(size, 'la emisora va programando música por delante', best !== null && (best > 0 || gap > 2.5) && best < 3, `adelanto ${best} s · cuadro más lento ${gap.toFixed(2)} s`);
  }
  check(size, 'ayuda de teclas muestra R Q', /cambiar emisora/.test(await page.innerText('#keys')));
  console.log('voces en español en este navegador:', r.voices);
  const lay = await layout(page);
  check(size, 'la radio no tapa el minimapa y cabe en la pantalla', !lay.overlap && lay.inside, JSON.stringify(lay.box));
  await page.screenshot({ path: `${out}/pc-radio.png` });
  // R recorre las cinco emisoras y la radio apagada
  const seen = new Set([r.idx]);
  for (let k = 0; k < 6; k++) {
    const was = (await radio(page)).idx;
    await page.keyboard.press('KeyR');
    await waitFor(page, (w) => window.__gye.radio.idx !== w, 8000, was);
    await page.waitForTimeout(300);
    const s = await radio(page);
    seen.add(s.idx);
    if (s.idx === 4) await page.screenshot({ path: `${out}/pc-radio-am.png` });
    if (s.idx === -1) check(size, 'después de la última emisora viene radio apagada', /apagada/.test(s.now), s.now);
  }
  check(size, 'R pasa por las 5 emisoras y apagada', seen.size === 6, [...seen].join(','));
  const before = (await radio(page)).idx;
  await page.keyboard.press('KeyQ');
  await waitFor(page, (w) => window.__gye.radio.idx !== w, 8000, before);
  const after = (await radio(page)).idx;
  check(size, 'Q vuelve a la anterior', after === (before === -1 ? 4 : before === 0 ? -1 : before - 1), `${before} → ${after}`);
  // tocar el nombre de la emisora también cambia
  await page.click('#radio');
  check(size, 'clic en el nombre cambia de emisora', await waitFor(page, (w) => window.__gye.radio.idx !== w, 8000, after));
  // mapa abierto: el audio se congela
  await page.keyboard.press('KeyM');
  const susp = await waitFor(page, () => window.__gye.cityMap.isOpen && window.__gye.sound.ctx.state === 'suspended', 10000);
  check(size, 'con el mapa abierto la radio se calla', susp && !(await radio(page)).talk);
  await page.keyboard.press('KeyM');
  check(size, 'al cerrar el mapa vuelve a sonar', await waitFor(page, () => !window.__gye.cityMap.isOpen && window.__gye.sound.ctx.state === 'running', 10000));
  // N silencia
  await page.keyboard.press('KeyN');
  check(size, 'N silencia también la radio', await waitFor(page, () => window.__gye.radio.muted, 5000));
  await page.keyboard.press('KeyN');
  // bajarse: la radio se va
  await waitFor(page, () => (window.__gye.player.stoppedT || 0) > 0.5, 30000);
  await page.keyboard.press('KeyE');
  await waitFor(page, () => !window.__gye.player.vehicle, 5000);
  await page.waitForTimeout(1200);
  r = await radio(page);
  check(size, 'al bajarte la radio se apaga y se oculta', !r.on && !r.shown && !r.btn && r.out < 0.1, `salida ${r.out}`);
  // volver a subir: el mismo carro conserva su emisora
  const kept = await page.evaluate(() => window.__gye.player.near && window.__gye.player.near.radio);
  // mientras termina de bajarse la tecla no hace nada: se insiste, como haría cualquiera
  for (let n = 0; n < 20 && !(await waitFor(page, () => { const p = window.__gye.player; return !!p.vehicle || !!p.entering; }, 4000)); n++) await page.keyboard.press('KeyE');
  await waitFor(page, () => !!window.__gye.player.vehicle && window.__gye.radio.on, 200000);
  await page.waitForTimeout(600);
  check(size, 'el carro conserva su emisora', (await radio(page)).idx === kept, `emisora ${kept} · ` + JSON.stringify(await page.evaluate(() => { const g = window.__gye; return { arriba: !!g.player.vehicle, encendida: g.radio.on, emisora: g.radio.idx }; })));

  // ---------- cada emisora sin pantalla ----------
  const secs = 20;
  const levels = await page.evaluate(async (secs) => {
    const { Radio, STATIONS } = window.__gye;
    const res = [];
    for (let i = 0; i < STATIONS.length; i++) {
      const sr = 22050, oc = new OfflineAudioContext(1, sr * secs, sr);
      const r = new Radio(null);
      r.el = {}; r.offline = true;
      r.attach(oc, oc.destination);
      r.on = true; r.out.gain.value = 0.62;
      r.tune(i);
      r.ses.bar = 0; r.ses.mode = r.station.am ? 'talk' : 'song';
      r.schedule(secs);
      const buf = await oc.startRendering();
      const d = buf.getChannelData(0);
      let sum = 0, peak = 0, nan = 0, clip = 0;
      for (const v of d) { if (!Number.isFinite(v)) { nan++; continue; } sum += v * v; const a = Math.abs(v); if (a > peak) peak = a; if (a > 0.99) clip++; }
      // WAV mono de 16 bits
      const bytes = new Uint8Array(44 + d.length * 2), dv = new DataView(bytes.buffer);
      const w = (o, s) => { for (let k = 0; k < s.length; k++) bytes[o + k] = s.charCodeAt(k); };
      w(0, 'RIFF'); dv.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, d.length * 2, true);
      for (let k = 0; k < d.length; k++) dv.setInt16(44 + k * 2, Math.max(-1, Math.min(1, d[k] || 0)) * 32767, true);
      let bin = '';
      for (let k = 0; k < bytes.length; k += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000));
      res.push({ id: STATIONS[i].id, name: STATIONS[i].name, rms: Math.sqrt(sum / d.length), peak, nan, clip, wav: btoa(bin) });
    }
    return res;
  }, secs);
  for (const l of levels) {
    fs.writeFileSync(`${out}/emisora-${l.id}.wav`, Buffer.from(l.wav, 'base64'));
    const db = 20 * Math.log10(l.rms || 1e-9);
    check(size, `emisora ${l.name} suena sin errores`, l.nan === 0 && l.rms > 0.005 && l.clip < 50, `rms ${db.toFixed(1)} dB · pico ${l.peak.toFixed(2)} · recortes ${l.clip}`);
    delete l.wav;
  }
  fs.writeFileSync(`${out}/niveles.json`, JSON.stringify(levels, null, 2));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- teléfono ----------
{
  const size = 'tel';
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?hora=17', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.tap('#play');
  await page.waitForTimeout(3000);
  check(size, 'a pie no sale el botón 📻', !(await radio(page)).btn);
  await page.tap('#btn-enter');
  check(size, 'botón Subir sube al carro', await waitFor(page, () => !!window.__gye.player.vehicle, 200000));
  await waitFor(page, () => window.__gye.radio.on, 5000);
  await page.waitForTimeout(1500);
  let r = await radio(page);
  // en el celular la emisora no sale escrita en pantalla: la radio suena y se cambia con el botón 📻
  const escrita = () => page.evaluate(() => { const b = document.getElementById('radio').getBoundingClientRect(); return b.width > 0 && b.height > 0; });
  check(size, 'en el carro suena la radio y sale el botón 📻', r.on && r.btn, `${r.st} · ${r.now}`);
  check(size, 'la emisora no sale escrita en pantalla', !(await escrita()));
  await page.screenshot({ path: `${out}/tel-radio.png` });
  const i0 = r.idx;
  await page.tap('#btn-radio');
  await waitFor(page, (w) => window.__gye.radio.idx !== w, 8000, i0);
  r = await radio(page);
  check(size, 'el botón 📻 cambia de emisora', r.idx !== i0, `${i0} → ${r.idx} (${r.st})`);
  await page.screenshot({ path: `${out}/tel-radio-cambio.png` });
  // teléfono acostado
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(1200);
  check(size, 'acostado: la emisora tampoco sale escrita', !(await escrita()));
  await page.screenshot({ path: `${out}/tel-acostado-radio.png` });
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

fs.writeFileSync(`${out}/resumen.json`, JSON.stringify({ fails, results }, null, 2));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
