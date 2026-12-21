# Animaciones del protagonista

`src/heroanim-data.js` sale de capturas de movimiento de personas reales de la base de datos de la
Universidad Carnegie Mellon (<http://mocap.cs.cmu.edu>), en la conversión a BVH de Bruce Hahne
(cgspeed), copiada en <https://github.com/una-dinosauria/cmu-mocap>.

Licencia: CMU no pone restricciones al uso de la base de datos, y la conversión a BVH tampoco
("free for use in research and commercial projects worldwide"). Se pide este reconocimiento, que
también aparece en «Controles y créditos» del juego:

> The data used in this project was obtained from mocap.cs.cmu.edu.
> The database was created with funding from NSF EIA-0196217.

| animación | captura | cuadros (120 por segundo) | qué es |
|---|---|---|---|
| walk | 08_02 | 140–264 | caminar (una vuelta de dos pasos) |
| jog | 35_17 | 28–117 | trotar |
| run | 16_55 | 104–175 | correr |
| idle | 40_11 | 240–660 | parado esperando el bus |
| jump | 16_01 | 70–235 | salto en el sitio |
| sit | 13_01 | 390–590 | sentarse (al entrar al carro) |
| stand | 13_01 | 860–990 | pararse (al bajar del carro) |

Para volver a generarlas (necesita Python 3 con numpy; baja los .bvh que falten):

    python3 pipeline/mocap/retarget.py /tmp/bvh src/heroanim-data.js
