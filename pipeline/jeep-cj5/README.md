# Jeep CJ-5 V8 (1977)

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están en
el repositorio: quedan en la carpeta del proyecto (`referencias/jeep-cj5/`).

id `m_jeep_cj_5_v8` · 3,68 (con la llanta de repuesto y el parachoques) × 1,69 × 1,81 m con la barra · 2,121 m entre ejes · llanta de 80 cm

```
W=<dir> python3 -I carga.py …              # el original de Tripo a m.npz y tex0.png, en <dir>
W=<dir> python3 partes.py <aligera> p.npz  # quita llantas, parabrisas y parachoques de Tripo y lo que no se ve, y aligera
W=<dir> KP=450 python3 atlas.py p.npz <salida>   # dibujo nuevo, pintura con máscara, piezas finas, luces
python3 mira.py <salida> x.jpg body 32,14,0,.9,0,265   # verlo (giro, alza, x, y, z, puntos por metro)
node empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs m_jeep_cj_5_v8
```

- `medidas.py`: todo lo medido en la lámina y en el modelo. `piezas.py`: lo que va hecho a mano para que quede redondo y parejo (barra
  antivuelco, marco del parabrisas, parachoques, tumbaburros, neblineros, winche, espejos y volante). Las llantas están torneadas.
- `pintura.py`: la pintura se reconoce por el color; los colores de fábrica se ponen en el juego.
- El parabrisas (`glass`) y el volante (`volante`) van sueltos: uno es transparente y el otro gira. Los pone `attachSueltas` (src/car3d.js).
- No tiene techo ni puertas: quien maneja va a la vista. Su puesto (asiento, piso, pedales, volante) está en `abierto`, en su fila de
  src/carmodels.js, y lo usan src/subir.js (subir, bajar y la pose) y src/abierto.js (el jugador y los conductores del tráfico).
- No lleva emblemas ni letras.
- `aligera` es el de `pipeline/policia-3d`.
