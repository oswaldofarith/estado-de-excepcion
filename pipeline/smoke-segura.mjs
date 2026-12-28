// Prueba en Node de la camioneta negra de Segura EP (src/seguraep.js, pipeline/segura-ep): el modelo mide lo que dice, con
// sus cuatro ruedas, dos puertas y micas en su sitio; los militares van con los pies en el piso del balde, sentados en la
// banca y sin meterse en la cabina ni en los costados; sale a patrullar con ellos, y la de la EAS está vacía.
// Uso: node pipeline/smoke-segura.mjs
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
const { PUESTOS, PISO, BANCA, BARANDA, escuadra, embarca, visteSegura } = await import('../src/seguraep.js');
const { PatrolCar } = await import('../src/police.js');
const T = CAR_TYPES.muni_dmax, d = decode(JSON.parse(fs.readFileSync(pub('carros3d/m_segura_ep.json'), 'utf8')));
const caja = (p, ok = () => true) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i += 3) if (ok(p[i], p[i + 1], p[i + 2])) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[i + k]); b[k] = Math.max(b[k], p[i + k]); } return [a, b]; };
const r2 = (q) => JSON.stringify(q.map((w) => w.map((n) => +n.toFixed(2)))), nt = (p) => p.idx.length / 3;

// ---------- el modelo ----------
const [a, b] = caja(d.parts.body.pos);
check('mide lo que dice su tipo', Math.abs(b[0] - a[0] - T.L) < 0.1 && Math.abs(b[2] - a[2] - T.W) < 0.12 && a[1] > 0.1, r2([a, b]));
check('liviana', nt(d.parts.body) + 4 * nt(d.parts.wheel) < 26000 && nt(d.parts.far) < 2600, `${nt(d.parts.body) + 4 * nt(d.parts.wheel) + nt(d.parts.doorR) + nt(d.parts.doorL)} triángulos de cerca, ${nt(d.parts.far)} de lejos`);
check('de lejos mide lo mismo y también pisa la calle', (() => { const [c, e] = caja(d.parts.far.pos); return Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03; })());
const mr = caja(d.parts.luzR.pos), mb = caja(d.parts.luzB.pos);
check('la mica roja a la izquierda y la azul a la derecha, sobre el techo', mr[1][2] < 0.1 && mb[0][2] > -0.1 && mr[0][1] > 1.75 && mb[0][1] > 1.75, r2([...mr, ...mb]));
for (const f of ['', '-m']) check(`dibujo m_segura_ep${f}.webp`, fs.statSync(pub(`carros3d/m_segura_ep${f}.webp`)).size > 5000);

// ---------- los militares en el balde ----------
check('cinco puestos', PUESTOS.length === 5 && PUESTOS.filter((q) => q.pose === 'parado').length === 2);
for (const cerca of [true, false]) {
  const g = escuadra(cerca), P = g.attributes.position.array, n = P.length / PUESTOS.length;
  check(`${cerca ? 'de cerca' : 'de lejos'}: sin números raros`, P.every(Number.isFinite), `${g.index.count / 3} triángulos`);
  PUESTOS.forEach((q, i) => {
    const Q = P.subarray(i * n, (i + 1) * n), t = caja(Q), bajo = caja(Q, (x, y) => y < 1.27), nombre = `${cerca ? 'de cerca' : 'de lejos'}, puesto ${i + 1} (${q.pose})`;
    check(`${nombre}: los pies en el piso del balde`, Math.abs(t[0][1] - PISO) < 0.03, r2(t));
    check(`${nombre}: no se mete en la cabina ni atraviesa los costados ni la compuerta`, t[1][0] < -0.93 && bajo[1][0] < -1.05 && Math.max(-bajo[0][2], bajo[1][2]) < 0.705 && bajo[0][0] > -2.5, r2(bajo));
    if (q.pose === 'sentado') {
      const s = Math.sign(q.z), nalga = caja(Q, (x, y, z) => z * s > 0.46 && z * s < 0.68 && y > 1.1 && Math.abs(x - q.x) < 0.2);
      check(`${nombre}: sentado en la banca, ni en el aire ni hundido`, Math.abs(nalga[0][1] - BANCA) < 0.06, String(nalga[0][1].toFixed(3)));
    }
    if (cerca && q.baranda !== undefined) {
      let m = 9; for (let k = 0; k < Q.length; k += 3) m = Math.min(m, Math.hypot(Q[k] - BARANDA.x, Q[k + 1] - BARANDA.y, Q[k + 2] - q.baranda));
      check(`${nombre}: la mano en la baranda`, m < 0.07, m.toFixed(3));
    }
  });
}

// ---------- la patrulla ----------
const world = { blocked: () => false, collide: () => false, elev: null }, cajas = new THREE.BoxGeometry(1, 1, 1);
const v = new PatrolCar(world, 0, 0, 0, 'muni');
embarca(v, cajas);
check('mientras baja el modelo, los militares de siempre', v.squad.geometry === cajas && v.squad.visible);
// como si ya hubiera llegado el modelo: de cerca y de lejos
const body = v.mesh.userData.body;
body.geometry = detailedBody(d, T.paint); body.userData.level = 0; visteSegura(v);
check('de cerca, los militares completos', v.squad.geometry === escuadra(true));
body.userData.level = 1; visteSegura(v);
check('de lejos, los livianos', v.squad.geometry === escuadra(false));
v.lights = true; v.flash(0.1); const on = v.red.material !== v.blue.material; v.fire = true; v.flash(0.2);
check('quemándose: sin militares y con la barra apagada', on && !v.squad.visible && !v.lights && !v.glowR.visible && !v.glowB.visible);
v.fire = false; v.driver = 'police'; v.lights = true; v.flash(0.1); v.driver = 'player'; T.onSync(v);
check('si te la llevas, los militares se bajan y la barra se apaga', !v.squad.visible && !v.lights);
check('es negra', T.paint && parseInt(T.paint.slice(1, 3), 16) < 50, T.paint);
console.log(bad ? `${bad} FALLAS` : 'todo bien');
process.exit(bad ? 1 : 0);
