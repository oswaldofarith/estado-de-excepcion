// Trabajos con vehículos: bombero (camión cisterna), paramédico (ambulancia) y taxista (taxi amarillo).
// Subido a uno de ellos, J (o el botón «Trabajo») empieza el turno: llega una llamada con su destino
// marcado en el minimapa y un tiempo para cumplirla. Cada trabajo cumplido paga (economy.js) y, mientras
// sigas en el turno, llega el siguiente. J otra vez deja el trabajo.
//  · Incendio: llega con el camión, detente cerca y el chorro de agua apaga el fuego.
//  · Paciente: recógelo en la vereda y llévalo a la emergencia del hospital más cercano, sin golpes.
//  · Taxi: recoge al pasajero que hace señas y llévalo a su destino; cobras la carrera y la propina.
// Los puntos salen de jobspots.json (veredas de toda la ciudad, armado por build-services.mjs).
import { cualquiera, viste3d } from './personaje.js';
import { heightAt } from './terrain.js';
import { pisoEn } from './suelo.js';
import { pickSpot, firePay, ambPay, taxiFare, money$ } from './economy.js';
import { AMB_SPOTS } from './ambulance.js';
import { JobMarks } from './jobmarks.js';

const KIND = {
  fire: { icon: '🚒', title: 'Bombero', veh: 'el camión de bomberos' },
  amb: { icon: '🚑', title: 'Ambulancia', veh: 'la ambulancia' },
  taxi: { icon: '🚕', title: 'Taxista', veh: 'un taxi' },
};
export const jobKind = (v) => (!v ? null : v.fire ? 'fire' : v.amb ? 'amb' : v.t && v.t.taxi ? 'taxi' : null);
// nada de esperar al jugador en una cuesta que su vehículo no sube (los más pesados llegan a un 28 %)
const llano = ([x, z]) => Math.max(Math.abs(heightAt(x + 7, z) - heightAt(x - 7, z)), Math.abs(heightAt(x, z + 7) - heightAt(x, z - 7))) / 14 < 0.24;
const escapeHTML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtD = (d) => (d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toLocaleString('es-EC', { maximumFractionDigits: 1 }) + ' km');
const fmtT = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };

// dónde termina el aviso del celular (hud.js lo deja en --aviso-fin del body); '' si no hay aviso a la vista
const avisoFin = () => { const st = document.body && document.body.style; return st && st.getPropertyValue ? st.getPropertyValue('--aviso-fin') : ''; };

export class Jobs {
  constructor(scene, world, traffic, landmarks, wallet, damage) {
    this.scene = scene; this.world = world; this.traffic = traffic; this.lm = landmarks; this.wallet = wallet; this.damage = damage;
    this.data = null; this.hud = null; this.player = null;
    this.shift = null; // 'fire' | 'amb' | 'taxi' mientras estás de turno
    this.job = null; this.wait = 0; this.t = 0; this.bumpCool = 0;
    this.done = 0; this.earned = 0;
    this.people = [];
    this.marks = new JobMarks(scene); // flecha sobre el cliente y luz en el destino
    this.camera = null; // main.js
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyJ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !this.player) return;
      const map = document.getElementById('map'), start = document.getElementById('start');
      if ((map && !map.classList.contains('hidden')) || (start && !start.classList.contains('hidden'))) return;
      this.toggle();
    });
  }

  async load() {
    try {
      const r = await fetch('./data/jobspots.json');
      if (r.ok) this.data = await r.json();
    } catch (e) { console.warn('jobspots.json', e); }
  }

  setHUD(hud) {
    this.hud = hud;
    this.panel = document.getElementById('job');
    this.btn = document.getElementById('btn-job');
    if (this.btn) this.btn.addEventListener('click', () => this.toggle());
    this.marks.bindArrow();
  }

  touch() { return document.body.classList.contains('touch'); }
  sector(x, z) { const s = this.hud && this.hud.sectors ? this.hud.sectors.at(x, z) : ''; return s || ''; }
  place(sp) { const sec = this.sector(sp.x, sp.z); return [sp.street, sec].filter(Boolean).join(', ') || 'la dirección marcada'; }

  // ---------- J o el botón ----------
  toggle() {
    if (this.shift) return this.endShift('Dejaste el trabajo');
    // durante una misión (missions.js) no se empieza un turno
    const busy = this.blocked && this.blocked();
    if (busy) { if (busy !== 'busy' && this.hud) this.hud.toast(`<b>Trabajos</b>${busy}`, 4); return; }
    const v = this.player && this.player.vehicle;
    const k = jobKind(v);
    if (!k) {
      this.hud && this.hud.toast('<b>Trabajos</b>Súbete a un camión de bomberos (en las estaciones B), a una ambulancia (en los hospitales H) o a un taxi amarillo y presiona J para trabajar.', 6);
      return;
    }
    if (!this.data) { this.hud && this.hud.toast('<b>Trabajos</b>Todavía se están cargando las direcciones. Prueba en un momento.', 3); return; }
    if (v.dead) { this.hud && this.hud.toast('<b>Trabajos</b>Este vehículo está destrozado. Busca otro.', 3); return; }
    this.shift = k; this.done = 0; this.earned = 0;
    this.next();
  }
  endShift(msg) {
    const sum = this.done ? ` Hiciste ${this.done} ${this.done === 1 ? 'trabajo' : 'trabajos'} y ganaste ${money$(this.earned)}.` : '';
    this.clearJob();
    this.shift = null; this.wait = 0;
    if (msg && this.hud) this.hud.toast(`<b>${msg}</b>${sum.trim() || 'Cuando quieras, vuelve a presionar J en un vehículo de trabajo.'}`, 5);
  }
  clearJob() {
    const j = this.job;
    if (j) {
      for (const p of j.people || []) this.removePerson(p);
      if (this.hud && this.hud.dest && this.hud.dest.job) this.hud.setDest(null);
    }
    this.marks.hide();
    this.job = null;
  }

  // ---------- una llamada nueva ----------
  next() {
    this.clearJob();
    const p = this.player, k = this.shift, x = p.pos.x, z = p.pos.z;
    let j = null;
    if (k === 'fire') {
      const sp = pickSpot(this.data, x, z, 300, 1400, true, Math.random, llano);
      if (!sp) return this.endShift('No hay llamadas ahora');
      const d = Math.hypot(sp.fx - x, sp.fz - z);
      j = { kind: k, stage: 'go', sp, tx: sp.fx, tz: sp.fz, dist: d, total: 45 + d / 8, put: 0, fire: 1, people: [] };
      j.left = j.total;
      j.where = this.place(sp);
      j.maxPay = firePay(d, j.total, j.total);
      this.say(`<b>🚒 ¡Incendio!</b>Una casa se quema en ${escapeHTML(j.where)}, a ${fmtD(d)}. Llega en ${fmtT(j.total)} y detente cerca para apagarlo. Paga hasta ${money$(j.maxPay)}.`, 7);
    } else if (k === 'amb') {
      const sp = pickSpot(this.data, x, z, 300, 1300, false, Math.random, llano);
      if (!sp) return this.endShift('No hay llamadas ahora');
      const d = Math.hypot(sp.x - x, sp.z - z);
      j = { kind: k, stage: 'pickup', sp, tx: sp.x, tz: sp.z, dist: d, total: 40 + d / 8, bumps: 0, people: [] };
      j.left = j.total;
      j.where = this.place(sp);
      this.say(`<b>🚑 Emergencia</b>Una persona necesita ayuda en ${escapeHTML(j.where)}, a ${fmtD(d)}. Recógela antes de ${fmtT(j.total)} y llévala al hospital.`, 7);
    } else {
      const sp = pickSpot(this.data, x, z, 80, 450, false, Math.random, llano);
      if (!sp) return this.endShift('No hay pasajeros ahora');
      const d = Math.hypot(sp.x - x, sp.z - z);
      j = { kind: k, stage: 'pickup', sp, tx: sp.x, tz: sp.z, dist: d, total: 60 + d / 7, bumps: 0, people: [] };
      j.left = j.total;
      j.where = this.place(sp);
      this.say(`<b>🚕 Pasajero</b>Te espera en ${escapeHTML(j.where)}, a ${fmtD(d)}. Detente a su lado para que se suba.`, 6);
    }
    this.job = j;
    this.mark();
  }
  mark() {
    const j = this.job;
    if (!j || !this.hud) return;
    const going = j.stage === 'deliver' || j.stage === 'ride';
    const name = going ? j.destName : j.kind === 'fire' ? 'Incendio · ' + j.where : (j.kind === 'amb' ? 'Paciente · ' : 'Pasajero · ') + j.where;
    // en el minimapa: amarillo donde está la persona, verde donde se la deja (el incendio, como siempre)
    const look = j.kind === 'fire' ? null : going ? 'drop' : 'pick';
    this.hud.setDest({ x: j.tx, z: j.tz, name, job: true, look });
    if (!look) this.marks.hide();
    else if (look === 'pick') this.marks.show('pick', j.sp.x, j.sp.z, 2, j.kind === 'amb' ? '🚑' : '🙋');
    else this.marks.show('drop', j.tx, j.tz, Math.min(25, (j.reach || 25) * 0.8), '🏁');
  }
  say(html, secs = 5) { if (this.hud) this.hud.toast(html, secs); }
  pay(amount, html) {
    this.wallet.add(amount);
    this.done++; this.earned += amount;
    if (this.onPay) this.onPay(amount); // avance de la partida (main.js, save.js)
    this.say(html + (this.shift ? `<br><small>${this.touch() ? 'Toca «Trabajo»' : 'J'} para dejar el turno; la siguiente llamada llega en unos segundos.</small>` : ''), 6);
    this.clearJob();
    this.wait = 5;
  }
  fail(html) {
    this.say(html, 6);
    this.clearJob();
    this.wait = 6;
  }

  // ---------- personas en la vereda ----------
  // gente de la multitud con su cuerpo 3D (personaje.js): el herido, tendido; quien lo acompaña, llamando y haciendo señas;
  // el pasajero, parando el taxi con el brazo
  addPerson(x, z, h, lying = false, hail = false) {
    const p = { h: cualquiera(this.traffic, x, z), x, z, a: h, lying, hail, t: 0, viste: 0 };
    if (p.h && hail) p.h.gesto = 'taxi';
    this.people.push(p);
    this.posaPersona(p, 0);
    return p;
  }
  posaPersona(p, dt) {
    const h = p.h, T = this.traffic, pl = this.player;
    if (!h || h.i < 0) return;
    if (!p.lying && !p.hail) h.act = pl && Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < 70 ? 'avisa' : 'call';
    T.crowd.pose(h, p.x, pisoEn(p.x, p.z), p.z, p.a, 0, 0, p.lying ? 1 : 0);
    // de lejos, su figura de siempre; de cerca, su modelo (peatones3d.reparte se lo quita al alejarse y no se lo pone a los caídos)
    if (!h.m3 && (p.viste -= dt) <= 0) { p.viste = 0.4; if (!pl || Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < 55) viste3d(T, h, p.x, p.z); }
  }
  removePerson(p) {
    if (!p) return;
    if (p.h) { p.h.gesto = null; this.traffic.crowd.remove(p.h); p.h = null; }
    this.people = this.people.filter((q) => q !== p);
  }
  // en la vereda, mirando hacia la calle
  sideOf(sp, off = 0) {
    const ux = Math.cos(sp.h), uz = Math.sin(sp.h);
    return { x: sp.x + ux * off, z: sp.z + uz * off };
  }

  // ---------- cada cuadro (después de damage.update) ----------
  update(dt, player) {
    this.player = player;
    const v = player.vehicle, k = jobKind(v);
    // el botón Trabajo aparece en un vehículo de trabajo o durante el turno
    if (this.btn) {
      this.btn.classList.toggle('hidden', !k && !this.shift);
      this.btn.classList.toggle('on', !!this.shift);
      const lbl = this.shift ? 'Dejar' : 'Trabajo';
      if (this.btn.dataset.l !== lbl) { this.btn.dataset.l = lbl; this.btn.innerHTML = `💼<span class="lbl">${lbl}</span>`; }
    }
    if (this.hud) this.hud.jobState = this.shift ? 'on' : k ? 'can' : '';
    if (k && k !== this.lastK && !this.shift && this.hud) this.hud.flash(this.touch() ? 'Toca «Trabajo» para trabajar de ' + KIND[k].title.toLowerCase() : 'J para trabajar de ' + KIND[k].title.toLowerCase(), 4);
    this.lastK = k;
    for (const p of this.people) this.posaPersona(p, dt);
    if (this.job) this.marks.update(dt, this.camera, player.pos);
    if (!this.shift) { this.paintPanel(); return; }
    if (!this.job) {
      this.wait -= dt;
      if (this.wait <= 0) this.next();
      this.paintPanel();
      return;
    }
    const j = this.job;
    const px = player.pos.x, pz = player.pos.z;
    const d = Math.hypot(j.tx - px, j.tz - pz);
    const right = k === j.kind;
    const slow = v && v.absSpeed < 1.6;
    // golpes con el paciente o el pasajero a bordo
    this.bumpCool -= dt;
    if (v && v === j.veh && v.impact > 6 && this.bumpCool <= 0) { j.bumps++; this.bumpCool = 0.6; if (this.hud) this.hud.flash(j.kind === 'amb' ? '¡Cuidado con el paciente!' : '¡Cuidado, el pasajero se queja!', 1.5); }
    if (j.veh && j.veh.dead && (j.stage === 'deliver' || j.stage === 'ride')) return this.fail(`<b>El vehículo quedó destrozado</b>${j.kind === 'amb' ? 'Otra ambulancia se llevó al paciente.' : 'El pasajero se bajó sin pagar.'} Sin pago.`);
    if (j.stage !== 'deliver' && j.stage !== 'ride') j.left -= dt;

    if (j.kind === 'fire') {
      this.burn(dt, j, px, pz);
      const inRange = right && d < 30 && v.absSpeed < 2.5;
      if (inRange) {
        j.stage = 'spray';
        j.put += dt / 7;
        j.fire = Math.max(0, 1 - j.put);
        this.spray(dt, v, j);
        if (j.put >= 1) {
          const amount = firePay(j.dist, j.left, j.total);
          return this.pay(amount, `<b>🚒 ¡Fuego apagado! +${money$(amount)}</b>Los vecinos te aplauden.`);
        }
      } else if (j.stage === 'spray') j.stage = 'go';
      if (j.left <= 0) return this.fail('<b>🚒 Llegaste tarde</b>Otra unidad apagó el incendio. Sin pago.');
      if (j.stage === 'go' && right && d < 60 && !this.near60) { this.near60 = true; this.hud && this.hud.flash('Detente cerca del fuego para echarle agua', 3); }
      if (d > 80) this.near60 = false;
    } else if (j.stage === 'pickup') {
      // la persona aparece al acercarse
      if (!j.people.length && d < 320) {
        if (j.kind === 'amb') {
          j.people.push(this.addPerson(j.sp.x, j.sp.z, j.sp.h + Math.PI / 2, true));
          const s = this.sideOf(j.sp, 1.6);
          j.people.push(this.addPerson(s.x + Math.cos(j.sp.h + Math.PI / 2) * 1.2, s.z + Math.sin(j.sp.h + Math.PI / 2) * 1.2, j.sp.h + Math.PI));
        } else j.people.push(this.addPerson(j.sp.x, j.sp.z, j.sp.h + Math.PI, false, true));
      }
      if (right && d < (j.kind === 'amb' ? 11 : 9) && slow) {
        j.board = (j.board || 0) + dt;
        if (this.hud) this.hud.flash(j.kind === 'amb' ? 'Subiendo al paciente…' : 'El pasajero se está subiendo…', 0.5);
        if (j.board > (j.kind === 'amb' ? 2.5 : 1.5)) this.board(j, v);
      } else j.board = 0;
      if (j.left <= 0) return this.fail(j.kind === 'amb' ? '<b>🚑 Tardaste mucho</b>Otra ambulancia atendió la emergencia. Sin pago.' : '<b>🚕 Se fue</b>El pasajero se cansó de esperar y tomó otro taxi.');
    } else {
      // con el paciente o el pasajero a bordo, hasta el destino
      const reach = j.reach || 25;
      if (v === j.veh && d < reach && v.absSpeed < 2) {
        if (j.kind === 'amb') {
          const amount = ambPay(j.dist + j.dist0, j.left, j.total, j.bumps);
          return this.pay(amount, `<b>🚑 Paciente entregado +${money$(amount)}</b>${j.bumps ? `Llegó en ${escapeHTML(j.destName)}, aunque con ${j.bumps} ${j.bumps === 1 ? 'golpe' : 'golpes'} en el camino.` : `Llegó a tiempo a ${escapeHTML(j.destName)}.`}`);
        }
        const f = taxiFare(j.dist, j.left > 0, j.bumps);
        const amount = f.fare + f.tip;
        return this.pay(amount, `<b>🚕 Carrera cobrada +${money$(amount)}</b>${money$(f.fare)} de la carrera${f.tip ? ` y ${money$(f.tip)} de propina` : j.left <= 0 ? ', sin propina por la demora' : j.bumps ? ', sin propina por los golpes' : ''}.`);
      }
      j.left -= dt;
      if (j.kind === 'amb' && j.left <= 0) return this.fail('<b>🚑 No llegaste a tiempo</b>Otra ambulancia se hizo cargo del traslado. Sin pago.');
      if (v !== j.veh && !j.leftWarn) { j.leftWarn = true; this.hud && this.hud.flash(j.kind === 'amb' ? 'El paciente sigue en tu ambulancia' : 'Tu pasajero sigue en el taxi', 3); }
      if (v === j.veh) j.leftWarn = false;
    }
    this.paintPanel(d);
  }

  // el paciente o el pasajero ya está adentro: ahora el destino
  board(j, v) {
    for (const p of j.people) this.removePerson(p);
    j.people = [];
    j.veh = v; j.bumps = 0; j.dist0 = j.dist;
    if (j.kind === 'amb') {
      // la emergencia del hospital más cercano (o el centro del hospital si no tiene puesto de ambulancias)
      let best = null, bd = Infinity;
      for (const i of this.lm.info) {
        if (i.kind !== 'hosp') continue;
        const d = Math.hypot(i.x - j.sp.x, i.z - j.sp.z);
        if (d < bd) { bd = d; best = i; }
      }
      if (!best) return this.fail('<b>🚑 Sin hospital</b>No encontré un hospital en el mapa.');
      let tx = best.x, tz = best.z, reach = Math.min(90, Math.max(40, best.r * 0.6));
      let sd = Infinity;
      for (const s of AMB_SPOTS) { const dd = Math.hypot(s.x - best.x, s.z - best.z); if (dd < 220 && dd < sd) { sd = dd; tx = s.x; tz = s.z; reach = 28; } }
      j.tx = tx; j.tz = tz; j.reach = reach; j.destName = best.name;
      j.dist = Math.hypot(tx - v.pos.x, tz - v.pos.z);
      j.total = 45 + j.dist / 8; j.left = j.total;
      j.stage = 'deliver';
      this.say(`<b>🚑 Paciente a bordo</b>Llévalo a ${escapeHTML(best.name)}, a ${fmtD(j.dist)}, en menos de ${fmtT(j.total)}. Maneja con cuidado: cada golpe descuenta.`, 6);
    } else {
      const sp = pickSpot(this.data, j.sp.x, j.sp.z, 600, 2600, false, Math.random, llano);
      if (!sp) return this.fail('<b>🚕 Sin destino</b>El pasajero cambió de idea.');
      j.tx = sp.x; j.tz = sp.z; j.reach = 16;
      j.destName = this.place(sp);
      j.dist = Math.hypot(sp.x - v.pos.x, sp.z - v.pos.z);
      j.total = 50 + j.dist / 8; j.left = j.total;
      j.stage = 'ride';
      const f = taxiFare(j.dist, true, 0);
      this.say(`<b>🚕 «Lléveme a ${escapeHTML(j.destName)}»</b>${fmtD(j.dist)} en línea recta. La carrera sale ${money$(f.fare)}, con propina si llegas en ${fmtT(j.total)} y sin golpes.`, 6);
    }
    this.mark();
  }

  // ---------- fuego y agua ----------
  burn(dt, j, px, pz) {
    const fx = j.tx, fz = j.tz, d = Math.hypot(fx - px, fz - pz);
    if (d > 420 || j.fire <= 0) return;
    const y = j.fy ?? (j.fy = heightAt(fx, fz));
    const D = this.damage, lo = D.lowSpec ? 0.55 : 1, I = j.fire;
    // llamas en la fachada
    j.fa = (j.fa || 0) + dt * (d < 260 ? (14 + 40 * I) * lo : 0);
    while (j.fa >= 1) {
      j.fa -= 1;
      const hot = Math.random();
      D.flames.emit(fx + (Math.random() - 0.5) * 5, y + 0.6 + Math.random() * 4.5 * I, fz + (Math.random() - 0.5) * 5,
        (Math.random() - 0.5) * 0.8, 1.8 + Math.random() * 2.2, (Math.random() - 0.5) * 0.8,
        1.1 + I * 1.6 + Math.random() * 0.6, -0.5, 0.5 + Math.random() * 0.6, 1, 0.22 + hot * 0.5, 0.03 + hot * 0.08, 0.45 + hot * 0.3, 1.2, -2.5);
    }
    // columna de humo, que se ve desde lejos
    j.sa = (j.sa || 0) + dt * (3 + 9 * I) * lo;
    while (j.sa >= 1) {
      j.sa -= 1;
      const c = j.stage === 'spray' ? 0.55 + Math.random() * 0.2 : 0.1 + Math.random() * 0.08;
      D.smoke.emit(fx + (Math.random() - 0.5) * 4, y + 5 + Math.random() * 2, fz + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 1, 3 + Math.random() * 2, (Math.random() - 0.5) * 1,
        2.4 + I * 2, 3.5, 3.5 + Math.random() * 2, c, c, c, 0.55, 0.6, -0.5);
    }
    // el chisporroteo del fuego suena (audio.js)
    if (I > 0 && (!D.nearFire || d < D.nearFire.d)) D.nearFire = { d, i: I };
  }
  spray(dt, v, j) {
    const D = this.damage;
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    const ox = v.pos.x + ch * (v.t.L * 0.32), oz = v.pos.z + sh * (v.t.L * 0.32), oy = v.y + v.t.H + 0.4;
    const ty = (j.fy ?? heightAt(j.tx, j.tz)) + 2 + Math.random() * 2;
    j.wa = (j.wa || 0) + dt * (D.lowSpec ? 30 : 55);
    while (j.wa >= 1) {
      j.wa -= 1;
      const tx = j.tx + (Math.random() - 0.5) * 3, tz = j.tz + (Math.random() - 0.5) * 3;
      const dist = Math.hypot(tx - ox, tz - oz), T = Math.max(0.35, dist / 20), g = 9;
      D.water.emit(ox, oy, oz, (tx - ox) / T, (ty - oy) / T + 0.5 * g * T, (tz - oz) / T,
        0.45 + Math.random() * 0.3, 0.9, T * (0.95 + Math.random() * 0.15), 0.72, 0.86, 1, 0.85, 0, g);
    }
    // vapor blanco donde pega el agua
    j.va = (j.va || 0) + dt * 6;
    while (j.va >= 1) {
      j.va -= 1;
      D.smoke.emit(j.tx + (Math.random() - 0.5) * 3, ty, j.tz + (Math.random() - 0.5) * 3, 0, 1.5 + Math.random(), 0, 1.5, 2.5, 2, 0.9, 0.92, 0.95, 0.4, 0.8, -0.3);
    }
  }

  // ---------- panel de arriba ----------
  paintPanel(d) {
    if (!this.panel) return;
    this.pt = (this.pt || 0) + 1;
    const on = !!this.shift;
    this.panel.classList.toggle('hidden', !on);
    document.body.classList.toggle('job-on', on);
    // el aviso del celular (hud.js) avisa dónde termina con --aviso-fin: si cambió, se reacomoda en este cuadro
    // (también al pasar de los botones al teclado o al revés, en una PC con pantalla táctil)
    const fin = avisoFin(), tactil = this.touch();
    if (this.pt % 8 && fin === this.lastFin && tactil === this.lastTouch) return;
    this.lastFin = fin; this.lastTouch = tactil;
    this.placeTouch(tactil, on);
    if (!on) return;
    const K = KIND[this.shift], j = this.job;
    let task = '', meta = '';
    if (!j) task = 'Esperando la siguiente llamada…';
    else {
      const v = this.player.vehicle, right = jobKind(v) === j.kind;
      if (j.kind === 'fire') task = j.stage === 'spray' ? `Apagando el fuego · ${Math.round(j.put * 100)}%` : `Incendio en ${j.where}`;
      else if (j.stage === 'pickup') task = (j.kind === 'amb' ? 'Recoge al paciente en ' : 'Recoge al pasajero en ') + j.where;
      else task = (j.kind === 'amb' ? 'Lleva al paciente a ' : 'Lleva al pasajero a ') + j.destName;
      if (!right && !(j.veh && v === j.veh)) task += ` · necesitas ${KIND[j.kind].veh}`;
      const showT = !(j.kind === 'taxi' && j.stage === 'ride' && j.left <= 0);
      meta = `${d !== undefined ? fmtD(d) : ''}${showT ? ` · ⏱ ${fmtT(j.left)}` : ' · sin propina'}`;
    }
    const html = `<b>${K.icon} ${K.title}</b><span class="task">${escapeHTML(task)}</span>${meta ? `<span class="meta">${meta}</span>` : ''}`;
    if (html !== this.lastHTML) { this.lastHTML = html; this.panel.innerHTML = html; }
    this.panel.classList.toggle('late', !!(j && j.left < 20 && !(j.kind === 'taxi' && j.stage === 'ride')));
  }
  // en el celular el panel va debajo del bloque de arriba (dinero, alerta), que cambia de alto, y la pista debajo de los dos.
  // Mientras se ve un aviso (nombre de un lugar, etc.; sale bajo el dinero, hud.js), todo esto va debajo del aviso.
  placeTouch(touch, on) {
    const hint = document.getElementById('hint'), place = document.getElementById('place');
    if (!touch || !place || !place.getBoundingClientRect) {
      if (this.placed) { this.panel.style.top = ''; if (hint) hint.style.top = ''; const mis = document.getElementById('mis'); if (mis) mis.style.top = ''; this.placed = false; }
      return;
    }
    let y = place.getBoundingClientRect().bottom + 8;
    const fin = parseFloat(avisoFin());
    if (fin > y) y = fin;
    if (on) { this.panel.style.top = Math.round(y) + 'px'; y = this.panel.getBoundingClientRect().bottom + 8; }
    // el panel de la misión (missions.js) va en el mismo lugar
    const mis = document.getElementById('mis');
    if (mis && !mis.classList.contains('hidden')) { mis.style.top = Math.round(y) + 'px'; y = mis.getBoundingClientRect().bottom + 8; }
    if (hint) hint.style.top = Math.round(y) + 'px';
    this.placed = true;
  }
}
