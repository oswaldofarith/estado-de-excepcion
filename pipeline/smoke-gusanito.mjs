// Prueba en Node del gusanito (src/gusanito.js, src/vagones.js, pipeline/gusanito): las dos piezas miden lo que deben y pesan poco; los vagones
// van enganchados, no se enredan ni se cruzan en curvas cerradas, volantazos, reversa y choques; lleno de gente todavía sale con ganas; quien
// maneja va sentado con las manos en el volante; los demás carros cuentan todos los vagones; y su canción se repite sin cortes.
// Uso: node pipeline/smoke-gusanito.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const r3 = (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v);
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x, r3)}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url), lee = (f) => JSON.parse(fs.readFileSync(pub(f), 'utf8'));
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { decode } = await import('../src/car3d.js');
const { Vehicle, CAR_TYPES, handling } = await import('../src/actors.js');
await import('../src/traffic.js');
const G = await import('../src/gusanito.js'), VG = await import('../src/vagones.js'), { traseros, alcance } = await import('../src/remolques.js');
const { arma, valoresDe, claveDe, ceroA } = await import('../src/fichas.js');
const { FisicaCarro, specDe } = await import('../src/rapierfisica.js');
const RA = await import('@dimforge/rapier3d-compat'), R = RA.default || RA; await R.init();
const ID = G.ID, T = CAR_TYPES[ID], N = +(process.env.VAGONES || T.tren.n); T.tren.n = N;

// ---------- las piezas ----------
const jc = lee('carros3d/gusanito_cabeza.json'), jv = lee('carros3d/gusanito_vagon.json');
const caja = (p) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return [a, b]; };
let cercaN = 0, lejosN = 0;
for (const [n, j, ruedas] of [['la cabeza', jc, 4], ['el vagón', jv, 2]]) {
  const d = decode(j), nt = (k) => (d.parts[k] ? d.parts[k].idx.length / 3 : 0), [a, b] = caja(d.parts.body.pos), c = nt('body') + ruedas * nt('wheel');
  check(`${n}: mide lo que debe y no se hunde`, b[1] > 2.1 && b[1] < 2.35 && b[2] - a[2] > 1.6 && b[2] - a[2] < 1.95 && a[1] > -0.03, { a, b });
  check(`${n}: con sus ruedas, liviana de cerca y de lejos`, d.wheel.pos.length === ruedas && nt('wheel') > 200 && c < 40000 && nt('far') < 6000, { cerca: c, lejos: nt('far') });
  cercaN += c * (ruedas === 2 ? N : 1); lejosN += nt('far') * (ruedas === 2 ? N : 1);
}
check('el tren entero, de cerca y de lejos', cercaN < 120000 && lejosN < 20000, { cercaN, lejosN });
const kb = fs.readdirSync(pub('carros3d/')).filter((f) => f.startsWith('gusanito_')).reduce((s, f) => s + fs.statSync(pub('carros3d/' + f)).size / 1024, 0);
check('lo que se baja', kb < 3000, `${kb.toFixed(0)} KB`);

// ---------- los vagones, en un mundo plano ----------
const plano = { blocked: () => false, collide: (p, r, out) => { if (out) out.hit = false; }, elev: null }, DT = 1 / 60;
const nuevo = (h = 0) => { const v = new Vehicle(plano, ID, 30000, 30000, h); v.driver = 'player'; v.sync(); return v; };
const gancho = (v) => { // cuánto se separa cada lanza de su gancho (m)
  let x = v.pos.x - Math.cos(v.heading) * T.tren.gancho, z = v.pos.z - Math.sin(v.heading) * T.tren.gancho, e = 0;
  for (const r of v.vagones) { e = Math.max(e, Math.hypot(r.ex + Math.cos(r.h) * T.tren.ojo - x, r.ez + Math.sin(r.h) * T.tren.ojo - z)); x = r.ex - Math.cos(r.h) * T.tren.atras; z = r.ez - Math.sin(r.h) * T.tren.atras; }
  return e;
};
{
  const v = nuevo();
  check(`lleva ${N} vagones y arranca recto`, traseros(v).length === N && v.mesh.userData.vagones.length >= N && v.vagones.every((r) => Math.abs(r.h) < 1e-6), { largo: alcance(v, 0) });
const b = new THREE.Box3(), c = new THREE.Box3(), no = []; // (sin la luz que los faros echan en la calle)
  v.mesh.updateWorldMatrix(true, true);
  v.mesh.traverse((o) => { if (!o.isMesh) return; c.setFromObject(o); if (o.material.transparent && c.max.x - c.min.x > 6) no.push(+(c.max.x - c.min.x).toFixed(1)); else b.union(c); });
  check('el tren completo mide', b.max.x - b.min.x > 10 && b.max.x - b.min.x < 21, { largo: b.max.x - b.min.x, luces: no });
}
// ---------- con la física de quien maneja ----------
function corre(gente, seg, maneja, { kmh = 0, suelo = () => 0, cada = null } = {}) {
  const v = nuevo(0), f = arma(claveDe(ID, T), T, { ...valoresDe(claveDe(ID, T), T), gente }), s = specDe(T, handling(T), null, f), q = new FisicaCarro(R, { heightAt: suelo, muros: () => {}, vias: () => [] }, s);
  q.poner(30000, suelo(30000, 30000), 30000, 0, kmh / 3.6, 0);
  const o = { rel: 0, gancho: 0, up: 1, max: 0, roll: 0, sano: true }, max = f.max;
  for (let i = 0; i < seg * 60; i++) {
    const t = i * DT, [gas, dir, freno = false] = maneja(t, v, o);
    q.jala = { x: -T.tren.gancho, f: VG.tiron(v) };
    q.paso(DT, { gas, dir, freno, max, acc: T.acc });
    const u = v.speed; v.pos.x = q.pos.x; v.pos.z = q.pos.z; v.heading = q.heading; v.vel.x = q.vel.x; v.vel.z = q.vel.z; v.accel = (v.speed - u) / DT;
    VG.tickVagones(DT, 0); v.sync(DT);
    o.up = Math.min(o.up, q.up); o.max = Math.max(o.max, v.speed * 3.6); o.gancho = Math.max(o.gancho, gancho(v));
    for (const r of v.vagones) { o.rel = Math.max(o.rel, Math.abs(r.rel)); o.roll = Math.max(o.roll, Math.abs(r.roll)); o.sano = o.sano && [r.ex, r.ez, r.h].every(Number.isFinite); }
    if (cada) cada(t, v, o, q);
  }
  o.v = v; o.fin = v.vagones.map((r) => r.rel); return o;
}
const sinV = ({ v, ...o }) => o, tabla = {};
for (const gente of [1, 10, 33]) {
  const m = {}, a = corre(gente, 30, () => [1, 0], { cada: (t, v) => { for (const k of [30, 50, 70]) if (!m['a' + k] && v.speed * 3.6 >= k) m['a' + k] = t; } });
  let x0 = null, d = 0; corre(gente, 8, () => [-1, 0], { kmh: 60, cada: (t, v) => { x0 ??= v.pos.x; if (v.speed > 0.3) d = v.pos.x - x0; } });
  if (gente === 33) { const o = corre(33, 4, (t) => (t < 0.8 ? [0.6, 1] : [-1, 0]), { kmh: 42, cada: (t, v, o) => { const l = Math.abs(-Math.sin(v.heading) * v.vel.x + Math.cos(v.heading) * v.vel.z); o.lado = Math.max(o.lado || 0, l); o.gira = v.heading; } }); check('lleno, frena saliendo de una curva y no se atraviesa', o.lado < 2.6 && Math.abs(o.gira) < 1.3, { lado: o.lado, gira: o.gira }); }
  tabla[gente] = { ...m, max: a.max, frena60: d, masa: arma(ID, T, { ...valoresDe(ID, T), gente }).masa };
}
console.log('medido, según cuánta gente va:', JSON.stringify(tabla, r3));
check('vacío sale disparado y lleno todavía tiene ganas', tabla[33].a50 < 5.5 && tabla[1].a50 < tabla[33].a50 - 0.8 && tabla[33].max > 75, tabla[33]);
check('lleno se siente pesado: frena en más metros', tabla[33].frena60 > tabla[1].frena60 * 1.1 && tabla[33].frena60 < 32, [tabla[1].frena60, tabla[33].frena60]);
const casos = {
  'curva cerrada, despacio': [() => [0.25, 1], { kmh: 15 }, 1.13], 'curva a 50 km/h': [(t) => [0.4, 0.6], { kmh: 50 }, 1.13], 'volantazos a 60 km/h': [(t) => [0.6, Math.sin(t * 3.2) > 0 ? 1 : -1], { kmh: 60 }, 1.13],
  'frenada en plena curva': [(t) => (t < 1 ? [0.5, 0.6] : [-1, 0.6]), { kmh: 60 }, 1.13], 'freno de mano en la curva': [() => [0, 1, true], { kmh: 55 }, 1.13], 'reversa recta': [(t, v) => [v.speed < -6 ? 0 : -0.7, 0.02 * Math.sin(t)], { kmh: 0 }, 0.35],
  'reversa doblando': [(t, v) => [v.speed < -4 ? 0 : -0.6, 0.7], { kmh: 0 }, 1.0], 'adelante, atrás y adelante, doblando': [(t) => [Math.floor(t / 3) % 2 ? -0.8 : 0.8, Math.sin(t * 0.7)], { kmh: 0 }, 1.13],
};
for (const [n, [f, op, tope]] of Object.entries(casos)) {
  const o = corre(33, 12, f, op);
  check(`${n}: enganchados, sin cruzarse ni volcar`, o.sano && o.gancho < 0.02 && o.rel <= tope && o.up > 0.8 && o.roll < 0.2, sinV(o));
}
{ const o = corre(33, 14, (t) => (t < 4 ? [0.4, 1] : [0.6, 0]), { kmh: 25 }); check('al enderezar, se ponen en fila otra vez', o.fin.every((r) => Math.abs(r) < 0.06), o.fin); }
{ const o = corre(33, 10, () => [1, 0], { suelo: (x) => (x - 30000) * 0.15 }); check('lleno, sube una cuesta del 15 %', o.max > 25, { max: o.max }); }

// ---------- quien maneja ----------
const { boardSpec, planBoard, seatScale, manosVolante } = await import('../src/subir.js');
{ const S = boardSpec(T), p = planBoard(S, S.talla), [a, b] = manosVolante(S, 0.5); check('sube, se sienta adelante a la izquierda y coge el volante', p.T > 0.5 && seatScale(S, 1) > 0.7 && a.x > S.seat.x && b.x > S.seat.x && S.seat.d > 0.2, { T: p.T, asiento: S.seat }); }
check('hay asiento para toda la gente', 1 + (jc.asientos.length - 1) + N * jv.asientos.length >= valoresDe(ID, T).gente, { cabeza: jc.asientos.length, vagon: jv.asientos.length, gente: valoresDe(ID, T).gente });

// ---------- las luces y la gente ----------
G.preparaModelo([jc, new THREE.Texture(), new THREE.Texture()], [jv, new THREE.Texture(), new THREE.Texture()]);
{
  const v = nuevo(); G.updateGusanitos([v], 30000, 30000, 40, null); v.sync(DT);
  const P = [v.mesh.userData.body, ...v.mesh.userData.vagones.map((q) => q.userData.body)];
  check('de cerca: modelo, ruedas y focos en cada pieza', P.every((b, i) => b.userData.nivel === 0 && b.userData.wheels.length === (i ? 2 : 4) && b.userData.focos.length === 2), P.map((b) => b.userData.focos[1].geometry.attributes.position.count));
  v.driver = 'ai'; G.updateGusanitos([v], 30200, 30000, 40, null); check('de lejos: las livianas', P.every((b) => b.userData.nivel === 1 && !(b.userData.wheels || []).some((w) => w.parent)));
  G.updateGusanitos([v], v.vagones[N - 1].x, 30003, 40, null); check('junto al último vagón ya se ve completo', P[0].userData.nivel === 0);
}
// ---------- la canción ----------
const { PISTAS } = await import('../src/sonidos.js'), pi = PISTAS.gusanito, tiempos = ((pi.vuelta[1] - pi.vuelta[0]) * pi.bpm) / 60;
check('la canción se repite en un número entero de compases', Math.abs(tiempos / 4 - Math.round(tiempos / 4)) < 0.02, { tiempos, ...pi });
console.log(bad ? `=== ${bad} fallas` : '=== todo bien'); process.exit(bad ? 1 : 0);
