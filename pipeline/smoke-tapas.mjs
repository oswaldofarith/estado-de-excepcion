// Las tapas oscuras de los faros rotos (src/tapafaro.js, damage.js), en TODOS los vehículos que haya registrados, también
// los que se agreguen después: a cada uno se lo choca de frente, por atrás y por los costados, leve y fuerte, visto de
// cerca (con su modelo detallado de verdad), a media distancia y de lejos, y se revisa que
// - la tapa no se salga del faro que tapa (antes, en unos, era un rectángulo que cubría media cola),
// - el faro roto quede tapado entero, y el sano destapado,
// - ninguna tapa quede fuera del carro,
// - si el carro cambia de malla con la distancia o se retoma de una partida guardada, las tapas sigan a sus faros,
// - y al arreglarlo no quede ninguna.
// node pipeline/smoke-tapas.mjs [tipo…]
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
let bajando = 0;
// los modelos detallados se leen del disco; sus imágenes, en blanco
const foto = () => {
  const f = {}, o = { width: 8, height: 8, style: {}, addEventListener: (k, q) => { f[k] = q; }, removeEventListener() {} };
  Object.defineProperty(o, 'src', { set() { bajando++; setTimeout(() => { bajando--; f.load?.call(o); }, 0); } });
  return o;
};
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), createElementNS: foto, body: { classList: { contains: () => false } }, getElementById: () => null, addEventListener() {} };
globalThis.addEventListener ||= () => {};
const pub = new URL('../public/', import.meta.url);
globalThis.fetch = async (u) => {
  const f = new URL(String(u).replace(/^\.?\//, ''), pub);
  bajando++;
  try { const t = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; return { ok: t !== null, status: t === null ? 404 : 200, json: async () => JSON.parse(t), text: async () => t }; } finally { setTimeout(() => { bajando--; }, 0); }
};

const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
// todo archivo del juego que registre un vehículo, aunque sea nuevo
const src = new URL('../src/', import.meta.url);
for (const f of fs.readdirSync(src)) if (f !== 'main.js' && f.endsWith('.js') && /CAR_TYPES(\.\w+|\[[^\]]+\]) = |Object\.assign\(CAR_TYPES/.test(fs.readFileSync(new URL(f, src), 'utf8'))) await import(new URL(f, src));
const { Traffic } = await import('../src/traffic.js');
const { releaseCarMesh } = await import('../src/carmodels.js');
const { Damage } = await import('../src/damage.js');
const { headMat, tailMat } = await import('../src/fx.js');

const world = { blocked: () => false, collide: (p, r, out) => { if (out) out.hit = false; }, elev: null };
const X = 30000, Z = 30000, dt = 1 / 60, FUERA = 0.03; // m que puede salir la tapa de su faro
const dmg = new Damage(new THREE.Scene(), false);
const fallas = new Map(); // tipo → lo peor de cada cosa
const mal = (tipo, que, cuanto, donde) => { const m = fallas.get(tipo) || fallas.set(tipo, new Map()).get(tipo), a = m.get(que); if (!a || cuanto > a.cuanto) m.set(que, { cuanto, donde }); };

const detalles = (v, d) => Traffic.prototype.detalles.call({ vehicles: [v], busCerca: 50, busMax: 8, motoCerca: 4, p3d: { alCrear: null } }, v.pos.x + d, v.pos.z);
async function ponte(v, d) { // como se ve a d metros, con sus modelos ya bajados
  for (let k = 0, q = 0; k < 60 && q < 2; k++) {
    const b = v.mesh.userData.body, g = b.geometry;
    detalles(v, d);
    for (let i = 0; i < 400 && (bajando || i < 2); i++) await new Promise((r) => setTimeout(r, 0));
    detalles(v, d);
    q = b.geometry === g ? q + 1 : 0;
  }
}
// ---------- medidas ----------
const _t = new THREE.Triangle(), _p = new THREE.Vector3();
function tris(m) { // los triángulos de una malla, en el espacio de la carrocería
  m.updateMatrix();
  const g = m.geometry, P = g.attributes.position, n = g.index ? g.index.count : P.count, out = [];
  if (!g.attributes.position) return out;
  for (let i = 0; i + 2 < n; i += 3) out.push([0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(P, g.index ? g.index.getX(i + q) : i + q).applyMatrix4(m.matrix)));
  return out;
}
function dist(p, T, basta) { let d = Infinity; for (const t of T) { _t.set(t[0], t[1], t[2]); _t.closestPointToPoint(p, _p); d = Math.min(d, _p.distanceTo(p)); if (d <= basta) break; } return d; }
const unicos = (L) => [...new Map(L.map((p) => [`${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`, p])).values()];
const hechas = new Set(); // lo ya medido (muchos tipos comparten modelo)
const luz = (body, w) => body.children.find((c) => c.isMesh && c.material === (w === 'f' ? headMat : tailMat));
let medidas = 0, rotas = 0;
function revisa(v, donde, caja) {
  const body = v.mesh.userData.body, ud = body.userData, C = ud.covers || [], roto = ud.broken || { f: [], b: [] };
  for (const w of ['f', 'b']) {
    const lamp = luz(body, w), suyas = C.filter((c) => c.userData.which === w);
    if (!lamp) { if (suyas.length) mal(v.type, 'tapa sin faro', 1, donde); continue; }
    if (!roto[w][0] && !roto[w][1]) { if (suyas.length) mal(v.type, 'tapa en un faro sano', 1, donde); continue; }
    rotas++;
    const k = [lamp.geometry.uuid, roto[w].join(), ...suyas.map((c) => c.geometry.uuid + c.position.toArray().concat(c.scale.toArray()).map((q) => q.toFixed(3)))].join('|');
    if (hechas.has(k)) continue;
    hechas.add(k); medidas++;
    const L = tris(lamp), T = suyas.flatMap(tris), n = w === 'f' ? 'adelante' : 'atrás';
    let sale = 0, lejos = 0;
    for (const p of unicos(T.flat())) {
      sale = Math.max(sale, dist(p, L, FUERA * 0.5));
      lejos = Math.max(lejos, caja.distanceToPoint(p));
    }
    if (sale > FUERA) mal(v.type, `la tapa de ${n} se sale del faro`, sale, donde);
    if (lejos > 0.06) mal(v.type, `la tapa de ${n} queda fuera del carro`, lejos, donde);
    // cada pedazo del faro: tapado si es del lado roto, a la vista si es del sano
    // (el lado es el que tenía sin abollar: un golpe de costado empuja las luces del centro hacia el otro lado)
    const S = lamp.userData.shared, O = S ? tris({ geometry: S, matrix: lamp.matrix, updateMatrix() {} }) : L;
    let vivo = 0, tapado = 0;
    const centro = (t) => new THREE.Vector3().add(t[0]).add(t[1]).add(t[2]).divideScalar(3);
    const deRoto = (t) => roto[w][centro(t).z > 0 ? 1 : 0], R = L.filter((_, i) => deRoto(O[i]));
    L.forEach((t, i) => {
      const o = O[i], z = o.map((q) => q.z);
      if (Math.min(...z) < -0.02 && Math.max(...z) > 0.02) return; // cruza el centro: mitad y mitad
      if (Math.abs(centro(o).z) < 0.02) return; // justo en el corte
      const c = centro(t), d = T.length ? dist(c, T, FUERA * 0.5) : 9;
      if (deRoto(o)) vivo = Math.max(vivo, d);
      else if (d < 0.005 && dist(c, R, FUERA) > FUERA) tapado = 1; // si ahí mismo quedó empujada la luz rota, está bien
    });
    if (vivo > FUERA) mal(v.type, `el faro roto de ${n} queda a la vista`, vivo, donde);
    if (tapado) mal(v.type, `tapa el faro sano de ${n}`, tapado, donde);
  }
}
// ---------- los golpes ----------
// dónde (en medios largos y medios anchos), hacia dónde empuja y qué tan fuerte (m/s)
const GOLPES = [
  ['de frente, al medio', 1, 0, -1, 0, 30], ['de frente, a la izquierda', 1, -0.7, -1, 0, 14], ['de frente, a la derecha', 1, 0.7, -1, 0, 26],
  ['por atrás, al medio', -1, 0, 1, 0, 30], ['por atrás, a la izquierda', -1, -0.7, 1, 0, 26], ['por atrás, a la derecha', -1, 0.7, 1, 0, 14],
  ['de costado, adelante', 0.85, 1, 0, -1, 24], ['de costado, atrás', -0.85, -1, 0, 1, 24], ['de costado, al medio', 0, 1, 0, -1, 24],
];
function golpea(v, [, a, b, nx, nz, imp]) {
  v.damage = 0; v.willBurn = false; // que no se queme entre golpe y golpe
  const ch = Math.cos(v.heading), sh = Math.sin(v.heading), x = a * v.t.L / 2, z = b * v.t.W / 2;
  v.bump(imp, v.pos.x + x * ch - z * sh, v.pos.z + x * sh + z * ch, nx * ch - nz * sh, nx * sh + nz * ch);
  dmg.update(dt, [v], { vehicle: null, pos: { x: v.pos.x + 9, z: v.pos.z } });
}
const cajaDe = (v) => { // la carrocería y sus luces, sanas
  const b = v.mesh.userData.body, c = new THREE.Box3();
  for (const m of [b, luz(b, 'f'), luz(b, 'b')]) if (m) { const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); c.union(g.boundingBox); }
  return c;
};
const nuevo = (t) => { const v = new Vehicle(world, t, X, Z, 0.7); v.driver = null; return v; };
const suelta = (v, donde) => {
  dmg.release(v);
  const b = v.mesh.userData.body;
  if (b.userData.covers || b.children.some((c) => c.userData && c.userData.which)) mal(v.type, 'quedan tapas al arreglarlo', 1, donde);
  releaseCarMesh(v);
};
const pide = process.argv.slice(2), tipos = Object.keys(CAR_TYPES).filter((t) => !pide.length || pide.includes(t));
const VISTAS = [['cerca', 8], ['a media distancia', 50], ['lejos', 100]], sinLuz = [];
const t0 = Date.now();
for (const t of tipos) {
  let hubo = 0;
  for (const [vista, d] of VISTAS) {
    // cada golpe en uno sano, y después todos en el mismo
    let v = nuevo(t); await ponte(v, d);
    if (!v.mesh.userData.body) { suelta(v, vista); continue; }
    const caja = cajaDe(v), luces = ['f', 'b'].filter((w) => luz(v.mesh.userData.body, w)).length;
    hubo = Math.max(hubo, luces);
    for (const g of GOLPES) {
      golpea(v, g); revisa(v, `${g[0]}, ${vista}`, caja);
      if (g[0].startsWith('de frente') && luz(v.mesh.userData.body, 'f') && !(v.mesh.userData.body.userData.broken || { f: [] }).f.some(Boolean)) mal(t, 'un choque de frente no le rompe ningún faro', 1, vista);
      dmg.release(v); v.damage = 0;
    }
    for (const g of GOLPES) { golpea(v, g); revisa(v, `muchos golpes, ${vista}`, caja); }
    suelta(v, vista);
  }
  // chocado de lejos y visto de cerca después; y una partida guardada, con las luces rotas pero sin abolladuras
  let v = nuevo(t); await ponte(v, 100);
  if (v.mesh.userData.body) {
    golpea(v, GOLPES[0]); golpea(v, GOLPES[3]); await ponte(v, 8); golpea(v, GOLPES[8]); revisa(v, 'chocado de lejos y visto de cerca', cajaDe(v)); suelta(v, 'al acercarse');
    v = nuevo(t); dmg.restore(v, { damage: 0.3, broken: { f: [true, true], b: [true, false] }, dents: [] });
    await ponte(v, 8); dmg.update(dt, [v], { vehicle: null, pos: v.pos }); revisa(v, 'de una partida guardada', cajaDe(v)); suelta(v, 'partida guardada');
  }
  if (!hubo) sinLuz.push(t);
}
for (const [t, m] of fallas) for (const [q, a] of m) console.log(`FALLA ${t}: ${q}${a.cuanto !== 1 ? ` ${a.cuanto.toFixed(2)} m` : ''} (${a.donde})`);
console.log(`${tipos.length} tipos de vehículo, ${GOLPES.length} golpes a ${VISTAS.length} distancias; ${rotas} luces rotas, ${medidas} distintas medidas, en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (sinLuz.length) console.log('sin luces propias en la carrocería:', sinLuz.join(' '));
if (!pide.length && (tipos.length < 60 || medidas < 300)) { console.log('FALLA se revisaron muy pocos'); fallas.set('pocos', new Map()); }
console.log(fallas.size ? `=== ${fallas.size} de ${tipos.length} tipos con fallas` : '=== todo bien');
process.exit(fallas.size ? 1 : 0);
