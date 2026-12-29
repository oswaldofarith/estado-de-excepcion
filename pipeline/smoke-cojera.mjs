// Prueba en Node de la cojera (src/cojera.js, player.js, input.js, damage.js): al bajarse de un vehículo que se dañó en un
// choque fuerte con el personaje adentro, cojea 30 segundos y no puede correr; después camina y corre como siempre.
// Uso: node pipeline/smoke-cojera.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), addEventListener() {}, getElementById: () => null, querySelector: () => null, body: { classList: { add() {}, remove() {}, toggle() {} } } };
globalThis.window ??= globalThis;
const oyen = {};
globalThis.addEventListener = (t, f) => (oyen[t] ??= []).push(f);
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const THREE = await import('three');
const { Vehicle } = await import('../src/actors.js');
await import('../src/carmodels.js'); await import('../src/propcars.js'); await import('../src/mototaxi.js');
const { Player } = await import('../src/player.js');
const { Damage } = await import('../src/damage.js');
const { COJERA, Cojera } = await import('../src/cojera.js');
const { setGenteK } = await import('../src/gente.js');
const { input, pollInput } = await import('../src/input.js');
const { handleActions } = await import('../src/keyboard.js');
let fails = 0;
const malas = [];
const check = (name, ok, extra = '') => { if (!ok) { fails++; malas.push(`${name} ${extra}`); } console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const tecla = (code, tipo = 'keydown') => { for (const f of oyen[tipo] || []) f({ code, timeStamp: reloj, preventDefault() {} }); };
const DT = 1 / 60;
let reloj = 1000;
performance.now = () => reloj;
const world = { blocked: () => false, collide(p, r, out) { if (out) out.hit = false; return out; }, elev: null };
const traffic = { vehicles: [], peds: [] };
const scene = { add() {}, remove() {} };
const avisos = [];
const hud = { flash: (t) => avisos.push(t) };
const P = new Player(scene, world, traffic, 0, 0);
const damage = new Damage(scene);
damage.onGolpe = (v, imp, d) => P.cojera.choca(v, imp, d); // como en main.js
const cuadro = () => { reloj += DT * 1000; pollInput(); handleActions(P, hud, null, null); P.update(DT); damage.update(DT, traffic.vehicles, P); };
const corre = (seg, f) => { for (let i = 0; i < Math.round(seg * 60); i++) { cuadro(); if (f) f(i / 60); } };
// un carro nuevo, con el personaje manejando
const maneja = (tipo = 'propio') => {
  const v = new Vehicle(world, tipo, 0, 0, 0);
  v.willBurn = false; traffic.vehicles = [v]; v.driver = 'player';
  Object.assign(P, { vehicle: v, entering: null, leaving: null, speed: 0 }); P.mesh.visible = false; P.pos.x = P.pos.z = 0;
  corre(0.2); return v;
};
const golpe = (v, imp) => { v.bump(imp, v.pos.x + v.t.L / 2, v.pos.z, -1, 0); corre(0.1); v.vel.x = v.vel.z = 0; };
const baja = () => { const r = P.toggleCar(); corre(1.5); return r; };
const sano = () => { P.cojera.cura(); P.vehicle = null; P.entering = null; P.leaving = null; input.runToggle = false; tecla('KeyW', 'keyup'); corre(1); avisos.length = 0; };

// ---------- qué choques cuentan ----------
{
  let v = maneja(); golpe(v, 16); baja();
  check('choque de 58 km/h con él adentro: se baja cojeando', P.cojera.activa && P.mesh.userData.cojo > 0.99, `daño ${v.damage.toFixed(3)}`);
  check('y se lo dice', avisos.length === 1 && /cojeas|golpeaste/.test(avisos[0]), avisos.join(' | '));
  sano(); v = maneja(); golpe(v, 7); golpe(v, 5); baja();
  check('un rozón o un golpe leve (25 km/h) no', !P.cojera.activa && !P.mesh.userData.cojo, `daño ${v.damage.toFixed(3)}`);
  sano(); v = maneja(); baja(); check('bajarse de un carro sano, no', !P.cojera.activa);
  sano(); v = maneja(); v.damage = 0.7; corre(0.2); baja(); check('subirse a un carro ya dañado y bajarse sin chocar, no', !P.cojera.activa);
  sano(); v = maneja(); golpe(v, 16); corre(COJERA.reciente + 2); baja(); check('un choque de hace más de dos minutos, no', !P.cojera.activa);
  sano(); v = maneja(); golpe(v, 16); corre(60); baja(); check('uno de hace un minuto, sí', P.cojera.activa);
  sano(); v = maneja(); golpe(v, 16); baja(); corre(COJERA.dura + 1); P.toggleCar(true); corre(5); const adentro = P.vehicle === v; baja();
  check('ya curado, volver a subir al mismo carro y bajarse no lo hace cojear otra vez', adentro && !P.cojera.activa);
  sano(); v = maneja(); golpe(v, 36); check('un choque que lo deja sin motor, sí', v.dead && (baja(), P.cojera.activa));
  sano(); v = maneja('mototaxi'); golpe(v, 14); baja(); check('en la mototaxi también', P.cojera.activa);
  // el choque de otro carro, con el personaje a pie
  sano(); v = new Vehicle(world, 'propio', 5, 5, 0); traffic.vehicles = [v]; golpe(v, 20); check('el choque de un carro ajeno, no', !P.cojera.activa && !P.cojera.golpe);
}
// ---------- 30 segundos cojeando, sin correr ----------
for (const k of [1, 0.64]) {
  setGenteK(k); const n = k === 1 ? 'vista de arriba' : 'vista baja';
  sano(); const v = maneja(); golpe(v, 16);
  P.toggleCar(); let t = 0; corre(1.2, () => (t += DT));
  P.heading = 0; tecla('KeyD'); // camina
  let max = 0, prev = P.mesh.userData.cojo, salto = 0, fin = null, corrida = 0, vel = [];
  corre(3, () => { t += DT; }); const x0 = P.pos.x, z0 = P.pos.z, t0 = t; corre(6, () => { t += DT; }); const media = Math.hypot(P.pos.x - x0, P.pos.z - z0) / (t - t0);
  avisos.length = 0; tecla('ShiftLeft');
  corre(24, (q) => { t += DT; const w = P.mesh.userData.cojo; salto = Math.max(salto, Math.abs(w - prev)); prev = w; if (P.cojera.activa) max = Math.max(max, P.speed); if (fin === null && w === 0) fin = t; if (Math.floor(q * 2) !== Math.floor((q - DT) * 2)) vel.push([+t.toFixed(1), +w.toFixed(2), +P.speed.toFixed(2)]); });
  check(`${n}: a los 30 segundos deja de cojear`, fin !== null && fin > 29.5 && fin < 30.8, `${fin && fin.toFixed(1)} s`);
  check(`${n}: cojeando anda más despacio que caminando`, media < 3.6 * k * 0.72 && media > 3.6 * k * 0.5, `${media.toFixed(2)} contra ${(3.6 * k).toFixed(2)} m/s`);
  check(`${n}: Shift no lo hace correr mientras cojea, y se lo dice`, max < 3.65 * k && !input.runToggle && avisos.length === 1 && /no puedes correr/.test(avisos[0]), `${max.toFixed(2)} m/s · ${avisos.join(' | ')}`);
  check(`${n}: se le quita de a poco`, salto < 0.05, `${salto.toFixed(3)} por cuadro`);
  check(`${n}: después camina como siempre`, Math.abs(P.speed - 3.6 * k) < 0.1, P.speed.toFixed(2));
  tecla('ShiftLeft'); corre(2.5); corrida = P.speed;
  check(`${n}: y puede volver a correr`, corrida > 8 * k, `${corrida.toFixed(2)} m/s`);
}
// ---------- la pose: los pies no patinan ni se hunden, y el paso es desparejo ----------
{
  const u = P.mesh.userData, H = u.bones, q = new THREE.Vector3();
  const mide = (cojo) => {
    sano(); if (cojo) { P.cojera.falta = 1e6; } P.heading = 0; tecla('KeyD'); corre(3);
    let hondo = 0, cad = [1e9, -1e9], lado = [1e9, -1e9]; const pies = [[], []], s = P.mesh.scale.x, c = new THREE.Vector3();
    corre(6, () => {
      P.mesh.updateMatrixWorld(true);
      H[0].getWorldPosition(c); cad = [Math.min(cad[0], c.y), Math.max(cad[1], c.y)];
      H[3].getWorldPosition(q); const l = (q.z - c.z) / s; lado = [Math.min(lado[0], l), Math.max(lado[1], l)]; // la cabeza respecto a la cadera, de costado
      [10, 13].forEach((k, i) => { H[k].getWorldPosition(q); pies[i].push([q.x / s, q.z / s, (q.y - P.mesh.position.y) / s]); });
      if (![P.pos.x, P.heading, H[0].quaternion.x, H[9].quaternion.w].every(Number.isFinite)) hondo = -99;
    });
    // pisando: con el tobillo a menos de 1,5 cm de lo más bajo que llega
    const alto = [0, 0], pat = [0, 0], n = [0, 0];
    pies.forEach((p, i) => { const m = Math.min(...p.map((x) => x[2])); hondo = Math.min(hondo, m - 0.05); alto[i] = Math.max(...p.map((x) => x[2])); for (let k = 1; k < p.length; k++) if (p[k][2] < m + 0.015 && p[k - 1][2] < m + 0.015) { pat[i] += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]) / DT; n[i]++; } });
    return { pat: pat.map((p, i) => +(p / Math.max(1, n[i])).toFixed(3)), n, hondo, lado: +(lado[1] - lado[0]).toFixed(3), sube: +((cad[1] - cad[0]) / P.mesh.scale.x).toFixed(3), alto: alto.map((a) => +a.toFixed(3)) };
  };
  const a = mide(false), b = mide(true);
  console.log('     normal', JSON.stringify(a), '\n     cojeando', JSON.stringify(b));
  check('los pies no patinan más que caminando normal', Math.min(...a.n, ...b.n) > 20 && Math.max(...b.pat) < Math.max(...a.pat) * 1.6 + 0.1, `${a.pat} → ${b.pat} m/s en ${b.n} cuadros`);
  check('ningún pie se hunde en el piso', b.hondo > -0.01, b.hondo.toFixed(3));
  check('el cuerpo sube y baja más que al caminar', b.sube > a.sube * 1.08, `${a.sube} → ${b.sube}`);
  check('el tronco se ladea hacia la pierna mala', b.lado > a.lado + 0.05, `${a.lado} → ${b.lado}`);
  check('la pierna mala levanta menos el pie que la buena', b.alto[1] < b.alto[0] - 0.03);
}
// ---------- casos que podrían estorbar ----------
{
  sano(); let v = maneja(); golpe(v, 16); baja(); check('cojeando puede saltar', P.jump() !== 'busy'); corre(2); check('…y sigue cojeando', P.cojera.activa && P.mesh.userData.cojo > 0.99);
  const falta = P.cojera.falta, otro = new Vehicle(world, 'propio', P.pos.x + 9, P.pos.z, 0); otro.driver = null; traffic.vehicles = [v, otro];
  P.pos.x = otro.pos.x; P.pos.z = otro.pos.z + 2.2; P.gy = null; corre(0.1);
  P.toggleCar(true); let T = 0; while (P.entering && T < 15) { cuadro(); T += DT; }
  check('se sube a otro carro cojeando, sin demorar', P.vehicle === otro && T < 7.5, `${T.toFixed(1)} s`);
  input.runToggle = false; corre(5); baja(); check('manejando el tiempo corre; al bajarse le queda el resto', P.cojera.activa && P.cojera.falta < falta - T - 5);
  v = maneja(); golpe(v, 18); baja(); check('otro choque lo pone de nuevo en 30 segundos', P.cojera.falta > 27);
  P.standUp(); corre(1); check('un viaje, una detención o una escena lo dejan como nuevo', !P.cojera.activa && P.mesh.userData.cojo === 0 && !input.cojo);
  // a medio puente, con el carro muerto (liftExit)
  v = maneja(); golpe(v, 36); v.lift = 5; P.liftExit = () => ({ x: 30, z: 30 }); P.toggleCar(); check('al bajarse en un puente, también cojea', !P.vehicle && P.cojera.activa); v.lift = 0;
  const c = new Cojera(); check('una partida recién abierta empieza sano', !c.activa && c.anda === 1 && c.ritmo(0.3) === 1);
}
console.log(fails ? `${fails} FALLAS:\n${malas.join('\n')}` : 'todo bien');
process.exit(fails ? 1 : 0);
