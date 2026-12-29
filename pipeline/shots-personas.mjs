// Las dos secciones de la pestaña Personas del panel (src/admin.js), en Chromium sin pantalla: los personajes con nombre,
// el principal primero, y la gente que aparece por la ciudad. PARTE: pc (1440×900) o tel (390×844, táctil).
// Uso (con el juego servido en http://localhost:4173/): PARTE=pc node pipeline/shots-personas.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', parte = process.env.PARTE || 'pc', phone = parte === 'tel';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage(), errores = [];
page.on('pageerror', (e) => errores.push(String(e).split('\n')[0]));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|404/.test(m.text())) errores.push(m.text().slice(0, 200)); });
const espera = async (fn, arg, ms = 45000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const foto = async (n) => { try { await page.screenshot({ path: `${out}/${parte}-${n}.png`, timeout: 90000 }); } catch (e) { console.log('sin captura', n, String(e).split('\n')[0]); } };
const toca = (s) => (phone ? page.tap(s) : page.click(s));
const abre = async () => {
  await page.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await espera(() => !document.getElementById('admin').classList.contains('hidden'), null, 15000);
  await toca('#admin [data-tab="ped"]');
  return espera(() => window.__gye.admin.tab === 'ped', null, 5000);
};
const centra = (s) => page.evaluate((q) => { const el = document.querySelector(q); if (el) el.scrollIntoView({ block: 'center' }); return !!el; }, s);
const guardado = () => page.evaluate(() => JSON.parse(localStorage.getItem('gye-admin') || '{}'));
const lista = () => page.evaluate(() => [...document.querySelectorAll('#admin .adm-sec')].map((s) => ({ sec: s.dataset.sec, titulo: s.querySelector('h3').textContent, ids: [...s.querySelectorAll('.adm-row[data-id]')].map((r) => r.dataset.id), nombres: [...s.querySelectorAll('.adm-row[data-id] b')].map((r) => r.textContent) })));
const busca = async (t) => { await page.fill('#admin .adm-search', t); await page.waitForTimeout(250); return lista(); };

check('el panel se abre en Personas', await abre());
await page.waitForTimeout(1500);
await foto('01-personas');
const L = await lista(), [pj, calle] = L;
for (const s of L) console.log(`${s.titulo}: ${s.nombres.join(' · ')}`);
check('son dos secciones, los personajes primero', L.length === 2 && pj.sec === 'pj' && calle.sec === 'calle');
check('el protagonista es el primero y el que se ve al entrar', pj.ids[0] === 'hero' && (await page.evaluate(() => window.__gye.admin.cur.id)) === 'hero');
const CON = ['hero', 'baby', 'queen', 'diva', 'sweet', 'pelado', 'amigo-pelado', 'jj', 'pj:aracely', 'pj:charo', 'pj:kleber', 'pj:lalo', 'pj:karina', 'pj:vera'];
check('están todos los personajes con nombre, y nadie más', CON.every((q) => pj.ids.includes(q)) && pj.ids.length === CON.length, pj.ids.join(', '));
const todos = await page.evaluate(() => window.__gye.admin.items.filter((q) => q.tab === 'ped').map((q) => ({ id: q.id, t: q.toggle || null })));
check('la gente de la ciudad: todo lo que se apaga, la policía y quien pide un taxi', todos.filter((q) => q.t).every((q) => calle.ids.includes(q.id)) && calle.ids.includes('officer') && calle.ids.includes('hail') && todos.filter((q) => q.t).length === calle.ids.length - 2, calle.ids.join(', '));
check('nadie se queda fuera ni se repite', pj.ids.length + calle.ids.length === todos.length && new Set(todos.map((q) => q.id)).size === todos.length);
check('cuánta gente camina sigue ahí, con los peatones', await page.evaluate(() => document.querySelectorAll('#admin [data-sec="calle"] .adm-crowd [data-fid="ped:*"]').length === 8));

// ---------- los botones de cada sección ----------
const enVista = (k) => page.evaluate((q) => { const a = document.querySelector(`#admin [data-sec="${q}"] h3`).getBoundingClientRect(), l = document.querySelector('#admin .adm-list').getBoundingClientRect(); return { arriba: Math.abs(a.top - l.top) < 12, on: [...document.querySelectorAll('#admin .adm-secs .on')].map((b) => b.dataset.irsec).join() }; }, k);
for (const [k, n] of [['pj', '02-personajes'], ['calle', '03-peatones']]) {
  await toca(`#admin [data-irsec="${k}"]`);
  await page.waitForTimeout(400);
  const v = await enVista(k);
  check(`el botón lleva a la sección (${k}) y queda marcado`, v.arriba && v.on === k, JSON.stringify(v));
  await foto(n);
}
await centra('#admin [data-id="officer"]');
await page.waitForTimeout(400);
await foto('04-peatones-lista');

// ---------- cada personaje con su cuerpo ----------
for (const id of [...CON, 'officer', 'hail']) {
  await centra(`#admin [data-id="${id}"]`);
  await toca(`#admin [data-id="${id}"] .txt`);
  const con3d = id === 'pj:aracely' || id === 'pj:kleber' || !/^pj:|^officer|^hail/.test(id);
  const ok = await espera(([i, d]) => { const A = window.__gye.admin; if (A.cur.id !== i) return false; let n = 0; A.holder.traverse((o) => { if (o.isSkinnedMesh || (!d && o.isMesh)) n++; }); return n > 0; }, [id, con3d]);
  await page.evaluate(() => { const a = window.__gye.admin; a.controls.autoRotate = false; });
  await page.waitForTimeout(700);
  const q = await page.evaluate(() => ({ nombre: document.querySelector('#admin .adm-info .nm b').textContent, cam: !!document.querySelector('#admin [data-tool="walk"]'), brazo: !!(window.__gye.admin.model.userData || {}).arm }));
  check(`${q.nombre}: se ve su cuerpo`, ok && q.cam, JSON.stringify(q));
  await foto('p-' + id.replace(/\W+/g, '-'));
}
if (!phone) {
  // con las flechas se pasa de una sección a la otra sin saltarse a nadie
  await centra('#admin [data-id="pj:vera"]'); await toca('#admin [data-id="pj:vera"] .txt');
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
  check('la flecha sigue a la otra sección', (await page.evaluate(() => window.__gye.admin.cur.id)) === calle.ids[0]);
}

// ---------- el buscador ----------
let b = await busca('araceli'); check('buscar algo que no está', b.length === 0);
b = await busca('aracely'); check('buscar «aracely» ya no encuentra a nadie', b.length === 0);
b = await busca('chelita'); check('buscar «chelita»', b.length === 1 && b[0].ids[0] === 'pj:aracely', JSON.stringify(b.map((s) => s.nombres)));
b = await busca('policia'); check('buscar «policia» (sin tilde)', b.some((s) => s.sec === 'calle' && s.ids.includes('officer')) && b.some((s) => s.ids.includes('pj:vera')), JSON.stringify(b.map((s) => s.nombres)));
b = await busca('señora'); check('buscar «señora» sale en las dos, cada una con su título', b.length === 2, JSON.stringify(b.map((s) => s.nombres)));
await foto('05-buscar');
b = await busca(''); check('al borrar la búsqueda vuelve todo', b.length === 2 && b[0].ids.length + b[1].ids.length === todos.length);

// ---------- interruptores y frecuencias ----------
const apaga = async (id) => { await centra(`#admin [data-sw="${id}"]`); await toca(`#admin [data-sw="${id}"]`); await page.waitForTimeout(250); };
await apaga('ped:kid'); await apaga('p3d:hincha-emelec');
await centra('#admin [data-id="ped:woman"]'); await toca('#admin [data-id="ped:woman"] .txt'); await page.waitForTimeout(300);
await page.evaluate(() => { for (const [f, v] of [['ped:woman', 0], ['ped:*', 2]]) { const r = document.querySelector(`#admin [data-fid="${f}"][data-freq="norte"]`); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); } });
await foto('06-ajustes');
const igual = (g) => (g.off || []).includes('ped:kid') && (g.off || []).includes('p3d:hincha-emelec') && g.freq['ped:woman'].norte === 0 && g.freq['ped:*'].norte === 2;
check('apagar y cambiar la frecuencia se guarda', igual(await guardado()), JSON.stringify(await guardado()));
await abre(); await page.waitForTimeout(600);
const tras = await page.evaluate(() => { const A = window.__gye.admin, s = A.sample(3000, -1000, -6000).people; return { kid: A.isOn(A.items.find((q) => q.id === 'ped:kid')), s }; });
check('al recargar sigue igual y el juego lo respeta', igual(await guardado()) && !tras.kid && !tras.s.kid && !tras.s.woman, JSON.stringify(tras));
await toca('#admin [data-reset]'); await page.waitForTimeout(300);
check('«Encender todo» deja todo encendido', !((await guardado()).off || []).length);

// ---------- las otras pestañas no llevan los botones ----------
for (const t of ['car', 'bld', 'lug']) { await toca(`#admin [data-tab="${t}"]`); await page.waitForTimeout(400); check(`la pestaña ${t} sigue igual`, await page.evaluate(() => document.querySelector('#admin .adm-secs').classList.contains('hidden') && !document.querySelector('#admin .adm-sec') && document.querySelectorAll('#admin .adm-row[data-id]').length > 20)); }
if (phone) {
  await toca('#admin [data-tab="ped"]');
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(900);
  await toca('#admin [data-irsec="pj"]'); await page.waitForTimeout(400);
  await foto('07-acostado');
}
check('sin errores en la página', !errores.length, errores.slice(0, 4).join(' | '));
await browser.close();
console.log(bad ? `${bad} FALLAS` : 'todo bien');
process.exit(bad ? 1 : 0);
