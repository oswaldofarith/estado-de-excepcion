// La camioneta de las unidades operativas de CNEL EP, el modelo 3D hecho con las láminas de Oswaldo (pipeline/camioneta-cnel):
// Great Wall Poer blanca de doble cabina con su logo, el portaescalera de tubo con la escalera naranja, la caja de aluminio
// y el balde abierto. Siempre es blanca: el color va en su dibujo y no hay pintura que cambiar.
// Se parquea junto al edificio de CNEL en La Garzota (cnel.js) y de vez en cuando circula por la ciudad (traffic.js).
// De cerca va la malla completa, con ruedas y puertas sueltas; de lejos, una liviana con la misma escalera y los mismos
// letreros. Mientras el modelo se baja se ve la camioneta blanca sencilla (carbody.js).
import { CAR_TYPES } from './actors.js';
import { loadIndex, detailFor, detailedBody, detailedShared, detailedDoors, attachWheels, detachWheels, attachDoors, detachDoors } from './car3d.js';
import { bodyMat, lamps } from './carmodels.js';

export const ID = 'cnel_poer';
const CERCA = 0, LEJOS = 1;
const POER = CAR_TYPES.m_great_wall_poer;

let s = null; // { geo: [cerca, lejos], puertas, piezas }
function listo() {
  if (s) return s;
  const d = loadIndex() && detailFor(ID, true); // se baja una vez, cuando hace falta
  if (!d) return null;
  return (s = { geo: [detailedBody(d, null), detailedBody({ ...d, parts: { body: d.parts.far } }, null)], puertas: detailedDoors(d, null), piezas: detailedShared(d) });
}

function viste(body, m, nivel) {
  const ud = body.userData;
  if (ud.nivel === nivel || ud.dentGeo) return; // abollada: se queda con la malla que tenía al chocar (damage.js)
  if (ud.nivel === undefined) { bodyMat(body, m.piezas.mat); lamps(body, m.piezas.f, m.piezas.b); }
  body.geometry = m.geo[nivel];
  if (nivel === CERCA) { attachWheels(body, m.piezas); attachDoors(body, m.puertas); } else { detachWheels(body); detachDoors(body); } // de lejos van en la malla
  ud.nivel = nivel;
}

// unas veces por segundo (traffic.js). cerca: a cuántos metros se ve completa; max: cuántas a la vez (la del jugador siempre)
const _l = [];
export function updateCnel(vehicles, px, pz, cerca, max) {
  _l.length = 0;
  for (const v of vehicles) if (v.type === ID && v.mesh) { v._cnelD = v.driver === 'player' ? -1 : Math.hypot(v.pos.x - px, v.pos.z - pz); _l.push(v); }
  if (!_l.length) return;
  const m = listo();
  if (!m) return;
  _l.sort((a, b) => a._cnelD - b._cnelD).forEach((v, i) => {
    const body = v.mesh.userData.body;
    viste(body, m, i < max && v._cnelD < (body.userData.nivel === CERCA ? cerca + 6 : cerca) ? CERCA : LEJOS);
  });
}

CAR_TYPES[ID] = {
  ...POER, L: 5.41, W: 1.93, H: 1.87, mass: POER.mass * 1.12, acc: POER.acc * 0.95, // carga la escalera y la caja de herramientas
  model: { ...POER.model, id: 'm_' + ID, detail: ID, w: 0 },
  circles: [-1.75, 0, 1.75], // a lo largo, para que ni la trompa ni el balde se metan en otro carro
  paint: '#f4f4f1', livery: 'cnel', tag: 'CNEL EP', group: 'cnel', fijo: true,
  lod() {}, // no usa los niveles de los carros de la calle: los suyos los lleva updateCnel
  // la de los parqueos a media distancia (parked.js); undefined mientras se baja
  parkGeo() { const m = listo(); return m ? [m.geo[LEJOS], m.piezas.mat] : undefined; },
};
