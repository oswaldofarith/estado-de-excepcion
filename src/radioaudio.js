// Pasa una canción subida a sonido listo para tocar. Se decodifica a 24 kHz (la radio del carro corta en 11 kHz) y en
// el teléfono en mono, para no llenar la memoria: cuatro minutos ocupan unos 23 MB en mono y 46 en estéreo.
const SR = 24000;

export async function decode(bytes, mono, ctx, sr = SR) { // sr: la usan los sonidos del juego (sonidos.js)
  let c = ctx;
  const Off = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  try { c = new Off(1, 1, sr); } catch { /* sin contexto a esa frecuencia: el que haya */ }
  if (!c) throw new Error('sin audio');
  // decodeAudioData se queda con los bytes: se le da una copia
  let buf = await new Promise((ok, no) => { const p = c.decodeAudioData(bytes.slice(0), ok, no); if (p && p.then) p.then(ok, no); });
  if (!(buf.duration > 0)) throw new Error('audio vacío');
  if (buf.numberOfChannels > (mono ? 1 : 2)) {
    const n = buf.length, k = mono ? 1 : 2, m = c.createBuffer(k, n, buf.sampleRate), src = [];
    for (let i = 0; i < buf.numberOfChannels; i++) src.push(buf.getChannelData(i));
    if (mono) { const d = m.getChannelData(0), g = 1 / src.length; for (const s of src) for (let i = 0; i < n; i++) d[i] += s[i] * g; }
    else for (let i = 0; i < 2; i++) m.getChannelData(i).set(src[i]);
    buf = m;
  }
  return buf;
}

// volumen que empareja la canción con las del juego, sin que se sature
export function gainFor(buf) {
  let sum = 0, n = 0, peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i += 7) { const x = d[i]; sum += x * x; n++; if (x > peak) peak = x; else if (-x > peak) peak = -x; }
  }
  const rms = Math.sqrt(sum / Math.max(1, n));
  if (rms < 1e-4) return 0; // silencio
  return Math.round(Math.min(0.14 / rms, 0.95 / peak, 6) * 1000) / 1000;
}
