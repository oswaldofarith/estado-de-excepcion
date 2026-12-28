// Prueba en Chromium sin pantalla del Great Wall Ora 5 con textura (pipeline/carros-tripo, hecho con Tripo H3.1): su
// modelo de cerca con ruedas, puertas, luces, colores, choques y arreglo; la versión de lejos; que salga en la calle y
// en el panel; y manejarlo de verdad (subir, acelerar, girar, frenar y bajar) en computadora y en teléfono.
// Las capturas «vista-*» repiten los ángulos de las imágenes de referencia, para ponerlas lado a lado.
// Uso (con el juego servido en http://localhost:4173/): PARTE=<pc-dia|pc-noche|tel-dia|tel-noche|maneja-pc|maneja-tel|panel> node pipeline/shots-ora5.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
const PARTE = process.env.PARTE || '', want = (p) => !PARTE || PARTE === p;
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; const line = `${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`; console.log(line); report.push(line); };
const sizes = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
async function open(size, q) {
  const ctx = await browser.newContext(sizes[size]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(3000);
  await page.evaluate(HELPERS);
  return { ctx, page, errors };
}
const save = (file, url) => fs.writeFileSync(`${out}/${file}`, Buffer.from(url.split(',')[1], 'base64'));
const shot = async (page, file) => { try { await page.screenshot({ path: `${out}/${file}`, timeout: 90000 }); } catch (e) { console.log('sin captura', file, String(e).split('\n')[0]); } };
// los mismos ayudantes de la prueba del Deepal y la Tahoe (poner un carro, armar hojas, abrir puertas, chocar)
const tripo = fs.readFileSync(new URL('./shots-tripo.mjs', import.meta.url), 'utf8');
const HELPERS = new Function(tripo.slice(tripo.indexOf('const HELPERS = () => {') + 'const HELPERS = () => {'.length, tripo.indexOf('\n};\n// vistas:')));

const ORA = 'm_great_wall_ora_5', GRIS = '#6d7378';
// [adelante, al costado (+ = a la derecha del carro), altura de la cámara, altura a la que mira, campo, mira más adelante]
const VISTAS = { frente: [13, 0, 1.0, 0.8, 12], izquierda: [0.01, -20, 1.0, 0.8, 15], atras: [-13, 0, 1.0, 0.8, 12], derecha: [0.01, 20, 1.0, 0.8, 15], arriba: [-0.2, 0.01, 20, 0, 15, -0.2], frente34: [7.6, -5.0, 3.6, 0.75, 27], atras34: [-7.6, -5.0, 3.6, 0.75, 27] };
const GOLPE = [[6.2, 4.2, 1.8, 0.8, 30], [-6.4, 4.2, 1.9, 0.85, 30], [-6.4, -4.2, 1.9, 0.85, 30]];
const PUERTAS = [[6.4, 4.6, 2.2, 0.85, 32], [3.4, -5.2, 1.7, 0.85, 36], [-1.2, -3.6, 1.5, 0.9, 52], [0.2, -10, 1.6, 0.9, 32]];

for (const size of ['pc', 'tel']) for (const [mom, hora] of [['dia', 11], ['noche', 20.5]]) {
  const tag = `${size}-${mom}`;
  if (!want(tag)) continue;
  const { ctx, page, errors } = await open(size, 'hora=' + hora);
  const sheet = (vs, cols, alone, w = 720, h = 450) => page.evaluate(([vs, cols, alone, w, h]) => window.__H.sheet(window.__car, vs, cols, w, h, alone), [vs, cols, alone, w, h]);
  const pon = (color) => page.evaluate(async ([tipo, color]) => {
    const g = window.__gye, H = window.__H, v = H.place(tipo, color);
    const ok = await H.waitLevel(v, 0, 90000), b = v.mesh.userData.body, box = new g.THREE.Box3().setFromBufferAttribute(b.geometry.attributes.position);
    return { ok, tris: H.tris(v), ruedas: (b.userData.wheels || []).length, puertas: Object.keys(H.openFrac(v)), tex: b.material.map ? b.material.map.image.width : 0, L: +(box.max.x - box.min.x).toFixed(2), W: +(box.max.z - box.min.z).toFixed(2), H: +box.max.y.toFixed(2), t: [v.t.L, v.t.W, v.t.H], ev: !!v.t.ev, nombre: v.t.model.name };
  }, [ORA, color]);
  const r = await pon(GRIS);
  check(`${tag}: modelo, textura, ruedas y puertas en su lugar y con su tamaño`, r.ok && r.tex > 0 && r.ruedas === 4 && r.puertas.length === 2 && Math.abs(r.L - r.t[0]) < 0.1 && Math.abs(r.H - r.t[2]) < 0.16 && r.W < r.t[1] + 0.35 && r.ev, JSON.stringify(r));
  await page.waitForTimeout(1500);
  for (const [n, v] of Object.entries(VISTAS)) save(`vista-${n}-${tag}.jpg`, await sheet([v], 1, mom === 'dia', 1200, n === 'frente' || n === 'atras' ? 960 : 620));
  save(`calle-${tag}.jpg`, await sheet([VISTAS.frente34, VISTAS.atras34], 2, false));
  if (mom === 'dia') {
    const lv = await page.evaluate(async () => { const H = window.__H, v = window.__car, p = window.__gye.player, x = p.pos.x, z = p.pos.z, o = {}; p.pos.x = v.pos.x + 50; p.pos.z = v.pos.z; let l = 0; for (let i = 0; i < 80 && l === 0; i++) { await H.sleep(250); l = H.level(v); } o.lejos = [l, !!v.mesh.userData.body.material.map, (v.mesh.userData.body.userData.wheels || []).length, H.tris(v)]; o.foto = H.sheet(v, [[7.6, -5, 3.6, 0.75, 27], [-7.6, -5, 3.6, 0.75, 27]], 2, 720, 450, true); p.pos.x = x; p.pos.z = z; o.cerca = await H.waitLevel(v, 0, 30000); o.map = !!v.mesh.userData.body.material.map; return o; });
    save(`lejos-${tag}.jpg`, lv.foto); delete lv.foto;
    check(`${tag}: a 50 m usa el liviano y de cerca vuelve el suyo`, lv.lejos[0] !== 0 && !lv.lejos[1] && lv.lejos[2] === 0 && lv.cerca && lv.map, JSON.stringify(lv));
    // «puertas»: las dos, abiertas y cerradas
    const mueve = (t, fin) => page.evaluate(async ([t, fin]) => { const g = window.__gye, H = window.__H, v = window.__car; g.swingDoor(v, 1, t); g.swingDoor(v, -1, t); for (let i = 0; i < 200; i++) { const f = H.openFrac(v); if (fin ? f[1] > 0.97 && f[-1] > 0.97 : !f[1] && !f[-1]) break; await H.sleep(150); } return H.openFrac(v); }, [t, fin]);
    const ab = await mueve(900, true);
    check(`${tag}: abre las dos puertas de adelante`, ab[1] > 0.97 && ab[-1] > 0.97, JSON.stringify(ab));
    save(`puertas-${tag}.jpg`, await sheet(PUERTAS, 2, true));
    const ce = await mueve(-1, false);
    check(`${tag}: y las cierra`, ce[1] === 0 && ce[-1] === 0, JSON.stringify(ce));
    await page.evaluate(() => { window.__H.crash(window.__car); });
    await page.waitForTimeout(2500);
    save(`chocado-${tag}.jpg`, await sheet(GOLPE, 3, true));
    const q = await page.evaluate(async () => { const g = window.__gye, H = window.__H, v = window.__car, b = v.mesh.userData.body, m0 = !!b.material.map, dent = !!b.userData.dentGeo, faros = b.userData.broken ? b.userData.broken.f.filter(Boolean).length : 0; g.damage.char(v); await H.sleep(1500); const m1 = !!b.material.map; v.burnt = v.fire = false; g.damage.repair(v); await H.sleep(1500); return { dent, faros, m0, m1, m2: !!b.material.map, dent2: !!b.userData.dentGeo, lv: H.level(v) }; });
    check(`${tag}: se abolla, se le rompe un faro, se quema y al arreglarlo queda como nuevo`, q.dent && q.faros > 0 && q.m0 && !q.m1 && q.m2 && !q.dent2 && q.lv === 0, JSON.stringify(q));
    save(`arreglado-${tag}.jpg`, await sheet(GOLPE, 3, true));
    for (const col of ['#a51f24', '#1f3a68', '#16181b', '#f3f3f0']) { const o = await pon(col); check(`${tag}: de color ${col}`, o.ok); save(`color-${tag}-${col.slice(1)}.jpg`, await sheet(GOLPE, 3, true)); }
    await pon(GRIS);
    // sale en la calle: el sorteo del tráfico y los que ya andan por ahí
    const calle = await page.evaluate((tipo) => { const g = window.__gye, T = g.traffic; const n = {}; for (const v of T.vehicles) if (v.t.model) n[v.t.model.id] = (n[v.t.model.id] || 0) + 1; return { tipos: Object.keys(n).length, ora: n[tipo] || 0, existe: !!g.CAR_TYPES[tipo] }; }, ORA);
    check(`${tag}: está entre los carros del juego`, calle.existe, JSON.stringify(calle));
  }
  const peso = await page.evaluate(async () => { const g = window.__gye, H = window.__H, i = g.renderer.info, v = window.__car; const m = async () => ({ fps: await H.fps(4000), triangulos: i.render.triangles, dibujos: i.render.calls }); const con = await m(); v.mesh.visible = false; const sin = await m(); v.mesh.visible = true; return { con, sin }; });
  check(`${tag}: peso en pantalla`, peso.con.triangulos - peso.sin.triangulos < 45000, JSON.stringify(peso));
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- manejarlo ----------
for (const size of ['pc', 'tel']) {
  if (!want('maneja-' + size)) continue;
  const tag = 'maneja-' + size, tel = size === 'tel';
  const { ctx, page, errors } = await open(size, 'hora=11');
  await page.evaluate(async ([tipo, gris]) => {
    const g = window.__gye, H = window.__H, c = g.ownCar, T = g.traffic;
    // toma el puesto del carro propio, que se va lejos, y se queda la calle libre
    const v = H.place(tipo, gris, 0.01);
    T.removeVehicle(c);
    for (const o of [...T.vehicles]) if (o !== v && o.driver === 'ai' && !o.metro && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 160) T.removeVehicle(o);
    await H.waitLevel(v, 0, 90000);
    H.stand(v, 0, -2.4); g.setView(true);
  }, [ORA, GRIS]);
  await page.waitForTimeout(1500);
  await shot(page, `${tag}-1-a-pie.png`);
  if (tel) await page.tap('#btn-enter'); else { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('KeyE'); }
  const abre = await page.waitForFunction(() => window.__H.openFrac(window.__car)[-1] > 0.4, null, { timeout: 90000, polling: 100 }).then(() => true, () => false);
  await shot(page, `${tag}-2-subiendo.png`);
  const sube = await page.waitForFunction(() => window.__gye.player.vehicle === window.__car, null, { timeout: 90000 }).then(() => true, () => false);
  check(`${tag}: abre la puerta y se sube`, abre && sube, JSON.stringify({ abre, sube }));
  await page.waitForTimeout(2000);
  await shot(page, `${tag}-3-adentro.png`);
  // el camino que hace, cómo giran y cómo doblan las ruedas
  await page.evaluate(() => { const v = window.__car, m = (window.__m = { max: 0, giro: 0, dobla: 0, d0: [v.pos.x, v.pos.z] }); const f = () => { const w = v.mesh.userData.body.userData.wheels; m.max = Math.max(m.max, v.absSpeed || 0); if (w && w.length) { if (m.r !== undefined && Math.abs(w[0].rotation.z - m.r) > 1e-4) m.giro++; m.r = w[0].rotation.z; m.dobla = Math.max(m.dobla, Math.abs(w[0].rotation.y)); m.atras = Math.max(m.atras || 0, Math.abs(w[2].rotation.y)); } if (!m.stop) requestAnimationFrame(f); }; f(); });
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__m.max > 7, null, { timeout: 60000 }).catch(() => {});
  await shot(page, `${tag}-4-manejando.png`);
  await page.keyboard.down('KeyA'); await page.waitForTimeout(1200);
  save(`${tag}-5-doblando.jpg`, await page.evaluate(() => window.__H.sheet(window.__car, [[6.5, -4.2, 1.5, 0.7, 30], [6.5, 4.2, 1.5, 0.7, 30]], 2, 720, 450, false)));
  await page.keyboard.up('KeyA'); await page.keyboard.up('KeyW');
  const fps = await page.evaluate(() => window.__H.fps(4000));
  await page.keyboard.down('Space'); await page.waitForTimeout(3500); await page.keyboard.up('Space');
  const m = await page.evaluate(() => { const v = window.__car, m = window.__m; m.stop = true; return { max: +m.max.toFixed(1), giro: m.giro, dobla: +m.dobla.toFixed(2), atras: m.atras, anduvo: +Math.hypot(v.pos.x - m.d0[0], v.pos.z - m.d0[1]).toFixed(1), nivel: window.__H.level(v) }; });
  check(`${tag}: acelera, las ruedas giran y las de adelante doblan`, m.max > 5 && m.giro > 5 && m.dobla > 0.1 && m.atras === 0 && m.anduvo > 6 && m.nivel === 0, JSON.stringify({ ...m, fps }));
  // y chocar de verdad contra un carro parado adelante
  await page.evaluate(() => { const g = window.__gye, v = window.__car, T = g.traffic, fx = Math.cos(v.heading), fz = Math.sin(v.heading); v.vel.x = v.vel.z = 0; const o = new v.constructor(T.world, 'm_chevrolet_sail', v.pos.x + fx * 11, v.pos.z + fz * 11, v.heading + 0.5); T.addVehicle(o); window.__otro = o; });
  await page.keyboard.down('KeyW');
  const choca = await page.waitForFunction(() => !!window.__car.mesh.userData.body.userData.dentGeo, null, { timeout: 60000 }).then(() => true, () => false);
  await page.keyboard.up('KeyW');
  save(`${tag}-6-choque.jpg`, await page.evaluate(() => window.__H.sheet(window.__car, [[5.5, -6.5, 2.6, 0.7, 36], [5.5, 6.5, 2.6, 0.7, 36]], 2, 720, 450, false)));
  check(`${tag}: al chocar manejando se abolla`, choca);
  await page.evaluate(() => { const v = window.__car; v.vel.x = v.vel.z = 0; });
  if (tel) await page.tap('#btn-enter'); else await page.keyboard.press('KeyE');
  const baja = await page.waitForFunction(() => !window.__gye.player.vehicle, null, { timeout: 90000 }).then(() => true, () => false);
  await page.waitForTimeout(2500);
  await shot(page, `${tag}-7-abajo.png`);
  const lado = await page.evaluate(() => { const v = window.__car, p = window.__gye.player, dx = p.pos.x - v.pos.x, dz = p.pos.z - v.pos.z; return +(dz * Math.cos(v.heading) - dx * Math.sin(v.heading)).toFixed(2); });
  check(`${tag}: se baja por la puerta del conductor`, baja && lado < -0.9, 'lado ' + lado);
  check(`${tag}: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------- el panel de administración ----------
if (want('panel')) for (const size of ['pc', 'tel']) {
  const { ctx, page, errors } = await open(size, 'en=seminario&hora=11');
  const o = await page.evaluate(async (id) => {
    const a = window.__gye.admin, H = window.__H;
    if (!a.isOpen) a.open('car');
    await H.sleep(800);
    const it = a.catalog().find((q) => q.id === id);
    if (!it) return null;
    a.show(it); a.paintList(true);
    for (let i = 0; i < 300 && (a.waitDetail || !a.hasDoors); i++) await H.sleep(200);
    return { name: it.name, sub: it.sub, doors: a.hasDoors, cuantos: a.catalog().filter((q) => /ora 5/i.test(q.name)).length, credito: window.__gye.options.credits().filter((c) => /ora_5/.test(c.id)).map((c) => c.title) };
  }, 'car:' + ORA);
  check(`${size} administración: el Ora 5 se ve con su modelo, una sola vez y con su crédito`, !!o && /Ora 5/.test(o.name) && o.doors === 'puertas' && o.cuantos === 1 && o.credito.length === 1, JSON.stringify(o));
  await page.waitForTimeout(6000);
  await shot(page, `panel-${size}.png`);
  check(`${size} administración: sin errores en la consola`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
fs.writeFileSync(`${out}/resumen${PARTE ? '-' + PARTE : ''}.txt`, report.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} pruebas fallaron` : 'todo bien');
process.exit(fails ? 1 : 0);
