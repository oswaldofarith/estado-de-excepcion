# Hyundai Ioniq híbrido

El Ioniq Hybrid de 2018. El modelo salió de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas) y aquí se prepara para el juego:
`public/carros3d/m_hyundai_ioniq_hybrid.json` (las piezas), `m_hyundai_ioniq_hybrid.webp` (el dibujo) y `m_hyundai_ioniq_hybrid-m.webp`
(la máscara: dónde va la pintura, que el juego pone del color que toque, y qué brilla). El tipo está en `src/carmodels.js`. Es otro
carro que el Ioniq 5 eléctrico, que sigue en la calle.

## Pasos

La lámina y el original de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, desde una carpeta de trabajo:

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha), lo centra y lo apoya en el piso; `medidas.py` tiene lo
   que se midió sobre él (llantas, puertas, ventanas, faros, parachoques y letreros).
2. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `W=<trabajo> python3 partes.py ./aligera <p.npz>` separa llantas y puertas y lo aligera.
3. `W=<trabajo> python3 letreros.py <vista de atrás>` recorta IONIQ, hybrid y el óvalo en `<trabajo>/letreros`. No van en el repositorio: si no
   se recortan de nuevo, `atlas.py` lee la copia de `referencias/fuera-del-repositorio/` en la carpeta del proyecto (`../fuera.py`).
4. `W=<trabajo> python3 atlas.py <p.npz> <salida>` reparte todo en un solo dibujo. `pintura.py` separa el azul de lo demás (vidrios,
   cromos, faros), y en los bordes manda lo que dicen los vecinos, para que queden parejos. También agrega lo que Tripo no hizo: lo que
   se ve al abrir una puerta y el fondo de las llantas.
5. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-ioniq.mjs` y `pipeline/shots-ioniq.mjs` (con `ioniq-check.yml`).
