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
const { ponMilitar, Militares3D } = await import('../src/militares3d.js');
const { NB } = await import('../src/peatonpose.js');
const { PatrolCar } = await import('../src/police.js');
const T = CAR_TYPES.muni_dmax, d = decode(JSON.parse(fs.readFileSync(pub('carros3d/m_segura_ep.json'), 'utf8')));
const caja = (p, ok = () => true) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i += 3) if (ok(p[i], p[i + 1], p[i + 2])) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[i + k]); b[k] = Math.max(b[k], p[i + k]); } return [a, b]; };
const r2 = (q) => JSON.stringify(q.map((w) => w.map((n) => +n.toFixed(2)))), nt = (p) => p.idx.length / 3;

// ---------- el modelo ----------
const [a, b] = caja(d.parts.body.pos);
check('mide lo que dice su tipo', Math.abs(b[0] - a[0] - T.L) < 0.1 && Math.abs(b[2] - a[2] - T.W) < 0.12 && a[1] > 0.1, r2([a, b]));
check('liviana', nt(d.parts.body) + 4 * nt(d.parts.wheel) < 26000 && nt(d.parts.far) < 5000, `${nt(d.parts.body) + 4 * nt(d.parts.wheel) + nt(d.parts.doorR) + nt(d.parts.doorL)} triángulos de cerca, ${nt(d.parts.far)} de lejos`);
check('de lejos mide lo mismo y también pisa la calle', (() => { const [c, e] = caja(d.parts.far.pos); return Math.abs(c[0] - a[0]) < 0.08 && Math.abs(e[0] - b[0]) < 0.08 && Math.abs(c[1]) < 0.03; })());
const mr = caja(d.parts.luzR.pos), mb = caja(d.parts.luzB.pos);
check('la mica roja a la izquierda y la azul a la derecha, sobre el techo', mr[1][2] < 0.1 && mb[0][2] > -0.1 && mr[0][1] > 1.75 && mb[0][1] > 1.75, r2([...mr, ...mb]));
for (const f of ['', '-m']) check(`dibujo m_segura_ep${f}.webp`, fs.statSync(pub(`carros3d/m_segura_ep${f}.webp`)).size > 5000);

// ---------- los militares en el balde ----------
const m = ponMilitar(JSON.parse(fs.readFileSync(pub('personajes3d/militar.json'), 'utf8')));
check('cinco puestos', PUESTOS.length === 5 && PUESTOS.filter((q) => q.pose === 'baranda').length === 2);
// dónde queda cada punto de cada militar (y de su fusil), con la camioneta en el origen y en varios momentos
const sc = new THREE.Scene(), M3 = new Militares3D(sc), esc = escuadra(); sc.add(esc);
const piel = (A, fila) => {
  const P = A.position.array, H = A.aHu.array, W = A.aPe.array, n = P.length / 3, o = new Float32Array(n * 3), F = fila * (NB + 1) * 12, D = M3.data;
  for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) { let t = 0; for (let k = 0; k < 4; k++) { const w = W[i * 4 + k] / 255; if (!w) continue; const r = F + H[i * 4 + k] * 12 + e * 4; t += w * (D[r] * P[i * 3] + D[r + 1] * P[i * 3 + 1] + D[r + 2] * P[i * 3 + 2] + D[r + 3]); } o[i * 3 + e] = t; }
  return o;
};
const peor = PUESTOS.map(() => ({ pie: [9, -9], x1: -9, z: 0, x0: 9, nalga: [9, -9], fusil: 9 }));
sc.updateMatrixWorld(); M3.emite(0);
check('van los cinco con su cuerpo', M3.vistos === 5 && M3.enCajas === 0, `${M3.vistos}`);
for (let t = 0; t < 12; t++) {
  sc.updateMatrixWorld(); M3.emite(1.7);
  // sin cámara van en el orden en que se anotaron
  const orden = [...M3.puestos.keys()].map((s) => esc.children.indexOf(s));
  orden.forEach((i, fila) => {
    const q = PUESTOS[i], o = peor[i], C = piel(m.attrs, fila), G = piel(m.arma.attrs, fila), t0 = caja(C), bajo = caja(C, (x, y) => y < 1.27), arma = caja(G);
    o.pie = [Math.min(o.pie[0], t0[0][1]), Math.max(o.pie[1], t0[0][1])];
    o.x1 = Math.max(o.x1, bajo[1][0]); o.x0 = Math.min(o.x0, bajo[0][0]); o.z = Math.max(o.z, -bajo[0][2], bajo[1][2]);
    if (q.pose === 'baranda') { for (let k = 0; k < G.length; k += 3) if (Math.abs(G[k] - BARANDA.x) < 0.06) o.fusil = Math.min(o.fusil, G[k + 1] - BARANDA.y); o.cabina = Math.max(o.cabina ?? -9, caja(C, (x, y) => y < 1.72)[1][0]); }
    else { const n = caja(C, (x, y, z) => Math.abs(z - q.z) < 0.1 && Math.abs(x - q.x) < 0.2 && y > 1.1)[0][1]; o.nalga = [Math.min(o.nalga[0], n), Math.max(o.nalga[1], n)]; o.fusil = Math.min(o.fusil, arma[0][1] - PISO); }
  });
}
const f2 = (n) => n.toFixed(3);
PUESTOS.forEach((q, i) => {
  const o = peor[i], nombre = `puesto ${i + 1} (${q.pose})`;
  check(`${nombre}: los pies en el piso del balde`, Math.abs(o.pie[0] - PISO) < 0.03 && Math.abs(o.pie[1] - PISO) < 0.03, o.pie.map(f2).join(' a '));
  check(`${nombre}: no se mete en la cabina ni atraviesa los costados ni la compuerta`, o.x1 < -0.95 && o.x0 > -2.5 && o.z < 0.72 && !(o.cabina > -0.9), [o.x0, o.x1, o.z, o.cabina ?? 0].map(f2).join(' '));
  if (q.pose === 'banca') check(`${nombre}: sentado en la banca, ni en el aire ni hundido`, Math.abs(o.nalga[0] - BANCA) < 0.06 && Math.abs(o.nalga[1] - BANCA) < 0.06, o.nalga.map(f2).join(' a '));
  check(`${nombre}: el fusil ${q.pose === 'baranda' ? 'por encima de la baranda' : 'no toca el piso'}`, o.fusil > 0, f2(o.fusil));
});
M3.dispose();

// ---------- la patrulla ----------
const world = { blocked: () => false, collide: () => false, elev: null };
const v = new PatrolCar(world, 0, 0, 0, 'muni');
embarca(v);
check('sale con sus militares en el balde', v.squad.children.length === 5 && v.squad.visible && v.squad.parent === v.mesh.userData.body);
// como si ya hubiera llegado el modelo: de cerca y de lejos
const body = v.mesh.userData.body;
body.geometry = detailedBody(d, T.paint); body.userData.level = 0; visteSegura(v);
check('con el modelo puesto siguen a bordo', v.squad.visible);
v.lights = true; v.flash(0.1); const on = v.red.material !== v.blue.material; v.fire = true; v.flash(0.2);
check('quemándose: sin militares y con la barra apagada', on && !v.squad.visible && !v.lights && !v.glowR.visible && !v.glowB.visible);
for (const t of [0.05, 0.22]) { // en el destello rojo y en el azul
  v.fire = false; v.driver = 'police'; v.lights = true; v.flash(t); const azul = v.glowB.visible; v.driver = 'player'; T.onSync(v);
  check(`si te la llevas en el destello ${azul ? 'azul' : 'rojo'}, los militares se bajan y la barra se apaga`, !v.squad.visible && !v.lights && !v.glowR.visible && !v.glowB.visible);
}
check('es negra', T.paint && parseInt(T.paint.slice(1, 3), 16) < 50, T.paint);
console.log(bad ? `${bad} FALLAS` : 'todo bien');
process.exit(bad ? 1 : 0);
