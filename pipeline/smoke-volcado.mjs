// Lo que va enganchado atrás (la plataforma del tráiler con su carga, el cuerpo de atrás del bus articulado) pesa, se ladea y
// se vuelca junto con el de adelante (src/quintarueda.js). Con las fichas de fábrica.   node pipeline/smoke-volcado.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod; await R.init();
const { FisicaCarro, specDe } = await import('../src/rapierfisica.js');
const { CAR_TYPES, handling } = await import('../src/actors.js');
const { fichaDe, fichaV } = await import('../src/fichas.js');
await import('../src/trailer.js'); await import('../src/metrobus.js');

let mal = 0;
const ok = (n, v, d = '') => { if (!v) mal++; console.log(`${v ? 'ok ' : 'MAL'}  ${n}${d !== '' ? '  · ' + d : ''}`); };
const plano = { heightAt: () => 0, muros: () => {}, vias: () => [] };
const kmh = (f) => Math.hypot(f.vel.x, f.vel.z) * 3.6, G = (u) => (Math.acos(Math.max(-1, Math.min(1, u))) * 180) / Math.PI;
const sube = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a))), tan = (g) => Math.tan((g * Math.PI) / 180), cla = (v) => Math.max(-1, Math.min(1, v));
const SPEC = {};
const spec = (id) => SPEC[id] || (SPEC[id] = specDe(CAR_TYPES[id], handling(CAR_TYPES[id]), null, fichaDe(id, CAR_TYPES[id])));
// maneja T segundos con c(f, t) → [gas, volante, freno de mano]; anota lo peor
function corre(f, T, c, cada) {
  const q = { cab: 0, atras: 0, dif: 0, sep: 0, rel: 0, golpe: 0 };
  for (let t = 0; t < T; t += 1 / 60) {
    const [gas, dir, freno = false] = c(f, t);
    f.paso(1 / 60, { gas, dir, freno, max: f.s.ficha.max });
    const a = G(f.up), b = G(f.rem.up);
    q.cab = Math.max(q.cab, a); q.atras = Math.max(q.atras, b); q.dif = Math.max(q.dif, Math.abs(a - b));
    q.sep = Math.max(q.sep, f.rem.sep); q.rel = Math.max(q.rel, (Math.abs(f.rem.rel) * 180) / Math.PI);
    for (const g of f.golpes) q.golpe = Math.max(q.golpe, g.dv);
    if (cada && cada(f, t)) break;
  }
  q.fin = [G(f.up), G(f.rem.up)];
  return q;
}
const pon = (id, { env, x = 0, z = 0, h = 0, v = 0, atras } = {}) => { const e = { ...plano, ...env }, f = new FisicaCarro(R, e, spec(id)); f.poner(x, e.heightAt(x, z), z, h, Math.cos(h) * v, Math.sin(h) * v, atras); return f; };
const ladera = (g) => ({ heightAt: (x, z) => sube(x, 10, 50) * z * tan(g) });
const recto = (v) => (f) => [kmh(f) < v ? 0.5 : 0, cla(-f.heading * 3)];
const a = (v, d) => (f) => [kmh(f) < v ? 1 : 0, d];

const CARGADOS = ['trailer40', 'trailer20', 'trailerVan'], FLAT = Object.keys(CAR_TYPES).find((k) => CAR_TYPES[k].group === 'rig_flat'), TODOS = [...CARGADOS, FLAT, 'metro'];
const ENGANCHE = 0.06, JUNTOS = 30; // m que se puede abrir la unión en un golpe, y grados que se puede ladear uno más que el otro

console.log('-- los que llevan algo atrás');
ok('todos los tráileres y el articulado lo traen', Object.entries(CAR_TYPES).every(([id, t]) => !t.art || id === 'metro' || t.remolque) && TODOS.every((id) => spec(id).rem));
for (const id of TODOS) { const s = spec(id); ok(`${id}: entre los dos pesan lo mismo que el conjunto`, Math.abs(s.propia + s.rem.masa - s.masa) < 1 && s.propia > 4000, `${Math.round(s.propia)} + ${Math.round(s.rem.masa)} kg, centro a ${s.cgPropio.toFixed(2)} y ${s.rem.cg.toFixed(2)} m`); }
ok('sin contenedor, el de 40 pies pesa lo de la plataforma sola', fichaV({ type: 'trailer40', t: CAR_TYPES.trailer40, mesh: { userData: { pinta: { box: null } } } }).carga === 0 && fichaV({ type: 'trailer40', t: CAR_TYPES.trailer40, mesh: { userData: { pinta: { box: '#fff' } } } }).carga > 10000);

for (const id of TODOS) {
  const lleno = CARGADOS.includes(id);
  console.log('-- ' + id);
  const caso = (n, o, T, c, se) => {
    const f = pon(id, o), q = corre(f, T, c), v = q.cab > 60 || q.atras > 60;
    ok(`${n}: ${se ? 'se vuelcan los dos' : 'no se vuelca'}`, v === se && (!se || (q.cab > 60 && q.atras > 60)) && q.dif < JUNTOS && q.sep < ENGANCHE, `${q.cab.toFixed(0)}° y ${q.atras.toFixed(0)}°, diferencia ${q.dif.toFixed(0)}°, unión ${(q.sep * 100).toFixed(1)} cm`);
    f.destruir(); return q;
  };
  // lo que antes volcaba el cabezal solo
  caso('ladera de 35°', { env: ladera(35), v: 6 }, 12, recto(22), lleno);
  caso('curva a 80 a fondo de volante', { v: 21 }, 6, a(80, 1), lleno);
  // lo que nunca vuelca
  caso('ladera de 20°', { env: ladera(20), v: 6 }, 10, recto(22), false);
  caso('borde de 1 m', { env: { heightAt: (x, z) => -sube(z, 2.5, 3.2) }, v: 10 }, 7, (f, t) => [0.3, t > 1 && t < 2.2 ? 0.35 : 0], false);
  caso('curva a 40 a fondo de volante', { v: 11 }, 6, a(40, 1), false);
  { const f = pon(id), q = corre(f, 9, a(20, 0)); ok('despacio y derecho: ni se ladea ni se dobla', q.cab < 4 && q.atras < 4 && q.rel < 1 && q.golpe === 0 && kmh(f) > 17, `${q.cab.toFixed(1)}° y ${q.atras.toFixed(1)}°`);
    const x0 = f.pos.x; corre(f, 4, () => [0, 0, true]); const x1 = f.pos.x; corre(f, 3, () => [0, 0, true]); ok('frena y se queda quieto', Math.abs(f.pos.x - x1) < 0.03, `para en ${(x1 - x0).toFixed(1)} m`); f.destruir(); }
  { // arranque a fondo: la trompa no se levanta, y frenando no se dobla solo
    const f = pon(id); let y = 0; corre(f, 6, () => [1, 0], () => { y = Math.max(y, f.punto(f.s.L / 2, 0, 0).y); }); const q = corre(f, 5, () => [kmh(f) > 3 ? -1 : 0, 0]);
    ok('arranca a fondo sin levantar la trompa y frena derecho', y < 0.25 && q.rel < 4 && q.golpe === 0, `${y.toFixed(2)} m, ${q.rel.toFixed(1)}°`); f.destruir(); }
  { // en reversa se dobla hasta su tope, no más, y adelante se endereza
    const f = pon(id), q = corre(f, 14, () => [kmh(f) < 12 ? -0.6 : 0, 1]), tope = (f.s.rem.dobla * 180) / Math.PI; corre(f, 14, () => [kmh(f) < 30 ? 0.6 : 0, 0]);
    ok('en reversa dobla hasta el tope y adelante se endereza', q.rel > 20 && q.rel < tope + 6 && q.cab < 8 && Math.abs(f.rem.rel) < 0.06, `${q.rel.toFixed(0)}° de ${tope.toFixed(0)}°`); f.destruir(); }
  { // sube y baja un paso a desnivel: el de atrás va sobre la losa aunque el de adelante ya esté en el suelo
    const k = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }, alto = (x) => 6.5 * Math.min(k(x / 55), k((240 - x) / 55)), S = [];
    for (let x = 0; x <= 240; x += 3) S.push({ x, y: alto(x), z: 0, tx: 1, tz: 0, alto: alto(x) });
    const en = (x) => x > 0 && x < 240, capa = (q) => (!en(q.pos.x) ? 'suelo' : alto(q.pos.x) > 1.2 ? 'alto' : 'paso');
    let f = null;
    f = pon(id, { x: -30, v: 9, env: { vias: () => [{ id: 1, tunel: false, w: 9.8, hw: 5.7, S }], capa, capaCola: capa, enVia: () => (f && en(f.pos.x) ? 1 : null), enViaCola: () => (f && en(f.rem.pos.x) ? 1 : null) } });
    let peor = 0, y = 0; const q = corre(f, 45, recto(40), () => { y = Math.max(y, f.rem.pos.y); const p = f.rem.punto(f.s.rem.eje, 0, 0); peor = Math.max(peor, Math.abs(p.y - (en(p.x) ? alto(p.x) : 0))); return f.rem.pos.x > 265; });
    ok('sube y baja un puente sin caerse ni separarse', f.rem.pos.x > 265 && y > 6 && peor < 0.35 && q.golpe === 0 && q.sep < ENGANCHE, `llega a ${y.toFixed(1)} m, ${peor.toFixed(2)} m fuera de la losa`); f.destruir(); }
  { // la orilla del agua para al de atrás
    const f = pon(id, { h: 0, env: { muros: (x, z, r, F) => F(-60, -20, -60, 20, true) } }); corre(f, 25, () => [kmh(f) < 12 ? -0.5 : 0, 0]);
    const p = f.rem.punto(-f.s.rem.L / 2, 1, 0); ok('en reversa, la orilla del agua lo para', p.x > -61, `queda a ${(p.x + 60).toFixed(1)} m`); f.destruir(); }
  { // puesto donde sea (al subirse o al enderezarlo): enganchado y sin brincar
    const env = { heightAt: (x, z) => Math.sin(x / 17) * 1.1 + Math.cos(z / 13) * 0.9 }; let sep = 0, v = 0;
    for (let i = 0; i < 12; i++) { const h = i * 0.9, f = pon(id, { env, x: i * 9, z: i * 5, h, atras: h + Math.sin(i * 2) * f0(id) }); sep = Math.max(sep, f.rem.sep); corre(f, 0.8, () => [0, 0, true], () => { v = Math.max(v, Math.hypot(f.vel.x, f.vel.y, f.vel.z)); }); f.destruir(); }
    ok('aparece enganchado y apoyado en cualquier loma', sep < 0.02 && v < 1, `unión ${(sep * 100).toFixed(1)} cm, ${v.toFixed(2)} m/s`); }
  if (!lleno) continue;
  { // volcado queda quieto, sin temblar, hundirse ni estirarse; y se levantan los dos
    const f = pon(id, { v: 22 }); corre(f, 8, a(80, 1)); corre(f, 3, () => [0, 0]);
    const p = { ...f.pos }, r = { ...f.rem.pos }, s = f.s.rem; let w = 0, y = 9; const q = corre(f, 5, () => [0, 0], () => { w = Math.max(w, Math.hypot(f.av.x, f.av.y, f.av.z), Math.hypot(f.rem.av.x, f.rem.av.y, f.rem.av.z)); for (const sx of [-1, 1]) for (const yy of [s.base, s.H]) for (const sz of [-1, 1]) y = Math.min(y, f.rem.punto((sx * s.L) / 2, yy, (sz * s.W) / 2).y); });
    const mueve = Math.max(Math.hypot(f.pos.x - p.x, f.pos.y - p.y, f.pos.z - p.z), Math.hypot(f.rem.pos.x - r.x, f.rem.pos.y - r.y, f.rem.pos.z - r.z));
    ok('volcado queda quieto en el piso', q.fin[0] > 60 && q.fin[1] > 60 && mueve < 0.05 && w < 0.05 && y > -0.12 && q.sep < 0.02, `se mueve ${(mueve * 100).toFixed(1)} cm en 5 s, gira ${w.toFixed(3)} rad/s, ${(y * 100).toFixed(0)} cm del piso, unión ${(q.sep * 100).toFixed(1)} cm`);
    const gas = corre(f, 3, () => [1, 1]); ok('y volcado no anda aunque acelere', kmh(f) < 4 && gas.sep < ENGANCHE, `${kmh(f).toFixed(1)} km/h`);
    f.enderezar(0); const e = corre(f, 2, () => [0, 0]); ok('al enderezarlo se paran los dos', e.cab < 3 && e.atras < 3 && e.sep < 0.02, `${e.cab.toFixed(1)}° y ${e.atras.toFixed(1)}°`); f.destruir(); }
}
function f0(id) { return spec(id).rem.dobla * 0.9; }
{ // cargado se siente más pesado que vacío
  const t = (id) => { const f = pon(id); let r = 30; corre(f, 30, () => [1, 0], (g, s) => { if (kmh(g) > 60) { r = s; return true; } }); f.destruir(); return r; }, l = t('trailer40'), v = t(FLAT);
  console.log('-- cargado y vacío'); ok('cargado tarda mucho más en llegar a 60', l > v * 1.6, `${l.toFixed(1)} y ${v.toFixed(1)} s`);
}
console.log(mal ? `${mal} MAL` : 'todo bien'); process.exit(mal ? 1 : 0);
