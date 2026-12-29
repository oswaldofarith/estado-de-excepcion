// El conductor que se baja cuando le quitas el carro: sale por su puerta, y según el caso protesta
// (brazos en alto, saltitos y un grito), sale corriendo, o corre a avisar a la policía si hay un puesto
// o un patrullero cerca. Si lo alcanza, sube un nivel de alerta (solo si todavía no te buscaban).
// Son pocas personas a la vez (máximo tres) y cada una cuesta cinco llamadas de dibujo.
import { regPerson, UP } from './gente.js';
import * as THREE from 'three';
import { Builder, PRIM, M } from './geom.js';
import { matActor } from './actors.js';
import { heightAt } from './terrain.js';
import { pisoEn } from './suelo.js';
import { enAndenAlto } from './anden.js';
import { openDoor, specOf } from './puerta.js';

const SKIN = ['#8d5a3b', '#a26b47', '#c08a63', '#6e4630', '#d4a27c', '#b47a52'];
const SHIRT = ['#f4f1e8', '#2d7dd2', '#f2c14e', '#e15554', '#3bb273', '#1d3557', '#ffffff', '#f5c400', '#1e4fa3', '#444b55', '#7768ae'];
const PANTS = ['#2b2d42', '#3d405b', '#5c4b3a', '#1f4e79', '#6c757d', '#22223b', '#38506b'];
const HAIR = ['#1b1b1b', '#2e1f14', '#3b2a1a', '#555555', '#140d08'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// lo que gritan (dicho a la guayaquileña, sin groserías)
const PROTEST = ['¡Oe, mi carro!', '¡Ñaño, bájate de ahí!', '¡Ladrón!', '¡Ve, qué te pasa!', '¡Mi carro, no!', '¡Chuta, mi carro!', '¡Devuélveme el carro!', '¡Auxilio, me roban!'];
const SCARED = ['¡Llévatelo, llévatelo!', '¡Tranquilo, tranquilo!', '¡No me hagas nada!', '¡Auxilio!'];
const REPORT = ['¡Policía, policía!', '¡Me robaron el carro!', '¡Ayuda, policía!'];

// ---------- la persona: cuerpo, dos brazos y dos piernas que se mueven por separado ----------
function makeVictim() {
  const skin = pick(SKIN), shirt = pick(SHIRT), pants = pick(PANTS), hair = pick(HAIR);
  const b = new Builder();
  b.addGeometry(PRIM.box, M(0, 1.22, 0, 0.32, 0.62, 0.52), shirt); // torso
  b.addGeometry(PRIM.box, M(0, 0.95, 0, 0.3, 0.16, 0.48), pants); // cadera
  b.addGeometry(PRIM.box, M(0, 1.72, 0, 0.28, 0.3, 0.27), skin); // cabeza
  b.addGeometry(PRIM.box, M(-0.02, 1.88, 0, 0.32, 0.08, 0.3), hair);
  b.addGeometry(PRIM.box, M(0.14, 1.75, 0, 0.04, 0.06, 0.18), '#2a2a2a'); // ojos (miran a +x)
  const arm = new Builder();
  arm.addGeometry(PRIM.box, M(0, -0.28, 0, 0.18, 0.6, 0.14), shirt); // cuelga desde el hombro
  arm.addGeometry(PRIM.box, M(0, -0.63, 0, 0.14, 0.14, 0.12), skin);
  const leg = new Builder();
  leg.addGeometry(PRIM.box, M(0, -0.42, 0, 0.2, 0.84, 0.2), pants);
  leg.addGeometry(PRIM.box, M(0.05, -0.86, 0, 0.3, 0.1, 0.22), '#222222');
  const g = new THREE.Group();
  const geos = [b.build(), arm.build(), leg.build()];
  const body = new THREE.Mesh(geos[0], matActor);
  const armL = new THREE.Mesh(geos[1], matActor), armR = new THREE.Mesh(geos[1], matActor);
  armL.position.set(0, 1.5, 0.33); armR.position.set(0, 1.5, -0.33);
  const legL = new THREE.Mesh(geos[2], matActor), legR = new THREE.Mesh(geos[2], matActor);
  legL.position.set(0, 0.9, 0.12); legR.position.set(0, 0.9, -0.12);
  const rig = new THREE.Group(); // todo lo que se inclina o se cae junto
  rig.add(body, armL, armR, legL, legR);
  body.castShadow = true;
  g.add(rig);
  g.userData = { rig, body, armL, armR, legL, legR, geos };
  regPerson(g, (0.95 + Math.random() * 0.12) * UP);
  return g;
}

// globo con el grito, siempre de frente a la cámara
const bubbleTex = new Map();
function bubbleMaterial(text) {
  let m = bubbleTex.get(text);
  if (m) return m;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = 'bold 44px system-ui, -apple-system, Segoe UI, sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 48, h = 84;
  c.width = w; c.height = h + 18;
  g.font = font;
  g.fillStyle = 'rgba(255,255,255,0.96)';
  g.strokeStyle = 'rgba(20,20,20,0.85)'; g.lineWidth = 5;
  const r = 30;
  g.beginPath();
  g.moveTo(r, 3); g.lineTo(w - r, 3); g.quadraticCurveTo(w - 3, 3, w - 3, r); g.lineTo(w - 3, h - r); g.quadraticCurveTo(w - 3, h - 3, w - r, h - 3);
  g.lineTo(w / 2 + 14, h - 3); g.lineTo(w / 2, h + 14); g.lineTo(w / 2 - 14, h - 3);
  g.lineTo(r, h - 3); g.quadraticCurveTo(3, h - 3, 3, h - r); g.lineTo(3, r); g.quadraticCurveTo(3, 3, r, 3);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#c0392b';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  m = new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, fog: false, transparent: true });
  m.userData.aspect = c.width / c.height;
  bubbleTex.set(text, m);
  return m;
}

export class Carjack {
  constructor(scene, world, traffic, police) {
    this.scene = scene; this.world = world; this.traffic = traffic; this.police = police;
    this.list = [];
    this.camY = 80;
  }

  // el jugador toma el carro v, que manejaba la IA
  eject(v, player) {
    if (this.list.length >= 3) this.remove(this.list[0]);
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    // sale por la puerta del conductor (a la izquierda); si está tapada, por la derecha
    let side = 1;
    const out = v.t.W / 2 + 0.9;
    if (this.world.blocked(v.pos.x + fz * out, v.pos.z - fx * out)) side = -1;
    const lx = fz * side, lz = -fx * side; // hacia afuera de la puerta
    openDoor(v, -side, 1.4); // la puerta del conductor se abre mientras sale (puerta.js)
    const S = specOf(v), door = S.hx - 0.55 * S.len; // por donde está su puerta
    const mesh = makeVictim();
    this.scene.add(mesh);
    const p = {
      mesh, age: 0, st: 'exit', t: 0, speed: 0,
      from: { x: v.pos.x + fx * door + lx * (v.t.W / 2 - 0.35), z: v.pos.z + fz * door + lz * (v.t.W / 2 - 0.35) },
      out: { x: v.pos.x + fx * door + lx * out, z: v.pos.z + fz * door + lz * out },
      // y se hace a un lado, hacia adelante, para no quedarse en la puerta por la que entra el jugador
      aside: { x: v.pos.x + fx * (S.hx + 0.75) + lx * (v.t.W / 2 + 2), z: v.pos.z + fz * (S.hx + 0.75) + lz * (v.t.W / 2 + 2) }, side,
      carro: { x: v.pos.x, z: v.pos.z }, pos: { x: 0, z: 0 }, heading: Math.atan2(lz, lx), phase: Math.random() * 6, car: v,
      bubble: null, bubbleT: 0, down: 0, target: null,
    };
    p.pos.x = p.from.x; p.pos.z = p.from.z;
    // ¿qué hace? si hay policía cerca, puede correr a avisar; si no, protesta o se asusta y huye
    const pol = this.police && this.police.level === 0 ? this.nearestPolice(p.pos.x, p.pos.z, 170) : null;
    const r = Math.random();
    if (pol && r < 0.6) { p.mood = 'report'; p.target = pol; }
    else if (r < (v.metro ? 0.35 : 0.62)) p.mood = 'protest';
    else p.mood = 'flee';
    this.list.push(p);
    this.place(p, 0);
    return p;
  }

  nearestPolice(x, z, R) {
    const pol = this.police;
    let best = null, bd = R;
    for (const ps of pol.posts) if (ps.obj && ps.b) { const d = Math.hypot(ps.b.x - x, ps.b.z - z); if (d < bd) { bd = d; best = { post: ps }; } }
    for (const c of pol.cars) if (c.driver === 'police') { const d = Math.hypot(c.pos.x - x, c.pos.z - z); if (d < bd) { bd = d; best = { car: c }; } }
    return best;
  }
  targetPos(t) { return t.car ? t.car.pos : t.post.b; }

  say(p, list, secs) {
    const txt = pick(list);
    const mat = bubbleMaterial(txt);
    if (!p.bubble) { p.bubble = new THREE.Sprite(mat); p.bubble.renderOrder = 10; this.scene.add(p.bubble); }
    else p.bubble.material = mat;
    p.bubbleT = secs;
  }

  remove(p) {
    this.scene.remove(p.mesh);
    for (const g of p.mesh.userData.geos) g.dispose();
    if (p.bubble) this.scene.remove(p.bubble);
    const i = this.list.indexOf(p);
    if (i >= 0) this.list.splice(i, 1);
  }

  update(dt, player, camera) {
    if (camera) this.camY = camera.position.y;
    const pv = player.vehicle;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.age += dt; p.t += dt;
      const dPlayer = Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z);
      if (dPlayer > 120 || p.age > 40) { this.remove(p); continue; }
      // atropellado: se cae, se levanta y sale corriendo
      if (p.down <= 0 && pv && pv.absSpeed > 4 && p.st !== 'exit') {
        const ox = p.pos.x - pv.pos.x, oz = p.pos.z - pv.pos.z;
        const fx = Math.cos(pv.heading), fz = Math.sin(pv.heading);
        if (Math.abs(ox * fx + oz * fz) < pv.t.L / 2 + 0.4 && Math.abs(-ox * fz + oz * fx) < pv.t.W / 2 + 0.4) {
          p.down = 3; p.heading = Math.atan2(pv.vel.z, pv.vel.x) + Math.PI;
          const vs = pv.absSpeed; p.pos.x += (pv.vel.x / vs) * 2.2; p.pos.z += (pv.vel.z / vs) * 2.2;
          pv.vel.x *= 0.88; pv.vel.z *= 0.88;
          if (p.mood !== 'report') p.mood = 'flee';
          p.st = 'down'; p.t = 0;
        }
      }
      this.step(p, dt, player);
      this.place(p, dt);
    }
  }

  step(p, dt, player) {
    const car = player.vehicle || p.car;
    const toCar = Math.atan2(car.pos.z - p.pos.z, car.pos.x - p.pos.x);
    const dCar = Math.hypot(car.pos.x - p.pos.x, car.pos.z - p.pos.z);
    if (p.st === 'exit') {
      // se baja: se agacha para salir y se endereza afuera de la puerta
      const k = Math.min(1, p.t / 0.6);
      // si el carro venía andando y todavía frena, sale con él: por su puerta y no a través de la de atrás
      const dx = p.car.pos.x - p.carro.x, dz = p.car.pos.z - p.carro.z;
      if (dx || dz) { for (const q of [p.from, p.out, p.aside]) { q.x += dx; q.z += dz; } p.carro.x += dx; p.carro.z += dz; }
      p.pos.x = p.from.x + (p.out.x - p.from.x) * k;
      p.pos.z = p.from.z + (p.out.z - p.from.z) * k;
      if (k >= 1) {
        p.t = 0;
        if (p.mood === 'protest') { p.st = 'protest'; this.say(p, PROTEST, 3.2); p.len = 2.4 + Math.random() * 1.8; }
        else if (p.mood === 'report') { p.st = 'run'; this.say(p, REPORT, 2.6); }
        else { p.st = 'run'; this.say(p, SCARED, 2); }
      }
      return;
    }
    // de la puerta al costado, sin dejar de mirar el carro (después protesta ahí o se va)
    if (p.asT === undefined) p.asT = 0.55;
    if (p.asT > 0 && p.st !== 'down') {
      p.asT -= dt;
      const dx = p.aside.x - p.pos.x, dz = p.aside.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.15) {
        p.heading += angDiff(p.heading, Math.atan2(dz, dx)) * Math.min(1, dt * 12);
        p.speed = 3.4;
        this.move(p, Math.atan2(dz, dx), Math.min(3.4, d / Math.max(dt, 1e-3)), dt);
        return;
      }
    }
    if (p.st === 'down') {
      p.down -= dt;
      if (p.down <= 0) { p.st = 'run'; p.t = 0; }
      return;
    }
    if (p.st === 'protest') {
      // de frente al carro, brazos arriba; se acerca un poco si el carro sigue ahí
      p.heading += angDiff(p.heading, toCar) * Math.min(1, dt * 8);
      p.speed = dCar > 5 && player.vehicle && player.vehicle.absSpeed < 3 ? 1.2 : 0;
      // si el carro arranca hacia él o se va lejos, deja de protestar y se va
      const pv = player.vehicle;
      const coming = pv && pv.absSpeed > 6 && dCar < 14 && (pv.vel.x * (p.pos.x - pv.pos.x) + pv.vel.z * (p.pos.z - pv.pos.z)) > 0;
      if (coming || p.t > p.len || dCar > 30) { p.st = 'run'; p.t = 0; p.mood = coming ? 'flee' : 'walk'; }
      this.move(p, p.heading, p.speed, dt);
      return;
    }
    // corriendo (lejos del carro, o hacia la policía) y después caminando
    let want;
    if (p.mood === 'report' && p.target) {
      const tp = this.targetPos(p.target);
      if (p.target.car && p.target.car.driver !== 'police') { p.mood = 'flee'; p.target = null; }
      else {
        want = Math.atan2(tp.z - p.pos.z, tp.x - p.pos.x);
        if (Math.hypot(tp.x - p.pos.x, tp.z - p.pos.z) < (p.target.car ? 9 : 16)) {
          // llegó: avisa (solo sube la alerta si todavía nadie te buscaba)
          const pol = this.police;
          if (pol && pol.level === 0) pol.crime(1, 'El dueño del carro avisó a la policía', p.pos.x, p.pos.z, true);
          this.say(p, ['¡Allá va mi carro!', '¡Ese se lo llevó!'], 2.5);
          p.mood = 'walk'; p.target = null; p.t = 0;
        }
      }
    }
    if (want === undefined) want = toCar + Math.PI; // lejos del carro
    const run = p.mood === 'report' || (p.mood === 'flee' && p.t < 7);
    const sp = run ? 6.2 : 1.6;
    p.speed += (sp - p.speed) * Math.min(1, dt * 4);
    // esquiva paredes y edificios: prueba de frente, luego un poco a cada lado
    let h = want;
    for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const a = want + off;
      const x = p.pos.x + Math.cos(a) * 2.2, z = p.pos.z + Math.sin(a) * 2.2;
      if (!this.world.blocked(x, z) && !enAndenAlto(x, z)) { h = a; break; }
    }
    p.heading += angDiff(p.heading, h) * Math.min(1, dt * 7);
    this.move(p, p.heading, p.speed, dt);
  }

  move(p, heading, speed, dt) {
    if (!speed) return;
    const nx = p.pos.x + Math.cos(heading) * speed * dt, nz = p.pos.z + Math.sin(heading) * speed * dt;
    if (!this.world.blocked(nx, nz) && (!enAndenAlto(nx, nz) || enAndenAlto(p.pos.x, p.pos.z))) { p.pos.x = nx; p.pos.z = nz; }
  }

  // pone el cuerpo y anima piernas y brazos según lo que está haciendo
  place(p, dt) {
    const u = p.mesh.userData;
    const piso = pisoEn(p.pos.x, p.pos.z), y = p.py = p.py == null || Math.abs(piso - p.py) > 1 ? piso : p.py + (piso - p.py) * Math.min(1, dt * 14);
    p.mesh.position.set(p.pos.x, y, p.pos.z);
    p.mesh.rotation.y = -p.heading;
    p.phase += dt * (2 + p.speed * 2.4);
    let legA = 0, armL = 0, armR = 0, armSide = 0, hop = 0, crouch = 0, fall = 0;
    if (p.st === 'exit') {
      crouch = (1 - Math.min(1, p.t / 0.6)) * 0.45;
      legA = Math.sin(p.t * 10) * 0.35;
    } else if (p.st === 'protest') {
      // brazos en alto, uno y otro, con saltitos de rabia
      const w = p.age * 9;
      armSide = 1;
      armL = 2.5 + Math.sin(w) * 0.45; armR = 2.5 + Math.sin(w + Math.PI) * 0.45;
      hop = Math.max(0, Math.sin(p.age * 7)) * 0.12;
      legA = p.speed ? Math.sin(p.phase) * 0.4 : 0;
    } else if (p.st === 'down') {
      fall = Math.min(1, p.t / 0.2) * (p.down < 0.6 ? p.down / 0.6 : 1);
    } else {
      const k = Math.min(1, p.speed / 6.2);
      legA = Math.sin(p.phase) * (0.35 + 0.55 * k);
      // corriendo: brazos que bombean; si corre a la policía, uno levantado
      armL = Math.sin(p.phase) * (0.25 + 0.75 * k);
      armR = -armL;
      if (p.mood === 'report' && p.speed > 3) { armSide = 1; armR = 2.6 + Math.sin(p.age * 10) * 0.3; }
      hop = Math.abs(Math.cos(p.phase)) * 0.08 * k;
    }
    u.legL.rotation.z = legA; u.legR.rotation.z = -legA;
    if (armSide) {
      // levantar los brazos a los costados (gira sobre el eje x del hombro)
      u.armL.rotation.set(-armL, 0, 0); u.armR.rotation.set(armR, 0, 0);
    } else {
      u.armL.rotation.set(0, 0, armL); u.armR.rotation.set(0, 0, armR);
    }
    u.rig.position.y = hop - crouch;
    u.rig.rotation.z = fall * (-Math.PI / 2 + 0.1);
    u.rig.position.x = 0;
    // globo del grito
    if (p.bubble) {
      p.bubbleT -= dt;
      if (p.bubbleT <= 0) { this.scene.remove(p.bubble); p.bubble = null; }
      else {
        const s = Math.max(2.2, (this.camY - y) * 0.032);
        const a = p.bubble.material.userData.aspect || 4;
        p.bubble.position.set(p.pos.x, y + 3.4 + s * 0.6, p.pos.z);
        p.bubble.scale.set(s * a, s, 1);
        p.bubble.material.opacity = Math.min(1, p.bubbleT * 3);
      }
    }
  }
}
