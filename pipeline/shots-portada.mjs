// Prueba en Chromium sin pantalla de la pantalla de inicio: el título de la portada y su cinta quedan a la vista
// enteros (nada del menú encima) en ventanas de computadora, tabletas y celulares, de pie y acostados, con y sin
// partida guardada, cargando, confirmando «Partida nueva» y en un navegador que no deja guardar.
// Uso: node pipeline/shots-portada.mjs capturas   (BASE: el juego servido; ANTES=1: solo fotos, sin exigir nada)
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', antes = !!process.env.ANTES;
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = []; let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; if (!ok || antes) console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };

// 1536×714 a 1,25 es la ventana de la captura de Oswaldo: Windows al 125 %, equipo con pantalla táctil
const PC = [[1536, 714], [1536, 695], [1602, 871], [1920, 1080], [1920, 945], [1366, 768], [1366, 641], [1280, 720], [1280, 585], [1440, 900], [2560, 1305], [2560, 950], [3440, 1300], [1024, 700], [900, 860], [860, 900], [1000, 1000], [1600, 450]];
const TOUCH = [[844, 390], [844, 340], [932, 430], [740, 360], [667, 375], [568, 320], [915, 412], [390, 844], [390, 664], [360, 640], [320, 568], [430, 932], [768, 1024], [1024, 768], [820, 1180], [1180, 820], [1366, 1024]];
const PARTIDA = 'estado-de-excepcion.partida';

// dónde cae el título (con su cinta) en la pantalla, según cómo se dibuja la portada; medido sobre las imágenes
const medir = () => {
  const img = document.querySelector('#cover img'), W = innerWidth, H = innerHeight;
  const vert = matchMedia('(max-aspect-ratio: 1/1)').matches;
  const iw = vert ? 1080 : 1280, ih = vert ? 1920 : 720, k = Math.max(W / iw, H / ih);
  const [px, py] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
  const ox = (W - iw * k) * px, oy = (H - ih * k) * py;
  const t = vert ? [372, 322, 1010, 725] : [417, 224, 863, 509];
  const T = { l: ox + t[0] * k, t: oy + t[1] * k, r: ox + t[2] * k, b: oy + t[3] * k };
  const els = [...document.querySelectorAll('#start .menu *')].filter((e) => e.offsetParent && (e.tagName === 'BUTTON' || e.id === 'new-confirm' || (e.children.length <= 1 && e.textContent.trim())));
  const R = els.map((e) => { const r = e.getBoundingClientRect(); return { q: e.id || e.textContent.trim().slice(0, 24), l: r.left, t: r.top, r: r.right, b: r.bottom, w: e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 }; });
  const cruza = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  const at = document.getElementById('start-attrib').getBoundingClientRect(), A = { l: at.left, t: at.top + 1, r: at.right, b: at.bottom };
  const top = Math.min(...R.map((r) => r.t));
  return {
    entero: T.t >= 0 && T.l >= 0 && T.r <= W && T.b <= H,
    tapan: R.filter((r) => cruza(r, T)).map((r) => r.q), libre: Math.round(top - T.b),
    fuera: R.filter((r) => r.l < 0 || r.t < 0 || r.r > W || r.b > H).map((r) => r.q),
    pie: R.filter((r) => cruza(r, A)).map((r) => r.q),
    encima: R.flatMap((a, i) => R.slice(i + 1).filter((b) => cruza(a, b) && !(a.q === 'new-confirm' || b.q === 'new-confirm' || document.getElementById(a.q)?.contains(document.getElementById(b.q)))).map((b) => `${a.q}/${b.q}`)).filter((s) => !/^(save-info|loading)\/Partida|no deja/.test(s)),
    texto: document.querySelector('#start .menu').innerText.replace(/\s+/g, ' '),
  };
};

async function estado(tipo, nombre, sizes, { touch, dpr, preparar, guardada, sinGuardar, fotos }) {
  const ctx = await browser.newContext({ viewport: { width: sizes[0][0], height: sizes[0][1] }, deviceScaleFactor: dpr || 1, hasTouch: !!touch, isMobile: touch === 'tel' });
  if (guardada) await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [PARTIDA, guardada]);
  if (sinGuardar) await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.addStyleTag({ content: '#play { animation: none !important; transition: none !important; }' });
  const esTouch = await page.evaluate(() => document.body.classList.contains('touch'));
  if (preparar) await page.evaluate(preparar);
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    const m = await page.evaluate(medir), size = `${tipo} ${w}x${h} ${nombre}`;
    check(size, 'nada tapa el título ni la cinta', !m.tapan.length && m.libre >= 3, `libre ${m.libre} px ${m.tapan.join(', ')}`);
    check(size, 'el título sale entero', m.entero);
    check(size, 'el menú cabe en la pantalla y no se monta sobre sí mismo ni sobre el pie', !m.fuera.length && !m.pie.length && !m.encima.length, `fuera: ${m.fuera} · pie: ${m.pie} · encima: ${m.encima}`);
    check(size, 'sin plata, carro ni controles', !/\$\d[\d.]*,|Deepal (destr|al|calc)|Arrastra|controles|WASD/.test(m.texto), m.texto);
    if (!fotos || fotos.some((f) => f[0] === w && f[1] === h)) await page.screenshot({ path: `${out}/${tipo}-${nombre}-${w}x${h}.jpg`, type: 'jpeg', quality: 88, timeout: 90000 }).catch((e) => console.log('sin captura', String(e).split('\n')[0]));
  }
  check(`${tipo} ${nombre}`, 'sin errores', !errors.length, errors.slice(0, 2).join(' | '));
  console.log(`[${tipo} ${nombre}] cuerpo táctil: ${esTouch}`);
  return { ctx, page };
}

// una partida de verdad: se juega un momento, se golpea el carro y se guarda
let guardada;
{
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(2500);
  guardada = await page.evaluate((k) => { const g = window.__gye; g.wallet.add(63.6); g.saveGame.write(); return localStorage.getItem(k); }, PARTIDA);
  const d = JSON.parse(guardada); d.savedAt = Date.now() - 65 * 60000; if (d.car) d.car.dead = true; guardada = JSON.stringify(d);
  await ctx.close();
}

const F1 = [[1536, 714], [1280, 585], [1920, 1080]], F2 = [[844, 390], [390, 844], [1024, 768]];
{
  // la ventana de Oswaldo, a su escala, como equipo táctil y como PC corriente
  const a = await estado('oswaldo', 'guardada', [[1536, 714]], { touch: 'pc', dpr: 1.25, guardada }); await a.ctx.close();
  const b = await estado('oswaldo-sin-tactil', 'guardada', [[1536, 714]], { dpr: 1.25, guardada }); await b.ctx.close();
}
{
  const { ctx, page } = await estado('pc', 'guardada', PC, { guardada });
  if (!antes) {
    await page.setViewportSize({ width: 1536, height: 714 });
    const abre = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(200); const v = await page.evaluate(() => !document.getElementById('ctrls').classList.contains('hidden')); await page.keyboard.press('Escape'); await page.waitForTimeout(200); return v; };
    check('pc', 'F1 abre los controles desde la portada', await abre('F1'));
    check('pc', '? abre los controles desde la portada', await abre('?'));
    await page.click('#btn-info'); check('pc', 'Créditos abre', await page.evaluate(() => !document.getElementById('info').classList.contains('hidden'))); await page.keyboard.press('Escape');
    await page.click('#btn-new'); check('pc', '«Partida nueva» pregunta', await page.isVisible('#new-yes'));
    await page.click('#new-no'); check('pc', 'Cancelar vuelve al menú', await page.isVisible('#play') && await page.isVisible('#btn-new') && !(await page.isVisible('#new-yes')));
    await page.click('#play'); await page.waitForTimeout(2500);
    check('pc', 'Continuar entra al juego con la plata guardada', await page.evaluate(() => document.getElementById('start').classList.contains('hidden') && window.__gye.wallet.money > 60));
    await page.keyboard.press('o'); await page.waitForTimeout(1500);
    await page.click('#opts [data-go="controles"]'); await page.waitForTimeout(300);
    check('pc', 'jugando: Opciones → Controles y atajos', await page.isVisible('#ctrls [data-close]'));
    await page.screenshot({ path: `${out}/pc-controles-desde-opciones.jpg`, type: 'jpeg', quality: 85, timeout: 90000 }).catch(() => {});
  }
  await ctx.close();
}
{ const { ctx } = await estado('movil', 'guardada', TOUCH, { touch: 'tel', dpr: 2, guardada }); await ctx.close(); }
if (!antes) {
  const cargando = () => { document.getElementById('play').disabled = true; document.getElementById('loading').textContent = 'Cargando el mapa… (128)'; };
  const confirmar = () => document.getElementById('btn-new').click();
  for (const [tipo, sizes, touch, fotos] of [['pc', PC, null, F1], ['movil', TOUCH, 'tel', F2]]) {
    const o = { touch, dpr: touch ? 2 : 1, fotos };
    for (const [n, x] of [['nueva', {}], ['nueva-cargando', { preparar: cargando }], ['guardada-cargando', { guardada, preparar: cargando }], ['confirmar', { guardada, preparar: confirmar }], ['sin-guardar', { sinGuardar: true }]]) {
      const { ctx } = await estado(tipo, n, sizes, { ...o, ...x }); await ctx.close();
    }
  }
}
await browser.close();
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
console.log(`${results.length} pruebas, ${fails} fallas`);
if (fails && !antes) process.exit(1);
