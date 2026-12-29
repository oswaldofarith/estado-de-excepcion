// Pelado Sambo en 3D, según la hoja de personaje de Oswaldo: el modelo de Tripo H3.1 (Higgsfield) aligerado y con el
// esqueleto de 14 huesos del protagonista (pipeline/pelado/). No tiene animaciones propias: es el «cuerpo» de una persona de
// la multitud. crowd.js calcula su pose de siempre (conversar, caminar, guardia, golpes, caída) y, si la persona tiene
// cuerpo (h.m3), se la pasa en vez de dibujar la figura; así la misión y la pelea (cafivas.js, fight.js) no cambian.
// Mientras el modelo se baja se ve la figura de la multitud. Es una malla con una textura: una llamada de dibujo.
import * as THREE from 'three';
import { cargaCafiva, matCafiva } from './cafivababy.js';
import { posePelado, contorno, puno, HU, PARENT, ABRE, MANO } from './peladopose.js';
import { narizDe } from './cubrirse.js';
import { qconj, qrot } from './pisada.js';
import { huesosMano, GestoDe } from './gestos3d.js';

const PI = [HU.indexOf('footL'), HU.indexOf('footR')], FR = HU.indexOf('foreR');

// pide el modelo la primera vez; devuelve los datos cuando ya están (null mientras tanto)
export function cargaPelado() {
  const d = cargaCafiva('pelado-sambo', matCafiva);
  if (d && !d.cuerpo) prepara(d);
  return d;
}

// lo que le falta al modelo recién bajado: los pies menos abiertos, el puño y qué partes pueden tocar el piso
// (con los de Pelado; amigo.js trae los de su amigo)
export function prepara(d, { quien = 'pelado', abre = ABRE, mano = MANO } = {}) {
  const g = d.geo, pos = g.attributes.position.array, nr = g.attributes.normal, n = pos.length / 3;
  PI.forEach((j, i) => { // el pie en reposo se gira hacia adentro alrededor del tobillo
    const m = d.inv[j].clone().invert(), p = new THREE.Vector3().setFromMatrixPosition(m);
    d.inv[j] = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i ? -abre : abre), new THREE.Vector3(1, 1, 1)).invert();
  });
  const v = new THREE.Vector3(), aHueso = (j, p) => v.set(...p).applyMatrix4(d.inv[j]).toArray();
  const giro = [0, Math.sin(-abre / 2), 0, Math.cos(abre / 2)];
  d.suela = d.suela.map((s) => qrot(qconj(giro), s));
  d.puno = aHueso(FR, mano.centro);
  d.quien = quien;
  // el hueso que más manda en cada vértice
  const si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, due = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let k = 0; for (let q = 1; q < 4; q++) if (sw[i * 4 + q] > sw[i * 4 + k]) k = q; due[i] = si[i * 4 + k]; }
  d.cuerpo = contorno(pos, due, aHueso);
  const cb = HU.indexOf('head'); d.nariz = narizDe(pos, due, new THREE.Vector3().setFromMatrixPosition(d.inv[cb].clone().invert()).toArray());
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { nor[i * 3] = nr.getX(i); nor[i * 3 + 1] = nr.getY(i); nor[i * 3 + 2] = nr.getZ(i); }
  const { dp, dn } = puno(pos, nor, mano);
  g.morphAttributes.position = [new THREE.BufferAttribute(dp, 3)];
  g.morphAttributes.normal = [new THREE.BufferAttribute(dn, 3)];
  g.morphTargetsRelative = true;
}

// un cuerpo para una persona de la multitud (h.m3 = cuerpoPelado(datos, donde))
export function cuerpoPelado(d, donde, { sombra = true } = {}) {
  const g = new THREE.Group(), bones = d.off.map((o, i) => { const b = new THREE.Bone(); b.name = HU[i]; b.position.set(...o); return b; });
  const mesh = new THREE.SkinnedMesh(d.geo, d.mat);
  bones.forEach((b, i) => { if (PARENT[i] >= 0) bones[PARENT[i]].add(b); });
  mesh.add(bones[0]);
  const { hm, inv } = huesosMano(d, bones), ge = new GestoDe(g, d, hm, sombra);
  mesh.bind(new THREE.Skeleton([...bones, ...hm], [...d.inv, ...inv]), new THREE.Matrix4());
  mesh.boundingSphere = d.geo.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.7; // también tendido en el piso
  mesh.castShadow = sombra;
  g.add(mesh); g.visible = false;
  g.userData[d.quien || 'pelado'] = true;
  donde.add(g);
  return {
    g, mesh, bones, d,
    // Q, h: la pose de la multitud; pelea: cuánto manda la capa de golpes; q0 y (x, y, z): cómo y dónde está parada; s: su tamaño
    // po: el gesto que está haciendo (h.po de crowd.js), o null
    posa(Q, hx, hy, hz, pelea, q0, x, y, z, s, alza, gx, gz, po = null) {
      ge.po = po; const hace = po && po.w > 0 && pelea < 0.01; if (po && !hace) po.manos[0].on = po.manos[1].on = false;
      const { q, p } = posePelado(d, Q, [hx, hy, hz], pelea, hace ? po : null, d.manos.gesto);
      for (let j = 0; j < bones.length; j++) bones[j].quaternion.set(q[j][0], q[j][1], q[j][2], q[j][3]);
      bones[0].position.set(p[0], p[1], p[2]);
      mesh.morphTargetInfluences[0] = pelea; ge.manos(p);
      g.position.set(x, y, z); g.quaternion.set(q0[0], q0[1], q0[2], q0[3]); g.scale.setScalar(s);
      g.visible = true;
    },
    // dónde le queda el tobillo f (i: 0 izquierdo, 1 derecho) con sus propios largos, para buscarle su piso (crowd.js). M: los huesos de la multitud
    tobillo(M, f, i, hx, hz) {
      const o = [hx * d.pierna + d.off[0][0], 0, hz * d.pierna];
      for (const [m, j] of [[0, f - 2], [f - 2, f - 1], [f - 1, f]]) for (let a = 0; a < 3; a++) o[a] += M[m * 12 + a * 4] * d.off[j][0] + M[m * 12 + a * 4 + 1] * d.off[j][1] + M[m * 12 + a * 4 + 2] * d.off[j][2];
      return o;
    },
    quita() { g.removeFromParent(); mesh.skeleton.dispose(); ge.quita(); },
  };
}
