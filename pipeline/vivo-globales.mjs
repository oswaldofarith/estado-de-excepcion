// Revisa, en la página ya publicada, que Admin está listo para guardar para todos: lee la rama «ajustes», pide la llave,
// no guarda nada de un extraño y GitHub no le deja escribir. No cambia nada de nadie.
// Uso: node pipeline/vivo-globales.mjs capturas pc|tel   (BASE = la dirección del juego)
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas', size = process.argv[3] || 'pc', phone = size === 'tel';
const base = process.env.BASE || 'https://oswaldofarith.github.io/estado-de-excepcion/', RAW = 'https://raw.githubusercontent.com/oswaldofarith/estado-de-excepcion/ajustes/ajustes.json';
fs.mkdirSync(out, { recursive: true });
let fails = 0;
const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${n} ${x}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const errors = [], leidos = [];
  page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
  page.on('response', (r) => { if (r.url().startsWith(RAW)) leidos.push(r.status()); });
  const antes = await (await fetch(RAW, { cache: 'no-store' })).text();
  await page.goto(base + '?admin', { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForSelector('.adm-glob', { timeout: 300000 });
  check('la página publicada lee los ajustes de todos', leidos.includes(200), leidos.join());
  await page.screenshot({ path: `${out}/vivo-${size}-1.png`, timeout: 90000 });
  await page.evaluate(() => window.__gye.adminPrefs.set('car:m_kia_rio', false));
  await page.waitForTimeout(1500);
  check('lo que cambia un extraño queda solo en su navegador', /solo ves t/.test(await page.evaluate(() => document.querySelector('.adm-glob').textContent)), await page.evaluate(() => document.querySelector('.adm-glob').textContent));
  await page.evaluate(() => document.querySelector('.adm-glob [data-glob="llave"]').click());
  await page.waitForSelector('.adm-llave input', { timeout: 20000 });
  check('pide la llave, con el enlace para crearla', (await page.evaluate(() => document.querySelector('.adm-llave a').href)).startsWith('https://github.com/settings/personal-access-tokens/new?'));
  await page.screenshot({ path: `${out}/vivo-${size}-2.png`, timeout: 90000 });
  const st = await page.evaluate(async () => (await fetch('https://api.github.com/repos/oswaldofarith/estado-de-excepcion/contents/ajustes.json', { method: 'PUT', body: JSON.stringify({ message: 'x', branch: 'ajustes', content: btoa('{}') }) })).status);
  check('GitHub no le deja escribir', st === 401 || st === 403 || st === 404, st);
  check('los ajustes de todos siguen igual', (await (await fetch(RAW, { cache: 'no-store' })).text()) === antes);
  check('sin errores en la página', !errors.length, errors.join(' | '));
} catch (e) { check('la prueba llegó al final', false, String(e.stack || e).slice(0, 500)); }
await browser.close();
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
