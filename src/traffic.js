// Tráfico ambiental, peatones e iguanas.
import * as THREE from 'three';
import { Vehicle, makePerson, animatePerson, randomCarType, matActor } from './actors.js';
import { graph, randomEdgeAround } from './graph.js';
import { heightAt } from './terrain.js';
import { Builder, PRIM, M } from './geom.js';

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export class Traffic {
  constructor(scene, world, opts) {
    this.scene = scene;
    this.world = world;
    this.maxCars = opts.cars;
    this.maxPeds = opts.peds;
    this.vehicles = []; // todos los vehículos (IA, estacionados, el del jugador)
    this.peds = [];
    this.iguanas = [];
    this.timer = 0;
  }

  addVehicle(v) { this.vehicles.push(v); this.scene.add(v.mesh); return v; }
  removeVehicle(v) { this.scene.remove(v.mesh); this.vehicles.splice(this.vehicles.indexOf(v), 1); }

  spawnCar(px, pz) {
    const e = randomEdgeAround(px, pz, 80, 230, (e) => e.drive && e.t !== 'service' && !e.steps);
    if (!e) return;
    const forward = e.oneway || Math.random() < 0.5;
    const from = forward ? e.a : e.b, to = forward ? e.b : e.a;
    const type = e.major ? randomCarType() : (Math.random() < 0.5 ? 'taxi' : 'compact');
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
    const lane = e.oneway ? 0 : Math.max(1.6, e.w * 0.25);
    const t = 0.3 + Math.random() * 0.4;
    const x = from.x + dx * t - (dz / l) * lane, z = from.z + dz * t + (dx / l) * lane;
    // ni en un puente o túnel a medio camino (aparecería a la altura equivocada)
    if (this.world.elev && this.world.elev.near(x, z)) return;
    // no aparecer encima de otro carro
    for (const v of this.vehicles) if (Math.hypot(v.pos.x - x, v.pos.z - z) < 9) return;
    const v = new Vehicle(this.world, type, x, z, Math.atan2(dz, dx));
    v.driver = 'ai';
    v.ai = { from, to, edge: e, lane, speed: 6, stuck: 0 };
    this.pickNext(v);
    this.addVehicle(v);
  }

  pickNext(v) {
    const ai = v.ai;
    const din = Math.atan2(ai.to.z - ai.from.z, ai.to.x - ai.from.x);
    const opts = ai.to.edges.filter((e) => e !== ai.edge && e.drive && !e.steps && (!e.oneway || e.a === ai.to));
    let next = null;
    if (opts.length) {
      // prefiere seguir derecho
      let total = 0;
      const w = opts.map((e) => {
        const other = e.a === ai.to ? e.b : e.a;
        const d = Math.abs(angDiff(din, Math.atan2(other.z - ai.to.z, other.x - ai.to.x)));
        const wt = (d < 0.5 ? 4 : d < 1.9 ? 1.2 : 0.1) * (e.major ? 1.5 : 1) * (e.t === 'service' ? 0.2 : 1);
        total += wt;
        return wt;
      });
      let r = Math.random() * total;
      for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) { next = opts[i]; break; } }
      next = next || opts[0];
    } else if (!ai.edge.oneway) next = ai.edge; // vuelta en U al final de la calle
    ai.next = next;
    const nTo = next ? (next.a === ai.to ? next.b : next.a) : null;
    // punto de paso desplazado hacia el carril derecho
    const r1x = -Math.sin(din), r1z = Math.cos(din);
    let rx = r1x, rz = r1z, turn = 0;
    if (nTo && nTo !== ai.from) {
      const dout = Math.atan2(nTo.z - ai.to.z, nTo.x - ai.to.x);
      turn = Math.abs(angDiff(din, dout));
      rx += -Math.sin(dout); rz += Math.cos(dout);
      const l = Math.hypot(rx, rz);
      if (l > 0.2) { rx /= l; rz /= l; } else { rx = r1x; rz = r1z; }
    }
    const lane = ai.lane;
    ai.wp = { x: ai.to.x + rx * lane, z: ai.to.z + rz * lane };
    ai.turn = turn;
  }

  advance(v) {
    const ai = v.ai;
    if (!ai.next) return false;
    const nTo = ai.next.a === ai.to ? ai.next.b : ai.next.a;
    ai.from = ai.to; ai.to = nTo; ai.edge = ai.next;
    ai.lane = ai.edge.oneway ? 0 : Math.max(1.6, ai.edge.w * 0.25);
    this.pickNext(v);
    return true;
  }

  updateAI(v, dt, player) {
    const ai = v.ai;
    const dx = ai.wp.x - v.pos.x, dz = ai.wp.z - v.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.6 || (dist < 8 && (dx * Math.cos(v.heading) + dz * Math.sin(v.heading)) < 0)) {
      if (!this.advance(v)) return false;
    }
    let target = ai.edge.major ? 12.5 : ai.edge.t === 'service' ? 5 : 9.5;
    if (dist < 16 && ai.turn > 0.6) target = Math.min(target, 5 + (dist / 16) * 4);
    // frena si hay algo delante
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    const check = (x, z, rad) => {
      const ox = x - v.pos.x, oz = z - v.pos.z;
      const ahead = ox * fx + oz * fz;
      if (ahead <= 0 || ahead > 16) return;
      const side = Math.abs(ox * -fz + oz * fx);
      if (side < rad) target = Math.min(target, Math.max(0, (ahead - v.t.L * 0.5 - 3.5) * 1.1));
    };
    for (const o of this.vehicles) if (o !== v && Math.abs(o.y - v.y) < 2) check(o.pos.x, o.pos.z, 2.3);
    const level = Math.abs(v.lift || 0) < 1.5; // en el puente o en el túnel no hay peatones
    if (level && player && !player.vehicle) check(player.pos.x, player.pos.z, 2.2);
    if (level) for (const p of this.peds) if (!p.down) check(p.pos.x, p.pos.z, 1.6);
    ai.speed += Math.max(-14 * dt, Math.min(6 * dt, target - ai.speed));
    if (ai.speed < 0) ai.speed = 0;
    // dirección hacia el punto de paso
    const want = Math.atan2(dz, dx);
    const maxTurn = Math.max(1.2, ai.speed / 3.5) * dt;
    v.heading += Math.max(-maxTurn, Math.min(maxTurn, angDiff(v.heading, want)));
    const nfx = Math.cos(v.heading), nfz = Math.sin(v.heading);
    v.vel.x = nfx * ai.speed; v.vel.z = nfz * ai.speed;
    v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt;
    v.steerVis = angDiff(v.heading, want) * 0.8;
    ai.stuck = ai.speed < 0.3 ? ai.stuck + dt : 0;
    v.sync();
    return true;
  }

  spawnPed(px, pz) {
    const e = randomEdgeAround(px, pz, 30, 150, (e) => e.t !== 'motorway' && e.t !== 'service');
    if (!e) return;
    const t = 0.2 + Math.random() * 0.6;
    const forward = Math.random() < 0.5;
    const from = forward ? e.a : e.b, to = forward ? e.b : e.a;
    const side = e.drive ? (Math.random() < 0.5 ? -1 : 1) * (e.w / 2 + 1.5) : (Math.random() - 0.5) * Math.min(2, e.w * 0.5);
    const ped = { from, to, edge: e, side, speed: 1.1 + Math.random() * 0.6, mesh: makePerson(), pos: { x: 0, z: 0 }, heading: 0, down: 0, flee: 0 };
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
    ped.pos.x = from.x + dx * t - (dz / l) * side; ped.pos.z = from.z + dz * t + (dx / l) * side;
    if (this.world.blocked(ped.pos.x, ped.pos.z)) return;
    this.peds.push(ped);
    this.scene.add(ped.mesh);
  }

  updatePed(p, dt, player) {
    if (p.down > 0) {
      p.down -= dt;
      if (p.down <= 0) { p.mesh.rotation.z = 0; p.mesh.userData.body.rotation.z = 0; }
      return;
    }
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, l = Math.hypot(dx, dz) || 1;
    const tx = p.to.x - (dz / l) * p.side, tz = p.to.z + (dx / l) * p.side;
    let mx = tx - p.pos.x, mz = tz - p.pos.z;
    const d = Math.hypot(mx, mz);
    if (d < 1) {
      const opts = p.to.edges.filter((e) => e !== p.edge && e.t !== 'motorway');
      const e = opts.length ? opts[Math.floor(Math.random() * opts.length)] : p.edge;
      const nTo = e.a === p.to ? e.b : e.a;
      p.from = p.to; p.to = nTo; p.edge = e;
      if (!e.drive) p.side = (Math.random() - 0.5) * Math.min(2, e.w * 0.5);
      else if (Math.abs(p.side) < 2) p.side = (Math.random() < 0.5 ? -1 : 1) * (e.w / 2 + 1.5);
      return;
    }
    let speed = p.speed;
    // se apartan de carros rápidos
    p.flee = Math.max(0, p.flee - dt);
    for (const v of this.vehicles) {
      const ox = p.pos.x - v.pos.x, oz = p.pos.z - v.pos.z;
      const od = Math.hypot(ox, oz);
      const vs = v.absSpeed;
      if (od < 12 && vs > 6) {
        const app = (v.vel.x * ox + v.vel.z * oz) / (od * vs || 1);
        if (app > 0.6) { mx = ox / od + (-v.vel.z / vs) * 0.6; mz = oz / od + (v.vel.x / vs) * 0.6; speed = 4.5; p.flee = 0.6; }
      }
      // atropello: se caen y se levantan a los pocos segundos
      if (vs > 4 && Math.abs(v.lift || 0) < 1.5) {
        const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
        const along = ox * fx + oz * fz, side = Math.abs(ox * -fz + oz * fx);
        if (Math.abs(along) < v.t.L / 2 + 0.4 && side < v.t.W / 2 + 0.4) {
          p.down = 3.5;
          p.pos.x += (v.vel.x / vs) * 2.5; p.pos.z += (v.vel.z / vs) * 2.5;
          p.mesh.rotation.z = 0;
          p.mesh.userData.body.rotation.z = -Math.PI / 2 + 0.1;
          p.mesh.position.set(p.pos.x, heightAt(p.pos.x, p.pos.z) + 0.3, p.pos.z);
          v.vel.x *= 0.85; v.vel.z *= 0.85;
          return;
        }
      }
    }
    const ml = Math.hypot(mx, mz) || 1;
    const want = Math.atan2(mz, mx);
    p.heading += angDiff(p.heading, want) * Math.min(1, dt * 8);
    p.pos.x += (mx / ml) * speed * dt; p.pos.z += (mz / ml) * speed * dt;
    p.mesh.position.set(p.pos.x, heightAt(p.pos.x, p.pos.z), p.pos.z);
    p.mesh.rotation.y = -p.heading;
    animatePerson(p.mesh, speed, dt);
  }

  // el conductor que se baja cuando el jugador toma su carro
  spawnDriverOut(x, z) {
    const e = randomEdgeAround(x, z, 0, 25, () => true);
    if (!e) return;
    const ped = { from: e.a, to: e.b, edge: e, side: e.drive ? e.w / 2 + 1.5 : 0, speed: 1.6, mesh: makePerson(), pos: { x, z }, heading: 0, down: 0, flee: 0 };
    this.peds.push(ped);
    this.scene.add(ped.mesh);
  }

  // iguanas del Parque Seminario
  spawnIguanas(cx, cz, n = 14) {
    const geo = makeIguanaGeo();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 26;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const mesh = new THREE.Mesh(geo, matActor);
      mesh.scale.setScalar(0.9 + Math.random() * 0.6);
      const ig = { mesh, pos: { x, z }, home: { x: cx, z: cz }, heading: Math.random() * 6, speed: 0, timer: Math.random() * 4 };
      mesh.position.set(x, 0.05, z);
      this.scene.add(mesh);
      this.iguanas.push(ig);
    }
  }
  updateIguanas(dt, player) {
    for (const ig of this.iguanas) {
      const ox = ig.pos.x - player.pos.x, oz = ig.pos.z - player.pos.z;
      const od = Math.hypot(ox, oz);
      ig.timer -= dt;
      if (od < 5) { ig.heading = Math.atan2(oz, ox); ig.speed = 3.5; ig.timer = 1; }
      else if (ig.timer <= 0) {
        ig.timer = 2 + Math.random() * 5;
        ig.speed = Math.random() < 0.5 ? 0 : 0.5 + Math.random();
        ig.heading += (Math.random() - 0.5) * 2.5;
        const hx = ig.home.x - ig.pos.x, hz = ig.home.z - ig.pos.z;
        if (Math.hypot(hx, hz) > 28) ig.heading = Math.atan2(hz, hx);
      }
      if (ig.speed > 0) {
        const nx = ig.pos.x + Math.cos(ig.heading) * ig.speed * dt, nz = ig.pos.z + Math.sin(ig.heading) * ig.speed * dt;
        if (!this.world.blocked(nx, nz)) { ig.pos.x = nx; ig.pos.z = nz; } else ig.heading += 2;
        if (od >= 5) ig.speed = Math.max(0, ig.speed - dt * 0.3);
      }
      ig.mesh.position.set(ig.pos.x, 0.05, ig.pos.z);
      ig.mesh.rotation.y = -ig.heading;
    }
  }

  update(dt, player) {
    const px = player.pos.x, pz = player.pos.z;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.35;
      const ai = this.vehicles.filter((v) => v.driver === 'ai').length;
      if (ai < this.maxCars) this.spawnCar(px, pz);
      if (this.peds.length < this.maxPeds) { this.spawnPed(px, pz); this.spawnPed(px, pz); }
    }
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      const d = Math.hypot(v.pos.x - px, v.pos.z - pz);
      if (v.driver === 'ai') {
        const alive = this.updateAI(v, dt, player);
        if (!alive || d > 300 || (v.ai.stuck > 8 && d > 60)) this.removeVehicle(v);
      } else if (v.driver === null) {
        if (d > 380) this.removeVehicle(v);
        else if (v.absSpeed > 0.05) v.drive(dt, 0, 0, true);
      }
    }
    this.resolveCarCollisions();
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      if (Math.hypot(p.pos.x - px, p.pos.z - pz) > 190) {
        this.scene.remove(p.mesh); this.peds.splice(i, 1); continue;
      }
      this.updatePed(p, dt, player);
    }
    this.updateIguanas(dt, player);
  }

  resolveCarCollisions() {
    const vs = this.vehicles;
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
      const a = vs[i], b = vs[j];
      const dd = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
      if (dd > a.t.L / 2 + b.t.L / 2 + 1 || Math.abs(a.y - b.y) > 2) continue;
      const afx = Math.cos(a.heading), afz = Math.sin(a.heading), bfx = Math.cos(b.heading), bfz = Math.sin(b.heading);
      for (const oa of a.circles) for (const ob of b.circles) {
        const ax = a.pos.x + afx * oa, az = a.pos.z + afz * oa, bx = b.pos.x + bfx * ob, bz = b.pos.z + bfz * ob;
        let nx = ax - bx, nz = az - bz;
        const d = Math.hypot(nx, nz), min = a.r + b.r;
        if (d >= min || d < 1e-4) continue;
        nx /= d; nz /= d;
        const pen = min - d;
        const ma = a.t.mass, mb = b.t.mass;
        const wa = mb / (ma + mb), wb = ma / (ma + mb);
        a.pos.x += nx * pen * wa; a.pos.z += nz * pen * wa;
        b.pos.x -= nx * pen * wb; b.pos.z -= nz * pen * wb;
        const rv = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz;
        if (rv < 0) {
          const imp = -rv * 1.2;
          a.vel.x += nx * imp * wa; a.vel.z += nz * imp * wa;
          b.vel.x -= nx * imp * wb; b.vel.z -= nz * imp * wb;
          a.impact = Math.max(a.impact || 0, imp); b.impact = Math.max(b.impact || 0, imp);
          if (a.ai) a.ai.speed *= 0.4;
          if (b.ai) b.ai.speed *= 0.4;
          // un carro de la IA golpeado fuerte se queda detenido un rato
          if (imp > 6) { if (a.ai) a.ai.stuck = 0; if (b.ai) b.ai.stuck = 0; }
        }
      }
      a.sync(); b.sync();
    }
  }
}

function makeIguanaGeo() {
  const b = new Builder();
  const g = '#5f7d3a', d = '#4a6230', y = '#a8a24a';
  b.addGeometry(PRIM.box, M(0, 0.14, 0, 0.55, 0.18, 0.2), g);
  b.addGeometry(PRIM.box, M(0.36, 0.17, 0, 0.2, 0.13, 0.13), g);
  b.addGeometry(PRIM.box, M(0.08, 0.26, 0, 0.5, 0.05, 0.03), y); // cresta
  b.addGeometry(PRIM.box, M(-0.55, 0.1, 0, 0.6, 0.07, 0.07), d, 0); // cola
  b.addGeometry(PRIM.box, M(-0.95, 0.07, 0.03, 0.3, 0.05, 0.05), d, 0.2);
  for (const sx of [0.18, -0.15]) for (const sz of [-1, 1]) b.addGeometry(PRIM.box, M(sx, 0.06, sz * 0.15, 0.06, 0.12, 0.14, 0, sz * 0.5), d);
  return b.build();
}
