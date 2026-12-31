// Caminos de tierra: la forma. Una cinta más ancha que el camino, con las orillas que se deshacen en el terreno, las
// curvas redondeadas (las huellas las siguen), apoyada en las lomas, y que en el asfalto sube por encima de la vereda y
// se riega un poco sobre la calzada. El material, con las huellas de llanta endurecidas, está en tierramat.js.
// Aquí no se usa three, para poder probarlo con node (pipeline/smoke-tierra.mjs).
import { FIRMES } from './tierrafirme.js';
import { calzadaY } from './veredas.js';

export const ORILLA = 0.9;        // m que la cinta sale a cada lado del camino, para deshacer el borde
const PUNTA = 1.5;                // m que sigue después del último punto, borrándose (empata con el pedazo del cuadro de al lado)
const RIEGA = 2.6;                // m que la tierra entra en el asfalto
const Y = 0.08, Y_VEREDA = 0.192; // la vereda llega a 0,178
const OFF = typeof location !== 'undefined' && /[?&]tierra=no\b/.test(location.search); // para el «antes» de las pruebas

export const esTierra = (r) => !OFF && r.t === 'track' && !r.b && !r.pb && !r.u && !r.e && r.p.length >= 4 && !FIRMES.has(r.p.slice(0, 4).join());

const suave = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// línea del camino con las esquinas redondeadas: puntos [x, z]
export function redondear(p) {
  const q = [];
  for (let i = 0; i < p.length; i += 2) if (!q.length || Math.hypot(p[i] - q[q.length - 1][0], p[i + 1] - q[q.length - 1][1]) > 0.05) q.push([p[i], p[i + 1]]);
  const out = [q[0]];
  for (let i = 1; i < q.length - 1; i++) {
    const [ax, az] = q[i - 1], [x, z] = q[i], [bx, bz] = q[i + 1];
    const la = Math.hypot(x - ax, z - az), lb = Math.hypot(bx - x, bz - z);
    const ux = (x - ax) / la, uz = (z - az) / la, vx = (bx - x) / lb, vz = (bz - z) / lb;
    const giro = Math.acos(Math.max(-1, Math.min(1, ux * vx + uz * vz)));
    if (giro < 0.03) { out.push([x, z]); continue; }
    const t = Math.min(5, 0.46 * la, 0.46 * lb), n = Math.max(1, Math.ceil(giro / 0.16));
    for (let k = 0; k <= n; k++) { const s = k / n, a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s; out.push([a * (x - ux * t) + b * x + c * (x + vx * t), a * (z - uz * t) + b * z + c * (z + vz * t)]); }
  }
  if (q.length > 1) out.push(q[q.length - 1]);
  return out;
}

// La calzada más cercana a un punto: d = m hasta el borde (negativo adentro) y si de ese lado hay vereda.
function borde(calles, x, z) {
  let d = Infinity, c = null, vereda = false;
  for (const e of calles) {
    const p = e.p;
    for (let i = 0; i < p.length - 2; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const q = Math.hypot(x - ax - dx * t, z - az - dz * t) - e.hw;
      if (q < d) { d = q; c = e; vereda = !!(e.lados & (dx * (z - az) - dz * (x - ax) > 0 ? 1 : 2)); }
    }
  }
  return { d, c, vereda };
}

// Altura del suelo tal como se dibuja en una loma: la malla de 5 m con sus triángulos (world.js), que no coincide con el relieve.
const M = 5;
export function sueloDibujado(H) {
  const memo = new Map();
  const h = (i, j) => { const k = i * 65536 + j; let v = memo.get(k); if (v === undefined) memo.set(k, (v = H(i * M, j * M))); return v; };
  return (x, z) => {
    const i = Math.floor(x / M), j = Math.floor(z / M), u = x / M - i, v = z / M - j;
    const a = h(i + 1, j), b = h(i, j + 1);
    return u + v <= 1 ? h(i, j) * (1 - u - v) + a * u + b * v : h(i + 1, j + 1) * (u + v - 1) + a * (1 - v) + b * (1 - u);
  };
}

export class Tierra {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.dat = []; this.idx = []; this.matas = []; }
  get count() { return this.pos.length / 3; }
  get empty() { return this.idx.length === 0; }
}

const azar = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

// Agrega a t todos los caminos de tierra de un cuadro. plano: las calzadas (veredas.js); hfn: relieve o null.
export function ponerTierra(t, caminos, plano, hfn, { matas = 1, libre = null } = {}) {
  const dib = hfn ? sueloDibujado(hfn) : null;
  const suelo = hfn ? (x, z) => Math.max(hfn(x, z), dib(x, z)) : () => 0;
  const lineas = caminos.map((r) => redondear(r.p));
  caminos.forEach((r, cual) => {
    const L = lineas[cual], hw = r.w / 2, ancho = hw + ORILLA;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of L) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    // solo las calles que pasan cerca de este camino
    const calles = (plano ? plano.calles : []).filter((c) => {
      let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
      for (let i = 0; i < c.p.length; i += 2) { a0 = Math.min(a0, c.p[i]); a1 = Math.max(a1, c.p[i]); b0 = Math.min(b0, c.p[i + 1]); b1 = Math.max(b1, c.p[i + 1]); }
      const m = c.hw + 6;
      return a0 < x1 + m && a1 > x0 - m && b0 < z1 + m && b1 > z0 - m;
    });
    // --- puntos a lo largo: los de las curvas y, entre ellos, cada 2 m en las lomas o junto a una calle, cada 8 m en lo plano ---
    const n0 = L.length, a = L[0], b = L[1], y = L[n0 - 2], w = L[n0 - 1];
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, lb = Math.hypot(w[0] - y[0], w[1] - y[1]) || 1;
    const E = [[a[0] - ((b[0] - a[0]) / la) * PUNTA, a[1] - ((b[1] - a[1]) / la) * PUNTA], ...L, [w[0] + ((w[0] - y[0]) / lb) * PUNTA, w[1] + ((w[1] - y[1]) / lb) * PUNTA]];
    const pts = []; // x, z, s
    let s = -PUNTA;
    for (let i = 0; i < E.length - 1; i++) {
      const [ax, az] = E[i], [bx, bz] = E[i + 1], l = Math.hypot(bx - ax, bz - az);
      let k = 0;
      while (k < l - 0.2) {
        const x = ax + ((bx - ax) * k) / l, z = az + ((bz - az) * k) / l;
        const d = calles.length ? borde(calles, x, z).d : Infinity;
        pts.push([x, z, s + k]);
        // cerca del borde, pasos cortos: ahí sube a la vereda y baja a la calzada
        k += d > 12 ? (hfn ? 2 : 8) : d > 3.2 ? Math.min(2, d - 2.6) : d > -RIEGA - 0.6 ? 0.35 : 1;
      }
      s += l;
    }
    pts.push([...E[E.length - 1], s]);
    const total = s - PUNTA, n = pts.length;
    // --- tangentes, altura y cuánto se ve en cada punto ---
    const cols = hfn ? 5 : 1; // en las lomas, también puntos a lo ancho
    let fila = -1, fase = Math.floor(azar(a[0], a[1], 1) * 12);
    for (let i = 0; i < n; i++) {
      const [x, z, ss] = pts[i], p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)];
      let ax = x - p[0], az = z - p[1], bx = q[0] - x, bz = q[1] - z;
      const l1 = Math.hypot(ax, az), l2 = Math.hypot(bx, bz);
      if (l1 < 1e-6) { ax = bx / l2; az = bz / l2; } else { ax /= l1; az /= l1; }
      if (l2 < 1e-6) { bx = ax; bz = az; } else { bx /= l2; bz /= l2; }
      let tx = ax + bx, tz = az + bz;
      const lt = Math.hypot(tx, tz) || 1; tx /= lt; tz /= lt;
      const mit = Math.min(1.6, 1 / Math.max(0.4, tx * ax + tz * az));
      const e = calles.length ? borde(calles, x, z) : { d: Infinity };
      // en el asfalto la tierra se va perdiendo; más adentro ya no se dibuja nada
      let ver = suave(-PUNTA, 0, ss) * suave(total + PUNTA, total, ss), abre = 0;
      if (e.d < 0.6) { ver *= suave(-RIEGA, -0.5, e.d); abre = 0.7 * suave(0.6, -1.4, e.d); }
      if (e.d < -RIEGA - 0.4) { fila = -1; continue; }
      let yy = Y;
      if (e.d < 2.4) {
        const cy = (e.c.r ? calzadaY(e.c.r) : e.c.w >= 9 ? 0.12 : 0.1) + 0.014;
        yy = e.vereda ? (e.d > 0.12 ? Y + (Y_VEREDA - Y) * suave(2.3, 1.85, e.d) : cy + (Y_VEREDA - cy) * suave(-0.25, 0.12, e.d)) : Y + (cy + 0.02 - Y) * suave(2.2, 0.4, e.d);
      }
      if (hfn && e.d < 2.4) yy += 0.05; // la calzada se apoya en otros puntos del relieve
      const base = t.count, an = ancho + abre;
      for (let k = 0; k <= cols; k++) {
        const u = an * (1 - (2 * k) / cols), vx = x - tz * mit * u, vz = z + tx * mit * u;
        let nx = 0, ny = 1, nz = 0;
        if (hfn) { nx = hfn(vx - 1.5, vz) - hfn(vx + 1.5, vz); nz = hfn(vx, vz - 1.5) - hfn(vx, vz + 1.5); const l = Math.hypot(nx, 3, nz); nx /= l; ny = 3 / l; nz /= l; }
        t.pos.push(vx, suelo(vx, vz) + yy, vz); t.nor.push(nx, ny, nz); t.uv.push(u, ss + fase); t.dat.push(tx, tz, ver, hw + abre);
      }
      if (fila >= 0) for (let k = 0; k < cols; k++) { const o = fila + k, m = base + k; t.idx.push(o, m + 1, o + 1, o, m, m + 1); }
      fila = base;
    }
    // --- monte seco en las orillas ---
    if (!matas) return;
    for (let i = 0; i < n - 1; i++) {
      const [ax, az, sa] = pts[i], [bx, bz, sb] = pts[i + 1], l = sb - sa;
      if (sa < 0 || sb > total) continue;
      const tx = (bx - ax) / l, tz = (bz - az) / l;
      const cuantas = (l * 2.6 * matas) + azar(ax, az, 2);
      for (let k = 1; k <= cuantas; k++) {
        const f = azar(ax, az, k * 3 + 4), lado = azar(ax, az, k * 3 + 5) < 0.5 ? -1 : 1, x = ax + (bx - ax) * f, z = az + (bz - az) * f;
        // a manchones: tramos tupidos y tramos pelados
        if (0.5 + 0.5 * Math.sin(x * 0.21 + lado) * Math.cos(z * 0.17 - lado) + 0.25 * Math.sin((x + z) * 0.9) < 0.42) continue;
        const u = lado * (hw + 0.15 + 1.25 * azar(ax, az, k * 3 + 6)), mx = x - tz * u, mz = z + tx * u;
        if (calles.length && borde(calles, mx, mz).d < 2.1) continue;
        // que no salga en medio de otro camino de tierra
        let cae = false;
        for (let o = 0; o < lineas.length && !cae; o++) for (let g = 1; g < lineas[o].length; g++) {
          const [px, pz] = lineas[o][g - 1], dx = lineas[o][g][0] - px, dz = lineas[o][g][1] - pz, tt = Math.max(0, Math.min(1, ((mx - px) * dx + (mz - pz) * dz) / (dx * dx + dz * dz || 1)));
          if (Math.hypot(mx - px - dx * tt, mz - pz - dz * tt) < caminos[o].w / 2 + 0.1) { cae = true; break; }
        }
        if (cae || (libre && !libre(mx, mz))) continue;
        t.matas.push([mx, suelo(mx, mz), mz, azar(mx, mz, 1), azar(mx, mz, 2)]);
      }
    }
  });
  return t;
}
