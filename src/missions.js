// Misiones con historia (story.js): el primer capítulo, «La vacuna», cinco misiones en cadena por Guayaquil.
//
// La siguiente misión te la ofrecen por mensaje en el teléfono (phone.js, app QuéFue): la persona te escribe,
// abres el teléfono (P o 📱), eliges su chat y respondes. Al aceptar, te manda la ubicación y desde ahí
// la persona que da la siguiente misión espera en la vereda con el brazo en alto, marcada con un 💬 rosado
// en la calle, en el minimapa y en el mapa grande. Al llegar a su lado (a pie, o detenido en un carro si la
// misión lo pide) se abre la escena de diálogo (talk.js) y empieza la misión: los pasos se ven en el panel
// de arriba, con el destino marcado como en los trabajos (jobmarks.js). Al cumplirla, otra escena y el pago.
// Si falla, la persona vuelve a esperarte en el mismo lugar para intentarlo de nuevo.
//
// Mientras haces una misión no se puede empezar un turno de trabajo (jobs.js), y al revés.
// El avance (qué misiones terminaste) se guarda con save() / load(), que main.js conecta con la partida.
// ?mision=3 empieza directo en la tercera misión (para probar), sin leer ni guardar el avance y con las
// misiones ya aceptadas (sin esperar el mensaje). ?mision=jj deja aceptado ese encargo suelto (JJ ya te
// espera en el Rectorado de la ESPOL), también sin leer ni guardar el avance. ?mision=cafivas: a los pocos segundos
// te llega el mensaje de Cafiva Baby y la misión sigue sola desde ahí.
//
// Los encargos sueltos (ENCARGOS en story.js) van aparte del capítulo: te escriben solos un rato después de
// empezar a jugar, y su persona te espera al mismo tiempo que la de la siguiente misión del capítulo.
//
// REPETIR una misión completada (historial.js): repetir(m) te lleva a donde empieza y la misión se juega igual, de principio
// a fin. Mientras tanto this.replay es esa misión y no te espera nadie más. No toca el avance: la misión sigue completada,
// no se vuelve a pagar y la repetición no se guarda (al recargar la página, simplemente se acabó).
import { makePerson, animatePerson, Vehicle, CAR_TYPES } from './actors.js';
import { ownName } from './carmodels.js';
import { cargaJJ, makeJJ } from './jj.js';
import { cargaChelita, makeChelita } from './chelita.js';
import { cargaGoyo, makeGoyo } from './goyo.js';
import { heightAt } from './terrain.js';
import { groundY, tickSuelo, pisoEn } from './suelo.js';
import { edgesNear } from './graph.js';
import { JobMarks } from './jobmarks.js';
import { money$ } from './economy.js';
import { CHARACTERS, PLACES, MISSIONS, ENCARGOS } from './story.js';
import { Talk, escapeHTML } from './talk.js';
import { postalFor } from './postales.js';
import { Vinetas } from './vinetas.js';
import { Cafivas } from './cafivas.js';

// la camioneta gris de la historia: una Hilux gris oscuro, de una cabina y vacía
CAR_TYPES.mis_gris = { ...CAR_TYPES.m_toyota_hilux, paint: '#5d6166', tag: 'camioneta gris' };
// la Tahoe negra de «Las Cafivas»: solo sale en esa persecución. Corre, pesa y mide como el Ceibo Chongón, con el que se
// afinó; de cerca siempre se ve su modelo (pipeline/carros-tripo), aunque la opción «Carros reales de cerca» esté apagada
CAR_TYPES.mis_tahoe = { ...CAR_TYPES.m_ceibo_chongon, paint: '#0a0a0a', tag: 'camioneta negra', fijo: true,
  model: { ...CAR_TYPES.m_ceibo_chongon.model, id: 'm_chevrolet_tahoe', name: 'Chevrolet Tahoe' } };

const fmtD = (d) => (d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toLocaleString('es-EC', { maximumFractionDigits: 1 }) + ' km');
const fmtT = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const nameOf = (id) => (CHARACTERS[id] ? CHARACTERS[id].name : '');
// los pasos que nombran el carro del personaje («tu Deepal está al lado») usan el nombre que se le puso en el panel
const tuCarro = (t) => String(t).replace(/\btu Deepal\b/g, 'tu ' + ownName(true));
const MIS_COLOR = '#ff4f9a';
// todas: las del capítulo (en cadena) y los encargos sueltos (story.js)
const ALL = [...MISSIONS, ...ENCARGOS];

// los que esperan con su propio modelo 3D (en story.js, su clave). La señora Chelita antes se llamaba Aracely, y Goyo, Kléber: sus claves quedaron igual
const EN_3D = { jj: { carga: cargaJJ, make: makeJJ }, aracely: { carga: cargaChelita, make: makeChelita }, kleber: { carga: cargaGoyo, make: makeGoyo } };

export class Missions {
  constructor({ scene, world, traffic, police, jobs, wallet, hud, camera }) {
    Object.assign(this, { scene, world, traffic, police, jobs, wallet, hud, camera });
    this.talk = new Talk();
    this.marks = new JobMarks(scene);
    this.marks.bindArrow('mis-arrow');
    this.panel = document.getElementById('mis');
    this.places = {};
    this.done = new Set();
    this.active = null; // { m, i (paso), st (estado del paso), veh, target, t }
    this.people = new Map(); // lugar → persona en la vereda
    this.armed = true; // se vuelve a armar al alejarse de la persona (después de fallar o salir de la escena)
    this.flashCool = 0;
    this.pending = null; // misión automática que empieza en un momento
    this.onProgress = null; // main.js: guardar la partida
    this.accepted = new Set(); // misiones aceptadas por el teléfono (la persona ya te espera)
    this.phone = null; // main.js: el teléfono (phone.js), que recibe las ofertas
    this.offered = null; // id de la misión ya ofrecida por mensaje
    this.offerWait = 7; // segundos hasta que llegue el mensaje de la siguiente misión
    this.offerAt = 0;
    this.informed = new Set(); // avisos de las misiones automáticas ya mandados
    this.sideOffered = new Set(); // encargos sueltos ya ofrecidos por mensaje
    this.t0 = performance.now(); // para el primer mensaje de cada encargo suelto
    this.landmarks = null;
    this.test = false;
    const q = new URLSearchParams(location.search).get('mision');
    const side = q && ENCARGOS.find((m) => m.id === q);
    if (side) {
      // las que empiezan con un salto (story.js) sí mandan su mensaje: al aceptarlo te llevan al lugar
      if (side.salto) this.sideNow = side.id; else this.accepted.add(side.id);
      this.test = true;
    }
    else if (q) {
      const n = Math.max(1, Math.min(MISSIONS.length, parseInt(q, 10) || 1));
      for (let i = 0; i < n - 1; i++) this.done.add(MISSIONS[i].id);
      for (const m of ALL) this.accepted.add(m.id);
      this.test = true;
    }
    this.resolve();
    this.vin = new Vinetas(this.talk); // las misiones contadas con imágenes (vinetas.js)
    this.caf = new Cafivas(this); // las peleas, la persecución y la gente de «Las Cafivas»
    this.salto = null; // { m, t }: misión aceptada que te lleva a otro lugar para empezar
    this.saltando = false;
    this.replay = null; this.replayCerca = false; // la misión que estás repitiendo, y si ya llegaste a donde empieza
    this.onIr = null; // main.js: te lleva a donde empieza la misión que quieres repetir
    this.onSalto = null; this.fixCar = null; this.daynight = null; this.musica = null; this.fight = null; // los pone main.js
    // los trabajos no empiezan durante una misión
    if (jobs) jobs.blocked = () => (this.active ? 'Termina primero la misión que estás haciendo.' : this.talk.isOpen ? 'busy' : '');
  }

  // ---------- avance (partida guardada) ----------
  // acc: las misiones aceptadas por el teléfono que aún no terminas (las partidas de antes no lo traen)
  save() { return { v: 1, done: ALL.filter((m) => this.done.has(m.id)).map((m) => m.id), acc: ALL.filter((m) => this.accepted.has(m.id) && !this.done.has(m.id)).map((m) => m.id) }; }
  load(d) {
    if (this.test || !d || d.v !== 1 || !Array.isArray(d.done)) return;
    for (const id of d.done) if (ALL.some((m) => m.id === id)) this.done.add(id);
    if (Array.isArray(d.acc)) for (const id of d.acc) if (ALL.some((m) => m.id === id)) this.accepted.add(id);
  }
  isAccepted(m) { return !!m && (m.auto || this.accepted.has(m.id) || this.done.has(m.id)); }
  // respondiste que sí en el teléfono: la persona sale a esperarte a la vereda
  accept(m) {
    if (!m || this.accepted.has(m.id)) return;
    this.accepted.add(m.id);
    if (this.replay && !this.active) this.dejarRepeticion(false); // aceptaste una nueva: la repetición que no empezaste se deja
    this.armed = true;
    if (this.onProgress && !this.test) this.onProgress();
    if (m.salto) { this.salto = { m, t: 0.6 }; return; }
    const pl = this.places[m.start];
    if (this.hud && pl) this.hud.toast(`<b>💬 Misión aceptada · ${escapeHTML(m.title)}</b>${escapeHTML(nameOf(pl.who))} te espera: busca el 💬 rosado en el minimapa.`, 6);
  }
  // el mensaje con la siguiente misión llega solo, un rato después de terminar la anterior
  offers(dt) {
    if (this.active || this.pending || this.replay || !this.phone) return;
    this.offerSide();
    if (this.sideNow) return;
    const m = this.next;
    if (!m || m.auto || this.isAccepted(m) || this.offered === m.id || !m.chat) return;
    // en tiempo real (no el del juego, que se frena en equipos lentos)
    const now = performance.now();
    if (!this.offerAt) this.offerAt = now + this.offerWait * 1000;
    if (now < this.offerAt) return;
    this.offered = m.id; this.offerAt = 0;
    this.phone.offer(m);
  }
  // los encargos sueltos: cada uno llega una vez, offerAfter segundos (reales) después de empezar a jugar
  offerSide() {
    const now = performance.now();
    for (const m of ENCARGOS) {
      if (!m.chat || this.isAccepted(m) || this.sideOffered.has(m.id)) continue;
      if (this.sideNow && this.sideNow !== m.id) continue; // ?mision=<encargo>: solo ese
      if (now - this.t0 < (this.sideNow ? 3 : m.offerAfter || 60) * 1000) continue;
      this.sideOffered.add(m.id);
      this.phone.offer(m);
    }
  }
  get next() { return MISSIONS.find((m) => !this.done.has(m.id)) || null; }
  // quiénes te esperan ahora en la vereda: la siguiente del capítulo y los encargos aceptados
  givers() {
    // al repetir una misión, solo te espera la persona de esa misión
    if (this.replay) { const p = !this.replay.auto && this.places[this.replay.start]; return p ? [{ m: this.replay, p }] : []; }
    const out = [];
    const m = this.next;
    if (m && !m.auto && this.isAccepted(m) && this.places[m.start]) out.push({ m, p: this.places[m.start] });
    for (const e of ENCARGOS) if (!this.done.has(e.id) && this.accepted.has(e.id) && this.places[e.start]) out.push({ m: e, p: this.places[e.start] });
    return out;
  }
  nearestGiver(x, z) {
    let best = null, bd = Infinity;
    for (const g of this.givers()) { const d = Math.hypot(g.p.x - x, g.p.z - z); if (d < bd) { bd = d; best = g; } }
    return best;
  }
  get finished() { return MISSIONS.every((m) => this.done.has(m.id)); }

  // ---------- lugares de la historia: veredas reales (jobspots.json) ----------
  spotNear(x, z, minD = 0, maxD = 400, want = 0) {
    const data = this.jobs && this.jobs.data;
    if (!data) return null;
    let best = null, bd = Infinity;
    for (const s of data.spots) {
      const d = Math.hypot(s[0] - x, s[1] - z);
      if (d < minD || d > maxD) continue;
      const e = Math.abs(d - want);
      if (e < bd) { bd = e; best = s; }
    }
    return best && { x: best[0], z: best[1], h: best[2] / 100, street: data.names[best[3]] || '' };
  }
  resolve() {
    const P = this.places;
    const posts = (this.police && this.police.posts) || [];
    const home = posts.find((p) => p.k === 'upc' && p.n === 'Sauces 9');
    for (const [id, d] of Object.entries(PLACES)) {
      let sp = null;
      if (d.spot) sp = { x: d.spot[0], z: d.spot[1], h: d.spot[2], street: d.street || '' };
      else if (d.home) {
        const hx = home ? home.x : -1338.6, hz = home ? home.z : -6879.7;
        sp = this.spotNear(hx, hz, d.min, d.max, 40) || this.spotNear(hx, hz, 0, 200, 40);
      } else if (d.at) sp = this.spotNear(d.at[0], d.at[1], 0, 300, 0);
      else if (d.near && P[d.near]) {
        // cerca de otro lugar: otra vereda a esa distancia o, si no hay, unos pasos más allá en la misma vereda
        const n = P[d.near];
        sp = this.spotNear(n.x, n.z, d.min, d.max, 35);
        if (!sp) {
          const a = n.h + Math.PI / 2, k = (d.min + d.max) / 2;
          sp = { x: n.x + Math.cos(a) * k, z: n.z + Math.sin(a) * k, h: n.h, street: n.street };
          if (this.world.blocked && this.world.blocked(sp.x, sp.z)) { sp.x = n.x - Math.cos(a) * k; sp.z = n.z - Math.sin(a) * k; }
        }
      }
      else if (d.post) {
        // el puesto policial con calle más cercano a la Bahía, a más de min metros
        let best = null, bd = Infinity;
        for (const p of posts) {
          const q = p.r || p.street;
          if (p.k !== 'upc' || !q || !p.b) continue;
          const dd = Math.hypot(p.x - d.from[0], p.z - d.from[1]);
          if (dd < d.min || dd >= bd) continue;
          bd = dd; best = p;
        }
        if (best) {
          // en la vereda del puesto, mirando hacia la calle
          const q = best.r || best.street, ux = Math.cos(q.a), uz = Math.sin(q.a), nx = -uz, nz = ux, s = -(q.s || 1);
          const x = q.x + nx * s * (q.w / 2 + 1.6), z = q.z + nz * s * (q.w / 2 + 1.6);
          sp = { x, z, h: Math.atan2(best.b.z - z, best.b.x - x), street: q.st || '', name: best.n ? 'UPC ' + best.n : 'UPC' };
        }
      }
      if (sp) P[id] = { ...sp, id, who: d.who, troupe: !!d.troupe, label: sp.name || d.label };
    }
  }
  where(p) {
    const sec = this.hud && this.hud.sectors ? this.hud.sectors.at(p.x, p.z) : '';
    return [p.street, sec].filter(Boolean).join(', ');
  }

  // ---------- personas en la vereda ----------
  wanted() {
    // quién tiene que estar parado en cada lugar ahora
    const w = new Map();
    const a = this.active;
    // (a los de un lugar con «troupe» los dibuja cafivas.js)
    if (!a) {
      if (!this.pending) for (const g of this.givers()) if (!g.p.troupe) w.set(g.m.start, 'giver');
    } else {
      const st = a.m.steps[a.i];
      if (st && st.to && this.places[st.to] && this.places[st.to].who && !this.places[st.to].troupe) w.set(st.to, 'wait');
      // en la escena final, quien habla sigue ahí
    }
    return w;
  }
  syncPeople(px, pz) {
    const want = this.wanted();
    for (const [pid, p] of this.people) {
      const role = want.get(pid);
      const pl = this.places[pid];
      const far = !pl || Math.hypot(pl.x - px, pl.z - pz) > 430;
      if (role !== p.role || far) { this.removePerson(p); this.people.delete(pid); }
    }
    for (const [pid, role] of want) {
      if (this.people.has(pid)) continue;
      const pl = this.places[pid];
      if (!pl || Math.hypot(pl.x - px, pl.z - pz) > 360) continue;
      const c = CHARACTERS[pl.who], e3 = EN_3D[pl.who], d = e3 ? e3.carga() : null; // JJ, la señora Chelita y Goyo tienen su modelo 3D; mientras baja, la figura de siempre
      if (d) { this.people.set(pid, this.en3d(e3, d, role, pl)); continue; }
      const g = makePerson(Math.random, { ...(c && c.npc), hail: role === 'giver', scale: 1.06 });
      g.position.set(pl.x, heightAt(pl.x, pl.z), pl.z);
      g.rotation.y = -(pl.h + Math.PI);
      this.scene.add(g);
      this.people.set(pid, { g, role, t: Math.random() * 6, x: pl.x, z: pl.z, e3 });
    }
  }
  en3d(e3, d, role, pl) {
    const g = e3.make(d);
    g.position.set(pl.x, heightAt(pl.x, pl.z), pl.z);
    g.rotation.y = -(pl.h + Math.PI);
    this.scene.add(g);
    return { g, role, t: 0, x: pl.x, z: pl.z, e3, m: true };
  }
  removePerson(p) {
    if (!p || !p.g) return;
    this.scene.remove(p.g);
    if (p.m) { p.g.userData.quita(); p.g = null; return; }
    p.g.userData.body.geometry.dispose();
    if (p.g.userData.arm) p.g.userData.arm.geometry.dispose();
    p.g = null;
  }
  animatePeople(dt, px, pz) {
    for (const [pid, p] of this.people) {
      if (!p.g) continue;
      p.t += dt;
      if (p.e3 && !p.m) { const d = p.e3.carga(), pl = this.places[pid]; if (d && pl) { this.removePerson(p); this.people.set(pid, this.en3d(p.e3, d, p.role, pl)); continue; } }
      if (p.m) { this.animate3d(p, dt, px, pz); continue; }
      p.g.position.y = pisoEn(p.x, p.z); // sobre la vereda dibujada
      animatePerson(p.g, 0, dt);
      const arm = p.g.userData.arm;
      if (arm) arm.rotation.x = Math.sin(p.t * 6) * 0.45;
      p.g.children[0].position.y = Math.max(0, Math.sin(p.t * 5)) * 0.05;
      // mira hacia ti cuando te acercas
      const d = Math.hypot(px - p.x, pz - p.z);
      if (d < 30 && d > 0.5) p.g.rotation.y = -Math.atan2(pz - p.z, px - p.x);
    }
  }

  // te espera llamándote con la mano y cada tanto mira la hora; al acercarte voltea, te sigue con la mirada y baja el brazo
  animate3d(p, dt, px, pz) {
    const g = p.g, d = Math.hypot(px - p.x, pz - p.z);
    if (d < 60) tickSuelo(p.x, p.z);
    g.position.y = Math.max(heightAt(p.x, p.z), groundY(p.x, p.z)); // sobre la vereda dibujada
    if (d < 30 && d > 0.5) {
      const a = -Math.atan2(pz - p.z, px - p.x) - g.rotation.y;
      g.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 4);
    }
    const act = p.role !== 'giver' ? 'espera' : d < 9 ? null : d < 30 ? 'brazo' : 'llama';
    g.userData.posa(dt, { act, mira: d < 45 ? { x: px, z: pz } : null, v: 0 });
  }

  // ---------- cada cuadro ----------
  update(dt, player) {
    this.player = player;
    if (this.talk.isOpen) return;
    const px = player.pos.x, pz = player.pos.z;
    if (!this.places.aracely) this.resolve();
    this.syncPeople(px, pz);
    this.animatePeople(dt, px, pz);
    this.flashCool -= dt;
    this.offers(dt);
    if (this.pending) { this.pending.t -= dt; if (this.pending.t <= 0) { const m = this.pending.m; this.pending = null; this.begin(m); } }
    if (this.active) this.step(dt, player);
    else if (this.salto) this.saltar(dt, player);
    else this.idle(dt, player);
    this.caf.update(dt, player);
    if (this.talk.isOpen) return;
    this.paintPanel();
    if (this.marks.kind) this.marks.update(dt, this.camera, player.pos);
  }

  // la misión aceptada te lleva a donde empieza: espera a que no estés en un turno, escapando ni a medio golpe
  saltar(dt, player) {
    const S = this.salto;
    this.marks.hide();
    if (this.saltando || (S.t -= dt) > 0) return;
    if (this.jobs && this.jobs.shift) return this.say(`Deja el turno de trabajo (${this.touch() ? 'toca «Dejar»' : 'J'}) para ir por ${S.m.whoName}`);
    if (this.police && this.police.level > 0) return this.say(`Piérdete de la Policía para ir por ${S.m.whoName}`);
    if (this.pending || player.entering || (this.fight && this.fight.busy)) return;
    const llega = (ok) => {
      this.saltando = false; this.salto = null;
      if (ok) this.begin(S.m);
      else if (this.replay) this.replay = null; // no se pudo llegar (ya lo avisó el traslado): sigue completada
      else { this.armed = true; if (this.hud) this.hud.toast(`<b>💬 ${escapeHTML(S.m.title)}</b>${escapeHTML(nameOf(this.places[S.m.start].who))} te espera: busca el 💬 rosado en el minimapa.`, 6); }
    };
    if (!this.onSalto) return llega(false);
    this.saltando = true;
    if (this.onSalto(S.m, llega)) this.saltando = false; // devolvió por qué no: se vuelve a intentar
  }
  // por qué no puedes trasladarte ahora con el mapa ('' = sí puedes)
  get noTravel() {
    const a = this.active, st = a && a.m.steps[a.i];
    if (this.salto) return 'Ya vas en camino a tu misión.';
    if (!st || !a.m.ctl) return '';
    if (st.type === 'pelea') return 'En plena pelea no te puedes ir.';
    if (st.type === 'maneja' || st.type === 'huida') return 'Con esos manes detrás no puedes trasladarte: déjalos atrás manejando.';
    if (st.type === 'espera') return 'Espera un momento.';
    return '';
  }

  idle(dt, player) {
    if (this.replay) this.siTeVas(player);
    const g = this.pending ? null : this.nearestGiver(player.pos.x, player.pos.z);
    if (!g) { this.marks.hide(); return; }
    const m = g.m, pl = g.p;
    if (this.marks.kind !== 'mis' || this.marks.x !== pl.x) this.marks.show('mis', pl.x, pl.z, 2, '💬');
    const v = player.vehicle;
    const d = Math.hypot(pl.x - player.pos.x, pl.z - player.pos.z);
    if (d > 16) this.armed = true;
    if (!this.armed) return;
    // al repetir te deja el traslado: en la Bahía, la calle para carros más cercana queda a unos 80 m de la persona
    const rep = !!this.replay, reach = v ? d < (rep ? 110 : 11) && v.absSpeed < 2.5 : d < (rep ? 10 : 4.5);
    if (!reach) return;
    if (this.jobs && this.jobs.shift) return this.say(`Deja el turno de trabajo (${this.touch() ? 'toca «Dejar»' : 'J'}) para hablar con ${nameOf(pl.who)}`);
    if (m.car && (!v || v.dead)) return this.say(`${nameOf(pl.who)} necesita que vengas en un carro`);
    this.begin(m);
  }
  say(t, secs = 3) { if (this.flashCool <= 0 && this.hud) { this.hud.flash(t, secs); this.flashCool = secs; } }
  touch() { return document.body.classList.contains('touch'); }

  // empieza una misión: la escena de entrada y después el primer paso
  begin(m) {
    const v = this.player.vehicle;
    this.active = { m, i: -1, veh: m.car ? v : null, t: 0, late: false, abordo: !m.ctl };
    // la misión automática avisa por el teléfono (una sola vez)
    if (m.auto && m.chat && this.phone && !this.replay && !this.informed.has(m.id)) { this.informed.add(m.id); this.phone.info(m); }
    if (v && m.car) v.vel.x = v.vel.z = 0;
    this.armed = false;
    this.marks.hide();
    if (m.ctl) this.caf.empieza();
    if (!m.intro) return this.nextStep(); // sin escena de entrada
    this.talk.open(m.intro, { title: m.title, postal: this.postalOf(m), done: () => this.nextStep() });
  }
  nextStep() {
    const a = this.active;
    if (!a) return;
    a.i++;
    a.st = { t: 0 };
    const st = a.m.steps[a.i];
    if (!st) return this.complete();
    if (st.type === 'talk') return this.talk.open(st.lines, { title: a.m.title, postal: this.postalOf(a.m), done: () => this.nextStep() });
    if (st.type === 'vinetas') {
      this.marks.hide(); this.clearDest();
      this.caf.antes(st);
      const ns = a.m.steps.slice(a.i + 1).filter((s) => s.type === 'vinetas').flatMap((s) => s.n);
      this.vin.open(a.m.ctl, st.n, { done: () => { this.caf.despues(st); if (st.pago) this.paga(a); this.nextStep(); } });
      this.vin.precarga(a.m.ctl, ns.slice(0, 3)); // las que siguen, para que no se hagan esperar
      return;
    }
    if (st.type === 'pelea' || st.type === 'maneja' || st.type === 'huida' || st.type === 'espera') { this.marks.hide(); this.caf.paso(st); }
    if (st.type === 'follow' || st.type === 'chase') this.ensureTarget(st);
    if (st.to) {
      const pl = this.places[st.to];
      if (!pl) return this.fail('No encontré el lugar en el mapa.');
      this.marks.show('drop', pl.x, pl.z, 9, '🏁');
      if (this.hud) this.hud.setDest({ x: pl.x, z: pl.z, name: pl.label, job: true, mis: true, look: 'drop' });
    }
    if (st.type === 'car') this.marks.hide();
    if (st.text && this.hud) this.hud.toast(`<b>💬 ${escapeHTML(a.m.title)}</b>${escapeHTML(tuCarro(st.text))}${st.to ? ' · ' + escapeHTML(this.where(this.places[st.to]) || this.places[st.to].label) : ''}`, 5);
  }

  alive(v) { return !!v && this.traffic.vehicles.includes(v); }
  // la camioneta gris del paso: si aún no hay calles cargadas cerca, se vuelve a intentar en el próximo cuadro
  ensureTarget(st) {
    const a = this.active;
    if (!a.target || !this.alive(a.target)) a.target = this.spawnTarget();
    if (!a.target) return false;
    a.target.keep = true;
    if (st.type === 'chase') { a.target.rush = 1.55; a.target.flee = this.player.pos; }
    this.marks.show('target', a.target.pos.x, a.target.pos.z, 2, '🚙');
    this.marks.track(a.target);
    return true;
  }

  // la camioneta gris sale por una calle cercana, alejándose de ti
  spawnTarget() {
    const p = this.player.pos;
    let best = null, bs = -Infinity;
    for (const e of edgesNear(p.x, p.z, 110)) {
      if (!e.drive || e.steps || e.t === 'service' || e.len < 14) continue;
      const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2, d = Math.hypot(mx - p.x, mz - p.z);
      if (d < 30 || d > 95) continue;
      if (this.world.elev && this.world.elev.near(mx, mz)) continue;
      const s = -Math.abs(d - 55) + (e.major ? 15 : 0) + Math.random() * 10;
      if (s > bs) { bs = s; best = e; }
    }
    if (!best) return null;
    const e = best;
    // hacia el extremo más lejano de ti (si es de una sola vía, en su sentido)
    const away = Math.hypot(e.b.x - p.x, e.b.z - p.z) > Math.hypot(e.a.x - p.x, e.a.z - p.z);
    const fwd = e.oneway || away;
    const from = fwd ? e.a : e.b, to = fwd ? e.b : e.a;
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
    const lane = e.oneway ? 0 : Math.max(1.6, e.w * 0.25);
    const x = from.x + dx * 0.5 - (dz / l) * lane, z = from.z + dz * 0.5 + (dx / l) * lane;
    // que no aparezca encima de otro carro
    // (solo carros del tráfico: nunca tu Deepal, ni uno de la misión, ni patrulleros, bomberos o ambulancias)
    for (const o of [...this.traffic.vehicles]) {
      if (o === this.player.vehicle || o.own || o.keep || o.story || o.driver !== 'ai' || o.police || o.metro || o.route || o.t.ev) continue;
      if (Math.hypot(o.pos.x - x, o.pos.z - z) < 8) this.traffic.removeVehicle(o);
    }
    const v = new Vehicle(this.world, 'mis_gris', x, z, Math.atan2(dz, dx));
    v.driver = 'ai';
    v.ai = { from, to, edge: e, lane, speed: 7, stuck: 0 };
    v.keep = true;
    v.story = true;
    this.traffic.pickNext(v);
    this.traffic.addVehicle(v);
    return v;
  }
  releaseTarget() {
    const a = this.active, v = a && a.target;
    if (!v) return;
    v.keep = false; v.rush = 0; v.flee = null;
    this.marks.untrack();
    a.target = null;
  }

  step(dt, player) {
    const a = this.active, st = a.m.steps[a.i];
    if (!st) return;
    const s = a.st;
    s.t += dt;
    const v = player.vehicle;
    const px = player.pos.x, pz = player.pos.z;
    if (a.m.ctl && this.caf.step(st, s, dt, player)) return;
    // con alguien a bordo: si el carro queda destrozado, se acaba la misión
    if (a.m.who && a.veh && a.veh.dead && !a.m.ctl) return this.fail(`El carro quedó destrozado y ${this.whoText(a.m)} ${a.m.who.length > 1 ? 'se bajaron' : 'se bajó'}.`);
    if (a.m.who && a.veh && !a.m.ctl && !this.alive(a.veh)) return this.fail('Dejaste el carro muy lejos.');
    if (a.m.who && a.abordo && a.veh && v !== a.veh) {
      if (!s.warn) { s.warn = true; this.say(`${this.whoText(a.m)} te ${a.m.who.length > 1 ? 'esperan' : 'espera'} en el carro`, 3); }
    } else s.warn = false;
    // si te alejas del carro, una flecha te lleva de vuelta
    const away = a.m.who && a.abordo && a.veh && v !== a.veh;
    if (away) { if (this.marks.kind !== 'pick' || s.backMark !== a.veh) { this.marks.show('pick', a.veh.pos.x, a.veh.pos.z, 2, '🚗'); this.marks.track(a.veh); s.backMark = a.veh; } }
    else if (s.backMark) { s.backMark = null; this.marks.untrack(); this.nextMarks(); }

    if (st.type === 'car') {
      if (v && !v.dead) { if (a.m.car !== false) a.veh = v; return this.nextStep(); }
      return;
    }
    if (st.type === 'goto' || st.type === 'deliver') {
      const pl = this.places[st.to];
      const d = Math.hypot(pl.x - px, pl.z - pz);
      s.d = d;
      if (st.limit) {
        s.left = st.limit - s.t;
        if (s.left <= 0 && !a.late) {
          a.late = true;
          if (!st.soft) return this.fail(st.late || 'Se acabó el tiempo.');
          this.say('Ya empezó el toque de queda: llega igual, con cuidado', 4);
        }
      }
      const inCar = v && (st.type !== 'deliver' || v === a.veh);
      if (st.enCarro && !v && d < 9) this.say(`${a.m.whoName} necesitan que vengas en un carro`);
      if (st.enCarro && v && d < 13 && this.police && this.police.level > 0) { this.say(`Piérdete de la Policía antes de recoger a ${a.m.whoName}`); return; }
      const arrived = inCar ? d < 13 && v.absSpeed < 2 : st.type === 'goto' && !st.enCarro && !v && d < 5;
      if (arrived) {
        if (v) v.vel.x = v.vel.z = 0;
        if (st.enCarro) a.veh = v;
        this.clearDest();
        return this.nextStep();
      }
      return;
    }
    if (st.type === 'follow' || st.type === 'chase') {
      if (!a.target) {
        if (this.ensureTarget(st)) s.t = 0;
        else { if (s.t > 8) return this.fail('La camioneta gris se perdió entre el tráfico.'); return; }
      }
      const T = a.target;
      if (!this.alive(T)) return this.fail('La camioneta gris se perdió de vista.');
      const d = Math.hypot(T.pos.x - px, T.pos.z - pz);
      s.d = d;
      if (T === v) return this.fail('No te metas con los de la camioneta: eso le toca a la Policía.');
      if (T.dead) { T.driver = null; T.ai = null; }
      if (st.type === 'follow') {
        if (d < st.near) {
          s.close = (s.close || 0) + dt;
          this.say('¡Muy cerca! Si te pegas, te van a ver', 1.5);
          if (s.close > 4) return this.fail('Te acercaste demasiado y los de la camioneta te vieron.');
        } else s.close = Math.max(0, (s.close || 0) - dt * 0.5);
        if (d > st.far) {
          s.lost = (s.lost || 0) + dt;
          this.say('¡La estás perdiendo! Acércate un poco', 1.5);
          if (s.lost > 9) return this.fail('Le perdiste el rastro a la camioneta gris.');
        } else s.lost = 0;
        if (d >= st.near && d <= st.far && v) s.got = (s.got || 0) + dt;
        s.p = Math.min(1, (s.got || 0) / st.time);
        if (s.p >= 1) {
          // se detiene un momento frente a un local: la escena
          T.vel.x = T.vel.z = 0; if (T.ai) T.ai.speed = 0;
          if (v) { v.vel.x *= 0.2; v.vel.z *= 0.2; }
          return this.nextStep();
        }
      } else {
        if (d < st.near) s.got = (s.got || 0) + dt;
        s.p = Math.min(1, (s.got || 0) / st.need);
        if (d > st.lost && s.t > 3) return this.fail('La camioneta gris se escapó. La Policía sigue buscándola.');
        if (d > st.near * 1.6) this.say('¡No la pierdas de vista!', 1.5);
        if (s.t > st.limit) return this.fail('La camioneta gris se escapó. La Policía sigue buscándola.');
        if (s.p >= 1 || T.dead) {
          // los patrulleros le cierran el paso: la camioneta se detiene
          T.driver = null; T.ai = null; T.rush = 0; T.flee = null;
          T.vel.x *= 0.15; T.vel.z *= 0.15;
          if (v) { v.vel.x *= 0.2; v.vel.z *= 0.2; }
          this.releaseTarget();
          return this.nextStep();
        }
      }
    }
  }
  // vuelve a poner la marca del paso actual (después de la flecha hacia tu carro)
  nextMarks() {
    const a = this.active, st = a && a.m.steps[a.i];
    if (!st) return;
    if (st.to) { const pl = this.places[st.to]; this.marks.show('drop', pl.x, pl.z, 9, '🏁'); }
    else if (a.target && !a.m.ctl) { this.marks.show('target', a.target.pos.x, a.target.pos.z, 2, '🚙'); this.marks.track(a.target); }
    else this.marks.hide();
  }
  // la postal de fondo de las escenas de una misión (postales.js)
  postalOf(m) { return postalFor(m, MISSIONS.indexOf(m)); }
  whoText(m) {
    const n = (m.who || []).map(nameOf);
    return n.length > 1 ? n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1] : n[0] || '';
  }
  clearDest() { if (this.hud && this.hud.dest && this.hud.dest.mis) this.hud.setDest(null); }

  // el pago que llega a media misión (st.pago): complete() ya no vuelve a pagar
  paga(a) {
    if (a.paid || !a.m.pay) return;
    a.paid = true;
    if (this.replay === a.m) return; // al repetirla no se vuelve a cobrar
    this.wallet.add(a.m.pay);
    if (this.hud) this.hud.toast(`<b>📲 +${money$(a.m.pay)}</b>${escapeHTML(nameOf(a.m.chat.from))} te hizo una transferencia.`, 5);
  }

  complete() {
    const a = this.active, m = a.m, rep = this.replay === m;
    this.marks.hide();
    this.clearDest();
    // sin escena de salida (las viñetas ya la contaron)
    if (m.ctl) {
      this.releaseTarget();
      this.active = null; this.done.add(m.id); this.armed = false;
      if (this.sideNow === m.id) this.sideNow = null;
      this.paga(a);
      this.caf.termina();
      if (rep) return this.repetida(m);
      if (this.onProgress && !this.test) this.onProgress();
      if (this.hud) this.hud.toast(`<b>💬 Misión cumplida</b>${escapeHTML(m.title)}`, 7);
      return;
    }
    const lines = [...(a.late ? m.outroLate || [] : m.outroOnTime || []), ...(m.outro || [])];
    this.talk.open(lines, {
      title: m.title,
      postal: this.postalOf(m),
      done: () => {
        this.releaseTarget();
        this.active = null;
        if (rep) return this.repetida(m);
        this.done.add(m.id);
        const amount = m.pay + (m.bonus && !a.late ? m.bonus : 0);
        if (amount) this.wallet.add(amount);
        if (this.onProgress && !this.test) this.onProgress();
        const nx = this.next;
        const extra = m.bonus && !a.late ? ` (con ${money$(m.bonus)} de bono por llegar a tiempo)` : '';
        let tail = '';
        if (m.side) tail = nx && !nx.auto && this.isAccepted(nx) ? `Siguiente del capítulo: busca a ${nameOf(this.places[nx.start] && this.places[nx.start].who)} (💬 en el mapa).` : '';
        else if (!nx) tail = 'Terminaste el primer capítulo. ¡Gracias por jugar!';
        else if (nx.auto) tail = '';
        else if (this.isAccepted(nx)) tail = `Siguiente: busca a ${nameOf(this.places[nx.start] && this.places[nx.start].who)} (💬 en el mapa).`;
        else tail = 'Atento al teléfono 📱: ya mismo te escriben.';
        if (this.hud) this.hud.toast(`<b>💬 Misión cumplida · +${money$(amount)}</b>${escapeHTML(m.title)}${extra}. ${tail}`, 7);
        if (m.side) return;
        if (nx && nx.auto) this.pending = { m: nx, t: 2.5 };
        this.offerWait = 5; this.offerAt = 0; // y unos segundos después, el mensaje de la siguiente
      },
    });
  }

  // corta la misión en curso y deja la calle como estaba
  corta() {
    const a = this.active, m = a.m;
    if (m.ctl) this.caf.termina();
    if (a.target) {
      const T = a.target;
      T.rush = 0; T.flee = null; T.keep = false;
      this.marks.untrack();
    }
    this.marks.hide();
    this.clearDest();
    this.active = null;
    this.armed = false;
  }
  fail(why) {
    if (!this.active) return;
    const m = this.active.m;
    this.corta();
    if (this.replay) {
      this.replay = null;
      if (this.hud) this.hud.toast(`<b>💬 Repetición fallida</b>${escapeHTML(why)} «${escapeHTML(m.title)}» sigue completada: para intentarla otra vez, abre el historial (${this.touch() ? '📋' : 'Tab'}).`, 7);
      return;
    }
    const giver = !m.auto && this.places[m.start] ? nameOf(this.places[m.start].who) : '';
    const again = m.auto ? 'Vuelve a intentarlo: empieza de nuevo en un momento.' : `${giver} te espera donde mismo para intentarlo otra vez.`;
    if (this.hud) this.hud.toast(`<b>💬 Misión fallida</b>${escapeHTML(why)} ${again}`, 7);
    if (m.auto) this.pending = { m, t: 6 };
  }

  // ---------- repetir una misión completada (historial.js) ----------
  // por qué no se puede repetir una misión ahora ('' = sí se puede)
  get noRepetir() {
    const p = this.player;
    if (this.active) return this.replay ? 'Ya estás repitiendo una misión. Déjala primero para empezar otra.' : 'Termina primero la misión que estás haciendo.';
    if (this.salto || this.pending) return 'Tu próxima misión está por empezar.';
    if (this.jobs && this.jobs.shift) return `Estás de turno de trabajo. Déjalo primero (${this.touch() ? 'botón 💼' : 'tecla J'}).`;
    if (this.police && this.police.level > 0) return 'Con la Policía buscándote no puedes. Piérdete de su vista primero.';
    if (!p || p.entering || (this.fight && this.fight.busy)) return 'Espera un momento e inténtalo otra vez.';
    return '';
  }
  // te lleva a donde empieza y queda lista para jugarla otra vez. Devuelve por qué no se pudo, o ''
  repetir(m) {
    if (!m || !this.done.has(m.id)) return 'Primero tienes que completarla.';
    const no = this.noRepetir;
    if (no) return no;
    this.replay = m; this.replayCerca = false; this.armed = true;
    if (m.salto) { this.salto = { m, t: 0 }; return ''; } // «Las Cafivas» ya sabe llevarte
    // la automática empieza donde termina la anterior del capítulo
    const ant = m.auto && MISSIONS[MISSIONS.indexOf(m) - 1];
    const pl = this.places[m.auto ? ant && ant.steps[ant.steps.length - 1].to : m.start];
    if (!pl) { this.replay = null; return 'No encontré en el mapa el lugar donde empieza.'; }
    const llega = (ok) => {
      if (!ok) { if (this.replay === m) this.replay = null; return; }
      if (m.auto) this.pending = { m, t: 1 };
      else if (this.hud) this.hud.toast(`<b>🔁 Repites «${escapeHTML(m.title)}»</b>${escapeHTML(nameOf(pl.who))} te espera aquí${m.car && !(this.player && this.player.vehicle) ? ': súbete a un carro' : ''}.`, 5);
    };
    const why = this.onIr ? this.onIr(pl, m, llega) : 'Espera un momento e inténtalo otra vez.';
    if (why) this.replay = null;
    return why || '';
  }
  // dejar la repetición a medias: la misión sigue completada
  dejarRepeticion(toast = true) {
    const m = this.replay;
    if (!m || this.saltando) return;
    if (this.active) this.corta();
    if (this.salto && this.salto.m === m) this.salto = null;
    if (this.pending && this.pending.m === m) this.pending = null;
    this.replay = null; this.armed = false;
    this.marks.hide();
    if (toast && this.hud) this.hud.toast(`<b>💬 Dejaste la repetición</b>«${escapeHTML(m.title)}» sigue completada.`, 5);
  }
  repetida(m) {
    this.replay = null; this.armed = false;
    if (this.hud) this.hud.toast(`<b>💬 Misión repetida</b>${escapeHTML(m.title)}. Esta vez no hay pago: ya la habías cobrado.`, 7);
    // si justo después sigue la automática y aún no la haces, empieza como la primera vez
    const nx = this.next;
    if (nx && nx.auto && MISSIONS[MISSIONS.indexOf(nx) - 1] === m) this.pending = { m: nx, t: 2.5 };
  }
  // si llegaste a donde empieza y te alejas sin empezarla, la repetición se deja sola
  siTeVas(player) {
    const pl = this.places[this.replay.start];
    if (!pl || this.pending) return;
    const d = Math.hypot(pl.x - player.pos.x, pl.z - player.pos.z);
    if (d < 120) this.replayCerca = true;
    else if (this.replayCerca && d > 420) this.dejarRepeticion();
  }

  // ---------- panel de arriba ----------
  paintPanel() {
    const el = this.panel;
    if (!el) return;
    const a = this.active, st = a && a.m.steps[a.i];
    const on = !!(a && st && !['talk', 'vinetas', 'pelea', 'espera'].includes(st.type));
    el.classList.toggle('hidden', !on);
    document.body.classList.toggle('mis-on', on);
    if (!on) return;
    this.pt = (this.pt || 0) + 1;
    if (this.pt % 6) return;
    const s = a.st || {};
    let task = st.text ? tuCarro(st.text) : '', meta = '', bar = -1;
    if (st.to && this.places[st.to]) meta = fmtD(s.d ?? 0);
    // con tiempo límite que hace fallar la misión: un reloj grande que cuenta hacia atrás
    let clock = '';
    if (st.limit && !st.soft) clock = `<span class="clock" role="timer">⏱ ${fmtT(s.left ?? st.limit)}</span>`;
    else if (s.left !== undefined && st.limit) meta += (meta ? ' · ' : '') + (s.left > 0 ? `⏱ ${fmtT(s.left)}` : 'fuera de hora');
    if (st.type === 'follow' || st.type === 'chase') {
      meta = s.d !== undefined ? `A ${fmtD(s.d)} de la camioneta` : '';
      bar = s.p || 0;
      if (st.type === 'chase') meta += ` · ⏱ ${fmtT(st.limit - s.t)}`;
      else meta += s.d < st.near ? ' · ¡muy cerca!' : s.d > st.far ? ' · ¡muy lejos!' : ' · bien';
    }
    if (st.type === 'huida' && s.gap !== undefined) { meta = s.vuelve > 0 ? 'Arranca: ya vienen otra vez' : `Te siguen a ${fmtD(Math.max(0, s.gap))} · los pierdes a ${st.gana} m`; bar = s.p || 0; }
    if (a.m.who && a.abordo && a.veh && this.player.vehicle !== a.veh) task = `Vuelve al carro: ${this.whoText(a.m)} ${a.m.who.length > 1 ? 'esperan' : 'espera'} adentro`;
    const html = `${clock}<b>${this.replay ? '🔁' : '💬'} ${escapeHTML(a.m.title)}</b><span class="task">${escapeHTML(task)}</span>${meta ? `<span class="meta">${escapeHTML(meta)}</span>` : ''}${bar >= 0 ? `<span class="bar"><i style="width:${Math.round(bar * 100)}%"></i></span>` : ''}`;
    if (html !== this.lastHTML) { this.lastHTML = html; el.innerHTML = html; }
    el.classList.toggle('timed', !!clock);
    el.classList.toggle('late', !!(st.limit && s.left !== undefined && s.left < 60) || (st.type === 'follow' && (s.d < st.near || s.d > st.far)));
  }

  // ---------- minimapa y mapa grande ----------
  markPoint() {
    if (this.active || this.pending) return null;
    const P = this.player && this.player.pos, g = P ? this.nearestGiver(P.x, P.z) : this.givers()[0];
    return g ? g.p : null;
  }
  markPoints() { return this.active || this.pending ? [] : this.givers().map((g) => g.p); }
  drawMinimap(c, x, z, S, R) {
    const a = this.active, T = a && a.target;
    if (T && this.alive(T)) {
      const px = (T.pos.x - x) * S, pz = (T.pos.z - z) * S;
      if (Math.hypot(px, pz) < R * S - 6) {
        c.fillStyle = '#ff3b3b'; c.strokeStyle = '#ffffff'; c.lineWidth = 1.5;
        c.beginPath(); c.arc(px, pz, 5, 0, Math.PI * 2); c.fill(); c.stroke();
      }
    }
    for (const q of this.markPoints()) this.drawMinimapPoint(c, q, x, z, S, R);
  }
  drawMinimapPoint(c, p, x, z, S, R) {
    const px = (p.x - x) * S, pz = (p.z - z) * S, d = Math.hypot(px, pz), W = R * S * 2;
    c.save();
    c.fillStyle = MIS_COLOR; c.strokeStyle = '#ffffff'; c.lineWidth = 1.5;
    if (d < W / 2 - 10) {
      const k = (performance.now() / 900) % 1;
      c.save(); c.globalAlpha = 1 - k; c.strokeStyle = MIS_COLOR; c.lineWidth = 2.5;
      c.beginPath(); c.arc(px, pz, 6 + k * 14, 0, Math.PI * 2); c.stroke(); c.restore();
      c.beginPath(); c.arc(px, pz - 7, 7, 0, Math.PI * 2); c.moveTo(px - 4, pz - 4); c.lineTo(px, pz); c.lineTo(px + 4, pz - 4); c.fill(); c.stroke();
      c.font = '9px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('💬', px, pz - 7);
    } else {
      const ang = Math.atan2(pz, px), rr = W / 2 - 10;
      c.translate(Math.cos(ang) * rr, Math.sin(ang) * rr); c.rotate(ang);
      c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, 6); c.lineTo(-5, -6); c.closePath(); c.fill(); c.stroke();
    }
    c.restore();
  }
  drawCityMap(c, toScreen, s, W, H) {
    for (const p of this.markPoints()) this.drawCityPoint(c, p, toScreen, W, H);
  }
  drawCityPoint(c, p, toScreen, W, H) {
    const [x, y] = toScreen(p.x, p.z);
    if (x < -30 || y < -30 || x > W + 30 || y > H + 30) return;
    c.save();
    c.fillStyle = MIS_COLOR; c.strokeStyle = '#ffffff'; c.lineWidth = 2;
    c.beginPath(); c.arc(x, y - 12, 11, 0, Math.PI * 2); c.moveTo(x - 6, y - 5); c.lineTo(x, y + 1); c.lineTo(x + 6, y - 5); c.fill(); c.stroke();
    c.font = '13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('💬', x, y - 12);
    const label = 'Misión · ' + nameOf(p.who);
    c.font = '800 11px system-ui, sans-serif'; c.lineWidth = 3; c.strokeStyle = '#ffffffe6'; c.fillStyle = '#b0125e';
    c.strokeText(label, x, y + 12); c.fillText(label, x, y + 12);
    c.restore();
  }

  // para probar: salta al lugar de la misión que sigue (o al destino del paso actual)
  debugGo() {
    const a = this.active, st = a && a.m.steps[a.i];
    const p = st && st.to ? this.places[st.to] : this.markPoint();
    return p ? { x: p.x, z: p.z } : null;
  }
}
