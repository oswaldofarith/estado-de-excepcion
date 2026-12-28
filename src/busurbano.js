// El bus urbano de piso bajo, el modelo 3D hecho con las láminas de Oswaldo (pipeline/bus-t4): 13 m, amarillo y blanco
// con franjas celestes y verdes. Es una sola malla con dos dibujos:
// · «t4»: el de la Troncal 4 de la Metrovía (metro2_T4, citylife.js), con su número y sus letreros;
// · «calle»: el mismo bus sin troncal (bus_urbano), que circula por las avenidas con el resto del tráfico (traffic.js).
// Los costados no son iguales: a la izquierda van las dos puertas dobles del andén y a la derecha las dos de la vereda.
// El modelo se baja solo cuando hay un bus de estos en la calle, y de cada dibujo solo el que hace falta. Mientras no
// llega se ve el bus de siempre con estos colores (metrobus.js); de lejos, una versión liviana con el mismo dibujo.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAR_TYPES } from './actors.js';
import { makeMetroMesh } from './metrobus.js';
import { BASE, decode, carTex, detailedBody, detailedShared, attachWheels, detachWheels } from './car3d.js';
import { texturedCarMat } from './carpaint.js';
import { bodyMat, lamps } from './carmodels.js';

const ID = 'bus_urbano';
const CERCA = 0, LEJOS = 1;

let modelo = null; // { d, cerca, lejos, brillo }: se pide una vez
const dibujos = new Map(); // 't4' | 'calle' → 'pedido' | lo que necesita attachWheels y compañía

function pideModelo() {
  return modelo || (modelo = Promise.all([fetch(`${BASE}${ID}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), carTex(ID + '-m', false), MeshoptDecoder.ready]).then(([j, brillo]) => {
    const d = decode(j), cerca = detailedBody(d, null), lejos = detailedBody({ ...d, parts: { body: d.parts.far } }, null);
    cerca.userData.piel = lejos.userData.piel = piel(j.piel);
    return { d, cerca, lejos, brillo };
  }));
}
// puerta.js saca el color de la hoja del conductor de los colores por vértice; aquí el dibujo va en la textura, así que
// el modelo trae aparte una rejilla con el color y la profundidad de ese pedazo del costado
export function piel(q) {
  const [x0, dx, nx] = q.x, [y0, dy, ny] = q.y, P = [], C = [], I = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    P.push(x0 + dx * i, y0 + dy * j, q.z[k]);
    for (let a = 0; a < 3; a++) C.push(q.col[k * 3 + a] / 255);
    if (i && j) I.push(k - nx - 1, k - nx, k, k - nx - 1, k, k - 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.userData.cab = { hx: q.cab[0], len: q.cab[1], y0: q.cab[2], y1: q.cab[3] }; // las alturas, si el modelo las dice
  g.userData.uv = (x, y) => [q.u[0] + q.u[1] * x, q.v[0] + q.v[1] * y]; // y de qué parte del dibujo sale cada punto
  return g;
}
// la pintura de los carros con textura, más las letras del letrero, que alumbran solas (el azul de la máscara,
// que junta las de los dos dibujos: solo se enciende lo que en este dibujo es naranja)
function pintura(tex, brillo) {
  const m = texturedCarMat(tex, brillo), antes = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    antes(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nvec3 letra = texture2D(map, vMapUv).rgb;\ntotalEmissiveRadiance += letra * texture2D(uMask, vMapUv).b * smoothstep(0.08, 0.3, letra.r - letra.g);');
  };
  m.customProgramCacheKey = () => 'gye-bus-urbano-2';
  return m;
}
// lo que hace falta para vestir un bus con ese dibujo; null mientras se baja (o si no se pudo bajar)
function listo(dib) {
  const s = dibujos.get(dib);
  if (s) return s === 'pedido' ? null : s;
  dibujos.set(dib, 'pedido');
  Promise.all([pideModelo(), carTex(`${ID}-${dib}`, true)]).then(([m, tex]) => {
    const piezas = detailedShared({ ...m.d, id: `${ID}-${dib}`, mat: pintura(tex, m.brillo) });
    dibujos.set(dib, { piezas, geo: [m.cerca, m.lejos] });
  }).catch(() => {}); // sin conexión: se queda el bus de siempre
  return null;
}

function viste(body, s, nivel) {
  const ud = body.userData;
  if (ud.nivel === nivel || ud.dentGeo) return; // abollado: se queda con la malla que tenía al chocar (damage.js)
  if (ud.nivel === undefined) { bodyMat(body, s.piezas.mat); lamps(body, s.piezas.f, s.piezas.b); }
  body.geometry = s.geo[nivel];
  if (nivel === CERCA) attachWheels(body, s.piezas); else detachWheels(body); // las de lejos van en la malla
  ud.nivel = nivel;
}
function arma(type) {
  const g = makeMetroMesh('metro2_T4'), s = listo(CAR_TYPES[type].dibujo);
  if (s) viste(g.userData.body, s, LEJOS);
  return g;
}
// uno entero, como se ve de cerca, para verlo aparte (el panel de administración); null mientras se baja
const completo = (dib) => () => {
  const s = listo(dib);
  if (!s) return null;
  const g = makeMetroMesh('metro2_T4');
  viste(g.userData.body, s, CERCA);
  return g;
};

// unas veces por segundo (traffic.js): de cerca, la malla completa con ruedas que giran; cerca = a cuántos metros
export function updateBuses(vehicles, px, pz, cerca) {
  for (const v of vehicles) {
    const dib = v.t.dibujo, body = dib && v.mesh && v.mesh.userData.body, s = body && listo(dib);
    if (!s) continue;
    const d = Math.hypot(v.pos.x - px, v.pos.z - pz);
    viste(body, s, v.driver === 'player' || d < (body.userData.nivel === CERCA ? cerca + 8 : cerca) ? CERCA : LEJOS);
  }
}

const MEDIDAS = { L: 13, W: 2.6, H: 3.5, circles: [-4.7, -1.6, 1.6, 4.7], make: arma };
Object.assign(CAR_TYPES.metro2_T4, MEDIDAS, { dibujo: 't4', completo: completo('t4') });
CAR_TYPES.bus_urbano = { ...CAR_TYPES.bus, ...MEDIDAS, turn: 1.0, mass: 4.5, big: true, snd: { p: 0.7, rough: 0.6 }, dibujo: 'calle', completo: completo('calle') };
