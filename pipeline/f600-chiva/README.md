# Ford F-600 1977 y chiva fiestera

Los dos camiones de trompa del juego (`m_ford_f_600` y `m_chiva_fiestera` en `src/carmodels.js`), hechos de las dos láminas de Oswaldo. Las láminas y
los modelos originales no van en el repositorio: están en la carpeta del proyecto (`referencias/ford-f600` y `referencias/chiva-fiestera`).

1. Un modelo de cada uno generado con Tripo (Higgsfield) desde las vistas de la lámina: de ahí salen la cabina, el capó, los guardafangos, el chasis y las ruedas.
2. `base.py`: lo pone a la escala del juego (metros, adelante es +X) según las medidas de la lámina.
3. `partes.py`: separa cuerpo, puertas, rueda de adelante y rueda doble de atrás, y lo aligera (también la versión de lejos).
4. `f600.py` y `chiva.py` (con `comun.py`): lo hecho a mano. En la F-600, el cajón de madera, los espejos y las letras de FORD bien escritas. En la chiva,
   toda la carrocería: la pista de baile con sus ocho tubos, los parantes, el techo con su letrero y sus banderines, los bombillos y la pintura
   (franjas de flores, placas y letrero, repetidos como en la lámina). Dan la textura, la máscara y las piezas.
5. `empaca.mjs`: escribe `public/carros3d/<id>.json`, `<id>.webp` y `<id>-m.webp`. La máscara lleva en rojo lo que se pinta (en la chiva, nada), en
   verde el brillo y en azul lo que alumbra solo de noche (`luces: 1`, `texturedCarMat` en `src/carpaint.js`).

`mira.py` los dibuja sin el juego, para compararlos con la lámina.

| | largo | ancho | alto |
|---|---|---|---|
| F-600 | 6,90 m | 2,50 m | 2,55 m |
| chiva | 7,83 m | 2,62 m | 3,35 m |

El manejo es de camión: se escogió con `pipeline/mide-manejo.mjs` y `pipeline/vuelca-manejo.mjs`. Mientras baja el modelo se ve uno de cajas (`src/camiones.js`).

Pruebas: `node pipeline/smoke-f600-chiva.mjs`, y en el navegador `pipeline/shots-f600-chiva.mjs` (`.github/workflows/f600-chiva-check.yml`).
