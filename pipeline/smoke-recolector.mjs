// Prueba en Node del recolector de basura (src/recolector.js): el modelo mide lo que dice, con seis ruedas en su sitio;
// los dos recolectores pisan el estribo sin flotar ni hundirse y tienen las manos en sus agarraderas; y en las calles de
// un barrio sigue haciendo su trabajo: va despacio, se detiene a recoger con la baliza y sigue. Uso: node pipeline/smoke-recolector.mjs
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
const { decode } = await import('../src/car3d.js');
const { CAR_TYPES, Vehicle } = await import('../src/actors.js');
const { Traffic } = await import('../src/traffic.js');
const { recolectores, ESTRIBO } = await import('../src/recolector.js');
const j = JSON.parse(fs.readFileSync(pub('carros3d/recolector.json'), 'utf8')), d = decode(j), T = CAR_TYPES.basura;
const caja = (p, ok = () => true) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i += 3) if (ok(p[i], p[i + 1], p[i + 2])) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[i + k]); b[k] = Math.max(b[k], p[i + k]); } return [a, b]; };
const [a, b] = caja(d.parts.body.pos), nt = (p) => p.idx.length / 3, w = j.wheel.pos;
check('mide lo que dice su tipo', Math.abs(b[0] - a[0] - T.L) < 0.35 && Math.abs(b[1] - T.H) < 0.12 && a[1] > -0.02, JSON.stringify([a, b].map((q) => q.map((v) => +v.toFixed(2)))));
const total = nt(d.parts.body) + 2 * nt(d.parts.wheel) + 4 * nt(d.parts.wheelR);
check('liviano', total < 14000 && nt(d.parts.far) < 1800, `${total} triángulos de cerca, ${nt(d.parts.far)} de lejos`);
check('seis ruedas: dos adelante y cuatro atrás, a los dos lados', w.length === 6 && w.every((p, i) => (p[0] > 0) === i < 2 && (p[2] > 0) === !(i & 1)));
check('las ruedas tocan el piso', Math.abs(caja(d.parts.wheel.pos)[0][1] + w[0][1]) < 0.03 && Math.abs(caja(d.parts.wheelR.pos)[0][1] + w[2][1]) < 0.03);
check('faros adelante y luces rojas atrás', caja(d.parts.head.pos)[0][0] > 4.3 && caja(d.parts.tail.pos)[1][0] < -3.5);
for (const f of ['', '-m']) check(`dibujo recolector${f}.webp`, fs.statSync(pub(`carros3d/recolector${f}.webp`)).size > 5000);

// ---------- los recolectores en el estribo ----------
const est = caja(d.parts.body.pos, (x, y, z) => x > ESTRIBO.x0 - 0.02 && x < ESTRIBO.x1 + 0.02 && y > 0.55 && y < 0.64 && Math.abs(z) > 1.4);
check('el estribo del modelo está donde se paran', Math.abs(est[1][1] - ESTRIBO.y) < 0.01 && Math.abs(est[1][0] - ESTRIBO.x1) < 0.02, JSON.stringify(est.map((q) => q.map((v) => +v.toFixed(2)))));
for (const [n, cerca] of [['de cerca', true], ['de lejos', false]]) {
  const g = recolectores(cerca), P = g.attributes.position.array;
  for (const s of [1, -1]) {
    const q = caja(P, (x, y, z) => z * s > 0), pies = caja(P, (x, y, z) => z * s > 0 && y < ESTRIBO.y + 0.08);
    check(`${n}, lado ${s > 0 ? 'derecho' : 'izquierdo'}: los pies sobre el estribo`, Math.abs(q[0][1] - ESTRIBO.y) < 0.012 && pies[0][0] > ESTRIBO.x0 && pies[1][0] < ESTRIBO.x1 && q[1][1] > 2.2 && q[1][1] < 2.45, JSON.stringify(pies.map((r) => r.map((v) => +v.toFixed(2)))));
  }
  if (cerca) for (const s of [1, -1]) {
    // lo más metido hacia el camión a la altura de las manijas son las manos: una atrás y otra adelante, tocando el modelo
    const B = d.parts.body.pos, manos = [[-4.66, s * 1.23], [-4.15, s * 1.24]].map(([x, z]) => { let m = 9, t = 9; for (let i = 0; i < P.length; i += 3) if (P[i + 1] > 1.5 && P[i + 1] < 1.8) m = Math.min(m, Math.hypot(P[i] - x, P[i + 2] - z)); for (let i = 0; i < B.length; i += 3) if (B[i + 1] > 1.4 && B[i + 1] < 1.9) t = Math.min(t, Math.hypot(B[i] - x, B[i + 2] - z)); return [+m.toFixed(2), +t.toFixed(2)]; });
    check(`lado ${s > 0 ? 'derecho' : 'izquierdo'}: las dos manos agarradas`, manos.every(([m, t]) => m < 0.08 && t < 0.2), JSON.stringify(manos));
  }
  check(`${n}: sin números raros`, P.every(Number.isFinite), `${g.index.count / 3} triángulos`);
}

// ---------- en un barrio ----------
const { addRoads } = await import('../src/graph.js');
const [cx, cz] = (process.env.EN || '-4640,858').split(',').map(Number), R = 700, CH = 200, keys = new Set();
for (let x = Math.floor((cx - R) / CH); x <= (cx + R) / CH; x++) for (let z = Math.floor((cz - R) / CH); z <= (cz + R) / CH; z++) keys.add(x + '_' + z);
for (const f of fs.readdirSync(pub('data/regions/'))) for (const [k, ch] of Object.entries(JSON.parse(fs.readFileSync(pub('data/regions/' + f), 'utf8')))) if (keys.has(k)) addRoads(k, ch.roads || []);
const world = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null };
const traffic = new Traffic(new THREE.Scene(), world, { cars: 40, peds: 0, park: 0, lowSpec: true, daynight: { hour: 10 } });
const player = { pos: { x: cx, z: cz }, vehicle: null }, m = new Map();
let mas = 0;
for (let k = 0; k < 30 * 400; k++) {
  traffic.update(1 / 30, player);
  const l = traffic.vehicles.filter((v) => v.t.garbage); mas = Math.max(mas, l.length);
  for (const v of l) {
    const q = m.get(v) || { x: v.pos.x, z: v.pos.z, d: 0, n: 0, vmax: 0, paradas: 0, pick: false, luz: 0, sigue: 0 };
    const p = !!(v.ai && v.ai.pick > 0);
    q.d += Math.hypot(v.pos.x - q.x, v.pos.z - q.z); q.x = v.pos.x; q.z = v.pos.z; q.n++;
    q.vmax = Math.max(q.vmax, v.absSpeed); if (p && !q.pick) q.paradas++; if (!p && q.pick) q.sigue++; q.pick = p;
    v.t.onSync(v); const u = v.mesh.userData; if (u.beacon.visible) { q.luz++; if (!p) q.malLuz = true; }
    m.set(v, q);
  }
}
const l = [...m.values()].filter((q) => q.n > 60), suma = (k) => l.reduce((s, q) => s + q[k], 0);
{ const v = traffic.vehicles.find((q) => q.t.garbage) || traffic.spawn?.('basura');
  if (v) { const mide = () => +(v.mesh.position.y - v.y).toFixed(3), y = []; v.sync(); y.push(mide()); v.t.onSync(v); y.push(mide());
    v.fis = {}; v.mesh.position.y = v.y + 0.18; v.t.onSync(v); y.push(mide()); v.fis = null; v.lift = 3; v.mesh.position.y = v.y; v.t.onSync(v); y.push(mide()); v.lift = 0; v.sync();
    check('las llantas asientan en la calle dibujada, una sola vez', y.join() === '0.1,0.1,0.18,0', y.join()); } else check('hay un recolector para medir su altura', false); }
check('sale por el barrio, dos a la vez como mucho', l.length > 0 && mas <= 2, `${l.length} recolectores`);
check('va despacio', Math.max(...l.map((q) => q.vmax)) < 10 && suma('d') > 100, `máxima ${Math.max(...l.map((q) => q.vmax)).toFixed(1)} m/s, ${Math.round(suma('d'))} m recorridos`);
check('se detiene a recoger y sigue', suma('paradas') > 0 && suma('sigue') > 0, `${suma('paradas')} paradas, ${suma('sigue')} veces siguió`);
check('la baliza parpadea solo al recoger', suma('luz') > 0 && l.every((q) => !q.malLuz));
void Vehicle;
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
