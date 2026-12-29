// Paquete de la radio: un .zip sin comprimir (el audio ya viene comprimido) con radio.json y las canciones.
// Escribe y lee; al leer también acepta los .zip que el teléfono o la computadora hayan vuelto a comprimir.
const T = new Uint32Array(256);
for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[i] = c >>> 0; }
export function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// files: [[nombre, Uint8Array], …] → lista de trozos para un Blob
export function zip(files) {
  const parts = [], dir = [];
  let off = 0, dirLen = 0;
  for (const [name, data] of files) {
    const n = new TextEncoder().encode(name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 33, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, n.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(14, 33, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), n, data);
    dir.push(new Uint8Array(c.buffer), n);
    off += 30 + n.length + data.length; dirLen += 46 + n.length;
  }
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dirLen, true); e.setUint32(16, off, true);
  return [...parts, ...dir, new Uint8Array(e.buffer)];
}

// Uint8Array → Map(nombre → función que da sus bytes). Lanza si no es un .zip.
export function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = new Map();
  let e = b.length - 22;
  for (const lo = Math.max(0, e - 65535); e >= lo && v.getUint32(e, true) !== 0x06054b50;) e--;
  if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw new Error('no es un .zip');
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n > 0; n--) {
    if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw new Error('.zip dañado');
    const how = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), size = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    out.set(name, async () => {
      if (full > 60e6) throw new Error('archivo muy grande en el .zip');
      const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
      let d = b.subarray(s, s + size);
      if (how === 8) d = await inflate(d, full); else if (how) throw new Error('.zip con una compresión que no se puede leer');
      if (d.length !== full || crc32(d) !== crc) throw new Error('.zip dañado');
      return d;
    });
  }
  return out;
}
// descomprime sin pasarse de lo que el .zip dice que mide
async function inflate(d, full) {
  const r = new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out = new Uint8Array(full);
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    if (n + value.length > full) { r.cancel(); throw new Error('.zip dañado'); }
    out.set(value, n); n += value.length;
  }
  return out.subarray(0, n);
}

export const EXT = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/webm': 'webm' };
export const songFile = (s) => `${s.id}.${EXT[s.type] || 'mp3'}`;
