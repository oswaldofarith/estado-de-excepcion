// Relieve: los cerros Santa Ana y del Carmen como "chichones" suaves.
let HILLS = [];
export function setHills(h) { HILLS = h.map((x) => ({ ...x, R: x.r * 1.35 })); }
export function heightAt(x, z) {
  let y = 0;
  for (const h of HILLS) {
    const dx = x - h.x, dz = z - h.z;
    const d2 = (dx * dx + dz * dz) / (h.R * h.R);
    if (d2 < 1) { const t = 1 - d2; y += h.h * t * t; }
  }
  return y;
}
export function hillsNear(x0, z0, x1, z1) {
  return HILLS.some((h) => h.x + h.R > x0 && h.x - h.R < x1 && h.z + h.R > z0 && h.z - h.R < z1);
}
