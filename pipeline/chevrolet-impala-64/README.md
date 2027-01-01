# Chevrolet Impala 64 (cupé de dos puertas, 1964)

Sale de una lámina de cuatro vistas de Oswaldo pasada por Tripo H3.1. La lámina, las vistas recortadas y el original de Tripo no están en
el repositorio: quedan en la carpeta del proyecto (`referencias/chevrolet-impala-64/`).

id `m_chevrolet_impala_64` · 5,33 × 2,02 × 1,41 m · 3,02 m entre ejes · llanta de 66 cm (7.75-14, banda blanca)

```
W=<dir> python3 -I carga.py …              # el original de Tripo a m.npz y tex0.png, en <dir>
W=<dir> python3 partes.py <aligera> p.npz  # separa puertas y llantas, quita lo que no se ve y aligera
W=<dir> python3 atlas.py p.npz <salida>    # dibujo nuevo, pintura con máscara, luces, a la medida final
python3 mira.py <salida> x.jpg body 35,14,0,.66,0,190   # verlo (giro, alza, x, y, z, puntos por metro)
node empaca.mjs <salida> public/carros3d pipeline/jj/codec.mjs m_chevrolet_impala_64
```

- `medidas.py`: todo lo medido en el modelo (juntas, vidrios, parrilla, faros, luces, ejes, llanta) y el paso a la medida de fábrica.
- `pintura.py`: el modelo se pidió en azul fuerte, así que la pintura se reconoce por el color; los colores de fábrica se ponen en el juego.
- La parrilla, los cuatro faros, las seis luces de atrás, la moldura del capó y la del parabrisas están dibujadas según la lámina: Tripo las
  hace con miguitas de bulto. La llanta está torneada, con su tapacubos y sus doce ranuras.
- No lleva el emblema ni las letras.
- `aligera` es el de `pipeline/policia-3d`.

Manejo: se mece y dobla abierto, pero en las 432 pruebas de `vuelca-manejo.mjs` y en las de `golpes-manejo.mjs` no se vuelca. Con el centro de
gravedad más bajo (33) y los amortiguadores de base daba un vuelco en cada una, así que se quedó en 38.
