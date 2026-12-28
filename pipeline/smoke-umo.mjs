// Prueba rápida de los policías de la UMO en 3D (umo3d.js, umopose.js, umoequipo.js, cordonumo.js), sin navegador: que el modelo pese poco, que en todas sus
// posturas los pies pisen, las manos agarren el escudo y el tolete y nada se estire; y que salgan en sus lugares, en el cordón de la alerta 4 y se vayan.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => { const e = { width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild: (c) => e.children.push(c), textContent: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false } }; e.querySelectorAll = () => [el(), el(), el(), el(), el()]; e.querySelector = () => el(); return e; };
const hud = el(); globalThis.document = { createElement: el, getElementById: (id) => (id === 'hud' ? hud : null), body: el() };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync('public/' + String(u).replace('./', ''), 'utf8')) });
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js'); await MeshoptDecoder.ready;
const { ponUmo, Umos3D, Umo3D, UMO } = await import('../src/umo3d.js');
const { posarUmo, lugar, matrizPieza, POSTURAS, EXTRA, HUESOS, ESCUDO } = await import('../src/umopose.js');
const { NB, cuerpoVacio, matrices, palma } = await import('../src/peatonpose.js');
const { adminPrefs } = await import('../src/adminprefs.js');
const { Police } = await import('../src/police.js');
const { addRoads } = await import('../src/graph.js');
let mal = 0; const check = (n, ok, x = '') => { if (!ok) mal++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${x}`); };

const F = 'public/personajes3d/umo', kb = ['.json', '.webp', '-letras.webp'].reduce((s, f) => s + fs.statSync(F + f).size / 1024, 0);
const j = JSON.parse(fs.readFileSync(F + '.json', 'utf8')), m = ponUmo(j), Z = m.piezas, tri = (p) => p.idx.count / 3;
check('pesa poco', kb < 320, kb.toFixed(0) + ' KB');
check('triángulos', j.ni / 3 <= 7700 && j.ni2 / 3 <= 1800 && tri(Z.cerca) < 2400 && tri(Z.lejos) < 150 && tri(Z.vidrio) < 300, `cerca ${j.ni / 3} + ${tri(Z.cerca)}, lejos ${j.ni2 / 3} + ${tri(Z.lejos)}, transparente ${tri(Z.vidrio)}`);
for (const k of ['cerca', 'lejos', 'vidrio']) { const A = Z[k].attrs; check(`piezas ${k} sin números rotos`, ['position', 'normal', 'uv'].every((q) => A[q].array.every(Number.isFinite)) && A.aHu.array.every((h) => h < HUESOS) && Z[k].idx.array.every((i) => i < A.position.count)); }

const P = m.attrs.position.array, H = m.attrs.aHu.array, W = m.attrs.aPe.array, n = P.length / 3, R = new Float32Array(HUESOS * 12), out = new Float32Array(n * 3);
const ar = new Set(); for (let I = m.cerca.array, i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + ((k + 1) % 3)]; ar.add(a < b ? a * 65536 + b : b * 65536 + a); }
const punto = (h, p) => [0, 1, 2].map((q) => { const r = h * 12 + q * 4; return R[r] * p[0] + R[r + 1] * p[1] + R[r + 2] * p[2] + R[r + 3]; });
const casos = [...Object.keys(POSTURAS).map((p) => [p, 0]), ['guardia', 1], ['alerta', 1], ['firme', 1]];
for (const [pose, anda] of casos) {
  const N = pose + (anda ? ' andando' : ''), G = POSTURAS[pose]; let piso = [9, -9], agarre = 0, largo = 0, nan = 0, alto = 0, baja = 9;
  for (let t = 0; t < 40; t += 1.7) {
    const E = cuerpoVacio(), Fu = posarUmo(E, m.d, { pose, t, k: t * 0.7, anda, fase: t * 0.9 }); lugar(E, 0, 0, 0, 0, 1); matrices(E, m.d, R, 0); for (const p in EXTRA) matrizPieza(E, Fu[p], R, EXTRA[p] * 12);
    let y0 = 9, y1 = -9;
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
      let v = 0; for (let k = 0; k < 4; k++) { const w = W[i * 4 + k] / 255; if (w) { const r = H[i * 4 + k] * 12 + a * 4; v += w * (R[r] * P[i * 3] + R[r + 1] * P[i * 3 + 1] + R[r + 2] * P[i * 3 + 2] + R[r + 3]); } }
      if (!Number.isFinite(v)) nan++; out[i * 3 + a] = v; if (a === 1) { y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    }
    if (!R.every(Number.isFinite)) nan++;
    piso = [Math.min(piso[0], y0), Math.max(piso[1], y0)]; alto = Math.max(alto, y1);
    if (Fu.escudo) { for (const s of [-1, 1]) baja = Math.min(baja, punto(EXTRA.escudo, [0, -ESCUDO.al / 2, s * ESCUDO.an / 2])[1]); if (!G.escudo.borde && !G.suelto) { const a = palma(E, m.d, -1), b = punto(EXTRA.escudo, ESCUDO.mango); agarre = Math.max(agarre, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); } }
    if (G.tolete) { const a = palma(E, m.d, 1), b = [0, 1, 2].map((q) => R[EXTRA.tolete * 12 + q * 4 + 3]); agarre = Math.max(agarre, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
    for (const e of ar) { const a = Math.floor(e / 65536), b = e % 65536, l0 = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), l = Math.hypot(out[a * 3] - out[b * 3], out[a * 3 + 1] - out[b * 3 + 1], out[a * 3 + 2] - out[b * 3 + 2]); largo = Math.max(largo, l - l0); }
  }
  check(`${N}: sin números rotos`, !nan); check(`${N}: las manos agarran`, agarre < 0.025, (agarre * 100).toFixed(1) + ' cm'); check(`${N}: nada se estira`, largo < 0.15, (largo * 100).toFixed(1) + ' cm');
  if (pose !== 'caido') { check(`${N}: los pies pisan`, piso[0] > -0.04 && piso[1] < 0.04, piso.map((v) => v.toFixed(3)).join(' a ')); check(`${N}: el alto`, alto > 1.75 && alto < 1.95, alto.toFixed(2)); if (baja < 9) check(`${N}: el escudo no se hunde`, baja > -0.03, baja.toFixed(2)); }
}

// ---------- en la escena ----------
const sc = new THREE.Scene(), U = new Umos3D(sc, { cap: 6 }), cuadro = () => { sc.updateMatrixWorld(); U.emite(1 / 30); };
const g = new THREE.Group(); for (let i = 0; i < 7; i++) g.add(new Umo3D(100 + i, 5, 20, 1, { pose: Object.keys(POSTURAS)[i % 5] })); sc.add(g);
cuadro(); cuadro(); check('salen los 7: seis con cuerpo y uno de cajas', U.vistos === 6 && U.enCajas === 1, `${U.vistos} y ${U.enCajas}`);
check('en cinco llamadas', U.mallas.length === 5 && U.mallas[4].mesh.material.transparent && U.data.every(Number.isFinite));
g.visible = false; cuadro(); check('escondidos con su grupo', U.vistos === 0); g.visible = true;
adminPrefs.set(UMO.toggle, false); cuadro(); check('apagados en el panel no salen', U.vistos === 0 && !U.mallas.some((l) => l.mesh.visible)); adminPrefs.set(UMO.toggle, true); cuadro(); check('y vuelven', U.vistos === 6);
const t0 = performance.now(); for (let i = 0; i < 300; i++) U.emite(1 / 60); const ms = (performance.now() - t0) / 300 / 6; check('cuesta poco', ms < 0.4, ms.toFixed(3) + ' ms por agente');
sc.remove(g); cuadro(); cuadro(); cuadro(); check('se van con su lugar', U.vistos === 0 && U.puestos.size === 0);

// ---------- el cordón de la alerta 4 ----------
const roads = []; for (let i = -6; i <= 6; i++) for (let k = -6; k < 6; k++) { roads.push({ p: [i * 90, k * 90, i * 90, k * 90 + 90], w: 9, n: 'Calle ' + i, t: 'residential' }, { p: [k * 90, i * 90, k * 90 + 90, i * 90], w: 9, n: 'Avenida ' + i, t: 'residential' }); }
try { addRoads('prueba', roads); } catch (e) { console.log('addRoads', e.message); }
const world = new Proxy({ blocked: () => false }, { get: (t, k) => (k in t ? t[k] : () => false) }), traffic = { vehicles: [], peds: [], addVehicle(v) { this.vehicles.push(v); return v; }, removeVehicle(v) { this.vehicles.splice(this.vehicles.indexOf(v), 1); } };
const pol = new Police(sc, world, traffic, { pos: {}, info: [] }, false), avisos = []; pol.setHUD({ toast: (h) => avisos.push(h) }, null, null);
const K = pol.cordon, yo = { pos: { x: 0, z: 0 }, heading: 0, speed: 3, vehicle: null, sync() {} };
for (let i = 0; i < 200; i++) K.update(0.1, yo); check('sin alerta no hay cordón', !K.sitio && pol.grupos === pol.posts);
pol.level = 4; for (let i = 0; i < 400 && !K.sitio; i++) K.update(0.1, yo);
check('con alerta 4 cierran una calle más adelante', K.sitio && K.sitio.x > 20 && K.officers.length >= 6, K.sitio && `${K.sitio.calle} a ${Math.hypot(K.sitio.x, K.sitio.z).toFixed(0)} m, ${K.officers.length} agentes`);
if (K.sitio) {
  cuadro(); check('se ven', U.vistos + U.enCajas === K.officers.length); check('fight.js y la detención los cuentan', pol.grupos.includes(K));
  const s = K.sitio; yo.pos.x = s.x + s.ux * 25; yo.pos.z = s.z + s.uz * 25; for (let i = 0; i < 80; i++) K.update(0.1, yo);
  check('a pie, avanzan con el visor abajo', K.avance > 6 && K.officers.every((o) => o.mesh.pose === 'alerta'), K.avance.toFixed(1) + ' m'); check('avisan una vez', avisos.filter((a) => /UMO/.test(a)).length === 1);
  const cruza = (sp) => { const carro = { t: { L: 4.4, W: 1.8 }, pos: { x: s.x + s.ux * 45, z: s.z + s.uz * 45 }, heading: Math.atan2(-s.uz, -s.ux), vel: { x: -s.ux * sp, z: -s.uz * sp }, absSpeed: sp }; yo.vehicle = carro; yo.pos = carro.pos; traffic.vehicles = [carro]; let c = 0; pol.crime = () => c++; for (let i = 0; i < 90 * 20 / sp; i++) { carro.pos.x += carro.vel.x / 60; carro.pos.z += carro.vel.z / 60; const b = K.officers.filter((o) => o.down > 0).length; K.update(1 / 60, yo); if (K.officers.filter((o) => o.down > 0).length > b) c += 0; } return c; };
  const golpes = cruza(20), caen = K.officers.filter((o) => o.down > 0); check('un carro los hace apartarse, y al que alcanza lo tumba', golpes < K.officers.length && caen.every((o) => o.mesh.pose === 'caido' && o.mesh.rotation.z > 1), `${golpes} golpeados de ${K.officers.length}`);
  traffic.vehicles = []; yo.vehicle = null; yo.pos = { x: s.x + s.ux * 30, z: s.z + s.uz * 30 }; for (let i = 0; i < 200; i++) K.update(0.1, yo); check('se levantan', K.officers.every((o) => !o.down && Math.abs(o.mesh.rotation.z) < 0.01));
  pol.level = 0; for (let i = 0; i < 300; i++) K.update(0.1, yo); check('sin alerta descansan', K.sitio && K.officers.every((o) => o.mesh.pose === 'descanso'));
  yo.pos.x += 400; K.update(0.1, yo); cuadro(); cuadro(); cuadro(); check('y se van', !K.sitio && !K.officers.length && U.vistos === 0);
}
U.dispose(); check('se libera', !sc.userData.umos && !sc.children.some((o) => /^umo/.test(o.name)));
console.log(mal ? `\n${mal} fallas` : '\nTodo bien'); process.exit(mal ? 1 : 0);
