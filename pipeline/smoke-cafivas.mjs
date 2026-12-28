// Prueba en Node de qué tan difícil es «Las Cafivas» (cafidif.js): las dos peleas (fight.js, modo duelo) y la persecución.
// Además de las reglas, juega muchas veces con distintos jugadores para saber que cuesta, pero se puede ganar.
//   node pipeline/smoke-cafivas.mjs
import { FightLayer } from '../src/fightanim.js';
import { Fight, PLAYER_HP } from '../src/fight.js';
import { RIVAL, VIDA, TAHOE, velTahoe } from '../src/cafidif.js';

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.error('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };
const DT = 1 / 60;
function world(seed = 1, cual = 'pelado') {
  let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const lay = new FightLayer();
  const player = { pos: { x: 0, z: 0 }, heading: 0, speed: 0, vehicle: null, entering: null, mesh: { scale: { x: 1.52 } }, fightLayer: () => lay, jumping: () => false, stopAction() {} };
  const input = { punchPressed: false, kickPressed: false, guard: false };
  const traffic = { peds: [], crowd: { pose() {} } }, crimes = [];
  const fight = new Fight({ player, traffic, police: { posts: [], crime: (...a) => crimes.push(a) }, carjack: { list: [] }, input, gente: { k: 1 }, rnd, hud: { flash() {}, toast() {} } });
  const p = { pos: { x: 3.8, z: 0 }, heading: Math.PI, down: 0, speed: 1.4, story: true, from: { x: -10, z: 0 }, to: { x: 10, z: 0 }, side: 1, h: { look: { kind: 'man', scale: 1.45 } } };
  traffic.peds.push(p);
  const got = { ko: 0, lose: 0 };
  const start = (vida = VIDA) => fight.startDuel(p, { ...RIVAL[cual], vida, vidaMax: VIDA, onKO: () => got.ko++, onLose: () => got.lose++ });
  const step = () => {
    fight.update(DT);
    if (player.fFace != null) player.heading = player.fFace;
    if ((player.fLock ?? 1) <= 0) player.speed = 0;
    player.pos.x += ((player.fMove && player.fMove.x) + (player.fMove && !player.speed ? 0 : Math.cos(player.heading) * player.speed) + (player.fVx || 0)) * DT; player.pos.z += ((player.fMove && player.fMove.z) + (player.fMove && !player.speed ? 0 : Math.sin(player.heading) * player.speed) + (player.fVz || 0)) * DT;
    for (const q of [player.pos, p.pos]) { const d = Math.hypot(q.x - 1.9, q.z); if (d > 4) { q.x = 1.9 + ((q.x - 1.9) / d) * 4; q.z = (q.z / d) * 4; } }
    lay.update(DT); fight.beginPeds(); if (p.fi) fight.ped(p, DT);
  };
  return { fight, player, input, p, got, start, step, crimes };
}

// ---------- jugadores ----------
// aporrea: solo pega, sin cubrirse nunca
// normal: se cubre cuando ve venir el golpe (tarda entre 0.2 y 0.45 s en reaccionar, y a veces no lo ve) y pega cuando baja los puños
// atento: igual, pero reacciona antes, casi siempre lo ve y casi no pega contra la guardia
const JUGADOR = {
  aporrea: { cada: 0.23 },
  normal: { cada: 0.34, reac: [0.2, 0.25], ve: 0.75, baja: 0.35, sabe: 0.4 },
  // esquiva: no se cubre; cuando ve venir el golpe se hace a un lado y responde con el gancho. salta: solo esquiva y vuela, sin mirar
  esquiva: { cada: 0.34, reac: [0.2, 0.25], ve: 0.75, sabe: 0.4, lado: true },
  salta: { cada: 0.34, siempre: true },
  atento: { cada: 0.3, reac: [0.15, 0.15], ve: 0.92, baja: 0.25, sabe: 0.85 },
};
// una pelea completa; devuelve quién ganó y cuánto duró
function pelea(tipo, cual, seed, vida = VIDA, max = 180) {
  const w = world(seed, cual), J = JUGADOR[tipo], D = w.start(vida); let r = seed * 7919 + 13; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  let t = 0, golpe = 0.5, guard = 0, ver = -1, antes = null;
  for (; t < max && !w.got.ko && !w.got.lose; t += DT) {
    const fi = w.p.fi, dx = w.p.pos.x - w.player.pos.x, dz = w.p.pos.z - w.player.pos.z, d = Math.hypot(dx, dz);
    if (!w.input.guard) { w.player.heading = Math.atan2(dz, dx); w.player.speed = d > 2 ? 3 : 0; } else w.player.speed = 0;
    if (J.reac) {
      if (fi.move && !antes && rnd() < J.ve) ver = J.reac[0] + rnd() * J.reac[1]; // empezó un ataque
      antes = fi.move;
      if (ver >= 0 && (ver -= DT) < 0) guard = 0.3;
      if (J.lado) { if (guard > 0) { guard = 0; w.input.dash = { x: 0, y: rnd() < 0.5 ? 1 : -1 }; golpe = 0.05 + rnd() * 0.15; } } else if (guard > 0) { guard = fi.move ? J.baja : guard - DT; }
      w.input.guard = guard > 0;
    }
    if (J.siempre && rnd() < DT / 0.8) { const q = rnd(); w.input.dash = q < 0.3 ? { x: 0, y: 1 } : q < 0.6 ? { x: 0, y: -1 } : q < 0.75 ? { x: -1, y: 0 } : { x: 1, y: 0 }; golpe = 0.1; }
    golpe -= DT;
    if (golpe <= 0 && !w.input.guard && d < 2.5) { golpe = J.cada * (0.85 + rnd() * 0.3); if (!(J.sabe && fi.cubre > 0 && rnd() < J.sabe)) w.input[rnd() < 0.7 ? 'punchPressed' : 'kickPressed'] = true; }
    w.step();
  }
  return { gana: !!w.got.ko, t, hp: w.fight.pl.hp, lanza: w.fight.stats.rival || 0 };
}
const pct = (n, d) => Math.round((n / d) * 100);
function muchas(tipo, cual, n = 200) {
  let g = 0, T = 0, hp = 0, min = 1e9, lz = 0;
  for (let i = 1; i <= n; i++) { const q = pelea(tipo, cual, i * 31 + 5); lz += q.lanza; if (q.gana) { g++; T += q.t; hp += q.hp; min = Math.min(min, q.t); } }
  return { gana: pct(g, n), t: g ? T / g : 0, hp: g ? hp / g : 0, min: g ? min : 0, lanza: lz / n };
}

console.log('Las reglas de la pelea');
for (const [cual, K] of Object.entries(RIVAL)) for (const seed of [1, 2]) {
  const w = world(seed, cual); w.start();
  let t = 0, prev = K.hp; const caidas = [];
  for (; t < 90 && !w.got.ko; t += DT) {
    w.fight.pl.hp = VIDA; // aquí solo se cuentan los golpes que aguanta él
    const dx = w.p.pos.x - w.player.pos.x, dz = w.p.pos.z - w.player.pos.z, d = Math.hypot(dx, dz);
    w.player.heading = Math.atan2(dz, dx); w.player.speed = d > 2 ? 3 : 0;
    if (d < 2.4 && Math.round(t / DT) % 25 === 0) w.input.punchPressed = true;
    w.step();
    if (w.fight.duel.hp !== prev) { caidas.push(prev - w.fight.duel.hp); prev = w.fight.duel.hp; }
  }
  ok(w.got.ko === 1 && caidas.length === K.hp && caidas.every((n) => n === 1), `${cual}, semilla ${seed}: cae al golpe número ${K.hp} (${t.toFixed(1)} s)`);
  for (let i = 0; i < 60 * 15; i++) w.step();
  ok(w.p.fi && w.p.fi.st === 'ko' && w.got.ko === 1, 'y no se levanta');
  ok(w.crimes.length === 0, 'la pelea de la misión no llama a la policía');
}
for (const cual of Object.keys(RIVAL)) for (const seed of [5, 6]) {
  const w = world(seed, cual); w.start();
  let t = 0, prev = VIDA; const caidas = [];
  for (; t < 120 && !w.got.lose; t += DT) { w.step(); const hp = w.fight.pl.hp; if (hp < prev) caidas.push(prev - hp); prev = hp; }
  ok(w.got.lose === 1 && caidas.length === VIDA && caidas.every((n) => n === 1), `${cual}, semilla ${seed}: sin defenderte te noquea al golpe número ${VIDA} (${t.toFixed(1)} s)`);
  ok(t > 4, 'y no de golpe');
  w.player.pos.x = 0; w.player.pos.z = 0; w.p.pos.x = 3.8; w.p.pos.z = 0; w.start();
  ok(w.fight.pl.hp === VIDA && w.fight.duel.hp === RIVAL[cual].hp && !w.fight.duel.over, 'al reintentar, los dos empiezan enteros');
  w.start(7); for (let i = 0; i < 60 * 3; i++) { w.input.guard = true; w.step(); }
  ok(w.fight.pl.hp <= 7 && w.fight.duel.vidaMax === VIDA, `al amigo se lo enfrenta con lo que quedó, sin recuperarse (${w.fight.pl.hp} de 7)`);
  w.fight.endDuel(); ok(!w.fight.duel && w.fight.pl.hp === PLAYER_HP, 'al terminar, la pelea normal queda como antes');
}
{
  const w = world(8, 'amigo'); w.start(); w.input.guard = true;
  for (let i = 0; i < 60 * 30; i++) w.step();
  ok(w.got.lose === 0 && w.fight.pl.hp >= VIDA - 1, `30 s cubriéndote: sigues en pie (${w.fight.pl.hp} de ${VIDA}, ${w.fight.stats.blocked} parados)`);
}
// cuántos golpes lanza en 30 s contra alguien que solo se cubre
for (const cual of Object.keys(RIVAL)) {
  let n = 0; for (let k = 1; k <= 20; k++) { const w = world(k * 17, cual); w.start(); w.input.guard = true; for (let i = 0; i < 60 * 30; i++) w.step(); n += w.fight.stats.blocked + w.fight.stats.hurt; }
  ok(n / 20 >= 17, `${cual}: lanza ${(n / 20).toFixed(0)} golpes en 30 s`);
}
console.log('Cuánto cuesta ganar (200 peleas de cada una)');
const RES = {};
for (const cual of Object.keys(RIVAL)) for (const tipo of Object.keys(JUGADOR)) {
  const m = RES[cual + tipo] = muchas(tipo, cual);
  console.log(`    ${cual} · ${tipo}: gana ${m.gana}% · ${m.t.toFixed(1)} s (la más corta, ${m.min.toFixed(1)}) · le quedan ${m.hp.toFixed(1)} de ${VIDA} · él lanza ${m.lanza.toFixed(1)}`);
}

// las dos seguidas, como en la misión: al amigo se llega con lo que quedó de Pelado
console.log('Las dos peleas seguidas (200 veces cada jugador)');
for (const tipo of Object.keys(JUGADOR)) {
  const N = 200; let g = 0, cae1 = 0, llega = 0, queda = 0;
  for (let i = 1; i <= N; i++) {
    const a = pelea(tipo, 'pelado', i * 31 + 5);
    if (!a.gana) { cae1++; continue; }
    llega += a.hp;
    const b = pelea(tipo, 'amigo', i * 37 + 11, a.hp);
    if (b.gana) { g++; queda += b.hp; }
  }
  RES['dos' + tipo] = { gana: pct(g, N) };
  console.log(`    ${tipo}: gana las dos ${pct(g, N)}% · cae con Pelado ${pct(cae1, N)}%, con el amigo ${pct(N - g - cae1, N)}% · llega al amigo con ${(llega / Math.max(1, N - cae1)).toFixed(1)} de ${VIDA} · termina con ${(queda / Math.max(1, g)).toFixed(1)}`);
}

const entre = (k, a, b, msg) => ok(RES[k].gana >= a && RES[k].gana <= b, `${msg} (${RES[k].gana}%)`);
// (con 13 golpes de aguante contra 6, a Pelado se le gana casi siempre: lo difícil es llegar entero al amigo)
entre('peladonormal', 95, 100, 'quien se cubre y pega le gana a Pelado'); entre('peladoatento', 98, 100, 'quien juega bien, también');
entre('dosaporrea', 0, 20, 'solo aporreando no llegas a ganar las dos');
entre('dosnormal', 70, 98, 'quien se cubre y pega gana las dos casi siempre');
entre('dosatento', 95, 100, 'quien juega bien las gana a la primera');

// ---------- la persecución ----------
// quien maneja: velocidad media, qué tanto varía, y cada cuánto se choca o se frena del todo
const CHOFER = { lento: { v: 14, choca: 22 }, normal: { v: 18, choca: 28 }, rapido: { v: 23, choca: 60 }, fondo: { v: 31, choca: 90 }, trancon: { v: 20, choca: 85, para: 9 } }; // a este el tráfico lo detiene del todo cada rato
function huida(tipo, seed) {
  const C = CHOFER[tipo]; let r = seed * 104729 + 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const v = { vs: 11, tt: 0 }; let gap = TAHOE.atras, ps = 8, t = 0, freno = 0, prox = C.choca * (0.5 + rnd()), quieto = 0, veces = 0, m = 0, fase = rnd() * 6, desde = 0;
  for (; t < 900; t += DT) {
    v.tt += DT;
    if ((prox -= DT) <= 0) { prox = C.choca * (0.5 + rnd()); freno = C.para || 1.5 + rnd() * 2; ps = Math.min(ps, 3); }
    let want = C.v * (1 + 0.3 * Math.sin(t * 0.45 + fase)); // rectas y curvas
    if (freno > 0) { freno -= DT; want = 1; }
    ps += Math.max(-12 * DT, Math.min(5 * DT, want - ps)); m += ps * DT;
    v.vs = velTahoe(v, gap, ps, DT); gap = Math.max(6.6, gap + (ps - v.vs) * DT);
    quieto = gap < 10 && ps < 1.5 ? quieto + DT : 0;
    if (quieto > 4.5) { veces++; quieto = 0; gap = 70; v.vs = 2; v.tt *= TAHOE.sigue; desde = t; }
    if (gap >= 500 && t - desde > 20) return { ok: true, t, m, veces };
  }
  return { ok: false, t, m, veces };
}
console.log('La persecución');
for (const tipo of Object.keys(CHOFER)) {
  let n = 0, T = 0, mt = 0, min = 1e9, max = 0, vz = 0; const N = 100;
  for (let i = 1; i <= N; i++) { const q = huida(tipo, i); if (q.ok) { n++; T += q.t; mt += q.m; vz += q.veces; min = Math.min(min, q.t); max = Math.max(max, q.t); } }
  RES[tipo] = { gana: pct(n, N), t: T / n, min, max };
  console.log(`    ${tipo} (${CHOFER[tipo].v} m/s): los pierde ${pct(n, N)}% · ${(T / n).toFixed(0)} s (de ${min.toFixed(0)} a ${max.toFixed(0)}) · ${(mt / n / 1000).toFixed(1)} km · te alcanzan ${(vz / N).toFixed(1)} veces`);
}
ok(['lento', 'normal', 'rapido', 'fondo'].every((k) => RES[k].gana === 100), 'manejando lento, normal, rápido o a fondo, al final los pierdes');
ok(RES.trancon.gana === 100 && RES.trancon.max < 600, `y aunque los trancones te detengan a cada rato (${RES.trancon.max.toFixed(0)} s lo más)`);
ok(RES.rapido.min > 200 && RES.fondo.min > 170, 'ni yendo a fondo los pierdes en menos de casi 3 minutos');
ok(RES.normal.t > 255, 'y manejando normal cuesta más de 4 minutos');
{ // mientras está entera no se queda atrás en una recta larga
  const v = { vs: 20, tt: 0 }; let gap = 45, max = 0;
  for (let t = 0; t < 100; t += DT) { v.tt += DT; v.vs = velTahoe(v, gap, 34, DT); gap = Math.max(6.6, gap + (34 - v.vs) * DT); max = Math.max(max, gap); }
  ok(max < 130, `en recta y a fondo (34 m/s) no le sacas más de ${max.toFixed(0)} m antes de que se canse`);
}
ok(RES.lento.max < 480, 'ni el más lento necesita más de 8 minutos');
if (fails) { console.error(`\n${fails} fallas`); process.exit(1); }
console.log('\nTodo bien');
