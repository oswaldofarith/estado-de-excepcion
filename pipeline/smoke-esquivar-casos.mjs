// Casos especiales de los carros que rodean a uno parado (src/esquiva.js): gente junto al carro, dos obstáculos seguidos,
// la calle cerrada del todo, el que arranca justo cuando lo iban a pasar, mucho tráfico de frente, una frenada en seco y
// una fila que solo espera su turno (a esa no se la rebasa).
// node pipeline/smoke-esquivar-casos.mjs [sitios por caso]
import { corre, sitios, en, OBS, Vehicle, world, cajasDe, caja, tocan } from './smoke-esquivar.mjs';
const N = +(process.argv[2] || 4), VER = process.argv[3] || '', fallas = [];
const carro = (tr, c, s, lat, tipo = 'sedan', giro = 0, driver = null) => { const p = en(c, s, lat), v = new Vehicle(world, tipo, p.x, p.z, p.h + giro); v.driver = driver; v.own = true; tr.addVehicle(v); return v; };
const persona = (tr, c, s, lat) => { const p = en(c, s, lat), h = { pos: { x: p.x, z: p.z }, down: 0, h: { look: {} } }; tr.peds.push(h); return h; };
const va = (x, v, vel) => { x.s += vel * DT; const p = en(x.c, x.s); v.heading = p.h; v.pos.x = p.x; v.pos.z = p.z; v.vel.x = Math.cos(p.h) * vel; v.vel.z = Math.sin(p.h) * vel; v.sync(); };
const quieto = (v) => { v.vel.x = v.vel.z = 0; };
const DT = 1 / 30;

const CASOS = {
  'gente junto al carro': { inicio(tr, c, o, x) { const l = en(c, OBS).w > 9 ? -1.9 : 1.9 + 1.6; x.g = [persona(tr, c, OBS + 0.5, l), persona(tr, c, OBS - 1.5, l)]; }, pide: 0.95 },
  'dos seguidos': { inicio(tr, c) { carro(tr, c, OBS + 7); }, pide: 0.95 },
  'dos en zigzag': { donde: ['avenida ancha', 'avenida doble vía'], inicio(tr, c) { const q = en(c, OBS + 24); carro(tr, c, OBS + 24, -q.w / 2 + 1.3); }, pide: 0.95 },
  'calle cerrada': { inicio(tr, c, o, x) { const w = en(c, OBS).w; x.b = []; for (let l = -w / 2 + 0.8; l < w / 2; l += 2.3) x.b.push(carro(tr, c, OBS - 6, l)); }, cuadro(tr, t, x) { if (t > 40 && x.b) { for (const v of x.b) tr.removeVehicle(v); x.b = null; x.antes = x.pasados; } }, pide: 0.8, revisa: (x) => (x.antes ? 'alguien pasó con la calle cerrada' : '') },
  'arranca cuando lo iban a pasar': { inicio(tr, c, o, x) { x.c = c; x.s = OBS; }, cuadro(tr, t, x, o) { if (!x.va && tr.vehicles.some((v) => v.ai && v.ai.esq && v.ai.esq.i > 6)) x.va = t; if (x.va && t - x.va < 9) va(x, o, Math.min(8, (t - x.va) * 3)); else quieto(o); }, pide: 0.9 },
  'mucho tráfico de frente': { donde: ['calle de barrio', 'avenida doble vía'], cada: 3.6, pide: 0.6 },
  'frenada en seco': { sin: true, inicio(tr, c, o, x) { x.o = carro(tr, c, 26, undefined, 'sedan', 0, 'player'); x.c = c; x.s = 26; }, cuadro(tr, t, x) { if (x.s < OBS) va(x, x.o, 9); else quieto(x.o); }, pide: 0.95 },
  'fila que espera': { sin: true, inicio(tr, c, o, x) { x.c = c; x.s = OBS; x.o = carro(tr, c, OBS, undefined, 'bus_urbano', 0, 'bus'); x.o.route = true; }, cuadro(tr, t, x) { if (t > 20 && t < 32) va(x, x.o, Math.min(9, (t - 20) * 2)); else if (t > 32) { if (x.o) tr.removeVehicle(x.o); x.o = null; } else { quieto(x.o); if (tr.vehicles.some((v) => v.ai && v.ai.esq)) x.rebasa = true; } }, pide: 0, revisa: (x) => (x.rebasa ? 'rebasaron a un bus que solo dejaba pasajeros' : '') },
};
const med = {};
for (const [nom, k] of Object.entries(CASOS)) {
  if (VER && !nom.includes(VER)) continue;
  for (const donde of k.donde || ['avenida ancha', 'avenida doble vía', 'calle de barrio']) {
    const s = { p: 0, n: 0, toques: 0, encima: 0, pisados: 0, fuera: 0, ms: 0, f: [0, 0] };
    for (const c of sitios(donde, N)) {
      const x = {};
      const r = corre(c, k.sin ? null : 'de otra persona', false, {
        cada: k.cada || 7, inicio: (tr, c2, o) => k.inicio && k.inicio(tr, c2, o, x),
        hace(que, tr, t, suyos, F, o) {
          if (que !== 'cuadro') return;
          x.pasados = suyos.filter((v) => v.listo).length;
          if (k.cuadro) k.cuadro(tr, t, x, o);
          for (const p of x.g || []) for (const v of tr.vehicles) if (v.ai && v.absSpeed > 0.5 && Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < 12 && cajasDe(v).some((b) => tocan(b, caja(p.pos.x, p.pos.z, 0, 0.25, 0.25)))) x.pisado = true;
        },
      });
      s.p += r.pasaron; s.n += r.n; s.toques += r.toques; s.encima += r.montados; s.fuera = Math.max(s.fuera, r.peor); s.ms = Math.max(s.ms, r.ms); s.f[0] += r.frenteLibre; s.f[1] += r.frente; if (x.pisado) s.pisados++;
      const m = k.revisa && k.revisa(x); if (m) fallas.push(`${nom} · ${donde}: ${m}`);
    }
    console.log(`${nom} · ${donde}: pasan ${s.p}/${s.n}, toques ${s.toques}, encima ${s.encima}, atropellos ${s.pisados}, fuera ${s.fuera.toFixed(1)} m, de frente ${s.f.join('/')}, ${s.ms.toFixed(3)} ms`);
    if (!s.n || s.p < s.n * k.pide) fallas.push(`${nom} · ${donde}: solo pasaron ${s.p} de ${s.n}`);
    if (s.toques || s.encima || s.pisados) fallas.push(`${nom} · ${donde}: choques ${s.toques}, encimados ${s.encima}, atropellos ${s.pisados}`);
  }
}
if (fallas.length) { console.error('MAL:\n' + fallas.join('\n')); process.exit(1); }
console.log('bien');
