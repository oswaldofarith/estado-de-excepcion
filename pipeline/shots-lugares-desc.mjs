// Prueba en Chromium sin pantalla del aviso de los lugares (hud.js): al llegar a un lugar se ve solo su nombre;
// la descripción se abre al tocar o hacer clic en el nombre y se cierra al tocarlo otra vez. En computadora y en
// teléfono (con el joystick táctil encima de la pantalla).
// Uso (con el juego servido en http://localhost:4173/): node pipeline/shots-lugares-desc.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const shot = async (page, path) => { try { await page.screenshot({ path, timeout: 90000 }); } catch (e) { console.log('sin captura', path, String(e).split('\n')[0]); } };

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=media' },
  { name: 'tel', viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=baja' },
  { name: 'tel-vertical', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=baja' },
];

const toastState = (page) => page.evaluate(() => {
  const t = document.getElementById('toast');
  const b = t.querySelector('b.lugar'), d = t.querySelector('.lugar-desc');
  const r = b ? b.getBoundingClientRect() : null;
  // qué hay en la pantalla en los dos extremos del nombre (en el teléfono el joystick cubre la mitad izquierda)
  const hit = r ? [r.left + 6, r.right - 6].map((x) => { const e = document.elementFromPoint(x, r.top + r.height / 2); return !!e && !!e.closest('#toast b.lugar'); }) : [];
  return {
    shown: t.classList.contains('show'), open: t.classList.contains('abierto'),
    name: b ? b.textContent : '', hasDesc: !!d, descShown: !!d && d.offsetHeight > 0,
    descLen: d ? d.textContent.length : 0, visible: t.innerText.replace(/\s+/g, ' ').trim(), hit, timer: window.__gye.cityMap.hud.toastTimer,
  };
});

// toca el nombre: en el teléfono, con el dedo en el borde izquierdo del nombre (la parte que queda sobre el joystick)
async function touchName(page, size) {
  // si otro aviso tapó el del lugar, lo vuelve a sacar (y lo deja abierto o cerrado como estaba)
  const again = await page.evaluate(() => {
    if (document.querySelector('#toast.show b.lugar')) return '';
    const h = window.__gye.cityMap.hud, i = h.lastInfo, was = (window.__toasts || []).slice(-3).join(' | ');
    if (i) { h.placeToast(i); h.toastTimer = 4; }
    return was || 'sin aviso';
  });
  if (again) console.log(`  (${size.name}: el aviso del lugar se había reemplazado: ${again})`);
  if (!size.hasTouch) return page.click('#toast b.lugar');
  const r = await page.evaluate(() => { const b = document.querySelector('#toast b.lugar').getBoundingClientRect(); return { x: b.left + 10, y: b.top + b.height / 2 }; });
  await page.touchscreen.tap(r.x, r.y);
}

for (const size of sizes) {
  const ctx = await browser.newContext(size);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await page.goto(`${base}?en=faro&hora=13&${size.q}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    await page.click('#play');
    await page.waitForFunction(() => window.__gye && window.__gye.cityMap && window.__gye.cityMap.hud, null, { timeout: 60000 });
    await page.waitForTimeout(4000);
    // anota los avisos que salen (otro aviso, p. ej. un mensaje del teléfono, reemplaza al del lugar)
    await page.evaluate(() => { const h = window.__gye.cityMap.hud, t = h.toast.bind(h); window.__toasts = []; h.toast = (m, ...r) => { window.__toasts.push(String(m).replace(/<[^>]+>/g, ' ').slice(0, 90)); if (window.__soloLugar && !/class="lugar/.test(m)) return; return t(m, ...r); }; });
    // vuelve a disparar el aviso del lugar donde está parado el personaje
    // mientras se prueba, los mensajes del teléfono no tapan el aviso del lugar
    await page.evaluate(() => { const h = window.__gye.cityMap.hud; h.lastInfo = null; window.__soloLugar = true; });
    await page.waitForFunction(() => document.querySelector('#toast.show b.lugar'), null, { timeout: 20000 });
    // el aviso dura unos segundos y las capturas con WebGL por software tardan: que no se vaya durante la prueba
    await page.evaluate(() => { window.__gye.cityMap.hud.toastTimer = 90; });
    await page.waitForTimeout(500);
    const a = await toastState(page);
    check(`${size.name}: el aviso muestra el nombre del lugar`, a.shown && a.name.length > 0, `«${a.name}»`);
    check(`${size.name}: la descripción está escondida`, a.hasDesc && !a.descShown && !a.open, `visible: «${a.visible.slice(0, 120)}»`);
    check(`${size.name}: el nombre se puede tocar en todo su ancho`, a.hit.length === 2 && a.hit.every(Boolean), JSON.stringify(a.hit));
    await shot(page, `${out}/${size.name}-1-solo-nombre.png`);
    await page.evaluate(() => { window.__gye.cityMap.hud.toastTimer = 4; }); // abrirla le da tiempo para leer
    await touchName(page, size);
    await page.waitForTimeout(400);
    const b = await toastState(page);
    check(`${size.name}: al tocar el nombre se abre la descripción`, b.shown && b.open && b.descShown, `«${b.visible.slice(0, 160)}»`);
    check(`${size.name}: queda tiempo para leerla`, b.timer >= 5 + b.descLen / 15 - 1, `${b.timer.toFixed(1)} s`);
    await shot(page, `${out}/${size.name}-2-con-descripcion.png`);
    await page.evaluate(() => { window.__gye.cityMap.hud.toastTimer = 30; });
    await touchName(page, size);
    await page.waitForTimeout(400);
    const c = await toastState(page);
    check(`${size.name}: al tocarlo otra vez se cierra y se va al ratito`, !c.open && !c.descShown && c.timer <= 3, `${c.timer.toFixed(1)} s`);
    // un aviso que no es de un lugar sigue igual
    await page.evaluate(() => { window.__soloLugar = false; window.__gye.cityMap.hud.toast('<b>Llegaste a tu destino</b>Malecón 2000', 5); });
    const d = await page.evaluate(() => document.getElementById('toast').innerText.replace(/\s+/g, ' ').trim());
    check(`${size.name}: los demás avisos se ven completos`, /Llegaste a tu destino Malecón 2000/.test(d), `«${d}»`);
    // cuando el aviso se va, el nombre ya no recibe toques (no tapa el joystick ni la pantalla)
    await page.evaluate(() => { const h = window.__gye.cityMap.hud; h.placeToast({ name: 'Prueba', desc: 'Descripción de prueba.' }); h.toastTimer = 0.05; });
    await page.waitForTimeout(1200);
    const e = await page.evaluate(() => { const t = document.getElementById('toast'), b = t.querySelector('b'), r = b.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { shown: t.classList.contains('show'), blocks: !!el && !!el.closest('#toast') }; });
    check(`${size.name}: el aviso escondido no ataja los toques`, !e.shown && !e.blocks, JSON.stringify(e));
  } catch (err) {
    check(`${size.name}: la prueba corrió`, false, String(err).split('\n')[0]);
  }
  check(`${size.name}: sin errores en la página`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
