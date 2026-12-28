// Prueba de los peatones con modelo 3D (peatones3d.js) sin navegador: que pesen poco, que caminando, corriendo, peleando y en el piso no
// se rompan, hundan ni floten; que la mujer y el niño anden siempre juntos y de la mano (al voltear, en la vereda, al esquivar); que
// ningún carro los alcance; y que en una ciudad de prueba con el tráfico de verdad salgan donde les toca y no se acumulen.
// node pipeline/smoke-peatones.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
const { Peatones3D, PEATONES3D, ANCHO, decodePeaton, ponPeaton, elige } = await import('../src/peatones3d.js');
const { palma } = await import('../src/peatonpose.js');
const { Crowd, randomLook, stepWalk } = await import('../src/crowd.js');
const { FightLayer } = await import('../src/fightanim.js');
const { setGenteK, gente, LOW } = await import('../src/gente.js');
const { heightAt } = await import('../src/terrain.js');
const { addRoads } = await import('../src/graph.js');
const { Traffic } = await import('../src/traffic.js');
const { adminPrefs } = await import('../src/adminprefs.js');

let fails = 0;
const check = (n, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${extra}`); };
await MeshoptDecoder.ready;
const M = {}, ids = Object.keys(PEATONES3D); let kb = 0;
for (const id of ids) {
  const f = 'public/personajes3d/' + id, j = JSON.parse(fs.readFileSync(f + '.json', 'utf8')), k = (fs.statSync(f + '.json').size + fs.statSync(f + '.webp').size) / 1024; kb += k;
  M[id] = decodePeaton(j, PEATONES3D[id].est, id); ponPeaton(id, M[id]);
  const w = M[id].attrs.aPe.array, h = M[id].attrs.aHu.array; let mal = 0;
  for (let i = 0; i < w.length; i += 4) if (w[i] + w[i + 1] + w[i + 2] + w[i + 3] !== 255 || Math.max(h[i], h[i + 1], h[i + 2], h[i + 3]) > 13) mal++;
  check(`${id}: liviano y completo`, k < 300 && j.ni / 3 <= 6000 && j.ni2 / 3 <= 1700 && !mal && Math.max(...M[id].lejos.array) < j.nv, `${Math.round(k)} KB, ${j.ni / 3} triángulos de cerca y ${j.ni2 / 3} de lejos`);
}
check('los dieciséis juntos pesan menos de 3,5 MB', kb < 3500, Math.round(kb) + ' KB');

// ---------- las posturas, punto por punto ----------
const esc = new THREE.Scene();
let cr = new Crowd(esc, 8), P3 = new Peatones3D(esc, { cap: 8 });
const DT = 1 / 30, NBF = ANCHO * 4; // por persona: sus huesos y su ropa
const mide = (c, D = P3.data, piso = c.E.p[1]) => { // la piel de una persona, con los huesos que se le suben a la tarjeta
  const A = c.m.attrs, p0 = A.position.array, n = p0.length / 3, hu = A.aHu.array, pe = A.aPe.array, o = c.fila * NBF, p = new Float32Array(n * 3), s = c.E.s, idx = c.m.cerca.array;
  let lo = Infinity, hi = -Infinity, nan = 0, largo = 0, donde = '';
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) { const w = pe[i * 4 + k] / 255, e = o + hu[i * 4 + k] * 12; if (w) for (let a = 0; a < 3; a++) p[i * 3 + a] += w * (D[e + a * 4] * p0[i * 3] + D[e + a * 4 + 1] * p0[i * 3 + 1] + D[e + a * 4 + 2] * p0[i * 3 + 2] + D[e + a * 4 + 3]); }
    const y = p[i * 3 + 1] - piso; if (!Number.isFinite(p[i * 3] + y + p[i * 3 + 2])) nan++; lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  const l = (q, i, k, e) => Math.hypot(q[i * 3] - q[k * 3], q[i * 3 + 1] - q[k * 3 + 1], q[i * 3 + 2] - q[k * 3 + 2]) / e;
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const i = idx[t + e], k = idx[t + (e + 1) % 3], d = l(p, i, k, s) - l(p0, i, k, 1); if (d > largo) { largo = d; donde = [i, k].map((v) => `${p0[v * 3].toFixed(2)},${p0[v * 3 + 1].toFixed(2)},${p0[v * 3 + 2].toFixed(2)}[${[0, 1, 2, 3].filter((n) => pe[v * 4 + n]).map((n) => hu[v * 4 + n] + ':' + pe[v * 4 + n]).join(' ')}]`).join(' – '); } }
  return { lo, hi, nan, largo, donde };
};
const nuevo = () => ({ lo: Infinity, flota: -Infinity, hi: 0, largo: 0, nan: 0 });
const anota = (r, m) => { r.lo = Math.min(r.lo, m.lo); r.flota = Math.max(r.flota, m.lo); r.hi = Math.max(r.hi, m.hi); if (m.largo > r.largo) { r.largo = m.largo; r.donde = m.donde; } r.nan += m.nan; };
const ver = (r) => `del piso ${(r.lo * 100).toFixed(1)} a ${(r.flota * 100).toFixed(1)} cm, estira ${(r.largo * 100).toFixed(1)} cm, alto ${r.hi.toFixed(2)} m${r.largo > 0.2 ? ' · ' + r.donde : ''}`;
setGenteK(LOW);
for (const id of ids) {
  const h = cr.add(Object.assign(randomLook(Math.random, { kind: PEATONES3D[id].kind }), { dressed: true, seed: 0.5 })); P3.viste(h, id);
  const c = h.m3.cuerpo, st = { phase: 0 }, r = nuevo(), q = nuevo(), lay = (h.fx = new FightLayer()); let x = 0;
  const cuadro = (v, R, fall = 0) => { cr.flush(DT); x += v * DT; if (v) stepWalk(st, v, DT); else st.swing = st.bob = 0; lay.update(DT); cr.pose(h, x, 0, 0, 0, st.swing, st.bob, fall); P3.emite(); if (R) anota(R, mide(c, P3.data, 0)); };
  for (let i = 0; i < 40; i++) cuadro(0, i % 8 ? null : r);
  for (let i = 0; i < 60; i++) cuadro(PEATONES3D[id].paso || 1.1, i % 4 ? null : r);
  for (let i = 0; i < 60; i++) cuadro(4.4, i % 4 ? null : r);
  check(`${id}: parado, caminando y corriendo`, !r.nan && r.lo > -0.05 && r.flota < 0.05 && r.largo < (id === 'senora-vestido' ? 0.24 : 0.2) && Math.abs(r.hi - PEATONES3D_ALTO(id)) < 0.09, ver(r));
  if (PEATONES3D[id].par || PEATONES3D[id].con) { cr.remove(h); continue; } // a ellos nadie los golpea ni se caen
  for (const [k, n] of [['ready', 12], ['punchR', 16], ['hitHigh', 16], ['fall', 40], ['getUp', 40]]) { lay.play(k, { fade: 0.1 }); for (let i = 0; i < n; i++) cuadro(0, i % 4 ? null : q); }
  lay.cut(); for (let i = 0; i < 12; i++) cuadro(0, i % 4 ? null : q, 1); // atropellado
  check(`${id}: golpeado, en el piso y levantándose`, !q.nan && q.lo > -0.08 && q.flota < 0.1 && q.largo < 0.35, ver(q));
  cr.remove(h);
}
function PEATONES3D_ALTO(id) { return M[id].mide; }
check('al irse, cada uno deja libre su lugar', P3.gente.length === 0 && P3.libres.length === 8 && cr.n === 0);

// ---------- de la mano ----------
const mundo = { blocked: () => false, pisoY: null };
const junta = () => { const c = P3.gente.find((q) => q.nino), a = palma(c.E, c.m.d, c.lado), b = palma(c.nino.E, c.nino.m.d, -c.lado); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
for (const k of [LOW, 1]) for (const lado of [1, -1]) {
  setGenteK(k);
  const par = P3.formaPareja(cr, lado), p = { pos: { x: 0, z: 0 }, heading: 0, h: par.h, nino: par.nino, phase: 0 }, r = nuevo(), rn = nuevo(); let peor = 0;
  const y0 = heightAt(0, 0), alto = (x) => (((x % 4) + 4) % 4 < 2 ? 0.17 : 0); // baja y sube de la vereda a cada rato
  mundo.pisoY = (x) => alto(x);
  for (let i = 0; i < 900; i++) {
    const v = i < 60 ? 0 : i < 600 ? 1.1 : 4.4; cr.flush(DT);
    p.heading += (i > 150 && i < 600 ? Math.sin(i / 40) * 2.8 : 0) * DT;
    p.pos.x += Math.cos(p.heading) * v * DT; p.pos.z += Math.sin(p.heading) * v * DT;
    if (v) stepWalk(p, v, DT); else p.swing = p.bob = 0;
    cr.pose(p.h, p.pos.x, heightAt(p.pos.x, p.pos.z) + alto(p.pos.x), p.pos.z, p.heading, p.swing, p.bob); P3.ponNino(p, cr, mundo); P3.emite();
    peor = Math.max(peor, junta() / (k / LOW));
    if (i % 12 === 0) { anota(r, mide(p.h.m3.cuerpo)); anota(rn, mide(p.nino.h.m3.cuerpo)); }
  }
  void y0;
  check(`de la mano, ${k === 1 ? 'vista de arriba' : 'vista baja'}, niño a la ${lado > 0 ? 'derecha' : 'izquierda'}`, peor < 0.06 && !r.nan && !rn.nan && r.largo < 0.2 && rn.largo < 0.2, `separación máxima de las palmas ${(peor * 100).toFixed(1)} cm; ella ${ver(r)}; él ${ver(rn)}`);
  cr.remove(p.h);
}
check('si se va la mujer se va también el niño', cr.n === 0 && P3.gente.length === 0 && P3.libres.length === 8);

// ---------- carros contra ellos, de todos lados ----------
{
  setGenteK(LOW); mundo.pisoY = null; const T = { vehicles: [] }; let toques = 0, casos = 0, salto = 0, sep = 0;
  for (const vs of [5, 9, 16, 28, 40]) for (let g = 0; g < 12; g++) for (const desvio of [-1.5, 0, 0.8]) for (const deRepente of [0, 1]) {
    casos++;
    const par = P3.formaPareja(cr, g % 2 ? 1 : -1), p = { pos: { x: 0, z: 0 }, heading: 0, h: par.h, nino: par.nino, phase: 0 }; P3.ponNino(p, cr, mundo);
    const a = (g / 12) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a), d0 = deRepente ? Math.max(5.5, vs * 0.45) : vs * 3, v = { pos: { x: -ux * d0 - uz * desvio, z: -uz * d0 + ux * desvio }, vel: { x: ux * vs, z: uz * vs }, absSpeed: vs, heading: a, t: { L: 4.6, W: 1.9 } };
    T.vehicles = [v];
    for (let i = 0; i < (d0 / vs + 0.8) * 60; i++) {
      v.pos.x += v.vel.x / 60; v.pos.z += v.vel.z / 60;
      const q = P3.esquiva(p, T.vehicles, mundo); let mx = 1.1, mz = 0;
      if (q) { mx = q.x * q.v; mz = q.z * q.v; salto = Math.max(salto, q.v); }
      p.pos.x += mx / 60; p.pos.z += mz / 60; stepWalk(p, Math.hypot(mx, mz), 1 / 60);
      cr.flush(1 / 60); cr.pose(p.h, p.pos.x, 0, p.pos.z, p.heading, p.swing, p.bob); P3.ponNino(p, cr, mundo); P3.emite(); sep = Math.max(sep, junta());
      for (const b of [p.pos, p.nino]) { const ox = b.x - v.pos.x, oz = b.z - v.pos.z; if (Math.abs(ox * ux + oz * uz) < v.t.L / 2 + 0.2 && Math.abs(oz * ux - ox * uz) < v.t.W / 2 + 0.2) { toques++; break; } }
    }
    cr.remove(p.h);
  }
  check('ningún carro los alcanza, ni de repente', toques === 0, `${casos} casos, ${toques} toques, lo más rápido que se quitan ${salto.toFixed(1)} m/s; manos a ${(sep * 100).toFixed(1)} cm`);
}

// ---------- la calle, con el tráfico de verdad ----------
{
  const roads = [];
  for (let x = -660; x <= 660; x += 110) { const r = { t: 'residential', w: 8, n: 'Calle', p: [] }; for (let z = -330; z <= 330; z += 110) r.p.push(x, z); roads.push(r); }
  for (let z = -330; z <= 330; z += 110) { const r = { t: 'secondary', w: 9, n: 'Avenida', p: [] }; for (let x = -660; x <= 660; x += 110) r.p.push(x, z); roads.push(r); }
  addRoads('test', roads);
  const world = { chunks: new Map(), blocked: () => false, collide: (p, r, o) => { o.hit = false; }, elev: null };
  for (const low of [false, true]) {
    const T = new Traffic(new THREE.Scene(), world, { cars: low ? 17 : 30, peds: low ? 26 : 50, park: 0, metroBuses: 0, lowSpec: low, daynight: { hour: 12 }, metro: [], metroRoutes: [] });
    const jug = { pos: { x: 0, z: 40 }, vehicle: null }, cam = new THREE.PerspectiveCamera(42, 16 / 9, 1, 1500);
    T.camara = cam; const visto = new Map(); let conPar = 0, cuadros = 0, solo = 0, caido = 0, lejos = 0, exceso = 0, iguales = 0, mal = 0, manos = 0, ms = 0, malos = 0;
    for (let k = 0; k < 30 * 150; k++) {
      jug.pos.x = Math.sin(k / 1500) * 150;
      cam.position.set(jug.pos.x, 40, jug.pos.z + 20); cam.lookAt(jug.pos.x, 0, jug.pos.z); cam.updateMatrixWorld();
      T.update(DT, jug); cuadros++;
      const t0 = performance.now(); T.p3d.emite(cam); ms += performance.now() - t0;
      const n = {}; let par = 0;
      for (const p of T.peds) {
        const id = p.h.id3; if (id) n[id] = (n[id] || 0) + 1;
        if (p.nino) { par++; if (p.down > 0 || p.fi) caido++; if (p.nino.h.i < 0 || p.nino.h.look.kind !== 'kid') solo++; const c = p.h.m3.cuerpo; if (c.unido === false && c.listo) { const d = Math.hypot(p.nino.x - p.pos.x, p.nino.z - p.pos.z) / (gente.k / LOW); if (d > 0.75) lejos++; } if (!Number.isFinite(p.nino.x + p.pos.x)) mal++; }
        else if (id === 'mujer-curvilinea') solo++;
      }
      for (const c of T.p3d.gente) if (c.id === 'nino-7-anos' && !c.variante && !c.de) solo++; // (los demás niños llevan el mismo cuerpo, con otra ropa)
      if (par) conPar++;
      for (const id in n) { visto.set(id, Math.max(visto.get(id) || 0, n[id])); if (n[id] > PEATONES3D[id].max[low ? 1 : 0]) exceso++; }
      if (T.p3d.gente.length > T.p3d.cap) exceso++;
      let filas = 0; for (const g of T.p3d.grupos.values()) for (const l of g.mallas) filas += l.n; if (filas > T.p3d.gente.length) malos++;
    }
    const q = low ? 'teléfono' : 'computadora';
    check(`${q}: la mujer y el niño salen, siempre juntos y nunca caídos`, conPar > cuadros * 0.5 && !solo && !caido && !lejos && !mal, `${Math.round((conPar / cuadros) * 100)} % del tiempo hay una pareja cerca; solos ${solo}, caídos ${caido}, separados ${lejos}`);
    check(`${q}: no se acumulan`, !exceso && !malos, JSON.stringify(Object.fromEntries(visto)));
    check(`${q}: subir los huesos cuesta poco`, ms / cuadros < 1.2, (ms / cuadros).toFixed(3) + ' ms por cuadro');
    // apagados en el panel, no salen
    if (low) { for (const id of ids) adminPrefs.set('p3d:' + id, false); for (const p of [...T.peds]) T.crowd.remove(p.h); T.peds.length = 0; for (let k = 0; k < 900; k++) T.update(DT, jug); check('apagados en el panel de administración, no sale ninguno', T.p3d.gente.length === 0 && T.peds.length > 5); for (const id of ids) adminPrefs.set('p3d:' + id, true); }
    void manos; void iguales;
  }
}
// ---------- a quién le toca cada modelo ----------
{
  const L = (o) => ({ kind: 'man', fem: false, pat: 0, ...o }), si = () => 0;
  check('cada hincha con su camiseta', elige(L({ pat: 2 }), si) === 'hincha-barcelona' && elige(L({ pat: 1 }), si) === 'hincha-emelec');
  check('la guayabera, en el señor mayor; el vestido, en la señora', elige(L({ kind: 'old', pat: 4 }), () => 0.99) === 'hombre-mayor-guayabera' && elige(L({ kind: 'woman', fem: true, skirt: '#fff' }), si) === 'senora-vestido');
  const F = (o) => L({ kind: 'woman', fem: true, ...o });
  check('los nueve de después, donde les toca', elige(L({ oficio: 'cnel' }), si) === 'trabajador-cnel' && elige(L({ pat: 5 }), si) === 'joven-terno' && elige(L({ pat: 4 }), si) === 'calvo-guayabera' && elige(L({ hat: 'cap' }), si) === 'nengoso' && elige(F({ indig: true, longSkirt: true }), si) === 'indigena-anaco' && elige(F({ slim: true }), si) === 'mujer-atletica' && elige(F({}), () => 0.3) === 'mujer-trenzas' && elige(F({ kind: 'old' }), () => 0.3) === 'senora-cartera');
  check('el uniforme de CNEL y la vendedora no salen en cualquiera', !elige(L({ oficio: 'jugos' }), si) && elige(L({}), si) !== 'trabajador-cnel');
  check('ni niños ni jóvenes ni quien va con ropa tradicional cambian', !elige(L({ kind: 'kid' }), si) && !elige(L({ kind: 'teen' }), si) && !elige(L({ kind: 'woman', fem: true, indig: true }), si));
}
console.log(fails ? `${fails} fallas` : 'todo bien');
process.exit(fails ? 1 : 0);
