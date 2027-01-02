// Lo que comparten el vehículo (rapierfisica.js) y lo que arrastra (quintarueda.js): con qué choca cada cosa, el agarre de la llanta
// y el giro de un punto.
export const SUELO = 1, MURO = 2, PASO = 4, TUNEL = 8, CARRO = 16, OTRO = 32, COLA = 64;
// para lo que va atrás: los puentes y túneles que cuentan para él, que no siempre son los del vehículo, y la orilla del agua
export const PASO2 = 128, TUNEL2 = 256, ORILLA = 512;
export const gr = (soy, choco) => ((soy << 16) | choco) >>> 0;

// el agarre de la llanta según cuánto se cruza (rad): sube hasta unos 8° y después baja un poco
export const cruz = (a) => Math.sin(1.4 * Math.atan(14.9 * a));

export function rot(q, x, y, z) {
  const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
  return { x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x };
}
