// Discotecas con vida propia de noche (por ahora una: Sociedad Anónima, en el rooftop del edificio Del Portal,
// src/delportal.js). Aquí va lo que comparten el modelo, el sonido y la gente, sin three.js:
//   · CLUBS: dónde está cada una, hasta dónde se oye y dónde se para la gente en la puerta;
//   · la música (ClubSound, la usa ambiente.js): dos pistas hechas con Higgsfield para este juego (sonidos.js), una de
//     electrónica (a 124) y una de ritmo de reguetón (el dembow, a 96), que se alternan. Mientras llegan, o si no llegan,
//     se tocan aquí mismo con Web Audio, con los mismos ritmos y notas inventadas: no copian ninguna canción. Lejos llega
//     solo el bombo; cerca se abre todo;
//   · la gente de la puerta (fiestaUpdate, la llama citylife.js): jóvenes vestidos de fiesta que conversan en grupos,
//     hacen fila y miran el celular. Usan la multitud de siempre (crowd.js), así que un carro los puede atropellar.
// El modelo lee de su club el pulso del bombo (club.pulse()) para que las luces vayan con la música.
import { MANGA, BASTA, PAT } from './ropa.js';
import { PISTAS, cargaPista, pistaLista, pistaCaida, tocaPista } from './sonidos.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = Math.random;
const pick = (a, rnd = R) => a[Math.floor(rnd() * a.length) % a.length];

export const CLUBS = [];
// c: { key, x, z, h (altura de la pista sobre la calle), r (hasta dónde se oye), area (anillo plano de la explanada),
//      groups: [[x, z, cuántos]], line: [[x, z, rumbo]], guard: [x, z, rumbo], walk: cuántos pasean }
export function addClub(c) {
  const i = CLUBS.findIndex((k) => k.key === c.key);
  if (i >= 0) CLUBS[i] = c; else CLUBS.push(c);
  return c;
}
// la fiesta va de las siete menos cuarto de la noche a las cinco y cuarto de la mañana
export const fiestaOn = (hour) => hour >= 18.75 || hour < 5.25;

// ======================= la ropa de fiesta =======================
const VESTIDO = ['#111111', '#c9184a', '#e84a8a', '#d4af37', '#ffffff', '#7b2cbf', '#0d9488', '#b5179e', '#e63946', '#1d3557', '#c7c9d1', '#111111'];
const FALDA = ['#111111', '#16161d', '#c7c9d1', '#7b2cbf', '#8a1c2c'];
const CAMISA = ['#111111', '#ffffff', '#f4f1e8', '#1d3557', '#3a0ca3', '#8a1c2c', '#2b2d42', '#0b4f6c', '#e9d8a6', '#d8c3a5'];
const PANTALON = ['#111111', '#16161d', '#1f2430', '#2b2d42', '#22223b', '#e9e4d8'];
const TACON = ['#111111', '#c9184a', '#d4af37', '#ffffff', '#c7c9d1'];
const CARTERA = ['#111111', '#d4af37', '#c9184a', '#c7c9d1', '#ffffff'];
// viste de fiesta a una persona de randomLook (crowd.js); queda marcada como ya vestida para que la calle no la cambie
export function vestirFiesta(L, rnd = R) {
  const ch = (p) => rnd() < p;
  Object.assign(L, { pat: 0, trim: '#111111', sleeve: MANGA.CORTA, crop: 0, hem: BASTA.LARGO, slim: true, stripe: false, sole: false, skirt: null,
    hat: null, hatCol: '#111111', glasses: false, team: null, longSkirt: false, shawl: null, poncho: null, necklace: null, indig: false, belly: 0, stoop: 0, pace: 1 });
  if (L.fem) {
    const r = rnd();
    if (r < 0.55) { L.skirt = L.shirt = L.pants = pick(VESTIDO, rnd); L.hem = BASTA.NADA; L.sleeve = MANGA.SIN; } // vestido corto
    else if (r < 0.8) { L.shirt = pick(VESTIDO, rnd); L.pat = PAT.TOP; L.crop = 1.235; L.sleeve = MANGA.SIN; L.skirt = L.pants = pick(FALDA, rnd); L.hem = BASTA.NADA; } // top y falda
    else { L.shirt = pick(VESTIDO, rnd); L.pat = PAT.TOP; L.crop = 1.235; L.sleeve = MANGA.SIN; L.pants = pick(PANTALON, rnd); } // top y pantalón
    L.shoe = pick(TACON, rnd);
    if (ch(0.85)) L.hairStyle = 'long';
    L.acc = ch(0.45) ? 'bag' : null; L.accCol = pick(CARTERA, rnd); L.holdStrap = L.acc === 'bag' && ch(0.6);
  } else {
    L.shirt = pick(CAMISA, rnd); L.sleeve = ch(0.6) ? MANGA.LARGA : MANGA.TRES4; if (ch(0.15)) { L.pat = PAT.POLO; L.sleeve = MANGA.CORTA; }
    L.pants = pick(PANTALON, rnd);
    if (ch(0.35)) { L.shoe = '#f2f2f2'; L.sole = true; } else L.shoe = pick(['#111111', '#1c1410', '#2b1c14'], rnd);
    L.acc = null; L.holdStrap = false; L.beard = ch(0.4); if (L.hairStyle === 'none') L.hairStyle = 'short';
  }
  L.phone = ch(0.75);
  L.idles = ['rest', 'look', 'look'];
  if (L.phone) L.idles.push('phone', 'phone', 'call');
  L.walkText = false; L.fixed = {}; L.dressed = true; L.fiesta = true;
  return L;
}
// el guardia de la puerta: traje oscuro
function vestirGuardia(L) {
  vestirFiesta(L, R);
  Object.assign(L, { fem: false, shirt: '#111317', pants: '#111317', pat: PAT.TRAJE, trim: '#111111', sleeve: MANGA.LARGA, shoe: '#111111', sole: false, skirt: null, crop: 0, hem: BASTA.LARGO, acc: null, phone: false, idles: ['rest', 'look'], hairStyle: 'short' });
  return L;
}

// ======================= la gente de la puerta =======================
// life: CityLife (citylife.js). La gente entra a su lista de parques y plazas (life.park): así se posa, se cae si
// la atropellan y se va cuando el jugador se aleja, igual que la de una plaza.
export function fiestaUpdate(life, dt, px, pz, dens = 1, randomLook) {
  if (!CLUBS.length || !randomLook) return;
  const dn = life.traffic && life.traffic.daynight, on = fiestaOn(dn ? dn.hour : 12);
  for (const c of CLUBS) {
    if (!c.area) continue;
    const st = c.st || (c.st = { people: [], t: 0 });
    for (let i = st.people.length - 1; i >= 0; i--) if (!life.park.includes(st.people[i])) st.people.splice(i, 1); // los que ya se fueron
    if (!on) {
      // amanece: se van de a uno
      if (st.people.length && (st.t -= dt) <= 0) {
        st.t = 0.5;
        const p = st.people.pop(), i = life.park.indexOf(p);
        if (i >= 0) life.park.splice(i, 1);
        life.crowd.remove(p.h);
      }
      continue;
    }
    const d = Math.hypot(c.x - px, c.z - pz);
    if (st.people.length || d > 210) continue;
    const k = clamp(dens, 0.45, 1.25);
    const put = (x, z, heading, mode, look, act) => {
      if (life.crowd.full) return null;
      const h = life.crowd.add(look);
      if (!h) return null;
      if (act) h.act = act;
      const p = { h, a: c.area, mode, pos: { x, z }, heading, speed: 0.7 + R() * 0.35, target: null, idle: R() * 4, sit: 0, swing: 0, bob: 0, down: 0, home: { x, z }, fiesta: true };
      life.park.push(p); st.people.push(p);
      return p;
    };
    const joven = () => vestirFiesta(randomLook(R, { kind: R() < 0.52 ? 'woman' : 'man' }));
    // grupos que conversan
    for (const [gx, gz, n0] of c.groups || []) {
      const n = Math.max(2, Math.round(n0 * k));
      for (let j = 0; j < n; j++) {
        const ang = (j / n) * Math.PI * 2 + R() * 0.5, rr = 0.75 + n * 0.09 + R() * 0.15;
        const x = gx + Math.cos(ang) * rr, z = gz + Math.sin(ang) * rr;
        put(x, z, Math.atan2(gz - z, gx - x), 'stand', joven(), 'talk');
      }
    }
    // la fila de la puerta y el guardia
    const line = (c.line || []).slice(0, Math.max(2, Math.round((c.line || []).length * k)));
    for (const [x, z, a] of line) put(x + (R() - 0.5) * 0.25, z + (R() - 0.5) * 0.25, a + (R() - 0.5) * 0.5, 'stand', joven(), null);
    if (c.guard) put(c.guard[0], c.guard[1], c.guard[2], 'stand', vestirGuardia(randomLook(R, { kind: 'man' })), 'look');
    // y unos pocos que pasean por la explanada
    for (let j = 0; j < Math.round((c.walk || 0) * k); j++) {
      const q = life.randomIn(c.area, 10);
      if (q) put(q.x, q.z, R() * 6.28, 'walk', joven(), null);
    }
  }
}

// ======================= la música =======================
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
const ESTILOS = {
  // electrónica: cuatro tiempos de bombo, platillo a contratiempo, bajo que bombea y un arpegio
  electro: { bpm: 124, bars: 16, prog: [0, 0, -4, -2], arp: [0, 3, 7, 12, 7, 3, 10, 7] },
  // reguetón: el dembow (bombo en cada tiempo, caja en 3-3-2), bajo largo y un motivo corto
  dembow: { bpm: 96, bars: 12, prog: [0, 0, -4, -5], mot: [[0, 12], [3, 15], [6, 14], [10, 12], [12, 10]] },
};
// la grabación de cada estilo, y cuánto suena al lado de la fabricada
const GRABADAS = { electro: 'house', dembow: 'perreo' }, FUERZA = 0.85;
// cuánto suena la discoteca (0 a 1): la música de una misión la baja un rato (musica.js)
export const clubVol = { k: 1 };
export class ClubSound {
  constructor(amb) { this.amb = amb; this.s = null; this.count = 0; }

  start(club) {
    const a = this.amb.a, ctx = a.ctx;
    const inp = ctx.createGain(); inp.gain.value = 1;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; lp.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.value = 0;
    const bass = ctx.createBiquadFilter(); bass.type = 'lowpass'; bass.frequency.value = 380; bass.Q.value = 0.9;
    bass.connect(inp);
    const pan = a.route(inp.connect(lp).connect(g), a.amb, 0.001);
    const s = { club, inp, lp, g, bass, pan, next: ctx.currentTime + 0.12, step: 0, bar: 0, style: R() < 0.5 ? 'electro' : 'dembow', root: 45 + Math.floor(R() * 4), kicks: [], off: 0, rec: null, hasta: ctx.currentTime + 6 };
    club.pulse = () => {
      if (!a.ctx || a.ctx.state !== 'running' || this.s !== s) return -1;
      const now = a.ctx.currentTime, K = s.kicks;
      while (K.length > 1 && K[1] <= now) K.shift();
      return K.length && K[0] <= now ? Math.exp(-(now - K[0]) * 7) : 0;
    };
    club.style = () => (this.s === s ? s.style : null);
    this.count++;
    return s;
  }

  stop() {
    const s = this.s;
    if (!s) return;
    this.s = null;
    s.club.pulse = null; s.club.style = null;
    const g = s.g;
    if (s.rec) s.rec.src.stop(this.amb.a.ctx.currentTime + 1.4);
    setTimeout(() => { try { g.disconnect(); } catch { /* ya no está */ } }, 1500);
  }

  update(dt, env) {
    const a = this.amb.a, ctx = a.ctx, e = env.ear;
    if (!ctx || !e || !CLUBS.length) return;
    let club = null, bd = Infinity;
    for (const c of CLUBS) { const d = Math.hypot(c.x - e.x, c.z - e.z); if (d < bd) { bd = d; club = c; } }
    const on = fiestaOn(env.hour ?? 12) && bd < club.r;
    if (this.s && this.s.club !== club) this.stop();
    if (!this.s) { if (!on) return; this.s = this.start(club); }
    const s = this.s, t = ctx.currentTime;
    // la pista está arriba: desde la calle nunca se está «pegado» al parlante
    const d = Math.hypot(bd, (club.h || 0) * 0.6), near = clamp(1 - d / club.r, 0, 1);
    s.near = near;
    s.g.gain.setTargetAtTime(on ? (0.02 + near ** 1.7) * 0.42 * clubVol.k : 0, t, 0.6);
    s.lp.frequency.setTargetAtTime(130 + near ** 2.2 * 6200, t, 0.5); // lejos, solo el bombo y el bajo
    if (s.pan) s.pan.pan.setTargetAtTime(this.amb.pan(env, club.x, club.z) * 0.7, t, 0.3);
    if (!on) { s.off += dt; if (s.off > 3) this.stop(); return; }
    s.off = 0;
    if (!s.rec && s.next < t) { s.next = t + 0.06; s.kicks.length = 0; } // el juego estuvo en pausa
    while (!this.graba(s, t) && s.next < t + 0.35) this.tick(s);
  }

  // la pista grabada del estilo que toca. Devuelve false si hay que tocar la fabricada
  graba(s, t) {
    const a = this.amb.a, ctx = a.ctx;
    if (!s.rec) {
      if (s.step || s.bar) return false; // un tramo fabricado ya empezado se termina
      const cual = GRABADAS[s.style], buf = pistaLista(cual);
      if (!buf) { cargaPista(ctx, cual); return t < s.hasta && !pistaCaida(ctx, cual); } // recién llegaste: un momento, que ya baja
      this.pone(s, cual, buf, s.next);
    }
    const r = s.rec, P = PISTAS[r.cual], beat = 60 / P.bpm;
    // los bombos, para las luces: el tramo que se repite dura un número entero de tiempos, así que la cuenta sigue derecho
    while (r.t0 + P.golpe + r.n * beat < t + 0.35) { const k = r.t0 + P.golpe + r.n++ * beat; if (k > t - 0.5) s.kicks.push(k); if (s.kicks.length > 12) s.kicks.shift(); }
    // después de una pasada entera entra la otra, cuando haya llegado; mientras tanto, esta se repite
    const queda = r.t0 + P.vuelta[1] - t;
    if (queda < 20) {
      const otro = s.style === 'electro' ? 'dembow' : 'electro', cual = GRABADAS[otro], buf = pistaLista(cual);
      if (!buf) cargaPista(ctx, cual);
      else if (queda < 0.1) {
        const compas = 4 * beat, en = r.t0 + P.golpe + Math.ceil((t + 0.1 - r.t0 - P.golpe) / compas) * compas; // en el primer tiempo de un compás
        r.g.gain.setTargetAtTime(0, en, 0.5); r.src.stop(en + 4);
        while (s.kicks.length && s.kicks[s.kicks.length - 1] >= en) s.kicks.pop();
        s.style = otro;
        this.pone(s, cual, buf, en);
      }
    }
    return true;
  }
  pone(s, cual, buf, en) {
    const ctx = this.amb.a.ctx, g = ctx.createGain();
    g.gain.value = FUERZA; g.connect(s.inp);
    cargaPista(ctx, cual); // (la deja como la última usada)
    s.rec = { cual, g, n: 0, ...tocaPista(ctx, cual, buf, g, 0, en) };
  }

  // un paso (semicorchea) del compás
  tick(s) {
    const E = ESTILOS[s.style], st = s.step, t = s.next, sd = 60 / E.bpm / 4;
    const root = s.root + E.prog[s.bar % 4], fill = s.bar === E.bars - 1; // el último compás anuncia el cambio
    if (s.style === 'electro') {
      const build = s.bar % 8 >= 4; // cada ocho compases entra el arpegio
      if (st % 4 === 0) this.kick(s, t, 1);
      if (st % 4 === 2) { this.hat(s, t, 0.2, 0.12); this.bass(s, t, root - 12, sd * 1.7, 0.5); }
      else if (st % 2 === 1) this.hat(s, t, 0.07, 0.03);
      if (st === 4 || st === 12) this.clap(s, t, 0.3);
      if (build && st !== 0 && st !== 8) { const n = E.arp[(st + s.bar * 3) % E.arp.length]; this.lead(s, t, root + 12 + n, sd * 0.8, 0.07, 'sawtooth'); }
      if (st === 0 && s.bar % 4 === 0) for (const n of [0, 3, 7]) this.lead(s, t, root + 12 + n, sd * 6, 0.035, 'sawtooth'); // acorde largo
      if (fill && st >= 8) this.hat(s, t, 0.1 + (st - 8) * 0.02, 0.05);
    } else {
      if (st % 4 === 0) this.kick(s, t, 0.95);
      if (st === 3 || st === 6 || st === 11 || st === 14) this.snare(s, t, st === 6 || st === 14 ? 0.5 : 0.36);
      if (st % 2 === 0) this.hat(s, t, 0.06, 0.03);
      if (st === 0) this.sub(s, t, root - 12, sd * 5.5, 0.6);
      if (st === 8) this.sub(s, t, root - 12 + (s.bar % 2 ? 7 : 0), sd * 3.5, 0.5);
      if (st === 14) this.sub(s, t, root - 12 + 3, sd * 1.6, 0.4);
      if (s.bar % 4 >= 2 || s.bar >= 8) for (const [at, n] of E.mot) if (at === st) this.lead(s, t, root + n, sd * 2.2, 0.085, 'square');
      if (fill && st >= 12) this.snare(s, t, 0.3);
    }
    s.next += sd;
    if (++s.step >= 16) {
      s.step = 0;
      if (++s.bar >= E.bars) { s.bar = 0; s.style = s.style === 'electro' ? 'dembow' : 'electro'; s.root = 43 + Math.floor(R() * 6); }
    }
  }

  osc(s, type, f0, f1, t, dur, vol, dest, attack = 0.006) {
    const ctx = this.amb.a.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || s.inp); o.start(t); o.stop(t + dur + 0.03);
  }
  noise(s, t, type, f, q, dur, vol) {
    const a = this.amb.a, ctx = a.ctx, src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = a.white; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl).connect(g).connect(s.inp); src.start(t, R() * 1.2); src.stop(t + dur + 0.03);
  }
  kick(s, t, v) { s.kicks.push(t); if (s.kicks.length > 12) s.kicks.shift(); this.osc(s, 'sine', 150, 44, t, 0.24, v, null, 0.003); this.osc(s, 'triangle', 320, 90, t, 0.04, v * 0.25, null, 0.002); }
  snare(s, t, v) { this.noise(s, t, 'bandpass', 1900, 0.8, 0.13, v); this.osc(s, 'triangle', 210, 130, t, 0.08, v * 0.5); }
  clap(s, t, v) { this.noise(s, t, 'bandpass', 1300, 1.1, 0.11, v); this.noise(s, t + 0.012, 'bandpass', 1500, 1.1, 0.09, v * 0.7); }
  hat(s, t, v, dur) { if ((s.near || 0) < 0.25) return; this.noise(s, t, 'highpass', 7200, 0.7, dur, v); } // lejos no llega: no se crea
  bass(s, t, n, dur, v) { this.osc(s, 'sawtooth', hz(n), null, t, dur, v, s.bass, 0.012); }
  sub(s, t, n, dur, v) { this.osc(s, 'sine', hz(n) * 1.06, hz(n), t, dur, v, null, 0.01); this.osc(s, 'triangle', hz(n + 12), null, t, dur * 0.5, v * 0.18, s.bass, 0.01); }
  lead(s, t, n, dur, v, type) { if ((s.near || 0) < 0.3) return; this.osc(s, type, hz(n), null, t, dur, v, null, 0.008); }
}
