// «Las Cafivas» (guion e ilustraciones de Oswaldo): lo que pasa en la calle entre una viñeta y otra. Lo llama
// missions.js; los pasos están en story.js.
//  · Afuera de SA: las cuatro Cafivas y los tres manes, con la multitud del juego (crowd.js).
//  · Qué tan difícil es todo (golpes que aguanta cada uno, cuánto pegan, cuánto corre la Tahoe): cafidif.js.
//  · Las que ya tienen su modelo 3D propio están en cafivas3d.js. Baby camina de un lado a otro con el celular y, al
//    llegar, te saluda; las demás conversan y, cuando te acercas, voltean y te saludan. Sweet no se pierde la pelea.
//  · Pelado Sambo también tiene su modelo 3D (pelado.js): es el cuerpo de su figura de la multitud, así que hace lo mismo
//    que ella en todas partes (conversa, pelea, cae, se queda al borde). Su amigo, el segundo rival, igual (amigo.js).
//  · Las dos peleas (fight.js, duelo): gente en círculo alrededor, barras de energía y música de combate. El
//    daño no se recupera: al amigo lo enfrentas con lo que te quedó de Pelado. Si te noquean, cualquiera de los dos, se
//    empieza otra vez desde Pelado, entero, en un momento y sin repetir las imágenes (así nadie se queda atascado con un
//    solo golpe de aguante).
//  · La salida: el carro arranca y a los pocos segundos aparece la Tahoe negra.
//  · La persecución: la Tahoe sigue el rastro que dejas (la misma calle, los mismos puentes), derecha. La pierdes
//    a st.gana metros. Si te quedas parado y te alcanza, la persecución vuelve a empezar desde ahí mismo.
//  · Mientras dura la misión el reloj va más lento, para que no amanezca a media farra.
import { Vehicle } from './actors.js';
import { heightAt } from './terrain.js';
import { edgesNear } from './graph.js';
import { randomLook } from './crowd.js';
import { vestirFiesta, fiestaOn } from './discoteca.js';
import { MANGA, BASTA, PAT } from './ropa.js';
import { ENCARGOS } from './story.js';
import { RIVAL, VIDA, TAHOE, velTahoe } from './cafidif.js';
import { makeBaby } from './cafivababy.js';
import { CAFIVAS3D } from './cafivas3d.js';
import { cargaPelado, cuerpoPelado } from './pelado.js';
import { cargaAmigo } from './amigo.js';
import { groundY, tickSuelo } from './suelo.js';
import { levanta } from './vuelo.js';
import { BPM } from './baile.js';

export const M = ENCARGOS.find((m) => m.id === 'cafivas');
const R = Math.random, PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angD = (a, b) => { let d = b - a; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; return d; };

// ---------- el lugar ----------
// El carril que baja hacia el sur frente al edificio Del Portal: ahí queda el carro y unos metros más adelante se arma
// la pelea (z crece hacia el sur; el oeste, hacia el edificio, es -x)
const CARRO = { x: 2036.0, z: -5768.6, h: PI / 2 + 0.07 };
const RUEDO = { x: 2035.2, z: -5756.5, r: 5.4 }; // centro y radio del círculo de gente
const NOMBRE = { pelado: 'Pelado Sambo', amigo: 'Amigo de Pelado' };
const COLOR = { pelado: '#ff5a4d', amigo: '#ff9a3d' };
const CUERPO = { pelado: cargaPelado, amigo: cargaAmigo }; // los que tienen su modelo 3D

// ---------- quiénes son (según las ilustraciones) ----------
const mujer = (o) => ({ kind: 'woman', skin: '#d9a27c', hair: '#1c1310', ...o });
const hombre = (o) => ({ kind: 'man', skin: '#c98f68', hair: '#15100d', ...o });
const vestido = (c) => ({ shirt: c, skirt: c, pants: c, hem: BASTA.NADA, sleeve: MANGA.SIN, pat: PAT.LISA, crop: 0, hairStyle: 'long' });
const GENTE = {
  baby: [mujer(), { ...vestido('#141416'), pat: PAT.TOP, crop: 1.235, shoe: '#111111', acc: null }],
  queen: [mujer(), { shirt: '#1f5fbf', pat: PAT.TOP, crop: 1.235, sleeve: MANGA.SIN, skirt: null, pants: '#17181c', hem: BASTA.LARGO, glasses: true, hairStyle: 'long', shoe: '#111111', acc: null }],
  diva: [mujer(), { ...vestido('#2350c0'), shoe: '#c9c9d2', acc: null }],
  sweet: [mujer(), { ...vestido('#a81e2c'), shoe: '#b89a80', acc: null }],
  pelado: [hombre(), { shirt: '#17171b', pants: '#1b1b20', sleeve: MANGA.TRES4, pat: PAT.LISA, hairStyle: 'short', beard: false, shoe: '#111111', sole: false, belly: 1, scale: 1.03 * 1.45, wide: 1 }],
  amigo: [hombre({ skin: '#d3a07c' }), { shirt: '#d3a07c', pants: '#23262d', sleeve: MANGA.LARGA, pat: PAT.LISA, hairStyle: 'short', beard: true, shoe: '#2b1c14', sole: false, belly: 1, scale: 1.03 * 1.45, wide: 1 }],
  amigo2: [hombre({ skin: '#c08a63' }), { shirt: '#f1efe9', pants: '#23262d', sleeve: MANGA.LARGA, pat: PAT.LISA, hairStyle: 'short', beard: true, shoe: '#111111', sole: false }],
};
export function vestirDe(id) {
  const [o, ropa] = GENTE[id], L = randomLook(R, o);
  vestirFiesta(L, R);
  Object.assign(L, ropa, { phone: true, dressed: true, fixed: {}, stoop: 0, propio: true }); // propio: un personaje, no se le cambia el cuerpo (peatones3d.js)
  return L;
}
// dónde espera cada quien, desde el punto de la misión: [dx, dz, gesto]. Las chicas en la vereda (baby delante, con espacio para caminar); los manes, más allá
const ESPERA = { baby: [0.15, 0, 'phone'], queen: [-1.75, 1.5, 'talk'], diva: [-2.2, 0.2, 'talk'], sweet: [-1.4, -1.2, 'talk'] };
const MANES = { pelado: [-0.56, -5.04, 'talk'], amigo: [-0.44, -7.13, 'talk'], amigo2: [0.55, -6.07, 'look'] }; // en la vereda, sin pisar la jardinera del edificio
const CHICAS = Object.keys(ESPERA);
// lo que baila cada una, por turnos de 16 pulsos de la misma música (null: conversa, camina o ve el celular). En ningún turno hay dos con el
// mismo paso, ni una empieza el que otra está terminando, y siempre queda alguna conversando. Los que abren los brazos van con Baby y Queen, que tienen lugar a los lados
export const TANDA = 16;
export const TURNOS = {
  baby: [null, 'palmas', 'vuelta', 'abierta', null, 'salsa', null, 'regueton'],
  queen: ['salsa', 'merengue', null, 'cumbia', 'arriba', null, 'abierta', null],
  diva: ['vuelta', null, 'salsa', null, 'palmas', 'cumbia', 'merengue', 'arriba'],
  sweet: ['cumbia', null, 'arriba', 'merengue', 'regueton', 'vuelta', null, 'palmas'],
};
export const leToca = (id, compas) => { const L = TURNOS[id], b = L && L[Math.floor(compas / TANDA) % L.length]; return b ? 'baile-' + b : null; };

export class Cafivas {
  constructor(mis) {
    this.mis = mis;
    this.g = new Map(); // las personas con nombre: id → { h (la figura de la multitud) o m (el modelo 3D), x, z, heading, act }
    this.ring = []; // la gente que mira: { h, a, x, z, heading, ph, act }
    this.men = {}; // los rivales, peatones de traffic.peds: { pelado, amigo }
    this.ruedo = false; // ¿está armado el círculo?
    this.rastro = null; // por dónde vas desde que sales: [{ x, z, y, el, s }]
    this.tahoe = null;
    this.t = 0;
    this.compas = 0; // el pulso de la música que bailan (baile.js), el mismo para todas
    this.cerca = null; // 'espera' | 'pelea' | 'despues' | 'casa'
    this.crowd = null;
  }
  get traffic() { return this.mis.traffic; }
  get world() { return this.mis.world; }
  get player() { return this.mis.player; }
  get a() { const a = this.mis.active; return a && a.m === M ? a : null; }
  get paso_() { const a = this.a; return a ? M.steps[a.i] : null; }
  libre(x, z, m = 0.35) { return !(this.world.blocked && this.world.blocked(x, z, m)); }
  y(x, z) { return heightAt(x, z) + (this.world.pisoY ? this.world.pisoY(x, z) : 0); }

  // ------------------------------------------------------------------ gente
  // si no cabe nadie más, se va el peatón más lejano
  cabe() {
    const T = this.traffic;
    if (!T.crowd.full) return true;
    const P = this.player.pos;
    let far = -1, fd = 25;
    T.peds.forEach((p, i) => { if (p.story || p.dog) return; const d = Math.hypot(p.pos.x - P.x, p.pos.z - P.z); if (d > fd) { fd = d; far = i; } });
    if (far < 0) return false;
    T.crowd.remove(T.peds[far].h); T.peds.splice(far, 1);
    return true;
  }
  pon(id, x, z, heading, act) {
    let o = this.g.get(id);
    if (!o) {
      const d = CAFIVAS3D[id] ? CAFIVAS3D[id].carga() : null, h = !d && this.cabe() ? this.traffic.crowd.add(vestirDe(id)) : null;
      if (!h && !d) return null;
      o = { h, id };
      if (d) this.en3d(o, d);
      this.viste(h, id);
      this.g.set(id, o);
    }
    Object.assign(o, { x, z, heading, act, va: null }); if (o.h) o.h.act = act;
    return o;
  }
  // el modelo 3D de Pelado o de su amigo, apenas esté bajado, en lugar de su figura
  viste(h, id) {
    if (!CUERPO[id] || !h || h.m3 || h.i < 0) return;
    const d = CUERPO[id](), T = this.traffic;
    if (d) h.m3 = cuerpoPelado(d, T.scene, { sombra: T.crowd.body.castShadow });
  }
  quita(id) { const o = this.g.get(id); if (!o) return; if (o.h) this.traffic.crowd.remove(o.h); if (o.m) o.m.userData.quita(); this.g.delete(id); }
  // de la figura de la multitud a su modelo 3D
  en3d(o, d) {
    if (o.h) this.traffic.crowd.remove(o.h);
    o.h = null; o.m = makeBaby(d, { sombra: this.traffic.crowd.body.castShadow, mirada: CAFIVAS3D[o.id].mirada });
    this.traffic.scene.add(o.m);
  }
  // Cafiva Baby: mientras llegas camina de un lado a otro viendo el celular; cuando te ve, se para, voltea y te saluda.
  // Las demás conversan entre ellas; ya cerca, voltean, te saludan un momento y siguen de pie mirándote
  posa3d(o, dt) {
    const P = this.player.pos, d = Math.hypot(P.x - o.x, P.z - o.z), u = o.m.userData;
    let act = o.act, mira = d < 14 ? P : null, quiere = o.heading;
    // bailan mientras esperan afuera de SA y al llegar a la casa; para saludarte, primero terminan el paso
    const suelta = !(u.S.ge.w > 0); let baile = this.cerca === 'espera' || this.cerca === 'casa' ? leToca(o.id, this.compas) : null;
    if (this.cerca === 'espera' && o.id !== 'baby') {
      const V = o.va || (o.va = { saludo: 3.2, tarda: 0.6 + R() * 1.4 });
      if (d > 34) { V.saludo = 3.2; V.tarda = 0.6 + R() * 1.4; }
      if (d < 13) {
        if (V.saludo > 0) baile = null;
        if ((V.tarda -= dt) < 0) { quiere = Math.atan2(P.z - o.z, P.x - o.x); if (V.saludo > 0 && suelta) { V.saludo -= dt; act = 'saluda'; } }
      }
    } else if (this.cerca === 'espera') {
      const V = o.va || (o.va = this.paseo(o));
      if (d > 34) V.saludo = 4;
      if (d < 20) {
        quiere = Math.atan2(P.z - o.z, P.x - o.x);
        if (V.saludo > 0) { baile = null; if (suelta) { V.saludo -= dt; act = 'saluda'; } }
      } else if (baile || !suelta) { quiere = 0; act = 'text'; } // baila donde esté, con el celular guardado
      else if ((V.pausa -= dt) > 0) quiere = 0;
      else {
        const fin = V.lado > 0 ? V.b : V.a, dz = fin - o.z;
        quiere = V.lado * PI / 2;
        if (V.b - V.a < 0.8 || dz * V.lado <= 0.02) { V.lado *= -1; V.pausa = 3 + R() * 4; }
        else if (Math.abs(angD(o.heading, quiere)) < 0.5) o.z += V.lado * Math.min(Math.abs(dz), dt * 0.95);
        act = 'text';
      }
    }
    if (o.id === 'sweet' && this.cerca === 'pelea') mira = RUEDO; // en la pelea no les quita los ojos a los que pelean
    // (bailando voltea despacio, con los pasos)
    { const g = angD(o.heading, quiere); o.heading += suelta ? g * Math.min(1, dt * 4.5) : clamp(g, -dt, dt); }
    if (baile && suelta && Math.abs(angD(o.heading, quiere)) > 0.35) baile = null; // primero da la cara
    u.gesto = baile; u.compas = this.compas;
    // sobre la vereda dibujada (con su bordillo) cuando estás cerca; de lejos, sobre el terreno
    if (d < 60) tickSuelo(o.x, o.z);
    o.m.position.set(o.x, Math.max(this.y(o.x, o.z), groundY(o.x, o.z)), o.z);
    o.m.rotation.y = -o.heading;
    u.posa(dt, { act, mira });
  }
  // hasta dónde puede caminar por la vereda, hacia el norte y hacia el sur
  paseo(o) {
    const hasta = (s) => { let z = 0; while (z < 1.9 && this.libre(o.x, o.z + s * (z + 0.5), 0.35)) z += 0.2; return o.z + s * z; };
    return { a: hasta(-1), b: hasta(1), lado: 1, pausa: 1.5, saludo: 4 };
  }
  // el lugar libre más cercano a (x, z), hasta 4 m
  hueco(x, z, m = 0.35) {
    if (this.libre(x, z, m)) return { x, z };
    for (let r = 0.6; r <= 4; r += 0.6) for (let k = 0; k < 10; k++) { const a = (k / 10) * 2 * PI, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (this.libre(X, Z, m)) return { x: X, z: Z }; }
    return null;
  }
  // las chicas (y los manes, ya en la misión) afuera de SA
  esperando(conManes) {
    const pl = this.mis.places.sa;
    if (!pl) return;
    for (const [L, si] of [[ESPERA, true], [MANES, conManes]]) for (const [id, [dx, dz, act]] of Object.entries(L)) {
      if (!si) { this.quita(id); continue; }
      if (this.g.has(id)) continue;
      const q = this.hueco(pl.x + dx, pl.z + dz);
      if (!q) continue;
      const cx = L === ESPERA ? pl.x - 1.3 : pl.x - 0.2, cz = L === ESPERA ? pl.z + 0.1 : pl.z - 6.1;
      this.pon(id, q.x, q.z, id === 'baby' ? 0 : Math.atan2(cz - q.z, cx - q.x), act);
    }
    this.cerca = 'espera';
  }
  limpia() {
    for (const id of [...this.g.keys()]) this.quita(id);
    for (const p of this.ring) this.traffic.crowd.remove(p.h);
    this.ring.length = 0;
    for (const k of Object.keys(this.men)) this.quitaMan(k);
    this.ruedo = false; this.cerca = null;
  }
  quitaMan(k) {
    const p = this.men[k], T = this.traffic;
    delete this.men[k];
    const i = p ? T.peds.indexOf(p) : -1;
    if (i < 0) return;
    T.crowd.remove(p.h); T.peds.splice(i, 1);
  }

  // un rival: un peatón de la calle que manda la pelea (fight.js)
  man(k, x, z, heading) {
    this.quita(k); this.quitaMan(k);
    let e = null, bd = Infinity;
    for (const c of edgesNear(x, z, 60)) { const d = Math.hypot((c.a.x + c.b.x) / 2 - x, (c.a.z + c.b.z) / 2 - z); if (d < bd) { bd = d; e = c; } }
    const h = e && this.cabe() ? this.traffic.crowd.add(vestirDe(k)) : null;
    if (!h) return null;
    this.viste(h, k);
    const p = { from: e.a, to: e.b, edge: e, side: e.w / 2 + 1.5, speed: 1.4, h, pos: { x, z }, heading, down: 0, flee: 0, swing: 0, bob: 0, story: true };
    this.traffic.peds.push(p);
    return (this.men[k] = p);
  }

  // ------------------------------------------------------------------ el círculo
  armaRuedo() {
    const T = this.traffic, C = RUEDO, touch = this.mis.touch();
    if (!this.ruedo) {
      this.ruedo = true;
      // la calle queda para la pelea: se van los que pasaban por ahí
      for (let i = T.peds.length - 1; i >= 0; i--) { const p = T.peds[i]; if (!p.story && Math.hypot(p.pos.x - C.x, p.pos.z - C.z) < 9) { T.crowd.remove(p.h); T.peds.splice(i, 1); } }
      for (const v of [...T.vehicles]) if (v.driver === 'ai' && !v.keep && !v.story && !v.own && !v.metro && Math.hypot(v.pos.x - C.x, v.pos.z - C.z) < 45) T.removeVehicle(v);
      const n = touch ? 13 : 18;
      for (let i = 0; i < n; i++) {
        if (!this.cabe()) break;
        const L = vestirFiesta(randomLook(R, { kind: R() < 0.5 ? 'woman' : 'man' })), h = T.crowd.add(L);
        if (!h) break;
        const graba = R() < 0.35;
        h.act = graba ? 'text' : R() < 0.5 ? 'talk' : 'look';
        this.ring.push({ h, a: (i / n) * 2 * PI + (R() - 0.5) * 0.16, dr: R() * 0.9, ph: R() * 6, salta: !graba && R() < 0.6 });
      }
    }
    for (const p of this.ring) {
      // si ahí hay una pared, un poco más adentro
      let r = C.r + p.dr;
      while (r > 3.9 && !this.libre(C.x + Math.cos(p.a) * r, C.z + Math.sin(p.a) * r, 0.3)) r -= 0.35;
      p.x = C.x + Math.cos(p.a) * r; p.z = C.z + Math.sin(p.a) * r; p.heading = p.a + PI;
    }
    // Sweet y el otro amigo miran desde el borde (hacia la vereda)
    this.pon('sweet', C.x - 4.1, C.z - 2.6, 0.5, 'look');
    this.cerca = 'pelea';
  }
  // la calle libre para el carro: la gente a las veredas y los noqueados sentados al borde
  abreCalle() {
    const C = RUEDO;
    for (let i = this.ring.length - 1; i >= 0; i--) {
      const p = this.ring[i], lado = Math.cos(p.a) < 0 ? -1 : 1;
      let q = null; // detrás de los noqueados y sin amontonarse
      for (let n = 0; n < 6 && !q; n++) {
        const dz = (R() - 0.5) * 15, tras = lado < 0 && Math.abs(dz - 0.5) < 3.3 ? 1.1 : 0;
        q = this.hueco(C.x + lado * (5.6 + tras + R() * 1.6), C.z + dz);
        if (q && n < 5 && this.ring.some((o, j) => j > i && Math.hypot(o.x - q.x, o.z - q.z) < 0.9)) q = null;
      }
      if (!q || Math.abs(q.x - C.x) < 4.7) { this.traffic.crowd.remove(p.h); this.ring.splice(i, 1); continue; }
      p.x = q.x; p.z = q.z; p.salta = false; p.heading = Math.atan2(CARRO.z - q.z, CARRO.x - q.x);
    }
    let k = 0;
    for (const id of ['pelado', 'amigo']) {
      const p = this.men[id];
      if (!p) continue;
      const q = this.hueco(C.x - 5.2, C.z - 1 + k++ * 3);
      if (q) { p.pos.x = q.x; p.pos.z = q.z; p.heading = -PI / 2; }
      if (p.fi) { p.fi.face = null; p.fi.vx = p.fi.vz = 0; }
    }
    const q = this.hueco(C.x - 6.7, C.z + 0.6);
    if (q) this.pon('amigo2', q.x, q.z, Math.atan2(CARRO.z - q.z, CARRO.x - q.x), 'talk');
    for (const id of CHICAS) this.quita(id);
    this.cerca = 'despues';
  }
  posa(dt) {
    const cr = this.traffic.crowd;
    this.t += dt; this.compas += (dt * BPM) / 60;
    const P = this.player.pos;
    for (const k in this.men) this.viste(this.men[k].h, k);
    for (const o of this.g.values()) {
      const c3 = CAFIVAS3D[o.id];
      if (c3) { if (!o.m) { const d = c3.carga(); if (d) this.en3d(o, d); } if (o.m) { this.posa3d(o, dt); continue; } }
      this.viste(o.h, o.id);
      // te miran al acercarte
      if (this.cerca === 'espera' && o.id === 'baby' && Math.hypot(P.x - o.x, P.z - o.z) < 40) o.heading += angD(o.heading, Math.atan2(P.z - o.z, P.x - o.x)) * Math.min(1, dt * 4);
      cr.pose(o.h, o.x, this.y(o.x, o.z), o.z, o.heading);
    }
    for (const p of this.ring) {
      const up = p.salta && this.cerca === 'pelea' ? Math.max(0, Math.sin(this.t * 7 + p.ph)) * 0.16 : 0;
      p.h.up = up;
      cr.pose(p.h, p.x, this.y(p.x, p.z), p.z, p.heading);
    }
  }

  // ------------------------------------------------------------------ el jugador y su carro
  // un carro quieto en (x, z)
  para(v, x, z, h) {
    levanta(v);
    v.pos.x = x; v.pos.z = z; v.heading = h;
    v.vel.x = v.vel.z = 0; v.yawRate = 0; v.sliding = false; v.accel = 0; v.impact = 0; v.hit = null; v.el = null; v.lift = 0;
    v.sync();
  }
  baja(x, z, heading) {
    const P = this.player, v = P.vehicle;
    if (v) { v.driver = null; P.vehicle = null; }
    P.entering = null; P.mesh.visible = true;
    P.standUp();
    P.pos.x = x; P.pos.z = z; P.heading = heading; P.speed = 0;
    if (P.sync) P.sync();
  }
  sube(v) {
    const P = this.player;
    if (P.vehicle && P.vehicle !== v) P.vehicle.driver = null;
    P.fightLayer().cut();
    P.noCar = false; P.entering = null;
    v.driver = 'player'; P.vehicle = v; P.mesh.visible = false;
    P.pos.x = v.pos.x; P.pos.z = v.pos.z; P.heading = v.heading; P.speed = 0;
  }
  // el carro quedó destrozado, se quemó o ya no está: uno en buen estado, contigo adentro
  arregla() {
    const a = this.a, c = this.mis.fixCar ? this.mis.fixCar(a.veh) : a.veh;
    if (!c) return false;
    a.veh = c;
    this.sube(c);
    return true;
  }

  // ------------------------------------------------------------------ entre paso y paso
  empieza() {
    this.vuelta = 0;
    for (const k in CUERPO) CUERPO[k](); // se van bajando para cuando llegues
    const dn = this.mis.daynight;
    // al reintentar desde SA de día: otra vez es la 01:30
    if (dn && !fiestaOn(dn.hour)) { dn.hour = M.salto.hora; dn.apply(); }
  }
  // justo antes de abrir una viñeta: lo que se va a ver al cerrarla se acomoda debajo de la imagen
  antes(st) {
    const a = this.a, n = st.n[0], C = RUEDO, P = this.player;
    if (this.mis.musica) this.mis.musica.pon(null);
    if (P.vehicle) P.vehicle.vel.x = P.vehicle.vel.z = 0;
    if (n === 1) { // te bajas y empieza la bronca
      if (a.veh) { this.para(a.veh, CARRO.x, CARRO.z, CARRO.h); a.veh.driver = null; }
      this.armaRuedo();
      this.pon('amigo2', C.x - 3.9, C.z + 2.6, -0.5, 'talk');
      this.pon('amigo', C.x - 4.6, C.z + 0.6, 0, 'look');
      this.baja(C.x, C.z - 1.9, PI / 2);
      this.man('pelado', C.x, C.z + 1.9, -PI / 2);
    } else if (n === 4) { // Pelado queda tirado al borde y entra el amigo
      this.armaRuedo();
      const p = this.men.pelado;
      if (p) { p.pos.x = C.x + 3.6; p.pos.z = C.z + 1.8; if (p.fi) { p.fi.vx = p.fi.vz = 0; p.fi.face = null; } }
      this.baja(C.x, C.z - 1.9, PI / 2);
      this.man('amigo', C.x, C.z + 1.9, -PI / 2);
    } else if (n === 5) { // Sweet se sube y arrancas
      if (this.mis.fight) this.mis.fight.endDuel();
      P.noCar = false;
      this.abreCalle();
      const v = a.veh && !a.veh.dead && this.mis.alive(a.veh) ? a.veh : null;
      if (v) { this.para(v, CARRO.x, CARRO.z, CARRO.h); this.sube(v); if (v.fuel !== undefined) v.fuel = Math.max(v.fuel, 0.8); }
      else if (this.arregla()) this.para(a.veh, CARRO.x, CARRO.z, CARRO.h);
      a.abordo = true;
      this.rastro = null;
    } else if (n === 6) this.sacaTahoe();
    else if (n === 7) this.guardaTahoe();
    else if (n === 8) { a.abordo = false; this.casa(); }
    this.barras(null);
  }
  despues() { if (this.player) this.player.speed = 0; }
  // empieza un paso de los que se juegan
  paso(st) {
    if (st.type === 'pelea') this.pelea(st.rival);
    if (st.type === 'huida') this.mis.active.target = this.tahoe;
  }

  // ------------------------------------------------------------------ las peleas
  pelea(rival) {
    const F = this.mis.fight, C = RUEDO, P = this.player, a = this.mis.active, s = a.st;
    // a.vida: con cuánto empiezas esta pelea. Contra Pelado, entero; contra el amigo, con lo que te dejó Pelado
    if (rival === 'pelado' || !(a.vida > 0)) a.vida = VIDA;
    this.armaRuedo();
    let p = this.men[rival];
    if (!p || !this.traffic.peds.includes(p)) p = this.man(rival, C.x, C.z + 1.9, -PI / 2);
    this.baja(C.x, C.z - 1.9, PI / 2);
    P.noCar = true;
    s.fin = 0; s.perdio = 0;
    if (!p) return; // sin lugar para nadie: se intenta otra vez en el próximo cuadro
    p.pos.x = C.x; p.pos.z = C.z + 1.9; p.heading = -PI / 2; p.down = 0;
    F.startDuel(p, {
      ...RIVAL[rival],
      vida: a.vida, vidaMax: VIDA,
      onKO: () => { s.fin = 1.7; a.vida = F.pl.hp; },
      onLose: () => {
        s.perdio = 3.4;
        if (this.mis.hud) this.mis.hud.toast(`<b>💬 Te noqueó ${NOMBRE[rival]}</b>${rival === 'pelado' ? 'La pelea vuelve a empezar en un momento.' : 'Vuelves a empezar desde Pelado Sambo, con toda tu resistencia.'} Cúbrete y pega cuando baje los puños.`, 5);
      },
    });
  }
  // te noqueó el amigo: otra vez desde Pelado, los tres como al comienzo
  desdePelado() {
    const a = this.a, C = RUEDO;
    this.quitaMan('amigo');
    this.pon('amigo', C.x - 4.6, C.z + 0.6, 0, 'look');
    this.man('pelado', C.x, C.z + 1.9, -PI / 2);
    a.otra = true;
    a.i = M.steps.findIndex((q) => q.type === 'pelea') - 1;
    this.mis.nextStep();
  }
  // noqueaste al rival: lo que sigue. Si ya viste salir al amigo (imagen 4), no se repite
  sigue() {
    const a = this.a, q = M.steps[a.i + 1];
    if (a.otra && q.type === 'vinetas' && q.n[0] === 4) { this.antes(q); a.i++; }
    this.mis.nextStep();
  }
  // nadie sale del círculo
  dentro(pos, r) {
    const C = RUEDO, dx = pos.x - C.x, dz = pos.z - C.z, d = Math.hypot(dx, dz);
    if (d > r) { pos.x = C.x + (dx / d) * r; pos.z = C.z + (dz / d) * r; }
  }
  // los carros que llegan se quedan esperando
  detiene() {
    for (const v of this.traffic.vehicles) {
      if (v.driver !== 'ai' || v.metro || v.story) continue;
      const d = Math.hypot(v.pos.x - RUEDO.x, v.pos.z - RUEDO.z);
      if (d < 38 && d > 6) { v.vel.x = v.vel.z = 0; if (v.ai) { v.ai.speed = 0; v.ai.stuck = 0; } }
    }
    for (const p of this.traffic.peds) if (!p.story && !(p.scare > 0) && Math.hypot(p.pos.x - RUEDO.x, p.pos.z - RUEDO.z) < 9 && this.mis.fight) this.mis.fight.scare(p, 3);
  }

  // ------------------------------------------------------------------ cada cuadro de un paso
  // true: el paso lo lleva esto; false: que siga missions.js
  step(st, s, dt, player) {
    const a = this.a;
    if (st.type === 'pelea') {
      const F = this.mis.fight, D = F.duel, p = this.men[st.rival];
      this.dentro(player.pos, 4.1);
      this.detiene();
      if (!D || !p || !this.traffic.peds.includes(p)) { this.pelea(st.rival); return true; }
      if (player.vehicle) this.baja(RUEDO.x, RUEDO.z - 1.9, PI / 2);
      this.dentro(p.pos, D.over ? 4.4 : 3.7);
      // si algo lo tumbó o lo sacó de la pelea, vuelve a ponerse en guardia
      if (!D.over && p.down <= 0 && !(p.fi && p.fi.st)) { const fi = F.fiOf(p); Object.assign(fi, { st: 'fight', move: null, atkT: 1 }); fi.lay.play('ready', { fade: 0.2 }); }
      if (s.fin > 0 && (s.fin -= dt) <= 0) { this.barras(null); this.sigue(); return true; }
      if (s.perdio > 0 && (s.perdio -= dt) <= 0) { if (st.rival === 'pelado') this.pelea(st.rival); else this.desdePelado(); }
      return true;
    }
    if (st.type === 'espera') {
      // a punto de llegar el mensaje: suena y vibra el teléfono
      if (!s.vibro && s.t > st.secs - 1) {
        s.vibro = true;
        if (this.mis.phone) this.mis.phone.ping();
        try { if (navigator.vibrate) navigator.vibrate([120, 80, 120]); } catch { /* sin vibración */ }
      }
      if (s.t >= st.secs) this.mis.nextStep();
      return true;
    }
    if (st.type !== 'maneja' && st.type !== 'huida' && st.type !== 'deliver') return false;

    // ---- con las Cafivas a bordo
    if (a.veh && (a.veh.dead || a.veh.burnt || !this.mis.alive(a.veh))) {
      s.roto = (s.roto || 0) + dt;
      if (s.roto < 1.6) return true;
      s.roto = 0;
      if (this.arregla()) {
        if (this.mis.hud) this.mis.hud.toast(st.type === 'huida' ? '<b>💬 Misión fallida</b>El carro quedó destrozado. Va de nuevo: arranca y déjalos atrás.' : '<b>💬 El carro quedó destrozado</b>Ya está arreglado: sigue manejando.', 5);
        if (st.type === 'huida') this.otraVez(s); else this.rastro = null;
      }
      return true;
    }
    if (st.type === 'deliver') return false;
    this.marca(player);
    if (st.type === 'maneja') {
      const f = this.rastro[this.rastro.length - 1];
      if (player.vehicle === a.veh && s.t > 5 && f.s > 40) this.mis.nextStep();
      return player.vehicle === a.veh; // fuera del carro, missions.js pone la flecha de vuelta
    }
    this.huida(st, s, dt, player);
    return player.vehicle === a.veh || this.paso_ !== st;
  }

  // ------------------------------------------------------------------ la persecución
  // el rastro: un punto cada 4 m, con la altura y la vía elevada por la que ibas
  marca(player) {
    const v = this.a.veh;
    if (!v) return;
    const T = this.rastro || (this.rastro = [{ x: v.pos.x, z: v.pos.z, y: v.y, el: v.el, s: 0 }]);
    const u = T[T.length - 1], d = Math.hypot(v.pos.x - u.x, v.pos.z - u.z);
    if (d < 4) return;
    T.push({ x: v.pos.x, z: v.pos.z, y: v.y, el: v.el, s: u.s + d });
    if (T.length > 900) T.splice(0, 200);
  }
  // cuánto rastro hay hasta donde vas ahora
  punta() { const v = this.a.veh, u = this.rastro[this.rastro.length - 1]; return u.s + Math.hypot(v.pos.x - u.x, v.pos.z - u.z); }
  // el punto del rastro a s metros
  en(s) {
    const T = this.rastro, v = this.a.veh;
    let i = 0, j = T.length - 1;
    if (s >= T[j].s) { const u = T[j], e = this.punta() - u.s, f = e > 0.01 ? clamp((s - u.s) / e, 0, 1) : 0; return { x: u.x + (v.pos.x - u.x) * f, z: u.z + (v.pos.z - u.z) * f, y: u.y + (v.y - u.y) * f, el: v.el }; }
    if (s <= T[0].s) return T[0];
    while (j - i > 1) { const k = (i + j) >> 1; if (T[k].s <= s) i = k; else j = k; }
    const a = T[i], b = T[j], f = (s - a.s) / (b.s - a.s || 1);
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f, el: f < 0.5 ? a.el : b.el };
  }
  // sale atras metros más atrás, en un lugar del rastro donde no haya otro carro (un patrullero de un retén, uno
  // parqueado o un bus no se pueden quitar: encima de ellos quedaba destrozada apenas salía). Si todavía no hay
  // rastro para que salga detrás de ti, o está todo ocupado, no sale: huida() lo vuelve a intentar mientras avanzas
  sacaTahoe(atras = TAHOE.atras, tt = 0) {
    this.guardaTahoe();
    if (!this.rastro) this.marca(this.player);
    const s0 = this.rastro[0].s, fin = this.punta();
    if (fin - s0 < 30) return;
    const quita = (o) => o.driver === 'ai' && !o.keep && !o.story && !o.metro;
    // cuánto le sobra, puesta en x del rastro, hasta los carros que no se quitan (los círculos con que chocan, traffic.js)
    const aire = (x) => {
      const q = this.en(x), p = this.en(x + 3), h = Math.atan2(p.z - q.z, p.x - q.x), c = Math.cos(h), n = Math.sin(h);
      let m = 50;
      for (const o of this.traffic.vehicles) {
        if (quita(o) || Math.hypot(o.pos.x - q.x, o.pos.z - q.z) > 25) continue;
        const oc = Math.cos(o.heading), on = Math.sin(o.heading);
        for (const k of o.circles) for (const l of [-1.7, 0, 1.7]) m = Math.min(m, Math.hypot(o.pos.x + oc * k - q.x - c * l, o.pos.z + on * k - q.z - n * l) - o.r - 1.1);
      }
      return m;
    };
    let s = Math.max(s0, fin - atras), mejor = -1e9;
    for (const d of [0, 4, -4, 8, -8, 12, 16, 20, 26, 32, 40, 50]) {
      const x = fin - atras - d;
      if (x < s0 || fin - x < 24) continue;
      const m = aire(x);
      if (m > mejor) { mejor = m; s = x; }
      if (m > 0.4) break;
    }
    if (mejor < 0) return;
    const q = this.en(s), q2 = this.en(s + 3);
    for (const o of [...this.traffic.vehicles]) if (quita(o) && Math.hypot(o.pos.x - q.x, o.pos.z - q.z) < 12) this.traffic.removeVehicle(o);
    const v = new Vehicle(this.world, 'mis_tahoe', q.x, q.z, Math.atan2(q2.z - q.z, q2.x - q.x) || CARRO.h);
    v.y = q.y; v.el = q.el || null;
    v.driver = 'ai'; v.keep = v.story = true;
    v.tope = 0.5; // se abolla, pero ningún choque la deja sin motor (damage.js): te sigue hasta que la pierdas
    let e = null, bd = Infinity;
    for (const c of edgesNear(q.x, q.z, 60)) { const d = Math.hypot((c.a.x + c.b.x) / 2 - q.x, (c.a.z + c.b.z) / 2 - q.z); if (c.drive && d < bd) { bd = d; e = c; } }
    v.ai = { from: e ? e.a : null, to: e ? e.b : null, edge: e, lane: 0, speed: 0, stuck: 0 };
    v.rs = s; v.lado = 0; v.vs = 11; v.tt = tt; v.dx = v.dz = 0;
    v.pilot = (c, dt) => this.pilota(c, dt);
    this.traffic.addVehicle(v);
    this.tahoe = v;
  }
  guardaTahoe() {
    const v = this.tahoe;
    this.tahoe = null;
    if (this.mis.active) this.mis.active.target = null;
    if (v && this.traffic.vehicles.includes(v)) this.traffic.removeVehicle(v);
  }
  // la Tahoe va por tu mismo rastro, derecha
  pilota(v, dt) {
    const a = this.a;
    if (!a || !this.rastro || !a.veh) return true;
    v.ai.stuck = 0; v.tt += dt;
    const fin = this.punta(), gap = fin - v.rs, ps = a.veh.absSpeed;
    // si diste la vuelta y pasas cerca, corta camino hacia la parte más nueva del rastro
    if ((v.corta = (v.corta || 0) - dt) <= 0) {
      v.corta = 0.5;
      const T = this.rastro;
      for (let i = T.length - 1; i >= 0 && T[i].s > v.rs + 35; i--) if (Math.hypot(T[i].x - v.pos.x, T[i].z - v.pos.z) < 11 && Math.abs(T[i].y - v.y) < 2) { v.dx += v.pos.x - v.dx - T[i].x; v.dz += v.pos.z - v.dz - T[i].z; v.rs = T[i].s; break; }
    }
    v.vs = velTahoe(v, gap, ps, dt);
    // si estás encerrado y le das reversa, retrocede contigo hasta dejarte lugar para salir
    const re = a.veh.speed;
    if (re < -0.4 && Math.hypot(v.pos.x - a.veh.pos.x, v.pos.z - a.veh.pos.z) < 16) v.vs = Math.max(-7, re - 2.5);
    const rs0 = v.rs;
    v.rs = Math.min(fin - 6.6, v.rs + v.vs * dt);
    if (v.rs < this.rastro[0].s) v.rs = this.rastro[0].s;
    const q = this.en(v.rs), q2 = this.en(v.rs + 5), q0 = this.en(v.rs - 2);
    const h = Math.hypot(q2.x - q0.x, q2.z - q0.z) > 0.6 ? Math.atan2(q2.z - q0.z, q2.x - q0.x) : v.heading;
    const nx = -Math.sin(h), nz = Math.cos(h);
    // solo se abre para no llevarse al carro que tiene delante, y nada más lo justo para pasar a su lado
    let lado = 0, cerca = 6 + Math.max(14, v.vs);
    for (const o of this.traffic.vehicles) {
      if (o === v || o === a.veh) continue;
      const ox = o.pos.x - q.x, oz = o.pos.z - q.z, al = ox * Math.cos(h) + oz * Math.sin(h);
      if (al < -5 || al > cerca) continue;
      const p = al > 6 ? this.en(v.rs + al) : q; // por dónde va a pasar a esa altura (en una curva no es de frente)
      const la = (o.pos.x - p.x) * nx + (o.pos.z - p.z) * nz, pasa = (v.t.W + o.t.W) / 2 + 0.5;
      if (Math.abs(la) < pasa) { cerca = al; lado = la > 0 ? la - pasa : la + pasa; }
    }
    if (q.el || !this.libre(q.x + nx * lado, q.z + nz * lado, 1.1)) lado *= q.el ? 0.4 : 0;
    v.lado += (lado - v.lado) * Math.min(1, dt * 2.4);
    const k = Math.exp(-dt * 2.2); v.dx *= k; v.dz *= k; // lo que le falta para volver al rastro tras cortar camino
    const x = q.x + nx * v.lado + v.dx, z = q.z + nz * v.lado + v.dz;
    const mx = x - v.pos.x, mz = z - v.pos.z, mv = Math.hypot(mx, mz);
    if (mv > 0.02) v.heading += angD(v.heading, Math.atan2(mz, mx)) * Math.min(1, dt * 7);
    v.pos.x = x; v.pos.z = z;
    // su velocidad es la que lleva por el rastro: si se la saca de cuánto se movió, el empujón de otro carro cuenta como
    // si fuera a 100 km/h y cada roce termina en un choque que la destroza
    const vr = dt > 0 ? clamp((v.rs - rs0) / dt, Math.min(0, v.vs), Math.max(0, v.vs)) : 0;
    v.vel.x = Math.cos(h) * vr; v.vel.z = Math.sin(h) * vr;
    if (Math.abs(q.y - v.y) > 0.6) { v.y = q.y; v.el = q.el || null; }
    v.sync();
    return true;
  }
  huida(st, s, dt, player) {
    const a = this.a, v = this.tahoe;
    if (!v || !this.mis.alive(v) || v.dead || v.driver !== 'ai') { // no está, o ya no puede seguirte: sale otra
      this.sacaTahoe(TAHOE.atras, s.tt); a.target = this.tahoe;
      if (!this.tahoe) { s.gap = 0; s.p = 0; s.vuelve = Math.max(s.vuelve || 0, 0.5); }
      return;
    }
    a.target = v;
    const gap = this.punta() - v.rs, recto = Math.hypot(v.pos.x - a.veh.pos.x, v.pos.z - a.veh.pos.z);
    s.gap = gap; s.p = clamp(gap / st.gana, 0, 1); s.tt = v.tt;
    if (s.vuelve > 0) s.vuelve -= dt;
    // cuenta como alcanzado si te quedas parado con ellos encima
    if (a.veh.absSpeed > 5) s.movio = true;
    const encima = recto < 10 && a.veh.absSpeed < 1.5 && s.movio;
    s.quieto = encima ? (s.quieto || 0) + dt : 0;
    if (encima && s.quieto > 1) this.mis.say('¡Arranca, que te alcanzan!', 1.5);
    if (s.quieto > 4.5) {
      if (this.mis.hud) this.mis.hud.toast('<b>💬 Misión fallida · Te alcanzaron</b>Va de nuevo: arranca y déjalos atrás.', 5);
      if (player.vehicle !== a.veh) this.sube(a.veh);
      return this.otraVez(s);
    }
    // muy adelante, pero dando vueltas a la manzana, todavía no
    if (gap >= st.gana && recto > 150 && s.t > 20) this.mis.nextStep();
  }
  // la persecución otra vez desde donde estás, con ellos un poco más atrás. Se acuerdan de casi todo lo que ya te
  // siguieron: si cada trancón los dejara como nuevos, con mala suerte no se los perdería nunca
  otraVez(s) {
    this.rastro = this.rastro && this.rastro.length > 3 ? this.rastro : null;
    this.marca(this.player);
    // el carro pudo aparecer en otra calle: rastro nuevo
    const u = this.rastro[this.rastro.length - 1], v = this.a.veh;
    if (Math.hypot(u.x - v.pos.x, u.z - v.pos.z) > 40) { this.rastro = null; this.marca(this.player); }
    this.sacaTahoe(70, (s.tt || 0) * TAHOE.sigue);
    if (this.tahoe) this.tahoe.vs = 2;
    this.mis.active.target = this.tahoe;
    Object.assign(s, { t: 0, quieto: 0, movio: false, vuelve: 4, roto: 0 });
  }

  // ------------------------------------------------------------------ la llegada
  // las cuatro se bajan y se quedan junto al carro
  casa() {
    const v = this.a.veh;
    if (!v) return;
    this.limpia();
    const fx = Math.cos(v.heading), fz = Math.sin(v.heading);
    CHICAS.forEach((id, i) => {
      for (const lado of [1, -1]) {
        const x = v.pos.x + fx * (1.8 - i * 1.3) - fz * lado * (2.7 + (i % 2) * 0.7), z = v.pos.z + fz * (1.8 - i * 1.3) + fx * lado * (2.7 + (i % 2) * 0.7);
        if (this.libre(x, z)) { this.pon(id, x, z, Math.atan2(v.pos.z - z, v.pos.x - x), i === 0 ? 'phone' : 'talk'); return; }
      }
    });
    this.cerca = 'casa';
  }

  // ------------------------------------------------------------------ siempre
  update(dt, player) {
    const a = this.a, st = this.paso_, mis = this.mis, sa = mis.places.sa;
    if (this.crowd !== this.traffic.crowd) { // la multitud se rehízo (panel de administración): las asas ya no sirven
      if (this.crowd) { for (const o of this.g.values()) if (o.m) o.m.userData.quita(); for (const o of [...this.g.values(), ...Object.values(this.men)]) if (o.h && o.h.m3) { o.h.m3.quita(); o.h.m3 = null; } this.g.clear(); this.ring.length = 0; this.men = {}; this.ruedo = false; }
      this.crowd = this.traffic.crowd;
    }
    if (!mis.talk.isOpen) this.posa(dt);
    // la música de cada momento
    if (mis.musica) {
      mis.musica.pon(!st || mis.talk.isOpen ? null : st.type === 'pelea' ? 'combate' : st.type === 'huida' ? 'persecucion' : null);
      const viene = st && a.m.steps.slice(a.i).find((x) => x.type === 'pelea' || x.type === 'huida'); // la que sigue, que vaya bajando
      if (viene) mis.musica.prepara(viene.type === 'pelea' ? 'combate' : 'persecucion');
    }
    const pelea = !!st && st.type === 'pelea';
    const alto = typeof innerHeight !== 'undefined' && innerHeight > innerWidth;
    mis.camK = pelea ? (alto ? 0.42 : 0.4) : 1;
    // mientras huyes de la Tahoe la Policía no se mete: la persecución es una sola
    if (mis.police) {
      const calla = !!st && (pelea || st.type === 'maneja' || st.type === 'huida' || st.type === 'espera');
      if (calla && !mis.police.mute && mis.police.level > 0) mis.police.forgive();
      mis.police.mute = calla;
    }
    if (!pelea && player.noCar) player.noCar = false;
    this.barras(pelea ? st : null);
    // el reloj, a un quinto de su paso y sin pasar de las 04:30
    const dn = mis.daynight;
    if (a && dn && !mis.talk.isOpen && dn.hour > 1 && dn.hour < 6) { dn.hour = Math.min(4.5, dn.hour - (dt / 30) * 0.8); }
    if (mis.talk.isOpen || !sa) return;
    // quién está afuera de SA
    const d = Math.hypot(player.pos.x - sa.x, player.pos.z - sa.z);
    const espera = a ? st && st.type === 'goto' : mis.accepted.has(M.id) && !mis.done.has(M.id) && !mis.active;
    if (espera) { if (d < 230) this.esperando(!!a); else if (d > 280 && this.g.size) this.limpia(); }
    else if (this.cerca === 'espera') this.limpia();
    else if (this.cerca === 'despues' && d > 190) this.limpia();
    else if (this.cerca === 'casa') { const o = this.g.values().next().value; if (!o || Math.hypot(player.pos.x - o.x, player.pos.z - o.z) > 130) this.limpia(); }
  }
  // al terminar o abandonar la misión
  termina() {
    this.guardaTahoe();
    if (this.mis.fight && this.mis.fight.duel) this.mis.fight.endDuel();
    if (this.player) this.player.noCar = false;
    if (this.mis.musica) this.mis.musica.pon(null);
    this.barras(null);
    this.mis.camK = 1; this.rastro = null;
    if (this.mis.police) this.mis.police.mute = false;
    if (this.cerca === 'pelea') this.limpia();
  }

  // ------------------------------------------------------------------ barras de energía
  barras(st) {
    const F = this.mis.fight, D = st && F ? F.duel : null;
    if (typeof document === 'undefined' || !document.body) return;
    if (!D) { if (this.el && !this.el.classList.contains('hidden')) { this.el.classList.add('hidden'); document.body.classList.remove('duelo-on'); this.bk = ''; } return; }
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.id = 'duelo'; this.el.className = 'hidden';
      (document.getElementById('hud') || document.body).appendChild(this.el);
    }
    const yo = Math.max(0, Math.round(F.pl.hp)), el = Math.max(0, D.hp), key = `${st.rival}|${yo}|${el}`;
    if (key === this.bk) return;
    this.bk = key;
    const seg = (n, max) => Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
    const pista = this.mis.touch() ? 'Puñete, Patada y Cubrir · joystick dos veces: esquivar' : '<b>U</b> puñete · <b>I</b> patada · <b>Y</b> cubrirse · <b>A</b> o <b>D</b> dos veces: esquivar';
    this.el.innerHTML = `<div class="du yo" role="meter" aria-label="Tu energía" aria-valuemin="0" aria-valuemax="${D.vidaMax}" aria-valuenow="${yo}"><span>Tú <small>${yo}/${D.vidaMax}</small></span><div class="du-b">${seg(yo, D.vidaMax)}</div></div>
      <div class="du el" style="--c:${COLOR[st.rival]}" role="meter" aria-label="Energía de ${NOMBRE[st.rival]}" aria-valuemin="0" aria-valuemax="${D.max}" aria-valuenow="${el}"><span>${NOMBRE[st.rival]}</span><div class="du-b">${seg(el, D.max)}</div></div>
      <div class="du-p">${pista}</div>`;
    this.el.classList.remove('hidden');
    document.body.classList.add('duelo-on');
  }
}
