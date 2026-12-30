# Chery Tiggo 2

El Chery Tiggo 2. El modelo salió de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas) y aquí se prepara para el juego:
`public/carros3d/m_chery_tiggo_2_pro.json` (las piezas), `m_chery_tiggo_2_pro.webp` (el dibujo) y `m_chery_tiggo_2_pro-m.webp` (la máscara: dónde va la
pintura, que el juego pone del color que toque, y qué brilla). El tipo está en `src/carmodels.js`.
Reemplaza al «Tiggo 2 Pro» de Sketchfab y conserva su id para no dañar las partidas guardadas.

## Pasos

La lámina y el original de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, desde una carpeta de trabajo:

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha), lo centra y lo apoya en el piso; `medidas.py` tiene lo
   que se midió sobre él (llantas, puertas, ventanas, faros, parachoques y letreros).
2. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `W=<trabajo> python3 partes.py ./aligera <p.npz>` separa llantas y puertas y lo aligera.
3. `W=<trabajo> python3 acomoda.py <vistas limpias>` acomoda las vistas limpias de frente y de atrás sobre el modelo, para que faros, parrilla y
   emblemas salgan más nítidos. `W=<trabajo> python3 letreros.py <vistas limpias>` recorta los óvalos en la
   carpeta de trabajo (no van en el repositorio) y dibuja «TIGGO 2» (`letreros/`).
4. `W=<trabajo> python3 atlas.py <p.npz> <salida>` reparte todo en un solo dibujo (`pintura.py` empareja la pintura y limpia vidrios,
   cromos y llantas) y agrega a mano lo que Tripo no hizo: lo que se ve al abrir una puerta, y los discos de freno.
5. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-tiggo2.mjs` y `pipeline/shots-tiggo2.mjs` (con `tiggo2-check.yml`).
