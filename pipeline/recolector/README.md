# El recolector de basura

De las láminas de Oswaldo (frente, atrás, costado izquierdo, arriba y tres cuartos) y un modelo de Tripo H3.1 hecho con
ellas salen `public/carros3d/recolector.json` (la malla), `recolector.webp` (el dibujo) y `recolector-m.webp` (qué
brilla). El juego los usa en `src/recolector.js`, que además arma a los dos recolectores del estribo.

La forma es la de Tripo, medida (10,0 × 2,6 × 3,4 m) y aligerada. El dibujo no: los letreros de Tripo salen borrosos, así
que cada cara toma sus colores de su lámina. Las láminas solo muestran el costado izquierdo: el derecho lleva el mismo
dibujo con «urvaseo» y «140» al derecho. El escape alto va solo a la derecha. Los estribos de atrás son 12 cm más anchos
que en las láminas, para que quepan los pies. La placa GEA-0140 es inventada.

En una carpeta aparte (`w`), con Python (numpy, scipy, Pillow, fast-simplification) y Node:

```
export W=/ruta/w VISTAS=/ruta/vistas
python3 0-vistas.py $LAMINAS $VISTAS                  # separa y limpia las vistas (hoja-*.png)
python3 -I carga.py recolector.glb $W    # lee el .glb
python3 mide.py && python3 reg.py        # hace calzar cada lámina con la malla
python3 2-malla.py $W $VISTAS $W/mal     # ruedas, malla liviana, dibujo, luces
node 3-empaca.mjs $W/mal ../../public/carros3d ../jj/codec.mjs
```

`mira.py $W/mal salida.jpg` dibuja el resultado para revisarlo. Pruebas: `pipeline/smoke-recolector.mjs` (Node) y
`pipeline/shots-recolector.mjs` (navegador).
