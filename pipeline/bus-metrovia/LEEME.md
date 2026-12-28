# El articulado de la Metrovía

De las láminas del usuario a `public/carros3d/metrovia.json` + `metrovia.webp` (color) + `metrovia-m.webp` (brillo).
La forma salió de Tripo H3.1 (varias vistas); los letreros, las ventanas y la pintura se proyectaron de las láminas.

Los scripts leen y escriben en `/tmp/w` (láminas limpias en `/tmp/w/v`, el modelo original y lo intermedio en `/tmp/w/o`):

1. `vistas.py`: recorta y limpia cada vista de las láminas.
2. `ras.py`, `leer.py`, `alinea.py`, `flujo.py`, `techo.py`: leen el modelo original y calzan cada lámina con su costado.
3. `malla.py 7000 4500 6`: separa cabina, cola y ruedas, quita el fuelle (lo arma el juego) y aligera cada pieza.
4. `armar.py`: junta las vistas en una sola textura y saca las medidas.
   Después, `numero.py` (el 0004 de la trompa, entero) y `bordes.py` (los cantos toman el color de su costado).
5. `luces.py`: recorta faros y luces rojas, para que se prendan de noche.
6. `volcar.py <public/carros3d>` y `codificar.mjs <o/bin> <public/carros3d>`: los archivos del juego.

`ver4.sh` y `verpz.py` dibujan el resultado para compararlo con las láminas.
