// El haz de los faros sobre la calle: una sola pieza para todos los vehículos. Cuelga del vehículo y no de su
// carrocería: antes se inclinaba con ella, y al soltar el acelerador o frenar (la trompa baja) el lado lejano, a 22 m,
// quedaba más de un metro bajo la calle y la luz se cortaba en línea recta. Ahora se tiende sobre el piso de adelante
// y sigue las subidas, las bajadas y las rampas de los pasos a desnivel.
import * as THREE from 'three';
import { NIGHT, beamMat } from './fx.js';
import { heightAt } from './terrain.js';

const ALTO = 0.22; // sobre el terreno: la calle se dibuja ~0,1 m más arriba
const TRAMOS = 8; // pedazos a lo largo, para que se curve
const geos = new Map();

// La altura de cada punto de la malla es (avance)²: así scale.y curva el haz y rotation.z lo inclina, sin armar una malla
// por carro. frenos: además, atrás, el reflejo rojo en la calle mojada (u de 2 a 3; fx.js lo dibuja solo si llovió).
function geo(L, largo, hw, frenos) {
  const key = `${L}|${largo}|${hw}|${frenos}`;
  let g = geos.get(key);
  if (g) return g;
  const x0 = L / 2 + 0.2, P = [], U = [], I = [];
  for (let i = 0; i <= TRAMOS; i++) {
    const t = i / TRAMOS;
    P.push(x0 + largo * t, t * t, -hw, x0 + largo * t, t * t, hw);
    U.push(0, 1 - t, 1, 1 - t);
    if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
  }
  if (frenos) {
    const r0 = -L / 2 - 0.15, n = P.length / 3;
    P.push(r0, 0, -1.5, r0, 0, 1.5, r0 - 8, 0, 1.5, r0 - 8, 0, -1.5);
    U.push(2, 0, 2, 1, 3, 1, 3, 0);
    I.push(n, n + 2, n + 1, n, n + 3, n + 2);
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.userData = { x0, largo, hw };
  geos.set(key, g);
  return g;
}

// se cuelga del grupo del vehículo (g), que solo gira hacia donde va
export function ponHaz(g, L, { largo = 24, hw = 7, frenos = false } = {}) {
  const m = new THREE.Mesh(geo(L, largo, hw, frenos), beamMat);
  m.visible = false;
  m.renderOrder = 2;
  m.position.y = ALTO;
  m.scale.y = 0;
  g.add(m);
  g.userData.beam = m;
  return m;
}

// Altura de la calzada en (x, z), siguiendo desde la altura `antes`: la vía en la que va el vehículo, otra que empieza
// ahí (una rampa) o el terreno.
export function calzada(v, x, z, antes) {
  const g = heightAt(x, z), el = v.world.elev;
  if (!el) return g;
  if (v.el) {
    const p = v.el, q = el.project(p, x, z);
    if (q && q.s > p.sA && q.s < p.sB) {
      const y = el.yAt(p, q.s, x, z);
      if (Math.abs(q.lat) < p.hw + 1.5 || Math.abs(y - g) > 1.2) return y; // en lo alto de una curva el haz no cae al suelo
    }
  }
  const cerca = el.near(x, z);
  if (cerca) for (const [p, idx] of cerca) {
    if (p === v.el) continue;
    const q = el.project(p, x, z, idx);
    if (!q || Math.abs(q.lat) > p.hw || q.s < p.sA || q.s > p.sB) continue;
    const y = el.yAt(p, q.s, x, z);
    if (Math.abs(y - antes) < 0.9) return y;
  }
  return g;
}

const N = 4, H = new Float64Array(N + 1);
// Tiende el haz sobre lo que hay adelante. Se llama cada vez que el vehículo se acomoda; la cuenta solo se rehace de
// noche y cuando ya se movió un poco.
export function tiendeHaz(v) {
  const m = v.mesh, b = m.userData.beam;
  if (!b.visible || NIGHT.value <= 0.02) return;
  const x = v.pos.x, z = v.pos.z, h = v.heading, u = b.userData;
  if (!(Math.abs(x - u.x) + Math.abs(z - u.z) < 0.5 && Math.abs(h - u.h) < 0.02 && u.el === v.el)) {
    u.x = x; u.z = z; u.h = h; u.el = v.el;
    const { x0, largo } = b.geometry.userData, fx = Math.cos(h), fz = Math.sin(h);
    let y = v.y;
    for (let i = 0; i <= N; i++) { const d = x0 + (largo * i) / N; H[i] = y = calzada(v, x + fx * d, z + fz * d, y); }
    // una curva suave por el principio, el medio y el final, subida lo que haga falta para que no pase por debajo de nada
    const curva = 2 * (H[N] + H[0] - 2 * H[N / 2]), sube = H[N] - H[0] - curva;
    let falta = 0;
    for (let i = 1; i < N; i++) { const t = i / N; falta = Math.max(falta, H[i] - (H[0] + sube * t + curva * t * t)); }
    const s = sube / largo;
    u.y = H[0] + Math.min(0.6, falta) - s * x0;
    b.rotation.z = Math.atan(s);
    b.scale.y = curva;
    // ladeado como el terreno (las vías elevadas no se ladean)
    const d = x0 + largo * 0.6, cx = x + fx * d, cz = z + fz * d;
    b.rotation.x = v.el ? 0 : -Math.atan((heightAt(cx - fz * 3, cz + fx * 3) - heightAt(cx + fz * 3, cz - fx * 3)) / 6);
  }
  b.position.y = u.y + ALTO - m.position.y;
}
