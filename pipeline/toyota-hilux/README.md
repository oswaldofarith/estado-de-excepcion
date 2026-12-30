# Toyota Hilux de una cabina

La Hilux de trabajo, de una sola cabina y balde largo, vacía o cargada de cajas, de víveres o de plátanos verdes. Los modelos salieron
de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas la camioneta y cuatro cada carga) y aquí se preparan para el juego, en
`public/carros3d/`: `m_toyota_hilux.json` (las piezas), `.webp` (el dibujo) y `-m.webp` (la máscara: dónde va la pintura, que el juego
pone del color que toque, y qué brilla), y las tres cargas juntas en `m_toyota_hilux_cargas.json` y `.webp`, que se bajan solo cuando
hay una cargada. Los tipos (`m_toyota_hilux`, `…_cajas`, `…_viveres`, `…_platanos`) están en `src/carmodels.js`; es un solo carro y la
carga cuelga de su carrocería (`ponCarga` en `src/car3d.js`), así que salta, se hunde y se vuelca con ella.

## Pasos

La lámina y los originales de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, desde una carpeta de trabajo:

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha), lo centra y lo apoya en el piso; `medidas.py` tiene lo
   que se midió sobre él (llantas, puertas, ventanas, faros, balde y letreros).
2. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `W=<trabajo> python3 partes.py ./aligera <p.npz>` separa llantas y puertas y lo aligera.
3. `W=<trabajo> python3 letreros.py <vista de adelante>` recorta el escudo de la parrilla, que queda en la carpeta de trabajo, y escribe
   TOYOTA, HILUX y el óvalo del costado (ya están en `letreros/`).
4. `W=<trabajo> python3 atlas.py <p.npz> <salida>` reparte todo en un solo dibujo. `pintura.py` separa la pintura de lo demás (vidrios,
   plásticos, faros, balde). También agrega lo que Tripo no hizo: asientos y tablero, el fondo de las llantas, la antena y la rejilla
   de tubos detrás de la cabina.
5. `python3 cargas.py <trabajo> ./aligera <salida>` asienta cada carga en el balde, quita lo que no se ve, la aligera y le pone sus
   amarras (correas, sogas y yute).
6. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego (con `CARGA=cajas`, cargada). Pruebas: `pipeline/smoke-hilux.mjs` y
`pipeline/shots-hilux.mjs` (con `hilux-check.yml`).
