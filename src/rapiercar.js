// PRUEBA de manejo con Rapier en un solo carro: el del personaje. Se enciende con ?fisica=rapier (o con #rapier, o
// con data-fisica="rapier" en el <html>, para una página que no recibe parámetros). Apagada, este archivo ni se baja.
//
// Reemplaza `drive` y `sync` solo en ese carro (la clase Vehicle queda igual) y se puede volver en cualquier momento
// al manejo de hoy, para comparar. El resto del juego sigue leyendo del carro lo de siempre: pos, y, heading, vel,
// slip, hit… No lee ni escribe la partida guardada (main.js la apaga con la prueba encendida).
import { heightAt } from './terrain.js';
import { groundY, tickSuelo } from './suelo.js';
import { spinWheels, animDoors } from './car3d.js';
import { prefs } from './options.js';
import { FisicaCarro, rot } from './rapierfisica.js';

const LUGARES = [
  { k: 'calle', n: 'Calle plana', x: 53, z: -565, hx: 24, hz: -450 },
  { k: 'cerro', n: 'Subida al cerro', x: 393, z: -902, hx: 403, hz: -939 },
  { k: 'puente', n: 'Paso a desnivel', via: /Coronel/, w: 9.8 },
  { k: 'tunel', n: 'Túnel', via: /Cerro del Carmen/, tunel: true },
];
const nada = () => {};
const angD = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export async function iniciarPrueba(g) {
  const t0 = performance.now();
  const mod = await import('@dimforge/rapier3d-compat');
  const R = mod.default || mod;
  await R.init();
  const p = new Prueba(g, R);
  p.carga = performance.now() - t0;
  return p;
}

class Prueba {
  // g: { world, elevated, traffic, player, damage, hud, missions, police, isTouch, mover }
  constructor(g, R) {
    this.g = g; this.R = R;
    this.baja = true; // cámara detrás del carro
    this.lugar = 0;
    this.yaw = null; this.camY = null; this.cd = 7;
    this.med = { rapier: { ms: 0, n: 0, pico: 0, t: 0 }, hoy: { ms: 0, n: 0, pico: 0, t: 0 } };
    this.msCuadro = 0; this.ventana = { t: 0, n: 0, ms: 0, pico: 0 };
    this.vias = null;
    this.panel();
  }

  get v() { return this.car; }

  // el carro del personaje, ya con el personaje adentro
  subir(car) {
    if (this.car && this.car !== car) this.quitar();
    this.car = car;
    this.g.missions.offers = this.g.police.crime = nada; // ni mensajes de misiones ni policía persiguiendo durante la prueba
    if (this.modo !== 'hoy') this.poner();
    else this.medirHoy();
    this.pinta();
  }

  // ---------- cambiar de manejo ----------
  poner() {
    const v = this.car;
    this.modo = 'rapier';
    delete v.drive;
    if (!this.f) this.f = new FisicaCarro(this.R, this.env());
    this.circulos = this.circulos || v.circles;
    v.circles = []; // los choques con otros carros ya no los resuelve traffic.js
    v.drive = (dt, t, s, b) => this.maneja(dt, t, s, b);
    v.sync = () => this.sincroniza();
    v.pitchVis = v.rollVis = 0;
    this.f.poner(v.pos.x, v.y, v.pos.z, v.heading, v.vel.x, v.vel.z);
    this.escribe(); this.dibuja();
  }

  quitar() {
    const v = this.car;
    this.modo = 'hoy';
    for (const e of this.f ? this.f.otros.values() : []) if (e.suelto) this.suelta(e);
    delete v.sync; delete v.drive;
    if (this.circulos) { v.circles = this.circulos; this.circulos = null; }
    v.mesh.quaternion.identity();
    v.mesh.userData.body.rotation.set(0, 0, 0);
    const ws = v.mesh.userData.body.userData.wheels;
    if (ws) for (const w of ws) w.position.y = this.f ? this.f.s.r : w.position.y;
    v.sliding = false; v.yawRate = 0;
    v.sync();
    this.medirHoy();
  }

  medirHoy() { // el mismo manejo de siempre, solo con un cronómetro
    const v = this.car, drive = Object.getPrototypeOf(v).drive;
    v.drive = (dt, t, s, b) => { const a = performance.now(); drive.call(v, dt, t, s, b); this.ms = performance.now() - a; };
  }

  cambiar() { if (!this.car) return; if (this.modo === 'rapier') this.quitar(); else this.poner(); this.ventana = { t: 0, n: 0, ms: 0, pico: 0 }; this.pinta(); }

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
      let col = -99;
      for (const q of elevated.samples(p, p.sA, p.sB, 3)) {
        const alto = p.prof(q.s), y = elevated.yAt(p, q.s, q.x, q.z);
        const c = !tunel && alto > 3 && q.s - col > 16;
        if (c) col = q.s;
        // la calzada se dibuja un poco encima de su altura: las llantas van sobre lo dibujado
        S.push({ x: q.x, z: q.z, tx: q.tx, tz: q.tz, y: y + Math.min(tunel ? 0.1 : 0.14, Math.abs(alto) * 0.3), alto, col: c });
      }
      if (tunel) for (const [q, d] of [[S[0], -4], [S[S.length - 1], 4]]) { // un poco más allá de cada boca
        const x = q.x + q.tx * d, z = q.z + q.tz * d, n = { ...q, x, z, y: heightAt(x, z) };
        if (d < 0) S.unshift(n); else S.push(n);
      }
      return { id: p.id, tunel, w: p.w, hw: p.w / 2 + 0.8, S };
    };
    return {
      heightAt,
      piso: groundY,
      muros: (x, z, r, f) => {
        const S = 8, C = world.C, maps = [world.waterSegs], i0 = Math.floor((x - r) / S), i1 = Math.floor((x + r) / S), j0 = Math.floor((z - r) / S), j1 = Math.floor((z + r) / S);
        for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
          const c = world.chunks.get(`${i}_${j}`);
          if (c && c.segs) maps.push(c.segs);
        }
        for (const m of maps) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const l = m.get(i * 100003 + j);
          if (l) for (let k = 0; k < l.length; k += 4) f(l[k], l[k + 1], l[k + 2], l[k + 3]);
        }
      },
      vias: (x, z, r) => this.vias.filter((e) => x > e.x0 - r && x < e.x1 + r && z > e.z0 - r && z < e.z1 + r).map((e) => e.d || (e.d = arma(e))),
      capa: (f) => {
        const v = this.car;
        v.pos.x = f.pos.x; v.pos.z = f.pos.z; v.y = f.pos.y;
        const y = elevated.surface(v);
        if (v.el && Math.abs(y - f.pos.y) > 1.6) { v.el = null; v.elQ = null; v.lift = 0; } // voló fuera de la vía
        if (!v.el) return 'suelo';
        if (v.el.kind === 't') return v.lift < -1.2 ? 'hondo' : v.lift < -0.08 ? 'tunel' : 'suelo';
        return v.lift > 1.2 ? 'alto' : 'paso';
      },
    };
  }

  // ---------- manejar ----------
  maneja(dt, throttle, steer, brake) {
    const v = this.car, t = v.t, a = performance.now();
    this.hecho = true;
    // lo mismo que revisa el manejo de hoy antes de mover el carro: daño, batería y volante (actors.js)
    const sick = Math.min(1, Math.max(0, v.damage - 0.5) / 0.38);
    v.wantThrottle = throttle;
    const sin = v.dead || (prefs.gasto && v.fuel !== undefined && v.fuel <= 0);
    if (!sin && v.damage > 0.72) {
      v.misT = (v.misT || 0) - dt;
      if (v.misT <= 0) { v.misT = 0.12 + Math.random() * 0.45; v.mis = Math.random() < (v.damage - 0.62) * 1.6; }
      if (v.mis && throttle > 0) throttle *= 0.12;
    } else v.mis = false;
    const back = Math.abs(steer) < Math.abs(v.steerIn) || Math.sign(steer) !== Math.sign(v.steerIn), rate = (back ? 9 : 5.5) * dt;
    v.steerIn += Math.max(-rate, Math.min(rate, steer - v.steerIn));
    tickSuelo(v.pos.x, v.pos.z); // para sentir aceras y bordillos
    this.f.ponerOtros(this.cercanos());
    const v0 = v.speed;
    this.f.paso(dt, { gas: throttle, dir: Math.max(-1, Math.min(1, v.steerIn + v.pull * Math.min(1, Math.abs(v0) / 12))), freno: brake, muerto: sin, max: t.max * (1 - 0.3 * sick), acc: t.acc * (1 - 0.25 * sick) });
    this.escribe();
    v.accel = dt > 0 ? (v.speed - v0) / dt : 0;
    v.throttle = sin ? 0 : throttle;
    v.braking = brake || (throttle < 0 && v.speed > 0.5);
    v.steerVis += (this.f.dir / 0.45 - v.steerVis) * Math.min(1, dt * 12);
    this.golpes();
    this.dibuja();
    this.ms = performance.now() - a;
  }

  escribe() {
    const v = this.car, f = this.f;
    v.pos.x = f.pos.x; v.pos.z = f.pos.z; v.y = f.pos.y;
    v.vel.x = f.vel.x; v.vel.z = f.vel.z;
    v.heading = f.heading; v.yawRate = f.yawRate; v.slip = f.enPiso ? f.slip : 0; v.sliding = f.derrapa;
    this.ult = { x: v.pos.x, z: v.pos.z, h: v.heading };
  }

  // alguien más movió el carro (un viaje, una misión): Rapier lo sigue
  sincroniza() {
    const v = this.car, u = this.ult;
    if (u && Math.abs(u.x - v.pos.x) + Math.abs(u.z - v.pos.z) + Math.abs(angD(u.h, v.heading)) > 0.01) {
      v.y = this.g.elevated.surface(v);
      this.f.poner(v.pos.x, v.y, v.pos.z, v.heading, v.vel.x, v.vel.z);
      this.escribe();
    }
    this.dibuja();
  }

  dibuja() {
    const v = this.car, f = this.f, m = v.mesh, body = m.userData.body, q = f.q;
    m.position.set(f.pos.x, f.pos.y, f.pos.z);
    m.quaternion.set(q.x, q.y, q.z, q.w);
    body.rotation.set(0, 0, 0);
    m.userData.beam.visible = v.driver !== null && !v.lightsOut;
    const ws = body.userData.wheels;
    if (ws) {
      spinWheels(v, body);
      ws.forEach((w, i) => { const r = f.ruedas[i]; if (!r) return; w.position.y += (r.hub - w.position.y) * 0.6; if (r.trancada) w.rotation.z = -r.giro; });
    }
    if (body.userData.doors || v.doorSwing) animDoors(v, body);
  }

  // ---------- los demás carros ----------
  cercanos() {
    const v = this.car, l = [];
    for (const o of this.g.traffic.vehicles) {
      if (o === v || Math.abs(o.pos.x - v.pos.x) > 45 || Math.abs(o.pos.z - v.pos.z) > 45 || Math.abs(o.y - v.y) > 3) continue;
      const art = o.t.art || o.metro;
      if (!o._rid) o._rid = ++ids;
      l.push({ id: o._rid, v: o, x: o.pos.x, y: o.y, z: o.pos.z, h: o.heading, vx: o.vel.x, vz: o.vel.z, L: o.t.L, W: o.t.W, H: Math.min(3.4, o.t.H || 1.5), masa: o.t.mass, fijo: !!art });
      if (o.rear && Number.isFinite(o.rear.h)) l.push({ id: -o._rid, v: o, x: o.rear.x, y: o.y, z: o.rear.z, h: o.rear.h, vx: o.vel.x, vz: o.vel.z, L: 7, W: o.t.W, H: 3, masa: 5, fijo: true });
    }
    return l;
  }

  suelta(e) { const o = e.o.v; if (o.drive === nada) delete o.drive; if (o.ai) { o.ai.speed = 0; o.ai.stuck = 0; } }

  golpes() {
    const v = this.car, f = this.f;
    let carro = 0;
    v.impact = 0;
    for (const e of f.otros.values()) {
      const o = e.o.v;
      if (e.suelto) {
        const p = e.b.translation(), l = e.b.linvel(), F = rot(e.b.rotation(), 1, 0, 0);
        o.pos.x = p.x; o.pos.z = p.z; o.vel.x = l.x; o.vel.z = l.z; o.heading = Math.atan2(F.z, F.x);
        if (!Object.hasOwn(o, 'drive')) o.drive = nada; // mientras rueda por el golpe no lo maneja nadie
        o.sync();
        if (e.dv > 0.5) {
          carro = Math.max(carro, e.dv);
          const c = borde(o.pos, o.heading, o.t.L, o.t.W, e.nx, e.nz);
          o.bump(e.dv * 2.2, c.x, c.z, e.nx, e.nz);
        }
        e.antes = true;
      } else if (e.antes) { e.antes = false; this.suelta(e); }
    }
    for (const q of f.golpes) {
      const c = borde(v.pos, v.heading, v.t.L, v.t.W, q.nx, q.nz);
      v.bump(q.dv * (carro ? 2.2 : 0.9), c.x, c.z, q.nx, q.nz); // en la misma escala que usa damage.js
    }
  }

  // ---------- cada cuadro (después de mover todo) ----------
  cuadro(dt, crudo) {
    const { player, damage, hud } = this.g, v = this.car;
    if (!v) return;
    if (this.modo === 'rapier' && !this.hecho) this.maneja(dt, 0, 0, true); // estacionado
    this.hecho = false;
    v.fuel = 1; // en la prueba no se gasta la batería
    const dentro = player.vehicle === v;
    player.volante = dentro && this.baja; // con la cámara atrás, el joystick es volante y pedales
    if (dentro) player.heading = v.heading;
    // de cabeza o de lado un rato: avisa cómo seguir
    this.caido = this.modo === 'rapier' && this.f.up < 0.35 ? (this.caido || 0) + dt : 0;
    this.bEnd.classList.toggle('aviso', this.caido > 1.2 || v.dead);
    if (this.caido > 1.2 && !this.dicho) { this.dicho = true; hud.toast('<b>Te volcaste</b>Toca «Enderezar» para seguir.', 4); }
    if (!this.caido) this.dicho = false;
    const w = this.ventana, m = this.med[this.modo];
    w.t += crudo; w.n++; w.ms += this.ms || 0; w.pico = Math.max(w.pico, this.ms || 0);
    if (crudo < 0.5) { m.t += crudo; m.n++; m.ms += this.ms || 0; m.pico = Math.max(m.pico, this.ms || 0); }
    if (w.t > 0.8) {
      const s = (k, r) => (this.med[k].n > 30 ? `${r}: ${Math.round(this.med[k].n / this.med[k].t)} cuadros/s, ${(this.med[k].ms / this.med[k].n).toFixed(2).replace('.', ',')} ms` : '');
      this.info.textContent = [`Ahora ${Math.round(w.n / w.t)} cuadros/s, física ${(w.ms / w.n).toFixed(2).replace('.', ',')} ms`, s('hoy', 'Hoy'), s('rapier', 'Rapier')].filter(Boolean).join('\n');
      this.ventana = { t: 0, n: 0, ms: 0, pico: 0 };
    }
  }

  enderezar() {
    const { damage, elevated } = this.g, v = this.car;
    if (!v) return;
    if (v.dead || v.damage > 0.6) damage.repair(v);
    v.vel.x = v.vel.z = 0; v.hit = null;
    if (this.modo !== 'rapier') { v.sync(); return; }
    // si quedó metido en una pared o en el agua, al lugar libre más cercano
    let x = v.pos.x, z = v.pos.z;
    if (!v.el && this.g.world.blocked(x, z, 1)) busca: for (let r = 2; r < 40; r += 2) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.283, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r;
      if (!this.g.world.blocked(X, Z, 1.8)) { x = X; z = Z; break busca; }
    }
    v.pos.x = x; v.pos.z = z; v.y = elevated.surface(v);
    this.f.poner(x, v.y + 0.15, z, v.heading);
    this.escribe(); this.dibuja();
  }

  donde(l) {
    if (!l.via) return { x: l.x, z: l.z, h: Math.atan2(l.hz - l.z, l.hx - l.x) };
    const { elevated } = this.g, p = elevated.paths.find((q) => l.via.test(q.n || '') && (q.kind === 't') === !!l.tunel && (!l.w || q.w === l.w));
    const q = elevated.samples(p, p.sA, p.sB, 3)[l.tunel ? 0 : 2], d = l.tunel ? -14 : 0;
    return { x: q.x + q.tx * d - q.tz * 1.6, z: q.z + q.tz * d + q.tx * 1.6, h: Math.atan2(q.tz, q.tx) };
  }

  async ir(i) {
    if (this.yendo || !this.car) return;
    this.yendo = true;
    const l = LUGARES[(this.lugar = i % LUGARES.length)], d = this.donde(l), { traffic, player, hud, mover } = this.g, v = this.car;
    try { await mover(d.x, d.z); } finally { this.yendo = false; }
    for (const o of [...traffic.vehicles]) if (o !== v && Math.hypot(o.pos.x - d.x, o.pos.z - d.z) < 14) traffic.removeVehicle(o);
    if (player.vehicle !== v) { player.vehicle = v; v.driver = 'player'; player.mesh.visible = false; }
    v.pos.x = d.x; v.pos.z = d.z; v.heading = d.h; v.vel.x = v.vel.z = 0; v.yawRate = 0; v.el = null; v.lift = 0; v.y = heightAt(d.x, d.z); v.hit = null;
    this.ult = null;
    if (this.modo === 'rapier') { this.f.poner(d.x, v.y, d.z, d.h); this.escribe(); this.dibuja(); } else v.sync();
    player.pos.x = d.x; player.pos.z = d.z; player.heading = d.h;
    this.yaw = null;
    hud.toast(`<b>${l.n}</b>${{ calle: 'Prueba frenar, doblar rápido y el freno de mano.', cerro: 'Sube y baja: aquí el peso se siente.', puente: 'Sube al paso a desnivel y baja con velocidad.', tunel: 'Entra al túnel del Cerro del Carmen.' }[l.k]}`, 4);
    this.pinta();
  }

  // cámara detrás del carro: la usa la vista baja de main.js
  pose(dt, pos, look, aim) {
    const v = this.car, { world, isTouch } = this.g, sp = v.absSpeed, alto = innerHeight > innerWidth;
    const y = v.y;
    let to = v.heading;
    if (sp > 4 && v.speed > 0) to += angD(v.heading, Math.atan2(v.vel.z, v.vel.x)) * 0.55; // derrapando mira hacia donde va
    if (this.yaw === null) { this.yaw = to; this.camY = y; this.cd = 7; }
    this.yaw += angD(this.yaw, to) * Math.min(1, dt * 4.5);
    this.camY += (y - this.camY) * Math.min(1, dt * 7);
    const fx = Math.cos(this.yaw), fz = Math.sin(this.yaw), want = (alto ? 8.6 : 7.2) + Math.min(1, sp / 35) * 1.6;
    let libre = want;
    if (!v.el) for (let t = 2.6; t <= want; t += 0.5) if (world.blocked(v.pos.x - fx * t, v.pos.z - fz * t, 0.3)) { libre = Math.max(2.8, t - 0.6); break; }
    this.cd = libre < this.cd ? libre : this.cd + (libre - this.cd) * Math.min(1, dt * 2.5);
    const h = 2.7 + (want - this.cd) * 0.35;
    pos.set(v.pos.x - fx * this.cd, this.camY + h, v.pos.z - fz * this.cd);
    if (!(v.lift < -0.5)) { const s = heightAt(pos.x, pos.z) + 0.7; if (pos.y < s) pos.y = s; }
    look.set(v.pos.x + fx * 5, this.camY + 1.25, v.pos.z + fz * 5);
    aim.set(v.pos.x + fx * 30, y, v.pos.z + fz * 30);
    void isTouch;
  }

  // ---------- botones ----------
  panel() {
    const st = document.createElement('style');
    // en la prueba sobran los botones del reloj, la radio, el mapa, el teléfono…: ahí van los de la prueba
    st.textContent = `body.prueba-r #corner{display:none}
#rapier{position:fixed;z-index:30;left:50%;transform:translateX(-50%);top:calc(8px + env(safe-area-inset-top));width:min(360px,calc(100vw - 560px));display:flex;flex-wrap:wrap;gap:6px;justify-content:center;font:600 13px/1.2 system-ui,sans-serif;pointer-events:none}
#rapier button{flex:1 1 auto;pointer-events:auto;touch-action:manipulation;min-height:40px;padding:4px 8px;border-radius:20px;border:2px solid #ffffff99;background:#0b2233d9;color:#fff;font:inherit;cursor:pointer;white-space:nowrap}
#rapier button:focus-visible{outline:3px solid #ffd166;outline-offset:2px}
#rapier .modo{flex:1 0 100%;font-size:15px;min-height:44px}#rapier .modo.r{background:#b5471bee}#rapier .modo small{display:block;font-weight:500;font-size:12px;opacity:.9}
#rapier .aviso{background:#c0392b;animation:rap 1s infinite alternate}@keyframes rap{to{border-color:#ffd166}}
#rapier .info{white-space:pre-line;flex:1 0 100%;text-align:center;color:#fff;font-weight:500;font-size:12px;text-shadow:0 1px 3px #000,0 0 6px #000}
html body.prueba-r #toast{left:50%;transform:translateX(-50%);top:calc(148px + env(safe-area-inset-top));bottom:auto;text-align:center;max-width:min(340px,calc(100vw - 32px))}
@media (max-aspect-ratio:1/1){#rapier{top:calc(130px + env(safe-area-inset-top));width:min(420px,calc(100vw - 24px))}html body.prueba-r #toast{top:calc(268px + env(safe-area-inset-top))}}
@media (prefers-reduced-motion:reduce){#rapier .aviso{animation:none}}`;
    document.head.append(st);
    const el = document.createElement('div'); el.id = 'rapier'; el.hidden = true;
    const b = (txt, cls, f) => { const q = document.createElement('button'); q.type = 'button'; q.className = cls; q.textContent = txt; q.addEventListener('click', () => { q.blur(); f(); }); el.append(q); return q; };
    this.bModo = b('', 'modo', () => this.cambiar());
    this.bEnd = b('Enderezar', '', () => this.enderezar());
    b('Cámara', '', () => { this.baja = !this.baja; });
    this.bLug = b('Otro lugar', '', () => this.ir(this.lugar + 1));
    this.info = document.createElement('div'); this.info.className = 'info'; el.append(this.info);
    document.body.append(el);
    this.el = el;
    document.body.classList.add('prueba-r');
  }

  pinta() {
    const r = this.modo === 'rapier';
    this.el.hidden = false;
    this.bModo.classList.toggle('r', r);
    this.bModo.replaceChildren(r ? 'Manejo nuevo (Rapier)' : 'Manejo de hoy', Object.assign(document.createElement('small'), { textContent: r ? 'Toca para volver al de hoy' : 'Toca para probar el nuevo' }));
  }
}

let ids = 0;
// el punto de la orilla del carro por donde entró el golpe (n apunta hacia el carro)
function borde(pos, h, L, W, nx, nz) {
  const fx = Math.cos(h), fz = Math.sin(h), a = Math.abs(nx * fx + nz * fz) || 1e-6, b = Math.abs(-nx * fz + nz * fx) || 1e-6;
  const t = Math.min(L / 2 / a, W / 2 / b);
  return { x: pos.x - nx * t, z: pos.z - nz * t };
}
