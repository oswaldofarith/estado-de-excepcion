# Chevrolet Spark

El Spark de 2020. El modelo salió de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas) y aquí se prepara para el juego:
`public/carros3d/m_chevrolet_spark.json` (las piezas), `m_chevrolet_spark.webp` (el dibujo) y `m_chevrolet_spark-m.webp` (la máscara:
dónde va la pintura, que el juego pone del color que toque, y qué brilla). El tipo está en `src/carmodels.js`. Reemplaza al Spark que
se había bajado de Sketchfab.

## Pasos

La lámina y el original de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, desde una carpeta de trabajo:

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha), lo centra, lo apoya en el piso y lo lleva a las medidas de
   la lámina: 3,635 de largo, 1,485 de alto y 2,385 entre ejes. Tripo lo hizo 14 cm más alto y con los ejes 4 cm más juntos.
   `medidas.py` tiene lo que se midió sobre él (llantas, puertas, ventanas, faros, parrilla y luces de atrás).
2. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `W=<trabajo> python3 partes.py ./aligera <p.npz>` separa llantas y puertas y lo aligera.
3. `W=<trabajo> python3 letreros.py <vista de frente>` saca el corbatín y escribe SPARK en `<trabajo>/letreros`, y dice dónde van. El
   corbatín sale de la lámina, así que tampoco va en el repositorio. Tripo no escribió SPARK.
4. `W=<trabajo> python3 atlas.py <p.npz> <salida>` reparte todo en un solo dibujo. `pintura.py` separa el azul de lo demás (vidrios,
   cromos, faros). También agrega lo que Tripo no hizo: la antena, lo que se ve al abrir una puerta y el fondo de las llantas. Con
   `KP=420` no busca cuántos puntos por metro caben y termina antes.
5. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-spark.mjs` y `pipeline/shots-spark.mjs` (con `spark-check.yml`).
