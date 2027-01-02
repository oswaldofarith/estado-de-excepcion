// Vista detrás del vehículo: la cámara de la vista baja (V) cuando el jugador maneja.
//
// VistaCarro.pose() dice dónde va la cámara y a dónde mira; main.js la mezcla con la vista de arriba y con la baja de a
// pie. Sigue al vehículo con suavidad, más lejos cuanto más largo y alto es, se voltea a mirar atrás en reversa y se
// acerca cuando detrás hay un edificio o un vehículo alto. Bajo un puente se agacha, encima de él va sobre su
// calzada, y en un túnel se queda entre las paredes.
//
// Con atras = true es la mirada hacia atrás (X o el botón «Mirar atrás»): la cámara va delante del vehículo, vuelta hacia lo
// que viene detrás. Sube más con un bus o un tráiler, para ver por encima del techo a quien los sigue.
//
// cuidaTrafico() evita que carros y gente aparezcan de la nada delante de esta cámara, que ve mucho más lejos que la
// de arriba: lo que nace a la vista tiene que nacer lejos o tapado por un edificio. Y mientras se mira atrás, que nada
// se quite a la vista ni aparezca adelante para cuando la cámara vuelva.
import { PORTADAS } from './bocatunel.js';
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { calzada } from './haz.js';
import { traseros } from './remolques.js';

const angD = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const LOSA = 1.1; // grosor de la losa de un paso elevado (elevated.js)

// cuánto vehículo hay detrás y delante de su centro (con remolque o segundo cuerpo, hasta su cola)
export function largos(v) {
  const t = v.t, m = t.L / 2;
  let atras = m;
  if (v.vagones && v.vagones.length) { const r = v.vagones[v.vagones.length - 1]; atras = Math.max(m, Math.hypot(r.x - v.pos.x, r.z - v.pos.z) + 1.8); }
  else if (v.rear && Number.isFinite(v.rear.x)) {
    const c = t.rearCircles || [-2, 1.4];
    atras = Math.max(m, Math.hypot(v.rear.x - v.pos.x, v.rear.z - v.pos.z) + Math.max(Math.max(...c), -Math.min(...c)) + t.W / 2);
  }
  return { atras, frente: m };
}

export class VistaCarro {
  constructor(world, traffic) {
    this.world = world; this.traffic = traffic; // traffic: función que lo devuelve (se arma después)
    this.v = null; this.yaw = 0; this.gx = 0; this.pitch = 0; this.hold = 0;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.aim = new THREE.Vector3();
    this.hondo = false; this.reversa = false; this.atras = false;
    this.sesgo = { x: 0, z: 0 };
  }

  suelta() { this.v = null; this.hondo = false; this.sesgo.x = this.sesgo.z = 0; }

  // desde: hacia dónde miraba la cámara, para que gire hasta quedar detrás en vez de saltar
  empieza(v, desde) {
    this.v = v; this.yaw = this.atras ? v.heading + Math.PI : Number.isFinite(desde) ? desde : v.heading; this.gx = 0; this.pitch = 0; this.hold = 0; this.rev = 0; this.reversa = false; this.sg = 0;
    this.y = v.y; this.D = null; this.cd = null; this.pend = 0; this.bajo = 0; this.tope = 0; this.parado = 0; this.falta = 0; this.lado = 0;
    this.ux = v.pos.x; this.uz = v.pos.z;
  }

  // ¿un vehículo alto (bus, camión, su remolque) ocupa ese punto a esa altura?
  alto(x, y, z) {
    const T = this.traffic();
    if (T) for (const o of T.vehicles) {
      if (o === this.v || !(o.t.H >= 2.1) || Math.abs(o.pos.x - x) > 24 || Math.abs(o.pos.z - z) > 24 || y > o.y + o.t.H + 0.3 || y < o.y - 0.5) continue;
      if (dentro(x - o.pos.x, z - o.pos.z, o.heading, o.t.L / 2 + 0.35, o.t.W / 2 + 0.35)) return true;
      if (o.vagones) { for (const r of traseros(o)) if (dentro(x - r.x, z - r.z, r.h, 2.1, o.t.W / 2 + 0.35)) return true; }
      else if (o.rear && Number.isFinite(o.rear.h) && dentro(x - o.rear.x, z - o.rear.z, o.rear.h, largos(o).atras - Math.hypot(o.rear.x - o.pos.x, o.rear.z - o.pos.z) + 0.35, o.t.W / 2 + 0.35)) return true;
    }
    return false;
  }

  // la losa más baja que pasa por encima de (x, z), contando desde la altura y
  losa(x, z, y) {
    const el = this.world.elev, c = el && el.near(x, z);
    let r = Infinity;
    if (c) for (const [p, idx] of c) {
      if (p.kind !== 'o' || p === this.v.el) continue;
      const q = el.project(p, x, z, idx);
      if (!q || Math.abs(q.lat) > p.w / 2 + 1.3 || q.s < p.sA || q.s > p.sB) continue;
      const h = el.yAt(p, q.s, x, z);
      if (h > y + 2.2 && h < r) r = h;
    }
    return r;
  }

  // las columnas de los pasos elevados, por cuadros de 30 m (la misma cuenta que las dibuja en elevated.js). Se las
  // esquiva: devuelve cuánto hacerse a un lado (hacia la derecha de quien mira) para no atravesar la que venga
  columna(x, z, y, fx, fz, sp) {
    if (!this.cols) {
      this.cols = new Map();
      const el = this.world.elev;
      if (el) for (const p of el.paths) {
        if (p.kind !== 'o') continue;
        const pon = (x, z, tx, tz, hw, y) => {
          const k = Math.floor(x / 30) * 100003 + Math.floor(z / 30);
          let l = this.cols.get(k);
          if (!l) this.cols.set(k, (l = []));
          l.push({ x, z, h: Math.atan2(tz, tx), hw, y });
        };
        if (p.col) { // dos: una a cada lado de la calle de abajo; si no, una sola
          for (const [s, dos, a, b] of p.col) {
            const q = el.punto(p, s), y = el.yAt(p, s, q.x, q.z);
            for (const [o, w] of dos ? [[a, 1.3], [b, 1.3]] : [[a, b]]) pon(q.x - q.tz * o, q.z + q.tx * o, q.tx, q.tz, w / 2, y);
          }
          continue;
        }
        let last = -99;
        for (const q of el.samples(p, p.sA, p.sB, 3)) {
          const h = el.yAt(p, q.s, q.x, q.z);
          if (h - heightAt(q.x, q.z) <= 3 || q.s - last <= 16) continue;
          last = q.s;
          pon(q.x, q.z, q.tx, q.tz, p.w * 0.275, h);
        }
      }
    }
    const i = Math.floor(x / 30), j = Math.floor(z / 30);
    let r = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = this.cols.get((i + a) * 100003 + j + b);
      if (l) for (const c of l) {
        if (y >= c.y) continue;
        const dx = c.x - x, dz = c.z - z, de = Math.abs(dx * fx + dz * fz), la = dz * fx - dx * fz;
        const co = Math.abs(Math.cos(c.h) * fx + Math.sin(c.h) * fz), se = Math.sqrt(Math.max(0, 1 - co * co));
        const hu = co * 0.8 + se * c.hw + 0.5, hs = se * 0.8 + co * c.hw + 0.5;
        if (Math.abs(la) >= hs) continue;
        const w = clamp(1 - (de - hu - sp * 0.15) / Math.max(5, sp * 0.45), 0, 1);
        if (!w) continue;
        // por el lado más corto, o por el que ya iba
        const izq = Math.abs(this.lado) > 0.4 ? this.lado < 0 : la > 0, q = (izq ? la - hs : la + hs) * w * w * (3 - 2 * w);
        if (Math.abs(q) > Math.abs(r)) r = q;
      }
    }
    return clamp(r, -5, 5);
  }

  // qué tan atrás cabe la cámara mirando hacia yaw, sin edificios ni vehículos altos en medio
  cabe(v, yaw, desde, D, cp, alza, h0, sube) {
    const fx = Math.cos(yaw) * cp, fz = Math.sin(yaw) * cp, H = Math.max(1.4, v.t.H || 1.5), w = this.world;
    for (let k = desde; k <= D + 0.01; k += 0.5) {
      const x = v.pos.x - fx * k, z = v.pos.z - fz * k, y = this.y + H + 0.3 + (h0 + alza - H - 0.3) * (k / D);
      if ((!sube && w.blocked(x, z, 0.35) && !w.inWater(x, z)) || this.alto(x, y, z)) return k - 0.6;
    }
    return D;
  }

  // la portada que cruza la calle (los túneles de San Eduardo) entre la cámara y un poco delante del vehículo: hasta dónde puede
  // subir la cámara. pasa: solo si la cámara va justo por debajo
  portada(v, px, pz, pasa) {
    const k = pasa ? 0 : clamp(v.absSpeed * 0.6, 3, 12) * Math.sign(v.speed || 1) + (this.atras ? this.D : 0), ax = v.pos.x + Math.cos(v.heading) * k, az = v.pos.z + Math.sin(v.heading) * k;
    for (const m of PORTADAS) {
      const dx = px - m.x, dz = pz - m.z; if (dx * dx + dz * dz > 3600) continue;
      if (Math.abs(dx * -m.oz + dz * m.ox) > m.w / 2 + 5) continue;
      const a = dx * m.ox + dz * m.oz, b = pasa ? a : (ax - m.x) * m.ox + (az - m.z) * m.oz;
      if (Math.min(a, b) < 2 && Math.max(a, b) > -2) return heightAt(m.x, m.z) + 5.4;
    }
    return Infinity;
  }

  // o: { mira: {x, y} arrastre en pixeles, touch, vertical, zoom, sacude, desde }
  pose(dt, v, o) {
    if (this.v !== v || Math.hypot(v.pos.x - this.ux, v.pos.z - this.uz) > 25) {
      this.empieza(v, this.v === v ? undefined : o.desde);
      if (this.atras) dt = 1; // aparece ya en su sitio: aquí no hay un antes desde donde llegar
    }
    this.ux = v.pos.x; this.uz = v.pos.z;
    const { world } = this, sp = v.absSpeed, vl = v.speed, gas = v.wantThrottle ?? v.throttle ?? 0;
    const t = v.t, H = Math.max(1.4, t.H || 1.5), el = v.el, tunel = !!(el && el.kind === 't' && v.lift < -0.05);

    // reversa: mira atrás cuando de verdad vas retrocediendo, no en un toque para acomodarte ni al rebotar de un choque
    this.rev = vl < -0.8 && gas < -0.1 ? this.rev + dt * (vl < -3.5 ? 2 : 1) : 0;
    this.parado = sp < 0.4 && gas > -0.1 ? this.parado + dt : 0;
    if (this.atras) this.reversa = true;
    else if (!this.reversa && this.rev > 0.6) this.reversa = true;
    else if (this.reversa && (vl > 0.8 || gas > 0.1 || this.parado > 0.7)) this.reversa = false;
    let to = v.heading + (this.reversa ? Math.PI : 0);
    if (!this.reversa && sp > 4 && vl > 0) to += clamp(angD(v.heading, Math.atan2(v.vel.z, v.vel.x)) * 0.5, -0.6, 0.6); // derrapando mira hacia donde va
    if (!(v.fis && v.fis.up < 0.3)) { // volcado, la cámara se queda quieta
      let d = angD(this.yaw, to);
      // con un bus articulado o un tráiler la vuelta es más larga: más despacio. Y si por el camino hay una pared,
      // primero se acerca y después gira, para no pasar de lejos a cerca de un salto
      const vg = (t.L > 10 ? 3.8 : 5.5) * clamp(1.15 - this.falta / 6, 0.12, 1);
      // media vuelta: que no cambie de lado a medio camino
      if (Math.abs(d) > 2.2) { if (this.sg && Math.sign(d) !== this.sg) d += this.sg * Math.PI * 2; this.sg = Math.sign(d); } else this.sg = 0;
      this.yaw += clamp(d * Math.min(1, dt * 4.5), -vg * dt, vg * dt);
    }

    // mirar alrededor arrastrando; andando, vuelve sola
    if (o.mira.x || o.mira.y) {
      this.gx += o.mira.x * (o.touch ? 0.007 : 0.0055);
      this.gx = angD(0, this.gx);
      this.pitch = clamp(this.pitch + o.mira.y * (o.touch ? 0.005 : 0.004), -0.14, 0.9);
      this.hold = 1.6;
    }
    this.hold -= dt;
    if (this.hold <= 0 && sp > 1.5) { const k = Math.min(1, dt * 2.6); this.gx -= this.gx * k; this.pitch -= this.pitch * k; }

    const yaw = this.yaw + this.gx, fx = Math.cos(yaw), fz = Math.sin(yaw);
    this.y += (v.y - this.y) * Math.min(1, dt * 9);

    // qué tan atrás va: lo que mide el vehículo hacia ese lado, más un espacio que crece con su altura y la velocidad
    const l = largos(v), c = Math.cos(yaw - v.heading), w = t.W / 2;
    const ext = w + ((c > 0 ? l.atras : l.frente) - w) * Math.abs(c);
    const want = ext + (3.4 + H * 1.25 + Math.min(1, sp / 35) * 1.5) * (o.vertical ? 1.14 : 1) * o.zoom;
    this.D = this.D === null ? want : this.D + (want - this.D) * Math.min(1, dt * 3);
    const D = this.D, cp = Math.cos(this.pitch), alza = Math.sin(this.pitch) * D;
    let h0 = H + 0.95 + D * 0.04;
    if (this.atras) { // a la altura desde la que un carro que va 10 m detrás de la cola asoma por encima del techo
      const r = 1 + 11.2 / (D + l.atras);
      h0 = Math.max(h0, Math.min(H + 8, (H * r - 0.75) / (r - 1)));
    }

    // edificios y vehículos altos entre la cámara y el vehículo. Arriba de un puente o en un túnel, los edificios no cuentan
    // (con la pared pegada al vehículo queda encima del techo: siempre va más alta que el remolque)
    const libre0 = Math.abs(v.lift || 0) > 1.2, min = 0.6, k0 = 1.1;
    const libre = Math.max(min, this.cabe(v, yaw, k0, D, cp, alza, h0, libre0));
    // girando, mira también adonde va a quedar enseguida: así se acerca de a poco y no de un salto al llegar a la pared
    const gira = angD(this.yaw, to);
    let va = libre;
    if (Math.abs(gira) > 0.12) for (const q of [0.25, 0.5, 0.75, 1]) va = Math.max(min, Math.min(va, this.cabe(v, yaw + clamp(gira, -q, q), k0, D, cp, alza, h0, libre0)));
    if (this.cd === null) this.cd = libre;
    this.falta = this.cd - va;
    this.cd += (va - this.cd) * Math.min(1, dt * (va < this.cd ? 9 : 2.5));
    if (libre < this.cd) this.cd = libre;
    const cd = Math.min(this.cd, D);
    let px = v.pos.x - fx * cp * cd, pz = v.pos.z - fz * cp * cd;

    // por debajo de un puente se hace a un lado de las columnas, y vuelve despacio para no culebrear entre una y otra
    const col = libre0 ? 0 : this.columna(px, pz, this.y + (this.atras ? Math.min(h0, H + 1.5) : h0), fx, fz, sp);
    this.lado += (col - this.lado) * Math.min(1, dt * (Math.abs(col) > Math.abs(this.lado) ? 11 : 1.3));
    if (Math.abs(this.lado) > 0.01 && (libre0 || !world.blocked(px - fz * this.lado, pz + fx * this.lado, 0.35))) { px -= fz * this.lado; pz += fx * this.lado; }

    // cuesta: la cámara sube o baja con el piso que tiene debajo
    const piso = tunel ? this.y : calzada(v, px, pz, v.y);
    this.pend += (clamp((piso - v.y) * 0.55, -3, 3) - this.pend) * Math.min(1, dt * 4);
    let y = this.y + h0 + alza + this.pend + Math.min(2.2, (D - cd) * 0.3); // pegada a una pared, sube para no taparlo todo

    const porta = this.portada(v, px, pz);
    if (tunel) {
      const e = world.elev, q = e.project(el, px, pz), dentroT = q && q.s > el.sA && q.s < el.sB && el.prof(q.s) < -0.5;
      // el techo que hay entre la cámara y el vehículo, y un poco más allá: se agacha antes de llegar al dintel
      let tope = porta;
      if (q && v.elQ) {
        // (mirando atrás la cámara va adelante: el dintel le llega primero a ella)
        const ds = clamp(sp * 0.6, 3, 12) * Math.sign(v.elQ.s - q.s || 1), s1 = this.atras ? q.s - ds : q.s, s2 = this.atras ? v.elQ.s : v.elQ.s + ds;
        const a = Math.max(Math.min(s1, s2), el.techoA ?? Infinity), b = Math.min(Math.max(s1, s2), el.techoB ?? -Infinity);
        if (a <= b) for (const k of [a, (a + b) / 2, b]) tope = Math.min(tope, e.yAt(el, k, px, pz) + 4.6);
      }
      if (tope < Infinity) { const b = Math.max(tope, this.y + 1.3); this.tope = this.bajo < 0.02 ? b : this.tope + (b - this.tope) * Math.min(1, dt * 8); }
      this.bajo += ((tope < Infinity ? 1 : 0) - this.bajo) * Math.min(1, dt * (tope < Infinity ? 7 : 2.5));
      if (this.bajo > 0.001 && y > this.tope) y += (this.tope - y) * this.bajo;
      if (dentroT) {
        const lim = el.w / 2 + 0.3, f = clamp(q.lat, -lim, lim) - q.lat;
        px += -q.tz * f; pz += q.tx * f;
        const yr = e.yAt(el, q.s, px, pz);
        y = clamp(y, yr + 0.8, yr + 4.7);
      } else y = Math.max(y, calzada(v, px, pz, v.y) + 0.8);
    } else {
      // bajo un paso elevado se agacha desde que el vehículo entra, para llegar ya por debajo de la losa
      let tope = Infinity;
      const an = Math.min(12, sp * 0.45), de = this.atras ? 0 : -an, a = cd + 3 + (this.atras ? an : 0);
      for (let k = de; k < a; k += 2.5) { const s = this.losa(v.pos.x - fx * k, v.pos.z - fz * k, this.y); if (s < tope) tope = s; }
      if (tope < Infinity || porta < Infinity) {
        const b = Math.max(Math.min(tope - LOSA - 0.6, porta), this.y + 1.3);
        this.tope = this.bajo < 0.02 ? b : this.tope + (b - this.tope) * Math.min(1, dt * 8);
      }
      const hay = tope < Infinity || porta < Infinity;
      this.bajo += ((hay ? 1 : 0) - this.bajo) * Math.min(1, dt * (hay ? 9 : 2.5));
      if (this.bajo > 0.001 && y > this.tope) y += (this.tope - y) * this.bajo;
      // y nunca dentro de la losa, aunque no haya alcanzado a bajar
      const s = this.losa(px, pz, this.y);
      if (s < Infinity && y > s - LOSA - 0.45 && y < s + 1.4) y = Math.max(s - LOSA - 0.45, this.y + 1.2);
      y = Math.max(y, calzada(v, px, pz, v.y) + 0.8, heightAt(px, pz) + 0.8);
    }
    if (porta < Infinity) y = Math.max(Math.min(y, this.portada(v, px, pz, true)), this.y + 1.2);
    if (o.sacude > 0) { px += (Math.random() - 0.5) * o.sacude * 0.14; y += (Math.random() - 0.5) * o.sacude * 0.14; pz += (Math.random() - 0.5) * o.sacude * 0.14; }
    this.pos.set(px, y, pz);
    const ade = (this.atras ? l.atras + 12 : 6) * (1 - Math.min(1, Math.max(0, this.pitch) / 0.6)); // mirando atrás, la vista va a la calle y no al vehículo
    this.look.set(v.pos.x + fx * ade, this.y + (this.atras ? Math.min(H * 0.8, 1.5) : H * 0.8) + Math.max(0, -this.pitch) * 8, v.pos.z + fz * ade);
    this.aim.set(v.pos.x + fx * 45, v.y, v.pos.z + fz * 45);
    // dentro del túnel, bajo el suelo: la ciudad no se dibuja (main.js)
    this.hondo = tunel && y < heightAt(px, pz) + 0.35;
    // la ciudad se arma un poco más allá hacia donde se mira
    const b = Math.min(1, 0.45 + sp / 45) * world.radius * 0.24, k = Math.min(1, dt * 1.5);
    this.sesgo.x += (fx * b - this.sesgo.x) * k; this.sesgo.z += (fz * b - this.sesgo.z) * k;
  }
}

function dentro(dx, dz, h, hl, hw) {
  const c = Math.cos(h), s = Math.sin(h);
  return Math.abs(dx * c + dz * s) < hl && Math.abs(dz * c - dx * s) < hw;
}

// Carros y gente que nacen delante de la cámara: lejos (carros) o donde no se ven. activo() dice si está puesta la vista;
// atras(), si es la que mira hacia atrás.
export function cuidaTrafico(T, world, camera, vista, activo, lowSpec, atras = () => false) {
  const LEJOS_CARRO = lowSpec ? 130 : 165, LEJOS_GENTE = lowSpec ? 60 : 75;
  const seVe = (x, z, max) => {
    const e = camera.matrixWorld.elements;
    return ve(camera.position, -e[8], -e[10], x, z, max) || (atras() && ve(vista.pos, vista.look.x - vista.pos.x, vista.look.z - vista.pos.z, x, z, max));
  };
  const ve = ({ x: cx, z: cz }, mx, mz, x, z, max) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d > max) return false;
    const co = (mx * dx + mz * dz) / (Math.hypot(mx, mz) || 1) / (d || 1);
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.08;
    if (d > 6 && co < Math.cos(Math.min(3, half))) return false;
    for (let k = 14; k < d - 6; k += 5) { const a = cx + (dx * k) / d, b = cz + (dz * k) / d; if (world.blocked(a, b) && !world.inWater(a, b)) return false; }
    return true;
  };
  // el tráfico quita los carros trabados o lejanos que quedaron atrás: mirando atrás, solo los que no se ven
  const pasa = T.update.bind(T), quita = T.removeVehicle.bind(T);
  let enCuadro = false;
  T.update = (dt, player) => { enCuadro = atras(); try { pasa(dt, player); } finally { enCuadro = false; } };
  T.removeVehicle = (v) => { if (!(enCuadro && v.driver === 'ai' && v.ai && seVe(v.pos.x, v.pos.z, 300))) quita(v); };
  const nace = T.nace.bind(T), sale = T.spawnCar.bind(T), gente = T.spawnPed.bind(T);
  T.nace = (...a) => {
    const v = nace(...a);
    if (v && activo() && seVe(v.pos.x, v.pos.z, LEJOS_CARRO)) { quita(v); return null; }
    return v;
  };
  // yendo rápido, los carros nuevos salen más bien adelante, que es por donde se va a pasar
  T.spawnCar = (px, pz) => {
    if (!activo()) return sale(px, pz);
    const n = T.vehicles.length, k = Math.min(1, vista.v ? vista.v.absSpeed / 20 : 0) * 0.55;
    for (let i = 0; i < 3 && T.vehicles.length === n; i++) sale(px + vista.sesgo.x * k, pz + vista.sesgo.z * k);
  };
  T.spawnPed = (px, pz) => {
    const n = T.peds.length;
    gente(px, pz);
    const p = T.peds[n];
    if (p && activo() && seVe(p.pos.x, p.pos.z, LEJOS_GENTE)) { T.crowd.remove(p.h); T.peds.splice(n, 1); }
  };
  return seVe;
}
