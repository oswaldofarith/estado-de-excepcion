# Renault Duster

La Duster de segunda generación. El modelo salió de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas) y aquí se prepara para el juego:
`public/carros3d/m_renault_duster.json` (las piezas), `m_renault_duster.webp` (el dibujo) y `m_renault_duster-m.webp` (la máscara: dónde
va la pintura, que el juego pone del color que toque, y qué brilla). El tipo está en `src/carmodels.js`. Reemplaza al modelo que se había
bajado de Sketchfab.

## Pasos

La lámina, las vistas limpias y el original de Tripo no van en el repositorio. Con numpy, scipy, numba, Pillow y opencv, desde una
carpeta de trabajo (`W`):

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha) y le corrige lo que Tripo midió mal: el alto, el ancho, la
   distancia entre ruedas y los aros corridos. `medidas.py` tiene lo que se midió sobre él (llantas, puertas, ventanas, faros, parachoques).
2. `W=<trabajo> python3 alinea.py` acomoda las cuatro vistas limpias encima del modelo y `llanta.py` saca de ellas un aro parejo.
3. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `W=<trabajo> python3 partes.py ./aligera <p.npz>` separa llantas y puertas y lo aligera.
4. `W=<trabajo> python3 atlas.py <p.npz> <salida>` reparte todo en un solo dibujo. `pintura.py` separa el azul de lo demás (vidrios,
   cromos, faros, plásticos). También agrega lo que Tripo no hizo: la antena, los nervios del techo, lo que se ve al abrir una puerta y
   el fondo de las llantas.
5. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-duster.mjs` y `pipeline/shots-duster.mjs` (con `duster-check.yml`).
