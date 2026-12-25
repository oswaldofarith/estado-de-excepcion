// El jugador: caminar, correr, saltar, subir y bajar de carros.
import { makeHero, animateHero, heroAction, heroActionLeft, heroStop, heroFight, heroJumping } from './hero.js';
// paso normal: un andar de verdad (antes 4,6, que el cuerpo ya hacía al trote)
const WALK = 3.6;
import { gente } from './gente.js';
import { newGaze, pickGaze } from './mirada.js';
import { heightAt } from './terrain.js';
import { groundY, tickSuelo } from './suelo.js';
import { input } from './input.js';
import { swingDoor, carPanels, panelOpen, setPanel } from './car3d.js';

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const _push = { x: 0, z: 0, hit: false };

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
    // con la cámara baja detrás del hombro, main.js pone aquí hacia dónde mira (si no, null: vista de arriba)
    this.camYaw = null;
    this.sync();
  }

  nearestCar(maxD = 4.5) {
    let best = null, bd = maxD;
    for (const v of this.traffic.vehicles) {
      if (Math.abs(v.lift || 0) > 1.2) continue;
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
  toggleCar(enterOnly) {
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
        this.standUp();
        this.sync();
        return 'ok';
      }
      // sale por el lado izquierdo (el del conductor); si está bloqueado, por el derecho; si los dos, por detrás
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      for (const s of [1, -1, 0]) {
        const x = v.pos.x + fz * s * (v.t.W / 2 + 1.1) - (s === 0 ? fx * (v.t.L / 2 + 1) : 0);
        const z = v.pos.z - fx * s * (v.t.W / 2 + 1.1) - (s === 0 ? fz * (v.t.L / 2 + 1) : 0);
        if (!this.world.blocked(x, z)) {
          this.pos.x = x; this.pos.z = z;
          // la puerta de ese lado se abre y se cierra sola cuando ya salió (en el carro detallado, car3d.js)
          if (s) swingDoor(v, -s, 0.9);
          break;
        }
      }
      v.driver = null;
      this.vehicle = null;
      this.mesh.visible = true;
      // se para de espaldas al carro, como quien acaba de salir del asiento
      const ox = this.pos.x - v.pos.x, oz = this.pos.z - v.pos.z;
      this.heading = Math.hypot(ox, oz) > 0.1 ? Math.atan2(oz, ox) : v.heading;
      this.speed = 0;
      this.busyT = heroAction(this.mesh, 'stand', { rate: 1.7, now: true }) * 0.75;
      this.entering = null;
    } else {
      if (this.entering) return 'busy';
      const v = this.nearestCar();
      if (!v) return 'none';
      const pid = enterOnly ? null : this.panelNear(v);
      if (pid) {
        // abre o cierra la puerta de atrás, el capó o la compuerta; se queda así hasta cerrarla o arrancar
        const open = !panelOpen(v, pid);
        setPanel(v, pid, open);
        return open ? 'open' : 'close';
      }
      if (v.driver === 'ai') {
        // el conductor se baja: protesta, sale corriendo o corre a avisar a la policía (carjack.js)
        if (this.carjack) this.carjack.eject(v, this);
        else {
          const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
          this.traffic.spawnDriverOut?.(v.pos.x + fz * 2.2, v.pos.z - fx * 2.2);
        }
        v.ai = null;
      }
      v.driver = 'player';
      v.yawRate = 0; v.sliding = false;
      // se acerca a la puerta de su lado, se da la vuelta y se sienta; al terminar ya maneja
      const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
      const side = (this.pos.x - v.pos.x) * -fz + (this.pos.z - v.pos.z) * fx >= 0 ? 1 : -1;
      const d = v.t.W / 2 + 0.35;
      this.entering = { v, x0: this.pos.x, z0: this.pos.z, h0: this.heading, t: 0,
        x1: v.pos.x - fz * side * d + fx * v.t.L * 0.05, z1: v.pos.z + fx * side * d + fz * v.t.L * 0.05,
        h1: Math.atan2(fx * side, -fz * side),
        dur: heroAction(this.mesh, 'sit', { rate: 2.1, hold: true }) };
      // abre la puerta de su lado mientras se sienta; se cierra sola al final
      swingDoor(v, side, this.entering.dur * 0.8);
      this.speed = 0;
      this.stoppedT = 0;
      return 'ok';
    }
    this.stoppedT = 0;
    return 'ok';
  }

  // lo bajaron del carro sin el botón (viaje con «Ir ahí», arresto, carro varado en un puente): se para,
  // en vez de quedarse con la pose de sentado (que se sostiene mientras maneja)
  standUp() {
    this.entering = null;
    this.speed = 0; this.stoppedT = 0;
    this.busyT = heroAction(this.mesh, 'stand', { rate: 1.7, now: true }) * 0.75;
  }

  // termina de entrar: ya sentado, el carro es suyo
  finishEnter() {
    const e = this.entering;
    this.entering = null;
    if (!e) return;
    const v = e.v;
    this.vehicle = v;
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
    if (this.vehicle || this.entering || this.fBusy || heroActionLeft(this.mesh) > 0.15) return 'busy';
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
    if (this.vehicle) {
      const v = this.vehicle;
      let throttle = input.throttle, steer = input.steer;
      if (input.touchMode && this.volante) {
        // solo en la prueba de manejo, con la cámara detrás del carro: joystick como volante y pedales (rapiercar.js)
        const mx = input.stickActive ? input.moveX : 0, my = input.stickActive ? input.moveY : 0;
        throttle = Math.abs(my) > 0.18 ? Math.max(-1, Math.min(1, my * 1.35)) : Math.abs(mx) > 0.5 && v.speed > 2 ? 0.35 : 0;
        steer = Math.sign(mx) * Math.max(0, Math.min(1, (Math.abs(mx) - 0.08) * 1.25));
      } else if (input.touchMode && input.stickActive) {
        // en el celular: el carro gira hacia donde apunta el joystick
        const mag = Math.min(1, Math.hypot(input.moveX, input.moveY));
        if (mag > 0.15) {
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
      v.drive(dt, throttle, steer, input.brake);
      this.pos.x = v.pos.x; this.pos.z = v.pos.z;
      this.speed = v.absSpeed;
      this.stoppedT = v.absSpeed < 0.6 ? (this.stoppedT || 0) + dt : 0;
    } else if (this.entering) {
      // entrando al carro: llega a la puerta y se sienta (no se mueve con el joystick)
      const e = this.entering;
      if (e.lx !== undefined && Math.hypot(this.pos.x - e.lx, this.pos.z - e.lz) > 2) {
        // el juego lo llevó a otra parte a medio entrar: el carro queda donde estaba
        if (e.v.driver === 'player') e.v.driver = null;
        this.entering = null; heroStop(this.mesh);
        return this.update(dt);
      }
      e.t += dt;
      const k = Math.min(1, e.t / 0.3), s = k * k * (3 - 2 * k);
      this.pos.x = e.x0 + (e.x1 - e.x0) * s; this.pos.z = e.z0 + (e.z1 - e.z0) * s;
      this.heading = e.h0 + angDiff(e.h0, e.h1) * s;
      e.lx = this.pos.x; e.lz = this.pos.z;
      this.speed = 0;
      animateHero(this.mesh, 0, dt, 0, groundY);
      if (e.t >= e.dur || e.v.dead) this.finishEnter();
    } else {
      const mx = input.moveX, my = input.moveY;
      let mag = Math.min(1, Math.hypot(mx, my));
      // en la vista de arriba el joystick y las flechas apuntan en la pantalla (arriba = norte)
      let want = Math.atan2(-my, mx);
      const h0 = this.heading;
      if (this.camYaw !== null) {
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
      if (fl <= 0) mag = 0;
      const target = mag > 0.1 ? (input.run && fl >= 1 ? 8.5 : WALK) * gente.k * (input.touchMode ? Math.min(1, mag * 1.3) : 1) * fl : 0;
      // arranque y frenada suaves: se nota el paso de quieto a caminar y de caminar a correr
      const rate = target > this.speed ? (this.speed < 4.6 * gente.k ? 9 : 5) : fl <= 0 ? 16 : 8;
      this.speed += (target - this.speed) * Math.min(1, dt * rate);
      // giro suave: se voltea rápido pero sin saltar, y al dar media vuelta frena un momento
      if (mag > 0.1) {
        const d = angDiff(this.heading, want), maxW = (this.speed > 5 * gente.k ? 6 : 8) * dt;
        this.heading += Math.max(-maxW, Math.min(maxW, d * Math.min(1, dt * 10)));
        if (Math.abs(d) > 1.9 && this.speed > 2 * gente.k) this.speed -= this.speed * Math.min(1, dt * 6) * 0.6;
      }
      // pelea: se cuadra de frente a quien le pega (o a quien le va a pegar)
      if (this.fFace != null) { const d = angDiff(this.heading, this.fFace), mw = 13 * dt; this.heading += Math.max(-mw, Math.min(mw, d)); }
      const turn = this.fFace != null ? 0 : angDiff(h0, this.heading) / Math.max(dt, 1e-3);
      // pendiente: subir los cerros cuesta un poco más
      const fx = Math.cos(this.heading), fz = Math.sin(this.heading);
      const slope = (heightAt(this.pos.x + fx, this.pos.z + fz) - heightAt(this.pos.x, this.pos.z));
      const sp = this.speed * (slope > 0 ? Math.max(0.55, 1 - slope * 0.6) : 1);
      // (fVx, fVz): el paso hacia el golpe, el vuelo de la patada con salto o el empujón de un golpe recibido
      this.pos.x += (fx * sp + (this.fVx || 0)) * dt;
      this.pos.z += (fz * sp + (this.fVz || 0)) * dt;
      this.world.collide(this.pos, 0.45, _push);
      // empuje de los carros
      for (const v of this.traffic.vehicles) {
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
      // el cuerpo a la altura del piso que pisa (acera, calle, escalón), y cada pie sobre el suyo
      tickSuelo(this.pos.x, this.pos.z);
      this.sync(dt);
      this.synced = true;
      this.gz ??= newGaze();
      animateHero(this.mesh, this.speed, dt, turn, groundY, pickGaze(this.gz, this.pos.x, this.pos.z, this.heading, this.speed, this.traffic, dt));
    }
    this.near = this.vehicle || this.entering ? null : this.nearestCar();
    this.nearPanel = this.near ? this.panelNear(this.near) : null;
    this.nearPanelOpen = !!this.nearPanel && panelOpen(this.near, this.nearPanel);
    input.inVehicle = !!this.vehicle;
    input.nearCar = !!this.near;
    this.running = input.runToggle;
    if (!this.synced) this.sync(dt);
    this.synced = false;
  }
  // dt: suaviza el paso de un piso a otro (bordillo, escalón); sin dt (lo llevaron a otra parte) va directo
  sync(dt = 0) {
    const x = this.pos.x, z = this.pos.z;
    let y;
    if (this.vehicle) { y = heightAt(x, z); this.gy = null; }
    else {
      const t = groundY(x, z, this.gy ?? undefined);
      y = dt > 0 && this.gy != null && Math.abs(t - this.gy) < 1.5 ? this.gy + (t - this.gy) * Math.min(1, dt * 12) : t;
      this.gy = y;
    }
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.y = -this.heading;
  }
}
