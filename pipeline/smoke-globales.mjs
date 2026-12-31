// Prueba en Node de los ajustes globales de Admin (src/globales.js, adminprefs.js, radioprefs.js, ajustes-mezcla.js) con un
// GitHub de mentira: guardar con la llave, llegar a otro navegador, un extraño sin llave, dos aparatos a la vez, lo que
// había en el navegador de antes y los enlaces. Cada «navegador» es una copia aparte de los módulos con su almacenamiento.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
if (!vm.SourceTextModule) process.exit(spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', process.argv[1]], { stdio: 'inherit' }).status); // corre igual con «node» solo
let mal = 0;
const ok = (b, t) => { console.log((b ? 'bien  ' : 'FALLA ') + t); if (!b) mal++; };
const SRC = new URL('../src/', import.meta.url).pathname;

// ---------- GitHub de mentira ----------
const LLAVE = 'github_pat_' + 'a'.repeat(40);
const gh = { doc: { rev: 0, admin: {}, radio: {} }, sha: 'v0', archivos: {}, n: 0, cae: false, alGuardar: null, puts: 0 };
const res = (status, body) => ({ ok: status < 300, status, json: async () => body, arrayBuffer: async () => body });
async function red(url, o = {}) {
  if (gh.cae) throw new TypeError('sin red');
  url = String(url);
  if (url.startsWith('./')) return res(404, {});
  if (url.startsWith('https://raw.')) { const f = url.split('/ajustes/')[1]; return f === 'ajustes.json' ? res(200, structuredClone(gh.vieja || gh.doc)) : gh.archivos[f] ? res(200, gh.archivos[f]) : res(404, {}); }
  if ((o.headers || {}).Authorization !== 'Bearer ' + LLAVE) return res(401, { message: 'Bad credentials' });
  if (url.endsWith('git/blobs')) return res(201, { sha: 'x' });
  const c = url.split('/contents/')[1].split('?')[0], b = o.body ? JSON.parse(o.body) : null;
  if (c === 'ajustes.json' && (o.method || 'GET') === 'GET') return res(200, { sha: gh.sha, content: Buffer.from(JSON.stringify(gh.doc)).toString('base64').replace(/(.{60})/g, '$1\n') });
  if (c === 'ajustes.json') {
    if (gh.alGuardar) { const f = gh.alGuardar; gh.alGuardar = null; f(); }
    if (b.sha !== gh.sha) return res(409, { message: 'conflict' });
    gh.doc = JSON.parse(Buffer.from(b.content, 'base64').toString()); gh.sha = 'v' + ++gh.n; gh.puts++; return res(200, {});
  }
  if (c === 'radio') return res(200, Object.keys(gh.archivos).map((k) => ({ name: k.slice(6), sha: 's' })));
  if (o.method === 'PUT') { if (gh.archivos[c]) return res(422, {}); gh.archivos[c] = Buffer.from(b.content, 'base64'); return res(201, {}); }
  if (o.method === 'DELETE') { delete gh.archivos[c]; return res(200, {}); }
  return res(404, {});
}

// ---------- un navegador ----------
const discos = new Map();
async function navegador(nombre, { host = 'oswaldofarith.github.io', hash = '', incluido = { off: [], colors: {}, freq: {} } } = {}) {
  if (!discos.has(nombre)) discos.set(nombre, { ls: new Map(), audio: new Map() });
  const { ls, audio } = discos.get(nombre);
  const g = { console, setTimeout, clearTimeout, setInterval: () => 0, URL, URLSearchParams, TextDecoder, TextEncoder, Blob, Response, CompressionStream, DecompressionStream, atob, btoa, structuredClone, fetch: red, Uint8Array, performance,
    localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) },
    location: { hostname: host, search: '', pathname: '/estado-de-excepcion/', hash }, history: { replaceState: () => { g.location.hash = ''; } },
    document: { hidden: false, addEventListener: () => {} }, addEventListener: () => {},
    FileReader: class { async readAsDataURL(b) { this.result = 'data:;base64,' + Buffer.from(await b.arrayBuffer()).toString('base64'); this.onload(); } } };
  g.globalThis = g; g.window = g;
  const ctx = vm.createContext(g), mods = new Map();
  const carga = (f) => { if (!mods.has(f)) mods.set(f, new vm.SourceTextModule(readFileSync(f, 'utf8'), { context: ctx, identifier: f })); return mods.get(f); };
  const m = carga(SRC + 'globales.js');
  await m.link((s, ref) => carga(path.resolve(path.dirname(ref.identifier), s)));
  await m.evaluate();
  const { adminPrefs } = mods.get(SRC + 'adminprefs.js').namespace, { radioPrefs, audioStore } = mods.get(SRC + 'radioprefs.js').namespace;
  audioStore.get = async (k) => audio.get(k); audioStore.put = async (k, v) => void audio.set(k, v); audioStore.del = async (k) => void audio.delete(k); audioStore.clear = async () => audio.clear();
  await m.namespace.traeEnlace();
  await m.namespace.arranca(incluido, Promise.resolve(null));
  await new Promise((r) => setTimeout(r, 5));
  return { ...m.namespace, a: adminPrefs, r: radioPrefs, ls, audio };
}

// ---------- 1: dueño con ajustes de antes, solo en su navegador ----------
discos.set('dueno', { ls: new Map([['gye-admin', JSON.stringify({ own: true, sec: 2, pal: 2, off: ['car:m_kia_rio'], colors: { m_aveo: ['#112233'] }, freq: { 'ped:*': { norte: 2 } }, texts: { 'nombre:m_aveo': 'Mi Aveo' }, pick: { m_deepal_propio: '#aa0000' }, manejo: { m_aveo: { vmax: 200 } }, paint: {} })],
  ['gye-radio-admin', JSON.stringify({ st: { salsa: { f: [{ id: 'f1', t: 'Hola barrio', v: 'A' }], n: { A: 'Beto' } } }, songs: [{ id: 's1', st: 'salsa', t: 'Mía', a: 'Yo', dur: 10, size: 4, type: 'audio/mpeg' }], gone: [] })]]), audio: new Map([['s1', new Uint8Array([1, 2, 3, 4]).buffer]]) });
discos.set('viejisimo', { ls: new Map([['gye-admin', JSON.stringify({ own: true, sec: 2, off: ['car:m_kia_rio'], colors: { m_aveo: ['#112233'] }, manejo: { m_aveo: { vmax: 200 } } })]]), audio: new Map() });
const v0 = await navegador('viejisimo');
ok(!v0.a.colors('m_aveo') && v0.a.isOff('car:m_kia_rio') && v0.a.manejo('m_aveo').vmax === 200 && discos.get('viejisimo').ls.get('gye-admin-colores-antes').includes('112233') && JSON.parse(v0.a.export()).pal === 2, 'una lista de colores de antes de los de fábrica se suelta con copia; lo demás queda');
let d = await navegador('dueno');
ok(d.a.isOff('car:m_kia_rio') && d.a.manejo('m_aveo').vmax === 200 && d.r.view('salsa').f.length === 1, 'antes de guardar para todos, su navegador sigue con lo suyo');
ok(d.G.viejos && !d.G.llave && d.G.pendientes === 9, 'y el panel sabe que falta guardarlo (' + d.G.pendientes + ')');
let e = await navegador('extrano');
ok(!e.a.isOff('car:m_kia_rio') && !e.a.own, 'otro jugador todavía no lo ve');
ok(!(await d.guarda()) && gh.puts === 0, 'sin llave no guarda nada');
for (const [k, t] of [['github_pat_' + 'b'.repeat(40), /no reconoce/], ['ghp_' + 'a'.repeat(36), /toda tu cuenta/], ['hola', /no parece/]]) ok(await d.ponLlave(k).then(() => false, (x) => t.test(x.claro)) && !d.G.llave, 'llave mala «' + k.slice(0, 11) + '…»: la rechaza');
await d.ponLlave(' ' + LLAVE + '\n');
ok(d.G.llave && gh.puts === 0, 'con la llave puesta, lo de antes espera su sí');
ok(await d.guarda() && gh.puts === 1, 'dice que sí y se guarda');
ok(gh.archivos['radio/s1.mp3'].length === 4 && gh.doc.radio.songs[0].file === 's1.mp3', 'la canción sube con su audio');
ok(!JSON.stringify(gh.doc).includes('github_pat') && !d.G.viejos && d.G.pendientes === 0 && !d.a.own, 'la llave no va en los datos y no queda nada pendiente');
const todo = (n) => n.a.isOff('car:m_kia_rio') && n.a.colors('m_aveo')[0] === '#112233' && n.a.freq('ped:*', 'norte') === 2 && n.a.text('nombre:m_aveo') === 'Mi Aveo' && n.a.pick('m_deepal_propio') === '#aa0000' && n.a.manejo('m_aveo').vmax === 200;
e = await navegador('extrano');
ok(todo(e) && e.r.view('salsa').f[0].t === 'Hola barrio' && e.r.view('salsa').n.A === 'Beto', 'otro jugador, que nunca abrió Admin, lo ve todo');
ok((await e.r.audio(e.r.view('salsa').songs[0])).length === 4, 'y oye la canción');

// ---------- 2: un extraño abre Admin ----------
e.a.set('car:m_aveo', false); e.a.setManejo('m_aveo', 'vmax', 1); e.r.save('salsa', 'f', { t: 'Intruso', v: 'A' });
ok(e.a.isOff('car:m_aveo') && gh.puts === 1 && !(await e.guarda()) && !JSON.stringify(gh.doc).includes('Intruso'), 'un extraño cambia cosas: solo las ve él');
d = await navegador('dueno');
ok(todo(d) && !d.a.isOff('car:m_aveo'), 'los demás siguen igual');
e = await navegador('extrano');
ok(!e.a.isOff('car:m_aveo') && e.a.manejo('m_aveo').vmax === 200 && e.r.view('salsa').f.length === 1 && e.G.antes === 3, 'al volver a entrar, manda lo global y lo suyo queda aparte');
e.olvidaAntes(); ok(e.G.antes === 0, 'y lo puede descartar');

// ---------- 3: dos aparatos del dueño a la vez ----------
let t = await navegador('telefono'); await t.ponLlave(LLAVE);
t.a.setColors('m_logan', ['#00ff00']);
gh.alGuardar = () => { gh.doc = structuredClone(gh.doc); gh.doc.rev++; gh.doc.admin.off.push('car:m_spark'); gh.sha = 'otro'; }; // el otro aparato guarda justo antes
ok(await t.guarda() && gh.doc.admin.off.join() === 'car:m_kia_rio,car:m_spark' && gh.doc.admin.colors.m_logan && t.a.isOff('car:m_spark'), 'si dos aparatos guardan a la vez, quedan los dos cambios');
d.a.set('car:m_kia_rio', true); d.a.setText('nombre:m_aveo', ''); d.r.remove('salsa', 'f', 'f1'); await d.r.removeSong('s1');
ok(await d.guarda(), 'apagar, borrar un texto, una frase y una canción');
await new Promise((r) => setTimeout(r, 20));
e = await navegador('extrano');
ok(!e.a.isOff('car:m_kia_rio') && !e.a.text('nombre:m_aveo') && !e.r.view('salsa').f.length && !e.r.view('salsa').songs.length && e.a.isOff('car:m_spark') && e.a.colors('m_logan'), 'se quita para todos sin perder lo del otro aparato');
ok(!Object.keys(gh.archivos).length, 'el audio borrado se quita también');

// ---------- 4: se cae la red ----------
gh.cae = true;
d.a.set('car:m_duster', false);
ok(!(await d.guarda()) && d.G.estado === 'error' && /conexión/.test(d.G.error), 'sin red avisa que no se guardó');
let c = await navegador('extrano');
ok(c.a.isOff('car:m_spark'), 'y quien entra sin red a los ajustes usa los últimos que leyó');
gh.cae = false;
ok(await d.guarda() && gh.doc.admin.off.includes('car:m_duster'), 'al reintentar se guarda');
c = await navegador('nuevo', { incluido: { rev: 5, off: ['car:m_viejo'] } });
ok(!c.a.isOff('car:m_viejo') && c.a.isOff('car:m_duster'), 'lo que viene con el juego no tapa lo último guardado');

gh.vieja = { rev: 3, admin: { off: ['car:m_viejo'] }, radio: {} };
c = await navegador('dueno');
ok(c.a.isOff('car:m_duster') && !c.a.isOff('car:m_viejo'), 'al recargar justo después de guardar, no vuelve a verse lo de antes');
gh.vieja = null;

// ---------- 5: cambios mientras se guarda ----------
d.a.setFreq('m_aveo', 'sur', 3); d.r.save('perreo', 'f', { t: 'Uno', v: 'A' });
gh.alGuardar = () => { d.a.setFreq('m_aveo', 'sur', 4); d.a.set('car:m_taxi', false); d.r.save('perreo', 'f', { t: 'Dos', v: 'A' }); };
await d.guarda();
ok(d.G.pendientes === 3 && d.a.freq('m_aveo', 'sur') === 4, 'lo que se cambia mientras se guarda queda para la siguiente (' + d.G.pendientes + ')');
await d.guarda();
ok(d.G.pendientes === 0 && gh.doc.admin.freq.m_aveo.sur === 4 && gh.doc.admin.off.includes('car:m_taxi') && gh.doc.radio.st.perreo.f.map((q) => q.t).join() === 'Uno,Dos', 'y se guarda sola, sin repetir nada');

// ---------- 6: de la página de Claude, por el enlace ----------
const k = await navegador('claude', { host: 'x.claudeusercontent.com', incluido: { off: [] } });
ok(!k.puede && !k.a.isOff('car:m_duster'), 'la página de Claude usa la copia que trae');
k.a.setColors('m_vitara', ['#abcdef']); k.r.save('estero', 'f', { t: '¡Ñaño, qué fue!', v: 'B' });
const url = await k.enlaceDe();
ok(url.startsWith('https://oswaldofarith.github.io/estado-de-excepcion/?admin#ajustes='), 'su Admin arma un enlace');
gh.vieja = { rev: 0, admin: {}, radio: {} }; // recién guardado, GitHub todavía da la copia vieja
d = await navegador('dueno', { hash: url.slice(url.indexOf('#')) });
const antes = gh.puts;
ok(d.G.enlace === 2 && !d.a.colors('m_vitara') && gh.puts === antes, 'al abrirlo no se guarda ni se aplica nada sin su sí');
ok(await d.ponEnlace() && gh.doc.admin.colors.m_vitara[0] === '#abcdef' && gh.doc.radio.st.estero.f[0].t === '¡Ñaño, qué fue!' && !d.G.enlace && d.G.estado === 'quieto' && d.G.hora, 'dice que sí y queda para todos');
const malo = await navegador('dueno', { hash: '#ajustes=' + Buffer.from('basura').toString('base64url') });
ok(malo.G.enlace === 0, 'un enlace dañado no hace nada');
console.log(mal ? `${mal} fallas` : 'todo bien');
process.exit(mal ? 1 : 0);
