// La camioneta negra de Segura EP (Chevrolet LUV D-Max doble cabina), el modelo 3D hecho con las láminas de Oswaldo
// (pipeline/segura-ep), con los militares que patrullan en el balde. Es el tipo «muni_dmax» de carmodels.js, así que de
// cerca, de lejos, las puertas, las ruedas y los choques van por donde van los demás carros con textura; aquí está lo que
// solo tiene ella: los puestos del balde, los militares y las micas roja y azul de la barra de luces.
// Cuándo sale a patrullar está en police.js.
import * as THREE from 'three';
import { CAR_TYPES } from './actors.js';
import './carmodels.js'; // registra muni_dmax
import { detailFor, detailedShared, detId } from './car3d.js';
import { Soldado3D } from './militares3d.js';

const T = CAR_TYPES.muni_dmax;

// ---------- los puestos del balde ----------
// Medidas del modelo (metros, x adelante, y arriba, z a la derecha): el piso está en y 0,905; las bancas en y 1,285, con el
// respaldo por fuera en |z| 0,72; la baranda detrás de la cabina, en x −1,03, llega a y 1,845.
// (x, z) queda debajo de la cadera; mira: hacia dónde apunta el cuerpo, en radianes (0 adelante, π/2 a la derecha). Los dos de pie
// llevan el fusil por encima de la baranda y cubren un lado cada uno; los sentados van intercalados para que no se crucen los pies.
export const PISO = 0.905, BANCA = 1.285, BARANDA = { x: -1.03, y: 1.845 };
export const PUESTOS = [
  { pose: 'baranda', x: -1.29, z: -0.29, mira: -0.55 },
  { pose: 'baranda', x: -1.29, z: 0.25, mira: 0.4 },
  { pose: 'banca', x: -1.99, z: -0.46, mira: 1.53 },
  { pose: 'banca', x: -1.72, z: 0.47, mira: -1.6 },
  { pose: 'banca', x: -2.25, z: 0.46, mira: -1.54 },
];
// los militares son los de militares3d.js, con sus poses 'baranda' y 'banca' (militarpose.js)
export function escuadra() {
  const g = new THREE.Group(); g.name = 'escuadra';
  for (const q of PUESTOS) g.add(new Soldado3D(q.x, PISO, q.z, q.mira, { pose: q.pose, asiento: q.pose === 'banca' ? BANCA - PISO + 0.03 : undefined }));
  return g;
}

// ---------- las luces ----------
const nada = new THREE.MeshBasicMaterial({ visible: false }); // apagada, la mica es la que trae el dibujo del modelo
let halos = null; // el resplandor, que se ve desde cualquier lado
const haloMat = (m) => new THREE.SpriteMaterial({ map: m.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.85 });

// Con su modelo nuevo ya puesto (mientras se baja, la de cajas), la barra de la patrulla pasa a las micas del modelo.
// c: dónde va el resplandor de la barra (x, y) y a qué distancia del centro queda cada mica (z)
export function ponMicas(v, c) {
  const body = v.mesh && v.mesh.userData.body;
  if (!body) return;
  const ud = body.userData, texto = !!(ud.dentGeo ? ud.origGeo : body.geometry).attributes.uv;
  if (v.red && texto && !v.micas) {
    const d = detailFor(detId(v.t.model), true);
    if (d) {
      const s = detailedShared(d);
      s.micas ||= [d.parts.luzR, d.parts.luzB].map((q) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q.nrm, 3)); g.setIndex(new THREE.BufferAttribute(q.idx, 1)); return g; });
      halos ||= [haloMat(v.glowR.material), haloMat(v.glowB.material)];
      v.off = [nada, nada];
      [[v.red, v.glowR, -c.z], [v.blue, v.glowB, c.z]].forEach(([m, glow, z], i) => {
        m.geometry = s.micas[i]; m.position.set(0, 0, 0); m.scale.setScalar(1);
        if (m.material !== v.on[i]) m.material = nada;
        glow.position.set(c.x, c.y, z * 1.6); glow.scale.setScalar(4.4);
        const h = new THREE.Sprite(halos[i]);
        h.position.set(0, -0.1 / 4.4, -z * 0.6 / 4.4); h.scale.setScalar(1.5 / 4.4); // va con su resplandor: se prenden y apagan juntos
        glow.add(h);
      });
      v.micas = true;
    }
  }
}
const BARRA = { x: 0.035, y: 2.03, z: 0.42 };
// Los militares se bajan si el jugador se la lleva o si se quema.
export function visteSegura(v) {
  if (!v.mesh || !v.mesh.userData.body) return;
  ponMicas(v, BARRA);
  const mal = !!(v.burnt || v.fire), suya = v.driver === 'police' && !v.boarding;
  if (v.squad) v.squad.visible = suya && !mal;
  // sin policías a bordo (o quemada) la barra se queda apagada
  if (v.red && v.lights && (mal || !suya)) { v.lights = false; v.flash(0); }
}
T.onSync = visteSegura;

// los militares se suben al balde
export function embarca(v) {
  v.squad = escuadra();
  v.mesh.userData.body.add(v.squad);
  visteSegura(v);
}
