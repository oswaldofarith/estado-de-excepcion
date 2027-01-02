# Chevrolet C10 Silverado de 1979, V8 350

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están en el
repositorio: quedan en la carpeta del proyecto (`referencias/c10-1979/`).

id `m_chevrolet_c10_silverado` · 4,86 × 2,02 × 1,69 m (sin los espejos) · 2,985 m entre ejes · llanta de 73 cm · bajada, balde corto vacío

```
export PYTHONPATH=.:../f600-chiva W=<trabajo>          # usa comun.py y ras.py de pipeline/f600-chiva
python3 partes.py <aligera> <trabajo>/p.npz            # el original de Tripo (base.py), a la medida, con sus piezas separadas y aligeradas
python3 c10.py <salida>                                # el dibujo, la pintura con máscara y lo hecho a mano
python3 mira.py <salida> x.jpg body 35,10,0,.8,0,210   # verla antes de empacar (giro, alza, x, y, z, puntos por metro)
python3 compara.py <salida> c.png izq frente atras 330 # contra la lámina, lado a lado
node pipeline/f600-chiva/empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs
```

- `base.py`: lleva el modelo de Tripo a la medida de fábrica y lo acomoda a los puntos medidos en la lámina.
- El color de fábrica va arriba (con el techo), en el capó, abajo y por dentro del balde. La banda plateada del medio es igual en todas.
- Parrilla, faros, direccionales, defensas, compuerta, luces de atrás, molduras, marcos de ventana, manijas, espejos, plumas, llantas de cinco
  brazos, piso de madera del balde, cabina y escape están hechos a mano, a la medida de la lámina: Tripo los da borrosos.
- No lleva emblemas, letras ni placas: se quitaron las letras inventadas de los guardafangos y las placas en blanco que traía la lámina.
- Son estimados, sacados de la lámina: el alto, el diámetro de las llantas y todo lo que no se ve en ella (por debajo y la cabina).

Manejo: la ficha real está en `src/fichas.js` y `pipeline/fichas-fuentes.json`, con lo que es estimado. `pipeline/smoke-c10.mjs` comprueba medidas, colores y manejo.
