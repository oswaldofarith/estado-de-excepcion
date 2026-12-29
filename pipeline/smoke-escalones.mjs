// Los escalones y andenes de la Metrovía (Node con three, sin navegador), en todas las paradas:
// 1) los pies quedan sobre lo dibujado: se compara la altura a la que anda el protagonista (y la gente) con los triángulos de
//    cada estación armada, y con la de antes (la del terreno), para contar cuántas tenían la falla y cuántas quedan;
// 2) se sube, se recorre el andén y se baja, caminando y corriendo, sin trabarse y sin saltos;
// 3) a los carros los paran las mismas paredes de siempre, y una estación apagada en el panel no deja un piso invisible.
// node pipeline/smoke-escalones.mjs
import fs from 'node:fs';

// lo que otros módulos dibujan en un canvas al cargarse, sin navegador
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};

const THREE = await import('three');

const D = new URL('../public/data/', import.meta.url);
globalThis.fetch = async (u) => { const p = new URL(String(u).split('/').pop(), D); const b = fs.readFileSync(p); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { loadTerrain, heightAt } = await import('../src/terrain.js');
if (!(await loadTerrain(''))) throw new Error('sin relieve');
const { Metrovia } = await import('../src/metrovia.js');
const { World } = await import('../src/world.js');
const { pisoPie, pisoGente, groundY } = await import('../src/suelo.js');
const A = await import('../src/anden.js');
const { adminPrefs } = await import('../src/adminprefs.js');

let fails = 0;
const check = (n, ok, x = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const cm = (v) => (v * 100).toFixed(1) + ' cm';
const mundo = () => Object.assign(Object.create(World.prototype), { C: 200, chunks: new Map(), waterSegs: new Map(), carSegs: new Map(), footSegs: new Map(), treeClear: [], bounds: { minX: -1e6, maxX: 1e6, minZ: -1e6, maxZ: 1e6 } });
const S = JSON.parse(fs.readFileSync(new URL('metroroutes.json', D))).stations;
const w = mundo(), sites = [];
const north = {
  lm: { info: [], pos: {} }, world: w, places: { metro: S }, sites,
  site: (key, x, z, r, build) => sites.push({ key, x, z, r, build }),
  solid(ring) { for (let i = 0; i < ring.length; i += 2) { const j = (i + 2) % ring.length; w.addSeg(w.waterSegs, ring[i], ring[i + 1], ring[j], ring[j + 1]); } },
  mesh: (b, m) => new THREE.Mesh(b.build(), m),
};
const M = new Metrovia(north, { sign: () => new THREE.Object3D(), put: (o) => o, ccw: (r) => r });
const en = (s, u, v) => { const c = Math.cos(s.a), n = Math.sin(s.a); return [s.x + u * c - v * n, s.z + u * n + v * c]; };

// ------------------------------------------------------------------ 1) los pies contra lo dibujado
// lo dibujado de una estación: sus triángulos que miran hacia arriba y se pisan (nada de techos, bancas ni pasamanos)
// (alto: hasta qué altura se mira en cada tramo; en una cuesta, la rampa o la escalera de atrás pasan del andén)
function dibujo(g) {
  const T = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.position || (o.material && o.material.transparent)) return;
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, V = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < n; i += 3) {
      V.forEach((q, k) => q.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
      const [a, b, c] = V, ux = b.x - a.x, uz = b.z - a.z, vx = c.x - a.x, vz = c.z - a.z, d = uz * vx - ux * vz;
      if (d < 1e-4) continue;
      T.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, Math.max(a.y, b.y, c.y)]);
    }
  });
  return (x, z, alto) => {
    let best = -Infinity;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz, my] of T) {
      if (my > alto) continue;
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), l = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, m = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (l < 0 || m < 0 || l + m > 1) continue;
      best = Math.max(best, l * ay + m * by + (1 - l - m) * cy);
    }
    return best;
  };
}
const tipo = (s) => (s.k === 't' ? 'terminal' : s.k === 'p' ? 'parada a nivel de la calle' : A.esAeropuerto(s) ? 'Aeropuerto' : 'estación elevada');
const R = {};
let malas = [], alcance = 0;
for (const [i, s] of S.entries()) {
  if (s.nm) continue; // los andenes de la terminal 25 de Julio son de sur2.js: abajo
  const o = sites.find((q) => q.key === 'metro' + i), dn = A.desnivel(s, heightAt), g = o.build(), y = heightAt(s.x, s.z), baja = A.esBaja(s);
  const H = dibujo(g), r = (R[tipo(s)] ??= { n: 0, antes: 0, ahora: 0, hondo: 0, peor: 0, gente: 0 });
  r.n++;
  let antes = 0, ahora = 0, gente = 0;
  const L = s.l / 2, W = s.w / 2, pts = []; let donde = '';
  const lista = baja ? [-L + 0.3, -3.1, 0.2, L - 0.3].map((u) => [u, 0]) : [];
  if (!baja) {
    const N = A.pasosRampa(A.desnivel(s, heightAt).pie), E = A.escaleraDe(s);
    for (let k = 0; k < N; k++) for (const v of [-0.8, 0, 0.7]) for (const t of [0.12, 0.5, 0.88]) lista.push([-L - A.RAMPA + ((k + t) * A.RAMPA) / N, v]);
    for (let k = 0; k < E.n; k++) for (const v of [-0.6, 0.5]) lista.push([L + (E.l / E.n) * (k + 0.5), v]);
    for (const u of [-L + 0.4, -L + 3, 1, L - 0.5]) for (const v of [-W + 0.35, 0, W - 0.35]) lista.push([u, v]);
  }
  for (const [u, v] of lista) {
    const [x, z] = en(s, u, v), h = Math.max(H(x, z, y + Math.max(A.deckH(s), u < -L ? dn.pie : u > L ? dn.atras : 0) + 0.12), heightAt(x, z));
    if (!(h > -1e5)) { check(`${s.n}: hay piso dibujado en (${u}, ${v})`, false); break; }
    antes = Math.max(antes, h - groundY(x, z)); // donde andaba antes: el terreno (sin estaciones)
    const e = Math.abs(h - pisoPie(x, z, undefined, true)); if (e > ahora) { ahora = e; donde = `(${u.toFixed(1)}, ${v.toFixed(1)})`; }
    gente = Math.max(gente, Math.abs(h - Math.max(pisoGente(x, z, y + A.deckH(s) + 0.04, true), heightAt(x, z))));
    pts.push(h);
  }
  if (antes > 0.05) r.antes++;
  if (ahora > 0.03) { r.ahora++; malas.push(`${s.n} ${cm(ahora)} en ${donde}`); }
  r.hondo = Math.max(r.hondo, antes); r.peor = Math.max(r.peor, ahora); r.gente = Math.max(r.gente, gente);
}
for (const [t, r] of Object.entries(R)) check(`${t}: ${r.n}`, r.ahora === 0 && r.gente < 0.03, `con la falla antes ${r.antes} (hasta ${cm(r.hondo)} de hundido), ahora ${r.ahora} (error máximo ${cm(r.peor)}; la gente ${cm(r.gente)})`);
if (malas.length) console.log('   ', malas.slice(0, 12).join(' · '));

// ------------------------------------------------------------------ 2) subir, recorrer y bajar
// camina hacia cada punto como quien maneja al personaje: rumbo directo, y el choque lo desliza
function camina(s, ruta, v, dt, W = w) {
  const p = { x: 0, z: 0 }; [p.x, p.z] = en(s, ...ruta[0]);
  let y = pisoPie(p.x, p.z, undefined, true), t = 0, salto = 0, vis = y, bajo = 0;
  for (const q of ruta.slice(1)) {
    const [tx, tz] = en(s, ...q), d0 = Math.hypot(tx - p.x, tz - p.z), t1 = t + d0 / v * 1.6 + 1;
    while (Math.hypot(tx - p.x, tz - p.z) > 0.35) {
      const a = Math.atan2(tz - p.z, tx - p.x);
      p.x += Math.cos(a) * v * dt; p.z += Math.sin(a) * v * dt;
      W.collide(p, 0.45, undefined, true);
      const n = pisoPie(p.x, p.z, vis, true);
      salto = Math.max(salto, Math.abs(n - y)); y = n;
      const v0 = vis; vis = Math.abs(n - vis) < 1.5 ? vis + (n - vis) * Math.min(1, dt * 18) : n;
      bajo = Math.max(bajo, Math.abs(vis - v0));
      if ((t += dt) > t1) return { ok: false, en: q, t, salto, bajo };
    }
  }
  return { ok: true, t, salto, bajo };
}
{
  let n = 0, mal = [], salto = 0, cuadro = 0;
  for (const s of S) {
    if (s.nm || A.esBaja(s) || !s.s) continue;
    const L = s.l / 2, vt = s.w < 3.9 ? -0.05 : -0.025, lado = s.w / 2 - 0.7;
    // la boca, entre los torniquetes, por un costado de las bancas hasta el fondo y de regreso; en el Aeropuerto, sale por la escalera
    const va = [[-L - 8.6, 0], [-L - 0.6, 0], [-L + 0.6, vt], [-L + 4.4, vt], [-L + 6, lado], [L - 1, lado]];
    const rutas = [[...va, ...va.slice(0, -1).reverse()]];
    if (A.esAeropuerto(s)) rutas.push([...va, [L - 0.7, 0], [L + 4, 0]], [[L + 4, 0], [L - 0.7, 0], [L - 1, lado]]);
    for (const ruta of rutas) for (const [como, v] of [['caminando', 3.2], ['corriendo', 8.5], ['corriendo en la vista baja', 5.4]]) for (const dt of [1 / 60, 1 / 25]) {
      const r = camina(s, ruta, v, dt); n++;
      salto = Math.max(salto, r.salto); if (dt < 0.02) cuadro = Math.max(cuadro, r.bajo);
      if (!r.ok) mal.push(`${s.n} (${s.w} m) ${como}: se traba yendo a ${r.en}`);
    }
  }
  check('sube, recorre el andén y baja sin trabarse', n > 500 && !mal.length, `${n} recorridos, ${mal.length} con problemas ${mal.slice(0, 8).join(' | ')}`);
  // y sin apuntar bien: quien camina derecho hacia la salida, pegado a cualquiera de los lados, la encuentra
  let sale = 0, m = 0; const pega = [];
  for (const s of S) {
    if (s.nm || A.esBaja(s) || !s.s) continue;
    const L = s.l / 2, W = s.w / 2;
    for (const lado of A.esAeropuerto(s) ? [-1, 1] : [-1]) for (let v0 = -W + 0.5; v0 <= W - 0.5; v0 += 0.23) for (const g of [-0.12, 0, 0.12]) {
      const p = {}; [p.x, p.z] = en(s, lado * (L - 5), v0); const a = s.a + (lado < 0 ? Math.PI : 0) + g; m++;
      let u = 0;
      for (let k = 0; k < 60 * 9 && Math.abs(u) < L + 0.6; k++) { p.x += Math.cos(a) * 3.2 / 60; p.z += Math.sin(a) * 3.2 / 60; w.collide(p, 0.45, undefined, true); u = (p.x - s.x) * Math.cos(s.a) + (p.z - s.z) * Math.sin(s.a); }
      if (Math.abs(u) >= L + 0.6) sale++; else pega.push(`${s.n} v ${v0.toFixed(2)} giro ${g}`);
    }
  }
  check('saliendo derecho, pegado a un lado, no se queda trabado en la esquina', sale > m * 0.98, `${sale} de ${m} ${pega.slice(0, 6).join(' | ')}`);
  check('cada escalón es de los que se suben de un paso', salto < 0.26, `el más alto ${cm(salto)}`);
  check('el cuerpo (y la cámara, que va con él) sube parejo', cuadro < 0.09, `lo más que cambia en un cuadro: ${cm(cuadro)}`);
}
// las barandas y las paredes: en el andén no se cae ni se sale por el costado, y del lado de la calle no se trepa
{
  let mal = 0, n = 0;
  for (const s of S) {
    if (s.nm || !s.s || A.esBaja(s)) continue;
    const L = s.l / 2, W = s.w / 2;
    for (const [u, v0, v1] of [[-L - 3.5, 0, 5], [-L - 3.5, 4, -4], [-L - 5.5, -4, 4], [2, W - 0.8, W + 3], [2, W + 3, 0], [-L + 9, -W - 3, 0]]) {
      const p = {}; [p.x, p.z] = en(s, u, v0); n++;
      const [tx, tz] = en(s, u, v1), a = Math.atan2(tz - p.z, tx - p.x);
      for (let k = 0; k < 120; k++) { p.x += Math.cos(a) * 0.1; p.z += Math.sin(a) * 0.1; w.collide(p, 0.45, undefined, true); }
      const c = Math.cos(s.a), m = Math.sin(s.a), v = -(p.x - s.x) * m + (p.z - s.z) * c;
      const lim = u < -L ? 1.1 : W, dentro = Math.abs(v0) < lim;
      if (Math.abs(v) < lim !== dentro) mal++;
    }
  }
  check('no se atraviesan barandas ni paredes', !mal, `${n} intentos, ${mal} pasaron`);
}

// ------------------------------------------------------------------ 3) los carros, como siempre
{
  const viejo = mundo();
  for (const s of S) if (s.s) { const L = s.l / 2, W = s.w / 2, q = [en(s, -L, -W), en(s, L, -W), en(s, L, W), en(s, -L, W)]; q.forEach((a, k) => viejo.addSeg(viejo.waterSegs, ...a, ...q[(k + 1) % 4])); }
  let n = 0, dif = 0, topa = 0, otro = 0, seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const s of S) for (let k = 0; k < 400; k++) {
    const [x, z] = en(s, (rnd() - 0.5) * (s.l + 20), (rnd() - 0.5) * (s.w + 8)), r = 0.9 + rnd() * 0.4;
    const a = { x, z }, b = { x, z }, oa = viejo.collide(a, r), ob = w.collide(b, r);
    n++; if (oa.hit) topa++; if (oa.hit !== ob.hit) otro++;
    if (Math.hypot(a.x - b.x, a.z - b.z) > 0.02) dif++;
  }
  check('los carros topan con las mismas paredes que antes', topa > 5000 && !otro && dif < n * 0.012, `${n} pruebas, ${topa} con choque, ${otro} que choquen donde antes no (o al revés), ${dif} que resbalan unos centímetros distinto en una esquina`);
}
{
  const i = S.findIndex((s) => s.n === 'La Playita'), s = S[i], [x, z] = en(s, -s.l / 2 - 1.5, 0), g = heightAt(x, z);
  const antes = pisoPie(x, z, undefined, true) - g, off = adminPrefs.isOff;
  adminPrefs.isOff = (k) => k === 'site:metro' + i || off.call(adminPrefs, k);
  const apagada = pisoPie(x, z, undefined, true) - g;
  adminPrefs.isOff = off;
  check('apagada en el panel, no queda un escalón invisible', antes > 0.5 && Math.abs(apagada) < 0.01, `encendida ${cm(antes)}, apagada ${cm(apagada)}`);
  const pie = pisoPie(x, z, g - 0.05); // un pie que tantea desde la calle no salta al sexto escalón
  check('un pie no sube de golpe a lo que le queda alto', Math.abs(pie - g) < 0.01, cm(pie - g));
  check('los carros no suben al andén', Math.abs(groundY(x, z) - g) < 0.01);
  const P = [{ visible: true }]; sites.find((q) => q.key === 'metro' + i).obj = { userData: { techo: P } };
  M.destapa('metro' + i); const sin = P[0].visible; M.destapa(null);
  check('el techo se quita con el personaje adentro y vuelve al salir', sin === false && P[0].visible === true);
}
// ------------------------------------------------------------------ la terminal 25 de Julio
{
  const base = JSON.parse(fs.readFileSync(new URL('places.json', D)));
  const { frame } = await import('../src/sur.js');
  const { Sur2 } = await import('../src/sur2.js');
  const f = frame(base.south2.terminal25, (base.south2.front || {}).terminal25), L3 = Sur2.prototype.andenes25.call({ fr: { terminal25: f } });
  const W2 = mundo(); let mal = 0, n = 0, alto = 0;
  for (const s of L3) { A.agregaAnden(s, 'terminal25'); for (const q of A.enMapa(s, A.muros(s).pie)) W2.addSeg(W2.footSegs, ...q); }
  for (const s of L3) {
    const L = s.l / 2, [x0, z0] = f.F(-f.L / 2 + 36, 0), [x1, z1] = en(L3[1], -L, 0);
    if (Math.hypot(x0 - x1, z0 - z1) > 0.01) mal++;
    for (const v of [3.2, 8.5]) { const r = camina(s, [[-L - 3, 0], [-L + 1, 0], [L - 1, 0.6], [L + 3, 0], [L - 1, 0], [-L - 3, 0]], v, 1 / 60, W2); n++; alto = Math.max(alto, r.salto); if (!r.ok) mal++; }
    const [x, z] = en(s, 0, 0); if (Math.abs(pisoPie(x, z, undefined, true) - heightAt(x, z) - A.DECK_H) > 0.02) mal++;
  }
  check('terminal 25 de Julio: a sus tres andenes se sube y se baja por las puntas', L3.length === 3 && !mal, `${n} recorridos, ${mal} con problemas; el escalón más alto ${cm(alto)}`);
}
console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
