// Prueba en Chromium sin pantalla de Admin → Radio (adminradio.js), en computadora 1440×900 o teléfono 390×844:
// frases y diálogos (agregar, escuchar, editar, borrar), frases del juego calladas, canciones (subir, cambiar el nombre,
// escuchar, mover, borrar; un archivo que no es audio, uno enorme, uno larguísimo, uno dañado y uno mudo), recargar la
// página, bajar el paquete y volver a abrirlo, y subirse al carro: la canción subida suena y sale su nombre.
// El audio de prueba se fabrica con ffmpeg (tonos): no hay ninguna canción grabada.
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-radio-admin.mjs capturas pc|tel
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { unzip } from '../src/radiozip.js';

const out = process.argv[2] || 'capturas', size = process.argv[3] || 'pc', phone = size === 'tel';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const A = fs.mkdtempSync('/tmp/audio-');
const ff = (n, src, ...o) => { execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', src, ...o, path.join(A, n)]); return path.join(A, n); };
const tune = (d, a, b) => `aevalsrc='0.35*sin(2*PI*${a}*t)*(0.6+0.4*sin(2*PI*2*t))+0.2*sin(2*PI*${b}*t)':s=44100:d=${d}`;
const F = {
  mp3: ff('Los Panas del Puerto - Tono de prueba (Official Video).mp3', tune(24, 440, 660), '-ac', '2', '-b:a', '128k'),
  wav: ff('02 - otra_prueba.wav', tune(20, 330, 495)),
  ogg: ff('Tercera.ogg', tune(16, 262, 392), '-ac', '2', '-c:a', 'libvorbis'),
  largo: ff('muy larga.mp3', 'sine=f=300:r=8000:d=800', '-b:a', '16k'),
  mudo: ff('muda.mp3', 'anullsrc=r=22050:d=4', '-b:a', '32k'),
};
fs.writeFileSync((F.txt = path.join(A, 'tarea.pdf')), '%PDF-1.4 esto no es una canción');
fs.writeFileSync((F.falso = path.join(A, 'falsa.mp3')), 'esto tampoco es una canción '.repeat(400));
fs.writeFileSync((F.grande = path.join(A, 'enorme.mp3')), Buffer.alloc(26e6, 1));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const ctx = await browser.newContext({ acceptDownloads: true, ...(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }) });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
// en la computadora se prueba con dos voces en español (de mentira: anotan lo que dicen); en el teléfono, sin ninguna
if (!phone) await page.addInitScript(() => {
  const vs = [{ lang: 'es-EC', name: 'Uno' }, { lang: 'es-MX', name: 'Dos' }], q = [];
  let cur = null;
  window.__dicho = [];
  const next = () => { if (cur || !q.length) return; cur = q.shift(); if (cur.text.trim()) window.__dicho.push([cur.voice && cur.voice.name, cur.text, cur.pitch]); const u = cur; u.tm = setTimeout(() => { cur = null; if (u.onend) u.onend(); next(); }, 500); };
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(t) { this.text = t; } } });
  Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => vs, addEventListener() {}, speak(u) { q.push(u); next(); }, cancel() { q.length = 0; if (cur) { clearTimeout(cur.tm); const u = cur; cur = null; if (u.onerror) u.onerror(); } } } });
});
const waitFor = async (fn, arg, ms = 20000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const ready = () => page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
const shot = async (n, el) => { try { await (el ? page.locator(el).first() : page).screenshot({ path: `${out}/${size}-${n}.png`, timeout: 90000 }); } catch (e) { console.log('sin captura', n, String(e).split('\n')[0]); } };
const tap = async (sel) => { const l = page.locator('#admin ' + sel).first(); await l.scrollIntoViewIfNeeded(); if (phone) await l.tap(); else await l.click(); await page.waitForTimeout(120); };
const msg = () => page.evaluate(() => document.querySelector('.rad-msg').textContent);
const text = (sel) => page.evaluate((s) => [...document.querySelectorAll('#admin ' + s)].map((x) => x.textContent.trim()), sel);
const view = (st) => page.evaluate((s) => { const v = window.__gye.radioPrefs.view(s); return { f: v.f, d: v.d, off: v.off.size, n: v.n, m: v.m, sm: v.sm, songs: v.songs }; }, st);
const wide = () => page.evaluate(() => { const r = document.querySelector('.adm-radio'); return r.scrollWidth <= r.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
const upload = async (...f) => { await page.setInputFiles('#admin [data-files]', f); await waitFor(() => !window.__gye.admin.radio.busy, null, 60000); await page.waitForTimeout(150); return msg(); };

try {
  // ---------- entrar ----------
  await page.goto(base + '?admin=radio&hora=17', { waitUntil: 'load' });
  await ready();
  check('?admin=radio entra directo a la pestaña Radio', await waitFor(() => { const a = window.__gye.admin; return a.isOpen && a.tab === 'rad' && !!document.querySelector('.rad-sts'); }, null, 60000));
  check('están las cinco emisoras y las cuatro secciones', (await text('.rad-sts button')).length === 5 && (await text('.rad-secs button')).length === 4);
  check('no se sale de la pantalla', await wide());
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.adm-tabs button')].map((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  check('las cinco pestañas de Admin se ven enteras', tabs.length === 5 && tabs.every(Boolean));
  await shot('01-frases-vacio');

  // ---------- frases ----------
  await tap('[data-add="f"]');
  check('no agrega una frase vacía', /primero/.test(await msg()) && !(await view('salsa')).f.length);
  const T = '¡Un saludo para la gente de';
  await page.locator('#admin [data-frt]').click();
  await page.keyboard.type(T);
  await tap('[data-hueco="{barrio}"]');
  await page.keyboard.type(', de parte de tu radio!');
  check('el botón mete el hueco en su sitio', (await page.inputValue('#admin [data-frt]')) === T + ' {barrio}, de parte de tu radio!', await page.inputValue('#admin [data-frt]'));
  await tap('[data-try="f"]');
  if (phone) check('sin voz en español lo avisa', /voz en español/.test(await msg()), await msg());
  else check('al escuchar, dice la frase con el hueco lleno', await waitFor(() => window.__dicho.some(([v, t]) => v === 'Uno' && /^¡Un saludo para la gente de [^{]+, de parte de tu radio!$/.test(t))), JSON.stringify(await page.evaluate(() => window.__dicho)));
  await page.waitForTimeout(700);
  await tap('[data-add="f"]');
  check('la frase queda en la lista', (await view('salsa')).f.length === 1 && (await text('.rad-row:not(.game) .txt')).length === 1, await msg());
  await tap('[data-frv="B"]');
  await page.fill('#admin [data-frt]', 'Frase para borrar <b>x</b>');
  await tap('[data-add="f"]');
  let v = await view('salsa');
  check('la segunda va con el otro locutor y el texto no se interpreta', v.f.length === 2 && v.f[1].v === 'B' && await page.evaluate(() => !document.querySelector('.rad-row .txt b')));
  await tap(`[data-edit="${v.f[0].id}"]`);
  await page.fill('#admin [data-frt]', 'Saludo cambiado para {nombre}, son las {hora}.');
  await shot('02-frase-editando');
  await tap('[data-add="f"]');
  v = await view('salsa');
  check('editar cambia la misma frase', v.f.length === 2 && v.f[0].t.startsWith('Saludo cambiado'));
  await tap(`[data-del="f:${v.f[1].id}"]`);
  check('borrar pide confirmar', (await view('salsa')).f.length === 2 && (await text('.sure')).join() === '¿Borrar?');
  await tap(`[data-del="f:${v.f[1].id}"]`);
  check('y borra', (await view('salsa')).f.length === 1);
  await page.fill('#admin [data-name="A"]', 'Don Lucho');
  check('el nombre del locutor se guarda', (await view('salsa')).n.A === 'Don Lucho');
  await page.keyboard.press('Tab');
  await tap('[data-mode="solo"]');
  check('cada cuánto salen', (await view('salsa')).m === 'solo' && (await text('[data-mode].on')).join() === 'Solo las mías');
  await page.evaluate(() => { document.querySelector('.adm-radio').scrollTop = 0; });
  await shot('03-frases');
  await tap('details:nth-of-type(3) summary');
  await tap('details[open] [data-gsw]');
  check('una frase del juego se apaga', (await view('salsa')).off === 1 && (await text('.rad-row.game.off')).length === 1);
  await shot('04-frases-del-juego');
  await tap('details[open] [data-gcopy]');
  check('una del juego se copia para cambiarla', (await page.inputValue('#admin [data-frt]')).length > 10 && (await view('salsa')).f.length === 1);

  // ---------- diálogos ----------
  await tap('[data-sec="d"]');
  await page.fill('#admin [data-dt="0"]', 'Tenemos una llamada. ¿Con quién hablamos?');
  await tap('[data-add="d"]');
  check('un diálogo de una línea no entra', /dos líneas/.test(await msg()));
  await page.selectOption('#admin [data-dv="1"]', 'C');
  await page.fill('#admin [data-dt="1"]', 'Con {nombre}, de {barrio}. ¡Pónganme mi canción!');
  await tap('[data-dmas]');
  await page.fill('#admin [data-dt="2"]', 'Ahí va, {nombre}.');
  await page.selectOption('#admin [data-dv="2"]', 'A');
  await shot('05-dialogo');
  if (!phone) {
    await page.evaluate(() => { window.__dicho.length = 0; });
    await tap('[data-try="d"]');
    await waitFor(() => window.__dicho.length === 3 && !window.__gye.admin.radio.playing, null, 8000);
    const d = await page.evaluate(() => window.__dicho);
    check('se oye entero, con la voz de cada uno y el mismo nombre', d.length === 3 && d[0][0] === 'Uno' && d[1][0] === 'Dos' && d[1][2] === 1.3 && d[1][1].match(/^Con (.+), de/)[1] === d[2][1].match(/^Ahí va, (.+)\.$/)[1], JSON.stringify(d));
  }
  await tap('[data-add="d"]');
  check('el diálogo queda en la lista', (await view('salsa')).d.length === 1 && (await view('salsa')).d[0].l.length === 3);
  check('sigue cabiendo en la pantalla', await wide());

  // ---------- canciones ----------
  await tap('[data-sec="s"]');
  await shot('06-canciones-vacio');
  let m = await upload(F.mp3);
  v = await view('salsa');
  check('el MP3 entra y adivina título y artista', v.songs.length === 1 && v.songs[0].t === 'Tono de prueba' && v.songs[0].a === 'Los Panas del Puerto' && Math.abs(v.songs[0].dur - 24) < 0.5, m + ' ' + JSON.stringify(v.songs[0]));
  m = await upload(F.wav, F.txt, F.grande, F.largo, F.falso, F.mudo, F.ogg);
  v = await view('salsa');
  check('de varios a la vez entran los buenos', v.songs.length === 3 && v.songs[1].t === 'otra prueba' && !v.songs[1].a && v.songs[2].t === 'Tercera', JSON.stringify(v.songs.map((s) => s.t)));
  check('dice por qué no entró cada uno', /«tarea\.pdf» no es un archivo de audio/.test(m) && /«enorme\.mp3» pesa 26,0 MB y el máximo es 25 MB/.test(m) && /«muy larga\.mp3» dura 13:20 y el máximo es 12 minutos/.test(m) && /«falsa\.mp3» no se pudo leer/.test(m) && /«muda\.mp3» no tiene sonido/.test(m), m);
  await shot('07-canciones-avisos');
  m = await upload(F.mp3);
  check('la misma no entra dos veces', /ya estaba/.test(m) && (await view('salsa')).songs.length === 3, m);
  await page.fill(`#admin [data-stt="${v.songs[1].id}"]`, 'Mi segunda');
  await page.fill(`#admin [data-sta="${v.songs[1].id}"]`, 'Yo mismo');
  await page.keyboard.press('Tab');
  v = await view('salsa');
  check('título y artista se cambian', v.songs[1].t === 'Mi segunda' && v.songs[1].a === 'Yo mismo');
  await tap(`[data-splay="${v.songs[0].id}"]`);
  check('se escucha en el panel', await waitFor(() => { const a = window.__gye.admin.radio.au; return a && !a.paused && a.currentTime > 0.3; }, null, 10000));
  await tap(`[data-splay="${v.songs[0].id}"]`);
  check('y se para', await page.evaluate(() => !window.__gye.admin.radio.au));
  await page.selectOption(`#admin [data-sst="${v.songs[2].id}"]`, 'estero');
  check('se pasa a otra emisora', (await view('salsa')).songs.length === 2 && (await view('estero')).songs.length === 1, await msg());
  await tap('[data-st="estero"]');
  await tap(`[data-del="s:${v.songs[2].id}"]`); await tap(`[data-del="s:${v.songs[2].id}"]`);
  await waitFor(() => !window.__gye.radioPrefs.view('estero').songs.length);
  const left = () => page.evaluate(() => new Promise((ok, no) => { const q = indexedDB.open('gye-radio', 1); q.onsuccess = () => { const r = q.result.transaction('audio').objectStore('audio').getAllKeys(); r.onsuccess = () => { q.result.close(); ok(r.result.length); }; }; q.onerror = () => no(q.error); }));
  check('se borra, con su audio', !(await view('estero')).songs.length && (await left()) === 2, String(await left()));
  await tap('[data-st="salsa"]');
  await page.evaluate(() => { document.querySelector('.adm-radio').scrollTop = 0; });
  await shot('08-canciones');
  check('las canciones caben en la pantalla', await wide());

  // ---------- paquete ----------
  await tap('[data-sec="p"]');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), tap('[data-pack]')]);
  const zf = path.join(A, dl.suggestedFilename());
  await dl.saveAs(zf);
  const z = unzip(new Uint8Array(fs.readFileSync(zf))), J = JSON.parse(new TextDecoder().decode(await z.get('radio.json')()));
  const same = Buffer.compare(Buffer.from(await z.get(v.songs[0].id + '.mp3')()), fs.readFileSync(F.mp3)) === 0;
  check('el paquete baja con las frases y las canciones intactas', /^radio-\d{4}-\d\d-\d\d\.zip$/.test(dl.suggestedFilename()) && z.size === 3 && same && J.songs.length === 2 && J.st.salsa.f.length === 1, [...z.keys()].join());
  await shot('09-llevar');
  await tap('[data-del="todo:x"]'); await tap('[data-del="todo:x"]');
  await waitFor(() => window.__gye.radioPrefs.count === 0);
  check('«Borrar lo que agregué» deja la radio como viene', (await left()) === 0 && await page.evaluate(() => !localStorage.getItem('gye-radio-admin')));
  await page.setInputFiles('#admin [data-import]', zf);
  await waitFor(() => !window.__gye.admin.radio.busy && window.__gye.radioPrefs.songs.length === 2, null, 30000);
  v = await view('salsa');
  check('el paquete se abre y vuelve todo', v.f.length === 1 && v.d.length === 1 && v.songs.length === 2 && v.n.A === 'Don Lucho' && v.off === 1 && v.m === 'solo', await msg());
  await page.setInputFiles('#admin [data-import]', F.falso);
  await page.waitForTimeout(500);
  check('uno que no es paquete se rechaza', /no se pudo abrir/.test(await msg()), await msg());

  // ---------- las otras pestañas siguen ----------
  await tap('[data-tab="car"]');
  check('volver a Vehículos muestra el visor y la lista', await page.evaluate(() => { const a = document.querySelector('.adm-canvas').getBoundingClientRect(), l = document.querySelector('.adm-list').getBoundingClientRect(); return a.width > 100 && l.height > 50 && getComputedStyle(document.querySelector('.adm-radio')).display === 'none' && !window.__gye.admin.radio; }));
  await tap('[data-tab="rad"]');
  await tap('[data-close]');

  // ---------- recargar y subirse al carro ----------
  await page.goto(base + '?hora=17', { waitUntil: 'load' });
  await ready();
  v = await view('salsa');
  check('al recargar sigue todo', v.f.length === 1 && v.d.length === 1 && v.songs.length === 2);
  if (phone) await page.tap('#play'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); }
  await waitFor(() => document.getElementById('start').classList.contains('hidden'), null, 8000);
  await page.waitForTimeout(2500);
  // el carro queda con Salsa Brava, como si se hubiera cambiado con el botón
  await page.evaluate(() => { const c = window.__gye.player.near; if (c) c.radio = 0; });
  if (phone) await page.tap('#btn-enter'); else await page.keyboard.press('Space');
  check('sube al carro', await waitFor(() => !!window.__gye.player.vehicle && window.__gye.radio.on, null, 200000));
  await page.evaluate(() => { const r = window.__gye.radio; if (r.idx !== 0) r.tune(0, true); const a = (window.__an = r.ctx.createAnalyser()); a.fftSize = 8192; r.out.connect(a); });
  const now = () => page.evaluate(() => { const s = window.__gye.radio.ses; return { mode: s && s.mode, file: s && s.file && s.file.title, hud: document.getElementById('radio-now').textContent }; });
  check('el locutor la presenta por su nombre', await waitFor(() => { const t = window.__gye.radio.talk; return t && t.lines && t.lines.some((l) => /«(Tono de prueba|Mi segunda)», (de|con) /.test(l.text)); }, null, 10000), JSON.stringify(await now()));
  await waitFor(() => /^🎙 Don Lucho: /.test(document.getElementById('radio-now').textContent), null, 10000);
  await shot('10-locutor');
  const plays = await waitFor(() => window.__gye.radio.ses.mode === 'file' && window.__gye.radio.ctx.currentTime > window.__gye.radio.ses.fileEnd - 22, null, 90000);
  await page.waitForTimeout(600);
  const n = await now();
  check('y suena en el carro, con su título y su artista', plays && /^♪ «(Tono de prueba|Mi segunda)» · (Los Panas del Puerto|Yo mismo)$/.test(n.hud), JSON.stringify(n));
  // que el sonido que sale es de verdad el de la canción: el tono más fuerte es el suyo
  const spec = await page.evaluate(() => { const a = window.__an, d = new Float32Array(a.frequencyBinCount), w = new Float32Array(a.fftSize); a.getFloatFrequencyData(d); a.getFloatTimeDomainData(w); let k = 0; d.forEach((x, i) => { if (x > d[k]) k = i; }); return { hz: (k * a.context.sampleRate) / a.fftSize, db: 10 * Math.log10(w.reduce((s, x) => s + x * x, 0) / w.length) }; });
  const want = n.file === 'Tono de prueba' ? [440, 660] : [330, 495]; // sus dos tonos
  check('lo que se oye es esa canción', want.some((w) => Math.abs(spec.hz - w) < 12) && spec.db > -32 && spec.db < -12, `${spec.hz.toFixed(0)} Hz (${want.join(' o ')}) · ${spec.db.toFixed(1)} dB`);
  await shot('11-cancion-en-el-carro');
  const first = n.file;
  check('después suena la otra', await waitFor((f) => { const s = window.__gye.radio.ses; return s && s.mode === 'file' && s.file.title !== f; }, first, 120000), JSON.stringify(await now()));
  check('al cambiar de emisora se corta', await page.evaluate(async () => { const r = window.__gye.radio, s = r.ses; r.next(1); return s.src === null && r.idx === 1 && r.ses.mode !== 'file'; }));
  check('una emisora sin nada agregado toca lo de siempre', await page.evaluate(() => { const r = window.__gye.radio; return !r.ses.nextFile && r.prefs.view('perreo').items.length === 0 && r.prefs.view('perreo').songs.length === 0; }));
} catch (e) { fails++; console.log(`FALLA [${size}] se cortó la prueba:`, String(e).split('\n').slice(0, 3).join(' ')); await shot('99-corte'); }
check('ningún error en la página', !errors.length, errors.slice(0, 4).join(' | '));
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
