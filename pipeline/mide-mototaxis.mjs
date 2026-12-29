// Cuántas mototaxis se ven en sus sectores: el tráfico de verdad (traffic.js) alrededor de un jugador quieto, a pie o
// manejando, en computadora y teléfono. Cuenta las que hay, las que se ven (a menos de 60 m), cada cuánto pasa una, y si
// el tráfico se traba. Sirve en cualquier versión del juego: se corre en main y en la rama y se comparan.
// Uso: PARTE=0/4 node pipeline/mide-mototaxis.mjs salida.json
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), addEventListener() {}, querySelector: () => null, body: { classList: { contains: () => false, add() {}, remove() {}, toggle() {} } }, getElementById: () => null };
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const pub = (f) => new URL('../public/' + f, import.meta.url), f2 = (n) => +n.toFixed(2);
const THREE = await import('three');
const { Traffic } = await import('../src/traffic.js');
const { addRoads, edgesNear } = await import('../src/graph.js');
const { Sectors } = await import('../src/sectors.js');
const sectors = new Sectors(JSON.parse(fs.readFileSync(pub('data/sectors.json'), 'utf8')));
const sitios = [['El Guasmo', -1357, 6807, 'guasmo'], ['Pascuales', -5588, -12671, 'pascuales'], ['Durán', 4973, -1207, 'duran'], ['Flor de Bastión', -9090, -9386, 'bastion'],
    ['Socio Vivienda', -9700, -6860, 'socio'], ['Jaime Toral', -10185, -9036, 'toral'], ['Monte Sinaí', -14650, -7209, 'sinai'], ['Prosperina', -6626, -6095, 'prosperina'],
    ['La Florida', -6001, -7476, 'florida'], ['Pancho Jácome', -6674, -6950, 'jacome'], ['Mapasingue', -4182, -3750, 'mapasingue'], ['Suburbio', -2813, -72, 'suburbio'], ['Suburbio (Batallón)', -5700, 3700, 'suburbio'],
    ['Isla Trinitaria', -4440, 5164, 'trinitaria'], ['Bastión Popular', -4730, -10600, 'popular'], ['El Fortín', -7718, -8569, 'fortin'], ['San Francisco', -7750, -15800, 'sanfrancisco'],
    ['Juan Montalvo', -4941, -7411, 'montalvo'], ['Mucho Lote', -4321, -11392, 'mucholote'], ['Los Ranchos', -5509, -10700, 'ranchos'], ['Paraíso de la Flor', -7695, -9638, 'paraiso'],
    ['San Nicolás', -4400, -13620, 'nicolas'], ['Quinto Guayas Oeste', -5250, -8790, 'quinto'], ['Monte Bello', -6438, -8127, 'aledanas'], ['Valerio Estacio', -9011, -8299, 'aledanas'],
    ['Nueva Prosperina', -9163, -7646, 'aledanas'], ['Sergio Toral', -11362, -9137, 'aledanas'], ['31 de Octubre', -10547, -8239, 'aledanas'], ['Reynaldo Quiñónez', -10650, -7126, 'aledanas'],
    ['Los Vergeles', -2300, -11300, null], ['Villa España', -4075, -12228, null], ['La Alborada', -2600, -6200, null], ['Urdesa Central', -1865, -2130, null], ['Samborondón', 2600, -5200, null]];
const [parte, partes] = (process.env.PARTE || '0/1').split('/').map(Number), mios = sitios.filter((_, i) => i % partes === parte);
const R = 1000, CH = 200, keys = new Set();
for (const [, cx, cz] of mios) for (let x = Math.floor((cx - R) / CH); x <= (cx + R) / CH; x++) for (let z = Math.floor((cz - R) / CH); z <= (cz + R) / CH; z++) keys.add(x + '_' + z);
for (const f of fs.readdirSync(pub('data/regions/'))) for (const [k, ch] of Object.entries(JSON.parse(fs.readFileSync(pub('data/regions/' + f), 'utf8')))) if (keys.has(k)) addRoads(k, ch.roads || []);

const VE = 60, MIN = 3, res = []; // minutos de juego por prueba
for (const [n, cx, cz, si] of mios) for (const [equipo, cars] of [['pc', 30], ['tel', 17]]) for (const [modo, vel] of [['quieto', 0], ['a pie', 2.5], ['manejando', 11]]) {
  const world = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { out.hit = false; }, elev: null, sectors };
  const tr = new Traffic(new THREE.Scene(), world, { cars, peds: 0, park: 0, metroBuses: 0, lowSpec: equipo === 'tel', daynight: { hour: 10 } });
  // el jugador va por las calles, sin alejarse más de 400 m
  let e = null, bd = 1e9;
  for (const c of edgesNear(cx, cz, 150)) if (c.drive && !c.steps) { const d = Math.hypot((c.a.x + c.b.x) / 2 - cx, (c.a.z + c.b.z) / 2 - cz); if (d < bd) { bd = d; e = c; } }
  const player = { pos: { x: e.a.x, z: e.a.z }, vehicle: null, heading: 0 }; let to = e.b, viene = e, u = 0, from = e.a;
  const anda = (d) => {
    for (let k = 0; d > 0 && k < 40; k++) {
      const L = Math.hypot(to.x - from.x, to.z - from.z), q = Math.min(d, L - u); u += q; d -= q;
      if (u >= L - 1e-6) {
        let o = to.edges.filter((c) => c.drive && !c.steps && c !== viene); if (!o.length) o = [viene];
        const otro = (c) => (c.a === to ? c.b : c.a), lejos = Math.hypot(to.x - cx, to.z - cz) > 400;
        const s = lejos ? o.sort((a, b) => Math.hypot(otro(a).x - cx, otro(a).z - cz) - Math.hypot(otro(b).x - cx, otro(b).z - cz))[0] : o[Math.floor(Math.random() * o.length)];
        from = to; to = otro(s); viene = s; u = 0;
      }
    }
    const L = Math.hypot(to.x - from.x, to.z - from.z) || 1; player.pos.x = from.x + ((to.x - from.x) * u) / L; player.pos.z = from.z + ((to.z - from.z) * u) / L;
    player.heading = Math.atan2(to.z - from.z, to.x - from.x);
  };
  const vistas = new Set(); let nn = 0, hay = 0, cerca = 0, conUna = 0, carros = 0, trab = 0, trabM = 0, av = 0, fuera = 0, primera = null, max = 0, vS = 0, vN = 0, ms = 0;
  for (let k = 0; k < 30 * 60 * MIN; k++) {
    if (vel) anda(vel / 30);
    const t0 = performance.now(); tr.update(1 / 30, player); ms += performance.now() - t0;
    if (k % 15) continue;
    nn++; let c = 0, m = 0;
    for (const v of tr.vehicles) {
      if (v.driver !== 'ai' || v.metro || !v.ai) continue;
      carros++; vS += v.absSpeed; vN++; const tb = v.ai.stuck > 3; if (tb) trab++;
      if (v.t.group !== 'mototaxi') continue;
      m++; if (tb) trabM++;
      if (v.ai.edge.major) av++; else if (tr.popular && !tr.popular(v.ai.edge)) fuera++;
      if (Math.hypot(v.pos.x - player.pos.x, v.pos.z - player.pos.z) < VE) { c++; vistas.add(v); if (primera === null) primera = k / 30; }
    }
    hay += m; max = Math.max(max, m); cerca += c; if (c) conUna++;
  }
  const r = { sitio: n, sector: si, equipo, modo, hay: f2(hay / nn), max, seVen: f2(cerca / nn), conUna: f2(conUna / nn), porMinuto: f2(vistas.size / MIN), primera, carros: f2(carros / nn), trabados: f2(trab / (carros || 1)), trabadas: f2(trabM / (hay || 1)), vel: f2(vS / (vN || 1)), enAvenida: av, fuera: f2(fuera / (hay || 1)), ms: f2(ms / (30 * 60 * MIN)) };
  res.push(r); console.log(JSON.stringify(r));
}
fs.writeFileSync(process.argv[2] || 'mide.json', JSON.stringify(res));
