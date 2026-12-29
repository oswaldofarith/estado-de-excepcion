// La pestaña Vehículos del panel (src/admin.js): la lista a la derecha, el modelo girando a la izquierda y las opciones
// del que se escoge debajo del modelo, nunca dentro de la lista. En Chromium sin pantalla.
// PARTE: pc (1440×900), tableta (820×1180), acostado (844×390) o tel (390×664, lo que deja ver Safari en un iPhone de pie).
// PARTE=antes-…: solo captura cómo se ve en BASE (el juego publicado), sin exigir nada.
// Uso (con el juego servido en http://localhost:4173/): PARTE=pc node pipeline/shots-vehiculos.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', P0 = process.env.PARTE || 'pc', antes = P0.startsWith('antes-'), parte = P0.replace('antes-', '');
const [w, h] = { pc: [1440, 900], tableta: [820, 1180], acostado: [844, 390], tel: [390, 664] }[parte], toque = parte !== 'pc', dePie = parte === 'tel';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const ctx = await browser.newContext(toque ? { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
const page = await ctx.newPage(), errores = [];
page.on('pageerror', (e) => errores.push(String(e).split('\n')[0]));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|404/.test(m.text())) errores.push(m.text().slice(0, 200)); });
const espera = async (fn, arg, ms = 45000) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const foto = async (n) => { try { await page.screenshot({ path: `${out}/${parte}-${n}.png`, timeout: 90000 }); } catch (e) { console.log('sin captura', n, String(e).split('\n')[0]); } };
const toca = async (s) => { await (toque ? page.tap(s, { timeout: 15000 }) : page.click(s, { timeout: 15000 })); await page.waitForTimeout(250); };
const cargado = () => espera(() => document.querySelector('#admin .adm-loading').classList.contains('hidden'));
const abre = async () => {
  await page.goto(base + '?admin&hora=11', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  return espera(() => !document.getElementById('admin').classList.contains('hidden'), null, 15000);
};
const guardado = () => page.evaluate(() => JSON.parse(localStorage.getItem('gye-admin') || '{}'));
const aLista = async () => { if (dePie && !antes && (await page.evaluate(() => document.getElementById('admin').classList.contains('ver-opts')))) await toca('#admin [data-ver="lista"]'); };
const escoge = async (id) => {
  await aLista();
  const s = `#admin .adm-list [data-id="${id}"]`;
  await page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'center' }), s);
  await toca(s + ' .txt');
  await espera((i) => window.__gye.admin.cur.id === i, id, 5000);
  await cargado();
  await page.waitForTimeout(700);
};
const HAVAL = 'car:m_haval_h6', M = 'm_haval_h6';

check('el panel se abre', await abre());
await page.waitForTimeout(2500);
await foto('01-abre');
if (antes) {
  await escoge(HAVAL); await foto('02-escogido');
  await page.evaluate(() => { const e = document.querySelector('#admin .adm-edit'); if (e) e.scrollIntoView({ block: 'start' }); });
  await page.waitForTimeout(300); await foto('03-opciones');
  await escoge('veh:propio'); await foto('04-tu-carro');
  await browser.close(); process.exit(0);
}

// ---------- dónde queda cada cosa ----------
const mide = () => page.evaluate(() => {
  const R = (s) => { const e = document.querySelector('#admin ' + s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), ve: getComputedStyle(e).visibility === 'visible' && r.width > 0 && r.height > 0 }; };
  return { visor: R('.adm-view'), lista: R('.adm-list'), opts: R('.adm-opts'), seg: R('.adm-seg'), nombre: R('.adm-opts .txtin'), cab: R('.adm-opts .cab'), dentro: document.querySelectorAll('#admin .adm-list .adm-edit').length, ancho: document.documentElement.scrollWidth, W: innerWidth, H: innerHeight };
});
// el modelo proyectado en el visor, dando la vuelta entera: ¿cabe en la franja libre?
const cabe = () => page.evaluate(() => {
  const a = window.__gye.admin, c = a.camera, b = a.boxOf(a.model), V = a.$.view, p = c.position.clone(), q = c.quaternion.clone(), t = a.controls.target.clone(), v = p.clone(), W = V.clientWidth, H = V.clientHeight;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const d = p.clone().sub(t);
  for (let i = 0; i < 24; i++) {
    const g = (i / 24) * Math.PI * 2; c.position.set(t.x + d.x * Math.cos(g) - d.z * Math.sin(g), t.y + d.y, t.z + d.x * Math.sin(g) + d.z * Math.cos(g)); c.lookAt(t); c.updateMatrixWorld(true);
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { v.set(x, y, z).project(c); const X = ((v.x + 1) / 2) * W, Y = ((1 - v.y) / 2) * H; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
  }
  c.position.copy(p); c.quaternion.copy(q); c.updateMatrixWorld(true);
  const G = V.querySelector('.adm-tools'), T = G.getBoundingClientRect(), top = T.top - V.getBoundingClientRect().top;
  return { x0: Math.round(x0), x1: Math.round(x1), y0: Math.round(y0), y1: Math.round(y1), W, H, botones: Math.round(top), alLado: getComputedStyle(G).flexDirection === 'column' };
});
const bien = (q) => q.x0 >= -1 && q.x1 <= q.W + 1 && q.y0 >= -1 && q.y1 <= (q.alLado ? q.H : q.botones) + 1 && (q.x1 - q.x0 > q.W * 0.6 || q.y1 - q.y0 > (q.alLado ? q.H : q.botones) * 0.6);
const gira = async () => { const f = () => page.evaluate(() => { const c = window.__gye.admin.camera.position; return Math.atan2(c.x, c.z); }); const a = await f(); for (let i = 0; i < 10; i++) { await page.waitForTimeout(1000); if (Math.abs((await f()) - a) > 0.01) return true; } return false; };

let m = await mide();
check('nada se sale de la pantalla', m.ancho <= m.W, JSON.stringify([m.ancho, m.W]));
if (dePie) check('de pie: el modelo arriba y debajo la lista', m.visor.y < m.seg.y && m.seg.b <= m.lista.y && m.lista.ve && !m.opts.ve && m.visor.b - m.visor.y >= 165 && m.lista.b - m.lista.y >= 190, JSON.stringify(m));
else {
  check('la lista está a la derecha y el modelo a la izquierda', m.visor.r <= m.lista.x && m.visor.x === 0 && m.lista.ve, JSON.stringify(m));
  check('las opciones están debajo del modelo, no en la lista', m.opts.y >= m.visor.b - 1 && m.opts.r <= m.lista.x && m.opts.ve && m.visor.b - m.visor.y >= m.H * 0.3, JSON.stringify(m));
}
check('el modelo gira solo al abrir', await gira());

await escoge(HAVAL);
m = await mide();
check('al escoger uno salen sus opciones debajo del modelo', m.dentro === 0 && m.opts.ve && m.cab.ve && m.nombre && m.opts.y >= m.visor.b - 1 && m.visor.ve && m.cab.y >= m.opts.y - 1 && m.cab.y < m.H - 40, JSON.stringify(m));
if (dePie) check('y los colores se ven sin bajar', await page.evaluate(() => [...document.querySelectorAll('#admin .adm-opts .chip')].every((c) => c.getBoundingClientRect().bottom <= innerHeight)));
if (dePie) check('y el modelo sigue a la vista', m.visor.b - m.visor.y >= 185 && m.opts.b <= m.H + 1 && !m.lista.ve, JSON.stringify(m));
let q = await cabe();
check('el carro se ve entero y grande, sin que lo tapen los botones', bien(q), JSON.stringify(q));
check('sigue girando al escoger otro', await gira());
await foto('02-escogido');
const grandes = await page.evaluate(() => [...document.querySelectorAll('#admin .adm-opts button, #admin .adm-opts .add, #admin .adm-tools button, #admin .adm-seg button')].filter((b) => !b.hidden && b.offsetParent && !b.matches('.lnk')).map((b) => { const r = b.getBoundingClientRect(); return [b.textContent.trim() || b.className, Math.round(r.width), Math.round(r.height)]; }).filter((b) => b[2] < 32 || b[1] < 36));
check('los botones se tocan cómodos', !grandes.length, JSON.stringify(grandes));

// ---------- color ----------
const E = '#admin .adm-opts';
const ver = (s) => page.evaluate((k) => { const e = document.querySelector(k); if (e) e.scrollIntoView({ block: 'center' }); }, s);
const pinta = () => page.evaluate(() => window.__gye.admin.view.paint);
const otro = await page.evaluate((e) => [...document.querySelectorAll(e + ' .chip:not(.on) [data-paint]')][3].dataset.paint, E);
await ver(`${E} [data-paint="${otro}"]`); await toca(`${E} [data-paint="${otro}"]`); await cargado();
check('tocar un color lo pone en el modelo y queda marcado', (await pinta()) === otro && (await guardado()).paint[M] === otro && (await page.evaluate(([e, c]) => document.querySelector(`${e} [data-paint="${c}"]`).parentElement.classList.contains('on') && document.querySelectorAll(e + ' .chip.on').length === 1, [E, otro])), otro);
// el selector abierto: se ve en el modelo antes de escogerlo, sin guardarse; al escoger queda uno solo
const selector = (tipo, c) => page.evaluate(([e, t, v]) => { const i = document.querySelector(e + ' [data-coladd]'); i.value = v; i.dispatchEvent(new Event(t, { bubbles: true })); }, [E, tipo, c]);
const n0 = await page.evaluate((e) => document.querySelectorAll(e + ' .chip').length, E);
await selector('input', '#ff00aa');
check('moviendo el selector el modelo cambia al instante', await espera(() => window.__gye.admin.view.paint === '#ff00aa', null, 5000));
check('sin guardarse todavía', !((await guardado()).colors || {})[M] && (await guardado()).paint[M] === otro);
for (const c of ['#ff00aa', '#e91e63', '#00a86b']) { await selector('input', c); await selector('change', c); await page.waitForTimeout(200); }
await cargado();
let g = await guardado();
check('al escoger se agrega ese color, y solo ese', g.colors[M].length === n0 + 1 && g.colors[M].includes('#00a86b') && !g.colors[M].includes('#ff00aa') && (await pinta()) === '#00a86b', JSON.stringify(g.colors[M]));
await foto('03-color-nuevo');
await toca(`${E} [data-paint="${otro}"]`);
await ver(`${E} .quitar`); await toca(`${E} .quitar`); await cargado();
g = await guardado();
check('«Quitar este color» quita el que se ve', !g.colors[M].includes(otro) && g.colors[M].length === n0 && (await pinta()) === '#00a86b', JSON.stringify(g.colors[M]));

// ---------- nombre ----------
const N = `${E} input[data-text="nombre:${M}"]`;
await ver(N);
await page.focus(N); await page.fill(N, ''); await page.keyboard.type('El Tanque');
const vivo = await page.evaluate(([e, id]) => [document.querySelector(e + ' .cab b').textContent, document.querySelector(`#admin .adm-list [data-id="${id}"] b`).textContent], [E, HAVAL]);
check('el nombre cambia arriba y en la lista mientras se escribe', vivo.every((t) => t === 'El Tanque'), JSON.stringify(vivo));
await page.keyboard.press('Enter');
check('con Enter se cierra el teclado y el panel sigue', await page.evaluate(() => document.activeElement.tagName !== 'INPUT' && window.__gye.admin.isOpen));
await foto('04-nombre');

// ---------- frecuencia, y apagar y encender ----------
const F = `${E} [data-freq="centro"]`;
await ver(F);
await page.evaluate((s) => { const r = document.querySelector(s); r.value = 0; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }, F);
check('cuánto sale en un sector', (await guardado()).freq[M].centro === 0 && (await page.evaluate((s) => document.querySelector(s).parentElement.querySelector('output').textContent, F)) === 'Nunca');
await foto('05-frecuencia');
await toca(`${E} [data-cabsw]`);
const sws = () => page.evaluate((id) => [document.querySelector('#admin .adm-opts [data-cabsw]').getAttribute('aria-checked'), document.querySelector(`#admin .adm-list [data-sw="${id}"]`).getAttribute('aria-checked')].join(), HAVAL);
check('apagarlo desde sus opciones: también en la lista, y se guarda', (await sws()) === 'false,false' && (await guardado()).off.includes(HAVAL), await sws());
await foto('06-apagado');

// ---------- recargar ----------
check('recargar', await abre());
await page.waitForTimeout(800);
await escoge(HAVAL);
g = await guardado();
check('al recargar sigue todo', g.texts['nombre:' + M] === 'El Tanque' && g.off.includes(HAVAL) && g.freq[M].centro === 0 && (await pinta()) === '#00a86b' && (await page.inputValue(N)) === 'El Tanque' && (await sws()) === 'false,false', JSON.stringify(g));
await toca(`${E} [data-cabsw]`);
check('encenderlo otra vez', (await sws()) === 'true,true' && !(await guardado()).off.includes(HAVAL));
for (const [s, n] of [['[data-textreset]', 'el nombre'], ['[data-colreset]', 'los colores'], ['[data-freqreset]', 'la frecuencia']]) {
  await ver(`${E} ${s}`); await toca(`${E} ${s}`);
  check(`volver ${n} a lo del juego, y el enlace se esconde`, await page.evaluate((k) => document.querySelector(k).hidden, `${E} ${s}`));
}
g = await guardado();
check('no quedó nada cambiado', !Object.keys(g.texts).length && !Object.keys(g.colors).length && !Object.keys(g.freq).length, JSON.stringify(g));

// ---------- tu carro ----------
await escoge('veh:propio');
const mio = await page.evaluate((e) => [...document.querySelectorAll(e + ' .chip:not(.on) [data-paint]')][2].dataset.paint, E);
await ver(`${E} [data-paint="${mio}"]`); await toca(`${E} [data-paint="${mio}"]`); await cargado();
check('tu carro toma el color que se toca', (await guardado()).pick.m_deepal_propio === mio && (await pinta()) === mio && !(await page.evaluate((e) => document.querySelector(e + ' [data-freq], ' + e + ' [data-cabsw]'), E)), mio);
await page.evaluate((e) => { document.querySelector(e).scrollTop = 0; }, E);
await foto('07-tu-carro');
await ver(`${E} [data-colreset]`); await toca(`${E} [data-colreset]`);
check('y vuelve al plateado', (await pinta()) === '#c5cacf' && !Object.keys((await guardado()).pick).length);

// ---------- uno largo y uno que no se edita ----------
await escoge('veh:metro');
await espera(() => !window.__gye.admin.waitFull, null, 45000);
await page.waitForTimeout(600);
q = await cabe();
check('el articulado cabe entero', bien(q), JSON.stringify(q));
check('el que no se puede cambiar dice por qué', await page.evaluate((e) => /Siempre activo/.test(document.querySelector(e + ' .fijo').textContent) && !document.querySelector(e + ' .adm-edit'), E));
await foto('08-articulado');

// ---------- buscar, solo los de Tripo y las reglas ----------
await aLista();
const filas = () => page.evaluate(() => [...document.querySelectorAll('#admin .adm-list .adm-row[data-id]')].map((r) => r.dataset.id));
await page.fill('#admin .adm-search', 'aveo'); await page.waitForTimeout(250);
check('buscar', (await filas()).includes('car:m_chevrolet_aveo') && (await filas()).length < 5, (await filas()).join());
await page.fill('#admin .adm-search', '');
await toca('#admin [data-tripo]');
const tri = await filas();
check('«Hechos con Tripo» deja solo esos', tri.length > 3 && tri.length < 30 && tri.includes(HAVAL), String(tri.length));
await foto('09-hechos-con-tripo');
await toca('#admin [data-tripo]');
await page.evaluate(() => { document.querySelector('#admin .adm-list').scrollTop = 0; });
await toca('#admin details.adm-rules summary');
check('las reglas del juego se despliegan', await page.evaluate(() => [...document.querySelectorAll('#admin [data-rule]')].filter((b) => b.getBoundingClientRect().height > 10).length === 4));
await toca('#admin [data-rule="juego:lluvia"]');
check('una regla se apaga y siguen desplegadas', (await guardado()).off.includes('juego:lluvia') && await page.evaluate(() => document.querySelector('#admin details.adm-rules').open));
await foto('10-reglas');
await toca('#admin [data-rule="juego:lluvia"]'); await toca('#admin details.adm-rules summary');
if (dePie) {
  await page.evaluate(() => { document.querySelector('#admin .adm-list').scrollTop = 900; }); await page.waitForTimeout(200);
  const id = await page.evaluate(() => { const L = document.querySelector('#admin .adm-list').getBoundingClientRect(); return [...document.querySelectorAll('#admin .adm-list .adm-row[data-id]')].find((r) => r.getBoundingClientRect().top > L.top + 10 && r.getBoundingClientRect().bottom < L.bottom - 10).dataset.id; });
  const y0 = await page.evaluate(() => document.querySelector('#admin .adm-list').scrollTop);
  await toca(`#admin .adm-list [data-id="${id}"] .txt`); await toca('#admin [data-ver="lista"]');
  const y1 = await page.evaluate(() => document.querySelector('#admin .adm-list').scrollTop);
  check('al volver a la lista está donde se la dejó', y0 > 300 && Math.abs(y1 - y0) < 8, `${y0} → ${y1}`);
  await foto('11-lista');
}
// un toque en el interruptor de la lista no cambia de lugar lo que se ve
if (dePie) { await aLista(); const id = HAVAL; await ver(`#admin .adm-list [data-sw="${id}"]`); await toca(`#admin .adm-list [data-sw="${id}"]`); check('apagar desde la lista no saca de la lista', !(await page.evaluate(() => document.getElementById('admin').classList.contains('ver-opts')))); await toca(`#admin .adm-list [data-sw="${id}"]`); }

// ---------- voltear la pantalla ----------
if (parte === 'tel' || parte === 'acostado') {
  await escoge(HAVAL);
  await page.setViewportSize({ width: h, height: w }); await page.waitForTimeout(900);
  q = await cabe();
  check('al voltear el celular el carro sigue entero', bien(q), JSON.stringify(q));
  await foto('12-volteado');
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);
}

// ---------- las otras pestañas siguen como estaban ----------
for (const t of ['ped', 'bld', 'lug']) {
  await toca(`#admin [data-tab="${t}"]`); await page.waitForTimeout(900);
  const o = await page.evaluate(() => { const v = (s) => { const e = document.querySelector('#admin ' + s), r = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && r.height > 0; }; return { visor: v('.adm-view'), lista: v('.adm-list'), nm: !!document.querySelector('#admin .adm-info .nm b'), opts: v('.adm-opts'), seg: v('.adm-seg'), chip: v('.adm-chip'), reglas: document.querySelectorAll('#admin div.adm-rules [data-rule]').length }; });
  check(`${t}: con su visor, su ficha y su lista de siempre`, o.visor && o.lista && o.nm && !o.opts && !o.seg && !o.chip && o.reglas === 4, JSON.stringify(o));
  await foto('otra-' + t);
}
await toca('#admin [data-tab="rad"]'); await page.waitForTimeout(400);
check('rad: la radio ocupa el panel', await page.evaluate(() => getComputedStyle(document.querySelector('#admin .adm-radio')).display === 'block' && getComputedStyle(document.querySelector('#admin .adm-opts')).display === 'none'));
await toca('#admin [data-tab="car"]'); await page.waitForTimeout(700);
m = await mide();
check('de vuelta en Vehículos todo sigue en su sitio', m.visor.ve && (m.opts.ve || m.lista.ve) && bien(await cabe()), JSON.stringify(m));
await toca('#admin [data-close]'); await page.waitForTimeout(300);
check('cerrar', await page.evaluate(() => document.getElementById('admin').classList.contains('hidden')));
check('sin errores en la página', !errores.length, errores.slice(0, 4).join(' | '));
await browser.close();
console.log(bad ? `${bad} FALLAS` : 'todo bien');
process.exit(bad ? 1 : 0);
