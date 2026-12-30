// Prueba de las variantes de los siete peatones 3D (peatones3d.js reparte, peatonropa.js, peatonpiezas.js) sin navegador: que a cada persona
// le toque un cuerpo que va con su ropa, que no queden dos iguales lado a lado, que la gorra y la cartera vayan en su lugar, que a un niño
// no lo alcance ningún carro y que repartirlas cueste poco.
// node pipeline/smoke-variantes.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
const { Peatones3D, PEATONES3D, decodePeaton, ponPeaton } = await import('../src/peatones3d.js');
const { TELA, cuerpos, viste, parecidos, cambiaCamiseta } = await import('../src/peatonropa.js');
const { Crowd, randomLook, stepWalk } = await import('../src/crowd.js');
const { setGenteK, gente, LOW } = await import('../src/gente.js');
const { HEAD_Y } = await import('../src/pedbody.js');
const { addRoads } = await import('../src/graph.js');
const { Traffic } = await import('../src/traffic.js');

let fails = 0;
const check = (n, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${extra}`); };
await MeshoptDecoder.ready;
let kb = 0;
for (const id of Object.keys(PEATONES3D)) { const f = 'public/personajes3d/' + id; ponPeaton(id, decodePeaton(JSON.parse(fs.readFileSync(f + '.json', 'utf8')), PEATONES3D[id].est, id)); kb += fs.statSync(f + '-zonas.webp').size / 1024; }
check('las zonas de ropa pesan poco', kb < 260, Math.round(kb) + ' KB');

// ---------- la ropa ----------
{
  const HOMBRE = ['hincha-barcelona', 'hincha-emelec', 'hombre-afroecuatoriano', 'hombre-mayor-guayabera', 'calvo-guayabera', 'trabajador-cnel', 'joven-terno', 'nengoso'], cuenta = {}; let sin = 0, mal = 0, cruzado = 0, total = 0;
  for (const kind of ['man', 'woman', 'old', 'teen', 'kid']) for (let i = 0; i < 800; i++) {
    const L = randomLook(Math.random, { kind }), c = cuerpos(L); total++;
    if (!c.length) { sin++; continue; }
    for (const id of c) { const v = viste(L, id); if (v.length !== 16 || v.some((q, k) => !Number.isFinite(q) || (k < 7 && (q < (k === 4 ? -2 : -1) || q > 16777215)))) mal++; if (L.kind !== 'kid' && !!L.fem === HOMBRE.includes(id)) cruzado++; if ((L.kind === 'kid') !== (id === 'nino-7-anos')) cruzado++; }
    cuenta[c[0]] = (cuenta[c[0]] || 0) + 1;
  }
  check('a cada persona le toca un cuerpo que va con ella', !mal && !cruzado && sin / total < 0.1, `${total} personas, ${sin} se quedan con la figura de siempre, ${mal} con números malos, ${cruzado} con cuerpo ajeno · ${JSON.stringify(cuenta)}`);
}
// ---------- la gorra, la cartera, el celular ----------
{
  const esc = new THREE.Scene(), cr = new Crowd(esc, 8), P3 = new Peatones3D(esc, { cap: 8 }), v = new THREE.Vector3(), m = new THREE.Matrix4(); setGenteK(LOW);
  for (const id of Object.keys(PEATONES3D)) {
    const suya = TELA[id].lleva && !TELA[id].lleva.includes('cap'); // ya trae su sombrero, su visera o su peinado: la gorra de la multitud no se le encima
    const L = Object.assign(randomLook(Math.random, { kind: PEATONES3D[id].kind }), { hat: 'cap', dressed: true, stoop: 0 }), h = cr.add(L), st = {}; let peor = 0, n = 0;
    P3.viste(h, id, true);
    for (let i = 0; i < 60; i++) {
      stepWalk(st, 1.2, 1 / 30); cr.pose(h, i * 0.04, 0, 0, 0.4, st.swing, st.bob); P3.emite(); cr.flush(1 / 30);
      const cap = cr.parts.cap; if (cap.count !== 1) continue;
      cap.getMatrixAt(0, m); v.set(-0.008, HEAD_Y + 0.045, 0).applyMatrix4(m); n++;
      const E = h.m3.cuerpo.E, alto = (v.y - 0) / E.s; peor = Math.max(peor, Math.abs(alto - 1.75), Math.hypot(v.x - i * 0.04, v.z) / E.s);
    }
    if (suya) check(`${id}: sin otra gorra encima`, n === 0, n + ' cuadros'); else check(`${id}: la gorra va en la cabeza`, n === 60 && peor < 0.16, `se aparta ${(peor * 100).toFixed(1)} cm como mucho`);
    cr.remove(h); cr.flush(0);
  }
}
// ---------- la ciudad ----------
const roads = [];
for (let x = -660; x <= 660; x += 110) { const r = { t: 'residential', w: 8, n: 'Calle', p: [] }; for (let z = -330; z <= 330; z += 110) r.p.push(x, z); roads.push(r); }
for (let z = -330; z <= 330; z += 110) { const r = { t: 'secondary', w: 9, n: 'Avenida', p: [] }; for (let x = -660; x <= 660; x += 110) r.p.push(x, z); roads.push(r); }
addRoads('test', roads);
const world = { chunks: new Map(), blocked: () => false, collide: (p, r, o) => { o.hit = false; }, elev: null };
for (const low of [false, true]) {
  const q = low ? 'teléfono' : 'computadora', T = new Traffic(new THREE.Scene(), world, { cars: low ? 17 : 30, peds: low ? 26 : 50, park: 0, metroBuses: 0, lowSpec: low, daynight: { hour: 12 }, metro: [], metroRoutes: [] });
  const jug = { pos: { x: 0, z: 40 }, vehicle: null }, cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 1500); T.camara = cam;
  let cerca = 0, con = 0, iguales = 0, pares = 0, orden = 0, cerca3 = 0, ms = 0, veces = 0, cambio = 0, ninoCaido = 0; const antes = new Map(), real = T.p3d.reparte.bind(T.p3d);
  T.p3d.reparte = (...a) => { const t0 = performance.now(); real(...a); ms += performance.now() - t0; veces++; };
  for (let k = 0; k < 30 * 120; k++) {
    jug.pos.x = Math.sin(k / 1500) * 150; const yaw = Math.sin(k / 300) * 2;
    cam.position.set(jug.pos.x, 2, jug.pos.z); cam.lookAt(jug.pos.x + Math.cos(yaw) * 10, 1, jug.pos.z + Math.sin(yaw) * 10); cam.updateMatrixWorld();
    T.update(1 / 30, jug);
    const cr = T.crowd; for (let i = 0; i < cr.n; i++) if (cr.owners[i].i !== i || (i < cr.body.count) === !!cr.owners[i].m3) orden++;
    let c3 = 0; for (const g of T.p3d.grupos.values()) c3 += g.mallas[0].n; if (c3 > (low ? 11 : 24)) cerca3++;
    for (const p of T.peds) if (p.down > 0 && p.h.look.kind === 'kid') ninoCaido++;
    // a la vista y cerca, nadie cambia de cuerpo
    for (const p of T.peds) { const id = p.h.m3 ? p.h.m3.cuerpo.id : null, a = antes.get(p); const d = Math.hypot(p.pos.x - jug.pos.x, p.pos.z - jug.pos.z); if (a && a.id !== id && a.k === k - 1 && d < 25 && k > 400) { const s = Math.cos(Math.atan2(p.pos.z - jug.pos.z, p.pos.x - jug.pos.x) - yaw); if (s > 0.8) cambio++; } antes.set(p, { id, k }); }
    if (k % 30 || k < 300) continue;
    const l = T.peds.filter((p) => Math.hypot(p.pos.x - jug.pos.x, p.pos.z - jug.pos.z) < 40);
    cerca += l.length; con += l.filter((p) => p.h.m3).length;
    for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) { const a = l[i].h, b = l[j].h; if (!a.m3 || !b.m3 || Math.hypot(l[i].pos.x - l[j].pos.x, l[i].pos.z - l[j].pos.z) > 6) continue; pares++; if (a.m3.cuerpo.id === b.m3.cuerpo.id && parecidos(a.look.shirt, b.look.shirt) && !(a.look.team || b.look.team)) iguales++; }
  }
  check(`${q}: casi todos los que están cerca tienen su cuerpo 3D`, con / cerca > 0.8, `${con} de ${cerca}`);
  check(`${q}: no hay dos iguales lado a lado`, iguales / Math.max(1, pares) < 0.04, `${iguales} de ${pares} parejas de vecinos`);
  check(`${q}: nadie cambia de cuerpo a la vista`, cambio === 0, cambio + ' veces');
  check(`${q}: la multitud solo dibuja a quien no tiene cuerpo 3D`, !orden);
  check(`${q}: pocos con la versión detallada`, cerca3 < 60, `${cerca3} cuadros pasados`);
  check(`${q}: ningún niño en el piso`, !ninoCaido);
  check(`${q}: repartirlas cuesta poco`, ms / veces < 1, (ms / veces).toFixed(3) + ' ms, tres veces por segundo');
}
{ // la camiseta de al lado
  const L = randomLook(Math.random, { kind: 'man' }); Object.assign(L, { team: null, indig: false, fiesta: false, pat: 0, shirt: '#2d7dd2' }); const ok = cambiaCamiseta(L, ['#2d7dd2', '#e15554']);
  check('quien quedaría igual al de al lado se cambia la camiseta', ok && !parecidos(L.shirt, '#2d7dd2') && !parecidos(L.shirt, '#e15554'), L.shirt);
}
// ---------- quien maneja: guayabera en el taxi, y en los demás carros nunca ----------
{
  const { taxista, cualquiera, viste3d, TAXISTAS } = await import('../src/personaje.js');
  const world = { chunks: new Map(), blocked: () => false, collide: (p, r, o) => { o.hit = false; }, elev: null };
  for (const lowSpec of [false, true]) {
    const T = new Traffic(new THREE.Scene(), world, { cars: 0, peds: 0, park: 0, metroBuses: 0, lowSpec, daynight: { hour: 12 }, metro: [], metroRoutes: [] });
    let mal = 0, sin = 0, ninos = 0; const quien = new Set(), tx = new Set();
    for (let i = 0; i < 700; i++) {
      const taxi = i % 7 === 0, h = taxi ? taxista(T, 0, 0) : cualquiera(T, 0, 0, { guayabera: false });
      T.crowd.pose(h, 0, 0, 0, 0, 0, 0); viste3d(T, h, 0, 0);
      const id = h.m3 && h.m3.cuerpo.id;
      if (!id) sin++; else { (taxi ? tx : quien).add(id); if (taxi !== TAXISTAS.includes(id)) mal++; }
      if (h.look.kind === 'kid' || h.look.acc === 'umbrella') ninos++;
      T.crowd.remove(h);
    }
    check(`${lowSpec ? 'teléfono' : 'computadora'}: la guayabera, solo en los taxistas; en los demás carros, de todo menos niños ni paraguas abiertos`, !mal && !ninos && sin < 30 && quien.size > 6 && tx.size === 2, JSON.stringify({ mal, sin, ninos, taxis: tx.size, demas: quien.size }));
  }
}
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
