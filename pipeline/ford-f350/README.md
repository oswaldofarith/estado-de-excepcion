# Ford F-350 Crew Cab de balde largo, 1994, V8 7.3 turbodiésel

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están en el
repositorio: quedan en la carpeta del proyecto (`referencias/ford-f350/`).

id `m_ford_f_350` · 6,32 m de parachoques a parachoques (6,52 con la defensa de tubos) × 2,03 × 2,08 m, sin los espejos · 4,277 m entre ejes ·
llanta de 89 cm · levantada

```
export PYTHONPATH=../f600-chiva W=<trabajo>            # usa comun.py y ras.py de pipeline/f600-chiva
python3 partes.py <aligera> <trabajo>/p.npz            # el original de Tripo (base.py), a la medida, con sus piezas separadas y aligeradas
python3 f350.py <salida>                               # el dibujo, la pintura con máscara y lo hecho a mano
python3 mira.py <salida> x.jpg body 35,14,0,1,0,150    # verla antes de empacar (giro, alza, x, y, z, puntos por metro)
node pipeline/f600-chiva/empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs
```

- La lámina dibuja el frente y la parte de atrás más grandes que los costados: cada vista se llevó a la medida de fábrica por separado.
- El color de fábrica va en la banda del medio. Lo blanco de arriba y de abajo y la compuerta de aluminio son iguales en todas.
- Parrilla, faros, luces, defensa de tubos, espejos con sus brazos, plumas, molduras, manijas, estribos, llantas, escape, el balde por dentro y la
  cabina están hechos a mano, a la medida de la lámina: Tripo los da borrosos. El balde va vacío y con protector negro, como en las fotos de Oswaldo.
- No lleva antena, emblemas, letras ni placas.

Manejo: la ficha real está en `src/fichas.js` y `pipeline/fichas-fuentes.json`, con lo que es estimado. `pipeline/smoke-f350.mjs` comprueba medidas, colores y manejo.
Sonido: `psd` en `src/motormuestras.js`, grabado aparte porque el V8 diésel de las Kodiak (`v8d`) solo llega a 2.700 vueltas y este pasa de 3.300.
