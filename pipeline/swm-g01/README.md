# SWM G01

La SWM G01. El modelo salió de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas) y aquí se prepara para el juego:
`public/carros3d/m_swm_g01.json` (las piezas), `m_swm_g01.webp` (el dibujo) y `m_swm_g01-m.webp` (la máscara: dónde va la
pintura, que el juego pone del color que toque, y qué brilla). El tipo está en `src/carmodels.js`.

## Pasos

La lámina y el original de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, desde una carpeta de trabajo:

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha), lo centra y lo apoya en el piso; `medidas.py` tiene lo
   que se midió sobre él (llantas, puertas, ventanas, faros, parachoques y letreros).
2. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `W=<trabajo> python3 partes.py ./aligera <p.npz>` separa llantas y puertas y lo aligera.
3. `python3 letreros.py` dibuja el emblema y las letras como en el carro de verdad (ya están en `letreros/`): en la lámina salían deformes.
4. `W=<trabajo> python3 atlas.py <p.npz> <salida>` reparte todo en un solo dibujo (`pintura.py` empareja la pintura y limpia vidrios,
   cromos y llantas) y agrega a mano lo que Tripo no hizo: lo que se ve al abrir una puerta, los discos de freno y la placa del emblema.
5. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-g01.mjs` y `pipeline/shots-g01.mjs` (con `g01-check.yml`).
