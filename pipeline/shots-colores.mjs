// Los colores de fábrica de cada carro (src/colores.js) en Chromium con el reloj del juego.
// Uso (con el juego en BASE): node pipeline/shots-colores.mjs <carpeta> <parte> [tel] [hora]
//  filas   dieciséis modelos juntos, cada uno en uno de sus tonos, y tres modelos en todos los suyos
//  calle   el juego solo: los del tráfico y los estacionados salen solo en los suyos (PARTE = x,z del sitio)
//  panel   la ficha en Admin, con el nombre de cada tono, y la pintura de la gasolinera
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out = 'capturas', parte = 'calle', ...op] = process.argv.slice(2);
const tel = op.includes('tel'), hora = +(op.find((x) => /^[\d.]+$/.test(x)) || 10);
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
page.setDefaultTimeout(300000);
const errores = [], res = { parte, op, pruebas: [], medidas: {} };
let fallas = 0;
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(m.text() + ' ' + (m.location().url || '')); });
const r2 = (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x);
const check = (n, ok, extra = '') => { if (typeof extra !== 'string') extra = JSON.stringify(extra, r2); res.pruebas.push({ n, ok: !!ok, extra }); if (!ok) fallas++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${extra}`); };
const nota = (n, v) => { res.medidas[n] = v; console.log(`medida ${n}: ${JSON.stringify(v, r2)}`); };
const E = (f, a) => page.evaluate(f, a);

await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window), reloj = performance.now.bind(performance);
  let cola = [];
  window.__virt = false; window.__t = 0; window.__reloj = reloj;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  performance.now = () => (window.__virt && window.__t ? window.__t : reloj());
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = reloj(); };
});
const LUGAR = parte === 'calle' ? process.env.PARTE || '-1865,-2130' : '-7195.6,-9707.4';
const calidad = parte === 'rend' ? (tel ? '&calidad=baja' : '&calidad=alta') : '';
await page.goto(`${base}?en=${LUGAR}&hora=${hora}&lluvia=no${calidad}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null);
if (tel) await page.tap('#play'); else await page.click('#play');
await page.waitForFunction(() => window.__gye.manejo ? window.__gye.manejo.R : true, null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(3500);
await page.evaluate(() => { const h = document.getElementById('keys'); if (h) h.style.display = 'none'; });
await E(() => window.__quieto());
await E(() => {
  const g = window.__gye, P = g.player, T = g.traffic, W = g.world, V = g.ownCar.constructor, C = g.camera, D = 180 / Math.PI;
  const R = g.look.render.bind(g.look);
  window.__ver = false; g.look.render = (x) => { if (window.__ver) R(x); };
  const rr = g.look.renderer, dib = rr.render.bind(rr); rr.render = (...a) => { if (window.__ver) dib(...a); }; // en los túneles se dibuja en dos pasadas: solo al tomar la foto
  g.daynight.update = () => g.daynight.apply();
  g.police.crime = () => {}; g.police.bust = () => {}; g.damage.off = true;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const H = (window.__H = { p: { t: 0, s: 0, b: false } });
  // el que maneja en la prueba va dentro de player.update, por el mismo camino que las teclas y el joystick
  const up = P.update.bind(P);
  P.update = (dt) => {
    const v = P.vehicle;
    if (!v || !H.p) return up(dt);
    const tenia = Object.hasOwn(v, 'drive'), d = v.drive;
    v.drive = (h) => { const q = H.p.piloto ? H.p.piloto(v, h) : H.p; d.call(v, h, q.t, q.s, q.b); };
    const mio = v.drive;
    try { up(dt); } finally { if (v.drive === mio) { if (tenia) v.drive = d; else delete v.drive; } }
  };
  const ang = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  H.ang = ang;
  H.mira = () => { const e = C.matrixWorld.elements; return Math.atan2(-e[10], -e[8]); };
  H.corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; for (; i < n; i++) { window.__tick(); if (i % 30 === 29) await espera(4); if (f && f(P.vehicle, i / 60)) break; } return i / 60; };
  H.tipo = (k) => { const K = Object.keys(g.CAR_TYPES); return K.includes(k) ? k : K.find((q) => q.startsWith(k)); };
  H.pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.sync(); };
  H.nuevo = (k, x, z, h) => { if (k === 'propio') { H.pon(g.ownCar, x, z, h); return g.ownCar; } const v = new V(W, H.tipo(k), x, z, h); T.addVehicle(v); return v; };
  H.sube = (v) => { if (P.vehicle && P.vehicle !== v) { P.vehicle.driver = null; P.vehicle.vel.x = P.vehicle.vel.z = 0; } v.driver = 'player'; v.keep = true; v.fuel = 1; P.vehicle = v; P.mesh.visible = false; P.pos.x = v.pos.x; P.pos.z = v.pos.z; };
  H.solo = () => { T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; for (const v of [...T.vehicles]) if (v !== P.vehicle && v !== g.ownCar) T.removeVehicle(v); };
  H.trazo = (pts) => { const Q = []; for (let k = 0; k < pts.length - 1; k++) { const [a, b] = pts[k], [c, d] = pts[k + 1], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 3)); for (let q = 0; q < n; q++) Q.push([a + ((c - a) * q) / n, b + ((d - b) * q) / n]); } Q.push(pts[pts.length - 1]); return { P: Q, i: 0, d: 1e9 }; };
  // apunta a un punto de la ruta más adelante; si se traba, retrocede
  H.piloto = (vmax = 16) => {
    let last = P.vehicle.heading, quieto = 0, atras = 0;
    H.p.piloto = (v, dt) => {
      const r = H.r, sp = v.speed; if (!r) return { t: 0, s: 0, b: true };
      let i = r.i, d = 1e9; for (let j = r.i; j < Math.min(r.P.length, r.i + 40); j++) { const e = Math.hypot(r.P[j][0] - v.pos.x, r.P[j][1] - v.pos.z); if (e < d) { d = e; i = j; } }
      r.i = i; let j = i, a = 0; const lej = 7 + v.absSpeed * 0.75; while (j < r.P.length - 1 && a < lej) { a += 3; j++; }
      let k = j; a = 0; while (k < r.P.length - 1 && a < 14 + sp * (vmax > 20 ? 1.8 : 0.9)) { a += 3; k++; }
      const an = (x) => Math.atan2(r.P[x][1] - v.pos.z, r.P[x][0] - v.pos.x);
      const diff = ang(v.heading, an(j)), curva = Math.abs(ang(an(j), an(k))), yaw = ang(last, v.heading) / Math.max(dt, 1e-3); last = v.heading;
      r.d = Math.hypot(r.P[r.P.length - 1][0] - v.pos.x, r.P[r.P.length - 1][1] - v.pos.z);
      if (v.damage > 0.5) { if (v.fire && typeof v.fire === 'object') { g.damage.burning.delete(v); v.fire = null; } v.burnt = false; g.damage.repair(v); v.willBurn = false; }
      if (atras > 0) { atras -= dt; return { t: -0.9, s: -Math.sign(diff) * 0.8, b: false }; }
      quieto = Math.abs(sp) < 0.5 ? quieto + dt : 0; if (quieto > 2.5) { quieto = 0; atras = 1.6; }
      const m = Math.min(v.t.max * 0.92, curva > 0.7 || Math.abs(diff) > 0.7 ? 6 : curva > 0.35 ? 9 : curva > 0.15 ? Math.min(vmax, 18) : vmax);
      let s = Math.max(-1, Math.min(1, diff * 2.4 - yaw * 0.22)); if (sp < 0) s = -s;
      return { t: sp > m + 2 ? -0.5 : sp > m ? 0.1 : 1, s, b: false };
    };
  };
  // de cerca, desde (a, b, h) en metros de la moto: adelante, a su derecha y hacia arriba
  H.hoja = (v, camaras, w = 620, h = 520, titulo = '') => {
    window.__ver = true;
    const c = document.createElement('canvas'), el = g.renderer.domElement, cols = camaras.length; c.width = w * cols; c.height = h; const cx = c.getContext('2d');
    const co = Math.cos(v.heading), si = Math.sin(v.heading), y = v.mesh.position.y;
    camaras.forEach(([a, b, alto, mira = 0.85, fov = 30], i) => {
      const cam = C.clone(); cam.aspect = el.width / el.height; const cw = Math.min(el.width, (el.height * w) / h), ch = (cw * h) / w;
      cam.fov = 2 * D * Math.atan(Math.tan(fov / 2 / D) * (el.height / ch)); cam.near = 0.1; cam.updateProjectionMatrix();
      cam.position.set(v.pos.x + a * co - b * si, y + alto, v.pos.z + a * si + b * co); cam.lookAt(v.pos.x, y + mira, v.pos.z); cam.updateMatrixWorld(true);
      g.renderer.setRenderTarget(null); g.renderer.render(g.scene, cam);
      cx.drawImage(el, (el.width - cw) / 2, (el.height - ch) / 2, cw, ch, i * w, 0, w, h);
    });
    if (titulo) { cx.fillStyle = 'rgba(0,0,0,.65)'; cx.fillRect(0, 0, 330, 34); cx.fillStyle = '#fff'; cx.font = '21px sans-serif'; cx.fillText(titulo, 10, 24); }
    window.__ver = false; return c.toDataURL('image/jpeg', 0.88);
  };
  H.listo = async () => { for (let k = 0; k < 60 && (k < 12 || g.world.pending); k++) { await H.corre(0.25); await espera(50); } };
});
const guarda = (n, url) => fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
const foto = async (n) => { await E(() => { window.__ver = true; window.__tick(); window.__tick(); }); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 86, timeout: 120000 }).catch((e) => console.log('sin captura', n, String(e).split('\n')[0])); await E(() => { window.__ver = false; }); };
const pre = `${tel ? 'tel' : 'pc'}-${parte}${hora >= 19 ? '-noche' : ''}${process.env.PARTE ? '-' + process.env.PARTE.replace(',', '_') : ''}`;
await E(() => {
  const g = window.__gye, H = window.__H, P = g.player, espera = (ms) => new Promise((r) => setTimeout(r, ms));
  H.sinPatrullas = () => { g.police.spawnPatrol = () => null; for (const c of [...g.police.cars]) if (!c.keep) g.police.dropCar(c); };
});
const X = -7195.6, Z = -9707.4;
await E(() => {
  const g = window.__gye, H = window.__H, K = g.CAR_TYPES;
  // uno de estos colores: un tipo aparte con esa pintura, como los estacionados; en la moto, el color que lleva puesto
  H.pinta = (id, color, x, z, h) => {
    const t = 'prueba_' + id + color.slice(1); K[t] ||= { ...K[id], paint: color }; const v = H.nuevo(t, x, z, h); v.keep = true; v.driver = null; return v;
  };
  H.cerca = (v) => { const b = v.mesh.userData.body, u = b.userData; return u.nivel !== undefined ? u.nivel === 0 && !!u.dir : u.level === 0 && !!b.material.map; };
  H.puestos = async (vs, n = 150) => { for (let k = 0; k < n; k++) { await H.corre(0.1); if (vs.every(H.cerca) && vs.every((v) => v.driver !== 'gente' || v.mesh.userData.body.userData.partes)) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  H.tris = (v) => { let n = 0; v.mesh.traverse((m) => { if (m.isMesh && m.visible) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return Math.round(n); };
});
const { COLORES } = await import('../src/colores.js');
if (parte === 'filas') {
  await E(async ([X, Z]) => {
    const g = window.__gye, H = window.__H, P = g.player; g.setView(true); H.solo(); await H.listo(); H.sinPatrullas();
    for (const v of [...g.traffic.vehicles]) if (v !== g.ownCar) { v.keep = false; g.traffic.removeVehicle(v); } for (const c of [...g.police.cars]) g.police.dropCar(c);
    H.pon(g.ownCar, X + 4000, Z, 0);
    H.fila = async (L, sep, F, w, alto, tit) => {
      const h = 1.44, co = Math.cos(h), si = Math.sin(h), n = L[0].length; P.pos.x = X; P.pos.z = Z; P.mesh.visible = false;
      const V = L.flatMap((f, j) => f.map(([id, c], k) => { const a = ((L.length - 1) / 2 - j) * 6.2, b = (k - (n - 1) / 2) * sep; return H.pinta(id, c, X + a * co - b * si, Z + a * si + b * co, h); }));
      const listo = await H.puestos(V, 120); await H.corre(1);
      const base = { pos: { x: X, z: Z }, heading: h, mesh: { position: { y: V[0].mesh.position.y } } }, u = H.hoja(base, F, w, alto, tit), keys = V.map((v) => String(v.mesh.userData.body.userData.key));
      for (const v of V) { v.keep = false; g.traffic.removeVehicle(v); } return { listo, keys, u };
    };
  }, [X, Z]);
  const de = (o) => o.map((f) => f.map(([id, n]) => { const c = COLORES[id].find((q) => q[0] === n); if (!c) throw new Error(`${id} no tiene ${n}`); return [id, c[1]]; }));
  const filas = de([[['m_ford_f_150', 'Velocity Blue'], ['m_suzuki_swift', 'Burning Red Pearl'], ['m_renault_logan', 'Rojo Fuego'], ['m_toyota_hilux', 'Plata metalizado']],
    [['m_chevrolet_spark', 'Lemonade'], ['m_vw_escarabajo', 'Java Green'], ['m_chevrolet_aveo', 'Glacier Blue'], ['m_renault_duster', 'Marrón Visón']],
    [['m_renault_logan', 'Beige Duna'], ['m_hyundai_ioniq_hybrid', 'Phoenix Orange'], ['m_suzuki_forsa_1', 'Cameo White'], ['m_chevrolet_vitara', 'Flash Yellow']],
    [['m_kia_pregio', 'Clear White'], ['m_chery_tiggo_2_pro', 'Turquesa'], ['m_swm_g01', 'Azul Baggio'], ['m_byd_yuan_pro', 'Milky Gray-green']]]);
  const w = tel ? 390 : 1280;
  for (const [n, F] of Object.entries({ dia: filas })) {
    const r = await E(async ([L, w]) => window.__H.fila(L, 3.6, [[21, -9, 10.5, 0.2, 38]], w, w * 0.5625, ''), [F, w]);
    guarda(`${pre}-${n}`, r.u); check('cada uno sale pintado de su tono', F.flat().every(([, c], i) => r.keys[i].includes(c)), r.keys);
  }
  for (const id of ['m_kia_sportage', 'm_toyota_hilux', 'm_vw_escarabajo']) {
    const T = COLORES[id].map((c) => [id, c[1]]), m = Math.ceil(T.length / 2), L = [T.slice(0, m), T.slice(m)];
    const r = await E(async ([L, w]) => window.__H.fila(L, 3.2, [[19, 0.01, 8.5, 0.2, 42]], w, w * 0.5, ''), [L, w]);
    guarda(`${pre}-${id}`, r.u); check(`${id}: sus ${T.length} tonos`, T.every(([, c], i) => r.keys[i].includes(c)), r.keys);
  }
} else if (parte === 'calle') { // el juego solo, con su tráfico de siempre
  const r = await E(async () => {
    const g = window.__gye, H = window.__H, P = g.player, T = g.traffic, [x, z] = [P.pos.x, P.pos.z]; P.vehicle = null; P.mesh.visible = true; g.setView(false); await H.listo();
    const ya = new Set(), L = [];
    for (let k = 0; k < 90 * 4; k++) {
      await H.corre(1 / 4); P.pos.x = x; P.pos.z = z; P.health = 100; g.police.level = 0;
      for (const v of T.vehicles) if (v.t.model && !v.t.taxi && !v.t.livery && !v.t.sinPintar && v.mesh && v.mesh.userData.body && v.mesh.userData.body.userData.key && v !== g.ownCar && !ya.has(v)) { ya.add(v); { const k = v.mesh && v.mesh.userData.body && v.mesh.userData.body.userData.key; L.push([v.t.model.id, v.paint || v.t.paint || (k ? k.slice(-7) : ''), v.driver === 'ai' ? 'anda' : 'quieto', k]); } }
    }
    return L;
  });
  const LAM = ['m_ford_f_600', 'm_chiva_fiestera', 'm_chevrolet_kodiak_4x4', 'm_chevrolet_kodiak_volqueta', 'm_chevrolet_kodiak_tanquero', 'm_hino_dutro_furgon', 'm_hino_dutro_gas', 'm_hino_dutro_cerdos'], mal = r.filter(([id, c]) => !LAM.includes(id) && !(COLORES[id] || []).some((q) => q[1] === c));
  const cuenta = {}; for (const [id, c] of r) { const n = (COLORES[id] || []).find((q) => q[1] === c); const k = `${id} ${n ? n[0] : c}`; cuenta[k] = (cuenta[k] || 0) + 1; }
  nota('salieron', cuenta);
  check('salieron varios modelos y en varios tonos', new Set(r.map((q) => q[0])).size >= 8 && new Set(r.map((q) => q[1])).size >= 8, r.length);
  check('cada uno en un tono de fábrica suyo', !mal.length, mal.slice(0, 8));
  await foto(`${pre}-calle`); await E(async () => { window.__gye.setView(true); await window.__H.corre(1); }); await foto(`${pre}-calle2`);
} else if (parte === 'panel') {
  await E(async () => { window.__virt = false; window.__ver = true; });
  for (const id of ['m_kia_soluto', 'm_mazda_cx_5', 'm_toyota_hilux', 'm_deepal_propio']) {
    const r = await E(async (id) => {
      const g = window.__gye, espera = (ms) => new Promise((r) => setTimeout(r, ms)); if (document.getElementById('admin').classList.contains('hidden')) { g.admin.open(); await espera(1500); }
      const it = g.admin.items.find((q) => q.type === (id === 'm_deepal_propio' ? 'propio' : id)); g.admin.show(it, true); await espera(7000);
      const B = [...document.querySelectorAll('#admin .chip button')], o = { chips: B.map((b) => [b.title, b.dataset.paint]) }; B[1].click(); await espera(1500);
      o.cual = document.querySelector('#admin .cual').textContent; o.ver = g.admin.view.paint; return o;
    }, id);
    const L = COLORES[id];
    check(`${id}: su ficha trae sus ${L.length} tonos con su nombre`, r.chips.length === L.length && L.every((c, i) => r.chips[i][0] === c[0] && r.chips[i][1] === c[1]), r.chips);
    check(`${id}: al tocar uno dice cómo se llama`, r.cual === L[1][0] && r.ver === L[1][1], r);
    if (tel) await E(async () => { const o = document.querySelector('#admin [data-ver="opts"]'); if (o) o.click(); await new Promise((r) => setTimeout(r, 500)); const c = document.querySelector('#admin .col'); if (c) c.scrollIntoView({ block: 'center' }); });
    await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${pre}-${id}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
  }
  const s = await E(async () => {
    const g = window.__gye, H = window.__H, P = g.player, espera = (ms) => new Promise((r) => setTimeout(r, ms)); g.admin.close(); await espera(800);
    const v = H.pinta('m_kia_soluto', '#123456', P.pos.x + 3, P.pos.z, 0); H.sube(v); g.fuel.wallet.money = 5000; v.t = { ...v.t, paint: undefined }; v.paint = null; await espera(3000);
    const f = g.fuel, st = f.stations[0]; f.openShop(st); await espera(700);
    const B = [...document.querySelectorAll('.swatch')], o = { botones: B.map((b) => [b.title, b.disabled]) }; return o;
  }).catch((e) => ({ error: String(e) }));
  const L = COLORES.m_kia_soluto;
  check('la gasolinera ofrece los mismos', s.botones && s.botones.length === L.length && L.every((c, i) => s.botones[i][0].startsWith(c[0])), s);
  await page.screenshot({ path: `${out}/${pre}-gasolinera.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
}
check('sin errores en la consola', !errores.length, errores.slice(0, 4).join(' | '));
res.fallas = fallas;
fs.writeFileSync(`${out}/${pre}.json`, JSON.stringify(res, r2, 1));
await browser.close();
console.log(fallas ? `=== ${fallas} fallas` : '=== todo bien');
process.exit(fallas ? 1 : 0);
