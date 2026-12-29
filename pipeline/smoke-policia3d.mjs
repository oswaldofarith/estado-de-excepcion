// Prueba en Node de la camioneta de la Policía Nacional (src/policia3d.js, pipeline/policia-3d): el modelo mide lo que dice, pisa la
// calle con sus cuatro llantas, trae puertas, faros, focos y barra de luces en su sitio, y la policía la saca con sus destellos.
// Uso: node pipeline/smoke-policia3d.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url);
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { decode, detailedBody } = await import('../src/car3d.js');
const { CAR_TYPES } = await import('../src/actors.js');
await import('../src/carmodels.js');
const { vistePolicia } = await import('../src/policia3d.js');
const { PatrolCar } = await import('../src/police.js');
const T = CAR_TYPES.pol_z9, d = decode(JSON.parse(fs.readFileSync(pub('carros3d/m_policia_z9.json'), 'utf8')));
const caja = (p, ok = () => true) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i += 3) if (ok(p[i], p[i + 1], p[i + 2])) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[i + k]); b[k] = Math.max(b[k], p[i + k]); } return [a, b]; };
const r2 = (q) => JSON.stringify(q.map((w) => w.map((n) => +n.toFixed(2)))), nt = (p) => p.idx.length / 3;

// ---------- el modelo ----------
const [a, b] = caja(d.parts.body.pos);
check('mide lo que dice su tipo', Math.abs(b[0] - a[0] - T.L) < 0.1 && Math.abs(b[2] - a[2] - T.W) < 0.12 && a[1] > 0.1, r2([a, b]));
check('liviana', nt(d.parts.body) + 4 * nt(d.parts.wheel) < 26000 && nt(d.parts.far) < 5000, `${nt(d.parts.body) + 4 * nt(d.parts.wheel) + nt(d.parts.doorR) + nt(d.parts.doorL)} triángulos de cerca, ${nt(d.parts.far)} de lejos`);
check('de lejos mide lo mismo y también pisa la calle', (() => { const [c, e] = caja(d.parts.far.pos); return Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03; })());
const mr = caja(d.parts.luzR.pos), mb = caja(d.parts.luzB.pos);
check('la mica roja a la izquierda y la azul a la derecha, sobre el techo', mr[1][2] < 0.1 && mb[0][2] > -0.1 && mr[0][1] > 1.75 && mb[0][1] > 1.75, r2([...mr, ...mb]));
for (const f of ['', '-m']) check(`dibujo m_policia_z9${f}.webp`, fs.statSync(pub(`carros3d/m_policia_z9${f}.webp`)).size > 5000);

const ruedas = d.wheel || d.meta?.wheel || JSON.parse(fs.readFileSync(pub('carros3d/m_policia_z9.json'), 'utf8')).wheel, wr = caja(d.parts.wheel.pos);
check('las cuatro llantas tocan el piso', ruedas.pos.length === 4 && ruedas.pos.every((q) => Math.abs(q[1] + wr[0][1]) < 0.01), JSON.stringify(ruedas.pos));
check('dos puertas de verdad', nt(d.parts.doorR) > 500 && nt(d.parts.doorL) > 500 && caja(d.parts.doorR.pos)[0][2] > 0.5 && caja(d.parts.doorL.pos)[1][2] < -0.5);
const fr = caja(d.parts.head.pos), co = caja(d.parts.tail.pos);
check('los faros adelante y los focos atrás, a los dos lados', fr[0][0] > 2.1 && co[1][0] < -2.1 && fr[0][2] < -0.6 && fr[1][2] > 0.6 && co[0][2] < -0.6 && co[1][2] > 0.6, r2([...fr, ...co]));
// agujeros: en el medio de la lata de una puerta no puede haber un borde suelto
for (const k of ['doorR', 'doorL']) {
  const p = d.parts[k], v = (i) => [0, 1, 2].map((e) => Math.round(p.pos[i * 3 + e] * 1000)).join(), E = new Map();
  for (let i = 0; i < p.idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const q = [v(p.idx[i + a]), v(p.idx[i + b])].sort().join('|'); E.set(q, (E.get(q) || 0) + 1); }
  let n = 0; for (const [q, c] of E) if (c === 1) { const [x, y] = q.split('|').map((s) => s.split(',').map(Number)).reduce((s, w) => s.map((m, i) => m + w[i] / 2000), [0, 0, 0]); if (x > 0.15 && x < 1.1 && y > 0.6 && y < 1.2) n++; }
  check(`${k} sin agujeros en la lata`, n === 0, `${n}`);
}

// ---------- la patrulla ----------
const world = { blocked: () => false, collide: () => false, elev: null };
let v = null;
for (let i = 0; i < 2000 && (!v || v.type !== 'pol_z9'); i++) v = new PatrolCar(world, 0, 0, 0, 'pol');
check('la policía la saca a patrullar', v.type === 'pol_z9' && v.t === T, v.type);
const body = v.mesh.userData.body, caja0 = v.red.geometry;
body.geometry = detailedBody(d, T.paint); body.userData.level = 0; vistePolicia(v); // el modelo ya puesto (aquí no se baja nada: la barra sigue siendo la de cajas)
v.lights = true;
const ve = [0.05, 0.22].map((t) => { v.flash(t); return [v.glowR.visible, v.glowB.visible]; });
check('destella roja y azul por turnos', ve.every(([a, b]) => a !== b) && ve[0][0] !== ve[1][0] && v.red.geometry === caja0, JSON.stringify(ve));
v.lights = false; v.flash(0.3);
check('apagada no alumbra', !v.glowR.visible && !v.glowB.visible);
check('sigue siendo blanca de la policía', T.livery === 'policia' && T.tag === 'patrullero' && T.max <= 35);
console.log(bad ? `${bad} FALLAS` : 'todo bien');
process.exit(bad ? 1 : 0);
