# VW Escarabajo

El Tipo 1 de los años sesenta, el «pichirilo». El modelo salió de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas) y aquí se
prepara para el juego: `public/carros3d/m_vw_escarabajo.json` (las piezas), `m_vw_escarabajo.webp` (el dibujo) y
`m_vw_escarabajo-m.webp` (la máscara: dónde va la pintura, que el juego pone del color que toque, y qué brilla). El tipo, con su manejo
y su sonido, está en `src/carmodels.js`; la carrocería sencilla, mientras llega el modelo, en `src/escarabajo.js`.

El motor va atrás y el baúl adelante: en `panels` cada tapa lleva su `nombre`, que es lo que dicen los avisos (hud.js). `aro: 1` hace que
el aro de las llantas salga del color de la carrocería (car3d.js).

## Pasos

La lámina y el original de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, desde una carpeta de trabajo:

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha), lo centra y lo apoya en el piso; `medidas.py` tiene lo
   que se midió sobre él.
2. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `W=<trabajo> python3 partes.py ./aligera <p.npz>` separa llantas, puertas, baúl y
   tapa del motor, y lo aligera.
3. `W=<trabajo> python3 atlas.py <p.npz> <salida>` reparte todo en un solo dibujo y agrega lo que Tripo no hizo: el baúl con la llanta
   de repuesto y el tanque, el motor de cuatro cilindros, lo que se ve al abrir una puerta y el fondo de las llantas. `pintura.py` separa
   la pintura de lo demás y `letreros.py` dibuja a mano el nombre y las placas. Los tapacubos y el capó van lisos, sin el emblema.
4. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-escarabajo.mjs` y `pipeline/shots-escarabajo.mjs` (con
`escarabajo-check.yml`).
