// Prueba rápida de la ruta al destino (ruta.js) en Node, sin navegador:
// la red de calles de data/rutas.json se arma, hay camino entre lugares conocidos, en carro se respeta el
// sentido de las calles, la ruta avanza contigo sin calcularse otra vez, se calcula de nuevo al desviarte o al
// bajarte del carro, y se quita al quitar el destino. También mide cuánto tarda (no debe trabar el juego).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { RouteNet, Ruta, metros } = await import('../src/ruta.js');

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${name} ${extra}`); };

const file = path.join(root, 'public/data/rutas.json');
check('existe data/rutas.json (pipeline/build-routes.mjs)', fs.existsSync(file));
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const size = fs.statSync(file).size;
check('rutas.json pesa menos de 3 MB', size < 3e6, `${(size / 1024) | 0} KB`);

let t0 = performance.now();
const net = new RouteNet(raw);
const tBuild = performance.now() - t0;
check('la red se arma', net.ready && net.E > 50000, `${net.E} tramos, ${tBuild.toFixed(0)} ms`);

// armado por pasos (como en el juego): ningún paso largo
{
  const lazy = new RouteNet(raw, true);
  let worst = 0, steps = 0;
  const it = lazy.build(raw);
  for (;;) { const a = performance.now(); const r = it.next(); worst = Math.max(worst, performance.now() - a); steps++; if (r.done) break; }
  check('armada por pasos queda lista', lazy.ready && steps > 3, `${steps} pasos, el más largo ${worst.toFixed(0)} ms`);
  check('ningún paso del armado pasa de 250 ms', worst < 250, `${worst.toFixed(0)} ms`);
}

const o = JSON.parse(fs.readFileSync(path.join(root, 'public/data/manifest.json'), 'utf8')).origin;
const KX = 111320 * Math.cos((o.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - o.lon) * KX, (o.lat - lat) * KZ];
const pl = {
  rotonda: P(-2.1905, -79.8795), sauces9: P(-2.1235, -79.8955), urdesa: P(-2.1644, -79.907), terminal: P(-2.1432, -79.879),
  puntilla: P(-2.1525, -79.8615), duran: P(-2.1702, -79.8519), guasmo: P(-2.27, -79.89), centenario: P(-2.195, -79.887), kennedy: P(-2.165, -79.8985),
};
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// caminos entre lugares conocidos: existen, no son más cortos que la línea recta ni dan vueltas absurdas
const pairs = [['sauces9', 'rotonda', 'car'], ['rotonda', 'urdesa', 'car'], ['urdesa', 'duran', 'car'], ['terminal', 'puntilla', 'car'], ['guasmo', 'kennedy', 'car'], ['rotonda', 'centenario', 'foot'], ['centenario', 'rotonda', 'car'], ['kennedy', 'sauces9', 'foot']];
let worstMs = 0;
for (const [a, b, mode] of pairs) {
  t0 = performance.now();
  const r = net.route(...pl[a], ...pl[b], mode);
  const ms = performance.now() - t0; worstMs = Math.max(worstMs, ms);
  const straight = far(pl[a], pl[b]);
  const ok = !!r && r.len >= straight * 0.98 - 60 && r.len < straight * 3 + 400 && r.endGap < 150;
  check(`ruta ${a} → ${b} (${mode === 'car' ? 'carro' : 'a pie'})`, ok, r ? `${metros(r.len)} · recta ${metros(straight)} · ${ms.toFixed(1)} ms` : 'sin ruta');
  if (!r) continue;
  // la línea es continua (sin saltos) y empieza y termina cerca de donde se pidió
  let jump = 0;
  for (let i = 2; i < r.pts.length; i += 2) jump = Math.max(jump, Math.hypot(r.pts[i] - r.pts[i - 2], r.pts[i + 1] - r.pts[i - 1]));
  check(`  ${a} → ${b}: línea continua`, jump < 2600 && Math.hypot(r.pts[0] - pl[a][0], r.pts[1] - pl[a][1]) < 200, `tramo más largo ${jump.toFixed(0)} m`);
}
check('ninguna ruta de prueba tarda más de 120 ms', worstMs < 120, `${worstMs.toFixed(1)} ms`);

// muchas rutas al azar por toda la ciudad: casi siempre hay camino, y el promedio es rápido
{
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  // puntos sobre calles de verdad (el punto medio de un tramo cualquiera)
  const pick = () => { const e = (rnd() * net.E) | 0, p = net.off[e] * 2; return [net.pts[p], net.pts[p + 1]]; };
  let ok = 0, n = 0, total = 0, worst = 0;
  for (let i = 0; i < 200; i++) {
    const a = pick(), b = pick();
    if (far(a, b) < 300) continue;
    n++;
    t0 = performance.now();
    const r = net.route(a[0], a[1], b[0], b[1], 'car') || net.route(a[0], a[1], b[0], b[1], 'any');
    const ms = performance.now() - t0; total += ms; worst = Math.max(worst, ms);
    if (r && r.len >= far(a, b) * 0.9 - 80) ok++;
  }
  check('rutas al azar por toda la ciudad', ok >= n * 0.97, `${ok} de ${n}`);
  check('el cálculo es rápido', total / n < 25 && worst < 400, `promedio ${(total / n).toFixed(1)} ms, la peor ${worst.toFixed(0)} ms`);
}

// sentido de las calles: en carro no se va en contra por un tramo de una sola vía
{
  let e1 = -1;
  for (let e = 0; e < net.E; e++) if ((net.flag[e] & 8) && (net.flag[e] & 7) <= 1 && net.len[e] > 250) { e1 = e; break; }
  check('hay calles de una sola vía en la red', e1 >= 0);
  if (e1 >= 0) {
    const p = net.off[e1] * 2, q = net.off[e1 + 1] * 2 - 2;
    const a = [net.pts[p], net.pts[p + 1]], b = [net.pts[q], net.pts[q + 1]];
    const along = net.route(a[0], a[1], b[0], b[1], 'car'), against = net.route(b[0], b[1], a[0], a[1], 'car'), walk = net.route(b[0], b[1], a[0], a[1], 'foot');
    check('a favor del sentido: se va derecho por la calle', !!along && along.len < net.len[e1] * 1.15 + 30, along ? metros(along.len) : '');
    check('en contra: el carro da la vuelta, a pie no', !!walk && (!against || against.len > walk.len + 20), `${against ? metros(against.len) : 'sin ruta'} en carro · ${walk ? metros(walk.len) : ''} a pie`);
  }
}

// la ruta en el juego: un jugador de mentira que la sigue, se desvía y se baja del carro
{
  const player = { pos: { x: pl.kennedy[0], z: pl.kennedy[1] }, vehicle: {} };
  const ruta = new Ruta({ getPlayer: () => player, fetchJSON: async () => raw });
  let changes = 0; ruta.onChange = () => changes++;
  const dest = { x: pl.rotonda[0], z: pl.rotonda[1], name: 'La Rotonda' };
  ruta.setDest(dest);
  check('con el destino puesto y la red sin cargar, todavía no hay ruta', !ruta.r && ruta.left === -1);
  await ruta.loading;
  check('al cargar la red sale la ruta', !!ruta.r && ruta.calcs === 1 && changes >= 1, ruta.r ? metros(ruta.left) : '');
  const first = ruta.left;
  const tick = (sec) => { for (let t = 0; t < sec; t += 0.05) ruta.update(0.05, player, dest); };
  // avanza 600 m por la ruta
  const along = (m) => { const r = ruta.r; let i = 1; while (i < r.cum.length - 1 && r.cum[i] < m) i++; const k = (m - r.cum[i - 1]) / Math.max(0.01, r.cum[i] - r.cum[i - 1]); return [r.pts[i * 2 - 2] + (r.pts[i * 2] - r.pts[i * 2 - 2]) * k, r.pts[i * 2 - 1] + (r.pts[i * 2 + 1] - r.pts[i * 2 - 1]) * k]; };
  for (let m = 0; m <= 600; m += 6) { const q = along(m); player.pos.x = q[0]; player.pos.z = q[1]; tick(0.25); }
  check('al avanzar por la ruta, baja lo que falta y no se calcula otra vez', ruta.calcs === 1 && Math.abs(first - ruta.left - 600) < 40, `${metros(first)} → ${metros(ruta.left)}`);
  // lo dibujado empieza donde vas, no en el punto de partida
  let n = 0, fx = 0, fz = 0;
  ruta.trace((x, z) => { if (!n) { fx = x; fz = z; } n++; }, () => n++);
  check('se dibuja solo lo que falta', n > 2 && Math.hypot(fx - player.pos.x, fz - player.pos.z) < 5);
  let near = 0; ruta.trace(() => near++, () => near++, player.pos.x, player.pos.z, 280);
  check('en el minimapa se dibuja solo lo cercano', near > 1 && near < n, `${near} de ${n} puntos`);
  // se sale de la ruta: 150 m hacia un lado
  tick(2.5);
  const before = ruta.calcs;
  player.pos.x += 110; player.pos.z += 110;
  tick(0.5);
  check('un desvío de medio segundo no cambia la ruta', ruta.calcs === before);
  tick(1.5);
  check('desviado más de un segundo: se calcula otra vez desde donde estás', ruta.calcs === before + 1 && ruta.off < 120, `${ruta.calcs - before} cálculo · ${ruta.lastMs.toFixed(1)} ms`);
  tick(6);
  check('quieto después del desvío: no se sigue calculando', ruta.calcs === before + 1);
  // se baja del carro: ruta a pie
  player.vehicle = null;
  tick(1.2);
  check('al bajarte del carro sale la ruta a pie', ruta.calcs === before + 2 && ruta.r && ruta.r.mode === 'foot');
  // el destino cambia (el siguiente trabajo)
  const dest2 = { x: pl.centenario[0], z: pl.centenario[1], name: 'Parque Centenario', look: 'drop' };
  ruta.update(0.05, player, dest2);
  check('con otro destino sale otra ruta en seguida', ruta.dest === dest2 && !!ruta.r && Math.hypot(ruta.end[0] - dest2.x, ruta.end[1] - dest2.z) < 150);
  // llega o lo quita
  ruta.update(0.05, player, null);
  check('sin destino no queda ruta', !ruta.r && ruta.left === -1);
  const c = ruta.calcs; for (let t = 0; t < 3; t += 0.05) ruta.update(0.05, player, null);
  check('sin destino no se calcula nada', ruta.calcs === c);
}

check('distancias en palabras', metros(347) === '350 m' && metros(2449) === '2,4 km', `${metros(347)} · ${metros(2449)}`);

console.log(fails ? `\n${fails} FALLAS` : '\nTodo bien');
process.exit(fails ? 1 : 0);
