// Prueba en Node del VW Escarabajo, el «pichirilo» (src/carmodels.js, src/escarabajo.js): de lejos es redondo y no un sedán, es liviano,
// lleva el motor atrás y adelante el baúl, suena distinto y sale en el tráfico y en los parqueos.
// Uso: node pipeline/smoke-escarabajo.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}`); };
const { CAR_TYPES } = await import('../src/actors.js');
const { MODELS, randomModelType, parkedTypes } = await import('../src/carmodels.js');
const { buildCarBody, buildCarLights } = await import('../src/carbody.js');
const ID = 'm_vw_escarabajo', T = CAR_TYPES[ID], m = T.model;
const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
// lo más alto de la carrocería en un tramo del largo, sin contar faros ni parachoques
const alto = (g, a, b) => { const p = g.attributes.position; let y = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) >= a && p.getX(i) <= b && Math.abs(p.getZ(i)) < 0.3) y = Math.max(y, p.getY(i)); return y; };
for (const lejos of [false, true]) {
  const g = buildCarBody(m, '#86b4c9', false, undefined, lejos), q = lejos ? 'de lejos' : 'de cerca'; g.computeBoundingBox(); const { min: a, max: b } = g.boundingBox;
  check(`${q} mide lo de la lámina`, Math.abs(b.x - a.x - 4.07) < 0.12 && Math.abs(b.y - 1.5) < 0.04 && Math.abs(b.z - a.z - 1.54) < 0.06 && Math.abs(a.y) < 0.01, [b.x - a.x, b.y, b.z - a.z]);
  // la cola cae seguida desde el techo, y el capó baja redondo: un sedán tiene ahí un escalón y una tapa plana
  const cola = [[-1.0, -0.9], [-1.55, -1.3], [-1.75, -1.65]].map(([x, z]) => alto(g, x, z)), capo = [[0.95, 1.3], [1.4, 1.6], [1.6, 1.75]].map(([x, z]) => alto(g, x, z));
  check(`${q} es redondo: la cola y el capó bajan sin escalón`, cola[0] > 1.28 && cola[0] - cola[1] > 0.12 && cola[1] - cola[2] > 0.15 && capo[0] - capo[1] > 0.08 && capo[1] - capo[2] > 0.08, { cola, capo });
  check(`${q} es liviano`, tri(g) <= (lejos ? 520 : 1900), String(tri(g)));
}
const l = buildCarLights(m), x = (g, f) => { g.computeBoundingBox(); return f(g.boundingBox); };
check('los faros van adelante y las luces rojas atrás', x(l.f, (q) => q.min.x) > 1.5 && x(l.b, (q) => q.max.x) < -1.6);
check('motor atrás y enfriado por aire', T.motorAtras === true && T.snd.boxer === 1 && MODELS.filter((q) => CAR_TYPES[q.id].motorAtras).length === 1);
check('es lento', T.max <= 28 && T.max <= Math.min(...MODELS.filter((q) => q.id !== ID && !CAR_TYPES[q.id].ev).map((q) => CAR_TYPES[q.id].max)) + 4, String(T.max));
// el humo de un carro dañado sale por donde va el motor
{
  const { Damage } = await import('../src/damage.js');
  const de = (id) => { let x = null; const f = { emit: (a) => { x ??= a; } }; Damage.prototype.smokeFrom.call({ smoke: f, sparks: f }, { damage: 0.8, _smk: 1, heading: 0, pos: { x: 0, z: 0 }, vel: { x: 0, z: 0 }, y: 0, t: CAR_TYPES[id] }, 0.1); return x; };
  check('el humo sale por la cola, y en los demás por el capó', de(ID) < -0.9 && de('m_chevrolet_aveo') > 0.9, [de(ID), de('m_chevrolet_aveo')]);
}
// el manejo: lento, se mece y se le va la cola, pero ni a volantazos se vuelca
{
  const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod; await R.init();
  const { FisicaCarro, specDe } = await import('../src/rapierfisica.js'), { handling } = await import('../src/actors.js'), { mide, dilo } = await import('./mide-manejo.mjs');
  const A = CAR_TYPES.m_chevrolet_aveo, s = specDe(T, handling(T)), e = mide(R, T, s), a = mide(R, A, specDe(A, handling(A)));
  check('más lento que un Aveo, se ladea más y se le va más la cola', e.a60 > a.a60 * 2 && e.max < a.max && e.lad > a.lad * 1.25 && e.mano > a.mano * 1.3, dilo(e));
  let peor = 0;
  for (const w of [2, 3, 4, 5, 6, 8]) for (const v of [0.5, 0.95]) for (const bache of [0, 0.06]) {
    const f = new FisicaCarro(R, { heightAt: (x, z) => bache * Math.sin(x * 0.8) * Math.cos(z * 0.5), muros: () => {}, vias: () => [] }, s); f.poner(0, 0.1, 0, 0, T.max * v, 0);
    for (let q = 0; q < 6; q += 1 / 60) { f.paso(1 / 60, { gas: 0.8, dir: Math.sin(q * w) > 0 ? 1 : -1, freno: false, max: T.max, acc: T.acc }); peor = Math.max(peor, Math.acos(Math.max(-1, Math.min(1, f.up))) * 57.3); }
  }
  check('a volantazos, en liso y con baches, no se vuelca', peor < 25, `${peor.toFixed(0)}°`);
}
let n = 0; for (let i = 0; i < 20000; i++) if (randomModelType(0.25) === ID) n++;
check('de cada cien carros salen unas pocas', n > 200 && n < 1200, `${n / 200} %`);
const en = parkedTypes(18), mio = en.filter((t) => CAR_TYPES[t].model.id === ID).length;
check('en los parqueos cabe y no se repite de más', T.L < 5 && en.length === 18 && mio < 5, String(mio));
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
