# La moto de la Policía Nacional

Modelo 3D hecho con Tripo H3.1 (varias vistas) a partir de la lámina de Oswaldo. En el juego es `moto_policia` (`src/motopolicia.js`).
Ni la lámina ni el modelo original van en este repositorio.

1. `base.py`: pasa el modelo de Tripo a metros (trompa hacia +X, derecha hacia +Z, piso en 0; 2,19 m de largo).
2. `partes.py`: separa la carrocería de la dirección (horquilla, guardabarros, timón, cubrepuños y espejos), quita las ruedas y aligera con
   `../policia-3d/aligera.c` (`gcc -O2 aligera.c -o aligera -lm`).
3. `atlas.py`: el dibujo de 2048, con la pintura emparejada (`pintura.py`), los letreros nítidos (`letreros.py`), las ruedas hechas a mano
   (`ruedas.py`), el parabrisas transparente y las dos luces: azul a la izquierda y roja a la derecha.
4. `node empaca.mjs <salida de atlas> ../../public/carros3d ../jj/codec.mjs`: el archivo del juego.
5. `mira.py`: láminas para revisarla sin abrir el juego.

Sale en unos 17.900 triángulos de cerca, 2.850 de lejos (una sola malla) y 1,1 MB en total; se baja solo cuando hay una cerca.

El policía es el cuerpo de la UMO (`public/personajes3d/umo.json`) sin escudo ni tolete, sentado en dos poses quietas: andando, y detenido con
el pie izquierdo en el piso. Cuando la maneja el jugador se lo ve a él (`src/enmoto.js`), y el timón gira con sus manos.

Pruebas: `node pipeline/smoke-motopolicia.mjs` y `pipeline/shots-motopolicia.mjs` (en `.github/workflows/motopolicia-check.yml`).
