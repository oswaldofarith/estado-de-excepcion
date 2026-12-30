// Prueba en Node de la casa de Estribor con interiores (src/casaestribor.js, src/interior.js): el lugar, los modelos,
// las texturas, y sobre todo el recorrido: que se entre desde la calle, que se llegue a todos los cuartos y se vuelva a
// salir, que las paredes y los muebles detengan, que la escalera suba y baje, y que la cámara no atraviese paredes.
// Uso: node pipeline/smoke-casaestribor.mjs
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
const { CasaEstribor, CERCO, decodeParte, decodeMapas } = await import('../src/casaestribor.js');
const { casas, yo, casaEn, pisoCarro, rumbo, mueve, suelta } = await import('../src/interior.js');
const { heightAt } = await import('../src/terrain.js');
const C = JSON.parse(fs.readFileSync(pub('data/places.json'), 'utf8')).celeste.estribor.casa;

// ---------- los archivos ----------
const lee = (f) => JSON.parse(fs.readFileSync(pub(`casas3d/${f}.json`), 'utf8'));
const kb = (f) => Math.round(fs.statSync(pub(`casas3d/${f}.json`)).size / 1024);
const lejos = lee('casa_estribor-lejos'), cerca = lee('casa_estribor'), tel = lee('casa_estribor-l');
for (const [n, j, tope] of [['de lejos', lejos, 20000], ['de computadora', cerca, 200000], ['del teléfono', tel, 115000]]) {
  let t = 0, mal = 0; const lo = [9, 9, 9], hi = [-99, -99, -99];
  for (const k in j.parts) {
    const g = decodeParte(j.parts[k]), P = g.attributes.position.array, I = g.index.array; t += I.length / 3;
    for (let i = 0; i < I.length; i++) if (I[i] >= P.length / 3) mal++;
    for (let i = 0; i < P.length; i++) { if (!Number.isFinite(P[i])) mal++; lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  }
  check(`el modelo ${n} se lee bien y mide lo que debe`, !mal && t < tope && hi[1] > 7 && hi[1] < 13 && hi[0] - lo[0] < 15.5 && hi[2] - lo[2] < 40, `${t} triángulos, x ${f2(lo[0])}..${f2(hi[0])}, alto ${f2(hi[1])}, z ${f2(lo[2])}..${f2(hi[2])}`);
}
const capas = (j) => { const b = Buffer.from(j.tex, 'base64'); if (b.toString('latin1', 8, 12) !== 'WEBP') return 0; const lossy = b.toString('latin1', 12, 16); return lossy === 'VP8 ' ? [b.readUInt16LE(26) & 16383, b.readUInt16LE(28) & 16383] : lossy === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : 0; };
for (const [n, j, L] of [['computadora', cerca, 512], ['teléfono', tel, 256]]) { const q = capas(j); check(`las texturas de ${n} vienen en cuadros enteros`, q && q[0] === L && q[1] % L === 0, String(q)); }
check('pesan poco', kb('casa_estribor') < 4200 && kb('casa_estribor-l') < 2500 && kb('casa_estribor-lejos') < 900, `${kb('casa_estribor')} KB, teléfono ${kb('casa_estribor-l')} KB, de lejos ${kb('casa_estribor-lejos')} KB`);

// ---------- el lugar ----------
const segs = [], north = { lowSpec: false, world: { addSeg: (m, ...s) => segs.push(s) } };
const casa = new CasaEstribor(north, C);
const px = (-79.84010905581268 + 79.8835) * 111320 * Math.cos((-2.1917 * Math.PI) / 180), pz = (-2.1917 + 2.080215671692306) * 110574;
const cerco = Math.min(...segs.map(([a, b, c, d]) => { const l = (c - a) ** 2 + (d - b) ** 2, k = Math.max(0, Math.min(1, ((px - a) * (c - a) + (pz - b) * (d - b)) / l)); return Math.hypot(px - a - k * (c - a), pz - b - k * (d - b)); }));
check('la casa queda en el punto pedido', cerco < 8, `el punto, a ${f2(cerco)} m de la casa`);
const ys = CERCO.map((p) => heightAt(...casa.W(...p)));
check('el terreno del lote es plano', Math.max(...ys) - Math.min(...ys) < 0.05, `${f2(Math.min(...ys))} a ${f2(Math.max(...ys))}`);
const ida = casa.W(3, -9); check('del mundo al modelo y de vuelta', Math.abs(casa.X(...ida) - 3) + Math.abs(casa.Z(...ida) + 9) < 1e-9);
check('sin los mapas, la casa está cerrada', casas.length === 1 && !casaEn(...ida) && segs.length === CERCO.length);
casa.M = decodeMapas(lejos.mapas); casa.lista = true;
check('con los mapas, se puede entrar', casaEn(...ida) === casa);

// ---------- el recorrido, con el mismo código que mueve al protagonista ----------
const paso = (s, da, db) => { // s = [a, b, capa, piso] en el modelo
  yo.c = casa; casa.capa = s[2]; casa.piso_ = s[3];
  const [x0, z0] = casa.W(s[0], s[1]), [x, z] = casa.W(s[0] + da, s[1] + db), p = { x, z };
  casa.mueve(p, x0, z0, yo);
  return [casa.X(p.x, p.z), casa.Z(p.x, p.z), casa.capa, casa.piso_];
};
const llena = (ini) => {
  const v = new Map(), cola = [ini], K = (s) => Math.round(s[0] * 6) + ',' + Math.round(s[1] * 6) + ',' + Math.round(s[3] * 1.6);
  v.set(K(ini), ini);
  while (cola.length) { const s = cola.pop(); for (let t = 0; t < 8; t++) { const n = paso(s, Math.cos(t * 0.7854) * 0.2, Math.sin(t * 0.7854) * 0.2); if (!casa.en(...casa.W(n[0], n[1]))) continue; const k = K(n); if (!v.has(k)) { v.set(k, n); cola.push(n); } } }
  return [...v.values()];
};
const calle = [8.4, 3.2, 0, 0], T0 = Date.now(), todo = llena(calle);
const sitios = {
  sala: [0, 6.5, -19], cocina: [0, 4.6, -16.5], comedor: [0, 2.6, -22], 'dormitorio de huéspedes': [0, 4, -12], 'baño de huéspedes': [0, 2.2, -9.6], 'corredor de servicio': [0, 5, -7.5], 'cuarto de servicio': [0, 3, -5.8], 'baño social': [0, 8.5, -7],
  'terraza de atrás': [0, 5, -24.5], patio: [0, 6, -28.5], garaje: [0, 3, -2.2], 'jardín del parque': [0, 10.1, -15], 'pasillo del garaje': [0, -0.55, -7],
  'sala de televisión': [1, 3.2, -14], 'corredor de arriba': [1, 5.2, -10], 'dormitorio del frente 1': [1, 2.4, -6], 'dormitorio del frente 2': [1, 5.2, -5], 'terraza de la hamaca': [1, 7.2, -9], 'dormitorio de atrás': [1, 4.2, -19], 'dormitorio principal': [1, 6, -19],
  vestidor: [1, 2.6, -25], 'balcón de atrás': [1, 7.2, -23.2], 'baño de arriba 1': [1, 1.5, -9.4], 'baño de arriba 2': [1, 3.4, -9.6],
};
const cercaDe = (L, [k, a, b], r = 0.8) => L.find((s) => s[2] === k && Math.hypot(s[0] - a, s[1] - b) < r);
const faltan = Object.keys(sitios).filter((n) => !cercaDe(todo, sitios[n]));
check('desde la calle se llega a todos los cuartos, abajo y arriba', !faltan.length, `${Object.keys(sitios).length - faltan.length} de ${Object.keys(sitios).length}, ${todo.length} posiciones en ${Date.now() - T0} ms${faltan.length ? '; faltan ' + faltan.join(', ') : ''}`);
const sinSalida = ['dormitorio principal', 'vestidor', 'cocina', 'baño social', 'patio', 'terraza de la hamaca', 'cuarto de servicio'].filter((n) => { const s = cercaDe(todo, sitios[n]); return !s || !llena(s).some((q) => Math.hypot(q[0] - calle[0], q[1] - calle[1]) < 0.6 && q[3] < 0.3); });
check('y desde adentro se vuelve a salir a la calle', !sinSalida.length, sinSalida.join(', '));
check('nadie queda metido en una pared ni en un mueble', todo.every((s) => casa.libre(s[0], s[1], s[2])));
check('el piso de abajo está a 60 cm del jardín y el de arriba, a 3,85 m', Math.abs(cercaDe(todo, sitios.sala)[3] - 0.6) < 0.08 && Math.abs(cercaDe(todo, sitios['dormitorio principal'])[3] - 3.85) < 0.08);
// empujar contra las paredes a 60, 30 y 10 cuadros por segundo: nunca se atraviesa
let cruza = 0, r = 7; const al = () => (r = (r * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 6000; i++) {
  let s = todo[Math.floor(al() * todo.length)]; const h = al() * 6.283, v = [0.06, 0.12, 0.35, 0.9][i % 4];
  for (let k = 0; k < 6; k++) { const n = paso(s, Math.cos(h) * v, Math.sin(h) * v); if (!casa.libre(n[0], n[1], n[2]) || Math.hypot(n[0] - s[0], n[1] - s[1]) > v + 0.35 || Math.abs(n[3] - s[3]) > 1.4) cruza++; s = n; }
}
check('corriendo contra las paredes no se atraviesan', !cruza, `${cruza} de 36000 pasos`);

// ---------- la escalera con la palanca quieta ----------
const sube = (ini, rumboIni, dt, v = 3.6 * 0.62 * 0.64) => {
  const p = {}; [p.x, p.z] = casa.W(ini[0], ini[1]); suelta(); mueve(p, p.x, p.z, casa.y + ini[3]);
  let t = 0, h = rumboIni; // la cámara baja gira con la escalera: «adelante» queda siendo hacia donde va
  let mn = 9, mx = -9;
  for (; t < 25; t += dt) {
    const x0 = p.x, z0 = p.z, q = rumbo(p, x0, z0, h, 0), w = q !== null ? (h = q) : h;
    p.x += Math.cos(w) * v * dt; p.z += Math.sin(w) * v * dt;
    mueve(p, x0, z0, casa.y + casa.piso_); mn = Math.min(mn, casa.piso_); mx = Math.max(mx, casa.piso_);
    if (ini[3] < 2 ? casa.piso_ > 3.8 : casa.piso_ < 0.65) return { t: f2(t), fin: [f2(casa.X(p.x, p.z)), f2(casa.Z(p.x, p.z))] };
  }
  return { t: 99, alto: [f2(mn), f2(mx)], en: [f2(casa.X(p.x, p.z)), f2(casa.Z(p.x, p.z))] };
};
// se entra a la escalera por donde empieza: se busca el pie (y la llegada) entre lo recorrido, y se apunta al primer escalón
const rr = (s) => Math.hypot(s[0] - 7.17, s[1] + 15.1);
const haciaMundo = (a, b) => { const [x0, z0] = casa.W(0, 0), [x, z] = casa.W(a, b); return Math.atan2(z - z0, x - x0); };
const pie = todo.filter((s) => s[2] === 0 && s[3] > 0.7 && s[3] < 0.95 && rr(s) < 1.4 && rr(s) > 0.6), cima = todo.filter((s) => s[2] === 1 && s[3] > 3.3 && s[3] < 3.75 && rr(s) < 1.4 && rr(s) > 0.6);
check('hay un primer escalón abajo y uno arriba', pie.length && cima.length, `${pie.length} y ${cima.length}`);
for (const dt of [1 / 60, 1 / 25]) {
  const a = pie[0], b = cima[0];
  // el que sube gira de z hacia x (ángulo que baja); el que baja, al revés
  const T = (s, e) => { const A = s[0] - 7.17, B = s[1] + 15.1; return haciaMundo((-B / rr(s)) * e, (A / rr(s)) * e); };
  const s1 = sube(a, T(a, -1), dt), s2 = sube(b, T(b, 1), dt);
  check(`con la palanca quieta, la escalera sube y baja sola (${Math.round(1 / dt)} cuadros)`, s1.t < 20 && s2.t < 20, `sube ${JSON.stringify(s1)}, baja ${JSON.stringify(s2)}`);
}

// ---------- la cámara ----------
const [sx, sz] = casa.W(6.5, -19);
const L = Array.from({ length: 32 }, (_, i) => casa.alcance(sx, casa.y + 0.6 + 1.5, sz, Math.cos(i * 0.19635), 0.12, Math.sin(i * 0.19635), 12));
check('desde la sala, la cámara topa en las paredes', L.filter((d) => d < 11.9).length > 26 && Math.max(...L) > 1.5, `entre ${f2(Math.min(...L))} y ${f2(Math.max(...L))} m`);
check('en la sala hay techo, y en el patio no', casa.techoSobre(6.5, -19, 2.5) < 3 && casa.techoSobre(6, -28.5, 2) > 9, `${f2(casa.techoSobre(6.5, -19, 2.5))}`);
// ---------- los carros ----------
check('un carro cabe en el garaje y no en la sala', pisoCarro(...casa.W(3, -2)) > heightAt(...casa.W(3, -2)) && pisoCarro(...casa.W(6.5, -19)) === -Infinity, f2(pisoCarro(...casa.W(3, -2))));
suelta(); check('al irse, no queda nada puesto', !yo.c && !yo.adentro && !yo.escalera);
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('casa de Estribor: todo bien');
