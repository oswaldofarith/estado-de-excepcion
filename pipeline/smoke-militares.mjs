// Prueba rápida de los militares en 3D (militares3d.js, militarpose.js, fusil.js), sin navegador: que el modelo pese poco, que en todas sus posturas
// los pies pisen, las manos agarren el fusil y nada se estire; y que salgan en sus lugares, sigan a su camioneta y se vayan con ella.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js'); await MeshoptDecoder.ready;
const { ponMilitar, Militares3D, Soldado3D, MILITAR } = await import('../src/militares3d.js');
const { posarMilitar, lugar, matrizFusil, POSTURAS } = await import('../src/militarpose.js');
const { NB, cuerpoVacio, matrices } = await import('../src/peatonpose.js');
const { fusil, AGARRE } = await import('../src/fusil.js');
const { adminPrefs } = await import('../src/adminprefs.js');
const { escuadra } = await import('../src/police.js');
const { CAR_TYPES } = await import('../src/actors.js');
let mal = 0; const check = (n, ok, x = '') => { if (!ok) mal++; console.log(`${ok ? 'ok   ' : 'FALLA'} ${n} ${x}`); };

const F = 'public/personajes3d/militar', kb = ['.json', '.webp', '-fusil.webp'].reduce((s, f) => s + fs.statSync(F + f).size / 1024, 0);
const j = JSON.parse(fs.readFileSync(F + '.json', 'utf8')), m = ponMilitar(j), f = fusil();
check('pesa poco', kb < 300, kb.toFixed(0) + ' KB');
check('triángulos', j.ni / 3 <= 7700 && j.ni2 / 3 <= 1800 && f.idx.length / 3 <= 700, `cerca ${j.ni / 3}, lejos ${j.ni2 / 3}, fusil ${f.idx.length / 3}`);

const P = m.attrs.position.array, H = m.attrs.aHu.array, W = m.attrs.aPe.array, n = P.length / 3, R = new Float32Array(NB * 12 + 12), out = new Float32Array(n * 3);
// las aristas de la malla: en ninguna postura una se puede estirar mucho
const ar = new Set(); for (const I of [m.cerca.array]) for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + ((k + 1) % 3)]; ar.add(a < b ? a * 65536 + b : b * 65536 + a); }
for (const pose of Object.keys(POSTURAS)) {
  let piso = [9, -9], agarre = 0, largo = 0, nan = 0, alto = 0, baja = 9;
  for (let t = 0; t < 40; t += 1.7) {
    const E = cuerpoVacio(), Fu = posarMilitar(E, m.d, { pose, t, k: t * 0.7 }); lugar(E, 0, 0, 0, 0, 1); matrices(E, m.d, R, 0); matrizFusil(E, Fu, R, NB * 12);
    let y0 = 9, y1 = -9;
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
      let v = 0; for (let k = 0; k < 4; k++) { const w = W[i * 4 + k] / 255; if (w) { const r = H[i * 4 + k] * 12 + a * 4; v += w * (R[r] * P[i * 3] + R[r + 1] * P[i * 3 + 1] + R[r + 2] * P[i * 3 + 2] + R[r + 3]); } }
      if (!Number.isFinite(v)) nan++; out[i * 3 + a] = v; if (a === 1) { y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    }
    piso = [Math.min(piso[0], y0), Math.max(piso[1], y0)]; alto = Math.max(alto, y1);
    for (let i = 0; i < f.pos.length; i += 3) baja = Math.min(baja, R[NB * 12 + 4] * f.pos[i] + R[NB * 12 + 5] * f.pos[i + 1] + R[NB * 12 + 6] * f.pos[i + 2] + R[NB * 12 + 7]);
    // la palma de cada mano, en su sitio del fusil
    for (const [h, g, s] of [[5, AGARRE.izq, -1], [7, AGARRE.der, 1]]) {
      const bi = [0, 1, 2].map((a) => m.d.J[h * 3 + a] + m.d.palma[a] * (a === 2 ? s : 1)), en = (r, v) => [0, 1, 2].map((a) => R[r * 12 + a * 4] * v[0] + R[r * 12 + a * 4 + 1] * v[1] + R[r * 12 + a * 4 + 2] * v[2] + R[r * 12 + a * 4 + 3]);
      const a = en(h, bi), b = en(NB, g); agarre = Math.max(agarre, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
    for (const e of ar) { const a = Math.floor(e / 65536), b = e % 65536, l0 = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), l = Math.hypot(out[a * 3] - out[b * 3], out[a * 3 + 1] - out[b * 3 + 1], out[a * 3 + 2] - out[b * 3 + 2]); largo = Math.max(largo, l - l0); }
  }
  check(`${pose}: sin números rotos`, !nan); check(`${pose}: los pies pisan`, piso[0] > -0.03 && piso[1] < 0.03, piso.map((v) => v.toFixed(3)).join(' a '));
  check(`${pose}: las manos agarran el fusil`, agarre < 0.02, (agarre * 100).toFixed(1) + ' cm'); check(`${pose}: nada se estira`, largo < 0.13, (largo * 100).toFixed(1) + ' cm');
  check(`${pose}: el alto`, pose === 'sentado' ? alto < 1.55 : alto > 1.75 && alto < 1.9, alto.toFixed(2)); check(`${pose}: el fusil no toca el piso`, baja > 0.35, baja.toFixed(2));
}

// ---------- en la escena ----------
const sc = new THREE.Scene(), M3 = new Militares3D(sc, { cap: 6 }), cuadro = () => { sc.updateMatrixWorld(); M3.emite(1 / 30); };
const lugarFijo = new THREE.Group(); for (let i = 0; i < 3; i++) lugarFijo.add(new Soldado3D(100 + i, 5, 20, 1)); sc.add(lugarFijo);
const carro = new THREE.Group(), esc = escuadra(CAR_TYPES.mil_poer.model); carro.add(esc); carro.position.set(-30, 2, 8); sc.add(carro);
cuadro(); cuadro(); check('salen los 7: seis con cuerpo y uno de cajas', M3.vistos === 6 && M3.enCajas === 1, `${M3.vistos} y ${M3.enCajas}`);
const fila = (i) => { const o = i * (NB + 1) * 12; let x = 0; return [3, 7, 11].map((k) => M3.data[o + NB * 12 + k]); };
carro.position.x = 50; M3.emite(1 / 30); check('van con su camioneta en el mismo cuadro', [0, 1, 2, 3, 4, 5].some((i) => Math.abs(fila(i)[0] - 50) < 3), '');
esc.visible = false; cuadro(); check('escondidos con su grupo', M3.vistos === 3 && M3.enCajas === 0, M3.vistos); esc.visible = true;
sc.remove(carro); cuadro(); cuadro(); cuadro(); check('se van con su camioneta', M3.vistos === 3 && M3.puestos.size === 3, M3.puestos.size);
adminPrefs.set(MILITAR.toggle, false); cuadro(); check('apagados en el panel no salen', M3.vistos === 0 && !M3.mallas.some((l) => l.mesh.visible)); adminPrefs.set(MILITAR.toggle, true); cuadro(); check('y vuelven', M3.vistos === 3);
let t0 = performance.now(); for (let i = 0; i < 300; i++) M3.emite(1 / 60); const ms = (performance.now() - t0) / 300 / 3; check('cuesta poco', ms < 0.4, ms.toFixed(3) + ' ms por soldado');
M3.dispose(); check('se libera', sc.children.length === 1 && !sc.userData.militares);
console.log(mal ? `\n${mal} fallas` : '\nTodo bien'); process.exit(mal ? 1 : 0);
