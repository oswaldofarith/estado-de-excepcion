// Los sonidos y las músicas grabados del juego, hechos con Higgsfield para este proyecto (generados: no son de ningún banco de
// sonidos ni copian canciones). Los motores van aparte, en motormuestras.js. Están en public/sonidos/:
//   · cuatro archivos de sonidos cortos (BANCOS), cada uno con varias versiones pegadas una detrás de otra: el carro (frenazos y
//     choques), las explosiones, los golpes de la pelea y la gente que mira;
//   · ocho músicas (PISTAS), m-<nombre>.mp3: la pelea, la persecución, dos para la discoteca, la del gusanito y tres de fondo
//     según la hora.
// Cada archivo se baja solo cuando va a hacer falta y queda listo para la partida; de las músicas, que son largas, se guardan
// las últimas que sonaron (TOPE). Mientras llega, o si no llega, el que lo pide sigue con el sonido fabricado de siempre.
import { esMovil } from './equipo.js';
import { decode } from './radioaudio.js';

const BASE = './sonidos/';

// cada pedazo: [segundo donde empieza, cuánto dura]. frenazo y fondo están hechos para repetirse sin que se note la costura
export const BANCOS = {
  carro: {
    frenazo: [[0.19, 1.75], [2.12, 2.05], [4.35, 2.05]],
    choque1: [[6.49, 0.415], [6.995, 0.365], [7.45, 0.467], [8.007, 0.362]],
    choque2: [[8.459, 1.7], [10.249, 1.706], [12.045, 1.67], [13.805, 1.022]],
    choque3: [[14.918, 3.406], [18.414, 3.4], [21.904, 3.304]],
  },
  explosion: {
    cerca: [[0.1, 4.34], [4.53, 4.606], [9.226, 4.6]],
    lejos: [[13.916, 3.703]],
  },
  golpes: {
    puno: [[0.1, 0.165], [0.355, 0.14], [0.585, 0.151], [0.826, 0.132], [1.048, 0.174], [1.312, 0.149], [1.551, 0.143], [1.784, 0.155], [2.029, 0.139], [2.258, 0.15], [2.498, 0.147]],
    patada: [[2.735, 0.157], [2.982, 0.238], [3.31, 0.18], [3.579, 0.114], [3.783, 0.134], [4.008, 0.206], [4.304, 0.109], [4.503, 0.163], [4.756, 0.127], [4.974, 0.1], [5.163, 0.159]],
    bloqueo: [[5.412, 0.084], [5.586, 0.11], [5.786, 0.091], [5.967, 0.088], [6.145, 0.083], [6.318, 0.086]],
    aire: [[6.495, 0.123], [6.707, 0.097], [6.894, 0.145], [7.129, 0.131], [7.35, 0.12]],
    caida: [[7.561, 0.65], [8.301, 0.729], [9.12, 0.412]],
  },
  gente: {
    fondo: [[0.19, 15.5]],
    grito: [[15.78, 3.806], [19.676, 3.806], [23.572, 2.512]],
    uuh: [[26.174, 2.56], [28.824, 2.72], [31.634, 2.709]],
    panico: [[34.433, 4.606], [39.129, 4.606]],
  },
};

// bpm y golpe (segundo del primer tiempo): para que las luces de la discoteca vayan con la música. vuelta: [desde, hasta], el
// tramo que se repite después de la entrada, con la costura ya hecha en el archivo. dura: las de fondo, que suenan una vez
export const PISTAS = {
  pelea: { bpm: 148, golpe: 0.002, vuelta: [27.5696, 85.9429] },
  persecucion: { bpm: 170, golpe: 0.01, vuelta: [24.01, 80.4791] },
  house: { bpm: 124, golpe: 0.01, vuelta: [34.8487, 112.2767] },
  perreo: { bpm: 96, golpe: 0.01, vuelta: [27.51, 107.5122] },
  gusanito: { bpm: 112, golpe: 0.045, vuelta: [21.4636, 81.4691] },
  dia: { dura: 88.2 },
  tarde: { dura: 88 },
  noche: { dura: 88.6 },
};

// Lo que se bajó. Si falla, se olvida y se vuelve a intentar la próxima vez (no antes de 20 s)
const listos = new Map(), fallo = new Map();
function carga(ctx, archivo, mono, hz) {
  if (!ctx || !ctx.decodeAudioData || typeof fetch === 'undefined') return Promise.resolve(null);
  if (listos.has(archivo)) return listos.get(archivo);
  if (Date.now() - (fallo.get(archivo) ?? -1e9) < 20000) return Promise.resolve(null);
  const p = fetch(BASE + archivo + '.mp3').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((b) => decode(b, mono, ctx, hz))
    .then((b) => { p.buf = b; return b; })
    .catch(() => { listos.delete(archivo); fallo.set(archivo, Date.now()); return null; });
  listos.set(archivo, p);
  return p;
}
const listo = (archivo) => { const p = listos.get(archivo); return (p && p.buf) || null; };
// ¿falló hace poco? Entonces no vale la pena esperarlo
const caido = (archivo) => Date.now() - (fallo.get(archivo) ?? -1e9) < 20000;

export const cargaBanco = (ctx, banco) => carga(ctx, banco, true, 32000);
export const bancoListo = (banco) => listo(banco);
// un pedazo al azar, sin repetir el anterior
const ultimo = {};
export function escoge(banco, clave, rnd = Math.random) {
  const l = BANCOS[banco][clave], k = banco + clave;
  let i = Math.floor(rnd() * l.length) % l.length;
  if (i === ultimo[k] && l.length > 1) i = (i + 1) % l.length;
  ultimo[k] = i;
  return l[i];
}

// Una música entera pesa en la memoria unos 8 MB en el teléfono (mono, 24 kHz) y 22 en la computadora: se guardan pocas
export const TOPE = esMovil ? 2 : 4;
const uso = [];
export function cargaPista(ctx, pista) {
  const i = uso.indexOf(pista);
  if (i >= 0) uso.splice(i, 1);
  uso.push(pista);
  while (uso.length > TOPE) listos.delete('m-' + uso.shift()); // (si todavía suena, termina tranquila)
  return carga(ctx, 'm-' + pista, esMovil, esMovil ? 24000 : 32000);
}
export const pistaLista = (pista) => listo('m-' + pista);
export const pistaCaida = (ctx, pista) => !ctx || !ctx.decodeAudioData || caido('m-' + pista);

// pone a sonar una música hacia «salida»; con vuelta, se repite hasta que la paren. Devuelve { src, t0, desde }
export function tocaPista(ctx, pista, buf, salida, desde = 0, at = ctx.currentTime) {
  const P = PISTAS[pista], src = ctx.createBufferSource();
  src.buffer = buf;
  if (P.vuelta) { src.loop = true; src.loopStart = P.vuelta[0]; src.loopEnd = P.vuelta[1]; }
  src.connect(salida);
  src.start(at, desde);
  return { src, t0: at, desde };
}
