// Las rejas de los parques Seminario, La Victoria, Chile y España (parquesreja.js) en un Chromium sin pantalla, en
// computadora y teléfono, de día y de noche. Revisa en el juego armado, con sus choques de verdad (world.collide), sus
// peatones de verdad (traffic.js) y su gente de parque de verdad (citylife.js), en cada uno de los cuatro parques:
//  · que el personaje (0,45 m) y un carro (1,1 m) choquen con la reja en todo el contorno y que el personaje pase por
//    todas las entradas, de afuera hacia adentro y de vuelta;
//  · que los puntos de ?en=<parque><lado> queden libres, en la vereda y fuera de la reja;
//  · que ningún peatón de la calle corte la reja al doblar por las esquinas de alrededor, y que por las puertas del
//    Seminario a las que llega una vereda del mapa entren y salgan;
//  · que un paseante del parque vaya de adentro hacia afuera y de vuelta por cada entrada, y que en cinco minutos de
//    paseo nadie del parque atraviese la reja;
//  · en computadora, que el personaje entre y salga caminando con el teclado por la entrada de la Av. Quito de La
//    Victoria y que la reja lo pare al lado de la entrada; sin errores en la consola.
// Toma capturas de cada entrada desde afuera y desde adentro, de una esquina, desde arriba y de noche, y deja las vistas
// en vistas.json. Con ANTES=<vistas.json> solo toma esas mismas vistas (para comparar con el juego sin las rejas).
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-parquesreja.mjs capturas     (BASE=… para otro)
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const ANTES = process.env.ANTES ? JSON.parse(fs.readFileSync(process.env.ANTES, 'utf8')) : null;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok: !!ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok   ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const note = (size, name, extra) => { results.push({ size, name, ok: true, extra: String(extra) }); console.log(`     [${size}] ${name}: ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const ORDEN = ['victoria', 'seminario', 'chile', 'espana'];
const NOMBRE = { victoria: 'La Victoria', seminario: 'Seminario', chile: 'Chile', espana: 'España' };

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
// lleva al personaje a un punto y espera a que la ciudad y los lugares de alrededor terminen de armarse
async function ir(page, x, z, face) {
  await page.evaluate(([x, z, face]) => { const g = window.__gye; g.player.pos.x = x; g.player.pos.z = z; g.player.speed = 0; if (face) g.player.heading = Math.atan2(face[1] - z, face[0] - x); }, [x, z, face || null]);
  await page.waitForTimeout(3500);
  await waitFor(page, () => window.__gye.world.pending === 0, 90000);
  await waitFor(page, ([x, z]) => window.__gye.landmarks.north.sites.filter((s) => Math.hypot(s.x - x, s.z - z) - s.r < 60).every((s) => s.obj), 90000, [x, z]);
  await page.waitForTimeout(2500);
}
async function abrir(ctx, tel, en) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + `en=${en}&hora=10&lluvia=no&vista=arriba`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  return { page, errors };
}

// ---------- solo las vistas de antes (el juego sin las rejas) ----------
if (ANTES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const first = ANTES.parques[ORDEN[0]];
  const { page } = await abrir(ctx, false, `${first.en[0].toFixed(1)},${first.en[1].toFixed(1)}`);
  for (const k of ORDEN) {
    const P = ANTES.parques[k];
    await ir(page, P.en[0], P.en[1], P.centro);
    for (const v of P.vistas) if (v.antes) fs.writeFileSync(`${out}/pc-${k}-${v.name}.png`, await shot(page, v));
    console.log('antes:', k);
  }
  await browser.close();
  process.exit(0);
}

// ayudas que corren dentro de la página
const HELPERS = `(() => {
  const g = window.__gye, PR = g.landmarks.north.parquesReja, w = g.world, parks = {};
  const cr = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  for (const R of PR.parques) {
    const ring = R.line.slice(0, -1);
    const inside = (x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const hit = (a, b) => R.pieces.some((p) => cr(a[0], a[1], b[0], b[1], p[0], p[1]) * cr(a[0], a[1], b[0], b[1], p[2], p[3]) < 0 && cr(p[0], p[1], p[2], p[3], a[0], a[1]) * cr(p[0], p[1], p[2], p[3], b[0], b[1]) < 0);
    const dFence = (x, z) => { let d = 1e9; for (const p of R.pieces) { const dx = p[2] - p[0], dz = p[3] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t)); } return d; };
    const at = (s) => { const L = R.line; for (let i = 0; i < L.length - 1; i++) { const [ax, az, sa] = L[i], [bx, bz, sb] = L[i + 1]; if (s <= sb || i === L.length - 2) { const t = (s - sa) / (sb - sa), l = Math.hypot(bx - ax, bz - az); return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / l, tz: (bz - az) / l, ox: (bz - az) / l, oz: -(bx - ax) / l }; } } };
    const gateAt = (x, z) => { let best = null, bd = 1e9; for (const q of R.gates) { const c = at(q.s), d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = q; } } return best.key; };
    parks[R.key] = { R, inside, hit, dFence, at, gateAt };
  }
  // camina derecho como el personaje: avanza 5 cm y choca (player.js hace lo mismo cada cuadro)
  const walk = (x, z, dx, dz, dist, r) => { const pos = { x, z }, o = { x: 0, z: 0, hit: false }; for (let d = 0; d < dist; d += 0.05) { pos.x += dx * 0.05; pos.z += dz * 0.05; w.collide(pos, r, o); } return pos; };
  const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  window.__pr = { parks, walk, inPoly };
})()`;

// las vistas de cada parque, calculadas de su reja: cada entrada desde afuera y desde adentro, una esquina y desde arriba
const vistasDe = (key) => {
  const J = window.__pr.parks[key], R = J.R, v = [];
  for (const g of R.gates) {
    const q = J.at(g.s);
    v.push({ name: g.key + '-afuera', eye: [q.x + q.ox * 15 + q.tx * 4, q.z + q.oz * 15 + q.tz * 4], ey: 2.6, look: [q.x - q.ox * 12, q.z - q.oz * 12], ly: 2.5, antes: true, gate: g.key });
    v.push({ name: g.key + '-adentro', eye: [q.x - q.ox * 14 - q.tx * 3, q.z - q.oz * 14 - q.tz * 3], ey: 2, look: [q.x + q.ox * 10, q.z + q.oz * 10], ly: 2.2, gate: g.key });
    v.push({ name: g.key + '-cerca', eye: [q.x + q.ox * 6 + q.tx * (g.w / 2 + 3), q.z + q.oz * 6 + q.tz * (g.w / 2 + 3)], ey: 1.8, look: [q.x, q.z], ly: 1.5, gate: g.key });
  }
  const [x0, z0] = R.line[0], dx = x0 - R.cx, dz = z0 - R.cz, l = Math.hypot(dx, dz);
  v.push({ name: 'esquina', eye: [x0 + (dx / l) * 16, z0 + (dz / l) * 16], ey: 7, look: [R.cx, R.cz], ly: 0, antes: true });
  v.push({ name: 'aerea', eye: [R.cx + R.r * 0.25, R.cz + R.r * 1.5], ey: R.r * 2.1, look: [R.cx, R.cz], ly: 0, antes: true });
  const g0 = R.gates.find((g) => g.lado === 'oeste') || R.gates[0], e = window.__gye.landmarks.exact[key + g0.key];
  return { en: [e.x, e.z], centro: [R.cx, R.cz], puerta: g0.key, gates: R.gates.map((g) => g.key), vistas: v };
};

const VISTAS = { parques: {} };
for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const { page, errors } = await abrir(ctx, tel, 'victoriaoeste');
  const hay = await page.evaluate(() => { const g = window.__gye; return !!(g.landmarks.north.parquesReja && g.landmarks.exact && g.landmarks.exact.victoriaoeste && g.world.rejaPuertas); });
  check(size, 'las rejas de los parques existen y ?en=victoriaoeste también', hay);
  if (!hay) { await ctx.close(); continue; }
  await page.evaluate(HELPERS);

  for (const key of ORDEN) {
    const N = NOMBRE[key];
    const V = await page.evaluate(vistasDe, key);
    VISTAS.parques[key] = V;
    await ir(page, V.en[0], V.en[1], V.centro);
    if (key !== 'seminario') check(size, `${N}: la reja se arma`, await waitFor(page, (k) => window.__gye.landmarks.north.sites.filter((s) => s.key === 'reja-' + k).every((s) => s.obj), 90000, key));

    // ---- dónde aparece con ?en=<parque><lado> (el primero es de verdad con la dirección; los demás, el mismo punto) ----
    if (key === 'victoria') {
      const start = await page.evaluate(() => { const g = window.__gye, J = window.__pr.parks.victoria, p = g.player.pos, e = g.landmarks.exact.victoriaoeste; return { d: Math.hypot(p.x - e.x, p.z - e.z), inside: J.inside(p.x, p.z), dF: J.dFence(p.x, p.z), veh: !!g.player.vehicle }; });
      check(size, 'con ?en=victoriaoeste aparece en la vereda, frente a la entrada', start.d < 3 && !start.inside && start.dF > 1 && !start.veh, `a ${start.d.toFixed(1)} m del punto, a ${start.dF.toFixed(1)} m de la reja`);
    }
    await page.screenshot({ path: `${out}/${size}-${key}-juego.png` });

    // ---- la reja choca en todo el contorno; las entradas dejan pasar (choques de verdad) ----
    const col = await page.evaluate((key) => {
      const PRH = window.__pr, J = PRH.parks[key], R = J.R, r = { reja: 0, pasa: [], carro: 0, pasaCarro: [], puertas: {}, sitios: {} };
      for (const p of R.pieces) for (let s = p[4] + 1.2; s <= p[5] - 1.2; s += 2) {
        const q = J.at(s);
        for (const [rad, k, bad] of [[0.45, 'reja', r.pasa], [1.1, 'carro', r.pasaCarro]]) {
          r[k]++;
          // de afuera hacia adentro y de adentro hacia afuera
          const a = PRH.walk(q.x + q.ox * 2.5, q.z + q.oz * 2.5, -q.ox, -q.oz, 6, rad), b = PRH.walk(q.x - q.ox * 2.5, q.z - q.oz * 2.5, q.ox, q.oz, 6, rad);
          if (J.inside(a.x, a.z) || !J.inside(b.x, b.z)) bad.push(Math.round(s));
        }
      }
      for (const g of R.gates) {
        const o = { entra: 0, sale: 0, carro: 0, de: 0 };
        for (const d of [-(g.w / 2 - 1), -g.w / 4, 0, g.w / 4, g.w / 2 - 1]) {
          const q = J.at(g.s + d);
          o.de++;
          const a = PRH.walk(q.x + q.ox * 1.8, q.z + q.oz * 1.8, -q.ox, -q.oz, 6, 0.45);
          if (J.inside(a.x, a.z)) o.entra++;
          const b = PRH.walk(q.x - q.ox * 3, q.z - q.oz * 3, q.ox, q.oz, 5, 0.45);
          if (!J.inside(b.x, b.z)) o.sale++;
          if (d === 0) { const c = PRH.walk(q.x + q.ox * 1.8, q.z + q.oz * 1.8, -q.ox, -q.oz, 8, 1.1); o.carro = J.inside(c.x, c.z) ? 1 : 0; }
        }
        r.puertas[g.key] = o;
        const e = window.__gye.landmarks.exact[key + g.key];
        r.sitios[g.key] = e ? { inside: J.inside(e.x, e.z), dF: J.dFence(e.x, e.z), blocked: window.__gye.world.blocked(e.x, e.z), hit: window.__gye.world.collide({ x: e.x, z: e.z }, 0.45).hit } : null;
      }
      return r;
    }, key);
    check(size, `${N}: el personaje no atraviesa la reja en ningún punto del contorno`, col.reja > 50 && col.pasa.length === 0, `${col.reja} puntos probados${col.pasa.length ? ', pasa en s=' + col.pasa.slice(0, 8).join(',') : ''}`);
    check(size, `${N}: un carro tampoco la atraviesa`, col.carro > 50 && col.pasaCarro.length === 0, `${col.carro} puntos probados${col.pasaCarro.length ? ', pasa en s=' + col.pasaCarro.slice(0, 8).join(',') : ''}`);
    for (const [k, o] of Object.entries(col.puertas)) {
      check(size, `${N}, entrada ${k}: el personaje entra y sale`, o.entra === o.de && o.sale === o.de, `entra por ${o.entra} de ${o.de} carriles y sale por ${o.sale} de ${o.de}`);
      note(size, `${N}, entrada ${k}: un carro por el centro`, o.carro ? 'pasa' : 'no pasa');
      const e = col.sitios[k];
      check(size, `${N}: ?en=${key}${k} queda libre en la vereda`, e && !e.inside && e.dF > 1 && !e.blocked && !e.hit, e ? `a ${e.dF.toFixed(1)} m de la reja` : 'no existe');
    }

    // ---- caminando de verdad con el teclado (computadora, vista de arriba: las flechas apuntan en el mapa) ----
    if (!tel && key === 'victoria') {
      const hold = async (k, done, ms) => { await page.keyboard.down(k); const ok = await waitFor(page, done, ms); await page.keyboard.up(k); return ok; };
      const pos = () => page.evaluate(() => { const p = window.__gye.player.pos, J = window.__pr.parks.victoria; return { x: p.x, z: p.z, inside: J.inside(p.x, p.z), dF: J.dFence(p.x, p.z) }; });
      const a0 = await pos();
      const entro = await hold('ArrowRight', () => { const p = window.__gye.player.pos, J = window.__pr.parks.victoria; return J.inside(p.x, p.z) && J.dFence(p.x, p.z) > 4; }, 90000);
      const a1 = await pos();
      check(size, 'caminando con el teclado entra a La Victoria por la entrada de la Av. Quito', entro && a1.inside, `caminó ${Math.hypot(a1.x - a0.x, a1.z - a0.z).toFixed(1)} m`);
      await page.screenshot({ path: `${out}/${size}-victoria-juego-adentro.png` });
      const salio = await hold('ArrowLeft', () => { const p = window.__gye.player.pos, J = window.__pr.parks.victoria; return !J.inside(p.x, p.z) && J.dFence(p.x, p.z) > 2; }, 90000);
      const a2 = await pos();
      check(size, 'y sale caminando por la misma entrada', salio && !a2.inside, `caminó ${Math.hypot(a2.x - a1.x, a2.z - a1.z).toFixed(1)} m`);
      // contra la reja, 25 m al lado de la entrada: camina hacia el parque y la reja lo para
      await page.evaluate(() => { const g = window.__gye, J = window.__pr.parks.victoria, q = J.at(J.R.gates.find((x) => x.key === 'oeste').s - 25); g.player.pos.x = q.x + q.ox * 2.5; g.player.pos.z = q.z + q.oz * 2.5; g.player.speed = 0; });
      const b0 = await pos();
      // (el dibujo por software va a 1 o 2 cuadros por segundo y cada cuadro avanza 0,05 s de juego como mucho: hay que darle tiempo a llegar)
      await hold('ArrowRight', () => window.__pr.parks.victoria.dFence(window.__gye.player.pos.x, window.__gye.player.pos.z) < 0.6, 150000);
      await page.keyboard.down('ArrowRight'); await page.waitForTimeout(12000); await page.keyboard.up('ArrowRight');
      const b1 = await pos();
      check(size, 'caminando contra la reja se queda afuera', !b0.inside && !b1.inside && b1.dF < 0.7 && b1.dF > 0.35, `quedó a ${b1.dF.toFixed(2)} m de la reja`);
      await page.screenshot({ path: `${out}/${size}-victoria-juego-contra-la-reja.png` });
      await ir(page, V.en[0], V.en[1], V.centro);
    }

    // ---- los peatones de la calle (traffic.updatePed de verdad) ----
    // Se toma prestado un peatón y se lo hace llegar a cada esquina de alrededor por cada vereda, y seguir dos cuadras:
    // nunca debe cortar la reja; donde una vereda del mapa entra al parque, debe entrar y salir por la entrada.
    await waitFor(page, () => window.__gye.traffic.peds.some((p) => p.edge), 60000);
    const ped = await page.evaluate((key) => {
      const g = window.__gye, J = window.__pr.parks[key], R = J.R, T = g.traffic, w = g.world;
      const dC = (n) => Math.hypot(n.x - R.cx, n.z - R.cz);
      const p0 = T.peds.filter((p) => p.edge).sort((a, b) => dC(a.to) - dC(b.to))[0];
      if (!p0 || dC(p0.to) > 400) return { err: 'no hay peatones cerca del parque' };
      const nodes = new Set(), stack = [p0.to];
      while (stack.length) { const n = stack.pop(); if (nodes.has(n)) continue; nodes.add(n); if (dC(n) > R.r + 420) continue; for (const e of n.edges) stack.push(e.a === n ? e.b : e.a); }
      const NO = new Set(['motorway', 'service', 'runway', 'taxiway', 'motorway_link']);
      const okEdge = (e) => !NO.has(e.t) && (e.drive || !w.walkCut(e.a.x, e.a.z, e.b.x, e.b.z));
      const r = { nodos: 0, corta: [], entra: {}, sale: {}, pruebas: 0, via: 0 };
      const keep = { ...p0, pos: { ...p0.pos } }, rnd = Math.random, veh = T.vehicles;
      T.vehicles = []; // sin carros: que no se aparte de ninguno durante la prueba
      const run = (from, to, edge, side, c, label) => {
        const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
        Object.assign(p0, { from, to, edge, side, via: false, down: 0, flee: 0, dog: null });
        const t0 = Math.max(0, 1 - 4 / l); // arranca 4 m antes de la esquina
        p0.pos.x = from.x + dx * t0 - (dz / l) * side; p0.pos.z = from.z + dz * t0 + (dx / l) * side;
        if (J.dFence(p0.pos.x, p0.pos.z) < 0.3) return;
        Math.random = () => c;
        let cambios = 0, prev = [p0.pos.x, p0.pos.z], e0 = edge, usoVia = false;
        for (let k = 0; k < 900 && cambios < 2; k++) {
          T.updatePed(p0, 0.1, g.player);
          const now = [p0.pos.x, p0.pos.z];
          if (J.hit(prev, now)) { r.corta.push(label + ' (azar ' + c + ')'); break; }
          if (J.inside(now[0], now[1]) !== J.inside(prev[0], prev[1])) { const o = J.inside(now[0], now[1]) ? r.entra : r.sale, gk = J.gateAt(now[0], now[1]); o[gk] = (o[gk] || 0) + 1; }
          if (p0.via) usoVia = true;
          if (p0.edge !== e0) { cambios++; e0 = p0.edge; }
          prev = now;
        }
        r.pruebas++; if (usoVia) r.via++;
      };
      try {
        for (const n of nodes) {
          if (dC(n) > R.r + 45) continue;
          r.nodos++;
          for (const ein of n.edges) {
            if (!okEdge(ein)) continue;
            const M = ein.a === n ? ein.b : ein.a;
            for (const side of ein.drive ? [ein.w / 2 + 1.5, -(ein.w / 2 + 1.5)] : [0]) for (const c of [0.1, 0.35, 0.65, 0.9]) run(M, n, ein, side, c, `${ein.name || ein.t} → ${Math.round(n.x)},${Math.round(n.z)}`);
          }
        }
      } finally { Math.random = rnd; T.vehicles = veh; Object.assign(p0, keep); p0.pos.x = keep.pos.x; p0.pos.z = keep.pos.z; }
      return r;
    }, key);
    if (ped.err) check(size, `${N}: hay peatones para probar`, false, ped.err);
    else {
      check(size, `${N}: ningún peatón de la calle corta la reja`, ped.pruebas > 40 && ped.corta.length === 0, `${ped.pruebas} recorridos por ${ped.nodos} esquinas, ${ped.via} pasaron primero por la esquina${ped.corta.length ? '; cortan: ' + [...new Set(ped.corta)].slice(0, 5).join(' | ') : ''}`);
      const en = Object.entries(ped.entra).map(([k, n]) => `${k} ${n}`).join(', ') || 'ninguno', sa = Object.entries(ped.sale).map(([k, n]) => `${k} ${n}`).join(', ') || 'ninguno';
      if (key === 'seminario') for (const k of ['oeste', 'este', 'sur']) check(size, `Seminario: los peatones de la calle entran y salen por la puerta ${k}`, ped.entra[k] > 0 && ped.sale[k] > 0, `entraron ${ped.entra[k] || 0}, salieron ${ped.sale[k] || 0}`);
      note(size, `${N}: peatones de la calle que pasan por las entradas`, `entran: ${en}; salen: ${sa}`);
    }

    // ---- la gente del parque (citylife.updatePark de verdad) ----
    const gente = await page.evaluate((key) => {
      const g = window.__gye, PRH = window.__pr, J = PRH.parks[key], R = J.R, L = g.traffic.life, w = g.world, P = g.player.pos;
      L.refreshAreas(P.x, P.z);
      const a = L.areas.find((q) => PRH.inPoly(q.p, R.cx, R.cz)) || L.areas.find((q) => R.gates.some((gt) => { const c = J.at(gt.s); return PRH.inPoly(q.p, c.x - c.ox * 6, c.z - c.oz * 6); }));
      if (!a) return { err: 'el parque no está entre las áreas con gente' };
      let p = L.park.find((q) => q.a === a && q.mode === 'walk');
      if (!p) { const n = L.park.length; L.addParkPed(a, R.cx, R.cz, 'walk', 0); p = L.park[n]; }
      if (!p) return { err: 'no se pudo poner un paseante en el parque' };
      const r = { puertas: {}, corta: 0, pasos: 0, paseo: { gente: 0, corta: 0, porPuerta: 0, adentro: 0, afuera: 0 } };
      const last = new Map();
      const tick = (solo) => {
        L.updatePark(0.1, P.x, P.z, 1);
        let c = 0;
        for (const q of L.park) {
          if (q.a !== a) continue;
          const now = [q.pos.x, q.pos.z], prev = last.get(q);
          if (prev && Math.hypot(now[0] - prev[0], now[1] - prev[1]) < 3) {
            if (J.hit(prev, now)) { if (solo) r.corta++; else r.paseo.corta++; }
            else if (J.inside(prev[0], prev[1]) !== J.inside(now[0], now[1])) { if (q === p) c++; if (!solo) r.paseo.porPuerta++; }
          }
          last.set(q, now);
        }
        return c;
      };
      // por cada entrada: de un punto de adentro a uno de afuera que queda al lado (en línea recta hay reja), y de vuelta
      for (const gt of R.gates) {
        const c = J.at(gt.s), o = { ida: false, vuelta: false, nota: '' };
        r.puertas[gt.key] = o;
        let A = null, B = null;
        for (const d of [8, 6, 11]) { const x = c.x - c.ox * d, z = c.z - c.oz * d; if (!w.blocked(x, z, 0.6) && PRH.inPoly(a.p, x, z)) { A = { x, z }; break; } }
        for (const sg of [1, -1]) for (const d of [0.8, 1.1, 1.6, 2.4]) { const k = sg * (gt.w / 2 + 5), x = c.x + c.tx * k + c.ox * d, z = c.z + c.tz * k + c.oz * d; if (!B && !w.blocked(x, z, 0.6) && PRH.inPoly(a.p, x, z)) B = { x, z }; }
        if (!A || !B) { o.nota = 'el contorno del parque en el mapa no deja un punto de prueba ' + (A ? 'afuera' : 'adentro'); continue; }
        const viaje = (from, to) => {
          p.pos.x = from.x; p.pos.z = from.z; p.down = 0; p.sit = 0; p.mode = 'walk'; p.idle = 99; p.target = null; p.ruta = null; last.delete(p);
          if (!w.walkCut(from.x, from.z, to.x, to.z)) { o.nota = 'el punto de prueba no quedó detrás de la reja'; return false; }
          const ruta = L.porPuerta(p.pos, to);
          if (!ruta) { o.nota = 'no encontró por qué entrada dar la vuelta'; return false; }
          p.target = ruta.shift(); p.ruta = ruta;
          let cruces = 0;
          for (let k = 0; k < 2500 && p.target; k++) { cruces += tick(true); r.pasos++; }
          return !p.target && Math.hypot(p.pos.x - to.x, p.pos.z - to.z) < 1 && cruces >= 1;
        };
        o.ida = viaje(A, B);
        o.vuelta = viaje(B, A);
      }
      // cinco minutos de paseo de toda la gente del parque: nadie atraviesa la reja; se cuenta cuántos pasan por una entrada
      p.idle = 0; last.clear();
      for (let k = 0; k < 3000; k++) tick(false);
      for (const q of L.park) if (q.a === a) { r.paseo.gente++; if (J.inside(q.pos.x, q.pos.z)) r.paseo.adentro++; else r.paseo.afuera++; }
      return r;
    }, key);
    if (gente.err) check(size, `${N}: hay gente de parque para probar`, false, gente.err);
    else {
      for (const [k, o] of Object.entries(gente.puertas)) {
        if (o.nota && !o.ida && !o.vuelta && /contorno/.test(o.nota)) note(size, `${N}, entrada ${k}: paseante de prueba`, o.nota);
        else check(size, `${N}, entrada ${k}: un paseante del parque sale y vuelve a entrar por ella`, o.ida && o.vuelta, o.nota);
      }
      check(size, `${N}: el paseante de prueba nunca atraviesa la reja`, gente.corta === 0, `${gente.pasos} pasos`);
      check(size, `${N}: en cinco minutos de paseo nadie del parque atraviesa la reja`, gente.paseo.corta === 0, `${gente.paseo.gente} personas; ${gente.paseo.porPuerta} pasos por una entrada; al final ${gente.paseo.adentro} adentro y ${gente.paseo.afuera} afuera`);
    }

    // ---- los que andan sueltos de verdad, 12 s: ninguno corta la reja ----
    const s = await page.evaluate((key) => new Promise((res) => {
      const g = window.__gye, J = window.__pr.parks[key], last = new Map(), r = { vistos: 0, corta: 0, porPuerta: 0 };
      const seen = new Set(), t0 = performance.now();
      const tick = () => {
        for (const p of [...g.traffic.peds, ...g.traffic.life.park]) {
          if (p.down > 0) continue;
          const now = [p.pos.x, p.pos.z], prev = last.get(p);
          if (!seen.has(p)) { seen.add(p); r.vistos++; }
          if (prev && Math.hypot(now[0] - prev[0], now[1] - prev[1]) < 3) {
            if (J.hit(prev, now)) r.corta++;
            else if (J.inside(prev[0], prev[1]) !== J.inside(now[0], now[1])) r.porPuerta++;
          }
          last.set(p, now);
        }
        if (performance.now() - t0 < 12000) setTimeout(tick, 250); else res(r);
      };
      tick();
    }), key);
    check(size, `${N}: nadie de los que andan sueltos atraviesa la reja`, s.corta === 0, `${s.vistos} personas seguidas 12 s; ${s.porPuerta} pasaron por una entrada`);

    // ---- capturas de día ----
    const lista = tel ? V.vistas.filter((v) => v.name === 'aerea' || (v.gate === V.puerta && v.name !== V.puerta + '-cerca')) : V.vistas;
    for (const v of lista) fs.writeFileSync(`${out}/${size}-${key}-${v.name}.png`, await shot(page, v));
  }

  const info = await page.evaluate(() => {
    const g = window.__gye; let tris = 0, n = 0;
    for (const s of g.landmarks.north.sites) if (s.key.startsWith('reja-') && s.obj) { n++; s.obj.traverse((m) => { if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); }
    return { tris: Math.round(tris), n };
  });
  note(size, 'triángulos de las rejas armadas', `${info.tris} en ${info.n} parques`);
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
  note(size, 'cuadros por segundo (por software, no es un teléfono de verdad)', fps.toFixed(1));

  // ---- de noche ----
  await page.evaluate(() => window.__gye.daynight.skip(11));
  await page.waitForTimeout(2500);
  for (const key of ORDEN) {
    const V = VISTAS.parques[key];
    await ir(page, V.en[0], V.en[1], V.centro);
    await page.screenshot({ path: `${out}/${size}-${key}-noche-juego.png` });
    for (const v of V.vistas) if (v.gate === V.puerta && (v.name.endsWith('-afuera') || (!tel && v.name.endsWith('-adentro')))) fs.writeFileSync(`${out}/${size}-${key}-noche-${v.name}.png`, await shot(page, v));
    // de noche la reja sigue cerrando: unos puntos del contorno y la entrada
    const n = await page.evaluate((key) => {
      const PRH = window.__pr, J = PRH.parks[key], R = J.R; let pasa = 0, de = 0, entra = 0;
      for (const p of R.pieces) { const q = J.at((p[4] + p[5]) / 2); de++; const a = PRH.walk(q.x + q.ox * 2.5, q.z + q.oz * 2.5, -q.ox, -q.oz, 6, 0.45); if (J.inside(a.x, a.z)) pasa++; }
      for (const g of R.gates) { const q = J.at(g.s), a = PRH.walk(q.x + q.ox * 1.8, q.z + q.oz * 1.8, -q.ox, -q.oz, 6, 0.45); if (J.inside(a.x, a.z)) entra++; }
      return { pasa, de, entra, puertas: R.gates.length };
    }, key);
    check(size, `${NOMBRE[key]}, de noche: la reja cierra y las entradas dejan pasar`, n.pasa === 0 && n.entra === n.puertas, `${n.de} tramos probados, ${n.entra} de ${n.puertas} entradas`);
  }
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/vistas.json`, JSON.stringify(VISTAS));
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
console.log(fails ? `${fails} fallas` : 'todo ok');
process.exit(fails ? 1 : 0);
