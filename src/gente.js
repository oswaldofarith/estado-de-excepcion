// Tamaño de las personas. Desde arriba se dibujan un 45 % más grandes para que se lean entre carros y
// edificios; en la vista baja eso las hace ver gigantes, así que main.js baja «k» hasta el tamaño real.
// Las personas sueltas (actors.js, hero.js, carjack.js) se anotan aquí; la multitud (crowd.js) lee k al posarlas.
export const UP = 1.45; // aumento de la vista de arriba
export const LOW = 0.64; // en la vista baja: 1.45 × 0.64 ≈ 0.93, gente de 1,65 a 1,80 m
export const gente = { k: 1 };
const reg = [];
// g: grupo de la persona; base: su escala de la vista de arriba
export function regPerson(g, base) {
  g.userData.baseScale = base;
  g.scale.setScalar(base * gente.k);
  reg.push(new WeakRef(g));
  if (reg.length > 400) prune();
}
function prune() {
  for (let i = reg.length - 1; i >= 0; i--) if (!reg[i].deref()) reg.splice(i, 1);
}
// cambia k; devuelve true si cambió (para que la multitud se vuelva a posar)
export function setGenteK(k) {
  if (Math.abs(k - gente.k) < 0.002) return false;
  gente.k = k;
  for (let i = reg.length - 1; i >= 0; i--) {
    const g = reg[i].deref();
    if (!g) { reg.splice(i, 1); continue; }
    g.scale.setScalar(g.userData.baseScale * k);
  }
  return true;
}
