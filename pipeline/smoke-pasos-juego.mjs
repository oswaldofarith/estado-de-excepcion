// Prueba en el juego (Chromium sin pantalla) de que se pasa bien por encima y por debajo de cada paso a desnivel:
//  - por encima: un vehículo que recorre el eje sube y baja sin escalones, llega arriba y vuelve al suelo
//  - por debajo: uno que cruza de lado a lado bajo la mitad del puente sigue a nivel y le sobra altura
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/smoke-pasos-juego.mjs
import { chromium } from 'playwright';

const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1024, height: 640 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${base}?en=-182,-5084&hora=11&calidad=media`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
await page.click('#play');
await page.waitForTimeout(5000);
const res = await page.evaluate(() => {
  const g = window.__gye, el = g.police.elev, hAt = g.suelo.heightAt;
  const at = (p, s, lat) => {
    let i = 1; while (i < p.pts.length - 1 && p.s[i] < s) i++;
    const l = (p.s[i] - p.s[i - 1]) || 1, t = (s - p.s[i - 1]) / l, tx = (p.pts[i][0] - p.pts[i - 1][0]) / l, tz = (p.pts[i][1] - p.pts[i - 1][1]) / l;
    return { x: p.pts[i - 1][0] + (p.pts[i][0] - p.pts[i - 1][0]) * t - tz * lat, z: p.pts[i - 1][1] + (p.pts[i][1] - p.pts[i - 1][1]) * t + tx * lat };
  };
  const out = { pasos: 0, escalon: [], bajo: [], noBaja: [], levantaAbajo: [], sinAltura: [], minAlto: 99 };
  for (const p of el.paths) {
    if (p.kind !== 'o') continue;
    out.pasos++;
    const id = `${p.id} ${p.n || 's/n'} (${Math.round(p.pts[0][0])},${Math.round(p.pts[0][1])})`;
    // por encima
    const v = { pos: { x: 0, z: 0 } };
    let prev = 0, top = 0, step = 0, last = 0;
    for (let s = p.sA + 0.2; s <= p.sB - 0.2; s += 1) {
      const q = at(p, s, 0); v.pos.x = q.x; v.pos.z = q.z;
      const y = el.surface(v); v.y = y;
      const lift = y - hAt(q.x, q.z);
      step = Math.max(step, Math.abs(lift - prev)); prev = lift; top = Math.max(top, lift); last = lift;
    }
    if (step > 0.4) out.escalon.push(`${id}: salto de ${step.toFixed(2)} m`);
    if (top < 3.4) out.bajo.push(`${id}: solo sube ${top.toFixed(1)} m`);
    if (last > 0.5) out.noBaja.push(`${id}: termina a ${last.toFixed(1)} m del suelo`);
    out.minAlto = Math.min(out.minAlto, top);
    // por debajo, en el punto más alto
    let sTop = (p.sA + p.sB) / 2, hTop = 0;
    for (let s = p.sA; s <= p.sB; s += 2) if (p.prof(s) > hTop) { hTop = p.prof(s); sTop = s; }
    for (let s = sTop; s <= p.sB; s += 2) if (p.prof(s) >= hTop - 0.01) sTop = (sTop + s) / 2; else break;
    const u = { pos: { x: 0, z: 0 } };
    let lifted = 0;
    for (let lat = -(p.hw + 8); lat <= p.hw + 8; lat += 0.5) {
      const q = at(p, sTop, lat); u.pos.x = q.x; u.pos.z = q.z;
      const y = el.surface(u); u.y = y;
      // otro paso pegado (tableros gemelos) puede tener su propia rampa ahí: solo cuenta si lo sube este
      if (u.el === p) lifted = Math.max(lifted, y - hAt(q.x, q.z));
    }
    if (lifted > 0.3) out.levantaAbajo.push(`${id}: al cruzar por debajo lo sube ${lifted.toFixed(1)} m`);
    if (hTop - 1.2 < 2.2) out.sinAltura.push(`${id}: bajo el tablero quedan ${(hTop - 1.2).toFixed(1)} m`);
  }
  return out;
});
await browser.close();
console.log(JSON.stringify({ ...res, errors }, null, 1));
const malos = res.escalon.length + res.noBaja.length + res.levantaAbajo.length + res.bajo.length + errors.length;
if (!res.pasos || malos) { console.error('hay pasos por los que no se pasa bien'); process.exit(1); }
console.log('se pasa bien por encima y por debajo de los', res.pasos, 'pasos');
