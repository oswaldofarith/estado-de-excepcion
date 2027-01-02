// Lo que arrastra el vehículo que maneja el jugador: la plataforma del tráiler con su carga, o el cuerpo de atrás del bus
// articulado. Es otro cuerpo rígido de Rapier, con su peso, sus ruedas y sus frenos, unido al de adelante en la quinta rueda.
// Ahí gira de lado (hasta un tope) y cabecea un poco, pero casi no se ladea solo: si uno se vuelca, se lleva al otro.
// Lo usa rapierfisica.js y, para dibujarlo, syncTrailer (trailer.js) y syncRear (metrobus.js). El tráfico no lo usa.
//
// t.remolque, en el tipo del vehículo (metros, desde el medio de cada cuerpo y desde el piso):
//   gancho  del medio del cuerpo de adelante hacia atrás, hasta la quinta rueda      alto    de la quinta rueda
//   perno   de la quinta rueda al medio del de atrás                                 eje     dónde van sus ruedas (- es atrás)
//   L, W, H lo que mide, con su carga     via   entre sus ruedas     base  dónde empieza     plano  hasta dónde, si va sin carga
//   r       radio de sus ruedas           dobla hasta cuánto gira, rad                       cabecea hasta cuánto, rad
//   ejes    los del cuerpo de adelante (el de atrás, al medio de los suyos), si no trae sus ruedas aparte
//   kg, carga, gente   qué parte del peso vacío, de la carga y de la gente lleva él (0 a 1)
import { COLA, SUELO, PASO2, TUNEL2, ORILLA, OTRO, gr, cruz, rot } from './fisicabase.js';

const G = 9.81;
const FILTRO = { suelo: SUELO | PASO2 | OTRO | ORILLA, paso: SUELO | PASO2 | OTRO | ORILLA, alto: SUELO | PASO2 | OTRO, tunel: TUNEL2 | OTRO, hondo: TUNEL2 | OTRO };
const cla = (v, a, b) => (v < a ? a : v > b ? b : v);

// Reparte el peso entre los dos cuerpos. fi: la ficha; q: { masa, cg, cx, ruedas } del conjunto. Devuelve { ma, cg, carga:
// [kg en el eje de adelante, kg en el de atrás], rem }
export function reparte(t, fi, q) {
  const m = t.remolque, P = 70, v = fi.v, gente = v.gente * P;
  const vacio = v.kg * m.kg, carga = fi.carga * m.carga, llevan = gente * m.gente, mr = vacio + carga + llevan, ma = fi.masa - mr;
  const cgr = (vacio * fi.cgv + carga * fi.hc + llevan * fi.hp) / mr, cga = (fi.masa * fi.cg - mr * cgr) / ma;
  const eje = (mr * m.perno) / (m.perno - m.eje), perno = mr - eje; // lo que cargan sus ruedas y lo que se apoya adelante
  const x1 = q.ruedas[0][0], x2 = q.ruedas[2][0], at = (ma * (x1 - q.cx) + perno * (x1 + m.gancho)) / (x1 - x2);
  const H = carga || llevan || !m.plano ? m.H : m.plano, h2 = (H - m.base) ** 2 + 0.3, w2 = m.W * m.W, l2 = m.L * m.L;
  return { ma, cg: cga, ejes: [ma + perno - at, at], rem: { ...m, H, masa: mr, cg: cgr, lleva: eje, ix: (mr * (w2 + h2)) / 12, iy: (mr * (l2 + w2)) / 12, iz: (mr * (l2 + h2)) / 12 } };
}

export class Remolque {
  constructor(f) {
    const R = f.R, w = f.w, s = (this.s = f.s.rem);
    this.f = f;
    const b = (this.b = w.createRigidBody(R.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true).setLinearDamping(0).setAngularDamping(0.12)));
    const caja = (hx, y0, y1, hz, x) => w.createCollider(R.ColliderDesc.roundCuboid(hx - 0.06, (y1 - y0) / 2 - 0.06, hz - 0.06, 0.06).setTranslation(x, (y0 + y1) / 2, 0)
      .setDensity(0).setFriction(0.45).setRestitution(0.02).setCollisionGroups(gr(COLA, FILTRO.suelo)), b);
    // la caja, y abajo el bulto de las ruedas: de lado no se hunde
    this.cols = [caja(s.L / 2 - 0.05, s.base, s.H, s.W / 2 - 0.02, 0), caja(Math.min(1.5, s.L / 4), 0.45, s.base + 0.1, s.W / 2 - 0.04, s.eje)];
    b.setAdditionalMassProperties(s.masa, { x: 0, y: s.cg, z: 0 }, { x: s.ix, y: s.iy, z: s.iz }, { x: 0, y: 0, z: 0, w: 1 }, true);
    w.createImpulseJoint(R.JointData.spherical({ x: -s.gancho, y: s.alto, z: 0 }, { x: s.perno, y: s.alto, z: 0 }), f.b, b, true);
    w.integrationParameters.numSolverIterations = 8; // un remolque pesa tres veces lo que el cabezal: con menos, la unión se estira
    this.ruedas = [s.via / 2, -s.via / 2].map((z) => ({ x: s.eje, z, comp: f.sag, toca: false, N: 0, desl: 0, hub: s.r, piso: null }));
    this.parte = s.lleva / 2 / (f.s.masa / 4); // lo que lleva cada rueda, contra una del vehículo de una pieza
    // lo que aguanta la quinta rueda antes de ladearse un grado, y su amortiguador
    const i = 1 / (1 / f.s.ix + 1 / s.ix);
    this.kl = Math.max(2.7e6, 180 * s.masa); this.cl = 1.4 * Math.sqrt(this.kl * i); this.il = i;
    this.capa = 'suelo'; this.filtro = FILTRO.suelo; this.yVia = null;
    this.pos = { x: 0, y: 0, z: 0 }; this.q = { x: 0, y: 0, z: 0, w: 1 }; this.up = 1; this.heading = 0; this.rel = 0; this.enPiso = 2; this.sep = 0;
  }

  // Detrás del cuerpo de adelante, apoyado en lo que pisan sus ruedas. h: hacia dónde mira; suelo(x, z): a qué altura está el piso
  poner(h, vx, vz, suelo) {
    const s = this.s, f = this.f, c = Math.cos(h), n = Math.sin(h), g = f.punto(-s.gancho, s.alto, 0), d = s.perno - s.eje;
    const ex = g.x - c * d, ez = g.z - n * d, k = s.via / 2, yd = suelo(ex - n * k, ez + c * k), yi = suelo(ex + n * k, ez - c * k);
    const q = (this.q = postura(h, cla((g.y - s.alto - (yi + yd) / 2) / d, -0.5, 0.5), cla((yd - yi) / s.via, -0.6, 0.6)));
    const o = rot(q, s.perno, s.alto, 0);
    this.b.setTranslation({ x: g.x - o.x, y: g.y - o.y, z: g.z - o.z }, true);
    this.b.setRotation(q, true);
    this.b.setLinvel({ x: vx, y: 0, z: vz }, true); this.b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const r of this.ruedas) { r.comp = f.sag; r.piso = null; }
    this.leer();
  }
  frenar(vx, vz) { const v = this.b.linvel(); this.b.setLinvel({ x: vx, y: v.y, z: vz }, true); if (!vx && !vz) this.b.setAngvel({ x: 0, y: 0, z: 0 }, true); this.leer(); }

  punto(x, y, z) { const v = rot(this.q, x, y, z); return { x: v.x + this.pos.x, y: v.y + this.pos.y, z: v.z + this.pos.z }; }

  // una vez por cuadro: en qué vía va y la calle dibujada que pisa
  cuadro(env) {
    const capa = (this.capa = env.capaCola ? env.capaCola(this) : this.f.capa), q = FILTRO[capa];
    if (q !== this.filtro) { this.filtro = q; for (const c of this.cols) c.setCollisionGroups(gr(COLA, q)); }
    for (const r of this.ruedas) {
      r.piso = null;
      if (env.piso && capa === 'suelo') { const p = this.punto(r.x, 0, r.z); r.piso = env.piso(p.x, p.z, p.y); }
    }
  }

  // c: { freno (m/s²), mano, suelta (m/s²), quieto }
  sub(h, c) {
    const s = this.s, f = this.f, b = this.b, e = f.s, R0 = this.parte;
    const F = rot(this.q, 1, 0, 0), U = rot(this.q, 0, 1, 0), D = rot(this.q, 0, 0, 1), cm = b.worldCom(), lv = this.vel, av = this.av, ray = f.ray;
    const alto = 0.35, largo = alto + f.sag + s.r, k = e.k * R0, lim = ((e.masa / 4) * R0 * 0.45) / h;
    let toca = 0, nx = 0, ny = 0, nz = 0;
    for (const r of this.ruedas) {
      const o = this.punto(r.x, s.r + alto, r.z);
      ray.origin.x = o.x; ray.origin.y = o.y; ray.origin.z = o.z; ray.dir.x = -U.x; ray.dir.y = -U.y; ray.dir.z = -U.z;
      const hit = f.w.castRayAndGetNormal(ray, largo + 0.3, true, undefined, gr(0xffff, this.filtro & ~(OTRO | ORILLA)), undefined, b);
      let d = hit ? hit.timeOfImpact : 9, N = hit ? hit.normal : null;
      if (N && N.y < 0) N = { x: -N.x, y: -N.y, z: -N.z };
      if (r.piso !== null && U.y > 0.5) { const dp = (o.y - r.piso) / U.y; if (dp < d && dp > 0.05 && dp > d - 0.45) { d = dp; N = N || { x: 0, y: 1, z: 0 }; } }
      const comp = largo - d;
      r.toca = comp > 0 && !!N && N.y > 0.35 && N.x * U.x + N.y * U.y + N.z * U.z > 0.3;
      r.comp = r.toca ? Math.min(comp, f.sag + e.subida + 0.12) : 0;
      r.hub = s.r - f.sag + r.comp; r.n = N; r.d = d; r.o = o;
      if (r.toca) { toca++; nx += N.x; ny += N.y; nz += N.z; }
    }
    this.enPiso = toca;
    for (let i = 0; i < 2; i++) {
      const r = this.ruedas[i], par = this.ruedas[i ^ 1], N = r.n;
      r.N = 0; r.desl = 0;
      if (!r.toca) continue;
      const px = r.o.x - U.x * r.d, py = r.o.y - U.y * r.d, pz = r.o.z - U.z * r.d, rx = px - cm.x, ry = py - cm.y, rz = pz - cm.z;
      const vx = lv.x + av.y * rz - av.z * ry, vy = lv.y + av.z * rx - av.x * rz, vz = lv.z + av.x * ry - av.y * rx, vn = vx * N.x + vy * N.y + vz * N.z;
      let fn = k * r.comp - vn * (vn < 0 ? e.cComp : e.cReb) * R0 + e.barra * R0 * (r.comp - (par.toca ? par.comp : 0));
      const pas = r.comp - f.sag - e.subida;
      if (pas > 0) fn += 260000 * e.tope * R0 * pas;
      r.N = fn = cla(fn, 0, e.masa * G * 2.2);
      // ruedan derecho: agarran de lado y frenan con las de adelante
      const an = F.x * N.x + F.y * N.y + F.z * N.z;
      let ax = F.x - N.x * an, ay = F.y - N.y * an, az = F.z - N.z * an;
      const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
      const lx = ay * N.z - az * N.y, ly = az * N.x - ax * N.z, lz = ax * N.y - ay * N.x;
      const vL = vx * ax + vy * ay + vz * az, vS = vx * lx + vy * ly + vz * lz, topeL = e.muL * fn;
      const fl = -Math.sign(vL) * Math.min((fn / G) * Math.max(c.freno, c.mano, c.suelta), topeL, Math.abs(vL) * lim);
      const a = Math.atan2(Math.abs(vS), Math.abs(vL) + 0.6), libre = Math.sqrt(1 - Math.min(0.75, 0.7 * (fl / (topeL || 1)) ** 2));
      const fs = -Math.sign(vS) * Math.min(e.mu * fn * e.atr * libre * cruz(a), Math.abs(vS) * lim);
      if (a > 0.2 && Math.abs(vS) > 1.5) r.desl = Math.abs(vS);
      b.applyImpulseAtPoint({ x: (N.x * fn + ax * fl + lx * fs) * h, y: (N.y * fn + ay * fl + ly * fs) * h, z: (N.z * fn + az * fl + lz * fs) * h }, { x: px, y: py, z: pz }, true);
    }
    if (c.quieto && toca) { // el freno de mano lo sostiene en la cuesta
      const l = Math.hypot(nx, ny, nz) || 1, m = s.masa * G * h * 0.998; nx /= l; ny /= l; nz /= l;
      b.applyImpulse({ x: -nx * ny * m, y: m - ny * ny * m, z: -nz * ny * m }, true);
    }
    this.quinta(h, F, U);
  }

  // La quinta rueda: la unión deja girar y cabecear; lo demás lo sostienen estos resortes. Lo que empuja a uno frena al otro
  quinta(h, F, U) {
    const s = this.s, f = this.f, Fa = rot(f.q, 1, 0, 0), Ua = rot(f.q, 0, 1, 0), Da = rot(f.q, 0, 0, 1);
    const wx = this.av.x - f.av.x, wy = this.av.y - f.av.y, wz = this.av.z - f.av.z;
    let tx = 0, ty = 0, tz = 0;
    // resorte sobre un eje (unitario): falta: cuánto hay que girar al de atrás; el amortiguador, sin pasarse en un paso
    const pone = (x, y, z, falta, k, c, i) => { const w = wx * x + wy * y + wz * z, t = (k * falta - (c + k * h) * w) / (1 + ((c + k * h) * h) / i); tx += x * t; ty += y * t; tz += z * t; };
    // ladearse: el costado de la quinta rueda (del de adelante) y el perno (del de atrás) van siempre en escuadra
    let lx = Da.y * U.z - Da.z * U.y, ly = Da.z * U.x - Da.x * U.z, lz = Da.x * U.y - Da.y * U.x;
    const l = Math.hypot(lx, ly, lz) || 1; lx /= l; ly /= l; lz /= l;
    pone(lx, ly, lz, Math.asin(cla(Da.x * U.x + Da.y * U.y + Da.z * U.z, -1, 1)), this.kl, this.cl, this.il);
    // cabecear: hasta el tope de la plancha
    const ca = Math.atan2(U.x * Fa.x + U.y * Fa.y + U.z * Fa.z, U.x * Ua.x + U.y * Ua.y + U.z * Ua.z), pa = Math.abs(ca) - s.cabecea;
    if (pa > 0) pone(Da.x, Da.y, Da.z, Math.sign(ca) * pa, this.kl, this.cl, this.il);
    // girar: hasta que la cabina tocaría la carga
    const gi = Math.atan2(F.x * Da.x + F.y * Da.y + F.z * Da.z, F.x * Fa.x + F.y * Fa.y + F.z * Fa.z), pg = Math.abs(gi) - s.dobla;
    if (pg > 0) { const i = 1 / (1 / f.s.iy + 1 / s.iy), k = this.kl * 4; pone(Ua.x, Ua.y, Ua.z, Math.sign(gi) * pg, k, 1.4 * Math.sqrt(k * i), i); }
    tx *= h; ty *= h; tz *= h;
    this.b.applyTorqueImpulse({ x: tx, y: ty, z: tz }, true);
    f.b.applyTorqueImpulse({ x: -tx, y: -ty, z: -tz }, true);
  }

  leer() {
    const b = this.b, f = this.f, s = this.s;
    this.pos = b.translation(); this.q = b.rotation(); this.vel = b.linvel(); this.av = b.angvel();
    const F = rot(this.q, 1, 0, 0);
    if (Math.hypot(F.x, F.z) > 0.15) this.heading = Math.atan2(F.z, F.x);
    this.up = rot(this.q, 0, 1, 0).y;
    const d = this.heading - f.heading; this.rel = Math.atan2(Math.sin(d), Math.cos(d));
    const p = this.punto(s.perno, s.alto, 0), g = f.punto(-s.gancho, s.alto, 0);
    this.sep = Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z);
  }
}

// mirando hacia h, con la trompa arriba (sube: seno) y el lado derecho arriba (ladea: seno)
export function postura(h, sube, ladea) {
  const a = -h / 2, p = Math.asin(sube) / 2, r = -Math.asin(ladea) / 2, ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r);
  // giro (y) · cabeceo (z) · ladeo (x)
  const x = sa * sp, y = sa * cp, z = ca * sp, w = ca * cp;
  return { x: w * sr + x * cr, y: y * cr + z * sr, z: z * cr - y * sr, w: w * cr - x * sr };
}

// Dibuja el cuerpo de atrás donde lo dejó la física (el grupo del vehículo solo gira hacia donde va). Devuelve false si a este
// vehículo no lo lleva Rapier
export function dibujaRemolque(v, rear) {
  const q = v.fis && v.fis.rem;
  if (!q) return false;
  const c = Math.cos(v.heading), s = Math.sin(v.heading), dx = q.pos.x - v.mesh.position.x, dz = q.pos.z - v.mesh.position.z, a = q.heading / 2, cola = rear.userData.body;
  v.rear = v.rear || {};
  v.rear.x = q.pos.x; v.rear.z = q.pos.z; v.rear.h = v.heading + q.rel;
  rear.position.set(dx * c + dz * s, q.pos.y - v.mesh.position.y, -dx * s + dz * c);
  rear.rotation.set(0, -q.rel, 0);
  if (!cola) return true;
  const sa = Math.sin(a), ca = Math.cos(a), p = q.q; // se le quita el giro, que ya lo lleva el grupo
  cola.quaternion.set(ca * p.x + sa * p.z, ca * p.y + sa * p.w, ca * p.z - sa * p.x, ca * p.w - sa * p.y);
  const ws = cola.userData.wheels;
  if (ws) ws.forEach((w, i) => {
    if (w.userData.y0 === undefined) w.userData.y0 = w.position.y;
    const r = q.ruedas[w.position.z > 0 ? 0 : 1];
    w.position.y += (w.userData.y0 + r.hub - q.s.r - w.position.y) * 0.6;
  });
  return true;
}
// al bajarse vuelve a ser dibujo: de pie y con las ruedas en su sitio
export function sueltaRemolque(v) {
  const rear = v.mesh && v.mesh.userData.rear, cola = rear && rear.userData.body;
  if (!cola) return;
  cola.quaternion.identity();
  for (const w of cola.userData.wheels || []) if (w.userData.y0 !== undefined) w.position.y = w.userData.y0;
}
