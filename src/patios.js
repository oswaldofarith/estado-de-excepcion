// Las plantas del patio de adelante de las casas de La Rioja y de Ciudad Celeste (Oswaldo: "las casas suelen tener
// plantas en su patio delantero"): jardineras con césped o tierra y en ellas arbustos redondos, palmitas, cicas,
// veraneras y flores de colores, y alguna maceta junto a la puerta. Nada cae sobre la calle ni sobre la vereda
// (se mide contra las calles del grafo). Arte original, formas sencillas.
import { PRIM, M } from './geom.js';
import { obx } from './oeste.js';
import { heightAt } from './terrain.js';
import { graph, edgesNear, distToEdge } from './graph.js';

const GRAMA = '#5f8f3e', TIERRA = '#5a4434', BORDE = '#cfc8b8', MACETA = '#b5603c';
const HOJAS = ['#3f7a35', '#4a8a3c', '#356b2e', '#5a9a44'];
const FLORES = ['#e8457a', '#f2c230', '#f4f1ea', '#c04bd1', '#e8582a', '#ff8fb1'];

// ¿el punto queda lejos de la calzada y su vereda? (sin grafo todavía, sí)
export function lejosDeCalle(x, z, extra = 1.7) {
  if (!graph || !graph.cells || !graph.cells.size) return true;
  for (const e of edgesNear(x, z, 14)) {
    if (!e.drive) continue;
    if (distToEdge(e, x, z).d < e.w / 2 + extra) return false;
  }
  return true;
}
const rnd0 = (s) => { let k = Math.floor((Math.abs(Math.sin(s * 91.7) * 43758.5) % 1) * 2147483646) + 1; return () => ((k = (k * 16807) % 2147483647) / 2147483647); };

// una planta en (x, z): k elige el tipo
export function planta(b, x, y, z, k, r, low) {
  const hoja = HOJAS[Math.floor(r() * HOJAS.length)];
  switch (k) {
    case 0: { // arbusto redondo (podado)
      const s = 0.55 + r() * 0.45;
      b.addGeometry(PRIM.ico, M(x, y + s * 0.45, z, s * 1.2, s * 0.95, s * 1.2, r() * 6), hoja);
      if (!low && r() < 0.5) b.addGeometry(PRIM.ico, M(x + 0.25 * s, y + s * 0.8, z - 0.15 * s, s * 0.7, s * 0.6, s * 0.7, r() * 6), hoja);
      break;
    }
    case 1: { // palmita (areca): varios tallos finos con sus hojas arqueadas
      const n = low ? 2 : 3, s = 0.7 + r() * 0.4;
      for (let i = 0; i < n; i++) {
        const dx = (r() - 0.5) * 0.4, dz = (r() - 0.5) * 0.4, h = (1.3 + r() * 0.8) * s;
        b.addGeometry(PRIM.cyl6, M(x + dx, y + h / 2, z + dz, 0.07, h, 0.07), '#8a8a5a');
        for (let j = 0; j < (low ? 3 : 5); j++) {
          const a = (j / 5) * Math.PI * 2 + r();
          b.addGeometry(PRIM.box, M(x + dx + Math.cos(a) * 0.45 * s, y + h - 0.08, z + dz + Math.sin(a) * 0.45 * s, 0.95 * s, 0.04, 0.22 * s, -a, 0, -0.45), '#4f9a3e');
        }
      }
      break;
    }
    case 2: { // cica: el tronquito y la roseta de hojas duras
      const s = 0.6 + r() * 0.3;
      b.addGeometry(PRIM.cyl6, M(x, y + 0.2 * s, z, 0.3 * s, 0.4 * s, 0.3 * s), '#6b5a3e');
      for (let j = 0; j < (low ? 4 : 8); j++) {
        const a = (j / 8) * Math.PI * 2;
        b.addGeometry(PRIM.box, M(x + Math.cos(a) * 0.42 * s, y + 0.5 * s, z + Math.sin(a) * 0.42 * s, 0.95 * s, 0.05, 0.16 * s, -a, 0, 0.35), '#2f6b2a');
      }
      break;
    }
    case 3: { // veranera: el matorral con su flor fucsia o naranja
      const s = 0.7 + r() * 0.4, fl = r() < 0.7 ? '#d62f86' : '#ef7a2c';
      b.addGeometry(PRIM.ico, M(x, y + s * 0.6, z, s * 1.3, s * 1.2, s * 1.3, r() * 6), hoja);
      if (!low) for (let j = 0; j < 5; j++) { const a = j * 1.26 + r(); b.addGeometry(PRIM.ico, M(x + Math.cos(a) * 0.45 * s, y + s * (0.75 + r() * 0.4), z + Math.sin(a) * 0.45 * s, 0.42 * s, 0.34 * s, 0.42 * s, a), fl); }
      else b.addGeometry(PRIM.ico, M(x, y + s * 1.05, z, s * 0.9, s * 0.4, s * 0.9), fl);
      break;
    }
    default: { // flores bajas: matitas con sus colores
      const n = low ? 2 : 5, c = FLORES[Math.floor(r() * FLORES.length)];
      for (let i = 0; i < n; i++) {
        const dx = (r() - 0.5) * 0.9, dz = (r() - 0.5) * 0.5;
        b.addGeometry(PRIM.ico, M(x + dx, y + 0.18, z + dz, 0.42, 0.32, 0.42, r() * 6), '#4a8a3c');
        if (!low) b.addGeometry(PRIM.ico, M(x + dx, y + 0.36, z + dz, 0.26, 0.14, 0.26, r() * 6), c);
      }
    }
  }
}

// las jardineras delante de una fachada: A→B el frente, (nx, nz) hacia adentro de la casa; la calle queda en v < 0.
// v0..v1 (negativos): la franja del patio; huecos: tramos de u sin plantas (la puerta, la entrada del carro)
export function patioFrente(b, ax, az, bx, bz, nx, nz, opts = {}, low = false) {
  const W = Math.hypot(bx - ax, bz - az);
  if (W < 4) return;
  const ux = (bx - ax) / W, uz = (bz - az) / W, ang = Math.atan2(uz, ux);
  const v0 = opts.v0 ?? -2.1, v1 = opts.v1 ?? -0.35, r = rnd0(ax * 0.37 + az * 0.61);
  const X = (u, v) => ax + ux * u + nx * v, Z = (u, v) => az + uz * u + nz * v;
  const huecos = opts.huecos || [[W * 0.42, W * 0.62]];
  const libre = (u) => !huecos.some(([h0, h1]) => u > h0 - 0.4 && u < h1 + 0.4);
  // tramos de jardinera entre los huecos
  const tramos = [];
  let u = 0.35;
  for (const [h0, h1] of [...huecos].sort((p, q) => p[0] - q[0])) { if (h0 - 0.4 - u > 1.2) tramos.push([u, h0 - 0.4]); u = Math.max(u, h1 + 0.4); }
  if (W - 0.35 - u > 1.2) tramos.push([u, W - 0.35]);
  for (const [t0, t1] of tramos) {
    // se acorta la franja si la vereda está cerca
    let va = v0;
    while (va < v1 - 0.6 && !(lejosDeCalle(X(t0, va), Z(t0, va)) && lejosDeCalle(X(t1, va), Z(t1, va)))) va += 0.35;
    if (va > v1 - 0.6) continue;
    const um = (t0 + t1) / 2, vm = (va + v1) / 2, y = heightAt(X(um, vm), Z(um, vm));
    const tierra = opts.tierra ?? r() < 0.45;
    obx(b, X(um, vm), y, Z(um, vm), t1 - t0, 0.06, v1 - va, ang, tierra ? TIERRA : GRAMA);
    if (tierra && !low) obx(b, X(um, va + 0.05), y, Z(um, va + 0.05), t1 - t0, 0.16, 0.1, ang, BORDE);
    // las plantas: una cada metro y algo, a lo largo de la franja
    const paso = low ? 2.4 : 1.25;
    for (let s = t0 + 0.5; s < t1 - 0.3; s += paso * (0.85 + r() * 0.3)) {
      if (!libre(s)) continue;
      const v = va + 0.4 + r() * Math.max(0.05, v1 - va - 0.8), x = X(s, v), z = Z(s, v);
      const k = Math.floor(r() * 5);
      planta(b, x, heightAt(x, z) + 0.05, z, k, r, low);
    }
  }
  // una maceta grande junto a la puerta
  if (!low && opts.maceta !== false && huecos.length) {
    const [h0] = huecos[0], x = X(h0 - 0.1, v1 - 0.4), z = Z(h0 - 0.1, v1 - 0.4);
    if (lejosDeCalle(x, z)) {
      const y = heightAt(x, z);
      b.addGeometry(PRIM.cyl8, M(x, y + 0.3, z, 0.55, 0.6, 0.55), MACETA);
      planta(b, x, y + 0.55, z, r() < 0.5 ? 2 : 1, r, low);
    }
  }
}
