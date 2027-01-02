// Ambiente de la calle según la zona, todo sintetizado con Web Audio (sin grabaciones ni three.js).
// Cada zona tiene su mezcla: el centro pita y silba (el vigilante de tránsito, la campana de la iglesia, el
// murmullo de la gente); el barrio popular ladra, canta el gallo al amanecer y tiene el parlante de un vecino
// que se oye a través de la pared; las ciudadelas del norte, pájaros, la campanita del heladero y alguna
// alarma de carro; Samborondón y la Vía a la Costa, pájaros y aspersores; el monte, chicharras y ranas.
// De noche, con el toque de queda, la ciudad se calla y pasa algún helicóptero o una sirena lejana.
// audio.js lo arma y lo llama cada cuadro; todo sale por el canal de ambiente (volumen propio).

import { ClubSound } from './discoteca.js';
import { GusanitoSound } from './gusanitosonido.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = Math.random;
const pick = (a) => a[Math.floor(R() * a.length)];

// peso de cada sonido por zona (0 = no suena)
export const PERFILES = {
  centro: { rumor: 1, pitos: 1, gente: 1, perros: 0.15, pajaros: 0.45, silbato: 1, campana: 1, alarma: 0.5, parlante: 0.15, gallo: 0, heladero: 0.5, aspersor: 0, moto: 0.7, chicharra: 0, rana: 0, avion: 0.5, bus: 1 },
  popular: { rumor: 0.6, pitos: 0.5, gente: 0.9, perros: 1, pajaros: 0.7, silbato: 0, campana: 0.3, alarma: 0.2, parlante: 1, gallo: 1, heladero: 0.6, aspersor: 0, moto: 1, chicharra: 0.1, rana: 0.3, avion: 0.4, bus: 0.6 },
  medio: { rumor: 0.5, pitos: 0.4, gente: 0.7, perros: 0.5, pajaros: 1, silbato: 0.1, campana: 0.2, alarma: 0.7, parlante: 0.25, gallo: 0.1, heladero: 0.9, aspersor: 0.2, moto: 0.4, chicharra: 0.2, rana: 0.2, avion: 0.8, bus: 0.5 },
  alto: { rumor: 0.28, pitos: 0.1, gente: 0.5, perros: 0.25, pajaros: 1.4, silbato: 0, campana: 0, alarma: 0.3, parlante: 0, gallo: 0, heladero: 0.2, aspersor: 1, moto: 0.1, chicharra: 0.5, rana: 0.5, avion: 0.3, bus: 0.1 },
  mixto: { rumor: 0.6, pitos: 0.5, gente: 0.8, perros: 0.5, pajaros: 0.8, silbato: 0.2, campana: 0.2, alarma: 0.4, parlante: 0.4, gallo: 0.3, heladero: 0.5, aspersor: 0, moto: 0.6, chicharra: 0.2, rana: 0.2, avion: 0.5, bus: 0.6 },
  monte: { rumor: 0.08, pitos: 0, gente: 0.3, perros: 0.1, pajaros: 1.8, silbato: 0, campana: 0, alarma: 0, parlante: 0, gallo: 0.15, heladero: 0, aspersor: 0, moto: 0, chicharra: 1, rana: 1, avion: 0.2, bus: 0 },
};
const KEYS = Object.keys(PERFILES.centro);

// qué perfil toca: el monte manda donde no hay calles; si no, el nivel del barrio
export function perfilDe(zone, tier, wild = 0) {
  if (wild > 0.75) return 'monte';
  if (zone === 'centro') return 'centro';
  if (zone === 'popular' || tier === 'popular') return 'popular';
  if (tier === 'alto') return 'alto';
  if (tier === 'medio' || zone === 'norte') return 'medio';
  return 'mixto';
}

// toques de bocina: [inicio, duración] en segundos
const TOQUES = [
  [[0, 0.32]],
  [[0, 0.11], [0.19, 0.13]],
  [[0, 0.09], [0.15, 0.09], [0.32, 0.5]],
  [[0, 0.7]],
  [[0, 0.14]],
];
const BOCINAS = { carro: [[392, 494], [415, 523], [349, 440], [440, 554], [370, 466]], bus: [[185, 233], [165, 208]], moto: [[740, 932], [660, 830]] };

export class Ambiente {
  constructor(audio) {
    this.a = audio;
    this.w = { ...PERFILES.mixto }; // la mezcla de ahora (se acerca de a poco a la de la zona)
    this.perfil = 'mixto';
    this.t = {}; // relojes de cada sonido
    this.count = {}; // cuántas veces sonó cada uno (para las pruebas)
    this.club = new ClubSound(this); // la música de la discoteca, cuando hay una cerca y es de noche
    this.gusanito = new GusanitoSound(this); // y la del gusanito que pasa, o en el que vas
    this.lastHour = null;
    this.babble = null; this.music = null; this.honkT = 0;
  }

  // un sonido cada tanto: el reloj corre más rápido cuanto más peso tiene
  cada(key, dt, rate, min, max, fn) {
    if (this.t[key] === undefined) this.t[key] = min * 0.4 + R() * max * 0.7;
    if (!(rate > 0)) return;
    this.t[key] -= dt * rate;
    if (this.t[key] > 0) return;
    this.t[key] = min + R() * (max - min);
    if (this.a.live > this.a.maxLive) return; // ya suenan demasiadas cosas: esta se salta
    this.count[key] = (this.count[key] || 0) + 1;
    fn();
  }

  // paneo de algo que está en (x, z) del mundo, según hacia dónde mira la cámara
  pan(env, x, z) {
    const e = env.ear;
    if (!e) return 0;
    return clamp(((x - e.x) * e.rx + (z - e.z) * e.rz) / 30, -1, 1);
  }

  update(dt, env) {
    const a = this.a, ctx = a.ctx;
    if (!ctx) return;
    const night = env.night || 0, hour = env.hour ?? 12, rain = env.rain || 0, wet = env.wet || 0;
    const sc = env.scene || {};
    const name = perfilDe(env.zone, env.tier, env.wild);
    this.perfil = name;
    const P = PERFILES[name], w = this.w, k = Math.min(1, dt * 0.35);
    for (const key of KEYS) w[key] += (P[key] - w[key]) * k;
    const curfew = hour >= 23 || hour < 5; // toque de queda (story.js)
    const dawn = hour >= 5.2 && hour < 7.6;
    const day = 1 - night;
    const dry = 1 - clamp(rain * 1.4, 0, 1); // con aguacero no canta nadie
    const t = ctx.currentTime, S = (p, v, c = 0.4) => p.setTargetAtTime(v, t, c);

    // ---- rumor de ciudad: más fuerte en el centro, casi nada en el monte y con el toque de queda ----
    const cars = sc.cars || 0;
    S(a.city.g.gain, (0.05 + 0.13 * w.rumor) * (1 - night * 0.45) * (curfew ? 0.55 : 1) * (0.75 + clamp(cars / 14, 0, 1) * 0.4), 0.8);
    S(a.city.f.frequency, 300 + w.rumor * 130, 0.8);

    // ---- murmullo de la gente que tienes cerca ----
    const peds = sc.peds || 0;
    const bab = clamp(peds / 9, 0, 1) * w.gente * 0.055 * (env.vehicle ? 0.6 : 1);
    if (!this.babble && bab > 0.004) this.babble = this.makeBabble();
    if (this.babble) S(this.babble.g.gain, bab, 0.6);

    // ---- pitos del tráfico: según los carros que hay y la zona ----
    const traf = w.pitos * (0.3 + clamp(cars / 10, 0, 1.4)) * (night > 0.5 ? 0.4 : 1) * (curfew ? 0.2 : 1);
    this.cada('pito', dt, traf, 3.5, 11, () => {
      const d = 35 + R() * 130, kind = R() < w.bus * 0.22 ? 'bus' : R() < w.moto * 0.2 ? 'moto' : 'carro';
      this.honk(kind, d, R() * 2 - 1, pick(TOQUES));
    });
    // el trancón: carros parados cerca se impacientan
    if (sc.jam > 1) this.cada('trancon', dt, clamp(sc.jam / 3, 0.4, 2) * (w.pitos + 0.3), 2.5, 6, () => this.honk('carro', 25 + R() * 50, R() * 2 - 1, pick(TOQUES)));
    // y el que tienes detrás te pita a ti
    this.honkT -= dt;
    if (sc.honk && this.honkT <= 0) {
      this.honkT = 2.4 + R() * 3.6;
      this.count.tepitan = (this.count.tepitan || 0) + 1;
      this.honk(sc.honk.big ? 'bus' : 'carro', sc.honk.d, this.pan(env, sc.honk.x, sc.honk.z), pick([TOQUES[1], TOQUES[2], TOQUES[3]]), 1.5);
    }

    // ---- motos que pasan ----
    this.cada('moto', dt, w.moto * (night > 0.5 ? 0.5 : 1) * (curfew ? 0.25 : 1) * (0.5 + dry * 0.5), 14, 40, () => this.moto());

    // ---- perros: los que pasean cerca y los del barrio (más de noche) ----
    if (sc.dog) this.cada('perroCerca', dt, 1, 6, 16, () => this.ladrido(0.05 * clamp(1 - sc.dog.d / 45, 0.2, 1), this.pan(env, sc.dog.x, sc.dog.z), 2400));
    this.cada('perro', dt, w.perros * (0.6 + night * 0.9) * (0.4 + dry * 0.6), 9, 28, () => this.ladrido(0.012 + R() * 0.02, R() * 2 - 1, 900 + R() * 900));

    // ---- gallos al amanecer ----
    this.cada('gallo', dt, dawn ? w.gallo * 1.6 : w.gallo * day * 0.12, 7, 20, () => this.gallo(0.012 + R() * 0.016, R() * 2 - 1));

    // ---- pájaros de día (coro al amanecer) y grillos de noche ----
    this.cada('pajaro', dt, w.pajaros * day * dry * (dawn ? 2.2 : 1) * (night < 0.5 ? 1 : 0), 1.6, 6.5, () => this.pajaro(day));
    this.cada('grillo', dt, night > 0.5 ? (0.5 + w.pajaros * 0.5) * (0.4 + dry * 0.6) : 0, 0.6, 2.2, () => {
      const f = 4300 + R() * 500, v = 0.02 * night, p = R() * 1.6 - 0.8;
      const out = a.panOut(a.amb, p);
      for (let i = 0; i < 3; i++) a.blip({ type: 'triangle', f0: f, f1: f * 0.98, dur: 0.035, vol: v, at: i * 0.06, out });
    });
    // chicharras en las horas de calor
    const heat = hour > 10 && hour < 16.5 ? 1 : 0;
    this.cada('chicharra', dt, w.chicharra * heat * dry * day, 9, 24, () => this.chicharra());
    // ranas: de noche junto al agua, y en cualquier lado cuando llueve o acaba de llover
    const water = clamp(1 - ((env.nearRiver ?? 999) - 20) / 160, 0, 1);
    this.cada('rana', dt, (w.rana * (0.3 + water) + wet * 0.8) * (night > 0.4 ? 1 : wet * 0.5) * (rain > 0.6 ? 0.4 : 1), 1.4, 5, () => this.rana());

    // ---- el centro: silbato del vigilante y campanas ----
    this.cada('silbato', dt, w.silbato * day * (0.4 + clamp(cars / 10, 0, 1)) * dry, 16, 45, () => this.silbato(0.012 + R() * 0.014, R() * 2 - 1));
    const h = Math.floor(hour);
    if (this.lastHour !== null && h !== this.lastHour && (h === 6 || h === 12 || h === 18) && w.campana > 0.25 && a.live <= a.maxLive) {
      this.count.campana = (this.count.campana || 0) + 1;
      this.campana(3, 0.05 * w.campana, R() * 1.2 - 0.6);
    }
    this.lastHour = h;

    // ---- las ciudadelas: heladero, alarma de carro, aspersores ----
    const tarde = hour > 9 && hour < 18.5 ? 1 : 0;
    this.cada('heladero', dt, w.heladero * tarde * dry, 35, 90, () => this.heladero(0.014 + R() * 0.014, R() * 2 - 1));
    this.cada('alarma', dt, w.alarma * (0.5 + night * 0.5) * (curfew ? 0.6 : 1), 70, 190, () => this.alarma(0.008 + R() * 0.008, R() * 2 - 1));
    const riego = (hour > 5.5 && hour < 9) || (hour > 16.5 && hour < 19) ? 1 : 0;
    this.cada('aspersor', dt, w.aspersor * riego * (wet > 0.3 ? 0 : 1), 8, 22, () => this.aspersor(0.012 + R() * 0.012, R() * 2 - 1));

    // ---- el parlante del vecino: tardes y noches del barrio, hasta el toque de queda ----
    const fiesta = hour >= 15 && hour < 23 ? 1 : hour >= 10 ? 0.3 : 0;
    if (!this.music) this.cada('parlante', dt, w.parlante * fiesta * (rain > 0.5 ? 0.3 : 1), 25, 70, () => this.startMusic(env));
    if (this.music) this.updateMusic(dt, env, w.parlante * (fiesta > 0 ? 1 : 0));

    this.club.update(dt, env);
    this.gusanito.update(dt, { ear: env.ear, vehicle: env.vehicle, gusanito: env.gusanito === undefined ? sc.gusanito : env.gusanito });

    // ---- el río: de vez en cuando la bocina de un barco ----
    this.cada('barco', dt, water > 0.5 && (env.nearRiver ?? 999) < 400 ? (curfew ? 0.3 : 1) : 0, 50, 140, () => this.barco());
    // goteras después de la lluvia
    this.cada('gotera', dt, wet > 0.35 && rain < 0.08 && !env.vehicle ? wet : 0, 0.5, 2.4, () => {
      const f = 1500 + R() * 1400;
      a.blip({ f0: f, f1: f * 0.55, dur: 0.05, vol: 0.012 + R() * 0.01, bus: a.amb, pan: R() * 1.6 - 0.8 });
    });
    // ráfagas de viento donde no hay edificios
    this.cada('viento', dt, (env.wild || 0) * 0.8 + water * 0.5 + (name === 'alto' ? 0.3 : 0), 9, 22, () => this.rafaga());

    // ---- el cielo: aviones cerca del aeropuerto; de noche, helicóptero y sirenas lejanas ----
    const ap = env.airport === undefined ? 0.35 : clamp(1.3 - env.airport / 5000, 0, 1.3);
    this.cada('avion', dt, ap * (0.4 + w.avion * 0.6) * (curfew ? 0.1 : 1), 55, 130, () => this.avion(clamp(0.5 + ap * 0.5, 0.4, 1.1)));
    this.cada('helicoptero', dt, curfew ? 1 : night > 0.6 ? 0.35 : 0, 70, 170, () => this.helicoptero());
    this.cada('sirena', dt, name === 'monte' ? 0 : curfew ? 1 : night > 0.5 ? 0.5 : 0.12, 60, 150, () => this.sirenaLejana());
  }

  // ---------- los sonidos ----------

  // bocina de otro carro: dos notas, filtrada y más baja cuanto más lejos
  honk(kind, d, pan, pat, boost = 1) {
    const a = this.a, ctx = a.ctx, t0 = ctx.currentTime + 0.02;
    const near = clamp(1 - d / 190, 0.04, 1);
    const vol = (kind === 'moto' ? 0.03 : kind === 'bus' ? 0.07 : 0.055) * near * near * boost;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + near * near * 2300;
    const g = ctx.createGain(); g.gain.value = 0;
    let end = 0;
    for (const [s, len] of pat) {
      g.gain.setValueAtTime(0, t0 + s);
      g.gain.linearRampToValueAtTime(vol, t0 + s + 0.012);
      g.gain.setValueAtTime(vol, t0 + s + len);
      g.gain.linearRampToValueAtTime(0, t0 + s + len + 0.045);
      end = Math.max(end, s + len + 0.06);
    }
    const tune = 1 + (R() - 0.5) * 0.05;
    const notes = pick(BOCINAS[kind] || BOCINAS.carro);
    notes.forEach((fq, i) => {
      const o = ctx.createOscillator(); o.type = kind === 'bus' ? 'sawtooth' : 'square'; o.frequency.value = fq * tune;
      o.connect(f); o.start(t0); o.stop(t0 + end);
      if (i === 0) a.track(o);
    });
    a.route(f.connect(g), a.amb, pan);
  }

  // una moto que cruza: zumbido que sube, pasa de un lado al otro y se va
  moto() {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime + 0.02, dur = 3.2 + R() * 1.6, dir = R() < 0.5 ? -1 : 1;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const f0 = 95 + R() * 40;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.linearRampToValueAtTime(f0 * 1.55, t + dur * 0.45);
    o.frequency.linearRampToValueAtTime(f0 * 1.25, t + dur);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(500, t); bp.frequency.linearRampToValueAtTime(1500, t + dur * 0.5); bp.frequency.linearRampToValueAtTime(600, t + dur);
    const g = ctx.createGain(), v = 0.012 + R() * 0.016;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.5); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(bp).connect(g);
    const p = a.route(g, a.amb, -dir * 0.9);
    if (p) p.pan.linearRampToValueAtTime(dir * 0.9, t + dur);
    o.start(t); o.stop(t + dur + 0.05); a.track(o);
  }

  // guau guau: diente de sierra que cae, con la boca del perro (dos formantes)
  ladrido(vol, pan, cut = 1800) {
    const a = this.a, n = 1 + Math.floor(R() * 4), base = 260 + R() * 260;
    let at = 0;
    for (let i = 0; i < n; i++) {
      const f = base * (0.92 + R() * 0.16), len = 0.07 + R() * 0.05;
      a.blip({ type: 'sawtooth', f0: f * 1.5, f1: f * 0.75, dur: len, vol, at, filter: cut, bus: a.amb, pan });
      a.burst({ type: 'bandpass', f: 1000 + R() * 500, q: 2, dur: len, vol: vol * 0.7, at, bus: a.amb, pan });
      at += len + 0.09 + R() * 0.22;
    }
  }

  // quiquiriquí: cuatro sílabas, la última larga y cayendo
  gallo(vol, pan) {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime + 0.02, base = 520 + R() * 120;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 1.6;
    const g = ctx.createGain(); g.gain.value = 0;
    const syl = [[0, 0.13, 1], [0.2, 0.12, 1.12], [0.38, 0.14, 1.3], [0.6, 0.75, 1.5]];
    for (const [s, len, m] of syl) {
      o.frequency.setValueAtTime(base * m * 0.85, t + s);
      o.frequency.linearRampToValueAtTime(base * m, t + s + 0.05);
      if (len > 0.5) o.frequency.linearRampToValueAtTime(base * 0.9, t + s + len);
      g.gain.setValueAtTime(0, t + s);
      g.gain.linearRampToValueAtTime(vol, t + s + 0.03);
      g.gain.setValueAtTime(vol, t + s + len * 0.7);
      g.gain.linearRampToValueAtTime(0, t + s + len);
    }
    o.connect(bp).connect(g); a.route(g, a.amb, pan);
    o.start(t); o.stop(t + 1.5); a.track(o);
  }

  // pájaros: trino, silbido de dos notas o arrullo de tórtola
  pajaro(day) {
    const a = this.a, kind = R(), pan = R() * 1.8 - 0.9, v = (0.012 + R() * 0.016) * clamp(day * 2, 0, 1);
    const out = a.panOut(a.amb, pan);
    if (kind < 0.5) {
      const base = 2600 + R() * 1800, n = 2 + Math.floor(R() * 4);
      for (let i = 0; i < n; i++) a.blip({ f0: base * (1 + R() * 0.3), f1: base * (0.7 + R() * 0.6), dur: 0.07 + R() * 0.06, vol: v, at: i * 0.11, out });
    } else if (kind < 0.75) {
      const base = 1900 + R() * 900;
      a.blip({ f0: base, f1: base * 1.35, dur: 0.16, vol: v, out });
      a.blip({ f0: base * 1.3, f1: base * 0.9, dur: 0.22, vol: v, at: 0.2, out });
    } else if (kind < 0.9) {
      const base = 3400 + R() * 1200, n = 6 + Math.floor(R() * 7);
      for (let i = 0; i < n; i++) a.blip({ f0: base, f1: base * 0.86, dur: 0.035, vol: v * 0.8, at: i * 0.055, out });
    } else {
      const base = 470 + R() * 80;
      a.blip({ f0: base, f1: base * 1.06, dur: 0.16, vol: v * 1.3, out });
      a.blip({ f0: base * 1.05, f1: base * 0.94, dur: 0.42, vol: v * 1.3, at: 0.24, out });
    }
  }

  // chicharra: un chirrido agudo que tiembla, sube y se apaga
  chicharra() {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime + 0.02, dur = 5 + R() * 6;
    const src = ctx.createBufferSource(); src.buffer = a.white; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200 + R() * 1800; bp.Q.value = 9;
    const trem = ctx.createGain(); trem.gain.value = 0.6;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 38 + R() * 20;
    const lg = ctx.createGain(); lg.gain.value = 0.4;
    lfo.connect(lg).connect(trem.gain);
    const g = ctx.createGain(), v = 0.02 + R() * 0.02;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.55); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(bp).connect(trem).connect(g); a.route(g, a.amb, R() * 1.6 - 0.8);
    src.start(t, R()); src.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05); a.track(src);
  }

  // croar: pulsos graves y rápidos
  rana() {
    const a = this.a, n = 1 + Math.floor(R() * 3), f = 380 + R() * 420, pan = R() * 1.8 - 0.9, v = 0.008 + R() * 0.012;
    for (let i = 0; i < n; i++) {
      const at = i * (0.28 + R() * 0.1);
      for (let p = 0; p < 6; p++) a.blip({ type: 'triangle', f0: f * 1.15, f1: f, dur: 0.028, vol: v, at: at + p * 0.034, filter: 1600, bus: a.amb, pan });
    }
  }

  // el silbato del vigilante de tránsito: dos tonos muy juntos que vibran
  silbato(vol, pan) {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime + 0.02;
    const pat = pick([[[0, 0.5]], [[0, 0.16], [0.24, 0.45]], [[0, 0.12], [0.2, 0.12], [0.4, 0.4]]]);
    const g = ctx.createGain(); g.gain.value = 0;
    let end = 0;
    for (const [s, len] of pat) {
      g.gain.setValueAtTime(0, t + s); g.gain.linearRampToValueAtTime(vol, t + s + 0.015);
      g.gain.setValueAtTime(vol, t + s + len); g.gain.linearRampToValueAtTime(0, t + s + len + 0.03);
      end = Math.max(end, s + len + 0.05);
    }
    const trem = ctx.createGain(); trem.gain.value = 0.65;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 27; const lg = ctx.createGain(); lg.gain.value = 0.35;
    lfo.connect(lg).connect(trem.gain); lfo.start(t); lfo.stop(t + end);
    for (const fq of [2850, 3010]) { const o = ctx.createOscillator(); o.frequency.value = fq; o.connect(trem); o.start(t); o.stop(t + end); if (fq === 2850) a.track(o); }
    a.route(trem.connect(g), a.amb, pan);
  }

  // campana de iglesia: parciales que no son armónicos, con cola larga
  campana(n, vol, pan) {
    const a = this.a, ctx = a.ctx, t0 = ctx.currentTime + 0.05, f = 196;
    const out = ctx.createGain(); out.gain.value = 1;
    a.route(out, a.amb, pan);
    const parts = [[0.5, 0.5, 3.2], [1, 1, 2.6], [1.19, 0.7, 2], [1.5, 0.5, 1.6], [2, 0.6, 1.3], [2.51, 0.3, 0.9], [3.01, 0.2, 0.6]];
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 1.7;
      parts.forEach(([m, amp, dec], j) => {
        const o = ctx.createOscillator(); o.frequency.value = f * m;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * amp, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
        o.connect(g).connect(out); o.start(t); o.stop(t + dec + 0.05);
        if (i === n - 1 && j === 0) a.track(o);
      });
    }
  }

  // la campanita del carrito de helados
  heladero(vol, pan) {
    const a = this.a, n = 3 + Math.floor(R() * 4), f = 2050 + R() * 300;
    const out = a.panOut(a.amb, pan);
    for (let i = 0; i < n; i++) {
      const at = i * (0.16 + (i % 2) * 0.05);
      a.blip({ f0: f, f1: f * 0.995, dur: 0.3, vol, at, out });
      a.blip({ f0: f * 2.76, f1: f * 2.74, dur: 0.12, vol: vol * 0.4, at, out });
    }
  }

  // alarma de carro a lo lejos: chirridos que suben, y luego calla
  alarma(vol, pan) {
    const a = this.a, n = 6 + Math.floor(R() * 5), mode = R() < 0.5;
    for (let i = 0; i < n; i++) {
      if (mode) a.blip({ type: 'square', f0: 900, f1: 1700, dur: 0.22, vol, at: i * 0.27, filter: 1800, bus: a.amb, pan });
      else a.blip({ type: 'square', f0: i % 2 ? 1250 : 950, f1: i % 2 ? 1250 : 950, dur: 0.24, vol, at: i * 0.27, filter: 1800, bus: a.amb, pan });
    }
  }

  // aspersor de jardín: tss tss tss… y el regreso rápido
  aspersor(vol, pan) {
    const a = this.a, n = 7 + Math.floor(R() * 5);
    const out = a.panOut(a.amb, pan);
    for (let i = 0; i < n; i++) a.burst({ type: 'highpass', f: 5200, q: 0.7, dur: 0.11, vol, at: i * 0.23, out });
    for (let i = 0; i < 9; i++) a.burst({ type: 'highpass', f: 6000, q: 0.7, dur: 0.035, vol: vol * 0.7, at: n * 0.23 + i * 0.05, out });
  }

  // bocina de barco en el río
  barco() {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime + 0.02, dur = 1.8 + R() * 1.4, v = 0.03 + R() * 0.02;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.25); g.gain.setValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.7);
    for (const fq of [98, 147]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fq; o.connect(f); o.start(t); o.stop(t + dur + 0.8); if (fq === 98) a.track(o); }
    a.route(f.connect(g), a.amb, R() * 1.4 - 0.7);
  }

  // una ráfaga de viento
  rafaga() {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime + 0.02, dur = 3 + R() * 3;
    const src = ctx.createBufferSource(); src.buffer = a.brown; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(350, t); bp.frequency.linearRampToValueAtTime(650 + R() * 300, t + dur * 0.5); bp.frequency.linearRampToValueAtTime(320, t + dur);
    const g = ctx.createGain(), v = 0.05 + R() * 0.05;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.5); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(bp).connect(g); a.route(g, a.amb, R() * 1.2 - 0.6);
    src.start(t, R()); src.stop(t + dur + 0.05); a.track(src);
  }

  // un avión que pasa por encima: ruido largo que baja de tono
  avion(k = 1) {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime + 0.02, dur = 11 + R() * 6, dir = R() < 0.5 ? -1 : 1;
    const src = ctx.createBufferSource(); src.buffer = a.brown; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(1100, t); bp.frequency.exponentialRampToValueAtTime(260, t + dur);
    const g = ctx.createGain(), v = (0.1 + R() * 0.06) * k;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.42); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(bp).connect(g);
    const p = a.route(g, a.amb, -dir * 0.7);
    if (p) p.pan.linearRampToValueAtTime(dir * 0.7, t + dur);
    src.start(t, R()); src.stop(t + dur + 0.05); a.track(src);
  }

  // helicóptero de noche: ruido grave picado por las aspas
  helicoptero() {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime + 0.02, dur = 12 + R() * 7, dir = R() < 0.5 ? -1 : 1;
    const src = ctx.createBufferSource(); src.buffer = a.brown; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
    const chop = ctx.createGain(); chop.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = 11.5 + R() * 2; const lg = ctx.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg).connect(chop.gain);
    const g = ctx.createGain(), v = 0.16 + R() * 0.1;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.5); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(lp).connect(chop).connect(g);
    const p = a.route(g, a.amb, -dir * 0.8);
    if (p) p.pan.linearRampToValueAtTime(dir * 0.8, t + dur);
    src.start(t, R()); src.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05); a.track(src);
  }

  // una sirena muy lejos
  sirenaLejana() {
    const a = this.a, ctx = a.ctx, t = ctx.currentTime + 0.02, dur = 5 + R() * 4, v = 0.006 + R() * 0.007;
    const o = ctx.createOscillator(); o.type = 'triangle';
    for (let s = 0; s < dur; s += 1.3) { o.frequency.setValueAtTime(620, t + s); o.frequency.linearRampToValueAtTime(930, t + s + 0.65); o.frequency.linearRampToValueAtTime(620, t + s + 1.3); }
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f).connect(g); a.route(g, a.amb, R() * 1.6 - 0.8);
    o.start(t); o.stop(t + dur + 0.05); a.track(o);
  }

  // murmullo de gente: ruido con forma de voz que sube y baja como las sílabas
  makeBabble() {
    const a = this.a, ctx = a.ctx;
    const src = ctx.createBufferSource(); src.buffer = a.brown; src.loop = true;
    const g = ctx.createGain(); g.gain.value = 0;
    const mix = ctx.createGain(); mix.gain.value = 0.55;
    [[420, 2.2, 3.1, 1], [1150, 2.6, 4.3, 0.7], [2300, 3, 5.2, 0.35]].forEach(([fq, q, rate, amp]) => {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q;
      const vg = ctx.createGain(); vg.gain.value = amp * 0.6;
      const lfo = ctx.createOscillator(); lfo.frequency.value = rate; const lg = ctx.createGain(); lg.gain.value = amp * 0.4;
      lfo.connect(lg).connect(vg.gain); lfo.start();
      src.connect(bp).connect(vg).connect(mix);
    });
    mix.connect(g).connect(a.amb);
    src.start(0, R());
    return { g };
  }

  // ---------- el parlante del vecino ----------
  // Una cumbia inventada que llega a través de la pared: solo el bombo, el bajo y un güiro apagado.
  // Sale de un punto fijo del barrio: al acercarte se aclara, al alejarte se pierde.
  startMusic(env) {
    const a = this.a, ctx = a.ctx, e = env.ear || { x: 0, z: 0 };
    const ang = R() * Math.PI * 2, d = 35 + R() * 45;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = a.route(lp.connect(g), a.amb, 0.001);
    this.music = { x: e.x + Math.cos(ang) * d, z: e.z + Math.sin(ang) * d, lp, g, pan, next: ctx.currentTime + 0.1, beat: 60 / (88 + R() * 14), root: 41 + Math.floor(R() * 5), left: 35 + R() * 60, bar: 0 };
  }

  updateMusic(dt, env, weight) {
    const a = this.a, ctx = a.ctx, m = this.music, t = ctx.currentTime, e = env.ear || { x: m.x, z: m.z };
    m.left -= dt;
    const d = Math.hypot(m.x - e.x, m.z - e.z);
    const near = clamp(1 - d / 130, 0, 1), on = m.left > 0 && weight > 0.2 && near > 0;
    m.g.gain.setTargetAtTime(on ? near * near * 0.22 * clamp(weight, 0, 1) : 0, t, 0.5);
    m.lp.frequency.setTargetAtTime(170 + near * near * 520, t, 0.4);
    if (m.pan) m.pan.pan.setTargetAtTime(this.pan(env, m.x, m.z), t, 0.3);
    if (!on) {
      if (m.left < -2.5 || near <= 0 || weight <= 0.2) { const g = m.g; setTimeout(() => { try { g.disconnect(); } catch { /* ya no está */ } }, 2500); this.music = null; }
      return;
    }
    if (m.next < t) m.next = t + 0.05; // el juego estuvo en pausa
    const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
    while (m.next < t + 0.5) {
      const b = m.beat, t0 = m.next, root = m.root + [0, 0, 5, 7][m.bar % 4];
      for (let i = 0; i < 4; i++) {
        this.note('sine', 95, 42, t0 + i * b, 0.16, 0.9, m.lp); // bombo
        this.note('triangle', hz(root + (i % 2 ? 7 : 0)), null, t0 + i * b + b * 0.5, b * 0.42, 0.55, m.lp); // bajo a contratiempo
        this.note('square', hz(root + 24 + (i === 3 ? 3 : 0)), null, t0 + i * b + b * 0.5, 0.05, 0.1, m.lp); // güiro apagado
        this.note('square', hz(root + 24), null, t0 + i * b + b * 0.75, 0.05, 0.08, m.lp);
      }
      m.next += b * 4; m.bar++;
    }
  }

  note(type, f0, f1, t, dur, vol, dest) {
    const ctx = this.a.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.03);
  }
}
