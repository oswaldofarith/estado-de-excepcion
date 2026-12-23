// Cableado soterrado: en las urbanizaciones de Samborondón y Daule, Ciudad Santiago y la Vía a la Costa (La Puntilla, Isla Mocolí, Ciudad Celeste, la vía
// a Samborondón y a Salitre, La Aurora, Villa Club, La Joya, Villa del Rey…) la luz, el teléfono y el internet van
// bajo tierra, así que ahí barrio.js no pone postes de tendido ni cables (las luminarias de streets.js siguen).
// Sin three.js: lo usan barrio.js en el juego y pipeline/smoke-soterrado.mjs.
//
// Dónde rige:
// - REGION: la orilla norte y este del río Daule y la oeste y norte del Babahoyo (Samborondón, con Isla Mocolí y la
//   vía a Salitre hasta el borde del mapa) más La Aurora, Villa Club y La Joya al norte del Daule (cantón Daule). El
//   contorno va por el medio de los ríos, así que Guayaquil, Durán y Pascuales quedan fuera y conservan sus cables.
// - Dentro de REGION: toda etapa cerrada (las `etapas` con muro de data/places.json: aurora, lajoya, villaclub,
//   mocoli…), todo sector con nombre de data/sectors.json (las urbanizaciones que OSM dibuja o marca con un punto), lo
//   que queda a menos de CERCA metros de esos contornos (calles de acceso y avenidas internas) y toda la península de
//   La Puntilla al km 10 con Isla Mocolí (urbanizaciones y plazas de punta a punta).
// - Fuera de REGION, en EXTRA (Ciudad Santiago en la vía a Daule y la Vía a la Costa): solo las etapas y los sectores
//   con contorno (Puerto Azul, Belohorizonte, Portofino, Terra Nostra, Costasol, Ciudad Olimpo, Vía di Vento…) y lo que
//   queda a menos de CERCA_X metros de ellos; la vía, Chongón, las comunas y los recintos conservan sus cables.
// - Siguen con cables los pueblos y recintos de antes (Buijo Histórico, Los Lojas, La Condolencia…), las cooperativas
//   y los caminos del campo de la vía a Salitre.

export const REGION = [-8700, -21500, -8175, -20500, -8175, -20000, -7950, -19500, -7300, -19050, -6750, -19000, -6300, -19400, -6050, -19100, -6000, -18500, -6110, -18000, -5900, -17500, -5360, -17000, -5160, -16500, -5500, -16100, -6200, -15900, -6200, -15500, -6175, -15000, -6150, -14500, -5900, -14100, -5100, -14050, -4300, -14500, -3400, -15000, -2800, -15550, -2100, -15100, -1000, -15000, -100, -15000, 25, -14500, -400, -14000, -1025, -13500, -1160, -13000, -1060, -12500, -1010, -12000, -850, -11500, -575, -11000, -210, -10500, 50, -10000, 260, -9500, 600, -9000, 825, -8500, 850, -8000, 810, -7500, 750, -7000, 725, -6500, 840, -6000, 1000, -5500, 1075, -5000, 1140, -4500, 1260, -4000, 2000, -3400, 3450, -4000, 3700, -4500, 3900, -5000, 4000, -5500, 4000, -6000, 3900, -6500, 3750, -7000, 3600, -7500, 3800, -8500, 3820, -9000, 3750, -9500, 3740, -10000, 3700, -10500, 4300, -11300, 5000, -11600, 6000, -11100, 7000, -10750, 8500, -10600, 9600, -10900, 10200, -11500, 10100, -12300, 9300, -13000, 8800, -13700, 8600, -14500, 8450, -15000, 8500, -15500, 8700, -16000, 8900, -16500, 9100, -17000, 9800, -17600, 10700, -17900, 11500, -17900, 11500, -21500];
// nombres de sector que no son urbanización (pueblos, recintos, cooperativas, cárceles) o puntos de OSM cuyo alcance
// cubre campo abierto
export const PUEBLOS = /Buij[oó] Hist|Los Lojas|Condolencia|70 cuadras|Cooperativa|Penitenciar|Privaci[oó]n de la Libertad|Redondel|ECOTEC|Comuna|Recinto|Chongoncito|Maic\d/i;
const CERCA = 120;
const CELL = 250;
const CERCA_X = 80;
// cajas [x0, z0, x1, z1] fuera de REGION donde también rige: la Vía a la Costa y Ciudad Santiago (vía a Daule)
export const EXTRA = [[-24500, -2300, -8200, 7000], [-7400, -19000, -5950, -18150]];
const inExtra = (x, z) => EXTRA.some((b) => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]);
const inPuntilla = (x, z) => z > -12800 && x < 4300; // ya dentro de REGION: de La Puntilla al km 10 e Isla Mocolí

export function pip(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export function bounds(p) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  return [x0, z0, x1, z1];
}
function near(p, x, z, r) {
  const r2 = r * r;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const ax = p[j], az = p[j + 1], dx = p[i] - ax, dz = p[i + 1] - az;
    const L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const qx = ax + dx * t - x, qz = az + dz * t - z;
    if (qx * qx + qz * qz < r2) return true;
  }
  return false;
}
const RP = REGION.flat();
const RB = bounds(RP);
export const inRegion = (x, z) => x >= RB[0] && x <= RB[2] && z >= RB[1] && z <= RB[3] && pip(RP, x, z);

// places: data/places.json; sectors: instancia de Sectors (sectors.js) o null. Devuelve (x, z) => true donde el
// cableado va bajo tierra.
export function makeSoterrado(places, sectors) {
  const etapas = [], all = [], extra = [];
  const add = (list, p) => {
    const b = bounds(p), cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2;
    if (inRegion(cx, cz) || inRegion(p[0], p[1])) list.push({ p, b });
    else if (inExtra(cx, cz)) extra.push({ p, b });
  };
  for (const v of Object.values(places || {})) {
    if (!v || !Array.isArray(v.etapas)) continue;
    for (const e of v.etapas) if (e && Array.isArray(e.p) && e.p.length >= 6) add(etapas, e.p);
  }
  all.push(...etapas);
  if (sectors && sectors.polys) for (const q of sectors.polys) if (q.p && !PUEBLOS.test(q.n || '')) add(all, q.p);
  // rejilla: qué contornos (agrandados CERCA) tocan cada celda
  const grid = new Map();
  for (const [k, list] of [['e', etapas], ['a', all], ['x', extra]]) list.forEach((o, i) => {
    const [x0, z0, x1, z1] = o.b;
    for (let cx = Math.floor((x0 - CERCA) / CELL); cx <= Math.floor((x1 + CERCA) / CELL); cx++)
      for (let cz = Math.floor((z0 - CERCA) / CELL); cz <= Math.floor((z1 + CERCA) / CELL); cz++) {
        const key = k + (cx * 100000 + cz);
        let l = grid.get(key);
        if (!l) grid.set(key, (l = []));
        l.push(o);
      }
  });
  const test = (k, x, z, r) => {
    const l = grid.get(k + (Math.floor(x / CELL) * 100000 + Math.floor(z / CELL)));
    if (l) for (const o of l) {
      const b = o.b;
      if (x < b[0] - r || x > b[2] + r || z < b[1] - r || z > b[3] + r) continue;
      if (pip(o.p, x, z) || (r > 0 && near(o.p, x, z, r))) return true;
    }
    return false;
  };
  return (x, z) => {
    if (!inRegion(x, z)) {
      if (!inExtra(x, z)) return false;
      const n = sectors ? sectors.at(x, z) : null;
      return test('x', x, z, n && PUEBLOS.test(n) ? 0 : CERCA_X);
    }
    const n = sectors ? sectors.at(x, z) : null;
    if (n && PUEBLOS.test(n)) return test('e', x, z, 0);
    if (inPuntilla(x, z) || n) return true;
    return test('a', x, z, CERCA);
  };
}
