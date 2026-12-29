// Prueba en Node del tráiler en 3D hecho con la lámina (src/trailer3d.js, trailer.js, parked.js):
// 1) los archivos traen todas las piezas, con las medidas que usa el juego y sin pasarse de peso;
// 2) cerca usa el modelo entero con sus doce ruedas y lejos el liviano; con y sin contenedor son el mismo cabezal y chasis;
// 3) las ruedas tocan el suelo, giran con el camino y las de adelante doblan;
// 4) en la curva el perno del chasis no se despega de la quinta rueda, y el contenedor no toca la cabina;
// 5) los parqueados y los de la calle usan el modelo; la puerta del chofer está donde la tiene el modelo.
// node pipeline/smoke-trailer3d.mjs
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const ok = (c, m, x = '') => { if (!c) bad++; console.log(`${c ? 'ok   ' : 'FALLA'} ${m} ${x}`); };
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
const T3 = await import('../src/trailer3d.js');
const { RIG_SPAN } = await import('../src/trailer.js');
const { specOf } = await import('../src/puerta.js');
const { RIG3D } = T3, cerca = (a, b, e = 0.02) => Math.abs(a - b) < e;

// ---------- 1) los archivos ----------
const dir = new URL('../public/carros3d/', import.meta.url), lee = (n) => JSON.parse(fs.readFileSync(new URL(n + '.json', dir), 'utf8'));
const jc = lee('trailer_cabezal'), jr = lee('trailer_remolque');
ok(cerca(jc.L, RIG3D.L) && cerca(jc.H, RIG3D.H) && cerca(-jc.hitch[0], RIG3D.HITCH) && cerca(jr.perno, RIG3D.TRAIL) && cerca(jr.L, RIG3D.LEN), 'las medidas son las mismas en los archivos y en el juego', `${jc.L} ${jc.H} ${jc.hitch[0]} ${jr.perno} ${jr.L}`);
const kb = fs.readdirSync(dir).filter((f) => f.startsWith('trailer_')).reduce((a, f) => a + fs.statSync(new URL(f, dir)).size, 0) / 1024;
ok(kb < 1650, 'lo que se baja, cabezal, chasis y contenedor', `${kb.toFixed(0)} KB`);
const tc = (k) => jc.parts[k].ni / 3, tr = (k) => jr.parts[k].ni / 3;
const cercaT = tc('body') + 2 * tc('wf') + 4 * tc('wr') + tr('body') + tr('cont') + 6 * tr('wt'), lejosT = tc('far') + tr('far') + tr('contfar');
ok(cercaT < 38000 && lejosT < 4700, 'triángulos de cerca y de lejos', `${cercaT} ${lejosT}`);
const suelo = (j, k) => j.parts[k].min[1];
ok(Math.abs(suelo(jc, 'wf')) < 0.53 && ['wf', 'wr'].every((k) => cerca(jc.wheel.r + suelo(jc, k), 0, 0.02)) && cerca(jr.wheel.r + suelo(jr, 'wt'), 0, 0.02), 'las ruedas llegan al suelo', `${(jc.wheel.r + suelo(jc, 'wf')).toFixed(3)} ${(jc.wheel.r + suelo(jc, 'wr')).toFixed(3)} ${(jr.wheel.r + suelo(jr, 'wt')).toFixed(3)}`);
ok(suelo(jc, 'far') > -0.02 && suelo(jr, 'far') > -0.02 && jc.parts.body.min[1] > 0.1, 'y nada queda bajo el suelo');

// ---------- 2) distancias ----------
const plano = { blocked: () => false, collide: (p, r, out) => { if (out) out.hit = false; }, elev: null };
const X = 30000, Z = 30000, nuevo = (t = 'trailer40', h = 0.4) => new Vehicle(plano, t, X, Z, h), lod = (v, d) => T3.lodTrailer(v, v.pos.x + Math.cos(v.heading) * d, v.pos.z + Math.sin(v.heading) * d);
{
  const v = nuevo('rig_p0'), g = v.mesh.userData.body.geometry; lod(v, 5);
  const [q] = CAR_TYPES.rig_p0.parkGeo(); q.computeBoundingBox(); const l = q.boundingBox.max.x - q.boundingBox.min.x;
  ok(v.mesh.userData.body.geometry === g && cerca(l, CAR_TYPES.rig_p0.pl, 0.3), 'mientras no llega el modelo se ve el de cajas, del mismo largo', l.toFixed(1));
  ok(CAR_TYPES.rig_p0.parkGeo()[0].isBufferGeometry && !CAR_TYPES.rig_p0.espera(), 'y los parqueados también');
}
const mC = new THREE.MeshLambertMaterial(), mR = new THREE.MeshLambertMaterial();
T3.ponTrailer(jc, jr, mC, mR);
const con = nuevo('rig_p0'), sin = nuevo('rig_p10'), U = (v) => v.mesh.userData, ud = (v) => U(v).body.userData, cola = (v) => U(v).rear.userData.body;
const tris = (m) => { let n = 0; m.traverse((o) => { if (o.isMesh && (o.material === mC || o.material === mR)) n += o.geometry.index.count / 3; }); return n; };
lod(con, 5); lod(sin, 5);
ok(ud(con).wheels.length === 6 && cola(con).userData.wheels.length === 6 && ud(con).rigLv === 1, 'cerca: el modelo entero con sus doce ruedas', String(tris(con.mesh)));
ok(tris(con.mesh) - tris(sin.mesh) === tr('cont') && U(con).body.geometry === U(sin).body.geometry, 'sin contenedor es el mismo, menos el contenedor', String(tris(sin.mesh)));
ok(U(con).body.children.some((c) => c.geometry === T3.trailerListo().cab.g.head) && cola(con).children.some((c) => c.geometry === T3.trailerListo().rem.g.tail), 'y sus luces en su lugar');
lod(con, 60); ok(ud(con).rigLv === 1, 'a 60 m todavía no cambia (para que no titile)');
lod(con, 90); ok(ud(con).rigLv === 2 && !ud(con).wheels && !cola(con).userData.wheels && tris(con.mesh) === lejosT, 'lejos: el liviano', String(tris(con.mesh)));
ok(ud(nuevo()).rigLv === 2, 'uno nuevo ya sale con el modelo');
{ // un golpe que recibió de lejos no lo deja con pocas caras de cerca
  const u = ud(con), b = U(con).body; u.origGeo = b.geometry; u.dentGeo = b.geometry.clone(); b.geometry = u.dentGeo;
  lod(con, 100); const queda = b.geometry === u.dentGeo; lod(con, 5);
  ok(queda && !u.dentGeo && u.rigLv === 1, 'abollado de lejos: de cerca vuelve a tener su modelo');
}
{
  T3.fueraTrailer(con); T3.fueraTrailer(sin);
  const w = [5, 10, 15, 20, 25, 30].map((x) => new Vehicle(plano, 'trailer40', X + x, Z, 0)), pasa = () => { for (let i = 0; i < 2; i++) for (const q of w) T3.lodTrailer(q, X, Z); return w.map((q) => ud(q).rigLv).join(''); };
  const a = pasa(); w[5].driver = 'player'; const b = pasa(); T3.setTrailerLejos(38, 1); w[5].driver = null; T3.fueraTrailer(w[5]); const c = pasa(); T3.setTrailerLejos(55, 4);
  const unos = (q) => q.split('1').length - 1;
  ok(unos(a) === 4 && b[5] === '1' && unos(b) <= 5 && unos(c) === 1, 'con seis juntos, cuatro enteros; en el celular, uno', `${a} ${b} ${c}`);
  for (const q of w) T3.fueraTrailer(q);
}

// ---------- 3) las ruedas ----------
{
  const v = nuevo('rig_p0', 0); lod(v, 0); v.driver = 'player';
  const ws = ud(v).wheels, w0 = ws.map((w) => w.rotation.z);
  ok(ws[0].position.z > 0.9 && ws[1].position.z < -0.9 && ws[0].userData.front && ws[1].userData.front && !ws[2].userData.front && ws[0].position.x > 2.5, 'en orden: adelante derecha, adelante izquierda y los dos ejes de atrás');
  for (let k = 0; k < 30; k++) { v.pos.x += 0.1; v.vel.x = 6; v.steerVis = 0.4; v.sync(1 / 60); }
  v.mesh.updateMatrixWorld(true);
  let bajo = 9, alto = -9; const p = new THREE.Vector3();
  for (const w of [...ws, ...cola(v).userData.wheels]) { let m = 9; const a = w.geometry.attributes.position; for (let i = 0; i < a.count; i++) m = Math.min(m, p.fromBufferAttribute(a, i).applyMatrix4(w.matrixWorld).y); bajo = Math.min(bajo, m - v.mesh.position.y); alto = Math.max(alto, m - v.mesh.position.y); }
  ok(bajo > -0.03 && alto < 0.03, 'las doce tocan el suelo', `${bajo.toFixed(3)} ${alto.toFixed(3)}`);
  ok(cola(v).userData.wheels.every((w) => w.rotation.z === (ud(v).spin || 0)), 'las del remolque giran igual que las del cabezal', String(ud(v).spin));
}

// ---------- 4) la curva ----------
{
  const v = nuevo('trailer40', 0); let peor = 0, perno = 0, toca = -99;
  for (let k = 0; k < 900; k++) {
    const h = (v.heading += k < 260 ? 0.012 : k < 700 ? -0.009 : 0.004);
    v.pos.x += Math.cos(h) * 0.12; v.pos.z += Math.sin(h) * 0.12; v.vel.x = Math.cos(h) * 7; v.vel.z = Math.sin(h) * 7;
    v.sync();
    const c = Math.cos(h), s = Math.sin(h), rc = Math.cos(v.rear.h), rs = Math.sin(v.rear.h), rel = Math.atan2(Math.sin(v.rear.h - h), Math.cos(v.rear.h - h));
    peor = Math.max(peor, Math.abs(rel));
    perno = Math.max(perno, Math.hypot(v.rear.x + rc * RIG3D.TRAIL - (v.pos.x - c * RIG3D.HITCH), v.rear.z + rs * RIG3D.TRAIL - (v.pos.z - s * RIG3D.HITCH)));
    // la cara de adelante del contenedor contra la espalda de la cabina (el dormitorio termina en x -0,55)
    for (const z of [-1.22, 0, 1.22]) { const ex = v.rear.x + rc * 6.07 - rs * z - v.pos.x, ez = v.rear.z + rs * 6.07 + rc * z - v.pos.z; toca = Math.max(toca, ex * c + ez * s); }
  }
  ok(perno < 0.02, 'el perno no se despega de la quinta rueda', perno.toFixed(3));
  ok(peor > 0.6 && peor <= 1.301, 'y el remolque dobla', `${(peor * 57.3).toFixed(0)}°`);
  console.log(`     lo más adelante que llega el contenedor en el marco del cabezal: x ${toca.toFixed(2)}`);
  const B = jc.parts.body, D = T3.trailerListo().cab.g.body.attributes.position; let esp = 9;
  for (let i = 0; i < D.count; i++) if (D.getY(i) > 1.6) esp = Math.min(esp, D.getX(i));
  ok(toca < esp + 0.02, 'el contenedor no toca la cabina', `espalda de la cabina en x ${esp.toFixed(2)}`);
}

// ---------- 5) parqueados, calle y puerta ----------
for (const [k, box] of [['rig_p0', true], ['rig_p10', false]]) {
  const t = CAR_TYPES[k], [g, m] = t.parkGeo(); g.computeBoundingBox();
  const b = g.boundingBox;
  ok(Array.isArray(m) && g.groups.length === 2 && cerca(b.max.x - b.min.x, t.pl, 0.15) && cerca((b.max.x + b.min.x) / 2, t.po, 0.1) && (b.max.y > 3.8), `${k}: parqueado, una sola malla del largo que dice`, `${(b.max.x - b.min.x).toFixed(2)} ${t.pl.toFixed(2)} centro ${t.po.toFixed(2)}`);
  ok(!t.espera() && ud({ mesh: t.completo() }).rigLv === 1 && !!t.completo().userData.pinta.box === box, `${k}: entero para el panel, ${box ? 'con' : 'sin'} contenedor`);
}
ok(cerca(RIG_SPAN[0], 4.02) && cerca(RIG_SPAN[1], 14.21, 0.03), 'la planta de los patios tiene su largo', RIG_SPAN.join(' '));
{ let s = 0; for (let i = 0; i < 400; i++) if (!nuevo().mesh.userData.pinta.box) s++; ok(s > 45 && s < 125, 'en la calle salen con y sin contenedor', `${s} de 400 sin`); }
{ const v = nuevo('rig_p0', 0); lod(v, 0); const S = specOf(v); ok(cerca(S.hx, 1.95) && S.y0 > 1.1 && S.y1 < 2.8 && S.d > 0.8 && S.d < 1, 'la puerta del chofer está en la puerta del modelo', JSON.stringify(S)); }
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
