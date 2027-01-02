// El motor del vehículo que se maneja, con grabaciones hechas con Higgsfield (generadas, no son de ningún banco de sonidos): una
// por tipo de motor, en public/motores/<tipo>.mp3. Cada archivo trae, una detrás de otra, unas capas cortas que se repiten sin que
// se note (ralentí, bajas, medias, altas), el motor a fondo contra una cuesta y el arranque. Las capas suben y bajan de tono con la
// aguja y se cruzan entre sí; el esfuerzo entra solo al subir pisando. Se baja únicamente el motor que hace falta (unos 0,12 MB);
// mientras llega, o si no llega, audio.js sigue con el motor de siempre, el que se sintetiza.
// Qué motor lleva cada vehículo: `motor` en su `snd` (carmodels.js, sound). Uno nuevo sin decirlo lleva el de su clase.
const cla = (v, a, b) => Math.max(a, Math.min(b, v));
const BASE = './motores/';

// min y max: las vueltas de verdad con la aguja del juego en 0,14 y en 1. capas: [vueltas donde manda, vueltas de la grabación,
// segundo donde empieza, cuánto dura]. sube: lo mismo, el motor forzado. esf: cuánto suena esa. ral: más bajo en ralentí (1 si no dice). arr: el arranque y su volumen.
// de: el motor de quien usa la grabación, si no tiene una suya.
export const MOTORES = {
  // gasolina de cuatro cilindros de hoy: la mayoría (y los híbridos, cuando prenden)
  c4: { min: 800, max: 6300, vol: 2.6, capas: [[800, 600.5, 0.09, 4.196313], [2300, 2227.6, 4.46631, 3.447625], [4100, 4148.6, 8.09394, 1.099156], [6000, 9299.7, 9.37309, 1.348437]], sube: [3946.2, 10.90153, 1.702906], esf: 1, arr: [12.79444, 2.5, 0.5] },
  // tres cilindros: Toyota Raize, Suzuki Forsa 1
  tri: { min: 900, max: 6200, vol: 2.6, capas: [[900, 941.1, 0.09, 3.31525], [2450, 2456.3, 3.58525, 1.563313], [5900, 6715.8, 5.32856, 1.6975]], sube: [5285.0, 7.20606, 2.361406], esf: 1, arr: [9.75747, 2.5, 0.5] },
  // cuatro cilindros de antes, con carburador: Vitara, Lada Niva, Aymesa Andino, Datsun 1200
  c4v: { min: 800, max: 5200, vol: 2.8, capas: [[800, 808.2, 0.09, 2.821188], [2500, 3171.9, 3.09119, 1.248469], [4900, 5976.7, 4.51966, 2.24875]], sube: [3237.3, 6.94841, 1.853406], esf: 0.7, arr: [8.99181, 1.84, 0.5] },
  // el mismo, en un cupé liviano que da su potencia más arriba (5800 vueltas): el Aymesa Cóndor. de: usa la grabación de ese otro
  c4r: { de: 'c4v', min: 850, max: 6200, vol: 2.8, capas: [[850, 808.2, 0.09, 2.821188], [2800, 3171.9, 3.09119, 1.248469], [5800, 5976.7, 4.51966, 2.24875]], sube: [3237.3, 6.94841, 1.853406], esf: 0.8, arr: [8.99181, 1.84, 0.5] },
  // el cuatro cilindros plano enfriado por aire del Escarabajo
  box: { min: 850, max: 4600, vol: 2.6, capas: [[850, 997.2, 0.09, 2.527188], [1900, 1925.5, 2.79719, 1.30875], [4300, 5326.5, 4.28594, 1.836094]], sube: [3355.6, 6.30203, 1.501969], esf: 0.8, arr: [7.994, 1.55, 0.5] },
  // seis en línea: el Land Cruiser FJ40
  i6: { min: 650, max: 3900, vol: 2.8, capas: [[650, 710.9, 0.09, 3.545], [1750, 1917.0, 3.815, 2.357844], [3600, 3786.7, 6.35284, 1.901375]], sube: [2473.6, 8.43422, 1.552375], esf: 0.9, arr: [10.17659, 1.84, 0.5] },
  // V8 a gasolina: Mustang, F-150, Ceibo Chongón
  v8: { min: 680, max: 6700, vol: 2.9, capas: [[680, 656.7, 0.09, 3.837656], [2300, 2119.9, 4.10766, 1.018938], [5900, 6506.5, 5.30659, 1.733656]], sube: [4203.8, 7.22025, 1.099031], esf: 1, arr: [8.50928, 2.5, 0.9] },
  // V8 de antes: Impala 64, Jeep CJ-5, Blazer K5, C10 Silverado, Ford F-600, chiva
  v8v: { min: 550, max: 4000, vol: 2.6, capas: [[550, 491.3, 0.09, 2.808875], [1300, 1177.9, 3.07888, 1.528094], [3200, 3053.2, 6.81716, 1.355938]], sube: [3891.4, 4.78697, 1.850188], esf: 1, arr: [8.36309, 2.5, 0.7] },
  // turbodiésel liviano: Hilux, D-Max, Poer, Z9, Tasman, Pregio, ambulancia, Hino Dutro
  dl: { min: 800, max: 4100, vol: 4, ral: 0.5, capas: [[800, 880.4, 0.09, 4.08925], [1850, 1871.2, 4.35925, 1.186406], [3800, 3916.3, 5.72566, 1.103094]], sube: [3566.2, 7.00875, 2.018937], esf: 0.8, arr: [9.21769, 2.0, 0.5] },
  // diésel grande de seis cilindros: buses, Metrovía, camiones, tráiler, recolector, bomberos
  bus: { min: 600, max: 2300, vol: 2.4, capas: [[600, 791.6, 0.09, 3.79], [1000, 790.5, 4.06, 1.821562], [1850, 1753.6, 6.06156, 1.5055]], sube: [1976.6, 7.74706, 2.549844], esf: 1, arr: [10.48691, 2.5, 0.5] },
  // V8 diésel: las Chevrolet Kodiak
  v8d: { min: 650, max: 2700, vol: 2.6, capas: [[650, 666.5, 0.09, 2.340531], [1900, 1955.5, 2.61053, 1.932969]], sube: [1790.2, 4.7235, 4.692188], esf: 0.7, arr: [9.60569, 2.5, 0.5] },
  // V8 turbodiésel de camioneta: la Ford F-350 (7.3 Power Stroke). Gira más que el de las Kodiak y le suena la inyección
  psd: { min: 700, max: 3400, vol: 2.6, capas: [[700, 755.7, 0.09, 1.746719], [1750, 1737.4, 2.01672, 2.313844], [3200, 3367.4, 4.51056, 1.380906]], sube: [1795.4, 6.07147, 2.807156], esf: 0.8, arr: [9.06863, 2.0, 0.38] },
  // moto de un cilindro
  mono: { min: 1400, max: 7000, vol: 2.6, capas: [[1400, 1787.2, 0.09, 3.222906], [2600, 2559.3, 3.49291, 1.078437], [5600, 5535.6, 4.75134, 3.338375]], sube: [4215.8, 8.26972, 1.9925], esf: 1, arr: [10.45222, 2.3, 0.5] },
  // el mismo, en una 150 de calle que da su potencia a 7500 vueltas: la Shineray XY150-15
  mono150: { de: 'mono', min: 1500, max: 8000, vol: 2.5, capas: [[1500, 1787.2, 0.09, 3.222906], [2900, 2559.3, 3.49291, 1.078437], [6400, 5535.6, 4.75134, 3.338375]], sube: [4215.8, 8.26972, 1.9925], esf: 1, arr: [10.45222, 2.3, 0.45] },
  // el motorcito de la mototaxi
  tuk: { min: 1300, max: 5600, vol: 2.6, capas: [[1300, 1819.3, 0.09, 4.881094], [2400, 2303.7, 5.15109, 3.021219], [4600, 4158.3, 8.35231, 1.038875]], sube: [5018.3, 9.57119, 2.056469], esf: 1, arr: [11.81766, 2.3, 0.5] },
};

export const vueltas = (m, rpm) => m.min + ((rpm - 0.14) / 0.86) * (m.max - m.min);

// el tipo de motor de un vehículo, o null: los eléctricos no llevan
export function motorDe(t) {
  const s = (t && t.snd) || {};
  return s.ev || s.motor === null ? null : MOTORES[s.motor] ? s.motor : s.v8 ? 'v8' : t && (t.big || t.newBus) ? 'bus' : 'c4';
}

// cuánto suena cada capa a esas vueltas (la suma queda pareja)
export function mezcla(m, rv) {
  const c = m.capas.map((q) => Math.log(q[0])), x = cla(Math.log(rv), c[0], c[c.length - 1]), g = c.map(() => 0);
  for (let i = 0; i < c.length - 1; i++) {
    if (x < c[i] || x > c[i + 1]) continue;
    const k = (x - c[i]) / (c[i + 1] - c[i]), s = (k * k * (3 - 2 * k) * Math.PI) / 2;
    g[i] = Math.cos(s); g[i + 1] = Math.sin(s);
  }
  return g;
}

// Lo que se bajó queda aquí para la partida y el panel. Si falla, se olvida y se vuelve a intentar la próxima vez (no antes de 20 s).
const listos = new Map(), fallo = new Map();
const grabado = (tipo) => (MOTORES[tipo] && MOTORES[tipo].de) || tipo;
export function cargaMotor(ctx, tipo) {
  tipo = grabado(tipo);
  if (!tipo || !ctx || !ctx.decodeAudioData || typeof fetch === 'undefined') return Promise.resolve(null);
  if (listos.has(tipo)) return listos.get(tipo);
  if (Date.now() - (fallo.get(tipo) ?? -1e9) < 20000) return Promise.resolve(null);
  const p = fetch(BASE + tipo + '.mp3').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((b) => new Promise((si, no) => { const q = ctx.decodeAudioData(b, si, no); if (q && q.then) q.then(si, no); })) // (Safari viejo, sin promesa)
    .then((b) => { if (!b || !(b.duration > 1)) throw new Error('vacío'); p.buf = b; return b; })
    .catch(() => { listos.delete(tipo); fallo.set(tipo, Date.now()); return null; });
  listos.set(tipo, p);
  return p;
}
// ya bajado y listo para sonar, o null
export const motorListo = (tipo) => { const p = listos.get(grabado(tipo)); return (p && p.buf) || null; };

export class MotorMuestras {
  constructor(ctx, salida, tipo, buf, rpm = 0.14) {
    this.ctx = ctx; this.tipo = tipo; this.m = MOTORES[tipo]; this.buf = buf; this.salida = salida;
    this.sal = ctx.createGain(); this.sal.gain.value = 0;
    this.tono = ctx.createBiquadFilter(); this.tono.type = 'lowpass'; this.tono.Q.value = 0.5; this.tono.frequency.value = 1500;
    this.tono.connect(this.sal); this.sal.connect(salida);
    const rv = vueltas(this.m, rpm);
    this.capas = [...this.m.capas.map((q) => q.slice(1)), this.m.sube].map(([v, ini, dur]) => {
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf; s.loop = true; s.loopStart = ini; s.loopEnd = ini + dur; s.playbackRate.value = rv / v; g.gain.value = 0;
      s.connect(g); g.connect(this.tono); s.start(ctx.currentTime, ini);
      return { s, g, v };
    });
  }
  // el motor de arranque; devuelve cuántos segundos gira antes de que prenda
  arranca(at = 0, nivel = 1) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), [ini, dur, vol] = this.m.arr;
    s.buffer = this.buf; g.gain.value = vol * nivel; s.connect(g); g.connect(this.salida); s.start(this.ctx.currentTime + at, ini, dur);
    this.arr = s;
    return at + Math.min(0.95, dur * 0.5);
  }
  // rpm: la aguja (0,14 a 1) · carga: cuánto se pisa · esfuerzo: cuánto pesa la cuesta (0 a 1) · vol: 0 apagado, 1 normal · brillo: el escape abierto
  pon(rpm, carga, esfuerzo, vol, brillo = 1) {
    const t = this.ctx.currentTime, S = (p, v, k) => p.setTargetAtTime(v, t, k), m = this.m, rv = vueltas(m, rpm), g = mezcla(m, rv);
    const e = cla(esfuerzo, 0, 1) * cla((carga - 0.4) / 0.4, 0, 1), n = m.capas.length;
    this.capas.forEach((c, i) => {
      S(c.g.gain, i < n ? g[i] * Math.cos(e * 1.05) : Math.sin(e * 1.05) * 1.15 * m.esf, i < n ? 0.05 : 0.08);
      S(c.s.playbackRate, rv / c.v, 0.04);
    });
    S(this.tono.frequency, (700 + rpm * 2600 + carga * (2500 + rpm * 5000)) * brillo, 0.08); // al soltar el pie se apagan los agudos
    S(this.sal.gain, vol * m.vol * (0.34 * (m.ral || 1) + rpm * 0.3) * (0.5 + 0.5 * Math.max(carga, rpm < 0.2 ? 0.55 : 0)) * (1 + 0.3 * e), vol ? 0.06 : 0.03);
  }
  // se apaga y suelta todo
  quita(k = 0.06) {
    const t = this.ctx.currentTime;
    this.sal.gain.cancelScheduledValues(t); this.sal.gain.setTargetAtTime(0, t, k);
    for (const c of this.capas) c.s.stop(t + k * 6);
    if (this.arr) { try { this.arr.stop(t + 0.05); } catch { /* ya había terminado */ } }
    this.capas[0].s.onended = () => this.sal.disconnect();
  }
}
