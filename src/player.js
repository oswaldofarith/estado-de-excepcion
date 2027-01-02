// El jugador: caminar, correr, saltar, subir y bajar de carros.
import { makeHero, animateHero, heroAction, heroActionLeft, heroStop, heroFight, heroJumping } from './hero.js';
// paso normal: un andar de verdad (antes 4,6, que el cuerpo ya hacía al trote)
const WALK = 3.6;
import { gente, setPersonK } from './gente.js';
import { newGaze, pickGaze } from './mirada.js';
import { nuevoRato, rato, CERCA } from './ratos.js';
import { Cojera } from './cojera.js';
import { fantasma, levanta, porElAire } from './vuelo.js';
import { heightAt } from './terrain.js';
import { pisoPie, tickSuelo } from './suelo.js';
import { pisoAnden } from './anden.js';
import { yo, casaEn, rumbo, mueve, suelta } from './interior.js';
import { input } from './input.js';
import { carPanels, panelNombre, panelOpen, setPanel } from './car3d.js';
import { openDoor, closeDoor, doorAngle, doorK, tickDoors, specOf } from './puerta.js';
import { standPoint, exitPoint, doorScale, planBoard, planExit, solvePose, mirrorPose, walkPath, roundPath, pathLen, pathAt } from './subir.js';
import { alcance } from './remolques.js';

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const _push = { x: 0, z: 0, hit: false };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };

export class Player {
  constructor(scene, world, traffic, x, z) {
    this.scene = scene; this.world = world; this.traffic = traffic;
    // el hombre de la portada: guayabera crema, barba tupida, pelo corto rebajado (hero.js)
    this.mesh = makeHero({ scale: 1.05 });
    scene.add(this.mesh);
    this.pos = { x, z };
    this.heading = Math.PI; // mirando al oeste, hacia la 9 de Octubre
    this.vehicle = null;
    this.speed = 0;
    this.near = null;
    this.cojera = new Cojera(); // si se baja de un vehículo recién chocado, cojea un rato (damage.js le avisa de los golpes)
    // con la cámara baja detrás del hombro, main.js pone aquí hacia dónde mira (si no, null: vista de arriba)
    this.camYaw = null;
    this.vistaCarro = false; // manejando con la cámara detrás del vehículo
    this.mirandoAtras = false; // y mirando hacia atrás un momento (main.js)
    this.sync();
  }

  nearestCar(maxD = 4.5) {
    let best = null, bd = maxD;
    for (const v of this.traffic.vehicles) {
      if (Math.abs(v.lift || 0) > 1.2 || fantasma(v)) continue;
      const d = Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) - v.t.L * 0.4;
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  // Junto a un carro quieto y sin conductor que trae puertas de atrás, capó y compuerta (car3d.js): cuál queda a
  // mano. Detrás, la compuerta; delante, el capó; al lado de la mitad de atrás, la puerta de atrás de ese lado.
  panelNear(v) {
    if (!v || v.driver || Math.abs(v.speed || 0) > 0.5) return null;
    const ids = carPanels(v);
    if (!ids.length) return null;
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), dx = this.pos.x - v.pos.x, dz = this.pos.z - v.pos.z;
    const lx = dx * fx + dz * fz, lz = dx * -fz + dz * fx, L = v.t.L, W = v.t.W;
    let id = null;
    if (Math.abs(lz) < W / 2 + 0.15) id = lx < -L / 2 + 0.2 ? 'gate' : lx > L / 2 - 0.2 ? 'hood' : null;
    else if (lx < -0.3 && lx > -L / 2 + 0.2) id = lz > 0 ? 'rr' : 'rl';
    return id && ids.includes(id) ? id : null;
  }

  // enterOnly: con Espacio siempre se sube al carro; con E (o el botón grande) se abre lo que quede a mano
  // ya: baja aunque todavía ruede un poco (el que estaba frenando para bajarse, más abajo)
  toggleCar(enterOnly, ya = false) {
    if (this.noCar) return 'busy'; // en plena pelea de una misión no se sube a ningún carro (cafivas.js)
    if (this.vehicle) {
      const v = this.vehicle;
      if (v.absSpeed > 6) return 'fast'; // demasiado rápido para bajarse
      if (Math.abs(v.lift || 0) > 1.2) {
        // en un puente o en un túnel no hay dónde bajarse… salvo que el carro ya no ande (destrozado, en llamas o
        // sin carga): entonces se baja en el piso libre más cercano fuera del puente (main.js pone liftExit)
        const stuck = v.dead || v.burnt || (v.fire && typeof v.fire === 'object') || (v.fuel !== undefined && v.fuel <= 0);
        const spot = stuck && this.liftExit ? this.liftExit(v) : null;
        if (!spot) return 'lift';
        v.driver = null; this.vehicle = null; this.mesh.visible = true;
        this.pos.x = spot.x; this.pos.z = spot.z; this.heading = v.heading;
        this.standUp(true);
        this.cojera.baja(v);
        this.sync();
        return 'ok';
      }
      // el carro todavía rueda: primero frena del todo y ahí se baja solo (update). Antes salía con el carro andando
      // y se quedaba sentado en el aire, junto a la puerta de atrás, mientras el carro se le iba
      if (v.absSpeed > 0.5 && !ya) { if (!this.saliendo || this.saliendo.v !== v) this.saliendo = { v, t: 0 }; return 'ok'; }
      // sale por su puerta (la izquierda, la del conductor); si está tapada, por la derecha; si las dos, por detrás
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading), S = specOf(v), ex = exitPoint(S);
      let spot = null;
      for (const strict of [true, false]) for (const s of [1, -1, 0]) {
        if (spot) break;
        const ax = s ? ex.x : -(v.t.L / 2 + 1), d = s * ex.d;
        const x = v.pos.x + fx * ax + fz * d, z = v.pos.z + fz * ax - fx * d;
        if (!this.world.blocked(x, z) && !(strict && this.carAt(x, z, v))) spot = { x, z, s };
      }
      v.driver = null;
      if (v.t.onSync && v.mesh) v.t.onSync(v); // el muñeco de la moto deja de verse apenas se baja él
      this.vehicle = null;
      this.entering = null;
      this.mesh.visible = true;
      heroStop(this.mesh);
      if (spot) { this.pos.x = spot.x; this.pos.z = spot.z; }
      // queda de espaldas al carro, como quien acaba de salir del asiento
      const ox = this.pos.x - v.pos.x, oz = this.pos.z - v.pos.z;
      this.heading = spot && spot.s ? Math.atan2(-fx * spot.s, fz * spot.s) : Math.hypot(ox, oz) > 0.1 ? Math.atan2(oz, ox) : v.heading;
      this.speed = 0;
      this.busyT = 0.15;
      this.gy = null;
      this.cojera.baja(v);
      if (spot && spot.s) this.startExit(v, S, -spot.s);
    } else {
      if (this.entering || (this.leaving && this.leaving.t < this.leaving.plan.T * 0.72)) return 'busy';
      const v = this.nearestCar();
      if (!v) return 'none';
      const pid = enterOnly ? null : this.panelNear(v);
      if (pid) {
        // abre o cierra la puerta de atrás, el capó o la compuerta; se queda así hasta cerrarla o arrancar
        const open = !panelOpen(v, pid);
        setPanel(v, pid, open);
        return open ? 'open' : 'close';
      }
      let out = null;
      if (v.driver === 'ai') {
        // el conductor se baja: protesta, sale corriendo o corre a avisar a la policía (carjack.js)
        if (this.carjack) out = this.carjack.eject(v, this);
        else {
          const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
          this.traffic.spawnDriverOut?.(v.pos.x + fz * 2.2, v.pos.z - fx * 2.2, v);
        }
        v.ai = null;
      }
      v.driver = 'player';
      v.yawRate = 0; v.sliding = false;
      this.startBoard(v, out);
      this.stoppedT = 0;
      return 'ok';
    }
    this.stoppedT = 0;
    return 'ok';
  }

  // lo bajaron del carro sin el botón (viaje con «Ir ahí», arresto, carro varado en un puente): se para,
  // en vez de quedarse con la pose de sentado (que se sostiene mientras maneja). golpeado: si cojeaba, sigue cojeando
  standUp(golpeado = false) {
    if (!golpeado) this.cojera.cura();
    this.entering = null; this.leaving = null; this.lanza = null;
    this.speed = 0; this.stoppedT = 0;
    heroStop(this.mesh);
    this.busyT = 0.2;
  }

  // ---------- subir y bajar (subir.js: el camino y la pose; puerta.js: la puerta) ----------
  // ¿hay otro vehículo en ese punto?
  carAt(x, z, not = null, m = 0) {
    for (const v of this.traffic.vehicles) {
      if (v === not || Math.abs(v.lift || 0) > 1.2) continue;
      const dx = x - v.pos.x, dz = z - v.pos.z;
      if (dx * dx + dz * dz > (v.t.L / 2 + 2) ** 2) continue;
      const c = Math.cos(v.heading), s = Math.sin(v.heading);
      if (Math.abs(dx * c + dz * s) < v.t.L / 2 + m && Math.abs(dz * c - dx * s) < v.t.W / 2 + m) return true;
    }
    return false;
  }
  // cuánto lugar libre hay hacia afuera de la puerta de ese lado (−1 la del conductor), en metros
  clearAt(v, S, side) {
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading), p = { x: 0, z: 0 };
    for (let d = 0.2; d < 1.35; d += 0.1) for (const x of [S.hx - S.len - 0.15, S.hx - S.len * 0.6]) {
      const z = side * (S.W2 + d);
      p.x = v.pos.x + fx * x - fz * z; p.z = v.pos.z + fz * x + fx * z;
      if (this.world.blocked(p.x, p.z) || this.carAt(p.x, p.z, v)) return d - 0.1;
    }
    return 1.35;
  }
  // El espacio de la maniobra: el del carro visto desde el lado por el que sube (reflejado si es el derecho).
  // f: { x, z, h, y } del carro; side: −1 conductor, 1 pasajero
  toCar(f, side, x, z) { const c = Math.cos(f.h), s = Math.sin(f.h), dx = x - f.x, dz = z - f.z; return { x: dx * c + dz * s, z: -side * (dz * c - dx * s) }; }
  toWorld(f, side, x, z) { const c = Math.cos(f.h), s = Math.sin(f.h), q = -side * z; return { x: f.x + x * c - q * s, z: f.z + x * s + q * c }; }
  frameOf(v) { return { x: v.pos.x, z: v.pos.z, h: v.heading, y: v.mesh && v.mesh.position ? v.mesh.position.y : v.y || 0 }; }

  // empieza a subir: siempre a la puerta del conductor, rodeando el vehículo; solo si esa puerta está tapada (una
  // pared, otro carro pegado) va a la otra. out: el conductor que se está bajando, si había
  startBoard(v, out = null) {
    if (v.vuelo) { levanta(v); v.sync(); } // estaba tirada: la para primero
    const S = specOf(v), f = this.frameOf(v), S0 = this.mesh.userData.baseScale * gente.k, ds = doorScale(S, S0);
    const cl = this.clearAt(v, S, -1), cr = cl < 0.45 ? this.clearAt(v, S, 1) : 0;
    const side = cl < 0.45 && cr >= 0.45 ? 1 : -1, clear = side < 0 ? cl : cr;
    const plan = planBoard(S, ds), p = standPoint(S, ds);
    // con poco lugar al lado, se arrima más al carro y la puerta abre hasta donde se puede
    const a = this.toCar(f, side, this.pos.x, this.pos.z), b = { x: p.x, z: -p.d };
    const cost = (q) => { const w = this.toWorld(f, side, q.x, q.z); return this.world.blocked(w.x, w.z) ? 6 : this.carAt(w.x, w.z, v, 0.1) ? 5 : 0; };
    const path = roundPath(walkPath(a, b, v.t.L / 2, v.t.W / 2, cost, v.vagones ? alcance(v, 0) - v.t.L / 2 : v.t.art && v.mesh.userData.rear ? 9 : 0)), len = pathLen(path);
    // cerca, camina; si tiene que dar la vuelta, trota: que llegar a la puerta no pase de un par de segundos
    const top = Math.max(clamp(len / 1.05, WALK * gente.k * 1.05, 8.5 * gente.k), len / 2.4) * (1 - this.cojera.peso) + Math.max(WALK * gente.k * this.cojera.anda, len / 4) * this.cojera.peso; // (cojeando no trota)
    heroStop(this.mesh);
    this.leaving = null; this.mesh.userData.board = null;
    if (this.mesh.userData.fl && this.mesh.userData.fl.cut) this.mesh.userData.fl.cut();
    v.boarding = true;
    if (!v.apoyo) v.apoyo = { k: 0, y: 0 }; // mientras llega a la puerta, el carro sube despacio a su altura de manejar
    if (v.t.onSync) v.t.onSync(v);
    this.entering = this.maneuver = { v, S, side, plan, yaw: p.yaw, path, len, q: 0, phase: 'walk', dead0: !!v.dead, t: 0, wt: 0, bt: 0, w: 0, out, k: doorK(clear, S.len), ds, S0,
      sp: Math.min(this.speed, 5 * gente.k), top, dur: len / top + 0.35 + plan.T };
  }
  // termina o se corta: el personaje vuelve a su tamaño y suelta la pose
  endManeuver() {
    const e = this.maneuver;
    this.maneuver = null;
    if (!e) return;
    if (e.v) { e.v.boarding = false; if (e.v.t.onSync && e.v.mesh) e.v.t.onSync(e.v); if (!e.exit) closeDoor(e.v, e.side); }
    this.mesh.userData.board = null;
    setPersonK(this.mesh, 1);
  }
  // el tamaño del cuerpo va de a poco hacia el que cabe por la puerta (desde arriba se dibuja más grande que un carro)
  sizeTo(want, dt, rate = 1.25) {
    const base = this.mesh.userData.baseScale * gente.k, cur = this.mesh.scale.x, n = cur + clamp(want - cur, -rate * dt, rate * dt);
    setPersonK(this.mesh, n / base);
    return n;
  }
  // un cuadro de la pose (P) en el espacio del carro f, encima del personaje ya puesto en su sitio
  poseIn(e, f, P, w, dt) {
    const side = e.side, m = this.mesh, o = e.o || (e.o = { c: { air: true }, q: new Float32Array(56), h: new Float32Array(3), w: 0, fist: 0, update() { return this.w; } });
    const r = this.toCar(f, side, this.pos.x, this.pos.z), rel = angDiff(f.h, this.heading);
    const root = { x: r.x, z: r.z, yaw: -side * rel, y: m.position.y - f.y, s: m.scale.x };
    const ref = this.gy ?? m.position.y;
    solvePose(P, root, e.S.seat.y, (x, z) => { const q = this.toWorld(f, side, x, z); return pisoPie(q.x, q.z, ref) - f.y; }, o);
    if (side > 0) mirrorPose(o);
    o.fist = Math.max(P.fistL || 0, P.fistR || 0) * 0.8;
    o.w = w;
    m.userData.board = o;
  }
  // subiendo: camina hasta la puerta y entra. No lo mueve el joystick; con la pose, el cuerpo va donde dice el carro
  board(dt) {
    const e = this.entering, v = e.v;
    e.t += dt;
    if (v.absSpeed > 0.05) { const k = Math.exp(-6 * dt); v.vel.x *= k; v.vel.z *= k; if (v.drive) v.drive(dt, 0, 0, true); } // venía andando: frena
    if (v.apoyo && v.apoyo.k < 1) { v.apoyo.k = Math.min(1, v.apoyo.k + dt / 0.6); v.sync(); }
    const f = this.frameOf(v), side = e.side;
    if (e.phase === 'walk') {
      e.wt += dt;
      const rem = e.len - e.q, dir = pathAt(e.path, e.q + 0.12);
      const near = rem < 0.5 * this.mesh.scale.x, yaw = near ? e.yaw : dir.yaw, want = f.h - side * yaw;
      const d = angDiff(this.heading, want), h0 = this.heading;
      this.heading += clamp(d * Math.min(1, dt * 16), -11 * dt, 11 * dt);
      const tgt = Math.min(e.top, Math.sqrt(2 * 11 * gente.k * Math.max(0, rem)) + 0.7 * gente.k) * (!near && Math.abs(d) > 1.1 ? 0.35 : 1);
      e.sp += (tgt - e.sp) * Math.min(1, dt * (tgt > e.sp ? 10 : 16));
      e.q = Math.min(e.len, e.q + e.sp * this.cojera.ritmo(this.mesh.userData.phase || 0) * dt);
      const p = pathAt(e.path, e.q), w = this.toWorld(f, side, p.x, p.z);
      this.pos.x = w.x; this.pos.z = w.z;
      const there = e.q >= e.len - 1e-3;
      this.speed = there ? 0 : e.sp;
      this.sizeTo(rem < 2.2 * this.mesh.scale.x ? e.ds : e.S0, dt);
      tickSuelo(this.pos.x, this.pos.z);
      this.sync(dt); this.synced = true;
      animateHero(this.mesh, this.speed, dt, angDiff(h0, this.heading) / Math.max(dt, 1e-3), pisoPie);
      // ya en la puerta, y el que salía ya salió: abre
      const wait = e.out && e.out.st === 'exit' && e.t < 1.6;
      if (there && ((Math.abs(angDiff(this.heading, f.h - side * e.yaw)) < 0.35 && !wait) || e.wt > 4.5)) {
        e.phase = 'board'; e.h0 = angDiff(f.h - side * e.yaw, this.heading);
        // la puerta que dejó abierta el otro no se vuelve a abrir
        if (e.plan.open !== null && doorAngle(v, side) > 0.9 * e.k) { openDoor(v, side, Infinity, e.k); e.opened = true; e.bt = 0.3; }
      }
    } else {
      // quien ya aprieta para arrancar, entra un poco más rápido
      const go = Math.abs(input.throttle || 0) > 0.1 || (input.stickActive && Math.hypot(input.moveX, input.moveY) > 0.3);
      e.bt += dt * (go ? 1.25 : 1);
      const { plan } = e;
      if (plan.open !== null) {
        if (!e.opened && e.bt >= plan.open) { openDoor(v, side, Infinity, e.k); e.opened = true; }
        if (!e.closed && e.bt >= plan.close) { closeDoor(v, side); e.closed = true; }
      }
      const P = plan.pose(e.bt, doorAngle(v, side)), w = this.toWorld(f, side, P.hip.x, -P.hip.d);
      this.pos.x = w.x; this.pos.z = w.z;
      this.heading = f.h - side * P.yaw + (e.h0 || 0) * (1 - smooth(e.bt / 0.25));
      this.speed = 0;
      e.w = Math.min(1, e.w + dt / 0.16);
      this.sizeTo(e.bt > plan.T * 0.28 ? plan.s1 : e.ds, dt);
      this.sync(dt); this.synced = true;
      this.poseIn(e, f, P, smooth(e.w), dt);
      animateHero(this.mesh, 0, dt, 0, pisoPie);
      if (e.bt >= plan.T) return this.finishEnter();
    }
    e.lx = this.pos.x; e.lz = this.pos.z;
    if ((v.dead && !e.dead0) || e.t > 9) this.finishEnter();
  }
  // bajando: ya está parado al lado (pos), y el cuerpo sale del asiento hasta ahí
  startExit(v, S, side) {
    const S0 = this.mesh.userData.baseScale * gente.k, plan = planExit(S, S0), cl = this.clearAt(v, S, side);
    openDoor(v, side, 0.95 * plan.T, doorK(cl, S.len));
    this.leaving = this.maneuver = { exit: true, v: null, S, side, plan, f: this.frameOf(v), t: 0, w: 1 };
    this.busyT = plan.T;
    setPersonK(this.mesh, plan.s1 / S0);
  }
  leave(dt) {
    const e = this.leaving, T = e.plan.T;
    e.t += dt;
    // desde que ya está parado, si quiere caminar, camina
    if (e.t < T * 0.72) this.busyT = Math.max(this.busyT, 0.03);
    const S0 = this.mesh.userData.baseScale * gente.k, k = e.t / T;
    if (e.t >= T || this.busyT <= 0) e.w -= dt / 0.16;
    if (e.w <= 0 && Math.abs(this.mesh.scale.x - S0) < 0.02) { this.leaving = null; return this.endManeuver(); }
    this.sizeTo(k < 0.3 ? e.plan.s1 : S0, dt);
    if (e.w > 0) this.poseIn(e, e.f, e.plan.pose(Math.min(e.t, T)), smooth(e.w), dt); else this.mesh.userData.board = null;
  }

  // termina de entrar: ya sentado, el carro es suyo
  finishEnter() {
    const e = this.entering;
    this.entering = null;
    if (!e) return;
    const v = e.v;
    this.endManeuver();
    this.vehicle = v; this.saliendo = null;
    this.mesh.visible = false;
    this.pos.x = v.pos.x; this.pos.z = v.pos.z;
    this.stoppedT = 0;
  }

  // a pie: un salto en el sitio (sigue avanzando si venía caminando o corriendo)
  // pelea (fight.js): la capa de golpes del cuerpo, si va saltando, y cortar el salto para la patada en el aire
  fightLayer() { return heroFight(this.mesh); }
  jumping() { return heroJumping(this.mesh); }
  stopAction() { heroStop(this.mesh); }
  jump() {
    if (this.vehicle || this.entering || this.leaving || this.fBusy || heroActionLeft(this.mesh) > 0.15) return 'busy';
    heroAction(this.mesh, 'jump', { rate: 1.35 });
    return 'jump';
  }

  // Espacio: a pie sube al carro cercano (o salta si no hay ninguno); manejando frena (freno de mano) y,
  // con el carro ya detenido un momento, te baja. Así frenar hasta parar no te saca del carro sin querer.
  spaceAction() {
    if (!this.vehicle) return this.near && !this.noCar ? this.toggleCar(true) : this.jump();
    if ((this.stoppedT || 0) > 0.35 && !input.throttle) return this.toggleCar();
    return 'brake';
  }

  update(dt) {
    tickDoors();
    this.cojera.avanza(dt);
    this.mesh.userData.cojo = this.cojera.peso;
    this.mesh.userData.gesto = null; // solo hace gestos parado y a pie (más abajo)
    // el juego lo sacó de la maniobra (viaje, misión, arresto): vuelve a lo normal
    if (this.maneuver && this.maneuver !== this.entering && this.maneuver !== this.leaving) this.endManeuver();
    if (this.saliendo && this.saliendo.v !== this.vehicle) this.saliendo = null;
    if (this.vehicle) {
      const v = this.vehicle, sal = this.saliendo;
      let throttle = input.throttle, steer = input.steer;
      if (input.touchMode && input.stickActive) {
        // en el celular: el carro gira hacia donde apunta el joystick
        const mag = Math.min(1, Math.hypot(input.moveX, input.moveY));
        if (this.vistaCarro) {
          // con la cámara detrás, el joystick va con el carro: arriba acelera, a los lados gira, abajo frena y retrocede
          const x = Math.abs(input.moveX) < 0.1 ? 0 : (Math.abs(input.moveX) - 0.1) / 0.9;
          steer = Math.sign(input.moveX) * Math.pow(x, 1.4);
          throttle = mag < 0.15 ? 0 : input.moveY < -0.35 ? input.moveY : Math.max(0.35, Math.min(1, input.moveY * 1.25 + 0.25)) * Math.min(1, mag * 1.2);
        } else if (mag > 0.15) {
          const want = Math.atan2(-input.moveY, input.moveX);
          const diff = angDiff(v.heading, want);
          const sp = v.speed;
          // amortigua con el giro actual para no zigzaguear al enderezar
          const yaw = angDiff(this.lastHeading ?? v.heading, v.heading) / Math.max(dt, 1e-3);
          if (Math.abs(diff) > 2.4 && sp < 4) {
            // apunta hacia atrás estando casi quieto: retrocede girando
            throttle = -mag; steer = Math.max(-1, Math.min(1, -angDiff(v.heading, want + Math.PI) * 2));
          } else if (Math.abs(diff) > 1.9 && sp > 9) {
            // giro muy cerrado a buena velocidad: frena mientras dobla
            throttle = -0.6; steer = Math.sign(diff);
          } else {
            throttle = mag * (Math.abs(diff) > 1.2 && sp > 14 ? 0.35 : 1);
            steer = Math.max(-1, Math.min(1, diff * 2.4 - yaw * 0.22));
            if (sp < 0) steer = -steer;
          }
        } else { throttle = 0; steer = 0; }
      } else if (input.touchMode) { throttle = 0; steer = 0; }
      this.lastHeading = v.heading;
      if (sal) { sal.t += dt; steer = 0; throttle = v.speed > 0.8 ? -1 : v.speed < -0.8 ? 1 : 0; } // pidió bajarse: frena a fondo
      v.drive(dt, throttle, steer, input.brake || !!sal);
      this.pos.x = v.pos.x; this.pos.z = v.pos.z;
      this.speed = v.absSpeed;
      this.stoppedT = v.absSpeed < 0.6 ? (this.stoppedT || 0) + dt : 0;
      if (sal && (v.absSpeed <= 0.5 || sal.t > 1.5)) { this.saliendo = null; this.toggleCar(false, true); }
      if (yo.c) suelta();
    } else if (this.entering) {
      const e = this.entering;
      if (e.lx !== undefined && Math.hypot(this.pos.x - e.lx, this.pos.z - e.lz) > 2) {
        // el juego lo llevó a otra parte a medio entrar: el carro queda donde estaba
        if (e.v.driver === 'player') e.v.driver = null;
        this.entering = null; this.endManeuver();
        return this.update(dt);
      }
      this.board(dt);
    } else {
      const mx = input.moveX, my = input.moveY;
      let mag = Math.min(1, Math.hypot(mx, my));
      // pelea con un oponente enfocado: fight.js ya decidió hacia dónde se mueve sin dejar de mirarlo (fMove)
      const fm = this.fMove;
      // en la vista de arriba el joystick y las flechas apuntan en la pantalla (arriba = norte)
      let want = Math.atan2(-my, mx);
      const h0 = this.heading;
      if (this.camYaw !== null && !fm) {
        const cy = this.camYaw;
        if (!input.touchMode) {
          // cámara baja con teclado: W avanza, A y D giran, S da media vuelta y camina hacia la cámara
          if (input.steer) this.heading += input.steer * dt * (input.throttle ? 2.3 : 2.9);
          mag = input.throttle ? 1 : 0;
          want = input.throttle < 0 ? cy + Math.PI : this.heading;
        } else {
          // cámara baja en el celular: el joystick apunta respecto a la cámara (arriba = hacia adelante)
          const fx = Math.cos(cy), fz = Math.sin(cy);
          want = Math.atan2(fz * my + fx * mx, fx * my - fz * mx);
        }
      }
      // en la vista baja la gente se dibuja a su tamaño real (gente.k < 1): el paso se acorta igual,
      // así caminar y correr se ven igual de rápidos para su cuerpo desde arriba y desde abajo
      if (this.busyT > 0) { this.busyT -= dt; if (mag > 0.1) this.busyT -= dt * 2; mag = this.busyT > 0 ? 0 : mag; }
      // pelea (fight.js lo pone cada cuadro): fLock 0 lo planta mientras dura el golpe; cubriéndose camina despacio
      const fl = this.fLock ?? 1;
      if (fl <= 0 || fm) mag = 0;
      if (fm) this.speed = 0;
      // adentro de una casa (interior.js) se corre menos, y en la escalera de caracol se va despacio
      const enC = yo.escalera ? 0.62 : yo.adentro ? 0.8 : 1;
      const target = mag > 0.1 ? (input.run && fl >= 1 && !this.cojera.activa ? (yo.escalera ? WALK : 8.5) : WALK) * enC * gente.k * this.cojera.anda * (input.touchMode ? Math.min(1, mag * 1.3) : 1) * fl : 0;
      // arranque y frenada suaves: se nota el paso de quieto a caminar y de caminar a correr
      const rate = target > this.speed ? (this.speed < 4.6 * gente.k ? 9 : 5) : fl <= 0 ? 16 : 8;
      this.speed += (target - this.speed) * Math.min(1, dt * rate);
      // el caracol lleva el paso por su curva (y la cámara baja gira con él, main.js)
      const x0 = this.pos.x, z0 = this.pos.z;
      let caracol = false;
      yo.giro = 0;
      if (mag > 0.1 && !fm) { const q = rumbo(this, x0, z0, want, this.camYaw !== null && !input.touchMode ? (input.throttle < 0 ? Math.PI : 0) : Math.atan2(my, mx)); if (q !== null) { caracol = true; want = q; } } else if (yo.c) yo.c.sentido = 0;
      // giro suave: se voltea rápido pero sin saltar, y al dar media vuelta frena un momento
      if (mag > 0.1) {
        const d = angDiff(this.heading, want), maxW = (this.speed > 5 * gente.k ? 6 : 8) * dt;
        this.heading += Math.max(-maxW, Math.min(maxW, d * Math.min(1, dt * 10)));
        if (Math.abs(d) > 1.9 && this.speed > 2 * gente.k) this.speed -= this.speed * Math.min(1, dt * 6) * 0.6;
      }
      if (caracol) yo.giro = angDiff(h0, this.heading);
      // pelea: se cuadra de frente a quien le pega (o a quien le va a pegar)
      if (this.fFace != null) { const d = angDiff(this.heading, this.fFace), mw = 13 * dt; this.heading += Math.max(-mw, Math.min(mw, d)); }
      const turn = this.fFace != null ? 0 : angDiff(h0, this.heading) / Math.max(dt, 1e-3);
      // pendiente: subir los cerros cuesta un poco más
      const fx = Math.cos(this.heading), fz = Math.sin(this.heading);
      const slope = (heightAt(this.pos.x + fx, this.pos.z + fz) - heightAt(this.pos.x, this.pos.z));
      const ritmo = this.cojera.ritmo(this.mesh.userData.phase || 0); // cojeando, el cuerpo va a tirones
      const sp = this.speed * ritmo * (slope > 0 ? Math.max(0.55, 1 - slope * 0.6) : 1);
      // (fVx, fVz): el paso hacia el golpe, el vuelo de la patada con salto o el empujón de un golpe recibido
      this.pos.x += (fx * sp + (this.fVx || 0) + (fm ? fm.x : 0)) * dt;
      this.pos.z += (fz * sp + (this.fVz || 0) + (fm ? fm.z : 0)) * dt;
      if (this.lanza && !porElAire(this.lanza, this.pos, this.world, dt)) this.lanza = null;
      this.world.collide(this.pos, 0.45, _push, casaEn(this.pos.x, this.pos.z) || casaEn(x0, z0) ? 'casa' : true);
      // empuje de los carros
      for (const v of this.traffic.vehicles) {
        if (this.lanza || fantasma(v)) continue;
        const ox = this.pos.x - v.pos.x, oz = this.pos.z - v.pos.z;
        const vfx = Math.cos(v.heading), vfz = Math.sin(v.heading);
        const along = ox * vfx + oz * vfz, side = ox * -vfz + oz * vfx;
        const hl = v.t.L / 2 + 0.4, hw = v.t.W / 2 + 0.4;
        if (Math.abs(along) < hl && Math.abs(side) < hw) {
          const pa = hl - Math.abs(along), ps = hw - Math.abs(side);
          if (ps < pa) { const s = Math.sign(side) || 1; this.pos.x += -vfz * s * ps; this.pos.z += vfx * s * ps; }
          else { const s = Math.sign(along) || 1; this.pos.x += vfx * s * pa; this.pos.z += vfz * s * pa; }
        }
      }
      mueve(this.pos, x0, z0, this.gy); // las paredes y los muebles de la casa donde esté
      // el cuerpo a la altura del piso que pisa (acera, calle, escalón), y cada pie sobre el suyo
      tickSuelo(this.pos.x, this.pos.z);
      this.sync(dt);
      this.synced = true;
      if (this.leaving) this.leave(dt);
      this.gz ??= newGaze();
      const u = this.mesh.userData;
      u.gesto = rato(this.rt ??= nuevoRato(), u, !fm && !this.leaving && this.speed < 0.1 && Math.abs(turn) < 0.4 && !u.act && !u.board && !(u.fl && u.fl.c), () => this.solo(), dt);
      animateHero(this.mesh, fm ? fm.paso : this.speed, dt, turn, pisoPie, pickGaze(this.gz, this.pos.x, this.pos.z, this.heading, this.speed, this.traffic, dt));
    }
    this.near = this.vehicle || this.entering ? null : this.nearestCar();
    this.nearPanel = this.near ? this.panelNear(this.near) : null;
    this.nearPanelName = this.nearPanel && panelNombre(this.near, this.nearPanel); // su nombre en los avisos (hud.js)
    this.nearPanelOpen = !!this.nearPanel && panelOpen(this.near, this.nearPanel);
    input.inVehicle = !!this.vehicle;
    input.cojo = this.cojera.activa && !this.vehicle; // no puede correr
    input.nearCar = !!this.near; input.nearRopa = !!this.nearRopa; input.nearPuerta = !!this.nearPuerta;
    this.running = input.runToggle;
    if (!this.synced) this.sync(dt);
    this.synced = false;
  }
  // ¿no hay nadie (ni un carro andando) cerca? Para no tirarle un golpe al aire en la cara a alguien
  solo() {
    const { x, z } = this.pos, lejos = (p, r) => Math.abs(p.x - x) > r || Math.abs(p.z - z) > r;
    return (this.traffic.peds || []).every((p) => lejos(p.pos, CERCA)) && this.traffic.vehicles.every((v) => Math.abs(v.speed || 0) < 0.5 || lejos(v.pos, CERCA + 4));
  }
  // dt: suaviza el paso de un piso a otro (bordillo, escalón); sin dt (lo llevaron a otra parte) va directo
  sync(dt = 0) {
    const x = this.pos.x, z = this.pos.z;
    let y;
    if (this.vehicle) { y = heightAt(x, z); this.gy = null; }
    else {
      // (en los escalones de la Metrovía se acomoda más rápido: corriendo iba quedando metido al subir y en el aire al bajar)
      const t = pisoPie(x, z, this.gy ?? undefined, true), k = yo.escalera || pisoAnden(x, z) > -Infinity ? 18 : 12;
      y = dt > 0 && this.gy != null && Math.abs(t - this.gy) < 1.5 ? this.gy + (t - this.gy) * Math.min(1, dt * k) : t;
      this.gy = y;
    }
    this.mesh.position.set(x, y + (this.lanza && !this.vehicle ? this.lanza.h : 0), z); // (lanza: salió despedido de su moto)
    this.mesh.rotation.y = -this.heading;
  }
}
