# Kia Pregio, normal y expreso escolar

El modelo salió de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas) y aquí se prepara para el juego: `public/carros3d/m_kia_pregio.json`
(las piezas), `m_kia_pregio.webp` (el dibujo de la normal), `m_kia_pregio-expreso.webp` (el del expreso: amarillo, con las franjas y los
letreros de la cooperativa) y `m_kia_pregio-m.webp` (la máscara que comparten: dónde va la pintura y qué brilla). La normal es un modelo
más de la calle (`src/carmodels.js`) y toma el color que le toque; el expreso (`src/expreso.js`) usa la misma malla con su dibujo
(`VARIANTES` en `src/car3d.js`), espera junto a las escuelas y los colegios del mapa y pasa por las calles de alrededor.

La vista de lado de la lámina dice «BISCO H-048» y la de tres cuartos «DISCO H-048»: va «DISCO». La lámina no muestra el expreso por
detrás, así que atrás va liso.

## Pasos

La lámina y el original de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, desde una carpeta de trabajo:

1. `carga.py` abre el original; `base.py` lo pasa a metros (x adelante, y arriba, z a la derecha), lo centra y lo apoya en el piso;
   `medidas.py` tiene lo que se midió sobre él (llantas, puertas, ventanas, franjas y letreros).
2. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `partes.py` separa llantas y puertas y lo aligera.
3. `atlas.py` reparte todo en un solo dibujo y saca las dos versiones: `pintura.py` la pintura y las franjas, `letreros.py` los letreros.
4. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-pregio.mjs` y `pipeline/shots-pregio.mjs` (con `pregio-check.yml`).
