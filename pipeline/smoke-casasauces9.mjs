// Prueba en Node de la casa esquinera de Sauces 9 (src/casasauces.js, src/casar7.js): el lugar, los modelos, las
// texturas, el recorrido con el mismo código que mueve al protagonista (desde las dos peatonales se llega a todos los
// cuartos y se vuelve a salir; las paredes y los muebles detienen; se sube por las dos escaleras), la cámara, la marca
// del ropero, y que las casas vecinas y sus rejas no se metan en el solar.
// Uso: node pipeline/smoke-casasauces9.mjs
import fs from 'node:fs';
const ctx = new Proxy({ createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document ||= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url), f2 = (n) => +n.toFixed(2);

const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { CERCO, ALZA, decodeParte, decodeMapas } = await import('../src/casasauces.js');
const { casaR7, CASA_R7, ROPERO } = await import('../src/casar7.js');
const { casas, yo, casaEn, pisoCarro, suelta } = await import('../src/interior.js');
const { heightAt } = await import('../src/terrain.js');

// ---------- los archivos ----------
const lee = (f) => JSON.parse(fs.readFileSync(pub(`casas3d/${f}.json`), 'utf8'));
const kb = (f) => Math.round(fs.statSync(pub(`casas3d/${f}.json`)).size / 1024);
const lejos = lee('casa_sauces9-lejos'), cerca = lee('casa_sauces9'), tel = lee('casa_sauces9-l');
for (const [n, j, tope] of [['de lejos', lejos, 9000], ['de computadora', cerca, 130000], ['del teléfono', tel, 65000]]) {
  let t = 0, mal = 0; const lo = [9, 9, 9], hi = [-99, -99, -99];
  for (const k in j.parts) {
    const g = decodeParte(j.parts[k]), P = g.attributes.position.array, I = g.index.array; t += I.length / 3;
    for (let i = 0; i < I.length; i++) if (I[i] >= P.length / 3) mal++;
    for (let i = 0; i < P.length; i++) { if (!Number.isFinite(P[i])) mal++; lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  }
  check(`el modelo ${n} se lee bien y mide lo que debe`, !mal && t < tope && Math.abs(hi[1] - 6.28) < 0.1 && Math.abs(hi[0] - lo[0] - 16.9) < 0.6 && Math.abs(hi[2] - lo[2] - 9.6) < 0.6, `${t} triángulos, x ${f2(lo[0])}..${f2(hi[0])}, alto ${f2(hi[1])}, z ${f2(lo[2])}..${f2(hi[2])}`);
}
check('pesan poco', kb('casa_sauces9') < 2200 && kb('casa_sauces9-l') < 1400 && kb('casa_sauces9-lejos') < 350, `${kb('casa_sauces9')} KB, teléfono ${kb('casa_sauces9-l')} KB, de lejos ${kb('casa_sauces9-lejos')} KB`);

// ---------- el lugar ----------
const segs = [], sitios9 = [], solidos = [], north = { lowSpec: false, world: { addSeg: (m, ...s) => segs.push(s), exclusions: [] }, lm: { pos: {} }, solid: (p) => solidos.push(p), site: (k, x, z, r) => sitios9.push(k) };
casaR7(north, { ccw: (p) => p });
const casa = casas[0];
check('se arma una sola casa, con su peatonal', casas.length === 1 && sitios9.join() === 'casa-r7-sauces9,peatonal-r7-sauces9', sitios9.join());
// la coordenada que mandó Oswaldo
const px = (-79.8952193664343 + 79.8835) * 111320 * Math.cos((-2.1917 * Math.PI) / 180), pz = (-2.1917 + 2.1292943650722487) * 110574;
const [pa, pb] = [casa.X(px, pz), casa.Z(px, pz)];
check('la casa queda en el punto pedido', pa > -8.6 - 6 && pa < 7.8 + 6 && pb > -4.3 - 6 && pb < 4.8 + 6, `el punto cae en x ${f2(pa)}, z ${f2(pb)} del modelo`);
const ys = CERCO.map((p) => heightAt(...casa.W(...p)));
check('el terreno del lote es plano', Math.max(...ys) - Math.min(...ys) < 0.05, `${f2(Math.min(...ys))} a ${f2(Math.max(...ys))}`);
check('la vereda del modelo queda a ras de la peatonal', Math.abs(ALZA - 0.15 - 0.09) < 0.01);
const ida = casa.W(-2, -1); check('del mundo al modelo y de vuelta', Math.abs(casa.X(...ida) + 2) + Math.abs(casa.Z(...ida) + 1) < 1e-3);
check('sin los mapas, la casa está cerrada', !casaEn(...ida) && segs.length === CERCO.length);
casa.M = decodeMapas(lejos.mapas); casa.lista = true;
check('con los mapas, se puede entrar', casaEn(...ida) === casa);
// las casas de relleno y sus rejas, fuera del solar y de la peatonal
const { A, E1, E2 } = CASA_R7, ST = (x, z) => [(x - A[0]) * E1[0] + (z - A[1]) * E1[1], (x - A[0]) * E2[0] + (z - A[1]) * E2[1]];
const ch = JSON.parse(fs.readFileSync(pub('data/regions/-2_-9.json'), 'utf8'))['-7_-35'];
const cerrada = (x, z) => north.world.exclusions.some((e) => Math.hypot(e.x - x, e.z - z) < e.r);
const estorba = ch.buildings.filter((q) => {
  const p = []; let cx = 0, cz = 0; for (let i = 0; i < q.p.length; i += 2) { p.push(ST(q.p[i], q.p[i + 1])); cx += q.p[i] * 2 / q.p.length; cz += q.p[i + 1] * 2 / q.p.length; }
  if (cerrada(cx, cz)) return false;
  // ¿un punto del solar cae adentro?
  for (let s = -1; s < 7.8; s += 0.4) for (let t = -1; t < 15; t += 0.4) { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > t !== p[j][1] > t && s < ((p[j][0] - p[i][0]) * (t - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; if (d) return true; }
  return false;
});
// la del fondo del solar del relleno (la misma casa vieja) ya está quitada; ninguna otra puede meterse
check('ninguna casa vecina se mete en el solar', !estorba.length, `${estorba.length}`);

// ---------- el recorrido ----------
const paso = (s, da, db) => { // s = [a, b, capa, piso] en el modelo
  yo.c = casa; casa.capa = s[2]; casa.piso_ = s[3];
  const [x0, z0] = casa.W(s[0], s[1]), [x, z] = casa.W(s[0] + da, s[1] + db), p = { x, z };
  casa.mueve(p, x0, z0, yo);
  return [casa.X(p.x, p.z), casa.Z(p.x, p.z), casa.capa, casa.piso_];
};
const llena = (ini, vale = () => true) => {
  const v = new Map(), cola = [ini], K = (s) => Math.round(s[0] * 6) + ',' + Math.round(s[1] * 6) + ',' + Math.round(s[3] * 1.6);
  v.set(K(ini), ini);
  while (cola.length) { const s = cola.pop(); for (let t = 0; t < 8; t++) { const n = paso(s, Math.cos(t * 0.7854) * 0.2, Math.sin(t * 0.7854) * 0.2); if (!casa.en(...casa.W(n[0], n[1])) || !vale(n)) continue; const k = K(n); if (!v.has(k)) { v.set(k, n); cola.push(n); } } }
  return [...v.values()];
};
const porton = [-4.8, 5.6, 0, -0.15], reja = [-9.1, -1.4, 0, -0.15], T0 = Date.now(), todo = llena(porton);
const sitios = {
  'el patio del garaje': [0, -6, 1.5], sala: [0, -2, -1.3], 'baño de abajo': [0, -2.8, -2.8], comedor: [0, 0.4, 0], 'sala de estar': [0, 0.9, 1.6], cocina: [0, 1.6, -2.5], 'patio de atrás': [0, 5.6, -2.5],
  'ala, el paso': [0, 4.6, -0.1], 'ala, el cuarto': [0, 5.4, 2.1], 'ala, el baño': [0, 6.9, 1], 'patio del costado': [0, 2.4, 4], 'ala, el frente': [0, 5.6, 4],
  'corredor de arriba': [1, -1, -1.2], 'baño de arriba': [1, -2.7, -1.3], 'dormitorio 1': [1, -2.6, 0], 'sala de tele': [1, 1.6, -1.4], 'dormitorio 2': [1, 0.7, 0.4], 'ala alta': [1, 4.2, 0], 'baño del ala': [1, 5.8, -1.3], 'ala alta, el frente': [1, 5.6, 4],
};
const cercaDe = (L, [k, a, b], r = 0.6) => L.find((s) => s[2] === k && Math.hypot(s[0] - a, s[1] - b) < r);
const faltan = Object.keys(sitios).filter((n) => !cercaDe(todo, sitios[n]));
check('desde el portón gris se llega a todos los cuartos, abajo y arriba', !faltan.length, `${Object.keys(sitios).length - faltan.length} de ${Object.keys(sitios).length}, ${todo.length} posiciones en ${Date.now() - T0} ms${faltan.length ? '; faltan ' + faltan.join(', ') : ''}`);
const sinSalida = ['sala', 'cocina', 'patio de atrás', 'ala, el baño', 'dormitorio 1', 'dormitorio 2', 'ala alta, el frente'].filter((n) => { const s = cercaDe(todo, sitios[n]); return !s || !llena(s).some((q) => q[1] > 5.2); });
check('y desde adentro se vuelve a salir a la calle', !sinSalida.length, sinSalida.join(', '));
// el cerramiento solo se cruza por el portón y por la puertecita de la 3A
const cruces = todo.filter((s) => s[2] === 0 && ((Math.abs(s[1] - 4.72) < 0.1 && s[0] > -8.3 && s[0] < 7.8) || (Math.abs(s[0] + 8.39) < 0.1 && s[1] < 4.6 && s[1] > -4.2)));
const porDonde = (s) => (s[1] > 4.5 ? s[0] > -6.25 && s[0] < -3.35 : s[1] > -1.95 && s[1] < -0.9);
check('se entra por el portón y por la puertecita de la Peatonal 3A, y por ningún otro lado', cruces.some((s) => s[1] > 4.5) && cruces.some((s) => s[1] < 4.5) && cruces.every(porDonde), JSON.stringify(cruces.filter((s) => !porDonde(s)).slice(0, 5).map((s) => s.map(f2))));
// de la puertecita, sin pasar por el portón
const por3A = llena(reja, (s) => s[1] < 4.5); check('por la puertecita también se llega a la sala', !!cercaDe(por3A, sitios.sala));
// las dos escaleras, cada una por su cuenta
const adentro = llena([-2, -1.3, 0, 0], (s) => !(s[0] < -3.3 && s[2] === 0) && s[1] < 2.6), afuera = llena([-3.5, 3.4, 0, -0.07], (s) => s[1] > 2.2 && s[1] < 4.6);
check('la escalera de adentro sube al corredor', !!cercaDe(adentro, sitios['corredor de arriba']));
check('la del patio sube al ala', afuera.some((s) => s[2] === 1 && s[0] > 3.8 && s[3] > 2.5));
check('nadie queda metido en una pared ni en un mueble', todo.every((s) => casa.libre(s[0], s[1], s[2])));
check('el piso de abajo es el cero y el de arriba está a 2,65 m', Math.abs(cercaDe(todo, sitios.sala)[3]) < 0.05 && Math.abs(cercaDe(todo, sitios['dormitorio 1'])[3] - 2.65) < 0.08, `${f2(cercaDe(todo, sitios.sala)[3])} y ${f2(cercaDe(todo, sitios['dormitorio 1'])[3])}`);
// empujar contra las paredes a 60, 30 y 10 cuadros por segundo: nunca se atraviesa
let cruza = 0, r = 7; const al = () => (r = (r * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 6000; i++) {
  let s = todo[Math.floor(al() * todo.length)]; const h = al() * 6.283, v = [0.06, 0.12, 0.35, 0.9][i % 4];
  for (let k = 0; k < 6; k++) { const n = paso(s, Math.cos(h) * v, Math.sin(h) * v); if (!casa.libre(n[0], n[1], n[2]) || Math.hypot(n[0] - s[0], n[1] - s[1]) > v + 0.35 || Math.abs(n[3] - s[3]) > 1.4) cruza++; s = n; }
}
check('corriendo contra las paredes no se atraviesan', !cruza, `${cruza} de 36000 pasos`);

// el camino que hace el protagonista en shots-casar7.mjs: se anda derecho de punto a punto
const R9 = JSON.parse(fs.readFileSync(new URL('./casa-sauces9/rutas.json', import.meta.url), 'utf8'));
const anda = (s, ruta) => { for (const [a, b] of ruta) for (let i = 0; i < 400 && Math.hypot(a - s[0], b - s[1]) > 0.2; i++) { const d = Math.hypot(a - s[0], b - s[1]); s = paso(s, ((a - s[0]) / d) * 0.06, ((b - s[1]) / d) * 0.06); } return s; };
const tramos = [['entra por el portón', [[-4.8, 4.9], [-4.8, 3.4], [-4.4, -0.6], [-4.2, -1.43], [-2.7, -1.43], [-1.9, -1.3]]], ['va al comedor', R9.COMEDOR], ['vuelve', [...R9.COMEDOR].reverse().concat([[-0.7, -1.35]])], ['sube', R9.SUBE], ['entra al dormitorio', [[-0.8, -1.2], [-0.75, -0.29], [-2.2, -0.25]]],
  ['baja', [[-0.75, -0.29], [-0.8, -1.2], ...[...R9.SUBE].reverse(), [-0.7, -1.35]]], ['sale por la puertecita', [[-1.9, -1.3], [-2.7, -1.43], [-4.2, -1.43], [-7.6, -1.43], [-9.3, -1.43]]]];
let q9 = [-4.8, 5.8, 0, -0.15]; const traba = [];
for (const [n, r9] of tramos) for (const f of r9) { q9 = anda(q9, [f]); if (Math.hypot(q9[0] - f[0], q9[1] - f[1]) > 0.27) traba.push(`${n} (${f}): ${q9.map(f2)}`); } // cada punto, no solo el último
check('el camino por la casa se anda de corrido', !traba.length, traba.join('; '));

// ---------- la cámara, el ropero y los carros ----------
const [sx, sz] = casa.W(-2, -1.3);
const L = Array.from({ length: 32 }, (_, i) => casa.alcance(sx, casa.y + 1.5, sz, Math.cos(i * 0.19635), 0.12, Math.sin(i * 0.19635), 12));
check('desde la sala, la cámara topa en las paredes', L.filter((d) => d < 11.9).length > 26 && Math.max(...L) > 1.2, `entre ${f2(Math.min(...L))} y ${f2(Math.max(...L))} m`);
check('en la sala hay techo, y en el patio no', casa.techoSobre(-2, -1.3, 1.9) < 3 && casa.techoSobre(-6, 1.5, 1.9) > 5, `${f2(casa.techoSobre(-2, -1.3, 1.9))} y ${f2(casa.techoSobre(-6, 1.5, 1.9))}`);
const ra = casa.X(ROPERO.x, ROPERO.z), rb = casa.Z(ROPERO.x, ROPERO.z);
check('la marca del ropero queda en la peatonal, al lado del portón y sin taparlo', rb > 5 && rb < 7.5 && ra - ROPERO.r > -3.3 && ra < 2, `x ${f2(ra)}, z ${f2(rb)}`);
// las puertas de la calle: el aviso sale frente a cada una, no junto al ropero ni adentro, y E las abre
{
  const { Entradas } = await import('../src/entradas.js'), p = { pos: {} }, E = new Entradas({ player: p }), pide = [];
  const en = (x, z) => { [p.pos.x, p.pos.z] = casa.W(x, z); E.update(0.016); return p.nearPuerta; };
  casa.puertas = []; yo.adentro = false;
  check('mientras baja la casa, lo dice', /cargando/.test(en(-4.8, 6.5)?.aviso));
  casa.falla = true; check('y si no baja, también', /conexión/.test(en(-4.8, 6.5)?.aviso)); casa.falla = false;
  casa.puertas = ['garajeA', 'garajeB', 'reja', 'principal'].map((n) => ({ n, pide: 0 }));
  check('frente al portón dice que se abre solo', /portón se abre solo/.test(en(-4.8, 8.5)?.aviso));
  p.nearPuerta.abre(); check('E abre sus dos hojas y ninguna otra', casa.puertas.filter((q) => q.pide > 0).map((q) => q.n).join() === 'garajeA,garajeB');
  check('y frente a la puertecita, la suya', /puerta se abre sola/.test(en(-10.5, -1.4)?.aviso));
  check('junto al ropero no se cruza', !en(ra, rb) && !en(ra - ROPERO.r, rb));
  yo.adentro = true; check('ni adentro', !en(-4.8, 4.6)); yo.adentro = false;
  p.vehicle = {}; check('ni en un carro', !en(-4.8, 6.5));
}
check('un carro no entra', pisoCarro(...casa.W(-6, 1.5)) === -Infinity);
suelta(); check('al irse, no queda nada puesto', !yo.c && !yo.adentro && !yo.escalera);
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('casa de Sauces 9: todo bien');
