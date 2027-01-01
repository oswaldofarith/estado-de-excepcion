// El conductor que se baja cuando le quitas el carro: sale por su puerta, y según el caso protesta
// (brazos en alto, saltitos y un grito), sale corriendo, o corre a avisar a la policía si hay un puesto
// o un patrullero cerca. Si lo alcanza, sube un nivel de alerta (solo si todavía no te buscaban).
// Son personas de la multitud con su cuerpo 3D (personaje.js), tres a la vez como mucho: el de un taxi, un señor de guayabera.
import { gente } from './gente.js';
import * as THREE from 'three';
import { stepWalk } from './crowd.js';
import { taxista, cualquiera, viste3d } from './personaje.js';
import { pisoEn } from './suelo.js';
import { enAndenAlto } from './anden.js';
import { openDoor, specOf } from './puerta.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// lo que gritan (dicho a la guayaquileña, sin groserías)
const PROTEST = ['¡Oe, mi carro!', '¡Ñaño, bájate de ahí!', '¡Ladrón!', '¡Ve, qué te pasa!', '¡Mi carro, no!', '¡Chuta, mi carro!', '¡Devuélveme el carro!', '¡Auxilio, me roban!'];
const SCARED = ['¡Llévatelo, llévatelo!', '¡Tranquilo, tranquilo!', '¡No me hagas nada!', '¡Auxilio!'];
const REPORT = ['¡Policía, policía!', '¡Me robaron el carro!', '¡Ayuda, policía!'];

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
    if (this.traffic.sinGente) return null; // probando un vehículo sin personas en la calle (prueba.js)
    if (this.list.length >= 3) this.remove(this.list[0]);
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    // sale por la puerta del conductor (a la izquierda); si está tapada, por la derecha
    let side = 1;
    const out = v.t.W / 2 + 0.9;
    if (this.world.blocked(v.pos.x + fz * out, v.pos.z - fx * out)) side = -1;
    const lx = fz * side, lz = -fx * side; // hacia afuera de la puerta
    openDoor(v, -side, 1.4); // la puerta del conductor se abre mientras sale (puerta.js)
    const S = specOf(v), door = S.hx - 0.55 * S.len; // por donde está su puerta
    const p = {
      h: null, age: 0, st: 'exit', t: 0, speed: 0,
      from: { x: v.pos.x + fx * door + lx * (v.t.W / 2 - 0.35), z: v.pos.z + fz * door + lz * (v.t.W / 2 - 0.35) },
      out: { x: v.pos.x + fx * door + lx * out, z: v.pos.z + fz * door + lz * out },
      // y se hace a un lado, hacia adelante, para no quedarse en la puerta por la que entra el jugador
      aside: { x: v.pos.x + fx * (S.hx + 0.75) + lx * (v.t.W / 2 + 2), z: v.pos.z + fz * (S.hx + 0.75) + lz * (v.t.W / 2 + 2) }, side,
      carro: { x: v.pos.x, z: v.pos.z }, pos: { x: 0, z: 0 }, heading: Math.atan2(lz, lx), phase: Math.random() * 6, car: v,
      bubble: null, bubbleT: 0, down: 0, target: null, swing: 0, bob: 0,
    };
    p.pos.x = p.from.x; p.pos.z = p.from.z;
    p.h = v.t.taxi ? taxista(this.traffic, p.pos.x, p.pos.z) : cualquiera(this.traffic, p.pos.x, p.pos.z, { guayabera: false });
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
    if (p.h) { if (this.traffic.crowd) this.traffic.crowd.remove(p.h); p.h = null; }
    if (p.bubble) this.scene.remove(p.bubble);
    const i = this.list.indexOf(p);
    if (i >= 0) this.list.splice(i, 1);
  }

  // deja de ser el dueño del carro: un peatón más, o se va
  suelta(p, queda) {
    const h = p.h, T = this.traffic;
    if (queda && h && T.adoptPed) {
      h.act = null; h.seatY = null; h.up = 0;
      if (T.adoptPed({ h, pos: p.pos, heading: p.heading, speed: h.paso3 || 1.3 })) p.h = null;
    }
    this.remove(p);
  }

  update(dt, player, camera) {
    if (camera) this.camY = camera.position.y;
    const pv = player.vehicle;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.age += dt; p.t += dt;
      const dPlayer = Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z);
      // ya lejos, desaparece; si pasó el rato y ya camina tranquilo, sigue su vida por la vereda
      if (dPlayer > 120 || (p.age > 40 && !(p.down > 0))) { this.suelta(p, dPlayer <= 120); continue; }
      // atropellado: se cae, se levanta y sale corriendo
      if (p.down <= 0 && pv && pv.absSpeed > 4 && p.st !== 'exit') {
        const ox = p.pos.x - pv.pos.x, oz = p.pos.z - pv.pos.z;
        const fx = Math.cos(pv.heading), fz = Math.sin(pv.heading);
        if (Math.abs(ox * fx + oz * fz) < pv.t.L / 2 + 0.4 && Math.abs(-ox * fz + oz * fx) < pv.t.W / 2 + 0.4) {
          p.down = 3; p.heading = Math.atan2(pv.vel.z, pv.vel.x);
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

  // pone el cuerpo según lo que está haciendo: se baja sentado y se endereza, reclama con los brazos en alto, corre o cae
  place(p, dt) {
    const piso = pisoEn(p.pos.x, p.pos.z), y = p.py = p.py == null || Math.abs(piso - p.py) > 1 ? piso : p.py + (piso - p.py) * Math.min(1, dt * 14);
    const h = p.h;
    if (h && h.i >= 0) {
      let sit = 0, fall = 0;
      h.act = null; h.up = 0; h.seatY = null;
      if (p.st === 'exit') {
        const k = Math.min(1, p.t / 0.6);
        sit = 1 - k * k * (3 - 2 * k); p.swing = p.bob = 0;
        if (sit > 0.01) h.seatY = y + 0.83 * h.look.scale * gente.k * (1 - sit) + 0.55 * sit; // del asiento del carro a de pie
      } else if (p.st === 'down') {
        fall = Math.min(1, p.t / 0.2) * (p.down < 0.6 ? p.down / 0.6 : 1); p.swing = p.bob = 0;
      } else {
        if (p.speed > 0.05) stepWalk(p, p.speed, dt); else { p.swing *= 0.8; p.bob = 0; }
        if (p.st === 'protest') { h.act = 'protesta'; h.up = Math.max(0, Math.sin(p.age * 7)) * 0.1; } // con saltitos de rabia
        else if (p.mood === 'report' && p.speed > 3) h.act = 'avisa';
      }
      this.traffic.crowd.pose(h, p.pos.x, y, p.pos.z, p.heading, p.swing, p.bob, fall, sit);
      if (!h.m3 && (p.viste = (p.viste || 0) - dt) <= 0) { p.viste = 0.3; viste3d(this.traffic, h, p.pos.x, p.pos.z); }
    }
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
