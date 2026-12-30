# Chevrolet Aveo, normal y taxi

El modelo salió de dos láminas con Tripo H3.1 (vistas de frente, lado y atrás) y aquí se prepara para el juego:
`public/carros3d/m_chevrolet_aveo.json` (las piezas), `m_chevrolet_aveo.webp` (el dibujo del de calle), `m_chevrolet_aveo-taxi.webp` (el del
taxi: amarillo, con la cooperativa, el disco, la placa y los adhesivos) y `m_chevrolet_aveo-m.webp` (la máscara que comparten: dónde va la
pintura y qué brilla). El de calle toma el color que le toque; el taxi usa la misma malla con su dibujo, sus ruedas de acero y su copete.
Reemplaza al Aveo que venía de Sketchfab en todo el juego: conserva su nombre (`m_chevrolet_aveo`), así que las partidas guardadas siguen igual.

La lámina del taxi escribe «DUGGO» y «BUGGO» en algunas vistas y «DISCO» en la de lado: va «DISCO». En el baúl, las dos versiones dicen «AVEO» y «1.6 LT».

## Cómo se le pone dibujo de taxi a otro modelo

1. En `src/carmodels.js`, el modelo con `tx: 1` (sale también de taxi) y, si trae versión liviana, `lejos: 1`.
2. En `VARIANTES` (`src/car3d.js`), una línea `'<id>-taxi': { de: '<id>', tinta: '#dedede', rueda: 'ruedaTaxi', copete: 'copete' }`. `rueda` y
   `copete` son piezas del mismo `<id>.json` y se pueden dejar fuera: sin `rueda` lleva las del de calle, y sin `copete`, el letrero de siempre.
3. En `public/carros3d/`, `<id>-taxi.webp`: el mismo reparto que `<id>.webp`, ya con los colores del taxi. Es el único archivo de más.

Con eso ya sale en el tráfico, en el trabajo de taxista y en Admin. `randomModelType` reparte los taxis por igual entre los modelos con `tx`.

## Pasos

Las láminas y el original de Tripo no van en el repositorio. Con numpy, scipy, numba y Pillow, desde una carpeta de trabajo:

1. `carga.py` abre el original; `base.py` lo pasa a metros (x adelante, y arriba, z a la derecha), lo apoya en el piso y corrige alto, ancho y
   ruedas; `medidas.py` tiene lo que se midió sobre él (llantas, puertas, ventanas, luces y dónde va cada letrero).
2. `gcc -O3 ../policia-3d/aligera.c -o aligera -lm` y `partes.py` separa llantas y puertas y lo aligera.
3. `atlas.py` reparte todo en un solo dibujo y saca las dos versiones: `pintura.py` la pintura y la rueda de acero, `letreros.py` lo escrito.
4. `node empaca.mjs <salida> ../../public/carros3d ../jj/codec.mjs` arma los archivos finales.

`mira.py` dibuja el resultado sin abrir el juego. Pruebas: `pipeline/smoke-aveo.mjs` y `pipeline/shots-aveo.mjs` (con `aveo-check.yml`).
