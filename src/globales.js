// Los ajustes de Admin valen para todos los que juegan. Viven en la rama «ajustes» del repositorio del juego, que no
// tiene código, solo datos: ajustes.json ({ rev, admin, radio }) y los audios de la radio en radio/.
//
// Leer: cualquiera, sin cuenta, de raw.githubusercontent.com (GitHub guarda esa copia unos 5 minutos). El juego los
// lee al cargar y cada 2 minutos mientras se juega, y los aplica en vivo. Si no llegan, valen los últimos que leyó
// este navegador y, si no hay, los que vienen con el juego (public/admin.json y public/radio, que trae al publicar
// pipeline/traer-ajustes.mjs).
//
// Guardar: solo con una llave de GitHub que puede escribir en el repositorio. La crea su dueño, la pega en Admin y
// queda en ese navegador (localStorage 'gye-llave'); no está en el código ni en los datos. Es GitHub el que la
// comprueba en cada guardado: sin ella, abrir Admin no cambia nada a los demás. Al guardar se lee primero lo último
// que haya y se le ponen encima solo los cambios de aquí, para no pisar lo guardado desde otro aparato.
//
// La página de Claude no puede hablar con otros sitios: usa la copia que viene con el juego y su Admin solo puede
// pasar sus cambios, por un enlace, al Admin de la página de GitHub.
import { adminPrefs, clean as limpia } from './adminprefs.js';
import { radioPrefs, audioStore, clean as limpiaRadio } from './radioprefs.js';
import { pon, cambios, cuantos } from './ajustes-mezcla.js';
import { songFile } from './radiozip.js';

export const REPO = 'oswaldofarith/estado-de-excepcion', SITIO = 'https://oswaldofarith.github.io/estado-de-excepcion/';
const KEY = 'gye-llave', COPIA = 'gye-globales', ENLACE = 'gye-ajustes-enlace', CADA = 120e3, ESPERA = 2500;
const L = globalThis.location || { hostname: '', search: '', hash: '' };
const aqui = L.hostname === new URL(SITIO).hostname;
// en una máquina de pruebas se lee solo si se pide una rama: ?ajustes=rama-de-prueba
const prueba = /^(localhost|127\.0\.0\.1)$/.test(L.hostname) ? new URLSearchParams(L.search).get('ajustes') : null;
const RAMA = prueba && /^[\w-]+$/.test(prueba) ? prueba : 'ajustes';
export const puede = aqui || !!prueba;
const RAW = `https://raw.githubusercontent.com/${REPO}/${RAMA}/`, API = `https://api.github.com/repos/${REPO}/`;
// la página de GitHub donde se crea la llave, con el nombre, el permiso y la duración ya puestos
export const CREAR = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: 'Admin de Estado de Excepción', description: 'Guarda los ajustes de Admin para todos los jugadores', target_name: REPO.split('/')[0], expires_in: '366', contents: 'write' });
export const BORRAR = 'https://github.com/settings/personal-access-tokens';

const lee = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const deja = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } };
const claro = (t, x = {}) => Object.assign(new Error(t), { claro: t, ...x });
const docDe = (d) => (d && typeof d === 'object' && Number.isFinite(+d.rev) ? { rev: Math.max(0, Math.floor(+d.rev)), admin: limpia(d.admin), radio: limpiaRadio(d.radio) } : null);

// ---------- leer ----------
async function baja() {
  const r = await fetch(RAW + 'ajustes.json', { cache: 'no-cache' }); // pregunta siempre si hay algo nuevo; si no, GitHub contesta en unos bytes
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return docDe(await r.json());
}
function pone(doc, raiz = RAW) {
  if (!doc || !adminPrefs.setBase({ rev: doc.rev, ...doc.admin })) return false;
  radioPrefs.setBase(doc.radio, doc.rev, raiz);
  if (puede) deja(COPIA, JSON.stringify(doc));
  return true;
}
const primera = puede ? baja().catch(() => null) : Promise.resolve(null); // se pide apenas carga la página

// al cargar el juego, antes de armar la ciudad; incluido: lo que viene con el juego
export async function arranca(incluido, radio) {
  const rev = Math.max(0, +(incluido && incluido.rev) || 0);
  adminPrefs.setBase(incluido);
  Promise.resolve(radio).then((d) => { if (d) radioPrefs.setBase(d, rev); });
  if (!puede) return;
  let copia = null;
  try { copia = docDe(JSON.parse(lee(COPIA))); } catch { /* copia rota: se baja otra */ }
  const d = await Promise.race([primera, new Promise((ok) => setTimeout(ok, ESPERA))]);
  if (!d) primera.then(pone); // tarda: el juego sigue con lo que tiene y se aplica al llegar
  await radio;
  pone(d && !(copia && copia.rev > d.rev) ? d : copia); // GitHub puede dar todavía una copia más vieja que la que este navegador ya leyó o guardó
}

let ultima = Date.now(), pausa = () => false;
async function mira() {
  if (document.hidden || pausa() || G.estado === 'guardando') return;
  ultima = Date.now();
  const d = await baja().catch(() => null);
  if (d && d.rev > adminPrefs.rev && !pausa()) pone(d);
}
// mientras se juega; en(): true si conviene esperar (el panel abierto)
export function vigila(en) {
  if (!puede) return;
  pausa = en || pausa;
  setInterval(mira, CADA);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultima > 45e3) mira(); });
}

// ---------- guardar ----------
const oyentes = [];
let llave = puede ? lee(KEY) : null, reloj = null, otra = false;
export const G = {
  estado: 'quieto', // quieto, espera (hay cambios y se guardan en unos segundos), guardando, error
  error: '', hora: null,
  get llave() { return !!llave; },
  get pendientes() { return cuantos(adminPrefs.pendiente()) + radioPrefs.pendientes; },
  // cambios de antes, hechos en este navegador, que esperan un sí para guardarse para todos
  get viejos() { return adminPrefs.viejos || radioPrefs.viejos; },
  get antes() { return cuantos(adminPrefs.antes()) + radioPrefs.cuentaAntes(); },
  get enlace() { const e = leeEnlace(); return e ? cuantos(e.admin) + cuentaRadio(e.radio) : 0; },
  onChange(f) { oyentes.push(f); },
  llega: null, // se llama si al guardar entró algo que otro aparato había guardado antes
};
const pinta = (estado, error = '') => { G.estado = estado; G.error = error; for (const f of oyentes) f(); };

async function api(k, camino, o = {}) {
  let r;
  try {
    r = await fetch(API + camino, { cache: 'no-store', ...o, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + k, ...(o.headers || {}) } });
  } catch { throw claro('No hay conexión con GitHub.'); }
  if (r.ok) return r.status === 204 ? null : r.json();
  const t = await r.json().catch(() => ({}));
  const m = r.status === 401 ? 'GitHub no reconoce la llave: puede haber vencido. Crea otra y pégala aquí.'
    : r.status === 403 || r.status === 404 ? 'Esa llave no tiene permiso para guardar en el juego. Revisa que sea del repositorio estado-de-excepcion y con el permiso «Contents: Read and write».'
      : r.status === 429 ? 'GitHub pide esperar unos minutos.' : `GitHub no dejó guardar (${r.status}).`;
  throw claro(m, { status: r.status, detalle: String(t.message || '') });
}
const b64 = (blob) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1] || ''); f.onerror = () => no(f.error); f.readAsDataURL(blob); });
const texto = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
const JSN = { 'Content-Type': 'application/json' };

// comprueba la llave escribiendo un dato suelto, que no cambia ningún archivo, y la deja en este navegador
export async function ponLlave(k) {
  k = String(k || '').trim();
  if (!puede) throw claro('Aquí no se puede guardar para todos.');
  if (/^ghp_/.test(k)) throw claro('Esa llave abre toda tu cuenta de GitHub. Usa la del botón de arriba, que solo sirve para este juego.');
  if (!prueba && !/^github_pat_\w{20,}$/.test(k)) throw claro('Eso no parece la llave: empieza con «github_pat_».');
  await api(k, 'git/blobs', { method: 'POST', headers: JSN, body: JSON.stringify({ content: 'prueba de la llave de Admin', encoding: 'utf-8' }) });
  llave = k;
  const ok = deja(KEY, k);
  pinta('quieto');
  if (!G.viejos && G.pendientes) pronto();
  return ok;
}
export function quitaLlave() { llave = null; clearTimeout(reloj); deja(KEY, null); pinta('quieto'); }

async function remoto(k) {
  const f = await api(k, `contents/ajustes.json?ref=${RAMA}`);
  const d = docDe(JSON.parse(texto(f.content)));
  if (!d) throw claro('El archivo de ajustes guardado no se entiende: avísale a Claude antes de seguir.');
  return { sha: f.sha, d };
}
async function subeAudios(k) {
  for (const s of [...radioPrefs.songs]) {
    if (s.file) continue;
    const b = await audioStore.get(s.id).catch(() => null);
    if (!b) throw claro(`Falta el audio de «${s.t}»: bórrala de la radio y súbela otra vez.`);
    const file = songFile(s);
    try {
      await api(k, `contents/radio/${file}`, { method: 'PUT', headers: JSN, body: JSON.stringify({ message: 'Canción desde Admin', branch: RAMA, content: await b64(new Blob([b])) }) });
    } catch (e) { if (e.status !== 422) throw e; } // ya había subido en un intento anterior
    radioPrefs.subida(s.id, file);
  }
}
// los audios que ya no usa nadie se quitan de la rama; si falla, no pasa nada
async function limpiaAudios(k, viejas, nuevas) {
  const quedan = new Set(nuevas.map((s) => s.file)), fuera = viejas.map((s) => s.file).filter((f) => f && !quedan.has(f));
  if (!fuera.length) return;
  const l = await api(k, `contents/radio?ref=${RAMA}`);
  for (const f of l) if (fuera.includes(f.name)) await api(k, `contents/radio/${f.name}`, { method: 'DELETE', headers: JSN, body: JSON.stringify({ message: 'Canción quitada desde Admin', branch: RAMA, sha: f.sha }) });
}

export function pronto(ms = 2500) {
  if (!llave || G.viejos) return pinta(G.estado === 'guardando' ? 'guardando' : 'quieto');
  clearTimeout(reloj);
  if (G.estado === 'guardando') { otra = true; return; }
  reloj = setTimeout(guarda, ms);
  pinta('espera');
}
export async function guarda() {
  clearTimeout(reloj);
  if (!llave) return false;
  if (G.estado === 'guardando') { otra = true; return false; }
  adminPrefs.confirma(); radioPrefs.confirma();
  if (!G.pendientes) { pinta('quieto'); return true; }
  const k = llave;
  otra = false;
  pinta('guardando');
  try {
    await subeAudios(k);
    for (let i = 0; ; i++) {
      const { sha, d } = await remoto(k);
      // lo último de la radio, con lo de aquí encima
      radioPrefs.setBase(d.radio, Math.max(d.rev, adminPrefs.rev), RAW);
      const foto = adminPrefs.datos(), doc = { rev: Math.max(d.rev + 1, adminPrefs.rev + 1, Date.now()), admin: limpia(pon(d.admin, adminPrefs.pendiente())), radio: radioPrefs.exportAll() };
      doc.radio.songs = doc.radio.songs.filter((s) => s.file); // la que se acaba de agregar va en la próxima
      try {
        await api(k, 'contents/ajustes.json', { method: 'PUT', headers: JSN, body: JSON.stringify({ message: 'Ajustes desde Admin', branch: RAMA, sha, content: await b64(new Blob([JSON.stringify(doc, null, 1)])) }) });
      } catch (e) { if ((e.status === 409 || e.status === 422) && i < 4) { await new Promise((f) => setTimeout(f, 700 * (i + 1))); continue; } throw e; } // alguien guardó en ese momento: se lee y se intenta otra vez
      adminPrefs.guardado({ rev: doc.rev, ...doc.admin }, foto);
      radioPrefs.guardado(doc.radio, doc.rev);
      deja(COPIA, JSON.stringify(doc));
      G.hora = new Date();
      if (G.llega && cuantos(cambios(foto, limpia(doc.admin)))) G.llega();
      limpiaAudios(k, d.radio.songs, doc.radio.songs).catch((e) => console.warn('audios viejos', e));
      break;
    }
  } catch (e) {
    if (!e.claro) console.warn(e);
    pinta('error', e.claro || 'No se pudo guardar para todos.');
    return false;
  }
  pinta('quieto');
  if (otra || G.pendientes) pronto(800);
  return true;
}
adminPrefs.onEdit(() => pronto());
radioPrefs.onEdit(() => pronto());
if (globalThis.addEventListener) addEventListener('beforeunload', (e) => { if (llave && (G.estado === 'guardando' || G.estado === 'espera')) { guarda(); e.preventDefault(); e.returnValue = ''; } });

// ---------- lo que quedó aparte: guardarlo o descartarlo ----------
export function ponAntes() { const c = adminPrefs.antes(); if (c) adminPrefs.poneCambios(c); radioPrefs.poneAntes(); adminPrefs.olvidaAntes(); radioPrefs.olvidaAntes(); return guarda(); }
export function olvidaAntes() { adminPrefs.olvidaAntes(); radioPrefs.olvidaAntes(true); pinta(G.estado, G.error); }

// ---------- de una página a otra, en el enlace (#ajustes=…): solo viaja en la dirección, no pasa por ningún servidor ----------
const flujo = async (b, T, f) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new T(f))).arrayBuffer());
const cuentaRadio = (r) => Object.values((r && r.st) || {}).reduce((a, s) => a + Object.values(s).reduce((n, v) => n + (Array.isArray(v) ? v.length : 1), 0), 0);
export async function enlaceDe() {
  const a = { ...adminPrefs.antes(), ...adminPrefs.pendiente() }, r = radioPrefs.export(), v = radioPrefs.antes(), st = { ...((v && v.st) || {}), ...r.st };
  const d = { admin: a, radio: { st } };
  if (!cuantos(a) && !cuentaRadio(d.radio)) return null;
  const z = await flujo(new TextEncoder().encode(JSON.stringify(d)), CompressionStream, 'deflate-raw');
  let s = '';
  for (const x of z) s += String.fromCharCode(x);
  return `${SITIO}?admin#ajustes=${btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
function leeEnlace() { try { const d = JSON.parse(lee(ENLACE)); return d && d.admin ? d : null; } catch { return null; } }
// llegó un enlace así: queda aparte hasta que se diga que sí (cualquiera puede armar uno)
export async function traeEnlace() {
  const m = /^#ajustes=([\w-]{4,200000})$/.exec(L.hash);
  if (!m || !puede) return false;
  try {
    const z = Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const t = new TextDecoder().decode(await flujo(z, DecompressionStream, 'deflate-raw')), d = JSON.parse(t);
    const r = limpiaRadio({ st: d.radio && d.radio.st });
    history.replaceState(null, '', L.pathname + L.search);
    return deja(ENLACE, JSON.stringify({ admin: d.admin && typeof d.admin === 'object' ? d.admin : {}, radio: r }));
  } catch (e) { console.warn('enlace de ajustes', e); return false; }
}
export const olvidaEnlace = () => { deja(ENLACE, null); pinta(G.estado, G.error); };
export async function ponEnlace() {
  const e = leeEnlace();
  if (!e) return false;
  adminPrefs.poneCambios(e.admin);
  radioPrefs.poneAntes(e.radio);
  deja(ENLACE, null);
  return guarda();
}
