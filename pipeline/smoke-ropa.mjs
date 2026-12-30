// Prueba en Node de la ropa del protagonista (src/vestuario.js y public/ropa): cada conjunto trae la misma cabeza y los
// mismos huesos de siempre, es liviano, no se estira ni se rompe al caminar, correr, saltar, sentarse y pelear; y el
// ropero se la pone, la suelta al cambiarse, la guarda en la partida y aguanta que no haya conexión.
// Uso: node pipeline/smoke-ropa.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 100 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), getElementById: () => null, body: { classList: { contains: () => false } } };
globalThis.addEventListener = () => {};
const THREE = await import('three');
const { makeHero, animateHero, heroAction, heroFight, cortaRopa, visteHeroe } = await import('../src/hero.js');
const { ROPA, Vestuario } = await import('../src/vestuario.js');
const { CASA_R7, ROPERO } = await import('../src/casar7.js');

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };
const IDS = ROPA.map((r) => r.id).filter((id) => id !== 'chaqueta');
const lee = (id) => JSON.parse(fs.readFileSync(`public/ropa/${id}.json`, 'utf8'));
const corta = (id) => cortaRopa(lee(id), new THREE.Texture());
check('la de siempre y cuatro conjuntos', ROPA[0].id === 'chaqueta' && IDS.join() === 'futbol,casual,terno,workout', IDS.join(', '));
check('un archivo por conjunto y uno con las fotos (la página de Claude admite pocos)', fs.readdirSync('public/ropa').sort().join() === [...IDS.map((i) => i + '.json'), 'mini.webp'].sort().join(), fs.readdirSync('public/ropa').join());
for (const id of IDS) check(`${id}: trae su textura`, Buffer.from(lee(id).tex || '', 'base64').toString('latin1', 8, 12) === 'WEBP');

// los triángulos en el mundo, ya con los huesos puestos
const pieles = (g) => {
  const m = g.userData.mesh, p = m.geometry.attributes.position, o = new Float32Array(p.count * 3), v = new THREE.Vector3();
  g.updateMatrixWorld(true); m.skeleton.update();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); m.applyBoneTransform(i, v); o[i * 3] = v.x; o[i * 3 + 1] = v.y; o[i * 3 + 2] = v.z; }
  return o;
};
const aristas = (g) => { const I = g.userData.mesh.geometry.index.array, s = new Set(); for (let t = 0; t < I.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const x = I[t + a], y = I[t + b]; s.add(Math.min(x, y) * 65536 + Math.max(x, y)); } return [...s].map((k) => [Math.floor(k / 65536), k % 65536]); };
// lo que más se estira una arista (en cm) respecto a su largo de reposo
const estira = (o, E, L0) => { let m = 0; E.forEach(([a, b], i) => { const d = Math.hypot(o[a * 3] - o[b * 3], o[a * 3 + 1] - o[b * 3 + 1], o[a * 3 + 2] - o[b * 3 + 2]) - L0[i]; if (d > m) m = d; }); return m * 100; };
const MOV = [
  ['camina', (g) => { for (let k = 0; k < 70; k++) animateHero(g, 1.6, 1 / 30); }, 1.6, 30],
  ['corre', (g) => { for (let k = 0; k < 70; k++) animateHero(g, 5.5, 1 / 30); }, 5.5, 24],
  ['salta', (g) => { heroAction(g, 'jump'); }, 0, 30],
  ['se sienta', (g) => { heroAction(g, 'sit', { hold: true }); }, 0, 45],
  ['pelea', (g) => { const L = heroFight(g); L.play('punchR'); }, 0, 30],
  ['patea', (g) => { const L = heroFight(g); L.play('kickHigh'); }, 0, 40],
];
const mide = (id) => {
  const r = {};
  for (const [n, pon, v, k] of MOV) {
    const g = makeHero(); g.scale.setScalar(1); if (id !== 'chaqueta') visteHeroe(g, corta(id));
    const E = aristas(g), R = g.userData.mesh.geometry.attributes.position.array, L0 = E.map(([a, b]) => Math.hypot(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2]));
    pon(g); let peor = 0, piso = 9, nan = false;
    for (let i = 0; i < k; i++) { animateHero(g, v, 1 / 30); if (i % 3) continue; const o = pieles(g); if (o.some((x) => !Number.isFinite(x))) nan = true; let y = 9; for (let j = 1; j < o.length; j += 3) if (o[j] < y) y = o[j]; piso = Math.min(piso, y); peor = Math.max(peor, estira(o, E, L0)); }
    r[n] = { peor, piso, nan };
  }
  return r;
};
const base = mide('chaqueta'), H = makeHero(), hg = H.userData.mesh.geometry;
const caraDe = (g) => { const p = g.attributes.position, s = new Set(); for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.70 && p.getY(i) < 1.755 && p.getX(i) > 0.05) s.add([p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 500)).join()); return s; };
const cara0 = caraDe(hg);
for (const id of IDS) {
  const D = lee(id), kb = fs.statSync(`public/ropa/${id}.json`).size / 1024, r = corta(id), at = r.geo.attributes;
  check(`${id}: liviano para el celular`, r.geo.index.count / 3 <= hg.index.count / 3 * 1.1 && kb < 700, `${r.geo.index.count / 3} triángulos (la de siempre ${hg.index.count / 3}), ${kb.toFixed(0)} KB`);
  let mal = 0; for (let i = 0; i < at.skinIndex.count; i++) { let s = 0; for (const q of ['getX', 'getY', 'getZ', 'getW']) { if (at.skinIndex[q](i) > 26) mal++; s += at.skinWeight[q](i); } if (Math.abs(s - 1) > 0.02) mal++; }
  check(`${id}: cada vértice va a un hueso válido y sus pesos suman 1`, mal === 0, `${mal}`);
  let fuera = 0; for (let i = 0; i < r.geo.index.count; i++) if (r.geo.index.array[i] >= at.position.count) fuera++;
  check(`${id}: índices y dibujo dentro de su textura`, fuera === 0 && at.uv.array.every((x) => x > -0.001 && x < 1.001), `${D.n} vértices`);
  // la misma cara (por debajo de la gorra): los puntos de la cara de siempre están en el conjunto
  const c = caraDe(r.geo); let n = 0; for (const k of c) if (cara0.has(k)) n++;
  check(`${id}: es la misma cara de siempre`, c.size > 100 && n / c.size > 0.9, `${n} de ${c.size} puntos iguales`);
  const m = mide(id);
  for (const [k, q] of Object.entries(m)) check(`${id}: ${k} sin romperse ni hundirse`, !q.nan && q.peor < Math.max(base[k].peor * 1.6, 9) && q.piso > base[k].piso - 0.03, `se estira ${q.peor.toFixed(1)} cm (la de siempre ${base[k].peor.toFixed(1)}), punto más bajo ${q.piso.toFixed(3)} (${base[k].piso.toFixed(3)})`);
}

// el ropero
const player = { mesh: makeHero(), pos: { x: ROPERO.x, z: ROPERO.z } }, u = player.mesh.userData, geo0 = u.mesh.geometry, mat0 = u.mesh.material;
const lm = { info: [], pos: {} }; let red = true, creados = 0; const sueltos = [];
const V = new Vestuario({ player, lm, alCrear: () => creados++, baja: async (id) => { if (!red) throw new Error('sin conexión'); await new Promise((r) => setTimeout(r, id === 'terno' ? 30 : 5)); const r = corta(id), d = r.dispose; r.dispose = () => { sueltos.push(id); d.call(r); }; return r; } });
check('la marca está en los mapas y afuera de la casa', lm.info.some((i) => i.key === 'ropero') && Math.hypot(ROPERO.x - CASA_R7.A[0], ROPERO.z - CASA_R7.A[1]) < 9);
V.update(0.016); check('a pie junto a la marca se puede cambiar', player.nearRopa === true);
player.vehicle = {}; V.update(0.016); check('en el carro no', !player.nearRopa); player.vehicle = null;
player.pos.x += 5; V.update(0.016); check('lejos tampoco', !player.nearRopa);
check('se pone el terno', await V.pon('terno') && V.id === 'terno' && u.mesh.geometry !== geo0 && u.mesh.material !== mat0 && u.ropa === 'terno' && creados === 1);
check('se cambia a fútbol y suelta el terno', await V.pon('futbol') && u.ropa === 'futbol' && sueltos.join() === 'terno', sueltos.join());
const [a, b] = await Promise.all([V.pon('terno'), V.pon('casual')]);
check('si escoge otra mientras baja, queda la última', !a && b && V.id === 'casual' && u.ropa === 'casual', V.id);
red = false; const antes = u.mesh.geometry;
check('sin conexión se queda con la que llevaba', !(await V.pon('workout')) && V.id === 'casual' && u.mesh.geometry === antes); red = true;
check('una ropa que no existe no hace nada', !(await V.pon('buzo')) && V.id === 'casual');
const s = JSON.parse(JSON.stringify(V.save()));
check('vuelve la chaqueta de siempre, igualita', await V.pon('chaqueta') && u.mesh.geometry === geo0 && u.mesh.material === mat0 && !u.ropa);
V.load(s); await V.listo; check('la partida guardada devuelve la que llevaba', V.id === 'casual' && u.ropa === 'casual');
V.load({ id: 'nada' }); V.load(null); V.load(undefined); await V.listo; check('una partida rara no la cambia', V.id === 'casual');

console.log(fails ? `\n${fails} fallas` : '\nTodo bien');
process.exit(fails ? 1 : 0);
