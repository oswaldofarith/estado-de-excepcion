# Shineray XY150-15

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están
en el repositorio: quedan en la carpeta del proyecto (`referencias/shineray-xy150/`).

id `shineray_xy150` · 1,98 × 0,80 × 1,276 m con los espejos · llantas de 59 cm · rojo o negro

```
# W=<trabajo, con tripo-h31.glb>; gcc -O3 ../policia-3d/aligera.c -o aligera -lm
python3 partes.py ./aligera p.npz                 # a la medida (base.py), con la dirección aparte y las piezas aligeradas
KP=800 python3 atlas.py p.npz <salida>            # el dibujo, la pintura con su máscara (pintura.py) y las ruedas (ruedas.py)
python3 mira.py <salida> x.jpg cerca 30,15,0,.65,0,500 [color=151619 luz=1 giro=28]   # verla antes de empacar
node empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs
```

- La lámina venía un poco aplastada: con las dos ruedas redondas la moto sube un 3,5 %.
- Las ruedas están hechas a mano a la medida de la lámina (seis rayos en Y, disco adelante, tambor atrás): Tripo las cierra.
- El escape va solo a la derecha y la cadena solo a la izquierda. Sin emblemas, letras ni placas: el portaplaca va en blanco.
- Filetes, tablero, espejos y asiento se repintaron; la pintura queda en gris parejo para que el juego le ponga su color.

En el juego: `src/motoxy150.js`, con lo común de las motos de la calle en `src/motocivil.js`. Su ficha está en `src/fichas.js` y de
dónde salió, en `pipeline/fichas-fuentes.json`. Suena con la grabación de un cilindro en sus propias vueltas (`mono150`).
Pruebas: `pipeline/smoke-shineray.mjs` (Node) y `pipeline/shots-shineray.mjs` (navegador, con `shineray-check.yml`).
