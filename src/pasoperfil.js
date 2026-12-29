// El perfil de altura de un paso elevado: dónde sube, dónde baja y cuánto levanta en cada punto de su largo.
// Vive aparte (sin three.js) porque lo usan el juego (elevated.js) y los pasos que preparan los datos
// (pipeline/pasos.mjs, que acomoda las columnas para que ninguna caiga en un carril).
export const RAMP = 55; // largo de cada rampa de un paso elevado
export const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const EMPATE = 25; // en cuántos metros toma la altura exacta de la vía a la que se une

// d: el paso como viene en elevated.json; L: su largo.
// d.r = [empieza a subir, ya está arriba, empieza a bajar, llega al suelo]: un puente largo trae sus rampas adentro.
// d.j = [altura, altura]: la punta no baja al suelo, se une arriba con otra vía elevada (null = esa punta sí baja).
export function perfilPaso(d, L) {
  // rampas: sobre las vías que llegan, o dentro del mismo puente si no hay espacio
  let a = Math.max(0, d.s0 - RAMP);
  let b = a + RAMP;
  let f = Math.min(L, d.s1 + RAMP);
  let e = f - RAMP;
  if (b > (a + f) / 2) { b = (a + f) / 2; e = b; }
  // así no se alargan sobre la avenida que llega, donde se abren los carriles laterales
  const inside = d.r && d.r[1] <= d.r[2];
  if (inside) [a, b, e, f] = d.r;
  const [ja, jb] = d.j || [null, null], altaA = ja != null, altaB = jb != null;
  const corta = Math.min(altaA ? RAMP : b - a, altaB ? RAMP : f - e);
  const H = d.H * Math.min(1, corta / RAMP + 0.15);
  // el tramo de puente que queda antes de la rampa va a ras del suelo (su calzada solo se dibuja aquí)
  let sA = inside ? Math.min(a, d.s0) : a, sB = inside ? Math.max(f, d.s1) : f;
  if (altaA) sA = 0;
  if (altaB) sB = L;
  const prof = (x) => {
    let y = !altaA && x < b ? H * smooth((x - a) / (b - a)) : !altaB && x > e ? H * smooth((f - x) / (f - e)) : H;
    if (altaA && x < EMPATE) y += (ja - H) * (1 - smooth(x / EMPATE));
    if (altaB && L - x < EMPATE) y += (jb - H) * (1 - smooth((L - x) / EMPATE));
    return y;
  };
  return { sA, sB, H, prof, altaA, altaB };
}
