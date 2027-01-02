// Radio del carro: cinco emisoras inventadas, con música que se compone y se toca en el navegador
// (Web Audio) y locutores con frases escritas para el juego. No usa grabaciones ni canciones reales.
// Suena solo dentro de un vehículo. R o el botón 📻 pasan a la emisora siguiente y Q vuelve a la anterior;
// después de la última viene «radio apagada». Si el navegador tiene una voz en español, los locutores
// hablan con ella; si no, sus frases salen escritas debajo del nombre de la emisora.
// En Admin → Radio (adminradio.js) se agregan frases y diálogos propios y se suben canciones: las subidas se
// alternan con las compuestas, y el locutor las presenta mientras se cargan. Sin nada agregado, todo sigue igual.

import { Talker, AM_SEGMENTS } from './radio-talk.js';
import { radioPrefs } from './radioprefs.js';
import { decode, gainFor } from './radioaudio.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CH = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10] };
const SC = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pc = (m) => ((m % 12) + 12) % 12;

function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

// ---------- composición ----------
function scaleNotes(key, scale, lo, hi) {
  const out = [];
  for (let m = lo; m <= hi; m++) if (scale.includes(pc(m - key))) out.push(m);
  return out;
}
const chordPcs = (key, ch) => CH[ch[1]].map((i) => pc(key + ch[0] + i));

// Melodía para un ciclo de la progresión: [[compás, paso, nota midi, duración en pasos], ...].
// Dos motivos rítmicos que se alternan, las notas fuertes caen en notas del acorde y el último compás
// descansa en la tónica. Así suena a canción y no a notas al azar.
function melody(r, { key, scale, prog, rhythms, lo, hi, end, beat }) {
  const notes = scaleNotes(key, scale, lo, hi);
  let i = Math.floor(notes.length / 2);
  const motif = [pick(r, rhythms), pick(r, rhythms)];
  const out = [];
  prog.forEach((ch, bar) => {
    const last = bar === prog.length - 1;
    const rh = last && end ? end : motif[bar % 2];
    const tones = chordPcs(key, ch);
    rh.forEach(([st, du], k) => {
      const strong = st % beat === 0 || k === 0;
      if (last && k === rh.length - 1) {
        // cierre: la tónica más cercana
        let best = i, bd = 99;
        notes.forEach((n, j) => { if (pc(n - key) === 0 && Math.abs(j - i) < bd) { bd = Math.abs(j - i); best = j; } });
        i = best;
      } else if (strong) {
        const dir = r() < 0.5 ? -1 : 1;
        let best = i, bd = 99;
        for (let d = -3; d <= 3; d++) {
          const j = i + d * dir;
          if (j >= 0 && j < notes.length && tones.includes(pc(notes[j])) && Math.abs(d) < bd) { bd = Math.abs(d); best = j; }
        }
        i = best;
      } else {
        // paso a paso, con tendencia a volver al centro del registro
        const pull = i > notes.length * 0.65 ? -1 : i < notes.length * 0.35 ? 1 : r() < 0.5 ? -1 : 1;
        i = clamp(i + pull * (r() < 0.75 ? 1 : 2), 0, notes.length - 1);
      }
      out.push([bar, st, notes[i], du]);
    });
  });
  return out;
}

// ---------- emisoras ----------
// Cada emisora sabe hacer una canción nueva (song), tocar un paso (play), la cortina de su locutor (sting)
// y el fondo suave mientras habla (bed). Los pasos son semicorcheas en 4/4 o corcheas en el pasillo (3/4).
const SALSA = {
  id: 'salsa', name: 'Salsa Brava', freq: '97.3 FM', genre: 'Salsa', bpm: 186, steps: 16, beat: 4, gain: 1,
  rev: 0.18, dly: 0,
  titles: ['Sabor del Astillero', 'Te espero en la Bahía', 'Mi Guayaquil de noche', 'Calle Panamá', 'Bajando el cerro', 'Malecón caliente', 'Puerto de amores', 'Clave y aguaje', 'Conga en la Atarazana', 'La vecina del quinto piso'],
  artists: ['La Sonora del Estero', 'Orquesta Aguaje', 'Los Duros del Astillero', 'Combo Salitral', 'Henry Clavijo y su Orquesta', 'La Brava del Puerto'],
  progs: [
    { scale: 'major', prog: [[0, 'M'], [5, 'M'], [7, '7'], [5, 'M']] },
    { scale: 'harm', prog: [[0, 'm'], [5, 'm'], [7, '7'], [0, 'm']] },
    { scale: 'harm', prog: [[0, 'm'], [10, 'M'], [8, 'M'], [7, '7']] },
    { scale: 'major', prog: [[0, 'M'], [7, '7'], [7, '7'], [0, 'M']] },
  ],
  song(r) {
    const p = pick(r, this.progs), key = 55 + Math.floor(r() * 7);
    const rh = [[[0, 2], [2, 2], [4, 3], [8, 2], [10, 2], [12, 4]], [[2, 2], [4, 2], [6, 4], [10, 2], [12, 2], [14, 2]], [[0, 3], [3, 3], [6, 2], [10, 2], [12, 4]], [[0, 2], [4, 2], [6, 2], [8, 6], [14, 2]]];
    const end = [[0, 4], [6, 2], [8, 8]];
    const base = { key, scale: SC[p.scale], prog: p.prog, beat: 4, end };
    return {
      key, prog: p.prog, scale: p.scale,
      a: melody(r, { ...base, rhythms: rh, lo: key - 5, hi: key + 9 }),
      b: melody(r, { ...base, rhythms: rh, lo: key + 5, hi: key + 19 }),
      sections: [['intro', 4], ['A', 8], ['B', 8], ['A', 8], ['B', 12], ['outro', 4]],
    };
  },
  play(e, s, bar, st, t, sec) {
    const cyc = bar % s.prog.length, ch = s.prog[cyc], root = s.key + ch[0], next = s.prog[(cyc + 1) % s.prog.length];
    const full = sec !== 'intro' || bar >= 2;
    // clave de son 2-3
    const clave = bar % 2 === 0 ? [4, 8] : [0, 6, 12];
    if (clave.includes(st)) e.clave(t, 0.16);
    // congas: tumbao con el golpe seco en el 2 y las abiertas en el 4
    if (st === 4) e.conga(t, 330, 0.16, true, -0.3);
    if (st === 12 || st === 14) e.conga(t, st === 12 ? 215 : 175, 0.2, false, -0.3);
    if (st % 4 === 2) e.conga(t, 260, 0.05, false, -0.3);
    if (sec === 'B' || sec === 'outro') { if (st % 4 === 0) e.cowbell(t, st % 8 === 0 ? 0.13 : 0.08, 0.25); }
    else if (full && st % 2 === 0) e.bongo(t, st % 8 === 0 ? 0.09 : 0.05, 0.35);
    if (full && st % 2 === 0) e.shaker(t, st % 4 === 0 ? 0.04 : 0.025);
    // bajo tumbao: quinta en el «y» del 2 y la raíz del acorde que viene en el 4
    if (full) {
      if (st === 6) e.bass(t, root - 24 + 7, 5 * e.step, 0.24);
      if (st === 12) e.bass(t, s.key + next[0] - 24, 4 * e.step, 0.26);
      if (bar === 2 && st === 0) e.bass(t, root - 24, 6 * e.step, 0.26);
    }
    // piano montuno (dos compases)
    const M = 'L.CL.C.CL.CL.CLC';
    const k = (bar % 2) * 8 + st / 2;
    if (st % 2 === 0 && M[k] !== '.') {
      const tones = CH[ch[1]];
      if (M[k] === 'L') e.piano(t, [root, root + 12], 0.07, 0.2);
      else e.piano(t, tones.slice(1).map((i) => root + 12 + i), 0.05, 0.2);
    }
    // melodía: trombones en la estrofa, trompetas (a dos voces) en el coro
    const mel = sec === 'A' ? s.a : sec === 'B' || sec === 'outro' ? s.b : null;
    if (mel) for (const [b, ss, n, du] of mel) {
      if (b !== cyc || ss !== st) continue;
      if (sec === 'A') e.brass(t, n - 12, du * e.step, 0.07, 'low');
      else {
        e.brass(t, n, du * e.step, 0.06, 'high');
        const sn = scaleNotes(s.key, SC[s.scale], n - 5, n - 1);
        if (sn.length) e.brass(t, sn[Math.max(0, sn.length - 2)], du * e.step, 0.04, 'high');
      }
    }
    if (sec === 'outro' && bar === e.songBars - 1 && st === 0) e.piano(t, [root - 12, root, root + 4, root + 7, root + 12], 0.1, 1.2);
  },
  sting(e, s, st, t) {
    if (st === 0) { e.brass(t, s.key + 12, e.step * 2, 0.08, 'high'); e.brass(t, s.key + 16, e.step * 2, 0.06, 'high'); e.cowbell(t, 0.12); }
    if (st === 4) { e.brass(t, s.key + 19, e.step * 6, 0.08, 'high'); e.brass(t, s.key + 24, e.step * 6, 0.06, 'high'); e.conga(t, 215, 0.2, false); }
  },
  bed(e, s, bar, st, t) {
    const clave = bar % 2 === 0 ? [4, 8] : [0, 6, 12];
    if (clave.includes(st)) e.clave(t, 0.1);
    if (st === 12 || st === 14) e.conga(t, st === 12 ? 215 : 175, 0.1, false, -0.3);
    if (st === 0 && bar % 2 === 0) e.pad(t, CH[s.prog[0][1]].map((i) => s.key + i), e.step * 30, 0.025);
  },
};

const PERREO = {
  id: 'perreo', name: 'Perreo del Puerto', freq: '104.1 FM', genre: 'Reguetón', bpm: 94, steps: 16, beat: 4, gain: 1,
  rev: 0.12, dly: 0.28,
  titles: ['Perimetral', 'Bajo el puente', 'Calor de treinta y tres', 'Pa\'l Guasmo', 'Me tienes en visto', 'Malecón a las tres', 'Sin retén', 'Aguacero', 'La del carro rojo', 'Garúa'],
  artists: ['Kilo Manglar', 'La Jefa Marisol', 'DJ Garúa', 'Mono Flow', 'Bebé Estero', 'Los Primos del Puerto'],
  progs: [
    { scale: 'minor', prog: [[0, 'm'], [8, 'M'], [3, 'M'], [10, 'M']] },
    { scale: 'minor', prog: [[0, 'm'], [10, 'M'], [8, 'M'], [10, 'M']] },
    { scale: 'minor', prog: [[0, 'm'], [5, 'm'], [8, 'M'], [7, 'M']] },
    { scale: 'minor', prog: [[0, 'm'], [3, 'M'], [10, 'M'], [5, 'm']] },
  ],
  song(r) {
    const p = pick(r, this.progs), key = 57 + Math.floor(r() * 6);
    const rh = [[[0, 2], [3, 1], [6, 2], [10, 2], [12, 2]], [[0, 1], [2, 1], [3, 2], [6, 1], [8, 3], [12, 1], [14, 2]], [[2, 2], [4, 2], [8, 2], [11, 3]], [[0, 3], [3, 3], [6, 4], [12, 2], [14, 2]]];
    const base = { key, scale: SC.minor, prog: p.prog, beat: 4, end: [[0, 3], [3, 3], [8, 8]] };
    return {
      key, prog: p.prog, scale: 'minor',
      a: melody(r, { ...base, rhythms: rh, lo: key + 7, hi: key + 19 }),
      b: melody(r, { ...base, rhythms: rh, lo: key + 12, hi: key + 24 }),
      sections: [['intro', 4], ['A', 8], ['B', 8], ['A', 8], ['B', 8], ['outro', 4]],
    };
  },
  play(e, s, bar, st, t, sec) {
    const cyc = bar % s.prog.length, ch = s.prog[cyc], root = s.key + ch[0];
    const drums = sec !== 'intro' || bar >= 2;
    if (st === 0) e.pad(t, CH[ch[1]].map((i) => root + i), 16 * e.step, sec === 'intro' ? 0.03 : 0.022, sec === 'intro' ? 900 : 1500);
    if (st % 2 === 0) e.hat(t, st % 4 === 2 ? 0.05 : 0.03, false, 0.25);
    if ((sec === 'B') && st % 2 === 1 && bar % 4 === 3 && st > 8) e.hat(t, 0.03, false, 0.25);
    if (!drums) { if (bar === 1 && st >= 8) e.riser(t, e.step, (st - 8) / 8); return; }
    if (st % 4 === 0) e.kick(t, 0.5);
    if (st === 3 || st === 6 || st === 11 || st === 14) e.snare(t, 0.22, true);
    if (st === 0) e.bass808(t, root - 24, 2.6 * e.step, 0.36);
    if (st === 6) e.bass808(t, root - 24, 1 * e.step, 0.28);
    if (st === 8) e.bass808(t, root - 24 + (ch[1] === 'm' ? 7 : 7), 2.5 * e.step, 0.32);
    if (st === 14) e.bass808(t, root - 12, 1.5 * e.step, 0.24);
    const mel = sec === 'A' ? s.a : sec === 'B' ? s.b : null;
    if (mel) for (const [b, ss, n, du] of mel) if (b === cyc && ss === st) e.lead(t, n, du * e.step, sec === 'B' ? 0.06 : 0.05);
    if (sec === 'B' && bar % 4 === 3 && st >= 12) e.riser(t, e.step, (st - 12) / 4);
  },
  sting(e, s, st, t) {
    if (st === 0) { e.kick(t, 0.5); e.bass808(t, s.key - 24, 8 * e.step, 0.36); e.lead(t, s.key + 12, e.step * 2, 0.06); }
    if (st === 3 || st === 6) e.lead(t, s.key + (st === 3 ? 15 : 19), e.step * 2, 0.06);
    if (st === 3 || st === 6 || st === 11 || st === 14) e.snare(t, 0.18, true);
  },
  bed(e, s, bar, st, t) {
    if (st % 4 === 0) e.kick(t, 0.22);
    if (st % 2 === 0) e.hat(t, 0.02, false, 0.25);
    if (st === 0 && bar % 2 === 0) e.pad(t, CH.m.map((i) => s.key + i), 30 * e.step, 0.02, 800);
  },
};

const MANGLAR = {
  id: 'manglar', name: 'Sabor Manglar', freq: '101.5 FM', genre: 'Cumbia y tropical', bpm: 100, steps: 16, beat: 4, gain: 1,
  rev: 0.15, dly: 0,
  titles: ['La cumbia del cangrejo', 'Aguaje y sabor', 'Morena del manglar', 'Baila la ceiba', 'Pescador de amores', 'Cumbia de la Bahía', 'El chifle', 'Lancha de la Puná'],
  artists: ['Los Caimanes del Estero', 'Sabor Isleño', 'La Sonora Manglareña', 'Los Hermanos Ceibo', 'Grupo Pelícano'],
  progs: [
    { scale: 'major', prog: [[0, 'M'], [7, '7'], [7, '7'], [0, 'M']] },
    { scale: 'major', prog: [[0, 'M'], [5, 'M'], [7, '7'], [0, 'M']] },
    { scale: 'harm', prog: [[0, 'm'], [7, '7'], [7, '7'], [0, 'm']] },
    { scale: 'harm', prog: [[0, 'm'], [5, 'm'], [7, '7'], [0, 'm']] },
  ],
  song(r) {
    const p = pick(r, this.progs), key = 60 + Math.floor(r() * 7);
    const rh = [[[0, 2], [2, 2], [4, 2], [6, 2], [8, 4], [12, 4]], [[0, 3], [3, 1], [4, 2], [6, 2], [8, 2], [10, 2], [12, 4]], [[2, 2], [4, 2], [6, 2], [8, 2], [10, 6]], [[0, 4], [4, 2], [6, 2], [8, 3], [11, 1], [12, 4]]];
    const base = { key, scale: SC[p.scale], prog: p.prog, beat: 4, end: [[0, 2], [2, 2], [4, 12]] };
    return {
      key, prog: p.prog, scale: p.scale,
      a: melody(r, { ...base, rhythms: rh, lo: key, hi: key + 12 }),
      b: melody(r, { ...base, rhythms: rh, lo: key + 4, hi: key + 16 }),
      sections: [['intro', 4], ['A', 8], ['B', 8], ['A', 8], ['B', 8], ['outro', 4]],
    };
  },
  play(e, s, bar, st, t, sec) {
    const cyc = bar % s.prog.length, ch = s.prog[cyc], root = s.key + ch[0];
    // güiro: largo en el tiempo y dos cortos
    const b4 = st % 4;
    if (b4 === 0) e.guiro(t, 0.11, 0.06);
    else if (b4 === 2 || b4 === 3) e.guiro(t, 0.035, 0.045);
    if (sec === 'intro' && bar < 2) {
      const mel = s.a;
      for (const [b, ss, n, du] of mel) if (b === cyc && ss === st) e.accordion(t, n, du * e.step, 0.05);
      return;
    }
    if (st === 0 || st === 8) e.kick(t, 0.28);
    if (st === 4 || st === 12) e.conga(t, 190, 0.2, false, 0.25);
    if (st === 14) e.conga(t, 300, 0.08, true, 0.25);
    if (sec === 'B' && st % 4 === 2) e.timbal(t, 0.06);
    // bajo: raíz en el 1, quinta en el 3, y una nota de paso
    if (st === 0) e.bass(t, root - 24, 5 * e.step, 0.34);
    if (st === 8) e.bass(t, root - 24 + 7, 3 * e.step, 0.3);
    if (st === 11) e.bass(t, root - 24 + 7, 1.5 * e.step, 0.2);
    // guitarra rítmica a contratiempo
    if (st % 4 === 2) e.chop(t, CH[ch[1]].map((i) => root + i), 0.04);
    const mel = sec === 'A' || sec === 'intro' ? s.a : s.b;
    for (const [b, ss, n, du] of mel) if (b === cyc && ss === st) e.accordion(t, n, du * e.step, sec === 'B' ? 0.06 : 0.055);
    if (sec === 'outro' && bar === e.songBars - 1 && st === 0) e.accordion(t, s.key + 12, e.step * 8, 0.06);
  },
  sting(e, s, st, t) {
    if (st % 4 === 0) e.guiro(t, 0.1, 0.06);
    if (st === 0 || st === 2 || st === 4) e.accordion(t, s.key + [0, 4, 7][st / 2], e.step * 2, 0.06);
    if (st === 6) e.accordion(t, s.key + 12, e.step * 8, 0.06);
  },
  bed(e, s, bar, st, t) {
    const b4 = st % 4;
    if (b4 === 0) e.guiro(t, 0.1, 0.035);
    else if (b4 === 2 || b4 === 3) e.guiro(t, 0.035, 0.025);
    if (st === 4 || st === 12) e.conga(t, 190, 0.1, false, 0.25);
  },
};

const LAGRIMON = {
  id: 'lagrimon', name: 'Radio Lagrimón', freq: '90.9 FM', genre: 'Pasillo y rocola', bpm: 104, steps: 6, beat: 2, gain: 8.5,
  rev: 0.3, dly: 0,
  titles: ['Lágrimas en el estero', 'Las Peñas de mi recuerdo', 'Garúa de olvido', 'Faro de mi soledad', 'Otra copa, compadre', 'Río que se lleva', 'Mi barrio del Astillero', 'Ceniza de amor', 'Carta sin remitente'],
  artists: ['Julián del Cerro', 'La Voz del Faro', 'Dúo Las Peñas', 'Rosita del Carmen', 'Trío Mangle Rojo'],
  progs: [
    { prog: [[0, 'm'], [0, 'm'], [5, 'm'], [5, 'm'], [7, '7'], [7, '7'], [0, 'm'], [0, 'm']] },
    { prog: [[0, 'm'], [0, 'm'], [8, 'M'], [8, 'M'], [7, '7'], [7, '7'], [0, 'm'], [7, '7']] },
    { prog: [[0, 'm'], [7, '7'], [7, '7'], [0, 'm'], [5, 'm'], [0, 'm'], [7, '7'], [0, 'm']] },
  ],
  song(r) {
    const p = pick(r, this.progs), key = 62 + Math.floor(r() * 6);
    const rh = [[[0, 1], [1, 1], [2, 1], [3, 1], [4, 2]], [[0, 2], [2, 1], [3, 1], [4, 1], [5, 1]], [[0, 3], [3, 1], [4, 2]], [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1]]];
    const base = { key, scale: SC.harm, prog: p.prog, beat: 2, end: [[0, 6]] };
    const bprog = [[3, 'M'], [3, 'M'], [10, '7'], [10, '7'], [3, 'M'], [3, 'M'], [7, '7'], [7, '7']];
    return {
      key, prog: p.prog, scale: 'harm', bprog,
      a: melody(r, { ...base, rhythms: rh, lo: key + 7, hi: key + 22 }),
      b: melody(r, { ...base, prog: bprog, scale: SC.minor, rhythms: rh, lo: key + 10, hi: key + 24, end: [[0, 2], [2, 2], [4, 2]] }),
      run: Array.from({ length: 12 }, (_, i) => i),
      sections: [['intro', 4], ['A', 16], ['B', 8], ['A', 16], ['outro', 2]],
    };
  },
  play(e, s, bar, st, t, sec) {
    const prog = sec === 'B' ? s.bprog : s.prog;
    const cyc = bar % prog.length, ch = prog[cyc], root = s.key + ch[0];
    if (sec === 'intro') {
      // la entrada típica: el requinto baja por la escala en corcheas
      const sn = scaleNotes(s.key, SC.harm, s.key + 7, s.key + 26).reverse();
      const n = sn[(bar * 6 + st) % sn.length];
      e.pluck(t, n, 0.16, 0.9, 0.2);
      if (st === 0) e.pluck(t, s.key - 12, 0.2, 1.6, -0.2);
      return;
    }
    // acompañamiento: bajo en el 1 y rasgueo en el 2 y medio y el 3
    const low = (n) => (n - 24 >= 40 ? n - 24 : n - 12);
    if (st === 0) e.pluck(t, low(root), 0.24, 1.4, -0.2);
    if (st === 2 && bar % 2 === 1) e.pluck(t, low(root + 7), 0.14, 0.9, -0.2);
    if (st === 3 || st === 4) e.strum(t, CH[ch[1]].map((i) => root + i - 12), st === 3 ? 0.08 : 0.06);
    const mel = sec === 'B' ? s.b : s.a;
    for (const [b, ss, n, du] of mel) if (b === cyc && ss === st) {
      e.pluck(t, n, 0.2, 0.5 + du * e.step, 0.2);
      if (sec === 'B') e.pluck(t, n - 4, 0.09, 0.5 + du * e.step, 0.3);
    }
    if (sec === 'outro' && st === 0) e.strum(t, [s.key - 12, s.key - 5, s.key, s.key + 3, s.key + 7], 0.12, 2.5);
  },
  sting(e, s, st, t) {
    const sn = [12, 11, 8, 7, 3, 2].map((i) => s.key + i);
    e.pluck(t, sn[st], 0.18, 0.9, 0.2);
    if (st === 0) e.strum(t, [s.key - 12, s.key - 5, s.key, s.key + 3], 0.1, 2);
  },
  bed(e, s, bar, st, t) {
    if (st === 0) e.pluck(t, s.key - 12 + (bar % 2 ? 7 : 0) - 12, 0.12, 1.4, -0.2);
    if (st === 3 || st === 4) e.strum(t, [s.key - 12, s.key - 9, s.key - 5].map((n) => n + (bar % 4 >= 2 ? 5 : 0)), 0.035);
  },
};

const ESTERO = {
  id: 'estero', name: 'La Voz del Estero', freq: '1220 AM', genre: 'Noticias y tertulia', bpm: 120, steps: 16, beat: 4, gain: 2.4,
  rev: 0.05, dly: 0, am: true,
  song(r) { return { key: 58, prog: [[0, 'M']], sections: [], seg: Math.floor(r() * AM_SEGMENTS) }; },
  play() {},
  sting(e, s, st, t) {
    // cortina de noticiero: fanfarria y tic tac
    if (st % 2 === 0) e.clave(t, st % 4 === 0 ? 0.1 : 0.05, 2200);
    if (s.seg % 3 === 0) {
      if (st === 0) { e.brass(t, s.key, e.step * 3, 0.07, 'high'); e.kick(t, 0.3); }
      if (st === 3) e.brass(t, s.key + 4, e.step * 3, 0.07, 'high');
      if (st === 6) e.brass(t, s.key + 7, e.step * 2, 0.07, 'high');
      if (st === 8) { e.brass(t, s.key + 12, e.step * 8, 0.08, 'high'); e.brass(t, s.key + 7, e.step * 8, 0.05, 'high'); e.kick(t, 0.3); }
    }
  },
  bed(e, s, bar, st, t) {
    if (st % 4 === 0) e.clave(t, 0.03, 2000);
    if (st === 0 && bar % 2 === 0) e.pad(t, [s.key - 12, s.key - 5, s.key + 4].map((n) => n + (bar % 4 ? 5 : 0)), 30 * e.step, 0.018, 900);
  },
};

export const STATIONS = [SALSA, PERREO, MANGLAR, LAGRIMON, ESTERO];

// ---------- la radio ----------
export class Radio {
  constructor(audio, opts = {}) {
    this.audio = audio; // CityAudio (puede ser null en pruebas fuera del juego)
    this.clock = opts.clock || (() => '');
    this.hud = null;
    this.ctx = null;
    this.idx = -1; // emisora sonando (-1 apagada)
    this.on = false; // dentro de un vehículo
    this.veh = null;
    this.ses = null;
    this.talk = null;
    this.rng = makeRng((Date.now() ^ 0x5bd1e995) >>> 0);
    this.talker = new Talker(this.rng);
    this.prefs = opts.prefs === undefined ? radioPrefs : opts.prefs; // lo agregado en Admin → Radio
    if (this.prefs) { this.talker.own = (id) => this.prefs.view(id); this.prefs.onChange(() => this.prefsChanged()); }
    this.mono = !!opts.mono; // teléfono: las canciones subidas se cargan en mono
    this.files = new Map(); // canciones subidas ya cargadas: id → { state, buf, gain }
    this.turn = {}; // por emisora: qué toca (canción subida o compuesta) y el mazo de las subidas
    this.ksCache = new Map();
    this.speech = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
    this.voices = [];
    this.speaking = false;
    this.offline = false;
    try { this.wantOff = localStorage.getItem('gye-radio') === 'off'; } catch { this.wantOff = false; }
    if (this.speech) {
      const load = () => { this.voices = pickVoices(this.speech.getVoices()); };
      load();
      if (this.speech.addEventListener) this.speech.addEventListener('voiceschanged', load);
    }
    if (typeof document !== 'undefined') {
      this.el = { box: document.getElementById('radio'), st: document.getElementById('radio-st'), now: document.getElementById('radio-now'), btn: document.getElementById('btn-radio') };
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    } else this.el = {};
  }

  setHUD(hud) { this.hud = hud; }

  // en el toque de «Jugar»: iOS solo deja hablar después de una primera frase dentro de un toque
  prime() {
    if (!this.speech || this.primed) return;
    this.primed = true;
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; this.speech.speak(u); } catch { /* sin voz */ }
  }

  // conecta la radio a un contexto de audio (el del juego, o uno sin pantalla para las pruebas)
  attach(ctx, dest) {
    this.ctx = ctx;
    this.bus = ctx.createGain(); this.bus.gain.value = 1;
    this.hp = ctx.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 40;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 11000;
    this.duck = ctx.createGain(); this.duck.gain.value = 1;
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.bus.connect(this.hp).connect(this.lp).connect(this.duck).connect(this.out).connect(dest);
    // reverberación corta (impulso de ruido que se apaga) y eco para el reguetón
    this.revIn = ctx.createGain();
    const conv = ctx.createConvolver();
    const sr = ctx.sampleRate, n = Math.floor(sr * 0.9), ir = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    conv.buffer = ir;
    this.revIn.connect(conv).connect(this.bus);
    this.dlyIn = ctx.createGain();
    this.dl = ctx.createDelay(1); this.dl.delayTime.value = 0.47;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2600;
    this.dlyIn.connect(this.dl).connect(dlf).connect(fb).connect(this.dl);
    dlf.connect(this.bus);
    // ruido para percusión y estática
    const nn = Math.floor(sr * 1.5);
    this.noise = ctx.createBuffer(1, nn, sr);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nn; i++) nd[i] = Math.random() * 2 - 1;
    // timbre de piano: pocos armónicos que se apagan rápido
    const re = new Float32Array([0, 1, 0.55, 0.32, 0.2, 0.12, 0.08, 0.05, 0.03]), im = new Float32Array(re.length);
    this.pianoWave = ctx.createPeriodicWave(re, im);
    // curva de saturación suave para el 808
    this.curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; this.curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
    // siseo de la AM
    this.hiss = ctx.createGain(); this.hiss.gain.value = 0;
    const hs = ctx.createBufferSource(); hs.buffer = this.noise; hs.loop = true;
    const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 2400; hf.Q.value = 0.6;
    hs.connect(hf).connect(this.hiss).connect(this.duck);
    hs.start();
  }

  get station() { return this.idx >= 0 ? STATIONS[this.idx] : null; }

  // ---------- cambio de emisora ----------
  next(dir = 1) {
    if (!this.on) return;
    const n = STATIONS.length + 1; // la última posición es «apagada»
    const cur = this.idx < 0 ? STATIONS.length : this.idx;
    const k = (((cur + dir) % n) + n) % n;
    this.tune(k === STATIONS.length ? -1 : k, true);
    if (this.veh) this.veh.radio = this.idx;
    this.wantOff = this.idx < 0;
    try { localStorage.setItem('gye-radio', this.wantOff ? 'off' : 'on'); } catch { /* sin almacenamiento */ }
  }

  tune(idx, announce = false) {
    this.stopTalk();
    if (this.ses && this.ctx) {
      const old = this.ses, t = this.ctx.currentTime;
      for (const g of [old.dry, old.rev, old.dly]) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.06); }
      setTimeout(() => { try { old.dry.disconnect(); old.rev.disconnect(); old.dly.disconnect(); } catch { /* ya desconectado */ } }, 1500);
    }
    if (this.ses) this.stopFile(this.ses, 0.08);
    this.ses = null;
    this.idx = idx;
    const st = this.station;
    if (this.ctx && st) {
      const ctx = this.ctx, t = ctx.currentTime;
      const ses = { dry: ctx.createGain(), rev: ctx.createGain(), dly: ctx.createGain() };
      ses.dry.gain.value = st.gain; ses.rev.gain.value = st.rev * st.gain; ses.dly.gain.value = st.dly * st.gain;
      ses.dry.connect(this.bus); ses.rev.connect(this.revIn); ses.dly.connect(this.dlyIn);
      this.dl.delayTime.setValueAtTime((60 / st.bpm) * 0.75, t);
      // sonido de radio: la AM es angosta y con siseo
      this.hp.frequency.setTargetAtTime(st.am ? 320 : 40, t, 0.02);
      this.lp.frequency.setTargetAtTime(st.am ? 3200 : 11000, t, 0.02);
      this.hiss.gain.setTargetAtTime(st.am ? 0.012 : 0, t, 0.05);
      this.step = 60 / st.bpm / st.beat;
      ses.next = t + 0.12;
      // se entra a la emisora a mitad de una canción, como en una radio de verdad
      const song = st.song(this.rng);
      ses.song = song; ses.songBars = song.sections.reduce((a, s) => a + s[1], 0);
      ses.bar = 0; ses.st = 0; ses.mode = 'song';
      const sub = this.pickFile(st, true);
      if (sub) {
        // toca una subida: el locutor la presenta mientras se carga
        ses.mode = 'talk'; ses.nextFile = sub; this.load(sub);
        ses.nextSong = song;
        this.startTalk(this.talker.remember([...(st.am ? this.talker.am(song.seg, this.clock()) : []), { text: this.talker.next(st.id, sub), voice: 'A' }]), ses.next);
      } else if (st.am) { ses.mode = 'talk'; this.startTalk(this.talker.am(song.seg, this.clock()), ses.next); }
      else if (this.rng() < 0.2) { ses.mode = 'talk'; this.startTalk(this.talker.ident(st, this.clock()), ses.next); }
      else ses.bar = 2 * Math.floor((this.rng() * ses.songBars * 0.6) / 2);
      this.ses = ses;
      if (announce) this.static(t, 0.22);
    } else if (this.ctx) {
      this.hiss.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      if (announce) this.static(this.ctx.currentTime, 0.12);
    }
    this.paint(true);
    if (announce && this.hud) this.hud.flash(st ? `📻 ${st.name} · ${st.freq}` : '📻 Radio apagada', 2.2);
  }

  // baja la radio mientras suena la música de una misión (musica.js) y la devuelve después
  callar(on) {
    if (this.callada === on) return;
    this.callada = on;
    if (this.ctx && this.veh) this.out.gain.setTargetAtTime(on ? 0 : 0.62, this.ctx.currentTime, 0.4);
  }

  // ---------- cada cuadro ----------
  update(dt, { vehicle, muted }) {
    if (!this.ctx && this.audio && this.audio.ctx) this.attach(this.audio.ctx, this.audio.radioBus || this.audio.master);
    if (!this.ctx) return;
    this.muted = !!muted;
    const t = this.ctx.currentTime;
    if (vehicle !== this.veh) {
      this.veh = vehicle;
      if (vehicle) {
        // cada carro trae su emisora (como en la vida real), salvo que hayas apagado la radio
        if (vehicle.radio === undefined) vehicle.radio = this.wantOff ? -1 : Math.floor(this.rng() * STATIONS.length);
        this.on = true;
        this.out.gain.cancelScheduledValues(t);
        this.out.gain.setTargetAtTime(this.callada ? 0 : 0.62, t, 0.15);
        this.tune(vehicle.radio, false);
      } else {
        this.on = false;
        this.out.gain.cancelScheduledValues(t);
        this.out.gain.setTargetAtTime(0, t, 0.12);
        this.tune(-1, false);
      }
      this.paint(true);
    }
    if (!this.on || !this.ses || this.ctx.state !== 'running') { this.paint(); return; }
    // se programa por delante según cuánto tardan los cuadros, para que un teléfono lento no corte la música
    const gap = this.lastT !== undefined ? t - this.lastT : 0;
    this.lastT = t; this.gap = gap;
    this.schedule(t + clamp(Math.max(gap, dt) * 2.2 + 0.15, 0.3, 2.5));
    this.talkTick(t);
    this.paint();
  }

  // programa los pasos de música que caen antes de «until» (segundos del contexto de audio)
  schedule(until) {
    const ses = this.ses, st = this.station;
    if (!ses || !st) return;
    if (ses.next < this.ctx.currentTime - 0.5) ses.next = this.ctx.currentTime + 0.05; // se quedó atrás
    while (ses.next < until) {
      const t = ses.next;
      this.songBars = ses.songBars;
      const jitter = (this.rng() - 0.5) * 0.006;
      if (ses.mode === 'song') {
        if (ses.bar >= ses.songBars) { ses.mode = 'sting'; ses.bar = 0; ses.st = 0; continue; }
        st.play(this, ses.song, ses.bar, ses.st, t + jitter, sectionAt(ses.song, ses.bar));
      } else if (ses.mode === 'file') {
        // la canción subida suena sola: aquí solo se espera a que acabe
        if (t < ses.fileEnd) { ses.next = Math.max(t + 0.01, Math.min(until, ses.fileEnd)); continue; }
        ses.mode = 'sting'; ses.bar = 0; ses.st = 0; continue;
      } else if (ses.mode === 'sting') {
        if (ses.st === 0 && ses.bar >= 1) {
          ses.mode = 'talk'; ses.bar = 0;
          const prev = ses.file || ses.song;
          ses.file = null;
          ses.nextSong = st.song(this.rng);
          if (st.am) ses.nextSong.seg = (ses.song.seg + 1) % AM_SEGMENTS;
          ses.nextFile = this.pickFile(st);
          if (ses.nextFile) this.load(ses.nextFile);
          this.startTalk(this.talkLines(st, prev, ses.nextFile || ses.nextSong, ses.nextSong.seg), t);
          continue;
        }
        st.sting(this, ses.song, ses.st, t);
      } else if (ses.mode === 'talk') {
        if (ses.st === 0 && this.talkOver(t) && !this.waiting(ses, t)) {
          const sub = ses.nextFile; ses.nextFile = null;
          if (sub && this.startFile(ses, sub, t)) continue;
          ses.mode = st.am ? 'sting' : 'song';
          ses.song = ses.nextSong || st.song(this.rng); ses.nextSong = null;
          ses.songBars = ses.song.sections.reduce((a, s) => a + s[1], 0);
          ses.bar = 0;
          continue;
        }
        st.bed(this, ses.song, ses.bar, ses.st, t + jitter);
      }
      ses.next += this.step;
      if (++ses.st >= st.steps) { ses.st = 0; ses.bar++; }
    }
  }

  talkLines(st, prev, next, seg) {
    if (st.am) {
      const L = this.talker.am(seg, this.clock());
      return next.file ? L.concat(this.talker.remember([{ text: this.talker.next(st.id, next), voice: 'A' }])) : L;
    }
    const r = this.rng;
    if (!prev.file) { prev.title = prev.title || pick(r, st.titles); prev.artist = prev.artist || pick(r, st.artists); }
    if (next.file) return this.talker.music(st, prev, next, this.clock());
    next.title = pick(r, st.titles); next.artist = pick(r, st.artists);
    if (next.title === prev.title) next.title = st.titles[(st.titles.indexOf(prev.title) + 1) % st.titles.length];
    return this.talker.music(st, prev, next, this.clock());
  }

  // ---------- canciones subidas ----------
  // la que toca ahora, o null si toca una compuesta: se alternan (o solo las subidas, si así se escogió en Admin).
  // En la AM va una después de cada dos bloques de noticias.
  pickFile(st, tuning = false) {
    const v = this.prefs && this.prefs.view(st.id);
    const l = v ? v.songs.filter((s) => (this.files.get(s.id) || {}).state !== 'bad') : [];
    if (!l.length) return null;
    const q = this.turn[st.id] || (this.turn[st.id] = { n: 0, order: [], seen: new Set() });
    const nueva = l.some((s) => !q.seen.has(s.id)); // una recién subida suena de una vez
    if (v.sm !== 'solo' && !nueva && q.n > 0) { q.n--; return null; }
    if (tuning && st.am && v.sm !== 'solo' && !nueva) return null;
    q.n = st.am ? 2 : 1;
    q.order = q.order.filter((id) => l.some((s) => s.id === id));
    if (!q.order.length) {
      q.order = l.map((s) => s.id);
      for (let i = q.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q.order[i], q.order[j]] = [q.order[j], q.order[i]]; }
      if (q.order.length > 1 && q.order[0] === q.last) q.order.push(q.order.shift());
    }
    const s = (nueva && l.find((x) => !q.seen.has(x.id))) || l.find((x) => x.id === q.order[0]);
    q.order = q.order.filter((id) => id !== s.id);
    q.seen.add(s.id); q.last = s.id;
    return { file: true, id: s.id, title: s.t, artist: s.a, g: s.g, song: s };
  }

  load(sub) {
    let f = this.files.get(sub.id);
    if (f && f.state !== 'bad') return f;
    // tope de memoria: se guardan la que suena y la que viene
    const keep = this.ses && this.ses.file && this.ses.file.id;
    for (const k of [...this.files.keys()]) if (k !== keep && this.files.get(k).state !== 'bad') this.files.delete(k);
    f = { state: 'cargando' };
    this.files.set(sub.id, f);
    this.prefs.audio(sub.song).then((b) => decode(b, this.mono, this.ctx)).then((buf) => { f.buf = buf; f.gain = sub.g || gainFor(buf) || 1; f.state = 'lista'; })
      .catch((e) => { f.state = 'bad'; console.warn('canción subida que no se pudo cargar:', sub.title, e && e.message); });
    return f;
  }

  // el locutor terminó y la canción todavía carga: sigue el fondo musical un rato más
  waiting(ses, t) {
    const f = ses.nextFile && this.files.get(ses.nextFile.id);
    if (!f || f.state !== 'cargando') return false;
    if (ses.waitTo === undefined) ses.waitTo = t + 12;
    return t < ses.waitTo;
  }

  startFile(ses, sub, t) {
    const f = this.files.get(sub.id), ctx = this.ctx;
    ses.waitTo = undefined;
    if (!f || f.state !== 'lista') return false;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = f.buf;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(f.gain, t + 0.04);
    src.connect(g).connect(this.bus);
    src.start(t);
    ses.src = src; ses.srcGain = g; ses.file = sub; ses.mode = 'file';
    ses.fileEnd = t + f.buf.duration + 0.15;
    // la compuesta que venía queda para la cortina y el fondo de la siguiente presentación
    if (ses.nextSong) { ses.song = ses.nextSong; ses.nextSong = null; ses.songBars = ses.song.sections.reduce((a, s) => a + s[1], 0); }
    ses.bar = 0; ses.st = 0;
    return true;
  }

  stopFile(ses, fade) {
    if (!ses.src) return;
    const t = this.ctx.currentTime, g = ses.srcGain.gain;
    try { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + fade); ses.src.stop(t + fade + 0.02); } catch { /* ya terminó */ }
    ses.src = null;
  }

  // algo cambió en Admin: si se borró o se movió la canción que suena, se corta; lo que falló se vuelve a probar
  prefsChanged() {
    for (const [k, f] of this.files) if (f.state === 'bad') this.files.delete(k);
    const ses = this.ses, st = this.station;
    if (!ses || !st) return;
    const ids = new Set(this.prefs.view(st.id).songs.map((s) => s.id));
    if (ses.nextFile && !ids.has(ses.nextFile.id)) ses.nextFile = null;
    if (ses.mode === 'file' && ses.file && !ids.has(ses.file.id)) { this.stopFile(ses, 0.1); ses.fileEnd = 0; }
  }

  // ---------- locutores ----------
  startTalk(lines, at) {
    this.stopTalk();
    const useVoice = !!(this.speech && this.voices.length && !this.muted && !this.offline);
    const durs = lines.map((l) => clamp(l.text.length * 0.062, 2.2, 9));
    this.talk = { lines, at, i: -1, voice: useVoice, done: false, endAt: useVoice ? Infinity : at + durs.reduce((a, b) => a + b, 0) + 0.4, durs, lineEnd: 0 };
  }

  talkOver(t) { return !this.talk || this.talk.done || t >= this.talk.endAt; }

  talkTick(t) {
    const tk = this.talk;
    if (!tk || tk.done || t < tk.at) return;
    if (tk.voice && this.muted) { this.stopTalk(); return; }
    if (tk.i < 0 || (!tk.voice && t >= tk.lineEnd) || (tk.voice && !this.speaking && t >= tk.lineEnd)) {
      tk.i++;
      if (tk.i >= tk.lines.length) { tk.done = true; this.unduck(); return; }
      const line = tk.lines[tk.i];
      tk.text = line.text; tk.who = line.voice;
      if (tk.voice) {
        // si el navegador no avisa que terminó, se sigue igual pasado un tiempo prudente
        tk.lineEnd = t + line.text.length * 0.11 + 3;
        this.say(line, tk);
      } else tk.lineEnd = t + tk.durs[tk.i];
    } else if (tk.voice && this.speaking && t >= tk.lineEnd) {
      this.speech.cancel(); this.speaking = false;
    }
  }

  say(line, tk) {
    const u = utter(line, this.voices, this.station && this.station.am);
    u.volume = this.callada ? 0 : 0.95 * (this.audio && this.audio.voiceVol !== undefined ? this.audio.voiceVol : 1);
    const end = () => { if (this.talk === tk) { this.speaking = false; tk.lineEnd = Math.min(tk.lineEnd, this.ctx.currentTime + 0.25); } };
    u.onend = end; u.onerror = end;
    this.speaking = true;
    this.duckDown();
    this.speech.speak(u);
  }

  duckDown() { if (this.ctx) this.duck.gain.setTargetAtTime(0.4, this.ctx.currentTime, 0.08); }
  unduck() { if (this.ctx) this.duck.gain.setTargetAtTime(1, this.ctx.currentTime, 0.3); }

  stopTalk() {
    if (this.speech && this.speaking) this.speech.cancel();
    this.speaking = false;
    if (this.talk) this.talk.done = true;
    this.talk = null;
    this.unduck();
  }

  // mapa abierto, pestaña oculta: la música se congela con el audio y la voz se corta
  pause() {
    if (this.talk) { this.stopTalk(); if (this.ses && this.ses.mode === 'talk') this.talk = { done: true }; }
  }

  // ---------- pantalla ----------
  // el nombre del locutor, si se le puso uno en Admin
  whoName(v) {
    const n = this.prefs && this.station ? this.prefs.view(this.station.id).n : null;
    return n && n[v] ? n[v] + ': ' : '';
  }

  paint(force) {
    const el = this.el;
    if (!el.box) return;
    const st = this.station, tk = this.talk, ses = this.ses;
    let now = '';
    if (!st) now = 'Radio apagada · R o 📻 para encender';
    else if (tk && !tk.done && tk.text && this.ctx && this.ctx.currentTime >= tk.at) now = `🎙 ${this.whoName(tk.who)}${tk.text}`;
    else if (ses && ses.mode === 'file' && ses.file) now = `♪ «${ses.file.title}»${ses.file.artist ? ' · ' + ses.file.artist : ''}`;
    else if (ses && ses.mode === 'song' && !st.am) {
      const s = ses.song;
      if (!s.title) { s.title = pick(this.rng, st.titles); s.artist = pick(this.rng, st.artists); }
      now = `♪ «${s.title}» · ${s.artist}`;
    } else now = st.genre;
    const head = st ? `📻 ${st.name} · ${st.freq}` : '📻 Radio';
    const key = `${this.on}|${head}|${now}`;
    if (!force && key === this.paintKey) return;
    this.paintKey = key;
    el.box.classList.toggle('hidden', !this.on);
    el.box.classList.toggle('off', !st);
    document.body.classList.toggle('radio-on', this.on);
    el.st.textContent = head;
    el.now.textContent = now;
    if (el.btn) el.btn.classList.toggle('off', !st);
  }

  // ---------- instrumentos ----------
  voice(node, g, { pan, rev, dly } = {}) {
    const ses = this.ses, ctx = this.ctx;
    let last = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); last = p; }
    last.connect(ses.dry);
    if (rev) last.connect(ses.rev);
    if (dly) last.connect(ses.dly);
    return node;
  }

  envPerc(g, t, a, d, vol) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  envSus(g, t, a, dur, vol, rel) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol, t + Math.max(a, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a, dur) + rel);
  }

  osc(type, f, t, end) {
    const o = this.ctx.createOscillator();
    if (type === 'piano') o.setPeriodicWave(this.pianoWave); else o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.start(t); o.stop(end + 0.05);
    return o;
  }

  noiseSrc(t, dur) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.05);
    return s;
  }

  filter(type, f, q = 1) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

  kick(t, vol) {
    const o = this.osc('sine', 150, t, t + 0.4), g = this.ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    this.envPerc(g, t, 0.004, 0.36, vol);
    o.connect(g); this.voice(o, g);
  }

  snare(t, vol, clap) {
    const s = this.noiseSrc(t, 0.2), f = this.filter('bandpass', clap ? 1400 : 1900, clap ? 1.2 : 0.8), g = this.ctx.createGain();
    this.envPerc(g, t, 0.002, clap ? 0.16 : 0.13, vol);
    s.connect(f).connect(g); this.voice(s, g, { rev: true });
    const o = this.osc('triangle', 190, t, t + 0.1), g2 = this.ctx.createGain();
    this.envPerc(g2, t, 0.002, 0.07, vol * 0.4);
    o.connect(g2); this.voice(o, g2);
  }

  hat(t, vol, open, pan = 0) {
    const s = this.noiseSrc(t, open ? 0.3 : 0.06), f = this.filter('highpass', 7500), g = this.ctx.createGain();
    this.envPerc(g, t, 0.001, open ? 0.22 : 0.035, vol);
    s.connect(f).connect(g); this.voice(s, g, { pan });
  }

  shaker(t, vol) {
    const s = this.noiseSrc(t, 0.08), f = this.filter('bandpass', 6000, 1.5), g = this.ctx.createGain();
    this.envPerc(g, t, 0.012, 0.05, vol);
    s.connect(f).connect(g); this.voice(s, g, { pan: 0.4 });
  }

  clave(t, vol, f = 2500) {
    const o = this.osc('sine', f, t, t + 0.08), g = this.ctx.createGain();
    this.envPerc(g, t, 0.001, 0.06, vol);
    o.connect(g); this.voice(o, g, { pan: 0.2, rev: true });
  }

  conga(t, f, vol, slap, pan = 0) {
    const o = this.osc('sine', f * 1.4, t, t + 0.3), g = this.ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    this.envPerc(g, t, 0.002, slap ? 0.08 : 0.24, vol);
    o.connect(g); this.voice(o, g, { pan, rev: true });
    const s = this.noiseSrc(t, 0.05), fl = this.filter('bandpass', slap ? 3000 : 1200, 1), g2 = this.ctx.createGain();
    this.envPerc(g2, t, 0.001, slap ? 0.05 : 0.02, vol * (slap ? 0.8 : 0.3));
    s.connect(fl).connect(g2); this.voice(s, g2, { pan });
  }

  bongo(t, vol, pan) { this.conga(t, 520, vol, false, pan); }

  cowbell(t, vol, pan = 0) {
    const g = this.ctx.createGain(), f = this.filter('bandpass', 900, 2.5);
    for (const fr of [560, 845]) { const o = this.osc('square', fr, t, t + 0.3); o.connect(f); }
    this.envPerc(g, t, 0.001, 0.22, vol);
    f.connect(g); this.voice(f, g, { pan, rev: true });
  }

  timbal(t, vol) {
    const s = this.noiseSrc(t, 0.06), f = this.filter('bandpass', 4200, 3), g = this.ctx.createGain();
    this.envPerc(g, t, 0.001, 0.05, vol);
    s.connect(f).connect(g); this.voice(s, g, { pan: -0.4 });
  }

  guiro(t, dur, vol) {
    // raspado: ruido agudo que late rápido
    const s = this.noiseSrc(t, dur + 0.02), f = this.filter('bandpass', 3400, 2.5), g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    const n = Math.max(2, Math.round(dur / 0.012));
    for (let i = 0; i < n; i++) {
      const ti = t + (i / n) * dur;
      g.gain.linearRampToValueAtTime(vol, ti + 0.002);
      g.gain.linearRampToValueAtTime(vol * 0.15, ti + dur / n);
    }
    g.gain.linearRampToValueAtTime(0, t + dur + 0.01);
    s.connect(f).connect(g); this.voice(s, g, { pan: 0.45 });
  }

  bass(t, m, dur, vol) {
    const f = mtof(m), g = this.ctx.createGain(), lp = this.filter('lowpass', 700, 1);
    const o1 = this.osc('triangle', f, t, t + dur + 0.1), o2 = this.osc('sine', f, t, t + dur + 0.1);
    o1.connect(lp); o2.connect(lp);
    this.envSus(g, t, 0.008, dur * 0.85, vol, 0.06);
    lp.connect(g); this.voice(lp, g);
  }

  bass808(t, m, dur, vol) {
    // seno que cae de tono, con una saturación suave para que se oiga en parlantes pequeños
    const f = mtof(m), o = this.osc('sine', f * 1.6, t, t + dur + 0.15), g = this.ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    const sh = this.ctx.createWaveShaper(); sh.curve = this.curve;
    this.envSus(g, t, 0.005, dur, vol, 0.12);
    o.connect(g).connect(sh); this.voice(o, sh);
  }

  piano(t, notes, vol, dur) {
    for (const m of notes) {
      const o = this.osc('piano', mtof(m), t, t + dur + 0.3), g = this.ctx.createGain(), lp = this.filter('lowpass', 3200, 0.7);
      this.envPerc(g, t, 0.003, dur + 0.25, vol);
      o.connect(lp).connect(g); this.voice(o, g, { pan: 0.3, rev: true });
    }
  }

  brass(t, m, dur, vol, reg) {
    const f = mtof(m), g = this.ctx.createGain(), lp = this.filter('lowpass', 600, 2);
    const o1 = this.osc('sawtooth', f, t, t + dur + 0.15), o2 = this.osc('sawtooth', f, t, t + dur + 0.15);
    o1.detune.value = -9; o2.detune.value = 9;
    const top = reg === 'low' ? 1600 : 3200;
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(top, t + 0.04);
    lp.frequency.exponentialRampToValueAtTime(top * 0.55, t + Math.max(0.05, dur));
    o1.connect(lp); o2.connect(lp);
    this.envSus(g, t, 0.025, dur * 0.9, vol, 0.07);
    lp.connect(g); this.voice(lp, g, { pan: reg === 'low' ? -0.25 : 0.15, rev: true });
  }

  accordion(t, m, dur, vol) {
    const f = mtof(m), g = this.ctx.createGain(), lp = this.filter('lowpass', 2600, 1.5);
    const a = this.osc('square', f, t, t + dur + 0.1), b = this.osc('sawtooth', f, t, t + dur + 0.1), c = this.osc('square', f * 2, t, t + dur + 0.1);
    a.detune.value = -12; b.detune.value = 12;
    const cg = this.ctx.createGain(); cg.gain.value = 0.35;
    a.connect(lp); b.connect(lp); c.connect(cg).connect(lp);
    this.envSus(g, t, 0.03, dur * 0.92, vol, 0.05);
    lp.connect(g); this.voice(lp, g, { pan: -0.15, rev: true });
  }

  chop(t, notes, vol) {
    for (const m of notes) {
      const o = this.osc('sawtooth', mtof(m), t, t + 0.12), g = this.ctx.createGain(), lp = this.filter('lowpass', 1800, 1);
      this.envPerc(g, t, 0.002, 0.09, vol);
      o.connect(lp).connect(g); this.voice(o, g, { pan: 0.35 });
    }
  }

  pad(t, notes, dur, vol, cut = 1300) {
    for (const m of notes) {
      const g = this.ctx.createGain(), lp = this.filter('lowpass', cut, 0.7);
      for (const d of [-7, 7]) { const o = this.osc('sawtooth', mtof(m), t, t + dur + 0.6); o.detune.value = d; o.connect(lp); }
      this.envSus(g, t, 0.25, dur, vol, 0.5);
      lp.connect(g); this.voice(lp, g, { rev: true });
    }
  }

  lead(t, m, dur, vol) {
    const f = mtof(m), g = this.ctx.createGain(), lp = this.filter('lowpass', 900, 4);
    const o = this.osc('square', f, t, t + dur + 0.2);
    lp.frequency.setValueAtTime(3800, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + 0.18);
    this.envSus(g, t, 0.004, dur * 0.7, vol, 0.12);
    o.connect(lp).connect(g); this.voice(o, g, { dly: true, rev: true });
  }

  riser(t, dur, k) {
    const s = this.noiseSrc(t, dur), f = this.filter('bandpass', 800 + k * 5000, 2), g = this.ctx.createGain();
    this.envSus(g, t, 0.01, dur, 0.012 + k * 0.03, 0.02);
    s.connect(f).connect(g); this.voice(s, g, { rev: true });
  }

  // guitarra punteada (Karplus-Strong), calculada una vez por nota y guardada
  ksBuf(m) {
    let b = this.ksCache.get(m);
    if (b) { this.ksCache.delete(m); this.ksCache.set(m, b); return b; } // la más usada queda al final
    if (this.ksCache.size >= 32) this.ksCache.delete(this.ksCache.keys().next().value); // tope de memoria (~3 MB)
    // retardo fraccionario (interpolado) para que las notas agudas queden afinadas
    const sr = 24000, len = Math.floor(sr * 1.2), D = sr / mtof(m) - 0.5, Di = Math.floor(D), fr = D - Di;
    b = this.ctx.createBuffer(1, len, sr);
    const d = b.getChannelData(0);
    const N = Di + 2;
    let prev = 0;
    for (let i = 0; i < N; i++) { const w = Math.random() * 2 - 1; prev = prev * 0.45 + w * 0.55; d[i] = prev * 0.8; }
    const damp = 0.996 - Math.max(0, m - 72) * 0.0005;
    const at = (i) => (i >= 0 ? d[i] : 0);
    let last = 0;
    for (let i = N; i < len; i++) {
      const x = (1 - fr) * at(i - Di) + fr * at(i - Di - 1);
      d[i] = damp * 0.5 * (x + last);
      last = x;
    }
    this.ksCache.set(m, b);
    return b;
  }

  pluck(t, m, vol, dur = 1.2, pan = 0) {
    const s = this.ctx.createBufferSource(); s.buffer = this.ksBuf(m);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol, t + Math.max(0.05, dur - 0.1));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    s.start(t); s.stop(t + dur + 0.15);
    s.connect(g); this.voice(s, g, { pan, rev: true });
  }

  strum(t, notes, vol, dur = 0.6) {
    notes.forEach((m, i) => this.pluck(t + i * 0.012, m, vol, dur, -0.1 + i * 0.05));
  }

  // estática al cambiar de emisora
  static(t, dur) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.filter('bandpass', 2000, 0.5), g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
}

function sectionAt(s, bar) {
  let b = bar;
  for (const [name, n] of s.sections) { if (b < n) return name; b -= n; }
  return 'end';
}

// una línea lista para decirse: 'B' usa la segunda voz (o la misma, más grave) y 'C', un oyente, una más aguda
export function utter(line, voices, am) {
  const u = new SpeechSynthesisUtterance(line.text), two = voices.length > 1;
  const v = voices[line.voice !== 'A' && two ? 1 : 0];
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es';
  u.rate = am ? 1.02 : 1.08;
  u.pitch = line.voice === 'C' ? 1.3 : line.voice === 'B' && !two ? 0.8 : 1;
  return u;
}
// voces en español, primero las latinoamericanas
export function pickVoices(all) {
  const es = all.filter((v) => /^es([-_]|$)/i.test(v.lang));
  const rank = (v) => {
    const l = v.lang.toLowerCase().replace('_', '-');
    let r = /-(ec|co|pe|419|mx|us|ve|cl|ar)$/.test(l) ? 0 : l === 'es-es' ? 2 : 1;
    if (/google|natural|neural|premium|enhanced|siri/i.test(v.name)) r -= 0.5;
    return r;
  };
  es.sort((a, b) => rank(a) - rank(b));
  // dos voces distintas para la tertulia, si las hay
  const out = [];
  for (const v of es) if (!out.length || v.name !== out[0].name) { out.push(v); if (out.length === 2) break; }
  return out;
}
