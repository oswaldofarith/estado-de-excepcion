# BYD Yuan Pro

El BYD Yuan Pro eléctrico (Atto 2 en otros países). El modelo salió de la lámina de Oswaldo con Tripo H3.1 (tres vistas) y aquí se
prepara para el juego: `public/carros3d/m_byd_yuan_pro.json` (las piezas), `m_byd_yuan_pro.webp` (el dibujo) y
`m_byd_yuan_pro-m.webp` (la máscara: dónde va la pintura, que el juego pone del color que toque, y qué brilla). El tipo está en
`src/carmodels.js`.

## Pasos

La lámina, las vistas limpias, lo que se recorta de ellas y el original de Tripo no van en el repositorio. Con numpy, scipy, numba, Pillow y opencv, desde una
carpeta de trabajo con las vistas en `v/` y el modelo pasado por `carga.py` en `m/`:

1. `base.py` pasa el modelo a metros (x adelante, y arriba, z a la derecha), le da el alto y el ancho de la ficha (Tripo lo hizo 13 cm
   más alto y 14 cm más ancho para su largo) y lo apoya en el piso; `medidas.py` tiene lo que se midió sobre él.
2. `alinea.py`, `orto.py` y `calza.py` acomodan las vistas limpias sobre el modelo, para pintarlo con ellas y no con el dibujo borroso
   que trae. Las tres imágenes que salen (`ca-lado`, `ca-frente` y `ca-atras`) van en `m/`.
3. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `W=m python3 partes.py ./aligera p.npz` separa llantas y puertas y lo aligera.
4. `W=m python3 letreros.py v` recorta las letras BYD de adelante y de atrás; los recortes quedan en `m/letreros/`, fuera del repositorio.
5. `KP=380 W=m python3 atlas.py p.npz <salida>` reparte todo en un solo dibujo (`pintura.py` separa la pintura de vidrios, plásticos,
   cromos, faros y rieles) y agrega a mano lo que Tripo no hizo: lo que se ve al abrir una puerta, los discos de freno, y las luces: los
   faros con la barra que los une y la barra roja de atrás con sus lazos.
6. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-yuan.mjs` y `pipeline/shots-yuan.mjs` (con `yuan-check.yml`).
