// Prueba rápida del contingente militar del Malecón (custodia.js): arma el puesto frente al edificio del Banco del
// Litoral y revisa que no salgan NaN, que el carril cerrado quede sobre el carril de la acera del Malecón (y no sobre los
// otros), que estén las claves ?en= y el lugar, que las barreras sean sólidas, que el punto de llegada caiga en la avenida
// y que un carro de la IA que viene por el carril cerrado se corra al carril libre (traffic.js closureSteer), mientras
// que uno que va por el medio de la avenida sigue derecho. Cuenta los triángulos, para cuidar el teléfono.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');

const THREE = await import('three');
const T = await import('../src/terrain.js');
await T.loadTerrain('public/data/');
const { Custodia } = await import('../src/custodia.js');
const { closureSteer } = await import('../src/traffic.js');

let bad = 0;
const fail = (...m) => { console.error('FALLA:', ...m); bad++; };
const segs = [];
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
for (const low of [false, true]) {
  const sites = [];
  const north = {
    lm: { info: [], pos: {} }, lowSpec: low,
    world: { waterSegs: new Map(), addSeg: (m, x1, z1, x2, z2) => segs.push([x1, z1, x2, z2]) },
    site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
    mesh: (b) => new THREE.Mesh(b.build(), mat),
  };
  const C = new Custodia(north, {});
  const w = north.world;
  if (!sites.length) { fail('no se anotó el lugar'); continue; }
  const g = sites[0].make(sites[0]);
  let tris = 0, nan = 0, meshes = 0;
  g.traverse((m) => {
    if (!m.isMesh) return;
    meshes++;
    const p = m.geometry.attributes.position.array;
    for (const v of p) if (!Number.isFinite(v)) nan++;
    tris += (m.geometry.index ? m.geometry.index.count : p.length / 3) / 3;
  });
  console.log(low ? 'celular' : 'compu', { meshes, tris: Math.round(tris), info: north.lm.info.map((i) => i.key), pos: Object.keys(north.lm.pos).length });
  if (nan) fail('NaN en la geometría', nan);
  if (!meshes) fail('el lugar sale vacío');
  if (tris > (low ? 30000 : 45000)) fail('demasiados triángulos', Math.round(tris));
  if (!north.lm.pos.bancodellitoral) fail('falta ?en=bancodellitoral');
  if (!north.lm.info.find((i) => i.key === 'custodiamalecon')) fail('falta el lugar en el mapa');
  // el texto no dice quién vive en el edificio
  for (const i of north.lm.info) if (/presiden|mandatario|vive /i.test(i.desc + i.name)) fail('el texto dice quién vive ahí');
  const cl = w.closures && w.closures[0];
  if (!cl) { fail('sin carril cerrado'); continue; }
  // el Malecón en los datos: el tramo (600,-386)-(623,-436), 14 m de ancho, un solo sentido
  const A = [600, -386], B = [623, -436], L = Math.hypot(B[0] - A[0], B[1] - A[1]), dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L;
  const vOf = (x, z) => (x - A[0]) * -dz + (z - A[1]) * dx;
  for (const [x, z] of [[cl.ax, cl.az], [cl.bx, cl.bz]]) { const v = vOf(x, z); if (v > -3.5 || v < -7) fail('el cierre no está en el carril de la acera', v.toFixed(2)); }
  // la llegada cae en la avenida, fuera del cierre
  const [ex, ez] = north.lm.pos.bancodellitoral.map((t) => t + 25), ve = vOf(ex, ez);
  if (Math.abs(ve) > 6.5) fail('la llegada no cae en la avenida', ve.toFixed(2));
  // un carro que viene por el carril cerrado se corre; uno por el medio sigue derecho
  const car = (v) => { const s = -18; return { pos: { x: A[0] + dx * s - dz * v, z: A[1] + dz * s + dx * v }, heading: Math.atan2(dz, dx), t: { W: 1.8, L: 4.5 } }; };
  const c1 = car(-5.25), o1 = closureSteer(c1, [cl], B[0], B[1], 10);
  if (!o1) fail('el carro del carril cerrado no se corre');
  else if (vOf(o1.x, o1.z) < cl.r - 5.25 + 0.9) fail('se corre muy poco', vOf(o1.x, o1.z).toFixed(2));
  else console.log('carril cerrado: apunta a v =', vOf(o1.x, o1.z).toFixed(2));
  if (closureSteer(car(0), [cl], B[0], B[1], 10)) fail('el carro del medio no debería desviarse');
}
if (segs.length < 2) fail('las barreras no son sólidas');
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('todo bien');
