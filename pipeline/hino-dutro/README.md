# Las tres Hino Dutro

El furgón de reparto con cajón metálico cerrado, la de jaula de rejas cargada de cilindros de gas y la de jaula de dos pisos con chanchos
(`m_hino_dutro_furgon`, `_gas` y `_cerdos` en `src/carmodels.js`), hechas de las tres láminas de Oswaldo. Las láminas y el modelo original no van en el
repositorio: están en la carpeta del proyecto (`referencias/hino-dutro`).

1. Un solo modelo generado con Tripo (Higgsfield), de las vistas del camión sin caja: de él sale solo la cabina, que es la misma en las tres.
2. `glb.py` y `base.py`: lo leen y lo ponen a la escala del juego (metros, adelante es +X) según las medidas de la lámina.
3. `partes.py`: aparta la cabina, le corta las puertas y la aligera (también la de lejos).
4. `chancho.py`: el chancho, hecho a mano de bolas y cápsulas fundidas, con su dibujo.
5. `hino.py` (con `comun.py` y `ras.py` de `pipeline/f600-chiva`): todo lo demás, a mano. Chasis, ruedas (dobles atrás), espejos, faros, luces, el furgón con sus
   puertas y herrajes, las dos jaulas, los 198 cilindros y los 18 chanchos. Va sin emblemas, letras ni placas.
6. `pipeline/f600-chiva/empaca.mjs`: escribe `public/carros3d/<id>.json`, `<id>.webp` y `<id>-m.webp`.

`W=<carpeta de trabajo> LAMINAS=<carpeta de las láminas> PYTHONPATH=pipeline/hino-dutro:pipeline/f600-chiva python3 pipeline/hino-dutro/hino.py <furgon|gas|cerdos> <salida>`;
`mira.py` las dibuja sin el juego.

| | largo | ancho sin espejos | alto | peso vacío y carga |
|---|---|---|---|---|
| furgón | 5,72 m | 2,14 m | 2,87 m | 3,2 t y 0,9 t |
| gas | 5,72 m | 2,14 m | 2,87 m | 3 t y 4 t de cilindros |
| cerdos | 5,72 m | 2,14 m | 2,87 m | 3,3 t y 2 t de chanchos |

Solo la cabina cambia de pintura; de fábrica salen blancas, como en la lámina. En el tráfico, el furgón se ve más en el centro y el sur; la de gas, en los barrios del sur y
el oeste; la de cerdos, en las salidas de la ciudad (`zonas` en `src/carmodels.js`).

Pruebas: `node pipeline/smoke-f600-chiva.mjs`, y en el navegador `pipeline/shots-f600-chiva.mjs` con `furgon`, `gas` o `cerdos` (`.github/workflows/hino-check.yml`).
