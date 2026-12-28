# La camioneta de las unidades operativas de CNEL EP

Sale de las dos láminas de Oswaldo (frente, costado, atrás, arriba y dos vistas de tres cuartos). Se generó una sola vez con
Tripo H3.1 y con estos pasos quedó como la usa el juego: ruedas sueltas, puertas, luces, letreros nítidos y una versión
liviana para lejos.

1. `1-partes.py` separa el modelo original en carrocería, ruedas y luces, y le da su tamaño real (5,41 m).
2. `3-arma.py` rehace lo que salió deforme: portaescalera, escalera, caja de aluminio, balde, guardafangos y parrilla.
3. `4-atlas.py` arma el dibujo (2048) a partir del modelo y vuelve a escribir los letreros con `tejas.py`.
4. `5-lejos.py` hace la versión liviana con cinco vistas planas en una franja del mismo dibujo.
5. `LISTO=1 MAS=far node pipeline/carros-tripo/2-malla.mjs poer <carpeta> public/carros3d/cnel_poer.json` la empaqueta.

Letreros: en las láminas algunos textos chicos salían ilegibles o cambiaban de una vista a otra. Bajo el logo va el nombre
real, «CORPORACIÓN NACIONAL DE ELECTRICIDAD»; en la puerta, «SERVICIO PÚBLICO» y «USO OFICIAL»; se quitaron el número de
teléfono (era distinto en cada vista) y el emblema del guardafango.

En el juego: `src/cnelpoer.js`. Pruebas: `pipeline/smoke-cnelpoer.mjs`, `pipeline/shots-cnelpoer.mjs` y `cnelpoer-check.yml`.
