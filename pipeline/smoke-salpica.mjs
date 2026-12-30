// Prueba en Node del agua que tiran las llantas en los charcos (src/salpica.js, src/charcos.js): los charcos cubren lo
// de siempre y caen parejo; salpica solo sobre un charco, nunca en seco, en un paso elevado ni en un piso sin charcos;
// a los dos lados, más cuanto más rápido y casi nada despacio; el agua se acaba sola; y vale para todos los vehículos
// del juego, con sus llantas donde van. Uso: node pipeline/smoke-salpica.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), addEventListener() {}, querySelector: () => null, getElementById: () => null, body: { classList: { contains: () => false, add() {}, remove() {}, toggle() {} }, dataset: {} } };
globalThis.window ??= globalThis;
globalThis.location ??= { search: '' };
globalThis.addEventListener ??= () => {};
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };

const { charcoEn, charcoHash } = await import('../src/charcos.js');
const { Salpica, llantasDe, fuerzaDe } = await import('../src/salpica.js');
const { CAR_TYPES, Vehicle } = await import('../src/actors.js');
for (const m of ['carmodels', 'metrobus', 'busurbano', 'mototaxi', 'trailer', 'propcars', 'garbage', 'fire', 'ambulance', 'cnelpoer', 'expreso']) await import(`../src/${m}.js`);

// ---------- los charcos ----------
{
  let m = 0; const h = new Array(10).fill(0);
  for (let i = -200; i < 200; i++) for (let j = -200; j < 200; j++) { const v = charcoHash(i, j); m += v; h[Math.floor(v * 10)]++; }
  check('el azar de los charcos es parejo, también en coordenadas negativas', Math.abs(m / 160000 - 0.5) < 0.005 && Math.min(...h) > 15000 && Math.max(...h) < 17000, (m / 160000).toFixed(4));
  // el azar de antes (el del shader viejo) cubría esto: que no haya ni más ni menos charcos que hasta ahora
  const wh = (x, y) => { const v = Math.sin(x * 269.5 + y * 183.3) * 43758.5453; return v - Math.floor(v); };
  const wn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (wh(i, j) * (1 - f) + wh(i + 1, j) * f) * (1 - g) + (wh(i, j + 1) * (1 - f) + wh(i + 1, j + 1) * f) * g; };
  let k = 99; const r = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  for (const wet of [0.5, 0.85, 1]) {
    let a = 0, b = 0; const N = 120000, thr = 0.785 - 0.22 * wet;
    for (let i = 0; i < N; i++) { const x = (r() - 0.5) * 2e4, z = (r() - 0.5) * 2e4; if (charcoEn(x, z, wet) > 0.4) a++; if (wn(x * 0.11, z * 0.11) * 0.62 + wn(x * 0.41 + 7.3, z * 0.41 + 7.3) * 0.38 > thr) b++; }
    check(`tantos charcos como antes con la calle mojada al ${wet * 100} %`, Math.abs(a - b) / N < 0.025, `${((a / N) * 100).toFixed(1)} % ahora, ${((b / N) * 100).toFixed(1)} % antes`);
  }
  check('con la calle seca no hay charcos', charcoEn(10, 10, 0) === 0 && charcoEn(10, 10, 0.2) === 0);
}

// ---------- un vehículo que pasa ----------
const mundo = { elev: null, blocked: () => false };
// un sitio en medio de un charco grande, y otro sin charco cerca
let CH = null, SECO = null;
for (let x = 0; x < 900 && !(CH && SECO); x += 2) for (let z = 0; z < 60; z += 2) {
  let lo = 1, hi = 0;
  for (let a = -5; a <= 5; a++) for (let b = -2; b <= 2; b++) { const c = charcoEn(x + a, z + b, 1); lo = Math.min(lo, c); hi = Math.max(hi, c); }
  if (!CH && lo > 0.9) CH = [x, z];
  if (!SECO && hi === 0) SECO = [x, z];
}
check('hay un charco grande y un pedazo seco para probar', !!CH && !!SECO, `${CH} · ${SECO}`);
// un segundo pasando por el mismo sitio (el vehículo se mueve ±2,5 m alrededor del punto, siempre hacia adelante)
function pasa(type, sp, { en = CH, wet = 1, piso = () => 1, el = null, lift = 0, seg = 1, h = 0, monta = null, tier = 2 } = {}) {
  const v = typeof type === 'string' ? new Vehicle(mundo, type, en[0], en[1], h) : type;
  if (monta) monta(v);
  v.driver = 'ai'; v.el = el; v.lift = lift;
  const S = new Salpica(null, { tier, piso, altura: { y: 0.1 } });
  const caen = []; const pon = S.pon.bind(S);
  S.pon = (...a) => { caen.push(a); pon(...a); };
  const fx = Math.cos(h), fz = Math.sin(h);
  v.vel.x = fx * sp; v.vel.z = fz * sp;
  let u = 0;
  for (let i = 0; i < seg * 60; i++) {
    u += sp / 60; if (u > 2.5) u -= 5;
    v.pos.x = en[0] + fx * u; v.pos.z = en[1] + fz * u;
    S.update(1 / 60, { vehicles: [v], wet, px: en[0], pz: en[1] });
  }
  return { S, v, caen };
}
const deps = (r) => {
  // a cada lado del vehículo: cuántas gotas y láminas, y qué tan lejos llegan de costado (con el mismo freno del aire del shader)
  let izq = 0, der = 0, lejos = 0, alto = 0;
  for (const [tipo, , , , vx, vy, vz, vida] of r.caen) {
    const T = Math.floor(tipo); if (T > 1) continue;
    const fx = Math.cos(r.v.heading), fz = Math.sin(r.v.heading), l = vx * -fz + vz * fx, k = T ? 0.7 : 1.5;
    if (l > 0) der++; else izq++;
    lejos = Math.max(lejos, (Math.abs(l) * (1 - Math.exp(-k * vida))) / k); alto = Math.max(alto, (vy * vy) / 19.6);
  }
  return { n: r.caen.length, izq, der, lejos, alto };
};
const carro = 'm_kia_soluto';
const R = [1, 3, 6, 10, 16.7, 25].map((sp) => [sp, deps(pasa(carro, sp))]);
for (const [sp, d] of R) console.log(`     ${(sp * 3.6).toFixed(0)} km/h: ${d.n} chorritos, llega a ${d.lejos.toFixed(1)} m, sube ${d.alto.toFixed(2)} m, ${d.izq} a un lado y ${d.der} al otro`);
const de = (sp) => R.find((q) => q[0] === sp)[1];
check('a paso de gente no salpica', de(1).n === 0);
check('despacio (11 km/h) casi nada', de(3).n > 0 && de(3).lejos < 1.6 && de(3).alto < 0.2, `${de(3).lejos.toFixed(2)} m`);
check('más rápido, más agua', R.every(([, d], i) => !i || d.n >= R[i - 1][1].n));
check('más rápido, más lejos y más alto', de(16.7).lejos > de(6).lejos * 1.6 && de(16.7).alto > de(6).alto * 2);
check('a 60 km/h llega de 2 a 9 m a cada lado y no pasa de 3 m de alto', de(16.7).lejos > 2 && de(16.7).lejos < 9 && de(16.7).alto < 3);
check('a los dos lados por igual', Math.abs(de(16.7).izq - de(16.7).der) < 0.2 * (de(16.7).izq + de(16.7).der));
check('fuera del charco no salpica', deps(pasa(carro, 16.7, { en: SECO })).n === 0);
check('con la calle seca no salpica', deps(pasa(carro, 16.7, { wet: 0 })).n === 0);
check('en un piso donde no se dibujan charcos no salpica', deps(pasa(carro, 16.7, { piso: () => 0 })).n === 0);
check('en un paso elevado o un túnel no salpica', deps(pasa(carro, 16.7, { el: { kind: 'b' }, lift: 5 })).n === 0 && deps(pasa(carro, 16.7, { el: { kind: 't' }, lift: -5 })).n === 0);
check('en una cuesta empinada no salpica', deps(pasa(carro, 16.7, { piso: () => 0.7 })).n === 0);
{
  const { S, v } = pasa(carro, 25);
  check('mientras salpica se dibuja una sola malla', S.mesh.visible && S.mesh.geometry.instanceCount > 50, String(S.mesh.geometry.instanceCount));
  v.vel.x = v.vel.z = 0;
  let t = 0; while (S.mesh.visible && t < 5) { S.update(1 / 60, { vehicles: [v], wet: 1, px: CH[0], pz: CH[1] }); t += 1 / 60; }
  check('el agua cae y desaparece sola', t < 1.8, `${t.toFixed(2)} s`);
}
{
  // un vehículo disparado por un error de la física no puede dejar pegado el cuadro
  const S = new Salpica(null, { tier: 2, piso: () => 1, altura: { y: 0 } }), t0 = performance.now(); let n = 0;
  for (const sp of [1e6, 1e12, Infinity, NaN]) { const v = new Vehicle(mundo, carro, CH[0], CH[1], 0); v.driver = 'ai'; v.vel.x = sp; S.update(1 / 60, { vehicles: [v], wet: 1, px: CH[0], pz: CH[1] }); n += S.nuevas; }
  check('una velocidad absurda no traba el juego', n === 0 && performance.now() - t0 < 200, `${n} chorritos`);
}
{
  // el celular: menos chorritos y nunca más que su tope
  const t = pasa(carro, 25, { tier: 0 }), p = pasa(carro, 25, { tier: 2 });
  check('en el celular sale menos agua', t.caen.length < p.caen.length * 0.75 && t.S.max < p.S.max, `${t.caen.length} contra ${p.caen.length}`);
  const S = new Salpica(null, { tier: 0, piso: () => 1, altura: { y: 0 } });
  const vs = Array.from({ length: 20 }, () => { const v = new Vehicle(mundo, carro, CH[0], CH[1], 0); v.driver = 'ai'; v.vel.x = 20; return v; });
  let mx = 0; const t0 = performance.now();
  for (let i = 0; i < 600; i++) { S.update(1 / 60, { vehicles: vs, wet: 1, px: CH[0], pz: CH[1] }); mx = Math.max(mx, S.mesh.geometry.instanceCount); }
  const ms = (performance.now() - t0) / 600;
  check('veinte vehículos a la vez en charcos no pasan del tope ni cuestan', mx <= S.max && ms < 1.5, `${mx} de ${S.max} · ${ms.toFixed(3)} ms por cuadro`);
}

// ---------- todos los vehículos del juego ----------
{
  let n = 0; const mal = [], sin = [];
  for (const type of Object.keys(CAR_TYPES)) {
    let v;
    try { v = new Vehicle(mundo, type, CH[0], CH[1], 0); } catch (e) { sin.push(type); continue; }
    const W = llantasDe(v), t = v.t;
    const okSitio = W.length >= 2 && W.every(([a, b, , c]) => Math.abs(b) <= t.W / 2 + 0.1 && (c || Math.abs(a) <= t.L / 2));
    const okLados = W.some((w) => w[1] === 0) || (W.some((w) => w[1] > 0) && W.some((w) => w[1] < 0));
    const d = deps(pasa(v, 14, { seg: 0.7 }));
    if (!okSitio || !okLados || !(d.izq > 4) || !(d.der > 4)) mal.push(`${type} ${JSON.stringify(W)} ${d.izq}/${d.der}`);
    n++;
  }
  check(`los ${n} vehículos del juego salpican a los dos lados`, n > 60 && !mal.length, mal.slice(0, 5).join(' | '));
  console.log(`     sin armar en esta prueba: ${sin.length} ${sin.slice(0, 8).join(' ')}`);
  const moto = Object.keys(CAR_TYPES).find((k) => k.startsWith('moto_'));
  const A = (t) => { const d = deps(pasa(t, 14)); return d; };
  const c = A(carro), m = A(moto), b = A('metro'), x = A('mototaxi');
  check('un bus tira más agua que un carro, y una moto menos', b.lejos > c.lejos && m.lejos < c.lejos && m.n < c.n && x.lejos < c.lejos, `bus ${b.lejos.toFixed(1)} m · carro ${c.lejos.toFixed(1)} · mototaxi ${x.lejos.toFixed(1)} · moto ${m.lejos.toFixed(1)}`);
  check('la fuerza va de 0 (a pie) a 1 (60 km/h)', fuerzaDe(1) === 0 && Math.abs(fuerzaDe(16) - 1) < 0.05);
}
console.log(bad ? `${bad} FALLAS` : 'todo bien');
process.exit(bad ? 1 : 0);
