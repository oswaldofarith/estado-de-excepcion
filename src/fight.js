// Pelea a pie: puñetes, patadas, patada con salto, combos de tres golpes, cubrirse, y la gente que recibe
// los golpes (se dobla, se cae, huye o los devuelve).
//
// Las animaciones están en fightanim.js (sin three). Aquí va la lógica, también sin three ni DOM: todo lo
// que usa del juego llega por el constructor, así pipeline/smoke-pelea.mjs la prueba en Node.
//
// Cómo se pelea
//   · Puñete (P) y patada (K) se encadenan: el siguiente golpe sale apenas el anterior lo permite (su tiempo
//     «cancel»), y lo que se apriete antes queda anotado. Tres golpes seguidos cierran el combo.
//       P P P  derecha, izquierda y gancho          P K K  puñete, patada baja y patada alta
//       K K K  patada baja, de frente y alta        (y las demás mezclas: el tercero es gancho o patada alta)
//   · Patada en el aire (tras saltar) o corriendo: patada con salto.
//   · Aguante: cada persona aguanta 3 puntos. Derecha, izquierda y patada baja quitan 1; gancho, patada de
//     frente y patada alta, 2; la patada con salto, 3. El tercer golpe de un combo siempre tumba. Si pasan
//     5 s sin recibir golpes, se recupera.
//   · Cubrirse (mantener): los golpes que vienen de frente no hacen daño. El jugador aguanta 5 puntos.
//   · Duelo (duel, lo usa la misión «Las Cafivas»): uno contra uno con barras de energía. Cada golpe quita 1 a quien
//     lo recibe, nadie se recupera solo, el rival se cubre un momento después de cada golpe que recibe, responde, a veces
//     encadena dos o tres golpes, y se queda en el piso al caer. Nadie más se mete, no es delito y nadie sale corriendo.
//   · A quién se le pega: la gente que camina por la calle (no a los niños), los conductores que se bajaron
//     de su carro y los policías de los retenes. Con la policía cerca es delito; a un policía, siempre.
import { FIGHT, comboMove, FightLayer } from './fightanim.js';

const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
export const HP = 3, PLAYER_HP = 5;
const NAMES = { punchR: 'derecha', punchL: 'izquierda', hookR: 'gancho', kickLow: 'patada baja', kickFront: 'patada de frente', kickHigh: 'patada alta', jumpKick: 'patada con salto' };
// cuántos devuelven el golpe, según quién es
const BRAVE = { man: 0.45, woman: 0.25, teen: 0.2, old: 0, kid: 0 };
const PED_MOVES = ['punchR', 'punchR', 'punchL', 'punchL', 'kickLow'];
const PED_RATE = 0.82; // sus golpes salen un poco más lentos: se ven venir y da tiempo de cubrirse
// el rival de un duelo, si quien lo arma no dice otra cosa (qué es cada número: cafidif.js)
const DUELO = { hp: HP, pausa: [1.2, 1.1], contra: [0.75, 0.6], seguido: [], firme: 0, amaga: 1, abre: 0, ritmo: 0.74, cubre: 0.62 };
const _push = { x: 0, z: 0, hit: false };

export class Fight {
  constructor({ player, traffic, police = null, carjack = null, sound = null, hud = null, world = null, input, gente, heightAt = () => 0, piso = heightAt, rnd = Math.random }) {
    Object.assign(this, { player, traffic, police, carjack, sound, hud, world, input, gente, heightAt, piso, rnd });
    this.pl = { chain: '', seq: [], grace: 0, move: null, t: 0, hit: false, fin: false, buf: '', ready: 0, hp: PLAYER_HP, calm: 0, st: null, stT: 0, kx: 0, kz: 0, tgt: null, guard: false, blockT: 0, face: null };
    this.threat = null; // quien está peleando con el jugador y más cerca
    this.stats = { swings: 0, hits: 0, kos: 0, combos: 0, blocked: 0, hurt: 0, down: 0, rival: 0 };
    this.duel = null; // { p, hp, max, over, vidaMax, onKO, onLose }
    this.clips = FIGHT; // (las capturas de prueba leen de aquí los tiempos de cada golpe)
  }

  // ------------------------------------------------------------------ el jugador
  update(dt) {
    const P = this.player, pl = this.pl, inp = this.input;
    const key = inp.punchPressed ? 'P' : inp.kickPressed ? 'K' : null;
    inp.punchPressed = inp.kickPressed = false;
    const lay = P.fightLayer();
    P.fLock = null; P.fFace = null; P.fVx = 0; P.fVz = 0; P.fBusy = false;
    if (P.vehicle || P.entering) {
      if (pl.move || pl.st || lay.c) { lay.cut(); this.resetPlayer(); }
      return;
    }
    const S = P.mesh.scale.x, k = this.gente.k;
    pl.calm += dt;
    if (pl.calm > 4 && pl.hp < PLAYER_HP && !pl.st && !this.duel) pl.hp = Math.min(PLAYER_HP, pl.hp + dt * 0.5);
    // el empujón de un golpe recibido se va apagando
    if (pl.kx || pl.kz) {
      P.fVx += pl.kx; P.fVz += pl.kz;
      const d = Math.exp(-dt * 7); pl.kx *= d; pl.kz *= d;
      if (Math.hypot(pl.kx, pl.kz) < 0.05) pl.kx = pl.kz = 0;
    }
    if (pl.face != null) P.fFace = pl.face;
    if (pl.st) {
      P.fLock = 0; P.fBusy = true;
      pl.stT -= dt;
      if (pl.stT <= 0) {
        if (pl.st === 'ko') { pl.st = 'up'; pl.stT = lay.play('getUp', { fade: 0.12 }); pl.face = null; }
        else if (pl.st === 'up') { pl.st = null; if (!this.duel) pl.hp = PLAYER_HP; lay.stop(); }
        else { pl.st = null; pl.face = null; lay.play('ready', { fade: 0.16 }); pl.ready = 1.2; }
      }
      return;
    }
    // hasta dos golpes en espera: quien aprieta tres veces de corrido arma el combo completo
    if (key && pl.buf.length < 2) pl.buf += key;
    if (pl.move) {
      const c = lay.clip(pl.move);
      pl.t += dt;
      P.fLock = 0; P.fBusy = true;
      const h = P.heading, fx = Math.cos(h), fz = Math.sin(h);
      const tp = pl.tgt && pl.t < c.hit + 0.04 ? this.posOf(pl.tgt) : null;
      if (tp) P.fFace = Math.atan2(tp.z - P.pos.z, tp.x - P.pos.x);
      if (c.travel) {
        // patada con salto: avanza mientras va en el aire (menos si ya tiene a alguien encima)
        const [a, b, dist] = c.travel;
        if (pl.t >= a && pl.t < b) {
          let v = (dist * S) / (b - a);
          if (tp) { const gap = Math.hypot(tp.x - P.pos.x, tp.z - P.pos.z) - (c.reach * 0.75 * S + tp.r); v = Math.max(0, Math.min(v * 2, gap / Math.max(0.04, c.hit - pl.t))); if (pl.t > c.hit) v = 0; }
          P.fVx += fx * v; P.fVz += fz * v;
        }
      } else if (pl.t < c.hit) {
        // paso corto hacia el golpe; con alguien delante, lo justo para alcanzarlo
        let v = (0.16 * S) / c.hit;
        if (tp) { const gap = Math.hypot(tp.x - P.pos.x, tp.z - P.pos.z) - (c.reach * 0.82 * S + tp.r); v = Math.max(-1.5 * S, Math.min(4.2 * S, gap / Math.max(0.04, c.hit - pl.t))); }
        P.fVx += fx * v; P.fVz += fz * v;
      }
      if (!pl.hit && pl.t >= c.hit) { pl.hit = true; this.strike(c); }
      if (pl.buf && pl.t >= c.cancel) this.startMove(pl.buf[0]);
      else if (pl.t >= c.dur) { pl.move = null; pl.tgt = null; pl.grace = 0.45; lay.play('ready', { fade: 0.18 }); pl.ready = 1.3; }
      return;
    }
    if (pl.grace > 0) { pl.grace -= dt; if (pl.grace <= 0) { pl.chain = ''; pl.seq.length = 0; } }
    if (pl.buf) { this.startMove(pl.buf[0]); P.fLock = 0; P.fBusy = true; return; }
    const th = this.threat;
    if (inp.guard) {
      // cubrirse: camina despacio, de frente a quien le está pegando
      P.fLock = 0.4; P.fBusy = true;
      if (pl.blockT > 0) { pl.blockT -= dt; if (pl.blockT <= 0) lay.play('guard', { fade: 0.12 }); }
      else if (lay.name !== 'guard' || !lay.on) lay.play('guard', { fade: 0.12 });
      if (th && Math.hypot(th.pos.x - P.pos.x, th.pos.z - P.pos.z) < 4.5 * S) P.fFace = Math.atan2(th.pos.z - P.pos.z, th.pos.x - P.pos.x);
      pl.guard = true; pl.ready = 0;
    } else {
      if (pl.guard) { pl.guard = false; pl.blockT = 0; lay.play('ready', { fade: 0.18 }); pl.ready = 0.6; }
      // con alguien buscándole pelea al lado, sube los puños él solo
      if (th && P.speed < 2 * k && Math.hypot(th.pos.x - P.pos.x, th.pos.z - P.pos.z) < 3.5 * S) {
        if (lay.name !== 'ready' || !lay.on) lay.play('ready', { fade: 0.25 });
        pl.ready = Math.max(pl.ready, 0.4);
      }
      if (pl.ready > 0) {
        pl.ready -= dt;
        if (P.speed > 5.5 * k) pl.ready = 0;
        if (pl.ready <= 0) lay.stop();
      }
    }
  }
  resetPlayer() {
    const pl = this.pl;
    pl.chain = ''; pl.seq.length = 0; pl.grace = 0; pl.move = null; pl.buf = ''; pl.ready = 0; pl.st = null; pl.stT = 0;
    pl.kx = pl.kz = 0; pl.tgt = null; pl.guard = false; pl.blockT = 0; pl.face = null;
  }
  // ¿está en medio de un golpe, tumbado o cubriéndose? (main.js: no abre el teléfono a medio golpe, etc.)
  get busy() { return !!(this.pl.move || this.pl.st); }

  startMove(key) {
    const P = this.player, pl = this.pl, lay = P.fightLayer(), S = P.mesh.scale.x;
    pl.buf = pl.buf.slice(1);
    const jumping = P.jumping();
    const chained = pl.move != null;
    let name;
    if (key === 'K' && (jumping || (!chained && pl.chain === '' && P.speed > 5.5 * this.gente.k))) {
      name = 'jumpKick'; pl.chain = ''; pl.seq.length = 0; pl.fin = true;
    } else {
      name = comboMove(pl.chain, key);
      pl.chain += key; pl.seq.push(name);
      pl.fin = pl.chain.length >= 3;
      if (pl.fin) pl.chain = '';
    }
    const c = lay.clip(name);
    if (jumping) P.stopAction();
    lay.play(name, { from: chained ? c.skip || 0 : jumping && c.arc ? c.arc[0] + 0.03 : 0, fade: chained ? 0.09 : 0.07 });
    pl.move = name; pl.t = lay.t; pl.hit = false; pl.ready = 0; pl.grace = 0; pl.guard = false; pl.blockT = 0;
    pl.tgt = this.pick(P.pos.x, P.pos.z, P.heading, (c.travel ? c.reach + c.travel[2] : 2.3) * S, 0.2);
    this.stats.swings++;
    this.sfx('swing', c);
  }

  // ------------------------------------------------------------------ a quién se le puede pegar
  // el más cercano delante (minDot: qué tan de frente) a menos de «range» contando su cuerpo
  pick(x, z, heading, range, minDot) {
    const fx = Math.cos(heading), fz = Math.sin(heading), k = this.gente.k;
    let best = null, bd = 1e9;
    const D = this.duel;
    const see = (kind, ref, tx, tz, r) => {
      const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz);
      if (d - r > range || d > bd) return;
      if (d > 0.25 && (dx * fx + dz * fz) / d < minDot) return;
      bd = d; best = { kind, ref, r };
    };
    if (D) {
      if (!D.over) see('ped', D.p, D.p.pos.x, D.p.pos.z, 0.3 * D.p.h.look.scale * k);
      return best;
    }
    for (const p of this.traffic.peds) {
      if (Math.abs(p.pos.x - x) > 12 || Math.abs(p.pos.z - z) > 12 || p.down > 0) continue;
      const L = p.h && p.h.look;
      if (!L || L.kind === 'kid' || p.nino) continue; // ni a la mujer que lleva a su hijo de la mano
      if (p.fi && (p.fi.st === 'ko' || p.fi.st === 'up')) continue;
      see('ped', p, p.pos.x, p.pos.z, 0.3 * L.scale * k);
    }
    if (this.carjack) for (const v of this.carjack.list) if (v.st !== 'exit' && v.st !== 'down' && v.down <= 0) see('cj', v, v.pos.x, v.pos.z, 0.42 * k);
    if (this.police && this.police.posts) for (const post of this.police.posts) if (post.officers) for (const o of post.officers) if (!(o.down > 0)) see('cop', o, o.x, o.z, 0.42 * k);
    return best;
  }
  posOf(t) {
    const r = t.ref;
    if (t.kind === 'cop') return { x: r.x, z: r.z, r: t.r };
    return { x: r.pos.x, z: r.pos.z, r: t.r };
  }

  // el golpe del jugador llega: ¿a quién le dio?
  strike(c) {
    const P = this.player, pl = this.pl, S = P.mesh.scale.x;
    const t = this.pick(P.pos.x, P.pos.z, P.heading, c.reach * S, c.who === 'hi' && c.dmg > 1 ? 0.3 : 0.45);
    if (!t) return;
    const tp = this.posOf(t);
    let ux = tp.x - P.pos.x, uz = tp.z - P.pos.z;
    const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
    if (this.duel) { this.hitDuel(t.ref, c, ux, uz); if (pl.fin) pl.seq.length = 0; return; }
    const fin = pl.fin;
    this.stats.hits++;
    this.sfx('hit', c);
    let ko = false;
    if (t.kind === 'ped') ko = this.hitPed(t.ref, c, fin, ux, uz);
    else if (t.kind === 'cj') ko = this.hitVictim(t.ref, c, fin, ux, uz);
    else ko = this.hitCop(t.ref, c, fin, ux, uz);
    if (ko) this.stats.kos++;
    if (fin && pl.seq.length === 3) {
      this.stats.combos++;
      if (this.hud) this.hud.flash(`Combo: ${NAMES[pl.seq[0]]}, ${NAMES[pl.seq[1]]} y ${NAMES[pl.seq[2]]}`, 2.2);
    }
    if (fin) pl.seq.length = 0;
    // los que están cerca se asustan y se van
    for (const p of this.traffic.peds) {
      if (p === t.ref || (p.fi && p.fi.st) || p.down > 0) continue;
      if (Math.hypot(p.pos.x - P.pos.x, p.pos.z - P.pos.z) < 9) this.scare(p, 3 + this.rnd() * 3);
    }
  }

  // ------------------------------------------------------------------ duelo
  // empieza un uno contra uno con p (un peatón de traffic.peds). «o»: qué tan duro es (DUELO) y a quién avisar.
  // vida: con cuántos golpes de aguante empieza el jugador; vidaMax: los que tiene entero
  startDuel(p, { onKO = null, onLose = null, vidaMax = PLAYER_HP, vida = vidaMax, ...o } = {}) {
    const fi = this.fiOf(p), pl = this.pl;
    this.player.fightLayer().stop();
    this.resetPlayer();
    pl.hp = vida; pl.calm = 0;
    const k = { ...DUELO, ...o };
    this.duel = { ...k, p, max: k.hp, over: false, vidaMax, onKO, onLose };
    Object.assign(fi, { st: 'fight', hp: HP, brave: true, age: 0, atkT: 1.5, move: null, vx: 0, vz: 0, cubre: 0, face: null, van: 0, paro: false });
    fi.lay.play('ready', { fade: 0.2 });
    this.threat = p;
    return this.duel;
  }
  endDuel() { this.duel = null; this.pl.hp = PLAYER_HP; }
  hitDuel(p, c, ux, uz) {
    const D = this.duel, fi = this.fiOf(p), Sp = p.h.look.scale * this.gente.k;
    fi.face = Math.atan2(-uz, -ux);
    if (fi.cubre > 0) { // todavía se está cubriendo del golpe anterior
      this.stats.blocked++;
      this.sfx('block', c);
      fi.vx += ux * 1.4 * Sp; fi.vz += uz * 1.4 * Sp;
      if (fi.st === 'fight' && !(fi.move && this.rnd() < D.firme)) { fi.move = null; fi.van = 0; fi.lay.play('blockHit', { fade: 0.04 }); fi.atkT = Math.max(fi.atkT, 0.18); }
      return false;
    }
    this.stats.hits++;
    this.sfx('hit', c);
    D.hp = Math.max(0, D.hp - 1);
    const ko = D.hp <= 0;
    // ya tiene el puño en camino: le duele, pero lo termina
    if (!ko && fi.move && !fi.mhit && this.rnd() < D.firme) { fi.vx += ux * 0.8 * Sp; fi.vz += uz * 0.8 * Sp; return false; }
    fi.move = null; fi.van = 0;
    const v = (ko ? 5 : 4.6) * Sp;
    fi.vx = ux * v; fi.vz = uz * v;
    if (ko) {
      D.over = true; this.stats.kos++;
      fi.st = 'ko'; fi.t = Infinity; fi.lay.play('fall', { fade: 0.06 });
      if (D.onKO) D.onKO(p);
      return true;
    }
    const r = c.who === 'hi' ? 'hitHigh' : 'hitMid';
    fi.st = 'hit'; fi.t = FIGHT[r].dur * 0.9; fi.cubre = fi.paro ? 0 : fi.t + D.cubre; fi.paro = false; // (recién parado, se come dos seguidos)
    fi.lay.play(r, { fade: 0.05 });
    return false;
  }

  // ------------------------------------------------------------------ la gente de la calle
  fiOf(p) {
    if (p.fi) return p.fi;
    const L = p.h.look;
    const fi = { hp: HP, st: null, t: 0, lay: new FightLayer(), vx: 0, vz: 0, calm: 0, brave: this.rnd() < (BRAVE[L.kind] ?? 0.3), age: 0, atkT: 0, move: null, mt: 0, mhit: false, face: null };
    p.fi = fi; p.h.fx = fi.lay;
    return fi;
  }
  dropFi(p) { if (p.fi) { p.fi.lay.cut(); p.fi = null; } if (p.h) p.h.fx = null; }
  hitPed(p, c, fin, ux, uz) {
    const fi = this.fiOf(p), Sp = p.h.look.scale * this.gente.k;
    fi.hp -= c.dmg; fi.calm = 0;
    fi.face = Math.atan2(-uz, -ux);
    fi.move = null;
    const ko = fi.hp <= 0 || fin;
    const v = c.push * Sp * (ko ? 5.5 : 4);
    fi.vx = ux * v; fi.vz = uz * v;
    if (ko) { fi.st = 'ko'; fi.hp = 0; fi.t = 3.6 + this.rnd() * 1.6; fi.lay.play('fall', { fade: 0.06 }); }
    else { const r = c.who === 'hi' ? 'hitHigh' : 'hitMid'; fi.st = 'hit'; fi.t = FIGHT[r].dur * 0.9; fi.lay.play(r, { fade: 0.05 }); }
    // (la alerta sube por cada persona que tumbas a la vista de la policía, no por cada golpe)
    if (ko && this.police) this.police.crime(1, 'Tumbaste a alguien frente a la policía', p.pos.x, p.pos.z);
    return ko;
  }
  // se aleja del jugador por su misma vereda (traffic.js le apura el paso mientras dure)
  scare(p, secs) {
    if (p.fi && p.fi.st) return;
    p.scare = Math.max(p.scare || 0, secs);
    if (!p.to || !p.from) return;
    const P = this.player.pos, dx = p.to.x - p.from.x, dz = p.to.z - p.from.z;
    if (dx * (p.pos.x - P.x) + dz * (p.pos.z - P.z) < 0) { const t = p.from; p.from = p.to; p.to = t; p.side = -p.side; p.via = false; }
  }
  // traffic.js la llama al empezar a mover a cada peatón; devuelve true si ya lo movió y lo posó ella
  ped(p, dt) {
    const fi = p.fi;
    if (!fi) return false;
    if (p.down > 0) { this.dropFi(p); return false; } // lo atropellaron: manda la caída de siempre
    fi.lay.update(dt);
    fi.calm += dt;
    if (fi.calm > 5 && fi.st !== 'ko') fi.hp = Math.min(HP, fi.hp + dt);
    if (!fi.st) {
      if (!fi.lay.c && fi.hp >= HP) this.dropFi(p);
      return false;
    }
    const P = this.player, pl = this.pl, S = P.mesh.scale.x, Sp = p.h.look.scale * this.gente.k;
    const D = this.duel && this.duel.p === p ? this.duel : null, rate = D ? D.ritmo : PED_RATE;
    if (fi.cubre > 0) fi.cubre -= dt;
    let speed = 0;
    if (fi.vx || fi.vz) {
      p.pos.x += fi.vx * dt; p.pos.z += fi.vz * dt;
      const d = Math.exp(-dt * 7); fi.vx *= d; fi.vz *= d;
      if (Math.hypot(fi.vx, fi.vz) < 0.05) fi.vx = fi.vz = 0;
    }
    if (fi.st === 'stand') { // quieto donde está (lo usan las capturas de prueba)
      fi.t -= dt;
      if (fi.t <= 0) fi.st = null;
    } else if (fi.st === 'hit') {
      fi.t -= dt;
      if (fi.t <= 0) {
        if (D) { fi.st = 'fight'; fi.age = 0; fi.atkT = D.contra[0] + this.rnd() * D.contra[1]; fi.lay.play('guard', { fade: 0.12 }); }
        else if (fi.brave && !P.vehicle && !P.entering && pl.st !== 'ko') { fi.st = 'fight'; fi.age = 0; fi.atkT = 0.35 + this.rnd() * 0.5; fi.lay.play('ready', { fade: 0.2 }); }
        else { fi.st = null; fi.lay.stop(); this.scare(p, 7); }
      }
    } else if (fi.st === 'ko') {
      fi.t -= dt;
      if (fi.t <= 0) { fi.st = 'up'; fi.t = fi.lay.play('getUp', { fade: 0.12 }); }
    } else if (fi.st === 'up') {
      fi.t -= dt;
      if (fi.t <= 0) { fi.st = null; fi.hp = HP; fi.brave = false; fi.lay.stop(); this.scare(p, 9); }
    } else if (fi.st === 'fight') {
      fi.age += dt;
      const dx = P.pos.x - p.pos.x, dz = P.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      fi.face = Math.atan2(dz, dx);
      if (D && (D.over || pl.st === 'ko' || pl.st === 'up')) {
        // el jugador está en el piso: el rival lo mira con los puños arriba
        if (fi.move) { fi.move = null; fi.lay.play('ready', { fade: 0.18 }); }
      } else if (!D && (P.vehicle || P.entering || d > 16 || fi.age > 28 || pl.st === 'ko')) {
        // se acabó: el jugador se fue, se subió a un carro o ya está en el piso
        fi.st = null; fi.move = null; fi.lay.stop();
        if (pl.st !== 'ko') this.scare(p, 3);
      } else if (fi.move) {
        const c = FIGHT[fi.move];
        const va = D && !fi.mhit && !fi.van ? rate * D.amaga : rate; // el primer golpe se ve venir
        fi.mt += dt * va; fi.lay.rate = va;
        if (!fi.mhit && fi.mt >= c.hit) { fi.mhit = true; if (d < c.reach * Sp + 0.35 * S) fi.paro = this.hurtPlayer(p, c, dx / d, dz / d) === 'paro'; }
        // en un duelo puede encadenar otro golpe, y otro más, antes de bajar los puños
        if (D && fi.mhit && fi.mt >= c.cancel && fi.van < D.seguido.length && !fi.dado) { fi.dado = true; if (this.rnd() < D.seguido[fi.van]) { fi.van++; this.pega(p, rate, c.skip); } }
        if (fi.move && fi.mt >= FIGHT[fi.move].dur) { fi.move = null; fi.van = 0; fi.lay.play('ready', { fade: 0.18 }); if (D) fi.cubre = 0; fi.atkT = D ? D.pausa[0] + this.rnd() * D.pausa[1] + (fi.paro ? D.abre : 0) : 0.8 + this.rnd() * 1.1; }
      } else {
        if (D && fi.cubre <= 0 && (fi.lay.name === 'guard' || (fi.lay.name === 'blockHit' && fi.lay.t >= FIGHT.blockHit.dur))) fi.lay.play('ready', { fade: 0.2 });
        const want = 0.92 * Sp + 0.3 * S;
        if (d > want + 0.2) { speed = Math.min(3.2, (d - want) * 4 + 0.6); p.pos.x += (dx / d) * speed * dt; p.pos.z += (dz / d) * speed * dt; }
        else if (d < want - 0.45) { speed = 1; p.pos.x -= (dx / d) * speed * dt; p.pos.z -= (dz / d) * speed * dt; }
        if (d < want + 0.4) {
          fi.atkT -= dt;
          if (fi.atkT <= 0) {
            fi.van = 0;
            this.pega(p, rate);
            if (D && D.amaga < 1) fi.cubre = Math.max(fi.cubre, FIGHT[fi.move].hit / (rate * D.amaga)); // mientras arma el golpe tiene la guardia arriba
          }
        }
      }
      if (fi.st === 'fight' && (!this.threat || d < Math.hypot(this.threat.pos.x - P.pos.x, this.threat.pos.z - P.pos.z))) this.threat = p;
    }
    if (this.world && this.world.collide && (speed || fi.vx || fi.vz)) this.world.collide(p.pos, 0.35, _push);
    if (fi.face != null) p.heading += angDiff(p.heading, fi.face) * Math.min(1, dt * 14);
    if (speed > 0.05) {
      p.phase = (p.phase || 0) + dt * (2 + speed * 2.4);
      p.swing = Math.sin(p.phase) * Math.min(0.8, speed * 0.18);
      p.bob = Math.abs(Math.cos(p.phase)) * Math.min(0.06, speed * 0.01);
    } else { p.swing = 0; p.bob = 0; }
    const w = this.world, y = this.heightAt(p.pos.x, p.pos.z) + (w && w.pisoY ? w.pisoY(p.pos.x, p.pos.z) : 0); // (la multitud lo apoya en lo dibujado)
    this.traffic.crowd.pose(p.h, p.pos.x, y, p.pos.z, p.heading, p.swing, p.bob);
    if (this.threat === p && fi.st !== 'fight') this.threat = null;
    return true;
  }
  // le lanza un golpe al jugador
  pega(p, rate, from = 0) {
    const fi = p.fi;
    fi.move = PED_MOVES[Math.floor(this.rnd() * PED_MOVES.length) % PED_MOVES.length];
    this.stats.rival++; fi.mt = from; fi.mhit = false; fi.dado = false; fi.paro = false;
    fi.lay.play(fi.move, { rate, from, fade: 0.1 });
    this.sfx('swing', FIGHT[fi.move], 0.6);
  }
  // lo deja quieto, de cara a «face», unos segundos (capturas de prueba)
  hold(p, secs, face = null) { const fi = this.fiOf(p); fi.st = 'stand'; fi.t = secs; fi.face = face; fi.vx = fi.vz = 0; }
  // antes de mover a los peatones de este cuadro (traffic.js): se vuelve a buscar quién amenaza
  beginPeds() { const t = this.threat; this.threat = t && t.fi && t.fi.st === 'fight' && this.traffic.peds.includes(t) ? t : null; }

  // ------------------------------------------------------------------ conductores bajados y policías
  hitVictim(v, c, fin, ux, uz) {
    v.fhp = (v.fhp ?? HP) - c.dmg;
    const ko = v.fhp <= 0 || fin, k = this.gente.k;
    const push = c.push * 1.45 * k * (ko ? 0.9 : 0.6);
    v.pos.x += ux * push; v.pos.z += uz * push;
    if (v.mood !== 'report') v.mood = 'flee';
    if (ko) { v.down = 3.2; v.st = 'down'; v.t = 0; v.heading = Math.atan2(-uz, -ux); v.fhp = HP; }
    else if (v.st === 'protest') { v.st = 'run'; v.t = 0; }
    if (ko && this.police) this.police.crime(1, 'Tumbaste a alguien frente a la policía', v.pos.x, v.pos.z);
    return ko;
  }
  hitCop(o, c, fin, ux, uz) {
    o.fhp = (o.fhp ?? HP) - c.dmg;
    const ko = o.fhp <= 0 || fin, k = this.gente.k;
    const push = c.push * 1.45 * k * (ko ? 0.9 : 0.5);
    o.x += ux * push; o.z += uz * push;
    const y = this.piso(o.x, o.z); // la vereda o la calle dibujada (suelo.js)
    if (ko) {
      o.down = 5; o.fhp = HP;
      if (o.mesh) { o.mesh.position.set(o.x, y + 0.3, o.z); if (o.mesh.userData.body) o.mesh.userData.body.rotation.z = -Math.PI / 2 + 0.1; }
    } else if (o.mesh) o.mesh.position.set(o.x, y, o.z);
    if (this.police) this.police.crime(2, 'Golpeaste a un policía', o.x, o.z, true);
    return ko;
  }

  // ------------------------------------------------------------------ le pegan al jugador
  // (ux, uz): de quien pega hacia el jugador
  hurtPlayer(p, c, ux, uz) {
    const P = this.player, pl = this.pl, lay = P.fightLayer(), S = P.mesh.scale.x;
    if (pl.st === 'ko' || pl.st === 'up' || P.vehicle || P.entering) return;
    const D = this.duel;
    if (D && (D.over || D.p !== p)) return;
    pl.calm = 0;
    const front = -(Math.cos(P.heading) * ux + Math.sin(P.heading) * uz);
    if (pl.guard && !pl.move && front > 0.2) {
      lay.play('blockHit', { fade: 0.04 }); pl.blockT = FIGHT.blockHit.dur;
      pl.kx = ux * 1.1 * S; pl.kz = uz * 1.1 * S;
      this.stats.blocked++;
      this.sfx('block', c);
      return 'paro';
    }
    pl.hp -= D ? 1 : c.dmg;
    this.stats.hurt++;
    pl.move = null; pl.chain = ''; pl.seq.length = 0; pl.buf = ''; pl.tgt = null; pl.grace = 0; pl.guard = false; pl.blockT = 0;
    pl.face = Math.atan2(-uz, -ux);
    this.sfx('hit', c);
    if (pl.hp <= 0) {
      pl.st = 'ko'; pl.stT = 2.4; pl.hp = 0;
      lay.play('fall', { fade: 0.06 });
      pl.kx = ux * 3.4 * S; pl.kz = uz * 3.4 * S;
      this.stats.down++;
      if (D) { D.over = true; if (D.onLose) D.onLose(p); }
      else if (this.hud) this.hud.flash('Te tumbaron', 2.4);
    } else {
      const r = c.who === 'hi' ? 'hitHigh' : 'hitMid';
      pl.st = 'hurt'; pl.stT = FIGHT[r].dur * 0.6;
      lay.play(r, { fade: 0.05 });
      pl.kx = ux * 1.6 * S; pl.kz = uz * 1.6 * S;
    }
  }

  // ------------------------------------------------------------------ sonido
  sfx(kind, c, gain = 1) {
    const s = this.sound;
    if (!s || !s.ctx || s.ctx.state !== 'running') return;
    try {
      if (kind === 'swing') s.burst({ f: 420, f1: c.dmg > 1 ? 1700 : 1300, q: 1.3, dur: 0.15 + c.hit * 0.25, vol: 0.07 * gain, attack: 0.05 });
      else if (kind === 'block') { s.thud(2.2); s.burst({ f: 900, f1: 400, q: 0.9, dur: 0.06, vol: 0.14 }); }
      else { s.thud(c.dmg > 1 ? 6.5 : 4); s.burst({ f: 1500 + this.rnd() * 500, f1: 500, q: 0.8, dur: 0.07, vol: c.dmg > 1 ? 0.3 : 0.2 }); }
    } catch { /* sin sonido, se pelea igual */ }
  }
}
