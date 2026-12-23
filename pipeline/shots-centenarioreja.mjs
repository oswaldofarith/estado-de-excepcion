// La reja del Parque Centenario (centenarioreja.js) en un Chromium sin pantalla, en computadora y teléfono, de día y de
// noche. Revisa en el juego armado, con sus choques de verdad (world.collide) y sus peatones de verdad (traffic.js):
//  · que el personaje (0,45 m) y un carro (1,1 m) choquen con la reja en todo el contorno y pasen por las cuatro entradas,
//    de afuera hacia adentro y de vuelta;
//  · en computadora, que el personaje entre y salga caminando con el teclado por la entrada de Garaycoa y que la reja
//    lo pare al lado de la entrada;
//  · que un peatón que viene por la vereda de cada calle entre al parque por la entrada (pasando por la esquina si hace
//    falta), que uno que sale del parque siga por la calle, y que ninguno de los que andan sueltos atraviese la reja;
//  · que los puntos de ?en=centenarioeste|oeste|norte|sur queden libres y fuera de la reja; sin errores en la consola.
// Toma capturas de cada entrada desde afuera y desde adentro, de un lado largo, de una esquina, desde arriba y de noche.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-centenarioreja.mjs capturas     (BASE=… para otro)
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok: !!ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok   ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const note = (size, name, extra) => { results.push({ size, name, ok: true, extra: String(extra) }); console.log(`     [${size}] ${name}: ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// el marco del parque (centenario.js): u hacia el este por la 9 de Octubre, v hacia el norte
const C = [-473.2, -204.8], E = [0.95675, 0.29092], N = [E[1], -E[0]];
const P = (u, v) => [C[0] + E[0] * u + N[0] * v, C[1] + E[1] * u + N[1] * v];
const V = (name, eye, ey, look, ly) => ({ name, eye: P(...eye), ey, look: P(...look), ly });
const VIEWS = [
  V('este-afuera', [103, 0], 2.4, [60, 5], 4), V('este-adentro', [58, 4], 2, [100, 5], 2.5), V('este-cerca', [91, 12], 1.8, [80, 2], 1.6),
  V('oeste-afuera', [-76, -2], 2.4, [-40, 5], 4), V('oeste-adentro', [-34, 4], 2, [-70, 4], 2.5),
  V('norte-afuera', [-12, 98], 2.4, [-8, 60], 3), V('norte-adentro', [-6, 58], 2, [-10, 95], 2.5),
  V('sur-afuera', [26, -122], 2.4, [21, -85], 3), V('sur-adentro', [19, -82], 2, [24, -118], 2.5),
  V('lado-sur', [99, -104], 2, [30, -107], 1.5), V('lado-este', [92, 60], 2.2, [86, -20], 1.5), V('esquina-noreste', [90, 104], 6, [55, 65], 1),
  V('aerea', [20, -170], 210, [15, -5], 0), V('aerea-este', [170, 4], 70, [60, 4], 0),
];
async function shot(page, view) {
  const data = await page.evaluate((v) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(50, innerWidth / innerHeight, 0.5, 4000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const h = (x, z) => g.suelo.heightAt(x, z);
    cam.position.set(v.eye[0], h(v.eye[0], v.eye[1]) + v.ey, v.eye[1]);
    cam.lookAt(v.look[0], h(v.look[0], v.look[1]) + v.ly, v.look[1]);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, view);
  return Buffer.from(data.split(',')[1], 'base64');
}

// ayudas que corren dentro de la página
const HELPERS = `(() => {
  const g = window.__gye, R = g.landmarks.north.centenarioReja, w = g.world;
  const ring = R.line.slice(0, -1);
  const inside = (x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const cr = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  const hit = (a, b) => R.pieces.some((p) => cr(a[0], a[1], b[0], b[1], p[0], p[1]) * cr(a[0], a[1], b[0], b[1], p[2], p[3]) < 0 && cr(p[0], p[1], p[2], p[3], a[0], a[1]) * cr(p[0], p[1], p[2], p[3], b[0], b[1]) < 0);
  const dFence = (x, z) => { let d = 1e9; for (const p of R.pieces) { const dx = p[2] - p[0], dz = p[3] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t)); } return d; };
  const at = (s) => { const L = R.line; for (let i = 0; i < L.length - 1; i++) { const [ax, az, sa] = L[i], [bx, bz, sb] = L[i + 1]; if (s <= sb || i === L.length - 2) { const t = (s - sa) / (sb - sa), l = Math.hypot(bx - ax, bz - az); return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / l, tz: (bz - az) / l, ox: (bz - az) / l, oz: -(bx - ax) / l }; } } };
  // camina derecho como el personaje: avanza 5 cm y choca (player.js hace lo mismo cada cuadro)
  const walk = (x, z, dx, dz, dist, r) => { const pos = { x, z }, o = { x: 0, z: 0, hit: false }; for (let d = 0; d < dist; d += 0.05) { pos.x += dx * 0.05; pos.z += dz * 0.05; w.collide(pos, r, o); } return pos; };
  window.__rj = { R, inside, hit, dFence, at, walk };
})()`;

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=centenarioeste&hora=10&lluvia=no&vista=arriba', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  const hay = await page.evaluate(() => !!(window.__gye.landmarks.north.centenarioReja && window.__gye.landmarks.exact && window.__gye.landmarks.exact.centenarioeste));
  check(size, 'la reja del parque existe y ?en=centenarioeste también', hay);
  if (!hay) { await ctx.close(); continue; }
  await page.evaluate(HELPERS);
  check(size, 'se arman el parque y los cuatro lados de la reja', await waitFor(page, () => window.__gye.landmarks.north.sites.filter((s) => s.key.startsWith('centenario')).every((s) => s.obj), 90000));
  await waitFor(page, () => window.__gye.world.pending === 0, 90000);
  await page.waitForTimeout(2500);

  // ---- dónde aparece con ?en=centenarioeste ----
  const start = await page.evaluate(() => { const g = window.__gye, J = window.__rj, p = g.player.pos, e = g.landmarks.exact.centenarioeste; return { d: Math.hypot(p.x - e.x, p.z - e.z), inside: J.inside(p.x, p.z), dF: J.dFence(p.x, p.z), veh: !!g.player.vehicle }; });
  check(size, 'con ?en=centenarioeste aparece en la vereda, frente a la entrada', start.d < 3 && !start.inside && start.dF > 1 && !start.veh, `a ${start.d.toFixed(1)} m del punto, a ${start.dF.toFixed(1)} m de la reja`);
  await page.screenshot({ path: `${out}/${size}-juego-este.png` });

  // ---- la reja choca en todo el contorno; las entradas dejan pasar (choques de verdad) ----
  const col = await page.evaluate(() => {
    const J = window.__rj, R = J.R, r = { reja: 0, pasa: [], carro: 0, pasaCarro: [], puertas: {}, sitios: {} };
    for (const p of R.pieces) {
      const L = p[5] - p[4];
      for (let s = p[4] + 1.2; s <= p[5] - 1.2; s += 2.5) {
        const q = J.at(s);
        for (const [rad, key, bad] of [[0.45, 'reja', r.pasa], [1.1, 'carro', r.pasaCarro]]) {
          r[key]++;
          // de afuera hacia adentro y de adentro hacia afuera
          const a = J.walk(q.x + q.ox * 2.5, q.z + q.oz * 2.5, -q.ox, -q.oz, 6, rad), b = J.walk(q.x - q.ox * 2.5, q.z - q.oz * 2.5, q.ox, q.oz, 6, rad);
          if (J.inside(a.x, a.z) || !J.inside(b.x, b.z)) bad.push(Math.round(s));
        }
      }
      void L;
    }
    for (const g of R.gates) {
      const o = { entra: 0, sale: 0, carro: 0, de: 0 };
      for (const d of [-(g.w / 2 - 1), -g.w / 4, 0, g.w / 4, g.w / 2 - 1]) {
        const q = J.at(g.s + d);
        o.de++;
        const a = J.walk(q.x + q.ox * 3, q.z + q.oz * 3, -q.ox, -q.oz, 7, 0.45);
        if (J.inside(a.x, a.z)) o.entra++;
        const b = J.walk(q.x - q.ox * 3, q.z - q.oz * 3, q.ox, q.oz, 7, 0.45);
        if (!J.inside(b.x, b.z)) o.sale++;
        if (d === 0) { const c = J.walk(q.x + q.ox * 4, q.z + q.oz * 4, -q.ox, -q.oz, 9, 1.1); o.carro = J.inside(c.x, c.z) ? 1 : 0; }
      }
      r.puertas[g.key] = o;
      // el punto de ?en= de cada entrada
      const e = window.__gye.landmarks.exact['centenario' + g.key];
      r.sitios[g.key] = e ? { inside: J.inside(e.x, e.z), dF: J.dFence(e.x, e.z), blocked: window.__gye.world.blocked(e.x, e.z), hit: window.__gye.world.collide({ x: e.x, z: e.z }, 0.45).hit } : null;
    }
    return r;
  });
  check(size, 'el personaje no atraviesa la reja en ningún punto del contorno', col.reja > 150 && col.pasa.length === 0, `${col.reja} puntos probados${col.pasa.length ? ', pasa en s=' + col.pasa.slice(0, 8).join(',') : ''}`);
  check(size, 'un carro tampoco la atraviesa', col.carro > 150 && col.pasaCarro.length === 0, `${col.carro} puntos probados${col.pasaCarro.length ? ', pasa en s=' + col.pasaCarro.slice(0, 8).join(',') : ''}`);
  for (const [k, o] of Object.entries(col.puertas)) {
    check(size, `entrada ${k}: el personaje entra y sale`, o.entra === o.de && o.sale === o.de, `entra por ${o.entra} de ${o.de} carriles y sale por ${o.sale} de ${o.de}`);
    note(size, `entrada ${k}: un carro por el centro`, o.carro ? 'pasa' : 'no pasa');
    const e = col.sitios[k];
    check(size, `?en=centenario${k} queda libre en la vereda`, e && !e.inside && e.dF > 1 && !e.blocked && !e.hit, e ? `a ${e.dF.toFixed(1)} m de la reja` : 'no existe');
  }

  // ---- caminando de verdad con el teclado (computadora, vista de arriba: las flechas apuntan en el mapa) ----
  if (!tel) {
    const hold = async (key, done, ms) => { await page.keyboard.down(key); const ok = await waitFor(page, done, ms); await page.keyboard.up(key); return ok; };
    const pos = () => page.evaluate(() => { const p = window.__gye.player.pos, J = window.__rj; return { x: p.x, z: p.z, inside: J.inside(p.x, p.z), dF: J.dFence(p.x, p.z) }; });
    const a0 = await pos();
    const entro = await hold('ArrowLeft', () => { const p = window.__gye.player.pos, J = window.__rj; return J.inside(p.x, p.z) && J.dFence(p.x, p.z) > 4; }, 60000);
    const a1 = await pos();
    check(size, 'caminando con el teclado entra por la entrada de Garaycoa', entro && a1.inside, `caminó ${Math.hypot(a1.x - a0.x, a1.z - a0.z).toFixed(1)} m`);
    await page.screenshot({ path: `${out}/${size}-juego-adentro.png` });
    const salio = await hold('ArrowRight', () => { const p = window.__gye.player.pos, J = window.__rj; return !J.inside(p.x, p.z) && J.dFence(p.x, p.z) > 3; }, 60000);
    const a2 = await pos();
    check(size, 'y sale caminando por la misma entrada', salio && !a2.inside, `caminó ${Math.hypot(a2.x - a1.x, a2.z - a1.z).toFixed(1)} m`);
    // contra la reja, 35 m al norte de la entrada: camina hacia el parque y la reja lo para
    await page.evaluate(() => { const g = window.__gye, J = window.__rj, q = J.at(J.R.gates.find((x) => x.key === 'este').s - 35); g.player.pos.x = q.x + q.ox * 3; g.player.pos.z = q.z + q.oz * 3; g.player.speed = 0; });
    const b0 = await pos();
    // (el dibujo por software va a 1 o 2 cuadros por segundo y cada cuadro avanza 0,05 s de juego como mucho: hay que darle tiempo a llegar)
    await hold('ArrowLeft', () => window.__rj.dFence(window.__gye.player.pos.x, window.__gye.player.pos.z) < 0.6, 150000);
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(12000); await page.keyboard.up('ArrowLeft');
    const b1 = await pos();
    check(size, 'caminando contra la reja se queda afuera', !b0.inside && !b1.inside && b1.dF < 0.7 && b1.dF > 0.35, `quedó a ${b1.dF.toFixed(2)} m de la reja`);
    await page.screenshot({ path: `${out}/${size}-juego-contra-la-reja.png` });
  }

  // ---- los peatones (traffic.updatePed de verdad) ----
  // Se toma prestado un peatón de la ciudad y se lo pone a caminar por la vereda de cada calle que llega a una entrada,
  // y de adentro hacia afuera; nunca debe cortar la reja, y por cada entrada alguno debe entrar y alguno salir.
  await page.evaluate(() => { const g = window.__gye, e = g.landmarks.exact.centenariosur; g.player.pos.x = e.x; g.player.pos.z = e.z; g.player.speed = 0; });
  await waitFor(page, () => window.__gye.traffic.peds.some((p) => p.edge), 60000);
  const ped = await page.evaluate(() => {
    const g = window.__gye, J = window.__rj, T = g.traffic, w = g.world;
    const dC = (n) => Math.hypot(n.x + 473.2, n.z + 204.8);
    const p0 = T.peds.filter((p) => p.edge).sort((a, b) => dC(a.to) - dC(b.to))[0];
    if (!p0 || dC(p0.to) > 300) return { err: 'no hay peatones cerca del parque' };
    // el grafo de calles, desde el nodo de un peatón
    const nodes = new Set(), stack = [p0.to];
    while (stack.length) { const n = stack.pop(); if (nodes.has(n)) continue; nodes.add(n); if (dC(n) > 300) continue; for (const e of n.edges) stack.push(e.a === n ? e.b : e.a); }
    const NO = new Set(['motorway', 'service', 'runway', 'taxiway', 'motorway_link']);
    const okEdge = (e) => !NO.has(e.t) && (e.drive || !w.walkCut(e.a.x, e.a.z, e.b.x, e.b.z));
    const gateOf = (e) => { let best = null, bd = 1e9; for (const q of J.R.gates) { const c = J.at(q.s), mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2, d = Math.hypot(c.x - mx, c.z - mz); if (d < bd) { bd = d; best = q; } } return best.key; };
    const r = { nodos: nodes.size, corta: [], entra: {}, sale: {}, pruebas: 0, via: 0 };
    const keep = { ...p0, pos: { ...p0.pos } }, rnd = Math.random, veh = T.vehicles;
    T.vehicles = []; // sin carros: que no se aparte de ninguno durante la prueba
    const run = (from, to, edge, side, c, label, back = 4) => {
      const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
      Object.assign(p0, { from, to, edge, side, via: false, down: 0, flee: 0, dog: null });
      const t0 = Math.max(0, 1 - back / l); // arranca 4 m antes de la esquina (o desde el otro extremo)
      p0.pos.x = from.x + dx * t0 - (dz / l) * side; p0.pos.z = from.z + dz * t0 + (dx / l) * side;
      Math.random = () => c;
      let cambios = 0, prev = [p0.pos.x, p0.pos.z], e0 = edge, cruzo = null, usoVia = false;
      const startIn = J.inside(prev[0], prev[1]);
      for (let k = 0; k < 900 && cambios < 2; k++) {
        T.updatePed(p0, 0.1, g.player);
        const now = [p0.pos.x, p0.pos.z];
        if (J.hit(prev, now)) { r.corta.push(label + ' (azar ' + c + ')'); break; }
        if (J.inside(now[0], now[1]) !== J.inside(prev[0], prev[1])) cruzo = J.inside(now[0], now[1]) ? 'entra' : 'sale';
        if (p0.via) usoVia = true;
        if (p0.edge !== e0) { cambios++; e0 = p0.edge; }
        prev = now;
      }
      r.pruebas++; if (usoVia) r.via++;
      void startIn;
      return cruzo;
    };
    try {
      for (const n of nodes) for (const e of n.edges) {
        if (e.drive || e.a !== n) continue;
        const ia = J.inside(e.a.x, e.a.z), ib = J.inside(e.b.x, e.b.z);
        if (ia === ib || !okEdge(e)) continue; // solo las veredas que cruzan el contorno (por una entrada)
        const O = ia ? e.b : e.a, I = ia ? e.a : e.b, key = gateOf(e);
        // de la calle hacia adentro: por cada calle que llega a la esquina de afuera, por sus dos veredas
        for (const ein of O.edges) {
          if (ein === e || !okEdge(ein)) continue;
          const M = ein.a === O ? ein.b : ein.a;
          for (const side of ein.drive ? [ein.w / 2 + 1.5, -(ein.w / 2 + 1.5)] : [0]) for (const c of [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) {
            if (run(M, O, ein, side, c, `${ein.name || ein.t} → entrada ${key}`) === 'entra') r.entra[key] = (r.entra[key] || 0) + 1;
          }
        }
        // de adentro hacia afuera: llega a la esquina de afuera y sigue por cualquier calle
        for (const c of [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) if (run(I, O, e, (c - 0.5) * 1.6, c, `sale por la entrada ${key}`, 1e9) === 'sale') r.sale[key] = (r.sale[key] || 0) + 1;
      }
    } finally { Math.random = rnd; T.vehicles = veh; Object.assign(p0, keep); p0.pos.x = keep.pos.x; p0.pos.z = keep.pos.z; }
    return r;
  });
  if (ped.err) check(size, 'hay peatones para probar', false, ped.err);
  else {
    check(size, 'ningún peatón de prueba corta la reja', ped.pruebas > 30 && ped.corta.length === 0, `${ped.pruebas} recorridos, ${ped.via} pasaron primero por la esquina${ped.corta.length ? '; cortan: ' + [...new Set(ped.corta)].slice(0, 5).join(' | ') : ''}`);
    for (const k of ['este', 'oeste', 'norte', 'sur']) check(size, `peatones: entran y salen por la entrada ${k}`, ped.entra[k] > 0 && ped.sale[k] > 0, `entraron ${ped.entra[k] || 0}, salieron ${ped.sale[k] || 0}`);
  }
  // los que andan sueltos: se los sigue un rato desde cada entrada; ninguno corta la reja
  let sueltos = { vistos: 0, corta: 0, porPuerta: 0, adentro: 0 };
  for (const k of ['sur', 'oeste', 'norte', 'este']) {
    await page.evaluate((k) => { const g = window.__gye, e = g.landmarks.exact['centenario' + k]; g.player.pos.x = e.x; g.player.pos.z = e.z; g.player.speed = 0; if (e.face) g.player.heading = Math.atan2(e.face.z - e.z, e.face.x - e.x); }, k);
    await page.waitForTimeout(3000);
    await waitFor(page, () => window.__gye.world.pending === 0, 30000);
    if (k !== 'este') await page.screenshot({ path: `${out}/${size}-juego-${k}.png` });
    const s = await page.evaluate(() => new Promise((res) => {
      const g = window.__gye, J = window.__rj, last = new Map(), r = { vistos: 0, corta: 0, porPuerta: 0, adentro: 0 };
      const seen = new Set(), t0 = performance.now();
      const tick = () => {
        for (const p of g.traffic.peds) {
          if (p.down > 0) continue;
          const now = [p.pos.x, p.pos.z], prev = last.get(p);
          if (!seen.has(p)) { seen.add(p); r.vistos++; }
          if (prev && Math.hypot(now[0] - prev[0], now[1] - prev[1]) < 6) {
            if (J.hit(prev, now)) r.corta++;
            else if (J.inside(prev[0], prev[1]) !== J.inside(now[0], now[1])) r.porPuerta++;
          }
          last.set(p, now);
        }
        if (performance.now() - t0 < 20000) setTimeout(tick, 250);
        else { for (const p of g.traffic.peds) if (J.inside(p.pos.x, p.pos.z)) r.adentro++; res(r); }
      };
      tick();
    }));
    for (const q of Object.keys(sueltos)) sueltos[q] += s[q];
  }
  check(size, 'ningún peatón suelto atraviesa la reja', sueltos.corta === 0, `${sueltos.vistos} peatones seguidos 20 s desde cada entrada; ${sueltos.porPuerta} pasaron por una entrada; ${sueltos.adentro} estaban dentro del parque`);

  // ---- capturas ----
  const info = await page.evaluate(() => {
    const g = window.__gye; let tris = 0, n = 0;
    for (const s of g.landmarks.north.sites) if (s.key.startsWith('centenario-reja-') && s.obj) { n++; s.obj.traverse((m) => { if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); }
    return { tris: Math.round(tris), n };
  });
  note(size, 'triángulos de la reja', `${info.tris} en ${info.n} lados`);
  for (const v of VIEWS) if (!tel || ['este-afuera', 'oeste-afuera', 'norte-afuera', 'sur-afuera', 'este-adentro', 'aerea'].includes(v.name)) fs.writeFileSync(`${out}/${size}-${v.name}.png`, await shot(page, v));
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
  note(size, 'cuadros por segundo (por software, no es un teléfono de verdad)', fps.toFixed(1));
  await page.evaluate(() => window.__gye.daynight.skip(11));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${size}-noche-juego.png` });
  for (const n of tel ? ['este-afuera'] : ['este-afuera', 'oeste-afuera', 'sur-afuera', 'este-adentro', 'aerea-este']) fs.writeFileSync(`${out}/${size}-noche-${n}.png`, await shot(page, VIEWS.find((v) => v.name === n)));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
