// Prueba en Node de «Probar» en cada vehículo del panel de administración (src/prueba.js y src/admin.js): cada uno del
// catálogo se arma como sale a la calle (con su color, su versión taxi y sus cargas), arranca, corre y dobla; los de
// emergencia van con sus luces; y los tres puntos de salida están sobre su calle. Uso: node pipeline/smoke-probar.mjs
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
const { LUGARES, salida, creaVehiculo, tipoValido } = await import('../src/prueba.js');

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
for (const L of LUGARES) {
  const p = salida(L), largo = Math.hypot(L.b[0] - L.a[0], L.b[1] - L.a[1]);
  check(`${L.name}: el punto cae dentro de su tramo`, L.u > 5 && L.u < largo - 30, `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
}
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
