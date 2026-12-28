// Cafiva Queen en 3D, según la hoja de personaje de Oswaldo: el modelo de Tripo H3.1 (Higgsfield) aligerado, con los lentes,
// los aretes de perla y la cadena rehechos (pipeline/cafiva-queen/). Usa el esqueleto y los movimientos de Cafiva Baby con su
// propia manera de pararse. Se baja solo cuando la misión la necesita; mientras tanto cafivas.js muestra la figura de siempre.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { decodeBaby, makeBaby } from './cafivababy.js';

const BASE = './personajes3d/cafiva-queen';
let datos = null; // null | 'bajando' | { geo, mat… } | 'no'

const CADERA = [-0.31, 0.88, 0.32, 1.4, 0.45]; // la mano apoyada en la cadera
// con pantalón da el paso casi completo, y apoya el peso en la otra pierna
export const ESTILO = {
  paso: 0.88, abre: 0.1, izquierda: true,
  // brazos: [adelante, afuera, codo, giro del antebrazo hacia adentro, giro de la palma]
  gesto(act, t) {
    const p = Math.max(0, Math.sin(t * 2.3));
    // conversa con la izquierda y deja la derecha en la cintura
    if (act === 'talk') return { L: [0.26 + 0.1 * Math.sin(t * 1.9), 0.16, 1.2 + 0.35 * p, 0.06, 0.9], R: CADERA, cab: [0.1 * Math.sin(t * 0.6), 0.04 * Math.sin(t * 2.6)] };
    if (act === 'escucha') return { L: null, R: CADERA, cab: [0.08 * Math.sin(t * 0.5), 0.05 * Math.max(0, Math.sin(t * 1.4))] };
    if (act === 'saluda') return { L: [0.3, 1.0, 0, -1.6 - 0.25 * Math.sin(t * 7), 1.45], R: CADERA, cab: [0, 0.04] };
    return null;
  },
};

export function decodeQueen(j) { return Object.assign(decodeBaby(j), { estilo: ESTILO }); }

// pide el modelo la primera vez; devuelve los datos cuando ya están (null mientras tanto)
export function cargaQueen() {
  if (datos && datos.geo) return datos;
  if (datos) return null;
  if (typeof document === 'undefined') return null; // pruebas en Node
  datos = 'bajando';
  Promise.all([
    fetch(BASE + '.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    new THREE.TextureLoader().loadAsync(BASE + '.webp'),
    MeshoptDecoder.ready,
  ]).then(([j, tex]) => {
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const d = decodeQueen(j);
    d.mat = new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.16 });
    datos = d;
  }).catch(() => { datos = 'no'; setTimeout(() => { datos = null; }, 20000); }); // sin señal: se intenta más tarde
  return null;
}

export const makeQueen = (d, o) => { const g = makeBaby(d, o); g.userData.baby = false; g.userData.queen = true; return g; };
