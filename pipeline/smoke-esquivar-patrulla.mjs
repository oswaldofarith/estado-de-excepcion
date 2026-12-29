// Las patrullas de ronda (police.js maneja aparte del tráfico) también rodean lo que está parado en su carril: dos
// patrullas por sitio, con su manejo de verdad, delante de los carros de siempre. Se compara con la esquiva apagada.
// node pipeline/smoke-esquivar-patrulla.mjs [sitios por caso]
import { corre, sitios, en, OBS, Vehicle, world } from './smoke-esquivar.mjs';
const { Police } = await import('../src/police.js');
const { otroPiso } = await import('../src/esquiva.js');
const { CAR_TYPES } = await import('../src/actors.js');
const N = +(process.argv[2] || 4), fallas = [];
const tipo = Object.keys(CAR_TYPES).find((k) => /_p\d/.test(k) && CAR_TYPES[k].L > 4.2) || 'sedan', camioneta = Object.keys(CAR_TYPES).find((k) => CAR_TYPES[k].L > 5 && CAR_TYPES[k].L < 5.7 && !CAR_TYPES[k].group) || 'sedan';
function patrulla(tr, c, s, t) {
  const p = en(c, s), v = new Vehicle(world, t, p.x, p.z, p.h);
  v.driver = 'police'; v.police = true; v.mode = 'cruise'; v.keep = true;
  v.nav = { from: c.M[p.i], to: c.M[p.i + 1], edge: c.E[p.i], stuck: 0, back: 0 };
  tr.addVehicle(v); return v;
}
// lo de siempre de la policía, pero siguiendo la calle del sitio (la ronda dobla al azar en los cruces)
function mando(tr, c) {
  const P = Object.create(Police.prototype);
  Object.assign(P, { traffic: tr, seen: false, lastSeen: { x: 0, z: 0 }, level: 0 });
  const base = P.nextEdge;
  P.nextEdge = function (v, x, z) { const n = v.nav, i = c.E.indexOf(n.edge); if (i >= 0 && i < c.E.length - 1 && n.to === c.M[i + 1]) { n.from = n.to; n.edge = c.E[i + 1]; n.to = c.M[i + 2]; } else base.call(this, v, x, z); };
  return P;
}
const uno = (c, ob, apagada, puente, i = 0) => {
  let pol = [], P = null, pasa = new Set(), abajo = new Set(), susto = null;
  const q = en(c, OBS);
  const r = corre(c, ob, apagada, {
    n: 4, inicio(tr) { P = mando(tr, c); 
      // (al puente entran desde la calle, una sola: a media rampa no se sabría en qué piso van)
      pol = puente ? [patrulla(tr, c, 12, i % 2 ? tipo : camioneta)] : [patrulla(tr, c, 62, tipo), patrulla(tr, c, 36, camioneta)];
    },
    hace(que, tr, t, suyos, F, o) {
      if (que === 'golpe' || que === 'encima') { if (process.env.VER) console.log('   ', que, tr.police ? 'patrulla' : tr.type, t.type || t, tr.rodea ? 'rodeando' : ''); return; }
      if (que !== 'cuadro') return;
      const pl = o && o.driver === 'player' ? { pos: o.pos, vehicle: o } : { pos: { x: q.x + 9 * Math.sin(q.h), z: q.z - 9 * Math.cos(q.h) }, vehicle: null };
      for (const v of pol) {
        if (!tr.vehicles.includes(v)) continue;
        P.drivePatrol(v, 1 / 30, pl);
        const a = (v.pos.x - q.x) * Math.cos(q.h) + (v.pos.z - q.z) * Math.sin(q.h);
        if (o && Math.abs(a) < 8 && otroPiso(v, o)) abajo.add(v); // va por la calle de abajo: no tiene nada que rodear
        if (a > 14 && Math.hypot(v.pos.x - q.x, v.pos.z - q.z) < 60) pasa.add(v);
        if (!v.rodea && (v.ai || Object.hasOwn(v, 'drive'))) susto = 'quedó sin manejo al terminar';
        if (pasa.has(v) && Math.hypot(v.pos.x - q.x, v.pos.z - q.z) > 110) tr.removeVehicle(v);
      }
    },
  });
  // la patrulla que se roba el jugador a media maniobra tiene que poder manejarse
  const p = pol.filter((v) => !abajo.has(v));
  return { pasa: p.filter((v) => pasa.has(v)).length, n: p.length, toques: r.toques, enc: r.montados, otros: r.pasaron, no: r.n, fuera: r.peor, susto };
};
for (const donde of (process.argv[3] ? [process.argv[3]] : ["avenida ancha", "avenida doble vía", "calle de barrio", "curva", "puente"])) for (const ob of ['el tuyo', 'accidentado']) {
  const s = [0, 1].map(() => ({ p: 0, n: 0, t: 0, e: 0, o: 0, on: 0, f: 0 }));
  for (const [i, c] of sitios(donde, N).entries()) for (const k of [0, 1]) {
    const r = uno(c, ob, !k, donde === 'puente', i), a = s[k];
    a.p += r.pasa; a.n += r.n; a.t += r.toques; a.e += r.enc; a.o += r.otros; a.on += r.no; a.f = Math.max(a.f, r.fuera);
    if (r.susto) fallas.push(`${donde} · ${ob}: ${r.susto}`);
  }
  const f = (a) => `patrullas ${a.p}/${a.n}, carros ${a.o}/${a.on}, toques ${a.t}, encima ${a.e}, fuera ${a.f.toFixed(1)}`;
  console.log(`${donde} · ${ob}: antes ${f(s[0])} | ahora ${f(s[1])}`);
  if (!s[1].n || s[1].p < s[1].n * (donde === 'curva' ? 0.7 : 0.9)) fallas.push(`${donde} · ${ob}: solo pasaron ${s[1].p} patrullas de ${s[1].n}`);
  if (s[1].t > s[0].t || s[1].e > s[0].e) fallas.push(`${donde} · ${ob}: choques`);
}
// te la llevas a media maniobra: queda suelta para manejarla
{
  const c = sitios('avenida ancha', 1)[0]; let v = null, visto = false, mal = '';
  corre(c, 'accidentado', false, { n: 1, seg: 40, inicio(tr) { v = patrulla(tr, c, 100, tipo); }, hace(que, tr) {
    if (que !== 'cuadro') return;
    if (v.rodea && !visto) { visto = true; v.driver = 'player'; tr._robo = 1; return; }
    if (visto && (v.rodea || v.ai || Object.hasOwn(v, 'drive'))) mal = 'la patrulla robada a media maniobra quedó sin manejo';
    if (!visto) mando(tr, c).drivePatrol(v, 1 / 30, { pos: { x: 1e6, z: 1e6 }, vehicle: null });
  } });
  if (!visto) mal = 'la patrulla nunca empezó a rodear';
  console.log('robada a media maniobra:', mal || 'se deja manejar');
  if (mal) fallas.push(mal);
}
if (fallas.length) { console.error('MAL:\n' + fallas.join('\n')); process.exit(1); }
console.log('bien');
