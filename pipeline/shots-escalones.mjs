// Los escalones de la Metrovía en un Chromium sin pantalla (computadora y teléfono), antes y después: el protagonista sube
// caminando y corriendo por la rampa de cada tipo de parada, entra al andén y vuelve a bajar. Se mide su cuerpo y sus pies contra
// lo dibujado, cuánto brinca la cámara, y se toma la foto en el juego y otra de cerca.
// Uso: BASE=http://localhost:4173/ ANTES=http://localhost:4174/ node pipeline/shots-escalones.mjs capturas [pc|tel][-1|-2]
import { chromium } from 'playwright';
import fs from 'node:fs';
import { inPage } from './piso-pagina.mjs';

const out = process.argv[2] || 'capturas', [solo, mitad] = (process.argv[3] || '').split('-'); // pc-1, pc-2, tel-1, tel-2: la mitad de los lugares
fs.mkdirSync(out, { recursive: true });
const BASES = [['antes', process.env.ANTES], ['despues', process.env.BASE || 'http://localhost:4173/']].filter((b) => b[1]);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (size, name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); return ok; };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const guarda = (name, u) => fs.writeFileSync(`${out}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));

const TODOS = [
  ['la-playita', 'La Playita'], ['angosta', null], ['cuesta', 'Federación Deportivo del Guayas'], ['aeropuerto', 'Aeropuerto'],
  ['el-arbol', 'El Árbol'], ['terminal-bastion', 'Terminal Bastión Popular'], ['25-de-julio', 'Terminal 25 de Julio'],
];
const LUGARES = mitad ? TODOS.filter((_, k) => (k % 2 ? '2' : '1') === mitad) : TODOS;
const enPagina = () => {
  const g = window.__gye, S = g.suelo, P = g.player, north = g.landmarks.north, V = P.mesh.position.clone();
  let E = null;
  window.__lugar = (n) => { // la estación (o el andén de en medio de la terminal 25 de Julio), y lo que tiene dibujado para pisar
    const L = g.metroRide.stations; let i = n ? L.findIndex((s) => s.n === n) : L.findIndex((s) => s.s && s.w === 3 && s.l > 30 && Math.abs(S.heightAt(s.x, s.z)) < 0.01), s = L[i], key = 'metro' + i;
    if (s.nm) { const f = north.sur2.fr.terminal25, u0 = -f.L / 2 + 36, u1 = f.L / 2 - 8, q = f.F((u0 + u1) / 2, 0); s = { ...s, x: q[0], z: q[1], a: f.a, l: u1 - u0, w: 5.2, k: '' }; key = 'terminal25'; }
    E = { s, key, T: null }; return { n: s.n, k: key === 'terminal25' ? 'j' : s.k || 'e', l: s.l, w: s.w };
  };
  const en = (u, v) => { const s = E.s, c = Math.cos(s.a), n = Math.sin(s.a); return [s.x + u * c - v * n, s.z + u * n + v * c]; };
  window.__armada = () => { const o = north.sites.find((q) => q.key === E.key); return !!(o && o.obj); };
  window.__dibujo = () => { // sus triángulos que miran hacia arriba, hasta el andén (sin bancas ni torniquetes)
    const o = north.sites.find((q) => q.key === E.key).obj, tope = S.heightAt(E.s.x, E.s.z) + (E.s.k === 'p' || E.s.k === 't' ? 0.3 : 1.07), T = [], a = V.clone(), b = V.clone(), c = V.clone();
    o.updateMatrixWorld(true);
    o.traverse((m) => {
      if (!m.isMesh || (m.material && m.material.transparent)) return;
      const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
      for (let i = 0; i < n; i += 3) {
        a.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(m.matrixWorld);
        if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) < 0.01 || Math.max(a.y, b.y, c.y) > tope) continue; // (lo más chico son postes)
        T.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z]);
      }
    });
    E.T = T; return T.length;
  };
  const alto = (x, z) => {
    let best = S.groundY(x, z, S.heightAt(x, z) - 0.12);
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of E.T) {
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), l = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d; if (l < 0) continue;
      const m = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (m < 0 || l + m > 1) continue;
      const y = l * ay + m * by + (1 - l - m) * cy; if (y > best) best = y;
    }
    return best;
  };
  // el protagonista contra lo dibujado: cuánto se mete lo más bajo de su cuerpo y cuánto le falta para tocar. Un zapato que se
  // arrima a la cara de un escalón no cuenta: vale lo más bajo que haya a 12 cm
  window.__pies = () => {
    let hunde = 0, flota = 9, quien = ''; P.mesh.updateMatrixWorld(true);
    P.mesh.traverseVisible((m) => {
      if (!m.isMesh || !m.geometry.attributes.position || m.name === 'manos') return; // (se miden los pies: las manos en reposo esperan bajo el suelo, también en main)
      if (m.skeleton) m.skeleton.update();
      const n = m.geometry.attributes.position.count;
      for (let i = 0; i < n; i += n > 4000 ? 3 : 1) {
        m.getVertexPosition(i, V); V.applyMatrix4(m.matrixWorld);
        if (V.y > P.mesh.position.y + 0.35) continue;
        let d = V.y - alto(V.x, V.z);
        if (d < -0.04) for (const [a, b] of [[-0.12, 0], [0.12, 0], [0, -0.12], [0, 0.12]]) d = Math.max(d, Math.min(-0.04, V.y - alto(V.x + a, V.z + b)));
        if (-d > hunde) { hunde = -d; quien = `${m.name || m.parent.name || m.type} de ${n} vértices, ${(P.mesh.position.y - V.y).toFixed(2)} bajo su origen, a ${Math.hypot(V.x - P.pos.x, V.z - P.pos.z).toFixed(2)} m`; } flota = Math.min(flota, d);
      }
    });
    return [...[hunde, Math.max(0, flota)].map((v) => +(v * 100).toFixed(1)), hunde > 0.05 ? quien : ''];
  };
  window.__pon = (u, v = 0, gira = 0) => { const [x, z] = en(u, v); P.pos.x = x; P.pos.z = z; P.heading = E.s.a + gira; P.speed = 0; P.gy = null; P.sync(); return [x, z, E.s.a]; };
  window.__gira = () => { P.heading = E.s.a + Math.PI; P.speed = 0; }; // de cara a la salida
  window.__uv = () => { const s = E.s, dx = P.pos.x - s.x, dz = P.pos.z - s.z, c = Math.cos(s.a), n = Math.sin(s.a); return [dx * c + dz * n, -dx * n + dz * c]; };
  // cada cuadro de una caminata
  let rec = null;
  const tick = () => {
    if (rec && E.T) {
      const now = performance.now(), dt = Math.min(0.1, (now - rec.t) / 1000), c = g.camera.position, y = P.mesh.position.y, q = alto(P.pos.x, P.pos.z);
      rec.t = now;
      if (rec.cam && dt > 0) { rec.dcam = Math.max(rec.dcam, Math.abs(c.y - rec.cam.y)); rec.vcam = Math.max(rec.vcam, Math.abs(c.y - rec.cam.y) / Math.max(dt, 0.016)); rec.dcuerpo = Math.max(rec.dcuerpo, Math.abs(y - rec.y)); }
      rec.cam = { y: c.y }; rec.y = y; rec.n++; rec.hondo = Math.max(rec.hondo, q - y); rec.vuela = Math.max(rec.vuela, y - q); rec.u1 = window.__uv()[0]; rec.umax = Math.max(rec.umax, rec.u1);
      if (rec.n % 4 === 0) { const p = window.__pies(); rec.pies = Math.max(rec.pies, p[0]); }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.__graba = () => { rec = { t: performance.now(), n: 0, hondo: 0, vuela: 0, dcam: 0, vcam: 0, dcuerpo: 0, pies: 0, umax: -1e9, u0: window.__uv()[0] }; };
  window.__para = () => { const r = rec; rec = null; delete r.cam; for (const k in r) r[k] = +r[k].toFixed(3); return r; };
};

for (const size of ['pc', 'tel']) {
  if (solo && solo !== size) continue;
  const tel = size === 'tel';
  await Promise.all(BASES.map(async ([cual, base]) => {
    const T = `${size} ${cual}`, nuevo = cual === 'despues';
    const ver = (n, ok, t) => { if (nuevo) check(T, n, ok, t); else console.log(`     [${T}] ${n}: ${t}`); };
    const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(base + '?en=metro-la-playita&hora=10&vista=baja', { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
    if (tel) await page.tap('#play'); else await page.click('#play');
    await page.waitForTimeout(2500);
    await page.evaluate(inPage); await page.evaluate(enPagina);
    const rapido = (on) => page.evaluate((on) => window.__rapido(on), on);
    const juego = async (name) => { await page.evaluate(() => { window.__gye.daynight.hour = 10.2; }); await rapido(false); await page.waitForTimeout(1800); try { await page.screenshot({ path: `${out}/${size}-${name}-${cual}.png`, timeout: 120000 }); } catch (e) { console.log('sin captura', name, String(e).split('\n')[0]); } await rapido(true); };
    const vista = async (baja) => { await page.evaluate((b) => window.__gye.setView(b), baja); await waitFor(page, (b) => (b ? window.__gye.lowView > 0.995 : window.__gye.lowView === 0), 40000, baja); };
    for (const [id, nombre] of LUGARES) {
      const s = await page.evaluate((n) => window.__lugar(n), nombre), L = s.l / 2, baja = s.k === 'p' || s.k === 't';
      await rapido(true);
      await vista(false);
      // al pie de la rampa; en las paradas a nivel de la calle, junto al andén
      const pie = baja ? -L - 1.6 : s.k === 'j' ? -L - 3 : -L - 8.4, medio = s.k === 'p' ? L - 3 : baja ? -1.5 : s.k === 'j' ? -L - 0.7 : -L - 3.5;
      await page.evaluate(([u]) => window.__pon(u), [pie]);
      await waitFor(page, () => window.__gye.world.pending === 0, 90000);
      if (!check(T, `${s.n}: está armada`, await waitFor(page, () => window.__armada(), 60000))) continue;
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.__dibujo());
      // ---------- parado en un escalón (o en el andén)
      const p = await page.evaluate(([u, v]) => window.__pon(u, v), [medio, s.k === 'p' ? -0.3 : baja ? 0.2 : 0]);
      await vista(true); await page.waitForTimeout(1500);
      const q = await page.evaluate(() => window.__pies());
      ver(`${s.n}: parado en el escalón`, q[0] < 5 && q[1] < 5, `se hunde ${q[0]} cm, flota ${q[1]} cm ${nuevo ? q[2] : ''}`);
      await juego(id);
      try { guarda(`${size}-${id}-cerca-${cual}`, await page.evaluate(([x, z, a]) => window.__foto(x, z, a + 2.2, 4.4, 2.1, 0.75, 44, 1200, 800), p)); } catch (e) { check(T, 'foto de cerca', false, String(e).split('\n')[0]); }
      // ---------- sube y baja, caminando y corriendo
      if (nuevo || baja || id === 'la-playita') for (const como of ['caminando', 'corriendo']) {
        await vista(false); await page.evaluate(([u]) => window.__pon(u, -0.03), [pie]); await vista(true); await page.waitForTimeout(600);
        const meta = baja ? L - 1 : s.k === 'j' ? -L + 6 : -L + 5;
        if (como === 'corriendo') await page.keyboard.press('ShiftLeft');
        await page.evaluate(() => window.__graba());
        await page.keyboard.down('KeyW');
        const llega = await waitFor(page, (m) => window.__uv()[0] > m, nuevo ? 80000 : 25000, meta);
        await page.keyboard.up('KeyW');
        const r = await page.evaluate(() => window.__para());
        await vista(false); await page.evaluate(() => window.__gira()); await vista(true); await page.waitForTimeout(800); // media vuelta, y sale caminando de frente
        await page.evaluate(() => window.__graba());
        await page.keyboard.down('KeyW');
        const vuelve = await waitFor(page, (m) => window.__uv()[0] < m, nuevo ? 80000 : 25000, pie + 0.4);
        await page.keyboard.up('KeyW');
        const b = await page.evaluate(() => window.__para());
        if (como === 'corriendo') await page.keyboard.press('ShiftLeft');
        const t = (r) => `cuerpo ${(r.hondo * 100).toFixed(1)} cm metido, ${(r.vuela * 100).toFixed(1)} en el aire, pies ${r.pies} cm, cámara ${(r.dcam * 100).toFixed(1)} cm en un cuadro (${r.vcam.toFixed(1)} m/s), ${r.n} cuadros`;
        ver(`${s.n}: sube ${como} y llega adentro`, llega && r.hondo < 0.2 && r.vuela < 0.2 && r.vcam < 6, `${llega ? '' : 'se quedó en ' + r.u1 + '; '}${t(r)}`);
        ver(`${s.n}: baja ${como} hasta la calle`, vuelve && b.hondo < 0.2 && b.vuela < 0.2 && b.vcam < 6, `${vuelve ? '' : 'se quedó en ' + b.u1 + '; '}${t(b)}`);
      }
      // ---------- adentro del andén, en las dos vistas
      if (!baja) {
        await vista(false); await page.evaluate(([u, v]) => window.__pon(u, v), [-L + 6, s.k === 'j' ? 0 : s.w / 2 - 0.8]); await vista(true); await page.waitForTimeout(600);
        await juego(`${id}-anden`);
        await vista(false); await page.waitForTimeout(1500); if (s.k !== 'j') await juego(`${id}-arriba`);
        if (nuevo) check(T, `${s.n}: desde arriba se le quita el techo`, s.k === 'j' || await page.evaluate(() => { const M = window.__gye.landmarks.north.metrovia, o = M.sitios.get(M.sinTecho); return !!o && o.obj.userData.techo.every((m) => !m.visible); }));
      }
      // ---------- la gente que entra a esperar el bus sube por los mismos escalones
      if (id === 'la-playita' || id === 'el-arbol') {
        await page.evaluate(([u]) => window.__pon(u, 3.5), [pie]);
        await page.waitForTimeout(1500);
        const n = await page.evaluate(async ([n]) => {
          const C = window.__gye.traffic.life, s = C.stations.find((q) => q.n === n); if (!s) return -1;
          for (let k = 0; k < 4; k++) { C.addWaiting(s, false); await new Promise((r) => setTimeout(r, 1300)); }
          return s.waiting.filter((p) => p.path && p.path.length).length;
        }, [s.n]);
        try { guarda(`${size}-${id}-gente-${cual}`, await page.evaluate(([x, z, a]) => window.__foto(x, z, a + 2.2, 6.5, 2.6, 0.7, 48, 1200, 800), p)); } catch (e) { console.log('sin foto de la gente', String(e).split('\n')[0]); }
        console.log(`     [${T}] ${s.n}: ${n} personas subiendo`);
      }
    }
    check(T, 'sin errores en la consola', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }));
}
await browser.close();
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
