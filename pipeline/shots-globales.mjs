// Prueba en Chromium sin pantalla de los ajustes globales de Admin (src/globales.js), contra el GitHub de verdad y en una
// rama de prueba que se crea y se borra aquí: el dueño pone su llave y guarda lo que tenía en su navegador; otro jugador,
// que ya estaba jugando y nunca abrió Admin, lo recibe; uno que entra después también, con la canción; un extraño sin
// llave no puede; y el paso de los ajustes de la página de Claude por un enlace. Mide cuánto tarda en llegar.
// Uso (con el juego en http://localhost:4173/ y LLAVE = un token que escriba en el repositorio):
//   node pipeline/shots-globales.mjs capturas pc|tel
import { chromium } from 'playwright';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const out = process.argv[2] || 'capturas', size = process.argv[3] || 'pc', phone = size === 'tel';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/', LLAVE = process.env.LLAVE, RAMA = `ajustes-prueba-${process.env.GITHUB_RUN_ID || Date.now()}-${size}`;
const API = 'https://api.github.com/repos/oswaldofarith/estado-de-excepcion/';
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
async function gh(c, o = {}) {
  const r = await fetch(API + c, { ...o, headers: { Authorization: 'Bearer ' + LLAVE, Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`${c}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}
const doc = async () => JSON.parse(Buffer.from((await gh(`contents/ajustes.json?ref=${RAMA}`)).content, 'base64').toString());
// la rama de prueba, vacía como nace la de verdad
const tree = await gh('git/trees', { method: 'POST', body: JSON.stringify({ tree: [{ path: 'ajustes.json', mode: '100644', type: 'blob', content: '{"rev":0,"admin":{},"radio":{}}' }] }) });
const com = await gh('git/commits', { method: 'POST', body: JSON.stringify({ message: 'Rama de prueba de los ajustes', tree: tree.sha, parents: [] }) });
await gh('git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + RAMA, sha: com.sha }) });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', "aevalsrc='0.35*sin(2*PI*440*t)':s=44100:d=12", '-b:a', '96k', `/tmp/Los Panas - Tono ${size}.mp3`]);

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function gente(nombre, ls = null) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  if (ls) await ctx.addInitScript((d) => { if (location.protocol.startsWith('http') && !localStorage.getItem('puesto')) { localStorage.setItem('puesto', 1); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); } }, ls);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(nombre + ': ' + String(e).split('\n')[0]));
  page.on('console', (m) => { if (m.type() === 'error' && !/401|Failed to load resource/.test(m.text())) errors.push(nombre + ': ' + m.text().slice(0, 200)); });
  const P = { ctx, page,
    entra: async (q = `?ajustes=${RAMA}`) => { await page.goto('about:blank'); await page.goto(base + q, { waitUntil: 'domcontentloaded', timeout: 180000 }); await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 300000 }); },
    shot: (n) => page.screenshot({ path: `${out}/${size}-${n}.png`, timeout: 90000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0])),
    tap: async (sel) => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); await page.waitForTimeout(150); },
    franja: () => page.evaluate(() => document.querySelector('.adm-glob').textContent),
    espera: (re, ms = 60000) => page.waitForFunction((s) => new RegExp(s).test((document.querySelector('.adm-glob') || {}).textContent || ''), re.source, { timeout: ms }).then(() => true, () => false),
    ve: () => page.evaluate(() => { const { adminPrefs: a, radioPrefs: r } = window.__gye, v = r.view('salsa'); return { off: a.isOff('car:m_kia_rio'), col: a.colors('m_chevrolet_aveo'), manejo: a.manejo('m_chevrolet_aveo'), nombre: a.text('nombre:m_chevrolet_aveo'), pick: a.pick('m_deepal_propio'), freq: a.freq('ped:*', 'norte'), frase: v.f.map((q) => q.t), songs: v.songs.map((q) => q.t), own: a.own, rev: a.rev }; }) };
  return P;
}
let vmax = [200]; // los que valen en ese momento
const llego = (v) => v.off && v.col && v.col[0] === '#112233' && v.manejo && vmax.includes(v.manejo.vmax) && v.nombre === 'Mi Aveo de prueba' && v.pick === '#aa0000' && v.freq === 2 && v.frase.includes('Hola desde Admin');

try {
  const dueno = await gente('dueño', {
    'gye-admin': { own: true, sec: 2, pal: 2, off: ['car:m_kia_rio'], colors: { m_chevrolet_aveo: ['#112233'] }, freq: { 'ped:*': { norte: 2 } }, texts: { 'nombre:m_chevrolet_aveo': 'Mi Aveo de prueba' }, pick: { m_deepal_propio: '#aa0000' }, manejo: { m_chevrolet_aveo: { vmax: 200 } }, paint: {} },
    'gye-radio-admin': { st: { salsa: { f: [{ id: 'fprueba', t: 'Hola desde Admin', v: 'A' }] } }, songs: [], gone: [] } });
  const jugando = await gente('jugador');
  await jugando.entra();
  await jugando.page.evaluate(() => document.getElementById('play').click());
  await jugando.page.waitForTimeout(3000);
  check('un jugador que nunca abrió Admin empieza con el juego de siempre', !(await jugando.ve()).off);
  await jugando.shot('01-jugando');

  // ---------- el dueño ----------
  await dueno.entra(`?ajustes=${RAMA}&admin`);
  await dueno.page.waitForSelector('.adm-glob');
  check('su navegador conserva lo que tenía', llego(await dueno.ve()));
  check('la franja dice que solo lo ve él', /solo ves tú/.test(await dueno.franja()), await dueno.franja());
  await dueno.shot('02-sin-llave');
  await dueno.tap('.adm-glob [data-glob="llave"]');
  await dueno.shot('03-llave');
  const caja = await dueno.page.evaluate(() => { const r = document.querySelector('.adm-llave .caja').getBoundingClientRect(), a = document.querySelector('.adm-llave a.gh'); return { ok: r.left >= 0 && r.right <= innerWidth, href: a.href }; });
  check('la ventana de la llave cabe y su enlace es de GitHub', caja.ok && caja.href.startsWith('https://github.com/settings/personal-access-tokens/new?') && /contents=write/.test(caja.href), caja.href);
  await dueno.page.locator('[data-llave]').pressSequentially('github_pat_' + 'x1'.repeat(20));
  check('la caja recibe el teclado sin mover el panel', (await dueno.page.inputValue('[data-llave]')).length === 51);
  await dueno.tap('.adm-llave .pri');
  check('una llave falsa: GitHub la rechaza y lo dice', await dueno.page.waitForFunction(() => /no reconoce/.test(document.querySelector('.adm-llave .err').textContent), null, { timeout: 20000 }).then(() => true, () => false));
  await dueno.shot('04-llave-mala');
  await dueno.page.fill('[data-llave]', LLAVE);
  await dueno.tap('.adm-llave .pri');
  check('con la llave buena, pregunta antes de guardar lo de antes', await dueno.espera(/solo están en este navegador/), await dueno.franja());
  check('y todavía no guardó nada', (await doc()).rev === 0);
  await dueno.shot('05-con-llave');
  await dueno.tap('.adm-glob [data-glob="guarda"]');
  check('«Guardarlos para todos» guarda', await dueno.espera(/✓ Guardado para todos/), await dueno.franja());
  const t0 = Date.now(), d1 = await doc();
  check('quedó en GitHub, sin la llave', d1.rev > 0 && d1.admin.manejo.m_chevrolet_aveo.vmax === 200 && !JSON.stringify(d1).includes(LLAVE));
  await dueno.shot('06-guardado');
  // cambio suelto: se guarda solo
  await dueno.tap('.adm-tabs button:nth-child(5)');
  await dueno.page.setInputFiles('#admin [data-files]', `/tmp/Los Panas - Tono ${size}.mp3`).catch(() => {});
  if (!(await dueno.page.locator('#admin [data-files]').count())) { await dueno.tap('[data-sec="s"]'); await dueno.page.setInputFiles('#admin [data-files]', `/tmp/Los Panas - Tono ${size}.mp3`); }
  await dueno.page.waitForFunction(() => window.__gye.radioPrefs.view('salsa').songs.length === 1, null, { timeout: 60000 });
  let d2; for (let i = 0; i < 30; i++) { d2 = await doc(); if (d2.radio.songs && d2.radio.songs.length) break; await new Promise((r) => setTimeout(r, 1000)); }
  check('una canción nueva se sube y se guarda sola', !!(d2.radio.songs && d2.radio.songs[0] && d2.radio.songs[0].file), `${Math.round((Date.now() - t0) / 1000)} s`);
  await dueno.shot('07-cancion');
  await dueno.tap('[data-sec="p"]'); await dueno.shot('08-respaldo');

  // ---------- un extraño ----------
  const ext = await gente('extraño');
  await ext.entra(`?ajustes=${RAMA}&admin`);
  await ext.page.waitForSelector('.adm-glob');
  await ext.page.evaluate(() => { window.__gye.adminPrefs.set('car:m_chevrolet_aveo', false); window.__gye.adminPrefs.setManejo('m_chevrolet_aveo', 'vmax', 40); });
  await ext.page.waitForTimeout(6000);
  check('un extraño en Admin ve que lo suyo no vale para los demás', /solo ves tú/.test(await ext.franja()), await ext.franja());
  const st = await ext.page.evaluate(async ([api, r]) => { const u = `${api}contents/ajustes.json`, b = JSON.stringify({ message: 'x', branch: r, content: btoa('{}') }); return [(await fetch(u, { method: 'PUT', body: b })).status, (await fetch(u, { method: 'PUT', body: b, headers: { Authorization: 'Bearer github_pat_' + 'z'.repeat(40) } })).status]; }, [API, RAMA]);
  check('y GitHub no le deja escribir, ni sin llave ni con una inventada', st.every((s) => s === 401 || s === 403 || s === 404), st.join());
  const d3 = await doc();
  check('lo guardado sigue igual', d3.rev === d2.rev && !d3.admin.off.includes('car:m_chevrolet_aveo') && d3.admin.manejo.m_chevrolet_aveo.vmax === 200);
  await ext.shot('09-extrano');

  // ---------- la página de Claude: el enlace ----------
  await ext.entra('?admin');
  await ext.page.waitForSelector('.adm-glob');
  await ext.page.evaluate(() => { window.__gye.adminPrefs.setColors('m_renault_logan', ['#abcdef']); });
  await ext.page.waitForTimeout(1500);
  const href = await ext.page.waitForSelector('.adm-glob a', { timeout: 10000 }).then((a) => a.getAttribute('href'), () => '');
  check('donde no se puede guardar, da un enlace para llevar los ajustes', /\?admin#ajustes=[\w-]+$/.test(href), href.slice(0, 90));
  await ext.shot('10-sin-guardar');
  await dueno.entra(`?ajustes=${RAMA}&admin${href.slice(href.indexOf('#'))}`);
  check('al abrirlo pregunta antes de guardar', await dueno.espera(/Llegaron/) && !(await doc()).admin.colors.m_renault_logan, await dueno.franja());
  await dueno.shot('11-enlace');
  await dueno.tap('.adm-glob [data-glob="enlace"]');
  const si = await dueno.espera(/✓ Guardado para todos/), d4 = await doc(), h = await dueno.page.evaluate(() => location.hash);
  check('y con su sí queda para todos', si && (d4.admin.colors.m_renault_logan || [])[0] === '#abcdef' && !h, JSON.stringify([await dueno.franja(), d4.admin.colors, d4.rev, h.slice(0, 20), await dueno.page.evaluate(() => [window.__gye.adminPrefs.pendiente(), window.__gye.adminPrefs.rev])]));
  await dueno.shot('11-enlace-guardado');
  vmax.push(40); // el enlace trajo también lo que había cambiado el extraño; según la copia de GitHub llega lo de antes o lo de después

  // ---------- cuánto tarda en llegar a quien ya está jugando ----------
  const live = await jugando.page.waitForFunction(() => window.__gye.adminPrefs.isOff('car:m_kia_rio'), null, { timeout: 600000, polling: 1000 }).then(() => true, () => false);
  const v = await jugando.ve();
  check('a quien ya estaba jugando le llega sin recargar', live && llego(v), `${Math.round((Date.now() - t0) / 1000)} s ${JSON.stringify(v)}`);
  await jugando.shot('12-llego');
  const nuevo = await gente('nuevo');
  let n; for (let i = 0; i < 8; i++) { await nuevo.entra(); n = await nuevo.ve(); if (n.songs.length) break; await nuevo.page.waitForTimeout(45000); }
  check('quien entra por primera vez lo tiene todo, con la canción', llego(n) && n.songs.length === 1 && !n.own, `${Math.round((Date.now() - t0) / 1000)} s ${JSON.stringify(n)}`);
  const bytes = await nuevo.page.evaluate(async () => (await window.__gye.radioPrefs.audio(window.__gye.radioPrefs.view('salsa').songs[0])).byteLength).catch((e) => String(e));
  check('y la puede oír', bytes > 50000, bytes);
  check('ninguna dirección ni dato del jugador lleva la llave', !(await nuevo.page.evaluate(() => JSON.stringify({ ...localStorage }))).includes('ghs_'));
  check('sin errores en la página', !errors.length, errors.slice(0, 6).join(' | '));
} catch (e) { check('la prueba llegó al final', false, String(e.stack || e).slice(0, 600)); } finally {
  await browser.close();
  await gh(`git/refs/heads/${RAMA}`, { method: 'DELETE' }).catch((e) => console.log(e.message));
}
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
