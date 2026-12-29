// La camioneta de la Policía Nacional (tipo «pol_z9»), el modelo 3D hecho con la lámina de Oswaldo (pipeline/policia-3d).
// De cerca, de lejos, las puertas, las ruedas y los choques van por donde van los demás carros con textura; aquí solo está su
// barra de luces: apagada se ve clara, como en la lámina, y prendida alumbra media barra roja y media azul.
import { CAR_TYPES } from './actors.js';
import './carmodels.js'; // registra pol_z9
import { ponMicas } from './seguraep.js';

const BARRA = { x: 0.085, y: 2.06, z: 0.4 };
export function vistePolicia(v) { ponMicas(v, BARRA); }
CAR_TYPES.pol_z9.onSync = vistePolicia;
