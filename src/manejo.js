// El vehículo que maneja el jugador va con la física de Rapier (rapierfisica.js); el tráfico, la policía y los carros
// parqueados siguen con su manejo de siempre (actors.js), y Rapier solo los mueve cuando los chocas.
//
// Mientras vas en un vehículo se reemplazan `drive` y `sync` solo en ese vehículo, y al bajarte vuelve a ser uno más.
// El resto del juego sigue leyendo de él lo mismo: pos, y, heading, vel, slip, accel, impact, hit… También puede
// moverlo o frenarlo desde afuera (un viaje, una misión, un cono de la policía): Rapier lo sigue.
// Rapier se baja aparte, después de arrancar. Mientras llega, si no llega o si falla, se maneja como siempre.
// Con ?fisica=hoy (o data-fisica="hoy" en el <html>) no se usa.
import { heightAt } from './terrain.js';
import { groundY, tickSuelo } from './suelo.js';
import { spinWheels, animDoors } from './car3d.js';
import { handling, bajaSombra } from './actors.js';
import { fichaV } from './fichas.js';
import { tiendeHaz } from './haz.js';
import { prefs } from './options.js';
import { pesoDe, golpea, siente, parteDe } from './masas.js';
import { sinChoque } from './vuelo.js';
import { FisicaCarro, elegirVia, specDe, rot } from './rapierfisica.js';
import { sueltaRemolque } from './quintarueda.js';

const nada = () => {};
const angD = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const por = (a, b) => ({ // producto de cuaterniones
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});
let ids = 0;

// dónde van dibujadas las ruedas; un camión de tres ejes (recolector.js) maneja como de dos, con el de atrás al medio de los suyos
const ejesDe = (ws) => {
  if (!ws || (ws.length !== 4 && ws.length !== 6)) return null;
  const p = ws.map((w) => [w.position.x, w.position.z]);
  return p.length === 4 ? p : [p[0], p[1], [(p[2][0] + p[4][0]) / 2, p[2][1]], [(p[3][0] + p[5][0]) / 2, p[3][1]]];
};

export class Manejo {
  // g: { world, elevated, traffic, player }
  constructor(g) {
    this.g = g; this.R = null; this.v = null; this.f = null;
    this.vias = null; this.fallas = 0; this.ms = 0;
    this.apagado = new URLSearchParams(location.search).get('fisica') === 'hoy' || document.documentElement.dataset.fisica === 'hoy';
  }

  async cargar() {
    if (this.apagado || this.R) return;
    try {
      const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod;
      await R.init();
      this.R = R;
    } catch (e) { console.warn('Rapier no cargó: se maneja como siempre', e); this.apagado = true; }
  }

  // al empezar cada cuadro: el vehículo en el que va el jugador es el que lleva Rapier
  antes() {
    if (!this.R || this.apagado) return;
    const v = this.g.player.vehicle || null;
    // le cambiaron el manejo en el panel: sigue donde está, con lo nuevo
    if (v && v === this.v && this.f && this.f.s.ficha !== fichaV(v)) { this.seguro(() => this.rearma()); return; }
    if (v === this.v) return;
    if (this.v) this.soltar();
    if (v) this.seguro(() => this.enganchar(v));
  }

  // si algo falla no se pierde la partida: ese vehículo vuelve al manejo de siempre
  seguro(f) {
    try { f(); return true; } catch (e) {
      console.warn('Rapier falló: se maneja como siempre', e);
      this.apagado = true;
      try { this.soltar(); } catch { this.v = null; this.f = null; }
      return false;
    }
  }

  enganchar(v) {
    this.v = v;
    const body = v.mesh.userData.body, ws = body.userData.wheels;
    this.y0 = ws ? ws.map((w) => w.position.y) : null;
    this.f = new FisicaCarro(this.R, this.env(), specDe(v.t, handling(v.t), ejesDe(ws), fichaV(v)));
    v.fis = this.f; // traffic.js ya no resuelve sus choques
    v.drive = (dt, t, s, b) => { if (!this.seguro(() => this.maneja(dt, t, s, b))) v.drive(dt, t, s, b); };
    v.sync = () => { this.acomoda(); this.dibuja(); };
    this.caido = 0; this.lean = 0; this.ruta = null;
    this.coloca(v.apoyo && !v.lift ? v.apoyo.y * v.apoyo.k : 0);
    this.dibuja();
  }

  rearma() {
    const v = this.v, y = v.y - this.g.elevated.surface(v), steer = v.steerIn;
    if (this.f) for (const e of this.f.otros.values()) if (e.antes) this.suelta(e);
    const ws = v.mesh.userData.body.userData.wheels, viejo = this.f;
    this.f = new FisicaCarro(this.R, this.env(), specDe(v.t, handling(v.t), ejesDe(ws), fichaV(v)));
    v.fis = this.f;
    if (viejo && viejo.w) viejo.destruir();
    this.coloca(Math.max(0, Math.min(0.4, y)));
    v.steerIn = steer;
  }

  soltar() {
    const v = this.v, f = this.f;
    this.v = null; this.f = null;
    if (!v) return;
    if (f) for (const e of f.otros.values()) if (e.antes) this.suelta(e);
    delete v.sync; delete v.drive; v.fis = null;
    if (f && f.w) try { f.destruir(); } catch { /* ya estaba dañado */ }
    if (!v.mesh) return;
    const body = v.mesh.userData.body, ws = body.userData.wheels;
    v.mesh.quaternion.identity(); body.quaternion.identity();
    if (v.t.remolque) sueltaRemolque(v);
    if (ws && this.y0) ws.forEach((w, i) => { w.position.y = this.y0[i] ?? w.position.y; });
    v.sliding = false; v.yawRate = 0; v.pitchVis = v.rollVis = 0; v.steerIn = 0;
    v.apoyo = { k: 1, y: v.apoyo ? v.apoyo.y : 0.1 }; // se queda a la altura a la que lo dejaste (actors.js)
    v.sync();
  }

  // el cuerpo de Rapier, donde el juego dice que está el vehículo
  // sobre: cuánto más arriba del terreno está ya apoyado (la calle dibujada), para que no dé un salto al subirte
  coloca(sobre = 0) {
    const v = this.v;
    v.y = this.g.elevated.surface(v);
    let atras = v.heading;
    if (this.f.rem) { // lo que arrastra, doblado como estaba; si el vehículo apareció en otra parte, derecho detrás
      const r = v.rear, m = this.f.s.rem, hx = v.pos.x - Math.cos(v.heading) * m.gancho, hz = v.pos.z - Math.sin(v.heading) * m.gancho;
      if (r && Number.isFinite(r.h) && Math.hypot(r.x - hx, r.z - hz) < m.perno * 3) { const d = angD(v.heading, r.h); atras = v.heading + Math.max(-m.dobla, Math.min(m.dobla, d)); }
      this.cola = { pos: { x: v.pos.x, z: v.pos.z }, y: v.y, el: v.el, elQ: v.elQ, lift: v.lift || 0 }; // en qué vía va él
    }
    this.f.poner(v.pos.x, v.y + (sobre ? sobre - 0.03 : 0), v.pos.z, v.heading, v.vel.x, v.vel.z, atras);
    this.calma = 0.35; // al aparecer pegado a otro carro o a una pared, separarse no es un choque
    this.escribe();
  }

  // alguien más movió o frenó el vehículo
  acomoda() {
    const v = this.v, u = this.ult;
    if (Math.abs(u.x - v.pos.x) + Math.abs(u.z - v.pos.z) + Math.abs(angD(u.h, v.heading)) > 0.01) this.coloca();
    else if (Math.abs(u.vx - v.vel.x) + Math.abs(u.vz - v.vel.z) > 0.01) { this.f.frenar(v.vel.x, v.vel.z); this.escribe(); }
  }

  // ---------- el mapa para la física ----------
  env() {
    const { world, elevated } = this.g;
    if (!this.vias) this.vias = elevated.paths.map((p) => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of p.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      return { p, x0, x1, z0, z1, d: null };
    });
    const arma = (e) => {
      const p = e.p, tunel = p.kind === 't', S = [];
      for (const q of elevated.samples(p, p.sA, p.sB, 3)) {
        const alto = p.prof(q.s), y = elevated.yAt(p, q.s, q.x, q.z);
        // la calzada se dibuja un poco encima de su altura: las llantas van sobre lo dibujado
        S.push({ x: q.x, z: q.z, tx: q.tx, tz: q.tz, y: y + Math.min(tunel ? 0.1 : 0.14, Math.abs(alto) * 0.3), alto, abre: tunel ? null : [elevated.abierta(p, q, -1), elevated.abierta(p, q, 1)] });
      }
      if (tunel) for (const [q, d] of [[S[0], -4], [S[S.length - 1], 4]]) { // un poco más allá de cada boca
        const x = q.x + q.tx * d, z = q.z + q.tz * d, n = { ...q, x, z, y: heightAt(x, z) };
        if (d < 0) S.unshift(n); else S.push(n);
      }
      return { id: p.id, tunel, w: p.w, hw: p.w / 2 + 0.8, S };
    };
    // en qué va v (el vehículo o lo que arrastra; q: su cuerpo) y en qué vía
    const enCapa = (v, q) => {
      v.pos.x = q.pos.x; v.pos.z = q.pos.z; v.y = q.pos.y;
      const y = elegirVia(elevated, v);
      if (v.el && Math.abs(y - q.pos.y) > 1.6) { v.el = null; v.elQ = null; v.lift = 0; } // voló fuera de la vía
      q.yVia = v.el && v.el.kind === 'o' ? y : null;
      if (!v.el) return 'suelo';
      if (v.el.kind === 't') return v.lift < -1.2 ? 'hondo' : v.lift < -0.08 ? 'tunel' : 'suelo';
      return v.lift > 1.2 ? 'alto' : 'paso';
    };
    const C = world.C, R = 62;
    return {
      heightAt,
      piso: groundY,
      limites: world.bounds,
      version: () => { // cuáles cuadras cercanas ya tienen paredes
        const { x, z } = this.f.pos;
        let n = 1;
        for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) { const c = world.chunks.get(`${i}_${j}`); n = (n * 3 + (c && c.segs ? 1 : 0)) % 1e9; }
        return n;
      },
      muros: (x, z, r, f) => {
        const S = 8, maps = [world.waterSegs, world.carSegs, ...(world.casaSegs ? [world.casaSegs] : [])], i0 = Math.floor((x - r) / S), i1 = Math.floor((x + r) / S), j0 = Math.floor((z - r) / S), j1 = Math.floor((z + r) / S);
        for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
          const c = world.chunks.get(`${i}_${j}`);
          if (c && c.segs) maps.push(c.segs);
        }
        for (const m of maps) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const l = m.get(i * 100003 + j);
          if (l) for (let k = 0; k < l.length; k += 4) f(l[k], l[k + 1], l[k + 2], l[k + 3], m === world.waterSegs);
        }
      },
      vias: (x, z, r) => this.vias.filter((e) => x > e.x0 - r && x < e.x1 + r && z > e.z0 - r && z < e.z1 + r).map((e) => e.d || (e.d = arma(e))),
      enVia: () => (this.v.el ? this.v.el.id : null),
      capa: (f) => {
        const v = this.v;
        return enCapa(v, f);
      },
      // lo que arrastra puede ir todavía en la rampa, o ya en el suelo
      capaCola: (q) => enCapa(this.cola, q),
      enViaCola: () => (this.cola.el ? this.cola.el.id : null),
      // dónde queda el piso detrás de él, al ponerlo: el de su misma vía
      sueloCola: (x, z) => { const { el, elQ, lift, y } = this.v; return elevated.altura({ pos: { x, z }, y, el, elQ, lift }); },
    };
  }

  // ---------- manejar ----------
  maneja(dt, throttle, steer, brake) {
    const v = this.v, t = v.t, f = this.f, a = performance.now(), fi = f.s.ficha;
    this.acomoda();
    // lo mismo que revisa el manejo de siempre antes de mover el carro: daño, gasolina y volante (actors.js)
    const sick = Math.min(1, Math.max(0, v.damage - 0.5) / 0.38), v0 = v.speed;
    v.wantThrottle = throttle;
    if (v.dead) throttle = 0;
    else if (prefs.gasto && v.fuel !== undefined && v.fuel <= 0 && (throttle > 0 || v0 < 0.5)) throttle = 0;
    else if (v.damage > 0.72) {
      v.misT = (v.misT || 0) - dt;
      if (v.misT <= 0) { v.misT = 0.12 + Math.random() * 0.45; v.mis = Math.random() < (v.damage - 0.62) * 1.6; }
      if (v.mis && throttle > 0) throttle *= 0.12;
    } else v.mis = false;
    const back = Math.abs(steer) < Math.abs(v.steerIn) || Math.sign(steer) !== Math.sign(v.steerIn), rate = (back ? 9 : 5.5) * dt * fi.volante;
    v.steerIn += Math.max(-rate, Math.min(rate, steer - v.steerIn));
    v.impact = v.choque = 0;
    tickSuelo(v.pos.x, v.pos.z); // para sentir aceras y bordillos
    f.ponerOtros(this.cercanos());
    if (!f.rem && v.rear && Number.isFinite(v.rear.h)) {
      const c = v.t.rearCircles || [-2, 1.4], L = Math.max(...c) - Math.min(...c) + v.t.W, m = (Math.max(...c) + Math.min(...c)) / 2, s = v.speed, cx = Math.cos(v.rear.h), cz = Math.sin(v.rear.h);
      f.ponerCola({ x: v.rear.x + cx * m, y: v.y, z: v.rear.z + cz * m, h: v.rear.h, vx: cx * s, vz: cz * s, L, W: v.t.W, H: Math.min(3.4, v.t.H || 3) });
    }
    f.paso(dt, { gas: throttle, dir: Math.max(-1, Math.min(1, v.steerIn + v.pull * Math.min(1, Math.abs(v0) / 12))), freno: brake, max: fi.max * (1 - 0.3 * sick), k: 1 - 0.25 * sick });
    if (!(Number.isFinite(f.pos.x + f.pos.y + f.pos.z + f.q.w + f.vel.x + f.vel.z + (f.rem ? f.rem.pos.x + f.rem.pos.y + f.rem.q.w : 0)))) throw new Error('posición perdida');
    this.escribe();
    v.accel = dt > 0 ? (v.speed - v0) / dt : 0;
    v.throttle = throttle;
    v.braking = brake || (throttle < 0 && v.speed > 0.5);
    v.steerVis += (f.dir / 0.45 - v.steerVis) * Math.min(1, dt * 12);
    this.calma = Math.max(0, this.calma - dt);
    this.golpes();
    // de lado o de cabeza y ya casi quieto: se para solo. También si se cayó del mapa
    this.caido = Math.min(f.up, f.rem ? f.rem.up : 1) < 0.35 ? this.caido + dt * (v.absSpeed < 2 ? 1 : 0.35) : 0;
    if (this.caido > 1.4 || (!v.el && f.pos.y < heightAt(f.pos.x, f.pos.z) - 4)) this.enderezar();
    this.dibuja();
    this.ms = performance.now() - a;
  }

  escribe() {
    const v = this.v, f = this.f;
    v.pos.x = f.pos.x; v.pos.z = f.pos.z; v.y = f.pos.y;
    v.vel.x = f.vel.x; v.vel.z = f.vel.z;
    v.heading = f.heading; v.yawRate = f.yawRate; v.slip = f.enPiso ? f.slip : 0; v.sliding = f.derrapa;
    this.ult = { x: v.pos.x, z: v.pos.z, h: v.heading, vx: v.vel.x, vz: v.vel.z };
  }

  dibuja() {
    const v = this.v, f = this.f, m = v.mesh, body = m.userData.body;
    // el grupo solo gira hacia donde va (de él cuelgan la sombra y el cuerpo de atrás); la carrocería, además, se ladea
    m.position.set(f.pos.x, f.pos.y, f.pos.z);
    m.rotation.set(0, -v.heading, 0);
    bajaSombra(m, 1); // las llantas van sobre la calle dibujada: la sombra, a ras de ella
    let q = por({ x: 0, y: Math.sin(v.heading / 2), z: 0, w: Math.cos(v.heading / 2) }, f.q);
    if (f.s.moto) { // la moto se acuesta hacia adentro de la curva
      this.lean += (Math.max(-0.6, Math.min(0.6, Math.atan((v.yawRate * v.speed) / 9.81) * 0.8)) - this.lean) * 0.2;
      q = por(q, { x: Math.sin(this.lean / 2), y: 0, z: 0, w: Math.cos(this.lean / 2) });
    }
    body.quaternion.set(q.x, q.y, q.z, q.w);
    m.userData.beam.visible = v.driver !== null && !v.lightsOut && f.up > 0.35; // volcado no alumbra la calle
    tiendeHaz(v);
    const ws = body.userData.wheels;
    if (ws) {
      spinWheels(v, body);
      if (!this.y0) this.y0 = ws.map((w) => w.position.y); // aparecieron después de subirte
      // el tercer eje (recolector.js) va con el segundo
      ws.forEach((w, i) => { const r = f.ruedas[i < 4 ? i : 2 + (i & 1)]; if (!r) return; w.position.y += (this.y0[i] + r.hub - f.s.r - w.position.y) * 0.6; if (r.trancada) w.rotation.z = -r.giro; });
    }
    if (body.userData.doors || v.doorSwing) animDoors(v, body);
    if (v.t.onSync) v.t.onSync(v); // el cuerpo de atrás del articulado, el que va en la moto
  }

  // ---------- los demás carros ----------
  cercanos() {
    const v = this.v, l = [];
    for (const o of this.g.traffic.vehicles) {
      if (o === v || Math.abs(o.pos.x - v.pos.x) > 45 || Math.abs(o.pos.z - v.pos.z) > 45 || Math.abs(o.y - v.y) > 3 || sinChoque(o, v)) continue;
      const art = o.t.art || o.metro, H = o.vuelo ? 0.9 : Math.min(3.4, o.t.H || 1.5);
      if (!o._rid) o._rid = ++ids;
      let L = o.t.L;
      if (o.t.art && o.t.circles) L = Math.min(L, 2 * (Math.max(...o.t.circles) + o.t.W / 2 + 0.05));
      l.push({ id: o._rid, v: o, x: o.pos.x, y: o.y, z: o.pos.z, h: o.heading, vx: o.vel.x, vz: o.vel.z, L, W: o.t.W, H, kg: pesoDe(o), fijo: !!art, vivo: o.driver !== null });
      if (o.rear && Number.isFinite(o.rear.h)) {
        const c = o.t.rearCircles || [-2, 1.4], m = (Math.max(...c) + Math.min(...c)) / 2;
        l.push({ id: -o._rid, v: o, x: o.rear.x + Math.cos(o.rear.h) * m, y: o.y, z: o.rear.z + Math.sin(o.rear.h) * m, h: o.rear.h, vx: o.vel.x, vz: o.vel.z, L: Math.max(...c) - Math.min(...c) + o.t.W, W: o.t.W, H: 3, kg: pesoDe(o), fijo: true });
      }
    }
    return l;
  }

  suelta(e) { const o = e.o.v; e.antes = false; if (o.drive === nada) delete o.drive; if (o.ai) o.ai.stuck = 0; }

  golpes() {
    const v = this.v, f = this.f, ma = f.s.masa;
    let carro = 0, contra = null;
    // qué tan rápido se encontraron, en la misma escala que usan los choques del juego (traffic.js), y por dónde entró en
    // el otro. dv: lo que cambió la velocidad de uno de los dos; de: lo que pesa ese
    // de costado entra en las puertas, que ceden más: pesa un poco menos, como hoy
    const choca = (e, dv, de, nx, nz) => {
      const o = e.o.v, lado = Math.abs(nx * -Math.sin(o.heading) + nz * Math.cos(o.heading));
      const imp = Math.min((1.2 * dv * (ma + e.m)) / (ma + e.m - de) / 1.15, 1.2 * e.rel + 0.3) * (1 - 0.16 * lado * lado), c = borde(o.pos, o.heading, o.t.L, o.t.W, nx, nz);
      golpea(o, v, imp, c.x, c.z, nx, nz);
      if (e.mio && imp > carro) { carro = imp; contra = o; this.lado = { x: c.x, z: c.z, nx: -nx, nz: -nz }; }
    };
    for (const e of f.otros.values()) {
      const o = e.o.v;
      if (e.suelto || e.toque) {
        const p = e.b.translation(), l = e.b.linvel(), F = rot(e.b.rotation(), 1, 0, 0);
        o.pos.x = p.x; o.pos.z = p.z; o.vel.x = l.x; o.vel.z = l.z;
        if (e.suelto || !e.o.vivo) o.heading = Math.atan2(F.z, F.x);
        if (e.suelto) { // mientras rueda por el golpe no lo maneja nadie
          if (!Object.hasOwn(o, 'drive')) o.drive = nada;
          if (o.ai) { o.ai.speed = 0; o.ai.stuck = 0; }
          e.antes = true;
        } else if (o.ai && e.dv > 0.3) o.ai.speed *= 0.6; // solo si lo golpeas: si lo vas empujando, sigue su camino
        o.sync();
      }
      // a uno mucho más pesado casi no se lo mueve: ahí el choque se mide por lo que perdió este
      if (!this.calma) {
        if (e.yo > 0.3 && (e.m > ma || e.o.fijo)) choca(e, e.yo, ma, -e.yx, -e.yz);
        else if (e.dv > 0.3) choca(e, e.dv, e.m, e.nx, e.nz);
      }
      if (!e.suelto && e.antes) this.suelta(e);
    }
    if (this.calma) return;
    if (carro) golpea(v, contra, carro, this.lado.x, this.lado.z, this.lado.nx, this.lado.nz);
    const ya = carro && carro * siente(parteDe(pesoDe(v), pesoDe(contra))); // lo que sintió por ese carro
    for (const q of f.golpes) {
      if (carro && q.dv * 0.9 < ya * 1.3) continue; // es el mismo choque con el carro, y no una pared que había detrás
      const c = borde(v.pos, v.heading, v.t.L, v.t.W, q.nx, q.nz);
      v.bump(q.dv * 0.9, c.x, c.z, q.nx, q.nz);
    }
  }

  // lo pone de pie; si quedó metido en una pared o en el agua, en el lugar libre más cercano
  enderezar() {
    const v = this.v, { world } = this.g;
    this.caido = 0;
    let { x, z } = v.pos;
    if (!v.el && world.blocked(x, z, 1)) busca: for (let r = 2; r < 40; r += 2) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.283, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r;
      if (!world.blocked(X, Z, 1.8)) { x = X; z = Z; break busca; }
    }
    v.pos.x = x; v.pos.z = z; v.vel.x = v.vel.z = 0;
    this.coloca();
  }
}

// el punto de la carrocería por donde entró el golpe (n: hacia dónde lo empujó)
function borde(p, h, L, W, nx, nz) {
  const c = Math.cos(h), s = Math.sin(h), a = -(nx * c + nz * s), b = -(-nx * s + nz * c);
  const k = Math.min((L / 2) / Math.max(1e-3, Math.abs(a)), (W / 2) / Math.max(1e-3, Math.abs(b)));
  return { x: p.x + (a * c - b * s) * k, z: p.z + (a * s + b * c) * k };
}
