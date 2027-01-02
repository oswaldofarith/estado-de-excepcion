// Lo que le pasa a una moto o a una mototaxi cuando la choca algo mucho más pesado: sale volando, cae de lado y resbala, y
// si lo pesado le pasa por encima queda aplastada. Quien iba en ella también sale despedido.
//
// masas.js apunta en v.tumbo cada choque de un liviano (cuánto le cambió la velocidad y contra qué fue) y aquí, una vez por
// cuadro (traffic.js), se decide qué le pasa. Desde ahí la mueve v.vuelo:
//   st: 'aire' | 'suelo' · y: a qué altura va su centro · r, p: cuánto está ladeada y cabeceada · f: cuánto está aplastada
// Con su mismo integrate de siempre, así que las paredes, las barandas y los cerros la siguen parando.
import { pesoDe, esLigera } from './masas.js';
import { esMoto } from './enmoto.js';
import { adminPrefs } from './adminprefs.js';
import { cualquiera } from './personaje.js';
import { MOTORIZADOS } from './motocivil.js';
import { heightAt } from './terrain.js';
import { traseros, alcance } from './remolques.js';

const G = 9.8, PI = Math.PI, DOBLE = 9; // DOBLE: cuántas veces su peso hace falta para pasarle por encima
const cla = (v, a, b) => Math.max(a, Math.min(b, v));
const giro = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
const azar = (a) => (Math.random() - 0.5) * 2 * a;
const danan = () => !adminPrefs.isOff('juego:dano');

// medidas para rodar: la moto es más angosta que su manubrio
const medida = (v) => { const m = esMoto(v.t); return { L: v.t.L * 0.94, W: m ? 0.56 : v.t.W, H: m ? 1.12 : v.t.H || 1.7, c: m ? 0.5 : 0.75, lado: m ? 1.32 : 1.48 }; };
// del centro a lo más bajo de ella, según cómo está girada
const debajo = (q, M) => {
  const k = Math.cos(q.p) * Math.cos(q.r);
  return (M.L / 2) * Math.abs(Math.sin(q.p) * Math.cos(q.r)) + Math.abs(k) * (k >= 0 ? M.c : M.H - M.c) + (M.W / 2) * Math.abs(Math.sin(q.r)) * (1 - 0.6 * q.f);
};

// ---------- lo que preguntan los demás ----------
// ¿no estorba a nadie? en el aire, o ya aplastada en la calle
export const fantasma = (v) => !!v.vuelo && (v.vuelo.st === 'aire' || v.vuelo.f > 0);
const loPisa = (v, o) => danan() && !v.own && !v.keep && !v.story && pesoDe(o) >= DOBLE * pesoDe(v);
// ¿pasan uno sobre el otro sin chocar? (traffic.js y manejo.js)
const pasaSobre = (v, o) => !!v.vuelo && (fantasma(v) || !v.vuelo.solida || loPisa(v, o));
export const sinChoque = (a, b) => pasaSobre(a, b) || pasaSobre(b, a);
// para el que viene manejando solo: lo que ya no tiene que esquivar. A la moto tirada un bus la espera un rato, por si se quita; un carro que no halla por dónde pasar termina empujándola
export const noEstorba = (v, o) => !!o.vuelo && (fantasma(o) || (o.vuelo.t > 8 && loPisa(o, v)) || (o.vuelo.t > 20 && pesoDe(v) > 3 * pesoDe(o)));

// ---------- una vez por cuadro ----------
export function cuadro(T, dt, player) {
  const vs = T.vehicles;
  for (let i = vs.length - 1; i >= 0; i--) {
    const v = vs[i];
    if (v.suma && (v.suma.t -= dt) <= 0) v.suma = null;
    if (v.tumbo) { const q = v.tumbo; v.tumbo = null; if (!v.dock && !v.keep && !v.story && !v.boarding) recibe(T, v, q, player); }
    if (v.vuelo && !v.fis) {
      mueve(T, v, dt, player);
      // tirada en la calle no se queda para siempre
      if (v.vuelo.t > 45 && !v.own && v.vuelo.st === 'suelo' && Math.hypot(v.pos.x - player.pos.x, v.pos.z - player.pos.z) > 60) T.removeVehicle(v);
    } else if (v.brinca && !v.fis) brinco(v, dt);
  }
  if (T.despedidos) agentes(T, dt, player);
}

function recibe(T, v, q, player) {
  const razon = pesoDe(q.o) / pesoDe(v);
  if (!esLigera(v)) {
    // un carro chico contra un bus o un tráiler: se levanta un poco y se ladea
    if (razon >= 3 && q.dv > 8 && pesoDe(v) < 4500 && !v.fis && !v.brinca && !v.t.art) v.brinca = { y: 0, vy: Math.min(2.9, q.dv * 0.16), r: 0, p: 0, rr: azar(1) * Math.min(1.5, q.dv * 0.09), rp: azar(0.5), t: 0 };
    return;
  }
  if (v.vuelo && (v.vuelo.f > 0 || v.vuelo.st === 'aire')) return;
  if (v.fis) { // la que lleva el jugador: Rapier reparte un mismo golpe en varios cuadros, así que se van sumando
    q.dv += v.suma ? v.suma.dv : 0; v.suma = { dv: q.dv, t: 0.12 };
  }
  const vuela = q.dv >= 7 && razon >= 2.8;
  if (v.fis || player.vehicle === v) { // (sin Rapier, mientras carga, el jugador también va aquí)
    if (vuela && q.dv >= 8.5 && player.vehicle === v && esMoto(v.t)) { tumbaJugador(T, v, q, player); lanza(v, q, razon, true); }
    return;
  }
  // los topes de siempre entre el tráfico, en las esquinas sin semáforo, no riegan motos por la calle: ahí hace falta un choque de verdad
  if (v.driver === 'ai' && q.o.driver === 'ai' && q.dv < 9) return;
  if (!vuela && !(razon >= 1.2 ? q.dv >= (v.driver && q.o.driver !== 'player' ? 5 : 3.2) : q.dv >= 8)) return;
  if (v.driver) { gente(T, v, q, vuela); v.driver = null; v.ai = null; }
  lanza(v, q, razon, vuela);
}

function lanza(v, q, razon, vuela) {
  if (Object.hasOwn(v, 'drive') && !v.fis) delete v.drive; // la suelta Rapier (manejo.js)
  const ya = v.vuelo, M = medida(v), fuerza = cla(Math.log2(razon / 2) / 4, 0, 1), sp = Math.hypot(v.vel.x, v.vel.z);
  if (sp > 24) { v.vel.x *= 24 / sp; v.vel.z *= 24 / sp; }
  // cae hacia donde la empujaron; si fue de frente o por atrás, para cualquier lado
  const lado = -q.nx * Math.sin(v.heading) + q.nz * Math.cos(v.heading), de = Math.abs(lado) > 0.25 ? Math.sign(lado) : Math.random() < 0.5 ? -1 : 1;
  const u = v.vuelo = ya || { st: 'suelo', y: M.c, r: 0, p: 0, rr: 0, rp: 0, vy: 0, yr: 0, f: 0, t: 0 };
  u.t = 0; u.solida = false; u.de = de; u.M = M;
  if (vuela) {
    u.st = 'aire';
    u.vy = Math.min(6, 1.3 + q.dv * 0.17 * (0.45 + fuerza)) * (ya ? 0.6 : 1);
    u.rr = de * (2.2 + Math.min(4, q.dv * 0.16)); u.rp = azar(2.6) * (0.4 + fuerza); u.yr = azar(1) * Math.min(6, 1.5 + q.dv * 0.25);
    // el empujón la saca un poco hacia un lado, no siempre derecho
    const c = azar(0.22), x = v.vel.x, z = v.vel.z; v.vel.x = x - z * c; v.vel.z = z + x * c;
  } else { u.rr = de * 1.2; u.yr = azar(1.6); }
}

function mueve(T, v, dt, player) {
  const u = v.vuelo, M = u.M;
  u.t += dt;
  if (Object.hasOwn(v, 'drive')) { u.st = 'suelo'; u.solida = true; u.y = debajo(u, M); dibuja(v); return; } // la va empujando el carro del jugador
  const n = Math.max(1, Math.ceil((v.absSpeed * dt) / 0.4));
  if (v.absSpeed > 0.03) for (let i = 0; i < n; i++) v.integrate(dt / n);
  v.heading += u.yr * dt;
  if (u.st === 'aire') {
    u.vy -= G * dt; u.y += u.vy * dt; u.r += u.rr * dt; u.p += u.rp * dt;
    const E = debajo(u, M);
    if (u.y < E && u.vy < 0) {
      u.y = E;
      v.vel.x *= 0.72; v.vel.z *= 0.72; u.yr *= 0.6;
      if (u.vy < -3) { u.vy *= -0.3; u.rr *= 0.6; u.rp *= 0.3; v.bump(3.6 - u.vy, v.pos.x, v.pos.z, 0, 1); } // rebota
      else { u.st = 'suelo'; u.vy = 0; u.r = giro(u.r); u.p = giro(u.p); u.rp = 0; }
    }
  } else {
    // resbala hasta pararse, y termina de acostarse sobre el lado que le quedó más cerca
    const s = v.absSpeed, k = s > 0.05 ? Math.max(0, 1 - (6.2 * dt) / s) : 0;
    v.vel.x *= k; v.vel.z *= k; u.yr *= Math.exp(-dt * (s > 1 ? 1.6 : 6));
    const alReves = Math.abs(u.p) > PI / 2, pf = alReves ? Math.sign(u.p) * PI : 0;
    u.p += (pf - u.p) * Math.min(1, dt * 9);
    const sg = Math.abs(u.r) < 0.12 || Math.abs(u.r) > PI - 0.12 ? u.de : Math.sign(u.r), rf = sg * (alReves ? PI - M.lado : M.lado), d = rf - u.r;
    u.rr += Math.sign(d) * 11 * dt * (0.25 + Math.abs(Math.sin(u.r)));
    if (Math.sign(u.rr) !== Math.sign(d)) u.rr *= 0.5;
    if (Math.abs(u.rr * dt) >= Math.abs(d)) { u.r = rf; u.rr = 0; } else u.r += u.rr * dt;
    if (u.f > 0) u.f = Math.min(1, u.f + dt * 7);
    u.y = debajo(u, M);
  }
  let toca = false;
  for (const o of T.vehicles) {
    if (o === v || o.vuelo || Math.abs(o.y - v.y) > 2.5 || Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) > o.t.L / 2 + Math.max(3, alcance(o, 16))) continue;
    if (encuentra(T, v, u, o, o.pos.x, o.pos.z, o.heading, o.t.L / 2, player)) toca = true;
    for (const r of traseros(o)) {
      if (!Number.isFinite(r.h)) continue;
      const c = o.t.rearCircles || [-2, 1.4], m = (Math.max(...c) + Math.min(...c)) / 2;
      if (encuentra(T, v, u, o, r.x + Math.cos(r.h) * m, r.z + Math.sin(r.h) * m, r.h, (Math.max(...c) - Math.min(...c) + o.t.W) / 2, player)) toca = true;
    }
  }
  if (u.st === 'suelo' && !toca) u.solida = true;
  dibuja(v);
}

// v contra la caja de otro (hl: medio largo). Devuelve si la está tocando
function encuentra(T, v, u, o, x, z, h, hl, player) {
  const c = Math.cos(h), s = Math.sin(h), dx = v.pos.x - x, dz = v.pos.z - z, a = dx * c + dz * s, l = -dx * s + dz * c, hw = o.t.W / 2, m = 0.45;
  if (Math.abs(a) > hl + m || Math.abs(l) > hw + m) return false;
  if (u.st === 'aire') {
    // en el aire no atraviesa a lo que la golpeó: la lleva por delante. Por encima del capó de un carro bajo sí pasa
    if (u.y - 0.35 < (o.t.H || 1.5) && pesoDe(o) > 2 * pesoDe(v)) {
      const pa = hl + m - Math.abs(a), pl = hw + m - Math.abs(l), larga = pa < pl + 0.6, sg = Math.sign(larga ? a : l) || 1;
      const nx = (larga ? c : -s) * sg, nz = (larga ? s : c) * sg, pen = larga ? pa : pl;
      v.pos.x += nx * pen; v.pos.z += nz * pen;
      const falta = (o.vel.x - v.vel.x) * nx + (o.vel.z - v.vel.z) * nz + 0.4;
      if (falta > 0) { v.vel.x += nx * falta; v.vel.z += nz * falta; }
    }
    return true;
  }
  if (!u.f && Math.abs(a) < hl - 0.1 && Math.abs(l) < hw + 0.05 && o.absSpeed > 0.8 && loPisa(v, o)) aplastala(T, v, u, o, player);
  return true;
}

function aplastala(T, v, u, o, player) {
  u.f = 0.05; v.vel.x *= 0.3; v.vel.z *= 0.3; u.yr *= 0.3;
  v.damage = Math.min(v.tope || 1, Math.max(v.damage || 0, 0.8)); // el golpe de abajo termina de destrozarla (damage.js)
  v.bump(24, v.pos.x + azar(0.4), v.pos.z + azar(0.4), azar(1) || 0.1, azar(1) || 0.1, 24, 1);
  if (o === player.vehicle) { o.choque = Math.max(o.choque || 0, 9); o.brinco = 1; } // se oye y la cámara da un salto; no lo daña
}

function dibuja(v) {
  if (!v.mesh) return;
  v.sync();
  const u = v.vuelo, M = u.M, b = v.mesh.userData.body, cp = Math.cos(u.p), sp = Math.sin(u.p), cr = Math.cos(u.r), sr = Math.sin(u.r);
  b.rotation.set(u.r, 0, u.p + b.rotation.z);
  // gira sobre su centro, no sobre las llantas
  b.position.set(M.c * sp, u.y - M.c * cp * cr, -M.c * cp * sr);
  b.scale.set(1 + 0.05 * u.f, 1 + 0.04 * u.f, 1 - 0.55 * u.f); // acostada, su ancho queda hacia arriba: eso es lo que se aplasta
}

// otra vez de pie y entera: al subirse a ella, al arreglarla o al devolverla (damage.js, player.js)
export function levanta(v) {
  v.tumbo = null;
  if (!v.vuelo && !v.brinca) return;
  v.vuelo = null; v.brinca = null;
  const b = v.mesh && v.mesh.userData.body;
  if (b) { b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1); }
}

function brinco(v, dt) {
  const q = v.brinca;
  q.t += dt; q.vy -= G * dt; q.y = Math.min(0.6, q.y + q.vy * dt);
  if (q.y <= 0) { q.y = 0; q.vy = q.vy < -1.5 ? -q.vy * 0.25 : 0; const k = Math.exp(-dt * 9); q.r *= k; q.p *= k; q.rr *= k; q.rp *= k; }
  q.r = cla(q.r + q.rr * dt, -0.42, 0.42); q.p = cla(q.p + q.rp * dt, -0.2, 0.2);
  const listo = q.t > 0.3 && q.y === 0 && Math.abs(q.r) + Math.abs(q.p) < 0.01;
  if (listo) levanta(v);
  if (!v.mesh) return;
  v.sync();
  if (listo) return;
  const b = v.mesh.userData.body;
  b.position.y = q.y + (v.t.W / 2) * Math.abs(Math.sin(q.r)) + (v.t.L / 2) * Math.abs(Math.sin(q.p)) * 0.6; b.rotation.x += q.r; b.rotation.z += q.p;
}

// ---------- quien iba en ella ----------
// contra un bus sale empujado con la moto; contra un carro bajo sigue de largo por encima
function impulso(v, q, vuela) {
  const alto = (q.o.t.H || 1.5) > 1.9, ax = v.vel.x - q.nx * q.dv * 0.85, az = v.vel.z - q.nz * q.dv * 0.85, c = azar(1) < 0 ? -1 : 1, k = vuela ? 1 : 0.5;
  let x = alto ? v.vel.x * 0.85 : ax * 0.55 + v.vel.x * 0.25, z = alto ? v.vel.z * 0.85 : az * 0.55 + v.vel.z * 0.25;
  const s = Math.hypot(x, z) || 1, m = Math.min(1, 15 / s) * k, de = c * (2.2 + Math.random() * 1.8) * k;
  x = x * m - q.nz * de; z = z * m + q.nx * de;
  return { vx: x, vz: z, vy: vuela ? Math.min(5.4, 2.2 + q.dv * 0.12) : 1.2, h: 0.7 };
}
function gente(T, v, q, vuela) {
  if (T.sinGente) return; // probando un vehículo sin personas en la calle (prueba.js)
  if (Math.abs(v.lift || 0) > 1) return; // en un puente no hay vereda a la que volver
  const ud = v.mesh ? v.mesh.userData.body.userData : {}, n = v.par ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const w = impulso(v, q, vuela), x = v.pos.x - Math.cos(v.heading) * i * 0.6, z = v.pos.z - Math.sin(v.heading) * i * 0.6, rumbo = Math.atan2(-w.vz, -w.vx);
    if (v.driver === 'police') {
      if (!T.agente || !T.scene) continue;
      const mesh = T.agente(); T.scene.add(mesh);
      (T.despedidos ||= []).push({ mesh, pos: { x, z }, heading: rumbo, down: 6, w });
      continue;
    }
    const h = cualquiera(T, x, z, { guayabera: false });
    if (!h) continue;
    const id = MOTORIZADOS[ud.quien];
    if (id && T.p3d && !h.m3 && T.p3d.viste(h, id[0])) h.id3 = id[0];
    if (!T.adoptPed({ h, pos: { x, z }, speed: h.paso3 || 1.5, heading: rumbo })) { T.crowd.remove(h); continue; }
    const p = T.peds[T.peds.length - 1];
    if (p) { p.down = 6.5; p.lanza = w; p._pol = q.o.driver !== 'player'; } // (_pol: la policía solo te culpa si lo chocaste tú)
  }
}
const _p = { x: 0, z: 0, hit: false };
// cuerpo por el aire y resbalando; k: { vx, vz, vy, h }. Devuelve false cuando ya se detuvo
export function porElAire(k, pos, world, dt) {
  const s = Math.hypot(k.vx, k.vz), n = Math.max(1, Math.ceil((s * dt) / 0.3));
  for (let i = 0; i < n; i++) {
    pos.x += (k.vx * dt) / n; pos.z += (k.vz * dt) / n;
    world.collide(pos, 0.35, _p, true);
    if (_p.hit) { const l = Math.hypot(_p.x, _p.z) || 1, a = (k.vx * _p.x + k.vz * _p.z) / l; if (a < 0) { k.vx -= (_p.x / l) * a * 1.2; k.vz -= (_p.z / l) * a * 1.2; } }
  }
  if (k.h > 0 || k.vy > 0) { k.vy -= G * dt; k.h = Math.max(0, k.h + k.vy * dt); if (k.h === 0) { k.vx *= 0.6; k.vz *= 0.6; k.vy = 0; } return true; }
  const f = s > 0.1 ? Math.max(0, 1 - (8 * dt) / s) : 0;
  k.vx *= f; k.vz *= f;
  return f > 0;
}
// un peatón despedido (traffic.js updatePed): h.up es cuánto va encima del piso
export function vuelaPeaton(T, p, dt) {
  if (!porElAire(p.lanza, p.pos, T.world, dt)) { p.lanza = null; p.h.up = 0; return; }
  p.h.up = p.lanza.h;
}
// los policías despedidos: se levantan y se quedan por ahí hasta que uno se va
function agentes(T, dt, player) {
  const L = T.despedidos;
  for (let i = L.length - 1; i >= 0; i--) {
    const o = L[i], b = o.mesh.userData.body;
    if (o.w && !porElAire(o.w, o.pos, T.world, dt)) o.w = null;
    o.down -= dt;
    const y = heightAt(o.pos.x, o.pos.z) + (T.world.pisoY ? T.world.pisoY(o.pos.x, o.pos.z) : 0);
    b.rotation.z = o.down > 0 ? PI / 2 - 0.1 : 0;
    o.mesh.position.set(o.pos.x, y + (o.down > 0 ? 0.3 + (o.w ? o.w.h : 0) : 0), o.pos.z); o.mesh.rotation.y = -o.heading;
    if (o.down < -4 && Math.hypot(o.pos.x - player.pos.x, o.pos.z - player.pos.z) > 70) { T.scene.remove(o.mesh); L.splice(i, 1); }
  }
}

// el jugador, tumbado de su moto
function tumbaJugador(T, v, q, P) {
  const w = impulso(v, q, true);
  v.driver = null; P.vehicle = null; P.mesh.visible = true;
  P.standUp(true); P.cojera.choca(v, 99, true); P.cojera.baja(v);
  P.pos.x = v.pos.x; P.pos.z = v.pos.z; P.heading = Math.atan2(-w.vz, -w.vx); P.gy = null; P.lanza = w;
  if (v.t.onSync && v.mesh) v.t.onSync(v);
  if (T.fight) T.fight.tumba();
}
