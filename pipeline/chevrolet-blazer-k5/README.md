# Chevrolet Blazer K5 Silverado de 1987, V8 5.7

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están en el
repositorio: quedan en la carpeta del proyecto (`referencias/chevrolet-blazer-k5/`).

id `m_chevrolet_blazer_k5` · 4,69 × 2,01 × 2,06 m (sin los espejos) · 2,70 m entre ejes · llanta de 88 cm · levantada

```
export PYTHONPATH=../f600-chiva W=<trabajo>            # usa comun.py y ras.py de pipeline/f600-chiva
python3 partes.py <aligera> <trabajo>/p.npz            # el original de Tripo (base.py), a la medida, con sus piezas separadas y aligeradas
python3 blazer.py <salida>                             # el dibujo, la pintura con máscara y lo hecho a mano
python3 mira.py <salida> x.jpg body 35,14,0,1,0,190    # verla antes de empacar (giro, alza, x, y, z, puntos por metro)
node pipeline/f600-chiva/empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs
```

- `base.py`: lleva el modelo de Tripo a la medida de fábrica y lo acomoda a los puntos medidos en la lámina.
- El color de fábrica va en la banda del medio. Lo negro de arriba y de abajo, la línea roja y el techo de fibra son iguales en todas, como en la lámina.
- Parrilla, faros, luces de atrás, cromados, molduras, marcos de ventana, manijas, espejos, llantas, estribos, escape, gancho y amortiguadores rojos
  están hechos a mano, a la medida de la lámina: Tripo los da borrosos.
- No lleva emblemas, letras ni placas.

Manejo: la ficha real está en `src/fichas.js` y `pipeline/fichas-fuentes.json`, con lo que es estimado. `pipeline/smoke-blazer.mjs` comprueba medidas, colores y manejo.
