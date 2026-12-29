// Dónde hay charcos en la calle mojada. La misma cuenta en el shader del piso (lluvia.js, que los dibuja) y aquí en
// JavaScript (salpica.js, que tira el agua cuando los pisa una llanta): por eso el azar sale de enteros, que dan
// igual en cualquier teléfono o computadora, y no de fract(sin(...)), que cambia de una tarjeta de video a otra.

// azar 0..1 de una celda del piso (números enteros, también negativos)
export const CHARCO_HASH_GLSL = /* glsl */ `
float gyeCH(vec2 c) {
  uvec2 q = uvec2(ivec2(c));
  uint h = q.x * 0x9E3779B1u + q.y * 0x85EBCA77u;
  h ^= h >> 16; h *= 0x85EBCA6Bu;
  h ^= h >> 13; h *= 0xC2B2AE35u;
  h ^= h >> 16;
  return float(h >> 8) / 16777216.0;
}
float gyeCN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gyeCH(i), gyeCH(i + vec2(1.0, 0.0)), f.x), mix(gyeCH(i + vec2(0.0, 1.0)), gyeCH(i + vec2(1.0, 1.0)), f.x), f.y);
}
// cuánto charco hay en un punto plano del piso (0 a 1) con la calle así de mojada
float gyeCharco(vec2 p, float wet) {
  float pn = gyeCN(p * 0.11) * 0.62 + gyeCN(p * 0.41 + 7.3) * 0.38;
  float thr = 0.76 - 0.22 * wet;
  return smoothstep(thr, thr + 0.05, pn) * smoothstep(0.2, 0.55, wet);
}
`;

export function charcoHash(i, j) {
  let h = (Math.imul(i, 0x9E3779B1) + Math.imul(j, 0x85EBCA77)) | 0;
  h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B);
  h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35);
  h ^= h >>> 16;
  return (h >>> 8) / 16777216;
}
function ruido(x, z) {
  const i = Math.floor(x), j = Math.floor(z);
  let f = x - i, g = z - j;
  f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  const a = charcoHash(i, j), b = charcoHash(i + 1, j), c = charcoHash(i, j + 1), d = charcoHash(i + 1, j + 1);
  return (a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g;
}
const suave = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// lo mismo que gyeCharco: 0 seco o apenas mojado, 1 el medio del charco
export function charcoEn(x, z, wet) {
  if (wet <= 0.2) return 0;
  const thr = 0.76 - 0.22 * wet, a = ruido(x * 0.11, z * 0.11) * 0.62;
  if (a + 0.38 <= thr) return 0; // ni con el otro ruido al máximo
  return suave(thr, thr + 0.05, a + ruido(x * 0.41 + 7.3, z * 0.41 + 7.3) * 0.38) * suave(0.2, 0.55, wet);
}
