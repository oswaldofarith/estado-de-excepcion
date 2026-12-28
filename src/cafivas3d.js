// Las Cafivas que ya tienen su propio modelo 3D (public/personajes3d/<archivo>.json y .webp). La que no está aquí se
// dibuja con la figura de la multitud. Para sumar una: su línea aquí. Lo leen cafivas.js (la misión) y admin.js (el visor).
import { cargaCafiva } from './cafivababy.js';

export const CAFIVAS3D = {
  baby: { name: 'Cafiva Baby', carga: () => cargaCafiva('cafiva-baby') },
};
