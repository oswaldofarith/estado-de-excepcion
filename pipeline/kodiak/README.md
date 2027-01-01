# Las tres Chevrolet Kodiak de los 80

La camioneta 4x4 restaurada, la volqueta vieja y el tanquero medio oxidado (`m_chevrolet_kodiak_4x4`, `_volqueta` y `_tanquero` en `src/carmodels.js`),
hechas de las tres láminas de Oswaldo. Las láminas y el modelo original no van en el repositorio: están en la carpeta del proyecto (`referencias/kodiak`).

1. Un solo modelo generado con Tripo (Higgsfield), desde las vistas de la camioneta: las tres llevan la misma cabina. De ahí salen la cabina, el capó,
   los guardafangos y el balde de la camioneta.
2. `base.py`: lo pone a la escala del juego (metros, adelante es +X) según las medidas de la lámina.
3. `partes.py`: separa cuerpo y puertas, y lo aligera (también la versión de lejos).
4. `laminas.py`: saca de las láminas las telas de cada una (pintura, óxido, tolva, tanque, ruedas).
5. `kodiak.py` (con `comun.py` y `ras.py` de `pipeline/f600-chiva`): lo hecho a mano. La parrilla con sus faros, los espejos, las luces del techo, las ruedas,
   el chasis y los tanques de diésel; en la volqueta, la tolva con su visera; en el tanquero, el tanque ovalado con sus cinchos, la escalera y la válvula.
   Van sin el emblema de la marca.
6. `pipeline/f600-chiva/empaca.mjs`: escribe `public/carros3d/<id>.json`, `<id>.webp` y `<id>-m.webp`.

`W=<carpeta de trabajo> PYTHONPATH=pipeline/f600-chiva python3 pipeline/kodiak/kodiak.py <camioneta|volqueta|tanquero> <salida>`; `mira.py` las dibuja sin el juego.

| | largo | ancho sin espejos | alto | peso vacío y carga |
|---|---|---|---|---|
| camioneta 4x4 | 5,67 m | 2,44 m | 2,47 m | 4,7 t, vacía |
| volqueta | 5,58 m | 2,44 m | 2,68 m | 6,3 t y 1,5 t |
| tanquero | 5,69 m | 2,44 m | 2,56 m | 6,1 t y 5 t de agua |

En el tráfico salen poco, y las dos de trabajo se ven más en el oeste, la vía a la Costa, Durán y Daule que en el centro (`zonas` en `src/carmodels.js`).
Las tres se pueden repintar; de fábrica salen solo con la pintura de su lámina.

Pruebas: `node pipeline/smoke-f600-chiva.mjs`, y en el navegador `pipeline/shots-f600-chiva.mjs` con `4x4`, `volqueta` o `tanquero`
(`.github/workflows/kodiak-check.yml`).
