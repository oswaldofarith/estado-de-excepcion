// Prueba sin navegador de lo que Admin → Radio le agrega a la radio (radioprefs.js, radiozip.js, radio-talk.js y
// radio.js): sin nada agregado todo sale igual; frases y diálogos propios; frases calladas; canciones subidas dentro
// de la programación; y el paquete de ida y vuelta. Uso: node pipeline/smoke-radio-admin.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { Radio, STATIONS } = await import('../src/radio.js');
const { Talker, talkGroups, TALK_COUNTS } = await import('../src/radio-talk.js');
const { radioPrefs: P, clean, huella, STS } = await import('../src/radioprefs.js');
const { zip, unzip, songFile } = await import('../src/radiozip.js');

let bad = 0;
const ok = (t, c, x = '') => { console.log(`${c ? 'bien ' : 'FALLA'} ${t}${c ? '' : ' ' + x}`); if (!c) bad++; };
const rng = (s) => () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const CL = ['08:10', '15:30', '21:20', '23:45', '02:00'];
function run(own, n = 400, seed = 77) {
  const t = new Talker(rng(seed)), out = [];
  t.own = own;
  for (const st of STATIONS) for (let i = 0; i < n; i++) {
    const c = CL[i % 5];
    if (st.am) out.push(t.am(i % 7, c)); else { if (i % 5 === 0) out.push(t.ident(st, c)); out.push(t.music(st, { title: 'Una', artist: 'Alguien' }, { title: 'Dos', artist: 'Otro' }, c)); }
  }
  return out;
}
const flat = (o) => o.flat().map((l) => l.text);
const view = (id) => P.view(id);
const base = JSON.stringify(run(null));

// ---------- sin nada agregado ----------
ok('las emisoras son las mismas en los dos lados', STS.join() === STATIONS.map((s) => s.id).join());
ok('sin nada agregado, los locutores dicen exactamente lo de siempre', JSON.stringify(run(view)) === base);
ok('public/radio/radio.json es válido', (() => { const d = JSON.parse(fs.readFileSync(new URL('../public/radio/radio.json', import.meta.url))); const c = clean(d); return c.songs.every((s) => s.file && fs.existsSync(new URL('../public/radio/' + s.file, import.meta.url))); })());

// ---------- frases y diálogos ----------
const F = P.save('salsa', 'f', { t: '  Desde {barrio},   {nombre} dice que son las {hora} en {calle}. ', v: 'B' });
const D = P.save('salsa', 'd', { l: [['A', 'Prueba uno, {nombre}.'], ['C', 'Prueba dos de {nombre}.'], ['B', '']] });
P.save('estero', 'f', { t: 'Última hora de prueba.', v: 'A' });
ok('se guardan y se leen', P.view('salsa').items.length === 2 && clean(JSON.parse(mem.get('gye-radio-admin'))).st.salsa.d[0].l.length === 2);
{
  const o = run(view), t = flat(o);
  const f = t.filter((x) => /^Desde .* dice que son las \d\d:\d\d en .*\.$/.test(x)), d = o.filter((b) => b.some((l) => l.text.startsWith('Prueba uno')));
  ok('la frase propia sale con sus huecos llenos', f.length > 40, f.length);
  ok('el diálogo sale entero, en orden y con el mismo nombre', d.length > 40 && d.every((b) => { const i = b.findIndex((l) => l.text.startsWith('Prueba uno')), n = b[i].text.slice(12, -1); return b[i + 1].voice === 'C' && b[i + 1].text === `Prueba dos de ${n}.`; }));
  ok('la AM dice la suya', t.filter((x) => x === 'Última hora de prueba.').length > 40);
  ok('no queda ningún hueco sin llenar', !t.some((x) => /[{}]|undefined/.test(x)));
  ok('las otras emisoras no las dicen', !run(view).slice(480, 1400).flat().some((l) => /^Prueba uno/.test(l.text)));
  const share = o.slice(0, 480).filter((b) => b.some((l) => /^Desde .* dice que|^Prueba uno/.test(l.text))).length / 480;
  ok(`«Seguido» es más o menos 6 de cada 10 (${(share * 100).toFixed(0)}%)`, share > 0.5 && share < 0.7);
  P.setMode('salsa', 'solo');
  const s = run(view).slice(0, 480);
  ok('«Solo las mías» no deja otra cosa que las propias y presentar la canción', s.flat().every((l) => /^Desde .* dice|^Prueba|«/.test(l.text)), s.flat().find((l) => !/^Desde .* dice|^Prueba|«/.test(l.text))?.text);
  P.setMode('salsa', 'seguido');
}
P.save('salsa', 'f', { id: F.id, t: 'Cambiada.', v: 'A' });
ok('editar cambia la misma frase', P.view('salsa').f.length === 1 && P.view('salsa').f[0].t === 'Cambiada.');
P.remove('salsa', 'f', F.id); P.remove('salsa', 'd', D.id);
ok('borrar la quita', P.view('salsa').items.length === 0);

// ---------- frases del juego calladas ----------
const M = TALK_COUNTS.MUSIC.salsa;
P.setOn('salsa', M.jokes[0], false);
ok('la frase callada no sale y las demás sí', !flat(run(view)).includes(M.jokes[0]) && flat(run(view)).includes(M.jokes[1]));
P.setOn('salsa', M.jokes[0], true);
await P.reset();
ok('al volver a encenderla todo queda como siempre', JSON.stringify(run(view)) === base && P.count === 0 && !mem.has('gye-radio-admin'));
for (const st of STS) { const g = talkGroups(st); for (const k of ['f', 'd']) for (const [n, l] of g[k]) { if (!l || !l.length) ok(`${st}: grupo «${n}»`, false, 'vacío'); for (const x of l) P.setOn(st, x, false); } }
{
  const o = run(view), t = flat(o);
  ok('con todas calladas no se rompe ni quedan líneas vacías', t.every((x) => x && !/undefined|NaN/.test(x)));
  ok('y no sale ninguna de las calladas', STS.every((st) => { const g = talkGroups(st); return g.f.every(([, l]) => l.every((x) => /\{/.test(x) || !t.includes(x))); }));
}
await P.reset();
{
  const all = STS.flatMap((st) => ['f', 'd'].flatMap((k) => talkGroups(st)[k].flatMap(([, l]) => l)));
  const u = new Set(all.map((x) => JSON.stringify(x)));
  ok(`cada frase tiene su propia huella (${u.size})`, new Set([...u].map((x) => huella(JSON.parse(x)))).size === u.size);
}

// ---------- limpieza de datos raros ----------
{
  const c = clean({ st: { salsa: { f: [{ id: 'a<b', t: 'x' }, { id: 'ok1', t: 5 }, null, { id: 'ok2', t: 'y'.repeat(999), v: 'Z' }], d: [{ id: 'd', l: 'no' }], off: [1, '../'], n: { A: 'x'.repeat(99) }, m: 'raro' }, otra: { f: [] } }, songs: [{ id: 's1', st: 'salsa', t: 'T', file: '../../x.mp3', dur: -4, type: 'text/html' }, { id: 's1', st: 'salsa', t: 'repetida' }, { id: 's2', st: 'nada', t: 'T' }], gone: 7 });
  ok('los datos raros se limpian', c.st.salsa.f.length === 1 && c.st.salsa.f[0].t.length === 400 && c.st.salsa.f[0].v === 'A' && !c.st.salsa.d && !c.st.salsa.off && c.st.salsa.n.A.length === 40 && !c.st.salsa.m && !c.st.otra && c.songs.length === 1 && !c.songs[0].file && c.songs[0].dur === 0 && c.songs[0].type === 'audio/mpeg' && !c.gone.length, JSON.stringify(c).slice(0, 300));
}

// ---------- canciones subidas en la programación (contexto de audio simulado) ----------
const par = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
const started = [];
class Ctx {
  constructor() { this.currentTime = 0; this.sampleRate = 24000; this.state = 'running'; }
  nod(x = {}) { return { connect: (n) => n, disconnect() {}, gain: par(), frequency: par(), Q: par(), detune: par(), pan: par(), delayTime: par(), playbackRate: par(), setPeriodicWave() {}, start() {}, stop() {}, ...x }; }
  createGain() { return this.nod(); } createBiquadFilter() { return this.nod(); } createOscillator() { return this.nod(); }
  createBufferSource() { const n = this.nod(); n.start = (t) => { if (n.buffer && n.buffer.song) { const p = { t, id: n.buffer.song, dur: n.buffer.duration }; started.push(p); n.stop = (q) => { p.stop = q; }; } }; return n; }
  createConvolver() { return this.nod(); } createDelay() { return this.nod(); } createWaveShaper() { return this.nod(); } createStereoPanner() { return this.nod(); } createPeriodicWave() { return {}; }
  createBuffer(c, n, sr) { const d = Array.from({ length: c }, () => new Float32Array(n)); return { length: n, sampleRate: sr, numberOfChannels: c, duration: n / sr, getChannelData: (i) => d[i] }; }
}
globalThis.OfflineAudioContext = class { decodeAudioData(ab) { const s = new TextDecoder().decode(ab); if (s.startsWith('malo')) return Promise.reject(new Error('no es audio')); return Promise.resolve({ song: s, duration: 90, length: 90 * 100, sampleRate: 100, numberOfChannels: 1, getChannelData: () => new Float32Array(9000).fill(0.1) }); } };
globalThis.fetch = async (u) => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode(u.match(/([\w-]+)\.\w+$/)[1]).buffer });
const song = (id, st, t, a = 'Fulano') => ({ id, st, t, a, dur: 90, size: 100, type: 'audio/mpeg', file: id + '.mp3' });
async function play(idx, min, each) {
  const ctx = new Ctx(), r = new Radio(null), log = [];
  r.offline = true; r.attach(ctx, {}); r.on = true; r.tune(idx);
  let mode = '', last = '';
  for (let k = 0; k < min * 60 * 20; k++) {
    ctx.currentTime = k / 20;
    r.schedule(ctx.currentTime + 0.3); r.talkTick(ctx.currentTime);
    if (k % 20 === 0) await null;
    const s = r.ses, m = s.mode === 'file' ? 'file:' + s.file.id : s.mode;
    if (m !== mode) { log.push(m); mode = m; }
    if (r.talk && r.talk.text && r.talk.text !== last) { last = r.talk.text; log.push('🎙 ' + last); }
    if (each) each(r, ctx, k);
  }
  return { r, log, ctx };
}
{
  P.setBase({ songs: [song('una', 'salsa', 'La primera'), song('dos', 'salsa', 'La segunda', ''), song('noti', 'estero', 'Himno')] });
  let { log } = await play(0, 14);
  const m = log.filter((x) => !x.startsWith('🎙')), files = m.filter((x) => x.startsWith('file'));
  ok('la primera que suena es una subida y la presenta el locutor', files.length && m[0] === 'talk' && m[1].startsWith('file') && /«La (primera|segunda)»/.test(log[1]), log.slice(0, 5).join(' | '));
  ok('las dos subidas suenan seguidas por ser nuevas y después se alternan con las del juego', files[0] !== files[1] && m.filter((x) => x === 'song').length >= 2, m.join(' '));
  const seq = m.filter((x) => x === 'song' || x.startsWith('file')).slice(2);
  ok('una y una', seq.every((x, i) => !i || (x === 'song') !== (seq[i - 1] === 'song')), seq.join(' '));
  ok('después de una subida hay cortina y locutor', m.every((x, i) => !x.startsWith('file') || !m[i + 1] || m[i + 1] === 'sting'));
  ok('el locutor nombra las dos, y la que no tiene artista sin «de»', log.some((x) => /«La primera».*Fulano/.test(x)) && log.some((x) => /«La segunda»/.test(x)) && !log.some((x) => /«La segunda», (de|con)/.test(x)));
  P.setSongMode('salsa', 'solo');
  ({ log } = await play(0, 10));
  ok('«Solo las mías» no toca ninguna compuesta', !log.includes('song') && log.filter((x) => x.startsWith('file')).length >= 4, log.filter((x) => !x.startsWith('🎙')).join(' '));
  P.setSongMode('salsa', 'mezcla');
  ({ log } = await play(4, 12));
  const am = log.filter((x) => x.startsWith('file') || x === 'talk');
  ok('en la AM la canción va entre los bloques de noticias', am.includes('file:noti') && am.filter((x) => x === 'talk').length >= 2 * am.filter((x) => x !== 'talk').length, am.join(' '));
  ({ log } = await play(1, 4));
  ok('las emisoras sin subidas siguen con las suyas', !log.some((x) => x.startsWith('file')));
}
{
  P.setBase({ songs: [song('malo1', 'salsa', 'Dañada')] });
  const { log } = await play(0, 5);
  ok('si el audio no se puede leer, sigue una del juego y no insiste', log.includes('song') && !log.some((x) => x.startsWith('file')) && log.filter((x) => x.includes('Dañada')).length <= 2, log.slice(0, 8).join(' | '));
}
{
  // el audio nunca llega: el locutor espera un rato con el fondo y sigue con una compuesta
  const f0 = globalThis.fetch; globalThis.fetch = () => new Promise(() => {});
  P.setBase({ songs: [song('lenta', 'salsa', 'Lenta')] });
  const { log } = await play(0, 3);
  ok('si el audio no llega, la radio no se queda callada', log.includes('song') && !log.some((x) => x.startsWith('file')));
  globalThis.fetch = f0;
}
{
  P.setBase({ songs: [song('una', 'salsa', 'La primera')] });
  started.length = 0;
  let moved = 0, off = 0;
  const { r, log } = await play(0, 4, (q, ctx) => { if (!moved && q.ses.mode === 'file' && ctx.currentTime > q.ses.fileEnd - 60) { moved = ctx.currentTime; P.setSong('una', { st: 'perreo' }); } });
  ok('si se mueve de emisora mientras suena, se corta y sigue la radio', started.length === 1 && started[0].stop < moved + 1 && log.slice(log.indexOf('file:una') + 1).includes('talk'));
  r.tune(1); await null; void off;
  ok('y suena en la emisora nueva', r.ses.nextFile && r.ses.nextFile.id === 'una');
  await P.reset().catch(() => {});
}
P.setBase({});
ok('sin canciones ni frases, todo vuelve a ser como siempre', JSON.stringify(run(view)) === base);

// ---------- paquete ----------
{
  const bytes = new Uint8Array(200000).map((_, i) => (i * 7919) & 255), enc = new TextEncoder();
  P.save('manglar', 'f', { t: 'Ñandú, «comillas» y 🎺.', v: 'A' }); P.setName('manglar', 'A', 'Don Lucho'); P.setOn('manglar', TALK_COUNTS.ADS[0], false);
  const d = P.export(); d.songs = [{ ...song('pack1', 'manglar', 'Mi cumbia'), type: 'audio/wav' }]; delete d.songs[0].file;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'radio-')), z = path.join(tmp, 'p.zip');
  fs.writeFileSync(z, Buffer.concat(zip([['radio.json', enc.encode(JSON.stringify(d))], [songFile(d.songs[0]), bytes]])));
  const m = unzip(new Uint8Array(fs.readFileSync(z)));
  ok('el .zip se lee de vuelta igual', Buffer.compare(Buffer.from(await m.get('pack1.wav')()), Buffer.from(bytes)) === 0);
  let py = true;
  try { execFileSync('python3', ['-I', '-c', 'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None and sorted(z.namelist())==["pack1.wav","radio.json"]\no=zipfile.ZipFile(sys.argv[2],"w",zipfile.ZIP_DEFLATED)\nfor n in z.namelist(): o.writestr("radio/"+n,z.read(n))\no.close()', z, z + '2'], { stdio: 'pipe' }); } catch (e) { py = false; console.log(String(e.stderr || e)); }
  ok('otro programa abre el .zip', py);
  const m2 = unzip(new Uint8Array(fs.readFileSync(z + '2')));
  ok('y se lee aunque lo hayan vuelto a comprimir dentro de una carpeta', Buffer.compare(Buffer.from(await m2.get('radio/pack1.wav')()), Buffer.from(bytes)) === 0);
  const br = new Uint8Array(fs.readFileSync(z)); br[br.length >> 1] ^= 255;
  ok('uno dañado se rechaza', await (async () => { try { await unzip(br).get('pack1.wav')(); return false; } catch { return true; } })() && (() => { try { unzip(enc.encode('hola, esto no es un zip, para nada')); return false; } catch { return true; } })());
  const dir = path.join(tmp, 'pub'), env = { ...process.env, RADIO_DIR: dir }, S = new URL('./radio-paquete.mjs', import.meta.url).pathname;
  execFileSync('node', [S, z], { env }); execFileSync('node', [S, z + '2'], { env });
  const j = JSON.parse(fs.readFileSync(path.join(dir, 'radio.json'), 'utf8'));
  ok('radio-paquete.mjs lo deja en el juego, sin repetir', j.st.manglar.f.length === 1 && j.songs.length === 1 && j.songs[0].file === 'pack1.wav' && fs.statSync(path.join(dir, 'pack1.wav')).size === bytes.length);
  await P.reset(); P.setBase(j);
  const v = P.view('manglar');
  ok('puesto en el juego vale para cualquiera: frase, nombre, callada y canción', v.f[0].base && v.n.A === 'Don Lucho' && v.off.size === 1 && v.songs[0].base);
  ok('quien lo trae otra vez no lo tiene repetido', (await P.merge(d, async () => bytes)).f === 0 && P.view('manglar').f.length === 1 && P.view('manglar').songs.length === 1);
  P.remove('manglar', 'f', v.f[0].id); P.setOn('manglar', TALK_COUNTS.ADS[0], true);
  ok('lo que trae el juego se puede quitar o encender solo aquí', P.view('manglar').f.length === 0 && P.view('manglar').off.size === 0);
  execFileSync('node', [S, '--quitar', 'pack1'], { env });
  ok('--quitar saca la canción y su audio', !fs.existsSync(path.join(dir, 'pack1.wav')) && !JSON.parse(fs.readFileSync(path.join(dir, 'radio.json'), 'utf8')).songs.length);
  fs.rmSync(tmp, { recursive: true });
}
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
