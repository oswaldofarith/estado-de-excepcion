# Suzuki Forsa 1, original y tuneado

El Forsa 1 de los ochenta en dos versiones. Los modelos salieron de la lámina de Oswaldo con Tripo H3.1 (cuatro vistas cada uno) y
aquí se preparan para el juego: `public/carros3d/m_suzuki_forsa_1.json` (las piezas), `.webp` (el dibujo) y `-m.webp` (la máscara:
dónde va la pintura, que el juego pone del color que toque, y qué brilla); lo mismo con `m_suzuki_forsa_1_tuneado`. Los tipos, con su
manejo (`man`) y su sonido (`snd`), están en `src/carmodels.js`.

## Pasos

La lámina y los originales de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, una carpeta de trabajo `W` por carro
y `CARRO=original` o `CARRO=tuneado` en todos los pasos:

1. `carga.py` saca los puntos y el dibujo del original de Tripo; `base.py` lo pasa a metros (x adelante, y arriba, z a la derecha) con
   las medidas de la lámina. `medidas.py` tiene lo que se midió sobre cada uno: llantas, puertas, ventanas, faros y vidrios.
2. `vidrios.py`, solo en el original: Tripo dejó las ventanas de los lados abiertas y aquí se cierran con vidrio oscuro.
3. `partes.py` separa llantas y puertas, quita lo que nunca se ve y lo aligera (con `../policia-3d/aligera.c`).
4. `atlas.py <p.npz> <salida>` reparte todo en un solo dibujo. `pintura.py` separa la pintura de lo demás; `letreros.py` escribe
   SUZUKI y FORSA. También agrega el interior que se ve al abrir una puerta, el fondo de las llantas y la versión de lejos.
   Uno a la vez: los dos juntos no caben en 15 GB de memoria.
5. `node empaca.mjs <id> <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-forsa.mjs`, `pipeline/vuelca-manejo.mjs` (que no se
vuelquen), `pipeline/mide-manejo.mjs` (cuánto corren y doblan) y `pipeline/shots-forsa.mjs` (con `forsa-check.yml`).
