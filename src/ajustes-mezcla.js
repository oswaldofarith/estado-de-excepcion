// Cuentas entre dos copias de los ajustes de Admin (adminprefs.js), sin importar nada: qué cambió de una a otra y cómo
// se ponen esos cambios encima de una tercera. Así, guardar para todos no pisa lo que se haya guardado desde otro
// aparato. Sirve para cualquier ajuste nuevo que sea JSON sencillo (objetos, listas, números y textos).
//
// Un cambio es { '["colors","m_kia_rio"]': ['#112233'], '["off","car:m_kia_rio"]': true, … }: el camino hasta el dato
// y su valor nuevo; null = se quita. La lista «off» se cuenta por elemento; las demás listas (los colores de un carro)
// van enteras.
const MALAS = new Set(['__proto__', 'constructor', 'prototype']);
const esObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export function plano(d, pre = [], r = {}) {
  for (const [k, v] of Object.entries(d || {})) {
    if (MALAS.has(k) || v == null) continue;
    const c = [...pre, k];
    if (!pre.length && k === 'off' && Array.isArray(v)) for (const x of v) r[JSON.stringify([k, String(x)])] = true;
    else if (esObj(v)) plano(v, c, r);
    else if (!pre.length && !Array.isArray(v)) continue; // sec, rev: marcas del formato, no ajustes
    else r[JSON.stringify(c)] = v;
  }
  return r;
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// lo que hay que cambiarle a «a» para que quede como «b»
export function cambios(a, b) {
  const A = plano(a), B = plano(b), r = {};
  for (const k of Object.keys(B)) if (!igual(A[k], B[k])) r[k] = B[k];
  for (const k of Object.keys(A)) if (!(k in B)) r[k] = null;
  return r;
}
// «d» con esos cambios puestos (una copia); un camino que no se entiende se salta
export function pon(d, c) {
  const r = JSON.parse(JSON.stringify(d || {})), off = new Set(Array.isArray(r.off) ? r.off : []);
  for (const [k, v] of Object.entries(c || {})) {
    let p;
    try { p = JSON.parse(k); } catch { continue; }
    if (!Array.isArray(p) || !p.length || p.some((x) => typeof x !== 'string' || MALAS.has(x))) continue;
    if (p[0] === 'off') { if (p.length === 2) { if (v) off.add(p[1]); else off.delete(p[1]); } continue; }
    let o = r;
    for (const x of p.slice(0, -1)) { if (!esObj(o[x])) { if (v == null) { o = null; break; } o[x] = {}; } o = o[x]; }
    if (!o) continue;
    const u = p[p.length - 1];
    if (v == null) delete o[u]; else o[u] = v;
  }
  r.off = [...off];
  return r;
}
export const cuantos = (c) => Object.keys(c || {}).length;
