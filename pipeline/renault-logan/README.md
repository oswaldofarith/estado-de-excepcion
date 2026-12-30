# Renault Logan, normal y taxi

El modelo salió de una lámina con Tripo H3.1 (vistas de frente, los dos lados y atrás) y aquí se prepara para el juego:
`public/carros3d/m_renault_logan.json` (las piezas), `m_renault_logan.webp` (el dibujo del de calle), `m_renault_logan-taxi.webp` (el del
taxi: amarillo, con la cooperativa, el disco, el escudo y la placa) y `m_renault_logan-m.webp` (la máscara que comparten: dónde va la
pintura y qué brilla). El de calle toma el color que le toque; el taxi usa la misma malla con su dibujo, sus ruedas de acero y su copete.
Reemplaza al Logan que venía de Sketchfab en todo el juego: conserva su nombre (`m_renault_logan`), así que las partidas guardadas siguen igual.
Cómo se le pone dibujo de taxi a un modelo está en `../chevrolet-aveo/README.md`.

En el taxi la antena va a un lado del copete: en el centro, como la dibuja la lámina, lo atravesaría.

## Pasos

La lámina y el original de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, y `W` apuntando a una carpeta de trabajo:

1. `carga.py` abre el original; `base.py` lo pasa a metros (x adelante, y arriba, z a la derecha), lo apoya en el piso y corrige alto, ancho y
   ruedas; `vistas.py` acomoda las vistas limpias de frente y de atrás sobre el modelo, para los faros y la parrilla; `medidas.py` tiene lo que
   se midió sobre él (llantas, puertas, ventanas y luces).
2. `gcc -O3 ../policia-3d/aligera.c -o $W/aligera -lm` y `partes.py $W/aligera $W/p.npz` separa llantas y puertas y lo aligera.
3. `atlas.py $W/p.npz <salida>` reparte todo en un solo dibujo y saca las dos versiones: `pintura.py` la pintura y la rueda de acero,
   `letreros.py` lo escrito.
4. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-logan.mjs` y `pipeline/shots-logan.mjs` (con `logan-check.yml`).
