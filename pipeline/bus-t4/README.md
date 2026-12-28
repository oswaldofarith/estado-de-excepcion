# El bus urbano de la Troncal 4

De las láminas de Oswaldo (frente, atrás, los dos costados y arriba) y un modelo de Tripo H3.1 hecho con ellas salen
`public/carros3d/bus_urbano.json` (la malla), `bus_urbano-t4.webp` y `bus_urbano-calle.webp` (los dos dibujos) y
`bus_urbano-m.webp` (qué brilla). El juego los usa en `src/busurbano.js`.

La forma es la de Tripo, medida (13,0 × 2,6 × 3,47 m) y aligerada. El dibujo no: los letreros de Tripo salen borrosos,
así que cada cara toma sus colores directamente de su lámina.

En una carpeta aparte (`w`), con Python (numpy, scipy, Pillow, fast-simplification) y Node:

```
export W=/ruta/w VISTAS=/ruta/vistas-limpias
python3 -I carga.py bus.glb $W          # lee el .glb
python3 reg.py && python3 reg3.py       # hace calzar cada lámina con la malla
python3 1-laminas.py $VISTAS arriba.png $W/lam   # borra textos deformados y arma la variante de calle
python3 2-malla.py $W $W/mal            # ruedas, malla liviana, dibujo, luces
node 3-empaca.mjs $W/mal ../../public/carros3d ../jj/codec.mjs
```

La variante de calle es la misma malla: sin «T4 TRONCAL PLAZA CENTENARIO», sin «4», sin «TRONCAL 4» y sin «metroVIA»;
en el letrero de adelante dice «CENTRO». `mira.py $W/mal salida.jpg` dibuja el resultado para revisarlo.

Pruebas: `pipeline/smoke-busurbano.mjs` (Node) y `pipeline/shots-busurbano.mjs` (navegador).
