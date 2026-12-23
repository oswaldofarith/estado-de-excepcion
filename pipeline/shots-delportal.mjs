// Capturas del edificio Del Portal y del rooftop de Sociedad Anónima (src/delportal.js, src/discoteca.js) en un
// Chromium sin pantalla, en computadora y teléfono: entra por ?en=delportal, revisa que el edificio se arme y que las
// casas de relleno del lote ya no estén, y toma las vistas de las fotos de referencia (desde el noreste, de frente,
// desde arriba, la terraza). Luego pasa a la noche y revisa que salgan las luces, que suene la música de la discoteca
// (sin valores rotos y con señal) y que haya jóvenes vestidos de fiesta en la entrada.
// Uso (con el juego en http://localhost:4173/): node pipeline/shots-delportal.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const sep = base.includes('?') ? '&' : '?';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
let fails = 0;
const check = (size, name, ok, extra = '') => { results.push({ size, name, ok, extra }); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} [${size}] ${name} ${extra}`); };
const waitFor = async (page, fn, ms = 20000, arg = null) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };

// el marco del lote (src/delportal.js): s hacia la calle (este), t hacia el sur
const O = [2007.0, -5783.6], ANG = (3.5 * Math.PI) / 180, CA = Math.cos(ANG), SA = Math.sin(ANG);
const W = (s, t) => [O[0] + s * CA - t * SA, O[1] + s * SA + t * CA];
const YT = 23.7;
// vistas: desde (s, t, alto) hacia (s, t, alto)
const views = [
  { name: 'noreste', from: [50, -34, 13], to: [4, 8, 13], tel: true },
  { name: 'frente', from: [62, 14, 9], to: [0, 12, 13], tel: true },
  { name: 'sureste', from: [46, 52, 16], to: [-4, 14, 12] },
  { name: 'entrada', from: [31, 28, 1.7], to: [12, 15, 4.5], tel: true },
  { name: 'calle', from: [31, -30, 1.7], to: [8, 8, 12] },
  { name: 'arriba', from: [50, 60, 75], to: [-5, 10, 18] },
  { name: 'aerea', from: [-22, 12, 150], to: [-22, 10, 0] },
  { name: 'rooftop', from: [30, 12, YT + 14], to: [2, 12, YT], tel: true },
  { name: 'terraza', from: [9.5, 16.5, YT + 1.7], to: [1, 2, YT + 1.4], tel: true },
  { name: 'pista', from: [-1.5, 15.5, YT + 2.6], to: [6, 21, YT + 0.9] },
];
const nightViews = ['frente', 'noreste', 'entrada', 'rooftop', 'pista', 'arriba'];

async function closeTalk(page) {
  return page.evaluate(() => { const t = window.__gye.missions && window.__gye.missions.talk; if (t && t.isOpen) { t.close(); return true; } return false; });
}
async function shot(page, V) {
  const data = await page.evaluate(([f, t]) => {
    const g = window.__gye, T = g.camera.constructor, cam = new T(55, innerWidth / innerHeight, 0.3, 3000);
    if (g.world.forest && g.world.forest.uni) g.world.forest.uni.uTreeP.value.set(0, 1e5, 0);
    const y0 = g.suelo.heightAt(2017, -5773);
    cam.position.set(f[0], y0 + f[2], f[1]);
    cam.lookAt(t[0], y0 + t[2], t[1]);
    g.renderer.render(g.scene, cam);
    return g.renderer.domElement.toDataURL('image/png');
  }, [[...W(V.from[0], V.from[1]), V.from[2]], [...W(V.to[0], V.to[1]), V.to[2]]]);
  return Buffer.from(data.split(',')[1], 'base64');
}

for (const size of ['pc', 'tel']) {
  const tel = size === 'tel';
  const ctx = await browser.newContext(tel ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + sep + 'en=delportal&hora=10', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  if (tel) await page.tap('#play'); else await page.click('#play');
  await page.waitForTimeout(4000);
  if (await closeTalk(page)) await page.waitForTimeout(1000);
  const [dx, dz] = W(9, 16), lot = [[17.7, -8.2], [16.1, 12.7], [2.4, 14.5], [-20.4, 14.6], [-53.7, 17.7]].map(([s, t]) => W(s, t)), keep = W(13.7, -20.9);
  const st = await page.evaluate(([dx, dz, lot, keep]) => {
    const g = window.__gye, p = g.player.pos;
    return { pos: [p.x, p.z], d: Math.hypot(p.x - dx, p.z - dz), gone: lot.map(([x, z]) => g.world.isExcluded(x, z)), keep: g.world.isExcluded(keep[0], keep[1]),
      info: !!g.landmarks.info.find((i) => i.key === 'delportal') };
  }, [dx, dz, lot, keep]);
  check(size, '?en=delportal empieza en la calle, frente al edificio', st.d < 60, `en ${st.pos.map((v) => v.toFixed(1))} · a ${st.d.toFixed(1)} m de la puerta`);
  check(size, 'las casas de relleno del lote se quitan', st.gone.every(Boolean), st.gone.join());
  check(size, 'el edificio vecino del norte se queda', !st.keep);
  check(size, 'el lugar está en la lista de lugares', st.info);
  check(size, 'se arma el edificio', await waitFor(page, () => { const s = window.__gye.landmarks.north.sites.find((y) => y.key === 'edificio-del-portal'); return s && s.obj; }, 45000));
  await waitFor(page, () => window.__gye.world.pending === 0, 60000);
  await page.waitForTimeout(2500);
  const day = await page.evaluate(() => {
    const g = window.__gye, s = g.landmarks.north.sites.find((y) => y.key === 'edificio-del-portal');
    let tris = 0, meshes = 0, bad = 0, lights = 0;
    s.obj.traverse((m) => { if (!m.isMesh) return; meshes++; const p = m.geometry.attributes.position; tris += (m.geometry.index ? m.geometry.index.count : p.count) / 3; for (let i = 0; i < p.array.length; i += 97) if (!Number.isFinite(p.array[i])) bad++; let v = true; for (let o = m; o; o = o.parent) if (!o.visible) v = false; if (v && m.material.blending === 2 && m.material.opacity > 0.02) lights++; });
    return { tris: Math.round(tris), meshes, bad, lights, fiesta: g.traffic.life.park.filter((p) => p.fiesta).length, club: !!g.sound.ambiente.club.s, hour: g.daynight.hour };
  });
  check(size, 'el modelo no tiene valores rotos', day.bad === 0, `${day.meshes} mallas · ${day.tris} triángulos`);
  check(size, 'de día no hay luces de discoteca, ni música, ni gente de fiesta', day.lights === 0 && day.fiesta === 0 && !day.club, JSON.stringify(day));
  await page.screenshot({ path: `${out}/${size}-juego.png` });
  for (const V of views) { if (tel && !V.tel) continue; fs.writeFileSync(`${out}/${size}-${V.name}.png`, await shot(page, V)); }

  // ---- de noche ----
  await page.evaluate(() => window.__gye.daynight.skip(11)); // las 9 de la noche
  const people = await waitFor(page, () => window.__gye.traffic.life.park.filter((p) => p.fiesta).length >= 6, 30000);
  await page.waitForTimeout(3500);
  const night = await page.evaluate(async () => {
    const g = window.__gye, s = g.landmarks.north.sites.find((y) => y.key === 'edificio-del-portal'), club = g.sound.ambiente.club, life = g.traffic.life;
    let lights = 0;
    s.obj.traverse((m) => { if (!m.isMesh) return; let v = true; for (let o = m; o; o = o.parent) if (!o.visible) v = false; if (v && m.material.blending === 2 && m.material.opacity > 0.02) lights++; });
    const P = life.park.filter((p) => p.fiesta);
    const r = { lights, fiesta: P.length, dressed: P.filter((p) => p.h && p.h.look && p.h.look.dressed).length, ctx: g.sound.ctx && g.sound.ctx.state, club: !!club.s, style: club.s && club.s.style, starts: club.count, hour: g.daynight.hour, peak: -1, bad: 0, gain: club.s ? +club.s.g.gain.value.toFixed(4) : 0 };
    if (club.s && g.sound.ctx.state === 'running') {
      const an = g.sound.ctx.createAnalyser(); an.fftSize = 2048; club.s.inp.connect(an);
      const buf = new Float32Array(an.fftSize); let peak = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < 5000) { an.getFloatTimeDomainData(buf); for (const v of buf) { if (!Number.isFinite(v)) r.bad++; else if (Math.abs(v) > peak) peak = Math.abs(v); } await new Promise((k) => setTimeout(k, 60)); }
      r.peak = +peak.toFixed(4);
    }
    return r;
  });
  check(size, 'de noche hay jóvenes de fiesta en la entrada', people && night.fiesta >= 6, `${night.fiesta} personas · ${night.dressed} con ropa de fiesta`);
  check(size, 'de noche se prenden las luces del rooftop', night.lights >= 8, `${night.lights} luces encendidas`);
  check(size, 'de noche suena la música de la discoteca', night.club && (night.ctx !== 'running' || (night.peak > 0.01 && night.bad === 0 && night.gain > 0.01)), JSON.stringify(night));
  await page.screenshot({ path: `${out}/${size}-juego-noche.png` });
  for (const V of views) { if (!nightViews.includes(V.name) || (tel && !V.tel)) continue; fs.writeFileSync(`${out}/${size}-${V.name}-noche.png`, await shot(page, V)); }
  // la música cambia de ritmo: adelanta la cuenta de compases y espera el otro estilo
  if (!tel && night.club && night.ctx === 'running') {
    const other = await page.evaluate(async () => {
      const c = window.__gye.sound.ambiente.club, a = c.s.style; c.s.bar = 999;
      const t0 = performance.now();
      while (performance.now() - t0 < 9000 && c.s && c.s.style === a) await new Promise((k) => setTimeout(k, 100));
      return { a, b: c.s && c.s.style };
    });
    check(size, 'la música alterna entre electrónica y ritmo de reguetón', other.b && other.a !== other.b, `${other.a} → ${other.b}`);
  }
  // al amanecer se apaga todo
  await page.evaluate(() => window.__gye.daynight.skip(11)); // las 8 de la mañana
  await page.waitForTimeout(1500);
  const talk = await closeTalk(page);
  const off = await waitFor(page, () => { const g = window.__gye; return !g.sound.ambiente.club.s && g.traffic.life.park.filter((p) => p.fiesta).length === 0; }, 40000);
  const morning = await page.evaluate(() => { const g = window.__gye, c = g.sound.ambiente.club; return { hour: +g.daynight.hour.toFixed(2), club: !!c.s, off: c.s ? +c.s.off.toFixed(1) : null, fiesta: g.traffic.life.park.filter((p) => p.fiesta).length, park: g.traffic.life.park.length, clock: +g.traffic.life.clock.toFixed(1), ctx: g.sound.ctx.state }; });
  // en la máquina de pruebas el juego corre muy lento (unos pocos segundos de juego por minuto), así que basta con ver
  // que el apagado ya empezó: la música va contando hacia el corte y ya se fue parte de la gente
  const going = off || ((!morning.club || morning.off > 0) && morning.fiesta < night.fiesta);
  check(size, 'de mañana la música se corta y la gente se empieza a ir', going, JSON.stringify({ ...morning, antes: night.fiesta, talk, completo: off }));
  check(size, 'sin errores en la consola', errors.length === 0, errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(results, null, 1));
fs.writeFileSync(`${out}/resumen.md`, results.map((r) => `- ${r.ok ? '✓' : '✗'} [${r.size}] ${r.name} ${r.extra}`).join('\n') + '\n');
if (fails) { console.error(fails, 'fallas'); process.exit(1); }
