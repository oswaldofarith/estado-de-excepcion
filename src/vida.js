// Cuánto vive lo que un decorado anota (personas, bancas): existe mientras exista ese decorado. El Builder (geom.js) avisa cuando arma
// su geometría y la geometría avisa cuando se libera, como con los carros parqueados (parked.js).
// vida(b) → { n: geometrías vivas, hubo: ya se armó alguna vez }
export function vida(b) {
  if (b._vida) return b._vida;
  const v = b._vida = { n: 0, hubo: false }, antes = b._onBuild;
  b._onBuild = function (g) {
    if (antes) antes.call(this, g);
    v.n++; v.hubo = true;
    g.addEventListener('dispose', () => { v.n = Math.max(0, v.n - 1); });
  };
  return v;
}
export const viva = (v) => !v || v.n > 0;
export const muerta = (v) => !!v && v.hubo && v.n === 0;

// anotaciones por celdas, para buscar solo las de cerca
export class Celdas {
  constructor(lado = 48) { this.lado = lado; this.m = new Map(); this.n = 0; }
  k(x, z) { return Math.floor(x / this.lado) + ',' + Math.floor(z / this.lado); }
  pon(o) { const k = this.k(o.x, o.z); let c = this.m.get(k); if (!c) this.m.set(k, (c = [])); c.push(o); this.n++; return o; }
  quita(o) { const k = this.k(o.x, o.z), c = this.m.get(k), i = c ? c.indexOf(o) : -1; if (i >= 0) { c.splice(i, 1); this.n--; if (!c.length) this.m.delete(k); } }
  cerca(x, z, r, fn) {
    const L = this.lado, i0 = Math.floor((x - r) / L), i1 = Math.floor((x + r) / L), j0 = Math.floor((z - r) / L), j1 = Math.floor((z + r) / L);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.m.get(i + ',' + j); if (c) for (let q = c.length - 1; q >= 0; q--) fn(c[q]); }
  }
}
export const azar = (n) => { let s = (n >>> 0) % 2147483646 + 1; return () => ((s = (s * 48271) % 2147483647) / 2147483647); };
export const huella = (x, z) => (Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663)) >>> 0;
