// Prueba en Node de «Probar» en cada vehículo del panel de administración (src/prueba.js y src/admin.js): cada uno del
// catálogo se arma como sale a la calle (con su color, su versión taxi y sus cargas), arranca, corre y dobla; los de
// emergencia van con sus luces; y los puntos de salida están sobre su calle o, en los
// cerros, en terreno plano y despejado, con ocho vehículos distintos manejados sobre el relieve. Uso: node pipeline/smoke-probar.mjs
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
globalThis.fetch = async (u) => { const t = fs.readFileSync(pub(String(u).replace(/^\.\//, '')), 'utf8'); return { ok: true, json: async () => JSON.parse(t) }; };
THREE.TextureLoader.prototype.loadAsync = async () => { const t = new THREE.Texture(); t.image = { width: 2048, height: 2048 }; return t; };
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { setDetailTex } = await import('../src/car3d.js');
if (setDetailTex) setDetailTex(4096);
const { CAR_TYPES } = await import('../src/actors.js');
const { Admin } = await import('../src/admin.js');
const { carColors } = await import('../src/carmodels.js');
const { LUGARES, MODOS, salida, creaVehiculo, tipoValido } = await import('../src/prueba.js');

const a = Object.create(Admin.prototype);
a.getLandmarks = () => null;
a.view = { taxi: false, paint: null, carga: '' };
a.catalog();
const autos = a.items.filter((i) => i.tab === 'car');
check('hay vehículos en el catálogo', autos.length > 80, autos.length);

const world = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { if (out) out.hit = false; }, elev: null };
let n = 0, lento = [1e9, ''], vel = [0, ''];
const luces = [];
for (const it of autos) {
  const m = it.m, casos = [{ paint: it.toggle ? carColors(m.id)[0] || null : '#3366cc' }];
  if (m && !it.lock && m.o.tx) casos.push({ taxi: true });
  if (m && !it.lock) for (const c of m.o.cargas || []) casos.push({ carga: c });
  for (const c of casos) {
    a.view = { taxi: false, paint: null, carga: '', ...c };
    let s, err = '';
    try {
      s = a.paraProbar(it);
      if (!s || !tipoValido(s.tipo)) throw new Error('sin tipo: ' + JSON.stringify(s));
      if (c.taxi && s.tipo !== m.id + '_tx') throw new Error('no salió taxi');
      if (c.carga && s.tipo !== m.id + '_' + c.carga) throw new Error('salió sin la carga');
      const v = creaVehiculo(world, s, 0, 0, 0);
      if (v.type !== s.tipo && v.t !== CAR_TYPES[s.tipo]) throw new Error('es otro vehículo');
      v.driver = 'player';
      for (let i = 0; i < 240; i++) { v.drive(1 / 60, 1, 0, false); if (v.flash) v.flash(i / 60); }
      const w = v.absSpeed, x = v.pos.x;
      if (!(w > 3) || !(x > 4) || Math.abs(v.pos.z) > 1) throw new Error(`no avanza derecho (${w.toFixed(1)} m/s, ${x.toFixed(1)} m)`);
      for (let i = 0; i < 90; i++) v.drive(1 / 60, 0.5, 1, false);
      if (!(Math.abs(v.heading) > 0.15)) throw new Error('no dobla');
      if (![v.pos.x, v.pos.z, v.heading].every(Number.isFinite)) throw new Error('números raros');
      if (w < lento[0]) lento = [w, it.name]; if (w > vel[0]) vel = [w, it.name];
      if (v.police || v.fire || v.amb) luces.push(s.tipo);
      n++;
    } catch (e) { err = String(e.message || e); }
    if (err) check(`${it.name} (${it.id}) ${JSON.stringify(c)}`, false, err);
  }
}
check('todos arrancan, corren derecho y doblan', n >= autos.length && !bad, `${n} pruebas; el más lento en 4 s, ${lento[1]} a ${(lento[0] * 3.6).toFixed(0)} km/h; el más rápido, ${vel[1]} a ${(vel[0] * 3.6).toFixed(0)} km/h`);
check('los de emergencia van con sus luces', ['cisterna', 'ambulancia'].every((k) => luces.includes(k)) && luces.some((k) => k.startsWith('pol_')) && luces.includes('moto_policia'), luces.join(' '));

// ---------- los puntos de salida ----------
// con el relieve, las casas, el agua y los árboles del mapa: apoyado y derecho, despejado para el más largo y con lo que promete
const J = (f) => JSON.parse(fs.readFileSync(pub('data/' + f), 'utf8'));
const buf = fs.readFileSync(pub('data/terrain.bin')), otro = globalThis.fetch;
globalThis.fetch = async (u) => (/terrain\.bin/.test(u) ? { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) } : otro(u));
const { loadTerrain, heightAt } = await import('../src/terrain.js');
await loadTerrain('data/');
const man = J('manifest.json').chunks, agua = J('water.json'), C = 200, reg = {}, { World } = await import('../src/world.js');
const cuadro = (i, j) => { const f = `${Math.floor(i / 4)}_${Math.floor(j / 4)}`; if (!(f in reg)) try { reg[f] = J(`regions/${f}.json`); } catch { reg[f] = {}; } return reg[f][`${i}_${j}`]; };
const dentro = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod;
await R.init();
const { handling } = await import('../src/actors.js'), { specDe, FisicaCarro } = await import('../src/rapierfisica.js'), { fichaDe } = await import('../src/fichas.js');
const env = { heightAt, muros: () => {}, vias: () => [] }, DT = 1 / 60;
const VARIOS = ['m_chevrolet_aveo', 'm_toyota_hilux', 'm_chevrolet_vitara_4x4', 'm_lada_niva', 'm_toyota_land_cruiser_fj40', 'm_jeep_cj_5_v8', 'm_chevrolet_blazer_k5', 'm_ford_f_350', 'm_chevrolet_c10_silverado', 'm_ford_mustang_gt', 'm_chevrolet_impala_64', 'm_aymesa_condor', 'm_datsun_1200', 'm_datsun_1200_chatarrera', 'm_datsun_1200_cocos', 'm_chiva_fiestera', 'bus_urbano', 'camion', 'rig_p0', 'moto_c1121f'].filter((k) => CAR_TYPES[k]);
check('de entrada salen otros vehículos sin personas, y se puede cambiar', MODOS.map((m) => m.g).join() === '2,1,0');
check('un punto del mapa sale donde se encontró sitio', salida({ id: 'mapa', d: { x: 5, z: 6 }, pos: { x: 1, z: 2, h: 3 } }).h === 3 && salida({ id: 'mapa', d: { x: 5, z: 6 }, road: { x: 7, z: 8, d: 3 } }).x === 7);
check('ocho lugares, con nombre propio cada uno', LUGARES.length === 8 && new Set(LUGARES.map((l) => l.id)).size === 8 && new Set(LUGARES.map((l) => l.name)).size === 8);
const SUBE = { mapasingue: 0.24, penon: 0.18, joya: 0.25, grande: 0.25, costa: 0.4 }; // lo mínimo que tiene su subida
for (const L of LUGARES) {
  const p = salida(L), c = Math.cos(p.h), s = Math.sin(p.h), en = (u, w) => [p.x + c * u - s * w, p.z + s * u + c * w], y = (u, w = 0) => heightAt(...en(u, w));
  if (!L.monte) { const largo = Math.hypot(L.b[0] - L.a[0], L.b[1] - L.a[1]); check(`${L.name}: el punto cae dentro de su tramo`, L.u > 5 && L.u < largo - 30, `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`); }
  if (!(L.id in SUBE)) continue;
  const largo = (y(8) - y(-8)) / 16, lado = Math.max(...[-8, 0, 8].map((u) => Math.abs(y(u, 1.5) - y(u, -1.5)) / 3));
  check(`${L.name}: se sale casi plano`, Math.abs(largo) < 0.1 && lado < 0.08, `${(largo * 100).toFixed(0)} % a lo largo, ${(lado * 100).toFixed(0)} % de lado`);
  let max = 0; for (let u = 10; u < 150; u += 10) max = Math.max(max, (y(u + 10) - y(u)) / 10);
  check(`${L.name}: adelante hay una subida de verdad`, max >= SUBE[L.id] && y(150) - y(0) > 15, `hasta ${(max * 100).toFixed(0)} %, ${(y(150) - y(0)).toFixed(0)} m más arriba a los 150 m`);
  const casas = [], troncos = [];
  for (let i = Math.floor((p.x - 200) / C); i <= Math.floor((p.x + 200) / C); i++) for (let j = Math.floor((p.z - 200) / C); j <= Math.floor((p.z + 200) / C); j++) {
    const q = `${i}_${j}` in man ? cuadro(i, j) : null, t = q && !(q.monte && !q.trees.length) ? q.trees : World.prototype.matorral.call({ C }, { i, j });
    if (q) casas.push(...q.buildings);
    for (let k = 0; k < t.length; k += 2) { const dx = t[k] - p.x, dz = t[k + 1] - p.z; troncos.push([dx * c + dz * s, -dx * s + dz * c]); }
  }
  const mal = [];
  for (let u = -20; u <= 60; u += 2) for (const w of [-3.5, 0, 3.5]) { const [x, z] = en(u, w); if (casas.some((b) => dentro(x, z, b.p))) mal.push(`casa a ${u} m`); if (agua.some((b) => dentro(x, z, b.p))) mal.push(`agua a ${u} m`); }
  if (L.monte) for (const [u, w] of troncos) if (u > -14 && u < 25 && Math.abs(w) < 3) mal.push(`árbol a ${u.toFixed(0)} m`);
  check(`${L.name}: despejado para un bus o un tráiler`, !mal.length, mal.slice(0, 4).join(', '));
  const no = [], hizo = [];
  for (const id of VARIOS) {
    const t = CAR_TYPES[id], f = new FisicaCarro(R, env, specDe(t, handling(t), null, fichaDe(id, t))), k = { dir: 0, max: f.s.ficha.max, freno: false };
    f.poner(p.x, heightAt(p.x, p.z), p.z, p.h, 0, 0);
    for (let i = 0; i < 120; i++) f.paso(DT, { ...k, gas: 0 });
    const roda = Math.hypot(f.pos.x - p.x, f.pos.z - p.z), up = f.up, y0 = f.pos.y; let min = 1, d = 0, alto = y0;
    for (let i = 0; i < 60 * 20 && d < 90; i++) { f.paso(DT, { ...k, gas: 1 }); min = Math.min(min, f.up); alto = Math.max(alto, f.pos.y); d = Math.max(d, (f.pos.x - p.x) * c + (f.pos.z - p.z) * s); }
    f.destruir();
    if (roda > 0.4 || up < 0.985 || min < 0.75 || d < 60 || alto - y0 < 4) no.push(`${id}: rueda ${roda.toFixed(2)} m, derecho ${up.toFixed(3)}, el más ladeado ${min.toFixed(2)}, ${d.toFixed(0)} m, sube ${(alto - y0).toFixed(0)}`);
    hizo.push((alto - y0).toFixed(0));
  }
  if (L.monte) for (const id of ['m_chevrolet_vitara_4x4', 'm_lada_niva', 'm_toyota_land_cruiser_fj40', 'm_jeep_cj_5_v8', 'm_chevrolet_blazer_k5', 'm_ford_f_350']) { // y dieciséis segundos a fondo sin soltar ni girar: un 4x4 llega mucho más arriba, y tiene que seguir sobre sus llantas
    const t = CAR_TYPES[id], f = new FisicaCarro(R, env, specDe(t, handling(t), null, fichaDe(id, t))), k = { dir: 0, max: f.s.ficha.max, freno: false };
    f.poner(p.x, heightAt(p.x, p.z), p.z, p.h, 0, 0);
    let min = 1; const y0 = f.pos.y;
    for (let i = 0; i < 60 * 16; i++) { f.paso(DT, { ...k, gas: 1 }); min = Math.min(min, f.up); }
    check(`${L.name}: ${t.name || id} a fondo hasta lo alto no se vuelca`, min > 0.65, `el más ladeado ${min.toFixed(2)}, sube ${(f.pos.y - y0).toFixed(0)} m`);
    f.destruir();
  }
  check(`${L.name}: ${VARIOS.length} vehículos distintos se quedan quietos, arrancan y suben sin volcarse`, VARIOS.length === 20 && !no.length, no.join(' / ') || `suben ${hizo.join(', ')} m`);
}
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
