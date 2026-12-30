// Los modelos retirados (pipeline/smoke-retirados.mjs), en Chromium sin pantalla.
// Uso (con el juego en BASE y el de antes, que todavía los tiene, en ANTES): node pipeline/shots-retirados.mjs <carpeta> <parte> [tel]
//  partida  en el juego de antes te subes a cada uno de los ocho y se guarda; esa misma partida se abre en el de ahora
//  calle    el tráfico, los taxis y los parqueos en varios sitios: ninguno retirado, y tantos carros como antes
//  listas   la pantalla de créditos y el catálogo del panel
import { chromium } from 'playwright';
import fs from 'node:fs';
const IDS = ['m_chevrolet_sail', 'm_hyundai_grand_i10', 'm_nissan_versa', 'm_chevrolet_tracker', 'm_chery_tiggo_7_pro', 'm_kia_sonet', 'm_hyundai_creta', 'm_kia_picanto'];
const RE = /Sail|Picanto|Sonet|Creta\b|Versa\b|Tracker|Tiggo 7|i10\b/i;
const [out = 'capturas', parte = 'partida', op] = process.argv.slice(2), tel = op === 'tel';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/', antes = process.env.ANTES || '';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errores = [], pre = `${tel ? 'tel' : 'pc'}-${parte}`, KEY = 'estado-de-excepcion.partida';
let fallas = 0;
const check = (n, ok, x = '') => { if (!ok) fallas++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); };
const abre = async (url, init, arg) => {
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(300000);
  const mio = url.startsWith(base);
  page.on('pageerror', (e) => { if (mio) errores.push(String(e.stack || e)); });
  page.on('console', (m) => { if (mio && m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text() + ' ' + (m.location().url || '')); });
  page.on('response', (r) => { if (mio && r.status() >= 400 && !/terrain\.bin$/.test(r.url())) errores.push(r.status() + ' ' + r.url()); });
  if (init) await page.addInitScript(init, arg);
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled);
  return page;
};
const juega = async (page) => { if (tel) await page.tap('#play'); else await page.click('#play'); await page.waitForTimeout(3500); };
const foto = (page, n) => page.screenshot({ path: `${out}/${pre}-${n}.jpg`, type: 'jpeg', quality: 86, timeout: 120000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0]));

if (parte === 'partida') {
  const v = await abre(antes); await juega(v);
  const g = await v.evaluate(async ([IDS, KEY]) => {
    const g = window.__gye, P = g.player, V = g.ownCar.constructor, o = {}; g.wallet.money = 77.25;
    for (const id of IDS) {
      if (!g.CAR_TYPES[id]) { o[id] = null; continue; }
      const c = new V(g.world, id, P.pos.x + 2.4, P.pos.z, P.heading); g.traffic.addVehicle(c); c.keep = true; c.driver = 'player'; P.vehicle = c; P.mesh.visible = false;
      await new Promise((r) => setTimeout(r, 400)); o[id] = { dentro: P.vehicle === c, ok: g.saveGame.write(), raw: localStorage.getItem(KEY) };
      P.vehicle = null; c.driver = null; g.traffic.removeVehicle(c);
    }
    return o;
  }, [IDS, KEY]);
  check('en el juego de antes se guardó manejando cada uno de los ocho', IDS.every((i) => g[i] && g[i].dentro && g[i].ok && g[i].raw), IDS.filter((i) => !g[i] || !g[i].raw));
  check('la partida no anota el carro ajeno', IDS.every((i) => g[i] && !IDS.some((k) => g[i].raw.includes(k)) && !JSON.parse(g[i].raw).player.inOwn));
  await v.context().close();
  for (const id of tel ? ['m_kia_picanto'] : ['m_kia_picanto', 'm_chevrolet_sail']) {
    const raw = g[id].raw, d = JSON.parse(raw);
    const p = await abre(base, ([K, raw]) => { localStorage.setItem(K, raw); localStorage.setItem('gye-admin', JSON.stringify({ sec: 2, off: ['car:m_kia_picanto'], colors: { m_chevrolet_sail: ['#e8e4d8'] }, freq: { m_kia_sonet: { norte: 5 } } })); }, [KEY, raw]);
    const boton = await p.evaluate(() => document.getElementById('play').textContent); await juega(p);
    const r = await p.evaluate(() => { const g = window.__gye, P = g.player; return { plata: g.wallet.money, x: P.pos.x, z: P.pos.z, pie: !P.vehicle, propio: !!g.ownCar && g.ownCar.type, modelo: g.ownCar && g.ownCar.t.model && g.ownCar.t.model.name }; });
    check(`${id}: la partida abre, con «Continuar», su plata y en el mismo sitio, a pie`, /continuar/i.test(boton) && r.plata === 77.25 && Math.hypot(r.x - d.player.x, r.z - d.player.z) < 8 && r.pie && r.propio, r);
    const s = await p.evaluate(async () => { const g = window.__gye, c = g.ownCar, P = g.player; P.pos.x = c.pos.x + Math.sin(c.heading) * 2.2; P.pos.z = c.pos.z - Math.cos(c.heading) * 2.2; const q = P.toggleCar(), t0 = performance.now(); let n = 0; while (P.vehicle !== c && n < 900 && performance.now() - t0 < 240000) { await new Promise((r) => requestAnimationFrame(r)); n++; } /* camina a la puerta y se sienta; se cuenta en cuadros porque el servidor de pruebas dibuja muy pocos por segundo */ const e = P.entering; return { q, sube: P.vehicle === c, guarda: g.saveGame.write(), cuadros: n, seg: Math.round((performance.now() - t0) / 1000), fase: e && e.phase }; });
    check(`${id}: y se sigue jugando: te subes a tu carro y se vuelve a guardar`, s.sube && s.guarda, s); await foto(p, id.slice(2)); await p.context().close();
  }
} else if (parte === 'calle') {
  const mide = async (url, nom) => {
    const R = {};
    for (const [sitio, xz] of Object.entries({ centro: '-1865,-2130', norte: '-2600,-6200', terminal: '455,-5160' })) {
      const p = await abre(`${url}?en=${xz}&hora=10&lluvia=no`); await juega(p);
      R[sitio] = await p.evaluate(async () => {
        const g = window.__gye, P = g.player, T = g.traffic, x = P.pos.x, z = P.pos.z, vis = new Map(), cuantos = []; g.police.crime = () => {}; P.vehicle = null; P.mesh.visible = true;
        const de = (v) => (v.t && v.t.model ? v.t.model.id : v.type);
        for (let k = 0; k < 80; k++) { await new Promise((r) => setTimeout(r, 500)); P.pos.x = x; P.pos.z = z; P.health = 100; const L = T.vehicles.filter((v) => v.driver === 'ai' && v.t.model); if (k > 40) cuantos.push(L.length); for (const v of T.vehicles) if (v.t.model && v !== g.ownCar) vis.set(v, [de(v), !!v.t.taxi, v.driver === 'ai']); }
        const m = {}, tx = {}; let q = 0; for (const [id, t, anda] of vis.values()) { if (t) tx[id] = (tx[id] || 0) + 1; else m[id] = (m[id] || 0) + 1; if (!anda) q++; }
        return { andando: cuantos.length ? cuantos.reduce((a, b) => a + b, 0) / cuantos.length : 0, vistos: vis.size, quietos: q, modelos: m, taxis: tx };
      });
      if (nom === 'ahora') { await foto(p, sitio); await p.evaluate(() => window.__gye.setView && window.__gye.setView(true)); await p.waitForTimeout(2500); await foto(p, sitio + '-detras'); }
      await p.context().close(); console.log(`medida ${nom} ${sitio}: ${JSON.stringify(R[sitio])}`);
    }
    return R;
  };
  const a = antes ? await mide(antes, 'antes') : null, h = await mide(base, 'ahora');
  const suma = (R, k) => Object.values(R).reduce((s, q) => { for (const [i, n] of Object.entries(q[k])) s[i] = (s[i] || 0) + n; return s; }, {});
  const M = suma(h, 'modelos'), X = suma(h, 'taxis'), tot = (o) => Object.values(o).reduce((s, n) => s + n, 0);
  check('ninguno de los ocho en la calle', ![...Object.keys(M), ...Object.keys(X)].some((i) => IDS.includes(i)));
  check('variado: más de ocho modelos distintos y ninguno pasa del 30 %', Object.keys(M).length > 8 && Math.max(...Object.values(M)) / tot(M) < 0.3, M);
  check('hay taxis', tot(X) > 0, X);
  if (a) for (const s of Object.keys(h)) check(`${s}: tantos carros como antes`, h[s].andando >= a[s].andando * 0.7 - 2, { antes: +a[s].andando.toFixed(1), ahora: +h[s].andando.toFixed(1), vistos: [a[s].vistos, h[s].vistos] });
} else {
  const p = await abre(`${base}?en=53,-565&hora=10&lluvia=no`);
  if (tel) await p.tap('#btn-info'); else await p.click('#btn-info');
  await p.waitForFunction(() => document.querySelectorAll('#cred-cars li').length > 5);
  const c = await p.evaluate(() => { const u = document.getElementById('cred-cars'); u.scrollIntoView(); return { n: u.children.length, t: document.getElementById('info').textContent }; });
  check('en los créditos no sale ninguno', !RE.test(c.t), `${c.n} en la lista`); await foto(p, 'creditos');
  await p.keyboard.press('Escape'); if (await p.evaluate(() => !document.getElementById('info').classList.contains('hidden'))) await p.evaluate(() => window.__creditos.close());
  await juega(p);
  const q = await p.evaluate(async () => { const g = window.__gye; g.admin.open(); await new Promise((r) => setTimeout(r, 2500)); return { n: g.admin.items.length, l: g.admin.items.map((i) => [i.type, i.name]), t: document.getElementById('admin').textContent, s: Object.keys(g.admin.sample(4000).count) }; });
  check('en el panel tampoco', q.n > 40 && !q.l.some(([t, n]) => IDS.includes(t) || RE.test(n || '')) && !RE.test(q.t) && !q.s.some((i) => IDS.includes(i)), `${q.n} fichas`); await foto(p, 'panel');
  await p.context().close();
}
check('sin errores ni archivos que falten', !errores.length, errores.slice(0, 4).join(' | '));
await browser.close();
console.log(fallas ? `=== ${fallas} fallas` : '=== todo bien');
process.exit(fallas ? 1 : 0);
