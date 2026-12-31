// El manejo con Rapier en el juego de verdad, en Chromium sin pantalla y en tamaño de celular (390×844, táctil).
// Uso (con el juego en BASE): node pipeline/shots-manejo.mjs <carpeta> <tipos|ruta-<vehículo>|cerros-<vía>|cerrosfotos|juego|hoy> [hoy]
//  tipos: sube a cada clase de vehículo, acelera, dobla, frena, choca y se baja; deja una foto de cada uno.
//  ruta-…: un piloto que usa la misma cuenta del joystick recorre calles con tráfico hasta varios destinos.
//          Con «hoy» al final, el mismo recorrido con el manejo de antes, para comparar.
//  juego: joystick de verdad, bajar y volver a subir, tomar un carro, arresto, sin gasolina, volcado y respaldo.
//  cerros-…: espol, antenas, perimetral o aeropuerto, de ida y de vuelta sin tráfico; cerrosfotos: capturas de esas vías.
//  hoy: con ?fisica=hoy no se baja Rapier ni cambia nada.
// El reloj es propio (1/60 s por cuadro): sale igual aunque aquí se dibuje lento.
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas', parte = process.argv[3] || 'tipos', hoy = process.argv[4] === 'hoy' || parte === 'hoy';
const TIPO = process.env.TIPO; // con TIPO=m_…, las partes tipos, cerros y vias van con ese vehículo
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errores = [], avisos = [], pedidos = [];
page.on('pageerror', (e) => errores.push(String(e.stack || e)));
page.on('console', (m) => { const t = m.text(); if (/Rapier/.test(t)) avisos.push(t); if (m.type() === 'error' && !/terrain\.bin$/.test(m.location().url || '')) errores.push(t + ' ' + (m.location().url || '')); });
page.on('request', (r) => pedidos.push(r.url()));
let fallas = 0;
const res = { parte, hoy, pruebas: [], medidas: {} };
const check = (n, ok, extra = '') => { res.pruebas.push({ n, ok, extra }); if (!ok) fallas++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${extra}`); return ok; };
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  let cola = [];
  window.__virt = false; window.__t = 0;
  window.requestAnimationFrame = (f) => (window.__virt ? cola.push(f) : raf((t) => (window.__virt ? cola.push(f) : f(t))));
  window.__tick = (ms = 1000 / 60) => { window.__t += ms; const c = cola; cola = []; for (const f of c) f(window.__t); };
  window.__quieto = async () => { window.__virt = true; for (let i = 0; i < 100 && (i < 3 || !cola.length); i++) await new Promise((r) => setTimeout(r, 100)); window.__t = performance.now(); };
});
await page.goto(base + '?en=53,-565&hora=' + (process.env.HORA || 10) + (hoy ? '&fisica=hoy' : ''), { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
await page.tap('#play');
if (!hoy) await page.waitForFunction(() => window.__gye.manejo && window.__gye.manejo.R, null, { timeout: 60000 });
await page.waitForTimeout(2500);
const E = (f, a) => page.evaluate(f, a);
const foto = async (n) => { try { await E(() => { if (window.__virt) { window.__ver = true; window.__tick(); window.__tick(); } }); await page.waitForTimeout(150); await page.screenshot({ path: `${out}/${n}`, timeout: 90000, type: 'jpeg', quality: 82 }); } catch (e) { console.log('sin captura', n, String(e).split('\n')[0]); } };
// órdenes y reloj
await E(() => {
  const g = window.__gye, P = g.player;
  window.__p = { t: 0, s: 0, b: false };
  const R = g.look.render.bind(g.look);
  window.__ver = true; g.look.render = (x) => { if (window.__ver) R(x); };
  // el que maneja en la prueba va dentro de player.update: así pasa por el mismo camino que el joystick
  const up = P.update.bind(P);
  P.update = (dt) => {
    const v = P.vehicle;
    if (!v || !window.__p) return up(dt);
    const tenia = Object.hasOwn(v, 'drive'), d = v.drive, p = window.__p;
    v.drive = (h) => { const q = p.piloto ? p.piloto(v, h) : p; d.call(v, h, q.t, q.s, q.b); };
    const mio = v.drive;
    try { up(dt); } finally { if (v.drive === mio) { if (tenia) v.drive = d; else delete v.drive; } }
  };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  // seg segundos de juego sin dibujar; f(v, t) devuelve true para parar. Suelta el hilo a ratos para que carguen las calles
  window.__corre = async (seg, f) => { const n = Math.round(seg * 60); let i = 0; window.__ver = false; for (; i < n; i++) { window.__tick(); if (i % 40 === 39) await espera(4); if (f && f(P.vehicle, i / 60)) break; } window.__ver = true; return i / 60; };
  window.__sube = (v) => { if (P.vehicle) { P.vehicle.driver = null; P.vehicle.vel.x = P.vehicle.vel.z = 0; } v.driver = 'player'; P.vehicle = v; P.mesh.visible = false; };
  window.__nuevo = (tipo, x, z, h) => { const V = g.ownCar.constructor, v = new V(g.world, tipo, x, z, h); g.traffic.addVehicle(v); return v; };
  window.__tipo = (k) => { const T = Object.keys(g.CAR_TYPES); return T.includes(k) ? k : T.find((q) => q.startsWith(k)); };
  window.__pon = (v, x, z, h) => { v.pos.x = x; v.pos.z = z; v.heading = h; v.vel.x = v.vel.z = 0; v.el = null; v.elQ = null; v.lift = 0; v.sync(); };
  window.__arriba = (v, p) => { const el = window.__gye.manejo.g.elevated, q = el.project(p, v.pos.x, v.pos.z); v.el = p; v.elQ = q; v.y = el.yAt(p, q.s, v.pos.x, v.pos.z); v.lift = p.prof(q.s); v.sync(); };
  window.__solo = () => { const T = g.traffic, v0 = P.vehicle; T.maxCars = 0; T.maxPeds = 0; T.life.spawnAny = () => {}; for (const v of [...T.vehicles]) if (v !== v0 && v !== g.ownCar) T.removeVehicle(v); };
  // deja el carro sano aunque se estuviera quemando. En la cisterna fire es true (es de bomberos) y repair no la tocaría
  window.__arregla = (v) => { const deBomberos = v.fire === true; g.damage.burning.delete(v); v.fire = null; v.burnt = false; g.damage.repair(v); if (deBomberos) v.fire = true; v.willBurn = false; };
  window.__piloto = () => {
    const S = (window.__s = { choques: 0, fuerte: 0, atasco: 0, vuelco: 0, arreglos: 0, duros: [], golpe: 0, ms: 0, n: 0, pico: 0 });
    // el piloto: apunta como el joystick a un punto de la ruta más adelante (la cuenta de player.js) y, si se traba, retrocede
    let last = P.vehicle.heading, quieto = 0, atras = 0, voy = 1; // voy: si venía retrocediendo y se trabó contra algo atrás, sale hacia adelante
    window.__p.piloto = (v, dt) => {
      const r = window.__r, sp = v.speed; if (!r) return { t: 0, s: 0, b: true };
      let i = r.i, d = 1e9; for (let j = r.i; j < Math.min(r.P.length, r.i + 40); j++) { const e = Math.hypot(r.P[j][0] - v.pos.x, r.P[j][1] - v.pos.z); if (e < d) { d = e; i = j; } }
      r.i = i; let j = i, a = 0; const lej = 7 + v.absSpeed * 0.75; while (j < r.P.length - 1 && a < lej) { a += 3; j++; }
      let k = j; a = 0; while (k < r.P.length - 1 && a < 14 + sp * 0.9) { a += 3; k++; }
      const an = (x) => Math.atan2(r.P[x][1] - v.pos.z, r.P[x][0] - v.pos.x), dif = (x, y) => Math.atan2(Math.sin(y - x), Math.cos(y - x));
      const diff = dif(v.heading, an(j)), curva = Math.abs(dif(an(j), an(k))), yaw = dif(last, v.heading) / Math.max(dt, 1e-3); last = v.heading;
      r.d = Math.hypot(r.P[r.P.length - 1][0] - v.pos.x, r.P[r.P.length - 1][1] - v.pos.z); if (r.meta) { r.dm = Math.hypot(r.meta[0] - v.pos.x, r.meta[1] - v.pos.z); if (r.dm < r.meta[2] || r.d < 4) return { t: 0, s: 0, b: true }; }
      if (v.impact > 8) S.duros.push([+v.impact.toFixed(1), +(r.v0 || 0).toFixed(1), +(+v.damage).toFixed(2), g.traffic.vehicles.filter((o) => o !== v && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < (o.t.L + v.t.L) / 2 + 1).map((o) => o.type + ':' + (o.driver || '-') + ':' + o.absSpeed.toFixed(0)).join(), Math.round(v.pos.x), Math.round(v.pos.z)]); r.v0 = v.absSpeed;
      if (v.impact > 1) { S.choques++; if (v.impact > 6) { S.fuerte++; S.pega = [+v.impact.toFixed(1), Math.round(v.absSpeed * 3.6), Math.round(v.pos.x), Math.round(v.pos.z)]; } }
      if (v.damage > 0.7) { S.golpe += v.damage; S.arreglos++; window.__arregla(v); } // el piloto maneja mal: se arregla y se cuenta
      if (v.fis && v.fis.up < 0.35) S.vuelco += dt;
      if (v.fis) { S.ms += g.manejo.ms; S.n++; S.pico = Math.max(S.pico, g.manejo.ms); }
      if (atras > 0) { atras -= dt; return { t: -0.9 * voy, s: -Math.sign(diff) * 0.8 * voy, b: false }; }
      quieto = Math.abs(sp) < 0.5 ? quieto + dt : 0; const da = Math.abs(diff) > 2.4 && sp < 4; if (quieto > 2.5) { quieto = 0; atras = 1.6; voy = da ? -1 : 1; S.atasco++; }
      if (Math.abs(diff) > 2.4 && sp < 4) return { t: -1, s: Math.max(-1, Math.min(1, -dif(v.heading, an(j) + Math.PI) * 2)), b: false };
      if (Math.abs(diff) > 1.9 && sp > 9) return { t: -0.6, s: Math.sign(diff), b: false };
      const vmax = Math.min(v.t.max * 0.7, curva > 0.7 || Math.abs(diff) > 0.7 ? 6 : curva > 0.35 ? 9 : 16);
      let s = Math.max(-1, Math.min(1, diff * 2.4 - yaw * 0.22)); if (sp < 0) s = -s;
      r.t = (r.t || 0) + dt; if (r.t > 2) { r.t = 0; (r.traza = r.traza || []).push([i, v.pos.x, v.pos.z, sp, vmax, diff, s, v.pull || 0, v.fis ? v.fis.up : 1].map((x) => +x.toFixed(2)).join(' ')); }
      return { t: sp > vmax + 2 ? -0.5 : sp > vmax ? 0.1 : 0.9, s, b: false };
    };
  };
  window.__trazo = (v, x, z) => {
    const net = g.hud.ruta.net, r = net.route(v.pos.x, v.pos.z, x, z, 'car') || net.route(v.pos.x, v.pos.z, x, z, 'any'); if (!r) return null;
    const Q = []; for (let k = 0; k < r.pts.length / 2 - 1; k++) { const a = r.pts[k * 2], b = r.pts[k * 2 + 1], c = r.pts[k * 2 + 2], d = r.pts[k * 2 + 3], L = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(L / 3)); for (let q = 0; q < n; q++) Q.push([a + ((c - a) * q) / n, b + ((d - b) * q) / n]); }
    Q.push([r.pts[r.pts.length - 2], r.pts[r.pts.length - 1]]); return { P: Q, i: 0, d: 1e9, len: r.len };
  };
  window.__sano = (v) => [v.pos.x, v.pos.z, v.y, v.vel.x, v.vel.z, v.heading].every(Number.isFinite);
});
const H0 = Math.atan2(-450 + 565, 24 - 53);

if (parte === 'hoy') {
  const s = await E(() => { const g = window.__gye; window.__sube(g.ownCar); return new Promise((r) => setTimeout(() => r({ R: !!g.manejo.R, v: !!g.manejo.v, propio: Object.hasOwn(g.ownCar, 'drive') }), 2500)); });
  check('con el manejo de hoy: no cambia nada', !s.R && !s.v && !s.propio, JSON.stringify(s));
  check('con el manejo de hoy: no se baja Rapier', !pedidos.some((u) => /rapier/i.test(u)), `${pedidos.length} pedidos`);
} else if (parte === 'tipos') {
  await E(() => { window.__gye.damage.off = true; return window.__quieto(); });
  const tipos = TIPO ? [TIPO] : ['propio', 'sedan', 'taxi', 'moto_', 'bus_urbano', 'metro', 'rig_p0', 'camion_p0', 'cisterna', 'ambulancia', 'basura', 'mixer_0', 'pol_'];
  for (const k of tipos) {
    const r = await E(async ([k, h]) => {
      const g = window.__gye, P = g.player;
      const id = k === 'propio' ? k : window.__tipo(k);
      if (!id) return { falta: true };
      const v = k === 'propio' ? g.ownCar : window.__nuevo(id, 53, -565, h);
      const c0 = v.circles.length, ry = v.mesh.position.y;
      window.__sube(v); window.__solo(); window.__pon(v, 53, -565, h);
      Object.assign(window.__p, { t: 0, s: 0, b: false });
      await window.__corre(1.5);
      const o = { id, y: v.y - g.suelo.heightAt(v.pos.x, v.pos.z), quieto: v.absSpeed, d0: v.damage, con: !!v.fis };
      window.__p.t = 1; let vm = 0; o.a = await window.__corre(5, (v) => { vm = Math.max(vm, v.speed); return v.speed > 11; }); o.vm = vm * 3.6;
      window.__p.s = 1; const h0 = v.heading; await window.__corre(0.7); o.giro = Math.atan2(Math.sin(v.heading - h0), Math.cos(v.heading - h0)); o.y1 = v.y - g.suelo.heightAt(v.pos.x, v.pos.z);
      return o;
    }, [k, H0]);
    if (r.falta) { check(`${k}: existe`, false); continue; }
    await foto(`tipo-${k.replace(/_$/, '')}.jpg`);
    const f = await E(async () => {
      const g = window.__gye, P = g.player, v = P.vehicle;
      Object.assign(window.__p, { t: -1, s: 0 }); const s = await window.__corre(6, (v) => v.speed < 0.6);
      window.__p.t = 0; window.__p.b = true; await window.__corre(0.6); window.__p.b = false;
      const o = { s, resto: v.absSpeed, sano: window.__sano(v), rear: v.rear ? Math.hypot(v.rear.x - v.pos.x, v.rear.z - v.pos.z) : null, dano: v.damage };
      P.toggleCar(true); await window.__corre(2.5);
      o.baja = !P.vehicle; o.suelta = !v.fis && !Object.hasOwn(v, 'drive') && !Object.hasOwn(v, 'sync'); o.rot = v.mesh.userData.body.rotation.y; o.motor = !g.manejo.v;
      if (v !== g.ownCar) g.traffic.removeVehicle(v);
      return o;
    });
    res.medidas[k] = { ...r, ...f };
    check(`${k} (${r.id})`, r.con && r.quieto < 0.15 && Math.abs(r.y) < 0.5 && r.vm > 25 && r.giro > (/^(rig|mixer)/.test(k) ? 0.12 : 0.15) && // cargados, entran más despacio en la curva
      Math.abs(r.y1) < 0.6 && f.s < 5 && f.resto < 0.2 && f.sano && f.baja && f.suelta && f.motor && Math.abs(f.rot) < 0.01 && f.dano - r.d0 < 0.2, JSON.stringify({ ...r, ...f }, (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x)));
  }
} else if (parte.startsWith('ruta-')) {
  await E(() => window.__quieto());
  await E(async ([k, h]) => {
    const g = window.__gye, id = k === 'propio' ? k : window.__tipo(k), v = k === 'propio' ? g.ownCar : window.__nuevo(id, 53, -565, h);
    window.__sube(v); window.__pon(v, 53, -565, h);
    await g.hud.ruta.load();
    window.__piloto();
  }, [parte.slice(5), H0]);
  const metas = [[640, -760], [330, -1500], [-620, -900], [-300, -250]];
  let total = 0, metros = 0;
  for (const [i, m] of metas.entries()) {
    const r = await E(async ([m, i, sinPoli]) => {
      const g = window.__gye, v = g.player.vehicle || window.__v; window.__v = v; if (!g.player.vehicle) { g.damage.repair(v); window.__sube(v); } const r = window.__trazo(v, m[0], m[1]); if (!r) return { nada: true };
      window.__r = r;
      v.fuel = 1; g.police.level = 0; g.police.heat = 0; if (sinPoli) g.police.crime = () => {}; // con SINPOLI=1, sin persecución: solo el tráfico
      const s = await window.__corre(200, () => window.__r.d < 12 || !g.player.vehicle);
      return { s, len: r.len, d: window.__r.d, avance: window.__r.i / window.__r.P.length, dentro: !!g.player.vehicle, dano: +(window.__s.golpe + v.damage).toFixed(2), muerto: v.dead, el: v.el ? v.el.n : null, x: v.pos.x, z: v.pos.z, sano: window.__sano(v), level: g.police.level, ...window.__s, duros: window.__s.duros.splice(0).sort((a, b) => b[0] - a[0]).slice(0, 6) };
    }, [m, i, !!process.env.SINPOLI]);
    if (i % 2 === 0) await foto(`${parte}${hoy ? '-hoy' : ''}-${i + 1}.jpg`);
    if (r.d >= 12 || r.s > 150) console.log('traza', i + 1, (await E(() => (window.__r && window.__r.traza) || [])).join(' | '));
    total += r.s || 0; metros += r.len || 0; res.medidas[i + 1] = r;
    check(`destino ${i + 1}`, r.d < 12 && r.sano, JSON.stringify(r, (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x)));
    await E(async () => { const g = window.__gye, v = g.player.vehicle; if (v && (v.dead || v.damage > 0.5)) g.damage.repair(v); window.__r = null; await window.__corre(1); });
  }
  res.medidas.total = { s: total, m: metros, kmh: (metros / total) * 3.6 };
  console.log(`en total ${metros.toFixed(0)} m en ${total.toFixed(0)} s: ${((metros / total) * 3.6).toFixed(0)} km/h de promedio`);
} else if (parte.startsWith('cerros-')) {
  // las vías del Cerro Azul sin tráfico, de ida y de vuelta: la avenida de la ESPOL sobre el lago, la subida a las antenas,
  // la Perimetral por el cerro y del Rectorado al aeropuerto. No se cae, no se traba y no salta
  const [, cual] = parte.split('-');
  await E(() => window.__quieto());
  const VIAS = {
    espol: { a: [-6990, -5480], b: [-9400, -5200], v: 'propio' }, antenas: { a: [-7779, -656], b: [-8300, -2915], v: 'propio' },
    perimetral: { a: [-6932, -5400], b: [-7279, -3414], v: 'bus_p0' }, aeropuerto: { a: null, b: null, v: 'propio' },
  };
  if (TIPO) for (const V of Object.values(VIAS)) V.v = TIPO;
  await E(async () => {
    const g = window.__gye; await g.hud.ruta.load(); window.__sube(g.ownCar); window.__solo(); window.__piloto();
    window.__lleva = async (x, z) => { const P = g.player, v = P.vehicle || g.ownCar; for (let i = 0; i < 400; i++) { v.pos.x = P.pos.x = x; v.pos.z = P.pos.z = z; v.vel.x = v.vel.z = 0; g.world.update(x, z); window.__ver = false; window.__tick(); await new Promise((r) => setTimeout(r, 60)); if (i > 15 && g.world.pending === 0) break; } window.__ver = true; };
  });
  for (const [n, V] of Object.entries(VIAS)) {
    if (cual && cual !== n) continue;
    for (const dir of n === 'aeropuerto' ? [1] : [1, -1]) {
      const r = await E(async ([n, V, dir]) => {
        const g = window.__gye, P = g.player, lm = g.landmarks && g.landmarks.pos ? g.landmarks.pos : {};
        let A = V.a || lm.espol || [-8790, -5130], B = V.b || lm.aeropuerto || [-300, -4600]; if (dir < 0) [A, B] = [B, A];
        const v = V.v === 'propio' ? g.ownCar : window.__nuevo(window.__tipo(V.v), A[0], A[1], 0);
        window.__sube(v); window.__solo(); window.__r = null; await window.__lleva(A[0], A[1]);
        const q = window.__trazo(v, B[0], B[1]); if (!q) return { sinRuta: true };
        g.damage.repair(v); v.fuel = 1; window.__pon(v, q.P[0][0], q.P[0][1], Math.atan2(q.P[1][1] - q.P[0][1], q.P[1][0] - q.P[0][0])); window.__s = null; window.__piloto(); await window.__corre(1);
        window.__r = q; g.police.crime = () => {}; g.police.level = 0; g.police.heat = 0;
        const H = [], alto = g.suelo.heightAt; let aire = 0, hunde = 0, vy = 0, ay = 0, ya = v.y, up = 1, donde = null, quieto = 0, peor = 0, traba = null; const toca = {};
        const s = await window.__corre(q.len / 4 + 60, (v) => {
          if (!v) return true; v.fuel = 1;
          const d = v.y - alto(v.pos.x, v.pos.z), w = (v.y - ya) * 60; ya = v.y;
          if (!v.el && d > aire) { aire = d; donde = [v.pos.x | 0, v.pos.z | 0]; } if (!v.el && d < hunde) hunde = d;
          if (Math.abs(w - vy) < 30) ay = Math.max(ay, Math.abs(w - vy)); vy = w; if (v.fis) up = Math.min(up, v.fis.up);
          quieto = v.absSpeed < 0.6 ? quieto + 1 / 60 : 0; if (quieto > peor) { peor = quieto; traba = [v.pos.x | 0, v.pos.z | 0]; } if (v.impact > 1) { const k = `${Math.round(v.pos.x / 20) * 20},${Math.round(v.pos.z / 20) * 20}`; toca[k] = (toca[k] || 0) + 1; }
          const i = Math.floor(window.__r.i * 3 / 50); if (H[i] === undefined) H[i] = +v.y.toFixed(1);
          return window.__r.d < 12;
        });
        const S0 = window.__s, o = { n, dir, m: q.len, s, d: window.__r.d, avance: window.__r.i / q.P.length, aire, hunde, donde, ay, up, quieto: peor, traba, toca: Object.entries(toca).sort((a, b) => b[1] - a[1]).slice(0, 6).map((q) => q.join(':')).join(' '), choques: S0.choques, fuerte: S0.fuerte, atasco: S0.atasco, vuelco: S0.vuelco, sano: window.__sano(v), H: H.join(' '), P: q.P.filter((_, i) => i % 60 === 0).map((p) => p.map(Math.round).join()).join(' ') };
        window.__r = null; if (v !== g.ownCar) { window.__sube(g.ownCar); g.traffic.removeVehicle(v); } return o;
      }, [n, V, dir]);
      res.medidas[`${n} ${dir}`] = r;
      console.log('alturas', n, dir, r.H); console.log('puntos', r.P); delete r.H; delete r.P;
      check(`${n} ${dir > 0 ? 'ida' : 'vuelta'}`, r.d < 12 && r.sano && r.aire < 1.2 && r.hunde > -0.6 && r.vuelco < 0.5, JSON.stringify(r, (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x)));
    }
  }
} else if (parte === 'cerrosfotos') {
  // los dos sitios reportados y el lago, con la cámara del juego detrás del carro y desde arriba
  await E(() => window.__quieto());
  await E(async () => { const g = window.__gye; window.__sube(g.ownCar); window.__solo(); window.__piloto(); });
  const hacia = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const F = [
    ['espol-hacia-el-lago', [-7090, -5122], [-7134, -5084]], ['espol-sobre-el-lago', [-7150, -5072], [-7185, -5045]], ['espol-regreso', [-7252, -5010], [-7185, -5045]],
    ['espol-subida', [-7031, -5189], [-7078, -5132]], ['antenas-antes-del-hueco', [-7550, -1153], [-7541, -1115]], ['antenas-hueco', [-7541, -1115], [-7522, -1070]], ['antenas-borde', [-7529, -1094], [-7522, -1065]], ['antenas-curva', [-7525, -1057], [-7548, -1039]], ['antenas-bajando', [-7592, -1030], [-7548, -1039]],
    ['espol-lago-del-campus', [-8790, -5130], [-8880, -5080]], ['espol-rectorado', [-9010, -4750], [-9040, -4870]],
  ];
  for (const [n, a, b] of F) {
    await E(async ([a, h]) => {
      const g = window.__gye, P = g.player, v = g.ownCar; window.__p.piloto = null; Object.assign(window.__p, { t: 0, s: 0, b: true });
      for (let i = 0; i < 400; i++) { P.pos.x = v.pos.x = a[0]; P.pos.z = v.pos.z = a[1]; g.world.update(a[0], a[1]); window.__ver = false; window.__tick(); await new Promise((r) => setTimeout(r, 60)); if (i > 20 && g.world.pending === 0) break; }
      window.__pon(v, a[0], a[1], h); await window.__corre(2.5); window.__ver = true;
    }, [a, hacia(a, b)]);
    await foto(`${n}.jpg`);
    const url = await E(([a, b]) => {
      const g = window.__gye, cam = new g.camera.constructor(55, innerWidth / innerHeight, 0.5, 4000), h = Math.atan2(b[1] - a[1], b[0] - a[0]), al = g.suelo.heightAt;
      const x = a[0] - Math.cos(h) * 70, z = a[1] - Math.sin(h) * 70, tx = a[0] + Math.cos(h) * 40, tz = a[1] + Math.sin(h) * 40;
      cam.position.set(x, Math.max(al(x, z), al(a[0], a[1])) + 38, z); cam.lookAt(tx, al(tx, tz), tz); g.renderer.render(g.scene, cam); return g.renderer.domElement.toDataURL('image/jpeg', 0.82);
    }, [a, b]);
    fs.writeFileSync(`${out}/${n}-arriba.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  }
} else if (parte.startsWith('parchesfotos')) {
  // calles en loma donde la tierra asomaba sobre el asfalto: detrás del carro, en los dos sentidos (parchesfotos-<k>-<de>)
  await E(() => window.__quieto());
  await E(async () => { const g = window.__gye; window.__sube(g.ownCar); window.__solo(); window.__piloto(); });
  const [, kf, nf] = parte.split('-').map(Number);
  // nombre, un lado, el otro lado, el parche
  const F = [
    ['perrone-1', [-3473.3, -1252.0], [-3488.1, -1228.2], [-3480.7, -1240.1]],
    ['perrone-2', [-3452.4, -1285.2], [-3467.3, -1261.5], [-3459.9, -1273.4]],
    ['perrone-3', [-3432.2, -1318.6], [-3446.7, -1294.7], [-3440, -1307]],
    ['paraiso-1', [-5170.4, -1856.1], [-5168.0, -1883.8], [-5169.9, -1870]],
    ['paraiso-2', [-3507.2, -1701.5], [-3486.6, -1720.5], [-3496, -1710]],
    ['paraiso-3', [-4330.9, -2189.1], [-4351.6, -2208.1], [-4339.7, -2200.3]],
    ['paraiso-4', [-4823.7, -1656.1], [-4804.1, -1646.9], [-4810, -1653]],
    ['paraiso-5', [-4605.7, -2401], [-4609.8, -2386.9], [-4608, -2401]],
    ['cine', [-4866.6, -1421.9], [-4875.2, -1395.2], [-4869.8, -1408.2]],
    ['cine-2', [-5218.9, -1049.5], [-5237.9, -1029.0], [-5229.2, -1040]],
    ['resto-38a', [-4916.5, -4894.4], [-4933.7, -4916.3], [-4920.8, -4908.4]],
    ['resto-18b', [-4803.2, -5037.7], [-4787.2, -5033.6], [-4800, -5040]],
    ['resto-5602', [-5605.1, -4499.8], [-5594.3, -4510.2], [-5602, -4498]],
    ['resto-12d', [-3763.5, -4009.0], [-3773, -4026.3], [-3767, -4023]],
    ['otro-1', [265.3, -1310.9], [293.3, -1311.4], [279.3, -1310]],
    ['otro-2', [-7144.8, -2815.7], [-7151.1, -2830.9], [-7150.2, -2828.6]],
    ['otro-3', [-8164.0, -2839.4], [-8137.4, -2835.0], [-8150.1, -2840.2]],
    ['otro-4', [-6844.1, -4053.3], [-6834.0, -4027.6], [-6839.9, -4040.4]],
    ['otro-5', [-3114.0, -8160.1], [-3141.8, -8157.6], [-3128, -8160]],
    ['otro-6', [-18836.7, -1754.3], [-18863.5, -1746.3], [-18850.1, -1750.3]],
    ['otro-7', [-13483.8, -6291.4], [-13455.8, -6290.5], [-13469.8, -6289.8]],
    ['otro-8', [-4490.9, -593.9], [-4492.0, -566.0], [-4490.1, -579.9]],
    ['otro-9', [-6918.8, -4955.6], [-6918.4, -4983.6], [-6920.7, -4969.6]],
    ['otro-10', [-8122.5, -381.9], [-8141.9, -361.6], [-8130.9, -370.5]],
    ['baquerizo-0', [-45.8, -1061.3], [-51.9, -1081.6], [-52.2, -1070.6]],
    ['baquerizo-1', [-20.2, -1048.4], [-40.6, -1054.8], [-31, -1050]],
    ['baquerizo-2', [5.5, -1057.7], [-11.9, -1049.6], [0, -1050.3]],
    ['baquerizo-3', [15.2, -1080.6], [6.8, -1060.3], [10.5, -1070.6]],
    ['baquerizo-4', [41.0, -1229.8], [49.4, -1249.9], [44.1, -1240.4]],
    ['baquerizo-5', [50.6, -1251.8], [63.5, -1269.4], [56.5, -1261.1]],
    ['baquerizo-6', [66.2, -1271.6], [83.5, -1285.2], [73.2, -1280.4]],
    ['baquerizo-7', [83.5, -1285.2], [102.6, -1296.0], [92.1, -1292.2]],
    ['baquerizo-8', [103.1, -1296.2], [123.7, -1303.9], [113, -1301.2]],
    ['baquerizo-9', [157.7, -1306.0], [179.7, -1307.1], [168.6, -1308.8]],
    ['baquerizo-10', [180.8, -1307.2], [197.6, -1308], [191.6, -1311.1]],
    ['baquerizo-11', [202.0, -1308.2], [224.0, -1309.2], [213.1, -1306.4]],
    ['baquerizo-12', [224.4, -1309.2], [246.4, -1310.3], [235.3, -1312]],
    ['baquerizo-13', [246.4, -1310.3], [268.3, -1311.0], [257.3, -1313]],
    ['baquerizo-14', [268.3, -1311.0], [290.3, -1311.4], [279.3, -1308.9]],
    ['baquerizo-15', [289.9, -1311.4], [311.9, -1311.2], [300.9, -1313.6]],
    ['baquerizo-16', [312.6, -1311.2], [334.6, -1311.1], [323.6, -1308.9]],
    ['baquerizo-17', [335.5, -1311.0], [357.4, -1311.7], [346.5, -1308.7]],
    ['baquerizo-18', [363.9, -1313.1], [385.6, -1311.3], [374.4, -1310.7]],
    ['baquerizo-19', [385.5, -1311.3], [404.1, -1301.4], [396.9, -1309.3]],
    ['baquerizo-20', [398.7, -947.9], [403.4, -939.3], [399.8, -944]],
    ['baquerizo-21', [407.8, -1298.6], [423.7, -1283.4], [415.1, -1290.4]],
    ['baquerizo-22', [433.4, -1114.9], [435.3, -1094.2], [430, -1104.4]],
    ['baquerizo-23', [430.3, -1276.7], [442.0, -1258.8], [438.8, -1269.7]],
    ['baquerizo-24', [443.6, -1139.8], [435.3, -1119.4], [439.5, -1129.6]],
    ['baquerizo-25', [456.2, -1203.3], [459.7, -1190.7], [455.6, -1201]],
    ['baquerizo-26', [460.5, -1187.7], [454.9, -1167.2], [459, -1177.4]],
  ];
  for (const [n, a1, a2, b] of F.filter((_, i) => !nf || i % nf === kf)) for (const [s, a] of [['ida', a1], ['vuelta', a2]]) {
    await E(async ([a, h]) => {
      const g = window.__gye, P = g.player, v = g.ownCar; window.__p.piloto = null; Object.assign(window.__p, { t: 0, s: 0, b: true });
      for (let i = 0; i < 400; i++) { P.pos.x = v.pos.x = a[0]; P.pos.z = v.pos.z = a[1]; g.world.update(a[0], a[1]); window.__ver = false; window.__tick(); await new Promise((r) => setTimeout(r, 60)); if (i > 20 && g.world.pending === 0) break; }
      g.setView(true); window.__pon(v, a[0], a[1], h); await window.__corre(2.5); window.__ver = true;
    }, [a, Math.atan2(b[1] - a[1], b[0] - a[0])]);
    await foto(`${n}-${s}.jpg`);
  }
} else if (parte.startsWith('vias-')) {
  // todos los puentes y túneles, de punta a punta y sin tráfico: no se cae, no se traba y no choca con barandas
  await E(() => window.__quieto());
  const k4 = +parte.slice(5), n = await E(() => { const g = window.__gye; window.__sube(g.ownCar); window.__solo(); return window.__gye.manejo.g.elevated.paths.length; });
  const clase = TIPO ? [TIPO, TIPO, TIPO, TIPO] : ['propio', 'bus_urbano', 'moto_', 'rig_p0'], cuenta = {};
  for (let i = 0; i < n; i++) if (i < 5 ? k4 < 4 : i % 8 === k4) {
    const tipo = i < 5 ? clase[k4] : clase[((i >> 3) + k4) % 4];
    for (const dir of i < 5 ? [1, -1] : [i & 16 ? 1 : -1]) {
      const r = await E(async ([i, dir, tipo]) => {
        const g = window.__gye, P = g.player, el = g.manejo.g.elevated, p = el.paths[i], S = el.samples(p, p.sA + (p.altaA ? 2 : 0), p.sB - (p.altaB ? 2 : 0), 3); if (dir < 0) S.reverse();
        const h = Math.atan2(S[1].z - S[0].z, S[1].x - S[0].x), id = tipo === 'propio' ? tipo : window.__tipo(tipo);
        const v = tipo === 'propio' ? g.ownCar : window.__nuevo(id, S[0].x, S[0].z, h); window.__sube(v); window.__solo(); g.damage.repair(v); v.fuel = 1; window.__r = null; window.__piloto(); window.__pon(v, S[0].x, S[0].z, h);
        if (dir > 0 ? p.altaA : p.altaB) window.__arriba(v, p); // la rampa nace arriba, unida a otra: va sobre la losa
        await window.__corre(0.7);
        window.__r = { P: S.map((q) => [q.x, q.z]), i: 0, d: 1e9 }; g.police.level = 0; g.police.heat = 0;
        let hz = 0, dy = 0, en = 0, m = 0; const seg = 12 + (p.sB - p.sA) / (tipo === 'bus_urbano' || tipo === 'rig_p0' ? 5 : 7);
        let fuera = null; const s = await window.__corre(seg, (v) => { if (!v) { fuera = [g.police.level, g.fight && !!g.fight.active]; return true; } if (window.__r.d < 7 && window.__r.i > S.length * 0.8) return true; m++; if (v.el === p) { en++; const q = v.elQ; if (q) dy = Math.max(dy, Math.abs(v.y - el.yAt(p, q.s, v.pos.x, v.pos.z))); } hz = Math.max(hz, v.absSpeed); return false; });
        const S0 = window.__s, o = { i, n: p.n, id, dir, L: p.sB - p.sA, s, seg, d: window.__r.d, en: en / Math.max(1, m), dy, v: hz * 3.6, choques: S0.choques, fuerte: S0.fuerte, atasco: S0.atasco, vuelco: S0.vuelco, fuera, duros: S0.duros.slice(0, 4), pega: S0.pega, x: v.pos.x, z: v.pos.z, dano: v.damage };
        if (v !== g.ownCar) { window.__sube(g.ownCar); g.traffic.removeVehicle(v); }
        return o;
      }, [i, dir, tipo]);
      const ok = r.d < 7 && !r.fuera && !r.vuelco && !r.fuerte && r.dy < 0.8 && (r.en > 0.5 || r.L < 60); cuenta[ok] = (cuenta[ok] || 0) + 1;
      if (!ok || i < 5) check(`vía ${i}`, ok, JSON.stringify(r, (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x)));
    }
  }
  console.log('=== vías', JSON.stringify(cuenta));
} else if (parte.startsWith('sola-')) {
  // una sola vía elevada, con los cuatro tamaños y en los dos sentidos; fotos desde arriba de la vía y de donde se traba
  await E(() => window.__quieto());
  await E(() => { const d = window.__gye.daynight; d.hour = 12; d.update = () => d.apply(); d.apply(); });
  const i = +parte.slice(5);
  const ver = async (n, x, z, alto) => {
    const url = await E(async ([x, z, alto]) => {
      const g = window.__gye, v = g.ownCar; window.__sube(v); window.__p.piloto = null; Object.assign(window.__p, { t: 0, s: 0, b: true });
      for (let k = 0; k < 300; k++) { g.world.update(x, z); await new Promise((r) => setTimeout(r, 60)); if (k > 20 && g.world.pending === 0) break; }
      const cam = new g.camera.constructor(50, innerWidth / innerHeight, 0.5, 4000), y = g.suelo.heightAt(x, z) + 6; cam.position.set(x + 0.1, y + alto, z + 1); cam.lookAt(x, y, z); g.renderer.render(g.scene, cam); return g.renderer.domElement.toDataURL('image/jpeg', 0.85);
    }, [x, z, alto]);
    fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  };
  for (const tipo of ['propio', 'moto_', 'bus_urbano', 'rig_p0']) for (const dir of [1, -1]) {
    const r = await E(async ([i, dir, tipo]) => {
      const g = window.__gye, el = g.manejo.g.elevated, p = el.paths[i], S = el.samples(p, p.sA + (p.altaA ? 2 : 0), p.sB - (p.altaB ? 2 : 0), 3); if (dir < 0) S.reverse();
      const h = Math.atan2(S[1].z - S[0].z, S[1].x - S[0].x), id = tipo === 'propio' ? tipo : window.__tipo(tipo);
      if (tipo !== 'propio') window.__pon(g.ownCar, 53, -565, 0);
      const v = tipo === 'propio' ? g.ownCar : window.__nuevo(id, S[0].x, S[0].z, h); window.__sube(v); window.__solo(); g.damage.repair(v); v.fuel = 1; window.__r = null; window.__piloto(); window.__pon(v, S[0].x, S[0].z, h);
      if (dir > 0 ? p.altaA : p.altaB) window.__arriba(v, p);
      await window.__corre(0.7); window.__r = { P: S.map((q) => [q.x, q.z]), i: 0, d: 1e9 }; g.police.level = 0; g.police.heat = 0;
      const T = []; let t = 0; const s = await window.__corre(110, (v) => { if (!v || (window.__r.d < 7 && window.__r.i > S.length * 0.8)) return true; if (v.absSpeed < 1.5 && t++ % 30 === 0 && T.length < 12) T.push([v.pos.x, v.pos.z, v.heading, v.y].map((q) => +q.toFixed(1))); return false; });
      const S0 = window.__s, o = { id, dir, s, d: window.__r.d, choques: S0.choques, fuerte: S0.fuerte, atasco: S0.atasco, vuelco: S0.vuelco, x: v.pos.x, z: v.pos.z, lento: T };
      if (v !== g.ownCar) { window.__sube(g.ownCar); g.traffic.removeVehicle(v); }
      return o;
    }, [i, dir, tipo]);
    check(`vía ${i}`, r.d < 7 && !r.vuelco && !r.atasco, JSON.stringify(r, (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x)));
  }
  const F = await E((i) => { const el = window.__gye.manejo.g.elevated, p = el.paths[i]; return [0.27, 0.33, 0.5, 0.75, 1].map((f) => { const q = el.punto(p, p.L * f); return [q.x, q.z]; }); }, i);
  for (const [k, q] of F.entries()) await ver(`via-${i}-${k}`, q[0], q[1], 45);
} else if (parte.startsWith('uniones-')) {
  // donde una rampa se une arriba con otra vía: se cruza la unión manejando, sin caerse ni chocar con una baranda
  await E(() => window.__quieto());
  const k = +parte.slice(8), clase = ['propio', 'bus_urbano', 'moto_'], cuenta = {};
  const U = await E(() => {
    const g = window.__gye, el = g.manejo.g.elevated, U = []; window.__sube(g.ownCar); window.__solo();
    for (const p of el.paths) for (const fin of [0, 1]) if (p.kind === 'o' && (fin ? p.altaB : p.altaA)) {
      const s = fin ? p.L : 0, q = el.punto(p, s), sg = fin ? 1 : -1, y = el.yAt(p, s, q.x, q.z); let b = null;
      for (const o of el.paths) { if (o === p || o.kind !== 'o') continue; const w = el.project(o, q.x, q.z); if (w.d > o.hw || Math.abs(el.yAt(o, w.s, q.x, q.z) - y) > 0.9) continue; const c = (w.tx * q.tx + w.tz * q.tz) * sg; if (!b || Math.abs(c) > Math.abs(b.c)) b = { o: o.id, s: w.s, c }; }
      if (!b) for (const w of el.samples(p, 0, p.L, 1)) if (Math.abs(w.s - s) > 60 && Math.hypot(w.x - q.x, w.z - q.z) < 1.5) { b = { o: p.id, s: w.s, c: (w.tx * q.tx + w.tz * q.tz) * sg }; break; } // un lazo que vuelve sobre sí mismo
      U.push({ p: p.id, fin, b });
    }
    return U;
  });
  for (const [j, u] of U.entries()) {
    if (j % 3 !== k) continue;
    if (!u.b) { check(`unión ${u.p}-${u.fin}`, false, 'no hay otra vía a esa altura'); continue; }
    for (const [m, dir] of [1, -1].entries()) {
      const tipo = clase[(j + m) % 3];
      const r = await E(async ([u, dir, tipo]) => {
        const g = window.__gye, el = g.manejo.g.elevated, p = el.paths[u.p], o = el.paths[u.b.o], sg = Math.sign(u.b.c) || 1;
        const A = u.fin ? el.samples(p, Math.max(p.sA, p.L - 45), p.L - 6, 3) : el.samples(p, 6, Math.min(p.sB, 45), 3).reverse();
        let B = sg > 0 ? el.samples(o, Math.min(o.L, u.b.s + 10), Math.min(o.sB, u.b.s + 55), 3) : el.samples(o, Math.max(o.sA, u.b.s - 55), Math.max(0, u.b.s - 10), 3).reverse();
        const S = [...A, ...B]; if (B.length < 3 || A.length < 3) return { corta: true }; if (dir < 0) S.reverse();
        const h = Math.atan2(S[1].z - S[0].z, S[1].x - S[0].x), id = tipo === 'propio' ? tipo : window.__tipo(tipo);
        if (tipo !== 'propio') window.__pon(g.ownCar, 53, -565, 0); // el propio no se queda parado en la salida del otro
        const v = tipo === 'propio' ? g.ownCar : window.__nuevo(id, S[0].x, S[0].z, h); window.__sube(v); window.__solo(); g.damage.repair(v); v.fuel = 1; window.__r = null; window.__piloto(); window.__pon(v, S[0].x, S[0].z, h); window.__arriba(v, dir > 0 ? p : o);
        await window.__corre(0.7);
        window.__r = { P: S.map((q) => [q.x, q.z]), i: 0, d: 1e9 }; g.police.level = 0; g.police.heat = 0;
        const via = dir > 0 ? o : p; let cae = 0, y0 = v.y; const s = await window.__corre(40, (v) => { if (!v) return true; if (window.__r.d < 7) return true; cae = Math.max(cae, y0 - v.y); y0 = v.y; return false; });
        const S0 = window.__s, r = { p: p.n, o: o.n, id, dir, s, d: window.__r.d, cae, choques: S0.choques, fuerte: S0.fuerte, atasco: S0.atasco, vuelco: S0.vuelco, duros: S0.duros.slice(0, 3), via: v.el === via, el: v.el && v.el.id, y: v.y, x: v.pos.x, z: v.pos.z };
        if (v !== g.ownCar) { window.__sube(g.ownCar); g.traffic.removeVehicle(v); }
        return r;
      }, [u, dir, tipo]);
      if (r.corta) { cuenta.corta = (cuenta.corta || 0) + 1; continue; }
      const ok = r.d < 7 && !r.vuelco && !r.fuerte && !r.atasco && r.cae < 0.5; cuenta[ok] = (cuenta[ok] || 0) + 1;
      if (!ok) check(`unión ${u.p}-${u.fin}`, false, JSON.stringify(r, (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x)));
    }
  }
  console.log('=== uniones', U.length, JSON.stringify(cuenta));
} else if (parte === 'golpes') {
  // el mismo choque con los dos manejos (con «hoy» al final, el de antes): cuánto daña y cuánto mueve
  await E(() => window.__quieto()); await E(() => { window.__gye.police.crime = () => {}; });
  const T = [];
  for (const tipo of ['propio', 'bus_urbano', 'moto_']) for (const contra of ['parado', 'de frente', 'por atrás', 'costado', 'pared']) for (const kmh of [15, 30, 50, 80]) T.push([tipo, contra, kmh]);
  for (const [tipo, contra, kmh] of T) {
    const r = await E(async ([tipo, contra, kmh, h]) => {
      const g = window.__gye, V = kmh / 3.6; if (contra === 'pared') h += Math.PI / 2;
      const fx = Math.cos(h), fz = Math.sin(h), v = tipo === 'propio' ? g.ownCar : window.__nuevo(window.__tipo(tipo), 53, -565, h);
      window.__sube(v); window.__solo(); window.__arregla(v); window.__pon(v, 53, -565, h); window.__p.piloto = null; window.__p.t = 0; await window.__corre(0.6);
      let o = null, vo = 0, ho = h; const L = v.t.L / 2 + 2.6;
      if (contra !== 'pared') { ho = contra === 'de frente' ? h + Math.PI : contra === 'costado' ? h + Math.PI / 2 : h; vo = contra === 'de frente' ? 8 : contra === 'por atrás' ? V * 0.5 : 0; const D = contra === 'por atrás' ? L + 2 : contra === 'de frente' ? L + 7 : L + 3; o = window.__nuevo('sedan', v.pos.x + fx * D, v.pos.z + fz * D, ho); }
      v.vel.x = fx * V; v.vel.z = fz * V; let imp = 0, n = 0, sum = 0, ant = V, a = 0, v1 = 0, t1 = 0, cae = false;
      const x0 = o && o.pos.x, z0 = o && o.pos.z;
      window.__p.piloto = (v) => { if (v.impact > 1) { n++; sum += v.impact; if (v.impact > imp) imp = v.impact; } else if (!n) ant = v.absSpeed; if (o && !n) { o.vel.x = Math.cos(ho) * vo; o.vel.z = Math.sin(ho) * vo; } return { t: !n ? Math.max(0, Math.min(1, V - v.absSpeed + 0.2)) : 0, s: 0, b: false }; };
      await window.__corre(contra === 'pared' ? 14 : 4, () => { if (g.player.vehicle !== v && !cae) { cae = true; imp = v.impact; n++; } if (n && !t1) t1 = 1; if (t1 && t1++ === 12) v1 = v.speed; return t1 > 100; });
      window.__p.piloto = null;
      const z = { a: ant * 3.6, imp, n, cae, dano: v.damage, otro: o ? o.damage : null, v1: v1 * 3.6, movio: o ? Math.hypot(o.pos.x - x0, o.pos.z - z0) : null };
      if (o) g.traffic.removeVehicle(o); if (v !== g.ownCar) { window.__sube(g.ownCar); g.traffic.removeVehicle(v); } return z;
    }, [tipo, contra, kmh, H0]);
    res.medidas[`${tipo} ${contra} ${kmh}`] = r;
    // un bus casi no siente a un carro despacio (basta con que lo haya movido); de la moto te caes si el golpe es fuerte
    check(`${tipo} ${contra} ${kmh}`, (r.n > 0 || r.movio > 1) && (r.dano < 1 || r.cae), JSON.stringify(r, (q, x) => (typeof x === 'number' ? +x.toFixed(3) : x)));
  }
} else if (parte.startsWith('trabajos')) {
  // taxi, ambulancia y bomberos completos: el piloto maneja por las calles, para donde toca y cobra
  await E(() => window.__quieto());
  await E(() => window.__gye.hud.ruta.load());
  for (const [tipo, k] of [['taxi', 'taxi'], ['ambulancia', 'amb'], ['cisterna', 'fire']]) {
    if (parte !== 'trabajos' && !parte.startsWith('trabajos-' + k)) continue;
    const r = await E(async ([tipo, k, h]) => {
      const g = window.__gye, J = g.jobs, P = g.player;
      const id = window.__tipo(tipo); if (!id) return { falta: true };
      const v = window.__nuevo(id, 53, -565, h); if (k === 'amb') v.amb = true; if (k === 'fire') v.fire = true; window.__sube(v); window.__pon(v, 53, -565, h); window.__r = null; window.__piloto(); await window.__corre(1);
      const m0 = g.wallet.money, pasos = []; if (!J.data) await window.__corre(20, () => !!J.data);
      J.toggle(); if (!J.shift) return { id, turno: false };
      let clave = '', s = 0, tarde = 0; // el piloto va lento: se le da más tiempo y se cuenta
      while (J.done < 1 && s < 420 && J.shift && J.job) {
        const j = J.job, c = j.stage + Math.round(j.tx) + ',' + Math.round(j.tz);
        if (c !== clave) { clave = c; if (j.stage !== 'spray') { window.__r = window.__trazo(v, j.tx, j.tz); if (!window.__r) return { id, sinRuta: true }; window.__r.P.push([j.tx, j.tz]); window.__r.meta = [j.tx, j.tz, k === 'fire' ? 24 : j.stage === 'pickup' ? 7 : (j.reach || 25) - 4]; } pasos.push(`${j.stage}@${s.toFixed(0)}s`); }
        if (j.left < 20) { j.left += 60; tarde++; } v.fuel = 1; g.police.level = 0; g.police.heat = 0;
        s += await window.__corre(1);
      }
      const S = window.__s, o = { id, pasos: pasos.join(' '), tarde, s, hechos: J.done, gano: g.wallet.money - m0, choques: S.choques, fuerte: S.fuerte, arreglos: S.arreglos, atasco: S.atasco, duros: S.duros.sort((a, b) => b[0] - a[0]).slice(0, 5), d: J.job && Math.hypot(J.job.tx - v.pos.x, J.job.tz - v.pos.z), queda: J.job && J.job.left };
      return o;
    }, [tipo, k, H0]);
    if (!(r.hechos >= 1)) console.log('traza', k, (await E(() => (window.__r && window.__r.traza) || [])).slice(-90).join(' | '), JSON.stringify(await E(() => window.__r && window.__r.meta)));
    await foto(`trabajo-${k}${hoy ? '-hoy' : ''}.jpg`);
    check(`trabajo ${k}`, r.hechos >= 1 && r.gano > 0, JSON.stringify(r, (q, x) => (typeof x === 'number' ? +x.toFixed(2) : x)));
    await E(async () => { const g = window.__gye, v = g.player.vehicle; if (g.jobs.shift) g.jobs.toggle(); window.__r = null; await window.__corre(1); if (v) { g.player.vehicle = null; v.driver = null; await window.__corre(0.2); g.traffic.removeVehicle(v); } });
  }
} else if (parte === 'juego') {
  // ---- joystick de verdad ----
  await E((h) => { const g = window.__gye; window.__sube(g.ownCar); window.__solo(); window.__pon(g.ownCar, 53, -565, h); window.__q = window.__p; window.__p = null; }, H0);
  await page.waitForTimeout(1500);
  const zona = await E(() => { const r = document.getElementById('stick-zone').getBoundingClientRect(); return { x: r.x + r.width * 0.4, y: r.y + r.height * 0.6 }; });
  const cdp = await ctx.newCDPSession(page);
  const dedo = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const est = () => E(() => { const v = window.__gye.player.vehicle; return { v: v.speed, h: v.heading, x: v.pos.x, z: v.pos.z, fis: !!v.fis }; });
  await dedo('touchStart', zona.x, zona.y); for (let i = 1; i <= 6; i++) await dedo('touchMove', zona.x, zona.y + i * 12); // hacia abajo: +z
  await page.waitForTimeout(4000);
  const a = await est(); check('joystick: el carro va hacia donde apunta', a.fis && a.v > 3 && Math.abs(Math.sin(a.h) - 1) < 0.35, JSON.stringify(a));
  await dedo('touchEnd'); let b; for (let i = 0; i < 24; i++) { await page.waitForTimeout(700); b = await est(); if (Math.abs(b.v) < 2.5) break; } // el navegador de prueba va lento: espera tiempo de juego check('al soltar el joystick frena solo', Math.abs(b.v) < 2.5, `${(b.v * 3.6).toFixed(0)} km/h`);
  await foto('juego-joystick.jpg');
  await E(() => { window.__p = window.__q; return window.__quieto(); });
  // ---- por debajo de un paso elevado, por el centro de la avenida: las columnas no traban ----
  const co = await E(async () => {
    const g = window.__gye, v = g.player.vehicle, el = g.manejo.g.elevated, p = el.paths.find((q) => q.n === 'José Julián Coronel' && q.kind === 'o' && q.L > 500), S = el.samples(p, 200, 340, 3), guarda = [v.pos.x, v.pos.z, v.heading], p0 = window.__p.piloto;
    window.__piloto(); window.__pon(v, S[0].x, S[0].z, Math.atan2(S[1].z - S[0].z, S[1].x - S[0].x)); await window.__corre(0.7);
    window.__r = { P: S.map((q) => [q.x, q.z]), i: 0, d: 1e9 };
    const s = await window.__corre(40, () => window.__r.d < 8), r = { s, d: window.__r.d, el: v.el ? v.el.id : null, choques: window.__s.choques, fuerte: window.__s.fuerte };
    window.__r = null; window.__p.piloto = p0; window.__p.t = window.__p.s = 0; window.__pon(v, ...guarda); g.damage.repair(v); await window.__corre(1); return r;
  });
  check('por debajo de un paso elevado: pasa entre las columnas', co.d < 8 && co.el === null && co.fuerte === 0, JSON.stringify(co));
  // ---- bajar, volver a subir ----
  const c = await E(async () => {
    const g = window.__gye, P = g.player, v = P.vehicle, r = {}; window.__p.b = true; await window.__corre(2.5); window.__p.b = false;
    P.toggleCar(true); await window.__corre(3); r.fuera = !P.vehicle && !v.fis; r.d = Math.hypot(P.pos.x - v.pos.x, P.pos.z - v.pos.z);
    P.toggleCar(true); await window.__corre(4); r.dentro = P.vehicle === v && !!v.fis; return r;
  });
  check('bajar y volver a subir', c.fuera && c.dentro && c.d < 5, JSON.stringify(c));
  // ---- tomar un carro con conductor ----
  const t = await E(async (h) => {
    const g = window.__gye, P = g.player, v = P.vehicle, fx = Math.cos(h), fz = Math.sin(h);
    P.toggleCar(true); await window.__corre(3);
    // un carro del tráfico de verdad: el jugador se para junto a la puerta, como cuando lo toma en la calle
    const T = g.traffic; T.maxCars = 30; for (let i = 0; i < 200 && !T.vehicles.some((q) => q.driver === 'ai' && q.t.L < 5.5); i++) T.spawnCar(P.pos.x, P.pos.z);
    const o = T.vehicles.find((q) => q.driver === 'ai' && q.t.L < 5.5); if (!o) return { nadie: true }; const A = o.ai; o.vel.x = o.vel.z = 0; A.speed = 0;
    P.pos.x = o.pos.x + Math.sin(o.heading) * (o.t.W / 2 + 0.9); P.pos.z = o.pos.z - Math.cos(o.heading) * (o.t.W / 2 + 0.9); await window.__corre(1 / 30);
    P.toggleCar(true); await window.__corre(8, () => P.vehicle === o && o.fis);
    const r = { tomado: P.vehicle === o, tipo: o.type, fis: !!o.fis };
    window.__solo(); window.__p.t = 1; r.v = 0; await window.__corre(3, () => { r.v = Math.max(r.v, o.speed); return false; }); window.__p.t = 0; return r;
  }, H0);
  check('tomar un carro con conductor y manejarlo', t.tomado && t.fis && t.v > 5, JSON.stringify(t));
  // ---- choque con otro carro parado y contra una pared: el daño, según el peso ----
  const d = await E(async (h) => {
    const g = window.__gye, P = g.player, v = g.ownCar, fx = Math.cos(h), fz = Math.sin(h); g.police.crime = () => {};
    window.__sube(v); window.__solo(); g.damage.repair(v); window.__pon(v, 53, -565, h); await window.__corre(1);
    const D = 55, o = window.__nuevo('sedan', 53 + fx * D, -565 + fz * D, h + 1.2); // con sus 55 m llega a los 100 km/h de siempre
    window.__p.t = 1; let imp = 0, a = 0; await window.__corre(5, (v) => { if (v.impact > imp) imp = v.impact; else if (!imp) a = v.speed; return imp > 0 && o.absSpeed < 0.3; });
    window.__p.t = 0; await window.__corre(2); return { a: a * 3.6, imp, dano: v.damage, otro: o.damage, movio: Math.hypot(o.pos.x - 53 - fx * D, o.pos.z + 565 - fz * D), libre: !Object.hasOwn(o, 'drive') };
  }, H0);
  // el Deepal pesa más que el sedán: siente menos y se daña menos (masas.js)
  check('choque con un carro parado: daña a los dos (menos al más pesado) y lo empuja', d.imp > 8 && d.dano > 0.05 && d.otro > d.dano && d.otro > 0.1 && d.movio > 3 && d.libre, JSON.stringify(d)); await foto('juego-choque.jpg');
  // ---- volcado: se para solo ----
  const w = await E(async (h) => {
    const g = window.__gye, v = g.ownCar; g.damage.repair(v); window.__pon(v, 53, -565, h); await window.__corre(0.6);
    v.fis.b.setRotation({ x: Math.sin(1.5), y: 0, z: 0, w: Math.cos(1.5) }, true); v.fis.b.setTranslation({ x: v.pos.x, y: v.y + 2, z: v.pos.z }, true); await window.__corre(0.8); const caido = v.fis.up; await window.__corre(5); return { caido, up: v.fis.up, x: v.pos.x, z: v.pos.z };
  }, H0);
  check('volcado: se para solo', w.caido < 0.35 && w.up > 0.95, JSON.stringify(w));
  // ---- sin gasolina, una misión que lo frena, y mover el carro desde afuera ----
  const f = await E(async (h) => {
    const g = window.__gye, v = g.ownCar, r = {}; window.__pon(v, 53, -565, h); window.__p.t = 1; await window.__corre(2); r.v = v.speed;
    v.vel.x = v.vel.z = 0; await window.__corre(1 / 60); r.frenado = v.speed;
    v.fuel = 0; await window.__corre(4); r.seco = v.absSpeed; v.fuel = 1; await window.__corre(1.5); r.lleno = v.speed;
    v.pos.x = 393; v.pos.z = -902; v.sync(); window.__p.t = 0; await window.__corre(1.5); r.lejos = Math.hypot(v.pos.x - 393, v.pos.z + 902); r.y = v.y - g.suelo.heightAt(v.pos.x, v.pos.z); return r;
  }, H0);
  check('frenado desde afuera, sin gasolina y trasladado', f.v > 8 && f.frenado < 1 && f.seco < 1 && f.lleno > 3 && f.lejos < 25 && Math.abs(f.y) < 0.4, JSON.stringify(f));
  // ---- arresto ----
  const ar = await E(async (h) => { const g = window.__gye, P = g.player, v = g.ownCar; window.__pon(v, 53, -565, h); await window.__corre(0.5); g.police.level = 1; g.police.bust(P); await window.__corre(4); return { fuera: !P.vehicle, suelto: !v.fis && !g.manejo.v, sano: window.__sano(v) }; }, H0);
  check('arresto manejando', ar.fuera && ar.suelto && ar.sano, JSON.stringify(ar));
  // ---- si Rapier falla, el carro sigue con el manejo de siempre ----
  const z = await E(async (h) => { const g = window.__gye, v = g.ownCar; v.dead = false; window.__sube(v); window.__pon(v, 53, -565, h); await window.__corre(0.5); const r = { antes: !!v.fis }; if (v.fis) v.fis.paso = () => { throw new Error('a propósito'); }; window.__p.t = 1; await window.__corre(2); r.v = v.speed; r.fis = !!v.fis; window.__p.t = 0; return r; }, H0);
  check('si Rapier falla, se sigue manejando', z.antes && !z.fis && z.v > 5, JSON.stringify(z)); avisos.length = 0;
}
check('sin errores en la página', errores.length === 0, errores.slice(0, 3).join(' | '));
check('Rapier no se cayó', avisos.length === 0, avisos.slice(0, 3).join(' | '));
fs.writeFileSync(`${out}/resultado-${parte}${hoy ? '-hoy' : ''}.json`, JSON.stringify(res, null, 1));
await browser.close();
console.log(fallas ? `${fallas} fallas` : 'todo bien');
process.exit(fallas ? 1 : 0);
