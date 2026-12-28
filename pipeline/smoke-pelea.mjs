// Prueba en Node de la pelea a pie: las animaciones (fightanim.js) y la lógica (fight.js), sin navegador.
//   node pipeline/smoke-pelea.mjs
import { FIGHT, FIGHT_BONES, comboMove, sampleFight, solveAt, FightLayer } from '../src/fightanim.js';
import { Fight, HP, PLAYER_HP } from '../src/fight.js';

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.error('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };

// ---------------------------------------------------------------- animaciones
console.log('Animaciones');
const NB = FIGHT_BONES.length;
{
  const q = new Float32Array(NB * 4), h = new Float32Array(3);
  let bad = 0, low = 0, worst = '';
  for (const [name, c] of Object.entries(FIGHT)) {
    for (let t = 0; t <= c.dur + 1e-6; t += 1 / 120) {
      sampleFight(c, t, q, h);
      for (let j = 0; j < NB; j++) {
        const l = Math.hypot(q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]);
        if (!(Math.abs(l - 1) < 1e-3)) bad++;
      }
      if (![h[0], h[1], h[2]].every(Number.isFinite)) bad++;
      // ningún pie se hunde en el piso
      const s = solveAt(c, t), y = Math.min(s.pts.heelL[1], s.pts.heelR[1], s.pts.toeL[1], s.pts.toeR[1]);
      if (y < -0.04) { low++; worst = name; }
    }
  }
  ok(bad === 0, 'todas las poses salen completas (sin NaN y con los giros normalizados)');
  ok(low === 0, 'ningún pie se hunde más de 4 cm en el piso' + (worst ? ' (' + worst + ')' : ''));
  const strikes = ['hookSideR', 'hookSideL', 'jumpPunch', 'punchR', 'punchL', 'hookR', 'kickLow', 'kickFront', 'kickHigh', 'jumpKick'];
  ok(strikes.every((n) => FIGHT[n] && FIGHT[n].hit > 0 && FIGHT[n].hit < FIGHT[n].cancel && FIGHT[n].cancel <= FIGHT[n].dur), 'cada golpe pega antes de poder encadenar el siguiente');
  // en el momento del golpe, la mano o el pie está de verdad adelante y a la altura que dice
  const reachOf = (n, pt) => { const s = solveAt(FIGHT[n], FIGHT[n].hit); return s.pts[pt]; };
  ok(reachOf('punchR', 'handR')[0] > 0.6 && reachOf('punchL', 'handL')[0] > 0.6, 'los puñetes llegan con el brazo estirado al frente');
  ok(reachOf('hookR', 'handR')[1] > 1.4, 'el gancho sube hasta la quijada');
  ok(reachOf('kickLow', 'toeR')[1] < 0.8 && reachOf('kickLow', 'toeR')[0] > 0.6, 'la patada baja pega a la altura de la pierna');
  ok(reachOf('kickHigh', 'toeR')[1] > 1.3, 'la patada alta pega a la altura de la cabeza');
  ok(reachOf('jumpKick', 'toeR')[0] > 0.8 || reachOf('jumpKick', 'toeL')[0] > 0.8, 'la patada con salto llega con la pierna estirada');
  const air = solveAt(FIGHT.jumpKick, FIGHT.jumpKick.hit);
  ok(Math.min(air.pts.heelL[1], air.pts.heelR[1], air.pts.toeL[1], air.pts.toeR[1]) > 0.25, 'en la patada con salto los dos pies van en el aire');
  ok(comboMove('', 'P') === 'punchR' && comboMove('P', 'P') === 'punchL' && comboMove('PP', 'P') === 'hookR', 'tres puñetes: derecha, izquierda y gancho');
  ok(comboMove('', 'P') === 'punchR' && comboMove('P', 'K') === 'kickLow' && comboMove('PK', 'K') === 'kickHigh', 'puñete y dos patadas: puñete, patada baja y patada alta');
  // la capa funde de un golpe al siguiente sin saltos
  const lay = new FightLayer(); let jump = 0; const prev = new Float32Array(NB * 4);
  lay.play('punchR');
  for (let i = 0; i < 90; i++) {
    if (i === 12) lay.play('punchL', { from: FIGHT.punchL.skip || 0, fade: 0.09 });
    if (i === 24) lay.play('hookR', { from: FIGHT.hookR.skip || 0, fade: 0.09 });
    lay.update(1 / 60);
    if (i > 0) for (let j = 0; j < NB * 4; j += 4) { const d = Math.abs(lay.q[j] * prev[j] + lay.q[j + 1] * prev[j + 1] + lay.q[j + 2] * prev[j + 2] + lay.q[j + 3] * prev[j + 3]); jump = Math.max(jump, Math.acos(Math.min(1, d)) * 2); }
    prev.set(lay.q);
  }
  ok(jump < 0.75, 'de un golpe al siguiente ningún hueso salta (máx ' + jump.toFixed(2) + ' rad por cuadro)');
}

// ---------------------------------------------------------------- lógica
console.log('Pelea');
const DT = 1 / 60;
function world(seed = 1) {
  let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const lay = new FightLayer();
  const player = {
    pos: { x: 0, z: 0 }, heading: 0, speed: 0, vehicle: null, entering: null, mesh: { scale: { x: 1.52 } }, jmp: false,
    fightLayer: () => lay, jumping() { return this.jmp; }, stopAction() { this.jmp = false; },
  };
  const input = { punchPressed: false, kickPressed: false, guard: false };
  const crimes = [];
  const traffic = { peds: [], crowd: { pose() {} } };
  const police = { posts: [], crime: (n, msg, x, z, force) => crimes.push([n, msg, !!force]) };
  const carjack = { list: [] };
  const flashes = [];
  const fight = new Fight({ player, traffic, police, carjack, input, gente: { k: 1 }, rnd, hud: { flash: (t) => flashes.push(t) } });
  const addPed = (x, z, kind = 'man') => {
    const p = { pos: { x, z }, heading: Math.PI, down: 0, speed: 1.4, from: { x: x - 10, z }, to: { x: x + 10, z }, side: 1, h: { look: { kind, scale: 1.45 } } };
    traffic.peds.push(p); return p;
  };
  // un cuadro: la pelea, luego el jugador (lo que hace player.js con lo que ella le deja), luego los peatones
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      fight.update(DT);
      if (player.fFace != null) { let d = player.fFace - player.heading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; player.heading += Math.max(-13 * DT, Math.min(13 * DT, d)); }
      if ((player.fLock ?? 1) <= 0) player.speed = 0;
      player.pos.x += (player.fMove ? player.fMove.x : Math.cos(player.heading) * player.speed) * DT + (player.fVx || 0) * DT; player.pos.z += (player.fMove ? player.fMove.z : Math.sin(player.heading) * player.speed) * DT + (player.fVz || 0) * DT;
      if (player.fMove) player.speed = 0;
      lay.update(DT);
      fight.beginPeds();
      for (const p of traffic.peds) if (!(p.fi && fight.ped(p, DT)) && p.scare > 0) p.scare -= DT;
    }
  };
  const secs = (s) => step(Math.round(s / DT));
  return { fight, player, input, traffic, police, carjack, crimes, flashes, addPed, step, secs, lay };
}
const press = (w, keys, gap = 0.12) => { for (const k of keys) { if (k === 'P') w.input.punchPressed = true; else w.input.kickPressed = true; w.secs(gap); } };

{ // tres puñetes seguidos
  const w = world(), p = w.addPed(1.5, 0);
  w.fight.hold(p, 20, Math.PI);
  press(w, 'PPP'); w.secs(1.2);
  ok(w.fight.stats.swings === 3 && w.fight.stats.hits === 3, 'P P P: salen los tres golpes y los tres llegan (' + w.fight.stats.hits + ')');
  ok(w.fight.stats.combos === 1 && /derecha, izquierda y gancho/.test(w.flashes[0] || ''), 'P P P es el combo derecha, izquierda y gancho');
  ok(p.fi && p.fi.st === 'ko', 'el tercer golpe del combo lo tumba');
  ok(Math.hypot(p.pos.x - w.player.pos.x, p.pos.z - w.player.pos.z) > 1.2, 'cae hacia atrás, lejos del jugador');
  w.secs(9);
  ok(!p.fi || p.fi.st === null, 'a los pocos segundos se levanta');
  ok(p.scare > 0 || !p.fi, 'y se va asustado');
}
{ // puñete y dos patadas
  const w = world(2), p = w.addPed(1.5, 0.2);
  w.fight.hold(p, 20, Math.PI);
  press(w, 'PKK'); w.secs(1.4);
  ok(w.fight.stats.hits === 3 && /puñete|derecha/.test(w.flashes[0] || '') && /patada baja y patada alta/.test(w.flashes[0] || ''), 'P K K: puñete, patada baja y patada alta (' + (w.flashes[0] || 'sin combo') + ')');
  ok(p.fi && p.fi.st === 'ko', 'y lo tumba');
}
{ // golpes sueltos: aguanta tres puntos y se recupera si lo dejan
  const w = world(3), p = w.addPed(1.5, 0);
  w.fight.hold(p, 60, Math.PI);
  p.fi.brave = false;
  const one = () => { w.fight.hold(p, 60, Math.PI); p.scare = 0; w.player.pos.x = p.pos.x - 1.5; w.player.pos.z = p.pos.z; w.player.heading = 0; press(w, 'P'); w.secs(1.3); };
  one(); ok(p.fi.hp === HP - 1 && p.fi.st !== 'ko', 'un puñete suelto le quita 1 de ' + HP + ' y no lo tumba');
  one(); ok(p.fi.hp === HP - 2 && p.fi.st !== 'ko', 'el segundo tampoco');
  w.fight.hold(p, 60, Math.PI); w.secs(8);
  ok(p.fi.hp === HP, 'si lo dejas unos segundos, se recupera');
  one(); one(); one();
  ok(p.fi.st === 'ko', 'al tercer golpe seguido, cae');
}
{ // dos patadas no lo tumban todavía; la tercera cierra el combo de patadas
  const w = world(4), p = w.addPed(1.6, 0);
  w.fight.hold(p, 60, Math.PI); p.fi.brave = false;
  press(w, 'KK'); w.secs(0.5);
  ok(p.fi.st !== 'ko' && p.fi.hp === 1, 'patada baja y patada de frente: le queda 1 de 3');
}
{
  const w = world(5), p = w.addPed(1.6, 0);
  w.fight.hold(p, 60, Math.PI); p.fi.brave = false;
  press(w, 'KKK'); w.secs(1.5);
  ok(w.fight.stats.combos === 1 && p.fi.st === 'ko', `K K K: patada baja, de frente y alta, y lo tumba (${w.flashes.join(' | ')})`);
}
{ // apretando rapidísimo (tres veces en dos décimas) no se pierde ningún golpe
  const w = world(6), p = w.addPed(1.6, 0);
  w.fight.hold(p, 60, Math.PI); p.fi.brave = false;
  press(w, 'PKK', 0.06); w.secs(1.6);
  ok(w.fight.stats.swings === 3 && w.fight.stats.combos === 1 && p.fi.st === 'ko', `P K K apretado de corrido: salen los tres (${w.fight.stats.swings}) y arma el combo`);
}
{ // patada con salto
  const w = world(5), p = w.addPed(3.2, 0);
  w.fight.hold(p, 30, Math.PI);
  w.player.jmp = true;
  press(w, 'K'); w.secs(1.3);
  ok(w.lay.name === 'jumpKick' || w.fight.stats.swings === 1, 'patada en el aire: sale la patada con salto');
  ok(p.fi.st === 'ko' && w.fight.stats.hits === 1, 'la patada con salto tumba de una');
  const w2 = world(6), p2 = w2.addPed(3.4, 0);
  w2.fight.hold(p2, 30, Math.PI);
  w2.player.speed = 8.5; press(w2, 'K'); w2.secs(1.3);
  ok(p2.fi.st === 'ko', 'corriendo, la patada también sale con salto y tumba');
}
{ // no se le pega a los niños, ni desde un carro
  const w = world(7), kid = w.addPed(1.3, 0, 'kid');
  press(w, 'PPP'); w.secs(1.2);
  ok(w.fight.stats.hits === 0 && !kid.fi, 'a los niños no se les pega');
  const w2 = world(8), p = w2.addPed(1.3, 0);
  w2.player.vehicle = {}; press(w2, 'PPP'); w2.secs(1);
  ok(w2.fight.stats.swings === 0 && !p.fi, 'manejando no hay golpes');
}
{ // el que devuelve el golpe, y cubrirse
  const w = world(9), p = w.addPed(1.5, 0);
  w.fight.hold(p, 5, Math.PI); p.fi.brave = true;
  press(w, 'P'); w.secs(0.8);
  ok(p.fi.st === 'fight', 'un valiente, tras el primer golpe, se cuadra a pelear');
  w.secs(7);
  ok(w.fight.stats.hurt > 0, 'y si no te cubres, te pega (' + w.fight.stats.hurt + ' golpes)');
  const hurt = w.fight.stats.hurt, down0 = w.fight.stats.down;
  w.fight.pl.hp = PLAYER_HP; w.fight.pl.st = null; w.fight.pl.stT = 0;
  w.input.guard = true; w.secs(8);
  ok(w.fight.stats.blocked > 0, 'cubriéndote, sus golpes se quedan en los brazos (' + w.fight.stats.blocked + ' parados)');
  ok(w.fight.stats.hurt - hurt <= 1 && w.fight.stats.down === down0, 'y no te hacen daño');
  w.input.guard = false;
  // sin cubrirse, a la larga te tumban; luego te levantas
  let ko = false; for (let i = 0; i < 60 * 40 && !ko; i++) { if (p.fi && p.fi.st !== 'fight' && p.fi.st !== 'hit') { p.fi.st = 'fight'; p.fi.age = 0; } if (p.fi) p.fi.age = 0; w.step(); ko = w.fight.pl.st === 'ko'; }
  ok(ko && /tumbaron/.test(w.flashes.join(' ')), 'sin cubrirte, a la larga te tumban');
  w.secs(6);
  ok(w.fight.pl.st === null && w.fight.pl.hp === PLAYER_HP, 'y te levantas entero');
}
{ // policía y conductor bajado
  const w = world(10);
  const o = { x: 1.4, z: 0, heading: 0, down: 0, mesh: null };
  w.police.posts.push({ officers: [o] });
  press(w, 'PPP'); w.secs(1.2);
  ok(o.down > 0 && w.crimes.some((c) => c[0] === 2 && c[2]), 'pegarle a un policía lo tumba al tercer golpe y sube la alerta');
  const w2 = world(11);
  const v = { pos: { x: 1.4, z: 0 }, st: 'protest', down: 0, mood: 'protest', heading: 0, t: 0 };
  w2.carjack.list.push(v);
  press(w2, 'PKK'); w2.secs(1.4);
  ok(v.st === 'down' && v.down > 0, 'el conductor que bajaste también cae con un combo');
}
{ // la gente de alrededor se asusta
  const w = world(12), p = w.addPed(1.5, 0), other = w.addPed(4, 3);
  w.fight.hold(p, 10, Math.PI);
  press(w, 'P'); w.secs(0.5);
  ok(other.scare > 0, 'los que están cerca se asustan y se alejan');
}

// ---------------------------------------------------------------- el foco y las evasiones
console.log('De frente al oponente');
const dist = (w, p) => Math.hypot(p.pos.x - w.player.pos.x, p.pos.z - w.player.pos.z);
const mira = (w, p) => { let d = Math.atan2(p.pos.z - w.player.pos.z, p.pos.x - w.player.pos.x) - w.player.heading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
// alguien que ya le devuelve los golpes; quieto = no lanza (para medir solo al jugador)
const rival = (seed, d = 1.8, quieto = true) => { const w = world(seed), p = w.addPed(d, 0); w.fight.hold(p, 1, Math.PI); p.fi.st = 'fight'; p.fi.brave = true; p.fi.age = 0; w.quieto = () => { p.fi.age = 0; if (quieto) p.fi.atkT = 9; }; w.quieto(); w.step(3); return { w, p }; };
const anda = (w, p, s, cada) => { for (let i = 0; i < s * 60; i++) { w.quieto(); w.step(); if (cada) cada(); } };
{ // vista de arriba: arriba de la pantalla es -z; el oponente está a la derecha de la pantalla (+x)
  const { w, p } = rival(21);
  ok(w.fight.foe && w.fight.foe.ref === p && w.input.foco, 'con alguien peleándole, queda enfocado');
  let peor = 0, dmin = 9, dmax = 0, vuelta = 0, a0 = null;
  w.input.moveY = -1; // abajo en la pantalla: su derecha
  anda(w, p, 3, () => { peor = Math.max(peor, mira(w, p)); const d = dist(w, p); dmin = Math.min(dmin, d); dmax = Math.max(dmax, d); const a = Math.atan2(w.player.pos.z - p.pos.z, w.player.pos.x - p.pos.x); if (a0 !== null) { let q = a - a0; if (q > Math.PI) q -= 2 * Math.PI; if (q < -Math.PI) q += 2 * Math.PI; vuelta += q; } a0 = a; });
  ok(peor < 0.2, `de lado, nunca deja de mirarlo (se desvía ${(peor * 57.3).toFixed(0)}° como mucho)`);
  ok(Math.abs(vuelta) > 0.8 && dmin > 1 && dmax < 3.2, `y lo rodea (${(vuelta * 57.3).toFixed(0)}°, entre ${dmin.toFixed(1)} y ${dmax.toFixed(1)} m)`);
  ok(/^paso(R|FR|BR)$/.test(w.lay.name), 'con el paso de costado (' + w.lay.name + ')');
  ok(w.fight.foe, 'y por darle la vuelta no lo suelta');
  w.input.moveY = 0; anda(w, p, 0.6);
  ok(Math.hypot(w.player.fMove.x, w.player.fMove.z) < 0.05 && w.lay.name === 'ready', 'al soltar, se queda quieto con los puños arriba');
}
for (const [cam, t] of [[null, 'desde arriba'], [0.3, 'en la vista baja']]) for (const [n, x, y] of [['derecha', 1, 0], ['izquierda', -1, 0], ['atrás', 0, -1], ['adelante', 0, 1]]) {
  // en la vista baja, arriba = hacia el oponente; desde arriba, el oponente está a la derecha de la pantalla
  const { w, p } = rival(22, n === 'adelante' ? 4 : 1.9); w.player.camYaw = cam;
  w.input.dash = cam === null ? { x: y, y: -x } : { x, y };
  const x0 = w.player.pos.x, z0 = w.player.pos.z, d0 = dist(w, p); anda(w, p, 0.4);
  const d = dist(w, p), z = w.player.pos.z - z0;
  if (x) ok(z * x > 1 && mira(w, p) < 0.3 && w.fight.stats.evasiones === 1, `${t}, dos toques a la ${n}: se corre ${Math.abs(z).toFixed(1)} m a ese lado y lo sigue mirando`);
  else if (y < 0) ok(d - d0 > 1 && d > 1.08 * 1.45 + 0.35 * 1.52 + 0.3, `${t}, dos toques atrás: queda a ${d.toFixed(1)} m, fuera del alcance de sus golpes`);
  else ok(d0 - d > 1 && d > 1, `${t}, dos toques adelante: de ${d0.toFixed(1)} a ${d.toFixed(1)} m`);
}
for (const [n, dash, key, clip, d] of [['derecha + puñete', { x: 0, y: -1 }, 'P', 'hookSideR', 1.9], ['izquierda + puñete', { x: 0, y: 1 }, 'P', 'hookSideL', 1.9], ['adelante + puñete', { x: 1, y: 0 }, 'P', 'jumpPunch', 4], ['adelante + patada', { x: 1, y: 0 }, 'K', 'jumpKick', 4]]) for (const [cuando, gap] of [['juntos', 0], ['un poco después', 0.2], ['el golpe primero', -0.05]]) {
  const { w, p } = rival(23, d); let salio = null, hp = p.fi.hp; const pega = () => { if (key === 'P') w.input.punchPressed = true; else w.input.kickPressed = true; };
  const cada = () => { if (w.fight.pl.move) salio = w.fight.pl.move; };
  if (gap < 0) { pega(); anda(w, p, -gap, cada); }
  w.input.dash = dash; if (gap === 0) pega(); else if (gap > 0) { anda(w, p, gap, cada); pega(); }
  anda(w, p, 1.1, cada);
  ok(salio === clip && w.fight.stats.hits === 1, `${n}, ${cuando}: ${salio}, y llega`);
}
{ // la evasión a un costado deja pasar el golpe; sin ella, llega
  let con = 0, sin = 0;
  for (let s = 30; s < 50; s++) for (const esq of [true, false]) {
    const { w, p } = rival(s, 1.7, false); let listo = false;
    for (let i = 0; i < 600 && !listo; i++) { p.fi.age = 0; w.step(); if (p.fi.move) { if (esq) w.input.dash = { x: 0, y: s % 2 ? 1 : -1 }; for (let j = 0; j < 40; j++) w.step(); listo = true; } }
    if (esq) con += w.fight.stats.hurt; else sin += w.fight.stats.hurt;
  }
  ok(sin >= 16 && con <= 1, `esquivando a un lado cuando lanza, no llega (${con} de 20; sin esquivar, ${sin})`);
}
{ // no se encadenan evasiones sin parar
  const { w, p } = rival(24); anda(w, p, 4, () => { w.input.dash = { x: 0, y: 1 }; });
  ok(w.fight.stats.evasiones <= 7, `machacando dos toques, salen ${w.fight.stats.evasiones} evasiones en 4 s`);
}
{ // sin oponente no cambia nada
  const w = world(25); w.input.dash = { x: 1, y: 0 }; w.input.moveX = 1; w.player.speed = 3.6; w.secs(0.5);
  ok(!w.player.fMove && !w.fight.foe && w.fight.stats.evasiones === 0 && w.player.speed === 3.6 && !w.lay.on, 'sin oponente, dos toques no hacen nada y camina como siempre');
  const w2 = world(26); w2.addPed(1.6, 0); w2.input.dash = { x: 1, y: 0 }; w2.secs(0.3);
  ok(!w2.fight.foe && w2.fight.stats.evasiones === 0, 'con alguien que solo pasa, tampoco');
}
{ // irse de verdad suelta el foco; alejarse un paso, no
  const { w, p } = rival(27); w.input.moveX = -1; anda(w, p, 0.5);
  ok(w.fight.foe && w.player.fMove.x < -1, 'un paso atrás no lo suelta');
  anda(w, p, 1.6); ok(!w.fight.foe && !w.player.fMove, 'caminando un rato en sentido contrario, lo suelta');
  const r = rival(28); r.w.input.moveX = -1; r.w.input.run = r.w.input.runToggle = true; anda(r.w, r.p, 0.8);
  ok(!r.w.fight.foe, 'corriendo en sentido contrario, lo suelta enseguida');
}
{ // se acaba la pelea: se suelta
  const { w, p } = rival(29); press(w, 'PPP'); w.secs(1);
  ok(p.fi.st === 'ko' && !w.fight.foe && !w.input.foco && !w.player.fMove, 'cuando cae, vuelve a caminar normal');
}
{ // no se mete en la gente, ni en el oponente
  const { w, p } = rival(31, 1.9); const otro = w.addPed(0, 2.2); w.fight.hold(otro, 60, 0); let m = 9, m2 = 9;
  w.input.moveY = -1; anda(w, p, 1.5, () => { m = Math.min(m, dist(w, otro)); if (!w.fight.pl.dash) w.input.dash = { x: 0, y: -1 }; });
  w.input.moveY = 0; w.input.moveX = 1; w.input.dash = null; anda(w, p, 1.5, () => { m2 = Math.min(m2, dist(w, p)); });
  ok(m > 0.6 && m2 > 0.9, `ni caminando ni esquivando atraviesa a nadie (${m.toFixed(2)} y ${m2.toFixed(2)} m)`);
}

if (fails) { console.error(`\n${fails} fallas`); process.exit(1); }
console.log('\nTodo bien');
