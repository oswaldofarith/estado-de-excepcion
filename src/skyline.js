// Dónde puede haber edificios altos en Guayaquil y cuántos pisos tienen las casas en el resto.
// Torres solo en el Centro, Puerto Santa Ana, Kennedy por la Av. Francisco de Orellana, la Joaquín
// Orrantia, alrededor del Mall del Sol, la Av. de las Américas y Kennedy Norte. En los barrios (Sauces, Alborada,
// Samanes, Guayacanes, Vergeles, Floresta, Guasmo, Cristo del Consuelo y demás) las casas tienen de
// 1 a 3 pisos, la mayoría de 2.
const TALL_SECTORS = /^Centro$|^Puerto Santa Ana$|^Kennedy Norte$/;
// ejes de avenidas (puntos de los rótulos del mapa, de sur a norte) y el ancho de la franja a cada lado
const CORRIDORS = [
  { r: 260, p: [[-1548, -2472], [-1380, -2718], [-1379, -2849], [-1548, -3131], [-1483, -3874], [-1361, -4000], [-1370, -4251], [-1517, -4511]] }, // Av. Francisco de Orellana (Kennedy)
  { r: 230, p: [[-963, -1257], [-943, -1731], [-933, -2211], [-769, -3260], [-638, -3550], [-381, -3982], [-305, -4142], [-293, -4502], [-319, -4756], [-139, -5144], [-83, -5312]] }, // Av. de las Américas
  { r: 260, p: [[-1361, -4000], [-926, -3945], [-544, -3861]] }, // Joaquín Orrantia
  { r: 480, p: [[-967, -4101]] }, // Mall del Sol
];
function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export function tallAllowed(x, z, sector) {
  if (sector && TALL_SECTORS.test(sector)) return true;
  for (const c of CORRIDORS) {
    const p = c.p;
    if (p.length === 1) { if (Math.hypot(x - p[0][0], z - p[0][1]) < c.r) return true; continue; }
    for (let i = 0; i < p.length - 1; i++) if (segDist(x, z, p[i], p[i + 1]) < c.r) return true;
  }
  return false;
}

const hash = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + 5.31) * 43758.5453) % 1;
const MAX_LOW = 3 * 3.2 + 1; // tres pisos
// Altura de un edificio común fuera de las zonas de torres: si pasa de 3 pisos, se reparte en
// 1 piso (20 %), 2 pisos (60 %) o 3 pisos (20 %). Galpones y locales muy grandes quedan en una nave alta.
export function lowRiseHeight(h, cx, cz, area) {
  if (h <= MAX_LOW) return h;
  if (area > 2500) return Math.min(h, 12);
  const r = hash(cx, cz);
  const floors = r < 0.2 ? 1 : r < 0.8 ? 2 : 3;
  return floors * 3.2 + 1;
}
