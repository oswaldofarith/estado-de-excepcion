// Prueba en Node de las peleas de «Las Cafivas» (fight.js, modo duelo): tú aguantas 5 golpes y cada rival, 3.
//   node pipeline/smoke-cafivas.mjs
import { FightLayer } from '../src/fightanim.js';
import { Fight, PLAYER_HP } from '../src/fight.js';

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.error('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };
const DT = 1 / 60;
function world(seed = 1) {
  let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const lay = new FightLayer();
  const player = { pos: { x: 0, z: 0 }, heading: 0, speed: 0, vehicle: null, entering: null, mesh: { scale: { x: 1.52 } }, fightLayer: () => lay, jumping: () => false, stopAction() {} };
  const input = { punchPressed: false, kickPressed: false, guard: false };
  const traffic = { peds: [], crowd: { pose() {} } }, crimes = [];
  const fight = new Fight({ player, traffic, police: { posts: [], crime: (...a) => crimes.push(a) }, carjack: { list: [] }, input, gente: { k: 1 }, rnd, hud: { flash() {}, toast() {} } });
  const p = { pos: { x: 3.8, z: 0 }, heading: Math.PI, down: 0, speed: 1.4, story: true, from: { x: -10, z: 0 }, to: { x: 10, z: 0 }, side: 1, h: { look: { kind: 'man', scale: 1.45 } } };
  traffic.peds.push(p);
  const got = { ko: 0, lose: 0 };
  const start = () => fight.startDuel(p, { hp: 3, onKO: () => got.ko++, onLose: () => got.lose++ });
  const step = () => {
    fight.update(DT);
    if (player.fFace != null) player.heading = player.fFace;
    if ((player.fLock ?? 1) <= 0) player.speed = 0;
    player.pos.x += (Math.cos(player.heading) * player.speed + (player.fVx || 0)) * DT; player.pos.z += (Math.sin(player.heading) * player.speed + (player.fVz || 0)) * DT;
    for (const q of [player.pos, p.pos]) { const d = Math.hypot(q.x - 1.9, q.z); if (d > 4) { q.x = 1.9 + ((q.x - 1.9) / d) * 4; q.z = (q.z / d) * 4; } }
    lay.update(DT); fight.beginPeds(); if (p.fi) fight.ped(p, DT);
  };
  return { fight, player, input, p, got, start, step, crimes };
}

console.log('El rival aguanta 3 golpes');
for (const seed of [1, 2, 3, 4]) {
  const w = world(seed); w.start();
  let t = 0, prev = 3; const caidas = [];
  for (; t < 60 && !w.got.ko; t += DT) {
    const d = Math.hypot(w.p.pos.x - w.player.pos.x, w.p.pos.z - w.player.pos.z);
    w.player.heading = Math.atan2(w.p.pos.z - w.player.pos.z, w.p.pos.x - w.player.pos.x);
    w.player.speed = d > 2 ? 3 : 0;
    if (d < 2.4 && Math.round(t / DT) % 25 === 0) w.input.punchPressed = true;
    w.step();
    if (w.fight.duel.hp !== prev) { caidas.push(prev - w.fight.duel.hp); prev = w.fight.duel.hp; }
  }
  ok(w.got.ko === 1 && caidas.join() === '1,1,1', `semilla ${seed}: cae al tercer golpe (${t.toFixed(1)} s)`);
  for (let i = 0; i < 60 * 15; i++) w.step();
  ok(w.p.fi && w.p.fi.st === 'ko' && w.got.ko === 1, 'y no se levanta');
  ok(w.crimes.length === 0, 'la pelea de la misión no llama a la policía');
}
console.log('Tú aguantas 5');
for (const seed of [5, 6, 7]) {
  const w = world(seed); w.start();
  let t = 0, prev = PLAYER_HP; const caidas = [];
  for (; t < 120 && !w.got.lose; t += DT) { w.step(); const hp = w.fight.pl.hp; if (hp < prev) caidas.push(prev - hp); prev = hp; }
  ok(w.got.lose === 1 && caidas.reduce((a, b) => a + b, 0) === PLAYER_HP, `semilla ${seed}: sin defenderte te noquea al quinto (${caidas.join('+')}, ${t.toFixed(0)} s)`);
  ok(t > 7, 'y no de golpe');
  // otra vez: los dos enteros
  w.player.pos.x = 0; w.player.pos.z = 0; w.p.pos.x = 3.8; w.p.pos.z = 0; w.start();
  ok(w.fight.pl.hp === PLAYER_HP && w.fight.duel.hp === 3 && !w.fight.duel.over, 'al reintentar, los dos empiezan enteros');
  w.fight.endDuel(); ok(!w.fight.duel, 'al terminar, la pelea normal queda como antes');
}
console.log('Cubrirse sirve');
{
  const w = world(8); w.start(); w.input.guard = true;
  for (let i = 0; i < 60 * 30; i++) w.step();
  ok(w.got.lose === 0, `30 s cubriéndote: sigues en pie (${w.fight.pl.hp} de ${PLAYER_HP}, ${w.fight.stats.blocked} parados)`);
}
if (fails) { console.error(`\n${fails} fallas`); process.exit(1); }
console.log('\nTodo bien');
